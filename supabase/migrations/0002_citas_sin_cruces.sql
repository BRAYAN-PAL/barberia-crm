-- =====================================================================
-- Paso 2 · Evita que un barbero tenga dos citas al mismo tiempo.
-- Pega este archivo en Supabase > SQL Editor > New query > Run
-- (Las citas canceladas o con inasistencia no bloquean el horario.)
-- =====================================================================
create extension if not exists btree_gist;

alter table public.citas
  add constraint citas_sin_cruce
  exclude using gist (
    barbero_id with =,
    tstzrange(inicia_en, termina_en) with &&
  )
  where (estado not in ('cancelada', 'no_asistio') and barbero_id is not null);
