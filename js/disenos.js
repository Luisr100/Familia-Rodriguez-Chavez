const DESIGNS = [
  { id: "01", name: "Oro nocturno", mood: "Oscuro, elegante, el actual", layout: "center", bg: "#07080c", text: "#f6f1e7", muted: "#b7b0a4", accent: "#e4b15a", card: "#14161d", line: "rgba(246,241,231,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "02", name: "Casa clara", mood: "Crema cálida y terracota", layout: "center", bg: "#f6efe4", text: "#2c2118", muted: "#7a6554", accent: "#c45c26", card: "#fffaf3", line: "rgba(44,33,24,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "03", name: "Caribe", mood: "Verde profundo y arena", layout: "left", bg: "#0d2b2a", text: "#f3efe4", muted: "#b7c7c2", accent: "#e7c27a", card: "#143836", line: "rgba(243,239,228,.14)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "04", name: "Mármol", mood: "Blanco, negro y línea fina", layout: "left", bg: "#f7f7f5", text: "#111111", muted: "#666666", accent: "#111111", card: "#ffffff", line: "rgba(17,17,17,.16)", display: "Georgia, serif", body: "Outfit, sans-serif" },
  { id: "05", name: "Jardín", mood: "Salvia y papel suave", layout: "center", bg: "#e7efe6", text: "#1e3328", muted: "#5d7466", accent: "#2f6b4f", card: "#f7fbf6", line: "rgba(30,51,40,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "06", name: "Atardecer", mood: "Coral y ciruela", layout: "poster", bg: "#2a1530", text: "#ffe8df", muted: "#e0b7c4", accent: "#ff7a59", card: "#3a1d40", line: "rgba(255,232,223,.14)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "07", name: "Banco privado", mood: "Azul marino y plata", layout: "bank", bg: "#0b1220", text: "#e8eef8", muted: "#9aabc4", accent: "#c5d0e0", card: "#121b2c", line: "rgba(232,238,248,.12)", display: "Georgia, serif", body: "Outfit, sans-serif" },
  { id: "08", name: "Mercado", mood: "Cartel fuerte, amarillo y negro", layout: "poster", bg: "#111111", text: "#fff7d6", muted: "#d8c98a", accent: "#ffd84a", card: "#1c1c1c", line: "rgba(255,216,74,.28)", display: "Outfit, sans-serif", body: "Outfit, sans-serif" },
  { id: "09", name: "Lino", mood: "Beige de tela y tinta", layout: "left", bg: "#efe6d6", text: "#2a241c", muted: "#74685a", accent: "#8a4b2f", card: "#f8f1e6", line: "rgba(42,36,28,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "10", name: "Cian nocturno", mood: "Noche con acento frío", layout: "bank", bg: "#071018", text: "#e7f7fb", muted: "#8fb0bc", accent: "#3ec6d8", card: "#0d1a24", line: "rgba(62,198,216,.22)", display: "Outfit, sans-serif", body: "Outfit, sans-serif" },
  { id: "11", name: "Revista", mood: "Tipografía grande y rojo", layout: "poster", bg: "#f4f0ea", text: "#1a1a1a", muted: "#6d675f", accent: "#c1121f", card: "#ffffff", line: "rgba(26,26,26,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "12", name: "Cerámica", mood: "Barro y oliva", layout: "center", bg: "#e6d3c4", text: "#3a2a22", muted: "#7a5e50", accent: "#6b7040", card: "#f3e6db", line: "rgba(58,42,34,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "13", name: "Invierno", mood: "Hielo y blanco", layout: "center", bg: "#eef3f7", text: "#1c2b38", muted: "#617484", accent: "#3d6f8f", card: "#ffffff", line: "rgba(28,43,56,.12)", display: "Georgia, serif", body: "Outfit, sans-serif" },
  { id: "14", name: "Café", mood: "Espresso y crema", layout: "left", bg: "#1c1410", text: "#f6eadc", muted: "#cbb6a4", accent: "#d7a15a", card: "#2a1e18", line: "rgba(246,234,220,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "15", name: "Ma", mood: "Mucho aire y un sello rojo", layout: "ma", bg: "#faf8f4", text: "#222222", muted: "#777777", accent: "#b42318", card: "#ffffff", line: "rgba(34,34,34,.1)", display: "Georgia, serif", body: "Outfit, sans-serif" },
  { id: "16", name: "Selva", mood: "Esmeralda de noche", layout: "center", bg: "#06140f", text: "#e9f6ee", muted: "#9cb8a8", accent: "#d4b46a", card: "#0d221a", line: "rgba(212,180,106,.22)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "17", name: "Acuarela", mood: "Rosa suave y azul", layout: "center", bg: "#f8eef2", text: "#2c3348", muted: "#6d7388", accent: "#5b7cba", card: "#fffafd", line: "rgba(44,51,72,.1)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "18", name: "Taller", mood: "Gris concreto y naranja", layout: "bank", bg: "#2b2d31", text: "#f2f2f0", muted: "#b7b8b4", accent: "#ff7a1a", card: "#35383e", line: "rgba(242,242,240,.12)", display: "Outfit, sans-serif", body: "Outfit, sans-serif" },
  { id: "19", name: "Brindis", mood: "Borgoña y champagne", layout: "center", bg: "#2a1016", text: "#f8efe4", muted: "#d7c0b4", accent: "#e6c48a", card: "#3a1820", line: "rgba(230,196,138,.22)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" },
  { id: "20", name: "Amanecer", mood: "Durazno y azul de mañana", layout: "left", bg: "#fde8d8", text: "#1d2a44", muted: "#6d5c62", accent: "#e07a4c", card: "#fff7f1", line: "rgba(29,42,68,.12)", display: "Fraunces, Georgia, serif", body: "Outfit, sans-serif" }
];

const gallery = document.getElementById("gallery");
const preview = document.getElementById("preview");
const chosen = localStorage.getItem("fr-design-choice") || "";

function money() {
  return "RD$ 17,670.00";
}

function mock(design, large) {
  return `
    <div class="mock ${design.layout} ${large ? "large" : ""}" style="--bg:${design.bg};--text:${design.text};--muted:${design.muted};--accent:${design.accent};--card:${design.card};--line:${design.line};--display:${design.display};--body:${design.body}">
      <div class="mock-home">
        <small>Portal personal</small>
        <strong>Familia Rodríguez Chávez</strong>
      </div>
      <div class="mock-dash">
        <header><b>Control de Gastos</b><i>En vivo</i></header>
        <p>Disponible</p>
        <em>${money()}</em>
        <div class="bars"><span style="width:72%"></span><span style="width:46%"></span><span style="width:28%"></span></div>
        <footer><span>Comida</span><span>Combustible</span><span>Compras</span></footer>
      </div>
    </div>
  `;
}

function render() {
  gallery.innerHTML = DESIGNS.map((design) => `
    <article class="card ${chosen === design.id ? "is-picked" : ""}">
      <button class="open" type="button" data-open="${design.id}">
        ${mock(design, false)}
        <div class="meta">
          <small>${design.id}</small>
          <strong>${design.name}</strong>
          <span>${design.mood}</span>
        </div>
      </button>
      <button class="pick" type="button" data-pick="${design.id}">${chosen === design.id ? "Este quedó marcado" : "Nos gusta este"}</button>
    </article>
  `).join("");
}

function openPreview(id) {
  const design = DESIGNS.find((item) => item.id === id);
  if (!design) return;
  preview.hidden = false;
  preview.innerHTML = `
    <div class="sheet">
      <button class="close" type="button" id="closePreview">Cerrar</button>
      <p>${design.id} · ${design.name}</p>
      <h2>${design.mood}</h2>
      ${mock(design, true)}
      <button class="pick" type="button" data-pick="${design.id}">Nos gusta este</button>
    </div>
  `;
}

gallery.addEventListener("click", (event) => {
  const open = event.target.closest("[data-open]");
  const pick = event.target.closest("[data-pick]");
  if (pick) {
    localStorage.setItem("fr-design-choice", pick.dataset.pick);
    render();
    const note = document.getElementById("choiceNote");
    note.textContent = `Quedó marcado el diseño ${pick.dataset.pick}. Díganme ese número.`;
  } else if (open) {
    openPreview(open.dataset.open);
  }
});

preview.addEventListener("click", (event) => {
  if (event.target.id === "closePreview" || event.target === preview) preview.hidden = true;
  const pick = event.target.closest("[data-pick]");
  if (pick) {
    localStorage.setItem("fr-design-choice", pick.dataset.pick);
    preview.hidden = true;
    render();
    document.getElementById("choiceNote").textContent = `Quedó marcado el diseño ${pick.dataset.pick}. Díganme ese número.`;
  }
});

render();
if (chosen) document.getElementById("choiceNote").textContent = `Tienen marcado el diseño ${chosen}.`;
