export const NOTEBOOK_KEY = "notebook";
export function notebookItems(data) {
  return data.settings.find((s) => s.key === NOTEBOOK_KEY)?.value?.items || [];
}
export function validateNotebook(value) {
  if (
    !value ||
    value.version !== 1 ||
    !Array.isArray(value.items) ||
    value.items.length > 2000
  )
    throw Error("记事本格式或版本不支持（最多 2000 篇）");
  const ids = new Set();
  for (const r of value.items) {
    if (
      !r ||
      typeof r.id !== "string" ||
      !r.id.trim() ||
      r.id.length > 200 ||
      ids.has(r.id)
    )
      throw Error("记事本编号无效或重复");
    ids.add(r.id);
    for (const [key, max] of Object.entries({
      title: 120,
      body: 20000,
      category: 40,
    }))
      if (typeof r[key] !== "string" || r[key].length > max || !r[key].trim())
        throw Error("请填写记事标题、内容和分类，并检查长度");
    if (typeof r.pinned !== "boolean" || typeof r.archived !== "boolean")
      throw Error("记事状态无效");
    for (const key of ["createdAt", "updatedAt"])
      if (typeof r[key] !== "string" || !Number.isFinite(Date.parse(r[key])))
        throw Error("记事日期无效");
  }
  return structuredClone(value);
}
export function filterNotebook(
  items,
  query = "",
  category = "",
  archived = false,
) {
  const q = query.trim().toLocaleLowerCase();
  return items
    .filter(
      (r) =>
        r.archived === archived &&
        (!category || r.category === category) &&
        (!q ||
          [r.title, r.body, r.category]
            .join("\n")
            .toLocaleLowerCase()
            .includes(q)),
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.updatedAt.localeCompare(a.updatedAt) ||
        a.id.localeCompare(b.id),
    );
}
