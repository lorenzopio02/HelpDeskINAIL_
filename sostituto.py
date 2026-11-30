# -*- coding: utf-8 -*-
"""
«Foglio per chi mi sostituisce»: una pagina con tutto quello che serve a un collega mentre sei via — interventi da seguire,
tecnico Konica da far venire, stampanti con problemi, spedizioni in corso, a chi rivolgersi — e le istruzioni scritte da te.
Qui c'è solo la parte che decide cosa scrivere (funzioni pure: ricevono i dati già pronti); il PDF lo fa sostituto_ui.py.
Il gemello per il telefono è docs/sostituto.js: v3/parity_sostituto.py controlla che diano lo stesso risultato.
"""
import re

from oggi import _data, _it, _num, _r, _s, da_giorni, una_riga

TITOLO = "Foglio per chi mi sostituisce"
STATI_APERTI = ("Aperto", "In attesa")
SOGLIA_TONER = 20                      # come la barretta rossa delle stampanti
LIMITE_GUIDA = 1500                    # le istruzioni lunghe si accorciano: il foglio deve restare di una pagina
RUOLI = ["Tecnico Konica", "Assistenza", "Referente locale", "Fornitore", "Altro"]
SEZIONI = [("interventi", "Interventi da seguire"), ("tecnico", "Tecnico Konica da far venire"),
           ("stampanti", "Stampanti con problemi"), ("spedizioni", "Spedizioni in corso"),
           ("contatti", "A chi rivolgersi")]
VUOTO = {"interventi": "Nessun intervento aperto.", "tecnico": "Nessun intervento del tecnico da far fare.",
         "stampanti": "Nessuna stampante con problemi.", "spedizioni": "Nessuna spedizione in corso.",
         "contatti": "Nessun contatto in rubrica."}
MASSIMI = {"interventi": 10, "tecnico": 5, "stampanti": 8, "spedizioni": 6, "contatti": 12}


def periodo_testo(dal, al):
    """«dal 02/12/2026 al 11/12/2026» (o «dal …», «fino al …», oppure vuoto se non scrivi niente)."""
    d, a = _data(dal), _data(al)
    if d and a:
        return "dal %s al %s" % (_it(d), _it(a))
    if d:
        return "dal %s" % _it(d)
    if a:
        return "fino al %s" % _it(a)
    return ""


def guida_testo(testo, limite=LIMITE_GUIDA):
    """Le istruzioni pulite: a capo uniformi, niente spazi a fine riga, al massimo una riga vuota di seguito; se sono
    troppo lunghe si tagliano (con «…») per non far uscire il foglio dalla pagina."""
    t = re.sub(r"\r\n?", "\n", _s(testo))
    t = "\n".join(riga.rstrip(" \t") for riga in t.split("\n"))
    t = re.sub(r"\n{3,}", "\n\n", t).strip()
    ch = list(t)
    return t if len(ch) <= limite else "".join(ch[: limite - 1]).rstrip() + "…"


def compila(dati, oggi, dal="", al="", massimi=None):
    """dati = {nome, interventi, tecnico, fuori_servizio, toner, spedizioni, contatti, guida}; oggi = «aaaa-mm-gg».
    -> {"oggi", "titolo", "da", "dal", "al", "periodo", "sezioni": [{"chiave", "titolo", "righe": [{"titolo", "sotto"}], "altre", "vuoto"}], "guida"}"""
    dati = dati if isinstance(dati, dict) else {}
    oggi_d = _data(oggi)
    if oggi_d is None:
        return {"oggi": "", "titolo": TITOLO, "da": "", "dal": "", "al": "", "periodo": "", "sezioni": [], "guida": ""}
    cap = dict(MASSIMI)
    if isinstance(massimi, dict):
        for k, v in massimi.items():
            n = _num(v)
            if k in cap and n is not None and n >= 1:
                cap[k] = int(n)

    def lista(k):
        v = dati.get(k)
        return [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []

    out = {k: [] for k, _ in SEZIONI}
    for i in lista("interventi"):
        if _s(i.get("stato")) not in STATI_APERTI:
            continue
        d = _data(i.get("data_ora"))
        giorni = (oggi_d - d).days if d else 0
        nome, rich = una_riga(i.get("utente"), 40), una_riga(i.get("richiesta"), 80)
        sotto = [_s(i.get("stato")), da_giorni(giorni) if d else "", una_riga(_s(i.get("ticket")).strip(), 24)]
        out["interventi"].append({"_ord": d.isoformat() if d else "9999", "_id": _s(i.get("id")),
                                  "titolo": " · ".join(x for x in (nome, rich) if x) or "Intervento senza testo",
                                  "sotto": " · ".join(x for x in sotto if x)})
    for t in lista("tecnico"):
        if _s(t.get("stato")) != "Richiesto":
            continue
        d = _data(t.get("data_ora"))
        sotto = ["richiesto il %s" % _it(d)] if d else []
        if _s(t.get("problema")).strip():
            sotto.append(una_riga(t.get("problema"), 60))
        out["tecnico"].append({"_ord": d.isoformat() if d else "9999", "_id": _s(t.get("id")),
                               "titolo": una_riga(t.get("stampante"), 50) or "Stampante", "sotto": " · ".join(sotto)})
    for p in lista("fuori_servizio"):
        nome = una_riga(p.get("nome"), 50) or "Stampante"
        out["stampanti"].append({"_ord": "0" + nome.lower(), "_id": _s(p.get("id")), "titolo": nome,
                                 "sotto": " · ".join(x for x in ("fuori servizio", una_riga(p.get("dove"), 60)) if x)})
    for t in lista("toner"):
        pct = _num(t.get("pct"))
        if pct is None or pct > SOGLIA_TONER:
            continue
        nome = una_riga(t.get("stampante"), 50) or "Stampante"
        colore = _s(t.get("colore"))
        out["stampanti"].append({"_ord": "1%03d" % max(0, min(999, _r(pct))) + nome.lower() + colore, "_id": _s(t.get("id")),
                                 "titolo": ("%s · vaschetta" % nome) if colore.lower() == "vaschetta" else "%s · toner %s" % (nome, colore.lower()),
                                 "sotto": ("stimato circa %d%%" % _r(pct)) if _r(pct) > 0 else "stimato finito"})
    for sp in lista("spedizioni"):
        stato = _s(sp.get("stato"))
        if stato not in ("Spedito", "Problema"):
            continue
        d = _data(sp.get("data"))
        giorni = (oggi_d - d).days if d else None
        dove, cosa = una_riga(sp.get("a"), 40), una_riga(sp.get("cosa"), 60)
        sotto = ["problema segnalato" if stato == "Problema" else "in viaggio"]
        if giorni is not None:
            sotto.append("spedita %s" % da_giorni(giorni))
        if _s(sp.get("corriere")).strip():
            sotto.append(una_riga(sp.get("corriere"), 30))
        if _s(sp.get("tracking")).strip():
            sotto.append("tracking %s" % una_riga(sp.get("tracking"), 40))
        if _s(sp.get("destinatario")).strip():
            sotto.append("per %s" % una_riga(sp.get("destinatario"), 40))
        out["spedizioni"].append({"_ord": d.isoformat() if d else "9999", "_id": _s(sp.get("id")),
                                  "titolo": " · ".join(x for x in (("Spedizione a %s" % dove) if dove else "Spedizione", cosa) if x),
                                  "sotto": " · ".join(sotto)})
    for c in lista("contatti"):
        nome = una_riga(c.get("nome"), 50)
        if not nome:
            continue
        ruolo = _s(c.get("ruolo"))
        sotto = [una_riga(ruolo, 30), una_riga(c.get("sede"), 30)]
        if _s(c.get("telefono")).strip():
            sotto.append("tel. %s" % una_riga(c.get("telefono"), 30))
        if _s(c.get("cellulare")).strip():
            sotto.append("cell. %s" % una_riga(c.get("cellulare"), 30))
        sotto.append(una_riga(c.get("email"), 50))
        pos = RUOLI.index(ruolo) if ruolo in RUOLI else 99
        out["contatti"].append({"_ord": "%02d" % pos + nome.lower(), "_id": _s(c.get("id")), "titolo": nome,
                                "sotto": " · ".join(x for x in sotto if x)})
    sezioni = []
    for chiave, titolo in SEZIONI:
        righe = sorted(out[chiave], key=lambda r: (r["_ord"], r["_id"]))
        mostrate = [{"titolo": r["titolo"], "sotto": r["sotto"]} for r in righe[: cap[chiave]]]
        sezioni.append({"chiave": chiave, "titolo": titolo, "righe": mostrate, "altre": max(0, len(righe) - cap[chiave]),
                        "vuoto": VUOTO[chiave]})
    dal_d, al_d = _data(dal), _data(al)
    return {"oggi": oggi_d.isoformat(), "titolo": TITOLO, "da": una_riga(dati.get("nome"), 60),
            "dal": _it(dal_d) if dal_d else "", "al": _it(al_d) if al_d else "", "periodo": periodo_testo(dal, al),
            "sezioni": sezioni, "guida": guida_testo(dati.get("guida"))}


def altre_testo(n):
    """«…e altri 3.» sotto una sezione che non ha mostrato tutto."""
    return "…e un'altra voce." if n == 1 else "…e altre %d voci." % n if n > 1 else ""
