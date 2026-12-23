# Agenda: cliente por nombre y roles

La migración `0010_agenda_roles_y_cliente_rapido.sql` agrega una operación atómica para crear un cliente mínimo y su cita. `0011_recepcion_asigna_barbero.sql` permite que recepción asigne y reasigne barberos. No exige teléfono ni correo ni registro previo. Al guardar, el nombre pasa a Clientes y queda vinculado a la cita. No se combinan personas por coincidencia de nombre.

## Reglas

| Rol | Cita nueva | Asignar/reasignar barbero | Editar citas |
| --- | --- | --- | --- |
| Administrador | Cliente por nombre o registrado; puede dejar sin asignar | Sí, a un administrador o barbero activo | Todas |
| Barbero | Se asigna siempre a la cuenta autenticada, sin selector | No | Solo las suyas |
| Recepción | Cliente por nombre o registrado; puede elegir barbero o dejar sin asignar | Sí, a un administrador o barbero activo | Todas, incluida la asignación |

La cuenta autenticada determina la asignación, no el celular. Resumen operativo, agenda y listas de citas en Ventas se filtran al barbero autenticado. La política de lectura de citas sigue permitiendo al equipo consultar la agenda; los permisos de escritura se restringen en RLS y triggers. No se cambian los permisos generales de consulta de clientes, ventas u otras áreas.

Solo el administrador puede eliminar citas desde la API y cambiar roles o activar/desactivar integrantes del equipo. Se conserva la gestión de usuarios de acceso de `0009`.

## Guardado

La app llama `crear_cita_agenda` para las citas nuevas; las ediciones siguen actualizando la cita existente. La operación conserva las validaciones de hora pasada y cruces de horario. El ID de solicitud evita duplicados al reintentar el mismo formulario. Un fallo revierte tanto cliente como cita. Si se pierde conexión, se debe reintentar en el mismo formulario o revisar la agenda antes de iniciar otra solicitud.

## Instalación y comprobación manual

Aplicar `0010` y después `0011`, si aún no están aplicadas. No volver a ejecutar el esquema inicial ni borrar datos.

1. Iniciar sesión como barbero, crear una cita futura con «Solo nombre» y confirmar que aparece asignada a ese usuario sin selector de barbero.
2. Iniciar como administrador: comprobar la asignación y la posibilidad de reasignar a otro barbero activo.
3. Como recepción: comprobar que puede elegir un barbero activo y cambiar el barbero de una cita existente, sin poder modificar los roles del equipo.
4. Probar un horario ya ocupado: no debe quedar un cliente nuevo al rechazarse la cita.
5. Si una llamada falla por conexión, reintentar en el mismo formulario y comprobar que hay una sola cita.

No se deben usar credenciales ajenas para estas comprobaciones ni dejar registros de prueba en producción. La compilación no sustituye estas comprobaciones con las cuentas reales del equipo.
