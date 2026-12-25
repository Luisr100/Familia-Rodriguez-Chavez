(() => {
  const GATEWAY = "https://www.biblegateway.com/passage/";
  const PROXIES = [
    (url) => `https://proxy.cors.dev/${url}`,
    (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`
  ];

  function versionMeta(version) {
    const catalog = window.BIBLIA_CATALOG;
    for (const lang of catalog.languages) {
      const found = lang.versions.find((item) => item.id === version);
      if (found) {
        return {
          id: found.id,
          name: found.name,
          language: lang.name,
          languageId: lang.id
        };
      }
    }
    return { id: version, name: version, language: "", languageId: "" };
  }

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function verseNumber(span) {
    const marker = span.querySelector("sup.versenum, .chapternum");
    return marker ? cleanText(marker.textContent) : "";
  }

  function verseText(span) {
    const clone = span.cloneNode(true);
    clone.querySelectorAll("sup.versenum, .chapternum, sup.footnote, sup.crossreference, .footnote, .crossreference").forEach((node) => node.remove());
    return cleanText(clone.textContent);
  }

  function parseGatewayHtml(html, search, version) {
    const meta = versionMeta(version);
    const doc = new DOMParser().parseFromString(html, "text/html");
    const title = cleanText(doc.querySelector("title")?.textContent || "");
    const display = [...doc.querySelectorAll(".dropdown-display-text")].map((node) => cleanText(node.textContent)).filter(Boolean);
    const copyright = cleanText(doc.querySelector(".copyright-table-content")?.textContent || "");
    const content = doc.querySelector(".passage-content");
    const rtl = Boolean(doc.querySelector(".result-text-style-rtl"));
    const source = `${GATEWAY}?search=${encodeURIComponent(search)}&version=${encodeURIComponent(version)}`;
    const unavailable = {
      ok: false,
      search,
      version,
      versionName: meta.name,
      language: meta.language,
      languageId: meta.languageId,
      reference: display[0] || search,
      translation: display[1] || meta.name,
      title,
      error: "Bible Gateway no muestra el texto de esta versión para este pasaje.",
      source
    };
    if (!content) return unavailable;

    content.querySelectorAll(".footnotes, .crossrefs, .resources-section, .footnote, .crossreference, sup.footnote, sup.crossreference").forEach((node) => node.remove());

    const blocks = [];
    const walker = doc.createTreeWalker(content, NodeFilter.SHOW_ELEMENT);
    let node = walker.currentNode;
    while (node) {
      if (node.matches?.("h3, h4")) {
        const text = cleanText(node.textContent);
        if (text && !["cross references", "footnotes", "referencias cruzadas", "notas"].includes(text.toLowerCase())) {
          blocks.push({ type: "heading", text });
        }
      } else if (node.matches?.("span.text") && !node.closest("h3, h4")) {
        const text = verseText(node);
        const num = verseNumber(node);
        if (text) {
          if (!num && blocks.length && blocks[blocks.length - 1].type === "verse") {
            blocks[blocks.length - 1].text = cleanText(`${blocks[blocks.length - 1].text} ${text}`);
          } else {
            blocks.push({ type: "verse", num, text });
          }
        }
      }
      node = walker.nextNode();
    }

    const verses = blocks.filter((block) => block.type === "verse");
    if (!verses.length) return unavailable;
    return {
      ok: true,
      search,
      version,
      versionName: meta.name,
      language: meta.language,
      languageId: meta.languageId,
      reference: display[0] || search,
      translation: display[1] || meta.name,
      title,
      rtl,
      blocks,
      copyright,
      source
    };
  }

  async function fetchGatewayHtml(search, version) {
    const target = `${GATEWAY}?search=${encodeURIComponent(search)}&version=${encodeURIComponent(version)}`;
    let lastError = null;
    for (const proxy of PROXIES) {
      try {
        const response = await fetch(proxy(target));
        if (!response.ok) throw new Error("Bible Gateway no respondió.");
        const html = await response.text();
        if (html.includes("passage-content") || html.includes("passage-text") || html.includes("<title>")) return html;
        throw new Error("Bible Gateway no devolvió el pasaje.");
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error("No se pudo leer Bible Gateway.");
  }

  async function readLocalJson(url) {
    const response = await fetch(url);
    if (!response.ok) return null;
    const type = response.headers.get("Content-Type") || "";
    if (!type.includes("application/json")) return null;
    return response.json();
  }

  async function getPassage(search, version) {
    try {
      const local = await readLocalJson(`/api/passage?search=${encodeURIComponent(search)}&version=${encodeURIComponent(version)}`);
      if (local && typeof local.ok === "boolean") return local;
    } catch (error) {
      // GitHub Pages has no local preview API.
    }
    const html = await fetchGatewayHtml(search, version);
    return parseGatewayHtml(html, search, version);
  }

  async function mapPool(items, limit, worker) {
    const results = new Array(items.length);
    let next = 0;
    async function run() {
      while (next < items.length) {
        const index = next;
        next += 1;
        results[index] = await worker(items[index], index);
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
    return results;
  }

  async function getCompare(search, onProgress) {
    try {
      const local = await readLocalJson(`/api/compare?search=${encodeURIComponent(search)}&scope=all`);
      if (local && local.ok) return local;
    } catch (error) {
      // GitHub Pages has no local preview API.
    }
    const rows = window.BIBLIA_CATALOG.languages.flatMap((lang) => lang.versions.map((version) => ({ lang, version })));
    let done = 0;
    const results = await mapPool(rows, 4, async ({ lang, version }) => {
      let payload;
      try {
        payload = await getPassage(search, version.id);
      } catch (error) {
        payload = {
          ok: false,
          search,
          version: version.id,
          error: "Bible Gateway no muestra el texto de esta versión para este pasaje."
        };
      }
      payload.language = lang.name;
      payload.languageId = lang.id;
      payload.versionName = version.name;
      done += 1;
      if (onProgress) onProgress(done, rows.length);
      return payload;
    });
    return {
      ok: true,
      search,
      scope: "all",
      languageCount: window.BIBLIA_CATALOG.languages.length,
      versionCount: rows.length,
      results
    };
  }

  window.BIBLIA_GATEWAY = { getPassage, getCompare, parseGatewayHtml };
})();
