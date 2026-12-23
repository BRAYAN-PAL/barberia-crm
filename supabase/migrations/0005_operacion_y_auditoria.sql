-- Operación diaria: agenda sin fechas pasadas, gastos y auditoría.

create table public.gastos (
  id uuid primary key default gen_random_uuid(),
  descripcion text not null check (length(trim(descripcion)) > 0),
  monto numeric(10,2) not null check (monto > 0),
  fecha date not null default current_date,
  creado_por uuid references public.perfiles (id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);
create index gastos_fecha_idx on public.gastos (fecha desc);

create table public.auditoria (
  id bigint generated always as identity primary key,
  tabla text not null,
  registro_id text,
  accion text not null check (accion in ('creado', 'actualizado', 'eliminado')),
  antes jsonb,
  despues jsonb,
  realizado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now()
);
create index auditoria_fecha_idx on public.auditoria (creado_en desc);
create index auditoria_tabla_idx on public.auditoria (tabla, creado_en desc);

-- Una cita puede ser para hoy o para una fecha futura, nunca una fecha anterior.
create or replace function public.rechazar_cita_pasada()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.inicia_en at time zone 'America/Lima')::date < (now() at time zone 'America/Lima')::date then
    raise exception 'No se puede agendar una cita en una fecha anterior a hoy';
  end if;
  return new;
end;
$$;

drop trigger if exists citas_sin_fecha_pasada on public.citas;
create trigger citas_sin_fecha_pasada
  before insert or update of inicia_en on public.citas
  for each row execute function public.rechazar_cita_pasada();

create or replace function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.auditoria (tabla, registro_id, accion, despues, realizado_por)
    values (tg_table_name, new.id::text, 'creado', to_jsonb(new), auth.uid());
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.auditoria (tabla, registro_id, accion, antes, despues, realizado_por)
    values (tg_table_name, new.id::text, 'actualizado', to_jsonb(old), to_jsonb(new), auth.uid());
    return new;
  else
    insert into public.auditoria (tabla, registro_id, accion, antes, realizado_por)
    values (tg_table_name, old.id::text, 'eliminado', to_jsonb(old), auth.uid());
    return old;
  end if;
end;
$$;

drop trigger if exists auditar_perfiles on public.perfiles;
drop trigger if exists auditar_clientes on public.clientes;
drop trigger if exists auditar_servicios on public.servicios;
drop trigger if exists auditar_citas on public.citas;
drop trigger if exists auditar_ventas on public.ventas;
drop trigger if exists auditar_oportunidades on public.oportunidades;
drop trigger if exists auditar_gastos on public.gastos;
drop trigger if exists auditar_configuracion_negocio on public.configuracion_negocio;
create trigger auditar_perfiles after insert or update or delete on public.perfiles for each row execute function public.registrar_auditoria();
create trigger auditar_clientes after insert or update or delete on public.clientes for each row execute function public.registrar_auditoria();
create trigger auditar_servicios after insert or update or delete on public.servicios for each row execute function public.registrar_auditoria();
create trigger auditar_citas after insert or update or delete on public.citas for each row execute function public.registrar_auditoria();
create trigger auditar_ventas after insert or update or delete on public.ventas for each row execute function public.registrar_auditoria();
create trigger auditar_oportunidades after insert or update or delete on public.oportunidades for each row execute function public.registrar_auditoria();
create trigger auditar_gastos after insert or update or delete on public.gastos for each row execute function public.registrar_auditoria();
create trigger auditar_configuracion_negocio after insert or update or delete on public.configuracion_negocio for each row execute function public.registrar_auditoria();

alter table public.gastos enable row level security;
alter table public.auditoria enable row level security;
create policy gastos_equipo on public.gastos for all to authenticated using (public.es_equipo()) with check (public.es_equipo());
create policy auditoria_admin on public.auditoria for select to authenticated using (public.es_admin());

-- Cobra una cita de forma atómica y la marca como realizada.
-- La solicitud única hace seguro reintentar si se corta la conexión.
create or replace function public.cobrar_cita(
  p_solicitud_id uuid,
  p_cita_id uuid,
  p_propina numeric,
  p_metodo_pago public.metodo_pago
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_venta_id uuid;
  v_cita public.citas%rowtype;
  v_servicio public.servicios%rowtype;
  v_precio numeric;
begin
  if auth.uid() is null or not public.es_equipo() then raise exception 'Usuario sin acceso al equipo'; end if;
  if p_solicitud_id is null or p_propina is null or p_propina < 0 then raise exception 'Datos del cobro inválidos'; end if;

  select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
  if v_venta_id is not null then return v_venta_id; end if;

  select * into v_cita from public.citas where id = p_cita_id for update;
  if not found then raise exception 'La cita no existe'; end if;
  if v_cita.estado in ('cancelada', 'no_asistio') then raise exception 'No se puede cobrar una cita cancelada o sin asistencia'; end if;

  select * into v_servicio from public.servicios where id = v_cita.servicio_id;
  if not found then raise exception 'El servicio de la cita no está disponible'; end if;
  v_precio := coalesce(v_cita.precio, v_servicio.precio);

  insert into public.ventas (solicitud_id, cliente_id, cita_id, barbero_id, total, propina, metodo_pago, estado)
  values (p_solicitud_id, v_cita.cliente_id, v_cita.id, v_cita.barbero_id, v_precio, p_propina, p_metodo_pago, 'pagada')
  on conflict (solicitud_id) do nothing returning id into v_venta_id;
  if v_venta_id is null then
    select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
    return v_venta_id;
  end if;

  insert into public.detalle_venta (venta_id, servicio_id, descripcion, cantidad, precio_unitario)
  values (v_venta_id, v_servicio.id, v_servicio.nombre, 1, v_precio);
  update public.citas set estado = 'realizada' where id = v_cita.id;
  return v_venta_id;
end;
$$;

revoke all on function public.cobrar_cita(uuid, uuid, numeric, public.metodo_pago) from public;
grant execute on function public.cobrar_cita(uuid, uuid, numeric, public.metodo_pago) to authenticated;
