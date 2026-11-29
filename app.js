/* App: Zustand, Drehzahlmesser, Audio-Setup, GPS, Lenkrad, Physik, Bedienung. Benötigt synth.js und cars.js. */
{

const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const KEY='engine-sound-v1';
let set={car:CARS[0].id,src:'sim',man:false,exh:'sport',vol:.8,tone:.5,crk:.6,bng:.5};
try{Object.assign(set,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(set))}catch(e){}};

let car=CARS.find(c=>c.id===set.car)||CARS[0],ctx=null,send=()=>{},analyser=null,scopeBuf=null,cyl=8;
const S={running:false,starting:-1,v:0,vT:0,vPrev:0,a:0,gear:1,rpm:0,thr:0,gasIn:0,brkIn:0,revIn:0,gas:false,brk:false,rev:false,
  shift:null,cool:0,limT:0,peak:0,prevThr:0,offT:0,needle:0,needleV:0,watch:null,lastFix:null,fixT:0};

/* ---------- Drehzahlmesser aus der Fahrzeug-Konfiguration bauen ---------- */
function buildTach(c){
  const g=c.gauge,t=c.theme,cx=200,cy=200,R=172;
  const ang=r=>g.startDeg+g.sweep*r/g.maxRpm;
  const pt=(d,r)=>[cx+r*Math.sin(d*Math.PI/180),cy-r*Math.cos(d*Math.PI/180)];
  const f=n=>n.toFixed(1);
  const arc=(a0,a1,r)=>{const[x0,y0]=pt(a0,r),[x1,y1]=pt(a1,r);return`M${f(x0)} ${f(y0)}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${f(x1)} ${f(y1)}`};
  const font=`font-family='${t.display.replace(/'/g,"")}' font-weight="800"`;
  let ticks='',nums='',screws='';
  for(let r=0;r<=g.maxRpm;r+=g.minor){
    const maj=r%g.major===0,half=r%(g.major/2)===0,a=ang(r),[x0,y0]=pt(a,R-4),[x1,y1]=pt(a,R-(maj?26:half?16:10));
    const col=r>=g.redline?t.red:t.faceInk;
    ticks+=`<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="${col}" stroke-width="${maj?5:half?3:2}" stroke-linecap="round"/>`;
    if(maj){const[xn,yn]=pt(a,R-50);nums+=`<text x="${f(xn)}" y="${f(yn+14)}" text-anchor="middle" font-size="40" fill="${col}" ${font}>${r/1000}</text>`}
  }
  for(let k=0;k<8;k++){
    const[x,y]=pt(k*45,191);
    screws+=`<g transform="translate(${f(x)} ${f(y)}) rotate(${k*45+20})"><circle r="6.5" fill="#d9dcdf" stroke="#3a3a3a" stroke-width="1.5"/><path d="M-3 -3L3 3M3 -3L-3 3" stroke="#3a3a3a" stroke-width="1.6"/></g>`;
  }
  const badge=[].concat(g.badge||[]);
  $('tach').innerHTML=`<defs>
    <linearGradient id="chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".35" stop-color="#8a9097"/><stop offset=".55" stop-color="#e2e5e8"/><stop offset=".8" stop-color="#6b7077"/><stop offset="1" stop-color="#b9bec4"/></linearGradient>
    <radialGradient id="dial" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#fffdf6"/><stop offset=".7" stop-color="${t.face}"/><stop offset="1" stop-color="#c9c3b2"/></radialGradient>
    <radialGradient id="hub" cx=".35" cy=".3"><stop offset="0" stop-color="#5a5a5a"/><stop offset=".6" stop-color="#121212"/><stop offset="1" stop-color="#000"/></radialGradient></defs>
    <circle cx="200" cy="200" r="199" fill="url(#chrome)"/>
    <circle cx="200" cy="200" r="184" fill="#0d0d0d"/>
    <circle cx="200" cy="200" r="179" fill="url(#dial)"/>
    ${screws}
    <path d="${arc(ang(g.redline),ang(g.maxRpm),R-3)}" stroke="${t.red}" stroke-width="7" fill="none"/>
    ${ticks}${nums}
    ${badge.length?`<g transform="translate(200 124)"><path d="M-46 -20H46L41 20H-41Z" fill="${t.support}" stroke="#0d0d0d" stroke-width="3" stroke-linejoin="round"/>
      ${badge.map((b,i)=>`<text x="0" y="${badge.length>1?(i?15:-3):6}" text-anchor="middle" font-size="${badge.length>1?15:18}" font-style="italic" fill="#0f1f08" ${font}>${b}</text>`).join('')}</g>`:''}
    <text x="200" y="168" text-anchor="middle" font-size="20" fill="${t.faceInk}" ${font}>${g.label} <tspan font-size="12" font-family="Barlow Semi Condensed,sans-serif" font-weight="700">×1000</tspan></text>
    <g id="needle" transform="rotate(${g.startDeg} 200 200)">
      <path d="M197.6 228 L199.3 ${200-R+20} L200.7 ${200-R+20} L202.4 228 Z" fill="${g.needle}" stroke="#5a0b0b" stroke-width=".8"/>
    </g>
    <circle cx="200" cy="200" r="21" fill="url(#hub)" stroke="#000" stroke-width="2"/>
    <path d="M146 250Q146 244 152 244H248Q254 244 254 250L270 316Q272 324 264 328L206 356Q200 359 194 356L136 328Q128 324 130 316Z" fill="#111" stroke="#000" stroke-width="2"/>
    <text id="spd" x="194" y="293" text-anchor="middle" font-size="46" fill="${t.accent}" ${font}>0</text>
    <text x="240" y="292" text-anchor="middle" font-size="13" fill="${t.accent}" font-family="Barlow Semi Condensed,sans-serif" font-weight="700">km/h</text>
    <line x1="152" y1="304" x2="248" y2="304" stroke="#4a4a4a" stroke-width="2"/>
    <text id="gear" x="200" y="345" text-anchor="middle" font-size="40" fill="${t.accent}" ${font}>N</text>`;
  S.needle=0;S.needleV=0;
}

function applyCar(c){
  car=c;set.car=c.id;save();
  const st=document.documentElement.style,t=c.theme;
  for(const[k,v]of Object.entries(t))st.setProperty('--'+k,v);
  document.querySelector('meta[name=theme-color]').content=t.bg;
  $('carName').textContent=$('engName').textContent=c.name;
  $('carTag').textContent=c.tag;
  $('engInfo').textContent=`${c.drive.gears.length} Gänge · Begrenzer ${c.engine.revLimit.toLocaleString('de-DE')} U/min`;
  $('art').innerHTML=c.art(t);
  $('car').value=c.id;
  $('leds').innerHTML=Array.from({length:10},(_,i)=>`<i style="--c:${i<4?t.support:i<7?t.accent:t.red}"></i>`).join('');
  cyl=c.sound.banks.reduce((n,b)=>n+b.length,0)||8;
  buildTach(c);S.gear=1;S.shift=null;
  send({type:'config',cfg:c.sound});
}

/* ---------- Audio ---------- */
async function initAudio(){
  ctx=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
  let node;
  try{
    const src=EngineSynth.toString()+`
class P extends AudioWorkletProcessor{constructor(){super();this.s=new EngineSynth(sampleRate);this.port.onmessage=e=>this.s.msg(e.data)}
process(i,o){const a=o[0];if(a&&a[0])this.s.render(a[0],a[1]||a[0],a[0].length);return true}}
registerProcessor('engine-synth',P);`;
    const url=URL.createObjectURL(new Blob([src],{type:'application/javascript'}));
    await ctx.audioWorklet.addModule(url);
    node=new AudioWorkletNode(ctx,'engine-synth',{numberOfInputs:0,outputChannelCount:[2]});
    send=m=>node.port.postMessage(m);
  }catch(e){
    const s=new EngineSynth(ctx.sampleRate);
    node=ctx.createScriptProcessor(1024,1,2);
    node.onaudioprocess=ev=>{const b=ev.outputBuffer;s.render(b.getChannelData(0),b.getChannelData(1),b.length)};
    send=m=>s.msg(m);
  }
  analyser=ctx.createAnalyser();analyser.fftSize=1024;
  node.connect(analyser);analyser.connect(ctx.destination);
  send({type:'config',cfg:car.sound});
}

/* ---------- GPS ---------- */
function hav(a,b){const r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r,x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 12742000*Math.asin(Math.sqrt(x))}
function startGps(){
  if(S.watch!==null)return;
  if(!('geolocation'in navigator))return gpsFail('Kein GPS im Browser');
  try{
    S.watch=navigator.geolocation.watchPosition(onFix,e=>gpsFail(e.code===1?'Standort nicht freigegeben':'GPS nicht verfügbar'),{enableHighAccuracy:true,maximumAge:0,timeout:20000});
    status('GPS wird gesucht …',false);
  }catch(e){gpsFail('GPS blockiert')}
}
function stopGps(){if(S.watch!==null){try{navigator.geolocation.clearWatch(S.watch)}catch(e){}S.watch=null}}
function onFix(pos){
  const c=pos.coords,f={lat:c.latitude,lon:c.longitude,t:pos.timestamp};
  let sp=c.speed;
  if((sp==null||isNaN(sp))&&S.lastFix){const dt=(f.t-S.lastFix.t)/1000;if(dt>0)sp=hav(S.lastFix,f)/dt}
  if(sp!=null&&!isNaN(sp))S.vT=sp<.4?0:sp;
  S.lastFix=f;S.fixT=performance.now();
  status(`GPS aktiv · ±${Math.round(c.accuracy)} m`,true);
}
function gpsFail(msg){stopGps();toast(msg+' – Simulation aktiv');setSrc('sim')}

/* ---------- Lenkradtasten über die Media Session ----------
   Der Tesla-Browser meldet das linke Scrollrad als Medientasten (vor/zurück/Play-Pause).
   Damit die Seite diese Tasten bekommt, muss sie die aktive Medienquelle sein: dafür läuft
   eine stumme Audio-Schleife. Nur im manuellen Modus aktiv – laufende Musik pausiert dann. */
let mediaEl=null,wheelActive=false,wheelT=0;
const wheelActions={nexttrack:1,seekforward:1,play:1,pause:1,previoustrack:-1,seekbackward:-1};
function silentWav(){
  const sr=8000,n=sr*10,buf=new ArrayBuffer(44+n*2),v=new DataView(buf);
  const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)v.setInt16(44+i*2,i&1?1:-1,true); // ±1 LSB: unhörbar, zählt aber als Audio
  return URL.createObjectURL(new Blob([buf],{type:'audio/wav'}));
}
function wheelShift(dir){
  const now=performance.now();
  if(now-wheelT<180)return; // eine Betätigung kann mehrere Ereignisse auslösen
  wheelT=now;manualShift(dir);
}
function wheelMeta(){
  if(!wheelActive)return;
  try{navigator.mediaSession.metadata=new MediaMetadata({title:`${car.name} · Gang ${S.gear}`,artist:'Engine Sound',album:'Manuelles Getriebe'})}catch(e){}
}
function wheelOn(){
  if(wheelActive||!('mediaSession'in navigator))return;
  if(!mediaEl){mediaEl=new Audio(silentWav());mediaEl.loop=true}
  mediaEl.play().catch(()=>{});
  for(const[a,d]of Object.entries(wheelActions)){
    try{navigator.mediaSession.setActionHandler(a,()=>{if(a==='play'||a==='pause')mediaEl.play().catch(()=>{});wheelShift(d)})}catch(e){}
  }
  try{navigator.mediaSession.playbackState='playing'}catch(e){}
  wheelActive=true;wheelMeta();
  toast('Lenkrad aktiv: rechts kippen oder drücken = hoch, links kippen = runter');
}
function wheelOff(){
  if(!wheelActive)return;
  for(const a of Object.keys(wheelActions)){try{navigator.mediaSession.setActionHandler(a,null)}catch(e){}}
  try{navigator.mediaSession.metadata=null;navigator.mediaSession.playbackState='none'}catch(e){}
  if(mediaEl)mediaEl.pause();
  wheelActive=false;
}
// Nur aus einem Klick heraus aufrufen (Start, Auto/Manuell), sonst blockiert der Browser play()
function wheelSync(){if(set.man&&(S.running||S.starting>=0))wheelOn();else wheelOff()}

/* ---------- UI-Helfer ---------- */
let toastT=0;
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),2600)}
function status(m,ok){const s=$('status');s.textContent=m;s.classList.toggle('ok',!!ok)}
function press(btns,attr,val){document.querySelectorAll(`[${attr}]`).forEach(b=>b.setAttribute('aria-pressed',b.getAttribute(attr)===val))}
function setSrc(src){
  set.src=src;save();press(0,'data-src',src);
  $('app').classList.toggle('gpsmode',src==='gps');
  if(src==='gps'){startGps()}else{stopGps();S.vT=0;status('Simulation · Gas halten',false)}
}
function setTrans(man){set.man=man;save();$('trVal').textContent=man?'Manuell':'Auto';$('app').classList.toggle('man',man);wheelSync()}
// Auspuff-Voreinstellungen setzen Ton, Knistern und Fehlzündungen; Feineinstellung über den Klang-Dialog
const EXH={stock:{name:'Serie',tone:.2,crk:.15,bng:.05},sport:{name:'Sport',tone:.5,crk:.6,bng:.5},open:{name:'Offen',tone:.9,crk:1,bng:1}};
const EXH_ORDER=['stock','sport','open'];
function setExh(k){
  const p=EXH[k];
  if(p)for(const id of['tone','crk','bng']){set[id]=p[id];$(id).value=p[id]}
  set.exh=p?k:'custom';save();press(0,'data-exh',set.exh);$('exhVal').textContent=p?p.name:'Individuell';
}

/* ---------- Schalten ---------- */
function doShift(dir){
  const gr=car.drive.gears,ng=S.gear+dir;
  if(ng<1||ng>gr.length)return false;
  S.shift={t:0,dur:car.shift.time*(dir>0?1:.8),dir};S.gear=ng;S.cool=.7;
  if(dir>0&&S.thr>.55&&Math.random()<car.sound.shiftPop*set.bng)send({type:'bang',amp:.45+.4*Math.random()});
  if(dir<0&&S.thr<.25&&set.crk>0){send({type:'pop',amp:.8});setTimeout(()=>send({type:'pop',amp:.6}),70)}
  wheelMeta();
  return true;
}
function manualShift(dir){
  if(!set.man||!S.running)return;
  const gr=car.drive.gears;
  if(dir<0&&S.gear>1){
    const nr=gearRpm()*gr[S.gear-2]/gr[S.gear-1];
    if(nr>car.engine.revLimit){toast('Überdrehschutz – Herunterschalten verweigert');return}
  }
  doShift(dir);
}
const gearRpm=()=>S.v/car.drive.circ*60*car.drive.gears[S.gear-1]*car.drive.final;

/* ---------- Simulation pro Frame ---------- */
function step(dt,now){
  const E=car.engine,D=car.drive,gr=D.gears;
  const app=(x,t,r)=>x+(t-x)*(1-Math.exp(-dt*r));
  S.gasIn=app(S.gasIn,S.gas?1:0,S.gas?5:8);S.brkIn=app(S.brkIn,S.brk?1:0,8);S.revIn=app(S.revIn,S.rev?1:0,S.rev?9:6);

  // Geschwindigkeit und Gaspedal
  if(set.src==='sim'){
    S.thr=S.running?S.gasIn:0;
    let a=-(.15+.0006*S.v*S.v)-(S.thr<.05?.35:0)-S.brkIn*8;
    if(S.running){
      const tq=.7+.3*Math.sin(Math.PI*clamp(S.rpm/E.revLimit,0,1));
      let drive=S.thr*D.accel[S.gear-1]*tq;
      if(S.shift&&S.shift.dir>0&&S.shift.t<S.shift.dur*.55)drive*=.15;
      if(S.rpm>=E.revLimit-30&&gearRpm()>=E.revLimit-30)drive=0;
      a+=drive;
    }
    S.v=Math.max(0,S.v+a*dt);
    S.a=app(S.a,a,6);
  }else{
    if(S.watch!==null&&S.fixT&&now-S.fixT>5000)status('GPS-Signal verloren',false);
    S.vPrev=S.v;S.v=app(S.v,S.vT,1.4);
    S.a=app(S.a,(S.v-S.vPrev)/Math.max(dt,1e-3),2.5);
    const est=S.a>.12?clamp(.22+S.a/2.2,0,1):S.a<-.25?0:(S.v>1?.18:0);
    S.thr=S.running?app(S.thr,est,4):0;
  }

  // Automatik
  S.cool=Math.max(0,S.cool-dt);
  if(S.running&&!S.shift&&S.cool<=0){
    const g=gearRpm();
    const up=lerp(car.shift.upLow,car.shift.upHigh,Math.pow(S.thr,1.2));
    if(!set.man){
      if(S.gear<gr.length&&g>up)doShift(1);
      else if(S.gear>1){
        const down=lerp(car.shift.downLow,car.shift.downHigh,S.thr),lower=g*gr[S.gear-2]/gr[S.gear-1];
        if(g<down&&lower<up-300)doShift(-1);
      }
    }else if(S.gear>1&&g<E.idle*.85)doShift(-1); // Abwürgeschutz
  }
  if(S.v<.3&&S.gear>1&&!S.shift)S.gear=1;

  // Zieldrehzahl
  let target=0,load=S.thr,cut=false,starter=0,rate=null;
  if(S.starting>=0){
    S.starting+=dt;
    if(S.starting<.85){target=230;cut=true;starter=1}
    else if(S.starting<1.5){target=1800;load=.55}
    else{S.starting=-1;S.running=true;status(set.src==='sim'?'Simulation · Gas halten':$('status').textContent,set.src!=='sim'&&S.watch!==null)}
  }
  if(S.running){
    const g=gearRpm(),conv=E.idle+S.thr*(E.stall-E.idle)*(S.gear===1?1:.35);
    target=Math.max(g,conv,E.idle);
    if(S.v<.5&&S.revIn>.01){target=Math.max(target,E.idle+S.revIn*(E.revLimit+150-E.idle));load=Math.max(load,S.revIn)}
    if(S.shift){
      S.shift.t+=dt;rate=14000;
      if(S.shift.dir>0&&S.shift.t<S.shift.dur*.55){cut=S.thr>.15;load=0}
      if(S.shift.dir<0)load=Math.max(load,.45);
      if(S.shift.t>=S.shift.dur)S.shift=null;
    }
    if(target>=E.revLimit){target=E.revLimit;S.limT+=dt;if(S.limT%.09<.045)cut=true}else S.limT=0;
  }else if(S.starting<0)cut=true;
  const diff=target-S.rpm,mx=(rate||(diff>0?E.up:E.down))*dt;
  S.rpm+=clamp(diff,-mx,mx);

  // Fehlzündungen und Knistern im Schub
  S.peak=Math.max(S.peak*Math.exp(-dt/1.5),S.thr);
  const off=S.running&&load<.08&&S.revIn<.05;
  if(S.prevThr>.08&&S.thr<=.08&&S.peak>.5&&S.rpm>2500&&Math.random()<set.bng*car.sound.bang*.8)send({type:'bang',amp:.6+.4*Math.random()});
  S.prevThr=S.thr;
  S.offT=off?S.offT+dt:0;
  let crackle=0;
  if(off&&S.rpm>1800)crackle=set.crk*car.sound.crackle*22*clamp((S.rpm-1800)/3000,0,1)*Math.exp(-S.offT/3.5);
  if(S.limT>0){crackle=Math.max(crackle,set.crk*car.sound.crackle*30);if(Math.random()<dt*1.5*set.bng)send({type:'bang',amp:.5})}
  if(S.prevRev>.6&&S.revIn<.4&&S.rpm>3000&&Math.random()<set.bng)send({type:'bang',amp:.7});
  S.prevRev=S.revIn;

  const lopeAmt=car.sound.lope*clamp(1-(S.rpm-900)/1700,0,1)*(S.running?1:0);
  S.rpmOut=S.rpm+lopeAmt*55*Math.sin(now*.011)*Math.sin(now*.0037);
  send({rpm:S.rpmOut,load:cut?0:Math.max(load,S.running?.1:0),cut:cut?1:0,crackle,vol:set.vol,tone:set.tone,starter});
  S.cutNow=cut;
}

/* ---------- Anzeige ---------- */
let lastTxt=0;
const pct=x=>Math.round(clamp(x,0,1)*100);
function setFill(id,x){const el=$(id);el.style.height=pct(x)+'%';el.style.setProperty('--w',pct(x)+'%')}
function draw(dt,now){
  const g=car.gauge,r=clamp(S.rpmOut||0,0,g.maxRpm);
  const tgt=g.startDeg+g.sweep*r/g.maxRpm;
  if(!S.needle)S.needle=g.startDeg;
  S.needleV+=((tgt-S.needle)*180-S.needleV*22)*dt;S.needle+=S.needleV*dt;
  const n=$('needle');if(n)n.setAttribute('transform',`rotate(${S.needle.toFixed(2)} 200 200)`);

  // Schaltlicht: füllt sich bis zum Schaltpunkt, blinkt darüber und im Begrenzer
  const up=set.man?car.shift.upHigh-200:g.redline-300,from=up-2200,leds=$('leds').children;
  const lvl=S.running?clamp((S.rpm-from)/(up-from),0,1):0,flash=S.running&&(S.rpm>up||S.limT>0),blink=now%120<60;
  for(let i=0;i<leds.length;i++)leds[i].classList.toggle('on',flash?blink:lvl*leds.length>=i+1);

  // Pedale: Schienen zeigen die Eingabe, Balken das wirksame Gas bzw. die (geschätzte) Bremsung
  const thr=S.running?Math.max(S.thr,S.revIn):0;
  const brk=set.src==='sim'?S.brkIn:clamp((-S.a-.3)/5,0,1);
  setFill('gasFill',S.gasIn);setFill('brkFill',S.brkIn);
  $('gasBar').style.width=pct(thr)+'%';$('brkBar').style.width=pct(brk)+'%';
  drawScope();

  if(now-lastTxt>90){
    lastTxt=now;
    $('spd').textContent=Math.round(S.v*3.6);
    $('gear').textContent=!S.running?(S.starting>=0?'…':'N'):(set.man?'M':'')+S.gear;
    $('rpmTxt').textContent=(Math.round(r/10)*10).toLocaleString('de-DE');
    $('fire').textContent=Math.round(r/60*cyl/2)+' Hz';
    $('loadTxt').textContent=(S.cutNow?0:pct(thr))+' %';
    $('gasPct').textContent=pct(thr)+' %';$('brkPct').textContent=pct(brk)+' %';
  }
}
// Oszilloskop: Ausschnitt des tatsächlichen Ausgangssignals, an steigender Nullstelle ausgerichtet
function drawScope(){
  const cv=$('scope'),w=cv.clientWidth,h=cv.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return;
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
  const x=cv.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
  x.strokeStyle=car.theme.accent;x.lineWidth=2;x.shadowColor=car.theme.accent;x.shadowBlur=6;x.beginPath();
  if(analyser&&(S.running||S.starting>=0)){
    if(!scopeBuf)scopeBuf=new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(scopeBuf);
    const N=scopeBuf.length>>1;let s0=0;
    for(let i=1;i<N;i++)if(scopeBuf[i-1]<0&&scopeBuf[i]>=0){s0=i;break}
    for(let i=0;i<N;i++){const px=i/(N-1)*w,py=h/2-clamp(scopeBuf[s0+i],-1,1)*h*.45;i?x.lineTo(px,py):x.moveTo(px,py)}
  }else{x.moveTo(0,h/2);x.lineTo(w,h/2)}
  x.stroke();
}

let last=performance.now();
function loop(now){const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;step(dt,now);draw(dt,now);requestAnimationFrame(loop)}

/* ---------- Bedienung ---------- */
async function toggleEngine(){
  const b=$('start');
  if(S.running||S.starting>=0){S.running=false;S.starting=-1;b.querySelector('b').textContent='Start';b.classList.remove('on');wheelSync();return}
  try{
    if(!ctx)await initAudio();
    if(ctx.state!=='running')await ctx.resume();
  }catch(e){toast('Audio konnte nicht gestartet werden');return}
  S.starting=0;S.gear=1;b.querySelector('b').textContent='Stopp';b.classList.add('on');
  if(set.src==='gps')startGps();
  wheelSync();
}
function hold(id,key){
  const el=$(id);
  const on=e=>{e.preventDefault();if(e.pointerId!==undefined)try{el.setPointerCapture(e.pointerId)}catch(x){}S[key]=true;el.classList.add('down');if(!S.running&&key!=='brk'&&S.starting<0)toast('Erst den Motor starten')};
  const off=()=>{S[key]=false;el.classList.remove('down')};
  el.addEventListener('pointerdown',on);
  ['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,off));
  el.addEventListener('contextmenu',e=>e.preventDefault());
}
$('car').innerHTML=CARS.map(c=>`<option value="${c.id}">${c.name}</option>`).join('');
$('car').addEventListener('change',e=>applyCar(CARS.find(c=>c.id===e.target.value)||CARS[0]));
const stepCar=d=>applyCar(CARS[(CARS.indexOf(car)+d+CARS.length)%CARS.length]);
$('prevCar').addEventListener('click',()=>stepCar(-1));
$('nextCar').addEventListener('click',()=>stepCar(1));
$('prevCar').disabled=$('nextCar').disabled=CARS.length<2;
document.querySelectorAll('[data-src]').forEach(b=>b.addEventListener('click',()=>setSrc(b.dataset.src)));
document.querySelectorAll('[data-exh]').forEach(b=>b.addEventListener('click',()=>setExh(b.dataset.exh)));
$('trChip').addEventListener('click',()=>setTrans(!set.man));
$('exhChip').addEventListener('click',()=>setExh(EXH_ORDER[(EXH_ORDER.indexOf(set.exh)+1)%EXH_ORDER.length]));
$('start').addEventListener('click',toggleEngine);
$('up').addEventListener('click',()=>manualShift(1));
$('dn').addEventListener('click',()=>manualShift(-1));
$('openSet').addEventListener('click',()=>{const d=$('setDlg');if(d.showModal)d.showModal();else d.setAttribute('open','')});
hold('gas','gas');hold('brk','brk');hold('rev','rev');
['vol','tone','crk','bng'].forEach(k=>{const el=$(k);el.value=set[k];el.addEventListener('input',()=>{set[k]=+el.value;if(k!=='vol')setExh('custom');save()})});
const keys={ArrowUp:'gas',KeyW:'gas',ArrowDown:'brk',KeyS:'brk',KeyR:'rev'};
addEventListener('keydown',e=>{
  if(e.target.tagName==='SELECT'||e.target.tagName==='INPUT'||$('setDlg').open)return;
  if(keys[e.code]){e.preventDefault();if(!e.repeat){S[keys[e.code]]=true;$(keys[e.code]).classList.add('down')}}
  else if(e.code==='KeyE'||e.key==='+'){manualShift(1)}
  else if(e.code==='KeyQ'||e.key==='-'){manualShift(-1)}
  else if(e.key==='MediaTrackNext'||e.key==='MediaPlayPause'){e.preventDefault();wheelShift(1)} // Fallback, falls Medientasten als Tasten ankommen
  else if(e.key==='MediaTrackPrevious'){e.preventDefault();wheelShift(-1)}
});
$('tach').addEventListener('click',()=>manualShift(-1)); // Tippen auf den Drehzahlmesser = runter
addEventListener('keyup',e=>{if(keys[e.code]){S[keys[e.code]]=false;$(keys[e.code]).classList.remove('down')}});
addEventListener('blur',()=>{S.gas=S.brk=S.rev=false;document.querySelectorAll('.pedal').forEach(p=>p.classList.remove('down'))});

applyCar(car);
setTrans(!!set.man);
// Auspuff-Anzeige aus den gespeicherten Werten ableiten (auch für ältere Einstellungen ohne Auspuff-Wahl)
set.exh=EXH_ORDER.find(k=>['tone','crk','bng'].every(id=>EXH[k][id]===set[id]))||'custom';
setExh(set.exh);
press(0,'data-src',set.src);
$('app').classList.toggle('gpsmode',set.src==='gps');
status(set.src==='gps'?'GPS startet mit dem Motor':'Simulation · Gas halten',false);
requestAnimationFrame(loop);
}
