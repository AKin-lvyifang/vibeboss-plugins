// A tool call goes through the 256 KiB MCP Apps message limit before it reaches QuickJS.
// The order array doubles as the delete list. Strings reference unchanged stored elements.
export function diffScene(scene, baseline) {
  return {
    background: scene.background,
    elements: scene.elements.map((e) => (baseline.get(e.id) === revision(e) ? e.id : e)),
  };
}
const revision = (e) => e.version + ":" + e.versionNonce;
export const revisions = (elements) => new Map(elements.map((e) => [e.id, revision(e)]));
const byteLength = (text) => new TextEncoder().encode(text).length;
export async function saveScene(call, target, patch) {
  const raw = JSON.stringify(patch);
  if (byteLength(JSON.stringify({ ...target, scene: raw })) < 250000) {
    return call("save_board", { ...target, scene: raw });
  }
  const upload = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
  // Split on code points so both halves are valid UTF-8 even for CJK extensions and emoji.
  let part = 0,
    chunk = "",
    size = 0;
  for (const ch of raw) {
    const n = ch.codePointAt(0);
    const width = n > 65535 ? 4 : n > 2047 ? 3 : n > 127 || ch === '"' || ch === "\\" ? 2 : 1;
    if (size + width > 230000) {
      await call("stage_board", { ...target, upload, part: part++, chunk });
      chunk = "";
      size = 0;
    }
    chunk += ch;
    size += width;
  }
  return call("save_board", { ...target, upload, part, chunk });
}
