-- Prueba transaccional: no conserva contactos, clientes ni auditoría de prueba.
begin;
do $$
declare v_admin uuid; v_recepcion uuid; v_owner text:=gen_random_uuid()::text; v_cliente uuid; v_reintento uuid; v_count integer;
begin
  select id into v_admin from public.perfiles where rol='admin' and activo limit 1;
  if v_admin is null then raise exception 'La prueba necesita un administrador activo.'; end if;
  if has_table_privilege('anon','public.mensajeria_contactos','SELECT') or has_table_privilege('authenticated','public.mensajeria_contactos','INSERT') then raise exception 'Permisos directos demasiado amplios.'; end if;
  if has_function_privilege('anon','public.vincular_cliente_mensajeria(text,text,uuid,text,text,boolean)','EXECUTE') then raise exception 'El público puede vincular clientes.'; end if;
  perform set_config('request.jwt.claim.sub',v_admin::text,true);
  v_cliente:=public.vincular_cliente_mensajeria(v_owner,'Prueba temporal',null,'Prueba temporal',null,false);
  v_reintento:=public.vincular_cliente_mensajeria(v_owner,'Prueba temporal',null,'Prueba temporal',null,false);
  if v_cliente is distinct from v_reintento then raise exception 'El reintento duplicó el cliente.'; end if;
  if not exists(select 1 from public.clientes where id=v_cliente and registrado and origen='mensajeria') then raise exception 'No se creó una ficha registrada.'; end if;
  if not exists(select 1 from public.mensajeria_contactos where owner=v_owner and cliente_id=v_cliente) then raise exception 'No se guardó el vínculo.'; end if;
  perform public.vincular_cliente_mensajeria(v_owner,'Prueba temporal',null,null,null,true);
  if not exists(select 1 from public.clientes where id=v_cliente) then raise exception 'Desvincular borró la ficha.'; end if;
  v_reintento:=public.vincular_cliente_mensajeria(v_owner,'Prueba temporal',v_cliente,null,null,false);
  if v_cliente is distinct from v_reintento then raise exception 'No se vinculó la ficha existente.'; end if;
  -- Nadie sin perfil admin puede ejecutar la operación, aunque invoque el RPC.
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  begin
    perform public.vincular_cliente_mensajeria(v_owner,'Prueba temporal',v_cliente,null,null,false);
    raise exception 'Se permitió vincular sin un administrador.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
select 'OK: permisos, asociación, registro, reintento y conservación de ficha; cambios de prueba revertidos' as resultado;
