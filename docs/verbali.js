"use strict";
/* Verbali sul telefono: modulo, firma col dito, anteprima, PDF e scambio con il PC.
   Si appoggia alle funzioni di index.html (database, menu a tendina, finestre). */
(function () {
  /* ---------- i verbali (stessi dati e stesse chiavi del programma del PC) ---------- */
  const TIPI = {
    trasferimento: { titolo: "Trasferimento apparato", breve: "Trasferimento", foto: false,
      firme: [["tecnico", "Firma Tecnico di Presidio", true]] },
    presa_in_carico: { titolo: "Consegna e presa in carico", breve: "Presa in carico", foto: false,
      firme: [["utente", "Firma utente consegnatario", true], ["tecnico", "Firma tecnico CED/IT", true]] },
    assegnazione: { titolo: "Assegnazione materiale", breve: "Assegnazione", foto: false,
      firme: [["tecnico", "Firma tecnico CED/IT", true], ["utente", "Firma utente per ricevuta (facoltativa)", false]] },
    censimento: { titolo: "Censimento materiale", breve: "Censimento", foto: true,
      firme: [["tecnico", "Firma Tecnico di PRESIDIO", true]] },
    smarrimento_furto: { titolo: "Smarrimento o furto", breve: "Smarrimento/furto", foto: false,
      firme: [["utente", "Firma del dichiarante", true], ["tecnico", "Firma tecnico CED/IT", true]] },
    custodia_dispositivo: { titolo: "Configurazione e custodia", breve: "Custodia", foto: false,
      firme: [["tecnico", "Firma tecnico CED/IT", true], ["utente", "Firma utente assegnatario (al ritiro, facoltativa)", false]] },
    restituzione: { titolo: "Restituzione alla DCOD", breve: "Restituzione", foto: false,
      firme: [["tecnico", "Firma Tecnico di PRESIDIO", true]] }
  };
  const ORDINE = ["trasferimento", "presa_in_carico", "assegnazione", "censimento", "smarrimento_furto", "custodia_dispositivo", "restituzione"];
  /* lettera di restituzione alla DCOD e frasi del censimento (come nel programma del PC) */
  const DESTINATARIO_DCOD = ["Alla cortese attenzione della DCOD", "Via Del Santuario Regina degli Apostoli, 33", "00145, ROMA"];
  const CODICI_FRASE = { "imei": "codici IMEI", "numero di serie": "S/N", "imei / seriale": "codici IMEI e S/N" };
  const MOTIVI_RESTITUZIONE = [
    ["Ferma in giacenza dopo il riordino del CED",
      "Nell’ambito delle attività di riordino e razionalizzazione delle apparecchiature presenti presso il CED della sede, è stata effettuata una verifica dei dispositivi attualmente in giacenza.\nA seguito di tale attività, è emerso che l’apparecchiatura risulta ancora presente presso la nostra sede ma non è più utilizzata e non ha alcuna destinazione operativa.",
      "Nell’ambito delle attività di riordino e razionalizzazione delle apparecchiature presenti presso il CED della sede, è stata effettuata una verifica dei dispositivi attualmente in giacenza.\nA seguito di tale attività, è emerso che le apparecchiature risultano ancora presenti presso la nostra sede, pur non essendo più utilizzate e non avendo alcuna destinazione operativa."],
    ["Mai utilizzata (progetto non realizzato)",
      "L’apparecchiatura era stata inizialmente destinata a supporto di un progetto specifico che, tuttavia, non ha mai comportato il suo effettivo utilizzo.\nDi conseguenza, il dispositivo non è mai stato utilizzato e non trova attualmente alcuna destinazione operativa presso la struttura.",
      "Le apparecchiature erano state inizialmente destinate a supporto di un progetto specifico che, tuttavia, non ha mai comportato il loro effettivo utilizzo.\nDi conseguenza, i dispositivi non sono mai stati utilizzati e non trovano attualmente alcuna destinazione operativa presso la struttura."],
    ["Dismessa, di un noleggio (nessun ritiro richiesto)",
      "L’apparecchiatura risulta dismessa e appartenente a un noleggio gestito da un’azienda esterna.\nSi evidenzia che, ad oggi, non è mai pervenuta alcuna richiesta di ritiro da parte della suddetta azienda relativamente al dispositivo indicato.",
      "Le apparecchiature risultano dismesse e appartenenti a un noleggio gestito da un’azienda esterna.\nSi evidenzia che, ad oggi, non è mai pervenuta alcuna richiesta di ritiro da parte della suddetta azienda relativamente ai dispositivi indicati."]
  ];
  /* smarrimento o furto: che cosa è successo e che cosa è stato fatto con la denuncia (come nel programma del PC) */
  const EVENTI = ["Smarrimento", "Furto"];
  const DENUNCE = ["Allegata al verbale", "Da consegnare appena disponibile", "Non presentata"];
  const TITOLI_FEMMINILI = ["dott.ssa", "sig.ra", "prof.ssa", "dr.ssa"];
  const PAROLE_MOBILE = ["smartphone", "cellulare", "telefono", "tablet"];
  const BLANK_BREVE = "______";
  const eMobile = tip => { const t = String(tip || "").toLowerCase(); return PAROLE_MOBILE.some(w => t.includes(w)); };
  const etichettaCodice = tip => { const t = String(tip || "").toLowerCase(); return t.includes("tablet") ? "IMEI / Numero di serie" : eMobile(t) ? "IMEI" : "Numero di serie"; };
  const MOTIVI = {
    trasferimento: ["Apparato non utilizzato", "Riallocazione risorse", "Sostituzione apparato", "Riparazione/Manutenzione", "Pensionamento Utente"],
    presa_in_carico: ["Sostituzione dispositivo", "Guasto tecnico", "Licenziamento", "Pensionamento utente", "Dismissione"]
  };
  const TIPOLOGIE = ["Notebook", "PC fisso", "Monitor", "Smartphone", "Tablet", "Stampante", "Altro"];
  const TIPI_DOT = ["Notebook aziendale", "Cuffie professionali", "Smartphone aziendale", "Scheda SIM aziendale", "Altro"];
  const COLONNE = ["IMEI", "Numero di serie", "IMEI / Seriale"];
  const TITOLI_LISTA = ["", "avv.", "dott.", "dott.ssa", "ing.", "arch.", "geom.", "rag.", "sig.", "sig.ra", "prof.", "prof.ssa"];
  const TITOLI = { "": "a", "avv.": "all’", "dott.": "al", "dott.ssa": "alla", "ing.": "all’", "arch.": "all’", "geom.": "al", "rag.": "al", "sig.": "al", "sig.ra": "alla", "prof.": "al", "prof.ssa": "alla", "on.": "all’", "dr.": "al", "dr.ssa": "alla" };
  const PC_WORDS = ["notebook", "pc", "portatile", "computer", "desktop"], PHONE_WORDS = ["smartphone", "cellulare", "telefono", "tablet"];
  const LISTE = ["motivi", "materiale", "accessori"];
  const BLANK = "__________";
  const SET_KEYS = ["tecnico", "sede_citta", "indirizzo", "cap"];

  /* ---------- utilità ---------- */
  const isoToIt = v => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(v || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
  function itToIso(v) {
    v = (v || "").trim();
    let m = /^(\d{4})-(\d\d)-(\d\d)/.exec(v);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(v);
    if (!m) return "";
    const y = m[3].length === 2 ? "20" + m[3] : m[3];
    return `${y}-${pad(+m[2])}-${pad(+m[1])}`;
  }
  const str = v => (v == null ? "" : String(v)).trim();
  const lowerFirst = s => s ? s[0].toLowerCase() + s.slice(1) : s;
  const isPcWord = t => PC_WORDS.some(w => t.includes(w)), isPhoneWord = t => PHONE_WORDS.some(w => t.includes(w));

  /* controlli sui codici (come nel programma del PC) */
  const luhn = s => { let t = 0; [...s].reverse().forEach((ch, i) => { let d = +ch; if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } t += d; }); return t % 10 === 0; };
  function imeiProblem(v) {
    const s = (v || "").replace(/[\s-]/g, "");
    if (!s || !/^\d+$/.test(s)) return null;
    if (s.length !== 15) return `ha ${s.length} cifre (un IMEI ne ha 15)`;
    if (!luhn(s)) return "non supera il controllo di validità, forse c'è un errore di battitura";
    return null;
  }
  function controllaApparati(rows, colonna) {
    const out = [], seen = {}, isImei = (colonna || "IMEI").trim().toUpperCase() === "IMEI";
    rows.forEach((r, idx) => {
      const i = idx + 1, code = str(r.codice);
      if (!code) { out.push(`Riga ${i}: manca il codice (${colonna || "IMEI"}).`); return; }
      const key = code.replace(/[\s-]/g, "").toLowerCase();
      if (key in seen) out.push(`Riga ${i}: il codice ${code} è uguale a quello della riga ${seen[key]}.`); else seen[key] = i;
      if (isImei) { const why = imeiProblem(code); if (why) out.push(`Riga ${i}: l'IMEI ${code} ${why}.`); }
    });
    return out;
  }
  function parseApparati(text, marca, modello) {
    const rows = [];
    for (let line of (text || "").split(/\r?\n/)) {
      line = line.trim(); if (!line) continue;
      let parts = line.split(/\t|;/).map(p => p.trim());
      if (parts.length === 1 && line.includes(",")) parts = line.split(",").map(p => p.trim());
      if (parts.length === 1) rows.push({ marca, modello, codice: parts[0] });
      else if (parts.length === 2) rows.push({ marca, modello: parts[0], codice: parts[1] });
      else rows.push({ marca: parts[0], modello: parts[1], codice: parts[2] });
    }
    return rows;
  }
  function fraseAssegnatario(titolo, nome) {
    titolo = str(titolo); nome = str(nome);
    if (!titolo) return nome ? ("a " + nome) : "";
    const prep = TITOLI[titolo.toLowerCase()] || "a";
    return prep.endsWith("’") ? `${prep}${titolo} ${nome}` : `${prep} ${titolo} ${nome}`;
  }
  function righeDotazione(it) {
    const tipo = str(it.tipo).toLowerCase(), cod = str(it.codice) || BLANK;
    if (tipo.includes("sim")) return ["ICCID: " + (str(it.iccid) || BLANK), "Numero: " + (str(it.numero) || BLANK)];
    if (tipo.includes("smartphone") || tipo.includes("cellulare") || tipo.includes("telefono")) return ["IMEI: " + cod];
    return ["S/N: " + cod];
  }

  /* il nome dell'apparato nella tabella: tipologia e marca/modello (senza ripetere la tipologia) */
  function nomeApparato(tip, mm) {
    const t = str(tip), m = str(mm);
    if (!m) return t;
    if (!t || m.toLowerCase().startsWith(t.toLowerCase())) return m;
    return t + " " + m;
  }
  const ROW4 = ["nome", "assegnatario", "matricola", "seriale"];
  /* righe della tabella del trasferimento: l'apparato del modulo, poi gli altri aggiunti */
  function righeTrasferimento(d) {
    const g = k => typeof d[k] === "string" ? d[k].trim() : "";
    const righe = [{ nome: nomeApparato(g("tipologia"), g("marca_modello")), assegnatario: g("assegnatario"), matricola: g("matricola"), seriale: g("seriale") }];
    for (const r of d.altri_apparati || []) if (r && typeof r === "object") righe.push(Object.fromEntries(ROW4.map(k => [k, str(r[k])])));
    const piene = righe.filter(r => ROW4.some(k => r[k]));
    return piene.length ? piene : [righe[0]];
  }
  const righeRestituzione = d => (d.apparati || []).filter(r => r && typeof r === "object").map(r => Object.fromEntries(ROW4.map(k => [k, str(r[k])]))).filter(r => ROW4.some(k => r[k]));
  function articoloConNome(nome) {
    nome = str(nome); if (!nome) return "il dispositivo";
    const primo = nome.toLowerCase().split(/\s+/)[0];
    if (["stampante", "tastiera", "webcam", "postazione", "periferica", "workstation"].includes(primo)) return "la " + nome;
    if (["smartphone", "scanner", "switch", "zaino"].includes(primo) || /^(s[^aeiou]|z|gn|ps|x)/.test(primo)) return "lo " + nome;
    if ("aeiou".includes(primo[0])) return "l’" + nome;
    return "il " + nome;
  }
  function introRestituzione(tipo, n, sede) {
    const t = str(tipo);
    if (n <= 1) return `Con la presente si restituisce ${articoloConNome(t)} di seguito identificato:`;
    let s = "Con la presente si restituiscono i seguenti dispositivi" + (t ? " " + t : "");
    if (str(sede)) s += ", attualmente presenti presso la sede di " + str(sede);
    return s + ":";
  }
  const testoMotivoRestituzione = (i, plurale) => MOTIVI_RESTITUZIONE[i][plurale ? 2 : 1];
  /* un titolo breve per i verbali che non riguardano una persona (serve per la cartella) */
  function oggettoAutomatico(tipo, d) {
    const g = k => typeof d[k] === "string" ? d[k].trim() : "";
    if (g("oggetto")) return g("oggetto");
    if (tipo === "restituzione") { const r = righeRestituzione(d); return "Restituzione " + (g("tipo") || (r[0] && r[0].nome) || "dispositivi"); }
    if (tipo === "trasferimento") { const r = righeTrasferimento(d); if (r.length > 1) return `Trasferimento ${r[0].nome || "apparati"} e altri ${r.length - 1}`; }
    return "";
  }
  /* «telefono – email» della persona */
  const contattiDi = u => [str(u.telefono), str(u.email)].filter(Boolean).join(" – ");

  /* ---------- ticket collegato e verbali doppi (stesse regole del programma del PC) ---------- */
  function chiaveTicket(t) {
    let s = String(t == null ? "" : t).replace(/\s+/g, "").toUpperCase();
    if (/^\d{6,10}$/.test(s)) s = "INC" + s;
    const m = /INC\d{6,10}/.exec(s); return m ? m[0] : "";
  }
  /* nella presa in carico il ticket è il campo «N° INC», negli altri verbali il campo «ticket» */
  function ticketDi(tipo, d) {
    d = d || {};
    const [a, b] = tipo === "presa_in_carico" ? [d.inc, d.ticket] : [d.ticket, d.inc];
    return chiaveTicket(a) || chiaveTicket(b);
  }
  function conTicket(tipo, dettaglio, d) {
    const t = ticketDi(tipo, d);
    if (!t || tipo === "presa_in_carico" || (dettaglio || "").toUpperCase().replace(/\s+/g, "").includes(t)) return dettaglio;
    return [(dettaglio || "").trim(), t].filter(Boolean).join(" · ");
  }
  const normDoppio = s => String(s == null ? "" : s).replace(/\(.*?\)/g, " ").replace(/INC\s*\d{6,10}/gi, " ").replace(/\bINC\b/gi, " ").replace(/[·,;|]+/g, " ").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  const chiaveDoppio = (tipo, soggetto, dettaglio, dataIso) => [tipo, normDoppio(soggetto), normDoppio(dettaglio), String(dataIso || "").slice(0, 10)].join("|");
  /* righe = [{uid, tipo, soggetto, dettaglio, data}] (data ISO) */
  function trovaDoppio(righe, tipo, soggetto, dettaglio, dataIso, ignoraUid) {
    const k = chiaveDoppio(tipo, soggetto, dettaglio, dataIso);
    return (righe || []).find(r => !(ignoraUid && r.uid === ignoraUid) && chiaveDoppio(r.tipo, r.soggetto, r.dettaglio, r.data) === k) || null;
  }

  /* riga dell'elenco: (soggetto, dettaglio), con il ticket collegato se c'è */
  function riassunto(tipo, d) {
    const [s, dt] = riassuntoBase(tipo, d);
    return [s, conTicket(tipo, dt, d)];
  }
  function riassuntoBase(tipo, d) {
    const j = (...p) => p.map(str).filter(Boolean).join(" · ");
    const g = k => str(d[k]), sn = g("seriale") ? "S/N " + g("seriale") : "";
    if (tipo === "trasferimento") { const altri = (d.altri_apparati || []).filter(r => r && typeof r === "object" && Object.values(r).some(Boolean)).length; return [g("assegnatario") || g("tipologia"), j(g("tipologia"), g("marca_modello"), sn, altri ? `+ altri ${altri} apparati` : "", [g("provenienza"), g("destinazione")].filter(Boolean).join(" → "))]; }
    if (tipo === "presa_in_carico") return [g("utente"), j(g("tipologia"), g("marca_modello"), sn, j(g("inc") ? "INC " + g("inc") : "", g("ric") ? "RIC " + g("ric") : ""))];
    if (tipo === "assegnazione") return [g("utente"), (d.dotazione || []).map(x => j(x.tipo, x.modello)).filter(Boolean).join(", ")];
    if (tipo === "censimento") return [g("oggetto"), `${(d.apparati || []).length} apparecchi` + (g("tecnico") ? " · " + g("tecnico") : "")];
    if (tipo === "smarrimento_furto") return [g("utente"), j(g("evento"), g("tipologia"), g("marca_modello"), sn)];
    if (tipo === "custodia_dispositivo") return [g("utente"), j(g("dispositivo"), sn)];
    if (tipo === "restituzione") { const r = (d.apparati || []).filter(x => x && typeof x === "object"), n = r.length; return [oggettoAutomatico(tipo, d), j(n !== 1 ? `${n} dispositivi` : (str(r[0].nome) || "1 dispositivo"), g("sede_app"))]; }
    return ["", ""];
  }
  const slotsOf = tipo => TIPI[tipo].firme;
  const needSigned = tipo => slotsOf(tipo).filter(s => s[2]).map(s => s[0]);
  /* un posto firma è a posto se c'è la firma (col dito o immagine del tecnico) oppure se si firma a mano sul foglio (cartaceo) */
  const hasImg = (v, k) => !!(v.firme && v.firme[k]);
  const isPaper = (v, k) => !hasImg(v, k) && !!(v.cartaceo && v.cartaceo[k]);
  const slotDone = (v, k) => hasImg(v, k) || isPaper(v, k);
  const isSigned = v => needSigned(v.tipo).every(k => slotDone(v, k));
  const anyPaper = v => slotsOf(v.tipo).some(s => isPaper(v, s[0]));
  /* testo di stato: Firmato / Firma cartacea (tutte a mano) / Firmato + cartacea (miste) / Da firmare */
  function sigLabel(v) {
    if (!isSigned(v)) return "Da firmare";
    const req = needSigned(v.tipo), paper = req.filter(k => isPaper(v, k)).length;
    if (!paper) return anyPaper(v) ? "✍ Firmato + cartacea" : "✍ Firmato";
    return paper === req.length ? "✍ Firma cartacea" : "✍ Firmato + cartacea";
  }
  /* firma fatta o cambiata: tolgo l'eventuale «a mano» dello stesso posto */
  function setFirma(cur, k, data) {
    cur.firme = { ...(cur.firme || {}), [k]: data };
    const c = { ...(cur.cartaceo || {}) }; delete c[k]; cur.cartaceo = c;
  }

  /* dati puliti (come fa il PC quando riceve un verbale) */
  function cleanDati(d) {
    const out = {};
    for (const [k, v] of Object.entries(d || {})) {
      if (k.startsWith("_")) continue;
      if (LISTE.includes(k)) out[k] = (Array.isArray(v) ? v : []).map(str).filter(Boolean);
      else if (k === "apparati" || k === "altri_apparati") out[k] = (Array.isArray(v) ? v : []).filter(r => r && typeof r === "object").map(r => ("nome" in r || "seriale" in r || "assegnatario" in r) ? Object.fromEntries(ROW4.map(c => [c, str(r[c])])) : (str(r.descrizione) ? { marca: str(r.marca), modello: str(r.modello), descrizione: str(r.descrizione), codice: str(r.codice) } : { marca: str(r.marca), modello: str(r.modello), codice: str(r.codice) }));
      else if (k === "dotazione") out[k] = (Array.isArray(v) ? v : []).filter(r => r && typeof r === "object").map(r => ({ tipo: str(r.tipo), modello: str(r.modello), codice: str(r.codice), iccid: str(r.iccid), numero: str(r.numero) }));
      else out[k] = str(v);
    }
    for (const k of ["data", "data_sped", "data_evento", "den_data", "data_ricezione", "data_config", "data_visione"]) if (out[k] && /^\d{4}-\d\d-\d\d/.test(out[k])) out[k] = isoToIt(out[k]);
    return out;
  }
  const normV = x => Array.isArray(x) ? (x.length ? JSON.stringify(x) : "") : (x == null ? "" : String(x));
  function sameDati(a, b) {
    const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})].filter(k => !k.startsWith("_")));
    for (const k of keys) if (normV((a || {})[k]) !== normV((b || {})[k])) return false;
    return true;
  }
  const fileStem = v => {
    const multi = v.tipo === "trasferimento" && righeTrasferimento(v.dati).length > 1;
    const [who0] = riassunto(v.tipo, v.dati), who = multi ? oggettoAutomatico(v.tipo, v.dati) : who0, day = (v.dati.data || "").replace(/\//g, "-");
    return ("Verbale " + TIPI[v.tipo].titolo.toLowerCase().replace("dcod", "DCOD") + (who ? " - " + who.replace(/\s*\(.*?\)/g, "").trim() : "") + (day ? " - " + day : "")).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 110);
  };

  /* ---------- impostazioni (tecnico, sede) e firma salvata del tecnico ---------- */
  let settings = {}, myFirma = "";
  async function loadSettings() {
    settings = (await getMeta("verbSet")) || {};
    myFirma = (await getMeta("firmaTecnico")) || "";
  }
  const saveSettings = () => setMeta("verbSet", settings);
  /* la firma del tecnico è una sola: se cambia da qui, lo sa anche la scheda «Lavoro» (che la porta sul PC e nel modulo Word) */
  async function salvaFirma(v) { await setMeta("firmaTecnico", v); if (v) await setMeta("firmaTolta", ""); if (window.LAV && LAV.firmaCambiata) { try { await LAV.firmaCambiata(v); } catch (e) { /* la firma resta salvata qui */ } } }
  async function impostaFirma(v, notifica) { myFirma = v || ""; if (notifica) await salvaFirma(myFirma); else await setMeta("firmaTecnico", myFirma); try { renderSet(); } catch (e) { /* scheda non ancora disegnata */ } }

  /* ---------- quello che hai già scritto nei verbali precedenti (stessa logica del programma del PC) ---------- */
  const CAMPI_STORICO = ["tipologia", "marca_modello", "provenienza", "destinazione", "contatti", "titolo", "oggetto", "descrizione", "sede_citta", "indirizzo", "cap", "tecnico", "collega", "materiale", "accessori", "dot_modello", "ap_marca", "ap_modello", "ap_descrizione", "luogo", "den_autorita", "operatore", "sede_app", "dispositivo", "tipo", "dest1", "dest2", "dest3"];
  const nomePulito = x => String(x || "").replace(/\s*\(matricola[^)]*\)\s*$/i, "").trim();
  const codeKey = x => String(x || "").replace(/[\s-]/g, "").toLowerCase();
  function tipDaDot(tipo) {
    const x = String(tipo || "").toLowerCase();
    if (/notebook|portatile/.test(x)) return "Notebook";
    if (/smartphone|cellulare|telefono/.test(x)) return "Smartphone";
    if (x.includes("tablet")) return "Tablet";
    if (/pc|desktop|computer/.test(x)) return "PC fisso";
    return "";
  }
  const groupOf = tip => { tip = String(tip || "").toLowerCase(); return isPcWord(tip) ? "pc" : isPhoneWord(tip) ? "phone" : ""; };
  const uniq = arr => { const seen = new Set(), o = []; for (let x of arr) { x = str(x); const k = x.toLowerCase(); if (x && !seen.has(k)) { seen.add(k); o.push(x); } } return o; };
  /* rows = [{tipo, dati}] dal più recente al più vecchio */
  function storico(rows) {
    const out = { valori: {}, dispositivi: [], titoli: {}, sedi: {}, oggetti: {}, modelli: {} }, seen = {}, devSeen = new Set();
    CAMPI_STORICO.forEach(k => { out.valori[k] = []; seen[k] = new Set(); });
    const valore = (campo, text) => { text = typeof text === "string" ? text.trim() : ""; const k = text.toLowerCase(); if (text && !seen[campo].has(k)) { seen[campo].add(k); out.valori[campo].push(text); } };
    const dispositivo = (tip, mm, ser, ut) => {
      [tip, mm, ser, ut] = [tip, mm, ser, ut].map(x => typeof x === "string" ? x.trim() : "");
      if (!(ser || mm)) return;
      const key = ser ? codeKey(ser) : [tip, mm, ut].map(x => x.toLowerCase()).join("|");
      if (devSeen.has(key)) return;
      devSeen.add(key);
      out.dispositivi.push({ tipologia: tip, marca_modello: mm, seriale: ser, utente: ut });
    };
    for (const row of rows || []) {
      const tipo = row && row.tipo, d = row && row.dati && typeof row.dati === "object" ? row.dati : {};
      const g = k => typeof d[k] === "string" ? d[k].trim() : "", arr = k => Array.isArray(d[k]) ? d[k] : [];
      for (const k of ["tipologia", "marca_modello", "provenienza", "destinazione", "contatti", "titolo", "oggetto", "descrizione", "sede_citta", "indirizzo", "cap", "tecnico", "collega"]) valore(k, g(k));
      if (tipo === "trasferimento") {
        dispositivo(g("tipologia"), g("marca_modello"), g("seriale"), g("assegnatario"));
        for (const r of arr("altri_apparati")) if (r && typeof r === "object") dispositivo("", r.nome, r.seriale, r.assegnatario);
      } else if (tipo === "restituzione") {
        for (const k of ["sede_app", "tipo", "dest1", "dest2", "dest3"]) valore(k, g(k));
        for (const r of arr("apparati")) if (r && typeof r === "object") dispositivo("", r.nome, r.seriale, r.assegnatario);
      } else if (tipo === "custodia_dispositivo") {
        valore("dispositivo", g("dispositivo")); dispositivo("", g("dispositivo"), g("seriale"), nomePulito(g("utente")));
      } else if (tipo === "presa_in_carico") {
        dispositivo(g("tipologia"), g("marca_modello"), g("seriale"), nomePulito(g("utente")));
        arr("materiale").forEach(x => valore("materiale", x));
      } else if (tipo === "assegnazione") {
        const nome = g("utente");
        if (g("titolo") && nome && !(nome.toLowerCase() in out.titoli)) out.titoli[nome.toLowerCase()] = g("titolo");
        for (const it of arr("dotazione")) {
          if (!it || typeof it !== "object") continue;
          valore("dot_modello", it.modello);
          const tip = tipDaDot(it.tipo);
          if (tip) dispositivo(tip, it.modello, it.codice, nome);
        }
        arr("accessori").forEach(x => valore("accessori", x));
      } else if (tipo === "smarrimento_furto") {
        const nome = nomePulito(g("utente"));
        if (g("titolo") && nome && !(nome.toLowerCase() in out.titoli)) out.titoli[nome.toLowerCase()] = g("titolo");
        for (const k of ["luogo", "den_autorita", "operatore"]) valore(k, g(k));
      } else if (tipo === "censimento") {
        const citta = g("sede_citta");
        if (citta && !(citta.toLowerCase() in out.sedi) && (g("indirizzo") || g("cap"))) out.sedi[citta.toLowerCase()] = { indirizzo: g("indirizzo"), cap: g("cap") };
        if (g("oggetto") && !(g("oggetto").toLowerCase() in out.oggetti)) out.oggetti[g("oggetto").toLowerCase()] = { descrizione: g("descrizione") };
        for (const r of arr("apparati")) {
          if (!r || typeof r !== "object") continue;
          const marca = str(r.marca), modello = str(r.modello);
          valore("ap_marca", marca); valore("ap_modello", modello); valore("ap_descrizione", r.descrizione);
          if (modello && marca && !(modello.toLowerCase() in out.modelli)) out.modelli[modello.toLowerCase()] = marca;
        }
      }
    }
    return out;
  }
  /* telefono Teams o fisso, monitor, presa, stampante, token: non si consegnano con un verbale */
  const nonTrasferibile = r => /teams|audiocodes|telefono fisso|monitor|presa|stampante|token|smart card/.test((str(r.tipo) + " " + str(r.modello)).toLowerCase());
  const dotScheda = u => (u && Array.isArray(u.dotazione) ? u.dotazione : []).filter(r => r && typeof r === "object");
  function dispositiviUtente(st, nome, u) {
    const key = nomePulito(nome).toLowerCase(), res = st.dispositivi.filter(x => x.utente.toLowerCase() === key).map(x => ({ ...x }));
    const seen = new Set(res.filter(x => x.seriale).map(x => codeKey(x.seriale)));
    for (const [tip, ser0] of [["Notebook", u && u.seriale_pc], ["Smartphone", u && u.imei]]) {
      const ser = str(ser0);
      if (ser && !seen.has(codeKey(ser))) { seen.add(codeKey(ser)); res.push({ tipologia: tip, marca_modello: "", seriale: ser, utente: nomePulito(nome) }); }
    }
    for (const r of dotScheda(u)) {      /* notebook, cellulari e tablet della dotazione scritta nella scheda */
      const tip = tipDaDot(r.tipo); if (!tip || nonTrasferibile(r)) continue;
      const ser = str(r.seriale), mod = str(r.modello);
      if (ser) {
        const k = codeKey(ser);
        if (seen.has(k)) { for (const x of res) if (codeKey(x.seriale) === k && !x.marca_modello && mod) x.marca_modello = mod; continue; }
        seen.add(k); res.push({ tipologia: tip, marca_modello: mod, seriale: ser, utente: nomePulito(nome) });
      } else if (mod && !res.some(x => x.tipologia === tip)) res.push({ tipologia: tip, marca_modello: mod, seriale: "", utente: nomePulito(nome) });
    }
    return res;
  }
  /* assegnazione: le righe della dotazione ricavate dalla scheda (notebook, smartphone, SIM, cuffie con seriale o IMEI) */
  function dotazioneDaScheda(u) {
    const out = [], serPc = str(u && u.seriale_pc), imei = str(u && u.imei); let hasNb = false, hasPh = false;
    for (const r of dotScheda(u)) {
      const t = str(r.tipo).toLowerCase(), mod = str(r.modello), ser = str(r.seriale);
      if (/\bsim\b/.test(t)) out.push({ tipo: TIPI_DOT[3], modello: mod, codice: "", iccid: ser, numero: "" });
      else if (t.includes("cuffi")) out.push({ tipo: TIPI_DOT[1], modello: mod, codice: ser, iccid: "", numero: "" });
      else if (nonTrasferibile(r)) continue;
      else if (tipDaDot(r.tipo) === "Notebook") { out.push({ tipo: TIPI_DOT[0], modello: mod, codice: ser || (hasNb ? "" : serPc), iccid: "", numero: "" }); hasNb = true; }
      else if (tipDaDot(r.tipo) === "Smartphone") { out.push({ tipo: TIPI_DOT[2], modello: mod, codice: ser || (hasPh ? "" : imei), iccid: "", numero: "" }); hasPh = true; }
    }
    if (!hasNb && serPc) out.push({ tipo: TIPI_DOT[0], modello: "", codice: serPc, iccid: "", numero: "" });
    if (!hasPh && imei) out.push({ tipo: TIPI_DOT[2], modello: "", codice: imei, iccid: "", numero: "" });
    return out;
  }
  function trovaDispositivo(st, seriale, usrs) {
    const key = codeKey(seriale); if (!key) return null;
    const x = st.dispositivi.find(d => codeKey(d.seriale) === key); if (x) return { ...x };
    for (const u of usrs || []) {
      for (const [tip, ser] of [["Notebook", u.seriale_pc], ["Smartphone", u.imei]]) if (ser && codeKey(ser) === key) { const m = dispositiviUtente({ dispositivi: [] }, u.nome || "", u).find(x => codeKey(x.seriale) === key); return { tipologia: tip, marca_modello: m ? m.marca_modello : "", seriale: str(ser), utente: u.nome || "" }; }
      const x = dispositiviUtente({ dispositivi: [] }, u.nome || "", u).find(d => d.seriale && codeKey(d.seriale) === key); if (x) return x;      // anche la dotazione
    }
    return null;
  }
  const etichetta = x => [x.tipologia, x.marca_modello, x.seriale ? "S/N " + x.seriale : "", x.utente ? `(${x.utente})` : ""].filter(Boolean).join(" · ");
  let H = storico([]);
  const histVals = (campo, base = []) => uniq([...base, ...(H.valori[campo] || [])]);
  const histItems = (campo, base = []) => () => histVals(campo, base).map(text => ({ text }));

  /* ---------- il testo del verbale (come nei modelli Word) ---------- */
  function docOf(v) {
    const d = v.dati, g = k => str(d[k]), t = v.tipo, B = BLANK, kv = (k, x) => ({ t: "kv", k, v: x || B });
    const checks = (opts, sel) => ({ t: "checks", items: opts.map(o => ({ s: o, on: (sel || []).includes(o) })).concat([{ s: "Altro: " + (g("altro") || B), on: !!g("altro") }]) });
    const b = [];
    if (t === "trasferimento") {
      const righe = righeTrasferimento(d);
      const cols = [["APPARATO", "nome", 2.7], ["ASSEGNATARIO", "assegnatario", 2.3], ["MATRICOLA", "matricola", 1.7], ["S/N", "seriale", 2.3]].filter(c => c[1] === "nome" || c[1] === "seriale" || righe.some(r => r[c[1]]));
      b.push({ t: "title", s: "VERBALE DI TRASFERIMENTO APPARATO INFORMATICO" },
        { t: "p", s: `In data ${g("data") || B} si dispone il trasferimento ${righe.length > 1 ? "dei seguenti beni informatici:" : "del seguente bene informatico:"}` },
        { t: "h", s: "DATI APPARATO" }, { t: "table", head: cols.map(c => c[0]), rows: righe.map(r => cols.map(c => r[c[1]])), weights: cols.map(c => c[2]) });
      if (g("contatti")) b.push(kv("Contatti dell'assegnatario", g("contatti")));
      b.push({ t: "h", s: "SEDE/UFFICIO DI PROVENIENZA" }, kv("Struttura", g("provenienza")),
        { t: "h", s: "SEDE/UFFICIO DI DESTINAZIONE" }, kv("Struttura", g("destinazione")),
        { t: "h", s: "MOTIVAZIONE DEL TRASFERIMENTO" }, checks(MOTIVI.trasferimento, d.motivi));
      if (g("note")) b.push({ t: "h", s: "NOTE" }, { t: "p", s: g("note") });
      b.push({ t: "p", s: "L'apparato viene trasferito completo degli accessori eventualmente disponibili e nelle condizioni d'uso rilevate al momento della presa in carico per la spedizione." },
        { t: "sigs", left: "Data spedizione: " + (g("data_sped") || g("data") || B) });
    } else if (t === "presa_in_carico") {
      b.push({ t: "title", s: "VERBALE DI CONSEGNA E PRESA IN CARICO DISPOSITIVO INFORMATICO" },
        { t: "p", s: "Il sottoscritto dichiara di consegnare al Servizio CED/IT il seguente dispositivo aziendale per presa in carico tecnica." },
        { t: "h", s: "DATI DEL DISPOSITIVO" }, kv("Tipologia dispositivo", g("tipologia")), kv("Marca e modello", g("marca_modello")), kv("Numero seriale", g("seriale")),
        kv("Utente assegnatario", g("utente")), kv("N° INC", g("inc")), kv("N° RIC", g("ric")));
      if ((d.materiale || []).length) b.push({ t: "h", s: "ELENCO MATERIALE CONSEGNATO" }, { t: "list", items: d.materiale });
      b.push({ t: "h", s: "MOTIVAZIONE DELLA CONSEGNA" }, checks(MOTIVI.presa_in_carico, d.motivi),
        { t: "p", s: "Il dispositivo viene consegnato al personale CED/IT per la sostituzione, riconfigurazione, dismissione o gestione inventariale secondo le procedure aziendali previste." },
        { t: "p", s: "A seguito della presa in carico, il dispositivo verrà custodito e conservato presso i locali del CED/IT in ambiente chiuso e accessibile esclusivamente al personale autorizzato." },
        { t: "p", s: "Con la firma del presente verbale, l’utente dichiara di aver consegnato il dispositivo sopra indicato completo di eventuali accessori in dotazione e solleva il personale tecnico da responsabilità successive alla presa in carico." },
        { t: "p", s: "N.B. Il Servizio CED/IT prende in carico il dispositivo nello stato in cui viene consegnato." },
        { t: "sigs", left: "Data consegna: " + (g("data") || B) });
    } else if (t === "assegnazione") {
      b.push({ t: "title", s: "VERBALE DI ASSEGNAZIONE MATERIALE INFORMATICO" },
        { t: "p", s: `Con la presente si certifica che, in data odierna, ${fraseAssegnatario(g("titolo"), g("utente")) || B} con matricola: ${g("matricola") || B} è stato assegnato il seguente materiale aziendale:` },
        { t: "h", s: "Dotazione assegnata" });
      for (const it of d.dotazione || []) b.push({ t: "p", s: (str(it.tipo) + (str(it.modello) ? " " + str(it.modello) : "")).trim(), bold: true }, { t: "p", s: righeDotazione(it).join("\n") });
      if ((d.accessori || []).length) b.push({ t: "h", s: "Accessori inclusi" }, { t: "list", items: d.accessori });
      b.push({ t: "p", s: "Si attesta che il materiale sopra elencato è stato consegnato in buono stato, completo di tutti gli accessori e perfettamente funzionante." },
        { t: "sigs", left: "Data Assegnazione: " + (g("data") || B) });
    } else if (t === "smarrimento_furto") {
      const furto = g("evento").toLowerCase().startsWith("furto"), mobile = eMobile(g("tipologia")), titolo = g("titolo");
      const sott = TITOLI_FEMMINILI.includes(titolo.toLowerCase()) ? "La sottoscritta" : titolo ? "Il sottoscritto" : "Il/La sottoscritto/a";
      const nome = [titolo, g("utente").replace(/\s*\(.*?\)/g, "").trim()].filter(Boolean).join(" ");
      const den = g("denuncia") || DENUNCE[0], senza = den === DENUNCE[2], sl1 = x => g(x).replace(/\s*\n\s*/g, " ");
      const frase = senza ? `${sott} dichiara di non aver presentato denuncia.` : den === DENUNCE[1] ? `${sott} si impegna a consegnare copia della denuncia appena disponibile.` : "Copia della denuncia è allegata al presente verbale.";
      const richiesta = mobile ? `${sott} chiede il blocco immediato della SIM e dell'apparato e si impegna a riconsegnare il dispositivo al Servizio CED/IT qualora venga ritrovato.`
        : `${sott} chiede la disattivazione del dispositivo e delle relative credenziali di accesso e si impegna a riconsegnarlo al Servizio CED/IT qualora venga ritrovato.`;
      b.push({ t: "title", s: "DICHIARAZIONE DI SMARRIMENTO O FURTO DI DISPOSITIVO INFORMATICO" },
        { t: "h", s: "DATI DEL DICHIARANTE" }, kv("Nome e cognome", nome), kv("Matricola", g("matricola")), kv("Struttura/sede", g("sede")),
        { t: "h", s: "EVENTO" }, { t: "checks", items: [{ s: "Smarrimento", on: !furto }, { s: "Furto", on: furto }] },
        kv("Data dell'evento", g("data_evento")), kv("Luogo", g("luogo")), kv("Circostanze", sl1("circostanze")),
        { t: "h", s: "DATI DEL DISPOSITIVO" }, kv("Tipologia dispositivo", g("tipologia")), kv("Marca e modello", g("marca_modello")), kv(etichettaCodice(g("tipologia")), g("seriale")));
      if (mobile) b.push(kv("Numero di telefono", g("numero")), kv("SIM (ICCID)", g("sim")), kv("Operatore", g("operatore")));
      b.push({ t: "h", s: "DENUNCIA" });
      if (!senza) b.push(kv("Presentata presso", `${g("den_autorita") || BLANK_BREVE}, in data ${g("den_data") || BLANK_BREVE}, n. ${g("den_numero") || BLANK_BREVE}`));
      b.push({ t: "p", s: frase }, { t: "h", s: "DICHIARAZIONE" },
        { t: "p", s: `${sott} dichiara, sotto la propria responsabilità, di aver subito ${furto ? "il furto" : "lo smarrimento"} del dispositivo aziendale sopra indicato, assegnato in dotazione, nelle circostanze sopra riportate.` },
        { t: "p", s: richiesta },
        { t: "p", s: "Il Servizio CED/IT prende in carico la presente dichiarazione per le procedure di blocco e di eventuale sostituzione del dispositivo." },
        { t: "sigs", left: "Data: " + (g("data") || B) });
    } else if (t === "censimento") {
      const citta = g("sede_citta") || settings.sede_citta || "", ind = g("indirizzo") || settings.indirizzo || "", cap = g("cap") || settings.cap || "";
      const tecnico = g("tecnico") || settings.tecnico || "", col = g("col_codice") || "IMEI";
      const descr = g("descrizione") || lowerFirst(g("oggetto"));
      const righe = d.apparati || [];
      const conMarca = !righe.length || righe.some(r => str(r.marca)), conDescr = righe.some(r => str(r.descrizione));
      const cc = [["N.", "n", 1], ["Marca", "marca", 3], [conMarca ? "Modello" : "Marca/Modello", "modello", 3.5], ["Descrizione", "descrizione", 4], [col, "codice", 5]].filter(c => (c[1] !== "marca" || conMarca) && (c[1] !== "descrizione" || conDescr));
      b.push({ t: "p", s: "Oggetto: Verbale di censimento materiale informatico rinvenuto presso il CED - " + (g("oggetto") || B), bold: true });
      if (citta) b.push({ t: "p", s: "Sede INAIL " + citta });
      if (ind) b.push({ t: "p", s: ind });
      if (cap || citta) b.push({ t: "p", s: [cap, citta].filter(Boolean).join(", ") });
      b.push({ t: "p", s: `In data ${g("data") || B}, nell'ambito delle attività di riordino e ricognizione del locale CED della sede INAIL di ${citta || B}, il sottoscritto ${tecnico || B}, tecnico del presidio informatico, ha rinvenuto materiale elettronico non in uso costituito da ${descr || B}.` },
        { t: "p", s: "Al fine di garantire la tracciabilità dei beni presenti presso il locale CED, è stato effettuato il censimento dei dispositivi rinvenuti, con rilevazione dei relativi " + (CODICI_FRASE[col.toLowerCase()] || col) + " ove disponibili." },
        { t: "p", s: "Si precisa che il presente documento ha esclusivamente finalità di ricognizione e inventariazione del materiale rinvenuto durante le attività di riordino del locale tecnico." });
      if (g("collega")) b.push({ t: "p", s: `A seguito delle indicazioni ricevute dal collega ${g("collega")}, il materiale è stato individuato quale materiale destinato alle procedure di dismissione e smaltimento RAEE secondo le procedure vigenti.` });
      b.push({ t: "p", s: "Il presente verbale viene redatto al fine di documentare l'effettiva presenza dei dispositivi sottoelencati alla data del censimento. L'elenco allegato costituisce evidenza del materiale rinvenuto e censito durante le attività di riordino del CED." },
        { t: "p", s: "Il sottoscritto attesta esclusivamente la presenza dei beni sotto riportati alla data della ricognizione. Eventuali successive movimentazioni, trasferimenti, prelievi, dismissioni o mancanze riscontrate dopo la redazione del presente documento non sono riconducibili alle attività di censimento e inventariazione effettuate dal sottoscritto." },
        { t: "h", s: "Elenco materiale censito" },
        { t: "table", head: cc.map(c => c[0]), rows: righe.map((r, i) => cc.map(c => c[1] === "n" ? String(i + 1) : c[1] === "codice" ? (str(r.codice) || "N/D") : str(r[c[1]]))), weights: cc.map(c => c[2]) },
        { t: "p", s: `Totale dispositivi censiti: n. ${righe.length}${g("totale_dettaglio") ? ` (${g("totale_dettaglio")})` : ""}`, bold: true },
        { t: "p", s: "Il presente verbale viene conservato agli atti quale evidenza delle attività di ricognizione e censimento svolte dal sottoscritto, attestando la presenza e la consistenza del materiale rinvenuto presso il CED alla data del rilevamento. La documentazione allegata costituisce riferimento ufficiale dello stato dei beni censiti al momento della verifica." },
        { t: "sigs", left: "Data: " + (g("data") || B) });
    } else if (t === "custodia_dispositivo") {
      b.push({ t: "title", s: "VERBALE DI CONFIGURAZIONE E CUSTODIA DISPOSITIVO INFORMATICO" },
        { t: "p", s: "Il Servizio CED/IT dichiara che il seguente dispositivo aziendale:" },
        kv("Dispositivo", g("dispositivo")), kv("Numero seriale", g("seriale")), kv("Matricola", g("matricola")), kv("Utente assegnatario", nomePulito(g("utente"))), kv("Contatti", g("contatti")),
        { t: "p", s: "è stato regolarmente configurato, aggiornato e predisposto per l’utilizzo secondo gli standard aziendali." },
        { t: "p", s: "Si attesta inoltre che l’utente assegnatario è stato contattato e informato dell’avvenuta configurazione del dispositivo e della disponibilità del PC per il ritiro." },
        { t: "p", s: "A causa dell’impossibilità temporanea dell’utente al ritiro, il dispositivo resterà custodito presso il CED/IT in locale chiuso e accessibile esclusivamente al personale autorizzato, fino alla consegna effettiva." },
        { t: "p", s: "Si precisa che le attività tecniche risultano concluse e che eventuali ritardi nel ritiro del dispositivo non sono imputabili al personale tecnico del CED." });
      if (g("note")) b.push({ t: "p", s: g("note").replace(/\s*\n\s*/g, " ") });
      b.push(kv("Data ricezione dispositivo", g("data_ricezione")), kv("Data configurazione dispositivo", g("data_config")), kv("Data presa visione utente", g("data_visione")),
        { t: "sigs", left: "Data: " + (g("data") || B) });
    } else if (t === "restituzione") {
      const righe = righeRestituzione(d), n = righe.length, dest = [g("dest1"), g("dest2"), g("dest3")], app = n <= 1 ? "dell’apparecchiatura" : "delle apparecchiature";
      const cols = [["DISPOSITIVO", "nome", 2.7], ["ASSEGNATARIO", "assegnatario", 2.3], ["MATRICOLA", "matricola", 1.7], ["S/N", "seriale", 2.3]].filter(c => c[1] === "nome" || c[1] === "seriale" || righe.some(r => r[c[1]]));
      (dest.some(Boolean) ? dest : DESTINATARIO_DCOD).forEach(x => b.push({ t: "p", s: x, right: true }));
      b.push({ t: "p", s: introRestituzione(g("tipo"), n, g("sede_app")) },
        { t: "table", head: cols.map(c => c[0]), rows: righe.map(r => cols.map(c => r[c[1]])), weights: cols.map(c => c[2]) });
      if (n <= 1 && g("sede_app")) b.push({ t: "p", s: "Sede di appartenenza: " + g("sede_app") });
      for (const line of String(d.motivo || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean)) b.push({ t: "p", s: line });
      if (g("collega")) b.push({ t: "p", s: `La spedizione e il rientro ${app} sono stati concordati con la collega ${g("collega")}.` });
      b.push({ t: "p", s: `Si procede pertanto alla restituzione ${app} per la relativa presa in carico.` },
        { t: "p", s: `Si richiede cortesemente un riscontro dell’avvenuta ricezione e della conseguente presa in carico ${app} presso la sede DCOD.` },
        { t: "p", s: "Cordiali saluti." }, { t: "sigs", left: "Data: " + (g("data") || B) });
    }
    return b;
  }

  /* anteprima nella pagina */
  function docHtml(v) {
    const sl = slotsOf(v.tipo);
    return docOf(v).map(b => {
      if (b.t === "title") return `<div class="dt">${esc(b.s)}</div>`;
      if (b.t === "h") return `<div class="dh">${esc(b.s)}</div>`;
      if (b.t === "p") return `<p${b.bold ? ' class="bd"' : ""}${b.right ? ' style="text-align:right"' : ""}>${esc(b.s).replace(/\n/g, "<br>")}</p>`;
      if (b.t === "kv") return `<div class="dk"><b>${esc(b.k)}:</b> ${esc(b.v)}</div>`;
      if (b.t === "checks") return `<div class="dm">${b.items.map(i => `<div>${i.on ? "☒" : "☐"} ${esc(i.s)}</div>`).join("")}</div>`;
      if (b.t === "list") return `<ul>${b.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
      if (b.t === "table") {
        /* colonne corte (matricola, S/N, numeri) non vanno a capo: le altre si adattano */
        const nw = b.head.map((h, i) => Math.max(0, ...b.rows.map(r => str(r[i]).length)) <= 13);
        const st = i => nw[i] ? ' class="nw"' : "";
        return `<table class="dtb"><tr>${b.head.map((h, i) => `<th${st(i)}>${esc(h)}</th>`).join("")}</tr>${b.rows.map(r => `<tr>${r.map((c, i) => `<td${st(i)}>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`;
      }
      if (b.t === "sigs") return `<div class="dk" style="margin-top:12px"><b>${esc(b.left)}</b></div><div class="sg">${sl.map(([k, label, req]) => {
        const img = hasImg(v, k), paper = isPaper(v, k), mine = k === "tecnico";
        /* il caricamento di un'immagine esiste SOLO nel posto del tecnico */
        return `<div class="slot${paper ? " paper" : ""}" data-k="${k}"><div class="sgl">${esc(label)}</div>${img ? `<img src="${v.firme[k]}" alt="firma">` : paper ? `<div class="sgn pp">📄 Firma cartacea<br><small>firmerà a mano sul foglio</small></div>` : `<div class="sgn">${req ? "da firmare" : "facoltativa"}</div>`}
          <button class="btn navy sm" type="button" data-sign="${k}">${img ? "Rifai la firma" : "✍ Firma col dito"}</button>
          ${mine && !img && myFirma ? `<button class="btn sm" type="button" data-mine="1">Usa la mia firma</button>` : ""}
          ${mine ? `<button class="btn sm" type="button" data-upload="${k}">🖼 Carica immagine firma</button>` : ""}
          <label class="chk"><input type="checkbox" data-paper="${k}" ${paper ? "checked" : ""}> Firmerà a mano (cartaceo)</label>
          ${img ? `<button class="btn sm" type="button" data-unsign="${k}">Togli</button>` : ""}</div>`;
      }).join("")}</div>`;
      return "";
    }).join("");
  }

  /* ---------- finestra della firma: a tutto schermo, in orizzontale ---------- */
  /* Col telefono girato in orizzontale il riquadro prende tutto lo schermo. Se l'iPhone ha il blocco
     rotazione, il pulsante «Ruota in orizzontale» ruota il riquadro di 90 gradi (la firma si salva
     comunque dritta, come immagine orizzontale). L'inchiostro è tenuto come tratti, così non si
     perde se lo schermo cambia misura. */
  function signPad(who, label) {
    return new Promise(resolve => {
      const ov = document.createElement("div");
      ov.className = "sigm";
      ov.innerHTML = `<div class="sigr"><div class="sigp"><div class="sigbox"><canvas></canvas><span class="sigline"></span><span class="sigx">✕</span></div></div>
        <div class="sigs"><div class="sgt">${esc(label)}</div>
          <div class="sgh">${who === "utente" ? "Passa il telefono a chi deve firmare. " : ""}Firma con il dito sulla riga.</div>
          <div class="sgm2" id="sgMsg"></div>
          <button class="btn green" type="button" id="sgOk">✔ Conferma</button>
          <button class="btn" type="button" id="sgClear">Cancella</button>
          <button class="btn" type="button" id="sgRot">↻ Ruota in orizzontale</button>
          <button class="btn" type="button" id="sgCancel">Annulla</button>
          ${who === "tecnico" ? `<label class="chk"><input type="checkbox" id="sgKeep" ${myFirma ? "" : "checked"}> Ricorda come mia firma</label>` : ""}
        </div></div>`;
      document.body.appendChild(ov);
      const wrap = ov.querySelector(".sigr"), box = ov.querySelector(".sigbox"), c = ov.querySelector("canvas"), g = c.getContext("2d");
      const rotBtn = ov.querySelector("#sgRot"), msg = ov.querySelector("#sgMsg");
      const dpr = Math.min(2, window.devicePixelRatio || 1), INK = "#0b1f4b";
      let rot = 0, size = { w: 0, h: 0 }, strokes = [], cur = null, pid = null, ink = 0;

      /* misura e rotazione del riquadro (rot: 0 dritto, 90 o -90 ruotato) */
      function layout() {
        const W = window.innerWidth, H = window.innerHeight;
        wrap.style.width = (rot ? H : W) + "px"; wrap.style.height = (rot ? W : H) + "px";
        wrap.style.transform = rot === 90 ? `translateX(${W}px) rotate(90deg)` : rot === -90 ? `translateY(${H}px) rotate(-90deg)` : "none";
        const lw = rot ? H : W, lh = rot ? W : H;
        wrap.classList.toggle("land", lw > lh * 1.15);
        const natural = W > H * 1.15;                       // telefono già girato: il pulsante serve solo per tornare indietro
        rotBtn.hidden = natural && rot === 0;
        rotBtn.textContent = rot === 0 ? "↻ Ruota in orizzontale" : rot === 90 ? "⇄ Gira dall'altra parte" : "↺ Torna in verticale";
        fit();
      }
      function fit() {
        const bw = box.clientWidth, bh = box.clientHeight;
        if (!bw || !bh) return;
        if (size.w && strokes.length && (Math.abs(size.w - bw) > 1 || Math.abs(size.h - bh) > 1)) {
          const k = Math.min(bw / size.w, bh / size.h), ox = (bw - size.w * k) / 2, oy = (bh - size.h * k) / 2;
          for (const st of strokes) for (const p of st) { p.x = p.x * k + ox; p.y = p.y * k + oy; p.w *= k; }
        }
        size = { w: bw, h: bh };
        c.width = Math.round(bw * dpr); c.height = Math.round(bh * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = INK; g.fillStyle = INK;
        redraw();
      }
      const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      function seg(st, i) {                                  // tratto liscio fino al punto i
        const a = st[i - 1], b = st[i], m0 = i >= 2 ? mid(st[i - 2], a) : a, m1 = mid(a, b);
        g.lineWidth = b.w; g.beginPath(); g.moveTo(m0.x, m0.y); g.quadraticCurveTo(a.x, a.y, m1.x, m1.y); g.stroke();
      }
      function dot(p) { g.beginPath(); g.arc(p.x, p.y, p.w / 2, 0, 7); g.fill(); }
      function tail(st) { if (st.length < 2) return; const a = st[st.length - 2], b = st[st.length - 1], m = mid(a, b); g.lineWidth = b.w; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(b.x, b.y); g.stroke(); }
      function redraw() {
        g.clearRect(0, 0, size.w, size.h);
        for (const st of strokes) { dot(st[0]); for (let i = 1; i < st.length; i++) seg(st, i); tail(st); }
      }
      /* dal punto toccato sullo schermo al punto del riquadro (anche quando è ruotato) */
      function pos(e) {
        const q = c.getBoundingClientRect();
        if (!rot) return { x: e.clientX - q.left, y: e.clientY - q.top };
        const cx = q.left + q.width / 2, cy = q.top + q.height / 2;
        return rot === 90 ? { x: size.w / 2 + (e.clientY - cy), y: size.h / 2 + (cx - e.clientX) }
                          : { x: size.w / 2 + (cy - e.clientY), y: size.h / 2 + (e.clientX - cx) };
      }
      const width = e => e.pointerType === "pen" && e.pressure ? 1.6 + e.pressure * 2.2 : 2.7;
      c.addEventListener("pointerdown", e => {
        e.preventDefault(); pid = e.pointerId; msg.innerHTML = "";
        try { c.setPointerCapture(pid); } catch (x) { /* niente */ }
        const p = pos(e); p.w = width(e); cur = [p]; strokes.push(cur); dot(p); ink += 2;
      });
      c.addEventListener("pointermove", e => {
        if (!cur || e.pointerId !== pid) return;
        e.preventDefault();
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of (evs.length ? evs : [e])) {
          const p = pos(ev); p.w = width(ev); const l = cur[cur.length - 1];
          cur.push(p); seg(cur, cur.length - 1); ink += Math.hypot(p.x - l.x, p.y - l.y);
        }
      });
      const end = e => { if (!cur || (e && e.pointerId !== pid)) return; tail(cur); cur = null; try { c.releasePointerCapture(pid); } catch (x) { /* niente */ } };
      c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end); c.addEventListener("pointerleave", end);
      ["touchstart", "touchmove"].forEach(n => c.addEventListener(n, e => e.preventDefault(), { passive: false }));

      const onSize = () => layout();
      window.addEventListener("resize", onSize); window.addEventListener("orientationchange", onSize);
      try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {}); } catch (x) { /* iPhone: non si può, c'è il pulsante */ }
      const done = v => {
        window.removeEventListener("resize", onSize); window.removeEventListener("orientationchange", onSize);
        try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (x) { /* niente */ }
        ov.remove(); resolve(v);
      };
      rotBtn.onclick = () => { rot = rot === 0 ? 90 : rot === 90 ? -90 : 0; layout(); };
      ov.querySelector("#sgClear").onclick = () => { strokes = []; cur = null; ink = 0; msg.innerHTML = ""; redraw(); };
      ov.querySelector("#sgCancel").onclick = () => done(null);
      ov.querySelector("#sgOk").onclick = () => {
        const pts = strokes.flat();
        if (!pts.length || ink < 45) return show(msg, "La firma è troppo breve: firma dentro il riquadro.", true);
        let a = 1e9, b2 = 1e9, c2 = -1e9, d = -1e9;
        for (const p of pts) { const w = p.w / 2 + 1; a = Math.min(a, p.x - w); b2 = Math.min(b2, p.y - w); c2 = Math.max(c2, p.x + w); d = Math.max(d, p.y + w); }
        const m = 6, sx = Math.max(0, Math.floor((a - m) * dpr)), sy = Math.max(0, Math.floor((b2 - m) * dpr));
        const sw = Math.min(c.width - sx, Math.ceil((c2 - a + 2 * m) * dpr)), sh = Math.min(c.height - sy, Math.ceil((d - b2 + 2 * m) * dpr));
        const o = document.createElement("canvas"); o.width = Math.max(1, sw); o.height = Math.max(1, sh);
        o.getContext("2d").drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
        const keep = who === "tecnico" && ov.querySelector("#sgKeep") && ov.querySelector("#sgKeep").checked;
        done({ data: o.toDataURL("image/png"), keep });
      };
      layout();
    });
  }

  /* ---------- immagine della firma (SOLO per il tecnico) ---------- */
  /* Da una foto o scansione della firma su foglio chiaro: toglie il fondo (anche con ombre), ritaglia
     i margini e ridimensiona. Restituisce l'immagine PNG con sfondo trasparente. */
  async function imgToSignature(file) {
    const url = URL.createObjectURL(file);
    let img;
    try {
      img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Non riesco ad aprire questa immagine: scegli una foto o un file JPG o PNG.")); i.src = url; });
    } finally { URL.revokeObjectURL(url); }
    const nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh) throw new Error("L'immagine è vuota.");
    const sc = Math.min(1, 1400 / Math.max(nw, nh)), w = Math.max(1, Math.round(nw * sc)), h = Math.max(1, Math.round(nh * sc));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
    const id = cx.getImageData(0, 0, w, h), px = id.data, n = w * h, lum = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) lum[i] = (px[j] * 299 + px[j + 1] * 587 + px[j + 2] * 114) / 1000;
    /* luminosità del foglio in ogni zona (il massimo dei blocchi vicini): così un'ombra non diventa "inchiostro" */
    const bs = Math.max(12, Math.round(Math.max(w, h) / 48)), gw = Math.ceil(w / bs), gh = Math.ceil(h / bs);
    const bm = new Uint8Array(gw * gh);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const k = ((y / bs) | 0) * gw + ((x / bs) | 0); if (lum[i] > bm[k]) bm[k] = lum[i]; }
    const bd = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let m = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = gy + dy, xx = gx + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw && bm[yy * gw + xx] > m) m = bm[yy * gw + xx]; }
      bd[gy * gw + gx] = m;
    }
    const rows = new Uint32Array(h), cols = new Uint32Array(w);
    let inkPx = 0;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const d = bd[((y / bs) | 0) * gw + ((x / bs) | 0)] - lum[i], a = d <= 24 ? 0 : d >= 90 ? 255 : Math.round((d - 24) * 255 / 66), j = i * 4;
      px[j] = 11; px[j + 1] = 31; px[j + 2] = 75; px[j + 3] = a;
      if (a > 40) { inkPx++; rows[y]++; cols[x]++; }
    }
    if (inkPx < 30) throw new Error("Non vedo nessuna firma: usa una foto con la firma scura su un foglio chiaro.");
    if (inkPx > n * 0.45) throw new Error("L'immagine ha troppi segni scuri: usa una foto con la sola firma su un foglio chiaro, senza altro intorno.");
    let x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
    while (x0 < w - 1 && cols[x0] < 2) x0++; while (x1 > x0 && cols[x1] < 2) x1--;
    while (y0 < h - 1 && rows[y0] < 2) y0++; while (y1 > y0 && rows[y1] < 2) y1--;
    cx.putImageData(id, 0, 0);
    const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 900 / Math.max(cw, ch));
    const out = document.createElement("canvas"); out.width = Math.max(1, Math.round(cw * k)); out.height = Math.max(1, Math.round(ch * k));
    out.getContext("2d").drawImage(cv, x0, y0, cw, ch, 0, 0, out.width, out.height);
    return { data: out.toDataURL("image/png"), w: out.width, h: out.height };
  }
  /* finestra per caricare l'immagine della firma. who deve essere "tecnico": per ogni altra persona NON esiste. */
  function sigUpload(who, opts) {
    if (who !== "tecnico") return Promise.resolve(null);
    opts = opts || {};
    return new Promise(resolve => {
      const ov = document.createElement("div");
      ov.className = "sigm up";
      ov.innerHTML = `<div class="sigc"><h3>Immagine della mia firma</h3>
        <div class="hint" style="margin-top:0">Scegli una foto (o un file) della tua firma scritta scura su un foglio chiaro. Ritaglio io i margini e tolgo lo sfondo.</div>
        <label class="btn-like" for="upFile" style="display:block;background:var(--navy);color:#fff;text-align:center;border-radius:10px;padding:13px 16px;font-weight:700;margin:8px 0">🖼 Scegli foto o file…</label>
        <input type="file" id="upFile" accept="image/*" style="position:absolute;left:-9999px;width:1px;height:1px">
        <div id="upMsg"></div><div id="upPrev"></div>
        ${opts.forceKeep ? "" : `<label class="chk"><input type="checkbox" id="upKeep" ${myFirma ? "" : "checked"}> Ricorda come mia firma (poi basta un tocco)</label>`}
        <button class="btn green" type="button" id="upOk" disabled>✔ Usa questa firma</button>
        <button class="btn" type="button" id="upCancel">Annulla</button></div>`;
      document.body.appendChild(ov);
      let result = null;
      const inp = ov.querySelector("#upFile"), okb = ov.querySelector("#upOk");
      inp.onchange = async () => {
        const f = inp.files && inp.files[0]; inp.value = ""; if (!f) return;
        result = null; okb.disabled = true; ov.querySelector("#upPrev").innerHTML = "";
        show(ov.querySelector("#upMsg"), "Preparo la firma…");
        try {
          result = await imgToSignature(f);
          show(ov.querySelector("#upMsg"), "");
          ov.querySelector("#upPrev").innerHTML = `<div class="upprev"><img src="${result.data}" alt="anteprima firma"></div><div class="hint">Controlla che la firma sia leggibile. Se no, scegli un'altra foto.</div>`;
          okb.disabled = false;
        } catch (err) { show(ov.querySelector("#upMsg"), err.message, true); }
      };
      ov.querySelector("#upCancel").onclick = () => { ov.remove(); resolve(null); };
      okb.onclick = () => { if (!result) return; const k = ov.querySelector("#upKeep"); const keep = opts.forceKeep || !!(k && k.checked); ov.remove(); resolve({ data: result.data, keep }); };
    });
  }

  /* ---------- foto e PDF ---------- */
  async function pdfOf(v) {
    const sl = slotsOf(v.tipo), sigs = [];
    for (const [k, label] of sl) sigs.push({ label, img: v.firme && v.firme[k] ? await HDExport.toJpegImg(v.firme[k], 700, 0.92) : null });
    const photos = [];
    for (const f of v.foto || []) { try { photos.push(await HDExport.toJpegImg(f.data, 1400, 0.82)); } catch (e) { /* foto illeggibile: salto */ } }
    const blocks = docOf(v).map(b => b.t === "sigs" ? { ...b, slots: sigs } : b);
    const extra = v.tipo === "smarrimento_furto" ? { photoTitle: "ALLEGATO: COPIA DELLA DENUNCIA", photoCaps: photos.map((_, i) => `Allegato ${i + 1} di ${photos.length}`) } : {};
    return HDExport.makeDocPdf({ blocks, logo: await HDExport.loadLogo(), photos, ...extra });
  }

  /* ---------- elenco ---------- */
  let cache = [];
  const fmtD = v => (v && /^\d{2}\/\d{2}\/\d{4}$/.test(v)) ? v : (isoToIt(v) || v || "");
  const sortKey = v => itToIso(v.dati.data) + v.modificato;
  const isNewV = (v, last) => (!last || v.modificato > last) && v.modificato !== v.daPC;
  async function render() {
    await loadSettings();
    const last = await getMeta("lastSent");
    cache = (await getAll("verbali")).sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
    const t = $("vTipo").value, q = words($("vSearch").value);
    const list = cache.filter(v => {
      if (t && v.tipo !== t) return false;
      const [s, dt] = riassunto(v.tipo, v.dati);
      const hay = [TIPI[v.tipo].titolo, s, dt, v.dati.data, v.dati.matricola, ticketDi(v.tipo, v.dati)].join(" ").toLowerCase();
      return q.every(w => hay.includes(w));
    });
    $("vCount").textContent = `Verbali: ${list.length} su ${cache.length}. Da inviare al PC: ${cache.filter(v => isNewV(v, last)).length}.`;
    $("vList").innerHTML = list.map(v => {
      const [s, dt] = riassunto(v.tipo, v.dati), signed = isSigned(v), n = (v.foto || []).length;
      return `<div class="card" data-u="${esc(v.uid)}"><h3>${esc(s || TIPI[v.tipo].titolo)}</h3>
        <div class="meta">${esc(TIPI[v.tipo].titolo)} · ${esc(fmtD(v.dati.data))}</div>
        ${dt ? `<div>${esc(dt)}</div>` : ""}
        <div style="margin-top:5px"><span class="tag st-${signed ? "Risolto" : "Aperto"}">${esc(sigLabel(v))}</span>${n ? `<span class="tag">📷 ${n}</span>` : ""}${v.scansione ? `<span class="tag">📎 Foglio firmato</span>` : ""}${isNewV(v, last) ? `<span class="tag st-In-attesa">Da inviare al PC</span>` : `<span class="tag">Già nel PC</span>`}</div></div>`;
    }).join("") || `<div class="hint">Nessun verbale${cache.length ? " con questi filtri" : " ancora: usa uno dei pulsanti qui sopra"}.</div>`;
    $("vList").querySelectorAll(".card").forEach(c => c.onclick = () => showVer(c.dataset.u));
    renderSet();
  }
  $("vTipo").innerHTML = `<option value="">Tutti i verbali</option>` + ORDINE.map(k => `<option value="${k}">${esc(TIPI[k].titolo)}</option>`).join("");
  $("vTipo").addEventListener("change", render); $("vSearch").addEventListener("input", render);
  $("vNew").querySelectorAll("button").forEach(b => b.onclick = () => openForm(b.dataset.t));

  /* miei dati e firma salvata */
  function renderSet() {
    for (const k of SET_KEYS) { const e = $("vs_" + k); if (e && document.activeElement !== e) e.value = settings[k] || ""; }
    $("vsFirma").innerHTML = myFirma ? `<img src="${myFirma}" alt="la mia firma" style="max-height:70px;max-width:100%;background:#fff;border:1px solid var(--border);border-radius:8px;padding:4px">` : `<div class="hint">Nessuna firma salvata.</div>`;
    $("vsSign").textContent = myFirma ? "Cambia la mia firma" : "✍ Fai la mia firma";
    $("vsDel").style.display = myFirma ? "" : "none";
  }
  SET_KEYS.forEach(k => $("vs_" + k).addEventListener("change", async () => { settings[k] = $("vs_" + k).value.trim(); await saveSettings(); }));
  $("vsSign").onclick = async () => {
    const r = await signPad("tecnico", "La mia firma (tecnico)");
    if (r) { myFirma = r.data; await salvaFirma(myFirma); renderSet(); }
  };
  $("vsUp").onclick = async () => {
    const r = await sigUpload("tecnico", { forceKeep: true });
    if (r) { myFirma = r.data; await salvaFirma(myFirma); renderSet(); }
  };
  $("vsDel").onclick = async () => { if (confirm("Togliere la firma salvata dal telefono?")) { myFirma = ""; await setMeta("firmaTecnico", ""); await setMeta("firmaTolta", "1"); renderSet(); } };

  /* ---------- scelta del tipo (dalla scheda utente) ---------- */
  function chooseTipo(u) {
    const m = $("modal");
    m.innerHTML = `<div class="card"><h3>Nuovo verbale</h3><div class="meta">${u ? esc(u.nome) : ""}</div>${ORDINE.map(k => `<button class="btn navy" type="button" data-t="${k}">${esc(TIPI[k].titolo)}</button>`).join("")}<button class="btn" type="button" id="vcClose">Chiudi</button></div>`;
    m.classList.remove("hidden");
    m.querySelectorAll("[data-t]").forEach(b => b.onclick = () => openForm(b.dataset.t, null, u));
    $("vcClose").onclick = () => m.classList.add("hidden");
  }

  /* ---------- modulo ---------- */
  let S = null;
  const userKeyOf = t => ({ trasferimento: "assegnatario", presa_in_carico: "utente", assegnazione: "utente", smarrimento_furto: "utente", custodia_dispositivo: "utente" })[t] || "";
  const luoghi = () => { const f = {}; [...edifici.map(e => e.nome), ...sediList].forEach(n => { n = (n || "").trim(); if (n) f[n.toLowerCase()] = f[n.toLowerCase()] || n; }); return Object.values(f).sort((a, b) => a.localeCompare(b, "it")).map(text => ({ text })); };
  const listItems = arr => () => arr.map(text => ({ text }));

  async function openForm(tipo, rec, prefillUser, ini) {
    await loadSettings();
    H = storico((await getAll("verbali")).sort((a, b) => (b.modificato || "").localeCompare(a.modificato || "")).map(v => ({ tipo: v.tipo, dati: v.dati })));
    const d = rec ? JSON.parse(JSON.stringify(rec.dati)) : {};
    S = { uid: rec ? rec.uid : null, tipo, photos: rec ? (rec.foto || []).map(f => ({ ...f })) : [], apparati: (d.apparati || []).map(r => ({ ...r })), altri: (d.altri_apparati || []).map(r => ({ ...r })), dotazione: (d.dotazione || []).map(r => ({ ...r })), editA: -1 };
    d.data = rec ? itToIso(d.data) : isoDay(new Date());
    d.data_sped = itToIso(d.data_sped);
    for (const k of ["data_ricezione", "data_config", "data_visione"]) d[k] = itToIso(d[k]);
    d.data_evento = itToIso(d.data_evento); d.den_data = itToIso(d.den_data);
    if (!rec) {
      if (tipo === "censimento") for (const k of SET_KEYS) if (settings[k]) d[k] = settings[k];
      if (tipo === "censimento") d.col_codice = "IMEI";
      if (prefillUser) {
        if (tipo === "trasferimento") { d.assegnatario = prefillUser.nome; d.contatti = prefillUser.telefono || ""; }
        if (tipo === "presa_in_carico") d.utente = prefillUser.matricola ? `${prefillUser.nome} (matricola ${prefillUser.matricola})` : prefillUser.nome;
        if (tipo === "assegnazione") { d.utente = prefillUser.nome; d.matricola = prefillUser.matricola || ""; }
        if (tipo === "smarrimento_furto") { d.utente = prefillUser.nome; d.matricola = prefillUser.matricola || ""; d.sede = prefillUser.sede || ""; }
        if (tipo === "custodia_dispositivo") { d.utente = prefillUser.nome; d.matricola = prefillUser.matricola || ""; d.contatti = contattiDi(prefillUser); }
      }
      if (tipo === "restituzione") DESTINATARIO_DCOD.forEach((x, i) => { d["dest" + (i + 1)] = d["dest" + (i + 1)] || x; });
      if (tipo === "smarrimento_furto") { d.evento = d.evento || EVENTI[0]; d.denuncia = d.denuncia || DENUNCE[0]; }
      if (ini) {                                   // dati già pronti (per esempio dall'intervento: persona e ticket)
        Object.assign(d, ini);
        d.data_evento = itToIso(d.data_evento); d.den_data = itToIso(d.den_data);
        S.dotazione = (d.dotazione || []).map(r => ({ ...r })); S.apparati = (d.apparati || []).map(r => ({ ...r })); S.altri = (d.altri_apparati || []).map(r => ({ ...r }));
        for (const k of ["data_ricezione", "data_config", "data_visione"]) d[k] = itToIso(d[k]);
      }
    }
    const val = k => esc(d[k] || "");
    const L = (k, label, o = {}) => `<label for="v_${k}">${label}</label><input id="v_${k}" ${o.attrs || ""} autocomplete="off" autocorrect="off" spellcheck="false" value="${val(k)}">${o.hint ? `<div class="hint">${o.hint}</div>` : ""}`;
    const T = (k, label, hint, rows) => `<label for="v_${k}">${label}</label><textarea id="v_${k}" style="min-height:${rows || 70}px">${esc(Array.isArray(d[k]) ? d[k].join("\n") : (d[k] || ""))}</textarea>${hint ? `<div class="hint">${hint}</div>` : ""}`;
    const motivi = opts => `<label>Motivazione</label>` + opts.map((o, i) => `<label class="chk"><input type="checkbox" data-m="${i}" ${(d.motivi || []).includes(o) ? "checked" : ""}> ${esc(o)}</label>`).join("") + L("altro", "Altro (motivo)", { hint: "Se lo scrivi, la casella «Altro» viene spuntata." });
    const SEL = (k, label, opts) => `<label for="v_${k}">${label}</label><select id="v_${k}">${opts.map(o => `<option value="${esc(o)}"${d[k] === o ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    const DT = (k, label, hint) => `<label for="v_${k}">${label}</label><input id="v_${k}" type="date" value="${esc(d[k] || "")}">${hint ? `<div class="hint">${hint}</div>` : ""}`;
    const RB = (pre, titolo, hint) => `<div class="card vbox"><h3>${titolo} <span id="${pre}N" class="meta"></span></h3><div id="${pre}List"></div>
      <label for="${pre}Noto">Apparato già noto</label><input id="${pre}Noto" autocomplete="off" placeholder="Tocca per sceglierne uno dei verbali precedenti">
      <label for="${pre}Nome">Dispositivo</label><input id="${pre}Nome" autocomplete="off" spellcheck="false">
      <label for="${pre}Ass">Assegnatario</label><input id="${pre}Ass" autocomplete="off" spellcheck="false">
      <div class="row"><div><label for="${pre}Mat">Matricola</label><input id="${pre}Mat" autocomplete="off" autocapitalize="characters" spellcheck="false"></div><div><label for="${pre}Ser">S/N</label><input id="${pre}Ser" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters" data-scan="serial"></div></div>
      <button class="btn navy" type="button" id="${pre}Add">＋ Aggiungi alla tabella</button><div class="hint">${hint}</div></div>`;
    let body = "";
    if (tipo === "trasferimento") body = L("tipologia", "Tipologia *", { attrs: 'autocapitalize="sentences"' }) + `<div class="row"><div>${L("marca_modello", "Marca / Modello")}</div><div>${L("seriale", "Numero di serie", { attrs: 'autocapitalize="characters" data-scan="serial"' })}</div></div>` +
      L("provenienza", "Provenienza (struttura)") + L("destinazione", "Destinazione (struttura)") + L("assegnatario", "Assegnatario", { hint: "Di questo apparato (se c'è). Scegli un utente in lista e compilo i suoi dati." }) + L("matricola", "Matricola", { attrs: 'autocapitalize="characters"', hint: "Dell'assegnatario." }) + L("contatti", "Contatti", { attrs: 'inputmode="tel"' }) +
      RB("vbt", "Altri apparati nello stesso verbale (facoltativo)", "Per spedire più apparati con un solo verbale: ognuno diventa una riga della tabella (nome, assegnatario, matricola, S/N).") +
      motivi(MOTIVI.trasferimento) + T("note", "Note", "", 60) + `<label for="v_data_sped">Data spedizione</label><input id="v_data_sped" type="date" value="${esc(d.data_sped || "")}"><div class="hint">Se la lasci vuota uso la data del verbale.</div>`;
    else if (tipo === "presa_in_carico") body = L("tipologia", "Tipologia dispositivo *") + L("marca_modello", "Marca e modello") + L("seriale", "Numero seriale", { attrs: 'autocapitalize="characters" data-scan="serial"' }) +
      L("utente", "Utente assegnatario *", { hint: "Scegli un utente in lista e compilo i suoi dati." }) + `<div class="row"><div>${L("inc", "N° INC", { attrs: 'autocapitalize="characters"' })}</div><div>${L("ric", "N° RIC", { attrs: 'autocapitalize="characters"' })}</div></div>` +
      T("materiale", "Elenco materiale consegnato", "Una voce per riga (esempio: caricabatterie, cover).", 80) + motivi(MOTIVI.presa_in_carico);
    else if (tipo === "assegnazione") body = L("titolo", "Titolo", { hint: "Facoltativo: scrive «al dott.», «all'avv.», «alla dott.ssa»…" }) + L("utente", "Utente *") + L("matricola", "Matricola", { attrs: 'autocapitalize="characters"' }) +
      `<div class="card vbox"><h3>Dotazione assegnata *</h3><div id="v_dList"></div>
        <label for="v_dTipo">Oggetto</label><input id="v_dTipo" autocomplete="off" value="${esc(TIPI_DOT[0])}">
        <label for="v_dModello">Modello</label><input id="v_dModello" autocomplete="off" spellcheck="false">
        <label for="v_dCodice" id="v_dCodLab">S/N o IMEI</label><input id="v_dCodice" autocomplete="off" autocapitalize="characters" spellcheck="false" data-scan="serial" data-scan-imei-field="v_dTipo" data-scan-imei-re="smartphone|cellulare|telefono">
        <div id="v_dSim" class="hidden"><div class="row"><div><label for="v_dIccid">ICCID</label><input id="v_dIccid" inputmode="numeric" autocomplete="off"></div><div><label for="v_dNumero">Numero</label><input id="v_dNumero" inputmode="tel" autocomplete="off"></div></div></div>
        <button class="btn navy" type="button" id="v_dAdd">＋ Aggiungi alla dotazione</button>
        <div class="hint">Se non scrivi il codice resta una riga ______ da compilare a mano nel Word.</div></div>` + T("accessori", "Accessori inclusi", "Una voce per riga (esempio: zaino porta notebook).", 70);
    else if (tipo === "smarrimento_furto") body = L("titolo", "Titolo", { hint: "Facoltativo: dott., dott.ssa, avv., ing.… (compare davanti al nome)." }) + L("utente", "Dichiarante *", { hint: "Scegli un utente in lista e compilo i suoi dati." }) +
      `<div class="row"><div>${L("matricola", "Matricola", { attrs: 'autocapitalize="characters"' })}</div><div>${L("sede", "Struttura / sede")}</div></div>` +
      SEL("evento", "Che cosa è successo *", EVENTI) + DT("data_evento", "Data dell'evento", "Se non la sai, lasciala vuota.") + L("luogo", "Luogo", { hint: "Dove è successo (esempio: treno, ufficio, auto)." }) + T("circostanze", "Circostanze", "Come è successo, in due righe. Vuoto = riga da compilare a mano.", 70) +
      L("tipologia", "Tipo di dispositivo *", { attrs: 'autocapitalize="sentences"', hint: "Smartphone o Notebook: i dati si compilano da soli." }) + L("marca_modello", "Marca e modello") +
      L("seriale", "IMEI / Numero di serie", { attrs: 'autocapitalize="characters" data-scan="serial"', hint: "IMEI per il cellulare, matricola per il PC." }) +
      `<div class="row"><div>${L("numero", "Numero di telefono", { attrs: 'inputmode="tel"' })}</div><div>${L("operatore", "Operatore")}</div></div>` + L("sim", "SIM (ICCID)", { attrs: 'inputmode="numeric"', hint: "Solo per il cellulare: il numero lungo stampato sulla SIM." }) +
      SEL("denuncia", "Denuncia", DENUNCE) + L("den_autorita", "Presentata presso", { hint: "Esempio: Carabinieri di Firenze." }) + `<div class="row"><div>${DT("den_data", "Data della denuncia")}</div><div>${L("den_numero", "Numero della denuncia")}</div></div>`;
    else if (tipo === "custodia_dispositivo") body = L("utente", "Utente assegnatario *", { hint: "Scegli un utente in lista e compilo i suoi dati." }) + L("matricola", "Matricola", { attrs: 'autocapitalize="characters"' }) +
      L("contatti", "Contatti", { hint: "Telefono – email (li metto io dalla scheda)." }) + L("dispositivo", "Dispositivo *", { hint: "Esempio: Computer portatile DELL 15.5\"." }) +
      L("seriale", "Numero seriale", { attrs: 'autocapitalize="characters" data-scan="serial"' }) + DT("data_ricezione", "Data ricezione dispositivo", "Se la lasci vuota resta una riga da scrivere a mano.") +
      DT("data_config", "Data configurazione dispositivo") + DT("data_visione", "Data presa visione utente", "Di solito si scrive quando l'utente ritira il PC.") +
      T("note", "Nota (facoltativa)", "Se la scrivi compare nel verbale dopo la frase sulle attività concluse.", 60);
    else if (tipo === "restituzione") body = L("dest1", "Destinatario (riga 1)") + L("dest2", "Destinatario (riga 2)") + L("dest3", "Destinatario (riga 3)", { hint: "È già scritto per la DCOD: cambialo se serve." }) +
      L("tipo", "Che cosa restituisci", { hint: "Esempio: tablet, PC, Samsung Chromebook." }) +
      RB("vbr", "Dispositivi da restituire *", "Un dispositivo per riga della tabella. Assegnatario e matricola sono facoltativi: se nessuno li ha, le colonne non compaiono.") +
      L("sede_app", "Sede di appartenenza", { hint: "Esempio: FIRENZE PORTE NUOVE - 21300." }) +
      `<label for="v_preset">Testi pronti</label><select id="v_preset">${MOTIVI_RESTITUZIONE.map((m, i) => `<option value="${i}">${esc(m[0])}</option>`).join("")}</select><button class="btn" type="button" id="v_presetAdd">Inserisci nella motivazione</button>` +
      T("motivo", "Motivazione", "Un capoverso per riga. Puoi scrivere tu o inserire un testo pronto.", 120) + L("collega", "Spedizione concordata con", { hint: "Facoltativo: la collega con cui hai concordato la spedizione." });
    else if (tipo === "censimento") body = L("oggetto", "Oggetto *", { hint: "Esempio: Dispositivi Microsoft Lumia 950" }) + L("descrizione", "Nel testo: «costituito da»", { hint: "Esempio: dispositivi smartphone Microsoft Lumia" }) +
      L("sede_citta", "Sede (città)") + L("indirizzo", "Indirizzo") + `<div class="row"><div>${L("cap", "CAP", { attrs: 'inputmode="numeric"' })}</div><div>${L("tecnico", "Tecnico *")}</div></div>` +
      L("collega", "Indicazioni ricevute da", { hint: "Facoltativo: se lo lasci vuoto la frase sulla dismissione non compare." }) + L("col_codice", "Titolo colonna codice") + L("totale_dettaglio", "Dettaglio del totale", { hint: "Facoltativo, esempio: 6 Samsung Chromebook – 1 Galaxy Book." }) +
      `<div class="card vbox"><h3>Apparecchi censiti <span id="v_nApp" class="meta"></span></h3><div id="v_aList"></div>
        <div class="row"><div><label for="v_aMarca">Marca</label><input id="v_aMarca" autocomplete="off" spellcheck="false"></div><div><label for="v_aModello">Modello</label><input id="v_aModello" autocomplete="off" spellcheck="false"></div></div>
        <label for="v_aDescr">Descrizione (facoltativa)</label><input id="v_aDescr" autocomplete="off" spellcheck="false" placeholder="Esempio: Sala riunioni 1">
        <label for="v_aCodice" id="v_aCodLab">Codice</label><input id="v_aCodice" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters" enterkeyhint="done" data-scan="serial" data-scan-multi="1" data-scan-imei-field="v_col_codice" data-scan-imei-re="^imei$">
        <button class="btn navy" type="button" id="v_aAdd">＋ Aggiungi apparecchio</button>
        <button class="btn" type="button" id="v_aPasteBtn">Incolla un elenco…</button>
        <div id="v_aPasteBox" class="hidden"><textarea id="v_aPaste" placeholder="Una riga per apparecchio. Da Excel: marca, modello, codice. Oppure solo i codici, uno per riga." style="min-height:110px"></textarea><button class="btn navy" type="button" id="v_aPasteOk">Aggiungi le righe</button></div>
        <div class="hint">Marca e modello restano scritti: per i prossimi basta il codice e Invio. La descrizione è facoltativa: se non c'è, la colonna non compare; senza marca resta una sola colonna «Marca/Modello». Tocca una riga per correggerla.</div><div id="v_aWarn"></div></div>`;
    m_open(`<div class="card"><h3>${rec ? "Modifica verbale" : "Nuovo verbale"} · ${esc(TIPI[tipo].titolo)}</h3>
      <div class="hint">* = obbligatorio. Quello che lasci vuoto resta una riga da compilare a mano nel Word.</div>
      <label for="v_data">Data *</label><input id="v_data" type="date" value="${esc(d.data || "")}">
      ${tipo === "presa_in_carico" ? "" : L("ticket", "Ticket collegato (facoltativo)", { attrs: 'autocapitalize="characters"', hint: "Esempio: INC0012345. Compare nell'elenco e collega il verbale all'intervento." })}
      ${body}
      <label>${tipo === "smarrimento_furto" ? "Copia della denuncia (foto o scansione)" : "Foto " + (TIPI[tipo].foto ? "(OBBLIGATORIA: almeno una)" : "(facoltativa)")}</label>
      <input id="v_foto" type="file" accept="image/*" multiple class="hidden">
      <button class="btn" type="button" id="v_btnFoto">📷 Scatta o scegli foto</button><div class="thumbs" id="v_thumbs"></div>
      <div class="hint">${tipo === "smarrimento_furto" ? "Finiscono in fondo al verbale, nella pagina «Allegato: copia della denuncia». Se hai il PDF della denuncia, allegalo dal PC." : "Finiscono in fondo al Word, nella pagina «Allegato fotografico»."}</div>
      <div class="hint"><b>Le firme si fanno dopo aver salvato</b>, nella pagina del verbale.</div>
      <button class="btn green" type="button" id="v_save">Salva verbale</button>
      <button class="btn" type="button" id="v_cancel">Annulla</button><div id="v_msg"></div></div>`);
    wireForm(d);
  }
  const m_open = html => { const m = $("modal"); m.innerHTML = html; m.classList.remove("hidden"); m.scrollTop = 0; };
  const closeModal = () => $("modal").classList.add("hidden");

  function wireForm(d) {
    const t = S.tipo, g = k => { const e = $("v_" + k); return e ? e.value : ""; };
    const ac = (k, fn) => { if ($("v_" + k)) autoComplete($("v_" + k), fn); };
    const setIfEmpty = (k, v) => { const e = $("v_" + k); if (e && v && !e.value.trim()) e.value = v; };
    /* il dato della persona va nel campo se è vuoto o se c'ero io (per la persona di prima): cambiando persona cambiano anche i suoi dati; quello che scrivi tu resta */
    const autoVals = {};
    const autoSet = (k, v) => { const e = $("v_" + k); if (!e) return; v = v || ""; const cur = e.value.trim(); if (!cur || cur === autoVals[k]) { e.value = v; autoVals[k] = v; } };
    const uk = userKeyOf(t);
    const lines = txt => txt.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const luoghiItems = () => uniq([...histVals("provenienza"), ...histVals("destinazione"), ...luoghi().map(x => x.text)]).map(text => ({ text }));
    const collegaItems = () => { const base = userItems(), names = new Set(base.map(i => i.text.toLowerCase())); return [...base, ...histVals("collega").filter(x => !names.has(x.toLowerCase())).map(text => ({ text }))]; };
    let showAll = false;      /* «mostra anche gli altri»: i seriali e gli apparati delle altre persone */
    const serialItems = () => {
      const grp = groupOf(g("tipologia")), seen = new Set(), items = [], who = curUser(), mine = who ? dispositiviUtente(H, who.nome, who).filter(x => x.seriale) : [];
      const add = (ser, tip, mm, ut) => { ser = str(ser); const k = codeKey(ser); if (!ser || seen.has(k)) return; seen.add(k); items.push({ text: ser, hay: [ser, tip, mm, ut].join(" "), sub: [tip, mm, ut && `(${ut})`].filter(Boolean).join(" · "), grp: groupOf(tip) }); };
      const byGrp = a => grp ? [...a.filter(i => i.grp === grp), ...a.filter(i => i.grp !== grp)] : a;
      mine.forEach(x => add(x.seriale, x.tipologia, x.marca_modello, x.utente));
      const mineN = items.length;
      if (mineN && !showAll) return byGrp(items);      // con una persona scelta: solo i suoi
      H.dispositivi.forEach(x => add(x.seriale, x.tipologia, x.marca_modello, x.utente));
      users.forEach(u => { add(u.seriale_pc, "Notebook", "", u.nome); add(u.imei, "Smartphone", "", u.nome); dispositiviUtente({ dispositivi: [] }, u.nome, u).forEach(x => add(x.seriale, x.tipologia, x.marca_modello, x.utente)); });
      return [...byGrp(items.slice(0, mineN)), ...byGrp(items.slice(mineN))];      // prima i suoi, poi gli altri
    };
    ac("tipologia", histItems("tipologia", TIPOLOGIE)); ac("titolo", histItems("titolo", TITOLI_LISTA.filter(Boolean))); ac("sede_citta", histItems("sede_citta", sediList)); ac("col_codice", listItems(COLONNE));
    ac("marca_modello", histItems("marca_modello")); ac("seriale", serialItems); ac("contatti", histItems("contatti"));
    ac("provenienza", luoghiItems); ac("destinazione", luoghiItems);
    ac("dispositivo", histItems("dispositivo")); ac("tipo", histItems("tipo", ["tablet", "PC", "notebook", "smartphone", "Samsung Chromebook"])); ac("sede_app", histItems("sede_app"));
    ac("dest1", histItems("dest1", [DESTINATARIO_DCOD[0]])); ac("dest2", histItems("dest2", [DESTINATARIO_DCOD[1]])); ac("dest3", histItems("dest3", [DESTINATARIO_DCOD[2]]));
    ac("oggetto", histItems("oggetto")); ac("descrizione", histItems("descrizione")); ac("indirizzo", histItems("indirizzo")); ac("cap", histItems("cap"));
    ac("tecnico", histItems("tecnico", [settings.tecnico])); ac("collega", collegaItems);
    if (uk) autoComplete($("v_" + uk), userItems, "Nessun utente in lista: scrivi il nome (oppure importa gli utenti dal PC in Scambio).");
    const curUser = () => {
      if (!uk) return null;
      const raw = g(uk).replace(/\s*\(matricola[^)]*\)\s*$/i, "");
      return raw.trim() ? users.find(u => u.key === keyOf(raw)) : null;
    };

    /* apparati già noti: tipologia, modello e seriale si compilano da soli */
    let devBox = null;
    if (uk && $("v_tipologia")) {
      devBox = document.createElement("div"); devBox.id = "v_devs";
      const wrap = $("v_" + uk).parentNode, hint = wrap.nextElementSibling;
      (hint && hint.classList.contains("hint") ? hint : wrap).insertAdjacentElement("afterend", devBox);
    }
    const applyDevice = (dev, override) => {
      for (const k of ["tipologia", "marca_modello", "seriale"]) { const e = $("v_" + k); if (e && (override || (dev[k] && !e.value.trim()))) e.value = dev[k] || ""; }
      if (uk && dev.utente && !$("v_" + uk).value.trim()) { $("v_" + uk).value = dev.utente; picked(); }
    };
    let ownerKey = null, ownerDevs = [], devAuto = null;
    const drawDevs = (devs, others) => {
      if (!devBox) return;
      const all = others || [];
      devBox.innerHTML = devs.length || all.length ? `<div class="hint">${devs.length ? "Apparati già noti di questa persona: tocca per compilare tipologia, modello e seriale." : "Di questa persona non ho apparati: scegli uno degli altri o scrivi il seriale."}</div><div class="chips">${devs.concat(all).map((x, i) => `<button type="button" data-i="${i}">${esc(etichetta({ ...x, utente: i >= devs.length ? x.utente : "" }))}</button>`).join("")}</div>` + (devs.length || showAll ? `<div class="chips"><button type="button" data-all="1">${showAll ? "Mostra solo i suoi" : "Mostra anche gli altri"}</button></div>` : "") : "";
      devBox.querySelectorAll("button[data-i]").forEach(b => b.onclick = () => applyDevice(devs.concat(all)[+b.dataset.i], true));
      const tg = devBox.querySelector("button[data-all]"); if (tg) tg.onclick = () => { showAll = !showAll; const u = curUser(); if (u) drawDevs(ownerDevs, showAll ? otherDevices(ownerDevs) : []); };
    };
    const otherDevices = mine => { const seen = new Set(mine.map(x => codeKey(x.seriale)).filter(Boolean)); return H.dispositivi.filter(x => x.seriale && !seen.has(codeKey(x.seriale))).slice(0, 40); };
    const userDevices = u => {
      let devs = dispositiviUtente(H, u.nome, u);
      if (t === "smarrimento_furto") devs = [...devs.filter(x => groupOf(x.tipologia) === "phone"), ...devs.filter(x => groupOf(x.tipologia) !== "phone")];      /* prima il cellulare */
      const same = ownerKey === u.key, prev = ownerDevs;
      ownerKey = u.key; ownerDevs = devs;
      drawDevs(devs, showAll ? otherDevices(devs) : []);
      const keys = ["tipologia", "marca_modello", "seriale"], cur = keys.map(k => g(k).trim()), ser = codeKey(cur[2]);
      const mine = !cur.some(Boolean) || (devAuto && cur.join("|") === devAuto) || (!same && ser && prev.some(d => codeKey(d.seriale) === ser));
      if (!mine) return;      // l'hai scritto o scelto tu: non lo tocco
      if (devs.length) { applyDevice(devs[0], true); devAuto = keys.map(k => g(k).trim()).join("|"); }
      else if (cur.some(Boolean)) { keys.forEach(k => { const e = $("v_" + k); if (e) e.value = ""; }); devAuto = null; }      // erano gli apparati della persona di prima
    };
    /* se cambi la tipologia (PC o cellulare) metto il seriale/IMEI giusto della persona */
    const deviceHint = () => {
      const u = curUser(); if (!u || !$("v_tipologia")) return;
      const grp = groupOf(g("tipologia")); if (!grp) return;
      const devs = dispositiviUtente(H, u.nome, u), cur = g("seriale").trim();
      const curDev = cur ? devs.find(x => codeKey(x.seriale) === codeKey(cur)) : null, wanted = devs.filter(x => groupOf(x.tipologia) === grp);
      if (cur && !(curDev && groupOf(curDev.tipologia) !== grp)) return;      // il seriale scritto va bene: non lo tocco
      if (curDev && g("marca_modello").trim() === curDev.marca_modello) $("v_marca_modello").value = "";
      $("v_seriale").value = wanted.length ? wanted[0].seriale : "";
      if (wanted.length && !g("marca_modello").trim()) $("v_marca_modello").value = wanted[0].marca_modello;
    };
    /* assegnazione: per un notebook o uno smartphone propongo il seriale/IMEI della persona */
    let dotAuto = null, dotCardRows = [], loadDotCard = () => {};
    const dotHint = () => {
      const u = t === "assegnazione" ? curUser() : null; if (!u || !$("v_dTipo")) return;
      const cur = $("v_dCodice").value.trim(); if (cur && cur !== dotAuto) return;      // l'hai scritto tu: non lo tocco
      const tip = tipDaDot($("v_dTipo").value), val = tip === "Notebook" ? str(u.seriale_pc) : tip === "Smartphone" ? str(u.imei) : "";
      dotAuto = val; $("v_dCodice").value = val;
    };
    function picked() {
      const u = curUser(); if (!u) return;
      const inp = $("v_" + uk);
      if (t === "trasferimento" || t === "assegnazione" || t === "smarrimento_furto" || t === "custodia_dispositivo") { if (inp.value !== u.nome) inp.value = u.nome; }
      if (t === "trasferimento") { autoSet("contatti", u.telefono); autoSet("matricola", u.matricola); }
      else if (t === "custodia_dispositivo") {
        autoSet("matricola", u.matricola); autoSet("contatti", contattiDi(u));
        const nb = dispositiviUtente(H, u.nome, u).find(x => groupOf(x.tipologia) === "pc");
        if (nb) { autoSet("dispositivo", nomeApparato("", nb.marca_modello)); autoSet("seriale", nb.seriale); }
      }
      else if (t === "presa_in_carico") { const w = u.matricola ? `${u.nome} (matricola ${u.matricola})` : u.nome; if (inp.value !== w) inp.value = w; }
      else if (t === "assegnazione") { autoSet("matricola", u.matricola); autoSet("titolo", H.titoli[u.nome.toLowerCase()] || ""); loadDotCard(u); dotHint(); }
      else if (t === "smarrimento_furto") { autoSet("matricola", u.matricola); autoSet("sede", u.sede); autoSet("titolo", H.titoli[u.nome.toLowerCase()] || ""); }
      if (t === "trasferimento" || t === "presa_in_carico" || t === "smarrimento_furto") userDevices(u);
      deviceHint();
      if (t === "smarrimento_furto") lineaDaScheda();
    }
    /* smarrimento o furto: numero, SIM e operatore della persona (dall'elenco «Linee e SIM»), solo se il dispositivo è un cellulare */
    async function lineaDaScheda() {
      const u = curUser(); if (!u || !$("v_numero")) return;
      let linea = {};
      if (eMobile(g("tipologia"))) {
        let ls = []; try { const R = window.REG, tel = window.RIC ? RIC.cifre(u.telefono) : ""; if (R) ls = (await R.lista("linea")).map(r => r.dati).filter(x => (x.persona && keyOf(x.persona) === u.key) || (tel.length >= 6 && RIC.cifre(x.numero) === tel)); } catch (e) { ls = []; }
        linea = ls.find(x => x.numero) || ls[0] || {}; linea = { ...linea, numero: linea.numero || u.telefono || "" };
      }
      if (curUser() !== u) return;
      for (const k of ["numero", "sim", "operatore"]) autoSet(k, linea[k] || "");
    }
    if (uk) $("v_" + uk).addEventListener("change", () => { if (!curUser()) { ownerKey = null; ownerDevs = []; if (!g(uk).trim()) drawDevs([]); } picked(); });
    if ($("v_tipologia")) { $("v_tipologia").addEventListener("input", deviceHint); $("v_tipologia").addEventListener("change", deviceHint); }
    if (t === "smarrimento_furto") { $("v_tipologia").addEventListener("input", lineaDaScheda); $("v_tipologia").addEventListener("change", lineaDaScheda); ac("luogo", histItems("luogo")); ac("den_autorita", histItems("den_autorita")); ac("operatore", histItems("operatore")); }
    if ($("v_seriale")) $("v_seriale").addEventListener("change", () => { const dev = trovaDispositivo(H, g("seriale"), users); if (dev) applyDevice(dev); });

    /* verbale di censimento: oggetto → descrizione, città → indirizzo e CAP */
    const sedeAuto = {};      // indirizzo e CAP messi da me (non scritti da te): se cambi città li sostituisco
    if (t === "censimento" && !S.uid) for (const k of ["indirizzo", "cap"]) if (str(d[k])) sedeAuto[k] = str(d[k]);
    if (t === "censimento") {
      $("v_oggetto").addEventListener("change", () => { const info = H.oggetti[g("oggetto").trim().toLowerCase()]; if (info) setIfEmpty("descrizione", info.descrizione); });
      $("v_sede_citta").addEventListener("change", () => {
        const citta = g("sede_citta").trim().toLowerCase();
        let info = H.sedi[citta];
        if (!info && citta && citta === str(settings.sede_citta).toLowerCase()) info = { indirizzo: str(settings.indirizzo), cap: str(settings.cap) };
        for (const k of ["indirizzo", "cap"]) {
          const e = $("v_" + k);
          if (e.value.trim() && e.value.trim() === sedeAuto[k]) { e.value = ""; delete sedeAuto[k]; }      // era quello della città di prima
          const nv = info ? str(info[k]) : "";
          if (nv && !e.value.trim()) { e.value = nv; sedeAuto[k] = nv; }
        }
      });
    }

    /* materiale e accessori: voci dei verbali precedenti da aggiungere con un tocco */
    const suggest = k => {
      const ta = $("v_" + k), all = histVals(k); if (!ta || !all.length) return;
      const box = document.createElement("div"), chips = document.createElement("div"), more = document.createElement("input");
      box.id = "v_" + k + "_sug";
      const hint = ta.nextElementSibling; (hint && hint.classList.contains("hint") ? hint : ta).insertAdjacentElement("afterend", box);
      more.placeholder = "Altre voci: tocca per scegliere"; more.autocomplete = "off"; more.setAttribute("autocapitalize", "sentences");
      box.append(chips, more);
      let left = [];
      autoComplete(more, () => left.map(text => ({ text })));
      const have = () => new Set(lines(ta.value).map(x => x.toLowerCase()));
      const add = x => { if (!have().has(x.toLowerCase())) ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, "") + "\n" : "") + x; draw(); };
      const draw = () => {
        const h = have(); left = all.filter(x => !h.has(x.toLowerCase()));
        chips.innerHTML = left.length ? `<div class="hint">Dai verbali precedenti: tocca per aggiungere.</div><div class="chips">${left.slice(0, 8).map((x, i) => `<button type="button" data-i="${i}">＋ ${esc(x)}</button>`).join("")}</div>` : "";
        chips.querySelectorAll("button").forEach(b => b.onclick = () => add(left[+b.dataset.i]));
        more.parentNode.classList.toggle("hidden", left.length <= 8);
      };
      more.addEventListener("change", () => { const x = more.value.trim(); more.value = ""; if (x) add(x); });
      ta.addEventListener("input", draw); draw();
    };
    suggest("materiale"); suggest("accessori");

    /* foto */
    const thumbs = () => {
      $("v_thumbs").innerHTML = S.photos.map((p, i) => `<div><img src="${p.data}" alt=""><button class="x" data-i="${i}" type="button">×</button></div>`).join("");
      $("v_thumbs").querySelectorAll(".x").forEach(b => b.onclick = () => { S.photos.splice(+b.dataset.i, 1); thumbs(); });
    };
    $("v_btnFoto").onclick = () => $("v_foto").click();
    $("v_foto").onchange = async e => {
      for (const f of e.target.files) S.photos.push({ nome: `verbale_${Date.now()}_${S.photos.length + 1}.jpg`, data: await shrink(f, 1600) });
      e.target.value = ""; thumbs();
    };
    thumbs();

    /* censimento: elenco apparecchi */
    if (t === "censimento") {
      const colonna = () => g("col_codice") || "IMEI";
      const draw = () => {
        $("v_nApp").textContent = `(totale: ${S.apparati.length})`;
        $("v_aList").innerHTML = S.apparati.map((r, i) => `<div class="vr" data-i="${i}"><div><b>${i + 1}.</b> ${esc([r.marca, r.modello].filter(Boolean).join(" ") || "—")}${r.descrizione ? " · " + esc(r.descrizione) : ""}<br><small>${esc(r.codice || "(manca il codice)")}</small></div><button type="button" class="x" data-del="${i}">×</button></div>`).join("");
        $("v_aList").querySelectorAll(".vr").forEach(row => row.onclick = e => {
          const i = +row.dataset.i;
          if (e.target.dataset.del !== undefined) { S.apparati.splice(i, 1); return draw(); }
          const r = S.apparati.splice(i, 1)[0]; marcaAuto = ""; $("v_aMarca").value = r.marca; $("v_aModello").value = r.modello; $("v_aDescr").value = r.descrizione || ""; $("v_aCodice").value = r.codice; draw(); $("v_aCodice").focus();
        });
        const av = controllaApparati(S.apparati, colonna());
        $("v_aWarn").innerHTML = av.length ? `<div class="msg err">${esc(av.slice(0, 4).join("\n") + (av.length > 4 ? `\n…e altri ${av.length - 4} da controllare` : ""))}</div>` : "";
        $("v_aCodLab").textContent = colonna();
        $("v_aCodice").setAttribute("inputmode", colonna().toUpperCase() === "IMEI" ? "numeric" : "text");
      };
      let marcaAuto = "";      // marca rimasta scritta dal giro prima (non digitata da te)
      autoComplete($("v_aMarca"), histItems("ap_marca")); autoComplete($("v_aModello"), histItems("ap_modello"));
      $("v_aModello").addEventListener("change", () => {
        const marca = H.modelli[$("v_aModello").value.trim().toLowerCase()], cur = $("v_aMarca").value.trim();
        if (marca && (!cur || cur === marcaAuto)) { $("v_aMarca").value = marca; marcaAuto = marca; }
      });
      const add = () => {
        const marca = $("v_aMarca").value.trim(), modello = $("v_aModello").value.trim(), codice = $("v_aCodice").value.trim();
        if (!(marca || modello || codice)) return;
        const descrizione = $("v_aDescr").value.trim(), riga = { marca, modello, codice };
        if (descrizione) riga.descrizione = descrizione;
        S.apparati.push(riga); marcaAuto = marca; $("v_aCodice").value = ""; $("v_aDescr").value = ""; draw(); $("v_aCodice").focus();
      };
      S.flush = () => { if ($("v_aCodice").value.trim()) add(); };
      $("v_aAdd").onclick = add;
      $("v_aCodice").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });
      $("v_col_codice").addEventListener("change", draw); $("v_col_codice").addEventListener("input", draw);
      $("v_aPasteBtn").onclick = () => { $("v_aPasteBox").classList.toggle("hidden"); $("v_aPaste").focus(); };
      $("v_aPasteOk").onclick = () => { S.apparati.push(...parseApparati($("v_aPaste").value, $("v_aMarca").value.trim(), $("v_aModello").value.trim())); $("v_aPaste").value = ""; $("v_aPasteBox").classList.add("hidden"); draw(); };
      if (S.apparati.length) { const l = S.apparati[S.apparati.length - 1]; $("v_aMarca").value = l.marca; $("v_aModello").value = l.modello; marcaAuto = l.marca; }
      draw();
    }
    /* trasferimento (altri apparati) e restituzione (dispositivi): righe nome, assegnatario, matricola, S/N */
    const wireRows = (pre, get) => {
      const f = k => $(pre + k), esc2 = x => esc(x);
      const draw = () => {
        f("N").textContent = `(totale: ${get().length})`;
        f("List").innerHTML = get().map((r, i) => `<div class="vr" data-i="${i}"><div><b>${i + 1}.</b> ${esc2(r.nome || "—")}${r.assegnatario ? " · " + esc2(r.assegnatario) : ""}<br><small>${esc2([r.matricola, r.seriale].filter(Boolean).join(" · ") || "(senza S/N)")}</small></div><button type="button" class="x" data-del="${i}">×</button></div>`).join("");
        f("List").querySelectorAll(".vr").forEach(row => row.onclick = e => {
          const i = +row.dataset.i;
          if (e.target.dataset.del !== undefined) { get().splice(i, 1); return draw(); }
          const r = get().splice(i, 1)[0]; f("Nome").value = r.nome; f("Ass").value = r.assegnatario; f("Mat").value = r.matricola; f("Ser").value = r.seriale; draw(); f("Ser").focus();
        });
      };
      autoComplete(f("Nome"), histItems("dispositivo")); autoComplete(f("Ass"), userItems);
      f("Ass").addEventListener("change", () => { const u = users.find(x => x.key === keyOf(f("Ass").value)); if (u) { f("Ass").value = u.nome; if (!f("Mat").value.trim()) f("Mat").value = u.matricola || ""; } });
      const noti = () => H.dispositivi.slice(0, 200).map(x => ({ text: etichetta(x), hay: [x.tipologia, x.marca_modello, x.seriale, x.utente].join(" ") }));
      autoComplete(f("Noto"), noti);
      f("Noto").addEventListener("change", () => {
        const x = H.dispositivi.find(y => etichetta(y) === f("Noto").value); if (!x) return;
        f("Nome").value = nomeApparato(x.tipologia, x.marca_modello); f("Ser").value = x.seriale; f("Ass").value = x.utente; f("Noto").value = "";
        const u = users.find(y => y.key === keyOf(x.utente)); f("Mat").value = u ? (u.matricola || "") : "";
      });
      const clear = () => ["Noto", "Nome", "Ass", "Mat", "Ser"].forEach(k => f(k).value = "");
      const add = () => {
        const r = { nome: f("Nome").value.trim(), assegnatario: f("Ass").value.trim(), matricola: f("Mat").value.trim(), seriale: f("Ser").value.trim() };
        if (!ROW4.some(k => r[k])) return;
        get().push(r); clear(); draw();
      };
      f("Add").onclick = add;
      f("Ser").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });
      S.flush = () => { if (["Nome", "Ass", "Mat", "Ser"].some(k => f(k).value.trim())) add(); };
      draw();
    };
    if (t === "trasferimento") wireRows("vbt", () => S.altri);
    if (t === "restituzione") {
      wireRows("vbr", () => S.apparati);
      $("v_presetAdd").onclick = () => { const ta = $("v_motivo"), x = testoMotivoRestituzione(+$("v_preset").value, S.apparati.length > 1); ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, "") + "\n" : "") + x; };
    }
    /* assegnazione: dotazione */
    if (t === "assegnazione") {
      autoComplete($("v_dTipo"), listItems(TIPI_DOT)); autoComplete($("v_dModello"), histItems("dot_modello"));
      const isSim = () => $("v_dTipo").value.toLowerCase().includes("sim");
      const draw = () => {
        $("v_dList").innerHTML = S.dotazione.map((r, i) => `<div class="vr" data-i="${i}"><div><b>${esc([r.tipo, r.modello].filter(Boolean).join(" · "))}</b><br><small>${esc(righeDotazione(r).join(" · "))}</small></div><button type="button" class="x" data-del="${i}">×</button></div>`).join("") || `<div class="hint">Nessun oggetto ancora.</div>`;
        $("v_dList").querySelectorAll(".vr").forEach(row => row.onclick = e => {
          const i = +row.dataset.i;
          if (e.target.dataset.del !== undefined) { S.dotazione.splice(i, 1); return draw(); }
          const r = S.dotazione.splice(i, 1)[0]; $("v_dTipo").value = r.tipo; $("v_dModello").value = r.modello; $("v_dCodice").value = r.codice; $("v_dIccid").value = r.iccid || ""; $("v_dNumero").value = r.numero || ""; sim(); draw();
        });
      };
      const sim = () => { $("v_dSim").classList.toggle("hidden", !isSim()); $("v_dCodLab").textContent = isSim() ? "Codice (facoltativo per la SIM)" : /smartphone|cellulare|telefono/i.test($("v_dTipo").value) ? "IMEI" : "S/N (numero di serie)"; };
      const add = () => {
        const r = { tipo: $("v_dTipo").value.trim(), modello: $("v_dModello").value.trim(), codice: $("v_dCodice").value.trim(), iccid: $("v_dIccid").value.trim(), numero: $("v_dNumero").value.trim() };
        if (!r.tipo) return;
        if (!isSim()) { r.iccid = ""; r.numero = ""; }
        S.dotazione.push(r); ["v_dModello", "v_dCodice", "v_dIccid", "v_dNumero"].forEach(i => $(i).value = ""); draw();
      };
      /* il seriale proposto da me (dalla scheda utente) non è un oggetto da aggiungere in silenzio */
      S.flush = () => { if (["v_dModello", "v_dCodice", "v_dIccid", "v_dNumero"].some(i => $(i).value.trim() && !(i === "v_dCodice" && $(i).value.trim() === dotAuto))) add(); };
      $("v_dAdd").onclick = add;
      $("v_dTipo").addEventListener("input", () => { sim(); dotHint(); }); $("v_dTipo").addEventListener("change", () => { sim(); dotHint(); });
      /* la dotazione della scheda della persona va già nell'elenco; quello che aggiungi o correggi tu resta */
      loadDotCard = u => {
        if (S.dotazione.some(r => !dotCardRows.some(a => JSON.stringify(a) === JSON.stringify(r)))) return;
        const rows = dotazioneDaScheda(u); S.dotazione = rows.map(r => ({ ...r })); dotCardRows = rows.map(r => ({ ...r })); draw();
      };
      sim(); draw();
    }
    $("v_cancel").onclick = () => { const uid = S.uid; closeModal(); if (uid) showVer(uid); };
    $("v_save").onclick = save;
    if (!S.uid && uk && curUser()) {
      const u0 = curUser();
      for (const [k, v] of [["contatti", t === "custodia_dispositivo" ? contattiDi(u0) : u0.telefono], ["matricola", u0.matricola]]) { const e = $("v_" + k); if (e && v && e.value.trim() === v) autoVals[k] = v; }      // messi da me: cambiando persona cambiano
      picked();
    }      // «Nuovo verbale» dalla scheda di un utente: parto già compilato
  }

  function collect() {
    const t = S.tipo, g = k => { const e = $("v_" + k); return e ? e.value.trim() : ""; };
    const lines = k => g(k) ? $("v_" + k).value.split(/\r?\n/).map(x => x.trim()).filter(Boolean) : [];
    const motivi = () => [...$("modal").querySelectorAll("input[data-m]")].filter(c => c.checked).map(c => MOTIVI[t][+c.dataset.m]);
    const d = { data: isoToIt(g("data")) };
    if (t !== "presa_in_carico") d.ticket = g("ticket");
    if (t === "trasferimento") Object.assign(d, { tipologia: g("tipologia"), marca_modello: g("marca_modello"), seriale: g("seriale"), provenienza: g("provenienza"), destinazione: g("destinazione"), assegnatario: g("assegnatario"), contatti: g("contatti"), altro: g("altro"), note: g("note"), data_sped: isoToIt(g("data_sped")), motivi: motivi(), matricola: g("matricola"), altri_apparati: S.altri.map(r => ({ ...r })) });
    if (t === "presa_in_carico") Object.assign(d, { tipologia: g("tipologia"), marca_modello: g("marca_modello"), seriale: g("seriale"), utente: g("utente"), inc: g("inc"), ric: g("ric"), altro: g("altro"), materiale: lines("materiale"), motivi: motivi() });
    if (t === "assegnazione") Object.assign(d, { titolo: g("titolo"), utente: g("utente"), matricola: g("matricola"), dotazione: S.dotazione.map(r => ({ ...r })), accessori: lines("accessori") });
    if (t === "smarrimento_furto") Object.assign(d, { titolo: g("titolo"), utente: g("utente"), matricola: g("matricola"), sede: g("sede"), evento: g("evento"), data_evento: isoToIt(g("data_evento")), luogo: g("luogo"), circostanze: g("circostanze"),
      tipologia: g("tipologia"), marca_modello: g("marca_modello"), seriale: g("seriale"), numero: g("numero"), sim: g("sim"), operatore: g("operatore"), denuncia: g("denuncia"), den_autorita: g("den_autorita"), den_data: isoToIt(g("den_data")), den_numero: g("den_numero") });
    if (t === "censimento") Object.assign(d, { oggetto: g("oggetto"), descrizione: g("descrizione"), sede_citta: g("sede_citta"), indirizzo: g("indirizzo"), cap: g("cap"), tecnico: g("tecnico"), collega: g("collega"), col_codice: g("col_codice") || "IMEI", totale_dettaglio: g("totale_dettaglio"), apparati: S.apparati.map(r => ({ ...r })) });
    if (t === "custodia_dispositivo") Object.assign(d, { utente: g("utente"), matricola: g("matricola"), contatti: g("contatti"), dispositivo: g("dispositivo"), seriale: g("seriale"), note: g("note"),
      data_ricezione: isoToIt(g("data_ricezione")), data_config: isoToIt(g("data_config")), data_visione: isoToIt(g("data_visione")) });
    if (t === "restituzione") Object.assign(d, { dest1: g("dest1"), dest2: g("dest2"), dest3: g("dest3"), tipo: g("tipo"), sede_app: g("sede_app"), motivo: g("motivo"), collega: g("collega"), apparati: S.apparati.map(r => ({ ...r })) });
    return d;
  }
  function validate(d) {
    if (!$("v_data").value) return "Scrivi la data del verbale.";
    const t = S.tipo;
    if (t === "trasferimento" && !d.tipologia) return "Scrivi la tipologia dell'apparato (esempio: Notebook).";
    if (t === "presa_in_carico") { if (!d.tipologia) return "Scrivi la tipologia del dispositivo (esempio: Notebook)."; if (!d.utente) return "Scrivi l'utente assegnatario."; }
    if (t === "assegnazione") { if (!d.utente) return "Scrivi il nome dell'utente a cui assegni il materiale."; if (!d.dotazione.length) return "Aggiungi almeno un oggetto alla dotazione assegnata."; }
    if (t === "smarrimento_furto") {
      if (!d.utente) return "Scrivi il nome di chi dichiara lo smarrimento o il furto.";
      if (!d.tipologia) return "Scrivi il tipo di dispositivo (esempio: Smartphone o Notebook).";
      if (d.denuncia === DENUNCE[0] && !S.photos.length) return "Hai scelto «Allegata al verbale» ma non c'è nessuna copia della denuncia.\nAggiungi la foto o la scansione, oppure scegli «Da consegnare appena disponibile».";
    }
    if (t === "custodia_dispositivo") {
      if (!d.utente) return "Scrivi l'utente assegnatario.";
      if (!d.dispositivo) return "Scrivi il dispositivo (esempio: Computer portatile DELL 15.5\").";
    }
    if (t === "restituzione" && !d.apparati.length) return "Aggiungi almeno un dispositivo da restituire.";
    if (t === "censimento") {
      if (!d.oggetto) return "Scrivi l'oggetto del verbale (esempio: Dispositivi Microsoft Lumia 950).";
      if (!d.tecnico) return "Scrivi il nome del tecnico che redige il verbale.";
      if (!d.apparati.length) return "Aggiungi almeno un apparecchio all'elenco.";
    }
    if (TIPI[t].foto && !S.photos.length) return `Per il ${TIPI[t].titolo.toLowerCase()} la foto è obbligatoria: allega almeno una foto.`;
    return "";
  }
  async function save() {
    if (S.flush) S.flush();
    const d = collect(), err = validate(d);
    if (err) { show($("v_msg"), err, true); $("v_msg").scrollIntoView({ block: "center" }); return; }
    if (S.tipo === "censimento") {
      const av = controllaApparati(d.apparati, d.col_codice);
      if (av.length && !confirm("Ci sono punti da controllare:\n\n" + av.slice(0, 8).join("\n") + (av.length > 8 ? "\n…" : "") + "\n\nSalvo comunque il verbale?")) return;
    }
    const old = S.uid ? await getKey("verbali", S.uid) : null, now = nowIso();
    const gemello = await cercaDoppio(S.tipo, d, S.uid);
    if (gemello) {
      const sc = await ask3("Questo verbale c'è già", `Hai già un verbale uguale (${TIPI[gemello.tipo].titolo}, ${gemello.soggetto}${gemello.dettaglio ? " · " + gemello.dettaglio : ""}, del ${fmtD(gemello.data)}).`, ["Apri quello già fatto", "Salvo lo stesso", "Torna a modificare"]);
      if (sc === 0) { closeModal(); await render(); showVer(gemello.uid); return; }
      if (sc !== 1) return;
    }
    let firme = old ? { ...(old.firme || {}) } : {};
    if (old && Object.keys(firme).length && (!sameDati(old.dati, d) || (old.foto || []).length !== S.photos.length) &&
        confirm("Questo verbale è già firmato e hai cambiato dei dati.\n\nOK = tolgo le firme (da rifare sul testo nuovo)\nAnnulla = tengo le firme")) firme = {};
    const rec = { uid: S.uid || uuid(), tipo: S.tipo, dati: d, foto: S.photos, firme, cartaceo: old ? { ...(old.cartaceo || {}) } : {}, creato: old ? old.creato : now, modificato: now };
    if (old && old.scansione) rec.scansione = old.scansione;                 // il foglio firmato resta collegato anche se correggi i dati
    await put("verbali", rec);
    if (S.tipo === "censimento") { SET_KEYS.forEach(k => { if (d[k]) settings[k] = d[k]; }); await saveSettings(); }
    closeModal(); await render(); showVer(rec.uid, true);
  }

  /* un verbale uguale a questo già nell'elenco (stesso tipo, persona, apparecchio e giorno) */
  async function cercaDoppio(tipo, d, ignoraUid) {
    const [s0, dt0] = riassunto(tipo, d);
    const righe = (await getAll("verbali")).map(v => { const [s1, dt1] = riassunto(v.tipo, v.dati); return { uid: v.uid, tipo: v.tipo, soggetto: s1, dettaglio: dt1, data: itToIso(v.dati.data) }; });
    return trovaDoppio(righe, tipo, s0, dt0, itToIso(d.data), ignoraUid || "");
  }
  /* una domanda con tre bottoni: risponde 0, 1 o 2 (e -1 se chiudi) */
  function ask3(titolo, testo, bottoni) {
    return new Promise(res => {
      const ov = document.createElement("div");
      ov.style.cssText = "position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px";
      ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", titolo);
      ov.innerHTML = `<div class="card" style="max-width:420px;width:100%"><h3>${esc(titolo)}</h3><div style="margin:6px 0 10px">${esc(testo)}</div>${bottoni.map((b, i) => `<button class="btn ${i === 0 ? "navy" : ""}" type="button" data-i="${i}">${esc(b)}</button>`).join("")}</div>`;
      document.body.appendChild(ov);
      ov.querySelectorAll("[data-i]").forEach(b => b.onclick = () => { ov.remove(); res(+b.dataset.i); });
    });
  }
  function fileDaDataUrl(url, nome) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(url || ""); if (!m) return null;
    const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new File([u], nome, { type: m[1] || "application/octet-stream" });
  }

  /* ---------- pagina del verbale (anteprima + firme) ---------- */
  async function showVer(uid, justSaved) {
    const v = await getKey("verbali", uid); if (!v) return;
    await loadSettings();
    const m = $("modal"), top = m.scrollTop, last = await getMeta("lastSent");
    m.innerHTML = `<div class="card"><h3>${esc(TIPI[v.tipo].titolo)}</h3>
      <div class="meta">${esc(sigLabel(v))} · ${isNewV(v, last) ? "da inviare al PC" : "già nel PC"}</div>
      ${justSaved ? `<div class="msg">Verbale salvato. Fai firmare qui sotto.</div>` : ""}
      <div class="dc">${docHtml(v)}</div>
      ${(v.foto || []).length ? `<label>Foto (${v.foto.length})</label><div class="thumbs">${v.foto.map(f => `<div><img src="${f.data}" alt=""></div>`).join("")}</div>` : ""}
      ${ticketDi(v.tipo, v.dati) ? `<div class="meta" style="margin-top:6px">Ticket ${esc(ticketDi(v.tipo, v.dati))}</div><button class="btn" type="button" id="vdTk">🔗 Interventi di questo ticket</button>` : ""}
      <label>Foglio firmato a mano</label>
      ${v.scansione ? `<div class="hint">📎 Scansione collegata (${Math.max(1, Math.round(v.scansione.data.length * 0.75 / 1024))} KB). Va al PC con il verbale e finisce nella cartella della persona.</div><button class="btn" type="button" id="vdScanSend">📎 Apri o condividi la scansione</button><button class="btn" type="button" id="vdScanDel">Togli la scansione</button>` : ""}
      <button class="btn" type="button" id="vdScan">📷 ${v.scansione ? "Rifai la scansione" : "Scansiona il foglio firmato"}</button>
      <div class="hint">Foto del foglio → lo raddrizzo, lo faccio in bianco e nero e lo salvo come PDF.</div>
      <button class="btn navy" type="button" id="vdShare">📤 Condividi (Mail, AirDrop, WhatsApp…)</button>
      <button class="btn" type="button" id="vdPdf">📄 Crea PDF (copia per il telefono)</button>
      <button class="btn navy" type="button" id="vdEdit">Modifica i dati</button>
      <button class="btn red" type="button" id="vdDel">Elimina dal telefono</button>
      <button class="btn" type="button" id="vdClose">Chiudi</button><div id="vdMsg"></div>
      <div class="hint">Il Word con le firme dentro si crea sul PC: manda il verbale da Scambio › Prepara file per il PC. L'eliminazione vale solo qui.</div></div>`;
    m.classList.remove("hidden"); m.scrollTop = justSaved ? 0 : top;
    $("vdClose").onclick = () => { closeModal(); render(); };
    $("vdEdit").onclick = () => openForm(v.tipo, v);
    $("vdDel").onclick = async () => { if (confirm("Eliminare questo verbale dal telefono?\nSe è già stato importato nel PC, nel PC resta.")) { await del("verbali", uid); closeModal(); render(); } };
    $("vdPdf").onclick = async () => {
      show($("vdMsg"), "Creo il PDF…");
      try {
        const bytes = await pdfOf(v), file = new File([bytes], fileStem(v) + ".pdf", { type: "application/pdf" });
        if (await deliver(file, $("vdMsg"))) show($("vdMsg"), "PDF creato: " + file.name);
      } catch (err) { show($("vdMsg"), "Non sono riuscito a creare il PDF: " + err.message, true); }
    };
    const nomeFile = () => fileStem(v);
    $("vdShare").onclick = async () => {
      show($("vdMsg"), "Preparo i file…");
      try {
        const files = [new File([await pdfOf(v)], nomeFile() + ".pdf", { type: "application/pdf" })];
        if (v.scansione) { const f = fileDaDataUrl(v.scansione.data, nomeFile() + " - firmato.pdf"); if (f) files.push(f); }
        const testo = TIPI[v.tipo].titolo + " - " + (riassunto(v.tipo, v.dati)[0] || "");
        if (navigator.canShare && navigator.canShare({ files })) {
          try { await navigator.share({ files, title: testo, text: testo }); show($("vdMsg"), "Pronto: scegli dove mandarlo."); return; }
          catch (e) { if (e && e.name === "AbortError") { show($("vdMsg"), "Invio annullato.", true); return; } }
        }
        for (const f of files) await deliver(f, $("vdMsg"));
        show($("vdMsg"), files.length > 1 ? "Ho scaricato il verbale e la scansione." : "Ho scaricato il PDF: " + files[0].name);
      } catch (err) { show($("vdMsg"), "Non sono riuscito a preparare i file: " + err.message, true); }
    };
    if ($("vdTk")) $("vdTk").onclick = () => {
      const tk = ticketDi(v.tipo, v.dati).replace(/^[A-Z]+/, "");
      closeModal(); $("rReset").onclick(); $("rTicketNo").value = tk; $("rTicketNo").dispatchEvent(new Event("input")); go("reg");
    };
    $("vdScan").onclick = async () => {
      if (!window.HDScan) return show($("vdMsg"), "La scansione non è disponibile in questa versione dell'app.", true);
      const r = await HDScan.scansiona({ titolo: "Foglio firmato · " + TIPI[v.tipo].breve });
      if (!r) return;
      store(cur => {
        cur.scansione = { nome: "scansione_firmata.pdf", data: r.pdf };
        const c = { ...(cur.cartaceo || {}) };                       // il foglio è firmato a mano: i posti firma ancora vuoti diventano «a mano sul foglio»
        for (const k of needSigned(cur.tipo)) if (!hasImg(cur, k)) c[k] = true;
        cur.cartaceo = c;
      });
    };
    if ($("vdScanSend")) $("vdScanSend").onclick = async () => { const f = fileDaDataUrl(v.scansione.data, nomeFile() + " - firmato.pdf"); if (f && await deliver(f, $("vdMsg"))) show($("vdMsg"), "Scansione pronta: " + f.name); };
    if ($("vdScanDel")) $("vdScanDel").onclick = () => { if (confirm("Togliere la scansione dal verbale?\nLe firme «a mano sul foglio» restano come sono.")) store(cur => { delete cur.scansione; }); };
    const store = async fn => { const cur = await getKey("verbali", uid); fn(cur); cur.modificato = nowIso(); delete cur.daPC; await put("verbali", cur); await render(); showVer(uid); };
    const slotLabel = k => slotsOf(v.tipo).find(s => s[0] === k)[1];
    m.querySelectorAll("[data-sign]").forEach(b => b.onclick = async () => {
      const k = b.dataset.sign, r = await signPad(k, slotLabel(k));
      if (!r) return;
      if (r.keep) { myFirma = r.data; await salvaFirma(myFirma); }
      store(cur => setFirma(cur, k, r.data));
    });
    m.querySelectorAll("[data-mine]").forEach(b => b.onclick = () => store(cur => setFirma(cur, "tecnico", myFirma)));
    m.querySelectorAll("[data-upload]").forEach(b => b.onclick = async () => {
      const k = b.dataset.upload;
      if (k !== "tecnico") return;                      // l'immagine della firma è solo del tecnico
      const r = await sigUpload(k);
      if (!r) return;
      if (r.keep) { myFirma = r.data; await salvaFirma(myFirma); }
      store(cur => setFirma(cur, k, r.data));
    });
    m.querySelectorAll("[data-paper]").forEach(b => b.onchange = () => {
      const k = b.dataset.paper;
      if (b.checked) {
        if (hasImg(v, k) && !confirm("C'è già una firma. Passo a «firma a mano sul foglio» e la tolgo?")) { b.checked = false; return; }
        store(cur => { const f = { ...(cur.firme || {}) }; delete f[k]; cur.firme = f; cur.cartaceo = { ...(cur.cartaceo || {}), [k]: true }; });
      } else store(cur => { const c = { ...(cur.cartaceo || {}) }; delete c[k]; cur.cartaceo = c; });
    });
    m.querySelectorAll("[data-unsign]").forEach(b => b.onclick = () => store(cur => { const f = { ...(cur.firme || {}) }; delete f[b.dataset.unsign]; cur.firme = f; }));
  }

  /* ---------- scambio con il PC ---------- */
  async function exportItems(mode, last) {
    const all = await getAll("verbali");
    return (mode === "all" ? all : all.filter(v => isNewV(v, last))).map(v => ({ uid: v.uid, tipo: v.tipo, dati: v.dati, foto: (v.foto || []).map(f => ({ nome: f.nome, data: f.data })), firme: v.firme || {}, cartaceo: v.cartaceo || {}, scansione: v.scansione ? { nome: v.scansione.nome || "scansione_firmata.pdf", data: v.scansione.data } : null, creato: v.creato, modificato: v.modificato }));
  }
  async function countNew(last) { return (await getAll("verbali")).filter(v => isNewV(v, last)).length; }
  async function merge(data, fromPc) {
    let n = 0, a = 0, p = 0, s = 0;
    for (const it of data.verbali || []) {
      if (!it || !it.uid || !TIPI[it.tipo] || !it.dati || typeof it.dati !== "object") { s++; continue; }
      const uid = String(it.uid), cur = await getKey("verbali", uid), mod = str(it.modificato);
      if (cur && !(mod > (cur.modificato || ""))) { p++; continue; }
      const foto = (it.foto || []).filter(f => f && typeof f.data === "string" && f.data.startsWith("data:")).map(f => ({ nome: String(f.nome || "foto.jpg"), data: f.data }));
      const firme = {}, carta = {};
      for (const k of ["tecnico", "utente"]) { const x = it.firme && it.firme[k]; if (typeof x === "string" && x.startsWith("data:image/")) firme[k] = x; }
      for (const k of ["tecnico", "utente"]) if (it.cartaceo && it.cartaceo[k] === true && !firme[k]) carta[k] = true;
      /* dal PC (file versione 6 in poi) le firme arrivate sono quelle giuste: sostituiscono le mie, così «tolta» o «a mano» fatti sul PC valgono anche qui.
         Con file più vecchi si uniscono come prima. */
      const auth = fromPc && (data.versione || 0) >= 6;
      let firmeOut = auth ? firme : { ...(cur ? cur.firme || {} : {}), ...firme }, cartaOut = auth ? carta : { ...(cur ? cur.cartaceo || {} : {}), ...carta };
      for (const k of Object.keys(firmeOut)) if (carta[k]) delete firmeOut[k];       // «a mano» appena deciso toglie la firma vecchia
      for (const k of Object.keys(cartaOut)) if (firmeOut[k]) delete cartaOut[k];    // una firma presente vince su «a mano»
      const rec = { uid, tipo: it.tipo, dati: cleanDati(it.dati), foto: foto.length ? foto : (cur ? cur.foto || [] : []), firme: firmeOut, cartaceo: cartaOut, creato: it.creato || mod || nowIso(), modificato: mod || nowIso() };
      const sc = it.scansione && typeof it.scansione === "object" && typeof it.scansione.data === "string" && it.scansione.data.startsWith("data:application/pdf") ? { nome: String(it.scansione.nome || "scansione_firmata.pdf"), data: it.scansione.data } : null;
      if (sc) rec.scansione = sc; else if (cur && cur.scansione) rec.scansione = cur.scansione;
      if (fromPc) rec.daPC = rec.modificato;
      await put("verbali", rec); cur ? a++ : n++;
    }
    const imp = data.impostazioni_verbali;
    if (imp && typeof imp === "object") {
      await loadSettings(); let ch = false;
      for (const k of SET_KEYS) if (!settings[k] && str(imp[k])) { settings[k] = str(imp[k]); ch = true; }
      if (ch) await saveSettings();
    }
    return { n, a, p, s };
  }

  /* dal dettaglio di un intervento: scelgo il tipo di verbale e parto con la persona e il ticket già scritti */
  function daIntervento(i, u) {
    u = u || {};
    const tk = chiaveTicket(i.ticket), nome = i.utente || "", mat = u.matricola || "";
    const ini = t => t === "trasferimento" ? { assegnatario: nome, contatti: u.telefono || "", ticket: tk }
      : t === "presa_in_carico" ? { utente: mat ? `${nome} (matricola ${mat})` : nome, inc: tk, seriale: u.seriale_pc || "" }
      : t === "assegnazione" ? { utente: nome, matricola: mat, ticket: tk }
      : (t === "smarrimento_furto" || t === "custodia_dispositivo") ? { utente: nome, matricola: mat, ticket: tk } : { ticket: tk };
    const m = $("modal");
    m.innerHTML = `<div class="card"><h3>Nuovo verbale dall'intervento</h3><div class="meta">${esc(nome)}${tk ? " · " + esc(tk) : ""}</div>${ORDINE.map(k => `<button class="btn navy" type="button" data-t="${k}">${esc(TIPI[k].titolo)}</button>`).join("")}<button class="btn" type="button" id="vcClose">Chiudi</button></div>`;
    m.classList.remove("hidden");
    m.querySelectorAll("[data-t]").forEach(b => b.onclick = () => openForm(b.dataset.t, null, null, ini(b.dataset.t)));
    $("vcClose").onclick = () => m.classList.add("hidden");
  }
  const apriNuovo = (tipo, ini, utente) => openForm(tipo, null, utente || null, ini || null);
  const apriModifica = uid => showVer(uid);

  window.VER = { render, chooseTipo, exportItems, countNew, merge, tipi: TIPI, cleanDati, imeiProblem, controllaApparati, parseApparati, docOf, sigUpload, imgToSignature, signPad, impostaFirma, firma: () => myFirma, impostazioni: () => settings,
    chiaveTicket, ticketDi, conTicket, chiaveDoppio, trovaDoppio, cercaDoppio, riassunto, daIntervento, apriNuovo, apriModifica, fileDaDataUrl, ask3, mostra: showVer };
})();
