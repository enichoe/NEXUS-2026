import * as api from './api.js';
import * as store from './student-api.js';
import {students,studentBySlug,studentByName,initials} from './students.js';
import {compress} from './media.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>new Intl.DateTimeFormat('es-PE',{dateStyle:'long',timeZone:'America/Lima'}).format(new Date(value));
const profileLink=s=>'#alumno/'+s.slug;
const statusText={pending:'Pendiente',approved:'Aprobado',rejected:'Rechazado'};
const empty=(title,msg)=>'<div class="nexus-empty"><strong>'+title+'</strong><p>'+msg+'</p></div>';
const avatar=s=>'<div class="student-avatar" aria-hidden="true"><span>'+esc(initials(s))+'</span></div>';
export function directory(app){
 app.innerHTML='<section class="nexus-heading"><div><div class="eyebrow">NEXUS XXVI · NUESTROS COMPAÑEROS</div><h1>Promoción NEXUS</h1><p>Una historia compartida, 22 recuerdos únicos. Encuentra a tus compañeros y comparte los momentos que siempre llevarán consigo.</p></div><img src="assets/images/logo-promocion.png" alt="Emblema NEXUS XXVI"></section><div class="nexus-search"><label for="student-search">Buscar alumno</label><input id="student-search" type="search" placeholder="Escribe un nombre o apellido" autocomplete="off"><p id="student-count" role="status"></p></div><div class="student-grid" id="student-grid"></div>';
 const grid=app.querySelector('#student-grid'),input=app.querySelector('#student-search');
 const draw=()=>{const q=studentByName(input.value),found=students.filter(s=>studentByName(s.name).includes(q));
  app.querySelector('#student-count').textContent=found.length+' de '+students.length+' alumnos';
  grid.innerHTML=found.map(s=>'<a class="student-card" href="'+profileLink(s)+'">'+avatar(s)+'<div class="student-card-main"><h2>'+esc(s.name)+'</h2><span>Ver recuerdos <span aria-hidden="true">→</span></span></div></a>').join('')||empty('No encontramos alumnos','Prueba con otro nombre o apellido.');
 };input.addEventListener('input',draw);draw();
}
function setFeedback(node,message,error=false){node.textContent=message;node.classList.toggle('is-error',error);}
function wireSubmit(form,fn){
 form.addEventListener('submit',async e=>{e.preventDefault();const submit=form.querySelector('button[type=submit]'),feedback=form.querySelector('[role=status]');
  submit.disabled=true;try{await fn(new FormData(form),form,feedback)}catch(x){setFeedback(feedback,x.message||String(x),true);
   if(window.turnstile&&form.querySelector('.captcha')&&!await api.session().catch(()=>null)){try{window.turnstile.reset(form.querySelector('.captcha'));form.dataset.captcha=''}catch{}}
  }finally{submit.disabled=false}
 });
}
export async function profile(app,slug,{notify,addCaptcha,refreshIdentity,signal}){
 const s=studentBySlug(slug);
 if(!s){app.innerHTML=empty('Alumno no encontrado','Regresa al directorio de la promoción.')+'<a class="btn" href="#promocion">Ver promoción NEXUS</a>';return}
 app.innerHTML='<a class="nexus-back" href="#promocion">← Todos los alumnos</a><section class="student-banner">'+avatar(s)+'<div><div class="eyebrow">PROMOCIÓN NEXUS XXVI</div><h1>'+esc(s.name)+'</h1><p>Colegio Santísima Virgen del Camino</p><div class="profile-actions"><a class="btn" href="#alumno/'+s.slug+'" id="jump-photos">Compartir fotos</a><a class="btn outline" href="#alumno/'+s.slug+'" id="jump-messages">Dejar dedicatoria</a><button class="btn outline" type="button" id="share-profile">Compartir perfil</button></div></div></section><div class="notice nexus-public-note"><strong>Perfil público.</strong> Los recuerdos aprobados serán visibles para cualquier persona. Comparte solo imágenes y textos con autorización.</div><div id="student-connection" role="status"></div><section class="profile-section" id="student-photos"><div class="profile-section-title"><div><h2>Galería de fotos</h2><p>Recuerdos especiales de este alumno.</p></div><button class="btn outline" type="button" id="reload-photos">Actualizar</button></div><div id="student-photo-grid" class="student-photo-grid" aria-live="polite"></div><button id="more-photos" type="button" class="btn outline nexus-more" hidden>Ver más fotos</button><details class="card nexus-upload" id="student-upload"><summary><span>＋ Añadir fotografías</span></summary><form id="student-upload-form"><label class="field">Tu nombre o apodo<input name="author" required maxlength="80" placeholder="Ej. Familia, amigo o compañero"></label><label class="field">Descripción (opcional)<textarea name="caption" maxlength="300" rows="2"></textarea></label><div class="drop" id="student-drop"><strong>Arrastra y suelta tus fotos aquí</strong><p>JPG, PNG o WEBP · hasta 10 imágenes por envío, 25 MB por archivo</p><button class="btn outline" type="button" id="student-pick">Elegir fotografías</button><input id="student-pick-input" class="sr" type="file" accept="image/jpeg,image/png,image/webp" multiple></div><div class="previews" id="student-previews"></div><label class="check"><input type="checkbox" required name="consent"> Tengo permiso para publicar estas imágenes en internet; si aparece un menor, cuento con la autorización de su responsable legal.</label><p class="small muted">Antes de publicarse, las imágenes se revisan. Se comprimen y se eliminan los metadatos.</p><button class="btn" type="submit">Enviar fotografías</button><p class="nexus-feedback" role="status"></p></form></details></section><section class="profile-section" id="student-messages"><div class="profile-section-title"><div><h2>Mensajes y dedicatorias</h2><p>Unas palabras que quedarán para siempre.</p></div><button type="button" class="btn outline" id="reload-messages">Actualizar</button></div><div class="nexus-message-layout"><form class="card" id="student-wish"><h3>Escribe una dedicatoria</h3><label class="field">Nombre de quien escribe<input name="author" required maxlength="80" placeholder="Tu nombre o apodo"></label><label class="field">Mensaje / dedicatoria<textarea name="message" required maxlength="500" placeholder="Escribe tus mejores deseos…" rows="5"></textarea></label><label class="check"><input type="checkbox" name="consent" required> Autorizo que el mensaje sea público y no incluyo datos sensibles ni información de terceros sin permiso.</label><p class="small muted">Se publicará una vez que el comité lo apruebe.</p><button type="submit" class="btn">Enviar dedicatoria</button><p class="nexus-feedback" role="status"></p></form><div><div class="nexus-message-feed" id="student-message-grid" aria-live="polite"></div><button id="more-messages" class="btn outline nexus-more" type="button" hidden>Ver más mensajes</button></div></div></section><dialog id="student-lightbox" class="student-lightbox" aria-label="Fotografía ampliada"></dialog>';
 const root=app.querySelector('.student-banner'),q=sel=>app.querySelector(sel),alive=()=>root.isConnected&&!signal?.aborted;
 const upload=q('#student-upload'),photoForm=q('#student-upload-form'),wish=q('#student-wish'),notice=q('#student-connection');
 q('#jump-photos').onclick=e=>{e.preventDefault();upload.open=true;upload.scrollIntoView({block:'start',behavior:'smooth'});photoForm.elements.author.focus({preventScroll:true})};
 q('#jump-messages').onclick=e=>{e.preventDefault();wish.scrollIntoView({block:'start',behavior:'smooth'});wish.elements.author.focus({preventScroll:true})};
 q('#share-profile').onclick=async()=>{try{if(navigator.share)await navigator.share({title:s.name+' · NEXUS XXVI',url:location.href});else if(navigator.clipboard){await navigator.clipboard.writeText(location.href);notify('Enlace copiado')}else window.prompt('Copia el enlace del perfil',location.href)}catch(e){if(e.name!=='AbortError')notify('No se pudo compartir el enlace.')}};
 const formsEnabled=enabled=>{for(const form of [photoForm,wish])for(const el of form.elements)el.disabled=!enabled;};
 formsEnabled(false);
 const photoGrid=q('#student-photo-grid'),messageGrid=q('#student-message-grid');
 if(!api.db){
  notice.innerHTML='<div class="notice"><strong>Conexión pendiente.</strong> Los perfiles ya están disponibles. Configura Supabase para consultar y publicar recuerdos.</div>';
  photoGrid.innerHTML=empty('Galería aún no conectada','No se han consultado fotografías.');
  messageGrid.innerHTML=empty('Libro aún no conectado','No se han consultado dedicatorias.');
  q('#reload-photos').disabled=true;q('#reload-messages').disabled=true;return;
 }
 let sessionPromise;
 async function ensureVisitor(form){
  if(!await api.session()&&window.ALBUM_CONFIG?.turnstileSiteKey&&!form.dataset.captcha)throw Error('Completa la verificación anti-spam.');
  if(!sessionPromise)sessionPromise=api.visitor(form.dataset.captcha).finally(()=>sessionPromise=null);
  await sessionPromise;
  await refreshIdentity().catch(()=>{});
 }
 photoGrid.textContent='Cargando fotografías…';messageGrid.textContent='Cargando dedicatorias…';
 let uploadsOpen=false;
 let photos=[],messages=[],pagePhoto=0,pageMessage=0,photoBusy=false,msgBusy=false,lightIndex=0,lightVersion=0;
 const light=q('#student-lightbox');
 function signed(bucket,path){return api.signed(bucket,path)}
 async function lightShow(index){
  if(!photos.length||!alive())return;
  lightIndex=(index+photos.length)%photos.length;
  const p=photos[lightIndex],version=++lightVersion;
  light.innerHTML='<div class="modalbar"><strong>'+esc(s.name)+'</strong><button class="iconbtn" id="light-close" type="button">Cerrar ×</button></div><div class="student-bigphoto"><p role="status">Cargando fotografía…</p></div><p>'+esc(p.caption||'Recuerdo compartido')+'</p><p class="small muted">'+esc(p.author)+' · '+date(p.created_at)+'</p><div class="actions"><button class="btn outline" id="light-prev" type="button">← Anterior</button><span>'+ (lightIndex+1)+' / '+photos.length+'</span><button class="btn outline" id="light-next" type="button">Siguiente →</button></div>';
  light.querySelector('#light-close').onclick=()=>light.close();
  light.querySelector('#light-prev').onclick=()=>lightShow(lightIndex-1);
  light.querySelector('#light-next').onclick=()=>lightShow(lightIndex+1);
  if(!light.open)light.showModal();
  const target=light.querySelector('.student-bigphoto');
  try{const url=await signed(store.PHOTO_BUCKET,p.storage_path);if(version!==lightVersion||!light.open||!alive())return;const img=new Image();img.alt=p.caption||'Recuerdo de '+s.name;img.src=url;target.replaceChildren(img)}
  catch{if(version===lightVersion&&light.open)target.textContent='No se pudo visualizar la fotografía.'}
 }
 light.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();lightShow(lightIndex+(e.key==='ArrowLeft'?-1:1))}});
 async function loadPhotos(reset=false){
  if(photoBusy||!alive())return;photoBusy=true;q('#reload-photos').disabled=true;q('#more-photos').disabled=true;
  try{
   const page=reset?0:pagePhoto,rows=await store.studentRows('photos',s.slug,{page});if(!alive())return;
   if(reset){photos=[];photoGrid.replaceChildren();}pagePhoto=page+1;
   for(const p of rows){if(photos.some(x=>x.id===p.id))continue;const index=photos.push(p)-1;
    const card=document.createElement('article');card.className='student-photo';card.innerHTML='<button class="student-picture" type="button" aria-label="Ampliar fotografía"><img loading="lazy" alt="'+esc(p.caption||'Recuerdo de '+s.name)+'"></button><div><p>'+esc(p.caption||'Recuerdo compartido')+'</p><span>'+esc(p.author)+' · '+date(p.created_at)+'</span></div>';
    card.querySelector('button').onclick=()=>lightShow(index);
    photoGrid.append(card);signed(store.THUMB_BUCKET,p.storage_path).then(url=>{card.querySelector('img').src=url}).catch(()=>{card.querySelector('img').alt='Fotografía no disponible'});
   }
   if(!photos.length)photoGrid.innerHTML=empty('Aún no hay fotos publicadas','Comparte el primer recuerdo de este alumno.');
   q('#more-photos').hidden=rows.length<24;
  }catch(e){if(alive()){if(!photos.length)photoGrid.innerHTML=empty('No se pudo consultar la galería','Revisa la conexión y vuelve a intentar.');notify(e.message)}}
  finally{photoBusy=false;if(alive()){q('#reload-photos').disabled=false;q('#more-photos').disabled=false}}
 }
 async function loadMessages(reset=false){
  if(msgBusy||!alive())return;msgBusy=true;q('#reload-messages').disabled=true;q('#more-messages').disabled=true;
  try{
   const page=reset?0:pageMessage,rows=await store.studentRows('messages',s.slug,{page});if(!alive())return;
   if(reset){messages=[];messageGrid.replaceChildren();}pageMessage=page+1;
   for(const m of rows){if(messages.some(x=>x.id===m.id))continue;messages.push(m);const el=document.createElement('article');el.className='card student-message';el.innerHTML='<div class="message-author"><span aria-hidden="true">'+esc(m.author.trim()[0].toUpperCase())+'</span><div><strong>'+esc(m.author)+'</strong><time datetime="'+esc(m.created_at)+'">'+date(m.created_at)+'</time></div></div><p>'+esc(m.message)+'</p>';messageGrid.append(el)}
   if(!messages.length)messageGrid.innerHTML=empty('Aún no hay dedicatorias publicadas','Las dedicatorias nuevas aparecen aquí después de ser aprobadas por el comité en Administración.');
   q('#more-messages').hidden=rows.length<24;
  }catch(e){if(alive()){if(!messages.length)messageGrid.innerHTML=empty('No se pudo consultar el libro','Revisa la conexión y vuelve a intentar.');notify(e.message)}}
  finally{msgBusy=false;if(alive()){q('#reload-messages').disabled=false;q('#more-messages').disabled=false}}
 }
 q('#reload-photos').onclick=()=>loadPhotos(true);q('#more-photos').onclick=()=>loadPhotos();
 q('#reload-messages').onclick=()=>loadMessages(true);q('#more-messages').onclick=()=>loadMessages();
 // Se carga cada sección por separado para evitar que un error o una consulta lenta
 // oculte todo el perfil.
 await Promise.all([loadPhotos(true),loadMessages(true), (async()=>{
  try{const open=await store.canSubmit(s.slug);if(!alive())return;
   if(!open){notice.innerHTML='<div class="notice">Los aportes están cerrados. Puedes seguir viendo los recuerdos publicados.</div>';return}
   uploadsOpen=true;
   if(!await api.session()&&alive()){addCaptcha(photoForm);addCaptcha(wish);}
  }catch(e){if(alive())notice.innerHTML='<div class="notice error">No se pudo verificar si los aportes están abiertos. Revisa la migración de Supabase.</div>';}
 })()]);
 if(!alive())return;
 let selected=[],uploading=false;
 const previews=q('#student-previews'),picker=q('#student-pick-input'),drop=q('#student-drop');
 function drawPreview(){
  if(!alive())return;
  previews.innerHTML=selected.map((item,i)=>'<div class="preview"><img src="'+item.url+'" alt="Vista previa"><button type="button" data-remove="'+i+'" aria-label="Quitar foto" '+(uploading?'disabled':'')+'>×</button><div>'+esc(item.file.name)+'</div><progress value="'+item.progress+'" max="100"></progress><div>'+esc(item.status)+'</div></div>').join('');
  previews.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(uploading)return;URL.revokeObjectURL(selected.splice(+b.dataset.remove,1)[0].url);drawPreview()});
 }
 function addFiles(files){
  if(uploading||picker.disabled)return;
  let invalid=0;
  for(const file of files){if(selected.length>=10){notify('Máximo 10 fotos por envío.');break}
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>25*1024*1024||!file.size){invalid++;continue}
   selected.push({file,url:URL.createObjectURL(file),progress:0,status:'Lista'});
  }
  if(invalid)notify('Algunos archivos no son JPG, PNG o WEBP válidos de hasta 25 MB.');
  drawPreview();
 }
 signal?.addEventListener('abort',()=>{for(const item of selected)URL.revokeObjectURL(item.url);if(light.open)light.close()},{once:true});
 q('#student-pick').onclick=()=>picker.click();picker.onchange=e=>{addFiles(e.target.files);picker.value=''};
 drop.ondragover=e=>{e.preventDefault();if(!picker.disabled)drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');addFiles(e.dataTransfer.files)};
 wireSubmit(photoForm,async(f,form,feedback)=>{
  const author=String(f.get('author')||'').trim(),caption=String(f.get('caption')||'').trim();
  if(!author||!selected.length||!f.has('consent'))throw Error('Escribe tu nombre, selecciona fotos y confirma el permiso.');
  setFeedback(feedback,'Preparando carga…');await ensureVisitor(form);
  uploading=true;drawPreview();let done=0;
  try{
   for(const item of selected){
    if(!alive())break;
    item.progress=15;item.status='Comprimiendo';drawPreview();
    try{const [original,thumb]=await Promise.all([compress(item.file),compress(item.file,500,.75)]);item.progress=55;item.status='Enviando';drawPreview();
     await store.submitPhoto(s.slug,author,caption,original,thumb);item.progress=100;item.status='En revisión';done++;
    }catch(e){item.progress=0;item.status='Error: '+e.message}drawPreview();
   }
  }finally{uploading=false;selected=selected.filter(item=>{if(item.progress===100){URL.revokeObjectURL(item.url);return false}return true});drawPreview();}
  setFeedback(feedback,done?done+' foto(s) enviada(s) al comité para revisión.'+(selected.length?' Reintenta las restantes.':''):'No se enviaron fotos. Revisa los errores de cada archivo.',!done);
 });
 wireSubmit(wish,async(f,form,feedback)=>{
  const author=String(f.get('author')||'').trim(),message=String(f.get('message')||'').trim();
  if(!author||!message||!f.has('consent'))throw Error('Completa tu nombre, mensaje y autorización.');
  await ensureVisitor(form);await store.submitMessage(s.slug,author,message);form.reset();setFeedback(feedback,'¡Gracias! Tu dedicatoria está pendiente de aprobación.');
 });
 formsEnabled(uploadsOpen);
}
export async function adminStudents(body,{notify,signal}){
 body.innerHTML='<div class="profile-section-title"><div><h2>Recuerdos individuales</h2><p>Aprueba únicamente contenido autorizado para publicación en internet.</p></div></div><div id="student-pending-alert"></div><div class="toolbar"><select id="student-admin-kind" aria-label="Tipo de contenido"><option value="photos">Fotografías</option><option value="messages">Dedicatorias</option></select><select id="student-admin-status" aria-label="Estado de revisión"><option value="pending">Pendientes</option><option value="">Todos los estados</option><option value="approved">Aprobados</option><option value="rejected">Rechazados</option></select><select id="student-admin-filter" aria-label="Filtrar por alumno"><option value="">Todos los alumnos</option>'+students.map(s=>'<option value="'+s.slug+'">'+esc(s.name)+'</option>').join('')+'</select></div><div id="student-admin-list" aria-live="polite"></div><div class="actions"><button class="btn outline" id="student-admin-prev">Anterior</button><span id="student-admin-page"></span><button class="btn outline" id="student-admin-next">Siguiente</button></div>';
 const q=s=>body.querySelector(s);let version=0,page=0;
 async function refreshPendingCounts(){
  const [pRes,mRes]=await Promise.all([
   api.db.from('nexus_student_photos').select('id',{count:'exact',head:true}).eq('status','pending'),
   api.db.from('nexus_student_messages').select('id',{count:'exact',head:true}).eq('status','pending')
  ]);
  const pc=pRes.count||0,mc=mRes.count||0,kindEl=q('#student-admin-kind'),alertEl=q('#student-pending-alert');
  if(!kindEl||!alertEl)return;
  kindEl.options[0].textContent='Fotografías'+(pc?' ('+pc+' pendientes)':'');
  kindEl.options[1].textContent='Dedicatorias'+(mc?' ('+mc+' pendientes)':'');
  if(kindEl.value==='photos'&&mc>0){
   alertEl.innerHTML='<div class="notice admin-alert-bar"><span>Tienes <strong>'+mc+'</strong> dedicatoria(s) pendiente(s) de aprobación en perfiles.</span><button class="btn outline" type="button" id="go-pending-msgs">Ver dedicatorias</button></div>';
   q('#go-pending-msgs').onclick=()=>{kindEl.value='messages';q('#student-admin-status').value='pending';page=0;load()};
  }else if(kindEl.value==='messages'&&pc>0){
   alertEl.innerHTML='<div class="notice admin-alert-bar"><span>Tienes <strong>'+pc+'</strong> fotografía(s) pendiente(s) de aprobación en perfiles.</span><button class="btn outline" type="button" id="go-pending-photos">Ver fotografías</button></div>';
   q('#go-pending-photos').onclick=()=>{kindEl.value='photos';q('#student-admin-status').value='pending';page=0;load()};
  }else{
   alertEl.innerHTML='';
  }
 }
 async function load(){
  const id=++version,kind=q('#student-admin-kind').value,student=q('#student-admin-filter').value,status=q('#student-admin-status').value,list=q('#student-admin-list');
  list.textContent='Cargando…';q('#student-admin-prev').disabled=true;q('#student-admin-next').disabled=true;
  refreshPendingCounts().catch(()=>{});
  try{const rows=await store.studentRows(kind,student||null,{all:true,page,limit:30,status});if(!body.isConnected||signal?.aborted||id!==version)return;
   list.innerHTML=rows.map((r,i)=>'<article class="card adminrow">'+(kind==='photos'?'<img data-student-thumb="'+i+'" alt="Fotografía para revisar">':'')+'<div class="details"><strong>'+esc(studentBySlug(r.student_slug)?.name||r.student_slug)+'</strong><div>'+esc(r.author)+' · <span class="pill">'+statusText[r.status]+(kind==='photos'&&!r.ready?' (carga incompleta)':'')+'</span></div><p>'+esc(kind==='photos'?r.caption:r.message)+'</p><small>'+date(r.created_at)+'</small></div><div class="actions"><button class="btn" data-act="approved" data-i="'+i+'" '+(kind==='photos'&&!r.ready?'disabled':'')+'>Aprobar</button><button class="btn outline" data-act="rejected" data-i="'+i+'">Rechazar</button><button class="btn danger" data-act="delete" data-i="'+i+'">Eliminar</button></div></article>').join('')||empty('Sin aportes','No hay recuerdos en esta selección.');
   q('#student-admin-page').textContent='Página '+(page+1);q('#student-admin-prev').disabled=page===0;q('#student-admin-next').disabled=rows.length<30;
   for(const img of list.querySelectorAll('[data-student-thumb]')){const r=rows[+img.dataset.studentThumb];api.signed(store.THUMB_BUCKET,r.storage_path).then(url=>img.src=url).catch(()=>{});}
   for(const b of list.querySelectorAll('[data-act]'))b.onclick=async()=>{if(b.dataset.act==='delete'&&!confirm('¿Eliminar este recuerdo de forma definitiva?'))return;if(b.dataset.act==='approved'&&!confirm('¿Confirmas que este contenido tiene permiso para publicarse en internet?'))return; b.disabled=true;try{await store.moderate(kind,rows[+b.dataset.i],b.dataset.act);notify('Cambios guardados');await load()}catch(e){notify(e.message);b.disabled=false}}
  }catch(e){if(id===version&&body.isConnected)list.textContent='No se pudo cargar: '+e.message;}
 }
 for(const sel of ['#student-admin-kind','#student-admin-filter','#student-admin-status'])q(sel).onchange=()=>{page=0;load()};
 q('#student-admin-prev').onclick=()=>{page=Math.max(0,page-1);load()};q('#student-admin-next').onclick=()=>{page++;load()};await load();
}
