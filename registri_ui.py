# -*- coding: utf-8 -*-
"""
Finestre del PC per le liste della versione 3 (trasferte, banco di lavoro, checklist, rubrica, linee e SIM,
sale riunioni, apparati di rete, prese, magazzino). Le regole sono in registri.py; qui ci sono solo le
finestre. Il modulo si «installa» dentro helpdesk.py (install(H)) per usare le sue finestre e i suoi colori:
così non serve duplicare niente e si prova con la stessa finestra finta degli altri test.
"""
import base64
import io
import os
from datetime import date, datetime


def foto_da_file(path, px=1000, qualita=75, massimo=650000):
    """Foto -> {nome, data} (JPEG ridotto, come testo). Solleva ValueError se non si legge."""
    try:
        from PIL import Image, ImageOps
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im)
            im = im.convert("RGB")
            for lato, q in ((px, qualita), (int(px * 0.8), qualita - 8), (int(px * 0.6), qualita - 15)):
                copia = im.copy()
                copia.thumbnail((lato, lato))
                buf = io.BytesIO()
                copia.save(buf, "JPEG", quality=q)
                testo = base64.b64encode(buf.getvalue()).decode("ascii")
                if len(testo) <= massimo:
                    break
    except Exception:
        raise ValueError("Non riesco a leggere questa foto: %s" % os.path.basename(path))
    nome = os.path.splitext(os.path.basename(path))[0][:40] + ".jpg"
    return {"nome": nome, "data": "data:image/jpeg;base64," + testo}


def _fold(t):
    import unicodedata
    return " ".join("".join(c for c in unicodedata.normalize("NFD", str(t or "")) if not unicodedata.combining(c)).casefold().split())


def trova_persone(conn, testo, limite=12):
    """«Trova sulla pianta»: le persone il cui nome («Cognome Nome») inizia con le parole scritte, in ordine di cognome,
    con edificio, piano, stanza e postazione (vuoti se la persona non ha una stanza)."""
    parole = _fold(testo).split()
    if not parole:
        return []
    out = []
    for r in conn.execute(
            "SELECT u.id AS utente_id, u.nome AS nome, u.ordine AS ordine, s.uid AS stanza_uid, s.codice AS codice, "
            "s.piano AS piano, s.px AS px, s.py AS py, s.come AS come, p.numero AS numero, e.id AS edificio_id, "
            "e.nome AS edificio FROM utenti u LEFT JOIN postazioni p ON p.utente_id = u.id "
            "LEFT JOIN stanze s ON s.id = p.stanza_id AND s.eliminata = 0 LEFT JOIN edifici e ON e.id = s.edificio_id"):
        nome = r["ordine"] or r["nome"] or ""
        f = _fold(nome)
        w = f.split()
        if not all(any(x.startswith(t) for x in w) or (len(t) >= 3 and t in f) for t in parole):
            continue
        out.append({"utente_id": r["utente_id"], "nome": nome, "stanza_uid": r["stanza_uid"] or "", "codice": r["codice"] or "",
                    "piano": r["piano"] if r["stanza_uid"] else None, "px": r["px"], "py": r["py"], "come": r["come"] or "",
                    "numero": r["numero"] or 0, "edificio_id": r["edificio_id"], "edificio": r["edificio"] or ""})
    out.sort(key=lambda x: _fold(x["nome"]))
    out = out[:limite]
    for x in out:
        x["altri"] = [] if not x["stanza_uid"] else sorted(
            (a["ordine"] or a["nome"]) for a in conn.execute(
                "SELECT u.nome AS nome, u.ordine AS ordine FROM postazioni p JOIN utenti u ON u.id = p.utente_id "
                "JOIN stanze s ON s.id = p.stanza_id WHERE s.uid = ? AND u.id <> ?", (x["stanza_uid"], x["utente_id"])))
    return out


def pianta_con_segno(path, px, py, etichetta, larghezza=760):
    """La foto della pianta con la stanza cerchiata in rosso: (png in base64, larghezza, altezza) oppure None."""
    try:
        from PIL import Image, ImageDraw, ImageFont, ImageOps
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
        k = min(1.0, float(larghezza) / im.width)
        if k < 1.0:
            im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))))
        d = ImageDraw.Draw(im, "RGBA")
        cx, cy = px * im.width, py * im.height
        r = max(16, im.width * 0.04)
        d.ellipse((cx - r * 1.7, cy - r * 1.7, cx + r * 1.7, cy + r * 1.7), fill=(200, 16, 46, 60))
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(200, 16, 46, 255), width=max(4, int(r / 4)))
        try:
            font = ImageFont.truetype("arialbd.ttf", max(13, int(im.width / 55)))
        except Exception:
            font = ImageFont.load_default()
        tb = d.textbbox((0, 0), etichetta, font=font)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        x0 = min(max(2, cx - tw / 2 - 6), im.width - tw - 14)
        y0 = min(cy + r * 1.1, im.height - th - 14)
        d.rounded_rectangle((x0, y0, x0 + tw + 12, y0 + th + 10), radius=6, fill=(200, 16, 46, 255))
        d.text((x0 + 6, y0 + 4 - tb[1]), etichetta, fill=(255, 255, 255, 255), font=font)
        buf = io.BytesIO()
        im.save(buf, "PNG")
        return base64.b64encode(buf.getvalue()).decode("ascii"), im.width, im.height
    except Exception:
        return None


COLORI_FOTO = {"rosso": "#d4001a", "giallo": "#f2b600", "nero": "#111111", "blu": "#0b57d0"}


def _rgb(hexcol):
    h = (hexcol or "#d4001a").lstrip("#")
    try:
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    except ValueError:
        return (212, 0, 26)


def _font_foto(px):
    from PIL import ImageFont
    for nome in ("arialbd.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(nome, px)
        except Exception:
            continue
    return ImageFont.load_default()


def disegna_forme(im, forme):
    """Disegna sulla foto (PIL) frecce, cerchi, rettangoli, tratti a mano e scritte. Le forme usano coordinate da 0 a 1
    (frazione della foto), così valgono per qualunque dimensione. Torna la stessa immagine."""
    import math
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    W, Hh = im.size
    L = max(W, Hh)
    sp = max(4, int(L * 0.006))
    for f in forme:
        col = _rgb(f.get("c"))
        t = f.get("t")
        pts = f.get("p") or []
        try:
            if t == "freccia" and len(pts) == 4:
                x0, y0, x1, y1 = pts[0] * W, pts[1] * Hh, pts[2] * W, pts[3] * Hh
                ang = math.atan2(y1 - y0, x1 - x0)
                testa = max(18, L * 0.04)
                bx, by = x1 - math.cos(ang) * testa * 0.8, y1 - math.sin(ang) * testa * 0.8
                d.line((x0, y0, bx, by), fill=col, width=sp)
                d.polygon([(x1, y1),
                           (x1 - testa * math.cos(ang - 0.45), y1 - testa * math.sin(ang - 0.45)),
                           (x1 - testa * math.cos(ang + 0.45), y1 - testa * math.sin(ang + 0.45))], fill=col)
            elif t == "cerchio" and len(pts) == 4:
                d.ellipse((min(pts[0], pts[2]) * W, min(pts[1], pts[3]) * Hh, max(pts[0], pts[2]) * W, max(pts[1], pts[3]) * Hh),
                          outline=col, width=sp)
            elif t == "rettangolo" and len(pts) == 4:
                d.rectangle((min(pts[0], pts[2]) * W, min(pts[1], pts[3]) * Hh, max(pts[0], pts[2]) * W, max(pts[1], pts[3]) * Hh),
                            outline=col, width=sp)
            elif t == "penna" and len(pts) >= 4:
                xy = [(pts[i] * W, pts[i + 1] * Hh) for i in range(0, len(pts) - 1, 2)]
                d.line(xy, fill=col, width=sp, joint="curve")
            elif t == "testo" and len(pts) == 2 and f.get("s"):
                font = _font_foto(max(18, int(L * 0.04)))
                x, y = pts[0] * W, pts[1] * Hh
                tb = d.textbbox((x, y), f["s"], font=font)
                d.rectangle((tb[0] - 6, tb[1] - 4, tb[2] + 6, tb[3] + 4), fill=(255, 255, 255))
                d.text((x, y), f["s"], fill=col, font=font)
        except Exception:
            continue
    return im


def render_annotazioni(data_url, forme, lato=1600, qualita=82):
    """La foto (data URL) con le forme disegnate sopra, come nuovo data URL JPEG. Se non si legge torna None."""
    try:
        from PIL import Image, ImageOps
        raw = base64.b64decode(data_url.split(",", 1)[1])
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
        im.thumbnail((lato, lato))
        disegna_forme(im, forme or [])
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=qualita)
        return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:
        return None


def inc_valido(testo):
    """Il numero del ticket com'è in ServiceNow (INC + cifre), maiuscolo e senza spazi; se solo cifre aggiunge INC. None se non va."""
    import re
    t = re.sub(r"\s+", "", str(testo or "")).upper()
    if re.fullmatch(r"\d{6,10}", t):
        t = "INC" + t
    return t if re.fullmatch(r"INC\d{6,10}", t) else None


def prepara_foto_servicenow(foto, inc, cartella, massimo=1400000):
    """Foto per ServiceNow: ridotte e rinominate INC0012345_1.jpg, INC0012345_2.jpg… dentro «cartella».
    «foto» = lista di percorsi o di data URL. Torna la lista dei file scritti. Solleva ValueError se il numero non va."""
    nome_inc = inc_valido(inc)
    if not nome_inc:
        raise ValueError("Scrivi il numero del ticket com'è in ServiceNow: INC e le cifre (per esempio INC0012345).")
    if not foto:
        raise ValueError("Scegli almeno una foto.")
    from PIL import Image, ImageOps
    os.makedirs(cartella, exist_ok=True)
    scritti = []
    for i, f in enumerate(foto, 1):
        try:
            if isinstance(f, str) and f.startswith("data:"):
                im = Image.open(io.BytesIO(base64.b64decode(f.split(",", 1)[1])))
            else:
                im = Image.open(f)
            im = ImageOps.exif_transpose(im).convert("RGB")
        except Exception:
            raise ValueError("Non riesco a leggere la foto %d." % i)
        dati = b""
        for lato, q in ((1600, 82), (1400, 75), (1200, 70), (1000, 60)):
            copia = im.copy()
            copia.thumbnail((lato, lato))
            buf = io.BytesIO()
            copia.save(buf, "JPEG", quality=q)
            dati = buf.getvalue()
            if len(dati) < massimo * 0.75:
                break
        percorso = os.path.join(cartella, "%s_%d.jpg" % (nome_inc, i))
        with open(percorso, "wb") as fh:
            fh.write(dati)
        scritti.append(percorso)
    return scritti


# Menu Aiuto › «Come si usa»: ogni guida ha un titolo e pochi passi, scritti per chi non è un tecnico del programma.
GUIDE_PC = [
    ("Verbali Word", [
        "Apri la scheda «Verbali» e premi il tipo di verbale che ti serve (trasferimento apparato, consegna e presa in carico, assegnazione materiale, censimento materiale, smarrimento o furto).",
        "Compila i dati. Se c'è un ticket scrivi il numero INC: resta collegato al verbale e al relativo intervento.",
        "Premi «Crea il Word…». Se hai già fatto lo stesso verbale (stesso tipo, persona, dettaglio e giorno) il programma te lo dice prima di crearne un altro.",
        "Il file si salva da solo nella cartella «Verbali Help Desk INAIL», in una cartella per tipo e dentro una per persona («Cognome Nome - matricola»).",
        "«Stampa…» stampa dal PC: scegli la stampante dall'elenco. «Apri la cartella» apre la cartella della persona.",
        "Dopo la firma su carta premi «Scansione firmata…»: scegli la foto o la scansione, il programma la raddrizza, la rende in bianco e nero e la mette in PDF nella cartella della persona, collegata al verbale. «Apri la scansione» la mostra.",
        "Un tuo modello Word si aggiunge con «Da un mio modello Word…» (solo dal PC: dal telefono non si possono creare modelli)."]),
    ("Ferie e permessi: il modulo Word", [
        "Apri la scheda «Lavoro»: ferie e permessi, trasferte, saldo ore, presenze e il foglio per chi ti sostituisce sono tutti lì.",
        "Prima volta: in «I miei dati per i moduli» scrivi cognome, nome, telefono e, se vuoi, chi ti sostituisce di solito. Poi premi «Scegli l'immagine della firma…» (una foto o una scansione della firma su foglio bianco: il programma ritaglia i margini e toglie il fondo). Si fa una volta sola: dati e firma valgono per tutti i file che crei, anche per i verbali, e arrivano da soli sul telefono con lo scambio.",
        "Premi «＋ Nuova richiesta di ferie o permesso…»: scegli il tipo (ferie, permesso, malattia, visita medica, altro), le date dal e al (per un permesso di poche ore anche l'ora di inizio e di fine) e chi garantisce il servizio mentre manchi. La scelta di partenza segna TUTTE E DUE le caselle del foglio («Servizio garantito dal Service Desk» e «da risorsa sostitutiva») e scrive anche il nome del tuo sostituto; se ti serve una sola casella, o «Altra modalità», cambia la scelta.",
        "Nella lista «Ferie e permessi» seleziona la richiesta e premi «📄 Crea il modulo Word…». La prima volta scegli una cartella (per esempio in OneDrive): dentro il programma crea «Modulo Permessi» con Ferie, Permessi e Malattia. Da quel momento il modulo va da solo nella cartella giusta: il tipo sceglie Ferie, Permessi o Malattia (visita medica e altro vanno in Permessi) e, sotto, c'è una cartella per mese, per esempio «2026-12 DICEMBRE». Il nome è già scritto: «Modulistica Ferie - Permessi_Dicembre_Cognome_Nome_InailFirenze», con il mese del primo giorno di assenza. Se nella cartella c'è già un file con lo stesso nome, ti chiede se sostituirlo.",
        "La cartella si cambia dalla scheda «Lavoro», in «Dove salvo i moduli di ferie e permessi» (c'è anche «Apri la cartella»). La malattia sul foglio si segna «Altro: Malattia»: il tuo modulo non ha la casella Malattia e non lo cambio.",
        "Il file è il tuo modulo con i campi compilati e, in fondo, la casella con la tua firma. Le tabelle sono tutte della stessa larghezza, con le colonne allineate e i bordi neri. Se la firma non c'è il file si crea lo stesso e la casella resta vuota.",
        "«✔ Segna come inviata», «✔ Approvata» e «✖ Rifiutata» tengono il conto di come sta andando la richiesta."]),
    ("Ferie rimaste, riepilogo dell'anno e mail", [
        "Nella scheda «Lavoro», nel riquadro «Ferie e permessi di quest'anno», scrivi una volta sola quanti giorni di ferie e quante ore di permesso hai all'anno e la festa del patrono della sede (a Firenze è il 24 giugno, già scritto). Premi «Salva e ricalcola».",
        "Ogni richiesta toglie i suoi giorni di lavoro: sabati, domeniche e festivi non contano e un giorno di lavoro vale 8 ore. «Ferie» toglie dalle ferie, «Permesso» dalle ore di permesso. Malattia, visita medica e altro non tolgono niente, ma si vedono nel riepilogo. Le richieste rifiutate non contano.",
        "Se hai già preso ferie quest'anno prima di usare il programma, scrivile come richieste con lo stato «Approvata»: così il conto torna.",
        "Quanto resta lo vedi nel riquadro, sotto la tessera «Ferie e permessi» e sotto la lista (per esempio «ferie rimaste 12 su 28»). Con «Anno» guardi anche l'anno prima o quello dopo.",
        "«📄 Riepilogo dell'anno in PDF…» crea il PDF con tutte le richieste mese per mese, i totali di giorni e ore e quello che resta. Va da solo nella cartella «Modulo Permessi › Riepilogo annuale».",
        "Mail: nella lista «Ferie e permessi» scegli la richiesta e premi «✉ Mail con il modulo…». Il programma crea il modulo Word, scrive oggetto e testo e prepara una bozza di mail con il modulo già allegato (un file .eml, che Outlook apre pronto da inviare). L'indirizzo a cui mandarla si scrive una volta sola, in «I miei dati per i moduli › A chi mando i moduli».",
        "Se la bozza non si apre già con l'allegato (dipende da come è impostata la posta sul tuo PC), usa «Apri la mail senza allegato» e trascina il file: «Mostra il file» lo evidenzia. Il testo si può correggere prima di mandare.",
        "Non ho potuto provare l'apertura della bozza con il tuo Outlook né il conteggio con le regole del tuo contratto: controlla il primo conto e la prima mail."]),
    ("Giro delle stampanti", [
        "Il giro si fa con il telefono: Altro › Giro delle stampanti. Per ogni stampante tocchi com'è: tutto a posto, toner, carta, errore.",
        "Se c'è un errore scrivi quale e, se vuoi, allega una foto. Se non lo risolvi apri tu il ticket su ServiceNow e nel telefono registri solo il numero INC: data e ora si mettono da sole e la stampante prende il bollino rosso.",
        "Sul PC, Strumenti › «Giro delle stampanti (dal telefono)…» mostra tutti i controlli arrivati con File › Importa dati dal telefono.",
        "«Solo problemi» e «Solo con ticket aperto» restringono l'elenco; «Apri le foto» apre le foto dell'errore."]),
    ("Contatore pagine al cambio toner", [
        "Apri la scheda Stampanti e fai doppio clic sulla stampante (oppure da Strumenti).",
        "Quando cambi un toner scrivi il contatore pagine che legge la stampante (un numero intero) e registra il cambio.",
        "Il programma calcola la «resa» (quante pagine ha fatto il toner precedente dello stesso colore) e prevede su quale contatore servirà il prossimo cambio.",
        "Il contatore viaggia anche verso il telefono e torna indietro: vale l'inserimento più recente."]),
    ("Trova sulla pianta", [
        "Strumenti › «Trova sulla pianta…».",
        "Scrivi il cognome (o cognome e nome): compaiono le persone in ordine alfabetico per cognome.",
        "Scegli la persona: vedi edificio, piano, stanza e postazione, chi altro c'è nella stanza e, se per quel piano hai caricato la foto della pianta e segnato la stanza, la stanza cerchiata in rosso.",
        "Se la persona non ha una stanza, assegnala da File › Sedi e piani (Piani e stanze)."]),
    ("Cerca tutto", [
        "Strumenti › «Cerca tutto…» (oppure Ctrl+K).",
        "Scrivi un cognome, il seriale di un PC, un IMEI (anche le ultime cifre), un telefono, un INC o il codice di una stanza.",
        "La tabella mostra persone, interventi, voci delle liste e stanze, con la colonna «Trovato in» (per esempio «seriale del PC»).",
        "Doppio clic (o Invio) apre la scheda giusta. Se nel modulo stai scrivendo un intervento nuovo, il programma te lo chiede prima di aprirne un altro."]),
    ("Smarrimento o furto", [
        "Apri la scheda della persona (Utenti › doppio clic) e premi «📵 Smarrimento o furto…».",
        "Scegli smarrimento o furto, la data e il dispositivo: «Cellulare con SIM» oppure «Computer (PC)».",
        "«📝 Crea verbale» apre il verbale già compilato (dichiarante, matricola, sede, IMEI o seriale, numero, SIM, operatore): aggiungi luogo e circostanze, i dati della denuncia e la foto o la scansione della denuncia. Il Word e il PDF vanno nella cartella «Smarrimento o furto» › «Cognome Nome - matricola».",
        "«Mail» invece prepara il testo per chi gestisce le SIM, con modello, IMEI, numero, SIM e operatore. Il numero per bloccare la SIM lo scrivi una volta per operatore: viene ricordato.",
        "«Copia il testo», «Copia l'IMEI» (o «Copia il seriale» per il PC) e «Copia il numero di blocco» servono per il portale dell'operatore."]),
    ("Interventi simili", [
        "Nel modulo «Nuovo intervento», mentre scrivi «Per cosa mi hanno chiamato», sotto la casella compare «💡 Già risolto altre volte».",
        "Vedi fino a 3 casi con data, persona, ticket, quanto somigliano e come sono stati risolti (anche i ticket importati da ServiceNow).",
        "«Usa questa soluzione» la copia in «Come ho risolto» senza cancellare quello che c'è; «Vedi tutto» mostra il testo completo.",
        "Il GPS per proporre la sede esiste solo sul telefono."]),
    ("Presenze del mese e promemoria", [
        "Strumenti › «Presenze del mese (foglio Excel)…»: scegli mese e anno, clicca un giorno per cambiarlo, poi crea l'Excel identico al modello.",
        "Nella stessa finestra c'è l'email già pronta (destinatari, oggetto, testo con i pulsanti «Copia»): si manda dalla webmail Aruba, allegando il file tu.",
        "L'ultimo giorno feriale del mese il programma ti ricorda di mandare il foglio. «Sveglia di Windows» crea un'attività pianificata che lo ricorda anche a programma chiuso (se il PC aziendale lo permette)."]),
    ("Foto con frecce e foto per ServiceNow", [
        "Nelle schede delle liste che hanno le foto, «Disegna sull'ultima…» apre la foto: scegli freccia, cerchio, rettangolo, a mano o scritta, un colore, e disegna col mouse. «Annulla l'ultimo segno» toglie l'ultimo disegno; «Salva la foto» la sostituisce.",
        "Strumenti › «Foto per ServiceNow…»: scrivi il numero INC, scegli le foto (puoi disegnarci sopra), premi «Prepara le foto…» e scegli la cartella.",
        "Le foto escono ridotte e rinominate INC0012345_1.jpg, INC0012345_2.jpg… pronte da allegare al ticket."]),
    ("Liste: trasferte, banco di lavoro, checklist, rubrica, linee, sale, rete, prese, magazzino", [
        "Sono nel menu «Strumenti». Ogni lista ha «＋ Nuovo», «Modifica», «Elimina» e «PDF dell'elenco…».",
        "Trasferte: scrivi anche l'importo speso; «PDF del mese…» crea il riepilogo mensile; «Aggiungi al calendario (.ics)…» crea il file per Outlook.",
        "Banco di lavoro: segui PC e cellulari dall'arrivo alla consegna; quando passa a «Consegnato» il programma propone il verbale.",
        "Checklist: nuovo arrivo e cessazione, con le voci che puoi cambiare; la checklist di restituzione usa il tuo Word quando lo aggiungi.",
        "Magazzino piccoli materiali: ogni consegna scala la scorta e può preparare il verbale di assegnazione.",
        "Linee e SIM, rubrica per sede, sale riunioni, apparati di rete e proiettori, prese di rete e porte dello switch: lo stesso schema, con il numero di serie dove serve."]),
    ("Libretto errori, toner vuoti, spedizioni tra sedi", [
        "Strumenti › «Libretto errori delle stampanti…»: ogni volta che risolvi un errore di una Konica scrivi il codice (per esempio C2557), il modello, come l'hai risolto e, se vuoi, le foto. Nella casella «Cerca» scrivi il codice (anche «c-2557» o «c 2557»): vedi per prime le volte in cui l'hai già incontrato.",
        "Strumenti › «Toner vuoti da smaltire…»: il programma conta da solo un toner vuoto per ogni cambio toner (e una vaschetta per ogni cambio vaschetta). Quando li ritira qualcuno premi «Registra il ritiro adesso…». Per partire dai numeri veri aggiungi una voce «Già in ufficio (partenza)». Da 6 toner vuoti in su compare anche in «Da fare oggi».",
        "Strumenti › «Spedizioni tra sedi…»: scrivi cosa hai spedito, da dove e dove, il corriere e il tracciamento. «Segna come arrivata» chiude la spedizione. Se dopo 5 giorni non risulta arrivata compare in «Da fare oggi».",
        "Strumenti › «Accessi e abilitazioni…»: segna chi ha chiesto una cartella condivisa, un sito SharePoint, la VPN o un programma, chi la approva e a che punto è. Le richieste ancora in attesa stanno in cima. «Segna come concessa» o «rifiutata» scrive la data di oggi; «Revoca» serve quando l'accesso viene tolto."]),
    ("Avvisi, promemoria e livelli toner", [
        "Strumenti › «Avvisi e promemoria…»: scegli quando vuoi essere avvisato. Toner quasi finito (quando resta questa percentuale o meno), toner arrivato e non ancora montato (dopo quanti giorni), intervento ancora aperto («fermo» dopo quanti giorni) e toner senza nessun cambio registrato (dopo quanti giorni). Con 0 quell'avviso è spento. «Prova l'avviso» ti fa vedere come compare.",
        "L'avviso è una finestrella in basso a destra, mentre il programma è aperto; se vuoi compare anche come notifica di Windows. Un avviso di toner, bolle o interventi fermi compare una volta al giorno; non toglie niente dalla lista e non cambia nulla da solo.",
        "Promemoria: nella stessa finestra «Promemoria…» (o Strumenti › «Promemoria…») scrivi cosa, il giorno e, se vuoi, l'ora. Quando arriva il momento compare la finestrella con «Fatto», «Tra 15 minuti» e «Tra 1 ora». Senza ora compare al primo controllo del giorno. I promemoria viaggiano anche sul telefono con lo scambio.",
        "Livelli toner dalle stampanti: Strumenti › «Livelli toner dalle stampanti…». Il programma chiede alla stampante, all'indirizzo IP scritto nella sua scheda, quanto toner è rimasto (protocollo SNMP, nella rete interna). «Leggi tutte adesso» o «Leggi solo la selezionata». Se spunti «Leggi da solo, mentre il programma è aperto, ogni N ore», lo fa il programma.",
        "I livelli letti valgono 3 giorni e in «Da fare oggi» passano avanti alle stime fatte dai cambi: compare «letto dalla stampante: 12%». Se la stampante non risponde (IP sbagliato, SNMP spento, porta 161 bloccata) la riga dice perché e resta la stima.",
        "Da sapere: gli avvisi compaiono solo finché il programma (o l'app sul telefono) è aperto; da chiusi non possono avvisare. La lettura SNMP e la notifica di Windows non ho potuto provarle su una stampante o su un Windows veri."]),
    ("Un intervento per più persone", [
        "Nel modulo «Nuovo intervento», sotto «Utente», c'è «Altre persone»: scrivi un nome e premi «Aggiungi» (o Invio). Puoi aggiungerne fino a 40; la ✕ sul nome lo toglie.",
        "La persona scritta in «Utente» resta quella principale, con la sua scheda, la matricola e il suo conteggio. Le altre compaiono nel registro come «Nome +2» e nel dettaglio come «Altre persone».",
        "Cercando un nome nel registro (anche il filtro per utente) trovi l'intervento anche se quella persona è tra le «altre». Nell'Excel c'è la colonna «Altre persone» e nel PDF «(con: …)» sotto il nome.",
        "Se scrivi una persona che non c'è, viene aggiunta alla lista utenti quando salvi. Se in seguito unisci o rinomini due persone, i nomi negli interventi si aggiornano da soli.",
        "Funziona uguale sul telefono (Nuovo intervento › «Altre persone») e viaggia con lo scambio."]),
    ("Foglio per chi mi sostituisce", [
        "Strumenti › «Foglio per chi mi sostituisce…». Scegli, se vuoi, le date di assenza («Assente dal / fino al»).",
        "La pagina raccoglie da sola: interventi aperti, tecnico Konica da far venire, stampanti con problemi, spedizioni da controllare e i contatti della rubrica. Se una sezione è lunga, mostra le voci più importanti e dice quante altre ce ne sono.",
        "Nella casella «Istruzioni per chi mi sostituisce» scrivi le cose che sai solo tu (dove sono le chiavi, chi chiamare…) e premi «Salva le istruzioni»: restano nella guida «Istruzioni per chi mi sostituisce» (Strumenti › Guide da girare ai colleghi) e arrivano anche sul telefono.",
        "«Crea il PDF» fa un foglio A4 di una pagina, da mandare al collega. Niente parte da solo: il PDF lo mandi tu.",
        "Sul telefono: Altro › «Foglio per chi mi sostituisce» fa la stessa pagina con lo stesso PDF."]),
    ("Auguri di Natale: busta e biglietto (solo PC)", [
        "Scheda «Lavoro» › «🎄 Auguri di Natale (busta e biglietto)». Prima di tutto premi «⚙ Foto, logo e auguri di partenza…» e scegli la foto della palla per il davanti (si può cambiare quando vuoi), e scrivi gli auguri di partenza.",
        "«＋ Nuovo destinatario»: intestazione (Gent.mi…), cognome, nome, via, CAP, comune e provincia o regione. Se vuoi, scrivi auguri solo per quella persona; se lasci vuoto vanno quelli di partenza. L'elenco è in ordine alfabetico per cognome.",
        "«🎄 Crea busta e biglietto» fa due file Word: la busta (foglio 18 x 12 cm, logo INAIL e riquadro con l'indirizzo) e il biglietto (foglio 11,4 x 16,2 cm, come il tuo Word: la foto della palla piccola in basso a destra e, a sinistra, la striscia con gli auguri girati di 90°). Stampi e giri il foglio: la palla sta in alto a destra e gli auguri, in orizzontale, sotto la palla. «Crea per tutti» li fa per tutto l'elenco.",
        "I file vanno da soli in «Auguri» › «Auguri - Cognome Nome» (una cartella per ogni persona). La cartella «Auguri» la scegli la prima volta. Se i file ci sono già, il programma ti chiede se sostituirli.",
        "Le misure sono quelle del tuo Word. Se dopo una prova di stampa qualcosa va spostato, cambia i numeri (in centimetri) nelle impostazioni; lì puoi anche togliere il bordo nero, scegliere la grandezza del carattere e dove stanno gli auguri nella striscia. Il testo si ferma sempre un po' prima della fine del bordo.",
        "Questa funzione c'è solo sul PC: i destinatari non vanno sul telefono e non entrano nel file di scambio né nella copia di sicurezza."]),
    ("Lettore di codici a barre USB", [
        "Collega il lettore al PC: per il programma è come una tastiera che scrive il codice e preme Invio.",
        "Nelle schede delle persone, delle stampanti e delle liste, Invio porta alla casella dopo (non salva): spara il codice nella casella giusta e il cursore passa alla successiva.",
        "Solo nell'ultima casella della scheda persona Invio salva."]),
    ("Scambio col telefono", [
        "Dal PC: File › «Esporta dati per il telefono…». Sul telefono: Scambio › Ricevi dal PC.",
        "Dal telefono: Scambio › crea il file. Sul PC: File › «Importa dati dal telefono…».",
        "Se la stessa cosa è stata cambiata da tutte e due le parti vince la modifica più recente."]),
]


def novita_sono_passi(titolo):
    """Le guide hanno passi numerati; «Novità di questa versione» è un testo libero."""
    return not titolo.startswith("Novità")


def giro_righe(conn, RG):
    """Il giro delle stampanti fatto dal telefono: una riga per controllo, dal più recente, con edificio, piano e nome
    della stampante (segue le stampanti unite)."""
    stamp = {}
    for r in conn.execute("SELECT s.uid AS uid, s.nome AS nome, s.modello AS modello, s.piano AS piano, s.seriale AS seriale, "
                          "e.nome AS edificio FROM stampanti s LEFT JOIN edifici e ON e.id = s.edificio_id"):
        stamp[r["uid"]] = r
    unite = {r["da_uid"]: r["a_uid"] for r in conn.execute("SELECT da_uid, a_uid FROM stampanti_unite")} \
        if conn.execute("SELECT name FROM sqlite_master WHERE name = 'stampanti_unite'").fetchone() else {}
    out = []
    for r in RG.lista(conn, "giro"):
        d = r["dati"]
        uid, salti = d.get("stampante", ""), 0
        while uid not in stamp and uid in unite and salti < 8:
            uid, salti = unite[uid], salti + 1
        s = stamp.get(uid)
        out.append({"uid": r["uid"], "quando": d.get("quando") or "", "edificio": (s["edificio"] if s else "") or "?",
                    "piano": s["piano"] if s else None,
                    "stampante": ((s["nome"] or s["modello"] or "Stampante") if s else "(stampante tolta)"),
                    "seriale": s["seriale"] if s else "", "stato": d.get("stato") or "", "errore": d.get("errore") or "",
                    "ticket": d.get("ticket") or "", "ticket_ora": d.get("ticket_ora") or "",
                    "foto": d.get("foto") or [], "note": d.get("note") or "", "modificato": r.get("modificato") or ""})
    out.sort(key=lambda x: (x["quando"], x["modificato"]), reverse=True)
    return out


def install(H):
    tk, ttk, messagebox, filedialog = H.tk, H.ttk, H.messagebox, H.filedialog
    RG = H.RG
    ModalDialog = H.ModalDialog
    APP_NAME = H.APP_NAME

    def adesso():
        return datetime.now().strftime("%Y-%m-%d %H:%M")

    def oggi():
        return date.today().isoformat()

    class FormRegistro(ModalDialog):
        """Una voce di una lista: scheda con i campi della collezione."""

        def __init__(self, parent, app, coll, rec=None, on_saved=None, preset=None):
            sch = RG.SCHEMA[coll]
            super().__init__(parent, "%s: %s" % (sch["titolo"], "modifica" if rec else "nuovo inserimento"))
            self.app, self.coll, self.rec, self.on_saved = app, coll, rec, on_saved
            self.geometry("700x720")
            self.bind("<Return>", lambda e: H.invio_avanza(self, e))      # lettore di codici a barre USB: Invio = casella dopo
            dati = dict(RG.pulisci_record(coll, {}, oggi()))
            if rec:
                dati = dict(rec["dati"])
            elif preset:
                dati.update(preset)
            if coll == "checklist" and not rec and not dati.get("voci"):
                dati["voci"] = RG.voci_da_modello(dati.get("tipo") or "Nuovo arrivo", self._modelli())
            self.vars, self.vals, self.widgets, self.check_vars = {}, {}, {}, {}
            self.spese_vars, self.lbl_spese = {}, {}
            self._voci_toccate = bool(rec)
            bottom = ttk.Frame(self)
            bottom.pack(side="bottom", fill="x", padx=16, pady=12)
            ttk.Button(bottom, text="Annulla", command=self.destroy).pack(side="right")
            ttk.Button(bottom, text="Salva", style="Save.TButton", command=self.save).pack(side="right", padx=(0, 8))
            self.sf = H.ScrollFrame(self)
            self.sf.pack(fill="both", expand=True)
            body = self.sf.inner
            body.columnconfigure(1, weight=1)
            self._sedi = list(app.db.sedi())
            self._persone = list(app.db.users())
            row = 0
            for c in sch["campi"]:
                if c["k"] in ("storico",) and not rec:
                    continue
                row = self._campo(body, row, c, dati.get(c["k"]))
            self.err = ttk.Label(body, style="Hint.TLabel", wraplength=620, justify="left")
            self.err.grid(row=row, column=0, columnspan=3, sticky="w", pady=(10, 0))
            for k in list(self.spese_vars):
                self._totale_spese(k)

        # ---- una riga per campo ----
        def _modelli(self):
            return [r["dati"] for r in RG.lista(self.app.db.conn, "modello_cl")]

        def _campo(self, body, row, c, valore):
            k, t = c["k"], c["t"]
            ttk.Label(body, text=c["l"] + (" *" if c.get("r") else "")).grid(row=row, column=0, sticky="nw", pady=5, padx=(0, 14))
            if t in ("t", "tel", "mail", "o", "n", "e", "i", "d", "p", "sede", "s", "h"):
                testo = valore if valore is not None else ""
                if t == "h":
                    testo = RG.durata_it(testo)
                if t == "d":
                    testo = RG.data_it(testo)
                elif t in ("e", "n") and testo != "":
                    testo = RG.num_it(testo)
                v = tk.StringVar(value=str(testo))
                self.vars[k] = v
                if t == "s":
                    w = ttk.Combobox(body, textvariable=v, values=c["opz"], state="readonly", width=34)
                    if k == "tipo" and self.coll == "checklist":
                        v.trace_add("write", lambda *a: self._cambia_tipo_checklist())
                elif t == "p":
                    w = ttk.Combobox(body, textvariable=v, values=self._persone, width=36)
                    H.bind_autocomplete(w, v, lambda: self._persone)
                elif t == "sede":
                    w = ttk.Combobox(body, textvariable=v, values=self._sedi, width=36)
                    H.bind_autocomplete(w, v, lambda: self._sedi)
                else:
                    w = ttk.Entry(body, textvariable=v, width=38)
                w.grid(row=row, column=1, sticky="ew", pady=5)
                self.widgets[k] = w
                if t == "d":
                    ttk.Label(body, text="gg/mm/aaaa", style="Hint.TLabel").grid(row=row, column=2, sticky="w", padx=(8, 0))
                elif t == "o":
                    ttk.Label(body, text="es. 08:30", style="Hint.TLabel").grid(row=row, column=2, sticky="w", padx=(8, 0))
                elif t == "h":
                    ttk.Label(body, text="es. 1:30 · 2h · 45 min", style="Hint.TLabel").grid(row=row, column=2, sticky="w", padx=(8, 0))
                if k in ("seriale", "imei") and getattr(H, "scan_button", None):
                    H.scan_button(body, v, "imei" if k == "imei" else "serial", entry=w).grid(row=row, column=2, sticky="w", padx=(8, 0))
            elif t == "a":
                w = H.make_text(body, 3)
                w.insert("1.0", valore or "")
                w.grid(row=row, column=1, sticky="ew", pady=5)
                self.widgets[k] = w
            elif t == "x":
                self.vals[k] = [{"v": x.get("v") or "Altro", "e": RG.num_it(x.get("e"), True).replace(" €", "")} for x in (valore or [])]
                fr = ttk.Frame(body)
                fr.grid(row=row, column=1, columnspan=2, sticky="ew", pady=5)
                self.widgets[k] = fr
                self.spese_vars[k] = []
                self._disegna_spese(k)
            elif t == "b":
                v = tk.BooleanVar(value=bool(valore))
                self.vars[k] = v
                ttk.Checkbutton(body, variable=v).grid(row=row, column=1, sticky="w", pady=5)
            elif t == "c":
                self.vals[k] = [dict(x) for x in (valore or [])]
                fr = ttk.Frame(body)
                fr.grid(row=row, column=1, columnspan=2, sticky="ew", pady=5)
                self.widgets[k] = fr
                self._disegna_checks(k)
            elif t == "g":
                self.vals[k] = [dict(x) for x in (valore or [])]
                fr = ttk.Frame(body)
                fr.grid(row=row, column=1, columnspan=2, sticky="ew", pady=5)
                self.widgets[k] = fr
                self._disegna_log(k)
            elif t == "f":
                self.vals[k] = [dict(x) for x in (valore or [])]
                fr = ttk.Frame(body)
                fr.grid(row=row, column=1, columnspan=2, sticky="ew", pady=5)
                self.widgets[k] = fr
                self._disegna_foto(k, c.get("max", 3))
            return row + 1

        def _svuota(self, fr):
            for ch in list(fr.winfo_children()):
                ch.destroy()

        # spese per voce (treno, parcheggio…): ogni riga ha voce e importo; il totale va da solo nell'importo da rimborsare
        def _sync_spese(self, k):
            self.vals[k] = [{"v": a.get(), "e": b.get()} for a, b in self.spese_vars.get(k, [])]

        def _disegna_spese(self, k):
            fr = self.widgets[k]
            self._svuota(fr)
            self.spese_vars[k] = []
            for i, x in enumerate(self.vals[k]):
                line = ttk.Frame(fr)
                line.pack(fill="x", pady=1)
                a, b = tk.StringVar(value=x["v"]), tk.StringVar(value=x["e"])
                self.spese_vars[k].append((a, b))
                ttk.Combobox(line, textvariable=a, values=RG.VOCI_SPESA, width=14).pack(side="left")
                ttk.Entry(line, textvariable=b, width=10).pack(side="left", padx=(6, 0))
                ttk.Label(line, text="€").pack(side="left", padx=(3, 0))
                ttk.Button(line, text="✕", width=3, command=lambda i=i, k=k: self.togli_spesa(k, i)).pack(side="left", padx=(8, 0))
                b.trace_add("write", lambda *a, k=k: self._totale_spese(k))
            add = ttk.Frame(fr)
            add.pack(fill="x", pady=(4, 0))
            ttk.Button(add, text="＋ Aggiungi una spesa", command=lambda: self.aggiungi_spesa(k)).pack(side="left")
            self.lbl_spese[k] = ttk.Label(add, text="", style="Hint.TLabel")
            self.lbl_spese[k].pack(side="left", padx=(12, 0))
            self._totale_spese(k)

        def aggiungi_spesa(self, k):
            self._sync_spese(k)
            self.vals[k].append({"v": RG.VOCI_SPESA[0], "e": ""})
            self._disegna_spese(k)

        def togli_spesa(self, k, i):
            self._sync_spese(k)
            del self.vals[k][i]
            self._disegna_spese(k)

        def _totale_spese(self, k):
            righe = self.spese_vars.get(k, [])
            cent = sum(RG.centesimi(RG.pulisci_euro(b.get())) or 0 for a, b in righe)
            lbl = self.lbl_spese.get(k)
            if lbl is not None:
                try:
                    lbl.configure(text=("Totale spese: %s" % RG.euro_testo(cent)) if righe else "")
                except Exception:
                    pass
            w, v = self.widgets.get("speso"), self.vars.get("speso")
            if w is not None and v is not None:
                if righe:
                    v.set(RG.num_it("%d.%02d" % (cent // 100, cent % 100), True).replace(" €", ""))
                    w.configure(state="readonly")
                else:
                    w.configure(state="normal")

        # elenco spuntabile
        def _disegna_checks(self, k):
            fr = self.widgets[k]
            self._svuota(fr)
            self.check_vars[k] = []
            for i, x in enumerate(self.vals[k]):
                bv = tk.BooleanVar(value=bool(x.get("ok")))
                self.check_vars[k].append(bv)
                line = ttk.Frame(fr)
                line.pack(fill="x")
                ttk.Checkbutton(line, text=x["t"], variable=bv, command=lambda i=i, bv=bv, k=k: self._spunta(k, i, bv)).pack(side="left")
                ttk.Button(line, text="✕", width=3, command=lambda i=i, k=k: self.togli_voce(k, i)).pack(side="right")
            add = ttk.Frame(fr)
            add.pack(fill="x", pady=(6, 0))
            self.var_nuova_voce = tk.StringVar()
            ttk.Entry(add, textvariable=self.var_nuova_voce).pack(side="left", fill="x", expand=True)
            ttk.Button(add, text="Aggiungi voce", command=lambda: self.aggiungi_voce(k)).pack(side="left", padx=(8, 0))
            fatte, tot = RG.checks_progresso(self.vals[k])
            ttk.Label(fr, style="Hint.TLabel", text="Fatte: %d di %d" % (fatte, tot)).pack(anchor="w", pady=(4, 0))

        def _spunta(self, k, i, bv):
            self.vals[k][i]["ok"] = 1 if bv.get() else 0
            self._voci_toccate = True

        def togli_voce(self, k, i):
            del self.vals[k][i]
            self._voci_toccate = True
            self._disegna_checks(k)

        def aggiungi_voce(self, k):
            t = RG.una_riga(self.var_nuova_voce.get(), 120)
            if t:
                self.vals[k].append({"t": t, "ok": 0})
                self._voci_toccate = True
                self._disegna_checks(k)

        def _cambia_tipo_checklist(self):
            if self._voci_toccate or "voci" not in self.vals:
                return
            self.vals["voci"] = RG.voci_da_modello(self.vars["tipo"].get(), self._modelli())
            self._disegna_checks("voci")

        # diario
        def _disegna_log(self, k):
            fr = self.widgets[k]
            self._svuota(fr)
            righe = list(reversed(self.vals[k]))
            testo = "\n".join(("%s  %s" % (self._quando(x["d"]), x["t"])).strip() for x in righe) or "Ancora niente."
            ttk.Label(fr, text=testo, wraplength=420, justify="left").pack(anchor="w")
            add = ttk.Frame(fr)
            add.pack(fill="x", pady=(6, 0))
            self.var_nuovo_log = tk.StringVar()
            ttk.Entry(add, textvariable=self.var_nuovo_log).pack(side="left", fill="x", expand=True)
            ttk.Button(add, text="Aggiungi", command=lambda: self.aggiungi_log(k)).pack(side="left", padx=(8, 0))

        @staticmethod
        def _quando(d):
            return ("%s %s" % (RG.data_it(d[:10]), d[11:16])).strip() if d else ""

        def aggiungi_log(self, k):
            self.vals[k] = RG.log_aggiungi(self.vals[k], self.var_nuovo_log.get(), adesso())
            self._disegna_log(k)

        # foto
        def _disegna_foto(self, k, massimo):
            fr = self.widgets[k]
            self._svuota(fr)
            n = len(self.vals[k])
            ttk.Label(fr, text=("%d foto allegate" % n) if n else "Nessuna foto").pack(side="left")
            if n < massimo:
                ttk.Button(fr, text="Aggiungi foto…", command=lambda: self.aggiungi_foto(k, massimo)).pack(side="left", padx=(10, 0))
            if n and getattr(H, "annota_foto", None):
                ttk.Button(fr, text="Disegna sull'ultima…", command=lambda: self.annota_ultima(k)).pack(side="left", padx=(8, 0))
            if n:
                ttk.Button(fr, text="Togli l'ultima", command=lambda: self.togli_foto(k)).pack(side="left", padx=(8, 0))

        def aggiungi_foto(self, k, massimo, path=None):
            path = path or filedialog.askopenfilename(parent=self, title="Scegli una foto",
                                                      filetypes=[("Foto", "*.jpg *.jpeg *.png *.bmp *.webp *.gif"), ("Tutti i file", "*.*")])
            if not path:
                return
            try:
                self.vals[k].append(foto_da_file(path))
            except ValueError as e:
                messagebox.showwarning(APP_NAME, str(e), parent=self)
                return
            self.vals[k] = self.vals[k][:massimo]
            self._disegna_foto(k, massimo)

        def _max_foto(self, k):
            return next(c for c in RG.SCHEMA[self.coll]["campi"] if c["k"] == k).get("max", 3)

        def togli_foto(self, k):
            if self.vals[k]:
                self.vals[k].pop()
            self._disegna_foto(k, self._max_foto(k))

        def annota_ultima(self, k):
            nuova = H.annota_foto(self, self.vals[k][-1]["data"])
            if nuova:
                self.vals[k][-1]["data"] = nuova
                self._disegna_foto(k, self._max_foto(k))

        # ---- salvataggio ----
        def raccogli(self):
            d = {}
            for c in RG.SCHEMA[self.coll]["campi"]:
                k, t = c["k"], c["t"]
                if k in self.vars:
                    d[k] = self.vars[k].get()
                elif t == "a" and k in self.widgets:
                    d[k] = self.widgets[k].get("1.0", "end")
                elif t == "x":
                    d[k] = [{"v": a.get(), "e": b.get()} for a, b in self.spese_vars.get(k, [])]
                elif k in self.vals:
                    d[k] = self.vals[k]
            return d

        def save(self):
            grezzo = self.raccogli()
            pulito = RG.pulisci_record(self.coll, grezzo, "")
            errori = []
            for c in RG.SCHEMA[self.coll]["campi"]:
                k, t = c["k"], c["t"]
                if t == "x" and len([x for x in grezzo.get(k, []) if RG.una_riga(x.get("e"))]) != len(pulito.get(k) or []):
                    errori.append("«Spese»: una cifra non va bene (scrivi per esempio 12,50).")
                if t in ("d", "o", "n", "e", "i", "h", "mail") and RG.una_riga(grezzo.get(k)) and not pulito.get(k):
                    errori.append({"d": "«%s»: scrivi la data come gg/mm/aaaa (per esempio 27/11/2026).",
                                   "o": "«%s»: scrivi l'ora come 08:30.",
                                   "n": "«%s»: scrivi un numero (per esempio 45 oppure 12,5).",
                                   "e": "«%s»: scrivi una cifra in euro (per esempio 12,50).",
                                   "i": "«%s»: scrivi un numero intero.",
                                   "h": "«%s»: scrivi il tempo come 1:30, 2h oppure 45 min.",
                                   "mail": "«%s»: l'indirizzo email non va bene."}[t] % c["l"].split(" (")[0])
            for k in ("persona",):
                if k in pulito and pulito[k]:
                    pulito[k] = H.normalize_name(pulito[k])
            errori += RG.valida(self.coll, pulito)
            if errori:
                self.err.configure(text="\n".join(errori))
                return
            ora = adesso()
            if self.coll == "banco":
                if self.rec:
                    vecchio = dict(self.rec["dati"])
                    nuovo_stato = pulito["stato"]
                    pulito["stato"] = vecchio.get("stato")
                    pulito["storico"] = vecchio.get("storico") or pulito.get("storico") or []
                    pulito = RG.banco_imposta(pulito, nuovo_stato, ora)
                else:
                    pulito["storico"] = RG.log_aggiungi([], "Arrivato (%s)" % pulito.get("stato"), ora)
                    if pulito.get("stato") == "Consegnato" and not pulito.get("data_fine"):
                        pulito["data_fine"] = ora[:10]
            uid = RG.salva(self.app.db.conn, self.coll, pulito, uid=self.rec["uid"] if self.rec else None,
                           modificato=H.now_utc_iso(), oggi=oggi())
            if self.on_saved:
                self.on_saved(uid)
            self.destroy()

    class PreparaMese(ModalDialog):
        """Scelta di mese e anno (per il PDF delle trasferte)."""

        def __init__(self, parent, on_ok, titolo="Quale mese?"):
            super().__init__(parent, titolo)
            self.on_ok = on_ok
            body = ttk.Frame(self, padding=16)
            body.pack(fill="both", expand=True)
            oggi_d = date.today()
            self.var_m = tk.StringVar(value=RG.MESI[oggi_d.month - 1])
            self.var_a = tk.StringVar(value=str(oggi_d.year))
            ttk.Label(body, text="Mese").grid(row=0, column=0, sticky="w", pady=5, padx=(0, 10))
            ttk.Combobox(body, textvariable=self.var_m, values=RG.MESI, state="readonly", width=16).grid(row=0, column=1, pady=5)
            ttk.Label(body, text="Anno").grid(row=1, column=0, sticky="w", pady=5)
            ttk.Combobox(body, textvariable=self.var_a, values=[str(a) for a in range(oggi_d.year - 3, oggi_d.year + 2)], width=8).grid(row=1, column=1, sticky="w", pady=5)
            bar = ttk.Frame(body)
            bar.grid(row=2, column=0, columnspan=2, sticky="e", pady=(12, 0))
            ttk.Button(bar, text="Annulla", command=self.destroy).pack(side="right")
            ttk.Button(bar, text="Crea il PDF", style="Save.TButton", command=self.ok).pack(side="right", padx=(0, 8))

        def ok(self):
            try:
                mese = RG.MESI.index(self.var_m.get()) + 1
                anno = int(self.var_a.get())
            except ValueError:
                return
            self.destroy()
            self.on_ok(anno, mese)

    class ConsegnaMateriale(ModalDialog):
        """Carico o consegna di un materiale del magazzino: quanti pezzi e a chi."""

        def __init__(self, parent, app, rec, delta_segno, on_done):
            super().__init__(parent, ("Consegna" if delta_segno < 0 else "Carico") + ": " + rec["dati"].get("nome", ""))
            self.app, self.rec, self.segno, self.on_done = app, rec, delta_segno, on_done
            body = ttk.Frame(self, padding=16)
            body.pack(fill="both", expand=True)
            ttk.Label(body, text="Quanti pezzi").grid(row=0, column=0, sticky="w", pady=5, padx=(0, 10))
            self.var_n = tk.StringVar(value="1")
            ttk.Entry(body, textvariable=self.var_n, width=8).grid(row=0, column=1, sticky="w", pady=5)
            ttk.Label(body, text="A chi lo consegni" if delta_segno < 0 else "Da chi / bolla").grid(row=1, column=0, sticky="w", pady=5)
            self.var_chi = tk.StringVar()
            persone = list(app.db.users())
            w = ttk.Combobox(body, textvariable=self.var_chi, values=persone, width=34)
            H.bind_autocomplete(w, self.var_chi, lambda: persone)
            w.grid(row=1, column=1, sticky="w", pady=5)
            self.lbl = ttk.Label(body, style="Hint.TLabel", wraplength=380, justify="left",
                                 text="Ne restano %s." % (rec["dati"].get("quantita") or "0"))
            self.lbl.grid(row=2, column=0, columnspan=2, sticky="w", pady=(6, 0))
            bar = ttk.Frame(body)
            bar.grid(row=3, column=0, columnspan=2, sticky="e", pady=(12, 0))
            ttk.Button(bar, text="Annulla", command=self.destroy).pack(side="right")
            ttk.Button(bar, text="Conferma", style="Save.TButton", command=self.ok).pack(side="right", padx=(0, 8))

        def ok(self):
            try:
                n = int(RG.pulisci_int(self.var_n.get()) or "0")
            except ValueError:
                n = 0
            if n <= 0:
                self.lbl.configure(text="Scrivi quanti pezzi (un numero maggiore di zero).")
                return
            chi = H.normalize_name(self.var_chi.get()) if self.var_chi.get().strip() else ""
            try:
                nuovo = RG.mat_sposta(self.rec["dati"], n * self.segno, chi, adesso())
            except ValueError as e:
                self.lbl.configure(text=str(e))
                return
            RG.salva(self.app.db.conn, "materiale", nuovo, uid=self.rec["uid"], modificato=H.now_utc_iso(), oggi=oggi())
            self.destroy()
            self.on_done(nuovo, chi, n * self.segno)

    class ModelloChecklist(ModalDialog):
        """Le voci che compaiono nelle checklist nuove (una per riga), per «Nuovo arrivo» e «Cessazione»."""

        def __init__(self, parent, app):
            super().__init__(parent, "Modello delle checklist")
            self.app = app
            self.geometry("620x560")
            body = ttk.Frame(self, padding=16)
            body.pack(fill="both", expand=True)
            ttk.Label(body, style="Hint.TLabel", wraplength=560, justify="left",
                      text="Scrivi una voce per riga. Valgono per le checklist NUOVE: quelle già fatte non cambiano.").pack(anchor="w")
            self.var_tipo = tk.StringVar(value="Nuovo arrivo")
            cb = ttk.Combobox(body, textvariable=self.var_tipo, values=["Nuovo arrivo", "Cessazione"], state="readonly", width=20)
            cb.pack(anchor="w", pady=8)
            self.var_tipo.trace_add("write", lambda *a: self.carica())
            self.txt = H.make_text(body, 14)
            self.txt.pack(fill="both", expand=True)
            bar = ttk.Frame(body)
            bar.pack(fill="x", pady=(10, 0))
            ttk.Button(bar, text="Rimetti le voci di partenza", command=self.parti).pack(side="left")
            ttk.Button(bar, text="Annulla", command=self.destroy).pack(side="right")
            ttk.Button(bar, text="Salva", style="Save.TButton", command=self.save).pack(side="right", padx=(0, 8))
            self.carica()

        def _uid(self):
            return "modello-arrivo" if self.var_tipo.get() == "Nuovo arrivo" else "modello-cessazione"

        def carica(self):
            voci = RG.voci_da_modello(self.var_tipo.get(), [r["dati"] for r in RG.lista(self.app.db.conn, "modello_cl")])
            self.txt.delete("1.0", "end")
            self.txt.insert("1.0", "\n".join(x["t"] for x in voci))

        def parti(self):
            base = RG.VOCI_ARRIVO if self.var_tipo.get() == "Nuovo arrivo" else RG.VOCI_CESSAZIONE
            self.txt.delete("1.0", "end")
            self.txt.insert("1.0", "\n".join(base))

        def save(self):
            righe = [RG.una_riga(r, 120) for r in self.txt.get("1.0", "end").splitlines()]
            voci = [{"t": r, "ok": 0} for r in righe if r]
            RG.salva(self.app.db.conn, "modello_cl", {"tipo": self.var_tipo.get(), "voci": voci}, uid=self._uid(),
                     modificato=H.now_utc_iso(), oggi=oggi())
            self.destroy()

    AZIONI = {
        "assenza": [("📄 Crea il modulo Word…", "modulo_word"), ("✉ Mail con il modulo…", "mail_modulo"), ("✔ Segna come inviata", "segna_inviata"), ("✔ Approvata", "segna_approvata"),
                    ("✖ Rifiutata", "segna_rifiutata_ass")],
        "trasferta": [("PDF del mese…", "pdf_mese"), ("Aggiungi al calendario (.ics)…", "calendario")],
        "banco": [("Passa allo stato dopo", "avanza"), ("Verbale di consegna…", "verbale_banco")],
        "checklist": [("Modello delle checklist…", "modello"), ("Word di restituzione…", "word_restituzione")],
        "materiale": [("Consegna…", "consegna"), ("Carico…", "carico")],
        "messaggio": [("✉ Usa questo messaggio…", "usa_messaggio")],
        "guida": [("📤 Manda questa guida…", "manda_guida")],
        "rubrica": [("Copia il numero", "copia_numero")],
        "linea": [("Copia il numero", "copia_numero")],
        "spedizione": [("✔ Segna come arrivata", "segna_arrivata")],
        "accesso": [("✔ Segna come concessa", "segna_concessa"), ("✖ Segna come rifiutata", "segna_rifiutata"), ("Revoca l'accesso", "segna_revocata")],
        "vuoti": [("Registra il ritiro adesso…", "ritiro_adesso")],
    }
    COLORI_STATO = {"Da configurare": "#b36b00", "In corso": "#1f6fb2", "Pronto": "#2c954b", "Consegnato": "#7a8794",
                    "Funziona": "#2c954b", "Da controllare": "#b36b00", "Guasto": "#d12233",
                    "Spedito": "#1f6fb2", "Arrivato": "#2c954b", "Problema": "#d12233",
                    "Richiesto": "#b36b00", "Concesso": "#2c954b", "Rifiutato": "#d12233", "Revocato": "#7a8794",
                    "Da inviare": "#b36b00", "Inviata": "#1f6fb2", "Approvata": "#2c954b", "Rifiutata": "#d12233"}

    def _pagina_immagini(story, width, foto):
        """Pagine in fondo al PDF con le immagini (screenshot) di una guida."""
        from reportlab.lib.units import mm
        from reportlab.lib.utils import ImageReader
        from reportlab.platypus import Image, PageBreak, Paragraph, Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        stili = getSampleStyleSheet()
        story.append(PageBreak())
        story.append(Paragraph("Immagini", stili["Heading2"]))
        for i, f in enumerate(foto, 1):
            try:
                raw = base64.b64decode(f["data"].split(",", 1)[1])
                w, h = ImageReader(io.BytesIO(raw)).getSize()
                k = min(150 * mm / w, 120 * mm / h, 1.0)
                story.append(Paragraph("Immagine %d" % i, stili["Heading3"]))
                story.append(Image(io.BytesIO(raw), width=w * k, height=h * k))
                story.append(Spacer(1, 5 * mm))
            except Exception:
                continue

    def pdf_guida(path, d):
        """PDF di una guida: titolo, passi (una riga per passo) e immagini in fondo."""
        righe = [[x.strip()] for x in str(d.get("testo") or "").splitlines() if x.strip()]
        foto = d.get("foto") or []
        H.build_pdf(path, d.get("titolo") or "Guida", "guida", "Righe", ["Istruzioni"], righe, [250], "Nessun testo.",
                    extra=(lambda story, width: _pagina_immagini(story, width, foto)) if foto else None)
        return path

    class UsaMessaggio(ModalDialog):
        """Un messaggio pronto: scegli la persona, i segnaposto si compilano da soli, poi Mail / WhatsApp / Teams o copia."""

        def __init__(self, parent, app, dati):
            super().__init__(parent, "✉  %s" % (dati.get("titolo") or "Messaggio"))
            self.app, self.dati, self._sporco = app, dati, False
            self.geometry("640x640")
            f = ttk.Frame(self, padding=14)
            f.pack(fill="both", expand=True)
            f.columnconfigure(1, weight=1)
            st = app.settings
            self.var_persona, self.var_inc = tk.StringVar(), tk.StringVar()
            self.var_ora, self.var_quando = tk.StringVar(value=datetime.now().strftime("%H:%M")), tk.StringVar(value="oggi")
            self.var_firma = tk.StringVar(value=st.get("msg_firma") or st.get("tecnico") or st.get("presenze_firma") or "")
            self.var_ogg = tk.StringVar(value=dati.get("titolo") or "")
            self._persone = list(app.db.users())
            for riga, (et, var) in enumerate((("A chi", self.var_persona), ("Ticket (INC…)", self.var_inc), ("Ora", self.var_ora),
                                              ("Quando", self.var_quando), ("Firma", self.var_firma), ("Oggetto (solo mail)", self.var_ogg))):
                ttk.Label(f, text=et).grid(row=riga, column=0, sticky="w", pady=3, padx=(0, 10))
                if var is self.var_persona:
                    w = ttk.Combobox(f, textvariable=var, values=self._persone, width=40)
                    H.bind_autocomplete(w, var, lambda: self._persone)
                else:
                    w = ttk.Entry(f, textvariable=var, width=40)
                w.grid(row=riga, column=1, sticky="ew", pady=3)
                if var is not self.var_ogg:
                    var.trace_add("write", lambda *a: self.compila())
            ttk.Label(f, text="Testo (puoi correggerlo prima di mandarlo)").grid(row=6, column=0, columnspan=2, sticky="w", pady=(10, 2))
            self.txt = H.make_text(f, 10)
            self.txt.grid(row=7, column=0, columnspan=2, sticky="nsew")
            f.rowconfigure(7, weight=1)
            self.txt.bind("<KeyRelease>", lambda e: self._tocco_a_mano())
            self.lbl = ttk.Label(f, style="Hint.TLabel", wraplength=580, justify="left")
            self.lbl.grid(row=8, column=0, columnspan=2, sticky="w", pady=(6, 0))
            bar = ttk.Frame(f)
            bar.grid(row=9, column=0, columnspan=2, sticky="w", pady=(10, 0))
            ttk.Button(bar, text="Mail", style="Save.TButton", command=self.mail).pack(side="left")
            ttk.Button(bar, text="WhatsApp", command=self.whatsapp).pack(side="left", padx=6)
            ttk.Button(bar, text="Teams", command=self.teams).pack(side="left")
            ttk.Button(bar, text="Copia il testo", command=self.copia).pack(side="left", padx=6)
            ttk.Button(bar, text="Chiudi", command=self.destroy).pack(side="right")
            self.compila()

        def persona(self):
            nome = self.var_persona.get().strip()
            if not nome:
                return {}
            try:
                u = self.app.db.find_user_like(nome)
            except Exception:
                u = None
            return dict(u) if u else {}

        def valori(self):
            nome = self.var_persona.get().strip()
            u = self.persona()
            if u.get("ordine"):                      # «Cognome Nome» dalla lista INAIL: separa bene anche i cognomi doppi
                nc = RG.nome_cognome(u["ordine"])
            else:                                    # come lo scrivi tu: «Nome Cognome»
                t = nome.split()
                nc = {"nome": t[0] if t else "", "cognome": " ".join(t[1:]), "persona": nome}
            return {"nome": nc["nome"], "persona": nc["persona"], "inc": self.var_inc.get().strip().upper(),
                    "oggi": self.var_quando.get().strip(), "ora": self.var_ora.get().strip(), "sede": u.get("sede") or "",
                    "firma": self.var_firma.get().strip()}

        def _tocco_a_mano(self):
            self._sporco = True
            self._manca()

        def _manca(self):
            manca = RG.segnaposto_mancanti(self.testo())
            self.lbl.configure(text=("Da completare a mano: " + " ".join(manca)) if manca else "")

        def testo(self):
            return self.txt.get("1.0", "end").rstrip("\n")

        def compila(self):
            if not self._sporco:
                self.txt.delete("1.0", "end")
                self.txt.insert("1.0", RG.riempi_messaggio(self.dati.get("testo") or "", self.valori()))
            self._manca()

        def _firma_ricorda(self):
            if self.var_firma.get().strip() and self.app.settings.get("msg_firma") != self.var_firma.get().strip():
                self.app.settings["msg_firma"] = self.var_firma.get().strip()
                H.save_settings(self.app.settings)

        def _apri(self, url):
            import webbrowser
            self._firma_ricorda()
            webbrowser.open(url)
            return url

        def mail(self):
            import urllib.parse
            return self._apri("mailto:%s?subject=%s&body=%s" % (self.persona().get("email") or "", urllib.parse.quote(self.var_ogg.get()),
                                                               urllib.parse.quote(self.testo())))

        def whatsapp(self):
            import urllib.parse
            n = RG.numero_whatsapp(self.persona().get("telefono"))
            url = self._apri("https://wa.me/%s?text=%s" % (n, urllib.parse.quote(self.testo())))
            if not n:
                self.lbl.configure(text="Non ho un cellulare per questa persona: scegli tu il contatto in WhatsApp, il testo è già pronto.")
            return url

        def teams(self):
            import urllib.parse
            return self._apri("https://teams.microsoft.com/l/chat/0/0?users=%s&message=%s" % (
                urllib.parse.quote(self.persona().get("email") or "", safe=""), urllib.parse.quote(self.testo(), safe="")))

        def copia(self):
            self._firma_ricorda()
            self.clipboard_clear()
            self.clipboard_append(self.testo())
            self.lbl.configure(text="Testo copiato.")

    class MandaGuida(ModalDialog):
        """Una guida da girare a un collega: testo (copia o mail) oppure PDF con le immagini."""

        def __init__(self, parent, app, dati):
            super().__init__(parent, "📤  %s" % (dati.get("titolo") or "Guida"))
            self.app, self.dati = app, dati
            f = ttk.Frame(self, padding=16)
            f.pack(fill="both", expand=True)
            n = len(dati.get("foto") or [])
            ttk.Label(f, text=dati.get("titolo") or "", font=("Segoe UI", 12, "bold")).pack(anchor="w")
            ttk.Label(f, style="Hint.TLabel", wraplength=420, justify="left",
                      text="%s. Le immagini non si allegano da sole a una mail: per girarle usa il PDF." % ("%d immagini + testo" % n if n else "Solo testo")).pack(anchor="w", pady=(4, 12))
            ttk.Button(f, text="Crea il PDF (con le immagini)…", style="Save.TButton", command=self.pdf).pack(anchor="w")
            ttk.Button(f, text="Copia il testo", command=self.copia).pack(anchor="w", pady=6)
            ttk.Button(f, text="Apri una mail con il testo", command=self.mail).pack(anchor="w")
            self.lbl = ttk.Label(f, style="Hint.TLabel", wraplength=420, justify="left")
            self.lbl.pack(anchor="w", pady=(10, 0))
            ttk.Button(f, text="Chiudi", command=self.destroy).pack(anchor="e", pady=(10, 0))

        def testo(self):
            return "%s\n\n%s" % (self.dati.get("titolo") or "", self.dati.get("testo") or "")

        def copia(self):
            self.clipboard_clear()
            self.clipboard_append(self.testo())
            self.lbl.configure(text="Testo copiato.")

        def mail(self):
            import urllib.parse
            import webbrowser
            url = "mailto:?subject=%s&body=%s" % (urllib.parse.quote(self.dati.get("titolo") or ""), urllib.parse.quote(self.testo()))
            webbrowser.open(url)
            return url

        def pdf(self, path=None):
            nome = "".join(ch for ch in (self.dati.get("titolo") or "Guida") if ch.isalnum() or ch in " _-").strip() or "Guida"
            path = path or filedialog.asksaveasfilename(parent=self, title="Salva la guida in PDF", defaultextension=".pdf",
                                                        initialfile=nome + ".pdf", filetypes=[("PDF", "*.pdf")])
            if not path:
                return None
            try:
                pdf_guida(path, self.dati)
            except Exception as e:
                messagebox.showerror(APP_NAME, "Non riesco a creare il PDF.\n\n%s" % e, parent=self)
                return None
            self.lbl.configure(text="PDF creato: %s" % path)
            if hasattr(H, "open_path"):
                H.open_path(path)
            return path

    class RegistroDialog(ModalDialog):
        """Elenco di una collezione con ricerca, filtri, nuovo / modifica / elimina e azioni sue."""

        def __init__(self, app, coll):
            sch = RG.SCHEMA[coll]
            super().__init__(app, sch["icona"] + "  " + sch["titolo"])
            self.app, self.coll, self.sch = app, coll, sch
            self.geometry("1020x600")
            top = ttk.Frame(self, padding=(14, 12, 14, 4))
            top.pack(fill="x")
            ttk.Label(top, text="Cerca").pack(side="left")
            self.var_cerca = tk.StringVar()
            ttk.Entry(top, textvariable=self.var_cerca, width=26).pack(side="left", padx=(6, 14))
            self.var_cerca.trace_add("write", lambda *a: self.aggiorna())
            self.filtri_var = {}
            sedi = list(app.db.sedi())
            for k in sch["filtri"]:
                if k.startswith("@"):
                    v = tk.BooleanVar(value=False)
                    testo = "Solo sotto soglia" if k == "@sotto_soglia" else "Solo senza apparecchio"
                    ttk.Checkbutton(top, text=testo, variable=v, command=self.aggiorna).pack(side="left", padx=(0, 10))
                else:
                    campo = next(c for c in sch["campi"] if c["k"] == k)
                    valori = ["Tutti"] + (campo["opz"] if campo["t"] == "s" else sedi)
                    v = tk.StringVar(value="Tutti")
                    ttk.Label(top, text=RG.etichetta_colonna(coll, k)).pack(side="left")
                    cb = ttk.Combobox(top, textvariable=v, values=valori, state="readonly", width=16)
                    cb.pack(side="left", padx=(6, 12))
                    v.trace_add("write", lambda *a: self.aggiorna())
                self.filtri_var[k] = v
            azioni = ttk.Frame(self, padding=(14, 2, 14, 6))
            azioni.pack(fill="x")
            ttk.Button(azioni, text="＋ Nuovo", style="Save.TButton", command=self.nuovo).pack(side="left")
            ttk.Button(azioni, text="Modifica", command=self.modifica).pack(side="left", padx=(8, 0))
            ttk.Button(azioni, text="Elimina", command=self.elimina).pack(side="left", padx=(8, 0))
            for etichetta, metodo in AZIONI.get(coll, []):
                ttk.Button(azioni, text=etichetta, command=getattr(self, metodo)).pack(side="left", padx=(8, 0))
            ttk.Button(azioni, text="PDF dell'elenco…", command=self.pdf_elenco).pack(side="right")
            cols = sch["colonne"]
            fr = ttk.Frame(self, padding=(14, 0, 14, 0))
            fr.pack(fill="both", expand=True)
            self.tree = ttk.Treeview(fr, columns=cols, show="headings", selectmode="browse")
            for k in cols:
                self.tree.heading(k, text=RG.etichetta_colonna(coll, k))
                self.tree.column(k, width=130 if k not in ("motivo", "note") else 220, anchor="w")
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            self.tree.configure(yscrollcommand=sb.set)
            sb.pack(side="right", fill="y")
            self.tree.pack(side="left", fill="both", expand=True)
            for stato, colore in COLORI_STATO.items():
                self.tree.tag_configure("st_" + stato, foreground=colore)
            self.tree.tag_configure("bassa", foreground="#8a5200", background="#fff4cc")
            self.tree.bind("<Double-1>", lambda e: self.modifica())
            self.lbl = ttk.Label(self, style="Hint.TLabel", padding=(14, 6, 14, 10))
            self.lbl.pack(fill="x")
            self.lbl_saldo = None
            if coll == "ore":
                self.lbl_saldo = ttk.Label(self, font=("Segoe UI", 15, "bold"), padding=(14, 0, 14, 0))
                self.lbl_saldo.pack(fill="x", before=fr)
            self.righe = []
            self.aggiorna()

        # ---- elenco ----
        def tutte(self):
            return RG.lista(self.app.db.conn, self.coll)

        def mostrate(self):
            righe = self.tutte()
            filtri = {}
            for k, v in self.filtri_var.items():
                if isinstance(v, tk.BooleanVar):
                    filtri[k] = "1" if v.get() else ""
                else:
                    filtri[k] = "" if v.get() == "Tutti" else v.get()
            righe = RG.filtra(self.coll, righe, filtri)
            cerca = self.var_cerca.get()
            if cerca.strip() and self.coll == "errore":
                return RG.errori_trovati(righe, cerca)         # prima le voci con lo stesso codice, poi le più simili
            if cerca.strip():
                righe = [r for r in righe if RG.corrisponde(self.coll, r["dati"], cerca)]
            return RG.ordina(self.coll, righe)

        def cambi_toner(self):
            """I cambi toner del programma (ognuno lascia un toner o una vaschetta vuoti)."""
            return [{"colore": r["colore"], "data_ora": r["data_ora"]}
                    for r in self.app.db.conn.execute("SELECT colore, data_ora FROM toner")]

        def aggiorna(self):
            self.tree.delete(*self.tree.get_children())
            self.righe = self.mostrate()
            for r in self.righe:
                d = r["dati"]
                tags = []
                if d.get("stato") in COLORI_STATO:
                    tags.append("st_" + d["stato"])
                if self.coll == "materiale" and RG.scorta_bassa(d):
                    tags.append("bassa")
                self.tree.insert("", "end", iid=r["uid"], values=[RG.cella(self.coll, k, d) for k in self.sch["colonne"]], tags=tags)
            extra = {"cambi": self.cambi_toner()} if self.coll == "vuoti" else None
            if self.coll == "assenza" and "assenza_rimaste" in H.RUI:
                extra = {"rimaste": H.RUI["assenza_rimaste"](self.app)}
            self.lbl.configure(text=RG.riepilogo(self.coll, self.righe, extra) + ("  ·  Doppio clic per modificare." if self.righe else "  ·  Premi «Nuovo» per aggiungere."))
            if self.lbl_saldo is not None:
                m = RG.ore_saldo(self.tutte())      # il saldo conta tutte le voci, anche quelle nascoste dai filtri
                self.lbl_saldo.configure(text="Saldo ore: %s  (%s)" % ("0 min" if m == 0 else RG.saldo_it(m), "a tuo credito" if m > 0 else "in debito" if m < 0 else "pari"),
                                         foreground="#14532d" if m > 0 else "#a91b29" if m < 0 else "#1c2733")

        def selezionata(self):
            sel = self.tree.selection()
            if not sel:
                messagebox.showinfo(APP_NAME, "Scegli prima una riga dell'elenco.", parent=self)
                return None
            return RG.prendi(self.app.db.conn, sel[0])

        # ---- azioni comuni ----
        def nuovo(self, preset=None):
            FormRegistro(self, self.app, self.coll, None, on_saved=lambda uid: self.aggiorna(), preset=preset)

        def modifica(self):
            r = self.selezionata()
            if r:
                FormRegistro(self, self.app, self.coll, r, on_saved=lambda uid: self.aggiorna())

        def elimina(self):
            r = self.selezionata()
            if not r:
                return
            if messagebox.askyesno(APP_NAME, "Elimino «%s»?" % RG.titolo(self.coll, r["dati"]), parent=self):
                RG.elimina(self.app.db.conn, r["uid"], H.now_utc_iso())
                self.aggiorna()

        def pdf_elenco(self, path=None):
            path = path or filedialog.asksaveasfilename(parent=self, title="Salva il PDF", defaultextension=".pdf",
                                                        initialfile=self.sch["titolo"] + ".pdf", filetypes=[("PDF", "*.pdf")])
            if not path:
                return None
            cols = self.sch["colonne"]
            rows = [[RG.cella(self.coll, k, r["dati"]) for k in cols] for r in self.righe]
            larghezze = [max(18, int(250 / len(cols)))] * len(cols)
            try:
                H.build_pdf(path, self.sch["titolo"], self.var_cerca.get() or "nessuno", "Voci",
                            [RG.etichetta_colonna(self.coll, k) for k in cols], rows, larghezze, "Niente da mostrare.")
            except Exception as e:
                messagebox.showerror(APP_NAME, "Non riesco a creare il PDF.\n\n%s" % e, parent=self)
                return None
            if hasattr(H, "open_path"):
                H.open_path(path)
            return path

        def copia_numero(self):
            r = self.selezionata()
            if not r:
                return
            numero = r["dati"].get("telefono") or r["dati"].get("cellulare") or r["dati"].get("numero") or ""
            if numero:
                self.clipboard_clear()
                self.clipboard_append(numero)
                messagebox.showinfo(APP_NAME, "Numero copiato: %s" % numero, parent=self)

        # ---- messaggi e guide ----
        def usa_messaggio(self):
            r = self.selezionata()
            if r:
                return UsaMessaggio(self, self.app, r["dati"])

        def manda_guida(self):
            r = self.selezionata()
            if r:
                return MandaGuida(self, self.app, r["dati"])

        # ---- trasferte ----
        def pdf_mese(self):
            PreparaMese(self, lambda anno, mese: self.crea_pdf_mese(anno, mese), "PDF delle trasferte: quale mese?")

        def crea_pdf_mese(self, anno, mese, path=None):
            voci, tot = RG.trasferte_mese(self.tutte(), anno, mese)
            nome = "Trasferte %s %d.pdf" % (RG.MESI[mese - 1], anno)
            path = path or filedialog.asksaveasfilename(parent=self, title="Salva il PDF delle trasferte", defaultextension=".pdf",
                                                        initialfile=nome, filetypes=[("PDF", "*.pdf")])
            if not path:
                return None
            rows = []
            for r in voci:
                d = r["dati"]
                orari = " – ".join(x for x in (d.get("partenza"), d.get("arrivo")) if x)
                rows.append([RG.data_it(d.get("data")), d.get("tipo") or "", " · ".join(x for x in (d.get("sede"), d.get("luogo")) if x),
                             orari, (d.get("mezzo") or "") if (d.get("tipo") or "Trasferta") == "Trasferta" else "",
                             RG.num_it(d.get("km")), RG.num_it(d.get("speso"), True) if d.get("speso") else "",
                             d.get("motivo") or "", ("%d scontrino/i in fondo" % len(d["scontrino"])) if d.get("scontrino") else ""])
            scontrini = [(r["dati"], f) for r in voci for f in (r["dati"].get("scontrino") or [])]
            totale = ("TOTALE: %d %s · %s km · importo speso %s"
                      % (tot["n"], "trasferta" if tot["n"] == 1 else "trasferte", RG.km_testo(tot["km10"]), RG.euro_testo(tot["cent"])))

            def dopo(story, width):
                self._riga_totale(story, width, totale)
                if tot["per_voce"]:
                    resto = tot["cent"] - sum(c for _, c in tot["per_voce"])
                    parti = ["%s %s" % (k, RG.euro_testo(c)) for k, c in tot["per_voce"]]
                    if resto > 0:
                        parti.append("senza dettaglio %s" % RG.euro_testo(resto))
                    self._riga_totale(story, width, "Spese per voce: " + " · ".join(parti))
                if scontrini:
                    self._pagina_scontrini(story, width, scontrini)
            try:
                H.build_pdf(path, "Trasferte di %s %d" % (RG.MESI[mese - 1], anno), "mese di %s %d" % (RG.MESI[mese - 1], anno), "Voci",
                            ["Data", "Tipo", "Dove", "Orario", "Mezzo", "Km", "Speso", "Motivo", "Scontrini"], rows,
                            [22, 22, 50, 28, 26, 16, 22, 56, 26], "Nessuna trasferta in questo mese.", extra=dopo if voci else None)
            except Exception as e:
                messagebox.showerror(APP_NAME, "Non riesco a creare il PDF.\n\n%s" % e, parent=self)
                return None
            if hasattr(H, "open_path"):
                H.open_path(path)
            return path

        @staticmethod
        def _riga_totale(story, width, testo):
            from reportlab.lib import colors
            from reportlab.lib.units import mm
            from reportlab.platypus import Paragraph, Spacer, Table, TableStyle
            from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
            st = ParagraphStyle("tot", parent=getSampleStyleSheet()["Normal"], fontName="Helvetica-Bold", fontSize=11, textColor=colors.HexColor(H.NAVY))
            story.append(Spacer(1, 4 * mm))
            t = Table([[Paragraph(testo, st)]], colWidths=[width])
            t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(H.LIGHT)),
                                   ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor(H.NAVY)),
                                   ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
            story.append(t)

        @staticmethod
        def _pagina_scontrini(story, width, scontrini):
            from reportlab.lib.units import mm
            from reportlab.lib.utils import ImageReader
            from reportlab.platypus import Image, PageBreak, Paragraph, Spacer
            from reportlab.lib.styles import getSampleStyleSheet
            st = getSampleStyleSheet()["Heading3"]
            story.append(PageBreak())
            story.append(Paragraph("Scontrini allegati", getSampleStyleSheet()["Heading2"]))
            for d, f in scontrini:
                try:
                    raw = base64.b64decode(f["data"].split(",", 1)[1])
                    ir = ImageReader(io.BytesIO(raw))
                    w, h = ir.getSize()
                    k = min(110 * mm / w, 130 * mm / h, 1.0 * 110 * mm / w)
                    story.append(Paragraph("%s · %s · %s" % (RG.data_it(d.get("data")), d.get("sede") or d.get("luogo") or "",
                                                          RG.num_it(d.get("speso"), True) if d.get("speso") else ""), st))
                    story.append(Image(io.BytesIO(raw), width=w * k, height=h * k))
                    story.append(Spacer(1, 6 * mm))
                except Exception:
                    continue

        def calendario(self, path=None):
            righe = [r for r in self.tutte() if r["dati"].get("data")]
            if not righe:
                messagebox.showinfo(APP_NAME, "Non c'è niente con una data da mettere nel calendario.", parent=self)
                return None
            path = path or filedialog.asksaveasfilename(parent=self, title="Salva il calendario", defaultextension=".ics",
                                                        initialfile="Trasferte e appuntamenti.ics", filetypes=[("Calendario", "*.ics")])
            if not path:
                return None
            with open(path, "w", encoding="utf-8", newline="") as fh:
                fh.write(RG.ics(righe, adesso()))
            messagebox.showinfo(APP_NAME, "Calendario salvato.\n\nApri il file con doppio clic: Outlook (o il calendario del "
                                          "telefono, se lo mandi via email) aggiunge le voci.", parent=self)
            return path

        # ---- ferie e permessi ----
        def modulo_word(self):
            """Crea il modulo Word della richiesta scelta: il tuo modello con i campi compilati e la firma in fondo (tabelle allineate, bordi neri)."""
            r = self.selezionata()
            if r and "assenza_crea_word" in H.RUI:
                return H.RUI["assenza_crea_word"](self, self.app, r["dati"])
            if r:
                messagebox.showinfo(APP_NAME, "In questa copia del programma mancano i file assenze.py, assenze_modello.py e assenze_ui.py.", parent=self)

        def mail_modulo(self):
            """Crea il modulo Word della richiesta scelta e apre la mail già scritta, con il modulo da allegare."""
            r = self.selezionata()
            if r and "assenza_mail" in H.RUI:
                return H.RUI["assenza_mail"](self, self.app, r["dati"])
            if r:
                messagebox.showinfo(APP_NAME, "In questa copia del programma mancano i file assenze.py, ferie.py e assenze_ui.py.", parent=self)

        def _assenza_stato(self, stato):
            r = self.selezionata()
            if not r:
                return
            d = dict(r["dati"])
            d["stato"] = stato
            RG.salva(self.app.db.conn, "assenza", d, uid=r["uid"], modificato=H.now_utc_iso(), oggi=oggi())
            self.aggiorna()

        def segna_inviata(self):
            self._assenza_stato("Inviata")

        def segna_approvata(self):
            self._assenza_stato("Approvata")

        def segna_rifiutata_ass(self):
            self._assenza_stato("Rifiutata")

        # ---- banco di lavoro ----
        def segna_arrivata(self):
            """Spedizioni: un tocco e diventa «Arrivato», con la data di oggi."""
            r = self.selezionata()
            if not r:
                return
            d = dict(r["dati"])
            if d.get("stato") == "Arrivato":
                messagebox.showinfo(APP_NAME, "Questa spedizione è già segnata come arrivata.", parent=self)
                return
            d["stato"] = "Arrivato"
            d["arrivo"] = d.get("arrivo") or oggi()
            RG.salva(self.app.db.conn, "spedizione", d, uid=r["uid"], modificato=H.now_utc_iso(), oggi=oggi())
            self.aggiorna()

        def _accesso_stato(self, stato):
            """Accessi e abilitazioni: un tocco cambia lo stato e scrive la data di oggi (per «Richiesto» la toglie)."""
            r = self.selezionata()
            if not r:
                return
            d = dict(r["dati"])
            if d.get("stato") == stato:
                messagebox.showinfo(APP_NAME, "Questa richiesta è già «%s»." % stato, parent=self)
                return
            d["stato"] = stato
            d["chiusa"] = oggi()
            RG.salva(self.app.db.conn, "accesso", d, uid=r["uid"], modificato=H.now_utc_iso(), oggi=oggi())
            self.aggiorna()

        def segna_concessa(self):
            self._accesso_stato("Concesso")

        def segna_rifiutata(self):
            self._accesso_stato("Rifiutato")

        def segna_revocata(self):
            self._accesso_stato("Revocato")

        def ritiro_adesso(self):
            """Toner vuoti: apre un «Ritiro» con già scritti i numeri che risultano in ufficio (li puoi correggere)."""
            c = RG.vuoti_conta(self.cambi_toner(), self.tutte())
            if not c["toner"] and not c["vaschette"]:
                messagebox.showinfo(APP_NAME, "Secondo i cambi toner registrati non ci sono toner vuoti in ufficio.\n"
                                    "Se ce ne sono, aggiungi prima una voce «Già in ufficio (partenza)» con i numeri veri.", parent=self)
                return
            self.nuovo(preset={"tipo": "Ritiro", "data": oggi(), "toner": str(c["toner"]), "vaschette": str(c["vaschette"])})

        def avanza(self):
            r = self.selezionata()
            if not r:
                return
            nuovo = RG.banco_prossimo(r["dati"].get("stato"))
            if nuovo == r["dati"].get("stato"):
                messagebox.showinfo(APP_NAME, "È già «%s»: non c'è uno stato dopo." % nuovo, parent=self)
                return
            dati_nuovi = RG.banco_imposta(r["dati"], nuovo, adesso())
            RG.salva(self.app.db.conn, "banco", dati_nuovi, uid=r["uid"], modificato=H.now_utc_iso(), oggi=oggi())
            self.aggiorna()
            if nuovo == "Consegnato" and messagebox.askyesno(
                    APP_NAME, "Consegnato.\n\nCreo adesso il verbale di consegna, già compilato con la persona e l'apparato?",
                    parent=self):
                self.verbale_banco({"uid": r["uid"], "dati": dati_nuovi})

        def verbale_banco(self, r=None):
            """Dal banco di lavoro: verbale di consegna e presa in carico con persona, apparato e ticket già scritti."""
            r = r or self.selezionata()
            if not r:
                return
            d = r["dati"]
            tipologia = {"PC": "Notebook", "Cellulare": "Smartphone"}.get(d.get("tipo"), "Altro")
            nome = d.get("persona") or ""
            u = self.app.users_by_key.get(H.key_name(nome)) if nome else None
            mat = (u["matricola"] if u is not None and "matricola" in u.keys() else "") or ""
            ini = {"tipologia": tipologia, "marca_modello": d.get("modello") or "", "seriale": d.get("seriale") or "",
                   "utente": ("%s (matricola %s)" % (nome, mat)) if (nome and mat) else nome,
                   "inc": H.VX.chiave_ticket(d.get("ticket")) if getattr(H, "VX", None) else ""}
            self.app.new_verbale("presa_in_carico", ini)

        # ---- checklist ----
        def modello(self):
            ModelloChecklist(self, self.app)

        def word_restituzione(self):
            """Dalla checklist di cessazione: il Word di restituzione apparati per quella persona."""
            r = self.selezionata()
            if not r:
                return
            d = r["dati"]
            if d.get("tipo") != "Cessazione" and not messagebox.askyesno(
                    APP_NAME, "Questa è una checklist di «%s». Il Word di restituzione serve di solito per le cessazioni.\n\n"
                              "Lo creo lo stesso?" % (d.get("tipo") or "nuovo arrivo"), parent=self):
                return
            nome = d.get("persona") or ""
            if not nome:
                messagebox.showinfo(APP_NAME, "Questa checklist non ha il nome della persona: aprila con «Modifica» e scegli la persona.",
                                    parent=self)
                return
            iso = d.get("data") or ""
            data_it = "%s/%s/%s" % (iso[8:10], iso[5:7], iso[:4]) if len(iso) >= 10 and iso[4] == "-" else iso
            self.app.word_restituzione(nome, data_it or None)

        # ---- magazzino ----
        def consegna(self):
            r = self.selezionata()
            if r:
                ConsegnaMateriale(self, self.app, r, -1, lambda nuovo, chi, delta: self._dopo_consegna(nuovo, chi, delta))

        def _dopo_consegna(self, nuovo, chi, delta):
            self.aggiorna()
            if not chi or delta >= 0:
                return
            n = -delta
            if messagebox.askyesno(APP_NAME, "Consegnato.\n\nMetto il pezzo nel verbale di assegnazione di %s?" % chi, parent=self):
                u = self.app.users_by_key.get(H.key_name(chi))
                mat = (u["matricola"] if u is not None and "matricola" in u.keys() else "") or ""
                nome = nuovo.get("nome", "")
                self.app.new_verbale("assegnazione", {"utente": chi, "matricola": mat, "dotazione": [
                    {"tipo": "Altro", "modello": nome + (" (x%d)" % n if n > 1 else ""), "codice": "", "iccid": "", "numero": ""}]})

        def carico(self):
            r = self.selezionata()
            if r:
                ConsegnaMateriale(self, self.app, r, +1, lambda *a: self.aggiorna())

    class GiroDialog(ModalDialog):
        """Il giro delle stampanti registrato dal telefono: com'era ogni stampante, errori, foto, ticket aperti."""

        def __init__(self, app):
            super().__init__(app, "🖨  Giro delle stampanti")
            self.app = app
            self.geometry("1100x560")
            top = ttk.Frame(self, padding=(14, 12, 14, 4))
            top.pack(fill="x")
            ttk.Label(top, text="Cerca").pack(side="left")
            self.var_cerca = tk.StringVar()
            ttk.Entry(top, textvariable=self.var_cerca, width=26).pack(side="left", padx=(6, 14))
            self.var_cerca.trace_add("write", lambda *a: self.aggiorna())
            self.var_prob = tk.BooleanVar(value=False)
            ttk.Checkbutton(top, text="Solo problemi (non «OK»)", variable=self.var_prob, command=self.aggiorna).pack(side="left", padx=(0, 10))
            self.var_tk = tk.BooleanVar(value=False)
            ttk.Checkbutton(top, text="Solo con ticket aperto", variable=self.var_tk, command=self.aggiorna).pack(side="left")
            azioni = ttk.Frame(self, padding=(14, 2, 14, 6))
            azioni.pack(fill="x")
            ttk.Button(azioni, text="Apri le foto", command=self.apri_foto).pack(side="left")
            ttk.Button(azioni, text="📖 Aggiungi al libretto errori…", command=self.al_libretto).pack(side="left", padx=(8, 0))
            ttk.Button(azioni, text="Elimina", command=self.elimina).pack(side="left", padx=(8, 0))
            cols = ("quando", "edificio", "piano", "stampante", "stato", "errore", "ticket", "ticket_ora")
            nomi = {"quando": "Quando", "edificio": "Edificio", "piano": "Piano", "stampante": "Stampante", "stato": "Com'era",
                    "errore": "Cosa dava", "ticket": "Ticket", "ticket_ora": "Ticket aperto il"}
            fr = ttk.Frame(self, padding=(14, 0, 14, 0))
            fr.pack(fill="both", expand=True)
            self.tree = ttk.Treeview(fr, columns=cols, show="headings", selectmode="browse")
            for k in cols:
                self.tree.heading(k, text=nomi[k])
                self.tree.column(k, width=240 if k == "errore" else 120, anchor="w")
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            self.tree.configure(yscrollcommand=sb.set)
            sb.pack(side="right", fill="y")
            self.tree.pack(side="left", fill="both", expand=True)
            self.tree.tag_configure("prob", foreground="#8a5200")
            self.tree.tag_configure("rosso", foreground="#a91b29")
            self.lbl = ttk.Label(self, style="Hint.TLabel", padding=(14, 6, 14, 2), wraplength=980, justify="left")
            self.lbl.pack(fill="x")
            self.lbl_libretto = ttk.Label(self, padding=(14, 0, 14, 10), wraplength=980, justify="left", foreground="#14532d")
            self.lbl_libretto.pack(fill="x")
            self.tree.bind("<<TreeviewSelect>>", lambda e: self.mostra_libretto())
            self.righe, self.mostrate = [], []
            self.aggiorna()

        def voce_libretto(self, r):
            """La voce del libretto errori che parla del primo codice scritto nel controllo (la più recente), o None."""
            for k in RG.codici_nel_testo(r["errore"]):
                for v in RG.errori_trovati(RG.lista(self.app.db.conn, "errore"), k):
                    if RG.chiave_errore(v["dati"].get("codice")) == k:
                        return v
            return None

        def mostra_libretto(self):
            r = self.selezionata()
            v = self.voce_libretto(r) if r else None
            if not v:
                self.lbl_libretto.configure(text="")
                return
            d = v["dati"]
            self.lbl_libretto.configure(text="📖 Già nel libretto: %s%s%s" % (
                d.get("codice"), (" (%s)" % RG.data_it(d["data"])) if d.get("data") else "",
                (" - " + d["soluzione"].replace("\n", " ")[:200]) if d.get("soluzione") else " - senza soluzione scritta"))

        def al_libretto(self):
            """Porta il controllo nel libretto errori: codice, cosa dava, stampante, foto e ticket già scritti."""
            r = self.selezionata()
            if not r:
                messagebox.showinfo(APP_NAME, "Seleziona prima un controllo con un errore.", parent=self)
                return
            codici = RG.codici_nel_testo(r["errore"])
            preset = {"codice": codici[0] if codici else "", "significato": r["errore"], "data": (r["quando"] or "")[:10],
                      "stampante": " ".join(x for x in (r["stampante"], ("S/N " + r["seriale"]) if r["seriale"] else "") if x),
                      "ticket": r["ticket"], "foto": [f for f in r["foto"][:4] if isinstance(f, dict)]}
            FormRegistro(self, self.app, "errore", None, on_saved=lambda uid: self.mostra_libretto(), preset=preset)

        def aggiorna(self):
            self.righe = giro_righe(self.app.db.conn, RG)
            cerca = self.var_cerca.get().strip().casefold()
            self.mostrate = []
            for r in self.righe:
                if self.var_prob.get() and r["stato"] == "OK":
                    continue
                if self.var_tk.get() and not r["ticket"]:
                    continue
                if cerca and cerca not in " ".join(str(r[k]) for k in ("edificio", "stampante", "seriale", "stato", "errore", "ticket", "note")).casefold():
                    continue
                self.mostrate.append(r)
            self.tree.delete(*self.tree.get_children())
            for r in self.mostrate:
                tag = ("rosso",) if r["ticket"] else (("prob",) if r["stato"] != "OK" else ())
                self.tree.insert("", "end", iid=r["uid"], tags=tag, values=(
                    H.fmt_dt(r["quando"]) if r["quando"] else "", r["edificio"],
                    H.floor_label(r["piano"]) if r["piano"] is not None else "", r["stampante"], r["stato"],
                    (r["errore"] + ("  📷%d" % len(r["foto"]) if r["foto"] else "")), r["ticket"],
                    H.fmt_dt(r["ticket_ora"]) if r["ticket_ora"] else ""))
            aperti = sum(1 for r in self.righe if r["ticket"])
            self.lbl.configure(text="%d controlli su %d · con ticket aperto: %d. Il giro si fa col telefono (Altro › Giro delle stampanti)."
                               % (len(self.mostrate), len(self.righe), aperti))

        def selezionata(self):
            sel = self.tree.selection()
            return next((r for r in self.mostrate if sel and r["uid"] == sel[0]), None)

        def apri_foto(self, destinazione=None):
            r = self.selezionata()
            if not r:
                messagebox.showinfo(APP_NAME, "Seleziona prima una riga.", parent=self)
                return []
            if not r["foto"]:
                messagebox.showinfo(APP_NAME, "Questo controllo non ha foto.", parent=self)
                return []
            import tempfile
            cartella = destinazione or tempfile.mkdtemp(prefix="giro_")
            os.makedirs(cartella, exist_ok=True)
            percorsi = []
            for i, f in enumerate(r["foto"], 1):
                try:
                    dati = base64.b64decode(f["data"].split(",", 1)[1])
                except (KeyError, IndexError, ValueError):
                    continue
                p = os.path.join(cartella, "giro_%s_%d.jpg" % (r["uid"], i))
                with open(p, "wb") as fh:
                    fh.write(dati)
                percorsi.append(p)
            if percorsi and destinazione is None:
                H.open_path(percorsi[0])
            return percorsi

        def elimina(self):
            r = self.selezionata()
            if r and messagebox.askyesno(APP_NAME, "Eliminare questo controllo?", parent=self):
                RG.elimina(self.app.db.conn, r["uid"], H.now_utc_iso())
                self.aggiorna()


    class TrovaDialog(ModalDialog):
        """«Trova sulla pianta»: scrivi il cognome, vedi piano, stanza e postazione e la stanza cerchiata sulla pianta."""

        def __init__(self, app):
            super().__init__(app, "📍  Trova sulla pianta")
            self.app = app
            self.geometry("920x640")
            top = ttk.Frame(self, padding=(14, 12, 14, 4))
            top.pack(fill="x")
            ttk.Label(top, text="Cognome (e nome, se serve)").pack(side="left")
            self.var_q = tk.StringVar()
            self.ent = ttk.Entry(top, textvariable=self.var_q, width=30)
            self.ent.pack(side="left", padx=(8, 0))
            self.var_q.trace_add("write", lambda *a: self.cerca())
            self.ent.bind("<Return>", lambda e: self.mostra(0))
            corpo = ttk.Frame(self, padding=(14, 6, 14, 10))
            corpo.pack(fill="both", expand=True)
            sx = ttk.Frame(corpo)
            sx.pack(side="left", fill="y")
            self.lista = tk.Listbox(sx, width=30, height=18, exportselection=False, activestyle="none")
            self.lista.pack(fill="y", expand=True)
            self.lista.bind("<<ListboxSelect>>", lambda e: self.mostra())
            dx = ttk.Frame(corpo, padding=(12, 0, 0, 0))
            dx.pack(side="left", fill="both", expand=True)
            self.lbl_nome = ttk.Label(dx, text="", font=("Segoe UI", 14, "bold"))
            self.lbl_nome.pack(anchor="w")
            self.lbl_dove = ttk.Label(dx, text="Scrivi le prime lettere del cognome.", wraplength=520, justify="left")
            self.lbl_dove.pack(anchor="w", pady=(2, 6))
            self.lbl_altri = ttk.Label(dx, text="", style="Hint.TLabel", wraplength=520, justify="left")
            self.lbl_altri.pack(anchor="w")
            self.canvas = tk.Canvas(dx, bg="#ffffff", highlightthickness=1, highlightbackground="#d5dde6")
            self.canvas.pack(fill="both", expand=True, pady=(8, 0))
            self.trovati, self.sel, self._img = [], None, None
            self.ent.focus_set()

        def cerca(self):
            self.trovati = trova_persone(self.app.db.conn, self.var_q.get())
            self.lista.delete(0, "end")
            for x in self.trovati:
                self.lista.insert("end", x["nome"] + ("" if x["stanza_uid"] else "  (senza stanza)"))
            self.sel = None
            self.lbl_nome.configure(text="")
            self.lbl_altri.configure(text="")
            self.canvas.delete("all")
            if not self.var_q.get().strip():
                self.lbl_dove.configure(text="Scrivi le prime lettere del cognome.")
            elif not self.trovati:
                self.lbl_dove.configure(text="Nessuna persona con questo nome.")
            else:
                self.lbl_dove.configure(text="Scegli la persona nell'elenco.")
            if len(self.trovati) == 1:
                self.mostra(0)

        def mostra(self, indice=None):
            if indice is None:
                sel = self.lista.curselection()
                if not sel:
                    return
                indice = sel[0]
            if not (0 <= indice < len(self.trovati)):
                return
            x = self.trovati[indice]
            self.sel = x
            self.lbl_nome.configure(text=x["nome"])
            self.canvas.delete("all")
            self._img = None
            if not x["stanza_uid"]:
                self.lbl_dove.configure(text="Nessuna stanza assegnata. Assegnala da Sedi e piani › Piani e stanze.")
                self.lbl_altri.configure(text="")
                return
            self.lbl_dove.configure(text="%s · %s · stanza %s%s" % (x["edificio"], H.floor_label(x["piano"]), x["codice"],
                                                                      (" · postazione %d" % x["numero"]) if x["numero"] else ""))
            self.lbl_altri.configure(text=("Nella stessa stanza: " + ", ".join(x["altri"])) if x["altri"] else "")
            path = ""
            pi = self.app.db.pianta_of(x["edificio_id"], x["piano"])
            if pi and pi["file"]:
                cand = os.path.join(H.piante_root(), *pi["file"].split("/"))
                path = cand if os.path.isfile(cand) else ""
            if path and x["px"] is not None and x["py"] is not None:
                info = pianta_con_segno(path, x["px"], x["py"], x["codice"], 640)
                if info:
                    try:
                        self._img = tk.PhotoImage(data=info[0])
                    except Exception:
                        self._img = None
                    if self._img is not None:
                        self.canvas.create_image(4, 4, image=self._img, anchor="nw")
                        return
            self.canvas.create_text(12, 12, anchor="nw", width=520, fill="#5a6b7c", font=("Segoe UI", 10),
                                    text=("Su questa pianta la stanza non è ancora segnata." if path
                                          else "Per questo piano non c'è ancora la foto della pianta.")
                                    + " Piano e stanza qui sopra sono comunque giusti.")


    class AnnotaDialog(ModalDialog):
        """Disegna sulla foto: frecce, cerchi, rettangoli, a mano libera e scritte. Il risultato è una nuova foto (data URL)."""

        MAXW, MAXH = 820, 520

        def __init__(self, parent, data_url):
            super().__init__(parent, "✏  Disegna sulla foto")
            self.data_url = data_url
            self.risultato = None
            self.forme = []
            self.strumento = tk.StringVar(value="freccia")
            self.colore = COLORI_FOTO["rosso"]
            self._start, self._pts, self._img = None, [], None
            self.dw, self.dh = 600, 400
            b64 = None
            try:
                from PIL import Image, ImageOps
                raw = base64.b64decode(data_url.split(",", 1)[1])
                im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
                k = min(self.MAXW / im.width, self.MAXH / im.height, 1.0)
                self.dw, self.dh = max(1, int(im.width * k)), max(1, int(im.height * k))
                im = im.resize((self.dw, self.dh))
                buf = io.BytesIO()
                im.save(buf, "PNG")
                b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            except Exception:
                b64 = None
            barra = ttk.Frame(self, padding=(12, 10, 12, 4))
            barra.pack(fill="x")
            for chiave, testo in (("freccia", "➜ Freccia"), ("cerchio", "◯ Cerchio"), ("rettangolo", "▭ Rettangolo"),
                                  ("penna", "✎ A mano"), ("testo", "A Scritta")):
                ttk.Radiobutton(barra, text=testo, value=chiave, variable=self.strumento).pack(side="left", padx=(0, 8))
            col = ttk.Frame(self, padding=(12, 0, 12, 4))
            col.pack(fill="x")
            ttk.Label(col, text="Colore").pack(side="left")
            for nome in COLORI_FOTO:
                ttk.Button(col, text=nome.capitalize(), width=8, command=lambda n=nome: self.scegli_colore(n)).pack(side="left", padx=(6, 0))
            ttk.Button(col, text="Annulla l'ultimo segno", command=self.annulla_ultimo).pack(side="left", padx=(18, 0))
            ttk.Button(col, text="Pulisci tutto", command=self.pulisci).pack(side="left", padx=(6, 0))
            self.canvas = tk.Canvas(self, width=self.dw, height=self.dh, bg="#ffffff", highlightthickness=0, cursor="crosshair")
            self.canvas.pack(padx=12, pady=6)
            if b64:
                try:
                    self._img = tk.PhotoImage(data=b64)
                except Exception:
                    self._img = None
            self.canvas.bind("<ButtonPress-1>", self.premi)
            self.canvas.bind("<B1-Motion>", self.trascina)
            self.canvas.bind("<ButtonRelease-1>", self.rilascia)
            piede = ttk.Frame(self, padding=(12, 4, 12, 12))
            piede.pack(fill="x")
            ttk.Button(piede, text="Salva la foto", command=self.salva).pack(side="right")
            ttk.Button(piede, text="Annulla", command=self.destroy).pack(side="right", padx=(0, 8))
            self.ridisegna()

        def scegli_colore(self, nome):
            self.colore = COLORI_FOTO[nome]

        def _frazione(self, ev):
            return (min(1.0, max(0.0, ev.x / float(self.dw))), min(1.0, max(0.0, ev.y / float(self.dh))))

        def premi(self, ev):
            self._start = self._frazione(ev)
            self._pts = [self._start]
            if self.strumento.get() == "testo":
                testo = H.chiedi_testo(self, "Scritta", "Cosa scrivo sulla foto?")
                if testo and testo.strip():
                    self.forme.append({"t": "testo", "p": [round(self._start[0], 4), round(self._start[1], 4)],
                                       "s": testo.strip()[:60], "c": self.colore})
                self._start = None
                self.ridisegna()

        def trascina(self, ev):
            if not self._start:
                return
            self._pts.append(self._frazione(ev))
            self.ridisegna(self._forma_in_corso())

        def _forma_in_corso(self):
            t = self.strumento.get()
            if t == "penna":
                piatti = [round(v, 4) for p in self._pts[::2] + self._pts[-1:] for v in p]
                return {"t": "penna", "p": piatti, "c": self.colore}
            a, b = self._start, self._pts[-1]
            return {"t": t, "p": [round(a[0], 4), round(a[1], 4), round(b[0], 4), round(b[1], 4)], "c": self.colore}

        def rilascia(self, ev):
            if not self._start or self.strumento.get() == "testo":
                return
            self._pts.append(self._frazione(ev))
            f = self._forma_in_corso()
            a, b = self._start, self._pts[-1]
            if abs(a[0] - b[0]) + abs(a[1] - b[1]) > 0.01:
                self.forme.append(f)
            self._start, self._pts = None, []
            self.ridisegna()

        def annulla_ultimo(self):
            if self.forme:
                self.forme.pop()
            self.ridisegna()

        def pulisci(self):
            self.forme = []
            self.ridisegna()

        def ridisegna(self, extra=None):
            c = self.canvas
            c.delete("all")
            if self._img is not None:
                c.create_image(0, 0, image=self._img, anchor="nw")
            for f in self.forme + ([extra] if extra else []):
                p, col, t = f.get("p") or [], f.get("c") or "#d4001a", f.get("t")
                if t == "freccia" and len(p) == 4:
                    c.create_line(p[0] * self.dw, p[1] * self.dh, p[2] * self.dw, p[3] * self.dh, fill=col, width=4, arrow="last", arrowshape=(18, 22, 8))
                elif t == "cerchio" and len(p) == 4:
                    c.create_oval(p[0] * self.dw, p[1] * self.dh, p[2] * self.dw, p[3] * self.dh, outline=col, width=4)
                elif t == "rettangolo" and len(p) == 4:
                    c.create_rectangle(p[0] * self.dw, p[1] * self.dh, p[2] * self.dw, p[3] * self.dh, outline=col, width=4)
                elif t == "penna" and len(p) >= 4:
                    c.create_line(*[v * (self.dw if i % 2 == 0 else self.dh) for i, v in enumerate(p)], fill=col, width=4, smooth=True)
                elif t == "testo" and len(p) == 2:
                    c.create_text(p[0] * self.dw, p[1] * self.dh, text=f.get("s", ""), anchor="nw", fill=col, font=("Segoe UI", 16, "bold"))

        def salva(self):
            if self.forme:
                self.risultato = render_annotazioni(self.data_url, self.forme)
            self.destroy()

    def annota_foto(parent, data_url):
        """Apre la finestra per disegnare sulla foto. Torna la nuova foto (data URL) oppure None se non è cambiato niente."""
        dlg = AnnotaDialog(parent, data_url)
        parent.wait_window(dlg)
        return dlg.risultato

    H.annota_foto = annota_foto

    class FotoServiceNowDialog(ModalDialog):
        """Foto per ServiceNow: scegli le foto, scrivi INC…, le ridimensiona e le rinomina INC0012345_1.jpg, _2…"""

        def __init__(self, app):
            super().__init__(app, "📎  Foto per ServiceNow")
            self.app = app
            self.geometry("640x460")
            self.percorsi = []
            top = ttk.Frame(self, padding=(14, 12, 14, 4))
            top.pack(fill="x")
            ttk.Label(top, text="Numero del ticket").pack(side="left")
            self.var_inc = tk.StringVar()
            ttk.Entry(top, textvariable=self.var_inc, width=18).pack(side="left", padx=(8, 0))
            ttk.Label(self, style="Hint.TLabel", padding=(14, 0, 14, 4), wraplength=600, justify="left",
                      text="Le foto vengono rimpicciolite e rinominate INC0012345_1.jpg, INC0012345_2.jpg… pronte da allegare al ticket.").pack(fill="x")
            az = ttk.Frame(self, padding=(14, 4, 14, 4))
            az.pack(fill="x")
            ttk.Button(az, text="Scegli le foto…", command=self.scegli).pack(side="left")
            ttk.Button(az, text="Disegna sopra la selezionata…", command=self.disegna).pack(side="left", padx=(8, 0))
            ttk.Button(az, text="Togli", command=self.togli).pack(side="left", padx=(8, 0))
            self.lista = tk.Listbox(self, height=10, exportselection=False, activestyle="none")
            self.lista.pack(fill="both", expand=True, padx=14, pady=6)
            self.msg = ttk.Label(self, text="", wraplength=600, justify="left")
            self.msg.pack(fill="x", padx=14)
            ttk.Button(self, text="Prepara le foto…", command=self.prepara).pack(anchor="e", padx=14, pady=10)

        def _ridisegna(self):
            self.lista.delete(0, "end")
            for i, f in enumerate(self.percorsi, 1):
                self.lista.insert("end", "%d. %s" % (i, os.path.basename(f) if not str(f).startswith("data:") else "foto disegnata"))

        def scegli(self, percorsi=None):
            percorsi = percorsi or filedialog.askopenfilenames(parent=self, title="Scegli le foto",
                                                               filetypes=[("Foto", "*.jpg *.jpeg *.png *.bmp *.webp"), ("Tutti i file", "*.*")])
            for p in percorsi or []:
                self.percorsi.append(p)
            self._ridisegna()

        def _indice(self):
            sel = self.lista.curselection()
            return sel[0] if sel else (len(self.percorsi) - 1 if self.percorsi else None)

        def togli(self):
            i = self._indice()
            if i is not None:
                del self.percorsi[i]
                self._ridisegna()

        def disegna(self):
            i = self._indice()
            if i is None:
                return
            f = self.percorsi[i]
            try:
                dati = f if str(f).startswith("data:") else foto_da_file(f, px=1600, massimo=4000000)["data"]
            except ValueError as e:
                messagebox.showwarning(APP_NAME, str(e), parent=self)
                return
            nuova = H.annota_foto(self, dati)
            if nuova:
                self.percorsi[i] = nuova
                self._ridisegna()

        def prepara(self, cartella=None):
            try:
                inc = inc_valido(self.var_inc.get())
                if not inc:
                    raise ValueError("Scrivi il numero del ticket com'è in ServiceNow: INC e le cifre (per esempio INC0012345).")
                if not self.percorsi:
                    raise ValueError("Scegli almeno una foto.")
                cartella = cartella or filedialog.askdirectory(parent=self, title="Dove salvo le foto?")
                if not cartella:
                    return []
                scritti = prepara_foto_servicenow(self.percorsi, inc, cartella)
            except ValueError as e:
                self.msg.configure(text=str(e))
                return []
            self.msg.configure(text="Fatto: %s." % ", ".join(os.path.basename(x) for x in scritti))
            H.open_path(os.path.dirname(scritti[0]))
            return scritti


    class AiutoDialog(ModalDialog):
        """Aiuto › Come si usa: a sinistra l'elenco delle guide, a destra i passi."""

        def __init__(self, app, novita=""):
            super().__init__(app, "Come si usa")
            self.geometry("940x600")
            self.guide = ([("Novità di questa versione", [r for r in novita.splitlines() if r.strip()])] if novita else []) + list(GUIDE_PC)
            corpo = ttk.Frame(self, padding=14)
            corpo.pack(fill="both", expand=True)
            self.lista = tk.Listbox(corpo, width=36, exportselection=False, activestyle="none")
            self.lista.pack(side="left", fill="y")
            for t, _ in self.guide:
                self.lista.insert("end", t if len(t) < 40 else t[:37] + "…")
            self.lista.bind("<<ListboxSelect>>", lambda e: self.mostra())
            dx = ttk.Frame(corpo, padding=(14, 0, 0, 0))
            dx.pack(side="left", fill="both", expand=True)
            self.titolo = ttk.Label(dx, text="", font=("Segoe UI", 14, "bold"), wraplength=560, justify="left")
            self.titolo.pack(anchor="w")
            self.testo = tk.Text(dx, wrap="word", height=22, relief="flat", font=("Segoe UI", 10))
            self.testo.pack(fill="both", expand=True, pady=(8, 0))
            ttk.Label(dx, style="Hint.TLabel", wraplength=560, justify="left",
                      text="I video passo-passo sono sul telefono: Altro › Aiuto.").pack(anchor="w", pady=(8, 0))
            self.mostra(0)

        def mostra(self, indice=None):
            if indice is None:
                sel = self.lista.curselection()
                if not sel:
                    return
                indice = sel[0]
            if not (0 <= indice < len(self.guide)):
                return
            titolo, passi = self.guide[indice]
            self.titolo.configure(text=titolo)
            self.testo.configure(state="normal")
            self.testo.delete("1.0", "end")
            self.testo.insert("1.0", "\n\n".join("%d.  %s" % (i, p) for i, p in enumerate(passi, 1)) if novita_sono_passi(titolo) else "\n".join(passi))
            self.testo.configure(state="disabled")


    class PresenzeDialog(ModalDialog):
        """Foglio presenze del mese (Presidio INAIL di Firenze): mese e anno, un tocco su ogni giorno per cambiarlo,
        poi l'Excel identico al modello. Il file lo crea presenze.py (copia fedele del codice della pagina originale)."""
        COLORI = {"L": ("#eaf3fb", "#002D5C"), "F": ("#e6f4ea", "#14532d"), "M": ("#fde8ea", "#a91b29"), "V": ("#f2f4f7", "#7c8896")}
        BREVI = {"Festa del Lavoro": "Lavoro", "Festa della Repubblica": "Repubblica", "Santo Stefano": "S. Stefano",
                 "San Francesco": "S.Francesco", "San Giovanni": "S. Giovanni"}

        def __init__(self, app):
            super().__init__(app, "📅  Presenze del mese")
            import presenze as PRS
            self.PRS = PRS
            self.app = app
            oggi_d = date.today()
            self.y, self.m, self.stati = oggi_d.year, oggi_d.month - 1, []
            # i pulsanti principali stanno in una barra fissa in fondo; tutto il resto scorre
            # (rotellina o barra a destra), cosi' la finestra non esce mai dallo schermo.
            outer = ttk.Frame(self)
            outer.pack(fill="both", expand=True)
            fine = ttk.Frame(outer, padding=(16, 8, 16, 10))
            fine.pack(side="bottom", fill="x")
            self.barra_fissa = fine
            self.sf = H.ScrollFrame(outer)
            self.sf.pack(fill="both", expand=True)
            body = self.sf.inner
            self.bind("<MouseWheel>", self._rotella, add="+")
            ttk.Label(body, style="Hint.TLabel", wraplength=640, justify="left",
                      text="Foglio presenze del Presidio INAIL di Firenze. Scegli mese e anno: sabati, domeniche e festivi si sistemano da soli. "
                           "Clicca un giorno per cambiarlo (8 ord. → 8 ferie → 8 malattia → vuoto), poi crea l'Excel identico al modello.").pack(anchor="w")
            bar = ttk.Frame(body)
            bar.pack(fill="x", pady=(10, 6))
            ttk.Button(bar, text="‹", width=3, command=lambda: self.sposta(-1)).pack(side="left")
            self.var_m = tk.StringVar()
            self.var_a = tk.StringVar()
            cm = ttk.Combobox(bar, textvariable=self.var_m, values=PRS.NOMI, state="readonly", width=12)
            cm.pack(side="left", padx=6)
            cm.bind("<<ComboboxSelected>>", lambda e: self.da_menu())
            ca = ttk.Combobox(bar, textvariable=self.var_a, values=[str(a) for a in range(2024, 2041)], state="readonly", width=6)
            ca.pack(side="left")
            ca.bind("<<ComboboxSelected>>", lambda e: self.da_menu())
            cm.bind("<MouseWheel>", self._rotella_tendina)
            ca.bind("<MouseWheel>", self._rotella_tendina)
            ttk.Button(bar, text="›", width=3, command=lambda: self.sposta(1)).pack(side="left", padx=6)
            self.var_patrono = tk.BooleanVar(value=True)
            ttk.Checkbutton(bar, text="24 giugno festivo (San Giovanni)", variable=self.var_patrono, command=self.carica).pack(side="left", padx=(14, 0))
            self.griglia = ttk.Frame(body)
            self.griglia.pack(pady=(4, 6))
            self.lbl_tot = ttk.Label(body, text="", font=("Segoe UI", 11, "bold"))
            self.lbl_tot.pack(anchor="w", pady=(6, 2))
            self.lbl_file = ttk.Label(body, text="", style="Hint.TLabel")
            self.lbl_file.pack(anchor="w")
            dove = ttk.Frame(body)
            dove.pack(fill="x", pady=(2, 0))
            self.lbl_dove = ttk.Label(dove, text="", style="Hint.TLabel", wraplength=560, justify="left")
            self.lbl_dove.pack(side="left", anchor="w")
            ttk.Button(dove, text="Cambia cartella…", command=self.cambia_cartella).pack(side="left", padx=(10, 0))
            ttk.Button(fine, text="Crea il file Excel…", style="Save.TButton", command=self.salva).pack(side="left")
            ttk.Button(fine, text="Apri la cartella del mese", command=self.apri_cartella).pack(side="left", padx=(8, 0))
            ttk.Button(fine, text="Ripristina il mese", command=self.carica).pack(side="left", padx=8)
            ttk.Button(fine, text="Chiudi", command=self.destroy).pack(side="right")
            # ---- email e promemoria ----
            st = app.settings
            mail = ttk.LabelFrame(body, text="Invia per email", padding=10)
            mail.pack(fill="x", pady=(12, 0))
            self.var_dest = tk.StringVar(value=st.get("presenze_dest") or PRS.DESTINATARI_PREDEFINITI)
            self.var_firma = tk.StringVar(value=st.get("presenze_firma") or "Lorenzo Pio Sica")
            self.var_ogg = tk.StringVar(value=st.get("presenze_oggetto") or PRS.EMAIL_OGGETTO)
            for riga, (et, var) in enumerate((("A chi la mandi", self.var_dest), ("Firma", self.var_firma), ("Oggetto", self.var_ogg))):
                ttk.Label(mail, text=et).grid(row=riga, column=0, sticky="w", pady=2, padx=(0, 8))
                ttk.Entry(mail, textvariable=var, width=70).grid(row=riga, column=1, sticky="we", pady=2)
            ttk.Label(mail, text="Testo").grid(row=3, column=0, sticky="nw", pady=2)
            self.txt_corpo = tk.Text(mail, height=5, width=70, wrap="word")
            self.txt_corpo.grid(row=3, column=1, sticky="we", pady=2)
            self.txt_corpo.insert("1.0", st.get("presenze_corpo") or PRS.EMAIL_CORPO)
            ttk.Label(mail, style="Hint.TLabel", text="Nel testo valgono {mese} (Novembre), {mese_maiuscolo} (NOVEMBRE), {anno} e {firma}.\nCon la webmail Aruba: crea e salva il file qui sopra, apri la webmail, incolla indirizzi, oggetto e testo copiati con i pulsanti e allega il file (con «Apri la cartella del mese» lo trovi subito).", justify="left").grid(row=4, column=1, sticky="w")
            b1 = ttk.Frame(mail)
            b1.grid(row=5, column=0, columnspan=2, sticky="w", pady=(8, 0))
            ttk.Button(b1, text="Apri la webmail Aruba", style="Save.TButton", command=self.apri_webmail).pack(side="left")
            ttk.Button(b1, text="Copia indirizzi", command=lambda: self.copia("dest")).pack(side="left", padx=(14, 0))
            ttk.Button(b1, text="Copia oggetto", command=lambda: self.copia("oggetto")).pack(side="left", padx=6)
            ttk.Button(b1, text="Copia testo", command=lambda: self.copia("corpo")).pack(side="left")
            ttk.Button(b1, text="Apri nuova email nel programma di posta", command=self.apri_posta).pack(side="left", padx=(14, 0))
            b2 = ttk.Frame(mail)
            b2.grid(row=6, column=0, columnspan=2, sticky="w", pady=(6, 0))
            ttk.Button(b2, text="Ho inviato: segna questo mese come fatto", command=self.segna_fatto).pack(side="left")
            ttk.Button(b2, text="Sveglia nel calendario (.ics)…", command=self.salva_sveglia).pack(side="left", padx=6)
            self.var_win = tk.BooleanVar(value=st.get("presenze_attivita") == "1")
            ttk.Checkbutton(b2, text="Sveglia di Windows (ogni giorno feriale alle 9, ti avvisa solo a fine mese)", variable=self.var_win, command=self.cambia_attivita).pack(side="left", padx=(14, 0))
            self.lbl_mail = ttk.Label(mail, text="", style="Hint.TLabel", wraplength=640, justify="left")
            self.lbl_mail.grid(row=7, column=0, columnspan=2, sticky="w", pady=(6, 0))
            self.bottoni = {}
            self.carica()
            self.after(30, self.adatta)

        # ---- finestra che non esce dallo schermo ----
        def adatta(self):
            """Altezza = quella che serve, ma mai oltre lo schermo (resta spazio per la barra delle applicazioni)."""
            try:
                self.update_idletasks()
                sh, sw = int(self.winfo_screenheight()), int(self.winfo_screenwidth())
                larg = int(self.sf.inner.winfo_reqwidth()) + 40
                alto = int(self.sf.inner.winfo_reqheight()) + int(self.barra_fissa.winfo_reqheight()) + 8
                alto = min(alto, sh - 120)
                larg = min(max(larg, 760), sw - 40)
                self.geometry("%dx%d+%d+8" % (larg, alto, max(0, (sw - larg) // 2)))
            except Exception:
                pass

        def _rotella(self, e):
            try:
                w = e.widget
                cls = w.winfo_class()
                if cls in ("Treeview", "Listbox", "TCombobox"):
                    return
                if cls == "Text" and w.yview() != (0.0, 1.0):
                    return                                  # la casella di testo scorre da sola
                self.sf.canvas.yview_scroll(-1 if e.delta > 0 else 1, "units")
            except Exception:
                pass

        def _rotella_tendina(self, e):
            try:
                self.sf.canvas.yview_scroll(-1 if e.delta > 0 else 1, "units")
            except Exception:
                pass
            return "break"

        # ---- email ----
        def impostazioni(self):
            """Salva quello che hai scritto (indirizzi, firma, oggetto, testo) per le volte dopo."""
            st = self.app.settings
            st["presenze_dest"], st["presenze_firma"], st["presenze_oggetto"] = self.var_dest.get().strip(), self.var_firma.get().strip(), self.var_ogg.get().strip()
            st["presenze_corpo"] = self.txt_corpo.get("1.0", "end").strip()
            H.save_settings(st)

        def testi(self):
            t = self.PRS.testo_email(self.y, self.m, self.var_firma.get(), self.var_ogg.get().strip() or None, self.txt_corpo.get("1.0", "end").strip() or None)
            t["dest"] = ", ".join(self.PRS.pulisci_destinatari(self.var_dest.get()))
            return t

        def copia(self, cosa):
            self.impostazioni()
            self.clipboard_clear()
            self.clipboard_append(self.testi()[cosa])
            self.lbl_mail.configure(text={"dest": "Indirizzi copiati.", "oggetto": "Oggetto copiato.", "corpo": "Testo copiato."}[cosa])

        def apri_webmail(self):
            import webbrowser
            webbrowser.open("https://webmail.aruba.it/")
            self.lbl_mail.configure(text="Webmail aperta. Crea il file con «Crea il file Excel…», poi allegalo e usa «Copia…» per indirizzi, oggetto e testo.")

        def apri_posta(self):
            import urllib.parse
            import webbrowser
            self.impostazioni()
            t = self.testi()
            url = "mailto:%s?subject=%s&body=%s" % (t["dest"].replace(" ", ""), urllib.parse.quote(t["oggetto"]), urllib.parse.quote(t["corpo"]))
            webbrowser.open(url)
            self.lbl_mail.configure(text="Ho aperto il programma di posta. Il file Excel va allegato a mano (prima salvalo con «Crea il file Excel…»).")
            return url

        def segna_fatto(self):
            self.app.segna_presenze_fatte(self.PRS._chiave(self.y, self.m))
            self.lbl_mail.configure(text="Segnato: presenze di %s %d inviate." % (self.PRS.NOMI[self.m], self.y))

        def salva_sveglia(self, path=None):
            PRS = self.PRS
            path = path or filedialog.asksaveasfilename(parent=self, title="Salva la sveglia per il calendario", defaultextension=".ics",
                                                        initialfile="Sveglia presenze fine mese.ics", filetypes=[("Calendario", "*.ics")])
            if not path:
                return None
            ics = PRS.ics_promemoria(date.today().isoformat(), adesso())
            try:
                with open(path, "w", encoding="utf-8", newline="") as fh:
                    fh.write(ics)
            except OSError as e:
                messagebox.showerror(APP_NAME, "Non riesco a salvare il file.\n\n%s" % e, parent=self)
                return None
            self.lbl_mail.configure(text="Calendario salvato: aprilo e aggiungilo al calendario (ricorre ogni mese, ultimo giorno feriale alle 9 e alle 13).")
            return path

        def cambia_attivita(self, esegui=None):
            PRS = self.PRS
            if self.var_win.get():
                exe, pre = PRS.comando_programma()
                ok, msg = PRS.esegui_powershell(PRS.script_attivita(exe, pre), esegui)
            else:
                ok, msg = PRS.esegui_powershell(PRS.script_togli_attivita(), esegui)
            if ok:
                self.app.settings["presenze_attivita"] = "1" if self.var_win.get() else ""
                H.save_settings(self.app.settings)
                self.lbl_mail.configure(text="Sveglia di Windows attivata: ogni giorno feriale alle 9 il programma controlla e ti avvisa a fine mese." if self.var_win.get() else "Sveglia di Windows tolta.")
            else:
                self.var_win.set(not self.var_win.get())
                self.lbl_mail.configure(text="Non sono riuscito a cambiare la sveglia di Windows (%s). Puoi usare la sveglia nel calendario." % (msg[:160] or "errore"))
            return ok

        def da_menu(self):
            try:
                mese = self.PRS.NOMI.index(self.var_m.get())
                anno = int(self.var_a.get())
            except ValueError:
                return
            self.m, self.y = mese, anno
            self.carica()

        def sposta(self, delta):
            self.m += delta
            if self.m < 0:
                self.m, self.y = 11, self.y - 1
            if self.m > 11:
                self.m, self.y = 0, self.y + 1
            self.y = min(2040, max(2024, self.y))
            self.carica()

        def carica(self):
            try:
                self._base_cache = self.cartella_report(crea=False, chiedi=False)
            except Exception:
                self._base_cache = ""
            self.stati = self.PRS.stato_base(self.y, self.m, self.var_patrono.get())
            self.var_m.set(self.PRS.NOMI[self.m])
            self.var_a.set(str(self.y))
            self.disegna()

        def disegna(self):
            PRS = self.PRS
            for w in list(self.griglia.winfo_children()):
                w.destroy()
            fe = PRS.festivi(self.y, self.m, self.var_patrono.get())
            for i, g in enumerate(PRS.GIORNI):
                tk.Label(self.griglia, text=g, fg="#d12233" if i > 4 else "#002D5C", font=("Segoe UI", 9, "bold")).grid(row=0, column=i, padx=2, pady=2)
            primo = (PRS.dow(self.y, self.m, 1) + 6) % 7
            self.bottoni = {}
            for d in range(1, len(self.stati) + 1):
                pos = primo + d - 1
                st = self.stati[d - 1]
                bg, fg = self.COLORI[st]
                w = PRS.dow(self.y, self.m, d)
                nome_f = fe[d].split(",")[0] if d in fe else ""
                testo = "%d\n%s\n%s" % (d, (self.BREVI.get(nome_f, nome_f)[:11] if nome_f else " "), PRS.ETICHETTE[st])
                b = tk.Button(self.griglia, text=testo, width=11, height=3, bg=bg, fg="#d12233" if (w in (0, 6)) and st == "V" else fg,
                              relief="solid", bd=1, font=("Segoe UI", 9), command=lambda dd=d: self.cambia(dd))
                b.grid(row=1 + pos // 7, column=pos % 7, padx=2, pady=2)
                self.bottoni[d] = b
            o, f, x, g = PRS.totali(self.stati)
            self.lbl_tot.configure(text="Ordinarie: %d ore   ·   Ferie/R.O.L.: %d ore   ·   Malattia: %d ore   ·   Giorni lavorativi: %d" % (o, f, x, g))
            self.lbl_file.configure(text=PRS.nome_file(self.y, self.m))
            try:
                base = getattr(self, "_base_cache", "")
                self.lbl_dove.configure(text=("Si salva in: %s" % os.path.join(base, PRS.sottocartella_mese(self.y, self.m))) if base else
                                        "Si salva in OneDrive, nella cartella «%s», in una sottocartella per mese (la prima volta la creo io)." % PRS.NOME_CARTELLA_REPORT)
            except Exception:
                pass

        def cambia(self, d):
            PRS = self.PRS
            self.stati[d - 1] = PRS.ORDINE[(PRS.ORDINE.index(self.stati[d - 1]) + 1) % len(PRS.ORDINE)]
            self.disegna()

        # ---- dove si salva: OneDrive \ «TPO report mese» \ una cartella per mese ----
        def _onedrive(self):
            try:
                import verbali_extra as VX
                return VX.cartelle_onedrive(os.path.expanduser("~"))
            except Exception:
                return []

        def cartella_report(self, crea=True, chiedi=True):
            """La cartella «TPO report mese». Si può spostare: se non è più dove era la cerco in OneDrive,
            altrimenti te la chiedo. Se non c'è ancora la creo dentro OneDrive. -> percorso oppure ''"""
            PRS, st = self.PRS, self.app.settings
            salvata = (st.get("presenze_cartella") or "").strip()
            if salvata and os.path.isdir(salvata):
                return salvata
            od = self._onedrive()
            trovata = PRS.cerca_cartella(od)
            if trovata:
                self._ricorda_cartella(trovata)
                return trovata
            if od and crea and not salvata:                 # la prima volta la creo io; se l'avevi spostata te la chiedo
                nuova = os.path.join(od[0], PRS.NOME_CARTELLA_REPORT)
                try:
                    os.makedirs(nuova, exist_ok=True)
                except OSError:
                    nuova = ""
                if nuova:
                    self._ricorda_cartella(nuova)
                    return nuova
            if not chiedi:
                return ""
            if salvata:
                messagebox.showinfo(APP_NAME, "Non trovo più la cartella «%s» dove l'avevi messa:\n%s\n\nScegli dove si trova adesso (o creane una nuova)." % (PRS.NOME_CARTELLA_REPORT, salvata), parent=self)
            else:
                messagebox.showinfo(APP_NAME, "Non trovo OneDrive su questo PC.\n\nScegli la cartella dove vuoi tenere i report dei mesi (di solito «%s» dentro OneDrive)." % PRS.NOME_CARTELLA_REPORT, parent=self)
            scelta = filedialog.askdirectory(parent=self, title="Dov'è la cartella «%s»?" % PRS.NOME_CARTELLA_REPORT, mustexist=False)
            if scelta:
                try:
                    os.makedirs(scelta, exist_ok=True)
                except OSError:
                    return ""
                self._ricorda_cartella(scelta)
                return scelta
            return ""

        def _ricorda_cartella(self, path):
            self.app.settings["presenze_cartella"] = path
            H.save_settings(self.app.settings)

        def cambia_cartella(self, scelta=None):
            PRS = self.PRS
            scelta = scelta or filedialog.askdirectory(parent=self, title="Scegli la cartella «%s»" % PRS.NOME_CARTELLA_REPORT, mustexist=False)
            if not scelta:
                return None
            try:
                os.makedirs(scelta, exist_ok=True)
            except OSError as e:
                messagebox.showerror(APP_NAME, "Non riesco a usare questa cartella.\n\n%s" % e, parent=self)
                return None
            self._ricorda_cartella(scelta)
            self._base_cache = scelta
            self.disegna()
            return scelta

        def percorso_file(self, crea=False):
            base = self.cartella_report(crea=crea, chiedi=False)
            if not base:
                return ""
            return self.PRS.percorso_report(base, self.y, self.m)

        def apri_cartella(self):
            base = self.cartella_report()
            if not base:
                return None
            cart = os.path.join(base, self.PRS.sottocartella_mese(self.y, self.m))
            try:
                os.makedirs(cart, exist_ok=True)
            except OSError:
                cart = base
            if hasattr(H, "open_path"):
                H.open_path(cart)
            return cart

        def salva(self, path=None):
            PRS = self.PRS
            automatico = not path
            if not path:
                path = self.percorso_file(crea=True)
                if not path:
                    base = self.cartella_report()          # chiede dove si trova la cartella
                    if not base:
                        return None
                    path = PRS.percorso_report(base, self.y, self.m)
                if os.path.exists(path) and not messagebox.askyesno(APP_NAME, "Il file di questo mese esiste già:\n%s\n\nLo sostituisco?" % path, parent=self):
                    return None
            try:
                if automatico:
                    os.makedirs(os.path.dirname(path), exist_ok=True)      # la cartella del mese
                with open(path, "wb") as fh:
                    fh.write(PRS.costruisci_file(self.y, self.m, list(self.stati)))
            except OSError as e:
                messagebox.showerror(APP_NAME, "Non riesco a salvare il file.\n\n%s" % e, parent=self)
                return None
            self.lbl_dove.configure(text="Salvato: %s" % path)
            if hasattr(H, "open_path"):
                H.open_path(path)
            return path


    class PromemoriaPresenze(ModalDialog):
        """«Invia per email le presenze di <mese>»: si apre da sola l'ultimo giorno lavorativo (o nei giorni dopo, se non è «fatto»)."""

        def __init__(self, app, dovuto):
            super().__init__(app, "📅  Presenze del mese")
            import presenze as PRS
            self.app, self.dovuto, self.PRS = app, dovuto, PRS
            f = ttk.Frame(self, padding=18)
            f.pack(fill="both", expand=True)
            r = dovuto
            ttk.Label(f, text="Invia per email le presenze di %s %d" % (PRS.NOMI[r["m"]], r["anno"]), font=("Segoe UI", 13, "bold")).pack(anchor="w")
            self.lbl = ttk.Label(f, wraplength=420, justify="left", text=("Oggi è l'ultimo giorno lavorativo del mese." if r["ritardo"] == 0 else
                                                                           "Sei in ritardo di %d %s." % (r["ritardo"], "giorno" if r["ritardo"] == 1 else "giorni")))
            self.lbl.pack(anchor="w", pady=(6, 12))
            bar = ttk.Frame(f)
            bar.pack(fill="x")
            ttk.Button(bar, text="Apri il foglio presenze", style="Save.TButton", command=self.apri).pack(side="left")
            ttk.Button(bar, text="Già inviate", command=self.fatto).pack(side="left", padx=8)
            ttk.Button(bar, text="Più tardi", command=self.destroy).pack(side="right")

        def apri(self):
            self.destroy()
            d = PresenzeDialog(self.app)
            d.y, d.m = self.dovuto["anno"], self.dovuto["m"]
            d.carica()
            return d

        def fatto(self):
            self.app.segna_presenze_fatte(self.dovuto["mese"])
            self.destroy()

    return {"FormRegistro": FormRegistro, "RegistroDialog": RegistroDialog, "PreparaMese": PreparaMese,
            "ConsegnaMateriale": ConsegnaMateriale, "UsaMessaggio": UsaMessaggio, "MandaGuida": MandaGuida, "pdf_guida": pdf_guida, "ModelloChecklist": ModelloChecklist, "GiroDialog": GiroDialog, "TrovaDialog": TrovaDialog, "AnnotaDialog": AnnotaDialog, "FotoServiceNowDialog": FotoServiceNowDialog, "AiutoDialog": AiutoDialog, "PresenzeDialog": PresenzeDialog, "PromemoriaPresenze": PromemoriaPresenze}
