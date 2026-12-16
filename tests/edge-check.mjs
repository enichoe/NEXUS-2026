import assert from 'node:assert/strict';
import {registerHooks,stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
let handler,operations=[],failBucket='';
globalThis.Deno={env:{get:()=> 'mock'},serve:fn=>handler=fn};
globalThis.__mockSupabase=()=>{
 const ok=data=>({data,error:null});
 return {
  auth:{getUser:async token=>token==='valid'?ok({user:{id:'user-1'}}):{data:null,error:{message:'invalid'}}},
  rpc:async(name,args)=>{operations.push([name,args]);return ok({id:'id1',path:'student/id1.jpg'})},
  storage:{from:bucket=>({
   upload:async(path,blob)=>{operations.push(['upload',bucket,path,blob.size]);return bucket===failBucket?{error:{message:'failed'}}:ok({})},
   remove:async(paths)=>{operations.push(['remove',bucket,paths]);return ok({})}
  })},
  from:table=>({
   update:data=>({eq:async()=>{operations.push(['update',table,data]);return ok({})}}),
   delete:()=>({eq:async()=>{operations.push(['delete',table]);return ok({})}})
  })
 }
};
const edgeUrl=new URL('../supabase/functions/upload-student-photo/index.ts',import.meta.url).href;
registerHooks({
 resolve(specifier,context,next){
  if(specifier.startsWith('https://esm.sh/'))return {url:'mock:supabase',shortCircuit:true};
  return next(specifier,context);
 },
 load(url,context,next){
  if(url==='mock:supabase')return {format:'module',source:'export const createClient = globalThis.__mockSupabase;',shortCircuit:true};
  if(url===edgeUrl)return {format:'module',source:stripTypeScriptTypes(readFileSync(new URL(url),'utf8')),shortCircuit:true};
  return next(url,context);
 }
});
await import(edgeUrl);
assert.equal(typeof handler,'function');
const url='http://local/upload-student-photo';
assert.equal((await handler(new Request(url,{method:'OPTIONS'}))).status,204);
assert.equal((await handler(new Request(url,{method:'POST'}))).status,401);
assert.equal((await handler(new Request(url,{method:'POST',headers:{Authorization:'Bearer invalid'}}))).status,401);
const bytes=Buffer.from(readFileSync(new URL('./fixture-jpeg.b64',import.meta.url),'utf8').trim(),'base64');
function request({consent='yes',file=bytes}={}){
 const body=new FormData();
 for(const [k,v] of Object.entries({student:'alfaro-mesahuanza-abigail',author:'Visitante',caption:'Prueba',consent}))body.append(k,v);
 for(const k of ['original','thumbnail'])body.append(k,new Blob([file],{type:'image/jpeg'}),k+'.jpg');
 return new Request(url,{method:'POST',headers:{Authorization:'Bearer valid'},body});
}
assert.equal((await handler(request({consent:'no'}))).status,400);
assert.equal((await handler(request({file:Buffer.from('bad')}))).status,400);
assert.equal(operations.length,0,'No se reserva ningún archivo inválido');
const result=await handler(request());
assert.equal(result.status,200);assert.equal((await result.json()).status,'pending');
assert.deepEqual(operations.map(x=>x[0]),['nexus_reserve_photo','upload','upload','update']);
assert.equal(operations[0][1].p_user,'user-1');
assert.equal(operations[3][2].ready,true);
operations=[];failBucket='nexus-student-thumbnails';
const failed=await handler(request());assert.equal(failed.status,503);
assert.deepEqual(operations.map(x=>x[0]),['nexus_reserve_photo','upload','upload','remove','remove','delete']);
console.log('OK — Edge Function simulada: token inválido, permiso, JPEG inválido, reserva, carga de dos tamaños, estado pendiente y limpieza ante fallo.');
