/* qrgen.js - crea i QR code dentro l'app, senza librerie esterne (qr.js li legge, questo li disegna).
   Serve ai cartellini delle stampanti: dentro c'e' «HDPRN:» + l'identificativo della stampante.
   Uso: const q = QRGEN.make("HDPRN:...");  ->  { size, version, mask, get(x, y) }   (get = true se il quadratino e' nero)
   Fa solo la modalita' «byte» (testo UTF-8), con correzione degli errori livello M (15%), versioni da 1 a 10 (fino a 213 caratteri):
   e' la stessa scelta del cartellino fatto dal PC. Se il testo e' piu' lungo di quello che entra, da' errore.
   Passi: testo -> bit -> byte di controllo (Reed-Solomon) -> disegno (quadrati d'angolo, linee, allineamento, informazioni di formato
   e di versione) -> zig-zag dei dati -> maschera scelta con le penalita' della norma. */
(function () {
  "use strict";

  /* livello M, versioni 1-10: byte di controllo per blocco e blocchi [quanti, byte di dati ciascuno] */
  const M_TAB = {
    1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]],
    6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]]
  };
  const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
  const MAX_VER = 10;

  const dataBytes = v => M_TAB[v][1].reduce((s, b) => s + b[0] * b[1], 0);
  const countBits = v => v < 10 ? 8 : 16;
  const capacity = v => Math.floor((dataBytes(v) * 8 - 4 - countBits(v)) / 8);   /* quanti byte di testo entrano */

  /* ---------- campo di Galois a 256 elementi (x^8+x^4+x^3+x^2+1) ---------- */
  function gmul(a, b) {
    let z = 0;
    for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((b >>> i) & 1) * a; }
    return z;
  }
  function rsDivisor(n) {
    const r = new Array(n).fill(0); r[n - 1] = 1;
    let root = 1;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) { r[j] = gmul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; }
      root = gmul(root, 0x02);
    }
    return r;
  }
  function rsRemainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) {
      const f = b ^ r.shift(); r.push(0);
      div.forEach((c, i) => { r[i] ^= gmul(c, f); });
    }
    return r;
  }

  /* ---------- testo -> byte di dati (con i byte di controllo, intrecciati) ---------- */
  function utf8(text) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(text));
    return Array.from(unescape(encodeURIComponent(text)), c => c.charCodeAt(0));
  }
  function codewords(bytes, ver) {
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(0x4, 4); put(bytes.length, countBits(ver));
    bytes.forEach(b => put(b, 8));
    const cap = dataBytes(ver) * 8;
    put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; data.push(v); }
    for (let pad = 0xEC; data.length < dataBytes(ver); pad ^= 0xEC ^ 0x11) data.push(pad);
    const [ecLen, groups] = M_TAB[ver], div = rsDivisor(ecLen), blocks = [];
    let k = 0;
    groups.forEach(([n, len]) => { for (let i = 0; i < n; i++) { const d = data.slice(k, k + len); k += len; blocks.push({ d, e: rsRemainder(d, div) }); } });
    const out = [], maxLen = Math.max(...blocks.map(b => b.d.length));
    for (let i = 0; i < maxLen; i++) blocks.forEach(b => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < ecLen; i++) blocks.forEach(b => out.push(b.e[i]));
    return out;
  }

  /* ---------- il disegno ---------- */
  const bit = (x, i) => ((x >>> i) & 1) !== 0;
  function build(ver, words) {
    const size = ver * 4 + 17, mod = [], fn = [];
    for (let i = 0; i < size; i++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    const setFn = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const al = ALIGN[ver], n = al.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFn(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    const formatBits = mask => {            /* livello M = 00 */
      const data = (0 << 3) | mask;
      let rem = data;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      return ((data << 10) | rem) ^ 0x5412;
    };
    const drawFormat = mask => {
      const b = formatBits(mask);
      for (let i = 0; i <= 5; i++) setFn(8, i, bit(b, i));
      setFn(8, 7, bit(b, 6)); setFn(8, 8, bit(b, 7)); setFn(7, 8, bit(b, 8));
      for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(b, i));
      for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(b, i));
      for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(b, i));
      setFn(8, size - 8, true);                /* il quadratino sempre nero */
    };
    drawFormat(0);                             /* intanto segna le zone, poi si riscrive con la maschera vera */
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const c = bit(bits, i), a = size - 11 + i % 3, b = Math.floor(i / 3);
        setFn(a, b, c); setFn(b, a, c);
      }
    }
    /* i dati, a zig-zag da in basso a destra, saltando le zone gia' usate */
    let k = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && k < words.length * 8) { mod[y][x] = bit(words[k >>> 3], 7 - (k & 7)); k++; }
      }
    }
    return { size, mod, fn, drawFormat };
  }
  const MASKS = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0
  ];
  function applyMask(q, mask) {
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (!q.fn[y][x] && MASKS[mask](x, y)) q.mod[y][x] = !q.mod[y][x];
  }
  function penalty(mod, size) {
    let p = 0;
    const lines = [];
    for (let y = 0; y < size; y++) lines.push(mod[y]);
    for (let x = 0; x < size; x++) lines.push(mod.map(r => r[x]));
    lines.forEach(line => {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && line[i] === line[i - 1]) run++;
        else { if (run >= 5) p += 3 + (run - 5); run = 1; }
      }
      const s = line.map(v => v ? "1" : "0").join("");
      for (const pat of ["10111010000", "00001011101"]) { let at = s.indexOf(pat); while (at >= 0) { p += 40; at = s.indexOf(pat, at + 1); } }
    });
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const c = mod[y][x];
      if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
    }
    let dark = 0;
    mod.forEach(r => r.forEach(v => { if (v) dark++; }));
    const total = size * size;
    p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return p;
  }

  function make(text, opt) {                    /* opt.mask (0-7) forza la maschera: serve solo alle prove */
    const bytes = utf8(String(text == null ? "" : text));
    let ver = 1;
    while (ver <= MAX_VER && capacity(ver) < bytes.length) ver++;
    if (ver > MAX_VER) throw new Error("Testo troppo lungo per il QR (" + bytes.length + " byte, al massimo " + capacity(MAX_VER) + ").");
    const words = codewords(bytes, ver);
    const q = build(ver, words);
    let best = -1, bestP = Infinity;
    const forced = opt && Number.isInteger(opt.mask) && opt.mask >= 0 && opt.mask < 8 ? opt.mask : -1;
    for (let m = 0; m < 8 && forced < 0; m++) {
      applyMask(q, m); q.drawFormat(m);
      const p = penalty(q.mod, q.size);
      if (p < bestP) { bestP = p; best = m; }
      applyMask(q, m);                          /* la stessa maschera due volte = tolta */
    }
    if (forced >= 0) best = forced;
    applyMask(q, best); q.drawFormat(best);
    const mod = q.mod, size = q.size;
    return { size, version: ver, mask: best, get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && mod[y][x] };
  }

  const api = { make, capacity: () => capacity(MAX_VER), capacityOf: capacity };
  if (typeof window !== "undefined") window.QRGEN = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
