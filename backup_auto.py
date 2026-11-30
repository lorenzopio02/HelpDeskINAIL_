"""Copia di sicurezza automatica dei dati (database, impostazioni, foto e allegati, modelli dei verbali).
Funzioni senza finestre, così si provano da sole. Il programma ne fa una al giorno nella cartella scelta (di solito dentro
OneDrive di lavoro), tiene le ultime N e butta le più vecchie. Sa anche rimettere a posto i dati da una copia.

Cosa NON entra nella copia: il file della password del programma (sicurezza.json), i file temporanei e i verbali Word/PDF
(stanno già nella loro cartella su OneDrive)."""
import datetime
import json
import os
import re
import shutil
import sqlite3
import tempfile
import zipfile

PREFISSO = "HelpDesk_backup_"
NOME_CARTELLA = "Backup Help Desk INAIL"
TIENI_MIN, TIENI_MAX, TIENI_PREDEFINITO = 3, 60, 10
NOME_DB = "interventi.db"
NOME_IMPOSTAZIONI = "impostazioni.json"
CARTELLE = ("allegati", "Modelli verbali")      # cartelle dentro la cartella dei dati che entrano nella copia
INFO = "copia_info.json"
SCARTA = {"_temp", "_prima_del_ripristino"}
MODELLO_NOME = re.compile(r"^" + re.escape(PREFISSO) + r"(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})\.zip$")


def cartella_predefinita(onedrive):
    """Dove proporre la copia: dentro la OneDrive di LAVORO (quella che si chiama «OneDrive - …»). Se c'è solo quella
    personale non ne propone nessuna: la copia contiene i dati delle persone e non va su un OneDrive privato."""
    for p in onedrive or []:
        ultimo = re.split(r"[\\/]", str(p).rstrip("\\/"))[-1]
        if ultimo.lower().startswith("onedrive - "):
            return os.path.join(p, NOME_CARTELLA)
    return ""


def nome_file(adesso):
    return "%s%04d-%02d-%02d_%02d%02d.zip" % (PREFISSO, adesso.year, adesso.month, adesso.day, adesso.hour, adesso.minute)


def tieni(settings):
    try:
        n = int(str((settings or {}).get("backup_tieni", "")).strip())
    except ValueError:
        n = TIENI_PREDEFINITO
    return max(TIENI_MIN, min(TIENI_MAX, n))


def da_fare(settings, oggi):
    """True se la copia automatica è accesa, c'è una cartella e oggi non è ancora stata fatta."""
    s = settings or {}
    if str(s.get("backup_attivo", "")).strip() != "1":
        return False
    if not str(s.get("backup_cartella", "")).strip():
        return False
    return str(s.get("backup_ultimo", "")).strip() != oggi


def file_da_includere(dati):
    """[(percorso su disco, nome dentro lo zip)] di tutto quello che entra nella copia, tranne il database (che si copia a parte)."""
    out = []
    imp = os.path.join(dati, NOME_IMPOSTAZIONI)
    if os.path.isfile(imp):
        out.append((imp, NOME_IMPOSTAZIONI))
    for nome in CARTELLE:
        radice = os.path.join(dati, nome)
        if not os.path.isdir(radice):
            continue
        for cartella, sottocartelle, files in os.walk(radice):
            sottocartelle[:] = sorted(d for d in sottocartelle if d not in SCARTA)
            for f in sorted(files):
                if f.startswith("~$") or f.endswith(".tmp"):
                    continue
                pieno = os.path.join(cartella, f)
                out.append((pieno, nome + "/" + os.path.relpath(pieno, radice).replace(os.sep, "/")))
    return out


def controlla_db(percorso):
    """(ok, messaggio): il file è un database sano e ha le tabelle del programma."""
    if not os.path.isfile(percorso):
        return False, "il file non c'è"
    try:
        con = sqlite3.connect(percorso)
        con.execute("PRAGMA query_only = 1")
    except sqlite3.Error as e:
        return False, "non riesco ad aprirlo (%s)" % e
    try:
        r = con.execute("PRAGMA integrity_check").fetchone()
        if not r or r[0] != "ok":
            return False, "il database è danneggiato"
        nomi = {x[0] for x in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        mancano = [t for t in ("interventi", "utenti") if t not in nomi]
        if mancano:
            return False, "non sembra un database di questo programma (mancano: %s)" % ", ".join(mancano)
        return True, "ok"
    except sqlite3.Error as e:
        return False, "database illeggibile (%s)" % e
    finally:
        con.close()


def prepara_db(copia_db, dati):
    """Fa la copia coerente del database (con la funzione del programma) in un file temporaneo e la controlla.
    copia_db(percorso) = per esempio Database.backup_to. -> percorso del file temporaneo"""
    os.makedirs(dati, exist_ok=True)
    tmp = os.path.join(dati, "_backup_tmp.db")
    if os.path.exists(tmp):
        os.remove(tmp)
    copia_db(tmp)
    ok, msg = controlla_db(tmp)
    if not ok:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise RuntimeError("la copia del database non è valida: %s" % msg)
    return tmp


def prepara_cartella(cartella):
    """Crea la cartella di destinazione solo se esiste quella sopra (così non si inventa un percorso sbagliato)."""
    if os.path.isdir(cartella):
        return
    padre = os.path.dirname(os.path.normpath(cartella))
    if padre and os.path.isdir(padre):
        os.mkdir(cartella)
        return
    raise RuntimeError("la cartella non c'è e nemmeno quella sopra: %s" % cartella)


def scrivi_zip(tmp_db, dati, cartella, adesso, quante=TIENI_PREDEFINITO):
    """Scrive lo zip nella cartella (prima con un nome provvisorio, poi lo rinomina) e butta le copie più vecchie.
    Non tocca il database aperto: usa la copia temporanea, che toglie alla fine. -> {percorso, byte, file, tolti}"""
    finale = os.path.join(cartella, nome_file(adesso))
    provv = finale + ".parziale"
    fl = file_da_includere(dati)
    try:
        prepara_cartella(cartella)
        for avanzo in os.listdir(cartella):                 # resti di una copia interrotta (programma chiuso a metà)
            if avanzo.startswith(PREFISSO) and avanzo.endswith(".zip.parziale"):
                try:
                    os.remove(os.path.join(cartella, avanzo))
                except OSError:
                    pass
        with zipfile.ZipFile(provv, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(tmp_db, NOME_DB)
            for pieno, nome in fl:
                try:
                    z.write(pieno, nome)
                except OSError:                 # un file sparito o bloccato mentre copio non deve fermare tutto
                    continue
            z.writestr(INFO, json.dumps({"programma": "Help Desk INAIL", "quando": adesso.isoformat(timespec="seconds"),
                                         "file": len(fl) + 1, "formato": 1}, ensure_ascii=False))
        with zipfile.ZipFile(provv) as z:
            if z.testzip() is not None:
                raise RuntimeError("lo zip scritto è danneggiato")
        os.replace(provv, finale)
    except Exception:
        try:
            os.remove(provv)
        except OSError:
            pass
        raise
    finally:
        try:
            os.remove(tmp_db)
        except OSError:
            pass
    tolti = ruota(cartella, quante)
    return {"percorso": finale, "byte": os.path.getsize(finale), "file": len(fl) + 1, "tolti": tolti}


def crea_backup(copia_db, dati, cartella, adesso=None, quante=TIENI_PREDEFINITO):
    adesso = adesso or datetime.datetime.now()
    return scrivi_zip(prepara_db(copia_db, dati), dati, cartella, adesso, quante)


def elenco_copie(cartella):
    """Le copie che il programma ha fatto in quella cartella, dalla più recente. Altri file non si toccano né si elencano."""
    out = []
    try:
        nomi = os.listdir(cartella)
    except OSError:
        return out
    for n in nomi:
        m = MODELLO_NOME.match(n)
        if not m:
            continue
        p = os.path.join(cartella, n)
        try:
            quando = datetime.datetime(*(int(x) for x in m.groups()))
            out.append({"percorso": p, "nome": n, "quando": quando, "byte": os.path.getsize(p)})
        except (ValueError, OSError):
            continue
    return sorted(out, key=lambda x: x["quando"], reverse=True)


def ruota(cartella, quante):
    """Tiene le ultime `quante` copie e toglie le altre (solo file col nome delle nostre copie). -> nomi tolti"""
    quante = max(TIENI_MIN, int(quante))
    tolti = []
    for c in elenco_copie(cartella)[quante:]:
        try:
            os.remove(c["percorso"])
            tolti.append(c["nome"])
        except OSError:
            continue
    return tolti


def _nome_sicuro(nome):
    n = nome.replace("\\", "/")
    return bool(n) and not n.startswith("/") and ".." not in n.split("/") and ":" not in n.split("/")[0]


def verifica_zip(percorso):
    """(ok, messaggio, info): è una copia fatta da questo programma e il database dentro è sano? info = {quando, file, byte_db}"""
    try:
        z = zipfile.ZipFile(percorso)
    except (zipfile.BadZipFile, OSError) as e:
        return False, "non è uno zip leggibile (%s)" % e, {}
    with z:
        nomi = z.namelist()
        if NOME_DB not in nomi:
            return False, "dentro non c'è il database (%s): non è una copia di questo programma" % NOME_DB, {}
        if any(not _nome_sicuro(n) for n in nomi):
            return False, "lo zip contiene percorsi non sicuri", {}
        bad = z.testzip()
        if bad:
            return False, "lo zip è danneggiato (file: %s)" % bad, {}
        info = {"file": len(nomi), "byte_db": z.getinfo(NOME_DB).file_size, "quando": ""}
        if INFO in nomi:
            try:
                info["quando"] = json.loads(z.read(INFO).decode("utf-8")).get("quando", "")
            except (ValueError, UnicodeDecodeError):
                pass
        tmp = tempfile.mkdtemp(prefix="hdverifica_")
        try:
            z.extract(NOME_DB, tmp)
            ok, msg = controlla_db(os.path.join(tmp, NOME_DB))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        if not ok:
            return False, msg, info
    return True, "ok", info


def ripristina(percorso, dati, adesso=None):
    """Rimette a posto i dati da una copia. Da chiamare con il database CHIUSO. Prima salva quello che c'è adesso
    (database e impostazioni in uno zip; allegati e modelli restano in cartelle «…_prima_del_ripristino»).
    -> {salvato, spostate: [cartelle], file}"""
    adesso = adesso or datetime.datetime.now()
    ok, msg, _info = verifica_zip(percorso)
    if not ok:
        raise RuntimeError(msg)
    marca = "%04d%02d%02d_%02d%02d%02d" % (adesso.year, adesso.month, adesso.day, adesso.hour, adesso.minute, adesso.second)
    os.makedirs(dati, exist_ok=True)
    sicurezza = os.path.join(dati, "_prima_del_ripristino")
    os.makedirs(sicurezza, exist_ok=True)
    salvato = os.path.join(sicurezza, "prima_%s.zip" % marca)
    with zipfile.ZipFile(salvato, "w", zipfile.ZIP_DEFLATED) as z:
        for nome in (NOME_DB, NOME_IMPOSTAZIONI):
            p = os.path.join(dati, nome)
            if os.path.isfile(p):
                z.write(p, nome)
    stage = tempfile.mkdtemp(prefix="_ripristino_", dir=dati)
    spostate = []
    try:
        with zipfile.ZipFile(percorso) as z:
            membri = [n for n in z.namelist() if not n.endswith("/") and n != INFO]
            z.extractall(stage, members=membri)
        for nome in (NOME_DB, NOME_IMPOSTAZIONI):
            nuovo = os.path.join(stage, nome)
            if os.path.isfile(nuovo):
                for coda in ("", "-wal", "-shm"):
                    vecchio = os.path.join(dati, nome + coda)
                    if coda and os.path.exists(vecchio):
                        os.remove(vecchio)
                os.replace(nuovo, os.path.join(dati, nome))
        for cart in CARTELLE:
            nuova = os.path.join(stage, cart)
            if not os.path.isdir(nuova):
                continue
            attuale = os.path.join(dati, cart)
            if os.path.isdir(attuale):
                dest = os.path.join(dati, "%s_prima_del_ripristino_%s" % (cart, marca))
                os.replace(attuale, dest)
                spostate.append(dest)
            os.replace(nuova, attuale)
    finally:
        shutil.rmtree(stage, ignore_errors=True)
    return {"salvato": salvato, "spostate": spostate, "file": len(membri)}


def descrivi_byte(n):
    if n < 1024:
        return "%d byte" % n
    for unita, d in (("KB", 1024), ("MB", 1024 ** 2), ("GB", 1024 ** 3)):
        if n < d * 1024 or unita == "GB":
            return ("%.1f %s" % (n / d, unita)).replace(".", ",")
    return "%d byte" % n
