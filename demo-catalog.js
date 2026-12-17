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
