#!/usr/bin/env python3
"""PixelForge release-asset integrity checker.

Parses PF_CONFIG from pixelforge.html and verifies that every advertised
download (file name, size, SHA-256) matches the real GitHub release asset.
Runs on a daily cron via .github/workflows/verify-release-assets.yml; a
mismatch opens an issue.

Exit codes:
  0  all advertised sizes + checksums match the release assets
  1  at least one check failed (or the config could not be parsed)

Auth: reads GITHUB_TOKEN from the environment (GitHub Actions provides it as
github.token; locally you can pass any token that can read the repo).
"""

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

UA = {"User-Agent": "pixelforge-integrity-check"}
ACCEPT = {"Accept": "application/vnd.github+json"}


def api_json(url):
    """GET a GitHub API URL and return parsed JSON (token-authenticated)."""
    req = urllib.request.Request(url, headers={**UA, **ACCEPT})
    tok = os.environ.get("GITHUB_TOKEN")
    if tok:
        req.add_header("Authorization", "Bearer " + tok)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def http_get(url, timeout=60):
    """Return (status, bytes) for a plain download URL."""
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception as e:  # noqa: BLE001 - any transport error -> status 0
        return 0, str(e).encode()


def parse_config(html):
    """Extract the download entries from the PF_CONFIG block."""
    m = re.search(r"const PF_CONFIG\s*=\s*\{(.*?)\n\};", html, re.S)
    if not m:
        raise SystemExit("Could not find PF_CONFIG block in pixelforge.html")
    cfg = m.group(1)

    def key(block, name):
        mm = re.search(name + r"\s*:\s*'([^']*)'", block)
        return mm.group(1) if mm else None

    entries = []
    for block in re.split(r"\n\s*\{", cfg):
        if "id:" not in block:
            continue
        d = {k: key(block, k) for k in ("id", "file", "url", "size", "sha256")}
        if d["url"]:
            entries.append(d)
    return entries


def parse_size_mb(s):
    m = re.search(r"(\d+(?:\.\d+)?)\s*MB", s or "")
    return float(m.group(1)) if m else None


def sha256_of_download(url):
    """Stream-download a release asset to a temp file and hash it."""
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".bin")
    tmp.close()
    try:
        subprocess.run(
            ["curl", "-sL", "--max-time", "1200", url, "-o", tmp.name],
            check=True,
        )
        h = hashlib.sha256()
        with open(tmp.name, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
        return h.hexdigest()
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--html", default="pixelforge.html")
    ap.add_argument("--report", default="integrity-report.txt")
    args = ap.parse_args()

    html = open(args.html, encoding="utf-8").read()
    entries = parse_config(html)
    if not entries:
        raise SystemExit("No download entries found in PF_CONFIG")

    vm = re.search(r"version:\s*'([^']*)'", html)
    version = vm.group(1) if vm else "?"

    findings = []
    checked = []
    for d in entries:
        parts = d["url"].split("/")
        try:
            _scheme, _empty, _host, owner, repo, _releases, _download, tag, fname = parts[:9]
        except ValueError:
            findings.append(f"[{d['id']}] Unparseable download URL: {d['url']}")
            continue
        checked.append(d["file"])

        if fname != d["file"]:
            findings.append(
                f"[{d['id']}] URL filename '{fname}' != PF_CONFIG file '{d['file']}'"
            )

        try:
            rel = api_json(
                f"https://api.github.com/repos/{owner}/{repo}/releases/tags/{tag}"
            )
        except Exception as e:  # noqa: BLE001
            findings.append(f"[{d['id']}] Could not fetch release {tag}: {e}")
            continue

        asset = next((a for a in rel.get("assets", []) if a.get("name") == d["file"]), None)
        if asset is None:
            findings.append(f"[{d['id']}] Asset '{d['file']}' NOT found on release {tag}")
            continue

        # ---- Size check ----
        adv_mb = parse_size_mb(d["size"])
        actual_mb = asset["size"] / (1024 * 1024)
        if adv_mb is not None and abs(round(actual_mb) - adv_mb) > 1:
            findings.append(
                f"[{d['id']}] SIZE MISMATCH: advertised {d['size']} "
                f"vs actual {actual_mb:.1f} MB ({asset['size']} bytes)"
            )

        # ---- Checksum check: API digest -> SHA256SUMS.txt -> full download ----
        advertised = (d["sha256"] or "").lower()
        actual_sha = None

        digest = asset.get("digest") or ""
        if digest.startswith("sha256:"):
            actual_sha = digest[len("sha256:"):].lower()

        if not actual_sha:
            code, body = http_get(
                f"https://github.com/{owner}/{repo}/releases/download/{tag}/SHA256SUMS.txt"
            )
            if code == 200:
                for line in body.decode("utf-8", "replace").splitlines():
                    toks = line.split()
                    if len(toks) >= 2 and toks[1].endswith(d["file"]):
                        actual_sha = toks[0].lower()
                        break

        if not actual_sha:
            print(f"[{d['id']}] No API digest or SHA256SUMS.txt — downloading "
                  f"'{d['file']}' to compute SHA-256 (this can take a while)…")
            try:
                actual_sha = sha256_of_download(d["url"])
            except Exception as e:  # noqa: BLE001 - transient network failure
                # Never file a false-positive issue for a one-off download hiccup.
                findings.append(
                    f"[{d['id']}] Could not download asset to verify checksum: {e}"
                )
                continue

        if not advertised:
            findings.append(f"[{d['id']}] No advertised sha256 in PF_CONFIG (cannot compare)")
        elif actual_sha and advertised != actual_sha:
            findings.append(
                f"[{d['id']}] SHA-256 MISMATCH\n"
                f"    advertised: {d['sha256']}\n"
                f"    actual:     {actual_sha}"
            )

    with open(args.report, "w", encoding="utf-8") as f:
        f.write(f"PixelForge release asset integrity check — PF_CONFIG version {version}\n")
        f.write("Checked: " + (", ".join(checked) if checked else "none") + "\n\n")
        if findings:
            f.write("MISMATCHES FOUND:\n\n" + "\n\n".join(findings) + "\n")
        else:
            f.write("All advertised sizes and checksums match the GitHub release assets. ✓\n")
        f.write("\nGenerated by .github/workflows/verify-release-assets.yml\n")

    print(open(args.report, encoding="utf-8").read())
    sys.exit(0 if not findings else 1)


if __name__ == "__main__":
    main()
