const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { zipSync, unzipSync } = require("fflate");
const live = path.resolve("public/assets");
const read = (dir, name) =>
  JSON.parse(fs.readFileSync(path.join(dir, name + ".json"), "utf8"));
const privateFile = "house-decor.json";
function digest(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}
function inventory(dir) {
  const cat = read(dir, "items");
  const groups = {
    farms: read(dir, "farms").map((f) => f.id),
    interiors: Object.keys(read(dir, "interiors")),
  };
  for (const [label, match] of Object.entries({
    buildings: (b) => b.allowsFloor !== undefined,
    recipes: (b) => b.recipe,
    furniture: (_, k) => k.startsWith("f") && !k.startsWith("fruit-"),
    wildTrees: (b) => b.wildType,
    fruitTrees: (b) => b.fruitType,
    crops: (_, k) => k.startsWith("c"),
    objects: (b) => b.source === "Objects",
    bigCraftables: (b) => b.source === "BigCraftables",
    paths: (b) => b.floor !== undefined,
    fences: (b) => b.fence,
    sprinklers: (b) => b.radius,
    catalog: () => true,
  }))
    groups[label] = Object.keys(cat)
      .filter((k) => match(cat[k], k))
      .sort();
  return groups;
}
function makeManifest(dir) {
  const files = {};
  for (const name of fs.readdirSync(dir).sort()) {
    if (name === privateFile || name === "manifest.json") continue;
    if (!/^[^/\\:]+[.](png|json)$/.test(name))
      throw Error("Unexpected asset: " + name);
    files[name] = digest(fs.readFileSync(path.join(dir, name)));
  }
  return {
    format: 1,
    revision: digest(JSON.stringify(files)).slice(0, 16),
    groups: inventory(dir),
    files,
  };
}
function pack(root, output, assetsOnly = false) {
  const files = Object.create(null);
  for (const filename of fs.readdirSync(root, { recursive: true })) {
    const file = path.join(root, filename);
    if (!fs.statSync(file).isFile() || path.basename(file) === privateFile)
      continue;
    if (assetsOnly && !/\.(png|json)$/.test(filename)) throw Error(filename);
    files[filename.split(path.sep).join("/")] = fs.readFileSync(file);
  }
  fs.writeFileSync(output, zipSync(files, { level: 1 }));
}
function unpack(file, dir) {
  let total = 0;
  const data = unzipSync(fs.readFileSync(file), {
    filter(entry) {
      total += entry.originalSize;
      if (
        total > 1024 ** 3 ||
        !/^[^/\\:]+[.](png|json)$/.test(entry.name) ||
        entry.name === privateFile
      )
        throw Error("Not a Farmstead asset pack");
      return true;
    },
  });
  for (const [name, bytes] of Object.entries(data))
    fs.writeFileSync(path.join(dir, name), bytes, { flag: "wx" });
}
function validateManifest(dir) {
  const actual = makeManifest(dir);
  const expected = read(dir, "manifest");
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw Error(
      "Asset files differ from the manifest. Rebuild or re-import the complete pack.",
    );
  return actual;
}
function report(previous, current) {
  const diff = {};
  for (const [name, ids] of Object.entries(current)) {
    const old = new Set(previous[name] || []);
    const updated = new Set(ids);
    diff[name] = {
      total: ids.length,
      added: ids.filter((i) => !old.has(i)),
      removed: [...old].filter((i) => !updated.has(i)),
    };
    const { total, added, removed } = diff[name];
    console.log(
      name.padEnd(16),
      total,
      "+" + added.length,
      "-" + removed.length,
    );
  }
  return diff;
}

function update({ game, archive, build }) {
  const stage = fs.mkdtempSync(path.resolve(".update-"));
  const dir = path.join(stage, "public/assets");
  const swaps = [];
  function move(from, to) {
    for (let attempt = 0; ; attempt++) {
      try {
        fs.renameSync(from, to);
        return;
      } catch (error) {
        if (!["EBUSY", "EPERM", "EACCES"].includes(error.code) || attempt >= 8)
          throw error;
        Atomics.wait(
          new Int32Array(new SharedArrayBuffer(4)),
          0,
          0,
          100 * (attempt + 1),
        );
      }
    }
  }
  function replace(from, to) {
    const backup = path.join(stage, "old-" + swaps.length);
    if (fs.existsSync(to)) move(to, backup);
    swaps.push({ to, backup, from });
    if (from) move(from, to);
  }
  let clean = true;
  try {
    fs.mkdirSync(dir, { recursive: true });
    const old = fs.existsSync(path.join(live, "farms.json"))
      ? inventory(live)
      : {};
    const run = (script) =>
      execFileSync(process.execPath, [path.join(__dirname, script)], {
        cwd: stage,
        stdio: ["ignore", "ignore", "inherit"],
        env: { ...process.env, SDV: game || "" },
      });
    if (archive) unpack(archive, dir);
    else {
      console.log("Reading game maps and item tables...");
      run("maps.cjs");
      run("catalog.cjs");
      fs.writeFileSync(
        path.join(dir, "manifest.json"),
        JSON.stringify(makeManifest(dir)),
      );
    }
    const manifest = validateManifest(dir);
    run("verify.cjs");
    const previous = path.join(live, privateFile);
    if (fs.existsSync(previous))
      fs.copyFileSync(previous, path.join(dir, privateFile));
    else fs.writeFileSync(path.join(dir, privateFile), '{"items":[]}');
    const diff = report(old, manifest.groups);
    const unsupported = read(dir, "unsupported");
    if (unsupported.missingSprites.length)
      console.warn(
        "No visible sprite in game data:",
        unsupported.missingSprites.map((x) => x.name).join(", "),
      );
    const previousFiles = fs.existsSync(path.join(live, "manifest.json"))
      ? read(live, "manifest").files
      : {};
    const changedFiles = Object.keys(manifest.files).filter(
      (file) => manifest.files[file] !== previousFiles[file],
    );
    let unchanged = false;
    try {
      unchanged = validateManifest(live).revision === manifest.revision;
    } catch {}
    if (!unchanged) {
      // Windows file watchers may keep the assets directory open indefinitely.
      // Publish individual verified files with the manifest as the last commit.
      fs.mkdirSync(live, { recursive: true });
      const current = new Set(fs.readdirSync(live));
      for (const [name, hash] of Object.entries(manifest.files)) {
        const to = path.join(live, name);
        current.delete(name);
        if (fs.existsSync(to) && digest(fs.readFileSync(to)) === hash) continue;
        replace(path.join(dir, name), to);
      }
      for (const name of current) {
        if (
          name !== privateFile &&
          name !== "manifest.json" &&
          (Object.hasOwn(previousFiles, name) ||
            /^s\d+(summer|fall|winter|-tiles|-fence|-winter)?\.png$/.test(name))
        )
          replace(null, path.join(live, name));
      }
      if (!fs.existsSync(previous))
        replace(path.join(dir, privateFile), previous);
      replace(
        path.join(dir, "manifest.json"),
        path.join(live, "manifest.json"),
      );
      validateManifest(live);
    }
    if (build) {
      const out = path.join(stage, "dist");
      const release = path.join(stage, "release");
      fs.mkdirSync(release);
      execFileSync(
        process.execPath,
        [
          path.resolve("node_modules/vite/bin/vite.js"),
          "build",
          "--outDir",
          out,
        ],
        { stdio: "inherit" },
      );
      pack(live, path.join(release, "assets.zip"), true);
      pack(out, path.join(release, "site.zip"));
      fs.writeFileSync(
        path.join(release, "changes.json"),
        JSON.stringify(
          { revision: manifest.revision, diff, unsupported, changedFiles },
          null,
          2,
        ),
      );
      replace(out, path.resolve("dist"));
      fs.mkdirSync("release", { recursive: true });
      for (const name of fs.readdirSync(release))
        replace(path.join(release, name), path.resolve("release", name));
      console.log(
        "Ready: release/site.zip, release/assets.zip, release/changes.json",
      );
    }
    console.log("Game assets verified:", manifest.revision);
  } catch (error) {
    clean = false;
    for (const { from, to, backup } of swaps.reverse()) {
      if (from && fs.existsSync(to)) move(to, from);
      if (fs.existsSync(backup)) move(backup, to);
    }
    clean = true;
    throw error;
  } finally {
    if (clean)
      fs.rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
  }
}
module.exports = { update, validateManifest };
