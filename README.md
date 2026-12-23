# CRM Barbería · Atelier Noir & Amber

Stack: **React + Vite + Tailwind** (diseño «Atelier Noir & Amber» de Stitch) y **Supabase** (PostgreSQL + login + permisos).

## Qué incluye
- Inicio de sesión con Supabase Auth, rutas protegidas y permisos por rol (administrador, barbero y recepción).
- Resumen con analítica del negocio y vista operativa del día, agenda con prevención de cruces de horario, clientes y catálogo de servicios.
- Registro de ventas, plantillas de recordatorio, exportación de reportes y configuración del negocio.
- Interfaz adaptable a escritorio y móvil basada en las referencias de Stitch incluidas en el archivo de diseño.
- Políticas Row Level Security para proteger los datos en Supabase.

## Puesta en marcha

Para habilitar el acceso del equipo con **correo o usuario + contraseña**, sigue [Acceso del equipo](supabase/ACCESO_EQUIPO.md): requiere la migración `0009_usuario_equipo.sql` y publicar la Edge Function `login-equipo`.

### 1. Crear el proyecto en Supabase
1. Entra a https://supabase.com, crea un proyecto y espera a que termine de iniciar.
2. En **SQL Editor → New query**, ejecuta los archivos en este orden y pulsa **Run** para cada uno:
   - `supabase/migrations/0001_init.sql`
   - `supabase/migrations/0002_citas_sin_cruces.sql`
   - `supabase/migrations/0003_configuracion_negocio.sql`
   - `supabase/migrations/0004_cobros_atomicos.sql`
   - `supabase/migrations/0005_operacion_y_auditoria.sql`
   - `supabase/migrations/0006_cobro_cita_con_extra.sql`
   - `supabase/migrations/0007_cobro_multiples_renglones.sql`
   - `supabase/migrations/0008_citas_hora_pasada.sql`
   En instalaciones que ya tenían funcionando este CRM, no vuelvas a ejecutar migraciones aplicadas: ejecuta solo las migraciones pendientes (`0003_configuracion_negocio.sql`, `0004_cobros_atomicos.sql`, `0005_operacion_y_auditoria.sql`, `0007_cobro_multiples_renglones.sql` y `0008_citas_hora_pasada.sql`, según corresponda).
   La migración `0007` crea `registrar_cobro_lineas` para guardar un cobro manual con varios servicios, cantidades y precios editables en una sola transacción, con solicitud idempotente y sin cliente asociado.
   La migración `0008` reemplaza la validación de citas de `0005` para rechazar fechas u horas pasadas al crear una cita o cambiar su inicio, usando `clock_timestamp()`. Actualizar solo notas o estado de una cita histórica sigue permitido.
   Si ya habías instalado una versión anterior con nombres en inglés, ejecuta primero `0000_borrar_esquema_ingles.sql`. Ese archivo elimina el esquema anterior; úsalo solo si realmente necesitas reiniciar esa base.
3. Ve a **Authentication → Sign In / Providers** y **desactiva el registro público** («Allow new users to sign up»), para que solo entre quien tú invites.
4. Ve a **Authentication → Users → Add user** y crea tu usuario con correo y contraseña (marca *Auto Confirm User*).
   El **primer usuario creado queda como administrador**; los siguientes quedan como recepción
   (puedes administrar los roles del equipo desde **Configuración**.)

### 2. Conectar la app
1. Instala Node.js 18 o superior.
2. En la carpeta `web`, crea o edita `.env` y completa:
   - `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (en **Project Settings → API**; usa la clave *anon public*, nunca la *service_role*).
   - `VITE_BUSINESS_NAME` con el nombre de la barbería.
3. Ejecuta:
   ```bash
   cd web
   npm install
   npm run dev
   ```
4. Abre http://localhost:5173 e inicia sesión.

### Probar desde un celular en la misma red Wi-Fi
1. En la computadora ejecuta `npm run dev:network` desde la carpeta `web`.
2. En Windows, busca **Dirección IPv4** con `ipconfig` (en la sección del adaptador Wi-Fi conectado).
3. En el navegador del celular, conectado al mismo Wi-Fi, abre `http://DIRECCION-IP:5173` (por ejemplo, `http://192.168.1.20:5173`).
4. Si Windows pregunta si permites conexiones en redes privadas, permite el acceso para tu red Wi-Fi privada.

## Funciones de mensajería
Las plantillas y la lista de citas futuras están disponibles en **Recordatorios**. El envío por WhatsApp se abre como un mensaje prellenado para que el equipo lo revise y lo envíe. El envío automático por WhatsApp o correo requiere configurar un proveedor y un servicio de servidor; no se envían mensajes automáticamente desde esta app.

## Desarrollo
Desde `web`, ejecuta `npm run dev` para desarrollo, `npm test` para las pruebas locales del cobro, del resumen operativo y de los límites de agenda (fecha/hora pasada, hoy, futuro y edición histórica con reloj fijo), y `npm run build` para generar la versión de producción en `web/dist`.

## Crear el APK para Android
Desde `web`, ejecuta `npm run android:apk`. El APK de prueba firmado se genera en `web/android/app/build/outputs/apk/debug/app-debug.apk`. Este APK se puede instalar manualmente en Android; para publicar en Google Play hace falta preparar una firma de lanzamiento propia.

## Capturas del CRM

Las pantallas internas usan datos de demostración.

[Panel principal](docs/capturas/02-Panel-principal.png) · [Agenda](docs/capturas/03-Agenda-de-citas.png) · [Clientes](docs/capturas/04-Clientes.png) · [Servicios](docs/capturas/05-Servicios.png) · [Ventas y caja](docs/capturas/06-Ventas-y-caja.png)
