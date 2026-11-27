"use strict";
/* Foto sul telefono: (1) «Foto con frecce»: disegni frecce, cerchi, rettangoli, testo e tratto libero sopra una foto;
   (2) «Foto per ServiceNow»: le foto vengono ridotte e rinominate INC0012345_1.jpg, INC0012345_2.jpg… pronte da allegare al ticket.
   Il disegno si fa su una copia: la foto originale non viene toccata finché non tocchi «Fatto». */
(function () {
  const COLORI = [["#d12233", "Rosso"], ["#f2c500", "Giallo"], ["#1f6fd1", "Blu"], ["#111111", "Nero"], ["#ffffff", "Bianco"]];
  const STRUMENTI = [["freccia", "➚", "Freccia"], ["cerchio", "◯", "Cerchio"], ["rettangolo", "▭", "Riquadro"], ["testo", "T", "Testo"], ["penna", "✎", "Matita"]];
  const MAX_LATO = 1600;

  /* --- disegno delle figure (stesse per l'anteprima e per il risultato finale) --- */
  function disegna(g, f, sp) {
    g.save(); g.strokeStyle = g.fillStyle = f.c; g.lineWidth = sp; g.lineCap = g.lineJoin = "round";
    if (f.t === "penna") { g.beginPath(); f.p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); if (f.p.length === 1) g.lineTo(f.p[0][0] + 0.1, f.p[0][1]); g.stroke(); }
    else if (f.t === "freccia") {
      const [x0, y0] = f.a, [x1, y1] = f.b, ang = Math.atan2(y1 - y0, x1 - x0), L = Math.max(sp * 5, 18);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - L * Math.cos(ang - 0.45), y1 - L * Math.sin(ang - 0.45)); g.lineTo(x1 - L * Math.cos(ang + 0.45), y1 - L * Math.sin(ang + 0.45)); g.closePath(); g.fill();
    } else if (f.t === "cerchio") {
      const cx = (f.a[0] + f.b[0]) / 2, cy = (f.a[1] + f.b[1]) / 2, rx = Math.abs(f.b[0] - f.a[0]) / 2, ry = Math.abs(f.b[1] - f.a[1]) / 2;
      g.beginPath(); g.ellipse(cx, cy, Math.max(rx, 1), Math.max(ry, 1), 0, 0, Math.PI * 2); g.stroke();
    } else if (f.t === "rettangolo") g.strokeRect(Math.min(f.a[0], f.b[0]), Math.min(f.a[1], f.b[1]), Math.abs(f.b[0] - f.a[0]), Math.abs(f.b[1] - f.a[1]));
    else if (f.t === "testo") {
      const size = Math.round(sp * 5.5); g.font = `bold ${size}px -apple-system,Segoe UI,Arial,sans-serif`; g.textBaseline = "top";
      g.lineWidth = Math.max(3, size / 6); g.strokeStyle = f.c === "#ffffff" || f.c === "#f2c500" ? "#222" : "#fff"; g.strokeText(f.s, f.a[0], f.a[1]); g.fillText(f.s, f.a[0], f.a[1]);
    }
    g.restore();
  }
  const leggi = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("foto non leggibile")); i.src = src; });

  /* ---------------- editor a tutto schermo ---------------- */
  async function annota(src) {
    const img = await leggi(src);
    return new Promise(resolve => {
      const k = Math.min(1, MAX_LATO / Math.max(img.naturalWidth, img.naturalHeight));
      const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k), sp = Math.max(3, Math.round(Math.max(W, H) / 170));
      const ov = document.createElement("div"); ov.className = "fan"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Disegna sopra la foto");
      ov.innerHTML = `<div class="fan-bar" id="fanT">${STRUMENTI.map((s, i) => `<button type="button" data-t="${s[0]}" class="${i ? "" : "on"}" aria-label="${s[2]}"><b>${s[1]}</b><small>${s[2]}</small></button>`).join("")}</div>
        <div class="fan-bar" id="fanC">${COLORI.map((c, i) => `<button type="button" data-c="${c[0]}" class="col ${i ? "" : "on"}" style="background:${c[0]}" aria-label="${c[1]}"></button>`).join("")}</div>
        <div class="fan-area"><canvas id="fanCv" width="${W}" height="${H}"></canvas></div>
        <div class="fan-txt hidden" id="fanTx"><input id="fanIn" type="text" placeholder="Scrivi il testo" maxlength="60" autocomplete="off"><button type="button" id="fanOk" class="ok">OK</button></div>
        <div class="fan-bar"><button type="button" id="fanUndo">↶ Annulla l'ultimo</button><button type="button" id="fanClr">Cancella tutto</button><button type="button" id="fanNo">Chiudi</button><button type="button" id="fanDone" class="ok">✓ Fatto</button></div>`;
      document.body.appendChild(ov);
      const cv = ov.querySelector("#fanCv"), g = cv.getContext("2d");
      let fig = [], tool = "freccia", col = COLORI[0][0], cur = null, pending = null;
      const ridisegna = extra => { g.drawImage(img, 0, 0, W, H); fig.forEach(f => disegna(g, f, sp)); if (extra) disegna(g, extra, sp); };
      const pos = e => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(W, (e.clientX - r.left) * W / r.width)), Math.max(0, Math.min(H, (e.clientY - r.top) * H / r.height))]; };
      ridisegna();
      ov.querySelector("#fanT").onclick = e => { const b = e.target.closest("button[data-t]"); if (!b) return; tool = b.dataset.t; ov.querySelectorAll("#fanT button").forEach(x => x.classList.toggle("on", x === b)); ov.querySelector("#fanTx").classList.add("hidden"); pending = null; };
      ov.querySelector("#fanC").onclick = e => { const b = e.target.closest("button[data-c]"); if (!b) return; col = b.dataset.c; ov.querySelectorAll("#fanC button").forEach(x => x.classList.toggle("on", x === b)); };
      cv.addEventListener("pointerdown", e => {
        e.preventDefault(); const p = pos(e);
        if (tool === "testo") { pending = p; const t = ov.querySelector("#fanTx"); t.classList.remove("hidden"); const i = ov.querySelector("#fanIn"); i.value = ""; i.focus(); return; }
        try { cv.setPointerCapture(e.pointerId); } catch (x) { /* niente */ }
        cur = tool === "penna" ? { t: "penna", c: col, p: [p] } : { t: tool, c: col, a: p, b: p };
        ridisegna(cur);
      });
      cv.addEventListener("pointermove", e => {
        if (!cur) return; e.preventDefault(); const p = pos(e);
        if (cur.t === "penna") cur.p.push(p); else cur.b = p;
        ridisegna(cur);
      });
      const fine = e => { if (!cur) return; fig.push(cur); cur = null; ridisegna(); };
      cv.addEventListener("pointerup", fine); cv.addEventListener("pointercancel", fine);
      const aggiungiTesto = () => {
        const i = ov.querySelector("#fanIn"), s = i.value.replace(/\s+/g, " ").trim();
        if (s && pending) { fig.push({ t: "testo", c: col, a: pending, s }); ridisegna(); }
        pending = null; ov.querySelector("#fanTx").classList.add("hidden");
      };
      ov.querySelector("#fanOk").onclick = aggiungiTesto;
      ov.querySelector("#fanIn").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); aggiungiTesto(); } });
      ov.querySelector("#fanUndo").onclick = () => { fig.pop(); ridisegna(); };
      ov.querySelector("#fanClr").onclick = () => { fig = []; ridisegna(); };
      const chiudi = v => { ov.remove(); resolve(v); };
      ov.querySelector("#fanNo").onclick = () => chiudi(null);
      ov.querySelector("#fanDone").onclick = () => { if (!fig.length) return chiudi(null); ridisegna(); chiudi(cv.toDataURL("image/jpeg", 0.88)); };
    });
  }

  /* ---------------- foto per ServiceNow ---------------- */
  const reINC = /^INC\d{6,10}$/;
  const nomeInc = (inc, n) => `${inc}_${n}.jpg`;
  async function ridotta(src) {
    for (const [px, q] of [[1600, 0.82], [1400, 0.75], [1200, 0.7]]) { const d = await OTH.ridimensiona(src, px, q); if (d && d.length < 1400000) return d; }
    return OTH.ridimensiona(src, 1000, 0.6);
  }
  const bytesDa = dataUrl => { const bin = atob(dataUrl.split(",")[1]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  function apriSnow(host, indietro) {
    let foto = [];
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="snBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">📎 Foto per ServiceNow</h2></div>
      <div class="hint">Scegli le foto, scrivi il numero del ticket: le foto vengono rimpicciolite e rinominate INC0012345_1.jpg, INC0012345_2.jpg… pronte da allegare. Puoi anche disegnarci sopra una freccia (✏).</div>
      <label for="snInc">Numero del ticket</label><input id="snInc" type="text" placeholder="INC0012345" autocapitalize="characters" autocomplete="off">
      <label class="btn">📷 Scegli o scatta le foto<input type="file" accept="image/*" multiple id="snFile"></label>
      <div class="thumbs" id="snTh"></div><div class="hint" id="snInfo"></div><div id="snMsg"></div>
      <button class="btn green" type="button" id="snGo">Prepara e condividi</button>`;
    const th = host.querySelector("#snTh"), info = host.querySelector("#snInfo"), msg = host.querySelector("#snMsg");
    const draw = () => {
      th.innerHTML = foto.map((f, i) => `<div><img src="${f.data}" alt=""><button class="x" type="button" data-i="${i}">×</button><button class="edf" type="button" data-e="${i}" aria-label="Disegna sopra la foto">✏</button></div>`).join("");
      const tot = foto.reduce((a, f) => a + f.data.length * 0.75, 0);
      info.textContent = foto.length ? `${foto.length} foto, circa ${(tot / 1048576).toFixed(1)} MB in tutto.` : "";
    };
    th.onclick = async e => {
      const x = e.target.closest("button[data-i]"), ed = e.target.closest("button[data-e]");
      if (x) { foto.splice(+x.dataset.i, 1); draw(); }
      if (ed) { const i = +ed.dataset.e, n = await annota(foto[i].data); if (n) { foto[i].data = await ridotta(n); draw(); } }
    };
    host.querySelector("#snFile").onchange = async e => {
      const files = [...e.target.files]; e.target.value = "";
      for (const f of files) { const d = await ridotta(f); if (d) foto.push({ data: d }); }
      draw();
    };
    host.querySelector("#snBack").onclick = indietro;
    host.querySelector("#snInc").addEventListener("input", e => { e.target.value = e.target.value.toUpperCase().replace(/\s+/g, ""); });
    host.querySelector("#snGo").onclick = async () => {
      const inc = host.querySelector("#snInc").value.toUpperCase().replace(/\s+/g, "");
      if (!reINC.test(inc)) return show(msg, "Scrivi il numero del ticket com'è in ServiceNow: INC e le cifre (per esempio INC0012345).", true);
      if (!foto.length) return show(msg, "Scegli almeno una foto.", true);
      const files = foto.map((f, i) => new File([bytesDa(f.data)], nomeInc(inc, i + 1), { type: "image/jpeg" }));
      try {
        if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, title: inc }); return show(msg, `${files.length} foto pronte: ${files.map(f => f.name).join(", ")}.`); }
      } catch (err) { if (err && err.name === "AbortError") return show(msg, "Condivisione annullata.", true); }
      /* senza «condividi»: un solo file ZIP con tutte le foto */
      const zip = HDExport.zip(files.map((f, i) => ({ name: f.name, data: bytesDa(foto[i].data) })));
      const z = new File([zip], `${inc}_foto.zip`, { type: "application/zip" });
      if (await deliver(z, msg)) show(msg, `File creato: ${z.name} (${files.length} foto: ${files.map(f => f.name).join(", ")}).`);
    };
    draw();
  }

  /* ---------------- «Foto con frecce» da sola ---------------- */
  function apriSolo(host, indietro) {
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="faBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">🖼 Foto con frecce</h2></div>
      <div class="hint">Scegli una foto, disegnaci sopra frecce, cerchi o scritte, poi condividila (mail, WhatsApp…) o salvala.</div>
      <label class="btn navy">📷 Scegli o scatta la foto<input type="file" accept="image/*" id="faFile"></label><div id="faMsg"></div><div class="full" id="faImg"></div>`;
    host.querySelector("#faBack").onclick = indietro;
    host.querySelector("#faFile").onchange = async e => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      const src = await ridotta(f), out = await annota(src);
      const fin = out || src, nome = `foto_${Date.now()}.jpg`;
      host.querySelector("#faImg").innerHTML = `<img src="${fin}" alt="">`;
      const file = new File([bytesDa(fin)], nome, { type: "image/jpeg" });
      const b = document.createElement("button"); b.className = "btn green"; b.type = "button"; b.textContent = "Condividi o salva"; b.onclick = () => deliver(file, host.querySelector("#faMsg"));
      host.querySelector("#faImg").appendChild(b);
    };
  }

  window.FOTO = { annota, disegna, apriSnow, apriSolo, nomeInc, reINC };
  if (window.OTH) {
    OTH.addTool({ id: "snow", icona: "📎", titolo: "Foto per ServiceNow", sotto: "ridotte e rinominate INC…_1, _2", open: apriSnow });
    OTH.addTool({ id: "frecce", icona: "🖼", titolo: "Foto con frecce", sotto: "disegna su una foto", open: apriSolo });
  }
})();
