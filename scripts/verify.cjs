const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { PNG } = require("pngjs");
const read = (file) =>
  JSON.parse(fs.readFileSync("public/assets/" + file + ".json", "utf8"));
const cat = read("items"),
  rooms = read("interiors"),
  farms = read("farms");
const { groups } = require("./assets.cjs").validateManifest("public/assets");
for (const [group, ids] of Object.entries(groups)) assert.ok(ids.length, group);
assert.equal(new Set(farms.map((f) => f.id)).size, farms.length);
for (const b of Object.values(cat)) {
  if (b.groundShadow) {
    const shadow = PNG.sync.read(fs.readFileSync("public/assets/" + b.groundShadow + ".png"));
    assert.equal(shadow.width, b.tree ? 41 : b.w * 16);
    assert.equal(shadow.height, b.tree ? 30 : 16);
  }
  if (b.petBowl) {
    assert.equal(b.drawShadow, false);
    for (const season of ["", "summer", "fall", "winter"])
      assert.ok(fs.existsSync("public/assets/" + b.file + season + "-watered.png"));
  }
  if (b.interior) assert.ok(rooms[b.interior], b.interior);
  if (b.floor !== undefined)
    for (const suffix of ["-tiles", "-winter"])
      assert.ok(fs.existsSync("public/assets/" + b.file + suffix + ".png"));
  if (b.fence)
    assert.ok(fs.existsSync("public/assets/" + b.file + "-fence.png"));
  if (b.seasonal)
    for (const suffix of ["summer", "fall", "winter"]) {
      const im = PNG.sync.read(
        fs.readFileSync("public/assets/" + b.file + suffix + ".png"),
      );
      assert.ok(
        im.data.some((v, i) => i % 4 === 3 && v),
        b.name + " " + suffix,
      );
    }
}
for (const [name, data] of Object.entries(rooms)) {
  assert.equal(data.mask.length, data.w * data.h);
  assert.ok(data.mask.includes(1));
  assert.ok(data.diggable.every((i) => data.mask[i]));
  for (const suffix of ["", "-front"]) {
    const png = PNG.sync.read(
      fs.readFileSync("public/assets/" + name + suffix + ".png"),
    );
    assert.equal(png.width, data.w * 16);
    assert.equal(png.height, data.h * 16);
  }
}
for (const id of groups.wildTrees) {
  const type = cat[id].wildType;
  for (const stage of ["seed", "sprout", "shoot", "sapling", "stump"]) {
    const item = cat["t" + type + "-" + stage] || (type === "1" && cat[stage]);
    assert.ok(item.seasonal);
    for (const suffix of ["", "summer", "fall", "winter"]) {
      const file = "public/assets/" + item.file + suffix + ".png";
      const frame = PNG.sync.read(fs.readFileSync(file));
      assert.equal(frame.width, 16);
      assert.equal(
        frame.height,
        ["sapling", "stump"].includes(stage) ? 32 : 16,
      );
      assert.ok(
        frame.data.some((v, i) => i % 4 === 3 && v),
        file,
      );
    }
  }
}
for (const b of Object.values(cat)) {
  const im = PNG.sync.read(fs.readFileSync("public/assets/" + b.file + ".png"));
  assert.ok(
    im.data.some((x) => x),
    b.name,
  );
}
for (let n = 0; n < farms.length; n++) {
  const { w, h, mask, restricted, noSprinklers, diggable, treeSoil, water = [] } = read(
    "map" + n,
  );
  assert.equal(w * h, mask.length);
  assert.ok(water.every((i) => mask[i] === 0));
  for (const cells of [restricted, noSprinklers, diggable, treeSoil])
    assert.ok(cells.every((index) => mask[index] > 0));
  assert.ok(mask.some(Boolean));
  for (let s = 0; s < 4; s++) {
    for (const suffix of ["", "-front", "-canopy"]) {
      const png = PNG.sync.read(
        fs.readFileSync(`public/assets/map${n}-${s}${suffix}.png`),
      );
      assert.equal(w * 16, png.width);
      assert.equal(h * 16, png.height);
    }
  }
}
console.log("Catalog and maps verified");
