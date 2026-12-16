# NEXUS XXVI — Directorio y recuerdos individuales

**Colegio Santísima Virgen del Camino · Urb. Valdiviezo, SMP**

## Resultado
- Directorio público de los 22 alumnos de la foto original, con avatares de iniciales y búsqueda por nombre/apellido (ignora tildes).
- URL independiente y compartible por alumno, por ejemplo `index.html#alumno/alfaro-mesahuanza-abigail`. Se conserva navegación hash para que funcione en hosting estático sin reglas de reescritura.
- Galería pública con carga por selección o arrastre de hasta 10 fotos, previsualización, compresión sin metadatos (vía canvas), lightbox, flechas de teclado y paginación.
- Libro de dedicatorias (autor, mensaje de 1–500 caracteres, fecha en horario de Lima, orden descendente).
- No se exige email, contraseña ni código de evento para perfiles públicos. Solo al enviar se crea una sesión anónima en Supabase Auth, reutilizando la sesión existente si la hay.
- Moderación: todo aporte nuevo está pendiente; los visitantes ven solo contenido aprobado. El administrador puede aprobar, rechazar y eliminar desde Administración → Perfiles públicos.
- El álbum general, sus mensajes privados, estadísticas originales, QR, presentación y administración conservan su lógica y sus tablas. Las aportaciones individuales no se mezclan con el álbum general ni con sus estadísticas/exportación.

## Archivos
| Archivo | Función |
|---|---|
| index.html | Enlace de navegación principal, CTA del inicio y nuevos estilos |
| assets/js/app.js | Nuevas rutas, integración en administración y privacidad actualizada |
| assets/js/students.js | 22 alumnos, slug, iniciales y búsqueda |
| assets/js/student-api.js | Lectura paginada, RPC, carga y moderación |
| assets/js/student-ui.js | Vistas de directorio, perfil, formularios, lightbox y administración |
| assets/css/students.css | Diseño responsive azul marino y dorado |
| supabase/students.sql | Migración aditiva de tablas, políticas, funciones, buckets e inserción de los 22 alumnos |
| supabase/functions/upload-student-photo/index.ts | Edge Function nueva; verifica JWT con Auth, límites de tamaño y JPEG, elimina reservas fallidas cuando es posible |
| supabase/config.toml | Registro de la nueva Edge Function |
| service-worker.js | Caché de nueva versión y nuevos módulos |
| ALUMNOS_NEXUS.txt | Transcripción para revisión |
| tests/ | Verificación estática/funcional, prueba opcional de navegador; los mocks solo se utilizan en la prueba |

No se ha sustituido ninguno de los logotipos de tu proyecto base.

## Instalación o actualización de Supabase

### Caso A — Ya existe el proyecto de la aplicación original
1. Haz copia de seguridad del proyecto y prueba primero en un entorno separado; no vuelvas a ejecutar schema.sql ni policies.sql si ya están instalados.
2. En SQL Editor, crea una consulta nueva y ejecuta solamente **supabase/students.sql**. La migración registra los 22 alumnos bajo el evento existente `nexus-xxvi`, y dos tablas separadas para sus fotos y mensajes.
3. Verifica que aparezcan las tablas `nexus_students` (22 filas), `nexus_student_photos`, `nexus_student_messages`.
4. Verifica buckets privados `nexus-student-photos` y `nexus-student-thumbnails`. No los marques como públicos: las políticas de Storage permiten URLs firmadas de 120 segundos solo para fotos aprobadas y administradores.
5. Despliega la nueva Edge Function (abajo). Mantén instalada la original `upload-photo`.
6. Copia la configuración pública de tu proyecto a config.js y despliega los archivos web de la versión nueva.

### Caso B — Proyecto Supabase nuevo
1. Ejecuta, en orden, supabase/schema.sql → supabase/policies.sql → supabase/students.sql.
2. Activa Anonymous Sign-Ins en Authentication. Crea una cuenta administrativa con email confirmado.
3. Edita y ejecuta setup-event.sql desde SQL Editor: usa un código de acceso al álbum general y el email real del administrador; no subas el script editado a la web.
4. Despliega ambas Edge Functions y configura config.js.

### Desplegar la nueva Edge Function
Desde el directorio del proyecto con Supabase CLI instalada y autenticada:
```bash
supabase link --project-ref TU_REFERENCIA
supabase functions deploy upload-student-photo --no-verify-jwt
```
Si es una instalación nueva:
```bash
supabase functions deploy upload-photo --no-verify-jwt
```
Alternativa: en Edge Functions del Dashboard crea `upload-student-photo`, pega el archivo index.ts de esa función, despliega y desactiva Verify JWT integrado (la función **sí valida** el token por medio de Supabase Auth). La comprobación integrada puede no admitir el tipo de clave de tu proyecto.

Variables del servidor: `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`; la función las lee del entorno y normalmente Supabase las provee. Nunca expongas la service role key en el navegador.

### config.js
El archivo original tiene credenciales vacías. Usa la URL y la clave publishable/anon de tu proyecto:
```js
window.ALBUM_CONFIG = {
  supabaseUrl: "https://TU_REFERENCIA.supabase.co",
  supabaseKey: "TU_CLAVE_PUBLICA",
  turnstileSiteKey: "",
  eventSlug: "nexus-xxvi"
};
```
No se necesita ninguna clave nueva en el frontend. Activa y configura CAPTCHA Turnstile en Supabase Auth para producción (site key pública en config.js, secret solo en Supabase). No publiques hasta verificar una carga legítima y el bloqueo del abuso. Los límites por sesión son 50 fotos totales y 20 por hora; 30 mensajes totales y 10 por hora; una nueva identidad podría eludirlos, por lo que se necesita CAPTCHA y supervisión. Los límites cuentan filas existentes; las eliminadas liberan cuota.

## Probar en Windows (local)
Extrae el ZIP. Abre la carpeta NEXUS_XXVI con VS Code; utiliza Live Server o ejecuta:
```powershell
py -m http.server 5500
```
Abre http://localhost:5500/#promocion (no doble clic sobre index.html).
Sin Supabase conectado siguen funcionando los 22 perfiles y el buscador; las cargas y lectura de recuerdos muestran aviso de conexión pendiente.
Con Supabase configurado, verifica:
1. Desde ventana incógnita, abrir directorio y cualquier perfil sin introducir código.
2. Subir una imagen de prueba autorizada y un mensaje. Deben quedar pendientes y no visibles al público.
3. Desde otra sesión, entrar a Administración → Perfiles públicos. Aprobar ambos aportes, y actualizar galería y dedicatorias en la ventana pública.
4. Verificar autor, fecha, destinatario, miniatura, ampliación y que una página de otro alumno no muestre esos recuerdos.
5. Rechazar y eliminar contenido. Al actualizar el perfil ya no debe verse; las URLs firmadas previamente emitidas pueden seguir activas hasta 120 segundos (y una copia descargada no es revocable).
6. Probar que no se pueden leer aportes pendientes por REST o Storage sin privilegios; no se puede insertar directamente una foto ni actualizar su estado con una cuenta anónima; el álbum general sigue exigiendo código.
7. Probar nombres o mensajes de puros espacios, exceso de caracteres, foto inválida, más de 10 fotos por envío y cierre de aportes (Administración → Configuración).
8. Comprueba en Android/iOS y escritorio, escanea QR definitivo y revisa tasas y uso de almacenamiento.

## Publicación y privacidad
Subir únicamente index.html, otras páginas HTML, config.js, manifest.json, assets/ y service-worker.js al hosting estático por HTTPS. No publicar SQL, tests, documentos ni secretos. Las URLs usan #alumno/slug, por lo que no hace falta un servidor de rutas ni Next.js.
Antes de publicar **obtén autorización de cada alumno y de sus padres/tutores si son menores de edad** para publicar sus nombres, fotografías y dedicatorias en Internet; informa cómo pedir retirada y modera con atención. El formulario exige autorización de quien envía, pero eso no sustituye el consentimiento real. Se ha añadido noindex/nofollow para desalentar indexación; no impide acceder, copiar, compartir o guardar contenido. Ninguna web pública puede garantizar que una foto aprobada no se copie.
La moderación del álbum general sigue en su pestaña original. Las fotos de perfiles usan buckets separados, sin abrir los privados. Para deshabilitar aportes de ambos espacios utiliza el interruptor existente de administración (upload_enabled). Si necesitas despublicar el directorio completo, retira el despliegue web o elimina su acceso público y revisa las políticas.
Los mensajes aprobados no se mezclan con las dedicatorias colectivas. Se pueden exportar o respaldar por separado desde Table Editor y Storage (las funciones de exportación del álbum general no incluyen perfiles).

## Pruebas de desarrollo
`node tests/check.mjs` comprueba roster, renderizado de directorio con un DOM mínimo, contrato de llamadas y formato de rutas.
`node tests/edge-check.mjs` verifica la nueva Edge Function con datos de prueba, servicios simulados y un JPEG generado sin información personal. Consulta tests/RESULTADOS.md para el estado de las pruebas.

`python tests/smoke.py` añade una prueba de navegador con Playwright, Pillow y Chromium instalado; el mock se intercepta únicamente durante las pruebas. Si el navegador no está en /usr/bin/chromium, define CHROMIUM_PATH con su ruta.
Las pruebas reales de seguridad y persistencia requieren un proyecto Supabase; no se han desplegado scripts sobre un proyecto remoto ni usado datos de alumnos reales fuera de la lista suministrada.
