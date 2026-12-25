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
  liveQuery: "",
  voice: "f1",
  speaking: false,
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

function languageGroupLabel(lang) {
  return String(lang.header || lang.name || "").replace(/\s*\([^)]+\)\s*$/, "");
}

function versionField() {
  if (state.lang !== "all") {
    const versionOptions = versionsForLang().map((version) => `
      <option value="${esc(version.id)}" ${version.id === state.version ? "selected" : ""}>${esc(version.name)}</option>
    `).join("");
    return `<select id="versionSelect">${versionOptions}</select>`;
  }
  const current = versionMeta(state.version);
  const hiddenOptions = versionsForLang().map((version) => `
    <option value="${esc(version.id)}" ${version.id === state.version ? "selected" : ""}>${esc(version.name)}</option>
  `).join("");
  const groups = catalog.languages.map((lang) => `
    <p class="version-group">${esc(languageGroupLabel(lang))}</p>
    ${lang.versions.map((version) => `
      <button type="button" class="version-option${version.id === state.version ? " is-on" : ""}" role="option" data-version="${esc(version.id)}" aria-selected="${version.id === state.version ? "true" : "false"}">${esc(version.name)}</button>
    `).join("")}
  `).join("");
  return `
    <div class="version-picker" id="versionPicker">
      <button type="button" class="version-picker-btn" id="versionPickerBtn" aria-haspopup="listbox" aria-expanded="false" aria-controls="versionMenu">${esc(current.name)}</button>
      <div class="version-menu" id="versionMenu" hidden role="listbox">${groups}</div>
      <select id="versionSelect" hidden>${hiddenOptions}</select>
    </div>
  `;
}

function closeVersionMenu() {
  const menu = document.getElementById("versionMenu");
  const button = document.getElementById("versionPickerBtn");
  if (menu) menu.hidden = true;
  if (button) button.setAttribute("aria-expanded", "false");
}

function toggleVersionMenu() {
  const menu = document.getElementById("versionMenu");
  const button = document.getElementById("versionPickerBtn");
  if (!menu || !button) return;
  const open = menu.hidden;
  menu.hidden = !open;
  button.setAttribute("aria-expanded", open ? "true" : "false");
  if (open) {
    const selected = menu.querySelector(".version-option.is-on");
    if (selected) selected.scrollIntoView({ block: "nearest" });
  }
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

function fold(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9: ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function bookKeys(book) {
  return [book.es, book.en, book.id].map(fold);
}

function parseLiveQuery(raw) {
  const text = String(raw || "").trim();
  const match = text.match(/^(.*?)(?:\s+(\d+)(?::(\d+))?)?$/);
  const name = (match?.[1] || text).trim();
  const chapter = match?.[2] ? Number(match[2]) : null;
  const verse = match?.[3] ? Number(match[3]) : null;
  return { name, chapter, verse, foldedName: fold(name), folded: fold(text) };
}

function matchingBooks(foldedName) {
  if (!foldedName) return [];
  return books().filter((book) => bookKeys(book).some((key) => key.includes(foldedName) || foldedName.includes(key)));
}

function liveResults(raw) {
  const parsed = parseLiveQuery(raw);
  if (!parsed.folded) return [];
  const results = [];
  const namedBooks = parsed.foldedName ? matchingBooks(parsed.foldedName) : [];
  const chapterOnly = /^\d+(?::\d+)?$/.test(parsed.folded);

  if (chapterOnly) {
    const book = bookById(state.bookId);
    const chapter = parsed.chapter || Number(parsed.folded.split(":")[0]);
    if (chapter >= 1 && chapter <= book.chapters) {
      results.push({
        kind: parsed.verse ? "verse" : "chapter",
        bookId: book.id,
        chapter,
        verse: parsed.verse,
        label: parsed.verse ? `${bookName(book)} ${chapter}:${parsed.verse}` : `${bookName(book)} ${chapter}`
      });
    }
    return results;
  }

  namedBooks.slice(0, 8).forEach((book) => {
    results.push({
      kind: "book",
      bookId: book.id,
      label: bookName(book)
    });
    if (parsed.chapter) {
      const prefix = String(parsed.chapter);
      for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
        if (!String(chapter).startsWith(prefix)) continue;
        results.push({
          kind: parsed.verse && chapter === parsed.chapter ? "verse" : "chapter",
          bookId: book.id,
          chapter,
          verse: parsed.verse && chapter === parsed.chapter ? parsed.verse : null,
          label: parsed.verse && chapter === parsed.chapter
            ? `${bookName(book)} ${chapter}:${parsed.verse}`
            : `${bookName(book)} ${chapter}`
        });
      }
    } else if (!parsed.chapter && namedBooks.length === 1) {
      const limit = Math.min(book.chapters, 8);
      for (let chapter = 1; chapter <= limit; chapter += 1) {
        results.push({
          kind: "chapter",
          bookId: book.id,
          chapter,
          label: `${bookName(book)} ${chapter}`
        });
      }
    }
  });
  return results.slice(0, 16);
}

function liveResultsMarkup(raw) {
  const results = liveResults(raw);
  if (!String(raw || "").trim()) return "";
  if (!results.length) return `<p class="live-empty">No hay un libro o capítulo con ese texto.</p>`;
  return results.map((result) => `
    <button type="button" class="live-result" data-live-kind="${esc(result.kind)}" data-live-book="${esc(result.bookId)}" data-live-chapter="${esc(result.chapter || "")}" data-live-verse="${esc(result.verse || "")}">
      <strong>${esc(result.label)}</strong>
      <small>${result.kind === "book" ? "Abrir libro" : result.kind === "verse" ? "Abrir versículo" : "Abrir capítulo"}</small>
    </button>
  `).join("");
}

function paintLiveResults() {
  const box = document.getElementById("liveResults");
  if (box) box.innerHTML = liveResultsMarkup(state.liveQuery);
}

function bestLiveResult(raw) {
  const parsed = parseLiveQuery(raw);
  const results = liveResults(raw);
  if (!results.length) return null;
  const exactIds = books()
    .filter((book) => bookKeys(book).includes(parsed.foldedName))
    .map((book) => book.id);
  const pool = exactIds.length ? results.filter((result) => exactIds.includes(result.bookId)) : results;
  if (parsed.verse) {
    const verse = pool.find((result) => result.kind === "verse" && result.chapter === parsed.chapter && result.verse === parsed.verse);
    if (verse) return verse;
  }
  if (parsed.chapter) {
    const chapter = pool.find((result) => result.kind === "chapter" && result.chapter === parsed.chapter);
    if (chapter) return chapter;
  }
  return pool.find((result) => result.kind === "book") || pool[0];
}

function liveField(source, key, attr) {
  if (source && Object.prototype.hasOwnProperty.call(source, key)) return source[key];
  return source?.getAttribute?.(attr);
}

function openLiveResult(button) {
  const kind = liveField(button, "kind", "data-live-kind");
  const bookId = liveField(button, "bookId", "data-live-book");
  const chapter = Number(liveField(button, "chapter", "data-live-chapter") || 0);
  const verse = Number(liveField(button, "verse", "data-live-verse") || 0);
  state.bookId = bookId;
  state.liveQuery = "";
  if (kind === "book") {
    state.query = "1";
    state.chapter = 1;
    state.view = "book";
    state.passage = null;
    state.compare = null;
    render();
    return;
  }
  state.chapter = chapter || 1;
  if (kind === "verse" && verse) {
    state.query = `${state.chapter}:${verse}`;
    loadPassage(false);
    return;
  }
  state.query = String(state.chapter);
  loadPassage(true);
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

async function loadPassage(fullChapter) {
  state.loading = true;
  state.status = "Leyendo Bible Gateway…";
  state.compare = null;
  render();
  const search = currentSearch(fullChapter);
  try {
    if (state.lang === "all") {
      state.compare = await window.BIBLIA_GATEWAY.getCompare(search, (done, total) => {
        state.status = `Leyendo Bible Gateway… ${done}/${total}`;
        const status = document.querySelector(".status");
        if (status) status.textContent = state.status;
      });
      state.passage = null;
    } else {
      state.passage = await window.BIBLIA_GATEWAY.getPassage(search, state.version);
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
      <button type="button" data-lang="es" class="${state.lang === "es" ? "is-on" : ""}">Español</button>
      <button type="button" data-lang="en" class="${state.lang === "en" ? "is-on" : ""}">Ingles</button>
      <button type="button" data-lang="all" class="${state.lang === "all" ? "is-on" : ""}">Todos los idiomas</button>
    </div>
  `;
}

function searchBar() {
  const bookOptions = books().map((book) => `
    <option value="${esc(book.id)}" ${book.id === state.bookId ? "selected" : ""}>${esc(bookName(book))}</option>
  `).join("");
  return `
    <section class="card search-card" id="buscar">
      <h2>Buscar</h2>
      <label class="live-search">
        <span>Libro o capítulo</span>
        <input id="liveSearch" value="${esc(state.liveQuery)}" placeholder="Génesis, Salmos 23, Mateo 1:2" autocomplete="off">
      </label>
      <div class="live-results" id="liveResults">${liveResultsMarkup(state.liveQuery)}</div>
      <form id="searchForm">
        <div class="search-grid">
          <label>
            <span>Libro</span>
            <select id="bookSelect">${bookOptions}</select>
          </label>
          <label>
            <span>Versión</span>
            ${versionField()}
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

const SPEAK_VOICES = [
  { id: "f1", label: "Elena · anunciadora", gender: "female" },
  { id: "f2", label: "Paloma · anunciadora", gender: "female" },
  { id: "f3", label: "Elvira · anunciadora", gender: "female" },
  { id: "m1", label: "Jorge · anunciador", gender: "male" },
  { id: "m2", label: "Alonso · anunciador", gender: "male" },
  { id: "m3", label: "Alvaro · anunciador", gender: "male" }
];

function verseSpeechText(blocks) {
  return (blocks || [])
    .filter((block) => block.type === "verse")
    .map((block) => block.text)
    .join(" ")
    .trim();
}

function speakControls(text, languageId) {
  if (!text) return "";
  return `
    <div class="speak-bar">
      <label>
        <span>Voz</span>
        <select class="voiceSelect" data-speak-lang="${esc(languageId || "")}">
          <optgroup label="Voces femeninas">
            ${SPEAK_VOICES.filter((voice) => voice.gender === "female").map((voice) => `
              <option value="${esc(voice.id)}" ${voice.id === state.voice ? "selected" : ""}>${esc(voice.label)}</option>
            `).join("")}
          </optgroup>
          <optgroup label="Voces masculinas">
            ${SPEAK_VOICES.filter((voice) => voice.gender === "male").map((voice) => `
              <option value="${esc(voice.id)}" ${voice.id === state.voice ? "selected" : ""}>${esc(voice.label)}</option>
            `).join("")}
          </optgroup>
        </select>
      </label>
      <button class="speak-btn" type="button" data-speak-text="${esc(text)}" data-speak-lang="${esc(languageId || "")}" aria-label="Leer versículo">
        <span aria-hidden="true">🔊</span> <span class="speak-label">Leer versículo</span>
      </button>
      <button class="speak-pause" type="button" disabled aria-label="Pausar lectura">Pausar lectura</button>
      <button class="speak-cancel" type="button" disabled aria-label="Cancelar lectura">Cancelar lectura</button>
      <audio class="speak-audio" hidden></audio>
    </div>
  `;
}

const NEURAL_VOICES = {
  f1: { es: "es-MX-DaliaNeural", en: "en-US-AriaNeural", name: "Dalia" },
  f2: { es: "es-US-PalomaNeural", en: "en-US-JennyNeural", name: "Paloma" },
  f3: { es: "es-ES-ElviraNeural", en: "en-US-EmmaNeural", name: "Elvira" },
  m1: { es: "es-MX-JorgeNeural", en: "en-US-GuyNeural", name: "Jorge" },
  m2: { es: "es-US-AlonsoNeural", en: "en-US-AndrewNeural", name: "Alonso" },
  m3: { es: "es-ES-AlvaroNeural", en: "en-US-ChristopherNeural", name: "Alvaro" }
};

let freeApiVoices = null;

function speakLang(languageId) {
  const value = String(languageId || "").toUpperCase();
  if (value === "EN" || value === "ENG") return "en";
  if (value === "ES" || value === "SPA") return "es";
  return "es";
}

function splitSpeech(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= 600) return [clean];
  const parts = [];
  let rest = clean;
  while (rest.length > 600) {
    let cut = rest.lastIndexOf(" ", 600);
    if (cut < 200) cut = 600;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

async function loadFreeApiVoices() {
  if (freeApiVoices) return freeApiVoices;
  const response = await fetch("https://freeapi.pro/api/voices");
  if (!response.ok) throw new Error("No se pudo leer el versículo.");
  const payload = await response.json();
  freeApiVoices = payload.voices || [];
  return freeApiVoices;
}

async function speakWithFreeApi(text, voiceId, languageId) {
  const chosen = NEURAL_VOICES[voiceId] || NEURAL_VOICES.f1;
  const lang = speakLang(languageId);
  const edgeVoice = chosen[lang] || chosen.es;
  const voices = await loadFreeApiVoices();
  const match = voices.find((voice) => voice.edgeVoice === edgeVoice && voice.name === chosen.name)
    || voices.find((voice) => voice.edgeVoice === edgeVoice)
    || voices.find((voice) => voice.edgeVoice === chosen.es);
  if (!match) throw new Error("No se pudo leer el versículo.");
  const blobs = [];
  for (const chunk of splitSpeech(text)) {
    const response = await fetch("https://freeapi.pro/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice: match.id, text: chunk })
    });
    if (!response.ok) throw new Error("No se pudo leer el versículo.");
    blobs.push(await response.blob());
  }
  return new Blob(blobs, { type: "audio/mpeg" });
}

async function speakBlob(text, voiceId, languageId) {
  try {
    const response = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice: voiceId, language: languageId })
    });
    const type = response.headers.get("Content-Type") || "";
    if (response.ok && type.includes("audio")) return response.blob();
  } catch (error) {
    // GitHub Pages has no local preview API.
  }
  return speakWithFreeApi(text, voiceId, languageId);
}

let speakSession = 0;

function setPauseButton(bar, paused) {
  const pauseBtn = bar?.querySelector(".speak-pause");
  if (!pauseBtn) return;
  pauseBtn.disabled = false;
  pauseBtn.textContent = paused ? "Reanudar lectura" : "Pausar lectura";
  pauseBtn.setAttribute("aria-label", paused ? "Reanudar lectura" : "Pausar lectura");
}

function resetSpeakBar(bar) {
  if (!bar) return;
  const button = bar.querySelector(".speak-btn");
  const pauseBtn = bar.querySelector(".speak-pause");
  const cancelBtn = bar.querySelector(".speak-cancel");
  const audio = bar.querySelector(".speak-audio");
  const label = button?.querySelector(".speak-label");
  if (audio) {
    audio.onended = null;
    audio.pause();
    if (audio.src) URL.revokeObjectURL(audio.src);
    audio.removeAttribute("src");
    audio.load();
  }
  if (button) {
    button.disabled = false;
    button.classList.remove("is-speaking");
  }
  if (label) label.textContent = "Leer versículo";
  if (pauseBtn) {
    pauseBtn.disabled = true;
    pauseBtn.textContent = "Pausar lectura";
    pauseBtn.setAttribute("aria-label", "Pausar lectura");
  }
  if (cancelBtn) cancelBtn.disabled = true;
}

function stopAllSpeech() {
  speakSession += 1;
  document.querySelectorAll(".speak-bar").forEach(resetSpeakBar);
}

function pauseOrResumeSpeech(button) {
  const bar = button.closest(".speak-bar");
  const audio = bar?.querySelector(".speak-audio");
  const speakBtn = bar?.querySelector(".speak-btn");
  const label = speakBtn?.querySelector(".speak-label");
  if (!audio || !audio.src) return;
  if (audio.paused) {
    audio.play();
    setPauseButton(bar, false);
    if (label) label.textContent = "Leyendo…";
    speakBtn?.classList.add("is-speaking");
    return;
  }
  audio.pause();
  setPauseButton(bar, true);
  if (label) label.textContent = "En pausa";
  speakBtn?.classList.remove("is-speaking");
}

async function speakVerse(button) {
  const text = button.getAttribute("data-speak-text") || "";
  const language = button.getAttribute("data-speak-lang") || "";
  const bar = button.closest(".speak-bar");
  const select = bar?.querySelector(".voiceSelect");
  const audio = bar?.querySelector(".speak-audio");
  const pauseBtn = bar?.querySelector(".speak-pause");
  const cancelBtn = bar?.querySelector(".speak-cancel");
  if (select) state.voice = select.value;
  if (!text || !audio) return;
  stopAllSpeech();
  const session = speakSession;
  const label = button.querySelector(".speak-label");
  button.disabled = true;
  button.classList.add("is-speaking");
  if (label) label.textContent = "Leyendo…";
  if (cancelBtn) cancelBtn.disabled = false;
  state.status = "Preparando la voz…";
  const status = document.querySelector(".status");
  if (status) status.textContent = state.status;
  try {
    const blob = await speakBlob(text, state.voice, language);
    if (session !== speakSession) return;
    audio.src = URL.createObjectURL(blob);
    await audio.play();
    if (session !== speakSession) return;
    state.status = "";
    if (status) status.textContent = "";
    if (pauseBtn) setPauseButton(bar, false);
    audio.onended = () => {
      if (session !== speakSession) return;
      resetSpeakBar(bar);
    };
  } catch (error) {
    if (session !== speakSession) return;
    resetSpeakBar(bar);
    state.status = error.message || "No se pudo leer el versículo.";
    if (status) status.textContent = state.status;
  } finally {
    if (session === speakSession) button.disabled = false;
  }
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
                  ? `${row.blocks.filter((block) => block.type === "verse").map((block) => `<p class="verse-block"><sup class="verse-num">${esc(block.num)}</sup>${esc(block.text)}</p>`).join("")}${speakControls(verseSpeechText(row.blocks), row.languageId)}`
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
        ? `${renderBlocks(passage)}${speakControls(verseSpeechText(passage.blocks), passage.languageId)}`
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
          </div>
        </div>
      </header>
      ${home ? `
        <section class="biblia-cover" id="portada">
          <p class="kicker">Portal personal</p>
          <h1>Consultar Biblia</h1>
          <div class="rule" aria-hidden="true"></div>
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
  const pickerBtn = event.target.closest("#versionPickerBtn");
  if (pickerBtn) {
    toggleVersionMenu();
    return;
  }
  const versionBtn = event.target.closest("[data-version]");
  if (versionBtn) {
    state.version = versionBtn.getAttribute("data-version");
    const versionSelect = document.getElementById("versionSelect");
    if (versionSelect) versionSelect.value = state.version;
    render();
    return;
  }
  if (!event.target.closest("#versionPicker")) closeVersionMenu();
  const liveBtn = event.target.closest("[data-live-kind]");
  if (liveBtn) {
    openLiveResult(liveBtn);
    return;
  }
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
  const speakBtn = event.target.closest(".speak-btn");
  if (speakBtn) {
    speakVerse(speakBtn);
    return;
  }
  const pauseBtn = event.target.closest(".speak-pause");
  if (pauseBtn) {
    pauseOrResumeSpeech(pauseBtn);
    return;
  }
  const cancelBtn = event.target.closest(".speak-cancel");
  if (cancelBtn) {
    stopAllSpeech();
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
  if (event.target.classList.contains("voiceSelect")) state.voice = event.target.value;
});

document.addEventListener("input", (event) => {
  if (event.target.id !== "liveSearch") return;
  state.liveQuery = event.target.value;
  paintLiveResults();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeVersionMenu();
  if (event.key === "Enter" && event.target.id === "liveSearch") {
    event.preventDefault();
    state.liveQuery = event.target.value;
    const result = bestLiveResult(state.liveQuery);
    if (result) openLiveResult(result);
    else paintLiveResults();
  }
});

if (location.hostname.endsWith("github.io") && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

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
