import { prepareRooms, locations } from "./rooms.js";
import { categoryId, language, setLanguage, t } from "./i18n.js";
import { demo, parseSave, seasons, mapLabels, mapIndex } from "./model.js";
export async function startEditor(publish) {
  const configPath = new URL(import.meta.env.BASE_URL + "config.js", document.baseURI).href;
  const { gitUrl } = await import(/* @vite-ignore */ configPath);
  let url = "";
  try {
    const parsed = new URL(gitUrl);
    if (["https:", "http:"].includes(parsed.protocol)) url = parsed.href;
  } catch {
    /* An empty or invalid repository address hides the link. */
  }
  const $ = (s) => document.querySelector(s),
    cv = $("canvas"),
    ctx = cv.getContext("2d"),
    dlg = $("dialog");
  const icon = (n) => '<i data-lucide="' + n + '"></i>',
    icons = () => lucide.createIcons(),
    json = (n) =>
      fetch(__GAME_BASE__ + n + ".json").then((r) => {
        if (!r.ok) throw Error(n + ": HTTP " + r.status);
        return r.json();
      });
  const [maps, baseMap, interiors, houseDecor, cat] = await Promise.all([
    json("farms"), json("map0"), json("interiors"),
    import.meta.env.DEV ? json("house-decor") : {}, json("items"),
  ]);
  const imgs = {},
    seasonArt = ["c427", "c431", "c490", "cPowdermelonSeeds"];
  // Older asset packs stored localized labels instead of category IDs.
  for (const item of Object.values(cat)) item.cat = categoryId(item.cat);
  function image(n) {
    if (!imgs[n]) {
      let im = (imgs[n] = new Image());
      im.src = __GAME_BASE__ + n + ".png";
      im.onload = draw;
    }
    return imgs[n];
  }
  let area,
    outside,
    room = "",
    saved = true,
    histories = new Map();
  let plan,
    mask,
    terrain,
    bg,
    front,
    canopy,
    W,
    H,
    tx,
    ty,
    z = 16,
    mode = "select",
    choice,
    water = false,
    grid = false,
    hover,
    drag,
    space = false,
    history = [],
    future = [],
    timer,
    frame;
  const tools = [
    ["select", "mouse-pointer-2", "select"],
    ["pan", "hand", "pan"],
    ["erase", "eraser", "erase"],
    ["grid", "grid-3x3", "grid"],
    ["water", "droplets", "water"],
    ["undo", "undo-2", "undo"],
    ["redo", "redo-2", "redo"],
  ];
  function btn(id, n, key) {
    const text = t(key);
    return (
      '<button id="' +
      id +
      '" aria-label="' +
      text +
      '" title="' +
      text +
      '">' +
      icon(n) +
      "</button>"
    );
  }
  function renderControls() {
    $("#tools").innerHTML = tools
      .map(
        ([id, iconName, key], i) =>
          (i === 3 || i === 5 ? "<hr>" : "") + btn(id, iconName, key),
      )
      .join("");
    for (const id of ["select", "pan", "erase"])
      $("#" + id).onclick = () => setMode(id);
    $("#grid").onclick = () => {
      grid = !grid;
      update();
    };
    $("#undo").onclick = () => undo(history, future);
    $("#redo").onclick = () => undo(future, history);
    $("#water").onclick = () => {
      water = !water;
      update();
    };
  }
  function applyLanguage() {
    document.documentElement.lang = language;
    document.title = "Farmstead · " + t("planner");
    for (const [id, key] of Object.entries({
      open: "catalog",
      minus: "out",
      plus: "in",
      pct: "reset",
      fit: "fit",
    })) {
      const button = $("#" + id);
      button.title = t(key);
      button.setAttribute("aria-label", t(key));
    }
    renderControls();
  }
  $("#language").onclick = () => {
    setLanguage(language === "ru" ? "en" : "ru");
    $("#toast").style.display = "none";
    applyLanguage();
    save();
  };
  const compact = matchMedia("(max-width: 760px)");
  function itemName(item) {
    return language === "en" ? item.en : item.name;
  }
  function spriteFile(id) {
    const b = cat[id];
    if (b.soilTiles && !room && plan.season === 3) return b.file + "winter";
    if (id === "Farmhouse") return b.facades[Math.min(2, plan.houseLevel)];
    if (room && b.seasonal) return b.file + (b.fruitType ? "summer" : "");
    return (
      b.file +
      (b.seasonal ? ["", "summer", "fall", "winter"][plan?.season ?? 0] : "")
    );
  }
  function furnitureFits(data, location) {
    if (!location) return !data.indoorsOnly && !data.wall;
    return (
      !data.outdoorsOnly &&
      (!data.wall || interiors[plan.rooms[location].kind].walls.length > 0)
    );
  }
  function chooseFurnitureRoom(id) {
    modal(t("chooseRoom"), "<p></p>");
    dlg.querySelector("p").textContent = itemName(cat[id]);
    const destinations = [
      { id: "", name: t("farmOutside") },
      ...locations(plan, cat, itemName),
    ];
    for (const destination of destinations) {
      if (!furnitureFits(cat[id], destination.id)) continue;
      const button = document.createElement("button");
      button.textContent = destination.name;
      button.dataset.room = destination.id;
      button.onclick = () => {
        dlg.close();
        enter(destination.id);
        setMode("place", id);
        if (compact.matches) collapse(true);
      };
      dlg.append(button);
    }
  }
  function available(id) {
    const data = cat[id];
    if (data.furnitureType) return furnitureFits(data, room);
    if (!room) return !data.indoorsOnly;
    if (data.outdoorsOnly) return false;
    if (data.wall) return terrain.walls.size > 0;
    if (data.allowsFloor !== undefined || data.fence || id === "o325")
      return false;
    if (data.cat === "plants")
      return (
        (terrain.diggable.size > 0 || terrain.treeSoil.size > 0) &&
        !["grass", "o297", "oBlueGrassStarter"].includes(id)
      );
    return true;
  }
  function syncUI() {
    if (!plan) return;
    publish({
      cat,
      choice,
      room,
      kind: area.kind,
      growsPlants: terrain.diggable.size > 0 || terrain.treeSoil.size > 0,
      name: plan.name,
      saved,
      url,
      rooms: locations(plan, cat, itemName),
      enter,
      available,
      spriteFile,
      itemName,
      collapse,
      houseLevel: plan.houseLevel,
      setHouseLevel(level) {
        const before = plan.items;
        if (before.some((item) => item.id === "Farmhouse")) {
          plan.items = before.map((item) =>
            item.id === "Farmhouse" ? { ...item, houseLevel: level } : item,
          );
          commit(before);
        } else {
          plan.houseLevel = level;
          save();
        }
      },
      place(id) {
        if (cat[id].furnitureType && !available(id))
          return chooseFurnitureRoom(id);
        setMode("place", id);
        if (compact.matches) collapse(true);
      },
    });
  }
  function toast(s) {
    let el = $("#toast");
    el.textContent = s;
    el.style.display = "block";
    clearTimeout(timer);
    timer = setTimeout(() => (el.style.display = "none"), 3000);
  }
  function collapse(v) {
    $("main").classList.toggle("closed", v);
    $("#view").inert = compact.matches && !v;
    $("#open").setAttribute("aria-expanded", String(!v));
  }
  $("#open").onclick = () => collapse(false);
  compact.addEventListener("change", () => collapse(compact.matches));
  function setMode(m, id) {
    mode = m;
    choice = id;
    drag = null;
    syncUI();
    update();
  }
  function update() {
    for (let [id] of tools)
      $("#" + id).classList.toggle(
        "active",
        id === mode || (id === "grid" && grid) || (id === "water" && water),
      );
    $("#undo").disabled = !history.length;
    $("#redo").disabled = !future.length;
    cv.style.cursor =
      mode === "pan" || space
        ? "grab"
        : mode === "erase" || choice
          ? "crosshair"
          : "default";
    $("#pct").textContent = Math.round((z / 16) * 100) + "%";
    draw();
  }
  function save() {
    if (plan.demo) plan.name = t("sunny");
    if (!room) prepareRooms(plan, cat, interiors);
    try {
      localStorage.setItem("farm-plan", JSON.stringify(plan));
      saved = true;
    } catch {
      saved = false;
    }
    syncUI();
    $("#season").innerHTML =
      '<img src="' +
      __GAME_BASE__ +
      cat[seasonArt[plan.season]].file +
      '.png">' +
      t(seasons[plan.season]) +
      icon("chevron-down");
    icons();
    update();
  }
  function loadMapLayers() {
    const name = room ? area.kind : "map" + plan.map + "-" + plan.season;
    bg = image(name);
    front = image(name + "-front");
    canopy = room ? null : image(name + "-canopy");
  }
  async function load(p, source = {}) {
    p.map = mapIndex(p.mapId ?? p.map, maps);
    p.mapId = maps[p.map].id;
    let map = p.map === 0 ? baseMap : await json("map" + p.map);
    // Early plans flattened map bushes and young trees into the same item.
    for (const bush of map.bushes) {
      const old = p.items.find(
        (o) => o.id === "sapling" && o.x === bush.x && o.y === bush.y,
      );
      if (old) old.id = bush.id;
    }
    prepareRooms(p, cat, interiors);
    plan = p;
    outside = map;
    histories = new Map();
    room = "";
    area = plan;
    activate(map);
    if (
      source.gameId &&
      source.gameId === houseDecor.gameId &&
      plan.map === houseDecor.map
    ) {
      for (const item of houseDecor.items) {
        if (
          !area.items.some((existing) => existing.id === item.id) &&
          valid(item)
        ) {
          area.items.push({ ...item });
        }
      }
    }
    save();
    if (p.skipped) toast(t("skipped") + p.skipped);
  }
  function enter(next) {
    if (drag) area.items = drag.before;
    histories.set(room === "house" ? area.kind : room, { history, future });
    room = next;
    area = room ? plan.rooms[room] : plan;
    activate(room ? interiors[area.kind] : outside);
  }
  function activate(map) {
    mask = map.mask;
    terrain = Object.fromEntries(
        ["restricted", "noSprinklers", "diggable", "treeSoil", "walls", "water"].map(
        (key) => [key, new Set(map[key])],
      ),
    );
    W = map.w;
    H = map.h;
    ({ history, future } = histories.get(
      room === "house" ? area.kind : room,
    ) ?? { history: [], future: [] });
    hover = drag = floorLayer = null;
    loadMapLayers();
    setMode("select");
    resize(true);
    if (room) fitMap();
  }
  function resize(initial = false) {
    let d = devicePixelRatio,
      old = cv.width / d,
      oh = cv.height / d;
    cv.width = cv.clientWidth * d;
    cv.height = cv.clientHeight * d;
    if (initial) {
      z = Math.max(
        cv.clientWidth / W,
        cv.clientHeight / H,
        compact.matches ? 12 : 0,
      );
      center();
    } else {
      tx += (cv.clientWidth - old) / 2;
      ty += (cv.clientHeight - oh) / 2;
    }
    update();
  }
  function center() {
    tx = (cv.clientWidth - W * z) / 2;
    ty = (cv.clientHeight - H * z) / 2;
  }
  function zoom(n, x = cv.clientWidth / 2, y = cv.clientHeight / 2) {
    n = Math.min(80, Math.max(3, n));
    tx = x - ((x - tx) * n) / z;
    ty = y - ((y - ty) * n) / z;
    z = n;
    update();
  }
  function fitMap() {
    const top = room ? (compact.matches ? 122 : 78) : 0;
    const bottom = room ? 76 : 0;
    z = Math.min(
      cv.clientWidth / W,
      Math.max(100, cv.clientHeight - top - bottom) / H,
    );
    center();
    ty += (top - bottom) / 2;
    update();
  }
  $("#fit").onclick = fitMap;
  $("#plus").onclick = () => zoom(z * 1.25);
  $("#minus").onclick = () => zoom(z / 1.25);
  $("#pct").onclick = () => {
    zoom(16);
    center();
  };
  function coversMailbox(item, x, y) {
    const data = cat[item.id];
    return data.mailbox && x === item.x + data.w && y === item.y + data.h - 1;
  }
  function fixedBush(item) {
    return plan.map === 0 && item?.id.startsWith("bush");
  }
  function isGrass(id) {
    return id === "grass" || id === "o297" || id === "oBlueGrassStarter";
  }
  function at(x, y, items = area.items) {
    // Imported saves can list the floor after the building that covers it.
    let floor, rug, grass;
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i],
        data = cat[item.id];
      if (coversMailbox(item, x, y)) return item;
      if (
        x < item.x ||
        x >= item.x + data.w ||
        y < item.y ||
        y >= item.y + data.h
      )
        continue;
      if (isGrass(item.id)) {
        grass = item;
        continue;
      }
      if (data.rug) {
        rug = item;
        continue;
      }
      if (data.floor === undefined) return item;
      floor = item;
    }
    return grass ?? rug ?? floor;
  }
  const sprinklerRadii = Object.fromEntries(
    Object.entries(cat)
      .filter(([, data]) => data.radius)
      .map(([id, data]) => [id, data.radius]),
  );
  function terrainError(id, index) {
    const data = cat[id];
    if (!available(id)) return "indoors";
    if (id === "o710") return !room && terrain.water.has(index) ? null : "waterOnly";
    if (!mask[index]) return "blocked";
    if (data.floor !== undefined) return null;
    if (terrain.restricted.has(index)) return "reservedTile";
    if (data.allowsFloor !== undefined && mask[index] !== 2)
      return "noBuilding";
    if (sprinklerRadii[id] && terrain.noSprinklers.has(index))
      return "noSprinklers";
    if ((id === "dirt" || id.startsWith("c")) && !terrain.diggable.has(index))
      return "soilOnly";
    if (data.tree && !terrain.treeSoil.has(index)) return "treeSoil";
    return null;
  }
  function placementError({ id, x, y }, ignore) {
    const data = cat[id];
    function checkArea(left, top, width, height, passableOnly = false) {
      const right = left + width,
        bottom = top + height;
      if (left < 0 || top < 0 || right > W || bottom > H) return "space";
      for (let row = top; row < bottom; row++) {
        for (let col = left; col < right; col++) {
          const index = row * W + col;
          if (passableOnly && mask[index]) continue;
          if (data.wall) {
            if (row === top && !terrain.walls.has(index)) return "blocked";
            continue;
          }
          const error = terrainError(id, index);
          if (error) return error;
        }
      }
      const occupied = area.items.some((item) => {
        if (item === ignore || item.x >= right || item.y >= bottom)
          return false;
        const other = cat[item.id];
        if (
          other.mailbox &&
          item.x + other.w >= left &&
          item.x + other.w < right &&
          item.y + other.h - 1 >= top &&
          item.y + other.h - 1 < bottom
        )
          return true;
        if (item.x + other.w <= left || item.y + other.h <= top) return false;
        if (isGrass(item.id) && (data.fence || id === "o325")) return false;
        if (item.id === "dirt" && data.allowsFloor !== undefined) return false;
        if (
          other.floor !== undefined &&
          (passableOnly || data.allowsFloor || data.onFloor)
        )
          return false;
        if (other.rug && !data.rug) return false;
        return true;
      });
      return occupied ? "blocked" : null;
    }
    const error = checkArea(x, y, data.w, data.h);
    if (error) return error;
    for (const extra of data.placementTiles || []) {
      const area = extra.TileArea;
      const extraError = checkArea(
        x + area.x,
        y + area.y,
        area.width,
        area.height,
        extra.OnlyNeedsToBePassable,
      );
      if (extraError) return extraError;
    }
    return null;
  }
  const valid = (item, ignore) => !placementError(item, ignore);
  function placeItem(item, previous) {
    const data = cat[item.id];
    let items = area.items;
    if (data.allowsFloor !== undefined) {
      // Only clear bare soil under the actual footprint, not entrance tiles.
      items = items.filter((o) => o.id !== "dirt" ||
        o.x < item.x || o.x >= item.x + data.w ||
        o.y < item.y || o.y >= item.y + data.h);
    }
    area.items = previous
      ? items.map((o) => o === previous ? item : o)
      : [...items, item];
  }
  // Atlas index for each combination of north, east, south and west neighbors.
  const floorFrames = [0, 12, 13, 9, 4, 8, 1, 5, 15, 11, 14, 10, 3, 7, 2, 6];
  const floorCanvas = document.createElement("canvas");
  const floorContext = floorCanvas.getContext("2d");
  let floorLayer;

  function groundId(id) {
    if (cat[id].floor !== undefined) return id;
    if (cat.dirt?.soilTiles && (id === "dirt" || id.startsWith("c"))) return "dirt";
  }

  function drawFloor(c, tile, cells) {
    const { x, y } = tile;
    const id = groundId(tile.id);
    const material = cat[id];
    const sheet = image(
      material.file + (!room && plan.season === 3 ? "-winter" : "-tiles"),
    );
    // Dimensions can be available before the PNG is ready to draw.
    if (!sheet.complete || !sheet.naturalWidth) return false;
    const same = (dx, dy) => cells[y + dy]?.[x + dx] === id;
    const north = same(0, -1),
      east = same(1, 0);
    const south = same(0, 1),
      west = same(-1, 0);
    const mask = north | (east << 1) | (south << 2) | (west << 3);
    // Stepping stones vary independently. Keep the variant stable across redraws.
    const frame =
      material.connectType === 3
        ? (x * 7 + y * 11 + x * y * 2) & 15
        : floorFrames[mask];
    c.drawImage(
      sheet,
      (frame % 4) * 16,
      Math.floor(frame / 4) * 16,
      16,
      16,
      x,
      y,
      1,
      1,
    );
    if (material.connectType === 0 || material.connectType === 2) {
      const size = material.cornerSize;
      const length = size / 16;
      function corner(dx, dy) {
        if (same(dx, dy)) return;
        c.drawImage(
          sheet,
          dx < 0 ? 16 - size : 0,
          dy < 0 ? 16 - size : 0,
          size,
          size,
          x + (dx > 0 ? 1 - length : 0),
          y + (dy > 0 ? 1 - length : 0),
          length,
          length,
        );
      }
      if (north && west) corner(-1, -1);
      if (north && east) corner(1, -1);
      if (south && west) corner(-1, 1);
      if (south && east) corner(1, 1);
    }
    return true;
  }

  function drawFloorLayer(c, omitted, items) {
    if (
      floorLayer?.items !== items ||
      floorLayer.season !== plan.season ||
      floorLayer.omitted !== omitted
    ) {
      const cells = Array.from({ length: H }, () => []);
      const tiles = items.filter(
        (o) => o !== omitted && groundId(o.id) && cells[o.y],
      );
      for (const tile of tiles) cells[tile.y][tile.x] = groundId(tile.id);
      // Compose at native resolution so fractional zoom can't open seams.
      floorCanvas.width = W * 16;
      floorCanvas.height = H * 16;
      floorContext.scale(16, 16);
      floorContext.imageSmoothingEnabled = false;
      let ready = true;
      for (const tile of tiles) {
        if (!drawFloor(floorContext, tile, cells)) ready = false;
      }
      floorLayer = {
        items: ready ? items : null,
        season: plan.season,
        omitted,
        cells,
      };
    }
    c.drawImage(floorCanvas, 0, 0, W, H);
  }

  // Frames are indexed by neighboring posts: north 1, east 2, south 4, west 8.
  const fenceFrames = [5, 3, 10, 6, 5, 3, 0, 0, 9, 8, 7, 7, 2, 2, 4, 4];
  // Isolate atlas frames before scaling so fractional zoom can't sample a neighbor.
  const fenceSprites = new Map();
  function fenceSprite(sheet, sx, sy, width = 16) {
    const key = [sheet.src, sx, sy, width].join(":");
    if (!fenceSprites.has(key)) {
      const frame = document.createElement("canvas");
      frame.width = width;
      frame.height = 32;
      frame.getContext("2d").drawImage(sheet, sx, sy, width, 32, 0, 0, width, 32);
      fenceSprites.set(key, frame);
    }
    return fenceSprites.get(key);
  }

  function drawFence(c, { id, x, y }, fences) {
    const north = fences[y - 1]?.[x],
      south = fences[y + 1]?.[x];
    const east = fences[y]?.[x + 1],
      west = fences[y]?.[x - 1];
    if (id === "o325") {
      const horizontal = east && west;
      const vertical = north && south;
      const material = horizontal
        ? west
        : vertical
          ? north
          : west || east || north || south;
      const sheet = image((material || cat.o322).file + "-fence");
      if (!sheet.complete || !sheet.naturalWidth) return;
      if (horizontal) {
        c.drawImage(fenceSprite(sheet, 0, 128, 24), x - 0.25, y - 1, 1.5, 2);
      } else if (vertical) {
        c.drawImage(fenceSprite(sheet, 0, 160, 6), x + 5 / 16, y - 1, 6 / 16, 2);
      } else {
        c.drawImage(fenceSprite(sheet, 32, 160), x, y - 1, 1, 2);
      }
      return;
    }
    const material = cat[id];
    const sheet = image(material.file + "-fence");
    if (!sheet.complete || !sheet.naturalWidth) return;
    const mask =
      (north === material ? 1 : 0) |
      (east === material ? 2 : 0) |
      (south === material ? 4 : 0) |
      (west === material ? 8 : 0);
    const frame = fenceFrames[mask];
    c.drawImage(
      fenceSprite(sheet, (frame % 3) * 16, Math.floor(frame / 3) * 32),
      x,
      y - 1,
      1,
      2,
    );
  }

  // Split each patch at the fence line. Keep the same tufts across redraws and PNG exports.
  function drawGrass(c, o, front) {
    const file = spriteFile("grass");
    const kind = o.blueGrass || o.id === "oBlueGrassStarter" ? "-blue" : "-tuft";
    const count = o.density ?? 4;
    for (let i = 0; i < 4; i++) {
      if (i >= count) continue;
      const near = i % 2 === 1;
      if (front !== undefined && near !== front) continue;
      const seed = Math.imul(o.x * 719 + o.y * 271 + i * 43, 0x9e3779b1) >>> 0;
      const variant = (seed >>> 16) % 3;
      const im = image(cat.grass.tufts ? file + kind + variant : file);
      if (!im.naturalWidth) continue;
      const left = (i < 2) !== Boolean((o.x + o.y) % 2);
      const dx = (left ? -4 : 4) + (seed % 5) - 2;
      const dy = (near ? 6 : -2) + ((seed >>> 8) % 5) - 2;
      c.drawImage(im, o.x + dx / 16, o.y + (dy - 4) / 16, 15 / 16, 20 / 16);
    }
  }
  function sprite(c, o, fences, preview = false) {
    if (isGrass(o.id)) return drawGrass(c, o, preview ? undefined : false);
    if (cat[o.id].fence || o.id === "o325") return drawFence(c, o, fences);
    if (preview && groundId(o.id)) {
      drawFloor(c, o, floorLayer.cells);
      if (!o.id.startsWith("c")) return;
    }
    const id = o.id;
    const b = cat[id],
      file = spriteFile(id) + (b.petBowl && o.watered ? "-watered" : ""),
      im = image(file);
    if (!im.naturalWidth) return;
    let w = im.width / 16,
      h = im.height / 16,
      x = o.x + (b.w - w) / 2,
      y = o.y + b.h - h;
    if (o.id.startsWith("c") && !cat.dirt?.soilTiles && cat.dirt)
      c.drawImage(image(cat.dirt.file), o.x, o.y, 1, 1);
    if (b.groundShadow && !(b.winterStump && !room && plan.season === 3)) {
      const shadow = image(b.groundShadow);
      if (shadow.naturalWidth) {
        if (b.tree)
          c.drawImage(shadow, o.x - 12 / 16, o.y + 1 - 20 / 16, 41 / 16, 30 / 16);
        else c.drawImage(shadow, o.x, o.y + b.h, b.w, 1);
      }
    } else if (!b.tree && b.drawShadow !== false && (b.w > 1 || w > 1) && !b.shadowFiles?.includes(file)) {
      c.fillStyle = "#4c341b49";
      c.beginPath();
      c.ellipse(o.x + b.w / 2, o.y + b.h - 0.15, b.w * 0.54, 0.38, 0, 0, 7);
      c.fill();
    }
    c.drawImage(im, x, y, w, h);
    if (b.mailbox) {
      const mailbox = image("mailbox");
      if (mailbox.naturalWidth)
        c.drawImage(mailbox, x + b.mailbox.x, y + b.mailbox.y, 1, 2);
    }
  }
  function scene(c, exporting = false) {
    if (bg.naturalWidth) c.drawImage(bg, 0, 0, W, H);
    const fill = exporting ? null : drag?.fill;
    drawFloorLayer(
      c,
      exporting ? undefined : drag?.obj,
      fill?.preview ?? area.items,
    );

    const layer = (o) =>
      cat[o.id].rug || o.id === "dirt"
        ? -1
        : o.y + cat[o.id].h;
    let items = area.items
      .filter((o) => cat[o.id].floor === undefined && !cat[o.id].soilTiles)
      .sort((a, b) => layer(a) - layer(b) || Number(isGrass(b.id)) - Number(isGrass(a.id)));
    const fences = Array.from({ length: H }, () => []);
    for (const item of items) {
      if (!exporting && item === drag?.obj) continue;
      if (cat[item.id].fence && fences[item.y])
        fences[item.y][item.x] = cat[item.id];
    }
    // Paint foreground strips after objects rooted on or behind the same row.
    let row = 0;
    function foreground(end) {
      if (!front.naturalWidth || end <= row) return;
      c.drawImage(
        front,
        0,
        row * 16,
        W * 16,
        (end - row) * 16,
        0,
        row,
        W,
        end - row,
      );
      row = end;
    }
    const grassRow = [];
    function finishGrass() {
      for (const patch of grassRow) drawGrass(c, patch, true);
      grassRow.length = 0;
    }
    for (const o of items) {
      if (!exporting && o === drag?.obj) continue;
      const y = layer(o) - 1;
      if (grassRow.length && grassRow[0].y !== y) finishGrass();
      foreground(Math.min(H, y));
      sprite(c, o, fences);
      if (isGrass(o.id)) grassRow.push(o);
    }
    finishGrass();
    foreground(H);
    if (canopy?.naturalWidth) c.drawImage(canopy, 0, 0, W, H);
    if (exporting) return;
    const activeId = choice || drag?.obj?.id;
    if (activeId && cat[activeId].floor === undefined) {
      c.fillStyle = "#d92e394d";
      for (const index of terrain.restricted)
        c.fillRect(index % W, Math.floor(index / W), 1, 1);
    }
    if (water || sprinklerRadii[activeId]) {
      const sources = items.filter(
        (o) =>
          o !== drag?.obj &&
          sprinklerRadii[o.id] &&
          !terrain.noSprinklers.has(o.y * W + o.x),
      );
      if (
        hover &&
        sprinklerRadii[activeId] &&
        valid({ ...hover, id: activeId }, drag?.obj)
      )
        sources.push({ ...hover, id: activeId });
      c.fillStyle = "#1da9f880";
      c.strokeStyle = "#c2fbff";
      c.lineWidth = 1 / z;
      for (let { id, x, y } of sources) {
        const r = sprinklerRadii[id];
        for (let i = -r; i <= r; i++)
          for (let j = -r; j <= r; j++) {
            if ((!i && !j) || (cat[id].cross && i && j)) continue;
            c.fillRect(x + i, y + j, 1, 1);
            c.strokeRect(x + i, y + j, 1, 1);
          }
      }
    }
    if (grid || choice || drag?.obj) {
      c.beginPath();
      for (let i = 0; i <= W; i++) {
        c.moveTo(i, 0);
        c.lineTo(i, H);
      }
      for (let i = 0; i <= H; i++) {
        c.moveTo(0, i);
        c.lineTo(W, i);
      }
      c.strokeStyle = grid ? "#40281166" : "#40281132";
      c.lineWidth = 1 / z;
      c.stroke();
    }
    if (fill) {
      c.strokeStyle = fill.count ? "#efffd5" : "#de2727";
      c.lineWidth = 2 / z;
      c.strokeRect(fill.x, fill.y, fill.w, fill.h);
      return;
    }
    if (!hover || space || mode === "pan" || drag?.pan) return;
    let { x, y } = hover,
      o = drag?.obj
        ? { ...drag.obj, x: x - drag.dx, y: y - drag.dy }
        : choice
          ? { id: choice, x, y }
          : at(x, y);
    if (!o) return;
    const b = cat[o.id],
      ghost = choice || drag?.obj;
    const error = ghost ? placementError(o, drag?.obj) : null;
    const ok = mode !== "erase" && !error;
    c.fillStyle = ok ? "#73ff7766" : "#fa373788";
    c.strokeStyle = ok ? "#efffd5" : "#de2727";
    c.lineWidth = 2 / z;
    c.fillRect(o.x, o.y, b.w, b.h);
    c.strokeRect(o.x, o.y, b.w, b.h);
    if (ghost) {
      c.globalAlpha = 0.72;
      sprite(c, o, fences, true);
      c.globalAlpha = 1;
    }
    return error;
  }
  function draw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (!plan) return;
      let d = devicePixelRatio;
      ctx.resetTransform();
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(z * d, 0, 0, z * d, tx * d, ty * d);
      const error = scene(ctx);
      let o = hover && at(hover.x, hover.y),
        hint = choice
          ? itemName(cat[choice])
          : o
            ? itemName(cat[o.id])
            : W + " × " + H;
      if (error) hint = t(error);
      if (drag?.fill) {
        const { w, h, count } = drag.fill;
        hint = `${w} × ${h} · ${t("tiles")}: ${count}`;
      }
      $("#coords").innerHTML =
        icon("crosshair") +
        (hover ? hover.x + ", " + hover.y + "　" : "") +
        hint;
      lucide.createIcons({ root: $("#coords") });
    });
  }

  function commit(before) {
    if (before === area.items) return;
    history.push(before);
    if (history.length > 80) history.shift();
    future = [];
    save();
  }
  function undo(src, dst) {
    if (drag?.fill) {
      drag = null;
      draw();
      return;
    }
    if (!src.length) return;
    dst.push(area.items);
    area.items = src.pop();
    save();
  }
  function point(e) {
    return {
      x: Math.floor((e.offsetX - tx) / z),
      y: Math.floor((e.offsetY - ty) / z),
    };
  }
  function startFloorFill(start) {
    // A floor tile needs one walkable, unoccupied cell. Index those once per drag.
    const free = mask.slice();
    for (const item of drag.before) {
      const { w, h } = cat[item.id];
      if (cat[item.id].mailbox && item.x + w < W)
        free[(item.y + h - 1) * W + item.x + w] = 0;
      for (let y = item.y; y < Math.min(item.y + h, H); y++) {
        if (item.x < W)
          free.fill(0, y * W + item.x, y * W + Math.min(item.x + w, W));
      }
    }
    drag.fill = { start, free };
    updateFloorFill(start);
  }
  function updateFloorFill(end) {
    const fill = drag.fill;
    const { start, free } = fill;
    const x = Math.max(0, Math.min(start.x, end.x));
    const y = Math.max(0, Math.min(start.y, end.y));
    const w = Math.max(0, Math.min(W, Math.max(start.x, end.x) + 1) - x);
    const h = Math.max(0, Math.min(H, Math.max(start.y, end.y) + 1) - y);
    if (fill.x === x && fill.y === y && fill.w === w && fill.h === h) return;
    const tiles = [];
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        if (free[row * W + col]) tiles.push({ id: choice, x: col, y: row });
      }
    }
    Object.assign(fill, {
      x,
      y,
      w,
      h,
      count: tiles.length,
      preview: drag.before.concat(tiles),
    });
  }
  function paint() {
    let { x, y } = hover;
    if (mode === "erase") {
      // One eraser stroke removes only the layer visible at its start.
      const o = at(x, y, drag.before);
      if (o && !fixedBush(o) && area.items.includes(o))
        area.items = area.items.filter((i) => i !== o);
    } else if (choice && valid({ id: choice, x, y }))
      placeItem({ id: choice, x, y });
  }
  cv.onpointerdown = (e) => {
    if (e.button === 2) {
      setMode("select");
      return;
    }
    cv.setPointerCapture(e.pointerId);
    hover = point(e);
    let obj = at(hover.x, hover.y);
    drag = { before: area.items };
    if (
      space ||
      e.button === 1 ||
      mode === "pan" ||
      (mode === "select" && (!obj || fixedBush(obj)))
    )
      Object.assign(drag, { pan: true, x: e.clientX - tx, y: e.clientY - ty });
    else if (mode === "select")
      Object.assign(drag, { obj, dx: hover.x - obj.x, dy: hover.y - obj.y });
    else if (cat[choice]?.floor !== undefined) startFloorFill(hover);
    else paint();
    draw();
  };
  cv.ondblclick = (e) => {
    if (room || mode !== "select") return;
    const { x, y } = point(e);
    const item = at(x, y);
    if (item?.id === "Farmhouse") enter("house");
    else if (item?.roomId && Object.hasOwn(plan.rooms, item.roomId))
      enter(item.roomId);
  };
  cv.onpointermove = (e) => {
    let prev = hover;
    hover = point(e);
    if (drag?.pan) {
      tx = e.clientX - drag.x;
      ty = e.clientY - drag.y;
    } else if (drag?.fill) {
      updateFloorFill(hover);
    } else if (drag && !drag.obj && prev) {
      let dx = hover.x - prev.x,
        dy = hover.y - prev.y,
        n = Math.max(Math.abs(dx), Math.abs(dy)),
        end = hover;
      for (let i = 1; i <= n; i++) {
        hover = {
          x: Math.round(prev.x + (dx * i) / n),
          y: Math.round(prev.y + (dy * i) / n),
        };
        paint();
      }
      hover = end;
    }
    draw();
  };
  cv.onpointerup = (e) => {
    if (!drag) return;
    let { obj, before, dx, dy } = drag;
    if (drag.fill) {
      updateFloorFill(point(e));
      if (drag.fill.count) area.items = drag.fill.preview;
      else toast(t("blocked"));
    } else if (obj) {
      let p = point(e),
        next = { ...obj, x: p.x - dx, y: p.y - dy };
      if (next.x !== obj.x || next.y !== obj.y) {
        const error = placementError(next, obj);
        if (!error) placeItem(next, obj);
        else toast(t(error));
      }
    } else if (choice && !drag.pan && before === area.items)
      toast(t(placementError({ id: choice, ...point(e) }) || "blocked"));
    drag = null;
    commit(before);
    draw();
  };
  cv.onpointercancel = () => {
    if (drag) area.items = drag.before;
    drag = null;
    draw();
  };
  cv.onpointerleave = () => {
    hover = null;
    draw();
  };
  cv.oncontextmenu = (e) => e.preventDefault();
  cv.onwheel = (e) => {
    e.preventDefault();
    zoom(z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.offsetX, e.offsetY);
  };
  function modal(title, content) {
    dlg.innerHTML =
      '<div class="row"><h2>' +
      title +
      "</h2>" +
      btn("dismiss", "x", "close") +
      "</div>" +
      content;
    $("#dismiss").onclick = () => dlg.close();
    icons();
    dlg.showModal();
  }
  $("#season").onclick = () => {
    modal(
      t("season"),
      seasons
        .map(
          (s, i) =>
            '<button><img src="' +
            __GAME_BASE__ +
            cat[seasonArt[i]].file +
            '.png">' +
            t(s) +
            "</button>",
        )
        .join(""),
    );
    dlg.querySelectorAll(":scope > button").forEach(
      (el, i) =>
        (el.onclick = () => {
          plan.season = i;
          loadMapLayers();
          save();
          dlg.close();
        }),
    );
  };
  $("#title").onclick = () => {
    const mapName = (i) => {
      const m = maps[i];
      const el = document.createElement("span");
      el.textContent = m[language] || (mapLabels[i] ? t(mapLabels[i]) : m.id);
      return el.innerHTML;
    };
    modal(
      t("myFarm"),
      '<input maxlength="55" aria-label="' +
        t("farmName") +
        '"><button id="rename">' +
        t("rename") +
        "</button><p>" +
        t("map") +
        " · " +
        mapName(plan.map) +
        "<br>" +
        t("replace") +
        "</p><select>" +
        maps
          .map(
            (m, i) => '<option value="' + i + '">' + mapName(i) + "</option>",
          )
          .join("") +
        '</select><button id="new">' +
        t("new") +
        '</button><button id="demo">' +
        t("demo") +
        '</button><button id="clear">' +
        t("clear") +
        "</button>",
    );
    $("dialog input").value = plan.name;
    $("#rename").onclick = () => {
      delete plan.demo;
      plan.name = $("dialog input").value.trim() || t("myFarm");
      save();
      dlg.close();
    };
    $("#new").onclick = () => {
      load({
        name: t("newFarm"),
        map: +$("dialog select").value,
        season: 0,
        items: [],
      });
      dlg.close();
    };
    $("#demo").onclick = () => {
      load(demo(cat, baseMap.mask));
      dlg.close();
    };
    $("#clear").onclick = () => {
      let before = area.items;
      area.items = before.filter(
        (o) => !/^rock|^(grass|o294|o295|o343|o450|o0|o67[456])$/.test(o.id),
      );
      commit(before);
      dlg.close();
    };
  };
  $("#import").onclick = () => {
    modal(
      t("load"),
      "<p>" +
        t("choosePath") +
        "</p>" +
        "<code>%AppData%\\StardewValley\\Saves</code>" +
        "<p>" +
        t("chooseFarm") +
        "</p>" +
        '<div class="save-example">' +
        t("example") +
        "<strong>" +
        t("fileName") +
        "</strong>" +
        t("backup") +
        "</div>" +
        "<p>" +
        t("drop") +
        "</p>" +
        '<button class="primary" id="pick">' +
        t("pick") +
        "</button>",
    );
    $("#pick").onclick = () => $("#file").click();
  };
  async function upload(file) {
    if (!file) return;
    try {
      if (/^SaveGameInfo(?:_old)?$/i.test(file.name)) {
        throw Error(t("wrongFile"));
      }
      const source = {};
      const p = parseSave(await file.text(), cat, source, maps);
      await load(p, source);
      dlg.close();
      if (!p.skipped) toast(t("loaded"));
    } catch (e) {
      modal(
        t("failed"),
        '<p></p><button id="again">' + t("again") + "</button>",
      );
      $("dialog p").textContent = e.message;
      $("#again").onclick = () => $("#file").click();
    }
  }
  $("#file").onchange = (e) => {
    upload(e.target.files[0]);
    e.target.value = "";
  };
  window.ondragover = (e) => e.preventDefault();
  window.ondrop = (e) => {
    e.preventDefault();
    upload(e.dataTransfer.files[0]);
  };
  function download(blob, ext) {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download =
      plan.name + (room && ext === "png" ? "-" + room : "") + "." + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    dlg.close();
  }
  $("#export").onclick = () => {
    const sizes = [2, 4, 8]
      .map(
        (scale) =>
          `<option value="${scale}" ${scale === 4 ? "selected" : ""}>${scale}× · ${W * 16 * scale} × ${H * 16 * scale} ${t("px")}</option>`,
      )
      .join("");
    modal(
      t("exportTitle"),
      "<p>" +
        t("zoomHelp") +
        "</p>" +
        '<label for="png-scale">' +
        t("resolution") +
        '</label><select id="png-scale">' +
        sizes +
        "</select>" +
        '<button class="primary" id="png">' +
        t("downloadImage") +
        "</button>" +
        "<p>" +
        t("jsonHelp") +
        '</p><button id="json">' +
        t("downloadPlan") +
        "</button>",
    );
    $("#json").onclick = () =>
      download(
        new Blob([JSON.stringify(plan)], { type: "application/json" }),
        "json",
      );
    $("#png").onclick = async (event) => {
      const button = event.currentTarget;
      const scale = Number($("#png-scale").value);
      button.disabled = true;
      button.textContent = t("rendering");
      const source = document.createElement("canvas");
      const output = document.createElement("canvas");
      try {
        // Compose once at native pixel resolution before integer enlargement.
        source.width = W * 16;
        source.height = H * 16;
        const ctx = source.getContext("2d");
        ctx.scale(16, 16);
        ctx.imageSmoothingEnabled = false;
        scene(ctx, true);
        await Promise.all(Object.values(imgs).map((image) => image.decode()));
        if (!dlg.open || !button.isConnected) return;
        ctx.clearRect(0, 0, W, H);
        scene(ctx, true);
        output.width = source.width * scale;
        output.height = source.height * scale;
        const enlarged = output.getContext("2d");
        enlarged.imageSmoothingEnabled = false;
        enlarged.drawImage(source, 0, 0, output.width, output.height);
        const blob = await new Promise((resolve) =>
          output.toBlob(resolve, "image/png"),
        );
        if (!blob) throw new Error("PNG encoding failed");
        if (dlg.open && button.isConnected) download(blob, "png");
      } catch (error) {
        console.error(error);
        button.textContent = t("retry");
        $("#png-scale").value = "2";
        button.disabled = false;
      } finally {
        source.width = output.width = 0;
      }
    };
  };
  window.onkeydown = (e) => {
    if (!dlg.open && $("#view").inert && e.code === "Escape") {
      collapse(true);
      $("#open").focus();
      return;
    }
    if (dlg.open || ["INPUT", "SELECT"].includes(e.target.tagName)) return;
    if (e.code === "Space") {
      space = true;
      e.preventDefault();
      update();
      return;
    }
    let key =
      e.ctrlKey || e.metaKey
        ? { KeyZ: e.shiftKey ? "redo" : "undo", KeyY: "redo" }[e.code]
        : {
            KeyV: "select",
            KeyH: "pan",
            KeyR: "water",
            KeyG: "grid",
            KeyE: "erase",
            Escape: "select",
            KeyF: "fit",
          }[e.code];
    if (key) {
      e.preventDefault();
      $("#" + key).click();
    }
    if (e.code === "Slash") {
      e.preventDefault();
      collapse(false);
      $("#search").focus();
    }
  };
  window.onkeyup = (e) => {
    if (e.code === "Space") {
      space = false;
      update();
    }
  };
  window.onblur = () => {
    space = false;
  };
  applyLanguage();
  collapse(compact.matches);
  await load(
    JSON.parse(localStorage.getItem("farm-plan") || "null") ||
      demo(cat, baseMap.mask),
  );
  new ResizeObserver(() => resize()).observe(cv);
  // The first canvas pass requests the sprites used by this plan.
  await new Promise(requestAnimationFrame);
  await Promise.all([bg, front, canopy].map(layer => layer.decode()));
  await Promise.allSettled(Object.values(imgs).map(sprite => sprite.decode()));
  draw();
  await new Promise(requestAnimationFrame);
}
