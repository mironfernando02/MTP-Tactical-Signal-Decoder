const GOVERNING_PENNANTS = {
  PREP: "Prepare to",
  INT: "Question / Inquiry:",
  NEGAT: "Do not / Cease:",
  EMERG: "EMERGENCY (Act immediately):"
};

const GOVERNING_GROUPS = {
  BA: "Action is being carried out (or I am)",
  BB: "Action is completed (or I have)",
  BC: "I recommend",
  BD: "Report time when you will be ready to",
  BE: "Report when ready to",
  BF: "Ready to",
  BG: "My present intention is to",
  BH: "Request permission to",
  BI: "Action is not being carried out (or I am not)",
  BJ: "If you desire,",
  BK: "When you desire,",
  BL: "When ready,",
  BM: "Enemy/opponent is (or I am being)",
  BN: "When able,",
  BT: "All following signals governed by time/execute:",
  BU: "Unable to",
  BV: "Supplementary Table:",
  BX: "[End of governed series]",
  BY: "Report when action completed:",
  BZ: "Well done."
};

function parseSignal(rawInput, signalsDB, vol1Refs) {
  const input = rawInput.trim().toUpperCase().replace(/\s+/g, " ");
  if (!input) return null;

  const breakdown = [];
  const sentenceParts = [];
  const matchedVol1 = [];

  // 1. Special Maneuvering Patterns (TURN, CORPEN, SPEED, SCREEN)
  const turnMatch = input.match(/^(?:(PREP|INT|NEGAT|EMERG)\s+)?TURN\s+(PORT|STBD)\s+(\d{1,3})(?:\s+ANS)?$/);
  if (turnMatch) {
    const gov = turnMatch[1] ? GOVERNING_PENNANTS[turnMatch[1]] + " " : "";
    const dir = turnMatch[2] === "PORT" ? "port" : "starboard";
    const num = turnMatch[3];
    const hasAns = input.includes("ANS");
    const amount = num.length === 3 ? `to true course ${num}°` : `${parseInt(num) * 10 + (hasAns ? 5 : 0)}°`;
    if (turnMatch[1]) breakdown.push({ code: turnMatch[1], desc: GOVERNING_PENNANTS[turnMatch[1]] });
    breakdown.push({ code: "TURN", desc: "Turn together" });
    breakdown.push({ code: turnMatch[2], desc: `Direction: ${dir}` });
    breakdown.push({ code: num + (hasAns ? " ANS" : ""), desc: amount });
    checkVol1("TURN", vol1Refs, matchedVol1);
    return { fullMeaning: `${gov}Turn together to ${dir} ${amount}.`, breakdown, vol1: matchedVol1 };
  }

  const corpenWheel = input.match(/^(?:(PREP|INT|NEGAT|EMERG)\s+)?CORPEN\s+(PORT|STBD)\s+(\d{1,3})(?:\s+ANS)?$/);
  if (corpenWheel) {
    const gov = corpenWheel[1] ? GOVERNING_PENNANTS[corpenWheel[1]] + " " : "";
    const dir = corpenWheel[2] === "PORT" ? "port" : "starboard";
    const num = corpenWheel[3];
    const hasAns = input.includes("ANS");
    const amount = num.length === 3 ? `to true course ${num}°` : `${parseInt(num) * 10 + (hasAns ? 5 : 0)}°`;
    if (corpenWheel[1]) breakdown.push({ code: corpenWheel[1], desc: GOVERNING_PENNANTS[corpenWheel[1]] });
    breakdown.push({ code: "CORPEN", desc: "Alter course by wheeling" });
    breakdown.push({ code: corpenWheel[2], desc: `Direction: ${dir}` });
    breakdown.push({ code: num + (hasAns ? " ANS" : ""), desc: amount });
    checkVol1("CORPEN", vol1Refs, matchedVol1);
    return { fullMeaning: `${gov}Alter course by wheeling to ${dir} ${amount}.`, breakdown, vol1: matchedVol1 };
  }

  const speedMatch = input.match(/^(?:(PREP|INT|NEGAT)\s+)?SPEED(?:\s+H)?\s+(\d{1,2})(?:\s+ANS(?:\s+(\d))?)?$/);
  if (speedMatch) {
    const gov = speedMatch[1] ? GOVERNING_PENNANTS[speedMatch[1]] + " " : "";
    let kts = speedMatch[2];
    if (input.includes("ANS")) kts += speedMatch[3] ? `.${speedMatch[3]}` : ".5";
    const isH = input.includes("SPEED H");
    const msg = isH ? `${gov}Proceed at speed ${kts} knots.` : `${gov}Guide proceed at speed ${kts} knots; other ships maintain station.`;
    breakdown.push({ code: isH ? "SPEED H" : "SPEED", desc: isH ? "Proceed at speed" : "Guide proceed at speed" });
    breakdown.push({ code: kts + " kt", desc: `${kts} knots` });
    return { fullMeaning: msg, breakdown, vol1: matchedVol1 };
  }

  // 2. General Token-by-Token Smart Parser
  const parts = input.split(/[\s-]+/).filter(Boolean);
  let i = 0;

  while (i < parts.length) {
    const tok = parts[i];

    // Governing Pennants
    if (GOVERNING_PENNANTS[tok]) {
      if (tok === "EMERG" && i + 1 < parts.length) {
        const nextTok = parts[i + 1];
        const emKey = `EMERG ${nextTok[0]}`;
        if (signalsDB[emKey]) {
          const entry = signalsDB[emKey];
          let text = entry.meaning;
          breakdown.push({ code: emKey, desc: entry.meaning });
          if (nextTok.length > 1 && entry.suffixes?.[nextTok.slice(1)]) {
            const suf = entry.suffixes[nextTok.slice(1)];
            text = text.includes("____") ? text.replace("____", suf) : `${text} (${suf})`;
            breakdown.push({ code: nextTok.slice(1), desc: suf });
          }
          sentenceParts.push(`EMERGENCY: ${text}`);
          i += 2;
          continue;
        }
      }
      sentenceParts.push(GOVERNING_PENNANTS[tok]);
      breakdown.push({ code: tok, desc: GOVERNING_PENNANTS[tok] });
      i++;
      continue;
    }

    // Governing Groups (BA - BZ)
    if (GOVERNING_GROUPS[tok]) {
      if (tok !== "BX") sentenceParts.push(GOVERNING_GROUPS[tok]);
      breakdown.push({ code: tok, desc: GOVERNING_GROUPS[tok] });
      i++;
      continue;
    }

    // Time Indicator (e.g. T1845)
    if (/^T\d{2,4}[A-Z]?$/.test(tok)) {
      const t = tok.slice(1);
      const desc = `at time ${t.length === 2 ? t + "00" : t}`;
      sentenceParts.push(desc);
      breakdown.push({ code: tok, desc: `Time indicator: ${desc}` });
      i++;
      continue;
    }

    // DESIG (Plain Text)
    if (tok === "DESIG" && i + 1 < parts.length) {
      const literal = parts[i + 1];
      sentenceParts.push(`"${literal}"`);
      breakdown.push({ code: `DESIG ${literal}`, desc: `Plain text: ${literal}` });
      i += 2;
      continue;
    }

    // Two-word signals (e.g. FORM 3, STATION X, CORPEN N, G FORM)
    if (i + 1 < parts.length) {
      const twoWord = `${tok} ${parts[i + 1]}`;
      if (signalsDB[twoWord]) {
        const entry = signalsDB[twoWord];
        sentenceParts.push(entry.meaning);
        breakdown.push({ code: twoWord, desc: entry.meaning });
        checkVol1(tok, vol1Refs, matchedVol1);
        checkVol1(parts[i + 1], vol1Refs, matchedVol1);
        i += 2;
        continue;
      }
    }

    // Standard Signal Match (e.g. RS8, AD5, TA36, ED18, RE20, O, 5)
    if (signalsDB[tok]) {
      const entry = signalsDB[tok];
      let meaningText = entry.meaning;
      breakdown.push({ code: tok, desc: entry.meaning });
      let consumed = 1;
      const extraDetails = [];

      while (i + consumed < parts.length) {
        const next = parts[i + consumed];
        if (GOVERNING_GROUPS[next] || GOVERNING_PENNANTS[next] || signalsDB[next] || next === "DESIG") break;

        // Combined suffix like "13P", "8A", "3A"
        const combo = next.match(/^(\d{1,2})([A-Z])$/);
        if (combo) {
          const valA = entry.lists?.A?.[combo[1]] || entry.suffixes?.[combo[1]];
          const valB = entry.lists?.B?.[combo[2]] || entry.suffixes?.[combo[2]];
          if (valA || valB) {
            if (valA) {
              meaningText = meaningText.includes("____") ? meaningText.replace("____", valA) : meaningText;
              if (!entry.meaning.includes("____")) extraDetails.push(valA);
            }
            if (valB) {
              meaningText = meaningText.includes("____") ? meaningText.replace("____", valB) : meaningText;
              if (!entry.meaning.includes("____")) extraDetails.push(valB);
            }
            breakdown.push({ code: next, desc: [valA, valB].filter(Boolean).join(" | ") });
            consumed++;
            continue;
          }
        }

        // Single suffix match
        if (entry.suffixes && entry.suffixes[next]) {
          const sVal = entry.suffixes[next];
          if (meaningText.includes("____")) {
            meaningText = meaningText.replace("____", sVal);
          } else {
            extraDetails.push(sVal);
          }
          breakdown.push({ code: next, desc: sVal });
          consumed++;
          continue;
        }

        // PORT / STBD
        if (next === "PORT" || next === "STBD") {
          extraDetails.push(`${next} side`);
          breakdown.push({ code: next, desc: `${next} side` });
          consumed++;
          continue;
        }
        break;
      }

      if (extraDetails.length > 0) {
        meaningText += ` (${extraDetails.join(", ")})`;
      }

      sentenceParts.push(meaningText);
      checkVol1(tok, vol1Refs, matchedVol1);
      checkVol1(tok.slice(0, 2), vol1Refs, matchedVol1);
      i += consumed;
      continue;
    }

    // Fallback for bearings, ranges, numbers
    if (/^\d{3}$/.test(tok)) {
      sentenceParts.push(`bearing ${tok}°`);
      breakdown.push({ code: tok, desc: `True bearing / course: ${tok}°` });
    } else if (/^\d{1,2}$/.test(tok)) {
      sentenceParts.push(`value/range ${tok}`);
      breakdown.push({ code: tok, desc: `Numeral parameter: ${tok}` });
    } else {
      sentenceParts.push(tok);
      breakdown.push({ code: tok, desc: "Unrecognized code / Call Sign" });
    }
    i++;
  }

  return {
    fullMeaning: sentenceParts.join(" ").replace(/\s+/g, " ").trim(),
    breakdown,
    vol1: matchedVol1
  };
}

function checkVol1(key, vol1Refs, targetArr) {
  if (vol1Refs[key] && !targetArr.includes(vol1Refs[key])) {
    targetArr.push(vol1Refs[key]);
  }
}
