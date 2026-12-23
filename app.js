{
let M=window.MENU;const $=s=>document.querySelector(s);
const SRC=window.SRC||(id=>`spots/${id}.mp4`),POS=window.POS||(id=>`spots/${id}.jpg`);
const {T}=Idioma;
const eur=n=>n.toLocaleString(Idioma.locale(),{style:'currency',currency:'EUR'});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const all=[];M.forEach(s=>s.dishes.forEach(d=>{d.sec=s;d.alg=d.alg||[];all.push(d)}));
const DIET={};
// allergens: names, the ones the guest avoids, and how each dish shows them
const ALN={};
const words=()=>{(window.ALG||[]).forEach(([k,n])=>ALN[k]=T(n));(window.DIETAS||[]).forEach(([k,n])=>DIET[k]=T(n))};words();
let avoid=[];try{avoid=JSON.parse(localStorage.getItem('ig-avoid')||'[]').filter(k=>ALN[k])}catch(e){}
const algText=d=>d.alg.length?d.alg.map(k=>ALN[k]).join(' · '):T('Sin alérgenos declarados');
const clash=d=>d.alg.filter(k=>avoid.includes(k));
// full list, with the allergens the guest avoids marked
const algHTML=d=>d.alg.length?d.alg.map(k=>avoid.includes(k)?`<b>${esc(ALN[k])}</b>`:esc(ALN[k])).join(' · '):T('Sin alérgenos declarados');
const byId=Object.fromEntries(all.map(d=>[d.id,d])),cart={};
const plus='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';

const vis=s=>s.dishes.filter(d=>!d.oculto);

const vio=new IntersectionObserver(es=>{for(const e of es){const v=e.target;if(e.isIntersecting){if(!v.getAttribute('src'))v.src=SRC(v.dataset.src);v.play().catch(()=>{})}else v.pause()}},{rootMargin:'100px 0px',threshold:.25});
let tabs=[];
const sio=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){tabs.forEach(t=>t.classList.toggle('on',t.dataset.tab===e.target.id));const a=tabs.find(t=>t.dataset.tab===e.target.id),bar=$('#tabs');if(a){const al=bar.querySelector('#algbtn'); // the allergens button stays on the left: don't slide a tab under it
  bar.scrollTo({left:a===tabs[0]?0:Math.min(a.offsetLeft-(bar.clientWidth-a.offsetWidth)/2,a.offsetLeft-(al?al.offsetWidth:0)-28),behavior:'smooth'})}}},{rootMargin:'-45% 0px -50% 0px'});
function paint(){
  vio.disconnect();sio.disconnect();
  const secs=M.filter(s=>vis(s).length);
  $('#tabs').innerHTML=(Idioma.on.length?`<button class="algbtn lng" id="langbtn" type="button" aria-label="${T('Idioma')}: ${Idioma.NAMES[Idioma.lang]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/></svg>${Idioma.lang.toUpperCase()}</button>`:'')+`<button class="algbtn" id="algbtn" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>${T('Alérgenos')}<b id="algn"></b></button>`+secs.map(s=>`<a href="#${s.id}" data-tab="${s.id}">${esc(s.name)}</a>`).join('');
  $('#menu').innerHTML=secs.map(s=>`<section id="${s.id}"><h2>${esc(s.name)}</h2><p class="lead">${esc(s.lead)}</p><div class="grid">${vis(s).map(d=>`
<article class="card${d.agotado?' out':''}${d.video?'':' nov'}">${d.video?`<div class="vid" data-open="${d.id}" role="button" tabindex="0" aria-label="${T('Ver el spot de {x}',{x:esc(d.name)})}">
<img src="${POS(d.id)}" alt="" loading="lazy"><video muted playsinline loop preload="none" data-src="${d.id}"></video>
${d.agotado?`<span class="badge sold">${T('Agotado hoy')}</span>`:d.badge?`<span class="badge">${esc(d.badge)}</span>`:''}<span class="play"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span></div>
`:(d.agotado?`<span class="badge sold nb">${T('Agotado hoy')}</span>`:d.badge?`<span class="badge nb">${esc(d.badge)}</span>`:'')}<div class="body">${(d.dietas||[]).length?`<div class="dt">${d.dietas.filter(k=>DIET[k]).map(k=>`<i>${esc(DIET[k])}</i>`).join('')}</div>`:''}<h3>${esc(d.name)}</h3><p>${esc(d.desc)}</p><p class="alg" data-alg="${d.id}">${esc(algText(d))}</p><div class="foot"><div class="price">${eur(d.price)}<small>${esc(d.unit||'')}</small></div><button class="plus" data-add="${d.id}" aria-label="${T('Añadir {x}',{x:esc(d.name)})}"${d.agotado?' disabled':''}>${plus}</button></div></div></article>`).join('')}</div></section>`).join('');
  document.querySelectorAll('.vid video').forEach(v=>vio.observe(v));
  tabs=[...document.querySelectorAll('[data-tab]')];
  document.querySelectorAll('main section').forEach(s=>sio.observe(s));
}
paint();

const fs=$('#fs'),fin=$('#fsin');let fv=$('#fv'),cur=null,st={},musicOn=(window.FEAT||{}).musica!==false,raf=0,closing=0;
// One orchestral soundtrack for the whole menu: it plays while a spot is open,
// pauses when it closes, and resumes where it left off on the next dish.
const bgm=new Audio(window.BGM||'orquesta.mp3');bgm.loop=true;bgm.preload='auto';bgm.volume=0;
let fadeT=0;
function fade(to,ms,done){cancelAnimationFrame(fadeT);const from=bgm.volume,t0=performance.now();
 const step=n=>{const k=Math.min(1,(n-t0)/ms);try{bgm.volume=from+(to-from)*k}catch(e){}if(k<1)fadeT=requestAnimationFrame(step);else if(done)done()};fadeT=requestAnimationFrame(step)}
function songOn(){bgm.play().catch(()=>{});fade(1,700)}
function songOff(){fade(0,450,()=>bgm.pause())}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')bgm.pause();else if(cur&&musicOn)songOn()});
const kick=()=>{if(cur&&fv.paused&&document.visibilityState==='visible')fv.play().catch(()=>{})};document.addEventListener('visibilitychange',kick);
// every spot video gets the same listeners; they only act while it is the one on screen
function bindV(v){v.addEventListener('canplay',()=>{if(v===fv)kick()});v.addEventListener('pause',()=>{if(v===fv)setTimeout(kick,120)});v.addEventListener('playing',()=>{if(v===fv&&cur)st.ready=true})}
bindV(fv);
// the dishes either side of the one on screen are kept loaded, so a swipe shows
// the next video at once instead of a black frame while it loads
const pre={};
function prep(id){if(pre[id])return pre[id];new Image().src=POS(id);
 const v=document.createElement('video');v.muted=true;v.loop=true;v.playsInline=true;v.setAttribute('muted','');v.setAttribute('playsinline','');
 v.preload='auto';v.poster=POS(id);v.src=SRC(id);v.load();bindV(v);return pre[id]=v}
function drop(v){v.pause();v.removeAttribute('src');v.load();v.remove()}
function prepNear(){const keep=[];if(cur){const i=ORDER.indexOf(cur.id);[1,-1].forEach(k=>{const id=ORDER[(i+k+ORDER.length)%ORDER.length];keep.push(id);prep(id)})}
 Object.keys(pre).forEach(k=>{if(!keep.includes(k)){drop(pre[k]);delete pre[k]}})}
let ORDER=all.filter(d=>!d.oculto&&d.video).map(d=>d.id);
function setDish(id,swapped){
  const d=byId[id];cur=d;st={cue:-1,hero:false,last:0,ready:false};
  // wipe everything the previous dish left on screen
  const cue=$('#fcue');cue.classList.remove('go');cue.textContent='';
  $('#fbar').style.width='0%';fs.classList.remove('hero');
  if(!swapped){fv.pause();fv.removeAttribute('src');fv.load();fv.poster=POS(id);fv.src=SRC(id)}
  const fa=$('#falg'),cl=clash(d);fa.innerHTML=(cl.length?'⚠ ':'')+algHTML(d);fa.classList.toggle('warn',cl.length>0);
  const nm=$('#fnm');nm.textContent=d.name;nm.classList.remove('pop');void nm.offsetWidth;nm.classList.add('pop');
  $('#fsec').textContent=d.sec.name;$('#fdesc').textContent=d.desc;
  const inSec=vis(d.sec);$('#fpos').textContent=`${inSec.indexOf(d)+1} / ${inSec.length}`;
  $('#fprice').innerHTML=`${eur(d.price)}<small>${esc(d.unit||'')}</small>`;
  const fb=$('#fadd');fb.disabled=!!d.agotado;fb.lastChild.textContent=d.agotado?T('Agotado hoy'):T('Añadir');
  $('#fttl').innerHTML=d.name.split(' ').map((w,k)=>`<span style="animation-delay:${k*90}ms">${esc(w)}</span>`).join(' ');
  fv.play().catch(()=>{});
}
function openSpot(id){
  clearTimeout(closing);setDish(id);
  fin.style.transition='';fin.style.transform='';fin.style.opacity='';
  fs.classList.add('open','enter');setTimeout(()=>fs.classList.remove('enter'),400);
  document.body.style.overflow='hidden';
  if(musicOn)songOn();
  cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);
  setTimeout(prepNear,600);
}
// next/previous dish without leaving the full-screen view; the music keeps going
let switching=false,peeking=null;
const nb=dir=>ORDER[(ORDER.indexOf(cur.id)+dir+ORDER.length)%ORDER.length];
// while the finger drags sideways the video follows it and the next one shows at its edge
function peek(dx){if(!cur||switching)return;const dir=dx<0?1:-1,nv=prep(nb(dir));
  if(peeking!==nv){unpeek();peeking=nv;fv.after(nv);try{nv.currentTime=0}catch(e){}nv.play().catch(()=>{})}
  fv.style.transition=nv.style.transition='none';
  fv.style.transform=`translateX(${dx}px)`;nv.style.transform=`translateX(calc(${dir*100}% + ${dx}px))`}
function unpeek(){if(peeking){peeking.pause();peeking.remove();peeking.style.transform='';peeking=null}}
function snapBack(){const p=peeking,ease='transform .3s cubic-bezier(.25,.8,.25,1)';fv.style.transition=ease;fv.style.transform='';
  if(p){const dir=p.style.transform.includes('-100%')?-1:1;p.style.transition=ease;p.style.transform=`translateX(${dir*100}%)`;setTimeout(()=>{if(peeking===p)unpeek()},320)}}
function goTo(dir){
  if(!cur||switching)return;switching=true;
  const oldId=cur.id,id=ORDER[(ORDER.indexOf(oldId)+dir+ORDER.length)%ORDER.length];
  const old=fv,nv=prep(id);delete pre[id];
  // the new video slides in alongside the old one, like a reel: never a black gap
  if(peeking!==nv){unpeek();nv.style.transition='none';nv.style.transform=`translateX(${dir*100}%)`;old.after(nv);try{nv.currentTime=0}catch(e){}}
  peeking=null;nv.play().catch(()=>{});
  fv=nv;setDish(id,true);if(nv.readyState>2)st.ready=true;
  void nv.offsetWidth;
  const ease='transform .45s cubic-bezier(.25,.8,.25,1)';
  old.style.transition=ease;nv.style.transition=ease;
  old.style.transform=`translateX(${-dir*100}%)`;nv.style.transform='';
  setTimeout(()=>{
    old.pause();old.remove();old.style.transition='none';old.style.transform='';
    if(cur){pre[oldId]=old;prepNear()}else drop(old);
    switching=false;
  },470);
}
function closeSpot(dx=0,dy=0){
  if(!cur)return;
  unpeek();fv.style.transform='';  cur=null;cancelAnimationFrame(raf);songOff();$('#fcue').classList.remove('go');$('#fcue').textContent='';
  fin.style.transform=`translate(${dx*3}px,${dy*3}px) scale(.85)`;fin.style.opacity='0';
  closing=setTimeout(()=>{fs.classList.remove('open');fv.pause();fv.removeAttribute('src');fv.load();prepNear();document.body.style.overflow=''},300);
}
function tick(){
  if(!cur)return;const d=cur;
  if(st.ready&&fv.duration){const t=fv.currentTime;
    if(t<st.last-1){st={cue:-1,hero:false,last:0};fs.classList.remove('hero')}
    st.last=t;$('#fbar').style.width=(t/fv.duration*100)+'%';
    let c=-1;d.cues.forEach((q,k)=>{if(t>=q[0]&&t<d.hero)c=k});
    if(c!==st.cue&&c>-1){const el=$('#fcue');el.textContent=d.cues[c][1];el.classList.remove('go');void el.offsetWidth;el.classList.add('go')}
    st.cue=c;
    if(t>=d.hero&&!st.hero){st.hero=true;fs.classList.remove('hero');void fs.offsetWidth;fs.classList.add('hero')}
  }
  raf=requestAnimationFrame(tick);
}
// gestures: left/right = another dish, down (or up) = back to the menu
let sx=0,sy=0,tracking=false,axis=null,lock=0;
function finish(dx,dy){
  if(axis==='x'&&Math.abs(dx)>60)return goTo(dx<0?1:-1);
  if(axis==='y'&&Math.abs(dy)>60)return closeSpot(0,dy);
  if(axis==='x')return snapBack();
  fin.style.transition='transform .25s';fin.style.transform='';
}
fs.addEventListener('touchstart',e=>{if(e.target.closest('button'))return;tracking=true;axis=null;sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});
fs.addEventListener('touchmove',e=>{if(!tracking||switching)return;const dx=e.touches[0].clientX-sx,dy=e.touches[0].clientY-sy;
  if(!axis&&Math.hypot(dx,dy)>10)axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
  if(axis==='x')return peek(dx);
  fin.style.transition='none';fin.style.transform=axis==='y'?`translateY(${dy}px) scale(${1-Math.min(.15,Math.abs(dy)/1500)})`:''},{passive:true});
fs.addEventListener('touchend',e=>{if(!tracking)return;tracking=false;const t=e.changedTouches[0];finish(t.clientX-sx,t.clientY-sy)});
fs.addEventListener('wheel',e=>{e.preventDefault();const now=Date.now();if(now<lock||switching)return;
  if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&Math.abs(e.deltaX)>12){lock=now+700;goTo(e.deltaX>0?1:-1)}
  else if(Math.abs(e.deltaY)>12){lock=now+700;closeSpot(0,-e.deltaY)}},{passive:false});
let mx=null;
fs.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&!e.target.closest('button'))mx=[e.clientX,e.clientY]});
fs.addEventListener('pointerup',e=>{if(mx){const dx=e.clientX-mx[0],dy=e.clientY-mx[1];mx=null;axis=Math.abs(dx)>Math.abs(dy)?'x':'y';if(Math.hypot(dx,dy)>40)finish(dx,dy)}});
$('#fprev').onclick=()=>goTo(-1);$('#fnext').onclick=()=>goTo(1);
$('#fx').onclick=()=>closeSpot(0,40);
$('#fsnd').onclick=()=>{musicOn=!musicOn;$('#fsw').setAttribute('d',musicOn?'M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12':'M17 9l4 6M21 9l-4 6');$('#fsnd').setAttribute('aria-label',musicOn?T('Silenciar música'):T('Activar música'));if(musicOn&&cur)songOn();else songOff()};
$('#fadd').onclick=()=>{if(cur&&!cur.agotado)pick(cur.id)};

const count=()=>Object.values(cart).reduce((a,b)=>a+b,0);
// ---- dish options (cooking point, size, extras). A cart line is a dish, or a dish with its
// chosen options: "<dish>" or "<dish>|<option>,<option>"
const groups=d=>(Array.isArray(d.variantes)?d.variantes:[]).filter(g=>g&&Array.isArray(g.opciones)&&g.opciones.length);
function line(k){const [id,o]=k.split('|'),d=byId[id];if(!d)return null;
  const ids=o?o.split(','):[],gs=groups(d),sel=gs.flatMap(g=>g.opciones.filter(x=>ids.includes(x.id)));
  // still orderable: every option exists and each "choose one" group has exactly one
  const ok=!d.agotado&&sel.length===ids.length&&gs.every(g=>g.tipo!=='una'||g.opciones.filter(x=>ids.includes(x.id)).length===1);
  return {id,ids,ok,name:d.name,es:d.es||d.name,op:sel.map(x=>x.nombre),opEs:sel.map(x=>x.es||x.nombre),price:sel.reduce((a,x)=>a+(+x.precio||0),d.price)}}
function pick(id){const d=byId[id];if(groups(d).length)return optSheet(d);add(id);toast(T('Añadido: {x}',{x:d.name}))}
function optSheet(d){
  const alg=x=>(x.alergenos||[]).filter(k=>ALN[k]);
  sheet(`<h2>${esc(d.name)}</h2><form id="opts" data-dish="${esc(d.id)}">${groups(d).map((g,i)=>`<fieldset class="og"><legend>${esc(g.nombre)} <i>${g.tipo==='una'?T('Elige una'):T('Opcional')}</i></legend>
    ${g.opciones.map(x=>{const al=alg(x),no=al.some(k=>avoid.includes(k));return `<label class="oo"><input type="${g.tipo==='una'?'radio':'checkbox'}" name="g${i}" value="${esc(x.id)}"><span>${esc(x.nombre)}${al.length?`<small${no?' class="warn"':''}>${no?'⚠ ':''}${esc(al.map(k=>ALN[k]).join(' · '))}</small>`:''}</span>${+x.precio?`<em>+${eur(+x.precio)}</em>`:''}</label>`}).join('')}</fieldset>`).join('')}
    <p class="oerr" id="opterr" role="alert"></p><button class="cta" id="optadd">${T('Añadir')} · ${eur(d.price)}</button></form>`)}
const optKey=f=>{const ids=[...f.querySelectorAll('input:checked')].map(i=>i.value);return f.dataset.dish+(ids.length?'|'+ids.join(','):'')};
$('#sheet').addEventListener('change',e=>{const f=e.target.closest('#opts');if(!f)return;const l=line(optKey(f));$('#opterr').textContent='';if(l)$('#optadd').textContent=T('Añadir')+' · '+eur(l.price)});
$('#sheet').addEventListener('submit',e=>{const f=e.target.closest('#opts');if(!f)return;e.preventDefault();
  const k=optKey(f),l=line(k);if(!l)return unsheet();
  if(!l.ok){const g=groups(byId[l.id]).find(g=>g.tipo==='una'&&!g.opciones.some(x=>l.ids.includes(x.id)));$('#opterr').textContent=g?T('Falta elegir: {x}',{x:g.nombre}):T('Este plato acaba de cambiar. Ciérralo y vuelve a abrirlo.');return}
  add(k);unsheet();toast(T('Añadido: {x}',{x:l.name}))});
const total=()=>Object.entries(cart).reduce((a,[k,q])=>a+line(k).price*q,0);
function add(id,n=1){cart[id]=(cart[id]||0)+n;if(cart[id]<=0)delete cart[id];$('#cnt').textContent=count()||''}
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),1700)}
function sheet(h){$('#sheetIn').innerHTML=h;$('#sheet').classList.add('open');$('#scrim').classList.add('open')}
function unsheet(){$('#sheet').classList.remove('open');$('#scrim').classList.remove('open')}
$('#scrim').onclick=unsheet;
// ---- allergen filter: the guest marks what they can't eat, dishes that contain it are flagged
function markAlg(){
  document.querySelectorAll('[data-alg]').forEach(p=>{const d=byId[p.dataset.alg],cl=clash(d),card=p.closest('.card');
    card.classList.toggle('clash',cl.length>0);
    p.innerHTML=(cl.length?'⚠ ':'')+algHTML(d)});
  $('#algn').textContent=avoid.length?avoid.length:'';$('#algbtn').classList.toggle('on',avoid.length>0);
}
function algSheet(){
  const ok=all.filter(d=>!clash(d).length).length;
  sheet(`<div class="grab"></div><h2>${T('Alérgenos')}</h2>
  <p class="fine" style="margin:0 0 14px">${T('Marca lo que no puedes tomar y te señalamos los platos que lo contienen.')}</p>
  <div class="algs">${(window.ALG||[]).map(([k,n])=>`<button type="button" class="ach${avoid.includes(k)?' on':''}" data-av="${k}" aria-pressed="${avoid.includes(k)}">${esc(T(n))}</button>`).join('')}</div>
  <p class="algok">${avoid.length?T('{a} de {b} platos no llevan lo que has marcado.',{a:ok,b:all.length}):T('Sin filtro: se muestran todos los platos.')}</p>
  <div class="algact"><button type="button" class="aghost" id="algclr">${T('Quitar filtro')}</button><button type="button" class="ago" id="algok">${T('Ver la carta')}</button></div>
  <p class="fine">${T('Información según el Reglamento (UE) 1169/2011. Las recetas pueden tener trazas: si tienes una alergia grave, avisa al personal antes de pedir.')}</p>`);
}
document.addEventListener('click',e=>{if(e.target.closest('#algbtn'))algSheet();
  if(e.target.closest('#langbtn'))sheet(`<h2>${T('Idioma')}</h2><div class="langlist">${['es',...Idioma.on].map(l=>`<button type="button" class="ach${l===Idioma.lang?' on':''}" data-lang="${l}" lang="${l}">${Idioma.NAMES[l]}</button>`).join('')}</div>`)});
$('#sheet').addEventListener('click',e=>{
  const b=e.target.closest('[data-av]');
  if(b){const k=b.dataset.av;avoid=avoid.includes(k)?avoid.filter(x=>x!==k):[...avoid,k];try{localStorage.setItem('ig-avoid',JSON.stringify(avoid))}catch(_){};markAlg();algSheet();return}
  if(e.target.id==='algclr'){avoid=[];try{localStorage.removeItem('ig-avoid')}catch(_){};markAlg();algSheet();return}
  if(e.target.id==='algok')unsheet();
});
// ---- legal texts: allergens, legal notice and privacy policy
const LG=()=>window.LEGAL||{};
const LEGALTXT={
 alergenos:()=>`<h2>${T('Alérgenos')}</h2><p>${T('Cada plato indica cuáles de los 14 alérgenos de declaración obligatoria contiene, según el Reglamento (UE) 1169/2011.')}</p>
  <table class="atab">${all.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(algText(d))}${groups(d).flatMap(g=>g.opciones).filter(x=>(x.alergenos||[]).length).map(x=>`<br><small>${T('Con «{x}»: {y}',{x:esc(x.nombre),y:esc(x.alergenos.map(k=>ALN[k]).filter(Boolean).join(' · '))})}</small>`).join('')}</td></tr>`).join('')}</table>
  <p>${T('En la cocina se trabaja con todos estos alérgenos, por lo que puede haber trazas. Si tienes una alergia o intolerancia grave, avisa al personal antes de pedir.')}</p>`,
 aviso:()=>`<h2>Aviso legal</h2>
  <p>En cumplimiento del artículo 10 de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI-CE), se informa de que esta carta digital pertenece a:</p>
  <ul><li><b>Titular:</b> ${esc(LG().titular)}</li><li><b>NIF:</b> ${esc(LG().nif)}</li><li><b>Domicilio:</b> ${esc(LG().domicilio)}</li><li><b>Email:</b> ${esc(LG().email)}</li><li><b>Teléfono:</b> ${esc(LG().telefono)}</li><li><b>Registro:</b> ${esc(LG().registro)}</li></ul>
  <p><b>Uso.</b> La carta informa de los platos y precios de ${esc(LG().nombre)} y permite enviar pedidos a cocina desde la mesa. Los precios incluyen IVA. Las fotos y vídeos son orientativos.</p>
  <p><b>Propiedad intelectual.</b> Los textos, fotografías, vídeos y la música de esta carta pertenecen a ${esc(LG().nombre)} o a sus autores, y se usan con su autorización. No se permite copiarlos ni reutilizarlos sin permiso.</p>
  <p><b>Responsabilidad.</b> ${esc(LG().nombre)} procura que la información esté al día, pero la carta puede cambiar según el mercado y la temporada.</p>`,
 privacidad:()=>`<h2>Privacidad</h2>
  <p><b>Responsable.</b> ${esc(LG().titular)} (${esc(LG().nif)}), ${esc(LG().domicilio)}. Contacto: ${esc(LG().email)}.</p>
  <p><b>Qué datos tratamos.</b> Al pedir desde la mesa: número de mesa, platos, opciones y notas para cocina, y los avisos al personal. No pedimos nombre, teléfono ni ningún otro dato personal.</p>
  <p><b>Para qué.</b> Preparar y servir tu pedido. No enviamos publicidad.</p>
  <p><b>Base legal.</b> La gestión del pedido que tú solicitas (artículo 6.1.b del Reglamento General de Protección de Datos).</p>
  <p><b>Cuánto tiempo.</b> Los pedidos se conservan hasta el cierre del servicio del día.</p>
  <p><b>Con quién se comparten.</b> Con nadie, salvo obligación legal.</p>
  <p><b>Tus derechos.</b> Puedes pedir acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a ${esc(LG().email)}. Si crees que no se han respetado, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>
  <p><b>En tu dispositivo.</b> La carta no usa cookies de publicidad ni de análisis. Guarda en tu navegador, solo para que funcione, tu mesa, tu pedido en curso y los alérgenos que has marcado. Las tipografías se cargan desde Google Fonts, que recibe la dirección IP de tu dispositivo.</p>`
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-legal]');if(!b)return;sheet(`<div class="grab"></div><div class="legaltxt">${Idioma.lang!=='es'&&b.dataset.legal!=='alergenos'?`<p class="fine">${T('Este texto legal solo está disponible en español.')}</p>`:''}${LEGALTXT[b.dataset.legal]()}</div>`)});
markAlg();
function bag(){const ks=Object.keys(cart);sheet(`<h2>Tu pedido</h2>${ks.length?ks.map(i=>`<div class="line"><div class="nm">${esc(line(i).name)}</div><div class="q"><button data-q="${i}" data-n="-1" aria-label="Quitar uno">−</button><span style="width:22px;text-align:center">${cart[i]}</span><button data-q="${i}" data-n="1" aria-label="Añadir uno">+</button></div><div class="pr">${eur(line(i).price*cart[i])}</div></div>`).join(''):'<p style="color:var(--mut)">Aún no has añadido nada.</p>'}
<div class="tot"><span>Total</span><span>${eur(total())}</span></div><button class="cta" id="send" ${ks.length?'':'disabled'}>Enviar a cocina · Mesa 12</button><p style="color:var(--mut);font-size:12px">Prototipo: el pedido no se envía a ningún sitio.</p>`)}
// the menu changed in the admin panel: rebuild in place, keep the guest's cart
function setMenu(next){
  words();M=next;all.length=0;Object.keys(byId).forEach(k=>delete byId[k]);
  M.forEach(s=>s.dishes.forEach(d=>{d.sec=s;d.alg=d.alg||[];all.push(d);byId[d.id]=d}));
  ORDER=all.filter(d=>!d.oculto&&d.video).map(d=>d.id);
  Object.keys(cart).forEach(k=>{const l=line(k);if(!l||!l.ok)delete cart[k]});$('#cnt').textContent=count()||'';
  if(cur&&!byId[cur.id])closeSpot(0,40);else if(cur)cur=byId[cur.id];
  const y=scrollY;paint();markAlg();scrollTo(0,y);
}
window.IG={byId,cart,line,all,eur,esc,sheet,unsheet,toast,add,total,count,ALN,setMenu};
$('#bag').onclick=()=>window.Ops?Ops.bag():bag();

document.addEventListener('click',e=>{
  const o=e.target.closest('[data-open]');if(o){Music.unlock();openSpot(o.dataset.open);return}
  const a=e.target.closest('[data-add]');if(a){if(!byId[a.dataset.add].agotado)pick(a.dataset.add);return}
  const q=e.target.closest('[data-q]');if(q){add(q.dataset.q,+q.dataset.n);window.Ops?Ops.bag():bag();return}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeSpot(0,40);unsheet()}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-open]')){e.preventDefault();Music.unlock();openSpot(e.target.dataset.open)}
  if(cur&&e.key==='ArrowRight')goTo(1);else if(cur&&e.key==='ArrowLeft')goTo(-1);else if(cur&&(e.key==='ArrowDown'||e.key==='ArrowUp'))closeSpot(0,40);
});
}
