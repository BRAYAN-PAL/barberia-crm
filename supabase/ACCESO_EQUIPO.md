# Acceso del equipo con correo o usuario

1. Ejecuta `migrations/0009_usuario_equipo.sql` en el SQL Editor del proyecto existente.
2. Publica la Edge Function `login-equipo` desde el panel de Supabase, copiando `functions/login-equipo/index.ts`. Desactiva **Verify JWT** para esta función: es el acceso previo a tener sesión y la contraseña la comprueba Supabase Auth.
   Alternativamente, desde la raíz del CRM, con Supabase CLI autenticada:
   ```powershell
   supabase functions deploy login-equipo --project-ref TU_PROJECT_REF --no-verify-jwt
   ```
3. La función usa las variables del servidor `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, proporcionadas por Supabase. No copies service_role al frontend ni a variables VITE.
4. En la app, como administrador, abre **Configuración → Usuarios de acceso del equipo** y cambia los identificadores iniciales por nombres como `brayan` o `carlos.01`.
5. Cierra sesión y entra usando ese usuario y la contraseña habitual. El correo y contraseña existentes siguen funcionando. Prueba también una contraseña incorrecta y un usuario inexistente: ambos deben rechazar el acceso.

Los nuevos miembros se siguen creando en Authentication → Users con correo y contraseña. El trigger genera su identificador inicial y luego el administrador lo cambia en Configuración. No se modifica la tabla de clientes ni se guardan contraseñas en perfiles.

Los usuarios son únicos, se guardan en minúsculas y aceptan 3–48 caracteres (letras sin tildes, números, punto, guion y guion bajo). El correo nunca se obtiene mediante una consulta pública de usuarios. El acceso por usuario requiere desplegar la función además de ejecutar la migración.

Esta función delega la contraseña a Auth y está sujeta a sus límites de autenticación. Si habilitas CAPTCHA en Auth, integra también el widget y su token en ambos formularios de acceso antes de usarlo; el formulario actual no incluye ese widget.

La migración y la función necesitan verificación en el proyecto real después de publicarlas. No se publican automáticamente al compilar la web o Android.
