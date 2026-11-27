"""Versione 2 - Ticket: numero INC, apertura di ServiceNow, testo da copiare, frasi pronte, link rapidi.

Questo file e il suo gemello docs/rapidi.js (telefono) hanno le STESSE regole: un test
(v2/parity_rapidi.py) li confronta su molti esempi.

Cosa NON fa, di proposito:
 - non chiede, non salva e non manda mai nessuna password di INAIL o di ServiceNow;
 - non entra in ServiceNow: apre solo l'indirizzo nel browser, dove accedi tu come sempre;
 - non corregge l'ortografia come farebbe una persona: «Copia per ServiceNow» fa solo una
   sistemazione semplice (spazi, maiuscole, punto finale, qualche errore comune).
"""
import re

# ---------------------------------------------------------------------------
# Numero del ticket (INC0012345, RITM0012345, RIC0012345...)
# ---------------------------------------------------------------------------
TK_RE = re.compile(r"\b([A-Za-z]{2,6})[ \t\-]?(\d{5,9})\b", re.ASCII)
TK_PERFETTO = re.compile(r"[A-Z]{2,6}\d{5,9}")


def ticket_tokens(testo):
    """Numeri di ticket scritti in un testo, in maiuscolo e senza doppioni: «inc 0012345» -> INC0012345."""
    out = []
    for lett, cifre in TK_RE.findall(str(testo or "")):
        t = lett.upper() + cifre
        if t not in out:
            out.append(t)
    return out


def ticket_principale(testo):
    """Il numero da aprire in ServiceNow: il primo INC, altrimenti il primo che c'e. '' se non ce n'e."""
    t = ticket_tokens(testo)
    for x in t:
        if x.startswith("INC"):
            return x
    return t[0] if t else ""


# ---------------------------------------------------------------------------
# Indirizzi (link rapidi e ServiceNow)
# ---------------------------------------------------------------------------
_URL_SCHEMA = re.compile(r"(https?)://([^/?#\s@]+)([/?#]\S*)?", re.I)
_URL_NUDO = re.compile(r"((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?::\d{1,5})?)([/?#]\S*)?")


def pulisci_url(u):
    """Indirizzo pronto da aprire, oppure '' se non va bene. Solo http/https; niente nome utente e
    password dentro l'indirizzo («https://nome:password@sito»): le password non si scrivono qui."""
    u = str(u or "").strip()
    if not u:
        return ""
    if "://" not in u:
        m = _URL_NUDO.fullmatch(u)
        return ("https://" + m.group(1) + (m.group(2) or "")) if m else ""
    m = _URL_SCHEMA.fullmatch(u)
    return (m.group(1).lower() + "://" + m.group(2) + (m.group(3) or "")) if m else ""


def ticket_url(base, tok):
    """Indirizzo che apre un ticket in ServiceNow. base = indirizzo di ServiceNow scritto da te: se
    contiene {INC} il numero va li; altrimenti si usa il percorso normale di ServiceNow."""
    b = pulisci_url(base)
    tok = str(tok or "").strip().upper()
    if not b or not TK_PERFETTO.fullmatch(tok):
        return ""
    if "{INC}" in b:
        return b.replace("{INC}", tok)
    origine = re.match(r"https?://[^/?#]+", b).group(0)
    return origine + "/nav_to.do?uri=task.do%3Fsysparm_query%3Dnumber%3D" + tok


def home_servicenow(base):
    """La pagina principale di ServiceNow (per il pulsante nella schermata iniziale): se l'indirizzo
    ha {INC} si prende solo la parte iniziale (il sito), senza il numero."""
    b = pulisci_url(base)
    if b and "{INC}" in b:
        return re.match(r"https?://[^/?#]+", b).group(0)
    return b


# ---------------------------------------------------------------------------
# Sistemazione semplice del testo («Copia per ServiceNow»)
# ---------------------------------------------------------------------------
LET = "A-Za-zÀ-ÿ"
_ABBR = {"ecc", "es", "sig", "sigg", "dott", "dr", "prof", "ing", "avv", "tel", "cell", "n", "nr",
         "art", "pag", "pagg", "vs", "cfr", "ca", "max", "min", "rif", "ns", "ss", "sw", "hw"}
_ERRORI = [("perchè", "perché"), ("poichè", "poiché"), ("affinchè", "affinché"), ("benchè", "benché"),
           ("finchè", "finché"), ("giacchè", "giacché"), ("purchè", "purché"), ("cosicchè", "cosicché"),
           ("quì", "qui"), ("quà", "qua"), ("sù", "su"), ("sà", "sa"), ("stà", "sta"), ("fà", "fa"),
           ("và", "va"), ("pò", "po'")]
_PAROLE = [("pc", "PC"), ("vpn", "VPN"), ("usb", "USB"), ("lan", "LAN"), ("pdf", "PDF"),
           ("wifi", "Wi-Fi"), ("outlook", "Outlook"), ("teams", "Teams"), ("windows", "Windows"),
           ("excel", "Excel"), ("servicenow", "ServiceNow")]


def _cap(s):
    return s[:1].upper() + s[1:]


def _mappa(coppie):
    m = {}
    for a, b in coppie:
        m[a] = b
        m[_cap(a)] = _cap(b)
    return m


_MAP_ERRORI = _mappa(_ERRORI)
_RE_ERRORI = re.compile(r"(^|[^%s])(%s)(?![%s])" % (LET, "|".join(sorted(map(re.escape, _MAP_ERRORI), key=len, reverse=True)), LET))
_MAP_PAROLE = _mappa(_PAROLE)
_RE_PAROLE = re.compile(r"(^|[^%s0-9_@/\\.-])(%s)(?![%s0-9_@/\\-]|\.[A-Za-z0-9])"
                        % (LET, "|".join(sorted(map(re.escape, _MAP_PAROLE), key=len, reverse=True)), LET))
_RE_E_ACC = re.compile(r"(^|[^%s0-9'])([eE])'(?![%s0-9'])" % (LET, LET))
_RE_QUAL = re.compile(r"(^|[^%s])([Qq]ual)'([èÈ])(?![%s])" % (LET, LET))
_RE_PRIMA_PUNTO = re.compile(r" +([,;.:!?])(?=\s|$)")
_RE_DOPO_VIRGOLA = re.compile(r"([,;])(?=[%s])" % LET)
_RE_FRASE = re.compile(r"(\S+)([.!?]) +([a-zà-ÿ])")
_RE_ELENCO = re.compile(r"(?:[-*•]|\d+[.)])\s")


def sistema_testo(testo):
    """Sistemazione semplice, SENZA toccare le parole che hai scelto: spazi doppi, spazio prima di
    virgola e punto, spazio dopo la virgola, maiuscola a inizio frase, punto finale, qualche errore
    comune (perchè, un pò, qual'è, E', pc...). Non e una correzione ortografica completa."""
    t = str(testo or "").replace("\r\n", "\n").replace("\r", "\n").replace(" ", " ").replace("\t", " ")
    righe = []
    for riga in t.split("\n"):
        r = re.sub(r" {2,}", " ", riga).strip()
        if r:
            r = _RE_ERRORI.sub(lambda m: m.group(1) + _MAP_ERRORI[m.group(2)], r)
            r = _RE_QUAL.sub(lambda m: m.group(1) + m.group(2) + " è", r)
            r = _RE_E_ACC.sub(lambda m: m.group(1) + ("È" if m.group(2) == "E" else "è"), r)
            r = _RE_PAROLE.sub(lambda m: m.group(1) + _MAP_PAROLE[m.group(2)], r)
            r = _RE_DOPO_VIRGOLA.sub(r"\1 ", r)
            r = _RE_PRIMA_PUNTO.sub(r"\1", r)

            def frase(m):
                prima = re.sub(r"[^%s]" % LET, "", m.group(1)).lower()
                if m.group(1).endswith(".") or prima in _ABBR:
                    return m.group(0)
                return m.group(1) + m.group(2) + " " + m.group(3).upper()
            r = _RE_FRASE.sub(frase, r)
            if re.match(r"[a-zà-ÿ]", r):
                r = r[0].upper() + r[1:]
            if (re.search(r"[%s]$" % LET, r) and " " in r and not _RE_ELENCO.match(r)):
                r += "."
        righe.append(r)
    while righe and not righe[0]:
        righe.pop(0)
    while righe and not righe[-1]:
        righe.pop()
    out = []
    for r in righe:
        if r or (out and out[-1]):
            out.append(r)
    return "\n".join(out)


def testo_per_servicenow(richiesta, soluzione, note=""):
    """Il testo da incollare in ServiceNow: Problema / Soluzione / Note, gia sistemato."""
    parti = []
    for titolo, t in (("Problema", richiesta), ("Soluzione", soluzione), ("Note", note)):
        s = sistema_testo(t)
        if s:
            parti.append(titolo + (":\n" if "\n" in s else ": ") + s)
    return "\n\n".join(parti)


def _norma(t):
    return " ".join(str(t or "").lower().split())


def unisci_testi(vecchio, nuovo):
    """Aggiunge a un testo gia scritto quello nuovo, senza perdere niente e senza ripetere."""
    v, n = str(vecchio or "").strip(), str(nuovo or "").strip()
    if not n:
        return v
    if not v:
        return n
    if _norma(n) in _norma(v):
        return v
    if _norma(v) in _norma(n):
        return n
    return v + "\n" + n


# ---------------------------------------------------------------------------
# Frasi pronte e link rapidi (si scrivono nell'app; PC e telefono si scambiano l'elenco piu recente)
# ---------------------------------------------------------------------------
MAX_LINK = 8
MAX_FRASI = 20

RICHIESTE_DEFAULT = [
    ("Password", "Password scaduta o account bloccato: l'utente non riesce ad accedere."),
    ("Stampante", "La stampante non stampa."),
    ("Scansione", "Problema con la scansione dei documenti."),
    ("PC lento", "Il PC è molto lento."),
    ("PC non parte", "Il PC non si avvia."),
    ("Posta", "Problema con la posta elettronica (Outlook)."),
    ("Rete / VPN", "Problema di connessione alla rete o alla VPN."),
    ("Telefono / Teams", "Problema con il telefono o con Teams."),
    ("Monitor", "Il monitor non dà immagine."),
    ("Programma", "Richiesta di installazione di un programma."),
]
SOLUZIONI_DEFAULT = [
    ("Riavvio", "Riavviato il PC: il problema è risolto."),
    ("Password", "Reimpostata la password e comunicata all'utente."),
    ("Spooler", "Riavviato il servizio di stampa: la stampa funziona."),
    ("Stampante riavviata", "Riavviata la stampante e rimandata la stampa."),
    ("Cavi", "Controllati i cavi e le connessioni: tutto funziona."),
    ("Outlook", "Riconfigurato il profilo di Outlook."),
    ("Driver", "Aggiornato il driver."),
    ("Da remoto", "Problema risolto da remoto con l'utente al telefono."),
    ("Installato", "Installato il programma richiesto."),
    ("Ticket aperto", "Aperto un ticket su ServiceNow: in attesa di risposta."),
]
LINK_DEFAULT = [("SharePoint PC utenti", ""), ("Portale Konica", "")]


def _una_riga(t, n):
    return " ".join(str(t or "").split())[:n]


def _voci(src, default):
    if not isinstance(src, list):
        src = [{"t": a, "x": b} for a, b in default]
    out = []
    for x in src:
        if not isinstance(x, dict):
            continue
        corpo = _una_riga(x.get("x"), 400)
        if not corpo:
            continue
        titolo = _una_riga(x.get("t"), 28) or corpo[:24].rstrip()
        out.append({"t": titolo, "x": corpo})
        if len(out) >= MAX_FRASI:
            break
    return out


def pulisci_frasi(d):
    """{"richieste": [{"t","x"}], "soluzioni": [...], "modificato": "..."} pulito (se manca, i predefiniti)."""
    d = d if isinstance(d, dict) else {}
    return {"richieste": _voci(d.get("richieste"), RICHIESTE_DEFAULT),
            "soluzioni": _voci(d.get("soluzioni"), SOLUZIONI_DEFAULT),
            "modificato": str(d.get("modificato") or "")}


def pulisci_link(d):
    """{"servicenow": url, "lista": [{"nome","url"}], "modificato": "..."} pulito (se manca, i predefiniti)."""
    d = d if isinstance(d, dict) else {}
    src = d.get("lista")
    if not isinstance(src, list):
        src = [{"nome": a, "url": b} for a, b in LINK_DEFAULT]
    lista = []
    for x in src:
        if not isinstance(x, dict):
            continue
        nome = _una_riga(x.get("nome"), 30)
        if not nome:
            continue
        lista.append({"nome": nome, "url": pulisci_url(x.get("url"))})
        if len(lista) >= MAX_LINK:
            break
    return {"servicenow": pulisci_url(d.get("servicenow")), "lista": lista,
            "modificato": str(d.get("modificato") or "")}


def il_piu_recente(mio, altro):
    """(elenco da tenere, True se e quello arrivato dall'altro dispositivo). Vince l'ultima modifica."""
    if str(altro.get("modificato") or "") > str(mio.get("modificato") or ""):
        return altro, True
    return mio, False
