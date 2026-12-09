"""Le finestre del PC per tre aiuti «intelligenti» (le regole stanno in ricerca.py, uguali a quelle del telefono):
  - «Cerca tutto» (Strumenti, oppure Ctrl+K): scrivi un cognome, un seriale, un IMEI, un INC, una stanza o un
    telefono e si apre la scheda giusta;
  - «Smarrimento o furto» (dalla scheda della persona): prepara la mail con IMEI, numero, SIM e operatore (cellulare)
    o col seriale (PC), oppure crea il verbale di smarrimento o furto con la denuncia allegata;
  - «Interventi simili»: mentre scrivi per cosa ti hanno chiamato, sotto la casella compare come hai già risolto
    casi uguali, con «Usa questa soluzione».
Il GPS (sede più vicina) esiste solo sul telefono: il PC non ha una posizione."""
import urllib.parse

import ricerca as RIC
import registri as RG


def dati_ricerca(H, db):
    """Tutto quello che «Cerca tutto» deve poter trovare, nella forma che ricerca.cerca_tutto si aspetta."""
    utenti = []
    for u in db.users_with_counts():
        d = dict(u)
        d["key"] = str(u["id"])
        utenti.append(d)
    interventi = [{"uid": str(r["id"]), "data_ora": r["data_ora"] or "", "utente": r["utente"] or "", "sede": r["sede"] or "",
                   "richiesta": r["richiesta"] or "", "soluzione": r["soluzione"] or "", "note": r["note"] or "",
                   "ticket": r["ticket"] or "", "stato": r["stato"] or ""} for r in db.conn.execute(
        "SELECT i.id, i.data_ora, COALESCE(NULLIF(u.ordine, ''), u.nome) AS utente, i.sede, i.richiesta, i.soluzione, i.note, i.ticket, i.stato "
        "FROM interventi i JOIN utenti u ON u.id = i.utente_id")]
    registri = []
    for c in RG.COLL_ORDINE:
        for r in RG.lista(db.conn, c):
            registri.append({"uid": r["uid"], "coll": r["coll"], "dati": r["dati"]})
    stanze = []
    for s in db.conn.execute("SELECT s.id, s.codice, s.piano, e.nome AS edificio FROM stanze s "
                             "JOIN edifici e ON e.id = s.edificio_id WHERE s.eliminata = 0"):
        persone = [(p.get("ordine") or p.get("nome") or "") for p in db.persone_of(s["id"])]
        stanze.append({"uid": str(s["id"]), "codice": s["codice"], "edificio": s["edificio"] or "",
                       "piano": H.floor_label(s["piano"]), "persone": persone})
    return {"utenti": utenti, "interventi": interventi, "registri": registri, "stanze": stanze}


def interventi_per_simili(db):
    """Gli interventi già fatti, solo i testi che servono a confrontare."""
    return [{"uid": str(r["id"]), "data_ora": r["data_ora"] or "", "utente": r["utente"] or "", "ticket": r["ticket"] or "",
             "richiesta": r["richiesta"] or "", "soluzione": r["soluzione"] or "", "note": r["note"] or ""}
            for r in db.conn.execute("SELECT i.id, i.data_ora, COALESCE(NULLIF(u.ordine, ''), u.nome) AS utente, i.ticket, i.richiesta, i.soluzione, i.note "
                                     "FROM interventi i JOIN utenti u ON u.id = i.utente_id")]


DISPOSITIVI = ["Cellulare con SIM", "Computer (PC)"]


def linee_di(H, db, user):
    """Le linee (elenco «Linee e SIM») di una persona: quelle scritte a suo nome o con il suo numero di telefono."""
    chiave = H.key_name(user.get("nome") or "")
    tel = RIC.cifre(user.get("telefono"))
    out = []
    for r in RG.lista(db.conn, "linea"):
        d = r["dati"]
        if (d.get("persona") and H.key_name(d["persona"]) == chiave) or (len(tel) >= 6 and RIC.cifre(d.get("numero")) == tel):
            out.append(d)
    return out


def install(H):
    tk, ttk, messagebox = H.tk, H.ttk, H.messagebox
    ModalDialog = H.ModalDialog
    APP_NAME = H.APP_NAME

    class CercaTuttoDialog(ModalDialog):
        """Una sola casella: persone, interventi, elenchi di «Altro» e stanze. Doppio clic (o Invio) apre la scheda giusta."""

        def __init__(self, app):
            super().__init__(app, "🔎  Cerca tutto")
            self.app = app
            self.geometry("940x560")
            self.risultati = []
            self.dati = dati_ricerca(H, app.db)
            top = ttk.Frame(self, padding=(14, 12, 14, 2))
            top.pack(fill="x")
            ttk.Label(top, text="Scrivi quello che hai: un cognome, il seriale di un PC, un IMEI, un telefono, un INC, una stanza.").pack(anchor="w")
            riga = ttk.Frame(top)
            riga.pack(fill="x", pady=(6, 0))
            self.var_q = tk.StringVar()
            self.ent = ttk.Entry(riga, textvariable=self.var_q, width=48)
            self.ent.pack(side="left")
            self.var_q.trace_add("write", lambda *a: self.cerca())
            self.ent.bind("<Return>", lambda e: self.apri(0 if not self.tree.selection() else None))
            ttk.Button(riga, text="Apri", style="Save.TButton", command=lambda: self.apri()).pack(side="left", padx=(10, 0))
            ttk.Button(riga, text="Chiudi", command=self.destroy).pack(side="right")
            fr = ttk.Frame(self, padding=(14, 8, 14, 4))
            fr.pack(fill="both", expand=True)
            cols = ("tipo", "titolo", "dettaglio", "dove")
            self.tree = ttk.Treeview(fr, columns=cols, show="headings", selectmode="browse")
            for k, t, w in (("tipo", "Che cos'è", 120), ("titolo", "Risultato", 320), ("dettaglio", "Dettaglio", 340), ("dove", "Trovato in", 120)):
                self.tree.heading(k, text=t)
                self.tree.column(k, width=w, anchor="w")
            self.tree.pack(side="left", fill="both", expand=True)
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            sb.pack(side="left", fill="y")
            self.tree.configure(yscrollcommand=sb.set)
            self.tree.bind("<Double-1>", lambda e: self.apri())
            self.tree.bind("<Return>", lambda e: self.apri())
            self.lbl = ttk.Label(self, style="Hint.TLabel", padding=(14, 0, 14, 10), wraplength=880, justify="left")
            self.lbl.pack(fill="x")
            self.ent.focus_set()

        NOMI = {"persona": "Persona", "intervento": "Intervento", "stanza": "Stanza"}

        def cerca(self):
            self.risultati = RIC.cerca_tutto(self.var_q.get(), self.dati, 40)
            for iid in list(getattr(self.tree, "get_children", lambda: [])()):
                self.tree.delete(iid)
            for n, x in enumerate(self.risultati):
                tipo = self.NOMI.get(x["tipo"]) or (RG.SCHEMA[x["coll"]]["titolo"] if x.get("coll") in RG.SCHEMA else "Lista")
                self.tree.insert("", "end", iid=str(n), values=(tipo, x["titolo"], x["sotto"], x["dove"]))
            if not self.var_q.get().strip():
                self.lbl.configure(text="")
            elif not self.risultati:
                self.lbl.configure(text="Non ho trovato niente. Prova con meno lettere, o solo le ultime cifre del seriale o del telefono.")
            else:
                self.lbl.configure(text="%d risultati. Doppio clic per aprire." % len(self.risultati))

        def apri(self, indice=None):
            if indice is None:
                sel = self.tree.selection()
                if not sel:
                    return None
                indice = int(sel[0])
            if not (0 <= indice < len(self.risultati)):
                return None
            x = self.risultati[indice]
            app = self.app
            if x["tipo"] == "persona":
                app.open_user_card_by_id(int(x["id"]))
            elif x["tipo"] == "intervento":
                riga = app.db.get_intervento_row(int(x["id"]))
                if not riga:
                    return None
                if not app.edit_id and form_ha_testo(app) and not messagebox.askyesno(
                        APP_NAME, "Nel modulo stai scrivendo un intervento nuovo.\nSe apri l'altro, quello che hai scritto qui si perde.\n\nVuoi aprirlo lo stesso?",
                        parent=self):
                    return None
                app.load_row_in_form(riga)
            elif x["tipo"] == "stanza":
                app.open_room_anywhere(int(x["id"]))
            elif x["tipo"] == "registro":
                rec = RG.prendi(app.db.conn, x["id"])
                if not rec:
                    return None
                H.RUI["FormRegistro"](app, app, x["coll"], rec, on_saved=lambda uid: None)
            return x

    def form_ha_testo(app):
        return any(w.get("1.0", "end").strip() for w in (app.t_richiesta, app.t_soluzione, app.t_note))

    class TelefonoPersoDialog(ModalDialog):
        """Telefono smarrito o rubato: il testo per chi gestisce le SIM, con IMEI, numero, SIM e operatore già scritti."""

        def __init__(self, parent, app, user):
            super().__init__(parent, "📵  Smarrimento o furto - %s" % (user.get("nome") or ""))
            self.app, self.user, self._sporco = app, dict(user), False
            self.linee = linee_di(H, app.db, self.user)
            st = app.settings
            self.blocco = {str(k): str(v) for k, v in (st.get("numeri_blocco") or {}).items() if isinstance(st.get("numeri_blocco"), dict)}
            self.firma = st.get("msg_firma") or st.get("tecnico") or st.get("presenze_firma") or ""
            self.geometry("700x720")
            f = ttk.Frame(self, padding=14)
            f.pack(fill="both", expand=True)
            f.columnconfigure(1, weight=1)
            self.var_tipo = tk.StringVar(value="Smarrimento")
            self.var_data = tk.StringVar(value=H.fmt_date(H.date.today()) if hasattr(H, "date") else "")
            self.var_dest = tk.StringVar(value=st.get("perso_destinatario") or "")
            self.var_ogg = tk.StringVar()
            ttk.Label(f, text="Che cosa è successo").grid(row=0, column=0, sticky="w", pady=3, padx=(0, 10))
            ttk.Combobox(f, textvariable=self.var_tipo, values=["Smarrimento", "Furto"], state="readonly", width=18).grid(row=0, column=1, sticky="w")
            ttk.Label(f, text="Quando (gg/mm/aaaa)").grid(row=1, column=0, sticky="w", pady=3, padx=(0, 10))
            ttk.Entry(f, textvariable=self.var_data, width=20).grid(row=1, column=1, sticky="w")
            self.var_disp = tk.StringVar(value=DISPOSITIVI[0])
            ttk.Label(f, text="Dispositivo").grid(row=2, column=0, sticky="w", pady=3, padx=(0, 10))
            ttk.Combobox(f, textvariable=self.var_disp, values=DISPOSITIVI, state="readonly", width=24).grid(row=2, column=1, sticky="w")
            self.var_tipo.trace_add("write", lambda *a: self.compila())
            self.var_data.trace_add("write", lambda *a: self.compila())
            self.var_disp.trace_add("write", lambda *a: self.cambia_dispositivo())
            self.operatori = []
            for l in self.linee:
                o = " ".join(str(l.get("operatore") or "").split())
                if o and o not in self.operatori:
                    self.operatori.append(o)
            self.var_blocco = {}
            self.fr_blocco = ttk.Frame(f)
            self.fr_blocco.grid(row=3, column=0, columnspan=2, sticky="ew")
            self.fr_blocco.columnconfigure(1, weight=1)
            for k, o in enumerate(self.operatori):
                ttk.Label(self.fr_blocco, text="Numero per bloccare la SIM (%s)" % o).grid(row=k, column=0, sticky="w", pady=3, padx=(0, 10))
                v = tk.StringVar(value=RIC.numero_blocco(o, self.blocco))
                self.var_blocco[o] = v
                ttk.Entry(self.fr_blocco, textvariable=v, width=24).grid(row=k, column=1, sticky="w")
                v.trace_add("write", lambda *a: self.compila())
            riga = 4
            ttk.Label(f, text="A chi scrivere (email)").grid(row=riga, column=0, sticky="w", pady=3, padx=(0, 10))
            ttk.Entry(f, textvariable=self.var_dest, width=40).grid(row=riga, column=1, sticky="ew")
            riga += 1
            ttk.Label(f, text="Oggetto").grid(row=riga, column=0, sticky="w", pady=3, padx=(0, 10))
            ttk.Entry(f, textvariable=self.var_ogg, width=60).grid(row=riga, column=1, sticky="ew")
            riga += 1
            ttk.Label(f, text="Testo (puoi correggerlo prima di mandarlo)").grid(row=riga, column=0, columnspan=2, sticky="w", pady=(10, 2))
            self.txt = H.make_text(f, 16)
            self.txt.grid(row=riga + 1, column=0, columnspan=2, sticky="nsew")
            f.rowconfigure(riga + 1, weight=1)
            self.txt.bind("<KeyRelease>", lambda e: self._tocco_a_mano())
            self.lbl = ttk.Label(f, style="Hint.TLabel", wraplength=640, justify="left")
            self.lbl.grid(row=riga + 2, column=0, columnspan=2, sticky="w", pady=(6, 0))
            bar = ttk.Frame(f)
            bar.grid(row=riga + 3, column=0, columnspan=2, sticky="w", pady=(10, 0))
            ttk.Button(bar, text="Mail", style="Save.TButton", command=self.mail).pack(side="left")
            ttk.Button(bar, text="📝 Crea verbale", style="Save.TButton", command=self.crea_verbale).pack(side="left", padx=6)
            ttk.Button(bar, text="Copia il testo", command=self.copia).pack(side="left")
            self.b_imei = ttk.Button(bar, text="Copia l'IMEI", command=self.copia_imei)
            self.b_imei.pack(side="left", padx=6)
            self.b_blocco = ttk.Button(bar, text="Copia il numero di blocco", command=self.copia_blocco)
            self.b_blocco.pack(side="left")
            ttk.Button(bar, text="Chiudi", command=self.destroy).pack(side="right")
            self.ultimo = None
            self.compila()

        def dispositivo(self):
            """«cellulare» (con SIM) oppure «pc»."""
            return "pc" if self.var_disp.get().strip().lower().startswith("comp") else "cellulare"

        def cambia_dispositivo(self):
            pc = self.dispositivo() == "pc"
            if pc:
                self.fr_blocco.grid_remove()           # un PC non ha SIM da bloccare
                self.b_blocco.pack_forget()
                self.b_imei.configure(text="Copia il seriale")
            else:
                self.fr_blocco.grid()
                self.b_blocco.pack(side="left")
                self.b_imei.configure(text="Copia l'IMEI")
            self.compila()

        def blocco_ora(self):
            b = dict(self.blocco)
            for o, v in self.var_blocco.items():
                t = " ".join(v.get().split())
                if t:
                    b[o] = t
                else:
                    b.pop(o, None)
            return b

        def _tocco_a_mano(self):
            self._sporco = True

        def testo(self):
            return self.txt.get("1.0", "end").rstrip("\n")

        def compila(self):
            tipo = "furto" if self.var_tipo.get().strip().lower() == "furto" else "smarrimento"
            self.ultimo = RIC.testo_perso(self.user, self.linee, tipo, self.var_data.get(), self.blocco_ora(), self.firma,
                                          self.dispositivo())
            self.var_ogg.set(self.ultimo["oggetto"])
            if not self._sporco:
                self.txt.delete("1.0", "end")
                self.txt.insert("1.0", self.ultimo["testo"])
            if self.dispositivo() == "pc":
                parti = ["Computer di questa persona."]
            else:
                parti = ["Linee trovate: %d." % len(self.linee) if self.linee else "Nessuna linea collegata a questa persona (Strumenti › Linee e SIM)."]
            parti.append(("Mancano: %s (completali nel testo o nella scheda)." % ", ".join(self.ultimo["mancanti"])) if self.ultimo["mancanti"]
                         else "Tutti i dati ci sono.")
            self.lbl.configure(text=" ".join(parti))

        def _ricorda(self):
            st = self.app.settings
            cambiato = False
            b = self.blocco_ora()
            if b != (st.get("numeri_blocco") or {}):
                st["numeri_blocco"] = b
                cambiato = True
            d = " ".join(self.var_dest.get().split())
            if d != (st.get("perso_destinatario") or ""):
                st["perso_destinatario"] = d
                cambiato = True
            if cambiato:
                H.save_settings(st)

        def _apri(self, url):
            import webbrowser
            self._ricorda()
            webbrowser.open(url)
            return url

        def mail(self):
            return self._apri("mailto:%s?subject=%s&body=%s" % (H.clean_email(self.var_dest.get()) or "", urllib.parse.quote(self.var_ogg.get()),
                                                               urllib.parse.quote(self.testo())))

        def _copia(self, t, ok):
            self._ricorda()
            self.clipboard_clear()
            self.clipboard_append(t)
            self.lbl.configure(text=ok)

        def copia(self):
            self._copia(self.testo(), "Testo copiato.")

        def copia_imei(self):
            if self.dispositivo() == "pc":
                seriale = RIC.dati_verbale_perso(self.user, self.linee, "smarrimento", self.var_data.get(), "pc").get("seriale") or ""
                if not seriale:
                    self.lbl.configure(text="Non ho il seriale del PC di questa persona: aggiungilo nella scheda.")
                    return ""
                self._copia(seriale, "Seriale copiato.")
                return seriale
            imei = self.user.get("imei") or next((l.get("imei") for l in self.linee if l.get("imei")), "")
            if not imei:
                self.lbl.configure(text="Non ho l'IMEI di questa persona: aggiungilo nella scheda o in Linee e SIM.")
                return ""
            self._copia(imei, "IMEI copiato.")
            return imei

        def dati_verbale(self):
            """I campi del verbale di smarrimento o furto già compilati con quello che sappiamo della persona."""
            tipo = "furto" if self.var_tipo.get().strip().lower() == "furto" else "smarrimento"
            return RIC.dati_verbale_perso(self.user, self.linee, tipo, self.var_data.get(), self.dispositivo())

        def crea_verbale(self):
            """Chiude questa finestra e apre il verbale «Smarrimento o furto» con i dati già scritti.
            Il Word, la denuncia e le firme si completano lì; il file finisce nella cartella della persona."""
            ini = self.dati_verbale()
            dd = H.parse_date(self.var_data.get())
            if self.var_data.get().strip() and not dd:
                self.lbl.configure(text="La data non è valida: scrivila così gg/mm/aaaa.")
                return None
            ini["data_evento"] = H.fmt_date(dd) if dd else ""
            self._ricorda()
            self.destroy()
            self.app.new_verbale("smarrimento_furto", ini)
            return ini

        def copia_blocco(self):
            b = (self.ultimo or {}).get("blocchi") or []
            if not b:
                self.lbl.configure(text="Scrivi qui sopra il numero per bloccare la SIM: la prossima volta lo ritrovi.")
                return ""
            self._copia(b[0][1], "Numero di blocco copiato: %s" % b[0][1])
            return b[0][1]

    class PannelloSimili:
        """Il riquadro «Già risolto altre volte» sotto «Per cosa mi hanno chiamato»."""

        def __init__(self, parent, app, riga):
            self.app, self.parent, self.proposte, self._timer = app, parent, [], None
            self.box = ttk.LabelFrame(parent, text="💡 Già risolto altre volte", padding=(8, 4))
            self.riga = riga
            self.visibile = False

        def programma(self):
            try:
                if self._timer:
                    self.app.after_cancel(self._timer)
            except Exception:
                pass
            self._timer = self.app.after(500, self.aggiorna)

        def svuota(self):
            self.proposte = []
            for w in list(self.box.winfo_children()):
                w.destroy()
            if self.visibile:
                self.box.grid_remove()
                self.visibile = False

        def aggiorna(self):
            testo = self.app.t_richiesta.get("1.0", "end")
            escludi = str(self.app.edit_id) if self.app.edit_id else ""
            try:
                trovati = RIC.interventi_simili(testo, interventi_per_simili(self.app.db), escludi, 3)
            except Exception:
                trovati = []
            self.mostra(trovati)
            return trovati

        def mostra(self, trovati):
            self.svuota()
            if not trovati:
                return
            self.proposte = trovati
            for n, x in enumerate(trovati):
                r = ttk.Frame(self.box)
                r.pack(fill="x", pady=(0 if n == 0 else 6, 0))
                sd = x["soluzione"] if len(x["soluzione"]) <= 260 else x["soluzione"][:260] + "…"
                rq = x["richiesta"] if len(x["richiesta"]) <= 90 else x["richiesta"][:90] + "…"
                intest = "%s · %s%s · %d%% simile" % (H.fmt_dt(x["data_ora"]), x["utente"], (" · " + x["ticket"]) if x["ticket"] else "", x["pct"])
                ttk.Label(r, text=intest, style="Hint.TLabel").pack(anchor="w")
                ttk.Label(r, text="Richiesta: " + rq, style="Hint.TLabel", wraplength=560, justify="left").pack(anchor="w")
                ttk.Label(r, text=sd, wraplength=560, justify="left").pack(anchor="w", pady=(2, 2))
                b = ttk.Frame(r)
                b.pack(anchor="w")
                ttk.Button(b, text="Usa questa soluzione", style="Chip.TButton", command=lambda i=n: self.usa(i)).pack(side="left")
                ttk.Button(b, text="Vedi tutto", style="Chip.TButton", command=lambda i=n: self.vedi(i)).pack(side="left", padx=(6, 0))
            self.box.grid(row=self.riga, column=0, sticky="ew", pady=(6, 0))
            self.visibile = True

        def usa(self, i):
            if not (0 <= i < len(self.proposte)):
                return None
            sol = self.proposte[i]["soluzione"]
            self.app.add_phrase(self.app.t_soluzione, sol)
            self.svuota()
            self.app.set_status("Soluzione copiata in «Come ho risolto»: correggila se serve.", H.NAVY)
            return sol

        def vedi(self, i):
            if not (0 <= i < len(self.proposte)):
                return None
            x = self.proposte[i]
            messagebox.showinfo(APP_NAME, "%s · %s%s\n\nRichiesta:\n%s\n\nCome è stato risolto:\n%s" % (
                H.fmt_dt(x["data_ora"]), x["utente"], (" · " + x["ticket"]) if x["ticket"] else "", x["richiesta"], x["soluzione"]), parent=self.app)
            return x

    return {"CercaTuttoDialog": CercaTuttoDialog, "TelefonoPersoDialog": TelefonoPersoDialog, "PannelloSimili": PannelloSimili,
            "linee_di": linee_di}
