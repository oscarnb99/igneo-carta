(()=>{
const cv=document.getElementById('cover'),v=document.getElementById('cvv');
const reel=window.REEL||[];let k=0,done=false;
const SRCF=window.SRC||(id=>`spots/${id}.mp4`);
function play(){if(!reel.length)return;v.classList.remove('on');setTimeout(()=>{if(done)return;v.src=SRCF(reel[k%reel.length]);k++;v.play().catch(()=>{})},k?350:0)}
v.addEventListener('playing',()=>v.classList.add('on'));v.addEventListener('ended',play);
document.body.style.overflow='hidden';play();
function lift(){if(done)return;done=true;try{Music.unlock();Music.hit()}catch(e){}cv.classList.remove('drag');cv.style.transform='';cv.classList.add('up');
 setTimeout(()=>{cv.style.display='none';v.pause();v.removeAttribute('src');v.load();document.body.style.overflow=''},950)}
let y0=null,dy=0;
cv.addEventListener('touchstart',e=>{y0=e.touches[0].clientY;dy=0;cv.classList.add('drag')},{passive:true});
cv.addEventListener('touchmove',e=>{if(y0==null)return;e.preventDefault();dy=Math.min(0,e.touches[0].clientY-y0);cv.style.transform=`translateY(${dy}px)`},{passive:false});
cv.addEventListener('touchend',()=>{cv.classList.remove('drag');if(dy<-50)lift();else cv.style.transform='';y0=null});
cv.addEventListener('wheel',e=>{e.preventDefault();if(e.deltaY>8)lift()},{passive:false});
let my=null;cv.addEventListener('mousedown',e=>{my=e.clientY});addEventListener('mouseup',e=>{if(my!=null&&e.clientY-my<-40)lift();my=null});
document.getElementById('go').addEventListener('click',lift);
addEventListener('keydown',e=>{if(!done&&!(e.target.closest&&e.target.closest('.langs'))&&['ArrowDown','ArrowUp',' ','Enter','PageDown'].includes(e.key)){e.preventDefault();lift()}});
})();
