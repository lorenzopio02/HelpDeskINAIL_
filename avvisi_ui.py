"""Avvisi sul PC (Strumenti › «Avvisi e promemoria…» e «Livelli toner dalle stampanti…»). Le regole stanno in avvisi.py (decide cosa
avvisare), oggi.py (le liste) e snmp_toner.py (la lettura dalla stampante).

  - ogni minuto, mentre il programma è aperto, controlla i promemoria; ogni 10 minuti controlla anche toner, bolle, interventi fermi;
  - se c'è qualcosa di nuovo mostra una piccola finestra in basso a destra (con «Fatto» e «Tra 15 minuti» per i promemoria) e,
    se vuoi, anche una notifica di Windows;
  - se lo accendi, ogni N ore legge dalle stampanti (con l'indirizzo IP nella scheda) il livello vero dei toner.
Non cambia niente da solo, tranne i pulsanti «Fatto» e «Tra 15 minuti» dei promemoria che premi tu."""
import base64
import os
import subprocess
import threading

import avvisi as AV
import oggi as OG
import oggi_ui as OU
import snmp_toner as SN

try:
    import registri as RG
except ImportError:
    RG = None

COLONNE_COLORI = ("Nero", "Azzurro", "Magenta", "Giallo", "Vaschetta")
CONTROLLO_MS = 60 * 1000                 # promemoria: ogni minuto
CONTROLLO_COMPLETO_S = 10 * 60           # tutto il resto: ogni 10 minuti
APP_ID_POWERSHELL = r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"


# ------------------------------------------------------------------ notifica di Windows
def _xml(t):
    return str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def script_notifica(titolo, testo):
    """Il comando PowerShell che mostra una notifica di Windows 10/11 (testo già messo al sicuro: niente apici né tag che sfuggono)."""
    xml = ('<toast><visual><binding template="ToastGeneric"><text>%s</text><text>%s</text></binding></visual></toast>'
           % (_xml(titolo), _xml(testo))).replace("'", "''")
    return ("$ErrorActionPreference='Stop';"
            "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null;"
            "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null;"
            "$x = New-Object Windows.Data.Xml.Dom.XmlDocument;$x.LoadXml('%s');"
            "$t = [Windows.UI.Notifications.ToastNotification]::new($x);"
            "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('%s').Show($t)" % (xml, APP_ID_POWERSHELL.replace("'", "''")))


def notifica_windows(titolo, testo, avvia=None, windows=None):
    """Prova a mostrare una notifica di Windows. -> True se il comando è partito (non vuol dire che Windows l'abbia mostrata:
    con «Non disturbare» o «Assistente notifiche» accesi, o se l'ufficio blocca PowerShell, non si vede; l'avviso nel programma c'è lo stesso)."""
    windows = (os.name == "nt") if windows is None else windows
    if not windows:
        return False
    avvia = avvia or subprocess.Popen
    try:
        codice = base64.b64encode(script_notifica(titolo, testo).encode("utf-16-le")).decode("ascii")
        avvia(["powershell", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", codice],
              stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000)
        return True
    except Exception:
        return False


# ------------------------------------------------------------------ lettura dei livelli
def stampanti_da_leggere(db):
    """Le stampanti in servizio che hanno un indirizzo IP scritto nella scheda: [{id, ip, nome}]."""
    out = []
    for r in db.conn.execute("SELECT id, nome, modello, ip FROM stampanti WHERE fuori_servizio = 0 ORDER BY id"):
        ip = (r["ip"] or "").strip()
        if ip:
            out.append({"id": r["id"], "ip": ip, "nome": (r["nome"] or "").strip() or (r["modello"] or "").strip() or "Stampante"})
    return out


def applica_letture(db, risultati, quando):
    """Scrive nel database l'esito di ogni stampante. -> (quante riuscite, quante no)."""
    ok = no = 0
    for sid, r in (risultati or {}).items():
        if not isinstance(r, dict):
            continue
        if r.get("ok"):
            ok += 1
        else:
            no += 1
        db.set_livelli(sid, r.get("livelli") or [], quando, bool(r.get("ok")), r.get("errore") or "")
    return ok, no


def install(H):
    tk, ttk, messagebox = H.tk, H.ttk, H.messagebox
    ModalDialog = H.ModalDialog
    APP_NAME = H.APP_NAME

    def adesso():
        return H.datetime.now()

    def iso_locale(dt):
        return dt.strftime("%Y-%m-%dT%H:%M:%S")

    def it_breve(iso):
        d = OG._data(iso)
        t = str(iso or "")[11:16]
        return ("%02d/%02d %s" % (d.day, d.month, t)).strip() if d else ""

    # ---------------- lettura (in un altro filo: la rete può metterci qualche secondo) ----------------
    def avvia_lettura(app, elenco=None, lettore=None, sincrono=False, al_termine=None):
        """Legge i livelli dalle stampanti e li salva. Con sincrono=True aspetta il risultato (serve ai test)."""
        elenco = stampanti_da_leggere(app.db) if elenco is None else elenco
        community = (app.settings.get("snmp_community") or SN.COMMUNITY).strip() or SN.COMMUNITY
        quando = iso_locale(adesso())

        def finisci(risultati):
            app._snmp_filo = None
            try:
                applica_letture(app.db, risultati, quando)
                app.settings["snmp_ultima"] = quando
                H.save_settings(app.settings)
            except Exception:
                pass
            if al_termine:
                try:
                    al_termine(risultati)
                except Exception:
                    pass
            return risultati

        if not elenco:
            return finisci({})
        if sincrono:
            return finisci(SN.leggi_tutte(elenco, community, 2.0, lettore))
        esito = {}

        def lavoro():
            try:
                esito["r"] = SN.leggi_tutte(elenco, community, 2.0, lettore)
            except Exception as exc:
                esito["r"] = {s["id"]: {"ok": False, "errore": "errore inatteso: %s" % exc, "livelli": []} for s in elenco}

        filo = threading.Thread(target=lavoro, daemon=True)
        app._snmp_filo = filo
        filo.start()

        def controlla():
            if filo.is_alive():
                try:
                    app.after(400, controlla)
                except Exception:
                    pass
                return
            finisci(esito.get("r", {}))

        try:
            app.after(400, controlla)
        except Exception:
            pass
        return filo

    def lettura_da_fare(settings, dt):
        """True se la lettura automatica è accesa e sono passate abbastanza ore dall'ultima."""
        if str(settings.get("snmp_auto", "")).strip() != "1":
            return False
        try:
            ore = max(1, min(48, int(str(settings.get("snmp_ore", "6")).strip())))
        except ValueError:
            ore = 6
        ultima = str(settings.get("snmp_ultima", "")).strip()
        try:
            u = H.datetime.strptime(ultima[:19], "%Y-%m-%dT%H:%M:%S")
        except ValueError:
            return True
        return (dt - u).total_seconds() >= ore * 3600

    # ---------------- promemoria: «Fatto» e «Tra N minuti» ----------------
    def promemoria_righe(app):
        if RG is None:
            return []
        try:
            return [{"id": r["uid"], "testo": r["dati"].get("testo", ""), "data": r["dati"].get("data", ""), "ora": r["dati"].get("ora", ""),
                     "stato": r["dati"].get("stato", "")} for r in RG.lista(app.db.conn, "promemoria")]
        except Exception:
            return []

    def promemoria_cambia(app, uid, **campi):
        """Cambia i campi di un promemoria (stato, data, ora) e lo salva. -> True se esiste."""
        if RG is None:
            return False
        r = RG.prendi(app.db.conn, uid)
        if not r:
            return False
        dati = dict(r["dati"])
        dati.update(campi)
        RG.salva(app.db.conn, "promemoria", dati, uid, H.now_utc_iso(), adesso().date().isoformat())
        return True

    def promemoria_fatto(app, uid):
        return promemoria_cambia(app, uid, stato="Fatto")

    def promemoria_rinvia(app, uid, minuti, dt=None):
        dt = dt or adesso()
        data, ora = AV.rinvia("", "", minuti, dt.date().isoformat(), dt.strftime("%H:%M"))
        return promemoria_cambia(app, uid, data=data, ora=ora, stato="Da fare")

    # ---------------- la finestrella dell'avviso ----------------
    class AvvisoPopup(tk.Toplevel):
        """Finestra piccola in basso a destra, che non blocca il programma. Un solo avviso aperto alla volta."""

        def __init__(self, app, nuovi, prova=False):
            super().__init__(app)
            self.app, self.nuovi = app, list(nuovi)
            self.title(APP_NAME)
            self.configure(bg=H.LIGHT)
            try:
                self.attributes("-topmost", True)
            except Exception:
                pass
            self.protocol("WM_DELETE_WINDOW", self.chiudi)
            corpo = ttk.Frame(self, padding=(14, 12, 14, 10))
            corpo.pack(fill="both", expand=True)
            ttk.Label(corpo, text=("(Prova) " if prova else "") + AV.titolo_avviso(self.nuovi), font=("Segoe UI", 11, "bold")).pack(anchor="w")
            self.righe = AV.righe_avviso(self.nuovi)
            for t in self.righe:
                ttk.Label(corpo, text=t, wraplength=400, justify="left").pack(anchor="w", pady=(4, 0))
            self.pulsanti = {}
            for n in [x for x in self.nuovi if x["chiave"] == "promemoria" and x.get("id")][:3]:
                fr = ttk.Frame(corpo)
                fr.pack(fill="x", pady=(8, 0))
                ttk.Label(fr, text=n["titolo"][:40], style="Hint.TLabel").pack(side="left")
                b1 = ttk.Button(fr, text="Tra 1 ora", command=lambda u=n["id"]: self.rinvia(u, 60))
                b1.pack(side="right")
                b2 = ttk.Button(fr, text="Tra 15 minuti", command=lambda u=n["id"]: self.rinvia(u, 15))
                b2.pack(side="right", padx=(0, 6))
                b3 = ttk.Button(fr, text="Fatto", style="Save.TButton", command=lambda u=n["id"]: self.fatto(u))
                b3.pack(side="right", padx=(0, 6))
                self.pulsanti[n["id"]] = (b3, b2, b1)
            bot = ttk.Frame(corpo)
            bot.pack(fill="x", pady=(12, 0))
            ttk.Button(bot, text="Chiudi", command=self.chiudi).pack(side="right")
            ttk.Button(bot, text="Apri «Da fare oggi»", command=self.apri_oggi).pack(side="right", padx=(0, 8))
            try:
                self.update_idletasks()
                w, h = 440, int(self.winfo_reqheight()) + 4
                self.geometry("%dx%d+%d+%d" % (w, h, max(0, int(self.winfo_screenwidth()) - w - 24), max(0, int(self.winfo_screenheight()) - h - 80)))
            except Exception:
                pass

        def fatto(self, uid):
            promemoria_fatto(self.app, uid)
            self.nuovi = [n for n in self.nuovi if n.get("id") != uid]
            if not self.nuovi:
                self.chiudi()

        def rinvia(self, uid, minuti):
            promemoria_rinvia(self.app, uid, minuti)
            self.nuovi = [n for n in self.nuovi if n.get("id") != uid]
            if not self.nuovi:
                self.chiudi()

        def apri_oggi(self):
            self.chiudi()
            try:
                self.app.open_oggi()
            except Exception:
                pass

        def chiudi(self):
            try:
                self.app._avviso_aperto = None
            except Exception:
                pass
            self.destroy()

    def avviso_aperto(app):
        w = getattr(app, "_avviso_aperto", None)
        try:
            return w is not None and bool(w.winfo_exists())
        except Exception:
            return False

    def mostra_avviso(app, nuovi, prova=False):
        """Finestrella + (se acceso) notifica di Windows. Se un avviso è già aperto non ne apre un altro."""
        if not nuovi or avviso_aperto(app):
            return None
        w = AvvisoPopup(app, nuovi, prova)
        app._avviso_aperto = w
        if AV.notifica_windows_accesa(app.settings):
            notifica_windows(("(Prova) " if prova else "") + AV.titolo_avviso(nuovi), AV.testo_notifica(nuovi))
        return w

    # ---------------- il controllo periodico ----------------
    def controlla(app, dt=None, completo=None, mostra=True):
        """Un giro di controllo. Con completo=None decide da solo (la prima volta e poi ogni 10 minuti); mostra=False restituisce soltanto
        gli avvisi nuovi (serve ai test). -> la lista degli avvisi nuovi."""
        s = app.settings
        if not AV.avvisi_accesi(s):
            return []
        dt = dt or adesso()
        oggi, ora = dt.date().isoformat(), dt.strftime("%H:%M")
        try:
            dovuti = AV.promemoria_dovuti(promemoria_righe(app), oggi, ora)
            ultimo = getattr(app, "_av_completo", None)
            if completo is None:
                completo = ultimo is None or (dt - ultimo).total_seconds() >= CONTROLLO_COMPLETO_S
            res = None
            if completo:
                app._av_completo = dt
                res = OG.compila(OU.dati_oggi(H, app.db, s, oggi), oggi, OU.opzioni_oggi(s))
            visti = AV.visti_da_testo(s.get("avvisi_visti", ""), oggi)
            r = AV.da_avvisare(dovuti, res, visti, oggi)
        except Exception:
            return []
        if not r["nuovi"]:
            return []
        if mostra:
            if avviso_aperto(app):
                return []
            mostra_avviso(app, r["nuovi"])
            s["avvisi_visti"] = AV.visti_a_testo(r["visti"])
            H.save_settings(s)
        return r["nuovi"]

    def segna_visti(app, res, oggi):
        """«Da fare oggi» mostrato all'avvio: quello che c'era dentro non lo ripeto subito dopo in un avviso."""
        try:
            s = app.settings
            r = AV.da_avvisare([], res, AV.visti_da_testo(s.get("avvisi_visti", ""), oggi), oggi)
            s["avvisi_visti"] = AV.visti_a_testo(r["visti"])
            H.save_settings(s)
        except Exception:
            pass

    def giro(app):
        """Chiamata ogni minuto dal programma: controlla gli avvisi e, se serve, la lettura dei livelli."""
        try:
            app.after(CONTROLLO_MS, lambda: giro(app))
        except Exception:
            return None
        try:
            controlla(app)
            dt = adesso()
            if getattr(app, "_snmp_filo", None) is None and lettura_da_fare(app.settings, dt) and stampanti_da_leggere(app.db):
                avvia_lettura(app)
        except Exception:
            pass
        return None

    def avvio(app, primo_giro_ms=90 * 1000):
        """Dopo l'avvio: il primo controllo tra un minuto e mezzo (così non si accavalla con la lista di «Da fare oggi»)."""
        try:
            app.after(primo_giro_ms, lambda: giro(app))
        except Exception:
            pass

    # ---------------- Strumenti › Avvisi e promemoria ----------------
    class AvvisiDialog(ModalDialog):
        def __init__(self, app):
            super().__init__(app, "🔔  Avvisi e promemoria")
            self.app = app
            self.geometry("700x560")
            s = app.settings
            body = ttk.Frame(self, padding=(18, 14, 18, 4))
            body.pack(fill="both", expand=True)
            ttk.Label(body, text="Il programma ti avvisa con una finestrella in basso a destra (e, se vuoi, con una notifica di Windows) quando "
                                 "arriva l'ora di un promemoria o c'è qualcosa che non può aspettare. Avvisa solo finché il programma è aperto.",
                      style="Hint.TLabel", wraplength=650, justify="left").pack(anchor="w")
            self.v_att = tk.BooleanVar(value=AV.avvisi_accesi(s))
            self.v_win = tk.BooleanVar(value=AV.notifica_windows_accesa(s))
            ttk.Checkbutton(body, text="Mostrami gli avvisi mentre il programma è aperto", variable=self.v_att).pack(anchor="w", pady=(12, 0))
            ttk.Checkbutton(body, text="Mostrali anche come notifica di Windows (può non comparire con «Non disturbare» acceso)", variable=self.v_win).pack(anchor="w", pady=(4, 8))
            griglia = ttk.Frame(body)
            griglia.pack(anchor="w", pady=(4, 0))
            op = AV.opzioni_da_settings(s)
            self.vars = {}
            righe = [("soglia_toner", "Toner quasi finito: avvisami quando resta il", "% o meno", 1, 100),
                     ("giorni_arrivati", "Toner arrivato con la bolla e non montato: avvisami dopo", "giorni (0 = mai)", 0, 365),
                     ("giorni_fermi", "Intervento ancora aperto: segnalalo «fermo» dopo", "giorni (0 = mai)", 0, 365),
                     ("giorni_cambio", "Toner senza nessun cambio registrato: ricordamelo dopo", "giorni (0 = mai)", 0, 3650)]
            for n, (k, prima, dopo, mi, ma) in enumerate(righe):
                ttk.Label(griglia, text=prima).grid(row=n, column=0, sticky="w", pady=3)
                v = tk.StringVar(value=str(op[k]))
                self.vars[k] = (v, mi, ma)
                ttk.Spinbox(griglia, from_=mi, to=ma, textvariable=v, width=6).grid(row=n, column=1, padx=8, pady=3)
                ttk.Label(griglia, text=dopo).grid(row=n, column=2, sticky="w")
            ttk.Label(body, text="Un avviso (toner, bolle, interventi fermi) compare una volta al giorno. Un promemoria compare all'ora scelta "
                                 "e poi ogni giorno finché non lo segni «Fatto».", style="Hint.TLabel", wraplength=650, justify="left").pack(anchor="w", pady=(14, 0))
            self.lbl = ttk.Label(body, text="", foreground=H.RED)
            self.lbl.pack(anchor="w", pady=(8, 0))
            bot = ttk.Frame(self, padding=(18, 8, 18, 14))
            bot.pack(fill="x", side="bottom")
            ttk.Button(bot, text="Chiudi", command=self.destroy).pack(side="right")
            ttk.Button(bot, text="Salva", style="Save.TButton", command=self.salva).pack(side="right", padx=(0, 8))
            ttk.Button(bot, text="Prova l'avviso", command=self.prova).pack(side="left")
            ttk.Button(bot, text="Promemoria…", command=self.apri_promemoria).pack(side="left", padx=(8, 0))
            ttk.Button(bot, text="Livelli toner…", command=self.apri_livelli).pack(side="left", padx=(8, 0))

        def leggi(self):
            """-> {chiave: numero} oppure None (con l'errore scritto sotto) se un numero non va bene."""
            out = {}
            for k, (v, mi, ma) in self.vars.items():
                try:
                    n = int(str(v.get()).strip())
                except ValueError:
                    n = None
                if n is None or not mi <= n <= ma:
                    self.lbl.configure(text="Scrivi un numero intero da %d a %d in tutte le caselle." % (mi, ma))
                    return None
                out[k] = n
            return out

        def salva(self):
            n = self.leggi()
            if n is None:
                return False
            s = self.app.settings
            s["avvisi_attivi"] = "1" if self.v_att.get() else "0"
            s["avvisi_windows"] = "1" if self.v_win.get() else "0"
            for k, (nome, _p, _mi, _ma) in AV.OPZ_SETTINGS.items():
                s[nome] = str(n[k])
            H.save_settings(s)
            self.lbl.configure(text="")
            self.app._av_completo = None                  # al prossimo giro rilegge tutto con le soglie nuove
            return True

        def prova(self):
            esempio = [{"chiave": "promemoria", "tipo": "promemoria", "id": "", "titolo": "Esempio: richiamare l'assistenza", "sotto": "oggi alle 15:00", "sig": ""},
                       {"chiave": "toner", "tipo": "stampante", "id": "", "titolo": "Corridoio · toner nero", "sotto": "letto dalla stampante: 12%", "sig": ""}]
            return mostra_avviso(self.app, esempio, prova=True)

        def apri_promemoria(self):
            self.destroy()
            self.app.open_registro("promemoria")

        def apri_livelli(self):
            self.destroy()
            self.app.open_livelli()

    # ---------------- Strumenti › Livelli toner dalle stampanti ----------------
    class LivelliDialog(ModalDialog):
        def __init__(self, app, lettore=None):
            super().__init__(app, "🖨  Livelli toner dalle stampanti")
            self.app = app
            self.lettore = lettore
            self.geometry("1000x600")
            s = app.settings
            top = ttk.Frame(self, padding=(16, 12, 16, 2))
            top.pack(fill="x")
            ttk.Label(top, text="Il programma chiede alla stampante, all'indirizzo IP scritto nella sua scheda, quanto toner è rimasto (SNMP). "
                                "Serve che la stampante abbia SNMP acceso e che la rete dell'ufficio lasci passare la richiesta: se non risponde, "
                                "continua a valere la stima di sempre. La lettura non scrive niente sulla stampante.",
                      style="Hint.TLabel", wraplength=960, justify="left").pack(anchor="w")
            fr = ttk.Frame(self, padding=(16, 8, 16, 4))
            fr.pack(fill="both", expand=True)
            colonne = ("ip",) + tuple(c.lower() for c in COLONNE_COLORI) + ("esito",)
            self.tree = ttk.Treeview(fr, columns=colonne, show="tree headings", selectmode="browse")
            self.tree.heading("#0", text="Stampante")
            self.tree.column("#0", width=210, anchor="w")
            self.tree.heading("ip", text="Indirizzo IP")
            self.tree.column("ip", width=110, anchor="w")
            for c in COLONNE_COLORI:
                self.tree.heading(c.lower(), text=c)
                self.tree.column(c.lower(), width=68, anchor="center")
            self.tree.heading("esito", text="Ultima lettura")
            self.tree.column("esito", width=290, anchor="w")
            self.tree.pack(side="left", fill="both", expand=True)
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            sb.pack(side="left", fill="y")
            self.tree.configure(yscrollcommand=sb.set)
            imp = ttk.Frame(self, padding=(16, 4, 16, 2))
            imp.pack(fill="x")
            ttk.Label(imp, text="«Community» di lettura:").pack(side="left")
            self.v_comm = tk.StringVar(value=(s.get("snmp_community") or SN.COMMUNITY))
            ttk.Entry(imp, textvariable=self.v_comm, width=14).pack(side="left", padx=(6, 18))
            self.v_auto = tk.BooleanVar(value=str(s.get("snmp_auto", "")).strip() == "1")
            ttk.Checkbutton(imp, text="Leggi da solo, mentre il programma è aperto, ogni", variable=self.v_auto, command=self.salva_imp).pack(side="left")
            self.v_ore = tk.StringVar(value=str(s.get("snmp_ore", "6") or "6"))
            ttk.Spinbox(imp, from_=1, to=48, textvariable=self.v_ore, width=4, command=self.salva_imp).pack(side="left", padx=6)
            ttk.Label(imp, text="ore").pack(side="left")
            self.lbl = ttk.Label(self, text="", padding=(16, 2, 16, 0), style="Hint.TLabel", wraplength=960, justify="left")
            self.lbl.pack(fill="x")
            bot = ttk.Frame(self, padding=(16, 6, 16, 12))
            bot.pack(fill="x")
            ttk.Button(bot, text="Chiudi", command=self.destroy).pack(side="right")
            self.b_tutte = ttk.Button(bot, text="Leggi tutte adesso", style="Save.TButton", command=self.leggi_tutte)
            self.b_tutte.pack(side="right", padx=(0, 8))
            self.b_una = ttk.Button(bot, text="Leggi solo la selezionata", command=self.leggi_una)
            self.b_una.pack(side="right", padx=(0, 8))
            self.ordine = {}
            self.riempi()

        def righe(self):
            """[(id, nome, ip, {colore: pct}, testo esito)] di tutte le stampanti in servizio."""
            db = self.app.db
            letti, esiti = db.livelli_all(), db.livelli_esiti()
            out = []
            for r in db.conn.execute("SELECT s.id, s.nome, s.modello, s.ip, s.fuori_servizio, e.nome AS edificio FROM stampanti s "
                                     "JOIN edifici e ON e.id = s.edificio_id ORDER BY e.nome COLLATE NOCASE, s.piano DESC, s.ordine, s.id"):
                if r["fuori_servizio"]:
                    continue
                nome = (r["nome"] or "").strip() or (r["modello"] or "").strip() or "Stampante"
                ip = (r["ip"] or "").strip()
                per = letti.get(r["id"]) or {}
                e = esiti.get(r["id"])
                if not ip:
                    esito = "manca l'indirizzo IP nella scheda"
                elif not e:
                    esito = "mai letta"
                elif e["ok"]:
                    esito = "letta il %s" % it_breve(e["quando"])
                else:
                    ult = max((x["letto_il"] for x in per.values()), default="")
                    esito = "non risponde: %s%s" % (e["errore"] or "errore", (" (ultimo valore del %s)" % it_breve(ult)) if ult else "")
                out.append((r["id"], "%s · %s" % (r["edificio"], nome) if r["edificio"] else nome, ip,
                            {c: x["pct"] for c, x in per.items() if x.get("pct") is not None}, esito))
            return out

        def riempi(self):
            for iid in list(self.tree.get_children()):
                self.tree.delete(iid)
            self.ordine = {}
            for sid, nome, ip, per, esito in self.righe():
                iid = "s%d" % sid
                self.ordine[iid] = sid
                vals = [ip] + [("%d%%" % per[c]) if c in per else "" for c in COLONNE_COLORI] + [esito]
                self.tree.insert("", "end", iid=iid, text=nome, values=tuple(vals))

        def salva_imp(self):
            s = self.app.settings
            s["snmp_community"] = (self.v_comm.get() or SN.COMMUNITY).strip() or SN.COMMUNITY
            s["snmp_auto"] = "1" if self.v_auto.get() else "0"
            try:
                s["snmp_ore"] = str(max(1, min(48, int(str(self.v_ore.get()).strip()))))
            except ValueError:
                s["snmp_ore"] = "6"
            H.save_settings(s)

        def leggi_tutte(self):
            return self._leggi(None)

        def leggi_una(self):
            sel = self.tree.selection()
            if not sel or sel[0] not in self.ordine:
                self.lbl.configure(text="Scegli prima una stampante dall'elenco.")
                return None
            return self._leggi(self.ordine[sel[0]])

        def _leggi(self, sid, sincrono=False):
            self.salva_imp()
            elenco = [x for x in stampanti_da_leggere(self.app.db) if sid is None or x["id"] == sid]
            if not elenco:
                self.lbl.configure(text="Nessuna stampante da leggere: scrivi l'indirizzo IP nella scheda della stampante.")
                return None
            self.lbl.configure(text="Sto chiedendo il livello a %d %s… (può volerci qualche secondo)" % (len(elenco), "stampante" if len(elenco) == 1 else "stampanti"))
            self.b_tutte.configure(state="disabled")
            self.b_una.configure(state="disabled")
            return avvia_lettura(self.app, elenco, self.lettore, sincrono, self.finito)

        def finito(self, risultati):
            try:
                if not self.winfo_exists():
                    return
                self.b_tutte.configure(state="normal")
                self.b_una.configure(state="normal")
                ok = sum(1 for r in risultati.values() if r.get("ok"))
                self.lbl.configure(text="Fatto: %d lette, %d senza risposta." % (ok, len(risultati) - ok))
                self.riempi()
            except Exception:
                pass

    return {"AvvisiDialog": AvvisiDialog, "LivelliDialog": LivelliDialog, "avvisi_avvio": avvio, "avvisi_giro": giro,
            "avvisi_controlla": controlla, "avvisi_segna_visti": segna_visti, "avvisi_mostra": mostra_avviso,
            "avvisi_lettura": avvia_lettura, "avvisi_lettura_da_fare": lettura_da_fare, "avvisi_promemoria_fatto": promemoria_fatto, "avvisi_promemoria_rinvia": promemoria_rinvia}
