// Each project has one index. Its entries point to independent, versioned sources.
function run(name, input, api) {
  const index = (project) => api.storage.get("documents", project) ?? [];
  if (name === "list") {
    const documents = api.projects
      .flatMap((p) => index(p.id).map((d) => ({ ...d, projectId: p.id })))
      .sort((a, b) => b.updated - a.updated);
    return {
      text: String(documents.length),
      data: { documents, projects: api.projects, projectId: api.projectId },
    };
  }
  const project = api.projectId ?? input.projectId;
  if (!project || !api.projects.some((p) => p.id === project)) throw Error("invalid_input");
  const entries = index(project);
  const creating = name === "create";
  const id = creating ? api.callId : (input.id ?? entries[0]?.id);
  const old = entries.find((d) => d.id === id);
  const source = old && api.storage.get(id, project);
  if (name === "read")
    return old
      ? { text: old.title, data: { doc: old, source, projectId: project } }
      : { text: "未找到，请重新列出。 / Not found. List again.", data: { missing: true } };
  if (!creating && (!old || old.revision !== input.expectedRevision))
    return { text: "conflict: read again", conflict: true };
  const title = (input.title ?? old?.title ?? "").trim();
  if (!title || title.length > 100 || typeof input.source !== "string") throw Error("invalid_input");
  // A complete escaped source must fit through the MCP Apps bridge, including after edits.
  const size = encodeURIComponent(JSON.stringify(input.source)).replace(/%[A-F\d]{2}/gi, ".").length;
  if (size > 200 * 1024 || (creating && entries.length >= 200)) throw Error("resource_limit");
  const doc = { id, title, revision: (old?.revision ?? 0) + 1, updated: Date.now() };
  api.storage.set("documents", [doc, ...entries.filter((d) => d.id !== id)], project);
  api.storage.set(id, input.source, project);
  return {
    text: title + " · id=" + id + " · revision=" + doc.revision,
    data: { doc, projectId: project, ...(api.surface === "agent" && { source: input.source }) },
  };
}
