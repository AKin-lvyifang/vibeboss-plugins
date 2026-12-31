import { saveOnRefresh } from "../save-refresh.js";
export function plugin(config) {
  const id = (name) => document.getElementById(name);
  const source = id("source"),
    dialog = id("popup"),
    items = id("items");
  const state = { locale: "zh", theme: "light", surface: "side" };
  const t = (zh, en) => (state.locale.startsWith("zh") ? zh : en);
  const pending = new Map();
  const saves = saveOnRefresh();
  const post = (data) => parent.postMessage({ jsonrpc: "2.0", ...data }, "*");
  let seq = 0;
  function request(method, params) {
    return new Promise((resolve, reject) => {
      const key = ++seq;
      const cancel = saves.timeout(() => {
        pending.delete(key);
        reject(Error("timeout"));
      }, 60000);
      pending.set(key, { resolve, reject, cancel });
      post({ id: key, method, params });
    });
  }
  const call = async (name, input = {}) =>
    (await request("tools/call", { name, arguments: input })).structuredContent;
  let doc,
    project,
    documents = [],
    projects = [],
    viewer,
    busy = false,
    opening,
    message,
    dirty = false,
    issue,
    timer,
    saving,
    editing = false;
  const active = () => documents.filter((d) => d.projectId === project);
  const label = (node, name) => {
    node.title = name;
    node.setAttribute("aria-label", name);
  };
  const button = (name, handler) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = handler;
    return b;
  };
  const change = (text) => {
    if (busy || opening) return;
    source.value = text;
    source.dispatchEvent(new Event("input"));
  };
  const api = {
    t,
    id,
    state,
    source,
    button,
    label,
    change,
    height: (height) => post({ method: "ui/notifications/size-changed", params: { height } }),
    alert: (message) => notify(message),
  };
  function notify(text) {
    if (opening || issue) return;
    clearTimeout(notify.timeout);
    message = text;
    status();
    notify.timeout = setTimeout(() => {
      message = null;
      status();
    }, 5000);
  }
  function status() {
    const failure = opening?.retry;
    id("saved").textContent = opening
      ? ""
      : issue
        ? t("未保存", "Unsaved")
        : saving || dirty
          ? t("正在保存", "Saving")
          : doc
            ? t("已保存", "Saved")
            : "";
    id("saved").classList.toggle("error", !opening && Boolean(issue));
    id("warning").hidden = !opening && !issue && !message;
    id("retry").hidden = opening ? !failure : issue !== "save";
    id("back").hidden = !failure;
    id("back").textContent = doc ? t("返回原文稿", "Return to previous document") : t("返回", "Back");
    id("copy").hidden = id("reload").hidden = !!opening || issue !== "conflict";
    id("warning").querySelector("span").textContent =
      opening?.message ??
      (issue === "conflict"
        ? t("已在别处修改。可另存草稿或重新读取。", "Changed elsewhere. Save a copy or reload.")
        : issue === "limit"
          ? t("超过 200 KiB，请先导出原文，再拆分内容。", "Over 200 KiB. Export Markdown before splitting.")
          : issue
            ? t("未能保存，请重试或导出原文。", "Save failed. Retry or export Markdown.")
            : message || "");
  }
  function controls() {
    const chat = state.surface === "chat";
    const locked = busy || !!opening;
    id("bar").hidden = chat;
    id("body").hidden = !doc;
    id("empty").hidden = !!doc || chat;
    source.hidden = !editing || chat;
    source.readOnly = locked;
    id("options").inert = locked;
    id("edit").setAttribute("aria-pressed", editing);
    id("choose").querySelector("span").textContent = doc?.title ?? t("切换项目", "Projects");
    id("empty").querySelector("strong").textContent = project
      ? config.empty(t)
      : t("请先创建项目", "Create a project first");
    for (const key of ["new", "create"]) id(key).disabled = locked || !project;
    id("choose").disabled = locked;
    id("edit").disabled = id("export").disabled = locked || !doc;
    id("new").title = id("create").textContent = config.create(t);
    label(id("new"), config.create(t));
    label(id("choose"), config.list(t));
    label(source, config.edit(t));
    label(id("close"), t("关闭", "Close"));
    for (const [key, name] of [
      ["edit", config.edit(t)],
      ["export", t("导出", "Export")],
    ]) {
      label(id(key), name);
      id(key).querySelector("span").textContent = name;
    }
    id("retry").textContent = t("重试", "Retry");
    id("copy").textContent = t("另存副本", "Save copy");
    id("reload").textContent = t("重新读取", "Reload");
    id("options").hidden = !doc || chat;
    status();
  }
  function draw(reset = false) {
    if (!doc) return;
    try {
      viewer.render(source.value, doc.title, reset);
    } catch {
      notify(t("无法预览，请检查 Markdown。", "Check the Markdown to preview."));
    }
  }
  function show(item, content = "") {
    clearTimeout(timer);
    message = opening = null;
    saves.forget();
    doc = item;
    source.dataset.documentId = item?.id ?? "";
    source.dataset.projectId = project ?? "";
    source.value = content;
    source.setSelectionRange(0, 0);
    source.scrollTop = 0;
    dirty = false;
    issue = null;
    controls();
    draw(true);
  }
  function index(data) {
    documents = data.documents;
    projects = data.projects;
    if (doc) return;
    project =
      data.projectId ??
      projects.find((p) => p.id === project)?.id ??
      documents[0]?.projectId ??
      projects[0]?.id;
  }
  async function open(target, force = false) {
    if (busy || opening) return;
    busy = true;
    controls();
    try {
      if (!force && !(await flush())) return;
      if (!target) return show(null);
      const request = { id: target.id, projectId: target.projectId ?? project };
      const data = await saves.read(
        () => call("read", request),
        () => {
          opening = {
            message: t(
              "正在重新连接，随后打开「" + target.title + "」。",
              "Reconnecting to open “" + target.title + "”…",
            ),
          };
          controls();
        },
      );
      if (data.doc?.id !== request.id || data.projectId !== request.projectId || (!force && dirty))
        throw Error("mismatch");
      project = data.projectId;
      show(data.doc, data.source);
    } catch {
      opening = {
        message: t("未能打开「" + target.title + "」。", "Could not open “" + target.title + "”."),
        retry: () => open(target, force),
      };
    } finally {
      busy = false;
      controls();
    }
  }
  async function receive(data) {
    if (!data) return;
    saves.refreshed(state.surface, Array.isArray(data.documents));
    if (state.surface === "chat") {
      show(data.doc, data.source);
      return;
    }
    if (data.doc) {
      if (busy || opening) return;
      index(await saves.read(() => call("list")));
      return open({ ...data.doc, projectId: data.projectId });
    }
    index(data);
    if (!busy && !opening && !saving && !dirty) {
      if (!doc) return open(active()[0]);
      const next = active().find((d) => d.id === doc.id);
      if (next && next.revision > doc.revision) return open(next);
    }
    controls();
  }
  async function flush() {
    clearTimeout(timer);
    if (saving) {
      await saving;
      return dirty && !issue ? flush() : !dirty;
    }
    if (!dirty) return true;
    if (issue || opening) return false;
    const target = { id: doc.id, projectId: project, expectedRevision: doc.revision };
    saving = saves
      .save(async () => {
        if (
          opening ||
          source.dataset.documentId !== target.id ||
          source.dataset.projectId !== target.projectId ||
          doc?.id !== target.id ||
          project !== target.projectId
        )
          throw Error("conflict");
        const text = source.value;
        if (new TextEncoder().encode(JSON.stringify(text)).length > 200 * 1024) throw Error("resource_limit");
        await saves.update({
          target,
          read: (key) => call("read", key),
          write: () => call("update", { ...target, source: text }),
          matches: (data) => data.source === text,
          accept(data) {
            if (data.doc?.id !== target.id || data.projectId !== target.projectId) throw Error("conflict");
            doc = data.doc;
            dirty = source.value !== text;
          },
        });
      })
      .catch((e) => {
        issue =
          e.message === "conflict" || e.message === "changed"
            ? "conflict"
            : e.message === "resource_limit"
              ? "limit"
              : "save";
      })
      .finally(() => {
        saving = null;
        status();
      });
    status();
    await saving;
    return dirty && !issue ? flush() : !dirty;
  }
  source.oninput = () => {
    if (!doc || busy || opening) return;
    dirty = true;
    if (issue === "limit") issue = null;
    clearTimeout(timer);
    if (!issue) timer = setTimeout(flush, 350);
    status();
    draw();
  };
  source.onblur = () => void flush();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void flush();
  });
  id("back").onclick = () => {
    if (!opening?.retry || busy) return;
    opening = null;
    controls();
  };
  id("retry").onclick = () => {
    if (busy) return;
    if (opening) {
      const retry = opening.retry;
      opening = null;
      return retry?.();
    }
    issue = null;
    flush();
  };
  id("reload").onclick = () => open(doc, true);
  id("edit").onclick = () => {
    editing = !editing;
    controls();
    if (editing) source.focus();
  };
  const popup = (name) => {
    items.replaceChildren();
    dialog.querySelector("strong").textContent = name;
    if (!dialog.open) dialog.showModal();
  };
  id("close").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left) dialog.close();
  };
  async function create(title, text, edit) {
    if (busy || opening) return;
    busy = true;
    controls();
    try {
      const data = await saves.create(() => call("create", { title, source: text, projectId: project }));
      editing = edit;
      show(data.doc, text);
      if (edit) source.focus();
    } catch (error) {
      if (error.message === "resource_limit")
        return notify(t("创建失败，请检查容量后重试。", "Could not create. Check storage and retry."));
      opening = {
        message: t(
          "未能确认「" + title + "」是否创建成功，请先检查列表。",
          "Creation of “" + title + "” was not confirmed. Check the list first.",
        ),
        retry: () => create(title, text, edit),
      };
    } finally {
      busy = false;
      controls();
    }
  }
  id("copy").onclick = () => create(doc.title.slice(0, 92) + t(" 副本", " copy"), source.value, true);
  id("new").onclick = id("create").onclick = async () => {
    if (!(await flush())) return;
    popup(config.create(t));
    const fields = document.createElement("div"),
      input = document.createElement("input");
    fields.className = "new-document";
    input.maxLength = 100;
    input.required = true;
    input.placeholder = t("名称", "Title");
    label(input, input.placeholder);
    // The plugin sandbox blocks form submissions, including the submit event.
    const submit = () => {
      if (!dialog.open || busy) return;
      const title = input.value.trim();
      if (!title) {
        input.value = "";
        input.reportValidity();
        return;
      }
      dialog.close();
      create(title, "# " + title + "\n\n", true);
    };
    input.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      if (!event.repeat) submit();
    };
    const createButton = button(t("创建", "Create"), submit);
    createButton.type = "button";
    fields.append(input, createButton);
    items.append(fields);
    input.focus();
  };
  id("choose").onclick = async () => {
    if (!(await flush())) return;
    try {
      index(await saves.read(() => call("list")));
    } catch {
      notify(t("列表加载失败", "Could not load documents"));
      return;
    }
    popup(config.list(t));
    let selected = project;
    const list = () => {
      items.replaceChildren();
      if (state.surface === "side") {
        const select = document.createElement("select");
        label(select, t("项目", "Project"));
        for (const p of projects) select.add(new Option(p.title, p.id, false, p.id === selected));
        select.onchange = () => {
          selected = select.value;
          list();
        };
        items.append(select);
      }
      for (const entry of documents.filter((d) => d.projectId === selected)) {
        const b = button(entry.title, () => {
          dialog.close();
          open(entry);
        });
        b.setAttribute("aria-current", entry.id === doc?.id);
        items.append(b);
      }
      items.append(
        button("+ " + config.create(t), () => {
          dialog.close();
          if (project !== selected) {
            project = selected;
            show(null);
          }
          id("new").click();
        }),
      );
    };
    list();
  };
  async function download(ext) {
    dialog.close();
    try {
      const blob =
        ext === "md" ? new Blob([source.value], { type: "text/markdown" }) : await viewer.export(ext);
      if (blob.size > 25 * 1024 * 1024) throw Error("size");
      const name = doc.title.replace(/[\\/:*?"<>|]/g, "-") + "." + ext;
      const resource = { name, uri: "file:///" + encodeURIComponent(name), mimeType: blob.type };
      if (blob.type.startsWith("text/") || ext === "svg") resource.text = await blob.text();
      else
        resource.blob = await new Promise((ok, fail) => {
          const reader = new FileReader();
          reader.onerror = fail;
          reader.onload = () => ok(reader.result.split(",")[1]);
          reader.readAsDataURL(blob);
        });
      await request("ui/download-file", { contents: [{ type: "resource", resource }] });
    } catch (e) {
      notify(
        e.message === "size"
          ? t("文件超过 25 MB，请拆分后导出。", "File exceeds 25 MB. Split the document.")
          : t("未能导出，原文已保留。", "Export not completed. Source retained."),
      );
    }
  }
  id("export").onclick = () => {
    popup(t("导出", "Export"));
    for (const [ext, name] of config.formats(t)) items.append(button(name, () => download(ext)));
  };
  function setup(data) {
    Object.assign(state, data);
    document.documentElement.lang = t("zh-CN", "en");
    document.documentElement.dataset.theme = state.theme;
    for (const [k, v] of Object.entries(state.styles?.variables ?? {}))
      if (k.startsWith("--")) document.documentElement.style.setProperty(k, v);
    if (!viewer) viewer = config.init(api);
    else {
      controls();
      draw();
    }
  }
  async function resume() {
    if (dirty && issue === "save") {
      issue = null;
      await flush();
    }
  }
  addEventListener("message", (e) => {
    if (e.source !== parent || e.data?.jsonrpc !== "2.0") return;
    const { id: key, method, params, result, error } = e.data;
    if (saves.connection(method)) {
      if (method === "ui/notifications/vibeboss-reconnected") void resume();
      return;
    }
    if (method === "ui/resource-teardown") return post({ id: key, result: {} });
    if (method === "ui/notifications/host-context-changed") return setup(params);
    if (method === "ui/notifications/tool-result")
      return receive(params.structuredContent).catch(() =>
        notify(t("加载失败，请重新打开。", "Could not load. Reopen to retry.")),
      );
    if (!pending.has(key)) return;
    const { resolve, reject, cancel } = pending.get(key);
    cancel();
    pending.delete(key);
    if (error || result?.isError) reject(Error(error?.message ?? "refused"));
    else resolve(result);
  });
  request("ui/initialize", {
    appInfo: { name: config.name, version: process.env.PLUGIN_VERSION },
    appCapabilities: {},
    protocolVersion: "2026-01-26",
  })
    .then((r) => {
      setup(r.hostContext);
      post({ method: "ui/notifications/initialized", params: {} });
    })
    .catch(() => notify(t("加载失败，请重新打开。", "Could not load. Reopen to retry.")));
}
