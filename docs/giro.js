"use strict";
/* Giro delle stampanti (scheda «Altro»): giri un piano, per ogni stampante tocchi com'è (tutto a posto / toner / carta / errore).
   Se dà un errore scrivi quale e puoi allegare una foto. Se non lo risolvi apri tu il ticket su ServiceNow e qui registri solo
   «Ticket aperto» col numero INC: data e ora si mettono da sole e la stampante prende il bollino rosso (come un intervento del tecnico).
   Il numero di serie si può leggere dall'etichetta con la fotocamera: la stampante si apre da sola. */
(function () {
  const STATI = [["OK", "✔ Tutto a posto", "ok"], ["Toner basso", "🖨 Toner", "toner"], ["Carta", "📄 Carta", "carta"], ["Errore", "⚠ Errore", "errore"], ["Altro", "✎ Altro", "altro"]];
  const COL = { "OK": ["#e3f4e7", "#1e6b34"], "Toner basso": ["#fff0c9", "#7a5200"], "Carta": ["#fff0c9", "#7a5200"], "Errore": ["#fde8ea", "#a91b29"], "Altro": ["#e8eef6", "#2b4766"] };
  const reINC = /^INC\d{6,10}$/;
  let sel = { ed: "", piano: "all" }, evid = "";

  const tag = (s, extra) => `<span class="tag" style="background:${(COL[s] || COL.Altro)[0]};color:${(COL[s] || COL.Altro)[1]}">${esc(s)}${extra || ""}</span>`;
  const giorno = q => String(q || "").slice(0, 10);
  const oraBreve = q => String(q || "").slice(11, 16);
  const norm = x => String(x || "").replace(/\s+/g, "").toUpperCase();
  const chiaveInc = t => { const s = norm(t); return /^\d{6,10}$/.test(s) ? "INC" + s : s; };
  async function giri() { return (await OTH.lista_("giro")).sort((a, b) => (b.dati.quando || "").localeCompare(a.dati.quando || "") || (b.modificato || "").localeCompare(a.modificato || "")); }

  /* l'ultimo controllo di ogni stampante: { uid -> record } */
  function ultimi(righe) { const m = {}; for (const r of righe) { const u = r.dati.stampante; if (u && !m[u]) m[u] = r; } return m; }
  const stampantiDel = () => stampanti.filter(s => s.edificio_uid === sel.ed && (sel.piano === "all" || String(s.piano) === String(sel.piano)))
    .sort((a, b) => b.piano - a.piano || (prnRoom(a) || "").localeCompare(prnRoom(b) || "", "it", { numeric: true }) || printerName(a).localeCompare(printerName(b), "it", { numeric: true }));

  async function apri(host, indietro) {
    if (!edifici.length) { host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="grBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">🖨 Giro delle stampanti</h2></div><div class="card"><div class="hint">Non ci sono ancora stampanti sul telefono: ricevile dal PC (Scambio › Ricevi dal PC).</div></div>`; host.querySelector("#grBack").onclick = indietro; return; }
    if (!edifici.some(e => e.uid === sel.ed)) sel = { ed: (edifici.find(e => stampanti.some(s => s.edificio_uid === e.uid)) || edifici[0]).uid, piano: "all" };   /* all'inizio: il primo edificio che ha stampanti */
    const e = edifici.find(x => x.uid === sel.ed), pianiEd = [...new Set(stampanti.filter(s => s.edificio_uid === sel.ed).map(s => s.piano))].sort((a, b) => b - a);
    if (sel.piano !== "all" && !pianiEd.includes(+sel.piano)) sel.piano = "all";
    const righe = await giri(), ult = ultimi(righe), oggi = OTH.oggi(), lista = stampantiDel();
    const fatte = lista.filter(s => ult[s.uid] && giorno(ult[s.uid].dati.quando) === oggi).length;
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="grBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">🖨 Giro delle stampanti</h2></div>
      <div class="row"><div><label for="grEd">Edificio</label><select id="grEd">${edifici.map(x => `<option value="${esc(x.uid)}">${esc(x.nome)}${x.sede ? " (" + esc(x.sede) + ")" : ""}</option>`).join("")}</select></div>
      <div><label for="grPi">Piano</label><select id="grPi"><option value="all">Tutti i piani</option>${pianiEd.map(p => `<option value="${p}">${floorLabel(p)}</option>`).join("")}</select></div></div>
      <label for="grSn">Numero di serie (leggilo con la fotocamera)</label><input id="grSn" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters" data-scan="serial" placeholder="Scansiona l'etichetta o scrivi">
      <div id="grMsg"></div>
      <div class="meta" style="margin:8px 0">${esc(e.nome)} · ${sel.piano === "all" ? "tutti i piani" : floorLabel(+sel.piano)} · controllate oggi: <b>${fatte} su ${lista.length}</b></div>
      <div id="grList">${lista.map(s => carta(s, ult[s.uid], oggi)).join("") || `<div class="hint">Nessuna stampante qui.</div>`}</div>`;
    $("grEd").value = sel.ed; $("grPi").value = String(sel.piano);
    host.querySelector("#grBack").onclick = indietro;
    $("grEd").onchange = () => { sel = { ed: $("grEd").value, piano: "all" }; evid = ""; apri(host, indietro); };
    $("grPi").onchange = () => { sel.piano = $("grPi").value; evid = ""; apri(host, indietro); };
    const trova = () => {
      const v = norm($("grSn").value); if (v.length < 4) return;
      const s = stampanti.find(x => norm(x.seriale) === v) || stampanti.find(x => norm(x.seriale) && (norm(x.seriale).includes(v) || v.includes(norm(x.seriale))));
      if (!s) return show($("grMsg"), "Nessuna stampante con questo numero di serie (" + $("grSn").value.trim() + ").", true);
      sel = { ed: s.edificio_uid, piano: String(s.piano) }; evid = s.uid; apri(host, indietro);
    };
    $("grSn").addEventListener("change", trova);
    $("grSn").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); trova(); } });
    host.querySelectorAll("[data-gs]").forEach(b => b.onclick = () => azione(b.dataset.u, b.dataset.gs, host, indietro));
    host.querySelectorAll("[data-gk]").forEach(b => b.onclick = () => chiediTicket(b.dataset.gk, host, indietro));
    host.querySelectorAll("[data-gh]").forEach(b => b.onclick = () => storia(b.dataset.gh, host, indietro));
    const ev = evid && host.querySelector(`[data-card="${evid}"]`); if (ev) { ev.scrollIntoView({ block: "center" }); }
  }

  function carta(s, u, oggi) {
    const d = u ? u.dati : null, fattoOggi = d && giorno(d.quando) === oggi;
    const rosso = manutAll.filter(x => x.stampante_uid === s.uid && x.stato === "Richiesto").length;
    const stanza = prnRoom(s);
    return `<div class="card" data-card="${esc(s.uid)}" style="${evid === s.uid ? "outline:3px solid #35a86b;" : ""}${fattoOggi ? "" : ""}">
      <h3 data-gh="${esc(s.uid)}" style="cursor:pointer">${esc(printerName(s))}${s.fuori_servizio ? ` <span class="tag st-Aperto">fuori servizio</span>` : ""}</h3>
      <div class="meta">${floorLabel(s.piano)}${stanza ? " · stanza " + esc(stanza) : ""}${s.modello && s.modello !== printerName(s) ? " · " + esc(s.modello) : ""}${s.seriale ? " · S/N " + esc(s.seriale) : ""}</div>
      <div style="margin:5px 0">${d ? `${tag(d.stato)} <span class="meta">${giorno(d.quando) === oggi ? "oggi " + oraBreve(d.quando) : fmtDt(d.quando)}</span>` : `<span class="meta">Mai controllata</span>`}${d && d.errore ? `<div class="meta">${esc(d.errore)}</div>` : ""}${d && (d.foto || []).length ? ` <span class="tag">📷 ${d.foto.length}</span>` : ""}
        ${d && d.ticket ? `<div><span class="tag st-Richiesto">🎫 Ticket aperto ${esc(d.ticket)}</span> <span class="meta">${fmtDt(d.ticket_ora)}</span></div>` : ""}${rosso && !(d && d.ticket) ? `<div><span class="tag st-Richiesto">🔴 ${rosso} richiesta/e ancora aperta/e</span></div>` : ""}</div>
      <div class="chips" style="display:flex;flex-wrap:wrap;gap:6px">${STATI.map(x => `<button type="button" class="btn sm" data-u="${esc(s.uid)}" data-gs="${x[0]}" style="margin:0;flex:1 1 30%">${x[1]}</button>`).join("")}</div>
      ${d && d.stato !== "OK" && !d.ticket ? `<button type="button" class="btn sm navy" data-gk="${esc(u.uid)}" style="margin-top:6px">🎫 Ho aperto il ticket (scrivo l'INC)</button>` : ""}</div>`;
  }

  async function azione(suid, stato, host, indietro) {
    const s = stampanti.find(x => x.uid === suid); if (!s) return;
    evid = suid;
    if (stato === "Errore" || stato === "Altro") return modulo(s, stato, host, indietro);
    await OTH.salva_("giro", { stampante: suid, quando: OTH.adesso(), stato }, null);
    if (window.renderSync) renderSync();
    await apri(host, indietro);
    show($("grMsg"), `${printerName(s)}: ${stato === "OK" ? "tutto a posto" : stato.toLowerCase()} · registrato.`);
  }

  /* errore o altro: cosa dà + foto */
  function modulo(s, stato, host, indietro) {
    const m = $("modal"); let foto = [];
    const disegna = () => {
      $("gmTh").innerHTML = foto.map((f, i) => `<div><img src="${f.data}" alt=""><button type="button" data-ga="${i}" aria-label="Disegna sopra la foto">✎</button><button type="button" data-gd="${i}" aria-label="Togli la foto">✕</button></div>`).join("");
      $("gmTh").querySelectorAll("[data-gd]").forEach(b => b.onclick = () => { foto.splice(+b.dataset.gd, 1); disegna(); });
      $("gmTh").querySelectorAll("[data-ga]").forEach(b => b.onclick = async () => { const i = +b.dataset.ga, n = window.FOTO ? await FOTO.annota(foto[i].data) : null; if (n) { foto[i].data = await OTH.fotoRidotta(await (await fetch(n)).blob()) || n; disegna(); } });
    };
    m.innerHTML = `<div class="card"><h3>${esc(printerName(s))}</h3><div class="meta">${floorLabel(s.piano)}${prnRoom(s) ? " · stanza " + esc(prnRoom(s)) : ""}</div>
      <label for="gmTx">${stato === "Errore" ? "Che errore dà?" : "Cosa c'è che non va?"} *</label><textarea id="gmTx" placeholder="${stato === "Errore" ? "Esempio: C2557 cartuccia fusore, oppure «inceppamento carta»" : "Scrivi in breve"}"></textarea>
      <div id="gmLib" class="hint" style="color:var(--greent)"></div>
      <label>Foto (facoltativa, al massimo 3)</label><input id="gmFile" type="file" accept="image/*" capture="environment" class="hidden"><button class="btn" type="button" id="gmFoto">📷 Scatta una foto</button><div class="thumbs" id="gmTh"></div>
      <label class="chk"><input type="checkbox" id="gmLibAdd"> Dopo il salvataggio apri il libretto errori, per scrivere come l'ho risolto</label>
      <button class="btn green" type="button" id="gmSave">Salva</button><button class="btn" type="button" id="gmNo">Annulla</button><div id="gmMsg"></div>
      <div class="hint">Se non riesci a risolverlo, apri il ticket su ServiceNow e poi torna qui: sulla scheda della stampante tocca «Ho aperto il ticket» e scrivi il numero INC.</div></div>`;
    m.classList.remove("hidden"); m.scrollTop = 0;
    $("gmFoto").onclick = () => $("gmFile").click();
    $("gmFile").onchange = async e => { for (const f of [...e.target.files]) { if (foto.length >= 3) break; const d = await OTH.fotoRidotta(f); if (d) foto.push({ nome: `foto_${Date.now()}_${foto.length + 1}.jpg`, data: d }); } e.target.value = ""; disegna(); };
    $("gmNo").onclick = () => m.classList.add("hidden");
    /* mentre scrivi: se il codice è già nel libretto errori, ti mostro come l'hai risolto */
    $("gmTx").oninput = async () => {
      const el = $("gmLib"); if (!el || !window.REG) return;
      const libro = await OTH.lista_("errore");
      for (const k of REG.codiciNelTesto($("gmTx").value)) {
        const v = REG.erroriTrovati(libro, k).find(x => REG.chiaveErrore(x.dati.codice) === k);
        if (v) { const d = v.dati; el.textContent = `📖 Già nel libretto: ${d.codice}${d.data ? " (" + REG.dataIt(d.data) + ")" : ""} - ${d.soluzione ? String(d.soluzione).split("\n").join(" ").slice(0, 200) : "senza soluzione scritta"}`; return; }
      }
      el.textContent = "";
    };
    $("gmSave").onclick = async () => {
      const t = $("gmTx").value.trim(); if (!t) return show($("gmMsg"), "Scrivi cosa dà o cosa c'è che non va.", true);
      await OTH.salva_("giro", { stampante: s.uid, quando: OTH.adesso(), stato, errore: t, foto }, null);
      if (window.renderSync) renderSync();
      m.classList.add("hidden");
      if ($("gmLibAdd") && $("gmLibAdd").checked && window.REG) {
        const cod = REG.codiciNelTesto(t)[0] || "";
        return OTH.modulo("errore", null, { codice: cod, significato: t, stampante: printerName(s) + (s.seriale ? " S/N " + s.seriale : ""), data: OTH.oggi(), foto: foto.slice(0, 4) });
      }
      await apri(host, indietro);
      show($("grMsg"), `${printerName(s)}: registrato. Se non lo risolvi apri il ticket e poi tocca «Ho aperto il ticket».`);
    };
  }

  /* «Ticket aperto»: solo il numero INC; data e ora si mettono da sole; la stampante prende il bollino rosso */
  function chiediTicket(guid, host, indietro) {
    OTH.lista_("giro").then(righe => {
      const r = righe.find(x => x.uid === guid); if (!r) return;
      const s = stampanti.find(x => x.uid === r.dati.stampante); if (!s) return;
      const m = $("modal");
      m.innerHTML = `<div class="card"><h3>🎫 Ticket aperto</h3><div class="meta">${esc(printerName(s))} · ${esc(r.dati.stato)}${r.dati.errore ? " · " + esc(r.dati.errore) : ""}</div>
        <label for="gkInc">Numero del ticket *</label><input id="gkInc" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="INC0012345">
        <div class="hint">Data e ora le metto io (adesso). La stampante prende il bollino rosso finché l'intervento non è «Eseguito».</div>
        <button class="btn green" type="button" id="gkSave">Registra «Ticket aperto»</button><button class="btn" type="button" id="gkNo">Annulla</button><div id="gkMsg"></div></div>`;
      m.classList.remove("hidden");
      $("gkNo").onclick = () => m.classList.add("hidden");
      $("gkSave").onclick = async () => {
        const inc = chiaveInc($("gkInc").value);
        if (!reINC.test(inc)) return show($("gkMsg"), "Scrivi il numero com'è in ServiceNow: INC e le cifre (per esempio INC0012345).", true);
        const ora = OTH.adesso();
        await OTH.salva_("giro", { ...r.dati, ticket: inc, ticket_ora: ora }, r.uid);
        const gia = manutAll.find(x => x.stampante_uid === s.uid && chiaveInc(x.ticket) === inc);
        if (!gia) await put("manut", { uid: uuid(), stampante_uid: s.uid, data_ora: ora, data_tecnico: "", ticket: inc, tecnico: "", problema: (r.dati.errore || ("Segnalato nel giro: " + r.dati.stato)).slice(0, 500), intervento: "", stato: "Richiesto", modificato: nowIso() });
        if (typeof loadPrn === "function") await loadPrn();
        if (window.renderSync) renderSync();
        m.classList.add("hidden"); await apri(host, indietro);
        show($("grMsg"), `${printerName(s)}: ticket ${inc} registrato (${fmtDt(ora)}). Ha il bollino rosso.`);
      };
    });
  }

  /* storia di una stampante */
  async function storia(suid, host, indietro) {
    const s = stampanti.find(x => x.uid === suid); if (!s) return;
    const righe = (await giri()).filter(r => r.dati.stampante === suid), m = $("modal");
    m.innerHTML = `<div class="card full"><h3>${esc(printerName(s))}</h3><div class="meta">Giro · ${righe.length} controlli</div>
      ${righe.slice(0, 40).map(r => `<div class="card" style="margin:6px 0"><div>${tag(r.dati.stato)} <span class="meta">${fmtDt(r.dati.quando)}</span></div>${r.dati.errore ? `<div>${esc(r.dati.errore)}</div>` : ""}${r.dati.ticket ? `<div class="meta">🎫 ${esc(r.dati.ticket)} · ${fmtDt(r.dati.ticket_ora)}</div>` : ""}${(r.dati.foto || []).map(f => `<img src="${f.data}" alt="" style="max-width:100%;border-radius:8px;margin-top:4px">`).join("")}<button class="btn red sm" type="button" data-gx="${esc(r.uid)}">Elimina</button></div>`).join("") || `<div class="hint">Nessun controllo ancora.</div>`}
      <button class="btn" type="button" id="ghClose">Chiudi</button></div>`;
    m.classList.remove("hidden"); m.scrollTop = 0;
    $("ghClose").onclick = () => m.classList.add("hidden");
    m.querySelectorAll("[data-gx]").forEach(b => b.onclick = async () => { if (!confirm("Eliminare questo controllo dal telefono? (Al prossimo scambio sparisce anche dal PC.)")) return; await R_elimina(b.dataset.gx); m.classList.add("hidden"); apri(host, indietro); });
  }
  const R_elimina = uid => window.REG.elimina(uid, nowIso());

  window.GIRO = { apri, ultimi, STATI };
  if (window.OTH) OTH.addTool({ id: "giro", icona: "🖨", titolo: "Giro delle stampanti", sotto: "ok · toner · carta · errore · ticket", open: apri });
})();
