import { uid } from "./money.js";
import { createSync } from "./sync.js";

const LIST_KEY = "fr-lista-v1";
const DEVICE_KEY = "fr-device-v1";
const UNASSIGNED = "";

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
  lotAdd: "",
  lotEditId: "",
  lotDraft: ""
};

function defaultStandard() {
  return STANDARD.map((name, index) => ({
    id: `std-${index + 1}`,
    name,
    lotId: UNASSIGNED,
    order: index,
    deleted: false,
    updatedAt: 1
  }));
}

function emptyList() {
  return { meta: { updatedAt: 0 }, items: [], standard: defaultStandard(), lots: [] };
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

function activeLots(list = state.list) {
  return (list.lots || []).filter((lot) => !lot.deleted).sort(byOrder);
}

function lotById(id, list = state.list) {
  if (!id) return null;
  return activeLots(list).find((lot) => lot.id === id) || null;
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

function itemsInLot(lotId, list = state.list) {
  return activeStandard(list)
    .filter((item) => (lotById(item.lotId, list) ? item.lotId : UNASSIGNED) === lotId)
    .sort(byOrder);
}

function shoppingLotId(item, list = state.list) {
  const match = activeStandard(list).find((entry) => entry.name.toLowerCase() === String(item.name || "").toLowerCase());
  const lotId = match ? match.lotId : item.lotId;
  return lotById(lotId, list) ? lotId : UNASSIGNED;
}

function shoppingOrder(item, list = state.list) {
  const match = activeStandard(list).find((entry) => entry.name.toLowerCase() === String(item.name || "").toLowerCase());
  if (match) return Number(match.order || 0);
  return Number(item.order || 0);
}

function groupedShopping(list = state.list) {
  const lots = activeLots(list);
  const items = activeItems(list).slice().sort((a, b) => shoppingOrder(a, list) - shoppingOrder(b, list) || String(a.id).localeCompare(String(b.id)));
  const groups = lots.map((lot) => ({
    id: lot.id,
    name: lot.name,
    items: items.filter((item) => shoppingLotId(item, list) === lot.id)
  }));
  const loose = items.filter((item) => shoppingLotId(item, list) === UNASSIGNED);
  if (loose.length || !lots.length) {
    groups.push({
      id: UNASSIGNED,
      name: lots.length ? "Sin lote" : "",
      items: loose
    });
  }
  return groups.filter((group) => group.items.length || group.id);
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
  if (!Array.isArray(list.lots)) list.lots = [];
  if (!Array.isArray(list.items)) list.items = [];
  list.lots.forEach((lot, index) => {
    if (lot.order == null) lot.order = index;
  });
  list.standard.forEach((item, index) => {
    if (item.order == null) item.order = index;
    if (item.lotId == null) item.lotId = UNASSIGNED;
  });
  list.items.forEach((item, index) => {
    if (item.order == null) item.order = index;
    if (item.lotId == null) item.lotId = UNASSIGNED;
  });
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
  const remoteLacksLots = !Array.isArray(remote.lots);
  const mergedNewer = newerThanRemote(merged.items, remote.items)
    || newerThanRemote(merged.standard, remote.standard)
    || newerThanRemote(merged.lots, remote.lots)
    || (merged.meta.updatedAt || 0) > (remote.meta?.updatedAt || 0);
  if (remoteLacksStandard || remoteLacksLots) {
    merged.meta.updatedAt = Math.max(Number(merged.meta.updatedAt || 0), Date.now());
  }
  state.list = merged;
  saveList();
  if (remoteLacksStandard || remoteLacksLots || mergedNewer) {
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
  if (state.lotEditId && !activeLots().some((lot) => lot.id === state.lotEditId)) {
    state.lotEditId = "";
    state.lotDraft = "";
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
    lotId: match?.lotId || UNASSIGNED,
    order: match ? Number(match.order || 0) : nextOrder(activeItems()),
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
    revived.lotId = UNASSIGNED;
    revived.order = nextOrder(itemsInLot(UNASSIGNED));
    revived.updatedAt = Date.now();
  } else {
    state.list.standard.push({
      id: uid(),
      name: clean,
      lotId: UNASSIGNED,
      order: nextOrder(itemsInLot(UNASSIGNED)),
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
  touch();
}

function addLot(name) {
  const clean = cleanName(name);
  if (!clean) return false;
  const existing = activeLots().find((lot) => lot.name.toLowerCase() === clean.toLowerCase());
  if (existing) {
    toast("Ese lote ya existe.");
    return false;
  }
  const revived = (state.list.lots || []).find((lot) => lot.deleted && lot.name.toLowerCase() === clean.toLowerCase());
  if (revived) {
    revived.deleted = false;
    revived.name = clean;
    revived.order = nextOrder(activeLots());
    revived.updatedAt = Date.now();
  } else {
    state.list.lots.push({
      id: uid(),
      name: clean,
      order: nextOrder(activeLots()),
      deleted: false,
      updatedAt: Date.now()
    });
  }
  touch();
  return true;
}

function renameLot(id, name) {
  const clean = cleanName(name);
  if (!clean) return false;
  const lot = (state.list.lots || []).find((entry) => entry.id === id && !entry.deleted);
  if (!lot) return false;
  const clash = activeLots().find((entry) => entry.id !== id && entry.name.toLowerCase() === clean.toLowerCase());
  if (clash) {
    toast("Ese lote ya existe.");
    return false;
  }
  lot.name = clean;
  lot.updatedAt = Date.now();
  touch();
  return true;
}

function removeLot(id) {
  const lot = (state.list.lots || []).find((entry) => entry.id === id && !entry.deleted);
  if (!lot) return;
  const now = Date.now();
  lot.deleted = true;
  lot.updatedAt = now;
  for (const item of state.list.standard || []) {
    if (!item.deleted && item.lotId === id) {
      item.lotId = UNASSIGNED;
      item.order = nextOrder(itemsInLot(UNASSIGNED));
      item.updatedAt = now;
    }
  }
  if (state.lotEditId === id) {
    state.lotEditId = "";
    state.lotDraft = "";
  }
  rewriteOrder(activeLots());
  rewriteOrder(itemsInLot(UNASSIGNED));
  touch();
}

function moveLot(id, direction) {
  const lots = activeLots();
  const index = lots.findIndex((lot) => lot.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= lots.length) return;
  const swap = lots[index];
  lots[index] = lots[next];
  lots[next] = swap;
  rewriteOrder(lots);
  touch();
}

function moveStandardItem(id, direction) {
  const item = activeStandard().find((entry) => entry.id === id);
  if (!item) return;
  const lotId = lotById(item.lotId) ? item.lotId : UNASSIGNED;
  const group = itemsInLot(lotId);
  const index = group.findIndex((entry) => entry.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= group.length) return;
  const swap = group[index];
  group[index] = group[next];
  group[next] = swap;
  rewriteOrder(group);
  touch();
}

function assignStandardLot(id, lotId) {
  const item = activeStandard().find((entry) => entry.id === id);
  if (!item) return;
  const nextLot = lotById(lotId) ? lotId : UNASSIGNED;
  if ((lotById(item.lotId) ? item.lotId : UNASSIGNED) === nextLot) return;
  item.lotId = nextLot;
  item.order = nextOrder(itemsInLot(nextLot).filter((entry) => entry.id !== id));
  item.updatedAt = Date.now();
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
    state.lotEditId = "";
    state.lotDraft = "";
    render();
  });
}

function lotSelectMarkup(item) {
  const current = lotById(item.lotId) ? item.lotId : UNASSIGNED;
  return `
    <label class="lot-pick">
      <span class="sr-only">Lote de ${esc(item.name)}</span>
      <select data-std-lot="${esc(item.id)}" aria-label="Lote de ${esc(item.name)}">
        <option value="" ${current === UNASSIGNED ? "selected" : ""}>Sin lote</option>
        ${activeLots().map((lot) => `<option value="${esc(lot.id)}" ${current === lot.id ? "selected" : ""}>${esc(lot.name)}</option>`).join("")}
      </select>
    </label>
  `;
}

function orderButtons(kind, id, index, total) {
  return `
    <div class="order-btns">
      <button type="button" class="ghost order-btn" data-${kind}-up="${esc(id)}" ${index === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
      <button type="button" class="ghost order-btn" data-${kind}-down="${esc(id)}" ${index === total - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
    </div>
  `;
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
      ${orderButtons("std", item.id, index, total)}
      <span class="item-name">${esc(item.name)}</span>
      ${lotSelectMarkup(item)}
      <div class="standard-actions">
        <button type="button" class="ghost" data-std-edit="${esc(item.id)}">Modificar</button>
        <button type="button" class="ghost" data-std-remove="${esc(item.id)}">Quitar</button>
      </div>
    </li>
  `;
}

function lotSectionMarkup(lot, items, index, total, editable) {
  const title = lot ? lot.name : (activeLots().length ? "Sin lote" : "");
  return `
    <section class="lot-block">
      ${title || editable ? `
        <div class="lot-head">
          ${editable && lot ? orderButtons("lot", lot.id, index, total) : ""}
          ${state.lotEditId === lot?.id ? `
            <form class="lot-edit" data-lot-save="${esc(lot.id)}">
              <input name="name" maxlength="80" value="${esc(state.lotDraft || lot.name)}" aria-label="Renombrar lote">
              <button class="primary" type="submit">Guardar</button>
              <button class="ghost" type="button" data-lot-cancel="${esc(lot.id)}">Cancelar</button>
            </form>
          ` : `<h3 class="lot-title">${esc(title || "Artículos")}</h3>`}
          ${editable && lot && state.lotEditId !== lot.id ? `
            <div class="standard-actions">
              <button type="button" class="ghost" data-lot-edit="${esc(lot.id)}">Renombrar</button>
              <button type="button" class="ghost" data-lot-remove="${esc(lot.id)}">Quitar lote</button>
            </div>
          ` : ""}
        </div>
      ` : ""}
      ${items.length ? `
        <ul class="${editable ? "standard-list" : "check-list"}">
          ${editable
            ? items.map((item, itemIndex) => standardItemMarkup(item, itemIndex, items.length)).join("")
            : items.map((item) => `
              <li class="check-item ${item.checked ? "done" : ""}">
                <input type="checkbox" data-check="${esc(item.id)}" ${item.checked ? "checked" : ""} aria-label="Marcar ${esc(item.name)}">
                <span class="item-name">${esc(item.name)}${item.checked && item.checkedBy ? `<small class="item-meta">Comprado por ${esc(item.checkedBy)}</small>` : ""}</span>
                <button type="button" class="ghost" data-remove="${esc(item.id)}">Quitar</button>
              </li>
            `).join("")}
        </ul>
      ` : `<p class="empty lot-empty">${editable ? "Este lote está vacío. Mueve artículos aquí o agrégalos." : "No hay artículos en este lote."}</p>`}
    </section>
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
    state.lotEditId = "";
    state.lotDraft = "";
    render();
  });

  document.getElementById("lotAddForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.getElementById("lotNewName");
    state.lotAdd = input.value;
    if (!addLot(input.value)) return;
    state.lotAdd = "";
    render();
    document.getElementById("lotNewName")?.focus();
  });

  document.getElementById("lotNewName")?.addEventListener("input", (event) => {
    state.lotAdd = event.currentTarget.value;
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

  app.querySelectorAll("[data-std-lot]").forEach((select) => {
    select.addEventListener("change", () => {
      assignStandardLot(select.dataset.stdLot, select.value);
      render();
    });
  });

  app.querySelectorAll("[data-lot-up]").forEach((button) => {
    button.addEventListener("click", () => {
      moveLot(button.dataset.lotUp, -1);
      render();
    });
  });

  app.querySelectorAll("[data-lot-down]").forEach((button) => {
    button.addEventListener("click", () => {
      moveLot(button.dataset.lotDown, 1);
      render();
    });
  });

  app.querySelectorAll("[data-lot-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const lot = activeLots().find((entry) => entry.id === button.dataset.lotEdit);
      if (!lot) return;
      state.lotEditId = lot.id;
      state.lotDraft = lot.name;
      render();
      document.querySelector(".lot-edit input")?.focus();
    });
  });

  app.querySelectorAll("[data-lot-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      removeLot(button.dataset.lotRemove);
      render();
    });
  });

  app.querySelectorAll("[data-lot-cancel]").forEach((button) => {
    button.addEventListener("click", () => {
      state.lotEditId = "";
      state.lotDraft = "";
      render();
    });
  });

  app.querySelectorAll("[data-lot-save]").forEach((form) => {
    const input = form.querySelector("input");
    input?.addEventListener("input", () => {
      state.lotDraft = input.value;
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!renameLot(form.dataset.lotSave, input.value)) return;
      state.lotEditId = "";
      state.lotDraft = "";
      render();
    });
  });
}

function renderStandardEditor() {
  const lots = activeLots();
  const loose = itemsInLot(UNASSIGNED);
  app.innerHTML = `
    <main class="app">
      ${headerMarkup()}
      ${liveMarkup()}
      <section class="card">
        <h2>Lista del Super</h2>
        <p class="note">Agrega, modifica o quita los productos de siempre. Crea lotes y ordénalos como el recorrido del súper, desde la entrada hasta el final. El cambio se ve en los dos teléfonos.</p>
        <div class="lista-actions">
          <button type="button" class="ghost" id="standardBackBtn">Volver a la lista</button>
        </div>
        <form class="add-row" id="lotAddForm">
          <input id="lotNewName" name="lote" maxlength="80" placeholder="Nuevo lote, por ejemplo Entrada" aria-label="Nuevo lote" value="${esc(state.lotAdd)}">
          <button class="primary" type="submit">Crear lote</button>
        </form>
        <form class="add-row" id="standardAddForm">
          <input id="standardNewItem" name="article" maxlength="80" placeholder="Nuevo artículo" aria-label="Nuevo artículo" value="${esc(state.standardAdd)}">
          <button class="primary" type="submit">Agregar</button>
        </form>
        <div class="lot-stack">
          ${lots.map((lot, index) => lotSectionMarkup(lot, itemsInLot(lot.id), index, lots.length, true)).join("")}
          ${lots.length || loose.length ? lotSectionMarkup(null, loose, 0, 1, true) : `<p class="empty">La lista de siempre está vacía. Agrega el primer artículo.</p>`}
        </div>
      </section>
    </main>
  `;
  bindStandardEditor();
}

function shoppingMarkup(items) {
  const groups = groupedShopping();
  if (!items.length) {
    return `<p class="empty">La lista está vacía. Usa la lista de siempre o agrega el primer artículo.</p>`;
  }
  if (!activeLots().length) {
    const ordered = items.slice().sort((a, b) => shoppingOrder(a) - shoppingOrder(b) || String(a.id).localeCompare(String(b.id)));
    return `
      <ul class="check-list">
        ${ordered.map((item) => `
          <li class="check-item ${item.checked ? "done" : ""}">
            <input type="checkbox" data-check="${esc(item.id)}" ${item.checked ? "checked" : ""} aria-label="Marcar ${esc(item.name)}">
            <span class="item-name">${esc(item.name)}${item.checked && item.checkedBy ? `<small class="item-meta">Comprado por ${esc(item.checkedBy)}</small>` : ""}</span>
            <button type="button" class="ghost" data-remove="${esc(item.id)}">Quitar</button>
          </li>
        `).join("")}
      </ul>
    `;
  }
  return `<div class="lot-stack">${groups.filter((group) => group.items.length).map((group) => lotSectionMarkup(group.id ? { id: group.id, name: group.name } : null, group.items, 0, 1, false)).join("")}</div>`;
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
        <p class="note">Carga los productos de siempre o escribe otro artículo. Quien vaya al súper marca lo que ya compró. El orden sigue los lotes del recorrido, no la A a la Z.</p>
        <div class="lista-actions">
          <button type="button" class="primary" id="standardBtn">Usar la lista de siempre</button>
          <button type="button" class="ghost" id="clearBought" ${bought ? "" : "disabled"}>Quitar lo comprado</button>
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
    for (const item of activeStandard().slice().sort(byOrder)) {
      const name = item.name;
      const exists = activeItems().some((entry) => entry.name.toLowerCase() === name.toLowerCase() && !entry.checked);
      if (exists) continue;
      const boughtSame = activeItems().find((entry) => entry.name.toLowerCase() === name.toLowerCase());
      if (boughtSame) {
        boughtSame.checked = false;
        boughtSame.checkedBy = "";
        boughtSame.lotId = item.lotId || UNASSIGNED;
        boughtSame.order = Number(item.order || 0);
        boughtSame.updatedAt = Date.now();
        added += 1;
        continue;
      }
      state.list.items.push({
        id: uid(),
        name,
        lotId: item.lotId || UNASSIGNED,
        order: Number(item.order || 0),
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
      touch();
      render();
    });
  });
}

state.device = loadJSON(DEVICE_KEY, null);
state.list = ensureLayout(loadJSON(LIST_KEY, emptyList()));
if (!state.list?.items) state.list = emptyList();
ensureLayout(state.list);
render();
if (state.device?.pin && state.device?.person) startSync();
