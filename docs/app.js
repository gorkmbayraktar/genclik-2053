const $ = s => document.querySelector(s);
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(act,label,black=false)=>'<button data-act="'+act+'" class="'+(black?'black':'')+'">'+label+'</button>';
const empty=(icon,title,note)=>'<div class="empty"><b aria-hidden="true">'+icon+'</b><div><strong>'+title+'</strong><p>'+note+'</p></div></div>';
let state={},mode,next,shown='';
const API='https://zkcrmiixgrtznvmkllju.supabase.co/functions/v1/api/';
async function api(path,data){
  const headers={},token=localStorage.getItem('g2053-token');
  if(token)headers.Authorization='Bearer '+token;
  if(data!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(API+path,data===undefined?{headers}:{method:'POST',headers,body:JSON.stringify(data)});
  const result=await response.json().catch(()=>({}));
  if(result.token)localStorage.setItem('g2053-token',result.token);
  if(response.ok&&path==='logout')localStorage.removeItem('g2053-token');
  if(!response.ok)throw Error(result.error||'İşlem tamamlanamadı.');
  return result;
}
function avatar(type,id,has,name){
  return has?'<img class="avatar" alt="" src="'+API+'image/'+type+'/'+id+'">':'<span class="avatar">'+esc(name?.slice(0,1))+'</span>';
}
function nameBlock(name,linkedin){
  return '<span class="who"><span>'+name+'</span>'+(linkedin?'<a href="'+esc(linkedin)+'" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>':'')+'</span>';
}
function removeButton(photo){
  return state.admin || localStorage.getItem('g2053-delete-'+photo.id)
    ? '<button data-remove="'+photo.id+'">'+(state.admin?'Fotoğrafı sil':'Fotoğrafımı sil')+'</button>' : '';
}
function teamCard(t){
  const owner=state.own?.id===t.id;
  const people=t.members.map(m=>'<div class="person">'+avatar('portrait',m.id,m.photo,m.name)+nameBlock(esc(m.name),m.linkedin)+(owner?'<button data-member-edit="'+m.id+'">Düzenle</button><button data-member-remove="'+m.id+'">Çıkar</button>':'')+'</div>').join('');
  const controls=owner?'<div class="actions">'+button('edit','Takımı düzenle')+button('captain-photo','Kaptanı düzenle')+button('member','Üye ekle')+'<button data-own-delete>Takımımı sil</button></div>':'';
  return '<details class="card team-card" data-team="'+t.id+'"><summary>'+(t.logo?'<img class="team-logo" src="'+API+'image/logo/'+t.id+'" alt="Takım logosu">':'')+esc(t.name)+'</summary><div class="person">'+avatar('captain',t.id,t.portrait,t.captain)+nameBlock(esc(t.captain)+' · Kaptan',t.linkedin)+'</div>'+people+controls+adminTeamControls(t)+'</details>';
}
async function refresh(){
  const expanded=new Set(Array.from(document.querySelectorAll('.team-card[open]'),el=>el.dataset.team));
  state=await api('event');
  shown=JSON.stringify(state);
  $('#account').innerHTML=state.user && state.own
    ? button('account','Kaptan hesabı')+button('roster','Takımım',true)
    : button('team','Takım ekle',true);
  adminHeader();
  $('#count').textContent=state.photos.length+' fotoğraf';
  $('#photos').innerHTML=state.photos.length?state.photos.map(p=>'<article class="card"><button class="photo" data-photo="'+p.id+'" aria-label="Fotoğrafı büyüt"><img class="thumb" loading="lazy" alt="'+esc(p.caption||'Hackathon fotoğrafı')+'" src="'+API+'image/photo/'+p.id+'"></button><p>'+esc(p.caption)+'</p>'+removeButton(p)+'</article>').join(''):empty('▧','İlk kareyi sen paylaş','Katılımcıların yüklediği fotoğraflar burada bir araya gelir.');
  $('#teams').innerHTML=state.teams.length?state.teams.map(teamCard).join(''):empty('✳','Henüz takım oluşturulmadı','Takım kaptanları ekiplerini bu bölümde tanıtabilir.');
  document.querySelectorAll('.team-card').forEach(el=>{el.open=expanded.has(el.dataset.team)});
}
function input(label,name,type='text',required=true,max=80){
  return '<label>'+label+'<input name="'+name+'" type="'+type+'" '+(required?'required ':'')+' maxlength="'+max+'" '+(type==='file'?'accept="image/jpeg,image/png"':'')+'></label>';
}
const linkedinInput=()=>input('LinkedIn linki (isteğe bağlı)','linkedin','text',false,200);
function teamPanel(){
  next='team';
  $('#title').textContent=state.own?'Takım yönetimi':'Takım ekle';
  $('#error').textContent='';
  const actions=!state.user
    ? button('login','Kaptan girişi',true)+button('register','Kaptan kaydı')
    : (state.own?button('edit','Takımı düzenle',true)+button('member','Üye ekle')+button('captain-photo','Kaptanı düzenle'):button('create','Takım eklemeye devam et',true))+button('logout','Çıkış yap');
  $('#inside').innerHTML='<p>Sadece takım kaptanları takım oluşturabilir ve kendi takımlarını düzenleyebilir.</p><div class="actions">'+actions+'</div>';
  if(state.own)$('#inside').insertAdjacentHTML('beforeend',button('roster','Üyeleri yönet'));
  if(!$('#modal').open)$('#modal').showModal();
}
function openForm(action,memberId){
  if(action==='account' && state.user && state.own){
    $('#title').textContent='Kaptan hesabı';
    $('#error').textContent='';
    $('#inside').innerHTML='<p>'+esc(state.user)+'</p><div class="actions">'+button('captain-photo','Kaptan profilini düzenle')+button('logout','Çıkış yap')+'</div>';
    if(!$('#modal').open)$('#modal').showModal();
    return;
  }
  if(action==='roster' && state.own){
    if($('#modal').open)$('#modal').close();
    const card=document.querySelector('.team-card[data-team="'+state.own.id+'"]');
    card.open=true;card.scrollIntoView({block:'center'});card.querySelector('summary').focus();return;
  }
  if(action==='team'){teamPanel();return}
  if(!state.user && !['login','register','photo','forgot','reset'].includes(action)){next=action;action='login'}
  mode=action;
  const titles={'edit-member':'Üyeyi düzenle',forgot:'Sıfırlama kodu gönder',reset:'Şifreyi sıfırla',login:'Kaptan girişi',register:'Kaptan kaydı',photo:'Ortak galeriye fotoğraf ekle',create:'Takım oluştur',edit:'Takımı düzenle',member:'Ekibine üye ekle','captain-photo':'Kaptanı düzenle'};
  $('#title').textContent=titles[action];$('#error').textContent='';
  let fields='';
  const team=state.teams?.find(t=>t.id===state.own?.id);
  const member=team?.members.find(m=>m.id===memberId);
  if(action==='login'||action==='register'){
    fields=(action==='register'?input('Adın','name'):'')+input('E-posta','email','email',true,254)+input('Şifre (en az 8 karakter)','password','password',true,128);
  }else if(action==='forgot'){
    fields=input('Hesabının e-posta adresi','email','email',true,254);
  }else if(action==='reset'){
    fields='<p>Bu adres kayıtlıysa e-postana gelen 8 karakterli kodu 10 dakika içinde gir.</p>'+input('E-posta','email','email',true,254)+input('Sıfırlama kodu','code','text',true,8)+input('Yeni şifre (en az 8 karakter)','password','password',true,128);
  }else if(action==='photo'){
    fields='<p>Fotoğrafını daha sonra bu tarayıcıdan silebilirsin. Silme yetkisi tarayıcı verilerinde saklanır.</p>'+input('Fotoğraf (JPG veya PNG, en fazla 10 MB)','image','file')+input('Açıklama (isteğe bağlı)','name','text',false,140);
  }else if(action==='create'){
    fields=input('Takım adı','name')+input('Takım logosu (isteğe bağlı)','image','file',false);
  }else if(action==='edit'){
    fields=input('Takım adı','name')+input('Yeni logo (isteğe bağlı)','image','file',false);
  }else if(action==='member'||action==='edit-member'){
    fields=input('Üyenin adı','name')+linkedinInput()+input('Üye fotoğrafı (isteğe bağlı)','image','file',false);
  }else fields=input('Kaptanın görünen adı','name')+linkedinInput()+input('Yeni fotoğraf (isteğe bağlı)','image','file',false);
  if((action==='edit'&&team?.logo)||(action==='captain-photo'&&team?.portrait)||(action==='edit-member'&&member?.photo)){
    fields+='<label class="image-clear"><input name="clearImage" type="checkbox">Mevcut görseli kaldır</label>';
  }
  if(action==='edit-member')fields+='<input type="hidden" name="member" value="'+esc(memberId)+'">';
  $('#inside').innerHTML='<form>'+fields+'<button class="black">'+esc(action==='photo'?'Galeride paylaş':action==='member'||action==='captain-photo'?'Kaydet':titles[action])+'</button></form>'+(action==='login'?button('forgot','Şifremi unuttum')+'<p>Hesabın yok mu? '+button('register','Kayıt ol')+'</p>':'');
  if(action==='edit-member'){$('#inside input[name=name]').value=member.name;$('#inside input[name=linkedin]').value=member.linkedin||''}
  if(action==='captain-photo'){$('#inside input[name=name]').value=team.captain;$('#inside input[name=linkedin]').value=team.linkedin||''}
  if(action==='reset')$('#inside').insertAdjacentHTML('beforeend',button('forgot','Yeni kod iste'));
  if(action==='edit')$('#inside input[name=name]').value=state.teams.find(t=>t.id===state.own.id).name;
  if(!$('#modal').open)$('#modal').showModal();
}
async function encode(file){
  if(!['image/jpeg','image/png'].includes(file.type))throw Error('Yalnızca JPG veya PNG yükleyebilirsin.');
  if(file.size>10*1024*1024)throw Error('En fazla 10 MB boyutunda bir görsel seç.');
  const bitmap=await createImageBitmap(file).catch(()=>{throw Error('Bu görsel açılamadı. JPG veya PNG seç.')});
  try{
    const ratio=Math.min(1,1500/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    let data,quality=0.8;
    do{data=canvas.toDataURL('image/jpeg',quality).split(',')[1];quality-=0.15}while(data.length>1900000&&quality>0.3);
    return data;
  }finally{bitmap.close()}
}
document.addEventListener('submit',async e=>{
  if(e.target.tagName!=='FORM')return;
  e.preventDefault();const submit=e.target.querySelector('button');submit.disabled=true;
  const action=mode;
  try{
    const values=Object.fromEntries(new FormData(e.target));
    if(values.image instanceof File) values.image=values.image.size?await encode(values.image):'';
    if(action==='photo'){
      const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      values.key=hex(crypto.getRandomValues(new Uint8Array(32)));
      const id=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(values.key))));
      localStorage.setItem('g2053-delete-'+id,values.key);
    }
    await api(action,values);
    if(action==='forgot'){openForm('reset');$('#inside input[name=email]').value=values.email;return}
    if(action==='reset'){openForm('login');$('#inside input[name=email]').value=values.email;$('#error').textContent='Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.';return}
    await refresh();
    if((action==='login'||action==='register')&&next){const pending=next;next=null;openForm(pending==='team'&&!state.own?'create':pending)}
    else{$('#modal').close();if(action==='photo')$('#galeri').scrollIntoView();if(['member','create','edit','captain-photo'].includes(action))$('#takimlar').scrollIntoView()}
  }catch(err){$('#error').textContent=err.message}finally{submit.disabled=false}
});
$('#close').onclick=()=>$('#modal').close();
// Telefonda "Takımlar": yalnızca takımlar görünür, tekrar basınca ana sayfaya dönülür.
$('#teamsView').onclick=()=>{
  const only=document.body.classList.toggle('only-teams');
  $('#teamsView').textContent=only?'Ana sayfa':'Takımlar';
  $('#teamsView').setAttribute('aria-pressed',only);
  scrollTo(0,0);
};
$('#modal').addEventListener('close',()=>{next=null});
document.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el)return;
  if(el.dataset.memberEdit){openForm('edit-member',el.dataset.memberEdit);return}
  if(el.dataset.memberRemove){
    if(!confirm('Bu üyeyi takım kadrosundan çıkarmak istiyor musun?'))return;
    try{await api('remove-member',{member:el.dataset.memberRemove});await refresh()}catch(err){$('#status').textContent=err.message}
    return;
  }
  if(el.dataset.ownDelete!==undefined){
    if(!confirm('Takımın ve tüm üyeleri silinsin mi? Bu işlem geri alınamaz.'))return;
    try{await api('delete-own-team',{});await refresh();$('#status').textContent='Takımın silindi. Yeni bir takım kurabilirsin.'}catch(err){$('#status').textContent=err.message}
    return;
  }
  if(el.dataset.remove){
    if(!confirm('Bu fotoğraf ortak galeriden silinsin mi?'))return;
    const id=el.dataset.remove,storageKey='g2053-delete-'+id;
    try{
      await api('remove-photo',{id,key:localStorage.getItem(storageKey)});
      localStorage.removeItem(storageKey);
      if($('#modal').open)$('#modal').close();
      await refresh();$('#status').textContent='Fotoğraf silindi.';
    }catch(err){($('#modal').open?$('#error'):$('#status')).textContent=err.message}
  }else if(el.dataset.photo){
    const p=state.photos.find(p=>p.id===el.dataset.photo);$('#title').textContent=p.caption||'Etkinlik fotoğrafı';$('#error').textContent='';
    $('#inside').innerHTML='<img alt="'+esc(p.caption||'Hackathon fotoğrafı')+'" src="'+API+'image/photo/'+p.id+'"><div class="actions"><a class="download" href="'+API+'image/photo/'+p.id+'?indir" download>Fotoğrafı indir</a>'+removeButton(p)+'</div>';$('#modal').showModal();
  }else if(el.dataset.act==='logout'){
    try{await api('logout',{});await refresh();if($('#modal').open)$('#modal').close()}catch(err){$('#status').textContent=err.message}
  }else if(el.dataset.act)openForm(el.dataset.act);
});
refresh().catch(err=>$('#status').textContent=err.message);
setInterval(async()=>{
  if(document.hidden||$('#modal').open)return;
  try{if(JSON.stringify(await api('event'))!==shown&&!$('#modal').open)await refresh()}catch{}
},30000);
