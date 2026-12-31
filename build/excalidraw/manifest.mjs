const str = { type: "string" },
  num = { type: "number" },
  rev = { type: "integer" };
const list = (items) => ({ type: "array", items });
const object = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const pair = (zh, en) => ({ zh, en });
const agent = ["agent"],
  ui = ["panel", "side"];
const shape = list(
  object(
    {
      id: str,
      type: { ...str, enum: ["rectangle", "ellipse", "diamond", "text", "arrow", "line"] },
      x: num,
      y: num,
      width: num,
      height: num,
      text: str,
      fontSize: num,
      strokeColor: str,
      backgroundColor: str,
      strokeWidth: num,
      roughness: num,
      points: list(list(num)),
      strokeStyle: { ...str, enum: ["solid", "dashed", "dotted"] },
      fillStyle: { ...str, enum: ["solid", "hachure", "cross-hatch", "zigzag"] },
    },
    ["id"],
  ),
);
const tool = (name, description, from, uses, properties = {}, required = [], view) => ({
  name,
  description,
  from,
  uses,
  inputSchema: object(properties, required),
  view,
});
const read = ["storage.read"],
  write = ["storage.write"];
const target = { id: str, projectId: str },
  change = { ...target, expectedRevision: rev };
export default {
  format: 1,
  api: 1,
  id: "vibeboss.excalidraw",
  version: "1.0.2",
  name: pair("Excalidraw 白板", "Excalidraw Whiteboard"),
  summary: pair(
    "在对话里画架构图和流程图，在白板上拖动图形、修改文字。目前不支持粘贴图片，单张白板最多 736 KB。",
    "Sketch diagrams in chat, then move shapes and edit labels on the board. Pasting images is not supported yet. Each board is limited to 736 KB.",
  ),
  example: pair(
    "画一张从下单、支付到发货的流程图，标出付款失败后的重试路径。",
    "Draw the checkout and shipping flow, including a retry after a failed payment.",
  ),
  category: "canvas",
  tags: [pair("架构图", "Architecture"), pair("流程图", "Flowcharts")],
  features: [
    pair(
      "手动调整后，可请智能体继续修改同一张图。",
      "Keep editing the same diagram with your agent after manual changes.",
    ),
    pair("中文手写字体随插件安装，断网可用。", "Includes a Chinese handwriting font for offline use."),
  ],
  runtime: "quickjs",
  places: ["chat", "panel", "side", "tool"],
  permissions: [
    {
      kind: "storage",
      reason: pair(
        "在本机按项目保存白板及其版本号。",
        "Store boards and their revision numbers locally by project.",
      ),
    },
  ],
  tools: [
    tool("format", pair("查看绘图格式和示例。", "Read the drawing format and an example."), agent, []),
    tool(
      "list_boards",
      pair("列出白板，最近修改的排在前面。", "List boards, most recently changed first."),
      [...agent, ...ui],
      read,
    ),
    tool(
      "create_board",
      pair("按格式新建白板并显示卡片。", "Create a board and show its preview."),
      agent,
      write,
      { title: str, elements: shape },
      ["title", "elements"],
      "chat",
    ),
    tool(
      "read_board",
      pair(
        "读取白板及版本号，默认最近修改的一张。可按 offset 分页。",
        "Read a board and its revision, defaulting to the most recent. Page with offset.",
      ),
      agent,
      read,
      { id: str, offset: rev },
    ),
    tool(
      "edit_board",
      pair(
        "按元素编号新增、修改或删除。版本冲突时必须重新读取。",
        "Add, update or remove elements by id. Read again on conflict.",
      ),
      agent,
      write,
      { id: str, expectedRevision: rev, add: shape, update: shape, remove: list(str) },
      ["id", "expectedRevision"],
      "chat",
    ),
    tool("open_board", pair("打开白板。", "Open a board."), ui, read, target, ["id"]),
    tool(
      "stage_board",
      pair("暂存大图的一段。", "Stage one part of a large edit."),
      ui,
      write,
      { ...change, title: str, upload: str, part: rev, chunk: str },
      ["projectId", "upload", "part", "chunk"],
    ),
    tool(
      "save_board",
      pair("保存编辑、创建或导入白板。", "Save edits, create or import a board."),
      ui,
      write,
      { ...change, title: str, scene: str, upload: str, part: rev, chunk: str },
      ["projectId"],
    ),
    tool("delete_board", pair("确认后删除白板。", "Delete a confirmed board."), ui, write, change, [
      "id",
      "projectId",
      "expectedRevision",
    ]),
  ],
};
