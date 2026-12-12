import {
  el,
  button,
  field,
  textarea,
  select,
  modal,
  section,
  empty,
  pill,
  toast,
  icon,
} from "./ui.js";
import { id, now } from "./model.js";
import { download } from "./backup.js";
import {
  GUIDE_KEY,
  guideItems,
  validateGuide,
  parseGuideFile,
  guideFile,
  sortedGuideItems,
} from "./medication-guide-data.js";

async function saveGuide(ctx, items) {
  const value = validateGuide({ version: 1, items });
  await ctx.commit([{ store: "settings", value: { key: GUIDE_KEY, value } }]);
}
function editor(ctx, kind, row = null) {
  modal(
    row
      ? "修改用药说明"
      : kind === "daily"
        ? "新增每日用药说明"
        : "新增周期用药说明",
    (body) => {
      body.append(
        select(
          "分类",
          "kind",
          [
            ["daily", "每日用药"],
            ["periodic", "周期用药"],
          ],
          row?.kind || kind,
        ),
        field("药物名称", "name", row?.name || "", "text", {
          required: true,
          maxlength: 100,
        }),
        field("每次用量（保留单位与片数）", "dose", row?.dose || "", "text", {
          required: true,
          maxlength: 300,
          placeholder: "照医嘱填写，如每次几片、每片规格",
        }),
        el(
          "div",
          { class: "two" },
          field("具体时间（选填）", "time", row?.time || "", "time"),
          field("服用时机", "timing", row?.timing || "", "text", {
            maxlength: 200,
            placeholder: "如早餐前、早餐后、晚上",
          }),
        ),
        field(
          "周期安排（周期用药必填）",
          "schedule",
          row?.schedule || "",
          "text",
          { maxlength: 500, placeholder: "如每周固定一天；具体日期按医嘱填写" },
        ),
        textarea("特别说明 / 注意事项", "note", row?.note || ""),
        el(
          "label",
          { class: "check" },
          el("input", {
            type: "checkbox",
            name: "active",
            checked: row?.active ?? true,
          }),
          "在用药说明中展示",
        ),
        el(
          "p",
          { class: "notice" },
          "请照医嘱填写。本页用于查看说明；修改这里不会自动改变周期提醒或生成服药完成记录。",
        ),
      );
    },
    async (fd) => {
      const at = now();
      const next = {
        id: row?.id || id(),
        kind: fd.get("kind"),
        name: fd.get("name").trim(),
        dose: fd.get("dose").trim(),
        time: fd.get("time"),
        timing: fd.get("timing").trim(),
        schedule: fd.get("schedule").trim(),
        note: fd.get("note").trim(),
        active: fd.has("active"),
        createdAt: row?.createdAt || at,
        updatedAt: at,
      };
      await saveGuide(ctx, [
        ...guideItems(ctx.data).filter((r) => r.id !== next.id),
        next,
      ]);
    },
  );
}
function itemCard(ctx, row, { preview = false } = {}) {
  return el(
    "article",
    {
      class: `guide-item${row.active ? "" : " guide-inactive"}`,
      "aria-label": `${row.name}用药说明`,
    },
    el(
      "div",
      { class: "guide-item-top" },
      el("h3", {}, row.name),
      !row.active ? pill("已隐藏", "gray") : null,
    ),
    el("p", { class: "guide-dose" }, row.dose),
    row.kind === "periodic"
      ? el("p", { class: "guide-schedule" }, row.schedule)
      : null,
    row.kind === "periodic" && (row.time || row.timing)
      ? el(
          "p",
          { class: "muted" },
          [row.time, row.timing].filter(Boolean).join(" · "),
        )
      : null,
    row.kind === "daily" && row.schedule
      ? el("p", { class: "muted" }, row.schedule)
      : null,
    row.note ? el("p", { class: "note-text muted" }, row.note) : null,
    !preview
      ? el(
          "details",
          { class: "guide-manage" },
          el("summary", {}, `管理「${row.name}」`),
          el(
            "div",
            { class: "actions" },
            button("修改说明", () => editor(ctx, row.kind, row)),
            button(
              row.active ? "隐藏" : "重新展示",
              async () =>
                saveGuide(
                  ctx,
                  guideItems(ctx.data).map((r) =>
                    r.id === row.id
                      ? { ...r, active: !r.active, updatedAt: now() }
                      : r,
                  ),
                ),
              "quiet",
            ),
            button(
              "删除说明",
              async () => {
                if (
                  confirm(
                    `确认删除「${row.name}」这条用药说明？周期提醒和完成历史保留。`,
                  )
                )
                  await saveGuide(
                    ctx,
                    guideItems(ctx.data).filter((r) => r.id !== row.id),
                  );
              },
              "danger",
            ),
          ),
        )
      : null,
  );
}
function previewImport(ctx, incoming) {
  modal(
    "核对导入的用药说明",
    (body, form, close) => {
      body.append(
        el(
          "p",
          { class: "notice" },
          `共 ${incoming.items.length} 项。请逐项与现行医嘱核对药名、用量及时间，尤其是尚未确定的每周日期。导入只替换用药说明，不改变已有提醒和健康记录。`,
        ),
      );
      for (const kind of ["daily", "periodic"]) {
        const group = section(kind === "daily" ? "每日用药" : "周期用药");
        for (const row of sortedGuideItems(
          incoming.items.filter((r) => r.kind === kind),
        )) {
          group.append(
            el(
              "p",
              { class: "guide-time" },
              [row.time, row.timing].filter(Boolean).join(" · "),
            ),
            itemCard(ctx, row, { preview: true }),
          );
        }
        body.append(group);
      }
      body.append(
        el(
          "label",
          { class: "check" },
          el("input", { type: "checkbox", name: "reviewed", required: true }),
          "我已按现行医嘱核对，确认导入这些说明",
        ),
      );
    },
    async (fd) => {
      if (!fd.has("reviewed")) throw Error("请先核对并确认");
      if (
        guideItems(ctx.data).length &&
        !confirm(
          "将替换本机现有用药说明，其他记录不变。确认已导出需要保留的说明？",
        )
      )
        throw Error("尚未替换");
      await saveGuide(ctx, incoming.items);
    },
  );
}
export function medicationGuidePage(ctx) {
  const root = el("div", { class: "stack" });
  const intro = section(
    "用药说明",
    el(
      "p",
      { class: "muted" },
      "把时间和用量记清楚，每次查看更安心。按现行医嘱填写和调整。",
    ),
  );
  const input = el("input", {
    type: "file",
    accept: ".json,application/json",
    "aria-label": "选择用药说明文件",
    class: "guide-file",
  });
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw Error("用药说明文件不能超过 2 MB");
      previewImport(ctx, parseGuideFile(JSON.parse(await file.text())));
    } catch (e) {
      toast(e.message || "文件读取失败", true);
    } finally {
      input.value = "";
    }
  });
  intro.append(
    el(
      "div",
      { class: "actions" },
      button("导入用药说明", () => input.click(), "quiet"),
      button(
        "导出用药说明",
        () =>
          download(
            JSON.stringify(guideFile(guideItems(ctx.data)), null, 2),
            `family-health-medication-guide-${ctx.today()}.json`,
            "application/json",
          ),
        "quiet",
      ),
    ),
    input,
  );
  root.append(intro);
  const items = guideItems(ctx.data);
  for (const kind of ["daily", "periodic"]) {
    const rows = items.filter((r) => r.kind === kind && r.active);
    const group = section(kind === "daily" ? "每日用药" : "周期用药");
    group.append(
      button(
        kind === "daily" ? "＋ 新增每日用药" : "＋ 新增周期用药",
        () => editor(ctx, kind),
        "secondary",
      ),
    );
    if (!rows.length)
      group.append(empty("还没有用药说明，可以自行新增或导入已核对的药单。"));
    if (kind === "daily") {
      const times = new Map();
      for (const row of sortedGuideItems(rows)) {
        const key = [row.time, row.timing].filter(Boolean).join(" · ");
        if (!times.has(key)) times.set(key, []);
        times.get(key).push(row);
      }
      for (const [time, meds] of times)
        group.append(
          el(
            "section",
            { class: "guide-time-group" },
            el("h3", { class: "guide-time" }, icon("sun", 22), time),
            el(
              "div",
              { class: "guide-items" },
              meds.map((r) => itemCard(ctx, r)),
            ),
          ),
        );
    } else
      group.append(
        el(
          "div",
          { class: "guide-items spacer" },
          sortedGuideItems(rows).map((r) => itemCard(ctx, r)),
        ),
      );
    root.append(group);
  }
  const hidden = items.filter((r) => !r.active);
  if (hidden.length)
    root.append(
      el(
        "details",
        { class: "card" },
        el("summary", {}, `已隐藏的说明（${hidden.length}）`),
        hidden.map((r) => itemCard(ctx, r)),
      ),
    );
  root.append(
    el(
      "p",
      { class: "footnote" },
      "说明会随完整 JSON 备份保存，也可单独导出。周期提醒在「周期提醒与记录」中另行管理，本页不会自动安排尚未确定的日期。",
    ),
  );
  return root;
}
