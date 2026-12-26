// Illustrative web processing packages only. Never used to authorize processing.
// Each capacity is [images/month, monthly cents, annual cents].
export const demoCatalog = [
  {
    name: "Basic",
    audience: "For occasional site and portfolio updates.",
    levels: [[5000, 900, 6000]],
  },
  {
    name: "Pro",
    audience: "For designers shipping assets every week.",
    levels: [[20000, 3500, 25200]],
  },
  {
    name: "Max",
    audience: "For high-volume catalogs and asset libraries.",
    levels: [
      [40000, 7000, 33600],
      [60000, 10500, 50400],
      [80000, 14000, 67200],
      [100000, 17500, 84000],
    ],
  },
];
export const packages = demoCatalog.flatMap(({ name, levels }) =>
  levels.map(([images, monthly, yearly]) => ({
    name,
    images,
    monthly,
    yearly,
  })),
);
export function cheapest(volume, period) {
  return packages
    .filter((p) => p.images >= volume)
    .sort((a, b) => a[period] - b[period])[0];
}
export function demoDiscount(code, p, period) {
  return code === "PREVIEW10" && p.name === "Pro" && period === "yearly"
    ? Math.round(p.yearly / 10)
    : 0;
}

const businesses = [20, 40, 80, 160, 240, 400, 500, 750, 1000, 1500];
export function extraPlans(index, count) {
  const k = businesses[index];
  return {
    Business: {
      name: "Business",
      images: k * 1000,
      monthly: k * 250,
      yearly: k * 1440,
    },
    Pack: {
      name: "Pack",
      images: count * 2000,
      price: Math.round((count * 1999) / 5),
    },
  };
}

export function checkoutPrice({chosen, period, images, offer}) {
  if (!['monthly', 'yearly'].includes(period) || !Number.isSafeInteger(images)) return null;
  if (chosen === 'Pack') {
    const count = images / 2000;
    return Number.isInteger(count) && count >= 1 && count <= 250 ? extraPlans(0,count).Pack.price : null;
  }
  if (chosen === 'Business') {
    const index = businesses.indexOf(images / 1000);
    return index >= 0 ? extraPlans(index,1).Business[period] : null;
  }
  const plan = packages.find(p => p.name === chosen && p.images === images);
  return plan ? plan[period] - demoDiscount(offer, plan, period) : null;
}
