function run(name, input, api) {
  const groups = new Map();
  const labels = new Set();
  let count = 0;
  let header, x, y, series;
  for (const row of api.table.read(input.file)) {
    if (!header) {
      header = row.map((v) => String(v ?? "").trim());
      x = input.group ? header.indexOf(input.group) : 0;
      y = input.value ? header.indexOf(input.value) : 1;
      series = input.series ? header.indexOf(input.series) : -1;
      if (x < 0 || y < 0 || !header[x] || !header[y] || (input.series && series < 0))
        throw new Error("Missing column");
      continue;
    }
    if (row.every((v) => v === "" || v == null)) continue;
    const label = String(row[x] ?? "").trim();
    const val = String(row[y] ?? "").trim();
    const amount = Number(val);
    if (!label || !val || !Number.isFinite(amount)) throw new Error("Invalid cell");
    const key = series === -1 ? header[y] : String(row[series] ?? "");
    if (!groups.has(key)) groups.set(key, new Map());
    labels.add(label);
    const sums = groups.get(key);
    sums.set(label, (sums.get(label) ?? 0) + amount);
    count++;
  }
  if (!count || groups.size * labels.size > 10000) throw new Error("Choose a smaller range");
  const data = {
    labels: [...labels],
    series: [...groups].map(([name, values]) => ({
      name, values: [...labels].map((key) => values.get(key) ?? null)
    })),
    rows: count, group: header[x], value: header[y]
  };
  return { text: "已按" + header[x] + "汇总 " + count + " 行" + header[y] + "。", data };
}
