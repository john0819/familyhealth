import { el, select, section, empty, modal } from "./ui.js";
import { addDays, zonedParts } from "./dates.js";
const ns = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}, text) {
  const n = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  return n;
}
export function seriesOptions(data) {
  const options = new Map();
  const versions = [...data.monitoringPlanVersions].sort(
    (a, b) =>
      a.effectiveFrom.localeCompare(b.effectiveFrom) ||
      (a.createdAt || "").localeCompare(b.createdAt || ""),
  );
  const latest = new Map(),
    fieldEnabled = new Map();
  for (const v of versions) {
    latest.set(v.planId, v);
    for (const f of v.fields)
      fieldEnabled.set(`${v.planId}:${f.fieldId}`, f.trendEnabled !== false);
  }
  for (const v of versions.filter((v) => latest.get(v.planId).trendEnabled))
    for (const f of v.fields.filter((f) =>
      fieldEnabled.get(`${v.planId}:${f.fieldId}`),
    )) {
      const key = `${v.planId}|${f.unit}`;
      if (!options.has(key))
        options.set(key, {
          key,
          planId: v.planId,
          name: `${data.monitoringPlans.find((p) => p.id === v.planId)?.name || v.nameSnapshot} · ${f.unit || "无单位"}`,
          unit: f.unit,
          fields: new Map(),
        });
      options.get(key).fields.set(f.fieldId, f);
    }
  return [...options.values()];
}
export function trendsPage(ctx) {
  const card = section("看见每一次变化"),
    options = seriesOptions(ctx.data),
    filters = el("div", { class: "filters" }),
    display = el("div", {});
  const chosen = select(
      "监测指标",
      "series",
      options.map((o) => [o.key, o.name]),
      options[0]?.key,
    ),
    range = select(
      "时间范围",
      "range",
      [
        [7, "近 7 天"],
        [30, "近 30 天"],
        [90, "近 90 天"],
        [183, "近半年"],
        [0, "全部"],
      ],
      "7",
    ),
    slot = select(
      "时段",
      "slot",
      [
        ["all", "全部时段"],
        ...new Map(
          ctx.data.monitoringPlanVersions.flatMap((v) =>
            v.slots.map((s) => [s.label, s.label]),
          ),
        ).entries(),
      ],
      "all",
    );
  filters.append(chosen, range, slot);
  card.append(filters, display);
  const draw = () => {
    display.replaceChildren();
    const o = options.find(
      (x) => x.key === chosen.querySelector("select").value,
    );
    if (!o) {
      display.append(empty("暂无可展示的数值指标"));
      return;
    }
    const n = Number(range.querySelector("select").value),
      from = n ? addDays(ctx.today(), -(n - 1)) : "0000-01-01",
      slotLabel = slot.querySelector("select").value;
    const records = ctx.data.measurements
      .filter(
        (m) =>
          m.planId === o.planId &&
          m.localDate >= from &&
          m.localDate <= ctx.today() &&
          (slotLabel === "all" ||
            ctx.data.monitoringPlanVersions
              .find((v) => v.id === m.versionId)
              ?.slots.find((s) => s.slotId === m.slotId)?.label === slotLabel),
      )
      .sort((a, b) => a.measuredAt.localeCompare(b.measuredAt));
    const series = [...o.fields.values()]
      .map((f) => ({
        ...f,
        points: records.flatMap((m) =>
          m.fieldValues
            .filter((x) => x.fieldId === f.fieldId && x.unit === o.unit)
            .map((x) => ({ x: Date.parse(m.measuredAt), y: x.value, m })),
        ),
      }))
      .filter((s) => s.points.length);
    if (!series.length) {
      display.append(
        empty("这个时间范围还没有测量数据。记录后，趋势会出现在这里。"),
      );
      return;
    }
    const all = series.flatMap((s) => s.points),
      xMin = Math.min(...all.map((p) => p.x)),
      xMax = Math.max(...all.map((p) => p.x)),
      yMin = Math.min(...all.map((p) => p.y)),
      yMax = Math.max(...all.map((p) => p.y)),
      pad = Math.max((yMax - yMin) * 0.15, 1),
      low = yMin - pad,
      high = yMax + pad;
    const x = (v) => 70 + ((v - xMin) / (xMax - xMin || 1)) * 700,
      y = (v) => 270 - ((v - low) / (high - low)) * 220;
    const svg = svgEl("svg", {
      viewBox: "0 0 820 330",
      class: "chart",
      role: "img",
      "aria-label": `${o.name}趋势，下方有完整数据列表`,
    });
    for (let i = 0; i < 5; i++) {
      const yy = 50 + i * 55;
      svg.append(
        svgEl("line", { x1: 70, x2: 770, y1: yy, y2: yy }),
        svgEl(
          "text",
          { x: 60, y: yy + 5, "text-anchor": "end" },
          (high - (i * (high - low)) / 4).toFixed(1),
        ),
      );
    }
    svg.append(
      svgEl(
        "text",
        { x: 70, y: 310 },
        zonedParts(new Date(xMin), ctx.zone()).date,
      ),
      svgEl(
        "text",
        { x: 770, y: 310, "text-anchor": "end" },
        zonedParts(new Date(xMax), ctx.zone()).date,
      ),
    );
    series.forEach((s, i) => {
      if (s.fieldId !== "oxygen")
        svg.append(
          svgEl("polyline", {
            class: `series${i % 3}`,
            points: s.points.map((p) => `${x(p.x)},${y(p.y)}`).join(" "),
          }),
        );
      for (const p of s.points) {
        const circle = svgEl("circle", {
          cx: x(p.x),
          cy: y(p.y),
          r: 6,
          class: `series${i % 3}`,
          tabindex: 0,
          role: "button",
          "aria-label": `${p.m.localDate} ${s.label} ${p.y} ${s.unit}`,
        });
        circle.append(
          svgEl(
            "title",
            {},
            `${p.m.localDate} ${s.label} ${p.y} ${s.unit}\n${p.m.note}`,
          ),
        );
        const open = () =>
          modal("测量详情", (body) =>
            body.append(
              el(
                "p",
                {},
                `${p.m.localDate} ${zonedParts(new Date(p.m.measuredAt), p.m.timeZone).time}`,
              ),
              el(
                "strong",
                { class: "record-value" },
                `${s.label} ${p.y} ${s.unit}`,
              ),
              el("p", { class: "note-text" }, p.m.note || "无备注"),
            ),
          );
        circle.addEventListener("click", open);
        circle.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        });
        svg.append(circle);
      }
    });
    display.append(
      el(
        "p",
        { class: "muted" },
        `单位：${o.unit} · ${series.map((s) => s.label).join(" / ")} · 按真实测量时间显示`,
      ),
      svg,
    );
    for (const s of series) {
      const vals = s.points.map((p) => p.y);
      display.append(
        el("h3", {}, s.label),
        el(
          "div",
          { class: "stats" },
          ...[
            [vals.length, "条记录"],
            [
              (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1),
              "平均值",
            ],
            [Math.max(...vals), "最高值"],
            [Math.min(...vals), "最低值"],
          ].map(([v, label]) =>
            el(
              "div",
              { class: "stat" },
              el("span", { class: "muted" }, label),
              el("strong", {}, v),
            ),
          ),
        ),
      );
    }
    const table = el(
      "table",
      {},
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          ...["日期时间", "指标", "数值", "备注"].map((t) =>
            el("th", { scope: "col" }, t),
          ),
        ),
      ),
      el("tbody", {}),
    );
    for (const m of [...records].reverse())
      for (const f of m.fieldValues.filter(
        (f) => f.unit === o.unit && o.fields.has(f.fieldId),
      ))
        table
          .querySelector("tbody")
          .append(
            el(
              "tr",
              {},
              el(
                "td",
                {},
                `${m.localDate} ${zonedParts(new Date(m.measuredAt), m.timeZone).time}`,
              ),
              el("td", {}, f.label),
              el("td", {}, `${f.value} ${f.unit}`),
              el("td", {}, m.note),
            ),
          );
    display.append(
      el(
        "details",
        { open: "" },
        el("summary", {}, "查看完整数据列表"),
        el("div", { class: "table-scroll" }, table),
      ),
      el(
        "p",
        { class: "footnote" },
        "仅展示原始记录，不判断病情。缺测不补零；血氧按实际测量点显示。",
      ),
    );
  };
  filters.addEventListener("change", draw);
  draw();
  return card;
}
