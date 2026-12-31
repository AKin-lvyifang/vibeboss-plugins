import { zipSync, strToU8 } from "fflate";
const ns = "http://www.w3.org/2000/svg";
function standalone(deck, title, t) {
  const escaped = title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const html =
    '<!doctype html><html lang="' +
    t("zh-CN", "en") +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;;style-src &apos;unsafe-inline&apos;;script-src &apos;unsafe-inline&apos;;img-src data:"><title>' +
    escaped +
    "</title><style>" +
    deck.css +
    `
  html,body{background:#15161a;padding:0;margin:0;height:100%;overflow:hidden}
  main{position:absolute;top:50%;left:50%;transform-origin:top left}
  .marpit[hidden]{display:none}nav{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);background:#15161ad9;color:white;padding:5px 8px;display:flex;align-items:center;gap:14px;border-radius:10px;font:14px system-ui;opacity:.6}
  nav:hover{opacity:1}nav button{border:0;border-radius:5px;color:white;background:none;padding:6px 10px;cursor:pointer;font:inherit}nav button:hover{background:#ffffff25}nav button:disabled{opacity:.4}
  </style><main>` +
    deck.pages
      .map((page, i) => '<div class="marpit" ' + (i ? "hidden" : "") + ">" + page + "</div>")
      .join("") +
    '</main><nav><button id="back" aria-label="' +
    t("上一页", "Previous") +
    '">←</button><span></span><button id="next" aria-label="' +
    t("下一页", "Next") +
    '">→</button><button id="expand">' +
    t("全屏", "Fullscreen") +
    "</button></nav>" +
    `<script>
  const main=document.querySelector('main'),pages=[...main.children],label=document.querySelector('nav span'),prev=document.querySelector('#back'),forward=document.querySelector('#next');
  let at=0;
  function resize(){main.style.transform='scale('+Math.min(innerWidth/1280,innerHeight/720)+') translate(-50%,-50%)'}
  function go(n){at=Math.min(pages.length-1,Math.max(0,n));pages.forEach((p,i)=>p.hidden=i!==at);label.textContent=(at+1)+' / '+pages.length;prev.disabled=!at;forward.disabled=at===pages.length-1}
  prev.onclick=()=>go(at-1);main.onclick=forward.onclick=()=>go(at+1);
  const expand=document.querySelector('#expand');
  expand.hidden=!document.fullscreenEnabled;
  expand.onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  addEventListener('resize',resize);addEventListener('keydown',e=>{if(['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();go(at+1)}else if(['ArrowLeft','PageUp'].includes(e.key))go(at-1)});
  new ResizeObserver(resize).observe(document.body);resize();go(0);
  </script></html>`;
  return new Blob([html], { type: "text/html" });
}
async function raster(deck) {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  const context = canvas.getContext("2d", { alpha: false });
  const images = [];
  let size = 0;
  for (const page of deck.pages) {
    const wrapper = document.createElement("div");
    wrapper.className = "marpit";
    wrapper.innerHTML = page;
    const style = document.createElement("style");
    style.textContent = deck.css;
    wrapper.prepend(style);
    const svg =
      '<svg xmlns="' +
      ns +
      '" width="1600" height="900" viewBox="0 0 1280 720"><foreignObject width="1280" height="720">' +
      new XMLSerializer().serializeToString(wrapper) +
      "</foreignObject></svg>";
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await image.decode();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 1600, 900);
    context.drawImage(image, 0, 0);
    const encoded = canvas.toDataURL("image/jpeg", 0.95);
    if (!encoded.startsWith("data:image/jpeg;")) throw Error("jpeg");
    const binary = atob(encoded.split(",")[1]);
    if ((size += binary.length) > 25 * 1024 * 1024) throw Error("size");
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    images.push(bytes);
  }
  return images;
}
function pdf(images) {
  const chunks = [],
    offsets = [0];
  let offset = 0;
  function push(part) {
    const bytes = typeof part === "string" ? strToU8(part) : part;
    chunks.push(bytes);
    offset += bytes.length;
  }
  function obj(body, stream) {
    offsets.push(offset);
    push(offsets.length - 1 + " 0 obj\n<<" + body);
    if (stream) {
      push(" /Length " + stream.length + ">>\nstream\n");
      push(stream);
      push("\nendstream");
    } else push(">>");
    push("\nendobj\n");
  }
  push("%PDF-1.4\n%âãÏÓ\n");
  obj("/Type/Catalog /Pages 2 0 R");
  obj(
    "/Type/Pages /Count " +
      images.length +
      " /Kids [" +
      images.map((_, i) => 3 + i * 3 + " 0 R").join(" ") +
      "]",
  );
  images.forEach((bytes, i) => {
    const n = 3 + i * 3;
    obj(
      "/Type/Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /XObject << /PageImage " +
        (n + 1) +
        " 0 R >> >> /Contents " +
        (n + 2) +
        " 0 R",
    );
    obj(
      "/Type/XObject /Subtype/Image /Width 1600 /Height 900 /ColorSpace/DeviceRGB /BitsPerComponent 8 /Filter/DCTDecode",
      bytes,
    );
    obj("", strToU8("q\n960 0 0 540 0 0 cm\n/PageImage Do\nQ"));
  });
  const start = offset;
  push("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  for (const n of offsets.slice(1)) push(String(n).padStart(10, "0") + " 00000 n \n");
  push("trailer\n<</Size " + offsets.length + " /Root 1 0 R>>\nstartxref\n" + start + "\n%%EOF\n");
  return new Blob(chunks, { type: "application/pdf" });
}
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const drawing = "http://schemas.openxmlformats.org/drawingml/2006/main";
const presentation = "http://schemas.openxmlformats.org/presentationml/2006/main";
const relNS = "http://schemas.openxmlformats.org/package/2006/relationships";
const contentNS = "http://schemas.openxmlformats.org/package/2006/content-types";
const xml = 'xmlns:p="' + presentation + '" xmlns:a="' + drawing + '" xmlns:r="' + office + '"';
const size = 'cx="12192000" cy="6858000"';
const mime = "application/vnd.openxmlformats-officedocument.presentationml.";
function pptx(images) {
  const files = {};
  const add = (name, body) =>
    (files[name] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body));
  const rel = (file, targets) =>
    add(
      file,
      '<Relationships xmlns="' +
        relNS +
        '">' +
        targets
          .map(
            ([type, target], i) =>
              '<Relationship Id="rId' +
              (i + 1) +
              '" Type="' +
              office +
              "/" +
              type +
              '" Target="' +
              target +
              '"/>',
          )
          .join("") +
        "</Relationships>",
    );
  const page = (n) => "slides/slide" + n + ".xml";
  const parts = [
    ["presentation.xml", "presentation.main"],
    ["slideMasters/slideMaster1.xml", "slideMaster"],
    ["slideLayouts/slideLayout1.xml", "slideLayout"],
    ...images.map((_, i) => [page(i + 1), "slide"]),
  ];
  add(
    "[Content_Types].xml",
    '<Types xmlns="' +
      contentNS +
      '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      parts
        .map(
          ([path, type]) => '<Override PartName="/ppt/' + path + '" ContentType="' + mime + type + '+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  rel("_rels/.rels", [["officeDocument", "ppt/presentation.xml"]]);
  rel("ppt/_rels/presentation.xml.rels", [
    ["slideMaster", parts[1][0]],
    ...images.map((_, i) => ["slide", page(i + 1)]),
  ]);
  add(
    "ppt/presentation.xml",
    "<p:presentation " +
      xml +
      '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' +
      images.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>').join("") +
      "</p:sldIdLst><p:sldSz " +
      size +
      ' type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
  );
  const tree = (content) =>
    '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>' +
    content +
    "</p:spTree></p:cSld>";
  const colors = {
    dk1: "181818",
    lt1: "FFFFFF",
    dk2: "202936",
    lt2: "EFF3FA",
    accent1: "2358BC",
    accent2: "1F8957",
    accent3: "D77643",
    accent4: "875BC2",
    accent5: "32858B",
    accent6: "C25786",
    hlink: "2255CC",
    folHlink: "8855AA",
  };
  const fills = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3);
  const scheme = Object.entries(colors)
    .map(([tag, value]) => "<a:" + tag + '><a:srgbClr val="' + value + '"/></a:' + tag + ">")
    .join("");
  const fonts = ["majorFont", "minorFont"]
    .map(
      (n) => "<a:" + n + '><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:' + n + ">",
    )
    .join("");
  add(
    "ppt/theme/theme1.xml",
    '<a:theme xmlns:a="' +
      drawing +
      '" name="Slides"><a:themeElements><a:clrScheme name="Slides">' +
      scheme +
      '</a:clrScheme><a:fontScheme name="System">' +
      fonts +
      '</a:fontScheme><a:fmtScheme name="Slides"><a:fillStyleLst>' +
      fills +
      "</a:fillStyleLst><a:lnStyleLst>" +
      '<a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3) +
      "</a:lnStyleLst><a:effectStyleLst>" +
      "<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3) +
      "</a:effectStyleLst><a:bgFillStyleLst>" +
      fills +
      "</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>",
  );
  add(
    "ppt/" + parts[1][0],
    "<p:sldMaster " +
      xml +
      ">" +
      tree("") +
      '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>',
  );
  rel("ppt/slideMasters/_rels/slideMaster1.xml.rels", [
    ["slideLayout", "../" + parts[2][0]],
    ["theme", "../theme/theme1.xml"],
  ]);
  add(
    "ppt/" + parts[2][0],
    "<p:sldLayout " + xml + ' type="blank" preserve="1">' + tree("") + "</p:sldLayout>",
  );
  rel("ppt/slideLayouts/_rels/slideLayout1.xml.rels", [["slideMaster", "../" + parts[1][0]]]);
  images.forEach((image, i) => {
    const n = i + 1,
      pic = "media/slide" + n + ".jpg";
    files["ppt/" + pic] = image;
    rel("ppt/slides/_rels/slide" + n + ".xml.rels", [
      ["slideLayout", "../" + parts[2][0]],
      ["image", "../" + pic],
    ]);
    const body =
      '<p:pic><p:nvPicPr><p:cNvPr id="2" name="Slide ' +
      n +
      '"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ' +
      size +
      '/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
    add("ppt/" + page(n), "<p:sld " + xml + ">" + tree(body) + "</p:sld>");
  });
  return new Blob([zipSync(files, { level: 0 })], { type: mime + "presentation" });
}
export async function downloadDeck(ext, deck, title, t) {
  if (ext === "html") return standalone(deck, title, t);
  const images = await raster(deck);
  return ext === "pdf" ? pdf(images) : pptx(images);
}
