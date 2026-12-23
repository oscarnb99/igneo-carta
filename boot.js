/* Loads one restaurant's menu (?r=its-slug) from the platform, dresses the page
   in its brand, then starts the menu. Without a platform (config.js empty) it
   shows the demo menu from data.js. */
(async()=>{
const S=window.SUPA||{},$=s=>document.querySelector(s),esc=Brand.esc,T=Idioma.T,tr=Idioma.tr;
document.documentElement.classList.add('loading');
const BASE=new URL('.',document.currentScript?document.currentScript.src:location.href).href;
const qs=new URLSearchParams(location.search);
const slug=(qs.get('r')||S.demo||'brasa-y-sal').toLowerCase().replace(/[^a-z0-9-]/g,'');
const preview=qs.has('preview');
const load=src=>new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('No carga '+src));document.body.appendChild(s)});
const closed=(t,p)=>{document.documentElement.classList.remove('loading');document.body.innerHTML=`<div class="closed"><div><h1>${esc(t)}</h1><p>${esc(p)}</p></div></div>`};

// ---------- read the restaurant ----------
let sb=null,R,secs,dishes;
async function fetchAll(){
  const r=await sb.from('restaurantes').select('id,slug,nombre,estado,ajustes').eq('slug',slug).maybeSingle();
  if(r.error)throw r.error;if(!r.data)return null;
  const [s,p]=await Promise.all([sb.from('secciones').select('*').eq('restaurante_id',r.data.id).order('orden'),
                                 sb.from('platos').select('*').eq('restaurante_id',r.data.id).order('orden')]);
  if(s.error)throw s.error;if(p.error)throw p.error;return {R:r.data,secs:s.data,dishes:p.data}}
// names in Spanish are kept (es): that is what the kitchen reads
const opts=(v,i)=>(Array.isArray(v)?v:[]).map(g=>({...g,nombre:tr(i,g.nombre),opciones:(g.opciones||[]).map(o=>({...o,nombre:tr(i,o.nombre),es:o.nombre}))}));
function toMenu(secs,dishes){
  return secs.filter(s=>s.visible).map(s=>({id:'s-'+s.id,name:tr(s.i18n,s.nombre),lead:tr(s.i18n,s.intro),
    dishes:dishes.filter(d=>d.seccion_id===s.id&&d.visible).map((d,k)=>({id:d.id,name:tr(d.i18n,d.nombre),es:d.nombre,desc:tr(d.i18n,d.descripcion),price:+d.precio,unit:tr(d.i18n,d.racion),badge:tr(d.i18n,d.etiqueta),
      cues:Array.isArray(d.textos)?d.textos.filter(c=>Array.isArray(c)&&c.length===2).map(c=>[c[0],tr(d.i18n,c[1])]):[],hero:+d.hero||3,seed:k+1,alg:d.alergenos||[],dietas:d.dietas||[],
      video:d.video,poster:d.poster,agotado:!!d.agotado,variantes:opts(d.variantes,d.i18n),extras:d.extras||[]}))})).filter(s=>s.dishes.length)}
try{
  if(S.url&&S.key){
    if(!window.supabase)await load('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js');
    sb=window.SB=window.supabase.createClient(S.url,S.key);
    const all=await fetchAll();
    if(!all)return closed('Carta no encontrada','Revisa el enlace o pregunta en el restaurante.');
    ({R,secs,dishes}=all);
    if(R.estado==='suspendido'&&!preview&&!/^#(cocina|mesas|reservas)$/.test(location.hash))return closed(R.nombre,'Esta carta no está disponible en este momento.');
    Idioma.setup(R.ajustes,preview);window.MENU=toMenu(secs,dishes);
  }else{
    // demo without a platform: the example menu shipped with the page
    await load(BASE+'data.js');
    R={id:'demo',slug:'brasa-y-sal',nombre:'Brasa & Sal',estado:'activo',ajustes:{marca:{nombre:'Brasa & Sal'},portada:{videos:['chuleton','cascada','difuoco','volcan','neon','valenciana'],texto:'Aquí la carta no se lee: se mira, se escucha y se siente.'},funciones:{llamar_camarero:true,pedir_cuenta:true},idiomas:{en:true,fr:true,de:true},pie:'Restaurante de demostración.'}};
    window.MENU=window.MENU.map(s=>({...s,dishes:s.dishes.map(d=>({...d,alg:(window.DISH_ALG||{})[d.id]||[],video:`spots/${d.id}.mp4`,poster:`spots/${d.id}.jpg`}))}));
  }
}catch(e){console.error(e);return closed('Sin conexión','No hemos podido cargar la carta. Comprueba la conexión e inténtalo de nuevo.')}

// ---------- dress the page ----------
const byMedia={};
const index=()=>{window.MENU.forEach(s=>s.dishes.forEach(d=>{byMedia[d.id]=d}))};index();
window.SRC=id=>Brand.media(byMedia[id]&&byMedia[id].video);
window.POS=id=>Brand.media(byMedia[id]&&byMedia[id].poster);
window.R=R;window.QR_BASE=BASE+'?r='+encodeURIComponent(R.slug);
function paintBrand(aj){
  aj=Brand.apply(aj);R.ajustes=aj;Idioma.setup(aj,preview);const L=s=>tr(aj.i18n,s||'');const name=aj.marca.nombre||R.nombre;
  window.LEGAL={...aj.legal,nombre:name};
  window.BGM=aj.musica?Brand.media(aj.musica):'orquesta.mp3';
  window.FEAT=aj.funciones;window.MESAS=Math.max(1,Math.min(300,Math.floor(+aj.mesas)||12));
  document.title=name+' · '+T('Carta');Idioma.paint();
  $('#cvlangs').innerHTML=Idioma.on.length?['es',...Idioma.on].map(l=>`<button type="button" data-lang="${l}" lang="${l}" aria-label="${Idioma.NAMES[l]}" aria-pressed="${l===Idioma.lang}">${l.toUpperCase()}</button>`).join(''):'';
  document.querySelectorAll('[data-brand=logo]').forEach(el=>el.innerHTML=Brand.logoHTML(aj,R.nombre));
  const P=aj.portada;
  $('#cveye').textContent=L(P.etiqueta);$('#cveye').hidden=!P.etiqueta;
  // title: one line per row, *word* in the accent style
  $('#cvh').innerHTML=String(L(P.titulo)||name).split('\n').filter(Boolean).map((l,i)=>{const m=/^\*(.*)\*$/.exec(l.trim());
    return `<span class="rise" style="animation-delay:${.5+i*.15}s">${m?`<em>${esc(m[1])}</em>`:esc(l)}</span>`}).join('');
  $('#cvp').textContent=L(P.texto);
  window.REEL=(P.videos||[]).filter(id=>byMedia[id]);if(!window.REEL.length)window.REEL=Object.keys(byMedia).slice(0,6);
  const cl=document.documentElement.classList;
  cl.toggle('no-pedidos',!aj.funciones.pedidos);cl.toggle('no-avisos',!(aj.funciones.llamar_camarero||aj.funciones.pedir_cuenta));cl.toggle('no-alg',!aj.funciones.alergenos);cl.toggle('no-musica',!aj.funciones.musica);
  cl.toggle('no-portada',P.activa===false);
  const n=$('#notice');n.hidden=!(aj.aviso.activo&&aj.aviso.texto);n.textContent=L(aj.aviso.texto);
  $('#pie').textContent=L(aj.pie);
  const I=aj.info,link=(u,t)=>/^https:\/\//.test(u||'')?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`:'';
  const soc=[['instagram','Instagram'],['facebook','Facebook'],['tiktok','TikTok'],['web','Web']].map(([k,t])=>link(I[k],t)).filter(Boolean);
  $('#about').innerHTML=[
    I.horario?`<div><h3>${T('Horario')}</h3><p>${esc(L(I.horario))}</p></div>`:'',
    (I.direccion||I.telefono)?`<div><h3>${T('Dónde estamos')}</h3><p>${esc(I.direccion)}${I.telefono?`\n<a href="tel:${esc(I.telefono.replace(/[^\d+]/g,''))}">${esc(I.telefono)}</a>`:''}${I.mapa?'\n'+link(I.mapa,T('Cómo llegar')):''}</p></div>`:'',
    soc.length?`<div><h3>${T('Síguenos')}</h3><div class="soc">${soc.join('')}</div></div>`:''].join('');
  const og=(p,c)=>{let m=document.querySelector(`meta[property="${p}"]`);if(!m){m=document.createElement('meta');m.setAttribute('property',p);document.head.appendChild(m)}m.content=c};
  og('og:title',aj.marca.og_titulo||name);og('og:description',aj.marca.og_texto||'');
  return aj}
paintBrand(R.ajustes);
window.paintBrand=paintBrand;

// ---------- start the menu ----------
try{await load(BASE+'music.js');await load(BASE+'app.js');await load(BASE+'cover.js');await load(BASE+'ops.js')}
catch(e){console.error(e);return closed('Sin conexión','No hemos podido cargar la carta. Inténtalo de nuevo.')}
document.documentElement.classList.remove('loading');

// the guest picks a language: same page, same order, other words
document.addEventListener('click',e=>{const b=e.target.closest('[data-lang]');if(!b)return;
  Idioma.choose(b.dataset.lang);Idioma.setup(R.ajustes);
  if(sb)window.MENU=toMenu(secs,dishes);index();paintBrand(R.ajustes);IG.unsheet();IG.setMenu(window.MENU);dispatchEvent(new Event('idioma'))});

// ---------- the admin panel's live preview ----------
if(preview)addEventListener('message',e=>{if(e.origin!==location.origin||!e.data)return;
  if(e.data.type==='ajustes')paintBrand(Brand.merge(R.ajustes,e.data.ajustes));
  if(e.data.type==='recargar')refresh()});

// ---------- changes made in the panel reach open menus by themselves ----------
let t=0;
async function refresh(){try{const all=await fetchAll();if(!all)return;
  R.nombre=all.R.nombre;R.estado=all.R.estado;
  if(R.estado==='suspendido'&&!preview&&!/^#(cocina|mesas|reservas)$/.test(location.hash))return location.reload();
  secs=all.secs;dishes=all.dishes;Idioma.setup(all.R.ajustes,preview);window.MENU=toMenu(secs,dishes);index();paintBrand(all.R.ajustes);window.IG&&IG.setMenu(window.MENU)}catch(e){}}
if(sb){
  const later=()=>{clearTimeout(t);t=setTimeout(refresh,700)};
  sb.channel('carta-'+R.id)
    .on('postgres_changes',{event:'*',schema:'public',table:'platos',filter:`restaurante_id=eq.${R.id}`},later)
    .on('postgres_changes',{event:'*',schema:'public',table:'secciones',filter:`restaurante_id=eq.${R.id}`},later)
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'restaurantes',filter:`id=eq.${R.id}`},later)
    .subscribe();
}
})();
