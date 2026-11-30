"""Il foglio per chi ti sostituisce sul PC (Strumenti › «Foglio per chi mi sostituisce…»; le regole stanno in sostituto.py,
uguali a quelle del telefono, docs/sostituto.js).
Scegli le date di assenza, scrivi le istruzioni (restano salvate come guida «Istruzioni per chi mi sostituisce» e arrivano
anche sul telefono) e crea un PDF di UNA pagina A4 da stampare o mandare al collega. Non cambia niente da solo."""
import sostituto as SO

try:
    import registri as RG
except ImportError:                      # senza le liste mancano spedizioni, contatti e istruzioni salvate
    RG = None

import oggi_ui


def trova_guida(conn):
    """(uid, testo) della guida «Istruzioni per chi mi sostituisce»; (None, "") se non c'è ancora."""
    if RG is None:
        return None, ""
    for r in RG.lista(conn, "guida"):
        if (r["dati"].get("titolo") or "").strip().lower() == RG.SOSTITUTO_TITOLO.lower():
            return r["uid"], r["dati"].get("testo") or ""
    return None, ""


def dati_foglio(H, db, settings, oggi):
    """Legge il database e prepara i dati nella forma che sostituto.compila si aspetta."""
    base = oggi_ui.dati_oggi(H, db, settings, oggi)
    spedizioni, contatti = [], []
    if RG is not None:
        try:
            spedizioni = [{"id": r["uid"], "data": r["dati"].get("data", ""), "a": r["dati"].get("a", ""), "cosa": r["dati"].get("cosa", ""),
                           "corriere": r["dati"].get("corriere", ""), "tracking": r["dati"].get("tracking", ""),
                           "destinatario": r["dati"].get("destinatario", ""), "stato": r["dati"].get("stato", "")}
                          for r in RG.lista(db.conn, "spedizione")]
            contatti = [{"id": r["uid"], "nome": r["dati"].get("nome", ""), "ruolo": r["dati"].get("ruolo", ""), "sede": r["dati"].get("sede", ""),
                         "telefono": r["dati"].get("telefono", ""), "cellulare": r["dati"].get("cellulare", ""), "email": r["dati"].get("email", "")}
                        for r in RG.lista(db.conn, "rubrica")]
        except Exception:                # una lista che non si legge non deve fermare il foglio
            spedizioni, contatti = [], []
    return {"nome": (settings or {}).get("tecnico", ""), "interventi": base["interventi"], "tecnico": base["tecnico"],
            "fuori_servizio": base["fuori_servizio"], "toner": base["toner"], "spedizioni": spedizioni, "contatti": contatti,
            "guida": trova_guida(db.conn)[1]}


def crea_pdf(path, res, H):
    """Il PDF di UNA pagina A4 (se c'è molto da dire il testo si rimpicciolisce un poco, ma resta una pagina)."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.lib.utils import ImageReader
    from reportlab.platypus import Image, KeepInFrame, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
    from xml.sax.saxutils import escape

    navy, grey, ink = colors.HexColor(H.NAVY), colors.HexColor(H.GREY), colors.HexColor(H.TEXT)
    base = getSampleStyleSheet()
    st_title = ParagraphStyle("t", parent=base["Title"], fontName="Helvetica-Bold", fontSize=17, textColor=navy, alignment=0, leading=21)
    st_info = ParagraphStyle("i", parent=base["Normal"], fontSize=9, textColor=grey, leading=12)
    st_sez = ParagraphStyle("s", parent=base["Normal"], fontName="Helvetica-Bold", fontSize=10, textColor=navy, leading=12)
    st_riga = ParagraphStyle("r", parent=base["Normal"], fontSize=8.5, leading=10.5, textColor=ink)
    st_vuoto = ParagraphStyle("v", parent=st_riga, textColor=grey, fontName="Helvetica-Oblique")
    st_guida = ParagraphStyle("g", parent=base["Normal"], fontSize=9, leading=11.5, textColor=ink)

    larghezza = A4[0] - 28 * mm

    def blocco(flow):
        """Tutto sta in tabelle larghe uguali e allineate a sinistra: così, anche quando la pagina si rimpicciolisce,
        i testi sciolti e le tabelle restano incolonnati."""
        t = Table([[flow]], colWidths=[larghezza], hAlign="LEFT")
        t.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                               ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]))
        return t

    def p(testo, stile):
        t = (testo or "").replace("’", "'").replace("‘", "'")
        return blocco(Paragraph(escape(t), stile))

    def riga(r):
        t = escape((r["titolo"] or "").replace("’", "'"))
        s = escape((r["sotto"] or "").replace("’", "'"))
        return Paragraph("<b>%s</b>" % t + (' <font color="%s" size="7.5">— %s</font>' % (H.GREY, s) if s else ""), st_riga)

    storia = []
    try:
        iw, ih = ImageReader(H.resource_path("logo.png")).getSize()
        lw = 44 * mm
        logo = Image(H.resource_path("logo.png"), width=lw, height=lw * ih / iw)
    except Exception:
        logo = Paragraph("<b>INAIL</b>", st_title)
    info = [x for x in (("Assenza %s" % res["periodo"]) if res["periodo"] else "", ("Preparato da %s" % res["da"]) if res["da"] else "",
                        "Aggiornato al %s" % "/".join(reversed(res["oggi"].split("-")))) if x]
    testa = Table([[logo, [Paragraph(escape(res["titolo"]), st_title), Paragraph(escape(" · ".join(info)), st_info)]]],
                  colWidths=[50 * mm, larghezza - 50 * mm], hAlign="LEFT")
    testa.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    storia.append(testa)
    tri = Table([["", "", ""]], colWidths=[larghezza / 3.0] * 3, rowHeights=[2.2 * mm], hAlign="LEFT")
    tri.setStyle(TableStyle([("BACKGROUND", (0, 0), (0, 0), colors.HexColor(H.GREEN)), ("BACKGROUND", (1, 0), (1, 0), colors.HexColor("#dfe9f2")),
                             ("BACKGROUND", (2, 0), (2, 0), colors.HexColor(H.RED))]))
    storia += [Spacer(1, 3), tri]
    for sez in res["sezioni"]:
        intest = Table([[Paragraph(escape("%s (%d)" % (sez["titolo"], len(sez["righe"]) + sez["altre"])), st_sez)]], colWidths=[larghezza], hAlign="LEFT")
        intest.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, -1), 0.6, navy), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2), ("TOPPADDING", (0, 0), (-1, -1), 0)]))
        storia += [Spacer(1, 7), intest, Spacer(1, 2)]
        if not sez["righe"]:
            storia.append(p(sez["vuoto"], st_vuoto))
            continue
        celle = [riga(r) for r in sez["righe"]]
        if sez["chiave"] == "contatti":                       # due colonne: i contatti sono tanti e corti
            if len(celle) % 2:
                celle.append("")
            celle = [celle[i:i + 2] for i in range(0, len(celle), 2)]
            tab = Table(celle, colWidths=[larghezza / 2.0] * 2, hAlign="LEFT")
        else:
            tab = Table([[c] for c in celle], colWidths=[larghezza], hAlign="LEFT")
        tab.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                                 ("TOPPADDING", (0, 0), (-1, -1), 1.2), ("BOTTOMPADDING", (0, 0), (-1, -1), 1.2)]))
        storia.append(tab)
        if sez["altre"]:
            storia.append(p(SO.altre_testo(sez["altre"]), st_vuoto))
    if res["guida"]:
        intest = Table([[Paragraph("Istruzioni", st_sez)]], colWidths=[larghezza], hAlign="LEFT")
        intest.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, -1), 0.6, navy), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2), ("TOPPADDING", (0, 0), (-1, -1), 0)]))
        storia += [Spacer(1, 9), intest, Spacer(1, 3)]
        for r in res["guida"].split("\n"):
            storia.append(p(r, st_guida) if r.strip() else Spacer(1, 4))

    def piede(canvas, doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(grey)
        canvas.drawString(14 * mm, 8 * mm, "Foglio preparato dall'Help Desk · aggiornato al %s" % "/".join(reversed(res["oggi"].split("-"))))
        canvas.restoreState()

    doc = SimpleDocTemplate(path, pagesize=A4, leftMargin=14 * mm, rightMargin=14 * mm, topMargin=11 * mm, bottomMargin=14 * mm, title=res["titolo"])
    altezza = A4[1] - 25 * mm - 14          # l'area utile, meno il margine interno della cornice
    doc.build([KeepInFrame(larghezza, altezza, storia, mode="shrink")], onFirstPage=piede, onLaterPages=piede)


def install(H):
    tk, ttk, messagebox, filedialog = H.tk, H.ttk, H.messagebox, H.filedialog
    ModalDialog = H.ModalDialog
    APP_NAME = H.APP_NAME

    class SostitutoDialog(ModalDialog):
        """Date di assenza, istruzioni e anteprima di quello che finisce nel foglio; poi «Crea il PDF»."""

        def __init__(self, app, oggi=None):
            super().__init__(app, "🧳  Foglio per chi mi sostituisce")
            self.app = app
            self.geometry("900x680")
            self.oggi = oggi or H.date.today().isoformat()
            self.dati = dati_foglio(H, app.db, app.settings, self.oggi)
            self.guida_uid = trova_guida(app.db.conn)[0]
            top = ttk.Frame(self, padding=(14, 12, 14, 2))
            top.pack(fill="x")
            ttk.Label(top, text="Una pagina per il collega che ti sostituisce: interventi aperti, tecnico Konica, stampanti con problemi, spedizioni in corso, "
                                "contatti e le tue istruzioni. Controlla l'anteprima, poi crea il PDF da stampare o mandare.",
                      style="Hint.TLabel", wraplength=860, justify="left").pack(anchor="w")
            riga = ttk.Frame(top)
            riga.pack(fill="x", pady=(8, 0))
            self.var_dal, self.var_al = tk.StringVar(), tk.StringVar()
            ttk.Label(riga, text="Assente dal").pack(side="left")
            ttk.Entry(riga, textvariable=self.var_dal, width=12).pack(side="left", padx=(6, 12))
            ttk.Label(riga, text="fino al").pack(side="left")
            ttk.Entry(riga, textvariable=self.var_al, width=12).pack(side="left", padx=(6, 12))
            ttk.Label(riga, text="gg/mm/aaaa (facoltativo)", style="Hint.TLabel").pack(side="left")
            self.var_dal.trace_add("write", lambda *a: self.riempi())
            self.var_al.trace_add("write", lambda *a: self.riempi())
            ttk.Label(top, text="Istruzioni per chi ti sostituisce", font=("Segoe UI", 10, "bold")).pack(anchor="w", pady=(10, 2))
            self.t_guida = H.make_text(top, 6)
            self.t_guida.pack(fill="x")
            self.t_guida.insert("1.0", self.dati["guida"])
            self.t_guida.bind("<KeyRelease>", lambda e: self.riempi(), add="+")
            rg = ttk.Frame(top)
            rg.pack(fill="x", pady=(4, 0))
            ttk.Button(rg, text="Salva le istruzioni", command=self.salva_guida).pack(side="left")
            ttk.Label(rg, text="Restano salvate nelle guide e arrivano anche sul telefono. Nel foglio ne entrano al massimo %d caratteri." % SO.LIMITE_GUIDA,
                      style="Hint.TLabel").pack(side="left", padx=(10, 0))
            fr = ttk.Frame(self, padding=(14, 8, 14, 4))
            fr.pack(fill="both", expand=True)
            self.tree = ttk.Treeview(fr, columns=("sotto",), show="tree headings", selectmode="browse")
            self.tree.heading("#0", text="Cosa finisce nel foglio")
            self.tree.heading("sotto", text="Dettaglio")
            self.tree.column("#0", width=380, anchor="w")
            self.tree.column("sotto", width=440, anchor="w")
            self.tree.pack(side="left", fill="both", expand=True)
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            sb.pack(side="left", fill="y")
            self.tree.configure(yscrollcommand=sb.set)
            try:
                self.tree.tag_configure("gruppo", font=("Segoe UI", 10, "bold"), background=H.BTN_BG)
            except Exception:
                pass
            self.lbl = ttk.Label(self, style="Hint.TLabel", padding=(14, 0, 14, 0))
            self.lbl.pack(fill="x")
            bottom = ttk.Frame(self, padding=(14, 4, 14, 12))
            bottom.pack(fill="x")
            ttk.Button(bottom, text="Chiudi", command=self.destroy).pack(side="right")
            ttk.Button(bottom, text="Crea il PDF", style="Save.TButton", command=self.crea).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Aggiorna", command=self.aggiorna).pack(side="right", padx=(0, 8))
            self.res = None
            self.riempi()

        def testo_guida(self):
            return self.t_guida.get("1.0", "end").strip()

        def calcola(self):
            self.dati["guida"] = self.testo_guida()
            return SO.compila(self.dati, self.oggi, self.var_dal.get(), self.var_al.get())

        def riempi(self):
            self.res = self.calcola()
            for iid in list(self.tree.get_children()):
                self.tree.delete(iid)
            for n, g in enumerate(self.res["sezioni"]):
                gid = "g%d" % n
                self.tree.insert("", "end", iid=gid, text="%s (%d)" % (g["titolo"], len(g["righe"]) + g["altre"]), values=("",), open=True, tags=("gruppo",))
                if not g["righe"]:
                    self.tree.insert(gid, "end", iid="v%d" % n, text=g["vuoto"], values=("",))
                for m, r in enumerate(g["righe"]):
                    self.tree.insert(gid, "end", iid="r%d_%d" % (n, m), text=r["titolo"], values=(r["sotto"],))
                if g["altre"]:
                    self.tree.insert(gid, "end", iid="a%d" % n, text=SO.altre_testo(g["altre"]), values=("",))
            self.lbl.configure(text=("Assenza %s." % self.res["periodo"]) if self.res["periodo"] else "Scrivi le date di assenza se vuoi: compaiono in cima al foglio.")

        def aggiorna(self):
            self.dati = dati_foglio(H, self.app.db, self.app.settings, self.oggi)
            testo = self.testo_guida()
            self.dati["guida"] = testo or self.dati["guida"]
            self.riempi()

        def salva_guida(self):
            testo = self.testo_guida()
            if not testo:
                messagebox.showinfo(APP_NAME, "Scrivi prima le istruzioni.", parent=self)
                return None
            if RG is None:
                messagebox.showwarning(APP_NAME, "In questa copia del programma manca il file registri.py: non posso salvare le istruzioni.", parent=self)
                return None
            self.guida_uid = RG.salva(self.app.db.conn, "guida", {"titolo": RG.SOSTITUTO_TITOLO, "testo": testo}, uid=self.guida_uid,
                                      modificato=H.now_utc_iso(), oggi=self.oggi)
            self.app.set_status("Istruzioni per chi ti sostituisce salvate.")
            return self.guida_uid

        def crea(self, percorso=None):
            for v in (self.var_dal.get(), self.var_al.get()):
                if v.strip() and SO._data(v) is None:
                    messagebox.showwarning(APP_NAME, "La data «%s» non è valida.\nScrivila così: gg/mm/aaaa (esempio 02/12/2026)." % v.strip(), parent=self)
                    return None
            res = self.calcola()
            if not percorso:
                percorso = filedialog.asksaveasfilename(parent=self, title="Dove salvo il foglio?", defaultextension=".pdf",
                                                        initialfile="Foglio per chi mi sostituisce.pdf", filetypes=[("PDF", "*.pdf")])
            if not percorso:
                return None
            try:
                crea_pdf(percorso, res, H)
            except Exception as exc:
                messagebox.showerror(APP_NAME, "Non sono riuscito a creare il PDF:\n%s" % exc, parent=self)
                return None
            try:
                H.open_path(percorso)
            except Exception:
                pass
            return percorso

    return {"SostitutoDialog": SostitutoDialog}
