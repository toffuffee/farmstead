const labels = require("../src/locales/catalog.json");
const read = require("./read.cjs"),
  { tex, save: savePng } = require("./maps.cjs"),
  { over, hasGroundShadow } = require("./pixels.cjs"),
  { PNG } = require("pngjs"),
  fs = require("fs");
const shaded = new Set();
function save(file, image) {
  savePng(file, image);
  if (hasGroundShadow(image)) shaded.add(file);
  else shaded.delete(file);
}
let catalog = {},
  recipes = read("Data/CraftingRecipes"),
  strings = {},
  english = {};
for (let k of ["Objects", "BigCraftables", "Buildings", "Furniture"]) {
  Object.assign(strings, read("Strings/" + k + ".ru-RU"));
  Object.assign(english, read("Strings/" + k));
}
function localized(s, table = strings) {
  return table[s.split(":").pop().replace("]", "")] || s;
}
let num = 0;
function cut(n, x, y, w, h) {
  let im = tex(n),
    out = new PNG({ width: w, height: h });
  PNG.bitblt(im, out, x, y, w, h, 0, 0);
  return out;
}
function add(id, name, cat, img, w = 1, h = 1, extra = {}) {
  let file = "s" + num++;
  save(file, img);
  catalog[id] = { name, cat, file, w, h, ...extra };
}
function bowlFrame(texture, building, season, watered) {
  const { SourceRect: bowl, SeasonOffset: offset } = building;
  const layer = building.DrawLayers.find((entry) => entry.DrawInBackground);
  const dx = season * offset.x, dy = season * offset.y;
  const base = layer.SourceRect;
  const frame = cut(layer.Texture || texture, base.x + dx, base.y + dy, base.width, base.height);
  // The next column after the bowl contains just the water surface.
  for (let column = 0; column <= Number(watered); column++) {
    const part = cut(texture, bowl.x + dx + column * bowl.width, bowl.y + dy, bowl.width, bowl.height);
    for (let i = 0; i < frame.data.length; i += 4)
      over(frame.data, i, part.data, i);
  }
  return frame;
}
let blds = read("Data/Buildings");
// The game's building shadow has separate caps and a repeatable middle tile.
const buildingShadows = new Map();
function buildingShadow(width) {
  if (!buildingShadows.has(width)) {
    const name = "building-shadow-" + width;
    const strip = new PNG({ width: width * 16, height: 16 });
    const source = tex("LooseSprites/Cursors");
    for (let x = 0; x < width; x++) {
      const part = x === 0 ? 0 : x === width - 1 ? 2 : 1;
      PNG.bitblt(source, strip, 656 + part * 16, 394, 16, 16, x * 16, 0);
    }
    savePng(name, strip);
    buildingShadows.set(width, name);
  }
  return buildingShadows.get(width);
}
for (let k of [
  ...new Set([
    "Barn",
    "Coop",
    "Silo",
    "Shed",
    "Stable",
    "Mill",
    "Well",
    "Fish Pond",
    "Greenhouse",
    "Farmhouse",
    "Cabin",
    "Junimo Hut",
    ...Object.keys(blds),
  ]),
]) {
  let b = blds[k],
    r = b.SourceRect;
  for (let v of [b, ...(b.Skins || [])]) {
    let id = v === b ? k : v.Id,
      n = v.Texture || b.Texture,
      w = b.Size.x,
      h = b.Size.y;
    const isBowl = k === "Pet Bowl";
    let im = isBowl ? bowlFrame(n, b, 0, false) : cut(
      n,
      k === "Farmhouse" ? 16 : r.x,
      r.y,
      w * 16,
      k === "Fish Pond" ? 80 : r.height || tex(n).height,
    );
    if (k === "Fish Pond")
      for (let i = 0; i < 6400; i++)
        if (
          im.data[i * 4 + 3] === 0 &&
          i % 80 > 7 &&
          i % 80 < 72 &&
          i > 640 &&
          i < 5760
        )
          im.data.writeUInt32BE(0x439edaff, i * 4);
    if (k === "Mill") {
      const { SourceRect: src, DrawPosition: pos } = b.DrawLayers.find(
        (layer) => layer.Id === "Default_WindSails",
      );
      const sails = cut(n, src.x, src.y, src.width, src.height);
      for (let y = 0; y < src.height; y++)
        for (let x = 0; x < src.width; x++) {
          const from = (y * src.width + x) * 4;
          over(im.data, ((y + pos.y) * im.width + x + pos.x) * 4, sails.data, from);
        }
    }
    add(
      id,
      k === "Farmhouse" ? labels.farmhouse : localized(v.Name || b.Name),
      "buildings",
      im,
      w,
      h,
      {
        en: v === b ? localized(b.Name, english) : id,
        cost: b.BuildCost,
        materials: b.BuildMaterials,
        allowsFloor: b.AllowsFlooringUnderneath,
        drawShadow: b.DrawShadow,
        groundShadow: b.DrawShadow ? buildingShadow(w) : undefined,
        ...(isBowl && { seasonal: true, petBowl: true }),
        interior: v.IndoorMap || b.IndoorMap || undefined,
        placementTiles: b.AdditionalPlacementTiles || undefined,
      },
    );
    if (isBowl) {
      for (const [season, suffix] of ["", "summer", "fall", "winter"].entries()) {
        const file = catalog[id].file + suffix;
        if (season) save(file, bowlFrame(n, b, season, false));
        save(file + "-watered", bowlFrame(n, b, season, true));
      }
    }
  }
}
let objects = read("Data/Objects"),
  big = read("Data/BigCraftables");
function item(id, isBig, cat, extra = {}) {
  let b = (isBig ? big : objects)[id],
    key = (isBig ? "b" : "o") + id;
  if (!b) throw Error(key);
  let n = b.Texture || (isBig ? "TileSheets/Craftables" : "Maps/springobjects"),
    cols = tex(n).width / 16,
    h = isBig ? 32 : 16;
  add(
    key,
    localized(b.DisplayName),
    cat,
    cut(
      n,
      (b.SpriteIndex % cols) * 16,
      Math.floor(b.SpriteIndex / cols) * h,
      16,
      h,
    ),
    1,
    1,
    {
      en: localized(b.DisplayName, english),
      ...extra,
      source: isBig ? "BigCraftables" : "Objects",
      indoorsOnly: b.CanBePlacedOutdoors === false,
      outdoorsOnly: b.CanBePlacedIndoors === false,
    },
  );
}
let floors = read("Data/FloorsAndPaths");
for (let [recipe, s] of Object.entries(recipes)) {
  let [m, , result, flag] = s.split("/"),
    id = result.split(" ")[0],
    isBig = flag === "true",
    floor = Object.values(floors).find((v) => v.ItemId === id);
  let cat = isBig ? "machines" : "markers";
  if (floor || /Fence|Gate/.test(recipe)) cat = "paths";
  else if (
    /Grass Starter|Sprinkler|Scarecrow|Tree Seed|Tea Sapling/.test(recipe)
  )
    cat = "plants";
  else if (/Brazier|Sign|Lamp-post|Campfire|Torch|Statue|Tub o/.test(recipe))
    cat = "decor";
  item(id, isBig, cat, {
    recipe,
    materials: m.match(/\S+ \S+/g).map((z) => {
      let [ItemId, Amount] = z.split(" ");
      return { ItemId, Amount };
    }),
  });
}
for (let [id, v] of Object.entries(floors)) {
  if (!catalog["o" + v.ItemId]) item(v.ItemId, false, "paths");
  let k = "o" + v.ItemId,
    b = catalog[k];
  b.floor = id;
  b.connectType = v.ConnectType;
  b.cornerSize = v.CornerSize;
  save(b.file, cut(v.Texture, v.Corner.x + 32, v.Corner.y + 16, 16, 16));
  save(b.file + "-tiles", cut(v.Texture, v.Corner.x, v.Corner.y, 64, 64));
  save(
    b.file + "-winter",
    cut(
      v.WinterTexture || v.Texture,
      (v.WinterCorner ?? v.Corner).x,
      (v.WinterCorner ?? v.Corner).y,
      64,
      64,
    ),
  );
}
for (const [id, { Texture }] of Object.entries(read("Data/Fences"))) {
  if (id === "325") continue;
  if (!catalog["o" + id]) item(id, false, "paths");
  let b = catalog["o" + id];
  b.fence = Number(Texture.match(/Fence(\d+)$/i)?.[1]) || id;
  save(b.file + "-fence", tex(Texture));
  save(b.file, cut(Texture, 16, 64, 16, 32));
}
const seasons = ["spring", "summer", "fall", "winter"];
const wild = read("Data/WildTrees");
savePng("tree-shadow", cut("LooseSprites/Cursors", 663, 1011, 41, 30));
function treeSheet(type, season) {
  const textures = wild[type].Textures.filter((t) => !t.Condition);
  return (
    textures.find((t) => t.Season === seasons.indexOf(season)) ??
    textures.find((t) => t.Season == null) ??
    wild[type].Textures[0]
  ).Texture;
}
function stumpFrame(type, season) {
  // Only clean standalone stumps. Mature trees use the same frame as a trunk.
  const frame = cut(treeSheet(type, season), 32, 96, 16, 32);
  const { data } = frame;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha > 0 && alpha < 224 && Math.max(data[i], data[i + 1], data[i + 2]) < 96)
      data.fill(0, i, i + 4);
  }
  return frame;
}
function matureTree(type, season) {
  const sheet = treeSheet(type, season);
  const tree = cut(sheet, 0, 0, 48, 96);
  // The trunk base is a separate sprite behind the crown, centered on the tile.
  const base = cut(sheet, 32, 96, 16, 32);
  for (let y = 0; y < base.height; y++) {
    for (let x = 0; x < base.width; x++) {
      const dest = ((64 + y) * tree.width + 16 + x) * 4;
      const src = (y * base.width + x) * 4;
      over(base.data, src, tree.data, dest);
      base.data.copy(tree.data, dest, src, src + 4);
    }
  }
  return tree;
}
const { treeLabels } = labels;
for (const [t, tree] of Object.entries(wild)) {
  const seed = objects[tree.SeedItemId?.replace(/^\(O\)/, "")]?.DisplayName;
  const [n, en] =
    treeLabels[t] ??
    (tree.SeedItemId === "MossySeed"
      ? [labels.rainTree + t, "Green Rain Tree " + t]
      : seed
        ? [localized(seed), localized(seed, english)]
        : [labels.tree + t, "Tree " + t]);
  add("t" + t, n, "plants", matureTree(t, "spring"), 1, 1, {
    en,
    tree: true,
    seasonal: true,
    wildType: t,
    groundShadow: "tree-shadow",
    winterStump: tree.IsStumpDuringWinter,
  });
  for (let s of ["summer", "fall", "winter"])
    save(
      catalog["t" + t].file + s,
      s === "winter" && tree.IsStumpDuringWinter
        ? stumpFrame(t, s)
        : matureTree(t, s),
    );
}
for (const [id, tree] of Object.entries(read("Data/FruitTrees"))) {
  const key = "fruit-" + id;
  const sprite = (col) =>
    cut(tree.Texture, col * 48, tree.TextureSpriteRow * 80, 48, 80);
  const name = localized(tree.DisplayName),
    en = localized(tree.DisplayName, english);
  add(key, name, "plants", sprite(4), 1, 1, {
    en,
    tree: true,
    seasonal: true,
    fruitType: id,
    groundShadow: "tree-shadow",
    fruitRow: tree.TextureSpriteRow,
  });
  for (let stage = 0; stage < 4; stage++) {
    add(key + "-" + stage, name, "", sprite(stage), 1, 1, { en, tree: true });
    if (stage) save(catalog[key].file + seasons[stage], sprite(4 + stage));
  }
}
for (let [seed, b] of Object.entries(read("Data/Crops"))) {
  let n = b.SpriteIndex,
    obj = objects[b.HarvestItemId];
  if (obj)
    add(
      "c" + seed,
      localized(obj.DisplayName),
      "plants",
      cut(
        b.Texture,
        (n % 2) * 128 + 16 * (b.DaysInPhase.length + 1),
        Math.floor(n / 2) * 32,
        16,
        32,
      ),
      1,
      1,
      { en: localized(obj.DisplayName, english) },
    );
}
add(
  "grass",
  labels.grass,
  "plants",
  cut("TerrainFeatures/grass", 0, 0, 15, 20),
  1,
  1,
  { seasonal: true, tufts: true },
);
for (const [season, y, blueY] of [
  ["", 0, 160],
  ["summer", 20, 180],
  ["fall", 40, 200],
  ["winter", 80, 220],
]) {
  const file = catalog.grass.file + season;
  if (season) save(file, cut("TerrainFeatures/grass", y >= 40 ? 30 : 0, y, 15, 20));
  for (let i = 0; i < 3; i++) {
    save(file + "-tuft" + i, cut("TerrainFeatures/grass", i * 15, y, 15, 20));
    save(file + "-blue" + i, cut("TerrainFeatures/grass", i * 15, blueY, 15, 20));
  }
}
add(
  "dirt",
  labels.dirt,
  "plants",
  cut("TerrainFeatures/hoeDirt", 0, 0, 16, 16),
);
// Dry soil uses the first 4x4 block, with the same neighbor masks as paths.
catalog.dirt.soilTiles = true;
save(catalog.dirt.file + "-tiles", cut("TerrainFeatures/hoeDirt", 0, 0, 64, 64));
save(catalog.dirt.file + "-winter", cut("TerrainFeatures/hoeDirtSnow", 0, 0, 64, 64));
save(catalog.dirt.file + "winter", cut("TerrainFeatures/hoeDirtSnow", 0, 0, 16, 16));
for (let id of [
  0, 2, 294, 295, 343, 450, 674, 675, 676, 784, 785, 786, 792, 793, 794, 882,
  883, 884,
])
  if (objects[id] && !catalog["o" + id]) item(id, false, "");
for (let id in big)
  if (
    !catalog["b" + id] &&
    (big[id].CanBePlacedOutdoors || big[id].CanBePlacedIndoors)
  )
    item(id, true, "decor");
// Stages 3 and 4 share the same tall sapling frame.
const youngFrames = {
  seed: [32, 128, 16, 16],
  sprout: [0, 128, 16, 16],
  shoot: [16, 128, 16, 16],
  sapling: [0, 96, 16, 32],
  stump: null,
};
for (const type of Object.keys(wild)) {
  for (const [stage, rect] of Object.entries(youngFrames)) {
    // Keep the original oak IDs for plans saved before tree types were tracked.
    const legacy = type === "1" && (stage === "sapling" || stage === "stump");
    const id = legacy ? stage : "t" + type + "-" + stage;
    const stump = stage === "stump";
    const frame = (season) => stump
      ? stumpFrame(type, season)
      : cut(treeSheet(type, season), ...rect);
    add(
      id,
      stump ? labels.stump : labels.sapling,
      id === "sapling" ? "plants" : "",
      frame("spring"),
      1,
      1,
      { tree: true, seasonal: true, en: stump ? "Stump" : "Sapling" },
    );
    for (const season of ["summer", "fall", "winter"])
      save(catalog[id].file + season, frame(season));
  }
}
for (let id of [600, 602, 622, 672, 752, 754, 756, 758])
  add(
    "rock" + id,
    labels.obstacle,
    "",
    cut("Maps/springobjects", (id % 24) * 16, Math.floor(id / 24) * 16, 32, 32),
    2,
    2,
  );
for (let id of [590, 95, "SeedSpot", 93, 463, 464])
  if (!catalog["o" + id] && objects[id]) item(id, false, "");
for (let id of ["o464", "o463", "o710", "o746", "o926", "oTentKit"])
  catalog[id].cat = "decor";
catalog.o710.outdoorsOnly = true;
for (const [n, v] of Object.entries(labels.buildings)) catalog[n].name = v;
const mailbox = blds.Farmhouse.DrawLayers.find(
  (layer) => layer.Id === "Default_Mailbox",
);
const rect = mailbox.SourceRect;
save("mailbox", cut(mailbox.Texture, rect.x, rect.y, rect.width, rect.height));
catalog.Farmhouse.mailbox = {
  x: mailbox.DrawPosition.x / 16,
  y: mailbox.DrawPosition.y / 16,
};
catalog.Farmhouse.keywords = labels.mailboxKeywords;
const house = blds.Farmhouse;
const { height: facadeHeight } = house.SourceRect;
catalog.Farmhouse.facades = [catalog.Farmhouse.file];
for (const stage of [1, 2]) {
  const file = "farmhouse-" + stage;
  save(
    file,
    cut(
      house.Texture,
      16,
      stage * facadeHeight,
      house.Size.x * 16,
      facadeHeight,
    ),
  );
  catalog.Farmhouse.facades.push(file);
}
catalog.b55.keywords = labels.statueKeywords;

const furnitureDefaults = {
  chair: [1, 2, 1, 1],
  bench: [2, 2, 2, 1],
  armchair: [2, 2, 2, 1],
  couch: [3, 2, 3, 1],
  dresser: [2, 2, 2, 1],
  table: [2, 3, 2, 2],
  "long table": [5, 3, 5, 2],
  rug: [3, 2, 3, 2],
  bookcase: [2, 3, 2, 1],
  lamp: [1, 3, 1, 1],
  painting: [2, 2, 2, 2],
  window: [1, 2, 1, 2],
  fireplace: [2, 5, 2, 1],
  torch: [1, 2, 1, 1],
  sconce: [1, 2, 1, 2],
};
for (const [id, record] of Object.entries(read("Data/Furniture"))) {
  const [
    internalName,
    type,
    size,
    footprint,
    ,
    ,
    restriction,
    name,
    index,
    texture,
  ] = record.split("/");
  const sheet = texture
    ? texture.replace(/\\\\+/g, "/")
    : "TileSheets/furniture";
  const columns = tex(sheet).width / 16;
  const defaults = furnitureDefaults[type] ?? [1, 2, 1, 1];
  const [width, height] =
    size === "-1" ? defaults : size.split(" ").map(Number);
  const [w, h] =
    footprint === "-1" ? defaults.slice(2) : footprint.split(" ").map(Number);
  const tile = Number(index || id);
  const x = (tile % columns) * 16;
  const y = Math.floor(tile / columns) * 16;
  const wall = ["painting", "window", "sconce"].includes(type);
  // Data/Furniture field 6 overrides the placement defaults for the type.
  const outsideByDefault =
    ["chair", "bench", "table", "long table", "decor", "torch"].includes(
      type,
    ) && !/ TV$/.test(internalName);
  add(
    "f" + id,
    localized(name),
    "furniture",
    cut(sheet, x, y, width * 16, height * 16),
    w,
    h,
    {
      onFloor: true,
      en: localized(name, english),
      wall,
      rug: type === "rug",
      furnitureType: type,
      indoorsOnly:
        restriction === "0" || (restriction === "-1" && !outsideByDefault),
      outdoorsOnly: restriction === "1",
    },
  );
}
if (!catalog.o178) item(178, false, "");
// The game describes standard sprinkler coverage as an adjacent tile count.
for (const [id, obj] of Object.entries(objects)) {
  if (!/sprinkler$/i.test(obj.Name)) continue;
  if (!catalog["o" + id]) item(id, false, "plants");
  const sprinkler = catalog["o" + id];
  const count = Number(
    localized(obj.Description, english).match(/(\d+) adjacent tiles/i)?.[1],
  );
  const radius = count === 4 ? 1 : (Math.sqrt(count + 1) - 1) / 2;
  if (Number.isInteger(radius) && radius > 0) {
    sprinkler.radius = radius;
    sprinkler.cross = count === 4;
    sprinkler.onFloor = true;
  } else console.error("Unrecognized sprinkler range:", obj.Name);
}
// Inventory items without placement rules are available only as planning markers.
const missingSprites = [];
for (const id of Object.keys(objects)) {
  if (catalog["o" + id]) continue;
  item(id, false, "markers", { marker: true });
  const file = "public/assets/" + catalog["o" + id].file + ".png";
  if (
    !PNG.sync.read(fs.readFileSync(file)).data.some((v, i) => i % 4 === 3 && v)
  ) {
    missingSprites.push({ id, name: objects[id].Name });
    delete catalog["o" + id];
    fs.unlinkSync(file);
  }
}
fs.writeFileSync(
  "public/assets/unsupported.json",
  JSON.stringify({ missingSprites }),
);
for (const [id, data] of Object.entries(catalog)) {
  if (
    id.startsWith("b") ||
    data.fence ||
    ["o325", "o93", "o599", "o621", "o645", "o463", "o464", "o746"].includes(id)
  )
    data.onFloor = true;
}
// Map bushes have a one-row footprint even when the foliage is taller.
const bushFrames = [
  [
    [0, 224],
    [32, 224],
    [64, 224],
    [96, 224],
  ],
  [
    [0, 0],
    [0, 96],
    [0, 48],
    [64, 48],
  ],
  [
    [0, 128],
    [48, 176],
    [48, 128],
    [0, 176],
  ],
];
for (const [size, frames] of bushFrames.entries()) {
  const width = size + 1;
  const id = "bush" + size;
  for (const [season, [x, y]] of frames.entries()) {
    const sprite = cut(
      "TileSheets/bushes",
      x,
      y,
      width * 16,
      size === 0 || y === 96 ? 32 : 48,
    );
    if (season === 0)
      add(id, labels.bush, "", sprite, width, 1, { seasonal: true });
    else
      save(catalog[id].file + ["", "summer", "fall", "winter"][season], sprite);
  }
}
const terrainNames = {
  t1: "Oak",
  t2: "Maple",
  t3: "Pine",
  t8: "Mahogany",
  grass: "Grass",
  dirt: "Tilled soil",
  sapling: "Sapling",
  stump: "Stump",
};
for (const [id, data] of Object.entries(catalog)) {
  const files = data.facades || (data.seasonal
    ? [data.file, ...seasons.slice(1).map((season) => data.file + season)]
    : [data.file]);
  const shadows = files.filter((file) => shaded.has(file));
  if (shadows.length) data.shadowFiles = shadows;
  data.en ??= terrainNames[id] || (id.startsWith("rock") ? "Obstacle" : "Bush");
  if (!data.materials) continue;
  data.materials = data.materials.map(({ ItemId, Amount }) => {
    const table = ItemId.startsWith("(BC)") ? big : objects;
    const name =
      table[ItemId.replace(/^\((BC|O)\)/, "")]?.DisplayName || ItemId;
    return [localized(name), Amount, localized(name, english)];
  });
}
const decorPath = "public/assets/house-decor.json";
if (!fs.existsSync(decorPath))
  fs.writeFileSync(decorPath, JSON.stringify({ items: [] }));
fs.writeFileSync("public/assets/items.json", JSON.stringify(catalog));
