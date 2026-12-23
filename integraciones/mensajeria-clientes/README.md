# Mensajería y recordatorios del CRM

## Uso diario

1. Instala `privado/Mensajes.apk` en el teléfono del cliente. Es la app **Mi Barbería 2.2**, código 5; Android 8 o superior. El cliente no necesita el APK del CRM.
2. Solo escribe su nombre y pulsa **Entrar y recibir recordatorios**. La URL y la clave APK vienen integradas; no aparecen en la pantalla.
3. La primera consulta envía su presentación a la hoja de Google. Si se corta la conexión, reintenta con el mismo UUID. La presentación aparece como mensaje visible en el chat de ambas partes.
4. En el CRM, administrador y recepción abren **Recordatorios**. La conexión ya está configurada mediante la función `mensajeria-equipo`; no hay que importar claves en cada dispositivo.
5. El administrador selecciona la conversación y pulsa **Vincular cliente**. Puede elegir una ficha registrada, diferenciando por teléfono, o usar **Registrar nuevo**. La nueva ficha se crea y vincula en una sola transacción.
6. Al vincularla se muestran el nombre del CRM y la próxima cita. En **Preparar un recordatorio** se puede elegir **Recordar próxima cita**, revisar el texto y pulsar **Enviar**.

Los nombres iguales nunca se fusionan automáticamente. Varias instalaciones pueden vincularse a la misma ficha. Cambiar o quitar un vínculo no elimina al cliente ni sus citas. Desvincula primero si necesitas registrar otra ficha para una conversación ya vinculada.

Recepción puede responder y ver las citas del cliente vinculado. Solo el administrador puede registrar desde esta ventana, cambiar vínculos o desvincular. El apartado de WhatsApp se retiró. Los barberos no tienen acceso a la bandeja general; la atienden administrador y recepción.

## Configuración técnica ya aplicada

- Mismas hoja e implementación de Apps Script del ZIP, compatible con `apiVersion: 3`. No se necesitó modificar ni volver a publicar Google Apps Script.
- Secretos `MENSAJERIA_SHEETS_URL` y `MENSAJERIA_RECEIVER_KEY` configurados en Supabase. No se devuelven al navegador y no están en variables `VITE_*`.
- Función `supabase/functions/mensajeria-equipo/index.ts` publicada. Valida sesión, perfil activo y rol en cada llamada. `verify_jwt=false` solo desactiva el verificador de la pasarela; la función verifica el token con Supabase Auth antes de leer o escribir.
- Migraciones `0014_mensajeria_clientes.sql` y `0015_permisos_vinculacion_mensajeria.sql` aplicadas. La segunda cierra los permisos `anon` heredados de la configuración predeterminada de Supabase.
- La URL y la clave emisora del cliente permanecen en el código nativo privado del APK. Ocultarlas en la interfaz no impide extraerlas mediante análisis del APK; el protocolo original sigue identificando instalaciones, no cuentas verificadas.
- Fuentes Android y firma original en `privado/android/`. Esa carpeta está excluida mediante `.gitignore`. No compartas la clave de firma ni `conexion-receptor.json` con los clientes: distribuye solo `Mensajes.apk`.

## Actualizaciones y datos

El paquete del cliente continúa siendo `pe.mensajes.basico`, con la misma firma del APK 2.0 proporcionado. Instalar 2.2 encima conserva `owner`, nombre, conexión y almacenamiento del chat. No desinstales ni borres los datos si quieres conservar esa instalación. La URL y la clave se toman de la configuración existente cuando ya estaba guardada.

El CRM es otro paquete: `com.barberia.crm`, actualizado a 1.7/código 15. Su APK está en `web/android/app/build/outputs/apk/debug/app-debug.apk`.

Los borradores y mensajes pendientes del CRM se guardan por usuario y conversación en el dispositivo. Los vínculos con clientes se guardan en Supabase y se comparten entre las sesiones autorizadas. No se convierten respuestas de texto en confirmaciones de agenda automáticamente: el equipo debe comprobarlas y actualizar la cita. Los envíos de recordatorios requieren pulsar Enviar; no se añadió una tarea de envío programado.

## Verificación realizada

- `npm test --prefix web`: 33 pruebas aprobadas, incluidas comprobaciones del acceso del servidor con Auth simulado, rechazo de roles y ausencia de credenciales en la respuesta.
- `supabase/tests/mensajeria_clientes.sql`: prueba real de base de datos con `ROLLBACK`; verificó asociación con ficha existente, registro, reintento idempotente, conservación de ficha al desvincular y rechazo sin administrador. No quedaron datos de prueba.
- El endpoint desplegado rechaza llamadas sin sesión con HTTP 401.
- Compilación web, compilación y firma del APK del cliente y compilación del APK del CRM correctas. El certificado del cliente coincide con el APK 2.0 original.
- Revisión de interfaz a 1440, 768 y 390 píxeles con datos y peticiones simulados: sin errores de consola ni desbordamiento horizontal. Se comprobó asociación de dos personas con el mismo nombre, plantilla de la cita vinculada, borrador por conversación y envío con máximo una consulta de mensajería en curso. Ningún mensaje de estas pruebas se envió a Google ni a clientes reales.
- Falta la prueba física en un teléfono: instalar el APK del cliente, entrar con un nombre de prueba y comprobar la presentación en un CRM con sesión real; vincular y responder entre ambos dispositivos. No se realizó una instalación en teléfono ni se envió una presentación real durante el desarrollo.

El CRM debe permanecer abierto para terminar los envíos pendientes. El cliente 2.2 puede revisar mensajes de forma periódica en segundo plano y mostrar avisos del sistema; no hay push instantáneo ni cifrado de extremo a extremo. El historial de Google debe conservar el orden de sus filas, usadas como secuencia. Consulta [NOTIFICACIONES.md](NOTIFICACIONES.md) para anuncios generales, permisos, límites y preparación de Firebase.
