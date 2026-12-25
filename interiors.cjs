const fs = require("node:fs");
module.exports = ({ parse, render, save }, names) => {
  const rooms = {};
  for (const name of names) {
    const { w, h, layers } = parse(name, true);
    const noSprinklers = [],
      diggable = [],
      treeSoil = [],
      walls = [];
    const mask = layers.Back.map((tile, i) => {
      if (tile?.p.WallID) walls.push(i);
      if (!tile || layers.Buildings?.[i] || layers.Buildings2?.[i]) return 0;
      const p = tile.p,
        y = Math.floor(i / w);
      if (p.WallID || p.NoFurniture || p.Water || p.Trough || p.NPCBarrier)
        return 0;
      if (
        (name.startsWith("FarmHouse") || name.startsWith("Shed")) &&
        !p.FloorID
      )
        return 0;
      if (name === "Greenhouse") {
        if (y < 8 || y >= 23) return 0;

        treeSoil.push(i);
      }
      if (name === "Cellar" && y < 6) return 0;
      if (p.Diggable) diggable.push(i);
      if (p.NoSprinklers) noSprinklers.push(i);
      if (p.CanPlantTrees) treeSoil.push(i);
      return 1;
    });
    rooms[name] = {
      w,
      h,
      mask,
      diggable,
      treeSoil,
      walls,
      restricted: [],
      noSprinklers,
    };
    save(
      name,
      render(layers, ["Back", "Back2", "Buildings", "Buildings2"], w, h),
    );
    save(name + "-front", render(layers, ["Front", "AlwaysFront"], w, h));
  }
  fs.writeFileSync("public/assets/interiors.json", JSON.stringify(rooms));
};
