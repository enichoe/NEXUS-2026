const cfg=window.ALBUM_CONFIG||{};
export const configured=!!(cfg.supabaseUrl&&cfg.supabaseKey);
export const slug=cfg.eventSlug||'nexus-xxvi';
export let db=null;
export async function connect(){
 if(configured&&!db){const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');db=createClient(cfg.supabaseUrl,cfg.supabaseKey);}
 return db;
}
export function unwrap(result){if(result.error)throw Error(result.error.message);return result.data}
export async function session(){return unwrap(await db.auth.getSession()).session}
export async function visitor(captchaToken){let s=await session();if(!s)s=unwrap(await db.auth.signInAnonymously({options:{captchaToken}})).session;return s.user}
export async function event(){return unwrap(await db.from('events').select('*').eq('slug',slug).maybeSingle())}
export async function guest(e,user){return unwrap(await db.from('guests').select('*').eq('event_id',e).eq('user_id',user).maybeSingle())}
export async function join(code,name,captchaToken){await visitor(captchaToken);return unwrap(await db.rpc('join_event',{p_slug:slug,p_code:code,p_name:name}))}
export async function signed(bucket,path){return unwrap(await db.storage.from(bucket).createSignedUrl(path,120)).signedUrl}
async function listRows(table,columns,e,all){
 const rows=[];for(let offset=0;;offset+=200){let q=db.from(table).select(columns).eq('event_id',e).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+199);if(!all)q=q.eq('status','approved');const chunk=unwrap(await q);rows.push(...chunk);if(chunk.length<200)return rows;}
}
export async function photos(e,all=false){return listRows('photos','*,reactions(id,guest_id)',e,all)}
export async function messages(e,all=false){return listRows('messages','*',e,all)}
export async function deletePhoto(p){
 for(const [bucket,path] of [['photos',p.storage_path],['thumbnails',p.thumbnail_path]])unwrap(await db.storage.from(bucket).remove([path]));
 unwrap(await db.from('photos').delete().eq('id',p.id))
}
