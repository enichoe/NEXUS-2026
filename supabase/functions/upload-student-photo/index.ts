import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (data: object, code = 200) => new Response(JSON.stringify(data), { status: code, headers: cors });
const MAX = 6 * 1024 * 1024;
async function jpeg(file: FormDataEntryValue | null, limit: number, maxDimension: number) {
  if (!(file instanceof File) || file.type !== "image/jpeg" || file.size < 4 || file.size > limit) {
    throw new Error("Archivo JPEG inválido o demasiado grande");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) {
    throw new Error("Contenido no reconocido como JPEG");
  }
  // Exigir un marcador SOF válido y límites de dimensiones. Rechazar segmentos
  // EXIF/XMP/comentarios: las imágenes deben haber pasado por canvas.
  let i = 2, dimensions = false;
  while (i < bytes.length - 1) {
    if (bytes[i++] !== 255) throw new Error("JPEG mal formado");
    while (bytes[i] === 255) i++;
    const marker = bytes[i++];
    if (marker === 0xda) break;
    if (marker === 0xd9 || i + 1 >= bytes.length) throw new Error("JPEG incompleto");
    const length = bytes[i] * 256 + bytes[i + 1];
    if (length < 2 || i + length > bytes.length) throw new Error("Segmento JPEG inválido");
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) throw new Error("No se admiten metadatos privados");
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      const height = bytes[i + 3] * 256 + bytes[i + 4], width = bytes[i + 5] * 256 + bytes[i + 6];
      if (!height || !width || Math.max(height, width) > maxDimension) throw new Error("Dimensiones no permitidas");
      dimensions = true;
    }
    i += length;
  }
  if (!dimensions) throw new Error("JPEG sin dimensiones válidas");
  return file;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Método no permitido" }, 405);
  try {
    const bearer = req.headers.get("Authorization") || "";
    if (!bearer.startsWith("Bearer ")) return reply({ error: "No autorizado" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, key, { auth: { persistSession: false } });
    const { data: auth, error: authError } = await admin.auth.getUser(bearer.slice(7));
    if (authError || !auth.user) return reply({ error: "Sesión inválida" }, 401);
    const size = Number(req.headers.get("content-length"));
    if (size > 8 * 1024 * 1024) return reply({ error: "Solicitud demasiado grande" }, 413);
    // Leer con límite incluso si Content-Length está ausente.
    const reader = req.body?.getReader();
    if (!reader) return reply({ error: "Sin contenido" }, 400);
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > 8 * 1024 * 1024) { await reader.cancel(); return reply({ error: "Solicitud demasiado grande" }, 413); }
      chunks.push(value);
    }
    const raw = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.length; }
    const form = await new Response(raw, { headers: { "Content-Type": req.headers.get("content-type") || "" } }).formData();
    const student = String(form.get("student") || "");
    const author = String(form.get("author") || "").trim();
    const caption = String(form.get("caption") || "").trim();
    if (!/^[a-z0-9-]{1,120}$/.test(student) || !author || author.length > 80 || caption.length > 300 || form.get("consent") !== "yes") {
      return reply({ error: "Datos o consentimiento inválidos" }, 400);
    }
    const original = await jpeg(form.get("original"), MAX, 1800);
    const thumbnail = await jpeg(form.get("thumbnail"), 1024 * 1024, 500);
    const { data: reservation, error: reserveError } = await admin.rpc("nexus_reserve_photo", {
      p_student: student, p_user: auth.user.id, p_author: author, p_caption: caption, p_size: original.size
    });
    if (reserveError || !reservation) return reply({ error: reserveError?.message || "No se pudo reservar la fotografía" }, 400);
    const { id, path } = reservation;
    const files = [["nexus-student-photos", original], ["nexus-student-thumbnails", thumbnail]] as const;
    try {
      for (const [bucket, blob] of files) {
        const { error } = await admin.storage.from(bucket).upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
      }
      const { error } = await admin.from("nexus_student_photos").update({ ready: true }).eq("id", id);
      if (error) throw error;
    } catch (failure) {
      // No publicar registros incompletos; permitir al administrador limpiar los
      // pendientes si Storage no consigue eliminar algún archivo.
      const results = await Promise.all(files.map(([bucket]) => admin.storage.from(bucket).remove([path])));
      if (results.every(r => !r.error)) await admin.from("nexus_student_photos").delete().eq("id", id);
      console.error("Error de carga de perfil", failure);
      return reply({ error: "No se pudo almacenar la fotografía" }, 503);
    }
    return reply({ success: true, id, status: "pending" });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Error de carga" }, 400);
  }
});
