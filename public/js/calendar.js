import { el, button, section, empty, modal, pill, icon } from "./ui.js";
import { addMonths } from "./dates.js";
import { calendarEvents, monthCells, eventLabel } from "./calendar-data.js";
let viewingMonth, selectedDate;
const statuses = {
  completed: "已完成",
  booked: "已预约",
  waiting: "待预约",
  deferred: "已暂缓",
  pending: "未完成",
};
function eventDetails(o) {
  modal("日历事项详情", (body) =>
    body.append(
      el(
        "div",
        { class: "stack" },
        pill(eventLabel(o)),
        el("h3", {}, o.snapshot.name),
        el(
          "p",
          {},
          `${o.scheduledDate}${o.snapshot.time ? " · " + o.snapshot.time : " · 未填写具体时间"}`,
        ),
        o.originalDate !== o.scheduledDate
          ? el("p", { class: "muted" }, `原定 ${o.originalDate}，本次已改期`)
          : null,
        el("p", {}, statuses[o.status] || "未完成"),
        o.snapshot.doseText
          ? el("p", { class: "note-text" }, o.snapshot.doseText)
          : null,
        o.snapshot.hospitalText
          ? el("p", { class: "note-text" }, o.snapshot.hospitalText)
          : null,
        o.snapshot.note
          ? el("p", { class: "note-text" }, o.snapshot.note)
          : null,
        o.note ? el("p", { class: "note-text" }, `本次备注：${o.note}`) : null,
        el(
          "a",
          {
            class: "button secondary",
            href: o.kind === "medical" ? "#medical" : "#medication-reminders",
          },
          "前往管理计划",
        ),
      ),
    ),
  );
}
export function calendarCard(ctx) {
  viewingMonth ||= ctx.today().slice(0, 7);
  selectedDate ||= ctx.today();
  const root = el("section", {
    class: "card calendar-card",
    "aria-label": "日历安排",
  });
  const draw = () => {
    const events = calendarEvents(ctx.data, viewingMonth, ctx.today());
    const grouped = new Map();
    for (const o of events) {
      if (!grouped.has(o.scheduledDate)) grouped.set(o.scheduledDate, []);
      grouped.get(o.scheduledDate).push(o);
    }
    const changeMonth = (delta) => {
      const next = addMonths(`${viewingMonth}-01`, delta).slice(0, 7);
      if (next < "1900-01" || next > "2100-12") return;
      viewingMonth = next;
      selectedDate = `${next}-01`;
      draw();
    };
    const header = el(
      "div",
      { class: "calendar-heading" },
      el(
        "div",
        {},
        el("h2", {}, icon("medical", 23), "日历安排"),
        el("p", { class: "muted" }, "看病、检查和周期用药，提前看清每一天。"),
      ),
      el(
        "div",
        { class: "calendar-controls" },
        button("上个月", () => changeMonth(-1), "quiet"),
        el(
          "strong",
          { "aria-live": "polite", class: "calendar-month" },
          `${Number(viewingMonth.slice(0, 4))}年${Number(viewingMonth.slice(5))}月`,
        ),
        button("下个月", () => changeMonth(1), "quiet"),
        button(
          "回到今天",
          () => {
            viewingMonth = ctx.today().slice(0, 7);
            selectedDate = ctx.today();
            draw();
          },
          "secondary",
        ),
      ),
    );
    const calendar = el(
      "div",
      {},
      el(
        "div",
        { class: "calendar-week", "aria-hidden": "true" },
        ["一", "二", "三", "四", "五", "六", "日"].map((w) =>
          el("span", {}, w),
        ),
      ),
    );
    const days = el("div", {
      class: "calendar-days",
      role: "group",
      "aria-label": `${viewingMonth} 日期`,
    });
    for (const date of monthCells(viewingMonth)) {
      if (!date.startsWith(viewingMonth)) {
        days.append(
          el("span", { class: "calendar-blank", "aria-hidden": "true" }),
        );
        continue;
      }
      const rows = grouped.get(date) || [],
        medical = rows.some((o) => o.kind === "medical"),
        medication = rows.some((o) => o.kind === "medication");
      const day = button(
        "",
        () => {
          selectedDate = date;
          draw();
        },
        `calendar-day${date === ctx.today() ? " is-today" : ""}${date === selectedDate ? " is-selected" : ""}`,
      );
      day.setAttribute(
        "aria-label",
        `${date}${date === ctx.today() ? " 今天" : ""}，${rows.length ? rows.length + " 项安排" : "无安排"}`,
      );
      day.setAttribute("aria-pressed", String(date === selectedDate));
      if (date === ctx.today()) day.setAttribute("aria-current", "date");
      day.append(
        el("span", {}, String(Number(date.slice(8)))),
        el(
          "span",
          { class: "calendar-marks", "aria-hidden": "true" },
          medical ? el("i", { class: "calendar-mark medical" }) : null,
          medication ? el("i", { class: "calendar-mark medication" }) : null,
          rows.length ? el("small", {}, String(rows.length)) : null,
        ),
      );
      days.append(day);
    }
    calendar.append(
      days,
      el(
        "div",
        { class: "calendar-legend" },
        el("span", {}, el("i", { class: "calendar-mark medical" }), "医疗日程"),
        el(
          "span",
          {},
          el("i", { class: "calendar-mark medication" }),
          "周期用药",
        ),
        el("span", {}, `本月 ${events.length} 项`),
      ),
    );
    const list = el(
      "section",
      { class: "calendar-agenda", "aria-label": "所选日期安排" },
      el(
        "h3",
        {},
        `${Number(selectedDate.slice(5, 7))}月${Number(selectedDate.slice(8))}日${selectedDate === ctx.today() ? " · 今天" : ""}`,
      ),
    );
    const selected = grouped.get(selectedDate) || [];
    for (const o of selected) {
      const item = button("", () => eventDetails(o), "calendar-event");
      item.append(
        el(
          "span",
          { class: "calendar-event-meta" },
          pill(eventLabel(o)),
          el("span", {}, o.snapshot.time || "时间待定"),
          o.status === "completed" ? pill("已完成", "gray") : null,
        ),
        el("strong", {}, o.snapshot.name),
        ...(o.snapshot.hospitalText
          ? [el("span", { class: "muted" }, o.snapshot.hospitalText)]
          : []),
      );
      list.append(item);
    }
    if (!selected.length) list.append(empty("这一天没有已安排的事项。"));
    list.append(
      el(
        "div",
        { class: "actions" },
        el("a", { class: "button quiet", href: "#medical" }, "管理医疗日程"),
        el(
          "a",
          { class: "button quiet", href: "#medication-reminders" },
          "管理周期用药",
        ),
      ),
    );
    root.replaceChildren(
      header,
      el("div", { class: "calendar-layout" }, calendar, list),
      el(
        "p",
        { class: "footnote" },
        "根据已设置的计划显示，改期跟随本次日期；已取消或跳过的不标记。用药说明中尚未设置日期的内容不会自动加入日历。",
      ),
    );
  };
  draw();
  return root;
}
