import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-11T04:00:00Z") });
  await page.goto("./");
  await expect(
    page.getByRole("heading", { name: "今日健康监测" }),
  ).toBeVisible();
});
const dialog = (page) => page.getByRole("dialog");
async function bloodPressure(page, { partial = false } = {}) {
  await page
    .getByRole("button", { name: "去记录", exact: true })
    .first()
    .click();
  await dialog(page).getByLabel("高压（mmHg）").fill("110");
  if (!partial) {
    await dialog(page).getByLabel("低压（mmHg）").fill("70");
    await dialog(page).getByLabel("心率（次/分）").fill("72");
  }
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
}
test("first launch, partial measurement, supplement, extra measurement and reload", async ({
  page,
}) => {
  await expect(page.getByText("已完成 0 / 4", { exact: true })).toBeVisible();
  await bloodPressure(page, { partial: true });
  await expect(page.getByText("已完成 0 / 4", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "部分记录 · 补全" }).click();
  await dialog(page).getByRole("button", { name: "修改 / 补全" }).click();
  await dialog(page).getByLabel("低压（mmHg）").fill("70");
  await dialog(page).getByLabel("心率（次/分）").fill("72");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "✓ 已记录" }).click();
  await dialog(page).getByRole("button", { name: "新增一次测量" }).click();
  await dialog(page).getByLabel("高压（mmHg）").fill("112");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
});
test("measurement history, trends, data point and confirmed deletion", async ({
  page,
}) => {
  await bloodPressure(page);
  await page.getByRole("link", { name: "趋势", exact: false }).click();
  await expect(page.locator(".chart circle")).toHaveCount(2);
  await expect(page.getByRole("table")).toContainText("110 mmHg");
  await page.locator(".chart circle").first().click();
  await expect(dialog(page)).toContainText("高压 110");
  await dialog(page).getByRole("button", { name: "返回" }).click();
  await page
    .locator("nav")
    .getByRole("link", { name: "记录", exact: false })
    .click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await page.getByRole("link", { name: "首页", exact: false }).click();
  await expect(page.getByText("已完成 0 / 4", { exact: true })).toBeVisible();
});
test("notes are editable, persist and render user input as plain text", async ({
  page,
}) => {
  await page.getByRole("button", { name: "＋ 添加身体备注" }).click();
  await dialog(page)
    .getByLabel("身体感受")
    .fill("<img src=x onerror=alert(1)> 今天睡得不错");
  await dialog(page).getByLabel("睡眠不好", { exact: true }).check();
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("今日已有 1 条", { exact: true })).toBeVisible();
  await page
    .locator("nav")
    .getByRole("link", { name: "记录", exact: false })
    .click();
  await expect(
    page.getByText("<img src=x onerror=alert(1)> 今天睡得不错", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);
  await page.getByRole("button", { name: "修改", exact: true }).click();
  await dialog(page).getByLabel("身体感受").fill("已经休息");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("已经休息", { exact: true })).toBeVisible();
});
test("custom project generates task and independent trend series", async ({
  page,
}) => {
  await page.getByRole("link", { name: "设置", exact: true }).click();
  await page.getByRole("button", { name: "新增监测项目" }).click();
  await dialog(page).getByLabel("项目名称", { exact: true }).fill("测试围度");
  await dialog(page).getByLabel("指标名称", { exact: true }).fill("围度");
  await dialog(page).getByLabel("单位", { exact: true }).fill("cm");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("link", { name: "首页", exact: false }).click();
  await expect(page.getByText("已完成 0 / 5", { exact: true })).toBeVisible();
  await expect(
    page.getByText("早晨 · 测试围度", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "趋势", exact: false }).click();
  await page.getByLabel("监测指标").selectOption({ label: "测试围度 · cm" });
  await expect(
    page.getByText("这个时间范围还没有测量数据。记录后，趋势会出现在这里。"),
  ).toBeVisible();
});
async function createPlan(page, kind = "medication", date = "2026-12-11") {
  await page
    .locator("nav")
    .getByRole("link", {
      name: kind === "medication" ? "用药" : "日程",
      exact: false,
    })
    .click();
  if (kind === "medication")
    await page
      .getByRole("link", { name: "周期提醒与记录", exact: true })
      .click();
  await page
    .getByRole("button", {
      name: kind === "medication" ? "新增周期用药" : "新增医疗日程",
    })
    .click();
  await dialog(page)
    .getByLabel(kind === "medication" ? "药物名称" : "事项名称", {
      exact: true,
    })
    .fill(kind === "medication" ? "虚构测试药" : "虚构复查");
  await dialog(page).getByLabel("首次 / 新起点计划日期").fill(date);
  await dialog(page)
    .getByLabel("重复周期")
    .selectOption(kind === "medication" ? "14" : "once");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
}
test("medication completion, undo, pause and explicit resume", async ({
  page,
}) => {
  await createPlan(page);
  await page
    .getByRole("button", { name: "记录用药", exact: true })
    .first()
    .click();
  await dialog(page).getByLabel("本次状态").selectOption("completed");
  await dialog(page).getByLabel("实际完成日期").fill("2026-12-12");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    page.getByText("2026-12-25 · 还有 14 天", { exact: true }),
  ).toBeVisible();
  await page
    .getByText("查看已完成 / 跳过 / 取消的历史", { exact: true })
    .click();
  await page.getByRole("button", { name: "查看 / 撤销" }).click();
  await dialog(page).getByLabel("本次状态").selectOption("pending");
  page.once("dialog", (d) => d.accept());
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "暂停 / 结束" }).click();
  await expect(
    page.getByText("2026-12-25 · 还有 14 天", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(dialog(page).getByLabel("恢复后的首次计划日期")).toBeVisible();
  await dialog(page).getByRole("button", { name: "返回" }).click();
});
test("once medical event reschedules with same key and completion removes it", async ({
  page,
}) => {
  await createPlan(page, "medical");
  await page.getByRole("button", { name: "查看 / 记录" }).click();
  await dialog(page).getByLabel("仅本次改期 / 暂缓至").fill("2026-12-15");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("button", { name: "查看 / 记录" })).toHaveCount(
    1,
  );
  await page.getByRole("button", { name: "查看 / 记录" }).click();
  await dialog(page).getByLabel("本次状态").selectOption("completed");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    page.getByText("当前没有待处理事项。未来周期按需计算，列表展示未来一年。"),
  ).toBeVisible();
});
test("reminders stay in the app and system reminder controls are removed", async ({
  page,
}) => {
  await createPlan(page);
  await expect(page.getByRole("button", { name: /系统提醒/ })).toHaveCount(0);
  await expect(
    page.getByText("首页提前 3 天提醒 · 当天及逾期继续显示"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "记录用药", exact: true })
    .first()
    .click();
  await expect(
    dialog(page).getByRole("button", { name: /系统提醒/ }),
  ).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "返回", exact: true }).click();
  await page.getByRole("button", { name: "修改未来计划" }).click();
  await expect(dialog(page)).toContainText("关闭应用或锁屏时不响铃");
});
test("home reminders enter the configured 3-day and 7-day windows", async ({
  page,
}) => {
  await createPlan(page, "medication", "2026-12-14");
  await createPlan(page, "medical", "2026-12-18");
  await page.locator("nav").getByRole("link", { name: "首页" }).click();
  await expect(page.locator(".medication-card")).toContainText("虚构测试药");
  await expect(page.locator(".medical-card")).toContainText("虚构复查");
  await page.clock.setSystemTime(new Date("2026-12-10T04:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".medication-card")).not.toContainText(
    "虚构测试药",
  );
  await expect(page.locator(".medical-card")).not.toContainText("虚构复查");
});
test("JSON roundtrip preview, invalid import, CSV download", async ({
  page,
}) => {
  await bloodPressure(page);
  await page.getByRole("link", { name: "设置", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出完整 JSON 备份" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  await page.getByLabel("选择 JSON 备份文件").setInputFiles(path);
  await expect(dialog(page)).toContainText("1 条测量");
  page.once("dialog", (d) => d.accept());
  await dialog(page).getByRole("button", { name: "完整替换并恢复" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.getByLabel("选择 JSON 备份文件").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"schemaVersion":99}'),
  });
  await expect(page.getByRole("status")).toContainText("备份无效");
  await page.getByRole("button", { name: "导出 CSV", exact: true }).click();
  const csvPromise = page.waitForEvent("download");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  expect((await csvPromise).suggestedFilename()).toContain(".csv");
  await page.getByRole("link", { name: "首页", exact: false }).click();
  await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
});
test("offline reload under project subpath keeps data and permits writes", async ({
  page,
  context,
}) => {
  await bloodPressure(page);
  await expect(page.locator("#offline-status")).toContainText("离线可用", {
    timeout: 15000,
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "＋ 添加身体备注" }).click();
  await dialog(page).getByLabel("身体感受").fill("离线记录测试");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  // The save handler closes the dialog only after the IndexedDB transaction commits.
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText("今日已有 1 条", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("今日已有 1 条", { exact: true })).toBeVisible();
});
test("failed database transaction keeps form values and does not claim success", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "去记录", exact: true })
    .first()
    .click();
  await dialog(page).getByLabel("高压（mmHg）").fill("110");
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (stores, mode, ...args) {
      if (mode === "readwrite")
        throw new DOMException("存储空间不足", "QuotaExceededError");
      return original.call(this, stores, mode, ...args);
    };
  });
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("存储空间不足");
  await expect(dialog(page).getByLabel("高压（mmHg）")).toHaveValue("110");
  await expect(page.getByText("已完成 0 / 4", { exact: true })).toBeVisible();
});
test("foreground date change resets daily completion", async ({ page }) => {
  await bloodPressure(page);
  await page.clock.setSystemTime(new Date("2026-12-12T00:10:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("已完成 0 / 4", { exact: true })).toBeVisible();
});
test("iPad portrait and phone layouts have no horizontal overflow; runtime stays local", async ({
  page,
}) => {
  const external = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4173")) external.push(r.url());
  });
  for (const width of [1180, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      "home",
      "records",
      "trends",
      "medication",
      "medical",
      "settings",
    ]) {
      await page.goto(`./#${route}`);
      await expect(page.locator("main h1")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
  expect(external).toEqual([]);
});
test("concurrent tabs completing the same instance produce one stored occurrence", async ({
  page,
  context,
}) => {
  await createPlan(page);
  const other = await context.newPage();
  await other.goto("./#medication-reminders");
  await expect(
    other.getByRole("heading", { name: "安心用药", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "记录用药", exact: true })
    .first()
    .click();
  await other
    .getByRole("button", { name: "记录用药", exact: true })
    .first()
    .click();
  for (const tab of [page, other]) {
    await dialog(tab).getByLabel("本次状态").selectOption("completed");
    await dialog(tab)
      .getByRole("button", { name: "保存", exact: true })
      .click();
  }
  expect(
    await page.evaluate(async () => {
      const { readAll } = await import("./js/db.js");
      return (await readAll()).occurrences.length;
    }),
  ).toBe(1);
});
test("initial offline setup keeps the current page open", async ({
  browser,
}) => {
  const context = await browser.newContext();
  try {
    await context.addInitScript(() =>
      sessionStorage.setItem(
        "testPageLoads",
        String(Number(sessionStorage.getItem("testPageLoads") || 0) + 1),
      ),
    );
    const fresh = await context.newPage();
    await fresh.goto("http://127.0.0.1:4173/family-health/");
    await expect(fresh.locator("#offline-status")).toContainText("离线可用");
    expect(
      await fresh.evaluate(() => sessionStorage.getItem("testPageLoads")),
    ).toBe("1");
  } finally {
    await context.close();
  }
});
test("new service worker waits for explicit update and preserves IndexedDB", async ({
  page,
}) => {
  await bloodPressure(page);
  await addNotebook(page, "更新前的虚构记事", "更新时应完整保留这篇内容");
  const before = await page.evaluate(async () =>
    (await import("./js/db.js")).readAll(),
  );
  await expect(page.locator("#offline-status")).toContainText("离线可用");
  await page.getByRole("link", { name: "设置", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "保存输入后更新程序", exact: true }),
  ).toHaveCount(0);
  const path = "public/sw.js",
    original = await readFile(path, "utf8");
  try {
    await writeFile(
      path,
      original.replace(
        /const RELEASE = "[^"]+";/,
        'const RELEASE = "test-update";',
      ),
    );
    await page
      .getByRole("button", { name: "检查离线与更新状态", exact: true })
      .click();
    await expect(page.locator("#offline-status")).toContainText("有新版本", {
      timeout: 15000,
    });
    // Stay on Settings: installation must insert the button without navigating away.
    await expect(
      page.getByRole("button", { name: "保存输入后更新程序", exact: true }),
    ).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await Promise.all([
      page.waitForEvent("load"),
      page.getByRole("button", { name: "保存输入后更新程序" }).click(),
    ]);
    await page.locator("nav").getByRole("link", { name: "首页" }).click();
    await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(async () => (await import("./js/db.js")).readAll()),
    ).toEqual(before);
  } finally {
    await writeFile(path, original);
  }
});
test("visual review artifacts for desktop and portrait", async ({
  page,
  browser,
}) => {
  await bloodPressure(page);
  await page.clock.runFor(6500);
  await page.screenshot({
    path: "test-results/visual-desktop.png",
    fullPage: false,
  });
  const portrait = await browser.newContext({
    viewport: { width: 768, height: 1024 },
    timezoneId: "Asia/Shanghai",
  });
  try {
    const portraitPage = await portrait.newPage();
    await portraitPage.goto("http://127.0.0.1:4173/family-health/");
    await expect(
      portraitPage.getByRole("heading", { name: "今日健康监测" }),
    ).toBeVisible();
    await expect(portraitPage.locator("#offline-status")).toContainText(
      "离线可用",
    );
    await portraitPage.screenshot({
      path: "test-results/visual-ipad-fresh.png",
      fullPage: false,
    });
  } finally {
    await portrait.close();
  }
});
test("failed service worker installation leaves old offline release usable", async ({
  page,
  context,
}) => {
  await bloodPressure(page);
  await expect(page.locator("#offline-status")).toContainText("离线可用");
  const path = "public/sw.js",
    original = await readFile(path, "utf8");
  try {
    // Append a missing asset to the new release without touching the old cache.
    await writeFile(
      path,
      original
        .replace(/const RELEASE = "[^"]+";/, 'const RELEASE = "test-failed";')
        .replace(
          /self\.addEventListener\((['"])install\1/,
          "ASSETS.push('./missing-for-install-test.js');\n$&",
        ),
    );
    const state = await page.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration();
      await r.update();
      const w = r.installing;
      if (!w) return "not-installing";
      if (w.state === "redundant") return w.state;
      return new Promise((resolve) => {
        w.addEventListener("statechange", () => {
          if (w.state === "redundant") resolve(w.state);
        });
      });
    });
    expect(state).toBe("redundant");
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
  } finally {
    await writeFile(path, original);
  }
});

test("medication instructions import preview, customization, offline persistence and separate reminders", async ({
  page,
  context,
}) => {
  await page.getByRole("link", { name: "查看每日与周期用药说明" }).click();
  await expect(
    page.getByRole("heading", { name: "每日用药", exact: true }),
  ).toBeVisible();
  const at = "2026-12-12T00:00:00Z";
  const rows = [
    {
      id: "guide-fixture",
      kind: "daily",
      name: "虚构药物甲",
      dose: "测试用量，保留单位",
      time: "07:30",
      timing: "早餐前",
      schedule: "",
      note: "<img src=x onerror=alert(1)>",
      active: true,
      createdAt: at,
      updatedAt: at,
    },
    {
      id: "periodic-fixture",
      kind: "periodic",
      name: "虚构周期药",
      dose: "测试规格",
      time: "",
      timing: "",
      schedule: "每周一天，待核对星期",
      note: "条件安排，仅用于测试",
      active: true,
      createdAt: at,
      updatedAt: at,
    },
  ];
  const payload = {
    format: "family-health-medication-guide",
    version: 1,
    items: rows,
  };
  await page.getByLabel("选择用药说明文件").setInputFiles({
    name: "instructions.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload)),
  });
  await expect(dialog(page)).toContainText("核对导入的用药说明");
  await expect(page.locator("main .guide-item")).toHaveCount(0);
  await dialog(page).getByLabel("我已按现行医嘱核对，确认导入这些说明").check();
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator("main .guide-item")).toHaveCount(2);
  await expect(page.locator("main img")).toHaveCount(0);
  await expect(page.getByText("07:30 · 早餐前", { exact: true })).toBeVisible();
  const exported = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出用药说明", exact: true }).click();
  const exportedData = JSON.parse(
    await readFile(await (await exported).path(), "utf8"),
  );
  expect(exportedData.items).toEqual(rows);
  await page.getByLabel("选择用药说明文件").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ ...payload, items: [rows[0], rows[0]] }),
    ),
  });
  await expect(page.getByRole("status")).toContainText(
    "用药说明分类、状态或编号无效",
  );
  await expect(page.locator("main .guide-item")).toHaveCount(2);
  for (const width of [1180, 768, 390]) {
    await page.setViewportSize({ width, height: 1024 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/guide-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1180, height: 900 });
  const item = page.getByRole("article", {
    name: "虚构药物甲用药说明",
    exact: true,
  });
  await item.locator("summary").click();
  await item.getByRole("button", { name: "修改说明" }).click();
  await dialog(page)
    .getByLabel("每次用量（保留单位与片数）")
    .fill("修改后的虚构用量");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(
    page.getByText("修改后的虚构用量", { exact: true }),
  ).toBeVisible();
  await page
    .locator("#offline-status")
    .filter({ hasText: "离线可用" })
    .waitFor();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByText("修改后的虚构用量", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "周期提醒与记录", exact: true }).click();
  await expect(
    page.getByText("还没有特殊周期用药计划，请按医嘱添加。", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "用药说明", exact: true }).click();
  await page
    .getByRole("button", { name: "＋ 新增每日用药", exact: true })
    .click();
  await dialog(page).getByLabel("药物名称", { exact: true }).fill("新增虚构药");
  await dialog(page).getByLabel("每次用量（保留单位与片数）").fill("测试填写");
  await dialog(page).getByLabel("服用时机", { exact: true }).fill("晚餐后");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  const added = page.getByRole("article", {
    name: "新增虚构药用药说明",
    exact: true,
  });
  await added.locator("summary").click();
  await added.getByRole("button", { name: "隐藏", exact: true }).click();
  await expect(page.getByText("已隐藏的说明（1）")).toBeVisible();
  await page.getByText("已隐藏的说明（1）").click();
  await added.locator("summary").click();
  await added.getByRole("button", { name: "重新展示" }).click();
  await expect(page.getByText("已隐藏的说明（1）")).toHaveCount(0);
  await added.locator("summary").click();
  page.once("dialog", (d) => d.accept());
  await added.getByRole("button", { name: "删除说明" }).click();
  await expect(added).toHaveCount(0);
});

async function addNotebook(
  page,
  title = "虚构就诊准备",
  body = "带上检查单\n核对用药注意事项 <img src=x onerror=alert(1)>",
) {
  await page
    .locator("nav")
    .getByRole("link", { name: "记事", exact: true })
    .click();
  await page.getByRole("button", { name: "＋ 新增记事", exact: true }).click();
  await dialog(page).getByLabel("标题", { exact: true }).fill(title);
  await dialog(page).getByLabel("分类（可自定义）").fill("就诊准备");
  await dialog(page).getByLabel("记事内容").fill(body);
  await dialog(page).getByLabel("置顶，方便经常查看").check();
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
}
test("home calendar marks both plan kinds, follows rescheduling and browses months offline", async ({
  page,
  context,
}) => {
  await createPlan(page, "medication", "2026-12-14");
  await createPlan(page, "medical", "2026-12-14");
  await page
    .locator("nav")
    .getByRole("link", { name: "首页", exact: true })
    .click();
  const calendar = page.getByRole("region", { name: "日历安排", exact: true });
  const marked = calendar.getByRole("button", {
    name: "2026-12-14，2 项安排",
    exact: true,
  });
  await expect(marked.locator(".calendar-chip")).toHaveCount(2);
  await expect(marked).toContainText("检查");
  await expect(marked).toContainText("用药");
  await expect(marked.locator(".calendar-chip-name")).toContainText([
    "虚构测试药",
    "虚构复查",
  ]);
  await marked.click();
  await expect(dialog(page)).toContainText("12月14日的安排");
  await expect(dialog(page)).toContainText("虚构复查");
  await expect(dialog(page)).toContainText("虚构测试药");
  await expect(dialog(page)).not.toContainText("null");
  await expect(
    dialog(page).getByRole("button", { name: "保存", exact: true }),
  ).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "返回", exact: true }).click();
  await page
    .locator("nav")
    .getByRole("link", { name: "日程", exact: true })
    .click();
  await page.getByRole("button", { name: "查看 / 记录", exact: true }).click();
  await dialog(page).getByLabel("仅本次改期 / 暂缓至").fill("2026-12-16");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page
    .locator("nav")
    .getByRole("link", { name: "首页", exact: true })
    .click();
  await expect(
    calendar.getByRole("button", { name: "2026-12-14，1 项安排", exact: true }),
  ).toBeVisible();
  await calendar
    .getByRole("button", { name: "2026-12-16，1 项安排", exact: true })
    .click();
  await expect(dialog(page)).toContainText("虚构复查");
  await dialog(page).getByRole("button", { name: "返回", exact: true }).click();
  for (const width of [1180, 768, 390]) {
    await page.setViewportSize({ width, height: 1024 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await calendar.screenshot({ path: `test-results/calendar-${width}.png` });
  }
  await context.setOffline(true);
  await calendar.getByRole("button", { name: "下个月", exact: true }).click();
  await expect(calendar.locator(".calendar-month")).toHaveText("2027年1月");
  await expect(
    calendar.getByRole("button", { name: "2027-01-11，1 项安排", exact: true }),
  ).toBeVisible();
  await calendar.getByRole("button", { name: "回到今天", exact: true }).click();
  await expect(
    calendar.getByRole("button", {
      name: "2026-12-11 今天，无安排",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await createPlan(page, "medical", "2026-12-14");
  await createPlan(page, "medical", "2026-12-14");
  await page
    .locator("nav")
    .getByRole("link", { name: "首页", exact: true })
    .click();
  const busyDay = calendar.getByRole("button", {
    name: "2026-12-14，3 项安排",
    exact: true,
  });
  await expect(busyDay.locator(".calendar-chip")).toHaveCount(2);
  await expect(busyDay.locator(".calendar-more")).toHaveText("+1项");
  await expect(busyDay.locator(".calendar-chip.medical")).toBeVisible();
  await expect(busyDay.locator(".calendar-chip.medication")).toBeVisible();
  await busyDay.click();
  await expect(dialog(page).locator(".calendar-event")).toHaveCount(3);
  await dialog(page).getByRole("button", { name: "返回", exact: true }).click();
});
test("notebook custom text, search, offline editing, archive and complete backup restore", async ({
  page,
  context,
}) => {
  await addNotebook(page);
  const note = page.getByRole("article", { name: "虚构就诊准备", exact: true });
  await expect(note).toContainText("带上检查单");
  await expect(page.locator("main img")).toHaveCount(0);
  await page.getByLabel("搜索记事").fill("没有这样的词");
  await expect(note).toHaveCount(0);
  await page.getByLabel("搜索记事").fill("核对用药");
  await expect(note).toBeVisible();
  await note.getByRole("button", { name: "查看全文", exact: true }).click();
  await expect(dialog(page)).toContainText(
    "核对用药注意事项 <img src=x onerror=alert(1)>",
  );
  await dialog(page).getByRole("button", { name: "返回", exact: true }).click();
  await page
    .locator("#offline-status")
    .filter({ hasText: "离线可用" })
    .waitFor();
  await context.setOffline(true);
  await page.reload();
  await expect(note).toContainText("带上检查单");
  await note.getByRole("button", { name: "修改记事", exact: true }).click();
  await dialog(page)
    .getByLabel("记事内容")
    .fill("离线修改后仍然保留\n第二行内容");
  await dialog(page).getByRole("button", { name: "保存", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.reload();
  await expect(note).toContainText("离线修改后仍然保留");
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 1024 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/notebook-${width}.png`,
      fullPage: true,
    });
  }
  await page
    .locator("nav")
    .getByRole("link", { name: "首页", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "虚构就诊准备 置顶", exact: true }),
  ).toBeVisible();
  await page
    .locator("nav")
    .getByRole("link", { name: "记事", exact: true })
    .click();
  await note.locator("summary").click();
  await note.getByRole("button", { name: "归档", exact: true }).click();
  await expect(note).toHaveCount(0);
  await page.getByLabel("查看范围").selectOption("archived");
  await note.locator("summary").click();
  await note.getByRole("button", { name: "恢复到使用中" }).click();
  await expect(note).toBeVisible();
  await page.getByRole("link", { name: "设置", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出完整 JSON 备份" }).click();
  const path = await (await pending).path();
  const backup = JSON.parse(await readFile(path, "utf8"));
  expect(
    backup.data.settings.find((s) => s.key === "notebook").value.items[0].body,
  ).toBe("离线修改后仍然保留\n第二行内容");
  await page.getByLabel("选择 JSON 备份文件").setInputFiles(path);
  await expect(dialog(page)).toContainText("1 篇记事");
  page.once("dialog", (d) => d.accept());
  await dialog(page).getByRole("button", { name: "完整替换并恢复" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page
    .locator("nav")
    .getByRole("link", { name: "记事", exact: true })
    .click();
  await expect(note).toContainText("离线修改后仍然保留");
  await note.locator("summary").click();
  page.once("dialog", (d) => d.accept());
  await note.getByRole("button", { name: "删除记事" }).click();
  await expect(note).toHaveCount(0);
});

test("failed update check preserves the offline app and data in the current entry", async ({
  page,
  context,
}) => {
  await bloodPressure(page);
  await page.getByRole("link", { name: "设置", exact: true }).click();
  await expect(
    page.getByText(/当前入口：浏览器网页 · 本入口已保存 1 条测量/),
  ).toBeVisible();
  await expect(page.locator("#offline-status")).toContainText("离线可用");
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "检查离线与更新状态", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("暂时无法检查新版本");
  await expect(page.locator("#offline-status")).toContainText("离线可用");
  await page
    .locator("nav")
    .getByRole("link", { name: "首页", exact: true })
    .click();
  await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("已完成 1 / 4", { exact: true })).toBeVisible();
});
