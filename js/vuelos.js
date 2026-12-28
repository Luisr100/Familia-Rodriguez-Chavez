const AIRPORTS = [
  { code: "MEX", city: "Ciudad de México" },
  { code: "MAD", city: "Madrid" },
  { code: "SDQ", city: "Santo Domingo" },
  { code: "CUN", city: "Cancún" },
  { code: "MIA", city: "Miami" },
  { code: "JFK", city: "Nueva York" },
  { code: "BOG", city: "Bogotá" },
  { code: "LIM", city: "Lima" },
  { code: "PTY", city: "Panamá" },
  { code: "BCN", city: "Barcelona" },
  { code: "CDG", city: "París" },
  { code: "LAX", city: "Los Ángeles" }
];

const MONTHS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const WEEK = ["L", "M", "X", "J", "V", "S", "D"];
const CLASSES = ["Turista", "Ejecutiva"];

const state = {
  view: "search",
  origin: "MEX",
  dest: "MAD",
  date: "2027-06-14",
  adults: 1,
  cabin: "Turista",
  selected: "NB 2027",
  sheet: null,
  query: "",
  calMonth: 5,
  calYear: 2027,
  booking: null
};

function airport(code) {
  return AIRPORTS.find((item) => item.code === code) || AIRPORTS[0];
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function parseDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
}

function formatChipDate(iso) {
  const { month, day } = parseDate(iso);
  return `${day} ${MONTHS[month - 1]}`;
}

function passengerLabel() {
  const people = state.adults === 1 ? "1 adulto" : `${state.adults} adultos`;
  return `${people} · ${state.cabin}`;
}

function hash(text) {
  let value = 0;
  for (const char of text) value = (value * 33 + char.charCodeAt(0)) >>> 0;
  return value;
}

function addMinutes(hhmm, minutes) {
  const [hours, mins] = hhmm.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  const wrapped = ((total % 1440) + 1440) % 1440;
  return `${pad(Math.floor(wrapped / 60))}:${pad(wrapped % 60)}`;
}

function durationLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours} h ${pad(mins)} min`;
}

function flightsForSearch() {
  if (state.origin === "MEX" && state.dest === "MAD" && state.date === "2027-06-14" && state.adults === 1 && state.cabin === "Turista") {
    return [
      { id: "NB 2027", depart: "08:40", arrive: "23:55", duration: 675, seats: 3 },
      { id: "NB 2041", depart: "13:10", arrive: "04:25", duration: 675, seats: 8 },
      { id: "NB 2077", depart: "22:30", arrive: "13:45", duration: 675, seats: 5 }
    ];
  }
  const seed = hash(`${state.origin}-${state.dest}-${state.date}-${state.cabin}`);
  const base = 420 + (seed % 280);
  const starts = ["07:15", "12:40", "19:05"];
  return starts.map((depart, index) => {
    const duration = base + index * 25;
    const seats = 2 + ((seed + index * 7) % 9);
    return {
      id: `NB ${2100 + ((seed + index * 13) % 80)}`,
      depart,
      arrive: addMinutes(depart, duration),
      duration,
      seats
    };
  });
}

function selectedFlight() {
  return flightsForSearch().find((flight) => flight.id === state.selected) || flightsForSearch()[0];
}

function renderAirports(kind) {
  const current = kind === "origin" ? state.origin : state.dest;
  const blocked = kind === "origin" ? state.dest : state.origin;
  const query = state.query.trim().toLowerCase();
  const list = AIRPORTS.filter((item) => {
    if (item.code === blocked) return false;
    if (!query) return true;
    return item.code.toLowerCase().includes(query) || item.city.toLowerCase().includes(query);
  });
  return `
    <input class="search-input" id="airportQuery" type="search" placeholder="Buscar ciudad o código" value="${state.query}">
    ${list.map((item) => `
      <button class="airport${item.code === current ? " is-on" : ""}" type="button" data-airport="${item.code}">
        <span><strong>${item.code}</strong><br><small>${item.city}</small></span>
        <small>${item.code === current ? "Elegido" : "Elegir"}</small>
      </button>
    `).join("") || `<p class="empty">No hay ciudades con esa búsqueda.</p>`}
  `;
}

function renderCalendar() {
  const first = new Date(Date.UTC(state.calYear, state.calMonth, 1));
  const startPad = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(state.calYear, state.calMonth + 1, 0)).getUTCDate();
  const today = "2026-12-27";
  const cells = [];
  for (let i = 0; i < startPad; i += 1) cells.push("<span></span>");
  for (let day = 1; day <= days; day += 1) {
    const iso = `${state.calYear}-${pad(state.calMonth + 1)}-${pad(day)}`;
    const disabled = iso < today ? "disabled" : "";
    cells.push(`<button type="button" data-date="${iso}" class="${iso === state.date ? "is-on" : ""}" ${disabled}>${day}</button>`);
  }
  return `
    <div class="cal-nav">
      <button type="button" data-cal="-1" aria-label="Mes anterior">‹</button>
      <strong>${MONTHS_LONG[state.calMonth]} ${state.calYear}</strong>
      <button type="button" data-cal="1" aria-label="Mes siguiente">›</button>
    </div>
    <div class="cal-grid">
      ${WEEK.map((day) => `<span>${day}</span>`).join("")}
      ${cells.join("")}
    </div>
  `;
}

function renderPassengers() {
  return `
    <div class="stepper">
      <span>Adultos</span>
      <button type="button" data-adults="-1" aria-label="Menos adultos">−</button>
      <strong>${state.adults}</strong>
      <button type="button" data-adults="1" aria-label="Más adultos">+</button>
    </div>
    ${CLASSES.map((cabin) => `
      <button class="choice${cabin === state.cabin ? " is-on" : ""}" type="button" data-cabin="${cabin}">
        <span>${cabin}</span>
        <small>${cabin === state.cabin ? "Elegida" : "Elegir"}</small>
      </button>
    `).join("")}
  `;
}

function sheetTitle() {
  if (state.sheet === "origin") return "Origen";
  if (state.sheet === "dest") return "Destino";
  if (state.sheet === "date") return "Fecha";
  if (state.sheet === "passengers") return "Pasajeros";
  if (state.sheet === "profile") return "Cuenta";
  return "";
}

function sheetBody() {
  if (state.sheet === "origin" || state.sheet === "dest") return renderAirports(state.sheet);
  if (state.sheet === "date") return renderCalendar();
  if (state.sheet === "passengers") return renderPassengers();
  if (state.sheet === "profile") {
    return `
      <p>Hola, Ana. Aquí puedes buscar y elegir un vuelo.</p>
      <p><a class="portal-back" href="index.html">Volver al portal</a></p>
    `;
  }
  return "";
}

function renderSearch() {
  const from = airport(state.origin);
  const to = airport(state.dest);
  const flights = flightsForSearch();
  if (!flights.some((flight) => flight.id === state.selected)) state.selected = flights[0].id;
  return `
    <header class="topbar">
      <p class="brand">nimbo</p>
      <div class="top-actions">
        <a class="portal-back" href="index.html">Portal</a>
        <button class="avatar" type="button" data-sheet="profile" aria-label="Cuenta de Ana">A</button>
      </div>
    </header>
    <h1 class="hello">Hola, Ana</h1>
    <button class="where" type="button" data-sheet="dest">¿A dónde vamos?</button>
    <section class="search-card" aria-label="Búsqueda de vuelo">
      <div class="route">
        <button class="place" type="button" data-sheet="origin">
          <small>DE</small>
          <strong>${from.code}</strong>
          <span>${from.city}</span>
        </button>
        <button class="swap" type="button" data-swap aria-label="Cambiar origen y destino">✈</button>
        <button class="place end" type="button" data-sheet="dest">
          <small>A</small>
          <strong>${to.code}</strong>
          <span>${to.city}</span>
        </button>
      </div>
      <div class="meta-row">
        <button class="chip" type="button" data-sheet="date">${formatChipDate(state.date)}</button>
        <span aria-hidden="true">·</span>
        <button class="chip" type="button" data-sheet="passengers">${passengerLabel()}</button>
      </div>
    </section>
    <h2 class="section-title">Vuelos disponibles</h2>
    <div class="flights">
      ${flights.map((flight) => `
        <button class="flight${flight.id === state.selected ? " is-on" : ""}" type="button" data-flight="${flight.id}">
          <div class="flight-top">
            <span class="flight-code">${flight.id}</span>
            ${flight.id === state.selected ? `<span class="seats">Quedan ${flight.seats} asientos</span>` : ""}
          </div>
          <p class="times">${flight.depart} → ${flight.arrive}</p>
          <p class="duration">${durationLabel(flight.duration)} · directo</p>
        </button>
      `).join("")}
    </div>
    <div class="spacer"></div>
    <button class="buy" type="button" data-buy ${state.selected ? "" : "disabled"}>Comprar</button>
  `;
}

function renderConfirm() {
  const flight = state.booking;
  const from = airport(state.origin);
  const to = airport(state.dest);
  return `
    <header class="topbar">
      <p class="brand">nimbo</p>
      <div class="top-actions">
        <a class="portal-back" href="index.html">Portal</a>
        <button class="avatar" type="button" data-sheet="profile" aria-label="Cuenta de Ana">A</button>
      </div>
    </header>
    <section class="confirm">
      <h1>Reserva lista</h1>
      <p>No se cobró ningún pago.</p>
      <article class="confirm-card">
        <small>${flight.id}</small>
        <strong>${from.code} → ${to.code}</strong>
        <p>${from.city} a ${to.city}</p>
        <p>${formatChipDate(state.date)} · ${flight.depart} → ${flight.arrive}</p>
        <p>${passengerLabel()}</p>
        <p>Código ${flight.code}</p>
      </article>
      <button class="buy" type="button" data-again>Buscar otro vuelo</button>
      <a class="ghost" href="index.html" style="display:grid;place-items:center;text-decoration:none">Volver al portal</a>
    </section>
  `;
}

function render() {
  const app = document.getElementById("app");
  app.innerHTML = `
    <main class="shell">
      ${state.view === "confirm" ? renderConfirm() : renderSearch()}
    </main>
    <div class="sheet" id="sheet" ${state.sheet ? "" : "hidden"}>
      <div class="sheet-card" role="dialog" aria-modal="true" aria-label="${sheetTitle()}">
        <div class="sheet-head">
          <h2>${sheetTitle()}</h2>
          <button type="button" data-close aria-label="Cerrar">×</button>
        </div>
        ${sheetBody()}
      </div>
    </div>
  `;
  const query = document.getElementById("airportQuery");
  if (query) {
    query.focus();
    query.setSelectionRange(query.value.length, query.value.length);
  }
}

function openSheet(name) {
  state.sheet = name;
  state.query = "";
  if (name === "date") {
    const { year, month } = parseDate(state.date);
    state.calYear = year;
    state.calMonth = month - 1;
  }
  render();
}

document.getElementById("app").addEventListener("click", (event) => {
  const sheetBtn = event.target.closest("[data-sheet]");
  if (sheetBtn) {
    openSheet(sheetBtn.getAttribute("data-sheet"));
    return;
  }
  if (event.target.closest("[data-close]") || event.target.id === "sheet") {
    state.sheet = null;
    render();
    return;
  }
  if (event.target.closest("[data-swap]")) {
    const next = state.origin;
    state.origin = state.dest;
    state.dest = next;
    state.selected = "";
    render();
    return;
  }
  const flightBtn = event.target.closest("[data-flight]");
  if (flightBtn) {
    state.selected = flightBtn.getAttribute("data-flight");
    render();
    return;
  }
  if (event.target.closest("[data-buy]")) {
    const flight = selectedFlight();
    state.booking = {
      ...flight,
      code: `NV${hash(flight.id + state.date).toString().slice(0, 6)}`
    };
    state.view = "confirm";
    state.sheet = null;
    render();
    return;
  }
  if (event.target.closest("[data-again]")) {
    state.view = "search";
    state.booking = null;
    render();
    return;
  }
  const airportBtn = event.target.closest("[data-airport]");
  if (airportBtn) {
    const code = airportBtn.getAttribute("data-airport");
    if (state.sheet === "origin") state.origin = code;
    if (state.sheet === "dest") state.dest = code;
    state.selected = "";
    state.sheet = null;
    render();
    return;
  }
  const dateBtn = event.target.closest("[data-date]");
  if (dateBtn && !dateBtn.disabled) {
    state.date = dateBtn.getAttribute("data-date");
    state.selected = "";
    state.sheet = null;
    render();
    return;
  }
  const calBtn = event.target.closest("[data-cal]");
  if (calBtn) {
    state.calMonth += Number(calBtn.getAttribute("data-cal"));
    if (state.calMonth < 0) {
      state.calMonth = 11;
      state.calYear -= 1;
    }
    if (state.calMonth > 11) {
      state.calMonth = 0;
      state.calYear += 1;
    }
    render();
    return;
  }
  const adultsBtn = event.target.closest("[data-adults]");
  if (adultsBtn) {
    state.adults = Math.min(6, Math.max(1, state.adults + Number(adultsBtn.getAttribute("data-adults"))));
    state.selected = "";
    render();
    return;
  }
  const cabinBtn = event.target.closest("[data-cabin]");
  if (cabinBtn) {
    state.cabin = cabinBtn.getAttribute("data-cabin");
    state.selected = "";
    state.sheet = null;
    render();
  }
});

document.getElementById("app").addEventListener("input", (event) => {
  if (event.target.id === "airportQuery") {
    state.query = event.target.value;
    render();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.sheet) {
    state.sheet = null;
    render();
  }
});

render();

if (location.hostname.endsWith("github.io") && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
