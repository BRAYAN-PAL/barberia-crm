begin;

alter table public.perfiles add column usuario text;
-- Identificadores iniciales únicos; el administrador puede cambiarlos en Configuración.
update public.perfiles set usuario = 'equipo_' || replace(id::text, '-', '');
alter table public.perfiles alter column usuario set not null;
alter table public.perfiles add constraint perfiles_usuario_formato
  check (usuario ~ '^[a-z0-9][a-z0-9._-]{2,47}$');
create unique index perfiles_usuario_unico on public.perfiles (usuario);

create function public.preparar_usuario_equipo()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.usuario := coalesce(nullif(trim(new.usuario), ''), 'equipo_' || replace(new.id::text, '-', ''));
  elsif new.usuario is distinct from old.usuario then
    if auth.role() = 'authenticated' and not public.es_admin() then
      raise exception 'Solo el administrador puede cambiar el usuario del equipo';
    end if;
  end if;
  new.usuario := lower(trim(new.usuario));
  return new;
end;
$$;
create trigger preparar_usuario_equipo before insert or update of usuario on public.perfiles
  for each row execute function public.preparar_usuario_equipo();

commit;
