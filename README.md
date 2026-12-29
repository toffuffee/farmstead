<a id="top"></a>

![Farmstead · Stardew Valley Farm Planner](docs/banner.png)

<div align="center">

**Plan your next farm layout before you spend a single piece of hardwood.**

Farmstead is an unofficial, noncommercial fan project. ConcernedApe does not sponsor or endorse it.

[Open Farmstead](https://toffuffee.github.io/farmstead/) &nbsp;·&nbsp; [Quick start](#quick-start) &nbsp;·&nbsp; [Load a save](#load-a-save) &nbsp;·&nbsp; [Controls](#controls) &nbsp;·&nbsp; [Export](#export) &nbsp;·&nbsp; [Development](#development)

</div>

![The Farmstead editor showing Sunny Farm, the building catalog, fenced pastures, crop plots and a greenhouse](docs/editor.png)

Farmstead opens your Stardew Valley save in a local browser editor. Move the coop closer to the barn, pave a courtyard, or check which crops a sprinkler can reach. Keep a PNG beside the game while you build, and reopen the JSON plan whenever you want to try another layout.

| Farm maps | Seasons | Building options | Crafting recipes | Languages |
| :---: | :---: | :---: | :---: | :---: |
| **8** | **4** | **33** | **150** | **EN · RU** |

## Quick start

Use Node.js 24 and a PC installation of Stardew Valley. The local asset pipeline has been tested on Windows with game version 1.6.15. The editor uses React and Vite.

On Windows, double-click [Start Farmstead.cmd](./Start%20Farmstead.cmd) and press **S**. The launcher installs dependencies on first use. If the asset manifest is missing, it looks for Stardew Valley and generates the assets locally.

You can also run the project from PowerShell.

```powershell
npm ci
npm start
```

Open [Farmstead](http://127.0.0.1:5177/). **EN** and **RU** change the interface language. Search works in both languages.

### Find your game

The launcher checks `SDV`, then `.game-path`, skipping missing or incomplete installations. On Windows it then checks Steam libraries (including other drives), Steam and GOG registry entries, and common GOG and Xbox Games folders on fixed drives. It checks for the farm map, objects and buildings in `Content`.

- Run `npm run find-game` to print the selected folder and its source.
- Run `npm run find-game -- --auto` to test discovery without using saved paths or changing any files.
- Press **C** or run `npm run choose-game` to select the game folder or its **Content** directory manually. After successful generation the launcher saves the path in the ignored file `.game-path`. A valid `SDV` still takes priority on future runs.

## Update after a game patch

Update Stardew Valley on your computer. Press **U** in **Start Farmstead.cmd** or run `npm run update-game`. For unattended builds set `SDV` to the game directory containing `Content`. On other platforms use `npm run choose-game -- "/path/to/Stardew Valley"`.

The command reads game files, checks the generated pack in a temporary directory, builds the site and produces three files.

| Output | Purpose |
| --- | --- |
| `release/site.zip` | Extract at your web root to publish the complete site. |
| `release/assets.zip` | Private build input for another computer or CI runner. |
| `release/changes.json` | Added and removed IDs, changed assets and missing sprites. |

Use `npm run assets` for a local refresh without packaging. The generator reads additional farm registrations, building interiors, wild trees, fruit trees, fences, flooring, furniture, crops and item tables. The seven original numeric farm slots keep their save IDs. Inventory objects without known placement rules appear as markers. The game describes standard sprinkler coverage in English item descriptions. Unrecognized ranges produce a warning. A new file format, sprite layout or gameplay rule can still require code changes.

Run `npm run test:update` on a machine with game files to simulate new records. The test only writes temporary files.

## GitHub Pages

Open the hosted editor in [English](https://toffuffee.github.io/farmstead/en/) or [Russian](https://toffuffee.github.io/farmstead/ru/). Saves are processed in the browser.

Maintainers can run `npm run build:pages` to build into `release/pages/farmstead/` and `python tests/check_share.py --pages` to check both routes locally. Run `npm run deploy:pages` to rebuild and publish the site and its generated assets to the `gh-pages` branch of `origin`. GitHub Pages serves the root of that branch. Pushing changes to `master` alone does not publish them.

For a fork, change the Pages URL in `vite.config.mjs` before building. Only publish artwork you have permission to distribute.

## Deploy a static site

The root page opens in the saved interface language or the first supported browser language. Switching languages updates the address to `/ru/` or `/en/`. Copy that address to share the matching Open Graph and Twitter card. The bare domain has a Russian preview. Serve both language directories as static HTML before applying any fallback rewrite.

1. Build on a computer that has the game files. Run `npm ci` and `npm run choose-game` if you have not prepared the assets yet.
2. Copy [.env.example](.env.example) to `.env.local` and set `SITE_URL` to your public origin, for example `https://planner.example.org`. This enables absolute social image URLs, canonical metadata and the sitemap.
3. Run `npm run update-game`. Use `npm run preview` to inspect the production build locally.
4. Extract **`release/site.zip`** at the domain root or publish the contents of `dist/`. The host needs no game installation, Node.js or save upload endpoint. Deploy the new versioned game directory and scripts before switching the HTML. Revalidate `index.html` and `config.js` on each visit.

### Build on a server without the game

Store `assets.zip` as a private build artifact. Make it available as a local file on the build runner, then run the following from the checkout.

```sh
npm ci
npm run import-assets -- /path/to/assets.zip
npm run build
```

Alternatively set `FARMSTEAD_ASSETS` to the absolute archive path before `npm run build`. Only publish `dist/`. A failed pack check stops the build. Upload a fresh pack whenever the game data changes.

For a container deployment, build the static site first and then run these commands from the project directory.

```sh
docker build -t farmstead .
docker run --rm -p 8080:80 farmstead
```

The [Dockerfile](Dockerfile) packages the prebuilt site with Nginx. The container serves HTTP on port 80. Configure TLS at your hosting provider or reverse proxy. The original XNB files, local folder selection and save-specific decoration file are excluded from the production site. The generated images are accessible to visitors. Check your permission to distribute game artwork before making the site public.

### Repository link

Set `gitUrl` in [public/config.js](./public/config.js) to your repository’s web address and reload the editor. The **Git** link opens in a new tab. Leave the URL empty to hide it.

```js
export const gitUrl = "https://github.com/username/farmstead";
```

## Load a save

1. Click **Load farm → Choose file**.
2. Paste `%AppData%\StardewValley\Saves` into the file picker's address bar and press **Enter**.
3. Open your farm folder. Select the **extensionless file whose name matches the folder exactly**.

```text
Saves/
└── Daisy_123456789/
    ├── Daisy_123456789       ← Open this file
    ├── Daisy_123456789_old   ← Previous save
    ├── SaveGameInfo          ← Character summary
    └── SaveGameInfo_old
```

You can also drag a save or a Farmstead JSON file onto the map. The browser reads the file locally. Your game save stays intact.

> [!IMPORTANT]
> Farmstead autosaves one active layout in this browser. Export a JSON copy before loading another farm, creating a blank plan, or reopening the demo.

## Edit interiors

Use the location picker above the map to switch between the farm, farmhouse, greenhouse and cellar. In selection mode, double-click a building's base to open its interior. Place a shed, coop, barn, cabin or slime hutch to edit its interior. Coordinates distinguish buildings of the same type. Each location has its own undo and redo history during the session.

The editor reads supported rooms from saves, including nested building interiors. Crops in the greenhouse use the 120 soil tiles. Open **Furniture** with the armchair icon to browse the full collection. Filter by type or choose **Placeable here**. Selecting a restricted item opens a list of compatible locations. **JSON** stores the complete project. **PNG** exports the current location.

## Plan a layout

**Try a 5 × 5 crop plot.** Press <kbd>/</kbd>, search for **Iridium Sprinkler**, and place one in the center of a clear patch. Press <kbd>R</kbd> to see the 24 surrounding tiles it waters. Use <kbd>G</kbd> to count the tiles between plots.

| Task | How it works |
| --- | --- |
| Move a building | Press <kbd>V</kbd> and drag its base. A coop can sit on paving. When you move it, the paving stays in place. |
| Fill a courtyard | Choose a floor or path and drag diagonally. The preview shows the dimensions and tile count. Release to fill the free tiles. |
| Fence a pasture | Drag a fence across the map. Matching sections connect at corners and junctions. Leave a gap for a gate. |
| Estimate materials | Hover over a catalog card to see available costs and ingredients. The dimensions show the footprint in tiles. |
| Start from scratch | Click the farm name, choose a map, then select **Create blank plan**. |

### One coop, four seasons

| Spring | Summer | Fall | Winter |
| :---: | :---: | :---: | :---: |
| ![Coop among bright spring trees](docs/spring.png) | ![Coop under summer foliage](docs/summer.png) | ![Coop beside autumn trees](docs/fall.png) | ![Coop surrounded by snow](docs/winter.png) |

Use the season picker in the upper-right corner to preview the same layout throughout the year. Change seasons to check how trees, paths and grass look around a building.

## Controls

| Action | Mouse or keyboard |
| --- | --- |
| Select and move | <kbd>V</kbd> |
| Pan | <kbd>H</kbd>, hold <kbd>Space</kbd> and drag, or drag with the middle button |
| Zoom · fit the whole map | Mouse wheel · <kbd>F</kbd> |
| Search the catalog | <kbd>/</kbd> |
| Toggle grid · sprinkler coverage | <kbd>G</kbd> · <kbd>R</kbd> |
| Erase | <kbd>E</kbd>, then click or drag |
| Cancel placement or a pending fill | <kbd>Esc</kbd> or right-click |
| Undo · redo | <kbd>Ctrl</kbd> + <kbd>Z</kbd> · <kbd>Ctrl</kbd> + <kbd>Y</kbd> |

A rectangular fill counts as one edit. The editor keeps up to 80 undo steps during the current session.

## Export

Choose **Export → Download plan · JSON** to keep an editable copy. Give each version a different filename so you can compare layouts later. Open a JSON file through **Load farm**.

Choose **Export → Download map · PNG** for a full map with crisp pixel edges. The export includes the selected season and omits the editor controls, grid and sprinkler overlay.

| PNG scale | Standard farm | Best for |
| :--- | ---: | --- |
| 2× | 2,560 × 2,080 | A quick overview |
| **4×** (default) | **5,120 × 4,160** | A reference while playing |
| 8× | 10,240 × 8,320 | Inspecting individual tiles |

Larger maps produce larger images. If the browser runs out of memory at 8×, try 4× or 2×.

<details>
<summary><strong>Map sizes and planning limits</strong></summary>

| Farm | Tiles |
| --- | ---: |
| Standard, Riverland, Forest, Hill-top, Wilderness | 80 × 65 |
| Four Corners | 80 × 80 |
| Meadowlands | 100 × 75 |
| Beach | 110 × 110 |

Interior layouts use base game templates. Custom renovations, furniture rotations, animals and modded maps are not fully represented. Some growth stages, house upgrades and decorative objects use simplified artwork. Placement checks cover terrain and common collisions. The game makes the final call on construction. Sprinkler coverage assumes standard equipment without upgrades.

The catalog includes crafting results that act as planning markers, including consumables. JSON files store Farmstead layouts. Apply the changes yourself in Stardew Valley.

</details>

## Development

The build reads XNB files from the local game installation. Vite serves the development app on `127.0.0.1:5177`. The browser handles save parsing, editing and export.

| File | Responsibility |
| --- | --- |
| [scripts/read.cjs](scripts/read.cjs) | Read game data and register the XNB schemas |
| [scripts/maps.cjs](scripts/maps.cjs) | Build seasonal map layers, terrain masks and bush positions |
| [scripts/catalog.cjs](scripts/catalog.cjs) | Generate sprites, footprints, recipes and localized item names |
| [scripts/interiors.cjs](scripts/interiors.cjs) | Generate indoor maps, floors, walls and planting zones |
| [src/Farmstead.jsx](src/Farmstead.jsx) | React application, catalog and location picker |
| [src/rooms.js](src/rooms.js) | Connect buildings and room layouts |
| [src/model.js](src/model.js) | Parse XML saves and JSON plans, generate the demo |
| [src/editor.js](src/editor.js) | Render the canvas, handle tools, history and exports |
| [src/i18n.js](src/i18n.js) | Translate interface text between English and Russian |

Run `npm test` to verify game discovery, the pack manifest, catalog, sprites, interiors and seasonal layers for each detected map.

<details>
<summary><strong>Run the browser checks</strong></summary>

With Farmstead running, open a second PowerShell window in the project folder. The smoke test uses Python and Playwright's Chromium in a separate browser profile. It reads local saves when available and exercises placement, history, export, reimport and search.

```powershell
python -m pip install playwright
python -m playwright install chromium
python tests/check.py
python tests/check_rooms.py
npm run build
python tests/check_share.py
```

</details>

## License and credits

Farmstead's original source code is available under the [MIT License](./LICENSE).

**Stardew Valley © ConcernedApe.** All rights to the game's names, artwork, concepts and other game content remain with ConcernedApe. Farmstead claims no rights to those materials. The MIT license does not cover them, including when they appear in generated files, screenshots or promotional images.

Farmstead uses game assets with permission for this fan project. The project has no monetization of any kind. If the project causes problems, the maintainer will take it down at ConcernedApe's request. Anyone publishing a fork or a separate site should obtain their own permission to distribute game assets.

The build generates local game assets in `public/assets/`, which Git ignores. The editor uses [xnb](https://www.npmjs.com/package/xnb), [pngjs](https://www.npmjs.com/package/pngjs), [Lucide](https://lucide.dev/) and [Nunito](https://fontsource.org/fonts/nunito).

<div align="center">

[Back to the farm ↑](#top)

</div>

