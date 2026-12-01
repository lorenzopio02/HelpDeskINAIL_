"""Cartellini delle stampanti: un foglietto per stampante da mettere sulla scrivania, accanto ai suoi toner.
Sopra c'è il piano (grande), poi la posizione (il nome e le note della stampante: «Corridoio lato ascensore», «vicino al caffè»…),
il modello e il seriale, i toner assegnati (dalle bolle da montare) e un QR code. Inquadrando il QR col telefono, in
«Trova toner» compaiono i toner da montare per quella stampante, aggiornati a quel momento.

Il testo del QR è «HDPRN:» + l'identificativo della stampante (lo stesso che usano PC e telefono), così funziona anche
per le stampanti senza seriale. Il telefono lo riconosce in docs/bolle.js (stampanteDaCodice)."""
import datetime
import re

PREFISSO_QR = "HDPRN:"
COLORI_PREDEFINITI = [("Nero", "#1c1c1c"), ("Azzurro", "#1fa3dc"), ("Magenta", "#d6247f"), ("Giallo", "#f2c500"),
                      ("Vaschetta", "#8a96a3")]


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
    return PREFISSO_QR + _s(stampante.get("uid")).strip()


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


def contenuto(stampante, bolle, oggi, colori=None):
    """Tutto quello che va scritto sul cartellino di una stampante.
    -> {titolo_piano, edificio, posizione, dettaglio, modello, seriale, toner: [{colore, hex, n, bolle}], altri_piano, qr, data}"""
    colori = colori or COLORI_PREDEFINITI
    proprie, piano = bolle_della_stampante(stampante, bolle)
    toner = []
    for nome, esa in colori:
        mie = [b for b in proprie if b.get("colore") == nome]
        numeri = []
        for b in mie:
            n = _s(b.get("numero")).strip() or _s(b.get("codice")).strip()
            if n and n not in numeri:
                numeri.append(n)
        toner.append({"colore": nome, "hex": esa, "n": len(mie), "bolle": numeri})
    altri = {}
    for b in piano:
        altri[b.get("colore")] = altri.get(b.get("colore"), 0) + 1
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
        "toner": toner,
        "altri_piano": ["%s ×%d" % (c, n) for c, n in sorted(altri.items(), key=lambda x: _s(x[0]))],
        "qr": testo_qr(stampante),
        "data": "%02d/%02d/%04d" % (d.day, d.month, d.year),
        "fuori_servizio": bool(stampante.get("fuori_servizio")),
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


def disegna_cartellino(c, x, y, w, h, dati):
    """Disegna un cartellino nel rettangolo (x, y, w, h) del canvas reportlab (punti)."""
    from reportlab.graphics import renderPDF
    from reportlab.graphics.barcode import qr
    from reportlab.graphics.shapes import Drawing
    from reportlab.lib import colors
    k = w / 297.6                      # 105 mm = 297.6 pt: tutto è pensato per un quarto di A4 e si ingrandisce con il foglio
    pad = 12 * k
    navy = colors.HexColor("#002D5C")
    c.saveState()
    c.setStrokeColor(colors.HexColor("#8a96a3"))
    c.setLineWidth(0.6)
    c.setDash(3, 3)
    c.rect(x, y, w, h)
    c.setDash()
    # fascia in alto: piano e edificio
    fascia = 62 * k
    c.setFillColor(navy)
    c.rect(x, y + h - fascia, w, fascia, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 34 * k)
    c.drawString(x + pad, y + h - 38 * k, dati["titolo_piano"])
    c.setFont("Helvetica", 11 * k)
    ed = dati["edificio"]
    for r in _righe(c, ed, "Helvetica", 11 * k, w - 2 * pad, 1):
        c.drawString(x + pad, y + h - 55 * k, r)
    cur = y + h - fascia - 24 * k
    # posizione: il nome della stampante, grande
    c.setFillColor(colors.HexColor("#1c2733"))
    size = 21 * k
    for r in _righe(c, dati["posizione"], "Helvetica-Bold", size, w - 2 * pad, 2):
        c.setFont("Helvetica-Bold", size)
        c.drawString(x + pad, cur, r)
        cur -= size * 1.15
    if dati["dettaglio"]:
        c.setFillColor(colors.HexColor("#3b4a5a"))
        for r in _righe(c, dati["dettaglio"], "Helvetica", 12 * k, w - 2 * pad, 2):
            c.setFont("Helvetica", 12 * k)
            c.drawString(x + pad, cur, r)
            cur -= 14 * k
    cur -= 4 * k
    c.setFillColor(colors.HexColor("#5b6b7d"))
    c.setFont("Helvetica", 9.5 * k)
    for r in _righe(c, " · ".join(t for t in (dati["modello"], ("seriale " + dati["seriale"]) if dati["seriale"] else "") if t), "Helvetica", 9.5 * k, w - 2 * pad, 2):
        c.drawString(x + pad, cur, r)
        cur -= 11.5 * k
    if dati.get("fuori_servizio"):
        c.setFillColor(colors.HexColor("#d12233"))
        c.setFont("Helvetica-Bold", 10 * k)
        c.drawString(x + pad, cur - 2 * k, "FUORI SERVIZIO")
        cur -= 14 * k
    cur -= 6 * k
    # QR in basso a destra
    lato = min(w * 0.36, 110 * k)
    codice = qr.QrCodeWidget(dati["qr"], barLevel="M")
    b = codice.getBounds()
    bw, bh = b[2] - b[0], b[3] - b[1]
    dr = Drawing(lato, lato, transform=[lato / bw, 0, 0, lato / bh, 0, 0])
    dr.add(codice)
    qx, qy = x + w - pad - lato, y + pad + 10 * k
    renderPDF.draw(dr, c, qx, qy)
    c.setFillColor(colors.HexColor("#5b6b7d"))
    c.setFont("Helvetica", 7.5 * k)
    c.drawCentredString(qx + lato / 2, qy - 8 * k, "Inquadra: Trova toner")
    # toner assegnati: un quadratino per colore (pieno se c'è un toner da montare)
    c.setFillColor(colors.HexColor("#1c2733"))
    c.setFont("Helvetica-Bold", 10 * k)
    c.drawString(x + pad, cur, "Toner assegnati")
    cur -= 15 * k
    larg_testo = w - 2 * pad - lato - 12 * k
    for t in dati["toner"]:
        if cur < y + pad + 16 * k:
            break
        box = 9 * k
        c.setStrokeColor(colors.HexColor(t["hex"]))
        c.setLineWidth(1.3)
        if t["n"]:
            c.setFillColor(colors.HexColor(t["hex"]))
            c.rect(x + pad, cur - 1.5 * k, box, box, stroke=1, fill=1)
        else:
            c.rect(x + pad, cur - 1.5 * k, box, box, stroke=1, fill=0)
        c.setFillColor(colors.HexColor("#1c2733") if t["n"] else colors.HexColor("#8a96a3"))
        c.setFont("Helvetica-Bold" if t["n"] else "Helvetica", 10.5 * k)
        testo = t["colore"] + ((" ×%d" % t["n"]) if t["n"] else "")
        c.drawString(x + pad + box + 6 * k, cur, testo)
        if t["bolle"]:
            c.setFont("Helvetica", 7.5 * k)
            c.setFillColor(colors.HexColor("#5b6b7d"))
            sotto = "bolla " + ", ".join(t["bolle"])
            for r in _righe(c, sotto, "Helvetica", 7.5 * k, larg_testo, 1):
                c.drawString(x + pad + box + 6 * k, cur - 8.5 * k, r)
            cur -= 9 * k
        cur -= 14 * k
    if dati["altri_piano"] and cur > y + pad + 20 * k:
        c.setFillColor(colors.HexColor("#5b6b7d"))
        c.setFont("Helvetica-Oblique", 8 * k)
        for r in _righe(c, "Sul piano, senza stampante indicata: " + ", ".join(dati["altri_piano"]), "Helvetica-Oblique", 8 * k, larg_testo, 3):
            c.drawString(x + pad, cur, r)
            cur -= 9.5 * k
    c.setFillColor(colors.HexColor("#8a96a3"))
    c.setFont("Helvetica", 7 * k)
    c.drawString(x + pad, y + 6 * k, "Stampato il " + dati["data"])
    c.restoreState()


def crea_pdf(percorso, elenco, per_foglio=4):
    """Scrive il PDF dei cartellini. elenco = lista di dict di `contenuto`; per_foglio = 4 (quarti di A4) o 1 (A4 intero).
    -> il percorso scritto"""
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    if per_foglio not in (1, 4):
        raise ValueError("per_foglio deve essere 1 o 4")
    W, H = A4
    c = canvas.Canvas(percorso, pagesize=A4)
    c.setTitle("Cartellini delle stampanti")
    c.setAuthor("Help Desk INAIL")
    if not elenco:
        c.setFont("Helvetica", 14)
        c.drawString(60, H - 80, "Nessuna stampante selezionata.")
    elif per_foglio == 1:
        m = 20
        for d in elenco:
            disegna_cartellino(c, m, m, W - 2 * m, H - 2 * m, d)
            c.showPage()
    else:
        mw, mh = W / 2, H / 2
        for i, d in enumerate(elenco):
            pos = i % 4
            if i and pos == 0:
                c.showPage()
            col, riga = pos % 2, pos // 2
            disegna_cartellino(c, col * mw, H - (riga + 1) * mh, mw, mh, d)
        c.showPage()
    c.save()
    return percorso
