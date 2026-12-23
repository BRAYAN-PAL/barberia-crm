-- Evita citas nuevas o cambios reales de inicio en una fecha u hora pasada.
-- Reemplaza la función creada por 0005; no modifica las migraciones aplicadas.
-- Un UPDATE que reenvía el mismo inicia_en histórico (por ejemplo, al guardar
-- notas o estado) sigue permitido. Las citas futuras no tienen límite de hora.

create or replace function public.rechazar_cita_pasada()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_cambia_inicio boolean := false;
begin
  if tg_op = 'INSERT' then
    v_cambia_inicio := true;
  elsif new.inicia_en is distinct from old.inicia_en then
    v_cambia_inicio := true;
  end if;

  if v_cambia_inicio and new.inicia_en < clock_timestamp() then
    raise exception 'No se puede agendar una cita en una fecha u hora anterior al momento actual';
  end if;

  return new;
end;
$$;

drop trigger if exists citas_sin_fecha_pasada on public.citas;
create trigger citas_sin_fecha_pasada
  before insert or update of inicia_en on public.citas
  for each row execute function public.rechazar_cita_pasada();
