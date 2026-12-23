begin;
alter table public.clientes add column registrado boolean not null default true;
-- Las altas rápidas de agenda no equivalen a una ficha registrada.
update public.clientes set registrado = false where origen = 'agenda';
create function public.clasificar_cliente_nuevo()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.origen = 'agenda' then new.registrado := false; end if;
  return new;
end;
$$;
create trigger clasificar_cliente_nuevo before insert on public.clientes
for each row execute function public.clasificar_cliente_nuevo();
commit;
