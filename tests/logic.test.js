import test from "node:test";
import assert from "node:assert/strict";
import { seriesOptions } from "../public/js/trends.js";
import {
  addDays,
  addMonths,
  daysBetween,
  datesFor,
  weekStart,
  zonedParts,
  toInstant,
} from "../public/js/dates.js";
import {
  defaults,
  monitorTasks,
  occurrences,
  validateValues,
  versionChanges,
} from "../public/js/model.js";
import {
  backupObject,
  validateBackup,
  csv,
  csvRows,
} from "../public/js/backup.js";
const day = "2026-12-11",
  zone = "Asia/Shanghai";
test("latest trend settings apply to historical versions without merging units", () => {
  const d = defaults(day, zone),
    old = d.monitoringPlanVersions[0];
  old.effectiveTo = "2026-12-10";
  const newer = {
    ...structuredClone(old),
    id: "new-version",
    effectiveFrom: "2026-12-12",
    effectiveTo: null,
    trendEnabled: false,
  };
  d.monitoringPlanVersions.push(newer);
  assert.equal(
    seriesOptions(d).some((s) => s.planId === old.planId),
    false,
  );
  newer.trendEnabled = true;
  newer.fields.find((f) => f.fieldId === "pulse").trendEnabled = false;
  assert.equal(
    seriesOptions(d).some((s) => s.planId === old.planId && s.unit === "次/分"),
    false,
  );
  newer.fields[0] = {
    ...newer.fields[0],
    fieldId: "new-pressure",
    unit: "kPa",
  };
  assert.deepEqual(
    seriesOptions(d)
      .filter((s) => s.planId === old.planId)
      .map((s) => s.unit)
      .sort(),
    ["kPa", "mmHg"],
  );
});
test("calendar months clamp without losing anchor, including leap years", () => {
  const v = {
    anchorDate: "2024-01-31",
    effectiveFrom: "2024-01-31",
    recurrence: { type: "interval_months", interval: 1 },
  };
  assert.deepEqual(datesFor(v, "2024-01-01", "2024-04-30"), [
    "2024-01-31",
    "2024-02-29",
    "2024-03-31",
    "2024-04-30",
  ]);
  assert.equal(addMonths("2025-01-31", 1), "2025-02-28");
});
test("7/14/28 days, inclusive end date and weekly days", () => {
  for (const interval of [7, 14, 28]) {
    const v = {
      anchorDate: day,
      effectiveFrom: day,
      recurrence: { type: "interval_days", interval },
      endDate: addDays(day, interval * 2),
    };
    assert.deepEqual(datesFor(v, day, addDays(day, 100)), [
      day,
      addDays(day, interval),
      addDays(day, interval * 2),
    ]);
  }
  assert.deepEqual(
    datesFor(
      {
        startDate: day,
        effectiveFrom: day,
        recurrence: { type: "weekly_days", days: [1, 5] },
      },
      day,
      "2026-12-18",
    ),
    ["2026-12-11", "2026-12-14", "2026-12-18"],
  );
});
test("timezone boundary, Monday reset and DST calendar days", () => {
  assert.equal(zonedParts(new Date("2026-12-10T16:10:00Z"), zone).date, day);
  assert.equal(weekStart("2026-12-13"), "2026-12-07");
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
  assert.equal(toInstant(day, "08:30", zone), "2026-12-11T00:30:00.000Z");
  assert.equal(
    toInstant("2026-07-01", "08:30", "America/New_York"),
    "2026-07-01T12:30:00.000Z",
  );
  assert.throws(() => toInstant("2026-03-08", "02:30", "America/New_York"));
  assert.equal(addDays("2026-03-08", 1), "2026-03-09");
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
});
test("first run has six metrics, four tasks, no sample records", () => {
  const d = defaults(day, zone),
    { tasks, quick } = monitorTasks(d, day);
  assert.equal(
    d.monitoringPlanVersions.reduce((n, v) => n + v.fields.length, 0),
    7,
  ); // BP has two values; heart rate is the sixth metric.
  assert.equal(tasks.length, 4);
  assert.equal(quick.length, 2);
  assert.equal(d.measurements.length, 0);
  assert.equal(d.medicationPlans.length, 0);
});
test("partial completion, complement, duplicates and deletion are derived", () => {
  const d = defaults(day, zone),
    task = monitorTasks(d, day).tasks[0];
  const measurement = {
    id: "m1",
    planId: task.plan.id,
    instanceKey: task.instanceKey,
    localDate: day,
    fieldValues: [{ fieldId: "systolic", value: 110 }],
  };
  d.measurements.push(measurement);
  assert.equal(monitorTasks(d, day).tasks[0].partial, true);
  assert.equal(monitorTasks(d, day).tasks[0].complete, false);
  measurement.fieldValues.push(
    { fieldId: "diastolic", value: 70 },
    { fieldId: "pulse", value: 72 },
  );
  d.measurements.push({ ...measurement, id: "m2" });
  assert.equal(monitorTasks(d, day).tasks.filter((t) => t.complete).length, 1);
  d.measurements = [];
  assert.equal(monitorTasks(d, day).tasks[0].complete, false);
});
test("weekly weight counts distinct dates; oxygen does not create a task", () => {
  const d = defaults(day, zone),
    weight = d.monitoringPlanVersions.find(
      (v) => v.fields[0].fieldId === "weight",
    );
  d.measurements = [
    {
      planId: weight.planId,
      localDate: "2026-12-07",
      fieldValues: [{ fieldId: "weight", value: 60 }],
    },
    {
      planId: weight.planId,
      localDate: "2026-12-07",
      fieldValues: [{ fieldId: "weight", value: 61 }],
    },
    {
      planId: weight.planId,
      localDate: "2026-12-10",
      fieldValues: [{ fieldId: "weight", value: 60 }],
    },
  ];
  assert.equal(
    monitorTasks(d, day).quick.find((q) => q.plan.id === weight.planId).count,
    2,
  );
  assert.equal(
    monitorTasks(d, "2026-12-14").quick.find((q) => q.plan.id === weight.planId)
      .count,
    0,
  );
});
function medData() {
  const d = defaults(day, zone);
  d.medicationPlans.push({
    id: "p",
    profileId: d.profiles[0].id,
    name: "测试药",
    active: true,
  });
  d.medicationPlanVersions.push({
    id: "v",
    planId: "p",
    profileId: d.profiles[0].id,
    nameSnapshot: "测试药",
    doseText: "虚构剂量",
    anchorDate: "2026-11-01",
    effectiveFrom: "2026-11-01",
    effectiveTo: null,
    recurrence: { type: "interval_days", interval: 14 },
    leadDays: 1,
    reminderStatus: "unset",
  });
  return d;
}
test("overdue instances persist, delayed actual date never changes original cycle", () => {
  const d = medData();
  let rows = occurrences(d, "medication", day, { windowOnly: true });
  assert.equal(rows[0].originalDate, "2026-11-01");
  assert.equal(rows.length, 3);
  const { v, ...r } = rows[0];
  d.occurrences.push({
    ...r,
    status: "completed",
    actualAt: "2026-11-05T00:00:00Z",
  });
  assert.equal(
    occurrences(d, "medication", day, { windowOnly: true })[0].scheduledDate,
    "2026-11-15",
  );
  assert.equal(
    occurrences(d, "medication", day).find(
      (o) => o.originalDate === "2026-11-29",
    ).scheduledDate,
    "2026-11-29",
  );
  d.occurrences[0].status = "pending";
  assert.equal(
    occurrences(d, "medication", day, { windowOnly: true }).length,
    3,
  );
});
test("single reschedule retains identity and pause retains old unresolved items", () => {
  const d = medData(),
    first = occurrences(d, "medication", day)[0],
    { v, ...record } = first;
  d.occurrences.push({ ...record, scheduledDate: "2027-01-01" });
  const rows = occurrences(d, "medication", day);
  assert.equal(
    rows.filter((r) => r.instanceKey === record.instanceKey).length,
    1,
  );
  assert.equal(
    rows.find((r) => r.instanceKey === record.instanceKey).scheduledDate,
    "2027-01-01",
  );
  d.medicationPlans[0].active = false;
  d.medicationPlanVersions[0].effectiveTo = day;
  assert.equal(
    occurrences(d, "medication", "2027-02-01").filter(
      (r) => r.originalDate > day,
    ).length,
    0,
  );
  assert.ok(
    occurrences(d, "medication", "2027-02-01").some(
      (r) => r.originalDate === "2026-11-15",
    ),
  );
});
test("versions close old scope without mutating history", () => {
  const d = medData(),
    before = structuredClone(d),
    v = { ...d.medicationPlanVersions[0], id: "v2", effectiveFrom: day };
  const changes = versionChanges(d, "medication", d.medicationPlans[0], v, day);
  assert.equal(changes[0].value.effectiveTo, "2026-12-11");
  assert.equal(changes[0].value.reminderStatus, "needs_review");
  assert.equal(changes.at(-1).value.effectiveFrom, "2026-12-12");
  assert.deepEqual(d, before);
});
test("numeric blanks never become zero; finite, oxygen and precision validation", () => {
  const fields = [
    { fieldId: "oxygen", label: "血氧", unit: "%", precision: 0 },
    { fieldId: "temperature", label: "体温", unit: "°C", precision: 1 },
  ];
  assert.deepEqual(
    validateValues(fields, { oxygen: "", temperature: "36.8" }).map(
      (f) => f.value,
    ),
    [36.8],
  );
  assert.throws(() => validateValues(fields, { oxygen: "101" }));
  assert.throws(() => validateValues(fields, { temperature: "Infinity" }));
  assert.throws(() => validateValues(fields, { temperature: "36.88" }));
  assert.equal(validateValues(fields, { oxygen: "0" })[0].value, 0);
});
test("complete JSON validation rejects newer format, duplicate ids, invalid dates and references", () => {
  const b = backupObject(medData());
  const restored = validateBackup(b);
  assert.equal(
    restored.medicationPlanVersions[0].reminderStatus,
    "needs_review",
  );
  assert.equal(b.data.medicationPlanVersions[0].reminderStatus, "unset");
  for (const mutate of [
    (b) => {
      b.schemaVersion = 2;
    },
    (b) => b.data.profiles.push(b.data.profiles[0]),
    (b) => {
      b.data.medicationPlanVersions[0].anchorDate = "2026-02-30";
    },
    (b) => {
      b.data.medicationPlanVersions[0].planId = "missing";
    },
    (b) => {
      b.data.medicationPlanVersions[0].recurrence.interval = 0;
    },
  ]) {
    const clone = structuredClone(b);
    mutate(clone);
    assert.throws(() => validateBackup(clone));
  }
});
test("CSV BOM, quote/newline escaping and formula injection protection", () => {
  const result = csv([["中文", 'a"b\nc', "=1+1", " +CMD", -5]]);
  assert.ok(result.startsWith("\uFEFF"));
  assert.ok(result.includes('"a""b\nc"'));
  assert.ok(result.includes('"\'=1+1"'));
  assert.ok(result.includes('"-5"'));
  assert.equal(csvRows(defaults(day, zone), "notes", "", "").length, 1);
});
