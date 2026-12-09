"use strict";
/* Quattro aiuti «intelligenti» (le regole stanno in ricerca.js, uguali a quelle del programma del PC):
   1) «Cerca tutto»: scrivi un cognome, un seriale, un IMEI, un INC, una stanza o un telefono e si apre la scheda giusta;
   2) «Smarrimento o furto»: dalla scheda della persona prepara la mail (cellulare con SIM o PC) oppure crea il verbale con la denuncia;
   3) «Dove sono?»: il GPS propone la sede più vicina nel nuovo intervento (la posizione non viene salvata);
   4) «Interventi simili»: mentre scrivi per cosa ti hanno chiamato mostra come l'hai già risolto altre volte. */
(function () {
  const RIC = window.RIC, R = window.REG;
  if (!RIC || !R) return;
  const sty = document.createElement("style");
  sty.textContent = `.ctR{cursor:pointer;margin:6px 0}.ctR h3{margin:0 0 2px;font-size:16px}.ctR .ctD{display:inline-block;font-size:12px;font-weight:700;color:#fff;background:var(--navy,#0b2a4a);border-radius:10px;padding:1px 8px;margin-left:6px}
.ctT{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--navy,#0b2a4a);margin:12px 0 2px}
.smC{border:2px solid #e2b93b;background:#fff8e1;border-radius:10px;padding:8px 10px;margin:8px 0}.smC h4{margin:0 0 4px;font-size:15px}.smC .smR{border-top:1px solid #ecd9a2;padding-top:6px;margin-top:6px}
.smC .smS{white-space:pre-wrap;font-size:14px;margin:2px 0 4px}.gpC{margin:4px 0 8px}.gpC .chips button{font-weight:700}`;
  document.head.appendChild(sty);
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $id = id => document.getElementById(id);
  const un = (v, n) => String(v || "").split(/\s+/).filter(Boolean).join(" ").slice(0, n);

  /* ================= 1) CERCA TUTTO ================= */
  async function datiRicerca() {
    const registri = [];
    for (const c of R.COLL_ORDINE) for (const r of await R.lista(c)) registri.push({ uid: r.uid, coll: r.coll, dati: r.dati });
    const interventi = (await getAll("interventi")).map(i => ({ uid: i.uid, data_ora: i.data_ora, utente: i.utente, sede: i.sede || "", ticket: i.ticket || "", richiesta: i.richiesta || "", soluzione: i.soluzione || "", note: i.note || "" }));
    const stanze = [];
    try {
      await ROOMS.load();
      const ed = await getAll("edifici");
      for (const r of ROOMS._state().S) {
        if (r.eliminata) continue;
        stanze.push({ uid: r.uid, codice: r.codice, edificio: (ed.find(x => x.uid === r.edificio_uid) || {}).nome || "", piano: floorLabel(r.piano), persone: ROOMS.peopleIn(r.uid).map(p => p.utente) });
      }
    } catch (e) { /* senza piani e stanze: cerco nel resto */ }
    return { utenti: users, interventi, registri, stanze };
  }
  const ICONE = { persona: "👤", intervento: "🛠", registro: "", stanza: "🚪" };
  async function apriRisultato(x) {
    if (x.tipo === "persona") return editUser(x.id);
    if (x.tipo === "intervento") return openDetail(x.id);
    if (x.tipo === "stanza") { try { return ROOMS.openRoom(x.id); } catch (e) { return; } }
    if (x.tipo === "registro") {
      const rec = await getKey("registri", x.id); if (!rec) return;
      if (document.getElementById("p-oth").classList.contains("hidden")) {      /* se non siamo già in «Altro» ci andiamo e aspettiamo che finisca di disegnarsi */
        go("oth");
        for (let k = 0; k < 40 && !document.getElementById("othGrid"); k++) await new Promise(r => setTimeout(r, 50));
      }
      return OTH.modulo(x.coll, rec);
    }
  }
  async function apri(host, indietro) {
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="ctBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">🔎 Cerca tutto</h2></div>
      <div class="hint">Scrivi quello che hai: un cognome, il seriale di un PC, un IMEI, un numero di telefono, un INC, una stanza. Tocca il risultato per aprire la scheda giusta.</div>
      <input id="ctQ" type="search" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="none" placeholder="Cognome, seriale, IMEI, INC, stanza, telefono…">
      <div id="ctRes"></div>`;
    host.querySelector("#ctBack").onclick = indietro;
    const q = host.querySelector("#ctQ"), res = host.querySelector("#ctRes");
    let ultimo = [], dati = null, tick = 0;
    const mostra = async () => {
      const mio = ++tick, testo = q.value;
      if (!testo.trim()) { res.innerHTML = ""; ultimo = []; return; }
      if (!dati) { try { dati = await datiRicerca(); } catch (e) { res.innerHTML = `<div class="msg err">Non riesco a leggere i dati: ${E(e.message)}</div>`; return; } }
      if (mio !== tick) return;
      ultimo = RIC.cercaTutto(testo, dati, 40);
      if (!ultimo.length) { res.innerHTML = `<div class="hint">Non ho trovato niente. Prova con meno lettere, o solo le ultime cifre del seriale o del telefono.</div>`; return; }
      const gruppi = [["persona", "Persone"], ["intervento", "Interventi"], ["registro", "Liste e appunti"], ["stanza", "Stanze"]];
      let h = "";
      for (const [t, tit] of gruppi) {
        const righe = ultimo.map((x, i) => [x, i]).filter(([x]) => x.tipo === t);
        if (!righe.length) continue;
        h += `<div class="ctT">${tit}</div>` + righe.map(([x, i]) => `<div class="card ctR" data-i="${i}" role="button" tabindex="0"><h3>${ICONE[t] ? ICONE[t] + " " : ""}${E(x.titolo)}<span class="ctD">${E(x.dove)}</span></h3>${x.sotto ? `<div class="meta">${E(x.sotto)}</div>` : ""}</div>`).join("");
      }
      res.innerHTML = h;
    };
    let t0 = null;
    q.addEventListener("input", () => { clearTimeout(t0); t0 = setTimeout(mostra, 150); });
    q.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); clearTimeout(t0); mostra().then(() => { if (ultimo.length) apriRisultato(ultimo[0]); }); } });
    res.addEventListener("click", ev => { const c = ev.target.closest(".ctR"); if (c && ultimo[+c.dataset.i]) apriRisultato(ultimo[+c.dataset.i]); });
    res.addEventListener("keydown", ev => { if (ev.key === "Enter") { const c = ev.target.closest(".ctR"); if (c && ultimo[+c.dataset.i]) apriRisultato(ultimo[+c.dataset.i]); } });
    setTimeout(() => { try { q.focus(); } catch (e) { /* niente */ } }, 50);
  }

  /* ================= 2) TELEFONO PERSO O RUBATO ================= */
  const KEY_BLOCCO = "numeriBlocco", KEY_DEST = "persoDestinatario";
  async function metaOr(k, v0) { try { const v = await getMeta(k); return v === null || v === undefined ? v0 : v; } catch (e) { return v0; } }
  const pulisciBlocco = v => { const out = {}; if (v && typeof v === "object" && !Array.isArray(v)) for (const k of Object.keys(v)) { const n = un(k, 30), t = un(v[k], 30); if (n && t) out[n] = t; } return out; };
  async function lineeDi(u) {
    const tel = RIC.cifre(u.telefono);
    return (await R.lista("linea")).map(r => r.dati).filter(d => (d.persona && keyOf(d.persona) === u.key) || (tel.length >= 6 && RIC.cifre(d.numero) === tel));
  }
  async function telefonoPerso(u) {
    const m = $id("modal"), linee = await lineeDi(u), blocco = pulisciBlocco(await metaOr(KEY_BLOCCO, {}));
    const dest0 = String(await metaOr(KEY_DEST, "") || ""), firma = (await (async () => { try { return (await getMeta("msgFirma")) || ((await getMeta("verbSet")) || {}).tecnico || (await getMeta("presenzeFirma")) || ""; } catch (e) { return ""; } })());
    const operatori = [...new Set(linee.map(l => un(l.operatore, 30)).filter(Boolean))];
    m.innerHTML = `<div class="card full"><h3>📵 Smarrimento o furto</h3><div class="meta">${E(u.nome)}${u.sede ? " · " + E(u.sede) : ""}</div>
      <div class="row"><div><label for="tpT">Che cosa è successo</label><select id="tpT"><option value="smarrimento">Smarrimento</option><option value="furto">Furto</option></select></div><div><label for="tpD">Quando</label><input id="tpD" type="date" value="${E(localInput().slice(0, 10))}"></div></div>
      <label for="tpP">Dispositivo</label><select id="tpP"><option value="cellulare">Cellulare con SIM</option><option value="pc">Computer (PC)</option></select>
      <div id="tpTrov" class="hint"></div>
      <div id="tpBloc">${operatori.length ? `<label>Numero per bloccare la SIM (lo scrivi tu, una volta per operatore)</label>${operatori.map((o, n) => `<div class="row" style="align-items:center"><div style="flex:0 0 38%"><div class="meta"><b>${E(o)}</b></div></div><div><input class="tpB" data-o="${E(o)}" id="tpB${n}" type="tel" inputmode="tel" autocomplete="off" placeholder="numero verde" value="${E(RIC.numeroBlocco(o, blocco))}"></div></div>`).join("")}` : ""}</div>
      <label for="tpA">A chi scrivere (email, facoltativo)</label><input id="tpA" type="email" inputmode="email" autocapitalize="none" autocomplete="off" value="${E(dest0)}" placeholder="indirizzo di chi gestisce le SIM">
      <label for="tpS">Oggetto</label><input id="tpS" type="text" autocomplete="off">
      <label for="tpX">Testo (puoi correggerlo prima di mandarlo)</label><textarea id="tpX" rows="14"></textarea>
      <div id="tpM" class="hint"></div>
      <div class="row"><div><button class="btn navy" type="button" id="tpMail">✉ Mail</button></div><div><button class="btn green" type="button" id="tpVer">📝 Crea verbale</button></div></div>
      <div class="row"><div><button class="btn" type="button" id="tpCp">Copia il testo</button></div><div><button class="btn" type="button" id="tpCpI">Copia l'IMEI</button></div></div>
      <div class="row"><div><button class="btn" type="button" id="tpTel">📞 Chiama il blocco</button></div></div>
      <div id="tpE"></div><button class="btn" type="button" id="tpNo">Chiudi</button></div>`;
    m.classList.remove("hidden");
    let sporco = false, ultimo = null;
    const bloccoOra = () => { const b = Object.assign({}, blocco); m.querySelectorAll(".tpB").forEach(i => { const t = un(i.value, 30); if (t) b[i.dataset.o] = t; else delete b[i.dataset.o]; }); return b; };
    const disp = () => $id("tpP").value === "pc" ? "pc" : "cellulare";
    const compila = () => {
      const pc = disp() === "pc";
      $id("tpBloc").style.display = pc ? "none" : ""; $id("tpCpI").textContent = pc ? "Copia il seriale" : "Copia l'IMEI";
      ultimo = RIC.testoPerso(u, linee, $id("tpT").value, $id("tpD").value, bloccoOra(), firma, disp());
      $id("tpS").value = ultimo.oggetto;
      if (!sporco) $id("tpX").value = ultimo.testo;
      const trov = [];
      trov.push(pc ? "Computer di questa persona." : linee.length ? `Linee trovate: ${linee.length}.` : "Nessuna linea collegata a questa persona (Altro › Linee e SIM).");
      $id("tpTrov").textContent = trov.join(" ") + (ultimo.mancanti.length ? " Mancano: " + ultimo.mancanti.join(", ") + " (completali nel testo o nella scheda)." : " Tutti i dati ci sono.");
      $id("tpTel").style.display = !pc && ultimo.blocchi.length ? "" : "none";
    };
    $id("tpX").addEventListener("input", () => { sporco = true; });
    for (const id of ["tpT", "tpD", "tpP"]) { $id(id).addEventListener("input", compila); $id(id).addEventListener("change", compila); }
    m.querySelectorAll(".tpB").forEach(i => { i.addEventListener("input", compila); i.addEventListener("change", () => { setMeta(KEY_BLOCCO, bloccoOra()).catch(() => {}); }); });
    $id("tpA").addEventListener("change", () => { setMeta(KEY_DEST, un($id("tpA").value, 120)).catch(() => {}); });
    compila();
    const apri_ = url => { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); };
    const copia = async (t, ok) => { try { await navigator.clipboard.writeText(t); show($id("tpE"), ok); } catch (e) { show($id("tpE"), "Non riesco a copiare da solo: tieni premuto sul testo per copiarlo a mano.", true); } };
    $id("tpMail").onclick = () => apri_("mailto:" + (cleanMail($id("tpA").value) || "") + "?subject=" + encodeURIComponent($id("tpS").value) + "&body=" + encodeURIComponent($id("tpX").value));
    $id("tpCp").onclick = () => copia($id("tpX").value, "Testo copiato.");
    $id("tpCpI").onclick = () => { if (disp() === "pc") { const sp = RIC.datiVerbalePerso(u, linee, "smarrimento", $id("tpD").value, "pc").seriale || ""; if (!sp) return show($id("tpE"), "Non ho il seriale del PC di questa persona: aggiungilo nella scheda.", true); return copia(sp, "Seriale copiato."); } const i = (RIC.apparatiTelefono(u).length && (u.imei || "")) || u.imei || (linee.find(l => l.imei) || {}).imei || ""; if (!i) return show($id("tpE"), "Non ho l'IMEI di questa persona: aggiungilo nella scheda o in Linee e SIM.", true); copia(i, "IMEI copiato."); };
    $id("tpTel").onclick = () => { const b = (ultimo && ultimo.blocchi[0]) || null; if (!b) return; const n = String(b[1]).trim(); apri_("tel:" + (n.startsWith("+") ? "+" : "") + RIC.cifre(n)); };
    $id("tpVer").onclick = () => {
      if (!window.VER || !VER.apriNuovo) return show($id("tpE"), "I verbali non sono disponibili in questa copia.", true);
      const ini = RIC.datiVerbalePerso(u, linee, $id("tpT").value, $id("tpD").value, disp());
      setMeta(KEY_DEST, un($id("tpA").value, 120)).catch(() => {});
      m.classList.add("hidden");
      VER.apriNuovo("smarrimento_furto", ini, u);
    };
    $id("tpNo").onclick = () => m.classList.add("hidden");
  }

  /* ================= 3) DOVE SONO? (sede dal GPS) ================= */
  let posizione = null;
  const leggiPosizione = () => new Promise((ok, no) => {
    if (!navigator.geolocation) return no({ code: 0 });
    navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), e => no(e || { code: 0 }), { enableHighAccuracy: false, timeout: 12000, maximumAge: 0 });
  });
  const km = k10 => (k10 / 10).toFixed(1).replace(".", ",") + " km";
  async function coordExtra() { const v = await metaOr("sediCoord", {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
  async function gpsClick() {
    const box = $id("gpsRes");
    box.innerHTML = `<div class="hint">Cerco la posizione…</div>`;
    try { posizione = await leggiPosizione(); }
    catch (e) {
      posizione = null;
      const motivo = e && e.code === 1 ? "Il telefono non mi ha dato il permesso. Su iPhone: Impostazioni › Privacy e sicurezza › Localizzazione › Safari (o Siti web) › «Mentre usi l'app»." : "Non riesco a leggere la posizione (serve il segnale GPS, meglio all'aperto o vicino a una finestra).";
      box.innerHTML = `<div class="msg err">${E(motivo)} Intanto scrivi la sede a mano.</div>`; return;
    }
    const extra = await coordExtra(), vic = RIC.sediVicine(posizione.lat, posizione.lon, extra, 25, 3);
    const nome = un($id("fSede").value, 60);
    let h = vic.length ? `<div class="hint">Sede più vicina a te: tocca per scriverla.</div><div class="chips">${vic.map(v => `<button type="button" data-sede="${E(v.sede)}">📍 ${E(v.sede)} · ${km(v.km10)}</button>`).join("")}</div>` : `<div class="hint">Nessuna sede conosciuta nel raggio di 25 km.</div>`;
    h += `<div class="hint">${nome ? `Sei in «${E(nome)}» ma qui non la trovo? ` : "Scrivi prima il nome della sede, poi "}puoi insegnarmi dove si trova.</div><button class="btn sm" type="button" id="gpsSegna" style="margin:0">📍 Segna qui la sede${nome ? " «" + E(nome) + "»" : ""}</button><div id="gpsMsg"></div>`;
    box.innerHTML = h;
    box.querySelectorAll("[data-sede]").forEach(b => b.onclick = () => { const f = $id("fSede"); f.value = b.dataset.sede; f.dispatchEvent(new Event("input", { bubbles: true })); f.dispatchEvent(new Event("change", { bubbles: true })); box.innerHTML = `<div class="msg">Sede scritta: ${E(b.dataset.sede)}.</div>`; });
    $id("gpsSegna").onclick = async () => {
      const n = un($id("fSede").value, 60);
      if (!n) return show($id("gpsMsg"), "Scrivi prima il nome della sede nel campo «Sede».", true);
      const ex = await coordExtra(); ex[n] = [Math.floor(posizione.lat * 1e5 + 0.5) / 1e5, Math.floor(posizione.lon * 1e5 + 0.5) / 1e5];
      try { await setMeta("sediCoord", ex); show($id("gpsMsg"), `Fatto: «${n}» ora si trova qui. La prossima volta la propongo da sola.`); } catch (e) { show($id("gpsMsg"), "Non sono riuscito a salvare.", true); }
    };
  }

  /* ================= 4) INTERVENTI SIMILI ================= */
  let cacheInt = null, cacheQuando = 0;
  async function elencoInterventi() {
    if (cacheInt && Date.now() - cacheQuando < 10000) return cacheInt;
    cacheInt = (await getAll("interventi")).map(i => ({ uid: i.uid, data_ora: i.data_ora, utente: i.utente, ticket: i.ticket || "", richiesta: i.richiesta || "", soluzione: i.soluzione || "", note: i.note || "" }));
    cacheQuando = Date.now(); return cacheInt;
  }
  async function aggiornaSimili() {
    const box = $id("simBox"), t = $id("fReq");
    if (!box || !t) return;
    const testo = t.value;
    if (RIC.radici(testo).length < 2) { box.innerHTML = ""; return; }
    let trovati = [];
    try { trovati = RIC.interventiSimili(testo, await elencoInterventi(), (typeof editUid !== "undefined" && editUid) || "", 3); } catch (e) { trovati = []; }
    if (t.value !== testo) return;          /* nel frattempo hai scritto altro: ci pensa il giro dopo */
    if (!trovati.length) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="smC" id="smC"><h4>💡 Già risolto altre volte</h4>${trovati.map((x, n) => `<div class="smR" data-n="${n}"><div class="meta">${E(fmtDt(x.data_ora))} · ${E(x.utente)}${x.ticket ? " · " + E(x.ticket) : ""} · ${x.pct}% simile</div><div class="meta">Richiesta: ${E(x.richiesta.length > 90 ? x.richiesta.slice(0, 90) + "…" : x.richiesta)}</div><div class="smS">${E(x.soluzione.length > 260 ? x.soluzione.slice(0, 260) + "…" : x.soluzione)}</div><div class="row"><div><button class="btn green sm" type="button" data-usa="${n}" style="margin:0">Usa questa soluzione</button></div><div><button class="btn sm" type="button" data-vedi="${n}" style="margin:0">Apri</button></div></div></div>`).join("")}</div>`;
    box.querySelectorAll("[data-usa]").forEach(b => b.onclick = () => {
      const x = trovati[+b.dataset.usa], s = $id("fSol");
      s.value = RAP.unisciTesti(s.value, x.soluzione); s.dispatchEvent(new Event("input", { bubbles: true }));
      box.innerHTML = `<div class="msg">Soluzione copiata in «Come ho risolto»: correggila se serve.</div>`;
    });
    box.querySelectorAll("[data-vedi]").forEach(b => b.onclick = () => openDetail(trovati[+b.dataset.vedi].uid));
  }
  let tSim = null;
  function inizializza() {
    const f = $id("fReq"); if (f) f.addEventListener("input", () => { clearTimeout(tSim); tSim = setTimeout(aggiornaSimili, 450); });
    const g = $id("gpsBtn"); if (g) g.addEventListener("click", gpsClick);
    const s = $id("fSede"); if (s) s.addEventListener("input", () => { const r = $id("gpsRes"); if (r && r.querySelector("#gpsSegna")) { const n = un(s.value, 60), b = r.querySelector("#gpsSegna"); b.textContent = "📍 Segna qui la sede" + (n ? " «" + n + "»" : ""); } });
  }
  const pulisciForm = () => { const a = $id("simBox"), b = $id("gpsRes"); if (a) a.innerHTML = ""; if (b) b.innerHTML = ""; cacheInt = null; };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", inizializza); else inizializza();

  window.CERCA = { apri, datiRicerca, telefonoPerso, gpsClick, aggiornaSimili, pulisciForm, invalida: () => { cacheInt = null; } };
  if (window.OTH) OTH.addTool({ id: "cerca", icona: "🔎", titolo: "Cerca tutto", sotto: "persona, seriale, IMEI, INC, stanza, telefono", open: apri });
})();
