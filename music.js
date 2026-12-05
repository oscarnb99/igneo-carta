/* Generative music: one style per section, varied per dish by a seed.
   Everything is synthesised with Web Audio, so no audio files are needed. */
window.Music=(()=>{
let ac=null,out=null,timer=null,step=0,next=0,cfg=null;
const STY={
 tapas:{bpm:104,steps:16,root:47,scale:[0,2,4,5,7,9,11],prog:[0,5,7,0],kick:[0,7,10],snare:[],hat:'x.xx.xx.x.xx.xx.',lead:'pluck',bass:'tri',chord:'strum',clap:[4,12]},
 burger:{bpm:96,steps:16,root:40,scale:[0,3,5,7,10],prog:[0,0,5,3],kick:[0,6,8,11],snare:[4,12],hat:'x.x.x.x.x.x.x.x.',lead:'saw',bass:'saw',chord:'power',drive:1},
 pizza:{bpm:132,steps:12,root:50,scale:[0,2,4,5,7,9,11],prog:[0,7,0,5],kick:[0,6],snare:[],hat:'..x..x..x..x',lead:'pluck',bass:'tri',chord:'triad',trem:1,clap:[3,9]},
 carnes:{bpm:72,steps:16,root:33,scale:[0,3,5,7,8],prog:[0,0,8,7],kick:[0,7,10],snare:[8],hat:'x.xxx.x.x.xxx.x.',lead:'bell',bass:'808',chord:'pad'},
 arroces:{bpm:112,steps:16,root:45,scale:[0,1,4,5,7,8,10],prog:[5,3,1,0],kick:[0,10],snare:[],hat:'x..x..x...x.x...',lead:'pluck',bass:'tri',chord:'strum',clap:[2,6,10,12,14]},
 postres:{bpm:78,steps:16,root:48,scale:[0,2,4,7,9,11],prog:[0,9,5,7],kick:[0,10],snare:[8],hat:'x.x.x.x.x.x.x.x.',lead:'rhodes',bass:'sine',chord:'rhodes',soft:1},
 cocteles:{bpm:122,steps:16,root:45,scale:[0,2,3,5,7,8,10],prog:[0,8,3,10],kick:[0,4,8,12],snare:[4,12],hat:'..x...x...x...x.',lead:'sine',bass:'saw',chord:'stab'}
};
function rnd(seed){let s=seed%2147483647||7;return()=>(s=s*16807%2147483647)/2147483647}
const f=m=>440*2**((m-69)/12);
// iOS mutes Web Audio when the ring/silent switch is on, unless the page's audio
// session is "playback". A looping silent <audio> element (and audioSession where
// supported) puts it there, so the music sounds like a video would.
let keep=null;
function silentWav(){const n=4410,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,44100,true);v.setUint32(28,88200,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
 let s='';const u=new Uint8Array(b);for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return 'data:audio/wav;base64,'+btoa(s)}
function session(){try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}}
function ctx(){session();
 if(!ac){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;ac=new C();out=ac.createGain();out.gain.value=.55;const comp=ac.createDynamicsCompressor();out.connect(comp).connect(ac.destination)}
 if(ac.state!=='running')ac.resume().catch(()=>{});
 // play one silent sample inside the tap: older iOS only unlocks audio this way
 try{const b=ac.createBuffer(1,1,22050),src=ac.createBufferSource();src.buffer=b;src.connect(ac.destination);src.start(0)}catch(e){}
 return ac}
// unlock on the very first touch anywhere, and again if iOS interrupts audio
['touchend','pointerdown','click','keydown'].forEach(t=>addEventListener(t,()=>{ctx()},{capture:true,passive:true}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&ac&&ac.state!=='running')ac.resume().catch(()=>{})});
function env(g,t,a,d,peak){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d)}
function osc(type,freq,t,dur,peak,dest,filt){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);let n=o;if(filt){const fl=ac.createBiquadFilter();fl.type='lowpass';fl.frequency.setValueAtTime(filt,t);fl.Q.value=4;o.connect(fl);n=fl}n.connect(g).connect(dest||out);env(g,t,.005,dur,peak);o.start(t);o.stop(t+dur+.05);return o}
function noise(t,dur,peak,hp,dest){const b=ac.createBuffer(1,ac.sampleRate*dur,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const s=ac.createBufferSource();s.buffer=b;const fl=ac.createBiquadFilter();fl.type='highpass';fl.frequency.value=hp;const g=ac.createGain();s.connect(fl).connect(g).connect(dest||out);env(g,t,.002,dur,peak);s.start(t)}
function kick(t,deep){const o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(deep?110:150,t);o.frequency.exponentialRampToValueAtTime(deep?32:45,t+(deep?.5:.15));g.gain.setValueAtTime(1,t);g.gain.exponentialRampToValueAtTime(.0001,t+(deep?.9:.35));o.connect(g).connect(out);o.start(t);o.stop(t+1)}
function voice(kind,m,t,dur,peak){
 const fr=f(m);
 if(kind==='saw')return osc('sawtooth',fr,t,dur,peak*.5,out,1800);
 if(kind==='tri')return osc('triangle',fr,t,dur,peak);
 if(kind==='sine')return osc('sine',fr,t,dur,peak);
 if(kind==='808'){const o=osc('sine',fr,t,dur*2.5,peak*1.4);o.frequency.exponentialRampToValueAtTime(fr*.98,t+dur);return}
 if(kind==='pluck'){osc('triangle',fr,t,.22,peak);osc('sawtooth',fr*2,t,.08,peak*.25,out,3000);return}
 if(kind==='bell'){osc('sine',fr,t,1.2,peak*.6);osc('sine',fr*2.76,t,.5,peak*.2);return}
 if(kind==='rhodes'){osc('sine',fr,t,dur*1.6,peak*.7);osc('sine',fr*2,t,.4,peak*.18);return}
}
function play(s,t,r,v){
 const st=cfg.st,i=step%st.steps,bar=Math.floor(step/st.steps)%4,deg=st.prog[bar],root=st.root+v.key;
 const sd=60/st.bpm/(st.steps===12?3:4);
 if(st.kick.includes(i))kick(t,st.bass==='808');
 if(st.snare.includes(i))noise(t,.18,st.soft?.12:.35,1200);
 if(st.clap&&st.clap.includes(i)){noise(t,.06,.25,1500);noise(t+.012,.06,.2,1500)}
 if(st.hat[i]==='x')noise(t,.04,st.soft?.04:.09,7000);
 // bass on downbeats
 if(i%(st.steps/4)===0)voice(st.bass,root+deg-12,t,sd*(st.bass==='808'?3:2.5),.5);
 // chords
 const ch=[0,st.chord==='power'?7:4,7,st.chord==='rhodes'||st.chord==='pad'?11:12];
 if(st.chord==='stab'&&(i%4===2))ch.forEach(c=>osc('sawtooth',f(root+12+deg+c),t,.12,.06,out,2400));
 if((st.chord==='pad'||st.chord==='rhodes')&&i===0)ch.forEach(c=>voice(st.chord==='pad'?'sine':'rhodes',root+12+deg+c,t,sd*st.steps*.9,.08));
 if(st.chord==='power'&&(i===0||i===8||i===14))[0,7,12].forEach(c=>osc('sawtooth',f(root+12+deg+c),t,sd*1.6,.07,out,1400));
 if(st.chord==='triad'&&i%3===0)[0,4,7].forEach(c=>osc('triangle',f(root+12+deg+c),t,sd*2.5,.05));
 if(st.chord==='strum'&&[0,3,6,10,12].includes(i))[0,4,7,12].forEach((c,k)=>voice('pluck',root+12+deg+c,t+k*.012,.2,.07));
 // melody from the dish seed
 if(v.mel[i]>=0){const sc=st.scale,n=v.mel[i];const m=root+24+sc[n%sc.length]+12*Math.floor(n/sc.length)+(st.lead==='bell'?0:0);
  voice(st.lead,m,t,sd*(st.trem?1:1.8),st.lead==='saw'?.08:.12);
  if(st.trem){voice('pluck',m,t+sd/2,sd*.8,.07)}}
}
function sched(){while(next<ac.currentTime+.12){play(cfg.st,next,null,cfg.v);next+=60/cfg.st.bpm/(cfg.st.steps===12?3:4);step++}}
function start(section,seed){
 if(!ctx())return;stop(true);
 const st=STY[section]||STY.burger,r=rnd(seed*9301+49297);
 const keys=[0,2,-2,3,-3,5,-5,1];const v={key:keys[Math.floor(r()*keys.length)],mel:[]};
 for(let i=0;i<st.steps;i++)v.mel.push(r()<(st.soft?.3:.42)?Math.floor(r()*st.scale.length*1.5):-1);
 cfg={st:{...st,bpm:st.bpm+Math.round((r()-.5)*10)},v};step=0;next=ac.currentTime+.06;
 out.gain.cancelScheduledValues(ac.currentTime);out.gain.setValueAtTime(.0001,ac.currentTime);out.gain.exponentialRampToValueAtTime(.55,ac.currentTime+.4);
 sched();timer=setInterval(sched,25);
}
function hit(){if(!ac)return;const t=ac.currentTime;kick(t,true);noise(t,.6,.25,300)}
function stop(now){clearInterval(timer);timer=null;if(ac&&out){const t=ac.currentTime;out.gain.cancelScheduledValues(t);out.gain.setValueAtTime(out.gain.value,t);out.gain.exponentialRampToValueAtTime(.0001,t+(now?.05:.35))}}
return{start,stop,hit,unlock:ctx};
})();
