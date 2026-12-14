import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const target = "https://john0819.github.io/familyhealth/";
await mkdir(".release", { recursive: true });
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch(
  existsSync(chrome) ? { executablePath: chrome } : {},
);
const context = await browser.newContext({
  viewport: { width: 1180, height: 900 },
  timezoneId: "Asia/Shanghai",
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [],
  external = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => {
  if (new URL(r.url()).origin !== new URL(target).origin)
    external.push(r.url());
});
const report = { url: target, checkedAt: new Date().toISOString(), checks: [] };
const checked = (name) => {
  report.checks.push(name);
  console.log(`PASS ${name}`);
};
try {
  const response = await page.goto(target, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  assert.equal(response.status(), 200);
  assert.equal(new URL(page.url()).origin, new URL(target).origin);
  await page
    .getByRole("heading", { name: "今日健康监测", exact: true })
    .waitFor();
  checked("HTTPS app entry and real project subpath");
  await page
    .locator("#offline-status")
    .filter({ hasText: "离线可用" })
    .waitFor({ timeout: 60000 });
  checked("Core resources cached and service worker controlling page");
  await page.getByRole("heading", { name: "日历安排", exact: true }).waitFor();
  checked("Home calendar is present on the deployed release");
  assert.equal(
    await page.getByText("已完成 0 / 4", { exact: true }).count(),
    1,
  );
  await page
    .getByRole("button", { name: "去记录", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("高压（mmHg）").fill("110");
  await dialog.getByLabel("低压（mmHg）").fill("70");
  await dialog.getByLabel("心率（次/分）").fill("72");
  await dialog.getByRole("button", { name: "保存", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await page.getByText("已完成 1 / 4", { exact: true }).waitFor();
  checked("Fictional measurement saves transactionally in isolated profile");
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("已完成 1 / 4", { exact: true }).waitFor();
  await page.getByRole("button", { name: "＋ 添加身体备注" }).click();
  await dialog
    .getByLabel("身体感受")
    .fill("部署离线验证（虚构测试，隔离浏览器）");
  await dialog.getByRole("button", { name: "保存", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await page.getByText("今日已有 1 条", { exact: true }).waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("今日已有 1 条", { exact: true }).waitFor();
  checked(
    "Offline reload, offline note save, and persistence after second reload",
  );
  await page
    .locator("nav")
    .getByRole("link", { name: "趋势", exact: true })
    .click();
  await page.locator(".chart circle").first().waitFor();
  assert.equal(await page.locator(".chart circle").count(), 2);
  checked("Blood pressure chart renders offline with both original values");
  await page
    .locator("nav")
    .getByRole("link", { name: "记事", exact: true })
    .click();
  await page.getByRole("button", { name: "＋ 新增记事", exact: true }).click();
  await dialog
    .getByLabel("标题", { exact: true })
    .fill("正式发布验证（虚构记事）");
  await dialog
    .getByLabel("记事内容")
    .fill("隔离浏览器断网保存验证，不含真实健康数据。");
  await dialog.getByRole("button", { name: "保存", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page
    .getByRole("article", { name: "正式发布验证（虚构记事）", exact: true })
    .waitFor();
  checked(
    "Notebook saves and persists after offline reload on the public site",
  );
  await page
    .locator("nav")
    .getByRole("link", { name: "首页", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "今日健康监测", exact: true })
    .waitFor();
  await page.screenshot({ path: ".release/live-home.png", fullPage: false });
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  checked("No third-party requests or uncaught page errors");
  report.result = "passed";
} catch (e) {
  report.result = "failed";
  report.error = e.message;
  throw e;
} finally {
  await writeFile(
    ".release/live-verification.json",
    JSON.stringify(report, null, 2),
  );
  await context.close();
  await browser.close();
}
