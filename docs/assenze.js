"use strict";
/* Modulo Word «Ferie e permessi» (il tuo file Modulo_Assenza_1) e scheda «Lavoro» del telefono.
   Questa prima parte è gemella di assenze.py (PC): compila il file ORIGINALE senza cambiare niente tranne i campi
   che scrivi tu e in fondo aggiunge la casella con la tua firma. Il test v3/parity_assenze.py controlla che il
   file Word che esce dal telefono sia uguale a quello che esce dal PC.
   Il file Word originale sta in assenze_modello.js (copiato dal tuo file, non si modifica). */
(function () {
  const R = window.REG, M = window.ASSENZE_MODELLO;
  const MESI_IT = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
  const NOME_BASE = "Modulistica Ferie - Permessi";
  const FIRMA_MAX_W = 1620000, FIRMA_MAX_H = 540000;       /* la firma sul foglio sta in una casella di 4,5 cm x 1,5 cm (misure in EMU) */
  const FIRMA_RIF = "rId100", FIRMA_FILE = "word/media/firma.png", UND_DATA = "____/____/________";
  const UID_ANAGRAFICA = "mio_modulo";
  class AssenzaError extends Error { }

  /* ---------- nome del file: «Modulistica Ferie - Permessi_<Mese>_<Cognome>_<Nome>_Inail<Città>.docx» ---------- */
  const pezzo = (t, unisci) => R.unaRiga(t, 80).replace(/[\\/:*?"<>|]/g, "").split(/\s+/).filter(Boolean).join(unisci);
  function nomeFile(dal, cognome, nome, sede) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dal || "");
    if (!m || +m[2] < 1 || +m[2] > 12) throw new AssenzaError("Manca la data del primo giorno: dal mese di quella data prende il nome il file.");
    const parti = [NOME_BASE, MESI_IT[+m[2] - 1], pezzo(cognome, "_"), pezzo(nome, "_"), "Inail" + pezzo(sede, "")];
    return parti.filter(p => p).join("_") + ".docx";
  }

  /* ---------- dove va il file: «Modulo Permessi» / Ferie, Permessi o Malattia / «2026-12 DICEMBRE» ---------- */
  const COP_ENTRAMBI = "Service Desk e risorsa sostitutiva";      /* tutte e due le caselle segnate (è la scelta di partenza) */
  const NOME_CARTELLA = "Modulo Permessi", CARTELLA_RIEPILOGO = "Riepilogo annuale", SOTTOCARTELLE = ["Ferie", "Permessi", "Malattia"];
  const SOTTO_DI_TIPO = { "Ferie": "Ferie", "Permesso": "Permessi", "Malattia": "Malattia", "Visita medica": "Permessi", "Altro": "Permessi" };
  const sottocartellaTipo = tipo => SOTTO_DI_TIPO[tipo || ""] || "Permessi";
  function sottocartellaMese(dal) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dal || "");
    if (!m || +m[2] < 1 || +m[2] > 12) throw new AssenzaError("Manca la data del primo giorno: da quella data si sceglie la cartella del mese.");
    return m[1] + "-" + m[2] + " " + MESI_IT[+m[2] - 1].toUpperCase();
  }
  /* le cartelle una dentro l'altra, per esempio ["Modulo Permessi", "Ferie", "2026-12 DICEMBRE"] */
  const cartellaModulo = (tipo, dal) => [NOME_CARTELLA, sottocartellaTipo(tipo), sottocartellaMese(dal)];

  /* ---------- la crocetta ☒ con un carattere sicuro (come sul PC: «Segoe UI Symbol», c'è in ogni Windows) ---------- */
  const FONT_SIMBOLI = "Segoe UI Symbol";
  const RUN_CROCE = /<w:r((?: [^>]*)?)>(<w:rPr>(?:(?!<\/w:rPr>)[\s\S])*<\/w:rPr>)?(<w:br\/>)?<w:t((?: [^>]*)?)>([^<]*\u2612[^<]*)<\/w:t><\/w:r>/g;
  function rprSimboli(rpr) {
    const f = '<w:rFonts w:ascii="' + FONT_SIMBOLI + '" w:eastAsia="' + FONT_SIMBOLI + '" w:hAnsi="' + FONT_SIMBOLI + '" w:cs="' + FONT_SIMBOLI + '"/>';
    if (!rpr) return "<w:rPr>" + f + "</w:rPr>";
    rpr = rpr.replace(/<w:rFonts [^>]*\/>/g, "");
    const m = /^<w:rPr>(<w:rStyle [^>]*\/>)?/.exec(rpr);
    return rpr.slice(0, m[0].length) + f + rpr.slice(m[0].length);
  }
  function crociSicure(xml) {
    return xml.replace(RUN_CROCE, (_m, attrs, rpr, br, _tattrs, testo) => {
      rpr = rpr || "";
      const out = [];
      if (br) out.push("<w:r" + attrs + ">" + rpr + "<w:br/></w:r>");
      testo.split("\u2612").forEach((pezzo, i) => {
        if (i) out.push("<w:r" + attrs + ">" + rprSimboli(rpr) + "<w:t>\u2612</w:t></w:r>");
        if (pezzo) out.push("<w:r" + attrs + ">" + rpr + '<w:t xml:space="preserve">' + pezzo + "</w:t></w:r>");
      });
      return out.join("");
    });
  }

  /* ---------- il testo dei campi dentro il file Word ---------- */
  const xesc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const conta = (s, x) => s.split(x).length - 1;
  function par(xml, pid, fn) {
    const m = new RegExp('<w:p w14:paraId="' + pid + '"[^>]*>[\\s\\S]*?</w:p>').exec(xml);
    if (!m) throw new AssenzaError(`Il modello del modulo Word non è quello previsto (manca il paragrafo ${pid}).`);
    return xml.slice(0, m.index) + fn(m[0]) + xml.slice(m.index + m[0].length);
  }
  function una(p, vecchio, nuovo) {
    if (conta(p, vecchio) !== 1) throw new AssenzaError(`Il modello del modulo Word non è quello previsto (non trovo «${vecchio.slice(0, 40)}»).`);
    return p.split(vecchio).join(nuovo);
  }
  function pngDim(png) {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!png || png.length < 24 || sig.some((b, i) => png[i] !== b)) throw new AssenzaError("La firma non è un'immagine PNG valida: scegli di nuovo l'immagine della firma.");
    const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
    return [v.getUint32(16), v.getUint32(20)];
  }
  function misureFirma(w, h) {
    if (w <= 0 || h <= 0) throw new AssenzaError("La firma non è un'immagine valida: scegli di nuovo l'immagine della firma.");
    if (w * FIRMA_MAX_H >= h * FIRMA_MAX_W) return [FIRMA_MAX_W, Math.floor(h * FIRMA_MAX_W / w)];
    return [Math.floor(w * FIRMA_MAX_H / h), FIRMA_MAX_H];
  }
  /* ---------- le tabelle del modulo: tutte della stessa larghezza, stesse due colonne, bordi tutti neri ---------- */
  const LARG_TAB = 9638, COL_ETICHETTA = 3600, COL_VALORE = LARG_TAB - COL_ETICHETTA;
  const LATI = ["top", "left", "bottom", "right"];
  const bordo = lato => `<w:${lato} w:val="single" w:sz="8" w:space="0" w:color="000000"/>`;
  const BORDI_CELLA = "<w:tcBorders>" + LATI.map(bordo).join("") + "</w:tcBorders>";
  const PROPRIETA_TABELLA = '<w:tblPr><w:tblW w:w="' + LARG_TAB + '" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/><w:tblBorders>' +
    LATI.concat(["insideH", "insideV"]).map(bordo).join("") + '</w:tblBorders>' +
    '<w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/><w:tblLayout w:type="fixed"/><w:tblCellMar>' +
    '<w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/>' +
    '<w:right w:w="108" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" ' +
    'w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>';
  const GRIGLIA_TABELLA = '<w:tblGrid><w:gridCol w:w="' + COL_ETICHETTA + '"/><w:gridCol w:w="' + COL_VALORE + '"/></w:tblGrid>';
  const SPAZIO_CELLA = '<w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr>';
  const SPAZIO_TITOLO = '<w:pPr><w:spacing w:before="200" w:after="80"/></w:pPr>';
  function larghezzeRiga(riga) {
    let n = 0;
    return riga.replace(/<w:tcW [^>]*\/>/g, () => '<w:tcW w:w="' + (n++ === 0 ? COL_ETICHETTA : COL_VALORE) + '" w:type="dxa"/>');
  }
  function allineaUna(t) {
    t = t.replace(/<w:tblPr>[\s\S]*?<\/w:tblPr>/, () => PROPRIETA_TABELLA);
    t = t.replace(/<w:tblGrid>[\s\S]*?<\/w:tblGrid>/, () => GRIGLIA_TABELLA);
    t = t.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, larghezzeRiga);
    t = t.replace(/<w:tcBorders>[\s\S]*?<\/w:tcBorders>/g, () => BORDI_CELLA);
    return t.replace(/(<w:p(?: [^>]*)?>)(?!<w:pPr>)/g, (_m, apri) => apri + SPAZIO_CELLA);
  }
  function allineaTabelle(xml) {
    return xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, allineaUna);
  }
  function immagine(cx, cy) {
    const a = "http://schemas.openxmlformats.org/drawingml/2006/main";
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
      '<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="1" name="Firma" descr="Firma"/>' +
      '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="' + a + '" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic xmlns:a="' + a + '"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr>' +
      '<pic:cNvPr id="0" name="firma.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>' +
      '<a:blip r:embed="' + FIRMA_RIF + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr>' +
      '<a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
      '</pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  function tabellaFirma(xml, misure) {
    const i = xml.lastIndexOf("<w:tbl>"), j = i < 0 ? -1 : xml.indexOf("</w:tblGrid>", i);
    if (i < 0 || j < 0) throw new AssenzaError("Il modello del modulo Word non è quello previsto (non trovo le tabelle).");
    const testa = xml.slice(i, j + "</w:tblGrid>".length);
    const sx = '<w:tc><w:tcPr><w:tcW w:w="' + COL_ETICHETTA + '" w:type="dxa"/>' + BORDI_CELLA + '<w:shd w:val="clear" w:color="auto" w:fill="D9EAF7"/>' +
      '<w:vAlign w:val="center"/></w:tcPr><w:p><w:r><w:rPr><w:b/><w:bCs/></w:rPr><w:t>Firma</w:t></w:r></w:p></w:tc>';
    const cont = misure ? "<w:p>" + immagine(misure[0], misure[1]) + "</w:p>" : "<w:p/>";
    const dx = '<w:tc><w:tcPr><w:tcW w:w="' + COL_VALORE + '" w:type="dxa"/>' + BORDI_CELLA + '<w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/>' +
      '<w:vAlign w:val="center"/></w:tcPr>' + cont + "</w:tc>";
    return testa + '<w:tr><w:trPr><w:trHeight w:val="1000"/></w:trPr>' + sx + dx + "</w:tr></w:tbl>";
  }
  function compilaXml(xml, d) {
    const nomeOrig = '<w:t xml:space="preserve">[Nome e </w:t></w:r><w:proofErr w:type="spellStart"/><w:r w:rsidRPr="00D660BB">' +
      '<w:rPr><w:lang w:val="en-US"/></w:rPr><w:t>cognome</w:t></w:r><w:proofErr w:type="spellEnd"/>' +
      '<w:r w:rsidRPr="00D660BB"><w:rPr><w:lang w:val="en-US"/></w:rPr><w:t>]</w:t>';
    xml = par(xml, "7542A193", p => una(p, nomeOrig, '<w:t xml:space="preserve">' + xesc(d.nome_completo) + "</w:t>"));
    const telOrig = '<w:t>[</w:t></w:r><w:proofErr w:type="spellStart"/><w:r w:rsidRPr="00D660BB"><w:rPr><w:lang w:val="en-US"/>' +
      '</w:rPr><w:t>Numero</w:t></w:r><w:proofErr w:type="spellEnd"/><w:r w:rsidRPr="00D660BB"><w:rPr>' +
      '<w:lang w:val="en-US"/></w:rPr><w:t>]</w:t>';
    xml = par(xml, "18CF3C4B", p => una(p, telOrig, '<w:t xml:space="preserve">' + xesc(d.telefono) + "</w:t>"));

    const tipo = d.tipo;
    xml = par(xml, "365762CF", p => tipo === "Altro"
      ? una(p, "☐ Altro: " + "_".repeat(20), "☒ Altro: " + (d.altro ? xesc(d.altro) : "_".repeat(20)))
      : una(p, "☐ " + tipo, "☒ " + tipo));

    const { ora_da, ora_a, dal, al } = d;
    if (ora_da && ora_a) {
      xml = par(xml, "56A26741", p => {
        p = una(p, "☐ Giorno: " + UND_DATA, "☒ Giorno: " + R.dataIt(dal));
        return una(p, "dalle ore ________ alle ore ________", `dalle ore ${ora_da} alle ore ${ora_a}`);
      });
    } else {
      const unGiorno = !al || al === dal;
      xml = par(xml, "6F5645BB", p => {
        p = una(p, "☐ Giorno: " + UND_DATA, "☒ Giorno: " + (unGiorno ? R.dataIt(dal) : UND_DATA));
        if (!unGiorno) p = una(p, `dal ${UND_DATA} al ${UND_DATA}`, `dal ${R.dataIt(dal)} al ${R.dataIt(al)}`);
        return p;
      });
    }
    if (d.note) {
      const righe = d.note.split("\n").map(xesc).join('</w:t><w:br/><w:t xml:space="preserve">');
      xml = par(xml, "065FE615", p => una(p, "<w:t>" + "_".repeat(72) + "</w:t>", '<w:t xml:space="preserve">' + righe + "</w:t>"));
    }
    const cop = d.copertura;
    xml = par(xml, "224B90B2", p => {
      const sd = cop === "Service Desk" || cop === COP_ENTRAMBI, rs = cop === "Risorsa sostitutiva" || cop === COP_ENTRAMBI;
      if (sd || rs) {                                  /* si possono segnare tutte e due le caselle */
        if (sd) p = una(p, "☐ Servizio garantito dal Service Desk", "☒ Servizio garantito dal Service Desk");
        if (rs) p = una(p, "☐ Servizio garantito da risorsa sostitutiva", "☒ Servizio garantito da risorsa sostitutiva");
        return p;
      }
      return una(p, "☐ Altra modalità: " + "_".repeat(42), "☒ Altra modalità: " + (d.altra_mod ? xesc(d.altra_mod) : "_".repeat(42)));
    });
    xml = par(xml, "2D41E98C", p => una(p, "[Nome e cognome - recapito telefonico - e-mail]", xesc(d.sostituto)));
    const fine = '<w:p w14:paraId="52A33340"';
    if (conta(xml, fine) !== 1) throw new AssenzaError("Il modello del modulo Word non è quello previsto (non trovo la fine del documento).");
    xml = allineaTabelle(xml.split(fine).join(tabellaFirma(xml, d.misure) + fine));
    for (const pid of ["619EF045", "346F8DF8"]) xml = par(xml, pid, p => p.replace(">", () => ">" + SPAZIO_TITOLO));
    return crociSicure(xml);
  }

  /* ---------- dal record al file ---------- */
  function datiModulo(assenza, anagrafica, png) {
    const a = R.puliscRecord("assenza", assenza || {}, "");
    const problemi = R.valida("assenza", a);
    if (problemi.length) throw new AssenzaError(problemi.join(" "));
    const an = anagrafica && typeof anagrafica === "object" ? anagrafica : {};
    const cognome = R.unaRiga(an.cognome, 80), nome = R.unaRiga(an.nome, 80);
    if (!cognome || !nome) throw new AssenzaError("Prima scrivi il tuo nome e cognome nei «Dati per i moduli» (scheda Lavoro): una volta sola.");
    const misure = png ? misureFirma(...pngDim(png)) : null;
    const d = {};
    for (const k of ["tipo", "altro", "dal", "al", "ora_da", "ora_a", "copertura", "altra_mod", "note"]) d[k] = a[k];
    const sost = a.sostituto || (a.copertura === "Risorsa sostitutiva" || a.copertura === COP_ENTRAMBI ? R.unaRiga(an.sostituto, 120) : "");
    if (d.tipo === "Malattia") { d.tipo = "Altro"; d.altro = "Malattia"; }     /* sul foglio non c'è la casella «Malattia»: si segna «Altro: Malattia» */
    return Object.assign(d, { nome_completo: nome + " " + cognome, telefono: R.unaRiga(an.telefono, 30), sostituto: sost, misure, cognome, nome });
  }
  /* ---------- la mail da mandare insieme al modulo (oggetto e testo già scritti) ---------- */
  function periodo(a, breve) {
    const dal = R.dataIt(a.dal), al = R.dataIt(a.al);
    if (a.ora_da && a.ora_a) return breve ? `il ${dal} dalle ${a.ora_da} alle ${a.ora_a}` : `il giorno ${dal}, dalle ore ${a.ora_da} alle ore ${a.ora_a}`;
    if (a.al && a.al !== a.dal) return `dal ${dal} al ${al}`;
    return breve ? `il ${dal}` : `il giorno ${dal}`;
  }
  function testoMail(assenza, anagrafica) {
    const d = datiModulo(assenza, anagrafica, null), a = R.puliscRecord("assenza", assenza || {}, "");
    const an = anagrafica && typeof anagrafica === "object" ? anagrafica : {};
    let oggetto, frase;
    if (a.tipo === "Ferie") { oggetto = "Richiesta ferie"; frase = "Chiedo di poter usufruire di ferie"; }
    else if (a.tipo === "Permesso") { oggetto = "Richiesta permesso"; frase = "Chiedo di poter usufruire di un permesso"; }
    else if (a.tipo === "Visita medica") { oggetto = "Richiesta permesso per visita medica"; frase = "Chiedo di poter usufruire di un permesso per visita medica"; }
    else if (a.tipo === "Malattia") { oggetto = "Comunicazione assenza per malattia"; frase = "Comunico la mia assenza per malattia"; }
    else { oggetto = `Richiesta assenza (${a.altro})`; frase = `Chiedo di poter usufruire di un'assenza (${a.altro})`; }
    const sost = d.sostituto, cop = a.copertura;
    let servizio;
    if (cop === "Service Desk") servizio = "Il servizio sarà garantito dal Service Desk.";
    else if (cop === "Risorsa sostitutiva") servizio = "Il servizio sarà garantito dalla risorsa sostitutiva" + (sost ? ` (${sost}).` : ".");
    else if (cop === COP_ENTRAMBI) servizio = "Il servizio sarà garantito dal Service Desk e dalla risorsa sostitutiva" + (sost ? ` (${sost}).` : ".");
    else servizio = `Per la continuità del servizio: ${a.altra_mod}.`;
    const firma = [d.nome_completo].concat(d.telefono ? [d.telefono] : []);
    const testo = ["Buongiorno,", "", `${frase} ${periodo(a, false)}.`, servizio, "", "In allegato il modulo compilato.", "Resto a disposizione per qualsiasi chiarimento.", "", "Cordiali saluti"].concat(firma).join("\n");
    return { a: R.puliscMail(an.mail_a), oggetto: `${oggetto} ${periodo(a, true)} - ${d.nome_completo}`, testo };
  }
  const utf8 = s => new TextEncoder().encode(s);
  const deco = u => new TextDecoder("utf-8").decode(u);
  function b64(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function parti() { return M.parts.map(([n, b]) => [n, b64(b)]); }
  function creaDocx(assenza, anagrafica, png, sede) {
    const d = datiModulo(assenza, anagrafica, png), nome = nomeFile(d.dal, d.cognome, d.nome, sede || "");
    const out = [];
    for (let [n, b] of parti()) {
      if (n === "word/document.xml") b = utf8(compilaXml(deco(b), d));
      else if (png && n === "word/_rels/document.xml.rels") b = utf8(una(deco(b), "</Relationships>", '<Relationship Id="' + FIRMA_RIF + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/firma.png"/></Relationships>'));
      else if (png && n === "[Content_Types].xml") b = utf8(una(deco(b), '<Default Extension="xml" ContentType="application/xml"/>', '<Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/>'));
      out.push([n, b]);
    }
    if (png) out.push([FIRMA_FILE, png]);
    return { nome, bytes: scriviZip(out) };
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function scriviZip(files) {                      /* zip senza compressione: Word lo apre uguale */
    const dt = (0 << 9) | (1 << 5) | 1, tm = 0;      /* 01/01/1980, come nel file originale */
    const chunks = [], central = []; let off = 0;
    for (const [name, data] of files) {
      const nb = utf8(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, nb.length, true);
      chunks.push(new Uint8Array(h.buffer), nb, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(12, tm, true); c.setUint16(14, dt, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + data.length;
    }
    const cs = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    const all = [...chunks, ...central, new Uint8Array(e.buffer)], tot = all.reduce((a, b) => a + b.length, 0), u = new Uint8Array(tot);
    let p = 0; for (const a of all) { u.set(a, p); p += a.length; }
    return u;
  }
  /* firma: da testo «data:image/png;base64,…» ai byte, e al contrario */
  function firmaBytes(dataUrl) {
    const m = /^data:image\/png;base64,(.*)$/s.exec(String(dataUrl || ""));
    if (!m) return null;
    try { return b64(m[1]); } catch (e) { return null; }
  }
  function firmaDaDati(dati) { const f = dati && dati.firma && dati.firma[0]; return f && f.data ? f.data : ""; }

  window.ASSENZE = { MESI_IT, AssenzaError, testoMail, CARTELLA_RIEPILOGO, nomeFile, NOME_CARTELLA, SOTTOCARTELLE, sottocartellaTipo, sottocartellaMese, cartellaModulo, compilaXml, datiModulo, creaDocx, scriviZip, misureFirma, pngDim, firmaBytes, firmaDaDati, crc32, parti, UID_ANAGRAFICA };
  if (typeof document === "undefined") return;     /* niente schermo (prove automatiche): qui finisce la parte del file Word */

  /* ====================================================================================================
     Scheda «Lavoro» (la sezione con ferie e permessi, trasferte, saldo ore, presenze, app di lavoro)
     ==================================================================================================== */
  const $ = id => document.getElementById(id), A = window.ASSENZE;
  const oggi = () => localInput().slice(0, 10);
  const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const body = () => $("lavBody");
  const RIQ = [["assenza", "Ferie e permessi"], ["trasferta", "Trasferte e appuntamenti"], ["ore", "Saldo ore (straordinari e recuperi)"]];
  const STRUMENTI = [["presenze", "📅", "Presenze del mese", "foglio presenze Excel di Firenze"], ["sostituto", "🧳", "Foglio per chi mi sostituisce", "la pagina per chi ti sostituisce, in PDF"],
    ["applavoro", "📲", "Le mie app di lavoro", "Aruba Mail, buste paga… si aprono da qui"]];

  /* ---------- «Dati per i moduli»: nome, cognome, telefono, sostituto e firma, una volta sola ---------- */
  async function leggiRec() {
    const l = await R.lista("mio_modulo");
    return l.find(x => x.uid === UID_ANAGRAFICA) || l[0] || null;
  }
  async function salvaAn(cambi) {
    const r = await leggiRec(), dati = Object.assign({}, r ? r.dati : {}, cambi);
    const ora = nowIso();
    await R.salva("mio_modulo", dati, UID_ANAGRAFICA, ora, oggi());
    if ("firma" in cambi) await setMeta("firmaTecnicoTs", ora);
    if (window.renderSync) renderSync();
    return dati;
  }
  /* la firma del telefono (quella dei verbali) e quella salvata nei dati per i moduli sono la stessa:
     se manca da una parte si copia dall'altra; se sono diverse vince la più recente. Se la togli dal telefono resta tolta qui. */
  async function allinea() {
    const r = await leggiRec(), loc = (await getMeta("firmaTecnico")) || "", tolta = (await getMeta("firmaTolta")) === "1", rf = A.firmaDaDati(r && r.dati);
    if (loc && !rf) { await salvaAn({ firma: [{ nome: "firma.png", data: loc }] }); return; }
    if (!loc && rf && !tolta) { if (window.VER) await VER.impostaFirma(rf, false); else await setMeta("firmaTecnico", rf); await setMeta("firmaTecnicoTs", r.modificato || ""); return; }
    if (loc && rf && loc !== rf) {
      const ts = (await getMeta("firmaTecnicoTs")) || "";
      if ((r.modificato || "") > ts) { if (window.VER) await VER.impostaFirma(rf, false); else await setMeta("firmaTecnico", rf); await setMeta("firmaTecnicoTs", r.modificato || ""); }
      else await salvaAn({ firma: [{ nome: "firma.png", data: loc }] });
    }
  }
  async function firmaCambiata(v) { await salvaAn({ firma: v ? [{ nome: "firma.png", data: v }] : [] }); if (body() && !body().closest(".hidden")) disegnaDati(); }
  async function anagrafica() { await allinea(); const r = await leggiRec(); return r ? r.dati : {}; }
  const firmaCorrente = async () => (await getMeta("firmaTecnico")) || "";

  /* ---------- il modulo Word ---------- */
  async function creaWord(dati, msgEl) {
    try {
      const an = await anagrafica(), png = A.firmaBytes(await firmaCorrente());
      const sede = ((await getMeta("verbSet")) || {}).sede_citta || "Firenze";
      show(msgEl, "Creo il modulo Word…");
      const r = A.creaDocx(dati, an, png, sede);
      const file = new File([r.bytes], r.nome, { type: DOCX });
      const dove = A.cartellaModulo(dati.tipo, dati.dal).join(" › ");
      if (await deliver(file, msgEl)) show(msgEl, `Modulo pronto: «${r.nome}». Salvalo in File › ${dove}.` + (png ? "" : " La firma non c'è ancora: la casella in fondo è vuota. Per averla scritta da sola vai in Lavoro › I miei dati per i moduli."));
    } catch (e) {
      show(msgEl, e instanceof A.AssenzaError ? e.message : "Non sono riuscito a creare il modulo Word: " + e.message, true);
    }
  }

  /* ---------- la scheda Lavoro ---------- */
  async function render() {
    const b = body(); if (!b) return;
    try { await allinea(); } catch (e) { /* si disegna lo stesso */ }
    const cards = [];
    for (const [c, titolo] of RIQ) {
      const righe = await R.lista(c);
      cards.push(`<button type="button" data-coll="${c}">${R.SCHEMA[c].icona} ${esc(titolo)}<small>${esc(R.riepilogo(c, righe, c === "assenza" ? { rimaste: await rimasteTesto() } : undefined))}</small></button>`);
    }
    for (const [id, ic, t, so] of STRUMENTI) cards.push(`<button type="button" data-tool="${id}">${ic} ${esc(t)}<small>${esc(so)}</small></button>`);
    b.innerHTML = `<h2>Lavoro</h2><div class="hint">Tutto quello che riguarda il tuo lavoro: ferie e permessi, trasferte, saldo ore, presenze.</div>
      <button class="btn green" type="button" data-a="nuova">＋ Nuova richiesta di ferie o permesso</button>
      <div class="vgrid" id="lavGrid">${cards.join("")}</div>
      <h2 style="margin-top:18px">Ferie e permessi di quest'anno</h2>
      <div class="card vbox" id="lavFerie"></div>
      <h2 style="margin-top:18px">I miei dati per i moduli</h2>
      <div class="card vbox" id="lavDati"></div>`;
    await disegnaFerie();
    await disegnaDati();
  }
  /* ---------- ferie e permessi dell'anno: quanti ne restano, riepilogo in PDF ---------- */
  let annoSel = 0;
  const annoCorrente = () => +oggi().slice(0, 4);
  async function rimasteTesto(anno) {
    try { return FERIE.rigaRimaste(FERIE.rimaste(await R.lista("assenza"), await anagrafica(), anno || annoCorrente())); } catch (e) { return ""; }
  }
  async function disegnaFerie() {
    const box = $("lavFerie"); if (!box) return;
    const an = await anagrafica(), y0 = annoCorrente(), anno = annoSel || y0;
    const righe = FERIE.righeRimaste(FERIE.rimaste(await R.lista("assenza"), an, anno));
    const attivo = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : "";
    box.innerHTML = `<label for="lf_anno" style="margin-top:0">Anno</label><select id="lf_anno">${[-1, 0, 1].map(k => `<option${y0 + k === anno ? " selected" : ""}>${y0 + k}</option>`).join("")}</select>
      <div id="lf_testo" style="margin:8px 0">${righe.map(t => `<div>${esc(t)}</div>`).join("")}</div>
      <div class="row"><div><label for="lv_ferie_annue">Giorni di ferie all'anno</label><input id="lv_ferie_annue" inputmode="decimal" value="${esc(an.ferie_annue || "")}"></div>
      <div><label for="lv_permessi_ore">Ore di permesso all'anno</label><input id="lv_permessi_ore" inputmode="decimal" value="${esc(an.permessi_ore || "")}"></div></div>
      <label for="lv_patrono">Festa del patrono della sede (giorno/mese, per esempio 24/06)</label><input id="lv_patrono" inputmode="numeric" value="${esc(an.patrono === undefined ? "24/06" : an.patrono || "")}">
      <button class="btn navy" type="button" data-a="pdfanno">📄 Riepilogo dell'anno in PDF</button>
      <div class="hint">Ogni richiesta toglie i suoi giorni di lavoro: sabati, domeniche e festivi non contano, e un giorno di lavoro vale 8 ore. «Ferie» toglie dalle ferie, «Permesso» dalle ore di permesso; malattia, visita medica e altro si vedono solo nel riepilogo. Le richieste rifiutate non contano. Se hai già preso ferie quest'anno prima di usare l'app, scrivile come richieste con lo stato «Approvata».</div>
      <div id="lfMsg"></div>`;
    if (attivo && $(attivo)) $(attivo).focus();
  }
  async function pdfAnno(anno, msgEl) {
    try {
      const an = await anagrafica(), x = FERIE.riepilogoAnno(await R.lista("assenza"), an, anno);
      show(msgEl, "Creo il PDF…");
      const blocks = [{ t: "title", s: x.titolo }];
      blocks.push(x.righe1.length ? { t: "table", head: x.intest1, weights: x.pesi1, rows: x.righe1 } : { t: "p", s: "Nessuna richiesta in quest'anno." });
      blocks.push({ t: "gap", h: 6 }, { t: "h", s: "Totali per mese" }, { t: "table", head: x.intest2, weights: x.pesi2, rows: x.righe2 }, { t: "gap", h: 2 });
      for (const f of x.frasi) blocks.push({ t: "p", bold: true, s: f });
      blocks.push({ t: "p", s: x.nota });
      const bytes = HDExport.makeDocPdf({ logo: await HDExport.loadLogo(), blocks, footer: "Copia generata dal telefono il " + fmtDt(localInput().replace("T", " ")) });
      const file = new File([bytes], FERIE.nomePdf(an, anno), { type: "application/pdf" });
      if (await deliver(file, msgEl)) show(msgEl, `Riepilogo pronto: «${file.name}». Salvalo in File › ${A.NOME_CARTELLA} › ${A.CARTELLA_RIEPILOGO}.`);
    } catch (e) {
      show(msgEl, "Non sono riuscito a creare il PDF: " + e.message, true);
    }
  }
  /* ---------- la mail con il modulo: testo scritto, modulo Word allegato dal foglio di condivisione ---------- */
  async function preparaMail(dati, msgEl) {
    try {
      const an = await anagrafica(), png = A.firmaBytes(await firmaCorrente());
      const sede = ((await getMeta("verbSet")) || {}).sede_citta || "Firenze";
      const mail = A.testoMail(dati, an), r = A.creaDocx(dati, an, png, sede);
      const file = new File([r.bytes], r.nome, { type: DOCX });
      const dove = mail.a ? `In «A» scrivi: ${mail.a}.` : "Scrivi tu l'indirizzo (per averlo già pronto: Lavoro › I miei dati › A chi mando i moduli).";
      show(msgEl, "Preparo la mail…");
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: mail.oggetto, text: mail.testo });
          return show(msgEl, `Scegli la tua app di posta: il modulo è allegato e il testo è scritto. ${dove} Se l'oggetto non compare, è: «${mail.oggetto}».`);
        }
      } catch (e) { if (e && e.name === "AbortError") return show(msgEl, "Invio annullato.", true); }
      let copiato = false;
      try { await navigator.clipboard.writeText(mail.testo); copiato = true; } catch (e) { /* senza appunti resta il testo qui sotto */ }
      const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      show(msgEl, `Questo telefono non può girare file e testo insieme: ho scaricato il modulo${copiato ? " e copiato il testo" : ""}. Apri la posta, ${copiato ? "incolla il testo" : "scrivi il testo"} e allega il file. ${dove} Oggetto: «${mail.oggetto}».`);
    } catch (e) {
      show(msgEl, e instanceof A.AssenzaError ? e.message : "Non sono riuscito a preparare la mail: " + e.message, true);
    }
  }
  async function disegnaDati() {
    const box = $("lavDati"); if (!box) return;
    const an = await anagrafica(), firma = await firmaCorrente();
    const attivo = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : "";
    box.innerHTML = `<div class="hint" style="margin-top:0">Si scrivono una volta sola e valgono per tutti i file che crei (modulo Word delle ferie, verbali). Arrivano da soli anche sul PC con «Scambio».</div>
      <div class="row"><div><label for="lv_cognome">Cognome</label><input id="lv_cognome" autocomplete="family-name" value="${esc(an.cognome || "")}"></div>
      <div><label for="lv_nome">Nome</label><input id="lv_nome" autocomplete="given-name" value="${esc(an.nome || "")}"></div></div>
      <label for="lv_telefono">Telefono</label><input id="lv_telefono" type="tel" inputmode="tel" autocomplete="tel" value="${esc(an.telefono || "")}">
      <label for="lv_sostituto">Chi ti sostituisce di solito (nome, telefono, email)</label><input id="lv_sostituto" value="${esc(an.sostituto || "")}">
      <label for="lv_mail_a">A chi mando i moduli (indirizzo email)</label><input id="lv_mail_a" type="email" inputmode="email" autocomplete="off" value="${esc(an.mail_a || "")}">
      <label>La mia firma</label>
      <div id="lv_firma">${firma ? `<img src="${esc(firma)}" alt="la mia firma" style="max-height:70px;max-width:100%;background:#fff;border:1px solid var(--border);border-radius:8px;padding:4px">` : `<div class="hint" style="margin-top:0">Non c'è ancora una firma salvata.</div>`}</div>
      <div class="row"><div><button class="btn navy" type="button" data-a="firma">${firma ? "Cambia la firma" : "✍ Fai la firma"}</button></div><div><button class="btn" type="button" data-a="immagine">🖼 Usa un'immagine</button></div></div>
      ${firma ? `<button class="btn" type="button" data-a="togli">Togli la firma</button>` : ""}
      <div class="hint">La firma finisce nella casella in fondo al modulo Word ed è la stessa dei verbali.</div><div id="lavMsg"></div>`;
    if (attivo && $(attivo)) $(attivo).focus();
  }
  async function vaiA(coll, nuovo) {
    await window.go("oth");
    OTH.setTorna(() => window.go("lav"));
    return nuovo ? OTH.modulo(coll, null) : OTH.lista(coll);
  }
  async function vaiStrumento(id) {
    await window.go("oth");
    OTH.setTorna(() => window.go("lav"));
    return OTH.apriTool(id);
  }
  async function clic(e) {
    const c = e.target.closest("button[data-coll]"); if (c) return vaiA(c.dataset.coll, false);
    const t = e.target.closest("button[data-tool]"); if (t) return vaiStrumento(t.dataset.tool);
    const a = e.target.closest("[data-a]"); if (!a) return;
    const act = a.dataset.a, msg = $("lavMsg");
    if (act === "nuova") return vaiA("assenza", true);
    if (act === "pdfanno") return pdfAnno(annoSel || annoCorrente(), $("lfMsg"));
    if (!window.VER) return show(msg, "La parte della firma non è ancora pronta: riprova tra un attimo.", true);
    if (act === "firma") { const r = await VER.signPad("tecnico", "La mia firma"); if (r) { await VER.impostaFirma(r.data, true); await disegnaDati(); } return; }
    if (act === "immagine") { const r = await VER.sigUpload("tecnico", { forceKeep: true }); if (r) { await VER.impostaFirma(r.data, true); await disegnaDati(); } return; }
    if (act === "togli") {
      if (!confirm("Togliere la firma da questo telefono? (Sul PC resta, se l'hai messa anche lì.)")) return;
      await VER.impostaFirma("", false); await setMeta("firmaTolta", "1"); await disegnaDati(); return;
    }
  }
  async function cambio(e) {
    if (e.target.id === "lf_anno") { annoSel = +e.target.value; return disegnaFerie(); }
    const k = ({ lv_cognome: "cognome", lv_nome: "nome", lv_telefono: "telefono", lv_sostituto: "sostituto", lv_mail_a: "mail_a",
      lv_ferie_annue: "ferie_annue", lv_permessi_ore: "permessi_ore", lv_patrono: "patrono" })[e.target.id]; if (!k) return;
    const scritto = e.target.value.trim();
    await salvaAn({ [k]: e.target.value });
    if (k === "ferie_annue" || k === "permessi_ore" || k === "patrono") {
      await disegnaFerie(); await render_rimaste_tessera();
      const male = k === "patrono" && scritto && !R.puliscGm(scritto);
      show($("lfMsg"), male ? "Salvato, ma la festa del patrono non l'ho capita: scrivi giorno e mese, per esempio 24/06." : "Salvato.", male);
    } else show($("lavMsg"), "Salvato.");
  }
  /* aggiorna sotto la tessera «Ferie e permessi» le ferie rimaste, senza ridisegnare la pagina */
  async function render_rimaste_tessera() {
    const b = document.querySelector('#lavGrid button[data-coll="assenza"] small'); if (!b) return;
    b.textContent = R.riepilogo("assenza", await R.lista("assenza"), { rimaste: await rimasteTesto() });
  }
  function init() { const b = body(); if (!b) return; b.addEventListener("click", clic); b.addEventListener("change", cambio); }
  window.LAV = { render, creaWord, preparaMail, pdfAnno, rimasteTesto, firmaCambiata, allinea, anagrafica };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
