-- Configuración editable del negocio, administrada desde el CRM.
create table public.configuracion_negocio (
  id integer primary key default 1 check (id = 1),
  nombre text not null default 'Mi Barbería',
  telefono text,
  correo text,
  direccion text,
  hora_apertura time not null default '09:00',
  hora_cierre time not null default '20:00',
  actualizado_en timestamptz not null default now()
);

alter table public.configuracion_negocio enable row level security;
create policy configuracion_ver_equipo on public.configuracion_negocio
  for select to authenticated using (public.es_equipo());
create policy configuracion_admin on public.configuracion_negocio
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

