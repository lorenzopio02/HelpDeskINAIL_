"""Avvisi mentre il programma è aperto: decidono QUALI cose di «Da fare oggi» meritano di comparire in un avviso e QUANDO.
Funzioni pure (niente finestre, niente database): ricevono i dati già pronti, così si provano da sole.

Che cosa avvisa (e solo se in «Avvisi e promemoria» la casella è accesa):
  - un promemoria quando arriva il suo orario (o la mattina, se non ha l'ora), e di nuovo ogni giorno finché non lo segni «Fatto»;
  - toner quasi finito (letto dalla stampante o stimato), toner arrivato e non montato da N giorni, scorta toner in
    esaurimento, intervento fermo da N giorni: una volta al giorno la prima volta che li vede, poi tace fino a domani.
Il programma avvisa soltanto finché è aperto: da chiuso non può (e il telefono ha il suo avviso dentro la pagina)."""
import json

import oggi as OG

GRUPPI_AVVISO = ("toner", "arrivati", "scorte", "fermi")      # i gruppi di «Da fare oggi» che fanno comparire un avviso
ICONE = {"promemoria": "⏰", "toner": "🖨", "arrivati": "📦", "scorte": "📦", "fermi": "⏳"}
MAX_RIGHE_AVVISO = 6
OPZ_SETTINGS = {"soglia_toner": ("avvisi_soglia_toner", 20, 1, 100), "giorni_arrivati": ("avvisi_giorni_arrivati", 5, 0, 365),
                "giorni_fermi": ("avvisi_giorni_fermi", 3, 0, 365), "giorni_cambio": ("avvisi_giorni_cambio", 270, 0, 3650)}


def _intero(v, minimo, massimo, predefinito):
    try:
        n = int(str(v).strip())
    except (TypeError, ValueError):
        return predefinito
    return n if minimo <= n <= massimo else predefinito


def opzioni_da_settings(s):
    """Le soglie scelte nelle impostazioni -> le opzioni di oggi.compila (valori strani tornano a quelli di partenza)."""
    s = s if isinstance(s, dict) else {}
    return {k: _intero(s.get(nome), mi, ma, pre) for k, (nome, pre, mi, ma) in OPZ_SETTINGS.items()}


def avvisi_accesi(s):
    return str((s or {}).get("avvisi_attivi", "1")).strip() != "0"


def notifica_windows_accesa(s):
    return str((s or {}).get("avvisi_windows", "1")).strip() != "0"


def promemoria_dovuti(righe, oggi, adesso):
    """righe = [{id, testo, data, ora, stato}]; oggi = «aaaa-mm-gg»; adesso = «hh:mm». Quelli il cui momento è arrivato e non sono «Fatto».
    Senza ora vale tutta la giornata (compare al primo controllo del giorno)."""
    oggi_d = OG._data(oggi)
    out = []
    for p in righe if isinstance(righe, (list, tuple)) else []:
        if not isinstance(p, dict) or OG._s(p.get("stato")).strip().lower() == "fatto":
            continue
        d = OG._data(p.get("data"))
        if d is None or oggi_d is None or d > oggi_d:
            continue
        ora = OG.ora_pulita(p.get("ora"))
        if d == oggi_d and ora and ora > OG.ora_pulita(adesso):
            continue
        out.append({"id": OG._s(p.get("id")), "testo": OG.una_riga(p.get("testo"), 70) or "Promemoria", "data": d.isoformat(), "ora": ora,
                    "sotto": ("oggi alle %s" % ora) if d == oggi_d and ora else ("oggi" if d == oggi_d else
                                                                                  "scaduto il %s%s" % (OG._it(d), (" alle " + ora) if ora else ""))})
    return sorted(out, key=lambda x: (x["data"], x["ora"], x["id"]))


def visti_da_testo(testo, oggi):
    """Le firme degli avvisi già mostrati OGGI (da domani si ricomincia). Testo rovinato -> niente di già mostrato."""
    try:
        v = json.loads(testo) if str(testo or "").strip() else {}
    except ValueError:
        v = {}
    if not isinstance(v, dict) or v.get("giorno") != oggi or not isinstance(v.get("sigs"), list):
        return {"giorno": oggi, "sigs": []}
    return {"giorno": oggi, "sigs": [str(x) for x in v["sigs"]][:500]}


def visti_a_testo(visti):
    return json.dumps({"giorno": visti.get("giorno", ""), "sigs": list(visti.get("sigs", []))[:500]}, ensure_ascii=False)


def da_avvisare(dovuti, res, visti, oggi):
    """dovuti = promemoria_dovuti(...); res = risultato di oggi.compila (o None se si controllano solo i promemoria);
    visti = visti_da_testo(...). -> {"nuovi": [{chiave, tipo, id, titolo, sotto, sig}], "visti": nuovi «visti» con questi dentro}.
    Le firme servono a non ripetere lo stesso avviso più volte nello stesso giorno."""
    gia = set(visti.get("sigs", [])) if visti.get("giorno") == oggi else set()
    nuovi = []
    for p in dovuti or []:
        sig = "promemoria|%s|%s|%s" % (p["id"], p["data"], p["ora"])
        if sig in gia:
            continue
        nuovi.append({"chiave": "promemoria", "tipo": "promemoria", "id": p["id"], "titolo": p["testo"], "sotto": p["sotto"], "sig": sig})
    for g in (res or {}).get("gruppi", []):
        if g.get("chiave") not in GRUPPI_AVVISO:
            continue
        for r in g.get("righe", []):
            sig = "%s|%s|%s" % (g["chiave"], r.get("id", ""), r.get("titolo", ""))
            if sig in gia:
                continue
            nuovi.append({"chiave": g["chiave"], "tipo": r.get("tipo", ""), "id": r.get("id", ""), "titolo": r.get("titolo", ""),
                          "sotto": r.get("sotto", ""), "sig": sig})
    tutte = list(gia) + [n["sig"] for n in nuovi]
    return {"nuovi": nuovi, "visti": {"giorno": oggi, "sigs": tutte[:500]}}


def titolo_avviso(nuovi):
    n = len(nuovi)
    if not n:
        return ""
    if n == 1:
        return "Help Desk INAIL · promemoria" if nuovi[0]["chiave"] == "promemoria" else "Help Desk INAIL · 1 avviso"
    return "Help Desk INAIL · %d avvisi" % n


def righe_avviso(nuovi, massimo=MAX_RIGHE_AVVISO):
    """Le righe di testo dell'avviso: «⏰ Chiama Rossi — oggi alle 15:00». Oltre il massimo: «…e altri 3»."""
    righe = ["%s %s%s" % (ICONE.get(n["chiave"], "•"), n["titolo"], (" — " + n["sotto"]) if n.get("sotto") else "") for n in nuovi[:massimo]]
    if len(nuovi) > massimo:
        righe.append("…e altri %d" % (len(nuovi) - massimo))
    return righe


def testo_notifica(nuovi, massimo=3):
    """Il testo breve per la notifica di Windows (poche righe)."""
    return "\n".join(righe_avviso(nuovi, massimo))


def rinvia(p_data, p_ora, minuti, adesso_data, adesso_ora):
    """«Tra N minuti»: nuovo (giorno, ora) a partire da adesso (date come «aaaa-mm-gg», ore come «hh:mm»). Passa la mezzanotte."""
    import datetime
    d = OG._data(adesso_data)
    h = OG.ora_pulita(adesso_ora) or "00:00"
    if d is None:
        return p_data, p_ora
    t = datetime.datetime(d.year, d.month, d.day, int(h[:2]), int(h[3:])) + datetime.timedelta(minutes=int(minuti))
    return t.date().isoformat(), "%02d:%02d" % (t.hour, t.minute)
