export const GUIDE_KEY = "medicationGuide";
export function validateGuide(value) {
  if (
    !value ||
    value.version !== 1 ||
    !Array.isArray(value.items) ||
    value.items.length > 500
  )
    throw Error("用药说明格式或版本不支持（最多 500 项）");
  const ids = new Set();
  for (const r of value.items) {
    if (
      !r ||
      typeof r !== "object" ||
      !["daily", "periodic"].includes(r.kind) ||
      typeof r.active !== "boolean" ||
      typeof r.id !== "string" ||
      !r.id ||
      r.id.length > 200 ||
      ids.has(r.id)
    )
      throw Error("用药说明分类、状态或编号无效");
    ids.add(r.id);
    for (const [key, max] of Object.entries({
      name: 100,
      dose: 300,
      time: 5,
      timing: 200,
      schedule: 500,
      note: 2000,
    })) {
      if (typeof r[key] !== "string" || r[key].length > max)
        throw Error("用药说明字段缺失或过长");
    }
    if (!r.name.trim() || !r.dose.trim())
      throw Error("请填写药物名称和用量说明");
    if (r.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))
      throw Error("用药时间格式无效");
    if (r.kind === "daily" && !r.time && !r.timing.trim())
      throw Error("每日用药请填写时间或服用时机");
    if (r.kind === "periodic" && !r.schedule.trim())
      throw Error("周期用药请填写周期安排");
    for (const key of ["createdAt", "updatedAt"])
      if (typeof r[key] !== "string" || !Number.isFinite(Date.parse(r[key])))
        throw Error("用药说明日期无效");
  }
  return structuredClone(value);
}
export function guideItems(data) {
  return data.settings.find((s) => s.key === GUIDE_KEY)?.value?.items || [];
}
export const guideFile = (items) => ({
  format: "family-health-medication-guide",
  version: 1,
  items,
});
export function parseGuideFile(file) {
  if (file?.format !== "family-health-medication-guide")
    throw Error("请选择用药说明 JSON 文件；完整备份请在设置中恢复");
  return validateGuide(file);
}
export function sortedGuideItems(items) {
  return [...items].sort(
    (a, b) =>
      (a.time || "99:99").localeCompare(b.time || "99:99") ||
      a.timing.localeCompare(b.timing, "zh-CN") ||
      a.createdAt.localeCompare(b.createdAt),
  );
}
