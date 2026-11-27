/* Sicurezza dell'app sul telefono: blocco con Face ID (o codice), codice di recupero e file di scambio
   protetti con password (stessa regola del programma del PC: sicurezza.py).

   Cosa fa e cosa NO:
   - Il blocco impedisce di APRIRE l'app e di vedere i dati a schermo. NON cifra l'archivio del telefono
     (i dati restano nell'archivio del browser): per quello conta il blocco dell'iPhone.
   - Face ID usa WebAuthn (Face ID / Touch ID dell'iPhone). Il codice è sempre disponibile come riserva.
   - Il codice di recupero serve solo a togliere il blocco: non apre i file protetti.
   - Nell'archivio si salva soltanto l'impronta del codice (PBKDF2-SHA256 con sale), mai il codice.
   - File protetti: AES-256-GCM con chiave ricavata dalla password con PBKDF2-SHA256 (200.000 giri). */
(function () {
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ITER = 200000, MIN_PW = 6;
  const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";                 /* senza I, O, 0, 1 */
  const TIPO_CIFRATO = "helpdesk-cifrato", AAD = new TextEncoder().encode("helpdesk-cifrato-v1");
  const enc = new TextEncoder(), dec = new TextDecoder();
  const SEC = (window.SEC = { attesaBlocco: 120000 });

  /* ---------------- utilità ---------------- */
  const NFC = s => String(s || "").normalize("NFC");
  function b64(bytes) { let s = ""; const n = 0x8000; for (let i = 0; i < bytes.length; i += n) s += String.fromCharCode.apply(null, bytes.subarray(i, i + n)); return btoa(s); }
  function unb64(s) { const bin = atob(String(s || "")); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  const b64url = bytes => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64url = s => { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return unb64(s); };
  const uguali = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
  const casuale = n => crypto.getRandomValues(new Uint8Array(n));
  async function impronta(segreto, sale, giri) {
    const k = await crypto.subtle.importKey("raw", enc.encode(NFC(segreto)), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: sale, iterations: giri, hash: "SHA-256" }, k, 256));
  }
  async function blocco(segreto) { const sale = casuale(16); return { iter: ITER, salt: b64(sale), hash: b64(await impronta(segreto, sale, ITER)) }; }
  async function controlla(bl, segreto) {
    try { return uguali(unb64(bl.hash), await impronta(segreto, unb64(bl.salt), +bl.iter)); } catch (e) { return false; }
  }
  const normRec = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  function codiceRecuperoNuovo() {
    const r = casuale(20); let s = "";
    for (let i = 0; i < 20; i++) s += ALFABETO[r[i] % 32];                /* 32 simboli: nessuna distorsione */
    return [0, 5, 10, 15].map(i => s.slice(i, i + 5)).join("-");
  }
  const attesaSec = n => (n < 3 ? 0 : Math.min(2 ** (n - 2), 30));
  const get = async () => (await getMeta("sicurezza")) || null;
  const set = async v => { await setMeta("sicurezza", v); try { v && v.attivo ? localStorage.setItem("hdLock", "1") : localStorage.removeItem("hdLock"); } catch (e) {} };
  const codiceOk = c => /^\d{4,8}$/.test(String(c || ""));

  /* ---------------- file protetti ---------------- */
  const eCifrato = d => !!d && typeof d === "object" && d.tipo === TIPO_CIFRATO;
  const errore = (code, msg) => Object.assign(new Error(msg), { code });
  async function chiaveAes(pw, sale, giri) {
    const k = await crypto.subtle.importKey("raw", enc.encode(NFC(pw)), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sale, iterations: giri, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function cifra(dati, pw, giri) {
    giri = giri || ITER;
    const sale = casuale(16), iv = casuale(12), chiave = await chiaveAes(pw, sale, giri);
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: AAD }, chiave, enc.encode(JSON.stringify(dati))));
    return { tipo: TIPO_CIFRATO, versione: 1, kdf: "PBKDF2-SHA256", iter: giri, salt: b64(sale), iv: b64(iv), dati: b64(c) };
  }
  async function decifra(inv, pw) {
    if (!eCifrato(inv) || inv.kdf !== "PBKDF2-SHA256") throw errore("file", "Questo non è un file protetto dell'app Help Desk.");
    let sale, iv, dati, giri;
    try { sale = unb64(inv.salt); iv = unb64(inv.iv); dati = unb64(inv.dati); giri = +inv.iter; } catch (e) { throw errore("file", "Il file protetto è incompleto o rovinato."); }
    if (!(giri >= 1000 && giri <= 5000000) || iv.length !== 12) throw errore("file", "Il file protetto non è valido.");
    let testo;
    try { testo = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: AAD }, await chiaveAes(pw, sale, giri), dati); }
    catch (e) { throw errore("pw", "Password sbagliata."); }
    try { return JSON.parse(dec.decode(testo)); } catch (e) { throw errore("file", "Il contenuto del file protetto non è valido."); }
  }
  /* password dei file ricordata su questo telefono (protetta dal blocco dell'app) */
  const pwFile = async () => (await getMeta("passwordFile")) || "";
  const salvaPwFile = async p => setMeta("passwordFile", p || "");

  /* ---------------- finestre ---------------- */
  /* Finestra con campi: bottoni [{v,testo,stile}], campi nel corpo con data-k="nome". valida(valori) → testo di errore, o "" se va bene. */
  function dlg({ titolo, corpo, bottoni, valida }) {
    return new Promise(res => {
      const ov = document.createElement("div");
      ov.className = "modal sec-ov"; ov.style.zIndex = 250;
      ov.innerHTML = `<div class="card sec-card"><h3>${h(titolo)}</h3><div class="sec-body">${corpo || ""}</div><div class="sec-err"></div>` +
        bottoni.map((b, i) => `<button type="button" class="btn ${h(b.stile || "")}" data-i="${i}">${h(b.testo)}</button>`).join("") + `</div>`;
      document.body.appendChild(ov);
      const leggi = () => { const v = {}; ov.querySelectorAll("[data-k]").forEach(e => { v[e.dataset.k] = e.type === "checkbox" ? e.checked : e.value; }); return v; };
      ov.querySelectorAll("button[data-i]").forEach(bt => bt.onclick = async () => {
        const b = bottoni[+bt.dataset.i], v = leggi();
        if (b.v === "ok" && valida) { const err = await valida(v); if (err) { ov.querySelector(".sec-err").innerHTML = `<div class="msg err">${h(err)}</div>`; return; } }
        ov.remove(); res({ btn: b.v, valori: v });
      });
      ov.querySelectorAll("input").forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") { const ok = ov.querySelector("button[data-i]"); if (ok) ok.click(); } }));
      const primo = ov.querySelector("input:not([type=checkbox])"); if (primo) setTimeout(() => primo.focus(), 60);
    });
  }
  const msgBox = (titolo, testo, bottone) => dlg({ titolo, corpo: `<div style="white-space:pre-wrap">${testo}</div>`, bottoni: [{ v: "ok", testo: bottone || "Ho capito", stile: "navy" }] });

  /* mostra il codice di recupero una volta */
  async function mostraRecupero(codice) {
    for (;;) {
      const r = await dlg({
        titolo: "Codice di recupero",
        corpo: `<div class="hint">Scrivilo su un foglio e conservalo. Serve solo se dimentichi il codice del blocco (i dati restano). Non viene mostrato di nuovo e non apre i file protetti.</div><div class="sec-code" id="secCode">${h(codice)}</div>`,
        bottoni: [{ v: "copia", testo: "Copia", stile: "" }, { v: "ok", testo: "Ho scritto il codice", stile: "navy" }]
      });
      if (r.btn === "ok") return;
      try { await navigator.clipboard.writeText(codice); } catch (e) {}
    }
  }

  /* ---------------- Face ID (WebAuthn) ---------------- */
  const faceIdPossibile = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
  async function creaFaceId() {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: casuale(32), rp: { name: "Help Desk INAIL" }, user: { id: casuale(16), name: "helpdesk", displayName: "Help Desk" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60000, attestation: "none" } });
    const r = cred.response;
    let pk = "", alg = -7;
    try { if (r.getPublicKey) pk = b64(new Uint8Array(r.getPublicKey())); if (r.getPublicKeyAlgorithm) alg = r.getPublicKeyAlgorithm(); } catch (e) {}
    return { id: b64url(new Uint8Array(cred.rawId)), pk, alg };
  }
  function derToRaw(d) {
    let i = 2; if (d[1] & 0x80) i = 2 + (d[1] & 0x7f);
    if (d[i] !== 0x02) throw new Error("firma non valida");
    const rl = d[i + 1], r = d.slice(i + 2, i + 2 + rl); i += 2 + rl;
    if (d[i] !== 0x02) throw new Error("firma non valida");
    const s = d.slice(i + 2, i + 2 + d[i + 1]);
    const fix = x => { while (x.length > 32 && x[0] === 0) x = x.slice(1); const o = new Uint8Array(32); o.set(x, 32 - x.length); return o; };
    const out = new Uint8Array(64); out.set(fix(r), 0); out.set(fix(s), 32); return out;
  }
  /* true se Face ID ha confermato che sei tu. Controlla anche che la risposta sia fatta per questa sfida e questo sito. */
  async function provaFaceId(fid) {
    const sfida = casuale(32);
    const a = await navigator.credentials.get({ publicKey: {
      challenge: sfida, allowCredentials: [{ type: "public-key", id: unb64url(fid.id), transports: ["internal"] }],
      userVerification: "required", timeout: 60000 } });
    const r = a.response, auth = new Uint8Array(r.authenticatorData), cdata = new Uint8Array(r.clientDataJSON);
    const cd = JSON.parse(dec.decode(cdata));
    if (cd.type !== "webauthn.get" || cd.origin !== location.origin || !uguali(unb64url(cd.challenge), sfida)) return false;
    const rpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(location.hostname)));
    if (!uguali(auth.slice(0, 32), rpHash) || !(auth[32] & 0x01) || !(auth[32] & 0x04)) return false;      /* presenza + verifica dell'utente */
    if (fid.pk) {
      const dati = new Uint8Array(auth.length + 32); dati.set(auth, 0); dati.set(new Uint8Array(await crypto.subtle.digest("SHA-256", cdata)), auth.length);
      const firma = new Uint8Array(r.signature), spki = unb64(fid.pk);
      if (fid.alg === -7) {
        const k = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, derToRaw(firma), dati);
      }
      if (fid.alg === -257) {
        const k = await crypto.subtle.importKey("spki", spki, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
        return crypto.subtle.verify("RSASSA-PKCS1-v1_5", k, firma, dati);
      }
    }
    return true;
  }

  /* ---------------- schermata di blocco ---------------- */
  let errori = 0, attesaFino = 0, inCorso = false;
  const radice = () => document.documentElement;
  function creaBlocco() {
    let el = document.getElementById("lockov"); if (el) return el;
    el = document.createElement("div"); el.id = "lockov";
    el.innerHTML = `<div class="lock-box"><div class="lock-ic">🔒</div><h2>Help Desk INAIL</h2><div class="lock-t" id="lockT">L'app è bloccata.</div>
      <button type="button" class="btn navy" id="lockFace">Sblocca con Face ID</button>
      <input id="lockCode" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Codice" aria-label="Codice">
      <button type="button" class="btn green" id="lockGo">Sblocca con il codice</button>
      <button type="button" class="lock-link" id="lockForgot">Codice dimenticato?</button><div id="lockErr"></div></div>`;
    document.body.appendChild(el);
    el.querySelector("#lockGo").onclick = sbloccaConCodice;
    el.querySelector("#lockCode").addEventListener("keydown", e => { if (e.key === "Enter") sbloccaConCodice(); });
    el.querySelector("#lockFace").onclick = () => sbloccaConFaceId(false);
    el.querySelector("#lockForgot").onclick = dimenticato;
    return el;
  }
  const mess = (t, err) => { const e = document.getElementById("lockErr"); if (e) e.innerHTML = t ? `<div class="msg${err ? " err" : ""}">${h(t)}</div>` : ""; };
  async function blocca() {
    const st = await get(); if (!st || !st.attivo) return false;
    const el = creaBlocco(); radice().classList.add("locked"); el.style.display = "flex";
    el.querySelector("#lockFace").style.display = st.faceid && faceIdPossibile() ? "block" : "none";
    el.querySelector("#lockCode").value = ""; mess("");
    return true;
  }
  function sblocca() {
    radice().classList.remove("locked"); const el = document.getElementById("lockov"); if (el) el.style.display = "none"; errori = 0; attesaFino = 0;
  }
  const bloccato = () => radice().classList.contains("locked");
  async function sbloccaConCodice() {
    if (inCorso) return;
    const st = await get(); if (!st) return sblocca();
    const el = document.getElementById("lockCode"), c = el.value;
    if (Date.now() < attesaFino) return mess(`Aspetta ${Math.ceil((attesaFino - Date.now()) / 1000)} secondi e riprova.`, true);
    inCorso = true;
    try {
      if (codiceOk(c) && await controlla(st.codice, c)) return sblocca();
      errori++; el.value = ""; const s = attesaSec(errori);
      if (s) attesaFino = Date.now() + s * 1000;
      mess(s ? `Codice sbagliato. Riprova tra ${s} secondi.` : "Codice sbagliato.", true);
    } finally { inCorso = false; }
  }
  async function sbloccaConFaceId(silenzioso) {
    const st = await get(); if (!st || !st.faceid || inCorso) return false;
    inCorso = true;
    try {
      if (await provaFaceId(st.faceid)) { sblocca(); return true; }
      if (!silenzioso) mess("Face ID non ha riconosciuto: scrivi il codice.", true);
    } catch (e) { if (!silenzioso) mess("Face ID non disponibile adesso: scrivi il codice.", true); }
    finally { inCorso = false; }
    return false;
  }
  async function dimenticato() {
    const r = await dlg({ titolo: "Codice dimenticato", corpo: `<div class="hint">Scrivi il codice di recupero (20 caratteri) che ti è stato mostrato quando hai attivato il blocco. I dati restano al loro posto: il blocco viene tolto.</div><input data-k="rec" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE-FGHJK-LMNPQ-RSTUV">`,
      bottoni: [{ v: "ok", testo: "Togli il blocco", stile: "navy" }, { v: "no", testo: "Annulla" }],
      valida: async v => { const st = await get(); return st && st.recupero && await controlla(st.recupero, normRec(v.rec)) ? "" : "Il codice di recupero non è giusto."; } });
    if (r.btn !== "ok") return;
    await set(null); sblocca();
    await msgBox("Blocco tolto", "I tuoi dati sono al loro posto. Puoi attivare di nuovo il blocco da Scambio › Sicurezza.");
  }

  /* ---------------- impostazioni ---------------- */
  async function chiediCodiceNuovo(titolo) {
    const r = await dlg({ titolo, corpo: `<div class="hint">Scegli un codice di 4–8 cifre.</div><label>Codice</label><input data-k="a" type="password" inputmode="numeric" maxlength="8" autocomplete="off"><label>Scrivilo di nuovo</label><input data-k="b" type="password" inputmode="numeric" maxlength="8" autocomplete="off">`,
      bottoni: [{ v: "ok", testo: "Continua", stile: "navy" }, { v: "no", testo: "Annulla" }],
      valida: v => !codiceOk(v.a) ? "Il codice deve avere da 4 a 8 cifre (solo numeri)." : v.a !== v.b ? "I due codici non sono uguali." : "" });
    return r.btn === "ok" ? r.valori.a : null;
  }
  async function chiediCodiceAttuale(titolo) {
    const r = await dlg({ titolo: titolo || "Codice attuale", corpo: `<label>Il codice di adesso</label><input data-k="c" type="password" inputmode="numeric" maxlength="8" autocomplete="off">`,
      bottoni: [{ v: "ok", testo: "OK", stile: "navy" }, { v: "no", testo: "Annulla" }],
      valida: async v => { const st = await get(); return st && codiceOk(v.c) && await controlla(st.codice, v.c) ? "" : "Il codice non è giusto."; } });
    return r.btn === "ok" ? r.valori.c : null;
  }
  async function attivaFaceId() {
    if (!faceIdPossibile()) { await msgBox("Face ID non disponibile", "Questo telefono o questo browser non permette Face ID per l'app. Usa il codice."); return false; }
    try {
      const fid = await creaFaceId(); const st = await get(); st.faceid = fid; await set(st);
      return true;
    } catch (e) { await msgBox("Face ID non attivato", "Non sono riuscito ad attivare Face ID (" + h(e && e.name || "errore") + "). Il blocco col codice funziona lo stesso."); return false; }
  }
  async function attiva() {
    const c = await chiediCodiceNuovo("Attiva il blocco"); if (!c) return false;
    const rec = codiceRecuperoNuovo();
    await set({ v: 1, attivo: true, codice: await blocco(c), recupero: await blocco(normRec(rec)), faceid: null });
    await mostraRecupero(rec);
    if (faceIdPossibile()) {
      const r = await dlg({ titolo: "Face ID", corpo: `<div>Vuoi sbloccare l'app anche con Face ID? Il codice resta sempre disponibile.</div>`, bottoni: [{ v: "ok", testo: "Attiva Face ID", stile: "navy" }, { v: "no", testo: "Solo il codice" }] });
      if (r.btn === "ok") await attivaFaceId();
    }
    return true;
  }
  async function impostazioni() {
    const ov = document.createElement("div"); ov.className = "modal sec-ov"; ov.style.zIndex = 140; document.body.appendChild(ov);
    const disegna = async () => {
      const st = await get(), attivo = !!(st && st.attivo), pf = await pwFile();
      ov.innerHTML = `<div class="card sec-card"><h3>🔒 Sicurezza</h3>
        <div class="sec-b"><b>Blocco dell'app: ${attivo ? "ATTIVO" : "non attivo"}</b>${attivo ? `<div class="hint">Face ID: ${st.faceid ? "attivo" : "non attivo"}. L'app si blocca quando la chiudi e quando resta in secondo piano più di ${Math.round(SEC.attesaBlocco / 60000)} minuti.</div>` : `<div class="hint">Con il blocco, per aprire l'app serve Face ID o un codice. Non cifra l'archivio del telefono: per quello conta il blocco dell'iPhone.</div>`}</div>
        ${attivo ? `<button class="btn navy" data-a="blocca">Blocca adesso</button><button class="btn" data-a="face">${st.faceid ? "Togli Face ID" : "Attiva Face ID"}</button><button class="btn" data-a="cambia">Cambia codice…</button><button class="btn" data-a="rec">Nuovo codice di recupero…</button><button class="btn red" data-a="togli">Togli il blocco…</button>` : `<button class="btn green" data-a="attiva">Attiva il blocco…</button>`}
        <hr><div class="sec-b"><b>Password dei file di scambio: ${pf ? "salvata su questo telefono" : "non salvata"}</b><div class="hint">Se nel programma del PC hai attivato «Proteggi i file di scambio», i file si aprono con la password del PC. Se la salvi qui, i file che mandi al PC saranno protetti anche loro.</div></div>
        <button class="btn" data-a="pwf">${pf ? "Cambia la password dei file…" : "Scrivi la password dei file…"}</button>${pf ? `<button class="btn" data-a="pwfx">Dimentica la password dei file</button>` : ""}
        <button class="btn" data-a="chiudi">Chiudi</button></div>`;
      ov.querySelectorAll("button[data-a]").forEach(b => b.onclick = async () => {
        const a = b.dataset.a;
        if (a === "chiudi") { ov.remove(); aggiornaStato(); return; }
        if (a === "blocca") { ov.remove(); await blocca(); return; }
        if (a === "attiva") await attiva();
        else if (a === "face") { if (st.faceid) { st.faceid = null; await set(st); } else await attivaFaceId(); }
        else if (a === "cambia") { const v = await chiediCodiceAttuale(); if (v) { const n = await chiediCodiceNuovo("Codice nuovo"); if (n) { const s2 = await get(); s2.codice = await blocco(n); await set(s2); await msgBox("Codice cambiato", "Fatto."); } } }
        else if (a === "rec") { const v = await chiediCodiceAttuale(); if (v) { const rec = codiceRecuperoNuovo(), s2 = await get(); s2.recupero = await blocco(normRec(rec)); await set(s2); await mostraRecupero(rec); } }
        else if (a === "togli") { const v = await chiediCodiceAttuale("Togli il blocco"); if (v) { await set(null); await msgBox("Blocco tolto", "L'app si aprirà senza chiedere niente."); } }
        else if (a === "pwf") { const r = await chiediPasswordFile(false); if (r) await salvaPwFile(r.pw); }
        else if (a === "pwfx") await salvaPwFile("");
        await disegna();
      });
    };
    await disegna();
  }
  async function aggiornaStato() { const e = document.getElementById("secStato"); if (!e) return; const st = await get(); e.textContent = st && st.attivo ? "Blocco ATTIVO" + (st.faceid ? " (Face ID + codice)" : " (codice)") : "Blocco non attivo"; }

  /* ---------------- password dei file ---------------- */
  /* chiede la password dei file; con «ricorda» propone di salvarla. → {pw, ricorda} oppure null */
  async function chiediPasswordFile(conRicorda, errore_) {
    const r = await dlg({ titolo: conRicorda ? "File protetto" : "Password dei file",
      corpo: `<div class="hint">${conRicorda ? "Questo file è protetto: scrivi la password del PC con cui è stato creato." : "È la password che hai messo nel programma del PC."}${errore_ ? `<br><b style="color:var(--red)">${h(errore_)}</b>` : ""}</div><label>Password</label><input data-k="pw" type="password" autocomplete="off" autocapitalize="none" spellcheck="false">${conRicorda ? `<label class="sec-chk"><input data-k="ricorda" type="checkbox" checked> Ricorda su questo telefono</label>` : ""}`,
      bottoni: [{ v: "ok", testo: "OK", stile: "navy" }, { v: "no", testo: "Annulla" }], valida: v => v.pw ? "" : "Scrivi la password." });
    return r.btn === "ok" ? { pw: r.valori.pw, ricorda: conRicorda ? !!r.valori.ricorda : true } : null;
  }
  /* apre un file protetto: prima con la password ricordata, poi chiedendola */
  async function leggiFile(inv) {
    if (!eCifrato(inv)) return inv;
    const salvata = await pwFile();
    if (salvata) { try { return await decifra(inv, salvata); } catch (e) { if (e.code === "file") throw e; } }
    let err = "";
    for (;;) {
      const r = await chiediPasswordFile(true, err);
      if (!r) throw errore("annullato", "Il file è protetto: serve la password con cui è stato creato.");
      try { const d = await decifra(inv, r.pw); if (r.ricorda) await salvaPwFile(r.pw); return d; }
      catch (e) { if (e.code === "file") throw e; err = "Con quella password il file non si apre. Riprova."; }
    }
  }
  /* protegge un file in uscita se sul telefono c'è la password dei file */
  async function proteggi(dati) { const p = await pwFile(); return p ? cifra(dati, p) : dati; }

  /* ---------------- avvio e blocco automatico ---------------- */
  let nascostoDa = 0;
  async function avvia() {
    const st = await get();
    if (!st || !st.attivo) { try { localStorage.removeItem("hdLock"); } catch (e) {} radice().classList.remove("locked"); aggiornaStato(); return; }
    await blocca(); aggiornaStato();
    if (st.faceid) sbloccaConFaceId(true);
    document.addEventListener("visibilitychange", async () => {
      if (document.hidden) { nascostoDa = Date.now(); return; }
      if (nascostoDa && Date.now() - nascostoDa > SEC.attesaBlocco && !bloccato()) { await blocca(); const s = await get(); if (s && s.faceid) sbloccaConFaceId(true); }
      nascostoDa = 0;
    });
  }

  /* ---------------- stile ---------------- */
  const stile = document.createElement("style");
  stile.textContent = "html.locked body>*:not(#lockov):not(.sec-ov){visibility:hidden!important}" +
    "#lockov{display:none;position:fixed;inset:0;z-index:200;background:var(--light);align-items:center;justify-content:center;padding:20px}html.locked #lockov{display:flex}" +
    ".lock-box{width:100%;max-width:360px;text-align:center}.lock-ic{font-size:44px}.lock-t{color:var(--grey);margin:0 0 8px}" +
    "#lockCode{width:100%;font:inherit;font-size:22px;letter-spacing:6px;text-align:center;padding:12px;border:1px solid var(--border);border-radius:10px;margin-top:10px}" +
    ".lock-link{background:none;border:0;color:var(--navy);font:inherit;font-weight:700;text-decoration:underline;margin-top:14px;padding:8px}" +
    ".sec-card{margin:6vh auto 0;max-width:520px}.sec-body{font-size:15px;margin:6px 0 4px}.sec-body input:not([type=checkbox]){width:100%;font:inherit;padding:11px;border:1px solid var(--border);border-radius:10px}" +
    ".sec-code{font:700 19px/1.3 ui-monospace,Menlo,monospace;letter-spacing:0;text-align:center;color:var(--navy);background:#fff;border:1px solid var(--border);border-radius:10px;padding:14px 8px;margin:10px 0;overflow-wrap:anywhere}" +
    ".sec-b{margin:6px 0}.sec-card hr{border:0;border-top:1px solid var(--border);margin:14px 0 6px}.sec-chk{display:flex;gap:8px;align-items:center;font-weight:600}.sec-chk input{width:20px;height:20px}";
  document.head.appendChild(stile);

  Object.assign(SEC, { avvia, blocca, sblocca, bloccato, impostazioni, aggiornaStato, cifra, decifra, eCifrato, leggiFile, proteggi, pwFile, salvaPwFile, faceIdPossibile,
    attiva, stato: get, codiceOk, _test: { impronta, blocco, controlla, codiceRecuperoNuovo, derToRaw, ITER, MIN_PW } });
})();
