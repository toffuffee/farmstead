const assert = require("node:assert/strict");
const { over, hasGroundShadow } = require("../scripts/pixels.cjs");

function composite(background, foreground) {
  const dst = Buffer.from(background);
  over(dst, 0, Buffer.from(foreground), 0);
  return [...dst];
}

const snow = [253, 255, 255, 255];
assert.deepEqual(composite(snow, [0, 0, 0, 92]), [162, 163, 163, 255]);
assert.deepEqual(composite(snow, [30, 20, 10, 0]), snow);
assert.deepEqual(composite([0, 0, 0, 0], snow), snow);
assert.deepEqual(composite([0, 0, 255, 128], [255, 0, 0, 128]), [170, 0, 85, 192]);

const sprite = { width: 3, height: 12, data: Buffer.alloc(3 * 12 * 4) };
const row = Buffer.from([0, 0, 0, 87, 0, 0, 0, 87, 0, 0, 0, 151]);
row.copy(sprite.data);
assert.equal(hasGroundShadow(sprite), false);
row.copy(sprite.data, sprite.data.length - row.length);
assert.equal(hasGroundShadow(sprite), true);
