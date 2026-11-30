"use strict";
/* «Presenze del mese» (scheda «Altro»): il foglio presenze del Presidio INAIL di Firenze.
   Il pezzo tra «INIZIO GENERATORE» e «FINE GENERATORE» è il codice originale dell'Excel, copiato tale e quale: non va modificato.
   Il resto (pagina, colori, pulsanti) è adattato allo stile dell'app. Il modello del file Excel sta in presenze_dati.js. */
(function () {
  /* ===== INIZIO GENERATORE (codice originale, non modificare) ===== */
/* Generatore foglio presenze — replica esatta del modello Excel */
const MESI = ['GENNAIO','FEBBRAIO','MARZO','APRILE','MAGGIO','GIUGNO','LUGLIO','AGOSTO','SETTEMBRE','OTTOBRE','NOVEMBRE','DICEMBRE'];

function pasqua(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;return new Date(Date.UTC(y,mo-1,da));}

function festivi(y,m,patrono){
  const f={'1-1':'Capodanno','6-1':'Epifania','25-4':'Liberazione','1-5':'Festa del Lavoro','2-6':'Festa della Repubblica','15-8':'Ferragosto','1-11':'Ognissanti','8-12':'Immacolata','25-12':'Natale','26-12':'Santo Stefano'};
  if(y>=2026) f['4-10']='San Francesco';
  if(patrono) f['24-6']='San Giovanni, patrono di Firenze';
  const p=pasqua(y); p.setUTCDate(p.getUTCDate()+1);
  f[p.getUTCDate()+'-'+(p.getUTCMonth()+1)]='Pasquetta';
  const out={};
  for(const k in f){const [d,mm]=k.split('-').map(Number); if(mm===m+1) out[d]=f[k];}
  return out;
}

function giorniMese(y,m){return new Date(Date.UTC(y,m+1,0)).getUTCDate();}
function dow(y,m,d){return new Date(Date.UTC(y,m,d)).getUTCDay();}
function serialeExcel(y,m){return Math.round((Date.UTC(y,m,1)-Date.UTC(1899,11,30))/86400000);}

function statoBase(y,m,patrono){
  const n=giorniMese(y,m),fe=festivi(y,m,patrono),s=[];
  for(let d=1;d<=n;d++){const w=dow(y,m,d);s.push((w===0||w===6||fe[d])?'V':'L');}
  return s;
}

function nomeFile(y,m){return 'Presenze_LorenzoPio_Sica_Firenze_'+MESI[m]+'_'+y+'_.xlsx';}

/* stati: 'L' 8 ordinarie, 'F' 8 ferie/ROL, 'M' 8 malattia, 'V' vuoto */
function costruisciFile(P,y,m,stati){
  const T=P.tpl,n=stati.length,L=9+n,dd=n-30;
  let rows='',totC=0,totD=0,totE=0,nX=0,chain='';
  for(let d=1;d<=n;d++){
    const r=9+d,st=stati[d-1];
    const c=st==='L'?8:0, dv=st==='F'?8:0, ev=st==='M'?8:0;
    totC+=c; totD+=dv; totE+=ev;
    let b;
    if(d<=2) b='<c r="B'+r+'" s="20"><v>'+d+'</v></c>';
    else if(d===3) b='<c r="B'+r+'" s="20"><f t="shared" ref="B12:B'+L+'" si="0">IF(B11="","",B11+1)</f><v>3</v></c>';
    else b='<c r="B'+r+'" s="20"><f t="shared" si="0"/><v>'+d+'</v></c>';
    rows+='<row r="'+r+'" spans="1:6" x14ac:dyDescent="0.25"><c r="A'+r+'" s="20"/>'+b+
      (c?'<c r="C'+r+'" s="29"><v>8</v></c>':'<c r="C'+r+'" s="29"/>')+
      (dv?'<c r="D'+r+'" s="29"><v>8</v></c>':'<c r="D'+r+'" s="29"/>')+
      (ev?'<c r="E'+r+'" s="29"><v>8</v></c>':'<c r="E'+r+'" s="30"/>')+
      '<c r="F'+r+'" s="28"><f>SUM(C'+r+':D'+r+':E'+r+')</f><v>'+(c+dv+ev)+'</v></c></row>';
    chain+='<c r="F'+r+'" i="1"'+(d===1?' l="1"':'')+'/>'+(d>=3?'<c r="B'+r+'" i="1"/>':'');
  }
  chain+='<c r="C'+(L+1)+'" i="1"/><c r="D'+(L+1)+'" i="1"/><c r="E'+(L+1)+'" i="1"/>';
  const tail=T.tail.map(t=>t.replace(/@@L@@/g,L).replace(/@@(\d)@@/g,(_,i)=>String(40+dd+Number(i))))
    .join('').replace('<v>168</v>','<v>'+totC+'</v>')
    .replace(/(<f>SUM\(D10:D\d+\)<\/f>)<v>0<\/v>/,'$1<v>'+totD+'</v>')
    .replace(/(<f>SUM\(E10:E\d+\)<\/f>)<v>0<\/v>/,'$1<v>'+totE+'</v>');
  const sheet=T.head.replace('<dimension ref="A1:F45"/>','<dimension ref="A1:F'+(45+dd)+'"/>')+'<sheetData>'+
    T.top.replace('<v>46327</v>','<v>'+serialeExcel(y,m)+'</v>')+rows+tail+'</sheetData>'+
    T.after.replace('A43:C45','A'+(43+dd)+':C'+(45+dd));
  const now=new Date().toISOString().replace(/\.\d+Z$/,'Z');
  const out=[];
  for(const [name,kind,data] of P.parts){
    let v=data;
    if(name==='xl/worksheets/sheet1.xml') v=sheet;
    else if(name==='xl/workbook.xml') v=v.replace('/NOVEMBRE/','/'+MESI[m]+'/');
    else if(name==='xl/sharedStrings.xml') v=v.replace('count="12"','count="'+(10+nX)+'"');
    else if(name==='xl/drawings/drawing1.xml') v=v.replace('<xdr:row>42</xdr:row>','<xdr:row>'+(42+dd)+'</xdr:row>').replace('<xdr:row>44</xdr:row>','<xdr:row>'+(44+dd)+'</xdr:row>');
    else if(name==='docProps/core.xml') v=v.replace(/<dcterms:modified([^>]*)>[^<]*</,'<dcterms:modified$1>'+now+'<');
    out.push([name,kind==='b64'?b64(v):utf8(v)]);
    if(name==='xl/drawings/_rels/drawing1.xml.rels')
      out.push(['xl/calcChain.xml',utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+chain+'</calcChain>')]);
  }
  return zip(out);
}

function utf8(s){return new TextEncoder().encode(s);}
function b64(s){const bin=atob(s),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;}
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zip(files){
  const d=new Date(),dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate(),tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1);
  const chunks=[],central=[];let off=0;
  for(const [name,data] of files){
    const nb=utf8(name),crc=crc32(data),h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);
    h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);
    h.setUint16(26,nb.length,true);
    chunks.push(new Uint8Array(h.buffer),nb,data);
    const c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);
    c.setUint16(12,tm,true);c.setUint16(14,dt,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);
    c.setUint16(28,nb.length,true);c.setUint32(42,off,true);
    central.push(new Uint8Array(c.buffer),nb);
    off+=30+nb.length+data.length;
  }
  const cs=central.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  const all=[...chunks,...central,new Uint8Array(e.buffer)],tot=all.reduce((a,b)=>a+b.length,0),u=new Uint8Array(tot);
  let p=0;for(const a of all){u.set(a,p);p+=a.length;}
  return u;
}
if(typeof module!=='undefined') module.exports={MESI,festivi,giorniMese,statoBase,nomeFile,costruisciFile,dow};

  /* ===== FINE GENERATORE ===== */

  /* ================== Promemoria di fine mese (gemello di presenze.py) ================== */
  const REG_ = window.REG;
  const EMAIL_OGGETTO = "Trasmissione foglio presenze {mese} {anno}";
  const EMAIL_CORPO = "Buonasera,\nin allegato trasmesso il File con le Presenze relative al mese di {mese_maiuscolo} {anno} del Presidio INAIL di Firenze.\nCordiali saluti,\n{firma}";
  const DEST_PREDEFINITI = "p.longhi@perfexia.it, f.leoncini@perfexia.it";
  const NOMI_MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
  const p2 = n => String(n).padStart(2, "0");
  function ultimoLavorativo(y, m, patrono) {
    const s = statoBase(y, m, patrono === undefined ? true : patrono);
    for (let d = s.length; d > 0; d--) if (s[d - 1] === "L") return d;
    return 0;
  }
  const chiaveMese = (y, m) => String(y).padStart(4, "0") + "-" + p2(m + 1);
  const giorniTra = (y1, m1, d1, y2, m2, d2) => Math.round((Date.UTC(y1, m1, d1) - Date.UTC(y2, m2, d2)) / 86400000);
  function promemoriaDovuti(oggi, fatti, patrono) {
    patrono = patrono === undefined ? true : patrono;
    const o = REG_.puliscData(oggi); if (!o) return [];
    const y = +o.slice(0, 4), mo = +o.slice(5, 7), g = +o.slice(8, 10);
    const f = new Set(Array.isArray(fatti) ? fatti.map(String) : []);
    const out = [];
    const [py, pm] = mo > 1 ? [y, mo - 2] : [y - 1, 11];
    if (g <= 10 && py >= 2024 && py <= 2040 && !f.has(chiaveMese(py, pm))) {
      const u = ultimoLavorativo(py, pm, patrono);
      if (u) out.push({ mese: chiaveMese(py, pm), anno: py, m: pm, ultimo: u, ritardo: giorniTra(y, mo - 1, g, py, pm, u) });
    }
    const u = y >= 2024 && y <= 2040 ? ultimoLavorativo(y, mo - 1, patrono) : 0;
    if (u && g >= u && !f.has(chiaveMese(y, mo - 1))) out.push({ mese: chiaveMese(y, mo - 1), anno: y, m: mo - 1, ultimo: u, ritardo: g - u });
    return out;
  }
  function prossimeScadenze(oggi, quante, patrono) {
    quante = quante === undefined ? 12 : quante; patrono = patrono === undefined ? true : patrono;
    const o = REG_.puliscData(oggi); if (!o) return [];
    let y = +o.slice(0, 4), m = +o.slice(5, 7) - 1;
    const out = [];
    while (out.length < quante && y <= 2040) {
      const u = ultimoLavorativo(y, m, patrono), d = String(y).padStart(4, "0") + "-" + p2(m + 1) + "-" + p2(u);
      if (u && d >= o) out.push(d);
      m++; if (m > 11) { m = 0; y++; }
    }
    return out;
  }
  function testoEmail(y, m, firma, oggetto, corpo) {
    const val = { mese: NOMI_MESI[m], mese_maiuscolo: MESI[m], anno: String(y), firma: String(firma == null ? "" : firma).split(/\s+/).filter(Boolean).join(" ") };
    return { oggetto: REG_.riempiMessaggio(oggetto || EMAIL_OGGETTO, val), corpo: REG_.riempiMessaggio(corpo || EMAIL_CORPO, val) };
  }
  function puliscDestinatari(testo) {
    const out = [];
    for (let x of String(testo == null ? "" : testo).split(/[,;\s]+/)) {
      x = x.trim().toLowerCase();
      if (x && REG_.puliscMail(x) === x && !out.includes(x)) out.push(x);
    }
    return out.slice(0, 20);
  }
  function icsPromemoria(oggi, adesso, patrono) {
    const prima = prossimeScadenze(oggi, 1, patrono); if (!prima.length) return "";
    const g = prima[0].replace(/-/g, "");
    const stamp = adesso.slice(0, 4) + adesso.slice(5, 7) + adesso.slice(8, 10) + "T" + adesso.slice(11, 13) + adesso.slice(14, 16) + "00";
    const righe = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Help Desk INAIL//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      "UID:presenze-fine-mese@helpdesk-inail", "DTSTAMP:" + stamp + "Z", "DTSTART:" + g + "T090000", "DTEND:" + g + "T091500",
      "RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1", "SUMMARY:Invia per email il file delle presenze",
      "DESCRIPTION:Ultimo giorno lavorativo del mese. Crea il foglio presenze con l'app Help Desk (Altro > Presenze del mese) e invialo per email ai dirigenti.",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Invia per email il file delle presenze", "TRIGGER:PT0S", "END:VALARM",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Hai inviato le presenze? Oggi è l'ultimo giorno lavorativo del mese", "TRIGGER:PT4H", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"];
    return righe.join("\r\n") + "\r\n";
  }
  window.PRES_PROM = { ultimoLavorativo, promemoriaDovuti, prossimeScadenze, testoEmail, puliscDestinatari, icsPromemoria, EMAIL_OGGETTO, EMAIL_CORPO };

  window.PRES_GEN = { MESI, festivi, giorniMese, statoBase, nomeFile, costruisciFile, dow };

  /* ================== La pagina (colori e stile dell'app) ================== */
  const sty = document.createElement("style");
  sty.textContent = `.pcal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:8px 0}
.pcal .dh{text-align:center;font-size:12px;font-weight:700;color:var(--navy);padding:4px 0}.pcal .dh.w{color:var(--red)}
.pcal .blank{min-height:1px}
.pcal button.day{font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:0;min-height:62px;padding:4px 1px;border:1px solid var(--border);border-radius:10px;background:var(--white);color:var(--navy);width:auto;margin:0;overflow:hidden;-webkit-tap-highlight-color:transparent}
.pcal button.day .n{font-size:16px;font-weight:800;line-height:1.1}
.pcal button.day .h{font-size:8.5px;line-height:1.1;color:var(--red);font-weight:700;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pcal button.day .s{font-size:10.5px;font-weight:700;margin-top:auto;line-height:1.2}
.pcal button.day.st-L{background:#eaf3fb;border-color:#9dbbd8}
.pcal button.day.st-F{background:#e6f4ea;border-color:#8fc4a0;color:#14532d}
.pcal button.day.st-M{background:#fde8ea;border-color:#e3a0a8;color:#a91b29}
.pcal button.day.st-V{background:#f2f4f7;color:#7c8896}
.pcal button.day.we .n{color:var(--red)}
.pcal button.day.hol{border-color:var(--red)}
.prleg{font-size:12px;color:var(--grey);margin:6px 0}.prleg b{color:var(--navy)}
.prsum{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
.prsum div{background:var(--white);border:1px solid var(--border);border-radius:12px;padding:10px;text-align:center}
.prsum span{display:block;font-size:12px;color:var(--grey)}.prsum strong{display:block;font-size:24px;color:var(--navy)}`;
  document.head.appendChild(sty);

  const NOMI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
  const GS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
  const ORD = ["L", "F", "M", "V"];
  const ETI = { L: "8 ord.", F: "8 ferie", M: "8 malattia", V: "—" };
  const BRE = { L: "8 ord.", F: "8 ferie", M: "8 mal.", V: "—" };
  const el = id => document.getElementById(id);

  function apri(host, indietro) {
    const oggi = new Date();
    let y = oggi.getFullYear(), m = oggi.getMonth(), stati = [];
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="prBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">📅 Presenze del mese</h2></div>
      <div class="hint">Foglio presenze del Presidio INAIL di Firenze. Scegli mese e anno: sabati, domeniche e festivi si sistemano da soli. Tocca un giorno per cambiarlo, poi crea l'Excel identico al modello.</div>
      <div class="card">
        <div class="row" style="align-items:flex-end;gap:6px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="prPrev" aria-label="Mese precedente" style="margin:0">‹</button></div>
          <div><label for="prMese">Mese</label><select id="prMese" aria-label="Mese"></select></div>
          <div><label for="prAnno">Anno</label><select id="prAnno" aria-label="Anno"></select></div>
          <div style="flex:0 0 auto"><button class="btn sm" type="button" id="prNext" aria-label="Mese successivo" style="margin:0">›</button></div></div>
        <label class="chk"><input type="checkbox" id="prPatrono" checked> 24 giugno festivo (San Giovanni)</label>
      </div>
      <div class="pcal" id="prCal" aria-live="polite"></div>
      <div class="prleg">Tocca per cambiare: <b>8 ord.</b> lavoro · <b>8 ferie</b> ferie/R.O.L. · <b>8 malattia</b> malattia · <b>—</b> vuoto</div>
      <div class="prsum"><div><span>Ordinarie</span><strong id="prOrd">0</strong></div><div><span>Ore ferie/R.O.L.</span><strong id="prFer">0</strong></div>
        <div><span>Ore malattia</span><strong id="prMal">0</strong></div><div><span>Giorni lavorativi</span><strong id="prGg">0</strong></div></div>
      <button class="btn green" type="button" id="prScarica">Crea il file Excel (.xlsx)</button>
      <button class="btn" type="button" id="prReset">Ripristina il mese</button>
      <div class="hint" id="prFname"></div><div id="prMsg"></div>
      <h2 style="margin-top:20px">✉ Invia per email</h2>
      <div class="card">
        <label for="prDest">A chi la mandi (indirizzi separati da virgola)</label><input id="prDest" type="text" inputmode="email" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="nome@esempio.it, altro@esempio.it">
        <label for="prFirma">Firma</label><input id="prFirma" type="text" autocomplete="off">
        <label for="prOgg">Oggetto</label><input id="prOgg" type="text" autocomplete="off">
        <label for="prCorpo">Testo</label><textarea id="prCorpo" rows="8"></textarea>
        <div class="hint">Nel testo valgono {mese} (Novembre), {mese_maiuscolo} (NOVEMBRE), {anno} e {firma}. Si salva da solo.</div>
        <label>Così sarà l'email (con il mese scelto in alto)</label><div id="prAnte" class="vbox card" style="white-space:pre-wrap;font-size:15px;margin:6px 0 0;padding:12px"></div>
        <div class="hint"><b>Con l'app Aruba Mail (posta aziendale Perfexia):</b> 1) «Crea il file Excel» qui sopra; 2) tocca «Condividi il file»: nel menu scegli Aruba Mail, se c'è, e il file è già allegato; 3) se non c'è, salva il file in File, tocca «Apri l'app Aruba Mail», incolla indirizzi, oggetto e testo con i pulsanti Copia e allega il file con la graffetta.</div>
        <button class="btn green" type="button" id="prMail">📤 Condividi il file (scegli Aruba Mail nel menu)</button>
        <button class="btn navy" type="button" id="prApp">📧 Apri l'app Aruba Mail</button>
        <div id="prAppAiuto" style="display:none" class="vbox card">
          <b>Aprire l'app, non il browser</b>
          <div class="hint">L'app Aruba Mail non ha un indirizzo suo per aprirla da qui (nella scheda dell'App Store non è scritto). Si risolve una volta sola con un «Comando rapido» dell'iPhone:<br>1) apri l'app <b>Comandi rapidi</b> e tocca ＋;<br>2) «Aggiungi azione» → cerca <b>Apri app</b> → scegli <b>Aruba Mail</b>;<br>3) dai al comando il nome <b>Aruba Mail</b> e salva;<br>4) torna qui e tocca il pulsante verde. Per un attimo si vede l'app Comandi rapidi, poi si apre Aruba Mail.</div>
          <label for="prAppLink">Indirizzo che apro</label><input id="prAppLink" type="text" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false">
          <button class="btn green" type="button" id="prAppOk">Ho creato il comando: salva e prova</button>
          <button class="btn" type="button" id="prAppWeb">Preferisco la webmail nel browser</button>
          <button class="btn" type="button" id="prAppNo">Chiudi</button>
        </div>
        <div class="hint" style="margin:12px 0 0">Copia negli appunti:</div><div class="row"><div><button class="btn sm" type="button" id="prCpD" style="width:100%;margin:6px 0 0;padding:10px 4px">Indirizzi</button></div><div><button class="btn sm" type="button" id="prCpO" style="width:100%;margin:6px 0 0;padding:10px 4px">Oggetto</button></div><div><button class="btn sm" type="button" id="prCpT" style="width:100%;margin:6px 0 0;padding:10px 4px">Testo</button></div></div>
        <div class="hint" style="text-align:center;margin-top:10px"><a id="prWeb" href="https://webmail.aruba.it/" target="_blank" rel="noopener">oppure apri la webmail nel browser</a></div>
        <button class="btn" type="button" id="prFatto">✔ Ho inviato: segna questo mese come fatto</button>
        <div id="prMailMsg"></div>
      </div>
      <h2 style="margin-top:20px">⏰ Promemoria di fine mese</h2>
      <div class="card">
        <div class="meta" id="prProm"></div>
        <div class="hint">L'ultimo giorno lavorativo del mese l'app mostra in alto «Invia per email le presenze» finché non tocchi «Fatto». Per avere anche la sveglia che suona, aggiungi al calendario l'evento che ricorre ogni mese.</div>
        <button class="btn" type="button" id="prSveglia">⏰ Metti la sveglia nel calendario (ogni mese)</button>
        <div class="hint">Nel calendario l'evento cade sull'ultimo giorno feriale (lun–ven) del mese, alle 9 e di nuovo alle 13: non conosce i festivi, ma a fine mese in Italia non ce ne sono.</div>
        <div id="prSvMsg"></div>
      </div>`;
    el("prMese").innerHTML = NOMI.map((n, i) => `<option value="${i}">${n}</option>`).join("");
    let anni = ""; for (let a = 2024; a <= 2040; a++) anni += `<option value="${a}">${a}</option>`;
    el("prAnno").innerHTML = anni;
    window.PRES_STATI = () => stati.slice();
    const carica = () => { stati = statoBase(y, m, el("prPatrono").checked); el("prMese").value = m; el("prAnno").value = y; disegna(); };
    function disegna() {
      const fe = festivi(y, m, el("prPatrono").checked), n = stati.length, primo = (dow(y, m, 1) + 6) % 7;
      let h = GS.map((g, i) => `<div class="dh${i > 4 ? " w" : ""}">${g}</div>`).join("");
      for (let i = 0; i < primo; i++) h += `<div class="blank"></div>`;
      for (let d = 1; d <= n; d++) {
        const w = dow(y, m, d), st = stati[d - 1];
        const cls = "day st-" + st + ((w === 0 || w === 6) ? " we" : "") + (fe[d] ? " hol" : "");
        h += `<button type="button" class="${cls}" data-d="${d}" aria-label="${d} ${NOMI[m]}: ${ETI[st]}${fe[d] ? " (" + fe[d] + ")" : ""}" title="${fe[d] || ""}"><span class="n">${d}</span>${fe[d] ? `<span class="h">${fe[d].split(",")[0]}</span>` : ""}<span class="s">${BRE[st]}</span></button>`;
      }
      el("prCal").innerHTML = h;
      let o = 0, f = 0, x = 0, g = 0;
      for (const s of stati) { if (s === "L") { o += 8; g++; } if (s === "F") f += 8; if (s === "M") x += 8; }
      el("prOrd").textContent = o; el("prFer").textContent = f; el("prMal").textContent = x; el("prGg").textContent = g;
      el("prFname").textContent = nomeFile(y, m);
      el("prMsg").innerHTML = "";
    }
    el("prBack").onclick = indietro;
    el("prCal").addEventListener("click", e => {
      const b = e.target.closest(".day"); if (!b) return;
      const i = Number(b.dataset.d) - 1;
      stati[i] = ORD[(ORD.indexOf(stati[i]) + 1) % ORD.length];
      disegna();
      const nb = el("prCal").querySelector(`[data-d="${i + 1}"]`); if (nb) nb.focus();
    });
    el("prMese").addEventListener("change", () => { m = Number(el("prMese").value); carica(); });
    el("prAnno").addEventListener("change", () => { y = Number(el("prAnno").value); carica(); });
    el("prPrev").onclick = () => { m--; if (m < 0) { m = 11; y--; } carica(); };
    el("prNext").onclick = () => { m++; if (m > 11) { m = 0; y++; } carica(); };
    el("prPatrono").addEventListener("change", carica);
    el("prReset").onclick = carica;
    el("prScarica").onclick = async () => {
      const nome = nomeFile(y, m);
      show(el("prMsg"), "Preparo il file…");
      try {
        const bytes = costruisciFile(window.PRES_DATI, y, m, stati.slice());
        const file = new File([bytes], nome, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        if (await deliver(file, el("prMsg"))) show(el("prMsg"), `File creato: ${nome}. Se si apre il menu di condivisione, scegli «Salva su File» (o Mail, OneDrive…).`);
      } catch (err) { show(el("prMsg"), "Non sono riuscito a creare il file: " + err.message, true); }
    };
    carica();
    iniziaEmail(y_ => y, m_ => m);
  }

  /* ---- email, «fatto», sveglia ---- */
  const localeOggi = () => { const d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
  const leggi = async (k, d) => { try { const v = await getMeta(k); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
  async function fattiLista() { const v = await leggi("presenzeFatte", []); return Array.isArray(v) ? v.map(String) : []; }
  function iniziaEmail(dammiY, dammiM) {
    const salva = async () => { await setMeta("presenzeDest", el("prDest").value); await setMeta("presenzeFirma", el("prFirma").value); await setMeta("presenzeOgg", el("prOgg").value); await setMeta("presenzeCorpo", el("prCorpo").value); };
    const testo = () => testoEmail(dammiY(), dammiM(), el("prFirma").value, el("prOgg").value.trim() || null, el("prCorpo").value.trim() || null);
    (async () => {
      el("prDest").value = await leggi("presenzeDest", DEST_PREDEFINITI);
      el("prFirma").value = await leggi("presenzeFirma", "Lorenzo Pio Sica");
      el("prOgg").value = await leggi("presenzeOgg", EMAIL_OGGETTO);
      el("prCorpo").value = await leggi("presenzeCorpo", EMAIL_CORPO);
      const prossime = prossimeScadenze(localeOggi(), 3);
      const fmt = s => s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4);
      el("prProm").textContent = "Prossimi promemoria: " + prossime.map(fmt).join(" · ");
      ante();
    })();
    /* anteprima: l'email vera, con il mese scelto in alto; si aggiorna quando cambi mese o testo */
    function ante() { const t = testo(); el("prAnte").textContent = "Oggetto: " + t.oggetto + "\n\n" + t.corpo; }
    ["prDest", "prFirma", "prOgg", "prCorpo"].forEach(id => el(id).addEventListener("input", ante));
    new MutationObserver(ante).observe(el("prFname"), { childList: true, characterData: true, subtree: true });
    ["prDest", "prFirma", "prOgg", "prCorpo"].forEach(id => el(id).addEventListener("change", salva));
    const copia = async (cosa, msg) => {
      try { await navigator.clipboard.writeText(cosa); show(el("prMailMsg"), msg); }
      catch (e) { show(el("prMailMsg"), "Non riesco a copiare da solo: tieni premuto sul testo per copiarlo a mano.", true); }
    };
    el("prCpD").onclick = () => copia(puliscDestinatari(el("prDest").value).join(", "), "Indirizzi copiati.");
    el("prCpO").onclick = () => copia(testo().oggetto, "Oggetto copiato.");
    el("prCpT").onclick = () => copia(testo().corpo, "Testo copiato.");
    /* apri l'app Aruba Mail: iOS lascia aprire un'altra app solo con un suo indirizzo; qui si usa un Comando rapido che l'utente crea una volta */
    const LINK_APP = "shortcuts://run-shortcut?name=Aruba%20Mail";
    const linkValido = t => /^[a-z][a-z0-9+.\-]*:\/\/\S+$/i.test(t) && !/^(javascript|data|file|blob):/i.test(t);
    const apri = url => { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); };
    const pannello = su => { el("prAppAiuto").style.display = su ? "block" : "none"; };
    el("prApp").onclick = async () => {
      const l = await leggi("presenzeApriApp", "");
      if (l === "browser") { apri("https://webmail.aruba.it/"); return show(el("prMailMsg"), "Apro la webmail nel browser. Per aprire l'app, tocca di nuovo «Apri l'app Aruba Mail» dopo aver scelto «Cambia»."); }
      if (!l) { el("prAppLink").value = LINK_APP; pannello(true); el("prAppAiuto").scrollIntoView({ block: "nearest" }); return; }
      apri(l);
      show(el("prMailMsg"), "Apro Aruba Mail… Se non si apre, controlla che il Comando rapido «Aruba Mail» esista. ");
      const c = document.createElement("button"); c.className = "btn sm"; c.type = "button"; c.id = "prAppCambia"; c.textContent = "Cambia come apro la posta";
      c.onclick = async () => { await setMeta("presenzeApriApp", ""); el("prMailMsg").innerHTML = ""; el("prApp").onclick(); };
      el("prMailMsg").appendChild(c);
    };
    el("prAppOk").onclick = async () => {
      const l = el("prAppLink").value.trim();
      if (!linkValido(l)) return show(el("prMailMsg"), "L'indirizzo non va bene: deve cominciare con shortcuts:// (o un altro indirizzo di app con ://).", true);
      await setMeta("presenzeApriApp", l); pannello(false); apri(l);
      show(el("prMailMsg"), "Salvato. Da ora «Apri l'app Aruba Mail» usa questo comando.");
    };
    el("prAppWeb").onclick = async () => { await setMeta("presenzeApriApp", "browser"); pannello(false); apri("https://webmail.aruba.it/"); show(el("prMailMsg"), "Va bene: da ora apro la webmail nel browser. Per cambiare idea tocca «Cambia come apro la posta».", false); const c = document.createElement("button"); c.className = "btn sm"; c.type = "button"; c.id = "prAppCambia"; c.textContent = "Cambia come apro la posta"; c.onclick = async () => { await setMeta("presenzeApriApp", ""); el("prMailMsg").innerHTML = ""; el("prApp").onclick(); }; el("prMailMsg").appendChild(c); };
    el("prAppNo").onclick = () => pannello(false);
    el("prFatto").onclick = async () => {
      const k = chiaveMese(dammiY(), dammiM()), l = await fattiLista();
      if (!l.includes(k)) l.push(k);
      await setMeta("presenzeFatte", l.sort()); show(el("prMailMsg"), `Segnato: presenze di ${NOMI_MESI[dammiM()]} ${dammiY()} inviate.`); if (window.PRES_BANNER) PRES_BANNER();
    };
    el("prMail").onclick = async () => {
      await salva();
      const y = dammiY(), m = dammiM(), t = testo(), dest = puliscDestinatari(el("prDest").value);
      const stati = window.PRES_STATI ? window.PRES_STATI() : null;
      if (!stati) return show(el("prMailMsg"), "Prima sistema i giorni del mese qui sopra.", true);
      show(el("prMailMsg"), "Preparo il file…");
      try {
        const file = new File([costruisciFile(window.PRES_DATI, y, m, stati)], nomeFile(y, m), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: t.oggetto, text: t.corpo }); show(el("prMailMsg"), "Scegli l'app di posta nel menu: il file è già allegato. Se oggetto e testo non compaiono da soli, usa «Copia oggetto» e «Copia testo». Poi tocca «Ho inviato»."); return; }
          catch (e) { if (e && e.name === "AbortError") return show(el("prMailMsg"), "Invio annullato.", true); }
        }
        const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        const mt = "mailto:" + dest.join(",") + "?subject=" + encodeURIComponent(t.oggetto) + "&body=" + encodeURIComponent(t.corpo);
        show(el("prMailMsg"), `File scaricato (${file.name}). Apro la posta: allegalo tu. `);
        el("prMailMsg").insertAdjacentHTML("beforeend", `<a class="btn navy" href="${mt}" style="display:block;text-align:center;text-decoration:none">✉ Apri la posta</a>`);
      } catch (err) { show(el("prMailMsg"), "Non sono riuscito a preparare il file: " + err.message, true); }
    };
    el("prSveglia").onclick = async () => {
      const ora = new Date(), adesso = ora.getFullYear() + "-" + p2(ora.getMonth() + 1) + "-" + p2(ora.getDate()) + " " + p2(ora.getHours()) + ":" + p2(ora.getMinutes());
      const ics = icsPromemoria(localeOggi(), adesso);
      if (!ics) return show(el("prSvMsg"), "Non riesco a calcolare la prossima data.", true);
      const file = new File([ics], "Sveglia presenze fine mese.ics", { type: "text/calendar" });
      if (await deliver(file, el("prSvMsg"))) show(el("prSvMsg"), "Calendario pronto: aprilo e scegli «Aggiungi al calendario». L'evento ricorre ogni mese.");
    };
  }

  /* ---- banner «Invia per email le presenze» sopra tutte le schede ---- */
  async function banner() {
    let b = el("presBanner");
    const dovuti = promemoriaDovuti(localeOggi(), await fattiLista());
    if (!dovuti.length) { if (b) b.remove(); return; }
    const r = dovuti[0], nome = NOMI_MESI[r.m] + " " + r.anno;
    if (!b) { b = document.createElement("div"); b.id = "presBanner"; const sb = el("syncBar"); sb.parentNode.insertBefore(b, sb.nextSibling); }
    b.setAttribute("role", "alert");
    b.style.cssText = "background:#fff1d6;border-bottom:2px solid #e0a52e;color:#6b4300;padding:10px 14px;font-weight:700;font-size:14px";
    b.innerHTML = `📅 ${r.ritardo > 0 ? `<span style="color:var(--redt)">In ritardo di ${r.ritardo} ${r.ritardo === 1 ? "giorno" : "giorni"}:</span> ` : "Oggi è l'ultimo giorno lavorativo: "}invia per email le presenze di ${esc(nome)}.
      <div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn sm navy" id="pbApri" style="margin:0;flex:1">Apri presenze</button><button type="button" class="btn sm" id="pbFatto" style="margin:0;flex:1">Già inviate</button></div>`;
    el("pbApri").onclick = () => {
      const nav = document.querySelector("nav button[data-p=oth]"); if (nav) nav.click();
      setTimeout(() => { if (window.OTH) { OTH.apriTool("presenze"); setTimeout(() => { const s1 = el("prMese"), s2 = el("prAnno"); if (s1 && s2) { s2.value = r.anno; s1.value = r.m; s1.dispatchEvent(new Event("change")); s2.dispatchEvent(new Event("change")); } }, 60); } }, 80);
    };
    el("pbFatto").onclick = async () => { const l = await fattiLista(); if (!l.includes(r.mese)) l.push(r.mese); await setMeta("presenzeFatte", l.sort()); banner(); };
  }
  window.PRES_BANNER = banner;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(banner, 600)); else setTimeout(banner, 600);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) banner(); });
  setInterval(banner, 30 * 60 * 1000);
  if (window.OTH) OTH.addTool({ id: "presenze", icona: "📅", titolo: "Presenze del mese", sotto: "foglio presenze Excel di Firenze", open: apri });
})();
