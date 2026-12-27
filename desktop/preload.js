// Printing in the desktop app: Windows shows no print preview for it, so the page is made into a PDF and opened in a preview
// window, where it is read, printed or saved. The page itself gets one function and nothing else from the app.
const { contextBridge, ipcRenderer, webFrame } = require("electron");
contextBridge.exposeInMainWorld("hfceDesk", { preview: name => ipcRenderer.invoke("preview", String(name || "").slice(0, 200)) });
webFrame.executeJavaScript(`(() => {
  const own = window.print.bind(window); let busy = false;
  window.print = () => {
    if (busy) return; busy = true;
    const ref = [...document.querySelectorAll(".q-sheet .q-meta .num")].find(e => e.offsetParent), s = ref && /print-[a-z]?quote/.test(document.body.className);
    window.hfceDesk.preview(s ? (document.documentElement.lang === "en" ? "Quotation " : "عرض سعر ") + ref.textContent : document.title)
      .then(ok => { if (!ok) own(); }, () => own()).finally(() => { busy = false; window.dispatchEvent(new Event("afterprint")); });
  };
})()`);
