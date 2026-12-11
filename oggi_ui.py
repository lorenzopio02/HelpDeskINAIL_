"""«Da fare oggi» sul PC: una lista sola con le cose che oggi hanno bisogno di te (le regole stanno in oggi.py,
uguali a quelle del telefono, docs/oggi.js).
  - Strumenti › «Da fare oggi…» apre la lista; doppio clic (o Invio) su una riga apre la scheda giusta;
  - una volta al giorno, all'avvio, la lista si apre da sola se c'è qualcosa da fare (si spegne con la casella in fondo).
Non cambia niente da sola: legge soltanto."""
import json

import oggi as OG

try:
    import avvisi as AV
except ImportError:                      # senza avvisi.py restano le soglie di partenza
    AV = None

try:
    import presenze as PRS
except ImportError:                      # senza presenze.py la lista funziona lo stesso, senza quel gruppo
    PRS = None

try:
    import registri as RG
except ImportError:                      # senza le liste mancano solo i toner vuoti e le spedizioni
    RG = None


GIORNI_LETTURA = 3                       # un livello letto dalla stampante si considera valido per 3 giorni, poi torna la stima


def opzioni_oggi(settings):
    """Le soglie scelte in «Avvisi e promemoria» (senza avvisi.py: quelle di partenza)."""
    return AV.opzioni_da_settings(settings) if AV is not None else None


def _nome_stampante(r):
    return (r.get("nome") or "").strip() or (r.get("modello") or "").strip() or "Stampante"


def _dove(H, r):
    return " - ".join(x for x in ((r.get("edificio") or "").strip(), H.floor_label(r["piano"]) if r.get("piano") is not None else "") if x)


def dati_oggi(H, db, settings, oggi):
    """Legge il database e prepara i dati nella forma che oggi.compila si aspetta."""
    conn = db.conn
    def con_altri(r):                     # «Rossi Mario +2» se l'intervento è per più persone
        n = len(db.altri_of(r["altri"], r["nome_vero"]))
        return "%s +%d" % (r["utente"], n) if n else (r["utente"] or "")
    interventi = [{"id": str(r["id"]), "data_ora": r["data_ora"] or "", "utente": con_altri(r), "richiesta": r["richiesta"] or "",
                   "stato": r["stato"] or "", "ticket": r["ticket"] or ""} for r in conn.execute(
        "SELECT i.id, i.data_ora, COALESCE(NULLIF(u.ordine, ''), u.nome) AS utente, u.nome AS nome_vero, i.altri, i.richiesta, i.stato, i.ticket "
        "FROM interventi i JOIN utenti u ON u.id = i.utente_id WHERE i.stato IN ('Aperto', 'In attesa')")]
    verbali = []
    for r in conn.execute("SELECT id, tipo, data, soggetto, dati FROM verbali"):
        try:
            d = json.loads(r["dati"] or "{}")
        except ValueError:
            d = {}
        if not isinstance(d, dict):
            d = {}
        firme = d.get("_firme") if isinstance(d.get("_firme"), dict) else {}
        cart = d.get("_cartaceo") if isinstance(d.get("_cartaceo"), dict) else {}
        verbali.append({"id": str(r["id"]), "tipo": r["tipo"] or "", "data": r["data"] or "", "persona": r["soggetto"] or "",
                        "firme": [k for k, v in firme.items() if v], "cartaceo": [k for k, v in cart.items() if v],
                        "scansione": bool(d.get("_scansione"))})
    stampanti = {r["id"]: dict(r) for r in conn.execute(
        "SELECT s.id, s.piano, s.nome, s.modello, s.fuori_servizio, e.nome AS edificio FROM stampanti s JOIN edifici e ON e.id = s.edificio_id")}
    toner = []
    try:
        stime = db.toner_estimates()
    except Exception:                    # una stima che non si calcola non deve fermare la lista
        stime = {}
    try:
        letti = db.livelli_all()         # livelli letti dalla stampante: valgono per GIORNI_LETTURA giorni, poi si torna alla stima
    except Exception:
        letti = {}
    oggi_d = OG._data(oggi)
    for sid, st in stampanti.items():
        if st["fuori_servizio"]:
            continue
        per = dict(stime.get(sid) or {})
        propri = {}
        for colore, x in (letti.get(sid) or {}).items():
            d = OG._data(x.get("letto_il"))
            if x.get("pct") is not None and d is not None and oggi_d is not None and 0 <= (oggi_d - d).days <= GIORNI_LETTURA:
                propri[colore] = x["pct"]
        for colore in sorted(set(per) | set(propri)):
            if colore in propri:
                toner.append({"id": str(sid), "stampante": _nome_stampante(st), "colore": colore, "pct": propri[colore], "letto": True})
            elif per.get(colore) and per[colore].get("pct") is not None:
                toner.append({"id": str(sid), "stampante": _nome_stampante(st), "colore": colore, "pct": per[colore]["pct"]})
    scorte = [{"modello": r["modello"], "colore": r["colore"], "quantita": r["quantita"], "soglia": r["soglia"]} for r in db.scorta_all()]
    tecnico = []
    for r in conn.execute("SELECT m.id, m.stampante_id, m.data_ora, m.problema, m.stato FROM manutenzioni m WHERE m.stato = 'Richiesto'"):
        st = stampanti.get(r["stampante_id"])
        tecnico.append({"id": str(r["id"]), "stampante_id": str(r["stampante_id"]), "stampante": _nome_stampante(st) if st else "",
                        "data_ora": r["data_ora"] or "", "problema": r["problema"] or "", "stato": r["stato"] or ""})
    fuori = [{"id": str(s["id"]), "nome": _nome_stampante(s), "dove": _dove(H, s)} for s in stampanti.values() if s["fuori_servizio"]]
    presenze = []
    if PRS is not None:
        try:
            presenze = PRS.promemoria_dovuti(oggi, PRS.fatti_da_testo((settings or {}).get("presenze_fatte", "")))
        except Exception:
            presenze = []
    vuoti, spedizioni = [], []
    if RG is not None:
        try:
            cambi = [{"colore": r["colore"], "data_ora": r["data_ora"]} for r in conn.execute("SELECT colore, data_ora FROM toner")]
            c = RG.vuoti_conta(cambi, RG.lista(conn, "vuoti"))
            vuoti = [{"toner": c["toner"], "vaschette": c["vaschette"], "ultimo_ritiro": c["ultimo_ritiro"]}]
            spedizioni = [{"id": r["uid"], "data": r["dati"].get("data", ""), "a": r["dati"].get("a", ""), "cosa": r["dati"].get("cosa", ""),
                           "corriere": r["dati"].get("corriere", ""), "stato": r["dati"].get("stato", "")} for r in RG.lista(conn, "spedizione")]
        except Exception:                # una lista che non si legge non deve fermare «Da fare oggi»
            vuoti, spedizioni = [], []
    promemoria, arrivati, cambi = [], [], []
    if RG is not None:
        try:
            promemoria = [{"id": r["uid"], "testo": r["dati"].get("testo", ""), "data": r["dati"].get("data", ""), "ora": r["dati"].get("ora", ""),
                           "stato": r["dati"].get("stato", "")} for r in RG.lista(conn, "promemoria")]
        except Exception:
            promemoria = []
    try:
        for b in db.bolle_all("da_montare"):
            dove = " - ".join(x for x in (b.get("edificio") or "", H.floor_label(b["piano"]) if b.get("piano") is not None else "",
                                          (b.get("stampante_nome") or "").strip()) if x and x != "?")
            arrivati.append({"id": str(b["uid"]), "colore": b.get("colore") or "", "dove": dove, "modello": b.get("modello") or "",
                             "data_arrivo": b.get("data_arrivo") or "", "stato": b.get("stato") or ""})
    except Exception:
        arrivati = []
    try:
        for r in conn.execute("SELECT stampante_id, colore, MAX(data_ora) AS ultimo FROM toner GROUP BY stampante_id, colore"):
            st = stampanti.get(r["stampante_id"])
            if st and not st["fuori_servizio"]:
                cambi.append({"id": str(r["stampante_id"]), "stampante": _nome_stampante(st), "colore": r["colore"], "ultimo": r["ultimo"] or ""})
    except Exception:
        cambi = []
    return {"interventi": interventi, "verbali": verbali, "toner": toner, "scorte": scorte, "tecnico": tecnico,
            "vuoti": vuoti, "spedizioni": spedizioni, "fuori_servizio": fuori, "presenze": presenze,
            "promemoria": promemoria, "arrivati": arrivati, "cambi": cambi}


def da_aprire_all_avvio(settings, totale, oggi):
    """Una volta al giorno, solo se c'è qualcosa da fare e se non l'hai spenta."""
    s = settings or {}
    if str(s.get("oggi_avvio", "")).strip() == "0":
        return False
    if str(s.get("oggi_ultimo", "")).strip() == oggi:
        return False
    return totale > 0


def install(H):
    tk, ttk, messagebox = H.tk, H.ttk, H.messagebox
    ModalDialog = H.ModalDialog
    APP_NAME = H.APP_NAME

    def calcola(app, oggi=None):
        oggi = oggi or H.date.today().isoformat()
        return OG.compila(dati_oggi(H, app.db, app.settings, oggi), oggi, opzioni_oggi(app.settings))

    class OggiDialog(ModalDialog):
        """La lista di oggi, divisa per argomento. Doppio clic (o Invio) apre la scheda giusta."""

        def __init__(self, app, risultato=None, oggi=None):
            super().__init__(app, "📋  Da fare oggi")
            self.app = app
            self.geometry("860x560")
            self.res = risultato if risultato is not None else calcola(app, oggi)
            self.righe = {}
            top = ttk.Frame(self, padding=(14, 12, 14, 2))
            top.pack(fill="x")
            self.lbl_riassunto = ttk.Label(top, text=OG.riassunto(self.res), font=("Segoe UI", 11, "bold"))
            self.lbl_riassunto.pack(anchor="w")
            ttk.Label(top, text="Doppio clic su una riga per aprire la scheda giusta. Niente cambia da solo.", style="Hint.TLabel").pack(anchor="w", pady=(2, 0))
            fr = ttk.Frame(self, padding=(14, 8, 14, 4))
            fr.pack(fill="both", expand=True)
            self.tree = ttk.Treeview(fr, columns=("sotto",), show="tree headings", selectmode="browse")
            self.tree.heading("#0", text="Cosa")
            self.tree.heading("sotto", text="Dettaglio")
            self.tree.column("#0", width=380, anchor="w")
            self.tree.column("sotto", width=420, anchor="w")
            self.tree.pack(side="left", fill="both", expand=True)
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            sb.pack(side="left", fill="y")
            self.tree.configure(yscrollcommand=sb.set)
            try:
                self.tree.tag_configure("gruppo", font=("Segoe UI", 10, "bold"), background=H.BTN_BG)
            except Exception:
                pass
            self.tree.bind("<Double-1>", lambda e: self.apri())
            self.tree.bind("<Return>", lambda e: self.apri())
            self.riempi()
            bottom = ttk.Frame(self, padding=(14, 4, 14, 12))
            bottom.pack(fill="x")
            self.var_avvio = tk.BooleanVar(value=str(app.settings.get("oggi_avvio", "")).strip() != "0")
            ttk.Checkbutton(bottom, text="Apri questa lista da sola, una volta al giorno, quando avvio il programma",
                            variable=self.var_avvio, command=self.salva_avvio).pack(side="left")
            ttk.Button(bottom, text="Chiudi", command=self.destroy).pack(side="right")
            ttk.Button(bottom, text="Apri", style="Save.TButton", command=lambda: self.apri()).pack(side="right", padx=(0, 8))
            ttk.Button(bottom, text="Aggiorna", command=self.aggiorna).pack(side="right", padx=(0, 8))

        def riempi(self):
            for iid in list(self.tree.get_children()):
                self.tree.delete(iid)
            self.righe = {}
            for n, g in enumerate(self.res["gruppi"]):
                gid = "g%d" % n
                self.tree.insert("", "end", iid=gid, text="%s (%d)" % (g["titolo"], len(g["righe"])), values=("",), open=True, tags=("gruppo",))
                for m, r in enumerate(g["righe"]):
                    iid = "r%d_%d" % (n, m)
                    self.righe[iid] = r
                    self.tree.insert(gid, "end", iid=iid, text=r["titolo"], values=(r["sotto"],))
            self.lbl_riassunto.configure(text=OG.riassunto(self.res))

        def aggiorna(self):
            self.res = calcola(self.app)
            self.riempi()

        def salva_avvio(self):
            self.app.settings["oggi_avvio"] = "1" if self.var_avvio.get() else "0"
            H.save_settings(self.app.settings)

        def apri(self, iid=None):
            if iid is None:
                sel = self.tree.selection()
                if not sel:
                    return None
                iid = sel[0]
            r = self.righe.get(iid)
            if r is None:
                return None
            return vai(self, self.app, r)

    def form_ha_testo(app):
        return any(w.get("1.0", "end").strip() for w in (app.t_richiesta, app.t_soluzione, app.t_note))

    def vai(dlg, app, r):
        """Apre la scheda giusta. La lista si chiude prima, perché è una finestra che blocca quella sotto."""
        tipo = r.get("tipo")
        try:
            if tipo == "intervento":
                riga = app.db.get_intervento_row(int(r["id"]))
                if not riga:
                    return None
                if not app.edit_id and form_ha_testo(app) and not messagebox.askyesno(
                        APP_NAME, "Nel modulo stai scrivendo un intervento nuovo.\nSe apri l'altro, quello che hai scritto qui si perde.\n\nVuoi aprirlo lo stesso?",
                        parent=dlg):
                    return None
                dlg.destroy()
                app.load_row_in_form(riga)
            elif tipo == "verbale":
                dlg.destroy()
                app.var_v_tipo.set("(Tutti)")
                app.var_v_search.set("")
                app.refresh_verbali()
                app.nb.select(app.tab_verb)
                try:
                    app.verb_tree.selection_set(str(r["id"]))
                    app.verb_tree.see(str(r["id"]))
                except Exception:
                    pass
            elif tipo == "stampante":
                dlg.destroy()
                app.open_printer(int(r["id"]))
            elif tipo == "scorta":
                dlg.destroy()
                app.nb.select(app.tab_print)
                app.nb_print.select(app.tab_scorta)
            elif tipo == "bolla":
                dlg.destroy()
                app.nb.select(app.tab_print)
                app.nb_print.select(app.tab_bolle)
            elif tipo == "promemoria":
                dlg.destroy()
                app.open_registro("promemoria")
            elif tipo == "presenze":
                dlg.destroy()
                app.open_presenze()
            elif tipo in ("vuoti", "spedizione"):
                dlg.destroy()
                app.open_registro("vuoti" if tipo == "vuoti" else "spedizione")
            else:
                return None
        except Exception as exc:         # una scheda che non si apre non deve chiudere il programma
            messagebox.showinfo(APP_NAME, "Non riesco ad aprire questa scheda: %s" % exc)
            return None
        return r

    def controlla_avvio(app, oggi=None):
        """All'avvio: se c'è qualcosa da fare e oggi non l'ho ancora mostrata, apre la lista. Una sola volta al giorno."""
        oggi = oggi or H.date.today().isoformat()
        try:
            if str(app.settings.get("oggi_avvio", "")).strip() == "0" or str(app.settings.get("oggi_ultimo", "")).strip() == oggi:
                return None
            res = calcola(app, oggi)
        except Exception:
            return None
        if not da_aprire_all_avvio(app.settings, res["totale"], oggi):
            return None
        try:
            if app.grab_current() is not None:      # un'altra finestra è già aperta: ci riprovo al prossimo avvio
                return None
        except Exception:
            pass
        app.settings["oggi_ultimo"] = oggi
        H.save_settings(app.settings)
        try:
            app.avvisi_segna_visti(res, oggi)          # quello che la lista mostra ora non lo ripeto subito in un avviso
        except Exception:
            pass
        return OggiDialog(app, res, oggi)

    return {"OggiDialog": OggiDialog, "oggi_avvio": controlla_avvio}
