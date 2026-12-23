-- Guarda cada cobro y su detalle en una sola transacción.
-- solicitud_id permite reintentar con seguridad si se pierde la respuesta de red.
alter table public.ventas add column solicitud_id uuid unique;

create or replace function public.registrar_cobro(
  p_solicitud_id uuid,
  p_cliente_id uuid,
  p_servicio_id uuid,
  p_cantidad integer,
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
  v_servicio public.servicios%rowtype;
begin
  if auth.uid() is null or not public.es_equipo() then
    raise exception 'Usuario sin acceso al equipo';
  end if;
  if p_solicitud_id is null or p_cantidad is null or p_cantidad < 1
     or p_propina is null or p_propina < 0 then
    raise exception 'Datos del cobro inválidos';
  end if;

  -- Un reintento de la misma operación devuelve la venta ya creada.
  select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
  if v_venta_id is not null then
    return v_venta_id;
  end if;

  select * into v_servicio from public.servicios
    where id = p_servicio_id and activo;
  if not found then
    raise exception 'Servicio no disponible';
  end if;

  insert into public.ventas
    (solicitud_id, cliente_id, barbero_id, total, propina, metodo_pago, estado)
  values
    (p_solicitud_id, p_cliente_id, auth.uid(), v_servicio.precio * p_cantidad,
     p_propina, p_metodo_pago, 'pagada')
  on conflict (solicitud_id) do nothing
  returning id into v_venta_id;

  -- Otra solicitud idéntica pudo confirmar mientras esta esperaba el índice único.
  if v_venta_id is null then
    select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
    return v_venta_id;
  end if;

  insert into public.detalle_venta
    (venta_id, servicio_id, descripcion, cantidad, precio_unitario)
  values
    (v_venta_id, v_servicio.id, v_servicio.nombre, p_cantidad, v_servicio.precio);

  return v_venta_id;
end;
$$;

revoke all on function public.registrar_cobro(uuid, uuid, uuid, integer, numeric, public.metodo_pago) from public;
grant execute on function public.registrar_cobro(uuid, uuid, uuid, integer, numeric, public.metodo_pago) to authenticated;
