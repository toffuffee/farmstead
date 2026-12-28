import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  watchFile,
  unwatchFile,
  writeFileSync,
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
  const url = mode === "pages"
    ? "https://toffuffee.github.io/farmstead/"
    : loadEnv(mode, process.cwd(), "SITE_").SITE_URL;
  const site = url ? new URL(url).href.replace(/\/*$/, "/") : "";
  if (site && !/^https?:/.test(site))
    throw Error("SITE_URL must be an HTTP(S) origin");
  const basePath = revision && site ? new URL(site).pathname : "/";
  const gameBase = revision ? basePath + "game-" + revision + "/" : "/assets/";
  function localize(html, lang) {
    const en = lang === "en";
    const messages = JSON.parse(
      readFileSync(resolve("src/locales", lang + ".json"), "utf8"),
    );
    const base = site || "/";
    const image = base + (en ? "share-en.png" : "share.png");
    const title = messages.shareTitle;
    const description = messages.shareDescription;
    const alt = messages.shareAlt;
    const tags = [
      '<link rel="icon" href="' + gameBase + 's0.png">',
      "<title>" + title + "</title>",
      '<meta name="description" content="' + description + '">',
      '<meta property="og:locale" content="' + (en ? "en_US" : "ru_RU") + '">',
      '<meta property="og:locale:alternate" content="' +
        (en ? "ru_RU" : "en_US") +
        '">',
    ];
    for (const [key, value] of Object.entries({
      title,
      description,
      image,
      "image:alt": alt,
    })) {
      tags.push(
        '<meta property="og:' + key + '" content="' + value + '">',
        '<meta name="twitter:' + key + '" content="' + value + '">',
      );
    }
    if (site) {
      const url = site + lang + "/";
      tags.push(
        '<link rel="canonical" href="' + url + '">',
        '<meta property="og:url" content="' + url + '">',
      );
      for (const code of ["ru", "en", "x-default"])
        tags.push(
          '<link rel="alternate" hreflang="' +
            code +
            '" href="' +
            site +
            (code === "x-default" ? "" : code + "/") +
            '">',
        );
    }
    tags.push(
      '<script type="application/ld+json">' +
        JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "Farmstead",
          applicationCategory: "DesignApplication",
          operatingSystem: "Web",
          inLanguage: lang,
          description,
        }) +
        "</script>",
    );
    return html
      .replace('<html lang="ru">', '<html lang="' + lang + '">')
      .replace("<!--metadata-->", tags.join("\n"))
      .replace(
        "<!--intro-->",
        "<h1>" +
          title +
          "</h1><p>" +
          description +
          "</p><p>" +
          messages.noScript +
          "</p>",
      );
  }
  return {
    base: basePath,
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
        transformIndexHtml(html, ctx) {
          if (command === "build") return html;
          return localize(
            html,
            (ctx.originalUrl || ctx.path).startsWith("/en/") ? "en" : "ru",
          );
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
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
                ["ru", "en"]
                  .map((lang) => "<url><loc>" + site + lang + "/</loc></url>")
                  .join("") +
                "</urlset>",
            });
        },
        writeBundle({ dir }) {
          if (mode === "pages") writeFileSync(resolve(dir, ".nojekyll"), "");
          const template = readFileSync(resolve(dir, "index.html"), "utf8");
          for (const lang of ["ru", "en"]) {
            mkdirSync(resolve(dir, lang), { recursive: true });
            writeFileSync(
              resolve(dir, lang, "index.html"),
              localize(template, lang),
            );
          }
          writeFileSync(resolve(dir, "index.html"), localize(template, "ru"));
          // Only ship generated sprites and tables. Local save overrides stay private.
          for (const name of readdirSync("public")) {
            if (
              /^(config\.js|lucide\.min\.js|xjunimodance\.gif|junimo-still\.png|share(-en)?\.png|nunito-.*\.woff2)$/.test(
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
