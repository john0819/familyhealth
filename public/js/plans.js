import {
  el,
  button,
  field,
  select,
  textarea,
  modal,
  section,
  pill,
  empty,
} from "./ui.js";
import {
  id,
  now,
  occurrences,
  currentVersion,
  versionChanges,
} from "./model.js";
import {
  addDays,
  datesFor,
  relativeDay,
  recurrenceLabel,
  toInstant,
  zonedParts,
  validDate,
} from "./dates.js";
const titleFor = (kind) => (kind === "medication" ? "周期用药" : "医疗日程");
const statusText = {
  pending: "未完成",
  deferred: "已暂缓",
  booked: "已预约",
  waiting: "待预约",
  completed: "已完成",
  skipped: "已跳过",
  cancelled: "已取消",
};
export function planEditor(ctx, kind, plan = null, { resume = false } = {}) {
  const old = plan
    ? currentVersion(ctx.data, kind, plan.id, ctx.today()) ||
      ctx.data[`${kind}PlanVersions`].filter((v) => v.planId === plan.id).at(-1)
    : null;
  modal(
    `${resume ? "恢复" : plan ? "修改" : "新增"}${titleFor(kind)}`,
    (body) => {
      body.append(
        field(
          kind === "medication" ? "药物名称" : "事项名称",
          "name",
          plan?.name || "",
          "text",
          { required: true, maxlength: 100 },
        ),
        field(
          resume ? "恢复后的首次计划日期" : "首次 / 新起点计划日期",
          "anchorDate",
          resume ? ctx.today() : old?.anchorDate || ctx.today(),
          "date",
          { required: true },
        ),
        select(
          "重复周期",
          "cycle",
          [
            ["once", "仅一次"],
            ["7", "每周（7 天）"],
            ["14", "每两周（14 天）"],
            ["21", "每三周（21 天）"],
            ["28", "每四周（28 天）"],
            ["month", "每月"],
            ["days", "自定义天数"],
            ...(kind === "medical" ? [["months", "自定义月数"]] : []),
          ],
          old?.recurrence.type === "interval_months"
            ? old.recurrence.interval === 1
              ? "month"
              : "months"
            : old?.recurrence.type === "interval_days"
              ? [7, 14, 21, 28].includes(old.recurrence.interval)
                ? String(old.recurrence.interval)
                : "days"
              : "once",
        ),
      );
      const advanced = el(
        "details",
        {},
        el("summary", {}, "更多设置"),
        el(
          "div",
          { class: "form-body" },
          field(
            "自定义间隔数（自定义周期时使用）",
            "interval",
            old?.recurrence.interval || 1,
            "number",
            { min: 1, max: 1200 },
          ),
          ...(kind === "medication"
            ? [
                field(
                  "剂量与单位（按医嘱填写，选填）",
                  "doseText",
                  old?.doseText || "",
                  "text",
                  { maxlength: 200 },
                ),
              ]
            : [
                select(
                  "类型",
                  "type",
                  [
                    ["check", "检查"],
                    ["review", "复查"],
                    ["visit", "复诊"],
                    ["other", "其他"],
                  ],
                  old?.type || "check",
                ),
                field(
                  "医院 / 科室 / 医生（选填）",
                  "hospitalText",
                  old?.hospitalText || "",
                  "text",
                  { maxlength: 300 },
                ),
              ]),
          field("具体时间（选填）", "time", old?.time || "", "time"),
          field(
            "提前提醒天数（首页内）",
            "leadDays",
            old?.leadDays ?? (kind === "medication" ? 3 : 7),
            "number",
            { min: 0, max: 365 },
          ),
          field(
            "结束日期（含当天，选填）",
            "endDate",
            old?.endDate || "",
            "date",
          ),
          textarea("备注", "note", old?.note || ""),
        ),
      );
      body.append(
        advanced,
        el(
          "p",
          { class: "notice" },
          "提醒会在首页显示，打开或回到应用时更新；关闭应用或锁屏时不响铃。使用中的未来计划修改从明天起生效，今天的事项可在本次详情中改期。实际完成时间不会自动改变周期。",
        ),
      );
    },
    async (fd) => {
      const name = fd.get("name").trim(),
        anchorDate = fd.get("anchorDate"),
        cycle = fd.get("cycle"),
        interval = Number(fd.get("interval"));
      if (!name || !validDate(anchorDate)) throw Error("请填写名称和有效日期");
      if (fd.get("endDate") && fd.get("endDate") < anchorDate)
        throw Error("结束日期不能早于起点");
      if (
        anchorDate < ctx.today() &&
        !confirm(
          `首次需要提醒的日期确认为 ${anchorDate}？这将保留从该日起的所有未完成实例，可能产生逾期待办。`,
        )
      )
        throw Error("请选择首个需要提醒的日期");
      const recurrence =
        cycle === "once"
          ? { type: "once" }
          : cycle === "month"
            ? { type: "interval_months", interval: 1 }
            : cycle === "months"
              ? { type: "interval_months", interval }
              : {
                  type: "interval_days",
                  interval: cycle === "days" ? interval : Number(cycle),
                };
      if (
        recurrence.interval &&
        (!Number.isInteger(recurrence.interval) ||
          recurrence.interval < 1 ||
          recurrence.interval > 1200)
      )
        throw Error("周期应为 1–1200 的整数");
      const v = {
        id: id(),
        planId: plan?.id || id(),
        profileId: ctx.profile(),
        nameSnapshot: name,
        doseText: fd.get("doseText") || "",
        type: fd.get("type") || "",
        hospitalText: fd.get("hospitalText") || "",
        recurrence,
        anchorDate,
        time: fd.get("time"),
        leadDays: Number(fd.get("leadDays")),
        note: fd.get("note"),
        effectiveFrom: plan?.active
          ? addDays(ctx.today(), 1)
          : anchorDate < ctx.today() && !plan
            ? anchorDate
            : ctx.today(),
        effectiveTo: null,
        endDate: fd.get("endDate") || null,
        reminderStatus: plan ? "needs_review" : "unset",
        createdAt: now(),
      };
      const next = datesFor(v, anchorDate, addDays(anchorDate, 366)).slice(
        0,
        3,
      );
      if (
        plan &&
        !confirm(
          `修改未来计划：从 ${v.effectiveFrom} 起使用新周期。接下来的原定日期：${next.join("、") || "当前范围内无新实例"}。已有操作和过去实例保留，首页提醒同步更新。确认保存？`,
        )
      )
        throw Error("未修改，请继续核对");
      const p = {
        ...plan,
        id: v.planId,
        profileId: ctx.profile(),
        name,
        active: true,
        createdAt: plan?.createdAt || now(),
        updatedAt: now(),
      };
      await ctx.commit(
        plan
          ? versionChanges(ctx.data, kind, p, v, ctx.today())
          : [
              { store: `${kind}Plans`, value: p },
              { store: `${kind}PlanVersions`, value: v },
            ],
      );
    },
  );
}
export function occurrenceAction(ctx, o) {
  const kind = o.kind,
    dt = ctx.local();
  modal(
    o.snapshot.name,
    (body, form, close) => {
      body.append(
        el(
          "p",
          {},
          `原定 ${o.originalDate}${o.originalDate !== o.scheduledDate ? ` · 改期至 ${o.scheduledDate}` : ""}`,
        ),
        el(
          "p",
          { class: "muted" },
          `${o.snapshot.doseText || o.snapshot.hospitalText || ""} ${o.snapshot.note || ""}`,
        ),
        pill(statusText[o.status] || o.status),
        select(
          "本次状态",
          "status",
          [
            ["pending", "未完成"],
            ...(kind === "medication"
              ? [
                  ["completed", "已用药"],
                  ["deferred", "暂缓"],
                  ["skipped", "跳过"],
                ]
              : [
                  ["waiting", "待预约"],
                  ["booked", "已预约"],
                  ["completed", "已完成"],
                  ["cancelled", "取消"],
                ]),
          ],
          o.status,
        ),
        el(
          "div",
          { class: "two" },
          field(
            "实际完成日期",
            "date",
            o.actualAt
              ? zonedParts(new Date(o.actualAt), ctx.zone()).date
              : dt.date,
            "date",
            { required: true },
          ),
          field(
            "实际完成时间",
            "time",
            o.actualAt
              ? zonedParts(new Date(o.actualAt), ctx.zone()).time
              : dt.time,
            "time",
            { required: true },
          ),
        ),
        field("仅本次改期 / 暂缓至", "scheduledDate", o.scheduledDate, "date", {
          required: true,
        }),
        textarea("本次备注", "note", o.note || ""),
        el(
          "p",
          { class: "notice warn" },
          kind === "medication"
            ? "未记录完成时，请核对医嘱。提前、延迟、跳过均不会改变原定周期；请勿自行决定补服或加倍。"
            : "改期只影响本次；未来周期仍保持原定起点。如需按实际就诊日重新计算，请到「修改未来计划」明确设置新起点。",
        ),
      );
    },
    async (fd) => {
      const status = fd.get("status");
      if (
        ["skipped", "cancelled"].includes(status) &&
        !confirm(
          `确认${status === "skipped" ? "跳过" : "取消"}本次「${o.snapshot.name}」？未来周期不会改变。`,
        )
      )
        throw Error("尚未确认");
      if (
        o.status === "completed" &&
        status !== "completed" &&
        !confirm("确认撤销本次完成记录？")
      )
        throw Error("尚未确认");
      const changedDate = fd.get("scheduledDate") !== o.scheduledDate;
      const { v, ...record } = o;
      const changes = [
        {
          store: "occurrences",
          value: {
            ...record,
            status,
            scheduledDate: fd.get("scheduledDate"),
            actualAt:
              status === "completed"
                ? toInstant(fd.get("date"), fd.get("time"), ctx.zone())
                : null,
            note: fd.get("note"),
            updatedAt: now(),
          },
        },
      ];
      if (changedDate && v)
        changes.push({
          store: `${kind}PlanVersions`,
          value: {
            ...v,
            reminderStatus: "needs_review",
            reminderConfirmedAt: null,
          },
        });
      await ctx.commit(changes);
    },
  );
}
export function occurrenceRow(ctx, o) {
  return el(
    "article",
    { class: "row" },
    el(
      "div",
      { class: "row-copy" },
      el("strong", {}, o.snapshot.name),
      el(
        "p",
        { class: "muted" },
        `${o.scheduledDate}${o.snapshot.time ? " " + o.snapshot.time : ""} · ${relativeDay(o.scheduledDate, ctx.today())}`,
      ),
      o.snapshot.doseText
        ? el("p", { class: "muted" }, o.snapshot.doseText)
        : null,
      el(
        "div",
        {},
        pill(
          statusText[o.status],
          o.scheduledDate < ctx.today() &&
            !["completed", "cancelled", "skipped"].includes(o.status)
            ? "warn"
            : "gray",
        ),
      ),
      o.kind === "medication" &&
        o.scheduledDate < ctx.today() &&
        o.status !== "completed"
        ? el("p", { class: "muted" }, "未记录完成，请核对医嘱")
        : null,
    ),
    button(
      o.status === "completed"
        ? "查看 / 撤销"
        : o.kind === "medication"
          ? "记录用药"
          : "查看 / 记录",
      () => occurrenceAction(ctx, o),
    ),
  );
}
export function plansPage(ctx, kind) {
  const root = el("div", { class: "stack" }),
    plans = section(
      "我的计划",
      button(`新增${titleFor(kind)}`, () => planEditor(ctx, kind), "primary"),
    );
  plans.append(
    el(
      "p",
      { class: "muted" },
      "提醒显示在首页，打开或回到应用时更新；关闭应用或锁屏时不响铃。",
    ),
  );
  for (const p of ctx.data[`${kind}Plans`]) {
    const v =
      currentVersion(ctx.data, kind, p.id, ctx.today()) ||
      ctx.data[`${kind}PlanVersions`].filter((v) => v.planId === p.id).at(-1);
    plans.append(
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
            `${v ? recurrenceLabel(v.recurrence) : ""} · ${p.active ? "使用中" : "已暂停 / 结束"}`,
          ),
          el(
            "p",
            { class: "muted" },
            `首页提前 ${v?.leadDays ?? 0} 天提醒 · 当天及逾期继续显示`,
          ),
        ),
        el(
          "div",
          { class: "actions" },
          button("修改未来计划", () => planEditor(ctx, kind, p)),
          button(
            p.active ? "暂停 / 结束" : "恢复",
            async () => {
              if (!p.active) return planEditor(ctx, kind, p, { resume: true });
              if (
                !confirm(
                  "确认暂停 / 结束？从今天起不再生成新实例；已到期与已操作的事项仍保留。",
                )
              )
                return;
              const changes = [
                {
                  store: `${kind}Plans`,
                  value: { ...p, active: false, updatedAt: now() },
                },
              ];
              for (const occurrence of occurrences(
                ctx.data,
                kind,
                ctx.today(),
              ).filter(
                (o) => o.planId === p.id && o.scheduledDate <= ctx.today(),
              )) {
                const { v, ...saved } = occurrence;
                changes.push({ store: "occurrences", value: saved });
              }
              for (const ver of ctx.data[`${kind}PlanVersions`].filter(
                (x) =>
                  x.planId === p.id &&
                  (!x.effectiveTo || x.effectiveTo >= ctx.today()),
              ))
                changes.push({
                  store: `${kind}PlanVersions`,
                  value: {
                    ...ver,
                    effectiveTo: addDays(ctx.today(), -1),
                    reminderStatus: "needs_review",
                    reminderConfirmedAt: null,
                  },
                });
              await ctx.commit(changes);
            },
            "quiet",
          ),
        ),
      ),
    );
  }
  if (!ctx.data[`${kind}Plans`].length)
    plans.append(
      empty(
        kind === "medication"
          ? "还没有特殊周期用药计划，请按医嘱添加。"
          : "还没有医院日程，添加后会在临近日期时提醒。",
      ),
    );
  const upcoming = section("待办与即将到期"),
    history = el(
      "details",
      {},
      el("summary", {}, "查看已完成 / 跳过 / 取消的历史"),
    );
  const rows = occurrences(ctx.data, kind, ctx.today()),
    pending = rows.filter(
      (o) => !["completed", "skipped", "cancelled"].includes(o.status),
    ),
    completed = rows.filter((o) =>
      ["completed", "skipped", "cancelled"].includes(o.status),
    );
  const overdue = pending.filter(
    (o) => o.scheduledDate < addDays(ctx.today(), -30),
  );
  for (const o of pending.filter((o) => !overdue.includes(o)))
    upcoming.append(occurrenceRow(ctx, o));
  if (overdue.length) {
    const details = el(
      "details",
      {},
      el("summary", {}, `较早逾期 ${overdue.length} 项（展开核对）`),
    );
    for (const o of overdue) details.append(occurrenceRow(ctx, o));
    upcoming.append(details);
  }
  if (!pending.length)
    upcoming.append(
      empty("当前没有待处理事项。未来周期按需计算，列表展示未来一年。"),
    );
  for (const o of completed.reverse()) history.append(occurrenceRow(ctx, o));
  if (!completed.length) history.append(empty("还没有历史记录"));
  upcoming.append(history);
  root.append(plans, upcoming);
  return root;
}
