/* Wspólne części testów: serwer plików, Chrome sterowany przez DevTools (bez dodatkowych bibliotek), zbieranie wyników. */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const czekaj = ms => new Promise(r => setTimeout(r, ms));

const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  (process.env.LOCALAPPDATA || "") + "/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(p => p && existsSync(p));

/* tylko procesy i katalogi założone przez te testy; sprzątane zawsze, także po błędzie */
const procesy = new Set(), katalogi = new Set();
export function uruchom(cmd, args, opt = {}) { const p = spawn(cmd, args, { stdio: "ignore", ...opt }); procesy.add(p); p.on("exit", () => procesy.delete(p)); p.on("error", () => procesy.delete(p)); return p; }
export function zatrzymaj(p) {
  if (!procesy.delete(p) || !p.pid) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { stdio: "ignore" }); else p.kill("SIGKILL");
}
export function katalogTymczasowy(nazwa) { const d = mkdtempSync(join(tmpdir(), "matura-" + nazwa + "-")); katalogi.add(d); return d; }
export async function posprzataj() {
  [...procesy].forEach(zatrzymaj);
  for (const d of katalogi) for (let i = 0; i < 10; i++) { try { rmSync(d, { recursive: true, force: true }); break; } catch { await czekaj(200); } }   // Chrome zwalnia pliki z opóźnieniem
}

/* wyniki jednej grupy testów */
export function wyniki() {
  const l = [];
  return { l, ok(nazwa, warunek, szczegol = "") { l.push({ nazwa, ok: !!warunek, szczegol: warunek ? "" : String(typeof szczegol === "string" ? szczegol : JSON.stringify(szczegol)).slice(0, 400) }); } };
}

const TYPY = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" };
/* serwer strony na wolnym porcie; TEST_INDEX=<plik> podstawia inny index.html (sprawdzanie, czy testy wykrywają błąd) */
export function serwerStrony() {
  return new Promise(done => {
    const s = createServer((q, r) => {
      let p = decodeURIComponent(q.url.split(/[?#]/)[0]); if (p === "/") p = "/index.html";
      const f = p === "/index.html" && process.env.TEST_INDEX ? resolve(process.env.TEST_INDEX) : resolve(REPO, "." + p);
      if (!(f.startsWith(REPO + sep) || p === "/index.html") || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { "Content-Type": TYPY[extname(f).toLowerCase()] || "application/octet-stream" }); r.end(readFileSync(f));
    });
    s.listen(0, "127.0.0.1", () => done({ port: s.address().port, zamknij: () => { s.closeAllConnections(); s.close(); } }));
  });
}

export const EKRANY = { komputer: [1280, 844, false], telefon: [390, 844, true], maly: [320, 568, true] };
/* karta Chrome ze stroną. ev(kod) – wynik wyrażenia na stronie; klik(selektor) – prawdziwe dotknięcie albo kliknięcie */
export async function przegladarka(w, ekran, adres) {
  if (!CHROME) throw new Error("Nie znaleziono Chrome. Podaj ścieżkę w zmiennej CHROME.");
  const [sz, wys, dotyk] = EKRANY[ekran], prof = katalogTymczasowy("chrome");
  const proc = uruchom(CHROME, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + prof, "--no-first-run", "--no-default-browser-check", "about:blank"]);
  let port = 0; for (let i = 0; i < 100 && !port; i++) { await czekaj(100); try { port = +readFileSync(join(prof, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch {} }
  if (!port) throw new Error("Chrome się nie uruchomił.");
  let karta; for (let i = 0; i < 50 && !karta; i++) { try { karta = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === "page"); } catch {} if (!karta) await czekaj(100); }
  const ws = new WebSocket(karta.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const czeka = new Map(), okna = [];
  const cdp = (method, params = {}) => new Promise(r => { czeka.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { czeka.get(d.id)(d.result || d); czeka.delete(d.id); }
    else if (d.method === "Runtime.exceptionThrown") w.ok(`błąd JavaScript (${ekran})`, false, d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    else if (d.method === "Page.javascriptDialogOpening") { okna.push(d.params.message); cdp("Page.handleJavaScriptDialog", { accept: true }); }
  };
  const ev = async kod => {
    const r = await cdp("Runtime.evaluate", { expression: kod, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + "\n  w: " + kod.slice(0, 160));
    return r.result?.value;
  };
  const az = async (kod, ms = 10000) => { for (let t = 0; t < ms; t += 50) { if (await ev(kod)) return true; await czekaj(50); } return false; };
  const punkt = async (x, y) => {
    if (dotyk) { await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
    else for (const type of ["mousePressed", "mouseReleased"]) await cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    await czekaj(120);
  };
  const klik = async sel => {
    const s = JSON.stringify(sel); if (!await az(`!!document.querySelector(${s})`, 3000)) throw new Error("Brak elementu " + sel);
    await ev(`document.querySelector(${s}).scrollIntoView({block:"center",behavior:"instant"})`); await czekaj(350);        // dotknięcie w trakcie przewijania Chrome pomija
    const [x, y] = await ev(`(()=>{const r=document.querySelector(${s}).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`); await punkt(x, y);
  };
  const klawisz = async key => { for (const type of ["keyDown", "keyUp"]) await cdp("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: { Enter: 13, Escape: 27 }[key] }); await czekaj(80); };
  await cdp("Runtime.enable"); await cdp("Page.enable"); await cdp("Network.enable");
  await cdp("Network.setBlockedURLs", { urls: ["*workers.dev*", "*web3forms.com*"] });                                     // testy nigdy nie łączą się z prawdziwym serwerem
  await cdp("Emulation.setDeviceMetricsOverride", { width: sz, height: wys, deviceScaleFactor: 1, mobile: dotyk });
  if (dotyk) await cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
  const otworz = async a => { await cdp("Page.navigate", { url: a }); if (!await az(`document.readyState==="complete"&&typeof TASKS!=="undefined"&&!!(window.MathJax&&MathJax.typesetPromise)`, 25000)) throw new Error("Strona się nie wczytała (wzory wymagają internetu)."); };
  await otworz(adres);
  return { ev, az, klik, punkt, klawisz, cdp, okna, dotyk, otworz, pisz: text => cdp("Input.insertText", { text }), zamknij: () => zatrzymaj(proc) };
}
