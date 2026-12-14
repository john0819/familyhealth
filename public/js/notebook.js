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
} from "./ui.js";
import { id, now } from "./model.js";
import {
  NOTEBOOK_KEY,
  notebookItems,
  validateNotebook,
  filterNotebook,
} from "./notebook-data.js";
async function save(ctx, items) {
  const value = validateNotebook({ version: 1, items });
  await ctx.commit([
    { store: "settings", value: { key: NOTEBOOK_KEY, value } },
  ]);
}
function editor(ctx, row = null) {
  modal(
    row ? "修改记事" : "新增记事",
    (body) => {
      const content = textarea("记事内容", "body", row?.body || "");
      content.querySelector("textarea").rows = 9;
      content.querySelector("textarea").maxLength = 20000;
      content.querySelector("textarea").required = true;
      body.append(
        field("标题", "title", row?.title || "", "text", {
          required: true,
          maxlength: 120,
        }),
        field(
          "分类（可自定义）",
          "category",
          row?.category || "日常事项",
          "text",
          { required: true, maxlength: 40, list: "notebook-categories" },
        ),
        el(
          "datalist",
          { id: "notebook-categories" },
          [
            ...new Set([
              "用药注意",
              "就诊准备",
              "检查事项",
              "日常事项",
              ...notebookItems(ctx.data).map((r) => r.category),
            ]),
          ].map((v) => el("option", { value: v })),
        ),
        content,
        el(
          "label",
          { class: "check" },
          el("input", {
            type: "checkbox",
            name: "pinned",
            checked: row?.pinned || false,
          }),
          "置顶，方便经常查看",
        ),
        el("p", { class: "muted" }, "点击保存后存到本机，离线也能查看和修改。"),
      );
    },
    async (fd) => {
      const at = now(),
        next = {
          id: row?.id || id(),
          title: fd.get("title").trim(),
          body: fd.get("body").trim(),
          category: fd.get("category").trim(),
          pinned: fd.has("pinned"),
          archived: row?.archived || false,
          createdAt: row?.createdAt || at,
          updatedAt: at,
        };
      await save(ctx, [
        ...notebookItems(ctx.data).filter((r) => r.id !== next.id),
        next,
      ]);
    },
  );
}
function detail(ctx, row) {
  modal("记事详情", (body, form, close) =>
    body.append(
      el("h3", {}, row.title),
      pill(row.category),
      el("p", { class: "note-text notebook-body" }, row.body),
      el(
        "p",
        { class: "muted" },
        `更新于 ${new Date(row.updatedAt).toLocaleString("zh-CN", { timeZone: ctx.zone() })}`,
      ),
      button(
        "修改这篇记事",
        () => {
          close();
          editor(ctx, row);
        },
        "primary",
      ),
    ),
  );
}
export function notebookPage(ctx) {
  const root = el("div", { class: "stack" }),
    items = notebookItems(ctx.data),
    card = section(
      "我的记事",
      button("＋ 新增记事", () => editor(ctx), "primary"),
    );
  const search = field("搜索记事", "query", "", "search", {
      placeholder: "搜索标题、内容或分类",
    }),
    category = select(
      "筛选分类",
      "category",
      [
        ["", "全部分类"],
        ...[...new Set(items.map((r) => r.category))]
          .sort((a, b) => a.localeCompare(b, "zh-CN"))
          .map((v) => [v, v]),
      ],
      "",
    ),
    archived = select(
      "查看范围",
      "archived",
      [
        ["active", "使用中"],
        ["archived", "已归档"],
      ],
      "active",
    );
  const list = el("div", { class: "notebook-list", "aria-live": "polite" });
  const draw = () => {
    const rows = filterNotebook(
      items,
      search.querySelector("input").value,
      category.querySelector("select").value,
      archived.querySelector("select").value === "archived",
    );
    list.replaceChildren(
      ...rows.map((row) =>
        el(
          "article",
          { class: "notebook-item", "aria-label": row.title },
          el(
            "div",
            { class: "notebook-title" },
            el("h3", {}, row.title),
            row.pinned ? pill("置顶") : null,
          ),
          pill(row.category, "gray"),
          el(
            "p",
            { class: "note-text" },
            row.body.length > 160 ? row.body.slice(0, 160) + "…" : row.body,
          ),
          el(
            "div",
            { class: "actions" },
            button("查看全文", () => detail(ctx, row)),
            button("修改记事", () => editor(ctx, row), "quiet"),
          ),
          el(
            "details",
            {},
            el("summary", {}, `管理「${row.title}」`),
            el(
              "div",
              { class: "actions" },
              button(
                row.pinned ? "取消置顶" : "置顶",
                () =>
                  save(
                    ctx,
                    notebookItems(ctx.data).map((r) =>
                      r.id === row.id
                        ? { ...r, pinned: !r.pinned, updatedAt: now() }
                        : r,
                    ),
                  ),
                "quiet",
              ),
              button(
                row.archived ? "恢复到使用中" : "归档",
                () =>
                  save(
                    ctx,
                    notebookItems(ctx.data).map((r) =>
                      r.id === row.id
                        ? { ...r, archived: !r.archived, updatedAt: now() }
                        : r,
                    ),
                  ),
                "quiet",
              ),
              button(
                "删除记事",
                async () => {
                  if (confirm(`确认删除「${row.title}」？建议先导出完整备份。`))
                    await save(
                      ctx,
                      notebookItems(ctx.data).filter((r) => r.id !== row.id),
                    );
                },
                "danger",
              ),
            ),
          ),
        ),
      ),
    );
    if (!rows.length)
      list.append(
        empty(
          items.length
            ? "没有符合条件的记事，试试其他关键词或分类。"
            : "把用药注意、就诊准备或生活里的小事记在这里，方便随时翻看。",
        ),
      );
  };
  search.querySelector("input").addEventListener("input", draw);
  category.querySelector("select").addEventListener("change", draw);
  archived.querySelector("select").addEventListener("change", draw);
  card.append(
    el("div", { class: "filters spacer" }, search, category, archived),
    list,
  );
  root.append(
    card,
    el(
      "p",
      { class: "footnote" },
      "记事本与按日期记录的「身体备注」分开保存；内容会随完整 JSON 备份导出，也可导出 CSV 查看。",
    ),
  );
  draw();
  return root;
}
export function notebookCard(ctx) {
  const items = filterNotebook(notebookItems(ctx.data)).slice(0, 3),
    card = section(
      "随手记事",
      el("p", { class: "muted" }, "注意事项、就诊准备，记下来就不怕忘。"),
      el(
        "div",
        { class: "actions" },
        button("＋ 新增记事", () => editor(ctx)),
        el("a", { href: "#notebook", class: "button quiet" }, "打开记事本"),
      ),
    );
  for (const row of items) {
    const b = button("", () => detail(ctx, row), "notebook-shortcut");
    b.append(
      el("strong", {}, row.title),
      ...(row.pinned ? [pill("置顶")] : []),
    );
    card.append(b);
  }
  return card;
}
