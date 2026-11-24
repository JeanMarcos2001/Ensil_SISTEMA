-- GENERADO por `npx tsx scripts/doc-sedes-reales.ts` (no se edita a mano: cambie los datos en src/data/realOrg.ts y vuelva a generar).
-- Códigos de sede de las 16 sedes cargadas: el orden en la ciudad (0 = sede principal) y el código de ciudad (2 dígitos). Juntos son los 3 primeros
-- dígitos del número de toda matrícula de la sede (ver docs/CODIGOS_DE_SEDE.md). Los dictó el usuario el 2026-11-23.
--
-- NO es una migración: se ejecuta a mano, una sola vez, en el SQL Editor del proyecto `ensil-sistema`, DESPUÉS de aplicar la migración 0036.
-- Es seguro repetirlo: solo cambia una sede cuyo código sea distinto, y la base no deja cambiar un código que ya usa una matrícula.
-- Ilo (053) no está aquí porque la sede aún no se carga: su código ya está dictado y se agrega junto con la sede.
-- Todo o nada: si falta una sede o algún código choca, no queda nada a medias.

do $$
declare
  s record;
begin
  for s in
    select * from (values
    ('Los Olivos', 1, '10'),
    ('Piura', 0, '73'),
    ('Chiclayo', 0, '74'),
    ('Cajamarca', 0, '76'),
    ('Trujillo', 0, '44'),
    ('San Isidro', 0, '10'),
    ('Huancayo', 0, '64'),
    ('Puno', 0, '51'),
    ('Juliaca', 1, '51'),
    ('Arequipa', 0, '54'),
    ('Cusco Magisterio', 0, '84'),
    ('Cusco Marcavalle', 1, '84'),
    ('Tacna', 0, '52'),
    ('Huaraz', 0, '43'),
    ('Ica', 0, '56'),
    ('Ayacucho', 0, '66')
    ) as t(nombre, orden_ciudad, codigo_ciudad)
  loop
    update public.sedes set orden_ciudad = s.orden_ciudad, codigo_ciudad = s.codigo_ciudad
    where lower(nombre) = lower(s.nombre) and (orden_ciudad is distinct from s.orden_ciudad or codigo_ciudad is distinct from s.codigo_ciudad);
    if not exists (select 1 from public.sedes where lower(nombre) = lower(s.nombre)) then
      raise exception 'No se encontró la sede «%».', s.nombre;
    end if;
  end loop;
end $$;

-- Comprobación: deben verse las 16 sedes, cada una con su código de sede de 3 dígitos.
select id, nombre, orden_ciudad, codigo_ciudad, orden_ciudad::text || codigo_ciudad as codigo_sede, departamento, provincia, estado
from public.sedes
order by codigo_ciudad, orden_ciudad;
