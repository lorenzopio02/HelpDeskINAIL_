# -*- coding: utf-8 -*-
"""
Modulo Word «Ferie e permessi» (il tuo file Modulo_Assenza_1): compila il file ORIGINALE senza cambiare niente
tranne i campi che scrivi tu, e in fondo aggiunge la casella con la tua firma.

Come funziona: il tuo file Word è dentro il programma (assenze_modello.py, copiato dall'originale). Si cambia
soltanto il testo dei campi (nome, telefono, caselle ☐ → ☒, date, ore, note, sostituto) e si aggiunge una tabella
con la firma dopo l'ultima. Tutte le altre parti del file (stili, margini, carattere, colori, proprietà) restano
uguali, byte per byte. Lo stesso identico codice è in docs/assenze.js (telefono): il test
v3/parity_assenze.py controlla che i due file Word che ne escono siano uguali.

Qui non c'è nessuna finestra: si può provare anche senza tkinter.
"""
import io
import os
import re
import struct
import zipfile

import registri as R
import assenze_modello as MODELLO

MESI_IT = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre",
           "Novembre", "Dicembre"]
NOME_BASE = "Modulistica Ferie - Permessi"
FIRMA_MAX_W = 1620000           # la firma sul foglio sta in una casella di 4,5 cm x 1,5 cm (misure in EMU)
FIRMA_MAX_H = 540000
FIRMA_RIF = "rId100"
FIRMA_FILE = "word/media/firma.png"
UND_DATA = "____/____/________"
NBSP = "\xa0"


class AssenzaError(Exception):
    """Un problema da dire a chi usa il programma, già scritto in italiano semplice."""


# ------------------------------------------------------------------------------------------------
# Nome del file: «Modulistica Ferie - Permessi_<Mese>_<Cognome>_<Nome>_Inail<Città>.docx»
# ------------------------------------------------------------------------------------------------
def _pezzo(t, unisci):
    s = re.sub(r'[\\/:*?"<>|]', "", R.una_riga(t, 80))
    return unisci.join(s.split())


def nome_file(dal, cognome, nome, sede):
    """Il mese è quello del primo giorno di assenza (dal). «Lorenzo Pio» diventa Lorenzo_Pio, «Firenze» InailFirenze."""
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", dal or "")
    if not m or not 1 <= int(m.group(2)) <= 12:
        raise AssenzaError("Manca la data del primo giorno: dal mese di quella data prende il nome il file.")
    parti = [NOME_BASE, MESI_IT[int(m.group(2)) - 1], _pezzo(cognome, "_"), _pezzo(nome, "_"), "Inail" + _pezzo(sede, "")]
    return "_".join(p for p in parti if p) + ".docx"


# ------------------------------------------------------------------------------------------------
# Dove va il file: «Modulo Permessi» / Ferie, Permessi o Malattia / «2026-12 DICEMBRE» / il file Word
# (la cartella di partenza la scegli la prima volta; poi il programma ci mette ogni modulo da solo)
# ------------------------------------------------------------------------------------------------
COP_ENTRAMBI = "Service Desk e risorsa sostitutiva"      # tutte e due le caselle segnate (è la scelta di partenza)
NOME_CARTELLA = "Modulo Permessi"
CARTELLA_RIEPILOGO = "Riepilogo annuale"                 # dentro «Modulo Permessi»: i PDF dell'anno (si crea quando serve)
SOTTOCARTELLE = ("Ferie", "Permessi", "Malattia")
# «Visita medica» e «Altro» sono permessi; «Malattia» ha la sua cartella
SOTTO_DI_TIPO = {"Ferie": "Ferie", "Permesso": "Permessi", "Malattia": "Malattia", "Visita medica": "Permessi", "Altro": "Permessi"}
MESI_MAIUSC = [m.upper() for m in MESI_IT]


def sottocartella_tipo(tipo):
    """«Ferie» → Ferie, «Permesso» (e visita medica, altro) → Permessi, «Malattia» → Malattia."""
    return SOTTO_DI_TIPO.get(tipo or "", "Permessi")


def sottocartella_mese(dal):
    """«2026-12 DICEMBRE» (come le cartelle delle presenze): il mese è quello del primo giorno di assenza."""
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", dal or "")
    if not m or not 1 <= int(m.group(2)) <= 12:
        raise AssenzaError("Manca la data del primo giorno: da quella data si sceglie la cartella del mese.")
    return "%s-%s %s" % (m.group(1), m.group(2), MESI_MAIUSC[int(m.group(2)) - 1])


def radice_moduli(base):
    """La cartella «Modulo Permessi»: dentro la cartella scelta (se hai scelto proprio quella, non ne faccio un'altra dentro)."""
    base = (base or "").strip()
    if not base:
        return ""
    return base if os.path.basename(os.path.normpath(base)).lower() == NOME_CARTELLA.lower() else os.path.join(base, NOME_CARTELLA)


def cartella_modulo(base, tipo, dal):
    """Dove va il modulo di quella richiesta: Modulo Permessi / Ferie|Permessi|Malattia / mese."""
    r = radice_moduli(base)
    if not r:
        raise AssenzaError("Non so ancora dove salvare i moduli: scegli la cartella.")
    return os.path.join(r, sottocartella_tipo(tipo), sottocartella_mese(dal))


def prepara_cartelle(base):
    """La prima volta: «Modulo Permessi» con dentro Ferie, Permessi e Malattia (le cartelle dei mesi si fanno quando servono)."""
    r = radice_moduli(base)
    for s in SOTTOCARTELLE:
        os.makedirs(os.path.join(r, s), exist_ok=True)
    return r


def percorso_libero(cartella, nome, esiste=os.path.exists):
    """Se un file con quel nome c'è già: «… (2).docx», «… (3).docx»."""
    p = os.path.join(cartella, nome)
    if not esiste(p):
        return p
    rad, est = os.path.splitext(nome)
    n = 2
    while esiste(os.path.join(cartella, "%s (%d)%s" % (rad, n, est))):
        n += 1
    return os.path.join(cartella, "%s (%d)%s" % (rad, n, est))



# ------------------------------------------------------------------------------------------------
# La crocetta ☒ con un carattere sicuro: nel modello la casella ☐ non ha un carattere suo (lo sceglie Word),
# e in alcuni Word al posto della ☒ compariva un «?». Alle crocette che segna il programma si dà il carattere
# «Segoe UI Symbol» (c'è in ogni Windows): si vede uguale, ma non dipende più dalla scelta di Word.
# ------------------------------------------------------------------------------------------------
FONT_SIMBOLI = "Segoe UI Symbol"
_RUN_CROCE = re.compile(r'<w:r((?: [^>]*)?)>(<w:rPr>(?:(?!</w:rPr>).)*</w:rPr>)?(<w:br/>)?<w:t((?: [^>]*)?)>([^<]*\u2612[^<]*)</w:t></w:r>', re.S)


def _rpr_simboli(rpr):
    f = '<w:rFonts w:ascii="{0}" w:eastAsia="{0}" w:hAnsi="{0}" w:cs="{0}"/>'.format(FONT_SIMBOLI)
    if not rpr:
        return "<w:rPr>" + f + "</w:rPr>"
    rpr = re.sub(r"<w:rFonts [^>]*/>", "", rpr)
    m = re.match(r"<w:rPr>(<w:rStyle [^>]*/>)?", rpr)
    return rpr[:m.end()] + f + rpr[m.end():]


def _spezza_croci(m):
    attrs, rpr, br, _tattrs, testo = m.groups()
    rpr = rpr or ""
    out = []
    if br:                                              # l'«a capo» resta com'era, in un pezzo suo
        out.append("<w:r%s>%s<w:br/></w:r>" % (attrs, rpr))
    for i, pezzo in enumerate(testo.split("\u2612")):
        if i:
            out.append("<w:r%s>%s<w:t>\u2612</w:t></w:r>" % (attrs, _rpr_simboli(rpr)))
        if pezzo:
            out.append('<w:r%s>%s<w:t xml:space="preserve">%s</w:t></w:r>' % (attrs, rpr, pezzo))
    return "".join(out)


def croci_sicure(xml):
    """Ogni ☒ in un pezzo di testo suo, con il carattere «Segoe UI Symbol»; il resto del testo e dell'aspetto non cambia."""
    return _RUN_CROCE.sub(_spezza_croci, xml)

# ------------------------------------------------------------------------------------------------
# Il testo dei campi dentro il file Word
# ------------------------------------------------------------------------------------------------
def _x(t):
    return str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _par(xml, pid, fn):
    """Applica fn al paragrafo con quel numero (w14:paraId) e rimette il risultato al suo posto."""
    m = re.search(r'<w:p w14:paraId="%s"[^>]*>.*?</w:p>' % pid, xml, re.S)
    if not m:
        raise AssenzaError("Il modello del modulo Word non è quello previsto (manca il paragrafo %s)." % pid)
    return xml[:m.start()] + fn(m.group(0)) + xml[m.end():]


def _una(par, vecchio, nuovo):
    """Cambia un pezzo di testo che nel modello c'è una volta sola."""
    if par.count(vecchio) != 1:
        raise AssenzaError("Il modello del modulo Word non è quello previsto (non trovo «%s»)." % vecchio[:40])
    return par.replace(vecchio, nuovo)


def _sigla_png(png):
    """(larghezza, altezza) in pixel di un PNG."""
    if len(png) < 24 or png[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssenzaError("La firma non è un'immagine PNG valida: scegli di nuovo l'immagine della firma.")
    return struct.unpack(">II", png[16:24])


def misure_firma(w, h):
    """Misure (EMU) con cui la firma entra nella casella senza deformarsi."""
    if w <= 0 or h <= 0:
        raise AssenzaError("La firma non è un'immagine valida: scegli di nuovo l'immagine della firma.")
    if w * FIRMA_MAX_H >= h * FIRMA_MAX_W:
        return FIRMA_MAX_W, h * FIRMA_MAX_W // w
    return w * FIRMA_MAX_H // h, FIRMA_MAX_H


# ------------------------------------------------------------------------------------------------
# Le tabelle del modulo: tutte della stessa larghezza, con le stesse due colonne e i bordi tutti neri.
# Nel modello originale le quattro tabelle avevano misure diverse tra loro (una più larga della pagina) e bordi
# misti (azzurri attorno alle etichette, neri altrove): in Word le colonne non erano allineate.
# ------------------------------------------------------------------------------------------------
LARG_TAB = 9638                        # larghezza utile del foglio A4 con i margini del modulo (in ventesimi di punto)
COL_ETICHETTA = 3600                   # colonna di sinistra (le etichette)
COL_VALORE = LARG_TAB - COL_ETICHETTA  # colonna di destra (i dati)
_LATI = ("top", "left", "bottom", "right")


def _bordo(lato):
    return '<w:%s w:val="single" w:sz="8" w:space="0" w:color="000000"/>' % lato


BORDI_CELLA = "<w:tcBorders>" + "".join(_bordo(l) for l in _LATI) + "</w:tcBorders>"
PROPRIETA_TABELLA = ('<w:tblPr><w:tblW w:w="%d" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/><w:tblBorders>%s</w:tblBorders>'
                     '<w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/><w:tblLayout w:type="fixed"/><w:tblCellMar>'
                     '<w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/>'
                     '<w:right w:w="108" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" '
                     'w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>'
                     % (LARG_TAB, "".join(_bordo(l) for l in _LATI + ("insideH", "insideV"))))
GRIGLIA_TABELLA = '<w:tblGrid><w:gridCol w:w="%d"/><w:gridCol w:w="%d"/></w:tblGrid>' % (COL_ETICHETTA, COL_VALORE)
SPAZIO_CELLA = '<w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr>'      # il testo sta in mezzo alla casella
SPAZIO_TITOLO = '<w:pPr><w:spacing w:before="200" w:after="80"/></w:pPr>'    # un po' d'aria tra la tabella e il titolo dopo


def _larghezze_riga(m):
    n = [0]

    def larg(_m):
        w = COL_ETICHETTA if n[0] == 0 else COL_VALORE
        n[0] += 1
        return '<w:tcW w:w="%d" w:type="dxa"/>' % w
    return re.sub(r"<w:tcW [^>]*/>", larg, m.group(0))


def _allinea_una(m):
    t = m.group(0)
    t = re.sub(r"<w:tblPr>.*?</w:tblPr>", lambda _m: PROPRIETA_TABELLA, t, count=1, flags=re.S)
    t = re.sub(r"<w:tblGrid>.*?</w:tblGrid>", lambda _m: GRIGLIA_TABELLA, t, count=1, flags=re.S)
    t = re.sub(r"<w:tr[ >].*?</w:tr>", _larghezze_riga, t, flags=re.S)
    t = re.sub(r"<w:tcBorders>.*?</w:tcBorders>", lambda _m: BORDI_CELLA, t, flags=re.S)
    return re.sub(r"(<w:p(?: [^>]*)?>)(?!<w:pPr>)", lambda _m: _m.group(1) + SPAZIO_CELLA, t)


def allinea_tabelle(xml):
    """Tutte le tabelle del documento (anche quella della firma) con la stessa larghezza, le stesse colonne e i bordi neri."""
    return re.sub(r"<w:tbl>.*?</w:tbl>", _allinea_una, xml, flags=re.S)


def _immagine(cx, cy):
    a = "http://schemas.openxmlformats.org/drawingml/2006/main"
    return ('<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="%d" cy="%d"/>'
            '<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="1" name="Firma" descr="Firma"/>'
            '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="%s" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
            '<a:graphic xmlns:a="%s"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr>'
            '<pic:cNvPr id="0" name="firma.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>'
            '<a:blip r:embed="%s"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr>'
            '<a:xfrm><a:off x="0" y="0"/><a:ext cx="%d" cy="%d"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
            '</pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
            % (cx, cy, a, a, FIRMA_RIF, cx, cy))


def tabella_firma(xml, misure):
    """La casella della firma: una tabella come le altre del modulo (stesse colonne, stessi bordi e colori), con «Firma»
    a sinistra e la tua firma a destra."""
    i = xml.rfind("<w:tbl>")
    j = xml.find("</w:tblGrid>", i)
    if i < 0 or j < 0:
        raise AssenzaError("Il modello del modulo Word non è quello previsto (non trovo le tabelle).")
    testa = xml[i:j + len("</w:tblGrid>")]
    sx = ('<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/>%s<w:shd w:val="clear" w:color="auto" w:fill="D9EAF7"/>'
          '<w:vAlign w:val="center"/></w:tcPr><w:p><w:r><w:rPr><w:b/><w:bCs/></w:rPr><w:t>Firma</w:t></w:r></w:p></w:tc>'
          % (COL_ETICHETTA, BORDI_CELLA))
    cont = ("<w:p>" + _immagine(*misure) + "</w:p>") if misure else "<w:p/>"
    dx = ('<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/>%s<w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/>'
          '<w:vAlign w:val="center"/></w:tcPr>%s</w:tc>' % (COL_VALORE, BORDI_CELLA, cont))
    return testa + '<w:tr><w:trPr><w:trHeight w:val="1000"/></w:trPr>' + sx + dx + "</w:tr></w:tbl>"


def compila_xml(xml, d):
    """Il documento.xml compilato. d: nome_completo, telefono, tipo, altro, dal, al, ora_da, ora_a, copertura,
    altra_mod, sostituto, note e misure (EMU della firma, o None se non c'è l'immagine)."""
    # 2. dati della risorsa assente: i due campi tra parentesi quadre sono spezzati in più pezzi di testo
    nome_orig = ('<w:t xml:space="preserve">[Nome e </w:t></w:r><w:proofErr w:type="spellStart"/><w:r w:rsidRPr="00D660BB">'
                 '<w:rPr><w:lang w:val="en-US"/></w:rPr><w:t>cognome</w:t></w:r><w:proofErr w:type="spellEnd"/>'
                 '<w:r w:rsidRPr="00D660BB"><w:rPr><w:lang w:val="en-US"/></w:rPr><w:t>]</w:t>')
    xml = _par(xml, "7542A193", lambda p: _una(p, nome_orig, '<w:t xml:space="preserve">%s</w:t>' % _x(d["nome_completo"])))
    tel_orig = ('<w:t>[</w:t></w:r><w:proofErr w:type="spellStart"/><w:r w:rsidRPr="00D660BB"><w:rPr><w:lang w:val="en-US"/>'
                '</w:rPr><w:t>Numero</w:t></w:r><w:proofErr w:type="spellEnd"/><w:r w:rsidRPr="00D660BB"><w:rPr>'
                '<w:lang w:val="en-US"/></w:rPr><w:t>]</w:t>')
    xml = _par(xml, "18CF3C4B", lambda p: _una(p, tel_orig, '<w:t xml:space="preserve">%s</w:t>' % _x(d["telefono"])))

    # 3. tipologia
    tipo = d["tipo"]

    def f_tipo(p):
        if tipo == "Altro":
            return _una(p, "☐ Altro: " + "_" * 20, "☒ Altro: " + (_x(d["altro"]) if d["altro"] else "_" * 20))
        return _una(p, "☐ " + tipo, "☒ " + tipo)
    xml = _par(xml, "365762CF", f_tipo)

    ora_da, ora_a, dal, al = d["ora_da"], d["ora_a"], d["dal"], d["al"]
    if ora_da and ora_a:                               # assenza parziale: un giorno, dalle ore alle ore
        def f_parz(p):
            p = _una(p, "☐ Giorno: " + UND_DATA, "☒ Giorno: " + R.data_it(dal))
            return _una(p, "dalle ore ________ alle ore ________", "dalle ore %s alle ore %s" % (ora_da, ora_a))
        xml = _par(xml, "56A26741", f_parz)
    else:                                              # assenza totale: un giorno solo oppure dal … al …
        un_giorno = (not al) or al == dal

        def f_tot(p):
            p = _una(p, "☐ Giorno: " + UND_DATA, "☒ Giorno: " + (R.data_it(dal) if un_giorno else UND_DATA))
            if not un_giorno:
                p = _una(p, "dal %s al %s" % (UND_DATA, UND_DATA), "dal %s al %s" % (R.data_it(dal), R.data_it(al)))
            return p
        xml = _par(xml, "6F5645BB", f_tot)

    if d["note"]:
        righe = "</w:t><w:br/><w:t xml:space=\"preserve\">".join(_x(r) for r in d["note"].split("\n"))
        xml = _par(xml, "065FE615", lambda p: _una(p, "<w:t>" + "_" * 72 + "</w:t>", '<w:t xml:space="preserve">%s</w:t>' % righe))

    # 4. continuità del servizio
    cop = d["copertura"]

    def f_cop(p):
        sd, rs = cop in ("Service Desk", COP_ENTRAMBI), cop in ("Risorsa sostitutiva", COP_ENTRAMBI)
        if sd or rs:                                   # si possono segnare tutte e due le caselle
            if sd:
                p = _una(p, "☐ Servizio garantito dal Service Desk", "☒ Servizio garantito dal Service Desk")
            if rs:
                p = _una(p, "☐ Servizio garantito da risorsa sostitutiva", "☒ Servizio garantito da risorsa sostitutiva")
            return p
        return _una(p, "☐ Altra modalità: " + "_" * 42, "☒ Altra modalità: " + (_x(d["altra_mod"]) if d["altra_mod"] else "_" * 42))
    xml = _par(xml, "224B90B2", f_cop)
    xml = _par(xml, "2D41E98C", lambda p: _una(p, "[Nome e cognome - recapito telefonico - e-mail]", _x(d["sostituto"])))

    # in fondo a tutto: la casella della firma (prima dell'ultimo paragrafo vuoto)
    fine = '<w:p w14:paraId="52A33340"'
    if xml.count(fine) != 1:
        raise AssenzaError("Il modello del modulo Word non è quello previsto (non trovo la fine del documento).")
    xml = xml.replace(fine, tabella_firma(xml, d["misure"]) + fine)
    xml = allinea_tabelle(xml)
    for pid in ("619EF045", "346F8DF8"):               # i titoli «2.» e «4.» stanno subito sotto una tabella: un po' d'aria
        xml = _par(xml, pid, lambda p: p.replace(">", ">" + SPAZIO_TITOLO, 1))
    return croci_sicure(xml)


# ------------------------------------------------------------------------------------------------
# Dal record al file
# ------------------------------------------------------------------------------------------------
def dati_modulo(assenza, anagrafica, png=None):
    """Controlla i dati e prepara quelli per il modulo. Solleva AssenzaError con la frase da mostrare."""
    a = R.pulisci_record("assenza", assenza or {})
    problemi = R.valida("assenza", a)
    if problemi:
        raise AssenzaError(" ".join(problemi))
    an = anagrafica if isinstance(anagrafica, dict) else {}
    cognome, nome = R.una_riga(an.get("cognome"), 80), R.una_riga(an.get("nome"), 80)
    if not cognome or not nome:
        raise AssenzaError("Prima scrivi il tuo nome e cognome nei «Dati per i moduli» (scheda Lavoro): una volta sola.")
    misure = misure_firma(*_sigla_png(png)) if png else None
    d = {k: a[k] for k in ("tipo", "altro", "dal", "al", "ora_da", "ora_a", "copertura", "altra_mod", "note")}
    sost = a["sostituto"] or (R.una_riga(an.get("sostituto"), 120) if a["copertura"] in ("Risorsa sostitutiva", COP_ENTRAMBI) else "")
    if d["tipo"] == "Malattia":                        # sul foglio non c'è la casella «Malattia»: si segna «Altro: Malattia»
        d["tipo"], d["altro"] = "Altro", "Malattia"
    d.update(nome_completo=nome + " " + cognome, telefono=R.una_riga(an.get("telefono"), 30),
             sostituto=sost, misure=misure, cognome=cognome, nome=nome)
    return d


# ------------------------------------------------------------------------------------------------
# La mail da mandare insieme al modulo (oggetto e testo già scritti, in italiano corretto)
# ------------------------------------------------------------------------------------------------
def _periodo(a, breve=False):
    """«il giorno 27/12/2026, dalle ore 09:00 alle ore 11:00», «il giorno 27/12/2026» o «dal 23/12/2026 al 31/12/2026»."""
    dal, al = R.data_it(a["dal"]), R.data_it(a["al"])
    if a["ora_da"] and a["ora_a"]:
        return ("il %s dalle %s alle %s" if breve else "il giorno %s, dalle ore %s alle ore %s") % (dal, a["ora_da"], a["ora_a"])
    if a["al"] and a["al"] != a["dal"]:
        return "dal %s al %s" % (dal, al)
    return ("il %s" if breve else "il giorno %s") % dal


def testo_mail(assenza, anagrafica):
    """-> {"a": indirizzo (può essere vuoto), "oggetto": …, "testo": …}. Solleva AssenzaError se manca qualcosa."""
    d = dati_modulo(assenza, anagrafica, None)
    a = R.pulisci_record("assenza", assenza or {})
    an = anagrafica if isinstance(anagrafica, dict) else {}
    tipo = a["tipo"]
    if tipo == "Ferie":
        oggetto, frase = "Richiesta ferie", "Chiedo di poter usufruire di ferie"
    elif tipo == "Permesso":
        oggetto, frase = "Richiesta permesso", "Chiedo di poter usufruire di un permesso"
    elif tipo == "Visita medica":
        oggetto, frase = "Richiesta permesso per visita medica", "Chiedo di poter usufruire di un permesso per visita medica"
    elif tipo == "Malattia":
        oggetto, frase = "Comunicazione assenza per malattia", "Comunico la mia assenza per malattia"
    else:
        oggetto, frase = "Richiesta assenza (%s)" % a["altro"], "Chiedo di poter usufruire di un'assenza (%s)" % a["altro"]
    cop, sost = a["copertura"], d["sostituto"]
    if cop == "Service Desk":
        servizio = "Il servizio sarà garantito dal Service Desk."
    elif cop == "Risorsa sostitutiva":
        servizio = "Il servizio sarà garantito dalla risorsa sostitutiva" + (" (%s)." % sost if sost else ".")
    elif cop == COP_ENTRAMBI:
        servizio = "Il servizio sarà garantito dal Service Desk e dalla risorsa sostitutiva" + (" (%s)." % sost if sost else ".")
    else:
        servizio = "Per la continuità del servizio: %s." % a["altra_mod"]
    firma = [d["nome_completo"]] + ([d["telefono"]] if d["telefono"] else [])
    testo = "\n".join(["Buongiorno,", "", "%s %s." % (frase, _periodo(a)), servizio, "", "In allegato il modulo compilato.",
                       "Resto a disposizione per qualsiasi chiarimento.", "", "Cordiali saluti"] + firma)
    return {"a": R.pulisci_mail(an.get("mail_a")), "oggetto": "%s %s - %s" % (oggetto, _periodo(a, True), d["nome_completo"]), "testo": testo}


def crea_docx(assenza, anagrafica, png=None, sede=""):
    """-> (nome del file, contenuto del file .docx). png = firma (byte di un PNG) o None."""
    d = dati_modulo(assenza, anagrafica, png)
    nome = nome_file(d["dal"], d["cognome"], d["nome"], sede)
    parti = []
    for n, b in MODELLO.parti():
        if n == "word/document.xml":
            b = compila_xml(b.decode("utf-8"), d).encode("utf-8")
        elif png and n == "word/_rels/document.xml.rels":
            t = b.decode("utf-8")
            t = _una(t, "</Relationships>", '<Relationship Id="%s" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
                                            'relationships/image" Target="media/firma.png"/></Relationships>' % FIRMA_RIF)
            b = t.encode("utf-8")
        elif png and n == "[Content_Types].xml":
            t = b.decode("utf-8")
            t = _una(t, '<Default Extension="xml" ContentType="application/xml"/>',
                     '<Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/>')
            b = t.encode("utf-8")
        parti.append((n, b))
    if png:
        parti.append((FIRMA_FILE, png))
    return nome, scrivi_zip(parti)


def scrivi_zip(parti):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n, b in parti:
            zi = zipfile.ZipInfo(n, date_time=(1980, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_STORED if n.endswith(".png") else zipfile.ZIP_DEFLATED
            z.writestr(zi, b)
    return buf.getvalue()


# ------------------------------------------------------------------------------------------------
# I «Dati per i moduli»: nome, cognome, telefono, sostituto e firma, scritti una volta sola
# (stesso uid sul PC e sul telefono, così viaggiano da una parte all'altra con lo scambio)
# ------------------------------------------------------------------------------------------------
UID_ANAGRAFICA = "mio_modulo"


def leggi_anagrafica(conn):
    r = R.prendi(conn, UID_ANAGRAFICA)
    if r and not r.get("eliminata") and r.get("coll") == "mio_modulo":
        return r["dati"]
    return R.pulisci_record("mio_modulo", {})


def salva_anagrafica(conn, dati, modificato, oggi=""):
    return R.salva(conn, "mio_modulo", dati, uid=UID_ANAGRAFICA, modificato=modificato, oggi=oggi)


def firma_da_dati(dati):
    """I byte del PNG della firma salvata nei dati (None se non c'è)."""
    import base64
    f = (dati or {}).get("firma") or []
    if not f:
        return None
    try:
        return base64.b64decode(f[0]["data"].split(",", 1)[1])
    except Exception:
        return None


def firma_a_dati(png, nome="firma.png"):
    import base64
    return [{"nome": nome, "data": "data:image/png;base64," + base64.b64encode(png).decode("ascii")}]
