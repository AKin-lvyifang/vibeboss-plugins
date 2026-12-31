import fs from "node:fs";
import path from "node:path";
const read = (p) => fs.readFileSync(p, "utf8");
const shared = path.dirname(import.meta.filename);
const common = (n) => read(path.join(shared, n));
const text = (zh, en) => ({ zh, en });
const agent = ["agent", "side", "panel"],
  s = { type: "string" },
  projectId = s;
function tool(name, zh, en, write, properties = {}, required = []) {
  return {
    name,
    description: text(zh, en),
    from: agent,
    uses: [write ? "storage.write" : "storage.read"],
    ...(write ? { view: "chat" } : {}),
    inputSchema: { type: "object", properties, required, additionalProperties: false },
  };
}
export async function bundle(build, settings, options = {}) {
  const { slug, ...listing } = settings;
  const target = "../../plugins/" + slug + "/";
  const write = (name, body) => fs.writeFileSync(target + name, body);
  const manifest = {
    format: 1,
    api: 1,
    id: "vibeboss." + slug,
    version: "1.0.2",
    ...listing,
    runtime: "quickjs",
    places: ["chat", "panel", "side", "tool"],
    permissions: [
      {
        kind: "storage",
        reason: text(
          "按项目在本机保存 Markdown 原文和版本号。",
          "Save Markdown and revisions locally by project.",
        ),
      },
    ],
    tools: [
      tool("list", "列出项目中的文档，按修改时间倒序。", "List documents, most recent first.", false),
      tool(
        "read",
        "传 id 读取原文和版本号，默认最近修改的一份。",
        "Read Markdown and revision by id. Defaults to the latest document.",
        false,
        { id: s, projectId },
      ),
      tool(
        "create",
        "传 title 和 Markdown 格式的 source，新建并显示预览。",
        "Create and preview a document with title and Markdown source.",
        true,
        { title: s, source: s, projectId },
        ["title", "source"],
      ),
      tool(
        "update",
        "先读最新版本，再传完整原文和 expectedRevision。冲突后重新读取。",
        "Read first, then send the full edited source and expectedRevision. Read again on conflict.",
        true,
        { id: s, source: s, title: s, expectedRevision: { type: "integer" }, projectId },
        ["id", "source", "expectedRevision"],
      ),
    ],
  };
  const result = await build({
    entryPoints: ["main.js"],
    bundle: true,
    format: "iife",
    target: "es2022",
    charset: "utf8",
    write: false,
    metafile: true,
    treeShaking: true,
    legalComments: "inline",
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.PLUGIN_VERSION": JSON.stringify(manifest.version),
    },
    ...options,
  });
  const seen = new Set(),
    credits = [];
  for (const [file, meta] of Object.entries(Object.values(result.metafile.outputs)[0].inputs)) {
    if (!meta.bytesInOutput || !file.startsWith("node_modules/")) continue;
    let dir = path.dirname(file);
    while (
      dir.startsWith("node_modules/") &&
      (!fs.existsSync(dir + "/package.json") || !JSON.parse(read(dir + "/package.json")).name)
    )
      dir = path.dirname(dir);
    if (seen.has(dir)) continue;
    seen.add(dir);
    const { name, version, license } = JSON.parse(read(dir + "/package.json"));
    const files = fs
      .readdirSync(dir)
      .filter((x) => /^(?:license(?:-mit)?|licence|copying|notice)(?:\.(?:md|txt))?$/i.test(x));
    if (!files.length) throw Error("Check license: " + name + " " + version);
    credits.push(
      name + " " + version + " (" + license + ")\n" + files.map((x) => read(dir + "/" + x)).join("\n"),
    );
  }
  for (const name of fs.readdirSync(".").filter((x) => x.endsWith("-LICENSE.txt")))
    credits.push(name + "\n" + read(name));
  const notices = credits
    .join("\n\n")
    .replace(/[ \t\r]+$/gm, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll(":", "&#58;");
  const code = result.outputFiles[0].text
    .replace(/^\s*\/\/ https?:[^\n]+$/gm, "")
    .replace(/<\/script/gi, "<\\/script");
  const html =
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>\n' +
    common("base.css") +
    "\n" +
    read("style.css") +
    "\n</style>\n" +
    common("layout.html") +
    "\n<script>\n" +
    code +
    '\n</script>\n<template id="notices"><pre>\n' +
    notices +
    "\n</pre></template>\n";
  write("plugin.json", JSON.stringify(manifest, null, 2) + "\n");
  write("tools.js", common("tools.js"));
  write("panel.html", html);
  console.log(
    Buffer.byteLength(html),
    "bytes",
    credits
      .map((c) => c.split("\n")[0])
      .sort()
      .join(", "),
  );
}
