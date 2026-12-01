"""La cartella di scambio col telefono sul PC (File › «Cartella di scambio col telefono (OneDrive)…»; le regole stanno in scambio_auto.py).
  - il PC salva da solo il file per il telefono nella cartella (dentro la OneDrive di lavoro), dalle 8 alle 18, solo se è cambiato qualcosa;
  - ogni minuto guarda se il telefono ci ha messo un file nuovo: lo importa da solo e lo sposta in «Importati»;
  - alla chiusura del programma, se è cambiato qualcosa, aggiorna il file per il telefono;
  - da qui si può fare tutto anche a mano, subito."""
import datetime
import json
import os
import time

import scambio_auto as SA

MINUTO = 60 * 1000


def cartella_lavoro(H):
    """Dove propongo la cartella: dentro la OneDrive di lavoro di questo PC (vuoto se non c'è)."""
    try:
        import verbali_extra as VX
        return SA.cartella_predefinita(VX.cartelle_onedrive(os.path.expanduser("~")))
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

    def impronta_dati(app):
        """Com'è fatto l'archivio adesso: quante righe sono state toccate in questa sessione e quando è stato salvato l'ultimo
        file delle impostazioni. Se è uguale a prima non è cambiato niente e non serve nemmeno ricostruire il file."""
        try:
            tc = app.db.conn.total_changes
        except Exception:
            tc = None
        try:
            mt = os.path.getmtime(H.settings_path())
        except OSError:
            mt = 0
        return (tc, mt)

    def salva_impostazioni(app):
        H.save_settings(app.settings)

    # ------------------------------------------------------------------ PC -> telefono
    def salva_per_telefono(app, forza=False, subito=False, adesso=None):
        """Scrive il file per il telefono nella cartella di scambio.
        forza = lo scrive comunque; subito = salta il controllo dell'orario e dei minuti (ma non quello «è cambiato qualcosa?»).
        -> {"ok": bool, "scritto": bool, "saltato": motivo, "motivo": errore, "percorso", "byte", "foto", "utenti", "interventi"}"""
        s = app.settings
        adesso = adesso or datetime.datetime.now()
        cart = SA.cartella(s)
        if not cart:
            return {"ok": False, "motivo": "Non hai ancora scelto la cartella."}
        dest = SA.percorso_per_telefono(cart)
        if not forza:
            if not subito:
                if not SA.in_orario(adesso):
                    return {"ok": True, "saltato": "fuori orario"}
                if not SA.passato_abbastanza(s.get("scambio_ultimo"), adesso, SA.intervallo(s)):
                    return {"ok": True, "saltato": "troppo presto"}
            if app._scambio_fp is not None and app._scambio_fp == impronta_dati(app) and os.path.isfile(dest):
                return {"ok": True, "saltato": "niente di nuovo"}
        foto = SA.flag(s, "scambio_foto", True)
        try:
            data, n_foto = H.build_phone_export(app.db, with_photos=foto, settings=s)
        except Exception as exc:
            return {"ok": False, "motivo": "Non sono riuscito a preparare i dati: %s" % exc}
        da_scrivere = data
        if s.get("file_protetti") == "1" and app.sec_attiva():
            if not app._pw and not forza:
                return {"ok": False, "motivo": "I file sono protetti con password: per scrivere quello per il telefono serve la password "
                                               "di questa sessione. Usa «Salva il file per il telefono adesso» e scrivila."}
            da_scrivere = app.proteggi_file(data)
            if da_scrivere is None:
                return {"ok": False, "motivo": "Operazione annullata."}
        imp = SA.impronta(data)
        scritto = forza or imp != s.get("scambio_impronta") or not os.path.isfile(dest)
        byte = os.path.getsize(dest) if os.path.isfile(dest) else 0
        if scritto:
            try:
                dest, byte = SA.scrivi_per_telefono(cart, json.dumps(da_scrivere, ensure_ascii=False))
            except OSError as exc:
                return {"ok": False, "motivo": "Non riesco a scrivere nella cartella «%s»: %s" % (cart, exc)}
            s["scambio_impronta"] = imp
        s["scambio_ultimo"] = adesso.strftime(SA.FORMATO_DATA)
        salva_impostazioni(app)
        app._scambio_fp = impronta_dati(app)           # dopo aver salvato: così le mie stesse scritture non sembrano novità
        return {"ok": True, "scritto": scritto, "percorso": dest, "byte": byte, "foto": n_foto, "con_foto": foto,
                "utenti": len(data.get("utenti", [])), "interventi": len(data.get("interventi", [])),
                "stampanti": len(data.get("stampanti", [])), "protetto": da_scrivere is not data}

    # ------------------------------------------------------------------ telefono -> PC
    def importa_dalla_cartella(app, forza=False, adesso=None):
        """Importa i file arrivati dal telefono nella cartella di scambio e li sposta in «Importati».
        -> {"importati": n, "righe": [..], "falliti": [(nome, errore)], "spostamenti_falliti": n}"""
        s = app.settings
        adesso = adesso or datetime.datetime.now()
        out = {"importati": 0, "righe": [], "riepiloghi": [], "falliti": [], "spostamenti_falliti": 0}
        cart = SA.cartella(s)
        if not cart or not os.path.isdir(cart):
            return out
        for p in SA.file_dal_telefono(cart, None, 0 if forza else SA.ATTESA_FILE):
            try:
                firma = SA.firma_file(p)
            except OSError:
                continue
            if firma in app._scambio_falliti:
                continue
            try:
                r = app.import_from_phone(path=p, auto=True)
            except Exception as exc:                     # un file strano non deve fermare il controllo
                r = {"ok": False, "errore": "errore imprevisto: %s" % exc}
            if r and r.get("ok"):
                out["importati"] += 1
                riep = SA.riga_riepilogo(r["res"])
                out["righe"].append("%s: %s" % (os.path.basename(p), riep))
                out["riepiloghi"].append(riep)
                try:
                    SA.sposta_importato(p)
                except OSError:
                    out["spostamenti_falliti"] += 1
                    app._scambio_falliti.add(firma)       # è già dentro: non lo importo una seconda volta ogni minuto
                continue
            errore = (r or {}).get("errore") or "non sono riuscito a leggerlo"
            ancora_in_arrivo = False
            try:
                ancora_in_arrivo = (time.time() - os.path.getmtime(p)) < SA.RECENTE and not forza
            except OSError:
                pass
            if not ancora_in_arrivo:                      # se è appena arrivato può essere ancora in sincronizzazione: riprovo tra un minuto
                app._scambio_falliti.add(firma)
                out["falliti"].append((os.path.basename(p), errore))
        if out["importati"]:
            s["scambio_import"] = adesso.strftime(SA.FORMATO_DATA)
            s["scambio_note"] = "; ".join(out["righe"])[:400]
            salva_impostazioni(app)
            app._scambio_fp = None                        # l'importazione ha cambiato i dati: il file per il telefono va rifatto
            try:
                app.set_status("Dal telefono: " + "; ".join(out["righe"]))
            except Exception:
                pass
        return out

    # ------------------------------------------------------------------ gli avvisi sul PC
    def lampeggia_barra(app):
        """Fa lampeggiare il programma sulla barra di Windows finché non lo guardi (solo Windows; se non riesce, pazienza)."""
        if os.name != "nt":
            return False
        try:
            import ctypes
            from ctypes import wintypes

            class FLASHWINFO(ctypes.Structure):
                _fields_ = [("cbSize", wintypes.UINT), ("hwnd", wintypes.HWND), ("dwFlags", wintypes.DWORD),
                            ("uCount", wintypes.UINT), ("dwTimeout", wintypes.DWORD)]
            user32 = ctypes.windll.user32
            hwnd = user32.GetParent(app.winfo_id()) or app.winfo_id()
            info = FLASHWINFO(ctypes.sizeof(FLASHWINFO), hwnd, 0x0F, 4, 0)       # barra + finestra, fino a quando torna in primo piano
            user32.FlashWindowEx(ctypes.byref(info))
            return True
        except Exception:
            return False

    def suono_avviso():
        if os.name != "nt":
            return False
        try:
            import winsound
            winsound.MessageBeep(winsound.MB_ICONASTERISK)
            return True
        except Exception:
            return False

    def area_utile(app):
        """(sinistra, alto, destra, basso) dello schermo senza la barra di Windows; se non lo so, tolgo 48 pixel in basso."""
        if os.name == "nt":
            try:
                import ctypes
                from ctypes import wintypes
                r = wintypes.RECT()
                if ctypes.windll.user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(r), 0):       # SPI_GETWORKAREA
                    return r.left, r.top, r.right, r.bottom
            except Exception:
                pass
        return 0, 0, app.winfo_screenwidth(), app.winfo_screenheight() - 48

    def chiudi_avviso(app):
        w = getattr(app, "_scambio_avviso_win", None)
        app._scambio_avviso_win = None
        if w is not None:
            try:
                w.destroy()
            except Exception:
                pass

    def mostra_avviso(app, titolo, testo, azione=None, etichetta="Importa ora", secondi=SA.SECONDI_AVVISO):
        """La finestrella in basso a destra: non blocca niente, si chiude da sola. Se c'è già un avviso lo sostituisce."""
        chiudi_avviso(app)
        w = tk.Toplevel(app)
        app._scambio_avviso_win = w
        try:
            w.withdraw()
        except Exception:
            pass
        try:
            w.overrideredirect(True)
            w.attributes("-topmost", True)
        except Exception:
            pass
        w.configure(bg=H.NAVY)
        corpo = tk.Frame(w, bg=H.WHITE, padx=14, pady=10)
        corpo.pack(padx=2, pady=2)
        tk.Label(corpo, text="📲  " + titolo, bg=H.WHITE, fg=H.NAVY, font=("Segoe UI", 11, "bold"),
                 anchor="w", justify="left", wraplength=360).pack(anchor="w", fill="x")
        if testo:
            tk.Label(corpo, text=testo, bg=H.WHITE, fg="#222222", font=("Segoe UI", 10), anchor="w", justify="left",
                     wraplength=360).pack(anchor="w", fill="x", pady=(6, 0))
        riga = tk.Frame(corpo, bg=H.WHITE)
        riga.pack(fill="x", pady=(10, 0))

        def _azione():
            chiudi_avviso(app)
            if azione:
                try:
                    azione()
                except Exception:
                    pass
        if azione:
            tk.Button(riga, text=etichetta, command=_azione, bg=H.GREEN, fg=H.WHITE, relief="flat", padx=12, pady=3,
                      font=("Segoe UI", 10, "bold"), cursor="hand2").pack(side="left")
        tk.Button(riga, text="Chiudi", command=lambda: chiudi_avviso(app), relief="flat", padx=12, pady=3,
                  font=("Segoe UI", 10), cursor="hand2").pack(side="right")
        w.update_idletasks()
        larg, alto = w.winfo_reqwidth(), w.winfo_reqheight()
        sx, sy, dx, dy = area_utile(app)
        w.geometry("+%d+%d" % (max(sx, dx - larg - 16), max(sy, dy - alto - 16)))
        w.deiconify()
        w.lift()
        w.after(max(1, int(secondi)) * 1000, lambda: chiudi_avviso(app) if getattr(app, "_scambio_avviso_win", None) is w else None)
        return w

    def avvisa(app, titolo, testo, azione=None, etichetta="Importa ora", prova=False):
        """Registra l'avviso (gli ultimi 20 si vedono nelle prove) e prova a mostrarlo, con suono e barra che lampeggia.
        Se la finestrella non si apre scrive almeno nella riga in basso: un avviso non deve mai rompere il resto."""
        if not prova and not SA.avviso_acceso(app.settings):
            return False
        reg = getattr(app, "_scambio_avvisi", None)
        if reg is None:
            reg = app._scambio_avvisi = []
        reg.append({"quando": datetime.datetime.now().strftime(SA.FORMATO_DATA), "titolo": titolo, "testo": testo})
        del reg[:-20]
        mostrato = False
        try:
            mostra_avviso(app, titolo, testo, azione, etichetta)
            mostrato = True
        except Exception:
            try:
                app.set_status(titolo + (": " + testo.replace("\n", " · ") if testo else ""))
            except Exception:
                pass
        suono_avviso()
        lampeggia_barra(app)
        return mostrato

    def avvisa_da_importare(app, adesso_ts=None):
        """Modo «avvisami e basta»: se nella cartella c'è qualcosa del telefono, lo dice (con il pulsante «Importa ora») e non
        importa niente. Per lo stesso file non ripete l'avviso ogni minuto: lo ripete ogni SA.RIAVVISA minuti finché non lo importi.
        -> elenco dei nomi dei file che aspettano"""
        s = app.settings
        cart = SA.cartella(s)
        adesso_ts = time.time() if adesso_ts is None else adesso_ts
        noti = getattr(app, "_scambio_avvisati", None)
        if noti is None:
            noti = app._scambio_avvisati = {}
        in_attesa = []
        da_dire = False
        for p in SA.file_dal_telefono(cart, None, SA.ATTESA_FILE):
            try:
                firma = SA.firma_file(p)
            except OSError:
                continue
            if firma in app._scambio_falliti:
                continue
            in_attesa.append((os.path.basename(p), firma))
        for _, firma in in_attesa:
            if SA.da_riavvisare(noti.get(firma), adesso_ts):
                da_dire = True
        for _, firma in in_attesa:
            if da_dire:
                noti[firma] = adesso_ts
        nomi = [n for n, _ in in_attesa]
        if nomi and da_dire:
            titolo, testo = SA.avviso_da_importare(nomi)
            avvisa(app, titolo, testo, azione=lambda: importa_da_avviso(app), etichetta="Importa ora")
            try:
                app.set_status("%s (%d file): File › Cartella di scambio col telefono › Importa adesso." % (titolo, len(nomi)), H.RED)
            except Exception:
                pass
        return nomi

    def importa_da_avviso(app):
        """Il pulsante «Importa ora» dell'avviso."""
        try:
            if app.grab_current() is not None:
                app.set_status("Chiudi prima la finestra aperta, poi importa dall'avviso o da File › Cartella di scambio col telefono.", H.RED)
                return None
        except Exception:
            pass
        r = importa_dalla_cartella(app)
        if r["falliti"]:
            avvisa_falliti(app, r["falliti"])
        novita = [x for x in r["riepiloghi"] if x != SA.NIENTE_DI_NUOVO]
        if novita:
            titolo, testo = SA.avviso_importato(novita)
            avvisa(app, titolo, testo)
        return r

    def avvisa_falliti(app, falliti, parent=None):
        """Una finestra per ogni file che non si è importato: dice perché e che il file è rimasto dov'era."""
        extra = {"parent": parent} if parent is not None else {}
        for nome, errore in falliti:
            messagebox.showwarning(
                APP_NAME, "Il file «%s» nella cartella di scambio non si è importato:\n%s\n\nResta dov'è. Se lo ricrei dal telefono lo importo "
                "da solo; oppure usa File › Importa dati dal telefono." % (nome, errore), **extra)

    # ------------------------------------------------------------------ il controllo ogni minuto
    def tick(app, adesso=None):
        """Un giro: importa quello che è arrivato, poi (se serve) aggiorna il file per il telefono. Non fa niente se è spento
        o se c'è una finestra aperta (non voglio cambiare i dati mentre lavori)."""
        s = app.settings
        if not SA.attivo(s):
            return None
        try:
            if app.grab_current() is not None:
                return None
        except Exception:
            pass
        cart = SA.cartella(s)
        if not os.path.isdir(cart):
            return {"cartella_mancante": True}
        esito = {}
        if SA.flag(s, "scambio_auto_import", True):
            if SA.chiedi_prima(s):
                esito["da_importare"] = avvisa_da_importare(app)
            else:
                esito["import"] = importa_dalla_cartella(app, adesso=adesso)
                novita = [x for x in esito["import"]["riepiloghi"] if x != SA.NIENTE_DI_NUOVO]
                if novita:
                    titolo, testo = SA.avviso_importato(novita)
                    avvisa(app, titolo, testo)
                if esito["import"]["falliti"]:
                    avvisa_falliti(app, esito["import"]["falliti"])
        if SA.flag(s, "scambio_export", True):
            esito["export"] = salva_per_telefono(app, adesso=adesso)
            if not esito["export"].get("ok") and esito["export"].get("motivo") and getattr(app, "_scambio_ultimo_errore", "") != esito["export"]["motivo"]:
                app._scambio_ultimo_errore = esito["export"]["motivo"]
                try:
                    app.set_status("Scambio col telefono: " + esito["export"]["motivo"], H.RED)
                except Exception:
                    pass
        return esito

    def ciclo(app):
        """Il giro ogni minuto: sbagliare qui non deve mai fermare il programma, e il giro dopo parte comunque."""
        try:
            tick(app)
        except Exception:
            pass
        try:
            app._scambio_job = app.after(MINUTO, lambda: ciclo(app))
        except Exception:
            app._scambio_job = None

    def avvia_ciclo(app):
        """Fa partire il giro ogni minuto (una sola volta)."""
        if getattr(app, "_scambio_job", None) is None:
            try:
                app._scambio_job = app.after(MINUTO, lambda: ciclo(app))
            except Exception:
                app._scambio_job = None

    def chiusura(app):
        """Alla chiusura: se in questa sessione è cambiato qualcosa, il file per il telefono si aggiorna prima di uscire."""
        s = app.settings
        if not SA.attivo(s) or not SA.flag(s, "scambio_export", True) or not os.path.isdir(SA.cartella(s)):
            return None
        fp = impronta_dati(app)
        cambiato = (fp[0] or 0) > 0 if app._scambio_fp is None else fp != app._scambio_fp
        if not cambiato:
            return None
        return salva_per_telefono(app, subito=True)

    def controlla_avvio(app):
        """All'avvio: la prima volta propone la cartella di scambio (solo se c'è la OneDrive di lavoro); se è accesa fa partire il controllo."""
        try:
            s = app.settings
            if str(s.get("scambio_attivo", "")).strip() == "":
                try:
                    if app.grab_current() is not None:
                        app.after(60000, lambda: controlla_avvio(app))
                        return None
                except Exception:
                    pass
                prop = cartella_lavoro(H)
                if not prop:
                    return None                         # senza OneDrive di lavoro non propongo niente (si attiva dal menu File)
                if not messagebox.askyesno(
                        APP_NAME, "Vuoi attivare lo scambio automatico col telefono?\n\n"
                        "Il programma salva da solo il file per il telefono, e legge da solo i file che il telefono ci mette, in:\n%s\n\n"
                        "Il file contiene i dati delle persone e le foto: per questo propongo solo la OneDrive di lavoro. "
                        "Puoi cambiare tutto o spegnerlo da File › Cartella di scambio col telefono." % prop):
                    s["scambio_attivo"] = "0"
                    salva_impostazioni(app)
                    return None
                s["scambio_attivo"] = "1"
                s["scambio_cartella"] = prop
                salva_impostazioni(app)
                messagebox.showinfo(APP_NAME, "Scambio attivato.\n\nSul telefono: Scambio › Prepara file per il PC › «Salva su File» › "
                                    "cartella «%s» dentro OneDrive. Il PC lo importa da solo.\n\nTutti i dettagli in File › Cartella di scambio "
                                    "col telefono." % SA.NOME_CARTELLA)
            if SA.attivo(s):
                avvia_ciclo(app)
                return ciclo_subito(app)
        except Exception:
            return None
        return None

    def ciclo_subito(app):
        """Il primo giro subito dopo l'avvio (poi ogni minuto)."""
        try:
            return tick(app)
        except Exception:
            return None

    # ------------------------------------------------------------------ la finestra
    class ScambioDialog(ModalDialog):
        """Accendi o spegni lo scambio, scegli la cartella, salva o importa subito, guarda cosa è successo."""

        def __init__(self, app):
            super().__init__(app, "📲  Cartella di scambio col telefono")
            self.app = app
            self.geometry("860x760")
            s = app.settings
            top = ttk.Frame(self, padding=(16, 12, 16, 4))
            top.pack(fill="x")
            ttk.Label(top, text="Il programma salva da solo il file per il telefono in una cartella di OneDrive e legge da solo i file che "
                                "il telefono ci mette: niente più email e niente più file da salvare e riallegare.",
                      style="Hint.TLabel", wraplength=820, justify="left").pack(anchor="w")
            ttk.Label(top, text="Attenzione: i file contengono i dati delle persone e le foto. Tieni la cartella solo nella OneDrive di "
                                "lavoro («OneDrive - INAIL»), non in quella personale.",
                      foreground=H.RED, wraplength=820, justify="left").pack(anchor="w", pady=(6, 0))
            self.var_attivo = tk.BooleanVar(value=str(s.get("scambio_attivo", "")).strip() == "1")
            ttk.Checkbutton(top, text="Usa lo scambio con questa cartella", variable=self.var_attivo).pack(anchor="w", pady=(10, 4))
            r1 = ttk.Frame(top)
            r1.pack(fill="x", pady=(2, 2))
            ttk.Label(r1, text="Cartella").pack(side="left")
            self.var_cartella = tk.StringVar(value=SA.cartella(s) or cartella_lavoro(H))
            ttk.Entry(r1, textvariable=self.var_cartella, width=70).pack(side="left", padx=(8, 8), fill="x", expand=True)
            ttk.Button(r1, text="Scegli…", command=self.scegli).pack(side="left")
            self.var_export = tk.BooleanVar(value=SA.flag(s, "scambio_export", True))
            r2 = ttk.Frame(top)
            r2.pack(fill="x", pady=(8, 2))
            ttk.Checkbutton(r2, text="Salva da solo il file per il telefono (dalle %d alle %d, solo se è cambiato qualcosa), ogni"
                            % (SA.ORA_INIZIO, SA.ORA_FINE), variable=self.var_export).pack(side="left")
            self.var_minuti = tk.StringVar(value=str(SA.intervallo(s)))
            ttk.Combobox(r2, textvariable=self.var_minuti, values=[str(x) for x in SA.INTERVALLI], width=4).pack(side="left", padx=(6, 6))
            ttk.Label(r2, text="minuti").pack(side="left")
            self.var_foto = tk.BooleanVar(value=SA.flag(s, "scambio_foto", True))
            ttk.Checkbutton(top, text="Metti nel file anche le foto (il file è più pesante, ma sul telefono vedi tutto quello che vedi sul PC)",
                            variable=self.var_foto).pack(anchor="w", pady=(4, 2))
            self.var_import = tk.BooleanVar(value=SA.flag(s, "scambio_auto_import", True))
            ttk.Checkbutton(top, text="Controlla da solo, ogni minuto, se dal telefono è arrivato un file nuovo",
                            variable=self.var_import).pack(anchor="w", pady=(2, 2))
            self.var_avviso = tk.BooleanVar(value=SA.avviso_acceso(s))
            ttk.Checkbutton(top, text="Quando arriva qualcosa dal telefono, mostra un avviso in basso a destra (con un suono)",
                            variable=self.var_avviso).pack(anchor="w", padx=(22, 0), pady=(0, 2))
            self.var_chiedi = tk.BooleanVar(value=SA.chiedi_prima(s))
            ttk.Checkbutton(top, text="Non importare da solo: avvisami che c'è qualcosa da importare e importo io, premendo «Importa ora»",
                            variable=self.var_chiedi).pack(anchor="w", padx=(22, 0), pady=(0, 2))
            ttk.Label(top, text="Mentre è aperta una finestra come questa, il programma non importa e non salva da solo: lo fa appena la chiudi. "
                                "Quando chiudi il programma, se è cambiato qualcosa aggiorna il file per il telefono.",
                      style="Hint.TLabel", wraplength=820, justify="left").pack(anchor="w", pady=(2, 0))
            st = ttk.LabelFrame(self, text="Com'è la situazione", padding=(12, 8))
            st.pack(fill="x", padx=16, pady=(10, 4))
            self.lbl_file = ttk.Label(st, justify="left", wraplength=800)
            self.lbl_file.pack(anchor="w")
            self.lbl_arrivo = ttk.Label(st, justify="left", wraplength=800)
            self.lbl_arrivo.pack(anchor="w", pady=(4, 0))
            self.lbl_attesa = ttk.Label(st, justify="left", wraplength=800)
            self.lbl_attesa.pack(anchor="w", pady=(4, 0))
            how = ttk.LabelFrame(self, text="Sul telefono", padding=(12, 8))
            how.pack(fill="x", padx=16, pady=(6, 4))
            ttk.Label(how, justify="left", wraplength=800, text=(
                "• Dal telefono al PC: nell'app Help Desk, Scambio › «Prepara file per il PC», poi nel foglio che si apre scegli «Salva su File» "
                "e la cartella «%s» dentro OneDrive. Il PC lo importa da solo entro un minuto e lo sposta nella sottocartella «%s».\n"
                "• Dal PC al telefono: apri OneDrive con SAFARI (non con l'app OneDrive: la protezione aziendale cifra i file e l'app Help Desk "
                "non li legge), entra nella cartella, scarica «%s»; poi nell'app Help Desk: Scambio › «Ricevi dal PC». "
                "Sotto il pulsante l'app scrive quando è stato creato il file, così vedi subito se è quello giusto."
                % (SA.NOME_CARTELLA, SA.CARTELLA_FATTI, SA.FILE_PER_TELEFONO))).pack(anchor="w")
            bottom = ttk.Frame(self, padding=(16, 10, 16, 12))
            bottom.pack(fill="x", side="bottom")
            ttk.Button(bottom, text="Chiudi", command=self.destroy).pack(side="right")
            ttk.Button(bottom, text="Salva le impostazioni", style="Save.TButton", command=self.salva).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Importa adesso dalla cartella", command=self.importa_adesso).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Salva il file per il telefono adesso", command=self.salva_adesso).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Apri la cartella", command=self.apri_cartella).pack(side="left")
            ttk.Button(bottom, text="Prova l'avviso", command=self.prova_avviso).pack(side="left", padx=(8, 0))
            self.riempi()

        # ---- informazioni ----
        def riempi(self):
            s = self.app.settings
            cart = self.var_cartella.get().strip()
            dest = SA.percorso_per_telefono(cart) if cart else ""
            if dest and os.path.isfile(dest):
                try:
                    quando = datetime.datetime.fromtimestamp(os.path.getmtime(dest)).strftime(SA.FORMATO_DATA)
                    testo = "File per il telefono: aggiornato il %s (%s)." % (SA.quando_txt(quando), SA.descrivi_byte(os.path.getsize(dest)))
                except OSError:
                    testo = "File per il telefono: c'è, ma non riesco a leggerne la data."
            elif cart:
                testo = "File per il telefono: non è ancora stato creato. Premi «Salva il file per il telefono adesso»."
            else:
                testo = "Scegli una cartella: senza, lo scambio non può partire."
            self.lbl_file.configure(text=testo)
            ult = SA.quando_txt(s.get("scambio_import"))
            note = (s.get("scambio_note") or "").strip()
            self.lbl_arrivo.configure(text=("Ultima importazione dal telefono: %s.%s" % (ult, ("\n" + note) if note else "")) if ult
                                      else "Dal telefono non è ancora arrivato niente.")
            n = len(SA.file_dal_telefono(cart, None, 0)) if cart and os.path.isdir(cart) else 0
            self.lbl_attesa.configure(text=("Nella cartella ci sono %d file del telefono ancora da importare." % n) if n
                                      else "Nella cartella non ci sono file del telefono da importare.")

        def scegli(self):
            d = filedialog.askdirectory(parent=self, title="Quale cartella uso per lo scambio?", mustexist=False)
            if d:
                self.var_cartella.set(os.path.normpath(d))
                self.riempi()

        def _controlla_cartella(self, cart):
            """True se posso usarla (se sembra OneDrive personale chiede conferma)."""
            if not cart:
                messagebox.showinfo(APP_NAME, "Scegli prima la cartella dello scambio.", parent=self)
                return False
            if sembra_onedrive_personale(cart) and not messagebox.askyesno(
                    APP_NAME, "Questa cartella sembra la OneDrive PERSONALE, non quella di lavoro.\n\nI file contengono i dati delle persone e le foto: "
                    "è meglio tenerli nella OneDrive di lavoro (OneDrive - INAIL).\n\nVuoi usarla lo stesso?", parent=self):
                return False
            return True

        def salva(self):
            cart = self.var_cartella.get().strip()
            attivo = self.var_attivo.get()
            if attivo and not self._controlla_cartella(cart):
                return False
            s = self.app.settings
            s["scambio_attivo"] = "1" if attivo else "0"
            s["scambio_cartella"] = cart
            s["scambio_export"] = "1" if self.var_export.get() else "0"
            s["scambio_auto_import"] = "1" if self.var_import.get() else "0"
            s["scambio_avviso"] = "1" if self.var_avviso.get() else "0"
            s["scambio_chiedi"] = "1" if self.var_chiedi.get() else "0"
            s["scambio_foto"] = "1" if self.var_foto.get() else "0"
            s["scambio_intervallo"] = str(SA.intervallo({"scambio_intervallo": self.var_minuti.get()}))
            self.var_minuti.set(s["scambio_intervallo"])
            salva_impostazioni(self.app)
            self.app._scambio_fp = None                 # impostazioni cambiate (foto sì/no, cartella): al prossimo giro ricontrollo
            if SA.attivo(s):
                avvia_ciclo(self.app)
            self.riempi()
            return True

        def salva_adesso(self):
            cart = self.var_cartella.get().strip()
            if not self._controlla_cartella(cart):
                return None
            if not self.salva():
                return None
            r = salva_per_telefono(self.app, forza=True)
            self.riempi()
            if not r.get("ok"):
                messagebox.showerror(APP_NAME, r.get("motivo") or "Non sono riuscito a salvare il file.", parent=self)
                return r
            messagebox.showinfo(APP_NAME, "File per il telefono salvato:\n%s\n\n%s, %d utenti, %d interventi, %d foto, %d stampanti%s.\n\n"
                                "Sul telefono: apri OneDrive con Safari, scarica il file, poi Scambio › Ricevi dal PC."
                                % (r["percorso"], SA.descrivi_byte(r["byte"]), r["utenti"], r["interventi"], r["foto"], r["stampanti"],
                                   " (file PROTETTO: sul telefono chiede la password)" if r.get("protetto") else ""), parent=self)
            return r

        def importa_adesso(self):
            cart = self.var_cartella.get().strip()
            if not self._controlla_cartella(cart):
                return None
            if not self.salva():
                return None
            r = importa_dalla_cartella(self.app, forza=True)
            self.riempi()
            if r["falliti"]:
                avvisa_falliti(self.app, r["falliti"], parent=self)
            if r["importati"]:
                messagebox.showinfo(APP_NAME, "Importati %d file dal telefono:\n\n%s\n\nI file sono stati spostati nella sottocartella «%s»."
                                    % (r["importati"], "\n".join(r["righe"]), SA.CARTELLA_FATTI), parent=self)
            elif not r["falliti"]:
                messagebox.showinfo(APP_NAME, "Nella cartella non ci sono file nuovi del telefono (quelli che iniziano con «%s»)." % SA.PREFISSO_TELEFONO, parent=self)
            return r

        def prova_avviso(self):
            """Mostra un avviso di prova (anche se gli avvisi sono spenti): serve a vedere subito se sul tuo PC si vede e si sente."""
            titolo, testo = SA.avviso_prova()
            ok = avvisa(self.app, titolo, testo, prova=True)
            if not ok:
                messagebox.showinfo(APP_NAME, "La finestrella non si è aperta su questo PC. Gli avvisi arrivano comunque nella riga in basso "
                                    "del programma.", parent=self)
            return ok

        def apri_cartella(self):
            cart = self.var_cartella.get().strip()
            if cart and os.path.isdir(cart):
                try:
                    H.open_path(cart)
                except Exception:
                    pass
            else:
                messagebox.showinfo(APP_NAME, "La cartella non c'è ancora: si crea da sola al primo salvataggio.", parent=self)

    return {"ScambioDialog": ScambioDialog, "scambio_avvio": controlla_avvio, "scambio_chiusura": chiusura,
            "scambio_tick": tick, "scambio_salva": salva_per_telefono, "scambio_importa": importa_dalla_cartella,
            "scambio_avvisa": avvisa, "scambio_da_importare": avvisa_da_importare,
            "scambio_utili": {"lampeggia": lampeggia_barra, "suono": suono_avviso, "area": area_utile, "chiudi": chiudi_avviso}}
