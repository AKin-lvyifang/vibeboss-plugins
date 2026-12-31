import { saveOnRefresh } from "../save-refresh.js";
import rough from "roughjs/bin/rough";
const app = document.getElementById("app");
let context = {},
  editor,
  seq = 0;
const pending = new Map();
const saves = saveOnRefresh();
const send = (payload) => parent.postMessage({ jsonrpc: "2.0", ...payload }, "*");
function request(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const cancel = saves.timeout(() => {
      pending.delete(id);
      reject(Error("timeout"));
    }, 30000);
    pending.set(id, { resolve, reject, cancel });
    send({ id, method, params });
  });
}
window.boardFont = (uri) => {
  const node = document.getElementById(uri);
  if (!node) throw Error("Missing font: " + uri);
  return "data:font/woff2;base64," + node.textContent.replace(/\s/g, "");
};
const tr = (zh, en) => (context.locale?.startsWith("zh") ? zh : en);
const call = async (name, args = {}) =>
  (await request("tools/call", { name, arguments: args })).structuredContent;
function setup(host) {
  context = { ...context, ...host };
  document.documentElement.lang = tr("zh-CN", "en");
  document.documentElement.dataset.theme = context.theme;
  for (const [prop, value] of Object.entries(context.styles?.variables || {}))
    if (prop.startsWith("--")) document.documentElement.style.setProperty(prop, value);
  if (editor) editor.context();
}
window.addEventListener("message", (event) => {
  if (event.source !== parent || event.data?.jsonrpc !== "2.0") return;
  const { id, method, result, error, params } = event.data;
  if (saves.connection(method)) {
    if (method === "ui/notifications/vibeboss-reconnected") void editor?.resume();
    else if (document.activeElement?.matches("textarea.excalidraw-wysiwyg")) document.activeElement.blur();
    return;
  }
  if (method === "ui/resource-teardown") return send({ id, result: {} });
  if (method === "ui/notifications/host-context-changed") return setup(params);
  if (method === "ui/notifications/tool-result" && params.structuredContent) {
    if (context.surface === "chat") {
      showCard(params.structuredContent);
    } else editor?.receive(params.structuredContent);
  }
  if (pending.has(id)) {
    const { resolve, reject, cancel } = pending.get(id);
    pending.delete(id);
    cancel();
    if (error || result?.isError) reject(Error(error?.message || "refused"));
    else resolve(result);
  }
});
function used(range, chars) {
  if (!range) return true;
  return range.split(",").some((token) => {
    const [a, b = a] = token
      .replace(/^U\+/i, "")
      .split("-")
      .map((v) => parseInt(v, 16));
    return chars.some((c) => c >= a && c <= b);
  });
}
function showCard({ board, preview: scene }) {
  if (!scene?.elements?.length) {
    app.textContent = tr("白板暂无内容", "This board is empty");
    return;
  }
  const chars = [...new Set(scene.elements.map((e) => e.text || "").join(""))].map((c) => c.codePointAt(0));
  for (const font of document.querySelectorAll('script[type="font/woff2"]')) {
    const family = font.id.split("/")[2];
    if (
      !["Excalifont", "Xiaolai", "Nunito", "Virgil", "Lilita", "ComicShanns"].includes(family) ||
      !used(font.dataset.range, chars)
    )
      continue;
    const face = new FontFace(
      { Lilita: "Lilita One", ComicShanns: "Comic Shanns" }[family] || family,
      "url(" + boardFont(font.id) + ")",
      font.dataset.range ? { unicodeRange: font.dataset.range } : {},
    );
    document.fonts.add(face);
  }
  const svgNode = (name, attrs = {}) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const svg = svgNode("svg", { role: "img", "aria-label": board.title });
  svg.style.background = scene.background;
  app.className = "preview";
  app.replaceChildren(svg);
  const draw = rough.svg(svg);
  for (const e of scene.elements) {
    const { x, y, width: w, height: h, type, strokeColor: stroke, strokeWidth, roughness, seed } = e;
    const options = {
      stroke,
      strokeWidth,
      roughness,
      seed,
      fill: e.backgroundColor === "transparent" ? undefined : e.backgroundColor,
      fillStyle: e.fillStyle,
      strokeLineDash: e.strokeStyle === "dashed" ? [9, 7] : e.strokeStyle === "dotted" ? [2, 5] : undefined,
    };
    const group = svgNode("g", {
      opacity: (e.opacity ?? 100) / 100,
      transform: "rotate(" + ((e.angle || 0) * 180) / Math.PI + " " + (x + w / 2) + " " + (y + h / 2) + ")",
    });
    if (type === "text") {
      const size = e.fontSize || 20;
      const pos = { left: 0, center: 0.5, right: 1 }[e.textAlign] || 0;
      const family =
        {
          1: "Virgil",
          2: "Helvetica",
          3: "monospace",
          5: "Excalifont",
          6: "Nunito",
          7: "Lilita One",
          8: "Comic Shanns",
        }[e.fontFamily] || "Excalifont";
      e.text.split("\n").forEach((line, i) => {
        const node = svgNode("text", {
          x: x + w * pos,
          y: y + size * (0.92 + i * (e.lineHeight || 1.25)),
          fill: stroke,
          "font-family": family + ",Xiaolai,sans-serif",
          "font-size": size,
          "text-anchor": pos === 1 ? "end" : pos === 0.5 ? "middle" : "start",
        });
        node.textContent = line;
        group.append(node);
      });
    } else if (type === "ellipse") group.append(draw.ellipse(x + w / 2, y + h / 2, w, h, options));
    else if (type === "diamond")
      group.append(
        draw.polygon(
          [
            [x + w / 2, y],
            [x + w, y + h / 2],
            [x + w / 2, y + h],
            [x, y + h / 2],
          ],
          options,
        ),
      );
    else if (e.points?.length >= 2) {
      const pts = e.points.map(([px, py]) => [x + px, y + py]);
      group.append(draw.linearPath(pts, options));
      const head = ([ax, ay], [bx, by]) => {
        const a = Math.atan2(by - ay, bx - ax);
        const tip = (d) => [bx - 16 * Math.cos(a + d), by - 16 * Math.sin(a + d)];
        group.append(draw.linearPath([tip(0.46), [bx, by], tip(-0.46)], options));
      };
      if (e.endArrowhead) head(pts.at(-2), pts.at(-1));
      if (e.startArrowhead) head(pts[1], pts[0]);
    } else group.append(draw.rectangle(x, y, w, h, options));
    svg.append(group);
  }
  const fit = () => {
    const { x, y, width, height } = svg.getBBox();
    svg.setAttribute("viewBox", [x - 22, y - 22, width + 44, height + 44].join(" "));
    send({
      method: "ui/notifications/size-changed",
      params: {
        height: Math.round(Math.max(146, Math.min(440, (innerWidth * (height + 44)) / (width + 44)))),
      },
    });
  };
  fit();
  document.fonts.ready.then(fit);
  window.addEventListener("resize", fit);
}
request("ui/initialize", {
  appInfo: { name: "Excalidraw Whiteboard", version: "1.0.3" },
  appCapabilities: {},
  protocolVersion: "2026-01-26",
})
  .then(({ hostContext }) => {
    setup(hostContext);
    if (context.surface !== "chat") {
      document.head.append(document.getElementById("editorStyles").content.cloneNode(true));
      for (const [suffix, weight] of [
        ["Regular", 400],
        ["Medium", 500],
        ["SemiBold", 600],
        ["Bold", 700],
      ]) {
        document.fonts.add(
          new FontFace(
            "Assistant",
            "url(" + boardFont("./fonts/Assistant/Assistant-" + suffix + ".woff2") + ")",
            { weight: String(weight) },
          ),
        );
      }
      window.EXCALIDRAW_EXPORT_SOURCE = "VibeBoss";
      startEditor();
      editor = window.createWhiteboard({ app, call, request, tr, saves, getContext: () => context });
    }
    send({ method: "ui/notifications/initialized", params: {} });
  })
  .catch((error) => {
    console.error(error);
    app.textContent = tr("白板加载失败，请重新打开。", "Could not load the board. Reopen to retry.");
  });
