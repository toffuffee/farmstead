const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const action = process.argv[2] || "start";
const settings = ".game-path";
function choose() {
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
  return process.argv[3] || "";
}
function generate() {
  let game =
    action === "choose"
      ? choose()
      : process.env.SDV ||
        (fs.existsSync(settings) && fs.readFileSync(settings, "utf8").trim()) ||
        "C:/Program Files (x86)/Steam/steamapps/common/Stardew Valley";
  if (
    ["start", "update"].includes(action) &&
    process.platform === "win32" &&
    !fs.existsSync(path.join(game, "Content", "Maps", "Farm.xnb"))
  )
    game = choose();
  if (path.basename(game).toLowerCase() === "content")
    game = path.dirname(game);
  if (!game || !fs.existsSync(path.join(game, "Content", "Maps", "Farm.xnb"))) {
    console.error(
      "Choose the Stardew Valley folder with npm run choose-game, or set SDV to its path.",
    );
    process.exit(1);
  }
  require("./assets.cjs").update({
    game: path.resolve(game),
    build: action === "update",
  });
  if (action === "choose" || action === "start" || action === "update")
    fs.writeFileSync(settings, path.resolve(game));
}
const archive =
  action === "import" ? process.argv[3] : process.env.FARMSTEAD_ASSETS;
if (action === "import" && !archive)
  throw Error("Provide the path to assets.zip");
if (action === "import" || (archive && ["ensure", "start"].includes(action))) {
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
