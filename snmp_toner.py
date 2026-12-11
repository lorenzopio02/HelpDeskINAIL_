"""Livello dei toner letto DIRETTAMENTE dalla stampante, con SNMP (il protocollo che le stampanti di rete usano per dire
come stanno). Il programma chiede alla stampante, all'indirizzo IP scritto nella sua scheda, la tabella standard dei
materiali di consumo (prtMarkerSuppliesTable, RFC 3805): per ogni toner c'è la descrizione, la capacità e il livello.

Cosa serve perché funzioni (e cosa NO):
 - la stampante deve avere un indirizzo IP scritto nella sua scheda e deve avere SNMP acceso (di solito lo è, con la
   «community» di lettura «public»: se la vostra è diversa si cambia in «Livelli toner dalle stampanti»);
 - il PC deve poter parlare con la stampante sulla porta UDP 161: se la rete dell'ufficio la blocca, il programma lo dice
   («non risponde») e continua a usare la stima di sempre;
 - questa lettura NON scrive niente sulla stampante (usa solo richieste di lettura) e non memorizza nessuna password.
Non è stata provata su una stampante vera: i test usano una stampante finta che risponde come dice il protocollo.

Il file non usa programmi esterni: il pezzetto di SNMP che serve (richiesta «GetNext» e risposta) è scritto qui."""
import random
import re
import socket
import time

TABELLA = (1, 3, 6, 1, 2, 1, 43, 11, 1, 1)           # prtMarkerSuppliesEntry
COL_CLASSE, COL_TIPO, COL_DESCR, COL_MAX, COL_LIVELLO = 4, 5, 6, 8, 9
PORTA = 161
MAX_RIGHE = 40                                          # una stampante non ha più di qualche decina di materiali di consumo
COMMUNITY = "public"

# tipi di materiale (prtMarkerSuppliesType) che interessano
TIPI_TONER = (3, 5, 6, 21)                              # toner, inchiostro, cartucce
TIPI_SCARTO = (4, 8, 14)                                # toner/inchiostro/cera di scarto (la «vaschetta»)
PAROLE_ESCLUSE = ("drum", "imaging", "fuser", "developer", "transfer", "belt", "tamburo", "fusore", "maintenance", "manutenzione",
                  "kit", "cleaner", "cleaning", "roller", "rullo")
COLORI = (("Nero", ("black", "nero", "noir", "schwarz", "negro")), ("Azzurro", ("cyan", "ciano", "azzurro", "cian")),
          ("Magenta", ("magenta",)), ("Giallo", ("yellow", "giallo", "jaune", "gelb", "amarillo")))
PAROLE_SCARTO = ("waste", "scarto", "recupero", "residu", "raccolta", "collection", "recovery")


# ------------------------------------------------------------------ BER (la «scrittura» di SNMP)
def _lung(n):
    if n < 128:
        return bytes([n])
    b = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(b)]) + b


def _tlv(tag, contenuto):
    return bytes([tag]) + _lung(len(contenuto)) + contenuto


def _intero(n):
    lung = 1
    while not -(1 << (8 * lung - 1)) <= n < (1 << (8 * lung - 1)):
        lung += 1
    return _tlv(0x02, n.to_bytes(lung, "big", signed=True))


def _oid(parti):
    parti = list(parti)
    if len(parti) < 2:
        raise ValueError("OID troppo corto")
    out = bytearray([40 * parti[0] + parti[1]])
    for p in parti[2:]:
        if p < 128:
            out.append(p)
            continue
        pezzi = []
        while p:
            pezzi.append(p & 0x7F)
            p >>= 7
        for n, v in enumerate(reversed(pezzi)):
            out.append(v | (0x80 if n < len(pezzi) - 1 else 0))
    return _tlv(0x06, bytes(out))


def richiesta_getnext(oid, community=COMMUNITY, versione=1, id_richiesta=1):
    """Il pacchetto «dammi il valore che viene dopo questo OID». versione: 0 = SNMPv1, 1 = SNMPv2c."""
    varbind = _tlv(0x30, _oid(oid) + _tlv(0x05, b""))
    pdu = _tlv(0xA1, _intero(id_richiesta) + _intero(0) + _intero(0) + _tlv(0x30, varbind))
    return _tlv(0x30, _intero(versione) + _tlv(0x04, community.encode("latin-1", "replace")) + pdu)


def _leggi_tlv(dati, pos):
    """-> (tag, contenuto, posizione dopo). Solleva ValueError se il pacchetto è tagliato o storto."""
    if pos + 2 > len(dati):
        raise ValueError("pacchetto troppo corto")
    tag, n = dati[pos], dati[pos + 1]
    pos += 2
    if n & 0x80:
        k = n & 0x7F
        if k == 0 or k > 4 or pos + k > len(dati):
            raise ValueError("lunghezza non valida")
        n = int.from_bytes(dati[pos:pos + k], "big")
        pos += k
    if pos + n > len(dati):
        raise ValueError("pacchetto tagliato")
    return tag, dati[pos:pos + n], pos + n


def _figli(contenuto):
    out, pos = [], 0
    while pos < len(contenuto):
        tag, c, pos = _leggi_tlv(contenuto, pos)
        out.append((tag, c))
    return out


def _valore_intero(c, con_segno=True):
    return int.from_bytes(c, "big", signed=con_segno) if c else 0


def _valore_oid(c):
    if not c:
        return ()
    parti = [c[0] // 40, c[0] % 40]
    n = 0
    for b in c[1:]:
        n = (n << 7) | (b & 0x7F)
        if not b & 0x80:
            parti.append(n)
            n = 0
    return tuple(parti)


def _valore(tag, c):
    if tag == 0x02:
        return _valore_intero(c)
    if tag in (0x41, 0x42, 0x43, 0x46):                 # Counter32, Gauge32, TimeTicks, Counter64: senza segno
        return _valore_intero(c, False)
    if tag == 0x04:
        return c.decode("utf-8", "replace") if _e_testo(c) else c.decode("latin-1", "replace")
    if tag == 0x06:
        return _valore_oid(c)
    return None                                          # NULL, noSuchObject, endOfMibView…


def _e_testo(c):
    try:
        c.decode("utf-8")
        return True
    except UnicodeDecodeError:
        return False


def leggi_risposta(dati):
    """Pacchetto di risposta -> {"id", "errore" (0 = nessuno), "oid", "valore", "fine"}; ValueError se non è una risposta SNMP."""
    tag, msg, _ = _leggi_tlv(dati, 0)
    if tag != 0x30:
        raise ValueError("non è un messaggio SNMP")
    f = _figli(msg)
    if len(f) < 3 or f[0][0] != 0x02 or f[1][0] != 0x04 or f[2][0] != 0xA2:
        raise ValueError("non è una risposta SNMP")
    pdu = _figli(f[2][1])
    if len(pdu) < 4 or pdu[0][0] != 0x02 or pdu[1][0] != 0x02 or pdu[3][0] != 0x30:
        raise ValueError("risposta SNMP incompleta")
    out = {"id": _valore_intero(pdu[0][1]), "errore": _valore_intero(pdu[1][1]), "oid": (), "valore": None, "fine": False}
    vbs = _figli(pdu[3][1])
    if vbs:
        if vbs[0][0] != 0x30:
            raise ValueError("risposta SNMP storta")
        v = _figli(vbs[0][1])
        if len(v) >= 2 and v[0][0] == 0x06:
            out["oid"] = _valore_oid(v[0][1])
            out["valore"] = _valore(v[1][0], v[1][1])
            out["fine"] = v[1][0] in (0x80, 0x81, 0x82)        # noSuchObject, noSuchInstance, endOfMibView
    return out


# ------------------------------------------------------------------ la conversazione con la stampante
class Silenzio(Exception):
    """La stampante non ha risposto in tempo."""


def _chiedi(sock, indirizzo, oid, community, versione, timeout):
    rid = random.randint(1, 0x7FFFFFF)
    sock.sendto(richiesta_getnext(oid, community, versione, rid), indirizzo)
    fine = time.monotonic() + timeout
    while True:
        resto = fine - time.monotonic()
        if resto <= 0:
            raise Silenzio()
        sock.settimeout(resto)
        try:
            dati, mittente = sock.recvfrom(65535)
        except socket.timeout:
            raise Silenzio()
        if mittente[0] != indirizzo[0]:
            continue
        try:
            r = leggi_risposta(dati)
        except ValueError:
            continue
        if r["id"] == rid:
            return r


def cammina(sock, indirizzo, base, community, versione, timeout):
    """Legge tutti i valori sotto «base» (un solo ramo della tabella): {indice: valore}."""
    out, oid = {}, tuple(base)
    for _ in range(MAX_RIGHE):
        r = _chiedi(sock, indirizzo, oid, community, versione, timeout)
        if r["errore"] != 0 or r["fine"] or not r["oid"]:
            break
        if r["oid"][:len(base)] != tuple(base) or r["oid"] <= oid:
            break
        out[r["oid"][len(base):]] = r["valore"]
        oid = r["oid"]
    return out


def colore_da_descrizione(descr, tipo=None):
    """«Black Toner Cartridge» -> «Nero»; «Waste Toner Box» -> «Vaschetta»; un tamburo, il fusore ecc. -> None."""
    t = " " + re.sub(r"[^a-z0-9àèéìòù]+", " ", str(descr or "").lower()) + " "
    parole = t.split()
    if tipo in TIPI_SCARTO:
        return "Vaschetta"
    if tipo is not None and tipo not in TIPI_TONER and tipo not in (1, 2):         # 1 = altro, 2 = non so: si guarda la descrizione
        return None
    if any(p in parole for p in PAROLE_ESCLUSE) and "toner" not in parole:
        return None
    if any(p in t for p in PAROLE_SCARTO):
        return "Vaschetta"
    for nome, chiavi in COLORI:
        if any(c in t for c in chiavi):
            return nome
    if "toner" in parole or "cartridge" in parole or "cartuccia" in parole:
        for nome, lettere in (("Nero", ("k", "bk")), ("Azzurro", ("c",)), ("Magenta", ("m",)), ("Giallo", ("y",))):
            if any(x in parole for x in lettere):
                return nome
    return None


def percentuale(livello, massimo, classe):
    """Quanto resta, in %: classe 3 = materiale che si consuma, 4 = contenitore che si riempie (la vaschetta).
    None se la stampante non lo dice (-1 altro, -2 sconosciuto, -3 «c'è ancora ma non so quanto»)."""
    if not isinstance(livello, int) or not isinstance(massimo, int) or livello < 0 or massimo <= 0:
        return None
    livello = min(livello, massimo)
    resta = massimo - livello if classe == 4 else livello
    return int(resta * 100 / massimo + 0.5)


def livelli_da_tabella(righe):
    """righe = {indice: {"descr", "classe", "tipo", "max", "livello"}} -> [{"colore", "pct", "descrizione"}] (uno per colore)."""
    out, visti = [], set()
    for idx in sorted(righe):
        r = righe[idx]
        colore = colore_da_descrizione(r.get("descr"), r.get("tipo"))
        if colore is None or colore in visti:
            continue
        classe = r.get("classe")
        if colore == "Vaschetta":
            classe = 4 if classe is None else classe
        pct = percentuale(r.get("livello"), r.get("max"), classe)
        visti.add(colore)
        out.append({"colore": colore, "pct": pct, "descrizione": str(r.get("descr") or "").strip()[:60]})
    ordine = {"Nero": 0, "Azzurro": 1, "Magenta": 2, "Giallo": 3, "Vaschetta": 4}
    return sorted(out, key=lambda x: ordine.get(x["colore"], 9))


def _indirizzo_valido(ip):
    ip = (ip or "").strip()
    if not ip or " " in ip or len(ip) > 253:
        return None
    return ip.split(":")[0] if re.match(r"^\d{1,3}(\.\d{1,3}){3}(:\d+)?$", ip) else ip


def leggi(ip, community=COMMUNITY, timeout=2.0, porta=PORTA):
    """Chiede alla stampante i livelli dei toner. -> {"ok": bool, "errore": str, "livelli": [{colore, pct, descrizione}]}.
    Non solleva mai errori: se qualcosa non va, «errore» dice che cosa."""
    host = _indirizzo_valido(ip)
    if not host:
        return {"ok": False, "errore": "nella scheda della stampante manca l'indirizzo IP", "livelli": []}
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    except OSError as e:
        return {"ok": False, "errore": "non riesco ad aprire la rete: %s" % e, "livelli": []}
    try:
        try:
            indirizzo = (socket.gethostbyname(host), int(porta))
        except (OSError, UnicodeError):
            return {"ok": False, "errore": "indirizzo «%s» non valido o non trovato" % host, "livelli": []}
        for versione in (1, 0):                                # prima SNMPv2c, poi SNMPv1 (alcune stampanti rispondono a una sola)
            try:
                colonne = {}
                for nome, col in (("descr", COL_DESCR), ("max", COL_MAX), ("livello", COL_LIVELLO), ("classe", COL_CLASSE), ("tipo", COL_TIPO)):
                    colonne[nome] = cammina(sock, indirizzo, TABELLA + (col,), community, versione, timeout)
                    if nome == "descr" and not colonne[nome]:
                        break
                break
            except Silenzio:
                colonne = None
            except OSError as e:
                return {"ok": False, "errore": "errore di rete: %s" % e, "livelli": []}
        if colonne is None:
            return {"ok": False, "errore": "la stampante non risponde (IP giusto? SNMP acceso? rete che lascia passare la porta 161?)", "livelli": []}
        if not colonne.get("descr"):
            return {"ok": False, "errore": "la stampante risponde ma non elenca i toner (SNMP acceso con un'altra «community»?)", "livelli": []}
        righe = {}
        for idx, d in colonne["descr"].items():
            righe[idx] = {"descr": d, "max": colonne.get("max", {}).get(idx), "livello": colonne.get("livello", {}).get(idx),
                          "classe": colonne.get("classe", {}).get(idx), "tipo": colonne.get("tipo", {}).get(idx)}
        livelli = livelli_da_tabella(righe)
        if not livelli:
            return {"ok": False, "errore": "la stampante non dice il livello dei toner", "livelli": []}
        return {"ok": True, "errore": "", "livelli": livelli}
    finally:
        try:
            sock.close()
        except OSError:
            pass


def leggi_tutte(stampanti, community=COMMUNITY, timeout=2.0, lettore=None, parallele=8, progresso=None):
    """stampanti = [{"id", "ip"}] -> {id: risultato di leggi()}. Le stampanti si interrogano in parallelo (poche alla volta).
    lettore = funzione al posto di leggi (serve ai test); progresso(id, risultato) viene chiamata a ogni stampante finita."""
    from concurrent.futures import ThreadPoolExecutor
    lettore = lettore or leggi
    out = {}

    def una(s):
        try:
            r = lettore(s.get("ip", ""), community, timeout)
        except Exception as e:                        # una stampante che dà problemi non ferma le altre
            r = {"ok": False, "errore": "errore inatteso: %s" % e, "livelli": []}
        return s.get("id"), r

    lavori = [s for s in stampanti if isinstance(s, dict)]
    if not lavori:
        return out
    with ThreadPoolExecutor(max_workers=max(1, min(parallele, len(lavori)))) as ex:
        for sid, r in ex.map(una, lavori):
            out[sid] = r
            if progresso:
                try:
                    progresso(sid, r)
                except Exception:
                    pass
    return out
