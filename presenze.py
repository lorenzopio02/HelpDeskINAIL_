"""Foglio presenze del mese (Presidio INAIL di Firenze): stesso risultato del codice originale della pagina web.
Le funzioni sono la copia fedele di quelle della pagina (festivi, giorni del mese, Excel identico al modello);
un test (parity_presenze) confronta il file che esce da qui con quello del codice originale."""
import base64
import datetime
import io
import os
import re
import zipfile

import registri as R
from presenze_modello import DATI

MESI = ['GENNAIO', 'FEBBRAIO', 'MARZO', 'APRILE', 'MAGGIO', 'GIUGNO', 'LUGLIO', 'AGOSTO', 'SETTEMBRE', 'OTTOBRE', 'NOVEMBRE', 'DICEMBRE']
NOMI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
ORDINE = ['L', 'F', 'M', 'V']          # 8 ordinarie, 8 ferie/R.O.L., 8 malattia, vuoto
ETICHETTE = {'L': '8 ord.', 'F': '8 ferie', 'M': '8 mal.', 'V': '—'}


def pasqua(y):
    a, b, c = y % 19, y // 100, y % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    mo = (h + l - 7 * m + 114) // 31
    da = ((h + l - 7 * m + 114) % 31) + 1
    return datetime.date(y, mo, da)


def festivi(y, m, patrono):
    """m = mese da 0 a 11, come nel codice originale. -> {giorno: nome}"""
    f = {'1-1': 'Capodanno', '6-1': 'Epifania', '25-4': 'Liberazione', '1-5': 'Festa del Lavoro', '2-6': 'Festa della Repubblica',
         '15-8': 'Ferragosto', '1-11': 'Ognissanti', '8-12': 'Immacolata', '25-12': 'Natale', '26-12': 'Santo Stefano'}
    if y >= 2026:
        f['4-10'] = 'San Francesco'
    if patrono:
        f['24-6'] = 'San Giovanni, patrono di Firenze'
    p = pasqua(y) + datetime.timedelta(days=1)
    f['%d-%d' % (p.day, p.month)] = 'Pasquetta'
    out = {}
    for k, v in f.items():
        d, mm = [int(x) for x in k.split('-')]
        if mm == m + 1:
            out[d] = v
    return out


def giorni_mese(y, m):
    return (datetime.date(y + (m + 1) // 12, (m + 1) % 12 + 1, 1) - datetime.timedelta(days=1)).day


def dow(y, m, d):
    """0 = domenica ... 6 = sabato (come Date.getUTCDay)."""
    return (datetime.date(y, m + 1, d).weekday() + 1) % 7


def seriale_excel(y, m):
    return (datetime.date(y, m + 1, 1) - datetime.date(1899, 12, 30)).days


def stato_base(y, m, patrono):
    n, fe, s = giorni_mese(y, m), festivi(y, m, patrono), []
    for d in range(1, n + 1):
        w = dow(y, m, d)
        s.append('V' if (w == 0 or w == 6 or d in fe) else 'L')
    return s


def nome_file(y, m):
    return 'Presenze_LorenzoPio_Sica_Firenze_%s_%d_.xlsx' % (MESI[m], y)


NOME_CARTELLA_REPORT = 'TPO report mese'


def sottocartella_mese(y, m):
    """«2026-11 NOVEMBRE»: una cartella per mese, in ordine di data anche nell'elenco di Windows."""
    return '%d-%02d %s' % (y, m + 1, MESI[m])


def percorso_report(base, y, m):
    """base / «2026-11 NOVEMBRE» / Presenze_LorenzoPio_Sica_Firenze_NOVEMBRE_2026_.xlsx"""
    return os.path.join(base, sottocartella_mese(y, m), nome_file(y, m))


def cerca_cartella(radici, nome=NOME_CARTELLA_REPORT, profondita=3):
    """Cerca (senza entrare troppo in fondo) una cartella chiamata «nome» dentro le radici date, per esempio OneDrive:
    serve quando l'hai spostata. -> percorso oppure ''"""
    nome_l = nome.lower()
    for radice in radici:
        if not radice or not os.path.isdir(radice):
            continue
        base_n = os.path.normpath(radice).count(os.sep)
        for cur, dirs, _files in os.walk(radice):
            dirs[:] = sorted(d for d in dirs if not d.startswith('.'))
            if os.path.normpath(cur).count(os.sep) - base_n >= profondita:
                dirs[:] = []
            for d in dirs:
                if d.lower() == nome_l:
                    return os.path.join(cur, d)
    return ''


def totali(stati):
    """(ore ordinarie, ore ferie/R.O.L., ore malattia, giorni lavorativi)"""
    o = f = x = g = 0
    for s in stati:
        if s == 'L':
            o += 8
            g += 1
        if s == 'F':
            f += 8
        if s == 'M':
            x += 8
    return o, f, x, g


def _prima(testo, vecchio, nuovo):
    """Come String.replace(stringa, stringa) di JavaScript: solo la prima occorrenza, il testo nuovo preso alla lettera."""
    return testo.replace(vecchio, nuovo, 1)


def costruisci_file(y, m, stati, adesso=None, P=None):
    """Il file .xlsx (in byte) identico al modello, col mese e i giorni scelti. stati: 'L','F','M','V' per ogni giorno."""
    P = P or DATI
    T = P['tpl']
    n = len(stati)
    L = 9 + n
    dd = n - 30
    rows = ''
    totC = totD = totE = 0
    nX = 0
    chain = ''
    for d in range(1, n + 1):
        r = 9 + d
        st = stati[d - 1]
        c = 8 if st == 'L' else 0
        dv = 8 if st == 'F' else 0
        ev = 8 if st == 'M' else 0
        totC += c
        totD += dv
        totE += ev
        if d <= 2:
            b = '<c r="B%d" s="20"><v>%d</v></c>' % (r, d)
        elif d == 3:
            b = '<c r="B%d" s="20"><f t="shared" ref="B12:B%d" si="0">IF(B11="","",B11+1)</f><v>3</v></c>' % (r, L)
        else:
            b = '<c r="B%d" s="20"><f t="shared" si="0"/><v>%d</v></c>' % (r, d)
        rows += ('<row r="%d" spans="1:6" x14ac:dyDescent="0.25"><c r="A%d" s="20"/>' % (r, r)) + b + \
            ('<c r="C%d" s="29"><v>8</v></c>' % r if c else '<c r="C%d" s="29"/>' % r) + \
            ('<c r="D%d" s="29"><v>8</v></c>' % r if dv else '<c r="D%d" s="29"/>' % r) + \
            ('<c r="E%d" s="29"><v>8</v></c>' % r if ev else '<c r="E%d" s="30"/>' % r) + \
            '<c r="F%d" s="28"><f>SUM(C%d:D%d:E%d)</f><v>%d</v></c></row>' % (r, r, r, r, c + dv + ev)
        chain += '<c r="F%d" i="1"%s/>' % (r, ' l="1"' if d == 1 else '') + ('<c r="B%d" i="1"/>' % r if d >= 3 else '')
    chain += '<c r="C%d" i="1"/><c r="D%d" i="1"/><c r="E%d" i="1"/>' % (L + 1, L + 1, L + 1)
    tail = ''.join(re.sub(r'@@(\d)@@', lambda mo: str(40 + dd + int(mo.group(1))), t.replace('@@L@@', str(L))) for t in T['tail'])
    tail = _prima(tail, '<v>168</v>', '<v>%d</v>' % totC)
    tail = re.sub(r'(<f>SUM\(D10:D\d+\)</f>)<v>0</v>', lambda mo: mo.group(1) + '<v>%d</v>' % totD, tail, count=1)
    tail = re.sub(r'(<f>SUM\(E10:E\d+\)</f>)<v>0</v>', lambda mo: mo.group(1) + '<v>%d</v>' % totE, tail, count=1)
    sheet = _prima(T['head'], '<dimension ref="A1:F45"/>', '<dimension ref="A1:F%d"/>' % (45 + dd)) + '<sheetData>' + \
        _prima(T['top'], '<v>46327</v>', '<v>%d</v>' % seriale_excel(y, m)) + rows + tail + '</sheetData>' + \
        _prima(T['after'], 'A43:C45', 'A%d:C%d' % (43 + dd, 45 + dd))
    adesso = adesso or datetime.datetime.utcnow().replace(microsecond=0)
    now = adesso.strftime('%Y-%m-%dT%H:%M:%SZ')
    out = []
    for name, kind, data in P['parts']:
        v = data
        if name == 'xl/worksheets/sheet1.xml':
            v = sheet
        elif name == 'xl/workbook.xml':
            v = _prima(v, '/NOVEMBRE/', '/' + MESI[m] + '/')
        elif name == 'xl/sharedStrings.xml':
            v = _prima(v, 'count="12"', 'count="%d"' % (10 + nX))
        elif name == 'xl/drawings/drawing1.xml':
            v = _prima(_prima(v, '<xdr:row>42</xdr:row>', '<xdr:row>%d</xdr:row>' % (42 + dd)), '<xdr:row>44</xdr:row>', '<xdr:row>%d</xdr:row>' % (44 + dd))
        elif name == 'docProps/core.xml':
            v = re.sub(r'<dcterms:modified([^>]*)>[^<]*<', lambda mo: '<dcterms:modified%s>%s<' % (mo.group(1), now), v, count=1)
        out.append((name, base64.b64decode(v) if kind == 'b64' else v.encode('utf-8')))
        if name == 'xl/drawings/_rels/drawing1.xml.rels':
            out.append(('xl/calcChain.xml', ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + chain + '</calcChain>').encode('utf-8')))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_STORED) as z:
        for name, data in out:
            zi = zipfile.ZipInfo(name, (adesso.year, adesso.month, adesso.day, adesso.hour, adesso.minute, adesso.second - adesso.second % 2))
            zi.compress_type = zipfile.ZIP_STORED
            zi.flag_bits |= 0x0800
            z.writestr(zi, data)
    return buf.getvalue()


# ------------------------------------------------------------------------------------------------
# Promemoria di fine mese: l'ultimo giorno lavorativo si ricorda di mandare il foglio per email
# ------------------------------------------------------------------------------------------------
DESTINATARI_PREDEFINITI = "p.longhi@perfexia.it, f.leoncini@perfexia.it"
EMAIL_OGGETTO = "Trasmissione foglio presenze {mese} {anno}"
EMAIL_CORPO = ("Buonasera,\nin allegato trasmesso il File con le Presenze relative al mese di {mese_maiuscolo} {anno} del Presidio INAIL di Firenze.\n"
               "Cordiali saluti,\n{firma}")


def ultimo_lavorativo(y, m, patrono=True):
    """Il numero del giorno: l'ultimo del mese che non è sabato, domenica o festivo (0 se non ce n'è)."""
    s = stato_base(y, m, patrono)
    for d in range(len(s), 0, -1):
        if s[d - 1] == 'L':
            return d
    return 0


def _chiave(y, m):
    return "%04d-%02d" % (y, m + 1)


def promemoria_dovuti(oggi, fatti, patrono=True):
    """I mesi per cui oggi bisogna ricordare «invia le presenze» e non è ancora stato segnato «fatto».
    oggi = «aaaa-mm-gg»; fatti = elenco di «aaaa-mm». Il mese corrente vale dall'ultimo giorno lavorativo in poi;
    il mese scorso resta «in ritardo» fino al 10. -> [{mese, anno, m, ultimo, ritardo}] dal più vecchio"""
    o = R.pulisci_data(oggi)
    if not o:
        return []
    y, mo, g = int(o[:4]), int(o[5:7]), int(o[8:10])
    fatti = set(str(x) for x in fatti) if isinstance(fatti, (list, tuple)) else set()
    out = []
    py, pm = (y, mo - 2) if mo > 1 else (y - 1, 11)
    if g <= 10 and 2024 <= py <= 2040 and _chiave(py, pm) not in fatti:
        u = ultimo_lavorativo(py, pm, patrono)
        if u:
            out.append({"mese": _chiave(py, pm), "anno": py, "m": pm, "ultimo": u, "ritardo": (datetime.date(y, mo, g) - datetime.date(py, pm + 1, u)).days})
    u = ultimo_lavorativo(y, mo - 1, patrono) if 2024 <= y <= 2040 else 0
    if u and g >= u and _chiave(y, mo - 1) not in fatti:
        out.append({"mese": _chiave(y, mo - 1), "anno": y, "m": mo - 1, "ultimo": u, "ritardo": g - u})
    return out


def prossime_scadenze(oggi, quante=12, patrono=True):
    """Le prossime date (aaaa-mm-gg) di ultimo giorno lavorativo, a partire da oggi."""
    o = R.pulisci_data(oggi)
    if not o:
        return []
    y, m = int(o[:4]), int(o[5:7]) - 1
    out = []
    while len(out) < quante and y <= 2040:
        u = ultimo_lavorativo(y, m, patrono)
        d = "%04d-%02d-%02d" % (y, m + 1, u)
        if u and d >= o:
            out.append(d)
        m += 1
        if m > 11:
            m, y = 0, y + 1
    return out


def testo_email(y, m, firma, oggetto=None, corpo=None):
    """Oggetto e testo dell'email (come quelli che mandi tu ogni mese): nel testo si possono usare {mese}, {mese_maiuscolo}, {anno}, {firma}."""
    val = {"mese": NOMI[m], "mese_maiuscolo": MESI[m], "anno": str(y), "firma": " ".join(str(firma or "").split())}
    return {"oggetto": R.riempi_messaggio(oggetto or EMAIL_OGGETTO, val), "corpo": R.riempi_messaggio(corpo or EMAIL_CORPO, val)}


def pulisci_destinatari(testo):
    """Indirizzi email scritti separati da virgola, punto e virgola, spazio o a capo: solo quelli validi, senza doppioni."""
    out = []
    for x in re.split(r"[,;\s]+", str(testo or "")):
        x = x.strip().lower()
        if x and R.pulisci_mail(x) == x and x not in out:
            out.append(x)
    return out[:20]


def ics_promemoria(oggi, adesso, patrono=True):
    """Sveglia ricorrente per il calendario (iPhone, Outlook): ogni mese, l'ultimo giorno feriale, alle 9 e di nuovo alle 13.
    adesso = «aaaa-mm-gg hh:mm». Attenzione: «ultimo giorno feriale» non conosce i festivi (a fine mese non ce ne sono)."""
    prima = prossime_scadenze(oggi, 1, patrono)
    if not prima:
        return ""
    g = prima[0].replace("-", "")
    stamp = adesso[:4] + adesso[5:7] + adesso[8:10] + "T" + adesso[11:13] + adesso[14:16] + "00"
    righe = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Help Desk INAIL//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
             "UID:presenze-fine-mese@helpdesk-inail", "DTSTAMP:" + stamp + "Z", "DTSTART:" + g + "T090000", "DTEND:" + g + "T091500",
             "RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1", "SUMMARY:Invia per email il file delle presenze",
             "DESCRIPTION:Ultimo giorno lavorativo del mese. Crea il foglio presenze con l'app Help Desk (Altro > Presenze del mese) e invialo per email ai dirigenti.",
             "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Invia per email il file delle presenze", "TRIGGER:PT0S", "END:VALARM",
             "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Hai inviato le presenze? Oggi è l'ultimo giorno lavorativo del mese", "TRIGGER:PT4H", "END:VALARM",
             "END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(righe) + "\r\n"


# ------------------------------------------------------------------------------------------------
# Sveglia di Windows (attività pianificata): ogni giorno feriale alle 9 lancia il programma con --promemoria-presenze;
# il programma si fa vedere solo se oggi è da ricordare (ultimo giorno lavorativo, o in ritardo fino al 10 del mese dopo).
# ------------------------------------------------------------------------------------------------
ATTIVITA_NOME = "HelpDesk INAIL - promemoria presenze"
OPZIONE_PROMEMORIA = "--promemoria-presenze"


def _ps(t):
    return "'" + str(t).replace("'", "''") + "'"


def script_attivita(eseguibile, argomenti_prima=()):
    """Il comando PowerShell che crea l'attività (per l'utente che ha fatto l'accesso, senza password né amministratore)."""
    args = " ".join(['"%s"' % a for a in argomenti_prima] + [OPZIONE_PROMEMORIA])
    return ("$a = New-ScheduledTaskAction -Execute %s -Argument %s; "
            "$t = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 9:00am; "
            "$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries; "
            "Register-ScheduledTask -TaskName %s -Action $a -Trigger $t -Settings $s -Force | Out-Null"
            % (_ps(eseguibile), _ps(args), _ps(ATTIVITA_NOME)))


def script_togli_attivita():
    return "Unregister-ScheduledTask -TaskName %s -Confirm:$false -ErrorAction Stop" % _ps(ATTIVITA_NOME)


def esegui_powershell(script, esegui=None):
    """Lancia PowerShell (solo Windows). -> (riuscito, messaggio). «esegui» serve ai test."""
    import subprocess
    import sys
    if esegui is None and sys.platform != "win32":
        return False, "Questa funzione esiste solo su Windows."
    cmd = ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script]
    try:
        r = (esegui or subprocess.run)(cmd, capture_output=True, text=True, timeout=60, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except Exception as e:  # noqa: BLE001
        return False, str(e)
    return getattr(r, "returncode", 1) == 0, ((getattr(r, "stdout", "") or "") + (getattr(r, "stderr", "") or "")).strip()


def comando_programma():
    """(eseguibile, argomenti_prima): il programma installato, oppure python + helpdesk.py quando si prova dal codice."""
    import os
    import sys
    if getattr(sys, "frozen", False):
        return sys.executable, ()
    return sys.executable, (os.path.abspath(os.path.join(os.path.dirname(__file__), "helpdesk.py")),)


def fatti_da_testo(t):
    return [x for x in str(t or "").split() if re.fullmatch(r"\d{4}-\d{2}", x)]


def fatti_a_testo(lista):
    return " ".join(sorted(set(x for x in lista if re.fullmatch(r"\d{4}-\d{2}", str(x)))))
