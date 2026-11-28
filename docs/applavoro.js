"use strict";
/* «Le mie app di lavoro»: pulsanti che aprono direttamente un'app dell'iPhone (Aruba Mail, TeamSystem HR per le buste paga…).
   iOS non lascia a una pagina aprire un'altra app a caso: ci si appoggia a un «Comando rapido» con il nome dell'app (si crea una volta).
   L'app Help Desk non legge niente da quelle app: le apre soltanto. */
(function () {
  const PREDEFINITE = [
    { nome: "Aruba Mail", sotto: "posta aziendale Perfexia", comando: "Aruba Mail" },
    { nome: "Buste paga (TeamSystem HR)", sotto: "busta paga e CU", comando: "TeamSystem HR" }
  ];
  const KEY = "appLavoro";
  const collegamento = c => "shortcuts://run-shortcut?name=" + encodeURIComponent(c);
  const pulisci = v => {
    const out = [];
    if (Array.isArray(v)) for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const nome = String(x.nome || "").split(/\s+/).filter(Boolean).join(" ").slice(0, 40), comando = String(x.comando || "").split(/\s+/).filter(Boolean).join(" ").slice(0, 60);
      if (nome && comando) out.push({ nome, sotto: String(x.sotto || "").slice(0, 60), comando });
      if (out.length >= 12) break;
    }
    return out.length ? out : PREDEFINITE.map(x => Object.assign({}, x));
  };
  const apriLink = url => { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); };
  async function leggi() { try { return pulisci(await getMeta(KEY)); } catch (e) { return pulisci(null); } }

  async function apri(host, indietro) {
    let lista = await leggi();
    const salva = async () => { try { await setMeta(KEY, lista); } catch (e) { /* senza memoria resta valido finché l'app è aperta */ } };
    function disegna(msg) {
      host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="alBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">📲 Le mie app di lavoro</h2></div>
        <div class="hint">Tocca il nome per aprire l'app. Questo programma non legge niente dentro: la apre soltanto (le buste paga restano nella loro app, con il tuo Face ID).</div>
        <div id="alLista">${lista.map((x, i) => `<div class="card" style="padding:10px"><div class="row" style="align-items:center;gap:8px"><div style="flex:1"><button class="btn navy" type="button" data-ap="${i}" style="margin:0">${esc(x.nome)}</button><div class="meta">${esc(x.sotto || "")}</div></div><div style="flex:0 0 auto"><button class="btn sm" type="button" data-del="${i}" aria-label="Togli ${esc(x.nome)}" style="margin:0">×</button></div></div></div>`).join("")}</div>
        <div id="alMsg">${msg || ""}</div>
        <details class="card" style="margin-top:12px" id="alGuida"><summary><b>Come si crea il comando (una volta per app)</b></summary>
          <div class="hint">iPhone non permette a una pagina di aprire un'altra app da sola. Si usa un «Comando rapido» che apre l'app e ha lo stesso nome scritto qui sotto la voce:<br>1) apri l'app <b>Comandi rapidi</b> e tocca ＋;<br>2) «Aggiungi azione» → cerca <b>Apri app</b> → scegli l'app (per esempio <b>TeamSystem HR</b>);<br>3) dai al comando <b>esattamente il nome</b> che vedi nel pulsante «Nome del comando» qui sotto;<br>4) torna qui e tocca il pulsante: per un attimo si vede Comandi rapidi, poi si apre l'app.</div>
          <div id="alNomi">${lista.map(x => `<div class="meta">${esc(x.nome)} → comando <b>${esc(x.comando)}</b></div>`).join("")}</div></details>
        <details class="card" style="margin-top:12px" id="alAgg"><summary><b>Aggiungi un'altra app</b></summary>
          <label for="alN">Come la chiami</label><input id="alN" type="text" autocomplete="off" placeholder="per esempio Outlook">
          <label for="alC">Nome del comando rapido</label><input id="alC" type="text" autocomplete="off" placeholder="per esempio Outlook">
          <button class="btn green" type="button" id="alAdd">Aggiungi</button></details>`;
      host.querySelector("#alBack").onclick = indietro;
      host.querySelectorAll("[data-ap]").forEach(b => b.onclick = () => {
        const x = lista[+b.dataset.ap]; apriLink(collegamento(x.comando));
        host.querySelector("#alMsg").innerHTML = `<div class="msg">Apro «${esc(x.nome)}»… Se compare un errore, il comando rapido «${esc(x.comando)}» non esiste ancora: crealo come spiegato qui sotto.</div>`;
      });
      host.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { lista.splice(+b.dataset.del, 1); if (!lista.length) lista = PREDEFINITE.map(x => Object.assign({}, x)); await salva(); disegna(); });
      host.querySelector("#alAdd").onclick = async () => {
        const nome = host.querySelector("#alN").value.split(/\s+/).filter(Boolean).join(" "), comando = host.querySelector("#alC").value.split(/\s+/).filter(Boolean).join(" ") || nome;
        if (!nome) return disegna(`<div class="msg err">Scrivi come si chiama l'app.</div>`);
        if (lista.length >= 12) return disegna(`<div class="msg err">Al massimo 12 app.</div>`);
        lista.push({ nome: nome.slice(0, 40), sotto: "", comando: comando.slice(0, 60) }); await salva(); disegna(`<div class="msg">Aggiunta «${esc(nome)}».</div>`);
      };
    }
    disegna();
  }
  window.APPLAV = { PREDEFINITE, collegamento, pulisci, apri };
  if (window.OTH) OTH.addTool({ id: "applavoro", icona: "📲", titolo: "Le mie app di lavoro", sotto: "Aruba Mail, buste paga… si aprono da qui", open: apri });
})();
