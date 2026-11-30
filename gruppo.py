# -*- coding: utf-8 -*-
"""
Un intervento per più persone: l'intervento resta di UNA persona (quella che ti ha chiamato) e le altre che ne hanno
avuto bisogno si scrivono in «Altre persone». Qui ci sono le regole per pulire l'elenco e per cercare.
Le stesse regole stanno nel telefono (docs/gruppo.js): v3/parity_gruppo.py controlla che diano gli stessi risultati.
Niente database e niente finestre: solo testi, così si provano da soli.
"""
import json
import re

MASSIMO_ALTRI = 40
_SPAZI = re.compile(r"[ \t\r\n\f\v ]+")


def spazi(testo):
    """Spazi doppi (e a capo) diventano uno solo; niente spazi ai lati."""
    return _SPAZI.sub(" ", testo if isinstance(testo, str) else "").strip(" ")


def chiave(nome):
    """«Rossi  Mario» e «mario rossi» sono la stessa persona: stesse parole, in qualunque ordine."""
    return " ".join(sorted(spazi(nome).lower().split(" "))) if spazi(nome) else ""


def _elenco(valore):
    if isinstance(valore, list):
        return valore
    if isinstance(valore, str):
        s = valore.strip()
        if s.startswith("["):
            try:
                v = json.loads(s)
            except ValueError:
                return []
            return v if isinstance(v, list) else []
        return re.split(r"[;\n]", s) if s else []
    return []


def pulisci_altri(valore, principale="", normalizza=None, massimo=MASSIMO_ALTRI):
    """L'elenco pulito delle altre persone: spazi sistemati, doppioni tolti (anche «Rossi Mario» = «Mario Rossi»),
    senza la persona principale, al massimo `massimo` nomi. `valore` può essere un elenco, un testo JSON o
    nomi separati da «;». `normalizza` (facoltativa) sistema le maiuscole di ogni nome."""
    visti, fuori = set(), []
    prima = chiave(principale)
    if prima:
        visti.add(prima)
    for x in _elenco(valore):
        if not isinstance(x, str):
            continue
        nome = spazi(x)
        if nome and normalizza:
            nome = spazi(normalizza(nome))
        if not nome:
            continue
        k = chiave(nome)
        if k in visti:
            continue
        visti.add(k)
        fuori.append(nome)
        if len(fuori) >= massimo:
            break
    return fuori


def etichetta(principale, altri):
    """«Rossi Mario +2» nelle liste: la persona principale e quante altre ce ne sono."""
    n = len(altri or [])
    return "%s +%d" % (principale, n) if n else principale


def testo_altri(altri):
    """«Bianchi Anna, Verdi Luca» (vuoto se non ce ne sono)."""
    return ", ".join(altri or [])


def corrisponde(termini, persone):
    """Vero se UNA delle persone contiene tutte le parole cercate (senza badare alle maiuscole)."""
    ts = [str(t).lower() for t in (termini or [])]
    return any(all(t in str(p).lower() for t in ts) for p in (persone or []))


def a_json(altri):
    """Come si scrive nel database: vuoto se non ce ne sono, altrimenti l'elenco in JSON."""
    return json.dumps(list(altri), ensure_ascii=False, separators=(",", ":")) if altri else ""
