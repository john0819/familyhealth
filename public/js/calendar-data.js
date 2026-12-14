import { addDays, addMonths, weekStart, validDate } from "./dates.js";
import { occurrences } from "./model.js";
export function monthRange(month) {
  const first = `${month}-01`;
  if (!validDate(first)) throw Error("月份无效");
  return { first, last: addDays(addMonths(first, 1), -1) };
}
export function monthCells(month) {
  const { first } = monthRange(month),
    start = weekStart(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
export function calendarEvents(data, month, today) {
  const { first: from, last: to } = monthRange(month);
  return ["medical", "medication"]
    .flatMap((kind) => occurrences(data, kind, today, { from, to }))
    .filter((o) => !["cancelled", "skipped"].includes(o.status))
    .sort(
      (a, b) =>
        a.scheduledDate.localeCompare(b.scheduledDate) ||
        (a.snapshot.time || "99:99").localeCompare(
          b.snapshot.time || "99:99",
        ) ||
        a.snapshot.name.localeCompare(b.snapshot.name, "zh-CN"),
    );
}
export function eventLabel(o) {
  if (o.kind === "medication") return "周期用药";
  return (
    { check: "检查", review: "复查", visit: "看病", other: "其他日程" }[
      o.v?.type
    ] || "医疗日程"
  );
}
