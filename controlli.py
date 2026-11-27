# -*- coding: utf-8 -*-
"""Controlli sui codici scritti a mano: IMEI (cifra di controllo) e numeri di serie (spazi, 0 e O).

Funzioni pure, senza interfaccia: le usano il programma del PC e, con le stesse regole, il telefono
(docs/controlli.js). Ogni controllo restituisce un dizionario:
    {"ok": bool,                   # nessun problema
     "problemi": [testo, ...],     # cosa non torna, in italiano semplice
     "corretto": testo o None}     # il codice sistemato, se c'è una correzione sicura
"""
import re

from rapidi import ticket_tokens

# lettere che spesso si scrivono al posto di una cifra, leggendo un'etichetta
_LETTERA_CIFRA = {"O": "0", "o": "0", "I": "1", "l": "1", "i": "1"}


def luhn_ok(cifre):
    """True se la stringa di sole cifre supera il controllo di Luhn (quello dell'IMEI)."""
    if not cifre or not cifre.isdigit():
        return False
    somma = 0
    for pos, c in enumerate(reversed(cifre)):
        d = int(c)
        if pos % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        somma += d
    return somma % 10 == 0


def _imei_valido(cifre):
    """15 cifre che superano il controllo, oppure 16 (IMEI SV) con le prime 15 valide."""
    return (len(cifre) == 15 and luhn_ok(cifre)) or (len(cifre) == 16 and luhn_ok(cifre[:15]))


def cifra_di_controllo(quattordici):
    """L'ultima cifra che completa un IMEI di 14 cifre."""
    for c in range(10):
        if luhn_ok(quattordici + str(c)):
            return str(c)
    return ""


def _separa_imei(testo):
    """Un campo può contenere due IMEI (telefono con due SIM): «353... / 353...»."""
    testo = (testo or "").strip()
    if not testo:
        return []
    parti = [p.strip() for p in re.split(r"[/,;]", testo) if p.strip()]
    if len(parti) == 1 and re.search(r"\s", parti[0]):
        blocchi = parti[0].split()
        lunghi = [b for b in blocchi if len(b) >= 14]
        if len(lunghi) >= 2:
            parti = lunghi
    return parti


def _esamina_un_imei(testo):
    """(problemi, corretto) per un solo IMEI."""
    problemi = []
    grezzo = testo.strip()
    pulito = re.sub(r"[\s\-.]", "", grezzo)
    if re.search(r"[\s\-.]", grezzo):
        problemi.append("ci sono spazi o trattini: l'IMEI è fatto solo di cifre")
    corretto = pulito
    if not pulito.isdigit():
        sostituito = "".join(_LETTERA_CIFRA.get(c, c) for c in pulito)
        if sostituito.isdigit():
            problemi.append("ci sono lettere al posto delle cifre (la O per lo zero, la I o la l "
                            "per l'uno)")
            corretto = sostituito
        else:
            problemi.append("contiene lettere o simboli: l'IMEI ha solo cifre")
            return problemi, None
    n = len(corretto)
    if n == 14:
        problemi.append("ha 14 cifre: ne manca una (di solito l'ultima, che sarebbe %s)"
                        % cifra_di_controllo(corretto))
        return problemi, None
    if n == 16:
        # IMEI SV: le prime 15 sono l'IMEI e le ultime 2 la versione software
        if not luhn_ok(corretto[:15]):
            problemi.append("le prime 15 cifre non superano il controllo dell'IMEI: controlla le cifre")
            return problemi, None
        return problemi, (corretto if corretto != grezzo else None)
    if n != 15:
        problemi.append("ha %d cifre: l'IMEI ne ha 15" % n)
        return problemi, None
    if not luhn_ok(corretto):
        problemi.append("la cifra finale di controllo non torna: c'è una cifra sbagliata o "
                        "invertita")
        return problemi, None
    return problemi, (corretto if corretto != grezzo else None)


def esamina_imei(testo):
    """Controlla il campo IMEI (uno o due IMEI)."""
    testo = (testo or "").strip()
    if not testo:
        return {"ok": True, "problemi": [], "corretto": None}
    parti = _separa_imei(testo)
    problemi, corretti, tutto_sistemabile = [], [], True
    for p in parti:
        pr, c = _esamina_un_imei(p)
        etichetta = ("%s: " % p) if len(parti) > 1 else ""
        problemi += [etichetta + x for x in pr]
        if c:
            corretti.append(c)
        elif pr:
            tutto_sistemabile = False
            corretti.append(p)
        else:
            corretti.append(re.sub(r"[\s\-.]", "", p))
    corretto = None
    if problemi and tutto_sistemabile:
        c = " / ".join(corretti)
        # il codice sistemato deve superare il controllo, altrimenti non lo propongo
        if all(_imei_valido(x) for x in corretti) and c != testo:
            corretto = c
    return {"ok": not problemi, "problemi": problemi, "corretto": corretto}


def esamina_seriale(testo):
    """Controlla un numero di serie (PC, monitor, stampante...): spazi, caratteri strani, minuscole,
    0 e O scambiati. Non conosce il formato di ogni marca: segnala solo ciò che quasi certamente è
    un errore di scrittura."""
    grezzo = (testo or "").strip()
    if not grezzo:
        return {"ok": True, "problemi": [], "corretto": None}
    problemi = []
    corretto = grezzo
    if re.search(r"\s", grezzo):
        problemi.append("ci sono spazi dentro il numero")
        corretto = re.sub(r"\s+", "", corretto)
    strani = sorted(set(re.findall(r"[^A-Za-z0-9\-_/.]", corretto)))
    if strani:
        problemi.append("ci sono caratteri strani: %s" % " ".join(strani))
        corretto = re.sub(r"[^A-Za-z0-9\-_/.]", "", corretto)
    if re.search(r"[a-z]", corretto):
        problemi.append("è scritto con lettere minuscole (i seriali sono in maiuscolo)")
        corretto = corretto.upper()
    # 0 e O: guardo la parte dopo un eventuale prefisso «60016-»
    nucleo = corretto.split("-")[-1] if "-" in corretto else corretto
    lettere = sum(1 for c in nucleo if c.isalpha())
    cifre = sum(1 for c in nucleo if c.isdigit())
    tot = lettere + cifre
    if tot >= 6:
        if cifre / tot >= 0.85 and "O" in nucleo:
            problemi.append("la lettera O dentro un numero: forse è uno zero")
            corretto = corretto[:len(corretto) - len(nucleo)] + nucleo.replace("O", "0")
        elif lettere / tot >= 0.85 and "0" in nucleo:
            problemi.append("uno zero dentro una parola: forse è la lettera O")
            corretto = corretto[:len(corretto) - len(nucleo)] + nucleo.replace("0", "O")
    return {"ok": not problemi, "problemi": problemi,
            "corretto": corretto if problemi and corretto != grezzo else None}


def riassunto(titolo, esito):
    """Una riga per un messaggio: «IMEI: la cifra finale non torna»."""
    return "%s: %s" % (titolo, "; ".join(esito["problemi"]))


# ---------------------------------------------------------------------------------------------
# Pagina «Controllo dati»: cosa manca o non torna negli archivi (solo elenco, non cambia niente)
# ---------------------------------------------------------------------------------------------
_RE_PC = re.compile(r"\b(pc|portatile|notebook|laptop|desktop|computer)\b", re.I)
_RE_TELEFONO = re.compile(r"(cellulare|smartphone|iphone|telefonino|mobile)", re.I)
SEZIONI = (
    ("senza_pc", "Persone senza il seriale del PC",
     "Manca il seriale del PC (né nel campo «Seriale del PC» né tra gli apparecchi)."),
    ("senza_imei", "Hanno un cellulare ma manca l'IMEI",
     "Hanno un numero di cellulare o un apparecchio «cellulare» ma nessun IMEI scritto."),
    ("senza_stanza", "Persone senza stanza e postazione",
     "Non sono messe in nessuna stanza: la scrivania non si trova."),
    ("seriale_doppio", "Lo stesso seriale su più persone",
     "Lo stesso numero di serie è scritto su due o più persone: uno dei due è sbagliato."),
    ("imei_doppio", "Lo stesso IMEI su più persone",
     "Lo stesso IMEI è scritto su due o più persone: uno dei due è sbagliato."),
    ("codici_errati", "Seriali e IMEI da controllare",
     "Spazi, lettere al posto di cifre, cifra di controllo dell'IMEI che non torna."),
    ("senza_ticket", "Interventi senza numero di ticket",
     "Interventi in cui non c'è scritto il numero INC/RITM."),
    ("ticket_doppio", "Lo stesso ticket su più interventi",
     "Lo stesso numero INC è scritto su due o più interventi: se è lo stesso ticket conviene "
     "tenerne uno solo (aprilo e metti insieme i testi)."),
)


def _chiave_persona(u):
    return str(u.get("ordine") or u.get("nome") or "").casefold(), str(u.get("nome") or "").casefold()


def _ha_pc(u):
    if str(u.get("seriale_pc") or "").strip():
        return True
    return any(_RE_PC.search(str(r.get("tipo") or "")) and str(r.get("seriale") or "").strip()
               for r in (u.get("dotazione") or []))


def _numero_cellulare(testo):
    cifre = re.sub(r"\D", "", str(testo or ""))
    if cifre.startswith("39") and len(cifre) > 10:
        cifre = cifre[2:]
    return len(cifre) in (9, 10) and cifre.startswith("3")


def _ha_cellulare(u):
    if _numero_cellulare(u.get("telefono")):
        return True
    return any(_RE_TELEFONO.search(str(r.get("tipo") or "")) for r in (u.get("dotazione") or []))


def _ha_imei(u):
    if str(u.get("imei") or "").strip():
        return True
    return any(_RE_TELEFONO.search(str(r.get("tipo") or "")) and str(r.get("seriale") or "").strip()
               for r in (u.get("dotazione") or []))


def controllo_dati(utenti, interventi, con_stanza):
    """Elenca cosa non torna. utenti: [{"rif", "nome", "ordine", "seriale_pc", "imei", "telefono",
    "dotazione"}]; interventi: [{"rif", "data_ora", "utente", "ticket", "richiesta"}]; con_stanza:
    insieme dei «rif» delle persone che hanno una postazione. Ritorna
    [{"chiave", "titolo", "spiega", "voci": [{"rif", "testo", "dett"}]}] solo per le sezioni con
    almeno una voce. Le persone sono in ordine di cognome, A→Z; gli interventi dal più recente."""
    persone = sorted(utenti, key=_chiave_persona)
    sez = {k: [] for k, _, _ in SEZIONI}
    for u in persone:
        rif, nome = u.get("rif"), u.get("nome") or ""
        if not _ha_pc(u):
            sez["senza_pc"].append({"rif": rif, "testo": nome, "dett": ""})
        if _ha_cellulare(u) and not _ha_imei(u):
            sez["senza_imei"].append({"rif": rif, "testo": nome, "dett": str(u.get("telefono") or "")})
        if rif not in con_stanza:
            sez["senza_stanza"].append({"rif": rif, "testo": nome, "dett": ""})
        brutti = []
        for titolo, testo, fn in (("IMEI", u.get("imei"), esamina_imei),
                                  ("Seriale del PC", u.get("seriale_pc"), esamina_seriale)):
            e = fn(testo)
            if not e["ok"]:
                brutti.append("%s «%s»: %s" % (titolo, testo, "; ".join(e["problemi"])))
        if brutti:
            sez["codici_errati"].append({"rif": rif, "testo": nome, "dett": " — ".join(brutti)})
    for chiave, campo in (("seriale_doppio", "seriale_pc"), ("imei_doppio", "imei")):
        gruppi = {}
        for u in persone:
            v = re.sub(r"[\s\-.]", "", str(u.get(campo) or "")).upper()
            if v:
                gruppi.setdefault(v, []).append(u)
        for v, membri in sorted(gruppi.items(), key=lambda kv: _chiave_persona(kv[1][0])):
            if len(membri) > 1:
                sez[chiave].append({"rif": membri[0].get("rif"), "testo": v,
                                    "dett": ", ".join(m.get("nome") or "" for m in membri)})
    senza = [i for i in interventi if not str(i.get("ticket") or "").strip()]
    for i in sorted(senza, key=lambda i: str(i.get("data_ora") or ""), reverse=True):
        sez["senza_ticket"].append({"rif": i.get("rif"), "testo": "%s · %s" % (
            str(i.get("data_ora") or "")[:16].replace("T", " "), i.get("utente") or ""),
            "dett": " ".join(str(i.get("richiesta") or "").split())[:90]})
    per_ticket = {}
    for i in interventi:
        for tok in ticket_tokens(i.get("ticket")):
            per_ticket.setdefault(tok, []).append(i)
    for tok in sorted(per_ticket):
        membri = sorted(per_ticket[tok], key=lambda i: str(i.get("data_ora") or ""), reverse=True)
        if len(membri) > 1:
            righe = ["%s %s" % (str(m.get("data_ora") or "")[:10], m.get("utente") or "") for m in membri[:4]]
            sez["ticket_doppio"].append({"rif": membri[0].get("rif"), "testo": tok, "dett": "%d interventi: %s%s" % (
                len(membri), "; ".join(righe), "…" if len(membri) > 4 else "")})
    return [{"chiave": k, "titolo": t, "spiega": s, "voci": sez[k]} for k, t, s in SEZIONI if sez[k]]
