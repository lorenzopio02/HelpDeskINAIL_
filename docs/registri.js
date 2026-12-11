/* Registri: il motore comune delle liste della versione 3 (trasferte, banco di lavoro, checklist, rubrica,
   linee e SIM, sale riunioni, apparati di rete, prese, magazzino, giro stampanti).
   Stesse regole del programma del PC (registri.py): il test v3/parity_registri.py le confronta su molti esempi.
   Lo schema qui sotto viene scritto dal PC-file registri.py (v3/sync_schema.py): non va cambiato a mano. */
(function () {
  "use strict";
  /*SCHEMA_BEGIN*/
  const SCHEMA = {"promemoria": {"titolo": "Promemoria", "una": "promemoria", "icona": "⏰", "campi": [{"k": "testo", "l": "Cosa devo ricordare", "t": "a", "r": 1, "max": 400}, {"k": "data", "l": "Giorno", "t": "d", "r": 1, "default": "oggi"}, {"k": "ora", "l": "Alle ore (facoltativa: senza ora vale tutta la giornata)", "t": "o", "ab": "Ora"}, {"k": "stato", "l": "Stato", "t": "s", "opz": ["Da fare", "Fatto"], "default": "Da fare", "ab": "Stato"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["testo"], "sotto_voce": ["data", "ora"], "colonne": ["data", "ora", "testo", "stato"], "ordina": [["stato", "asc"], ["data", "asc"], ["ora", "asc"]], "filtri": ["stato"], "persone": false}, "trasferta": {"titolo": "Trasferte e appuntamenti", "una": "voce", "icona": "🚗", "campi": [{"k": "tipo", "l": "Tipo", "t": "s", "opz": ["Trasferta", "Appuntamento"], "default": "Trasferta"}, {"k": "data", "l": "Data", "t": "d", "r": 1, "default": "oggi"}, {"k": "sede", "l": "Sede", "t": "sede"}, {"k": "luogo", "l": "Luogo / indirizzo", "t": "t"}, {"k": "partenza", "l": "Partenza (ora)", "t": "o", "ab": "Partenza"}, {"k": "arrivo", "l": "Rientro (ora)", "t": "o", "ab": "Rientro"}, {"k": "mezzo", "l": "Mezzo usato", "t": "s", "opz": ["Auto propria", "Auto di servizio", "Treno", "Autobus", "Altro"], "default": "Auto propria", "ab": "Mezzo"}, {"k": "km", "l": "Km percorsi", "t": "n", "ab": "Km"}, {"k": "spese", "l": "Spese (treno, parcheggio, pedaggio…): ogni voce con il suo importo", "t": "x"}, {"k": "speso", "l": "Importo speso per il rimborso (€): se scrivi le spese qui sopra si calcola da solo", "t": "e", "ab": "Speso"}, {"k": "motivo", "l": "Motivo", "t": "t"}, {"k": "note", "l": "Note", "t": "a"}, {"k": "scontrino", "l": "Foto dello scontrino (facoltativa)", "t": "f", "max": 3}], "titolo_voce": ["data", "sede", "luogo"], "sotto_voce": ["motivo"], "colonne": ["data", "tipo", "sede", "partenza", "arrivo", "mezzo", "km", "speso", "motivo"], "ordina": [["data", "desc"], ["partenza", "desc"]], "filtri": ["tipo", "sede"], "persone": false}, "banco": {"titolo": "Banco di lavoro (PC e cellulari)", "una": "apparato", "icona": "🛠", "campi": [{"k": "tipo", "l": "Che cos'è", "t": "s", "opz": ["PC", "Cellulare", "Altro"], "default": "PC"}, {"k": "modello", "l": "Modello", "t": "t"}, {"k": "seriale", "l": "Seriale / IMEI", "t": "t"}, {"k": "persona", "l": "Per chi è", "t": "p"}, {"k": "stato", "l": "Stato", "t": "s", "opz": ["Da configurare", "In corso", "Pronto", "Consegnato"], "default": "Da configurare"}, {"k": "data_in", "l": "Arrivato il", "t": "d", "default": "oggi"}, {"k": "data_fine", "l": "Consegnato il", "t": "d"}, {"k": "ticket", "l": "Ticket (INC…)", "t": "t"}, {"k": "note", "l": "Note", "t": "a"}, {"k": "storico", "l": "Cosa è successo", "t": "g"}], "titolo_voce": ["persona", "modello"], "sotto_voce": ["tipo", "seriale"], "colonne": ["persona", "tipo", "modello", "seriale", "stato", "data_in"], "ordina": [["@stato_banco", "asc"], ["persona", "asc"], ["modello", "asc"]], "filtri": ["stato", "tipo"], "persone": true}, "checklist": {"titolo": "Checklist nuovo arrivo / cessazione", "una": "checklist", "icona": "☑", "campi": [{"k": "tipo", "l": "Tipo", "t": "s", "opz": ["Nuovo arrivo", "Cessazione"], "default": "Nuovo arrivo"}, {"k": "persona", "l": "Persona", "t": "p", "r": 1}, {"k": "data", "l": "Data", "t": "d", "default": "oggi"}, {"k": "voci", "l": "Da fare", "t": "c"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["persona"], "sotto_voce": ["tipo", "data"], "colonne": ["persona", "tipo", "data", "@avanzamento"], "ordina": [["persona", "asc"], ["data", "desc"]], "filtri": ["tipo"], "persone": true}, "rubrica": {"titolo": "Rubrica per sede", "una": "contatto", "icona": "📒", "campi": [{"k": "nome", "l": "Nome", "t": "t", "r": 1}, {"k": "ruolo", "l": "Chi è", "t": "s", "opz": ["Tecnico Konica", "Referente locale", "Assistenza", "Fornitore", "Altro"], "default": "Referente locale"}, {"k": "sede", "l": "Sede", "t": "sede"}, {"k": "telefono", "l": "Telefono", "t": "tel"}, {"k": "cellulare", "l": "Cellulare", "t": "tel"}, {"k": "email", "l": "Email", "t": "mail"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["nome"], "sotto_voce": ["ruolo", "sede"], "colonne": ["nome", "ruolo", "sede", "telefono", "cellulare", "email"], "ordina": [["nome", "asc"]], "filtri": ["sede", "ruolo"], "persone": true}, "linea": {"titolo": "Linee e SIM", "una": "linea", "icona": "📶", "campi": [{"k": "numero", "l": "Numero di telefono", "t": "tel", "r": 1}, {"k": "operatore", "l": "Operatore", "t": "t"}, {"k": "sim", "l": "SIM (numero seriale)", "t": "t"}, {"k": "persona", "l": "Di chi è", "t": "p"}, {"k": "apparecchio", "l": "Su quale apparecchio", "t": "t"}, {"k": "imei", "l": "IMEI", "t": "t"}, {"k": "sede", "l": "Sede", "t": "sede"}, {"k": "stato", "l": "Stato", "t": "s", "opz": ["Attiva", "Sospesa", "Cessata"], "default": "Attiva"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["numero", "persona"], "sotto_voce": ["operatore", "sede"], "colonne": ["numero", "persona", "operatore", "sim", "apparecchio", "sede", "stato"], "ordina": [["persona", "asc"], ["numero", "asc"]], "filtri": ["sede", "stato", "@senza_apparecchio"], "persone": true}, "sala": {"titolo": "Sale riunioni", "una": "sala", "icona": "🎦", "campi": [{"k": "nome", "l": "Nome della sala", "t": "t", "r": 1}, {"k": "sede", "l": "Sede", "t": "sede"}, {"k": "piano", "l": "Piano", "t": "t"}, {"k": "capienza", "l": "Posti", "t": "i"}, {"k": "dotazione", "l": "Cosa c'è (schermo, videocamera, microfoni…)", "t": "a"}, {"k": "accensione", "l": "Come si accende tutto", "t": "a"}, {"k": "problemi", "l": "Problemi avuti", "t": "g"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["nome"], "sotto_voce": ["sede", "piano"], "colonne": ["nome", "sede", "piano", "capienza", "@problemi"], "ordina": [["sede", "asc"], ["nome", "asc"]], "filtri": ["sede"], "persone": false}, "rete": {"titolo": "Apparati di rete e proiettori", "una": "apparato", "icona": "📡", "campi": [{"k": "tipo", "l": "Tipo", "t": "s", "opz": ["Switch", "Access point", "UPS", "Proiettore", "Altro"], "default": "Switch"}, {"k": "nome", "l": "Nome / etichetta", "t": "t", "r": 1}, {"k": "modello", "l": "Modello", "t": "t"}, {"k": "seriale", "l": "Numero di serie", "t": "t"}, {"k": "sede", "l": "Sede", "t": "sede"}, {"k": "piano", "l": "Piano", "t": "t"}, {"k": "stanza", "l": "Stanza", "t": "t"}, {"k": "ip", "l": "Indirizzo IP", "t": "t"}, {"k": "stato", "l": "Stato", "t": "s", "opz": ["Funziona", "Da controllare", "Guasto"], "default": "Funziona"}, {"k": "note", "l": "Note", "t": "a"}, {"k": "foto", "l": "Foto", "t": "f", "max": 3}], "titolo_voce": ["nome"], "sotto_voce": ["tipo", "sede", "piano", "stanza"], "colonne": ["nome", "tipo", "modello", "seriale", "sede", "piano", "stanza", "stato"], "ordina": [["sede", "asc"], ["tipo", "asc"], ["nome", "asc"]], "filtri": ["tipo", "sede", "stato"], "persone": false}, "presa": {"titolo": "Prese di rete e porte dello switch", "una": "presa", "icona": "🔌", "campi": [{"k": "sede", "l": "Sede", "t": "sede"}, {"k": "stanza", "l": "Stanza", "t": "t", "r": 1}, {"k": "presa", "l": "Presa (numero scritto sulla placca)", "t": "t", "r": 1}, {"k": "switch", "l": "Switch / armadio", "t": "t"}, {"k": "porta", "l": "Porta dello switch", "t": "t"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["stanza", "presa"], "sotto_voce": ["switch", "porta"], "colonne": ["sede", "stanza", "presa", "switch", "porta", "note"], "ordina": [["sede", "asc"], ["@stanza_naturale", "asc"], ["@presa_naturale", "asc"]], "filtri": ["sede"], "persone": false}, "materiale": {"titolo": "Magazzino piccoli materiali", "una": "materiale", "icona": "📦", "campi": [{"k": "nome", "l": "Materiale", "t": "t", "r": 1}, {"k": "categoria", "l": "Tipo (mouse, tastiera, cavo…)", "t": "t"}, {"k": "quantita", "l": "Quanti ce ne sono", "t": "i", "default": "0"}, {"k": "soglia", "l": "Avvisami quando ne restano", "t": "i", "default": "1"}, {"k": "note", "l": "Note", "t": "a"}, {"k": "movimenti", "l": "Entrate e consegne", "t": "g"}], "titolo_voce": ["nome"], "sotto_voce": ["categoria"], "colonne": ["nome", "categoria", "quantita", "soglia", "@scorta"], "ordina": [["categoria", "asc"], ["nome", "asc"]], "filtri": ["@sotto_soglia"], "persone": false}, "ore": {"titolo": "Saldo ore (straordinari e recuperi)", "una": "voce", "icona": "⏱", "campi": [{"k": "tipo", "l": "Che cos'è", "t": "s", "opz": ["Straordinario", "Recupero", "Saldo di partenza"], "default": "Straordinario"}, {"k": "data", "l": "Data", "t": "d", "r": 1, "default": "oggi"}, {"k": "durata", "l": "Quanto tempo (per esempio 1:30, 2h, 45 min; un numero solo: fino a 12 sono ore, da 13 in su minuti)", "t": "h", "r": 1, "ab": "Tempo"}, {"k": "motivo", "l": "Motivo", "t": "t"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["data", "tipo"], "sotto_voce": ["durata", "motivo"], "colonne": ["data", "tipo", "durata", "motivo"], "ordina": [["data", "desc"]], "filtri": ["tipo"], "persone": false}, "messaggio": {"titolo": "Messaggi pronti per i colleghi", "una": "messaggio", "icona": "✉", "campi": [{"k": "titolo", "l": "Titolo", "t": "t", "r": 1}, {"k": "testo", "l": "Testo (puoi usare {nome}, {persona}, {inc}, {oggi}, {ora}, {sede}, {firma})", "t": "a", "r": 1, "max": 1500}], "titolo_voce": ["titolo"], "sotto_voce": [], "colonne": ["titolo", "testo"], "ordina": [["titolo", "asc"]], "filtri": [], "persone": false}, "guida": {"titolo": "Guide da girare ai colleghi", "una": "guida", "icona": "📘", "campi": [{"k": "titolo", "l": "Titolo", "t": "t", "r": 1}, {"k": "testo", "l": "Istruzioni passo per passo", "t": "a", "r": 1, "max": 6000}, {"k": "foto", "l": "Immagini (screenshot)", "t": "f", "max": 6}], "titolo_voce": ["titolo"], "sotto_voce": [], "colonne": ["titolo", "testo"], "ordina": [["titolo", "asc"]], "filtri": [], "persone": false}, "errore": {"titolo": "Libretto errori delle stampanti", "una": "errore", "icona": "📖", "campi": [{"k": "codice", "l": "Codice errore (per esempio C2557)", "t": "t", "r": 1, "ab": "Codice"}, {"k": "modello", "l": "Modello (per esempio bizhub C360i)", "t": "t"}, {"k": "significato", "l": "Cosa vuol dire", "t": "a"}, {"k": "soluzione", "l": "Come l'ho risolto", "t": "a", "ab": "Soluzione"}, {"k": "esito", "l": "Com'è andata", "t": "s", "opz": ["Risolto da me", "Risolto dal tecnico Konica", "Non risolto"], "default": "Risolto da me", "ab": "Esito"}, {"k": "data", "l": "Quando", "t": "d", "default": "oggi"}, {"k": "stampante", "l": "Su quale stampante (nome o seriale)", "t": "t"}, {"k": "ticket", "l": "Ticket (INC…)", "t": "t"}, {"k": "foto", "l": "Foto", "t": "f", "max": 4}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["codice", "modello"], "sotto_voce": ["esito", "data"], "colonne": ["codice", "modello", "data", "esito", "soluzione"], "ordina": [["codice", "asc"], ["data", "desc"]], "filtri": ["esito"], "persone": false}, "vuoti": {"titolo": "Toner vuoti da smaltire", "una": "ritiro", "icona": "♻", "campi": [{"k": "tipo", "l": "Che cos'è", "t": "s", "opz": ["Ritiro", "Già in ufficio (partenza)"], "default": "Ritiro"}, {"k": "data", "l": "Data", "t": "d", "r": 1, "default": "oggi"}, {"k": "ora", "l": "Ora (facoltativa: senza ora vale tutta la giornata)", "t": "o", "ab": "Ora"}, {"k": "toner", "l": "Quanti toner vuoti", "t": "i", "default": "0", "ab": "Toner"}, {"k": "vaschette", "l": "Quante vaschette di recupero", "t": "i", "default": "0", "ab": "Vaschette"}, {"k": "chi", "l": "Chi li ha ritirati (ditta, tecnico…)", "t": "t", "ab": "Chi"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["data", "tipo"], "sotto_voce": ["@vuoti_quanti", "chi"], "colonne": ["data", "tipo", "toner", "vaschette", "chi"], "ordina": [["data", "desc"], ["ora", "desc"]], "filtri": ["tipo"], "persone": false}, "spedizione": {"titolo": "Spedizioni tra sedi", "una": "spedizione", "icona": "🚚", "campi": [{"k": "data", "l": "Spedita il", "t": "d", "r": 1, "default": "oggi"}, {"k": "da", "l": "Da (sede)", "t": "sede"}, {"k": "a", "l": "A (sede)", "t": "sede", "r": 1}, {"k": "cosa", "l": "Cosa ho spedito (toner, PC, telefoni… e quanti)", "t": "a", "r": 1}, {"k": "corriere", "l": "Corriere", "t": "t"}, {"k": "tracking", "l": "Numero di tracciamento", "t": "t", "ab": "Tracking"}, {"k": "destinatario", "l": "Chi la riceve", "t": "t"}, {"k": "stato", "l": "Stato", "t": "s", "opz": ["Spedito", "Arrivato", "Problema"], "default": "Spedito"}, {"k": "arrivo", "l": "Arrivata il", "t": "d"}, {"k": "ticket", "l": "Ticket (INC…)", "t": "t"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["data", "a"], "sotto_voce": ["stato", "corriere"], "colonne": ["data", "da", "a", "cosa", "corriere", "tracking", "stato", "arrivo"], "ordina": [["data", "desc"]], "filtri": ["stato", "a"], "persone": false}, "accesso": {"titolo": "Accessi e abilitazioni", "una": "richiesta", "icona": "🔑", "campi": [{"k": "persona", "l": "Per chi è (cognome e nome)", "t": "p", "r": 1}, {"k": "tipo", "l": "Che cosa", "t": "s", "opz": ["Cartella condivisa", "SharePoint", "VPN", "Programma", "Posta condivisa", "Altro"], "default": "Cartella condivisa"}, {"k": "risorsa", "l": "Quale (nome della cartella, del sito, del programma…)", "t": "t", "r": 1}, {"k": "data", "l": "Richiesta il", "t": "d", "r": 1, "default": "oggi"}, {"k": "richiedente", "l": "Chi l'ha chiesta (responsabile, ufficio…)", "t": "t", "ab": "Chiesta da"}, {"k": "approvatore", "l": "Chi la approva", "t": "t", "ab": "Approva"}, {"k": "stato", "l": "Stato", "t": "s", "opz": ["Richiesto", "Concesso", "Rifiutato", "Revocato"], "default": "Richiesto"}, {"k": "chiusa", "l": "Concessa, rifiutata o revocata il", "t": "d", "ab": "Chiusa il"}, {"k": "ticket", "l": "Ticket (INC…)", "t": "t"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["persona", "risorsa"], "sotto_voce": ["tipo", "stato"], "colonne": ["persona", "tipo", "risorsa", "data", "richiedente", "approvatore", "stato", "chiusa"], "ordina": [["@stato_accesso", "asc"], ["data", "desc"], ["persona", "asc"]], "filtri": ["stato", "tipo"], "persone": true}, "assenza": {"titolo": "Ferie e permessi", "una": "richiesta", "icona": "🏖", "campi": [{"k": "tipo", "l": "Che cosa chiedi", "t": "s", "opz": ["Ferie", "Permesso", "Malattia", "Visita medica", "Altro"], "default": "Ferie", "ab": "Tipo"}, {"k": "altro", "l": "Se hai scelto «Altro», scrivi quale", "t": "t"}, {"k": "dal", "l": "Dal giorno", "t": "d", "r": 1, "default": "oggi", "ab": "Dal"}, {"k": "al", "l": "Al giorno (lascia vuoto se è un giorno solo)", "t": "d", "ab": "Al"}, {"k": "ora_da", "l": "Dalle ore (solo se esci per poche ore)", "t": "o", "ab": "Dalle"}, {"k": "ora_a", "l": "Alle ore (solo se esci per poche ore)", "t": "o", "ab": "Alle"}, {"k": "copertura", "l": "Chi garantisce il servizio", "t": "s", "opz": ["Service Desk e risorsa sostitutiva", "Service Desk", "Risorsa sostitutiva", "Altra modalità"], "default": "Service Desk e risorsa sostitutiva", "ab": "Servizio"}, {"k": "sostituto", "l": "Risorsa sostitutiva (nome, telefono, email)", "t": "t"}, {"k": "altra_mod", "l": "Se hai scelto «Altra modalità», scrivi quale", "t": "t"}, {"k": "note", "l": "Note", "t": "a", "max": 400}, {"k": "stato", "l": "A che punto è", "t": "s", "opz": ["Da inviare", "Inviata", "Approvata", "Rifiutata"], "default": "Da inviare", "ab": "Stato"}], "titolo_voce": ["dal", "tipo"], "sotto_voce": ["@assenza_quando"], "colonne": ["dal", "al", "tipo", "ora_da", "ora_a", "copertura", "stato"], "ordina": [["dal", "desc"]], "filtri": ["tipo", "stato"], "persone": false}, "mio_modulo": {"titolo": "I miei dati per i moduli", "una": "scheda", "icona": "🪪", "nascosta": true, "campi": [{"k": "cognome", "l": "Cognome", "t": "t"}, {"k": "nome", "l": "Nome", "t": "t"}, {"k": "telefono", "l": "Telefono", "t": "tel"}, {"k": "sostituto", "l": "Chi ti sostituisce di solito (nome, telefono, email)", "t": "t"}, {"k": "mail_a", "l": "A chi mando i moduli (indirizzo email)", "t": "mail"}, {"k": "ferie_annue", "l": "Giorni di ferie all'anno", "t": "n"}, {"k": "permessi_ore", "l": "Ore di permesso all'anno", "t": "n"}, {"k": "patrono", "l": "Festa del santo patrono della sede (giorno/mese)", "t": "gm", "default": "24/06"}, {"k": "firma", "l": "Firma", "t": "f", "max": 1}], "titolo_voce": ["cognome", "nome"], "sotto_voce": [], "colonne": ["cognome", "nome"], "ordina": [["cognome", "asc"]], "filtri": [], "persone": false}, "giro": {"titolo": "Giro delle stampanti", "una": "controllo", "icona": "🖨", "nascosta": true, "campi": [{"k": "stampante", "l": "Stampante (uid)", "t": "t", "r": 1}, {"k": "quando", "l": "Quando (aaaa-mm-gg hh:mm)", "t": "t"}, {"k": "stato", "l": "Com'è", "t": "s", "opz": ["OK", "Toner basso", "Carta", "Errore", "Altro"], "default": "OK"}, {"k": "errore", "l": "Che errore dà", "t": "a"}, {"k": "foto", "l": "Foto", "t": "f", "max": 3}, {"k": "ticket", "l": "Ticket aperto (INC…)", "t": "t"}, {"k": "ticket_ora", "l": "Ticket aperto il (aaaa-mm-gg hh:mm)", "t": "t"}, {"k": "note", "l": "Note", "t": "a"}], "titolo_voce": ["stato"], "sotto_voce": ["errore"], "colonne": ["quando", "stato", "errore", "ticket"], "ordina": [["quando", "desc"]], "filtri": [], "persone": false}, "modello_cl": {"titolo": "Modello checklist", "una": "modello", "icona": "☑", "nascosta": true, "campi": [{"k": "tipo", "l": "Tipo", "t": "s", "opz": ["Nuovo arrivo", "Cessazione"], "default": "Nuovo arrivo"}, {"k": "voci", "l": "Voci", "t": "c"}], "titolo_voce": ["tipo"], "sotto_voce": [], "colonne": ["tipo"], "ordina": [["tipo", "asc"]], "filtri": [], "persone": false}};
  const COLL_ORDINE = ["promemoria", "assenza", "trasferta", "banco", "checklist", "rubrica", "linea", "sala", "rete", "presa", "materiale", "ore", "messaggio", "guida", "errore", "vuoti", "spedizione", "accesso"];
  const STATI_BANCO = ["Da configurare", "In corso", "Pronto", "Consegnato"], STATI_GIRO = ["OK", "Toner basso", "Carta", "Errore", "Altro"], STATI_RETE = ["Funziona", "Da controllare", "Guasto"], VOCI_ARRIVO = ["Account e posta creati", "PC configurato", "PC consegnato con verbale firmato", "Cellulare e SIM consegnati con verbale", "Monitor, tastiera e mouse consegnati", "Accessi e permessi richiesti", "Stampante installata", "Telefono Teams attivo", "Postazione e stanza segnate nella scheda", "Persona avvisata dei contatti dell'help desk"], VOCI_CESSAZIONE = ["PC ritirato", "Cellulare e SIM ritirati", "Cuffie e accessori ritirati", "Verbale di restituzione compilato e firmato", "Account e accessi disattivati", "Posta e documenti salvati", "Postazione liberata", "Inventario aggiornato"], MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"], VOCI_SPESA = ["Treno", "Autobus", "Parcheggio", "Pedaggio", "Carburante", "Taxi", "Altro"], MSG_SEED_DATA = "2026-11-28T00:00:00.000Z", MESSAGGI_BASE = [["seed-msg-01", "PC pronto da ritirare", "Buongiorno {nome},\nil tuo PC è pronto: puoi passare a ritirarlo quando vuoi.\n\nCordiali saluti,\n{firma}\nHelp Desk"], ["seed-msg-02", "Cellulare pronto da ritirare", "Buongiorno {nome},\nil tuo cellulare è pronto: puoi passare a ritirarlo quando vuoi. Porta con te un documento per la firma del verbale.\n\nCordiali saluti,\n{firma}\nHelp Desk"], ["seed-msg-03", "Sono passato ma non c'eri", "Buongiorno {nome},\nsono passato oggi alle {ora} per risolvere il problema, ma non ti ho trovato. Dimmi quando ti è comodo e ripasso volentieri.\n\nCordiali saluti,\n{firma}\nHelp Desk"], ["seed-msg-04", "Ho chiuso il ticket", "Buongiorno {nome},\nho chiuso il ticket {inc}: il problema risulta risolto. Se dovesse ripresentarsi, rispondi pure a questo messaggio.\n\nCordiali saluti,\n{firma}\nHelp Desk"], ["seed-msg-05", "Passo da te per l'intervento", "Buongiorno {nome},\npasso da te {oggi} per l'intervento sul tuo PC. Ti va bene? Se preferisci un altro orario, dimmelo pure.\n\nCordiali saluti,\n{firma}\nHelp Desk"], ["seed-msg-06", "Serve riavviare il PC", "Buongiorno {nome},\nper completare l'intervento serve riavviare il PC. Puoi farlo appena possibile? Grazie.\n\nCordiali saluti,\n{firma}\nHelp Desk"], ["seed-msg-07", "Mi servono più informazioni", "Buongiorno {nome},\nper procedere con la richiesta {inc} mi servono alcune informazioni: (scrivi qui cosa ti serve). Grazie per la collaborazione.\n\nCordiali saluti,\n{firma}\nHelp Desk"], ["seed-msg-08", "Sostituzione dell'apparecchio", "Buongiorno {nome},\ndobbiamo sostituire il tuo apparecchio. Quando puoi passare da me? Porta anche gli accessori (caricabatterie, mouse e cavi).\n\nCordiali saluti,\n{firma}\nHelp Desk"]];
  const STATI_PROMEMORIA = ["Da fare", "Fatto"], STATI_SPEDIZIONE = ["Spedito", "Arrivato", "Problema"], STATI_ACCESSO = ["Richiesto", "Concesso", "Rifiutato", "Revocato"], ESITI_ERRORE = ["Risolto da me", "Risolto dal tecnico Konica", "Non risolto"], TIPI_VUOTI = ["Ritiro", "Già in ufficio (partenza)"], SOGLIA_VUOTI = 6, GIORNI_SPEDIZIONE = 5, SOSTITUTO_TITOLO = "Istruzioni per chi mi sostituisce";
  /*SCHEMA_END*/
  const MAX_FOTO_DATA = 700000;

  /* ---------------- pulizia dei valori ---------------- */
  const unaRiga = (t, n) => String(t == null ? "" : t).split(/\s+/).filter(Boolean).join(" ").slice(0, n == null ? 120 : n);
  function testoLungo(t, n) {
    const s = String(t == null ? "" : t).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const righe = s.split("\n").map(r => r.split(/\s+/).filter(Boolean).join(" "));
    while (righe.length && !righe[0]) righe.shift();
    while (righe.length && !righe[righe.length - 1]) righe.pop();
    const out = [];
    for (const r of righe) if (r || (out.length && out[out.length - 1])) out.push(r);
    return out.join("\n").slice(0, n == null ? 2000 : n);
  }
  const p2 = n => String(n).padStart(2, "0"), p4 = n => String(n).padStart(4, "0");
  function validaData(a, m, g) {
    if (!(m >= 1 && m <= 12 && g >= 1 && g <= 31 && a >= 1900 && a <= 2200)) return "";
    const giorni = [31, (a % 4 === 0 && (a % 100 !== 0 || a % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (g > giorni[m - 1]) return "";
    return `${p4(a)}-${p2(m)}-${p2(g)}`;
  }
  function puliscData(t) {
    const s = unaRiga(t, 40);
    if (!s) return "";
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(s);
    if (m) return validaData(+m[1], +m[2], +m[3]);
    m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(s);
    if (!m) return "";
    let a = +m[3];
    if (m[3].length === 2) a = a >= 69 ? 1900 + a : 2000 + a;
    return validaData(a, +m[2], +m[1]);
  }
  function dataIt(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || "");
  }
  function puliscOra(t) {
    const s = unaRiga(t, 20);
    if (!s) return "";
    const m = /^(\d{1,2})[:.,hH](\d{2})$/.exec(s) || /^(\d{1,2})(\d{2})$/.exec(s);
    if (!m) return "";
    const h = +m[1], mi = +m[2];
    return h <= 23 && mi <= 59 ? `${p2(h)}:${p2(mi)}` : "";
  }
  function centesimi(t) {
    let s = unaRiga(t, 40).split("€").join("").split(" ").join("");
    if (!s) return null;
    if (s.includes(",")) s = s.split(".").join("").replace(",", ".");
    else if (s.split(".").length - 1 > 1) s = s.split(".").join("");
    const m = /^(\d{1,9})(?:\.(\d+))?$/.exec(s);
    if (!m) return null;
    const dec = m[2] || "";
    let c = parseInt((dec + "00").slice(0, 2), 10);
    if (dec.length > 2 && dec[2] >= "5") c += 1;
    return parseInt(m[1], 10) * 100 + c;
  }
  const fl = (a, b) => Math.floor(a / b);
  function puliscEuro(t) { const c = centesimi(t); return c === null ? "" : `${fl(c, 100)}.${p2(c % 100)}`; }
  function puliscNum(t) {
    const c = centesimi(t); if (c === null) return "";
    let s = `${fl(c, 100)}.${p2(c % 100)}`;
    s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s;
  }
  function puliscInt(t) { const s = unaRiga(t, 20); return /^-?\d{1,7}$/.test(s) ? String(parseInt(s, 10)) : ""; }
  function numIt(t, euro) {
    const c = centesimi(t); if (c === null) return "";
    if (euro) return `${fl(c, 100)},${p2(c % 100)} €`;
    let s = `${fl(c, 100)},${p2(c % 100)}`;
    s = s.replace(/0+$/, "").replace(/,$/, "");
    return s;
  }
  const puliscTel = t => unaRiga(unaRiga(t, 40).replace(/[^0-9+ ()\/.\-]/g, ""), 30);
  const MAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
  const puliscMail = t => { const s = unaRiga(t, 120).toLowerCase(); return MAIL_RE.test(s) ? s : ""; };
  /* giorno e mese di una festa che torna ogni anno: «24/6», «24-06», «24.06.» -> «24/06» */
  const puliscGm = t => {
    const m = /^(\d{1,2})[\/.\-](\d{1,2})[.]?$/.exec(unaRiga(t, 20)); if (!m) return "";
    const g = +m[1], me = +m[2];
    return me >= 1 && me <= 12 && g >= 1 && g <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][me - 1] ? `${p2(g)}/${p2(me)}` : "";
  };
  function puliscChecks(v) {
    const out = [];
    if (Array.isArray(v)) for (const x of v) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const t = unaRiga(x.t, 120);
      if (t) out.push({ t, ok: [1, true, "1", "true"].includes(x.ok) ? 1 : 0 });
      if (out.length >= 40) break;
    }
    return out;
  }
  function puliscLog(v) {
    const out = [];
    if (Array.isArray(v)) for (const x of v) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const t = unaRiga(x.t, 300); let d = unaRiga(x.d, 20);
      if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(d)) d = "";
      if (t) out.push({ d, t });
      if (out.length >= 200) break;
    }
    return out;
  }
  function puliscFoto(v, massimo) {
    const out = [];
    if (Array.isArray(v)) for (const x of v) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const data = String(x.data == null ? "" : x.data);
      if (!data.startsWith("data:image/") || !data.includes(",") || data.length > MAX_FOTO_DATA) continue;
      const nome = unaRiga(x.nome, 60).replace(/[^A-Za-z0-9._\- ]/g, "_") || "foto.jpg";
      out.push({ nome, data });
      if (out.length >= (massimo || 3)) break;
    }
    return out;
  }
  function puliscDurata(t) {
    let s = unaRiga(t, 30).toLowerCase().split("−").join("-").split("–").join("-");
    const neg = s.startsWith("-");
    s = s.replace(/^[+\-]+/, "").trim();
    let tot = null, m = /^(\d{1,3}):(\d{1,2})$/.exec(s);
    if (m) { if (+m[2] < 60) tot = +m[1] * 60 + +m[2]; }
    else if ((m = /^(\d{1,3})\s*(?:h|ore|ora|o)\s*(?:(\d{1,2})\s*(?:m|min|minuti)?)?$/.exec(s))) { if (+(m[2] || 0) < 60) tot = +m[1] * 60 + +(m[2] || 0); }
    else if ((m = /^(\d{1,5})\s*(?:m|min|minuti)$/.exec(s))) tot = +m[1];
    else if ((m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(s))) {
      if (m[2] === undefined && +m[1] >= 13) tot = +m[1];
      else { const dec = ((m[2] || "") + "00").slice(0, 2); tot = +m[1] * 60 + fl(+dec * 60 + 50, 100); }
    }
    if (!tot || tot > 99999) return "";
    return String(neg ? -tot : tot);
  }
  function durataIt(v) {
    const s = unaRiga(v, 12);
    if (!/^-?\d{1,6}$/.test(s)) return "";
    const m = parseInt(s, 10), a = Math.abs(m), h = fl(a, 60), mi = a % 60;
    const parti = (h ? [`${h} h`] : []).concat(mi ? [`${mi} min`] : []);
    return (m < 0 ? "-" : "") + (parti.join(" ") || "0 min");
  }
  const saldoIt = m => (m > 0 ? "+" : "") + durataIt(String(m));
  function oreSaldo(righe) {
    let tot = 0;
    for (const r of righe) {
      const d = r.dati || r, v = unaRiga(d.durata, 12);
      if (!/^-?\d{1,6}$/.test(v)) continue;
      const m = parseInt(v, 10);
      if (d.tipo === "Recupero") tot -= Math.abs(m); else if (d.tipo === "Saldo di partenza") tot += m; else tot += Math.abs(m);
    }
    return tot;
  }
  function puliscSpese(v) {
    const out = [];
    if (Array.isArray(v)) for (const x of v) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const e = puliscEuro(x.e);
      if (e === "") continue;
      out.push({ v: unaRiga(x.v, 40) || "Altro", e });
      if (out.length >= 30) break;
    }
    return out;
  }
  const speseCent = sp => (sp || []).reduce((a, x) => a + (centesimi(x.e) || 0), 0);
  function spesePerVoce(sp) {
    const acc = new Map();
    for (const x of sp || []) { const k = x.v || "Altro"; acc.set(k, (acc.get(k) || 0) + (centesimi(x.e) || 0)); }
    return [...acc.keys()].sort((a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }).map(k => [k, acc.get(k)]);
  }
  const PARTICELLE = ["de", "di", "del", "della", "dello", "dei", "degli", "delle", "da", "dal", "dalla", "lo", "la", "le", "li", "van", "von", "mc", "mac", "d'", "dell'", "dall'"];
  function nomeCognome(ordine) {
    const t = unaRiga(ordine, 120).split(" ").filter(Boolean);
    if (t.length <= 1) { const n = t.join(" "); return { cognome: n, nome: "", persona: n }; }
    let i = 1;
    while (i < t.length - 1 && PARTICELLE.includes(t[i - 1].toLowerCase())) i++;
    const cog = t.slice(0, i).join(" "), nom = t.slice(i).join(" ");
    return { cognome: cog, nome: nom, persona: nom + " " + cog };
  }
  const riempiMessaggio = (testo, valori) => String(testo == null ? "" : testo).replace(/\{([a-z_]+)\}/g, (m0, k) => { const v = (valori || {})[k]; return v !== undefined && v !== null && v !== "" ? String(v) : m0; });
  function segnapostoMancanti(testo) {
    const out = [];
    for (const m of String(testo == null ? "" : testo).matchAll(/\{([a-z_]+)\}/g)) if (!out.includes(m[0])) out.push(m[0]);
    return out;
  }
  function numeroWhatsApp(t) {
    let n = String(t == null ? "" : t).replace(/[^0-9+]/g, "");
    if (n.startsWith("00")) n = "+" + n.slice(2);
    if (/^\+\d{8,15}$/.test(n)) return n.slice(1);
    return /^3\d{8,9}$/.test(n) ? "39" + n : "";      /* un numero fisso non ha WhatsApp: si sceglie il contatto a mano */
  }
  function puliscCampo(c, v) {
    const t = c.t;
    if (t === "t" || t === "p" || t === "sede") return unaRiga(v, t !== "t" ? 80 : 120);
    if (t === "a") return testoLungo(v, c.max || 2000);
    if (t === "h") return puliscDurata(v);
    if (t === "x") return puliscSpese(v);
    if (t === "d") return puliscData(v);
    if (t === "o") return puliscOra(v);
    if (t === "n") return puliscNum(v);
    if (t === "e") return puliscEuro(v);
    if (t === "i") return puliscInt(v);
    if (t === "s") { const s = unaRiga(v, 60); return c.opz.includes(s) ? s : (c.default || ""); }
    if (t === "tel") return puliscTel(v);
    if (t === "mail") return puliscMail(v);
    if (t === "gm") return puliscGm(v);
    if (t === "b") return [1, true, "1", "true", "Sì", "si"].includes(v) ? 1 : 0;
    if (t === "c") return puliscChecks(v);
    if (t === "g") return puliscLog(v);
    if (t === "f") return puliscFoto(v, c.max || 3);
    return unaRiga(v, 120);
  }
  function puliscRecord(coll, dati, oggi) {
    const sch = SCHEMA[coll], d = dati && typeof dati === "object" && !Array.isArray(dati) ? dati : {}, out = {};
    for (const c of sch.campi) {
      let v = puliscCampo(c, d[c.k]);
      const vuoto = v === "" || (Array.isArray(v) && !v.length) || v === 0;
      if (vuoto && !(c.k in d) && c.default) v = c.default === "oggi" ? (oggi || "") : c.default;
      out[c.k] = v;
    }
    if (coll === "trasferta" && out.spese && out.spese.length) { const cent = speseCent(out.spese); out.speso = `${fl(cent, 100)}.${p2(cent % 100)}`; }
    return out;
  }
  function valida(coll, dati) {
    const err = [];
    for (const c of SCHEMA[coll].campi) if (c.r && !dati[c.k]) err.push(`Manca: ${c.l.split(" (")[0]}.`);
    if (coll === "trasferta" && dati.partenza && dati.arrivo && dati.arrivo < dati.partenza) err.push("L'ora di rientro è prima di quella di partenza.");
    if (coll === "assenza") {
      const { dal, al, ora_da: da, ora_a: a } = dati;
      if (dal && al && al < dal) err.push("L'ultimo giorno è prima del primo.");
      if (!!da !== !!a) err.push("Per poche ore scrivi sia «dalle ore» sia «alle ore».");
      else if (da && a) {
        if (a <= da) err.push("L'ora di fine è prima di quella di inizio.");
        if (al && al !== dal) err.push("Le poche ore valgono per un giorno solo: lascia vuoto «Al giorno».");
      }
      if (dati.tipo === "Altro" && !dati.altro) err.push("Scrivi quale altro tipo di assenza.");
      if (dati.copertura === "Altra modalità" && !dati.altra_mod) err.push("Scrivi quale altra modalità garantisce il servizio.");
    }
    return err;
  }

  /* ---------------- come si mostrano le righe ---------------- */
  function checksProgresso(voci) { voci = voci || []; return [voci.filter(x => x.ok).length, voci.length]; }
  function assenzaQuando(d) {
    if (d.ora_da && d.ora_a) return `dalle ${d.ora_da} alle ${d.ora_a}`;
    const al = d.al || "";
    if (al && al !== d.dal) return `fino al ${dataIt(al)}`;
    return d.dal ? "giornata intera" : "";
  }
  function mostra(coll, k, d) {
    if (k === "@vuoti_quanti") return vuotiQuanti(d);
    if (k === "@assenza_quando") return assenzaQuando(d);
    const c = SCHEMA[coll].campi.find(x => x.k === k), v = d[k];
    if (!c) return "";
    const t = c.t;
    if (t === "d") return dataIt(v);
    if (t === "e") return v !== "" && v != null ? numIt(v, true) : "";
    if (t === "n") return v !== "" && v != null ? numIt(v) : "";
    if (t === "b") return v ? "Sì" : "No";
    if (t === "c") { const [f, tot] = checksProgresso(v); return tot ? `${f}/${tot}` : ""; }
    if (t === "g") return v && v.length ? String(v.length) : "";
    if (t === "f") return v && v.length ? `${v.length} foto` : "";
    if (t === "h") return durataIt(v);
    if (t === "x") return v && v.length ? `${v.length} ${v.length === 1 ? "voce" : "voci"} · ${euroTesto(speseCent(v))}` : "";
    return String(v == null ? "" : v);
  }
  const unisci = (coll, chiavi, d) => chiavi.map(k => mostra(coll, k, d)).filter(x => x).join(" · ");
  const titolo = (coll, d) => unisci(coll, SCHEMA[coll].titolo_voce, d) || (SCHEMA[coll].una.charAt(0).toUpperCase() + SCHEMA[coll].una.slice(1));
  const sotto = (coll, d) => unisci(coll, SCHEMA[coll].sotto_voce, d);
  function scortaBassa(d) {
    const q = String(d.quantita || "0"), s = String(d.soglia || "0");
    if (!/^-?\d+$/.test(q) || !/^-?\d+$/.test(s)) return false;
    return parseInt(q, 10) <= parseInt(s, 10);
  }
  function cella(coll, k, d) {
    if (k === "@avanzamento") { const [f, tot] = checksProgresso(d.voci); return tot ? `${f} di ${tot}` : ""; }
    if (k === "@problemi") return d.problemi && d.problemi.length ? String(d.problemi.length) : "";
    if (k === "@scorta") return scortaBassa(d) ? "Sotto soglia" : "Ok";
    return mostra(coll, k, d);
  }
  function etichettaColonna(coll, k) {
    if (k === "@vuoti_quanti") return "Quanti";
    if (k === "@avanzamento") return "Fatto";
    if (k === "@problemi") return "Problemi";
    if (k === "@scorta") return "Scorta";
    const c = SCHEMA[coll].campi.find(x => x.k === k);
    return c ? (c.ab || c.l.split(" (")[0]) : k;
  }
  function testoRicerca(coll, d) {
    const parti = [];
    for (const c of SCHEMA[coll].campi) {
      const v = d[c.k], t = c.t;
      if (t === "c" || t === "g") parti.push(...(v || []).map(x => x.t));
      else if (t === "x") parti.push(...(v || []).map(x => x.v));
      else if (t === "f") continue;
      else if (t === "d") { parti.push(dataIt(v)); parti.push(String(v == null ? "" : v)); }
      else parti.push(String(v == null ? "" : v));
    }
    return parti.filter(p => p).join(" ").toLowerCase();
  }
  function corrisponde(coll, d, cerca) {
    const testo = testoRicerca(coll, d), kCodice = coll === "errore" ? chiaveErrore(d.codice) : "";
    return String(cerca == null ? "" : cerca).toLowerCase().split(/\s+/).filter(Boolean).every(t => {
      if (testo.includes(t)) return true;
      const kt = chiaveErrore(t);
      return !!kCodice && kt.length >= 2 && kCodice.includes(kt);          /* «c-2557» trova «C2557» */
    });
  }

  /* ---------------- libretto errori, toner vuoti, spedizioni ---------------- */
  const chiaveErrore = s => String(s == null || s === "" || s === 0 ? "" : s).toUpperCase().replace(/[^0-9A-Z]/g, "");
  function codiciNelTesto(testo) {
    const out = [], re = /(?:^|[^A-Za-z0-9])([A-Za-z]{1,2})[ \t-]?([0-9]{3,5})(?![A-Za-z0-9])/g, t = String(testo == null || testo === "" ? "" : testo);
    let m;
    while ((m = re.exec(t))) { const k = chiaveErrore(m[1] + m[2]); if (!out.includes(k)) out.push(k); }
    return out;
  }
  function erroriTrovati(righe, cerca) {
    const chiave = chiaveErrore(cerca), trovate = [];
    righe.forEach((r, n) => {
      const d = r.dati, k = chiaveErrore(d.codice);
      let rango;
      if (chiave && k === chiave) rango = 0;
      else if (chiave.length >= 3 && k && k.length >= 3 && (k.includes(chiave) || chiave.includes(k))) rango = 1;
      else if (corrisponde("errore", d, cerca)) rango = 2;
      else return;
      trovate.push({ rango, data: d.data || "", n, r });
    });
    trovate.sort((a, b) => {
      if (a.rango !== b.rango) return a.rango - b.rango;
      if (a.data !== b.data) { if (!a.data) return 1; if (!b.data) return -1; return a.data < b.data ? 1 : -1; }
      return a.n - b.n;
    });
    return trovate.map(x => x.r);
  }
  function intPos(v) { const s = String(v == null || v === "" || v === 0 ? "0" : v).trim(); return /^[+-]?\d+$/.test(s) ? Math.max(0, parseInt(s, 10)) : 0; }
  function vuotiQuanti(d) {
    const t = intPos(d.toner), v = intPos(d.vaschette), p = [];
    if (t) p.push(`${t} toner`);
    if (v) p.push(`${v} ${v === 1 ? "vaschetta" : "vaschette"}`);
    return p.join(" · ");
  }
  const tempoVuoti = (d, fine) => (d.data || "") + " " + (d.ora || fine);
  function vuotiConta(cambi, righe) {
    const voci = righe.map(r => r.dati).filter(d => d.data);
    let inizio = "", toner = 0, vasc = 0;
    for (const d of voci) {
      if (d.tipo !== TIPI_VUOTI[1]) continue;
      const k = tempoVuoti(d, "23:59");
      if (!inizio || k > inizio) { inizio = k; toner = intPos(d.toner); vasc = intPos(d.vaschette); }
    }
    for (const c of cambi || []) {
      const t = String(c.colore && c.data_ora ? c.data_ora : "").replace("T", " ").slice(0, 16);
      if (!t || t <= inizio) continue;
      if (c.colore === "Vaschetta") vasc++; else toner++;
    }
    let ultimo = "";
    for (const d of voci) {
      if (d.tipo === TIPI_VUOTI[1]) continue;
      if (tempoVuoti(d, "23:59") > inizio) { toner -= intPos(d.toner); vasc -= intPos(d.vaschette); }
      if (d.data > ultimo) ultimo = d.data;
    }
    return { toner: Math.max(0, toner), vaschette: Math.max(0, vasc), ultimo_ritiro: ultimo, da: inizio.slice(0, 10) };
  }
  function giorniTra(daIso, aIso) {
    const ms = [daIso, aIso].map(x => /^(\d{4})-(\d{2})-(\d{2})/.exec(String(x == null ? "" : x)));
    if (!ms[0] || !ms[1]) return null;
    const t = ms.map(m => { const y = +m[1], mo = +m[2], g = +m[3], dt = new Date(Date.UTC(y, mo - 1, g)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === g && y >= 1900 ? dt.getTime() : null; });
    if (t[0] === null || t[1] === null) return null;
    return Math.round((t[1] - t[0]) / 86400000);
  }
  function spedizioniFerme(righe, oggi, giorni) {
    giorni = giorni == null ? GIORNI_SPEDIZIONE : giorni;
    const out = [];
    for (const r of righe) {
      const d = r.dati;
      if (d.stato !== "Spedito" || !d.data) continue;
      const g = giorniTra(d.data, oggi);
      if (g !== null && g >= giorni) out.push([d.data, r.uid, g, r]);
    }
    out.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
    return out.map(x => [x[3], x[2]]);
  }

  /* ---------------- ordine ---------------- */
  function chiaveNaturale(s) {
    const out = [];
    for (const p of String(s == null ? "" : s).toLowerCase().split(/(\d+)/)) {
      if (p === "") continue;
      out.push(/^\d+$/.test(p) ? [0, parseInt(p, 10), ""] : [1, 0, p]);
    }
    return out;
  }
  function chiaveCampo(coll, d, k) {
    if (k === "@stato_banco") return [STATI_BANCO.includes(d.stato) ? STATI_BANCO.indexOf(d.stato) : 9];
    if (k === "@stato_accesso") return [STATI_ACCESSO.includes(d.stato) ? STATI_ACCESSO.indexOf(d.stato) : 9];
    if (k === "@stanza_naturale") return chiaveNaturale(d.stanza);
    if (k === "@presa_naturale") return chiaveNaturale(d.presa);
    const v = d[k];
    return typeof v === "string" ? [v.toLowerCase()] : [String(v)];
  }
  function cmp(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
      const n = Math.min(a.length, b.length);
      for (let i = 0; i < n; i++) { const r = cmp(a[i], b[i]); if (r) return r; }
      return a.length - b.length;
    }
    return a < b ? -1 : a > b ? 1 : 0;
  }
  function ordina(coll, righe) {
    let out = righe.slice();
    for (const [k, verso] of SCHEMA[coll].ordina.slice().reverse())
      out = out.map((r, i) => [r, i]).sort((x, y) => (cmp(chiaveCampo(coll, x[0].dati, k), chiaveCampo(coll, y[0].dati, k)) * (verso === "desc" ? -1 : 1)) || (x[1] - y[1])).map(x => x[0]);
    return out;
  }

  /* ---------------- calcoli specifici ---------------- */
  function vociDaModello(tipo, modelli) {
    for (const m of modelli || []) if (m.tipo === tipo && m.voci && m.voci.length) return m.voci.map(x => ({ t: x.t, ok: 0 }));
    return (tipo === "Nuovo arrivo" ? VOCI_ARRIVO : VOCI_CESSAZIONE).map(t => ({ t, ok: 0 }));
  }
  function matSposta(d, delta, chi, adesso, nota) {
    const q = parseInt(d.quantita || "0", 10) || 0, nuovo = q + delta;
    if (nuovo < 0) throw new Error(`Ne restano solo ${q}.`);
    const out = Object.assign({}, d);
    out.quantita = String(nuovo);
    const verso = delta > 0 ? `Carico +${delta}` : `Consegna ${delta}`;
    const riga = verso + (chi ? " · " + unaRiga(chi, 80) : "") + (nota ? " · " + unaRiga(nota, 100) : "");
    out.movimenti = (d.movimenti || []).concat([{ d: adesso, t: riga }]);
    return out;
  }
  const bancoProssimo = stato => STATI_BANCO.includes(stato) ? STATI_BANCO[Math.min(STATI_BANCO.indexOf(stato) + 1, STATI_BANCO.length - 1)] : STATI_BANCO[0];
  function bancoImposta(d, nuovo, adesso) {
    if (!STATI_BANCO.includes(nuovo) || nuovo === d.stato) return d;
    const out = Object.assign({}, d);
    out.stato = nuovo;
    out.storico = (d.storico || []).concat([{ d: adesso, t: `${d.stato || "—"} → ${nuovo}` }]);
    if (nuovo === "Consegnato" && !out.data_fine) out.data_fine = adesso.slice(0, 10);
    if (nuovo !== "Consegnato") out.data_fine = "";
    return out;
  }
  const logAggiungi = (lista, testo, adesso) => { const t = unaRiga(testo, 300); return (lista || []).concat(t ? [{ d: adesso, t }] : []); };
  const senzaApparecchio = d => !(d.apparecchio || d.imei);
  function trasferteMese(righe, anno, mese) {
    const pref = `${p4(anno)}-${p2(mese)}-`;
    const voci = righe.filter(r => (r.dati.data || "").startsWith(pref));
    voci.sort((a, b) => cmp([a.dati.data, a.dati.partenza || ""], [b.dati.data, b.dati.partenza || ""]));
    let km10 = 0, cent = 0, n = 0;
    const spese = [];
    for (const r of voci) {
      const d = r.dati;
      if ((d.tipo || "Trasferta") === "Trasferta") n++;
      const c = centesimi(d.km); if (c !== null) km10 += fl(c + 5, 10);
      const s = centesimi(d.speso); if (s !== null) cent += s;
      spese.push(...(d.spese || []));
    }
    return { voci, tot: { n, km10, cent, per_voce: spesePerVoce(spese) } };
  }
  const kmTesto = km10 => km10 % 10 ? `${fl(km10, 10)},${km10 % 10}` : String(fl(km10, 10));
  const euroTesto = cent => `${fl(cent, 100)},${p2(cent % 100)} €`;
  function trasferteRiepilogo(righe) {
    let km10 = 0, cent = 0, n = 0;
    for (const r of righe) {
      const d = r.dati;
      if ((d.tipo || "Trasferta") === "Trasferta") n++;
      const c = centesimi(d.km); if (c !== null) km10 += fl(c + 5, 10);
      const s = centesimi(d.speso); if (s !== null) cent += s;
    }
    return `${n} ${n === 1 ? "trasferta" : "trasferte"} · ${kmTesto(km10)} km · ${euroTesto(cent)}`;
  }
  function riepilogo(coll, righe, extra) {
    const n = righe.length, conta = f => righe.filter(f).length;
    if (coll === "vuoti" && extra && extra.cambi) {
      const c = vuotiConta(extra.cambi, righe);
      return `In ufficio da smaltire: ${c.toner} toner e ${c.vaschette} ${c.vaschette === 1 ? "vaschetta" : "vaschette"}` + (c.ultimo_ritiro ? ` · ultimo ritiro il ${dataIt(c.ultimo_ritiro)}` : "");
    }
    if (coll === "spedizione") {
      const v = conta(r => r.dati.stato === "Spedito"), p = conta(r => r.dati.stato === "Problema");
      return `${n} ${n === 1 ? "spedizione" : "spedizioni"}` + (v ? ` · ${v} in viaggio` : "") + (p ? ` · ${p} con problemi` : "");
    }
    if (coll === "accesso") { const a = conta(r => r.dati.stato === "Richiesto"); return `${n} ${n === 1 ? "richiesta" : "richieste"}` + (a ? ` · ${a} in attesa` : ""); }
    if (coll === "errore") return `${n} ${n === 1 ? "errore" : "errori"} nel libretto`;
    if (coll === "assenza") { const a = conta(r => r.dati.stato === "Da inviare"); return `${n} ${n === 1 ? "richiesta" : "richieste"}` + (a ? ` · ${a} da inviare` : "") + (extra && extra.rimaste ? " · " + extra.rimaste : ""); }
    if (coll === "trasferta") return trasferteRiepilogo(righe);
    if (coll === "banco") return STATI_BANCO.map(s => [conta(r => r.dati.stato === s), s]).filter(x => x[0]).map(x => `${x[0]} ${x[1].toLowerCase()}`).join(" · ") || "Nessun apparato";
    if (coll === "checklist") return `${n} checklist, ${conta(r => { const [f, t] = checksProgresso(r.dati.voci); return f < t; })} da finire`;
    if (coll === "ore") return `${n} ${n === 1 ? "voce" : "voci"} · saldo ${saldoIt(oreSaldo(righe))}`;
    if (coll === "materiale") { const b = conta(r => scortaBassa(r.dati)); return b ? `${n} materiali, ${b} sotto soglia` : `${n} materiali`; }
    if (coll === "linea") return `${n} linee, ${conta(r => senzaApparecchio(r.dati))} senza apparecchio`;
    if (coll === "rete") {
      const g = conta(r => r.dati.stato === "Guasto"), c = conta(r => r.dati.stato === "Da controllare");
      return `${n} apparati` + (g ? ` · ${g} guasti` : "") + (c ? ` · ${c} da controllare` : "");
    }
    return `${n} voci`;
  }
  function filtra(coll, righe, filtri) {
    return righe.filter(r => {
      const d = r.dati; let ok = true;
      for (const [k, v] of Object.entries(filtri || {})) {
        if (!v) continue;
        if (k === "@sotto_soglia") ok = ok && scortaBassa(d);
        else if (k === "@senza_apparecchio") ok = ok && senzaApparecchio(d);
        else ok = ok && String(d[k] == null ? "" : d[k]).toLowerCase() === String(v).toLowerCase();
      }
      return ok;
    });
  }

  /* ---------------- calendario (.ics) ---------------- */
  const icsTesto = t => String(t == null ? "" : t).split("\\").join("\\\\").split(";").join("\\;").split(",").join("\\,").split("\n").join("\\n");
  function icsRiga(s, n) {
    n = n || 60;
    if (s.length <= n) return [s];
    const out = [s.slice(0, n)]; let resto = s.slice(n);
    while (resto) { out.push(" " + resto.slice(0, n - 1)); resto = resto.slice(n - 1); }
    return out;
  }
  function giornoDopo(iso) {
    let a = +iso.slice(0, 4), m = +iso.slice(5, 7), g = +iso.slice(8, 10);
    const giorni = [31, (a % 4 === 0 && (a % 100 !== 0 || a % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    g++;
    if (g > giorni[m - 1]) { g = 1; m++; if (m > 12) { m = 1; a++; } }
    return `${p4(a)}-${p2(m)}-${p2(g)}`;
  }
  function ics(righe, adesso) {
    const stamp = adesso.slice(0, 4) + adesso.slice(5, 7) + adesso.slice(8, 10) + "T" + adesso.slice(11, 13) + adesso.slice(14, 16) + "00";
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Help Desk INAIL//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    for (const r of righe) {
      const d = r.dati;
      if (!d.data) continue;
      const tipo = d.tipo || "Trasferta", dove = d.sede || d.luogo || "";
      let sommario;
      if (tipo === "Trasferta") sommario = "Trasferta" + (dove ? " a " + dove : "");
      else { const q = d.motivo || dove; sommario = "Appuntamento" + (q ? ": " + q : ""); }
      const desc = [d.motivo, d.note].filter(x => x).join(" · ");
      L.push("BEGIN:VEVENT", "UID:" + r.uid + "@helpdesk-inail", "DTSTAMP:" + stamp + "Z");
      const g = d.data.split("-").join("");
      if (d.partenza) {
        const ini = g + "T" + d.partenza.replace(":", "") + "00";
        let fine = d.arrivo && d.arrivo > d.partenza ? d.arrivo : null;
        if (fine === null) { const h = +d.partenza.slice(0, 2) + 1; fine = h <= 23 ? `${p2(h)}:${d.partenza.slice(3)}` : "23:59"; }
        L.push("DTSTART:" + ini, "DTEND:" + g + "T" + fine.replace(":", "") + "00");
      } else L.push("DTSTART;VALUE=DATE:" + g, "DTEND;VALUE=DATE:" + giornoDopo(d.data).split("-").join(""));
      L.push("SUMMARY:" + icsTesto(sommario));
      if (dove || d.luogo) L.push("LOCATION:" + icsTesto([d.luogo, d.sede].filter(x => x).join(" – ")));
      if (desc) L.push("DESCRIPTION:" + icsTesto(desc));
      L.push("END:VEVENT");
    }
    L.push("END:VCALENDAR");
    const out = [];
    for (const s of L) out.push(...icsRiga(s));
    return out.join("\r\n") + "\r\n";
  }

  /* ---------------- archivio (IndexedDB «registri») e scambio col PC ---------------- */
  let A = null;           // {getAll, put, get}
  const attach = adapter => { A = adapter; };
  const nuovoUid = () => "r" + Array.from(crypto.getRandomValues(new Uint8Array(7)), b => p2(b.toString(16))).join("");
  async function lista(coll, conEliminate) {
    return (await A.getAll()).filter(r => r.coll === coll && (conEliminate || !r.eliminata));
  }
  async function salva(coll, dati, uid, modificato, oggi) {
    const rec = { uid: uid || nuovoUid(), coll, dati: puliscRecord(coll, dati, oggi || ""), modificato: modificato || new Date().toISOString(), eliminata: 0 };
    await A.put(rec);
    return rec.uid;
  }
  async function elimina(uid, modificato) {
    const r = await A.get(uid);
    if (r) { r.eliminata = 1; r.modificato = modificato || new Date().toISOString(); await A.put(r); }
  }
  /* da inviare al PC = modificato dopo l'ultimo invio e non ancora toccato dopo l'arrivo dal PC */
  const daInviare = (r, last) => (!last || r.modificato > last) && r.modificato !== r.daPC;
  async function esporta(modo, last) {
    return (await A.getAll()).filter(r => modo === "all" || daInviare(r, last))
      .map(r => ({ uid: r.uid, coll: r.coll, dati: r.dati, modificato: r.modificato, eliminata: r.eliminata ? 1 : 0 }));
  }
  async function conta(last) { return (await A.getAll()).filter(r => daInviare(r, last)).length; }
  /* i record arrivati dal PC si segnano «daPC»: così non rimbalzano indietro nei file «solo le novità» */
  async function importa(items, daPc) {
    const res = { nuovi: 0, aggiornati: 0, gia_presenti: 0, saltati: 0 };
    for (const it of items || []) {
      if (!it || typeof it !== "object") { res.saltati++; continue; }
      const uid = unaRiga(it.uid, 40), coll = it.coll, mod = unaRiga(it.modificato, 40);
      if (!uid || !SCHEMA[coll] || !mod) { res.saltati++; continue; }
      const cur = await A.get(uid);
      if (cur && !(mod > cur.modificato)) { res.gia_presenti++; continue; }
      const rec = { uid, coll, dati: puliscRecord(coll, it.dati, ""), modificato: mod, eliminata: it.eliminata === 1 || it.eliminata === true ? 1 : 0 };
      if (daPc) rec.daPC = mod;
      await A.put(rec);
      res[cur ? "aggiornati" : "nuovi"]++;
    }
    return res;
  }

  /* messaggi di partenza: stessi uid e stessa data sul PC e sul telefono, così non si duplicano */
  async function seminaMessaggi() {
    let n = 0;
    for (const [uid, titolo, testo] of MESSAGGI_BASE) {
      if (!(await A.get(uid))) { await A.put({ uid, coll: "messaggio", dati: puliscRecord("messaggio", { titolo, testo }, ""), modificato: MSG_SEED_DATA, eliminata: 0 }); n++; }
    }
    return n;
  }

  window.REG = {
    SCHEMA, COLL_ORDINE, assenzaQuando, STATI_BANCO, STATI_GIRO, STATI_RETE, VOCI_ARRIVO, VOCI_CESSAZIONE, MESI,
    STATI_PROMEMORIA, STATI_SPEDIZIONE, STATI_ACCESSO, ESITI_ERRORE, TIPI_VUOTI, SOGLIA_VUOTI, GIORNI_SPEDIZIONE, SOSTITUTO_TITOLO,
    unaRiga, testoLungo, puliscData, dataIt, puliscOra, centesimi, puliscEuro, puliscNum, puliscInt, numIt, puliscTel, puliscMail, puliscGm,
    puliscChecks, puliscLog, puliscFoto, puliscCampo, puliscRecord, valida, mostra, titolo, sotto, cella, etichettaColonna, testoRicerca,
    corrisponde, chiaveErrore, codiciNelTesto, erroriTrovati, vuotiQuanti, vuotiConta, giorniTra, spedizioniFerme, chiaveNaturale, ordina, checksProgresso, vociDaModello, scortaBassa, matSposta, bancoProssimo, bancoImposta, logAggiungi,
    senzaApparecchio, trasferteMese, kmTesto, euroTesto, riepilogo, filtra, ics, attach, lista, salva, elimina, esporta, conta, importa, nuovoUid,
    puliscDurata, durataIt, saldoIt, oreSaldo, puliscSpese, speseCent, spesePerVoce, nomeCognome, riempiMessaggio, segnapostoMancanti, numeroWhatsApp, seminaMessaggi, VOCI_SPESA, MESSAGGI_BASE
  };
})();
