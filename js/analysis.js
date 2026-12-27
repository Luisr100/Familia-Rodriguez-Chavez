import {
  active,
  categoriesOf,
  categoryById,
  shiftMonth,
  summarize,
  summarizeYear
} from "./money.js";

const ESSENTIAL = new Set(["combustible", "comida", "transporte", "salud", "servicios", "hogar", "educacion"]);

function round(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function pct(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

function daysInMonth(ym) {
  const [year, month] = ym.split("-").map(Number);
  return new Date(year, month, 0).getDate();
}

export function buildAnalysis(ledger, { scope, month }) {
  const year = month.slice(0, 4);
  const yearView = scope === "year";
  const summary = yearView ? summarizeYear(ledger, year) : summarize(ledger, month);
  const previous = yearView
    ? summarize(ledger, String(Number(year) - 1))
    : summarize(ledger, shiftMonth(month, -1));
  const spent = summary.spent;
  const earned = summary.earned;
  const saved = summary.left;
  const savingsRate = earned ? pct(saved, earned) : 0;
  const spendRate = earned ? pct(spent, earned) : 0;

  const categories = categoriesOf(ledger).map((cat) => {
    const amount = summary.byCategory.find((item) => item.id === cat.id)?.amount || 0;
    const budget = summary.byCategory.find((item) => item.id === cat.id)?.budget || Number(ledger.budgets?.[cat.id] || 0) * (yearView ? 12 : 1);
    return {
      ...cat,
      amount,
      share: pct(amount, spent),
      budget,
      budgetUsed: budget ? pct(amount, budget) : 0,
      essential: ESSENTIAL.has(cat.id)
    };
  }).filter((cat) => cat.amount > 0 || cat.budget > 0)
    .sort((a, b) => b.amount - a.amount);

  const essential = round(categories.filter((cat) => cat.essential).reduce((sum, cat) => sum + cat.amount, 0));
  const discretionary = round(spent - essential);
  const top = categories[0] || null;

  const months = (yearView ? summary.months : summarizeYear(ledger, year).months).map((item) => ({
    ...item,
    label: item.month.slice(5)
  }));
  const activeMonths = months.filter((item) => item.count > 0);
  const avgMonthSpend = activeMonths.length
    ? round(activeMonths.reduce((sum, item) => sum + item.spent, 0) / activeMonths.length)
    : 0;

  const expenses = active(ledger.expenses)
    .filter((item) => String(item.date || "").startsWith(yearView ? year : month))
    .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0));
  const largest = expenses.slice(0, 5).map((item) => ({
    ...item,
    categoryName: categoryById(item.category, ledger).name
  }));

  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  let projection = null;
  if (!yearView && month === currentMonth && spent > 0) {
    const elapsed = Math.max(1, today.getDate());
    const totalDays = daysInMonth(month);
    const daily = spent / elapsed;
    projection = {
      daily: round(daily),
      close: round(daily * totalDays),
      elapsed,
      totalDays
    };
  }

  const spendChange = previous.spent
    ? pct(spent - previous.spent, previous.spent)
    : (spent ? 100 : 0);

  const overBudget = categories.filter((cat) => cat.budget > 0 && cat.amount > cat.budget);
  const advice = [];

  if (!earned && !spent) {
    advice.push("Todavía no hay movimientos en este periodo. Anoten el ingreso y los gastos para poder leer la salud de la casa.");
  } else {
    if (!earned) advice.push("Hay gastos y todavía no hay ingreso anotado. Sin el ingreso no se puede medir cuánto queda para ahorrar.");
    else if (savingsRate < 0) advice.push(`La casa gastó más de lo que ingresó. El faltante es ${Math.abs(savingsRate)}% del ingreso: hay que recortar o anotar un ingreso que falte.`);
    else if (savingsRate < 10) advice.push(`La tasa de ahorro es ${savingsRate}%. Para una casa, lo sano es acercarse a 20% cuando el ingreso es estable.`);
    else if (savingsRate < 20) advice.push(`La tasa de ahorro es ${savingsRate}%. Van bien; el siguiente paso es proteger ese margen antes de subir compras o entretenimiento.`);
    else advice.push(`La tasa de ahorro es ${savingsRate}%. Ese colchón permite cubrir un mes flojo sin tocar lo esencial.`);

    if (top && top.share >= 40) {
      advice.push(`${top.name} se lleva el ${top.share}% del gasto. Cuando una sola categoría pasa de 40%, conviene ponerle un tope semanal.`);
    }
    if (discretionary > essential && spent > 0) {
      advice.push("Lo discrecional ya supera a lo esencial. Compras, entretenimiento y otros deberían esperar a que comida, casa y transporte estén cubiertos.");
    }
    if (previous.spent > 0 && Math.abs(spendChange) >= 15) {
      advice.push(spendChange > 0
        ? `El gasto subió ${spendChange}% frente al periodo anterior. Revisen si fue un pago puntual o un hábito nuevo.`
        : `El gasto bajó ${Math.abs(spendChange)}% frente al periodo anterior. Si el ingreso se mantuvo, ese ahorro conviene dejarlo quieto.`);
    }
    if (overBudget.length) {
      advice.push(`Pasaron el presupuesto en ${overBudget.map((cat) => cat.name).join(", ")}. El control empieza por esas categorías, no por recortar todo a la vez.`);
    }
    if (projection && earned && projection.close > earned) {
      advice.push(`Al ritmo actual, el mes cerraría cerca de un gasto mayor que el ingreso. Quedan ${projection.totalDays - projection.elapsed} días para bajar el promedio diario.`);
    }
  }

  return {
    scope: yearView ? "year" : "month",
    period: yearView ? year : month,
    currency: summary.currency,
    earned,
    spent,
    saved,
    savingsRate,
    spendRate,
    essential,
    discretionary,
    essentialShare: pct(essential, spent),
    discretionaryShare: pct(discretionary, spent),
    categories,
    top,
    months,
    avgMonthSpend,
    largest,
    byPerson: summary.byPerson,
    previous: { earned: previous.earned, spent: previous.spent, saved: previous.left },
    spendChange,
    projection,
    overBudget,
    advice,
    empty: !earned && !spent
  };
}

export function selfCheckAnalysis() {
  const issues = [];
  const ledger = {
    meta: { couple: ["Ana", "Luis"], currency: "DOP" },
    budgets: { comida: 1000 },
    incomes: [{ id: "i", amount: 10000, date: "2026-12-01", person: "Ana", deleted: false }],
    expenses: [
      { id: "e1", amount: 4000, date: "2026-12-02", category: "comida", person: "Ana", deleted: false },
      { id: "e2", amount: 1000, date: "2026-12-03", category: "compras", person: "Luis", deleted: false },
      { id: "e3", amount: 500, date: "2026-11-03", category: "comida", person: "Luis", deleted: false }
    ]
  };
  const month = buildAnalysis(ledger, { scope: "month", month: "2026-12" });
  if (month.savingsRate !== 50) issues.push(`savings ${month.savingsRate}`);
  if (month.top?.id !== "comida") issues.push("top category");
  if (month.essential !== 4000) issues.push(`essential ${month.essential}`);
  if (!month.overBudget.some((cat) => cat.id === "comida")) issues.push("budget");
  const year = buildAnalysis(ledger, { scope: "year", month: "2026-12" });
  if (year.spent !== 5500) issues.push(`year spent ${year.spent}`);
  return issues;
}
