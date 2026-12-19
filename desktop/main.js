// Desktop shell for the HFCE web app: opens the live app in its own window, so it always runs the latest version.
const { app, BrowserWindow, shell, Menu, session } = require("electron");
const path = require("path");

const HOME = "https://jwmvw5tmk2-oss.github.io/facility-pricer/";
const OFFLINE = require("url").pathToFileURL(path.join(__dirname, "offline.html")).href;
let win = null;

// only web and mail links leave the app; any other scheme (file, ms-*, search-ms, custom handlers) is dropped
function openOutside(url) {
  let u; try { u = new URL(url); } catch (e) { return; }
  if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") shell.openExternal(u.href);
}
const inApp = url => { try { const u = new URL(url); return u.origin === "https://jwmvw5tmk2-oss.github.io" && u.pathname.startsWith("/facility-pricer/") && !u.pathname.startsWith("/facility-pricer/rasd"); } catch (e) { return false; } };

// one copy only: a second launch brings the open window to the front and exits at once
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  app.setAppUserModelId("sa.walaa.hfce");   // same id as the installer shortcuts, so Windows treats every launch as one app
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    win.focus();
  });
  Menu.setApplicationMenu(null);
  app.whenReady().then(start);
  app.on("window-all-closed", () => app.quit());
}

function create() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 620,
    title: "مسعر المنشآت الصحية", icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#07130E", autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false }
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
  win.webContents.on("will-attach-webview", e => e.preventDefault());
  win.loadURL(HOME);
}

// each launch drops the cached copy of the site (not the saved data or the sign-in), so the newest version always opens
async function start() {
  // the app needs no camera, microphone, location, notifications or device access: refuse every permission request
  const allow = new Set(["clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(allow.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => allow.has(perm));
  try { await session.defaultSession.clearStorageData({ origin: "https://jwmvw5tmk2-oss.github.io", storages: ["serviceworkers", "cachestorage"] }); } catch (e) {}
  try { await session.defaultSession.clearCache(); } catch (e) {}
  create();
}
