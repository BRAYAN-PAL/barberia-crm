begin;
-- Una instalación no es una cuenta de cliente. La asociación se decide en el CRM.
create table public.mensajeria_contactos (
  owner text primary key check (owner ~ '^[a-zA-Z0-9-]{20,80}$'),
  nombre_app text not null check (length(btrim(nombre_app)) between 1 and 60),
  cliente_id uuid references public.clientes(id) on delete set null,
  vinculado_por uuid references public.perfiles(id) on delete set null,
  vinculado_en timestamptz,
  creado_en timestamptz not null default now()
);
create index mensajeria_contactos_cliente on public.mensajeria_contactos(cliente_id);
alter table public.mensajeria_contactos enable row level security;
revoke all on public.mensajeria_contactos from anon, authenticated;
grant select on public.mensajeria_contactos to authenticated;
grant all on public.mensajeria_contactos to service_role;
create policy mensajeria_contactos_lectura on public.mensajeria_contactos
for select to authenticated using (public.rol_equipo_actual() in ('admin','recepcion'));

create function public.vincular_cliente_mensajeria(
  p_owner text, p_nombre_app text, p_cliente_id uuid default null,
  p_nuevo_nombre text default null, p_telefono text default null,
  p_desvincular boolean default false
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_actual uuid; v_cliente uuid;
begin
  if public.rol_equipo_actual() is distinct from 'admin' then raise exception 'Solo el administrador puede vincular clientes.' using errcode='42501'; end if;
  if p_owner is null or p_owner !~ '^[a-zA-Z0-9-]{20,80}$' or length(btrim(coalesce(p_nombre_app,''))) not between 1 and 60 then
    raise exception 'Instalación inválida.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mensajeria:' || p_owner,0));
  insert into public.mensajeria_contactos(owner,nombre_app) values(p_owner,btrim(p_nombre_app)) on conflict(owner) do nothing;
  select cliente_id into v_actual from public.mensajeria_contactos where owner=p_owner for update;
  if p_desvincular then
    update public.mensajeria_contactos set cliente_id=null,vinculado_por=null,vinculado_en=null where owner=p_owner;
    return null;
  end if;
  if p_cliente_id is not null then
    if not exists(select 1 from public.clientes where id=p_cliente_id and registrado) then raise exception 'Selecciona un cliente registrado.'; end if;
    v_cliente := p_cliente_id;
  else
    -- Reintentar la creación tras una pérdida de conexión no duplica la ficha.
    if v_actual is not null then return v_actual; end if;
    if length(btrim(coalesce(p_nuevo_nombre,''))) not between 1 and 150 or length(coalesce(p_telefono,''))>40 then raise exception 'Completa el nombre del cliente.'; end if;
    insert into public.clientes(nombre_completo,telefono,registrado,origen)
    values(btrim(p_nuevo_nombre),nullif(btrim(p_telefono),''),true,'mensajeria') returning id into v_cliente;
  end if;
  update public.mensajeria_contactos set cliente_id=v_cliente,vinculado_por=auth.uid(),vinculado_en=now() where owner=p_owner;
  return v_cliente;
end;
$$;
revoke all on function public.vincular_cliente_mensajeria(text,text,uuid,text,text,boolean) from public, anon;
grant execute on function public.vincular_cliente_mensajeria(text,text,uuid,text,text,boolean) to authenticated;
commit;
