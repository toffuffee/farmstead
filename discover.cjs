const fs = require("node:fs");
const read = require("./read.cjs");

// Save IDs 0–6 are positional. Additional farms are registered by string ID.
const vanilla = [
  "Farm",
  "Farm_Fishing",
  "Farm_Foraging",
  "Farm_Mining",
  "Farm_Combat",
  "Farm_FourCorners",
  "Farm_Island",
];
function displayName(entry, lang) {
  const [file, key] = (entry.TooltipStringPath || "").split(":");
  if (key && fs.existsSync(read.content + "/" + file + lang + ".xnb"))
    return read(file + lang)[key]?.split("_")[0];
}
module.exports = function discover() {
  const files = fs
    .readdirSync(read.content + "/Maps")
    .filter((n) => /^[^.]+\.xnb$/i.test(n))
    .map((n) => n.slice(0, -4))
    .sort();
  const farms = vanilla.map((map) => ({ map, id: map }));
  for (const entry of Object.values(read("Data/AdditionalFarms"))) {
    const map = entry.MapName.replace(/^Maps[\\/]/, "");
    farms.push({
      map,
      id: entry.ID,
      ru: displayName(entry, ".ru-RU"),
      en: displayName(entry, ""),
    });
  }
  const rooms = new Set(
    files.filter((n) => /^(?:FarmHouse|Cellar)\d*$/i.test(n)),
  );
  for (const building of Object.values(read("Data/Buildings"))) {
    for (const variant of [building, ...(building.Skins || [])])
      if (variant.IndoorMap) rooms.add(variant.IndoorMap);
  }
  for (const name of files) {
    if (
      /^Farm_Greenhouse_Dirt/.test(name) ||
      !/^Farm_/i.test(name) ||
      farms.some((f) => f.map === name) ||
      rooms.has(name)
    )
      continue;
    const data = require("./maps.cjs").parse(name, true);
    if (
      data.layers.Back &&
      (data.meta.FarmHouseEntry ||
        data.meta.GreenhouseLocation ||
        data.meta.BusStopEntry)
    )
      farms.push({ map: name, id: name });
    else console.error("Unregistered map, review:", name);
  }
  for (const name of [...rooms, ...farms.map((f) => f.map)]) {
    if (!files.includes(name) || /[\\/:]/.test(name))
      throw Error("Missing or unsupported map: " + name);
  }
  return { farms, rooms };
};
