// Servidor local para las pruebas: sirve la carta y entrega un config.js vacío, así la carta
// funciona en modo demostración (todo en este navegador) y no toca la base de datos real.
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(process.argv[2]||path.join(__dirname,"..")),port=+process.argv[3]||5173;
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.jpg':'image/jpeg','.mp4':'video/mp4','.mp3':'audio/mpeg'};
http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
  if(p==='/config.js'){r.writeHead(200,{'content-type':T['.js']});return r.end('window.SUPA={url:"",key:""};')}
  const f=path.join(root,p);if(!f.startsWith(root))return r.end();
  fs.stat(f,(e,st)=>{if(e){r.writeHead(404);return r.end('nf')}
    const range=q.headers.range;const type=T[path.extname(f)]||'application/octet-stream';
    if(range){const [s,en]=range.replace('bytes=','').split('-');const a=+s,b=en?+en:st.size-1;r.writeHead(206,{'content-type':type,'content-range':`bytes ${a}-${b}/${st.size}`,'accept-ranges':'bytes','content-length':b-a+1});return fs.createReadStream(f,{start:a,end:b}).pipe(r)}
    r.writeHead(200,{'content-type':type,'content-length':st.size});fs.createReadStream(f).pipe(r)})}).listen(port,()=>console.log('listening '+port));
