-- Cargo extra del cliente guardado junto al cobro y su detalle.
-- Aplicar después de 0005. No modifica los gastos históricos del negocio.
create or replace function public.cobrar_cita_con_extra(
  p_solicitud_id uuid,
  p_cita_id uuid,
  p_propina numeric,
  p_metodo_pago public.metodo_pago,
  p_extra_descripcion text,
  p_extra_monto numeric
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

  if p_extra_monto is null or p_extra_monto < 0 or (p_extra_monto > 0 and coalesce(length(trim(p_extra_descripcion)), 0) = 0) then
    raise exception 'Indica el concepto y un importe adicional válido';
  end if;

  select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
  if v_venta_id is not null then return v_venta_id; end if;

  select * into v_cita from public.citas where id = p_cita_id for update;
  if not found then raise exception 'La cita no existe'; end if;
  select id into v_venta_id from public.ventas where cita_id = v_cita.id and estado = 'pagada' limit 1;
  if v_venta_id is not null then return v_venta_id; end if;
  if v_cita.estado in ('cancelada', 'no_asistio') then raise exception 'No se puede cobrar una cita cancelada o sin asistencia'; end if;

  select * into v_servicio from public.servicios where id = v_cita.servicio_id;
  if not found then raise exception 'El servicio de la cita no está disponible'; end if;
  v_precio := coalesce(v_cita.precio, v_servicio.precio);

  insert into public.ventas (solicitud_id, cliente_id, cita_id, barbero_id, total, propina, metodo_pago, estado)
  values (p_solicitud_id, v_cita.cliente_id, v_cita.id, v_cita.barbero_id, v_precio + p_extra_monto, p_propina, p_metodo_pago, 'pagada')
  on conflict (solicitud_id) do nothing returning id into v_venta_id;
  if v_venta_id is null then
    select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
    return v_venta_id;
  end if;

  insert into public.detalle_venta (venta_id, servicio_id, descripcion, cantidad, precio_unitario)
  values (v_venta_id, v_servicio.id, v_servicio.nombre, 1, v_precio);
  if p_extra_monto > 0 then
    insert into public.detalle_venta (venta_id, descripcion, cantidad, precio_unitario)
    values (v_venta_id, trim(p_extra_descripcion), 1, p_extra_monto);
  end if;
  update public.citas set estado = 'realizada' where id = v_cita.id;
  return v_venta_id;
end;
$$;

revoke all on function public.cobrar_cita_con_extra(uuid, uuid, numeric, public.metodo_pago, text, numeric) from public;
grant execute on function public.cobrar_cita_con_extra(uuid, uuid, numeric, public.metodo_pago, text, numeric) to authenticated;
