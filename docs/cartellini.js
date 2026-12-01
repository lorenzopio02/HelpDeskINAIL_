/* cartellini.js - i cartellini delle stampanti (con il QR) fatti dal telefono, uguali a quelli del programma del PC.
   Un foglietto per stampante, da mettere sulla scrivania accanto ai suoi toner: il piano in grande, la posizione (nome e note della
   stampante), modello e seriale, i toner assegnati (dalle bolle da montare) e un QR code. Inquadrando il QR con «Trova toner» compaiono
   i toner da montare per quella stampante. Dentro il QR c'e' «HDPRN:» + l'identificativo della stampante (lo stesso del PC).
   Come si usa: si scelgono le stampanti, si vede l'anteprima, poi «Stampa» (stampa dell'iPhone) oppure «Crea il PDF» (da mandare dove si vuole).
   Il disegno segue riga per riga cartellini.py del PC: stesse misure (in punti, un quarto di A4 = 105 mm), stessi colori, stessi testi.
   Il QR lo disegna qrgen.js. Il PDF e' scritto a mano qui dentro (una immagine per foglio): niente librerie, niente rete.
   Le parti che non toccano lo schermo (contenuto, ordina, disegna, creaPdf) si provano da sole. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const T = x => (x == null ? "" : String(x));

  const PREFISSO_QR = "HDPRN:";
  const COLORI_DEF = [["Nero", "#1c1c1c"], ["Azzurro", "#1fa3dc"], ["Magenta", "#d6247f"], ["Giallo", "#f2c500"], ["Vaschetta", "#8a96a3"]];
  const A4 = { w: 595.28, h: 841.89 };   /* punti (1/72 di pollice), come il PDF del PC */
  const FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';
  const norm = x => T(x).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const isFuori = s => !!(s && s.fuori_servizio) && String(s.fuori_servizio) !== "0";

  /* ---------------- cosa scrivere sul cartellino ---------------- */
  const testoQr = st => PREFISSO_QR + T(st.uid).trim();
  function etichettaPiano(n) {            /* come il programma scrive i piani */
    if (n === "" || n == null) return "";
    const v = Math.trunc(Number(n));
    if (!Number.isFinite(v)) return "";
    return v === 0 ? "Piano terra" : v === -1 ? "Seminterrato" : v < -1 ? "Interrato " + (-v) : v + "° piano";
  }
  const dataIt = d => { const p = x => String(x).padStart(2, "0"); return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); };

  /* st = la stampante; o = { edificio, stanza, proprie, piano, oggi, colori }
     proprie = bolle da montare indicate per questa stampante; piano = bolle da montare dello stesso piano senza stampante indicata
     (le sceglie BOL.perStampante, la stessa regola del PC). */
  function contenuto(st, o) {
    o = o || {};
    const colori = o.colori || COLORI_DEF, proprie = o.proprie || [], piano = o.piano || [];
    const toner = colori.map(c => {
      const nome = c[0], mie = proprie.filter(b => b.colore === nome), numeri = [];
      mie.forEach(b => { const n = T(b.numero).trim() || T(b.codice).trim(); if (n && !numeri.includes(n)) numeri.push(n); });
      return { colore: nome, hex: c[1], n: mie.length, bolle: numeri };
    });
    const altri = {};
    piano.forEach(b => { altri[b.colore] = (altri[b.colore] || 0) + 1; });
    const nome = T(st.nome).trim() || T(st.modello).trim() || "Stampante";
    const extra = [];
    if (T(o.stanza).trim()) extra.push("stanza " + T(o.stanza).trim());
    if (T(st.note).trim()) extra.push(T(st.note).trim().split(/\s+/).join(" "));
    return {
      titolo_piano: etichettaPiano(st.piano),
      edificio: T(o.edificio).trim(),
      posizione: nome,
      dettaglio: extra.join(" · "),
      modello: T(st.modello).trim(),
      seriale: T(st.seriale).trim(),
      toner,
      altri_piano: Object.keys(altri).sort().map(c => c + " ×" + altri[c]),
      qr: testoQr(st),
      data: dataIt(o.oggi instanceof Date ? o.oggi : new Date()),
      fuori_servizio: isFuori(st)
    };
  }
  /* per edificio, poi dal piano piu' alto al piu' basso, poi per nome (a ogni voce: { edificio, s }) */
  function ordina(voci) {
    const cmp = (a, b) => T(a).localeCompare(T(b), "it", { sensitivity: "base" });
    return voci.slice().sort((a, b) => cmp(a.edificio, b.edificio) || (Number(b.s.piano) || 0) - (Number(a.s.piano) || 0) || cmp(a.s.nome, b.s.nome) || cmp(a.s.uid, b.s.uid));
  }

  /* ---------------- il disegno (come disegna_cartellino del PC; qui l'alto e' y = 0 e si scende aggiungendo) ---------------- */
  function fnt(g, stile, px) { g.font = stile + " " + px + "px " + FONT; }
  /* spezza il testo in righe che stanno nella larghezza; le righe oltre il massimo finiscono in «…»; una parola piu' lunga della riga si spezza */
  function righe(g, testo, stile, px, larg, massimo) {
    fnt(g, stile, px);
    const w = s => g.measureText(s).width;
    const out = [];
    let cur = "";
    T(testo).split(/\s+/).filter(Boolean).forEach(p => {
      while (w(p) > larg && p.length > 1) {          /* parola piu' larga della riga: la taglio dove finisce lo spazio */
        let k = p.length - 1;
        while (k > 1 && w(p.slice(0, k)) > larg) k--;
        if (cur) { out.push(cur); cur = ""; }
        out.push(p.slice(0, k)); p = p.slice(k);
      }
      const prova = cur ? cur + " " + p : p;
      if (w(prova) <= larg || !cur) cur = prova; else { out.push(cur); cur = p; }
    });
    if (cur) out.push(cur);
    if (out.length > massimo) {
      out.length = massimo;
      let u = out[massimo - 1];
      while (u && w(u + "…") > larg) u = u.slice(0, -1);
      out[massimo - 1] = u.replace(/\s+$/, "") + "…";
    }
    return out;
  }
  /* g = contesto 2d gia' in punti (scala applicata); (x, y, w, h) = il rettangolo del cartellino; qr = QRGEN.make(...); s = pixel per punto (per allineare i quadratini del QR) */
  function disegna(g, x, y, w, h, d, qr, s) {
    s = s || 1;
    const k = w / 297.6, pad = 12 * k, fondo = y + h;
    g.save();
    g.textBaseline = "alphabetic"; g.textAlign = "left";
    g.strokeStyle = "#8a96a3"; g.lineWidth = 0.6; g.setLineDash([3, 3]); g.strokeRect(x, y, w, h); g.setLineDash([]);
    /* fascia in alto: piano e edificio */
    const fascia = 62 * k;
    g.fillStyle = "#002D5C"; g.fillRect(x, y, w, fascia);
    g.fillStyle = "#ffffff"; fnt(g, "bold", 34 * k); g.fillText(d.titolo_piano, x + pad, y + 38 * k);
    righe(g, d.edificio, "normal", 11 * k, w - 2 * pad, 1).forEach(r => { fnt(g, "normal", 11 * k); g.fillText(r, x + pad, y + 55 * k); });
    let cur = y + fascia + 24 * k;
    /* posizione: il nome della stampante, grande */
    g.fillStyle = "#1c2733";
    const size = 21 * k;
    righe(g, d.posizione, "bold", size, w - 2 * pad, 2).forEach(r => { fnt(g, "bold", size); g.fillText(r, x + pad, cur); cur += size * 1.15; });
    if (d.dettaglio) {
      g.fillStyle = "#3b4a5a";
      righe(g, d.dettaglio, "normal", 12 * k, w - 2 * pad, 2).forEach(r => { fnt(g, "normal", 12 * k); g.fillText(r, x + pad, cur); cur += 14 * k; });
    }
    cur += 4 * k;
    g.fillStyle = "#5b6b7d"; fnt(g, "normal", 9.5 * k);
    const mod = [d.modello, d.seriale ? "seriale " + d.seriale : ""].filter(Boolean).join(" · ");
    righe(g, mod, "normal", 9.5 * k, w - 2 * pad, 2).forEach(r => { g.fillText(r, x + pad, cur); cur += 11.5 * k; });
    if (d.fuori_servizio) {
      g.fillStyle = "#d12233"; fnt(g, "bold", 10 * k);
      g.fillText("FUORI SERVIZIO", x + pad, cur + 2 * k);
      cur += 14 * k;
    }
    cur += 6 * k;
    /* QR in basso a destra (con il bordo bianco di 4 quadratini, come quello del PC) */
    const lato = Math.min(w * 0.36, 110 * k), qx = x + w - pad - lato, qFondo = fondo - pad - 10 * k, qy = qFondo - lato;
    if (qr) {
      const tot = qr.size + 8, m = lato / tot, sn = v => Math.round(v * s) / s;
      g.fillStyle = "#000000";
      for (let j = 0; j < qr.size; j++) {
        let i = 0;
        while (i < qr.size) {                           /* i quadratini neri di fila diventano un solo rettangolo */
          if (!qr.get(i, j)) { i++; continue; }
          let e = i; while (e < qr.size && qr.get(e, j)) e++;
          const l = sn(qx + (i + 4) * m), r = sn(qx + (e + 4) * m), t = sn(qy + (j + 4) * m), b = sn(qy + (j + 5) * m);
          g.fillRect(l, t, r - l, b - t);
          i = e;
        }
      }
    }
    g.fillStyle = "#5b6b7d"; fnt(g, "normal", 7.5 * k); g.textAlign = "center";
    g.fillText("Inquadra: Trova toner", qx + lato / 2, qFondo + 8 * k);
    g.textAlign = "left";
    /* toner assegnati: un quadratino per colore (pieno se c'e' un toner da montare) */
    g.fillStyle = "#1c2733"; fnt(g, "bold", 10 * k);
    g.fillText("Toner assegnati", x + pad, cur);
    cur += 15 * k;
    const largTesto = w - 2 * pad - lato - 12 * k;
    for (const t of d.toner) {
      if (cur > fondo - pad - 16 * k) break;
      const box = 9 * k, by = cur + 1.5 * k - box;
      g.strokeStyle = t.hex; g.lineWidth = 1.3;
      if (t.n) { g.fillStyle = t.hex; g.fillRect(x + pad, by, box, box); }
      g.strokeRect(x + pad, by, box, box);
      g.fillStyle = t.n ? "#1c2733" : "#8a96a3"; fnt(g, t.n ? "bold" : "normal", 10.5 * k);
      g.fillText(t.colore + (t.n ? " ×" + t.n : ""), x + pad + box + 6 * k, cur);
      if (t.bolle.length) {
        g.fillStyle = "#5b6b7d";
        righe(g, "bolla " + t.bolle.join(", "), "normal", 7.5 * k, largTesto - (box + 6 * k), 1).forEach(r => { fnt(g, "normal", 7.5 * k); g.fillText(r, x + pad + box + 6 * k, cur + 8.5 * k); });
        cur += 9 * k;
      }
      cur += 14 * k;
    }
    if (d.altri_piano.length && cur < fondo - pad - 20 * k) {
      g.fillStyle = "#5b6b7d";
      righe(g, "Sul piano, senza stampante indicata: " + d.altri_piano.join(", "), "italic", 8 * k, largTesto, 3).forEach(r => { fnt(g, "italic", 8 * k); g.fillText(r, x + pad, cur); cur += 9.5 * k; });
    }
    g.fillStyle = "#8a96a3"; fnt(g, "normal", 7 * k);
    g.fillText("Stampato il " + d.data, x + pad, fondo - 6 * k);
    g.restore();
  }

  /* ---------------- i fogli ---------------- */
  const nFogli = (n, per) => !n ? 1 : per === 1 ? n : Math.ceil(n / 4);
  const qrCache = new Map();
  function qrDi(testo) {
    if (!qrCache.has(testo)) qrCache.set(testo, window.QRGEN.make(testo));
    return qrCache.get(testo);
  }
  /* disegna il foglio numero idx (0, 1, ...) su un canvas; scala = pixel per punto */
  function disegnaFoglio(cv, elenco, per, idx, scala) {
    cv.width = Math.round(A4.w * scala); cv.height = Math.round(A4.h * scala);
    const g = cv.getContext("2d");
    g.setTransform(scala, 0, 0, scala, 0, 0);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, A4.w, A4.h);
    if (!elenco.length) {
      g.fillStyle = "#000000"; g.textBaseline = "alphabetic"; fnt(g, "normal", 14);
      g.fillText("Nessuna stampante selezionata.", 60, 80);
      return;
    }
    if (per === 1) {
      const m = 20, d = elenco[idx];
      if (d) disegna(g, m, m, A4.w - 2 * m, A4.h - 2 * m, d, qrDi(d.qr), scala);
    } else {
      const mw = A4.w / 2, mh = A4.h / 2;
      for (let p = 0; p < 4; p++) {
        const d = elenco[idx * 4 + p];
        if (!d) break;
        disegna(g, (p % 2) * mw, Math.floor(p / 2) * mh, mw, mh, d, qrDi(d.qr), scala);
      }
    }
  }

  /* ---------------- il PDF, scritto a mano: un'immagine JPEG per foglio ---------------- */
  /* jpegs = [{ dati: Uint8Array (file JPEG), w, h (pixel) }]  ->  Uint8Array del PDF */
  function creaPdf(jpegs, quando) {
    const parti = [], pos = [];
    let len = 0;
    const asc = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
    const add = x => { const u = typeof x === "string" ? asc(x) : x; parti.push(u); len += u.length; };
    const inizio = n => { pos[n] = len; add(n + " 0 obj\n"); };
    const n = jpegs.length, d = quando instanceof Date ? quando : new Date(), p2 = v => String(v).padStart(2, "0");
    const data = "D:" + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
    add("%PDF-1.4\n"); add(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    inizio(1); add("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    inizio(2); add("<< /Type /Pages /Kids [" + jpegs.map((_, i) => (4 + 3 * i) + " 0 R").join(" ") + "] /Count " + n + " >>\nendobj\n");
    inizio(3); add("<< /Title (Cartellini delle stampanti) /Author (Help Desk INAIL) /Producer (Help Desk INAIL) /CreationDate (" + data + ") >>\nendobj\n");
    jpegs.forEach((j, i) => {
      const pg = 4 + 3 * i, im = pg + 1, co = pg + 2, cont = "q " + A4.w + " 0 0 " + A4.h + " 0 0 cm /Im0 Do Q";
      inizio(pg); add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + A4.w + " " + A4.h + "] /Resources << /XObject << /Im0 " + im + " 0 R >> /ProcSet [/PDF /ImageC] >> /Contents " + co + " 0 R >>\nendobj\n");
      inizio(im); add("<< /Type /XObject /Subtype /Image /Width " + j.w + " /Height " + j.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + j.dati.length + " >>\nstream\n");
      add(j.dati); add("\nendstream\nendobj\n");
      inizio(co); add("<< /Length " + cont.length + " >>\nstream\n" + cont + "\nendstream\nendobj\n");
    });
    const tot = 4 + 3 * n, xref = len;
    add("xref\n0 " + tot + "\n0000000000 65535 f \n");
    for (let i = 1; i < tot; i++) add(String(pos[i]).padStart(10, "0") + " 00000 n \n");
    add("trailer\n<< /Size " + tot + " /Root 1 0 R /Info 3 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    const out = new Uint8Array(len);
    let o = 0;
    parti.forEach(u => { out.set(u, o); o += u.length; });
    return out;
  }

  const api = { isFuori, PREFISSO_QR, A4, COLORI_DEF, norm, testoQr, etichettaPiano, contenuto, ordina, righe, disegna, disegnaFoglio, nFogli, creaPdf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window === "undefined") return;

  /* ================= la schermata ================= */
  let ov = null, S = null, token = 0, urlsAnteprima = [];
  const MAX_ANTEPRIMA = 12;
  const colori = () => (typeof COLORI !== "undefined" ? COLORI.map(c => [c[0], c[1]]) : COLORI_DEF);
  const nomeStampante = s => s.nome || s.modello || "Stampante";

  function css() {
    if ($("ctCss")) return;
    const st = document.createElement("style"); st.id = "ctCss";
    st.textContent = `
#ctOv{position:fixed;inset:0;z-index:99;background:rgba(0,20,40,.55);display:none;align-items:flex-end;justify-content:center}
#ctOv.on{display:flex}
#ctOv .sheet{background:var(--white,#fff);width:100%;max-width:560px;height:96%;border-radius:16px 16px 0 0;color:var(--text,#1c2733);display:flex;flex-direction:column;min-height:0}
#ctOv .top{padding:14px 14px 0;display:flex;align-items:center;justify-content:space-between;gap:10px}
#ctOv .top h2{flex:1;min-width:0}
#ctOv .top .btn{width:auto;flex:0 0 auto;margin:0;padding:9px 14px}
#ctOv h2{margin:0 0 6px;font-size:18px;color:var(--navyt,#002D5C)}
#ctOv .sc{flex:1;min-height:0;overflow:auto;padding:0 14px 10px;-webkit-overflow-scrolling:touch}
#ctOv .foot{border-top:1px solid var(--border,#c5d3e0);padding:8px 14px max(12px,env(safe-area-inset-bottom))}
#ctOv .how{background:var(--light,#f2f9fd);border:1px solid var(--border,#c5d3e0);border-radius:10px;padding:8px 10px;font-size:13px;line-height:1.4;margin:6px 0}
#ctOv .fl2{display:flex;gap:8px;margin-top:8px}
#ctOv .fl2>div{flex:1;min-width:0}
#ctOv label.k{display:block;font-size:12px;font-weight:700;color:var(--grey,#5b6b7d);margin:0 0 3px}
#ctOv select{width:100%;box-sizing:border-box;font:inherit;font-size:16px;border:1px solid var(--border,#c5d3e0);border-radius:10px;padding:9px 8px;background:var(--white,#fff);color:var(--text,#1c2733)}
#ctOv .chk{display:flex;align-items:center;gap:8px;margin:10px 0 2px;font-size:14px}
#ctOv .chk input,#ctOv .row input{width:22px;height:22px;flex:0 0 auto;margin:0}
#ctOv .gr{margin:12px 0 4px;font-size:12px;font-weight:800;color:var(--navyt,#002D5C)}
#ctOv .row{display:flex;align-items:flex-start;gap:10px;border:1px solid var(--border,#c5d3e0);border-radius:10px;padding:9px 10px;margin-top:6px;background:var(--white,#fff)}
#ctOv .row.on{border-color:var(--navyt,#002D5C);background:var(--light,#f2f9fd)}
#ctOv .row .tx{flex:1;min-width:0}
#ctOv .row b{display:block;font-size:15px;word-break:break-word}
#ctOv .row small{display:block;font-size:12px;color:var(--grey,#5b6b7d);margin-top:1px}
#ctOv .row small.tn{color:var(--text,#1c2733);font-weight:700}
#ctOv .tre{display:flex;gap:8px;margin-top:8px}
#ctOv .tre>*{flex:1;margin:0}
#ctOv .prev{margin-top:12px}
#ctOv .prev .pg{margin-top:10px}
#ctOv .prev .pg small{display:block;font-size:12px;color:var(--grey,#5b6b7d);margin-bottom:3px}
#ctOv .prev img{display:block;width:100%;height:auto;border:1px solid var(--border,#c5d3e0);border-radius:4px;background:#fff}
#ctOv .cnt{font-size:13px;font-weight:700;margin:0 0 6px}
#ctOv .r2{display:flex;gap:8px}
#ctOv .r2>*{flex:1;height:54px;box-sizing:border-box;margin:0;padding-top:0;padding-bottom:0;display:flex;align-items:center;justify-content:center;text-align:center}
#ctOv .msg{margin-top:8px;font-size:13px;font-weight:700}
#ctOv .msg.err{color:var(--redt,#a91b29)}
#ctOv a.ctl{text-decoration:none;font-weight:700;border-radius:10px;background:#dde8f3;color:var(--navy,#002D5C)}
html[data-tema="scuro"] #ctOv a.ctl{background:#1b2632;color:var(--navyt,#9ec5f5)}
#ctPrint{display:none}
.ctbtn{display:block;width:100%;margin:8px 0 0}`;
    document.head.appendChild(st);
  }

  /* i dati dell'app: stampanti, edifici, stanze, bolle da montare */
  function leggiDati() {
    const E = typeof edifici !== "undefined" ? edifici : [], P = typeof stampanti !== "undefined" ? stampanti : [];
    const pend = window.BOL && BOL.pending ? BOL.pending() : [];
    return ordina(P.map(s => {
      const ed = E.find(e => e.uid === s.edificio_uid), per = window.BOL && BOL.perStampante ? BOL.perStampante(s, pend) : { proprie: [], piano: [] };
      return { uid: s.uid, s, edificio: ed ? ed.nome : "", edificio_uid: s.edificio_uid, stanza: typeof prnRoom === "function" ? prnRoom(s) : "", proprie: per.proprie, piano: per.piano };
    }));
  }
  const rigaToner = v => {
    const c = {};
    v.proprie.forEach(b => { c[b.colore] = (c[b.colore] || 0) + 1; });
    return Object.keys(c).sort().map(k => k + " ×" + c[k]).join(", ");
  };
  const visibili = () => S.voci.filter(v => (!S.ed || v.edificio_uid === S.ed) && (S.pi === "" || String(v.s.piano) === S.pi) && (S.fuori || !isFuori(v.s)));
  const scelte = () => visibili().filter(v => S.sel.has(v.uid));

  function ensureDom() {
    if (ov) return ov;
    css();
    ov = document.createElement("div"); ov.id = "ctOv";
    ov.innerHTML = `<div class="sheet" role="dialog" aria-label="Cartellini delle stampanti">
      <div class="top"><h2>🏷 Cartellini delle stampanti (QR)</h2><button class="btn" id="ctChiudi" type="button">Chiudi</button></div>
      <div class="sc" id="ctSc">
        <div class="how">Un foglietto per ogni stampante, da mettere sulla scrivania accanto ai suoi toner: piano, posizione, toner assegnati e un QR che si legge con «Trova toner».</div>
        <div class="fl2"><div><label class="k" for="ctEd">Edificio</label><select id="ctEd"></select></div><div><label class="k" for="ctPi">Piano</label><select id="ctPi"></select></div></div>
        <label class="k" for="ctPer" style="margin-top:10px">Quanti cartellini per foglio</label>
        <select id="ctPer"><option value="4">4 per foglio A4 (da tagliare)</option><option value="1">1 per foglio A4</option></select>
        <label class="chk"><input type="checkbox" id="ctFuori"> Anche quelle fuori servizio</label>
        <div class="tre"><button class="btn" id="ctTutte" type="button">Seleziona tutte</button><button class="btn" id="ctNessuna" type="button">Nessuna</button></div>
        <div id="ctList"></div>
        <div class="prev" id="ctPrev"></div>
      </div>
      <div class="foot">
        <div class="cnt" id="ctCnt"></div>
        <div class="r2"><button class="btn navy" id="ctStampa" type="button">🖨 Stampa</button><button class="btn green" id="ctPdf" type="button">📄 Crea il PDF</button></div>
        <div id="ctMsg"></div>
      </div></div>`;
    document.body.appendChild(ov);
    $("ctChiudi").onclick = chiudi;
    $("ctEd").onchange = () => { S.ed = $("ctEd").value; S.pi = ""; riempiPiani(); segnaTutte(); };
    $("ctPi").onchange = () => { S.pi = $("ctPi").value; segnaTutte(); };
    $("ctFuori").onchange = () => { S.fuori = $("ctFuori").checked; segnaTutte(); };
    $("ctTutte").onclick = segnaTutte;
    $("ctNessuna").onclick = () => { visibili().forEach(v => S.sel.delete(v.uid)); riempiLista(); aggiorna(); };
    $("ctList").onchange = e => { const c = e.target.closest("input[data-u]"); if (!c) return; c.checked ? S.sel.add(c.dataset.u) : S.sel.delete(c.dataset.u); c.closest(".row").classList.toggle("on", c.checked); aggiorna(); };
    $("ctPer").onchange = () => { S.per = +$("ctPer").value; aggiorna(); };
    $("ctStampa").onclick = stampa;
    $("ctPdf").onclick = creaEcondividi;
    return ov;
  }
  const chiudi = () => { token++; liberaAnteprima(); if (ov) ov.classList.remove("on"); S = null; };
  const msg = (t, err) => { const m = $("ctMsg"); if (m) m.innerHTML = t ? `<div class="msg${err ? " err" : ""}">${esc(t)}</div>` : ""; };

  function riempiEdifici() {
    const visti = new Map();
    S.voci.forEach(v => { if (!visti.has(v.edificio_uid)) visti.set(v.edificio_uid, v.edificio); });
    $("ctEd").innerHTML = `<option value="">Tutti</option>` + [...visti].map(([u, n]) => `<option value="${esc(u)}">${esc(n)}</option>`).join("");
    $("ctEd").value = S.ed;
  }
  function riempiPiani() {
    const piani = [...new Set(S.voci.filter(v => !S.ed || v.edificio_uid === S.ed).map(v => Number(v.s.piano) || 0))].sort((a, b) => b - a);
    $("ctPi").innerHTML = `<option value="">Tutti i piani</option>` + piani.map(p => `<option value="${p}">${esc(etichettaPiano(p))}</option>`).join("");
    $("ctPi").value = S.pi;
  }
  function segnaTutte() { visibili().forEach(v => S.sel.add(v.uid)); riempiLista(); aggiorna(); }
  function riempiLista() {
    const vis = visibili();
    let html = "", ultimo = "";
    vis.forEach(v => {
      const g = v.edificio + " · " + etichettaPiano(v.s.piano);
      if (g !== ultimo) { html += `<div class="gr">${esc(g)}</div>`; ultimo = g; }
      const off = isFuori(v.s), tn = rigaToner(v), on = S.sel.has(v.uid);
      html += `<label class="row${on ? " on" : ""}"><input type="checkbox" data-u="${esc(v.uid)}"${on ? " checked" : ""}><span class="tx"><b>${esc(nomeStampante(v.s))}${off ? " · FUORI SERVIZIO" : ""}</b>`
        + `<small>${esc([v.s.modello, v.stanza ? "stanza " + v.stanza : ""].filter(Boolean).join(" · "))}</small>${tn ? `<small class="tn">Toner da montare: ${esc(tn)}</small>` : ""}</span></label>`;
    });
    $("ctList").innerHTML = html || `<div class="hint" style="margin-top:10px">Nessuna stampante con questi filtri.</div>`;
  }

  const elencoScelto = () => {
    const oggi = new Date(), col = colori();
    return scelte().map(v => contenuto(v.s, { edificio: v.edificio, stanza: v.stanza, proprie: v.proprie, piano: v.piano, oggi, colori: col }));
  };
  function liberaAnteprima() { urlsAnteprima.forEach(u => URL.revokeObjectURL(u)); urlsAnteprima = []; }
  const aBlob = (cv, q) => new Promise(res => cv.toBlob(res, "image/jpeg", q));
  const pausa = () => new Promise(r => setTimeout(r, 0));

  /* aggiorna il conteggio e (con calma) l'anteprima */
  let timer = 0;
  function aggiorna() {
    S.pdf = null; msg("");
    const n = scelte().length, f = nFogli(n, S.per);
    $("ctCnt").textContent = n ? `${n} ${n === 1 ? "stampante scelta" : "stampanti scelte"} · ${f} ${f === 1 ? "foglio" : "fogli"} A4` : "Nessuna stampante scelta.";
    $("ctStampa").disabled = $("ctPdf").disabled = !n;
    clearTimeout(timer); timer = setTimeout(anteprima, 120);
  }
  async function anteprima() {
    if (!S) return;
    const mio = ++token, el = elencoScelto(), per = S.per, tot = nFogli(el.length, per), host = $("ctPrev");
    if (!el.length) { liberaAnteprima(); host.innerHTML = `<div class="hint">Scegli almeno una stampante dall'elenco: qui compare l'anteprima dei fogli.</div>`; return; }
    const mostra = Math.min(tot, MAX_ANTEPRIMA), cv = document.createElement("canvas"), nuovi = [];
    let html = `<div class="hint"><b>Anteprima</b>: i fogli usciranno così${tot > mostra ? ` (qui vedi i primi ${mostra} fogli su ${tot}; la stampa e il PDF hanno tutti i fogli)` : ""}.</div>`;
    for (let i = 0; i < mostra; i++) {
      disegnaFoglio(cv, el, per, i, 1.5);
      const b = await aBlob(cv, 0.88);
      if (mio !== token || !S) { nuovi.forEach(u => URL.revokeObjectURL(u)); return; }
      if (!b) { host.innerHTML = `<div class="hint">L'anteprima non si riesce a mostrare su questo telefono, ma la stampa e il PDF funzionano lo stesso.</div>`; nuovi.forEach(u => URL.revokeObjectURL(u)); return; }
      const u = URL.createObjectURL(b); nuovi.push(u);
      html += `<div class="pg"><small>Foglio ${i + 1} di ${tot}</small><img alt="Anteprima del foglio ${i + 1}" src="${u}"></div>`;
      await pausa();
    }
    liberaAnteprima(); urlsAnteprima = nuovi;
    host.innerHTML = html;
  }

  /* i fogli a buona qualita' (200 punti per pollice): un JPEG per foglio */
  async function fogliPronti(el, per, stato) {
    const tot = nFogli(el.length, per), cv = document.createElement("canvas"), out = [];
    for (let i = 0; i < tot; i++) {
      if (stato) stato(`Preparo il foglio ${i + 1} di ${tot}…`);
      disegnaFoglio(cv, el, per, i, 200 / 72);
      const b = await aBlob(cv, 0.92);
      if (!b) throw new Error("il telefono non riesce a creare l'immagine del foglio " + (i + 1));
      out.push({ blob: b, w: cv.width, h: cv.height });
      await pausa();
    }
    cv.width = cv.height = 1;
    return out;
  }

  async function stampa() {
    if (!S) return;
    const el = elencoScelto();
    if (!el.length) return msg("Scegli almeno una stampante dall'elenco.", true);
    $("ctStampa").disabled = $("ctPdf").disabled = true;
    try {
      const fogli = await fogliPronti(el, S.per, t => msg(t));
      pulisciStampa();
      const host = document.createElement("div"); host.id = "ctPrint";
      const urls = fogli.map(f => URL.createObjectURL(f.blob));
      host.innerHTML = urls.map((u, i) => `<img alt="Foglio ${i + 1}" src="${u}">`).join("");
      document.body.appendChild(host);
      await Promise.all([...host.querySelectorAll("img")].map(im => (im.decode ? im.decode().catch(() => {}) : Promise.resolve())));
      const st = document.createElement("style"); st.id = "ctPrintCss";
      st.textContent = `@page{size:A4;margin:0}@media print{html,body{background:#fff!important;margin:0!important;padding:0!important}body.ctPrinting>*:not(#ctPrint){display:none!important}body.ctPrinting #ctPrint{display:block!important}#ctPrint img{display:block;width:210mm;height:297mm;break-after:page;page-break-after:always}#ctPrint img:last-child{break-after:auto;page-break-after:auto}}`;
      document.head.appendChild(st);
      document.body.classList.add("ctPrinting");
      const fine = () => { window.removeEventListener("afterprint", fine); clearTimeout(t5); pulisciStampa(urls); };
      window.addEventListener("afterprint", fine);
      const t5 = setTimeout(fine, 300000);
      msg("Scegli la stampante nella finestra che si apre. Se non ne compare nessuna, usa «Crea il PDF» e mandalo al PC.");
      window.print();
    } catch (e) { msg("Non sono riuscito a preparare la stampa: " + (e && e.message || e), true); }
    $("ctStampa").disabled = $("ctPdf").disabled = !scelte().length;
  }
  function pulisciStampa(urls) {
    document.body.classList.remove("ctPrinting");
    const h = $("ctPrint"); if (h) { h.querySelectorAll("img").forEach(i => URL.revokeObjectURL(i.src)); h.remove(); }
    const c = $("ctPrintCss"); if (c) c.remove();
    (urls || []).forEach(u => URL.revokeObjectURL(u));
  }

  async function creaEcondividi() {
    if (!S) return;
    const el = elencoScelto();
    if (!el.length) return msg("Scegli almeno una stampante dall'elenco.", true);
    $("ctStampa").disabled = $("ctPdf").disabled = true;
    try {
      const fogli = await fogliPronti(el, S.per, t => msg(t));
      const jp = [];
      for (const f of fogli) jp.push({ dati: new Uint8Array(await f.blob.arrayBuffer()), w: f.w, h: f.h });
      const dati = creaPdf(jp, new Date());
      const file = new File([dati], "Cartellini stampanti.pdf", { type: "application/pdf" });
      S.pdf = file;
      const kb = Math.max(1, Math.round(dati.length / 1024));
      msg(`PDF pronto: ${fogli.length} ${fogli.length === 1 ? "foglio" : "fogli"}, ${kb} KB.`);
      await condividi(file);
    } catch (e) { msg("Non sono riuscito a creare il PDF: " + (e && e.message || e), true); }
    $("ctStampa").disabled = $("ctPdf").disabled = !scelte().length;
  }
  /* il menu «Condividi» dell'iPhone (Salva su File, Mail, AirDrop, Stampa…); se non c'e' o non parte, un tasto e un collegamento */
  async function condividi(file) {
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Cartellini delle stampanti" });
        return msg("Fatto: PDF condiviso (" + Math.max(1, Math.round(file.size / 1024)) + " KB).");
      }
    } catch (e) {
      /* annullata o non permessa (l'iPhone vuole un tocco recente): resta il tasto per riprovare */
    }
    mostraTasti(file);
  }
  function mostraTasti(file) {
    const m = $("ctMsg"); if (!m) return;
    const url = URL.createObjectURL(file);
    setTimeout(() => URL.revokeObjectURL(url), 600000);
    m.innerHTML = `<div class="msg">PDF pronto (${Math.max(1, Math.round(file.size / 1024))} KB): scegli cosa farne.</div>
      <div class="r2" style="margin-top:8px"><button class="btn navy" id="ctCond" type="button">📤 Condividi</button><a class="ctl" id="ctApri" href="${url}" download="${esc(file.name)}" target="_blank" rel="noopener">Apri il PDF</a></div>`;
    $("ctCond").onclick = async () => {
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "Cartellini delle stampanti" }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
      $("ctApri").click();
    };
  }

  /* ---------------- come si apre ---------------- */
  /* opz: { uid } = una stampante sola (dalla sua scheda); { edificio_uid } = tutte quelle di quell'edificio; niente = tutte */
  async function apri(opz) {
    opz = opz || {};
    ensureDom();
    try { if (typeof loadPrn === "function") await loadPrn(); } catch (e) { /* uso quello che c'e' sul telefono */ }
    const voci = leggiDati();
    S = { voci, ed: "", pi: "", fuori: false, per: 4, sel: new Set(), pdf: null };
    $("ctPer").value = "4";
    $("ctFuori").checked = false;
    ov.classList.add("on");
    $("ctSc").scrollTop = 0;
    msg("");
    if (!voci.length) {
      $("ctList").innerHTML = `<div class="hint" style="margin-top:10px">Non ci sono ancora stampanti sul telefono.<br>Nel programma del PC usa File › Esporta dati per il telefono, poi qui in Scambio › Ricevi dal PC.</div>`;
      $("ctEd").innerHTML = `<option value="">Tutti</option>`; $("ctPi").innerHTML = `<option value="">Tutti i piani</option>`;
      $("ctPrev").innerHTML = ""; $("ctCnt").textContent = "Nessuna stampante sul telefono."; $("ctStampa").disabled = $("ctPdf").disabled = true;
      return;
    }
    const una = opz.uid ? voci.find(v => v.uid === opz.uid) : null;
    if (una) { S.ed = una.edificio_uid; S.fuori = isFuori(una.s); $("ctFuori").checked = S.fuori; }
    else if (opz.edificio_uid && voci.some(v => v.edificio_uid === opz.edificio_uid)) S.ed = opz.edificio_uid;
    riempiEdifici(); riempiPiani();
    if (una) { S.sel.add(una.uid); riempiLista(); aggiorna(); }
    else segnaTutte();
  }

  window.CART = Object.assign({ apri, chiudi, _stato: () => S }, api);
  if (window.OTH && OTH.addTool) OTH.addTool({ id: "cartellini", icona: "🏷", titolo: "Cartellini delle stampanti (QR)", sotto: "scegli le stampanti, stampa o crea il PDF", open: (host, indietro) => { if (typeof indietro === "function") indietro(); apri(); } });
})();
