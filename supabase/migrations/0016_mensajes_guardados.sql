begin;
create table public.mensajeria_plantillas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check(length(btrim(nombre)) between 1 and 100),
  cuerpo text not null check(length(btrim(cuerpo)) between 1 and 2000),
  creado_en timestamptz not null default now()
);
alter table public.mensajeria_plantillas enable row level security;
revoke all on public.mensajeria_plantillas from anon,authenticated;
grant select on public.mensajeria_plantillas to authenticated;
grant insert,update on public.mensajeria_plantillas to authenticated;
grant all on public.mensajeria_plantillas to service_role;
create policy mensajes_guardados_leer on public.mensajeria_plantillas for select to authenticated
using(public.rol_equipo_actual() in ('admin','recepcion'));
create policy mensajes_guardados_crear on public.mensajeria_plantillas for insert to authenticated
with check(public.rol_equipo_actual()='admin');
create policy mensajes_guardados_editar on public.mensajeria_plantillas for update to authenticated
using(public.rol_equipo_actual()='admin') with check(public.rol_equipo_actual()='admin');
commit;
