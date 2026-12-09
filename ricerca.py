"""Parte «intelligente» comune al programma del PC e al telefono (stessa regola, stesso risultato):
sede più vicina dal GPS, «cerca tutto», interventi simili già risolti, testo per telefono perso o rubato.
Sono funzioni pure: ricevono i dati già pronti e restituiscono il risultato; il gemello per il telefono sta in
docs/ricerca.js e un test (parity_ricerca) controlla che diano gli stessi risultati."""
import math
import re
import unicodedata

import registri as R

# ------------------------------------------------------------------------------------------------
# Piccoli attrezzi
# ------------------------------------------------------------------------------------------------


def fold(t):
    """Minuscolo, senza accenti, spazi singoli."""
    s = unicodedata.normalize("NFD", str("" if t is None else t))
    s = "".join(c for c in s if not ("̀" <= c <= "ͯ")).lower()
    return " ".join(s.split())


def compatto(t):
    """Per confrontare codici: minuscolo, senza accenti e senza spazi, trattini, punti, barre."""
    return re.sub(r"[\s\-./_]+", "", fold(t))


def cifre(t):
    return re.sub(r"[^0-9]", "", str("" if t is None else t))


TK_RE = re.compile(r"\b([A-Za-z]{2,6})[ \t\-]?(\d{5,9})\b", re.ASCII)


def ticket_tokens(testo):
    out = []
    for lett, num in TK_RE.findall(str("" if testo is None else testo)):
        t = lett.upper() + num
        if t not in out:
            out.append(t)
    return out


# ------------------------------------------------------------------------------------------------
# 159 · Sede più vicina dal GPS
# ------------------------------------------------------------------------------------------------
# Coordinate APPROSSIMATE (centro città): si possono correggere dal telefono con «Segna qui la sede».
SEDI_COORD = {
    "Arezzo": (43.4631, 11.8798), "Carrara": (44.0793, 10.0976), "DR Toscana": (43.7846, 11.2379),
    "Firenze": (43.7696, 11.2558), "Grosseto": (42.7635, 11.1124), "Livorno": (43.5485, 10.3106),
    "Lucca": (43.8430, 10.5027), "Massa": (44.0354, 10.1394), "Pisa": (43.7160, 10.4017),
    "Pistoia": (43.9335, 10.9174), "Prato": (43.8777, 11.1022), "Siena": (43.3188, 11.3308),
}


def _num(x):
    if isinstance(x, bool) or not isinstance(x, (int, float)):
        return None
    if x != x or x in (float("inf"), float("-inf")):
        return None
    return float(x)


def km_tra(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    sa, sb = math.sin(dp / 2), math.sin(dl / 2)
    h = sa * sa + math.cos(p1) * math.cos(p2) * sb * sb
    return 2 * 6371.0 * math.asin(min(1.0, math.sqrt(h)))


def coord_valide(extra):
    """Le coordinate scelte dall'utente («Segna qui la sede») sopra quelle di serie: solo numeri sensati."""
    out = {k: list(v) for k, v in SEDI_COORD.items()}
    if isinstance(extra, dict):
        for k, v in extra.items():
            nome = " ".join(str(k).split())[:60]
            if not nome or not isinstance(v, (list, tuple)) or len(v) != 2:
                continue
            la, lo = _num(v[0]), _num(v[1])
            if la is None or lo is None or not (-90 <= la <= 90) or not (-180 <= lo <= 180):
                continue
            out[nome] = [math.floor(la * 1e5 + 0.5) / 1e5, math.floor(lo * 1e5 + 0.5) / 1e5]
    return out


def sedi_vicine(lat, lon, extra=None, max_km=25, quante=3):
    """[{sede, km10}] le sedi entro max_km, dalla più vicina (km10 = chilometri x10, interi)."""
    la, lo = _num(lat), _num(lon)
    if la is None or lo is None or not (-90 <= la <= 90) or not (-180 <= lo <= 180):
        return []
    out = []
    for nome, (a, b) in coord_valide(extra).items():
        km = km_tra(la, lo, a, b)
        if km <= max_km:
            out.append({"sede": nome, "km10": int(math.floor(km * 10 + 0.5))})
    out.sort(key=lambda x: (x["km10"], x["sede"]))
    return out[:quante]


# ------------------------------------------------------------------------------------------------
# 164 · Cerca tutto
# ------------------------------------------------------------------------------------------------
ORDINE_TIPO = {"persona": 0, "intervento": 1, "stanza": 2}   # gli elenchi di «Altro» seguono (3 + posizione)
CHIAVI_CODICE = ("seriale", "imei", "sim", "ip", "switch", "porta", "presa", "stanza", "matricola", "codice")


def tipo_query(q):
    """«ticket» (INC0012345), «imei» (15 cifre), «telefono» (solo cifre, almeno 6), «testo», «vuoto»."""
    s = str("" if q is None else q).strip()
    if not fold(s):
        return "vuoto"
    if re.fullmatch(r"[A-Za-z]{2,6}[ \t\-]?\d{5,9}", s, re.ASCII):
        return "ticket"
    if re.fullmatch(r"[0-9\s.\-+/()]+", s):
        n = len(cifre(s))
        if n == 15:
            return "imei"
        if n >= 6:
            return "telefono"
    return "testo"


def _parole_ok(parole, valore):
    f = fold(valore)
    if not f:
        return False
    w = f.split(" ")
    return all(any(x.startswith(t) for x in w) or (len(t) >= 3 and t in f) for t in parole)


def _punti_nome(q, valore):
    parole = fold(q).split(" ")
    f = fold(valore)
    if not f or not _parole_ok(parole, valore):
        return 0
    if f.startswith(fold(q)):
        return 90
    if all(any(x.startswith(t) for x in f.split(" ")) for t in parole):
        return 75
    return 50


def _punti_codice(q, valore):
    a, b = compatto(q), compatto(valore)
    if len(a) < 3 or not b:
        return 0
    if a == b:
        return 100
    if b.endswith(a):
        return 85
    if b.startswith(a):
        return 80
    if len(a) >= 4 and a in b:
        return 60
    return 0


def _punti_tel(q, valore):
    a, b = cifre(q), cifre(valore)
    if len(a) < 3 or not b:
        return 0
    if a == b:
        return 100
    if b.endswith(a):
        return 90
    if len(a) >= 5 and a in b:
        return 70
    # numero scritto col prefisso (+39 / 0039) e salvato senza, o il contrario
    if len(b) >= 6 and a.endswith(b):
        return 85
    return 0


def _punti_testo(q, valore):
    parole = fold(q).split(" ")
    f = fold(valore)
    return 35 if f and all(t in f for t in parole) else 0


def _punti_ticket(q, valore):
    qt = ticket_tokens(q)
    if not qt:
        return 0
    vt = ticket_tokens(valore)
    if any(t in vt for t in qt):
        return 100
    cq = [cifre(t) for t in qt]
    if any(c and any(cifre(v) == c for v in vt) for c in cq):
        return 80
    return 0


def _migliore(cands):
    """Il campo che dà più punti (a parità, il primo)."""
    best = (0, "")
    for p, label in cands:
        if p > best[0]:
            best = (p, label)
    return best


def _dizionari(x):
    return [d for d in x if isinstance(d, dict)] if isinstance(x, list) else []


def _riga(tipo, rid, titolo, sotto, punti, dove, ord_num=0, ord_txt="", coll=""):
    return {"tipo": tipo, "coll": coll, "id": rid, "titolo": titolo, "sotto": sotto, "punti": punti, "dove": dove,
            "ord_num": ord_num, "ord_txt": ord_txt}


def _num_data(s):
    return int(cifre(str(s or "")[:16])[:12] or "0")


def cerca_tutto(q, dati, limite=40):
    """Una sola ricerca su persone, interventi, elenchi di «Altro» e stanze.
    dati = {utenti:[{key,nome,ordine,matricola,sede,telefono,email,seriale_pc,imei,dotazione:[{tipo,modello,seriale}]}],
            interventi:[{uid,data_ora,utente,sede,richiesta,soluzione,note,ticket,stato}],
            registri:[{uid,coll,dati}], stanze:[{uid,codice,piano,edificio,persone:[nomi]}]}"""
    tq = tipo_query(q)
    if tq == "vuoto" or not isinstance(dati, dict):
        return []
    q = " ".join(str(q).split())
    solo_cifre = tq in ("imei", "telefono")
    un_pezzo = " " not in q
    out = []

    def valuta(cands):
        return _migliore(cands)

    # --- persone
    for u in dati.get("utenti") or []:
        nome = u.get("ordine") or u.get("nome") or ""
        c = []
        if tq == "testo":
            c.append((_punti_nome(q, nome), "nome"))
            if un_pezzo:
                c.append((_punti_codice(q, u.get("matricola")), "matricola"))
                c.append((_punti_codice(q, u.get("seriale_pc")), "seriale del PC"))
                c.append((_punti_codice(q, u.get("imei")), "IMEI"))
                for d in _dizionari(u.get("dotazione")):
                    c.append((_punti_codice(q, d.get("seriale")), "seriale " + str(d.get("tipo") or "apparato").lower()))
                c.append((_punti_codice(q, u.get("email")), "email"))
            c.append((25 if _punti_testo(q, u.get("sede")) else 0, "sede"))
        elif solo_cifre:
            c.append((_punti_tel(q, u.get("telefono")), "telefono"))
            c.append((_punti_codice(q, u.get("imei")), "IMEI"))
            c.append((_punti_codice(q, u.get("matricola")), "matricola"))
            c.append((_punti_codice(q, u.get("seriale_pc")), "seriale del PC"))
            for d in _dizionari(u.get("dotazione")):
                c.append((_punti_codice(q, d.get("seriale")), "seriale " + str(d.get("tipo") or "apparato").lower()))
        p, dove = valuta(c)
        if p:
            sotto = " · ".join(x for x in [str(u.get("sede") or ""), ("matricola " + str(u["matricola"])) if u.get("matricola") else ""] if x)
            out.append(_riga("persona", u.get("key") or "", nome, sotto, p, dove, 0, fold(nome)))
    # --- interventi
    for i in dati.get("interventi") or []:
        c = []
        if tq == "ticket":
            c.append((_punti_ticket(q, i.get("ticket")), "ticket"))
            c.append((min(60, _punti_ticket(q, " ".join([str(i.get("richiesta") or ""), str(i.get("soluzione") or ""), str(i.get("note") or "")]))), "testo"))
        elif tq == "testo":
            c.append((_punti_nome(q, i.get("utente")) - 20 if _punti_nome(q, i.get("utente")) else 0, "persona"))
            c.append((_punti_testo(q, " ".join([str(i.get("richiesta") or ""), str(i.get("soluzione") or ""), str(i.get("note") or ""), str(i.get("sede") or ""), str(i.get("ticket") or "")])), "testo"))
        p, dove = valuta(c)
        if p:
            tit = "%s · %s" % (R.data_it(str(i.get("data_ora") or "")[:10]), i.get("utente") or "")
            sotto = " · ".join(x for x in [str(i.get("ticket") or ""), (str(i.get("richiesta") or "")[:90])] if x)
            out.append(_riga("intervento", i.get("uid") or "", tit, sotto, p, dove, -_num_data(i.get("data_ora")), ""))
    # --- elenchi di «Altro»
    pos = {c: n for n, c in enumerate(R.COLL_ORDINE)}
    for r in dati.get("registri") or []:
        coll, d = r.get("coll"), r.get("dati") or {}
        if coll not in R.SCHEMA or coll in ("modello_cl", "mio_modulo"):
            continue
        sch = R.SCHEMA[coll]
        c = []
        titolo = R.titolo(coll, d)
        for campo in sch["campi"]:
            k, t, v = campo["k"], campo["t"], d.get(campo["k"])
            if t in ("f", "g", "c", "x", "b"):
                continue
            if k == "ticket" and tq == "ticket":
                c.append((_punti_ticket(q, v), "ticket"))
            elif t == "tel" and (solo_cifre or tq == "testo" and un_pezzo and not re.search(r"[A-Za-z]", q)):
                c.append((_punti_tel(q, v), campo["l"].split(" (")[0].lower()))
            elif k in CHIAVI_CODICE and (solo_cifre or (tq == "testo" and un_pezzo)):
                c.append((_punti_codice(q, v), campo["l"].split(" (")[0].lower()))
            elif t == "p" and tq == "testo":
                c.append((_punti_nome(q, v), campo["l"].split(" (")[0].lower()))
        if tq == "testo":
            c.append((_punti_nome(q, titolo) - 10 if _punti_nome(q, titolo) else 0, "titolo"))
            c.append((_punti_testo(q, R.testo_ricerca(coll, d)) - 5 if _punti_testo(q, R.testo_ricerca(coll, d)) else 0, "testo"))
        elif tq == "ticket":
            c.append((min(60, _punti_ticket(q, R.testo_ricerca(coll, d))), "testo"))
        p, dove = valuta(c)
        if p:
            out.append(_riga("registro", r.get("uid") or "", titolo, (sch["icona"] + " " + sch["una"].capitalize() + " · " + R.sotto(coll, d)).rstrip(" ·"),
                             p, dove, 3 + pos.get(coll, 99), fold(titolo), coll))
    # --- stanze
    if tq == "testo" and un_pezzo or tq == "testo" and fold(q).split(" ")[0] in ("stanza", "st", "room"):
        cod = q if un_pezzo else " ".join(q.split(" ")[1:])
        for s in dati.get("stanze") or []:
            p = _punti_codice(cod, s.get("codice"))
            if p:
                pers = ", ".join(s.get("persone") or [])
                sotto = " · ".join(x for x in [str(s.get("edificio") or ""), str(s.get("piano") or ""), pers] if x)
                out.append(_riga("stanza", s.get("uid") or "", "Stanza " + str(s.get("codice") or ""), sotto, p, "codice stanza", 0, fold(s.get("codice"))))
    out = [x for x in out if x["punti"] > 0]
    out.sort(key=lambda x: (-x["punti"], ORDINE_TIPO.get(x["tipo"], 3), x["ord_num"], x["ord_txt"], x["id"]))
    return out[:limite]


# ------------------------------------------------------------------------------------------------
# 196 · Interventi simili
# ------------------------------------------------------------------------------------------------
STOP = set("""della delle degli dello dell nella nelle nello negli sono stato stata stati state hanno come anche questo questa
questi queste quando perche molto ancora dopo prima dalla dalle dallo dagli loro tutto tutti tutte essere avere fatto fare
fanno nostro nostra vostro suoi suoi cosa cose volta volte oggi ieri sempre mai gia pero quindi invece senza sulla sulle
sullo sugli verso circa tramite mediante richiesta problema utente intervento ticket segnalato segnala segnalata chiede
chiesto chiamato risolto risolta serve vorrebbe vuole ogni altro altra altri altre ancora anche dove quale quali pare
""".split())


def radici(testo):
    """Le parole che contano di un testo (senza parole comuni, numeri e ticket), ridotte alle prime 5 lettere."""
    out = []
    for w in re.findall(r"[a-z0-9]+", fold(testo)):
        if len(w) < 4 or w in STOP or w.isdigit() or re.fullmatch(r"[a-z]{2,6}\d{5,9}", w):
            continue
        k = w[:5]
        if k not in out:
            out.append(k)
    return out


def interventi_simili(testo, interventi, escludi="", limite=3):
    """I casi già risolti più simili a quello che stai scrivendo: [{uid, pct, data_ora, utente, ticket, richiesta, soluzione, comuni}]."""
    q = radici(testo)
    if len(q) < 2 or not isinstance(interventi, list):
        return []
    docs = []
    for i in interventi:
        if not isinstance(i, dict) or i.get("uid") == escludi:
            continue
        docs.append((i, set(radici(" ".join([str(i.get("richiesta") or ""), str(i.get("note") or "")])))))
    n = len(docs)
    df = {}
    for _, s in docs:
        for k in s:
            df[k] = df.get(k, 0) + 1

    def peso(k):
        return min(10, max(1, n // max(1, df.get(k, 0))))
    totale = sum(peso(k) for k in q)
    out = []
    for i, s in docs:
        if not str(i.get("soluzione") or "").strip():
            continue
        comuni = [k for k in q if k in s]
        if len(comuni) < 2:
            continue
        pct = 100 * sum(peso(k) for k in comuni) // totale
        if pct < 40:
            continue
        out.append({"uid": i.get("uid") or "", "pct": pct, "data_ora": str(i.get("data_ora") or ""), "utente": str(i.get("utente") or ""),
                    "ticket": str(i.get("ticket") or ""), "richiesta": str(i.get("richiesta") or ""), "soluzione": str(i.get("soluzione") or ""),
                    "comuni": comuni})
    out.sort(key=lambda x: (-x["pct"], -_num_data(x["data_ora"]), x["uid"]))
    return out[:limite]


# ------------------------------------------------------------------------------------------------
# 181 · Telefono perso o rubato
# ------------------------------------------------------------------------------------------------
PAROLE_TELEFONO = ("smartphone", "cellulare", "telefono", "iphone", "tablet", "sim")
PAROLE_PC = ("notebook", "portatile", "laptop", "computer", "desktop", "pc")


def apparati_telefono(u):
    """Gli apparati mobili della persona: [{tipo, modello, seriale}]; l'IMEI principale sta in u['imei']."""
    out = []
    for d in (u or {}).get("dotazione") or []:
        if isinstance(d, dict) and any(p in fold(d.get("tipo")) for p in PAROLE_TELEFONO):
            out.append({"tipo": str(d.get("tipo") or ""), "modello": str(d.get("modello") or ""), "seriale": str(d.get("seriale") or "")})
    return out


def apparati_pc(u):
    """I computer della persona (dalla dotazione): [{tipo, modello, seriale}]; il seriale principale sta in u['seriale_pc']."""
    out = []
    for d in (u or {}).get("dotazione") or []:
        if isinstance(d, dict) and any(p in fold(d.get("tipo")) for p in PAROLE_PC):
            out.append({"tipo": str(d.get("tipo") or ""), "modello": str(d.get("modello") or ""), "seriale": str(d.get("seriale") or "")})
    return out


def _seriali_pc(u, app):
    seriali = [str((u or {}).get("seriale_pc") or "").strip()] + [str(x["seriale"]).strip() for x in app]
    seriali = [x for x in seriali if x]
    return [x for k, x in enumerate(seriali) if x not in seriali[:k]]


def numero_blocco(operatore, blocco):
    f = fold(operatore)
    if not f or not isinstance(blocco, dict):
        return ""
    for k in sorted(blocco, key=lambda x: fold(x)):
        kf = fold(k)
        if kf and (kf == f or kf in f or f in kf) and str(blocco[k]).strip():
            return " ".join(str(blocco[k]).split())
    return ""


def _testo_perso_pc(u, tipo, data, tecnico):
    """La segnalazione per il PC smarrito o rubato (niente SIM e niente numero di blocco)."""
    nc = R.nome_cognome(u.get("ordine") or u.get("nome") or "")
    evento = "furto" if tipo == "furto" else "smarrimento"
    app = apparati_pc(u)
    seriali = _seriali_pc(u, app)
    modello = " ".join(x["modello"] for x in app[:1])
    righe = (["- Modello: " + modello] if modello else []) + ["- Numero di serie: " + x for x in seriali]
    chi = nc["persona"] or "il collega"
    extra = (" (matricola %s)" % u["matricola"] if u.get("matricola") else "") + (", sede di %s" % u["sede"] if u.get("sede") else "")
    corpo = ["Buongiorno,", "il giorno %s %s%s ci ha segnalato %s %s del PC aziendale." % (R.data_it(R.pulisci_data(data)) or "…", chi, extra, "il" if evento == "furto" else "lo", evento), ""]
    corpo += ["Dati del PC:"] + (righe or ["- (da completare)"])
    corpo += ["", "Si chiede la disattivazione del dispositivo e delle relative credenziali di accesso e di ricevere indicazioni su come procedere per la sostituzione."]
    if evento == "furto":
        corpo.append("In caso di furto, la denuncia presentata verrà consegnata appena disponibile.")
    firma = " ".join(str(tecnico or "").split())
    corpo += ["", "Cordiali saluti,", firma or "Help Desk", "Help Desk" if firma else ""]
    return {"oggetto": "Segnalazione di %s del PC aziendale – %s" % (evento, chi), "testo": "\n".join(corpo).rstrip("\n"),
            "mancanti": [] if seriali else ["numero di serie del PC"], "blocchi": [], "evento": evento}


def testo_perso(u, linee, tipo, data, blocco, tecnico="", dispositivo="cellulare"):
    """La segnalazione per il telefono (o il PC) smarrito o rubato, con i dati pronti, e l'elenco di quello che manca."""
    u = u or {}
    if dispositivo == "pc":
        return _testo_perso_pc(u, tipo, data, tecnico)
    nc = R.nome_cognome(u.get("ordine") or u.get("nome") or "")
    evento = "furto" if tipo == "furto" else "smarrimento"
    app = apparati_telefono(u)
    ls = [x for x in (linee or []) if isinstance(x, dict)]
    imei = [x for x in [str(u.get("imei") or "").strip()] + [str(x.get("imei") or "").strip() for x in ls] if x]
    imei = [x for k, x in enumerate(imei) if x not in imei[:k]]
    modello = " ".join(x["modello"] for x in app[:1]) or (ls[0].get("apparecchio") if ls and ls[0].get("apparecchio") else "")
    righe_a = []
    if modello:
        righe_a.append("- Modello: " + modello)
    for x in imei:
        righe_a.append("- IMEI: " + x)
    for x in app:
        if x["seriale"] and x["seriale"] not in imei:
            righe_a.append("- Seriale: " + x["seriale"])
    righe_l = []
    blocchi = []
    for x in ls:
        if x.get("numero"):
            righe_l.append("- Numero: " + str(x["numero"]))
        if x.get("operatore"):
            righe_l.append("- Operatore: " + str(x["operatore"]))
        if x.get("sim"):
            righe_l.append("- SIM (ICCID): " + str(x["sim"]))
        nb = numero_blocco(x.get("operatore"), blocco)
        if nb and (x.get("operatore"), nb) not in blocchi:
            blocchi.append((str(x.get("operatore")), nb))
    mancanti = []
    if not imei:
        mancanti.append("IMEI")
    if not any(x.get("numero") for x in ls):
        mancanti.append("numero di telefono")
    if not any(x.get("sim") for x in ls):
        mancanti.append("SIM (ICCID)")
    if not any(x.get("operatore") for x in ls):
        mancanti.append("operatore")
    chi = nc["persona"] or "il collega"
    extra = (" (matricola %s)" % u["matricola"] if u.get("matricola") else "") + (", sede di %s" % u["sede"] if u.get("sede") else "")
    corpo = ["Buongiorno,", "il giorno %s %s%s ci ha segnalato %s %s del telefono aziendale." % (R.data_it(R.pulisci_data(data)) or "…", chi, extra, "il" if evento == "furto" else "lo", evento), ""]
    corpo.append("Dati dell'apparato:")
    corpo += righe_a or ["- (da completare)"]
    corpo += ["", "Dati della linea:"] + (righe_l or ["- (da completare)"])
    corpo += ["", "Si chiede il blocco immediato della SIM e dell'apparato e di ricevere indicazioni su come procedere per la sostituzione."]
    if evento == "furto":
        corpo.append("In caso di furto, la denuncia presentata verrà consegnata appena disponibile.")
    firma = " ".join(str(tecnico or "").split())
    corpo += ["", "Cordiali saluti,", firma or "Help Desk", "Help Desk" if firma else ""]
    return {"oggetto": "Segnalazione di %s del telefono aziendale – %s" % (evento, chi), "testo": "\n".join(corpo).rstrip("\n"),
            "mancanti": mancanti, "blocchi": [list(b) for b in blocchi], "evento": evento}


def dati_verbale_perso(u, linee, tipo, data, dispositivo="cellulare"):
    """I dati già pronti per il verbale di smarrimento o furto (stessi nomi dei campi del modulo del verbale):
    persona, matricola, sede, che cosa è successo, quando e il dispositivo (con IMEI, numero, SIM e operatore)."""
    u = u or {}
    ls = [x for x in (linee or []) if isinstance(x, dict)]
    pul = lambda x: " ".join(str(x if x is not None else "").split())
    out = {"utente": pul(u.get("nome") or u.get("ordine")), "matricola": pul(u.get("matricola")), "sede": pul(u.get("sede")),
           "evento": "Furto" if tipo == "furto" else "Smarrimento", "data_evento": R.data_it(R.pulisci_data(data)) or ""}
    if dispositivo == "pc":
        app = apparati_pc(u)
        seriali = _seriali_pc(u, app)
        out.update({"tipologia": "Notebook", "marca_modello": pul(app[0]["modello"]) if app else "", "seriale": seriali[0] if seriali else ""})
        return out
    app = apparati_telefono(u)
    imei = [pul(u.get("imei"))] + [pul(x.get("imei")) for x in ls]
    imei = [x for x in imei if x]
    modello = pul(" ".join(x["modello"] for x in app[:1]) or (ls[0].get("apparecchio") if ls and ls[0].get("apparecchio") else ""))
    linea = next((x for x in ls if x.get("numero")), ls[0] if ls else {})
    out.update({"tipologia": "Smartphone", "marca_modello": modello, "seriale": imei[0] if imei else "",
                "numero": pul(linea.get("numero")), "sim": pul(linea.get("sim")), "operatore": pul(linea.get("operatore"))})
    return out
