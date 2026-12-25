const fs = require("fs"),
  x = require("xnb/dist/core/xnb-core.cjs"),
  plugin = require("xnb/dist/plugins/stardewvalley/index.module.js");
x.addReaders({
  ...require("xnb/dist/readers/xnb-readers.cjs"),
  ...plugin.readers,
});
for (const [key, s] of Object.entries(plugin.schemes)) {
  let updated = {};
  for (let [field, type] of Object.entries(s)) {
    if (key.endsWith(".FenceData") && field === "$HeldObjectDrawOffset") {
      updated.HeldObjectDrawOffset = type;
      continue;
    }
    updated[field] = type;
    if (field === "$ObjectDisplayName") updated.$ObjectColor = "String";
    if (key.endsWith(".ObjectData")) {
      if (field === "SpriteIndex")
        updated.ColorOverlayFromNextIndex = "Boolean";
      if (field === "$ArtifactSpotChances")
        Object.assign(updated, {
          CanBeGivenAsGift: "Boolean",
          CanBeTrashed: "Boolean",
        });
    }
    if (
      /\.(BuildingSkin|BuildingData)$/.test(key) &&
      field.replace("$", "") === "Name"
    )
      updated.$NameForGeneralType = "String";
  }
  if (key.endsWith(".IndoorItemAdd")) updated.ClearTile = "Boolean";
  if (key.endsWith(".BuffAttributesData"))
    for (let f of "CombatLevel AttackMultiplier Immunity KnockbackMultiplier WeaponSpeedMultiplier CriticalChanceMultiplier CriticalPowerMultiplier WeaponPrecisionMultiplier".split(
      " ",
    ))
      updated[f] = "Single";
  plugin.schemes[key] = updated;
}
x.addSchemes(plugin.schemes);
x.addEnum(plugin.enums);
console.log = console.debug = () => {};
const installation = require("./game-path.cjs").findGame();
if (!installation) throw Error("Stardew Valley not found. Set SDV or run npm run choose-game.");
read.content = require("node:path").join(installation.game, "Content");
function read(name) {
  const b = fs.readFileSync(
    read.content + "/" + name.replaceAll("\\", "/") + ".xnb",
  );
  return x.bufferToXnb(Uint8Array.from(b).buffer).content;
}
module.exports = read;
if (require.main === module)
  for (let f of process.argv.slice(2))
    try {
      let c = read(f);
      console.error(
        f,
        Object.keys(c).length,
        require("util")
          .inspect(c, { maxArrayLength: 15, depth: 3 })
          .slice(0, 320),
      );
    } catch (e) {
      console.error(f, e.message.slice(0, 200));
    }
