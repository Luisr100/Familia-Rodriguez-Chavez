const STORE = "fr-metas-v1";
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const WHO_LABEL = { sonia: "Sonia", luis: "Luis", familia: "Familia" };

const DEFAULT_GOALS = [
  { id: "casa", title: "Casa en orden" },
  { id: "salud", title: "Salud de los dos" },
  { id: "ahorro", title: "Ahorro familiar" },
  { id: "juntos", title: "Tiempo juntos" },
  { id: "iglesia", title: "Iglesia" }
];

const FAMILY_SEED = {
  2026: [
    { id: "t1", name: "Revisar el presupuesto de enero", date: "2026-01-08", who: "sonia", status: "realizada", goal: "ahorro" },
    { id: "t2", name: "Mantenimiento del auto", date: "2026-02-14", who: "luis", status: "realizada", goal: "casa" },
    { id: "t3", name: "Cita de control de Sonia", date: "2026-03-11", who: "sonia", status: "realizada", goal: "salud" },
    { id: "t4", name: "Caminata familiar de domingo", date: "2026-04-19", who: "luis", status: "realizada", goal: "juntos" },
    { id: "t5", name: "Organizar el clóset de invierno", date: "2026-05-09", who: "sonia", status: "realizada", goal: "casa" },
    { id: "t6", name: "Revisar seguros de la casa", date: "2026-06-06", who: "luis", status: "realizada", goal: "ahorro" },
    { id: "t7", name: "Chequeo médico de Luis", date: "2026-07-16", who: "luis", status: "realizada", goal: "salud" },
    { id: "t8", name: "Noche de películas en casa", date: "2026-08-22", who: "sonia", status: "realizada", goal: "juntos" },
    { id: "t9", name: "Ajustar el ahorro del segundo semestre", date: "2026-09-05", who: "luis", status: "realizada", goal: "ahorro" },
    { id: "t10", name: "Limpiar y ordenar el cuarto de estudio", date: "2026-10-10", who: "sonia", status: "realizada", goal: "casa" },
    { id: "t11", name: "Planear el menú de Acción de Gracias", date: "2026-11-18", who: "sonia", status: "realizada", goal: "juntos" },
    { id: "t12", name: "Cerrar las cuentas de noviembre", date: "2026-12-02", who: "luis", status: "realizada", goal: "ahorro" },
    { id: "t13", name: "Revisar el presupuesto de diciembre", date: "2026-12-20", who: "sonia", status: "realizada", goal: "ahorro" },
    { id: "t14", name: "Cita de control de fin de año", date: "2026-12-28", who: "sonia", status: "pendiente", goal: "salud" },
    { id: "t15", name: "Revisar documentos y seguros", date: "2026-12-27", who: "luis", status: "pendiente", goal: "casa" },
    { id: "t16", name: "Organizar las fotos del año", date: "2026-12-30", who: "sonia", status: "pendiente", goal: "juntos" },
    { id: "t17", name: "Cerrar las cuentas de 2026", date: "2026-12-31", who: "luis", status: "pendiente", goal: "ahorro" },
    { id: "t18", name: "Cena de cierre de año en familia", date: "2026-12-31", who: "luis", status: "pendiente", goal: "juntos" }
  ],
  2027: [
    { id: "n1", name: "Sembrar el presupuesto de 2027", date: "2027-01-04", who: "sonia", status: "pendiente", goal: "ahorro" },
    { id: "n2", name: "Calendario de citas médicas del año", date: "2027-01-09", who: "luis", status: "pendiente", goal: "salud" },
    { id: "n3", name: "Lista de arreglos de la casa", date: "2027-01-16", who: "luis", status: "pendiente", goal: "casa" },
    { id: "n4", name: "Elegir las salidas en familia del primer trimestre", date: "2027-01-23", who: "sonia", status: "pendiente", goal: "juntos" }
  ]
};

function todayIso() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function churchTasks(year) {
  const tasks = [];
  const today = todayIso();
  for (let month = 0; month < 12; month += 1) {
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    for (let day = 1; day <= last; day += 1) {
      const date = new Date(Date.UTC(year, month, day));
      const dow = date.getUTCDay();
      if (dow !== 0 && dow !== 2) continue;
      const iso = date.toISOString().slice(0, 10);
      tasks.push({
        id: `iglesia-${iso}`,
        name: `Asistencia a la iglesia · ${dow === 0 ? "domingo" : "martes"}`,
        date: iso,
        who: "familia",
        status: iso < today ? "realizada" : "pendiente",
        goal: "iglesia"
      });
    }
  }
  return tasks;
}

function seedYear(year) {
  return [...(FAMILY_SEED[year] || []), ...churchTasks(year)];
}

function defaultStore() {
  const year = Number(todayIso().slice(0, 4));
  return {
    goals: DEFAULT_GOALS.map((goal) => ({ ...goal })),
    years: {
      [year]: seedYear(year),
      [year + 1]: seedYear(year + 1)
    }
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.goals) && parsed.years) return parsed;
    }
  } catch (err) {}
  return defaultStore();
}

const state = {
  year: Number(todayIso().slice(0, 4)),
  who: "todos",
  status: "todos",
  goal: "todos",
  month: null,
  day: null,
  formWho: "sonia",
  formStatus: "pendiente",
  draftName: "",
  draftDate: "",
  draftGoal: "casa",
  editingId: null,
  renamingId: null,
  addingBlock: false,
  draftBlock: "",
  data: load()
};

function save() {
  localStorage.setItem(STORE, JSON.stringify(state.data));
}

function goals() {
  return state.data.goals;
}

function tasks() {
  if (!state.data.years[state.year]) state.data.years[state.year] = seedYear(state.year);
  return state.data.years[state.year];
}

function pct(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function yearProgress() {
  const today = todayIso();
  const year = Number(today.slice(0, 4));
  if (state.year < year) return 100;
  if (state.year > year) return 0;
  const start = Date.UTC(state.year, 0, 1);
  const [y, m, d] = today.split("-").map(Number);
  const now = Date.UTC(y, m - 1, d);
  const end = Date.UTC(state.year, 11, 31);
  return Math.round(((now - start) / (end - start)) * 100);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].toLowerCase()} ${y}`;
}

function captureDraft() {
  const name = document.getElementById("taskName");
  const date = document.getElementById("taskDate");
  const goal = document.getElementById("taskGoal");
  const block = document.getElementById("blockName");
  const rename = document.getElementById("renameBlock");
  if (name) state.draftName = name.value;
  if (date) state.draftDate = date.value;
  if (goal) state.draftGoal = goal.value;
  if (block) state.draftBlock = block.value;
  if (rename && state.renamingId) {
    const goalItem = goals().find((item) => item.id === state.renamingId);
    if (goalItem) goalItem.title = rename.value.trim() || goalItem.title;
  }
}

function toast(text) {
  const wrap = document.getElementById("toastWrap");
  wrap.hidden = false;
  wrap.innerHTML = `<div class="toast">${escapeHtml(text)}</div>`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    wrap.hidden = true;
    wrap.innerHTML = "";
  }, 2200);
}

function faroSvg(donePct, calendarPct) {
  const r = 92;
  const c = 2 * Math.PI * r;
  const done = (donePct / 100) * c;
  const cal = (calendarPct / 100) * c;
  return `
    <svg viewBox="0 0 220 220" aria-hidden="true">
      <circle cx="110" cy="110" r="${r}" fill="none" stroke="#1b1e27" stroke-width="16"></circle>
      <circle cx="110" cy="110" r="${r}" fill="none" stroke="#6d7384" stroke-width="6"
        stroke-dasharray="${cal} ${c}" stroke-linecap="round" transform="rotate(-90 110 110)"></circle>
      <circle cx="110" cy="110" r="${r}" fill="none" stroke="#e4b15a" stroke-width="16"
        stroke-dasharray="${done} ${c}" stroke-linecap="round" transform="rotate(-90 110 110)"></circle>
    </svg>
  `;
}

function ritmoNote(donePct, calendarPct) {
  const todayYear = Number(todayIso().slice(0, 4));
  if (state.year > todayYear) return `El año ${state.year} todavía no empieza. Ya pueden sembrar las primeras tareas.`;
  const gap = donePct - calendarPct;
  if (gap >= 4) return `Van ${gap} puntos adelante del calendario. El faro va bien.`;
  if (gap <= -4) return `El calendario va ${Math.abs(gap)} puntos adelante. Conviene recuperar estas semanas.`;
  return "Las metas van al ritmo del año. Sigan así hasta el 31 de diciembre.";
}

function filteredTasks() {
  return tasks()
    .filter((task) => state.who === "todos" || task.who === state.who)
    .filter((task) => state.status === "todos" || task.status === state.status)
    .filter((task) => state.goal === "todos" || task.goal === state.goal)
    .filter((task) => state.month === null || Number(task.date.slice(5, 7)) === state.month)
    .filter((task) => !state.day || task.date === state.day)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

function weekDays() {
  const today = todayIso();
  const [y, m, d] = today.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + i);
    const iso = day.toISOString().slice(0, 10);
    return { iso, label: WEEKDAYS[day.getUTCDay()], num: day.getUTCDate() };
  });
}

function goalTitle(id) {
  return goals().find((goal) => goal.id === id)?.title || "Sin bloque";
}

function starsFor(goalTasks) {
  const shown = goalTasks.slice(0, 24);
  const extra = goalTasks.length - shown.length;
  return `
    ${shown.map((task) => `<span class="star${task.status === "realizada" ? " is-lit" : ""}" title="${escapeHtml(task.name)}"></span>`).join("")}
    ${extra > 0 ? `<span class="star-more">+${extra}</span>` : ""}
    ${goalTasks.length ? "" : `<span class="empty">Sin tareas todavía</span>`}
  `;
}

function render() {
  const all = tasks();
  const done = all.filter((task) => task.status === "realizada").length;
  const donePct = pct(done, all.length);
  const calendarPct = yearProgress();
  const sonia = all.filter((task) => task.who === "sonia");
  const luis = all.filter((task) => task.who === "luis");
  const soniaDone = sonia.filter((task) => task.status === "realizada").length;
  const luisDone = luis.filter((task) => task.status === "realizada").length;
  const visible = filteredTasks();
  const today = todayIso();
  const nowMonth = state.year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) : 1;
  const years = Object.keys(state.data.years).map(Number).sort();
  if (!years.includes(state.year)) years.push(state.year);
  const editing = all.find((task) => task.id === state.editingId);

  document.getElementById("app").innerHTML = `
    <div class="metas-app">
      <header class="top">
        <div class="brand" data-menu-slot>
          <div>
            <small>Familia Rodríguez Chávez</small>
            <strong>Planificación de metas anual</strong>
          </div>
        </div>
        <div class="year-pills">
          ${years.map((year) => `<button type="button" class="chip${state.year === year ? " is-on" : ""}" data-year="${year}">${year}</button>`).join("")}
        </div>
      </header>

      <section class="hero-card">
        <div class="faro">
          ${faroSvg(donePct, calendarPct)}
          <div class="faro-center">
            <strong>${donePct}%</strong>
            <span>metas realizadas</span>
          </div>
        </div>
        <div>
          <p class="kicker">Faro del año ${state.year}</p>
          <h1 class="page">Planificación de metas anual</h1>
          <p class="lede">Cada tarea lleva fecha, para quién es y si está pendiente o realizada. El anillo dorado son las metas hechas. El anillo gris es el avance del calendario.</p>
          <div class="ritmo">
            <div class="ritmo-row">
              <header><span>Calendario del año</span><b>${calendarPct}%</b></header>
              <div class="track"><i class="cal" style="width:${calendarPct}%"></i></div>
            </div>
            <div class="ritmo-row">
              <header><span>Metas realizadas</span><b>${done} de ${all.length}</b></header>
              <div class="track"><i class="done" style="width:${donePct}%"></i></div>
            </div>
            <p class="ritmo-note">${ritmoNote(donePct, calendarPct)}</p>
          </div>
        </div>
      </section>

      <div class="month-orbit" aria-label="Meses del año">
        ${MONTHS.map((name, index) => {
          const month = index + 1;
          const monthTasks = all.filter((task) => Number(task.date.slice(5, 7)) === month);
          const monthDone = monthTasks.filter((task) => task.status === "realizada").length;
          const fill = pct(monthDone, monthTasks.length);
          return `
            <button type="button" class="${state.month === month ? "is-on" : ""} ${month === nowMonth ? "is-now" : ""}" data-month="${month}" aria-label="${name}: ${fill}% de alcance, ${monthTasks.length} planificadas, ${monthDone} real">
              <small>${name}</small>
              <strong>${fill}%</strong>
              <em><span>Plan ${monthTasks.length}</span><span>Real ${monthDone}</span></em>
              <span class="month-fill"><i style="width:${fill}%"></i></span>
            </button>
          `;
        }).join("")}
      </div>

      <section class="paths">
        <article class="card path-card">
          <header>
            <h2 class="who-sonia">Camino de Sonia</h2>
            <span class="pct">${pct(soniaDone, sonia.length)}%</span>
          </header>
          <div class="track"><i class="done" style="width:${pct(soniaDone, sonia.length)}%"></i></div>
          <p>${soniaDone} realizadas · ${sonia.length - soniaDone} pendientes</p>
        </article>
        <article class="card path-card">
          <header>
            <h2 class="who-luis">Camino de Luis</h2>
            <span class="pct">${pct(luisDone, luis.length)}%</span>
          </header>
          <div class="track"><i class="done" style="width:${pct(luisDone, luis.length)}%"></i></div>
          <p>${luisDone} realizadas · ${luis.length - luisDone} pendientes</p>
        </article>
      </section>

      ${state.year === Number(today.slice(0, 4)) ? `
        <section class="card" style="margin-bottom:14px">
          <h2>Próximos 7 días</h2>
          <div class="week">
            ${weekDays().map((day) => {
              const count = all.filter((task) => task.date === day.iso && task.status === "pendiente").length;
              return `
                <button type="button" class="${day.iso === today ? "is-today" : ""} ${state.day === day.iso ? "is-today" : ""}" data-day="${day.iso}">
                  <small>${day.label}</small>
                  <strong>${day.num}</strong>
                  <em>${count ? count + " pend." : "libre"}</em>
                </button>
              `;
            }).join("")}
          </div>
        </section>
      ` : ""}

      <div class="blocks-head">
        <div>
          <h2>Bloques del año</h2>
          <p>Pueden cambiar el nombre o agregar otro, como Ejercicio o Iglesia.</p>
        </div>
        <button type="button" class="chip" data-add-block="1">Agregar bloque</button>
      </div>
      ${state.addingBlock ? `
        <form class="card block-form" id="blockForm">
          <input id="blockName" maxlength="40" placeholder="Ej. Ejercicio" value="${escapeHtml(state.draftBlock)}" required>
          <button class="primary" type="submit" style="width:auto;padding:0 18px">Guardar bloque</button>
          <button type="button" class="ghost-btn" data-cancel-block="1">Cancelar</button>
        </form>
      ` : ""}

      <section class="goals">
        ${goals().map((goal) => {
          const goalTasks = all.filter((task) => task.goal === goal.id);
          const lit = goalTasks.filter((task) => task.status === "realizada").length;
          const iglesia = goal.id === "iglesia" || goal.title.toLowerCase() === "iglesia";
          return `
            <article class="card goal${iglesia ? " iglesia-block" : ""}">
              <header>
                ${state.renamingId === goal.id
                  ? `<input id="renameBlock" maxlength="40" value="${escapeHtml(goal.title)}">`
                  : `<h3>${escapeHtml(goal.title)}</h3>`}
                <span>${lit}/${goalTasks.length}</span>
              </header>
              <div class="stars" aria-label="${escapeHtml(goal.title)}">${starsFor(goalTasks)}</div>
              <div class="goal-actions">
                ${state.renamingId === goal.id
                  ? `<button type="button" data-save-block="${goal.id}">Guardar nombre</button>
                     <button type="button" data-cancel-rename="1">Cancelar</button>`
                  : `<button type="button" data-rename-block="${goal.id}">Cambiar</button>
                     ${goals().length > 1 ? `<button type="button" class="danger" data-delete-block="${goal.id}">Quitar</button>` : ""}`}
              </div>
            </article>
          `;
        }).join("")}
      </section>

      <section class="layout">
        <form class="card" id="taskForm">
          <h2>${editing ? "Modificar tarea" : "Nueva tarea"}</h2>
          <label class="field">
            <span>Nombre de la tarea</span>
            <input id="taskName" name="name" required maxlength="80" placeholder="Ej. Revisar el ahorro de enero" value="${escapeHtml(state.draftName)}">
          </label>
          <label class="field">
            <span>Fecha</span>
            <input id="taskDate" name="date" type="date" required value="${state.draftDate || (state.year === Number(todayIso().slice(0, 4)) ? todayIso() : `${state.year}-01-15`)}">
          </label>
          <div class="field">
            <span>Para quién es</span>
            <div class="choices">
              <button type="button" class="choice${state.formWho === "sonia" ? " is-on" : ""}" data-form-who="sonia">Sonia</button>
              <button type="button" class="choice${state.formWho === "luis" ? " is-on" : ""}" data-form-who="luis">Luis</button>
              <button type="button" class="choice${state.formWho === "familia" ? " is-on" : ""}" data-form-who="familia">Familia</button>
            </div>
          </div>
          <div class="field">
            <span>Estatus</span>
            <div class="choices">
              <button type="button" class="choice${state.formStatus === "pendiente" ? " is-on" : ""}" data-form-status="pendiente">Pendiente</button>
              <button type="button" class="choice${state.formStatus === "realizada" ? " is-on" : ""}" data-form-status="realizada">Realizada</button>
            </div>
          </div>
          <label class="field">
            <span>Bloque</span>
            <select id="taskGoal">
              ${goals().map((goal) => `<option value="${goal.id}"${state.draftGoal === goal.id ? " selected" : ""}>${escapeHtml(goal.title)}</option>`).join("")}
            </select>
          </label>
          <button class="primary" type="submit">${editing ? "Guardar cambios" : "Guardar tarea"}</button>
          ${editing ? `<button type="button" class="ghost-btn" data-cancel-edit="1" style="width:100%;margin-top:8px">Cancelar</button>` : ""}
        </form>

        <section class="card">
          <h2>Tareas del año</h2>
          <div class="filters">
            <button type="button" class="chip${state.who === "todos" ? " is-on" : ""}" data-who="todos">Todos</button>
            <button type="button" class="chip${state.who === "sonia" ? " is-on" : ""}" data-who="sonia">Sonia</button>
            <button type="button" class="chip${state.who === "luis" ? " is-on" : ""}" data-who="luis">Luis</button>
            <button type="button" class="chip${state.who === "familia" ? " is-on" : ""}" data-who="familia">Familia</button>
            ${state.month || state.day ? `<button type="button" class="chip" data-clear="1">Ver todo el año</button>` : ""}
          </div>
          <div class="task-filters">
            <label class="field">
              <span>Estatus</span>
              <select id="filterStatus">
                <option value="todos"${state.status === "todos" ? " selected" : ""}>Todos</option>
                <option value="pendiente"${state.status === "pendiente" ? " selected" : ""}>Pendiente</option>
                <option value="realizada"${state.status === "realizada" ? " selected" : ""}>Realizada</option>
              </select>
            </label>
            <label class="field">
              <span>Bloque</span>
              <select id="filterGoal">
                <option value="todos"${state.goal === "todos" ? " selected" : ""}>Todos los bloques</option>
                ${goals().map((goal) => `<option value="${goal.id}"${state.goal === goal.id ? " selected" : ""}>${escapeHtml(goal.title)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div id="taskList">
            ${visible.length ? visible.map((task) => {
              const late = task.status === "pendiente" && task.date < today && state.year === Number(today.slice(0, 4));
              return `
                <article class="task${late ? " is-late" : ""}">
                  <div class="task-main">
                    <div>
                      <strong>${escapeHtml(task.name)}</strong>
                      <small>${formatDate(task.date)} · <span class="who ${task.who}">${WHO_LABEL[task.who] || task.who}</span> · ${escapeHtml(goalTitle(task.goal))}${late ? " · atrasada" : ""}</small>
                    </div>
                    <button type="button" class="status-btn ${task.status === "realizada" ? "is-done" : "is-pending"}" data-toggle="${task.id}">
                      ${task.status === "realizada" ? "Realizada" : "Pendiente"}
                    </button>
                  </div>
                  <div class="task-actions">
                    <button type="button" data-edit="${task.id}">Modificar</button>
                    <button type="button" class="danger" data-delete-task="${task.id}">Eliminar</button>
                  </div>
                </article>
              `;
            }).join("") : `<p class="empty">No hay tareas con este filtro.</p>`}
          </div>
        </section>
      </section>
    </div>
  `;
  placeMenuButton();
}

function placeMenuButton() {
  let button = document.getElementById("menuBtn");
  if (!button) {
    button = document.createElement("button");
    button.className = "menu-btn";
    button.id = "menuBtn";
    button.type = "button";
    button.setAttribute("aria-label", "Abrir menú");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "drawer");
    button.innerHTML = `<span aria-hidden="true"><i></i><i></i><i></i></span>`;
  }
  const slot = document.querySelector("[data-menu-slot]");
  if (slot && button.parentElement !== slot) slot.prepend(button);
  else if (!button.parentElement) document.body.prepend(button);
}

function startEdit(task) {
  state.editingId = task.id;
  state.draftName = task.name;
  state.draftDate = task.date;
  state.formWho = task.who;
  state.formStatus = task.status;
  state.draftGoal = task.goal;
  render();
  document.getElementById("taskForm")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.addEventListener("click", (event) => {
  captureDraft();
  const year = event.target.closest("[data-year]");
  if (year) {
    state.year = Number(year.dataset.year);
    state.month = null;
    state.day = null;
    state.editingId = null;
    state.draftDate = state.year === Number(todayIso().slice(0, 4)) ? todayIso() : `${state.year}-01-15`;
    render();
    return;
  }
  const month = event.target.closest("[data-month]");
  if (month) {
    const value = Number(month.dataset.month);
    state.month = state.month === value ? null : value;
    state.day = null;
    render();
    return;
  }
  const day = event.target.closest("[data-day]");
  if (day) {
    state.day = state.day === day.dataset.day ? null : day.dataset.day;
    state.month = null;
    render();
    return;
  }
  const who = event.target.closest("[data-who]");
  if (who) {
    state.who = who.dataset.who;
    render();
    return;
  }
  if (event.target.closest("[data-clear]")) {
    state.month = null;
    state.day = null;
    render();
    return;
  }
  const formWho = event.target.closest("[data-form-who]");
  if (formWho) {
    state.formWho = formWho.dataset.formWho;
    render();
    return;
  }
  const formStatus = event.target.closest("[data-form-status]");
  if (formStatus) {
    state.formStatus = formStatus.dataset.formStatus;
    render();
    return;
  }
  const toggle = event.target.closest("[data-toggle]");
  if (toggle) {
    const task = tasks().find((item) => item.id === toggle.dataset.toggle);
    if (!task) return;
    task.status = task.status === "realizada" ? "pendiente" : "realizada";
    save();
    render();
    toast(task.status === "realizada" ? "Tarea marcada como realizada." : "Tarea marcada como pendiente.");
    return;
  }
  const edit = event.target.closest("[data-edit]");
  if (edit) {
    const task = tasks().find((item) => item.id === edit.dataset.edit);
    if (task) startEdit(task);
    return;
  }
  if (event.target.closest("[data-cancel-edit]")) {
    state.editingId = null;
    state.draftName = "";
    render();
    return;
  }
  const removeTask = event.target.closest("[data-delete-task]");
  if (removeTask) {
    const id = removeTask.dataset.deleteTask;
    state.data.years[state.year] = tasks().filter((task) => task.id !== id);
    if (state.editingId === id) state.editingId = null;
    save();
    render();
    toast("Tarea eliminada.");
    return;
  }
  if (event.target.closest("[data-add-block]")) {
    state.addingBlock = true;
    state.draftBlock = "";
    render();
    document.getElementById("blockName")?.focus();
    return;
  }
  if (event.target.closest("[data-cancel-block]")) {
    state.addingBlock = false;
    state.draftBlock = "";
    render();
    return;
  }
  const rename = event.target.closest("[data-rename-block]");
  if (rename) {
    state.renamingId = rename.dataset.renameBlock;
    render();
    document.getElementById("renameBlock")?.focus();
    return;
  }
  if (event.target.closest("[data-cancel-rename]")) {
    state.renamingId = null;
    render();
    return;
  }
  const saveBlock = event.target.closest("[data-save-block]");
  if (saveBlock) {
    const input = document.getElementById("renameBlock");
    const title = (input?.value || "").trim();
    const goal = goals().find((item) => item.id === saveBlock.dataset.saveBlock);
    if (goal && title) goal.title = title;
    state.renamingId = null;
    save();
    render();
    toast("Bloque actualizado.");
    return;
  }
  const deleteBlock = event.target.closest("[data-delete-block]");
  if (deleteBlock) {
    const id = deleteBlock.dataset.deleteBlock;
    if (goals().length < 2) return;
    const fallback = goals().find((goal) => goal.id !== id);
    state.data.goals = goals().filter((goal) => goal.id !== id);
    Object.keys(state.data.years).forEach((year) => {
      state.data.years[year] = state.data.years[year].map((task) => (
        task.goal === id ? { ...task, goal: fallback.id } : task
      ));
    });
    if (state.goal === id) state.goal = "todos";
    if (state.draftGoal === id) state.draftGoal = fallback.id;
    save();
    render();
    toast("Bloque quitado. Las tareas pasaron a otro bloque.");
  }
});

document.addEventListener("change", (event) => {
  captureDraft();
  if (event.target.id === "filterStatus") {
    state.status = event.target.value;
    render();
    return;
  }
  if (event.target.id === "filterGoal") {
    state.goal = event.target.value;
    render();
  }
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "blockForm") {
    event.preventDefault();
    const title = document.getElementById("blockName").value.trim();
    if (!title) return;
    const id = "b" + Date.now();
    state.data.goals.push({ id, title });
    state.addingBlock = false;
    state.draftBlock = "";
    state.draftGoal = id;
    save();
    render();
    toast("Bloque agregado.");
    return;
  }
  if (event.target.id !== "taskForm") return;
  event.preventDefault();
  const name = document.getElementById("taskName").value.trim();
  const date = document.getElementById("taskDate").value;
  const goal = document.getElementById("taskGoal").value;
  if (!name || !date) return;
  if (state.editingId) {
    const task = tasks().find((item) => item.id === state.editingId);
    if (task) {
      task.name = name;
      task.date = date;
      task.who = state.formWho;
      task.status = state.formStatus;
      task.goal = goal;
    }
    state.editingId = null;
    save();
    state.draftName = "";
    state.draftDate = date;
    render();
    toast("Tarea modificada.");
    return;
  }
  tasks().push({
    id: "u" + Date.now(),
    name,
    date,
    who: state.formWho,
    status: state.formStatus,
    goal
  });
  save();
  state.draftName = "";
  state.draftDate = date;
  render();
  toast("Tarea guardada.");
});

if (!state.data.years[state.year]) state.data.years[state.year] = seedYear(state.year);
if (!state.data.goals.some((goal) => goal.id === "iglesia")) {
  const juntos = state.data.goals.findIndex((goal) => goal.id === "juntos");
  const iglesia = { id: "iglesia", title: "Iglesia" };
  if (juntos >= 0) state.data.goals.splice(juntos + 1, 0, iglesia);
  else state.data.goals.push(iglesia);
}
save();
render();

if (location.hostname.endsWith("github.io") && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
