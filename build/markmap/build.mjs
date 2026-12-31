import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { bundle } from "../markdown/build.mjs";
await bundle(
  build,
  {
    slug: "markmap",
    name: { zh: "Markmap 思维导图", en: "Markmap Mind Map" },
    summary: {
      zh: "把 Markdown 大纲画成思维导图，边改文字边看分支变化。",
      en: "Turn Markdown into an interactive mind map that updates as you edit.",
    },
    example: { zh: "把周末去杭州的行程整理成思维导图。", en: "Map out a weekend trip to Hangzhou." },
    category: "canvas",
    tags: [
      { zh: "思维导图", en: "Mind maps" },
      { zh: "大纲", en: "Outlines" },
    ],
    features: [
      { zh: "展开、收起分支，拖动和缩放导图。", en: "Expand and collapse branches, pan and zoom." },
      { zh: "导出 PNG、SVG 或 Markdown。", en: "Export PNG, SVG or Markdown." },
    ],
  },
  {
    plugins: [
      {
        name: "offline-outline",
        setup(b) {
          b.onLoad({ filter: /markmap-common\/dist\/index.mjs$/ }, ({ path }) => ({
            contents: readFileSync(path, "utf8").replace(
              "const urlBuilder = new UrlBuilder();",
              "const urlBuilder = null;",
            ),
            loader: "js",
          }));
          // Markmap only uses category10. Avoid bundling four unrelated 256-color interpolation tables.
          b.onLoad({ filter: /d3-scale-chromatic\.mjs$/ }, ({ path }) => {
            const src = readFileSync(path, "utf8");
            return {
              contents:
                src.slice(src.indexOf("function colors"), src.indexOf("var Accent")) +
                "export {category10 as schemeCategory10}",
              loader: "js",
            };
          });
        },
      },
    ],
  },
);
