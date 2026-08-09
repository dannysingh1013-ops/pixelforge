#!/usr/bin/env python3
"""PixelForge production health checker.

Verifies the live site and the Google-auth + 5-image usage gate on
pixelforge-gold.vercel.app respond correctly for unauthenticated users:

  - GET  /                  -> 200, page contains "PixelForge"        (site is up)
  - GET  /api/usage         -> 200 { configured: true, authenticated: false,
                             limit: 5, googleClientId: <valid format> } (auth feature armed)
  - GET  /api/usage         with a bogus pf_session cookie -> 200
                             (forces a real Postgres round-trip; a 500
                             SERVER_ERROR means the DB/schema is broken)
  - POST /api/session       with an invalid credential -> 401 AUTH_REQUIRED
                             (login endpoint is live and REJECTS bad tokens —
                             not 503 NOT_CONFIGURED, not 500)
  - POST /api/process       with a bogus pf_session cookie -> 401 AUTH_REQUIRED
                             (the 5-image gate is armed AND Postgres is reachable)
  - POST /api/logout        -> 200 { success: true }

A fully authenticated happy path (real Google login) can't run headlessly
without a live Google account, but the unauthenticated paths above cover the
whole stack: site availability, env config, Google client-id format, the
token-verification endpoint, Postgres connectivity (including schema), and the
usage gate.

Transport failures and 5xx responses are retried once (5s apart) so a single
transient network blip never files a false-positive issue.

Exit codes:
  0  all health checks pass
  1  at least one check failed

Usage:
  python3 scripts/check-prod-health.py [--base-url URL] [--report FILE]
"""

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request

UA = {"User-Agent": "pixelforge-health-check"}
JSON_CT = "application/json"
TIMEOUT = 30

# Mirrors CLIENT_ID_RE in api/_lib.js — the gate refuses to arm with a
# client id that Google would reject, so this check catches misconfiguration.
CLIENT_ID_RE = re.compile(
    r"^[0-9]{10,}-[A-Za-z0-9_-]{10,}\.apps\.googleusercontent\.com$"
)

BOGUS_COOKIE = "pf_session=health-check-bogus-sid-0000"


def request(method, url, body=None, cookie=None):
    """Return (status, json_or_None, body_bytes). Retries once on transport error / 5xx."""
    payload = json.dumps(body).encode() if body is not None else None
    for attempt in (1, 2):
        req = urllib.request.Request(url, data=payload, method=method, headers=dict(UA))
        if payload is not None:
            req.add_header("Content-Type", JSON_CT)
        if cookie:
            req.add_header("Cookie", cookie)
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                raw = r.read()
                try:
                    data = json.loads(raw)
                except (ValueError, UnicodeDecodeError):
                    data = None
                return r.status, data, raw
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                data = json.loads(raw)
            except (ValueError, UnicodeDecodeError):
                data = None
            # 5xx = transient server hiccup worth retrying once; 4xx is final.
            if e.code < 500 or attempt == 2:
                return e.code, data, raw
        except Exception:  # noqa: BLE001 - transport error; retry once, else report
            if attempt == 2:
                return 0, None, b""
        time.sleep(5)
    return 0, None, b""


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--base-url", default="https://pixelforge-gold.vercel.app")
    ap.add_argument("--report", default="health-report.txt")
    args = ap.parse_args()

    base = args.base_url.rstrip("/")
    findings = []

    def fail(name, msg):
        findings.append(f"[{name}] {msg}")

    # 1. Landing page is up.
    st, _, raw = request("GET", base + "/")
    body = raw.decode("utf-8", "replace") if raw else ""
    if st == 200 and "PixelForge" in body:
        pass
    else:
        fail("site", f"GET / -> status {st} (expected 200 + 'PixelForge' in HTML)")

    # 2. /api/usage: auth feature armed, correct client id, 5-image limit.
    st, data, _ = request("GET", base + "/api/usage")
    ok = (
        st == 200
        and isinstance(data, dict)
        and data.get("success") is True
        and data.get("configured") is True
        and data.get("authenticated") is False
        and data.get("limit") == 5
    )
    if not ok:
        fail("api/usage", f"unexpected response: status {st}, body {json.dumps(data)}")
    else:
        gid = data.get("googleClientId") or ""
        if not CLIENT_ID_RE.match(gid):
            fail(
                "api/usage",
                f"googleClientId '{gid}' does not match the expected "
                "apps.googleusercontent.com format",
            )

    # 3. /api/usage with a bogus session cookie — forces a Postgres round-trip.
    #    A 500 SERVER_ERROR here means the sessions table / DB connection broke.
    st, data, _ = request("GET", base + "/api/usage", cookie=BOGUS_COOKIE)
    ok = (
        st == 200
        and isinstance(data, dict)
        and data.get("configured") is True
        and data.get("authenticated") is False
    )
    if not ok:
        fail(
            "api/usage (bogus session)",
            f"expected 200 authenticated:false (Postgres session lookup OK), "
            f"got status {st}, body {json.dumps(data)} — DB/schema may be broken",
        )

    # 4. /api/session rejects an invalid credential — proves the login endpoint
    #    is live, configured, and the token-verification path works.
    st, data, _ = request(
        "POST", base + "/api/session", body={"credential": "health-check-invalid-token"}
    )
    ok = st == 401 and isinstance(data, dict) and data.get("code") == "AUTH_REQUIRED"
    if not ok:
        fail(
            "api/session",
            f"expected 401 AUTH_REQUIRED for a bad credential, "
            f"got status {st}, body {json.dumps(data)} — login flow may be broken",
        )

    # 5. /api/process with a bogus session cookie — the 5-image gate is armed
    #    and Postgres is reachable (the session lookup runs before the 401).
    st, data, _ = request("POST", base + "/api/process", cookie=BOGUS_COOKIE)
    ok = st == 401 and isinstance(data, dict) and data.get("code") == "AUTH_REQUIRED"
    if not ok:
        fail(
            "api/process",
            f"expected 401 AUTH_REQUIRED (gate armed, DB reachable), "
            f"got status {st}, body {json.dumps(data)}",
        )

    # 6. /api/logout is a no-op success when signed out.
    st, data, _ = request("POST", base + "/api/logout")
    ok = st == 200 and isinstance(data, dict) and data.get("success") is True
    if not ok:
        fail("api/logout", f"expected 200 {{success:true}}, got status {st}, body {json.dumps(data)}")

    with open(args.report, "w", encoding="utf-8") as f:
        f.write(f"PixelForge production health check — {base}\n")
        f.write("Checked: site / api/usage / api/session / api/process / api/logout\n\n")
        if findings:
            f.write("FAILURES FOUND:\n\n" + "\n\n".join(findings) + "\n")
        else:
            f.write(
                "All health checks passed: site up, Google login armed, "
                "Postgres reachable, 5-image gate engaged. ✓\n"
            )
        f.write("\nGenerated by .github/workflows/verify-release-assets.yml\n")

    print(open(args.report, encoding="utf-8").read())
    sys.exit(0 if not findings else 1)


if __name__ == "__main__":
    main()
