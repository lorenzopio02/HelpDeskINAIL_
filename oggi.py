"""«Da fare oggi»: la lista delle cose che oggi hanno bisogno di te, uguale sul PC e sul telefono.
Sono funzioni pure: ricevono i dati già pronti e restituiscono i gruppi di righe da mostrare. Il gemello per il
telefono sta in docs/oggi.js e un test (parity_oggi) controlla che diano lo stesso risultato.

I gruppi, nell'ordine in cui compaiono (quelli vuoti non compaiono):
  promemoria      i tuoi promemoria di oggi (o scaduti) non ancora segnati «Fatto»
  presenze        invia le presenze del mese (ultimo giorno lavorativo, o in ritardo fino al 10 del mese dopo)
  fermi           interventi «Aperto» o «In attesa» da almeno N giorni (N si sceglie in «Avvisi e promemoria»)
  interventi      interventi «Aperto» o «In attesa», dal più vecchio
  verbali         verbali con una firma obbligatoria ancora mancante (ultimi 30 giorni)
  tecnico         interventi chiesti al tecnico Konica e non ancora eseguiti
  toner           toner stimato (o letto dalla stampante) al 20% o meno
  arrivati        toner arrivati con la bolla e non ancora montati da almeno N giorni
  scorte          scorta toner finita o in esaurimento
  cambi           toner il cui ultimo cambio registrato è più vecchio di N giorni
  vuoti           da 6 toner vuoti in ufficio in su (da smaltire)
  spedizioni      spedizioni con un problema, o partite da 5 giorni e non ancora arrivate
  fuori_servizio  stampanti segnate «fuori servizio»"""
import datetime
import math
import re

SOGLIA_TONER = 20          # come la barretta rossa delle stampanti
GIORNI_ARRIVATI = 5        # toner arrivato e non montato: da qui compare
OPZ_PREDEFINITE = {"soglia_toner": SOGLIA_TONER, "giorni_arrivati": GIORNI_ARRIVATI, "giorni_fermi": 0, "giorni_cambio": 0}
GIORNI_VERBALI = 30        # i verbali più vecchi non si ripropongono ogni giorno
SOGLIA_VUOTI = 6           # toner vuoti in ufficio: da qui compare l'avviso (come registri.SOGLIA_VUOTI)
GIORNI_SPEDIZIONE = 5      # giorni dopo i quali una spedizione non arrivata compare (come registri.GIORNI_SPEDIZIONE)
STATI_APERTI = ("Aperto", "In attesa")
NOMI_MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre",
             "Ottobre", "Novembre", "Dicembre"]
# i posti firma obbligatori di ogni tipo di verbale (come in verbali.FIRME_POSTI)
TIPI_VERBALE = {
    "trasferimento": ("Trasferimento apparato", [("tecnico", "firma tecnico di presidio")]),
    "presa_in_carico": ("Consegna e presa in carico", [("utente", "firma utente consegnatario"),
                                                       ("tecnico", "firma tecnico CED/IT")]),
    "assegnazione": ("Assegnazione materiale", [("tecnico", "firma tecnico CED/IT")]),
    "censimento": ("Censimento materiale", [("tecnico", "firma tecnico di presidio")]),
    "smarrimento_furto": ("Smarrimento o furto", [("utente", "firma del dichiarante"),
                                                  ("tecnico", "firma tecnico CED/IT")]),
    "custodia_dispositivo": ("Configurazione e custodia", [("tecnico", "firma tecnico CED/IT")]),
    "restituzione": ("Restituzione alla DCOD", [("tecnico", "firma tecnico di presidio")]),
}
GRUPPI = [("promemoria", "Promemoria"), ("presenze", "Presenze del mese"), ("fermi", "Interventi fermi da troppo tempo"),
          ("interventi", "Interventi aperti"),
          ("verbali", "Verbali da firmare"), ("tecnico", "Tecnico Konica da far venire"),
          ("toner", "Toner quasi finito"), ("arrivati", "Toner arrivati e non ancora montati"), ("scorte", "Scorta toner"),
          ("cambi", "Toner senza cambio da molto tempo"),
          ("vuoti", "Toner vuoti da smaltire"), ("spedizioni", "Spedizioni da controllare"),
          ("fuori_servizio", "Stampanti fuori servizio")]


def _s(x):
    return "" if x is None else str(x)


def una_riga(testo, limite=70):
    t = " ".join(_s(testo).split())
    return t if len(t) <= limite else t[: limite - 1] + "…"


def _data(x):
    """«aaaa-mm-gg…» o «gg/mm/aaaa…» -> date, oppure None."""
    t = _s(x).strip()
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", t, re.ASCII)
    try:
        if m:
            return datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})", t, re.ASCII)
        if m:
            return datetime.date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
    except ValueError:
        return None
    return None


def _it(d):
    return "%02d/%02d/%04d" % (d.day, d.month, d.year)


def _num(x):
    if isinstance(x, bool) or not isinstance(x, (int, float)) or x != x or x in (float("inf"), float("-inf")):
        return None
    return x


def _r(x):
    """Arrotonda come il telefono (la metà sale)."""
    return int(math.floor(x + 0.5))


def ora_pulita(x):
    """«9:5», «09:05», «9.05» -> «09:05»; qualsiasi altra cosa -> «» (senza ora vale tutta la giornata)."""
    m = re.match(r"^\s*(\d{1,2})\s*[:.]\s*(\d{2})\s*$", _s(x), re.ASCII)
    if not m:
        return ""
    h, mi = int(m.group(1)), int(m.group(2))
    return "%02d:%02d" % (h, mi) if h <= 23 and mi <= 59 else ""


def opzioni(opz):
    """Le soglie scelte dall'utente: numeri interi da 0 in su; quello che non è valido torna al valore di partenza."""
    out = dict(OPZ_PREDEFINITE)
    if isinstance(opz, dict):
        for k in out:
            v = _num(opz.get(k))
            if v is not None and v >= 0:
                out[k] = int(v)
    return out


def da_giorni(n):
    if n <= 0:
        return "oggi"
    if n == 1:
        return "da ieri"
    return "da %d giorni" % n


def _chiave(r):
    return (_s(r.get("_ord")), _s(r.get("id")))


def compila(dati, oggi, opz=None):
    """dati = {interventi, verbali, toner, scorte, tecnico, vuoti, spedizioni, fuori_servizio, presenze, promemoria, arrivati, cambi};
    oggi = «aaaa-mm-gg»; opz = {soglia_toner, giorni_arrivati, giorni_fermi, giorni_cambio} (0 = quell'avviso è spento).
    -> {"oggi": …, "gruppi": [{"chiave", "titolo", "righe": [{"tipo", "id", "titolo", "sotto"}]}], "totale": n}"""
    dati = dati if isinstance(dati, dict) else {}
    op = opzioni(opz)
    oggi_d = _data(oggi)
    if oggi_d is None:
        return {"oggi": "", "gruppi": [], "totale": 0}

    def lista(k):
        v = dati.get(k)
        return [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []

    out = {k: [] for k, _ in GRUPPI}
    # promemoria: [{id, testo, data, ora, stato}] — quelli di oggi o scaduti, non ancora «Fatto»
    for p in lista("promemoria"):
        d = _data(p.get("data"))
        if d is None or d > oggi_d or _s(p.get("stato")).strip().lower() == "fatto":
            continue
        ora = ora_pulita(p.get("ora"))
        quando = ("oggi alle %s" % ora) if d == oggi_d and ora else ("oggi" if d == oggi_d else "scaduto il %s%s" % (_it(d), (" alle " + ora) if ora else ""))
        out["promemoria"].append({"_ord": d.isoformat() + (ora or "00:00"), "tipo": "promemoria", "id": _s(p.get("id")),
                                  "titolo": una_riga(p.get("testo"), 70) or "Promemoria", "sotto": quando})
    # presenze: [{mese, anno, m, ritardo}]
    for p in lista("presenze"):
        m, a = _num(p.get("m")), _num(p.get("anno"))
        if m is None or a is None or not 0 <= int(m) <= 11:
            continue
        rit = _num(p.get("ritardo")) or 0
        out["presenze"].append({"_ord": _s(p.get("mese")), "tipo": "presenze", "id": _s(p.get("mese")),
                                "titolo": "Invia le presenze di %s %d" % (NOMI_MESI[int(m)], int(a)),
                                "sotto": ("oggi è l'ultimo giorno lavorativo" if rit <= 0 else
                                          "sono passati %d %s dall'ultimo giorno lavorativo" % (int(rit), "giorno" if int(rit) == 1 else "giorni"))})
    # interventi aperti
    for i in lista("interventi"):
        if _s(i.get("stato")) not in STATI_APERTI:
            continue
        d = _data(i.get("data_ora"))
        giorni = (oggi_d - d).days if d else 0
        extra = [_s(i.get("stato")), da_giorni(giorni) if d else ""]
        tk = _s(i.get("ticket")).strip()
        if tk:
            extra.append(una_riga(tk, 24))
        nome = una_riga(i.get("utente"), 40)
        rich = una_riga(i.get("richiesta"), 70)
        fermo = op["giorni_fermi"] > 0 and d is not None and giorni >= op["giorni_fermi"]
        out["fermi" if fermo else "interventi"].append({"_ord": d.isoformat() if d else "9999", "tipo": "intervento", "id": _s(i.get("id")),
                                  "titolo": " · ".join(x for x in (nome, rich) if x) or "Intervento senza testo",
                                  "sotto": " · ".join(x for x in extra if x)})
    # verbali con firme obbligatorie mancanti
    limite = oggi_d - datetime.timedelta(days=GIORNI_VERBALI)
    for v in lista("verbali"):
        tipo = _s(v.get("tipo"))
        if tipo not in TIPI_VERBALE or v.get("scansione") is True:
            continue
        firme = {_s(k) for k in (v.get("firme") or [])} if isinstance(v.get("firme"), (list, tuple)) else set()
        cart = {_s(k) for k in (v.get("cartaceo") or [])} if isinstance(v.get("cartaceo"), (list, tuple)) else set()
        manca = [lab for k, lab in TIPI_VERBALE[tipo][1] if k not in firme and k not in cart]
        if not manca:
            continue
        d = _data(v.get("data"))
        if d is not None and d < limite:
            continue
        persona = una_riga(v.get("persona"), 40)
        out["verbali"].append({"_ord": d.isoformat() if d else "0000", "tipo": "verbale", "id": _s(v.get("id")),
                               "titolo": " · ".join(x for x in (TIPI_VERBALE[tipo][0], persona) if x),
                               "sotto": "manca la " + " e la ".join(manca) + ((" · del %s" % _it(d)) if d else "")})
    # tecnico Konica
    for t in lista("tecnico"):
        if _s(t.get("stato")) != "Richiesto":
            continue
        d = _data(t.get("data_ora"))
        sotto = ["richiesto il %s" % _it(d)] if d else []
        if _s(t.get("problema")).strip():
            sotto.append(una_riga(t.get("problema"), 60))
        out["tecnico"].append({"_ord": d.isoformat() if d else "9999", "tipo": "stampante", "id": _s(t.get("stampante_id") or t.get("id")),
                               "titolo": "%s · intervento del tecnico da eseguire" % (una_riga(t.get("stampante"), 50) or "Stampante"),
                               "sotto": " · ".join(sotto)})
    # toner stimato basso
    bassi = set()
    for t in lista("toner"):
        pct = _num(t.get("pct"))
        if pct is None or pct > op["soglia_toner"]:
            continue
        bassi.add((_s(t.get("id")), _s(t.get("colore")).lower()))
        letto = t.get("letto") is True
        nome = una_riga(t.get("stampante"), 50) or "Stampante"
        out["toner"].append({"_ord": "%03d" % max(0, min(999, _r(pct))) + nome.lower() + _s(t.get("colore")), "tipo": "stampante",
                             "id": _s(t.get("id")), "titolo": ("%s · vaschetta" % nome) if _s(t.get("colore")).lower() == "vaschetta" else "%s · toner %s" % (nome, _s(t.get("colore")).lower()),
                             "sotto": (("letto dalla stampante: %d%%" % _r(pct)) if _r(pct) > 0 else "letto dalla stampante: finito (0%)") if letto
                             else (("stimato circa %d%%" % _r(pct)) if _r(pct) > 0 else "stimato finito")})
    # toner arrivati con la bolla e non ancora montati: [{id, colore, dove, modello, data_arrivo, stato}]
    for b in lista("arrivati"):
        d = _data(b.get("data_arrivo"))
        if op["giorni_arrivati"] <= 0 or d is None or _s(b.get("stato")) != "da_montare":
            continue
        giorni = (oggi_d - d).days
        if giorni < op["giorni_arrivati"]:
            continue
        col = _s(b.get("colore")).strip()
        cosa = "Vaschetta di recupero" if col.lower() == "vaschetta" else ("Toner %s" % col.lower() if col else "Toner")
        dove = una_riga(b.get("dove"), 50)
        out["arrivati"].append({"_ord": d.isoformat() + _s(b.get("id")), "tipo": "bolla", "id": _s(b.get("id")),
                                "titolo": " · ".join(x for x in (cosa, dove) if x),
                                "sotto": "arrivato %s e non ancora montato (bolla del %s)" % (da_giorni(giorni), _it(d))})
    # scorte
    for r in lista("scorte"):
        q, sg = _num(r.get("quantita")), _num(r.get("soglia"))
        if q is None:
            continue
        sg = sg if sg is not None else 0
        if q > sg and q > 0:
            continue
        finito = q <= 0
        out["scorte"].append({"_ord": ("0" if finito else "1") + _s(r.get("modello")).lower() + _s(r.get("colore")).lower(),
                              "tipo": "scorta", "id": _s(r.get("modello")) + "|" + _s(r.get("colore")),
                              "titolo": "%s · scorta %s" % (una_riga(r.get("modello"), 40) or "Modello", _s(r.get("colore")).lower()),
                              "sotto": "finita" if finito else "in esaurimento, ne restano %d" % int(q)})
    # toner senza cambio da molto tempo: [{id, stampante, colore, ultimo}] (solo se non sono già nell'elenco dei toner bassi)
    for c in lista("cambi"):
        d = _data(c.get("ultimo"))
        if op["giorni_cambio"] <= 0 or d is None or (_s(c.get("id")), _s(c.get("colore")).lower()) in bassi:
            continue
        giorni = (oggi_d - d).days
        if giorni < op["giorni_cambio"]:
            continue
        nome = una_riga(c.get("stampante"), 50) or "Stampante"
        col = _s(c.get("colore")).lower()
        out["cambi"].append({"_ord": d.isoformat() + nome.lower() + col, "tipo": "stampante", "id": _s(c.get("id")),
                             "titolo": ("%s · vaschetta" % nome) if col == "vaschetta" else "%s · toner %s" % (nome, col),
                             "sotto": "ultimo cambio il %s, %s: controlla il livello" % (_it(d), da_giorni(giorni))})
    # toner vuoti in ufficio: dati = [{toner, vaschette, ultimo_ritiro}]
    for v in lista("vuoti"):
        t, vs = _num(v.get("toner")), _num(v.get("vaschette"))
        t = max(0, int(t)) if t is not None else 0
        vs = max(0, int(vs)) if vs is not None else 0
        if t < SOGLIA_VUOTI:
            continue
        ultimo = _data(v.get("ultimo_ritiro"))
        out["vuoti"].append({"_ord": "0", "tipo": "vuoti", "id": "vuoti",
                             "titolo": "%d toner vuoti in ufficio" % t + ((" e %d %s" % (vs, "vaschetta" if vs == 1 else "vaschette")) if vs else ""),
                             "sotto": ("ultimo ritiro il %s" % _it(ultimo)) if ultimo else "nessun ritiro registrato"})
    # spedizioni: con un problema, oppure «Spedito» da almeno GIORNI_SPEDIZIONE giorni
    for sp in lista("spedizioni"):
        stato = _s(sp.get("stato"))
        d = _data(sp.get("data"))
        giorni = (oggi_d - d).days if d else None
        if stato == "Problema":
            pass
        elif stato == "Spedito" and giorni is not None and giorni >= GIORNI_SPEDIZIONE:
            pass
        else:
            continue
        dove, cosa = una_riga(sp.get("a"), 40), una_riga(sp.get("cosa"), 60)
        sotto = ["problema segnalato" if stato == "Problema" else "non risulta ancora arrivata"]
        if giorni is not None:
            sotto.append("spedita %s" % da_giorni(giorni))
        if _s(sp.get("corriere")).strip():
            sotto.append(una_riga(sp.get("corriere"), 30))
        out["spedizioni"].append({"_ord": d.isoformat() if d else "9999", "tipo": "spedizione", "id": _s(sp.get("id")),
                                  "titolo": " · ".join(x for x in (("Spedizione a %s" % dove) if dove else "Spedizione", cosa) if x),
                                  "sotto": " · ".join(sotto)})
    # fuori servizio
    for p in lista("fuori_servizio"):
        nome = una_riga(p.get("nome"), 50) or "Stampante"
        out["fuori_servizio"].append({"_ord": nome.lower(), "tipo": "stampante", "id": _s(p.get("id")), "titolo": nome,
                                      "sotto": " · ".join(x for x in ("fuori servizio", una_riga(p.get("dove"), 60)) if x)})
    gruppi, totale = [], 0
    for chiave, titolo in GRUPPI:
        righe = sorted(out[chiave], key=_chiave)
        if not righe:
            continue
        for r in righe:
            r.pop("_ord", None)
        gruppi.append({"chiave": chiave, "titolo": titolo, "righe": righe})
        totale += len(righe)
    return {"oggi": oggi_d.isoformat(), "gruppi": gruppi, "totale": totale}


def riassunto(res):
    """Una frase per dire quante cose ci sono («Oggi hai 5 cose da fare: …»)."""
    n = res.get("totale", 0)
    if not n:
        return "Oggi non hai niente da fare: tutto in ordine."
    return "Oggi hai %d %s da fare." % (n, "cosa" if n == 1 else "cose")
