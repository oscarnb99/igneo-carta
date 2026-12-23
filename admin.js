/* ÍGNEO control panel: the platform owner creates restaurants and edits every
   part of their menus (dishes, videos, sections, colours, texts, settings). */
(()=>{
const S=window.SUPA||{},$=s=>document.querySelector(s),esc=Brand.esc,app=$('#app');
if(!S.url||!S.key){app.innerHTML='<div class="center"><p>Falta conectar la plataforma: rellena config.js con tu proyecto de Supabase.</p></div>';return}
const sb=supabase.createClient(S.url,S.key);
const uuid=()=>crypto.randomUUID();
const ALG=window.ALG||[],DIETAS=window.DIETAS||[];
const eur=n=>(+n||0).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const num=n=>(+n||0).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2});
const parsePrice=v=>{let t=String(v).replace(/\s|€/g,'');if(t.includes(','))t=t.replace(/\./g,'').replace(',','.');return /^\d+(\.\d{1,2})?$/.test(t)?Math.round(parseFloat(t)*100)/100:null};
const slugify=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' y ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40);
const chk=r=>{if(r.error)throw r.error;return r.data};
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2600)}
const fail=e=>{console.error(e);toast(/row-level|permission/i.test(e&&e.message||'')?'No tienes permiso para hacer esto.':/duplicate|unique/i.test(e&&e.message||'')?'Ya existe uno igual (¿enlace repetido?).':'No se ha podido guardar: '+((e&&e.message)||'error')) };
function modal(h){$('#mIn').innerHTML=h;$('#modal').hidden=false;document.body.style.overflow='hidden';const f=$('#mIn').querySelector('input,textarea,select');f&&setTimeout(()=>f.focus(),30)}
function unmodal(){$('#modal').hidden=true;$('#mIn').innerHTML='';document.body.style.overflow=''}
$('#modal').addEventListener('mousedown',e=>{if(e.target.id==='modal')unmodal()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal').hidden)unmodal()});
function ask(title,text,ok='Borrar',danger=true){return new Promise(res=>{
  modal(`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-a="no">Cancelar</button><button class="btn ${danger?'dan':'pri'}" data-a="si">${esc(ok)}</button></div>`);
  $('#mIn').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;$('#mIn').onclick=null;unmodal();res(b.dataset.a==='si')}})}
const sw=(attrs,on,label)=>`<label class="sw"><input type="checkbox" ${attrs}${on?' checked':''}><i></i><span>${label}</span></label>`;

// ---------- who is this ----------
let me='';
async function start(){
  if(S.dev){me='modo prueba';return route()}
  const {data}=await sb.auth.getSession();
  if(!data.session)return login();
  me=data.session.user.email;
  const a=await sb.rpc('mi_acceso');
  if(a.error||!a.data||!a.data.admin)return noAdmin();
  route();
}
function login(msg=''){
  app.innerHTML=`<div class="center"><form class="login" id="lg"><div class="brand">ÍGNEO<b>.</b></div><h1>Panel de control</h1>
  <label class="f">Email<input class="i" id="le" type="email" autocomplete="username" required></label>
  <label class="f">Contraseña<input class="i" id="lp" type="password" autocomplete="current-password" required></label>
  <button class="btn pri" id="lb">Entrar</button><p class="small" style="color:var(--bad);min-height:18px;margin:0" id="lerr">${esc(msg)}</p></form></div>`;
  $('#le').focus();
  $('#lg').onsubmit=async e=>{e.preventDefault();$('#lb').disabled=true;$('#lerr').textContent='';
    const r=await sb.auth.signInWithPassword({email:$('#le').value.trim(),password:$('#lp').value});
    if(r.error){$('#lb').disabled=false;$('#lerr').textContent=/invalid/i.test(r.error.message)?'Email o contraseña incorrectos.':'No se ha podido entrar. Revisa la conexión.';return}
    start()}}
function noAdmin(){app.innerHTML=`<div class="center"><div class="login"><div class="brand">ÍGNEO<b>.</b></div><h1>Sin acceso</h1><p class="muted">${esc(me)} no es administrador de la plataforma.</p><button class="btn" id="out">Salir</button></div></div>`;$('#out').onclick=()=>sb.auth.signOut().then(()=>login())}
const top=(inner='')=>`<div class="top"><a href="#" class="brand" style="text-decoration:none">ÍGNEO<b>.</b></a>${inner}<div class="who"><span class="muted small">${esc(me)}</span><button class="btn sm" id="out">Salir</button></div></div>`;
document.addEventListener('click',e=>{if(e.target.id==='out')sb.auth.signOut().then(()=>{location.hash='';login()})});

// ---------- routes: #  ·  #r/<id>/<tab> ----------
let E=null;
function route(){const m=/^#r\/([0-9a-f-]{36})(?:\/(\w+))?$/.exec(location.hash);
  if(m)return openRest(m[1],m[2]||'carta');E=null;list()}
let skipHash=false;
addEventListener('hashchange',()=>{if(skipHash){skipHash=false;return}
  if(dirty&&!confirm('Tienes cambios sin guardar. ¿Salir sin guardar?')){skipHash=true;history.back();return}
  dirty=false;route()});
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});

// ---------- restaurants ----------
async function list(){
  app.innerHTML=top()+`<div class="page"><div class="row"><h1 class="grow">Restaurantes</h1><button class="btn pri" id="nr">+ Nuevo restaurante</button></div><div class="cards" id="rl"><i class="spin"></i></div></div>`;
  $('#nr').onclick=newRest;
  try{
    const rs=chk(await sb.from('restaurantes').select('id,slug,nombre,estado,ajustes,creado').order('creado'));
    const ps=chk(await sb.from('platos').select('restaurante_id'));
    const n={};ps.forEach(p=>n[p.restaurante_id]=(n[p.restaurante_id]||0)+1);
    $('#rl').innerHTML=rs.length?rs.map(r=>{const p=Brand.full(r.ajustes).paleta;return `<article class="rc"><div class="sw8">${[p.fondo,p.tarjeta,p.acento,p.texto].map(c=>`<i style="background:${esc(c)}"></i>`).join('')}</div>
      <div class="b"><div class="row"><h3 class="grow">${esc(r.nombre)}</h3><span class="tag ${esc(r.estado)}">${esc(r.estado)}</span></div>
      <span class="muted small">/${esc(r.slug)} · ${n[r.id]||0} platos</span>
      <div class="row"><a class="btn pri sm" href="#r/${r.id}/carta">Editar</a><a class="btn sm" href="${cartaURL(r.slug)}" target="_blank" rel="noopener">Ver carta</a><a class="btn sm" href="${cartaURL(r.slug)}#cocina" target="_blank" rel="noopener">Cocina</a></div></div></article>`}).join(''):'<p class="muted">Aún no hay restaurantes. Crea el primero.</p>';
  }catch(e){fail(e);$('#rl').innerHTML='<p class="muted">No se han podido cargar los restaurantes.</p>'}
}
const cartaURL=slug=>new URL('./?r='+encodeURIComponent(slug),location.href).href;
async function newRest(){
  let rs=[];try{rs=chk(await sb.from('restaurantes').select('id,nombre').order('nombre'))}catch(e){}
  modal(`<h2>Nuevo restaurante</h2>
  <label class="f">Nombre del restaurante<input class="i" id="nn" maxlength="80" placeholder="Casa Marjal"></label>
  <label class="f">Enlace de su carta<span class="h">Solo minúsculas, números y guiones. Va en los QR: mejor no cambiarlo después.</span><input class="i" id="ns" maxlength="40" placeholder="casa-marjal"></label>
  <label class="f">Empezar con<select class="i" id="nb"><option value="">Carta vacía</option>${rs.map(r=>`<option value="${r.id}">Copia de ${esc(r.nombre)} (platos, vídeos y diseño)</option>`).join('')}</select></label>
  <label class="f" id="npw">Estilo inicial<select class="i" id="np">${Object.entries(Brand.PRESETS).map(([k,p])=>`<option value="${k}">${esc(p.nombre)}</option>`).join('')}</select></label>
  <label class="f">Estado<select class="i" id="ne"><option value="prueba">Prueba (en preparación)</option><option value="activo">Activo</option></select></label>
  <div class="row" style="justify-content:flex-end"><button class="btn" id="nc">Cancelar</button><button class="btn pri" id="nk">Crear restaurante</button></div>`);
  let touched=false;$('#ns').oninput=()=>touched=true;$('#nn').oninput=()=>{if(!touched)$('#ns').value=slugify($('#nn').value)};
  $('#nb').onchange=()=>$('#npw').hidden=!!$('#nb').value;$('#nc').onclick=unmodal;
  $('#nk').onclick=async()=>{const nombre=$('#nn').value.trim(),slug=$('#ns').value.trim();
    if(!nombre)return toast('Escribe el nombre');if(!/^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/.test(slug))return toast('El enlace solo admite minúsculas, números y guiones');
    $('#nk').disabled=true;$('#nk').textContent='Creando…';
    try{const id=await createRest(nombre,slug,$('#ne').value,$('#nb').value,$('#np').value);unmodal();toast('Restaurante creado');location.hash=`#r/${id}/carta`}
    catch(e){fail(e);$('#nk').disabled=false;$('#nk').textContent='Crear restaurante'}}}
async function createRest(nombre,slug,estado,fromId,preset){
  const id=uuid();let aj;
  if(fromId){
    const src=chk(await sb.from('restaurantes').select('ajustes').eq('id',fromId).single());
    aj=Brand.merge(src.ajustes,{marca:{nombre,logo:'',og_titulo:'',og_texto:''},legal:Brand.DEF.legal,info:Brand.DEF.info,aviso:Brand.DEF.aviso,pie:''});
  }else{const p=Brand.PRESETS[preset]||Brand.PRESETS.brasa;aj={marca:{nombre},paleta:p.paleta,tipos:p.tipos,portada:{titulo:nombre,texto:'',videos:[]}}}
  // a new restaurant has no old QR codes on its tables: ordering needs the secret code from day one
  aj=Brand.merge(aj,{funciones:{...(aj.funciones||{}),codigo_qr:true}});
  chk(await sb.from('restaurantes').insert({id,slug,nombre,estado,ajustes:aj}));
  if(fromId){
    const secs=chk(await sb.from('secciones').select('*').eq('restaurante_id',fromId).order('orden'));
    const ds=chk(await sb.from('platos').select('*').eq('restaurante_id',fromId).order('orden'));
    const sm={},dm={};
    const ns=secs.map(s=>{const n=uuid();sm[s.id]=n;return {...s,id:n,restaurante_id:id}});
    const nd=ds.map(d=>{const n=uuid();dm[d.id]=n;return {...d,id:n,restaurante_id:id,seccion_id:sm[d.seccion_id]}});
    if(ns.length)chk(await sb.from('secciones').insert(ns));
    for(let i=0;i<nd.length;i+=200)chk(await sb.from('platos').insert(nd.slice(i,i+200)));
    aj.portada.videos=(aj.portada.videos||[]).map(v=>dm[v]).filter(Boolean);
    chk(await sb.from('restaurantes').update({ajustes:aj}).eq('id',id));
  }
  return id}

// ---------- one restaurant ----------
const TABS=[['carta','Carta'],['diseno','Diseño'],['portada','Portada'],['info','Información'],['funciones','Funciones y mesas'],['idiomas','Idiomas'],['legal','Datos legales'],['cuenta','Cuenta']];
let dirty=false;
async function load(id){
  const [r,s,p]=await Promise.all([sb.from('restaurantes').select('*').eq('id',id).single(),
    sb.from('secciones').select('*').eq('restaurante_id',id).order('orden'),
    sb.from('platos').select('*').eq('restaurante_id',id).order('orden')]);
  return {R:chk(r),secs:chk(s),dishes:chk(p)}}
async function openRest(id,tab){
  try{
    if(!E||E.R.id!==id){app.innerHTML=top()+'<div class="center"><i class="spin"></i></div>';E=await load(id);E.draft=Brand.full(E.R.ajustes);shell()}
    E.tab=tab;paintTabs();body()}
  catch(e){fail(e);app.innerHTML=top()+'<div class="page"><p class="muted">No se ha podido abrir el restaurante.</p><a class="btn" href="#">Volver</a></div>'}}
function shell(){
  app.innerHTML=top(`<span class="muted">/</span><b id="rn">${esc(E.R.nombre)}</b><span class="tag ${esc(E.R.estado)}" id="rt">${esc(E.R.estado)}</span><a class="btn sm" href="${cartaURL(E.R.slug)}" target="_blank" rel="noopener">Ver carta ↗</a>`)+
  `<div class="ed" id="ed"><div><nav class="tabs" id="tabs"></nav><div id="tb"></div></div>
   <aside class="pv"><div class="phone"><iframe id="pv" title="Vista previa de la carta" src="${cartaURL(E.R.slug)}&preview=1"></iframe></div><span class="muted small">Vista previa en directo</span></aside></div>
   <div class="savebar" id="sb"><span class="muted">Cambios sin guardar</span><button class="btn" id="sbx">Descartar</button><button class="btn pri" id="sbk">Guardar cambios</button></div>`;
  $('#pv').onload=pvSend;
  $('#sbk').onclick=saveDraft;$('#sbx').onclick=()=>{E.edits=null;E.draft=Brand.full(E.R.ajustes);setDirty(false);pvSend();body()};
}
function paintTabs(){$('#tabs').innerHTML=TABS.map(([k,t])=>`<button class="${E.tab===k?'on':''}" data-tab="${k}">${t}</button>`).join('');
  $('#tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)history.replaceState(null,'',`#r/${E.R.id}/${b.dataset.tab}`),E.tab=b.dataset.tab,paintTabs(),body()}}
const pv=()=>$('#pv')&&$('#pv').contentWindow;
function pvSend(){const w=pv();w&&w.postMessage({type:'ajustes',ajustes:E.draft},location.origin)}
function pvReload(){const w=pv();w&&w.postMessage({type:'recargar'},location.origin)}
function setDirty(v){dirty=v;$('#sb').classList.toggle('on',v)}
async function saveDraft(){const b=$('#sbk');b.disabled=true;b.textContent='Guardando…';
  try{if(E.edits)await saveTexts();
    chk(await sb.from('restaurantes').update({ajustes:E.draft,actualizado:new Date().toISOString()}).eq('id',E.R.id));E.R.ajustes=JSON.parse(JSON.stringify(E.draft));setDirty(false);toast('Guardado. La carta ya está actualizada.');pvReload()}
  catch(e){fail(e)}b.disabled=false;b.textContent='Guardar cambios'}
// settings forms: any [data-k="a.b"] field edits the draft
const getK=k=>k.split('.').reduce((o,x)=>o==null?o:o[x],E.draft);
function setK(k,v){const p=k.split('.');let o=E.draft;p.slice(0,-1).forEach(x=>{o[x]=o[x]&&typeof o[x]==='object'?o[x]:{};o=o[x]});o[p[p.length-1]]=v;setDirty(true);pvSend()}
const F=(k,label,o={})=>{const v=getK(k);const h=o.help?`<span class="h">${esc(o.help)}</span>`:'';
  if(o.type==='area')return `<label class="f">${label}${h}<textarea class="i" data-k="${k}" rows="${o.rows||3}" maxlength="${o.max||600}" placeholder="${esc(o.ph||'')}">${esc(v||'')}</textarea></label>`;
  if(o.type==='sw')return sw(`data-k="${k}"`,!!v,label);
  return `<label class="f">${label}${h}<input class="i" data-k="${k}" value="${esc(v==null?'':v)}" maxlength="${o.max||120}" placeholder="${esc(o.ph||'')}"${o.num?' inputmode="numeric" data-num':''}></label>`};
document.addEventListener('input',e=>{const el=e.target.closest('#tb [data-k]');if(!el)return;
  setK(el.dataset.k,el.type==='checkbox'?el.checked:el.hasAttribute('data-num')?(parseInt(el.value,10)||0):el.value)});
document.addEventListener('change',e=>{const el=e.target.closest('#tb [data-k]');if(el&&el.type==='checkbox')setK(el.dataset.k,el.checked)});

function body(){const t=$('#tb');t.oninput=t.onchange=t.onclick=null;$('#ed').classList.toggle('wide',false);
  ({carta:tabCarta,diseno:tabDiseno,portada:tabPortada,info:tabInfo,funciones:tabFunciones,idiomas:tabIdiomas,legal:tabLegal,cuenta:tabCuenta})[E.tab](t)}

// ---------- tab: the menu ----------
const media=p=>Brand.media(p);
async function reloadCarta(){const x=await load(E.R.id);E.secs=x.secs;E.dishes=x.dishes;if(E.tab==='carta')body();pvReload()}
function tabCarta(t){t.oninput=t.onchange=null;
  const secs=E.secs;
  t.innerHTML=`<div class="row" style="margin-bottom:14px"><p class="muted grow" style="margin:0">${E.dishes.length} platos en ${secs.length} apartados. Los cambios se ven en la carta al momento.</p><button class="btn pri" id="as">+ Apartado</button></div>`+
  (secs.length?secs.map((s,i)=>{const ds=E.dishes.filter(d=>d.seccion_id===s.id);return `<section class="sec${s.visible?'':' hid'}" data-sec="${s.id}"><header>
    <h3 data-sedit title="Editar apartado">${esc(s.nombre||'Sin nombre')}</h3><span class="muted small">${ds.length}</span>
    <div class="acts"><button class="btn ic" data-smv="-1" ${i?'':'disabled'} aria-label="Subir apartado">↑</button><button class="btn ic" data-smv="1" ${i<secs.length-1?'':'disabled'} aria-label="Bajar apartado">↓</button>
    <button class="btn sm" data-sedit>Editar</button><button class="btn sm pri" data-dadd>+ Plato</button></div></header>
    ${ds.map((d,j)=>`<div class="dr${d.visible?'':' hid'}" data-dish="${d.id}">${d.poster?`<img src="${esc(media(d.poster))}" alt="" loading="lazy">`:'<span class="noimg"></span>'}
      <div class="n" data-dedit><b>${esc(d.nombre||'Sin nombre')}</b><span>${[d.racion,(d.variantes||[]).length?'Con opciones':'',d.agotado?'Agotado':'',d.visible?'':'Oculto',d.video?'':'Sin vídeo'].filter(Boolean).map(esc).join(' · ')}</span></div>
      <span class="pr">${eur(d.precio)}</span>
      <div class="acts"><button class="btn ic" data-dmv="-1" ${j?'':'disabled'} aria-label="Subir plato">↑</button><button class="btn ic" data-dmv="1" ${j<ds.length-1?'':'disabled'} aria-label="Bajar plato">↓</button><button class="btn sm" data-dedit>Editar</button></div></div>`).join('')||'<p class="muted small" style="padding:10px 14px;margin:0">Sin platos todavía.</p>'}
  </section>`}).join(''):'<p class="muted">La carta está vacía. Empieza creando un apartado (por ejemplo «Entrantes»).</p>');
  t.onclick=async e=>{
    if(e.target.closest('#as'))return secModal(null);
    const sec=e.target.closest('[data-sec]'),sid=sec&&sec.dataset.sec;
    const dr=e.target.closest('[data-dish]'),did=dr&&dr.dataset.dish;
    if(e.target.closest('[data-sedit]'))return secModal(E.secs.find(s=>s.id===sid));
    if(e.target.closest('[data-dadd]'))return dishModal(null,sid);
    if(e.target.closest('[data-dedit]'))return dishModal(E.dishes.find(d=>d.id===did));
    const sm=e.target.closest('[data-smv]');if(sm)return swap('secciones',E.secs,sid,+sm.dataset.smv);
    const dm=e.target.closest('[data-dmv]');if(dm)return swap('platos',E.dishes.filter(d=>d.seccion_id===sid),did,+dm.dataset.dmv);
  }}
async function swap(table,list,id,dir){const i=list.findIndex(x=>x.id===id),j=i+dir;if(j<0||j>=list.length)return;
  // renumber the whole list so the order is always clean
  const ord=list.map(x=>x.id);[ord[i],ord[j]]=[ord[j],ord[i]];
  try{await Promise.all(ord.map((x,k)=>sb.from(table).update({orden:k}).eq('id',x).then(chk)));await reloadCarta()}catch(e){fail(e)}}
function secModal(s){const n=!s;s=s||{nombre:'',intro:'',visible:true};
  const nd=n?0:E.dishes.filter(d=>d.seccion_id===s.id).length;
  modal(`<h2>${n?'Nuevo apartado':'Editar apartado'}</h2>
  <label class="f">Nombre<input class="i" id="sn" maxlength="80" value="${esc(s.nombre)}" placeholder="Carnes a la brasa"></label>
  <label class="f">Texto de introducción<span class="h">Una frase bajo el título (opcional).</span><textarea class="i" id="si" maxlength="300" rows="2">${esc(s.intro)}</textarea></label>
  ${sw('id="sv"',s.visible,'Visible en la carta')}
  <div class="row">${n?'':`<button class="btn dan" id="sd">Borrar apartado</button>`}<span class="grow"></span><button class="btn" id="sc">Cancelar</button><button class="btn pri" id="sk">${n?'Crear':'Guardar'}</button></div>`);
  $('#sc').onclick=unmodal;
  $('#sk').onclick=async()=>{const row={nombre:$('#sn').value.trim(),intro:$('#si').value.trim(),visible:$('#sv').checked};if(!row.nombre)return toast('Escribe el nombre del apartado');
    try{if(n)chk(await sb.from('secciones').insert({...row,restaurante_id:E.R.id,orden:E.secs.length}));else chk(await sb.from('secciones').update(row).eq('id',s.id));unmodal();toast(n?'Apartado creado':'Apartado guardado');await reloadCarta()}catch(e){fail(e)}};
  if(!n)$('#sd').onclick=async()=>{if(!await ask('¿Borrar «'+s.nombre+'»?',nd?`También se borrarán sus ${nd} platos. No se puede deshacer.`:'No se puede deshacer.'))return;
    try{chk(await sb.from('secciones').delete().eq('id',s.id));toast('Apartado borrado');await reloadCarta()}catch(e){fail(e)}}}

// dish editor
function dishModal(d,secId){const n=!d;
  const st=n?{id:uuid(),seccion_id:secId,nombre:'',descripcion:'',precio:0,racion:'',etiqueta:'',alergenos:[],dietas:[],textos:[],hero:3,video:'',poster:'',agotado:false,visible:true}:JSON.parse(JSON.stringify(d));
  // option groups: prices are edited as text and read when saving
  st.variantes=(Array.isArray(st.variantes)?st.variantes:[]).map(g=>({...g,opciones:(g.opciones||[]).map(o=>({...o,precio:+o.precio?num(o.precio):'',alergenos:o.alergenos||[]}))}));
  const sel=(arr,k)=>arr.map(([key,lab])=>`<button type="button" class="chip${st[k].includes(key)?' on':''}" data-${k}="${key}">${esc(lab)}</button>`).join('');
  modal(`<h2>${n?'Nuevo plato':'Editar plato'}</h2>
  <div class="vbox"><div><video id="dv" muted playsinline loop controls crossorigin="anonymous" ${st.video?`src="${esc(media(st.video))}"`:''} ${st.poster?`poster="${esc(media(st.poster))}"`:''}></video></div>
   <div style="display:flex;flex-direction:column;gap:10px">
    <label class="f">Vídeo del plato<span class="h">Vertical (9:16), MP4, idealmente de 5 a 15 segundos y menos de 20 MB.</span><input class="i" type="file" id="df" accept="video/mp4,video/webm,video/quicktime"></label>
    <div class="prog" id="dp" hidden><i></i></div><span class="muted small" id="dps"></span>
    <div class="row"><button type="button" class="btn sm" id="dpos">Usar este fotograma como miniatura</button></div>
    <label class="f">Momento final del vídeo (segundo)<span class="h">Desde aquí se ve el nombre grande del plato. Pon el vídeo en ese punto y pulsa el botón.</span>
     <div class="row"><input class="i" id="dh" inputmode="decimal" style="width:90px" value="${num(st.hero).replace(',00','')}"><button type="button" class="btn sm" id="dhs">Usar segundo actual</button></div></label>
   </div></div>
  <div class="grid2"><label class="f">Nombre<input class="i" id="dn" maxlength="80" value="${esc(st.nombre)}"></label>
   <label class="f">Apartado<select class="i" id="ds">${E.secs.map(s=>`<option value="${s.id}"${s.id===st.seccion_id?' selected':''}>${esc(s.nombre)}</option>`).join('')}</select></label></div>
  <label class="f">Descripción<textarea class="i" id="dd" maxlength="500" rows="2">${esc(st.descripcion)}</textarea></label>
  <div class="grid2"><label class="f">Precio (€)<input class="i" id="dpr" inputmode="decimal" value="${num(st.precio)}"></label>
   <label class="f">Ración / unidades<input class="i" id="dr" maxlength="40" value="${esc(st.racion)}" placeholder="6 uds, 300 g…"></label>
   <label class="f">Etiqueta<input class="i" id="de" maxlength="30" value="${esc(st.etiqueta)}" placeholder="Nuevo, De la casa…"></label></div>
  <div class="f">Alérgenos que contiene<div class="chips" id="dal">${sel(ALG,'alergenos')}</div></div>
  <div class="f">Etiquetas de dieta<div class="chips" id="ddi">${sel(DIETAS,'dietas')}</div></div>
  <div class="f">Opciones del plato<span class="h" style="font-weight:400">Punto de la carne, tamaño, extras… El precio de cada opción se suma al del plato; déjalo vacío si no cuesta más.</span><div class="ops" id="dop"></div>
   <div class="row"><button type="button" class="btn sm" data-gadd="una">+ Elegir una (punto, tamaño…)</button><button type="button" class="btn sm" data-gadd="varias">+ Extras opcionales</button></div></div>
  <div class="f">Frases sobre el vídeo<span class="h" style="font-weight:400">Aparecen grandes en el segundo indicado, antes del momento final.</span><div class="cues" id="dc"></div><button type="button" class="btn sm" id="dca" style="align-self:flex-start">+ Frase</button></div>
  <div class="row">${sw('id="dvi"',st.visible,'Visible en la carta')}${sw('id="dag"',st.agotado,'Agotado')}</div>
  <div class="row">${n?'':'<button class="btn dan" id="dx">Borrar plato</button>'}<span class="grow"></span><button class="btn" id="dcn">Cancelar</button><button class="btn pri" id="dk">${n?'Crear plato':'Guardar'}</button></div>`);
  const cues=()=>{$('#dc').innerHTML=st.textos.map((c,i)=>`<div class="cue"><input class="i" data-ct="${i}" inputmode="decimal" value="${esc(c[0])}" aria-label="Segundo"><input class="i" data-cx="${i}" maxlength="40" value="${esc(c[1])}" aria-label="Frase"><button type="button" class="btn ic" data-cd="${i}" aria-label="Quitar frase">✕</button></div>`).join('')};cues();
  const newOp=()=>({id:uuid().slice(0,8),nombre:'',precio:'',alergenos:[]});let algOpen=null;
  const ops=()=>{$('#dop').innerHTML=st.variantes.map((g,i)=>`<div class="opg"><div class="oph"><input class="i" data-gn="${i}" maxlength="40" value="${esc(g.nombre)}" placeholder="${g.tipo==='una'?'Punto de la carne':'Extras'}" aria-label="Nombre del grupo"><span class="muted small">${g.tipo==='una'?'El cliente elige una':'El cliente elige las que quiera'}</span><button type="button" class="btn ic" data-gd="${i}" aria-label="Quitar grupo">✕</button></div>
    ${g.opciones.map((o,j)=>`<div class="opr"><input class="i" data-on="${i}.${j}" maxlength="40" value="${esc(o.nombre)}" placeholder="${g.tipo==='una'?'Al punto':'Extra de queso'}" aria-label="Opción"><input class="i" data-op="${i}.${j}" inputmode="decimal" value="${esc(o.precio)}" placeholder="+0,00 €" aria-label="Precio que se suma"><button type="button" class="btn sm" data-oa="${i}.${j}">Alérgenos${o.alergenos.length?' ('+o.alergenos.length+')':''}</button><button type="button" class="btn ic" data-od="${i}.${j}" aria-label="Quitar opción">✕</button></div>
      ${algOpen===o.id?`<div class="chips">${ALG.map(([k,l])=>`<button type="button" class="chip${o.alergenos.includes(k)?' on':''}" data-oal="${i}.${j}.${k}">${esc(l)}</button>`).join('')}</div>`:''}`).join('')}
    <button type="button" class="btn sm" data-oadd="${i}" style="justify-self:start">+ Opción</button></div>`).join('')};ops();
  // option buttons; true when the click was one of them
  const opClick=e=>{const b=e.target.closest('#mIn button');if(!b)return false;const D=b.dataset,at=k=>D[k].split('.');
    if(D.gadd)st.variantes.push({id:uuid().slice(0,8),nombre:'',tipo:D.gadd,opciones:D.gadd==='una'?[newOp(),newOp()]:[newOp()]});
    else if(D.gd!=null)st.variantes.splice(+D.gd,1);
    else if(D.oadd!=null)st.variantes[+D.oadd].opciones.push(newOp());
    else if(D.od!=null){const [i,j]=at('od');st.variantes[i].opciones.splice(+j,1)}
    else if(D.oa!=null){const [i,j]=at('oa'),id=st.variantes[i].opciones[j].id;algOpen=algOpen===id?null:id}
    else if(D.oal!=null){const [i,j,k]=at('oal'),o=st.variantes[i].opciones[j];o.alergenos=o.alergenos.includes(k)?o.alergenos.filter(x=>x!==k):[...o.alergenos,k]}
    else return false;ops();return true};
  // groups ready to save, or the reason they aren't
  const readOps=()=>{const out=[];for(const g of st.variantes){const nombre=g.nombre.trim(),os=[];
      for(const o of g.opciones){const n=o.nombre.trim(),t=String(o.precio).replace(/^\s*\+/,'').trim();if(!n&&!t)continue;if(!n)return 'Hay una opción con precio pero sin nombre';
        const p=t?parsePrice(t):0;if(p===null)return `Revisa el precio de «${n}», por ejemplo 1,50`;os.push({id:o.id,nombre:n,precio:p,alergenos:o.alergenos})}
      if(!nombre&&!os.length)continue;if(!nombre)return 'Pon nombre al grupo de opciones (por ejemplo «Punto»)';
      if(os.length<(g.tipo==='una'?2:1))return g.tipo==='una'?`«${nombre}» necesita al menos dos opciones`:`«${nombre}» no tiene opciones`;
      out.push({id:g.id,nombre,tipo:g.tipo,opciones:os})}return out};
  $('#mIn').onclick=e=>{if(opClick(e))return;
    const a=e.target.closest('[data-alergenos]');if(a){const k=a.dataset.alergenos;st.alergenos=st.alergenos.includes(k)?st.alergenos.filter(x=>x!==k):[...st.alergenos,k];a.classList.toggle('on');return}
    const b=e.target.closest('[data-dietas]');if(b){const k=b.dataset.dietas;st.dietas=st.dietas.includes(k)?st.dietas.filter(x=>x!==k):[...st.dietas,k];b.classList.toggle('on');return}
    const c=e.target.closest('[data-cd]');if(c){st.textos.splice(+c.dataset.cd,1);cues();return}
    if(e.target.id==='dca'){const v=$('#dv');st.textos.push([Math.round((v.currentTime||0)*10)/10,'']);cues();return}};
  $('#mIn').oninput=e=>{const t=e.target,O=k=>{const [i,j]=t.dataset[k].split('.');return st.variantes[i].opciones[j]};
    if(t.dataset.gn!=null)st.variantes[+t.dataset.gn].nombre=t.value;if(t.dataset.on!=null)O('on').nombre=t.value;if(t.dataset.op!=null)O('op').precio=t.value;
    if(t.dataset.ct!=null)st.textos[+t.dataset.ct][0]=parseFloat(t.value.replace(',','.'))||0;if(t.dataset.cx!=null)st.textos[+t.dataset.cx][1]=t.value};
  $('#dhs').onclick=()=>{$('#dh').value=String(Math.round(($('#dv').currentTime||0)*10)/10).replace('.',',')};
  const prog=(on,txt)=>{$('#dp').hidden=!on;$('#dps').textContent=txt||'';$('#dk').disabled=on};
  // a frame of the video becomes the dish's picture
  async function frame(){const v=$('#dv');if(!v.videoWidth)return toast('Carga primero un vídeo');
    const c=document.createElement('canvas'),w=Math.min(720,v.videoWidth);c.width=w;c.height=Math.round(v.videoHeight*w/v.videoWidth);
    c.getContext('2d').drawImage(v,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!blob)throw new Error('No se pudo sacar la imagen');
    const path=`${E.R.id}/platos/${st.id}-${Date.now()}.jpg`;
    chk(await sb.storage.from('medios').upload(path,blob,{contentType:'image/jpeg',cacheControl:'31536000'}));
    st.poster=path;v.poster=media(path)}
  $('#dpos').onclick=async()=>{prog(true,'Guardando miniatura…');try{await frame();toast('Miniatura lista')}catch(e){fail(e)}prog(false)};
  $('#df').onchange=async()=>{const f=$('#df').files[0];if(!f)return;
    if(f.size>50*1024*1024)return toast('El vídeo pesa más de 50 MB. Comprímelo antes de subirlo.');
    prog(true,`Subiendo vídeo (${(f.size/1048576).toFixed(1)} MB)…`);$('#dp i').style.width='35%';
    try{const ext=(f.name.split('.').pop()||'mp4').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp4';
      const path=`${E.R.id}/platos/${st.id}-${Date.now()}.${ext}`;
      chk(await sb.storage.from('medios').upload(path,f,{contentType:f.type||'video/mp4',cacheControl:'31536000'}));
      st.video=path;$('#dp i').style.width='80%';
      const v=$('#dv');v.removeAttribute('poster');v.src=URL.createObjectURL(f);
      await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('Este formato de vídeo no se puede reproducir en el navegador'));setTimeout(res,8000)});
      v.currentTime=Math.min(1,(v.duration||2)/3);await new Promise(r=>{v.onseeked=r;setTimeout(r,2000)});
      $('#dps').textContent='Creando miniatura…';await frame();$('#dp i').style.width='100%';
      if(!st.hero||st.hero>v.duration)$('#dh').value=String(Math.round(v.duration*0.6*10)/10).replace('.',',');
      toast('Vídeo subido. Pulsa Guardar para ponerlo en la carta.')}
    catch(e){fail(e)}prog(false)};
  $('#dcn').onclick=unmodal;
  $('#dk').onclick=async()=>{const precio=parsePrice($('#dpr').value);const nombre=$('#dn').value.trim();
    if(!nombre)return toast('El plato necesita un nombre');if(precio===null)return toast('Escribe un precio válido, por ejemplo 12,50');
    const variantes=readOps();if(typeof variantes==='string')return toast(variantes);
    const row={nombre,descripcion:$('#dd').value.trim(),precio,racion:$('#dr').value.trim(),etiqueta:$('#de').value.trim(),seccion_id:$('#ds').value,
      alergenos:st.alergenos,dietas:st.dietas,variantes,textos:st.textos.filter(c=>String(c[1]).trim()).map(c=>[+c[0]||0,String(c[1]).trim()]).sort((a,b)=>a[0]-b[0]),
      hero:Math.max(0,parseFloat($('#dh').value.replace(',','.'))||3),video:st.video,poster:st.poster,visible:$('#dvi').checked,agotado:$('#dag').checked};
    $('#dk').disabled=true;
    try{if(n){const orden=E.dishes.filter(x=>x.seccion_id===row.seccion_id).length;chk(await sb.from('platos').insert({...row,id:st.id,restaurante_id:E.R.id,orden}))}
      else{if(row.seccion_id!==d.seccion_id)row.orden=E.dishes.filter(x=>x.seccion_id===row.seccion_id).length;chk(await sb.from('platos').update(row).eq('id',d.id))}
      unmodal();toast(n?'Plato creado':'Plato guardado');await reloadCarta()}catch(e){fail(e);$('#dk').disabled=false}};
  if(!n)$('#dx').onclick=async()=>{if(!await ask('¿Borrar «'+d.nombre+'»?','Se quita de la carta. No se puede deshacer.'))return;
    try{chk(await sb.from('platos').delete().eq('id',d.id));toast('Plato borrado');await reloadCarta()}catch(e){fail(e)}};
}

// ---------- tab: design ----------
function contrast(a,b){const x=Brand.lum(a),y=Brand.lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function tabDiseno(t){const D=E.draft,p=D.paleta;
  const C=[['fondo','Fondo'],['tarjeta','Tarjetas'],['texto','Texto'],['suave','Texto secundario'],['acento','Color principal'],['sobreAcento','Texto sobre el color principal']];
  const warn=[contrast(p.texto,p.fondo)<4.5?'El texto se lee mal sobre el fondo.':'',contrast(p.sobreAcento,p.acento)<3?'El texto de los botones se lee mal sobre el color principal.':'',contrast(p.suave,p.fondo)<3?'El texto secundario se lee mal sobre el fondo.':''].filter(Boolean);
  t.innerHTML=`<div class="card"><h2>Estilos de partida</h2><p class="muted">Elige uno y luego ajusta lo que quieras.</p><div class="presets">${Object.entries(Brand.PRESETS).map(([k,s])=>`<button class="preset" data-preset="${k}"><div class="s">${['fondo','tarjeta','acento','texto'].map(c=>`<i style="background:${s.paleta[c]}"></i>`).join('')}</div><span style="font-family:'${s.tipos.titulos}'">${esc(s.nombre)}</span></button>`).join('')}</div></div>
  <div class="card"><h2>Colores</h2><div class="colors">${C.map(([k,l])=>`<label class="color"><input type="color" data-col="${k}" value="${esc(p[k])}"><div><b>${l}</b><input class="hex" data-hex="${k}" value="${esc(p[k])}" maxlength="7" aria-label="${l} en hexadecimal"></div></label>`).join('')}</div>
   ${warn.map(w=>`<p class="warnline">⚠ ${w}</p>`).join('')}</div>
  <div class="card"><h2>Tipografías</h2><div class="grid2">
   <label class="f">Títulos y precios<select class="i" data-k="tipos.titulos">${Brand.FONTS_H.map(f=>`<option${f===D.tipos.titulos?' selected':''}>${f}</option>`).join('')}</select></label>
   <label class="f">Textos<select class="i" data-k="tipos.textos">${Brand.FONTS_B.map(f=>`<option${f===D.tipos.textos?' selected':''}>${f}</option>`).join('')}</select></label></div></div>
  <div class="card"><h2>Marca</h2>
   ${F('marca.nombre','Nombre que se muestra',{max:80})}
   <div class="row"><div class="logo-pv" id="lpv">${D.marca.logo?`<img src="${esc(media(D.marca.logo))}" alt="">`:'<span class="muted small">Sin logo: se muestra el nombre</span>'}</div>
    <label class="btn sm">Subir logo<input type="file" id="lf" accept="image/png,image/svg+xml,image/webp,image/jpeg" hidden></label>${D.marca.logo?'<button class="btn sm dan" id="lx">Quitar logo</button>':''}</div>
   <p class="muted small" style="margin:0">Mejor PNG o SVG con fondo transparente, horizontal.</p>
   ${F('marca.punto','Punto de color tras el nombre (si no hay logo)',{type:'sw'})}</div>
  <div class="card"><h2>Al compartir el enlace</h2><p class="muted">Lo que se ve en WhatsApp o redes.</p>
   ${F('marca.og_titulo','Título',{max:90,ph:D.marca.nombre})}${F('marca.og_texto','Descripción',{max:160})}</div>`;
  t.oninput=e=>{const c=e.target.dataset.col||e.target.dataset.hex;if(!c)return;let v=e.target.value.trim();if(e.target.dataset.hex&&!/^#[0-9a-f]{6}$/i.test(v))return;
    E.draft.paleta={...E.draft.paleta,[c]:v.toLowerCase()};setDirty(true);pvSend();
    const o=t.querySelector(e.target.dataset.col?`[data-hex="${c}"]`:`[data-col="${c}"]`);if(o)o.value=v};
  t.onchange=e=>{if(e.target.dataset.col||e.target.dataset.hex)body()};
  t.onclick=async e=>{const b=e.target.closest('[data-preset]');if(b){const s=Brand.PRESETS[b.dataset.preset];E.draft.paleta={...s.paleta};E.draft.tipos={...s.tipos};setDirty(true);pvSend();body();return}
    if(e.target.id==='lx'){E.draft.marca.logo='';setDirty(true);pvSend();body()}};
  $('#lf').onchange=async()=>{const f=$('#lf').files[0];if(!f)return;if(f.size>3*1024*1024)return toast('El logo pesa demasiado (máx. 3 MB)');
    toast('Subiendo logo…');try{const ext=(f.name.split('.').pop()||'png').toLowerCase().replace(/[^a-z0-9]/g,'');const path=`${E.R.id}/marca/logo-${Date.now()}.${ext}`;
      chk(await sb.storage.from('medios').upload(path,f,{contentType:f.type,cacheControl:'31536000'}));E.draft.marca.logo=path;setDirty(true);pvSend();body();toast('Logo listo. Pulsa Guardar.')}catch(e){fail(e)}}}

// ---------- tab: cover ----------
function tabPortada(t){const P=E.draft.portada;const vids=E.dishes.filter(d=>d.video);
  t.innerHTML=`<div class="card"><h2>Pantalla de bienvenida</h2><p class="muted">Lo primero que ve el cliente al escanear el QR.</p>
   ${F('portada.activa','Mostrar la pantalla de bienvenida',{type:'sw'})}
   ${F('portada.etiqueta','Texto pequeño de arriba',{max:40,ph:'Experiencia inmersiva'})}
   ${F('portada.titulo','Título',{type:'area',rows:4,max:120,help:'Una línea por renglón. Escribe una línea entre asteriscos (*así*) para ponerla en el color principal.'})}
   ${F('portada.texto','Texto',{type:'area',rows:3,max:300})}</div>
  <div class="card"><h2>Vídeos de fondo</h2><p class="muted">Elige hasta 6 platos; se reproducen en este orden. Si no eliges ninguno, salen los primeros de la carta.</p>
   <div class="vpick">${vids.map(d=>{const k=P.videos.indexOf(d.id);return `<button class="${k>-1?'on':''}" data-v="${d.id}" data-n="${k+1}">${d.poster?`<img src="${esc(media(d.poster))}" alt="" loading="lazy">`:''}<span>${esc(d.nombre)}</span></button>`}).join('')||'<p class="muted">Aún no hay platos con vídeo.</p>'}</div></div>`;
  t.oninput=null;t.onchange=null;
  t.onclick=e=>{const b=e.target.closest('[data-v]');if(!b)return;const id=b.dataset.v,v=[...P.videos];const k=v.indexOf(id);
    if(k>-1)v.splice(k,1);else{if(v.length>=6)return toast('Máximo 6 vídeos');v.push(id)}setK('portada.videos',v);body()}}

// ---------- tab: information ----------
function tabInfo(t){t.oninput=t.onchange=t.onclick=null;
  t.innerHTML=`<div class="card"><h2>Aviso destacado</h2><p class="muted">Una franja arriba de la carta: «Hoy, arroz de bogavante», «Cerrado el lunes»…</p>
   ${F('aviso.activo','Mostrar el aviso',{type:'sw'})}${F('aviso.texto','Texto del aviso',{max:140})}</div>
  <div class="card"><h2>Horario y contacto</h2><p class="muted">Aparece al final de la carta.</p>
   ${F('info.horario','Horario',{type:'area',rows:3,max:300,ph:'Martes a domingo\n13:00–16:00 · 20:00–23:30'})}
   <div class="grid2">${F('info.direccion','Dirección',{max:160})}${F('info.telefono','Teléfono',{max:30})}</div>
   ${F('info.mapa','Enlace de Google Maps',{max:400,ph:'https://maps.app.goo.gl/…',help:'Debe empezar por https://'})}</div>
  <div class="card"><h2>Redes sociales</h2><p class="muted">Enlaces completos, empezando por https://</p><div class="grid2">
   ${F('info.instagram','Instagram',{max:200})}${F('info.facebook','Facebook',{max:200})}${F('info.tiktok','TikTok',{max:200})}${F('info.web','Web',{max:200})}</div></div>
  <div class="card"><h2>Pie de la carta</h2>${F('pie','Texto del pie',{type:'area',rows:2,max:300})}</div>`}

// ---------- tab: features and tables ----------
// ---------- tab: languages ----------
// every text the guest reads, in Spanish; translations are kept by their Spanish original, next to it
const LNG={en:'Inglés',fr:'Francés',de:'Alemán'};
const uniq=a=>[...new Set(a.filter(x=>typeof x==='string'&&x.trim()))];
const txAj=a=>uniq([a.portada.etiqueta,a.portada.titulo,a.portada.texto,a.aviso.texto,a.pie,a.info.horario]);
const txSec=s=>uniq([s.nombre,s.intro]);
const txDish=d=>uniq([d.nombre,d.descripcion,d.racion,d.etiqueta,...(d.textos||[]).map(c=>c[1]),...(d.variantes||[]).flatMap(g=>[g.nombre,...(g.opciones||[]).map(o=>o.nombre)])]);
function texts(){ // [title, [texts]] in menu order, each text once
  const seen=new Set(),only=a=>a.filter(x=>!seen.has(x)&&seen.add(x));
  return [['Portada e información',only(txAj(E.draft))],...E.secs.map(s=>[s.nombre,only([...txSec(s),...E.dishes.filter(d=>d.seccion_id===s.id).flatMap(txDish)])])].filter(g=>g[1].length)}
function translations(){const m={};for(const l in LNG){m[l]={};[E.draft,...E.secs,...E.dishes].forEach(h=>{const x=(h.i18n||{})[l]||{};for(const k in x)if(x[k])m[l][k]=x[k]});Object.assign(m[l],(E.edits||{})[l])}return m}
async function saveTexts(){const m=translations();
  const make=ts=>{const o={};for(const l in LNG){const x={};ts.forEach(s=>{const v=(m[l][s]||'').trim();if(v)x[s]=v});if(Object.keys(x).length)o[l]=x}return o};
  const flat=o=>JSON.stringify(Object.keys(o||{}).sort().map(l=>[l,Object.entries(o[l]).sort((a,b)=>a[0]<b[0]?-1:1)]));
  const jobs=[...E.secs.map(s=>['secciones',s,make(txSec(s))]),...E.dishes.map(d=>['platos',d,make(txDish(d))])].filter(([t,h,n])=>flat(h.i18n)!==flat(n));
  for(let i=0;i<jobs.length;i+=10)await Promise.all(jobs.slice(i,i+10).map(async([t,h,n])=>{chk(await sb.from(t).update({i18n:n}).eq('id',h.id));h.i18n=n}));
  E.draft.i18n=make(txAj(E.draft));E.edits=null}
function tabIdiomas(t){
  const on=Object.keys(LNG).filter(l=>E.draft.idiomas[l]===true);if(!on.includes(E.lng))E.lng=on[0];const l=E.lng;
  const m=translations(),gs=texts(),all=gs.flatMap(g=>g[1]),left=x=>all.filter(s=>!(m[x][s]||'').trim());
  const shown=[];
  t.innerHTML=`<div class="card"><h2>Idiomas de la carta</h2><p class="muted">El cliente ve la carta en el idioma de su móvil y puede cambiarlo. A cocina siempre le llega en español.</p>
    ${Object.entries(LNG).map(([k,n])=>F('idiomas.'+k,n+(E.draft.idiomas[k]===true?` · ${left(k).length?'faltan '+left(k).length+' textos':'completo'}`:''),{type:'sw'})).join('')}
    <p class="muted small" style="margin:0">Los botones y los alérgenos ya están traducidos. Lo que falte por traducir se ve en español.</p></div>
  ${l?`<div class="card"><h2>Traducciones</h2>
    <div class="chips">${on.map(k=>`<button class="chip${k===l?' on':''}" data-lng="${k}">${LNG[k]}</button>`).join('')}</div>
    <p class="muted" style="margin:0">Para traducir de golpe: copia lo que falta, pégaselo a Claude y pega aquí su respuesta. Repasa los nombres de los platos antes de guardar.</p>
    <div class="row"><button class="btn sm" id="txc">Copiar lo que falta</button><button class="btn sm" id="txp">Pegar traducciones</button>${sw('id="txf"',!!E.onlyLeft,'Ver solo lo que falta')}</div>
    ${gs.map(([g,ts])=>{const v=ts.filter(s=>!E.onlyLeft||!(m[l][s]||'').trim());return v.length?`<h3 class="txg">${esc(g)}</h3>${v.map(s=>{shown.push(s);const rows=Math.min(4,Math.max(s.split('\n').length,Math.ceil(s.length/48)));return `<label class="tx"><span>${esc(s)}</span><textarea class="i" rows="${rows}" maxlength="600" lang="${l}" data-tx="${shown.length-1}">${esc(m[l][s]||'')}</textarea></label>`}).join('')}`:''}).join('')||'<p class="muted">Está todo traducido.</p>'}</div>`:''}`;
  const put=(k,s,v)=>{E.edits=E.edits||{};(E.edits[k]=E.edits[k]||{})[s]=v;setDirty(true)};
  t.oninput=e=>{if(e.target.dataset.tx!=null)put(l,shown[+e.target.dataset.tx],e.target.value)};
  t.onchange=e=>{if(e.target.id==='txf')E.onlyLeft=e.target.checked;else if(!e.target.dataset.k)return;tabIdiomas(t)};
  t.onclick=async e=>{
    const c=e.target.closest('[data-lng]');if(c){E.lng=c.dataset.lng;return tabIdiomas(t)}
    if(e.target.id==='txc'){const o={};on.forEach(k=>{const f=left(k);if(f.length)o[k]=Object.fromEntries(f.map(s=>[s,'']))});
      if(!Object.keys(o).length)return toast('No falta nada por traducir');
      const txt=`Traduce la carta de un restaurante español. Rellena cada valor vacío con la traducción de su clave al idioma indicado (${Object.keys(o).map(k=>k+': '+LNG[k].toLowerCase()).join(', ')}). Que suene natural en una carta, sin inventar ingredientes. Deja igual los nombres propios y los platos que se conocen por su nombre. Respeta los saltos de línea y los asteriscos. Responde solo con el JSON.\n\n${JSON.stringify(o,null,1)}`;
      try{await navigator.clipboard.writeText(txt);toast('Copiado. Pégaselo a Claude')}catch(_){modal(`<h2>Copia este texto</h2><textarea class="i" rows="12" readonly>${esc(txt)}</textarea>`)}return}
    if(e.target.id==='txp'){modal('<h2>Pegar traducciones</h2><p class="muted">Pega la respuesta completa. Podrás revisarla antes de guardar.</p><textarea class="i" id="txj" rows="12"></textarea><div class="row" style="justify-content:flex-end"><button class="btn" id="txn">Cancelar</button><button class="btn pri" id="txk">Usar</button></div>');
      $('#txn').onclick=unmodal;$('#txk').onclick=()=>{const v=$('#txj').value;let o;try{o=JSON.parse(v.slice(v.indexOf('{'),v.lastIndexOf('}')+1))}catch(_){return toast('No se entiende el texto pegado. Tiene que ser el JSON completo.')}
        const known=new Set(all);let n=0;for(const k in LNG)for(const s in (o[k]||{}))if(known.has(s)&&typeof o[k][s]==='string'&&o[k][s].trim()){put(k,s,o[k][s].trim());n++}
        if(!n)return toast('No hay ninguna traducción que corresponda a esta carta');unmodal();tabIdiomas(t);toast(`${n} traducciones listas. Revísalas y guarda.`)}}
  }}

function tabFunciones(t){const D=E.draft;t.oninput=t.onchange=null;
  t.innerHTML=`<div class="card"><h2>Qué puede hacer el cliente</h2>
   ${F('funciones.pedidos','Pedir desde la mesa (envía el pedido a la pantalla de cocina)',{type:'sw'})}
   ${F('funciones.codigo_qr','Pedir solo escaneando el QR de la mesa (cada QR lleva un código secreto)',{type:'sw'})}
   <p class="muted small" style="margin:0">Actívalo cuando las mesas ya tengan puestos los QR con código: los antiguos dejarán de servir para pedir.</p>
   ${F('funciones.llamar_camarero','Botón «Llamar al camarero» (el aviso sale en la pantalla de cocina)',{type:'sw'})}
   ${F('funciones.pedir_cuenta','Botón «Pedir la cuenta» (el aviso sale en la pantalla de cocina)',{type:'sw'})}
   ${F('funciones.alergenos','Filtro de alérgenos (los alérgenos de cada plato se muestran siempre)',{type:'sw'})}
   ${F('funciones.musica','Música al ver los vídeos',{type:'sw'})}
   <div class="row"><span class="muted small grow">Música: ${D.musica?'pista propia subida':'banda sonora por defecto'}</span>
    <label class="btn sm">Subir MP3<input type="file" id="mf" accept="audio/mpeg" hidden></label>${D.musica?'<button class="btn sm" id="mx">Usar la de por defecto</button>':''}</div>
   <p class="muted small" style="margin:0">Usa solo música con licencia para uso público en el local.</p></div>
  <div class="card"><h2>Mesas</h2><p class="muted">Cada mesa tiene su QR (en la pantalla «Mesas» del personal). Al escanearlo, el pedido llega a cocina con el número de mesa.</p>
   ${F('mesas','Número de mesas',{num:1,max:3})}</div>`;
  t.onclick=e=>{if(e.target.id==='mx'){setK('musica','');body()}};
  $('#mf').onchange=async()=>{const f=$('#mf').files[0];if(!f)return;if(f.size>15*1024*1024)return toast('La canción pesa demasiado (máx. 15 MB)');
    toast('Subiendo música…');try{const path=`${E.R.id}/musica/${Date.now()}.mp3`;chk(await sb.storage.from('medios').upload(path,f,{contentType:'audio/mpeg',cacheControl:'31536000'}));setK('musica',path);body();toast('Música lista. Pulsa Guardar.')}catch(e){fail(e)}}}

// ---------- tab: legal ----------
function tabLegal(t){t.oninput=t.onchange=t.onclick=null;
  t.innerHTML=`<div class="card"><h2>Datos del titular</h2><p class="muted">Se usan en el aviso legal y la política de privacidad de su carta (LSSI y RGPD).</p>
   <div class="grid2">${F('legal.titular','Razón social o nombre',{max:120})}${F('legal.nif','NIF / CIF',{max:20})}</div>
   ${F('legal.domicilio','Domicilio',{max:200})}
   <div class="grid2">${F('legal.email','Email de contacto',{max:120})}${F('legal.telefono','Teléfono',{max:30})}</div>
   ${F('legal.registro','Registro Mercantil (si es sociedad)',{max:200})}</div>`}

// ---------- tab: account ----------
async function tabCuenta(t){t.oninput=t.onchange=null;
  t.innerHTML=`<div class="card"><h2>Restaurante</h2>
   <div class="grid2"><label class="f">Nombre interno<input class="i" id="cn" maxlength="80" value="${esc(E.R.nombre)}"></label>
   <label class="f">Estado<select class="i" id="ce">${[['activo','Activo'],['prueba','Prueba (en preparación)'],['suspendido','Suspendido (la carta no se muestra)']].map(([k,l])=>`<option value="${k}"${E.R.estado===k?' selected':''}>${l}</option>`).join('')}</select></label></div>
   <label class="f">Enlace de la carta<span class="h">Si lo cambias, los QR impresos dejan de funcionar.</span><input class="i" id="cs" maxlength="40" value="${esc(E.R.slug)}"></label>
   <div class="row"><span class="grow"></span><button class="btn pri" id="ck">Guardar</button></div></div>
  <div class="card"><h2>Personal del restaurante</h2><p class="muted">Pueden entrar en Cocina y Mesas de este restaurante, nada más. Crea también su usuario en Supabase › Authentication › Users con el mismo email.</p>
   <div id="pl"><i class="spin"></i></div><div class="row"><input class="i grow" id="pe" type="email" placeholder="cocina@restaurante.es"><button class="btn" id="pa">Añadir</button></div></div>
  <div class="card"><h2>Borrar restaurante</h2><p class="muted">Se borran su carta y sus pedidos. No se puede deshacer.</p><div class="row"><button class="btn dan" id="cx">Borrar ${esc(E.R.nombre)}</button></div></div>`;
  const pl=async()=>{try{const ps=chk(await sb.from('personal').select('email').eq('restaurante_id',E.R.id).order('email'));
    $('#pl').innerHTML=ps.length?ps.map(p=>`<div class="row" style="padding:4px 0"><span class="grow">${esc(p.email)}</span><button class="btn sm dan" data-px="${esc(p.email)}">Quitar</button></div>`).join(''):'<p class="muted small" style="margin:0">Nadie todavía.</p>'}catch(e){fail(e)}};pl();
  t.onclick=async e=>{
    if(e.target.id==='ck'){const nombre=$('#cn').value.trim(),slug=$('#cs').value.trim(),estado=$('#ce').value;
      if(!nombre)return toast('Escribe el nombre');if(!/^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/.test(slug))return toast('El enlace solo admite minúsculas, números y guiones');
      if(slug!==E.R.slug&&!await ask('¿Cambiar el enlace?','Los QR que ya estén impresos dejarán de funcionar.','Cambiar',false))return;
      try{chk(await sb.from('restaurantes').update({nombre,slug,estado}).eq('id',E.R.id));Object.assign(E.R,{nombre,slug,estado});toast('Guardado');shell();paintTabs();body()}catch(e){fail(e)}return}
    if(e.target.id==='pa'){const em=$('#pe').value.trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return toast('Escribe un email válido');
      try{chk(await sb.from('personal').insert({email:em,restaurante_id:E.R.id}));$('#pe').value='';pl();toast('Añadido')}catch(e){fail(e)}return}
    const px=e.target.closest('[data-px]');if(px){try{chk(await sb.from('personal').delete().eq('restaurante_id',E.R.id).eq('email',px.dataset.px));pl()}catch(e){fail(e)}return}
    if(e.target.id==='cx'){const typed=prompt(`Para borrar, escribe el nombre exacto: ${E.R.nombre}`);if(typed!==E.R.nombre)return typed!=null&&toast('El nombre no coincide');
      try{chk(await sb.from('restaurantes').delete().eq('id',E.R.id));E=null;toast('Restaurante borrado');location.hash=''}catch(e){fail(e)}}}}

sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&!S.dev)login()});
start();
})();
