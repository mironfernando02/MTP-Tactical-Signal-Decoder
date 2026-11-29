if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(console.error);
}

const CORE_SIGNALS = {
  A: { code: "A", chapter: "CH 2", meaning: "DIVERS OR FRIENDLY EOD PERSONNEL DOWN.", suffixes: {} },
  B: { code: "B", chapter: "CH 2", meaning: "WEAPON PRACTICES / FUELING OR TRANSFERRING EXPLOSIVES.", suffixes: {} },
  C: { code: "C", chapter: "CH 2", meaning: "AFFIRMATIVE (YES / PERMISSION GRANTED).", suffixes: {} },
  O: { code: "O", chapter: "CH 2", meaning: "MAN OVERBOARD.", suffixes: {} },
  "5": { code: "5", chapter: "CH 2", meaning: "BREAKDOWN: I have a breakdown or I am not under control.", suffixes: {} },
  TA2: {
    code: "TA2", chapter: "CH 33",
    meaning: "ATTACK (____ with weapon(s) or by using the method of attack indicated). Type of enemy unit(s) may be indicated from Table F.",
    suffixes: {
      "1": "According to plan indicated following DESIG",
      "2": "Coordinated attack with this unit or unit indicated",
      "3": "Deliberate", "4": "In accordance with previous instructions",
      "5": "Independently", "6": "Repeated attacks", "7": "Simultaneous",
      "8": "Under smoke screen", "9": "Urgent",
      "10": "Weapon-carrying helicopter", "11": "Weapon(s) ____ from Table A"
    },
    lists: { A: { "1": "According to plan indicated following DESIG", "5": "Independently", "8": "Under smoke screen", "9": "Urgent", "11": "Weapon(s) ____ from Table A" }, B: {} }
  },
  TA36: { code: "TA36", chapter: "CH 33", meaning: "Show no light.", suffixes: {} },
  ED18: { code: "ED18", chapter: "CH 18", meaning: "Weigh anchor.", suffixes: { "1": "Weigh second anchor", "2": "Secure anchors" } },
  RE7: { code: "RE7", chapter: "CH 30", meaning: "ASSISTANCE. Require (____) assistance.", suffixes: { "10": "Towing", "6": "Medical", "4": "Fire tug", "3": "Fire and rescue party" } },
  RS8: {
    code: "RS8", chapter: "CH 31",
    meaning: "Replenish/transfer ____ by ____ at ____ transfer station.",
    suffixes: { "1": "Ammunition", "4": "Diesel oil", "13": "Movies", "14": "Personnel", "31": "FWD", "32": "AMID", "33": "AFT" },
    lists: {
      A: { "1": "Ammunition", "4": "Diesel oil", "13": "Movies", "14": "Personnel" },
      B: { A: "Abeam", P: "Light line", S: "Probe coupling" },
      C: { "31": "FWD", "32": "AMID", "33": "AFT" }
    }
  },
  "EMERG Q": {
    code: "EMERG Q", chapter: "CH 3",
    meaning: "Investigating unclassified ____ contact which might be a submarine.",
    suffixes: { "1": "Visual", "2": "Radar", "3": "Sonobuoy" }
  }
};

const VOL1_REFS = {
  TURN: {
    title: "MTP 1(D) Vol. I — Turn-Together & Tactical Diameters",
    rules: [
      "Reduced Tactical Diameter is used for turns of unspecified amount and emergency turns.",
      "Tactical Diameters: Carrier 2,500 yd (Red: 1,500) | Large ships 1,200 yd (Red: 1,000) | Small ships/Subs 800 yd (Red: 600).",
      "At night or low visibility, turns > 90° should be executed in 2 or more increments."
    ]
  },
  CORPEN: {
    title: "MTP 1(D) Vol. I — Wheeling Limits (Art. 2202–2221)",
    rules: [
      "Max Wheel: Single Column 180° | Line Abreast / Multiple Line 90° | Diamond 30°.",
      "DO NOT wheel in Circular Formations or Line of Bearing."
    ]
  },
  O: {
    title: "MTP 1(D) Vol. I — Man Overboard (Art. 2250–2254)",
    rules: [
      "Sound at least 6 short blasts; drop lifebuoy & marker; hoist Flag OSCAR by day (2 pulsating red lights vertically at night).",
      "In Column: Ship losing man stops engines & holds course. Ships ahead stand on; ships astern haul out (Odd to STBD, Even to PORT)."
    ]
  },
  RS: {
    title: "MTP 1(D) Vol. I — Replenishment at Sea (Art. 3128)",
    rules: [
      "Normal fueling speed: 10–18 kt. Light mail up to 25 kt. Personnel/heavy up to 16 kt.",
      "Ships engaged in RAS (other than VERTREP) have right of way over carriers in flight ops, but give way to MCM units."
    ]
  }
};

let signalsDB = { ...CORE_SIGNALS };
let vol1Index = [];
let signalIndexDB = [];
let tablesDB = {};
let specialTablesDB = {};
let acronymsDB = {};
let glossaryDB = {};

let activeFilter = "all";
let lastSearchBundle = null;

// Signal Builder State
const builderState = {
  baseCode: "",
  prefix: "",
  suffixes: [],     // ordered array of selected suffix keys
  tableItems: [],   // ordered array of selected supp table codes (e.g. "33A", "65F")
  openTables: [],   // array of table letters currently shown in Builder (e.g. ["A", "F"])
  bearing: "",
  distance: "",
  side: "",
  time: "",
  callsign: "",
  desig: ""
};

function onEl(id, evt, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(evt, handler);
}

function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ==========================================
// INDEXEDDB OFFLINE STORAGE
// ==========================================
const DB_NAME = "MTP_Offline_DB";
function openDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB not supported"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("store")) db.createObjectStore("store");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveToDB(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("store", "readwrite");
    tx.objectStore("store").put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadFromDB(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("store", "readonly");
    const req = tx.objectStore("store").get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function updateStatusBadge() {
  const sigCount = Object.keys(signalsDB).length;
  const vol1Count = vol1Index.length;
  let txt = `${sigCount} Signals`;
  if (vol1Count > 0) txt += ` • ${vol1Count} Vol. I`;
  const badge = document.getElementById("db-status");
  if (badge) badge.textContent = `${txt} Offline`;
}

function renderFlagChart() {
  const grid = document.getElementById("all-flags-grid");
  if (!grid) return;

  const phoneticMap = typeof PHONETIC !== "undefined" ? PHONETIC : {
    A: ["ALFA", ".-"], B: ["BRAVO", "-..."], C: ["CHARLIE", "-.-."], D: ["DELTA", "-.."],
    E: ["ECHO", "."], F: ["FOXTROT", "..-."], G: ["GOLF", "--."], H: ["HOTEL", "...."],
    I: ["INDIA", ".."], J: ["JULIETT", ".---"], K: ["KILO", "-.-"], L: ["LIMA", ".-.."],
    M: ["MIKE", "--"], N: ["NOVEMBER", "-."], O: ["OSCAR", "---"], P: ["PAPA", ".--."],
    Q: ["QUEBEC", "--.-"], R: ["ROMEO", ".-."], S: ["SIERRA", "..."], T: ["TANGO", "-"],
    U: ["UNIFORM", "..-"], V: ["VICTOR", "...-"], W: ["WHISKEY", ".--"], X: ["XRAY", "-..-"],
    Y: ["YANKEE", "-.--"], Z: ["ZULU", "--.."],
    "0": ["ZERO", "-----"], "1": ["ONE", ".----"], "2": ["TWO", "..---"], "3": ["THREE", "...--"],
    "4": ["FOUR", "....-"], "5": ["FIVE", "....."], "6": ["SIX", "-...."], "7": ["SEVEN", "--..."],
    "8": ["EIGHT", "---.."], "9": ["NINE", "----."]
  };
  const pennantsList = typeof SPECIAL_PENNANTS !== "undefined" ? SPECIAL_PENNANTS : [
    "PREP", "INT", "NEGAT", "EMERG", "FORM", "STATION", "TURN", "CORPEN",
    "SPEED", "SCREEN", "PORT", "STBD", "ANS", "DESIG", "CODE", "1ST", "2ND", "3RD", "4TH"
  ];

  const all = [...Object.keys(phoneticMap), ...pennantsList];
  grid.innerHTML = all.map((sym) => {
    const info = phoneticMap[sym] || [sym, "Pennant"];
    const svg = typeof getFlagSVG === "function"
      ? getFlagSVG(sym)
      : `<div style="padding:8px;border:1px solid #888;border-radius:4px;"><strong>${escapeHTML(sym)}</strong></div>`;
    return `<div class="flag-card">${svg}<div><strong>${escapeHTML(sym)}</strong></div><small class="muted">${escapeHTML(info[0])}</small></div>`;
  }).join("");
}

function populateTableDropdown() {
  const sel = document.getElementById("builder-add-table");
  if (!sel) return;
  const opts = [`<option value="">+ Add any Table (A–Z)...</option>`];
  for (const [letter, obj] of Object.entries(tablesDB)) {
    opts.push(`<option value="${escapeHTML(letter)}">Table ${escapeHTML(letter)} — ${escapeHTML(obj.title || "")}</option>`);
  }
  sel.innerHTML = opts.join("");
}

renderFlagChart();
updateStatusBadge();

async function init() {
  try {
    const [savedSignals, savedVol1, savedIdx, savedTables, savedSpecial, savedAcr, savedGlos] = await Promise.all([
      loadFromDB("signals"),
      loadFromDB("vol1"),
      loadFromDB("signal_index"),
      loadFromDB("tables"),
      loadFromDB("special_tables"),
      loadFromDB("acronyms"),
      loadFromDB("glossary")
    ]);
    if (savedSignals && typeof savedSignals === "object") signalsDB = { ...CORE_SIGNALS, ...savedSignals };
    if (Array.isArray(savedVol1)) vol1Index = savedVol1;
    if (Array.isArray(savedIdx)) signalIndexDB = savedIdx;
    if (savedTables && typeof savedTables === "object") tablesDB = savedTables;
    if (savedSpecial && typeof savedSpecial === "object") specialTablesDB = savedSpecial;
    if (savedAcr && typeof savedAcr === "object") acronymsDB = savedAcr;
    if (savedGlos && typeof savedGlos === "object") glossaryDB = savedGlos;
  } catch (err) {
    console.warn("Offline DB load warning:", err);
  }
  updateStatusBadge();
  populateTableDropdown();
}

// ==========================================
// NAVIGATION & THEME
// ==========================================
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab, .tab-content").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
    const target = document.getElementById(`tab-${btn.dataset.tab}`);
    if (target) target.classList.add("active");
    if (btn.dataset.tab === "flags") renderFlagChart();
  });
});

onEl("theme-toggle", "click", () => {
  document.body.classList.toggle("night-bridge");
});

// ==========================================
// TAB 1: DECODER
// ==========================================
function runDecode() {
  const inputEl = document.getElementById("signal-input");
  if (!inputEl) return;
  const val = inputEl.value.trim();
  if (!val) return;
  const res = parseSignal(val, signalsDB, VOL1_REFS);
  if (!res) return;

  const resBox = document.getElementById("decode-result");
  if (resBox) resBox.classList.remove("hidden");
  const meaningEl = document.getElementById("full-meaning");
  if (meaningEl) meaningEl.textContent = res.fullMeaning;

  const bd = document.getElementById("token-breakdown");
  if (bd) {
    bd.innerHTML = res.breakdown
      .map((b) => `<div class="token-row"><span class="token-code">${escapeHTML(b.code)}</span> ${escapeHTML(b.desc)}</div>`)
      .join("");
  }

  const subEl = document.getElementById("use-substitutes");
  const useSub = subEl ? subEl.checked : false;
  const hoistItems = buildHoistSymbols(val, useSub);
  const hoistBox = document.getElementById("flag-hoist-container");
  if (hoistBox) {
    hoistBox.innerHTML = hoistItems
      .map((it) =>
        it.type === "TACK"
          ? `<div class="hoist-tack">— TACKLINE —</div>`
          : `<div class="hoist-item">${getFlagSVG(it.symbol)}<div><strong>${escapeHTML(it.symbol)}</strong> — ${escapeHTML(it.name)}<br><small class="muted">${escapeHTML(it.morse)}</small></div></div>`
      )
      .join("");
  }

  const refCard = document.getElementById("vol1-ref-card");
  if (refCard) {
    if (res.vol1 && res.vol1.length > 0) {
      refCard.classList.remove("hidden");
      const refTitle = document.getElementById("vol1-ref-title");
      const refList = document.getElementById("vol1-ref-list");
      if (refTitle) refTitle.textContent = res.vol1[0].title;
      if (refList) refList.innerHTML = res.vol1[0].rules.map((r) => `<li>${escapeHTML(r)}</li>`).join("");
    } else {
      refCard.classList.add("hidden");
    }
  }
}

onEl("decode-btn", "click", runDecode);
onEl("signal-input", "keypress", (e) => { if (e.key === "Enter") runDecode(); });
onEl("use-substitutes", "change", runDecode);

document.querySelectorAll(".chip:not(.encode-chip)").forEach((c) => {
  c.addEventListener("click", () => {
    const inp = document.getElementById("signal-input");
    if (inp) inp.value = c.dataset.sig;
    runDecode();
  });
});

window.selectSignal = function (code) {
  const inp = document.getElementById("signal-input");
  if (inp) inp.value = code;
  const decTab = document.querySelector('.tab[data-tab="decoder"]');
  if (decTab) decTab.click();
  runDecode();
};

// ==========================================
// INTERACTIVE SIGNAL BUILDER
// ==========================================
const BUILDER_PREFIXES = [
  { code: "", label: "None" },
  { code: "PREP", label: "PREP (Prepare to)" },
  { code: "INT", label: "INT (Question)" },
  { code: "NEGAT", label: "NEGAT (Do not/Cease)" },
  { code: "EMERG", label: "EMERG (Immediate)" },
  { code: "BA", label: "BA (Carrying out)" },
  { code: "BB", label: "BB (Completed)" },
  { code: "BC", label: "BC (Recommend)" },
  { code: "BF", label: "BF (Ready to)" },
  { code: "BG", label: "BG (Intend to)" },
  { code: "BH", label: "BH (Request perm.)" },
  { code: "BU", label: "BU (Unable to)" },
  { code: "BY", label: "BY (Report when done)" }
];

function detectTableLetters(sigObj) {
  const found = new Set();
  const scan = (txt) => {
    if (!txt) return;
    const matches = String(txt).matchAll(/\bTable\s+([A-Z])\b/gi);
    for (const m of matches) {
      const letKey = m[1].toUpperCase();
      if (tablesDB[letKey]) found.add(letKey);
    }
  };
  scan(sigObj?.meaning);
  if (sigObj?.suffixes) {
    Object.values(sigObj.suffixes).forEach(scan);
  }
  return Array.from(found);
}

function buildLiveSignalString() {
  const parts = [];
  const p = builderState.prefix;
  let head = builderState.baseCode;
  if (p) {
    if (["PREP", "INT", "NEGAT", "EMERG"].includes(p)) {
      head = `${p} ${head}`;
    } else {
      head = `${p}-${head}`;
    }
  }
  parts.push(head);

  if (builderState.suffixes.length > 0) {
    parts.push(...builderState.suffixes);
  }
  if (builderState.tableItems.length > 0) {
    parts.push(...builderState.tableItems);
  }

  let out = parts.join("-");

  if (builderState.bearing) {
    const brg = builderState.bearing.padStart(3, "0");
    out += `-${brg}`;
  }
  if (builderState.distance) {
    out += `-${builderState.distance}`;
  }
  if (builderState.side) {
    out += ` ${builderState.side}`;
  }
  if (builderState.time) {
    const tClean = builderState.time.toUpperCase().startsWith("T")
      ? builderState.time.toUpperCase()
      : `T${builderState.time}`;
    out += `-${tClean}`;
  }
  if (builderState.callsign) {
    out += `/${builderState.callsign.toUpperCase()}`;
  }
  if (builderState.desig) {
    out += ` DESIG ${builderState.desig.toUpperCase()}`;
  }
  return out.trim();
}

function updateBuilderPreview() {
  const liveEl = document.getElementById("builder-live-code");
  if (liveEl) liveEl.textContent = buildLiveSignalString();
}

function renderBuilderPrefixes() {
  const wrap = document.getElementById("builder-prefixes");
  if (!wrap) return;
  wrap.innerHTML = BUILDER_PREFIXES.map((pr) =>
    `<button type="button" class="pill ${builderState.prefix === pr.code ? "selected" : ""}" data-prefix="${escapeHTML(pr.code)}">${escapeHTML(pr.label)}</button>`
  ).join("");
  wrap.querySelectorAll(".pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      builderState.prefix = btn.dataset.prefix;
      renderBuilderPrefixes();
      updateBuilderPreview();
    });
  });
}

function renderBuilderSuffixes(sigObj) {
  const wrap = document.getElementById("builder-suffixes-wrap");
  const container = document.getElementById("builder-suffixes");
  if (!wrap || !container) return;

  const hasListA = sigObj?.lists?.A && Object.keys(sigObj.lists.A).length > 0;
  const hasListB = sigObj?.lists?.B && Object.keys(sigObj.lists.B).length > 0;
  const hasListC = sigObj?.lists?.C && Object.keys(sigObj.lists.C).length > 0;
  const hasFlat = sigObj?.suffixes && Object.keys(sigObj.suffixes).length > 0;

  if (!hasListA && !hasListB && !hasListC && !hasFlat) {
    wrap.classList.add("hidden");
    container.innerHTML = "";
    return;
  }

  wrap.classList.remove("hidden");
  let html = "";

  const renderGroup = (title, entries) => {
    if (!entries.length) return "";
    return `<div class="suffix-list-block">
      <div class="suffix-list-title">${escapeHTML(title)}</div>
      <div class="pill-group">
        ${entries.map(([k, v]) => {
          const isSel = builderState.suffixes.includes(k);
          return `<button type="button" class="pill ${isSel ? "selected" : ""}" data-suf="${escapeHTML(k)}"><strong>${escapeHTML(k)}</strong> — ${escapeHTML(v)}</button>`;
        }).join("")}
      </div>
    </div>`;
  };

  if (hasListA || hasListB || hasListC) {
    if (hasListA) html += renderGroup("List A", Object.entries(sigObj.lists.A));
    if (hasListB) html += renderGroup("List B", Object.entries(sigObj.lists.B));
    if (hasListC) html += renderGroup("List C", Object.entries(sigObj.lists.C));
  } else {
    html += renderGroup("Suffixes", Object.entries(sigObj.suffixes));
  }

  container.innerHTML = html;
  container.querySelectorAll(".pill[data-suf]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.suf;
      const idx = builderState.suffixes.indexOf(k);
      if (idx === -1) builderState.suffixes.push(k);
      else builderState.suffixes.splice(idx, 1);
      renderBuilderSuffixes(sigObj);
      updateBuilderPreview();
    });
  });
}

function renderBuilderTables() {
  const selWrap = document.getElementById("builder-selected-tables");
  const area = document.getElementById("builder-tables-area");
  if (!selWrap || !area) return;

  if (builderState.tableItems.length) {
    selWrap.innerHTML = builderState.tableItems.map((code) => {
      const desc = signalsDB[code]?.meaning || "";
      return `<button type="button" class="pill selected" data-rm-titem="${escapeHTML(code)}">${escapeHTML(code)} (${escapeHTML(desc.slice(0, 28))}) ✕</button>`;
    }).join("");
    selWrap.querySelectorAll("[data-rm-titem]").forEach((b) => {
      b.addEventListener("click", () => {
        builderState.tableItems = builderState.tableItems.filter((x) => x !== b.dataset.rmTitem);
        renderBuilderTables();
        updateBuilderPreview();
      });
    });
  } else {
    selWrap.innerHTML = "";
  }

  if (!builderState.openTables.length) {
    area.innerHTML = `<p class="muted">No supplementary table linked automatically. Use the dropdown above to attach any Table (A–Z).</p>`;
    return;
  }

  area.innerHTML = builderState.openTables.map((letter) => {
    const tbl = tablesDB[letter];
    if (!tbl) return "";
    const rows = Object.entries(tbl.items || {});
    return `<div class="table-card" style="margin-bottom:10px;" data-tbl-letter="${escapeHTML(letter)}">
      <div class="table-card-head">
        <strong>Table ${escapeHTML(letter)} — ${escapeHTML(tbl.title)} (${rows.length})</strong>
        <button type="button" class="btn-secondary btn-sm" data-close-tbl="${escapeHTML(letter)}">Hide</button>
      </div>
      <input type="text" class="table-filter-input" data-filter-tbl="${escapeHTML(letter)}" placeholder="Filter Table ${escapeHTML(letter)} items..." />
      <div class="table-wrap">
        <table class="mtp-table">
          <thead><tr><th>Code</th><th>Meaning</th><th>Action</th></tr></thead>
          <tbody>
            ${rows.map(([num, desc]) => {
              const code = `${num}${letter}`;
              const isSel = builderState.tableItems.includes(code);
              return `<tr class="${isSel ? "selected-row" : ""}" data-row-text="${escapeHTML((code + " " + desc).toLowerCase())}">
                <td class="code-cell">${escapeHTML(code)}</td>
                <td>${escapeHTML(desc)}</td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn-sm ${isSel ? "btn-secondary" : ""}" data-toggle-titem="${escapeHTML(code)}">${isSel ? "Remove" : "+ Add"}</button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>`;
  }).join("");

  area.querySelectorAll("[data-close-tbl]").forEach((b) => {
    b.addEventListener("click", () => {
      builderState.openTables = builderState.openTables.filter((l) => l !== b.dataset.closeTbl);
      renderBuilderTables();
    });
  });

  area.querySelectorAll("[data-filter-tbl]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const q = inp.value.trim().toLowerCase();
      const card = inp.closest(".table-card");
      if (!card) return;
      card.querySelectorAll("tbody tr").forEach((tr) => {
        const hay = tr.dataset.rowText || "";
        tr.style.display = !q || hay.includes(q) ? "" : "none";
      });
    });
  });

  area.querySelectorAll("[data-toggle-titem]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.toggleTitem;
      const idx = builderState.tableItems.indexOf(code);
      if (idx === -1) builderState.tableItems.push(code);
      else builderState.tableItems.splice(idx, 1);
      renderBuilderTables();
      updateBuilderPreview();
    });
  });
}

window.openBuilder = function (rawCode) {
  const base = String(rawCode || "").split("-")[0].trim();
  const sigObj = signalsDB[base] || signalsDB[rawCode] || {
    code: rawCode, chapter: "CUSTOM", meaning: "Custom tactical signal.", suffixes: {}
  };

  builderState.baseCode = sigObj.code;
  builderState.prefix = "";
  builderState.suffixes = [];
  builderState.tableItems = [];
  builderState.openTables = detectTableLetters(sigObj);
  builderState.bearing = "";
  builderState.distance = "";
  builderState.side = "";
  builderState.time = "";
  builderState.callsign = "";
  builderState.desig = "";

  ["param-bearing", "param-distance", "param-side", "param-time", "param-callsign", "param-desig"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });

  const panel = document.getElementById("signal-builder");
  if (!panel) return;
  panel.classList.remove("hidden");

  const chEl = document.getElementById("builder-chapter");
  const titleEl = document.getElementById("builder-title");
  const meanEl = document.getElementById("builder-meaning");
  if (chEl) chEl.textContent = sigObj.chapter || "MTP 1(D)";
  if (titleEl) titleEl.textContent = `Build Signal: ${sigObj.code}`;
  if (meanEl) meanEl.textContent = sigObj.meaning || "";

  renderBuilderPrefixes();
  renderBuilderSuffixes(sigObj);
  renderBuilderTables();
  updateBuilderPreview();

  panel.scrollIntoView({ behavior: "smooth", block: "start" });
};

onEl("builder-close", "click", () => {
  const panel = document.getElementById("signal-builder");
  if (panel) panel.classList.add("hidden");
});

onEl("builder-reset-btn", "click", () => {
  if (builderState.baseCode) window.openBuilder(builderState.baseCode);
});

onEl("builder-decode-btn", "click", () => {
  const code = buildLiveSignalString();
  if (code) window.selectSignal(code);
});

onEl("builder-copy-btn", "click", async () => {
  const code = buildLiveSignalString();
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    const btn = document.getElementById("builder-copy-btn");
    if (btn) {
      const old = btn.textContent;
      btn.textContent = "✓ Copied";
      setTimeout(() => { btn.textContent = old; }, 1200);
    }
  } catch (e) {
    alert(`Signal Code: ${code}`);
  }
});

onEl("builder-add-table", "change", (e) => {
  const letter = e.target.value;
  if (letter && !builderState.openTables.includes(letter)) {
    builderState.openTables.unshift(letter);
    renderBuilderTables();
  }
  e.target.value = "";
});

// Wire Builder Parameter Inputs
const paramBindings = [
  ["param-bearing", "bearing"],
  ["param-distance", "distance"],
  ["param-side", "side"],
  ["param-time", "time"],
  ["param-callsign", "callsign"],
  ["param-desig", "desig"]
];
paramBindings.forEach(([id, key]) => {
  onEl(id, "input", (e) => {
    builderState[key] = e.target.value.trim();
    updateBuilderPreview();
  });
  onEl(id, "change", (e) => {
    builderState[key] = e.target.value.trim();
    updateBuilderPreview();
  });
});

// ==========================================
// TABLE-AWARE SMART ENCODER & SEARCH ENGINE
// ==========================================
const STOP_WORDS = new Set([
  "i", "we", "you", "me", "my", "our", "the", "a", "an", "to", "for", "of",
  "in", "on", "at", "is", "are", "am", "be", "have", "has", "please", "give", "and", "or"
]);

const SYNONYMS = {
  want: "require", need: "require", needs: "require",
  assistant: "assistance", help: "assistance", support: "assistance",
  tow: "towing", left: "port", right: "stbd", starboard: "stbd",
  broken: "breakdown", mob: "overboard", sub: "submarine",
  plane: "air", aircraft: "air", ship: "surface", boat: "surface",
  stations: "station", position: "station"
};

function isActionTableCode(code, chapter) {
  return /^[1-9][A-Z]$/.test(code) || /^[A-Z]{4}$/.test(code) || /FPB|ACTION TABLE|TOWING TABLE/i.test(chapter || "");
}

function isSuppTableCode(code, chapter) {
  return /^\d{2,3}[A-Z]$/.test(code) || /CH 34 \(Table/i.test(chapter || "");
}

function smartSearchBundle(rawQuery) {
  let q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return null;

  let prefix = "";
  const govRules = [
    [/^(?:prepare to|get ready to)\s+/i, "PREP "],
    [/^(?:do not|don't|cease|stop)\s+/i, "NEGAT "],
    [/^(?:emergency)\s+/i, "EMERG "],
    [/^(?:request permission to|may i)\s+/i, "BH "],
    [/^(?:my intention is to|i intend to)\s+/i, "BG "],
    [/^(?:unable to|i cannot|cannot)\s+/i, "BU "],
    [/^(?:i am ready to|ready to)\s+/i, "BF "],
    [/^(?:i recommend)\s+/i, "BC "]
  ];
  for (const [regex, code] of govRules) {
    if (regex.test(q)) {
      prefix += code;
      q = q.replace(regex, "").trim();
    }
  }
  if (q.endsWith("?")) {
    prefix = "INT " + prefix;
    q = q.replace(/\?+$/, "").trim();
  }

  const mainSignals = [];
  const actionSignals = [];

  // 1. Direct Maneuvering & Warning Encoders
  const stationM = q.match(/\bstation\b.*?\b(\d{3})\b(?:.*?\b(\d{1,2})\s*(?:miles?|nm)\b)?/i);
  if (stationM) {
    const brg = stationM[1];
    const dist = stationM[2] ? `-${stationM[2]}` : "";
    mainSignals.push({
      code: `${prefix}STATION ${brg}${dist}`.trim(),
      baseCode: "STATION",
      chapter: "CH 5 (STATIONING)",
      meaning: `Take station on true bearing ${brg}° from Guide or unit indicated${stationM[2] ? `, distance ${stationM[2]} miles` : " at standard distance"}.`,
      score: 120
    });
  }

  const turnM = q.match(/(?:turn|wheel|corpen).*?\b(port|left|stbd|starboard|right)\b.*?\b(\d{1,3})\b/i);
  if (turnM) {
    const isWheel = /wheel|corpen/i.test(q);
    const cmd = isWheel ? "CORPEN" : "TURN";
    const dir = /port|left/i.test(turnM[1]) ? "PORT" : "STBD";
    const deg = parseInt(turnM[2], 10);
    let degCode = turnM[2];
    if (/course|true/i.test(q) || turnM[2].length === 3) {
      degCode = String(deg).padStart(3, "0");
    } else if (deg >= 10 && deg <= 180) {
      const tens = Math.floor(deg / 10);
      degCode = deg % 10 === 5 ? `${tens} ANS` : `${tens}`;
    }
    mainSignals.push({
      code: `${prefix}${cmd} ${dir} ${degCode}`.trim(),
      baseCode: cmd,
      chapter: "MANEUVERING",
      meaning: `${isWheel ? "Alter course by wheeling" : "Turn together"} to ${dir} (${deg}°).`,
      score: 115
    });
  }

  const speedM = q.match(/\b(?:speed|proceed at)\b.*?\b(\d{1,2})(?:\.(\d))?\b/i);
  if (speedM) {
    let spCode = speedM[1];
    if (speedM[2]) spCode += speedM[2] === "5" ? " ANS" : ` ANS ${speedM[2]}`;
    mainSignals.push({
      code: `${prefix}SPEED H ${spCode}`.trim(),
      baseCode: "SPEED H",
      chapter: "MANEUVERING",
      meaning: `Proceed at speed ${speedM[1]}${speedM[2] ? "." + speedM[2] : ""} knots.`,
      score: 115
    });
  }

  if (/\bwarning\b/i.test(q) && /\b(red|yellow|white)\b/i.test(q)) {
    const sevMap = { red: "1", yellow: "2", white: "3" };
    const sevWord = q.match(/\b(red|yellow|white)\b/i)[1].toLowerCase();
    const threatMap = {
      air: "A", surface: "B", submarine: "C", space: "D", shore: "E",
      torpedo: "F", missile: "G", bomb: "H", mine: "I", laser: "J",
      acoustic: "K", electromagnetic: "L", chemical: "M", nuclear: "N", biological: "O"
    };
    let letters = "";
    for (const [word, ch] of Object.entries(threatMap)) {
      if (new RegExp(`\\b${word}\\b`, "i").test(q)) letters += ch;
    }
    mainSignals.push({
      code: `${prefix}EN34-${letters}${sevMap[sevWord]}`.trim(),
      baseCode: "EN34",
      chapter: "CH 19 (THREAT WARNING)",
      meaning: `Threat Warning ${sevWord.toUpperCase()} (${letters || "General"}).`,
      score: 115
    });
  }

  // 2. Score all signals in signalsDB
  const rawWords = q.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const keywords = rawWords.filter((w) => !STOP_WORDS.has(w)).map((w) => SYNONYMS[w] || w);

  const linkedTableLetters = new Set();

  if (keywords.length > 0) {
    for (const sig of Object.values(signalsDB)) {
      if (isSuppTableCode(sig.code, sig.chapter)) continue;

      let score = 0;
      const codeLow = sig.code.toLowerCase();
      const meanLow = (sig.meaning || "").toLowerCase();

      if (codeLow === q) score += 90;
      else if (codeLow.includes(q)) score += 30;

      let matchedMain = 0;
      for (const kw of keywords) {
        const rx = new RegExp(`\\b${escapeRegex(kw)}`, "i");
        if (rx.test(meanLow) || rx.test(codeLow)) {
          score += 12;
          matchedMain++;
        }
      }

      let bestSuffixKey = null;
      let bestSuffixVal = null;
      let bestSuffixScore = 0;

      if (sig.suffixes) {
        for (const [sKey, sVal] of Object.entries(sig.suffixes)) {
          const sLow = String(sVal).toLowerCase();
          let sScore = 0;
          for (const kw of keywords) {
            const rx = new RegExp(`\\b${escapeRegex(kw)}`, "i");
            if (rx.test(sLow)) sScore += 18;
          }
          if (sScore > bestSuffixScore) {
            bestSuffixScore = sScore;
            bestSuffixKey = sKey;
            bestSuffixVal = sVal;
          }
        }
      }

      if (bestSuffixScore > 0) {
        score += bestSuffixScore + (matchedMain > 0 ? 15 : 0);
      }

      if (score >= 10) {
        const finalCode = `${prefix}${sig.code}${bestSuffixKey ? "-" + bestSuffixKey : ""}`.trim();
        const displayMeaning = bestSuffixVal
          ? `${sig.meaning} → [${bestSuffixKey}: ${bestSuffixVal}]`
          : sig.meaning;

        const entry = {
          code: finalCode,
          baseCode: sig.code,
          chapter: sig.chapter || "",
          meaning: displayMeaning,
          score
        };

        if (isActionTableCode(sig.code, sig.chapter)) {
          actionSignals.push(entry);
        } else {
          mainSignals.push(entry);
        }

        if (score >= 12) {
          detectTableLetters(sig).forEach((l) => linkedTableLetters.add(l));
        }
      }
    }
  }

  mainSignals.sort((a, b) => b.score - a.score);
  actionSignals.sort((a, b) => b.score - a.score);

  // 3. Matching & Linked Supplementary Tables (Chapter 34)
  const matchedTables = [];
  for (const [letter, tbl] of Object.entries(tablesDB)) {
    const titleLow = (tbl.title || "").toLowerCase();
    const titleHit = keywords.some((kw) => titleLow.includes(kw));
    const itemHits = [];
    for (const [num, desc] of Object.entries(tbl.items || {})) {
      const dLow = desc.toLowerCase();
      if (keywords.some((kw) => dLow.includes(kw) || `${num}${letter}`.toLowerCase() === q)) {
        itemHits.push([num, desc]);
      }
    }
    const isLinked = linkedTableLetters.has(letter);
    if (titleHit || itemHits.length > 0 || isLinked) {
      matchedTables.push({
        letter,
        title: tbl.title,
        reason: itemHits.length > 0
          ? `${itemHits.length} matching item(s)`
          : (titleHit ? "Matching Table" : "Linked from matched signals"),
        items: itemHits.length > 0 ? itemHits : Object.entries(tbl.items || {}).slice(0, 25),
        totalCount: Object.keys(tbl.items || {}).length,
        priority: itemHits.length > 0 ? 3 : (titleHit ? 2 : 1)
      });
    }
  }
  matchedTables.sort((a, b) => b.priority - a.priority || b.items.length - a.items.length);

  // 4. Official Vol. II Signal Index matches
  const indexMatches = [];
  if (signalIndexDB.length > 0 && keywords.length > 0) {
    for (const item of signalIndexDB) {
      const hay = `${item.keyword} ${item.phrase} ${item.signal}`.toLowerCase();
      let sc = 0;
      for (const kw of keywords) {
        if (hay.includes(kw)) sc += 10;
      }
      if (sc >= 10) indexMatches.push({ ...item, score: sc });
    }
    indexMatches.sort((a, b) => b.score - a.score);
  }

  // 5. Vol. I Articles, Acronyms & Glossary
  const vol1Matches = vol1Index
    .filter((a) => a.title.toLowerCase().includes(q) || a.text.toLowerCase().includes(q))
    .slice(0, 8);

  const termMatches = [];
  for (const [k, v] of Object.entries(acronymsDB)) {
    if (k.toLowerCase() === q || k.toLowerCase().includes(q) || v.toLowerCase().includes(q)) {
      termMatches.push({ term: k, def: v, type: "Acronym" });
      if (termMatches.length >= 6) break;
    }
  }
  for (const [k, v] of Object.entries(glossaryDB)) {
    if (k.toLowerCase().includes(q)) {
      termMatches.push({ term: k, def: v, type: "Glossary" });
      if (termMatches.length >= 10) break;
    }
  }

  return {
    mainSignals: mainSignals.slice(0, 18),
    actionSignals: actionSignals.slice(0, 18),
    matchedTables: matchedTables.slice(0, 8),
    indexMatches: indexMatches.slice(0, 12),
    vol1Matches,
    termMatches
  };
}

function renderSearchBundle() {
  const box = document.getElementById("search-results");
  const subtabs = document.getElementById("search-subtabs");
  if (!box || !subtabs) return;

  if (!lastSearchBundle) {
    subtabs.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  const { mainSignals, actionSignals, matchedTables, indexMatches, vol1Matches, termMatches } = lastSearchBundle;
  const sigCnt = mainSignals.length + indexMatches.length;
  const actCnt = actionSignals.length;
  const tblCnt = matchedTables.length;
  const vol1Cnt = vol1Matches.length + termMatches.length;
  const allCnt = sigCnt + actCnt + tblCnt + vol1Cnt;

  subtabs.classList.remove("hidden");
  const setCnt = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
  setCnt("cnt-all", allCnt);
  setCnt("cnt-signals", sigCnt);
  setCnt("cnt-actions", actCnt);
  setCnt("cnt-tables", tblCnt);
  setCnt("cnt-vol1", vol1Cnt);

  let html = "";
  const show = (cat) => activeFilter === "all" || activeFilter === cat;

  // SECTION 1: MAIN SIGNALS
  if (show("signals") && mainSignals.length) {
    html += `<details class="cat-section" open>
      <summary>📡 Main Tactical Signals (${mainSignals.length})</summary>
      <div class="cat-body">
        ${mainSignals.map((m, idx) => `
          <div class="result-item ${idx === 0 ? "highlight-card" : ""}">
            <div class="result-main">
              <strong style="font-size:1.05rem; color:var(--accent);">${escapeHTML(m.code)}</strong>
              <small class="muted">(${escapeHTML(m.chapter)})</small><br>
              ${escapeHTML(m.meaning)}
            </div>
            <div class="result-actions">
              <button type="button" class="btn-sm" data-build-code="${escapeHTML(m.baseCode)}">🔧 Build</button>
              <button type="button" class="btn-sm btn-secondary" data-decode-code="${escapeHTML(m.code)}">▶ Decode</button>
            </div>
          </div>
        `).join("")}
      </div>
    </details>`;
  }

  // SECTION 2: ACTION TABLES
  if (show("actions") && actionSignals.length) {
    html += `<details class="cat-section" open>
      <summary>⚡ Action Tables — ASW / AAW / Surface / Torpedo / Towing (${actionSignals.length})</summary>
      <div class="table-wrap">
        <table class="mtp-table">
          <thead><tr><th>Code</th><th>Table</th><th>Meaning</th><th>Actions</th></tr></thead>
          <tbody>
            ${actionSignals.map((a) => `
              <tr>
                <td class="code-cell">${escapeHTML(a.code)}</td>
                <td><small class="muted">${escapeHTML(a.chapter)}</small></td>
                <td>${escapeHTML(a.meaning)}</td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn-sm" data-build-code="${escapeHTML(a.baseCode)}">🔧 Build</button>
                  <button type="button" class="btn-sm btn-secondary" data-decode-code="${escapeHTML(a.code)}">▶</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </details>`;
  }

  // SECTION 3: SUPPLEMENTARY TABLES (A–Z)
  if (show("tables") && matchedTables.length) {
    html += `<details class="cat-section" open>
      <summary>📋 Related Supplementary Tables — Chapter 34 (${matchedTables.length})</summary>
      <div class="cat-body">
        ${matchedTables.map((t) => `
          <div class="table-card">
            <div class="table-card-head">
              <div>
                <strong style="color:var(--accent);">Table ${escapeHTML(t.letter)} — ${escapeHTML(t.title)}</strong>
                <small class="muted">(${escapeHTML(t.reason)} • Total ${t.totalCount})</small>
              </div>
            </div>
            <div class="table-wrap">
              <table class="mtp-table">
                <thead><tr><th>Code</th><th>Description</th><th>Action</th></tr></thead>
                <tbody>
                  ${t.items.map(([num, desc]) => {
                    const code = `${num}${t.letter}`;
                    return `<tr>
                      <td class="code-cell">${escapeHTML(code)}</td>
                      <td>${escapeHTML(desc)}</td>
                      <td style="white-space:nowrap;">
                        <button type="button" class="btn-sm btn-secondary" data-decode-code="${escapeHTML(code)}">▶ Decode</button>
                      </td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `).join("")}
      </div>
    </details>`;
  }

  // SECTION 4: OFFICIAL VOL. II SIGNAL INDEX
  if (show("signals") && indexMatches.length) {
    html += `<details class="cat-section" ${mainSignals.length === 0 ? "open" : ""}>
      <summary>📑 Vol. II Official Signal Index (${indexMatches.length})</summary>
      <div class="cat-body">
        ${indexMatches.map((im) => `
          <div class="result-item">
            <div class="result-main">
              <strong style="color:var(--accent);">${escapeHTML(im.signal)}</strong>
              <small class="muted">(Page ${escapeHTML(im.page)})</small><br>
              ${escapeHTML(im.phrase)}
            </div>
            <div class="result-actions">
              <button type="button" class="btn-sm" data-build-code="${escapeHTML(im.signal)}">🔧 Build</button>
              <button type="button" class="btn-sm btn-secondary" data-decode-code="${escapeHTML(im.signal)}">▶ Decode</button>
            </div>
          </div>
        `).join("")}
      </div>
    </details>`;
  }

  // SECTION 5: VOL. I PROCEDURES & TERMS
  if (show("vol1") && (vol1Matches.length || termMatches.length)) {
    html += `<details class="cat-section" ${activeFilter === "vol1" ? "open" : ""}>
      <summary>📘 Vol. I Procedures, Acronyms &amp; Glossary (${vol1Cnt})</summary>
      <div class="cat-body">
        ${vol1Matches.map((v) => `
          <div class="result-item">
            <div class="result-main">
              <strong>${escapeHTML(v.title)}</strong> <small class="muted">(Page ${escapeHTML(v.page)})</small><br>
              <small>${escapeHTML(v.text.slice(0, 280))}...</small>
            </div>
          </div>
        `).join("")}
        ${termMatches.map((t) => `
          <div class="result-item">
            <div class="result-main">
              <strong style="color:var(--accent);">${escapeHTML(t.term)}</strong> <small class="muted">(${escapeHTML(t.type)})</small><br>
              <small>${escapeHTML(t.def)}</small>
            </div>
          </div>
        `).join("")}
      </div>
    </details>`;
  }

  box.innerHTML = html || `<p class="muted">No matching signals, tables, or procedures found in this category.</p>`;

  box.querySelectorAll("[data-build-code]").forEach((btn) => {
    btn.addEventListener("click", () => window.openBuilder(btn.dataset.buildCode));
  });
  box.querySelectorAll("[data-decode-code]").forEach((btn) => {
    btn.addEventListener("click", () => window.selectSignal(btn.dataset.decodeCode));
  });
}

function runEncodeSearch() {
  const inputEl = document.getElementById("search-input");
  if (!inputEl) return;
  const q = inputEl.value.trim();
  if (q.length < 2) {
    lastSearchBundle = null;
    renderSearchBundle();
    return;
  }
  lastSearchBundle = smartSearchBundle(q);
  renderSearchBundle();
}

onEl("search-input", "input", runEncodeSearch);
onEl("encode-btn", "click", runEncodeSearch);
onEl("search-input", "keypress", (e) => { if (e.key === "Enter") runEncodeSearch(); });

document.querySelectorAll(".encode-chip").forEach((c) => {
  c.addEventListener("click", () => {
    const inp = document.getElementById("search-input");
    if (inp) inp.value = c.dataset.text;
    activeFilter = "all";
    document.querySelectorAll(".subtab").forEach((s) => s.classList.toggle("active", s.dataset.filter === "all"));
    runEncodeSearch();
  });
});

document.querySelectorAll(".subtab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".subtab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter || "all";
    renderSearchBundle();
  });
});

// ==========================================
// TAB 4: OFFLINE JSON DATABASE IMPORT (v1/v2/v3)
// ==========================================
onEl("btn-import-json", "click", async () => {
  const fileInput = document.getElementById("json-file");
  const file = fileInput?.files?.[0];
  if (!file) return alert("Please select mtp_database_v3.json first.");

  const statusEl = document.getElementById("import-status");
  if (statusEl) statusEl.textContent = "Loading offline database...";

  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (data.signals) {
      signalsDB = { ...CORE_SIGNALS, ...data.signals };
      await saveToDB("signals", signalsDB);
    }
    if (Array.isArray(data.vol1)) {
      vol1Index = data.vol1;
      await saveToDB("vol1", vol1Index);
    }
    if (Array.isArray(data.signal_index)) {
      signalIndexDB = data.signal_index;
      await saveToDB("signal_index", signalIndexDB);
    }
    if (data.tables && typeof data.tables === "object") {
      tablesDB = data.tables;
      await saveToDB("tables", tablesDB);
    }
    if (data.special_tables && typeof data.special_tables === "object") {
      specialTablesDB = data.special_tables;
      await saveToDB("special_tables", specialTablesDB);
    }
    if (data.acronyms && typeof data.acronyms === "object") {
      acronymsDB = data.acronyms;
      await saveToDB("acronyms", acronymsDB);
    }
    if (data.glossary && typeof data.glossary === "object") {
      glossaryDB = data.glossary;
      await saveToDB("glossary", glossaryDB);
    }

    updateStatusBadge();
    populateTableDropdown();
    if (statusEl) {
      statusEl.textContent = `Success! Loaded ${Object.keys(signalsDB).length} signals, ${Object.keys(tablesDB).length} tables, ${signalIndexDB.length} index entries & ${vol1Index.length} Vol. I articles offline.`;
    }
  } catch (err) {
    console.error(err);
    if (statusEl) statusEl.textContent = "Error: Invalid JSON file.";
  }
});

onEl("btn-clear-db", "click", async () => {
  try {
    await Promise.all([
      saveToDB("signals", null),
      saveToDB("vol1", null),
      saveToDB("signal_index", null),
      saveToDB("tables", null),
      saveToDB("special_tables", null),
      saveToDB("acronyms", null),
      saveToDB("glossary", null)
    ]);
  } catch (e) {}
  signalsDB = { ...CORE_SIGNALS };
  vol1Index = [];
  signalIndexDB = [];
  tablesDB = {};
  specialTablesDB = {};
  acronymsDB = {};
  glossaryDB = {};
  updateStatusBadge();
  populateTableDropdown();
  const statusEl = document.getElementById("import-status");
  if (statusEl) statusEl.textContent = "Offline database cleared.";
});

init();
