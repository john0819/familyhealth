import test from "node:test";
import assert from "node:assert/strict";
import {
  GUIDE_KEY,
  validateGuide,
  parseGuideFile,
  guideFile,
} from "../public/js/medication-guide-data.js";
import { backupObject, validateBackup, csvRows } from "../public/js/backup.js";
import { defaults } from "../public/js/model.js";
const row = {
  id: "fictional-guide",
  kind: "daily",
  name: "虚构药物甲",
  dose: "按测试说明填写",
  time: "07:30",
  timing: "早餐前",
  schedule: "",
  note: "<b>纯文本</b>",
  active: true,
  createdAt: "2026-12-12T00:00:00Z",
  updatedAt: "2026-12-12T00:00:00Z",
};
test("guide preserves free-form dose units, daily times, conditional periodic instructions and hidden state in full backup", () => {
  const d = defaults("2026-12-12", "Asia/Shanghai");
  const items = [
    row,
    {
      ...row,
      id: "periodic",
      kind: "periodic",
      time: "",
      timing: "",
      schedule: "仅在医嘱要求时，固定周几尚待填写",
      active: false,
    },
  ];
  d.settings.push({ key: GUIDE_KEY, value: { version: 1, items } });
  const restored = validateBackup(JSON.parse(JSON.stringify(backupObject(d))));
  assert.deepEqual(restored.settings, d.settings);
  assert.deepEqual(
    parseGuideFile(JSON.parse(JSON.stringify(guideFile(items)))).items,
    items,
  );
  assert.equal(
    csvRows(d, "medicationGuide", "2099-01-01", "2099-01-02").length,
    3,
  );
  const legacy = defaults("2026-12-12", "Asia/Shanghai");
  assert.doesNotThrow(() => validateBackup(backupObject(legacy)));
});
test("invalid guide import or full backup is rejected before any database replacement", () => {
  for (const patch of [
    { dose: "" },
    { kind: "other" },
    { time: "25:00" },
    { active: "yes" },
    { note: "x".repeat(2001) },
    { updatedAt: "invalid" },
    { kind: "periodic", schedule: "" },
    { time: "", timing: "" },
  ])
    assert.throws(() =>
      validateGuide({ version: 1, items: [{ ...row, ...patch }] }),
    );
  assert.throws(() => validateGuide({ version: 1, items: [row, row] }));
  assert.throws(() =>
    parseGuideFile({ format: "unknown", version: 1, items: [] }),
  );
  const d = defaults("2026-12-12", "Asia/Shanghai");
  d.settings.push({ key: GUIDE_KEY, value: { version: 2, items: [row] } });
  assert.throws(() => validateBackup(backupObject(d)));
});
