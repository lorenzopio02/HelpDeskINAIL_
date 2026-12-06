# -*- coding: utf-8 -*-
"""
Ferie e permessi: quanti ne restano e il riepilogo dell'anno.

Si scrive una volta sola quanti giorni di ferie e quante ore di permesso hai all'anno (nei «Dati per i moduli»).
Ogni richiesta toglie i suoi giorni di lavoro: sabati, domeniche e festivi non contano (le feste nazionali, la
Pasquetta e la festa del patrono della sede, di solito il 24 giugno a Firenze). Un giorno di lavoro vale 8 ore.

Che cosa si toglie da che cosa:
  - «Ferie» toglie dai giorni di ferie;
  - «Permesso» toglie dalle ore di permesso;
  - «Malattia», «Visita medica» e «Altro» non tolgono niente, ma si vedono nel riepilogo dell'anno;
  - le richieste «Rifiutata» e quelle cancellate non contano.

Questo file non ha finestre. Lo stesso identico calcolo è in docs/ferie.js (telefono): il test v3/parity_ferie.py
controlla che diano gli stessi risultati.
"""
import datetime
import re

import registri as R
import presenze as P

GIORNO_MIN = 480                 # un giorno di lavoro = 8 ore
MAX_GIORNI = 400                 # una richiesta più lunga di così viene tagliata (dati sbagliati)
ANNO_MIN, ANNO_MAX = 1970, 2100


# ------------------------------------------------------------------------------------------------
# Giorni di lavoro
# ------------------------------------------------------------------------------------------------
def festivi_anno(y, patrono=""):
    """Insieme di (mese, giorno) festivi dell'anno: feste nazionali, Pasquetta e, se c'è, la festa del patrono («gg/mm»)."""
    s = set()
    for m in range(12):
        for d in P.festivi(y, m, False):
            s.add((m + 1, d))
    gm = R.pulisci_gm(patrono)
    if gm:
        g, me = [int(x) for x in gm.split("/")]
        s.add((me, g))
    return s


def _data(iso):
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", iso) if isinstance(iso, str) else None
    if not m:
        return None
    try:
        d = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except ValueError:
        return None
    return d if ANNO_MIN <= d.year <= ANNO_MAX else None


def giorni_lavorativi(dal, al="", patrono=""):
    """Le date (aaaa-mm-gg) da «dal» ad «al» (compresi) che non sono sabato, domenica o festivi."""
    a, b = _data(dal), _data(al or dal)
    if not a or not b or b < a:
        return []
    if (b - a).days >= MAX_GIORNI:
        b = a + datetime.timedelta(days=MAX_GIORNI - 1)
    cache, out, d = {}, [], a
    while d <= b:
        if d.weekday() < 5:
            if d.year not in cache:
                cache[d.year] = festivi_anno(d.year, patrono)
            if (d.month, d.day) not in cache[d.year]:
                out.append(d.isoformat())
        d += datetime.timedelta(days=1)
    return out


def _min_ora(s):
    """«09:30» -> 570 (minuti dalla mezzanotte); None se non è un'ora."""
    m = re.match(r"^(\d{1,2}):(\d{2})$", s) if isinstance(s, str) else None
    return int(m.group(1)) * 60 + int(m.group(2)) if m else None


def _poche_ore(d):
    """True se la richiesta è per poche ore di un giorno (ci sono «dalle» e «alle» scritti bene)."""
    return _min_ora(d.get("ora_da")) is not None and _min_ora(d.get("ora_a")) is not None


def minuti_per_mese(dati, patrono=""):
    """{(anno, mese): minuti di assenza} di una richiesta. Poche ore = quelle ore (al massimo 8) nel giorno scelto,
    se è un giorno di lavoro; altrimenti 8 ore per ogni giorno di lavoro."""
    dal, al = dati.get("dal") or "", dati.get("al") or dati.get("dal") or ""
    out = {}
    if _poche_ore(dati):
        g = giorni_lavorativi(dal, dal, patrono)
        if g:
            out[(int(g[0][:4]), int(g[0][5:7]))] = min(GIORNO_MIN, max(0, _min_ora(dati["ora_a"]) - _min_ora(dati["ora_da"])))
        return out
    for g in giorni_lavorativi(dal, al, patrono):
        k = (int(g[:4]), int(g[5:7]))
        out[k] = out.get(k, 0) + GIORNO_MIN
    return out


def minuti_per_anno(dati, patrono=""):
    out = {}
    for (y, _m), v in minuti_per_mese(dati, patrono).items():
        out[y] = out.get(y, 0) + v
    return out


def _vive(righe):
    """Le richieste che contano: non cancellate e non rifiutate."""
    for r in righe or []:
        if not isinstance(r, dict) or r.get("eliminata"):
            continue
        d = r.get("dati")
        if isinstance(d, dict) and d.get("stato") != "Rifiutata":
            yield d


def usato(righe, anno, patrono=""):
    """{tipo: minuti} usati in quell'anno."""
    out = {t: 0 for t in R.TIPI_ASSENZA}
    for d in _vive(righe):
        t = d.get("tipo")
        if isinstance(t, str) and t in out:
            out[t] += minuti_per_anno(d, patrono).get(anno, 0)
    return out


# ------------------------------------------------------------------------------------------------
# Come si scrivono i numeri
# ------------------------------------------------------------------------------------------------
def testo_ore(m):
    """90 -> «1 h 30 min»; 120 -> «2 h»; 45 -> «45 min»; 0 -> «0 h»."""
    neg, m = m < 0, abs(m)
    h, mi = divmod(m, 60)
    t = " ".join(x for x in ((("%d h" % h) if h else ""), (("%d min" % mi) if mi else "")) if x) or "0 h"
    return ("-" + t) if neg else t


def testo_giorni(m):
    """960 -> «2 giorni»; 480 -> «1 giorno»; 720 -> «1 giorno e 4 h»; 120 -> «2 h»."""
    neg, m = m < 0, abs(m)
    g, r = divmod(m, GIORNO_MIN)
    parti = []
    if g or not r:
        parti.append("%d %s" % (g, "giorno" if g == 1 else "giorni"))
    if r:
        parti.append(testo_ore(r))
    t = " e ".join(parti)
    return ("-" + t) if neg else t


def _tot_min(an, k):
    """I giorni (k = ferie_annue) o le ore (k = permessi_ore) all'anno scritti nei dati, in minuti. None = non scritti."""
    c = R.centesimi((an or {}).get(k))
    if not c:
        return None
    return (c * (GIORNO_MIN if k == "ferie_annue" else 60) + 50) // 100


def rimaste(righe, an, anno):
    """Quello che resta nell'anno. {anno, patrono, ferie: {tot, usate, resta}, permessi: {...}, malattia, visita, altro}
    (minuti; tot e resta sono None se non hai scritto quanti ne hai all'anno)."""
    an = an if isinstance(an, dict) else {}
    patrono = an.get("patrono", "24/06")
    u = usato(righe, anno, patrono)

    def blocco(k, tipo):
        tot = _tot_min(an, k)
        return {"tot": tot, "usate": u[tipo], "resta": None if tot is None else tot - u[tipo]}
    return {"anno": anno, "patrono": R.pulisci_gm(patrono), "ferie": blocco("ferie_annue", "Ferie"),
            "permessi": blocco("permessi_ore", "Permesso"), "malattia": u["Malattia"], "visita": u["Visita medica"], "altro": u["Altro"]}


def _giorni_num(m):
    """960 -> «2», 720 -> «1 giorno e 4 h»: il totale dopo «su»."""
    g, r = divmod(m, GIORNO_MIN)
    return str(g) if not r else testo_giorni(m)


def righe_rimaste(r, altre=True):
    """Le frasi da mostrare (una per cosa). altre=False: solo ferie e permessi."""
    out = []
    f, p = r["ferie"], r["permessi"]
    if f["tot"] is None:
        out.append("Ferie: scrivi quanti giorni hai all'anno per vedere quanti ne restano (usati: %s)." % testo_giorni(f["usate"]))
    elif f["resta"] < 0:
        out.append("Ferie: hai superato di %s il limite di quest'anno (%s)." % (testo_giorni(-f["resta"]), testo_giorni(f["tot"])))
    else:
        out.append("Ferie rimaste: %s su %s." % (testo_giorni(f["resta"]), _giorni_num(f["tot"])))
    if p["tot"] is None:
        out.append("Permessi: scrivi quante ore hai all'anno per vedere quante ne restano (usate: %s)." % testo_ore(p["usate"]))
    elif p["resta"] < 0:
        out.append("Permessi: hai superato di %s il limite di quest'anno (%s)." % (testo_ore(-p["resta"]), testo_ore(p["tot"])))
    else:
        out.append("Permessi rimasti: %s su %s." % (testo_ore(p["resta"]), testo_ore(p["tot"])))
    if altre:
        if r["malattia"]:
            out.append("Malattia: %s." % testo_giorni(r["malattia"]))
        if r["visita"]:
            out.append("Visite mediche: %s." % testo_giorni(r["visita"]))
        if r["altro"]:
            out.append("Altre assenze: %s." % testo_giorni(r["altro"]))
    return out


def riga_rimaste(r):
    """Una riga sola per la tessera «Ferie e permessi»: «ferie rimaste 12 su 28 · permessi rimasti 24 h su 32 h»."""
    parti = []
    f, p = r["ferie"], r["permessi"]
    if f["tot"] is not None:
        parti.append("ferie rimaste %s su %s" % (_giorni_num(f["resta"]), _giorni_num(f["tot"])) if f["resta"] >= 0
                     else "ferie finite: %s in più" % testo_giorni(-f["resta"]))
    if p["tot"] is not None:
        parti.append("permessi rimasti %s su %s" % (testo_ore(p["resta"]), testo_ore(p["tot"])) if p["resta"] >= 0
                     else "permessi finiti: %s in più" % testo_ore(-p["resta"]))
    return " · ".join(parti)


# ------------------------------------------------------------------------------------------------
# Riepilogo dell'anno (per il PDF)
# ------------------------------------------------------------------------------------------------
INTEST_RICHIESTE = ["Mese", "Dal", "Al", "Tipo", "Quando", "Giorni", "Ore", "Stato"]
PESI_RICHIESTE = [24, 22, 22, 28, 40, 16, 22, 26]
INTEST_MESI = ["Mese", "Ferie", "Permessi", "Malattia", "Visite e altro"]
PESI_MESI = [34, 50, 50, 50, 50]


def _ore_tot(m):
    return testo_ore(m) if m else "—"


def _cella(m):
    """«2 giorni (16 h)», «4 h» o «—»."""
    if not m:
        return "—"
    return "%s (%s)" % (testo_giorni(m), testo_ore(m)) if m >= GIORNO_MIN else testo_ore(m)


def riepilogo_anno(righe, an, anno):
    """Tutto quello che serve al PDF dell'anno: {titolo, sotto, intest1, pesi1, righe1, intest2, pesi2, righe2, frasi, nota}.
    Le richieste sono in ordine di data; ogni giorno di lavoro conta nel suo mese."""
    an = an if isinstance(an, dict) else {}
    patrono = an.get("patrono", "24/06")
    def chiave(d):
        return tuple(d.get(k) if isinstance(d.get(k), str) else "" for k in ("dal", "al", "tipo"))
    vive = sorted(_vive(righe), key=chiave)
    righe1 = []
    mesi = {m: {"Ferie": 0, "Permesso": 0, "Malattia": 0, "Visita medica": 0, "Altro": 0} for m in range(1, 13)}
    for d in vive:
        a, b = _data(d.get("dal")), _data(d.get("al") or d.get("dal"))
        if not a or not b or b < a or not (a.year <= anno <= b.year):
            continue
        pm = minuti_per_mese(d, patrono)
        nell_anno = {m: v for (y, m), v in pm.items() if y == anno}
        tipo = d.get("tipo") if isinstance(d.get("tipo"), str) else ""
        for m, v in nell_anno.items():
            if tipo in mesi[m]:
                mesi[m][tipo] += v
        tot = sum(nell_anno.values())
        giorni = 0 if _poche_ore(d) else tot // GIORNO_MIN
        m0 = a.month if a.year == anno else 1
        righe1.append([P.NOMI[m0 - 1], R.data_it(d["dal"]), R.data_it(d["al"]) if d.get("al") and d["al"] != d["dal"] else "",
                       tipo, R.assenza_quando(d), str(giorni) if giorni else "—", testo_ore(tot) if tot else "—",
                       d.get("stato") if isinstance(d.get("stato"), str) else ""])
    righe2 = []
    for m in range(1, 13):
        x = mesi[m]
        if any(x.values()):
            righe2.append([P.NOMI[m - 1], _cella(x["Ferie"]), _cella(x["Permesso"]), _cella(x["Malattia"]), _cella(x["Visita medica"] + x["Altro"])])
    t = {k: sum(mesi[m][k] for m in mesi) for k in mesi[1]}
    righe2.append(["TOTALE %d" % anno, _cella(t["Ferie"]), _cella(t["Permesso"]), _cella(t["Malattia"]), _cella(t["Visita medica"] + t["Altro"])])
    nome = " ".join(x for x in (R.una_riga(an.get("nome"), 80), R.una_riga(an.get("cognome"), 80)) if x)
    return {"titolo": "Ferie e permessi %d" % anno + (" · " + nome if nome else ""), "sotto": "anno %d" % anno,
            "intest1": INTEST_RICHIESTE, "pesi1": PESI_RICHIESTE, "righe1": righe1,
            "intest2": INTEST_MESI, "pesi2": PESI_MESI, "righe2": righe2,
            "frasi": righe_rimaste(rimaste(righe, an, anno), False),
            "nota": "Un giorno di lavoro vale 8 ore. Sabati, domeniche e festivi non contano. Le richieste rifiutate e cancellate non sono incluse. Se una richiesta è a cavallo di due anni, qui conta solo la parte di quest'anno."}


def nome_pdf(an, anno):
    """«Ferie e permessi 2026 Sica Lorenzo Pio.pdf»."""
    an = an if isinstance(an, dict) else {}
    parti = ["Ferie e permessi %d" % anno] + [R.una_riga(an.get(k), 80) for k in ("cognome", "nome")]
    s = " ".join(x for x in parti if x)
    return re.sub(r'[\\/:*?"<>|]', "", s) + ".pdf"
