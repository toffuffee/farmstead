const fs = require("node:fs");
const { findGame, resolveGame } = require("./game-path.cjs");
const { execFileSync } = require("node:child_process");
const action = process.argv[2] || "start";
const settings = ".game-path";
function choose() {
  if (process.argv[3]) return process.argv[3];
  if (process.platform === "win32") {
    return execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-STA",
        "-Command",
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; " +
          "$d=New-Object Windows.Forms.FolderBrowserDialog; $d.Description='Choose Stardew Valley or its Content folder'; " +
          "$d.ShowNewFolderButton=$false; if($d.ShowDialog() -eq 'OK'){$d.SelectedPath}",
      ],
      { encoding: "utf8" },
    ).trim();
  }
  return "";
}
function locate() {
  let result = action === "choose" ? undefined : findGame({ settings, auto: process.argv[3] === "--auto" });
  if (action === "choose" || (!result && ["start", "update"].includes(action) && process.platform === "win32"))
    result = { game: resolveGame(choose()), source: "Manual" };
  if (!result?.game) {
    console.error(
      "Choose the Stardew Valley folder with npm run choose-game, or set SDV to its path.",
    );
    process.exit(1);
  }
  console.log(`[${result.source}] ${result.game}`);
  return result.game;
}
function generate() {
  const game = locate();
  require("./assets.cjs").update({ game, build: action === "update" });
  if (action === "choose" || action === "start" || action === "update")
    fs.writeFileSync(settings, game);
}
const archive =
  action === "import" ? process.argv[3] : process.env.FARMSTEAD_ASSETS;
if (action === "import" && !archive)
  throw Error("Provide the path to assets.zip");
if (action === "find") locate();
else if (action === "import" || (archive && ["ensure", "start"].includes(action))) {
  require("./assets.cjs").update({ archive });
} else if (
  ["choose", "assets", "update"].includes(action) ||
  !fs.existsSync("public/assets/manifest.json")
) {
  generate();
} else if (action === "ensure")
  require("./assets.cjs").validateManifest("public/assets");
if (action === "start")
  import("vite").then(async ({ createServer }) => {
    const server = await createServer({ server: { open: true } });
    await server.listen();
    server.printUrls();
  });
