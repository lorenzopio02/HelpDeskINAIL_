/* cartellini.js - cartellini ed etichette delle stampanti (con il QR) fatti dal telefono, uguali a quelli del programma del PC.
   Per ogni stampante ci sono DUE cose, da stampare una volta sola (su carta c'e' solo cio' che non cambia: i toner si vedono nell'app):
   - il CARTELLINO PER LA SCRIVANIA, da tenere accanto ai toner di quella stampante: piano grande, posizione, modello e seriale e un QR
     «TONER ARRIVATO». Quando arriva un toner lo si inquadra dall'app (Stampanti › Inquadra QR) e si apre gia' «Toner arrivato» per quella
     stampante. Dentro il QR c'e' «HDTON:» + l'identificativo della stampante (lo stesso del PC).
   - l'ETICHETTA PER LA STAMPANTE, da attaccare sulla macchina: QR «SCHEDA STAMPANTE» («HDPRN:» + identificativo). Inquadrandolo si apre la
     scheda della stampante (seriale, IP, interventi, storico toner) con i toner assegnati a quella stampante in quel momento.
   Come si usa: si scelgono le stampanti e cosa stampare (tutti e due, solo cartellini, solo etichette), si vede l'anteprima, poi «Stampa»
   (stampa dell'iPhone) oppure «Crea il PDF» (da mandare dove si vuole). Cartellini: 4 per foglio A4 (o 1); etichette: 8 per foglio A4.
   Il disegno segue riga per riga cartellini.py del PC: stesse misure (in punti, un quarto di A4 = 105 mm), stessi colori, stessi testi.
   Il QR lo disegna qrgen.js. Il PDF e' scritto a mano qui dentro (una immagine per foglio): niente librerie, niente rete.
   Le parti che non toccano lo schermo (contenuto, ordina, impagina, disegna, creaPdf) si provano da sole. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const T = x => (x == null ? "" : String(x));

  const PREFISSO_QR = "HDPRN:";            /* scheda della stampante (etichetta attaccata sulla stampante) */
  const PREFISSO_QR_TONER = "HDTON:";      /* toner arrivato (cartellino sulla scrivania) */
  const COSA = ["tutti", "scrivania", "stampante"];
  const PER_ETICHETTE = 8;                 /* etichette per la stampante: 2 colonne x 4 righe (105 x 74 mm) */
  const A4 = { w: 595.28, h: 841.89 };   /* punti (1/72 di pollice), come il PDF del PC */
  const FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';
  const norm = x => T(x).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const isFuori = s => !!(s && s.fuori_servizio) && String(s.fuori_servizio) !== "0";

  /* ---------------- cosa scrivere sul cartellino e sull'etichetta ---------------- */
  const testoQr = st => PREFISSO_QR + T(st.uid).trim();
  const testoQrToner = st => PREFISSO_QR_TONER + T(st.uid).trim();
  function etichettaPiano(n) {            /* come il programma scrive i piani */
    if (n === "" || n == null) return "";
    const v = Math.trunc(Number(n));
    if (!Number.isFinite(v)) return "";
    return v === 0 ? "Piano terra" : v === -1 ? "Seminterrato" : v < -1 ? "Interrato " + (-v) : v + "° piano";
  }
  const dataIt = d => { const p = x => String(x).padStart(2, "0"); return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); };

  /* st = la stampante; o = { edificio, stanza, oggi }. Solo cose che non cambiano nel tempo (i toner assegnati e lo stato si vedono
     nell'app, sempre aggiornati: cosi' non serve ristampare quando arriva un toner). */
  function contenuto(st, o) {
    o = o || {};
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
      qr: testoQr(st),
      qr_toner: testoQrToner(st),
      data: dataIt(o.oggi instanceof Date ? o.oggi : new Date())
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
  /* ---- pezzi in comune (come _fascia, _testi, _qr, _bordo del PC) ---- */
  function bordo(g, x, y, w, h) { g.strokeStyle = "#8a96a3"; g.lineWidth = 0.6; g.setLineDash([3, 3]); g.strokeRect(x, y, w, h); g.setLineDash([]); }
  /* la fascia blu in alto: il piano (grande) e l'edificio; y = bordo alto del cartellino */
  function fascia(g, x, y, w, pad, d, alt, sPiano, basePiano, sEd, baseEd) {
    g.fillStyle = "#002D5C"; g.fillRect(x, y, w, alt);
    g.fillStyle = "#ffffff"; fnt(g, "bold", sPiano); g.fillText(d.titolo_piano, x + pad, y + basePiano);
    righe(g, d.edificio, "normal", sEd, w - 2 * pad, 1).forEach(r => { fnt(g, "normal", sEd); g.fillText(r, x + pad, y + baseEd); });
  }
  /* posizione (grande), dettaglio (stanza e note), modello e seriale; cur = riga di base della prima riga; -> la riga che segue */
  function testi(g, xt, larg, cur, d, sPos, nPos, sDet, lhDet, nDet, sMod, lhMod, nMod, gap) {
    g.fillStyle = "#1c2733";
    righe(g, d.posizione, "bold", sPos, larg, nPos).forEach(r => { fnt(g, "bold", sPos); g.fillText(r, xt, cur); cur += sPos * 1.15; });
    if (d.dettaglio) {
      g.fillStyle = "#3b4a5a";
      righe(g, d.dettaglio, "normal", sDet, larg, nDet).forEach(r => { fnt(g, "normal", sDet); g.fillText(r, xt, cur); cur += lhDet; });
    }
    cur += gap;
    g.fillStyle = "#5b6b7d"; fnt(g, "normal", sMod);
    const mod = [d.modello, d.seriale ? "seriale " + d.seriale : ""].filter(Boolean).join(" · ");
    righe(g, mod, "normal", sMod, larg, nMod).forEach(r => { g.fillText(r, xt, cur); cur += lhMod; });
    return cur;
  }
  /* il QR in un quadrato di lato `lato` con l'angolo in alto a sinistra (qx, qy), con il bordo bianco di 4 quadratini come quello del PC */
  function disegnaQr(g, qr, qx, qy, lato, s) {
    if (!qr) return;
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
  const inizio = g => { g.save(); g.textBaseline = "alphabetic"; g.textAlign = "left"; };

  /* g = contesto 2d gia' in punti (scala applicata); (x, y, w, h) = il rettangolo; qr = QRGEN.make(...); s = pixel per punto (per allineare i quadratini del QR) */
  /* il cartellino per la scrivania: piano grande, posizione, modello e seriale, in basso il QR «TONER ARRIVATO» */
  function disegnaScrivania(g, x, y, w, h, d, qr, s) {
    s = s || 1;
    const k = w / 297.6, pad = 12 * k, fondo = y + h;
    inizio(g);
    bordo(g, x, y, w, h);
    fascia(g, x, y, w, pad, d, 62 * k, 34 * k, 38 * k, 11 * k, 55 * k);
    testi(g, x + pad, w - 2 * pad, y + 62 * k + 24 * k, d, 21 * k, 2, 12 * k, 14 * k, 2, 9.5 * k, 11.5 * k, 2, 4 * k);
    /* dal basso: «Stampato il», didascalia, QR (al centro), titolo */
    const lato = Math.min(w * 0.55, 165 * k), qx = x + (w - lato) / 2, qFondo = fondo - 36 * k, qTop = qFondo - lato;
    disegnaQr(g, qr, qx, qTop, lato, s);
    g.textAlign = "center";
    g.fillStyle = "#002D5C"; fnt(g, "bold", 16 * k); g.fillText("TONER ARRIVATO", x + w / 2, qTop - 16 * k);
    g.fillStyle = "#5b6b7d"; fnt(g, "normal", 7.5 * k);
    g.fillText("Inquadralo con l'app Help Desk:", x + w / 2, qFondo + 10 * k);
    g.fillText("Stampanti › Inquadra QR", x + w / 2, qFondo + 19 * k);
    g.textAlign = "left";
    g.fillStyle = "#8a96a3"; fnt(g, "normal", 7 * k); g.fillText("Stampato il " + d.data, x + pad, fondo - 6 * k);
    g.restore();
  }
  /* l'etichetta da attaccare sulla stampante: fascia con piano e edificio, a sinistra il QR «SCHEDA STAMPANTE», a destra posizione, modello e seriale */
  function disegnaEtichetta(g, x, y, w, h, d, qr, s) {
    s = s || 1;
    const k = w / 297.6, pad = 12 * k, fondo = y + h;
    inizio(g);
    bordo(g, x, y, w, h);
    fascia(g, x, y, w, pad, d, 44 * k, 18 * k, 22 * k, 9.5 * k, 38 * k);
    const lato = 138 * k, qx = x + pad, qTop = y + 44 * k + 10 * k;
    disegnaQr(g, qr, qx, qTop, lato, s);
    const xt = qx + lato + 12 * k, larg = x + w - pad - xt;
    testi(g, xt, larg, y + 44 * k + 10 * k + 14 * k, d, 14 * k, 2, 9.5 * k, 11.5 * k, 2, 8.5 * k, 10.5 * k, 2, 3 * k);
    g.fillStyle = "#002D5C"; fnt(g, "bold", 9 * k); g.fillText("SCHEDA STAMPANTE", xt, fondo - 44 * k);
    g.fillStyle = "#5b6b7d";
    righe(g, "Inquadra con l'app Help Desk (Stampanti › Inquadra QR): vedi interventi, IP e toner.", "normal", 7.5 * k, larg, 3).forEach((r, i) => { fnt(g, "normal", 7.5 * k); g.fillText(r, xt, fondo - 33 * k + i * 9 * k); });
    g.fillStyle = "#8a96a3"; fnt(g, "normal", 7 * k); g.fillText("Stampato il " + d.data, x + pad, fondo - 6 * k);
    g.restore();
  }
  /* tipo = "scrivania" (cartellino) o "stampante" (etichetta): disegna con il QR giusto */
  function disegna(g, x, y, w, h, d, tipo, s) {
    const et = tipo === "stampante";
    (et ? disegnaEtichetta : disegnaScrivania)(g, x, y, w, h, d, qrDi(et ? d.qr : d.qr_toner), s);
  }

  /* ---------------- i fogli ---------------- */
  /* divide in fogli A4: per = 4 o 1 cartellini della scrivania per foglio; cosa = "tutti" (prima i cartellini, poi le etichette), "scrivania" o
     "stampante" (le etichette sono sempre 8 per foglio). -> [{ tipo, per, voci }] */
  function impagina(elenco, per, cosa) {
    cosa = cosa || "tutti";
    if (per !== 1 && per !== 4) throw new Error("per deve essere 1 o 4");
    if (!COSA.includes(cosa)) throw new Error("cosa deve essere uno fra: " + COSA.join(", "));
    const fogli = [];
    if (cosa === "tutti" || cosa === "scrivania") for (let i = 0; i < elenco.length; i += per) fogli.push({ tipo: "scrivania", per, voci: elenco.slice(i, i + per) });
    if (cosa === "tutti" || cosa === "stampante") for (let i = 0; i < elenco.length; i += PER_ETICHETTE) fogli.push({ tipo: "stampante", per: PER_ETICHETTE, voci: elenco.slice(i, i + PER_ETICHETTE) });
    return fogli;
  }
  const nFogli = (n, per, cosa) => n ? impagina(new Array(n).fill(0), per, cosa).length : 1;
  const qrCache = new Map();
  function qrDi(testo) {
    if (!qrCache.has(testo)) {
      const gen = (typeof window !== "undefined" && window.QRGEN) || (typeof require === "function" ? require("./qrgen.js") : null);   /* nel telefono window.QRGEN; nelle prove con node il file accanto */
      qrCache.set(testo, gen.make(testo));
    }
    return qrCache.get(testo);
  }
  /* disegna un foglio (un elemento di impagina; senza foglio = l'avviso «nessuna stampante») su un canvas; scala = pixel per punto */
  function disegnaFoglio(cv, foglio, scala) {
    cv.width = Math.round(A4.w * scala); cv.height = Math.round(A4.h * scala);
    const g = cv.getContext("2d");
    g.setTransform(scala, 0, 0, scala, 0, 0);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, A4.w, A4.h);
    if (!foglio || !foglio.voci.length) {
      g.fillStyle = "#000000"; g.textBaseline = "alphabetic"; fnt(g, "normal", 14);
      g.fillText("Nessuna stampante selezionata.", 60, 80);
      return;
    }
    const { voci, tipo, per } = foglio;
    if (tipo === "scrivania" && per === 1) {
      const m = 20;
      disegna(g, m, m, A4.w - 2 * m, A4.h - 2 * m, voci[0], tipo, scala);
    } else if (tipo === "scrivania") {
      const mw = A4.w / 2, mh = A4.h / 2;
      voci.forEach((d, i) => disegna(g, (i % 2) * mw, Math.floor(i / 2) * mh, mw, mh, d, tipo, scala));
    } else {
      const mw = A4.w / 2, mh = A4.h / 4;
      voci.forEach((d, i) => disegna(g, (i % 2) * mw, Math.floor(i / 2) * mh, mw, mh, d, tipo, scala));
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
    inizio(3); add("<< /Title (Cartellini ed etichette delle stampanti) /Author (Help Desk INAIL) /Producer (Help Desk INAIL) /CreationDate (" + data + ") >>\nendobj\n");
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

  const api = { isFuori, PREFISSO_QR, PREFISSO_QR_TONER, PER_ETICHETTE, COSA, A4, norm, testoQr, testoQrToner, etichettaPiano, contenuto, ordina, righe, disegna, disegnaScrivania, disegnaEtichetta, impagina, disegnaFoglio, nFogli, creaPdf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window === "undefined") return;

  /* ================= la schermata ================= */
  let ov = null, S = null, token = 0, urlsAnteprima = [];
  const MAX_ANTEPRIMA = 12;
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
    ov.innerHTML = `<div class="sheet" role="dialog" aria-label="Cartellini ed etichette delle stampanti">
      <div class="top"><h2>🏷 Cartellini ed etichette (QR)</h2><button class="btn" id="ctChiudi" type="button">Chiudi</button></div>
      <div class="sc" id="ctSc">
        <div class="how">Per ogni stampante crei <b>due cose, da stampare una volta sola</b>: il <b>cartellino per la scrivania</b> (da tenere accanto ai suoi toner: quando arriva un toner lo inquadri dall'app e si apre già «Toner arrivato» per quella stampante) e l'<b>etichetta da attaccare sulla stampante</b> (inquadrandola al piano vedi seriale, IP, interventi e i toner assegnati). Sulla carta non ci sono i toner, perché cambiano: l'app li mostra sempre aggiornati. Il QR si legge dall'app: Stampanti › «Inquadra il QR».</div>
        <div class="fl2"><div><label class="k" for="ctEd">Edificio</label><select id="ctEd"></select></div><div><label class="k" for="ctPi">Piano</label><select id="ctPi"></select></div></div>
        <label class="k" for="ctCosa" style="margin-top:10px">Cosa vuoi stampare</label>
        <select id="ctCosa"><option value="tutti">Tutti e due (consigliato)</option><option value="scrivania">Solo i cartellini per la scrivania</option><option value="stampante">Solo le etichette da attaccare sulle stampanti</option></select>
        <label class="k" for="ctPer" style="margin-top:10px">Cartellini per la scrivania: quanti per foglio (le etichette sono 8 per foglio)</label>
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
    $("ctCosa").onchange = () => { S.cosa = $("ctCosa").value; $("ctPer").disabled = S.cosa === "stampante"; aggiorna(); };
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
    const oggi = new Date();
    return scelte().map(v => contenuto(v.s, { edificio: v.edificio, stanza: v.stanza, oggi }));
  };
  const fogliScelti = () => impagina(elencoScelto(), S.per, S.cosa);
  const nomeFoglio = f => f.tipo === "stampante" ? "etichette per le stampanti" : "cartellini per la scrivania";
  function liberaAnteprima() { urlsAnteprima.forEach(u => URL.revokeObjectURL(u)); urlsAnteprima = []; }
  const aBlob = (cv, q) => new Promise(res => cv.toBlob(res, "image/jpeg", q));
  const pausa = () => new Promise(r => setTimeout(r, 0));

  /* aggiorna il conteggio e (con calma) l'anteprima */
  let timer = 0;
  function aggiorna() {
    S.pdf = null; msg("");
    const n = scelte().length, fg = n ? fogliScelti() : [], f = fg.length, sc = fg.filter(x => x.tipo === "scrivania").length, et = f - sc;
    $("ctCnt").textContent = n ? `${n} ${n === 1 ? "stampante scelta" : "stampanti scelte"} · ${f} ${f === 1 ? "foglio" : "fogli"} A4` + (sc && et ? ` (${sc} di cartellini + ${et} di etichette)` : "") : "Nessuna stampante scelta.";
    $("ctStampa").disabled = $("ctPdf").disabled = !n;
    clearTimeout(timer); timer = setTimeout(anteprima, 120);
  }
  async function anteprima() {
    if (!S) return;
    const mio = ++token, fogli = fogliScelti(), tot = fogli.length, host = $("ctPrev");
    if (!tot) { liberaAnteprima(); host.innerHTML = `<div class="hint">Scegli almeno una stampante dall'elenco: qui compare l'anteprima dei fogli.</div>`; return; }
    const mostra = Math.min(tot, MAX_ANTEPRIMA), cv = document.createElement("canvas"), nuovi = [];
    let html = `<div class="hint"><b>Anteprima</b>: i fogli usciranno così${tot > mostra ? ` (qui vedi i primi ${mostra} fogli su ${tot}; la stampa e il PDF hanno tutti i fogli)` : ""}.</div>`;
    for (let i = 0; i < mostra; i++) {
      disegnaFoglio(cv, fogli[i], 1.5);
      const b = await aBlob(cv, 0.88);
      if (mio !== token || !S) { nuovi.forEach(u => URL.revokeObjectURL(u)); return; }
      if (!b) { host.innerHTML = `<div class="hint">L'anteprima non si riesce a mostrare su questo telefono, ma la stampa e il PDF funzionano lo stesso.</div>`; nuovi.forEach(u => URL.revokeObjectURL(u)); return; }
      const u = URL.createObjectURL(b); nuovi.push(u);
      html += `<div class="pg"><small>Foglio ${i + 1} di ${tot} · ${nomeFoglio(fogli[i])}</small><img alt="Anteprima del foglio ${i + 1}" src="${u}"></div>`;
      await pausa();
    }
    liberaAnteprima(); urlsAnteprima = nuovi;
    host.innerHTML = html;
  }

  /* i fogli a buona qualita' (200 punti per pollice): un JPEG per foglio */
  async function fogliPronti(fogli, stato) {
    const tot = fogli.length, cv = document.createElement("canvas"), out = [];
    for (let i = 0; i < tot; i++) {
      if (stato) stato(`Preparo il foglio ${i + 1} di ${tot}…`);
      disegnaFoglio(cv, fogli[i], 200 / 72);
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
    const lista = fogliScelti();
    if (!lista.length) return msg("Scegli almeno una stampante dall'elenco.", true);
    $("ctStampa").disabled = $("ctPdf").disabled = true;
    try {
      const fogli = await fogliPronti(lista, t => msg(t));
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
    const lista = fogliScelti();
    if (!lista.length) return msg("Scegli almeno una stampante dall'elenco.", true);
    $("ctStampa").disabled = $("ctPdf").disabled = true;
    try {
      const fogli = await fogliPronti(lista, t => msg(t));
      const jp = [];
      for (const f of fogli) jp.push({ dati: new Uint8Array(await f.blob.arrayBuffer()), w: f.w, h: f.h });
      const dati = creaPdf(jp, new Date());
      const file = new File([dati], "Cartellini ed etichette stampanti.pdf", { type: "application/pdf" });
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
        await navigator.share({ files: [file], title: "Cartellini ed etichette delle stampanti" });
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
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "Cartellini ed etichette delle stampanti" }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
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
    S = { voci, ed: "", pi: "", fuori: false, per: 4, cosa: "tutti", sel: new Set(), pdf: null };
    $("ctPer").value = "4"; $("ctPer").disabled = false; $("ctCosa").value = "tutti";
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
  if (window.OTH && OTH.addTool) OTH.addTool({ id: "cartellini", icona: "🏷", titolo: "Cartellini ed etichette delle stampanti (QR)", sotto: "scrivania + stampante: stampa o crea il PDF", open: (host, indietro) => { if (typeof indietro === "function") indietro(); apri(); } });
})();
