const PHONETIC = {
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

const SPECIAL_PENNANTS = [
  "PREP", "INT", "NEGAT", "EMERG", "FORM", "STATION", "TURN", "CORPEN",
  "SPEED", "SCREEN", "PORT", "STBD", "ANS", "DESIG", "CODE", "1ST", "2ND", "3RD", "4TH"
];

function getFlagSVG(symbol) {
  const s = String(symbol || "").toUpperCase();
  const W = 54, H = 36;
  let inner = `<rect width="${W}" height="${H}" fill="#2b2d42" stroke="#fff" stroke-width="1"/>
               <text x="27" y="23" font-size="11" font-weight="bold" fill="#fff" text-anchor="middle">${s}</text>`;

  const patterns = {
    A: `<rect width="27" height="36" fill="#fff"/><polygon points="27,0 54,0 44,18 54,36 27,36" fill="#0038a8"/>`,
    B: `<polygon points="0,0 54,0 44,18 54,36 0,36" fill="#d90429"/>`,
    C: `<rect width="54" height="7.2" y="0" fill="#0038a8"/><rect width="54" height="7.2" y="7.2" fill="#fff"/><rect width="54" height="7.2" y="14.4" fill="#d90429"/><rect width="54" height="7.2" y="21.6" fill="#fff"/><rect width="54" height="7.2" y="28.8" fill="#0038a8"/>`,
    D: `<rect width="54" height="9" y="0" fill="#ffd60a"/><rect width="54" height="18" y="9" fill="#0038a8"/><rect width="54" height="9" y="27" fill="#ffd60a"/>`,
    E: `<rect width="54" height="18" y="0" fill="#0038a8"/><rect width="54" height="18" y="18" fill="#d90429"/>`,
    F: `<rect width="54" height="36" fill="#fff"/><polygon points="27,2 52,18 27,34 2,18" fill="#d90429"/>`,
    G: `<rect width="9" height="36" x="0" fill="#ffd60a"/><rect width="9" height="36" x="9" fill="#0038a8"/><rect width="9" height="36" x="18" fill="#ffd60a"/><rect width="9" height="36" x="27" fill="#0038a8"/><rect width="9" height="36" x="36" fill="#ffd60a"/><rect width="9" height="36" x="45" fill="#0038a8"/>`,
    H: `<rect width="27" height="36" x="0" fill="#fff"/><rect width="27" height="36" x="27" fill="#d90429"/>`,
    I: `<rect width="54" height="36" fill="#ffd60a"/><circle cx="27" cy="18" r="10" fill="#000"/>`,
    J: `<rect width="54" height="12" y="0" fill="#0038a8"/><rect width="54" height="12" y="12" fill="#fff"/><rect width="54" height="12" y="24" fill="#0038a8"/>`,
    K: `<rect width="27" height="36" x="0" fill="#ffd60a"/><rect width="27" height="36" x="27" fill="#0038a8"/>`,
    L: `<rect width="27" height="18" x="0" y="0" fill="#ffd60a"/><rect width="27" height="18" x="27" y="0" fill="#000"/><rect width="27" height="18" x="0" y="18" fill="#000"/><rect width="27" height="18" x="27" y="18" fill="#ffd60a"/>`,
    M: `<rect width="54" height="36" fill="#0038a8"/><line x1="0" y1="0" x2="54" y2="36" stroke="#fff" stroke-width="7"/><line x1="54" y1="0" x2="0" y2="36" stroke="#fff" stroke-width="7"/>`,
    N: `<rect width="54" height="36" fill="#fff"/><rect width="13.5" height="9" x="0" y="0" fill="#0038a8"/><rect width="13.5" height="9" x="27" y="0" fill="#0038a8"/><rect width="13.5" height="9" x="13.5" y="9" fill="#0038a8"/><rect width="13.5" height="9" x="40.5" y="9" fill="#0038a8"/><rect width="13.5" height="9" x="0" y="18" fill="#0038a8"/><rect width="13.5" height="9" x="27" y="18" fill="#0038a8"/><rect width="13.5" height="9" x="13.5" y="27" fill="#0038a8"/><rect width="13.5" height="9" x="40.5" y="27" fill="#0038a8"/>`,
    O: `<polygon points="0,0 54,0 54,36" fill="#d90429"/><polygon points="0,0 0,36 54,36" fill="#ffd60a"/>`,
    P: `<rect width="54" height="36" fill="#0038a8"/><rect width="24" height="16" x="15" y="10" fill="#fff"/>`,
    Q: `<rect width="54" height="36" fill="#ffd60a"/>`,
    R: `<rect width="54" height="36" fill="#d90429"/><rect width="54" height="8" y="14" fill="#ffd60a"/><rect width="8" height="36" x="23" fill="#ffd60a"/>`,
    S: `<rect width="54" height="36" fill="#fff"/><rect width="22" height="16" x="16" y="10" fill="#0038a8"/>`,
    T: `<rect width="18" height="36" x="0" fill="#d90429"/><rect width="18" height="36" x="18" fill="#fff"/><rect width="18" height="36" x="36" fill="#0038a8"/>`,
    U: `<rect width="27" height="18" x="0" y="0" fill="#d90429"/><rect width="27" height="18" x="27" y="0" fill="#fff"/><rect width="27" height="18" x="0" y="18" fill="#fff"/><rect width="27" height="18" x="27" y="18" fill="#d90429"/>`,
    V: `<rect width="54" height="36" fill="#fff"/><line x1="0" y1="0" x2="54" y2="36" stroke="#d90429" stroke-width="7"/><line x1="54" y1="0" x2="0" y2="36" stroke="#d90429" stroke-width="7"/>`,
    W: `<rect width="54" height="36" fill="#0038a8"/><rect width="34" height="22" x="10" y="7" fill="#fff"/><rect width="16" height="10" x="19" y="13" fill="#d90429"/>`,
    X: `<rect width="54" height="36" fill="#fff"/><rect width="54" height="8" y="14" fill="#0038a8"/><rect width="8" height="36" x="23" fill="#0038a8"/>`,
    Y: `<rect width="54" height="36" fill="#ffd60a"/><line x1="0" y1="12" x2="18" y2="0" stroke="#d90429" stroke-width="6"/><line x1="0" y1="30" x2="45" y2="0" stroke="#d90429" stroke-width="6"/><line x1="15" y1="36" x2="54" y2="10" stroke="#d90429" stroke-width="6"/><line x1="42" y1="36" x2="54" y2="28" stroke="#d90429" stroke-width="6"/>`,
    Z: `<polygon points="0,0 54,0 27,18" fill="#ffd60a"/><polygon points="54,0 54,36 27,18" fill="#0038a8"/><polygon points="54,36 0,36 27,18" fill="#d90429"/><polygon points="0,36 0,0 27,18" fill="#000"/>`,
    "1": `<rect width="54" height="12" y="0" fill="#d90429"/><rect width="54" height="12" y="12" fill="#ffd60a"/><rect width="54" height="12" y="24" fill="#d90429"/>`,
    "2": `<rect width="54" height="12" y="0" fill="#ffd60a"/><rect width="54" height="12" y="12" fill="#d90429"/><rect width="54" height="12" y="24" fill="#ffd60a"/>`,
    "3": `<rect width="54" height="12" y="0" fill="#0038a8"/><rect width="54" height="12" y="12" fill="#d90429"/><rect width="54" height="12" y="24" fill="#0038a8"/>`,
    "4": `<rect width="54" height="36" fill="#d90429"/><line x1="0" y1="0" x2="54" y2="36" stroke="#fff" stroke-width="6"/><line x1="54" y1="0" x2="0" y2="36" stroke="#fff" stroke-width="6"/>`,
    "5": `<rect width="54" height="36" fill="#ffd60a"/><line x1="0" y1="0" x2="54" y2="36" stroke="#0038a8" stroke-width="6"/><line x1="54" y1="0" x2="0" y2="36" stroke="#0038a8" stroke-width="6"/>`,
    "6": `<rect width="54" height="36" fill="#fff"/><line x1="0" y1="36" x2="54" y2="0" stroke="#0038a8" stroke-width="8"/>`,
    "7": `<rect width="18" height="36" x="0" fill="#d90429"/><rect width="18" height="36" x="18" fill="#fff"/><rect width="18" height="36" x="36" fill="#d90429"/>`,
    "8": `<rect width="18" height="36" x="0" fill="#ffd60a"/><rect width="18" height="36" x="18" fill="#0038a8"/><rect width="18" height="36" x="36" fill="#ffd60a"/>`,
    "9": `<rect width="18" height="36" x="0" fill="#0038a8"/><rect width="18" height="36" x="18" fill="#fff"/><rect width="18" height="36" x="36" fill="#0038a8"/>`,
    "0": `<rect width="54" height="36" fill="#fff"/><circle cx="15" cy="10" r="3" fill="#0038a8"/><circle cx="39" cy="10" r="3" fill="#0038a8"/><circle cx="27" cy="18" r="3" fill="#0038a8"/><circle cx="15" cy="26" r="3" fill="#0038a8"/><circle cx="39" cy="26" r="3" fill="#0038a8"/>`
  };

  if (patterns[s]) {
    inner = patterns[s] + `<rect width="${W}" height="${H}" fill="none" stroke="#888" stroke-width="1"/>`;
  } else if (SPECIAL_PENNANTS.includes(s)) {
    inner = `<polygon points="0,0 54,10 54,26 0,36" fill="#1d3557" stroke="#5bc0be" stroke-width="1.5"/>
             <text x="23" y="22" font-size="9.5" font-weight="bold" fill="#fff" text-anchor="middle">${s}</text>`;
  }

  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>`;
}

function buildHoistSymbols(rawSignal, useSubstitutes = false) {
  let clean = String(rawSignal || "").toUpperCase().trim();
  clean = clean.replace(/\bFLAG\s*([A-Z0-9])\b/g, "$1");
  const tokens = clean.split(/(\s+|-|\/)/).filter(t => t.trim() !== "");
  const items = [];
  const seenInHoist = [];

  for (const tok of tokens) {
    if (tok === "-" || tok === "/") {
      items.push({ type: "TACK" });
      continue;
    }
    if (SPECIAL_PENNANTS.includes(tok)) {
      items.push({ type: "FLAG", symbol: tok, name: tok, morse: "Pennant" });
      seenInHoist.push(tok);
    } else {
      for (const ch of tok) {
        if (!/[A-Z0-9]/.test(ch)) continue;
        let sym = ch;
        let note = "";
        if (useSubstitutes) {
          const idx = seenInHoist.indexOf(ch);
          if (idx !== -1 && idx < 4) {
            sym = ["1ST", "2ND", "3RD", "4TH"][idx];
            note = `(Repeats ${ch})`;
          }
        }
        seenInHoist.push(ch);
        const info = PHONETIC[ch] || [ch, ""];
        items.push({ type: "FLAG", symbol: sym, name: `${info[0]} ${note}`.trim(), morse: info[1] });
      }
    }
  }
  return items;
}
