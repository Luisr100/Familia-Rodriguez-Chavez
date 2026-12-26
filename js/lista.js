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
  standardAdd: ""
};

function defaultStandard() {
  return STANDARD.map((name, index) => ({
    id: `std-${index + 1}`,
    name,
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

function activeItems(list = state.list) {
  return (list.items || []).filter((item) => !item.deleted);
}

function activeStandard(list = state.list) {
  return (list.standard || []).filter((item) => !item.deleted);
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

function mergeStandard(local, remote) {
  const localHas = Array.isArray(local?.standard);
  const remoteHas = Array.isArray(remote?.standard);
  if (localHas && remoteHas) return mergeById(local.standard, remote.standard);
  if (localHas) return local.standard.map((item) => ({ ...item }));
  if (remoteHas) return remote.standard.map((item) => ({ ...item }));
  return defaultStandard();
}

function mergeLists(local, remote) {
  return {
    meta: {
      updatedAt: Math.max(Number(local?.meta?.updatedAt || 0), Number(remote?.meta?.updatedAt || 0))
    },
    items: mergeById(local?.items, remote?.items),
    standard: mergeStandard(local, remote)
  };
}

function newerThanRemote(mergedItems, remoteItems) {
  const remoteById = new Map((remoteItems || []).map((item) => [item.id, item]));
  return (mergedItems || []).some((item) => {
    const other = remoteById.get(item.id);
    return !other || Number(item.updatedAt || 0) > Number(other.updatedAt || 0);
  });
}

function ensureStandard(list) {
  if (!Array.isArray(list.standard)) list.standard = defaultStandard();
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
  const mergedNewer = newerThanRemote(merged.items, remote.items)
    || newerThanRemote(merged.standard, remote.standard)
    || (merged.meta.updatedAt || 0) > (remote.meta?.updatedAt || 0);
  if (remoteLacksStandard) {
    merged.meta.updatedAt = Math.max(Number(merged.meta.updatedAt || 0), Date.now());
  }
  state.list = merged;
  saveList();
  if (remoteLacksStandard || mergedNewer) {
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
  state.list.items.push({
    id: uid(),
    name: clean.slice(0, 80),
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
    revived.updatedAt = Date.now();
  } else {
    state.list.standard.push({
      id: uid(),
      name: clean,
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

function renderStandardEditor() {
  const items = activeStandard().sort((a, b) => a.name.localeCompare(b.name, "es"));
  app.innerHTML = `
    <main class="app">
      ${headerMarkup()}
      ${liveMarkup()}
      <section class="card">
        <h2>Lista del Super</h2>
        <p class="note">Agrega, modifica o quita los productos de siempre. El cambio se ve en los dos teléfonos.</p>
        <div class="lista-actions">
          <button type="button" class="ghost" id="standardBackBtn">Volver a la lista</button>
        </div>
        <form class="add-row" id="standardAddForm">
          <input id="standardNewItem" name="article" maxlength="80" placeholder="Nuevo artículo" aria-label="Nuevo artículo" value="${esc(state.standardAdd)}">
          <button class="primary" type="submit">Agregar</button>
        </form>
        ${items.length ? `
          <ul class="standard-list">
            ${items.map((item) => state.standardEditId === item.id ? `
              <li class="standard-item editing">
                <form class="standard-edit" data-std-save="${esc(item.id)}">
                  <input name="name" maxlength="80" value="${esc(state.standardDraft || item.name)}" aria-label="Modificar ${esc(item.name)}">
                  <div class="standard-actions">
                    <button class="primary" type="submit">Guardar</button>
                    <button class="ghost" type="button" data-std-cancel="${esc(item.id)}">Cancelar</button>
                  </div>
                </form>
              </li>
            ` : `
              <li class="standard-item">
                <span class="item-name">${esc(item.name)}</span>
                <div class="standard-actions">
                  <button type="button" class="ghost" data-std-edit="${esc(item.id)}">Modificar</button>
                  <button type="button" class="ghost" data-std-remove="${esc(item.id)}">Quitar</button>
                </div>
              </li>
            `).join("")}
          </ul>
        ` : `<p class="empty">La lista de siempre está vacía. Agrega el primer artículo.</p>`}
      </section>
    </main>
  `;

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

  const items = activeItems().sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name, "es"));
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
        <p class="note">Carga los productos de siempre o escribe otro artículo. Quien vaya al súper marca lo que ya compró.</p>
        <div class="lista-actions">
          <button type="button" class="primary" id="standardBtn">Usar la lista de siempre</button>
          <button type="button" class="ghost" id="clearBought" ${bought ? "" : "disabled"}>Quitar lo comprado</button>
        </div>
        <form class="add-row" id="addForm">
          <input id="newItem" name="article" maxlength="80" placeholder="Otro artículo" aria-label="Otro artículo">
          <button class="primary" type="submit">Agregar</button>
        </form>
        ${items.length ? `
          <ul class="check-list">
            ${items.map((item) => `
              <li class="check-item ${item.checked ? "done" : ""}">
                <input type="checkbox" data-check="${esc(item.id)}" ${item.checked ? "checked" : ""} aria-label="Marcar ${esc(item.name)}">
                <span class="item-name">${esc(item.name)}${item.checked && item.checkedBy ? `<small class="item-meta">Comprado por ${esc(item.checkedBy)}</small>` : ""}</span>
                <button type="button" class="ghost" data-remove="${esc(item.id)}">Quitar</button>
              </li>
            `).join("")}
          </ul>
        ` : `<p class="empty">La lista está vacía. Usa la lista de siempre o agrega el primer artículo.</p>`}
      </section>
    </main>
  `;

  bindStandardToggle();

  document.getElementById("standardBtn").addEventListener("click", () => {
    let added = 0;
    for (const item of activeStandard()) {
      const name = item.name;
      const exists = activeItems().some((entry) => entry.name.toLowerCase() === name.toLowerCase() && !entry.checked);
      if (exists) continue;
      const boughtSame = activeItems().find((entry) => entry.name.toLowerCase() === name.toLowerCase());
      if (boughtSame) {
        boughtSame.checked = false;
        boughtSame.checkedBy = "";
        boughtSame.updatedAt = Date.now();
        added += 1;
        continue;
      }
      state.list.items.push({
        id: uid(),
        name,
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
state.list = ensureStandard(loadJSON(LIST_KEY, emptyList()));
if (!state.list?.items) state.list = emptyList();
ensureStandard(state.list);
render();
if (state.device?.pin && state.device?.person) startSync();
