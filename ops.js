/* Orders from the tables to the kitchen, and the two staff screens
   (#cocina, grouped by table, and #mesas, the tables' QR codes). Orders are built and
   priced by the server (supabase/migrations); without one they stay on this device (demo mode). */
(()=>{
const IG=window.IG;if(!IG)return;
const {esc,eur,byId,cart}=IG,{T}=Idioma;
const $=s=>document.querySelector(s);
const SHARE=window.QR_BASE||location.href.split('#')[0];
const RNAME=()=>((window.R.ajustes||{}).marca||{}).nombre||window.R.nombre;
const LOGO=()=>Brand.logoHTML(window.R.ajustes,window.R.nombre);

// ---------- store ----------
const Store=(()=>{
  // the restaurant's orders live on the platform (Supabase);
  // without one, they stay on this device (demo mode)
  const R=window.R,sb=window.SB||null,mode=sb?'supa':'local',authL=[];let session=null,acc=null;
  const LK='carta:'+R.slug+':',L={};
  const lget=c=>{try{return JSON.parse(localStorage.getItem(LK+c)||'{}')}catch(e){return {}}};
  const lset=(c,o)=>{try{localStorage.setItem(LK+c,JSON.stringify(o))}catch(e){}};
  const emit=c=>{const rows=Object.entries(lget(c)).map(([id,d])=>({id,...d})).sort((a,b)=>b.creado-a.creado);(L[c]||[]).forEach(f=>f(rows))};
  addEventListener('storage',e=>{if(e.key&&e.key.startsWith(LK))emit(e.key.slice(LK.length))});
  const ready=(async()=>{if(sb){const r=await sb.auth.getSession();session=r.data.session;
      sb.auth.onAuthStateChange((ev,s)=>{session=s;acc=null;authL.forEach(f=>f(s))})}return mode})();
  const uid=()=>window.crypto&&crypto.randomUUID?crypto.randomUUID().replace(/-/g,''):Date.now().toString(36)+Math.random().toString(36).slice(2,12);
  const chk=r=>{if(r.error){const e=new Error(r.error.message);e.code=r.error.code==='42501'?'permission_denied':r.error.code;throw e}return r.data};
  const sbRows=async c=>chk(await sb.from(c).select('id,data').eq('restaurante_id',R.id).order('creado',{ascending:false}).limit(300)).map(r=>({id:r.id,...r.data}));
  const newId=uid;
  // send an order. The server only takes which dishes and how many: it sets names, prices, total, code and time.
  // Sending the same id again returns the order already placed instead of a second one.
  async function order(id,o){await ready;
    if(sb)return chk(await sb.rpc('crear_pedido',{p_id:id,p_restaurante:R.id,p_mesa:o.mesa,p_items:o.items.map(i=>({id:i.id,qty:i.qty,...(i.ids.length?{op:i.ids}:{})})),p_notas:o.notas,...(o.codigoQR?{p_codigo:o.codigoQR}:{})}));
    const all=lget('pedidos');all[id]=all[id]||{...o,codigo:code(),estado:'nuevo',creado:Date.now()};lset('pedidos',all);emit('pedidos');return {id,...all[id]}}
  // kitchen: mark lines served or not ({order id: [line, …]}), and close orders with everything served
  async function serve(marks,on){await ready;
    if(sb){chk(await sb.rpc('marcar_servido',{p_marcas:marks,p_servido:on}));return}
    const all=lget('pedidos'),now=Date.now();Object.entries(marks).forEach(([id,ls])=>{if(all[id])ls.forEach(i=>{all[id]['sv_'+i]=on?all[id]['sv_'+i]||now:0})});lset('pedidos',all);emit('pedidos')}
  async function close(ids){await ready;
    if(sb){chk(await sb.rpc('cerrar_pedidos',{p_ids:ids}));return}
    const all=lget('pedidos'),now=Date.now();ids.forEach(id=>{if(all[id]&&allServed(all[id]))Object.assign(all[id],{estado:'entregado',entregado:now})});lset('pedidos',all);emit('pedidos')}
  // the secret code in each table's QR ({table: code}); the demo has none
  const codes=async()=>{await ready;return sb?chk(await sb.rpc('codigos_mesas',{p_restaurante:R.id})):{}};
  const newCode=async m=>chk(await sb.rpc('cambiar_codigo',{p_restaurante:R.id,p_mesa:m}));
  // calls from the tables ("camarero", "cuenta"): at most one of each kind per table
  async function call(m,tipo,cod){await ready;
    if(sb){chk(await sb.rpc('avisar',{p_restaurante:R.id,p_mesa:m,p_tipo:tipo,...(cod?{p_codigo:cod}:{})}));return}
    const all=lget('avisos'),k=m+'-'+tipo;if(!all[k]||all[k].atendido)all[k]={mesa:m,tipo,creado:Date.now(),atendido:false};lset('avisos',all);emit('avisos')}
  async function attend(m,tipo){await ready;
    if(sb){chk(await sb.from('avisos').update({atendido:true}).eq('restaurante_id',R.id).eq('mesa',m).eq('tipo',tipo));return}
    const all=lget('avisos'),k=m+'-'+tipo;if(all[k])all[k].atendido=true;lset('avisos',all);emit('avisos')}
  const callRows=async()=>chk(await sb.from('avisos').select('mesa,tipo,creado,atendido').eq('restaurante_id',R.id).limit(600));
  function sbWatch(c,cb,onErr){let t=0,live=true;
    const pull=()=>(c==='avisos'?callRows():sbRows(c)).then(r=>{if(live)cb(r)},e=>{if(live&&onErr)onErr(e)});
    const ch=sb.channel('t-'+c+'-'+uid()).on('postgres_changes',{event:'*',schema:'public',table:c,filter:`restaurante_id=eq.${R.id}`},()=>{clearTimeout(t);t=setTimeout(pull,250)}).subscribe();
    const poll=setInterval(pull,30000);pull();
    return ()=>{live=false;clearInterval(poll);sb.removeChannel(ch)}}
  async function watch(c,cb,onErr){await ready;
    if(sb)return sbWatch(c,cb,onErr);
    (L[c]=L[c]||[]).push(cb);emit(c);return ()=>{L[c]=(L[c]||[]).filter(f=>f!==cb)}}
  // a guest follows only their own orders (the platform never shows them anyone else's)
  async function mine(ids,cb){await ready;
    if(!sb)return watch('pedidos',cb);
    let live=true;const pull=()=>ids.length&&sb.rpc('mis_pedidos',{ids}).then(r=>{if(live&&!r.error)cb(r.data||[])});
    pull();const t=setInterval(pull,8000);return ()=>{live=false;clearInterval(t)}}
  // may the signed-in person run this restaurant's screens? (you, or its staff)
  async function access(){await ready;if(!sb)return true;if(!session)return false;
    if(!acc){const r=await sb.rpc('mi_acceso');acc=r.data||{}}return !!(acc.admin||(acc.restaurantes||[]).includes(R.id))}
  const signIn=async(email,password)=>{await ready;const r=await sb.auth.signInWithPassword({email,password});if(r.error)throw r.error;session=r.data.session;acc=null};
  const signOut=async()=>{await ready;await sb.auth.signOut();session=null;acc=null};
  const onAuth=f=>authL.push(f);
  const clean=async()=>{if(sb&&session)try{await sb.rpc('limpiar')}catch(e){}};
  return {ready,newId,codes,newCode,call,attend,order,serve,close,watch,mine,access,signIn,signOut,onAuth,clean,get mode(){return mode},get session(){return session}};
})();

// ---------- table from the QR (#mesa-7-<secret code>, or just #mesa-7) ----------
// remembered per restaurant, so opening another one's menu in the same tab starts without a table
const SK='igneo:'+window.R.slug+':';
let mesa=null,codigo='';
// this restaurant only takes orders from its tables' QR codes, and this phone hasn't scanned one
const needsQR=()=>Store.mode==='supa'&&!!(window.FEAT||{}).codigo_qr&&!(mesa&&codigo);
const isTable=n=>n>=1&&n<=window.MESAS;
function readTable(){const m=/^#mesa-(\d{1,3})(?:-([a-z0-9]{6,20}))?$/.exec(location.hash);
  if(m){mesa=isTable(+m[1])?+m[1]:null;codigo=mesa&&m[2]||'';
    try{mesa?sessionStorage.setItem(SK+'mesa',mesa):sessionStorage.removeItem(SK+'mesa');sessionStorage.setItem(SK+'codigo',codigo)}catch(e){}}
  else{try{const s=+sessionStorage.getItem(SK+'mesa');if(isTable(s)){mesa=s;codigo=sessionStorage.getItem(SK+'codigo')||''}}catch(e){}}
  const chip=$('#mesaChip');if(chip){chip.hidden=!mesa;paintChip()}}
function paintChip(){const c=$('#mesaChip');if(c)c.textContent=mesa?`${T('Mesa')} ${mesa}`:''}
addEventListener('idioma',paintChip);

// an order's lines are served one by one from the kitchen screen: data.sv_<line> holds when
const served=(o,i)=>+o['sv_'+i]>0;
const allServed=o=>(o.items||[]).every((x,i)=>served(o,i));
const estado=o=>allServed(o)?T('Servido'):(o.items||[]).some((x,i)=>served(o,i))?T('Sirviéndose'):T('Recibido en cocina');
const code=()=>Array.from({length:3},()=>'ACDEFGHJKMNPQRTUVWXY34679'[Math.floor(Math.random()*25)]).join('');
const demoNote=()=>Store.mode!=='local'?'':`<p class="fine">${T('Modo demostración: se guarda solo en este dispositivo. En el servicio real llega al restaurante al instante.')}</p>`;
let mine=[];try{mine=JSON.parse(sessionStorage.getItem(SK+'mine')||'[]')}catch(e){}
let notas=''; // the kitchen notes survive changing quantities (guests write allergies there)
document.addEventListener('input',e=>{if(e.target.id==='onotas')notas=e.target.value});
let orders=[],ordersOn=false;
let ordersStop=null;
function trackOrders(again){if(ordersOn&&!again)return;ordersOn=true;const prev=ordersStop;ordersStop=null;Promise.resolve(prev).then(f=>f&&f());
  ordersStop=Store.mine(mine,rows=>{orders=rows;if($('#sheet').classList.contains('open')&&$('#myOrders'))paintMine()})}

// a dish's chosen options, under its name
const opTxt=op=>(op||[]).length?`<small class="op">${esc(op.join(' · '))}</small>`:'';
const scanTxt=t=>`<p class="mesafix">${T('Escanea el QR de tu mesa')}</p><p class="sub">${t}</p>`;
const sendTxt=()=>T('Enviar a cocina')+(mesa?` · ${T('Mesa')} ${mesa}`:'');
// ---------- customer: the order sheet ----------
function bag(){
  trackOrders();
  const ks=Object.keys(cart);
  IG.sheet(`<h2>${T('Tu pedido')}</h2>
  <div id="myOrders"></div>
  ${ks.length?ks.map(i=>`<div class="line"><div class="nm">${esc(IG.line(i).name)}${opTxt(IG.line(i).op)}</div><div class="q"><button data-q="${esc(i)}" data-n="-1" aria-label="${T('Quitar uno')}">−</button><span style="width:22px;text-align:center">${cart[i]}</span><button data-q="${esc(i)}" data-n="1" aria-label="${T('Añadir uno')}">+</button></div><div class="pr">${eur(IG.line(i).price*cart[i])}</div></div>`).join(''):`<p style="color:var(--mut)">${T('Aún no has añadido nada. Toca + en cualquier plato.')}</p>`}
  <div class="tot"><span>${T('Total')}</span><span>${eur(IG.total())}</span></div>
  ${ks.length&&needsQR()?scanTxt(T('Para enviar el pedido a cocina, abre la carta con la cámara del móvil desde el QR que hay en tu mesa.')):ks.length?`<div class="fm">
    ${mesa?`<div class="mesafix">${T('Mesa')} <b>${mesa}</b></div>`:`<label>${T('Número de mesa')}<input id="omesa" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="${T('Lo pone en tu mesa')}"></label>`}
    <label><span>${T('Notas para cocina')} <i class="opt">${T('(opcional)')}</i></span><textarea id="onotas" rows="2" maxlength="300" placeholder="${T('Sin cebolla, alergias, punto de la carne…')}">${esc(notas)}</textarea></label>
  </div>
  <button class="cta" id="osend">${sendTxt()}</button>${demoNote()}`:''}`);
  paintMine();
}
// an order comes back in Spanish: show it in the guest's words
const dishName=(es,id)=>{const d=byId[id]||IG.all.find(d=>d.es===es);return d&&d.name||es};
function mineName(i){const d=byId[i.id],o=d?(d.variantes||[]).flatMap(g=>g.opciones||[]):[],op=(i.op||[]).map(n=>(o.find(x=>x.es===n)||{nombre:n}).nombre);
  return dishName(i.name,i.id)+(op.length?` (${op.join(', ')})`:'')}
function paintMine(){const box=$('#myOrders');if(!box)return;
  const rows=orders.filter(o=>mine.includes(o.id)&&o.estado!=='entregado');
  box.innerHTML=rows.map(o=>`<div class="mine ${allServed(o)?'listo':(o.items||[]).some((x,i)=>served(o,i))?'preparando':'nuevo'}"><div><b>${T('Pedido')} #${esc(o.codigo)}</b> · ${T('Mesa')} ${esc(o.mesa)}<br><span>${(o.items||[]).map((i,k)=>`<s${served(o,k)?' class="sv"':''}>${esc(i.qty)}× ${esc(mineName(i))}</s>`).join(', ')}</span></div><em>${esc(estado(o))}</em></div>`).join('')}
const tableMsg=m=>m?T('Revisa el número: las mesas van de la 1 a la {n}',{n:window.MESAS}):T('Escribe tu número de mesa');
let sending=null; // {key,id}: a retry of the same order keeps its id, so it can't be placed twice
async function sendOrder(btn){
  const ks=Object.keys(cart);if(!ks.length)return;
  const m=mesa||parseInt(($('#omesa')||{}).value,10);
  if(!isTable(m)){IG.toast(tableMsg(m));$('#omesa')&&$('#omesa').focus();return}
  btn.disabled=true;btn.textContent=T('Enviando…');
  const o={mesa:m,items:ks.map(k=>{const l=IG.line(k);return {id:l.id,ids:l.ids,name:l.es,qty:cart[k],price:l.price,...(l.op.length?{op:l.opEs}:{})}}),total:Math.round(IG.total()*100)/100,
    notas:(($('#onotas')||{}).value||'').trim().slice(0,300)};
  if(Store.mode==='supa'&&mesa&&codigo)o.codigoQR=codigo;
  const key=JSON.stringify([m,o.items.map(i=>[i.id,i.ids,i.qty]),o.notas]);
  if(!sending||sending.key!==key)sending={key,id:Store.newId()};
  try{const r=await Store.order(sending.id,o);sending=null;notas='';mine.push(r.id);try{sessionStorage.setItem(SK+'mine',JSON.stringify(mine))}catch(e){}
    ks.forEach(k=>delete cart[k]);$('#cnt').textContent='';
    IG.sheet(`<h2>${T('¡Pedido enviado!')}</h2><p class="ok">${T('Pedido')} <b>#${esc(r.codigo)}</b> · ${T('Mesa')} ${esc(r.mesa)} · <b>${eur(+r.total)}</b>. ${T('La cocina ya lo tiene.')}</p>${Math.abs(r.total-o.total)>.004?`<p class="fine">${T('El precio de algún plato ha cambiado desde que abriste la carta. Este es el total correcto.')}</p>`:''}<div id="myOrders"></div><button class="cta ghost" id="okclose">${T('Seguir viendo la carta')}</button>${demoNote()}`);
    trackOrders(true);paintMine();
  }catch(e){btn.disabled=false;btn.textContent=sendTxt();
    // P0001: the server explains why (sold out, too many orders…)
    let p=$('#oerr');if(!p){p=document.createElement('p');p.id='oerr';p.className='oerr';p.setAttribute('role','alert');btn.before(p)}
    p.textContent=e.code==='P0001'?Idioma.server(e.message,n=>dishName(n)):T('No se ha podido enviar. Comprueba la conexión e inténtalo otra vez.')}
}

// ---------- customer: call the waiter, ask for the bill (each one optional per restaurant) ----------
const CALLS={camarero:['llamar_camarero','Llamar al camarero','Llama al camarero'],cuenta:['pedir_cuenta','Pedir la cuenta','Pide la cuenta']};
const called={}; // when this phone last sent each call: the button rests for a minute
function callSheet(){
  const on=Object.entries(CALLS).filter(([k,c])=>(window.FEAT||{})[c[0]]);
  IG.sheet(`<h2>${T('Avisar al personal')}</h2>${needsQR()?scanTxt(T('Para avisar, abre la carta con la cámara del móvil desde el QR que hay en tu mesa.')):
  `<div class="fm">${mesa?`<div class="mesafix">${T('Mesa')} <b>${mesa}</b></div>`:`<label>${T('Número de mesa')}<input id="cmesa" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="${T('Lo pone en tu mesa')}"></label>`}</div>
  ${on.map(([k,c])=>Date.now()-(called[k]||0)<60000?`<p class="sent">✓ ${k==='cuenta'?T('Cuenta pedida. Ahora van a tu mesa.'):T('Camarero avisado. Ahora van a tu mesa.')}</p>`:`<button class="cta call" data-call="${k}">${T(c[1])}</button>`).join('')}`}<p class="oerr" id="cerr" role="alert"></p>`)}
async function sendCall(btn){const k=btn.dataset.call,m=mesa||parseInt(($('#cmesa')||{}).value,10);
  if(!isTable(m)){$('#cerr').textContent=tableMsg(m);return}
  btn.disabled=true;
  try{await Store.call(m,k,mesa&&codigo);called[k]=Date.now();if(btn.isConnected)callSheet()}
  catch(e){btn.disabled=false;const p=$('#cerr');if(p)p.textContent=e.code==='P0001'?Idioma.server(e.message):T('No se ha podido avisar. Comprueba la conexión e inténtalo otra vez.')}}

document.addEventListener('click',e=>{
  if(e.target.closest('#call')){callSheet();return}
  const cb=e.target.closest('[data-call]');if(cb){sendCall(cb);return}
  if(e.target.closest('#osend')){sendOrder(e.target.closest('#osend'));return}
  if(e.target.closest('#okclose')){IG.unsheet();return}
});

// ---------- staff screens ----------
const staff=document.createElement('div');staff.id='staff';staff.hidden=true;document.body.appendChild(staff);
let view=null,stop=[],tickT=0,alerts=false,seen=null,ac=null;
const mins=t=>Math.max(0,Math.floor((Date.now()-t)/60000));
function beep(){if(!alerts)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();[0,.18].forEach((d,k)=>{const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=k?1320:880;g.gain.setValueAtTime(.0001,ac.currentTime+d);g.gain.exponentialRampToValueAtTime(.4,ac.currentTime+d+.02);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+d+.25);o.connect(g).connect(ac.destination);o.start(ac.currentTime+d);o.stop(ac.currentTime+d+.3)})}catch(e){}}
function shell(title,active){
  const badge=Store.mode!=='local'?'<span class="live">● En directo</span>':'<span class="demo">Demo: solo este dispositivo</span>';
  return `<div class="st-top"><div class="logo">${LOGO()}</div><h1>${title}</h1>${badge}<span class="sp"></span>
  <nav class="st-nav"><a href="#cocina" class="${active==='cocina'?'on':''}">Cocina</a><a href="#mesas" class="${active==='mesas'?'on':''}">Mesas</a><a href="#carta">Ver carta</a>${Store.session?'<button class="pill" id="logout">Salir</button>':''}</nav></div>`}
function kitchen(){
  staff.innerHTML=shell('Cocina','cocina')+`<div class="st-bar"><button class="pill" id="alerts">${alerts?'Avisos activados':'Activar avisos sonoros'}</button><span class="hint">Toca un plato cuando salga. Cuando todo esté servido, la mesa desaparece sola.</span><span class="clock" id="clock"></span></div><div class="calls" id="calls"></div><div class="kds" id="kds"><p class="empty">Cargando pedidos…</p></div>`;
  const T=setTimeout(()=>{const k=$('#kds');if(k&&/Cargando/.test(k.textContent))k.innerHTML='<p class="empty">No se pueden cargar los pedidos todavía.</p>'},10000);
  Store.watch('pedidos',rows=>{clearTimeout(T);
    const ids=new Set(rows.map(r=>r.id));if(seen){rows.forEach(r=>{if(!seen.has(r.id)&&r.estado!=='entregado')beep()})}seen=ids;
    paintKds(rows)},e=>{clearTimeout(T);$('#kds').innerHTML='<p class="empty">Los pedidos no están disponibles en esta vista.</p>'}).then(u=>u&&stop.push(u));
  let seenC=null;
  Store.watch('avisos',rows=>{callRows=rows.filter(a=>!a.atendido&&Date.now()-a.creado<12*60*MIN).sort((a,b)=>a.creado-b.creado);
    const ids=new Set(callRows.map(callId));if(seenC&&[...ids].some(i=>!seenC.has(i)))beep();seenC=ids;paintCalls()},()=>{}).then(u=>u&&stop.push(u));
  tickT=setInterval(()=>{const c=$('#clock');if(c)c.textContent=new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});document.querySelectorAll('[data-since]').forEach(el=>{const m=mins(+el.dataset.since);el.textContent=m?`${m} min`:'ahora';el.classList.toggle('late',m>=20)});
    document.querySelectorAll('.rd.fresh').forEach(el=>{if(Date.now()-(+el.dataset.at)>FRESH)el.classList.remove('fresh')})},1000);
}
// calls from the tables, above the orders: one tap when someone goes
let callRows=[];const callId=a=>a.mesa+'-'+a.tipo+'-'+a.creado;
function paintCalls(){const c=$('#calls');if(!c)return;
  c.innerHTML=callRows.map(a=>`<div class="callrow ${esc(a.tipo)}"><b>Mesa ${esc(a.mesa)}</b><span>${CALLS[a.tipo]?CALLS[a.tipo][2]:''}</span><em class="since" data-since="${+a.creado}">${mins(a.creado)?mins(a.creado)+' min':'ahora'}</em><button class="pill" data-attend="${esc(a.mesa)}:${esc(a.tipo)}">Atendido</button></div>`).join('')}
// ---- the kitchen works by table: every phone at a table sends its own order, and the
// screen adds them up. Orders that arrive within a few minutes of each other (and before
// anything has been served) form one round; later ones show apart as "Más pedido".
const MIN=60000,ROUND=5*MIN,FRESH=3*MIN,SAME_GUESTS=30*MIN,DONE_MS=4000;
const hhmm=t=>new Date(+t).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
const lineQty=it=>Math.max(1,+it.qty||1);
const firstServed=orders=>Math.min(...orders.flatMap(o=>(o.items||[]).map((x,i)=>+o['sv_'+i]||Infinity)));
function tables(rows){
  const pend=rows.filter(o=>o.estado!=='entregado'&&o.estado!=='cancelado'&&Date.now()-(+o.creado||0)<12*60*MIN),by={};
  pend.forEach(o=>(by[o.mesa]=by[o.mesa]||[]).push(o));
  return Object.entries(by).map(([mesa,list])=>{
    list.sort((a,b)=>a.creado-b.creado);const rounds=[];
    list.forEach(o=>{const r=rounds[rounds.length-1];
      if(r&&o.creado-r.start<=ROUND&&!(firstServed(r.orders)<o.creado))r.orders.push(o);else rounds.push({start:+o.creado,orders:[o]})});
    // the same guests already had a round served and cleared: this is more of theirs, too
    const before=rows.some(x=>String(x.mesa)===mesa&&x.estado==='entregado'&&+x.entregado&&rounds[0].start-x.entregado<SAME_GUESTS&&+x.creado<rounds[0].start);
    rounds.forEach((r,k)=>{r.more=k>0||before;const L={};
      r.orders.forEach(o=>(o.items||[]).forEach((it,i)=>{const key=(it.id||'')+'|'+it.name+'|'+(it.op||[]).join('|');const l=L[key]=L[key]||{name:it.name,op:it.op,qty:0,done:0,parts:[]};
        l.qty+=lineQty(it);if(served(o,i))l.done+=lineQty(it);l.parts.push(o.id+':'+i)}));
      r.lines=Object.values(L);r.left=r.lines.filter(l=>l.done<l.qty).length;r.notes=r.orders.filter(o=>o.notas).map(o=>o.notas)});
    return {mesa,rounds,orders:list,start:rounds[0].start,done:rounds.every(r=>!r.left)}}).sort((a,b)=>a.start-b.start)}
let kdsRows=[];const doneAt={},closeT={};
function paintKds(rows){kdsRows=rows;const k=$('#kds');if(!k)return;
  const ts=tables(rows),now=Date.now();
  // a table with everything served fades out, then its orders are closed
  ts.forEach(t=>{if(t.done){if(!doneAt[t.mesa])doneAt[t.mesa]=now;if(!closeT[t.mesa])closeT[t.mesa]=setTimeout(()=>closeTable(t.mesa),Math.max(0,DONE_MS-(now-doneAt[t.mesa])))}
    else{clearTimeout(closeT[t.mesa]);delete closeT[t.mesa];delete doneAt[t.mesa]}});
  Object.keys(doneAt).forEach(m=>{if(!ts.some(t=>t.mesa===m)){clearTimeout(closeT[m]);delete closeT[m];delete doneAt[m]}});
  k.innerHTML=ts.length?ts.map(t=>`<article class="tb${t.done?' done':''}"${t.done?` style="animation-delay:-${now-doneAt[t.mesa]}ms"`:''}>
    <header><b>Mesa ${esc(t.mesa)}</b><span class="since" data-since="${t.start}">${mins(t.start)?mins(t.start)+' min':'ahora'}</span></header>
    <div class="cd">${t.orders.length} ${t.orders.length===1?'pedido':'pedidos'} · desde las ${hhmm(t.start)}</div>
    ${t.rounds.map(r=>!r.left&&!t.done?`<div class="rd ok"><h3>${r.more?'Más pedido':'Pedido'} · ${hhmm(r.start)}</h3><span>Servido ✓</span></div>`:
      `<section class="rd${r.more?' more':''}${now-r.orders[r.orders.length-1].creado<FRESH&&!t.done?' fresh':''}" data-at="${+r.orders[r.orders.length-1].creado}">
      <h3>${r.more?'Más pedido':'Pedido'} · ${hhmm(r.start)}${r.orders.length>1?` · ${r.orders.length} móviles`:''}<i>Nuevo</i></h3>
      <ul>${r.lines.map(l=>`<li><button class="ln${l.done>=l.qty?' sv':''}" data-ln="${esc(l.parts.join(','))}"><span class="bx" aria-hidden="true"></span><b>${l.qty}×</b><span class="nm">${esc(l.name)}${opTxt(l.op)}</span>${l.done&&l.done<l.qty?`<em>${l.done} de ${l.qty}</em>`:''}</button></li>`).join('')}</ul>
      ${r.notes.map(n=>`<p class="nt">${esc(n)}</p>`).join('')}</section>`).join('')}
    ${t.done?`<div class="fin"><span>✓ Mesa servida</span><button class="pill" data-undo="${esc(t.mesa)}">Deshacer</button></div>`:`<button class="allsv" data-all="${esc(t.mesa)}">Todo servido</button>`}
  </article>`).join(''):'<p class="none">No hay mesas esperando. Los pedidos aparecen aquí en cuanto los envían.</p>';
  document.querySelectorAll('.st-top .demo,.st-top .live').forEach(b=>b.outerHTML=Store.mode!=='local'?'<span class="live">● En directo</span>':'<span class="demo">Demo: solo este dispositivo</span>');
}
// mark lines served or not: shown at once, then saved in one go
function serve(parts,on){const marks={},now=Date.now();
  parts.forEach(p=>{const [id,i]=p.split(':');(marks[id]=marks[id]||[]).push(+i);const o=kdsRows.find(x=>x.id===id);if(o)o['sv_'+i]=on?+o['sv_'+i]||now:0});
  paintKds(kdsRows);
  return Store.serve(marks,on).catch(()=>IG.toast('No se ha podido guardar. Revisa la conexión.'))}
function closeTable(mesa){delete closeT[mesa];const t=tables(kdsRows).find(x=>x.mesa===mesa);if(!t||!t.done)return;
  const now=Date.now();t.orders.forEach(o=>Object.assign(o,{estado:'entregado',entregado:now}));delete doneAt[mesa];paintKds(kdsRows);
  Store.close(t.orders.map(o=>o.id)).catch(()=>IG.toast('No se ha podido cerrar la mesa. Revisa la conexión.'))}
function tableQR(){
  staff.innerHTML=shell('Mesas','mesas')+`<section class="qrs"><h2>QR de las mesas</h2><p class="sub">Cada mesa tiene su QR. Al escanearlo, la carta ya sabe en qué mesa está el cliente y su pedido llega a cocina con ese número.</p>
  <div class="row"><label class="inl">Número de mesas <input id="nmesas" type="number" min="1" max="${window.MESAS}" value="${window.MESAS}"></label><button class="pill" id="qprint">Imprimir</button></div><p class="sub">¿Hay más mesas? Cambia el número en el panel, en «Funciones y mesas»: solo se puede pedir desde las que estén ahí.</p>${Store.mode==='supa'?`<p class="sub" id="qcod">${(window.FEAT||{}).codigo_qr?'Cada QR lleva un código secreto y solo se puede pedir escaneándolo.':'Estos QR ya llevan un código secreto, pero <b>todavía no se exige</b>. Cuando estén puestos en las mesas, actívalo en el panel, en «Funciones y mesas».'}</p>`:''}<div class="qgrid" id="qgrid"><p class="empty">Generando códigos…</p></div></section>`;
  $('#nmesas').addEventListener('input',qr);qrCodes=null;
  Store.codes().then(c=>{qrCodes=c||{};qr()},()=>{const g=$('#qgrid');if(g)g.innerHTML='<p class="empty">No se han podido cargar los códigos de las mesas. Revisa la conexión y recarga la página.</p>'});
}
let qrLib=null,qrCodes=null;
const tableURL=n=>`${SHARE}#mesa-${n}${qrCodes[n]?'-'+qrCodes[n]:''}`;
function qr(){const g=$('#qgrid');if(!g||!qrCodes)return;const n=Math.max(1,Math.min(window.MESAS,parseInt($('#nmesas').value,10)||1));
  const draw=()=>{g.innerHTML=Array.from({length:n},(_,i)=>{const q=qrcode(0,'M');q.addData(tableURL(i+1));q.make();return `<figure data-url="${esc(tableURL(i+1))}">${q.createSvgTag({cellSize:4,margin:2,scalable:true})}<figcaption>Mesa ${i+1}</figcaption>${qrCodes[i+1]?`<button class="newcode" data-newcode="${i+1}">Cambiar código</button>`:''}</figure>`}).join('')};
  if(window.qrcode)return draw();
  if(!qrLib){qrLib=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
  g.innerHTML='<p class="empty">Generando códigos…</p>';qrLib.then(draw,()=>{g.innerHTML='<p class="empty">No se han podido generar los QR (hace falta conexión).</p>'})}

staff.addEventListener('click',e=>{
  if(e.target.closest('#alerts')){alerts=true;beep();e.target.closest('#alerts').textContent='Avisos activados';return}
  if(e.target.closest('#qprint')){window.print();return}
  const at=e.target.closest('[data-attend]');if(at){const [m,tipo]=at.dataset.attend.split(':');
    callRows=callRows.filter(a=>!(String(a.mesa)===m&&a.tipo===tipo));paintCalls();
    Store.attend(+m,tipo).catch(()=>IG.toast('No se ha podido guardar. Revisa la conexión.'));return}
  const nc=e.target.closest('[data-newcode]');if(nc){const m=+nc.dataset.newcode;
    if(!confirm(`¿Cambiar el código de la mesa ${m}? El QR que tiene ahora dejará de servir y tendrás que imprimir el nuevo.`))return;
    nc.disabled=true;Store.newCode(m).then(c=>{qrCodes[m]=c;qr();IG.toast(`Mesa ${m}: imprime el QR nuevo`)},()=>{nc.disabled=false;IG.toast('No se ha podido cambiar. Revisa la conexión.')});return}
  const l=e.target.closest('[data-ln]');if(l){serve(l.dataset.ln.split(','),!l.classList.contains('sv'));return}
  const a=e.target.closest('[data-all]');if(a){const t=tables(kdsRows).find(x=>x.mesa===a.dataset.all);
    if(t)serve(t.orders.flatMap(o=>(o.items||[]).map((x,i)=>served(o,i)?null:o.id+':'+i)).filter(Boolean),true);return}
  // undo: the last thing marked at that table comes back
  const u=e.target.closest('[data-undo]');if(u){const t=tables(kdsRows).find(x=>x.mesa===u.dataset.undo);if(!t)return;
    const parts=t.orders.flatMap(o=>(o.items||[]).map((x,i)=>[o.id+':'+i,+o['sv_'+i]||0]));const last=Math.max(...parts.map(p=>p[1]));
    serve(parts.filter(p=>p[1]===last).map(p=>p[0]),false)}
});

function route(){
  readTable();
  const h=location.hash.slice(1);if(h==='reservas'){location.replace('#mesas');return}
  const v=h==='cocina'||h==='mesas'?h:null;
  if(v===view)return;view=v;stop.forEach(f=>{try{f()}catch(e){}});stop=[];clearInterval(tickT);seen=null;
  const cov=document.getElementById('cover');
  document.body.classList.toggle('staffmode',!!v);staff.hidden=!v;
  if(v){IG.unsheet&&IG.unsheet();if(cov)cov.style.display='none';document.body.style.overflow='';Store.ready.then(()=>{if(view!==v)return;open(v)})}
}
// with Supabase the staff screens ask for the restaurant's email and password first
async function open(v){
  if(Store.mode==='supa'&&!Store.session)return login(v);
  if(!(await Store.access())){if(view!==v)return;staff.innerHTML=`<div class="lg"><div class="logo">${LOGO()}</div><h1>Sin acceso</h1><p class="sub">Tu usuario no tiene acceso a ${Brand.esc(RNAME())}. Si crees que es un error, avisa al administrador.</p><button class="pill" id="logout">Salir y entrar con otro usuario</button><a class="pill" href="#carta">Volver a la carta</a></div>`;return}
  if(view!==v)return;Store.clean();v==='cocina'?kitchen():tableQR()}
function login(v){
  staff.innerHTML=`<div class="lg"><div class="logo">${LOGO()}</div><h1>Acceso del personal</h1><p class="sub">Cocina y mesas de ${Brand.esc(RNAME())}.</p>
  <form id="lgf" class="fm"><label>Email<input id="lge" type="email" autocomplete="username" required></label>
  <label>Contraseña<input id="lgp" type="password" autocomplete="current-password" required></label>
  <button class="cta" type="submit" id="lgb">Entrar</button><p class="lgerr" id="lgerr" role="alert"></p></form>
  <a class="pill" href="#carta">Volver a la carta</a></div>`;
  $('#lgf').addEventListener('submit',async e=>{e.preventDefault();const b=$('#lgb');b.disabled=true;b.textContent='Entrando…';$('#lgerr').textContent='';
    try{await Store.signIn($('#lge').value.trim(),$('#lgp').value);if(view===v)open(v)}
    catch(err){b.disabled=false;b.textContent='Entrar';$('#lgerr').textContent=/invalid/i.test(err.message||'')?'Email o contraseña incorrectos.':'No se ha podido entrar. Revisa la conexión.'}});
  $('#lge').focus();
}
staff.addEventListener('click',e=>{if(e.target.closest('#logout'))Store.signOut()});
Store.onAuth(s=>{if(!s&&view){stop.forEach(f=>{try{f()}catch(e){}});stop=[];clearInterval(tickT);login(view)}});
addEventListener('hashchange',route);route();
window.Ops={bag,Store};
})();
