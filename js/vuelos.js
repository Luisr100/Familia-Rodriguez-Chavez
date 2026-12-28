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
const SOURCE = "https://planedata.io/api/airports";

function todayIso(timeZone) {
  return localDate(Date.now() / 1000, timeZone || "America/Mexico_City");
}

const state = {
  view: "search",
  origin: "MEX",
  dest: "MAD",
  date: todayIso("America/Mexico_City"),
  adults: 1,
  cabin: "Turista",
  selected: "",
  sheet: null,
  query: "",
  calMonth: new Date().getMonth(),
  calYear: new Date().getFullYear(),
  booking: null,
  flights: [],
  loading: true,
  error: "",
  sourceNote: "",
  dateLocked: false,
  originTz: "America/Mexico_City"
};

const boardCache = new Map();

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

function iataOf(place) {
  if (!place) return "";
  return String(place.iata || place.code || "").toUpperCase();
}

function formatClock(unix, timeZone) {
  if (!unix) return "";
  try {
    return new Intl.DateTimeFormat("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: timeZone || "UTC"
    }).format(new Date(unix * 1000));
  } catch {
    const date = new Date(unix * 1000);
    return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  }
}

function localDate(unix, timeZone) {
  if (!unix) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date(unix * 1000));
  } catch {
    return new Date(unix * 1000).toISOString().slice(0, 10);
  }
}

function durationLabel(start, end) {
  if (!start || !end || end <= start) return "";
  const minutes = Math.round((end - start) / 60);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours} h ${pad(mins)} min`;
}

function statusLabel(status) {
  const map = {
    active: "En vuelo",
    lost: "En ruta",
    landed: "Aterrizado",
    scheduled: "Programado"
  };
  return map[status] || status || "En vivo";
}

function flightKey(flight) {
  return flight.id;
}

async function loadBoard(code) {
  const cached = boardCache.get(code);
  if (cached && Date.now() - cached.at < 30000) return cached.data;
  const response = await fetch(`${SOURCE}/${encodeURIComponent(code)}/board`);
  if (!response.ok) throw new Error(`No se pudo leer el tablero de ${code}`);
  const data = await response.json();
  boardCache.set(code, { at: Date.now(), data });
  return data;
}

function collectRouteFlights(originBoard, destBoard) {
  const originTz = originBoard?.airport?.tz || "UTC";
  const destTz = destBoard?.airport?.tz || "UTC";
  const rows = [
    ...(originBoard?.departures || []),
    ...(originBoard?.landed || []),
    ...(destBoard?.arrivals || []),
    ...(destBoard?.landed || [])
  ];
  const seen = new Set();
  const flights = [];
  for (const row of rows) {
    const from = iataOf(row.origin);
    const to = iataOf(row.destination);
    const number = String(row.flight || row.callsign || "").trim();
    if (!number || from !== state.origin || to !== state.dest) continue;
    if (!row.takeoff_at && !row.eta) continue;
    const departDate = localDate(row.takeoff_at || row.eta, originTz);
    if (state.date && departDate && departDate !== state.date) continue;
    const id = number;
    if (seen.has(id)) continue;
    seen.add(id);
    flights.push({
      id,
      airline: row.airline || "",
      aircraft: row.aircraft || "",
      status: row.status || "",
      takeoff: row.takeoff_at || null,
      eta: row.eta || null,
      depart: formatClock(row.takeoff_at, originTz),
      arrive: formatClock(row.eta, destTz),
      duration: durationLabel(row.takeoff_at, row.eta),
      originTz,
      destTz
    });
  }
  flights.sort((a, b) => (a.takeoff || a.eta || 0) - (b.takeoff || b.eta || 0));
  return flights;
}

async function refreshFlights() {
  state.loading = true;
  state.error = "";
  state.sourceNote = "";
  render();
  try {
    const [originBoard, destBoard] = await Promise.all([
      loadBoard(state.origin),
      loadBoard(state.dest)
    ]);
    state.originTz = originBoard?.airport?.tz || state.originTz;
    if (!state.dateLocked) {
      state.date = todayIso(state.originTz);
    }
    state.flights = collectRouteFlights(originBoard, destBoard);
    state.sourceNote = "Vuelos en vivo de planedata.io · The OpenSky Network";
    if (!state.flights.some((flight) => flight.id === state.selected)) {
      state.selected = state.flights[0]?.id || "";
    }
  } catch (error) {
    state.flights = [];
    state.selected = "";
    state.error = "No se pudieron cargar los vuelos reales. Inténtalo de nuevo.";
  } finally {
    state.loading = false;
    render();
  }
}

function selectedFlight() {
  return state.flights.find((flight) => flight.id === state.selected) || null;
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
  const today = todayIso(state.originTz);
  const cells = [];
  for (let i = 0; i < startPad; i += 1) cells.push("<span></span>");
  for (let day = 1; day <= days; day += 1) {
    const iso = `${state.calYear}-${pad(state.calMonth + 1)}-${pad(day)}`;
    cells.push(`<button type="button" data-date="${iso}" class="${iso === state.date ? "is-on" : ""}">${day}</button>`);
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
    <p class="source-note">Los vuelos en vivo corresponden al día de salida real. Hoy es ${formatChipDate(today)}.</p>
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
      <p>Hola, aquí puedes buscar y elegir un vuelo real.</p>
      <p><a class="portal-back" href="index.html">Volver al portal</a></p>
    `;
  }
  return "";
}

function flightCards() {
  if (state.loading) return `<p class="empty">Buscando vuelos reales…</p>`;
  if (state.error) return `<p class="empty">${state.error}</p>`;
  if (!state.flights.length) {
    return `<p class="empty">No hay vuelos en vivo de ${state.origin} a ${state.dest} para ${formatChipDate(state.date)}.</p>`;
  }
  return state.flights.map((flight) => `
    <button class="flight${flight.id === state.selected ? " is-on" : ""}" type="button" data-flight="${flight.id}">
      <div class="flight-top">
        <span class="flight-code">${flight.id}${flight.airline ? ` · ${flight.airline}` : ""}</span>
        <span class="seats">${statusLabel(flight.status)}</span>
      </div>
      <p class="times">${flight.depart || "—"} → ${flight.arrive || "—"}</p>
      <p class="duration">${[flight.duration, flight.aircraft].filter(Boolean).join(" · ")}</p>
    </button>
  `).join("");
}

function renderSearch() {
  const from = airport(state.origin);
  const to = airport(state.dest);
  return `
    <header class="topbar">
      <p class="brand">Plan de Vuelos</p>
      <div class="top-actions">
        <a class="portal-back" href="index.html">Portal</a>
        <button class="avatar" type="button" data-sheet="profile" aria-label="Cuenta">•</button>
      </div>
    </header>
    <h1 class="hello">Hola,</h1>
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
    <div class="flights">${flightCards()}</div>
    ${state.sourceNote ? `<p class="source-note">${state.sourceNote}</p>` : ""}
    <div class="spacer"></div>
    <button class="buy" type="button" data-buy ${state.selected && !state.loading ? "" : "disabled"}>Comprar</button>
  `;
}

function renderConfirm() {
  const flight = state.booking;
  const from = airport(state.origin);
  const to = airport(state.dest);
  return `
    <header class="topbar">
      <p class="brand">Plan de Vuelos</p>
      <div class="top-actions">
        <a class="portal-back" href="index.html">Portal</a>
        <button class="avatar" type="button" data-sheet="profile" aria-label="Cuenta">•</button>
      </div>
    </header>
    <section class="confirm">
      <h1>Reserva lista</h1>
      <p>No se cobró ningún pago.</p>
      <article class="confirm-card">
        <small>${flight.id}${flight.airline ? ` · ${flight.airline}` : ""}</small>
        <strong>${from.code} → ${to.code}</strong>
        <p>${from.city} a ${to.city}</p>
        <p>${formatChipDate(state.date)} · ${flight.depart || "—"} → ${flight.arrive || "—"}</p>
        <p>${passengerLabel()}</p>
        <p>${statusLabel(flight.status)}</p>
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
    refreshFlights();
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
    if (!flight) return;
    state.booking = { ...flight };
    state.view = "confirm";
    state.sheet = null;
    render();
    return;
  }
  if (event.target.closest("[data-again]")) {
    state.view = "search";
    state.booking = null;
    refreshFlights();
    return;
  }
  const airportBtn = event.target.closest("[data-airport]");
  if (airportBtn) {
    const code = airportBtn.getAttribute("data-airport");
    if (state.sheet === "origin") state.origin = code;
    if (state.sheet === "dest") state.dest = code;
    state.selected = "";
    state.sheet = null;
    refreshFlights();
    return;
  }
  const dateBtn = event.target.closest("[data-date]");
  if (dateBtn && !dateBtn.disabled) {
    state.date = dateBtn.getAttribute("data-date");
    state.dateLocked = true;
    state.selected = "";
    state.sheet = null;
    refreshFlights();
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
    render();
    return;
  }
  const cabinBtn = event.target.closest("[data-cabin]");
  if (cabinBtn) {
    state.cabin = cabinBtn.getAttribute("data-cabin");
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
refreshFlights();

if (location.hostname.endsWith("github.io") && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
