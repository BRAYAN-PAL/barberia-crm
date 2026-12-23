# Anuncios y avisos — cliente 2.2 / CRM 1.7

## Lo que está implementado

El apartado Recordatorios ya no contiene el acceso a WhatsApp. Administrador y recepción ven las conversaciones de la app; el administrador tiene **Nuevo anuncio**. Permite elegir todos los contactos con app o solo clientes registrados y vinculados, personalizar el nombre, revisar el texto, guardar mensajes reutilizables y enviar una copia a cada instalación distinta. Dos personas con el mismo nombre no se unen. Si el mismo cliente tiene dos teléfonos vinculados, ambos reciben una copia.

Los destinatarios se fijan al pulsar Enviar. Los UUID del lote y de sus copias quedan guardados antes de empezar; las copias confirmadas en Google se retiran de pendientes. La pantalla muestra cuántas se guardaron y cuántas faltan. Si se corta la conexión se reintenta el mismo ID. Es necesario mantener abierto el CRM hasta terminar; si se cierra, los pendientes se conservan en ese mismo navegador o dispositivo para continuar después. No es una tarea de envío programado en el servidor.

La migración `0016_mensajes_guardados.sql` ya se aplicó. Los textos reutilizables están en `mensajeria_plantillas`, con lectura para administrador/recepción y creación/edición solo para administrador. Se conservaron los registros anteriores de WhatsApp en la base, sin exponer su antiguo apartado ni borrar datos históricos.

## Activar avisos en el teléfono

1. Actualiza la app del cliente instalando `privado/Mensajes.apk` encima de la versión anterior. Es **Mi Barbería 2.2**, código 5, mismo paquete y firma.
2. Abre la app y permite las notificaciones cuando Android lo solicite. En Android 13 o superior se pide `POST_NOTIFICATIONS`; no se puede habilitar ese permiso a escondidas.
3. Desde el botón de perfil/información del chat se puede cambiar el nombre, activar/desactivar **Recibir avisos de mensajes y ofertas** o abrir **Permisos de notificaciones** del sistema.
4. El aviso abre la conversación. En la pantalla bloqueada muestra una descripción genérica; el contenido se declara privado.

Con el chat abierto se mantiene la consulta cada segundo y se evita duplicar avisos del sistema. Al salir, se programa una revisión de oportunidad después de unos 30 segundos, sujeta al planificador de Android, y una tarea periódica con intervalo de 15 minutos. No hay garantía de que Android la ejecute exactamente en ese momento: ahorro de batería, restricciones del fabricante, falta de red o inactividad pueden retrasarla. Forzar detención de la app la bloquea hasta abrirla otra vez.

La tarea se conserva tras reiniciar el teléfono mediante JobScheduler persistente y el permiso `RECEIVE_BOOT_COMPLETED`. No hay un servicio permanente, bucles de sondeo cada segundo en segundo plano ni exclusión forzada del ahorro de batería. También se declara `ACCESS_NETWORK_STATE` para condicionar las tareas a que exista conexión.

El cursor de notificaciones es separado de leído/recibido del chat. Las revisiones de fondo no marcan mensajes como leídos ni a la persona como En línea. La confirmación de recibido del protocolo original se actualiza al sincronizar el chat, no por mostrar un aviso local.

Fuentes oficiales: [JobInfo.Builder y tareas periódicas](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [permiso de notificaciones de Android](https://developer.android.com/develop/ui/compose/notifications/notification-permission).

## Pasar a avisos instantáneos con Firebase

La versión 2.2 usa avisos periódicos. **Firebase Cloud Messaging no está integrado todavía** porque no existe un proyecto Firebase configurado para la barbería. Agregar un archivo JSON por sí solo no lo activa.

Preparación en tu cuenta de Google:

1. Entra a [Firebase Console](https://console.firebase.google.com/) y crea un proyecto para la barbería.
2. En Configuración del proyecto, agrega una aplicación **Android** con el paquete exacto **`pe.mensajes.basico`**. No uses el paquete del CRM: los avisos son para los clientes.
3. Descarga `google-services.json` y guárdalo dentro de `privado/android/firebase/`. Ese archivo identifica la app de Firebase; no es la clave privada de envío del servidor.
4. Comprueba que el proyecto tenga habilitada la API **Firebase Cloud Messaging API (HTTP v1)**.
5. Prepara una cuenta de servicio con permiso mínimo para enviar mensajes FCM. Si generas una clave JSON, consérvala en la carpeta privada para instalarla como secreto del servidor; no debe ir dentro del APK ni del frontend del CRM y no hace falta pegar su contenido en el chat.

Con el proyecto preparado, la integración técnica pendiente es:

- Incorporar el SDK Firebase Messaging al proyecto Android y adaptar su compilación actual (ahora usa javac/d8 directamente).
- Registrar y renovar el token FCM de cada instalación; vincularlo de forma autenticada con su owner, sin aceptar tokens o propietarios arbitrarios enviados por terceros.
- Añadir FirebaseMessagingService y recepción de mensajes, manteniendo permiso, canal y apertura del chat.
- Enviar el aviso desde Supabase usando HTTP v1 solo después de confirmar el UUID del mensaje en Google. La clave privada permanece en el servidor y debe excluirse del APK.
- Hacer idempotente el aviso, limpiar tokens caducados y comprobar en teléfono real los escenarios de app abierta, en segundo plano y cerrada. Mantener las consultas periódicas como recuperación si falla el push.

Se mantendrían el paquete, la firma y las preferencias, incrementando la versión del APK. Los avisos de Firebase pueden llegar mucho antes que el sondeo periódico, pero tampoco deben prometerse como entrega instantánea garantizada.

Guías oficiales: [preparar Firebase Cloud Messaging en Android](https://firebase.google.com/docs/cloud-messaging/android/get-started), [envío desde un servidor con HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api).

## Comprobaciones y límites de esta entrega

- 33 pruebas automatizadas del proyecto aprobadas, incluidas selección de destinatarios, nombres iguales, UUID por copia, personalización y validación de todo el lote antes de guardarlo.
- Interfaz revisada con datos y solicitudes simulados a 1440, 768 y 390 px, incluido el editor y encolado de anuncios. No se mandaron ofertas reales a clientes durante las pruebas.
- APK del cliente compilado y firma verificada; incluye permiso de avisos, canal y JobService protegido por BIND_JOB_SERVICE. APK del CRM compilado.
- No había teléfono conectado por ADB. La recepción real de notificaciones, el permiso y la ejecución en segundo plano todavía requieren una prueba en un teléfono. No se afirma que esa prueba física ya se haya realizado.
