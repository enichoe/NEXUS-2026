# NEXUS XXVI · Fiesta de promoción
**Colegio Santísima Virgen del Camino — Urb. Valdiviezo, San Martín de Porres**

Producto: Momentos QR · ED TECH.
## Actualización: directorio y recuerdos por alumno

La sección pública Promoción NEXUS incluye los 22 nombres de la lista oficial, rutas por alumno, galerías y dedicatorias moderadas. Lee primero [GUIA_PERFILES_NEXUS.md](GUIA_PERFILES_NEXUS.md), especialmente si ya tienes datos en Supabase. Esta guía original conserva los pasos para instalar el álbum general privado.

## Guía de instalación, configuración y pruebas

Álbum digital en HTML5, CSS3 y JavaScript Vanilla. No requiere Node.js para ejecutar el sitio ni un proceso de compilación. Usa Supabase para autenticación, datos, Storage, Realtime y una Edge Function que valida las imágenes antes de aceptarlas. QR, ZIP y SDK se cargan por CDN con versiones fijadas. Las fuentes usan Google Fonts. La ilustración de portada es original y se sustituye desde el panel por una fotografía oficial de la promoción.

**Estado:** código entregado sin credenciales ni fotografías de alumnos; conserva los logotipos y la portada incluidos en el archivo original. La fecha está sin definir para ingresarla desde administración. No hay fotos de alumnos ni cuentas simuladas en el sitio. Los nombres reales se incluyen en el directorio; tests/ contiene fixtures exclusivamente para pruebas locales. La conexión real y las pruebas integradas dependen de configurar un proyecto Supabase. Realiza las pruebas del apartado 9 antes de repartir el QR.

## 1. Crear un proyecto Supabase

1. Entra en https://supabase.com/dashboard y crea una cuenta si no tienes.
2. Crea una organización y un proyecto nuevo. Nombre sugerido: `nexus-xxvi-promocion`.
3. Elige una región cercana; crea una contraseña de base de datos segura y guárdala en un gestor de contraseñas. No la pongas en JavaScript.
4. Selecciona el plan adecuado (puedes iniciar con Free, consultando los límites vigentes de almacenamiento, transferencia y funciones). Espera a que el proyecto esté listo.
5. Trabaja en un proyecto nuevo: los scripts de instalación crean tablas con nombres fijos, y no están diseñados para reinstalarse sobre datos existentes.

## 2. Crear tablas y políticas

1. Abre **SQL Editor > New query**.
2. Abre localmente `supabase/schema.sql`, copia todo el contenido, pégalo en el editor y pulsa **Run**. Debe ejecutarse sin errores. Crea tablas, restricciones, funciones, triggers, buckets privados y un evento inicial. RLS queda activo desde el primer script.
3. Crea una segunda consulta y ejecuta el contenido completo de `supabase/policies.sql`. Crea políticas de acceso, permisos, guardas de moderación y publica las tablas necesarias en Realtime. No ejecutes dos veces sin revisar errores. Después ejecuta supabase/students.sql para los perfiles individuales.
4. En **Table Editor** comprueba las tablas events, guests, photos, messages, reactions, administrators, event_secrets y join_attempts.
5. En **Storage** comprueba que existen los buckets **photos**, **thumbnails** y **covers**, todos privados.
6. En la sección de Realtime (o Database > Publications), confirma que photos, messages, reactions y events están en la publicación `supabase_realtime`.
7. Si un SQL falla, no continúes sin resolver el error. Cada script principal usa una transacción para evitar instalaciones parciales.

## 3. Activar autenticación anónima y configurar administradores

1. En **Authentication > Sign In / Providers** (o Auth Settings), activa **Anonymous Sign-Ins**. Los invitados tendrán una sesión autenticada sin correo ni contraseña.
2. Mantén el proveedor Email activado para los administradores.
3. No necesitas habilitar el registro público de cuentas con correo para el panel. Si el Dashboard permite desactivar el registro por correo sin deshabilitar sesiones anónimas, hazlo; no desactives todos los registros si afecta el acceso de invitados.
4. Abre **Authentication > Users > Add user > Create new user**. Crea la cuenta del comité de promoción o el administrador con correo real y una contraseña fuerte. Marca la cuenta como confirmada si tu mecanismo de administración lo requiere.
5. Abre `supabase/setup-event.sql`. Sustituye las dos cadenas que empiezan por REEMPLAZAR por un código privado largo, aleatorio (mínimo 10 caracteres) y por el correo exacto del administrador.
6. Copia el script modificado al SQL Editor, pulsa Run y guarda el código en un lugar seguro. No incluyas ese archivo modificado en la web pública. El código se almacena como hash.
7. Si deseas otro administrador, crea su usuario desde Authentication y ejecuta:

```sql
insert into public.administrators(user_id,event_id,role)
select u.id,e.id,'admin'
from auth.users u cross join public.events e
where lower(u.email)=lower('CORREO-REAL-DEL-SEGUNDO-ADMIN')
and e.slug='nexus-xxvi'
on conflict do nothing;
```

No otorgues el rol a usuarios que no conozcas.

## 4. Implementar la función de carga (obligatorio)

La subida directa a los buckets de fotos desde visitantes está bloqueada. La Edge Function realiza comprobaciones de sesión, propiedad, estado de moderación, tamaño, cabeceras JPEG, dimensiones y segmentos habituales que pueden contener metadatos.

**Desde el Dashboard:**
1. Ve a **Edge Functions** > **Deploy a new function** > editor del navegador (el nombre de estos menús puede variar).
2. Nombra la función exactamente `upload-photo`.
3. Abre `supabase/functions/upload-photo/index.ts` en la carpeta y copia su contenido completo al archivo `index.ts` del editor.
4. Despliega la función. Comprueba que su estado esté activo.
5. En los detalles de la función desactiva **Verify JWT** (la comprobación integrada antigua puede ser incompatible con las claves nuevas). La función implementa su propia verificación obligatoria usando Auth: las solicitudes sin token de sesión válido se rechazan. No elimines esa comprobación.
6. Las variables SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY se leen en el entorno de la función, no desde el navegador. Si la plataforma no las deja disponibles automáticamente, configura los secretos desde Edge Functions, nunca en config.js.

**Alternativa con CLI** (desde la carpeta del proyecto, si tienes Supabase CLI instalado):
```bash
supabase login
supabase link --project-ref TU-REFERENCIA-DEL-PROYECTO
supabase functions deploy upload-photo --no-verify-jwt
supabase functions deploy upload-student-photo --no-verify-jwt
```

La función valida los marcadores JPEG y límites, pero no es un escáner antivirus ni una decodificación completa de archivos hostiles. Revisa las fotos antes de aprobarlas.

## 5. Conectar los archivos web

1. En el Dashboard abre **Connect** o **Project Settings > API Keys**.
2. Copia la URL del proyecto (normalmente https://tu-referencia.supabase.co).
3. Copia la clave **Publishable** (o la clave pública legacy **anon**), no secret/service_role y no la contraseña de la base de datos.
4. Abre `config.js` en la raíz de esta carpeta con el Bloc de notas o VS Code.
5. Reemplaza únicamente los dos campos vacíos:

```js
window.ALBUM_CONFIG = {
  supabaseUrl: "https://TU-REFERENCIA.supabase.co",
  supabaseKey: "TU-CLAVE-PUBLICA",
  turnstileSiteKey: "",
  eventSlug: "nexus-xxvi"
};
```

6. Guarda los cambios. Los valores mostrados arriba son marcadores, no credenciales. La clave pública está pensada para el frontend; los permisos dependen de RLS y de la verificación de la función.

## 6. Protección anti-spam (recomendada antes de compartir)

El SQL limita los intentos de ingreso por cuenta, hasta 50 envíos de fotos y 10 mensajes por invitado. Los reintentos fallidos de carga pueden consumir cuota; el contador no se restablece al eliminar una foto. Una sesión nueva podría eludir estos límites: no sustituyen CAPTCHA o monitoreo de uso.

1. Crea un widget Turnstile en Cloudflare para el dominio definitivo.
2. Configura la clave secreta **solo** en Supabase Authentication > Security / Bot and Abuse Protection: activa CAPTCHA y elige Turnstile.
3. Copia exclusivamente su site key pública en el campo `turnstileSiteKey` de config.js. El control aparecerá al acceder como invitado y al iniciar sesión como administrador.
4. Revisa los límites de rate de autenticación y el uso del proyecto. Comprueba que una sesión legítima puede acceder y que un envío sin CAPTCHA se rechaza cuando la protección esté activa.
5. Si vas a probar el widget en localhost, añade el host de prueba según las opciones de Turnstile, o usa una configuración de prueba separada.

## 7. Probar en tu PC

No abras index.html directamente con doble clic: los módulos ES requieren servidor HTTP.

**Windows con VS Code:** abre la carpeta y usa una extensión de servidor estático (por ejemplo Live Server). Abre la dirección local que indique.
**Alternativa con Python instalado:** en la carpeta raíz abre una terminal:
```powershell
py -m http.server 5500
```
Luego visita http://localhost:5500/.
**Linux/macOS:** `python3 -m http.server 5500`.

- Panel: http://localhost:5500/admin.html (también desde el enlace del pie de página).
- Ingresa con correo y contraseña de la cuenta autorizada.
- Configura fecha, mensaje de bienvenida, portada real, color, intervalo de presentación y cargas.
- Prueba el acceso de invitados usando una ventana de incógnito distinta de la sesión administrativa.
- La galería general está fijada en modo privado con código; los perfiles individuales son públicos. Distribúyelo solo a las familias, estudiantes y personal autorizado.

## 8. Publicar y generar el QR

**Netlify (despliegue manual):**
1. Crea una cuenta y utiliza la opción de desplegar un sitio arrastrando una carpeta.
2. Sube una copia de la carpeta web que contenga index.html, config.js, las demás páginas HTML, assets/, manifest.json, service-worker.js.
3. Excluye supabase/, tests/, README.md, GUIA_PERFILES_NEXUS.md, ALUMNOS_NEXUS.txt y cualquier documento con datos privados o claves secretas.
4. Confirma que tu URL HTTPS funciona en el celular y desde una red diferente.
5. Configura dicha URL en Supabase Authentication > URL Configuration como Site URL. Añade los orígenes de redirección que realmente utilices.
6. Abre la página publicada, entra en Administración > Código QR y descarga PNG o SVG. El QR usa la URL actual sin el código privado.
7. Imprime una prueba a tamaño real, escanéala con Android y iOS y distribuye el código de acceso por separado.

**Otras opciones:** Vercel o GitHub Pages (configura la raíz de publicación con tus archivos web, sin SQL/secretos; la clave pública sí puede estar en config.js). No necesitas instalar un framework. Si usas un subdirectorio, las rutas relativas funcionan.

El QR no caduca por sí mismo, pero depende de que conserves el dominio/URL y el proyecto Supabase activo. No imprimas QR de localhost ni de una dirección temporal.

## 9. Pruebas de funcionamiento y seguridad (lista de aceptación)

Ejecutar antes del evento; no son pruebas ya realizadas sobre tu proyecto.

- [ ] Inicio muestra los datos reales y la foto de portada configurada.
- [ ] Un visitante sin código correcto no obtiene acceso al álbum privado.
- [ ] Sesión anónima desde otro navegador sin registro; código válido permite acceso.
- [ ] Subir JPG/PNG/WEBP; probar cámara desde móvil; carga de 2 fotos y vista previa.
- [ ] JPG inválido o demasiado grande se rechaza, y HEIC recibe orientación para convertir.
- [ ] Foto pendiente no aparece en la galería de invitados. Intentar obtener su URL con otra sesión no autorizada falla.
- [ ] Administrador puede ver fotos pendientes y aprobar solo fotos con ambos archivos.
- [ ] Segunda cuenta de invitado ve la fotografía aprobada; comprobar actualización Realtime.
- [ ] Reacción de corazón no duplica; filtro y búsqueda por autor funcionan.
- [ ] Mensaje enviado permanece pendiente hasta aprobarlo.
- [ ] Invitado no administrador no puede moderar fotos ni cambiar ajustes, incluso usando llamadas directas a la API.
- [ ] Sin sesión válida la función upload-photo responde 401; con sesión de otro invitado responde 403.
- [ ] Eliminación desde panel borra ambos archivos y luego el registro.
- [ ] QR descargado en PNG y SVG lleva a URL HTTPS correcta.
- [ ] Presentación reproduce fotos y muestra QR; probar pausa y siguiente.
- [ ] Desactivar cargas: ningún invitado puede crear nuevas fotos o mensajes.
- [ ] Exportar ZIP por lotes y JSON; abrirlos y verificar los archivos.
- [ ] Revisar auditoría de permisos y almacenamiento, incluyendo pruebas con datos y cuentas de prueba.

## 10. Mantenimiento y privacidad

- Revisa almacenamiento y transferencia en el Dashboard. Las estadísticas locales de almacenamiento son estimaciones de originales, no el total del proyecto.
- Antes del evento, coordina la autorización de las familias y del colegio para la publicación de fotografías de estudiantes. No solicites DNI, teléfonos ni otros datos personales. Aprueba solo material autorizado. Los nombres y dedicatorias aprobados pueden mostrarse a los visitantes que tengan acceso.
- Los enlaces firmados duran 120 segundos; revocar o rechazar una foto no invalida inmediatamente una URL ya emitida. Ocultar descarga **no impide** capturas o guardado del navegador.
- Cambiar el código privado no revoca sesiones de invitados ya inscritos. Si necesitas revocación selectiva no borres invitados con fotos; aplica una migración de revocación de acceso que preserve los recuerdos.
- Descarga los lotes ZIP y exporta JSON periódicamente. Conserva copias de base de datos según tu plan; el JSON de la app no es un sistema de restauración de PostgreSQL.
- Usa el panel para cerrar nuevas cargas tras la fiesta, manteniendo el álbum. Si necesitas eliminar un invitado o contenido, conserva consentimiento y elimina los archivos asociados primero.
- Revisa las cuentas anónimas sin actividad y registros pendientes sin archivos, pero evita borrar una cuenta que tenga recuerdos asociados.
- En caso de “Failed to fetch”, revisa URL, clave, conexión, CDN, estado del proyecto y consola del navegador. En errores “row-level security” verifica orden de scripts y la cuenta autorizada. En errores de la función revisa Logs, nombre exacto y JWT.
- El progreso de subida muestra etapas (preparación, registro, transferencia, confirmación), no el porcentaje exacto de bytes. La app tiene una interfaz instalable PWA; los datos privados no se guardan en la caché del service worker.

## Estructura

```
index.html                Portada y navegación
galeria.html              Entrada a galería
subir.html                Entrada al módulo de carga
mensajes.html             Entrada a buenos deseos
slideshow.html            Modo presentación
admin.html / login.html   Entrada a administración
config.js                 Credenciales públicas y configuración
config.example.js         Plantilla de configuración
assets/css/style.css      Diseño móvil y escritorio
assets/js/app.js          Controlador de vistas e interacciones
assets/js/api.js          Supabase y sesiones
assets/js/media.js        Compresión y descarga
assets/images/            Ilustraciones e iconos
supabase/schema.sql       Tablas, funciones, restricciones, buckets
supabase/policies.sql     Permisos RLS + Realtime
supabase/setup-event.sql  Código privado y administrador
supabase/functions/       Edge Function
manifest.json             Metadatos PWA
service-worker.js         Caché de interfaz, no de fotos
```

## Documentación oficial consultada
- Autenticación anónima: https://supabase.com/docs/guides/auth/auth-anonymous
- CAPTCHA: https://supabase.com/docs/guides/auth/auth-captcha
- Desplegar Edge Functions desde Dashboard: https://supabase.com/docs/guides/functions/quickstart-dashboard
- Autenticación en Edge Functions: https://supabase.com/docs/guides/functions/auth-headers
- Diagnóstico de errores 401: https://supabase.com/kb/troubleshooting/edge-function-401-error-response
