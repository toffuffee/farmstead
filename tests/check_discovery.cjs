const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { findGame, resolveGame } = require("../scripts/game-path.cjs");

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "farmstead-"));
function write(file, value = "") {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value);
}
function install(folder) {
  for (const file of ["Maps/Farm", "Data/Objects", "Data/Buildings"])
    write(path.join(folder, "Content", file + ".xnb"));
  return folder;
}

try {
  const settings = path.join(temp, ".game-path");
  const steam = path.join(temp, "Custom Steam");
  const info = { steam: [steam], drives: [temp] };
  const env = {};
  const options = { settings, platform: "win32", env, getWindowsInfo: () => info };
  const find = (extra) => findGame({ ...options, ...extra });
  assert.equal(find(), undefined);
  const old = path.join(temp, "old");
  write(settings, old);
  write(path.join(old, "Content/Maps/Farm.xnb"));
  assert.equal(find(), undefined);

  const library = path.join(temp, "Other Library");
  const vdf = path.join(steam, "steamapps/libraryfolders.vdf");
  const apps = path.join(library, "steamapps");
  const moved = install(path.join(apps, "common", "Custom Directory"));
  write(path.join(apps, "appmanifest_413150.acf"), '"installdir" "Custom Directory"');
  for (const key of ['"path"', '"1"']) {
    write(vdf, key + " " + JSON.stringify(library));
    assert.deepEqual(find(), { game: moved, source: "Steam 413150" });
  }

  const saved = install(path.join(temp, "saved"));
  write(settings, path.join(saved, "Content"));
  env.SDV = old;
  assert.equal(find().game, saved);
  const explicit = install(path.join(temp, "explicit"));
  env.SDV = '"' + explicit + '"';
  assert.equal(find({ getWindowsInfo: () => assert.fail("Unexpected registry lookup") }).game, explicit);
  assert.equal(find({ auto: true }).game, moved);

  info.steam = [];
  const xbox = install(path.join(temp, "XboxGames/Stardew Valley/Content"));
  assert.equal(find({ auto: true }).game, xbox);
  assert.equal(resolveGame(xbox), xbox);
  assert.equal(resolveGame(path.join(xbox, "Content")), xbox);
  const gog = install(path.join(temp, "GOG Games/Stardew Valley"));
  assert.equal(find({ auto: true }).game, gog);
  info.games = [saved];
  assert.equal(find({ auto: true }).game, saved);
  console.log("Game discovery checks passed");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
