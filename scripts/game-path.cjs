const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

function read(file) {
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    return "";
  }
}

function resolveGame(input) {
  const clean = input?.trim().replace(/^"(.*)"$/, "$1");
  if (!clean) return;
  const root = path.resolve(clean);
  // Xbox can have a second Content directory inside the installation root.
  const options = [root, path.join(root, "Content"), path.join(root, "Contents/MacOS")];
  if (path.basename(root).toLowerCase() === "content") options.push(path.dirname(root));
  return options.find((folder) =>
    ["Maps/Farm.xnb", "Data/Objects.xnb", "Data/Buildings.xnb"].every((file) => {
      try {
        return fs.statSync(path.join(folder, "Content", file), { throwIfNoEntry: false })?.isFile();
      } catch {
        return false;
      }
    }),
  );
}

function windowsInfo() {
  const script = String.raw`
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    $ErrorActionPreference = 'SilentlyContinue'
    $steam = @(
      (Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath
      (Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam').InstallPath
      (Get-ItemProperty 'HKLM:\SOFTWARE\Valve\Steam').InstallPath
    )
    $games = @(foreach ($key in 'HKLM:\SOFTWARE\WOW6432Node','HKLM:\SOFTWARE','HKCU:\Software') {
      Get-ItemProperty "$key\GOG.com\Games\*" | Where-Object { $_.gameName -eq 'Stardew Valley' } | ForEach-Object { $_.path }
      (Get-ItemProperty "$key\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 413150").InstallLocation
    })
    $drives = @([IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.IsReady } | ForEach-Object { $_.RootDirectory.FullName })
    @{steam=$steam; games=$games; drives=$drives} | ConvertTo-Json -Compress
  `;
  try {
    return JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      encoding: "utf8", windowsHide: true, timeout: 5000, stdio: ["ignore", "pipe", "ignore"],
    }));
  } catch {
    return {};
  }
}

function* steamGames(roots) {
  const libraries = new Set(roots.filter(Boolean).map((root) => path.resolve(root)));
  for (const root of [...libraries]) {
    const vdf = read(path.join(root, "steamapps/libraryfolders.vdf"));
    // Older Steam clients used numbered keys instead of nested path fields.
    for (const [, value] of vdf.matchAll(/"(?:path|\d+)"\s+"([^"]+)"/gi)) {
      const library = value.replace(/\\\\/g, "\\");
      if (path.isAbsolute(library)) libraries.add(path.resolve(library));
    }
  }
  for (const library of libraries) {
    const apps = path.join(library, "steamapps");
    const manifest = read(path.join(apps, "appmanifest_413150.acf"));
    const name = manifest.match(/"installdir"\s+"([^"\\/:]+)"/i)?.[1];
    if (name && name !== "." && name !== "..")
      yield [path.join(apps, "common", name), "Steam 413150"];
  }
  for (const library of libraries)
    yield [path.join(library, "steamapps/common/Stardew Valley"), "Steam"];
}

function* candidates({ env, platform, getWindowsInfo, settings, auto }) {
  if (!auto) {
    yield [env.SDV, "SDV"];
    yield [read(settings), ".game-path"];
  }
  if (platform !== "win32") {
    if (env.HOME) yield* steamGames([
      ".steam/steam", ".local/share/Steam", "Library/Application Support/Steam",
      ".var/app/com.valvesoftware.Steam/.local/share/Steam",
    ].map((dir) => path.join(env.HOME, dir)));
    return;
  }
  const { steam = [], games = [], drives = [] } = getWindowsInfo();
  const disks = new Set(drives);
  if (env.SystemDrive) disks.add(env.SystemDrive + "\\");
  const programs = [env["ProgramFiles(x86)"], env.ProgramFiles].filter(Boolean);
  const roots = [...steam, ...programs.map((dir) => path.join(dir, "Steam"))];
  for (const disk of disks)
    roots.push(path.join(disk, "SteamLibrary"), path.join(disk, "Steam"));
  yield* steamGames(roots);
  for (const game of games) yield [game, "Windows registry"];
  for (const dir of [...programs, ...disks]) {
    yield [path.join(dir, "GOG Galaxy/Games/Stardew Valley"), "GOG Galaxy"];
    yield [path.join(dir, "GOG Games/Stardew Valley"), "GOG"];
  }
  for (const disk of disks)
    for (const name of ["Stardew Valley", "StardewValley"])
      yield [path.join(disk, "XboxGames", name), "Xbox"];
}

function findGame({
  env = process.env, platform = process.platform, getWindowsInfo = windowsInfo,
  settings = ".game-path", auto = false,
} = {}) {
  for (const [input, source] of candidates({ env, platform, getWindowsInfo, settings, auto })) {
    const game = resolveGame(input);
    if (game) return { game, source };
  }
}

module.exports = { findGame, resolveGame };
