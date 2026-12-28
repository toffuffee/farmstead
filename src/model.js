import { t } from "./i18n.js";
export function demo(cat, mask) {
  const items = [],
    add = (id, x, y) => items.push({ id, x, y });
  let seed = 73;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function rect(id, x, y, w, h, p = 1) {
    for (let i = x; i < x + w; i++)
      for (let j = y; j < y + h; j++) if (rand() < p) add(id, i, j);
  }
  function field(x, y, a, b) {
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        let l = x + 6 * i,
          t = y + 6 * j;
        for (let u = 0; u < 5; u++)
          for (let v = 0; v < 5; v++)
            add(u === 2 && v === 2 ? "o645" : i === j ? a : b, l + u, t + v);
      }
    add("b8", x + 5, y + 5);
  }
  function pen(x, y, w, h) {
    rect("grass", x + 1, y + 1, w - 2, h - 2, 0.81);
    for (let i = 0; i < w; i++)
      if (i !== Math.floor(w / 2)) add("o322", x + i, y + h - 1);
    for (let i = 0; i < h - 1; i++) {
      add("o322", x, y + i);
      add("o322", x + w - 1, y + i);
    }
  }
  for (let [x, y, w, h] of [
    [39, 7, 2, 43],
    [8, 19, 64, 2],
    [9, 34, 59, 2],
    [23, 11, 2, 43],
    [54, 18, 2, 40],
    [9, 21, 2, 13],
    [25, 48, 13, 2],
    [43, 48, 11, 2],
    [62, 17, 2, 2],
    [30, 16, 2, 3],
    [15, 17, 2, 2],
    [47, 17, 2, 2],
    [41, 56, 13, 2],
    [11, 50, 12, 2],
  ])
    rect("o411", x, y, w, h);
  add("Deluxe Barn", 12, 13);
  add("Silo", 7, 12);
  add("Silo", 19, 12);
  add("Greenhouse", 27, 10);
  add("Coop", 45, 14);
  add("Farmhouse", 59, 12);
  add("Shipping Bin", 70, 16);
  add("Stable", 55, 14);
  add("Mill", 15, 41);
  add("Shed", 59, 41);
  add("Well", 47, 50);
  add("Fish Pond", 27, 40);
  add("Fish Pond", 34, 40);
  add("Junimo Hut", 47, 40);
  pen(12, 21, 10, 12);
  pen(44, 21, 9, 12);
  field(27, 22, "c490", "c485");
  field(57, 22, "c431", "c745");
  field(56, 48, "c490", "c481");
  for (let x of [6, 10, 13, 19])
    for (let y of [41, 46, 54, 59])
      if ((y !== 41 && y !== 46) || x < 12)
        add(["t1", "t2", "t8"][Math.floor(rand() * 3)], x, y);
  for (let x of [26, 35, 42, 52, 57, 67])
    for (let y of [18, 33, 36, 47]) add("b152", x, y);
  for (let x of [35, 37, 43, 51, 53, 69, 71])
    for (let y of [12, 16]) add(x % 3 ? "t1" : "t2", x, y);
  for (let i = 0; i < 10; i++) {
    add("b10", 43 + i, 45);
    add("c431", 43 + i, 44);
    add("c453", 43 + i, 43);
  }
  for (let i = 0; i < 6; i++) add("b12", 59 + i, 46);
  rect("c431", 27, 17, 3, 1);
  rect("c431", 32, 17, 2, 1);
  for (let [x, y, w, h] of [
    [3, 11, 3, 9],
    [3, 32, 5, 28],
    [69, 36, 7, 25],
    [25, 9, 2, 9],
    [8, 55, 14, 6],
    [44, 53, 9, 2],
    [12, 39, 2, 8],
    [51, 37, 3, 10],
    [36, 9, 3, 9],
    [69, 18, 7, 9],
    [7, 37, 3, 10],
    [57, 38, 2, 9],
    [21, 39, 2, 10],
  ]) {
    for (let i = x; i < x + w; i++)
      for (let j = y; j < y + h; j++)
        if (rand() < 0.74)
          add(rand() < 0.085 ? (rand() < 0.5 ? "t1" : "t3") : "grass", i, j);
  }
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) add("c474", 26 + i, 52 + j);
  const used = new Set();
  const clean = items
    .sort((a, b) => priority(a) - priority(b))
    .filter((o) => {
      const b = cat[o.id],
        keys = [];
      for (let y = o.y; y < o.y + b.h; y++)
        for (let x = o.x; x < o.x + b.w; x++) {
          const key = y * 80 + x;
          if (used.has(key) || !mask[key]) return false;
          keys.push(key);
        }
      keys.forEach((i) => used.add(i));
      return true;
    });
  function priority(o) {
    return cat[o.id].w > 1
      ? 0
      : o.id === "grass"
        ? 4
        : cat[o.id].floor
          ? 2
          : o.id.startsWith("t")
            ? 3
            : 1;
  }
  return { name: t("sunny"), demo: true, map: 0, season: 0, items: clean };
}
export const seasons = ["spring", "summer", "fall", "winter"];
export const mapLabels = [
  "standard",
  "river",
  "forest",
  "hill",
  "wild",
  "corners",
  "beach",
  "meadow",
];
export function mapIndex(value, maps) {
  const index = maps.findIndex((m) => m.id === value || m.map === value);
  if (index >= 0) return index;
  const n = Number(value);
  if (Number.isInteger(n) && maps[n]) return n;
  throw Error(t("unsupported"));
}
export function parseSave(raw, cat, source, maps) {
  if (raw.trimStart().startsWith("{")) {
    let p = JSON.parse(raw);
    p.map = mapIndex(p.mapId ?? p.map, maps);
    if (
      typeof p.name !== "string" ||
      !Number.isInteger(p.map) ||
      !maps[p.map] ||
      !Number.isInteger(p.season) ||
      !seasons[p.season] ||
      !Array.isArray(p.items) ||
      p.items.length > 30000 ||
      p.items.some(
        (o) =>
          typeof o.id !== "string" ||
          !Object.hasOwn(cat, o.id) ||
          ![o.x, o.y].every((n) => Number.isInteger(n) && n >= 0 && n < 256),
      )
    )
      throw Error(t("invalid"));
    return p;
  }
  let doc = new DOMParser().parseFromString(raw, "text/xml");
  const get = (el, k) => el?.querySelector(":scope > " + k)?.textContent || "",
    type = (e) => e.getAttribute("xsi:type");
  let r = doc.documentElement,
    f = [...r.querySelectorAll("locations > GameLocation")].find(
      (e) => get(e, "name") === "Farm",
    );
  if (!f || doc.querySelector("parsererror")) throw Error(t("mainFile"));
  let map = mapIndex(get(r, "whichFarm") || 0, maps),
    items = [],
    skipped = 0;
  if (!maps[map]) throw Error(t("unsupported"));
  source.gameId = get(r, "uniqueIDForThisGame");
  const rooms = {};
  function readItems(f, items) {
    const add = (id, x, y) => {
      if (!Object.hasOwn(cat, id)) {
        skipped++;
        return;
      }
      items.push({ id, x: +x, y: +y });
    };
    if (get(f, "name") === "Farm") {
      for (const b of f.querySelectorAll(":scope > buildings > *")) {
        const skin = get(b, "skinId");
        const id = Object.hasOwn(cat, skin) ? skin : get(b, "buildingType");
        add(id, get(b, "tileX"), get(b, "tileY"));
        if (cat[id]?.petBowl && get(b, "watered") === "true")
          items.at(-1).watered = true;
        const indoors = b.querySelector(":scope > indoors");
        const kind = cat[id]?.interior;
        if (!indoors || !kind) continue;
        const roomId =
          kind === "Greenhouse" ? "glass" : "building" + items.length;
        items.at(-1).roomId = roomId;
        rooms[roomId] = { kind, items: [] };
        readItems(indoors, rooms[roomId].items);
      }
    }
    for (let a of f.querySelectorAll(
      ":scope > terrainFeatures > item, :scope > objects > item",
    )) {
      let o = a.querySelector("value > *"),
        id = get(o, "itemId") || get(o, "parentSheetIndex"),
        k = (get(o, "bigCraftable") === "true" ? "b" : "o") + id;
      switch (type(o)) {
        case "Flooring":
          k = Object.keys(cat).find(
            (i) => cat[i].floor === get(o, "whichFloor"),
          );
          break;
        case "HoeDirt":
          k = "c" + get(o.querySelector("crop"), "seedIndex");
          if (!cat[k]) k = "dirt";
          break;
        case "Tree": {
          k = "t" + get(o, "treeType");
          if (!cat[k]) break;
          // Winter can set the stump flag even on a newly sprouted mushroom tree.
          const growth = get(o, "growthStage");
          const young = ["seed", "sprout", "shoot", "sapling", "sapling"][growth];
          const stage = young ?? (get(o, "stump") === "true"
            ? "stump"
            : growth ? null : "sapling");
          if (stage) k = cat[k + "-" + stage] ? k + "-" + stage : stage;
          break;
        }
        case "FruitTree": {
          const treeId = get(o, "treeId")
            .trim()
            .replace(/^\(O\)/, "");
          const row = get(o, "treeType");
          k = treeId
            ? "fruit-" + treeId
            : Object.keys(cat).find((key) => String(cat[key].fruitRow) === row);
          const stage = get(o, "growthStage");
          if (stage && cat[k + "-" + stage]) k += "-" + stage;
          break;
        }
        case "Grass":
          k = "grass";
          break;
        case "CrabPot":
          k = "o710";
          break;
        case "Fence":
          k =
            get(o, "isGate") === "true"
              ? "o325"
              : cat[k]?.fence
                ? k
                : Object.keys(cat).find(
                    (key) => String(cat[key].fence) === get(o, "whichType"),
                  ) || k;
          break;
      }
      add(k, get(a, "key X"), get(a, "key Y"));
      if (k === "grass" && cat.grass) {
        const density = Number(get(o, "numberOfWeeds"));
        if (Number.isInteger(density) && density >= 1 && density <= 4)
          items.at(-1).density = density;
        if (Number(get(o, "grassSourceOffset")) >= 160)
          items.at(-1).blueGrass = true;
      }
    }
    for (const furniture of f.querySelectorAll(":scope > furniture > *")) {
      const id = get(furniture, "itemId") || get(furniture, "parentSheetIndex");
      add(
        "f" + id,
        get(furniture, "tileLocation X"),
        get(furniture, "tileLocation Y"),
      );
    }
    for (let a of f.querySelectorAll(":scope > resourceClumps > *"))
      add(
        "rock" + get(a, "parentSheetIndex"),
        get(a, "tile X"),
        get(a, "tile Y"),
      );
    for (let a of f.querySelectorAll(":scope > largeTerrainFeatures > *"))
      if (type(a) === "Bush")
        add(
          "bush" + get(a, "size"),
          get(a, "tilePosition X"),
          get(a, "tilePosition Y"),
        );
  }
  readItems(f, items);
  const houseLevel = Math.min(
    3,
    Math.max(0, +get(r.querySelector("player"), "houseUpgradeLevel") || 0),
  );
  const level = Math.min(2, houseLevel);
  const cabins = items.filter((item) => cat[item.id].interior === "FarmHouse");
  for (const location of r.querySelectorAll("locations > GameLocation")) {
    const name = get(location, "name");
    const extraCellar = /^Cellar(\d+)$/.exec(name);
    // Saves include spare, pre-populated cellars even on single-player farms.
    if (extraCellar) {
      const number = Number(extraCellar[1]);
      if (number >= 2 && number <= cabins.length + 1) {
        const cellar = (rooms["cellar" + number] = {
          kind: "Cellar",
          items: [],
        });
        readItems(location, cellar.items);
      }
      continue;
    }
    const id = { FarmHouse: "house", Greenhouse: "glass", Cellar: "cellar" }[
      name
    ];
    if (typeof id !== "string") continue;
    const kind = name === "FarmHouse" && level ? name + level : name;
    rooms[id] = { kind, items: [] };
    readItems(location, rooms[id].items);
  }
  return {
    rooms,
    houseLevel,
    name: get(r.querySelector("player"), "farmName") || t("myFarm"),
    map,
    items,
    season: Math.max(0, seasons.indexOf(get(r, "currentSeason"))),
    skipped,
  };
}
