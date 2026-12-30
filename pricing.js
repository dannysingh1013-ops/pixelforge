import {
  checkoutPrice,
  extraPlans,
  demoCatalog,
  packages,
  cheapest,
  demoDiscount,
} from "./demo-catalog.js";

const $ = (selector) => document.querySelector(selector);
const number = (value) => value.toLocaleString("en-US");
import { money, estimatedINR, currency } from "./currency.js";
document.addEventListener("currencychange", render);
const names = demoCatalog.map((p) => p.name);
const compared = new Set(names);
const free = { name: "Free", images: 5, monthly: 0, yearly: 0 };
let remaining = free.images;
let period = "yearly",
  capacity = 60000,
  chosen,
  offer = "";
const plan = (name) =>
  name === "Free"
    ? free
    : packages.find(
        (p) => p.name === name && (name !== "Max" || p.images === capacity),
      );
const equivalent = (p) =>
  period === "monthly" ? p.monthly : Math.round(p.yearly / 12);
const savings = (p) => p.monthly * 12 - p.yearly;
const total = (p) =>
  p === free ? "No charge" : money(p[period]) + " billed " + period;
const quota = (p) =>
  number(p.images) + (p === free ? " images total" : " units / month");
const order = $("#order");

const levels = packages.filter((p) => p.name === "Max");
const featureSets = {
  Basic: ["Image Optimizer", "Batch export", "PNG, JPEG and WebP"],
  Pro: ["Image Optimizer", "AI Image Enhancer", "PixelForge Studio", "ArtShrink"],
  Max: ["All Pro features", "Video Enhancer", "Image Matting", "Priority updates"],
};
const flame =
  '<svg width="12" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1C3 10 17 11 6 8c-7 13 11 20 14 8C22 10 16 9 12 1Z"/></svg>';
const models = { Basic: "coil", Pro: "frame", Max: "knot" };
const finishes = { Basic: "free", Pro: "pro", Max: "advance" };
$("#cards").innerHTML = names
  .map(
    (name) => `
<article id="${name}" class="sb-card sb-card--${finishes[name]}">
<span class="sb-card__glow" aria-hidden="true"></span>
<img class="plan-model" width="480" height="480" loading="lazy" src="/media/pixelpress/${models[name]}.webp" alt="">
${name === "Pro" ? '<div class="sb-card__badge">' + flame + " Most popular</div>" : ""}
<div class="sb-card__content">
<span class="sb-plan-icon sb-plan-icon--${finishes[name]}" aria-hidden="true"></span>
<div class="plan-head"><h3 class="sb-card__title">${name} <small></small></h3>
<div class="units"></div><p class="estimate"></p>
${name === "Max" ? '<div class="ends">' + levels.map((p) => "<span>" + p.images / 1000 + "k</span>").join("") + '</div><input aria-label="Max monthly units" type="range" min="0" max="3" id="capacity">' : ""}
<div class="price"></div></div>
<button class="sb-btn sb-card__cta sb-btn--${name === "Pro" ? "primary" : "secondary"}" aria-haspopup="dialog">Get ${name} &nbsp; →</button>
<div class="saving"></div>
<div class="sb-card__divider"><span>Plan features</span></div>
<div class="unlimited"><div class="unlimited-summary"><b>∞ &nbsp;Unlimited</b><span>${name === "Basic" ? "Pro & Max" : "7 days"}  ›</span></div>
<div>Includes the PixelForge features listed below.</div>
<div class="models">${(featureSets[name] || []).map((feature) => `<div>✓ &nbsp; ${feature}</div>`).join("")}</div></div>
<ul></ul></div></article>`,
  )
  .join("");
function extras() {
  return extraPlans(+$("#business").value, +$("#pack").value);
}
function updateExtras() {
  const { Business: b, Pack: pack } = extras();
  $("#shared").textContent = number(b.images) + " units / month";
  $("#business").setAttribute("aria-valuetext", $("#shared").textContent);
  $("#bizdeal").textContent = period === "yearly" ? "52% off" : "";
  $("#bizprice").innerHTML =
    "<strong>" + money(equivalent(b)) + "</strong>/month";
  $("#packsize").textContent = "+" + number(pack.images);
  $("#pack").setAttribute("aria-valuetext", number(pack.images) + " units");
  $("#packprice").textContent = money(pack.price);
  document
    .querySelectorAll("input[type=range]")
    .forEach((el) =>
      el.style.setProperty(
        "--progress",
        (100 * (el.value - el.min)) / (el.max - el.min) + "%",
      ),
    );
}
$("#business").oninput = $("#pack").oninput = updateExtras;
$("#trybiz").onclick = () => openOrder("Business");
$("#buypack").onclick = () => openOrder("Pack");

function render() {
  document
    .querySelectorAll("[data-period]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.period === period)),
    );
  $("#capacity").value = levels.findIndex((p) => p.images === capacity);
  $("#capacity").setAttribute("aria-valuetext", number(capacity) + " units");
  updateExtras();
  names.forEach((name, i) => {
    const p = plan(name),
      previous = i ? plan(names[i - 1]) : null;
    const card = (sel) => $("#" + name + " " + sel),
      annual = period === "yearly";
    const list = [900, 4200, Math.round((capacity * 14000) / 60000)][i];
    card("small").textContent = annual
      ? ["40% off", "50% off", "70% off"][i]
      : ["", "17% off", "25% off"][i];
    card(".units").textContent = number(p.images) + " units / month";
    card(".estimate").textContent = (featureSets[name] || []).slice(0, 2).join(" · ");
    card(".price").innerHTML =
      (list > equivalent(p) ? "<del>" + money(list) + "</del> " : "") +
      "<strong>" +
      money(equivalent(p)) +
      "</strong>/month";
    card(".saving").innerHTML = annual
      ? "<b>Save " + money(savings(p)) + "</b> compared to monthly"
      : total(p);
    card(".saving").title = total(p);
    if (name === "Max")
      document
        .querySelectorAll("#Max .ends span")
        .forEach((el, i) =>
          el.classList.toggle("active", levels[i].images === capacity),
        );
    const facts = [
      previous
        ? number(p.images - previous.images) +
          " more images than " +
          previous.name +
          " per month"
        : "Monthly allowance instead of a one-time limit",
      number(p.images * 12) + " images across 12 monthly resets",
      money(Math.round((equivalent(p) * 1000) / p.images)) +
        " per 1,000 images at full use",
    ];
    if (name === "Max") facts.push("Four capacity options");
    $("#" + name + " ul").innerHTML = facts
      .map((f) => "<li>" + f + "</li>")
      .join("");
  });
  compare();
  recommend();
  if (chosen) summary();
}
document.querySelectorAll("[data-period]").forEach(
  (b) =>
    (b.onclick = () => {
      period = b.dataset.period;
      render();
    }),
);
$("#capacity").oninput = (e) => {
  capacity = levels[+e.target.value].images;
  render();
};
names.forEach(
  (name) => ($("#" + name + " button").onclick = () => openOrder(name)),
);

$("#options").innerHTML = [...names, "Free"]
  .map(
    (name) =>
      `<label><input type="checkbox" value="${name}" ${compared.has(name) ? "checked" : ""}>${name}</label>`,
  )
  .join("");
$("#options").onchange = ({ target }) => {
  if (
    (target.checked && compared.size === 3) ||
    (!target.checked && compared.size === 1)
  ) {
    target.checked = !target.checked;
    $("#notice").textContent =
      compared.size === 3
        ? "Remove a plan before adding another."
        : "Keep at least one plan selected.";
    return;
  }
  if (target.checked) compared.add(target.value);
  else compared.delete(target.value);
  compare();
};
$("#diff").onchange = compare;
function compare() {
  const list = [...compared].map(plan);
  $("#notice").textContent = list.length + " of 3 selected";
  const groups = {
    Billing: [
      ["Monthly equivalent", (p) => money(equivalent(p))],
      ["Charge", total],
      ["Yearly savings", (p) => money(savings(p))],
    ],
    "Web processing": [
      ["Allowance", quota],
      ["Quota reset", (p) => (p === free ? "None" : "Monthly")],
      [
        "Capacity options",
        (p) => (p.name === "Max" ? "40k / 60k / 80k / 100k" : "Fixed"),
      ],
      ["Optimized image", () => "1 use"],
      ["Image Optimizer", () => "Included"],
      ["AI Image Enhancer", (p) => (p === free || p.name === "Basic" ? "Unavailable" : "Included")],
      ["PixelForge Studio", (p) => (p === free || p.name === "Basic" ? "Unavailable" : "Included")],
      ["ArtShrink", (p) => (p === free || p.name === "Basic" ? "Unavailable" : "Included")],
      ["Video Enhancer", (p) => (p.name === "Max" ? "Included" : "Unavailable")],
      ["Image Matting", (p) => (p.name === "Max" ? "Included" : "Unavailable")],
      [
        "Unlimited preview",
        (p) => (["Pro", "Max"].includes(p.name) ? "7 days" : "Unavailable"),
      ],
      ["Availability", (p) => (p === free ? "Live demo" : "Preview only")],
    ],
  };
  let body = "";
  for (const [group, rows] of Object.entries(groups)) {
    let content = "";
    for (const [label, format] of rows) {
      const values = list.map(format);
      if ($("#diff").checked && new Set(values).size === 1) continue;
      content +=
        '<tr><th scope="row">' +
        label +
        "</th>" +
        values.map((v) => "<td>" + v + "</td>").join("") +
        "</tr>";
    }
    if (content)
      body +=
        '<tbody><tr class="group"><th colspan="' +
        (list.length + 1) +
        '">' +
        group +
        "</th></tr>" +
        content +
        "</tbody>";
  }
  $("table").innerHTML =
    "<thead><tr><th>Feature</th>" +
    list.map((p) => '<th scope="col">' + p.name + "</th>").join("") +
    "</tr></thead>" +
    (body ||
      '<tbody><tr><td colspan="2">Select another plan to see differences.</td></tr></tbody>');
}

$("#work").onchange = $("#volume").oninput = recommend;
function recommend() {
  const input = $("#volume"),
    n = Math.ceil(input.valueAsNumber),
    pick = $("#pick");
  const result = $("#result");
  pick.hidden = false;
  if (!input.checkValidity() || !Number.isSafeInteger(n)) {
    result.textContent = "Enter a whole number of images, starting at zero.";
    pick.hidden = true;
    return;
  }
  if (n === 0 || ($("#work").value === "1" && n <= remaining)) {
    result.textContent =
      n === 0
        ? "No plan needed for zero images."
        : `Free demo · Your ${number(n)} images fit the ${remaining} remaining one-time uses. For recurring work the demo does not reset.`;
    pick.textContent = "Try the demo";
    pick.onclick = () => location.assign("/#playground");
    return;
  }
  const p = cheapest(n, period);
  if (!p) {
    result.textContent = `Your ${number(n)} units exceed the largest preview allowance of ${number(packages.at(-1).images)} per month.`;
    pick.textContent = "Contact PixelForge";
    pick.onclick = () => location.assign("/support/#contact");
    return;
  }
  const lower = packages[packages.indexOf(p) - 1];
  const limit = lower
    ? lower.name + "’s " + number(lower.images) + " monthly units"
    : "the free demo’s scope";
  result.innerHTML = `<h3>${p.name} · ${quota(p)}</h3>${money(equivalent(p))}/month · ${total(p)}
    <p>Your ${number(n)} units exceed ${limit}, so this is the lowest-cost option that fits.</p>`;
  pick.textContent = "Preview " + p.name;
  pick.onclick = () => {
    if (p.name === "Max") capacity = p.images;
    render();
    openOrder(p.name);
  };
}

let resumePayment = false;
let authenticated = false;
const pendingPayments = new Map();
function paymentSelection() {
  const item = extras()[chosen] || plan(chosen);
  return {chosen, period, offer, images:item.images};
}
function openOrder(name) {
  $("#pay-status").textContent = "";
  chosen = name;
  $("#pay").hidden = !authenticated;
  $("#pay").textContent = pendingPayments.has(JSON.stringify(paymentSelection())) ? "Retry verification" : "Continue to Razorpay";
  summary();
  order.showModal();
}
function summary() {
  $("#inr-total").hidden = currency === "INR";
  $("#inr-total").textContent = "Estimated INR total " + estimatedINR(checkoutPrice(paymentSelection()));
  const extra = extras()[chosen];
  $("#order details").hidden = !!extra;
  if (extra) {
    $("#summary").innerHTML =
      chosen === "Pack"
        ? `<h3>One-time pack · ${number(extra.images)} units</h3>90 days · ${money(extra.price)} total`
        : `<h3>Business · 10 seats</h3>${number(extra.images)} units per month · ${money(equivalent(extra))}/month per workspace<h3>${total(extra)}</h3>`;
    return;
  }
  const p = plan(chosen),
    amount = p[period],
    discount = demoDiscount(offer, p, period);
  $("#summary").innerHTML =
    `<h3>${chosen} · ${quota(p)}</h3>${money(equivalent(p))}/month · ${total(p)}
    ${discount ? "<p>First bill discount −" + money(discount) + "</p>" : ""}
    <h3>Total &nbsp; ${money(amount - discount)}</h3>`;
  $("#message").textContent = !offer
    ? ""
    : discount
      ? "10% applied for the first year only."
      : "Code not valid for this selection.";
  $("#remove").hidden = !offer;
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  offer = $("#code").value.trim().toUpperCase();
  summary();
  if (!offer) $("#message").textContent = "Enter a code.";
};
$("#remove").onclick = () => {
  offer = $("#code").value = "";
  summary();
  $("#code").focus();
};
document
  .querySelectorAll(".close")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));

const key = "pf-pricing-preview";
function remember() {
  sessionStorage.setItem(
    key,
    JSON.stringify({
      method: $("#methods input:checked").value,
      business: $("#business").value,
      pack: $("#pack").value,
      chosen: order.open ? chosen : null,
      period,
      capacity,
      offer,
    }),
  );
}
$("#signin").onclick = remember;
$("#account").onclick = remember;
if (new URLSearchParams(location.search).has("resume")) {
  const saved = JSON.parse(sessionStorage.getItem(key) || "{}");
  sessionStorage.removeItem(key);
  history.replaceState(null, "", "/pricing");
  for (const radio of document.querySelectorAll("#methods input")) {
    if (radio.value === saved.method) radio.checked = true;
  }
  if (saved.period === "monthly") period = "monthly";
  if (packages.some((p) => p.name === "Max" && p.images === saved.capacity))
    capacity = saved.capacity;
  if (saved.offer === "PREVIEW10") offer = $("#code").value = saved.offer;
  $("#business").value = saved.business ?? 2;
  $("#pack").value = saved.pack ?? 5;
  if ([...names, "Business", "Pack"].includes(saved.chosen))
    resumePayment = true;
  if (resumePayment) openOrder(saved.chosen);
}
function showUsage() {
  $("#usage").textContent =
    remaining +
    " of " +
    free.images +
    " one-time images available. Continue offline after the limit.";
}
showUsage();
render();
fetch("/api/usage", { cache: "no-store" })
  .then((r) => r.json())
  .then((data) => {
    if (!data.success || !Number.isInteger(data.limit)) throw Error();
    free.images = data.limit;
    remaining = data.authenticated ? data.remaining : data.limit;
    if (data.authenticated) {
      $("#free").textContent = "Free web demo · Current plan";
      $("#account").textContent = "Live demo";
      $("#account").href = "/#playground";
      authenticated = true;
      $("#signin").hidden = true;
      $("#pay").hidden = false;
      if (resumePayment && order.open) startCheckout();
    }
    showUsage();
    render();
  })
  .catch(() => {
    $("#usage").textContent =
      "Account usage unavailable. Estimates assume the full free allowance.";
  });

let checkoutScript;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutScript) {
    checkoutScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = resolve;
      script.onerror = () => {
        checkoutScript = null;
        reject(new Error("Razorpay could not load. Check your connection and retry."));
      };
      document.head.append(script);
    });
  }
  return checkoutScript;
}

async function paymentRequest(endpoint, body) {
  const response = await fetch("/api/" + endpoint, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && result.message?.includes("sign in")) {
      $("#signin").hidden = false;
      $("#pay").hidden = true;
    }
    throw new Error(result.message || "Payment service unavailable.");
  }
  return result;
}

async function verifyPayment(selection) {
  const button = $("#pay");
  button.disabled = true;
  $("#pay-status").textContent = "Checking payment…";
  try {
    const result = await paymentRequest("verify-payment", pendingPayments.get(selection));
    if (!result.success) throw new Error("Verification incomplete.");
    const receipt = $("#receipt");
    const fields = receipt.querySelector("dl");
    fields.replaceChildren();
    for (const [title, value] of [
      ["Plan", result.plan],
      ["Test amount", (result.amount / 100).toLocaleString("en-IN", {style:"currency",currency:"INR"})],
      ["Method", result.method.toUpperCase()],
      ["Payment ID", result.paymentId],
      ["Order ID", result.orderId],
      ["Payment time", new Date(result.created * 1000).toLocaleString()],
    ]) {
      const label = document.createElement("dt");
      const detail = document.createElement("dd");
      label.textContent = title;
      detail.textContent = value;
      fields.append(label, detail);
    }
    order.close();
    receipt.showModal();
    pendingPayments.delete(selection);
    button.hidden = true;
  } catch (error) {
    $("#pay-status").textContent = error.message;
    button.textContent = "Retry verification";
  } finally {
    button.disabled = false;
  }
}

async function startCheckout() {
  const button = $("#pay");
  if (button.disabled) return;
  const request = paymentSelection();
  const selection = JSON.stringify(request);
  if (pendingPayments.has(selection)) return verifyPayment(selection);
  button.disabled = true;
  $("#pay-status").textContent = "Preparing secure checkout…";
  try {
    await loadCheckout();
    const data = await paymentRequest("create-order", request);
    if (!order.open || chosen !== request.chosen || period !== request.period ||
        offer !== request.offer || (extras()[chosen] || plan(chosen)).images !== request.images) return;
    let finished = false;
    let failure;
    const method = $("#methods input:checked").value;
    const checkout = new window.Razorpay({
      config: {display: {
        blocks: {preferred: {name:"Preferred payment method", instruments:[{method}]}},
        sequence:["block.preferred"], preferences:{show_default_blocks:true},
      }},
      key:data.key_id, order_id:data.order_id, amount:data.amount, currency:data.currency,
      name:"PixelForge", description:chosen + " · " + (chosen === "Pack" ? "One-time pack" : period),
      theme:{color:"#7242d7"},
      handler: response => {
        finished = true;
        pendingPayments.set(selection, response);
        order.showModal();
        verifyPayment(selection);
      },
      modal:{ondismiss:() => {
        if (finished) return;
        order.showModal();
        $("#pay-status").textContent = failure || "Checkout closed.";
      }},
    });
    checkout.on("payment.failed", event => {
      failure = event.error?.description || "Payment failed. Please retry.";
      $("#pay-status").textContent = failure;
    });
    order.close();
    checkout.open();
  } catch (error) {
    if (!order.open) order.showModal();
    $("#pay-status").textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
$("#pay").onclick = startCheckout;
