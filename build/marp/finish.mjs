import fs from "node:fs";
const path = "../../plugins/marp/panel.html";
let html = fs.readFileSync(path, "utf8");
const start = html.indexOf("<script>"),
  end = html.lastIndexOf("</script>");
const code = html
  .slice(start, end)
  .replaceAll('Function("return this")()', "globalThis")
  .replace(/@import "https:\/\/fonts\.bunny\.net[^"]*";/g, "")
  .replace(/https?:\/\/(?!www\.w3\.org\/|schemas\.openxmlformats\.org\/)[a-zA-Z0-9._-]+[^\s"'`<>$]*/g, "")
  .replaceAll("http://${match.url}", "${match.url}")
  .replaceAll("http://${urlText}", "${urlText}");
html = html.slice(0, start) + code + html.slice(end);
fs.writeFileSync(path, html);
