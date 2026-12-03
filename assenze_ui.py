# -*- coding: utf-8 -*-
"""
Scheda «Lavoro» del PC: ferie e permessi, trasferte, saldo ore, presenze, foglio per chi ti sostituisce,
più «I miei dati per i moduli» (cognome, nome, telefono, sostituto e la firma, scritti una volta sola)
e il tasto «Crea il modulo Word» della lista Ferie e permessi. La logica del file Word sta in assenze.py.
"""
import base64
import io
import os
from datetime import date

import assenze as A


def install(H):
    tk, ttk, messagebox, filedialog = H.tk, H.ttk, H.messagebox, H.filedialog
    RG = H.RG
    APP_NAME = H.APP_NAME
    stato = {"app": None}

    def oggi():
        return date.today().isoformat()

    # ------------------------------------------------------------------------------------------
    # La firma: una sola, sul PC e sul telefono
    # ------------------------------------------------------------------------------------------
    def firma_locale():
        """Byte del PNG della firma salvata nel programma (la stessa dei verbali), o None."""
        p = H.saved_signature()
        if not p:
            return None
        try:
            with open(p, "rb") as fh:
                return fh.read()
        except OSError:
            return None

    def _scrivi_firma_locale(png):
        p = H.saved_signature_path()
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "wb") as fh:
            fh.write(png)

    def _salva_record(app, cambi):
        conn = app.db.conn
        dati = dict(A.leggi_anagrafica(conn))
        dati.update(cambi)
        mod = H.now_utc_iso()
        A.salva_anagrafica(conn, dati, mod, oggi())
        if "firma" in cambi:
            app.settings["firma_ts"] = mod
            app._salva_impostazioni()
        return dati

    def allinea_firma(app):
        """La firma del programma (quella dei verbali) e quella dei «Dati per i moduli» sono la stessa: se manca da una
        parte si copia dall'altra; se sono diverse vince la più recente. Se la togli di proposito resta tolta."""
        try:
            conn = app.db.conn
            r = RG.prendi(conn, A.UID_ANAGRAFICA)
            vivo = bool(r) and not r.get("eliminata")
            dati = r["dati"] if vivo else {}
            rf = A.firma_da_dati(dati)
            loc = firma_locale()
            tolta = app.settings.get("firma_tolta") == "1"
            if loc and not rf:
                _salva_record(app, {"firma": A.firma_a_dati(loc)})
            elif rf and not loc and not tolta:
                _scrivi_firma_locale(rf)
                app.settings["firma_ts"] = r["modificato"] or ""
                app._salva_impostazioni()
            elif rf and loc and rf != loc:
                if (r["modificato"] or "") > (app.settings.get("firma_ts") or ""):
                    _scrivi_firma_locale(rf)
                    app.settings["firma_ts"] = r["modificato"] or ""
                    app._salva_impostazioni()
                else:
                    _salva_record(app, {"firma": A.firma_a_dati(loc)})
        except Exception:
            pass          # la firma resta com'è: non deve mai bloccare il programma

    def hook_firma(evento, app=None):
        """Chiamata da helpdesk.py quando la firma cambia (scelta nei verbali o qui), o dopo un import dal telefono."""
        app = app or stato["app"]
        if app is None:
            return
        try:
            if evento == "salvata":
                app.settings["firma_tolta"] = ""
                png = firma_locale()
                if png:
                    _salva_record(app, {"firma": A.firma_a_dati(png)})
            elif evento == "tolta":
                app.settings["firma_tolta"] = "1"
                app._salva_impostazioni()
            else:
                allinea_firma(app)
        except Exception:
            pass
        pannello = stato.get("pannello")
        if pannello is not None:
            try:
                pannello.aggiorna()
            except Exception:
                pass

    H.FIRMA_HOOK = hook_firma

    # ------------------------------------------------------------------------------------------
    # Il modulo Word
    # ------------------------------------------------------------------------------------------
    def cartella_proposta(app):
        c = app.settings.get("assenze_cartella") or ""
        if c and os.path.isdir(c):
            return c
        base = app.settings.get("cartella_verbali_base") or app.settings.get("cartella_verbali") or ""
        if base and os.path.isdir(base):
            return base
        return os.path.expanduser("~")

    def crea_word(parent, app, dati, path=None):
        """Crea il modulo Word di una richiesta (dati = campi della richiesta). Chiede dove salvarlo, con il nome già
        scritto come «Modulistica Ferie - Permessi_Mese_Cognome_Nome_Inail…». Ritorna il percorso, o None."""
        allinea_firma(app)
        an = A.leggi_anagrafica(app.db.conn)
        png = firma_locale()
        try:
            nome, contenuto = A.crea_docx(dati, an, png, app.settings.get("sede_citta") or "Firenze")
        except A.AssenzaError as e:
            messagebox.showwarning(APP_NAME, str(e), parent=parent)
            return None
        if path is None:
            path = filedialog.asksaveasfilename(parent=parent, title="Salva il modulo Word", defaultextension=".docx",
                                                initialfile=nome, initialdir=cartella_proposta(app),
                                                filetypes=[("Documento Word", "*.docx")])
        if not path:
            return None
        try:
            with open(path, "wb") as fh:
                fh.write(contenuto)
        except OSError as e:
            messagebox.showerror(APP_NAME, "Non riesco a salvare il file:\n\n%s" % e, parent=parent)
            return None
        app.settings["assenze_cartella"] = os.path.dirname(path)
        app._salva_impostazioni()
        avviso = "" if png else ("\n\nLa firma non c'è ancora: la casella in fondo resta vuota. Puoi metterla nella scheda "
                                 "«Lavoro», in «I miei dati per i moduli».")
        messagebox.showinfo(APP_NAME, "Modulo creato:\n\n%s%s" % (path, avviso), parent=parent)
        if hasattr(H, "open_path"):
            H.open_path(path)
        return path

    # ------------------------------------------------------------------------------------------
    # La scheda «Lavoro»
    # ------------------------------------------------------------------------------------------
    TESSERE = [("assenza", "🏖  Ferie e permessi", "open_registro"), ("trasferta", "🚗  Trasferte e appuntamenti", "open_registro"),
               ("ore", "⏱  Saldo ore (straordinari e recuperi)", "open_registro"),
               (None, "📅  Presenze del mese (foglio Excel)", "open_presenze"),
               (None, "🧳  Foglio per chi mi sostituisce", "open_sostituto")]

    class LavoroPanel(ttk.Frame):
        def __init__(self, master, app):
            super().__init__(master)
            self.app = app
            stato["app"], stato["pannello"] = app, self
            self.pack(fill="both", expand=True)
            sf = H.ScrollFrame(self)
            sf.pack(fill="both", expand=True)
            f = sf.inner
            f.columnconfigure(0, weight=1)
            ttk.Label(f, text="Lavoro", font=("Segoe UI", 14, "bold")).grid(row=0, column=0, sticky="w")
            ttk.Label(f, style="Hint.TLabel", wraplength=860, justify="left",
                      text="Tutto quello che riguarda il tuo lavoro: ferie e permessi, trasferte, saldo ore, presenze."
                      ).grid(row=1, column=0, sticky="w", pady=(0, 10))
            ttk.Button(f, text="＋ Nuova richiesta di ferie o permesso…", style="Save.TButton",
                       command=self.nuova_richiesta).grid(row=2, column=0, sticky="w", pady=(0, 12))
            tess = ttk.Frame(f)
            tess.grid(row=3, column=0, sticky="ew")
            tess.columnconfigure(0, weight=1)
            tess.columnconfigure(1, weight=1)
            self.sotto = {}
            for i, (coll, titolo, metodo) in enumerate(TESSERE):
                box = ttk.Frame(tess, padding=(0, 0, 14, 10))
                box.grid(row=i // 2, column=i % 2, sticky="ew")
                ttk.Button(box, text=titolo, width=40,
                           command=(lambda c=coll, m=metodo: self.apri(c, m))).pack(anchor="w")
                lab = ttk.Label(box, style="Hint.TLabel", text="")
                lab.pack(anchor="w", padx=(4, 0))
                self.sotto[i] = lab
            dati = ttk.LabelFrame(f, text="I miei dati per i moduli", padding=12)
            dati.grid(row=4, column=0, sticky="ew", pady=(10, 0))
            dati.columnconfigure(1, weight=1)
            ttk.Label(dati, style="Hint.TLabel", wraplength=820, justify="left",
                      text="Si scrivono una volta sola e valgono per tutti i file che crei (modulo Word delle ferie, verbali). "
                           "Arrivano da soli anche sul telefono con lo scambio."
                      ).grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 8))
            self.vars = {}
            for r, (k, et) in enumerate([("cognome", "Cognome"), ("nome", "Nome"), ("telefono", "Telefono"),
                                         ("sostituto", "Chi ti sostituisce di solito (nome, telefono, email)")], 1):
                ttk.Label(dati, text=et).grid(row=r, column=0, sticky="w", padx=(0, 12), pady=4)
                self.vars[k] = tk.StringVar()
                ttk.Entry(dati, textvariable=self.vars[k], width=60).grid(row=r, column=1, sticky="ew", pady=4)
            ttk.Label(dati, text="La mia firma").grid(row=5, column=0, sticky="nw", padx=(0, 12), pady=(8, 4))
            fr = ttk.Frame(dati)
            fr.grid(row=5, column=1, sticky="w", pady=(8, 4))
            self.img_firma = ttk.Label(fr)
            self.img_firma.pack(anchor="w")
            self.lbl_firma = ttk.Label(fr, text="")
            self.lbl_firma.pack(anchor="w")
            bt = ttk.Frame(fr)
            bt.pack(anchor="w", pady=(6, 0))
            ttk.Button(bt, text="Scegli l'immagine della firma…", command=self.scegli_firma).pack(side="left")
            ttk.Button(bt, text="Togli la firma", command=self.togli_firma).pack(side="left", padx=(8, 0))
            ttk.Label(dati, style="Hint.TLabel", wraplength=820, justify="left",
                      text="Una foto o una scansione della tua firma su foglio bianco: ritaglio i margini e tolgo il fondo. "
                           "Finisce nella casella in fondo al modulo Word ed è la stessa dei verbali."
                      ).grid(row=6, column=0, columnspan=2, sticky="w", pady=(4, 0))
            bs = ttk.Frame(dati)
            bs.grid(row=7, column=0, columnspan=2, sticky="w", pady=(10, 0))
            ttk.Button(bs, text="Salva i miei dati", style="Save.TButton", command=self.salva).pack(side="left")
            self.msg = ttk.Label(bs, style="Hint.TLabel", text="")
            self.msg.pack(side="left", padx=(12, 0))
            self.aggiorna()

        # ---- tessere ----
        def apri(self, coll, metodo):
            if coll:
                return getattr(self.app, metodo)(coll)
            return getattr(self.app, metodo)()

        def nuova_richiesta(self):
            dlg = self.app.open_registro("assenza")
            if dlg is not None and hasattr(dlg, "nuovo"):
                dlg.nuovo()

        def aggiorna(self):
            """Rilegge i riepiloghi, i dati personali e la firma."""
            conn = self.app.db.conn
            for i, (coll, titolo, metodo) in enumerate(TESSERE):
                if coll:
                    self.sotto[i].configure(text=RG.riepilogo(coll, RG.lista(conn, coll)))
                elif metodo == "open_presenze":
                    self.sotto[i].configure(text="il foglio del mese, identico al tuo modello")
                else:
                    self.sotto[i].configure(text="la pagina per chi ti sostituisce, in PDF")
            allinea_firma(self.app)
            an = A.leggi_anagrafica(conn)
            for k, v in self.vars.items():
                v.set(an.get(k, ""))
            self._mostra_firma()

        def _mostra_firma(self):
            png = firma_locale()
            self._foto = None
            self.img_firma.configure(image="", text="")
            if not png:
                self.lbl_firma.configure(text="Non c'è ancora una firma salvata.")
                return
            self.lbl_firma.configure(text="Firma salvata: sì.")
            try:
                from PIL import Image
                im = Image.open(io.BytesIO(png)).convert("RGBA")
                im.thumbnail((260, 90))
                fondo = Image.new("RGBA", im.size, (255, 255, 255, 255))
                fondo.alpha_composite(im)
                buf = io.BytesIO()
                fondo.convert("RGB").save(buf, "PNG")
                self._foto = tk.PhotoImage(data=base64.b64encode(buf.getvalue()).decode("ascii"))
                self.img_firma.configure(image=self._foto)
            except Exception:
                pass                  # senza anteprima, il testo basta

        # ---- dati personali e firma ----
        def salva(self):
            cambi = {k: v.get() for k, v in self.vars.items()}
            _salva_record(self.app, cambi)
            self.msg.configure(text="Salvato.")

        def scegli_firma(self):
            if hasattr(H, "pick_signature_image") and H.pick_signature_image(self):
                self._mostra_firma()
                self.msg.configure(text="Firma salvata.")

        def togli_firma(self):
            if not H.saved_signature():
                return
            if messagebox.askyesno(APP_NAME, "Togliere la firma salvata dal programma?\n\nI verbali e i moduli già fatti tengono "
                                             "la loro copia.", parent=self):
                try:
                    os.remove(H.saved_signature_path())
                except OSError:
                    pass
                hook_firma("tolta")
                self._mostra_firma()

    return {"LavoroPanel": LavoroPanel, "assenza_crea_word": crea_word, "assenza_allinea_firma": allinea_firma}
