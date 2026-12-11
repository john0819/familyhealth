export const validDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const utc = (s) => new Date(`${s}T12:00:00Z`);
export function addDays(s, n) {
  const d = utc(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a, b) {
  return Math.round((utc(b) - utc(a)) / 86400000);
}
export function addMonths(s, n) {
  const d = utc(s),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
export function zonedParts(
  now = new Date(),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
  };
}
export function toInstant(date, time, zone) {
  if (!validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    throw Error("日期或时间无效");
  let ms = Date.parse(`${date}T${time}:00Z`);
  for (let i = 0; i < 4; i++) {
    const p = zonedParts(new Date(ms), zone);
    const delta =
      Date.parse(`${date}T${time}:00Z`) - Date.parse(`${p.date}T${p.time}:00Z`);
    if (!delta) return new Date(ms).toISOString();
    ms += delta;
  }
  throw Error("此时区不存在该时刻，请选择其他时间");
}
export const weekStart = (s) => addDays(s, -((utc(s).getUTCDay() + 6) % 7));
export function datesFor(version, from, to) {
  const r = version.recurrence,
    anchor = version.anchorDate || version.startDate;
  const start = [from, version.effectiveFrom, anchor]
    .filter(Boolean)
    .sort()
    .at(-1);
  const end = [to, version.effectiveTo, version.endDate]
    .filter(Boolean)
    .sort()[0];
  if (start > end || ["as_needed", "weekly_target"].includes(r.type)) return [];
  const result = [];
  if (r.type === "once")
    return anchor >= start && anchor <= end ? [anchor] : [];
  if (r.type === "interval_months") {
    const a = utc(anchor),
      s = utc(start);
    let i = Math.max(
      0,
      Math.floor(
        ((s.getUTCFullYear() - a.getUTCFullYear()) * 12 +
          s.getUTCMonth() -
          a.getUTCMonth()) /
          r.interval,
      ) - 1,
    );
    for (; ; i++) {
      const d = addMonths(anchor, i * r.interval);
      if (d > end) break;
      if (d >= start) result.push(d);
    }
    return result;
  }
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (
      r.type === "daily" ||
      (r.type === "weekly_days" && r.days.includes(utc(d).getUTCDay())) ||
      (r.type === "interval_days" && daysBetween(anchor, d) % r.interval === 0)
    )
      result.push(d);
  }
  return result;
}
export function relativeDay(date, today) {
  const n = daysBetween(today, date);
  return n === 0 ? "今天" : n > 0 ? `还有 ${n} 天` : `已逾期 ${-n} 天`;
}
export function recurrenceLabel(r) {
  return {
    once: "仅一次",
    daily: "每天",
    as_needed: "按需",
    weekly_target: `每周 ${r.min || r.target}–${r.target} 次`,
    weekly_days: `每周星期 ${(r.days || []).map((d) => ["日", "一", "二", "三", "四", "五", "六"][d]).join("、")}`,
    interval_days: `每 ${r.interval} 天`,
    interval_months: `每 ${r.interval} 个月`,
  }[r.type];
}
