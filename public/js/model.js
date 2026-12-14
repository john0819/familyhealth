import { STORES } from "./db.js";
import { datesFor, addDays, weekStart } from "./dates.js";
export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const settings = (data) =>
  Object.fromEntries(data.settings.map((x) => [x.key, x.value]));
export function defaults(today, timezone) {
  const data = Object.fromEntries(STORES.map((s) => [s, []]));
  const profileId = id(),
    at = now();
  data.profiles.push({
    id: profileId,
    displayName: "我的健康档案",
    createdAt: at,
  });
  data.settings = [
    { key: "timezone", value: timezone },
    { key: "backupInterval", value: 7 },
  ];
  const definitions = [
    [
      "血压与心率",
      [
        ["systolic", "高压", "mmHg", 0],
        ["diastolic", "低压", "mmHg", 0],
        ["pulse", "心率", "次/分", 0],
      ],
      { type: "daily" },
      ["早晨", "晚上"],
    ],
    [
      "血糖",
      [["glucose", "血糖", "mmol/L", 1]],
      { type: "daily" },
      ["午餐后2小时"],
    ],
    ["体温", [["temperature", "体温", "°C", 1]], { type: "daily" }, ["晚上"]],
    ["血氧", [["oxygen", "血氧", "%", 0]], { type: "as_needed" }, ["有不适时"]],
    [
      "体重",
      [["weight", "体重", "kg", 1]],
      { type: "weekly_target", min: 2, target: 3 },
      ["晨起空腹"],
    ],
  ];
  for (const [name, fields, recurrence, slots] of definitions) {
    const planId = id();
    data.monitoringPlans.push({
      id: planId,
      profileId,
      name,
      sortOrder: data.monitoringPlans.length,
      active: true,
      createdAt: at,
      updatedAt: at,
    });
    data.monitoringPlanVersions.push({
      id: id(),
      planId,
      profileId,
      nameSnapshot: name,
      fields: fields.map(([fieldId, label, unit, precision]) => ({
        fieldId,
        label,
        unit,
        precision,
      })),
      recurrence,
      slots: slots.map((label) => ({ slotId: id(), label, time: "" })),
      startDate: today,
      effectiveFrom: today,
      effectiveTo: null,
      homeVisible: true,
      trendEnabled: true,
    });
  }
  return data;
}
export function currentVersion(data, kind, planId, today) {
  return data[`${kind}PlanVersions`]
    .filter(
      (v) =>
        v.planId === planId &&
        v.effectiveFrom <= today &&
        (!v.effectiveTo || v.effectiveTo >= today),
    )
    .sort(
      (a, b) =>
        b.effectiveFrom.localeCompare(a.effectiveFrom) ||
        b.createdAt?.localeCompare(a.createdAt || "") ||
        0,
    )
    .at(0);
}
export function monitorTasks(data, today) {
  const tasks = [],
    quick = [];
  for (const plan of data.monitoringPlans.filter((p) => p.active)) {
    const v = currentVersion(data, "monitoring", plan.id, today);
    if (!v || !v.homeVisible) continue;
    if (["as_needed", "weekly_target"].includes(v.recurrence.type)) {
      const count = new Set(
        data.measurements
          .filter(
            (m) =>
              m.planId === plan.id &&
              m.localDate >= weekStart(today) &&
              m.localDate <= addDays(weekStart(today), 6) &&
              v.fields.every((f) =>
                m.fieldValues.some((x) => x.fieldId === f.fieldId),
              ),
          )
          .map((m) => m.localDate),
      ).size;
      quick.push({ plan, v, count });
      continue;
    }
    if (!datesFor(v, today, today).length) continue;
    for (const slot of v.slots) {
      const instanceKey = `monitor:${v.id}:${today}:${slot.slotId}`;
      const records = data.measurements.filter(
        (m) => m.instanceKey === instanceKey,
      );
      const complete = v.fields.every((f) =>
        records.some((m) => m.fieldValues.some((x) => x.fieldId === f.fieldId)),
      );
      tasks.push({
        plan,
        v,
        slot,
        instanceKey,
        records,
        complete,
        partial: !complete && records.length > 0,
      });
    }
  }
  const slotOrder = (t) =>
    t.slot.time
      ? `0:${t.slot.time}`
      : `1:${t.slot.label.includes("早") ? "0" : t.slot.label.includes("午") ? "1" : t.slot.label.includes("晚") ? "2" : "3"}`;
  tasks.sort((a, b) => slotOrder(a).localeCompare(slotOrder(b)));
  return { tasks, quick };
}
export function occurrences(
  data,
  kind,
  today,
  { windowOnly = false, from, to } = {},
) {
  const rows = new Map();
  for (const v of data[`${kind}PlanVersions`]) {
    const plan = data[`${kind}Plans`].find((p) => p.id === v.planId);
    if (!plan) continue;
    // Closed versions still supply unresolved instances before their closing date.
    const until = to || addDays(today, windowOnly ? v.leadDays : 365);
    for (const d of datesFor(v, from || v.effectiveFrom, until)) {
      const instanceKey = `${kind}:${v.id}:${d}`;
      rows.set(instanceKey, {
        instanceKey,
        kind,
        profileId: v.profileId,
        planId: v.planId,
        versionId: v.id,
        originalDate: d,
        scheduledDate: d,
        status: "pending",
        snapshot: {
          name: v.nameSnapshot,
          doseText: v.doseText || "",
          hospitalText: v.hospitalText || "",
          time: v.time || "",
          note: v.note || "",
          recurrence: v.recurrence,
        },
        v,
      });
    }
  }
  for (const o of data.occurrences.filter((o) => o.kind === kind))
    rows.set(o.instanceKey, {
      ...rows.get(o.instanceKey),
      ...o,
      v: data[`${kind}PlanVersions`].find((v) => v.id === o.versionId),
    });
  return [...rows.values()]
    .filter(
      (o) =>
        (!from || o.scheduledDate >= from) &&
        (!to || o.scheduledDate <= to) &&
        (!windowOnly ||
          (!["completed", "skipped", "cancelled"].includes(o.status) &&
            o.scheduledDate <= addDays(today, o.v?.leadDays || 0))),
    )
    .sort(
      (a, b) =>
        a.scheduledDate.localeCompare(b.scheduledDate) ||
        a.instanceKey.localeCompare(b.instanceKey),
    );
}
export function versionChanges(data, kind, plan, version, today) {
  // A future-plan edit must not create a second instance of a task completed today.
  const futureEdit =
    kind !== "monitoring" &&
    data[`${kind}Plans`].find((p) => p.id === plan.id)?.active;
  if (futureEdit) version = { ...version, effectiveFrom: addDays(today, 1) };
  const old = data[`${kind}PlanVersions`].filter(
    (v) => v.planId === plan.id && (!v.effectiveTo || v.effectiveTo >= today),
  );
  const changes = old.map((v) => ({
    store: `${kind}PlanVersions`,
    value: {
      ...v,
      effectiveTo: futureEdit ? today : addDays(today, -1),
      reminderStatus: "needs_review",
    },
  }));
  // Keep every operated instance and historical measurements intact. Future unoperated instances follow the new version.
  changes.push(
    { store: `${kind}Plans`, value: { ...plan, updatedAt: now() } },
    { store: `${kind}PlanVersions`, value: version },
  );
  return changes;
}
export function validateValues(fields, values) {
  const result = [];
  for (const f of fields) {
    const raw = values[f.fieldId];
    if (raw === undefined || String(raw).trim() === "") continue;
    if (!/^\d+(\.\d+)?$/.test(String(raw)) || !Number.isFinite(Number(raw)))
      throw Error(`${f.label}请输入有效数字`);
    const value = Number(raw);
    if (
      (f.fieldId === "oxygen" && (value < 0 || value > 100)) ||
      (f.fieldId !== "oxygen" && value <= 0)
    )
      throw Error(`${f.label}数值不符合格式要求`);
    if ((String(raw).split(".")[1] || "").length > f.precision)
      throw Error(`${f.label}最多保留 ${f.precision} 位小数`);
    result.push({ ...f, value });
  }
  if (!result.length) throw Error("请至少填写一项测量值");
  return result;
}
