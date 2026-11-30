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
    { id: "cerca", icona: "🔎", titolo: "Cerca tutto", passi: [
      "Altro › Cerca tutto (è il primo strumento).",
      "Scrivi quello che hai: un cognome, il seriale del PC, un IMEI (anche solo le ultime cifre), un numero di telefono, un INC o il codice di una stanza.",
      "I risultati sono divisi in Persone, Interventi, Liste e appunti, Stanze. Accanto vedi dove l'ho trovato (per esempio «seriale del PC»).",
      "Tocca il risultato: si apre la scheda giusta (la persona, l'intervento, la voce della lista o la stanza)." ] },
    { id: "perso", icona: "📵", titolo: "Telefono perso o rubato", passi: [
      "Utenti › tocca la persona › «📵 Telefono perso o rubato».",
      "Scegli smarrimento o furto e la data. L'app scrive il testo con modello, IMEI, numero, SIM e operatore presi dalla scheda e da Altro › Linee e SIM.",
      "Se manca qualcosa te lo dice («Mancano: IMEI…»): lo completi nel testo o nella scheda.",
      "Il numero per bloccare la SIM lo scrivi tu, una volta per operatore: l'app lo ricorda e compare «Chiama il blocco».",
      "«Mail» apre la posta con il testo; «Copia il testo» e «Copia l'IMEI» servono per il portale dell'operatore." ] },
    { id: "gps", icona: "📍", titolo: "Sede dal GPS e interventi simili", passi: [
      "Nuovo intervento › «📍 Dove sono?»: l'iPhone chiede il permesso di usare la posizione (la prima volta). L'app propone le sedi entro 25 km: tocca quella giusta.",
      "La posizione non viene salvata. Se la sede non c'è, scrivi il nome in «Sede» e tocca «Segna qui la sede»: la prossima volta la propone da sola.",
      "Mentre scrivi «Per cosa mi hanno chiamato» compare «💡 Già risolto altre volte» con come hai risolto casi simili (anche i ticket importati da ServiceNow).",
      "«Usa questa soluzione» la copia in «Come ho risolto»: correggila se serve. «Apri» mostra tutto l'intervento." ] },
    { id: "presenze", icona: "📅", titolo: "Presenze del mese e promemoria", passi: [
      "Altro › Presenze del mese: scegli mese e anno, tocca un giorno per cambiarlo (8 ordinarie, 8 ferie, 8 malattia, vuoto), poi «Crea il file Excel (.xlsx)».",
      "Sotto trovi l'email già pronta per l'indirizzo aziendale: destinatari, oggetto e testo si copiano con un tocco.",
      "«Condividi il file» apre il foglio di condivisione: scegli Aruba Mail. Il file va allegato da te: l'app non manda niente da sola.",
      "Quando hai inviato tocca «Ho inviato: segna questo mese come fatto».",
      "«Metti la sveglia nel calendario» crea un evento ogni ultimo giorno feriale del mese con avviso alle 9 e alle 13. Non tiene conto dei festivi." ] },
    { id: "ore", icona: "⏱", titolo: "Saldo ore, messaggi pronti e guide da girare", passi: [
      "Altro › Saldo ore: scrivi straordinari e recuperi (1:30, 2h, 45 min). In alto vedi il saldo.",
      "Trasferte: ogni spesa (treno, parcheggio…) ha la sua riga con l'importo; il totale si calcola da solo e finisce anche nel PDF del mese.",
      "Altro › Messaggi pronti: scegli il messaggio, scrivi la persona (compila nome, sede e firma) e mandalo con Mail, WhatsApp, Teams o copia il testo.",
      "Altro › Guide da girare: scrivi i passi, aggiungi gli screenshot e mandali ai colleghi (testo e immagini insieme, oppure in un PDF)." ] },
    { id: "applavoro", icona: "📲", titolo: "Le mie app di lavoro (Aruba Mail, buste paga)", passi: [
      "Altro › Le mie app di lavoro: tocca il nome per aprire l'app.",
      "L'iPhone non lascia a una pagina aprire un'altra app: serve un Comando rapido con lo stesso nome (si crea una volta, la guida è nella pagina).",
      "L'app Help Desk non legge niente dentro quelle app: le apre soltanto." ] },
    { id: "foto", icona: "🖼", titolo: "Foto con frecce e foto per ServiceNow", passi: [
      "Altro › Foto con frecce: scegli una foto e disegnaci sopra frecce, cerchi o scritte, poi condividila.",
      "Altro › Foto per ServiceNow: scrivi il numero INC, scegli le foto (puoi disegnarci sopra con ✏) e tocca «Prepara e condividi».",
      "Le foto escono ridotte e rinominate INC0012345_1.jpg, INC0012345_2.jpg… pronte da allegare al ticket." ] },
    { id: "liste", icona: "🗂", titolo: "Le liste di «Altro»", passi: [
      "Trasferte: scrivi anche l'importo speso; «PDF del mese» e «Calendario» (.ics) si fanno dalla lista.",
      "Banco di lavoro: PC e cellulari dall'arrivo alla consegna. Quando metti «Consegnato» l'app propone il verbale.",
      "Checklist nuovo arrivo e cessazione; magazzino piccoli materiali (ogni consegna scala la scorta); rubrica per sede; linee e SIM; sale riunioni; apparati di rete e proiettori (con numero di serie); prese di rete e porte dello switch." ] },
    { id: "piu", icona: "👥", titolo: "Un intervento per più persone", passi: [
      "Nuovo intervento › sotto «Utente» c'è «Altre persone»: scrivi un nome (compaiono i suggerimenti) e tocca «Aggiungi». Fino a 40 persone; la ✕ sul nome lo toglie.",
      "La persona in «Utente» resta quella principale. Nel registro l'intervento compare come «Nome +2»; nel dettaglio trovi «Altre persone».",
      "Cercando un nome nel registro trovi l'intervento anche se quella persona è tra le «altre». Nell'Excel c'è la colonna «Altre persone».",
      "Se scrivi una persona che non c'è, viene aggiunta alla lista Utenti quando salvi. Tutto viaggia col PC con lo scambio." ] },
    { id: "libretto", icona: "📖", titolo: "Libretto errori, toner vuoti, spedizioni", passi: [
      "Altro › Libretto errori delle stampanti: scrivi il codice (per esempio C2557), il modello e come l'hai risolto. Nella casella «Cerca» scrivi il codice anche senza trattino o maiuscole.",
      "Nel Giro delle stampanti, quando scrivi un errore col codice già nel libretto, sotto compare «📖 Già nel libretto» con come l'avevi risolto. Se spunti «apri il libretto», dopo il salvataggio il modulo è già compilato.",
      "Altro › Toner vuoti da smaltire: l'app conta un toner vuoto per ogni cambio toner (una vaschetta per ogni cambio vaschetta). «Registra il ritiro adesso» apre il ritiro con i numeri già scritti; da lì i vuoti ripartono da zero.",
      "Altro › Spedizioni tra sedi: scrivi cosa, dove, corriere e tracciamento. Quando arriva tocca «✔ Arrivata». Se non risulta arrivata dopo 5 giorni compare in «Da fare oggi»." ] },
    { id: "sostituto", icona: "🧳", titolo: "Foglio per chi mi sostituisce", passi: [
      "Altro › Foglio per chi mi sostituisce. Scegli, se vuoi, le date di assenza.",
      "La pagina mette insieme interventi aperti, tecnico Konica da far venire, stampanti con problemi, spedizioni da controllare e contatti. Se una sezione è lunga mostra le voci più importanti e dice quante altre ce ne sono.",
      "Scrivi in «Istruzioni per chi mi sostituisce» le cose che sai solo tu e tocca «Salva le istruzioni»: restano nella guida con lo stesso nome (Altro › Guide da girare ai colleghi) e arrivano sul PC.",
      "«Crea il PDF e mandalo» apre il foglio di condivisione. Niente parte da solo." ] },
    { id: "aspetto", icona: "🌙", titolo: "Schermo scuro e pulsanti grandi", passi: [
      "Altro › Aspetto. «Schermo»: Automatico segue l'iPhone (scuro la sera, chiaro di giorno), oppure scegli Chiaro o Scuro.",
      "«Pulsanti e scritte»: con «Grandi» pulsanti, caselle e scritte sono più alti e facili da toccare.",
      "La scelta resta su questo telefono e non cambia i dati né viaggia con lo scambio." ] },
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
