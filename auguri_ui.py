# -*- coding: utf-8 -*-
"""
Finestre degli Auguri di Natale (solo PC), dentro la scheda «Lavoro»:
 - elenco dei destinatari (nome, cognome, indirizzo, auguri solo per lui/lei),
 - «Crea busta e biglietto»: per ogni persona una cartella «Auguri - Cognome Nome» dentro «Auguri», con i due Word,
 - impostazioni: foto del davanti, logo della busta, auguri di partenza, bordo attorno agli auguri, misure.
La logica (i file Word, i nomi, i dati) sta in auguri.py. I destinatari non vanno nel database e quindi nemmeno
nel file di scambio con il telefono.
"""
import base64
import io
import os
from datetime import date

import assenze as A
import auguri as G


def install(H):
    tk, ttk, messagebox, filedialog = H.tk, H.ttk, H.messagebox, H.filedialog
    APP_NAME = H.APP_NAME

    # ------------------------------------------------------------------------------------------
    # La cartella «Auguri»
    # ------------------------------------------------------------------------------------------
    def cartella_proposta(app):
        """Da dove parte la finestra «scegli la cartella»: accanto a «Modulo Permessi», poi la cartella dei verbali, poi OneDrive."""
        for c in (app.settings.get("auguri_base"), app.settings.get("assenze_base"), app.settings.get("cartella_verbali_base"),
                  app.settings.get("cartella_verbali")):
            if c and os.path.isdir(c):
                nome = os.path.basename(os.path.normpath(c)).lower()
                return os.path.dirname(os.path.normpath(c)) if nome in (A.NOME_CARTELLA.lower(), G.NOME_CARTELLA.lower()) else c
        try:
            od = H.VX.cartelle_onedrive(os.path.expanduser("~")) if getattr(H, "VX", None) else []
            if od and os.path.isdir(od[0]):
                return od[0]
        except Exception:
            pass
        return os.path.expanduser("~")

    def scegli_base(parent, app, scelta=None, spiega=True):
        """Chiede dove tenere la cartella «Auguri» (la prima volta, o quando la cambi) e la crea. Ritorna la cartella o ''."""
        if scelta is None:
            if spiega:
                messagebox.showinfo(APP_NAME, "Scegli la cartella dove tenere gli auguri.\n\nDentro creo «%s» e, per ogni persona, una "
                                    "cartella «Auguri - Cognome Nome» con la busta e il biglietto. Non te lo chiedo più." % G.NOME_CARTELLA,
                                    parent=parent)
            scelta = filedialog.askdirectory(parent=parent, title="Dove metto la cartella degli auguri?",
                                             initialdir=cartella_proposta(app), mustexist=False)
        if not scelta:
            return ""
        radice = G.radice_auguri(scelta)
        try:
            os.makedirs(radice, exist_ok=True)
        except OSError as e:
            messagebox.showerror(APP_NAME, "Non riesco a usare questa cartella.\n\n%s" % e, parent=parent)
            return ""
        app.settings["auguri_base"] = radice
        app._salva_impostazioni()
        return radice

    def base_auguri(parent, app):
        """La cartella «Auguri» scelta (se c'è ancora) o te la chiedo."""
        b = (app.settings.get("auguri_base") or "").strip()
        if b and os.path.isdir(b):
            return b
        if b:
            messagebox.showinfo(APP_NAME, "Non trovo più la cartella degli auguri dove l'avevi messa:\n%s\n\nScegli dove si trova adesso "
                                "(o dove la vuoi)." % b, parent=parent)
            return scegli_base(parent, app, spiega=False)
        return scegli_base(parent, app)

    def _miniatura(raw, w, h):
        """Piccola anteprima per la finestra (PhotoImage), o None se non si riesce."""
        try:
            from PIL import Image
            im = Image.open(io.BytesIO(raw))
            im.load()
            im = im.convert("RGBA")
            fondo = Image.new("RGBA", im.size, (255, 255, 255, 255))
            fondo.alpha_composite(im)
            im = fondo.convert("RGB")
            im.thumbnail((w, h))
            buf = io.BytesIO()
            im.save(buf, "PNG")
            return tk.PhotoImage(data=base64.b64encode(buf.getvalue()).decode("ascii"))
        except Exception:
            return None

    def leggi_file_scelto(parent, titolo):
        f = filedialog.askopenfilename(parent=parent, title=titolo, filetypes=[("Immagini", "*.jpg *.jpeg *.png *.bmp *.gif *.webp *.tif *.tiff"),
                                                                              ("Tutti i file", "*.*")])
        if not f:
            return None
        try:
            with open(f, "rb") as fh:
                return fh.read()
        except OSError as e:
            messagebox.showerror(APP_NAME, "Non riesco a leggere il file:\n\n%s" % e, parent=parent)
            return None

    # ------------------------------------------------------------------------------------------
    # Un destinatario
    # ------------------------------------------------------------------------------------------
    class DestinatarioForm(H.ModalDialog):
        CAMPI = [("intest", "Intestazione (per esempio Gent.mi, Spett.le, Gent.ma)"), ("cognome", "Cognome"), ("nome", "Nome"),
                 ("via", "Via e numero"), ("cap", "CAP"), ("comune", "Comune"), ("provincia", "Provincia o regione")]

        def __init__(self, parent, app, dest=None, dopo=None):
            super().__init__(parent, "🎄  Destinatario degli auguri")
            self.app, self.dest, self.dopo = app, dict(dest or {}), dopo
            self.geometry("720x640")
            f, barra = self.corpo_scorrevole()
            f.columnconfigure(1, weight=1)
            ttk.Label(f, style="Hint.TLabel", wraplength=660, justify="left",
                      text="Scrivi i dati come li vuoi sulla busta. Se è un ente o una famiglia, scrivi il nome nel campo «Cognome» "
                           "e lascia vuoto «Nome».").grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 10))
            self.vars = {}
            for r, (k, et) in enumerate(self.CAMPI, 1):
                ttk.Label(f, text=et).grid(row=r, column=0, sticky="w", pady=4, padx=(0, 12))
                v = tk.StringVar(value=self.dest.get(k, G.INTEST_BASE if k == "intest" and not dest else ""))
                ttk.Entry(f, textvariable=v, width=40).grid(row=r, column=1, sticky="ew", pady=4)
                v.trace_add("write", lambda *a: self.mostra())
                self.vars[k] = v
            n = len(self.CAMPI) + 1
            ttk.Label(f, text="Come esce sulla busta").grid(row=n, column=0, sticky="nw", pady=(12, 0), padx=(0, 12))
            self.lbl = ttk.Label(f, text="", justify="left", font=("Times New Roman", 12))
            self.lbl.grid(row=n, column=1, sticky="w", pady=(12, 0))
            ttk.Label(f, text="Auguri solo per questa persona\n(se lasci vuoto uso quelli di partenza)").grid(row=n + 1, column=0, sticky="nw", pady=(14, 0), padx=(0, 12))
            self.txt = H.make_text(f, 6)
            self.txt.grid(row=n + 1, column=1, sticky="ew", pady=(14, 0))
            self.txt.insert("1.0", self.dest.get("testo", ""))
            self.msg = ttk.Label(f, style="Hint.TLabel", text="", wraplength=660, justify="left")
            self.msg.grid(row=n + 2, column=0, columnspan=2, sticky="w", pady=(8, 0))
            ttk.Button(barra, text="Salva", style="Save.TButton", command=self.salva).pack(side="left")
            ttk.Button(barra, text="Annulla", command=self.destroy).pack(side="left", padx=8)
            self.mostra()

        def valori(self):
            d = {k: v.get() for k, v in self.vars.items()}
            d["testo"] = self.txt.get("1.0", "end").strip("\n")
            d["id"] = self.dest.get("id", "")
            return G.pulisci_destinatario(d)

        def mostra(self):
            righe = G.righe_indirizzo(self.valori())
            self.lbl.configure(text="\n".join(righe) if righe else "(scrivi almeno il nome e la via)")

        def salva(self):
            d = self.valori()
            if not (d["cognome"] or d["nome"]):
                self.msg.configure(text="Scrivi almeno il cognome (o il nome) del destinatario.")
                return None
            if not d["via"]:
                if not messagebox.askyesno(APP_NAME, "La via non c'è: la busta esce senza indirizzo.\n\nSalvo lo stesso?", parent=self):
                    return None
            if self.dopo:
                self.dopo(d)
            self.destroy()
            return d

    # ------------------------------------------------------------------------------------------
    # Le impostazioni: foto, logo, auguri di partenza, misure
    # ------------------------------------------------------------------------------------------
    class ImpostazioniDialog(H.ModalDialog):
        def __init__(self, parent, app, dopo=None):
            super().__init__(parent, "🎄  Impostazioni degli auguri")
            self.app, self.dopo = app, dopo
            self.dati = H.data_dir()
            self.info = G.leggi(self.dati)
            imp = self.info["impostazioni"]
            self.salvate = os.path.isfile(os.path.join(G.cartella_dati(self.dati), G.NOME_FILE_DATI))
            self.geometry("860x760")
            f, barra = self.corpo_scorrevole()
            f.columnconfigure(1, weight=1)
            # foto del davanti
            fr = ttk.LabelFrame(f, text="Foto del davanti del biglietto", padding=10)
            fr.grid(row=0, column=0, columnspan=2, sticky="ew", pady=(0, 10))
            self.img_foto = ttk.Label(fr)
            self.img_foto.pack(side="left", padx=(0, 14))
            col = ttk.Frame(fr)
            col.pack(side="left", fill="x", expand=True)
            self.lbl_foto = ttk.Label(col, text="", wraplength=520, justify="left")
            self.lbl_foto.pack(anchor="w")
            b = ttk.Frame(col)
            b.pack(anchor="w", pady=(6, 0))
            ttk.Button(b, text="Scegli la foto…", command=self.scegli_foto).pack(side="left")
            ttk.Button(b, text="Togli la foto", command=self.togli_foto).pack(side="left", padx=8)
            ttk.Label(col, style="Hint.TLabel", wraplength=520, justify="left",
                      text="Si cambia quando vuoi. La foto riempie la cornice delle misure qui sotto (viene tagliata senza deformarla); se è "
                           "orizzontale e la cornice è in piedi, la giro di 90° come nel tuo Word.").pack(anchor="w", pady=(6, 0))
            # logo della busta
            fl = ttk.LabelFrame(f, text="Logo della busta", padding=10)
            fl.grid(row=1, column=0, columnspan=2, sticky="ew", pady=(0, 10))
            self.img_logo = ttk.Label(fl)
            self.img_logo.pack(side="left", padx=(0, 14))
            col2 = ttk.Frame(fl)
            col2.pack(side="left", fill="x", expand=True)
            self.lbl_logo = ttk.Label(col2, text="", wraplength=520, justify="left")
            self.lbl_logo.pack(anchor="w")
            b2 = ttk.Frame(col2)
            b2.pack(anchor="w", pady=(6, 0))
            ttk.Button(b2, text="Scegli un altro logo…", command=self.scegli_logo).pack(side="left")
            ttk.Button(b2, text="Rimetti il logo di partenza", command=self.logo_base).pack(side="left", padx=8)
            # auguri
            ttk.Label(f, text="Bordo nero attorno agli auguri").grid(row=2, column=0, sticky="w", pady=6, padx=(0, 12))
            self.var_bordo = tk.StringVar(value=imp["bordo"])
            ttk.Combobox(f, textvariable=self.var_bordo, values=[G.BORDO_SI, G.BORDO_NO], state="readonly", width=8).grid(row=2, column=1, sticky="w", pady=6)
            ttk.Label(f, text="Posizione degli auguri nella striscia").grid(row=3, column=0, sticky="w", pady=6, padx=(0, 12))
            self.var_allinea = tk.StringVar(value=imp["allinea"])
            ttk.Combobox(f, textvariable=self.var_allinea, values=G.ALLINEA, state="readonly", width=34).grid(row=3, column=1, sticky="w", pady=6)
            ttk.Label(f, text="Grandezza del carattere (pt)\n(si riduce da sola se il testo è lungo)").grid(row=4, column=0, sticky="w", pady=6, padx=(0, 12))
            self.var_corpo = tk.StringVar(value=imp["corpo"])
            ttk.Entry(f, textvariable=self.var_corpo, width=6).grid(row=4, column=1, sticky="w", pady=6)
            ttk.Label(f, text="Auguri di partenza\n(per chi non ne ha di suoi)").grid(row=5, column=0, sticky="nw", pady=6, padx=(0, 12))
            self.txt = H.make_text(f, 6)
            self.txt.grid(row=5, column=1, sticky="ew", pady=6)
            self.txt.insert("1.0", imp["testo"] if self.salvate else self.testo_iniziale())
            # misure
            fm = ttk.LabelFrame(f, text="Misure in centimetri (quelle del tuo Word: se dopo la prova di stampa serve spostare qualcosa, cambia qui)", padding=10)
            fm.grid(row=6, column=0, columnspan=2, sticky="ew", pady=(10, 0))
            fm.columnconfigure(1, weight=1)
            fm.columnconfigure(3, weight=1)
            self.vars_mis = {}
            for i, (k, et, v, mn) in enumerate(G.MISURE):
                r, c = i // 2, (i % 2) * 2
                ttk.Label(fm, text=et).grid(row=r, column=c, sticky="w", pady=3, padx=(0, 8))
                var = tk.StringVar(value=imp["misure"].get(k, G.centi_cm(v)))
                ttk.Entry(fm, textvariable=var, width=8).grid(row=r, column=c + 1, sticky="w", pady=3, padx=(0, 18))
                self.vars_mis[k] = var
            ttk.Button(fm, text="Rimetti le misure del mio Word", command=self.misure_base).grid(row=(len(G.MISURE) + 1) // 2, column=0, columnspan=4, sticky="w", pady=(10, 0))
            self.msg = ttk.Label(f, style="Hint.TLabel", text="", wraplength=780, justify="left")
            self.msg.grid(row=7, column=0, columnspan=2, sticky="w", pady=(8, 0))
            ttk.Button(barra, text="Salva", style="Save.TButton", command=self.salva).pack(side="left")
            ttk.Button(barra, text="Chiudi", command=self.destroy).pack(side="left", padx=8)
            self.mostra()

        def testo_iniziale(self):
            """La prima volta: «BUON NATALE» e sotto il tuo nome e cognome (quelli di «I miei dati per i moduli»), in maiuscolo come nel tuo Word."""
            try:
                an = A.leggi_anagrafica(self.app.db.conn)
                firma = " ".join(x for x in [(an.get("nome") or "").strip(), (an.get("cognome") or "").strip()] if x).upper()
            except Exception:
                firma = ""
            return G.TESTO_BASE + ("\n" + firma if firma else "")

        def mostra(self):
            foto = G.foto_davanti(self.dati)
            self._p1 = _miniatura(foto, 150, 150) if foto else None
            self.img_foto.configure(image=self._p1 or "")
            if foto:
                w, h, _e = G.dim_immagine(foto)
                self.lbl_foto.configure(text="Foto scelta: %d x %d pixel." % (w, h))
            else:
                self.lbl_foto.configure(text="Non c'è ancora una foto: senza, il biglietto non si può creare.")
            custom = G.leggi_file(self.dati, G.NOME_LOGO)
            self._p2 = _miniatura(custom or G.L.logo_png(), 150, 110)
            self.img_logo.configure(image=self._p2 or "")
            self.lbl_logo.configure(text="Logo scelto da te." if custom else "Logo di partenza: INAIL, Direzione territoriale, Firenze.")

        def scegli_foto(self):
            raw = leggi_file_scelto(self, "Scegli la foto del davanti del biglietto")
            if raw is None:
                return None
            try:
                G.salva_file(self.dati, G.NOME_FOTO, G.prepara_foto(raw))
            except G.AuguriError as e:
                messagebox.showwarning(APP_NAME, str(e), parent=self)
                return None
            self.mostra()
            self.msg.configure(text="Foto salvata.")
            return True

        def togli_foto(self):
            G.togli_file(self.dati, G.NOME_FOTO)
            self.mostra()

        def scegli_logo(self):
            raw = leggi_file_scelto(self, "Scegli il logo per la busta")
            if raw is None:
                return None
            try:
                G.dim_immagine(raw)
                if len(raw) > 3000000:
                    raise G.AuguriError("Il file è troppo grande (più di 3 MB): scegli un logo più leggero.")
                G.salva_file(self.dati, G.NOME_LOGO, raw)
            except G.AuguriError as e:
                messagebox.showwarning(APP_NAME, str(e), parent=self)
                return None
            self.mostra()
            self.msg.configure(text="Logo salvato.")
            return True

        def logo_base(self):
            G.togli_file(self.dati, G.NOME_LOGO)
            self.mostra()

        def misure_base(self):
            for k, _et, v, _mn in G.MISURE:
                self.vars_mis[k].set(G.centi_cm(v))

        def salva(self):
            mis, sbagliate = {}, []
            for k, et, v, mn in G.MISURE:
                s = self.vars_mis[k].get().strip()
                if not s or G.cm_centi(s, None, mn) == v:
                    continue                           # vuoto o uguale a quella di partenza: non serve scriverla
                if G.cm_centi(s, None, mn) is None:
                    sbagliate.append(et)
                else:
                    mis[k] = s
            testo = self.txt.get("1.0", "end").strip("\n")
            corpo = self.var_corpo.get().strip()
            self.info["impostazioni"] = {"testo": testo, "bordo": self.var_bordo.get(), "allinea": self.var_allinea.get(), "corpo": corpo, "misure": mis}
            try:
                self.info = G.scrivi(self.dati, self.info)
            except OSError as e:
                messagebox.showerror(APP_NAME, "Non riesco a salvare:\n\n%s" % e, parent=self)
                return None
            if corpo and not (corpo.isdigit() and G.CORPO_MIN <= int(corpo) <= G.CORPO_MAX):
                sbagliate.append("Grandezza del carattere (un numero da %d a %d)" % (G.CORPO_MIN, G.CORPO_MAX))
            self.msg.configure(text="Salvato." if not sbagliate else
                               "Salvato, ma queste voci non le ho capite (le misure vanno scritte in cm, per esempio 4,5) e ho tenuto quelle di prima:\n- "
                               + "\n- ".join(sbagliate))
            if self.dopo:
                self.dopo()
            return self.info

    # ------------------------------------------------------------------------------------------
    # L'elenco dei destinatari
    # ------------------------------------------------------------------------------------------
    class AuguriDialog(H.ModalDialog):
        def __init__(self, parent):
            super().__init__(parent, "🎄  Auguri di Natale: busta e biglietto")
            self.app = parent
            self.dati = H.data_dir()
            self.geometry("1000x640")
            f = ttk.Frame(self, padding=14)
            f.pack(fill="both", expand=True)
            ttk.Label(f, style="Hint.TLabel", wraplength=940, justify="left",
                      text="Per ogni destinatario crei la busta (18 x 12 cm, con il logo INAIL) e il biglietto (11,4 x 16,2 cm, con la foto della palla "
                           "e gli auguri, come nel tuo Word: si stampa e si gira il foglio). I file vanno in «Auguri» › «Auguri - Cognome Nome». "
                           "Questi dati restano solo su questo PC."
                      ).pack(anchor="w", pady=(0, 8))
            barra = ttk.Frame(f)
            barra.pack(fill="x")
            ttk.Button(barra, text="＋ Nuovo destinatario", style="Save.TButton", command=self.nuovo).pack(side="left")
            ttk.Button(barra, text="Modifica", command=self.modifica).pack(side="left", padx=(8, 0))
            ttk.Button(barra, text="Elimina", command=self.elimina).pack(side="left", padx=(8, 0))
            ttk.Button(barra, text="⚙ Foto, logo e auguri di partenza…", command=self.impostazioni).pack(side="right")
            cols = ("cognome", "nome", "indirizzo", "auguri", "file")
            fr = ttk.Frame(f)
            fr.pack(fill="both", expand=True, pady=(10, 0))
            self.tree = ttk.Treeview(fr, columns=cols, show="headings", selectmode="browse")
            for k, et, w in (("cognome", "Cognome", 150), ("nome", "Nome", 130), ("indirizzo", "Indirizzo", 330), ("auguri", "Auguri", 110), ("file", "Cartella", 150)):
                self.tree.heading(k, text=et)
                self.tree.column(k, width=w, anchor="w")
            sb = ttk.Scrollbar(fr, orient="vertical", command=self.tree.yview)
            self.tree.configure(yscrollcommand=sb.set)
            self.tree.pack(side="left", fill="both", expand=True)
            sb.pack(side="right", fill="y")
            self.tree.bind("<Double-1>", lambda e: self.modifica())
            self.lbl = ttk.Label(f, text="", style="Hint.TLabel", wraplength=940, justify="left")
            self.lbl.pack(anchor="w", pady=(8, 0))
            self.lbl_dove = ttk.Label(f, text="", style="Hint.TLabel", wraplength=940, justify="left")
            self.lbl_dove.pack(anchor="w", pady=(2, 0))
            az = ttk.Frame(f)
            az.pack(fill="x", pady=(8, 0))
            ttk.Button(az, text="🎄 Crea busta e biglietto", style="Save.TButton", command=self.crea_scelto).pack(side="left")
            ttk.Button(az, text="Crea per tutti", command=self.crea_tutti).pack(side="left", padx=(8, 0))
            ttk.Button(az, text="Apri la cartella Auguri", command=self.apri_cartella).pack(side="left", padx=(8, 0))
            ttk.Button(az, text="Cambia cartella…", command=self.cambia_cartella).pack(side="left", padx=(8, 0))
            ttk.Button(az, text="Chiudi", command=self.destroy).pack(side="right")
            self.aggiorna()

        # ---- elenco ----
        def info(self):
            return G.leggi(self.dati)

        def _base_nota(self):
            b = (self.app.settings.get("auguri_base") or "").strip()
            return b if b and os.path.isdir(b) else ""

        def aggiorna(self, scegli=None):
            info = self.info()
            self.tree.delete(*self.tree.get_children())
            base = self._base_nota()
            self.mostrate = info["destinatari"]
            for d in self.mostrate:
                gia = G.esistono(base, d) if base else []
                self.tree.insert("", "end", iid=d["id"], values=(
                    d["cognome"], d["nome"], ", ".join(x for x in [d["via"], d["comune"]] if x),
                    "personali" if d["testo"] else "di partenza", "✔ creata" if len(gia) == 2 else ("a metà" if gia else "")))
            if scegli and self.tree.exists(scegli):
                self.tree.selection_set(scegli)
            foto = G.foto_davanti(self.dati)
            n = len(self.mostrate)
            conta = "Nessun destinatario: premi «＋ Nuovo destinatario»." if n == 0 else ("1 destinatario." if n == 1 else "%d destinatari." % n)
            self.lbl.configure(text=conta + ("" if foto else "  Manca la foto del davanti: sceglila in «⚙ Foto, logo e auguri di partenza…»."))
            b = (self.app.settings.get("auguri_base") or "").strip()
            self.lbl_dove.configure(text=("I file vanno in: %s" % b) if b else "La cartella degli auguri non l'hai ancora scelta: te la chiedo la prima volta che crei un Word.")

        def selezionato(self, avvisa=True):
            sel = self.tree.selection()
            d = next((x for x in self.mostrate if sel and x["id"] == sel[0]), None)
            if d is None and avvisa:
                messagebox.showinfo(APP_NAME, "Scegli prima una riga dell'elenco.", parent=self)
            return d

        def _salva_destinatario(self, d):
            info = self.info()
            info["destinatari"] = [x for x in info["destinatari"] if x["id"] != d["id"]] + [d]
            G.scrivi(self.dati, info)
            self.aggiorna(scegli=d["id"])

        def nuovo(self):
            return DestinatarioForm(self, self.app, None, self._salva_destinatario)

        def modifica(self):
            d = self.selezionato()
            if d:
                return DestinatarioForm(self, self.app, d, self._salva_destinatario)
            return None

        def elimina(self):
            d = self.selezionato()
            if not d:
                return
            if messagebox.askyesno(APP_NAME, "Tolgo dall'elenco %s?\n\nI file Word già creati nella cartella restano dove sono." % G.nome_persona(d), parent=self):
                info = self.info()
                info["destinatari"] = [x for x in info["destinatari"] if x["id"] != d["id"]]
                G.scrivi(self.dati, info)
                self.aggiorna()

        def impostazioni(self):
            return ImpostazioniDialog(self, self.app, self.aggiorna)

        # ---- cartella ----
        def cambia_cartella(self, scelta=None):
            r = scegli_base(self, self.app, scelta=scelta, spiega=False)
            self.aggiorna()
            return r

        def apri_cartella(self):
            b = base_auguri(self, self.app)
            self.aggiorna()
            if b and hasattr(H, "open_path"):
                H.open_path(b)
            return b

        # ---- creare i Word ----
        def _pronti(self):
            """(impostazioni, foto, logo) o None se manca la foto (lo dice)."""
            info = self.info()
            foto = G.foto_davanti(self.dati)
            if not foto:
                messagebox.showwarning(APP_NAME, "Manca la foto del davanti del biglietto.\n\nScegli la foto in «⚙ Foto, logo e auguri di partenza…»: "
                                       "si può cambiare quando vuoi.", parent=self)
                return None
            return info["impostazioni"], foto, G.logo_busta(self.dati)

        def crea_scelto(self, sostituisci=None):
            d = self.selezionato()
            if not d:
                return None
            pronti = self._pronti()
            if not pronti:
                return None
            base = base_auguri(self, self.app)
            if not base:
                return None
            gia = G.esistono(base, d)
            if sostituisci is None:
                sostituisci = bool(gia) and messagebox.askyesno(APP_NAME, "Nella cartella di %s ci sono già:\n%s\n\nLi sostituisco con quelli nuovi?\n"
                                                                "(Se rispondi No, tengo i vecchi e salvo i nuovi come «… (2)».)" % (
                                                                    G.nome_persona(d), "\n".join(gia)), parent=self)
            try:
                cart, scritti = G.crea_per_persona(base, d, pronti[0], pronti[1], pronti[2], sostituisci=bool(sostituisci))
            except (G.AuguriError, A.AssenzaError) as e:
                messagebox.showwarning(APP_NAME, str(e), parent=self)
                return None
            except OSError as e:
                messagebox.showerror(APP_NAME, "Non riesco a salvare i file.\n\n%s" % e, parent=self)
                return None
            self.aggiorna(scegli=d["id"])
            messagebox.showinfo(APP_NAME, "Fatto. Nella cartella:\n%s\n\nci sono la busta e il biglietto di %s." % (cart, G.nome_persona(d)), parent=self)
            if hasattr(H, "open_path"):
                H.open_path(cart)
            return scritti

        def crea_tutti(self, sostituisci=None):
            info = self.info()
            dest = info["destinatari"]
            if not dest:
                messagebox.showinfo(APP_NAME, "L'elenco è vuoto: aggiungi prima almeno un destinatario.", parent=self)
                return None
            pronti = self._pronti()
            if not pronti:
                return None
            base = base_auguri(self, self.app)
            if not base:
                return None
            con_file = [d for d in dest if G.esistono(base, d)]
            if sostituisci is None:
                if con_file:
                    r = messagebox.askyesnocancel(APP_NAME, "Per %d persone su %d i file ci sono già.\n\nSì = li sostituisco con quelli nuovi\n"
                                                  "No = tengo i vecchi e salvo i nuovi come «… (2)»\nAnnulla = non faccio niente" % (len(con_file), len(dest)),
                                                  parent=self)
                    if r is None:
                        return None
                    sostituisci = bool(r)
                else:
                    sostituisci = False
            fatti, guai = 0, []
            for d in dest:
                try:
                    G.crea_per_persona(base, d, pronti[0], pronti[1], pronti[2], sostituisci=sostituisci)
                    fatti += 1
                except (G.AuguriError, A.AssenzaError, OSError) as e:
                    guai.append("%s: %s" % (G.nome_persona(d), e))
            self.aggiorna()
            testo = "Fatto per %d persone su %d, nella cartella:\n%s" % (fatti, len(dest), base)
            if guai:
                testo += "\n\nNon sono riuscito per:\n- " + "\n- ".join(guai)
            messagebox.showinfo(APP_NAME, testo, parent=self)
            if hasattr(H, "open_path"):
                H.open_path(base)
            return fatti

    return {"AuguriDialog": AuguriDialog, "auguri_scegli_base": scegli_base, "auguri_base": base_auguri}
