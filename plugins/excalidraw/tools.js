// The host passes a complete storage snapshot to QuickJS, then commits the writes
// and the result together. Keep the index separate so editing one board only writes that scene.
const maxScene = 736 * 1024;
const invalid = () => {
  throw new Error("invalid_input");
};
const limit = () => {
  throw new Error("resource_limit");
};
const jsonSize = (value) => {
  const s = JSON.stringify(value);
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += c < 128 ? 1 : c < 2048 ? 2 : 3;
  }
  return bytes;
};
const format = {
  description:
    "以像素为单位，x、y 为左上角。新元素必填 id、type、x、y。矩形 rectangle、菱形 diamond、椭圆 ellipse 可带 text，文字与图形绑定。独立文字用 text 类型。line 和 arrow 的 points 是相对起点的坐标，首点必须为 [0,0]。颜色用 #RRGGBB。修改仅传 id 和变化字段，删除传编号数组。单图保存上限 736 KiB，超限请拆图。",
  create_board: {
    title: "订单",
    elements: [
      { id: "order", type: "rectangle", x: 0, y: 0, text: "提交订单", backgroundColor: "#d0ebff" },
      {
        id: "next",
        type: "arrow",
        x: 170,
        y: 36,
        points: [
          [0, 0],
          [74, 0],
        ],
      },
      { id: "pay", type: "diamond", x: 254, y: 0, text: "支付", backgroundColor: "#ffec99" },
    ],
  },
  edit_board: { id: "<board id>", expectedRevision: 1, update: [{ id: "pay", text: "付款" }] },
};
const supported = ["rectangle", "ellipse", "diamond", "text", "arrow", "line", "freedraw", "frame"];
function validScene(scene) {
  if (!scene || !Array.isArray(scene.elements) || !/^#[0-9a-f]{6}$/i.test(scene.background)) invalid();
  const ids = new Set();
  for (const e of scene.elements) {
    if (
      !e ||
      !supported.includes(e.type) ||
      typeof e.id !== "string" ||
      !e.id ||
      ids.has(e.id) ||
      ![e.x, e.y, e.width, e.height].every(Number.isFinite) ||
      (e.type === "text" && typeof e.text !== "string") ||
      e.link
    )
      invalid();
    ids.add(e.id);
  }
  if (jsonSize(scene) > maxScene) limit();
  return scene;
}
function changed(e, fields) {
  Object.assign(e, fields);
  e.version = (e.version || 0) + 1;
  e.versionNonce = Math.floor(Math.random() * 2147483647);
  e.updated = Date.now();
}
function textBox(e, text, container) {
  const size = e.fontSize || 20;
  const lines = text.split("\n");
  const width =
    Math.max(
      1,
      ...lines.map((line) => Array.from(line).reduce((n, c) => n + (c.codePointAt(0) < 128 ? 0.59 : 1), 0)),
    ) * size;
  const height = lines.length * size * (e.lineHeight || 1.25);
  changed(e, {
    text,
    originalText: text,
    width,
    height,
    ...(container && {
      x: container.x + (container.width - width) / 2,
      y: container.y + (container.height - height) / 2,
    }),
  });
}
function patch(scene, { add = [], update = [], remove = [] }) {
  const byId = new Map(scene.elements.map((e) => [e.id, e]));
  function edit(fields, create) {
    const { id, type, text, points, fontSize, ...styles } = fields;
    if (
      !id ||
      (create && (!type || byId.has(id) || !Number.isFinite(fields.x) || !Number.isFinite(fields.y)))
    )
      invalid();
    const e = create
      ? {
          id,
          type,
          width: 160,
          height: 72,
          angle: 0,
          strokeColor: "#1e293b",
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 2,
          strokeStyle: "solid",
          roughness: 1,
          opacity: 100,
          groupIds: [],
          seed: Math.floor(Math.random() * 2147483647),
          isDeleted: false,
          boundElements: null,
          ...(type === "rectangle" && { roundness: { type: 3 } }),
        }
      : byId.get(id);
    if (!e || (type && type !== e.type) || (fontSize !== undefined && (fontSize < 4 || fontSize > 512)))
      invalid();
    for (const color of [styles.strokeColor, styles.backgroundColor])
      if (color !== undefined && !/^(?:#[a-f0-9]{6}|transparent)$/i.test(color)) invalid();
    const linear = ["arrow", "line"].includes(e.type);
    if (points || (create && linear)) {
      if (
        !linear ||
        !points ||
        points.length < 2 ||
        points[0][0] ||
        points[0][1] ||
        points.some((p) => p.length !== 2 || !p.every(Number.isFinite))
      )
        invalid();
      const xs = points.map((p) => p[0]),
        ys = points.map((p) => p[1]);
      Object.assign(styles, {
        points,
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
      });
      if (create && type === "arrow") styles.endArrowhead = "arrow";
    }
    if (!linear && (styles.width <= 0 || styles.height <= 0)) invalid();
    if (create) byId.set(id, e);
    changed(e, styles);
    if (e.type === "text") {
      if (create)
        Object.assign(e, {
          fontFamily: 5,
          fontSize: 20,
          lineHeight: 1.25,
          textAlign: "left",
          verticalAlign: "top",
          autoResize: true,
        });
      if (fontSize) e.fontSize = fontSize;
      if (text !== undefined || fontSize || create) {
        if (!(text ?? e.originalText ?? e.text)?.trim()) invalid();
        textBox(e, text ?? e.originalText ?? e.text, byId.get(e.containerId));
      }
    } else {
      let label = byId.get(e.boundElements?.find((b) => b.type === "text")?.id);
      if (text !== undefined && !label) {
        if (!["rectangle", "ellipse", "diamond"].includes(e.type) || !text.trim()) invalid();
        const labelId = id + "-label";
        edit({ id: labelId, type: "text", text, x: e.x, y: e.y, strokeColor: e.strokeColor }, true);
        label = byId.get(labelId);
        Object.assign(label, { containerId: id, textAlign: "center", verticalAlign: "middle" });
        e.boundElements = [...(e.boundElements || []), { type: "text", id: labelId }];
      }
      if (label) {
        if (fontSize) label.fontSize = fontSize;
        textBox(label, text ?? label.originalText ?? label.text, e);
      }
    }
  }
  for (const item of add) edit(item, true);
  for (const item of update) edit(item, false);
  if (remove.length) {
    const deleted = new Set(remove);
    for (const id of remove) if (!byId.has(id)) invalid();
    for (const e of byId.values()) if (deleted.has(e.containerId)) deleted.add(e.id);
    for (const id of deleted) byId.delete(id);
    for (const e of byId.values()) {
      if (e.boundElements?.some((b) => deleted.has(b.id)))
        changed(e, { boundElements: e.boundElements.filter((b) => !deleted.has(b.id)) });
      for (const key of ["startBinding", "endBinding"])
        if (deleted.has(e[key]?.elementId)) changed(e, { [key]: null });
      if (deleted.has(e.frameId)) changed(e, { frameId: null });
    }
  }
  return { ...scene, elements: [...byId.values()] };
}
function compact(e) {
  const result = {};
  for (const k of [
    "id",
    "type",
    "x",
    "y",
    "width",
    "height",
    "angle",
    "text",
    "fontSize",
    "fontFamily",
    "strokeColor",
    "strokeWidth",
    "strokeStyle",
    "backgroundColor",
    "fillStyle",
    "points",
    "containerId",
    "opacity",
    "roughness",
    "seed",
    "textAlign",
    "lineHeight",
    "endArrowhead",
    "startArrowhead",
  ])
    if (e[k] != null) result[k] = e[k];
  return result;
}
function run(name, input, api) {
  if (name === "format") return { text: format.description, data: format };
  const projectId = api.projectId ?? input.projectId;
  const index = (id) => api.storage.get("boards", id) ?? [];
  if (name === "list_boards") {
    const boards = api.projects
      .flatMap((p) => index(p.id).map((b) => ({ ...b, projectId: p.id })))
      .sort((a, b) => b.updated - a.updated);
    const data = { boards, projects: api.projects, projectId };
    if (jsonSize(data) > 990000) limit();
    return { text: "共 " + boards.length + " 张白板", data };
  }
  if (!projectId || !api.projects.some((p) => p.id === projectId)) invalid();
  const boards = index(projectId);
  const id = input.id ?? (name === "read_board" ? boards[0]?.id : undefined);
  const old = boards.find((b) => b.id === id);
  const scene = old && api.storage.get(old.id, projectId);
  if (name === "read_board" || name === "open_board") {
    if (!old) return { text: "白板不存在，请重新列出白板。", data: { missing: true } };
    if (name === "open_board") return { text: old.title, data: { board: old, scene, projectId } };
    const offset = input.offset ?? 0;
    if (offset < 0) invalid();
    const elements = scene.elements.slice(offset, offset + 100).map(compact);
    const next = offset + elements.length;
    return {
      text: old.title,
      data: {
        ...old,
        elements,
        background: scene.background,
        ...(next < scene.elements.length && { nextOffset: next }),
      },
    };
  }
  if (id && (!old || old.revision !== input.expectedRevision))
    return { text: "conflict: read_board", conflict: true };
  const key = id ?? api.callId;
  if (name === "delete_board") {
    if (!old) invalid();
    api.storage.set(
      "boards",
      boards.filter((b) => b.id !== key),
      projectId,
    );
    api.storage.set(key, null, projectId);
    return { text: "已删除", data: { deleted: key } };
  }
  // Staged chunks never replace the board. Slots are bounded and reusable after interruption.
  let raw = input.scene;
  if (input.upload !== undefined) {
    const { upload, part, chunk } = input;
    if (!upload || !Number.isInteger(part) || part < 0 || part > 7 || !chunk) invalid();
    const slot = (n) => "chunk-" + n;
    if (name === "stage_board") {
      api.storage.set(slot(part), { upload, id: id ?? null, chunk }, projectId);
      return { text: "暂存", data: { part } };
    }
    if (name !== "save_board") invalid();
    const pieces = [];
    for (let n = 0; n < part; n++) {
      const staged = api.storage.get(slot(n), projectId);
      if (staged?.upload !== upload || staged.id !== (id ?? null))
        return { text: "conflict", conflict: true };
      pieces.push(staged.chunk);
      api.storage.set(slot(n), null, projectId);
    }
    raw = pieces.join("") + chunk;
  }
  const title = (input.title ?? old?.title ?? "").trim();
  if (!title || title.length > 120) invalid();
  let next = scene ?? { elements: [], background: "#ffffff" };
  if (name === "create_board") next = patch(next, { add: input.elements });
  else if (name === "edit_board") {
    if (!old || !(input.add?.length || input.update?.length || input.remove?.length)) invalid();
    next = patch(scene, input);
  } else if (name === "save_board") {
    if (raw !== undefined) {
      const edit = JSON.parse(raw);
      const original = new Map(next.elements.map((e) => [e.id, e]));
      next = {
        background: edit.background,
        elements: edit.elements.map((e) => (typeof e === "string" ? original.get(e) : e)),
      };
    }
  } else invalid();
  validScene(next);
  const board = {
    id: key,
    title,
    revision: (old?.revision ?? 0) + 1,
    updated: Date.now(),
    count: next.elements.length,
  };
  const catalog = [board, ...boards.filter((b) => b.id !== key)];
  const data = { board, projectId };
  if (api.surface === "agent")
    data.preview = { background: next.background, elements: next.elements.map(compact) };
  // The worker's 1 MiB response also includes the writes. Never drop part of a board or preview.
  if (jsonSize(catalog) > 65536 || jsonSize([next, catalog, data]) > 1000000) limit();
  api.storage.set("boards", catalog, projectId);
  api.storage.set(key, next, projectId);
  return { text: title + " · id=" + key + " · revision=" + board.revision, data };
}
