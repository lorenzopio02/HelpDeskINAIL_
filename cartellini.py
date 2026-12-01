"""Cartellini ed etichette delle stampanti, con i QR per il telefono. Per ogni stampante ci sono DUE cose, che non vanno mai ristampate:

  - il CARTELLINO PER LA SCRIVANIA, da tenere accanto ai toner di quella stampante: piano (grande), posizione, modello e seriale,
    e un QR «TONER ARRIVATO». Quando arriva un toner, lo inquadri dall'app (Stampanti › Inquadra QR) e si apre già «Toner arrivato»
    per quella stampante: edificio, piano e stampante sono già scelti.
  - l'ETICHETTA PER LA STAMPANTE, da attaccare sulla macchina: un QR «SCHEDA». Inquadrandolo al piano si apre la scheda della stampante
    (seriale, IP, interventi del tecnico, storico toner) con i toner assegnati a quella stampante in quel momento.

Su carta c'è solo ciò che non cambia (posizione, modello, seriale): i toner e lo stato si leggono sempre aggiornati nell'app, per questo
quando arriva un toner non si deve stampare niente. I due QR contengono l'identificativo della stampante (lo stesso che usano PC e
telefono), quindi funzionano anche per le stampanti senza seriale:
  «HDPRN:» + identificativo = scheda della stampante (etichetta sulla stampante; è lo stesso testo dei vecchi cartellini)
  «HDTON:» + identificativo = toner arrivato (cartellino sulla scrivania)
Il telefono li riconosce in docs/bolle.js (stampanteDaCodice, tipoQr)."""
import datetime
import re

PREFISSO_QR = "HDPRN:"            # scheda della stampante (etichetta attaccata sulla stampante)
PREFISSO_QR_TONER = "HDTON:"      # toner arrivato (cartellino sulla scrivania)
COSA = ("tutti", "scrivania", "stampante")
PER_FOGLIO_ETICHETTE = 8          # etichette per la stampante: 2 colonne x 4 righe (105 x 74 mm)


def _moduli_per_il_exe():
    """NON viene mai chiamata: serve solo a PyInstaller, il programma che costruisce il .exe.
    La libreria dei PDF (reportlab), quando si crea il QR, carica «per nome» anche i moduli degli altri codici a
    barre; PyInstaller, che include nel .exe solo i moduli che trova scritti come «import», quelli non li vedeva e il
    PDF dei cartellini si fermava con «No module named 'reportlab.graphics.barcode.code128'» (sul computer di
    sviluppo non si notava perché lì la libreria è completa). Elencarli qui, in modo esplicito, li fa includere.
    Se un modulo non esiste in una versione della libreria, qui non succede nulla: la funzione non gira."""
    import reportlab.graphics.barcode.code128
    import reportlab.graphics.barcode.code39
    import reportlab.graphics.barcode.code93
    import reportlab.graphics.barcode.common
    import reportlab.graphics.barcode.dmtx
    import reportlab.graphics.barcode.eanbc
    import reportlab.graphics.barcode.ecc200datamatrix
    import reportlab.graphics.barcode.fourstate
    import reportlab.graphics.barcode.lto
    import reportlab.graphics.barcode.qr
    import reportlab.graphics.barcode.qrencoder
    import reportlab.graphics.barcode.usps
    import reportlab.graphics.barcode.usps4s
    import reportlab.graphics.barcode.widgets
    import reportlab.rl_settings        # anche le impostazioni di base della libreria vengono caricate «per nome»


def _s(x):
    return "" if x is None else str(x)


def norm(x):
    return re.sub(r"[^A-Z0-9]", "", _s(x).upper())


def testo_qr(stampante):
    """Il testo del QR dell'etichetta attaccata sulla stampante (scheda della stampante)."""
    return PREFISSO_QR + _s(stampante.get("uid")).strip()


def testo_qr_toner(stampante):
    """Il testo del QR del cartellino sulla scrivania (toner arrivato per questa stampante)."""
    return PREFISSO_QR_TONER + _s(stampante.get("uid")).strip()


def etichetta_piano(n):
    """Come il programma scrive i piani (uguale a floor_label di helpdesk.py)."""
    try:
        n = int(n)
    except (TypeError, ValueError):
        return ""
    if n == 0:
        return "Piano terra"
    if n == -1:
        return "Seminterrato"
    if n < -1:
        return "Interrato %d" % (-n)
    return "%d° piano" % n


def bolle_della_stampante(stampante, bolle):
    """(proprie, del_piano): le bolle da montare indicate per questa stampante (per id o per seriale scritto sulla bolla),
    e quelle dello stesso piano che non dicono nessuna stampante."""
    sid = stampante.get("id")
    sn = norm(stampante.get("seriale"))
    proprie, piano = [], []
    for b in bolle:
        if b.get("stato", "da_montare") != "da_montare":
            continue
        if b.get("stampante_id") is not None and b.get("stampante_id") == sid:
            proprie.append(b)
        elif b.get("stampante_id") is None and sn and norm(b.get("seriale_bolla")) == sn:
            proprie.append(b)
        elif (b.get("stampante_id") is None and not norm(b.get("seriale_bolla")) and b.get("edificio_id") == stampante.get("edificio_id")
              and b.get("piano") == stampante.get("piano")):
            piano.append(b)
    return proprie, piano


def contenuto(stampante, oggi=None):
    """Tutto quello che va scritto sul cartellino e sull'etichetta di una stampante: solo cose che non cambiano nel tempo
    (i toner assegnati e lo stato si vedono nell'app, sempre aggiornati: così non serve ristampare quando arriva un toner).
    -> {titolo_piano, edificio, posizione, dettaglio, modello, seriale, qr, qr_toner, data}"""
    nome = _s(stampante.get("nome")).strip() or _s(stampante.get("modello")).strip() or "Stampante"
    extra = []
    if _s(stampante.get("stanza")).strip():
        extra.append("stanza " + _s(stampante.get("stanza")).strip())
    if _s(stampante.get("note")).strip():
        extra.append(" ".join(_s(stampante.get("note")).split()))
    d = oggi if isinstance(oggi, datetime.date) else datetime.date.today()
    return {
        "titolo_piano": etichetta_piano(stampante.get("piano")),
        "edificio": _s(stampante.get("edificio")).strip(),
        "posizione": nome,
        "dettaglio": " · ".join(extra),
        "modello": _s(stampante.get("modello")).strip(),
        "seriale": _s(stampante.get("seriale")).strip(),
        "qr": testo_qr(stampante),
        "qr_toner": testo_qr_toner(stampante),
        "data": "%02d/%02d/%04d" % (d.day, d.month, d.year),
    }


def ordina(stampanti):
    """Per edificio, poi dal piano più alto al più basso, poi per nome."""
    return sorted(stampanti, key=lambda s: (_s(s.get("edificio")).casefold(), -int(s.get("piano") or 0), _s(s.get("nome")).casefold(), s.get("id") or 0))


# ---------------------------------------------------------------- PDF ----------------------------------------------------------------
def _righe(c, testo, font, size, larghezza, massimo):
    """Spezza il testo in righe che stanno nella larghezza; le righe oltre il massimo finiscono in «…»."""
    parole = _s(testo).split()
    righe, cur = [], ""
    for p in parole:
        prova = (cur + " " + p).strip()
        if c.stringWidth(prova, font, size) <= larghezza or not cur:
            cur = prova
        else:
            righe.append(cur)
            cur = p
    if cur:
        righe.append(cur)
    if len(righe) > massimo:
        righe = righe[:massimo]
        ult = righe[-1]
        while ult and c.stringWidth(ult + "…", font, size) > larghezza:
            ult = ult[:-1]
        righe[-1] = ult.rstrip() + "…"
    return righe


def _bordo(c, x, y, w, h):
    from reportlab.lib import colors
    c.setStrokeColor(colors.HexColor("#8a96a3"))
    c.setLineWidth(0.6)
    c.setDash(3, 3)
    c.rect(x, y, w, h)
    c.setDash()


def _fascia(c, x, alto, w, pad, dati, alt, s_piano, base_piano, s_ed, base_ed):
    """La fascia blu in alto: il piano (grande) e l'edificio. alto = bordo alto del cartellino."""
    from reportlab.lib import colors
    c.setFillColor(colors.HexColor("#002D5C"))
    c.rect(x, alto - alt, w, alt, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", s_piano)
    c.drawString(x + pad, alto - base_piano, dati["titolo_piano"])
    c.setFont("Helvetica", s_ed)
    for r in _righe(c, dati["edificio"], "Helvetica", s_ed, w - 2 * pad, 1):
        c.drawString(x + pad, alto - base_ed, r)


def _testi(c, xt, larg, cur, dati, s_pos, n_pos, s_det, lh_det, n_det, s_mod, lh_mod, n_mod, gap):
    """Posizione (grande), dettaglio (stanza e note), modello e seriale. cur = riga di base della prima riga; -> la riga che segue."""
    from reportlab.lib import colors
    c.setFillColor(colors.HexColor("#1c2733"))
    for r in _righe(c, dati["posizione"], "Helvetica-Bold", s_pos, larg, n_pos):
        c.setFont("Helvetica-Bold", s_pos)
        c.drawString(xt, cur, r)
        cur -= s_pos * 1.15
    if dati["dettaglio"]:
        c.setFillColor(colors.HexColor("#3b4a5a"))
        for r in _righe(c, dati["dettaglio"], "Helvetica", s_det, larg, n_det):
            c.setFont("Helvetica", s_det)
            c.drawString(xt, cur, r)
            cur -= lh_det
    cur -= gap
    c.setFillColor(colors.HexColor("#5b6b7d"))
    c.setFont("Helvetica", s_mod)
    mod = " · ".join(t for t in (dati["modello"], ("seriale " + dati["seriale"]) if dati["seriale"] else "") if t)
    for r in _righe(c, mod, "Helvetica", s_mod, larg, n_mod):
        c.drawString(xt, cur, r)
        cur -= lh_mod
    return cur


def _qr(c, testo, qx, qy, lato):
    """Il QR (livello di correzione M, con il bordo bianco di 4 quadratini) in un quadrato di lato `lato` con l'angolo in basso a sinistra (qx, qy)."""
    from reportlab.graphics import renderPDF
    from reportlab.graphics.barcode import qr
    from reportlab.graphics.shapes import Drawing
    codice = qr.QrCodeWidget(testo, barLevel="M")
    b = codice.getBounds()
    bw, bh = b[2] - b[0], b[3] - b[1]
    dr = Drawing(lato, lato, transform=[lato / bw, 0, 0, lato / bh, 0, 0])
    dr.add(codice)
    renderPDF.draw(dr, c, qx, qy)


def disegna_scrivania(c, x, y, w, h, dati):
    """Il cartellino per la scrivania nel rettangolo (x, y, w, h) del canvas reportlab (punti): piano grande, posizione, modello e
    seriale, poi in basso il QR «TONER ARRIVATO». Pensato per un quarto di A4 (105 mm); in un foglio intero si ingrandisce."""
    from reportlab.lib import colors
    k = w / 297.6                      # 105 mm = 297.6 pt
    pad = 12 * k
    navy = colors.HexColor("#002D5C")
    alto = y + h
    c.saveState()
    _bordo(c, x, y, w, h)
    _fascia(c, x, alto, w, pad, dati, 62 * k, 34 * k, 38 * k, 11 * k, 55 * k)
    _testi(c, x + pad, w - 2 * pad, alto - 62 * k - 24 * k, dati, 21 * k, 2, 12 * k, 14 * k, 2, 9.5 * k, 11.5 * k, 2, 4 * k)
    # dal basso: «Stampato il», didascalia, QR (al centro), titolo
    lato = min(w * 0.55, 165 * k)
    qx, qy = x + (w - lato) / 2, y + 36 * k
    _qr(c, dati["qr_toner"], qx, qy, lato)
    c.setFillColor(navy)
    c.setFont("Helvetica-Bold", 16 * k)
    c.drawCentredString(x + w / 2, qy + lato + 16 * k, "TONER ARRIVATO")
    c.setFillColor(colors.HexColor("#5b6b7d"))
    c.setFont("Helvetica", 7.5 * k)
    c.drawCentredString(x + w / 2, qy - 10 * k, "Inquadralo con l'app Help Desk:")
    c.drawCentredString(x + w / 2, qy - 19 * k, "Stampanti › Inquadra QR")
    c.setFillColor(colors.HexColor("#8a96a3"))
    c.setFont("Helvetica", 7 * k)
    c.drawString(x + pad, y + 6 * k, "Stampato il " + dati["data"])
    c.restoreState()


def disegna_etichetta(c, x, y, w, h, dati):
    """L'etichetta da attaccare sulla stampante nel rettangolo (x, y, w, h) (punti): fascia con piano e edificio, a sinistra il QR
    «SCHEDA STAMPANTE», a destra posizione, modello e seriale. Pensata per 105 x 74 mm (8 per foglio A4)."""
    from reportlab.lib import colors
    k = w / 297.6
    pad = 12 * k
    alto = y + h
    c.saveState()
    _bordo(c, x, y, w, h)
    _fascia(c, x, alto, w, pad, dati, 44 * k, 18 * k, 22 * k, 9.5 * k, 38 * k)
    lato = 138 * k
    qx, qy = x + pad, alto - 44 * k - 10 * k - lato
    _qr(c, dati["qr"], qx, qy, lato)
    xt = qx + lato + 12 * k
    larg = x + w - pad - xt
    _testi(c, xt, larg, alto - 44 * k - 10 * k - 14 * k, dati, 14 * k, 2, 9.5 * k, 11.5 * k, 2, 8.5 * k, 10.5 * k, 2, 3 * k)
    c.setFillColor(colors.HexColor("#002D5C"))
    c.setFont("Helvetica-Bold", 9 * k)
    c.drawString(xt, y + 44 * k, "SCHEDA STAMPANTE")
    c.setFillColor(colors.HexColor("#5b6b7d"))
    c.setFont("Helvetica", 7.5 * k)
    for i, r in enumerate(_righe(c, "Inquadra con l'app Help Desk (Stampanti › Inquadra QR): vedi interventi, IP e toner.", "Helvetica", 7.5 * k, larg, 3)):
        c.drawString(xt, y + 33 * k - i * 9 * k, r)
    c.setFillColor(colors.HexColor("#8a96a3"))
    c.setFont("Helvetica", 7 * k)
    c.drawString(x + pad, y + 6 * k, "Stampato il " + dati["data"])
    c.restoreState()


def disegna_cartellino(c, x, y, w, h, dati, tipo="scrivania"):
    """Disegna un cartellino (tipo «scrivania») o un'etichetta (tipo «stampante») nel rettangolo (x, y, w, h)."""
    if tipo == "stampante":
        disegna_etichetta(c, x, y, w, h, dati)
    else:
        disegna_scrivania(c, x, y, w, h, dati)


def impagina(elenco, per_foglio=4, cosa="tutti"):
    """Divide in fogli A4. elenco = lista di dict di `contenuto`; per_foglio = 4 (quarti di A4) o 1 (A4 intero) per i cartellini della
    scrivania; cosa = «tutti» (prima i cartellini della scrivania, poi le etichette per le stampanti), «scrivania» o «stampante»
    (le etichette sono sempre 8 per foglio). -> [{"tipo": "scrivania"|"stampante", "per": 4|1|8, "voci": [dict, ...]}, ...]"""
    if per_foglio not in (1, 4):
        raise ValueError("per_foglio deve essere 1 o 4")
    if cosa not in COSA:
        raise ValueError("cosa deve essere uno fra: " + ", ".join(COSA))
    fogli = []
    if cosa in ("tutti", "scrivania"):
        for i in range(0, len(elenco), per_foglio):
            fogli.append({"tipo": "scrivania", "per": per_foglio, "voci": list(elenco[i:i + per_foglio])})
    if cosa in ("tutti", "stampante"):
        for i in range(0, len(elenco), PER_FOGLIO_ETICHETTE):
            fogli.append({"tipo": "stampante", "per": PER_FOGLIO_ETICHETTE, "voci": list(elenco[i:i + PER_FOGLIO_ETICHETTE])})
    return fogli


def disegna_foglio(c, foglio):
    """Disegna un foglio (un elemento di `impagina`) sulla pagina corrente del canvas."""
    from reportlab.lib.pagesizes import A4
    W, H = A4
    voci, tipo, per = foglio["voci"], foglio["tipo"], foglio["per"]
    if tipo == "scrivania" and per == 1:
        m = 20
        disegna_scrivania(c, m, m, W - 2 * m, H - 2 * m, voci[0])
    elif tipo == "scrivania":
        mw, mh = W / 2, H / 2
        for i, d in enumerate(voci):
            disegna_scrivania(c, (i % 2) * mw, H - (i // 2 + 1) * mh, mw, mh, d)
    else:
        mw, mh = W / 2, H / 4
        for i, d in enumerate(voci):
            disegna_etichetta(c, (i % 2) * mw, H - (i // 2 + 1) * mh, mw, mh, d)


def crea_pdf(percorso, elenco, per_foglio=4, cosa="tutti"):
    """Scrive il PDF. elenco = lista di dict di `contenuto`; per_foglio e cosa come in `impagina`. -> il percorso scritto"""
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    fogli = impagina(elenco, per_foglio, cosa)
    W, H = A4
    c = canvas.Canvas(percorso, pagesize=A4)
    c.setTitle("Cartellini ed etichette delle stampanti")
    c.setAuthor("Help Desk INAIL")
    if not fogli:
        c.setFont("Helvetica", 14)
        c.drawString(60, H - 80, "Nessuna stampante selezionata.")
    for f in fogli:
        disegna_foglio(c, f)
        c.showPage()
    c.save()
    return percorso
