import {
  el,
  button,
  field,
  select,
  textarea,
  modal,
  section,
  empty,
  pill,
  toast,
} from "./ui.js";
import {
  id,
  now,
  currentVersion,
  validateValues,
  versionChanges,
} from "./model.js";
import { zonedParts, toInstant, addDays, recurrenceLabel } from "./dates.js";
export function measurementForm(
  ctx,
  plan,
  version,
  task = null,
  existing = null,
) {
  const v = version,
    dt = existing
      ? zonedParts(new Date(existing.measuredAt), existing.timeZone)
      : ctx.local();
  const recordId = existing?.id || id();
  modal(
    existing ? "修改健康记录" : `记录${plan.name}`,
    (body) => {
      body.append(
        el(
          "p",
          { class: "muted" },
          task
            ? `${task.slot.label} · ${ctx.today()}`
            : "额外测量，不覆盖已有记录",
        ),
        el(
          "div",
          { class: "two" },
          field("测量日期", "date", dt.date, "date", { required: true }),
          field("测量时间", "time", dt.time, "time", { required: true }),
        ),
      );
      for (const f of v.fields)
        body.append(
          field(
            `${f.label}（${f.unit || "无单位"}）`,
            `value:${f.fieldId}`,
            existing?.fieldValues.find((x) => x.fieldId === f.fieldId)?.value ??
              "",
            "text",
            {
              inputmode: f.precision ? "decimal" : "numeric",
              autocomplete: "off",
              placeholder: "未测量可留空",
            },
          ),
        );
      body.append(
        textarea("备注（选填）", "note", existing?.note || ""),
        el(
          "p",
          { class: "muted" },
          "允许保存部分数值，补全计划所需各项后才记为已完成。",
        ),
      );
    },
    async (fd) => {
      const values = validateValues(
        v.fields,
        Object.fromEntries(
          v.fields.map((f) => [f.fieldId, fd.get(`value:${f.fieldId}`)]),
        ),
      );
      const sys = values.find((f) => f.fieldId === "systolic")?.value,
        dia = values.find((f) => f.fieldId === "diastolic")?.value;
      if (
        ((sys && dia && sys < dia) ||
          values.some(
            (f) =>
              (["systolic", "diastolic"].includes(f.fieldId) &&
                f.value > 350) ||
              (f.fieldId === "temperature" && (f.value < 25 || f.value > 50)) ||
              (f.fieldId === "pulse" && f.value > 300),
          )) &&
        !confirm("这些数值可能存在输入错误，请核对。确认按原值保存？")
      )
        throw Error("请核对后再次保存");
      const date = fd.get("date"),
        timeZone = existing?.timeZone || ctx.zone();
      const slotId = task?.slot.slotId || existing?.slotId || null;
      const originalKey = task?.instanceKey || existing?.instanceKey || null;
      const instanceKey =
        originalKey && date === originalKey.split(":")[2] ? originalKey : null;
      await ctx.commit([
        {
          store: "measurements",
          value: {
            id: recordId,
            profileId: ctx.profile(),
            planId: plan.id,
            versionId: v.id,
            instanceKey,
            slotId,
            measuredAt: toInstant(date, fd.get("time"), timeZone),
            localDate: date,
            timeZone,
            fieldValues: values,
            note: fd.get("note"),
            createdAt: existing?.createdAt || now(),
            updatedAt: now(),
          },
        },
      ]);
    },
  );
}
export function openTask(ctx, task) {
  if (!task.records.length)
    return measurementForm(ctx, task.plan, task.v, task);
  modal(`${task.slot.label} · ${task.plan.name}`, (body, form, close) => {
    for (const m of task.records)
      body.append(
        el(
          "div",
          { class: "row" },
          el(
            "div",
            { class: "row-copy" },
            el(
              "strong",
              { class: "record-value" },
              m.fieldValues.map((f) => `${f.label} ${f.value}`).join(" / "),
            ),
            el(
              "p",
              { class: "muted" },
              zonedParts(new Date(m.measuredAt), m.timeZone).time,
            ),
          ),
          button("修改 / 补全", () => {
            close();
            measurementForm(ctx, task.plan, task.v, task, m);
          }),
        ),
      );
    body.append(
      button(
        "新增一次测量",
        () => {
          close();
          measurementForm(ctx, task.plan, task.v, task);
        },
        "primary",
      ),
    );
  });
}
export const tags = [
  "胸痛",
  "气短",
  "头晕",
  "乏力",
  "关节痛",
  "睡眠不好",
  "鼻出血",
  "其他",
];
export function noteForm(ctx, existing = null) {
  const dt = existing
      ? zonedParts(new Date(existing.notedAt), existing.timeZone)
      : ctx.local(),
    noteId = existing?.id || id();
  modal(
    existing ? "修改身体备注" : "添加身体备注",
    (body) => {
      body.append(
        el(
          "div",
          { class: "two" },
          field("日期", "date", dt.date, "date", { required: true }),
          field("时间", "time", dt.time, "time", { required: true }),
        ),
        el(
          "div",
          { class: "checks" },
          tags.map((t) =>
            el(
              "label",
              { class: "check" },
              el("input", {
                type: "checkbox",
                name: "tags",
                value: t,
                checked: existing?.tags.includes(t),
              }),
              t,
            ),
          ),
        ),
        textarea("身体感受（可使用系统听写）", "text", existing?.text || ""),
        el(
          "p",
          { class: "notice warn" },
          "如出现严重或持续胸痛、呼吸困难等紧急情况，请及时寻求急救，不要只记录等待。",
        ),
      );
    },
    async (fd) => {
      if (!fd.getAll("tags").length && !fd.get("text").trim())
        throw Error("请填写身体感受或选择一个标签");
      const zone = existing?.timeZone || ctx.zone();
      await ctx.commit([
        {
          store: "notes",
          value: {
            id: noteId,
            profileId: ctx.profile(),
            notedAt: toInstant(fd.get("date"), fd.get("time"), zone),
            localDate: fd.get("date"),
            timeZone: zone,
            tags: fd.getAll("tags"),
            text: fd.get("text"),
            createdAt: existing?.createdAt || now(),
            updatedAt: now(),
          },
        },
      ]);
    },
  );
}
export function recordsPage(ctx) {
  const box = section("历史记录"),
    filters = el("div", { class: "filters" }),
    list = el("div", {});
  const type = select(
      "项目",
      "type",
      [
        ["all", "全部记录"],
        ["notes", "身体备注"],
        ...ctx.data.monitoringPlans.map((p) => [p.id, p.name]),
      ],
      "all",
    ),
    from = field("开始日期", "from", "", "date"),
    to = field("结束日期", "to", ctx.today(), "date");
  filters.append(type, from, to);
  box.append(filters, list);
  function show() {
    list.replaceChildren();
    const chosen = type.querySelector("select").value,
      start = from.querySelector("input").value,
      end = to.querySelector("input").value;
    if (start && end && start > end) {
      list.append(empty("开始日期不能晚于结束日期"));
      return;
    }
    const records = [
      ...ctx.data.measurements.map((m) => ({ ...m, kind: "measurement" })),
      ...ctx.data.notes.map((n) => ({ ...n, kind: "note" })),
    ]
      .filter(
        (r) =>
          (!start || r.localDate >= start) &&
          (!end || r.localDate <= end) &&
          (chosen === "all" ||
            (chosen === "notes" ? r.kind === "note" : r.planId === chosen)),
      )
      .sort((a, b) =>
        (b.measuredAt || b.notedAt).localeCompare(a.measuredAt || a.notedAt),
      );
    if (!records.length)
      list.append(
        empty("这个范围还没有记录。每一次记录，都会好好保存在这里。"),
      );
    for (const r of records) {
      const measurement = r.kind === "measurement",
        v = ctx.data.monitoringPlanVersions.find((v) => v.id === r.versionId),
        p = ctx.data.monitoringPlans.find((p) => p.id === r.planId),
        date = zonedParts(new Date(r.measuredAt || r.notedAt), r.timeZone);
      list.append(
        el(
          "article",
          { class: "row" },
          el(
            "div",
            { class: "row-copy" },
            el(
              "p",
              { class: "muted" },
              `${r.localDate} ${date.time} · ${measurement ? v?.nameSnapshot || p?.name : "身体备注"}`,
            ),
            measurement
              ? el(
                  "strong",
                  { class: "record-value" },
                  r.fieldValues
                    .map((f) => `${f.label} ${f.value} ${f.unit}`)
                    .join(" · "),
                )
              : el("strong", {}, r.tags.join("、") || "身体感受"),
            el("p", { class: "note-text" }, measurement ? r.note : r.text),
          ),
          el(
            "div",
            { class: "actions" },
            button("修改", () =>
              measurement
                ? measurementForm(ctx, p, v, null, r)
                : noteForm(ctx, r),
            ),
            button(
              "删除",
              async () => {
                if (confirm("确认删除这条记录？删除后无法撤销。"))
                  await ctx.commit([
                    {
                      store: measurement ? "measurements" : "notes",
                      delete: r.id,
                    },
                  ]);
              },
              "quiet",
            ),
          ),
        ),
      );
    }
  }
  filters.addEventListener("change", show);
  show();
  return box;
}
function recurrenceFields(body, version) {
  const r = version?.recurrence || { type: "daily" },
    wrap = el("div", { class: "form-body" });
  wrap.append(
    select(
      "频率",
      "recurrence",
      [
        ["daily", "每天"],
        ["weekly_days", "每周指定星期"],
        ["weekly_target", "每周目标次数"],
        ["interval_days", "每隔 N 天"],
        ["as_needed", "按需"],
      ],
      r.type,
    ),
    field(
      "间隔天数（每隔 N 天时使用）",
      "interval",
      r.interval || 2,
      "number",
      { min: 1, max: 1200 },
    ),
    field("每周目标次数", "target", r.target || 3, "number", {
      min: 1,
      max: 7,
    }),
    field("每周最低次数", "min", r.min || 2, "number", { min: 1, max: 7 }),
    el(
      "div",
      { class: "checks" },
      [1, 2, 3, 4, 5, 6, 0].map((day) =>
        el(
          "label",
          { class: "check" },
          el("input", {
            type: "checkbox",
            name: "days",
            value: day,
            checked: r.days?.includes(day),
          }),
          `周${["日", "一", "二", "三", "四", "五", "六"][day]}`,
        ),
      ),
    ),
  );
  body.append(wrap);
}
export function monitoringEditor(ctx, plan = null) {
  const old = plan
    ? currentVersion(ctx.data, "monitoring", plan.id, ctx.today()) ||
      ctx.data.monitoringPlanVersions.filter((v) => v.planId === plan.id).at(-1)
    : null;
  modal(
    plan ? "修改监测项目" : "新增监测项目",
    (body) => {
      body.append(
        field("项目名称", "name", plan?.name || "", "text", {
          required: true,
          maxlength: 80,
        }),
      );
      const fieldList = el("div", { class: "form-body" });
      const addField = (
        f = { fieldId: id(), label: "", unit: "", precision: 1 },
      ) => {
        const row = el(
          "div",
          { class: "field-editor", "data-field-id": f.fieldId },
          el(
            "div",
            { class: "two" },
            field("指标名称", "label", f.label, "text", {
              required: true,
              maxlength: 80,
            }),
            field("单位", "unit", f.unit, "text", { maxlength: 30 }),
          ),
          select(
            "小数位数",
            "precision",
            Array.from({ length: 7 }, (_, i) => [
              i,
              i ? `${i} 位小数` : "整数",
            ]),
            f.precision,
          ),
          el(
            "label",
            { class: "check" },
            el("input", {
              type: "checkbox",
              name: "fieldTrend",
              checked: f.trendEnabled !== false,
            }),
            "此指标可查看趋势",
          ),
          button("移除此指标", () => row.remove(), "quiet"),
        );
        fieldList.append(row);
      };
      for (const f of old?.fields || [
        { fieldId: id(), label: "", unit: "", precision: 1 },
      ])
        addField(f);
      body.append(
        fieldList,
        button("增加数值指标", () => addField()),
      );
      recurrenceFields(body, old);
      const slotList = el("div", { class: "form-body" });
      const addSlot = (s = { slotId: id(), label: "", time: "" }) => {
        const row = el(
          "div",
          { class: "field-editor", "data-slot-id": s.slotId },
          el(
            "div",
            { class: "two" },
            field("时段标签", "slotLabel", s.label, "text", {
              required: true,
              maxlength: 80,
            }),
            field("时间（选填）", "slotTime", s.time, "time"),
          ),
          button("移除此时段", () => row.remove(), "quiet"),
        );
        slotList.append(row);
      };
      for (const s of old?.slots || [{ slotId: id(), label: "早晨", time: "" }])
        addSlot(s);
      body.append(
        field("开始日期", "startDate", old?.startDate || ctx.today(), "date", {
          required: true,
        }),
        slotList,
        button("增加时段", () => addSlot()),
        el(
          "label",
          { class: "check" },
          el("input", {
            type: "checkbox",
            name: "homeVisible",
            checked: old?.homeVisible !== false,
          }),
          "在首页显示",
        ),
        el(
          "label",
          { class: "check" },
          el("input", {
            type: "checkbox",
            name: "trendEnabled",
            checked: old?.trendEnabled !== false,
          }),
          "显示趋势",
        ),
        el(
          "p",
          { class: "muted" },
          "修改从今天起生效；历史数据保留。单位改变后建立独立数值序列。",
        ),
      );
    },
    async (fd, form) => {
      const name = fd.get("name").trim();
      if (!name) throw Error("请填写项目名称");
      const fields = [...form.querySelectorAll("[data-field-id]")].map(
        (row) => {
          const fieldId = row.dataset.fieldId,
            label = row.querySelector("[name=label]").value.trim(),
            unit = row.querySelector("[name=unit]").value.trim(),
            precision = Number(row.querySelector("[name=precision]").value);
          return {
            fieldId: old?.fields.some(
              (f) => f.fieldId === fieldId && f.unit !== unit,
            )
              ? id()
              : fieldId,
            label,
            unit,
            precision,
            trendEnabled: row.querySelector("[name=fieldTrend]").checked,
          };
        },
      );
      if (!fields.length || fields.some((f) => !f.label))
        throw Error("至少保留一个有名称的指标");
      const r = { type: fd.get("recurrence") };
      if (r.type === "interval_days") {
        r.interval = Number(fd.get("interval"));
        if (
          !Number.isInteger(r.interval) ||
          r.interval < 1 ||
          r.interval > 1200
        )
          throw Error("间隔应为 1–1200 天");
      }
      if (r.type === "weekly_days") {
        r.days = fd.getAll("days").map(Number);
        if (!r.days.length) throw Error("请选择星期");
      }
      if (r.type === "weekly_target") {
        r.target = Number(fd.get("target"));
        r.min = Number(fd.get("min"));
        if (r.min > r.target) throw Error("最低次数不能大于目标次数");
      }
      const slots = [...form.querySelectorAll("[data-slot-id]")].map((row) => ({
        slotId: row.dataset.slotId,
        label: row.querySelector("[name=slotLabel]").value.trim(),
        time: row.querySelector("[name=slotTime]").value,
      }));
      if (
        !slots.length ||
        slots.some((s) => !s.label) ||
        new Set(slots.map((s) => s.label)).size !== slots.length
      )
        throw Error("请填写不重复的时段标签");
      const p = {
        ...plan,
        id: plan?.id || id(),
        profileId: ctx.profile(),
        name,
        active: true,
        createdAt: plan?.createdAt || now(),
        updatedAt: now(),
      };
      const v = {
        id: id(),
        planId: p.id,
        profileId: ctx.profile(),
        nameSnapshot: name,
        fields,
        recurrence: r,
        slots,
        startDate: fd.get("startDate"),
        effectiveFrom: ctx.today(),
        effectiveTo: null,
        homeVisible: fd.has("homeVisible"),
        trendEnabled: fd.has("trendEnabled"),
        createdAt: now(),
      };
      await ctx.commit(
        plan
          ? versionChanges(ctx.data, "monitoring", p, v, ctx.today())
          : [
              { store: "monitoringPlans", value: p },
              { store: "monitoringPlanVersions", value: v },
            ],
      );
    },
  );
}
export function monitoringSettings(ctx) {
  const card = section(
    "监测项目",
    el(
      "p",
      { class: "muted" },
      "血压与心率合并录入，趋势分别查看。停用后仍保留历史。",
    ),
  );
  for (const p of ctx.data.monitoringPlans) {
    const v = currentVersion(ctx.data, "monitoring", p.id, ctx.today());
    card.append(
      el(
        "div",
        { class: "row" },
        el(
          "div",
          { class: "row-copy" },
          el("strong", {}, p.name),
          el(
            "p",
            { class: "muted" },
            v ? recurrenceLabel(v.recurrence) : "已暂停",
          ),
          pill(p.active ? "使用中" : "已停用", p.active ? "" : "gray"),
        ),
        el(
          "div",
          { class: "actions" },
          button("修改", () => monitoringEditor(ctx, p)),
          button(
            p.active ? "停用" : "启用",
            async () => {
              await ctx.commit([
                {
                  store: "monitoringPlans",
                  value: { ...p, active: !p.active, updatedAt: now() },
                },
              ]);
            },
            "quiet",
          ),
        ),
      ),
    );
  }
  card.append(button("新增监测项目", () => monitoringEditor(ctx), "primary"));
  return card;
}
