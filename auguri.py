# -*- coding: utf-8 -*-
"""
Auguri di Natale (solo sul PC): la busta e il biglietto in Word, uno per ogni destinatario.

 - Busta: foglio 18 x 12 cm, logo INAIL in alto a sinistra e, in basso a destra, il riquadro con l'indirizzo
   («Gent.mi Nome Cognome / via / comune CAP - regione»).
 - Biglietto: foglio 11,4 x 16,2 cm, come nel tuo Word: la foto della palla (piccola, in basso a destra, girata di 90°, si
   cambia quando vuoi) e a sinistra una lunga striscia con gli auguri, scritti anch'essi girati di 90°. Il biglietto si
   stampa e si gira: così la palla sta in alto a destra e gli auguri in orizzontale sotto la palla. Il testo si ferma un po'
   prima della fine del bordo (un margine di 0,6 cm da una parte e dall'altra).
 - Ogni persona ha la sua cartella: «Auguri» / «Auguri - Cognome Nome» / «Busta - Cognome Nome.docx» e
   «Biglietto - Cognome Nome.docx».

I destinatari e le impostazioni stanno in un file a parte (cartella dei dati del programma › auguri), NON nel database:
per questo non entrano nel file di scambio con il telefono. Tutte le misure sono in centesimi di centimetro (numeri
interi), così il Word esce sempre uguale.

Qui non c'è nessuna finestra: si può provare anche senza tkinter.
"""
import io
import json
import os
import re
import struct
import unicodedata
import uuid
import zipfile

import assenze as A
import auguri_logo as L

NOME_CARTELLA = "Auguri"
PREFISSO_CARTELLA = "Auguri - "
NOME_FILE_DATI = "auguri.json"
NOME_FOTO = "foto_davanti.jpg"
NOME_LOGO = "logo_busta.png"

BORDO_SI, BORDO_NO = "Sì", "No"
INTEST_BASE = "Gent.mi"
TESTO_BASE = "BUON NATALE"
FONT_AUGURI = "Calibri"
FONT_INDIRIZZO = "Times New Roman"
CORPO_BASE = 12                    # grandezza del carattere degli auguri (pt): si può cambiare; si riduce da solo se il testo è lungo
CORPO_MIN, CORPO_MAX = 8, 40
MARGINE_FINE = 60                  # il testo degli auguri si ferma 0,6 cm prima della fine del bordo (da una parte e dall'altra)
ALLINEA_INIZIO = "Come nella tua prova (all'inizio)"
ALLINEA_CENTRO = "Al centro"
ALLINEA = [ALLINEA_INIZIO, ALLINEA_CENTRO]
MAX_TESTO = 800

# ------------------------------------------------------------------------------------------------
# Le misure (centesimi di cm): sono quelle del tuo file Word, lette dalle finestre «Layout» e «Imposta pagina»
# ------------------------------------------------------------------------------------------------
MISURE = [  # (chiave, etichetta, valore di partenza, minimo)
    ("busta_l", "Busta: larghezza del foglio", 1800, 500), ("busta_a", "Busta: altezza del foglio", 1200, 500),
    ("logo_x", "Logo: distanza dal bordo sinistro", 247, 0), ("logo_y", "Logo: distanza dal bordo in alto", 276, 0),
    ("logo_l", "Logo: larghezza", 360, 100),
    ("ind_x", "Indirizzo: distanza dal bordo sinistro", 737, 0), ("ind_y", "Indirizzo: distanza dal bordo in alto", 698, 0),
    ("ind_l", "Indirizzo: larghezza del riquadro", 857, 200), ("ind_a", "Indirizzo: altezza del riquadro", 297, 100),
    ("bigl_l", "Biglietto: larghezza del foglio", 1140, 500), ("bigl_a", "Biglietto: altezza del foglio", 1620, 500),
    ("foto_x", "Foto: distanza dal bordo sinistro", 522, 0), ("foto_y", "Foto: distanza dal bordo in alto", 815, 0),
    ("foto_l", "Foto: larghezza (come appare sul foglio)", 449, 100), ("foto_a", "Foto: altezza (come appare sul foglio)", 674, 100),
    ("aug_x", "Auguri: distanza dal bordo sinistro", 51, 0), ("aug_y", "Auguri: distanza dal bordo in alto", 156, 0),
    ("aug_l", "Auguri: larghezza della striscia", 430, 150), ("aug_a", "Auguri: lunghezza della striscia", 1307, 150),
]
MISURE_BASE = {k: v for k, _l, v, _m in MISURE}
MARGINE = 567            # 1 cm di margine del foglio (le cose si posizionano rispetto al foglio, non al margine)
MAX_CM = 3000


class AuguriError(Exception):
    """Un problema da dire a chi usa il programma, già scritto in italiano semplice."""


def cm_centi(testo, predefinito, minimo=0):
    """«4,49» o «4.49 cm» -> 449. Se non si capisce, o è fuori misura, torna il valore di partenza.
    Si tengono 2 decimali (senza arrotondare)."""
    m = re.match(r"^\s*(\d{1,2})(?:[.,](\d*))?\s*(?:cm)?\s*$", str(testo if testo is not None else ""), re.I)
    if not m:
        return predefinito
    v = int(m.group(1)) * 100 + int(((m.group(2) or "") + "00")[:2])
    return v if minimo <= v <= MAX_CM and (v > 0 or minimo == 0) else predefinito


def centi_cm(v):
    """449 -> «4,49»; 1800 -> «18»; 1140 -> «11,4»."""
    s = "%d,%02d" % (v // 100, v % 100)
    return s.rstrip("0").rstrip(",")


def misure(imp):
    """Le misure da usare: quelle scritte nelle impostazioni (in cm), dove mancano o sono sbagliate quelle di partenza."""
    scritte = (imp or {}).get("misure") or {}
    return {k: cm_centi(scritte.get(k), v, mn) for k, _l, v, mn in MISURE}


def tw(c):
    """centesimi di cm -> ventesimi di punto (twip)."""
    return (c * 1440 + 127) // 254


def emu(c):
    return c * 3600


# ------------------------------------------------------------------------------------------------
# Nomi di cartelle e file
# ------------------------------------------------------------------------------------------------
def _pulito(t):
    t = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", str(t or ""))
    return " ".join(t.split()).strip(" .")


def nome_persona(d):
    """«Rossi Mario» (cognome e nome, come nelle liste): va nel nome della cartella e dei file."""
    n = _pulito(" ".join(x for x in [(d or {}).get("cognome"), (d or {}).get("nome")] if x and str(x).strip()))[:60].strip(" .")
    return n or "Senza nome"


def nome_cartella_persona(d):
    return PREFISSO_CARTELLA + nome_persona(d)


def nome_busta(d):
    return "Busta - %s.docx" % nome_persona(d)


def nome_biglietto(d):
    return "Biglietto - %s.docx" % nome_persona(d)


def radice_auguri(base):
    """La cartella «Auguri»: dentro la cartella scelta (se hai scelto proprio quella, non ne faccio un'altra dentro)."""
    base = (base or "").strip()
    if not base:
        return ""
    return base if os.path.basename(os.path.normpath(base)).lower() == NOME_CARTELLA.lower() else os.path.join(base, NOME_CARTELLA)


def cartella_persona(base, d):
    r = radice_auguri(base)
    if not r:
        raise AuguriError("Non so ancora dove salvare gli auguri: scegli la cartella.")
    return os.path.join(r, nome_cartella_persona(d))


# ------------------------------------------------------------------------------------------------
# Il testo dell'indirizzo e degli auguri
# ------------------------------------------------------------------------------------------------
def _riga(t, n=120):
    return " ".join(str("" if t is None else t).split())[:n]


def righe_indirizzo(d):
    """Le righe del riquadro: «Gent.mi Mario Rossi», «via…», «Firenze 50123 - Toscana». Le parti vuote si saltano."""
    d = d or {}
    nome = " ".join(x for x in [_riga(d.get("nome")), _riga(d.get("cognome"))] if x)
    prima = " ".join(x for x in [_riga(d.get("intest") if d.get("intest") is not None else INTEST_BASE), nome] if x)
    terza = " ".join(x for x in [_riga(d.get("comune")), _riga(d.get("cap"), 10)] if x)
    reg = _riga(d.get("provincia"))
    if reg:
        terza = (terza + " - " + reg) if terza else reg
    return [r for r in [prima, _riga(d.get("via")), terza] if r]


def testo_auguri(d, imp):
    """Gli auguri di questa persona; se non ne ha di suoi, quelli di partenza delle impostazioni."""
    t = str((d or {}).get("testo") or "").strip()
    if not t:
        t = str((imp or {}).get("testo") if (imp or {}).get("testo") is not None else TESTO_BASE).strip()
    t = t.replace("\r\n", "\n").replace("\r", "\n")
    righe = [_riga(r, 200) for r in t.split("\n")]
    while righe and not righe[-1]:
        righe.pop()
    while righe and not righe[0]:
        righe.pop(0)
    return righe


def mezzi_punti(righe, lunga, stretta, massimo=CORPO_BASE * 2):
    """Grandezza del carattere (in mezzi punti: 24 = 12 pt) più grande, fino a «massimo», con cui il testo sta nel riquadro.
    Il testo è girato di 90°: «lunga» è lo spazio utile lungo cui corrono le righe e «stretta» quello su cui si impilano
    (in centesimi di cm). Si stima quante righe escono (un carattere è largo circa mezzo corpo) e quanto spazio prendono."""
    lunga_pt = max(1, lunga * 72 // 254)
    stretta_pt = max(1, stretta * 72 // 254)
    for mezzi in range(max(CORPO_MIN * 2, massimo), CORPO_MIN * 2 - 1, -2):
        corpo = mezzi / 2.0
        per_riga = max(1, int(lunga_pt / (corpo * 0.5)))
        n = sum(max(1, -(-len(r) // per_riga)) for r in righe) or 1
        if n * corpo * 1.25 <= stretta_pt:
            return mezzi
    return CORPO_MIN * 2


def corpo_auguri(imp):
    """La grandezza (pt) scelta nelle impostazioni, o quella di partenza."""
    try:
        v = int(str((imp or {}).get("corpo") or "").strip())
    except ValueError:
        return CORPO_BASE
    return v if CORPO_MIN <= v <= CORPO_MAX else CORPO_BASE


# ------------------------------------------------------------------------------------------------
# Immagini: misure dai primi byte del file
# ------------------------------------------------------------------------------------------------
def dim_immagine(b):
    """(larghezza, altezza, estensione) di un PNG o di un JPEG."""
    if len(b) >= 24 and b[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", b[16:24])
        if w > 0 and h > 0:
            return w, h, "png"
    if len(b) > 4 and b[0] == 0xFF and b[1] == 0xD8:
        i = 2
        while i + 9 < len(b):
            if b[i] != 0xFF:
                i += 1
                continue
            m = b[i + 1]
            if m == 0xFF:
                i += 1
                continue
            if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7:
                i += 2
                continue
            ln = struct.unpack(">H", b[i + 2:i + 4])[0]
            if 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
                h, w = struct.unpack(">HH", b[i + 5:i + 9])
                if w > 0 and h > 0:
                    return w, h, "jpg"
                break
            i += 2 + ln
    raise AuguriError("Questa non sembra una foto valida (serve un file JPG o PNG): scegline un'altra.")


def ritaglio(w, h, fw, fh):
    """Come tagliare la foto per riempire la cornice (fw x fh) senza deformarla: (sinistra, alto, destra, basso) in
    centomillesimi, come li vuole Word. Solo numeri interi."""
    if w * fh > h * fw:                                  # foto più larga della cornice: si tagliano i lati
        t = ((w * fh - h * fw) * 100000) // (2 * w * fh)
        return t, 0, t, 0
    t = ((h * fw - w * fh) * 100000) // (2 * h * fw)     # più alta: si tagliano sopra e sotto
    return 0, t, 0, t


def prepara_foto(raw, lato_max=1800, max_byte=450000):
    """La foto scelta, pronta da tenere nel programma: orientata giusta, senza trasparenza, JPG non più grande di
    lato_max pixel e di max_byte byte. -> byte di un JPEG."""
    try:
        from PIL import Image, ImageOps
        im = Image.open(io.BytesIO(raw))
        im.load()
    except Exception:
        raise AuguriError("Non riesco ad aprire questa foto: scegli un file JPG o PNG.")
    try:
        im = ImageOps.exif_transpose(im)
    except Exception:
        pass
    if im.mode != "RGB":
        im = im.convert("RGBA")
        fondo = Image.new("RGBA", im.size, (255, 255, 255, 255))
        fondo.alpha_composite(im)
        im = fondo.convert("RGB")
    im.thumbnail((lato_max, lato_max))
    q = 92
    while True:
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q, optimize=True)
        if buf.tell() <= max_byte or q <= 55:
            return buf.getvalue()
        q -= 6


def foto_per_cornice(raw, fw, fh):
    """Se la foto è per il lato lungo opposto a quello della cornice (per esempio foto orizzontale e cornice in
    piedi: nel tuo Word la ruoti di 90°), la gira di 90° in senso orario. -> (byte, larghezza, altezza, estensione)"""
    w, h, est = dim_immagine(raw)
    if (w > h) == (fw > fh) or w == h or fw == fh:
        return raw, w, h, est
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(raw))
        im.load()
        im = im.transpose(Image.ROTATE_270)              # 90° in senso orario
        buf = io.BytesIO()
        if est == "png":
            im.save(buf, "PNG")
        else:
            im.convert("RGB").save(buf, "JPEG", quality=92)
        return buf.getvalue(), h, w, est
    except Exception:
        raise AuguriError("Non riesco a girare la foto: scegli un file JPG o PNG.")


# ------------------------------------------------------------------------------------------------
# Il file Word
# ------------------------------------------------------------------------------------------------
NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"')
FONT = "Times New Roman"
RIF_IMMAGINE = "rId2"


def _esc(t):
    return str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _run(testo, mezzi, font):
    return ('<w:r><w:rPr><w:rFonts w:ascii="%s" w:hAnsi="%s" w:cs="%s"/><w:sz w:val="%d"/><w:szCs w:val="%d"/></w:rPr>'
            '<w:t xml:space="preserve">%s</w:t></w:r>' % (font, font, font, mezzi, mezzi, _esc(testo)))


def _par(testo, mezzi, allinea, font=FONT_INDIRIZZO, rientro=170, prima=0):
    """Un paragrafo del riquadro (riga vuota = paragrafo vuoto alto come il testo). rientro = distanza del testo dai due
    bordi (ventesimi di punto); prima = spazio sopra."""
    pr = ('<w:pPr><w:spacing w:before="%d" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="%d" w:right="%d"/>%s'
          '<w:rPr><w:sz w:val="%d"/></w:rPr></w:pPr>' % (prima, rientro, rientro, '<w:jc w:val="%s"/>' % allinea if allinea != "left" else "", mezzi))
    return "<w:p>%s%s</w:p>" % (pr, _run(testo, mezzi, font) if testo else "")


def _bordi(si):
    v = "single" if si else "nil"
    return "<w:tblBorders>%s</w:tblBorders>" % "".join(
        '<w:%s w:val="%s" w:sz="8" w:space="0" w:color="000000"/>' % (l, v) for l in ("top", "left", "bottom", "right"))


def _riquadro(x, y, l, a, paragrafi, bordo, girato=False, alto=False):
    """Un riquadro fisso sul foglio (una tabella di una cella, posizionata rispetto al foglio): testo in mezzo.
    girato=True: il testo è scritto girato di 90° in senso orario (le righe vanno dall'alto in basso); l'altezza del riquadro
    è allora fissa (così il testo va a capo dove finisce il riquadro). alto=True: il testo sta contro il lato di partenza."""
    W, H = tw(l), tw(a)
    return ('<w:tbl><w:tblPr><w:tblpPr w:leftFromText="0" w:rightFromText="0" w:topFromText="0" w:bottomFromText="0" '
            'w:vertAnchor="page" w:horzAnchor="page" w:tblpX="%d" w:tblpY="%d"/><w:tblOverlap w:val="never"/>'
            '<w:tblW w:w="%d" w:type="dxa"/>%s<w:tblLayout w:type="fixed"/>'
            '<w:tblCellMar><w:top w:w="57" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="57" w:type="dxa"/>'
            '<w:right w:w="0" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000"/></w:tblPr>'
            '<w:tblGrid><w:gridCol w:w="%d"/></w:tblGrid><w:tr><w:trPr><w:trHeight w:val="%d" w:hRule="%s"/></w:trPr>'
            '<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/>%s<w:vAlign w:val="%s"/></w:tcPr>%s</w:tc></w:tr></w:tbl>'
            % (tw(x), tw(y), W, _bordi(bordo), W, H, "exact" if girato else "atLeast", W, '<w:textDirection w:val="tbRl"/>' if girato else "",
               "top" if alto else "center", "".join(paragrafi)))


def _immagine(x, y, l, a, taglio, nome, id_):
    """Immagine fissa sul foglio (non si sposta con il testo), tagliata a misura senza deformarla."""
    ns_a = "http://schemas.openxmlformats.org/drawingml/2006/main"
    sl, st, sr, sb = taglio
    ritaglio_xml = '<a:srcRect l="%d" t="%d" r="%d" b="%d"/>' % (sl, st, sr, sb) if (sl or st or sr or sb) else ""
    cx, cy = emu(l), emu(a)
    return ('<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="%d" behindDoc="0" '
            'locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>'
            '<wp:positionH relativeFrom="page"><wp:posOffset>%d</wp:posOffset></wp:positionH>'
            '<wp:positionV relativeFrom="page"><wp:posOffset>%d</wp:posOffset></wp:positionV>'
            '<wp:extent cx="%d" cy="%d"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>'
            '<wp:docPr id="%d" name="%s" descr="%s"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="%s" noChangeAspect="1"/>'
            '</wp:cNvGraphicFramePr><a:graphic xmlns:a="%s"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="%s"/>'
            '<pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="%s"/>%s<a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="%d" cy="%d"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
            '</pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>'
            % (251658240 + id_, emu(x), emu(y), cx, cy, id_, nome, nome, ns_a, ns_a, nome, RIF_IMMAGINE, ritaglio_xml, cx, cy))


def _vuoto(extra=""):
    """Paragrafo piccolissimo (ci si appoggiano le immagini e i riquadri; non deve mai far andare il foglio a pagina nuova)."""
    return ('<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr>%s</w:p>'
            % extra)


def _sezione(l, a):
    W, H = tw(l), tw(a)
    return ('<w:sectPr><w:pgSz w:w="%d" w:h="%d"%s/><w:pgMar w:top="%d" w:right="%d" w:bottom="%d" w:left="%d" w:header="0" '
            'w:footer="0" w:gutter="0"/></w:sectPr>' % (W, H, ' w:orient="landscape"' if W > H else "", MARGINE, MARGINE, MARGINE, MARGINE))


def _documento(corpo, l, a):
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document %s><w:body>%s%s</w:body></w:document>'
            % (NS, corpo, _sezione(l, a)))


STILI = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
         '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>'
         '<w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s" w:cs="%s"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="it-IT"/>'
         '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault>'
         '</w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
         '</w:styles>' % (FONT, FONT, FONT, FONT))


# Senza questo Word apre il file in «modalità compatibilità» (e sposta un po' le tabelle): così si apre come un file nuovo
IMPOSTAZIONI = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
                '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:compat>'
                '<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>'
                '</w:compat></w:settings>')


def _pacchetto(documento, immagine, est):
    tipi = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
            '<Default Extension="jpg" ContentType="image/jpeg"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
            '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
            '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            '</Relationships>')
    rels_doc = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
                '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
                '<Relationship Id="%s" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/immagine.%s"/>'
                '</Relationships>' % (RIF_IMMAGINE, est))
    return A.scrivi_zip([("[Content_Types].xml", tipi.encode("utf-8")), ("_rels/.rels", rels.encode("utf-8")),
                         ("word/document.xml", documento.encode("utf-8")), ("word/_rels/document.xml.rels", rels_doc.encode("utf-8")),
                         ("word/styles.xml", STILI.encode("utf-8")), ("word/settings.xml", IMPOSTAZIONI.encode("utf-8")),
                         ("word/media/immagine." + est, immagine)])


def crea_busta(d, imp=None, logo=None):
    """La busta (foglio 18 x 12 cm): logo in alto a sinistra e riquadro con l'indirizzo. -> byte del file .docx"""
    m = misure(imp)
    righe = righe_indirizzo(d)
    if not any(_riga((d or {}).get(k)) for k in ("nome", "cognome", "via", "comune", "cap", "provincia")):
        raise AuguriError("Manca l'indirizzo del destinatario: scrivi almeno il nome e la via.")
    logo = logo or L.logo_png()
    lw, lh, est = dim_immagine(logo)
    alt_logo = max(1, (m["logo_l"] * lh + lw // 2) // lw)
    corpo = (_vuoto(_immagine(m["logo_x"], m["logo_y"], m["logo_l"], alt_logo, (0, 0, 0, 0), "Logo", 1))
             + _riquadro(m["ind_x"], m["ind_y"], m["ind_l"], m["ind_a"], [_par(r, 24, "left") for r in righe], True)
             + _vuoto())
    return _pacchetto(_documento(corpo, m["busta_l"], m["busta_a"]), logo, est)


def crea_biglietto(d, imp=None, foto=None):
    """Il biglietto (foglio 11,4 x 16,2 cm, come nel tuo Word): la foto piccola, girata di 90°, in basso a destra e a sinistra una
    lunga striscia con gli auguri, scritti girati di 90°. Si stampa e si gira il foglio: la palla sta in alto a destra e gli auguri,
    in orizzontale, sotto la palla. Il testo si ferma 0,6 cm prima della fine del bordo."""
    imp = imp or {}
    m = misure(imp)
    if not foto:
        raise AuguriError("Manca la foto del davanti: scegli la foto nelle impostazioni degli auguri.")
    righe = testo_auguri(d, imp)
    foto, w, h, est = foto_per_cornice(foto, m["foto_l"], m["foto_a"])
    corpo = _vuoto(_immagine(m["foto_x"], m["foto_y"], m["foto_l"], m["foto_a"], ritaglio(w, h, m["foto_l"], m["foto_a"]), "Foto del davanti", 1))
    mezzi = mezzi_punti(righe, m["aug_a"] - 2 * MARGINE_FINE, m["aug_l"] - 60, corpo_auguri(imp) * 2)
    inizio = imp.get("allinea") != ALLINEA_CENTRO
    rientro = tw(MARGINE_FINE)
    par = [_par(r, mezzi, "left" if inizio else "center", FONT_AUGURI, rientro, 120 if (inizio and i == 0) else 0) for i, r in enumerate(righe)]
    par = par or [_par("", mezzi, "center", FONT_AUGURI, rientro)]
    corpo += _riquadro(m["aug_x"], m["aug_y"], m["aug_l"], m["aug_a"], par, imp.get("bordo") != BORDO_NO, girato=True, alto=inizio) + _vuoto()
    return _pacchetto(_documento(corpo, m["bigl_l"], m["bigl_a"]), foto, est)


# ------------------------------------------------------------------------------------------------
# I dati: un file a parte (cartella dei dati › auguri), non il database: non va nel file di scambio col telefono
# ------------------------------------------------------------------------------------------------
def cartella_dati(dati):
    return os.path.join(dati, "auguri")


def _vuoti_dati():
    return {"versione": 1, "impostazioni": {"testo": TESTO_BASE, "bordo": BORDO_SI, "corpo": str(CORPO_BASE), "allinea": ALLINEA_INIZIO, "misure": {}},
            "destinatari": []}


def pulisci_destinatario(d):
    d = d if isinstance(d, dict) else {}
    out = {"id": _riga(d.get("id"), 40) or uuid.uuid4().hex[:12],
           "intest": _riga(d.get("intest") if d.get("intest") is not None else INTEST_BASE, 30),
           "cognome": _riga(d.get("cognome"), 60), "nome": _riga(d.get("nome"), 60),
           "via": _riga(d.get("via"), 100), "cap": _riga(d.get("cap"), 10), "comune": _riga(d.get("comune"), 60),
           "provincia": _riga(d.get("provincia"), 40)}
    t = str(d.get("testo") or "").replace("\r\n", "\n").replace("\r", "\n")
    out["testo"] = "\n".join(_riga(r, 200) for r in t.split("\n")).strip()[:MAX_TESTO]
    return out


def pulisci_impostazioni(imp):
    imp = imp if isinstance(imp, dict) else {}
    t = imp.get("testo")
    t = TESTO_BASE if t is None else "\n".join(_riga(r, 200) for r in str(t).replace("\r\n", "\n").replace("\r", "\n").split("\n")).strip()[:MAX_TESTO]
    scritte = imp.get("misure") if isinstance(imp.get("misure"), dict) else {}
    mis = {}
    for k, _l, v, mn in MISURE:
        s = _riga(scritte.get(k), 12)
        if s and cm_centi(s, None, mn) is not None:
            mis[k] = s
    return {"testo": t, "bordo": BORDO_NO if imp.get("bordo") == BORDO_NO else BORDO_SI, "corpo": str(corpo_auguri(imp)),
            "allinea": ALLINEA_CENTRO if imp.get("allinea") == ALLINEA_CENTRO else ALLINEA_INIZIO, "misure": mis}


def _senza_accenti(t):
    return "".join(c for c in unicodedata.normalize("NFKD", str(t or "")) if not unicodedata.combining(c)).casefold()


def chiave_ordine(d):
    """Ordine alfabetico per COGNOME e poi per nome (le lettere accentate valgono come le altre: Álvarez sta tra le A)."""
    return (_senza_accenti(d.get("cognome")), _senza_accenti(d.get("nome")))


def leggi(dati):
    """-> {"impostazioni": …, "destinatari": […ordinati per cognome…]}. Se il file manca o è rovinato, parte da zero."""
    p = os.path.join(cartella_dati(dati), NOME_FILE_DATI)
    try:
        with open(p, encoding="utf-8") as fh:
            j = json.load(fh)
    except (OSError, ValueError):
        j = _vuoti_dati()
    if not isinstance(j, dict):
        j = _vuoti_dati()
    dest = [pulisci_destinatario(x) for x in (j.get("destinatari") or []) if isinstance(x, dict)]
    dest.sort(key=chiave_ordine)
    return {"impostazioni": pulisci_impostazioni(j.get("impostazioni")), "destinatari": dest}


def scrivi(dati, info):
    """Salva (prima in un file provvisorio, poi lo rimette a posto: se salta la corrente non si rovina niente)."""
    c = cartella_dati(dati)
    os.makedirs(c, exist_ok=True)
    out = {"versione": 1, "impostazioni": pulisci_impostazioni(info.get("impostazioni")),
           "destinatari": sorted([pulisci_destinatario(x) for x in info.get("destinatari", [])], key=chiave_ordine)}
    p = os.path.join(c, NOME_FILE_DATI)
    prov = p + ".tmp"
    with open(prov, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    os.replace(prov, p)
    return out


def _file_dati(dati, nome):
    return os.path.join(cartella_dati(dati), nome)


def leggi_file(dati, nome):
    try:
        with open(_file_dati(dati, nome), "rb") as fh:
            return fh.read()
    except OSError:
        return None


def salva_file(dati, nome, contenuto):
    os.makedirs(cartella_dati(dati), exist_ok=True)
    with open(_file_dati(dati, nome), "wb") as fh:
        fh.write(contenuto)


def togli_file(dati, nome):
    try:
        os.remove(_file_dati(dati, nome))
    except OSError:
        pass


def foto_davanti(dati):
    return leggi_file(dati, NOME_FOTO)


def logo_busta(dati):
    """Il logo scelto da te se c'è, se no quello di partenza."""
    return leggi_file(dati, NOME_LOGO) or L.logo_png()


# ------------------------------------------------------------------------------------------------
# Scrivere i file di una persona nella sua cartella
# ------------------------------------------------------------------------------------------------
def crea_per_persona(base, d, imp, foto, logo=None, sostituisci=False):
    """Crea (se non ci sono) «Auguri / Auguri - Cognome Nome» e ci scrive busta e biglietto.
    Se i file ci sono già: li sostituisce (sostituisci=True) o salva i nuovi come «… (2)».
    -> (cartella, [percorsi dei file scritti])"""
    cart = cartella_persona(base, d)
    contenuti = [(nome_busta(d), crea_busta(d, imp, logo)), (nome_biglietto(d), crea_biglietto(d, imp, foto))]
    os.makedirs(cart, exist_ok=True)
    scritti = []
    for nome, byt in contenuti:
        p = os.path.join(cart, nome) if sostituisci else A.percorso_libero(cart, nome)
        with open(p, "wb") as fh:
            fh.write(byt)
        scritti.append(p)
    return cart, scritti


def esistono(base, d):
    """I file di questa persona che ci sono già nella sua cartella."""
    try:
        cart = cartella_persona(base, d)
    except AuguriError:
        return []
    return [n for n in (nome_busta(d), nome_biglietto(d)) if os.path.exists(os.path.join(cart, n))]
