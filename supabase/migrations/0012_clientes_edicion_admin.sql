begin;
-- La política de equipo existente conserva lectura y creación, incluidas las
-- altas mínimas desde agenda. Esta restricción se suma solo a UPDATE.
create policy clientes_editar_solo_admin on public.clientes
as restrictive for update to authenticated
using (public.es_admin()) with check (public.es_admin());
commit;
