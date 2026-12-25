#!/usr/bin/env python3
"""Local preview server for the family portal Bible section.

Serves the static portal and proxies Bible Gateway passage pages so the
preview can show sourced verse text. It never invents wording.
"""

from __future__ import annotations

import asyncio
import hashlib
import html as htmllib
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = Path("/tmp/biblia-preview-cache")
CACHE.mkdir(parents=True, exist_ok=True)
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36"
HOST = "127.0.0.1"
PORT = int(os.environ.get("PREVIEW_PORT", "8765"))
FETCH_LOCK = threading.Semaphore(6)
CATALOG = None
SPEAK_VOICES = {
    "f1": {"id": "f1", "name": "Elena", "gender": "female", "label": "Elena · anunciadora", "es": "es-MX-DaliaNeural", "en": "en-US-AriaNeural"},
    "f2": {"id": "f2", "name": "Paloma", "gender": "female", "label": "Paloma · anunciadora", "es": "es-US-PalomaNeural", "en": "en-US-JennyNeural"},
    "f3": {"id": "f3", "name": "Elvira", "gender": "female", "label": "Elvira · anunciadora", "es": "es-ES-ElviraNeural", "en": "en-US-EmmaNeural"},
    "m1": {"id": "m1", "name": "Jorge", "gender": "male", "label": "Jorge · anunciador", "es": "es-MX-JorgeNeural", "en": "en-US-GuyNeural"},
    "m2": {"id": "m2", "name": "Alonso", "gender": "male", "label": "Alonso · anunciador", "es": "es-US-AlonsoNeural", "en": "en-US-AndrewNeural"},
    "m3": {"id": "m3", "name": "Alvaro", "gender": "male", "label": "Alvaro · anunciador", "es": "es-ES-AlvaroNeural", "en": "en-US-ChristopherNeural"},
}
EDGE_VOICES = None


def load_catalog():
    global CATALOG
    if CATALOG is not None:
        return CATALOG
    raw = (ROOT / "js" / "biblia-catalog.js").read_text(encoding="utf-8")
    payload = raw.split("=", 1)[1].strip()
    if payload.endswith(";"):
        payload = payload[:-1]
    CATALOG = json.loads(payload)
    return CATALOG


def version_index():
    index = {}
    for lang in load_catalog()["languages"]:
        for version in lang["versions"]:
            index[version["id"]] = {
                "id": version["id"],
                "name": version["name"],
                "language": lang["name"],
                "languageId": lang["id"],
            }
    return index


class PassageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_content = False
        self.content_depth = 0
        self.skip_depth = 0
        self.in_heading = False
        self.in_verse = False
        self.verse_depth = 0
        self.in_num = False
        self.heading_buf = []
        self.verse_buf = []
        self.num_buf = []
        self.current_num = ""
        self.blocks = []
        self.copyright = []
        self.in_copyright = False
        self.copyright_depth = 0
        self.display_bits = []
        self.in_display_text = False
        self.display_depth = 0
        self.rtl = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "")
        if "result-text-style-rtl" in classes:
            self.rtl = True
        if tag == "div" and "passage-content" in classes:
            self.in_content = True
            self.content_depth = 1
            return
        if self.in_copyright:
            if tag == "div":
                self.copyright_depth += 1
            return
        if tag == "div" and "copyright-table-content" in classes:
            self.in_copyright = True
            self.copyright_depth = 1
            return
        if "dropdown-display-text" in classes:
            self.in_display_text = True
            self.display_depth = 1
            self.display_bits.append("")
            return
        if not self.in_content:
            return
        if tag == "div":
            self.content_depth += 1
            if "footnotes" in classes or "crossrefs" in classes or "resources-section" in classes:
                self.in_content = False
                return
        if self.skip_depth:
            self.skip_depth += 1
            return
        if tag in {"sup"} and ("footnote" in classes or "crossreference" in classes):
            self.skip_depth = 1
            return
        if tag in {"h3", "h4"}:
            self.in_heading = True
            self.heading_buf = []
            return
        if tag == "span" and classes.startswith("text ") and not self.in_heading:
            self.in_verse = True
            self.verse_depth = 1
            self.verse_buf = []
            self.current_num = ""
            return
        if self.in_verse and tag in {"span", "sup"}:
            self.verse_depth += 1
            if "versenum" in classes or "chapternum" in classes:
                self.in_num = True
                self.num_buf = []

    def handle_endtag(self, tag):
        if self.in_display_text:
            if tag == "span":
                self.display_depth -= 1
                if self.display_depth <= 0:
                    self.in_display_text = False
            return
        if self.in_copyright:
            if tag == "div":
                self.copyright_depth -= 1
                if self.copyright_depth <= 0:
                    self.in_copyright = False
            return
        if tag == "div" and self.in_content:
            self.content_depth -= 1
            if self.content_depth <= 0:
                self.in_content = False
        if not self.in_content and tag != "div":
            if self.skip_depth:
                self.skip_depth -= 1
            return
        if self.skip_depth:
            self.skip_depth -= 1
            return
        if not self.in_content:
            return
        if self.in_num and tag in {"span", "sup"}:
            self.in_num = False
            self.current_num = "".join(self.num_buf).strip()
            if self.in_verse:
                self.verse_depth -= 1
            return
        if self.in_verse and tag in {"span", "sup"}:
            self.verse_depth -= 1
            if self.verse_depth <= 0:
                text = re.sub(r"\s+", " ", "".join(self.verse_buf)).strip()
                if text:
                    if not self.current_num and self.blocks and self.blocks[-1]["type"] == "verse":
                        self.blocks[-1]["text"] = f"{self.blocks[-1]['text']} {text}".strip()
                    else:
                        self.blocks.append({"type": "verse", "num": self.current_num, "text": text})
                self.in_verse = False
            return
        if self.in_heading and tag in {"h3", "h4"}:
            text = re.sub(r"\s+", " ", "".join(self.heading_buf)).strip()
            if text and text.lower() not in {"cross references", "footnotes", "referencias cruzadas", "notas"}:
                self.blocks.append({"type": "heading", "text": text})
            self.in_heading = False
            return
        if tag == "div":
            return

    def handle_data(self, data):
        if self.in_display_text:
            self.display_bits[-1] += data
            return
        if self.in_copyright:
            self.copyright.append(data)
            return
        if not self.in_content or self.skip_depth:
            return
        if self.in_num:
            self.num_buf.append(data)
            return
        if self.in_heading:
            self.heading_buf.append(data)
            return
        if self.in_verse:
            self.verse_buf.append(data)


def cache_path(search: str, version: str) -> Path:
    key = hashlib.sha256(f"{search}|{version}".encode("utf-8")).hexdigest()
    return CACHE / f"{key}.json"


def fetch_gateway(search: str, version: str) -> str:
    query = urllib.parse.urlencode({"search": search, "version": version})
    url = f"https://www.biblegateway.com/passage/?{query}"
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en"})
    with FETCH_LOCK:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.read().decode("utf-8", "replace")


def parse_passage(html: str, search: str, version: str) -> dict:
    meta = version_index().get(version, {"id": version, "name": version, "language": "", "languageId": ""})
    title_match = re.search(r"<title>(.*?)</title>", html, re.S)
    title = htmllib.unescape(re.sub("<[^>]+>", "", title_match.group(1))).strip() if title_match else ""
    parser = PassageParser()
    parser.feed(html)
    copyright = re.sub(r"\s+", " ", "".join(parser.copyright)).strip()
    display = [bit.strip() for bit in parser.display_bits if bit.strip()]
    verses = [block for block in parser.blocks if block["type"] == "verse"]
    if not verses:
        return {
            "ok": False,
            "search": search,
            "version": version,
            "versionName": meta["name"],
            "language": meta["language"],
            "languageId": meta["languageId"],
            "reference": display[0] if display else search,
            "translation": display[1] if len(display) > 1 else meta["name"],
            "title": title,
            "error": "Bible Gateway no muestra el texto de esta versión para este pasaje.",
            "source": f"https://www.biblegateway.com/passage/?search={urllib.parse.quote(search)}&version={urllib.parse.quote(version)}",
        }
    return {
        "ok": True,
        "search": search,
        "version": version,
        "versionName": meta["name"],
        "language": meta["language"],
        "languageId": meta["languageId"],
        "reference": display[0] if display else search,
        "translation": display[1] if len(display) > 1 else meta["name"],
        "title": title,
        "rtl": parser.rtl,
        "blocks": parser.blocks,
        "copyright": copyright,
        "source": f"https://www.biblegateway.com/passage/?search={urllib.parse.quote(search)}&version={urllib.parse.quote(version)}",
    }


def get_passage(search: str, version: str) -> dict:
    path = cache_path(search, version)
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    try:
        html = fetch_gateway(search, version)
        payload = parse_passage(html, search, version)
    except urllib.error.HTTPError as exc:
        payload = {
            "ok": False,
            "search": search,
            "version": version,
            "error": f"Bible Gateway respondió {exc.code} y no se pudo leer el texto.",
        }
    except Exception as exc:
        payload = {
            "ok": False,
            "search": search,
            "version": version,
            "error": f"No se pudo leer Bible Gateway: {exc}",
        }
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return payload


def speak_lang(language_id: str) -> str:
    value = (language_id or "").upper()
    if value in {"EN", "ENG"}:
        return "en"
    if value in {"ES", "SPA"}:
        return "es"
    return value.lower()


def neural_voice(voice_id: str, language_id: str) -> str:
    chosen = SPEAK_VOICES.get(voice_id)
    if not chosen:
        raise ValueError("Esa voz no está disponible.")
    lang = speak_lang(language_id)
    if lang in {"es", "en"}:
        return chosen[lang]
    voices = edge_voice_catalog()
    gender = "Female" if chosen["gender"] == "female" else "Male"
    for voice in voices:
        locale = voice.get("Locale", "")
        if locale.lower().startswith(lang) and voice.get("Gender") == gender:
            return voice["ShortName"]
    return chosen["es"]


def edge_voice_catalog():
    global EDGE_VOICES
    if EDGE_VOICES is not None:
        return EDGE_VOICES
    import edge_tts
    EDGE_VOICES = asyncio.run(edge_tts.list_voices())
    return EDGE_VOICES


def synthesize_speech(text: str, voice_id: str, language_id: str) -> bytes:
    import edge_tts
    clean = re.sub(r"\s+", " ", str(text or "")).strip()
    if not clean:
        raise ValueError("No hay texto de versículo para leer.")
    if len(clean) > 4000:
        clean = clean[:4000]
    neural = neural_voice(voice_id, language_id)

    async def run():
        communicate = edge_tts.Communicate(clean, neural)
        chunks = []
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        return b"".join(chunks)

    audio = asyncio.run(run())
    if not audio:
        raise RuntimeError("No se pudo generar el audio.")
    return audio


def versions_for_scope(scope: str):
    catalog = load_catalog()
    if scope == "en":
        langs = [lang for lang in catalog["languages"] if lang["id"] == "EN"]
    elif scope == "es":
        langs = [lang for lang in catalog["languages"] if lang["id"] == "ES"]
    else:
        langs = catalog["languages"]
    rows = []
    for lang in langs:
        for version in lang["versions"]:
            rows.append((lang, version))
    return rows


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        print("[%s] %s" % (self.log_date_time_string(), format % args))

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/passage":
            params = urllib.parse.parse_qs(parsed.query)
            search = (params.get("search") or [""])[0].strip()
            version = (params.get("version") or [""])[0].strip()
            if not search or not version:
                self.send_json({"ok": False, "error": "Falta el pasaje o la versión."}, 400)
                return
            self.send_json(get_passage(search, version))
            return
        if parsed.path == "/api/compare":
            params = urllib.parse.parse_qs(parsed.query)
            search = (params.get("search") or [""])[0].strip()
            scope = (params.get("scope") or ["all"])[0].strip()
            if not search:
                self.send_json({"ok": False, "error": "Falta el pasaje."}, 400)
                return
            rows = versions_for_scope(scope)
            results = [None] * len(rows)

            def work(item):
                index, (lang, version) = item
                payload = get_passage(search, version["id"])
                payload["language"] = lang["name"]
                payload["languageId"] = lang["id"]
                payload["versionName"] = version["name"]
                return index, payload

            with ThreadPoolExecutor(max_workers=6) as pool:
                futures = [pool.submit(work, item) for item in enumerate(rows)]
                for future in as_completed(futures):
                    index, payload = future.result()
                    results[index] = payload
            self.send_json({
                "ok": True,
                "search": search,
                "scope": scope,
                "languageCount": len({lang["id"] for lang, _ in rows}),
                "versionCount": len(rows),
                "results": results,
            })
            return
        if parsed.path == "/api/voices":
            self.send_json({
                "ok": True,
                "voices": [
                    {"id": voice["id"], "name": voice["name"], "gender": voice["gender"], "label": voice["label"]}
                    for voice in SPEAK_VOICES.values()
                ],
            })
            return
        if parsed.path == "/api/catalog":
            catalog = load_catalog()
            self.send_json({
                "ok": True,
                "languageCount": len(catalog["languages"]),
                "versionCount": sum(len(lang["versions"]) for lang in catalog["languages"]),
                "englishVersions": len(next(lang["versions"] for lang in catalog["languages"] if lang["id"] == "EN")),
                "spanishVersions": len(next(lang["versions"] for lang in catalog["languages"] if lang["id"] == "ES")),
                "languages": [{"id": lang["id"], "name": lang["name"], "versions": lang["versions"]} for lang in catalog["languages"]],
            })
            return
        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/api/speak":
            self.send_json({"ok": False, "error": "Ruta no encontrada."}, 404)
            return
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
            audio = synthesize_speech(payload.get("text"), payload.get("voice"), payload.get("language"))
        except Exception as exc:
            self.send_json({"ok": False, "error": str(exc)}, 400)
            return
        self.send_response(200)
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(audio)))
        self.end_headers()
        self.wfile.write(audio)


def main():
    load_catalog()
    server = ThreadingHTTPServer((HOST, PORT), PreviewHandler)
    print(f"Preview running at http://{HOST}:{PORT}/biblia.html", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
