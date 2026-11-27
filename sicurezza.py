"""Sicurezza dell'app Help Desk: password per aprire il programma, codice di recupero e file di
scambio col telefono protetti.

Cosa fa (e cosa NO):
 - La password impedisce di APRIRE il programma. Non cifra il database sul disco: chi apre
   direttamente la cartella dei dati di Windows può leggerli (per quello serve BitLocker).
 - Sul disco non si salva mai la password: si salva solo una "impronta" (PBKDF2-SHA256 con sale).
 - I file di scambio col telefono si possono proteggere: AES-256-GCM, chiave ricavata dalla
   password con PBKDF2-SHA256. Per questo serve la libreria «cryptography».
 - Il codice di recupero (20 caratteri) serve solo a togliere la password se la dimentichi:
   NON apre i file protetti con la vecchia password.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import unicodedata

ITER = 200000                      # giri di PBKDF2 (anche sul telefono: stesso numero)
MIN_LEN = 6                        # lunghezza minima della password
ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"        # senza I, O, 0, 1 (si confondono)
TIPO_CIFRATO = "helpdesk-cifrato"
AAD = b"helpdesk-cifrato-v1"


class PasswordErrata(Exception):
    """La password non apre il file."""


class FileNonValido(Exception):
    """Il file protetto è rovinato o non è di questa app."""


class LibreriaMancante(Exception):
    """Manca la libreria «cryptography»: i file non si possono proteggere o aprire."""


def _b64(b):
    return base64.b64encode(b).decode("ascii")


def _unb64(s):
    return base64.b64decode(str(s or "").encode("ascii"), validate=True)


def norm_password(p):
    """Stessa forma su PC e telefono (le lettere accentate possono essere scritte in due modi)."""
    return unicodedata.normalize("NFC", str(p or ""))


def _impronta(segreto, sale, giri):
    return hashlib.pbkdf2_hmac("sha256", norm_password(segreto).encode("utf-8"), sale, giri, 32)


def password_valida(p):
    """(ok, messaggio): le regole minime per una password nuova."""
    p = str(p or "")
    if len(p) < MIN_LEN:
        return False, "La password deve avere almeno %d caratteri." % MIN_LEN
    if not p.strip():
        return False, "La password non può essere fatta solo di spazi."
    return True, ""


def codice_recupero_nuovo():
    """«ABCDE-FGHJK-LMNPQ-RSTUV»: 20 caratteri casuali (100 bit)."""
    s = "".join(secrets.choice(ALFABETO) for _ in range(20))
    return "-".join(s[i:i + 5] for i in range(0, 20, 5))


def norm_recupero(c):
    return "".join(ch for ch in str(c or "").upper() if ch.isalnum())


def attesa(tentativi_sbagliati):
    """Secondi da aspettare prima di riprovare: nessuna attesa per i primi 2 errori, poi cresce."""
    n = int(tentativi_sbagliati)
    if n < 3:
        return 0
    return min(2 ** (n - 2), 30)


class Sicurezza:
    """Impronta della password e del codice di recupero, in un file nella cartella dei dati."""

    def __init__(self, path):
        self.path = path

    # --- lettura/scrittura
    def _leggi(self):
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                d = json.load(f)
            if isinstance(d, dict) and d.get("pw") and d["pw"].get("hash"):
                return d
        except (OSError, ValueError, AttributeError):
            pass
        return None

    def _scrivi(self, d):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(d, f)
        os.replace(tmp, self.path)

    def _blocco(self, segreto):
        sale = secrets.token_bytes(16)
        return {"iter": ITER, "salt": _b64(sale), "hash": _b64(_impronta(segreto, sale, ITER))}

    @staticmethod
    def _controlla(blocco, segreto):
        try:
            sale, giri = _unb64(blocco["salt"]), int(blocco["iter"])
            return hmac.compare_digest(_unb64(blocco["hash"]), _impronta(segreto, sale, giri))
        except (KeyError, ValueError, TypeError):
            return False

    # --- stato
    def attiva(self):
        return self._leggi() is not None

    # --- password
    def imposta(self, password):
        """Mette (o cambia) la password e crea un codice di recupero NUOVO. Ritorna il codice."""
        ok, msg = password_valida(password)
        if not ok:
            raise ValueError(msg)
        codice = codice_recupero_nuovo()
        self._scrivi({"v": 1, "kdf": "PBKDF2-SHA256", "pw": self._blocco(password),
                      "rec": self._blocco(norm_recupero(codice))})
        return codice

    def verifica(self, password):
        d = self._leggi()
        return bool(d) and self._controlla(d["pw"], password)

    def cambia(self, vecchia, nuova):
        """Cambia la password dopo aver controllato la vecchia. Ritorna il nuovo codice di recupero."""
        if not self.verifica(vecchia):
            raise PasswordErrata()
        return self.imposta(nuova)

    def togli(self, password):
        if not self.verifica(password):
            raise PasswordErrata()
        self._elimina()

    def _elimina(self):
        try:
            os.remove(self.path)
        except FileNotFoundError:
            pass

    # --- recupero
    def nuovo_recupero(self, password):
        """Crea un codice di recupero nuovo (il vecchio smette di valere). Ritorna il codice."""
        d = self._leggi()
        if not d or not self._controlla(d["pw"], password):
            raise PasswordErrata()
        codice = codice_recupero_nuovo()
        d["rec"] = self._blocco(norm_recupero(codice))
        self._scrivi(d)
        return codice

    def verifica_recupero(self, codice):
        d = self._leggi()
        return bool(d) and bool(d.get("rec")) and self._controlla(d["rec"], norm_recupero(codice))

    def reset_con_recupero(self, codice):
        """Se il codice è giusto toglie la password. Ritorna True/False. Non tocca nessun dato."""
        if not self.verifica_recupero(codice):
            return False
        self._elimina()
        return True


# ---------------------------------------------------------------------------
# File di scambio protetti
# ---------------------------------------------------------------------------
def libreria_ok():
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM  # noqa: F401
        return True
    except Exception:
        return False


def e_cifrato(data):
    return isinstance(data, dict) and data.get("tipo") == TIPO_CIFRATO


def _chiave(password, sale, giri):
    return _impronta(password, sale, giri)


def cifra(dati, password, giri=ITER):
    """Dizionario dati → dizionario «helpdesk-cifrato» (da salvare come .json)."""
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    except Exception as e:
        raise LibreriaMancante(str(e))
    sale, iv = secrets.token_bytes(16), secrets.token_bytes(12)
    testo = json.dumps(dati, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    cifrato = AESGCM(_chiave(password, sale, giri)).encrypt(iv, testo, AAD)
    return {"tipo": TIPO_CIFRATO, "versione": 1, "kdf": "PBKDF2-SHA256", "iter": giri,
            "salt": _b64(sale), "iv": _b64(iv), "dati": _b64(cifrato)}


def decifra(involucro, password):
    """Dizionario «helpdesk-cifrato» → dizionario dati. Password sbagliata → PasswordErrata."""
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        from cryptography.exceptions import InvalidTag
    except Exception as e:
        raise LibreriaMancante(str(e))
    if not e_cifrato(involucro) or involucro.get("kdf") != "PBKDF2-SHA256":
        raise FileNonValido("Questo non è un file protetto dell'app Help Desk.")
    try:
        sale, iv, dati = _unb64(involucro["salt"]), _unb64(involucro["iv"]), _unb64(involucro["dati"])
        giri = int(involucro["iter"])
    except (KeyError, ValueError, TypeError):
        raise FileNonValido("Il file protetto è incompleto o rovinato.")
    if not 1000 <= giri <= 5000000 or len(iv) != 12:
        raise FileNonValido("Il file protetto non è valido.")
    try:
        testo = AESGCM(_chiave(password, sale, giri)).decrypt(iv, dati, AAD)
    except InvalidTag:
        raise PasswordErrata()
    try:
        return json.loads(testo.decode("utf-8"))
    except ValueError:
        raise FileNonValido("Il contenuto del file protetto non è valido.")
