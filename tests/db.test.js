import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {
  initialize,
  readAll,
  write,
  replaceAll,
  openDB,
  transaction,
} from "../public/js/db.js";
import { defaults } from "../public/js/model.js";
import { backupObject, validateBackup } from "../public/js/backup.js";
test("IndexedDB bootstrap is idempotent, transactions commit and rollback atomically", async () => {
  await initialize(defaults("2026-12-11", "Asia/Shanghai"));
  const initial = await readAll();
  await initialize(defaults("2026-12-12", "Asia/Shanghai"));
  assert.deepEqual(await readAll(), initial);
  await write([{ store: "settings", value: { key: "test", value: 42 } }]);
  assert.equal(
    (await readAll()).settings.find((s) => s.key === "test").value,
    42,
  );
  const before = await readAll(),
    invalid = structuredClone(before);
  invalid.profiles.push(invalid.profiles[0]);
  await assert.rejects(replaceAll(invalid));
  assert.deepEqual(await readAll(), before);
  const db = await openDB();
  await assert.rejects(
    transaction(db, ["settings"], "readwrite", (tx) => {
      tx.objectStore("settings").put({ key: "test", value: 999 });
      throw Error("simulated failure");
    }),
  );
  assert.deepEqual(await readAll(), before);
  const next = defaults("2026-12-15", "Asia/Shanghai");
  await replaceAll(next);
  const restored = await readAll();
  for (const s of Object.keys(next))
    assert.deepEqual(
      [...restored[s]].sort((a, b) =>
        JSON.stringify(a).localeCompare(JSON.stringify(b)),
      ),
      [...next[s]].sort((a, b) =>
        JSON.stringify(a).localeCompare(JSON.stringify(b)),
      ),
    );
});
test("full JSON roundtrip retains all stores, units, snapshots and record relationships", async () => {
  const date = "2026-12-11",
    at = "2026-12-11T04:00:00.000Z",
    d = defaults(date, "Asia/Shanghai"),
    profileId = d.profiles[0].id;
  const v = d.monitoringPlanVersions[0],
    slotId = v.slots[0].slotId;
  d.measurements.push({
    id: "fixture-measurement",
    profileId,
    planId: v.planId,
    versionId: v.id,
    slotId,
    instanceKey: `monitor:${v.id}:${date}:${slotId}`,
    measuredAt: at,
    localDate: date,
    timeZone: "Asia/Shanghai",
    fieldValues: v.fields.map((f, i) => ({ ...f, value: [110, 70, 72][i] })),
    note: "虚构测量，含逗号,与换行\n保留原文",
    createdAt: at,
    updatedAt: at,
  });
  d.notes.push({
    id: "fixture-note",
    profileId,
    localDate: date,
    notedAt: at,
    timeZone: "Asia/Shanghai",
    tags: ["乏力"],
    text: "虚构身体备注",
    createdAt: at,
    updatedAt: at,
  });
  d.settings.push({
    key: "notebook",
    value: {
      version: 1,
      items: [
        {
          id: "fixture-notebook",
          title: "虚构注意事项",
          body: "换行\n保留全部内容",
          category: "测试分类",
          pinned: true,
          archived: false,
          createdAt: at,
          updatedAt: at,
        },
      ],
    },
  });
  d.settings.push({
    key: "medicationGuide",
    value: {
      version: 1,
      items: [
        {
          id: "fixture-guide",
          kind: "daily",
          name: "虚构药物说明",
          dose: "测试单位与片数",
          time: "07:30",
          timing: "早餐前",
          schedule: "",
          note: "完整保留原文",
          active: true,
          createdAt: at,
          updatedAt: at,
        },
      ],
    },
  });
  for (const kind of ["medication", "medical"]) {
    const planId = `fixture-${kind}-plan`,
      versionId = `fixture-${kind}-v1`;
    d[`${kind}Plans`].push({
      id: planId,
      profileId,
      name: "虚构计划",
      active: true,
      createdAt: at,
      updatedAt: at,
    });
    d[`${kind}PlanVersions`].push({
      id: versionId,
      planId,
      profileId,
      nameSnapshot: "历史原名称",
      anchorDate: date,
      effectiveFrom: date,
      effectiveTo: null,
      recurrence: { type: "interval_days", interval: 14 },
      time: "12:00",
      leadDays: kind === "medication" ? 1 : 7,
      doseText: "虚构剂量",
      hospitalText: "虚构医院",
      reminderStatus: "needs_review",
      reminderConfirmedAt: null,
      note: "保留计划快照",
      createdAt: at,
    });
    d.occurrences.push({
      instanceKey: `${kind}:${versionId}:${date}`,
      kind,
      profileId,
      planId,
      versionId,
      originalDate: date,
      scheduledDate: date,
      status: "completed",
      actualAt: at,
      snapshot: {
        name: "历史原名称",
        doseText: "虚构剂量",
        hospitalText: "虚构医院",
        time: "12:00",
        note: "原始备注",
        recurrence: { type: "interval_days", interval: 14 },
      },
      note: "实际完成备注",
      updatedAt: at,
    });
  }
  await replaceAll(d);
  const before = await readAll();
  const encoded = JSON.stringify(backupObject(before));
  const restored = validateBackup(JSON.parse(encoded));
  await replaceAll(defaults("2026-12-12", "Asia/Shanghai"));
  await replaceAll(restored);
  assert.deepEqual(await readAll(), before);
});
