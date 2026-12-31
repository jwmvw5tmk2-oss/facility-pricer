// Desktop shell for the HFCE web app: opens the live app in its own window, so it always runs the latest version.
const { app, BrowserWindow, shell, Menu, session, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

const HOME = "https://project-cost-estimator.pages.dev/";
const OFFLINE = require("url").pathToFileURL(path.join(__dirname, "offline.html")).href;
let win = null;

// only web and mail links leave the app; any other scheme (file, ms-*, search-ms, custom handlers) is dropped
function openOutside(url) {
  let u; try { u = new URL(url); } catch (e) { return; }
  if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") shell.openExternal(u.href);
}
const inApp = url => { try { const u = new URL(url); return u.origin === new URL(HOME).origin && !u.pathname.startsWith("/rasd"); } catch (e) { return false; } };

// one copy only: a second launch brings the open window to the front and exits at once
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  app.setAppUserModelId("sa.walaa.hfce");   // same id as the installer shortcuts, so Windows treats every launch as one app
  app.on("second-instance", () => {
    if (!win) return create();   // only a preview window is left open
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    win.focus();
  });
  Menu.setApplicationMenu(null);
  app.whenReady().then(start);
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", () => dropTemp(TEMP));
}

function create() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 620,
    title: "Project Cost Estimator", icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#FFFFFF", autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false, preload: path.join(__dirname, "preload.js") }
  });
  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  win.on("closed", () => { win = null; });
  // the app never opens a second window: its own links load in place, outside links open in the default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (inApp(url)) win.loadURL(url); else openOutside(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (inApp(url) || url.split("#")[0].split("?")[0] === OFFLINE) return;
    e.preventDefault(); openOutside(url);
  });
  // no connection: show a page with a retry button
  win.webContents.on("did-fail-load", (e, code, desc, url, isMain) => {
    if (isMain && code !== -3) win.loadFile(path.join(__dirname, "offline.html"));
  });
  // the host answers with a server error (5xx): the app's saved copy opens if there is one,
  // otherwise the waiting page retries by itself instead of showing the host's error page
  win.webContents.on("did-navigate", (e, url, code) => {
    if (code >= 500 && inApp(url)) win.loadFile(path.join(__dirname, "offline.html"), { query: { e: "server" } });
  });
  win.webContents.on("will-attach-webview", e => e.preventDefault());
  win.loadURL(HOME);
}

// print preview: the page as a PDF in its own window, with the viewer's print and save buttons. The file is temporary and is
// removed when the window closes or the app quits
const TEMP = path.join(app.getPath("temp"), "facility-pricer-preview");
const dropTemp = d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} };
const fileName = t => t.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 90) || "Project Cost Estimator";
async function preview(e, name) {
  if (!win || e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame || !inApp(e.senderFrame.url)) return false;
  let dir = null;
  try {
    const pdf = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
    fs.mkdirSync(TEMP, { recursive: true }); dir = fs.mkdtempSync(path.join(TEMP, "p-"));
    const file = path.join(dir, fileName(String(name)) + ".pdf"); fs.writeFileSync(file, pdf);
    const w = new BrowserWindow({ width: 1000, height: 900, minWidth: 640, minHeight: 480, title: fileName(String(name)), icon: path.join(__dirname, "icon.png"),
      backgroundColor: "#FFFFFF", autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, plugins: true } });
    w.on("page-title-updated", ev => ev.preventDefault());
    w.on("closed", () => dropTemp(dir));
    w.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
    w.webContents.on("will-navigate", ev => ev.preventDefault());
    await w.loadFile(file);
    return true;
  } catch (err) { if (dir) dropTemp(dir); return false; }
}

// each launch drops the browser's HTTP cache (not the saved data, the sign-in or the app's saved copy), so the newest
// version always opens; the site's own offline copy is network-first, so it is used only when the host cannot answer
async function start() {
  // the app needs no camera, microphone, location, notifications or device access: refuse every permission request
  const allow = new Set(["clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allow.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => allow.has(perm));
  try { await session.defaultSession.clearCache(); } catch (e) {}
  dropTemp(TEMP);
  ipcMain.handle("preview", preview);
  create();
}
