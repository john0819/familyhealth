import {
  el,
  button,
  field,
  select,
  modal,
  section,
  empty,
  pill,
  toast,
  icon,
} from "./ui.js";
import { initialize, readAll, write, replaceAll } from "./db.js";
import {
  defaults,
  settings,
  monitorTasks,
  occurrences,
  currentVersion,
} from "./model.js";
import { zonedParts, daysBetween, relativeDay, addDays } from "./dates.js";
import {
  measurementForm,
  openTask,
  noteForm,
  recordsPage,
  monitoringSettings,
} from "./monitoring.js";
import { plansPage, occurrenceRow } from "./plans.js";
import { trendsPage } from "./trends.js";
import { medicationGuidePage } from "./medication-guide.js";
import { guideItems } from "./medication-guide-data.js";
import { calendarCard } from "./calendar.js";
import { notebookPage, notebookCard } from "./notebook.js";
import { notebookItems } from "./notebook-data.js";
import {
  backupObject,
  validateBackup,
  csv,
  csvRows,
  download,
} from "./backup.js";
const APP_RELEASE = "1.0.0-12";
const main = document.getElementById("main");
for (const link of document.querySelectorAll("[data-icon]"))
  link.prepend(icon(link.dataset.icon, 22));
let offlineReady = false,
  waitingWorker = null,
  updateRequested = false;
let offlineRegistration = null,
  registrationPromise = null;
const channel =
  "BroadcastChannel" in window
    ? new BroadcastChannel("family-health-changes")
    : null;
const ctx = {
  data: null,
  profile: () => ctx.data.profiles[0].id,
  zone: () => settings(ctx.data).timezone,
  local: () => zonedParts(new Date(), ctx.zone()),
  today: () => ctx.local().date,
  commit: async (changes) => {
    await write(changes);
    await refresh();
    channel?.postMessage("changed");
    toast("已保存到本机");
  },
};
function title(text, subtitle, action) {
  return el(
    "div",
    { class: "page-title" },
    el(
      "div",
      {},
      el("p", { class: "eyebrow" }, "每一天，好好生活"),
      el("h1", {}, text),
      subtitle ? el("p", { class: "muted" }, subtitle) : null,
    ),
    action,
  );
}
function dashboard() {
  const { tasks, quick } = monitorTasks(ctx.data, ctx.today()),
    done = tasks.filter((t) => t.complete).length;
  const monitoring = section(
    "今日健康监测",
    el(
      "div",
      { class: "monitoring-progress" },
      pill(`已完成 ${done} / ${tasks.length}`),
      el(
        "span",
        { class: "muted" },
        done === tasks.length && tasks.length
          ? "今天的日常记录已完成"
          : "按自己的节奏，慢慢来",
      ),
    ),
    el("progress", {
      class: "progress",
      value: done,
      max: Math.max(tasks.length, 1),
      "aria-label": `今日已完成 ${done} 项，共 ${tasks.length} 项`,
    }),
  );
  for (const task of tasks)
    monitoring.append(
      el(
        "div",
        { class: `row task-row${task.complete ? " is-complete" : ""}` },
        el(
          "span",
          {
            class: `task-icon ${task.slot.label.includes("晚") ? "evening" : ""}`,
          },
          icon(
            task.complete
              ? "check"
              : task.slot.label.includes("晚")
                ? "moon"
                : "sun",
            22,
          ),
        ),
        el(
          "div",
          { class: "row-copy" },
          el("strong", {}, `${task.slot.label} · ${task.plan.name}`),
          task.records.length
            ? el(
                "p",
                { class: "muted" },
                task.records
                  .flatMap((m) =>
                    m.fieldValues.map((f) => `${f.label} ${f.value}`),
                  )
                  .join(" · "),
              )
            : el(
                "p",
                { class: "muted" },
                task.partial
                  ? "已记录部分数值，可以继续补全"
                  : "方便的时候，记一下就好",
              ),
        ),
        button(
          task.complete
            ? "✓ 已记录"
            : task.partial
              ? "部分记录 · 补全"
              : "去记录",
          () => openTask(ctx, task),
          task.complete ? "secondary" : "primary",
        ),
      ),
    );
  if (!tasks.length)
    monitoring.append(empty("今天没有固定监测任务，可在设置中管理项目。"));
  monitoring.append(
    el(
      "div",
      { class: "quick-actions" },
      ...quick.map((q) =>
        button(
          `记录${q.plan.name}${q.v.recurrence.type === "weekly_target" ? ` · 本周 ${q.count}/${q.v.recurrence.target}${q.count >= q.v.recurrence.min ? "（已达最低目标）" : ""}` : ""}`,
          () => measurementForm(ctx, q.plan, q.v),
        ),
      ),
    ),
  );
  monitoring.classList.add("monitoring-card");
  monitoring
    .querySelector("h2")
    .prepend(el("span", { class: "section-icon" }, icon("heart", 22)));
  monitoring.append(
    el(
      "p",
      { class: "footnote" },
      "血氧按需记录 · 体重按周计次，频率可在设置中调整",
    ),
  );
  const reminderCard = (kind, label, blank) => {
    const rows = occurrences(ctx.data, kind, ctx.today(), { windowOnly: true }),
      card = section(label);
    card.classList.add(`${kind}-card`);
    card.querySelector("h2").prepend(
      el(
        "span",
        {
          class: "section-icon",
        },
        icon(kind, 22),
      ),
    );
    card.append(
      el(
        "p",
        { class: "card-caption" },
        `首页内提醒 · 默认提前 ${kind === "medication" ? 3 : 7} 天，按每项计划设置`,
      ),
    );
    if (!rows.length)
      card.append(
        el(
          "div",
          { class: "reminder-empty" },
          el("span", { class: "empty-check" }, icon("check", 18)),
          el(
            "div",
            {},
            el("p", {}, blank),
            el(
              "span",
              {},
              kind === "medication"
                ? "需要留意的日子，会在这里显示"
                : "下一次安排，会提前告诉你",
            ),
          ),
        ),
      );
    for (const o of rows.slice(0, 4)) card.append(occurrenceRow(ctx, o));
    if (rows.length > 4)
      card.append(
        el(
          "a",
          {
            href: kind === "medication" ? "#medication-reminders" : `#${kind}`,
            class: "button quiet",
          },
          `还有 ${rows.length - 4} 项，查看全部`,
        ),
      );
    return card;
  };
  const count = ctx.data.notes.filter(
      (n) => n.localDate === ctx.today(),
    ).length,
    notes = section(
      "身体备注",
      el("p", { class: "muted" }, "记下今天的身体感受，也可以用系统听写。"),
      el(
        "div",
        { class: "row" },
        el("span", { class: "muted" }, `今日已有 ${count} 条`),
        button("＋ 添加身体备注", () => noteForm(ctx)),
      ),
    );
  notes.classList.add("notes-card");
  notes
    .querySelector("h2")
    .prepend(el("span", { class: "section-icon" }, icon("notes", 22)));
  const date = new Intl.DateTimeFormat("zh-CN", {
    timeZone: ctx.zone(),
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
  return el(
    "div",
    {},
    el(
      "div",
      { class: "welcome" },
      el(
        "div",
        { class: "welcome-copy" },
        el("p", { class: "welcome-date" }, icon("sun", 18), date),
        el("h1", {}, "今天，也好好照顾自己"),
        el("p", { class: "welcome-subtitle" }, "记录一点日常，安心多一点。"),
      ),
      el(
        "div",
        { class: "welcome-art", "aria-hidden": "true" },
        el(
          "div",
          { class: "sunshine" },
          el("span", { class: "sun-eye left" }),
          el("span", { class: "sun-eye right" }),
          el("span", { class: "sun-smile" }),
        ),
        el("span", { class: "welcome-cloud" }),
      ),
    ),
    calendarCard(ctx),
    el(
      "div",
      { class: "grid dashboard-grid" },
      monitoring,
      el(
        "div",
        { class: "stack" },
        reminderCard("medication", "周期用药提醒", "今天没有到期用药"),
        el(
          "a",
          { class: "button secondary", href: "#medication" },
          icon("medication", 22),
          "查看每日与周期用药说明",
        ),
        reminderCard("medical", "医疗日程提醒", "近期没有医院日程"),
        notes,
        notebookCard(ctx),
      ),
    ),
    backupDue()
      ? el(
          "a",
          { class: "backup-nudge", href: "#settings" },
          icon("backup", 19),
          el(
            "span",
            {},
            "给记录留一份安心备份",
            el("small", {}, "导出到「文件」，也可以另存到家人的设备"),
          ),
          icon("arrow", 20),
        )
      : null,
  );
}
function backupDue() {
  const s = settings(ctx.data);
  return (
    !s.lastBackupExportAt ||
    daysBetween(
      zonedParts(new Date(s.lastBackupExportAt), ctx.zone()).date,
      ctx.today(),
    ) >= s.backupInterval
  );
}
async function exportBackup() {
  const data = await readAll(),
    stamp = ctx.local(),
    filename = `family-health-backup-${stamp.date.replaceAll("-", "")}-${stamp.time.replace(":", "")}.json`;
  if (
    !confirm(
      "备份包含个人健康数据，文件未加密。请保存到可信位置，并另存到其他设备。继续导出？",
    )
  )
    return;
  download(
    JSON.stringify(backupObject(data), null, 2),
    filename,
    "application/json",
  );
  await ctx.commit([
    {
      store: "settings",
      value: { key: "lastBackupExportAt", value: new Date().toISOString() },
    },
  ]);
  toast("已生成备份文件，请确认文件已保存；下载不等于异地备份");
}
async function importBackup(file) {
  if (!file) return;
  if (file.size > 50 * 1024 * 1024)
    throw Error("文件超过 50 MB，请检查是否为健康备份");
  let b;
  try {
    b = JSON.parse(await file.text());
  } catch {
    throw Error("无法读取 JSON，请选择完整备份文件");
  }
  const data = validateBackup(b);
  modal("预览完整恢复", (body, form, close) => {
    body.append(
      el(
        "p",
        {},
        `备份生成于 ${new Date(b.exportedAt).toLocaleString("zh-CN", { timeZone: ctx.zone() })}`,
      ),
      el(
        "p",
        {},
        `${data.measurements.length} 条测量，${data.notes.length} 条身体备注，${data.occurrences.length} 条用药 / 日程操作，${guideItems(data).length} 项用药说明，${notebookItems(data).length} 篇记事`,
      ),
      el(
        "p",
        { class: "notice warn" },
        "恢复将完整替换本机所有记录和设置，无法合并。建议先导出现有数据。恢复后首页提醒会按计划重新计算。",
      ),
      button("先导出现有数据", exportBackup),
      button(
        "完整替换并恢复",
        async () => {
          if (
            !confirm(
              "最后确认：完整替换本机所有健康数据？请确认已保存现有备份。",
            )
          )
            return;
          await replaceAll(data);
          await refresh();
          channel?.postMessage("changed");
          close();
          toast("恢复完成，记录和首页提醒已更新");
        },
        "danger",
      ),
    );
  });
}
function csvExport() {
  modal(
    "导出 CSV",
    (body) =>
      body.append(
        select(
          "导出类别",
          "category",
          [
            ["measurements", "健康监测"],
            ["notes", "身体备注"],
            ["medication", "用药操作历史"],
            ["medical", "医疗日程历史"],
            ["medicationGuide", "用药说明（全部，不限日期）"],
            ["notebook", "记事本（全部，不限日期）"],
          ],
          "measurements",
        ),
        el(
          "div",
          { class: "two" },
          field("开始日期（可空）", "from", "", "date"),
          field("结束日期", "to", ctx.today(), "date"),
        ),
        el(
          "p",
          { class: "muted" },
          "CSV 用于查看，不用于恢复。包含敏感健康数据，默认未加密。",
        ),
      ),
    async (fd) => {
      if (fd.get("from") && fd.get("to") && fd.get("from") > fd.get("to"))
        throw Error("日期范围不正确");
      const data = await readAll();
      download(
        csv(csvRows(data, fd.get("category"), fd.get("from"), fd.get("to"))),
        `family-health-${fd.get("category")}-${ctx.today()}.csv`,
        "text/csv;charset=utf-8",
      );
      toast("CSV 已生成，请确认文件已保存");
    },
  );
}
function settingsPage() {
  const s = settings(ctx.data),
    file = el("input", {
      type: "file",
      accept: ".json,application/json",
      "aria-label": "选择 JSON 备份文件",
      onchange: async (e) => {
        try {
          await importBackup(e.target.files[0]);
        } catch (err) {
          toast(err.message, true);
        }
        e.target.value = "";
      },
    });
  const backup = section(
    "备份与恢复",
    el(
      "p",
      {},
      "所有健康数据保存在这台设备。请定期导出，并另存到可信的其他设备。",
    ),
    el(
      "p",
      { class: "muted" },
      s.lastBackupExportAt
        ? `上次生成备份：${new Date(s.lastBackupExportAt).toLocaleString("zh-CN", { timeZone: ctx.zone() })}（未确认文件已保存）`
        : "尚未导出备份",
    ),
    el(
      "div",
      { class: "actions" },
      button("导出完整 JSON 备份", exportBackup, "primary"),
      button("导出 CSV", csvExport),
    ),
    el(
      "label",
      { class: "spacer" },
      el("span", {}, "从 JSON 备份完整恢复"),
      file,
    ),
  );
  const preferences = section(
    "使用设置",
    button("调整时区与备份间隔", () =>
      modal(
        "使用设置",
        (body) =>
          body.append(
            field("时区（IANA 名称）", "timezone", s.timezone, "text", {
              required: true,
            }),
            field(
              "备份提示间隔（天）",
              "backupInterval",
              s.backupInterval,
              "number",
              { min: 1, max: 365 },
            ),
            el(
              "p",
              { class: "muted" },
              "如 Asia/Shanghai。更改只影响此后的任务日期及录入，已存测量时间和日期保留。",
            ),
          ),
        async (fd) => {
          try {
            new Intl.DateTimeFormat("zh-CN", {
              timeZone: fd.get("timezone"),
            }).format();
          } catch {
            throw Error("时区无效，请输入如 Asia/Shanghai");
          }
          await ctx.commit([
            {
              store: "settings",
              value: { key: "timezone", value: fd.get("timezone") },
            },
            {
              store: "settings",
              value: {
                key: "backupInterval",
                value: Number(fd.get("backupInterval")),
              },
            },
          ]);
        },
      ),
    ),
    el(
      "p",
      { class: "muted" },
      `当前时区：${s.timezone} · 每 ${s.backupInterval} 天提示备份`,
    ),
  );
  const offline = section(
    "安装与离线",
    pill(
      offlineReady ? "已准备好离线使用" : "离线准备尚未完成",
      offlineReady ? "" : "warn",
    ),
    el(
      "p",
      {},
      "在 iPad Safari 中打开网址，点分享 → 添加到主屏幕，再从桌面图标打开，等待离线准备完成。之后测试飞行模式关闭重开。",
    ),
    el(
      "p",
      { class: "muted" },
      "请统一使用主屏幕入口。Safari 与主屏幕应用存储可能不共享；清除网站数据、更换设备或网址前请先备份。",
    ),
    button("申请保留本机存储", async () => {
      const granted = await navigator.storage?.persist?.();
      toast(
        granted
          ? "浏览器已授予持久存储；仍请定期备份"
          : "浏览器未授予持久存储，请定期导出备份",
      );
    }),
    button(
      "检查离线与更新状态",
      async () => {
        const registration = await registerOffline();
        if (!registration) throw Error("当前浏览器不支持程序更新");
        if (!navigator.onLine)
          throw Error("暂时无法检查新版本，请联网后重试；已保存的记录不受影响");
        try {
          await registration.update();
        } catch {
          throw Error("暂时无法检查新版本，请联网后重试；已保存的记录不受影响");
        }
        await refreshOfflineState();
        toast(
          registration.waiting
            ? "新版本已准备好，请点击下方更新按钮"
            : registration.installing
              ? "正在下载新版本，准备好后会显示更新按钮"
              : "已检查更新，当前暂无待安装的新版本",
        );
      },
      "quiet",
    ),
  );
  offline.append(
    el(
      "p",
      { class: "muted" },
      `当前入口：${navigator.standalone || matchMedia("(display-mode: standalone)").matches ? "主屏幕应用" : "浏览器网页"} · 本入口已保存 ${ctx.data.measurements.length} 条测量、${ctx.data.notes.length} 条身体备注、${guideItems(ctx.data).length} 项用药说明、${notebookItems(ctx.data).length} 篇记事。`,
    ),
  );
  const updateControls = el("div", {
    id: "offline-update-controls",
    "aria-live": "polite",
  });
  offline.append(updateControls);
  fillUpdateControls(updateControls);
  return el(
    "div",
    { class: "stack" },
    title("设置", "为每一天的安心，做好准备。"),
    backup,
    monitoringSettings(ctx),
    preferences,
    offline,
    section(
      "关于家庭健康",
      el("p", {}, `程序版本 ${APP_RELEASE} · 单人档案 · 离线优先`),
      el(
        "p",
        { class: "muted" },
        "此应用只记录与展示，不作诊断或治疗建议。不连接医院，不上传数据。提醒显示在首页，打开或回到应用时更新；关闭或锁屏时不响铃。",
      ),
    ),
  );
}
function chooseMeasurement() {
  modal("选择监测项目", (body, form, close) => {
    for (const p of ctx.data.monitoringPlans.filter((p) => p.active)) {
      const v = currentVersion(ctx.data, "monitoring", p.id, ctx.today());
      if (v)
        body.append(
          button(p.name, () => {
            close();
            measurementForm(ctx, p, v);
          }),
        );
    }
    body.append(
      button("身体备注", () => {
        close();
        noteForm(ctx);
      }),
    );
  });
}
function render() {
  if (!ctx.data) return;
  const page = location.hash.slice(1) || "home";
  document.querySelectorAll("nav a").forEach((a) => {
    const active =
      a.hash === `#${page}` ||
      (page === "medication-reminders" && a.hash === "#medication");
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  let content;
  if (page === "home") content = dashboard();
  else if (page === "records")
    content = el(
      "div",
      {},
      title(
        "健康记录",
        "每一次细微的变化，都值得记下。",
        button("＋ 添加记录", chooseMeasurement, "primary"),
      ),
      recordsPage(ctx),
    );
  else if (page === "trends")
    content = el(
      "div",
      {},
      title("健康趋势", "按原始测量记录，回看这段时间。"),
      trendsPage(ctx),
    );
  else if (["medication", "medication-reminders"].includes(page))
    content = el(
      "div",
      {},
      title("安心用药", "时间、用量和周期，随时看清楚。"),
      el(
        "div",
        { class: "guide-tabs", "aria-label": "用药页面" },
        el(
          "a",
          {
            href: "#medication",
            class: `button ${page === "medication" ? "primary" : "quiet"}`,
            "aria-current": page === "medication" ? "page" : null,
          },
          "用药说明",
        ),
        el(
          "a",
          {
            href: "#medication-reminders",
            class: `button ${page === "medication-reminders" ? "primary" : "quiet"}`,
            "aria-current": page === "medication-reminders" ? "page" : null,
          },
          "周期提醒与记录",
        ),
      ),
      page === "medication"
        ? medicationGuidePage(ctx)
        : plansPage(ctx, "medication"),
    );
  else if (page === "medical")
    content = el(
      "div",
      {},
      title("医疗日程", "检查、复查与复诊，提前安排好。"),
      plansPage(ctx, page),
    );
  else if (page === "settings") content = settingsPage();
  else if (page === "notebook")
    content = el(
      "div",
      {},
      title("记事本", "值得记住的事，随时回来看看。"),
      notebookPage(ctx),
    );
  else content = dashboard();
  main.replaceChildren(content);
}
async function refresh() {
  ctx.data = await readAll();
  render();
}
async function boot() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await initialize(defaults(zonedParts(new Date(), tz).date, tz));
    await refresh();
  } catch (e) {
    main.replaceChildren(
      section(
        "暂时无法读取本机数据",
        el(
          "p",
          {},
          "请保持当前设备和网址，关闭其他标签页后重试。不会清空或重建已有记录。",
        ),
        el("p", { class: "error" }, e.message),
        button("重新读取", boot, "primary"),
      ),
    );
  }
}
window.addEventListener("hashchange", () => {
  if (document.querySelector("dialog")) {
    const dialog = document.querySelector("dialog");
    if (
      dialog.querySelector("form")?.dataset.dirty &&
      !confirm("离开将丢弃尚未保存的输入，确认离开？")
    ) {
      history.back();
      return;
    }
    dialog.close();
  }
  render();
  window.scrollTo(0, 0);
});
const foreground = () => {
  if (!document.hidden && !document.querySelector("dialog"))
    refresh().catch((e) => toast(e.message, true));
};
window.addEventListener("focus", foreground);
document.addEventListener("visibilitychange", foreground);
channel?.addEventListener("message", foreground);
// This foreground timer only refreshes the visible date, never triggers notifications.
setInterval(() => {
  if (
    ctx.data &&
    !document.hidden &&
    !document.querySelector("dialog") &&
    lastDay !== ctx.today()
  ) {
    lastDay = ctx.today();
    foreground();
  }
}, 30000);
let lastDay = "";
window.addEventListener("databaseblocked", () =>
  toast("请关闭其他家庭健康标签页后重新打开，以完成数据库升级", true),
);
window.addEventListener("beforeunload", (e) => {
  if (document.querySelector('dialog form[data-dirty="1"]')) {
    e.preventDefault();
    e.returnValue = "";
  }
});
function activateUpdate() {
  if (document.querySelector("dialog")) {
    toast("请先保存当前输入，再更新程序");
    return;
  }
  if (confirm("确认已保存输入？更新将重新打开程序，本机记录保留。")) {
    updateRequested = true;
    waitingWorker?.postMessage("ACTIVATE");
  }
}
function fillUpdateControls(
  container = document.getElementById("offline-update-controls"),
) {
  if (!container) return;
  container.replaceChildren(
    ...(waitingWorker
      ? [button("保存输入后更新程序", activateUpdate, "primary")]
      : []),
  );
}
async function refreshOfflineState() {
  const previous = waitingWorker;
  waitingWorker = offlineRegistration?.waiting || null;
  if (navigator.serviceWorker.controller) {
    const prefix = `family-health:${new URL("./", location.href).pathname}:`;
    offlineReady = (await caches.keys()).some((k) => k.startsWith(prefix));
  }
  document.getElementById("offline-status").textContent = waitingWorker
    ? "有新版本 · 请到设置更新"
    : offlineReady
      ? "● 离线可用 · 数据仅存本机"
      : "离线资源尚未准备完成";
  fillUpdateControls();
  if (waitingWorker && previous !== waitingWorker)
    toast("新版本已准备好，请保存输入后到设置更新");
}
async function registerOffline() {
  if (!("serviceWorker" in navigator)) {
    document.getElementById("offline-status").textContent =
      "当前浏览器不支持离线安装";
    return;
  }
  if (offlineRegistration) {
    await refreshOfflineState();
    return offlineRegistration;
  }
  if (!registrationPromise)
    registrationPromise = (async () => {
      offlineRegistration = await navigator.serviceWorker.register("./sw.js");
      const observe = (worker) => {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (["installed", "activated", "redundant"].includes(worker.state))
            refreshOfflineState().catch((e) => toast(e.message, true));
        });
      };
      observe(offlineRegistration.installing);
      offlineRegistration.addEventListener("updatefound", () =>
        observe(offlineRegistration.installing),
      );
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (updateRequested) location.reload();
        else refreshOfflineState().catch((e) => toast(e.message, true));
      });
      await refreshOfflineState();
      return offlineRegistration;
    })().catch((e) => {
      registrationPromise = null;
      offlineRegistration = null;
      throw e;
    });
  return registrationPromise;
}
await boot();
registerOffline().catch(() => {
  document.getElementById("offline-status").textContent =
    "离线准备失败，请联网重试";
});
