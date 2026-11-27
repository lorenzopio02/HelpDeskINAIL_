"use strict";
/* «Trova sulla pianta» (scheda «Altro»): scrivi il cognome di una persona e vedi subito piano, stanza e postazione.
   Se per quel piano c'è la foto della pianta con la stanza segnata, la stanza si accende (cerchio rosso che pulsa).
   Usa le stanze e le postazioni già presenti nel telefono (Stampanti › Piani e stanze): non ha dati suoi. */
(function () {
  const sty = document.createElement("style");
  sty.textContent = `.tvw{position:relative;line-height:0;border:1px solid var(--line,#d5dde6);border-radius:10px;overflow:hidden;margin:8px 0}
.tvw img{display:block;width:100%;height:auto;margin:0}
.tvp{position:absolute;transform:translate(-50%,-50%);line-height:1.2;font-size:13px;font-weight:800;color:#fff;background:#c8102e;border:3px solid #fff;border-radius:14px;padding:5px 10px;white-space:nowrap;box-shadow:0 0 0 4px rgba(200,16,46,.45);animation:tvpulse 1.2s ease-in-out infinite}
@keyframes tvpulse{0%,100%{box-shadow:0 0 0 3px rgba(200,16,46,.55)}50%{box-shadow:0 0 0 14px rgba(200,16,46,0)}}
@media (prefers-reduced-motion:reduce){.tvp{animation:none}}
.tvbig{font-size:20px;font-weight:800;color:var(--navy,#0b2a4a);margin:2px 0 4px}
.tvdove{font-size:16px;font-weight:700;margin:4px 0}`;
  document.head.appendChild(sty);

  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const nomeDi = u => u.ordine || u.nome || "";

  /* chi corrisponde: tutte le parole scritte devono comparire all'inizio di una parola del nome («Cognome Nome») */
  function cerca(q) {
    const t = norm(q).split(" ").filter(Boolean);
    if (!t.length) return [];
    const st = ROOMS._state(), seat = new Map(st.P.filter(p => p.stanza_uid).map(p => [p.k, p]));
    const rows = [];
    for (const u of users) {
      const n = norm(nomeDi(u)), parole = n.split(" ");
      if (!t.every(x => parole.some(w => w.startsWith(x)) || n.includes(x) && x.length >= 3)) continue;
      const p = seat.get(u.key), r = p && ROOMS._x.room(p.stanza_uid);
      rows.push({ key: u.key, nome: nomeDi(u), stanza: r ? r.uid : "", numero: p ? p.numero : 0, ord: nomeDi(u) });
    }
    return rows.sort((a, b) => a.ord.localeCompare(b.ord, "it")).slice(0, 12);
  }

  async function dettaglio(x) {
    const out = $("tvOut");
    if (!x.stanza) {
      out.innerHTML = `<div class="card"><div class="tvbig">${esc(x.nome)}</div><div class="tvdove">Nessuna stanza assegnata.</div><div class="hint">Assegnala dalla scheda della persona (Utenti › «Dove si siede») o da Stampanti › Piani e stanze.</div></div>`;
      return;
    }
    const r = ROOMS._x.room(x.stanza), euid = r.edificio_uid;
    const altri = ROOMS.peopleIn(r.uid).filter(p => p.k !== x.key).map(p => p.utente);
    const pl = await ROOMS.pianta(euid, r.piano), conPianta = !!(pl && pl.foto && r.px != null && r.py != null);
    out.innerHTML = `<div class="card"><div class="tvbig">${esc(x.nome)}</div>
      <div class="tvdove" id="tvDove">${esc(ROOMS._x.bName(euid))} · ${esc(floorLabel(r.piano))} · stanza ${esc(r.codice)}${x.numero ? ` · postazione ${x.numero}` : ""}</div>
      ${r.come ? `<div class="meta">${esc(r.come)}</div>` : ""}
      ${altri.length ? `<div class="meta">Nella stessa stanza: ${esc(altri.join(", "))}</div>` : ""}
      ${conPianta ? `<div class="tvw" id="tvW"><img id="tvImg" src="${esc(pl.foto)}" alt="Pianta del piano"><div class="tvp" id="tvPin" style="left:${(r.px * 100).toFixed(2)}%;top:${(r.py * 100).toFixed(2)}%">${esc(r.codice)}</div></div>`
        : `<div class="hint" id="tvNoPl">${pl && pl.foto ? "Su questa pianta la stanza non è ancora segnata." : "Per questo piano non c'è ancora la foto della pianta."} Piano e stanza qui sopra sono comunque giusti.</div>`}
      <button class="btn navy" id="tvOpenF" type="button">🗺 Apri la pianta del piano</button>
      <button class="btn" id="tvOpenR" type="button">Apri la stanza</button></div>`;
    $("tvOpenF").onclick = () => ROOMS.openFloor(euid, r.piano, {});
    $("tvOpenR").onclick = () => { ROOMS.openRoom(r.uid); };
    const pin = $("tvPin"); if (pin && pin.scrollIntoView) { try { pin.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }
  }

  async function apri(host, indietro) {
    await ROOMS.load();
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="tvBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">📍 Trova sulla pianta</h2></div>
      <label for="tvQ">Cognome (e nome, se serve)</label>
      <input id="tvQ" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Scrivi per esempio «rossi»">
      <div id="tvRes"></div><div id="tvOut"></div>`;
    host.querySelector("#tvBack").onclick = indietro;
    const q = $("tvQ"), res = $("tvRes");
    let ultimo = [];
    const mostra = () => {
      ultimo = cerca(q.value); $("tvOut").innerHTML = "";
      if (!q.value.trim()) { res.innerHTML = `<div class="hint">Scrivi le prime lettere del cognome: compaiono le persone, tocca quella giusta.</div>`; return; }
      if (!ultimo.length) { res.innerHTML = `<div class="hint">Nessuna persona con questo nome.</div>`; return; }
      res.innerHTML = ultimo.map((x, i) => {
        const r = x.stanza && ROOMS._x.room(x.stanza);
        return `<div class="card tvr" data-i="${i}" style="cursor:pointer"><h3>${esc(x.nome)}</h3><div class="meta">${r ? `${esc(floorLabel(r.piano))} · stanza ${esc(r.codice)}` : "nessuna stanza assegnata"}</div></div>`;
      }).join("");
      res.querySelectorAll(".tvr").forEach(c => c.onclick = () => { res.querySelectorAll(".tvr").forEach(z => z.style.outline = ""); c.style.outline = "2px solid var(--navy)"; dettaglio(ultimo[+c.dataset.i]); });
      if (ultimo.length === 1) dettaglio(ultimo[0]);   // una sola persona: la mostro subito
    };
    q.addEventListener("input", mostra);
    q.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); if (ultimo.length) dettaglio(ultimo[0]); } });
    mostra();
  }

  window.TROVA = { cerca, apri };
  if (window.OTH) OTH.addTool({ id: "trova", icona: "📍", titolo: "Trova sulla pianta", sotto: "scrivi il cognome: piano, stanza, postazione", open: apri });
})();
