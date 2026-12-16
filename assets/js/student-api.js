import * as api from './api.js';
export const PHOTO_BUCKET='nexus-student-photos';
export const THUMB_BUCKET='nexus-student-thumbnails';
const photos='id,student_slug,author,caption,storage_path,file_size,ready,status,created_at';
const messages='id,student_slug,author,message,status,created_at';
export async function studentRows(kind,student=null,{all=false,page=0,limit=24,status=''}={}){
 const table='nexus_student_'+kind;
 let q=api.db.from(table).select(kind==='photos'?photos:messages)
  .order('created_at',{ascending:false}).order('id',{ascending:false});
 if(student)q=q.eq('student_slug',student);
 if(!all){q=q.eq('status','approved');if(kind==='photos')q=q.eq('ready',true);}else if(status)q=q.eq('status',status);
 return api.unwrap(await q.range(page*limit,(page+1)*limit-1));
}
export const canSubmit=student=>api.db.rpc('nexus_student_uploads_open',{s:student}).then(api.unwrap);
export async function submitMessage(student,author,message){
 return api.unwrap(await api.db.rpc('nexus_submit_message',{p_student:student,p_author:author,p_message:message}));
}
export async function submitPhoto(student,author,caption,original,thumbnail){
 const body=new FormData();
 for(const [k,v] of Object.entries({student,author,caption,consent:'yes'}))body.append(k,v);
 body.append('original',original,'photo.jpg');body.append('thumbnail',thumbnail,'thumb.jpg');
 const result=await api.db.functions.invoke('upload-student-photo',{body});
 if(result.error){
  let detail;try{detail=(await result.error.context?.json())?.error}catch{}
  throw Error(detail||result.error.message);
 }
 if(!result.data?.success)throw Error(result.data?.error||'El servidor no confirmó la carga');
 return result.data;
}
export async function moderate(kind,row,status){
 const table='nexus_student_'+kind;
 if(status==='delete'){
  if(kind==='photos'){
   // Primero ocultar el contenido: no dejar una tarjeta pública rota si falla Storage.
   api.unwrap(await api.db.from(table).update({status:'rejected'}).eq('id',row.id));
   for(const bucket of [PHOTO_BUCKET,THUMB_BUCKET])api.unwrap(await api.db.storage.from(bucket).remove([row.storage_path]));
  }
  api.unwrap(await api.db.from(table).delete().eq('id',row.id));
 }else api.unwrap(await api.db.from(table).update({status}).eq('id',row.id));
}
