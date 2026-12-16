import * as api from './api.js';
import {compress,download} from './media.js';
import {studentRows,THUMB_BUCKET} from './student-api.js';
import {studentBySlug} from './students.js';
import {directory,profile,adminStudents} from './student-ui.js';
const app=document.querySelector('#app'),modal=document.querySelector('#modal'),toast=document.querySelector('#toast');
const home=app.innerHTML;
const $=s=>app.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=d=>new Date(d).toLocaleDateString('es-PE',{day:'numeric',month:'long',year:'numeric'});
const statusText={pending:'Pendiente',approved:'Aprobada',rejected:'Rechazada'};
let ev=null,user=null,guest=null,admin=false,channel=null,timer=null,refreshTimer=null,files=[],tab='pending',routeVersion=0,selection=[],current=0,playing=true;
let startError='';
let routeController;
const turnstileKey=window.ALBUM_CONFIG?.turnstileSiteKey;
let turnstileLoad;
function addCaptcha(form){
 if(!turnstileKey||!form)return;
 const holder=document.createElement('div');holder.className='captcha';form.querySelector('button[type=submit]').before(holder);
 if(!turnstileLoad)turnstileLoad=new Promise((resolve,reject)=>{window.albumTurnstileReady=resolve;const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=albumTurnstileReady&render=explicit';script.async=true;script.onerror=reject;document.head.append(script)});
 turnstileLoad.then(()=>{if(holder.isConnected)window.turnstile.render(holder,{sitekey:turnstileKey,callback:token=>{form.dataset.captcha=token}})}).catch(()=>notify('No se pudo cargar el control anti-spam.'));
}

const route=()=>location.hash.slice(1).split('?')[0]||'inicio';
function notify(msg){toast.textContent=msg;toast.style.display='block';clearTimeout(notify.t);notify.t=setTimeout(()=>toast.style.display='none',5500)}
function err(e){notify(e.message||String(e))}
function head(title,description){return '<div class="pagehead"><div class="eyebrow">NEXUS XXVI · COLEGIO SANTÍSIMA VIRGEN DEL CAMINO</div><h1>'+title+'</h1><p>'+description+'</p></div>'}
function empty(title,description,action=''){return '<div class="empty"><div class="symbol">♡</div><h3>'+title+'</h3><p>'+description+'</p>'+action+'</div>'}
function setupNotice(){return '<div class="notice"><strong>Álbum en preparación.</strong> '+(startError?esc(startError):'Todavía falta conectar Supabase. Consulta la guía de configuración incluida en el proyecto.')+'</div>'}
function bind(sel,fn){const el=$(sel);if(el)el.addEventListener('click',async e=>{try{await fn(e)}catch(x){err(x)}})}
function submit(sel,fn){$(sel)?.addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button[type=submit],button:not([type])');if(b)b.disabled=true;try{await fn(new FormData(e.target),e.target)}catch(x){err(x);if(window.turnstile&&e.target.querySelector('.captcha')){try{window.turnstile.reset(e.target.querySelector('.captcha'));e.target.dataset.captcha=''}catch{}}}finally{if(b)b.disabled=false}})}
async function refreshIdentity(){
 const s=await api.session();user=s?.user||null;ev=user?await api.event():null;guest=ev?await api.guest(ev.id,user.id):null;admin=!!(ev&&user&&!user.is_anonymous&&api.unwrap(await api.db.rpc('is_admin',{e:ev.id})));
 if(ev)document.documentElement.style.setProperty('--green',ev.accent_color);
}
async function init(){if(api.configured)try{await api.connect();await refreshIdentity()}catch(e){startError=e.message}await render()}
function gate(){
 if(!api.db){app.innerHTML=head('Nuestro álbum','Estamos preparando los recuerdos de este día.')+setupNotice();return false}
 if(!ev){
 app.innerHTML=head('Bienvenidos','Ingresa el código privado que te entregó el comité de promoción.')+'<form class="card form" id="join"><label class="field">Tu nombre o apodo (opcional, sin apellidos)<input name="name" maxlength="80" placeholder="Invitado anónimo"></label><label class="field">Código del evento<input name="code" required type="password" maxlength="100" autocomplete="off"></label><label class="check"><input type="checkbox" required> Entiendo que las fotografías aprobadas serán visibles para los invitados autorizados. Me comprometo a respetar la privacidad de los estudiantes.</label><div class="actions"><button class="btn" type="submit">Entrar al álbum</button></div></form>';
 if(!user)addCaptcha($('#join'));submit('#join',async(f,form)=>{if(turnstileKey&&!user&&!form.dataset.captcha)throw Error('Completa la verificación anti-spam.');if(!await api.join(f.get('code'),f.get('name'),form.dataset.captcha))throw Error('Código incorrecto, evento no configurado o límite de intentos alcanzado.');await refreshIdentity();await render()});return false
 }return true
}
function subscribe(){
 if(!ev||!api.db)return;
 if(channel)api.db.removeChannel(channel);
 channel=api.db.channel('event-'+ev.id).on('postgres_changes',{event:'*',schema:'public',table:'photos',filter:'event_id=eq.'+ev.id},schedule).on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:'event_id=eq.'+ev.id},schedule).on('postgres_changes',{event:'*',schema:'public',table:'reactions'},schedule).on('postgres_changes',{event:'UPDATE',schema:'public',table:'events',filter:'id=eq.'+ev.id},async()=>{await refreshIdentity();schedule()}).subscribe();
}
function schedule(){clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(['inicio','galeria','mensajes','presentacion'].includes(route())&&!modal.open&&!document.activeElement?.matches('input,textarea,select')&&!($('#search')?.value||$('#date')?.value))render()},600)}
async function render(){
 const r=route(),version=++routeVersion;
 routeController?.abort();routeController=new AbortController();const signal=routeController.signal;
 clearInterval(timer);if(channel){api.db?.removeChannel(channel);channel=null}
 document.querySelectorAll('[data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===r||(a.dataset.nav==='promocion'&&r.startsWith('alumno/'))));if(modal.open)modal.close();
 try{
 if(r==='inicio')await renderHome();
 else if(r==='promocion')directory(app);
 else if(r.startsWith('alumno/'))await profile(app,r.slice('alumno/'.length),{notify,addCaptcha,refreshIdentity,signal});
 else if(r==='ayuda')renderHelp();
 else if(r==='admin')await renderAdmin();
 else if(gate()){
  if(r==='subir')await renderUpload();
  else if(r==='mensajes')await renderMessages();
  else if(r==='galeria')await renderGallery();
  else if(r==='presentacion')await renderSlideshow();
  else location.hash='inicio';
 }
 if(version===routeVersion)subscribe()
 }catch(e){if(version===routeVersion)app.innerHTML=head('Algo salió mal','Inténtalo de nuevo.')+'<div class="notice error">'+esc(e.message)+'</div><button class="btn" id="reload">Reintentar</button>';bind('#reload',render)}
}
async function publicCount(table,extra){
 let q=api.db.from(table).select('id',{count:'exact',head:true}).eq('status','approved');
 if(extra)q=extra(q);
 const {count,error}=await q;
 return error?0:(count||0);
}
async function renderHome(){
 app.innerHTML=home;
 app.insertAdjacentHTML('beforeend','<div class="sectionhead"><div><div class="eyebrow">NUESTROS RECUERDOS</div><h2>Una promoción, miles de recuerdos.</h2><p class="muted">Participar es muy fácil y no necesitas crear una cuenta.</p></div></div><div class="featuregrid"><a class="card" href="#promocion"><div class="symbol">✦</div><h3>Promoción NEXUS</h3><p>Encuentra a los 22 alumnos y comparte recuerdos en sus perfiles individuales públicos.</p></a><a class="card" href="#subir"><div class="symbol">▧</div><h3>Comparte tus fotos</h3><p>Sube las imágenes de este día directo desde tu celular.</p></a><a class="card" href="#galeria"><div class="symbol">✧</div><h3>Revive el momento</h3><p>Explora los recuerdos que comparten todos los invitados.</p></a><a class="card" href="#mensajes"><div class="symbol">♡</div><h3>Deja tus buenos deseos</h3><p>Deja unas palabras para tus compañeros, docentes y familias.</p></a></div><div class="actions"><button class="btn outline" id="shareAlbum">Compartir álbum por WhatsApp</button></div>');
 bind('#shareAlbum',()=>window.open('https://wa.me/?text='+encodeURIComponent('Fiesta de promoción NEXUS XXVI: '+location.origin+location.pathname),'_blank','noopener'));
 if(!api.db){app.insertAdjacentHTML('beforeend',setupNotice());return}
 const homeVersion=routeVersion;
 if(!ev){
  app.insertAdjacentHTML('beforeend','<div class="notice">El álbum general está protegido con el código del evento. Los perfiles de la promoción se pueden visitar sin código.</div>');
 }else{
  $('.hero p').textContent=ev.welcome_message;
  if(ev.event_date){const d=new Date(ev.event_date+'T00:00:00');const date=$('#eventdate');date.hidden=false;date.textContent='Fecha: '+fmt(d);const days=Math.ceil((d-new Date())/86400000);if(days>0)date.textContent+=' · Faltan '+days+' días';}
  if(ev.cover_image)try{$('.heroart img').src=await api.signed('covers',ev.cover_image);$('.heroart img').alt='Fotografía de la promoción NEXUS XXVI';$('.heroart').classList.remove('is-logo')}catch{}
  if(!ev.upload_enabled)app.insertAdjacentHTML('beforeend','<div class="notice">Gracias por formar parte de NEXUS XXVI. La galería seguirá disponible para recordar este día.</div>');
 }
 app.insertAdjacentHTML('beforeend','<section class="home-feed" aria-label="Recuerdos recientes"><div class="sectionhead"><div><div class="eyebrow">EN VIVO · RECUERDOS APROBADOS</div><h2>Últimas fotografías compartidas</h2><p class="muted">Las fotos aprobadas de la promoción aparecen aquí automáticamente.</p></div><a class="btn outline" href="#promocion">Ver perfiles</a></div><div id="home-photos" class="student-photo-grid"><p class="muted">Cargando fotografías…</p></div><div class="sectionhead"><div><div class="eyebrow">BUENOS DESEOS</div><h2>Últimas dedicatorias</h2><p class="muted">Mensajes aprobados para nuestros compañeros y docentes.</p></div><a class="btn outline" href="#promocion">Dejar dedicatoria</a></div><div id="home-messages" class="wishgrid"><p class="muted">Cargando dedicatorias…</p></div></section>');
 const [stPhotos,stMsgs,stPhotoTotal,stMsgTotal,evCounts,evPhotos,evMsgs]=await Promise.all([
  studentRows('photos',null,{page:0,limit:8}).catch(()=>[]),
  studentRows('messages',null,{page:0,limit:6}).catch(()=>[]),
  publicCount('nexus_student_photos',q=>q.eq('ready',true)).catch(()=>0),
  publicCount('nexus_student_messages').catch(()=>0),
  ev?api.db.rpc('event_stats',{e:ev.id}).then(api.unwrap).catch(()=>null):Promise.resolve(null),
  ev?api.photos(ev.id).catch(()=>[]):Promise.resolve([]),
  ev?api.messages(ev.id).catch(()=>[]):Promise.resolve([])
 ]);
 if(homeVersion!==routeVersion)return;
 const statStrong=app.querySelectorAll('.stats strong');
 if(evCounts){
  statStrong.forEach((s,i)=>s.textContent=[evCounts.photos+stPhotoTotal,evCounts.guests,evCounts.messages+stMsgTotal][i]);
 }else{
  if(statStrong[0])statStrong[0].textContent=stPhotoTotal;
  if(statStrong[2])statStrong[2].textContent=stMsgTotal;
 }
 const combinedPhotos=[
  ...stPhotos.map(p=>({kind:'student',slug:p.student_slug,target:studentBySlug(p.student_slug)?.name||p.student_slug,author:p.author,caption:p.caption,bucket:THUMB_BUCKET,fullBucket:'nexus-student-photos',path:p.storage_path,created_at:p.created_at})),
  ...evPhotos.slice(0,8).map(p=>({kind:'event',slug:'',target:'Álbum general',author:p.display_name,caption:p.description,bucket:'thumbnails',fullBucket:'photos',path:p.thumbnail_path,storage_path:p.storage_path,created_at:p.created_at}))
 ].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,8);
 const hp=$('#home-photos');
 if(!combinedPhotos.length){
  hp.innerHTML='<div class="nexus-empty"><strong>Aún no hay fotografías publicadas</strong><p>Sube recuerdos en <a href="#promocion" style="text-decoration:underline;font-weight:600">Promoción NEXUS</a> y apruébalos en Administración.</p></div>';
 }else{
  hp.innerHTML=combinedPhotos.map((p,i)=>'<article class="student-photo"><button class="student-picture" type="button" data-home-photo="'+i+'" aria-label="Ver recuerdo"><img loading="lazy" alt="'+esc(p.caption||'Recuerdo de '+p.target)+'"></button><div><span class="home-photo-target">'+(p.slug?'<a href="#alumno/'+esc(p.slug)+'">'+esc(p.target)+'</a>':esc(p.target))+'</span><p>'+esc(p.caption||'Recuerdo compartido')+'</p><span>'+esc(p.author)+' · '+fmt(p.created_at)+'</span></div></article>').join('');
  hp.querySelectorAll('[data-home-photo]').forEach(async btn=>{
   const p=combinedPhotos[+btn.dataset.homePhoto],img=btn.querySelector('img');
   btn.onclick=async()=>{
    if(p.kind==='student'){location.hash='alumno/'+p.slug;return}
    modal.innerHTML='<div class="modalbar"><strong>'+esc(p.author)+'</strong><button class="iconbtn" id="close">Cerrar ×</button></div><div id="bigpicture" style="min-height:120px;text-align:center">Cargando…</div><p>'+esc(p.caption)+'</p>';
    modal.showModal();modal.querySelector('#close').onclick=()=>modal.close();
    try{const url=await api.signed(p.fullBucket,p.storage_path);if(modal.open){const im=new Image();im.src=url;im.alt=p.caption||'Fotografía';modal.querySelector('#bigpicture').replaceChildren(im)}}catch{if(modal.open)modal.querySelector('#bigpicture').textContent='No disponible'}
   };
   try{const url=await api.signed(p.bucket,p.path);if(homeVersion===routeVersion&&img.isConnected)img.src=url}catch{img.alt='No disponible'}
  });
 }
 const combinedMsgs=[
  ...stMsgs.map(m=>({slug:m.student_slug,target:studentBySlug(m.student_slug)?.name||m.student_slug,emoji:'♡',author:m.author,message:m.message,created_at:m.created_at})),
  ...evMsgs.slice(0,6).map(m=>({slug:'',target:'Álbum general NEXUS XXVI',emoji:m.emoji||'♡',author:m.display_name,message:m.message,created_at:m.created_at}))
 ].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,6);
 const hm=$('#home-messages');
 if(!combinedMsgs.length){
  hm.innerHTML='<div class="nexus-empty" style="grid-column:1/-1"><strong>Aún no hay dedicatorias publicadas</strong><p>Las dedicatorias nuevas aparecen aquí después de ser aprobadas en Administración.</p></div>';
 }else{
  hm.innerHTML=combinedMsgs.map(m=>'<article class="card wish"><div class="wish-head"><span>'+esc(m.emoji)+'</span>'+(m.slug?'<a class="wish-target" href="#alumno/'+esc(m.slug)+'">Para: '+esc(m.target)+'</a>':'<span class="wish-target">'+esc(m.target)+'</span>')+'</div><p>'+esc(m.message)+'</p><strong>'+esc(m.author)+'</strong><div class="small muted">'+fmt(m.created_at)+'</div></article>').join('');
 }
}
async function ensureGuest(){if(!guest){await api.join('','Invitado anónimo');await refreshIdentity()}if(!guest)throw Error('No se pudo identificar al invitado.')}
async function updateName(name){await ensureGuest();let n=String(name||'Invitado anónimo').trim()||'Invitado anónimo';api.unwrap(await api.db.from('guests').update({display_name:n}).eq('id',guest.id));guest.display_name=n}
function drawFiles(){
 const container=$('#previews');container.innerHTML=files.map((f,i)=>'<div class="preview"><img src="'+f.url+'" alt="Vista previa"><button type="button" data-remove="'+i+'" aria-label="Quitar foto">×</button><div>'+esc(f.file.name)+'</div><progress value="'+f.progress+'" max="100"></progress><div>'+esc(f.state)+'</div></div>').join('');
 container.querySelectorAll('[data-remove]').forEach(b=>{b.disabled=files.some(f=>f.state==='Enviando');b.onclick=()=>{let f=files.splice(+b.dataset.remove,1)[0];URL.revokeObjectURL(f.url);drawFiles()}});
}
async function renderUpload(){
 if(!ev.upload_enabled){app.innerHTML=head('Compartir recuerdos','El evento ha cerrado las cargas.')+empty('Gracias por acompañarnos','Puedes seguir disfrutando de las fotografías.','<a class="btn" href="#galeria">Ver galería</a>');return}
 app.innerHTML=head('Comparte tus fotos','Las mejores historias se cuentan con fotografías.')+'<form id="upload" class="card form"><div class="drop" id="drop"><div class="symbol">▧</div><h3>Añade tus mejores recuerdos</h3><p class="muted">Arrastra tus fotos aquí o elígelas desde tu dispositivo. Máximo 10 por envío.</p><div class="actions"><button class="btn" type="button" id="pick">Elegir fotografías</button><button class="btn outline" type="button" id="camera">Tomar foto</button></div><input class="sr" type="file" id="files" accept="image/jpeg,image/png,image/webp" multiple><input class="sr" type="file" id="capture" accept="image/*" capture="environment"></div><div id="previews" class="previews"></div><label class="field">Tu nombre o apodo (sin apellidos)<input name="name" maxlength="80" value="'+esc(guest?.display_name||'')+'" placeholder="Invitado anónimo"></label><label class="field">Dedicatoria (opcional)<textarea name="description" maxlength="500" placeholder="Un recuerdo especial…"></textarea></label><label class="check"><input type="checkbox" required> Tengo permiso para compartir estas fotos. Si aparece un menor, cuento con la autorización de su padre, madre o tutor. Entiendo que serán revisadas antes de publicarlas.</label><div class="actions"><button class="btn" type="submit">Enviar fotografías ♡</button></div><p class="small muted">JPG, PNG o WEBP. HEIC: convierte a JPEG o utiliza el ajuste de cámara Más compatible. Las fotos se comprimen y se eliminan los metadatos al procesarlas.</p></form>';
 const add=list=>{if(files.some(f=>f.state==='Enviando'))return;for(const file of list){if(files.length>=10){notify('Máximo 10 por envío.');break}if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>25*1024*1024){notify('Usa JPG, PNG o WEBP de hasta 25 MB.');continue}files.push({file,url:URL.createObjectURL(file),state:'Lista',progress:0})}drawFiles()};
 bind('#pick',()=>$('#files').click());bind('#camera',()=>$('#capture').click());$('#files').onchange=e=>{add(e.target.files);e.target.value=''};$('#capture').onchange=e=>{add(e.target.files);e.target.value=''};let drop=$('#drop');drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');add(e.dataTransfer.files)};drawFiles();
 submit('#upload',async f=>{
  if(!files.length)throw Error('Selecciona al menos una foto.');await updateName(f.get('name'));
  let done=0;for(const item of files){if(item.state==='Enviada')continue;item.state='Enviando';item.progress=10;drawFiles();let p=null;
   try{const [original,thumb]=await Promise.all([compress(item.file),compress(item.file,500,.75)]);const id=crypto.randomUUID(),path=ev.id+'/'+user.id+'/'+id+'.jpg';p={id,event_id:ev.id,guest_id:guest.id,storage_path:path,thumbnail_path:path,description:f.get('description'),file_size:original.size};
    api.unwrap(await api.db.from('photos').insert(p));item.progress=35;drawFiles();
    const payload=new FormData();payload.append('photo_id',id);payload.append('original',original,'photo.jpg');payload.append('thumbnail',thumb,'thumb.jpg');item.progress=70;drawFiles();const upload=api.unwrap(await api.db.functions.invoke('upload-photo',{body:payload}));if(!upload?.success)throw Error(upload?.error||'Carga no confirmada');item.progress=100;item.state='Enviada';done++;
   }catch(e){if(p)try{await api.deletePhoto(p)}catch{}item.state='Error: '+e.message;item.progress=0}drawFiles();
  }
  if(done)notify('¡Gracias por compartir un recuerdo de NEXUS XXVI! Pendiente de aprobación.');
  files=files.filter(x=>{if(x.state==='Enviada'){URL.revokeObjectURL(x.url);return false}return true});drawFiles();
 })
}
async function renderGallery(){
 let rows=await api.photos(ev.id),visible=24;app.innerHTML=head('Nuestra galería','Cada fotografía guarda un pedacito de esta historia.')+'<div class="toolbar"><input id="search" placeholder="Buscar por nombre" aria-label="Buscar por nombre"><select id="sort" aria-label="Ordenar"><option value="recent">Más recientes</option><option value="popular">Más populares</option><option value="featured">Destacadas</option></select><input id="date" type="date" aria-label="Filtrar por fecha"></div><div id="gallery" class="masonry"></div><div class="actions" style="justify-content:center"><button class="btn outline" id="more" hidden>Ver más fotografías</button></div>';
 const draw=async()=>{const s=$('#search').value.toLowerCase(),d=$('#date').value,sort=$('#sort').value;let filtered=rows.filter(p=>p.display_name.toLowerCase().includes(s)&&(!d||new Date(p.created_at).toISOString().slice(0,10)===d));if(sort==='popular')filtered.sort((a,b)=>b.reactions.length-a.reactions.length);if(sort==='featured')filtered=filtered.filter(p=>p.is_featured);const gallery=$('#gallery');$('#more').hidden=filtered.length<=visible;const displayed=filtered.slice(0,visible);if(!filtered.length){gallery.style.columns='1';gallery.innerHTML=empty('Aún no hay fotografías aquí','Los recuerdos aprobados aparecerán en esta galería.','<a class="btn" href="#subir">Compartir mis fotos</a>');return}gallery.style.columns='';gallery.innerHTML=displayed.map((p,i)=>'<article class="photo"><img alt="'+esc(p.description||'Recuerdo del evento')+'" data-img="'+i+'" loading="lazy" tabindex="0"><div class="info"><strong>'+esc(p.display_name)+'</strong><p>'+esc(p.description)+'</p><div class="actions"><button data-heart="'+i+'">'+(p.reactions.some(x=>x.guest_id===guest?.id)?'♥':'♡')+' '+p.reactions.length+'</button><button data-share="'+i+'">Compartir</button></div></div></article>').join('');
 gallery.querySelectorAll('[data-img]').forEach(async img=>{let i=+img.dataset.img;img.onclick=()=>openPhoto(filtered,i);img.onkeydown=e=>{if(e.key==='Enter')img.click()};try{img.src=await api.signed('thumbnails',filtered[i].thumbnail_path)}catch{img.alt='No disponible'}});
 gallery.querySelectorAll('[data-heart]').forEach(b=>b.onclick=async()=>{try{await ensureGuest();let p=filtered[+b.dataset.heart],liked=p.reactions.find(x=>x.guest_id===guest.id);if(liked)api.unwrap(await api.db.from('reactions').delete().eq('id',liked.id));else api.unwrap(await api.db.from('reactions').insert({photo_id:p.id,guest_id:guest.id}));rows=await api.photos(ev.id);await draw()}catch(e){err(e)}});
 gallery.querySelectorAll('[data-share]').forEach(b=>b.onclick=()=>sharePhoto(filtered[+b.dataset.share]))
 };for(let x of ['#search','#sort','#date'])$(x).oninput=()=>{visible=24;draw().catch(err)};bind('#more',()=>{visible+=24;return draw()});await draw();
 const photoId=new URLSearchParams(location.hash.split('?')[1]||'').get('foto');if(photoId){let i=rows.findIndex(p=>p.id===photoId);if(i>=0)openPhoto(rows,i)}
}
async function sharePhoto(p){const url=location.origin+location.pathname+'#galeria?foto='+p.id;try{if(navigator.share)await navigator.share({title:'Un recuerdo de NEXUS XXVI',url});else{await navigator.clipboard.writeText(url);notify('Enlace copiado')}}catch(e){if(e.name!=='AbortError')err(e)}}
async function openPhoto(rows,index){
 selection=rows;current=index;
 if(!modal.open)modal.showModal();await drawModal()
}
async function drawModal(){
 let p=selection[current];modal.innerHTML='<div class="modalbar"><strong>'+esc(p.display_name)+'</strong><button class="iconbtn" id="close">Cerrar ×</button></div><div id="bigpicture" style="min-height:120px;text-align:center">Cargando…</div><p>'+esc(p.description)+'</p><div class="actions"><button class="btn outline" id="prev">Anterior</button><button class="btn outline" id="next">Siguiente</button><button class="btn outline" id="sh">Compartir</button>'+((ev.download_enabled||admin)?'<button class="btn" id="dl">Descargar</button>':'')+'</div>';
 const url=await api.signed('photos',p.storage_path);if(selection[current]?.id!==p.id||!modal.open)return;
 const image=document.createElement('img');image.src=url;image.alt=p.description||'Fotografía del evento';modal.querySelector('#bigpicture').replaceChildren(image);
 let start=0;image.ontouchstart=e=>start=e.touches[0].clientX;image.ontouchend=e=>{let diff=e.changedTouches[0].clientX-start;if(Math.abs(diff)>50){current=(current+(diff<0?1:-1)+selection.length)%selection.length;drawModal().catch(err)}};
 modal.querySelector('#close').onclick=()=>modal.close();modal.querySelector('#prev').onclick=()=>{current=(current-1+selection.length)%selection.length;drawModal().catch(err)};modal.querySelector('#next').onclick=()=>{current=(current+1)%selection.length;drawModal().catch(err)};modal.querySelector('#sh').onclick=()=>sharePhoto(p);let dl=modal.querySelector('#dl');if(dl)dl.onclick=async()=>{try{let r=await fetch(url);if(!r.ok)throw Error('No se pudo descargar');download(await r.blob(),p.id+'.jpg')}catch(e){err(e)}};
}
async function renderMessages(){
 const rows=await api.messages(ev.id);app.innerHTML=head('Libro de dedicatorias NEXUS XXVI','Deja un mensaje de despedida, agradecimiento o buenos deseos para tus compañeros y docentes.')+(ev.upload_enabled?'<form class="card form" id="wish"><label class="field">Tu nombre o apodo (sin apellidos)<input name="name" maxlength="80" value="'+esc(guest?.display_name||'')+'"></label><label class="field">Tu mensaje<textarea name="message" required maxlength="1000" placeholder="Escribe un recuerdo, agradecimiento o deseo para la promoción…"></textarea></label><label class="field">Emoji<select name="emoji"><option>♡</option><option>🏆</option><option>🎓</option><option>✨</option><option>⭐</option></select></label><label class="check"><input type="checkbox" required> Mi dedicatoria respeta a mis compañeros; no incluye datos personales sensibles.</label><button class="btn" type="submit">Enviar dedicatoria</button></form>':'')+'<div class="sectionhead"><h2>El libro de recuerdos</h2></div><div class="wishgrid">'+rows.map(m=>'<article class="card wish"><h3>'+esc(m.emoji)+'</h3><p>'+esc(m.message)+'</p><strong>'+esc(m.display_name)+'</strong><div class="small muted">'+fmt(m.created_at)+'</div></article>').join('')+'</div>'+(rows.length?'':empty('Los primeros buenos deseos','Los mensajes aparecerán cuando sean aprobados.'));
 submit('#wish',async(f,form)=>{await updateName(f.get('name'));api.unwrap(await api.db.from('messages').insert({event_id:ev.id,guest_id:guest.id,message:f.get('message').trim(),emoji:f.get('emoji')}));form.reset();notify('¡Gracias! Tu dedicatoria queda pendiente de revisión.')});
}
async function qr(target){
 const mod=await import('https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm');const lib=mod.default||mod;const url=location.origin+location.pathname;const svg=await lib.toString(url,{type:'svg',margin:2,width:240});const image=document.createElement('img');image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);image.alt='Código QR del álbum';target.replaceChildren(image);return {svg,png:()=>lib.toDataURL(url,{width:1000,margin:2})}
}
async function renderSlideshow(){
 let rows=await api.photos(ev.id),index=0;app.innerHTML=head('Modo presentación','Revive los recuerdos en una pantalla grande.')+'<div class="showcase" id="show"><div id="slide"></div><div class="controls"><button class="btn" id="sprev">Anterior</button><button class="btn" id="play">Pausar</button><button class="btn" id="snext">Siguiente</button><button class="btn" id="fs">Pantalla completa</button></div><p>Escanea para participar</p><div class="qr" id="slideqr"></div></div>';qr($('#slideqr')).catch(err);
 const slide=async()=>{let target=$('#slide');if(!target)return;if(!rows.length){target.innerHTML='<h2>Esperando los primeros recuerdos ♡</h2>';return}let p=rows[index%rows.length];target.innerHTML='<p>Cargando…</p>';let url=await api.signed('photos',p.storage_path);if(!target.isConnected)return;target.innerHTML='<img src="'+esc(url)+'" alt="Recuerdo"><h3>'+esc(p.display_name)+'</h3><p>'+esc(p.description)+'</p>'}
 bind('#sprev',()=>{index=(index-1+rows.length)%Math.max(1,rows.length);return slide()});bind('#snext',()=>{index++;return slide()});bind('#play',()=>{playing=!playing;$('#play').textContent=playing?'Pausar':'Continuar'});bind('#fs',()=>document.fullscreenElement?document.exitFullscreen():$('#show').requestFullscreen());await slide();timer=setInterval(async()=>{if(playing){index++;try{await slide()}catch(e){err(e)}}},ev.slideshow_seconds*1000);
}
async function renderAdmin(){
 app.innerHTML=head('Administración','Un espacio privado para el comité de promoción y administradores.');
 if(!api.db){app.insertAdjacentHTML('beforeend',setupNotice());return}
 if(!admin){app.insertAdjacentHTML('beforeend','<form id="login" class="card form"><label class="field">Correo electrónico<input type="email" name="email" required autocomplete="username"></label><label class="field">Contraseña<input type="password" name="password" required autocomplete="current-password"></label><button type="submit" class="btn">Iniciar sesión</button><p class="small muted">Solo usuarios autorizados en Supabase.</p></form>');addCaptcha($('#login'));submit('#login',async(f,form)=>{if(turnstileKey&&!form.dataset.captcha)throw Error('Completa la verificación anti-spam.');if(await api.session())await api.db.auth.signOut();api.unwrap(await api.db.auth.signInWithPassword({email:f.get('email'),password:f.get('password'),options:{captchaToken:form.dataset.captcha}}));await refreshIdentity();if(!admin){await api.db.auth.signOut();await refreshIdentity();throw Error('Esta cuenta no tiene permiso de administración.')}await render()});return}
 const [photos,messages,counts,stPendingPhotos,stPendingMsgs]=await Promise.all([
  api.photos(ev.id,true),
  api.messages(ev.id,true),
  api.db.rpc('event_stats',{e:ev.id}).then(api.unwrap),
  api.db.from('nexus_student_photos').select('id',{count:'exact',head:true}).eq('status','pending').then(r=>r.count||0,()=>0),
  api.db.from('nexus_student_messages').select('id',{count:'exact',head:true}).eq('status','pending').then(r=>r.count||0,()=>0)
 ]);
 let size=photos.reduce((sum,p)=>sum+p.file_size,0);
 const pendPhotos=photos.filter(p=>p.status==='pending').length,pendMsgs=messages.filter(m=>m.status==='pending').length,pendStudents=stPendingPhotos+stPendingMsgs;
 app.insertAdjacentHTML('beforeend','<div class="dashboard"><div class="card"><span>Fotografías</span><strong>'+photos.length+'</strong></div><div class="card"><span>Invitados</span><strong>'+counts.guests+'</strong></div><div class="card"><span>Mensajes</span><strong>'+messages.length+'</strong></div><div class="card"><span>Pendientes (álbum + perfiles)</span><strong>'+(pendPhotos+pendMsgs+pendStudents)+'</strong></div><div class="card"><span>Originales (estimación)</span><strong>'+(size/1048576).toFixed(1)+' MB</strong></div></div><div class="adminnav" id="tabs"></div><div id="adminbody"></div><div class="actions"><button class="btn outline" id="logout">Cerrar sesión</button></div>');
 const tabs={
  pending:'Por revisar'+(pendPhotos?' ('+pendPhotos+')':''),
  photos:'Todas las fotos',
  messages:'Mensajes'+(pendMsgs?' ('+pendMsgs+')':''),
  students:'Perfiles públicos'+(pendStudents?' ('+pendStudents+')':''),
  settings:'Configuración',
  qr:'Código QR',
  backup:'Exportar'
 };
 $('#tabs').innerHTML=Object.entries(tabs).map(([k,v])=>'<button class="btn quiet '+(tab===k?'current':'')+'" data-tab="'+k+'">'+v+'</button>').join('');
 app.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});bind('#logout',async()=>{await api.db.auth.signOut();await refreshIdentity();await render()});
 const body=$('#adminbody');
 if(tab==='pending'||tab==='photos'){
 let rows=tab==='pending'?photos.filter(p=>p.status==='pending'):photos;
 body.innerHTML=rows.map((p,i)=>'<article class="card adminrow"><img data-thumb="'+i+'" alt="Fotografía"><div class="details"><strong>'+esc(p.display_name)+'</strong> <span class="pill">'+statusText[p.status]+'</span><p>'+esc(p.description)+'</p><span class="small muted">'+fmt(p.created_at)+'</span></div><div class="actions"><button class="btn" data-act="approved" data-i="'+i+'">Aprobar</button><button class="btn outline" data-act="rejected" data-i="'+i+'">Rechazar</button><button class="btn quiet" data-act="feature" data-i="'+i+'">'+(p.is_featured?'Quitar favorito':'Destacar')+'</button><button class="btn danger" data-act="delete" data-i="'+i+'">Eliminar</button></div></article>').join('')||empty('Todo al día','No hay fotografías en esta sección.');
 body.querySelectorAll('[data-thumb]').forEach(async img=>{try{img.src=await api.signed('thumbnails',rows[+img.dataset.thumb].thumbnail_path);img.onclick=()=>openPhoto(rows,+img.dataset.thumb)}catch{}});
 body.querySelectorAll('[data-act]').forEach(b=>b.onclick=async()=>{try{let p=rows[+b.dataset.i],a=b.dataset.act;if(a==='delete'){if(!confirm('¿Eliminar definitivamente esta fotografía y sus archivos?'))return;await api.deletePhoto(p)}else api.unwrap(await api.db.from('photos').update(a==='feature'?{is_featured:!p.is_featured}:{status:a}).eq('id',p.id));notify('Cambios guardados');render()}catch(e){err(e)}})
 }else if(tab==='messages'){
 body.innerHTML=messages.map((m,i)=>'<article class="card adminrow"><div class="details"><strong>'+esc(m.display_name)+'</strong> <span class="pill">'+statusText[m.status]+'</span><p>'+esc(m.emoji)+' '+esc(m.message)+'</p><span class="small muted">'+fmt(m.created_at)+'</span></div><div class="actions"><button class="btn" data-status="approved" data-i="'+i+'">Aprobar</button><button class="btn outline" data-status="rejected" data-i="'+i+'">Rechazar</button><button class="btn danger" data-status="delete" data-i="'+i+'">Eliminar</button></div></article>').join('')||empty('Sin mensajes','Los mensajes de los invitados aparecerán aquí.');
 body.querySelectorAll('[data-status]').forEach(b=>b.onclick=async()=>{try{let m=messages[+b.dataset.i],s=b.dataset.status;if(s==='delete'){if(!confirm('¿Eliminar este mensaje?'))return;api.unwrap(await api.db.from('messages').delete().eq('id',m.id))}else api.unwrap(await api.db.from('messages').update({status:s}).eq('id',m.id));render()}catch(e){err(e)}})
 }else if(tab==='students'){
 await adminStudents(body,{notify,signal:routeController.signal});
 }else if(tab==='settings'){
 body.innerHTML='<form id="settings" class="card form"><h3>Personalizar el álbum</h3><label class="field">Mensaje de bienvenida<textarea name="welcome" maxlength="1000" required>'+esc(ev.welcome_message)+'</textarea></label><label class="field">Fecha<input type="date" name="date" value="'+esc(ev.event_date||'')+'"></label><label class="field">Color principal<input type="color" name="color" value="'+esc(ev.accent_color)+'"></label><label class="field">Intervalo de presentación (segundos)<input name="seconds" type="number" min="2" max="60" value="'+ev.slideshow_seconds+'"></label><div class="notice"><strong>🔒 Galería privada.</strong> Solo invitados autorizados pueden acceder al álbum general. Los perfiles individuales muestran aportes públicos aprobados.</div><label class="check"><input type="checkbox" name="uploads" '+(ev.upload_enabled?'checked':'')+'> Permitir fotografías y mensajes</label><label class="check"><input type="checkbox" name="downloads" '+(ev.download_enabled?'checked':'')+'> Mostrar botón de descarga</label><label class="field">Fotografía de portada (opcional)<input type="file" name="cover" accept="image/jpeg,image/png,image/webp"></label><button class="btn" type="submit">Guardar configuración</button><p class="small muted">El álbum general es privado y admite invitados que ya obtuvieron acceso. Los perfiles de alumnos son públicos; cerrar aportes afecta ambas secciones. Cambiar el código se realiza en SQL Editor. Los visitantes autorizados podrían guardar imágenes aunque el botón esté oculto.</p></form>';
 submit('#settings',async f=>{let changes={welcome_message:f.get('welcome'),event_date:f.get('date')||null,accent_color:f.get('color'),slideshow_seconds:+f.get('seconds'),upload_enabled:f.has('uploads'),download_enabled:f.has('downloads')};let cover=f.get('cover'),old=ev.cover_image;if(cover?.size){let blob=await compress(cover);changes.cover_image=ev.id+'/'+crypto.randomUUID()+'.jpg';api.unwrap(await api.db.storage.from('covers').upload(changes.cover_image,blob,{contentType:'image/jpeg'}))}api.unwrap(await api.db.from('events').update(changes).eq('id',ev.id));if(changes.cover_image&&old)await api.db.storage.from('covers').remove([old]);await refreshIdentity();notify('Configuración guardada');render()})
 }else if(tab==='qr'){
 body.innerHTML='<div class="card form" style="text-align:center"><h3>Invita a participar</h3><p class="muted">Imprime este QR cuando la aplicación tenga una dirección pública HTTPS definitiva. Entrega el código privado por separado.</p><div class="qr" id="adminqr">Generando…</div><p class="small" style="overflow-wrap:anywhere">'+esc(location.origin+location.pathname)+'</p><div class="actions"><button class="btn" id="png" disabled>Descargar PNG</button><button class="btn outline" id="svg" disabled>Descargar SVG</button></div></div>';
 const q=await qr($('#adminqr'));$('#png').disabled=false;$('#svg').disabled=false;bind('#png',async()=>{const r=await fetch(await q.png());download(await r.blob(),'QR-NEXUS-XXVI.png')});bind('#svg',()=>download(new Blob([q.svg],{type:'image/svg+xml'}),'QR-NEXUS-XXVI.svg'))
 }else if(tab==='backup'){
 body.innerHTML='<div class="card form"><h3>Conserva los recuerdos</h3><p>Descarga fotografías aprobadas en ZIP por lotes de hasta 20, para evitar sobrecargar el navegador; exporta mensajes y metadatos en JSON.</p><label class="field">Lote de fotografías<select id="batch">'+Array.from({length:Math.max(1,Math.ceil(photos.filter(p=>p.status==='approved').length/20))},(_,i)=>'<option value="'+i+'">Lote '+(i+1)+'</option>').join('')+'</select></label><div class="actions"><button class="btn" id="zip">Descargar ZIP</button><button class="btn outline" id="export">Exportar mensajes y datos</button></div><p id="exportstate" role="status"></p></div>';
 bind('#export',()=>download(new Blob([JSON.stringify({event:ev,photos,messages},null,2)],{type:'application/json'}),'recuerdos.json'));
 bind('#zip',async()=>{const b=$('#zip');b.disabled=true;const state=$('#exportstate');try{const batch=+$('#batch').value,items=photos.filter(p=>p.status==='approved').slice(batch*20,batch*20+20);if(!items.length)throw Error('No hay fotografías aprobadas.');const {default:JSZip}=await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm');let z=new JSZip();for(let i=0;i<items.length;i++){state.textContent='Preparando '+(i+1)+' de '+items.length;const p=items[i],url=await api.signed('photos',p.storage_path),r=await fetch(url);if(!r.ok)throw Error('No se pudo obtener '+p.id);z.file(p.id+'.jpg',await r.blob())}download(await z.generateAsync({type:'blob'}),'recuerdos-lote-'+(batch+1)+'.zip');state.textContent='Descarga preparada.'}finally{b.disabled=false}})
 }
}
function renderHelp(){
 app.innerHTML=head('Ayuda y privacidad','Un espacio para disfrutar y cuidar nuestros recuerdos.')+'<div class="card form"><h3>¿Cómo participar?</h3><p>En el menú Promoción NEXUS puedes encontrar a los 22 alumnos. Entra en un perfil para enviar fotos o dedicatorias sin código privado. Para compartir en el álbum general, escanea el QR e introduce el código del evento. Los aportes pasan por revisión antes de publicarse.</p><h3>¿Quién ve las fotografías?</h3><p>El álbum general es privado y requiere el código del evento. Los perfiles individuales son públicos: cualquier visitante puede ver los recuerdos aprobados y aportar fotos o dedicatorias sin crear una cuenta. Recuerda obtener autorización antes de publicar imágenes, especialmente de menores.</p><h3>¿Cómo retirar una fotografía?</h3><p>Contacta al comité de promoción para pedir que eliminen tus fotografías o mensajes. No incluyas datos sensibles en las dedicatorias.</p><h3>Instalar el álbum</h3><p>Desde el menú de tu navegador selecciona Agregar a pantalla de inicio o Instalar aplicación si está disponible.</p><div class="actions"><a class="btn" href="#inicio">Volver al inicio</a></div></div>';
}
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render()});window.addEventListener('keydown',e=>{if(modal.open&&['ArrowLeft','ArrowRight'].includes(e.key)){current=(current+(e.key==='ArrowLeft'?-1:1)+selection.length)%selection.length;drawModal().catch(err)}});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('service-worker.js').catch(()=>{});
init();
