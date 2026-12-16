# Verificación de la actualización
- PASS: `node tests/check.mjs` — lista de 22 nombres en JS, TXT y SQL; slugs únicos; renderizado del directorio con DOM mínimo; búsqueda sin tildes; contratos de consulta y envío con mock; filtros por alumno y estado; revisión estática del SQL.
- PASS: `node tests/edge-check.mjs` — ejecución de la Edge Function con Deno/Auth/Storage simulados; verifica rechazo de token, consentimiento y JPEG inválido, reserva, carga de ambos archivos y limpieza al fallar Storage.
- PASS: sintaxis JavaScript y TypeScript comprobada con Node 24.
- PASS: comprobación binaria de backend original (schema.sql, policies.sql, setup-event.sql, upload-photo/index.ts, api.js y media.js) sin modificaciones.
- PENDIENTE: ejecución de `python tests/smoke.py` en un equipo con Chromium instalado. Se intentó ejecutar, pero en el entorno de trabajo falta el binario de Chromium. No se afirma haber comprobado visualmente la web real.
- PENDIENTE: ejecutar migración PostgreSQL, verificar RLS/Storage, publicar Edge Functions, probar persistencia real y completar checklist en un Supabase de pruebas. config.js se entrega sin credenciales.

Las pruebas que usan mocks no sustituyen un entorno real.
