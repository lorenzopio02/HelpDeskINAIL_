/* Controlli sui dati scritti a mano — stesse regole del programma del PC (controlli.py e helpdesk.py):
   1) IMEI con cifra di controllo, numeri di serie con spazi / caratteri strani / 0 e O;
   2) «Questa persona è già in lista?» quando si scrive un nome che somiglia a uno già presente.
   Niente di quello che c'è qui scrive nei dati: propone soltanto, e decide chi usa l'app. */
(function () {
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const key = s => String(s || "").trim().split(/\s+/).join(" ").toLowerCase();

  /* ---------------- IMEI ---------------- */
  const LETTERA_CIFRA = { O: "0", o: "0", I: "1", l: "1", i: "1" };
  function luhnOk(c) {
    if (!c || !/^\d+$/.test(c)) return false;
    let s = 0;
    [...c].reverse().forEach((ch, pos) => { let d = +ch; if (pos % 2 === 1) { d *= 2; if (d > 9) d -= 9; } s += d; });
    return s % 10 === 0;
  }
  const imeiValido = c => (c.length === 15 && luhnOk(c)) || (c.length === 16 && luhnOk(c.slice(0, 15)));
  function cifraDiControllo(q) { for (let c = 0; c < 10; c++) if (luhnOk(q + c)) return String(c); return ""; }
  function separaImei(t) {
    t = String(t || "").trim();
    if (!t) return [];
    let parti = t.split(/[\/,;]/).map(p => p.trim()).filter(Boolean);
    if (parti.length === 1 && /\s/.test(parti[0])) {
      const lunghi = parti[0].split(/\s+/).filter(b => b.length >= 14);
      if (lunghi.length >= 2) parti = lunghi;
    }
    return parti;
  }
  function esaminaUnImei(testo) {
    const problemi = [], grezzo = testo.trim(), pulito = grezzo.replace(/[\s\-.]/g, "");
    if (/[\s\-.]/.test(grezzo)) problemi.push("ci sono spazi o trattini: l'IMEI è fatto solo di cifre");
    let corretto = pulito;
    if (!/^\d*$/.test(pulito) || !pulito) {
      const sost = [...pulito].map(c => LETTERA_CIFRA[c] || c).join("");
      if (/^\d+$/.test(sost)) { problemi.push("ci sono lettere al posto delle cifre (la O per lo zero, la I o la l per l'uno)"); corretto = sost; }
      else { problemi.push("contiene lettere o simboli: l'IMEI ha solo cifre"); return [problemi, null]; }
    }
    const n = corretto.length;
    if (n === 14) { problemi.push(`ha 14 cifre: ne manca una (di solito l'ultima, che sarebbe ${cifraDiControllo(corretto)})`); return [problemi, null]; }
    if (n === 16) {
      if (!luhnOk(corretto.slice(0, 15))) { problemi.push("le prime 15 cifre non superano il controllo dell'IMEI: controlla le cifre"); return [problemi, null]; }
      return [problemi, corretto !== grezzo ? corretto : null];
    }
    if (n !== 15) { problemi.push(`ha ${n} cifre: l'IMEI ne ha 15`); return [problemi, null]; }
    if (!luhnOk(corretto)) { problemi.push("la cifra finale di controllo non torna: c'è una cifra sbagliata o invertita"); return [problemi, null]; }
    return [problemi, corretto !== grezzo ? corretto : null];
  }
  function esaminaImei(testo) {
    testo = String(testo || "").trim();
    if (!testo) return { ok: true, problemi: [], corretto: null };
    const parti = separaImei(testo), problemi = [], corretti = [];
    let sistemabile = true;
    for (const p of parti) {
      const [pr, c] = esaminaUnImei(p), et = parti.length > 1 ? p + ": " : "";
      pr.forEach(x => problemi.push(et + x));
      if (c) corretti.push(c);
      else if (pr.length) { sistemabile = false; corretti.push(p); }
      else corretti.push(p.replace(/[\s\-.]/g, ""));
    }
    let corretto = null;
    if (problemi.length && sistemabile) {
      const c = corretti.join(" / ");
      if (corretti.every(imeiValido) && c !== testo) corretto = c;
    }
    return { ok: !problemi.length, problemi, corretto };
  }

  /* ---------------- numeri di serie ---------------- */
  function esaminaSeriale(testo) {
    const grezzo = String(testo || "").trim();
    if (!grezzo) return { ok: true, problemi: [], corretto: null };
    const problemi = []; let corretto = grezzo;
    if (/\s/.test(grezzo)) { problemi.push("ci sono spazi dentro il numero"); corretto = corretto.replace(/\s+/g, ""); }
    const strani = [...new Set(corretto.match(/[^A-Za-z0-9\-_/.]/g) || [])].sort();
    if (strani.length) { problemi.push("ci sono caratteri strani: " + strani.join(" ")); corretto = corretto.replace(/[^A-Za-z0-9\-_/.]/g, ""); }
    if (/[a-z]/.test(corretto)) { problemi.push("è scritto con lettere minuscole (i seriali sono in maiuscolo)"); corretto = corretto.toUpperCase(); }
    const nucleo = corretto.includes("-") ? corretto.split("-").pop() : corretto;
    const lettere = [...nucleo].filter(c => /[A-Za-z]/.test(c)).length, cifre = [...nucleo].filter(c => /\d/.test(c)).length, tot = lettere + cifre;
    if (tot >= 6) {
      const testa = corretto.slice(0, corretto.length - nucleo.length);
      if (cifre / tot >= 0.85 && nucleo.includes("O")) { problemi.push("la lettera O dentro un numero: forse è uno zero"); corretto = testa + nucleo.replace(/O/g, "0"); }
      else if (lettere / tot >= 0.85 && nucleo.includes("0")) { problemi.push("uno zero dentro una parola: forse è la lettera O"); corretto = testa + nucleo.replace(/0/g, "O"); }
    }
    return { ok: !problemi.length, problemi, corretto: problemi.length && corretto !== grezzo ? corretto : null };
  }

  /* ---------------- nomi simili (stessa logica del PC: find_duplicate_users) ---------------- */
  function damerau(a, b) {
    if (a === b) return 0;
    let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i].concat(new Array(b.length).fill(0));
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  function typoKind(x, y) {
    if (x === y || Math.min(x.length, y.length) < 4) return null;
    if (x.length === y.length) {
      const diff = []; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) diff.push(i);
      if (diff.length === 2 && diff[1] === diff[0] + 1 && x[diff[0]] === y[diff[1]] && x[diff[1]] === y[diff[0]]) return x.length >= 4 ? "sure" : null;
      if (diff.length === 1) return x.length >= 7 && diff[0] < x.length - 1 ? "sure" : "maybe";
      return null;
    }
    if (Math.abs(x.length - y.length) === 1) {
      const [s, l] = x.length < y.length ? [x, y] : [y, x];
      for (let i = 0; i < l.length; i++) if (l.slice(0, i) + l.slice(i + 1) === s) return l.length >= 7 && i < l.length - 1 ? "sure" : "maybe";
    }
    return null;
  }
  /* parole di a che non stanno in b (con le ripetizioni) */
  function sottrai(a, b) { const r = b.slice(), out = []; for (const w of a) { const i = r.indexOf(w); if (i >= 0) r.splice(i, 1); else out.push(w); } return out; }
  /* due persone: «perché sembrano la stessa» e se è sicuro; null se non si somigliano */
  function simileTra(a, b) {
    const note = [], push = (t, ok) => note.push([t, ok]);
    const ma = key(a.matricola), mb = key(b.matricola);
    if (ma && ma === mb) push("stessa matricola", true);
    const wa = key(a.nome).split(" ").filter(Boolean), wb = key(b.nome).split(" ").filter(Boolean);
    if (wa.length >= 2 && wb.length >= 2) {
      const da = sottrai(wa, wb), db = sottrai(wb, wa), diverse = !!(ma && mb && ma !== mb);
      if (!da.length && !db.length) push(diverse ? "stesso nome e cognome ma matricola diversa: controlla" : "stesso nome e cognome", !diverse);
      else if (diverse) { /* due matricole diverse: persone diverse */ }
      else if (da.length === 1 && db.length === 1) {
        const x = da[0], y = db[0], k = typoKind(x, y);
        if (k === "sure") push("nome scritto quasi uguale", true);
        else if (k === "maybe" || (damerau(x, y) <= 3 && Math.min(x.length, y.length) >= 5 && x[0] === y[0])) push("nome simile: controlla", false);
      } else if (da.length + db.length === 1) push("un nome ha una parola in più: controlla", false);
    }
    if (!note.length) return null;
    const why = []; let sure = true;
    for (const [t, ok] of note) { if (!why.includes(t)) why.push(t); sure = sure && ok; }
    return { why: why.join("; "), sure };
  }
  /* le persone già in lista che sembrano quella appena scritta; prima le sicure, poi per cognome (A→Z) */
  function persone(users, nome, matricola) {
    const kc = key(nome); if (!kc) return [];
    const cand = { nome, matricola: matricola || "" }, out = [];
    for (const u of users || []) {
      if (key(u.nome) === kc) continue;                       /* è proprio lei */
      const r = simileTra(cand, u);
      if (r) out.push({ user: u, why: r.why, sure: r.sure });
    }
    out.sort((p, q) => (q.sure - p.sure) || String(p.user.ordine || p.user.nome).localeCompare(String(q.user.ordine || q.user.nome), "it"));
    return out;
  }


  /* ---------------- pagina «Controllo dati» (stesse regole del PC: controlli.controllo_dati) ---------------- */
  const RE_PC = /\b(pc|portatile|notebook|laptop|desktop|computer)\b/i, RE_TEL = /(cellulare|smartphone|iphone|telefonino|mobile)/i;
  const SEZIONI = [
    ["senza_pc", "Persone senza il seriale del PC", "Manca il seriale del PC (né nel campo «Seriale del PC» né tra gli apparecchi)."],
    ["senza_imei", "Hanno un cellulare ma manca l'IMEI", "Hanno un numero di cellulare o un apparecchio «cellulare» ma nessun IMEI scritto."],
    ["senza_stanza", "Persone senza stanza e postazione", "Non sono messe in nessuna stanza: la scrivania non si trova."],
    ["seriale_doppio", "Lo stesso seriale su più persone", "Lo stesso numero di serie è scritto su due o più persone: uno dei due è sbagliato."],
    ["imei_doppio", "Lo stesso IMEI su più persone", "Lo stesso IMEI è scritto su due o più persone: uno dei due è sbagliato."],
    ["codici_errati", "Seriali e IMEI da controllare", "Spazi, lettere al posto di cifre, cifra di controllo dell'IMEI che non torna."],
    ["senza_ticket", "Interventi senza numero di ticket", "Interventi in cui non c'è scritto il numero INC/RITM."],
    ["ticket_doppio", "Lo stesso ticket su più interventi", "Lo stesso numero INC è scritto su due o più interventi: se è lo stesso ticket conviene tenerne uno solo (aprilo e metti insieme i testi)."]
  ];
  const txt = v => String(v == null ? "" : v);
  const chiavePersona = u => txt(u.ordine || u.nome);
  const hasPc = u => !!txt(u.seriale_pc).trim() || (u.dotazione || []).some(r => RE_PC.test(txt(r.tipo)) && txt(r.seriale).trim());
  const numCell = t => { let c = txt(t).replace(/\D/g, ""); if (c.startsWith("39") && c.length > 10) c = c.slice(2); return (c.length === 9 || c.length === 10) && c.startsWith("3"); };
  const hasCell = u => numCell(u.telefono) || (u.dotazione || []).some(r => RE_TEL.test(txt(r.tipo)));
  const hasImei = u => !!txt(u.imei).trim() || (u.dotazione || []).some(r => RE_TEL.test(txt(r.tipo)) && txt(r.seriale).trim());
  /* utenti: [{rif, nome, ordine, seriale_pc, imei, telefono, dotazione}]; interventi: [{rif, data_ora, utente, ticket, richiesta}]; conStanza: Set di rif */
  function controlloDati(utenti, interventi, conStanza) {
    const persone = utenti.slice().sort((a, b) => chiavePersona(a).localeCompare(chiavePersona(b), "it") || txt(a.nome).localeCompare(txt(b.nome), "it"));
    const sez = {}; SEZIONI.forEach(([k]) => sez[k] = []);
    for (const u of persone) {
      const nome = txt(u.nome);
      if (!hasPc(u)) sez.senza_pc.push({ rif: u.rif, testo: nome, dett: "" });
      if (hasCell(u) && !hasImei(u)) sez.senza_imei.push({ rif: u.rif, testo: nome, dett: txt(u.telefono) });
      if (!conStanza.has(u.rif)) sez.senza_stanza.push({ rif: u.rif, testo: nome, dett: "" });
      const brutti = [];
      for (const [t, v, fn] of [["IMEI", u.imei, esaminaImei], ["Seriale del PC", u.seriale_pc, esaminaSeriale]]) {
        const e = fn(v); if (!e.ok) brutti.push(`${t} «${txt(v)}»: ${e.problemi.join("; ")}`);
      }
      if (brutti.length) sez.codici_errati.push({ rif: u.rif, testo: nome, dett: brutti.join(" — ") });
    }
    for (const [chiave, campo] of [["seriale_doppio", "seriale_pc"], ["imei_doppio", "imei"]]) {
      const gruppi = new Map();
      for (const u of persone) { const v = txt(u[campo]).replace(/[\s\-.]/g, "").toUpperCase(); if (v) { if (!gruppi.has(v)) gruppi.set(v, []); gruppi.get(v).push(u); } }
      const ordinati = [...gruppi.entries()].sort((x, y) => chiavePersona(x[1][0]).localeCompare(chiavePersona(y[1][0]), "it"));
      for (const [v, m] of ordinati) if (m.length > 1) sez[chiave].push({ rif: m[0].rif, testo: v, dett: m.map(x => txt(x.nome)).join(", ") });
    }
    const senza = interventi.filter(i => !txt(i.ticket).trim()).sort((a, b) => txt(b.data_ora).localeCompare(txt(a.data_ora)));
    for (const i of senza) sez.senza_ticket.push({ rif: i.rif, testo: `${txt(i.data_ora).slice(0, 16).replace("T", " ")} · ${txt(i.utente)}`, dett: txt(i.richiesta).split(/\s+/).join(" ").slice(0, 90) });
    const perTicket = new Map(), tokens = window.RAP ? window.RAP.ticketTokens : () => [];
    for (const i of interventi) for (const tok of tokens(i.ticket)) { if (!perTicket.has(tok)) perTicket.set(tok, []); perTicket.get(tok).push(i); }
    for (const tok of [...perTicket.keys()].sort()) {
      const membri = perTicket.get(tok).slice().sort((a, b) => txt(b.data_ora).localeCompare(txt(a.data_ora)));
      if (membri.length > 1) sez.ticket_doppio.push({ rif: membri[0].rif, testo: tok, dett: `${membri.length} interventi: ${membri.slice(0, 4).map(m => txt(m.data_ora).slice(0, 10) + " " + txt(m.utente)).join("; ")}${membri.length > 4 ? "…" : ""}` });
    }
    return SEZIONI.filter(([k]) => sez[k].length).map(([k, t, sp]) => ({ chiave: k, titolo: t, spiega: sp, voci: sez[k] }));
  }

  /* ---------------- finestre di scelta ---------------- */
  /* Mostra una finestra sopra a tutto e aspetta la scelta. scelte: [{v, testo}] (opzionali, a pallino);
     bottoni: [{v, testo, stile}]. Risolve { btn, scelta }. */
  function dialogo({ titolo, corpo, scelte, bottoni, scelta }) {
    return new Promise(res => {
      const ov = document.createElement("div");
      ov.className = "modal ctrl-ov"; ov.style.zIndex = 60;
      const radio = (scelte || []).map((s, i) => `<label class="ctrl-r"><input type="radio" name="ctrlScelta" value="${h(s.v)}"${(scelta === undefined ? i === 0 : scelta === s.v) ? " checked" : ""}> <span>${s.testo}</span></label>`).join("");
      ov.innerHTML = `<div class="card ctrl-card"><h3>${h(titolo)}</h3><div class="ctrl-body">${corpo || ""}</div>${radio}` +
        bottoni.map((b, i) => `<button type="button" class="btn ${h(b.stile || "")}" data-i="${i}">${h(b.testo)}</button>`).join("") + `</div>`;
      document.body.appendChild(ov);
      ov.querySelectorAll("button[data-i]").forEach(bt => bt.onclick = () => {
        const sel = ov.querySelector("input[name=ctrlScelta]:checked");
        ov.remove(); res({ btn: bottoni[+bt.dataset.i].v, scelta: sel ? sel.value : null });
      });
    });
  }
  const stile = document.createElement("style");
  stile.textContent = ".ctrl-card{margin:8vh auto 0;max-width:520px}.ctrl-body{font-size:15px;margin:6px 0 8px;overflow-wrap:anywhere}.ctrl-body b{color:var(--navy)}" +
    ".ctrl-r{display:flex;gap:10px;align-items:flex-start;padding:10px;margin:6px 0;border:1px solid var(--border);border-radius:10px;font-weight:600;color:var(--navy)}" +
    ".ctrl-r input{width:22px;height:22px;margin:1px 0 0;flex:none}.ctrl-r span{flex:1}.ctrl-sub{font-weight:400;color:var(--grey);font-size:13px;display:block}";
  document.head.appendChild(stile);

  /* «Questa persona è già in lista?» → { azione: "usa"|"nuova"|"annulla", user } */
  async function chiediPersona(nome, simili) {
    simili = simili.slice(0, 5);
    const scelte = simili.map((s, i) => {
      const u = s.user, bits = [];
      if (u.matricola) bits.push("matr. " + u.matricola);
      if (u.sede) bits.push(u.sede);
      return { v: String(i), testo: `È lei: uso «${h(u.nome)}»<span class="ctrl-sub">${h(bits.join(", "))}${bits.length ? " · " : ""}${h(s.why)}</span>` };
    });
    scelte.push({ v: "nuova", testo: `È un'altra persona: creo «${h(nome)}»` });
    const r = await dialogo({
      titolo: "Questa persona è già in lista?",
      corpo: `«${h(nome)}» somiglia a ${simili.length === 1 ? "una persona" : "queste persone"} già in lista. Per non avere persone doppie, scegli:`,
      scelte, scelta: simili[0].sure ? "0" : "nuova",
      bottoni: [{ v: "ok", testo: "Continua", stile: "navy" }, { v: "no", testo: "Annulla" }]
    });
    if (r.btn !== "ok") return { azione: "annulla" };
    return r.scelta === "nuova" ? { azione: "nuova" } : { azione: "usa", user: simili[+r.scelta].user };
  }

  /* IMEI e seriale appena scritti: se qualcosa non torna chiede cosa fare → { continua, imei, seriale } */
  async function chiediCodici(imei, seriale, titoloSeriale) {
    const trovati = [];
    for (const [titolo, testo, fn, campo] of [["IMEI", imei, esaminaImei, "imei"], [titoloSeriale || "Seriale del PC", seriale, esaminaSeriale, "seriale"]]) {
      const e = fn(testo); if (!e.ok) trovati.push({ titolo, testo, e, campo });
    }
    if (!trovati.length) return { continua: true, imei, seriale };
    const corpo = trovati.map(t => `<p><b>${h(t.titolo)} «${h(t.testo)}»</b><br>` + t.e.problemi.map(p => "• " + h(p)).join("<br>") + (t.e.corretto ? `<br>Propongo: <b>${h(t.e.corretto)}</b>` : "") + `</p>`).join("");
    const correggibile = trovati.some(t => t.e.corretto);
    const bottoni = correggibile
      ? [{ v: "correggi", testo: "Correggi come propongo e salva", stile: "navy" }, { v: "cosi", testo: "Salva com'è" }, { v: "torna", testo: "Torno a scrivere" }]
      : [{ v: "cosi", testo: "Salva lo stesso", stile: "navy" }, { v: "torna", testo: "Torno a scrivere" }];
    const r = await dialogo({ titolo: "Controlla questi dati", corpo, bottoni });
    if (r.btn === "torna") return { continua: false, imei, seriale };
    if (r.btn === "correggi") for (const t of trovati) if (t.e.corretto) { if (t.campo === "imei") imei = t.e.corretto; else seriale = t.e.corretto; }
    return { continua: true, imei, seriale };
  }

  window.CTRL = { controlloDati, luhnOk, cifraDiControllo, esaminaImei, esaminaSeriale, simileTra, persone, dialogo, chiediPersona, chiediCodici, damerau, typoKind };
})();
