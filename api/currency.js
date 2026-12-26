let snapshot;
let refreshAfter = 0;

async function getRates() {
  if (Date.now() >= refreshAfter) {
    try {
      const response = await fetch('https://api.frankfurter.dev/v2/rates?base=USD&quotes=INR,GBP,EUR,AUD,CAD,JPY,AED', {
        signal: AbortSignal.timeout(3000)
      });
      if (!response.ok) throw Error();
      const rows = await response.json();
      const rates = {};
      for (const {base, quote, rate} of rows) {
        if (base === 'USD' && Number.isFinite(rate) && rate > 0) rates[quote] = rate;
      }
      if (Object.keys(rates).length !== 7) throw Error();
      snapshot = {rates, date: rows[0].date};
      refreshAfter = Date.now() + 86400000;
    } catch {
      refreshAfter = Date.now() + 300000;
    }
  }
  return snapshot;
}

module.exports = async function currency(req, res) {
  const snapshot = await getRates();
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({country: req.headers['x-vercel-ip-country'], ...snapshot}));
};

module.exports.getRates = getRates;
