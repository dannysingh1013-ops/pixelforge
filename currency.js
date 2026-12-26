const selector = document.querySelector('#currency');
const countries = {IN:'INR', GB:'GBP', US:'USD', CA:'CAD', AU:'AUD', JP:'JPY', AE:'AED'};
for (const country of 'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ')) {
  countries[country] = 'EUR';
}
const rates = {USD:1, INR:92.78, GBP:0.78216, EUR:0.93534, CAD:1.4356, AUD:1.5363, JPY:161.95, AED:3.6725};
let date = '2026-12-26';
let country = new Intl.Locale(navigator.language).region;
let formatter;
export let currency;
const key = 'pixelforge-currency';
selector.add(new Option('Automatic', 'auto'));
for (const code of Object.keys(rates)) selector.add(new Option(code, code));
try {
  const saved = localStorage.getItem(key);
  if (Object.hasOwn(rates, saved)) selector.value = saved;
} catch {}

export function money(cents) {
  return formatter.format(cents * rates[currency] / 100);
}

function apply() {
  const automatic = countries[country] || 'USD';
  selector.options[0].text = 'Automatic · ' + automatic;
  currency = selector.value === 'auto' ? automatic : selector.value;
  formatter = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : navigator.language, {
    style: 'currency', currency, minimumFractionDigits: currency === "INR" ? 2 : 0
  });
  document.querySelector('#rate-note').textContent = currency === 'USD' ? 'USD base prices' : currency + ' estimates · rates as of ' + date;
  for (const node of document.querySelectorAll('[data-usd]')) {
    node.textContent = money(Number(node.dataset.usd) * 100);
  }
  document.dispatchEvent(new Event('currencychange'));
}
selector.onchange = () => {
  try { localStorage.setItem(key, selector.value); } catch {}
  apply();
};
apply();
fetch('/api/currency').then(response => response.json()).then(data => {
  country = data.country || country;
  if (data.rates) {
    Object.assign(rates, data.rates);
    date = data.date;
  }
  apply();
}).catch(() => {});

export function estimatedINR(cents) {
  return (cents * rates.INR / 100).toLocaleString('en-IN', {style:'currency',currency:'INR'});
}
