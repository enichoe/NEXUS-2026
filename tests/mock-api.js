// Solo para pruebas locales: el navegador intercepta api.js. No se publica.
export const configured=true;
let sessionValue=null;
const student='alfaro-mesahuanza-abigail';
const date='2026-12-16T12:00:00Z';
const dbData={nexus_student_photos:[{id:'p1',student_slug:student,author:'Familia',caption:'Recuerdo de prueba',file_size:100,storage_path:'test.jpg',ready:true,status:'approved',created_at:date}],nexus_student_messages:[{id:'m1',student_slug:student,author:'Amigo',message:'Mensaje aprobado de prueba',status:'approved',created_at:date}]};
const ok=data=>({data,error:null});
export const unwrap=r=>{if(r.error)throw Error(r.error.message);return r.data};
export async function connect(){return db}
export async function session(){return sessionValue}
export async function visitor(){sessionValue={user:{id:'visitor',is_anonymous:true}};return sessionValue.user}
export async function event(){return null}
export async function guest(){return null}
export async function signed(){return location.origin+'/assets/images/logo-promocion.png'}
export async function join(){return null}
export const db={
 auth:{getSession:async()=>ok({session:sessionValue})},
 rpc:async(name,args)=>{
  if(name==='nexus_student_uploads_open')return ok(true);
  if(name==='nexus_submit_message'){
   dbData.nexus_student_messages.unshift({id:'m2',student_slug:args.p_student,author:args.p_author,message:args.p_message,status:'pending',created_at:date});
   window.__submittedMessage=args;return ok('m2')
  }return ok(null)
 },
 from(table){
  const filter=[];let q={
   select(){return q},eq(key,value){filter.push([key,value]);return q},order(){return q},
   range:async(start,end)=>ok((dbData[table]||[]).filter(row=>filter.every(([key,value])=>row[key]===value)).slice(start,end+1))
  };return q
 },
 functions:{invoke:async(name,{body})=>{window.__submittedPhoto={name,student:body.get('student'),author:body.get('author'),size:body.get('original').size,consent:body.get('consent')};return ok({success:true,id:'p2'})}}
};
