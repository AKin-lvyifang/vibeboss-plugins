import { build } from "esbuild";
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import manifest from "./manifest.mjs";

const dest = "../../plugins/excalidraw/";
const dist = "node_modules/@excalidraw/excalidraw/dist/prod";
const read = (path) => readFileSync(path, "utf8");
const write = (file, content) => writeFileSync(dest + file, content);
const chunk = read(dist + "/chunk-K2UTITRG.js");
const fontNames = new Map(
  [...chunk.matchAll(/var ([\w$]+)="(\.\/fonts\/[^"]+\.woff2)"/g)].map((m) => [m[1], m[2]]),
);
const ranges = Object.fromEntries(
  [...chunk.matchAll(/\{uri:([\w$]+),descriptors:\{unicodeRange:"([^"]+)"/g)].map((m) => [
    fontNames.get(m[1]),
    m[2],
  ]),
);
const fontData = [];
for (const family of readdirSync(dist + "/fonts").sort()) {
  // Server-only Liberation and deprecated Cascadia use local system substitutes.
  if (["Liberation", "Cascadia"].includes(family)) continue;
  for (const file of readdirSync(dist + "/fonts/" + family).sort()) {
    if (!file.endsWith(".woff2")) continue;
    const path = "./fonts/" + family + "/" + file;
    const base64 = readFileSync(join(dist, path))
      .toString("base64")
      .match(/.{1,76}/g)
      .join("\n");
    if (family === "Xiaolai" && !ranges[path]) throw Error("Missing Unicode range: " + path);
    fontData.push(
      '<script type="font/woff2" id="' +
        path +
        '" data-range="' +
        (ranges[path] || "") +
        '">\n' +
        base64 +
        "\n</script>",
    );
  }
}
if (fontData.filter((x) => x.includes("/Xiaolai/")).length !== 209) throw Error("Incomplete Xiaolai font");
function replace(text, from, to) {
  const result = text.replace(from, to);
  if (result === text) throw Error("Unexpected upstream version: " + from);
  return result;
}
const offline = {
  name: "offline-editor",
  setup(b) {
    b.onLoad({ filter: /chunk-ZUYEQ4TG\.js$/ }, () => ({
      contents: 'export const a={PROD:true,PKG_NAME:"@excalidraw/excalidraw",PKG_VERSION:"0.18.1"}',
    }));
    b.onLoad({ filter: /excalidraw\/dist\/prod\/chunk-K2UTITRG\.js$/ }, ({ path }) => {
      // No CDN fallback, fetch, Wasm subsetting or worker. SVG embeds only the used WOFF2 ranges.
      let s = replace(
        read(path),
        /async getContent\(t\)\{.*?getUnicodeRangeRegex\(\)\{/s,
        "async getContent(){return this.urls[0]}getUnicodeRangeRegex(){",
      );
      s = replace(
        s,
        /static createUrls\(t\).*?;var Xo=jn;/s,
        'static createUrls(t){return t.startsWith("local:")?[]:[window.boardFont(t)]} static getFormat(){return "format(\'woff2\')"}};var Xo=jn;',
      );
      s = replace(s, 'n("Liberation Sans",...lc)', 'n("Liberation Sans",...dc)');
      s = replace(s, 'n("Cascadia",...Gd)', 'n("Cascadia",...dc)');
      return {
        contents: s
          .replace('OAI_API_KEY:"excalidraw-oai-api-key",', "")
          .replace("await fetch(e)", "await Promise.reject(new Error('Images unavailable offline'))"),
        loader: "js",
      };
    });
    b.onLoad({ filter: /excalidraw\/dist\/prod\/index\.js$/ }, ({ path }) => {
      const s = replace(read(path), /children:"Generate"/, "children:null");
      const disabled = 'Promise.reject(new Error("Online library unavailable"))';
      const local = s
        .replace("fetch(l)", disabled)
        .replace('fetch(`${v.VITE_APP_LIBRARY_BACKEND}/submit`,{method:"post",body:M})', disabled)
        .replace("window.open(void 0,p)", "null");
      return { contents: local, loader: "js" };
    });
    b.onResolve({ filter: /^\.\/locales\// }, (args) => {
      if (!/^\.\/locales\/(zh-CN|en)-/.test(args.path)) return { path: "empty", namespace: "unused" };
    });
    b.onResolve(
      {
        filter: /^(?:pica|image-blob-reduce|@excalidraw\/mermaid-to-excalidraw|\.\/data\/image-|\.\/subset-)/,
      },
      () => ({ path: "empty", namespace: "unused" }),
    );
    b.onLoad({ filter: /.*/, namespace: "unused" }, () => ({ contents: "export default {}" }));
  },
};
const options = {
  bundle: true,
  write: false,
  metafile: true,
  format: "iife",
  target: "es2022",
  charset: "utf8",
  legalComments: "inline",
  define: { "process.env.NODE_ENV": '"production"' },
  conditions: ["production"],
  plugins: [offline],
};
const editor = await build({ ...options, entryPoints: ["editor.jsx"] });
const shell = await build({ ...options, entryPoints: ["shell.js"] });
const notices = [read("Excalidraw-LICENSE.txt"), read("Fonts-LICENSE.txt")];
const packages = new Set();
for (const file of [...Object.keys(editor.metafile.inputs), ...Object.keys(shell.metafile.inputs)].sort()) {
  if (!file.startsWith("node_modules/")) continue;
  let dir = dirname(file);
  while (
    dir.startsWith("node_modules/") &&
    (!existsSync(dir + "/package.json") || !JSON.parse(read(dir + "/package.json")).name)
  )
    dir = dirname(dir);
  if (!dir.startsWith("node_modules/") || packages.has(dir)) continue;
  packages.add(dir);
  const { name, version, license } = JSON.parse(read(dir + "/package.json"));
  if (name === "@excalidraw/excalidraw") continue;
  const licenseFile = readdirSync(dir).find((n) => /^licen[cs]e(?:-MIT)?(?:\.md|\.txt)?$/i.test(n));
  const fallback = "licenses/" + (name.startsWith("@radix-ui/") ? "radix" : name.replace("/", "-")) + ".txt";
  if (!licenseFile && !existsSync(fallback)) {
    console.error("MISSING LICENSE", dir, name, version, license);
    process.exitCode = 1;
    continue;
  }
  notices.push(name + " " + version + "\n" + read(licenseFile ? dir + "/" + licenseFile : fallback));
}
const css = read(dist + "/index.css")
  .replace(/@font-face\s*\{[^}]*\}/g, "")
  .replace(/\/\*# sourceMappingURL=.*$/gm, "");
const encode = (text) =>
  text.replaceAll("\r\n", "\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll(":", "&#58;");
// Remove links in the upstream help UI, embedded media templates and error pages.
const code = (result) =>
  result.outputFiles[0].text
    .replaceAll('"http://www.w3.org/1999/xlink"', "xlinkNamespace")
    .replaceAll('xmlns="http://www.w3.org/2000/svg"', `xmlns="' + svgNamespace + '"`)
    .replaceAll('Function("return this")()', "globalThis")
    .replace(/https?:\/\/(?!www\.w3\.org\/)[a-zA-Z0-9._-]+[^"`'<>\s$]*/g, "")
    .replace("https://${t.replace", "${t.replace")
    .replace(/<\/script/gi, "<\\/script");
const html = [
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
  "<style>",
  read("shell.css"),
  '</style><main id="app"></main>',
  ...fontData,
  '<template id="editorStyles"><style>',
  css,
  "</style></template>",
  "<script>function startEditor(){",
  'const xlinkNamespace="http://www.w3.org/1999/xlink";',
  'const svgNamespace="http://www.w3.org/2000/svg";',
  code(editor),
  "}",
  "</script>",
  "<script>",
  code(shell),
  "</script>",
  '<template id="copyright"><pre>',
  encode(notices.join("\n\n")),
  "</pre></template>",
].join("\n");
if (/\bfetch\(|window\.open\(|VITE_APP_FIREBASE_CONFIG/.test(html)) throw Error("Unexpected online feature");
if (Buffer.byteLength(html) > 50000000) throw Error("Panel too large");
write("panel.html", html);
write("plugin.json", JSON.stringify(manifest, null, 2) + "\n");
console.log({
  fonts: fontData.length,
  packages: packages.size,
  bytes: Buffer.byteLength(html),
  editor: editor.outputFiles[0].contents.length,
});
