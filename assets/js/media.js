const SUPPORTED_TYPES=new Set(['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif']);
const PHOTO_EXT=/\.(jpe?g|png|webp|heic|heif)$/i;
export function isSupportedImage(file){
 if(!file||!file.size||file.size>25*1024*1024)return false;
 const t=(file.type||'').toLowerCase();
 return SUPPORTED_TYPES.has(t)||(!t&&PHOTO_EXT.test(file.name||''));
}
async function loadSource(file){
 if(typeof createImageBitmap==='function'){
  try{return await createImageBitmap(file,{imageOrientation:'from-image'})}catch{}
  try{return await createImageBitmap(file)}catch{}
 }
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url});
  if(img.decode)await img.decode().catch(()=>{});
  return img;
 }catch{
  const t=(file.type||'').toLowerCase();
  if(t.includes('heic')||t.includes('heif')||/\.heic|heif$/i.test(file.name||'')){
   throw Error('Tu teléfono guardó la foto en HEIC. En cámara usa "Más compatible" (JPG) o toma una captura.');
  }
  throw Error('No se pudo leer la imagen desde este navegador.');
 }finally{
  URL.revokeObjectURL(url);
 }
}
function sourceSize(src){
 return {w:src.width||src.naturalWidth||0,h:src.height||src.naturalHeight||0};
}
function drawScaled(src,w,h,max){
 const scale=Math.min(1,max/Math.max(w,h));
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(w*scale));
 canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('El navegador no pudo iniciar el editor de imagen.');
 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(src,0,0,canvas.width,canvas.height);
 return canvas;
}
function toJpegBlob(canvas,quality){
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('No se pudo procesar la imagen.')),'image/jpeg',quality));
}
export async function compress(file,max=1800,quality=.83){
 if(!isSupportedImage(file))throw Error('Formato o tamaño no válido (máx. 25 MB).');
 const src=await loadSource(file);
 let canvas;
 try{
  const {w,h}=sourceSize(src);
  if(!w||!h)throw Error('Imagen sin dimensiones válidas.');
  if(w*h>150000000)throw Error('Imagen demasiado grande.');
  canvas=drawScaled(src,w,h,max);
  return await toJpegBlob(canvas,quality);
 }finally{
  if(typeof src.close==='function')src.close();
  if(canvas)canvas.width=canvas.height=0;
 }
}
export async function compressPair(file){
 if(!isSupportedImage(file))throw Error('Formato o tamaño no válido (máx. 25 MB).');
 const src=await loadSource(file);
 let mainCanvas,thumbCanvas;
 try{
  const {w,h}=sourceSize(src);
  if(!w||!h)throw Error('Imagen sin dimensiones válidas.');
  if(w*h>150000000)throw Error('Imagen demasiado grande.');
  mainCanvas=drawScaled(src,w,h,1800);
 }finally{
  if(typeof src.close==='function')src.close();
 }
 try{
  const original=await toJpegBlob(mainCanvas,.83);
  thumbCanvas=drawScaled(mainCanvas,mainCanvas.width,mainCanvas.height,500);
  const thumb=await toJpegBlob(thumbCanvas,.75);
  return [original,thumb];
 }finally{
  if(mainCanvas)mainCanvas.width=mainCanvas.height=0;
  if(thumbCanvas)thumbCanvas.width=thumbCanvas.height=0;
 }
}
export function download(blob,name){const link=document.createElement('a');const url=URL.createObjectURL(blob);link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
