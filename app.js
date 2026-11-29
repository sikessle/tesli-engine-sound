/* App: Zustand, Drehzahlmesser, Audio-Setup, GPS, Lenkrad, Physik, Bedienung. Benötigt synth.js und cars.js. */
{

const $=id=>document.getElementById(id);
// Version aus der eigenen Skript-URL (app.js?v=…); lokal steht dort der Platzhalter __V__
const VER=(/[?&]v=([^&]+)/.exec(document.currentScript&&document.currentScript.src||'')||[])[1]||'__V__';
const vq=u=>u+'?v='+VER;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const KEY='engine-sound-v1';
let set={car:CARS[0].id,src:'sim',man:false,exh:'sport',vol:.8,tone:.5,crk:.6,bng:.5};
try{Object.assign(set,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(set))}catch(e){}};

let car=CARS.find(c=>c.id===set.car)||CARS[0],ctx=null,send=()=>{};
const S={running:false,starting:-1,v:0,vT:0,vPrev:0,a:0,gear:1,rpm:0,thr:0,gasIn:0,brkIn:0,revIn:0,gas:false,brk:false,rev:false,
  shift:null,cool:0,limT:0,peak:0,prevThr:0,offT:0,needle:0,needleV:0,watch:null,lastFix:null,fixT:0};

/* ---------- Cockpit-Grafik und Zeiger aus der Fahrzeug-Konfiguration ---------- */
const P=(cx,cy,d,r)=>[cx+r*Math.sin(d*Math.PI/180),cy-r*Math.cos(d*Math.PI/180)];
// Zeiger als schlanke Spitze von außerhalb der aufgedruckten Nabe bis kurz vor die Skala, senkrecht nach oben
function needlePath(cx,cy,hub,len,w){return`M${cx-w} ${cy-hub}L${cx-.9} ${cy-len}L${cx+.9} ${cy-len}L${cx+w} ${cy-hub}Z`}
function applyCar(c){
  car=c;set.car=c.id;save();
  const st=document.documentElement.style;
  for(const[k,v]of Object.entries(c.theme||{}))st.setProperty('--'+k,v);
  $('skin-bg').src=vq(c.skin+'bg.webp');
  st.setProperty('--skinbg',`url(${vq(c.skin+'bg.webp')})`);
  document.querySelectorAll('[data-skin]').forEach(i=>{i.src=vq(c.skin+i.dataset.skin+'.webp')});
  const g=c.gauge,b=c.boost;
  $('needlePath').setAttribute('d',needlePath(g.cx,g.cy,g.hub,g.len,4.5));
  $('bneedlePath').setAttribute('d',needlePath(b.cx,b.cy,b.hub,b.len,3));
  S.needle=0;S.needleV=0;S.gear=1;S.shift=null;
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
  node.connect(ctx.destination);
  send({type:'config',cfg:car.sound});
}

/* ---------- GPS ---------- */
function hav(a,b){const r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r,x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 12742000*Math.asin(Math.sqrt(x))}
// force: bestehende Abfrage verwerfen und neu anfragen (z. B. beim Umschalten auf GPS)
function startGps(force){
  if(!('geolocation'in navigator))return gpsFail('Kein GPS im Browser');
  if(S.watch!==null){if(!force)return;stopGps()}
  const opts={enableHighAccuracy:true,maximumAge:0,timeout:30000};
  const err=e=>{
    if(e.code===1)gpsFail('Standort nicht freigegeben – bitte in den Browser-Einstellungen erlauben');
    else if(e.code===3)status('GPS-Signal wird gesucht …',false); // kein Fix (Garage, Tunnel): weiter warten
    else gpsFail('GPS nicht verfügbar');
  };
  status('Standort wird angefragt …',false);
  try{
    navigator.geolocation.getCurrentPosition(onFix,err,opts); // löst die Berechtigungsabfrage sofort aus
    S.watch=navigator.geolocation.watchPosition(onFix,err,opts);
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
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),2600+Math.max(0,m.length-50)*40)}
function status(m,ok){const s=$('status');s.textContent=m.toUpperCase();s.classList.toggle('ok',!!ok)}
function setSrc(src){
  set.src=src;save();
  $('srcTxt').textContent=src==='gps'?'GPS':'SIM';$('srcSwitch').classList.toggle('gps',src==='gps');
  S.gas=S.rev=S.brk=false;
  $('app').classList.toggle('gpsmode',src==='gps');
  if(src==='gps'){startGps(true)}else{stopGps();S.vT=0;status('Simulation · Gas halten',false)}
}
function setTrans(man){set.man=man;save();$('trTxt').textContent=man?'MANUELL':'AUTO';wheelSync()}
// Auspuff-Voreinstellungen setzen Ton, Knistern und Fehlzündungen; Feineinstellung über den Klang-Dialog
const EXH={stock:{name:'Serie',tone:.2,crk:.15,bng:.05},sport:{name:'Sport',tone:.5,crk:.6,bng:.5},open:{name:'Offen',tone:.9,crk:1,bng:1}};
const EXH_ORDER=['stock','sport','open'];
function setExh(k){
  const p=EXH[k];
  if(p)for(const id of['tone','crk','bng']){set[id]=p[id];$(id).value=p[id]}
  set.exh=p?k:'custom';save();$('exTxt').textContent=(p?p.name:'Individuell').toUpperCase();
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
const fmt=(x,d)=>x.toFixed(d).replace('.',',');
function draw(dt,now){
  const g=car.gauge,b=car.boost,r=clamp(S.rpmOut||0,0,g.maxRpm);
  const tgt=g.startDeg+g.sweep*r/g.maxRpm;
  if(!S.needle)S.needle=g.startDeg;
  S.needleV+=((tgt-S.needle)*180-S.needleV*22)*dt;S.needle+=S.needleV*dt;
  $('needle').setAttribute('transform',`rotate(${S.needle.toFixed(2)} ${g.cx} ${g.cy})`);

  // Ladedruck: steigt mit Last und Drehzahl, baut verzögert auf (Turbo-Ansprechverhalten)
  const E=car.engine,thr=S.running?Math.max(S.thr,S.revIn):0;
  const bT=S.running&&!S.cutNow?thr*Math.pow(clamp((S.rpm-1200)/2600,0,1),.8)*(E.boost||1.5)+.05:0;
  S.boost=(S.boost||0)+(bT-(S.boost||0))*(1-Math.exp(-dt*(bT>(S.boost||0)?2.2:4.5)));
  $('bneedle').setAttribute('transform',`rotate(${(b.startDeg+b.sweep*clamp(S.boost/b.max,0,1)).toFixed(2)} ${b.cx} ${b.cy})`);

  // Schaltblitz: Gang-Anzeige blinkt rot über dem Schaltpunkt und im Begrenzer
  const up=set.man?car.shift.upHigh-200:g.redline-300;
  $('gear').classList.toggle('flash',S.running&&(S.rpm>up||S.limT>0)&&now%160<80);

  if(now-lastTxt>90){
    lastTxt=now;
    $('spd').textContent=Math.round(S.v*3.6);
    $('gear').textContent=!S.running?(S.starting>=0?'…':'N'):S.gear;
    $('boostTxt').textContent=fmt(S.boost,2);
    $('trTxt').textContent=set.man?(S.running?'M '+S.gear:'MANUELL'):'AUTO';
  }
}
let last=performance.now();
function loop(now){const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;step(dt,now);draw(dt,now);requestAnimationFrame(loop)}

/* ---------- Bedienung ---------- */
async function toggleEngine(){
  const b=$('start');
  if(S.running||S.starting>=0){S.running=false;S.starting=-1;b.setAttribute('aria-label','Motor starten');b.classList.remove('on');wheelSync();return}
  try{
    if(!ctx)await initAudio();
    if(ctx.state!=='running')await ctx.resume();
  }catch(e){toast('Audio konnte nicht gestartet werden');return}
  S.starting=0;S.gear=1;b.setAttribute('aria-label','Motor stoppen');b.classList.add('on');
  if(set.src==='gps')startGps();
  wheelSync();
}
// keyOf: welcher Eingang gedrückt wird (GAS ist im GPS-Modus der Gasstoß)
function hold(id,keyOf){
  const el=$(id);let key=null;
  const on=e=>{e.preventDefault();if(e.pointerId!==undefined)try{el.setPointerCapture(e.pointerId)}catch(x){}key=keyOf();S[key]=true;el.classList.add('down');if(!S.running&&key!=='brk'&&S.starting<0)toast('Erst den Motor starten')};
  const off=()=>{if(key)S[key]=false;key=null;el.classList.remove('down')};
  el.addEventListener('pointerdown',on);
  ['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,off));
  el.addEventListener('contextmenu',e=>e.preventDefault());
}
const stepCar=d=>applyCar(CARS[(CARS.indexOf(car)+d+CARS.length)%CARS.length]);
$('prevCar').addEventListener('click',()=>stepCar(-1));
$('nextCar').addEventListener('click',()=>stepCar(1));
$('cardNext').addEventListener('click',()=>stepCar(1));
$('prevCar').disabled=$('nextCar').disabled=$('cardNext').disabled=CARS.length<2;
$('srcSwitch').addEventListener('click',()=>setSrc(set.src==='gps'?'sim':'gps'));
// Getriebe: Mitte = Auto/Manuell; Pfeile schalten im manuellen Modus, sonst wechseln sie die Betriebsart
$('trVal').addEventListener('click',()=>setTrans(!set.man));
$('trDn').addEventListener('click',()=>set.man&&S.running?manualShift(-1):setTrans(!set.man));
$('trUp').addEventListener('click',()=>set.man&&S.running?manualShift(1):setTrans(!set.man));
const exStep=d=>setExh(EXH_ORDER[(Math.max(0,EXH_ORDER.indexOf(set.exh))+d+EXH_ORDER.length)%EXH_ORDER.length]);
$('exDn').addEventListener('click',()=>exStep(-1));
$('exVal').addEventListener('click',()=>exStep(1));
$('exUp').addEventListener('click',()=>exStep(1));
$('start').addEventListener('click',toggleEngine);
$('openSet').addEventListener('click',()=>{const d=$('setDlg');if(d.showModal)d.showModal();else d.setAttribute('open','')});
hold('gas',()=>set.src==='gps'?'rev':'gas');hold('brk',()=>'brk');
['vol','tone','crk','bng'].forEach(k=>{const el=$(k);el.value=set[k];el.addEventListener('input',()=>{set[k]=+el.value;if(k!=='vol')setExh('custom');save()})});
// Taste → [Eingang, Element für die Druck-Anzeige]
const keys={ArrowUp:['gas','gas'],KeyW:['gas','gas'],ArrowDown:['brk','brk'],KeyS:['brk','brk'],KeyR:['rev','gas']};
addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT'||$('setDlg').open)return;
  const k=keys[e.code];
  if(k){e.preventDefault();if(!e.repeat){S[k[0]]=true;$(k[1]).classList.add('down')}}
  else if(e.code==='KeyE'||e.key==='+'){manualShift(1)}
  else if(e.code==='KeyQ'||e.key==='-'){manualShift(-1)}
  else if(e.key==='MediaTrackNext'||e.key==='MediaPlayPause'){e.preventDefault();wheelShift(1)} // Fallback, falls Medientasten als Tasten ankommen
  else if(e.key==='MediaTrackPrevious'){e.preventDefault();wheelShift(-1)}
});
$('tach').addEventListener('click',()=>manualShift(-1)); // Tippen auf den Drehzahlmesser = runter
addEventListener('keyup',e=>{const k=keys[e.code];if(k){S[k[0]]=false;$(k[1]).classList.remove('down')}});
addEventListener('blur',()=>{S.gas=S.brk=S.rev=false;document.querySelectorAll('.pedal').forEach(p=>p.classList.remove('down'))});

/* ---------- Update-Prüfung ----------
   GitHub Pages lässt Browser index.html bis zu 10 min zwischenspeichern. Darum beim Laden und beim Zurückkehren
   zur Seite version.json ungecacht abfragen und bei neuer Version neu laden – nie bei laufendem Motor. */
function checkUpdate(){
  if(VER==='__V__'||S.running||S.starting>=0)return;
  fetch('version.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
    if(!j||!j.v||j.v===VER||S.running||S.starting>=0)return;
    if(new URLSearchParams(location.search).get('v')===j.v)return; // schon versucht: keine Neulade-Schleife
    location.replace(location.pathname+'?v='+encodeURIComponent(j.v));
  }).catch(()=>{});
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});
checkUpdate();

applyCar(car);
setTrans(!!set.man);
// Auspuff-Anzeige aus den gespeicherten Werten ableiten (auch für ältere Einstellungen ohne Auspuff-Wahl)
set.exh=EXH_ORDER.find(k=>['tone','crk','bng'].every(id=>EXH[k][id]===set[id]))||'custom';
setExh(set.exh);
$('srcTxt').textContent=set.src==='gps'?'GPS':'SIM';$('srcSwitch').classList.toggle('gps',set.src==='gps');
$('app').classList.toggle('gpsmode',set.src==='gps');
if(set.src==='gps')startGps();else status('Simulation · Gas halten',false);
requestAnimationFrame(loop);
}
