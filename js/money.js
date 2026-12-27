export const CATEGORIES = [
  { id: "combustible", name: "Combustible", tint: "#f0a35e" },
  { id: "comida", name: "Comida", tint: "#ff8b7b" },
  { id: "transporte", name: "Transporte", tint: "#7eb6ff" },
  { id: "compras", name: "Compras", tint: "#d7a6ff" },
  { id: "salud", name: "Salud", tint: "#6edcb5" },
  { id: "servicios", name: "Servicios", tint: "#8fd3ff" },
  { id: "hogar", name: "Hogar", tint: "#e7c56b" },
  { id: "entretenimiento", name: "Entretenimiento", tint: "#ff9ec7" },
  { id: "educacion", name: "Educación", tint: "#9ad07a" },
  { id: "mesada", name: "Mesada", tint: "#f2c14e" },
  { id: "prestamo", name: "Préstamo", tint: "#c9a0ff" },
  { id: "propina", name: "Propina", tint: "#7ad0c8" },
  { id: "regalo", name: "Regalo", tint: "#ff8fb8" },
  { id: "ofrendas", name: "Ofrendas", tint: "#d4b483" },
  { id: "cumpleanos", name: "Cumpleaños", tint: "#ffb86b" },
  { id: "otros", name: "Otros", tint: "#c5c1b7" }
];

export const DEFAULT_CATEGORIES = CATEGORIES.map((cat) => ({ ...cat }));

const CATEGORY_TINTS = ["#f0a35e", "#ff8b7b", "#7eb6ff", "#d7a6ff", "#6edcb5", "#8fd3ff", "#e7c56b", "#ff9ec7", "#9ad07a", "#f2c14e", "#c9a0ff", "#7ad0c8", "#ff8fb8", "#d4b483", "#ffb86b", "#c5c1b7"];

export const INCOME_SOURCES = ["Salario", "Extra", "Negocio", "Transferencia", "Mesada", "Remesa", "Otro"];

const CATEGORY_RULES = [
  ["combustible", /\b(shell|texaco|esso|terpel|gasolina|combustible|petroleo|petróleo|glp|fuel|estacion de servicio|estación de servicio)\b/i],
  ["servicios", /\b(claro|altice|edesur|edeeste|edenorte|caasd|netflix|internet|electricidad|energ[ií]a|factura de luz|agua)\b/i],
  ["salud", /\b(farmacia|cl[ií]nica|m[eé]dic|hospital|laboratorio|odont|ars)\b/i],
  ["transporte", /\b(uber|indrive|in drive|peaje|taxi|metro|telef[eé]rico|pasaje|transporte)\b/i],
  ["comida", /\b(restaurante|supermercado|pizza|comida|colmado|mercado|cafeter|caf[eé]|starbucks|mcdonald|burger|nacional|jumbo|bravo|sirena|pricesmart|almuerzo|cena|desayuno)\b/i],
  ["educacion", /\b(colegio|escuela|universidad|matr[ií]cula|curso|libro|educaci[oó]n)\b/i],
  ["hogar", /\b(ferreter[ií]a|mueble|limpieza|hogar|detergente)\b/i],
  ["entretenimiento", /\b(cine|spotify|disney|juego|bar|discoteca|entretenimiento)\b/i],
  ["compras", /\b(tienda|plaza|amazon|shein|zara|ropa|compras)\b/i],
  ["mesada", /\b(mesada)\b/i],
  ["prestamo", /\b(pr[eé]stamo|prestamo)\b/i],
  ["propina", /\b(propina)\b/i],
  ["regalo", /\b(regalo|regalos)\b/i],
  ["ofrendas", /\b(ofrenda|ofrendas|diezmo)\b/i],
  ["cumpleanos", /\b(cumplea[nñ]os|cumple)\b/i]
];

export function emptyLedger(couple = ["", ""], currency = "DOP") {
  return {
    version: 1,
    meta: {
      couple,
      currency,
      createdAt: Date.now(),
      updatedAt: Date.now()
    },
    budgets: {},
    categories: defaultCategories(),
    wallets: { cash: 0, bank: 0, updatedAt: 0 },
    incomes: [],
    expenses: [],
    transfers: []
  };
}

export function accountOf(item) {
  return item?.account === "cash" ? "cash" : "bank";
}

export function walletsOf(ledger) {
  const opening = ledger?.wallets || {};
  let cash = Number(opening.cash || 0);
  let bank = Number(opening.bank || 0);
  for (const item of active(ledger?.incomes)) {
    if (accountOf(item) === "cash") cash += Number(item.amount || 0);
    else bank += Number(item.amount || 0);
  }
  for (const item of active(ledger?.expenses)) {
    if (accountOf(item) === "cash") cash -= Number(item.amount || 0);
    else bank -= Number(item.amount || 0);
  }
  for (const item of active(ledger?.transfers)) {
    const amount = Number(item.amount || 0);
    if (item.from === "cash") cash -= amount;
    else bank -= amount;
    if (item.to === "cash") cash += amount;
    else bank += amount;
  }
  cash = round(cash);
  bank = round(bank);
  return { cash, bank, total: round(cash + bank) };
}

export function defaultCategories() {
  return DEFAULT_CATEGORIES.map((cat) => ({ ...cat, updatedAt: 1, deleted: false }));
}

export function slugCategory(name) {
  const slug = String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  return slug || `cat-${Date.now()}`;
}

export function categoriesOf(ledger) {
  const list = Array.isArray(ledger?.categories) ? ledger.categories : [];
  const live = list.filter((cat) => cat && cat.id && !cat.deleted);
  return live.length ? live : defaultCategories();
}

export function ensureCategories(ledger) {
  const data = ledger || emptyLedger();
  if (!Array.isArray(data.transfers)) data.transfers = [];
  if (!data.wallets) data.wallets = { cash: 0, bank: 0, updatedAt: 0 };
  if (!Array.isArray(data.categories) || !data.categories.length) {
    data.categories = defaultCategories();
    return data;
  }
  const ids = new Set(data.categories.map((cat) => cat.id));
  if (!ids.has("cumpleanos")) {
    const otros = data.categories.findIndex((cat) => cat.id === "otros" && !cat.deleted);
    const birthday = { id: "cumpleanos", name: "Cumpleaños", tint: "#ffb86b", updatedAt: Date.now(), deleted: false };
    if (otros >= 0) data.categories.splice(otros, 0, birthday);
    else data.categories.push(birthday);
  }
  if (!data.categories.some((cat) => cat.id === "otros" && !cat.deleted)) {
    data.categories.push({ id: "otros", name: "Otros", tint: "#c5c1b7", updatedAt: Date.now(), deleted: false });
  }
  return data;
}

export function nextCategoryTint(ledger) {
  const used = new Set(categoriesOf(ledger).map((cat) => cat.tint));
  return CATEGORY_TINTS.find((tint) => !used.has(tint)) || CATEGORY_TINTS[categoriesOf(ledger).length % CATEGORY_TINTS.length];
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function todayISO(date = new Date()) {
  const z = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${z(date.getMonth() + 1)}-${z(date.getDate())}`;
}

export function monthKey(date = new Date()) {
  return todayISO(date).slice(0, 7);
}

export function shiftMonth(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKey(d);
}

export function formatMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  const label = new Intl.DateTimeFormat("es-DO", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDay(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-DO", { day: "numeric", month: "short" }).format(new Date(y, m - 1, d));
}

export function formatClock(stamp) {
  const time = Number(stamp);
  if (!time) return "";
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return "";
  const hour24 = date.getHours();
  const hour = hour24 % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hour}:${minutes} ${hour24 >= 12 ? "pm" : "am"}`;
}

export function formatDayTime(iso, stamp) {
  const day = formatDay(iso);
  const clock = formatClock(stamp);
  return clock ? `${day} ${clock}` : day;
}

export function currencySymbol(currency) {
  return currency === "USD" ? "US$" : "RD$";
}

export function formatMoney(amount, currency = "DOP") {
  const formatted = new Intl.NumberFormat("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);
  return `${currencySymbol(currency)} ${formatted}`;
}

export function parseAmount(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let s = String(raw ?? "").trim().replace(/\s/g, "").replace(/rd\$|us\$|dop|usd|\$/ig, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (s.includes(",")) {
    const parts = s.split(",");
    if (parts.length > 2) s = s.replace(/,/g, "");
    else if (parts[1] && parts[1].length === 3 && parts[0].length <= 3) s = s.replace(",", "");
    else s = s.replace(",", ".");
  } else if ((s.match(/\./g) || []).length > 1) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function categoryById(id, ledger) {
  const list = ledger ? categoriesOf(ledger) : CATEGORIES;
  return list.find((c) => c.id === id) || list.find((c) => c.id === "otros") || list[list.length - 1] || CATEGORIES[CATEGORIES.length - 1];
}

export function expenseCategoryId(id, ledger) {
  const list = ledger ? categoriesOf(ledger) : CATEGORIES;
  return list.some((cat) => cat.id === id) ? id : "otros";
}

export function guessCategory(text) {
  const blob = String(text || "");
  for (const [id, rule] of CATEGORY_RULES) {
    if (rule.test(blob)) return id;
  }
  return "otros";
}

function extractAmounts(line) {
  const re = /(?:RD\$|US\$|DOP|USD|\$)\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)|(?:(?<![A-Za-z0-9])(\d{1,3}(?:[.,]\d{3})+[.,]\d{2}|\d+[.,]\d{2}))/gi;
  const found = [];
  let match;
  while ((match = re.exec(line))) {
    const n = parseAmount(match[1] || match[2]);
    if (n !== null && n > 0 && n < 10000000) found.push(n);
  }
  return found;
}

function lineRank(line) {
  if (/sub\s*total/i.test(line)) return 0;
  if (/cambio|vuelto|descuento/i.test(line)) return 0;
  if (/itbis|impuesto|\btax\b/i.test(line) && !/total/i.test(line)) return 0;
  if (/total\s*a\s*pagar|total\s*general|grand\s*total|total\s*factura/i.test(line)) return 4;
  if (/\btotal\b/i.test(line)) return 3;
  if (/a\s*pagar|amount\s*due|monto\s*total|\bmonto\b/i.test(line)) return 2;
  return 0;
}

function parseDate(text) {
  const match = String(text).match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (!match) return "";
  let day = Number(match[1]);
  let month = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  if (month > 12 && day <= 12) {
    const swap = day;
    day = month;
    month = swap;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return "";
  const z = (n) => String(n).padStart(2, "0");
  return `${year}-${z(month)}-${z(day)}`;
}

function merchantFrom(lines) {
  for (const line of lines.slice(0, 8)) {
    const letters = (line.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || []).length;
    if (letters < 4) continue;
    if (/rnc|ncf|telefono|tel[eé]fono|fecha|factura|itbis|total|direcci[oó]n|www\.|@/i.test(line)) continue;
    return line.slice(0, 48);
  }
  return "";
}

export function parseReceipt(text) {
  const lines = String(text || "")
    .split(/\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  let best = null;
  lines.forEach((line, index) => {
    const rank = lineRank(line);
    if (!rank) return;
    const amounts = extractAmounts(line);
    if (!amounts.length) return;
    const amount = amounts[amounts.length - 1];
    if (!best || rank > best.rank || (rank === best.rank && index > best.index)) {
      best = { rank, index, amount };
    }
  });
  if (!best) {
    const all = lines.flatMap(extractAmounts);
    if (all.length) best = { amount: Math.max(...all) };
  }
  const blob = lines.join(" ");
  return {
    amount: best ? best.amount : null,
    date: parseDate(blob),
    merchant: merchantFrom(lines),
    category: guessCategory(blob),
    snippet: lines.slice(0, 12).join("\n").slice(0, 400)
  };
}

export function mergeRecords(left = [], right = []) {
  const map = new Map();
  for (const rec of [...left, ...right]) {
    if (!rec || !rec.id) continue;
    const prev = map.get(rec.id);
    if (!prev || (rec.updatedAt || 0) >= (prev.updatedAt || 0)) map.set(rec.id, rec);
  }
  return [...map.values()].sort((a, b) => {
    const byDate = String(b.date || "").localeCompare(String(a.date || ""));
    if (byDate) return byDate;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

export function mergeLedgers(local, remote) {
  if (!remote) return local;
  if (!local) return normalize(remote);
  const left = normalize(local);
  const right = normalize(remote);
  const localCount = active(left.incomes).length + active(left.expenses).length + active(left.transfers).length;
  const remoteCount = active(right.incomes).length + active(right.expenses).length + active(right.transfers).length;
  const remoteLeads = remoteCount > 0 && localCount === 0
    ? true
    : (right.meta.updatedAt || 0) >= (left.meta.updatedAt || 0);
  const chosenCouple = (remoteLeads ? right.meta.couple : left.meta.couple).filter(Boolean);
  const fallbackCouple = (remoteLeads ? left.meta.couple : right.meta.couple).filter(Boolean);
  const meta = {
    ...(remoteLeads ? left.meta : right.meta),
    ...(remoteLeads ? right.meta : left.meta),
    couple: chosenCouple.length ? (remoteLeads ? right.meta.couple : left.meta.couple) : (fallbackCouple.length ? (remoteLeads ? left.meta.couple : right.meta.couple) : ["", ""]),
    updatedAt: Math.max(left.meta.updatedAt || 0, right.meta.updatedAt || 0)
  };
  const leftBudgets = left.budgets || {};
  const rightBudgets = right.budgets || {};
  let budgets;
  if (!Object.keys(leftBudgets).length) budgets = { ...rightBudgets };
  else if (!Object.keys(rightBudgets).length) budgets = { ...leftBudgets };
  else budgets = remoteLeads ? { ...leftBudgets, ...rightBudgets } : { ...rightBudgets, ...leftBudgets };
  return normalize({
    version: 1,
    meta,
    budgets,
    categories: mergeRecords(left.categories, right.categories),
    wallets: (right.wallets?.updatedAt || 0) >= (left.wallets?.updatedAt || 0) ? right.wallets : left.wallets,
    incomes: mergeRecords(left.incomes, right.incomes),
    expenses: mergeRecords(left.expenses, right.expenses),
    transfers: mergeRecords(left.transfers, right.transfers)
  });
}

export function normalize(ledger) {
  const base = emptyLedger();
  const src = ledger || {};
  const couple = Array.isArray(src.meta?.couple) ? src.meta.couple.slice(0, 2) : base.meta.couple;
  while (couple.length < 2) couple.push("");
  return {
    version: 1,
    meta: {
      couple: couple.map((name) => String(name || "").slice(0, 40)),
      currency: src.meta?.currency === "USD" ? "USD" : "DOP",
      createdAt: src.meta?.createdAt || Date.now(),
      updatedAt: src.meta?.updatedAt || 0
    },
    budgets: { ...(src.budgets || {}) },
    categories: Array.isArray(src.categories) && src.categories.length
      ? src.categories.map((cat) => ({
        id: String(cat.id || "").slice(0, 40),
        name: String(cat.name || "").slice(0, 32),
        tint: String(cat.tint || "#c5c1b7"),
        updatedAt: cat.updatedAt || 0,
        deleted: Boolean(cat.deleted)
      })).filter((cat) => cat.id)
      : defaultCategories(),
    wallets: {
      cash: Number(src.wallets?.cash || 0),
      bank: Number(src.wallets?.bank || 0),
      updatedAt: src.wallets?.updatedAt || 0
    },
    incomes: Array.isArray(src.incomes) ? src.incomes : [],
    expenses: Array.isArray(src.expenses) ? src.expenses : [],
    transfers: Array.isArray(src.transfers) ? src.transfers : []
  };
}

export function active(list) {
  return (list || []).filter((item) => item && !item.deleted);
}

export function inPeriod(date, period) {
  return String(date || "").startsWith(String(period || ""));
}

export function summarize(ledger, period, budgetMonths = 1) {
  const currency = ledger.meta.currency || "DOP";
  const incomes = active(ledger.incomes).filter((item) => inPeriod(item.date, period));
  const expenses = active(ledger.expenses).filter((item) => inPeriod(item.date, period));
  const earned = round(incomes.reduce((sum, item) => sum + Number(item.amount || 0), 0));
  const spent = round(expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0));
  const byCategory = categoriesOf(ledger).map((cat) => {
    const amount = round(expenses.filter((item) => expenseCategoryId(item.category, ledger) === cat.id).reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const monthly = Number(ledger.budgets?.[cat.id] || 0);
    return { ...cat, amount, budget: monthly ? round(monthly * budgetMonths) : 0 };
  }).filter((cat) => cat.amount > 0 || cat.budget > 0);
  const people = [...ledger.meta.couple];
  for (const item of [...incomes, ...expenses]) {
    if (item.person && !people.includes(item.person)) people.push(item.person);
  }
  const byPerson = people.filter(Boolean).map((name) => ({
    name,
    earned: round(incomes.filter((item) => item.person === name).reduce((sum, item) => sum + Number(item.amount || 0), 0)),
    spent: round(expenses.filter((item) => item.person === name).reduce((sum, item) => sum + Number(item.amount || 0), 0))
  }));
  const moves = [
    ...incomes.map((item) => ({ ...item, kind: "income" })),
    ...expenses.map((item) => ({ ...item, kind: "expense" }))
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0));
  return { currency, earned, spent, left: round(earned - spent), byCategory, byPerson, moves };
}

export function summarizeYear(ledger, year) {
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    const summary = summarize(ledger, month);
    return {
      month,
      earned: summary.earned,
      spent: summary.spent,
      left: summary.left,
      count: summary.moves.length
    };
  });
  return { ...summarize(ledger, String(year), 12), months };
}

function round(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function ledgerSignature(ledger) {
  const data = normalize(ledger);
  const pack = (list) => list.map((item) => [item.id, item.updatedAt || 0, item.deleted ? 1 : 0, item.amount, item.category || item.source || ""]).sort().join(";");
  return [
    data.meta.updatedAt,
    data.meta.currency,
    (data.meta.couple || []).join("|"),
    JSON.stringify(data.budgets || {}),
    (data.categories || []).map((cat) => [cat.id, cat.name, cat.updatedAt || 0, cat.deleted ? 1 : 0]).sort().join(";"),
    pack(data.incomes),
    pack(data.expenses),
    pack(data.transfers),
    JSON.stringify(data.wallets || {})
  ].join("~");
}

export function selfCheck() {
  const issues = [];
  const sample = "SUPERMERCADO NACIONAL\n24/12/2026\nSUBTOTAL 100.00\nITBIS 18.00\nTOTAL A PAGAR RD$ 1,250.50";
  const parsed = parseReceipt(sample);
  if (parsed.amount !== 1250.5) issues.push(`amount ${parsed.amount}`);
  if (parsed.category !== "comida") issues.push(`category ${parsed.category}`);
  if (parsed.date !== "2026-12-24") issues.push(`date ${parsed.date}`);
  if (!/NACIONAL/i.test(parsed.merchant)) issues.push(`merchant ${parsed.merchant}`);
  const euro = parseReceipt("SHELL\nTOTAL 1.250,50");
  if (euro.amount !== 1250.5) issues.push(`euro ${euro.amount}`);
  if (euro.category !== "combustible") issues.push(`fuel ${euro.category}`);
  if (parseAmount("1.250,50") !== 1250.5) issues.push("parse comma");
  const yearly = emptyLedger(["Ana", "Luis"]);
  yearly.expenses.push({ id: "y1", amount: 10, date: "2026-01-04", category: "comida", person: "Ana", updatedAt: 1, createdAt: 1 });
  yearly.expenses.push({ id: "y2", amount: 15, date: "2026-12-04", category: "transporte", person: "Luis", updatedAt: 1, createdAt: 1 });
  yearly.incomes.push({ id: "y3", amount: 100, date: "2026-03-01", source: "Salario", person: "Ana", updatedAt: 1, createdAt: 1 });
  const yearSummary = summarizeYear(yearly, "2026");
  if (yearSummary.spent !== 25) issues.push(`year spent ${yearSummary.spent}`);
  if (yearSummary.earned !== 100) issues.push(`year earned ${yearSummary.earned}`);
  if (yearSummary.months[0].spent !== 10 || yearSummary.months[11].spent !== 15) issues.push("year months");
  if (summarize(yearly, "2026-12").spent !== 15) issues.push("month still filters");
  if (parseAmount("1,250.50") !== 1250.5) issues.push("parse dot");
  const morning = new Date(2026, 11, 24, 8, 0).getTime();
  const evening = new Date(2026, 11, 24, 20, 5).getTime();
  if (formatDayTime("2026-12-24", morning) !== "24 dic 8:00 am") issues.push("clock am");
  if (formatDayTime("2026-12-24", evening) !== "24 dic 8:05 pm") issues.push("clock pm");
  if (formatDayTime("2026-12-24", 0) !== "24 dic") issues.push("clock missing");
  const older = emptyLedger(["Ana", "Luis"]);
  older.expenses.push({ id: "1", amount: 5, updatedAt: 1, deleted: false, date: "2026-12-01", category: "comida", person: "Ana", createdAt: 1 });
  const newer = emptyLedger(["Ana", "Luis"]);
  newer.meta.updatedAt = 2;
  newer.expenses.push({ id: "1", amount: 9, updatedAt: 3, deleted: false, date: "2026-12-01", category: "comida", person: "Ana", createdAt: 1 });
  newer.expenses.push({ id: "2", amount: 4, updatedAt: 4, deleted: true, date: "2026-12-02", category: "transporte", person: "Luis", createdAt: 4 });
  const merged = mergeLedgers(older, newer);
  if (merged.expenses.find((item) => item.id === "1").amount !== 9) issues.push("merge amount");
  if (active(merged.expenses).some((item) => item.id === "2")) issues.push("tombstone");
  const recat = emptyLedger(["Ana", "Luis"]);
  recat.expenses.push({ id: "r1", amount: 200, date: "2026-12-10", category: "otros", person: "Ana", updatedAt: 1, createdAt: 1 });
  recat.expenses[0].category = "ofrendas";
  recat.expenses[0].updatedAt = 2;
  const recatSummary = summarize(recat, "2026-12");
  if (!recatSummary.byCategory.some((cat) => cat.id === "ofrendas" && cat.amount === 200)) issues.push("recategorize chart");
  if (recatSummary.byCategory.some((cat) => cat.id === "otros")) issues.push("old category still on chart");
  if (guessCategory("Ofrenda de la iglesia") !== "ofrendas") issues.push("guess ofrendas");
  if (guessCategory("Mesada de diciembre") !== "mesada") issues.push("guess mesada");
  if (guessCategory("Torta de cumpleaños") !== "cumpleanos") issues.push("guess cumpleanos");
  const seeded = ensureCategories(emptyLedger(["Ana", "Luis"]));
  if (!categoriesOf(seeded).some((cat) => cat.id === "cumpleanos")) issues.push("cumpleanos missing");
  const wallets = emptyLedger(["Ana", "Luis"]);
  wallets.wallets = { cash: 0, bank: 1000, updatedAt: 1 };
  wallets.transfers.push({ id: "t1", amount: 300, from: "bank", to: "cash", date: "2026-12-12", person: "Ana", updatedAt: 1, createdAt: 1 });
  const afterWithdraw = walletsOf(wallets);
  if (afterWithdraw.bank !== 700 || afterWithdraw.cash !== 300 || afterWithdraw.total !== 1000) issues.push("withdraw moved balance");
  wallets.expenses.push({ id: "e1", amount: 50, account: "cash", date: "2026-12-12", category: "comida", person: "Ana", updatedAt: 1, createdAt: 1 });
  const afterCashSpend = walletsOf(wallets);
  if (afterCashSpend.cash !== 250 || afterCashSpend.bank !== 700 || afterCashSpend.total !== 950) issues.push("cash spend");
  if (!INCOME_SOURCES.includes("Mesada") || !INCOME_SOURCES.includes("Remesa")) issues.push("income origins");
  if (INCOME_SOURCES[0] !== "Salario" || INCOME_SOURCES.at(-1) !== "Otro") issues.push("income origin order");
  return issues;
}
