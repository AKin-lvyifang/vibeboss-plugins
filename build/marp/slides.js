import { Marp } from "@marp-team/marp-core";
const marp = new Marp({ html: false, script: false, emoji: false, math: false });
marp.markdown.disable(["linkify", "autolink"], true);
const themes = ["default", "gaia", "uncover"];
const header = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m;
const themeLine = /^theme:[ \t]*["']?([\w-]+)["']?[ \t]*$/m;
function split(raw) {
  const match = raw.startsWith("---") && header.exec(raw);
  if (!match || match.index !== 0) return { body: raw, front: "" };
  return { body: raw.slice(match[0].length), front: match[1] };
}
export function restyle(raw, theme) {
  const { front, body } = split(raw);
  const next = themeLine.test(front)
    ? front.replace(themeLine, "theme: " + theme)
    : (front || "marp: true\n") + "theme: " + theme + "\n";
  return "---\n" + next + "---\n\n" + body.trimStart();
}
const cache = new Map();
const paperCSS = (theme) => {
  if (!cache.has(theme)) {
    // Only compile trusted built-in styles. The user's Markdown never supplies CSS.
    const { css } = marp.render("---\ntheme: " + theme + "\n---\n# Title");
    const rules = css
      .replace(/@(?:charset|import)\s+[^;]+;/gi, "")
      .replaceAll("div.marpit > svg > foreignObject > section", ".marpit > section");
    cache.set(
      theme,
      rules +
        `
     .marpit{position:relative;display:block;width:1280px;height:720px;font-family:system-ui,sans-serif;color-scheme:light}
     .marpit>section{display:flex;flex-direction:column;justify-content:center;height:720px;width:1280px;box-sizing:border-box;padding:76px 86px;font-family:system-ui,sans-serif;line-height:1.45}
     .marpit>section>h1{line-height:1.25;font-weight:700}
     .marpit>section>h2{font-weight:650}
     .marpit>section>p,.marpit>section>ul,.marpit>section>ol{line-height:1.6}
     .marpit>section>ul li+li,.marpit>section>ol li+li{margin-top:.4em}
     .marpit>section[data-theme="gaia"]{background-color:#fff8e5;color:#374454}
     .marpit>section[data-theme="gaia"] h1,.marpit>section[data-theme="gaia"] h2{color:#146964}
     .marpit>section[data-theme="uncover"]{align-items:center;text-align:center}
     .marpit>section[data-theme="uncover"] ul,.marpit>section[data-theme="uncover"] ol{text-align:left}
     .marpit>section.invert{background:#14263d;color:#f8fafc}
     .marpit>section.invert h1,.marpit>section.invert h2,.marpit>section.invert strong{color:#8de2c9}
     .marpit>section.lead{text-align:center;align-items:center}
     .marpit>section.lead h1{font-size:78px;letter-spacing:-.025em}
     .marpit>section.lead p{font-size:33px}
     .marpit>section table{align-self:stretch}
     .marpit>section::after{display:none}
   `,
    );
  }
  return cache.get(theme);
};
const allowed = new Set(
  "h1 h2 h3 h4 h5 h6 p blockquote pre code ul ol li strong em b i s del br hr table thead tbody tr th td sup sub".split(
    " ",
  ),
);
function copyText(node, parent) {
  if (node.nodeType === Node.TEXT_NODE) {
    parent.append(node.data);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const tag = node.localName;
  if (tag === "img") {
    parent.append(node.getAttribute("alt") || "");
    return;
  }
  if (["style", "script", "iframe", "svg", "template", "object"].includes(tag)) return;
  const dest = allowed.has(tag) ? document.createElement(tag) : parent;
  if (dest !== parent) parent.append(dest);
  for (const child of node.childNodes) copyText(child, dest);
}
export function compile(raw) {
  const { body, front } = split(raw);
  const requested = themeLine.exec(front)?.[1];
  const theme = themes.includes(requested) ? requested : "default";
  // Keep only the two supported appearance classes in slide comments. HTML stays literal.
  const safe = body
    .replace(/<!--[\s\S]*?-->/g, (s) => {
      const classes = /^<!--\s*_?class:\s*((?:lead|invert|\s)+)\s*-->$/.exec(s)?.[1];
      return classes ? "<!-- _class: " + classes.trim() + " -->" : "";
    })
    .replace(/<(?!\!-- _class: )/g, "&lt;");
  const template = document.createElement("template");
  template.innerHTML = marp.render("---\ntheme: " + theme + "\n---\n\n" + safe).html;
  const pages = [...template.content.querySelectorAll("section")].map((input) => {
    const section = document.createElement("section");
    section.dataset.theme = theme;
    section.className = ["lead", "invert"].filter((c) => input.classList.contains(c)).join(" ");
    for (const child of input.childNodes) copyText(child, section);
    return section.outerHTML;
  });
  return { theme, pages, css: paperCSS(theme) };
}
