# -*- coding: utf-8 -*-
"""
Contatore pagine della stampante, scritto a ogni cambio toner: da due letture dello stesso colore si ricava la «resa»
(quante pagine ha fatto quel toner) e una previsione (pagine al giorno, contatore del prossimo cambio, giorni che restano).
Le stesse regole stanno nel telefono (docs/contatore.js): v3/parity_contatore.py controlla che diano gli stessi numeri.
Solo numeri interi: niente decimali che possano dare 41,00000001.
"""
import re
from datetime import date

GIORNI_MIN = 3        # due cambi a meno di 3 giorni non contano (correzioni, doppioni): come per la stima a barrette


def pulisci_contatore(testo):
    """'12.345' / '12 345' / '12345 pag' -> 12345 ; vuoto, zero o non valido -> 0."""
    s = re.sub(r"[.\s']", "", str(testo if testo is not None else ""))
    s = re.sub(r"(?i)pag(ine)?$", "", s)
    if not re.fullmatch(r"\d{1,9}", s):
        return 0
    return int(s)


def _giorno(data_ora):
    m = re.match(r"^(\d{4})-(\d\d)-(\d\d)", str(data_ora or ""))
    if not m:
        return None
    try:
        return date(int(m.group(1)), int(m.group(2)), int(m.group(3))).toordinal()
    except ValueError:
        return None


def _mediana(valori):
    s = sorted(valori)
    n = len(s)
    if not n:
        return 0
    h = n // 2
    return s[h] if n % 2 else (s[h - 1] + s[h] + 1) // 2        # media arrotondata per eccesso, in interi


def letture(cambi, colore):
    """Le letture del contatore di un colore: [(giorno, contatore, data_ora)], una per giorno (l'ultima), in ordine."""
    per_giorno = {}
    for c in cambi:
        if c.get("colore") != colore:
            continue
        cnt = pulisci_contatore(c.get("contatore"))
        g = _giorno(c.get("data_ora"))
        if cnt > 0 and g is not None:
            prev = per_giorno.get(g)
            if prev is None or str(c.get("data_ora")) >= prev[2]:
                per_giorno[g] = (g, cnt, str(c.get("data_ora")))
    return [per_giorno[g] for g in sorted(per_giorno)]


def rese(cambi, colore):
    """[(pagine, giorni)] tra letture successive dello stesso colore (contatore che sale e almeno GIORNI_MIN giorni)."""
    ls = letture(cambi, colore)
    out = []
    for a, b in zip(ls, ls[1:]):
        giorni, pagine = b[0] - a[0], b[1] - a[1]
        if giorni >= GIORNI_MIN and pagine > 0:
            out.append((pagine, giorni))
    return out


def riepilogo(cambi, colore, oggi=None):
    """None se non ci sono almeno due letture buone; altrimenti la resa tipica e la previsione."""
    r = rese(cambi, colore)
    if not r:
        return None
    ls = letture(cambi, colore)
    resa = _mediana([p for p, _ in r])
    pagine_giorno = max(1, round_int(sum(p for p, _ in r), sum(g for _, g in r)))
    ultimo_g, ultimo_c, ultimo_d = ls[-1]
    oggi_g = oggi.toordinal() if isinstance(oggi, date) else (_giorno(oggi) if oggi else date.today().toordinal())
    durata = max(1, round_int(resa, pagine_giorno))             # giorni che dura un toner a questo ritmo
    restano = max(0, durata - max(0, oggi_g - ultimo_g))
    return {"n": len(r), "resa": resa, "pagine_giorno": pagine_giorno, "ultimo_contatore": ultimo_c, "ultima_data": ultimo_d[:10],
            "prossimo_contatore": ultimo_c + resa, "giorni_previsti": restano}


def round_int(a, b):
    """a / b arrotondato all'intero più vicino (metà in su), solo con interi."""
    return (2 * a + b) // (2 * b)


def migliaia(n):
    return "{:,}".format(int(n)).replace(",", ".")


def testo(r):
    """La riga da mostrare (None -> frase che spiega cosa serve)."""
    if not r:
        return "Scrivi il contatore a ogni cambio: dopo due cambi calcolo resa e previsione."
    giorni = ("oggi o domani" if r["giorni_previsti"] <= 1 else "tra circa %d giorni" % r["giorni_previsti"])
    return "Resa tipica %s pagine (circa %s al giorno). Prossimo cambio verso il contatore %s, %s." % (
        migliaia(r["resa"]), migliaia(r["pagine_giorno"]), migliaia(r["prossimo_contatore"]), giorni)
