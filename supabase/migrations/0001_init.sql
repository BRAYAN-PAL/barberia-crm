-- =====================================================================
-- CRM Barbería · Esquema inicial (Supabase / PostgreSQL) — nombres en español
-- Pega este archivo en Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------- Tipos ----------
create type public.rol_usuario        as enum ('admin', 'barbero', 'recepcion');
create type public.estado_cita        as enum ('pendiente', 'confirmada', 'realizada', 'cancelada', 'no_asistio');
create type public.metodo_pago        as enum ('efectivo', 'yape', 'plin', 'tarjeta');
create type public.estado_venta       as enum ('pagada', 'pendiente', 'anulada');
create type public.etapa_oportunidad  as enum ('nuevo', 'contactado', 'cita_agendada', 'ganado', 'perdido');
create type public.canal_mensaje      as enum ('whatsapp', 'correo');
create type public.estado_mensaje     as enum ('en_cola', 'enviado', 'entregado', 'leido', 'fallido');

-- ---------- Perfiles (1 por usuario de Supabase Auth) ----------
create table public.perfiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  nombre_completo  text not null default '',
  rol              public.rol_usuario not null default 'recepcion',
  sillon           text,
  avatar_url       text,
  activo           boolean not null default true,
  creado_en        timestamptz not null default now()
);

-- El primer usuario que se registra queda como admin; los demás como recepción.
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfiles (id, nombre_completo, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre_completo', split_part(new.email, '@', 1)),
    case when exists (select 1 from public.perfiles) then 'recepcion'::public.rol_usuario
         else 'admin'::public.rol_usuario end
  );
  return new;
end;
$$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();

-- ---------- Funciones de ayuda para permisos ----------
create or replace function public.es_equipo()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo);
$$;

create or replace function public.es_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and activo and rol = 'admin'
  );
$$;

-- ---------- Clientes ----------
create table public.clientes (
  id                 uuid primary key default gen_random_uuid(),
  nombre_completo    text not null,
  telefono           text,
  correo             text,
  fecha_nacimiento   date,
  notas              text,
  etiquetas          text[] not null default '{}',
  origen             text,
  barbero_preferido  uuid references public.perfiles (id) on delete set null,
  creado_por         uuid references public.perfiles (id) on delete set null default auth.uid(),
  creado_en          timestamptz not null default now()
);
create index clientes_nombre_idx   on public.clientes (lower(nombre_completo));
create index clientes_telefono_idx on public.clientes (telefono);

-- ---------- Servicios ----------
create table public.servicios (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  descripcion   text,
  categoria     text,
  precio        numeric(10,2) not null check (precio >= 0),
  duracion_min  integer not null check (duracion_min > 0),
  activo        boolean not null default true,
  creado_en     timestamptz not null default now()
);

-- ---------- Citas ----------
create table public.citas (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid not null references public.clientes (id) on delete cascade,
  servicio_id  uuid references public.servicios (id) on delete set null,
  barbero_id   uuid references public.perfiles (id) on delete set null,
  inicia_en    timestamptz not null,
  termina_en   timestamptz not null,
  estado       public.estado_cita not null default 'pendiente',
  precio       numeric(10,2),
  notas        text,
  creado_por   uuid references public.perfiles (id) on delete set null default auth.uid(),
  creado_en    timestamptz not null default now(),
  check (termina_en > inicia_en)
);
create index citas_inicio_idx  on public.citas (inicia_en);
create index citas_barbero_idx on public.citas (barbero_id, inicia_en);

-- ---------- Ventas ----------
create table public.ventas (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid references public.clientes (id) on delete set null,
  cita_id      uuid references public.citas (id) on delete set null,
  barbero_id   uuid references public.perfiles (id) on delete set null,
  total        numeric(10,2) not null check (total >= 0),
  propina      numeric(10,2) not null default 0 check (propina >= 0),
  metodo_pago  public.metodo_pago not null,
  estado       public.estado_venta not null default 'pagada',
  creado_por   uuid references public.perfiles (id) on delete set null default auth.uid(),
  creado_en    timestamptz not null default now()
);
create index ventas_fecha_idx on public.ventas (creado_en);

create table public.detalle_venta (
  id               uuid primary key default gen_random_uuid(),
  venta_id         uuid not null references public.ventas (id) on delete cascade,
  servicio_id      uuid references public.servicios (id) on delete set null,
  descripcion      text not null,
  cantidad         integer not null default 1 check (cantidad > 0),
  precio_unitario  numeric(10,2) not null check (precio_unitario >= 0)
);

-- ---------- Oportunidades (prospectos) ----------
create table public.oportunidades (
  id                uuid primary key default gen_random_uuid(),
  nombre            text not null,
  telefono          text,
  servicio_interes  text,
  monto_estimado    numeric(10,2),
  origen            text,
  etapa             public.etapa_oportunidad not null default 'nuevo',
  asignado_a        uuid references public.perfiles (id) on delete set null,
  ultimo_contacto   timestamptz,
  notas             text,
  creado_en         timestamptz not null default now()
);

-- ---------- Mensajes y recordatorios ----------
create table public.plantillas_mensaje (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null,
  canal        public.canal_mensaje not null default 'whatsapp',
  cuerpo       text not null,
  disparador   text,               -- p. ej. 'recordatorio_24h', 'agradecimiento', 'te_extranamos'
  nombre_meta  text,               -- nombre de la plantilla aprobada en Meta
  activa       boolean not null default true,
  creado_en    timestamptz not null default now()
);

create table public.registro_mensajes (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid references public.clientes (id) on delete set null,
  plantilla_id uuid references public.plantillas_mensaje (id) on delete set null,
  canal        public.canal_mensaje not null,
  estado       public.estado_mensaje not null default 'en_cola',
  error        text,
  enviado_en   timestamptz,
  creado_en    timestamptz not null default now()
);

-- =====================================================================
-- Seguridad (Row Level Security)
-- Regla general: solo usuarios activos del equipo pueden ver y editar.
-- Algunas tablas son de escritura exclusiva para el administrador.
-- =====================================================================
alter table public.perfiles           enable row level security;
alter table public.clientes           enable row level security;
alter table public.servicios          enable row level security;
alter table public.citas              enable row level security;
alter table public.ventas             enable row level security;
alter table public.detalle_venta      enable row level security;
alter table public.oportunidades      enable row level security;
alter table public.plantillas_mensaje enable row level security;
alter table public.registro_mensajes  enable row level security;

-- Perfiles: todo el equipo se ve; cada quien edita el suyo (sin cambiar su rol); el admin gestiona todos.
create policy perfiles_ver on public.perfiles for select to authenticated
  using (public.es_equipo() or id = auth.uid());
create policy perfiles_editar_propio on public.perfiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and rol = (select p.rol from public.perfiles p where p.id = auth.uid()));
create policy perfiles_admin on public.perfiles for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- Clientes, citas, ventas, oportunidades: el equipo ve y edita.
create policy clientes_equipo      on public.clientes      for all to authenticated using (public.es_equipo()) with check (public.es_equipo());
create policy citas_equipo         on public.citas         for all to authenticated using (public.es_equipo()) with check (public.es_equipo());
create policy ventas_equipo        on public.ventas        for all to authenticated using (public.es_equipo()) with check (public.es_equipo());
create policy detalle_venta_equipo on public.detalle_venta for all to authenticated using (public.es_equipo()) with check (public.es_equipo());
create policy oportunidades_equipo on public.oportunidades for all to authenticated using (public.es_equipo()) with check (public.es_equipo());

-- Servicios y plantillas: todos leen, solo el admin modifica.
create policy servicios_ver    on public.servicios for select to authenticated using (public.es_equipo());
create policy servicios_admin  on public.servicios for all    to authenticated using (public.es_admin()) with check (public.es_admin());
create policy plantillas_ver   on public.plantillas_mensaje for select to authenticated using (public.es_equipo());
create policy plantillas_admin on public.plantillas_mensaje for all    to authenticated using (public.es_admin()) with check (public.es_admin());

-- Historial de mensajes: el equipo lo lee; los envíos los registra el servidor (service role).
create policy registro_mensajes_ver on public.registro_mensajes for select to authenticated using (public.es_equipo());

-- ---------- Datos de ejemplo (puedes borrarlos) ----------
insert into public.servicios (nombre, categoria, precio, duracion_min, descripcion) values
  ('Corte clásico',              'Cortes', 25, 40, 'Corte con tijera y máquina, lavado incluido.'),
  ('Perfilado de barba',         'Barba',  18, 20, 'Definición de contornos con navaja.'),
  ('Corte + barba',              'Combos', 40, 60, 'Combo completo de corte y barba.'),
  ('Ritual con toalla caliente', 'Barba',  28, 35, 'Afeitado clásico con toalla caliente.');
