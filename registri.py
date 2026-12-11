# -*- coding: utf-8 -*-
"""
Registri: il motore comune di tutte le «liste» della versione 3 (trasferte, banco di lavoro, checklist,
rubrica, linee e SIM, sale riunioni, apparati di rete, prese di rete, magazzino materiali, giro stampanti).

Ogni lista è una «collezione» con i suoi campi (testo, data, ora, euro, scelta, foto...). Le regole di
pulizia e di calcolo stanno qui e, identiche, in docs/registri.js (il test v3/parity_registri.py le
confronta su molti esempi). Qui non c'è nessuna finestra: si può provare anche senza tkinter.

Dati: tabella «registri» (uid, coll, dati, modificato, eliminata). Lo scambio col telefono è un elenco di
{uid, coll, dati, modificato, eliminata}: per ogni uid vince la modifica più recente.
"""
import json
import re
import sqlite3
import uuid

MAX_FOTO_DATA = 700000          # lunghezza massima del testo di una foto (data URL)
MAX_RECORD = 4000               # record massimi per collezione che l'app tiene in considerazione

STATI_BANCO = ["Da configurare", "In corso", "Pronto", "Consegnato"]
STATI_GIRO = ["OK", "Toner basso", "Carta", "Errore", "Altro"]
STATI_RETE = ["Funziona", "Da controllare", "Guasto"]
MEZZI = ["Auto propria", "Auto di servizio", "Treno", "Autobus", "Altro"]
VOCI_SPESA = ["Treno", "Autobus", "Parcheggio", "Pedaggio", "Carburante", "Taxi", "Altro"]
TIPI_ORE = ["Straordinario", "Recupero", "Saldo di partenza"]
ESITI_ERRORE = ["Risolto da me", "Risolto dal tecnico Konica", "Non risolto"]
STATI_SPEDIZIONE = ["Spedito", "Arrivato", "Problema"]
STATI_ACCESSO = ["Richiesto", "Concesso", "Rifiutato", "Revocato"]
TIPI_ACCESSO = ["Cartella condivisa", "SharePoint", "VPN", "Programma", "Posta condivisa", "Altro"]
TIPI_VUOTI = ["Ritiro", "Già in ufficio (partenza)"]
TIPI_ASSENZA = ["Ferie", "Permesso", "Malattia", "Visita medica", "Altro"]
COPERTURE = ["Service Desk e risorsa sostitutiva", "Service Desk", "Risorsa sostitutiva", "Altra modalità"]
STATI_ASSENZA = ["Da inviare", "Inviata", "Approvata", "Rifiutata"]
STATI_PROMEMORIA = ["Da fare", "Fatto"]
SOGLIA_VUOTI = 6                # toner vuoti in ufficio: da qui «Da fare oggi» ti avvisa
GIORNI_SPEDIZIONE = 5           # giorni dopo i quali una spedizione non arrivata compare in «Da fare oggi»
SOSTITUTO_TITOLO = "Istruzioni per chi mi sostituisce"      # la guida che il foglio per il sostituto stampa in fondo

VOCI_ARRIVO = ["Account e posta creati", "PC configurato", "PC consegnato con verbale firmato",
               "Cellulare e SIM consegnati con verbale", "Monitor, tastiera e mouse consegnati",
               "Accessi e permessi richiesti", "Stampante installata", "Telefono Teams attivo",
               "Postazione e stanza segnate nella scheda", "Persona avvisata dei contatti dell'help desk"]
VOCI_CESSAZIONE = ["PC ritirato", "Cellulare e SIM ritirati", "Cuffie e accessori ritirati",
                   "Verbale di restituzione compilato e firmato", "Account e accessi disattivati",
                   "Posta e documenti salvati", "Postazione liberata", "Inventario aggiornato"]

# ------------------------------------------------------------------------------------------------
# Le collezioni. Tipi di campo: t testo, a testo lungo, d data, o ora, n numero, e euro, i intero,
# s scelta, sede, p persona, b sì/no, c elenco spuntabile, g diario, f foto, tel telefono, mail email.
# ------------------------------------------------------------------------------------------------
def _c(k, l, t="t", **kw):
    d = {"k": k, "l": l, "t": t}
    d.update(kw)
    return d


SCHEMA = {
    "promemoria": {
        "titolo": "Promemoria", "una": "promemoria", "icona": "⏰",
        "campi": [_c("testo", "Cosa devo ricordare", "a", r=1, max=400),
                  _c("data", "Giorno", "d", r=1, default="oggi"),
                  _c("ora", "Alle ore (facoltativa: senza ora vale tutta la giornata)", "o", ab="Ora"),
                  _c("stato", "Stato", "s", opz=STATI_PROMEMORIA, default="Da fare", ab="Stato"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["testo"], "sotto_voce": ["data", "ora"],
        "colonne": ["data", "ora", "testo", "stato"],
        "ordina": [("stato", "asc"), ("data", "asc"), ("ora", "asc")],
        "filtri": ["stato"], "persone": False},
    "trasferta": {
        "titolo": "Trasferte e appuntamenti", "una": "voce", "icona": "🚗",
        "campi": [_c("tipo", "Tipo", "s", opz=["Trasferta", "Appuntamento"], default="Trasferta"),
                  _c("data", "Data", "d", r=1, default="oggi"),
                  _c("sede", "Sede", "sede"),
                  _c("luogo", "Luogo / indirizzo", "t"),
                  _c("partenza", "Partenza (ora)", "o", ab="Partenza"),
                  _c("arrivo", "Rientro (ora)", "o", ab="Rientro"),
                  _c("mezzo", "Mezzo usato", "s", opz=MEZZI, default="Auto propria", ab="Mezzo"),
                  _c("km", "Km percorsi", "n", ab="Km"),
                  _c("spese", "Spese (treno, parcheggio, pedaggio…): ogni voce con il suo importo", "x"),
                  _c("speso", "Importo speso per il rimborso (€): se scrivi le spese qui sopra si calcola da solo", "e", ab="Speso"),
                  _c("motivo", "Motivo", "t"),
                  _c("note", "Note", "a"),
                  _c("scontrino", "Foto dello scontrino (facoltativa)", "f", max=3)],
        "titolo_voce": ["data", "sede", "luogo"], "sotto_voce": ["motivo"],
        "colonne": ["data", "tipo", "sede", "partenza", "arrivo", "mezzo", "km", "speso", "motivo"],
        "ordina": [("data", "desc"), ("partenza", "desc")],
        "filtri": ["tipo", "sede"], "persone": False},
    "banco": {
        "titolo": "Banco di lavoro (PC e cellulari)", "una": "apparato", "icona": "🛠",
        "campi": [_c("tipo", "Che cos'è", "s", opz=["PC", "Cellulare", "Altro"], default="PC"),
                  _c("modello", "Modello", "t"),
                  _c("seriale", "Seriale / IMEI", "t"),
                  _c("persona", "Per chi è", "p"),
                  _c("stato", "Stato", "s", opz=STATI_BANCO, default="Da configurare"),
                  _c("data_in", "Arrivato il", "d", default="oggi"),
                  _c("data_fine", "Consegnato il", "d"),
                  _c("ticket", "Ticket (INC…)", "t"),
                  _c("note", "Note", "a"),
                  _c("storico", "Cosa è successo", "g")],
        "titolo_voce": ["persona", "modello"], "sotto_voce": ["tipo", "seriale"],
        "colonne": ["persona", "tipo", "modello", "seriale", "stato", "data_in"],
        "ordina": [("@stato_banco", "asc"), ("persona", "asc"), ("modello", "asc")],
        "filtri": ["stato", "tipo"], "persone": True},
    "checklist": {
        "titolo": "Checklist nuovo arrivo / cessazione", "una": "checklist", "icona": "☑",
        "campi": [_c("tipo", "Tipo", "s", opz=["Nuovo arrivo", "Cessazione"], default="Nuovo arrivo"),
                  _c("persona", "Persona", "p", r=1),
                  _c("data", "Data", "d", default="oggi"),
                  _c("voci", "Da fare", "c"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["persona"], "sotto_voce": ["tipo", "data"],
        "colonne": ["persona", "tipo", "data", "@avanzamento"],
        "ordina": [("persona", "asc"), ("data", "desc")],
        "filtri": ["tipo"], "persone": True},
    "rubrica": {
        "titolo": "Rubrica per sede", "una": "contatto", "icona": "📒",
        "campi": [_c("nome", "Nome", "t", r=1),
                  _c("ruolo", "Chi è", "s", opz=["Tecnico Konica", "Referente locale", "Assistenza", "Fornitore", "Altro"],
                     default="Referente locale"),
                  _c("sede", "Sede", "sede"),
                  _c("telefono", "Telefono", "tel"),
                  _c("cellulare", "Cellulare", "tel"),
                  _c("email", "Email", "mail"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["nome"], "sotto_voce": ["ruolo", "sede"],
        "colonne": ["nome", "ruolo", "sede", "telefono", "cellulare", "email"],
        "ordina": [("nome", "asc")],
        "filtri": ["sede", "ruolo"], "persone": True},
    "linea": {
        "titolo": "Linee e SIM", "una": "linea", "icona": "📶",
        "campi": [_c("numero", "Numero di telefono", "tel", r=1),
                  _c("operatore", "Operatore", "t"),
                  _c("sim", "SIM (numero seriale)", "t"),
                  _c("persona", "Di chi è", "p"),
                  _c("apparecchio", "Su quale apparecchio", "t"),
                  _c("imei", "IMEI", "t"),
                  _c("sede", "Sede", "sede"),
                  _c("stato", "Stato", "s", opz=["Attiva", "Sospesa", "Cessata"], default="Attiva"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["numero", "persona"], "sotto_voce": ["operatore", "sede"],
        "colonne": ["numero", "persona", "operatore", "sim", "apparecchio", "sede", "stato"],
        "ordina": [("persona", "asc"), ("numero", "asc")],
        "filtri": ["sede", "stato", "@senza_apparecchio"], "persone": True},
    "sala": {
        "titolo": "Sale riunioni", "una": "sala", "icona": "🎦",
        "campi": [_c("nome", "Nome della sala", "t", r=1),
                  _c("sede", "Sede", "sede"),
                  _c("piano", "Piano", "t"),
                  _c("capienza", "Posti", "i"),
                  _c("dotazione", "Cosa c'è (schermo, videocamera, microfoni…)", "a"),
                  _c("accensione", "Come si accende tutto", "a"),
                  _c("problemi", "Problemi avuti", "g"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["nome"], "sotto_voce": ["sede", "piano"],
        "colonne": ["nome", "sede", "piano", "capienza", "@problemi"],
        "ordina": [("sede", "asc"), ("nome", "asc")],
        "filtri": ["sede"], "persone": False},
    "rete": {
        "titolo": "Apparati di rete e proiettori", "una": "apparato", "icona": "📡",
        "campi": [_c("tipo", "Tipo", "s", opz=["Switch", "Access point", "UPS", "Proiettore", "Altro"], default="Switch"),
                  _c("nome", "Nome / etichetta", "t", r=1),
                  _c("modello", "Modello", "t"),
                  _c("seriale", "Numero di serie", "t"),
                  _c("sede", "Sede", "sede"),
                  _c("piano", "Piano", "t"),
                  _c("stanza", "Stanza", "t"),
                  _c("ip", "Indirizzo IP", "t"),
                  _c("stato", "Stato", "s", opz=STATI_RETE, default="Funziona"),
                  _c("note", "Note", "a"),
                  _c("foto", "Foto", "f", max=3)],
        "titolo_voce": ["nome"], "sotto_voce": ["tipo", "sede", "piano", "stanza"],
        "colonne": ["nome", "tipo", "modello", "seriale", "sede", "piano", "stanza", "stato"],
        "ordina": [("sede", "asc"), ("tipo", "asc"), ("nome", "asc")],
        "filtri": ["tipo", "sede", "stato"], "persone": False},
    "presa": {
        "titolo": "Prese di rete e porte dello switch", "una": "presa", "icona": "🔌",
        "campi": [_c("sede", "Sede", "sede"),
                  _c("stanza", "Stanza", "t", r=1),
                  _c("presa", "Presa (numero scritto sulla placca)", "t", r=1),
                  _c("switch", "Switch / armadio", "t"),
                  _c("porta", "Porta dello switch", "t"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["stanza", "presa"], "sotto_voce": ["switch", "porta"],
        "colonne": ["sede", "stanza", "presa", "switch", "porta", "note"],
        "ordina": [("sede", "asc"), ("@stanza_naturale", "asc"), ("@presa_naturale", "asc")],
        "filtri": ["sede"], "persone": False},
    "materiale": {
        "titolo": "Magazzino piccoli materiali", "una": "materiale", "icona": "📦",
        "campi": [_c("nome", "Materiale", "t", r=1),
                  _c("categoria", "Tipo (mouse, tastiera, cavo…)", "t"),
                  _c("quantita", "Quanti ce ne sono", "i", default="0"),
                  _c("soglia", "Avvisami quando ne restano", "i", default="1"),
                  _c("note", "Note", "a"),
                  _c("movimenti", "Entrate e consegne", "g")],
        "titolo_voce": ["nome"], "sotto_voce": ["categoria"],
        "colonne": ["nome", "categoria", "quantita", "soglia", "@scorta"],
        "ordina": [("categoria", "asc"), ("nome", "asc")],
        "filtri": ["@sotto_soglia"], "persone": False},
    "ore": {
        "titolo": "Saldo ore (straordinari e recuperi)", "una": "voce", "icona": "⏱",
        "campi": [_c("tipo", "Che cos'è", "s", opz=TIPI_ORE, default="Straordinario"),
                  _c("data", "Data", "d", r=1, default="oggi"),
                  _c("durata", "Quanto tempo (per esempio 1:30, 2h, 45 min; un numero solo: fino a 12 sono ore, da 13 in su minuti)", "h", r=1, ab="Tempo"),
                  _c("motivo", "Motivo", "t"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["data", "tipo"], "sotto_voce": ["durata", "motivo"],
        "colonne": ["data", "tipo", "durata", "motivo"],
        "ordina": [("data", "desc")], "filtri": ["tipo"], "persone": False},
    "messaggio": {
        "titolo": "Messaggi pronti per i colleghi", "una": "messaggio", "icona": "✉",
        "campi": [_c("titolo", "Titolo", "t", r=1),
                  _c("testo", "Testo (puoi usare {nome}, {persona}, {inc}, {oggi}, {ora}, {sede}, {firma})", "a", r=1, max=1500)],
        "titolo_voce": ["titolo"], "sotto_voce": [],
        "colonne": ["titolo", "testo"], "ordina": [("titolo", "asc")], "filtri": [], "persone": False},
    "guida": {
        "titolo": "Guide da girare ai colleghi", "una": "guida", "icona": "📘",
        "campi": [_c("titolo", "Titolo", "t", r=1),
                  _c("testo", "Istruzioni passo per passo", "a", r=1, max=6000),
                  _c("foto", "Immagini (screenshot)", "f", max=6)],
        "titolo_voce": ["titolo"], "sotto_voce": [],
        "colonne": ["titolo", "testo"], "ordina": [("titolo", "asc")], "filtri": [], "persone": False},
    "errore": {
        "titolo": "Libretto errori delle stampanti", "una": "errore", "icona": "📖",
        "campi": [_c("codice", "Codice errore (per esempio C2557)", "t", r=1, ab="Codice"),
                  _c("modello", "Modello (per esempio bizhub C360i)", "t"),
                  _c("significato", "Cosa vuol dire", "a"),
                  _c("soluzione", "Come l'ho risolto", "a", ab="Soluzione"),
                  _c("esito", "Com'è andata", "s", opz=ESITI_ERRORE, default="Risolto da me", ab="Esito"),
                  _c("data", "Quando", "d", default="oggi"),
                  _c("stampante", "Su quale stampante (nome o seriale)", "t"),
                  _c("ticket", "Ticket (INC…)", "t"),
                  _c("foto", "Foto", "f", max=4),
                  _c("note", "Note", "a")],
        "titolo_voce": ["codice", "modello"], "sotto_voce": ["esito", "data"],
        "colonne": ["codice", "modello", "data", "esito", "soluzione"],
        "ordina": [("codice", "asc"), ("data", "desc")], "filtri": ["esito"], "persone": False},
    "vuoti": {
        "titolo": "Toner vuoti da smaltire", "una": "ritiro", "icona": "♻",
        "campi": [_c("tipo", "Che cos'è", "s", opz=TIPI_VUOTI, default="Ritiro"),
                  _c("data", "Data", "d", r=1, default="oggi"),
                  _c("ora", "Ora (facoltativa: senza ora vale tutta la giornata)", "o", ab="Ora"),
                  _c("toner", "Quanti toner vuoti", "i", default="0", ab="Toner"),
                  _c("vaschette", "Quante vaschette di recupero", "i", default="0", ab="Vaschette"),
                  _c("chi", "Chi li ha ritirati (ditta, tecnico…)", "t", ab="Chi"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["data", "tipo"], "sotto_voce": ["@vuoti_quanti", "chi"],
        "colonne": ["data", "tipo", "toner", "vaschette", "chi"],
        "ordina": [("data", "desc"), ("ora", "desc")], "filtri": ["tipo"], "persone": False},
    "spedizione": {
        "titolo": "Spedizioni tra sedi", "una": "spedizione", "icona": "🚚",
        "campi": [_c("data", "Spedita il", "d", r=1, default="oggi"),
                  _c("da", "Da (sede)", "sede"),
                  _c("a", "A (sede)", "sede", r=1),
                  _c("cosa", "Cosa ho spedito (toner, PC, telefoni… e quanti)", "a", r=1),
                  _c("corriere", "Corriere", "t"),
                  _c("tracking", "Numero di tracciamento", "t", ab="Tracking"),
                  _c("destinatario", "Chi la riceve", "t"),
                  _c("stato", "Stato", "s", opz=STATI_SPEDIZIONE, default="Spedito"),
                  _c("arrivo", "Arrivata il", "d"),
                  _c("ticket", "Ticket (INC…)", "t"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["data", "a"], "sotto_voce": ["stato", "corriere"],
        "colonne": ["data", "da", "a", "cosa", "corriere", "tracking", "stato", "arrivo"],
        "ordina": [("data", "desc")], "filtri": ["stato", "a"], "persone": False},
    "accesso": {
        "titolo": "Accessi e abilitazioni", "una": "richiesta", "icona": "🔑",
        "campi": [_c("persona", "Per chi è (cognome e nome)", "p", r=1),
                  _c("tipo", "Che cosa", "s", opz=TIPI_ACCESSO, default="Cartella condivisa"),
                  _c("risorsa", "Quale (nome della cartella, del sito, del programma…)", "t", r=1),
                  _c("data", "Richiesta il", "d", r=1, default="oggi"),
                  _c("richiedente", "Chi l'ha chiesta (responsabile, ufficio…)", "t", ab="Chiesta da"),
                  _c("approvatore", "Chi la approva", "t", ab="Approva"),
                  _c("stato", "Stato", "s", opz=STATI_ACCESSO, default="Richiesto"),
                  _c("chiusa", "Concessa, rifiutata o revocata il", "d", ab="Chiusa il"),
                  _c("ticket", "Ticket (INC…)", "t"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["persona", "risorsa"], "sotto_voce": ["tipo", "stato"],
        "colonne": ["persona", "tipo", "risorsa", "data", "richiedente", "approvatore", "stato", "chiusa"],
        "ordina": [("@stato_accesso", "asc"), ("data", "desc"), ("persona", "asc")],
        "filtri": ["stato", "tipo"], "persone": True},
    "assenza": {
        "titolo": "Ferie e permessi", "una": "richiesta", "icona": "🏖",
        "campi": [_c("tipo", "Che cosa chiedi", "s", opz=TIPI_ASSENZA, default="Ferie", ab="Tipo"),
                  _c("altro", "Se hai scelto «Altro», scrivi quale", "t"),
                  _c("dal", "Dal giorno", "d", r=1, default="oggi", ab="Dal"),
                  _c("al", "Al giorno (lascia vuoto se è un giorno solo)", "d", ab="Al"),
                  _c("ora_da", "Dalle ore (solo se esci per poche ore)", "o", ab="Dalle"),
                  _c("ora_a", "Alle ore (solo se esci per poche ore)", "o", ab="Alle"),
                  _c("copertura", "Chi garantisce il servizio", "s", opz=COPERTURE, default="Service Desk e risorsa sostitutiva", ab="Servizio"),
                  _c("sostituto", "Risorsa sostitutiva (nome, telefono, email)", "t"),
                  _c("altra_mod", "Se hai scelto «Altra modalità», scrivi quale", "t"),
                  _c("note", "Note", "a", max=400),
                  _c("stato", "A che punto è", "s", opz=STATI_ASSENZA, default="Da inviare", ab="Stato")],
        "titolo_voce": ["dal", "tipo"], "sotto_voce": ["@assenza_quando"],
        "colonne": ["dal", "al", "tipo", "ora_da", "ora_a", "copertura", "stato"],
        "ordina": [("dal", "desc")], "filtri": ["tipo", "stato"], "persone": False},
    "mio_modulo": {
        "titolo": "I miei dati per i moduli", "una": "scheda", "icona": "🪪", "nascosta": True,
        "campi": [_c("cognome", "Cognome", "t"),
                  _c("nome", "Nome", "t"),
                  _c("telefono", "Telefono", "tel"),
                  _c("sostituto", "Chi ti sostituisce di solito (nome, telefono, email)", "t"),
                  _c("mail_a", "A chi mando i moduli (indirizzo email)", "mail"),
                  _c("ferie_annue", "Giorni di ferie all'anno", "n"),
                  _c("permessi_ore", "Ore di permesso all'anno", "n"),
                  _c("patrono", "Festa del santo patrono della sede (giorno/mese)", "gm", default="24/06"),
                  _c("firma", "Firma", "f", max=1)],
        "titolo_voce": ["cognome", "nome"], "sotto_voce": [], "colonne": ["cognome", "nome"],
        "ordina": [("cognome", "asc")], "filtri": [], "persone": False},
    "giro": {
        "titolo": "Giro delle stampanti", "una": "controllo", "icona": "🖨", "nascosta": True,
        "campi": [_c("stampante", "Stampante (uid)", "t", r=1),
                  _c("quando", "Quando (aaaa-mm-gg hh:mm)", "t"),
                  _c("stato", "Com'è", "s", opz=STATI_GIRO, default="OK"),
                  _c("errore", "Che errore dà", "a"),
                  _c("foto", "Foto", "f", max=3),
                  _c("ticket", "Ticket aperto (INC…)", "t"),
                  _c("ticket_ora", "Ticket aperto il (aaaa-mm-gg hh:mm)", "t"),
                  _c("note", "Note", "a")],
        "titolo_voce": ["stato"], "sotto_voce": ["errore"],
        "colonne": ["quando", "stato", "errore", "ticket"],
        "ordina": [("quando", "desc")], "filtri": [], "persone": False},
    "modello_cl": {
        "titolo": "Modello checklist", "una": "modello", "icona": "☑", "nascosta": True,
        "campi": [_c("tipo", "Tipo", "s", opz=["Nuovo arrivo", "Cessazione"], default="Nuovo arrivo"),
                  _c("voci", "Voci", "c")],
        "titolo_voce": ["tipo"], "sotto_voce": [], "colonne": ["tipo"], "ordina": [("tipo", "asc")],
        "filtri": [], "persone": False},
}

COLL_ORDINE = ["promemoria", "assenza", "trasferta", "banco", "checklist", "rubrica", "linea", "sala", "rete", "presa", "materiale", "ore", "messaggio", "guida",
              "errore", "vuoti", "spedizione", "accesso"]


# ------------------------------------------------------------------------------------------------
# Pulizia dei valori (stesse regole in registri.js)
# ------------------------------------------------------------------------------------------------
def una_riga(t, n=120):
    return " ".join(str("" if t is None else t).split())[:n]


def testo_lungo(t, n=2000):
    s = str("" if t is None else t).replace("\r\n", "\n").replace("\r", "\n")
    righe = [" ".join(r.split()) for r in s.split("\n")]
    while righe and not righe[0]:
        righe.pop(0)
    while righe and not righe[-1]:
        righe.pop()
    out = []
    for r in righe:
        if r or (out and out[-1]):
            out.append(r)
    return "\n".join(out)[:n]


def _valida_data(a, m, g):
    if not (1 <= m <= 12 and 1 <= g <= 31 and 1900 <= a <= 2200):
        return ""
    giorni = [31, 29 if (a % 4 == 0 and (a % 100 != 0 or a % 400 == 0)) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    if g > giorni[m - 1]:
        return ""
    return "%04d-%02d-%02d" % (a, m, g)


def pulisci_data(t):
    """«27/11/2026», «27-11-26», «27.11.2026» o «2026-11-27» -> «2026-11-27»; altrimenti vuoto."""
    s = una_riga(t, 40)
    if not s:
        return ""
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$", s)
    if m:
        return _valida_data(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = re.match(r"^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$", s)
    if not m:
        return ""
    a = int(m.group(3))
    if len(m.group(3)) == 2:
        a = 1900 + a if a >= 69 else 2000 + a
    return _valida_data(a, int(m.group(2)), int(m.group(1)))


def data_it(iso):
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", iso or "")
    return "%s/%s/%s" % (m.group(3), m.group(2), m.group(1)) if m else (iso or "")


def pulisci_ora(t):
    """«9:30», «9.30», «0930», «930» -> «09:30»; altrimenti vuoto."""
    s = una_riga(t, 20)
    if not s:
        return ""
    m = re.match(r"^(\d{1,2})[:.,hH](\d{2})$", s) or re.match(r"^(\d{1,2})(\d{2})$", s)
    if not m:
        return ""
    h, mi = int(m.group(1)), int(m.group(2))
    return "%02d:%02d" % (h, mi) if h <= 23 and mi <= 59 else ""


def centesimi(t):
    """Testo -> centesimi (intero) senza numeri decimali di mezzo; None se non è un numero >= 0.
    Accetta «12», «12,5», «12.50», «1.234,56», «€ 3», «3 €»."""
    s = una_riga(t, 40).replace("€", "").replace(" ", "")
    if not s:
        return None
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    elif s.count(".") > 1:
        s = s.replace(".", "")
    m = re.match(r"^(\d{1,9})(?:\.(\d+))?$", s)
    if not m:
        return None
    intero = int(m.group(1))
    dec = m.group(2) or ""
    c = int((dec + "00")[:2])
    if len(dec) > 2 and dec[2] >= "5":
        c += 1
    return intero * 100 + c


def pulisci_euro(t):
    c = centesimi(t)
    return "" if c is None else "%d.%02d" % (c // 100, c % 100)


def pulisci_num(t):
    """Numero con al massimo due decimali, senza zeri inutili: «45», «45.5»."""
    c = centesimi(t)
    if c is None:
        return ""
    s = "%d.%02d" % (c // 100, c % 100)
    s = s.rstrip("0").rstrip(".") if "." in s else s
    return s


def pulisci_int(t):
    s = una_riga(t, 20)
    if not re.match(r"^-?\d{1,7}$", s):
        return ""
    return str(int(s))


def num_it(t, euro=False):
    """«45.5» -> «45,5»; con euro=True -> «12,50 €»."""
    c = centesimi(t)
    if c is None:
        return ""
    if euro:
        return "%d,%02d €" % (c // 100, c % 100)
    s = "%d,%02d" % (c // 100, c % 100)
    return s.rstrip("0").rstrip(",") if "," in s else s


def pulisci_tel(t):
    s = re.sub(r"[^0-9+ ()/.\-]", "", una_riga(t, 40))
    return una_riga(s, 30)


MAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")


def pulisci_mail(t):
    s = una_riga(t, 120).lower()
    return s if MAIL_RE.match(s) else ""


def pulisci_gm(t):
    """Giorno e mese di una festa che torna ogni anno: «24/6», «24-06», «24.06.» -> «24/06»; altrimenti vuoto."""
    m = re.match(r"^(\d{1,2})[/.\-](\d{1,2})[.]?$", una_riga(t, 20))
    if not m:
        return ""
    g, me = int(m.group(1)), int(m.group(2))
    if not (1 <= me <= 12 and 1 <= g <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][me - 1]):
        return ""
    return "%02d/%02d" % (g, me)


def pulisci_checks(v):
    out = []
    if isinstance(v, list):
        for x in v:
            if not isinstance(x, dict):
                continue
            t = una_riga(x.get("t"), 120)
            if t:
                out.append({"t": t, "ok": 1 if x.get("ok") in (1, True, "1", "true") else 0})
            if len(out) >= 40:
                break
    return out


def pulisci_log(v):
    out = []
    if isinstance(v, list):
        for x in v:
            if not isinstance(x, dict):
                continue
            t = una_riga(x.get("t"), 300)
            d = una_riga(x.get("d"), 20)
            if not re.match(r"^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$", d):
                d = ""
            if t:
                out.append({"d": d, "t": t})
            if len(out) >= 200:
                break
    return out


def pulisci_foto(v, massimo=3):
    out = []
    if isinstance(v, list):
        for x in v:
            if not isinstance(x, dict):
                continue
            data = str(x.get("data") or "")
            if not data.startswith("data:image/") or "," not in data or len(data) > MAX_FOTO_DATA:
                continue
            nome = re.sub(r"[^A-Za-z0-9._\- ]", "_", una_riga(x.get("nome"), 60)) or "foto.jpg"
            out.append({"nome": nome, "data": data})
            if len(out) >= massimo:
                break
    return out


def pulisci_durata(t):
    """«1:30», «1h30», «2 ore», «45 min», «1,5» (ore) -> minuti come testo («90», «120», «45»); «-2:00» = negativo.
    Vuoto se non si capisce o se è zero."""
    s = una_riga(t, 30).lower().replace("−", "-").replace("–", "-")
    neg = s.startswith("-")
    s = s.lstrip("+-").strip()
    tot = None
    m = re.match(r"^(\d{1,3}):(\d{1,2})$", s)
    if m:
        if int(m.group(2)) < 60:
            tot = int(m.group(1)) * 60 + int(m.group(2))
    else:
        m = re.match(r"^(\d{1,3})\s*(?:h|ore|ora|o)\s*(?:(\d{1,2})\s*(?:m|min|minuti)?)?$", s)
        if m:
            if int(m.group(2) or 0) < 60:
                tot = int(m.group(1)) * 60 + int(m.group(2) or 0)
        else:
            m = re.match(r"^(\d{1,5})\s*(?:m|min|minuti)$", s)
            if m:
                tot = int(m.group(1))
            else:
                m = re.match(r"^(\d{1,3})(?:[.,](\d{1,2}))?$", s)
                if m:
                    if m.group(2) is None and int(m.group(1)) >= 13:
                        tot = int(m.group(1))        # un numero intero da 13 in su senza unità = minuti («45»); fino a 12 = ore
                    else:
                        dec = ((m.group(2) or "") + "00")[:2]
                        tot = int(m.group(1)) * 60 + (int(dec) * 60 + 50) // 100
    if not tot or tot > 99999:
        return ""
    return str(-tot if neg else tot)


def durata_it(v):
    """Minuti -> «1 h 30 min», «2 h», «45 min», «-1 h»; vuoto se non è un numero."""
    s = una_riga(v, 12)
    if not re.match(r"^-?\d{1,6}$", s):
        return ""
    m = int(s)
    h, mi = divmod(abs(m), 60)
    parti = (["%d h" % h] if h else []) + (["%d min" % mi] if mi else [])
    return ("-" if m < 0 else "") + (" ".join(parti) or "0 min")


def saldo_it(m):
    """Saldo in minuti -> «+3 h 30 min», «-1 h», «0 min»."""
    return ("+" if m > 0 else "") + durata_it(str(m))


def ore_saldo(righe):
    """Saldo in minuti: straordinari in più, recuperi in meno, «Saldo di partenza» col suo segno."""
    tot = 0
    for r in righe:
        d = r["dati"] if "dati" in r else r
        v = una_riga(d.get("durata"), 12)
        if not re.match(r"^-?\d{1,6}$", v):
            continue
        m = int(v)
        if d.get("tipo") == "Recupero":
            tot -= abs(m)
        elif d.get("tipo") == "Saldo di partenza":
            tot += m
        else:
            tot += abs(m)
    return tot


def pulisci_spese(v):
    """Elenco di {v: voce, e: importo «12.50»}: le righe senza importo valido si scartano."""
    out = []
    if isinstance(v, list):
        for x in v:
            if not isinstance(x, dict):
                continue
            e = pulisci_euro(x.get("e"))
            if e == "":
                continue
            out.append({"v": una_riga(x.get("v"), 40) or "Altro", "e": e})
            if len(out) >= 30:
                break
    return out


def spese_cent(spese):
    return sum(centesimi(x.get("e")) or 0 for x in (spese or []))


def spese_per_voce(spese):
    """[[voce, centesimi], ...] in ordine alfabetico di voce."""
    acc = {}
    for x in spese or []:
        k = x.get("v") or "Altro"
        acc[k] = acc.get(k, 0) + (centesimi(x.get("e")) or 0)
    return [[k, acc[k]] for k in sorted(acc, key=lambda z: z.lower())]


PARTICELLE = ["de", "di", "del", "della", "dello", "dei", "degli", "delle", "da", "dal", "dalla", "lo", "la", "le",
              "li", "van", "von", "mc", "mac", "d'", "dell'", "dall'"]


def nome_cognome(ordine):
    """«Rossi Mario» -> {cognome: Rossi, nome: Mario, persona: «Mario Rossi»}; «De Luca Anna» -> cognome «De Luca»."""
    t = una_riga(ordine, 120).split(" ")
    t = [x for x in t if x]
    if len(t) <= 1:
        n = " ".join(t)
        return {"cognome": n, "nome": "", "persona": n}
    i = 1
    while i < len(t) - 1 and t[i - 1].lower() in PARTICELLE:
        i += 1
    cog, nom = " ".join(t[:i]), " ".join(t[i:])
    return {"cognome": cog, "nome": nom, "persona": nom + " " + cog}


def riempi_messaggio(testo, valori):
    """Sostituisce {nome}, {inc}... con i valori dati; quello che manca resta com'è (si vede e si completa a mano)."""
    def sost(m):
        v = (valori or {}).get(m.group(1))
        return str(v) if v not in (None, "") else m.group(0)
    return re.sub(r"\{([a-z_]+)\}", sost, str(testo or ""))


def numero_whatsapp(t):
    """Numero per il collegamento wa.me: con prefisso internazionale (+39…), oppure un cellulare italiano (3…) a cui si mette 39.
    Un numero fisso non ha WhatsApp: restituisce «» e si sceglie il contatto a mano."""
    n = re.sub(r"[^0-9+]", "", str(t or ""))
    if n.startswith("00"):
        n = "+" + n[2:]
    if re.fullmatch(r"\+\d{8,15}", n):
        return n[1:]
    return "39" + n if re.fullmatch(r"3\d{8,9}", n) else ""


def segnaposto_mancanti(testo):
    out = []
    for m in re.finditer(r"\{([a-z_]+)\}", str(testo or "")):
        if m.group(0) not in out:
            out.append(m.group(0))
    return out


SALUTO = "Buongiorno {nome},"
CHIUSURA = "Cordiali saluti,\n{firma}\nHelp Desk"
MESSAGGI_BASE = [
    ("seed-msg-01", "PC pronto da ritirare",
     SALUTO + "\nil tuo PC è pronto: puoi passare a ritirarlo quando vuoi.\n\n" + CHIUSURA),
    ("seed-msg-02", "Cellulare pronto da ritirare",
     SALUTO + "\nil tuo cellulare è pronto: puoi passare a ritirarlo quando vuoi. Porta con te un documento per la firma del verbale.\n\n" + CHIUSURA),
    ("seed-msg-03", "Sono passato ma non c'eri",
     SALUTO + "\nsono passato oggi alle {ora} per risolvere il problema, ma non ti ho trovato. Dimmi quando ti è comodo e ripasso volentieri.\n\n" + CHIUSURA),
    ("seed-msg-04", "Ho chiuso il ticket",
     SALUTO + "\nho chiuso il ticket {inc}: il problema risulta risolto. Se dovesse ripresentarsi, rispondi pure a questo messaggio.\n\n" + CHIUSURA),
    ("seed-msg-05", "Passo da te per l'intervento",
     SALUTO + "\npasso da te {oggi} per l'intervento sul tuo PC. Ti va bene? Se preferisci un altro orario, dimmelo pure.\n\n" + CHIUSURA),
    ("seed-msg-06", "Serve riavviare il PC",
     SALUTO + "\nper completare l'intervento serve riavviare il PC. Puoi farlo appena possibile? Grazie.\n\n" + CHIUSURA),
    ("seed-msg-07", "Mi servono più informazioni",
     SALUTO + "\nper procedere con la richiesta {inc} mi servono alcune informazioni: (scrivi qui cosa ti serve). Grazie per la collaborazione.\n\n" + CHIUSURA),
    ("seed-msg-08", "Sostituzione dell'apparecchio",
     SALUTO + "\ndobbiamo sostituire il tuo apparecchio. Quando puoi passare da me? Porta anche gli accessori (caricabatterie, mouse e cavi).\n\n" + CHIUSURA),
]
MSG_SEED_DATA = "2026-11-28T00:00:00.000Z"


def semina_messaggi(conn):
    """Mette i messaggi di partenza (con uid fissi, uguali su PC e telefono) se non ci sono ancora."""
    n = 0
    for uid, titolo, testo in MESSAGGI_BASE:
        if prendi(conn, uid) is None:
            salva(conn, "messaggio", {"titolo": titolo, "testo": testo}, uid, MSG_SEED_DATA, "")
            n += 1
    return n


def oggi_default(oggi):
    return oggi


def pulisci_campo(c, v, oggi=""):
    t = c["t"]
    if t == "t" or t == "p" or t == "sede":
        return una_riga(v, 80 if t != "t" else 120)
    if t == "a":
        return testo_lungo(v, c.get("max", 2000))
    if t == "h":
        return pulisci_durata(v)
    if t == "x":
        return pulisci_spese(v)
    if t == "d":
        return pulisci_data(v)
    if t == "o":
        return pulisci_ora(v)
    if t == "n":
        return pulisci_num(v)
    if t == "e":
        return pulisci_euro(v)
    if t == "i":
        return pulisci_int(v)
    if t == "s":
        s = una_riga(v, 60)
        return s if s in c["opz"] else (c.get("default") or "")
    if t == "tel":
        return pulisci_tel(v)
    if t == "mail":
        return pulisci_mail(v)
    if t == "gm":
        return pulisci_gm(v)
    if t == "b":
        return 1 if v in (1, True, "1", "true", "Sì", "si") else 0
    if t == "c":
        return pulisci_checks(v)
    if t == "g":
        return pulisci_log(v)
    if t == "f":
        return pulisci_foto(v, c.get("max", 3))
    return una_riga(v, 120)


def valore_vuoto(t):
    return [] if t in ("c", "g", "f", "x") else (0 if t == "b" else "")


def pulisci_record(coll, dati, oggi=""):
    """Tiene solo i campi della collezione, ripuliti. «default: oggi» riempie la data se manca e si passa oggi."""
    sch = SCHEMA[coll]
    d = dati if isinstance(dati, dict) else {}
    out = {}
    for c in sch["campi"]:
        v = pulisci_campo(c, d.get(c["k"]), oggi)
        if v in ("", [], 0) and c["k"] not in d and c.get("default"):
            v = oggi if c["default"] == "oggi" else c["default"]
        out[c["k"]] = v
    if coll == "trasferta" and out.get("spese"):
        cent = spese_cent(out["spese"])
        out["speso"] = "%d.%02d" % (cent // 100, cent % 100)
    return out


def valida(coll, dati):
    """Elenco dei problemi (frasi da mostrare); vuoto = si può salvare."""
    sch = SCHEMA[coll]
    err = []
    for c in sch["campi"]:
        if c.get("r") and not dati.get(c["k"]):
            err.append("Manca: %s." % c["l"].split(" (")[0])
    if coll == "trasferta":
        if dati.get("partenza") and dati.get("arrivo") and dati["arrivo"] < dati["partenza"]:
            err.append("L'ora di rientro è prima di quella di partenza.")
    if coll == "assenza":
        dal, al, da, a = dati.get("dal"), dati.get("al"), dati.get("ora_da"), dati.get("ora_a")
        if dal and al and al < dal:
            err.append("L'ultimo giorno è prima del primo.")
        if bool(da) != bool(a):
            err.append("Per poche ore scrivi sia «dalle ore» sia «alle ore».")
        elif da and a:
            if a <= da:
                err.append("L'ora di fine è prima di quella di inizio.")
            if al and al != dal:
                err.append("Le poche ore valgono per un giorno solo: lascia vuoto «Al giorno».")
        if dati.get("tipo") == "Altro" and not dati.get("altro"):
            err.append("Scrivi quale altro tipo di assenza.")
        if dati.get("copertura") == "Altra modalità" and not dati.get("altra_mod"):
            err.append("Scrivi quale altra modalità garantisce il servizio.")
    return err


# ------------------------------------------------------------------------------------------------
# Come si mostrano le righe
# ------------------------------------------------------------------------------------------------
def mostra(coll, k, d):
    """Valore di un campo come testo da leggere (data gg/mm/aaaa, euro 12,50 €...)."""
    if k == "@vuoti_quanti":
        return vuoti_quanti(d)
    if k == "@assenza_quando":
        return assenza_quando(d)
    c = next((x for x in SCHEMA[coll]["campi"] if x["k"] == k), None)
    v = d.get(k)
    if c is None:
        return ""
    t = c["t"]
    if t == "d":
        return data_it(v)
    if t == "e":
        return num_it(v, True) if v != "" else ""
    if t == "n":
        return num_it(v) if v != "" else ""
    if t == "b":
        return "Sì" if v else "No"
    if t == "c":
        fatte, tot = checks_progresso(v)
        return "%d/%d" % (fatte, tot) if tot else ""
    if t == "g":
        return "%d" % len(v) if v else ""
    if t == "f":
        return "%d foto" % len(v) if v else ""
    if t == "h":
        return durata_it(v)
    if t == "x":
        return "%d %s · %s" % (len(v), "voce" if len(v) == 1 else "voci", euro_testo(spese_cent(v))) if v else ""
    return str(v or "")


def assenza_quando(d):
    """Come si legge una richiesta di ferie o permesso sotto il titolo: ore, ultimo giorno o giornata intera."""
    if d.get("ora_da") and d.get("ora_a"):
        return "dalle %s alle %s" % (d["ora_da"], d["ora_a"])
    al = d.get("al") or ""
    if al and al != d.get("dal"):
        return "fino al %s" % data_it(al)
    return "giornata intera" if d.get("dal") else ""


def _unisci(coll, chiavi, d):
    return " · ".join(x for x in (mostra(coll, k, d) for k in chiavi) if x)


def titolo(coll, d):
    return _unisci(coll, SCHEMA[coll]["titolo_voce"], d) or SCHEMA[coll]["una"].capitalize()


def sotto(coll, d):
    return _unisci(coll, SCHEMA[coll]["sotto_voce"], d)


def cella(coll, k, d):
    """Contenuto di una colonna dell'elenco (le chiavi con @ sono calcolate)."""
    if k == "@avanzamento":
        fatte, tot = checks_progresso(d.get("voci"))
        return "%d di %d" % (fatte, tot) if tot else ""
    if k == "@problemi":
        return str(len(d.get("problemi") or [])) if d.get("problemi") else ""
    if k == "@scorta":
        return "Sotto soglia" if scorta_bassa(d) else "Ok"
    return mostra(coll, k, d)


def etichetta_colonna(coll, k):
    if k == "@vuoti_quanti":
        return "Quanti"
    if k == "@avanzamento":
        return "Fatto"
    if k == "@problemi":
        return "Problemi"
    if k == "@scorta":
        return "Scorta"
    c = next((x for x in SCHEMA[coll]["campi"] if x["k"] == k), None)
    return (c.get("ab") or c["l"].split(" (")[0]) if c else k


def testo_ricerca(coll, d):
    """Tutto il testo in cui si cerca (minuscolo, senza accenti non serve: basta il minuscolo)."""
    parti = []
    for c in SCHEMA[coll]["campi"]:
        v = d.get(c["k"])
        t = c["t"]
        if t in ("c",):
            parti.extend(x["t"] for x in (v or []))
        elif t == "g":
            parti.extend(x["t"] for x in (v or []))
        elif t == "x":
            parti.extend(x["v"] for x in (v or []))
        elif t == "f":
            continue
        elif t == "d":
            parti.append(data_it(v))
            parti.append(str(v or ""))
        else:
            parti.append(str(v or ""))
    return " ".join(p for p in parti if p).lower()


def corrisponde(coll, d, cerca):
    testo = testo_ricerca(coll, d)
    k_codice = chiave_errore(d.get("codice")) if coll == "errore" else ""
    for t in str(cerca or "").lower().split():
        if t in testo:
            continue
        kt = chiave_errore(t)
        if k_codice and len(kt) >= 2 and kt in k_codice:      # «c-2557» trova «C2557»
            continue
        return False
    return True


# ------------------------------------------------------------------------------------------------
# Libretto errori, toner vuoti, spedizioni (stesse regole in registri.js)
# ------------------------------------------------------------------------------------------------
def chiave_errore(s):
    """«C-2557», «c 2557» e «C2557» sono lo stesso codice: restano solo lettere maiuscole e cifre."""
    return re.sub(r"[^0-9A-Z]", "", str(s or "").upper())


def codici_nel_testo(testo):
    """I codici errore scritti dentro un testo libero: 1-2 lettere e 3-5 cifre (C2557, E-102, SC 3201), senza ripetizioni."""
    out = []
    for m in re.finditer(r"(?:^|[^A-Za-z0-9])([A-Za-z]{1,2})[ \t\-]?([0-9]{3,5})(?![A-Za-z0-9])", str(testo or "")):
        k = chiave_errore(m.group(1) + m.group(2))
        if k not in out:
            out.append(k)
    return out


def errori_trovati(righe, cerca):
    """Le voci del libretto che parlano di questo codice o testo: prima quelle con lo stesso codice, poi quelle
    in cui il codice è contenuto, poi il resto; a parità la più recente (data uguale: l'ordine dell'elenco)."""
    chiave = chiave_errore(cerca)
    trovate = []
    for n, r in enumerate(righe):
        d = r["dati"]
        k = chiave_errore(d.get("codice"))
        if chiave and k == chiave:
            rango = 0
        elif len(chiave) >= 3 and k and len(k) >= 3 and (chiave in k or k in chiave):
            rango = 1
        elif corrisponde("errore", d, cerca):
            rango = 2
        else:
            continue
        trovate.append((rango, d.get("data") or "", n, r))
    trovate.sort(key=lambda x: (x[0], _inverti(x[1]), x[2]))
    return [x[3] for x in trovate]


def _inverti(testo):
    """Chiave per ordinare le date dalla più recente: confronta i caratteri al contrario."""
    return [-ord(c) for c in testo] or [1]         # senza data: in fondo


def _int_pos(v):
    try:
        return max(0, int(str(v or "0").strip()))
    except ValueError:
        return 0


def vuoti_quanti(d):
    """«3 toner · 1 vaschetta» di una voce (vuoto se è tutto a zero)."""
    t, v = _int_pos(d.get("toner")), _int_pos(d.get("vaschette"))
    parti = []
    if t:
        parti.append("%d toner" % t)
    if v:
        parti.append("%d %s" % (v, "vaschetta" if v == 1 else "vaschette"))
    return " · ".join(parti)


def _tempo_vuoti(d, fine_giornata):
    return (d.get("data") or "") + " " + (d.get("ora") or fine_giornata)


def vuoti_conta(cambi, righe):
    """Quanti toner e vaschette vuoti sono in ufficio. «cambi» = [{colore, data_ora «aaaa-mm-gg hh:mm»}] (ogni cambio
    toner lascia un vuoto); «righe» = voci della lista «Toner vuoti». Una voce «Già in ufficio (partenza)» riparte da
    quei numeri (conta l'ultima); ogni «Ritiro» toglie quanto indicato. Senza partenza si contano tutti i cambi."""
    voci = [r["dati"] for r in righe if r["dati"].get("data")]
    inizio, toner, vasc = "", 0, 0
    for d in voci:
        if d.get("tipo") != TIPI_VUOTI[1]:
            continue
        k = _tempo_vuoti(d, "23:59")
        if not inizio or k > inizio:
            inizio, toner, vasc = k, _int_pos(d.get("toner")), _int_pos(d.get("vaschette"))
    for c in cambi or []:
        t = str(c.get("colore") and c.get("data_ora") or "").replace("T", " ")[:16]
        if not t or t <= inizio:
            continue
        if c.get("colore") == "Vaschetta":
            vasc += 1
        else:
            toner += 1
    ultimo = ""
    for d in voci:
        if d.get("tipo") == TIPI_VUOTI[1]:
            continue
        if _tempo_vuoti(d, "23:59") > inizio:
            toner -= _int_pos(d.get("toner"))
            vasc -= _int_pos(d.get("vaschette"))
        if d["data"] > ultimo:
            ultimo = d["data"]
    return {"toner": max(0, toner), "vaschette": max(0, vasc), "ultimo_ritiro": ultimo, "da": inizio[:10]}


def giorni_tra(da_iso, a_iso):
    """Giorni di calendario tra due date aaaa-mm-gg (None se una non è valida)."""
    import datetime as _dt
    ms = [re.match(r"^(\d{4})-(\d{2})-(\d{2})", str(x or "")) for x in (da_iso, a_iso)]
    if not all(ms):
        return None
    try:
        a, b = [_dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3))) for m in ms]
    except ValueError:
        return None
    if a.year < 1900 or b.year < 1900:
        return None
    return (b - a).days


def spedizioni_ferme(righe, oggi, giorni=GIORNI_SPEDIZIONE):
    """Le spedizioni ancora «Spedito» da almeno `giorni` giorni (la più vecchia per prima)."""
    out = []
    for r in righe:
        d = r["dati"]
        if d.get("stato") != "Spedito" or not d.get("data"):
            continue
        g = giorni_tra(d["data"], oggi)
        if g is not None and g >= giorni:
            out.append((d["data"], r["uid"], g, r))
    out.sort(key=lambda x: (x[0], x[1]))
    return [(x[3], x[2]) for x in out]


# ------------------------------------------------------------------------------------------------
# Ordine (le persone in ordine alfabetico per COGNOME: i nomi sono scritti «Cognome Nome»)
# ------------------------------------------------------------------------------------------------
def chiave_naturale(s):
    """«T12» < «T100»; «A-2» < «A-10»: i numeri si confrontano come numeri."""
    parti = re.split(r"(\d+)", str(s or "").lower())
    out = []
    for p in parti:
        if p == "":
            continue
        out.append((0, int(p), "") if p.isdigit() else (1, 0, p))
    return out


def _chiave_campo(coll, d, k):
    if k == "@stato_banco":
        return [STATI_BANCO.index(d.get("stato"))] if d.get("stato") in STATI_BANCO else [9]
    if k == "@stato_accesso":
        return [STATI_ACCESSO.index(d.get("stato"))] if d.get("stato") in STATI_ACCESSO else [9]
    if k == "@stanza_naturale":
        return chiave_naturale(d.get("stanza"))
    if k == "@presa_naturale":
        return chiave_naturale(d.get("presa"))
    v = d.get(k)
    if isinstance(v, str):
        return [v.lower()]
    return [str(v)]


def ordina(coll, righe):
    """Righe = [{uid, dati...}] -> ordinate secondo la collezione (parità con registri.js)."""
    regole = SCHEMA[coll]["ordina"]
    ordinate = list(righe)
    # ordinamento stabile: parto dall'ultima regola
    for k, verso in reversed(regole):
        ordinate.sort(key=lambda r, k=k: _chiave_campo(coll, r["dati"], k), reverse=(verso == "desc"))
    return ordinate


# ------------------------------------------------------------------------------------------------
# Calcoli specifici
# ------------------------------------------------------------------------------------------------
def checks_progresso(voci):
    voci = voci or []
    return sum(1 for x in voci if x.get("ok")), len(voci)


def voci_da_modello(tipo, modelli=None):
    """Le voci di una checklist nuova: dal modello salvato (se c'è) o da quello di partenza."""
    for m in modelli or []:
        if m.get("tipo") == tipo and m.get("voci"):
            return [{"t": x["t"], "ok": 0} for x in m["voci"]]
    base = VOCI_ARRIVO if tipo == "Nuovo arrivo" else VOCI_CESSAZIONE
    return [{"t": t, "ok": 0} for t in base]


def scorta_bassa(d):
    try:
        return int(d.get("quantita") or 0) <= int(d.get("soglia") or 0)
    except ValueError:
        return False


def mat_sposta(d, delta, chi, adesso, nota=""):
    """Carico (delta > 0) o consegna (delta < 0) di un materiale: aggiorna le quantità e il diario.
    adesso = «aaaa-mm-gg hh:mm». Restituisce il nuovo dizionario o solleva ValueError se ne mancano."""
    q = int(d.get("quantita") or 0)
    nuovo = q + int(delta)
    if nuovo < 0:
        raise ValueError("Ne restano solo %d." % q)
    out = dict(d)
    out["quantita"] = str(nuovo)
    verso = ("Carico +%d" % delta) if delta > 0 else ("Consegna %d" % delta)
    riga = verso + ((" · " + una_riga(chi, 80)) if chi else "") + ((" · " + una_riga(nota, 100)) if nota else "")
    out["movimenti"] = (d.get("movimenti") or []) + [{"d": adesso, "t": riga}]
    return out


def banco_prossimo(stato):
    if stato not in STATI_BANCO:
        return STATI_BANCO[0]
    i = STATI_BANCO.index(stato)
    return STATI_BANCO[min(i + 1, len(STATI_BANCO) - 1)]


def banco_imposta(d, nuovo, adesso):
    """Cambia lo stato e lo scrive nel diario; con «Consegnato» segna anche il giorno."""
    if nuovo not in STATI_BANCO or nuovo == d.get("stato"):
        return d
    out = dict(d)
    out["stato"] = nuovo
    out["storico"] = (d.get("storico") or []) + [{"d": adesso, "t": "%s → %s" % (d.get("stato") or "—", nuovo)}]
    if nuovo == "Consegnato" and not out.get("data_fine"):
        out["data_fine"] = adesso[:10]
    if nuovo != "Consegnato":
        out["data_fine"] = ""
    return out


def log_aggiungi(lista, testo, adesso):
    t = una_riga(testo, 300)
    return (lista or []) + ([{"d": adesso, "t": t}] if t else [])


def senza_apparecchio(d):
    return not (d.get("apparecchio") or d.get("imei"))


def trasferte_mese(righe, anno, mese):
    """Voci del mese in ordine di data e totali: {n, km (testo), cent (euro in centesimi), km_dec (decimi)}."""
    pref = "%04d-%02d-" % (anno, mese)
    voci = [r for r in righe if (r["dati"].get("data") or "").startswith(pref)]
    voci.sort(key=lambda r: (r["dati"].get("data"), r["dati"].get("partenza") or ""))
    km10 = 0
    cent = 0
    n = 0
    spese = []
    for r in voci:
        d = r["dati"]
        if d.get("tipo", "Trasferta") == "Trasferta":
            n += 1
        c = centesimi(d.get("km"))
        if c is not None:
            km10 += (c + 5) // 10          # decimi di km (arrotondati)
        s = centesimi(d.get("speso"))
        if s is not None:
            cent += s
        spese.extend(d.get("spese") or [])
    return voci, {"n": n, "km10": km10, "cent": cent, "per_voce": spese_per_voce(spese)}


def km_testo(km10):
    return "%d,%d" % (km10 // 10, km10 % 10) if km10 % 10 else str(km10 // 10)


def euro_testo(cent):
    return "%d,%02d €" % (cent // 100, cent % 100)


MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre",
        "ottobre", "novembre", "dicembre"]


def trasferte_riepilogo(righe):
    """Una riga di riepilogo per l'elenco: «3 trasferte · 120 km · 35,40 €» (tutte le voci mostrate)."""
    km10 = cent = n = 0
    for r in righe:
        d = r["dati"]
        if d.get("tipo", "Trasferta") == "Trasferta":
            n += 1
        c = centesimi(d.get("km"))
        if c is not None:
            km10 += (c + 5) // 10
        s = centesimi(d.get("speso"))
        if s is not None:
            cent += s
    return "%d %s · %s km · %s" % (n, "trasferta" if n == 1 else "trasferte", km_testo(km10), euro_testo(cent))


def riepilogo(coll, righe, extra=None):
    """Una riga di sintesi sotto l'elenco. «extra» (facoltativo): {"cambi": [...]} per i toner vuoti,
    {"oggi": "aaaa-mm-gg"} per le spedizioni."""
    n = len(righe)
    if coll == "vuoti" and extra and "cambi" in extra:
        c = vuoti_conta(extra["cambi"], righe)
        t = "In ufficio da smaltire: %d %s e %d %s" % (c["toner"], "toner" if c["toner"] == 1 else "toner", c["vaschette"],
                                                      "vaschetta" if c["vaschette"] == 1 else "vaschette")
        return t + (" · ultimo ritiro il %s" % data_it(c["ultimo_ritiro"]) if c["ultimo_ritiro"] else "")
    if coll == "spedizione":
        in_viaggio = sum(1 for r in righe if r["dati"].get("stato") == "Spedito")
        problemi = sum(1 for r in righe if r["dati"].get("stato") == "Problema")
        t = "%d %s" % (n, "spedizione" if n == 1 else "spedizioni")
        if in_viaggio:
            t += " · %d in viaggio" % in_viaggio
        if problemi:
            t += " · %d con problemi" % problemi
        return t
    if coll == "accesso":
        attesa = sum(1 for r in righe if r["dati"].get("stato") == "Richiesto")
        t = "%d %s" % (n, "richiesta" if n == 1 else "richieste")
        return t + (" · %d in attesa" % attesa if attesa else "")
    if coll == "errore":
        return "%d %s nel libretto" % (n, "errore" if n == 1 else "errori")
    if coll == "assenza":
        da_inviare = sum(1 for r in righe if r["dati"].get("stato") == "Da inviare")
        t = "%d %s" % (n, "richiesta" if n == 1 else "richieste")
        t += " · %d da inviare" % da_inviare if da_inviare else ""
        return t + (" · " + extra["rimaste"] if extra and extra.get("rimaste") else "")
    if coll == "trasferta":
        return trasferte_riepilogo(righe)
    if coll == "banco":
        parti = []
        for s in STATI_BANCO:
            k = sum(1 for r in righe if r["dati"].get("stato") == s)
            if k:
                parti.append("%d %s" % (k, s.lower()))
        return " · ".join(parti) or "Nessun apparato"
    if coll == "checklist":
        aperte = sum(1 for r in righe if checks_progresso(r["dati"].get("voci"))[0] < checks_progresso(r["dati"].get("voci"))[1])
        return "%d checklist, %d da finire" % (n, aperte)
    if coll == "ore":
        return "%d %s · saldo %s" % (n, "voce" if n == 1 else "voci", saldo_it(ore_saldo(righe)))
    if coll == "materiale":
        b = sum(1 for r in righe if scorta_bassa(r["dati"]))
        return "%d materiali, %d sotto soglia" % (n, b) if b else "%d materiali" % n
    if coll == "linea":
        s = sum(1 for r in righe if senza_apparecchio(r["dati"]))
        return "%d linee, %d senza apparecchio" % (n, s)
    if coll == "rete":
        g = sum(1 for r in righe if r["dati"].get("stato") == "Guasto")
        c = sum(1 for r in righe if r["dati"].get("stato") == "Da controllare")
        base = "%d apparati" % n
        if g:
            base += " · %d guasti" % g
        if c:
            base += " · %d da controllare" % c
        return base
    return "%d voci" % n


def filtra(coll, righe, filtri):
    """filtri = {chiave: valore}; i valori vuoti non filtrano. «@sotto_soglia» e «@senza_apparecchio»: «1»."""
    out = []
    for r in righe:
        d = r["dati"]
        ok = True
        for k, v in (filtri or {}).items():
            if not v:
                continue
            if k == "@sotto_soglia":
                ok = ok and scorta_bassa(d)
            elif k == "@senza_apparecchio":
                ok = ok and senza_apparecchio(d)
            else:
                ok = ok and str(d.get(k) or "").lower() == str(v).lower()
        if ok:
            out.append(r)
    return out


# ------------------------------------------------------------------------------------------------
# Calendario (.ics): Calendario dell'iPhone e di Outlook lo aprono con un tocco
# ------------------------------------------------------------------------------------------------
def _ics_testo(t):
    return str(t or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _ics_riga(s, n=60):
    if len(s) <= n:
        return [s]
    out = [s[:n]]
    resto = s[n:]
    while resto:
        out.append(" " + resto[:n - 1])
        resto = resto[n - 1:]
    return out


def _giorno_dopo(iso):
    a, m, g = int(iso[:4]), int(iso[5:7]), int(iso[8:10])
    giorni = [31, 29 if (a % 4 == 0 and (a % 100 != 0 or a % 400 == 0)) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    g += 1
    if g > giorni[m - 1]:
        g = 1
        m += 1
        if m > 12:
            m = 1
            a += 1
    return "%04d-%02d-%02d" % (a, m, g)


def ics(righe, adesso):
    """Calendario con una voce per ogni trasferta/appuntamento che ha una data. adesso = «aaaa-mm-gg hh:mm»."""
    stamp = adesso[:4] + adesso[5:7] + adesso[8:10] + "T" + adesso[11:13] + adesso[14:16] + "00"
    righe_ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Help Desk INAIL//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"]
    for r in righe:
        d = r["dati"]
        if not d.get("data"):
            continue
        tipo = d.get("tipo") or "Trasferta"
        dove = d.get("sede") or d.get("luogo") or ""
        if tipo == "Trasferta":
            sommario = "Trasferta" + (" a " + dove if dove else "")
        else:
            qualcosa = d.get("motivo") or dove
            sommario = "Appuntamento" + (": " + qualcosa if qualcosa else "")
        desc = " · ".join(x for x in (d.get("motivo"), d.get("note")) if x)
        righe_ics += ["BEGIN:VEVENT", "UID:" + r["uid"] + "@helpdesk-inail", "DTSTAMP:" + stamp + "Z"]
        g = d["data"].replace("-", "")
        if d.get("partenza"):
            ini = g + "T" + d["partenza"].replace(":", "") + "00"
            fine_ora = d.get("arrivo") if d.get("arrivo") and d["arrivo"] > d["partenza"] else None
            if fine_ora is None:
                h = int(d["partenza"][:2]) + 1
                fine_ora = "%02d:%s" % (h, d["partenza"][3:]) if h <= 23 else "23:59"
            righe_ics += ["DTSTART:" + ini, "DTEND:" + g + "T" + fine_ora.replace(":", "") + "00"]
        else:
            righe_ics += ["DTSTART;VALUE=DATE:" + g, "DTEND;VALUE=DATE:" + _giorno_dopo(d["data"]).replace("-", "")]
        righe_ics.append("SUMMARY:" + _ics_testo(sommario))
        if dove or d.get("luogo"):
            righe_ics.append("LOCATION:" + _ics_testo(" – ".join(x for x in (d.get("luogo"), d.get("sede")) if x)))
        if desc:
            righe_ics.append("DESCRIPTION:" + _ics_testo(desc))
        righe_ics.append("END:VEVENT")
    righe_ics.append("END:VCALENDAR")
    out = []
    for s in righe_ics:
        out.extend(_ics_riga(s))
    return "\r\n".join(out) + "\r\n"


# ------------------------------------------------------------------------------------------------
# Archivio (tabella «registri») e scambio con il telefono
# ------------------------------------------------------------------------------------------------
TABELLA = """
CREATE TABLE IF NOT EXISTS registri (
    uid        TEXT PRIMARY KEY,
    coll       TEXT NOT NULL,
    dati       TEXT NOT NULL DEFAULT '{}',
    modificato TEXT NOT NULL DEFAULT '',
    eliminata  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_registri_coll ON registri(coll, eliminata);
"""


def prepara(conn):
    conn.executescript(TABELLA)
    conn.commit()


def nuovo_uid():
    return "r" + uuid.uuid4().hex[:14]


def _riga(r):
    try:
        dati = json.loads(r["dati"] or "{}")
    except ValueError:
        dati = {}
    return {"uid": r["uid"], "coll": r["coll"], "dati": dati, "modificato": r["modificato"],
            "eliminata": r["eliminata"]}


def lista(conn, coll, con_eliminate=False):
    sql = "SELECT * FROM registri WHERE coll = ?" + ("" if con_eliminate else " AND eliminata = 0")
    return [_riga(r) for r in conn.execute(sql, (coll,)).fetchall()]


def prendi(conn, uid):
    r = conn.execute("SELECT * FROM registri WHERE uid = ?", (uid,)).fetchone()
    return _riga(r) if r else None


def salva(conn, coll, dati, uid=None, modificato=None, oggi=""):
    """Salva (nuovo o esistente) un record già ripulito o da ripulire. Restituisce l'uid."""
    pulito = pulisci_record(coll, dati, oggi)
    uid = uid or nuovo_uid()
    mod = modificato or ""
    with conn:
        conn.execute("INSERT INTO registri(uid, coll, dati, modificato, eliminata) VALUES (?,?,?,?,0) "
                     "ON CONFLICT(uid) DO UPDATE SET coll = excluded.coll, dati = excluded.dati, "
                     "modificato = excluded.modificato, eliminata = 0",
                     (uid, coll, json.dumps(pulito, ensure_ascii=False), mod))
    return uid


def elimina(conn, uid, modificato=""):
    with conn:
        conn.execute("UPDATE registri SET eliminata = 1, modificato = ? WHERE uid = ?", (modificato, uid))


def esporta(conn):
    return [_riga(r) for r in conn.execute("SELECT * FROM registri ORDER BY coll, uid").fetchall()]


def importa(conn, items):
    """Unisce i record arrivati (dal telefono o da un backup): per ogni uid vince la modifica più recente.
    Restituisce {nuovi, aggiornati, gia_presenti, saltati}."""
    res = {"nuovi": 0, "aggiornati": 0, "gia_presenti": 0, "saltati": 0}
    for it in items or []:
        if not isinstance(it, dict):
            res["saltati"] += 1
            continue
        uid = una_riga(it.get("uid"), 40)
        coll = it.get("coll")
        mod = una_riga(it.get("modificato"), 40)
        if not uid or coll not in SCHEMA or not mod:
            res["saltati"] += 1
            continue
        pulito = pulisci_record(coll, it.get("dati"), "")
        elim = 1 if it.get("eliminata") in (1, True) else 0
        cur = prendi(conn, uid)
        if cur and not mod > cur["modificato"]:
            res["gia_presenti"] += 1
            continue
        with conn:
            conn.execute("INSERT INTO registri(uid, coll, dati, modificato, eliminata) VALUES (?,?,?,?,?) "
                         "ON CONFLICT(uid) DO UPDATE SET coll = excluded.coll, dati = excluded.dati, "
                         "modificato = excluded.modificato, eliminata = excluded.eliminata",
                         (uid, coll, json.dumps(pulito, ensure_ascii=False), mod, elim))
        res["aggiornati" if cur else "nuovi"] += 1
    return res
