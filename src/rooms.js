import { t } from "./i18n.js";

export function prepareRooms(plan, cat, interiors) {
  const rooms = (plan.rooms ??= {});
  if (typeof rooms !== "object" || Array.isArray(rooms))
    throw Error(t("invalid"));
  for (const [id, room] of Object.entries(rooms)) {
    if (
      !/^[\w-]+$/.test(id) ||
      !room ||
      !Object.hasOwn(interiors, room.kind) ||
      !Array.isArray(room.items) ||
      room.items.length > 30000 ||
      room.items.some(
        (o) =>
          !o ||
          !Object.hasOwn(cat, o.id) ||
          ![o.x, o.y].every((n) => Number.isInteger(n) && n >= 0 && n < 256),
      )
    )
      throw Error(t("invalid"));
  }
  rooms.house ??= { kind: "FarmHouse", items: [] };
  const house = plan.items.find(item => item.id === "Farmhouse");
  const level = house?.houseLevel ?? plan.houseLevel ??
    (["FarmHouse", "FarmHouse1", "FarmHouse2"].indexOf(rooms.house.kind));
  if (!Number.isInteger(level) || level < 0 || level > 3) throw Error(t("invalid"));
  plan.houseLevel = level;
  if (house) house.houseLevel = level;
  const kind = ["FarmHouse", "FarmHouse1", "FarmHouse2", "FarmHouse2"][level];
  if (rooms.house.kind !== kind) {
    // Keep furniture in the coordinates of the floor plan it was placed on.
    rooms["saved-" + rooms.house.kind] = rooms.house;
    rooms.house = rooms["saved-" + kind] ?? {kind, items:[]};
    delete rooms["saved-" + kind];
  }
  rooms.glass ??= { kind: "Greenhouse", items: [] };
  rooms.cellar ??= { kind: "Cellar", items: [] };
  let next = 1,
    greenhouse = false,
    cellar = 1;
  for (const item of plan.items) {
    const kind = cat[item.id].interior;
    if (!kind || !interiors[kind]) continue;
    if (
      kind === "Greenhouse" &&
      (!item.roomId || item.roomId === "glass") &&
      !greenhouse
    ) {
      item.roomId = "glass";
      greenhouse = true;
      continue;
    }
    if (kind === "FarmHouse") {
      rooms["cellar" + ++cellar] ??= { kind: "Cellar", items: [] };
    }
    if (typeof item.roomId !== "string" || !Object.hasOwn(rooms, item.roomId)) {
      while (rooms["building" + next]) next++;
      item.roomId = "building" + next;
      rooms[item.roomId] = { kind, items: [] };
    }
  }
}

export function locations(plan, cat, itemName) {
  const names = {
    house: itemName(cat.Farmhouse),
    glass: itemName(cat.Greenhouse),
    cellar: t("cellar"),
  };
  for (const key of Object.keys(plan.rooms))
    if (/^cellar\d+$/.test(key)) names[key] = t("cellar") + " " + key.slice(6);
  for (const item of plan.items)
    if (
      item.roomId &&
      item.roomId !== "glass" &&
      Object.hasOwn(plan.rooms, item.roomId)
    )
      names[item.roomId] =
        itemName(cat[item.id]) + " (" + item.x + ", " + item.y + ")";
  return Object.entries(names).map(([id, name]) => ({ id, name }));
}
