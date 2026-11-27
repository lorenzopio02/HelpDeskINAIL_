/* Versione 2 - Ticket: numero INC, apertura di ServiceNow, testo da copiare, frasi pronte, link rapidi.
   Stesse regole del programma del PC (rapidi.py): il test v2/parity_rapidi.py le confronta su molti esempi.
   Cosa NON fa, di proposito: non chiede e non salva nessuna password di INAIL o di ServiceNow; non entra in
   ServiceNow (apre solo l'indirizzo nel browser, dove accedi tu); non fa una vera correzione ortografica. */
(function () {
  /* ---------------- numero del ticket ---------------- */
  const TK_RE = /\b([A-Za-z]{2,6})[ \t\-]?(\d{5,9})\b/g, TK_PERFETTO = /^[A-Z]{2,6}\d{5,9}$/;
  function ticketTokens(testo) {
    const out = []; let m; TK_RE.lastIndex = 0;
    const s = String(testo == null ? "" : testo);
    while ((m = TK_RE.exec(s))) { const t = m[1].toUpperCase() + m[2]; if (!out.includes(t)) out.push(t); }
    return out;
  }
  function ticketPrincipale(testo) {
    const t = ticketTokens(testo);
    return t.find(x => x.startsWith("INC")) || t[0] || "";
  }

  /* ---------------- indirizzi ---------------- */
  const URL_SCHEMA = /^(https?):\/\/([^\/?#\s@]+)([\/?#]\S*)?$/i, URL_NUDO = /^((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?::\d{1,5})?)([\/?#]\S*)?$/;
  function puliscUrl(u) {
    u = String(u == null ? "" : u).trim();
    if (!u) return "";
    if (!u.includes("://")) { const m = URL_NUDO.exec(u); return m ? "https://" + m[1] + (m[2] || "") : ""; }
    const m = URL_SCHEMA.exec(u);
    return m ? m[1].toLowerCase() + "://" + m[2] + (m[3] || "") : "";
  }
  function ticketUrl(base, tok) {
    const b = puliscUrl(base); tok = String(tok == null ? "" : tok).trim().toUpperCase();
    if (!b || !TK_PERFETTO.test(tok)) return "";
    if (b.includes("{INC}")) return b.split("{INC}").join(tok);
    return /^https?:\/\/[^\/?#]+/.exec(b)[0] + "/nav_to.do?uri=task.do%3Fsysparm_query%3Dnumber%3D" + tok;
  }

  function homeServicenow(base) {
    const b = puliscUrl(base);
    return b && b.includes("{INC}") ? /^https?:\/\/[^\/?#]+/.exec(b)[0] : b;
  }

  /* ---------------- sistemazione semplice del testo ---------------- */
  const LET = "A-Za-zÀ-ÿ";
  const ABBR = new Set(["ecc", "es", "sig", "sigg", "dott", "dr", "prof", "ing", "avv", "tel", "cell", "n", "nr", "art", "pag", "pagg", "vs", "cfr", "ca", "max", "min", "rif", "ns", "ss", "sw", "hw"]);
  const ERRORI = [["perchè", "perché"], ["poichè", "poiché"], ["affinchè", "affinché"], ["benchè", "benché"], ["finchè", "finché"], ["giacchè", "giacché"], ["purchè", "purché"], ["cosicchè", "cosicché"],
    ["quì", "qui"], ["quà", "qua"], ["sù", "su"], ["sà", "sa"], ["stà", "sta"], ["fà", "fa"], ["và", "va"], ["pò", "po'"]];
  const PAROLE = [["pc", "PC"], ["vpn", "VPN"], ["usb", "USB"], ["lan", "LAN"], ["pdf", "PDF"], ["wifi", "Wi-Fi"], ["outlook", "Outlook"], ["teams", "Teams"], ["windows", "Windows"], ["excel", "Excel"], ["servicenow", "ServiceNow"]];
  const cap = s => s.slice(0, 1).toUpperCase() + s.slice(1);
  const mappa = coppie => { const m = {}; for (const [a, b] of coppie) { m[a] = b; m[cap(a)] = cap(b); } return m; };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const alt = m => Object.keys(m).sort((a, b) => b.length - a.length || (a < b ? -1 : 1)).map(esc).join("|");
  const MAP_ERRORI = mappa(ERRORI), MAP_PAROLE = mappa(PAROLE);
  const RE_ERRORI = new RegExp(`(^|[^${LET}])(${alt(MAP_ERRORI)})(?![${LET}])`, "g");
  const RE_PAROLE = new RegExp(`(^|[^${LET}0-9_@/\\\\.-])(${alt(MAP_PAROLE)})(?![${LET}0-9_@/\\\\-]|\\.[A-Za-z0-9])`, "g");
  const RE_E_ACC = new RegExp(`(^|[^${LET}0-9'])([eE])'(?![${LET}0-9'])`, "g");
  const RE_QUAL = new RegExp(`(^|[^${LET}])([Qq]ual)'([èÈ])(?![${LET}])`, "g");
  const RE_PRIMA_PUNTO = / +([,;.:!?])(?=\s|$)/g;
  const RE_DOPO_VIRGOLA = new RegExp(`([,;])(?=[${LET}])`, "g");
  const RE_FRASE = /(\S+)([.!?]) +([a-zà-ÿ])/g;
  const RE_ELENCO = /^(?:[-*•]|\d+[.)])\s/;
  function sistemaTesto(testo) {
    const t = String(testo == null ? "" : testo).replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/ /g, " ").replace(/\t/g, " ");
    let righe = [];
    for (const riga of t.split("\n")) {
      let r = riga.replace(/ {2,}/g, " ").trim();
      if (r) {
        r = r.replace(RE_ERRORI, (m, a, b) => a + MAP_ERRORI[b]);
        r = r.replace(RE_QUAL, (m, a, b) => a + b + " è");
        r = r.replace(RE_E_ACC, (m, a, b) => a + (b === "E" ? "È" : "è"));
        r = r.replace(RE_PAROLE, (m, a, b) => a + MAP_PAROLE[b]);
        r = r.replace(RE_DOPO_VIRGOLA, "$1 ");
        r = r.replace(RE_PRIMA_PUNTO, "$1");
        r = r.replace(RE_FRASE, (m, w, p, l) => {
          const prima = w.replace(new RegExp(`[^${LET}]`, "g"), "").toLowerCase();
          if (w.endsWith(".") || ABBR.has(prima)) return m;
          return w + p + " " + l.toUpperCase();
        });
        if (/^[a-zà-ÿ]/.test(r)) r = r[0].toUpperCase() + r.slice(1);
        if (new RegExp(`[${LET}]$`).test(r) && r.includes(" ") && !RE_ELENCO.test(r)) r += ".";
      }
      righe.push(r);
    }
    while (righe.length && !righe[0]) righe.shift();
    while (righe.length && !righe[righe.length - 1]) righe.pop();
    const out = [];
    for (const r of righe) if (r || (out.length && out[out.length - 1])) out.push(r);
    return out.join("\n");
  }
  function testoPerServicenow(richiesta, soluzione, note) {
    const parti = [];
    for (const [titolo, t] of [["Problema", richiesta], ["Soluzione", soluzione], ["Note", note || ""]]) {
      const s = sistemaTesto(t);
      if (s) parti.push(titolo + (s.includes("\n") ? ":\n" : ": ") + s);
    }
    return parti.join("\n\n");
  }
  const norma = t => String(t == null ? "" : t).toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  function unisciTesti(vecchio, nuovo) {
    const v = String(vecchio == null ? "" : vecchio).trim(), n = String(nuovo == null ? "" : nuovo).trim();
    if (!n) return v;
    if (!v) return n;
    if (norma(v).includes(norma(n))) return v;
    if (norma(n).includes(norma(v))) return n;
    return v + "\n" + n;
  }

  /* ---------------- frasi pronte e link rapidi ---------------- */
  const MAX_LINK = 8, MAX_FRASI = 20;
  const RICHIESTE_DEFAULT = [["Password", "Password scaduta o account bloccato: l'utente non riesce ad accedere."], ["Stampante", "La stampante non stampa."], ["Scansione", "Problema con la scansione dei documenti."],
    ["PC lento", "Il PC è molto lento."], ["PC non parte", "Il PC non si avvia."], ["Posta", "Problema con la posta elettronica (Outlook)."], ["Rete / VPN", "Problema di connessione alla rete o alla VPN."],
    ["Telefono / Teams", "Problema con il telefono o con Teams."], ["Monitor", "Il monitor non dà immagine."], ["Programma", "Richiesta di installazione di un programma."]];
  const SOLUZIONI_DEFAULT = [["Riavvio", "Riavviato il PC: il problema è risolto."], ["Password", "Reimpostata la password e comunicata all'utente."], ["Spooler", "Riavviato il servizio di stampa: la stampa funziona."],
    ["Stampante riavviata", "Riavviata la stampante e rimandata la stampa."], ["Cavi", "Controllati i cavi e le connessioni: tutto funziona."], ["Outlook", "Riconfigurato il profilo di Outlook."], ["Driver", "Aggiornato il driver."],
    ["Da remoto", "Problema risolto da remoto con l'utente al telefono."], ["Installato", "Installato il programma richiesto."], ["Ticket aperto", "Aperto un ticket su ServiceNow: in attesa di risposta."]];
  const LINK_DEFAULT = [["SharePoint PC utenti", ""], ["Portale Konica", ""]];
  const unaRiga = (t, n) => String(t == null ? "" : t).split(/\s+/).filter(Boolean).join(" ").slice(0, n);
  function voci(src, def) {
    if (!Array.isArray(src)) src = def.map(([t, x]) => ({ t, x }));
    const out = [];
    for (const x of src) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const corpo = unaRiga(x.x, 400); if (!corpo) continue;
      out.push({ t: unaRiga(x.t, 28) || corpo.slice(0, 24).trimEnd(), x: corpo });
      if (out.length >= MAX_FRASI) break;
    }
    return out;
  }
  const obj = d => (d && typeof d === "object" && !Array.isArray(d) ? d : {});
  function puliscFrasi(d) {
    d = obj(d);
    return { richieste: voci(d.richieste, RICHIESTE_DEFAULT), soluzioni: voci(d.soluzioni, SOLUZIONI_DEFAULT), modificato: String(d.modificato || "") };
  }
  function puliscLink(d) {
    d = obj(d);
    const src = Array.isArray(d.lista) ? d.lista : LINK_DEFAULT.map(([nome, url]) => ({ nome, url })), lista = [];
    for (const x of src) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const nome = unaRiga(x.nome, 30); if (!nome) continue;
      lista.push({ nome, url: puliscUrl(x.url) });
      if (lista.length >= MAX_LINK) break;
    }
    return { servicenow: puliscUrl(d.servicenow), lista, modificato: String(d.modificato || "") };
  }
  function ilPiuRecente(mio, altro) {
    return String(altro.modificato || "") > String(mio.modificato || "") ? [altro, true] : [mio, false];
  }

  window.RAP = { ticketTokens, ticketPrincipale, puliscUrl, ticketUrl, homeServicenow, sistemaTesto, testoPerServicenow, unisciTesti, puliscFrasi, puliscLink, ilPiuRecente, MAX_LINK, MAX_FRASI };
})();
