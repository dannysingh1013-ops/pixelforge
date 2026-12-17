import test from "node:test";
import assert from "node:assert/strict";
import { packages, cheapest, demoDiscount } from "../demo-catalog.js";

for (const period of ["monthly", "yearly"]) {
  test(period + " capacity boundaries", () => {
    packages.forEach((p, i) => {
      assert.equal(cheapest(p.images, period), p);
      assert.equal(cheapest(p.images + 1, period), packages[i + 1]);
      assert(Number.isSafeInteger(p[period]));
    });
  });
}
test("yearly savings and first-bill offer", () => {
  const [basic, pro] = packages;
  const max = packages.find((p) => p.images === 60000);
  assert.deepEqual(
    [basic, pro, max].map((p) => p.monthly * 12 - p.yearly),
    [4800, 16800, 75600],
  );
  assert.equal(demoDiscount("PREVIEW10", pro, "yearly"), 2520);
  assert.equal(demoDiscount("PREVIEW10", basic, "yearly"), 0);
  assert.equal(demoDiscount("PREVIEW10", pro, "monthly"), 0);
  assert.equal(demoDiscount("invalid", pro, "yearly"), 0);
});
