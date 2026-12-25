import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  watchFile,
  unwatchFile,
} from "node:fs";
import { resolve } from "node:path";

export default defineConfig(({ mode, command }) => {
  const manifest =
    command === "build"
      ? JSON.parse(readFileSync("public/assets/manifest.json", "utf8"))
      : null;
  const revision = manifest?.revision;
  if (manifest && !/^[a-f0-9]{16}$/.test(revision))
    throw Error("Invalid asset revision");
  const gameBase = revision ? "/game-" + revision + "/" : "/assets/";
  const url = loadEnv(mode, process.cwd(), "SITE_").SITE_URL;
  const site = url ? new URL(url).origin + "/" : "";
  if (site && !/^https?:/.test(site))
    throw Error("SITE_URL must be an HTTP(S) origin");
  return {
    define: { __GAME_BASE__: JSON.stringify(gameBase) },
    build: { assetsDir: "static", copyPublicDir: false },
    server: {
      host: "127.0.0.1",
      port: 5177,
      strictPort: true,
      watch: {
        ignored: ["**/.update-*/**", "**/public/assets/**", "**/release/**"],
      },
    },
    plugins: [
      react(),
      {
        name: "farmstead-metadata",
        configureServer(server) {
          // Refresh Vite's public file index once after the whole pack was installed.
          const file = resolve("public/assets/manifest.json");
          const refresh = (stat) => {
            if (stat.size) void server.restart();
          };
          watchFile(file, { interval: 1000, persistent: false }, refresh);
          server.httpServer?.once("close", () => unwatchFile(file, refresh));
        },
        transformIndexHtml(html) {
          const image = (site || "/") + "share.png";
          const tags = [
            '<link rel="icon" href="' + gameBase + 's0.png">',
            '<meta property="og:image" content="' + image + '">',
            '<meta name="twitter:image" content="' + image + '">',
          ];
          if (site)
            tags.push(
              '<link rel="canonical" href="' + site + '">',
              '<meta property="og:url" content="' + site + '">',
            );
          return html.replace("</head>", tags.join("\n") + "\n</head>");
        },
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "robots.txt",
            source:
              "User-agent: *\nAllow: /\n" +
              (site ? "Sitemap: " + site + "sitemap.xml\n" : ""),
          });
          if (site)
            this.emitFile({
              type: "asset",
              fileName: "sitemap.xml",
              source:
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
                site +
                "</loc></url></urlset>",
            });
        },
        writeBundle({ dir }) {
          // Only ship generated sprites and tables. Local save overrides stay private.
          for (const name of readdirSync("public")) {
            if (
              /^(config\.js|lucide\.min\.js|share\.png|nunito-.*\.woff2)$/.test(
                name,
              )
            )
              copyFileSync(resolve("public", name), resolve(dir, name));
          }
          const target = resolve(dir, "game-" + revision);
          mkdirSync(target, { recursive: true });
          for (const name of [
            ...Object.keys(manifest.files),
            "manifest.json",
          ]) {
            if (
              !/^[^/\\:]+\.(png|json)$/.test(name) ||
              name === "house-decor.json"
            )
              throw Error(name);
            copyFileSync(resolve("public/assets", name), resolve(target, name));
          }
        },
      },
    ],
  };
});
