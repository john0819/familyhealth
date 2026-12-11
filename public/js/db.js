export const STORES = [
  "profiles",
  "settings",
  "monitoringPlans",
  "monitoringPlanVersions",
  "measurements",
  "medicationPlans",
  "medicationPlanVersions",
  "medicalPlans",
  "medicalPlanVersions",
  "occurrences",
  "notes",
];
export const keyFor = (s) =>
  s === "settings" ? "key" : s === "occurrences" ? "instanceKey" : "id";
let connection;
export function openDB() {
  if (connection) return Promise.resolve(connection);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("family-health", 1);
    req.onupgradeneeded = () => {
      for (const s of STORES) {
        const store = req.result.createObjectStore(s, { keyPath: keyFor(s) });
        if (!["settings", "profiles"].includes(s))
          store.createIndex("profileId", "profileId");
        if (s === "measurements" || s === "notes")
          store.createIndex("profileDate", ["profileId", "localDate"]);
        if (s.endsWith("Versions")) store.createIndex("planId", "planId");
      }
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => {
      globalThis.dispatchEvent?.(new Event("databaseblocked"));
    };
    req.onsuccess = () => {
      connection = req.result;
      connection.onversionchange = () => {
        connection.close();
        connection = null;
        globalThis.dispatchEvent?.(new Event("databaseblocked"));
      };
      resolve(connection);
    };
  });
}
export function transaction(db, stores, mode, callback) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error || Error("保存失败，原数据未更改"));
    tx.onerror = () => {};
    try {
      result = callback(tx);
    } catch (e) {
      tx.abort();
      reject(e);
    }
  });
}
export async function readAll() {
  const db = await openDB(),
    data = {};
  await transaction(db, STORES, "readonly", (tx) => {
    for (const s of STORES) {
      const req = tx.objectStore(s).getAll();
      req.onsuccess = () => {
        data[s] = req.result;
      };
    }
  });
  data.monitoringPlans.sort(
    (a, b) =>
      (a.sortOrder ?? 99) - (b.sortOrder ?? 99) ||
      (a.createdAt || "").localeCompare(b.createdAt || ""),
  );
  data.monitoringPlanVersions.sort(
    (a, b) =>
      data.monitoringPlans.findIndex((p) => p.id === a.planId) -
        data.monitoringPlans.findIndex((p) => p.id === b.planId) ||
      a.effectiveFrom.localeCompare(b.effectiveFrom),
  );
  return data;
}
export async function write(changes) {
  const db = await openDB();
  await transaction(
    db,
    [...new Set(changes.map((x) => x.store))],
    "readwrite",
    (tx) => {
      for (const c of changes) {
        const s = tx.objectStore(c.store);
        if (c.delete !== undefined) s.delete(c.delete);
        else s.put(c.value);
      }
    },
  );
}
export async function initialize(defaults) {
  const db = await openDB();
  await transaction(db, STORES, "readwrite", (tx) => {
    const req = tx.objectStore("profiles").count();
    req.onsuccess = () => {
      if (req.result === 0) {
        for (const [store, rows] of Object.entries(defaults))
          for (const row of rows) tx.objectStore(store).add(row);
      }
    };
  });
}
export async function replaceAll(data) {
  const db = await openDB();
  await transaction(db, STORES, "readwrite", (tx) => {
    for (const s of STORES) {
      const st = tx.objectStore(s);
      st.clear();
      for (const row of data[s]) st.add(row);
    }
  });
}
