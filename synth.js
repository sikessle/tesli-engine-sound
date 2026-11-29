/* Klangsynthese – EngineSynth läuft im AudioWorklet (per toString() als Blob-Modul) oder als Fallback im ScriptProcessor.
   Die Klasse muss deshalb in sich geschlossen bleiben: keine Verweise auf andere Dateien oder globale Variablen.

   Modell je Zylinderbank (Cross-Plane-V8: ungleichmäßige Zündabstände pro Bank = Blubbern):
   Zündung → weicher Druckstoß (zweipoliger Tiefpass auf einen Impuls, Breite tau) → Auspuffrohr
   (Verzögerung mit invertierter Reflexion = tiefe Rohrresonanz) → Schalldämpfer (Tiefpass) + Gehäuse-Resonanzen
   → Hochpass gegen Gleichanteil → weiche, leicht asymmetrische Sättigung → Tiefpass gegen Zischeln. */
class EngineSynth{
  constructor(sr){
    this.sr=sr;this.p={rpm:0,load:0,cut:1,crackle:0,vol:.8,tone:.5,starter:0};
    this.rpm=0;this.load=0;this.vol=0;this.ph=0;this.nx=0;this.seed=987654321;
    this.imp=[0,0];this.s1=[0,0];this.s2=[0,0];this.m1=[0,0];this.m2=[0,0];this.nl=0;this.stA=0;this.ol=[0,0];
    this.dl=[0,0];this.dr=[0,0];
    this.wp=0;this.sp=0;this.bph=0;this.popE=0;this.bangE=0;
    this.kR=1-Math.exp(-1/(0.012*sr));this.kL=1-Math.exp(-1/(0.03*sr));
    this.cfg(null);
  }
  rnd(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
  mk(fr,q){const w=2*Math.PI*fr/this.sr,al=Math.sin(w)/(2*q),a0=1+al;return{b0:al/a0,b2:-al/a0,a1:-2*Math.cos(w)/a0,a2:(1-al)/a0,x1:0,x2:0,y1:0,y2:0}}
  bp(f,x){const y=f.b0*x+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y}
  cfg(c){
    const d=Object.assign({banks:[[0,270,450,540],[90,180,360,630]],res:[[55,180],[63,210]],lope:.5,grit:.25,
      whine:{mult:.2,gain:.02},drive:1.8,bang:1,pipe:[9.6,10.9],pipeFb:.68,thump:[4.4,1.4],cylVar:.3,muffler:[90,800],gritHz:350,outLp:2200},c||{});
    this.c=d;this.ev=[];
    d.banks.forEach((arr,b)=>arr.forEach(a=>this.ev.push({pos:a/720,b})));
    this.ev.sort((x,y)=>x.pos-y.pos);this.nx=0;this.jit=new Float32Array(this.ev.length);
    // feste Unterschiede je Zylinder (Lautstärke, Zeitpunkt): klingt nach echtem Motor statt nach Metronom
    const s0=this.seed;this.seed=12345;
    this.cylG=this.ev.map(()=>1+d.cylVar*(this.rnd()*2-1));
    this.cylT=this.ev.map(()=>(this.rnd()*2-1)*.004);
    this.seed=s0;
    this.res=d.res.map(r=>[this.mk(r[0],1.4),this.mk(r[1],2.5)]);
    this.pipe=d.pipe.map(ms=>({buf:new Float32Array(Math.max(2,Math.round(ms/1000*this.sr))),i:0,lp:0}));
    this.popF=this.mk(1100,1.2);this.inF=this.mk(900,.8);
  }
  msg(m){
    if(m.type==='config')this.cfg(m.cfg);
    else if(m.type==='bang')this.bangE=Math.max(this.bangE,m.amp||1);
    else if(m.type==='pop')this.popE=Math.max(this.popE,m.amp||.6);
    else Object.assign(this.p,m);
  }
  fire(k,load,lope){
    if(this.p.cut>.5)return;
    let a=(.4+.6*load)*this.cylG[k]*(1-lope*.5*this.rnd());
    if(this.rnd()<lope*.15)a*=.25; // gelegentliche schwache Verbrennung im Leerlauf (Cam-Lope)
    this.imp[this.ev[k].b]+=a;
  }
  render(L,R,n){
    const sr=this.sr,p=this.p,c=this.c,ev=this.ev,ne=ev.length,T=6.283185307179586;
    const rn0=Math.min(1,this.rpm/6000);
    // Druckstoß: bei niedriger Drehzahl breit und weich, bei hoher schmaler
    const tau=(c.thump[0]+(c.thump[1]-c.thump[0])*rn0)/1000,kt=1-Math.exp(-1/(tau*sr)),gi=1/kt;
    const fc=c.muffler[0]+c.muffler[1]*p.tone*(.25+.75*this.load)+this.rpm*.05;
    const km=1-Math.exp(-T*fc/sr),kn=1-Math.exp(-T*c.gritHz/sr),ko=1-Math.exp(-T*c.outLp/sr),kst=1-Math.exp(-1/(.06*sr));
    const pd=Math.exp(-1/(.02*sr)),bd=Math.exp(-1/(.09*sr));
    const lope=c.lope*Math.max(0,Math.min(1,1-(this.rpm-900)/1700));
    const fb=-c.pipeFb,pk=1-Math.exp(-T*900/sr);
    for(let i=0;i<n;i++){
      this.rpm+=(p.rpm-this.rpm)*this.kR;this.load+=(p.load-this.load)*this.kL;this.vol+=(p.vol-this.vol)*this.kL;
      const rpm=this.rpm,load=this.load,rn=rpm/6000;
      this.ph+=rpm/120/sr;
      if(this.ph>=1){
        while(this.nx<ne)this.fire(this.nx++,load,lope);
        this.ph-=1;this.nx=0;
        const tl=Math.max(0,1-rpm/2500);
        for(let k=0;k<ne;k++)this.jit[k]=this.cylT[k]*tl+this.rnd()*.012*lope;
      }
      while(this.nx<ne&&this.ph>=ev[this.nx].pos+this.jit[this.nx])this.fire(this.nx++,load,lope);
      const n1=this.rnd()*2-1;
      this.nl+=(n1-this.nl)*kn;
      let o0=0,o1=0;
      for(let b=0;b<2;b++){
        // weicher Druckstoß aus dem Impuls
        this.s1[b]+=(this.imp[b]*gi-this.s1[b])*kt;this.imp[b]=0;
        this.s2[b]+=(this.s1[b]-this.s2[b])*kt;
        const x=this.s2[b]*(1+c.grit*this.nl*3*(.3+.7*load));
        // Auspuffrohr: Reflexion am offenen Ende (invertiert, gedämpft) → tiefe, hohle Resonanz
        const P=this.pipe[b],d=P.buf[P.i];
        P.lp+=(d-P.lp)*pk;
        const y=x+fb*P.lp;P.buf[P.i]=y;P.i=(P.i+1)%P.buf.length;
        // Schalldämpfer: zweipoliger Tiefpass, öffnet mit Last und Auspuff-Ton
        this.m1[b]+=(y-this.m1[b])*km;this.m2[b]+=(this.m1[b]-this.m2[b])*km;
        // Rauheit: tiefes Rauschen im Takt der Druckstöße, am Schalldämpfer vorbei (Knurren statt glattem Brummen)
        const o=this.m2[b]*2.4+this.bp(this.res[b][0],x)*2.1+this.bp(this.res[b][1],x)*.7+this.s2[b]*this.nl*c.grit*5*(.4+.6*load);
        if(b)o1=o;else o0=o;
      }
      this.wp+=rpm*c.whine.mult/sr;if(this.wp>1)this.wp-=1;
      const wh=(Math.sin(T*this.wp)+.3*Math.sin(2*T*this.wp))*c.whine.gain*(.15+.85*load)*Math.min(1,rn*1.4);
      const intake=this.bp(this.inF,n1)*.25*load*rn;
      let st=0;
      // Anlasser: weiches Surren, im Takt der Verdichtungshübe moduliert; Ein-/Ausblenden ohne Sprung (kein Klicken)
      this.stA+=(p.starter-this.stA)*kst;
      if(this.stA>1e-4){
        this.sp+=95/sr;if(this.sp>1)this.sp-=1;
        const comp=.5-.5*Math.cos(T*this.ph*8);
        st=((Math.sin(T*this.sp)*.6+Math.sin(2*T*this.sp)*.25)*(.45+.55*comp)+this.nl*1.2*comp)*.16*this.stA;
      }
      if(p.crackle>0&&this.rnd()<p.crackle/sr)this.popE=Math.max(this.popE,.35+.65*this.rnd());
      let pop=0;
      if(this.popE>1e-4){pop=(this.bp(this.popF,n1)*2.2+n1*.25)*this.popE;this.popE*=pd}
      let bang=0;
      if(this.bangE>1e-4){this.bph+=(40+45*this.bangE)/sr;if(this.bph>1)this.bph-=1;bang=(Math.sin(T*this.bph)*1.3+this.nl*1.2)*this.bangE*c.bang;this.bangE*=bd}
      const com=wh+intake+st+pop+bang;
      const l=o0*.8+o1*.4+com,r=o1*.8+o0*.4+com;
      // Hochpass ~14 Hz gegen Gleichanteil, lässt das tiefe Blubbern durch
      const yl=l-this.dl[0]+.998*this.dl[1];this.dl[0]=l;this.dl[1]=yl;
      const yr=r-this.dr[0]+.998*this.dr[1];this.dr[0]=r;this.dr[1]=yr;
      const drv=c.drive*(.8+.6*load),g=this.vol*.64,a=.15,ta=Math.tanh(a);
      // Sättigung macht den Klang rau; der Tiefpass danach nimmt das Zischeln wieder weg
      this.ol[0]+=((Math.tanh(yl*drv+a)-ta)-this.ol[0])*ko;this.ol[1]+=((Math.tanh(yr*drv+a)-ta)-this.ol[1])*ko;
      L[i]=this.ol[0]*g;R[i]=this.ol[1]*g;
    }
  }
}
