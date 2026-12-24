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
  sync: null
};

function emptyList() {
  return { meta: { updatedAt: 0 }, items: [] };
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

function mergeLists(local, remote) {
  const byId = new Map();
  for (const item of [...(local?.items || []), ...(remote?.items || [])]) {
    if (!item?.id) continue;
    const current = byId.get(item.id);
    if (!current || Number(item.updatedAt || 0) >= Number(current.updatedAt || 0)) {
      byId.set(item.id, { ...item });
    }
  }
  return {
    meta: {
      updatedAt: Math.max(Number(local?.meta?.updatedAt || 0), Number(remote?.meta?.updatedAt || 0))
    },
    items: [...byId.values()]
  };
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
  state.list = mergeLists(state.list, remote);
  saveList();
  if ((state.list.meta.updatedAt || 0) > (remote.meta?.updatedAt || 0)) {
    state.sync?.publish(state.list);
  }
  const changed = activeItems().find((item) => before.has(item.id) && before.get(item.id) !== item.checked);
  if (changed?.checkedBy && changed.checkedBy !== state.device.person) {
    toast(`${changed.checkedBy} marcó ${changed.name}`);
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

function render() {
  if (!state.device?.pin || !state.device?.person) {
    renderSetup();
    return;
  }

  const items = activeItems().sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name, "es"));
  const pending = items.filter((item) => !item.checked).length;
  const bought = items.filter((item) => item.checked).length;
  const liveOn = state.live.state === "live";

  app.innerHTML = `
    <main class="app">
      <header class="top">
        <div class="brand" data-menu-slot>
          <div>
            <a href="index.html"><strong>Lista del supermercado</strong></a>
            <small>${esc(state.device.person)}</small>
          </div>
        </div>
        <a class="ghost" href="gastos.html">Control de Gastos</a>
      </header>
      <p class="live ${liveOn ? "on" : ""}"><i></i><span>${liveOn ? (state.live.peers ? "En vivo con el otro teléfono" : "Lista en vivo") : esc(state.live.detail || "Conectando la lista…")}</span></p>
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

  document.getElementById("standardBtn").addEventListener("click", () => {
    let added = 0;
    for (const name of STANDARD) {
      const exists = activeItems().some((item) => item.name.toLowerCase() === name.toLowerCase() && !item.checked);
      if (exists) continue;
      const boughtSame = activeItems().find((item) => item.name.toLowerCase() === name.toLowerCase());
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
state.list = loadJSON(LIST_KEY, emptyList());
if (!state.list?.items) state.list = emptyList();
render();
if (state.device?.pin && state.device?.person) startSync();
