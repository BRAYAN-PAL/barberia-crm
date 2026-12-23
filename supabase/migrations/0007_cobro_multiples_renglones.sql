-- Cobro manual con varios renglones (servicio, cantidad y precio unitario).
-- Aplicar después de 0006. No modifica migraciones anteriores.
-- La venta y todo su detalle se guardan en una sola transacción.
-- p_solicitud_id es idempotente: reintentar la misma solicitud devuelve la venta ya creada.

create or replace function public.registrar_cobro_lineas(
  p_solicitud_id uuid,
  p_lineas jsonb,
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
  v_linea jsonb;
  v_servicio public.servicios%rowtype;
  v_servicio_id_text text;
  v_servicio_id uuid;
  v_cantidad_num numeric;
  v_cantidad integer;
  v_precio numeric;
  v_total numeric := 0;
  v_indice integer := 0;
  v_servicio_ids uuid[] := '{}';
  v_descripciones text[] := '{}';
  v_cantidades integer[] := '{}';
  v_precios numeric[] := '{}';
  c_max_lineas constant integer := 50;
  c_max_cantidad constant integer := 1000;
  c_max_precio constant numeric := 1000000;
  c_max_total constant numeric := 99999999.99;
begin
  if auth.uid() is null or not public.es_equipo() then
    raise exception 'Usuario sin acceso al equipo';
  end if;
  if p_solicitud_id is null then
    raise exception 'Solicitud de cobro inválida';
  end if;
  if p_metodo_pago is null or p_metodo_pago::text not in ('efectivo', 'yape', 'plin', 'tarjeta') then
    raise exception 'Método de pago inválido';
  end if;
  if p_lineas is null or jsonb_typeof(p_lineas) is distinct from 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'El cobro debe tener al menos un renglón';
  end if;
  if jsonb_array_length(p_lineas) > c_max_lineas then
    raise exception 'El cobro supera el máximo de renglones permitido';
  end if;
  if p_propina is null
     or p_propina::text !~ '^[0-9]+(\.[0-9]{1,2})?$'
     or p_propina > c_max_total then
    raise exception 'Propina inválida';
  end if;

  -- Valida cada renglón y calcula el total en el servidor.
  for v_linea in select value from jsonb_array_elements(p_lineas) loop
    v_indice := v_indice + 1;

    if jsonb_typeof(v_linea) is distinct from 'object' then
      raise exception 'Renglón % inválido', v_indice;
    end if;

    v_servicio_id_text := v_linea->>'servicio_id';
    if v_servicio_id_text is null
       or v_servicio_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Servicio inválido en el renglón %', v_indice;
    end if;
    v_servicio_id := v_servicio_id_text::uuid;

    if jsonb_typeof(v_linea->'cantidad') is distinct from 'number' then
      raise exception 'Cantidad inválida en el renglón %', v_indice;
    end if;
    begin
      v_cantidad_num := (v_linea->>'cantidad')::numeric;
    exception when others then
      raise exception 'Cantidad inválida en el renglón %', v_indice;
    end;
    if v_cantidad_num <> trunc(v_cantidad_num)
       or v_cantidad_num < 1
       or v_cantidad_num > c_max_cantidad then
      raise exception 'La cantidad del renglón % debe ser un entero positivo dentro del límite', v_indice;
    end if;
    v_cantidad := v_cantidad_num::integer;

    if jsonb_typeof(v_linea->'precio_unitario') is distinct from 'number' then
      raise exception 'Precio inválido en el renglón %', v_indice;
    end if;
    begin
      v_precio := (v_linea->>'precio_unitario')::numeric;
    exception when others then
      raise exception 'Precio inválido en el renglón %', v_indice;
    end;
    -- El texto descarta NaN/Infinity y exige como máximo dos decimales.
    if v_precio::text !~ '^[0-9]+(\.[0-9]{1,2})?$'
       or v_precio < 0
       or v_precio > c_max_precio then
      raise exception 'El precio del renglón % no es válido', v_indice;
    end if;

    v_total := v_total + (v_precio * v_cantidad);
    if v_total > c_max_total then
      raise exception 'El total del cobro supera el máximo permitido';
    end if;

    v_servicio_ids := array_append(v_servicio_ids, v_servicio_id);
    v_cantidades := array_append(v_cantidades, v_cantidad);
    v_precios := array_append(v_precios, v_precio);
  end loop;

  -- Un reintento de la misma operación devuelve la venta ya creada.
  select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
  if v_venta_id is not null then
    return v_venta_id;
  end if;

  -- El catálogo se consulta después de la comprobación idempotente:
  -- un reintento puede devolver la venta aunque el servicio ya esté inactivo.
  for i in 1..array_length(v_servicio_ids, 1) loop
    select * into v_servicio from public.servicios
      where id = v_servicio_ids[i] and activo;
    if not found then
      raise exception 'Servicio no disponible en el renglón %', i;
    end if;
    v_descripciones := array_append(v_descripciones, v_servicio.nombre);
  end loop;

  insert into public.ventas
    (solicitud_id, cliente_id, barbero_id, total, propina, metodo_pago, estado)
  values
    (p_solicitud_id, null, auth.uid(), v_total, p_propina, p_metodo_pago, 'pagada')
  on conflict (solicitud_id) do nothing
  returning id into v_venta_id;

  -- Otra solicitud idéntica pudo confirmar mientras esta esperaba el índice único.
  if v_venta_id is null then
    select id into v_venta_id from public.ventas where solicitud_id = p_solicitud_id;
    return v_venta_id;
  end if;

  for i in 1..array_length(v_servicio_ids, 1) loop
    insert into public.detalle_venta
      (venta_id, servicio_id, descripcion, cantidad, precio_unitario)
    values
      (v_venta_id, v_servicio_ids[i], v_descripciones[i], v_cantidades[i], v_precios[i]);
  end loop;

  return v_venta_id;
end;
$$;

revoke all on function public.registrar_cobro_lineas(uuid, jsonb, numeric, public.metodo_pago) from public;
grant execute on function public.registrar_cobro_lineas(uuid, jsonb, numeric, public.metodo_pago) to authenticated;
