(() => {
const catalog = window.BIBLIA_CATALOG;
const app = document.getElementById("app");

const state = {
  lang: "es",
  view: "home",
  bookId: "1Cor",
  version: "RVR1960",
  query: "4:10",
  chapter: 4,
  passage: null,
  compare: null,
  status: "",
  loading: false
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function books() {
  return catalog.books;
}

function bookById(id) {
  return books().find((book) => book.id === id) || books().find((book) => book.id === "1Cor");
}

function bookName(book) {
  if (state.lang === "en") return book.en;
  return book.es;
}

function languageById(id) {
  return catalog.languages.find((lang) => lang.id === id);
}

function versionsForLang() {
  if (state.lang === "en") return languageById("EN").versions;
  if (state.lang === "es") return languageById("ES").versions;
  return catalog.languages.flatMap((lang) => lang.versions.map((version) => ({
    ...version,
    language: lang.name
  })));
}

function versionMeta(id) {
  for (const lang of catalog.languages) {
    const found = lang.versions.find((version) => version.id === id);
    if (found) return { ...found, language: lang.name, languageId: lang.id };
  }
  return { id, name: id, language: "", languageId: "" };
}

function defaultVersion() {
  if (state.lang === "en") return "NIV";
  if (state.lang === "es") return "RVR1960";
  return state.version || "RVR1960";
}

function parseQuery(raw, book) {
  const text = String(raw || "").trim();
  const match = text.match(/^(?:(.+?)\s+)?(\d+)(?::(\d+)(?:-(\d+))?)?$/);
  if (!match) {
    return { book, chapter: 1, verse: null, search: `${book.en} 1` };
  }
  const chapter = Number(match[2]);
  const verse = match[3] ? Number(match[3]) : null;
  const end = match[4] ? Number(match[4]) : null;
  const search = verse
    ? `${book.en} ${chapter}:${verse}${end ? `-${end}` : ""}`
    : `${book.en} ${chapter}`;
  return { book, chapter, verse, search };
}

function currentSearch(fullChapter) {
  const book = bookById(state.bookId);
  const parsed = parseQuery(state.query, book);
  if (fullChapter || !parsed.verse) return `${book.en} ${parsed.chapter || state.chapter || 1}`;
  return parsed.search;
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("No se pudo leer el preview.");
  return response.json();
}

async function loadPassage(fullChapter) {
  state.loading = true;
  state.status = "Leyendo Bible Gateway…";
  state.compare = null;
  render();
  const search = currentSearch(fullChapter);
  try {
    if (state.lang === "all") {
      state.compare = await fetchJson(`/api/compare?search=${encodeURIComponent(search)}&scope=all`);
      state.passage = null;
    } else {
      state.passage = await fetchJson(`/api/passage?search=${encodeURIComponent(search)}&version=${encodeURIComponent(state.version)}`);
      state.compare = null;
    }
    state.view = "passage";
    state.status = "";
  } catch (error) {
    state.status = error.message || "No se pudo leer el pasaje.";
  } finally {
    state.loading = false;
    render();
  }
}

function langButtons() {
  return `
    <div class="lang-switch" role="group" aria-label="Idioma">
      <button type="button" data-lang="en" class="${state.lang === "en" ? "is-on" : ""}">English</button>
      <button type="button" data-lang="es" class="${state.lang === "es" ? "is-on" : ""}">Spanish</button>
      <button type="button" data-lang="all" class="${state.lang === "all" ? "is-on" : ""}">All languages</button>
    </div>
  `;
}

function searchBar() {
  const versionOptions = versionsForLang().map((version) => {
    const label = version.language ? `${version.language} · ${version.name}` : version.name;
    return `<option value="${esc(version.id)}" ${version.id === state.version ? "selected" : ""}>${esc(label)}</option>`;
  }).join("");
  const bookOptions = books().map((book) => `
    <option value="${esc(book.id)}" ${book.id === state.bookId ? "selected" : ""}>${esc(bookName(book))}</option>
  `).join("");
  return `
    <section class="card search-card" id="buscar">
      <h2>Buscar</h2>
      <form id="searchForm">
        <div class="search-grid">
          <label>
            <span>Libro</span>
            <select id="bookSelect">${bookOptions}</select>
          </label>
          <label>
            <span>Versión</span>
            <select id="versionSelect">${versionOptions}</select>
          </label>
          <label>
            <span>Versículo</span>
            <input id="verseInput" value="${esc(state.query)}" placeholder="4:10" autocomplete="off">
          </label>
          <label>
            <span>&nbsp;</span>
            <button class="primary" type="submit">Buscar</button>
          </label>
        </div>
        <div class="search-actions">
          <button class="ghost" type="button" id="fullChapterBtn">Read full chapter</button>
        </div>
      </form>
    </section>
  `;
}

function bookIndex() {
  const ot = books().filter((book) => book.testament === "OT");
  const nt = books().filter((book) => book.testament === "NT");
  const grid = (list) => `
    <div class="book-grid">
      ${list.map((book) => `
        <button type="button" data-book="${esc(book.id)}" class="${book.id === state.bookId ? "is-on" : ""}">${esc(bookName(book))}</button>
      `).join("")}
    </div>
  `;
  return `
    <section class="card index-card" id="indice">
      <h2>Libros</h2>
      <p class="section-label">Antiguo Testamento</p>
      ${grid(ot)}
      <p class="section-label">Nuevo Testamento</p>
      ${grid(nt)}
    </section>
  `;
}

function chapterPicker() {
  const book = bookById(state.bookId);
  return `
    <section class="card chapter-card">
      <p class="note"><button class="ghost" type="button" id="backHome">← Libros</button></p>
      <h2>${esc(bookName(book))}</h2>
      <p class="muted">Elige un capítulo.</p>
      <div class="chapter-grid">
        ${Array.from({ length: book.chapters }, (_, index) => `
          <button type="button" data-chapter="${index + 1}">${index + 1}</button>
        `).join("")}
      </div>
    </section>
  `;
}

function renderBlocks(passage) {
  return passage.blocks.map((block) => {
    if (block.type === "heading") return `<h3>${esc(block.text)}</h3>`;
    return `<p class="verse-block"><sup class="verse-num">${esc(block.num)}</sup>${esc(block.text)}</p>`;
  }).join("");
}

function passageView() {
  if (state.lang === "all" && state.compare) {
    const groups = [];
    for (const row of state.compare.results) {
      const last = groups[groups.length - 1];
      if (!last || last.language !== row.language) groups.push({ language: row.language, rows: [row] });
      else last.rows.push(row);
    }
    return `
      <section class="card passage-card" id="pasaje">
        <p class="note"><button class="ghost" type="button" id="backHome">← Consultar Biblia</button></p>
        <h2>${esc(state.compare.search)}</h2>
        <p class="passage-meta">All languages · ${esc(state.compare.languageCount)} idiomas · ${esc(state.compare.versionCount)} versiones</p>
        ${groups.map((group) => `
          <div class="compare-group">
            <p class="section-label">${esc(group.language)}</p>
            ${group.rows.map((row) => `
              <article class="compare-item ${row.rtl ? "rtl" : ""}">
                <strong>${esc(row.versionName || row.version)}</strong>
                ${row.ok
                  ? row.blocks.filter((block) => block.type === "verse").map((block) => `<p class="verse-block"><sup class="verse-num">${esc(block.num)}</sup>${esc(block.text)}</p>`).join("")
                  : `<p class="missing">${esc(row.error || "Bible Gateway no muestra el texto de esta versión para este pasaje.")}</p>`}
              </article>
            `).join("")}
          </div>
        `).join("")}
      </section>
    `;
  }

  const passage = state.passage;
  if (!passage) return "";
  return `
    <section class="card passage-card ${passage.rtl ? "rtl" : ""}" id="pasaje">
      <p class="note"><button class="ghost" type="button" id="backHome">← Consultar Biblia</button></p>
      <h2>${esc(passage.reference || state.query)}</h2>
      <p class="passage-meta">${esc(passage.translation || passage.versionName || passage.version)}</p>
      ${passage.ok
        ? renderBlocks(passage)
        : `<p class="missing">${esc(passage.error || "Bible Gateway no muestra el texto de esta versión para este pasaje.")}</p>`}
      ${passage.ok && passage.copyright ? `<p class="passage-copy">${esc(passage.copyright)}</p>` : ""}
      <div class="passage-actions search-actions">
        <button class="ghost" type="button" id="fullChapterBtn">Read full chapter</button>
      </div>
    </section>
  `;
}

function render() {
  const home = state.view === "home";
  app.innerHTML = `
    <main class="app biblia-app">
      <header class="top">
        <div class="brand" data-menu-slot>
          <div>
            <a href="index.html"><strong>Consultar Versiones Biblicas</strong></a>
            <small>Vista previa · no está en el sitio publicado</small>
          </div>
        </div>
      </header>
      ${home ? `
        <section class="biblia-cover" id="portada">
          <p class="kicker">Portal personal</p>
          <h1>Consultar Biblia</h1>
          <div class="rule" aria-hidden="true"></div>
          <p class="lede">El texto sale de Bible Gateway. Esta vista previa no inventa versículos.</p>
        </section>
      ` : ""}
      ${langButtons()}
      ${searchBar()}
      ${state.status ? `<p class="status">${esc(state.status)}</p>` : ""}
      ${state.view === "home" ? bookIndex() : ""}
      ${state.view === "book" ? chapterPicker() : ""}
      ${state.view === "passage" ? passageView() : ""}
    </main>
  `;
}

function syncForm() {
  const bookSelect = document.getElementById("bookSelect");
  const versionSelect = document.getElementById("versionSelect");
  const verseInput = document.getElementById("verseInput");
  if (bookSelect) state.bookId = bookSelect.value;
  if (versionSelect) state.version = versionSelect.value;
  if (verseInput) state.query = verseInput.value;
}

function setLang(lang) {
  state.lang = lang;
  const allowed = versionsForLang().map((version) => version.id);
  if (!allowed.includes(state.version)) state.version = defaultVersion();
  if (state.view === "passage") loadPassage(!parseQuery(state.query, bookById(state.bookId)).verse);
  else render();
}

render();

document.addEventListener("click", (event) => {
  const lang = event.target.closest("[data-lang]");
  if (lang) {
    setLang(lang.getAttribute("data-lang"));
    return;
  }
  const bookBtn = event.target.closest("[data-book]");
  if (bookBtn) {
    state.bookId = bookBtn.getAttribute("data-book");
    state.query = "1";
    state.chapter = 1;
    state.view = "book";
    render();
    return;
  }
  const chapterBtn = event.target.closest("[data-chapter]");
  if (chapterBtn) {
    state.chapter = Number(chapterBtn.getAttribute("data-chapter"));
    state.query = String(state.chapter);
    loadPassage(true);
    return;
  }
  if (event.target.closest("#backHome")) {
    state.view = "home";
    state.passage = null;
    state.compare = null;
    render();
    return;
  }
  if (event.target.closest("#fullChapterBtn")) {
    syncForm();
    const parsed = parseQuery(state.query, bookById(state.bookId));
    state.chapter = parsed.chapter || 1;
    state.query = String(state.chapter);
    loadPassage(true);
  }
});

document.addEventListener("submit", (event) => {
  if (event.target.id !== "searchForm") return;
  event.preventDefault();
  syncForm();
  loadPassage(false);
});

document.addEventListener("change", (event) => {
  if (event.target.id === "bookSelect" || event.target.id === "versionSelect") syncForm();
});

const hash = location.hash.replace(/^#/, "");
if (hash === "buscar" || hash === "indice" || hash === "portada") {
  document.getElementById(hash)?.scrollIntoView({ block: "start" });
} else if (hash === "pasaje") {
  state.query = "4:10";
  state.bookId = "1Cor";
  state.version = "RVR1960";
  loadPassage(false);
} else if (hash === "capitulo") {
  state.query = "4";
  state.bookId = "1Cor";
  state.version = "RVR1960";
  loadPassage(true);
}
})();
