/* Bolle dei toner: registro il toner quando arriva (entra nell'inventario del piano) e lo "monto" quando lo cambio.
   - Arrivo: leggo il codice a barre della bolla (o la foto), scelgo colore, edificio e piano. Il toner e' "da montare".
   - Montaggio: inquadro il QR (o il codice a barre) del seriale della stampante: l'app la riconosce e controlla che
     il seriale coincida con quello scritto sulla bolla. "Montato adesso" scrive il cambio toner con data e ora,
     tiene il numero della bolla e la foto, e toglie il toner dall'inventario del piano.
   - La scorta (magazzino) sale all'arrivo e scende al montaggio, come gli altri cambi toner.
   - QR delle stampanti (stessi del PC): «HDTON:» sul cartellino della scrivania = toner arrivato per quella stampante (si apre «Nuova bolla»
     con edificio, piano e stampante gia' scelti); «HDPRN:» sull'etichetta attaccata sulla stampante = scheda della stampante. Si inquadrano
     da «Inquadra il QR» (Stampanti, o Altro): il QR non si legge con la fotocamera normale dell'iPhone, perche' l'app ha i suoi dati.
   Si usa da Stampanti › Cambi toner (elenco), Stampanti › Scorta (inventario per piano) e dalla scheda stampante. */
"use strict";
window.BOL = (function () {
  const LETTER = { K: "Nero", C: "Azzurro", M: "Magenta", Y: "Giallo" };
  const colorOfCode = c => { const m = /^[A-Z]{2,4}\d{2,4}([KCMY])$/i.exec(String(c || "").replace(/[\s-]+/g, "")); return m ? LETTER[m[1].toUpperCase()] : ""; };
  const snNorm = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const cmpDt = (a, b) => String(b.data_arrivo || "").localeCompare(String(a.data_arrivo || ""));
  let all = [];

  async function load() { all = await getAll("bolle"); }
  const pending = () => all.filter(b => b.stato !== "montato");
  const edName = uid => { const e = edifici.find(x => x.uid === uid); return e ? e.nome : "?"; };
  const placeOf = b => `${edName(b.edificio_uid)} · ${floorLabel(b.piano)}`;
  const label = b => b.numero ? `bolla ${b.numero}` : b.codice ? `codice ${b.codice}` : "bolla";
  const floorsOf = e => {
    const set = new Set();
    for (let f = Math.max(e.piano_min, e.piano_max); f >= Math.min(e.piano_min, e.piano_max); f--) set.add(f);
    stampanti.filter(s => s.edificio_uid === e.uid).forEach(s => set.add(s.piano));
    return [...set].sort((a, c) => c - a);
  };
  const prnOption = s => `<option value="${esc(s.uid)}">${esc(printerName(s))}${s.modello ? " · " + esc(s.modello) : ""}${s.seriale ? " · " + esc(s.seriale) : ""}</option>`;
  const colChips = (id, on) => `<div class="chips" id="${id}">${COLORI.map(c => `<button type="button" data-c="${c[0]}"${c[0] === on ? ' class="on"' : ""}><span class="sw" style="background:${c[1]}"></span>${c[0]}</button>`).join("")}</div>`;
  const tag = b => b.stato === "montato" ? `<span class="tag bolOk">Montato</span>` : `<span class="tag bolWait">Da montare</span>`;
  function chipsPick(id, onChange) {
    let cur = (document.querySelector(`#${id} button.on`) || {}).dataset;
    cur = cur ? cur.c : "";
    document.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => {
      cur = b.dataset.c;
      document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle("on", x === b));
      if (onChange) onChange(cur);
    });
    return { get: () => cur, set: c => { cur = c; document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle("on", x.dataset.c === c)); } };
  }

  /* ---------------- numeri per la scorta e per la vista a piani ---------------- */
  /* toner arrivati sul telefono dopo l'ultimo invio di scorta dal PC: si sommano al magazzino */
  function arrivalsByKey(agg) {
    const m = {};
    all.forEach(b => {
      if (b.daPC || !b.modello || !((b.arrivo_mod || "") > (agg || ""))) return;
      const k = scKey(b.modello, b.colore); m[k] = (m[k] || 0) + 1;
    });
    return m;
  }
  const pendingAt = (euid, piano) => pending().filter(b => b.edificio_uid === euid && b.piano === piano);
  function badge(euid, piano) {
    const n = pendingAt(euid, piano).length;
    return n ? `<span class="bolB" title="${n} toner arrivati, ancora da montare">📦${n}</span>` : "";
  }
  const countText = list => COLORI.map(c => [c[0], list.filter(b => b.colore === c[0]).length]).filter(x => x[1]).map(x => `${x[0]} ×${x[1]}`).join(" · ");

  /* ---------------- elenco (Stampanti › Cambi toner) ---------------- */
  function renderList(el) {
    if (!el) return;
    const p = pending().sort(cmpDt), done = all.filter(b => b.stato === "montato").sort((a, c) => String(c.data_montaggio || "").localeCompare(String(a.data_montaggio || "")));
    const line = b => `<div class="card" data-b="${esc(b.uid)}"><h3><span class="sw" style="background:${colHex(b.colore)}"></span>${esc(b.colore)} ${tag(b)}</h3><div class="meta">${esc(placeOf(b))} · arrivato ${fmtDt(b.data_arrivo)}</div><div class="meta">${esc(label(b))}${b.stato === "montato" ? " · montato " + fmtDt(b.data_montaggio) : ""}</div></div>`;
    el.innerHTML = `<div class="card bolBox"><h3>📦 Toner in arrivo (bolle)</h3>
      <div class="meta">${p.length ? `Da montare: <b>${p.length}</b>` : "Nessun toner da montare."}</div>
      <button class="btn green" id="bolNew" type="button">📦 Nuova bolla (toner arrivato)</button>
      <button class="btn navy" id="bolFind" type="button">🔎 Trova il toner dalla scatola</button>
      <div id="bolPend">${p.map(line).join("")}</div>
      ${done.length ? `<details class="flt"><summary>Montati di recente (${Math.min(done.length, 8)})</summary><div>${done.slice(0, 8).map(line).join("")}</div></details>` : ""}</div>`;
    $("bolNew").onclick = () => openNew();
    $("bolFind").onclick = () => openFind();
    el.querySelectorAll("[data-b]").forEach(c => c.onclick = () => open(c.dataset.b));
  }
  /* ---------------- inventario per piano (Stampanti › Scorta) ---------------- */
  function renderStock(el) {
    if (!el) return;
    const p = pending();
    if (!p.length) { el.innerHTML = `<div class="card"><h3>📦 Toner nei piani</h3><div class="hint">Nessun toner da montare nei piani. Quando registri una bolla, il toner compare qui diviso per piano.</div></div>`; return; }
    const groups = new Map();
    p.forEach(b => { const k = b.edificio_uid + "|" + b.piano; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); });
    const rows = [...groups.values()].sort((a, c) => edName(a[0].edificio_uid).localeCompare(edName(c[0].edificio_uid), "it") || c[0].piano - a[0].piano);
    el.innerHTML = `<div class="card"><h3>📦 Toner nei piani (da montare): ${p.length}</h3>` + rows.map(g => `<div class="bolFloor"><b>${esc(placeOf(g[0]))}</b> · ${g.length}<div class="meta">${esc(countText(g))}</div>${g.sort(cmpDt).map(b => `<div class="bolRow" data-b="${esc(b.uid)}"><span class="sw" style="background:${colHex(b.colore)}"></span>${esc(b.colore)} · ${esc(label(b))} · ${fmtDt(b.data_arrivo)}</div>`).join("")}</div>`).join("") + `</div>`;
    el.querySelectorAll("[data-b]").forEach(c => c.onclick = () => open(c.dataset.b));
  }

  /* ---------------- arrivo: nuova bolla ---------------- */
  /* opz = { stampante_uid, msg }: con stampante_uid (dal QR della scrivania) edificio, piano e stampante sono gia' scelti */
  function openNew(opz) {
    opz = opz || {};
    const m = $("modal"), last = all.slice().sort(cmpDt)[0];
    const prn = opz.stampante_uid ? stampanti.find(s => s.uid === opz.stampante_uid) || null : null;
    const gia = prn ? perStampante(prn, pending()).proprie : [];
    const banner = prn ? `<div class="msg" id="bnPrn">🖨 Toner per <b>${esc(printerName(prn))}</b>${prn.modello ? " · " + esc(prn.modello) : ""}<br>${esc(prnLabel(prn))}<br>${gia.length ? `Già assegnati a questa stampante: <b>${esc(countText(gia))}</b>` : "Nessun toner assegnato a questa stampante, per ora."}</div><button class="btn navy sm" id="bnPrnOpen" type="button">Apri la scheda della stampante</button>` : "";
    if (!edifici.length) { m.innerHTML = `<div class="card full"><h3>📦 Toner arrivato</h3><div class="hint">Non ci sono ancora edifici e stampanti sul telefono. Nel programma del PC usa File › Esporta dati per il telefono, poi qui in Scambio › Ricevi dal PC.</div><button class="btn" id="bnClose" type="button">Chiudi</button></div>`; m.classList.remove("hidden"); $("bnClose").onclick = () => m.classList.add("hidden"); return; }
    let photo = "", dirty = false;
    m.innerHTML = `<div class="card full"><h3>📦 Toner arrivato (bolla)</h3>${banner}
      <div class="hint">Inquadra il codice a barre in alto sulla bolla (tasto 📷) oppure scatta una foto della bolla: se il codice si legge, lo scrivo io. Poi scegli colore e piano: il toner entra nell'inventario di quel piano.</div>
      <label for="bnCode">Codice a barre della bolla</label><input id="bnCode" data-scan="any" autocapitalize="characters" autocomplete="off" placeholder="es. LE:920245766">
      <label for="bnNum">Numero della bolla (Delivery Note, facoltativo)</label><input id="bnNum" inputmode="numeric" autocomplete="off" placeholder="es. 0024953032">
      <button class="btn navy" id="bnPhotoBtn" type="button">📷 Scatta la foto della bolla</button>
      <input type="file" id="bnFile" accept="image/*" capture="environment" style="display:none"><div id="bnPrev"></div>
      <label for="bnTn">Codice del toner (facoltativo, es. TNP79M)</label><input id="bnTn" autocapitalize="characters" autocomplete="off">
      <label>Colore del toner</label>${colChips("bnCols", "")}
      <div class="row"><div><label for="bnEd">Edificio</label><select id="bnEd"></select></div><div><label for="bnPi">Piano</label><select id="bnPi"></select></div></div>
      <label for="bnPr">Stampante a cui serve (se la sai)</label><select id="bnPr"></select>
      <label for="bnSn">Seriale scritto sulla bolla (facoltativo)</label><input id="bnSn" data-scan="serial" autocapitalize="characters" autocomplete="off">
      <label for="bnDt">Arrivato il</label><input id="bnDt" type="datetime-local" value="${localInput()}">
      <label for="bnNote">Note</label><input id="bnNote">
      <button class="btn green" id="bnSave" type="button">${prn ? "Registra il toner arrivato" : "Metti nell'inventario del piano"}</button>
      <button class="btn" id="bnClose" type="button">Chiudi</button><div id="bnMsg"></div></div>`;
    m.classList.remove("hidden");
    const cols = chipsPick("bnCols");
    const fillFloors = (euid, piano) => {
      const e = edifici.find(x => x.uid === euid) || edifici[0], fl = floorsOf(e);
      $("bnPi").innerHTML = fl.map(f => `<option value="${f}">${esc(floorLabel(f))}</option>`).join("");
      $("bnPi").value = String(fl.includes(piano) ? piano : fl[0]);
      fillPrinters();
    };
    const fillPrinters = (sel) => {
      const ps = stampanti.filter(s => s.edificio_uid === $("bnEd").value && String(s.piano) === $("bnPi").value);
      $("bnPr").innerHTML = `<option value="">(non so / lo scelgo al montaggio)</option>` + ps.map(prnOption).join("");
      if (sel) $("bnPr").value = sel;
    };
    $("bnEd").innerHTML = edifici.map(e => `<option value="${esc(e.uid)}">${esc(e.nome)}</option>`).join("");
    $("bnEd").value = prn && edifici.some(e => e.uid === prn.edificio_uid) ? prn.edificio_uid : last && edifici.some(e => e.uid === last.edificio_uid) ? last.edificio_uid : edifici[0].uid;
    fillFloors($("bnEd").value, prn ? prn.piano : last ? last.piano : null);
    if (prn) fillPrinters(prn.uid);
    $("bnEd").onchange = () => fillFloors($("bnEd").value, null);
    $("bnPi").onchange = () => fillPrinters();
    $("bnDt").addEventListener("input", () => { dirty = true; });
    $("bnTn").addEventListener("input", () => { const c = colorOfCode($("bnTn").value); if (c) cols.set(c); });
    const hint = (t, err) => show($("bnMsg"), t, err);
    if (opz.msg) hint(opz.msg);
    if (prn) $("bnPrnOpen").onclick = () => { m.classList.add("hidden"); try { openPrinter(prn.uid); } catch (e) { /* niente */ } };
    /* il seriale scritto sulla bolla riconosce la stampante (e quindi piano ed edificio) */
    const bySerial = sn => { const k = snNorm(sn); return k ? stampanti.find(s => snNorm(s.seriale) === k) : null; };
    const onSn = () => {
      const s = bySerial($("bnSn").value);
      if (!s) { if ($("bnSn").value.trim()) hint("Nessuna stampante ha questo seriale: scegli edificio e piano a mano."); return; }
      $("bnEd").value = s.edificio_uid; fillFloors(s.edificio_uid, s.piano); fillPrinters(s.uid);
      hint("Stampante riconosciuta: " + prnLabel(s) + ".");
    };
    $("bnSn").addEventListener("change", onSn);
    $("bnPhotoBtn").onclick = () => { $("bnFile").value = ""; $("bnFile").click(); };
    $("bnFile").onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      hint("Leggo la foto…");
      photo = await shrink(f, 1600);
      $("bnPrev").innerHTML = `<img src="${photo}" alt="Foto della bolla" style="margin-top:8px">`;
      let got = null;
      if (!$("bnCode").value.trim() && window.SCAN) { try { got = await SCAN.decodeFile(f, "any"); } catch (er) { got = null; } }
      if (got && got.text) { $("bnCode").value = got.text; hint("Foto salvata. Ho letto il codice a barre: " + got.text); }
      else hint($("bnCode").value.trim() ? "Foto salvata." : "Foto salvata. Il codice a barre non l'ho letto: usa il tasto 📷 accanto al codice oppure scrivilo.");
    };
    $("bnClose").onclick = () => m.classList.add("hidden");
    $("bnSave").onclick = async () => {
      const code = $("bnCode").value.trim(), num = $("bnNum").value.trim(), col = cols.get(), euid = $("bnEd").value, piano = parseInt($("bnPi").value, 10);
      if (!code && !num && !photo) return hint("Serve almeno il codice a barre, il numero o la foto della bolla.", true);
      if (!col) return hint("Tocca il colore del toner (o scrivi il codice del toner).", true);
      if (!euid || Number.isNaN(piano)) return hint("Scegli edificio e piano.", true);
      if (!$("bnDt").value) return hint("Controlla data e ora.", true);
      const twin = all.find(b => (code && b.codice === code) || (num && b.numero === num));
      if (twin && !confirm(`Questa bolla è già registrata (${fmtDt(twin.data_arrivo)}, ${twin.colore}). La registro di nuovo?`)) return;
      const pr = stampanti.find(s => s.uid === $("bnPr").value) || null;
      const dt = dirty ? toDataOra($("bnDt").value) : toDataOra(localInput());
      const rec = { uid: uuid(), codice: code, numero: num, toner_codice: $("bnTn").value.trim().toUpperCase(), colore: col, edificio_uid: euid, piano, stampante_uid: pr ? pr.uid : "", modello: pr ? (pr.modello || "") : "", seriale_bolla: $("bnSn").value.trim().toUpperCase(), data_arrivo: dt, arrivo_mod: nowIso(), stato: "da_montare", data_montaggio: "", stampante_montata_uid: "", seriale_letto: "", toner_uid: "", foto: photo, note: $("bnNote").value.trim(), modificato: nowIso() };
      await put("bolle", rec);
      await load(); if (typeof renderPrn === "function") renderPrn();
      if (prn && pr && pr.uid === prn.uid) {            /* dal QR della scrivania: restano pronti per il toner dopo (di solito ne arrivano piu' colori) */
        openNew({ stampante_uid: prn.uid, msg: `Registrato: ${col} per ${printerName(prn)} (${label(rec)}). Puoi registrare un altro toner per questa stampante, oppure chiudere.` });
        return;
      }
      m.classList.add("hidden");
      open(rec.uid, null, `Registrato: ${col} · ${placeOf(rec)}. Ora è nell'inventario del piano, da montare.`);
    };
  }

  /* ---------------- scheda della bolla e montaggio ---------------- */
  function open(uid, presel, msg, err) {
    const b = all.find(x => x.uid === uid); if (!b) return;
    const m = $("modal"), done = b.stato === "montato";
    const intended = stampanti.find(s => s.uid === b.stampante_uid) || null;
    const mounted = stampanti.find(s => s.uid === b.stampante_montata_uid) || null;
    const expectSn = snNorm(b.seriale_bolla) || (intended ? snNorm(intended.seriale) : "");
    const sorted = stampanti.slice().sort((a, c) => (c.edificio_uid === b.edificio_uid && c.piano === b.piano) - (a.edificio_uid === b.edificio_uid && a.piano === b.piano) || prnLabel(a).localeCompare(prnLabel(c), "it"));
    m.innerHTML = `<div class="card full"><h3><span class="sw" style="background:${colHex(b.colore)}"></span>${esc(b.colore)} ${tag(b)}</h3>
      <div class="meta">${esc(placeOf(b))} · arrivato ${fmtDt(b.data_arrivo)}</div>
      <div class="meta">${b.numero ? "Bolla n. <b>" + esc(b.numero) + "</b>" : ""}${b.numero && b.codice ? " · " : ""}${b.codice ? "codice <b>" + esc(b.codice) + "</b>" : ""}${b.toner_codice ? " · toner " + esc(b.toner_codice) : ""}</div>
      ${b.seriale_bolla ? `<div class="meta">Seriale sulla bolla: <b>${esc(b.seriale_bolla)}</b></div>` : ""}${intended ? `<div class="meta">Stampante indicata: ${esc(prnLabel(intended))}</div>` : ""}${b.note ? `<div class="meta">Note: ${esc(b.note)}</div>` : ""}
      ${b.foto ? `<img src="${b.foto}" alt="Foto della bolla" style="margin-top:8px">` : ""}
      ${done ? `<label>Montato</label><div class="meta">${fmtDt(b.data_montaggio)} · ${mounted ? esc(prnLabel(mounted)) : "stampante non più presente"}${b.seriale_letto ? " · seriale letto " + esc(b.seriale_letto) : ""}</div>
        <button class="btn navy" id="bmUndo" type="button">↩ Annulla il montaggio</button>`
      : `<label for="bmSn">Seriale della stampante (QR o codice a barre)</label><input id="bmSn" data-scan="serial" autocapitalize="characters" autocomplete="off" placeholder="inquadra l'etichetta della stampante">
        <label for="bmPr">oppure scegli la stampante</label><select id="bmPr"><option value="">(scegli)</option>${sorted.map(s => `<option value="${esc(s.uid)}">${esc(prnLabel(s))}${s.seriale ? " · " + esc(s.seriale) : ""}</option>`).join("")}</select>
        <div id="bmCheck"></div>
        <label>Colore del toner</label>${colChips("bmCols", b.colore)}
        <label for="bmDt">Montato il (se non lo tocchi, uso l'ora di adesso)</label><input id="bmDt" type="datetime-local" value="${localInput()}">
        <button class="btn green" id="bmGo" type="button">✅ Montato adesso</button>`}
      <button class="btn red sm" id="bmDel" type="button" style="margin-top:10px">Elimina la bolla</button>
      <button class="btn" id="bmClose" type="button">Chiudi</button><div id="bmMsg"></div></div>`;
    m.classList.remove("hidden");
    if (msg) show($("bmMsg"), msg, err);
    $("bmClose").onclick = () => m.classList.add("hidden");
    $("bmDel").onclick = async () => {
      if (!confirm(done ? "Eliminare questa bolla? Il cambio toner già registrato resta nello storico." : "Eliminare questa bolla? Il toner esce dall'inventario del piano.")) return;
      await del("bolle", b.uid); await load(); renderPrn(); m.classList.add("hidden");
    };
    if (done) {
      $("bmUndo").onclick = async () => {
        if (!confirm("Annullo il montaggio? Il cambio toner collegato viene tolto dallo storico e il toner torna da montare.\nSe avevi già mandato i dati al PC, togli il cambio anche lì.")) return;
        if (b.toner_uid) await del("toner", b.toner_uid);
        await put("bolle", { ...b, stato: "da_montare", data_montaggio: "", stampante_montata_uid: "", seriale_letto: "", toner_uid: "", modificato: nowIso() });
        await load(); await loadPrn(); renderPrn(); open(uid, null, "Montaggio annullato: il toner è di nuovo da montare.");
      };
      return;
    }
    const cols = chipsPick("bmCols");
    let dirty = false;
    $("bmDt").addEventListener("input", () => { dirty = true; });
    /* controllo fra la bolla e la stampante scelta */
    const state = { pr: null, sn: "", bad: false };
    const check = () => {
      const pr = stampanti.find(s => s.uid === $("bmPr").value) || null, read = snNorm($("bmSn").value), actual = read || (pr ? snNorm(pr.seriale) : "");
      state.pr = pr; state.sn = read; state.bad = false;
      let html = "";
      if (read && !stampanti.some(s => snNorm(s.seriale) === read) && !pr) html = `<div class="msg">Ho letto il seriale ${esc(read)}, ma nessuna stampante lo ha. Scegli la stampante dalla lista.</div>`;
      else if (pr && expectSn && actual) {
        if (actual === expectSn) html = `<div class="msg">✔ Stampante giusta: il seriale coincide con la bolla (${esc(actual)}).</div>`;
        else { state.bad = true; html = `<div class="msg err">⚠ Il seriale non coincide: la bolla è per ${esc(b.seriale_bolla || (intended && intended.seriale) || expectSn)}, questa stampante è ${esc(actual)}.</div>`; }
      } else if (pr && expectSn) html = `<div class="msg">Di questa stampante non so il seriale: non posso controllarlo con la bolla. Inquadra l'etichetta oppure procedi.</div>`;
      else if (pr) html = pr.edificio_uid === b.edificio_uid && pr.piano === b.piano ? `<div class="msg">✔ Stesso piano della bolla (${esc(floorLabel(pr.piano))}).</div>` : (state.bad = true, `<div class="msg err">⚠ Questa stampante è in ${esc(prnLabel(pr))}, ma il toner è arrivato a ${esc(placeOf(b))}.</div>`);
      $("bmCheck").innerHTML = html;
    };
    const onSn = () => {
      const k = snNorm($("bmSn").value); if (!k) return check();
      const s = stampanti.find(x => snNorm(x.seriale) === k) || (expectSn === k ? intended : null);
      if (s) $("bmPr").value = s.uid;
      check();
    };
    $("bmSn").addEventListener("change", onSn);
    $("bmPr").onchange = check;
    if (presel && stampanti.some(s => s.uid === presel)) $("bmPr").value = presel;
    check();
    $("bmGo").onclick = async () => {
      if (!state.pr) return show($("bmMsg"), "Inquadra il seriale della stampante o sceglila dalla lista.", true);
      const col = cols.get(); if (!col) return show($("bmMsg"), "Tocca il colore del toner.", true);
      if (!$("bmDt").value) return show($("bmMsg"), "Controlla data e ora.", true);
      if (state.bad && !confirm("Attenzione: la stampante non corrisponde alla bolla. Lo registro lo stesso?")) return;
      const dt = dirty ? toDataOra($("bmDt").value) : toDataOra(localInput());
      const note = `Bolla ${b.numero || b.codice || ""}${b.numero && b.codice ? " (" + b.codice + ")" : ""}${state.bad ? " - stampante diversa da quella della bolla" : ""}`.trim();
      const tuid = uuid();
      await put("toner", { uid: tuid, stampante_uid: state.pr.uid, colore: col, data_ora: dt, note, bolla_uid: b.uid, modificato: nowIso() });
      await put("bolle", { ...b, colore: col, modello: b.modello || state.pr.modello || "", stato: "montato", data_montaggio: dt, stampante_montata_uid: state.pr.uid, seriale_letto: state.sn ? state.sn.toUpperCase() : "", toner_uid: tuid, modificato: nowIso() });
      await load(); await loadPrn(); renderPrn();
      open(uid, null, `Registrato: ${col} montato il ${fmtDt(dt)} su ${printerName(state.pr)}. Il toner è uscito dall'inventario del piano.`);
    };
  }

  /* ---------------- trova il toner dalla scatola ---------------- */
  /* Inquadro il codice a barre della bolla (o scrivo codice, numero, seriale o codice toner): l'app dice dove va.
     punteggio 3 = uguale, 2 = contenuto (cifre finali, o lo scanner ha letto un prefisso in piu') */
  function trovaToner(query, lista) {
    const k = snNorm(query);
    if (k.length < 3) return [];
    const pt = b => {
      let best = 0;
      [b.codice, b.numero, b.seriale_bolla, b.toner_codice].forEach(f => {
        const n = snNorm(f); if (!n) return;
        if (n === k) best = Math.max(best, 3);
        else if (k.length >= 4 && n.includes(k)) best = Math.max(best, 2);
        else if (n.length >= 5 && k.includes(n)) best = Math.max(best, 2);
      });
      return best;
    };
    return (lista || []).map(b => ({ b, p: pt(b) })).filter(x => x.p > 0)
      .sort((a, c) => c.p - a.p || String(a.b.edificio_uid).localeCompare(String(c.b.edificio_uid)) || c.b.piano - a.b.piano || String(a.b.colore).localeCompare(String(c.b.colore), "it"))
      .map(x => x.b);
  }
  /* i QR delle stampanti contengono «HDPRN:» (etichetta sulla stampante: scheda) o «HDTON:» (cartellino sulla scrivania: toner arrivato)
     + l'identificativo della stampante; vale anche il seriale intero */
  function stampanteDaCodice(query, lista) {
    const k = snNorm(query);
    if (k.length < 6) return null;
    const l = lista || [];
    if (k.startsWith("HDPRN") || k.startsWith("HDTON")) return l.find(s => snNorm(s.uid) === k.slice(5)) || { sconosciuta: true };
    return l.find(s => snNorm(s.seriale) === k) || null;
  }
  /* che QR e': "toner" (cartellino della scrivania), "scheda" (etichetta sulla stampante) o "" */
  function tipoQr(query) {
    const k = snNorm(query);
    return k.startsWith("HDTON") ? "toner" : k.startsWith("HDPRN") ? "scheda" : "";
  }
  /* «Inquadra il QR»: la fotocamera legge il QR (o il codice a barre di una bolla) e l'app va dove serve */
  function inquadra() {
    if (!window.SCAN || !SCAN.open) return openFind();
    SCAN.open({ kind: "any", title: "Inquadra il QR di una stampante", onCode: t => vaiQr(t), onManual: () => openFind() });
  }
  async function vaiQr(text) {
    try { await load(); } catch (e) { /* uso quello che c'è */ }
    const pr = stampanteDaCodice(text, stampanti);
    if (!pr || pr.sconosciuta) return openFind(text);                 /* non è una stampante: provo come codice di una bolla */
    if (tipoQr(text) === "toner") return openNew({ stampante_uid: pr.uid });
    try { openPrinter(pr.uid); } catch (e) { openFind(text); }
  }
  /* i toner da montare di una stampante: quelli indicati per lei (per stampante o per seriale scritto sulla bolla) e quelli del suo piano senza stampante indicata */
  function perStampante(st, lista) {
    const sn = snNorm(st.seriale), proprie = [], piano = [];
    (lista || []).forEach(b => {
      if (b.stato === "montato") return;
      if (b.stampante_uid) { if (b.stampante_uid === st.uid) proprie.push(b); return; }
      const bs = snNorm(b.seriale_bolla);
      if (bs) { if (sn && bs === sn) proprie.push(b); return; }
      if (b.edificio_uid === st.edificio_uid && b.piano === st.piano) piano.push(b);
    });
    return { proprie, piano };
  }
  function openFind(q0) {
    const m = $("modal");
    m.innerHTML = `<div class="card full"><h3>🔎 Trova il toner dalla scatola</h3>
      <div class="hint">Prendi una scatola e inquadra il codice a barre della bolla (tasto 📷), oppure inquadra il QR del cartellino della stampante. Puoi anche scrivere il codice della bolla, il numero, il seriale o il codice del toner (anche solo le ultime cifre).</div>
      <label for="tfQ">Codice letto o scritto</label><input id="tfQ" data-scan="any" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="es. LE:920245766 oppure TN324K">
      <div id="tfOut"></div>
      <button class="btn" id="tfClose" type="button">Chiudi</button></div>`;
    m.classList.remove("hidden");
    $("tfClose").onclick = () => m.classList.add("hidden");
    const inp = $("tfQ"), out = $("tfOut");
    const card = (b, done, presel) => {
      const intended = stampanti.find(s => s.uid === b.stampante_uid) || null;
      const mounted = stampanti.find(s => s.uid === b.stampante_montata_uid) || null;
      const sn = b.seriale_bolla || (intended && intended.seriale) || "";
      return `<div class="card" data-tf="${esc(b.uid)}"><h3><span class="sw" style="background:${colHex(b.colore)}"></span>${esc(b.colore)} ${tag(b)}</h3>
        <div class="meta"><b>Va in:</b> ${esc(placeOf(b))}</div>
        ${intended ? `<div class="meta"><b>Stampante:</b> ${esc(printerName(intended))}${intended.modello ? " · " + esc(intended.modello) : ""}</div>` : `<div class="meta">La bolla non dice la stampante: scegli tu quella del piano.</div>`}
        ${sn ? `<div class="meta"><b>Seriale:</b> ${esc(sn)}</div>` : ""}
        <div class="meta">${esc(label(b))}${b.toner_codice ? " · toner " + esc(b.toner_codice) : ""}</div>
        ${done ? `<div class="meta">Già montato ${fmtDt(b.data_montaggio)}${mounted ? " su " + esc(printerName(mounted)) : ""}.</div>` : ""}
        <button class="btn ${done ? "" : "green"} sm" type="button" data-open="${esc(b.uid)}"${presel ? ` data-pr="${esc(presel)}"` : ""}>${done ? "Vedi la bolla" : "Apri per montarlo"}</button></div>`;
    };
    let ultimo = null;
    const run = () => {
      const q = inp.value;
      /* se il testo non è cambiato non ridisegno: toccando un risultato il campo perde il fuoco e scatta «change», che altrimenti cancellerebbe il pulsante prima del tocco */
      if (q === ultimo) return;
      ultimo = q;
      if (snNorm(q).length < 3) { out.innerHTML = q.trim() ? `<div class="msg">Servono almeno 3 caratteri.</div>` : ""; return; }
      const pr = stampanteDaCodice(q, stampanti);
      if (pr && pr.sconosciuta) {
        out.innerHTML = `<div class="msg err">Questo cartellino è di una stampante che il telefono non conosce. Sul PC: File › Esporta dati per il telefono; poi qui Scambio › Ricevi dal PC.</div>`;
        return;
      }
      if (pr) {
        const x = perStampante(pr, pending());
        let h = `<div class="msg">🖨 <b>${esc(printerName(pr))}</b>${pr.modello ? " · " + esc(pr.modello) : ""}<br>${esc(prnLabel(pr))}${pr.seriale ? "<br>Seriale " + esc(pr.seriale) : ""}</div>`;
        h += x.proprie.length ? `<div class="meta" style="margin-top:8px"><b>Toner da montare in questa stampante: ${x.proprie.length}</b></div>` + x.proprie.map(b => card(b, false, pr.uid)).join("")
          : `<div class="msg err">Nessun toner da montare assegnato a questa stampante.</div>`;
        if (x.piano.length) h += `<div class="meta" style="margin-top:8px">Sullo stesso piano, senza stampante indicata (${x.piano.length}):</div>` + x.piano.map(b => card(b, false, pr.uid)).join("");
        h += `<button class="btn green sm" type="button" data-arr="${esc(pr.uid)}">📦 Toner arrivato per questa stampante</button>`;
        h += `<button class="btn navy sm" type="button" data-prn="${esc(pr.uid)}">Apri la scheda della stampante</button>`;
        out.innerHTML = h;
        out.querySelectorAll("[data-arr]").forEach(bt => bt.onclick = () => openNew({ stampante_uid: bt.dataset.arr }));
        out.querySelectorAll("[data-open]").forEach(bt => bt.onclick = () => open(bt.dataset.open, bt.dataset.pr || undefined));
        out.querySelectorAll("[data-prn]").forEach(bt => bt.onclick = () => { m.classList.add("hidden"); try { openPrinter(bt.dataset.prn); } catch (e) { /* niente */ } });
        return;
      }
      const da = trovaToner(q, pending()), fatte = trovaToner(q, all.filter(b => b.stato === "montato"));
      let html = "";
      if (da.length === 1) html += `<div class="msg">✔ Trovato: questa scatola va in <b>${esc(placeOf(da[0]))}</b>.</div>`;
      else if (da.length > 1) html += `<div class="msg">Trovate <b>${da.length}</b> bolle da montare con questo codice. Guarda quale piano e quale stampante ti serve:</div>`;
      else html += `<div class="msg err">Nessun toner da montare con questo codice.${fatte.length ? " Ne ho trovato uno già montato (sotto)." : " Controlla il codice, oppure registra la bolla da «Nuova bolla»."}</div>`;
      html += da.map(b => card(b, false)).join("") + (fatte.length ? `<div class="meta" style="margin-top:8px">Già montati con questo codice:</div>` + fatte.slice(0, 3).map(b => card(b, true)).join("") : "");
      out.innerHTML = html;
      out.querySelectorAll("[data-open]").forEach(bt => bt.onclick = () => open(bt.dataset.open));
    };
    inp.addEventListener("input", run); inp.addEventListener("change", run);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(); } });
    if (q0) { inp.value = q0; run(); }
    setTimeout(() => { try { inp.focus(); } catch (e) { } }, 50);
  }

  /* ---------------- scambio col PC ---------------- */
  function exportItems(mode, last) {
    return all.filter(b => mode === "all" || (b.modificato || "") > (last || "")).filter(b => !(b.daPC && b.modificato === b.daPC)).map(b => ({
      uid: b.uid, codice: b.codice || "", numero: b.numero || "", toner_codice: b.toner_codice || "", colore: b.colore, edificio_uid: b.edificio_uid, piano: b.piano,
      stampante_uid: b.stampante_uid || "", modello: b.modello || "", seriale_bolla: b.seriale_bolla || "", data_arrivo: b.data_arrivo, arrivo_mod: b.arrivo_mod || "", stato: b.stato,
      data_montaggio: b.data_montaggio || "", stampante_montata_uid: b.stampante_montata_uid || "", seriale_letto: b.seriale_letto || "", toner_uid: b.toner_uid || "",
      note: b.note || "", foto: b.foto || "", modificato: b.modificato }));
  }
  async function merge(data, fromPc) {
    const out = { n: 0, a: 0, p: 0, s: 0 };
    for (const x of data.bolle || []) {
      if (!x.uid || !x.edificio_uid || !COLORI.some(c => c[0] === x.colore) || !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(x.data_arrivo || "")) { out.s++; continue; }
      const cur = await getKey("bolle", x.uid);
      if (cur && !((x.modificato || "") > (cur.modificato || ""))) { out.p++; continue; }
      const rec = { uid: String(x.uid), codice: String(x.codice || ""), numero: String(x.numero || ""), toner_codice: String(x.toner_codice || ""), colore: x.colore, edificio_uid: String(x.edificio_uid), piano: toInt(x.piano),
        stampante_uid: String(x.stampante_uid || ""), modello: String(x.modello || ""), seriale_bolla: String(x.seriale_bolla || ""), data_arrivo: x.data_arrivo, arrivo_mod: String(x.arrivo_mod || x.modificato || ""),
        stato: x.stato === "montato" ? "montato" : "da_montare", data_montaggio: String(x.data_montaggio || ""), stampante_montata_uid: String(x.stampante_montata_uid || ""), seriale_letto: String(x.seriale_letto || ""),
        toner_uid: String(x.toner_uid || ""), foto: typeof x.foto === "string" && x.foto.startsWith("data:") ? x.foto : (cur ? cur.foto || "" : ""), note: String(x.note || ""), modificato: x.modificato || nowIso() };
      if (fromPc) rec.daPC = rec.modificato;
      await put("bolle", rec);
      cur ? out.a++ : out.n++;
    }
    await load();
    return out;
  }
  const exportCount = (mode, last) => exportItems(mode, last).length;

  /* anche dalla scheda «Altro»: comodo quando le scatole sono sparse sul tavolo */
  if (window.OTH && OTH.addTool) OTH.addTool({ id: "trovatoner", icona: "🔎", titolo: "Trova toner dalla scatola", sotto: "inquadra la bolla: ti dico dove va", open: async (host, indietro) => { try { await load(); } catch (e) { /* uso quello che c'è */ } if (typeof indietro === "function") indietro(); openFind(); } });

  if (window.OTH && OTH.addTool) OTH.addTool({ id: "inquadra", icona: "📷", titolo: "Inquadra il QR di una stampante", sotto: "scheda della stampante, o toner arrivato per lei", open: (host, indietro) => { if (typeof indietro === "function") indietro(); inquadra(); } });

  return { load, renderList, renderStock, openNew, openFind, inquadra, vaiQr, tipoQr, countText, trova: trovaToner, stampanteDaCodice, perStampante, open, arrivalsByKey, badge, pendingAt, pending: () => pending(), exportItems, exportCount, merge, colorOfCode, snNorm, _all: () => all };
})();
