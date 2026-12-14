import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../public/js/model.js";
import {
  calendarEvents,
  monthRange,
  monthCells,
} from "../public/js/calendar-data.js";
import {
  validateNotebook,
  filterNotebook,
} from "../public/js/notebook-data.js";
import { backupObject, validateBackup, csvRows } from "../public/js/backup.js";
function fixture() {
  const d = defaults("2026-12-14", "Asia/Shanghai");
  for (const kind of ["medical", "medication"]) {
    d[`${kind}Plans`].push({
      id: kind,
      profileId: d.profiles[0].id,
      name: "虚构计划",
      active: true,
    });
    d[`${kind}PlanVersions`].push({
      id: `${kind}-v`,
      planId: kind,
      profileId: d.profiles[0].id,
      nameSnapshot: "虚构计划",
      effectiveFrom: "2026-12-01",
      anchorDate: "2026-12-01",
      recurrence: { type: "interval_days", interval: 14 },
      leadDays: 0,
      type: "check",
    });
  }
  return d;
}
test("month calendar covers leap days and long-term recurrence without reminder-window limits", () => {
  assert.deepEqual(monthRange("2028-02"), {
    first: "2028-02-01",
    last: "2028-02-29",
  });
  assert.equal(monthCells("2026-12").length, 42);
  assert.equal(monthCells("2026-12")[0], "2026-11-30");
  const d = fixture(),
    before = structuredClone(d);
  assert.equal(calendarEvents(d, "2026-12", "2026-12-14").length, 6);
  assert.ok(calendarEvents(d, "2028-12", "2026-12-14").length > 0);
  assert.deepEqual(d, before);
});
test("calendar overlays saved reschedules once, includes moved-in dates, excludes cancellations, and honors closed versions", () => {
  const d = fixture(),
    v = d.medicalPlanVersions[0];
  const saved = (date, to, status = "pending") => ({
    instanceKey: `medical:${v.id}:${date}`,
    kind: "medical",
    planId: "medical",
    versionId: v.id,
    originalDate: date,
    scheduledDate: to,
    status,
    snapshot: { name: "改期检查", time: "" },
  });
  d.occurrences.push(
    saved("2026-12-15", "2027-01-04"),
    saved("2026-11-17", "2026-12-20", "completed"),
    saved("2026-12-29", "2026-12-29", "cancelled"),
  );
  const december = calendarEvents(d, "2026-12", "2026-12-14").filter(
    (o) => o.kind === "medical",
  );
  assert.deepEqual(
    december.map((o) => o.scheduledDate),
    ["2026-12-01", "2026-12-20"],
  );
  assert.equal(
    calendarEvents(d, "2027-01", "2026-12-14").filter(
      (o) => o.instanceKey === "medical:medical-v:2026-12-15",
    ).length,
    1,
  );
  v.effectiveTo = "2026-12-10";
  d.medicalPlans[0].active = false;
  assert.deepEqual(
    calendarEvents(d, "2026-12", "2026-12-14")
      .filter((o) => o.kind === "medical")
      .map((o) => o.scheduledDate),
    ["2026-12-01", "2026-12-20"],
  );
});
const note = {
  id: "fictional-note",
  title: "虚构注意事项",
  body: "第一行\n第二行，保留原文 <b>不执行</b>",
  category: "自定义分类",
  pinned: true,
  archived: false,
  createdAt: "2026-12-14T00:00:00Z",
  updatedAt: "2026-12-14T01:00:00Z",
};
test("notebook backup is optional in legacy files, validated in new files and exported without loss", () => {
  const d = defaults("2026-12-14", "Asia/Shanghai");
  assert.doesNotThrow(() => validateBackup(backupObject(d)));
  d.settings.push({ key: "notebook", value: { version: 1, items: [note] } });
  assert.deepEqual(
    validateBackup(JSON.parse(JSON.stringify(backupObject(d)))).settings,
    d.settings,
  );
  assert.equal(
    csvRows(d, "notebook", "2099-01-01", "2099-01-02")[1][2],
    note.body,
  );
  for (const patch of [
    { title: "" },
    { body: "" },
    { category: "x".repeat(41) },
    { pinned: "yes" },
    { archived: 1 },
    { updatedAt: "invalid" },
  ])
    assert.throws(() =>
      validateNotebook({ version: 1, items: [{ ...note, ...patch }] }),
    );
  assert.throws(() => validateNotebook({ version: 1, items: [note, note] }));
  d.settings.at(-1).value.version = 2;
  assert.throws(() => validateBackup(backupObject(d)));
});
test("notebook searches full text and categories, pins first, and separates archived notes", () => {
  const rows = [
    { ...note, id: "newer", pinned: false, updatedAt: "2026-12-15T00:00:00Z" },
    note,
    { ...note, id: "archived", archived: true },
  ];
  assert.deepEqual(
    filterNotebook(rows).map((x) => x.id),
    ["fictional-note", "newer"],
  );
  assert.equal(filterNotebook(rows, "第二行", "自定义分类").length, 2);
  assert.equal(filterNotebook(rows, "不存在").length, 0);
  assert.deepEqual(
    filterNotebook(rows, "", "", true).map((x) => x.id),
    ["archived"],
  );
});
