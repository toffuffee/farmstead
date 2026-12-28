const read = require("./read.cjs"),
  { PNG } = require("pngjs"),
  fs = require("fs");
const { over } = require("./pixels.cjs");
const cache = {};
function tex(n) {
  if (!cache[n]) {
    const { width, height, data } = read(n).export;
    cache[n] = new PNG({ width, height });
    cache[n].data = Buffer.from(data);
  }
  return cache[n];
}
function save(name, p) {
  fs.writeFileSync("public/assets/" + name + ".png", PNG.sync.write(p));
}
function parse(name, indoor = false) {
  const b = Buffer.from(
    read("Maps/" + (indoor ? "" : "Farm") + name).export.data,
  );
  let i = 6;
  function int() {
    i += 4;
    return b.readInt32LE(i - 4);
  }
  function str() {
    let l = int();
    i += l;
    return b.toString("utf8", i - l, i);
  }
  function props() {
    let o = {};
    for (let n = int(); n--;) {
      let k = str(),
        t = b[i++];
      o[k] = t === 3 ? str() : t === 0 ? b[i++] : int();
    }
    return o;
  }
  str();
  str();
  let meta = props(),
    sheets = {},
    layers = {};
  for (let n = int(); n--;) {
    let id = str();
    str();
    let img = str().replace(/\.png/i, "");
    i += 32;
    let p = props(),
      tiles = {};
    for (let [k, v] of Object.entries(p)) {
      let [, idx, key] = k.split("@").slice(1);
      (tiles[idx] ??= {})[key] = v;
    }
    sheets[id] = { img, tiles };
  }
  let w, h, cur;
  function tile() {
    let idx = int();
    i++;
    let p = props();
    return { idx, img: cur.img, p: { ...cur.tiles[idx], ...p } };
  }
  function sequence(n) {
    let a = [];
    while (a.length < n) {
      let t = String.fromCharCode(b[i++]);
      if (t === "T") cur = sheets[str()];
      else if (t === "N") a.push(...Array(int()).fill(null));
      else if (t === "S") a.push(tile());
      else if (t === "A") {
        int();
        let old = cur;
        let v = sequence(int())[0];
        cur = old;
        props();
        a.push(v);
      } else throw Error(t + " " + i);
    }
    return a;
  }
  for (let n = int(); n--;) {
    let id = str();
    i++;
    str();
    w = int();
    h = int();
    i += 8;
    props();
    layers[id] = sequence(w * h);
  }
  return { meta, layers, w, h };
}
module.exports = { tex, save, parse, render };
if (require.main === module) {
  fs.mkdirSync("public/assets", { recursive: true });
  const { farms, rooms } = require("./discover.cjs")();
  fs.writeFileSync("public/assets/farms.json", JSON.stringify(farms));
  for (const [id, farm] of farms.entries()) {
    let { layers, w, h } = parse(farm.map, true);
    const restricted = [],
      water = [],
      noSprinklers = [],
      diggable = [],
      treeSoil = [];
    const mask = layers.Back.map((tile, i) => {
      const ground = tile?.p;
      const obstacle = layers.Buildings?.[i]?.p;
      // Shoreline graphics and bridges may have water underneath them.
      if (ground?.Water && !obstacle && !layers.Buildings2?.[i])
        water.push(i);
      if (
        !ground ||
        ground.Water ||
        ground.Passable === "F" ||
        layers.Buildings2?.[i] ||
        (obstacle && obstacle.Passable !== "T")
      )
        return 0;

      // The spouse patio accepts flooring even where placed objects are forbidden.
      if (ground.NoFurniture === "total") return 0;
      if (ground.NoFurniture || /^f$/i.test(ground.placeable))
        restricted.push(i);
      if (ground.NoSprinklers || obstacle?.NoSprinklers) noSprinklers.push(i);
      if (ground.Diggable) diggable.push(i);
      if (
        ground.CanPlantTrees ||
        (ground.Diggable && !/^(trees?|all)$/i.test(ground.NoSpawn))
      )
        treeSoil.push(i);

      const buildable =
        ground.Buildable === undefined
          ? ground.Diggable
          : ground.Buildable === 1 || /^t$/i.test(ground.Buildable);
      return buildable ? 2 : 1;
    });
    const bushes = [];
    layers.Paths?.forEach((tile, i) => {
      if (tile && [24, 25, 26].includes(tile.idx))
        bushes.push({
          id: "bush" + (26 - tile.idx),
          x: i % w,
          y: Math.floor(i / w),
        });
    });
    fs.writeFileSync(
      "public/assets/map" + id + ".json",
      JSON.stringify({
        w,
        h,
        mask,
        bushes,
        water,
        restricted,
        noSprinklers,
        diggable,
        treeSoil,
      }),
    );
    for (let [s, season] of ["spring", "summer", "fall", "winter"].entries()) {
      const groups = [
        ["", ["Back", "Back2", "Buildings", "Buildings2"]],
        ["-front", ["Front", "Front2", "Front3"]],
        ["-canopy", ["AlwaysFront", "AlwaysFront2", "AlwaysFront3"]],
      ];
      for (const [suffix, keys] of groups)
        save("map" + id + "-" + s + suffix, render(layers, keys, w, h, season));
    }
  }
  require("./interiors.cjs")({ parse, render, save }, rooms);
}
function render(layers, keys, w, h, season = "spring") {
  const p = new PNG({ width: w * 16, height: h * 16 });
  for (const key of keys) {
    layers[key]?.forEach((t, i) => {
      if (!t) return;
      let n = t.img.replace("spring", season),
        im = tex("Maps/" + n),
        cols = im.width / 16;
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          let from =
              ((Math.floor(t.idx / cols) * 16 + y) * im.width +
                (t.idx % cols) * 16 +
                x) *
              4,
            to =
              ((Math.floor(i / w) * 16 + y) * p.width + (i % w) * 16 + x) * 4;
          over(p.data, to, im.data, from);
        }
    });
  }
  return p;
}
