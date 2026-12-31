import { diffScene, revisions, saveScene } from "./transport.js";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Excalidraw,
  MainMenu,
  WelcomeScreen,
  restoreElements,
  exportToBlob,
  exportToSvg,
  getCommonBounds,
  serializeAsJSON,
} from "@excalidraw/excalidraw";

const icons = {
  down: "m6 9 6 6 6-6",
  add: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  fit: "M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5M8 9h8v6H8z",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  upload: "M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5",
  edit: "m15 5 4 4M4 20l4-1L21 6l-4-4L4 15z",
  delete: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  board: "M4 4h16v14H4zM8 21h8M12 18v3M7 13l3-3 3 2 4-5",
  done: "M4 12l5 5L20 6",
  saving: "M12 6v6l4 2M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0",
  alert: "M12 4v10m0 5v1",
  zoomIn: "M5 12h14M12 5v14",
  zoomOut: "M5 12h14",
};
const Icon = ({ name }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={icons[name]} />
  </svg>
);
function Button({ icon, label, children, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
const MAX = 736 * 1024;
const bytes = (text) => new TextEncoder().encode(text).length;
const supported = ["rectangle", "diamond", "ellipse", "line", "arrow", "text", "freedraw", "frame"];
const allowed = (e) => supported.includes(e.type) && !e.link;
const sceneOf = (api) => ({
  elements: api.getSceneElements(),
  background: api.getAppState().viewBackgroundColor,
});
const fingerprint = (els, state) =>
  state.viewBackgroundColor +
  "|" +
  els
    .filter((e) => !e.isDeleted)
    .map((e) => e.id + ":" + e.version + ":" + e.versionNonce)
    .join(",");
const asBlobText = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
async function exportBoard(api, board, ext, scale, request) {
  const { elements, background } = sceneOf(api);
  const appState = {
    ...api.getAppState(),
    viewBackgroundColor: background,
    exportBackground: true,
    exportWithDarkMode: false,
    exportEmbedScene: false,
  };
  const options = { elements, appState, files: {}, exportPadding: 24 };
  const name = board.title.replace(/[\x00-\x1f<>:"/\\|?*]/g, "-").slice(0, 90) + "." + ext;
  let file;
  if (ext === "excalidraw") {
    file = new Blob([serializeAsJSON(elements, appState, {}, "local")], { type: "application/json" });
  } else if (!elements.length) throw Error("empty");
  else if (ext === "svg") {
    const svg = await exportToSvg(options);
    file = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
  } else {
    const [x, y, right, bottom] = getCommonBounds(elements);
    const w = (right - x + 48) * scale,
      h = (bottom - y + 48) * scale;
    if (Math.max(w, h) > 16384 || w * h > 32000000) throw Error("dimensions");
    file = await exportToBlob({
      ...options,
      mimeType: "image/png",
      getDimensions: (w, h) => ({ width: w * scale, height: h * scale, scale }),
    });
  }
  if (file.size > 25000000) throw Error("file_size");
  const resource = {
    name,
    uri: "file:///" + encodeURIComponent(name),
    mimeType: file.type,
    blob: await asBlobText(file),
  };
  try {
    await request("ui/download-file", { contents: [{ type: "resource", resource }] });
  } catch {
    throw Error("download");
  }
}
function imported(raw) {
  const scene = JSON.parse(raw);
  if (scene.type !== "excalidraw" || !Array.isArray(scene.elements)) throw Error("bad_file");
  const live = scene.elements.filter((e) => !e.isDeleted);
  if (live.some((e) => !allowed(e)) || Object.keys(scene.files || {}).length) throw Error("unsupported");
  const elements = restoreElements(live, null, { repairBindings: true, refreshDimensions: true });
  if (elements.length !== live.length) throw Error("bad_file");
  const background = scene.appState?.viewBackgroundColor ?? "#ffffff";
  if (!/^#[0-9a-f]{6}$/i.test(background)) throw Error("bad_file");
  return { elements, background };
}
function Modal({ title, close, children, tr }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={close}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <Button icon="close" label={tr("关闭", "Close")} onClick={close} />
        </header>
        {children}
      </div>
    </dialog>
  );
}
const options = {
  canvasActions: {
    loadScene: false,
    saveToActiveFile: false,
    saveAsImage: false,
    export: false,
    toggleTheme: false,
  },
  tools: { image: false },
};
window.createWhiteboard = ({ app, call, request, tr, saves, getContext }) => {
  const root = createRoot(app);
  let projects = [],
    boards = [],
    projectId,
    board,
    scene,
    api,
    received = false,
    serial = 0,
    signature;
  let baseline = new Map(),
    secondary;
  let dirty = false,
    saving,
    blocked = false,
    busy = false,
    opening,
    timer,
    toastTimer,
    alert,
    dialog,
    version = 0,
    pointer = false;
  const locked = () => busy || !!opening;
  const localized = () => ({
    conflict: tr(
      "白板已在别处修改。当前草稿尚未保存，可另存一份或重新读取。",
      "This board changed elsewhere. Save this draft as a copy or reload.",
    ),
    resource_limit: tr(
      "未保存，白板或项目目录超出容量。单张上限 736 KiB，请导出备份后拆分。",
      "Not saved. Board or catalog too large. Export a backup and split the board (736 KiB limit).",
    ),
    file_size: tr(
      "导出文件超过 25 MB。请降低 PNG 倍率或拆分白板。",
      "File exceeds 25 MB. Reduce PNG scale or split the board.",
    ),
    dimensions: tr(
      "图片尺寸过大，请降低 PNG 倍率或拆分白板。",
      "Image too large. Reduce PNG scale or split the board.",
    ),
    download: tr(
      "VibeBoss 未允许下载，请确认版本支持插件导出并重试。",
      "Download refused. Check that VibeBoss supports plugin exports and try again.",
    ),
    unsupported: tr(
      "暂不支持图片、外部链接和嵌入内容。请先移除后重试。",
      "Images, links and embeds are not supported. Remove them and try again.",
    ),
    bad_file: tr("无法导入，请选择有效的 .excalidraw 文件。", "Select a valid .excalidraw file."),
    empty: tr("请先在白板上添加内容。", "Add something to the board first."),
    failed: tr("操作未完成，请重试。", "Could not complete this action. Try again."),
    save: tr("未能保存。请重试或导出备份。", "Not saved. Retry or export a backup."),
  });
  const render = () => root.render(<Board />);
  function notice(code, sticky = false) {
    clearTimeout(toastTimer);
    if (blocked && !sticky) {
      secondary = code;
      toastTimer = setTimeout(() => {
        secondary = null;
        render();
      }, 6000);
      render();
      return;
    }
    alert = code;
    if (!sticky)
      toastTimer = setTimeout(() => {
        if (!blocked) {
          alert = null;
          render();
        }
      }, 5500);
    render();
  }
  const close = () => {
    dialog = null;
    render();
  };
  async function listBoards() {
    if (locked() || !(await flush())) return;
    try {
      const data = await saves.read(() => call("list_boards"));
      await receive(data);
      show("list");
    } catch (e) {
      notice(e.message);
    }
  }
  function show(kind, target) {
    dialog = { kind, target };
    render();
  }
  function choose(next) {
    clearTimeout(timer);
    opening = null;
    saves.forget();
    board = next?.board;
    scene = next?.scene;
    baseline = revisions(scene?.elements || []);
    api = null;
    signature = null;
    version++;
    dirty = false;
    blocked = false;
    if (next) projectId = next.projectId;
    render();
  }
  function syncIndex(data) {
    projects = data.projects;
    boards = data.boards;
    if (board) return;
    projectId =
      data.projectId ??
      projects.find((p) => p.id === projectId)?.id ??
      boards[0]?.projectId ??
      projects[0]?.id;
  }
  const listed = () => boards.filter((b) => b.projectId === projectId);
  async function reload(target, force = false) {
    if (opening || (busy && !force)) return;
    const ticket = ++serial;
    busy = true;
    render();
    try {
      if (!force && !(await flush())) return;
      if (!target) return choose(null);
      const request = { id: target.id, projectId: target.projectId ?? projectId };
      const data = await saves.read(
        () => call("open_board", request),
        () => {
          dialog = null;
          opening = {
            message: tr(
              "正在重新连接，随后打开「" + target.title + "」。",
              "Reconnecting to open “" + target.title + "”…",
            ),
          };
          render();
        },
      );
      if (ticket !== serial) return;
      if (data.board?.id !== request.id || data.projectId !== request.projectId || (!force && dirty))
        throw Error("mismatch");
      alert = null;
      secondary = null;
      choose(data);
    } catch {
      if (ticket !== serial) return;
      dialog = null;
      opening = {
        message: tr("未能打开「" + target.title + "」。", "Could not open “" + target.title + "”."),
        retry: () => reload(target, force),
      };
    } finally {
      if (ticket === serial) {
        busy = false;
        render();
      }
    }
  }
  async function receive(data) {
    if (data.preview) {
      if (locked()) return;
      const index = await saves.read(() => call("list_boards"));
      syncIndex(index);
      received = true;
      return reload({ ...data.board, projectId: data.projectId });
    }
    if (!data.boards) return;
    const first = !received;
    received = true;
    syncIndex(data);
    if (!locked() && (first || (!board && !dialog))) return reload(listed()[0]);
    const current = boards.find((b) => b.id === board?.id && b.projectId === projectId);
    if (!locked() && !saving && !dirty && board && (!current || current.revision > board.revision))
      return reload(current);
    render();
  }
  async function flush() {
    clearTimeout(timer);
    if (saving) {
      await saving;
      return dirty && !blocked ? flush() : !dirty;
    }
    if (!dirty) return true;
    if (blocked || opening || !api) return false;
    const target = { id: board.id, expectedRevision: board.revision, projectId };
    const editor = api;
    saving = saves
      .save(async () => {
        const view = document.getElementById("board");
        if (
          opening ||
          api !== editor ||
          view?.dataset.boardId !== target.id ||
          view.dataset.projectId !== target.projectId ||
          board?.id !== target.id ||
          projectId !== target.projectId
        )
          throw Error("conflict");
        const snap = sceneOf(editor);
        if (snap.elements.some((e) => !allowed(e))) throw Error("unsupported");
        if (bytes(JSON.stringify(snap)) > MAX) throw Error("resource_limit");
        const sent = signature,
          current = revisions(snap.elements),
          delta = diffScene(snap, baseline);
        await saves.update({
          target,
          read: (key) => call("open_board", key),
          write: () => saveScene(call, target, delta),
          matches: (data) => JSON.stringify(diffScene(data.scene, baseline)) === JSON.stringify(delta),
          accept(data) {
            if (data.board?.id !== target.id || data.projectId !== target.projectId) throw Error("conflict");
            baseline = current;
            board = data.board;
            boards = [{ ...board, projectId }, ...boards.filter((b) => b.id !== board.id)];
            dirty = signature !== sent;
            alert = null;
          },
        });
      })
      .catch((e) => {
        blocked = true;
        notice(
          ["conflict", "changed"].includes(e.message)
            ? "conflict"
            : ["resource_limit", "unsupported"].includes(e.message)
              ? e.message
              : "save",
          true,
        );
      })
      .finally(() => {
        saving = null;
        render();
      });
    render();
    await saving;
    return dirty && !blocked ? flush() : !dirty;
  }
  function change(elements, state) {
    if (opening || !api || state.isLoading || state.editingTextElement || state.newElement || pointer) return;
    const next = fingerprint(elements, state);
    if (!signature) {
      signature = next;
      return;
    }
    if (next === signature) return;
    signature = next;
    dirty = true;
    if (alert === "resource_limit" || alert === "unsupported") {
      blocked = false;
      alert = null;
    }
    clearTimeout(timer);
    if (!blocked) timer = setTimeout(flush, 120);
    render();
  }
  async function action(kind, target, title, importScene) {
    const copy = kind === "copy";
    if (!projectId || locked()) return;
    busy = true;
    close();
    try {
      if (!copy && !(await flush())) return;
      const payload = { projectId };
      if (target) Object.assign(payload, { id: target.id, expectedRevision: target.revision });
      if (title) payload.title = title;
      if (kind === "new" || copy) {
        if (importScene && bytes(JSON.stringify(importScene)) > MAX) throw Error("resource_limit");
        // The scene is known. Opening it locally avoids a second request on a retiring mount.
        const data = await saves.create(() =>
          importScene ? saveScene(call, payload, importScene) : call("save_board", payload),
        );
        boards = [
          { ...data.board, projectId: data.projectId },
          ...boards.filter((b) => b.id !== data.board.id),
        ];
        alert = null;
        secondary = null;
        choose({ ...data, scene: importScene ?? { elements: [], background: "#ffffff" } });
        return;
      }
      const data = await call(kind === "delete" ? "delete_board" : "save_board", payload);
      syncIndex(await saves.read(() => call("list_boards")));
      if (kind === "delete") {
        if (board?.id === target.id) await reload(listed()[0], true);
      } else if (kind === "rename" && board?.id === target.id) board = data.board;
    } catch (e) {
      if (kind === "new" && !importScene && e.message !== "resource_limit") {
        opening = {
          message: tr(
            "未能确认「" + title + "」是否创建成功，请先检查列表。",
            "Creation of “" + title + "” was not confirmed. Check the list first.",
          ),
          retry: () => action(kind, target, title),
        };
      } else notice(e.message);
    } finally {
      busy = false;
      render();
    }
  }
  async function loadFile(file) {
    if (!file) return;
    try {
      if (!file.name.toLowerCase().endsWith(".excalidraw")) throw Error("bad_file");
      if (file.size > 12 * 1024 * 1024) throw Error("resource_limit");
      const data = imported(await file.text());
      await action(
        "new",
        null,
        file.name.replace(/\.excalidraw$/i, "").slice(0, 120) || tr("未命名", "Untitled"),
        data,
      );
    } catch (e) {
      notice(["resource_limit", "unsupported"].includes(e.message) ? e.message : "bad_file");
    }
  }
  function fit() {
    if (api)
      api.scrollToContent(api.getSceneElements(), {
        fitToContent: true,
        viewportZoomFactor: innerWidth < 580 ? 0.94 : 0.82,
        animate: false,
      });
  }
  function attach(instance) {
    api = instance;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (api !== instance) return;
        if (!signature) signature = fingerprint(api.getSceneElements(), api.getAppState());
        if (api.getSceneElements().length) fit();
      }),
    );
  }
  function zoom(ratio) {
    if (!api) return;
    const { zoom, scrollX, scrollY, width, height } = api.getAppState();
    const value = Math.min(8, Math.max(0.1, zoom.value * ratio));
    const delta = (1 / value - 1 / zoom.value) / 2;
    api.updateScene({
      appState: { zoom: { value }, scrollX: scrollX + width * delta, scrollY: scrollY + height * delta },
    });
  }
  function rejectPaste(e) {
    const dt = e.clipboardData || e.dataTransfer;
    if (dt && ([...dt.files].length || [...dt.items].some((i) => i.type.startsWith("image/")))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === "drop" && dt.files.length === 1 && /\.excalidraw$/i.test(dt.files[0].name))
        loadFile(dt.files[0]);
      else notice("unsupported");
    }
  }
  window.addEventListener("paste", rejectPaste, true);
  window.addEventListener("drop", rejectPaste, true);
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener(
    "click",
    (e) => {
      if (e.target.closest?.("a")) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.target.matches("textarea,input,select,[contenteditable]")) return;
      const key = e.key.toLowerCase(),
        mod = e.ctrlKey || e.metaKey;
      if (
        (mod && ["s", "o", "k", "/", "p"].includes(key)) ||
        ["?", "F1"].includes(e.key) ||
        (!mod && key === "9")
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (mod && key === "s") flush();
        if (mod && !locked() && key === "o") document.getElementById("file")?.click();
      }
    },
    true,
  );
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (e.target.closest?.("canvas")) {
        pointer = true;
        clearTimeout(timer);
      }
    },
    true,
  );
  function endGesture() {
    if (!pointer) return;
    pointer = false;
    requestAnimationFrame(() => {
      if (api && !pointer) {
        change(api.getSceneElements(), api.getAppState());
        if (dirty && !blocked) flush();
      }
    });
  }
  window.addEventListener("pointerup", endGesture, true);
  window.addEventListener("pointercancel", endGesture, true);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
  });
  function BoardDialog() {
    const { kind, target } = dialog;
    const [title, setTitle] = useState(target?.title || "");
    const [scale, setScale] = useState(2);
    const [exporting, setExporting] = useState(false);
    const labels = {
      list: tr("项目白板", "Project boards"),
      rename: tr("重命名", "Rename"),
      new: tr("新建白板", "New board"),
      delete: tr("删除白板", "Delete board"),
      export: tr("导出白板", "Export board"),
    };
    const done = () => action(kind, target, title.trim());
    const upload = () => {
      close();
      document.getElementById("file").click();
    };
    const save = async (ext) => {
      setExporting(true);
      try {
        await exportBoard(api, board, ext, scale, request);
        close();
      } catch (e) {
        close();
        notice(e.message);
      }
    };
    return (
      <Modal title={labels[kind]} tr={tr} close={close}>
        {kind === "list" ? (
          <>
            {getContext().surface === "side" && (
              <select
                aria-label={tr("项目", "Project")}
                value={projectId}
                onChange={async (e) => {
                  const id = e.target.value;
                  if (await flush()) {
                    const first = boards.find((b) => b.projectId === id);
                    if (!first) projectId = id;
                    await reload(first);
                  } else close();
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
            <div className="boards">
              {listed().length ? (
                listed().map((b) => (
                  <div key={b.id} className={"row " + (b.id === board?.id ? "selected" : "")}>
                    <Button
                      label={b.title}
                      icon="board"
                      onClick={() => {
                        close();
                        if (b.id !== board?.id) reload(b);
                      }}
                    >
                      <span>{b.title}</span>
                    </Button>
                    <Button icon="edit" label={labels.rename} onClick={() => show("rename", b)} />
                    <Button
                      icon="delete"
                      label={labels.delete}
                      className="danger"
                      onClick={() => show("delete", b)}
                    />
                  </div>
                ))
              ) : (
                <p className="quiet">{tr("此项目暂无白板", "No boards in this project")}</p>
              )}
            </div>
            <div className="actions">
              <Button icon="upload" disabled={!projectId} onClick={upload}>
                {tr("导入", "Import")}
              </Button>
              <Button className="primary" icon="add" disabled={!projectId} onClick={() => show("new")}>
                {labels.new}
              </Button>
            </div>
          </>
        ) : kind === "export" ? (
          <>
            <select
              aria-label={tr("PNG 倍率", "PNG scale")}
              value={scale}
              onChange={(e) => setScale(+e.target.value)}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  PNG · {n}×
                </option>
              ))}
            </select>
            {["png", "svg", "excalidraw"].map((ext) => (
              <Button
                className="option"
                icon="download"
                key={ext}
                disabled={exporting}
                onClick={() => save(ext)}
              >
                {ext === "excalidraw" ? ".excalidraw" : ext.toUpperCase()}
              </Button>
            ))}
          </>
        ) : kind === "delete" ? (
          <>
            <p>
              {tr(
                "确定删除「" + target.title + "」？此操作无法撤销。",
                "Delete “" + target.title + "”? This cannot be undone.",
              )}
            </p>
            <div className="actions">
              <Button onClick={close}>{tr("取消", "Cancel")}</Button>
              <Button className="confirm" onClick={() => action(kind, target)}>
                {tr("删除", "Delete")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <input
              autoFocus
              maxLength="120"
              placeholder={tr("白板名称", "Board name")}
              aria-label={tr("白板名称", "Board name")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && title.trim()) done();
              }}
            />
            <div className="actions">
              <Button onClick={close}>{tr("取消", "Cancel")}</Button>
              <Button className="primary" disabled={!title.trim()} onClick={done}>
                {tr("确定", "Confirm")}
              </Button>
            </div>
          </>
        )}
      </Modal>
    );
  }
  function Board() {
    const status = opening
      ? ""
      : blocked
        ? tr("未保存", "Unsaved")
        : dirty || saving
          ? tr("正在保存", "Saving")
          : tr("已保存", "Saved");
    return (
      <>
        <input
          hidden
          id="file"
          type="file"
          accept=".excalidraw"
          onChange={(e) => {
            loadFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <header id="bar">
          <Button
            className="choose"
            label={tr("切换白板", "Switch board")}
            disabled={locked() || !received}
            onClick={listBoards}
          >
            <span>{board?.title || tr("项目白板", "Project boards")}</span>
            <Icon name="down" />
          </Button>
          <div className={blocked ? "status unsaved" : "status"} role="status" title={status}>
            {board && !opening && (
              <>
                <Icon name={blocked ? "alert" : dirty || saving ? "saving" : "done"} />
                <span>{status}</span>
              </>
            )}
          </div>
          <Button
            icon="add"
            label={tr("新建白板", "New board")}
            disabled={!projectId || locked()}
            onClick={() => show("new")}
          />
          <Button
            icon="fit"
            label={tr("显示全部", "Fit drawing")}
            disabled={locked() || !board}
            onClick={fit}
          />
          <Button
            icon="download"
            label={tr("导出白板", "Export board")}
            disabled={locked() || !board}
            onClick={() => show("export")}
          >
            <span className="optional">{tr("导出", "Export")}</span>
          </Button>
        </header>
        {opening && (
          <div className="alert" role="alert">
            <span>{opening.message}</span>
            {opening.retry && (
              <>
                <Button
                  onClick={() => {
                    const retry = opening.retry;
                    opening = null;
                    retry();
                  }}
                >
                  {tr("重试", "Retry")}
                </Button>
                <Button
                  onClick={() => {
                    opening = null;
                    render();
                  }}
                >
                  {board ? tr("返回原文稿", "Return to previous document") : tr("返回", "Back")}
                </Button>
              </>
            )}
          </div>
        )}
        {!opening && alert && (
          <div className="alert" role="alert">
            <span>{localized()[alert] || localized().failed}</span>
            {blocked && alert === "conflict" && (
              <>
                <Button
                  onClick={() =>
                    action("copy", null, board.title.slice(0, 110) + tr(" 副本", " copy"), sceneOf(api))
                  }
                >
                  {tr("另存副本", "Save copy")}
                </Button>
                <Button onClick={() => reload(board, true)}>{tr("重新读取", "Reload")}</Button>
              </>
            )}
            {blocked && alert === "save" && (
              <Button
                onClick={() => {
                  blocked = false;
                  flush();
                }}
              >
                {tr("重试", "Retry")}
              </Button>
            )}
            {!blocked && (
              <Button
                icon="close"
                label={tr("关闭", "Close")}
                onClick={() => {
                  alert = null;
                  render();
                }}
              />
            )}
          </div>
        )}
        {!opening && secondary && (
          <div className="alert" role="alert">
            {localized()[secondary] || localized().failed}
          </div>
        )}
        {board ? (
          <section
            id="board"
            data-board-id={board.id}
            data-project-id={projectId}
            inert={locked() ? "" : undefined}
            style={{ pointerEvents: locked() ? "none" : "auto" }}
          >
            <div className="mobileZoom">
              <Button label={tr("缩小", "Zoom out")} icon="zoomOut" onClick={() => zoom(0.75)} />
              <Button label={tr("放大", "Zoom in")} icon="zoomIn" onClick={() => zoom(4 / 3)} />
            </div>
            <Excalidraw
              key={version}
              excalidrawAPI={attach}
              onChange={change}
              theme={getContext().theme}
              langCode={tr("zh-CN", "en")}
              UIOptions={options}
              aiEnabled={false}
              validateEmbeddable={false}
              onLinkOpen={(_, ev) => ev.preventDefault()}
              onPaste={(data) => {
                if (
                  Object.keys(data.files || {}).length ||
                  data.elements?.some((e) => !allowed(e)) ||
                  data.text?.trim().startsWith("<svg")
                ) {
                  notice("unsupported");
                  return false;
                }
                return true;
              }}
              initialData={{
                elements: scene.elements,
                appState: { viewBackgroundColor: scene.background, currentItemFontFamily: 5 },
                scrollToContent: true,
              }}
            >
              <MainMenu>
                <MainMenu.DefaultItems.ChangeCanvasBackground />
              </MainMenu>
              <WelcomeScreen>
                <WelcomeScreen.Center>
                  <WelcomeScreen.Center.Heading>
                    {tr("选择画笔或图形开始绘制", "Choose a tool to start drawing")}
                  </WelcomeScreen.Center.Heading>
                </WelcomeScreen.Center>
              </WelcomeScreen>
            </Excalidraw>
          </section>
        ) : (
          <div className="empty">
            <Icon name="board" />
            <h2>
              {!received || busy
                ? tr("正在打开…", "Opening…")
                : projectId
                  ? tr("此项目暂无白板", "No boards in this project")
                  : tr("请先创建项目", "Create a project first")}
            </h2>
            {projectId && !locked() && (
              <>
                <p>{projects.find((p) => p.id === projectId)?.title}</p>
                <div>
                  <Button icon="upload" onClick={() => document.getElementById("file").click()}>
                    {tr("导入", "Import")}
                  </Button>
                  <Button className="primary" icon="add" onClick={() => show("new")}>
                    {tr("新建白板", "New board")}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
        {dialog && <BoardDialog key={dialog.kind} />}
      </>
    );
  }
  render();
  return {
    receive(data) {
      saves.refreshed(getContext().surface, Array.isArray(data.boards));
      return receive(data).catch((e) => notice(e.message));
    },
    async resume() {
      if (dirty && blocked && alert === "save") {
        blocked = false;
        await flush();
      }
    },
    context: render,
  };
};
