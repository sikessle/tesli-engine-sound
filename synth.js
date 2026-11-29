/* Klangsynthese – EngineSynth läuft im AudioWorklet (per toString() als Blob-Modul) oder als Fallback im ScriptProcessor.
   Die Klasse muss deshalb in sich geschlossen bleiben: keine Verweise auf andere Dateien oder globale Variablen. */
class EngineSynth{
  constructor(sr){
    this.sr=sr;this.p={rpm:0,load:0,cut:1,crackle:0,vol:.8,tone:.5,starter:0};
    this.rpm=0;this.load=0;this.vol=0;this.ph=0;this.nx=0;this.seed=987654321;
    this.env=[0,0];this.lp=[0,0];this.dl=[0,0];this.dr=[0,0];
    this.wp=0;this.sp=0;this.bph=0;this.popE=0;this.bangE=0;
    this.kR=1-Math.exp(-1/(0.012*sr));this.kL=1-Math.exp(-1/(0.03*sr));
    this.cfg(null);
  }
  rnd(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
  mk(fr,q){const w=2*Math.PI*fr/this.sr,al=Math.sin(w)/(2*q),a0=1+al;return{b0:al/a0,b2:-al/a0,a1:-2*Math.cos(w)/a0,a2:(1-al)/a0,x1:0,x2:0,y1:0,y2:0}}
  bp(f,x){const y=f.b0*x+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y}
  cfg(c){
    const d=c||{banks:[[0,270,450,540],[90,180,360,630]],res:[[62,205],[71,236]],lope:.5,grit:.5,whine:{mult:.2,gain:.04},drive:1.5,bang:1};
    this.c=d;this.ev=[];
    d.banks.forEach((arr,b)=>arr.forEach(a=>this.ev.push({pos:a/720,b})));
    this.ev.sort((x,y)=>x.pos-y.pos);this.nx=0;this.jit=new Float32Array(this.ev.length);
    this.res=d.res.map(r=>[this.mk(r[0],1.8),this.mk(r[1],4)]);
    this.popF=this.mk(1100,1.2);this.inF=this.mk(1400,.9);
  }
  msg(m){
    if(m.type==='config')this.cfg(m.cfg);
    else if(m.type==='bang')this.bangE=Math.max(this.bangE,m.amp||1);
    else if(m.type==='pop')this.popE=Math.max(this.popE,m.amp||.6);
    else Object.assign(this.p,m);
  }
  fire(k,load,lope){
    if(this.p.cut>.5)return;
    let a=(.45+.55*load)*(1-lope*.6*this.rnd());
    if(this.rnd()<lope*.18)a*=.3;
    this.env[this.ev[k].b]+=a;
  }
  render(L,R,n){
    const sr=this.sr,p=this.p,c=this.c,ev=this.ev,ne=ev.length,T=6.283185307179586;
    const rn0=Math.min(1,this.rpm/7000);
    const dec=Math.exp(-1/((.0028-.0015*rn0)*sr));
    const kc=1-Math.exp(-T*(250+2600*p.tone*(.25+.75*this.load)+this.rpm*.3)/sr);
    const pd=Math.exp(-1/(.02*sr)),bd=Math.exp(-1/(.075*sr));
    const lope=c.lope*Math.max(0,Math.min(1,1-(this.rpm-900)/1700));
    const drv0=c.drive;
    for(let i=0;i<n;i++){
      this.rpm+=(p.rpm-this.rpm)*this.kR;this.load+=(p.load-this.load)*this.kL;this.vol+=(p.vol-this.vol)*this.kL;
      const rpm=this.rpm,load=this.load,rn=rpm/7000;
      this.ph+=rpm/120/sr;
      if(this.ph>=1){
        while(this.nx<ne)this.fire(this.nx++,load,lope);
        this.ph-=1;this.nx=0;
        for(let k=0;k<ne;k++)this.jit[k]=this.rnd()*.014*lope;
      }
      while(this.nx<ne&&this.ph>=ev[this.nx].pos+this.jit[this.nx])this.fire(this.nx++,load,lope);
      let o0=0,o1=0;
      for(let b=0;b<2;b++){
        const e=this.env[b],x=e*(1+c.grit*(this.rnd()*2-1)*(.4+.6*load));
        this.env[b]=e*dec;
        this.lp[b]+=(x-this.lp[b])*kc;
        const y=this.bp(this.res[b][0],x)*3.2+this.bp(this.res[b][1],x)*1.6+this.lp[b]*.5;
        if(b)o1=y;else o0=y;
      }
      const n1=this.rnd()*2-1;
      this.wp+=rpm*c.whine.mult/sr;if(this.wp>1)this.wp-=1;
      const wh=(Math.sin(T*this.wp)+.3*Math.sin(2*T*this.wp))*c.whine.gain*(.15+.85*load)*Math.min(1,rn*1.4);
      const intake=this.bp(this.inF,n1)*.5*load*rn;
      let st=0;
      if(p.starter>0){this.sp+=150/sr;if(this.sp>1)this.sp-=1;st=(this.sp*2-1)*.1*p.starter*(.6+.4*Math.sin(T*this.ph*4))}
      if(p.crackle>0&&this.rnd()<p.crackle/sr)this.popE=Math.max(this.popE,.35+.65*this.rnd());
      let pop=0;
      if(this.popE>1e-4){pop=(this.bp(this.popF,n1)*2.2+n1*.25)*this.popE;this.popE*=pd}
      let bang=0;
      if(this.bangE>1e-4){this.bph+=(45+50*this.bangE)/sr;if(this.bph>1)this.bph-=1;bang=(Math.sin(T*this.bph)*1.2+n1*.7)*this.bangE*c.bang;this.bangE*=bd}
      const com=wh+intake+st+pop+bang;
      const l=o0*.75+o1*.35+com,r=o1*.75+o0*.35+com;
      const yl=l-this.dl[0]+.996*this.dl[1];this.dl[0]=l;this.dl[1]=yl;
      const yr=r-this.dr[0]+.996*this.dr[1];this.dr[0]=r;this.dr[1]=yr;
      const drv=drv0*(.8+.6*load),g=this.vol*.85;
      L[i]=Math.tanh(yl*drv)*g;R[i]=Math.tanh(yr*drv)*g;
    }
  }
}
