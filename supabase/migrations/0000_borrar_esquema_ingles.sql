-- OPCIONAL: ejecútalo SOLO si ya corriste la versión anterior (nombres en inglés).
-- Borra las tablas, tipos y funciones antiguas para poder correr 0001_init.sql limpio.
-- ¡Esto elimina los datos de esas tablas!
drop trigger if exists on_auth_user_created on auth.users;

drop table if exists public.message_log, public.message_templates, public.opportunities,
  public.sale_items, public.sales, public.appointments, public.services,
  public.clients, public.profiles cascade;

drop function if exists public.handle_new_user() cascade;
drop function if exists public.is_staff() cascade;
drop function if exists public.is_admin() cascade;

drop type if exists public.user_role, public.appointment_status, public.payment_method,
  public.sale_status, public.opportunity_stage, public.message_channel, public.message_status;
