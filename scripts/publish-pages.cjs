// Publish only the freshly built site, leaving the source branch and index alone.
const { execFileSync } = require("node:child_process");
const { existsSync, mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const site = resolve("release/pages/farmstead");
for (const file of [".nojekyll", "index.html", "en/index.html", "ru/index.html"])
  if (!existsSync(join(site, file))) throw Error("Incomplete Pages build");

const remote = execFileSync("git", ["remote", "get-url", "--push", "origin"], {
  encoding: "utf8",
}).trim();
const repo = mkdtempSync(join(tmpdir(), "farmstead-pages-"));
function git(...args) {
  return execFileSync("git", ["-c", "core.autocrlf=false", "--git-dir", repo,
    "--work-tree", site, ...args], { cwd: site, encoding: "utf8" }).trim();
}

try {
  git("init", "--quiet", "--initial-branch=gh-pages");
  git("remote", "add", "origin", remote);
  const ref = "refs/heads/gh-pages";
  if (git("ls-remote", "--heads", "origin", ref)) {
    git("fetch", "--depth=1", "origin", ref);
    git("update-ref", ref, "FETCH_HEAD");
  }
  git("add", "--force", "--all", ".");
  if (git("diff", "--cached", "--name-only")) {
    git("commit", "--quiet", "-m", "Deploy Farmstead to GitHub Pages");
    git("push", "origin", "HEAD:" + ref);
  } else console.log("The published site is already up to date.");
} finally {
  rmSync(repo, { recursive: true, force: true });
}
