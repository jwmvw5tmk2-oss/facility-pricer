// Desktop shell for the HFCE web app: opens the live app in its own window, so it always runs the latest version.
const { app, BrowserWindow, shell, Menu, session } = require("electron");
const path = require("path");

const HOME = "https://jwmvw5tmk2-oss.github.io/facility-pricer/";
let win = null;

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function create() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 620,
    title: "مسعر المنشآت الصحية", icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#07130E", autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false }
  });
  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  // links that leave the app open in the default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(HOME)) return { action: "allow" };
    shell.openExternal(url); return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(HOME) && !url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); }
  });
  // no connection: show a page with a retry button
  win.webContents.on("did-fail-load", (e, code, desc, url, isMain) => {
    if (isMain && code !== -3) win.loadFile(path.join(__dirname, "offline.html"));
  });
  win.loadURL(HOME);
}

// each launch drops the cached copy of the site (not the saved data or the sign-in), so the newest version always opens
async function start() {
  try { await session.defaultSession.clearStorageData({ origin: "https://jwmvw5tmk2-oss.github.io", storages: ["serviceworkers", "cachestorage"] }); } catch (e) {}
  try { await session.defaultSession.clearCache(); } catch (e) {}
  create();
}

Menu.setApplicationMenu(null);
app.whenReady().then(start);
app.on("window-all-closed", () => app.quit());
