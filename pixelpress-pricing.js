import { currency, money } from './currency.js';
const prices = {
  free: { monthly: [0, 0], annual: [0, 0] },
  pro: { monthly: [399, 299], annual: [2999, 2499] },
  business: { monthly: [999, 799], annual: [7999, 6999] },
};
function planPrice(tier, period) {
  const [cents, rupees] = prices[tier][period];
  return currency === 'INR' ? '₹' + rupees.toLocaleString('en-IN') : money(cents);
}
// Decorative star field from the supplied pricing design.
(function () {
  "use strict";

  var roots = document.querySelectorAll(".sb-pricing");
  if (!roots.length) return;

  Array.prototype.forEach.call(roots, function (root) {
    /* ---------- Faint star field behind the hero ---------- */
    var starHost = root.querySelector(".sb-pricing__stars");
    if (starHost && !starHost.childElementCount) {
      var seed = 0x5b0a2d1;
      var random = function () {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };

      var fragment = document.createDocumentFragment();
      var STAR_COUNT = 190;

      for (var i = 0; i < STAR_COUNT; i++) {
        var star = document.createElement("span");
        var isPlus = random() < 0.09;
        var x = 6 + random() * 88;
        var y = 2 + random() * 96;
        var fade = Math.pow(random(), 1.6);
        var size = isPlus ? 3 + random() * 3.5 : 0.7 + random() * 1.1;
        var opacity = isPlus ? 0.16 + fade * 0.3 : 0.1 + fade * 0.55;

        star.className = "sb-star" + (isPlus ? " sb-star--plus" : "");
        star.style.left = x.toFixed(2) + "%";
        star.style.top = y.toFixed(2) + "%";
        star.style.width = size.toFixed(2) + "px";
        star.style.height = size.toFixed(2) + "px";
        star.style.opacity = opacity.toFixed(2);
        fragment.appendChild(star);
      }
      starHost.appendChild(fragment);
    }

    /* ---------- Monthly / annual billing toggle ---------- */
    var toggle = root.querySelector(".sb-billing-toggle");
    if (!toggle) return;

    var buttons = Array.prototype.slice.call(toggle.querySelectorAll("[data-billing]"));
    const amounts = root.querySelectorAll(".sb-card__amount");

    function setBilling(period) {
      if (period !== "monthly" && period !== "annual") return;

      toggle.setAttribute("data-billing-state", period);
      buttons.forEach(function (button) {
        var active = button.getAttribute("data-billing") === period;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      });

      const monthly = period === 'monthly';
      if (currency === 'INR') root.querySelector('#rate-note').textContent = 'India pricing';
      root.querySelector('#annual-note').textContent = currency === 'INR'
        ? 'Save up to 30% with yearly billing' : 'Save up to 37% with yearly billing';
      for (const cell of root.querySelectorAll('[data-rate]')) {
        cell.textContent = planPrice(cell.dataset.tier, cell.dataset.rate);
      }
      for (const amount of amounts) {
        amount.textContent = planPrice(amount.dataset.tier, period);
        amount.classList.toggle('long-price', amount.textContent.length > 7);
        amount.nextElementSibling.textContent = monthly ? '/month' : '/year';
      }
    }

    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        setBilling(button.getAttribute("data-billing"));
      });
    });

    toggle.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      var current = toggle.getAttribute("data-billing-state") === "annual" ? "annual" : "monthly";
      var next = current === "annual" ? "monthly" : "annual";
      setBilling(next);
      var nextButton = buttons.filter(function (button) {
        return button.getAttribute("data-billing") === next;
      })[0];
      if (nextButton) nextButton.focus();
    });

    document.addEventListener('currencychange', () => setBilling(toggle.dataset.billingState));
    setBilling("annual");
  });
})();

// Touch browsers may skip :active on non-interactive card surfaces.
document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary) return;
  const card = event.target.closest('.sb-pricing .sb-card:not(.pair)');
  if (!card) return;
  card.classList.add('is-pressed');
  const controller = new AbortController();
  function release(e) {
    if (e.pointerId != null && e.pointerId !== event.pointerId) return;
    controller.abort();
    card.classList.remove('is-pressed');
  }
  for (const type of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(type, release, {signal: controller.signal});
  }
});
