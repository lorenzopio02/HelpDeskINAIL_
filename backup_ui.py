"""La copia di sicurezza automatica sul PC (File › «Copia di sicurezza automatica…»; le regole stanno in backup_auto.py).
  - una copia al giorno, quando apri il programma, nella cartella scelta (di solito dentro OneDrive di lavoro);
  - la prima volta chiede se attivarla; le ultime N copie restano, le più vecchie si tolgono;
  - da qui si fa una copia subito, si vede l'elenco e si può rimettere a posto tutto da una copia (con il «prima» salvato)."""
import datetime
import os
import threading

import backup_auto as BA


def cartella_lavoro(H):
    """Dove propongo la copia: dentro la OneDrive di lavoro di questo PC (vuoto se non c'è)."""
    try:
        import verbali_extra as VX
        return BA.cartella_predefinita(VX.cartelle_onedrive(os.path.expanduser("~")))
    except Exception:
        return ""


def sembra_onedrive_personale(percorso):
    """True se il percorso passa da una cartella «OneDrive» che non è quella di lavoro («OneDrive - …»)."""
    parti = [p for p in str(percorso).replace("\\", "/").split("/") if p]
    return any(p.lower() == "onedrive" for p in parti) and not any(p.lower().startswith("onedrive - ") for p in parti)


def install(H):
    tk, ttk, messagebox, filedialog = H.tk, H.ttk, H.messagebox, H.filedialog
    ModalDialog = H.ModalDialog
    APP_NAME = H.APP_NAME

    def oggi_iso():
        return H.date.today().isoformat()

    def quando_txt(dt):
        return "%02d/%02d/%04d alle %02d:%02d" % (dt.day, dt.month, dt.year, dt.hour, dt.minute)

    def segna_fatta(app, cartella):
        app.settings["backup_ultimo"] = oggi_iso()
        app.settings["backup_cartella"] = cartella
        H.save_settings(app.settings)

    def avvia_in_background(app, cartella):
        """La copia del database si fa subito (è veloce); lo zip con foto e allegati si scrive in un altro filo, così il programma non si blocca.
        -> (filo, esito, finisci) oppure None se la copia del database non è riuscita. finisci() va chiamata a lavoro finito."""
        dati = H.data_dir()
        try:
            tmp = BA.prepara_db(app.db.backup_to, dati)
        except Exception as exc:
            messagebox.showwarning(APP_NAME, "La copia di sicurezza di oggi non è riuscita:\n%s" % exc)
            return None
        esito = {}
        quante = BA.tieni(app.settings)
        adesso = datetime.datetime.now()

        def lavoro():
            try:
                esito["ok"] = BA.scrivi_zip(tmp, dati, cartella, adesso, quante)
            except Exception as exc:
                esito["errore"] = str(exc)

        filo = threading.Thread(target=lavoro, daemon=True)

        def finisci():
            if "ok" in esito:
                segna_fatta(app, cartella)
            elif "errore" in esito:
                messagebox.showwarning(APP_NAME, "La copia di sicurezza di oggi non è riuscita:\n%s\n\nControlla che la cartella esista e che OneDrive sia attivo. "
                                       "Riproverò al prossimo avvio." % esito["errore"])
            return esito

        filo.start()

        def controlla():
            if filo.is_alive():
                try:
                    app.after(700, controlla)
                except Exception:
                    pass
                return
            finisci()

        try:
            app.after(700, controlla)
        except Exception:
            pass
        return filo, esito, finisci

    def controlla_avvio(app, oggi=None, tentativo=0):
        """All'avvio: la prima volta chiede se attivare la copia; poi, una volta al giorno, la fa da sola."""
        oggi = oggi or oggi_iso()
        s = app.settings
        try:
            attivo = str(s.get("backup_attivo", "")).strip()
            if attivo == "0":
                return None
            try:
                if app.grab_current() is not None:           # c'è già una finestra aperta: riprovo tra poco
                    if tentativo < 5:
                        app.after(60000, lambda: controlla_avvio(app, oggi, tentativo + 1))
                    return None
            except Exception:
                pass
            if attivo == "":
                prop = cartella_lavoro(H)
                if not prop:
                    return None                             # senza OneDrive di lavoro non propongo niente (si attiva dal menu File)
                if not messagebox.askyesno(
                        APP_NAME, "Vuoi attivare la copia di sicurezza automatica?\n\n"
                        "Ogni giorno, quando apri il programma, salvo una copia dei tuoi dati (interventi, persone, foto, impostazioni) in:\n%s\n"
                        "e tengo le ultime %d copie.\n\nLa copia contiene i dati delle persone (nomi, matricole, telefoni): per questo la propongo "
                        "solo nella OneDrive di lavoro. Puoi cambiarla o spegnerla da File › Copia di sicurezza automatica." % (prop, BA.TIENI_PREDEFINITO)):
                    s["backup_attivo"] = "0"
                    H.save_settings(s)
                    return None
                s["backup_attivo"] = "1"
                s["backup_cartella"] = prop
                H.save_settings(s)
            if not BA.da_fare(s, oggi):
                return None
            return avvia_in_background(app, s["backup_cartella"].strip())
        except Exception:
            return None

    class BackupDialog(ModalDialog):
        """Accendi o spegni la copia automatica, scegli la cartella, fai una copia subito e rimetti a posto i dati da una copia."""

        def __init__(self, app):
            super().__init__(app, "💾  Copia di sicurezza automatica")
            self.app = app
            self.geometry("820x600")
            self.copie = []
            s = app.settings
            top = ttk.Frame(self, padding=(16, 12, 16, 4))
            top.pack(fill="x")
            ttk.Label(top, text="Una copia al giorno dei tuoi dati: interventi, persone, stampanti, foto, impostazioni e modelli dei verbali. "
                                "I verbali Word/PDF stanno già nella loro cartella.", style="Hint.TLabel", wraplength=780, justify="left").pack(anchor="w")
            ttk.Label(top, text="Attenzione: la copia contiene i dati delle persone (nomi, matricole, telefoni, IMEI). "
                                "Tienila solo nella OneDrive di lavoro («OneDrive - INAIL»), non in quella personale.",
                      foreground=H.RED, wraplength=780, justify="left").pack(anchor="w", pady=(6, 0))
            self.var_attivo = tk.BooleanVar(value=str(s.get("backup_attivo", "")).strip() == "1")
            ttk.Checkbutton(top, text="Fai la copia da sola, una volta al giorno, quando apro il programma", variable=self.var_attivo).pack(anchor="w", pady=(10, 4))
            r1 = ttk.Frame(top)
            r1.pack(fill="x", pady=(2, 2))
            ttk.Label(r1, text="Cartella").pack(side="left")
            self.var_cartella = tk.StringVar(value=(s.get("backup_cartella") or "").strip() or cartella_lavoro(H))
            ttk.Entry(r1, textvariable=self.var_cartella, width=70).pack(side="left", padx=(8, 8), fill="x", expand=True)
            ttk.Button(r1, text="Scegli…", command=self.scegli).pack(side="left")
            r2 = ttk.Frame(top)
            r2.pack(fill="x", pady=(4, 2))
            ttk.Label(r2, text="Tieni le ultime").pack(side="left")
            self.var_tieni = tk.StringVar(value=str(BA.tieni(s)))
            ttk.Combobox(r2, textvariable=self.var_tieni, values=["3", "5", "10", "20", "30", "60"], width=5).pack(side="left", padx=(8, 6))
            ttk.Label(r2, text="copie (le più vecchie si tolgono da sole)").pack(side="left")
            self.lbl_ultima = ttk.Label(top, style="Hint.TLabel")
            self.lbl_ultima.pack(anchor="w", pady=(8, 0))
            fr = ttk.Frame(self, padding=(16, 6, 16, 4))
            fr.pack(fill="both", expand=True)
            self.tree = ttk.Treeview(fr, columns=("quando", "dim"), show="tree headings", selectmode="browse")
            self.tree.heading("#0", text="Copia")
            self.tree.heading("quando", text="Fatta il")
            self.tree.heading("dim", text="Dimensione")
            self.tree.column("#0", width=330, anchor="w")
            self.tree.column("quando", width=200, anchor="w")
            self.tree.column("dim", width=110, anchor="w")
            self.tree.pack(side="left", fill="both", expand=True)
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            sb.pack(side="left", fill="y")
            self.tree.configure(yscrollcommand=sb.set)
            bottom = ttk.Frame(self, padding=(16, 6, 16, 12))
            bottom.pack(fill="x")
            ttk.Button(bottom, text="Chiudi", command=self.destroy).pack(side="right")
            ttk.Button(bottom, text="Salva le impostazioni", style="Save.TButton", command=self.salva).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Fai una copia adesso", command=self.adesso).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Ripristina da una copia…", command=self.ripristina).pack(side="left")
            ttk.Button(bottom, text="Apri la cartella", command=self.apri_cartella).pack(side="left", padx=(8, 0))
            self.riempi()

        # ---- elenco ----
        def riempi(self):
            for iid in list(self.tree.get_children()):
                self.tree.delete(iid)
            cart = self.var_cartella.get().strip()
            self.copie = BA.elenco_copie(cart) if cart else []
            for i, c in enumerate(self.copie):
                self.tree.insert("", "end", iid="c%d" % i, text=c["nome"], values=(quando_txt(c["quando"]), BA.descrivi_byte(c["byte"])))
            ult = (self.app.settings.get("backup_ultimo") or "").strip()
            if self.copie:
                testo = "Ultima copia nella cartella: %s." % quando_txt(self.copie[0]["quando"])
            elif cart:
                testo = "In questa cartella non ci sono ancora copie."
            else:
                testo = "Scegli una cartella: senza, la copia non si può fare."
            if ult:
                testo += "  Ultima copia automatica segnata: %s." % ult
            self.lbl_ultima.configure(text=testo)

        def scegli(self):
            d = filedialog.askdirectory(parent=self, title="In quale cartella salvo le copie?", mustexist=False)
            if d:
                self.var_cartella.set(os.path.normpath(d))
                self.riempi()

        def _controlla_cartella(self, cart):
            """True se posso usarla (se sembra OneDrive personale chiede conferma)."""
            if not cart:
                messagebox.showinfo(APP_NAME, "Scegli prima la cartella dove salvare le copie.", parent=self)
                return False
            if sembra_onedrive_personale(cart) and not messagebox.askyesno(
                    APP_NAME, "Questa cartella sembra la OneDrive PERSONALE, non quella di lavoro.\n\nLa copia contiene i dati delle persone: "
                    "è meglio tenerla nella OneDrive di lavoro (OneDrive - INAIL).\n\nVuoi usarla lo stesso?", parent=self):
                return False
            return True

        def salva(self):
            cart = self.var_cartella.get().strip()
            attivo = self.var_attivo.get()
            if attivo and not self._controlla_cartella(cart):
                return False
            s = self.app.settings
            s["backup_attivo"] = "1" if attivo else "0"
            s["backup_cartella"] = cart
            s["backup_tieni"] = str(BA.tieni({"backup_tieni": self.var_tieni.get()}))
            H.save_settings(s)
            self.var_tieni.set(s["backup_tieni"])
            return True

        def adesso(self, adesso=None):
            cart = self.var_cartella.get().strip()
            if not self._controlla_cartella(cart):
                return None
            try:
                r = BA.crea_backup(self.app.db.backup_to, H.data_dir(), cart, adesso or datetime.datetime.now(),
                                   BA.tieni({"backup_tieni": self.var_tieni.get()}))
            except Exception as exc:
                messagebox.showerror(APP_NAME, "La copia non è riuscita:\n%s" % exc, parent=self)
                return None
            if os.path.normcase(os.path.normpath(cart)) == os.path.normcase(os.path.normpath((self.app.settings.get("backup_cartella") or "").strip() or "?")):
                segna_fatta(self.app, cart)
            self.riempi()
            messagebox.showinfo(APP_NAME, "Copia salvata:\n%s\n(%s, %d file)%s" % (
                r["percorso"], BA.descrivi_byte(r["byte"]), r["file"],
                ("\n\nTolte %d copie più vecchie." % len(r["tolti"])) if r["tolti"] else ""), parent=self)
            return r

        def apri_cartella(self):
            cart = self.var_cartella.get().strip()
            if cart and os.path.isdir(cart):
                try:
                    H.open_path(cart)
                except Exception:
                    pass
            else:
                messagebox.showinfo(APP_NAME, "La cartella non c'è ancora.", parent=self)

        def ripristina(self, percorso=None):
            """Rimette a posto TUTTI i dati da una copia. Prima la controllo; poi tengo da parte quello che c'è adesso."""
            if not percorso:
                sel = self.tree.selection()
                if sel and sel[0].startswith("c") and int(sel[0][1:]) < len(self.copie):
                    percorso = self.copie[int(sel[0][1:])]["percorso"]
                else:
                    percorso = filedialog.askopenfilename(parent=self, title="Quale copia ripristino?", filetypes=[("Copia di sicurezza", "*.zip")])
            if not percorso:
                return None
            ok, msg, info = BA.verifica_zip(percorso)
            if not ok:
                messagebox.showerror(APP_NAME, "Questa copia non si può usare:\n%s\n\nI tuoi dati non sono stati toccati." % msg, parent=self)
                return None
            quando = info.get("quando") or "data non indicata"
            if not messagebox.askyesno(
                    APP_NAME, "Sto per sostituire TUTTI i dati di adesso con quelli della copia (%s).\n\n"
                    "Quello che c'è adesso lo tengo da parte (cartella «_prima_del_ripristino» e cartelle «…_prima_del_ripristino_…» "
                    "dentro la cartella dei dati), così puoi tornare indietro.\n\nIl programma si chiude: riaprilo dopo.\n\nVuoi continuare?" % quando,
                    parent=self, default="no"):
                return None
            try:
                self.app.db.conn.close()                       # il database va chiuso prima di sostituirlo
            except Exception:
                pass
            try:
                r = BA.ripristina(percorso, H.data_dir())
            except Exception as exc:
                messagebox.showerror(APP_NAME, "Il ripristino non è riuscito:\n%s\n\nIl programma si chiude: riaprilo e controlla i dati "
                                     "(quelli di prima sono in «_prima_del_ripristino»)." % exc)
                self.app.destroy()
                return None
            messagebox.showinfo(APP_NAME, "Fatto: i dati sono tornati come nella copia.\n\nQuelli di prima sono qui:\n%s\n\n"
                                "Ora il programma si chiude: riaprilo." % r["salvato"])
            self.app.destroy()
            return r

    return {"BackupDialog": BackupDialog, "backup_avvio": controlla_avvio, "backup_in_background": avvia_in_background}
