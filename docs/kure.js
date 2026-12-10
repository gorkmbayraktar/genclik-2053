const API='https://zkcrmiixgrtznvmkllju.supabase.co/functions/v1/api/';
const $=id=>document.getElementById(id),cv=$('c'),g=cv.getContext('2d'),N=120;
let photos=[];
const pts=Array.from({length:N},(_,k)=>{const y=1-2*(k+.5)/N,r=Math.sqrt(1-y*y),a=k*2.399963;return[r*Math.cos(a),y,r*Math.sin(a)]});
let ax=.2,ay=0,last=null,moved=0,drawn=[];
const pos=e=>[e.clientX,e.clientY];
cv.onpointerdown=e=>{last=pos(e);moved=0;cv.setPointerCapture(e.pointerId)};
cv.onpointermove=e=>{if(!last)return;const[x,y]=pos(e);ay+=(x-last[0])*.008;ax-=(y-last[1])*.008;moved+=Math.hypot(x-last[0],y-last[1]);last=[x,y]};
cv.onpointercancel=()=>last=null;
cv.onpointerup=e=>{last=null;if(moved>8)return;const b=cv.getBoundingClientRect(),x=(e.clientX-b.left)*900/b.width,y=(e.clientY-b.top)*900/b.height;
 for(let i=drawn.length-1;i>=0;i--){const d=drawn[i];if(Math.hypot(x-d.x,y-d.y)<d.r){open(d.im);break}}};
// Önce önizleme görünür, büyük hali inince onun yerine geçer.
let selected;
function open(im){
  selected=im.dataset.id;
  $('big').src=im.src;$('box').style.display='flex';
  const full=new Image(),id=selected;
  full.onload=()=>{if(selected===id)$('big').src=full.src};
  full.src=API+'image/photo/'+id;
}
$('close').onclick=()=>{selected=null;$('box').style.display='none'};
function loop(){g.clearRect(0,0,900,900);if(!last&&$('box').style.display!=='flex')ay+=.003;
 drawn=pts.map(([x,y,z],k)=>{const X=x*Math.cos(ay)+z*Math.sin(ay),Z=-x*Math.sin(ay)+z*Math.cos(ay),Y=y*Math.cos(ax)-Z*Math.sin(ax),D=y*Math.sin(ax)+Z*Math.cos(ax);return{x:450+X*380,y:450+Y*380,D,r:22+24*(D+1)/2,im:photos[k%photos.length]}}).sort((a,b)=>a.D-b.D)
   .filter(d=>d.im.complete&&d.im.naturalWidth);
 for(const d of drawn){const im=d.im;const s=Math.min(im.naturalWidth,im.naturalHeight);g.save();g.globalAlpha=.2+.8*(d.D+1)/2;g.beginPath();g.arc(d.x,d.y,d.r,0,7);g.clip();g.drawImage(im,(im.naturalWidth-s)/2,(im.naturalHeight-s)/2,s,s,d.x-d.r,d.y-d.r,2*d.r,2*d.r);g.restore()}
 requestAnimationFrame(loop)}
async function start(){
  const response=await fetch(API+'event');
  if(!response.ok)throw Error();
  const list=(await response.json()).photos;
  if(!list.length){
    cv.hidden=true;
    $('note').innerHTML='Henüz fotoğraf yok. <a href="./">İlk fotoğrafı sen ekle</a>';
    return;
  }
  // Rastgele sırala (Fisher–Yates), ilk 120'yi al.
  for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
  photos=list.slice(0,N).map(p=>{const im=new Image();im.dataset.id=p.id;im.src=API+'image/thumb/'+p.id;return im});
  $('note').textContent='Çevirin, bir fotoğrafa dokunun';
  loop();
}
start().catch(()=>{cv.hidden=true;$('note').textContent='Fotoğraflar yüklenemedi. Sayfayı yenileyip tekrar dene.'});
