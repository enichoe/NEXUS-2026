export async function compress(file,max=1800,quality=.83){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Formato no compatible. Convierte HEIC a JPG desde tu teléfono.');
 if(file.size>25*1024*1024)throw Error('La imagen supera los 25 MB.');
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
 try{
  if(bitmap.width*bitmap.height>60000000)throw Error('Imagen demasiado grande.');
  const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height)), canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('No se pudo procesar la imagen')),'image/jpeg',quality));
 }finally{bitmap.close()}
}
export function download(blob,name){const link=document.createElement('a');const url=URL.createObjectURL(blob);link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
