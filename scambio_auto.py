"""Cartella di scambio tra PC e telefono (dentro la OneDrive di lavoro): le regole, senza finestre, così si provano da sole.

Come funziona:
  - il PC scrive da solo, sempre con lo stesso nome (helpdesk-per-telefono.json), il file per il telefono: dalle 8 alle 18,
    ogni 15, 30 o 60 minuti, e solo se è cambiato qualcosa;
  - il telefono ci mette i suoi file (dati_telefono_AAAAMMGGHHMM.json) con «Salva su File»: il PC li legge da solo e li sposta
    nella sottocartella «Importati».
Il contenuto dei file è lo stesso di File › Esporta / Importa dati per il telefono: cambia solo il modo di farli arrivare."""
import datetime
import hashlib
import json
import os
import re
import shutil
import time

NOME_CARTELLA = "Scambio Help Desk"
FILE_PER_TELEFONO = "helpdesk-per-telefono.json"
PREFISSO_TELEFONO = "dati_telefono_"
CARTELLA_FATTI = "Importati"
ORA_INIZIO, ORA_FINE = 8, 18                    # dalle 8:00 alle 17:59
INTERVALLI = (15, 30, 60)
INTERVALLO_PREDEFINITO = 60
ATTESA_FILE = 20                                # secondi: un file toccato da meno tempo può essere ancora in arrivo da OneDrive
RECENTE = 120                                   # secondi: un file illeggibile così nuovo non è un errore, è ancora in arrivo
RIAVVISA = 15                                   # minuti: se non l'hai ancora importato, l'avviso ricompare dopo tanto
SECONDI_AVVISO = 25                             # per quanto tempo resta la finestrella in basso a destra
FORMATO_DATA = "%Y-%m-%d %H:%M"
DIMENTICA = ("creato", "scorta_aggiornata")     # cambiano a ogni esportazione anche se i dati sono uguali
MODELLO_TELEFONO = re.compile(r"^" + re.escape(PREFISSO_TELEFONO) + r".*\.json$", re.IGNORECASE)


def cartella_predefinita(onedrive):
    """Dove proporre la cartella: dentro la OneDrive di LAVORO («OneDrive - …»). Se c'è solo quella personale non ne
    propone nessuna: i file contengono i dati delle persone e non vanno su un OneDrive privato."""
    for p in onedrive or []:
        ultimo = re.split(r"[\\/]", str(p).rstrip("\\/"))[-1]
        if ultimo.lower().startswith("onedrive - "):
            return os.path.join(p, NOME_CARTELLA)
    return ""


def flag(settings, chiave, predefinito=True):
    """Le caselle da spuntare: vuoto = quello che si propone di solito; «0» = spenta; altro = accesa."""
    v = str((settings or {}).get(chiave, "")).strip()
    if v == "":
        return predefinito
    return v != "0"


def avviso_acceso(settings):
    """La finestrella «è arrivato qualcosa dal telefono»: di solito sì."""
    return flag(settings, "scambio_avviso", True)


def chiedi_prima(settings):
    """True = non importo da solo: avviso che c'è qualcosa e importo quando premi «Importa ora». Di solito no (importa da solo)."""
    return flag(settings, "scambio_chiedi", False)


def cartella(settings):
    return str((settings or {}).get("scambio_cartella", "")).strip()


def attivo(settings):
    """True se lo scambio è acceso e c'è una cartella."""
    s = settings or {}
    return str(s.get("scambio_attivo", "")).strip() == "1" and bool(cartella(s))


def intervallo(settings):
    try:
        n = int(str((settings or {}).get("scambio_intervallo", "")).strip())
    except ValueError:
        return INTERVALLO_PREDEFINITO
    return n if n in INTERVALLI else INTERVALLO_PREDEFINITO


def in_orario(adesso):
    return ORA_INIZIO <= adesso.hour < ORA_FINE


def passato_abbastanza(ultimo, adesso, minuti):
    """True se dall'ultima volta (testo AAAA-MM-GG HH:MM) sono passati almeno `minuti`. Data assente, rovinata o nel futuro: sì."""
    try:
        prima = datetime.datetime.strptime(str(ultimo or "").strip(), FORMATO_DATA)
    except ValueError:
        return True
    if prima > adesso:
        return True
    return adesso - prima >= datetime.timedelta(minutes=minuti)


def da_riavvisare(ultimo, adesso, minuti=RIAVVISA):
    """Per i file che aspettano di essere importati: True se non ho mai avvisato (ultimo = None) o se l'ultimo avviso è
    di almeno `minuti` minuti fa (ultimo e adesso sono secondi, come time.time())."""
    if ultimo is None:
        return True
    return adesso - ultimo >= minuti * 60 or adesso < ultimo


def impronta(data):
    """Impronta del contenuto, senza le date di creazione: due esportazioni uguali danno la stessa impronta."""
    pulito = {k: v for k, v in (data or {}).items() if k not in DIMENTICA}
    testo = json.dumps(pulito, ensure_ascii=False, sort_keys=True, default=str)
    return hashlib.sha256(testo.encode("utf-8")).hexdigest()


def percorso_per_telefono(cart):
    return os.path.join(cart, FILE_PER_TELEFONO)


def scrivi_per_telefono(cart, testo):
    """Scrive il file per il telefono tutto in una volta (prima con un nome provvisorio, poi lo rinomina): chi lo legge nel
    frattempo non trova mai un file a metà. -> (percorso, byte)"""
    os.makedirs(cart, exist_ok=True)
    dest = percorso_per_telefono(cart)
    tmp = dest + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(testo)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, dest)
    except OSError:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise
    return dest, os.path.getsize(dest)


def file_dal_telefono(cart, adesso=None, attesa=ATTESA_FILE):
    """I file arrivati dal telefono e non ancora importati, dal più vecchio al più nuovo. Salta quelli toccati da meno di
    `attesa` secondi (OneDrive potrebbe non aver finito) e quelli vuoti."""
    adesso = time.time() if adesso is None else adesso
    out = []
    try:
        nomi = os.listdir(cart)
    except OSError:
        return out
    for n in nomi:
        if not MODELLO_TELEFONO.match(n):
            continue
        p = os.path.join(cart, n)
        try:
            if not os.path.isfile(p):
                continue
            st = os.stat(p)
        except OSError:
            continue
        if st.st_size == 0 or adesso - st.st_mtime < attesa:
            continue
        out.append((st.st_mtime, n, p))
    return [p for _, _, p in sorted(out)]


def firma_file(p):
    st = os.stat(p)
    return "%s|%d|%d" % (os.path.basename(p), st.st_size, st.st_mtime_ns)


def sposta_importato(p):
    """Mette il file importato nella sottocartella «Importati» (se c'è già uno con lo stesso nome ne cambia il nome)."""
    dest_dir = os.path.join(os.path.dirname(p), CARTELLA_FATTI)
    os.makedirs(dest_dir, exist_ok=True)
    base, ext = os.path.splitext(os.path.basename(p))
    dest = os.path.join(dest_dir, base + ext)
    k = 2
    while os.path.exists(dest):
        dest = os.path.join(dest_dir, "%s (%d)%s" % (base, k, ext))
        k += 1
    shutil.move(p, dest)
    return dest


def descrivi_byte(n):
    if n < 1024:
        return "%d byte" % n
    for unita, d in (("KB", 1024), ("MB", 1024 ** 2), ("GB", 1024 ** 3)):
        if n < d * 1024 or unita == "GB":
            return ("%.1f %s" % (n / d, unita)).replace(".", ",")
    return "%d byte" % n


def quando_txt(testo):
    """«2026-12-01 09:30» -> «01/12/2026 alle 09:30» (testo vuoto se non si legge)."""
    try:
        d = datetime.datetime.strptime(str(testo or "").strip(), FORMATO_DATA)
    except ValueError:
        return ""
    return "%02d/%02d/%04d alle %02d:%02d" % (d.day, d.month, d.year, d.hour, d.minute)


NIENTE_DI_NUOVO = "niente di nuovo (era già tutto sul PC)"


def _n(n, uno, molti):
    return "%d %s" % (n, uno if n == 1 else molti)


def riga_riepilogo(res):
    """Una riga che dice cosa è arrivato dal telefono (dal risultato di import_phone_data)."""
    g = lambda k: int((res or {}).get(k, 0) or 0)
    pezzi = []
    if g("interventi_nuovi"):
        pezzi.append(_n(g("interventi_nuovi"), "intervento nuovo", "interventi nuovi"))
    if g("interventi_aggiornati"):
        pezzi.append(_n(g("interventi_aggiornati"), "intervento aggiornato", "interventi aggiornati"))
    if g("foto"):
        pezzi.append(_n(g("foto"), "foto", "foto"))
    if g("utenti_nuovi"):
        pezzi.append(_n(g("utenti_nuovi"), "persona nuova", "persone nuove"))
    if g("toner_nuovi"):
        pezzi.append(_n(g("toner_nuovi"), "cambio toner", "cambi toner"))
    if g("stampanti_tel_aggiornate"):
        pezzi.append(_n(g("stampanti_tel_aggiornate"), "stampante cambiata", "stampanti cambiate"))
    if g("manut_nuove"):
        pezzi.append(_n(g("manut_nuove"), "intervento del tecnico", "interventi del tecnico"))
    if g("verbali_nuovi"):
        pezzi.append(_n(g("verbali_nuovi"), "verbale nuovo", "verbali nuovi"))
    if g("stanze_nuove"):
        pezzi.append(_n(g("stanze_nuove"), "stanza nuova", "stanze nuove"))
    return ", ".join(pezzi) if pezzi else NIENTE_DI_NUOVO


# ------------------------------------------------------------------ le parole degli avvisi
def avviso_importato(riepiloghi):
    """(titolo, testo) dell'avviso dopo che il programma ha importato da solo uno o più file del telefono.
    `riepiloghi` = una riga per file, come la fa riga_riepilogo()."""
    righe = [str(r) for r in (riepiloghi or []) if str(r).strip()]
    n = len(righe)
    titolo = "Dal telefono è arrivato qualcosa" if n <= 1 else "Dal telefono sono arrivati %d file" % n
    if n == 0:
        return titolo, ""
    testo = "\n".join(righe[:3])
    if n > 3:
        testo += "\n… e altri %d file" % (n - 3)
    return titolo, testo + "\n\nGià importato nel programma."


def avviso_da_importare(nomi):
    """(titolo, testo) dell'avviso quando c'è qualcosa da importare e il programma aspetta il tuo «Importa ora»."""
    nomi = [str(n) for n in (nomi or [])]
    n = len(nomi)
    titolo = "C'è qualcosa da importare dal telefono"
    if n == 0:
        return titolo, ""
    testo = "Nella cartella di scambio %s." % ("c'è 1 file nuovo" if n == 1 else "ci sono %d file nuovi" % n)
    testo += "\n" + "\n".join(nomi[:3])
    if n > 3:
        testo += "\n… e altri %d" % (n - 3)
    return titolo, testo


def avviso_prova():
    return ("Prova dell'avviso", "Se vedi questa finestrella in basso a destra, gli avvisi funzionano.\n"
            "Quando dal telefono arriva un file nuovo, qui compare cosa è arrivato.")
