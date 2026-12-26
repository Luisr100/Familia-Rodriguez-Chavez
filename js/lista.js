import { uid } from "./money.js";
import { createSync } from "./sync.js";

const LIST_KEY = "fr-lista-v1";
const DEVICE_KEY = "fr-device-v1";

export const STANDARD = [
  "Huevos",
  "Avena",
  "Mantequilla",
  "Leche",
  "Mayonesa",
  "Tomates",
  "Zanahoria",
  "Cilantro",
  "Repollo",
  "Suavizante de bebé",
  "Papel higiénico",
  "Carne molida de res 95/5",
  "Pimientos",
  "Plátanos",
  "Yuca"
];

const app = document.getElementById("app");
const toasts = document.getElementById("toasts");

const state = {
  device: null,
  list: emptyList(),
  live: { state: "offline", detail: "", peers: 0 },
  error: "",
  sync: null,
  standardOpen: false,
  standardEditId: "",
  standardDraft: "",
  standardAdd: "",
  qtyEditId: "",
  qtyDraft: ""
};

function defaultStandard() {
  return STANDARD.map((name, index) => ({
    id: `std-${index + 1}`,
    name,
    order: index,
    deleted: false,
    updatedAt: 1
  }));
}

function emptyList() {
  return { meta: { updatedAt: 0 }, items: [], standard: defaultStandard() };
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveList() {
  localStorage.setItem(LIST_KEY, JSON.stringify(state.list));
}

function saveDevice() {
  localStorage.setItem(DEVICE_KEY, JSON.stringify(state.device));
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  toasts.appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

function byOrder(a, b) {
  return Number(a.order || 0) - Number(b.order || 0) || String(a.id || "").localeCompare(String(b.id || ""));
}

function activeItems(list = state.list) {
  return (list.items || []).filter((item) => !item.deleted);
}

function activeStandard(list = state.list) {
  return (list.standard || []).filter((item) => !item.deleted);
}

function orderedStandard(list = state.list) {
  return activeStandard(list).slice().sort(byOrder);
}

function nextOrder(entries) {
  return entries.reduce((max, entry) => Math.max(max, Number(entry.order || 0)), -1) + 1;
}

function rewriteOrder(entries) {
  const now = Date.now();
  entries.forEach((entry, index) => {
    if (Number(entry.order) !== index) {
      entry.order = index;
      entry.updatedAt = now;
    }
  });
}

function shoppingOrder(item, list = state.list) {
  const match = activeStandard(list).find((entry) => entry.name.toLowerCase() === String(item.name || "").toLowerCase());
  if (match) return Number(match.order || 0);
  return Number(item.order || 0) + 1000;
}

function orderedShopping(list = state.list) {
  return activeItems(list).slice().sort((a, b) => shoppingOrder(a, list) - shoppingOrder(b, list) || String(a.id).localeCompare(String(b.id)));
}

function itemQty(item) {
  const qty = Math.floor(Number(item?.qty));
  if (!Number.isFinite(qty) || qty < 1) return 1;
  return Math.min(999, qty);
}

function parseQty(value) {
  const clean = String(value ?? "").trim();
  if (!clean) return null;
  if (!/^\d+$/.test(clean)) return null;
  const qty = Number(clean);
  if (!Number.isFinite(qty) || qty < 1) return null;
  return Math.min(999, qty);
}

function mergeById(localItems, remoteItems) {
  const byId = new Map();
  for (const item of [...(localItems || []), ...(remoteItems || [])]) {
    if (!item?.id) continue;
    const current = byId.get(item.id);
    if (!current || Number(item.updatedAt || 0) >= Number(current.updatedAt || 0)) {
      byId.set(item.id, { ...item });
    }
  }
  return [...byId.values()];
}

function mergeNamed(local, remote, key, fallback) {
  const localHas = Array.isArray(local?.[key]);
  const remoteHas = Array.isArray(remote?.[key]);
  if (localHas && remoteHas) return mergeById(local[key], remote[key]);
  if (localHas) return local[key].map((item) => ({ ...item }));
  if (remoteHas) return remote[key].map((item) => ({ ...item }));
  return fallback();
}

function flattenLots(list) {
  const lots = (list.lots || []).filter((lot) => !lot.deleted).slice().sort(byOrder);
  if (!lots.length) {
    if (Array.isArray(list.lots) && list.lots.length) list.lots = [];
    return false;
  }
  const active = (list.standard || []).filter((item) => !item.deleted);
  const used = new Set();
  const ordered = [];
  for (const lot of lots) {
    for (const item of active.filter((entry) => entry.lotId === lot.id).sort(byOrder)) {
      ordered.push(item);
      used.add(item.id);
    }
  }
  ordered.push(...active.filter((item) => !used.has(item.id)).sort(byOrder));
  const now = Date.now();
  ordered.forEach((item, index) => {
    item.order = index;
    item.lotId = "";
    item.updatedAt = now;
  });
  for (const item of list.items || []) {
    const match = ordered.find((entry) => entry.name.toLowerCase() === String(item.name || "").toLowerCase());
    if (match) {
      item.order = match.order;
      item.lotId = "";
      item.updatedAt = now;
    }
  }
  list.lots = [];
  list.meta = list.meta || {};
  list.meta.updatedAt = now;
  return true;
}

function mergeLists(local, remote) {
  return ensureLayout({
    meta: {
      updatedAt: Math.max(Number(local?.meta?.updatedAt || 0), Number(remote?.meta?.updatedAt || 0))
    },
    items: mergeById(local?.items, remote?.items),
    standard: mergeNamed(local, remote, "standard", defaultStandard),
    lots: mergeNamed(local, remote, "lots", () => [])
  });
}

function newerThanRemote(mergedItems, remoteItems) {
  const remoteById = new Map((remoteItems || []).map((item) => [item.id, item]));
  return (mergedItems || []).some((item) => {
    const other = remoteById.get(item.id);
    return !other || Number(item.updatedAt || 0) > Number(other.updatedAt || 0);
  });
}

function ensureLayout(list) {
  if (!Array.isArray(list.standard)) list.standard = defaultStandard();
  if (!Array.isArray(list.items)) list.items = [];
  if (!Array.isArray(list.lots)) list.lots = [];
  list.standard.forEach((item, index) => {
    if (item.order == null) item.order = index;
  });
  list.items.forEach((item, index) => {
    if (item.order == null) item.order = index;
    item.qty = itemQty(item);
  });
  flattenLots(list);
  rewriteOrder(orderedStandard(list));
  return list;
}

function touch() {
  state.list.meta.updatedAt = Date.now();
  saveList();
  state.sync?.publish(state.list);
}

function roomPin() {
  return `${state.device.pin}|lista-supermercado`;
}

function applyRemote(remote) {
  if (!remote || !Array.isArray(remote.items)) return;
  const before = new Map(activeItems().map((item) => [item.id, item.checked]));
  const merged = mergeLists(state.list, remote);
  const remoteLacksStandard = !Array.isArray(remote.standard);
  const remoteHasLots = Array.isArray(remote.lots) && remote.lots.some((lot) => !lot.deleted);
  const mergedNewer = newerThanRemote(merged.items, remote.items)
    || newerThanRemote(merged.standard, remote.standard)
    || (merged.meta.updatedAt || 0) > (remote.meta?.updatedAt || 0);
  if (remoteLacksStandard || remoteHasLots) {
    merged.meta.updatedAt = Math.max(Number(merged.meta.updatedAt || 0), Date.now());
  }
  state.list = merged;
  saveList();
  if (remoteLacksStandard || remoteHasLots || mergedNewer) {
    state.sync?.publish(state.list);
  }
  const changed = activeItems().find((item) => before.has(item.id) && before.get(item.id) !== item.checked);
  if (changed?.checkedBy && changed.checkedBy !== state.device.person) {
    toast(`${changed.checkedBy} marcó ${changed.name}`);
  }
  if (state.standardEditId && !activeStandard().some((item) => item.id === state.standardEditId)) {
    state.standardEditId = "";
    state.standardDraft = "";
  }
  if (state.qtyEditId && !activeItems().some((item) => item.id === state.qtyEditId)) {
    state.qtyEditId = "";
    state.qtyDraft = "";
  }
  render();
}

function startSync() {
  state.sync?.stop();
  if (!state.device?.pin) return;
  state.sync = createSync({
    pin: roomPin(),
    deviceId: state.device.deviceId,
    onLedger: applyRemote,
    onStatus: (live) => {
      state.live = live;
      const pill = document.querySelector(".live");
      if (!pill) return;
      pill.classList.toggle("on", live.state === "live");
      pill.lastChild.textContent = live.state === "live"
        ? (live.peers ? "En vivo con el otro teléfono" : "Lista en vivo")
        : (live.detail || "Sin enlace en vivo");
    }
  });
  state.sync.start().then(() => {
    if (state.sync) state.sync.resync(state.list);
  });
}

function addItem(name) {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) return false;
  const existing = activeItems().find((item) => item.name.toLowerCase() === clean.toLowerCase());
  if (existing) {
    if (existing.checked) {
      existing.checked = false;
      existing.checkedBy = "";
      existing.updatedAt = Date.now();
      touch();
    }
    return true;
  }
  const match = activeStandard().find((item) => item.name.toLowerCase() === clean.toLowerCase());
  state.list.items.push({
    id: uid(),
    name: clean.slice(0, 80),
    order: match ? Number(match.order || 0) : nextOrder(activeItems()),
    qty: 1,
    checked: false,
    checkedBy: "",
    deleted: false,
    updatedAt: Date.now()
  });
  touch();
  return true;
}

function cleanName(name) {
  return String(name || "").trim().replace(/\s+/g, " ").slice(0, 80);
}

function addStandardItem(name) {
  const clean = cleanName(name);
  if (!clean) return false;
  const existing = activeStandard().find((item) => item.name.toLowerCase() === clean.toLowerCase());
  if (existing) {
    toast("Ese artículo ya está en la lista de siempre.");
    return false;
  }
  const revived = (state.list.standard || []).find((item) => item.deleted && item.name.toLowerCase() === clean.toLowerCase());
  if (revived) {
    revived.deleted = false;
    revived.name = clean;
    revived.order = nextOrder(activeStandard());
    revived.updatedAt = Date.now();
  } else {
    state.list.standard.push({
      id: uid(),
      name: clean,
      order: nextOrder(activeStandard()),
      deleted: false,
      updatedAt: Date.now()
    });
  }
  touch();
  return true;
}

function renameStandardItem(id, name) {
  const clean = cleanName(name);
  if (!clean) return false;
  const item = (state.list.standard || []).find((entry) => entry.id === id && !entry.deleted);
  if (!item) return false;
  const clash = activeStandard().find((entry) => entry.id !== id && entry.name.toLowerCase() === clean.toLowerCase());
  if (clash) {
    toast("Ese artículo ya está en la lista de siempre.");
    return false;
  }
  item.name = clean;
  item.updatedAt = Date.now();
  touch();
  return true;
}

function removeStandardItem(id) {
  const item = (state.list.standard || []).find((entry) => entry.id === id && !entry.deleted);
  if (!item) return;
  item.deleted = true;
  item.updatedAt = Date.now();
  if (state.standardEditId === id) {
    state.standardEditId = "";
    state.standardDraft = "";
  }
  rewriteOrder(orderedStandard());
  touch();
}

function moveStandardItem(id, direction) {
  const group = orderedStandard();
  const index = group.findIndex((entry) => entry.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= group.length) return;
  const swap = group[index];
  group[index] = group[next];
  group[next] = swap;
  rewriteOrder(group);
  touch();
}

function liveMarkup() {
  const liveOn = state.live.state === "live";
  return `
    <div class="live-bar">
      <p class="live ${liveOn ? "on" : ""}"><i></i><span>${liveOn ? (state.live.peers ? "En vivo con el otro teléfono" : "Lista en vivo") : esc(state.live.detail || "Conectando la lista…")}</span></p>
      <button type="button" class="ghost live-super" id="standardEditBtn">Lista del Super</button>
    </div>
  `;
}

function headerMarkup() {
  return `
    <header class="top">
      <div class="brand" data-menu-slot>
        <div>
          <a href="index.html"><strong>Lista del supermercado</strong></a>
          <small>${esc(state.device.person)}</small>
        </div>
      </div>
      <a class="ghost" href="gastos.html">Control de Gastos</a>
    </header>
  `;
}

function bindStandardToggle() {
  document.getElementById("standardEditBtn")?.addEventListener("click", () => {
    state.standardOpen = !state.standardOpen;
    state.standardEditId = "";
    state.standardDraft = "";
    render();
  });
}

function orderButtons(id, index, total) {
  return `
    <div class="order-btns">
      <button type="button" class="ghost order-btn" data-std-up="${esc(id)}" ${index === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
      <button type="button" class="ghost order-btn" data-std-down="${esc(id)}" ${index === total - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
    </div>
  `;
}

function numberMarkup(index) {
  return `<span class="item-num" aria-hidden="true">${index + 1}</span>`;
}

function qtyMarkup(item) {
  const qty = state.qtyEditId === item.id ? state.qtyDraft : String(itemQty(item));
  return `
    <div class="qty">
      <button type="button" class="ghost qty-btn" data-qty-up="${esc(item.id)}" aria-label="Subir cantidad de ${esc(item.name)}">↑</button>
      <input data-qty="${esc(item.id)}" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="${esc(qty)}" aria-label="Cantidad de ${esc(item.name)}">
      <button type="button" class="ghost qty-btn" data-qty-down="${esc(item.id)}" ${itemQty(item) <= 1 ? "disabled" : ""} aria-label="Bajar cantidad de ${esc(item.name)}">↓</button>
    </div>
  `;
}

function setItemQty(id, qty) {
  const item = state.list.items.find((entry) => entry.id === id && !entry.deleted);
  if (!item) return false;
  const next = itemQty({ qty });
  if (itemQty(item) === next && item.qty === next) return false;
  item.qty = next;
  item.updatedAt = Date.now();
  touch();
  return true;
}

function commitQty(id, raw) {
  const parsed = parseQty(raw);
  const next = parsed == null ? 1 : parsed;
  setItemQty(id, next);
  if (state.qtyEditId === id) {
    state.qtyEditId = "";
    state.qtyDraft = "";
  }
}

function bindQty() {
  app.querySelectorAll("[data-qty]").forEach((input) => {
    input.addEventListener("focus", () => {
      state.qtyEditId = input.dataset.qty;
      state.qtyDraft = input.value;
      input.select();
    });
    input.addEventListener("input", () => {
      const digits = input.value.replace(/\D/g, "").slice(0, 3);
      input.value = digits;
      state.qtyEditId = input.dataset.qty;
      state.qtyDraft = digits;
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        const current = parseQty(input.value) ?? itemQty(state.list.items.find((entry) => entry.id === input.dataset.qty));
        commitQty(input.dataset.qty, String(current + 1));
        render();
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        const current = parseQty(input.value) ?? itemQty(state.list.items.find((entry) => entry.id === input.dataset.qty));
        commitQty(input.dataset.qty, String(Math.max(1, current - 1)));
        render();
      }
    });
    input.addEventListener("blur", () => {
      if (state.qtyEditId !== input.dataset.qty) return;
      const id = input.dataset.qty;
      commitQty(id, input.value);
      const item = state.list.items.find((entry) => entry.id === id && !entry.deleted);
      if (!item) return;
      input.value = String(itemQty(item));
      const down = app.querySelector(`[data-qty-down="${CSS.escape(id)}"]`);
      if (down) down.disabled = itemQty(item) <= 1;
    });
  });

  app.querySelectorAll("[data-qty-up]").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      const item = state.list.items.find((entry) => entry.id === button.dataset.qtyUp && !entry.deleted);
      if (!item) return;
      const current = state.qtyEditId === item.id ? (parseQty(state.qtyDraft) ?? itemQty(item)) : itemQty(item);
      state.qtyEditId = "";
      state.qtyDraft = "";
      setItemQty(item.id, current + 1);
      render();
    });
  });

  app.querySelectorAll("[data-qty-down]").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      const item = state.list.items.find((entry) => entry.id === button.dataset.qtyDown && !entry.deleted);
      if (!item) return;
      const current = state.qtyEditId === item.id ? (parseQty(state.qtyDraft) ?? itemQty(item)) : itemQty(item);
      state.qtyEditId = "";
      state.qtyDraft = "";
      setItemQty(item.id, Math.max(1, current - 1));
      render();
    });
  });
}

function standardItemMarkup(item, index, total) {
  if (state.standardEditId === item.id) {
    return `
      <li class="standard-item editing">
        <form class="standard-edit" data-std-save="${esc(item.id)}">
          <input name="name" maxlength="80" value="${esc(state.standardDraft || item.name)}" aria-label="Modificar ${esc(item.name)}">
          <div class="standard-actions">
            <button class="primary" type="submit">Guardar</button>
            <button class="ghost" type="button" data-std-cancel="${esc(item.id)}">Cancelar</button>
          </div>
        </form>
      </li>
    `;
  }
  return `
    <li class="standard-item">
      ${orderButtons(item.id, index, total)}
      ${numberMarkup(index)}
      <span class="item-name">${esc(item.name)}</span>
      <div class="standard-actions">
        <button type="button" class="ghost" data-std-edit="${esc(item.id)}">Modificar</button>
        <button type="button" class="ghost" data-std-remove="${esc(item.id)}">Quitar</button>
      </div>
    </li>
  `;
}

function renderSetup() {
  const device = state.device || {};
  app.innerHTML = `
    <main class="setup">
      <p class="kicker">Familia Rodríguez Chávez</p>
      <div class="page-title" data-menu-slot>
        <h1 class="page">Lista del supermercado</h1>
      </div>
      <p class="muted">Usa la misma frase familiar de Control de Gastos. Así la lista se ve en los dos teléfonos.</p>
      <form id="setupForm">
        <label class="field"><span>Tu nombre</span><input name="you" maxlength="40" required value="${esc(device.person || "")}"></label>
        <label class="field"><span>Frase familiar</span><input name="pin" type="password" minlength="4" required placeholder="La misma en ambos celulares" value="${esc(device.pin || "")}"></label>
        ${state.error ? `<p class="note">${esc(state.error)}</p>` : ""}
        <button class="primary" type="submit">Abrir la lista</button>
      </form>
      <p class="note"><a href="index.html">Volver al portal</a></p>
    </main>
  `;
  document.getElementById("setupForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const you = String(data.get("you") || "").trim();
    const pin = String(data.get("pin") || "").trim();
    if (!you || pin.length < 4) {
      state.error = "Escribe tu nombre y una frase de al menos 4 caracteres.";
      render();
      return;
    }
    state.device = {
      deviceId: state.device?.deviceId || uid(),
      person: you,
      pin
    };
    state.error = "";
    saveDevice();
    startSync();
    render();
  });
}

function bindStandardEditor() {
  bindStandardToggle();
  document.getElementById("standardBackBtn")?.addEventListener("click", () => {
    state.standardOpen = false;
    state.standardEditId = "";
    state.standardDraft = "";
    render();
  });

  document.getElementById("standardAddForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.getElementById("standardNewItem");
    state.standardAdd = input.value;
    if (!addStandardItem(input.value)) return;
    state.standardAdd = "";
    render();
    document.getElementById("standardNewItem")?.focus();
  });

  document.getElementById("standardNewItem")?.addEventListener("input", (event) => {
    state.standardAdd = event.currentTarget.value;
  });

  app.querySelectorAll("[data-std-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = activeStandard().find((entry) => entry.id === button.dataset.stdEdit);
      if (!item) return;
      state.standardEditId = item.id;
      state.standardDraft = item.name;
      render();
      document.querySelector(".standard-edit input")?.focus();
    });
  });

  app.querySelectorAll("[data-std-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      removeStandardItem(button.dataset.stdRemove);
      render();
    });
  });

  app.querySelectorAll("[data-std-cancel]").forEach((button) => {
    button.addEventListener("click", () => {
      state.standardEditId = "";
      state.standardDraft = "";
      render();
    });
  });

  app.querySelectorAll("[data-std-save]").forEach((form) => {
    const input = form.querySelector("input");
    input?.addEventListener("input", () => {
      state.standardDraft = input.value;
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!renameStandardItem(form.dataset.stdSave, input.value)) return;
      state.standardEditId = "";
      state.standardDraft = "";
      render();
    });
  });

  app.querySelectorAll("[data-std-up]").forEach((button) => {
    button.addEventListener("click", () => {
      moveStandardItem(button.dataset.stdUp, -1);
      render();
    });
  });

  app.querySelectorAll("[data-std-down]").forEach((button) => {
    button.addEventListener("click", () => {
      moveStandardItem(button.dataset.stdDown, 1);
      render();
    });
  });
}

function renderStandardEditor() {
  const items = orderedStandard();
  app.innerHTML = `
    <main class="app">
      ${headerMarkup()}
      ${liveMarkup()}
      <section class="card">
        <h2>Lista del Super</h2>
        <p class="note">Agrega, modifica o quita los productos de siempre. Usa las flechas para ordenarlos del 1 hasta el último, como el recorrido del súper. El cambio se ve en los dos teléfonos.</p>
        <div class="lista-actions">
          <button type="button" class="ghost" id="standardBackBtn">Volver a la lista</button>
        </div>
        <form class="add-row" id="standardAddForm">
          <input id="standardNewItem" name="article" maxlength="80" placeholder="Nuevo artículo" aria-label="Nuevo artículo" value="${esc(state.standardAdd)}">
          <button class="primary" type="submit">Agregar</button>
        </form>
        ${items.length ? `
          <ul class="standard-list">
            ${items.map((item, index) => standardItemMarkup(item, index, items.length)).join("")}
          </ul>
        ` : `<p class="empty">La lista de siempre está vacía. Agrega el primer artículo.</p>`}
      </section>
    </main>
  `;
  bindStandardEditor();
}

function shoppingMarkup(items) {
  if (!items.length) {
    return `<p class="empty">La lista está vacía. Usa la lista de siempre o agrega el primer artículo.</p>`;
  }
  const ordered = orderedShopping();
  return `
    <ul class="check-list">
      ${ordered.map((item, index) => `
        <li class="check-item ${item.checked ? "done" : ""}">
          <input type="checkbox" data-check="${esc(item.id)}" ${item.checked ? "checked" : ""} aria-label="Marcar ${esc(item.name)}">
          ${numberMarkup(index)}
          <span class="item-name">${esc(item.name)}${item.checked && item.checkedBy ? `<small class="item-meta">Comprado por ${esc(item.checkedBy)}</small>` : ""}</span>
          ${qtyMarkup(item)}
          <button type="button" class="ghost" data-remove="${esc(item.id)}">Quitar</button>
        </li>
      `).join("")}
    </ul>
  `;
}

function render() {
  if (!state.device?.pin || !state.device?.person) {
    renderSetup();
    return;
  }

  if (state.standardOpen) {
    renderStandardEditor();
    return;
  }

  const items = activeItems();
  const pending = items.filter((item) => !item.checked).length;
  const bought = items.filter((item) => item.checked).length;

  app.innerHTML = `
    <main class="app">
      ${headerMarkup()}
      ${liveMarkup()}
      <section class="counts">
        <article class="card">
          <p class="label">Por comprar</p>
          <p class="money small">${pending}</p>
        </article>
        <article class="card">
          <p class="label">Ya comprado</p>
          <p class="money small in">${bought}</p>
        </article>
      </section>
      <section class="card">
        <h2>Crear lista del supermercado</h2>
        <p class="note">Carga los productos de siempre o escribe otro artículo. Quien vaya al súper marca lo que ya compró. Los artículos van numerados del 1 hasta el último, en el orden del recorrido.</p>
        <div class="lista-actions">
          <button type="button" class="primary" id="standardBtn">Usar la lista de siempre</button>
          <button type="button" class="ghost" id="clearBought" ${bought ? "" : "disabled"}>Quitar lo comprado</button>
          <button type="button" class="ghost" id="clearAll" ${items.length ? "" : "disabled"}>Quitar todo</button>
        </div>
        <form class="add-row" id="addForm">
          <input id="newItem" name="article" maxlength="80" placeholder="Otro artículo" aria-label="Otro artículo">
          <button class="primary" type="submit">Agregar</button>
        </form>
        ${shoppingMarkup(items)}
      </section>
    </main>
  `;

  bindStandardToggle();

  document.getElementById("standardBtn").addEventListener("click", () => {
    let added = 0;
    for (const item of orderedStandard()) {
      const name = item.name;
      const exists = activeItems().some((entry) => entry.name.toLowerCase() === name.toLowerCase() && !entry.checked);
      if (exists) continue;
      const boughtSame = activeItems().find((entry) => entry.name.toLowerCase() === name.toLowerCase());
      if (boughtSame) {
        boughtSame.checked = false;
        boughtSame.checkedBy = "";
        boughtSame.order = Number(item.order || 0);
        boughtSame.updatedAt = Date.now();
        added += 1;
        continue;
      }
      state.list.items.push({
        id: uid(),
        name,
        order: Number(item.order || 0),
        qty: 1,
        checked: false,
        checkedBy: "",
        deleted: false,
        updatedAt: Date.now()
      });
      added += 1;
    }
    if (added) touch();
    render();
    toast(added ? "Lista de siempre lista para cotejar." : "Esos productos ya están en la lista.");
  });

  document.getElementById("clearBought").addEventListener("click", () => {
    const now = Date.now();
    for (const item of state.list.items) {
      if (!item.deleted && item.checked) {
        item.deleted = true;
        item.updatedAt = now;
      }
    }
    touch();
    render();
  });

  document.getElementById("clearAll").addEventListener("click", () => {
    const now = Date.now();
    let removed = 0;
    for (const item of state.list.items) {
      if (!item.deleted) {
        item.deleted = true;
        item.updatedAt = now;
        removed += 1;
      }
    }
    if (!removed) return;
    touch();
    render();
  });

  document.getElementById("addForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.getElementById("newItem");
    if (!addItem(input.value)) return;
    render();
    document.getElementById("newItem")?.focus();
  });

  app.querySelectorAll("[data-check]").forEach((box) => {
    box.addEventListener("change", () => {
      const item = state.list.items.find((entry) => entry.id === box.dataset.check);
      if (!item) return;
      item.checked = box.checked;
      item.checkedBy = box.checked ? state.device.person : "";
      item.updatedAt = Date.now();
      touch();
      render();
    });
  });

  app.querySelectorAll("[data-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.list.items.find((entry) => entry.id === button.dataset.remove);
      if (!item) return;
      item.deleted = true;
      item.updatedAt = Date.now();
      if (state.qtyEditId === item.id) {
        state.qtyEditId = "";
        state.qtyDraft = "";
      }
      touch();
      render();
    });
  });

  bindQty();

  if (state.qtyEditId) {
    const input = app.querySelector(`[data-qty="${CSS.escape(state.qtyEditId)}"]`);
    if (input) {
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }
  }
}

state.device = loadJSON(DEVICE_KEY, null);
state.list = ensureLayout(loadJSON(LIST_KEY, emptyList()));
if (!state.list?.items) state.list = emptyList();
ensureLayout(state.list);
saveList();
render();
if (state.device?.pin && state.device?.person) startSync();
