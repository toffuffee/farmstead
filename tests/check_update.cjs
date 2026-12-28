// Simulate added records without editing the installed game or published assets.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const original = require("../scripts/read.cjs");
function read(table) {
  const data = original(table);
  switch (table) {
    case "Data/AdditionalFarms":
      data.push({ ID: "TestFarm", MapName: "Farm", TooltipStringPath: "" });
      break;
    case "Data/Buildings":
      data.TestShed = { ...data.Shed, IndoorMap: "FarmCave", Skins: [] };
      break;
    case "Data/WildTrees":
      data.TestTree = data[1];
      break;
    case "Data/FruitTrees":
      data.TestFruit = data[628];
      break;
    case "Data/BigCraftables":
      data.TestMachine = data[8];
      break;
    case "Data/Objects":
      data.TestObject = data[309];
      break;
  }
  return data;
}
read.content = original.content;
require.cache[require.resolve("../scripts/read.cjs")].exports = read;
const { farms, rooms } = require("../scripts/discover.cjs")();
assert.ok(farms.some((f) => f.id === "TestFarm"));
assert.ok(rooms.has("FarmCave"));
const root = process.cwd();
const stage = fs.mkdtempSync(path.resolve(".update-test-"));
try {
  process.chdir(stage);
  fs.mkdirSync("public/assets", { recursive: true });
  require("../scripts/catalog.cjs");
  const cat = JSON.parse(fs.readFileSync("public/assets/items.json", "utf8"));
  const { parse, render } = require("../scripts/maps.cjs");
  const { layers, w, h } = parse("Farm", true);
  const ground = render(layers, ["Back"], w, h, "winter").data;
  const terrain = render(layers, ["Back", "Back2", "Buildings", "Buildings2"], w, h, "winter").data;
  for (let i = 3; i < ground.length; i += 4)
    if (ground[i] === 255) assert.equal(terrain[i], 255, "Overlay erased opaque ground");
  assert.ok(cat.t3.shadowFiles.includes(cat.t3.file + "winter"));
  const { PNG } = require("pngjs");
  const bowl = read("Data/Buildings")["Pet Bowl"];
  for (const skin of [bowl, ...bowl.Skins]) {
    const item = cat[skin.Id || "Pet Bowl"];
    assert.equal(item.drawShadow, false);
    const sheet = require("../scripts/maps.cjs").tex(skin.Texture);
    for (const [season, suffix] of ["", "summer", "fall", "winter"].entries()) {
      const file = "public/assets/" + item.file + suffix;
      const dry = PNG.sync.read(fs.readFileSync(file + ".png"));
      const full = PNG.sync.read(fs.readFileSync(file + "-watered.png"));
      const base = new PNG({ width: 32, height: 32 });
      PNG.bitblt(sheet, base, 0, season * 32, 32, 32, 0, 0);
      assert.deepEqual(dry.data.subarray(16 * 32 * 4), base.data.subarray(16 * 32 * 4));
      assert.ok(dry.data.some((v, i) => i >= 16 * 32 * 4 && v));
      assert.notDeepEqual(full.data, dry.data);
      assert.deepEqual(full.data.subarray(16 * 32 * 4), dry.data.subarray(16 * 32 * 4));
    }
  }
  const stump = PNG.sync.read(fs.readFileSync("public/assets/" + cat.stump.file + "winter.png"));
  const sheet = require("../scripts/maps.cjs").tex(
    original("Data/WildTrees")["1"].Textures.find(t => t.Season === 3 && !t.Condition).Texture,
  );
  const source = new PNG({ width: 16, height: 32 });
  PNG.bitblt(sheet, source, 32, 96, 16, 32, 0, 0);
  for (let i = 0; i < source.data.length; i += 4) {
    if (source.data[i + 3] < 224 && source.data[i] === 0 &&
        source.data[i + 1] === 0 && source.data[i + 2] === 0)
      assert.equal(stump.data[i + 3], 0, "Winter stump still casts a baked shadow");
    else assert.equal(stump.data.readUInt32LE(i), source.data.readUInt32LE(i));
  }
  for (const id of [
    "TestShed",
    "tTestTree",
    "fruit-TestFruit",
    "bTestMachine",
    "oTestObject",
  ])
    assert.ok(cat[id]?.cat, id);
  assert.equal(cat.TestShed.interior, "FarmCave");
  console.error(
    "New farm, room, building, machine, inventory item and tree records detected",
  );
} finally {
  process.chdir(root);
  fs.rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
}
