// Yönetici arayüzü. app.js'den önce yüklenir; yetki kontrolü sunucudadır.
// Yönetici olmak: hesabına giriş yap, adresin sonuna #yonetici ekle, anahtarı bir kez gir.
let claiming=false;
addEventListener('hashchange',()=>{if(location.hash==='#yonetici')claimAdmin()});
async function claimAdmin(){
  if(claiming||location.hash!=='#yonetici')return;
  if(!state.user){
    openForm('login');
    $('#error').textContent='Yönetici olmak için önce giriş yap veya kayıt ol.';
    return;
  }
  history.replaceState(null,'',location.pathname);
  if(state.admin)return;
  const key=(prompt('Yönetici anahtarı')||'').trim().replace(/^ADMIN_KEY=/,'').trim();
  if(!key)return;
  claiming=true;
  try{await api('claim-admin',{key});await refresh();$('#status').textContent='Bu hesap artık yönetici.'}
  catch(err){$('#status').textContent=err.message;alert(err.message)}
  finally{claiming=false}
}
function adminHeader(){
  if(state.admin)$('#account').insertAdjacentHTML('beforeend','<button data-users>Kullanıcılar</button>'+(state.own?'':'<button data-act="logout">Çıkış yap</button>'));
  // Pencere açıkken sorma; giriş tamamlanıp yenilendiğinde sorulur.
  if(location.hash==='#yonetici')setTimeout(claimAdmin,0);
}
function adminTeamControls(t){
  return state.admin?'<div class="actions"><button data-team-delete="'+t.id+'">Takımı sil</button></div>':'';
}

async function usersPanel(){
  $('#title').textContent='Kullanıcılar';$('#error').textContent='';$('#inside').innerHTML='';
  if(!$('#modal').open)$('#modal').showModal();
  try{
    const {users,banned}=await api('users',{});
    const row=x=>'<div class="person"><span>'+esc(x.name)+' · '+esc(x.email)+(x.team?' · '+esc(x.team):'')+(x.admin?' · <strong>Yönetici</strong>':'')+'</span>'
      +(x.admin?'<button data-admin-set="'+x.id+'" data-value="">Yetkiyi al</button>'
        :'<button data-admin-set="'+x.id+'" data-value="1">Yönetici yap</button><button data-user-delete="'+x.id+'" data-label="'+esc(x.email)+'">Sil</button><button data-ban="'+x.id+'" data-label="'+esc(x.email)+'">Sil ve engelle</button>')+'</div>';
    $('#inside').innerHTML=users.map(row).join('')
      +(banned.length?'<p><strong>Engellenenler</strong></p>'+banned.map(x=>'<div class="person"><span>'+esc(x.email)+'</span><button data-unban="'+esc(x.email)+'">Engeli kaldır</button></div>').join(''):'');
  }catch(err){$('#error').textContent=err.message}
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el)return;
  const {ban,unban,adminSet,teamDelete,userDelete}=el.dataset;
  if(el.dataset.users!==undefined){await usersPanel();return}
  if(ban||unban||adminSet||userDelete){
    if(ban&&!confirm(el.dataset.label+' silinip engellensin mi? Hesabı ve takımı geri getirilemez.'))return;
    if(userDelete&&!confirm(el.dataset.label+' silinsin mi? Hesabı ve takımı geri getirilemez. Aynı e-postayla yeniden kayıt olabilir.'))return;
    if(adminSet&&!confirm(el.dataset.value?'Bu kişiye yönetici yetkisi verilsin mi?':'Bu hesabın yönetici yetkisi alınsın mı?'))return;
    try{
      if(ban)await api('ban-user',{id:ban});
      else if(userDelete)await api('delete-user',{id:userDelete});
      else if(unban)await api('unban',{email:unban});
      else await api('set-admin',{id:adminSet,value:!!el.dataset.value});
      await refresh();
      if(state.admin)await usersPanel();else $('#modal').close();
    }catch(err){$('#error').textContent=err.message}
    return;
  }
  if(teamDelete){
    const team=state.teams.find(t=>t.id===teamDelete);
    if(!confirm('"'+team.name+'" takımı ve tüm üyeleri silinsin mi? Bu işlem geri alınamaz.'))return;
    try{await api('remove-team',{id:team.id});await refresh();$('#status').textContent='Takım silindi.'}catch(err){$('#status').textContent=err.message}
  }
});
