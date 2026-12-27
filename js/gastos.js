import {
  INCOME_SOURCES,
  active,
  categoriesOf,
  categoryById,
  emptyLedger,
  ensureCategories,
  expenseCategoryId,
  formatDayTime,
  formatMoney,
  formatMonth,
  inPeriod,
  mergeLedgers,
  monthKey,
  nextCategoryTint,
  normalize,
  parseAmount,
  parseReceipt,
  shiftMonth,
  slugCategory,
  summarize,
  summarizeYear,
  todayISO,
  uid,
  accountOf,
  walletsOf
} from "./money.js";
import { readReceipt } from "./ocr.js";
import { createSync } from "./sync.js";
import { buildAnalysis } from "./analysis.js";

const LEDGER_KEY = "fr-ledger-v1";
const DEVICE_KEY = "fr-device-v1";
const PHOTO_DB = "fr-photos";

const app = document.getElementById("app");
const toasts = document.getElementById("toasts");
const scanOverlay = document.getElementById("scanOverlay");
const scanVideo = document.getElementById("scanVideo");
const scanPreview = document.getElementById("scanPreview");
const scanFile = document.getElementById("scanFile");
const scanRead = document.getElementById("scanRead");
const scanCamera = document.getElementById("scanCamera");
const scanClose = document.getElementById("scanClose");
const scanProgress = document.getElementById("scanProgress");
const scanStatus = document.getElementById("scanStatus");

const state = {
  view: "home",
  month: monthKey(),
  scope: "month",
  filter: "all",
  ledger: null,
  device: null,
  live: { state: "offline", detail: "", peers: 0, room: "" },
  editing: null,
  draft: blankDraft("expense"),
  seen: new Set(),
  highlight: "",
  error: "",
  scanImage: null,
  stream: null,
  sync: null,
  categoryDraft: "",
  editingCategory: ""
};

function cats() {
  return categoriesOf(state.ledger);
}

function catsAZ() {
  return cats().slice().sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
}

function recordFilterOptions() {
  const options = [
    { id: "expense", name: "Gastos" },
    { id: "income", name: "Ingresos" },
    { id: "transfer", name: "Retiros" },
    ...catsAZ().map((cat) => ({ id: cat.id, name: cat.name }))
  ];
  options.sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  return [{ id: "all", name: "Todo" }, ...options];
}

function catName(id) {
  return categoryById(id, state.ledger).name;
}

function blankDraft(kind) {
  return {
    kind,
    amount: "",
    category: "comida",
    source: "Salario",
    person: "",
    date: todayISO(),
    note: "",
    merchant: "",
    method: "manual",
    ocrText: "",
    account: "bank",
    transfer: "withdraw"
  };
}

function accountLabel(account) {
  return account === "cash" ? "Efectivo" : "Banco";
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

function saveLedger() {
  localStorage.setItem(LEDGER_KEY, JSON.stringify(state.ledger));
}

function saveDevice() {
  localStorage.setItem(DEVICE_KEY, JSON.stringify(state.device));
}

function people() {
  return (state.ledger?.meta?.couple || []).filter(Boolean);
}

function me() {
  return state.device?.person || people()[0] || "";
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  toasts.appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PHOTO_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("photos");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function savePhoto(id, blob) {
  if (!id || !blob) return;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").put(blob, id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function loadPhoto(id) {
  if (!id) return null;
  const db = await openDb();
  const blob = await new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readonly");
    const req = tx.objectStore("photos").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return blob;
}

function liveLabel() {
  if (state.live.state === "live") {
    const extra = state.live.peers > 0 ? ` · ${state.live.peers + 1} teléfonos` : "";
    return `En vivo${extra}`;
  }
  if (state.live.state === "connecting") return "Conectando";
  if (state.live.state === "pin") return "PIN distinto";
  return "Solo en este teléfono";
}

function touchMeta() {
  state.ledger.meta.updatedAt = Date.now();
}

function persistAndPublish() {
  touchMeta();
  saveLedger();
  state.sync?.publish(state.ledger);
  render();
}

function applyRemote(remote, info) {
  const before = new Set([
    ...active(state.ledger.incomes).map((item) => item.id),
    ...active(state.ledger.expenses).map((item) => item.id)
  ]);
  state.ledger = ensureCategories(mergeLedgers(state.ledger, remote));
  saveLedger();
  if ((state.ledger.meta.updatedAt || 0) > (remote?.meta?.updatedAt || 0)) {
    state.sync?.publish(state.ledger);
  }
  const fresh = [
    ...active(state.ledger.incomes),
    ...active(state.ledger.expenses)
  ].find((item) => !before.has(item.id) && !state.seen.has(item.id));
  if (fresh && info?.origin && info.origin !== state.device.deviceId) {
    state.highlight = fresh.id;
    const who = fresh.person || "La otra persona";
    const label = fresh.category ? catName(fresh.category) : (fresh.source || "Ingreso");
    toast(`${who} registró ${label} · ${formatMoney(fresh.amount, state.ledger.meta.currency)}`);
  }
  render();
}

function startSync() {
  state.sync?.stop();
  if (!state.device?.pin) return;
  state.sync = createSync({
    pin: state.device.pin,
    deviceId: state.device.deviceId,
    onLedger: applyRemote,
    onStatus: (live) => {
      state.live = live;
      const pill = document.querySelector(".live");
      if (pill) {
        pill.dataset.state = live.state;
        pill.querySelector("span:last-child").textContent = liveLabel();
      }
      const note = document.getElementById("liveNote");
      if (note) note.textContent = live.detail || "";
    }
  });
  state.sync.start().then(() => {
    if (state.sync) state.sync.publish(state.ledger);
  });
}

function renderSetup() {
  const device = state.device || {};
  const couple = state.ledger?.meta?.couple || ["", ""];
  app.innerHTML = `
    <main class="app setup">
      <p class="label">Familia Rodríguez Chávez</p>
      <div class="page-title" data-menu-slot>
        <h1 class="page">Abrir la libreta</h1>
      </div>
      <p class="empty">Usen la misma frase en los dos teléfonos. Los ingresos se anotan a mano y los gastos se pueden escanear.</p>
      <form id="setupForm">
        <label class="field"><span>Tu nombre</span><input name="you" maxlength="40" required value="${esc(device.person || couple[0] || "")}"></label>
        <label class="field"><span>Nombre de tu pareja</span><input name="partner" maxlength="40" required value="${esc(couple[1] || "")}"></label>
        <label class="field"><span>Frase familiar</span><input name="pin" type="password" minlength="4" required placeholder="La misma en ambos celulares" value="${esc(device.pin || "")}"></label>
        <label class="field"><span>Moneda</span>
          <select name="currency">
            <option value="DOP" ${state.ledger?.meta?.currency !== "USD" ? "selected" : ""}>Pesos (RD$)</option>
            <option value="USD" ${state.ledger?.meta?.currency === "USD" ? "selected" : ""}>Dólares (US$)</option>
          </select>
        </label>
        <p class="note" id="setupError">${esc(state.error)}</p>
        <button class="primary" type="submit">Entrar a Control de Gastos</button>
      </form>
    </main>
  `;
  document.getElementById("setupForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const you = String(data.get("you") || "").trim();
    const partner = String(data.get("partner") || "").trim();
    const pin = String(data.get("pin") || "").trim();
    if (!you || !partner || pin.length < 4) {
      state.error = "Completa los dos nombres y una frase de al menos 4 caracteres.";
      render();
      return;
    }
    const currency = data.get("currency") === "USD" ? "USD" : "DOP";
    state.device = {
      deviceId: state.device?.deviceId || uid(),
      person: you,
      pin
    };
    state.ledger = ensureCategories(state.ledger ? normalize(state.ledger) : emptyLedger([you, partner], currency));
    state.ledger.meta.couple = [you, partner];
    state.ledger.meta.currency = currency;
    state.ledger.meta.updatedAt = Date.now();
    state.error = "";
    saveDevice();
    saveLedger();
    state.view = "home";
    startSync();
    render();
  });
}

function currentYear() {
  return state.month.slice(0, 4);
}

function renderHome() {
  const yearView = state.scope === "year";
  const summary = yearView ? summarizeYear(state.ledger, currentYear()) : summarize(state.ledger, state.month);
  const currency = summary.currency;
  const rankedCats = [...summary.byCategory].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  const maxCat = Math.max(1, ...rankedCats.map((item) => item.amount));
  const periodLabel = yearView ? `Año ${currentYear()}` : formatMonth(state.month);
  const wallets = walletsOf(state.ledger);
  const period = yearView ? currentYear() : state.month;
  const transfers = active(state.ledger.transfers)
    .filter((item) => inPeriod(item.date, period))
    .map((item) => ({ ...item, kind: "transfer" }));
  const moves = [...summary.moves, ...transfers]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0))
    .filter((item) => {
      if (state.filter === "all") return true;
      if (state.filter === "income") return item.kind === "income";
      if (state.filter === "expense") return item.kind === "expense";
      if (state.filter === "transfer") return item.kind === "transfer";
      return item.kind === "expense" && (expenseCategoryId(item.category, state.ledger) === state.filter || item.person === state.filter);
    });

  app.innerHTML = `
    <main class="app">
      <header class="top">
        <div class="brand" data-menu-slot>
          <div>
            <a href="index.html"><strong>Control de Gastos</strong></a>
            <small>${esc(people().join(" y ") || "Familia Rodríguez Chávez")}</small>
          </div>
        </div>
        <div class="top-actions">
          <div class="live" data-state="${esc(state.live.state)}"><i class="dot"></i><span>${esc(liveLabel())}</span></div>
          <button class="icon-btn" type="button" id="openSettings" aria-label="Ajustes">⚙</button>
        </div>
      </header>
      <p class="note" id="liveNote">${esc(state.live.detail || (state.live.room ? `Sala ${state.live.room}` : ""))}</p>
      <div class="entrybar">
        <button type="button" class="entry-in" id="addIncome">Ingreso</button>
        <button type="button" class="entry-out" id="addExpense">Gasto</button>
        <button type="button" class="scan" id="scanBtn">Escanear factura</button>
      </div>
      <div class="scopebar">
        <button class="chip ${yearView ? "" : "is-on"}" type="button" data-scope="month">Este mes</button>
        <button class="chip ${yearView ? "is-on" : ""}" type="button" data-scope="year">Todo el año</button>
        <button class="chip chip-analysis" type="button" id="openAnalysis">Analisis</button>
      </div>
      <div class="monthbar">
        <button class="icon-btn" type="button" id="prevMonth" aria-label="${yearView ? "Año anterior" : "Mes anterior"}">‹</button>
        <strong>${esc(periodLabel)}</strong>
        <button class="icon-btn" type="button" id="nextMonth" aria-label="${yearView ? "Año siguiente" : "Mes siguiente"}">›</button>
      </div>
      <p class="note">Los registros no se borran al cambiar de mes. Todo el año muestra el acumulado de enero a diciembre.</p>
      <section class="balance-now">
        <article class="card balance-total">
          <p class="label">Balance</p>
          <p class="money ${wallets.total < 0 ? "neg" : ""}">${esc(formatMoney(wallets.total, currency))}</p>
          <p class="note tight">Efectivo y banco juntos. Un retiro mueve el dinero; no lo gasta.</p>
        </article>
        <div class="wallet-split">
          <article class="card">
            <p class="label">Efectivo</p>
            <p class="money small ${wallets.cash < 0 ? "neg" : ""}">${esc(formatMoney(wallets.cash, currency))}</p>
          </article>
          <article class="card">
            <p class="label">Banco</p>
            <p class="money small ${wallets.bank < 0 ? "neg" : ""}">${esc(formatMoney(wallets.bank, currency))}</p>
          </article>
        </div>
        <div class="wallet-actions">
          <button class="ghost" type="button" id="addWithdraw">Retiro del banco</button>
          <button class="ghost" type="button" id="addDeposit">Depósito al banco</button>
        </div>
      </section>
      <section class="balance">
        <article class="card">
          <p class="label">Del periodo</p>
          <p class="money ${summary.left < 0 ? "neg" : ""}">${esc(formatMoney(summary.left, currency))}</p>
        </article>
        <article class="card">
          <p class="label">Ingresos</p>
          <p class="money small in">${esc(formatMoney(summary.earned, currency))}</p>
        </article>
        <article class="card">
          <p class="label">Gastos</p>
          <p class="money small out">${esc(formatMoney(summary.spent, currency))}</p>
        </article>
      </section>
      <section class="layout">
        <article class="card">
          <h2>Dónde está el gasto</h2>
          ${rankedCats.length ? rankedCats.map((cat) => `
            <div class="bar-row">
              <header>
                <span><i class="swatch" style="background:${esc(cat.tint)}"></i>${esc(cat.name)}</span>
                <span>${esc(formatMoney(cat.amount, currency))}${cat.budget ? ` / ${esc(formatMoney(cat.budget, currency))}` : ""}</span>
              </header>
              <div class="track"><i style="width:${Math.max(6, (cat.amount / maxCat) * 100)}%;background:${esc(cat.tint)}"></i></div>
            </div>
          `).join("") : `<p class="empty">Todavía no hay gastos ${yearView ? "este año" : "este mes"}. Escanea una factura o anota el primero.</p>`}
          ${yearView ? `
            <h2 class="year-title">Mes a mes</h2>
            <div class="year-months">
              ${summary.months.map((item) => `
                <button class="year-month ${item.month === state.month ? "is-on" : ""}" type="button" data-month="${esc(item.month)}">
                  <span>${esc(formatMonth(item.month).replace(` de ${currentYear()}`, ""))}</span>
                  <strong>${esc(formatMoney(item.spent, currency))}</strong>
                  <small>${item.count ? `${item.count} registros` : "Sin movimientos"}</small>
                </button>
              `).join("")}
            </div>
          ` : ""}
        </article>
        <article class="card">
          <h2>En la casa</h2>
          <div class="people">
            ${summary.byPerson.map((person) => `
              <div class="person">
                <div>
                  <strong>${esc(person.name)}</strong>
                  <small>Ingresó ${esc(formatMoney(person.earned, currency))}</small>
                </div>
                <strong>${esc(formatMoney(person.spent, currency))}</strong>
              </div>
            `).join("") || `<p class="empty">Cuando anoten un movimiento, aquí se ve quién lo hizo.</p>`}
          </div>
        </article>
      </section>
      <section class="card" style="margin-top:12px">
        <h2>Registros</h2>
        <label class="record-filter">
          <span>Filtro</span>
          <select id="recordFilter">
            ${recordFilterOptions().map((option) => `<option value="${esc(option.id)}" ${state.filter === option.id ? "selected" : ""}>${esc(option.name)}</option>`).join("")}
          </select>
        </label>
        <div class="moves">
          ${moves.length ? moves.map((item) => {
            const cat = item.kind === "expense" ? categoryById(expenseCategoryId(item.category, state.ledger), state.ledger) : null;
            const title = item.kind === "income"
              ? (item.source || "Ingreso")
              : item.kind === "transfer"
                ? (item.to === "cash" ? "Retiro del banco" : "Depósito al banco")
                : (item.merchant || cat.name);
            const detail = item.kind === "income"
              ? ` · ${accountLabel(accountOf(item))}`
              : item.kind === "transfer"
                ? ` · ${accountLabel(item.from)} → ${accountLabel(item.to)}`
                : ` · ${esc(cat.name)} · ${accountLabel(accountOf(item))}`;
            const sign = item.kind === "income" ? "+" : item.kind === "transfer" ? "" : "−";
            const tone = item.kind === "income" ? "in" : item.kind === "transfer" ? "move" : "out";
            return `
              <article class="move ${item.id === state.highlight ? "is-new" : ""}">
                <div class="move-main">
                  <div>
                    <strong>${esc(title)}</strong>
                    <small>${esc(formatDayTime(item.date, item.createdAt))} · ${esc(item.person || "Casa")}${detail}</small>
                  </div>
                  <em class="${tone}">${sign} ${esc(formatMoney(item.amount, currency))}</em>
                </div>
                <div class="move-actions">
                  <button class="ghost" type="button" data-edit="${esc(item.id)}" data-kind="${esc(item.kind)}">Modificar</button>
                  <button class="danger" type="button" data-delete="${esc(item.id)}" data-kind="${esc(item.kind)}">Eliminar</button>
                </div>
              </article>
            `;
          }).join("") : `<p class="empty">No hay registros con este filtro.</p>`}
        </div>
      </section>
    </main>
  `;

  document.querySelectorAll("[data-scope]").forEach((btn) => {
    btn.onclick = () => { state.scope = btn.dataset.scope; render(); };
  });
  document.getElementById("openAnalysis").onclick = () => { state.view = "analysis"; render(); };
  document.getElementById("prevMonth").onclick = () => {
    state.month = yearView ? `${Number(currentYear()) - 1}-${state.month.slice(5)}` : shiftMonth(state.month, -1);
    render();
  };
  document.getElementById("nextMonth").onclick = () => {
    state.month = yearView ? `${Number(currentYear()) + 1}-${state.month.slice(5)}` : shiftMonth(state.month, 1);
    render();
  };
  document.querySelectorAll("[data-month]").forEach((btn) => {
    btn.onclick = () => {
      state.month = btn.dataset.month;
      state.scope = "month";
      render();
    };
  });
  document.getElementById("openSettings").onclick = () => { state.view = "settings"; render(); };
  document.getElementById("addIncome").onclick = () => openForm("income");
  document.getElementById("addExpense").onclick = () => openForm("expense");
  document.getElementById("addWithdraw").onclick = () => openForm("transfer", null, "withdraw");
  document.getElementById("addDeposit").onclick = () => openForm("transfer", null, "deposit");
  document.getElementById("scanBtn").onclick = openScan;
  document.getElementById("recordFilter").onchange = (event) => {
    state.filter = event.currentTarget.value;
    render();
  };
  document.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.onclick = () => openDetail(btn.dataset.kind, btn.dataset.edit);
  });
  document.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.onclick = () => deleteRecord(btn.dataset.kind, btn.dataset.delete);
  });
}

function categoryAdminHtml() {
  return `
    <h2>Categorías</h2>
    <p class="note">Agreguen, cambien o quiten categorías. En Registros siguen sirviendo de filtro.</p>
    <div id="addCategoryForm" class="cat-add">
      <input id="newCategoryName" maxlength="32" placeholder="Nueva categoría" value="${esc(state.categoryDraft)}">
      <button class="primary" type="button" id="addCategoryBtn">Agregar categoría</button>
    </div>
    <div class="cat-list">
      ${cats().map((cat) => `
        <article class="cat-row">
          ${state.editingCategory === cat.id ? `
            <div class="cat-edit" data-rename="${esc(cat.id)}">
              <input name="name" maxlength="32" value="${esc(cat.name)}">
              <button class="primary" type="button" data-save-cat="${esc(cat.id)}">Guardar</button>
              <button class="ghost" type="button" data-cancel-cat="1">Cancelar</button>
            </div>
          ` : `
            <div>
              <i class="swatch" style="background:${esc(cat.tint)}"></i>
              <strong>${esc(cat.name)}</strong>
            </div>
            <div class="move-actions">
              <button class="ghost" type="button" data-cat-edit="${esc(cat.id)}">Modificar</button>
              ${cat.id === "otros" ? "" : `<button class="danger" type="button" data-cat-delete="${esc(cat.id)}">Eliminar</button>`}
            </div>
          `}
        </article>
      `).join("")}
    </div>
  `;
}

function bindCategoryAdmin() {
  document.getElementById("addCategoryBtn")?.addEventListener("click", () => {
    addCategory(document.getElementById("newCategoryName")?.value || "");
  });
  document.querySelectorAll("[data-cat-edit]").forEach((btn) => {
    btn.onclick = () => {
      state.editingCategory = btn.dataset.catEdit;
      render();
    };
  });
  document.querySelector("[data-cancel-cat]")?.addEventListener("click", () => {
    state.editingCategory = "";
    render();
  });
  document.querySelector("[data-save-cat]")?.addEventListener("click", (event) => {
    const form = event.currentTarget.closest("[data-rename]");
    renameCategory(event.currentTarget.dataset.saveCat, form?.querySelector("input[name='name']")?.value || "");
  });
  document.querySelectorAll("[data-cat-delete]").forEach((btn) => {
    btn.onclick = () => deleteCategory(btn.dataset.catDelete);
  });
}

function addCategory(raw) {
  const name = String(raw || "").trim().slice(0, 32);
  if (!name) {
    toast("Escribe el nombre de la categoría.");
    return;
  }
  if (cats().some((cat) => cat.name.toLowerCase() === name.toLowerCase())) {
    toast("Esa categoría ya existe.");
    return;
  }
  let id = slugCategory(name);
  const used = new Set((state.ledger.categories || []).map((cat) => cat.id));
  if (used.has(id)) id = `${id}-${Date.now().toString(16).slice(-4)}`;
  const otros = state.ledger.categories.findIndex((cat) => cat.id === "otros" && !cat.deleted);
  const record = { id, name, tint: nextCategoryTint(state.ledger), updatedAt: Date.now(), deleted: false };
  if (otros >= 0) state.ledger.categories.splice(otros, 0, record);
  else state.ledger.categories.push(record);
  state.categoryDraft = "";
  persistAndPublish();
  toast(`Categoría ${name} agregada`);
}

function renameCategory(id, raw) {
  const name = String(raw || "").trim().slice(0, 32);
  const current = (state.ledger.categories || []).find((cat) => cat.id === id && !cat.deleted);
  if (!current) return;
  if (!name) {
    toast("Escribe el nombre de la categoría.");
    return;
  }
  current.name = name;
  current.updatedAt = Date.now();
  state.editingCategory = "";
  persistAndPublish();
  toast("Categoría actualizada");
}

function deleteCategory(id) {
  if (id === "otros") return;
  const current = (state.ledger.categories || []).find((cat) => cat.id === id && !cat.deleted);
  if (!current) return;
  if (!confirm(`¿Eliminar la categoría ${current.name}? Los gastos de esa categoría pasan a Otros.`)) return;
  current.deleted = true;
  current.updatedAt = Date.now();
  for (const item of state.ledger.expenses) {
    if (item.category === id) {
      item.category = "otros";
      item.updatedAt = Date.now();
    }
  }
  if (state.ledger.budgets) delete state.ledger.budgets[id];
  if (state.filter === id) state.filter = "all";
  persistAndPublish();
  toast("Categoría eliminada");
}

function deleteRecord(kind, id) {
  const list = kind === "income" ? state.ledger.incomes : kind === "transfer" ? state.ledger.transfers : state.ledger.expenses;
  const current = list.find((item) => item.id === id && !item.deleted);
  if (!current) return;
  const label = kind === "income"
    ? (current.source || "este ingreso")
    : kind === "transfer"
      ? (current.to === "cash" ? "este retiro" : "este depósito")
      : (current.merchant || "este gasto");
  if (!confirm(`¿Eliminar ${label}?`)) return;
  current.deleted = true;
  current.updatedAt = Date.now();
  persistAndPublish();
  toast("Registro eliminado");
  render();
}

function openForm(kind, existing, transfer = "withdraw") {
  state.editing = existing || null;
  state.draft = existing ? {
    kind,
    amount: String(existing.amount ?? ""),
    category: expenseCategoryId(existing.category || "comida", state.ledger),
    source: existing.source || "Salario",
    person: existing.person || me(),
    date: existing.date || todayISO(),
    note: existing.note || "",
    merchant: existing.merchant || "",
    method: existing.method || "manual",
    ocrText: existing.ocrText || "",
    account: accountOf(existing),
    transfer: existing.to === "bank" ? "deposit" : "withdraw"
  } : { ...blankDraft(kind), person: me(), transfer };
  state.view = "form";
  state.error = "";
  render();
}

function openDetail(kind, id) {
  const list = kind === "income" ? state.ledger.incomes : kind === "transfer" ? state.ledger.transfers : state.ledger.expenses;
  const item = list.find((row) => row.id === id && !row.deleted);
  if (!item) return;
  openForm(kind, item);
}

function renderForm() {
  const draft = state.draft;
  const isExpense = draft.kind === "expense";
  const isTransfer = draft.kind === "transfer";
  const title = state.editing
    ? (isTransfer ? (draft.transfer === "deposit" ? "Editar depósito" : "Editar retiro") : isExpense ? "Editar gasto" : "Editar ingreso")
    : (isTransfer ? (draft.transfer === "deposit" ? "Depósito al banco" : "Retiro del banco") : isExpense ? "Nuevo gasto" : "Nuevo ingreso");
  app.innerHTML = `
    <main class="app sheet">
      <button class="linkish" type="button" id="backHome">← Volver</button>
      <div class="page-title" data-menu-slot>
        <h1 class="page">${title}</h1>
      </div>
      <form id="moveForm">
        <label class="field"><span>Monto</span><input class="amount-input" name="amount" inputmode="decimal" required value="${esc(draft.amount)}" placeholder="0.00"></label>
        <div class="amounts">
          ${["100", "250", "500", "1000", "2000"].map((n) => `<button class="chip choice" type="button" data-amount="${n}">${n}</button>`).join("")}
        </div>
        ${isTransfer ? `
          <p class="note">${draft.transfer === "deposit"
            ? "El efectivo baja y el banco sube. El balance total no cambia."
            : "El banco baja y el efectivo sube. El balance total no cambia."}</p>
        ` : isExpense ? `
          <label class="field"><span>Comercio</span><input name="merchant" maxlength="48" value="${esc(draft.merchant)}" placeholder="Supermercado, bomba, farmacia…"></label>
          <div class="field"><span>Categoría</span>
            <div class="choices">
              ${cats().map((cat) => `<button class="chip choice ${draft.category === cat.id ? "is-on" : ""}" type="button" data-category="${esc(cat.id)}">${esc(cat.name)}</button>`).join("")}
            </div>
          </div>
          <div class="field"><span>Pagado con</span>
            <div class="choices">
              <button class="chip choice ${draft.account === "cash" ? "is-on" : ""}" type="button" data-account="cash">Efectivo</button>
              <button class="chip choice ${draft.account !== "cash" ? "is-on" : ""}" type="button" data-account="bank">Banco</button>
            </div>
          </div>
        ` : `
          <div class="field"><span>Origen</span>
            <div class="choices">
              ${INCOME_SOURCES.map((source) => `<button class="chip choice ${draft.source === source ? "is-on" : ""}" type="button" data-source="${esc(source)}">${esc(source)}</button>`).join("")}
            </div>
          </div>
          <div class="field"><span>Entró a</span>
            <div class="choices">
              <button class="chip choice ${draft.account === "cash" ? "is-on" : ""}" type="button" data-account="cash">Efectivo</button>
              <button class="chip choice ${draft.account !== "cash" ? "is-on" : ""}" type="button" data-account="bank">Banco</button>
            </div>
          </div>
        `}
        <div class="field"><span>Quién lo registra</span>
          <div class="choices">
            ${people().map((name) => `<button class="chip choice ${draft.person === name ? "is-on" : ""}" type="button" data-person="${esc(name)}">${esc(name)}</button>`).join("")}
          </div>
        </div>
        <label class="field"><span>Fecha</span><input name="date" type="date" required value="${esc(draft.date)}"></label>
        <label class="field"><span>Nota</span><input name="note" maxlength="80" value="${esc(draft.note)}" placeholder="Opcional"></label>
        ${draft.ocrText ? `<p class="note">Leído de la factura. Revisa el monto antes de guardar.</p>` : ""}
        ${state.editing && isExpense ? `<p class="note">Puedes cambiar la categoría de este registro. Al guardar, el gráfico se actualiza con la categoría correcta.</p>` : ""}
        <p class="note">${esc(state.error)}</p>
        <div class="actions">
          <button class="primary" type="submit">${state.editing ? "Guardar cambios" : "Guardar"}</button>
          ${state.editing ? `<button class="danger" type="button" id="deleteMove">Borrar</button>` : `<button class="ghost" type="button" id="cancelForm">Cancelar</button>`}
        </div>
      </form>
      <div id="photoSlot"></div>
    </main>
  `;

  const form = document.getElementById("moveForm");
  document.getElementById("backHome").onclick = goHome;
  document.getElementById("cancelForm")?.addEventListener("click", goHome);
  form.querySelectorAll("[data-amount]").forEach((btn) => {
    btn.onclick = () => { form.amount.value = btn.dataset.amount; };
  });
  const keepDraft = () => {
    state.draft.amount = form.amount.value;
    state.draft.date = form.date.value;
    state.draft.note = form.note.value;
    if (form.merchant) state.draft.merchant = form.merchant.value;
  };
  form.querySelectorAll("[data-category]").forEach((btn) => {
    btn.onclick = () => { keepDraft(); state.draft.category = btn.dataset.category; render(); };
  });
  form.querySelectorAll("[data-source]").forEach((btn) => {
    btn.onclick = () => { keepDraft(); state.draft.source = btn.dataset.source; render(); };
  });
  form.querySelectorAll("[data-person]").forEach((btn) => {
    btn.onclick = () => { keepDraft(); state.draft.person = btn.dataset.person; render(); };
  });
  form.querySelectorAll("[data-account]").forEach((btn) => {
    btn.onclick = () => { keepDraft(); state.draft.account = btn.dataset.account; render(); };
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const amount = parseAmount(form.amount.value);
    if (amount === null || amount <= 0) {
      state.error = "Escribe un monto mayor que cero.";
      render();
      return;
    }
    const now = Date.now();
    const record = {
      id: state.editing?.id || uid(),
      amount,
      person: state.draft.person || me(),
      date: form.date.value || todayISO(),
      note: form.note.value.trim(),
      createdAt: state.editing?.createdAt || now,
      updatedAt: now,
      deleted: false
    };
    if (isTransfer) {
      const withdraw = state.draft.transfer !== "deposit";
      Object.assign(record, {
        from: withdraw ? "bank" : "cash",
        to: withdraw ? "cash" : "bank"
      });
      upsert(state.ledger.transfers, record);
    } else if (isExpense) {
      Object.assign(record, {
        category: expenseCategoryId(state.draft.category, state.ledger),
        merchant: form.merchant.value.trim(),
        method: state.draft.method,
        ocrText: state.draft.ocrText,
        account: state.draft.account === "cash" ? "cash" : "bank"
      });
      upsert(state.ledger.expenses, record);
      if (state.scanImage) savePhoto(record.id, state.scanImage).catch(() => {});
    } else {
      record.source = state.draft.source;
      record.account = state.draft.account === "cash" ? "cash" : "bank";
      upsert(state.ledger.incomes, record);
    }
    state.scanImage = null;
    state.seen.add(record.id);
    const wasEditing = Boolean(state.editing);
    persistAndPublish();
    toast(wasEditing
      ? (isTransfer ? "Movimiento actualizado" : isExpense ? "Gasto actualizado" : "Ingreso actualizado")
      : (isTransfer ? (state.draft.transfer === "deposit" ? "Depósito guardado" : "Retiro guardado") : isExpense ? "Gasto guardado" : "Ingreso guardado"));
    goHome();
  });
  document.getElementById("deleteMove")?.addEventListener("click", () => {
    if (!state.editing) return;
    const list = isTransfer ? state.ledger.transfers : isExpense ? state.ledger.expenses : state.ledger.incomes;
    const current = list.find((item) => item.id === state.editing.id);
    if (!current) return;
    current.deleted = true;
    current.updatedAt = Date.now();
    persistAndPublish();
    toast("Registro borrado");
    goHome();
  });

  if (state.editing && isExpense) {
    loadPhoto(state.editing.id).then((blob) => {
      if (!blob) return;
      const img = document.createElement("img");
      img.className = "thumb";
      img.alt = "Foto de la factura en este teléfono";
      img.src = URL.createObjectURL(blob);
      document.getElementById("photoSlot")?.prepend(img);
    }).catch(() => {});
  }
}

function upsert(list, record) {
  const index = list.findIndex((item) => item.id === record.id);
  if (index >= 0) list[index] = record;
  else list.unshift(record);
}

function renderSettings() {
  const budgets = state.ledger.budgets || {};
  app.innerHTML = `
    <main class="app sheet">
      <button class="linkish" type="button" id="backHome">← Volver</button>
      <div class="page-title" data-menu-slot>
        <h1 class="page">Ajustes</h1>
      </div>
      <form id="settingsForm">
        <label class="field"><span>Tu nombre en este teléfono</span><input name="you" maxlength="40" value="${esc(me())}"></label>
        <label class="field"><span>Primera persona</span><input name="one" maxlength="40" value="${esc(state.ledger.meta.couple[0] || "")}"></label>
        <label class="field"><span>Segunda persona</span><input name="two" maxlength="40" value="${esc(state.ledger.meta.couple[1] || "")}"></label>
        <label class="field"><span>Moneda</span>
          <select name="currency">
            <option value="DOP" ${state.ledger.meta.currency !== "USD" ? "selected" : ""}>Pesos (RD$)</option>
            <option value="USD" ${state.ledger.meta.currency === "USD" ? "selected" : ""}>Dólares (US$)</option>
          </select>
        </label>
        <label class="field"><span>Frase familiar</span><input name="pin" type="password" minlength="4" value="${esc(state.device.pin || "")}"></label>
        <h2>Saldo inicial</h2>
        <p class="note">Pon lo que había en efectivo y en el banco antes de los registros de esta libreta.</p>
        <label class="field"><span>Efectivo inicial</span><input name="cashOpen" inputmode="decimal" value="${esc(state.ledger.wallets?.cash || "")}" placeholder="0.00"></label>
        <label class="field"><span>Banco inicial</span><input name="bankOpen" inputmode="decimal" value="${esc(state.ledger.wallets?.bank || "")}" placeholder="0.00"></label>
        ${categoryAdminHtml()}
        <h2>Presupuesto del mes</h2>
        ${cats().map((cat) => `
          <label class="field"><span>${esc(cat.name)}</span><input name="budget-${esc(cat.id)}" inputmode="decimal" value="${esc(budgets[cat.id] || "")}" placeholder="Sin tope"></label>
        `).join("")}
        <p class="note">La foto de la factura se queda en el teléfono que la tomó. La libreta compartida solo se abre en los teléfonos que entraron con la misma cuenta y la misma frase familiar.</p>
        <div class="actions">
          <button class="primary" type="submit">Guardar ajustes</button>
          <button class="ghost" type="button" id="exportCsv">Exportar CSV</button>
        </div>
      </form>
    </main>
  `;
  document.getElementById("backHome").onclick = goHome;
  document.getElementById("exportCsv").onclick = exportCsv;
  bindCategoryAdmin();
  document.getElementById("settingsForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const pin = String(data.get("pin") || "").trim();
    if (pin.length < 4) {
      toast("La frase familiar necesita al menos 4 caracteres.");
      return;
    }
    state.ledger.meta.couple = [String(data.get("one") || "").trim(), String(data.get("two") || "").trim()];
    state.ledger.meta.currency = data.get("currency") === "USD" ? "USD" : "DOP";
    state.device.person = String(data.get("you") || "").trim() || state.ledger.meta.couple[0];
    const pinChanged = pin !== state.device.pin;
    state.device.pin = pin;
    const nextBudgets = {};
    for (const cat of cats()) {
      const amount = parseAmount(data.get(`budget-${cat.id}`));
      if (amount) nextBudgets[cat.id] = amount;
    }
    state.ledger.budgets = nextBudgets;
    state.ledger.wallets = {
      cash: parseAmount(data.get("cashOpen")) || 0,
      bank: parseAmount(data.get("bankOpen")) || 0,
      updatedAt: Date.now()
    };
    saveDevice();
    persistAndPublish();
    if (pinChanged) startSync();
    toast("Ajustes guardados");
    goHome();
  });
}

function exportCsv() {
  const period = state.scope === "year" ? currentYear() : state.month;
  const rows = [["tipo", "fecha", "persona", "categoria", "comercio", "monto", "nota"]];
  for (const item of active(state.ledger.incomes).filter((row) => String(row.date || "").startsWith(period))) {
    rows.push(["ingreso", item.date, item.person, item.source, "", item.amount, item.note || ""]);
  }
  for (const item of active(state.ledger.expenses).filter((row) => String(row.date || "").startsWith(period))) {
    rows.push(["gasto", item.date, item.person, catName(item.category), item.merchant || "", item.amount, item.note || ""]);
  }
  for (const item of active(state.ledger.transfers).filter((row) => String(row.date || "").startsWith(period))) {
    rows.push([item.to === "cash" ? "retiro" : "deposito", item.date, item.person, `${accountLabel(item.from)} a ${accountLabel(item.to)}`, "", item.amount, item.note || ""]);
  }
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = state.scope === "year" ? `gastos-${currentYear()}.csv` : `gastos-${state.month}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function goHome() {
  state.view = "home";
  state.editing = null;
  state.error = "";
  render();
}

function render() {
  if (!state.device?.pin || !people().length) {
    renderSetup();
    return;
  }
  if (state.view === "form") renderForm();
  else if (state.view === "settings") renderSettings();
  else if (state.view === "analysis") renderAnalysis();
  else renderHome();
}

function donut(categories, spent) {
  const radius = 54;
  const circ = 2 * Math.PI * radius;
  let offset = 0;
  const slices = categories.filter((cat) => cat.amount > 0);
  if (!slices.length) {
    return `<svg class="donut" viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="${radius}" fill="none" stroke="#2a2e38" stroke-width="16"></circle></svg>`;
  }
  const rings = slices.map((cat) => {
    const len = circ * (cat.amount / spent);
    const circle = `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="${esc(cat.tint)}" stroke-width="16" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)"></circle>`;
    offset += len;
    return circle;
  }).join("");
  return `<svg class="donut" viewBox="0 0 140 140" role="img" aria-label="Distribución del gasto">${rings}</svg>`;
}

function trendChart(months, currency) {
  const max = Math.max(1, ...months.map((item) => Math.max(item.earned, item.spent)));
  return `
    <div class="trend" role="img" aria-label="Ingresos y gastos por mes">
      ${months.map((item) => `
        <div class="trend-col" title="${esc(item.month)}">
          <div class="trend-bars">
            <i class="in" style="height:${Math.max(item.earned ? 6 : 0, (item.earned / max) * 100)}%"></i>
            <i class="out" style="height:${Math.max(item.spent ? 6 : 0, (item.spent / max) * 100)}%"></i>
          </div>
          <span>${esc(item.label)}</span>
        </div>
      `).join("")}
    </div>
    <p class="legend"><i class="in"></i> Ingresos <i class="out"></i> Gastos · tope ${esc(formatMoney(max, currency))}</p>
  `;
}

function renderAnalysis() {
  const yearView = state.scope === "year";
  const report = buildAnalysis(state.ledger, { scope: state.scope, month: state.month });
  const currency = report.currency;
  const periodLabel = yearView ? `Año ${currentYear()}` : formatMonth(state.month);
  const maxPerson = Math.max(1, ...report.byPerson.map((person) => Math.max(person.earned, person.spent)));

  app.innerHTML = `
    <main class="app analysis">
      <header class="top">
        <div class="brand" data-menu-slot>
          <div>
            <a href="index.html"><strong>Analisis</strong></a>
            <small>Finanzas de ${esc(people().join(" y ") || "la casa")}</small>
          </div>
        </div>
        <button class="ghost" type="button" id="backHome">Volver</button>
      </header>
      <div class="scopebar">
        <button class="chip ${yearView ? "" : "is-on"}" type="button" data-scope="month">Este mes</button>
        <button class="chip ${yearView ? "is-on" : ""}" type="button" data-scope="year">Todo el año</button>
        <button class="chip chip-analysis is-on" type="button">Analisis</button>
      </div>
      <div class="monthbar">
        <button class="icon-btn" type="button" id="prevMonth" aria-label="${yearView ? "Año anterior" : "Mes anterior"}">‹</button>
        <strong>${esc(periodLabel)}</strong>
        <button class="icon-btn" type="button" id="nextMonth" aria-label="${yearView ? "Año siguiente" : "Mes siguiente"}">›</button>
      </div>
      ${report.empty ? `<p class="empty">Cuando haya ingresos o gastos, aquí aparece la lectura de la casa: ahorro, ritmo y dónde se está yendo el dinero.</p>` : `
        <section class="kpis">
          <article class="card">
            <p class="label">Tasa de ahorro</p>
            <p class="money ${report.savingsRate < 0 ? "neg" : ""}">${esc(String(report.savingsRate))}%</p>
            <small class="muted">Lo que queda después de gastar</small>
          </article>
          <article class="card">
            <p class="label">Se gasta del ingreso</p>
            <p class="money small out">${esc(String(report.spendRate))}%</p>
            <small class="muted">${esc(formatMoney(report.spent, currency))} de ${esc(formatMoney(report.earned, currency))}</small>
          </article>
          <article class="card">
            <p class="label">Vs periodo anterior</p>
            <p class="money small ${report.previous.spent && report.spendChange > 0 ? "out" : "in"}">${report.previous.spent ? `${report.spendChange > 0 ? "+" : ""}${esc(String(report.spendChange))}%` : "—"}</p>
            <small class="muted">${report.previous.spent ? `Gasto anterior ${esc(formatMoney(report.previous.spent, currency))}` : "Sin gasto en el periodo anterior"}</small>
          </article>
          <article class="card">
            <p class="label">${report.projection ? "Cierre proyectado" : "Promedio mensual"}</p>
            <p class="money small">${esc(formatMoney(report.projection ? report.projection.close : report.avgMonthSpend, currency))}</p>
            <small class="muted">${report.projection ? `Ritmo de ${esc(formatMoney(report.projection.daily, currency))} al día` : "Meses con movimiento"}</small>
          </article>
        </section>
        <section class="layout">
          <article class="card">
            <h2>En qué se va el dinero</h2>
            <div class="donut-wrap">
              ${donut(report.categories, report.spent || 1)}
              <div>
                <p class="label">Gasto del periodo</p>
                <p class="money small">${esc(formatMoney(report.spent, currency))}</p>
                <p class="muted">${report.top ? `${esc(report.top.name)} es la categoría mayor` : "Sin gastos"}</p>
              </div>
            </div>
            ${report.categories.filter((cat) => cat.amount > 0).map((cat) => `
              <div class="bar-row">
                <header>
                  <span><i class="swatch" style="background:${esc(cat.tint)}"></i>${esc(cat.name)}</span>
                  <span>${esc(String(cat.share))}% · ${esc(formatMoney(cat.amount, currency))}</span>
                </header>
                <div class="track"><i style="width:${Math.max(6, cat.share)}%;background:${esc(cat.tint)}"></i></div>
              </div>
            `).join("")}
          </article>
          <article class="card">
            <h2>Esencial y discrecional</h2>
            <div class="split">
              <div>
                <p class="label">Esencial</p>
                <p class="money small">${esc(formatMoney(report.essential, currency))}</p>
                <small class="muted">${esc(String(report.essentialShare))}% · comida, casa, salud, transporte</small>
              </div>
              <div>
                <p class="label">Discrecional</p>
                <p class="money small">${esc(formatMoney(report.discretionary, currency))}</p>
                <small class="muted">${esc(String(report.discretionaryShare))}% · compras, ocio, regalos, ofrendas y otros</small>
              </div>
            </div>
            <div class="stack" aria-hidden="true">
              <i class="need" style="width:${report.essentialShare}%"></i>
              <i class="want" style="width:${report.discretionaryShare}%"></i>
            </div>
            <h2 class="year-title">Control de presupuesto</h2>
            ${yearView ? `<p class="note">Los topes del año son el presupuesto mensual multiplicado por 12.</p>` : ""}
            ${report.categories.some((cat) => cat.budget > 0) ? report.categories.filter((cat) => cat.budget > 0).map((cat) => `
              <div class="bar-row">
                <header>
                  <span>${esc(cat.name)}</span>
                  <span>${esc(formatMoney(cat.amount, currency))} / ${esc(formatMoney(cat.budget, currency))}</span>
                </header>
                <div class="track"><i class="${cat.amount > cat.budget ? "over" : ""}" style="width:${Math.min(100, Math.max(6, cat.budgetUsed))}%;background:${cat.amount > cat.budget ? "#ff6d5c" : cat.tint}"></i></div>
              </div>
            `).join("") : `<p class="empty">En Ajustes pueden poner un tope por categoría. Aquí se ve si la casa lo está respetando.</p>`}
          </article>
        </section>
        <section class="card" style="margin-top:12px">
          <h2>Ritmo del año</h2>
          ${trendChart(report.months, currency)}
        </section>
        <section class="layout" style="margin-top:12px">
          <article class="card">
            <h2>Quién mueve la casa</h2>
            ${report.byPerson.map((person) => `
              <div class="bar-row">
                <header><span>${esc(person.name)}</span><span>Gastó ${esc(formatMoney(person.spent, currency))}</span></header>
                <div class="track"><i style="width:${Math.max(6, (person.spent / maxPerson) * 100)}%;background:#e4b15a"></i></div>
                <small class="muted">Ingresó ${esc(formatMoney(person.earned, currency))}</small>
              </div>
            `).join("")}
          </article>
          <article class="card">
            <h2>Gastos más grandes</h2>
            ${report.largest.length ? report.largest.map((item) => `
              <div class="move">
                <div>
                  <strong>${esc(item.merchant || item.categoryName)}</strong>
                  <small>${esc(formatDayTime(item.date, item.createdAt))} · ${esc(item.person || "Casa")} · ${esc(item.categoryName)}</small>
                </div>
                <em class="out">${esc(formatMoney(item.amount, currency))}</em>
              </div>
            `).join("") : `<p class="empty">No hay gastos en este periodo.</p>`}
          </article>
        </section>
        <section class="card advice" style="margin-top:12px">
          <h2>Lectura para la casa</h2>
          <ul>
            ${report.advice.map((line) => `<li>${esc(line)}</li>`).join("")}
          </ul>
        </section>
      `}
    </main>
  `;

  document.getElementById("backHome").onclick = goHome;
  document.querySelectorAll("[data-scope]").forEach((btn) => {
    btn.onclick = () => { state.scope = btn.dataset.scope; render(); };
  });
  document.getElementById("prevMonth").onclick = () => {
    state.month = yearView ? `${Number(currentYear()) - 1}-${state.month.slice(5)}` : shiftMonth(state.month, -1);
    render();
  };
  document.getElementById("nextMonth").onclick = () => {
    state.month = yearView ? `${Number(currentYear()) + 1}-${state.month.slice(5)}` : shiftMonth(state.month, 1);
    render();
  };
}

function stopCamera() {
  state.stream?.getTracks().forEach((track) => track.stop());
  state.stream = null;
  scanVideo.srcObject = null;
  scanVideo.hidden = true;
}

function openScan() {
  state.scanImage = null;
  scanPreview.hidden = true;
  scanPreview.removeAttribute("src");
  scanRead.disabled = true;
  scanRead.textContent = "Leer factura";
  scanProgress.hidden = true;
  scanStatus.textContent = "Usa la cámara del celular o elige una foto del ticket.";
  scanOverlay.classList.add("open");
  scanOverlay.setAttribute("aria-hidden", "false");
}

function closeScan() {
  stopCamera();
  scanOverlay.classList.remove("open");
  scanOverlay.setAttribute("aria-hidden", "true");
}

async function useImage(file) {
  if (!file) return;
  state.scanImage = file;
  scanPreview.src = URL.createObjectURL(file);
  scanPreview.hidden = false;
    scanRead.disabled = false;
    scanRead.textContent = "Leer factura";
    scanStatus.textContent = "Foto lista. Pulsa Leer factura.";
    stopCamera();
}

scanFile.addEventListener("change", () => useImage(scanFile.files?.[0]));
scanClose.addEventListener("click", closeScan);
scanCamera.addEventListener("click", async () => {
  try {
    stopCamera();
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false
    });
    scanVideo.srcObject = state.stream;
    scanVideo.hidden = false;
    scanStatus.textContent = "Cuando el ticket se vea claro, toma la foto con el botón de abajo o captura un cuadro.";
    scanRead.disabled = false;
    scanRead.textContent = "Capturar y leer";
  } catch {
    scanStatus.textContent = "No se pudo abrir la cámara. Elige una foto del ticket.";
  }
});

scanRead.addEventListener("click", async () => {
  try {
    if (!state.scanImage && state.stream) {
      const canvas = document.createElement("canvas");
      canvas.width = scanVideo.videoWidth || 1280;
      canvas.height = scanVideo.videoHeight || 720;
      canvas.getContext("2d").drawImage(scanVideo, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
      await useImage(blob);
    }
    if (!state.scanImage) {
      scanStatus.textContent = "Primero toma o elige una foto.";
      return;
    }
    scanRead.disabled = true;
    scanProgress.hidden = false;
    scanProgress.value = 0.05;
    const text = await readReceipt(state.scanImage, (progress, label) => {
      scanProgress.value = progress;
      scanStatus.textContent = label;
    });
    const parsed = parseReceipt(text);
    closeScan();
    state.draft = {
      ...blankDraft("expense"),
      amount: parsed.amount ? String(parsed.amount) : "",
      category: parsed.category || "otros",
      merchant: parsed.merchant || "",
      date: parsed.date || todayISO(),
      person: me(),
      method: "scan",
      ocrText: parsed.snippet || text.slice(0, 400),
      note: parsed.amount ? "" : "Revisa el monto: la lectura no lo encontró claro."
    };
    state.view = "form";
    state.editing = null;
    render();
    if (!parsed.amount) toast("No encontré el total. Escríbelo y guarda.");
    else toast("Factura leída. Confirma el gasto.");
  } catch {
    scanRead.disabled = false;
    scanStatus.textContent = "No pude leer la factura. Puedes anotar el gasto a mano.";
  }
});

function boot() {
  state.device = loadJSON(DEVICE_KEY, null);
  const stored = loadJSON(LEDGER_KEY, null);
  state.ledger = ensureCategories(stored ? normalize(stored) : emptyLedger());
  saveLedger();
  if (state.device?.pin && people().length) startSync();
  render();
}

boot();

if (location.hostname.endsWith("github.io") && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
