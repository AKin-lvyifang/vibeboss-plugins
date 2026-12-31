import { plugin } from "../markdown/shell.js";
import { Markmap } from "markmap-view";
import BlockParser from "markdown-it/lib/parser_block.mjs";
const parser = new BlockParser();
parser.ruler.disable(["table", "reference", "html_block"]);
const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function outline(md, title) {
  const root = { content: escape(title), children: [] };
  const headings = [{ level: 0, node: root }],
    lists = [];
  const parent = () => lists.at(-1) ?? headings.at(-1).node;
  function attach(text) {
    const n = { content: escape(text), children: [] };
    parent().children.push(n);
    return n;
  }
  let depth = 0;
  const tokens = [];
  parser.parse(
    md.replace(/\r\n?/g, "\n"),
    { block: parser, options: { maxNesting: 40, html: false } },
    {},
    tokens,
  );
  for (const token of tokens) {
    if (token.type === "heading_open") depth = Number(token.tag.slice(1));
    if (token.type === "list_item_open") lists.push(attach(""));
    if (token.type === "list_item_close") lists.pop();
    if (token.type === "inline") {
      // Markmap accepts HTML in node.content. Only escaped text and image descriptions enter it.
      const text = token.content
        .trim()
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1");
      if (lists.length && !lists.at(-1).content) lists.at(-1).content = escape(text);
      else if (depth && !lists.length) {
        while (headings.at(-1).level >= depth) headings.pop();
        headings.push({ level: depth, node: attach(text) });
      } else if (text) attach(text);
      depth = 0;
    } else if (["fence", "code_block"].includes(token.type)) attach(token.content.trim());
  }
  const top = root.children.length === 1 ? root.children[0] : root;
  top.children.forEach((child, i) => {
    const stack = [child];
    while (stack.length) {
      const n = stack.pop();
      n.payload = { branch: i };
      stack.push(...n.children);
    }
  });
  return top;
}
const ns = "http://www.w3.org/2000/svg";
const svgNode = (name, attrs) => {
  const el = document.createElementNS(ns, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
function snapshot(mm, svg, dark) {
  const { x1, x2, y1, y2 } = mm.state.rect;
  if (!(x2 > x1 && y2 > y1)) throw Error("layout");
  const width = Math.ceil(x2 - x1 + 72),
    height = Math.ceil(y2 - y1 + 72);
  const out = svgNode("svg", { width, height, viewBox: [x1 - 36, y1 - 36, width, height].join(" ") });
  out.append(svgNode("rect", { x: x1 - 36, y: y1 - 36, width, height, fill: dark ? "#191b20" : "#ffffff" }));
  const content = mm.g.node().cloneNode(true);
  content.removeAttribute("transform");
  for (const line of content.querySelectorAll("path")) line.setAttribute("fill", "none");
  for (const circle of content.querySelectorAll("circle")) {
    circle.setAttribute("r", "5");
    if (circle.getAttribute("fill")?.includes("var("))
      circle.setAttribute("fill", dark ? "#191b20" : "white");
  }
  // Native SVG text keeps exported labels readable in image viewers without HTML support.
  const original = svg.querySelectorAll("foreignObject");
  content.querySelectorAll("foreignObject").forEach((box, i) => {
    const node = original[i].firstElementChild.firstElementChild;
    const style = getComputedStyle(node),
      size = parseFloat(style.fontSize);
    const label = svgNode("text", {
      "font-family": "system-ui,sans-serif",
      "font-size": size,
      "font-weight": style.fontWeight,
      fill: dark ? "#f0f2f6" : "#222831",
    });
    // Use the actual DOM line breaks. Canvas font metrics differ between platforms.
    const lines = [];
    const text = node.firstChild;
    if (text?.nodeType === Node.TEXT_NODE) {
      const range = document.createRange();
      range.selectNodeContents(text);
      if (range.getClientRects().length < 2) lines.push(text.data);
      else {
        let at = 0,
          top = -Infinity;
        for (const char of text.data) {
          range.setStart(text, at);
          at += char.length;
          range.setEnd(text, at);
          const y = range.getBoundingClientRect().top;
          if (y > top + 1) {
            lines.push("");
            top = y;
          }
          lines[lines.length - 1] += char;
        }
      }
    }
    lines.forEach((line, j) => {
      const part = svgNode("tspan", {
        x: box.getAttribute("x"),
        y: 3 + size * 1.15 + j * parseFloat(style.lineHeight),
      });
      part.textContent = line;
      label.append(part);
    });
    box.replaceWith(label);
  });
  out.append(content);
  return {
    width,
    height,
    file: new Blob([new XMLSerializer().serializeToString(out)], { type: "image/svg+xml" }),
  };
}
async function png({ width, height, file }) {
  const scale = Math.min(2, 8192 / width, 8192 / height, Math.sqrt(24e6 / (width * height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const image = new Image(),
    url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    URL.revokeObjectURL(url);
  }
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(Error("png"))), "image/png"));
}
plugin({
  name: "Markmap",
  empty: (t) => t("此项目暂无思维导图", "No maps in this project"),
  create: (t) => t("新建导图", "New map"),
  list: (t) => t("切换导图", "Switch map"),
  edit: (t) => t("大纲", "Outline"),
  formats: () => [
    ["png", "PNG"],
    ["svg", "SVG"],
    ["md", "Markdown"],
  ],
  init({ id, state, t, button, label, height }) {
    const svg = svgNode("svg", { id: "map" }),
      viewer = id("viewer");
    const group = document.createElement("div");
    group.id = "zoom";
    viewer.append(svg, group);
    const chat = state.surface === "chat";
    group.hidden = chat;
    const dark = () => state.theme === "dark";
    const palette = () =>
      dark()
        ? ["#8bb5ff", "#bd9cfe", "#52d5b7", "#ffa765", "#f692ab", "#79cfea"]
        : ["#3578d4", "#835fc7", "#159879", "#de843a", "#d45075", "#238da4"];
    const mm = new Markmap(svg, {
      duration: 0,
      fitRatio: 0.89,
      maxWidth: 250,
      maxInitialScale: 1.65,
      spacingHorizontal: 68,
      spacingVertical: 12,
      scrollForPan: false,
      color: (n) =>
        n.payload?.branch == null ? (dark() ? "#cbd5e1" : "#465970") : palette()[n.payload.branch % 6],
      lineWidth: (n) => (n.state.depth < 3 ? 2.6 : 1.7),
    });
    const minus = button("−", () => mm.rescale(0.8)),
      fit = button("100%", () => mm.fit()),
      plus = button("+", () => mm.rescale(1.25));
    group.append(minus, fit, plus);
    mm.zoom.on("zoom.label", (e) => {
      fit.textContent = Math.round(e.transform.k * 100) + "%";
    });
    const resize = () => {
      if (!mm.state.data || !viewer.clientWidth) return;
      if (chat) {
        const { x1, x2, y1, y2 } = mm.state.rect;
        height(
          Math.ceil(Math.min(445, Math.max(180, (viewer.clientWidth * (y2 - y1)) / Math.max(1, x2 - x1)))),
        );
      }
      return mm.fit();
    };
    new ResizeObserver(resize).observe(viewer);
    let revision = 0,
      ready;
    return {
      render(text, title) {
        const ticket = ++revision;
        label(minus, t("缩小", "Zoom out"));
        label(plus, t("放大", "Zoom in"));
        label(fit, t("显示全部", "Fit map"));
        ready = mm.setData(outline(text, title)).then(() => {
          if (ticket === revision) return resize();
        });
      },
      async export(format) {
        await ready;
        const image = snapshot(mm, svg, dark());
        return format === "svg" ? image.file : png(image);
      },
    };
  },
});
