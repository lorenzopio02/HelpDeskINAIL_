# -*- coding: utf-8 -*-
"""
Verbali: le aggiunte della versione 3.

  - niente verbali doppi (stessa persona, stesso apparecchio, stesso giorno: si apre quello che c'è)
  - collegamento verbale <-> ticket (INC)
  - cartelle in ordine: «Verbali Help Desk INAIL» / tipo di verbale / «Cognome Nome - matricola»
  - stampa del Word da Windows scegliendo la stampante
  - scansione del foglio firmato (foto -> PDF in bianco e nero)
  - modelli Word tuoi: un file Word con dei {{SEGNAPOSTO}} che il programma compila per una persona

Questo file non usa tkinter: si può provare anche senza finestre.
"""
import json
import os
import re
import sys

NOME_CARTELLA_BASE = "Verbali Help Desk INAIL"
NOME_CARTELLA_MODELLI = "Modelli Word tuoi"

# ---------------------------------------------------------------------------------------------
# Ticket
# ---------------------------------------------------------------------------------------------
INC_RE = re.compile(r"INC\s*\d{6,10}", re.I)


def chiave_ticket(testo):
    """Il ticket in forma confrontabile: 'inc 0012345' -> 'INC0012345'; solo cifre -> 'INC' + cifre."""
    s = re.sub(r"\s+", "", str(testo or "")).upper()
    if re.fullmatch(r"\d{6,10}", s):
        s = "INC" + s
    m = re.search(r"INC\d{6,10}", s)
    return m.group(0) if m else ""


def ticket_di(tipo, d):
    """Il ticket collegato a un verbale: nella presa in carico è il campo «N° INC», negli altri il campo «ticket»."""
    d = d or {}
    prima, seconda = (d.get("inc"), d.get("ticket")) if tipo == "presa_in_carico" else (d.get("ticket"), d.get("inc"))
    return chiave_ticket(prima) or chiave_ticket(seconda)


def con_ticket(tipo, dettaglio, d):
    """Il dettaglio mostrato nell'elenco, con «INC…» in fondo se il verbale ha un ticket (e non c'è già)."""
    t = ticket_di(tipo, d)
    if not t or tipo == "presa_in_carico" or t in (dettaglio or "").upper().replace(" ", ""):
        return dettaglio
    return " · ".join(x for x in ((dettaglio or "").strip(), t) if x)


# ---------------------------------------------------------------------------------------------
# Verbali doppi
# ---------------------------------------------------------------------------------------------
def _norm(s):
    s = re.sub(r"\(.*?\)", " ", str(s or ""))
    s = INC_RE.sub(" ", s)
    s = re.sub(r"\bINC\b", " ", s, flags=re.I)
    s = re.sub(r"[·,;|]+", " ", s)
    return " ".join(s.casefold().split())


def chiave_doppio(tipo, soggetto, dettaglio, data_iso):
    return "|".join([tipo, _norm(soggetto), _norm(dettaglio), str(data_iso or "")[:10]])


def trova_doppio(righe, tipo, soggetto, dettaglio, data_iso, ignora_uid=""):
    """Tra le righe dell'elenco (dizionari con tipo, soggetto, dettaglio, data, uid) cerca un verbale uguale."""
    k = chiave_doppio(tipo, soggetto, dettaglio, data_iso)
    for r in righe or []:
        if ignora_uid and r.get("uid") == ignora_uid:
            continue
        if chiave_doppio(r.get("tipo"), r.get("soggetto"), r.get("dettaglio"), r.get("data")) == k:
            return r
    return None


# ---------------------------------------------------------------------------------------------
# Cartelle in ordine
# ---------------------------------------------------------------------------------------------
def pulisci_nome(s, massimo=80):
    s = re.sub(r'[\\/:*?"<>|\r\n\t]+', " ", str(s or ""))
    s = " ".join(s.split()).strip(" .")
    return s[:massimo].strip(" .")


def nome_cartella_persona(nome, matricola=""):
    n = pulisci_nome(re.sub(r"\s*\(.*?\)", "", str(nome or "")))
    m = pulisci_nome(matricola, 20)
    return "%s - %s" % (n, m) if n and m else n


def matricola_da_utente(testo):
    m = re.search(r"matricola\s*[:.]?\s*([A-Za-z0-9]+)", str(testo or ""), re.I)
    return m.group(1) if m else ""


def persona_di(tipo, d):
    """(nome, matricola) della persona di un verbale; ('', '') se il verbale non è di una persona (censimento)."""
    d = d or {}
    if tipo == "trasferimento":
        if any(isinstance(r, dict) and any((v or "").strip() for v in r.values() if isinstance(v, str))
               for r in d.get("altri_apparati") or []):
            return "", ""                       # più apparati (di più persone): cartella col titolo
        return (d.get("assegnatario") or "").strip(), (d.get("matricola") or "").strip()
    if tipo == "presa_in_carico":
        u = (d.get("utente") or "").strip()
        return re.sub(r"\s*\(.*?\)", "", u).strip(), matricola_da_utente(u)
    if tipo == "custodia_dispositivo":
        u = (d.get("utente") or "").strip()
        return re.sub(r"\s*\(.*?\)", "", u).strip(), (d.get("matricola") or "").strip() or matricola_da_utente(u)
    if tipo in ("assegnazione", "smarrimento_furto"):
        return (d.get("utente") or "").strip(), (d.get("matricola") or "").strip()
    return "", ""


def cartelle_onedrive(home, esiste=os.path.isdir, ambiente=None, elenco=os.listdir):
    """Le cartelle di OneDrive trovate su questo PC, quella di lavoro (es. «OneDrive - INAIL») per prima."""
    amb = os.environ if ambiente is None else ambiente
    trovate, viste = [], set()

    def aggiungi(p):
        if not p:
            return
        k = os.path.normcase(os.path.normpath(p))
        if k not in viste and esiste(p):
            viste.add(k)
            trovate.append(p)

    try:
        nomi = sorted(elenco(home))
    except (OSError, TypeError):
        nomi = []
    aggiungi(amb.get("OneDriveCommercial"))
    for n in nomi:
        if n.lower().startswith("onedrive - "):
            aggiungi(os.path.join(home, n))
    aggiungi(amb.get("OneDrive"))
    aggiungi(amb.get("OneDriveConsumer"))
    for n in nomi:
        if n.lower() == "onedrive":
            aggiungi(os.path.join(home, n))
    return trovate


def base_vecchia(home, esiste=os.path.isdir):
    """Dove la mettevano le versioni di prima (sul disco): dentro «Lavoro» sul desktop se c'è, altrimenti in Documenti."""
    for rel in (("Desktop", "Lavoro"), ("Desktop", "lavoro"), ("OneDrive", "Desktop", "Lavoro"), ("Documents",), ("Documenti",)):
        p = os.path.join(home, *rel)
        if esiste(p):
            return os.path.join(p, NOME_CARTELLA_BASE)
    return os.path.join(home, "Documents", NOME_CARTELLA_BASE)


def base_predefinita(home, esiste=os.path.isdir, ambiente=None, elenco=os.listdir):
    """Dove mettere «Verbali Help Desk INAIL» la prima volta: direttamente dentro OneDrive (cosi' si legge anche dal telefono);
    se OneDrive non c'è, come prima: nel «Lavoro» del desktop o in Documenti."""
    od = cartelle_onedrive(home, esiste, ambiente, elenco)
    if od:
        return os.path.join(od[0], NOME_CARTELLA_BASE)
    return base_vecchia(home, esiste)


def riscrivi_prefisso(valore, vecchia, nuova):
    """Se «valore» è un percorso dentro «vecchia», lo rimette dentro «nuova»; altrimenti lo lascia com'è."""
    if not isinstance(valore, str) or not vecchia:
        return valore
    v, o = os.path.normcase(os.path.normpath(valore)), os.path.normcase(os.path.normpath(vecchia))
    if v == o:
        return nuova
    if v.startswith(o + os.sep):
        resto = os.path.normpath(valore)[len(os.path.normpath(vecchia)):].lstrip("\\/")
        return os.path.join(nuova, resto)
    return valore


def ha_file(cartella):
    """True se nella cartella (o sotto) c'è almeno un file."""
    for _r, _d, files in os.walk(cartella):
        if files:
            return True
    return False


def sposta_cartella(vecchia, nuova):
    """Porta tutto il contenuto di «vecchia» dentro «nuova» (senza mai cancellare niente che non sia una cartella vuota).
    Un file che esiste già al nuovo posto resta dov'è. -> (spostati, rimasti, errori)"""
    import shutil
    spostati, rimasti, errori = 0, [], []
    if not os.path.isdir(vecchia):
        return 0, [], []
    os.makedirs(nuova, exist_ok=True)
    for radice, dirs, files in os.walk(vecchia):
        rel = os.path.relpath(radice, vecchia)
        dest_dir = nuova if rel == "." else os.path.join(nuova, rel)
        for d in dirs:
            try:
                os.makedirs(os.path.join(dest_dir, d), exist_ok=True)
            except OSError as e:
                errori.append("%s: %s" % (os.path.join(dest_dir, d), e))
        for f in files:
            src, dst = os.path.join(radice, f), os.path.join(dest_dir, f)
            if os.path.exists(dst):
                rimasti.append(src)
                continue
            try:
                os.makedirs(dest_dir, exist_ok=True)
                shutil.move(src, dst)
                spostati += 1
            except OSError as e:
                errori.append("%s: %s" % (src, e))
    for radice, dirs, files in os.walk(vecchia, topdown=False):      # tolgo solo le cartelle rimaste vuote
        try:
            os.rmdir(radice)
        except OSError:
            pass
    return spostati, rimasti, errori


def cartella_verbale(base, titolo_tipo, tipo, d, matricola=""):
    """La cartella dove va il Word di un verbale: base / tipo / «Cognome Nome - matricola» (o «oggetto - data» per i censimenti)."""
    nome, mat = persona_di(tipo, d)
    sub = nome_cartella_persona(nome, matricola or mat)
    if not sub:
        import verbali as _VB
        titolo = (d or {}).get("oggetto") or _VB.oggetto_automatico(tipo, d)
        giorno = re.sub(r"[/.\s]+", "-", str((d or {}).get("data") or "").strip())
        sub = pulisci_nome(" - ".join(x for x in (titolo, giorno) if x)) or "Senza nome"
    return os.path.join(base, pulisci_nome(titolo_tipo), sub)


def cartelle_persona(base, nome, matricola=""):
    """Le cartelle già esistenti di una persona (una per tipo di verbale)."""
    if not base or not os.path.isdir(base):
        return []
    n = pulisci_nome(re.sub(r"\s*\(.*?\)", "", str(nome or ""))).casefold()
    if not n:
        return []
    out = []
    for tipo in sorted(os.listdir(base), key=str.casefold):
        t = os.path.join(base, tipo)
        if not os.path.isdir(t):
            continue
        for sub in sorted(os.listdir(t), key=str.casefold):
            s = sub.casefold()
            if os.path.isdir(os.path.join(t, sub)) and (s == n or s.startswith(n + " - ")):
                out.append(os.path.join(t, sub))
    return out


# ---------------------------------------------------------------------------------------------
# Stampa da Windows
# ---------------------------------------------------------------------------------------------
def _ps(s):
    return "'" + str(s).replace("'", "''") + "'"


def comando_stampa(path, stampante=""):
    """Il comando (lista per subprocess) che stampa un file Word con Windows. Senza stampante usa quella predefinita."""
    path = os.path.abspath(path)
    if stampante:
        script = "Start-Process -FilePath %s -Verb PrintTo -ArgumentList %s -WindowStyle Hidden" % (_ps(path), _ps('"%s"' % stampante))
    else:
        script = "Start-Process -FilePath %s -Verb Print -WindowStyle Hidden" % _ps(path)
    return ["powershell", "-NoProfile", "-NonInteractive", "-Command", script]


def parse_stampanti(testo):
    """Legge l'elenco delle stampanti dato da PowerShell (JSON) -> [{'nome', 'predefinita'}], la predefinita per prima."""
    try:
        dati = json.loads(testo or "[]")
    except ValueError:
        return []
    if isinstance(dati, dict):
        dati = [dati]
    out = []
    for r in dati if isinstance(dati, list) else []:
        if isinstance(r, dict) and str(r.get("Name") or "").strip():
            out.append({"nome": str(r["Name"]).strip(), "predefinita": bool(r.get("Default"))})
    out.sort(key=lambda x: (not x["predefinita"], x["nome"].casefold()))
    return out


def elenca_stampanti(esegui=None):
    """Le stampanti di Windows (vuoto se non è Windows o non riesco a leggerle)."""
    if esegui is None:
        if not sys.platform.startswith("win"):
            return []
        import subprocess

        def esegui(cmd):
            return subprocess.run(cmd, capture_output=True, text=True, timeout=25,
                                  creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout
    try:
        out = esegui(["powershell", "-NoProfile", "-NonInteractive", "-Command",
                      "Get-CimInstance Win32_Printer | Select-Object Name,Default | ConvertTo-Json -Compress"])
    except Exception:
        return []
    return parse_stampanti(out)


# ---------------------------------------------------------------------------------------------
# Scansione del foglio firmato (da foto a PDF in bianco e nero)
# ---------------------------------------------------------------------------------------------
def foto_in_pdf(sorgenti, dest, bianco_nero=True, lato=1754):
    """Una o più foto (file) -> un PDF, una pagina per foto. In bianco e nero il foglio diventa nitido e leggero."""
    from PIL import Image, ImageChops, ImageFilter, ImageOps
    pagine = []
    for src in sorgenti if isinstance(sorgenti, (list, tuple)) else [sorgenti]:
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im).convert("L")
            k = min(1.0, lato / max(im.size))
            if k < 1:
                im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
            if bianco_nero:
                fondo = im.filter(ImageFilter.GaussianBlur(max(8, im.width // 40)))
                diff = ImageChops.subtract(fondo, im)                 # scuro rispetto a quello che ha intorno = inchiostro
                im = diff.point(lambda v: 0 if v > 16 else 255)
            pagine.append(im.convert("RGB") if not bianco_nero else im.convert("L"))
    if not pagine:
        raise ValueError("Nessuna foto da mettere nel PDF.")
    os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
    pagine[0].save(dest, "PDF", resolution=150.0, save_all=True, append_images=pagine[1:])
    return dest


# ---------------------------------------------------------------------------------------------
# Modelli Word tuoi
# ---------------------------------------------------------------------------------------------
CAMPI_STANDARD = [
    ("NOME_COMPLETO", "Cognome e nome, come in lista"), ("COGNOME", "Il cognome"), ("NOME", "Il nome"),
    ("MATRICOLA", "La matricola"), ("SEDE", "La sede"), ("UFFICIO", "L'ufficio"), ("TELEFONO", "Il telefono"),
    ("EMAIL", "L'email"), ("SERIALE_PC", "Numero di serie del PC"), ("IMEI", "L'IMEI del cellulare"),
    ("DOTAZIONE", "Gli apparecchi della persona, uno per riga"), ("DATA", "La data di oggi (gg/mm/aaaa)"),
    ("TICKET", "Il numero del ticket (se lo scrivi)"), ("TECNICO", "Il tuo nome (da «Dati per i verbali»)"),
]
_STANDARD = {c for c, _ in CAMPI_STANDARD}
_MARKER = re.compile(r"\{\{([?-])?([A-Z0-9_]+)\}\}")


def cartella_modelli_tuoi(data_dir):
    return os.path.join(data_dir, NOME_CARTELLA_MODELLI)


def valori_persona(user, imp=None, oggi="", ticket="", dotazione=""):
    """I valori che il programma sa mettere da solo per una persona (user = la riga della lista persone)."""
    user = user or {}
    completo = " ".join(str(user.get("nome") or "").split())
    parti = completo.split(" ", 1)          # in lista i nomi sono «Cognome Nome»
    return {
        "NOME_COMPLETO": completo, "COGNOME": parti[0] if completo else "", "NOME": parti[1] if len(parti) > 1 else "",
        "MATRICOLA": user.get("matricola") or "", "SEDE": user.get("sede") or "", "UFFICIO": user.get("ufficio") or "",
        "TELEFONO": user.get("telefono") or "", "EMAIL": user.get("email") or "", "SERIALE_PC": user.get("seriale_pc") or "",
        "IMEI": user.get("imei") or "", "DOTAZIONE": dotazione or "", "DATA": oggi or "", "TICKET": ticket or "",
        "TECNICO": ((imp or {}).get("tecnico") or ""),
    }


def _tutti_i_paragrafi(doc):
    """Tutti i paragrafi: corpo, tabelle, caselle di testo, intestazioni e piè di pagina."""
    out = list(doc.element.body.iter(_w("p")))
    visti = {id(p) for p in out}
    for sec in doc.sections:
        for parte in (sec.header, sec.footer, sec.first_page_header, sec.first_page_footer, sec.even_page_header, sec.even_page_footer):
            try:
                el = parte._element
            except Exception:
                continue
            for p in el.iter(_w("p")):
                if id(p) not in visti:
                    visti.add(id(p))
                    out.append(p)
    return out


def _w(tag):
    from docx.oxml.ns import qn
    return qn("w:" + tag)


def segnaposto_nel_modello(path):
    """I segnaposto {{NOME}} presenti nel Word, nell'ordine in cui compaiono (senza ripetizioni)."""
    import docx
    import verbali as VB
    doc = docx.Document(path)
    visti, out = set(), []
    for p in _tutti_i_paragrafi(doc):
        for m in _MARKER.finditer(VB.paragraph_text(p)):
            if m.group(2) not in visti and not m.group(2).startswith("FIRMA_"):
                visti.add(m.group(2))
                out.append(m.group(2))
    return out


def compila_modello(path, dest, valori):
    """Compila il Word con i valori e lo salva in dest. Restituisce i segnaposto rimasti vuoti."""
    import docx
    import verbali as VB
    doc = docx.Document(path)
    vuoti = []
    for p in _tutti_i_paragrafi(doc):
        testo = VB.paragraph_text(p)
        for m in _MARKER.finditer(testo):
            if not str(valori.get(m.group(2)) or "").strip() and m.group(2) not in vuoti:
                vuoti.append(m.group(2))
    for p in _tutti_i_paragrafi(doc):
        if p.getparent() is None:
            continue
        if VB.replace_markers(p, valori):
            p.getparent().remove(p)
    os.makedirs(os.path.dirname(os.path.abspath(dest)), exist_ok=True)
    try:
        doc.save(dest)
    except PermissionError:
        raise VB.VerbaleError("Non riesco a salvare \"%s\": il file è aperto in Word? Chiudilo e riprova." % dest)
    return vuoti


def elenco_modelli(cartella):
    if not os.path.isdir(cartella):
        return []
    return sorted((f for f in os.listdir(cartella) if f.lower().endswith(".docx") and not f.startswith("~$")), key=str.casefold)


NOME_RESTITUZIONE = "Restituzione apparati.docx"
NOME_ESEMPIO = "Esempio - lettera di consegna.docx"


def _scrivi_restituzione(path):
    import docx
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Pt
    doc = docx.Document()
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(11)
    h = doc.add_paragraph()
    h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = h.add_run("VERBALE DI RESTITUZIONE APPARATI")
    r.bold = True
    r.font.size = Pt(14)
    doc.add_paragraph("In data {{DATA}} {{NOME_COMPLETO}} (matricola {{MATRICOLA}}), in servizio presso {{SEDE}}, "
                      "restituisce all'Help Desk i seguenti apparati:")
    doc.add_paragraph("{{DOTAZIONE}}")
    doc.add_paragraph("Note: {{-NOTE}}")
    doc.add_paragraph("")
    doc.add_paragraph("Il dipendente: ______________________________")
    doc.add_paragraph("Il tecnico {{TECNICO}}: ______________________________")
    doc.save(path)


def _scrivi_esempio(path):
    import docx
    from docx.shared import Pt
    doc = docx.Document()
    doc.styles["Normal"].font.size = Pt(11)
    doc.add_paragraph("LETTERA DI CONSEGNA (esempio)").runs[0].bold = True
    doc.add_paragraph("Gentile {{NOME}} {{COGNOME}}, matricola {{MATRICOLA}}, sede di {{SEDE}}, ufficio {{UFFICIO}}.")
    doc.add_paragraph("Ti consegniamo il materiale seguente:")
    doc.add_paragraph("{{DOTAZIONE}}")
    doc.add_paragraph("Per qualsiasi problema scrivi a {{EMAIL}} o chiama il {{TELEFONO}}. Ticket di riferimento: {{TICKET}}.")
    doc.add_paragraph("Data: {{DATA}}")
    doc.add_paragraph("Il tecnico: {{TECNICO}}")
    doc.add_paragraph("")
    doc.add_paragraph("Questo è un esempio: apri il file con Word, cambia il testo come vuoi e tieni i {{SEGNAPOSTO}} "
                      "che ti servono (sempre in MAIUSCOLO tra doppie graffe). Puoi inventarne di nuovi, per esempio {{MOTIVO}}: "
                      "il programma te li chiede prima di creare il file.")
    doc.save(path)


def prepara_cartella_modelli(cartella):
    """Crea la cartella e mette i due modelli di partenza se mancano (non tocca quelli che hai cambiato)."""
    os.makedirs(cartella, exist_ok=True)
    for nome, f in ((NOME_RESTITUZIONE, _scrivi_restituzione), (NOME_ESEMPIO, _scrivi_esempio)):
        p = os.path.join(cartella, nome)
        if not os.path.exists(p):
            f(p)
    return cartella
