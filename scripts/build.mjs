import fs from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
const root = process.cwd(),
  out = path.join(root, "dist/client/assets");
await fs.rm(path.join(root, "dist"), { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
const bundle = await build({
  entryPoints: [path.join(root, "web/App.jsx")],
  outdir: out,
  bundle: true,
  format: "esm",
  splitting: true,
  minify: true,
  metafile: true,
  publicPath: "/assets",
  entryNames: "app-[hash]",
  chunkNames: "chunk-[hash]",
  assetNames: "media/[name]-[hash]",
  loader: { ".woff2": "file", ".jpg": "file", ".png": "file", ".webp": "file" },
  target: "es2022",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "eof",
});
const [entryPath, entryInfo] = Object.entries(bundle.metafile.outputs).find(
  ([p, info]) => p.endsWith(".js") && info.entryPoint?.endsWith("web/App.jsx"),
);
const notices = new Map();
for (const input of Object.keys(bundle.metafile.inputs)) {
  if (!input.includes("node_modules/")) continue;
  let dir = path.dirname(path.resolve(root, input));
  while (dir !== path.dirname(dir)) {
    try {
      const info = JSON.parse(
        await fs.readFile(path.join(dir, "package.json"), "utf8"),
      );
      if (info.name && !notices.has(info.name)) {
        const files = await fs.readdir(dir);
        const license = files.find((n) =>
          /^licen[sc]e(?:\.(?:md|txt))?$/i.test(n),
        );
        notices.set(info.name, {
          version: info.version,
          license: license
            ? await fs.readFile(path.join(dir, license), "utf8")
            : `License: ${info.license || "See package source"}`,
        });
      }
      break;
    } catch {
      dir = path.dirname(dir);
    }
  }
}
await fs.writeFile(
  path.join(root, "THIRD_PARTY_NOTICES.md"),
  "# Bundled dependency notices\n\nFont licenses are also included in web/fonts and dist/client/assets/media.\n\n" +
    [...notices]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, p]) => `## ${name} ${p.version}\n\n${p.license.trim()}\n`)
      .join("\n"),
);
const js = path.basename(entryPath),
  css = path.basename(entryInfo.cssBundle);
const fontDirectory = path.join(out, "media");
await fs.mkdir(fontDirectory, { recursive: true });
for (const name of await fs.readdir(path.join(root, "web/fonts")))
  if (name.endsWith(".txt"))
    await fs.copyFile(
      path.join(root, "web/fonts", name),
      path.join(fontDirectory, name),
    );
const preload = (await fs.readdir(fontDirectory)).find(
  (name) => name.startsWith("body-400-") && name.endsWith(".woff2"),
);
const config = JSON.parse(
  await fs.readFile(path.join(root, "project.json"), "utf8"),
);
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="${config.color}"><meta name="description" content="${config.description}"><title>${config.name}</title><link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/${css}"><link rel="preload" href="/assets/media/${preload}" as="font" type="font/woff2" crossorigin></head><body><div id="root"></div><script type="module" src="/assets/${js}"></script></body></html>`;
await fs.writeFile(path.join(root, "dist/client/index.html"), html);
await fs.writeFile(
  path.join(out, "favicon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="3" fill="${config.color}"/><path d="M4 4h10v10H4ZM18 4h10v10H18ZM4 18h10v10H4ZM18 18h10v10H18Z" fill="none" stroke="${config.id === "veilkit" ? "#1b1b17" : "white"}" stroke-width="1.5" transform="translate(3.2 3.2) scale(.8)"/></svg>`,
);
const assets = { "/": { type: "text/html; charset=utf-8", data: html } },
  types = {
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".txt": "text/plain",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  };
async function collect(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) await collect(p);
    else {
      const relative =
        "/" +
        path
          .relative(path.join(root, "dist/client"), p)
          .replaceAll(path.sep, "/");
      const binary = [".woff2", ".jpg", ".png", ".webp"].includes(
        path.extname(p),
      );
      const bytes = await fs.readFile(p);
      assets[relative] = {
        type: types[path.extname(p)] || "application/octet-stream",
        binary,
        data: binary ? bytes.toString("base64") : bytes.toString("utf8"),
      };
    }
  }
}
await collect(out);
await fs.mkdir(path.join(root, "dist/server"), { recursive: true });
await fs.writeFile(
  path.join(root, "server/assets.mjs"),
  "export default " + JSON.stringify(assets),
);
await build({
  entryPoints: [path.join(root, "server/worker.mjs")],
  outfile: path.join(root, "dist/server/index.js"),
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2022",
  platform: "browser",
});
console.log(
  `Built ${config.name}: ${Object.keys(assets).length} local assets.`,
);

await build({
  entryPoints: [path.join(root, "cli.mjs")],
  outfile: path.join(root, "dist/cli.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  legalComments: "eof",
});
