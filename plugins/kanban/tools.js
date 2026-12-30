function run(name, input, api) {
  const project = api.projects.find((p) => p.id === (input.projectId ?? api.projectId));
  if (name === "save_task") {
    if (!project) throw new Error("Select a project");
    const tasks = api.storage.get("tasks", project.id) ?? [];
    const old = tasks.find((t) => t.id === input.id);
    if (input.id && (!old || old.revision !== input.expectedRevision)) {
      return { text: "Task changed", conflict: true };
    }
    const title = (input.title ?? old?.title ?? "").trim();
    if (!title) throw new Error("Missing title");
    const status = input.restore ? old?.previous ?? "todo" : input.status ?? old?.status ?? "todo";
    const task = {
      id: old?.id ?? api.callId,
      title,
      created: old?.created ?? api.today,
      status,
      previous: status === "done" && old?.status !== "done" ? old?.status ?? "todo" : old?.previous,
      due: input.due ?? old?.due ?? "",
      owner: input.owner ?? old?.owner ?? "",
      revision: (old?.revision ?? 0) + 1,
    };
    api.storage.set("tasks", old ? tasks.map((t) => t === old ? task : t) : [...tasks, task], project.id);
  }
  const tasks = api.projects.flatMap((p) =>
    (api.storage.get("tasks", p.id) ?? []).map((t) => ({ ...t, projectId: p.id, project: p.title }))
  );
  const monday = new Date(api.today);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const visible = api.surface === "panel" ? tasks.filter((t) => {
    const offset = Date.parse(t.due || t.created) - monday.getTime();
    return offset >= 0 && offset < 7 * 86400000;
  }) : tasks;
  const completed = visible.filter((t) => t.status === "done").length;
  return {
    text: "共 " + visible.length + " 项任务，已完成 " + completed + " 项。",
    data: { tasks: visible, projects: api.projects, completed, total: visible.length }
  };
}
