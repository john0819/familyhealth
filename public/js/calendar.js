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
function dayDetails(date, rows) {
  return modal(
    `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日的安排`,
    (body) => {
      if (!rows.length) body.append(empty("这一天没有已安排的事项。"));
      for (const o of rows)
        body.append(
          el(
            "article",
            { class: "calendar-event" },
            el(
              "div",
              { class: "calendar-event-meta" },
              pill(eventLabel(o)),
              pill(statuses[o.status] || "未完成", "gray"),
            ),
            el("h3", {}, o.snapshot.name),
            el(
              "p",
              {},
              `${o.scheduledDate}${o.snapshot.time ? " · " + o.snapshot.time : " · 时间待定"}`,
            ),
            o.originalDate !== o.scheduledDate
              ? el(
                  "p",
                  { class: "muted" },
                  `原定 ${o.originalDate}，本次已改期`,
                )
              : null,
            o.snapshot.doseText
              ? el("p", { class: "note-text" }, o.snapshot.doseText)
              : null,
            o.snapshot.hospitalText
              ? el("p", { class: "note-text" }, o.snapshot.hospitalText)
              : null,
            o.snapshot.note
              ? el("p", { class: "note-text" }, o.snapshot.note)
              : null,
            o.note
              ? el("p", { class: "note-text" }, `本次备注：${o.note}`)
              : null,
            el(
              "a",
              {
                class: "button quiet",
                href:
                  o.kind === "medical" ? "#medical" : "#medication-reminders",
              },
              "前往管理计划",
            ),
          ),
        );
    },
  );
}
const shortLabel = (o) =>
  o.kind === "medication"
    ? "用药"
    : { 医疗日程: "就诊", 其他日程: "其他" }[eventLabel(o)] || eventLabel(o);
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
      const rows = grouped.get(date) || [];
      const day = button(
        "",
        () => {
          selectedDate = date;
          draw();
          dayDetails(date, rows).addEventListener("close", () =>
            root
              .querySelector(`[data-date="${date}"]`)
              ?.focus({ preventScroll: true }),
          );
        },
        `calendar-day${date === ctx.today() ? " is-today" : ""}${date === selectedDate ? " is-selected" : ""}`,
      );
      day.setAttribute(
        "aria-label",
        `${date}${date === ctx.today() ? " 今天" : ""}，${rows.length ? rows.length + " 项安排" : "无安排"}`,
      );
      day.setAttribute("aria-pressed", String(date === selectedDate));
      if (date === ctx.today()) day.setAttribute("aria-current", "date");
      day.dataset.date = date;
      day.setAttribute(
        "aria-description",
        rows
          .map(
            (o) =>
              `${eventLabel(o)}：${o.snapshot.name}${o.status === "completed" ? "（已完成）" : ""}`,
          )
          .join("；"),
      );
      const preview = [
        ...new Map(rows.map((o) => [shortLabel(o), o])).values(),
      ].slice(0, 2);
      for (const o of rows)
        if (preview.length < 2 && !preview.includes(o)) preview.push(o);
      day.append(
        el(
          "span",
          { class: "calendar-day-number" },
          String(Number(date.slice(8))),
        ),
        el(
          "span",
          { class: "calendar-day-events", "aria-hidden": "true" },
          preview.map((o) =>
            el(
              "span",
              {
                class: `calendar-chip ${o.kind}${o.status === "completed" ? " is-done" : ""}`,
                title: `${eventLabel(o)} · ${o.snapshot.name}`,
              },
              el(
                "span",
                { class: "calendar-chip-kind" },
                `${o.status === "completed" ? "✓" : ""}${shortLabel(o)}`,
              ),
              el("span", { class: "calendar-chip-name" }, o.snapshot.name),
            ),
          ),
          rows.length > preview.length
            ? el(
                "small",
                { class: "calendar-more" },
                `+${rows.length - preview.length}项`,
              )
            : null,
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
    root.replaceChildren(
      header,
      calendar,
      el(
        "p",
        { class: "footnote" },
        "日期格直接显示事项标签，点击日期查看完整名称、时间与备注；✓ 表示已完成。已取消或跳过的不标记，未设置日期的用药说明不会自动加入。",
      ),
    );
  };
  draw();
  return root;
}
