/* Each restaurant's look: palette, fonts, logo and texts, from its "ajustes".
   Shared by the menu and by the admin panel's live preview. */
window.Brand=(()=>{
const FONTS_H=['Anton','Bebas Neue','Oswald','Archivo Black','Abril Fatface','Playfair Display','DM Serif Display','Fraunces','Cormorant Garamond','Montserrat','Poppins'];
const FONTS_B=['Inter','DM Sans','Lato','Poppins','Nunito','Work Sans','Source Sans 3','Montserrat','Lora','Merriweather'];
const PRESETS={
  brasa:      {nombre:'Brasa',        paleta:{fondo:'#0c0a09',tarjeta:'#17120f',texto:'#fff4e6',suave:'#bfae9b',acento:'#ff4d1a',sobreAcento:'#ffffff'},tipos:{titulos:'Anton',textos:'Inter'}},
  mediterraneo:{nombre:'Mediterráneo',paleta:{fondo:'#f6f1e7',tarjeta:'#ffffff',texto:'#1d2a3a',suave:'#5f6b78',acento:'#1f5fa8',sobreAcento:'#ffffff'},tipos:{titulos:'DM Serif Display',textos:'DM Sans'}},
  trattoria:  {nombre:'Trattoria',    paleta:{fondo:'#fbf5ea',tarjeta:'#fffdf8',texto:'#2b1d14',suave:'#7a6556',acento:'#b3261e',sobreAcento:'#ffffff'},tipos:{titulos:'Playfair Display',textos:'Lato'}},
  huerta:     {nombre:'Huerta',       paleta:{fondo:'#10160f',tarjeta:'#182016',texto:'#eef3e6',suave:'#a3b096',acento:'#8bc34a',sobreAcento:'#0f160c'},tipos:{titulos:'Fraunces',textos:'Work Sans'}},
  noche:      {nombre:'Noche',        paleta:{fondo:'#0a0a12',tarjeta:'#14141f',texto:'#f3f0ff',suave:'#a29fbf',acento:'#e0218a',sobreAcento:'#ffffff'},tipos:{titulos:'Bebas Neue',textos:'Poppins'}},
  nordico:    {nombre:'Nórdico',      paleta:{fondo:'#ffffff',tarjeta:'#f3f3f1',texto:'#111111',suave:'#6b6b6b',acento:'#111111',sobreAcento:'#ffffff'},tipos:{titulos:'Archivo Black',textos:'Inter'}},
  dorado:     {nombre:'Dorado',       paleta:{fondo:'#0e0d0b',tarjeta:'#1a1814',texto:'#f5ecd7',suave:'#b4a888',acento:'#c9a24a',sobreAcento:'#15120a'},tipos:{titulos:'Cormorant Garamond',textos:'Montserrat'}}
};
const DEF={
  marca:{nombre:'',logo:'',punto:true,og_titulo:'',og_texto:''},
  paleta:PRESETS.brasa.paleta, tipos:PRESETS.brasa.tipos,
  portada:{activa:true,etiqueta:'Experiencia inmersiva',titulo:'Vive\nlos platos\n*antes de*\n*probarlos.*',texto:'',videos:[]},
  funciones:{pedidos:true,codigo_qr:false,llamar_camarero:false,pedir_cuenta:false,alergenos:true,musica:true},
  musica:'',
  mesas:12,
  idiomas:{en:false,fr:false,de:false}, i18n:{},
  info:{horario:'',direccion:'',mapa:'',telefono:'',instagram:'',facebook:'',tiktok:'',web:''},
  aviso:{activo:false,texto:''},
  pie:'',
  legal:{titular:'',nif:'',domicilio:'',email:'',telefono:'',registro:''}
};
const isObj=o=>o&&typeof o==='object'&&!Array.isArray(o);
function merge(a,b){const o={...a};if(!isObj(b))return o;for(const k in b){o[k]=isObj(a[k])&&isObj(b[k])?merge(a[k],b[k]):b[k]}return o}
// older restaurants kept the number of tables under the (now removed) bookings settings
const full=aj=>{const o=merge(DEF,aj||{});if(aj&&aj.mesas==null&&aj.reservas&&+aj.reservas.mesas)o.mesas=+aj.reservas.mesas;return o};
const hex=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:null;
function lum(c){c=hex(c)||'#000000';const v=[1,3,5].map(i=>{const x=parseInt(c.slice(i,i+2),16)/255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]}
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// where a video, picture or song lives: demo files next to the page, or the platform's storage
function media(p){p=String(p||'');if(!p)return '';if(/^(https:|data:|blob:)/.test(p)||/^spots\/|^orquesta\.mp3$/.test(p))return p;
  const S=window.SUPA||{};return S.url?`${S.url}/storage/v1/object/public/medios/${p.split('/').map(encodeURIComponent).join('/')}`:''}
function fonts(t){const fam=[...new Set([t.titulos,t.textos])].filter(f=>FONTS_H.includes(f)||FONTS_B.includes(f));
  let l=document.getElementById('brandfonts');if(!l){l=document.createElement('link');l.id='brandfonts';l.rel='stylesheet';document.head.appendChild(l)}
  const href='https://fonts.googleapis.com/css2?'+fam.map(f=>'family='+f.replace(/ /g,'+')+':wght@400;500;600;700').join('&')+'&display=swap';if(l.href!==href)l.href=href}
function apply(aj,root=document.documentElement){aj=full(aj);const p=aj.paleta,st=root.style;
  const set=(k,v,d)=>st.setProperty(k,hex(v)||d);
  set('--bg',p.fondo,'#0c0a09');set('--card',p.tarjeta,'#17120f');set('--ink',p.texto,'#fff4e6');set('--mut',p.suave,'#bfae9b');set('--fire',p.acento,'#ff4d1a');set('--on',p.sobreAcento,'#ffffff');
  const light=lum(p.fondo)>.4;st.setProperty('color-scheme',light?'light':'dark');
  st.setProperty('--ok',light?'#1a7f4b':'#7ee2a8');st.setProperty('--warn',light?'#9a6400':'#ffcf70');st.setProperty('--bad',light?'#c62828':'#ff6b6b');
  const q=f=>`'${String(f).replace(/'/g,'')}'`;
  st.setProperty('--fh',`${q(aj.tipos.titulos)},Impact,serif`);st.setProperty('--fb',`${q(aj.tipos.textos)},system-ui,sans-serif`);
  fonts(aj.tipos);
  const tc=document.querySelector('meta[name=theme-color]')||document.head.appendChild(Object.assign(document.createElement('meta'),{name:'theme-color'}));tc.content=hex(p.fondo)||'#000';
  return aj}
function logoHTML(aj,nombre){aj=full(aj);const n=aj.marca.nombre||nombre||'';
  return aj.marca.logo?`<img src="${esc(media(aj.marca.logo))}" alt="${esc(n)}">`:`${esc(n)}${aj.marca.punto?'<b>.</b>':''}`}
return {DEF,PRESETS,FONTS_H,FONTS_B,merge,full,apply,logoHTML,media,lum,esc};
})();
