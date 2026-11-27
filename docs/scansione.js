"use strict";
/* Foglio firmato su carta, dal telefono: foto del foglio -> raddrizzato -> bianco e nero -> PDF.
   1) scatti (o scegli) la foto; 2) l'app cerca da sola i quattro angoli del foglio e tu li correggi trascinandoli;
   3) vedi il risultato (bianco e nero o a colori, ruota, aggiungi altre pagine); 4) «Fatto» -> PDF.
   Le funzioni di calcolo (HDScan.indovina, raddrizza, bianconero, pdfDaPagine) non toccano lo schermo e si provano da sole. */
(function (root) {
  const LATO = 1754;            // lato lungo del foglio scansito (A4 a 150 dpi)
  const MAX_ORIG = 2400;        // la foto originale viene ridotta a questa misura per non riempire la memoria

  /* ---------- calcolo ---------- */
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /* soglia di Otsu su un istogramma a 256 livelli */
  function otsu(hist, tot) {
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = -1, thr = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      const wF = tot - wB; if (!wF) break;
      sB += t * hist[t];
      const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; thr = t; }
    }
    return thr;
  }

  /* i quattro angoli del foglio [alto-sx, alto-dx, basso-dx, basso-sx] in pixel dell'immagine; se non lo trovo, un rettangolo quasi pieno */
  function indovina(img) {
    const W0 = img.width || img.naturalWidth, H0 = img.height || img.naturalHeight;
    const fallback = () => { const mx = W0 * 0.04, my = H0 * 0.04; return [[mx, my], [W0 - mx, my], [W0 - mx, H0 - my], [mx, H0 - my]]; };
    const k = Math.min(1, 240 / Math.max(W0, H0)), w = Math.max(8, Math.round(W0 * k)), h = Math.max(8, Math.round(H0 * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h), hist = new Array(256).fill(0);
    for (let i = 0; i < w * h; i++) { const v = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8; gray[i] = v; hist[v]++; }
    const thr = otsu(hist, w * h), mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = gray[i] > thr ? 1 : 0;
    /* componente chiara più grande (4 vicini) */
    const seen = new Uint8Array(w * h), stack = new Int32Array(w * h);
    let best = null;
    for (let s = 0; s < w * h; s++) {
      if (!mask[s] || seen[s]) continue;
      let sp = 0, area = 0, tl = [0, 1e9], tr = [0, -1e9], br = [0, -1e9], bl = [0, 1e9];
      stack[sp++] = s; seen[s] = 1;
      let tlP = null, trP = null, brP = null, blP = null;
      while (sp) {
        const p = stack[--sp], x = p % w, y = (p / w) | 0; area++;
        const a = x + y, b = x - y;
        if (a < tl[1]) { tl[1] = a; tlP = [x, y]; }
        if (b > tr[1]) { tr[1] = b; trP = [x, y]; }
        if (a > br[1]) { br[1] = a; brP = [x, y]; }
        if (b < bl[1]) { bl[1] = b; blP = [x, y]; }
        if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
        if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
        if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack[sp++] = p - w; }
        if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack[sp++] = p + w; }
      }
      if (!best || area > best.area) best = { area, q: [tlP, trP, brP, blP] };
    }
    if (!best || best.area < w * h * 0.12 || best.area > w * h * 0.93) return fallback();
    const q = best.q.map(p => [(p[0] + 0.5) / k, (p[1] + 0.5) / k]);
    /* un quadrilatero storto o minuscolo non è un foglio */
    if (dist(q[0], q[1]) < W0 * 0.15 || dist(q[0], q[3]) < H0 * 0.15) return fallback();
    return q;
  }

  /* trasformazione prospettica: punti del foglio finale (dst) -> punti della foto (src) */
  function omografia(dst, src) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = dst[i], [X, Y] = src[i];
      A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); b.push(X);
      A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); b.push(Y);
    }
    const n = 8;
    for (let c = 0; c < n; c++) {
      let m = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      [A[c], A[m]] = [A[m], A[c]]; [b[c], b[m]] = [b[m], b[c]];
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    const h = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k]; h[r] = s / A[r][r]; }
    return h;
  }

  /* il foglio dentro il quadrilatero q diventa un rettangolo dritto (canvas) */
  function raddrizza(img, q, lato) {
    lato = lato || LATO;
    let w = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), h = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
    if (!(w > 4 && h > 4)) throw new Error("angoli troppo vicini");
    /* i fogli firmati sono quasi sempre A4: se la proporzione misurata ci va vicino (la prospettiva la altera un poco) la porto a quella esatta */
    const A4 = 210 / 297, r = w / h;
    if (Math.abs(r / A4 - 1) < 0.18) w = h * A4; else if (Math.abs(r * A4 - 1) < 0.18) h = w * A4;
    const k = lato / Math.max(w, h); w = Math.max(2, Math.round(w * k)); h = Math.max(2, Math.round(h * k));
    const H = omografia([[0, 0], [w, 0], [w, h], [0, h]], q);
    if (!H) throw new Error("angoli non validi");
    const W0 = img.width || img.naturalWidth, H0 = img.height || img.naturalHeight;
    const sc = document.createElement("canvas"); sc.width = W0; sc.height = H0;
    const sg = sc.getContext("2d", { willReadFrequently: true }); sg.drawImage(img, 0, 0);
    const src = sg.getImageData(0, 0, W0, H0).data;
    const out = document.createElement("canvas"); out.width = w; out.height = h;
    const og = out.getContext("2d"), dst = og.createImageData(w, h), d = dst.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const den = H[6] * x + H[7] * y + 1, sx = (H[0] * x + H[1] * y + H[2]) / den, sy = (H[3] * x + H[4] * y + H[5]) / den;
      const o = (y * w + x) * 4;
      if (sx < 0 || sy < 0 || sx > W0 - 1 || sy > H0 - 1) { d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 255; continue; }
      const x0 = sx | 0, y0 = sy | 0, x1 = Math.min(x0 + 1, W0 - 1), y1 = Math.min(y0 + 1, H0 - 1), fx = sx - x0, fy = sy - y0;
      const p00 = (y0 * W0 + x0) * 4, p10 = (y0 * W0 + x1) * 4, p01 = (y1 * W0 + x0) * 4, p11 = (y1 * W0 + x1) * 4;
      for (let c = 0; c < 3; c++) d[o + c] = (src[p00 + c] * (1 - fx) + src[p10 + c] * fx) * (1 - fy) + (src[p01 + c] * (1 - fx) + src[p11 + c] * fx) * fy;
      d[o + 3] = 255;
    }
    og.putImageData(dst, 0, 0);
    return out;
  }

  /* foglio -> bianco e nero nitido: scuro rispetto a quello che ha intorno = inchiostro (come fa il programma sul PC) */
  function bianconero(canvas) {
    const w = canvas.width, h = canvas.height, g = canvas.getContext("2d"), im = g.getImageData(0, 0, w, h), d = im.data;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) gray[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
    const W1 = w + 1, I = new Uint32Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += gray[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
    const r = Math.max(8, Math.round(w / 40));
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const s = I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0], bg = s / ((x1 - x0) * (y1 - y0));
        const v = bg - gray[y * w + x] > 16 ? 0 : 255, o = (y * w + x) * 4;
        d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return canvas;
  }

  function ruota(canvas, volte) {
    volte = ((volte % 4) + 4) % 4; if (!volte) return canvas;
    const o = document.createElement("canvas"), swap = volte % 2 === 1;
    o.width = swap ? canvas.height : canvas.width; o.height = swap ? canvas.width : canvas.height;
    const g = o.getContext("2d"); g.translate(o.width / 2, o.height / 2); g.rotate(volte * Math.PI / 2); g.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    return o;
  }

  /* ---------- PDF: una pagina per foglio, grande come il foglio ---------- */
  const enc = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
  function jpegBin(canvas, q) { return atob(canvas.toDataURL("image/jpeg", q).split(",")[1]); }
  function pdfDaPagine(canvases, q) {
    const parts = []; let len = 0; const offs = [];
    const put = x => { const u = typeof x === "string" ? enc(x) : x; parts.push(u); len += u.length; };
    const n = canvases.length;
    put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    const obj = (i, body) => { offs[i] = len; put(i + " 0 obj\n"); put(body); put("\nendobj\n"); };
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Count ${n} /Kids [${canvases.map((_, i) => (3 + i * 3) + " 0 R").join(" ")}] >>`);
    canvases.forEach((c, i) => {
      const pg = 3 + i * 3, W = 595, H = Math.round(595 * c.height / c.width * 100) / 100, bin = jpegBin(c, q || 0.72);
      obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${pg + 2} 0 R >> >> /Contents ${pg + 1} 0 R >>`);
      const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
      obj(pg + 1, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
      offs[pg + 2] = len; put(`${pg + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bin.length} >>\nstream\n`);
      put(enc(bin)); put("\nendstream\nendobj\n");
    });
    const xref = len, tot = 3 + n * 3;
    let x = `xref\n0 ${tot}\n0000000000 65535 f \n`;
    for (let i = 1; i < tot; i++) x += String(offs[i]).padStart(10, "0") + " 00000 n \n";
    put(x + `trailer\n<< /Size ${tot} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len); let p = 0; for (const u of parts) { out.set(u, p); p += u.length; }
    return out;
  }
  function aDataUrl(bytes, mime) {
    let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return "data:" + mime + ";base64," + btoa(s);
  }

  /* ---------- schermata ---------- */
  const CSS = `.scn{position:fixed;inset:0;z-index:60;background:#0b1622;color:#fff;display:flex;flex-direction:column}
    .scn h3{margin:0;padding:12px 14px 4px;font-size:16px}.scn .scn-h{padding:0 14px 8px;font-size:12.5px;color:#b8c7d9}
    .scn-area{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:6px;overflow:hidden}
    .scn-area canvas{max-width:100%;max-height:100%;touch-action:none;background:#000}
    .scn-bar{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px calc(10px + env(safe-area-inset-bottom));background:#14283d}
    .scn-bar button,.scn-bar label.b{flex:1 1 30%;min-height:44px;border:0;border-radius:10px;background:#2b4766;color:#fff;font-size:14px;font-weight:600;padding:6px 8px;display:flex;align-items:center;justify-content:center;text-align:center}
    .scn-bar .ok{background:#1f8a4c}.scn-bar .no{background:#7a2a33}.scn-bar button[disabled]{opacity:.45}
    .scn-bar label.chk{flex:1 1 100%;display:flex;gap:8px;align-items:center;font-size:14px;justify-content:flex-start;background:none;min-height:36px}`;
  function aggiungiStile() { if (document.getElementById("scnCss")) return; const s = document.createElement("style"); s.id = "scnCss"; s.textContent = CSS; document.head.appendChild(s); }

  const leggi = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("foto non leggibile")); i.src = src; });
  async function daFile(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await leggi(url), k = Math.min(1, MAX_ORIG / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  function scegliFoto(camera) {
    return new Promise(res => {
      const f = document.createElement("input"); f.type = "file"; f.accept = "image/*"; if (camera) f.setAttribute("capture", "environment");
      f.style.display = "none"; document.body.appendChild(f);
      f.onchange = () => { const x = f.files && f.files[0]; f.remove(); res(x || null); };
      f.addEventListener("cancel", () => { f.remove(); res(null); });
      f.click();
    });
  }

  /* Apre la scansione. opzioni: { titolo, file } (file = foto già scelta). Risponde { pdf: "data:application/pdf;base64,…", pagine } oppure null. */
  async function scansiona(opz) {
    opz = opz || {}; aggiungiStile();
    const pagine = [];                // canvas già pronti
    const ov = document.createElement("div"); ov.className = "scn"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Scansione del foglio firmato");
    document.body.appendChild(ov);
    const chiudi = r => { ov.remove(); fine(r); };
    let fine = () => { }; const esito = new Promise(r => { fine = r; });

    async function nuovaFoto(file) {
      if (!file) return false;
      let base; try { base = await daFile(file); } catch (e) { alert("Non riesco a leggere la foto."); return false; }
      await passoAngoli(base); return true;
    }
    function passoPrimo() {
      ov.innerHTML = `<h3>${opz.titolo || "Foglio firmato"}</h3><div class="scn-h">Appoggia il foglio su un tavolo scuro, ben illuminato, e inquadralo tutto.</div>
        <div class="scn-area"><div style="text-align:center;color:#b8c7d9;padding:20px">${pagine.length ? pagine.length + " pagina/e pronta/e." : "Nessuna pagina ancora."}</div></div>
        <div class="scn-bar"><button type="button" id="scnCam">📷 Scatta il foglio</button><button type="button" id="scnPick">🖼 Scegli una foto</button>
        ${pagine.length ? `<button type="button" class="ok" id="scnDone">Fatto (${pagine.length})</button>` : ""}<button type="button" class="no" id="scnX">Annulla</button></div>`;
      ov.querySelector("#scnCam").onclick = async () => { const f = await scegliFoto(true); if (f) await nuovaFoto(f); else passoPrimo(); };
      ov.querySelector("#scnPick").onclick = async () => { const f = await scegliFoto(false); if (f) await nuovaFoto(f); else passoPrimo(); };
      ov.querySelector("#scnX").onclick = () => chiudi(null);
      const d = ov.querySelector("#scnDone"); if (d) d.onclick = finito;
    }
    function passoAngoli(base) {
      return new Promise(avanti => {
        let q = indovina(base), drag = -1;
        ov.innerHTML = `<h3>Angoli del foglio</h3><div class="scn-h">Trascina i quattro pallini sugli angoli del foglio.</div>
          <div class="scn-area"><canvas id="scnCv"></canvas></div>
          <div class="scn-bar"><button type="button" id="scnAuto">Cerca il foglio</button><button type="button" class="ok" id="scnNext">Avanti</button><button type="button" class="no" id="scnBack">Indietro</button></div>`;
        const cv = ov.querySelector("#scnCv"), g = cv.getContext("2d");
        const area = ov.querySelector(".scn-area"), k = Math.min((area.clientWidth - 12) / base.width, (area.clientHeight - 12) / base.height, 1) || 1;
        cv.width = Math.round(base.width * k); cv.height = Math.round(base.height * k);
        const R = 14;
        const draw = () => {
          g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0, cv.width, cv.height);
          g.strokeStyle = "#35e08a"; g.lineWidth = 3; g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k)); g.closePath(); g.stroke();
          q.forEach(p => { g.beginPath(); g.arc(p[0] * k, p[1] * k, R, 0, 7); g.fillStyle = "rgba(53,224,138,.55)"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke(); });
        };
        const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width / k, (e.clientY - r.top) * cv.height / r.height / k]; };
        cv.addEventListener("pointerdown", e => {
          const p = pos(e); let b = -1, bd = 1e9; q.forEach((c, i) => { const dd = dist(c, p); if (dd < bd) { bd = dd; b = i; } });
          if (bd * k < 46) { drag = b; cv.setPointerCapture(e.pointerId); e.preventDefault(); }
        });
        cv.addEventListener("pointermove", e => { if (drag < 0) return; const p = pos(e); q[drag] = [Math.max(0, Math.min(base.width, p[0])), Math.max(0, Math.min(base.height, p[1]))]; draw(); e.preventDefault(); });
        const up = () => { drag = -1; }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
        ov.querySelector("#scnAuto").onclick = () => { q = indovina(base); draw(); };
        ov.querySelector("#scnBack").onclick = () => { passoPrimo(); avanti(); };
        ov.querySelector("#scnNext").onclick = async () => { await passoRisultato(base, q); avanti(); };
        draw();
      });
    }
    function passoRisultato(base, q) {
      return new Promise(avanti => {
        let bn = true, giri = 0, raw;
        try { raw = raddrizza(base, q); } catch (e) { alert("Gli angoli non vanno bene: " + e.message); passoAngoli(base).then(avanti); return; }
        ov.innerHTML = `<h3>Come viene</h3><div class="scn-h">Controlla che sia leggibile. Se è storto, torna indietro e sposta gli angoli.</div>
          <div class="scn-area"><canvas id="scnOut"></canvas></div>
          <div class="scn-bar"><label class="chk"><input type="checkbox" id="scnBn" checked> Bianco e nero (più nitido e leggero)</label>
          <button type="button" id="scnRot">↻ Ruota</button><button type="button" id="scnRedo">◁ Angoli</button><button type="button" class="ok" id="scnAdd">＋ Altra pagina</button><button type="button" class="ok" id="scnEnd">Fatto</button></div>`;
        const out = ov.querySelector("#scnOut");
        let cur;
        const calcola = () => {
          const c = document.createElement("canvas"); c.width = raw.width; c.height = raw.height; c.getContext("2d").drawImage(raw, 0, 0);
          cur = ruota(bn ? bianconero(c) : c, giri);
          out.width = cur.width; out.height = cur.height; out.getContext("2d").drawImage(cur, 0, 0);
        };
        calcola();
        ov.querySelector("#scnBn").onchange = e => { bn = e.target.checked; calcola(); };
        ov.querySelector("#scnRot").onclick = () => { giri = (giri + 1) % 4; calcola(); };
        ov.querySelector("#scnRedo").onclick = () => { passoAngoli(base).then(avanti); };
        ov.querySelector("#scnAdd").onclick = () => { pagine.push(cur); passoPrimo(); avanti(); };
        ov.querySelector("#scnEnd").onclick = () => { pagine.push(cur); finito(); avanti(); };
      });
    }
    function finito() {
      if (!pagine.length) return chiudi(null);
      try {
        const bytes = pdfDaPagine(pagine, 0.72);
        chiudi({ pdf: aDataUrl(bytes, "application/pdf"), pagine: pagine.length, byte: bytes.length });
      } catch (e) { alert("Non sono riuscito a creare il PDF: " + e.message); chiudi(null); }
    }
    if (opz.file) { if (!(await nuovaFoto(opz.file))) passoPrimo(); } else passoPrimo();
    return esito;
  }

  root.HDScan = { scansiona, indovina, raddrizza, bianconero, ruota, pdfDaPagine, aDataUrl, omografia };
})(window);
