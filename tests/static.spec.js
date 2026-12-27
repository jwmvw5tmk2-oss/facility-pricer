// Static checks on the repository files: version pairing, hidden characters, no long dashes in Arabic text, and secrets.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

// zero-width, bidi embedding, override and isolate marks, Arabic letter mark, byte order mark and soft hyphen
const HIDDEN = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const AR = /[\u0600-\u06FF]/;
// Arabic text never carries a long dash: a comma or a new sentence takes its place.
// the engine and its libraries live in js/ and are loaded by index.html
const JS_FILES = fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js")).map(f => "js/" + f);
const LONG_DASH_FILES = ["index.html", "manifest.webmanifest", "sw.js", ...JS_FILES];

test("service worker cache name follows APP_VER", () => {
  const ver = (read("index.html").match(/const APP_VER = "([\d.]+)"/) || [])[1];
  expect(ver).toMatch(/^\d+\.\d+\.\d+$/);
  const cache = (read("sw.js").match(/const CACHE = "hcp-([^"]+)"/) || [])[1];
  expect(cache).toBe(ver);
});

test("deferred app files carry APP_VER and are cached for offline use", () => {
  const html = read("index.html"), ver = (html.match(/const APP_VER = "([\d.]+)"/) || [])[1];
  const srcs = [...html.matchAll(/<script defer src="(js\/[^"?]+)\?v=([^"]+)"><\/script>/g)];
  expect(srcs.map(m => m[1]).sort()).toEqual([...JS_FILES].sort());
  for (const m of srcs) expect(m[2], m[1]).toBe(ver);
  const files = JSON.parse((read("sw.js").match(/const FILES = (\[[^\]]*\])/) || [])[1]);
  for (const f of JS_FILES) expect(files, f).toContain(f);
});

test("no hidden direction or zero-width characters in the web files", () => {
  for (const f of ["index.html", "sw.js", "manifest.webmanifest", "tests/fake-config.js", ...JS_FILES]) {
    const s = read(f), hits = [];
    for (const m of s.matchAll(HIDDEN)) hits.push(`${f}:${s.slice(0, m.index).split("\n").length} U+${m[0].charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`);
    expect(hits, f).toEqual([]);
  }
});

function arabicWithLongDash(src) {
  // comments are not shown to users
  const s = src.replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");
  // an Arabic string with a long dash, or a long dash between template values (they hold Arabic names and figures)
  return [...s.matchAll(/[^"'`<>\n]*[\u2014\u2015][^"'`<>\n]*/g)].map(m => m[0].trim())
    .filter(t => AR.test(t) || /\$\{[^}]*\}\s*[\u2014\u2015]|[\u2014\u2015]\s*\$\{/.test(t));
}

test("no long dashes in Arabic strings", () => {
  for (const f of LONG_DASH_FILES) {
    const hits = arabicWithLongDash(read(f));
    expect(hits, `${f}: Arabic strings with a long dash (use a comma or a new sentence)`).toEqual([]);
  }
});

// --- secrets: every tracked text file ---
const SECRETS = [
  ["Supabase secret key", /sb_secret_[A-Za-z0-9_-]{10,}/],
  ["private key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ["Third-party API secret key", /\bsk-(?:ant-|proj-|live-)?[A-Za-z0-9_-]{20,}/],
  ["GitHub token", /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Stripe secret key", /\b[rs]k_live_[0-9A-Za-z]{20,}/],
  ["service_role key assignment", /service_role[_a-z]*["']?\s*[:=]\s*["'`][A-Za-z0-9._-]{20,}/i]
];
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
const BINARY = /\.(png|jpe?g|gif|ico|bmp|bin|woff2?|ttf|otf|pdf|xlsx|docx|pptx|zip|exe)$/i;

function trackedFiles() {
  try { return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean); }
  catch (e) {   // no git (plain copy): walk the folder
    const out = [], walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(e2 => {
      const p = d ? d + "/" + e2.name : e2.name;
      if (e2.isDirectory()) { if (!/^(\.git|node_modules|test-results|playwright-report|dist)$/.test(e2.name)) walk(p); } else out.push(p);
    });
    walk(""); return out;
  }
}

test("no secret keys anywhere in the repository", () => {
  const files = trackedFiles().filter(f => !BINARY.test(f) && !/(^|\/)node_modules\//.test(f) && !/package-lock\.json$/.test(f));
  expect(files.length).toBeGreaterThan(20);
  const hits = [];
  for (const f of files) {
    const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue;
    const s = fs.readFileSync(p, "utf8");
    for (const [name, rx] of SECRETS) { const m = s.match(rx); if (m) hits.push(`${f}: ${name}`); }
    // JWTs are allowed only as public anon keys
    for (const m of s.matchAll(JWT)) {
      let role = "unreadable";
      try { role = JSON.parse(Buffer.from(m[0].split(".")[1], "base64url").toString("utf8")).role || "none"; } catch (e) {}
      if (role !== "anon") hits.push(`${f}: JWT with role ${role}`);
    }
  }
  expect(hits).toEqual([]);
});

test("the web app itself never mentions secret keys", () => {
  for (const f of ["index.html", "sw.js", "tests/fake-config.js", ...JS_FILES]) expect(read(f), f).not.toMatch(/sb_secret_|service_role/);
});

test("encrypted templates stay encrypted in the repository", () => {
  const dir = path.join(ROOT, "tpl"), bins = fs.readdirSync(dir).filter(f => f.endsWith(".bin"));
  expect(bins.length).toBeGreaterThan(0);
  expect(fs.readdirSync(dir).filter(f => !f.endsWith(".bin"))).toEqual([]);
  for (const f of bins) {
    const b = fs.readFileSync(path.join(dir, f));
    expect(b.length, f).toBeGreaterThan(1000);
    // not a zip, not gzip, not JSON or XML text
    expect(b.subarray(0, 2).toString("latin1"), f).not.toBe("PK");
    expect([b[0], b[1]], f).not.toEqual([0x1f, 0x8b]);
    expect(/^\s*[{<]/.test(b.subarray(0, 16).toString("latin1")), f).toBe(false);
    // ciphertext looks random: no byte value dominates
    const cnt = new Array(256).fill(0); b.forEach(x => cnt[x]++);
    expect(Math.max(...cnt) / b.length, f).toBeLessThan(0.02);
  }
});

test("printed pages have white margins in every theme and in the desktop application", () => {
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8");
  expect(html).toMatch(/^@page\{background:#fff\}$/m);
  expect(html).toContain("@media print{:root,:root[data-theme]{color-scheme:light!important}}");
});
