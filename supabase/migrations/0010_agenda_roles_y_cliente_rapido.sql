begin;

create function public.rol_equipo_actual()
returns text language sql stable security definer set search_path = public as $$
  select rol::text from public.perfiles where id = auth.uid() and activo;
$$;
revoke all on function public.rol_equipo_actual() from public;
grant execute on function public.rol_equipo_actual() to authenticated;

create function public.proteger_rol_equipo()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.es_admin() and
    (new.id is distinct from old.id or new.rol is distinct from old.rol or new.activo is distinct from old.activo) then
    raise exception 'Solo el administrador puede cambiar los roles y accesos del equipo' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger proteger_rol_equipo before update on public.perfiles
for each row execute function public.proteger_rol_equipo();
drop policy perfiles_editar_propio on public.perfiles;
create policy perfiles_editar_propio on public.perfiles for update to authenticated
using (id = auth.uid() and public.es_equipo()) with check (id = auth.uid() and public.es_equipo());

create function public.proteger_asignacion_cita()
returns trigger language plpgsql set search_path = public as $$
declare v_rol text;
begin
  -- Operaciones administrativas confiables del servidor conservan su acceso.
  if auth.uid() is null then return new; end if;
  v_rol := public.rol_equipo_actual();
  if v_rol is null then raise exception 'Usuario sin acceso al equipo' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    new.creado_por := auth.uid();
    if v_rol = 'barbero' then
      if new.barbero_id is not null and new.barbero_id <> auth.uid() then
        raise exception 'Solo puedes registrar citas para ti' using errcode = '42501';
      end if;
      new.barbero_id := auth.uid();
    elsif v_rol = 'recepcion' and new.barbero_id is not null then
      raise exception 'Solo el administrador puede asignar un barbero' using errcode = '42501';
    end if;
  else
    if v_rol = 'barbero' and old.barbero_id is distinct from auth.uid() then
      raise exception 'Solo puedes editar tus propias citas' using errcode = '42501';
    end if;
    if v_rol <> 'admin' and (new.barbero_id is distinct from old.barbero_id or new.creado_por is distinct from old.creado_por) then
      raise exception 'Solo el administrador puede reasignar una cita' using errcode = '42501';
    end if;
  end if;
  if new.barbero_id is not null and (tg_op = 'INSERT' or new.barbero_id is distinct from old.barbero_id) then
    if not exists(select 1 from public.perfiles where id = new.barbero_id and activo and rol in ('barbero','admin')) then
      raise exception 'El barbero seleccionado no está disponible';
    end if;
  end if;
  return new;
end;
$$;
create trigger proteger_asignacion_cita before insert or update on public.citas
for each row execute function public.proteger_asignacion_cita();

drop policy citas_equipo on public.citas;
create policy citas_ver_equipo on public.citas for select to authenticated using (public.es_equipo());
create policy citas_crear_equipo on public.citas for insert to authenticated with check (
  public.es_admin() or
  (public.rol_equipo_actual() = 'barbero' and barbero_id = auth.uid()) or
  (public.rol_equipo_actual() = 'recepcion' and barbero_id is null)
);
create policy citas_editar_equipo on public.citas for update to authenticated
using (public.es_admin() or public.rol_equipo_actual() = 'recepcion' or (public.rol_equipo_actual() = 'barbero' and barbero_id = auth.uid()))
with check (public.es_admin() or public.rol_equipo_actual() = 'recepcion' or (public.rol_equipo_actual() = 'barbero' and barbero_id = auth.uid()));
create policy citas_eliminar_admin on public.citas for delete to authenticated using (public.es_admin());

-- Cliente mínimo y cita se crean juntos: si falla el horario, no queda cliente suelto.
-- El ID de solicitud evita duplicar ambos registros al reintentar tras perder conexión.
create function public.crear_cita_agenda(
  p_solicitud_id uuid, p_cliente_id uuid, p_nombre_cliente text,
  p_servicio_id uuid, p_barbero_id uuid, p_inicia_en timestamptz,
  p_termina_en timestamptz, p_precio numeric, p_notas text
) returns uuid language plpgsql security invoker set search_path = public as $$
declare v_cliente_id uuid; v_cita public.citas%rowtype; v_rol text; v_barbero_id uuid;
begin
  v_rol := public.rol_equipo_actual();
  if auth.uid() is null or v_rol is null then raise exception 'Usuario sin acceso al equipo' using errcode='42501'; end if;
  if p_solicitud_id is null then raise exception 'Falta el identificador de solicitud'; end if;
  if v_rol = 'barbero' then
    if p_barbero_id is not null and p_barbero_id <> auth.uid() then raise exception 'Solo puedes registrar citas para ti' using errcode='42501'; end if;
    v_barbero_id := auth.uid();
  elsif v_rol = 'recepcion' then
    if p_barbero_id is not null then raise exception 'Solo el administrador puede asignar un barbero' using errcode='42501'; end if;
    v_barbero_id := null;
  else v_barbero_id := p_barbero_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_solicitud_id::text, 10));
  select * into v_cita from public.citas where id = p_solicitud_id;
  if found then
    if v_cita.creado_por = auth.uid() and v_cita.barbero_id is not distinct from v_barbero_id
      and v_cita.servicio_id is not distinct from p_servicio_id
      and v_cita.inicia_en = p_inicia_en and v_cita.termina_en = p_termina_en
      and v_cita.precio is not distinct from p_precio and v_cita.notas is not distinct from nullif(trim(p_notas),'')
      and ((p_cliente_id is not null and v_cita.cliente_id = p_cliente_id) or
        (p_cliente_id is null and exists(select 1 from public.clientes where id=v_cita.cliente_id and nombre_completo=trim(p_nombre_cliente))))
    then return v_cita.id; end if;
    raise exception 'La solicitud ya fue utilizada. Revisa la agenda antes de crear otra cita';
  end if;
  if p_servicio_id is null or not exists(select 1 from public.servicios where id=p_servicio_id and activo) then
    raise exception 'Elige un servicio disponible';
  end if;
  if p_cliente_id is not null then
    if nullif(trim(p_nombre_cliente),'') is not null then raise exception 'Elige un cliente registrado o escribe un nombre, no ambos'; end if;
    v_cliente_id := p_cliente_id;
  else
    if coalesce(length(trim(p_nombre_cliente)),0) not between 1 and 150 then raise exception 'Indica un nombre de cliente de hasta 150 caracteres'; end if;
    insert into public.clientes(nombre_completo,origen) values(trim(p_nombre_cliente),'agenda') returning id into v_cliente_id;
  end if;
  if p_precio < 0 then raise exception 'El precio no puede ser negativo'; end if;
  insert into public.citas(id,cliente_id,servicio_id,barbero_id,inicia_en,termina_en,precio,notas)
  values(p_solicitud_id,v_cliente_id,p_servicio_id,v_barbero_id,p_inicia_en,p_termina_en,p_precio,nullif(trim(p_notas),''));
  return p_solicitud_id;
end;
$$;
revoke all on function public.crear_cita_agenda(uuid,uuid,text,uuid,uuid,timestamptz,timestamptz,numeric,text) from public;
grant execute on function public.crear_cita_agenda(uuid,uuid,text,uuid,uuid,timestamptz,timestamptz,numeric,text) to authenticated;
commit;
