import { BASKET, EXTRAS, FRESH, STORES, SURVEY, SWAPS, applySnapshot, buildComparison, cheapest } from "./prices.js";

const app = document.getElementById("app");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function money(value) {
  return `RD$ ${Number(value).toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function storeName(id) {
  return STORES.find((store) => store.id === id)?.name || id;
}

function priceCell(product, storeId) {
  const price = product.prices[storeId];
  if (!Number.isFinite(price)) return `<td class="miss">—</td>`;
  const best = cheapest(product).price === price;
  const note = product.notes?.[storeId];
  return `<td class="${best ? "best" : ""}">${esc(money(price))}${note ? `<small>${esc(note)}</small>` : ""}</td>`;
}

function render() {
  const report = buildComparison();
  const max = Math.max(...report.ranking.map((row) => row.total));

  app.innerHTML = `
    <main class="app">
      <header class="top">
        <div class="brand" data-menu-slot>
          <div>
            <a href="index.html"><strong>Comparacion de supermercados</strong></a>
            <small>${esc(SURVEY.place)}</small>
          </div>
        </div>
        <a class="ghost" href="gastos.html">Control de Gastos</a>
      </header>
      <p class="note">Actualizado el ${esc(SURVEY.date)}. ${esc(SURVEY.note)}</p>
      <section class="kpis">
        <article class="card">
          <p class="label">Mejor en una tienda</p>
          <p class="money small in">${esc(report.best.store.name)}</p>
          <small class="muted">${esc(money(report.best.total))} la canasta</small>
        </article>
        <article class="card">
          <p class="label">Revisada hoy en su web</p>
          <p class="money small">${esc(report.liveBest.store.name)}</p>
          <small class="muted">${esc(money(report.liveBest.total))}</small>
        </article>
        <article class="card">
          <p class="label">Comprando por producto</p>
          <p class="money small in">${esc(money(report.mixed.total))}</p>
          <small class="muted">Cada cosa en la tienda más barata</small>
        </article>
        <article class="card">
          <p class="label">Más cara de la canasta</p>
          <p class="money small out">${esc(report.worst.store.name)}</p>
          <small class="muted">${esc(money(report.worst.total))}</small>
        </article>
      </section>
      <section class="card">
        <h2>Dónde sale mejor la canasta</h2>
        <p class="note">Suma de leche Parmalat, arroz La Garza, aceite Crisol, café Santo Domingo, habichuelas La Famosa, espagueti Princesa y salami Induveca.</p>
        ${report.ranking.map((row, index) => `
          <div class="bar-row">
            <header>
              <span>${index + 1}. ${esc(row.store.name)}</span>
              <span>${esc(money(row.total))}</span>
            </header>
            <div class="track"><i style="width:${Math.max(8, (row.total / max) * 100)}%;background:${index === 0 ? "#3dbe86" : "#e4b15a"}"></i></div>
            <small class="muted">${esc(row.store.source)}</small>
          </div>
        `).join("")}
      </section>
      <section class="card" style="margin-top:12px">
        <h2>Precio por producto</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                ${STORES.map((store) => `<th>${esc(store.name)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${[...BASKET, ...EXTRAS].map((product) => `
                <tr>
                  <th>${esc(product.name)}<small>${esc(product.unit)}</small></th>
                  ${STORES.map((store) => priceCell(product, store.id)).join("")}
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <p class="note">El precio en verde es el más bajo de esa fila. La leche de la tabla es Parmalat de 1 litro. Donde Bravo no publicó la mantequilla Sosúa de 1 libra, la celda queda vacía.</p>
      </section>
      <section class="layout" style="margin-top:12px">
        <article class="card">
          <h2>Compra combinada</h2>
          ${report.mixed.lines.map((line) => `
            <div class="bar-row">
              <header>
                <span>${esc(line.product.name)}</span>
                <span>${esc(money(line.price))}</span>
              </header>
              <small class="muted">${esc(line.stores.map((store) => store.name).join(" · "))}</small>
            </div>
          `).join("")}
        </article>
        <article class="card">
          <h2>Frescos y marcas de la casa</h2>
          ${FRESH.map((product) => `
            <div class="bar-row">
              <header>
                <span>${esc(product.name)}</span>
                <span>${esc(money(cheapest(product).price))}</span>
              </header>
              <small class="muted">${esc(product.unit)} · ${esc(cheapest(product).stores.map((store) => store.name).join(", "))}</small>
            </div>
          `).join("")}
          ${SWAPS.map((item) => `
            <div class="bar-row">
              <header>
                <span>${esc(item.name)}</span>
                <span>desde ${esc(money(Math.min(...Object.values(item.prices))))}</span>
              </header>
              <small class="muted">${esc(item.unit)}${item.insteadOf ? ` · en vez de ${esc(item.insteadOf)}` : ""}</small>
            </div>
          `).join("")}
        </article>
      </section>
      <section class="card advice" style="margin-top:12px">
        <h2>Lectura para la casa</h2>
        <ul>
          ${report.advice.map((line) => `<li>${esc(line)}</li>`).join("")}
        </ul>
      </section>
      <p class="note" style="margin-top:16px">Fuentes: ${STORES.map((store) => `${esc(store.name)}, ${esc(store.source)}`).join(". ")}.</p>
    </main>
  `;
}

async function load() {
  app.innerHTML = `<main class="app"><p class="empty" style="padding:24px">Buscando los precios de esta semana…</p></main>`;
  try {
    const response = await fetch("api/precios");
    if (response.ok) applySnapshot(await response.json());
  } catch {
    // Si el servidor no responde, se muestran los últimos precios guardados.
  }
  render();
}

load();
