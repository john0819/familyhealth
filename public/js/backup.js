import { STORES, keyFor } from "./db.js";
import { validDate } from "./dates.js";
import {
  NOTEBOOK_KEY,
  validateNotebook,
  notebookItems,
} from "./notebook-data.js";
import {
  GUIDE_KEY,
  validateGuide,
  guideItems,
} from "./medication-guide-data.js";
export const backupObject = (data) => ({
  format: "family-health-backup",
  schemaVersion: 1,
  appVersion: "1.0.0",
  exportedAt: new Date().toISOString(),
  data,
});
const check = (ok, message) => {
  if (!ok) throw Error(`备份无效：${message}`);
};
const string = (s, max = 20000) => typeof s === "string" && s.length <= max;
export function validateBackup(b) {
  check(
    b?.format === "family-health-backup" && b.schemaVersion === 1,
    "文件格式或版本不支持",
  );
  check(
    typeof b.exportedAt === "string" &&
      Number.isFinite(Date.parse(b.exportedAt)),
    "导出日期",
  );
  const d = b.data;
  check(d && typeof d === "object", "数据缺失");
  const ids = {};
  for (const s of STORES) {
    check(Array.isArray(d[s]) && d[s].length <= 100000, `${s} 数据类型或条数`);
    ids[s] = new Set();
    for (const r of d[s]) {
      check(r && typeof r === "object" && !Array.isArray(r), s);
      const k = r[keyFor(s)];
      check(
        string(k, 200) && k.length > 0 && !ids[s].has(k),
        `${s} 重复或无效主键`,
      );
      ids[s].add(k);
    }
  }
  check(d.profiles.length === 1, "首版仅支持一个档案");
  const profile = d.profiles[0].id;
  const fieldMap = new Map();
  for (const s of STORES) {
    for (const r of d[s]) {
      if (!["settings", "profiles"].includes(s))
        check(r.profileId === profile, `${s} 档案引用`);
      for (const k of [
        "localDate",
        "originalDate",
        "scheduledDate",
        "startDate",
        "anchorDate",
        "effectiveFrom",
        "effectiveTo",
        "endDate",
      ])
        if (r[k] !== undefined && r[k] !== null && r[k] !== "")
          check(validDate(r[k]), `${s} ${k}`);
      for (const k of [
        "createdAt",
        "updatedAt",
        "measuredAt",
        "notedAt",
        "actualAt",
        "reminderConfirmedAt",
      ])
        if (r[k])
          check(string(r[k]) && Number.isFinite(Date.parse(r[k])), `${s} ${k}`);
      if (r.timeZone !== undefined) {
        try {
          check(string(r.timeZone), "时区类型");
          new Intl.DateTimeFormat("en", { timeZone: r.timeZone }).format();
        } catch {
          throw Error("备份无效：记录时区");
        }
      }
      if (r.time) check(/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time), "计划时间");
      if (s.endsWith("Plans"))
        check(
          string(r.name, 200) && r.name.trim() && typeof r.active === "boolean",
          `${s} 名称或状态`,
        );
      if (s.endsWith("PlanVersions")) {
        const plans = s.replace("PlanVersions", "Plans");
        check(ids[plans].has(r.planId), "计划引用");
        const rec = r.recurrence;
        check(
          rec &&
            [
              "once",
              "daily",
              "weekly_days",
              "weekly_target",
              "interval_days",
              "interval_months",
              "as_needed",
            ].includes(rec.type),
          "重复周期",
        );
        if (rec.type.startsWith("interval_"))
          check(
            Number.isInteger(rec.interval) &&
              rec.interval > 0 &&
              rec.interval <= 1200,
            "周期间隔",
          );
        if (rec.type === "weekly_days")
          check(
            Array.isArray(rec.days) &&
              rec.days.length &&
              rec.days.every((x) => Number.isInteger(x) && x >= 0 && x <= 6),
            "每周星期",
          );
        if (rec.type === "weekly_target")
          check(
            Number.isInteger(rec.target) &&
              rec.target > 0 &&
              rec.target <= 7 &&
              Number.isInteger(rec.min) &&
              rec.min > 0 &&
              rec.min <= rec.target,
            "每周目标",
          );
        check(
          validDate(r.effectiveFrom) && validDate(r.startDate || r.anchorDate),
          "计划日期",
        );
        if (s === "monitoringPlanVersions") {
          check(
            Array.isArray(r.fields) &&
              r.fields.length > 0 &&
              Array.isArray(r.slots) &&
              r.slots.length > 0,
            "监测字段",
          );
          check(
            new Set(r.fields.map((f) => f.fieldId)).size === r.fields.length,
            "重复字段",
          );
          for (const f of r.fields)
            check(
              string(f.fieldId, 200) &&
                string(f.label, 200) &&
                string(f.unit, 80) &&
                Number.isInteger(f.precision) &&
                f.precision >= 0 &&
                f.precision <= 6,
              "字段格式",
            );
          check(
            new Set(r.slots.map((x) => x.slotId)).size === r.slots.length &&
              r.slots.every(
                (x) => string(x.slotId, 200) && string(x.label, 200),
              ),
            "时段",
          );
          fieldMap.set(r.id, r);
        } else {
          check(
            ["once", "interval_days", "interval_months"].includes(rec.type),
            "周期计划类型",
          );
          check(
            string(r.nameSnapshot, 200) && r.nameSnapshot.trim(),
            "计划快照名称",
          );
          check(
            Number.isInteger(r.leadDays) &&
              r.leadDays >= 0 &&
              r.leadDays <= 365,
            "提前提醒天数",
          );
          check(
            ["unset", "confirmed", "needs_review"].includes(r.reminderStatus),
            "提醒状态",
          );
        }
      }
      if (s === "measurements") {
        check(
          ids.monitoringPlans.has(r.planId) &&
            ids.monitoringPlanVersions.has(r.versionId),
          "测量计划引用",
        );
        check(
          validDate(r.localDate) &&
            Number.isFinite(Date.parse(r.measuredAt)) &&
            string(r.timeZone),
          "测量时间",
        );
        check(
          Array.isArray(r.fieldValues) && r.fieldValues.length > 0,
          "测量值",
        );
        for (const f of r.fieldValues)
          check(
            string(f.fieldId, 200) &&
              string(f.label, 200) &&
              string(f.unit, 80) &&
              typeof f.value === "number" &&
              Number.isFinite(f.value) &&
              f.value >= 0,
            "数值",
          );
      }
      if (s === "notes")
        check(
          validDate(r.localDate) &&
            Number.isFinite(Date.parse(r.notedAt)) &&
            Array.isArray(r.tags) &&
            r.tags.every((t) => string(t, 100)) &&
            string(r.text) &&
            (r.tags.length || r.text.trim()),
          "身体备注",
        );
      if (s === "occurrences") {
        check(["medication", "medical"].includes(r.kind), "实例类型");
        check(
          ids[`${r.kind}Plans`].has(r.planId) &&
            ids[`${r.kind}PlanVersions`].has(r.versionId),
          "实例引用",
        );
        check(
          [
            "pending",
            "deferred",
            "booked",
            "waiting",
            "completed",
            "skipped",
            "cancelled",
          ].includes(r.status),
          "实例状态",
        );
        check(
          validDate(r.originalDate) &&
            validDate(r.scheduledDate) &&
            r.snapshot &&
            string(r.snapshot.name),
          "实例快照",
        );
      }
    }
  }
  for (const m of d.measurements) {
    const v = fieldMap.get(m.versionId);
    check(
      v.planId === m.planId &&
        m.fieldValues.every((f) =>
          v.fields.some((x) => x.fieldId === f.fieldId && x.unit === f.unit),
        ),
      "测量字段引用",
    );
    if (m.instanceKey)
      check(
        v.slots.some((s) => s.slotId === m.slotId) &&
          m.instanceKey === `monitor:${v.id}:${m.localDate}:${m.slotId}`,
        "监测实例身份",
      );
  }
  for (const o of d.occurrences)
    check(
      d[`${o.kind}PlanVersions`].some(
        (v) => v.id === o.versionId && v.planId === o.planId,
      ) && o.instanceKey === `${o.kind}:${o.versionId}:${o.originalDate}`,
      "实例身份",
    );
  const tz = d.settings.find((x) => x.key === "timezone")?.value;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz }).format();
  } catch {
    throw Error("备份时区无效");
  }
  check(typeof tz === "string", "时区缺失");
  const bi = d.settings.find((x) => x.key === "backupInterval")?.value;
  const guide = d.settings.find((x) => x.key === GUIDE_KEY);
  if (guide) validateGuide(guide.value);
  const notebook = d.settings.find((x) => x.key === NOTEBOOK_KEY);
  if (notebook) validateNotebook(notebook.value);
  check(Number.isInteger(bi) && bi >= 1 && bi <= 365, "备份间隔");
  const last = d.settings.find((x) => x.key === "lastBackupExportAt")?.value;
  if (last !== undefined)
    check(
      typeof last === "string" && Number.isFinite(Date.parse(last)),
      "上次备份日期",
    );
  // External reminders are independent of database restoration.
  const safe = structuredClone(d);
  for (const s of ["medicationPlanVersions", "medicalPlanVersions"])
    for (const v of safe[s]) {
      v.reminderStatus = "needs_review";
      v.reminderConfirmedAt = null;
    }
  return safe;
}
export function csvCell(value) {
  let s = String(value ?? "");
  if (typeof value !== "number" && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replaceAll('"', '""')}"`;
}
export const csv = (rows) =>
  "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
export function csvRows(data, category, from, to) {
  if (category === "notebook")
    return [
      ["标题", "分类", "内容", "置顶", "归档", "创建时间 UTC", "修改时间 UTC"],
      ...notebookItems(data).map((r) => [
        r.title,
        r.category,
        r.body,
        r.pinned ? "是" : "否",
        r.archived ? "是" : "否",
        r.createdAt,
        r.updatedAt,
      ]),
    ];
  if (category === "medicationGuide")
    return [
      [
        "分类",
        "药物名称",
        "每次用量",
        "具体时间",
        "服用时机",
        "周期安排",
        "特别说明",
        "是否展示",
      ],
      ...guideItems(data).map((r) => [
        r.kind === "daily" ? "每日" : "周期",
        r.name,
        r.dose,
        r.time,
        r.timing,
        r.schedule,
        r.note,
        r.active ? "是" : "否",
      ]),
    ];
  const inside = (date) => (!from || date >= from) && (!to || date <= to);
  if (category === "measurements")
    return [
      ["日期", "测量时间 UTC", "项目", "时段", "指标", "数值", "单位", "备注"],
      ...data.measurements
        .filter((m) => inside(m.localDate))
        .flatMap((m) =>
          m.fieldValues.map((f) => [
            m.localDate,
            m.measuredAt,
            data.monitoringPlanVersions.find((v) => v.id === m.versionId)
              ?.nameSnapshot || "监测",
            data.monitoringPlanVersions
              .find((v) => v.id === m.versionId)
              ?.slots.find((s) => s.slotId === m.slotId)?.label || "额外测量",
            f.label,
            f.value,
            f.unit,
            m.note,
          ]),
        ),
    ];
  if (category === "notes")
    return [
      ["日期", "时间 UTC", "标签", "身体备注"],
      ...data.notes
        .filter((n) => inside(n.localDate))
        .map((n) => [n.localDate, n.notedAt, n.tags.join("、"), n.text]),
    ];
  return [
    [
      "名称",
      "原定日期",
      "改期日期",
      "实际时间 UTC",
      "状态",
      "剂量 / 医院",
      "备注",
    ],
    ...data.occurrences
      .filter((o) => o.kind === category && inside(o.scheduledDate))
      .map((o) => [
        o.snapshot.name,
        o.originalDate,
        o.scheduledDate,
        o.actualAt || "",
        o.status,
        o.snapshot.doseText || o.snapshot.hospitalText,
        o.note || "",
      ]),
  ];
}
export function download(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
