// Simulate added records without editing the installed game or published assets.
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
if (!process.env.SDV && fs.existsSync(".game-path"))
  process.env.SDV = fs.readFileSync(".game-path", "utf8").trim();
const original = require("./read.cjs");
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
require.cache[require.resolve("./read.cjs")].exports = read;
const { farms, rooms } = require("./discover.cjs")();
assert.ok(farms.some((f) => f.id === "TestFarm"));
assert.ok(rooms.has("FarmCave"));
const root = process.cwd();
const stage = fs.mkdtempSync(path.resolve(".update-test-"));
try {
  process.chdir(stage);
  fs.mkdirSync("public/assets", { recursive: true });
  require("./catalog.cjs");
  const cat = JSON.parse(fs.readFileSync("public/assets/items.json", "utf8"));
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
