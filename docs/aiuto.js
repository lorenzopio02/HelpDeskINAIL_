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
      "Trasferimento: se spedisci più apparati insieme, aggiungili uno per uno in «Altri apparati»: diventano le righe della tabella. Restituzione alla DCOD: scegli i dispositivi, un testo pronto per la motivazione e la lettera è fatta. Configurazione e custodia: l'utente firma quando ritira il PC.",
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
    { id: "perso", icona: "📵", titolo: "Smarrimento o furto", passi: [
      "Utenti › tocca la persona › «📵 Smarrimento o furto».",
      "Scegli smarrimento o furto, la data e il dispositivo: «Cellulare con SIM» oppure «Computer (PC)». L'app scrive il testo con modello, IMEI o seriale, numero, SIM e operatore presi dalla scheda e da Altro › Linee e SIM.",
      "«📝 Crea verbale» apre il verbale già compilato (dichiarante, matricola, sede, IMEI o seriale, numero, SIM, operatore): aggiungi luogo, circostanze, i dati della denuncia e la foto della denuncia. Poi lo fai firmare dal dichiarante e dal tecnico e lo mandi al PC (Word nella cartella «Smarrimento o furto»).",
      "«Mail» invece prepara il testo per chi gestisce le SIM. Se manca qualcosa te lo dice («Mancano: IMEI…»). Il numero per bloccare la SIM lo scrivi tu, una volta per operatore: l'app lo ricorda e compare «Chiama il blocco».",
      "«Copia il testo» e «Copia l'IMEI» (o «Copia il seriale» per il PC) servono per il portale dell'operatore." ] },
    { id: "gps", icona: "📍", titolo: "Sede dal GPS e interventi simili", passi: [
      "Nuovo intervento › «📍 Dove sono?»: l'iPhone chiede il permesso di usare la posizione (la prima volta). L'app propone le sedi entro 25 km: tocca quella giusta.",
      "La posizione non viene salvata. Se la sede non c'è, scrivi il nome in «Sede» e tocca «Segna qui la sede»: la prossima volta la propone da sola.",
      "Mentre scrivi «Per cosa mi hanno chiamato» compare «💡 Già risolto altre volte» con come hai risolto casi simili (anche i ticket importati da ServiceNow).",
      "«Usa questa soluzione» la copia in «Come ho risolto»: correggila se serve. «Apri» mostra tutto l'intervento." ] },
    { id: "ferie", icona: "🏖", titolo: "Ferie e permessi: il modulo Word", passi: [
      "Tocca «💼 Lavoro» in basso. Lì trovi ferie e permessi, trasferte, saldo ore, presenze e il foglio per chi ti sostituisce, tutti insieme.",
      "Prima volta: in fondo, sotto «I miei dati per i moduli», scrivi cognome, nome, telefono e, se vuoi, chi ti sostituisce di solito. Poi fai la firma col dito («✍ Fai la firma») oppure scegli un'immagine («🖼 Usa un'immagine»). Si fa una volta sola: i dati e la firma valgono per tutti i file che crei, anche per i verbali.",
      "Tocca «＋ Nuova richiesta di ferie o permesso»: scegli il tipo (ferie, permesso, malattia, visita medica, altro), le date dal e al (per un permesso di poche ore scrivi anche da che ora a che ora) e chi garantisce il servizio mentre manchi. La scelta di partenza segna TUTTE E DUE le caselle del foglio («Servizio garantito dal Service Desk» e «da risorsa sostitutiva») e scrive anche il nome del tuo sostituto; se ti serve una sola casella, o «Altra modalità», cambia la scelta.",
      "Tocca «📄 Crea il modulo Word»: l'app prepara il tuo modulo con i campi compilati e la tua firma nella casella in fondo (tabelle tutte della stessa larghezza, con i bordi neri), e apre il menu «Condividi». Sotto il pulsante l'app ti scrive in quale cartella salvarlo, per esempio «File › Modulo Permessi › Ferie › 2026-12 DICEMBRE»: Ferie, Permessi o Malattia secondo il tipo, poi la cartella del mese. Il telefono non può scegliere la cartella da solo: la scegli tu nel menu «Salva su File» (di solito si ricorda l'ultima usata). Poi puoi anche mandarlo per mail o girarlo al PC.",
      "Il nome del file è «Modulistica Ferie - Permessi_Dicembre_Cognome_Nome_InailFirenze»: il mese è quello del primo giorno di assenza. Se ferie e permesso cadono in mesi diversi fai una richiesta per mese. La malattia sul foglio si segna come «Altro: Malattia» (il tuo modulo non ha la casella Malattia, e non lo cambio).",
      "Nella lista, ogni richiesta ha «📄 Modulo Word» e i tasti per segnarla come inviata, approvata o rifiutata.",
      "La firma si può togliere da «Lavoro» con «Togli la firma»: i moduli già creati la tengono. Dati e firma viaggiano col PC con lo scambio.",
      "Non l'ho potuto provare su un iPhone vero né aprire il file con il Word del tuo ufficio: controlla il primo modulo prima di mandarlo." ] },
    { id: "ferierimaste", icona: "🧮", titolo: "Ferie rimaste, riepilogo dell'anno e mail", passi: [
      "Tocca «💼 Lavoro» in basso: nel riquadro «Ferie e permessi di quest'anno» scrivi una volta sola quanti giorni di ferie e quante ore di permesso hai all'anno e la festa del patrono della sede (a Firenze è il 24 giugno, già scritta).",
      "Ogni richiesta toglie i suoi giorni di lavoro: sabati, domeniche e festivi non contano e un giorno di lavoro vale 8 ore. «Ferie» toglie dalle ferie, «Permesso» dalle ore di permesso. Malattia, visita medica e altro non tolgono niente, ma si vedono nel riepilogo. Le richieste rifiutate non contano.",
      "Se hai già preso ferie quest'anno prima di usare l'app, scrivile come richieste con lo stato «Approvata»: così il conto torna.",
      "Quanto resta lo vedi nel riquadro, sotto la tessera «Ferie e permessi» e sotto la lista (per esempio «ferie rimaste 12 su 28»). Con «Anno» guardi anche l'anno prima o quello dopo.",
      "«📄 Riepilogo dell'anno in PDF» crea il PDF con tutte le richieste mese per mese, i totali di giorni e ore e quello che resta. Salvalo in File › Modulo Permessi › Riepilogo annuale.",
      "Mail: nella lista «Ferie e permessi» tocca «✉ Mail» sulla richiesta. Si apre il foglio di condivisione con il modulo Word già allegato e il testo scritto: scegli la tua app di posta (l'app dice anche quale indirizzo mettere in «A»). L'indirizzo si scrive una volta sola, in «I miei dati per i moduli › A chi mando i moduli».",
      "Dipende dal telefono se la tua app di posta prende da sola oggetto e testo: se manca qualcosa, l'app te lo scrive sotto il pulsante. Se il telefono non può girare file e testo insieme, scarica il modulo e copia il testo.",
      "Non l'ho potuto provare su un iPhone vero né con Aruba Mail: controlla la prima mail prima di mandarla." ] },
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
    { id: "avvisi", icona: "🔔", titolo: "Da fare oggi, avvisi e promemoria", passi: [
      "Altro › Da fare oggi: la lista di quello che oggi ha bisogno di te. Tocca una riga per aprire la scheda giusta. Niente cambia da solo.",
      "Nuovi gruppi: «Promemoria», «Toner arrivati e non montati» (tocchi la riga e si apre la scheda del toner), «Interventi fermi da troppo tempo» e «Toner senza cambi registrati».",
      "In fondo alla pagina c'è «🔔 Quando avvisarmi»: scrivi dopo quanti giorni vuoi essere avvisato (e con quale percentuale di toner). Con 0 quell'avviso si spegne. «Salva» vale subito; se scrivi un numero non valido te lo dice e non salva niente.",
      "Promemoria: tocca «⏰ Promemoria» (o Altro › Liste › Promemoria) e scrivi cosa, il giorno e, se vuoi, l'ora. Quando arriva il momento compare in cima all'app un riquadro giallo con «Fatto», «Tra 15 minuti» e «Chiudi».",
      "«Chiudi» nasconde il riquadro solo finché l'app resta aperta e non cambia il promemoria; «Fatto» lo chiude per sempre. I promemoria viaggiano col PC con lo scambio.",
      "Limite: sul telefono l'avviso compare solo con l'app aperta. A app chiusa l'iPhone non può avvisare (e le notifiche push non ci sono). Il livello vero del toner lo legge solo il PC; sul telefono resta la stima fatta dai cambi." ] },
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
    { id: "accessi", icona: "🔑", titolo: "Accessi e abilitazioni", passi: [
      "Altro › Accessi e abilitazioni › «Nuova richiesta»: scegli la persona (cognome e nome), che cosa ha chiesto (cartella condivisa, SharePoint, VPN, programma…), quale, chi l'ha chiesta e chi la approva. Se hai il ticket scrivi anche il numero (INC…).",
      "Quando ti dicono di sì tocca «✔ Concessa»; se dicono di no tocca «✖ Rifiutata». La data di oggi si scrive da sola. «Revoca» serve quando l'accesso viene tolto.",
      "In cima all'elenco ci sono le richieste ancora in attesa. Con i filtri scegli lo stato o il tipo; nella casella «Cerca» scrivi un cognome o il nome di una cartella.",
      "Tutto viaggia col PC con lo scambio, come le altre liste." ] },
    { id: "cartellini", icona: "🏷", titolo: "QR delle stampanti: scrivania ed etichetta", passi: [
      "Per ogni stampante ci sono due QR che stampi una volta sola e non cambiano mai. Il cartellino per la scrivania («Toner arrivato») lo tieni accanto ai toner: quando arriva un toner lo inquadri e vai dritto a quella stampante. L'etichetta da attaccare sulla stampante («Scheda stampante») la inquadri quando sei al piano: vedi interventi, seriale, IP e quali toner sono assegnati a lei.",
      "Si creano da «Stampanti» (tasto «🏷 Cartellini ed etichette delle stampanti (QR)»), dalla scheda di una stampante («🏷 Cartellino ed etichetta (QR) di questa stampante») e da Altro › Strumenti. Scegli edificio e piano: l'app segna da sola tutte le stampanti. Togli la spunta a quelle che non vuoi. Le stampanti fuori servizio compaiono solo se segni «Anche quelle fuori servizio».",
      "In «Cosa vuoi stampare» scegli «Tutti e due (consigliato)», solo i cartellini per la scrivania, oppure solo le etichette da attaccare. I cartellini li puoi fare 4 per foglio A4 (da tagliare) o 1 per foglio; le etichette sono sempre 8 per foglio. Sotto vedi l'anteprima dei fogli, uguale a quella del programma del PC.",
      "«Stampa» apre la stampa dell'iPhone (serve una stampante compatibile con AirPrint). «Crea il PDF» prepara il file e apre il menu «Condividi»: salvalo in File, mandalo per mail o girarlo al PC. Se il menu non si apre, compaiono i tasti «Condividi» e «Apri il PDF».",
      "Quando arriva un toner: in «Stampanti» tocca «📷 Inquadra il QR di una stampante» e inquadra il cartellino sulla scrivania. Si apre «Toner arrivato» con edificio, piano e stampante già scelti: inquadra o scrivi il codice della bolla, scegli il colore e tocca «Registra il toner arrivato». Il modulo resta pronto per il toner successivo della stessa stampante.",
      "Quando sei al piano: tocca «📷 Inquadra il QR di una stampante» e inquadra l'etichetta sulla stampante. Si apre la scheda con modello, seriale, IP, interventi e, sotto «Toner assegnati a questa stampante», i toner arrivati per lei (con numero di bolla e stato). Il toner montato esce da quell'elenco.",
      "Sui fogli non c'è l'elenco dei toner: cambierebbe a ogni consegna e la carta resterebbe vecchia. I toner li vedi sempre aggiornati nell'app, perché il QR contiene solo l'identificativo della stampante. Anche le vecchie etichette già stampate (quelle con «HDPRN:») continuano a funzionare come scheda della stampante.",
      "Il QR va inquadrato dall'app (Stampanti › Inquadra il QR di una stampante, oppure Altro › Strumenti › «Inquadra il QR di una stampante»), non con la fotocamera normale dell'iPhone: la fotocamera normale mostrerebbe solo il testo del codice.",
      "Non l'ho potuto provare su un iPhone vero: stampa, PDF e lettura dei QR stampati con la fotocamera vanno provati sul tuo telefono." ] },
    { id: "etichetta", icona: "🔤", titolo: "Leggi l'etichetta (seriale, IMEI, ticket)", passi: [
      "In «Nuovo» (sotto il seriale), in «Modifica utente» e nelle liste di Altro con seriale o IMEI (Banco di lavoro, Linee e SIM, Apparati di rete) compare «🔤 Leggi l'etichetta». Nel Libretto errori compare sotto «Codice».",
      "Il testo lo legge l'iPhone, non l'app: nella casella tieni premuto e scegli «Scansiona testo», inquadra l'etichetta e tocca «Inserisci». Oppure scatta una foto, tieni premuto sulle scritte, scegli «Copia» e poi «Incolla».",
      "L'app cerca nel testo il seriale (dopo S/N, Seriale, Service Tag…), l'IMEI (controlla anche la cifra di controllo), i ticket INC e i codici errore. Tocca «Usa» per scriverlo nella casella; «Usa tutto» riempie solo le caselle ancora vuote.",
      "Un codice trovato senza la scritta davanti è segnato «controlla». Se «Scansiona testo» non compare sul tuo telefono, scrivi il codice a mano o usa la 📷 per i codici a barre." ] },
    { id: "rapide", icona: "⚡", titolo: "Pulsanti rapidi e Siri", passi: [
      "In «Nuovo», sotto il titolo, ci sono quattro pulsanti: «Cambio toner» (apre le stampanti), «Giro stampanti», «Accesso» (apre una nuova richiesta di accesso) e «Leggi etichetta». Vanno dritti dove serve, senza passare da Altro.",
      "Per aprire l'app con la voce: aggiungila alla schermata Home (Condividi › Aggiungi alla schermata Home) con il nome «Help Desk», poi di' «Ehi Siri, apri Help Desk». Se Siri non la riconosce, apri l'app Comandi rapidi, tocca ＋, scegli «Apri app» e prova a cercare Help Desk; poi dai al comando il nome che vuoi pronunciare.",
      "Limite: da Siri o da un comando l'app si apre sulla prima pagina, non direttamente sul modulo che vuoi. Da lì usi i pulsanti rapidi.",
      "Non usare l'azione «Apri URL» per aprire l'app: su iPhone l'app installata e Safari tengono i dati separati, e vedresti l'app vuota.",
      "Non l'ho potuto provare su un iPhone vero: se il telefono di lavoro limita i Comandi rapidi, può non essere disponibile." ] },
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
