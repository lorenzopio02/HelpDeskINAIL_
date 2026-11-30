# -*- coding: utf-8 -*-
"""Elenco delle stampanti nuove di Via delle Porte Nuove 61 (Firenze): 19 bizhub C251i divise per piano.

Funzioni senza finestre, così si provano da sole. Il programma le usa una volta sola (alla prima apertura dopo
l'aggiornamento, con conferma) per togliere le stampanti vecchie e metterci queste. L'indirizzo IP non c'è:
lo scrive l'utente dalla scheda di ogni stampante."""

EDIFICIO_NOME = "Sede di Firenze - Via delle Porte Nuove"
EDIFICIO_SEDE = "Firenze"
INDIRIZZO = "Via delle Porte Nuove 61, 50144 Firenze"
MODELLO = "bizhub C251i"
ANNO = 2026
ID_ELENCO = "2026-11-30"          # serve a ricordare che la sostituzione è stata fatta (o rifiutata per sempre)

# (piano, stanza, numero di serie, data) come nell'elenco: PT = piano terra, P1…P5 = 1° … 5° piano
RIGHE = [
    ("P1", "corridoio", "AA2M021501356", "25-nov"),
    ("P1", "115",       "A93E021031954", "25-nov"),
    ("P1", "corridoio", "A93E021031962", "25-nov"),
    ("PT", "T12",       "A93E021032317", "25-nov"),
    ("PT", "corridoio", "AA2M021501417", "25-nov"),
    ("PT", "Infermieri", "A93E021031976", "25-nov"),
    ("PT", "0",         "A93E021032278", "25-nov"),
    ("P2", "corridoio", "AA2M021501428", "27-nov"),
    ("P2", "corridoio", "A93E021032320", "27-nov"),
    ("P3", "0",         "A93E021032062", "27-nov"),
    ("P3", "corridoio", "A93E021032017", "27-nov"),
    ("P3", "corridoio", "AA2M021501199", "27-nov"),
    ("P4", "corridoio", "AA2M021501204", "27-nov"),
    ("P4", "414",       "AA2M021501424", "27-nov"),
    ("P4", "corridoio", "A93E021032271", "30-nov"),
    ("P4", "corridoio", "A93E021032045", "30-nov"),
    ("P5", "corridoio", "A93E021032315", "30-nov"),
    ("P5", "corridoio", "AA2M021501435", "30-nov"),
    ("P5", "corridoio", "AA2M021501457", "30-nov"),
]

MESI = {"gen": 1, "feb": 2, "mar": 3, "apr": 4, "mag": 5, "giu": 6, "lug": 7, "ago": 8,
        "set": 9, "ott": 10, "nov": 11, "dic": 12}


def piano_numero(testo):
    """«PT» → 0 (piano terra), «P3» → 3."""
    t = str(testo or "").strip().upper()
    if t == "PT":
        return 0
    if t.startswith("P") and t[1:].isdigit():
        return int(t[1:])
    raise ValueError("Piano non valido: %r" % testo)


def data_testo(testo, anno=ANNO):
    """«25-nov» → «25/11/2026»."""
    g, _, m = str(testo or "").strip().lower().partition("-")
    if not g.isdigit() or m[:3] not in MESI:
        return ""
    return "%02d/%02d/%04d" % (int(g), MESI[m[:3]], anno)


def elenco():
    """Le stampanti nuove, pronte da inserire: [{piano, nome, modello, seriale, stanza, ip, note, fuori_servizio}].
    Il nome è la stanza («Stanza 115», «Infermieri»); i corridoi dello stesso piano sono «Corridoio 1», «Corridoio 2»…
    (si cambiano dalla scheda della stampante). Il numero «0» resta com'è scritto nell'elenco."""
    quanti = {}
    for p, st, _s, _d in RIGHE:
        quanti[(piano_numero(p), st.strip().casefold())] = quanti.get((piano_numero(p), st.strip().casefold()), 0) + 1
    visti, out = {}, []
    for p, st, ser, dat in RIGHE:
        piano, chiave = piano_numero(p), st.strip().casefold()
        if chiave == "corridoio":
            visti[(piano, chiave)] = visti.get((piano, chiave), 0) + 1
            nome = "Corridoio" + (" %d" % visti[(piano, chiave)] if quanti[(piano, chiave)] > 1 else "")
        elif st.strip().isdigit() or (st.strip()[:1].upper() == "T" and st.strip()[1:].isdigit()):
            nome = "Stanza " + st.strip().upper()
        else:
            nome = st.strip()
        d = data_testo(dat)
        out.append({"piano": piano, "nome": nome, "modello": MODELLO, "seriale": ser.strip().upper(),
                    "stanza": st.strip(), "ip": "",
                    "note": ("Data nell'elenco: %s" % d) if d else "", "fuori_servizio": False})
    return out


def seriali():
    return {r[2].strip().upper() for r in RIGHE}
