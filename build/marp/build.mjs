import { build } from "esbuild";
import { bundle } from "../markdown/build.mjs";
await bundle(build, {
  slug: "marp",
  version: "1.0.2",
  name: { zh: "Marp 幻灯片", en: "Marp Slides" },
  summary: {
    zh: "用 Markdown 写幻灯片，改文字、换主题，随时放映。",
    en: "Write slides in Markdown, edit the text, switch themes and present.",
  },
  example: { zh: "把这份复盘写成四页幻灯片。", en: "Turn this review into four slides." },
  category: "office",
  tags: [
    { zh: "幻灯片", en: "Slides" },
    { zh: "演示", en: "Presentation" },
  ],
  features: [
    { zh: "通过缩略图翻页，边改原文边预览。", en: "Navigate thumbnails and preview edits as you type." },
    {
      zh: "导出 Markdown、离线 HTML、PDF 和 PPTX。PDF 和 PPTX 为图片版，文字不可编辑。",
      en: "Export Markdown, standalone HTML, PDF or PPTX. PDF and PPTX use slide images with non-editable text.",
    },
  ],
});
await import("./finish.mjs");
