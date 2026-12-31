import { plugin } from "../markdown/shell.js";
import { compile, restyle } from "./slides.js";
import { downloadDeck } from "./files.js";
plugin({
  name: "Marp",
  empty: (t) => t("此项目暂无幻灯片", "No presentations in this project"),
  create: (t) => t("新建幻灯片", "New presentation"),
  list: (t) => t("切换幻灯片", "Switch presentation"),
  edit: (t) => t("原文", "Source"),
  formats: (t) => [
    ["md", "Markdown"],
    ["html", t("HTML（离线放映）", "HTML (offline presentation)")],
    ["pdf", t("PDF（图片版，文字不可编辑）", "PDF (images, text is not editable)")],
    ["pptx", t("PPTX（图片版，文字不可编辑）", "PPTX (images, text is not editable)")],
  ],
  init({ t, id, state, button, label, height, source, change }) {
    const viewer = id("viewer"),
      chat = state.surface === "chat";
    viewer.innerHTML =
      '<style id="theme"></style><div id="stage"><div class="paper"></div></div><div id="strip"></div><div id="nav"><button id="prev"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button><span></span><button id="next"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button><button id="play"><svg viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M10 9l5 3-5 3z"/></svg></button></div>';
    viewer.classList.toggle("card", chat);
    viewer.tabIndex = -1;
    const paper = document.querySelector("#stage .paper"),
      strip = id("strip"),
      stage = id("stage");
    const select = button("", () => {
      const popup = id("popup"),
        items = id("items");
      popup.querySelector("strong").textContent = t("主题", "Theme");
      items.replaceChildren();
      for (const [key, name] of Object.entries(themeNames())) {
        const b = button(name, () => {
          popup.close();
          if (deck.theme !== key) change(restyle(source.value, key));
        });
        b.setAttribute("aria-current", key === deck.theme);
        items.append(b);
      }
      popup.showModal();
    });
    const themeNames = () => ({ default: t("默认", "Default"), gaia: "Gaia", uncover: "Uncover" });
    id("options").append(select);
    let deck,
      at = 0,
      title,
      show = false,
      last;
    function fit() {
      const pad = parseFloat(getComputedStyle(stage).paddingLeft) * 2;
      const w = Math.max(0, Math.min(stage.clientWidth - pad, ((stage.clientHeight - pad) * 16) / 9));
      paper.style.width = w + "px";
      if (paper.firstElementChild) paper.firstElementChild.style.transform = "scale(" + w / 1280 + ")";
      for (const miniature of strip.querySelectorAll(".paper"))
        miniature.firstElementChild.style.transform = "scale(" + miniature.clientWidth / 1280 + ")";
      if (chat) height(Math.round((viewer.clientWidth * 9) / 16 + 44));
    }
    new ResizeObserver(fit).observe(stage);
    const html = (i) => '<div class="marpit">' + deck.pages[i] + "</div>";
    function go(index) {
      at = Math.max(0, Math.min(index, deck.pages.length - 1));
      paper.innerHTML = html(at);
      fit();
      id("nav").querySelector("span").textContent = at + 1 + " / " + deck.pages.length;
      id("prev").disabled = at === 0;
      id("next").disabled = at === deck.pages.length - 1;
      [...strip.children].forEach((b, i) => b.setAttribute("aria-current", i === at));
      strip.children[at]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    const present = (on) => {
      show = on;
      viewer.classList.toggle("show", on);
      label(id("play"), show ? t("退出放映", "Exit presentation") : t("放映", "Present"));
      if (on) {
        viewer.focus();
        if (document.fullscreenEnabled) viewer.requestFullscreen().catch(() => {});
      } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      fit();
    };
    document.addEventListener("fullscreenchange", () => {
      if (!document.fullscreenElement && show) present(false);
    });
    id("prev").onclick = () => go(at - 1);
    id("next").onclick = () => go(at + 1);
    id("play").onclick = () => present(!show);
    stage.onclick = () => {
      if (show) at + 1 < deck.pages.length ? go(at + 1) : present(false);
    };
    window.addEventListener("keydown", (e) => {
      if (!deck || document.querySelector("dialog[open]") || e.target.matches("textarea,select,input"))
        return;
      if (e.key === "Escape" && show) present(false);
      else if (["ArrowRight", "PageDown"].includes(e.key) || (show && e.code === "Space")) {
        e.preventDefault();
        go(at + 1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(at - 1);
      }
    });

    return {
      render(raw, name, reset) {
        if (!reset && last === raw && title === name && select.lang === state.locale) return;
        const next = compile(raw);
        if (!next.pages.length) throw Error("empty");
        deck = next;
        last = raw;
        title = name;
        select.lang = state.locale;
        label(select, t("主题", "Theme"));
        label(id("prev"), t("上一页", "Previous slide"));
        label(id("next"), t("下一页", "Next slide"));
        label(id("play"), t("放映", "Present"));
        select.textContent = themeNames()[deck.theme];
        select.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>');
        id("theme").textContent = deck.css;
        strip.replaceChildren();
        if (!chat)
          deck.pages.forEach((_, i) => {
            const b = button("", () => go(i));
            label(b, t("第 " + (i + 1) + " 页", "Slide " + (i + 1)));
            b.innerHTML = '<span class="paper">' + html(i) + "</span>";
            strip.append(b);
          });
        go(reset ? 0 : at);
      },
      export(ext) {
        return downloadDeck(ext, deck, title, t);
      },
    };
  },
});
