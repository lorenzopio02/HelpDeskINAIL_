"use strict";
/* Parte «intelligente» (gemella di ricerca.py del programma del PC: stesse regole, stesso risultato):
   sede più vicina dal GPS, «cerca tutto», interventi simili già risolti, testo per telefono perso o rubato.
   Sono funzioni pure: ricevono i dati già pronti. Il test parity_ricerca controlla che PC e telefono diano gli stessi risultati. */
(function () {
  const R = (typeof window !== "undefined" && window.REG) || null;
  /*COSTANTI_INIZIO*/
  const SEDI_COORD = {"Arezzo": [43.4631, 11.8798], "Carrara": [44.0793, 10.0976], "DR Toscana": [43.7846, 11.2379], "Firenze": [43.7696, 11.2558], "Grosseto": [42.7635, 11.1124], "Livorno": [43.5485, 10.3106], "Lucca": [43.843, 10.5027], "Massa": [44.0354, 10.1394], "Pisa": [43.716, 10.4017], "Pistoia": [43.9335, 10.9174], "Prato": [43.8777, 11.1022], "Siena": [43.3188, 11.3308]};
  const STOP = new Set(["altra", "altre", "altri", "altro", "anche", "ancora", "avere", "chiamato", "chiede", "chiesto", "circa", "come", "cosa", "cose", "dagli", "dalla", "dalle", "dallo", "degli", "dell", "della", "delle", "dello", "dopo", "dove", "essere", "fanno", "fare", "fatto", "gia", "hanno", "ieri", "intervento", "invece", "loro", "mai", "mediante", "molto", "negli", "nella", "nelle", "nello", "nostra", "nostro", "oggi", "ogni", "pare", "perche", "pero", "prima", "problema", "quale", "quali", "quando", "questa", "queste", "questi", "questo", "quindi", "richiesta", "risolta", "risolto", "segnala", "segnalata", "segnalato", "sempre", "senza", "serve", "sono", "stata", "state", "stati", "stato", "sugli", "sulla", "sulle", "sullo", "suoi", "ticket", "tramite", "tutte", "tutti", "tutto", "utente", "verso", "volta", "volte", "vorrebbe", "vostro", "vuole"]);
  const PAROLE_TELEFONO = ["smartphone", "cellulare", "telefono", "iphone", "tablet", "sim"];
  const PAROLE_PC = ["notebook", "portatile", "laptop", "computer", "desktop", "pc"];
  const CHIAVI_CODICE = ["seriale", "imei", "sim", "ip", "switch", "porta", "presa", "stanza", "matricola", "codice"];
  /*COSTANTI_FINE*/

  const str = x => (x === null || x === undefined ? "" : String(x));
  const fold = t => str(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  const compatto = t => fold(t).replace(/[\s\-./_]+/g, "");
  const cifre = t => str(t).replace(/[^0-9]/g, "");
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  function ticketTokens(testo) {
    const out = [];
    for (const m of str(testo).matchAll(/\b([A-Za-z]{2,6})[ \t\-]?(\d{5,9})\b/g)) { const t = m[1].toUpperCase() + m[2]; if (!out.includes(t)) out.push(t); }
    return out;
  }

  /* ---------- 159 · sede più vicina dal GPS ---------- */
  const numero = x => (typeof x === "number" && isFinite(x) ? x : null);
  const rad = g => g * Math.PI / 180;
  function kmTra(lat1, lon1, lat2, lon2) {
    const p1 = rad(lat1), p2 = rad(lat2), dp = p2 - p1, dl = rad(lon2 - lon1);
    const sa = Math.sin(dp / 2), sb = Math.sin(dl / 2);
    const h = sa * sa + Math.cos(p1) * Math.cos(p2) * sb * sb;
    return 2 * 6371.0 * Math.asin(Math.min(1.0, Math.sqrt(h)));
  }
  function coordValide(extra) {
    const out = {};
    for (const k of Object.keys(SEDI_COORD)) out[k] = SEDI_COORD[k].slice();
    if (extra && typeof extra === "object" && !Array.isArray(extra)) {
      for (const k of Object.keys(extra)) {
        const v = extra[k], nome = str(k).split(/\s+/).filter(Boolean).join(" ").slice(0, 60);
        if (!nome || !Array.isArray(v) || v.length !== 2) continue;
        const la = numero(v[0]), lo = numero(v[1]);
        if (la === null || lo === null || !(la >= -90 && la <= 90) || !(lo >= -180 && lo <= 180)) continue;
        out[nome] = [Math.floor(la * 1e5 + 0.5) / 1e5, Math.floor(lo * 1e5 + 0.5) / 1e5];
      }
    }
    return out;
  }
  function sediVicine(lat, lon, extra, maxKm, quante) {
    maxKm = maxKm === undefined ? 25 : maxKm; quante = quante === undefined ? 3 : quante;
    const la = numero(lat), lo = numero(lon);
    if (la === null || lo === null || !(la >= -90 && la <= 90) || !(lo >= -180 && lo <= 180)) return [];
    const out = [], c = coordValide(extra);
    for (const nome of Object.keys(c)) {
      const km = kmTra(la, lo, c[nome][0], c[nome][1]);
      if (km <= maxKm) out.push({ sede: nome, km10: Math.floor(km * 10 + 0.5) });
    }
    out.sort((a, b) => a.km10 - b.km10 || cmp(a.sede, b.sede));
    return out.slice(0, quante);
  }

  /* ---------- 164 · cerca tutto ---------- */
  const ORDINE_TIPO = { persona: 0, intervento: 1, stanza: 2 };
  function tipoQuery(q) {
    const s = str(q).trim();
    if (!fold(s)) return "vuoto";
    if (/^[A-Za-z]{2,6}[ \t\-]?\d{5,9}$/.test(s)) return "ticket";
    if (/^[0-9\s.\-+/()]+$/.test(s)) { const n = cifre(s).length; if (n === 15) return "imei"; if (n >= 6) return "telefono"; }
    return "testo";
  }
  function paroleOk(parole, valore) {
    const f = fold(valore); if (!f) return false;
    const w = f.split(" ");
    return parole.every(t => w.some(x => x.startsWith(t)) || (t.length >= 3 && f.includes(t)));
  }
  function puntiNome(q, valore) {
    const parole = fold(q).split(" "), f = fold(valore);
    if (!f || !paroleOk(parole, valore)) return 0;
    if (f.startsWith(fold(q))) return 90;
    const w = f.split(" ");
    if (parole.every(t => w.some(x => x.startsWith(t)))) return 75;
    return 50;
  }
  function puntiCodice(q, valore) {
    const a = compatto(q), b = compatto(valore);
    if (a.length < 3 || !b) return 0;
    if (a === b) return 100;
    if (b.endsWith(a)) return 85;
    if (b.startsWith(a)) return 80;
    if (a.length >= 4 && b.includes(a)) return 60;
    return 0;
  }
  function puntiTel(q, valore) {
    const a = cifre(q), b = cifre(valore);
    if (a.length < 3 || !b) return 0;
    if (a === b) return 100;
    if (b.endsWith(a)) return 90;
    if (a.length >= 5 && b.includes(a)) return 70;
    if (b.length >= 6 && a.endsWith(b)) return 85;
    return 0;
  }
  function puntiTesto(q, valore) {
    const parole = fold(q).split(" "), f = fold(valore);
    return f && parole.every(t => f.includes(t)) ? 35 : 0;
  }
  function puntiTicket(q, valore) {
    const qt = ticketTokens(q); if (!qt.length) return 0;
    const vt = ticketTokens(valore);
    if (qt.some(t => vt.includes(t))) return 100;
    const cq = qt.map(cifre);
    if (cq.some(c => c && vt.some(v => cifre(v) === c))) return 80;
    return 0;
  }
  function migliore(cands) {
    let best = [0, ""];
    for (const [p, label] of cands) if (p > best[0]) best = [p, label];
    return best;
  }
  const riga = (tipo, id, titolo, sotto, punti, dove, ordNum, ordTxt, coll) => ({ tipo, coll: coll || "", id, titolo, sotto, punti, dove, ord_num: ordNum || 0, ord_txt: ordTxt || "" });
  const numData = s => parseInt(cifre(str(s || "").slice(0, 16)).slice(0, 12) || "0", 10);
  const prima = (s, n) => str(s).slice(0, n);
  const dizionari = x => (Array.isArray(x) ? x.filter(d => d && typeof d === "object" && !Array.isArray(d)) : []);

  function cercaTutto(q, dati, limite) {
    limite = limite === undefined ? 40 : limite;
    const tq = tipoQuery(q);
    if (tq === "vuoto" || !dati || typeof dati !== "object" || Array.isArray(dati)) return [];
    q = str(q).split(/\s+/).filter(Boolean).join(" ");
    const soloCifre = tq === "imei" || tq === "telefono", unPezzo = !q.includes(" ");
    const out = [];
    for (const u of dati.utenti || []) {
      const nome = u.ordine || u.nome || "", c = [];
      if (tq === "testo") {
        c.push([puntiNome(q, nome), "nome"]);
        if (unPezzo) {
          c.push([puntiCodice(q, u.matricola), "matricola"]);
          c.push([puntiCodice(q, u.seriale_pc), "seriale del PC"]);
          c.push([puntiCodice(q, u.imei), "IMEI"]);
          for (const d of dizionari(u.dotazione)) c.push([puntiCodice(q, d.seriale), "seriale " + str(d.tipo || "apparato").toLowerCase()]);
          c.push([puntiCodice(q, u.email), "email"]);
        }
        c.push([puntiTesto(q, u.sede) ? 25 : 0, "sede"]);
      } else if (soloCifre) {
        c.push([puntiTel(q, u.telefono), "telefono"]);
        c.push([puntiCodice(q, u.imei), "IMEI"]);
        c.push([puntiCodice(q, u.matricola), "matricola"]);
        c.push([puntiCodice(q, u.seriale_pc), "seriale del PC"]);
        for (const d of dizionari(u.dotazione)) c.push([puntiCodice(q, d.seriale), "seriale " + str(d.tipo || "apparato").toLowerCase()]);
      }
      const [p, dove] = migliore(c);
      if (p) {
        const sotto = [str(u.sede || ""), u.matricola ? "matricola " + str(u.matricola) : ""].filter(Boolean).join(" · ");
        out.push(riga("persona", u.key || "", nome, sotto, p, dove, 0, fold(nome)));
      }
    }
    for (const i of dati.interventi || []) {
      const c = [];
      if (tq === "ticket") {
        c.push([puntiTicket(q, i.ticket), "ticket"]);
        c.push([Math.min(60, puntiTicket(q, [str(i.richiesta || ""), str(i.soluzione || ""), str(i.note || "")].join(" "))), "testo"]);
      } else if (tq === "testo") {
        c.push([puntiNome(q, i.utente) ? puntiNome(q, i.utente) - 20 : 0, "persona"]);
        c.push([puntiTesto(q, [str(i.richiesta || ""), str(i.soluzione || ""), str(i.note || ""), str(i.sede || ""), str(i.ticket || "")].join(" ")), "testo"]);
      }
      const [p, dove] = migliore(c);
      if (p) {
        const tit = (R ? R.dataIt(prima(i.data_ora || "", 10)) : "") + " · " + (i.utente || "");
        const sotto = [str(i.ticket || ""), prima(i.richiesta || "", 90)].filter(Boolean).join(" · ");
        out.push(riga("intervento", i.uid || "", tit, sotto, p, dove, -numData(i.data_ora), ""));
      }
    }
    const pos = {}; R.COLL_ORDINE.forEach((c, n) => { pos[c] = n; });
    for (const r of dati.registri || []) {
      const coll = r.coll, d = r.dati || {};
      if (!R.SCHEMA[coll] || coll === "modello_cl" || coll === "mio_modulo") continue;
      const sch = R.SCHEMA[coll], c = [], titolo = R.titolo(coll, d);
      for (const campo of sch.campi) {
        const k = campo.k, t = campo.t, v = d[k];
        if (["f", "g", "c", "x", "b"].includes(t)) continue;
        const lab = campo.l.split(" (")[0].toLowerCase();
        if (k === "ticket" && tq === "ticket") c.push([puntiTicket(q, v), "ticket"]);
        else if (t === "tel" && (soloCifre || (tq === "testo" && unPezzo && !/[A-Za-z]/.test(q)))) c.push([puntiTel(q, v), lab]);
        else if (CHIAVI_CODICE.includes(k) && (soloCifre || (tq === "testo" && unPezzo))) c.push([puntiCodice(q, v), lab]);
        else if (t === "p" && tq === "testo") c.push([puntiNome(q, v), lab]);
      }
      if (tq === "testo") {
        c.push([puntiNome(q, titolo) ? puntiNome(q, titolo) - 10 : 0, "titolo"]);
        c.push([puntiTesto(q, R.testoRicerca(coll, d)) ? puntiTesto(q, R.testoRicerca(coll, d)) - 5 : 0, "testo"]);
      } else if (tq === "ticket") c.push([Math.min(60, puntiTicket(q, R.testoRicerca(coll, d))), "testo"]);
      const [p, dove] = migliore(c);
      if (p) {
        const sotto = (sch.icona + " " + sch.una.charAt(0).toUpperCase() + sch.una.slice(1).toLowerCase() + " · " + R.sotto(coll, d)).replace(/[ ·]+$/, "");
        out.push(riga("registro", r.uid || "", titolo, sotto, p, dove, 3 + (pos[coll] === undefined ? 99 : pos[coll]), fold(titolo), coll));
      }
    }
    if ((tq === "testo" && unPezzo) || (tq === "testo" && ["stanza", "st", "room"].includes(fold(q).split(" ")[0]))) {
      const cod = unPezzo ? q : q.split(" ").slice(1).join(" ");
      for (const s of dati.stanze || []) {
        const p = puntiCodice(cod, s.codice);
        if (p) {
          const sotto = [str(s.edificio || ""), str(s.piano || ""), (s.persone || []).join(", ")].filter(Boolean).join(" · ");
          out.push(riga("stanza", s.uid || "", "Stanza " + str(s.codice || ""), sotto, p, "codice stanza", 0, fold(s.codice)));
        }
      }
    }
    const ok = out.filter(x => x.punti > 0);
    ok.sort((a, b) => (b.punti - a.punti) || ((ORDINE_TIPO[a.tipo] === undefined ? 3 : ORDINE_TIPO[a.tipo]) - (ORDINE_TIPO[b.tipo] === undefined ? 3 : ORDINE_TIPO[b.tipo])) || (a.ord_num - b.ord_num) || cmp(a.ord_txt, b.ord_txt) || cmp(a.id, b.id));
    return ok.slice(0, limite);
  }

  /* ---------- 196 · interventi simili ---------- */
  function radici(testo) {
    const out = [];
    for (const w of fold(testo).match(/[a-z0-9]+/g) || []) {
      if (w.length < 4 || STOP.has(w) || /^\d+$/.test(w) || /^[a-z]{2,6}\d{5,9}$/.test(w)) continue;
      const k = w.slice(0, 5); if (!out.includes(k)) out.push(k);
    }
    return out;
  }
  function interventiSimili(testo, interventi, escludi, limite) {
    escludi = escludi || ""; limite = limite === undefined ? 3 : limite;
    const q = radici(testo);
    if (q.length < 2 || !Array.isArray(interventi)) return [];
    const docs = [];
    for (const i of interventi) {
      if (!i || typeof i !== "object" || Array.isArray(i) || i.uid === escludi) continue;
      docs.push([i, new Set(radici([str(i.richiesta || ""), str(i.note || "")].join(" ")))]);
    }
    const n = docs.length, df = new Map();
    for (const [, s] of docs) for (const k of s) df.set(k, (df.get(k) || 0) + 1);
    const peso = k => Math.min(10, Math.max(1, Math.floor(n / Math.max(1, df.get(k) || 0))));
    const totale = q.reduce((a, k) => a + peso(k), 0);
    const out = [];
    for (const [i, s] of docs) {
      if (!str(i.soluzione || "").trim()) continue;
      const comuni = q.filter(k => s.has(k));
      if (comuni.length < 2) continue;
      const pct = Math.floor(100 * comuni.reduce((a, k) => a + peso(k), 0) / totale);
      if (pct < 40) continue;
      out.push({ uid: i.uid || "", pct, data_ora: str(i.data_ora || ""), utente: str(i.utente || ""), ticket: str(i.ticket || ""), richiesta: str(i.richiesta || ""), soluzione: str(i.soluzione || ""), comuni });
    }
    out.sort((a, b) => (b.pct - a.pct) || (numData(b.data_ora) - numData(a.data_ora)) || cmp(a.uid, b.uid));
    return out.slice(0, limite);
  }

  /* ---------- 181 · telefono perso o rubato ---------- */
  function apparatiTelefono(u) {
    const out = [];
    for (const d of (u || {}).dotazione || []) {
      if (d && typeof d === "object" && !Array.isArray(d) && PAROLE_TELEFONO.some(p => fold(d.tipo).includes(p))) out.push({ tipo: str(d.tipo || ""), modello: str(d.modello || ""), seriale: str(d.seriale || "") });
    }
    return out;
  }
  function apparatiPc(u) {
    const out = [];
    for (const d of (u || {}).dotazione || []) {
      if (d && typeof d === "object" && !Array.isArray(d) && PAROLE_PC.some(p => fold(d.tipo).includes(p))) out.push({ tipo: str(d.tipo || ""), modello: str(d.modello || ""), seriale: str(d.seriale || "") });
    }
    return out;
  }
  function seriali_pc(u, app) {
    const s0 = [str((u || {}).seriale_pc || "").trim()].concat(app.map(x => str(x.seriale).trim())).filter(Boolean);
    return s0.filter((x, k) => !s0.slice(0, k).includes(x));
  }
  function numeroBlocco(operatore, blocco) {
    const f = fold(operatore);
    if (!f || !blocco || typeof blocco !== "object" || Array.isArray(blocco)) return "";
    for (const k of Object.keys(blocco).sort((a, b) => cmp(fold(a), fold(b)))) {
      const kf = fold(k);
      if (kf && (kf === f || f.includes(kf) || kf.includes(f)) && str(blocco[k]).trim()) return str(blocco[k]).split(/\s+/).filter(Boolean).join(" ");
    }
    return "";
  }
  function testoPersoPc(u, tipo, data, tecnico) {
    const nc = R.nomeCognome(u.ordine || u.nome || ""), evento = tipo === "furto" ? "furto" : "smarrimento";
    const app = apparatiPc(u), seriali = seriali_pc(u, app), modello = app.slice(0, 1).map(x => x.modello).join(" ");
    const righe = (modello ? ["- Modello: " + modello] : []).concat(seriali.map(x => "- Numero di serie: " + x));
    const chi = nc.persona || "il collega";
    const extra = (u.matricola ? ` (matricola ${u.matricola})` : "") + (u.sede ? `, sede di ${u.sede}` : "");
    const corpo = ["Buongiorno,", `il giorno ${R.dataIt(R.puliscData(data)) || "…"} ${chi}${extra} ci ha segnalato ${evento === "furto" ? "il" : "lo"} ${evento} del PC aziendale.`, ""];
    corpo.push("Dati del PC:", ...(righe.length ? righe : ["- (da completare)"]));
    corpo.push("", "Si chiede la disattivazione del dispositivo e delle relative credenziali di accesso e di ricevere indicazioni su come procedere per la sostituzione.");
    if (evento === "furto") corpo.push("In caso di furto, la denuncia presentata verrà consegnata appena disponibile.");
    const firma = str(tecnico || "").split(/\s+/).filter(Boolean).join(" ");
    corpo.push("", "Cordiali saluti,", firma || "Help Desk", firma ? "Help Desk" : "");
    return { oggetto: `Segnalazione di ${evento} del PC aziendale – ${chi}`, testo: corpo.join("\n").replace(/\n+$/, ""), mancanti: seriali.length ? [] : ["numero di serie del PC"], blocchi: [], evento };
  }
  function testoPerso(u, linee, tipo, data, blocco, tecnico, dispositivo) {
    u = u || {};
    if (dispositivo === "pc") return testoPersoPc(u, tipo, data, tecnico);
    const nc = R.nomeCognome(u.ordine || u.nome || ""), evento = tipo === "furto" ? "furto" : "smarrimento";
    const app = apparatiTelefono(u), ls = (linee || []).filter(x => x && typeof x === "object" && !Array.isArray(x));
    let imei = [str(u.imei || "").trim()].concat(ls.map(x => str(x.imei || "").trim())).filter(Boolean);
    imei = imei.filter((x, k) => !imei.slice(0, k).includes(x));
    const modello = app.slice(0, 1).map(x => x.modello).join(" ") || (ls.length && ls[0].apparecchio ? ls[0].apparecchio : "");
    const righeA = [];
    if (modello) righeA.push("- Modello: " + modello);
    for (const x of imei) righeA.push("- IMEI: " + x);
    for (const x of app) if (x.seriale && !imei.includes(x.seriale)) righeA.push("- Seriale: " + x.seriale);
    const righeL = [], blocchi = [];
    for (const x of ls) {
      if (x.numero) righeL.push("- Numero: " + str(x.numero));
      if (x.operatore) righeL.push("- Operatore: " + str(x.operatore));
      if (x.sim) righeL.push("- SIM (ICCID): " + str(x.sim));
      const nb = numeroBlocco(x.operatore, blocco);
      if (nb && !blocchi.some(b => b[0] === x.operatore && b[1] === nb)) blocchi.push([str(x.operatore), nb]);
    }
    const mancanti = [];
    if (!imei.length) mancanti.push("IMEI");
    if (!ls.some(x => x.numero)) mancanti.push("numero di telefono");
    if (!ls.some(x => x.sim)) mancanti.push("SIM (ICCID)");
    if (!ls.some(x => x.operatore)) mancanti.push("operatore");
    const chi = nc.persona || "il collega";
    const extra = (u.matricola ? ` (matricola ${u.matricola})` : "") + (u.sede ? `, sede di ${u.sede}` : "");
    const corpo = ["Buongiorno,", `il giorno ${R.dataIt(R.puliscData(data)) || "…"} ${chi}${extra} ci ha segnalato ${evento === "furto" ? "il" : "lo"} ${evento} del telefono aziendale.`, ""];
    corpo.push("Dati dell'apparato:");
    corpo.push(...(righeA.length ? righeA : ["- (da completare)"]));
    corpo.push("", "Dati della linea:", ...(righeL.length ? righeL : ["- (da completare)"]));
    corpo.push("", "Si chiede il blocco immediato della SIM e dell'apparato e di ricevere indicazioni su come procedere per la sostituzione.");
    if (evento === "furto") corpo.push("In caso di furto, la denuncia presentata verrà consegnata appena disponibile.");
    const firma = str(tecnico || "").split(/\s+/).filter(Boolean).join(" ");
    corpo.push("", "Cordiali saluti,", firma || "Help Desk", firma ? "Help Desk" : "");
    return { oggetto: `Segnalazione di ${evento} del telefono aziendale – ${chi}`, testo: corpo.join("\n").replace(/\n+$/, ""), mancanti, blocchi, evento };
  }

  /* i dati già pronti per il verbale di smarrimento o furto (stessi nomi dei campi del modulo) */
  function datiVerbalePerso(u, linee, tipo, data, dispositivo) {
    u = u || {};
    const ls = (linee || []).filter(x => x && typeof x === "object" && !Array.isArray(x));
    const pul = x => str(x == null ? "" : x).split(/\s+/).filter(Boolean).join(" ");
    const out = { utente: pul(u.nome || u.ordine), matricola: pul(u.matricola), sede: pul(u.sede), evento: tipo === "furto" ? "Furto" : "Smarrimento", data_evento: R.dataIt(R.puliscData(data)) || "" };
    if (dispositivo === "pc") {
      const app = apparatiPc(u), seriali = seriali_pc(u, app);
      return Object.assign(out, { tipologia: "Notebook", marca_modello: app.length ? pul(app[0].modello) : "", seriale: seriali.length ? seriali[0] : "" });
    }
    const app = apparatiTelefono(u), imei = [pul(u.imei)].concat(ls.map(x => pul(x.imei))).filter(Boolean);
    const modello = pul(app.slice(0, 1).map(x => x.modello).join(" ") || (ls.length && ls[0].apparecchio ? ls[0].apparecchio : ""));
    const linea = ls.find(x => x.numero) || ls[0] || {};
    return Object.assign(out, { tipologia: "Smartphone", marca_modello: modello, seriale: imei.length ? imei[0] : "", numero: pul(linea.numero), sim: pul(linea.sim), operatore: pul(linea.operatore) });
  }

  window.RIC = { fold, compatto, cifre, ticketTokens, kmTra, coordValide, sediVicine, tipoQuery, cercaTutto, radici, interventiSimili, apparatiTelefono, apparatiPc, numeroBlocco, testoPerso, datiVerbalePerso, SEDI_COORD };
})();
