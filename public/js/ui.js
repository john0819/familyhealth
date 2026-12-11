export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k === "checked" || k === "disabled" || k === "selected") n[k] = v;
    else n.setAttribute(k, v);
  }
  for (const child of children.flat(Infinity))
    if (child !== null && child !== undefined)
      n.append(
        child instanceof Node ? child : document.createTextNode(String(child)),
      );
  return n;
}
const ICON_PATHS = {
  home: ["m3 10 9-7 9 7", "M5 9v11h5v-6h4v6h5V9"],
  records: [
    "M7 3h10a2 2 0 0 1 2 2v16H5V5a2 2 0 0 1 2-2Z",
    "M9 8h6M9 12h6M9 16h4",
  ],
  trends: ["M4 4v16h16", "m7 14 4-4 4 3 5-7"],
  medication: [
    "M8.5 15.5 15.5 8.5",
    "M5 19a5 5 0 0 1 0-7l7-7a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7 0Z",
  ],
  medical: [
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
    "M7 3v4M17 3v4M3 11h18M8 15h2M14 15h2",
  ],
  notes: [
    "M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7",
    "m10 13 1-4 8-8 4 4-8 8-5 1Z",
  ],
  heart: [
    "M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z",
  ],
  sun: [
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
    "M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5",
  ],
  moon: ["M20.9 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10Z"],
  check: ["m5 12 4 4L19 6"],
  arrow: ["M4 12h15m-5-5 5 5-5 5"],
  settings: ["M4 7h16M4 17h16", "M8 4v6M16 14v6"],
  backup: [
    "M12 16V4m-4 4 4-4 4 4",
    "M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5",
  ],
};
export function icon(name, size = 24) {
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg");
  for (const [key, value] of Object.entries({
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.7,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
    class: "icon",
  }))
    svg.setAttribute(key, String(value));
  for (const d of ICON_PATHS[name] || ICON_PATHS.records) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}
export const button = (text, action, cls = "secondary") =>
  el(
    "button",
    {
      type: "button",
      class: cls,
      onclick: async (e) => {
        const b = e.currentTarget;
        if (b.disabled) return;
        b.disabled = true;
        try {
          await action(e);
        } catch (err) {
          toast(err.message || "操作失败，请重试", true);
        } finally {
          b.disabled = false;
        }
      },
    },
    text,
  );
export const pill = (text, cls = "") =>
  el("span", { class: `pill ${cls}` }, text);
export function field(label, name, value = "", type = "text", attrs = {}) {
  return el(
    "label",
    {},
    el("span", {}, label),
    el("input", { name, type, value, ...attrs }),
  );
}
export function select(label, name, options, value) {
  return el(
    "label",
    {},
    el("span", {}, label),
    el(
      "select",
      { name },
      options.map(([val, text]) =>
        el(
          "option",
          { value: val, selected: String(val) === String(value) },
          text,
        ),
      ),
    ),
  );
}
export const textarea = (label, name, value = "") =>
  el(
    "label",
    {},
    el("span", {}, label),
    el("textarea", { name, rows: 3, maxlength: 10000 }, value),
  );
export function toast(message, error = false) {
  const n = document.getElementById("toast");
  n.textContent = message;
  n.className = error ? "toast error" : "toast";
  n.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    n.hidden = true;
  }, 6000);
}
export function modal(title, build, onSave) {
  const dialog = el("dialog", { "aria-label": title }),
    form = el("form", {}),
    body = el("div", { class: "form-body" }),
    err = el("p", { class: "error", role: "alert" });
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  form.append(
    el(
      "div",
      { class: "dialog-head" },
      el("h2", {}, title),
      button("返回", () => {
        if (!form.dataset.dirty || confirm("还有未保存的输入，确认返回？"))
          close();
      }),
    ),
    body,
    err,
  );
  build(body, form, close);
  if (onSave) {
    const save = el("button", { type: "submit", class: "primary" }, "保存");
    form.append(el("div", { class: "dialog-foot" }, save));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (save.disabled) return;
      save.disabled = true;
      err.textContent = "";
      try {
        await onSave(new FormData(form), form);
        form.dataset.dirty = "";
        close();
      } catch (e) {
        err.textContent = e.message || "保存失败，请重试；输入已保留";
        save.disabled = false;
      }
    });
  }
  form.addEventListener("input", () => {
    form.dataset.dirty = "1";
  });
  dialog.addEventListener("cancel", (e) => {
    if (form.dataset.dirty && !confirm("还有未保存的输入，确认返回？"))
      e.preventDefault();
  });
  dialog.addEventListener("close", () => dialog.remove());
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
export const section = (title, ...children) =>
  el("section", { class: "card" }, el("h2", {}, title), ...children);
export const empty = (text) => el("p", { class: "empty" }, text);
