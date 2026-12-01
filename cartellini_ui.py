"""La finestra del PC per i cartellini delle stampanti (Strumenti › «Cartellini ed etichette delle stampanti (QR)…»; le regole stanno in cartellini.py).
Scegli le stampanti (per edificio e piano), scegli cosa stampare (cartellini per la scrivania, etichette da attaccare sulle stampanti, o tutti e due)
e crea il PDF da stampare e tagliare. Cartellini ed etichette si stampano UNA volta sola: i toner non sono scritti sul foglio."""
import cartellini as CT


def dati_stampanti(db):
    """Le stampanti con tutto quello che serve al cartellino (edificio, piano, nome, note, seriale, stanza collegata).
    Prima dà un identificativo alle stampanti nate da poco sul PC: è quello che sta dentro il QR."""
    db.ensure_sync_ids()
    out = []
    for r in db.conn.execute(
            "SELECT s.id, s.uid, s.edificio_id, s.piano, s.nome, s.modello, s.seriale, s.note, s.fuori_servizio, s.stanza_uid, "
            "e.nome AS edificio FROM stampanti s JOIN edifici e ON e.id = s.edificio_id"):
        d = dict(r)
        stanza = ""
        if d.get("stanza_uid"):
            q = db.conn.execute("SELECT codice FROM stanze WHERE uid = ? AND eliminata = 0", (d["stanza_uid"],)).fetchone()
            stanza = q["codice"] if q else ""
        d["stanza"] = stanza
        out.append(d)
    return CT.ordina(out)


def riga_toner(stampante, bolle):
    """«Nero ×1, Magenta ×2» per la lista della finestra (vuoto se non c'è niente da montare)."""
    proprie, _ = CT.bolle_della_stampante(stampante, bolle)
    conta = {}
    for b in proprie:
        conta[b["colore"]] = conta.get(b["colore"], 0) + 1
    return ", ".join("%s ×%d" % (c, n) for c, n in sorted(conta.items()))


def install(H):
    tk, ttk, messagebox, filedialog = H.tk, H.ttk, H.messagebox, H.filedialog
    ModalDialog = H.ModalDialog
    APP_NAME = H.APP_NAME
    TUTTI = "(Tutti)"

    class CartelliniDialog(ModalDialog):
        """Per ogni stampante: un cartellino per la scrivania (QR «toner arrivato») e un'etichetta da attaccare sulla stampante (QR «scheda»)."""

        def __init__(self, app):
            super().__init__(app, "🏷  Cartellini ed etichette delle stampanti (QR)")
            self.app = app
            self.geometry("920x640")
            self.stampanti = dati_stampanti(app.db)
            self.bolle = app.db.bolle_all("da_montare")
            self.visibili = {}
            top = ttk.Frame(self, padding=(14, 12, 14, 2))
            top.pack(fill="x")
            ttk.Label(top, text="Per ogni stampante crei DUE cose, da stampare una volta sola: il cartellino per la scrivania (da tenere accanto ai suoi toner: "
                                "quando arriva un toner lo inquadri dall'app e si apre già «Toner arrivato» per quella stampante) e l'etichetta da attaccare sulla "
                                "stampante (inquadrandola al piano vedi seriale, IP, interventi e i toner assegnati). Sulla carta non ci sono i toner, perché cambiano: "
                                "l'app li mostra sempre aggiornati. L'app si apre dal telefono: Stampanti › «Inquadra il QR».",
                      style="Hint.TLabel", wraplength=880, justify="left").pack(anchor="w")
            riga = ttk.Frame(top)
            riga.pack(fill="x", pady=(8, 0))
            ttk.Label(riga, text="Edificio").pack(side="left")
            self.var_ed = tk.StringVar(value=TUTTI)
            nomi = sorted({s["edificio"] for s in self.stampanti}, key=str.casefold)
            self.cb_ed = ttk.Combobox(riga, textvariable=self.var_ed, values=[TUTTI] + nomi, state="readonly", width=28)
            self.cb_ed.pack(side="left", padx=(6, 14))
            ttk.Label(riga, text="Piano").pack(side="left")
            self.var_pi = tk.StringVar(value=TUTTI)
            self.cb_pi = ttk.Combobox(riga, textvariable=self.var_pi, values=[TUTTI], state="readonly", width=16)
            self.cb_pi.pack(side="left", padx=(6, 14))
            self.var_fuori = tk.BooleanVar(value=False)
            ttk.Checkbutton(riga, text="anche quelle fuori servizio", variable=self.var_fuori, command=self.riempi).pack(side="left")
            fr = ttk.Frame(self, padding=(14, 8, 14, 4))
            fr.pack(fill="both", expand=True)
            cols = ("piano", "nome", "modello", "toner")
            self.tree = ttk.Treeview(fr, columns=cols, show="tree headings", selectmode="extended")
            self.tree.heading("#0", text="Edificio")
            self.tree.column("#0", width=200, anchor="w")
            for k, t, w in (("piano", "Piano", 90), ("nome", "Stampante", 240), ("modello", "Modello", 140), ("toner", "Toner da montare", 200)):
                self.tree.heading(k, text=t)
                self.tree.column(k, width=w, anchor="w")
            self.tree.pack(side="left", fill="both", expand=True)
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            sb.pack(side="left", fill="y")
            self.tree.configure(yscrollcommand=sb.set)
            self.lbl = ttk.Label(self, style="Hint.TLabel", padding=(14, 0, 14, 4))
            self.lbl.pack(fill="x")
            opz = ttk.Frame(self, padding=(14, 4, 14, 0))
            opz.pack(fill="x")
            ttk.Label(opz, text="Cosa stampare:").pack(side="left")
            self.var_cosa = tk.StringVar(value="tutti")
            for v, t in (("tutti", "Tutti e due (consigliato)"), ("scrivania", "Solo cartellini per la scrivania"), ("stampante", "Solo etichette per le stampanti")):
                ttk.Radiobutton(opz, text=t, variable=self.var_cosa, value=v, command=self.aggiorna_conto).pack(side="left", padx=(10, 0))
            opz2 = ttk.Frame(self, padding=(14, 2, 14, 0))
            opz2.pack(fill="x")
            ttk.Label(opz2, text="Cartellini per la scrivania:").pack(side="left")
            self.var_pf = tk.StringVar(value="4")
            ttk.Radiobutton(opz2, text="4 per foglio A4 (da tagliare)", variable=self.var_pf, value="4", command=self.aggiorna_conto).pack(side="left", padx=(10, 0))
            ttk.Radiobutton(opz2, text="1 per foglio A4", variable=self.var_pf, value="1", command=self.aggiorna_conto).pack(side="left", padx=(12, 0))
            ttk.Label(opz2, text="(le etichette per le stampanti sono sempre 8 per foglio)", style="Hint.TLabel").pack(side="left", padx=(12, 0))
            self.lbl_fogli = ttk.Label(self, style="Hint.TLabel", padding=(14, 2, 14, 0))
            self.lbl_fogli.pack(fill="x")
            bottom = ttk.Frame(self, padding=(14, 4, 14, 12))
            bottom.pack(fill="x")
            ttk.Button(bottom, text="Chiudi", command=self.destroy).pack(side="right")
            ttk.Button(bottom, text="Crea il PDF", style="Save.TButton", command=self.crea).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Seleziona tutte", command=self.tutte).pack(side="right", padx=(0, 8))
            self.cb_ed.bind("<<ComboboxSelected>>", lambda e: self.cambia_edificio())
            self.cb_pi.bind("<<ComboboxSelected>>", lambda e: self.riempi())
            self.tree.bind("<<TreeviewSelect>>", lambda e: self.aggiorna_conto())
            self.riempi()
            self.tutte()

        def cambia_edificio(self):
            ed = self.var_ed.get()
            piani = sorted({s["piano"] for s in self.stampanti if ed in (TUTTI, s["edificio"])}, reverse=True)
            self.cb_pi.configure(values=[TUTTI] + [CT.etichetta_piano(p) for p in piani])
            self.var_pi.set(TUTTI)
            self.riempi()

        def riempi(self):
            for iid in list(self.tree.get_children()):
                self.tree.delete(iid)
            self.visibili = {}
            ed, pi = self.var_ed.get(), self.var_pi.get()
            for s in self.stampanti:
                if ed != TUTTI and s["edificio"] != ed:
                    continue
                if pi != TUTTI and CT.etichetta_piano(s["piano"]) != pi:
                    continue
                if s["fuori_servizio"] and not self.var_fuori.get():
                    continue
                iid = "p%d" % s["id"]
                self.visibili[iid] = s
                self.tree.insert("", "end", iid=iid, text=s["edificio"], values=(
                    CT.etichetta_piano(s["piano"]), s["nome"] or s["modello"] or "Stampante", s["modello"], riga_toner(s, self.bolle)))
            self.lbl.configure(text="%d stampanti nell'elenco. Seleziona quelle che vuoi (Ctrl o Maiusc per più di una)." % len(self.visibili)
                               if self.visibili else "Nessuna stampante con questi filtri.")
            self.aggiorna_conto()

        def aggiorna_conto(self):
            """Quanti fogli A4 usciranno con la scelta di adesso."""
            if not hasattr(self, "lbl_fogli"):
                return
            n = len([i for i in self.tree.selection() if i in self.visibili])
            if not n:
                self.lbl_fogli.configure(text="")
                return
            fogli = CT.impagina([None] * n, int(self.var_pf.get() or 4), self.var_cosa.get())
            sc = sum(1 for f in fogli if f["tipo"] == "scrivania")
            et = len(fogli) - sc
            parti = []
            if sc:
                parti.append("%d %s di cartellini per la scrivania" % (sc, "foglio" if sc == 1 else "fogli"))
            if et:
                parti.append("%d %s di etichette per le stampanti" % (et, "foglio" if et == 1 else "fogli"))
            self.lbl_fogli.configure(text="%d %s scelte: %s (A4)." % (n, "stampante" if n == 1 else "stampanti", " + ".join(parti)))

        def tutte(self):
            self.tree.selection_set(list(self.visibili))
            self.aggiorna_conto()

        def scelte(self):
            sel = [i for i in self.tree.selection() if i in self.visibili]
            return [self.visibili[i] for i in sel]

        def crea(self, percorso=None):
            scelte = self.scelte()
            if not scelte:
                messagebox.showinfo(APP_NAME, "Seleziona almeno una stampante dall'elenco.", parent=self)
                return None
            if not percorso:
                percorso = filedialog.asksaveasfilename(parent=self, title="Dove salvo i cartellini e le etichette?", defaultextension=".pdf",
                                                        initialfile="Cartellini ed etichette stampanti.pdf", filetypes=[("PDF", "*.pdf")])
            if not percorso:
                return None
            oggi = H.date.today()
            elenco = [CT.contenuto(s, oggi) for s in CT.ordina(scelte)]
            try:
                CT.crea_pdf(percorso, elenco, int(self.var_pf.get() or 4), self.var_cosa.get())
            except Exception as exc:
                messagebox.showerror(APP_NAME, "Non sono riuscito a creare il PDF:\n%s" % exc, parent=self)
                return None
            try:
                H.open_path(percorso)
            except Exception:
                pass
            return percorso

    return {"CartelliniDialog": CartelliniDialog}
