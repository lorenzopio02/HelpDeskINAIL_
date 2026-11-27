"use strict";
/* Aiuto › «Come si usa» (scheda «Altro»): guide passo-passo, in parole semplici. Per le funzioni principali c'è anche un
   breve video fatto con le schermate vere del telefono (cartella video/, non salvata in anticipo: si vede con la connessione;
   le istruzioni scritte funzionano sempre, anche senza campo). */
(function () {
  const GUIDE = [
    { id: "verbali", icona: "📝", titolo: "Fare un verbale", video: "video/verbale.mp4", passi: [
      "Apri la scheda «Verbali» e tocca il tipo di verbale.",
      "Scegli la persona e scrivi cosa consegni o ritiri. Se c'è un ticket, scrivi il numero INC: il verbale resta collegato al ticket e all'intervento.",
      "Aggiungi le foto con «📷 Scatta o scegli foto» e fai firmare con il dito («✍ Firma col dito»).",
      "Tocca «Salva verbale». Se hai già fatto lo stesso verbale lo stesso giorno, l'app te lo chiede prima di crearne un altro.",
      "«📤 Condividi» lo manda per mail, AirDrop o WhatsApp. Se la persona firma su carta, usa «📷 Scatta il foglio»: l'app raddrizza il foglio, lo rende in bianco e nero e lo salva in PDF collegato al verbale.",
      "I modelli Word nuovi si creano solo dal PC: dal telefono non si può." ] },
    { id: "giro", icona: "🖨", titolo: "Giro delle stampanti", video: "video/giro.mp4", passi: [
      "Altro › Giro delle stampanti. Scegli edificio e piano.",
      "Per ogni stampante tocca com'è: «✔ Tutto a posto», «Toner», «Carta», «Errore».",
      "Se c'è un errore scrivi quale e, se vuoi, aggiungi una foto. Il numero di serie si legge con la fotocamera e la stampante giusta si apre da sola.",
      "Se non risolvi, apri il ticket su ServiceNow e tocca «Ho aperto il ticket»: scrivi solo il numero INC. Data e ora le mette l'app e la stampante prende il bollino rosso.",
      "Tutto arriva sul PC con lo scambio (Strumenti › Giro delle stampanti)." ] },
    { id: "toner", icona: "🖨", titolo: "Cambio toner e contatore pagine", video: "video/toner.mp4", passi: [
      "Scheda «Stampanti»: tocca la stampante.",
      "Scrivi il contatore pagine che legge la stampante e scegli i colori cambiati. Registra il cambio.",
      "L'app calcola quante pagine ha fatto il toner di prima («resa») e su quale contatore servirà il prossimo cambio.",
      "Il contatore viaggia verso il PC con lo scambio e vale l'inserimento più recente." ] },
    { id: "trova", icona: "📍", titolo: "Trovare una persona sulla pianta", video: "video/trova.mp4", passi: [
      "Altro › Trova sulla pianta.",
      "Scrivi il cognome (basta l'inizio): compaiono le persone in ordine di cognome. Tocca quella giusta.",
      "Vedi piano, stanza e postazione. Se hai la foto della pianta di quel piano con la stanza segnata, la stanza si accende e pulsa.",
      "Se la persona non ha una stanza, assegnala da Utenti › scheda della persona, «Dove si siede»." ] },
    { id: "foto", icona: "🖼", titolo: "Foto con frecce e foto per ServiceNow", passi: [
      "Altro › Foto con frecce: scegli una foto e disegnaci sopra frecce, cerchi o scritte, poi condividila.",
      "Altro › Foto per ServiceNow: scrivi il numero INC, scegli le foto (puoi disegnarci sopra con ✏) e tocca «Prepara e condividi».",
      "Le foto escono ridotte e rinominate INC0012345_1.jpg, INC0012345_2.jpg… pronte da allegare al ticket." ] },
    { id: "liste", icona: "🗂", titolo: "Le liste di «Altro»", passi: [
      "Trasferte: scrivi anche l'importo speso; «PDF del mese» e «Calendario» (.ics) si fanno dalla lista.",
      "Banco di lavoro: PC e cellulari dall'arrivo alla consegna. Quando metti «Consegnato» l'app propone il verbale.",
      "Checklist nuovo arrivo e cessazione; magazzino piccoli materiali (ogni consegna scala la scorta); rubrica per sede; linee e SIM; sale riunioni; apparati di rete e proiettori (con numero di serie); prese di rete e porte dello switch." ] },
    { id: "scambio", icona: "🔄", titolo: "Scambio col PC", passi: [
      "Dal PC: File › Esporta dati per il telefono. Sul telefono: Scambio › Ricevi dal PC.",
      "Dal telefono: Scambio › crea il file e mandalo al PC. Sul PC: File › Importa dati dal telefono.",
      "Se la stessa cosa è cambiata da tutte e due le parti vince la modifica più recente." ] }
  ];

  function apri(host, indietro) {
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="ahBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">❓ Come si usa</h2></div>
      <div class="hint">Tocca un argomento. Dove c'è il video lo vedi con la connessione; le istruzioni scritte funzionano sempre.</div>
      <div id="ahList">${GUIDE.map(g => `<div class="card ahg" data-g="${g.id}" style="cursor:pointer"><h3>${g.icona} ${esc(g.titolo)}${g.video ? ` <span class="tag">video</span>` : ""}</h3></div>`).join("")}</div>
      <div id="ahOut"></div>`;
    host.querySelector("#ahBack").onclick = indietro;
    host.querySelectorAll(".ahg").forEach(c => c.onclick = () => mostra(host, GUIDE.find(g => g.id === c.dataset.g), indietro));
  }
  function mostra(host, g, indietro) {
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="ahBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">${g.icona} ${esc(g.titolo)}</h2></div>
      ${g.video ? `<div id="ahVid"><video id="ahV" controls playsinline preload="none" style="width:100%;border-radius:10px;background:#000" src="${esc(g.video)}"></video></div>` : ""}
      <ol id="ahSteps" style="padding-left:20px;line-height:1.45">${g.passi.map(p => `<li style="margin:8px 0">${esc(p)}</li>`).join("")}</ol>`;
    host.querySelector("#ahBack").onclick = () => apri(host, indietro);
    const v = host.querySelector("#ahV");
    if (v) v.addEventListener("error", () => { const b = host.querySelector("#ahVid"); if (b) b.innerHTML = `<div class="hint" id="ahNoVid">Il video non si carica (manca la connessione?). Le istruzioni qui sotto vanno bene lo stesso.</div>`; }, { once: true });
  }

  window.AIUTO = { GUIDE, apri };
  if (window.OTH) OTH.addTool({ id: "aiuto", icona: "❓", titolo: "Aiuto: come si usa", sotto: "guide passo-passo e video", open: apri });
})();
