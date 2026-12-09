/* Orders to the kitchen, table reservations and the two staff screens
   (#cocina and #reservas). Data goes to the artifact's database when this
   viewer may write it, otherwise it stays on this device (demo mode). */
(()=>{
const IG=window.IG;if(!IG)return;
const {esc,eur,byId,cart}=IG;
const $=s=>document.querySelector(s);
const SHARE=window.QR_BASE||location.href.split('#')[0];
const RNAME=()=>((window.R.ajustes||{}).marca||{}).nombre||window.R.nombre;
const LOGO=()=>Brand.logoHTML(window.R.ajustes,window.R.nombre);

// ---------- store ----------
const Store=(()=>{
  // the restaurant's orders and bookings live on the platform (Supabase);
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
  async function add(c,data){await ready;const id=uid();
    if(sb){chk(await sb.from(c).insert({id,restaurante_id:R.id,data,creado:data.creado||Date.now()}));return id}
    const o=lget(c);o[id]=data;lset(c,o);emit(c);return id}
  async function update(c,id,patch){await ready;
    if(sb){const cur=chk(await sb.from(c).select('data').eq('id',id).single());chk(await sb.from(c).update({data:{...cur.data,...patch}}).eq('id',id));return}
    const o=lget(c);if(o[id]){Object.assign(o[id],patch);lset(c,o);emit(c)}}
  function sbWatch(c,cb,onErr){let t=0,live=true;
    const pull=()=>sbRows(c).then(r=>{if(live)cb(r)},e=>{if(live&&onErr)onErr(e)});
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
  return {ready,add,update,watch,mine,access,signIn,signOut,onAuth,clean,get mode(){return mode},get session(){return session}};
})();

// ---------- table from the QR (#mesa-7) ----------
let mesa=null;
function readTable(){const m=/^#mesa-(\d{1,3})$/.exec(location.hash);
  if(m){mesa=+m[1];try{sessionStorage.setItem('igneo:mesa',mesa)}catch(e){}}
  else{try{const s=sessionStorage.getItem('igneo:mesa');if(s)mesa=+s}catch(e){}}
  const chip=$('#mesaChip');if(chip){chip.hidden=!mesa;chip.textContent=mesa?`Mesa ${mesa}`:''}}

const ESTADO={nuevo:'Recibido',preparando:'En preparación',listo:'¡Listo! Ya sale',entregado:'Entregado'};
const code=()=>Array.from({length:3},()=>'ACDEFGHJKMNPQRTUVWXY34679'[Math.floor(Math.random()*25)]).join('');
const demoNote=()=>Store.mode!=='local'?'':'<p class="fine">Modo demostración: se guarda solo en este dispositivo. En el servicio real llega al restaurante al instante.</p>';
let mine=[];try{mine=JSON.parse(sessionStorage.getItem('igneo:mine')||'[]')}catch(e){}
let orders=[],ordersOn=false;
let ordersStop=null;
function trackOrders(again){if(ordersOn&&!again)return;ordersOn=true;const prev=ordersStop;ordersStop=null;Promise.resolve(prev).then(f=>f&&f());
  ordersStop=Store.mine(mine,rows=>{orders=rows;if($('#sheet').classList.contains('open')&&$('#myOrders'))paintMine()})}

// ---------- customer: the order sheet ----------
function bag(){
  trackOrders();
  const ks=Object.keys(cart);
  IG.sheet(`<h2>Tu pedido</h2>
  <div id="myOrders"></div>
  ${ks.length?ks.map(i=>`<div class="line"><div class="nm">${esc(byId[i].name)}</div><div class="q"><button data-q="${i}" data-n="-1" aria-label="Quitar uno">−</button><span style="width:22px;text-align:center">${cart[i]}</span><button data-q="${i}" data-n="1" aria-label="Añadir uno">+</button></div><div class="pr">${eur(byId[i].price*cart[i])}</div></div>`).join(''):'<p style="color:var(--mut)">Aún no has añadido nada. Toca + en cualquier plato.</p>'}
  <div class="tot"><span>Total</span><span>${eur(IG.total())}</span></div>
  ${ks.length?`<div class="fm">
    ${mesa?`<div class="mesafix">Mesa <b>${mesa}</b></div>`:`<label>Número de mesa<input id="omesa" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="Lo pone en tu mesa"></label>`}
    <label><span>Notas para cocina <i class="opt">(opcional)</i></span><textarea id="onotas" rows="2" maxlength="300" placeholder="Sin cebolla, alergias, punto de la carne…"></textarea></label>
  </div>
  <button class="cta" id="osend">Enviar a cocina${mesa?` · Mesa ${mesa}`:''}</button>${demoNote()}`:''}`);
  paintMine();
}
function paintMine(){const box=$('#myOrders');if(!box)return;
  const rows=orders.filter(o=>mine.includes(o.id)&&o.estado!=='entregado');
  box.innerHTML=rows.map(o=>`<div class="mine ${esc(o.estado)}"><div><b>Pedido #${esc(o.codigo)}</b> · Mesa ${esc(o.mesa)}<br><span>${esc((o.items||[]).map(i=>`${i.qty}× ${i.name}`).join(', '))}</span></div><em>${esc(ESTADO[o.estado]||o.estado)}</em></div>`).join('')}
async function sendOrder(btn){
  const ks=Object.keys(cart);if(!ks.length)return;
  const m=mesa||parseInt(($('#omesa')||{}).value,10);
  if(!m||m<1||m>300){IG.toast('Escribe tu número de mesa');$('#omesa')&&$('#omesa').focus();return}
  btn.disabled=true;btn.textContent='Enviando…';
  const o={mesa:m,codigo:code(),items:ks.map(i=>({id:i,name:byId[i].name,qty:cart[i],price:byId[i].price})),total:Math.round(IG.total()*100)/100,
    notas:(($('#onotas')||{}).value||'').trim().slice(0,300),estado:'nuevo',creado:Date.now()};
  try{const id=await Store.add('pedidos',o);mine.push(id);try{sessionStorage.setItem('igneo:mine',JSON.stringify(mine))}catch(e){}
    ks.forEach(k=>delete cart[k]);IG.count&&($('#cnt').textContent='');
    IG.sheet(`<h2>¡Pedido enviado!</h2><p class="ok">Pedido <b>#${esc(o.codigo)}</b> · Mesa ${m}. La cocina ya lo tiene.</p><div id="myOrders"></div><button class="cta ghost" id="okclose">Seguir viendo la carta</button>${demoNote()}`);
    trackOrders(true);paintMine();
  }catch(e){btn.disabled=false;btn.textContent='Enviar a cocina';IG.toast('No se ha podido enviar. Inténtalo otra vez.')}
}

// ---------- customer: reserve a table ----------
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const HORAS_=()=>((window.RES||{}).horas||[]).filter(h=>/^\d\d:\d\d$/.test(h)).sort();
function book(){
  IG.sheet(`<h2>Reservar mesa</h2><p class="sub">Elige día y hora. Te confirmamos por WhatsApp.</p>
  <form class="fm" id="bform" novalidate>
    <div class="two"><label>Día<input type="date" id="bdate" min="${today()}" value="${today()}" required></label>
    <label>Hora<select id="bhour">${HORAS_().map(h=>`<option>${h}</option>`).join('')}</select></label></div>
    <label>Personas<select id="bpax">${Array.from({length:Math.max(1,Math.min(50,+(window.RES||{}).max||12))},(_,i)=>`<option ${i===1?'selected':''}>${i+1}</option>`).join('')}</select></label>
    <label>Nombre<input id="bname" autocomplete="name" maxlength="60" required></label>
    <label>Teléfono (WhatsApp)<input id="bphone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="600 000 000" required></label>
    <label><span>Comentario <i class="opt">(opcional)</i></span><textarea id="bnotes" rows="2" maxlength="300" placeholder="Terraza, trona, celebración…"></textarea></label>
    <button class="cta" id="bsend" type="submit">Solicitar reserva</button>
    <details class="pinfo"><summary>Usamos tu teléfono solo para confirmar esta reserva. <u>Protección de datos</u></summary>
    <p><b>Responsable:</b> ${IG.esc((window.LEGAL||{}).titular||'')}. <b>Finalidad:</b> gestionar tu reserva y confirmarla por teléfono o WhatsApp. <b>Base legal:</b> tu solicitud de reserva. <b>Derechos:</b> acceso, rectificación, supresión y demás, escribiendo a ${IG.esc((window.LEGAL||{}).email||'')}. Más información en «Privacidad», al pie de la carta.</p></details>${demoNote()}
  </form>`);
  const hours=()=>{const d=$('#bdate').value,now=new Date(),cut=now.getHours()*60+now.getMinutes()+30;
    const ok=HORAS_().filter(h=>d>today()||(+h.slice(0,2)*60+ +h.slice(3))>cut);const sel=$('#bhour'),prev=sel.value;
    sel.innerHTML=ok.length?ok.map(h=>`<option ${h===prev?'selected':''}>${h}</option>`).join(''):'<option value="">Hoy ya no quedan horas</option>'};
  hours();$('#bdate').addEventListener('change',hours);
  $('#bform').addEventListener('submit',async e=>{e.preventDefault();
    if(!$('#bhour').value){IG.toast('Elige otro día');return}
    const r={fecha:$('#bdate').value,hora:$('#bhour').value,personas:+$('#bpax').value,nombre:$('#bname').value.trim(),telefono:$('#bphone').value.trim(),notas:$('#bnotes').value.trim(),estado:'pendiente',creado:Date.now()};
    const digits=r.telefono.replace(/\D/g,'');
    if(!r.fecha||r.fecha<today()){IG.toast('Elige un día a partir de hoy');return}
    if(!r.nombre){IG.toast('Escribe tu nombre');$('#bname').focus();return}
    if(digits.length<9){IG.toast('Revisa el teléfono');$('#bphone').focus();return}
    const b=$('#bsend');b.disabled=true;b.textContent='Enviando…';
    try{await Store.add('reservas',r);
      const d=new Date(r.fecha+'T12:00');const dia=d.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});
      IG.sheet(`<h2>¡Solicitud enviada!</h2><p class="ok">${esc(r.nombre)}, mesa para <b>${r.personas}</b> el <b>${esc(dia)}</b> a las <b>${esc(r.hora)}</b>.</p><p class="sub">El restaurante te confirmará por WhatsApp en breve.</p><button class="cta ghost" id="okclose">Volver a la carta</button>${demoNote()}`);
    }catch(err){b.disabled=false;b.textContent='Solicitar reserva';IG.toast('No se ha podido enviar. Inténtalo otra vez.')}
  });
}

document.addEventListener('click',e=>{
  if(e.target.closest('#osend')){sendOrder(e.target.closest('#osend'));return}
  if(e.target.closest('#okclose')){IG.unsheet();return}
  if(e.target.closest('[data-book]')){e.preventDefault();const lift=document.getElementById('go');const cov=document.getElementById('cover');
    if(cov&&getComputedStyle(cov).display!=='none'&&!cov.classList.contains('up')&&lift){lift.click();setTimeout(book,650)}else book()}
});

// ---------- staff screens ----------
const staff=document.createElement('div');staff.id='staff';staff.hidden=true;document.body.appendChild(staff);
let view=null,stop=[],tickT=0,alerts=false,seen=null,ac=null;
const mins=t=>Math.max(0,Math.floor((Date.now()-t)/60000));
function beep(){if(!alerts)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();[0,.18].forEach((d,k)=>{const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=k?1320:880;g.gain.setValueAtTime(.0001,ac.currentTime+d);g.gain.exponentialRampToValueAtTime(.4,ac.currentTime+d+.02);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+d+.25);o.connect(g).connect(ac.destination);o.start(ac.currentTime+d);o.stop(ac.currentTime+d+.3)})}catch(e){}}
function shell(title,active){
  const badge=Store.mode!=='local'?'<span class="live">● En directo</span>':'<span class="demo">Demo: solo este dispositivo</span>';
  return `<div class="st-top"><div class="logo">${LOGO()}</div><h1>${title}</h1>${badge}<span class="sp"></span>
  <nav class="st-nav"><a href="#cocina" class="${active==='cocina'?'on':''}">Cocina</a><a href="#reservas" class="${active==='reservas'?'on':''}">Reservas</a><a href="#carta">Ver carta</a>${Store.session?'<button class="pill" id="logout">Salir</button>':''}</nav></div>`}
function kitchen(){
  staff.innerHTML=shell('Cocina','cocina')+`<div class="st-bar"><button class="pill" id="alerts">${alerts?'Avisos activados':'Activar avisos sonoros'}</button><span class="clock" id="clock"></span></div><div class="kds" id="kds"><p class="empty">Cargando pedidos…</p></div>`;
  const T=setTimeout(()=>{const k=$('#kds');if(k&&/Cargando/.test(k.textContent))k.innerHTML='<p class="empty">No se pueden cargar los pedidos todavía.</p>'},10000);
  Store.watch('pedidos',rows=>{clearTimeout(T);
    const ids=new Set(rows.map(r=>r.id));if(seen){rows.forEach(r=>{if(!seen.has(r.id)&&r.estado==='nuevo')beep()})}seen=ids;
    paintKds(rows)},e=>{clearTimeout(T);$('#kds').innerHTML='<p class="empty">Los pedidos no están disponibles en esta vista.</p>'}).then(u=>u&&stop.push(u));
  tickT=setInterval(()=>{const c=$('#clock');if(c)c.textContent=new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});document.querySelectorAll('[data-since]').forEach(el=>{const m=mins(+el.dataset.since);el.textContent=m?`${m} min`:'ahora';el.classList.toggle('late',m>=15)})},1000);
}
let kdsRows=[];
function paintKds(rows){kdsRows=rows;const k=$('#kds');if(!k)return;
  const col=(est,title,btn,next)=>{const list=rows.filter(r=>r.estado===est).sort((a,b)=>a.creado-b.creado).filter(r=>est!=='listo'||Date.now()-(r.listo||r.creado)<45*60000);
    return `<section class="col ${est}"><h2>${title} <span>${list.length}</span></h2>${list.map(r=>`<article class="tk">
      <header><b>Mesa ${esc(r.mesa)}</b><span class="since" data-since="${+r.creado||0}">${mins(r.creado)?mins(r.creado)+' min':'ahora'}</span></header>
      <div class="cd">#${esc(r.codigo)} · ${new Date(+r.creado).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</div>
      <ul>${(r.items||[]).map(i=>`<li><b>${esc(i.qty)}×</b> ${esc(i.name)}</li>`).join('')}</ul>
      ${r.notas?`<p class="nt">${esc(r.notas)}</p>`:''}
      <button class="go" data-st="${esc(r.id)}" data-to="${next}">${btn}</button></article>`).join('')||'<p class="none">Nada por aquí</p>'}</section>`};
  k.innerHTML=col('nuevo','Nuevos','Empezar','preparando')+col('preparando','En preparación','Marcar listo','listo')+col('listo','Listos para servir','Entregado','entregado');
  document.querySelectorAll('.st-top .demo,.st-top .live').forEach(b=>b.outerHTML=Store.mode!=='local'?'<span class="live">● En directo</span>':'<span class="demo">Demo: solo este dispositivo</span>');
}
function bookings(){
  staff.innerHTML=shell('Reservas','reservas')+`<div class="rs" id="rs"><p class="empty">Cargando reservas…</p></div>
  <section class="qrs"><h2>QR de las mesas</h2><p class="sub">Cada mesa tiene su QR: el pedido llega a cocina con su número. Haz una captura para imprimirlos.</p>
  <label class="inl">Número de mesas <input id="nmesas" type="number" min="1" max="60" value="${Math.max(1,Math.min(60,+(window.RES||{}).mesas||12))}"></label><div class="qgrid" id="qgrid"></div></section>`;
  const T=setTimeout(()=>{const r=$('#rs');if(r&&/Cargando/.test(r.textContent))r.innerHTML='<p class="empty">No se pueden cargar las reservas todavía.</p>'},10000);
  Store.watch('reservas',rows=>{clearTimeout(T);paintRes(rows)},()=>{clearTimeout(T);$('#rs').innerHTML='<p class="empty">Las reservas no están disponibles en esta vista.</p>'}).then(u=>u&&stop.push(u));
  qr();$('#nmesas').addEventListener('input',qr);
}
function waLink(r,ok){let n=String(r.telefono||'').replace(/\D/g,'');if(n.length===9)n='34'+n;
  const d=new Date(r.fecha+'T12:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});
  const msg=ok?`Hola ${r.nombre}, te confirmamos tu reserva en ${RNAME()} para ${r.personas} personas el ${d} a las ${r.hora}. ¡Te esperamos!`:`Hola ${r.nombre}, lo sentimos: no tenemos mesa para ${r.personas} el ${d} a las ${r.hora}. ¿Te viene bien otra hora?`;
  return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`}
let resRows=[];
function paintRes(rows){resRows=rows;const box=$('#rs');if(!box)return;const t=today();
  const up=rows.filter(r=>r.fecha>=t&&r.estado!=='cancelada').sort((a,b)=>(a.fecha+a.hora).localeCompare(b.fecha+b.hora));
  const hoy=up.filter(r=>r.fecha===t);const pax=hoy.reduce((a,r)=>a+(+r.personas||0),0);
  const byDay={};up.forEach(r=>(byDay[r.fecha]=byDay[r.fecha]||[]).push(r));
  box.innerHTML=`<div class="kpi"><div><b>${hoy.length}</b><span>reservas hoy</span></div><div><b>${pax}</b><span>personas hoy</span></div><div><b>${up.filter(r=>r.estado==='pendiente').length}</b><span>por confirmar</span></div></div>`+
  (Object.keys(byDay).length?Object.entries(byDay).map(([f,list])=>`<h3>${esc(new Date(f+'T12:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}))}</h3>`+list.map(r=>`<article class="rv ${esc(r.estado)}">
    <div class="h">${esc(r.hora)}</div><div class="who"><b>${esc(r.nombre)}</b> · ${esc(r.personas)} pers.<br><span>${esc(r.telefono)}</span>${r.notas?`<p>${esc(r.notas)}</p>`:''}</div>
    <div class="acts"><span class="chip">${r.estado==='confirmada'?'Confirmada':'Pendiente'}</span>
    ${r.estado==='pendiente'?`<a class="pill ok" href="${waLink(r,true)}" target="_blank" rel="noopener" data-res="${esc(r.id)}" data-to="confirmada">Confirmar por WhatsApp</a><a class="pill" href="${waLink(r,false)}" target="_blank" rel="noopener" data-res="${esc(r.id)}" data-to="cancelada">No hay mesa</a>`:`<button class="pill" data-res="${esc(r.id)}" data-to="cancelada">Cancelar</button>`}</div></article>`).join('')).join(''):'<p class="empty">Todavía no hay reservas. Pruébalo desde la carta con “Reservar mesa”.</p>');
}
let qrLib=null;
function qr(){const g=$('#qgrid');if(!g)return;const n=Math.max(1,Math.min(60,parseInt($('#nmesas').value,10)||1));
  const draw=()=>{g.innerHTML=Array.from({length:n},(_,i)=>{const q=qrcode(0,'M');q.addData(`${SHARE}#mesa-${i+1}`);q.make();return `<figure>${q.createSvgTag({cellSize:4,margin:2,scalable:true})}<figcaption>Mesa ${i+1}</figcaption></figure>`}).join('')};
  if(window.qrcode)return draw();
  if(!qrLib){qrLib=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
  g.innerHTML='<p class="empty">Generando códigos…</p>';qrLib.then(draw,()=>{g.innerHTML='<p class="empty">No se han podido generar los QR (hace falta conexión).</p>'})}


staff.addEventListener('click',e=>{
  if(e.target.closest('#alerts')){alerts=true;beep();e.target.closest('#alerts').textContent='Avisos activados';return}
  const s=e.target.closest('[data-st]');if(s){s.disabled=true;const p={estado:s.dataset.to};p[s.dataset.to]=Date.now();Store.update('pedidos',s.dataset.st,p).catch(()=>{s.disabled=false;IG.toast('No se ha podido guardar')});return}
  const r=e.target.closest('[data-res]');if(r){Store.update('reservas',r.dataset.res,{estado:r.dataset.to,actualizado:Date.now()}).catch(()=>IG.toast('No se ha podido guardar'))}
});

function route(){
  readTable();
  const h=location.hash.slice(1);const v=h==='cocina'||h==='reservas'?h:null;
  if(v===view)return;view=v;stop.forEach(f=>{try{f()}catch(e){}});stop=[];clearInterval(tickT);seen=null;
  const cov=document.getElementById('cover');
  document.body.classList.toggle('staffmode',!!v);staff.hidden=!v;
  if(v){if(cov)cov.style.display='none';document.body.style.overflow='';Store.ready.then(()=>{if(view!==v)return;open(v)})}
}
// with Supabase the staff screens ask for the restaurant's email and password first
async function open(v){
  if(Store.mode==='supa'&&!Store.session)return login(v);
  if(!(await Store.access())){if(view!==v)return;staff.innerHTML=`<div class="lg"><div class="logo">${LOGO()}</div><h1>Sin acceso</h1><p class="sub">Tu usuario no tiene acceso a ${Brand.esc(RNAME())}. Si crees que es un error, avisa al administrador.</p><button class="pill" id="logout">Salir y entrar con otro usuario</button><a class="pill" href="#carta">Volver a la carta</a></div>`;return}
  if(view!==v)return;Store.clean();v==='cocina'?kitchen():bookings()}
function login(v){
  staff.innerHTML=`<div class="lg"><div class="logo">${LOGO()}</div><h1>Acceso del personal</h1><p class="sub">Cocina y reservas de ${Brand.esc(RNAME())}.</p>
  <form id="lgf" class="fm"><label>Email<input id="lge" type="email" autocomplete="username" required></label>
  <label>Contraseña<input id="lgp" type="password" autocomplete="current-password" required></label>
  <button class="cta" type="submit" id="lgb">Entrar</button><p class="lgerr" id="lgerr" role="alert"></p></form>
  <a class="pill" href="#carta">Volver a la carta</a></div>`;
  $('#lgf').addEventListener('submit',async e=>{e.preventDefault();const b=$('#lgb');b.disabled=true;b.textContent='Entrando…';$('#lgerr').textContent='';
    try{await Store.signIn($('#lge').value.trim(),$('#lgp').value);if(view===v)open(v)}
    catch(err){b.disabled=false;b.textContent='Entrar';$('#lgerr').textContent=/invalid/i.test(err.message||'')?'Email o contraseña incorrectos.':'No se ha podido entrar. Revisa la conexión.'}});
  setTimeout(()=>{const e=$('#lge');e&&e.focus()},50);
}
staff.addEventListener('click',e=>{if(e.target.closest('#logout'))Store.signOut()});
Store.onAuth(s=>{if(!s&&view){stop.forEach(f=>{try{f()}catch(e){}});stop=[];clearInterval(tickT);login(view)}});
addEventListener('hashchange',route);route();
window.Ops={bag,book,Store};
})();
