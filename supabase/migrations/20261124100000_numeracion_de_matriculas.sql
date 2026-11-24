-- =====================================================================================================================
-- 0036 · Número de matrícula: código de sede (3 dígitos) + correlativo nacional (4 dígitos o más)
-- ---------------------------------------------------------------------------------------------------------------------
-- Hasta ahora una matrícula se llamaba `MAT-AAAA-NNN` (el sistema la numeraba por año). Los contratos que ya se imprimen llevan otro número, de 7 dígitos:
--   · los 3 primeros son el CÓDIGO DE SEDE de la sede donde se matricula: el orden en la ciudad (1 dígito; 0 = la sede principal de la ciudad) y el código de ciudad
--     (2 dígitos; igual en todas las sedes de la ciudad). Ej.: San Isidro 010, Los Olivos 110.
--   · los 4 últimos son el CORRELATIVO NACIONAL: uno solo para todo el grupo, sin repetidos y sin reinicio por año. Pasado el 9 999 sigue con 5 dígitos.
-- Ej.: la matrícula 51 hecha en Piura (073) es 0730051. Esta migración pone ese número en el sistema.
--
-- 1. SEDES. Dos columnas nuevas, `orden_ciudad` (0 a 9) y `codigo_ciudad` (2 dígitos); van juntas o ninguna (una sede sin código existe, pero no puede matricular).
--    El código de 3 dígitos en conjunto es único entre TODAS las sedes (también las inactivas: no se reutiliza), lo que a la vez hace que una ciudad tenga una
--    sola sede principal. El código se puede corregir mientras ninguna matrícula lo use; después la base no deja cambiarlo ni eliminar la sede (los números
--    ya impresos no se modifican).
-- 2. MATRÍCULAS. El id (el número) pasa a ser `^[0-9]{7,12}$`; las 5 matrículas de prueba (`MAT-AAAA-NNN`) siguen siendo válidas hasta que se borren con el resto
--    de los datos de prueba. El correlativo (lo que sigue después de los 3 primeros dígitos) es único; el número debe empezar con el código de una sede.
-- 3. PRIMER NÚMERO DEL SISTEMA. `configuracion_matriculas.primer_numero` (una sola fila, por defecto 1): el correlativo nunca baja de ahí. Se fija UNA vez al lanzar
--    (`update public.configuracion_matriculas set primer_numero = 2000;`, sin pantalla): así lo que siga saliendo en papel en las sedes que todavía no se digitalizan
--    no se cruza con lo que numera el sistema. Las matrículas activas de papel se cargan con el número que ya tienen impreso.
-- 4. ASIGNACIÓN. La pantalla manda la matrícula con un BORRADOR (`MAT-~1~`, ya sin año); la base lo cambia por el número real con el código de la sede de ESA matrícula
--    y el siguiente correlativo nacional (mismo candado y mismo orden que los demás códigos, migración 0019). Una sede sin código no puede matricular. El contrato y
--    la ficha ya no tienen número propio (`CTR-` y `FIC-` dejaron de existir): llevan el número de la matrícula y su versión.
-- El número queda congelado: un traslado de sede no lo cambia (los 3 primeros dígitos dicen dónde se matriculó).
-- Los errores de negocio usan el código EN001 (texto en español, el mismo que el sistema: `utils/matriculaNumber.ts`).
-- Para deshacer: supabase/deshacer/20261124100000_numeracion_de_matriculas.down.sql
-- Después de aplicarla: cargar los códigos con supabase/seed/codigos_de_sede.sql (generado desde src/data/realOrg.ts).
-- =====================================================================================================================

begin;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Sedes: el código de sede
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.sedes add column orden_ciudad smallint;
alter table public.sedes add column codigo_ciudad text;
alter table public.sedes add constraint sedes_codigo_sede_check check (
  (orden_ciudad is null and codigo_ciudad is null)
  or (orden_ciudad is not null and codigo_ciudad is not null and orden_ciudad between 0 and 9 and codigo_ciudad ~ '^[0-9]{2}$')
);
-- La pareja es única (los nulos no cuentan: varias sedes pueden estar aún sin código): el código de 3 dígitos no se repite y una ciudad tiene una sola sede con orden 0
create unique index sedes_codigo_sede_unico on public.sedes (orden_ciudad, codigo_ciudad);
comment on column public.sedes.orden_ciudad is 'Orden de la sede en su ciudad (un dígito): 0 = la sede principal, la más importante (se elige a mano). Es el primer dígito del código de sede.';
comment on column public.sedes.codigo_ciudad is 'Código de ciudad (2 dígitos), igual en todas las sedes de la ciudad. Con el orden forma el código de sede (3 dígitos) que abre el número de toda matrícula de la sede.';

-- El código de sede ya usado por una matrícula no se cambia ni se quita (los números ya impresos no se modifican); mientras ninguna lo use, se corrige libremente.
-- La función corre con los permisos de su dueño: mira TODAS las matrículas, aunque la cuenta que edita la sede no las vea.
create function app.sede_codigo_guarda() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_antes   text;
  v_despues text;
begin
  v_antes := case when old.orden_ciudad is not null then old.orden_ciudad::text || old.codigo_ciudad end;
  v_despues := case when new.orden_ciudad is not null then new.orden_ciudad::text || new.codigo_ciudad end;
  if v_antes is not null and v_antes is distinct from v_despues
     and exists (select 1 from public.matriculas m where m.id ~ '^[0-9]{7,12}$' and left(m.id, 3) = v_antes) then
    raise exception 'No se puede cambiar el código de sede %: ya hay matrículas con ese número. Los números ya impresos no se modifican.', v_antes using errcode = 'EN001';
  end if;
  return new;
end;
$$;
create trigger sedes_codigo_trg before update of orden_ciudad, codigo_ciudad on public.sedes for each row execute function app.sede_codigo_guarda();

create function app.sede_codigo_eliminar_guarda() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_codigo text := case when old.orden_ciudad is not null then old.orden_ciudad::text || old.codigo_ciudad end;
begin
  if v_codigo is not null and exists (select 1 from public.matriculas m where m.id ~ '^[0-9]{7,12}$' and left(m.id, 3) = v_codigo) then
    raise exception 'No se puede eliminar la filial: hay matrículas con su código de sede %. Inactívela si ya no se usa.', v_codigo using errcode = 'EN001';
  end if;
  return old;
end;
$$;
create trigger sedes_codigo_eliminar_trg before delete on public.sedes for each row execute function app.sede_codigo_eliminar_guarda();

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. El primer número del sistema (una sola fila; sin pantalla: se fija una vez al lanzar)
-- ---------------------------------------------------------------------------------------------------------------------
create table public.configuracion_matriculas (
  id             boolean primary key default true check (id),
  primer_numero  integer not null default 1 check (primer_numero >= 1),
  actualizado_en timestamptz not null default now()
);
insert into public.configuracion_matriculas (id) values (true);
comment on table public.configuracion_matriculas is 'Una sola fila. primer_numero = el correlativo de matrícula nunca baja de ahí (se fija UNA vez al lanzar, para no cruzarse con los números de papel de las sedes que aún no se digitalizan). Solo la leen las funciones de la base.';
alter table public.configuracion_matriculas enable row level security;
revoke all on public.configuracion_matriculas from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Matrículas: el número nuevo (y las 5 de prueba, que siguen siendo válidas hasta que se borren)
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.matriculas drop constraint matriculas_id_check;
alter table public.matriculas add constraint matriculas_id_check check (id ~ '^[0-9]{7,12}$' or id ~ '^MAT-[0-9]{4}-[0-9]{3,}$');
-- El correlativo (todo lo que sigue a los 3 primeros dígitos) no se repite en ninguna sede
create unique index matriculas_correlativo_uq on public.matriculas ((substr(id, 4)::bigint)) where id ~ '^[0-9]{7,12}$';

-- El número de una matrícula nueva empieza con el código de una sede (la asignación de la base lo hace así; esto vigila también una carga a mano)
create function app.matricula_numero_guarda() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id ~ '^[0-9]{7,12}$' and not exists (
       select 1 from public.sedes s where s.orden_ciudad is not null and s.orden_ciudad::text || s.codigo_ciudad = left(new.id, 3)) then
    raise exception 'El número de matrícula % no empieza con el código de ninguna sede.', new.id using errcode = 'EN001';
  end if;
  return new;
end;
$$;
create trigger matriculas_numero_trg before insert on public.matriculas for each row execute function app.matricula_numero_guarda();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. El correlativo más alto que existe de cada tipo (la matrícula ya no lleva año ni prefijo: es el nacional, y nunca baja del primer número del sistema)
--    Es la función de 0019 con dos cambios: «MAT» ya no es `MAT-AAAA-NNN` y se quitan «CTR» y «FIC» (el contrato y la ficha ya no tienen número propio).
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function app.codigo_maximo(p_prefijo text, p_anio integer) returns integer
language plpgsql set search_path = '' as $$
declare
  v_max integer;
  v_re  text := '^' || p_prefijo || '-' || case when p_anio is null then '' else p_anio::text || '-' end || '([0-9]+)$';
begin
  if p_prefijo = 'MAT' then
    select greatest(coalesce(max(substr(t.id, 4)::integer), 0), coalesce((select c.primer_numero - 1 from public.configuracion_matriculas c), 0)) into v_max
    from public.matriculas t where t.id ~ '^[0-9]{7,12}$';
  elsif p_prefijo = 'PLN' then select max(substring(t.id from v_re)::integer) into v_max from public.planes t;
  elsif p_prefijo = 'PAG' then select max(substring(t.id from v_re)::integer) into v_max from public.pagos t;
  elsif p_prefijo = 'PGR' then select max(substring(t.id from v_re)::integer) into v_max from public.grupos_promocionales t;
  elsif p_prefijo = 'CJ' then select max(substring(t.id from v_re)::integer) into v_max from public.movimientos_caja t;
  elsif p_prefijo = 'NC' then select max(substring(t.id from v_re)::integer) into v_max from public.notas_credito t;
  elsif p_prefijo in ('CAI', 'SOL') then select max(substring(t.id from v_re)::integer) into v_max from public.solicitudes_matricula t;
  elsif p_prefijo = 'COR' then select max(substring(t.id from v_re)::integer) into v_max from public.correcciones_matricula t;
  elsif p_prefijo = 'DEP' then select max(substring(t.deposito->>'code' from v_re)::integer) into v_max from public.movimientos_caja t;
  elsif p_prefijo in ('BC01', 'FC01') then select max(t.correlativo) into v_max from public.notas_credito t where t.serie = p_prefijo;
  else raise exception 'El código «%» no lo asigna el sistema.', p_prefijo using errcode = 'EN001';
  end if;
  return coalesce(v_max, 0);
end;
$$;
comment on function app.codigo_maximo(text, integer) is 'El código más alto de ese tipo (y año) que existe en TODA la base, sin el filtro por sede. En «MAT» es el correlativo nacional de la matrícula (nunca menor que el primer número del sistema menos uno). Lo usa aplicar_cambios_matricula para asignar los siguientes.';

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. La asignación: la función de 0019 (que pasó a ser `app.aplicar_cambios_matricula_con_codigos`), con la matrícula nueva
--    · el borrador de una matrícula es `MAT-~N~` (sin año); su número real = el código de la sede de ESA matrícula (3 dígitos) + el siguiente correlativo nacional (4 o más);
--    · una sede sin código no puede matricular;
--    · «CTR» y «FIC» ya no se asignan (si una pantalla desactualizada los manda, se rechazan como cualquier tipo que el sistema no asigna).
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function app.aplicar_cambios_matricula_con_codigos(p_accion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_conf     jsonb;
  v_funcs    text[];
  v_tabla    record;
  v_tok      record;
  v_fila     jsonb;
  v_pref     text;
  v_texto    text;
  v_grupo    text := '';
  v_token    text;
  v_real     text;
  v_numero   text;
  v_base     integer := 0;
  v_dado     integer := 0;
  v_pad      integer;
  v_codsede  text;
  v_nomsede  text;
  v_codigos  jsonb := '{}'::jsonb;
  v_desact   constant text := 'Esta pantalla está desactualizada: el código de un registro nuevo lo asigna el sistema. Recargue la página e intente de nuevo.';
begin
  -- La función del registro de la acción (la base la vuelve a pedir; aquí se pide antes para no asignar nada a quien no puede)
  v_conf := app.acciones_dinero() -> p_accion;
  if v_conf is null then raise exception 'La operación «%» no existe.', coalesce(p_accion, '') using errcode = 'EN001'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'No hay cambios para guardar.' using errcode = 'EN001'; end if;
  select array_agg(f) into v_funcs from jsonb_array_elements_text(v_conf->'funciones') f;
  perform app.exigir_alguna(v_funcs, 'Su rol no puede ' || (v_conf->>'mensaje') || ': falta la función correspondiente.');

  -- El código de toda fila NUEVA es un borrador del tipo que le toca (una solicitud de caída es CAI; las demás, SOL)
  for v_tabla in select * from (values ('grupos', 'PGR', false), ('matriculas', 'MAT', false), ('planes', 'PLN', false), ('pagos', 'PAG', false),
                                       ('movimientos', 'CJ', false), ('notas', 'NC', false), ('solicitudes', '', false), ('correcciones', 'COR', false)) as t(tabla, pref, anio) loop
    if jsonb_typeof(p->v_tabla.tabla) = 'array' then
      for v_fila in select * from jsonb_array_elements(p->v_tabla.tabla) loop
        if coalesce((v_fila->>'_nueva')::boolean, false) then
          v_pref := case when v_tabla.tabla = 'solicitudes' then case when v_fila->>'tipo' = 'Caída' then 'CAI' else 'SOL' end else v_tabla.pref end;
          if coalesce((v_fila->>'id') ~ ('^' || v_pref || '-' || case when v_tabla.anio then '[0-9]{4}-' else '' end || '~[0-9]+~$'), false) is not true then
            raise exception '%', v_desact using errcode = 'EN001';
          end if;
          if v_tabla.tabla = 'notas' and v_fila->>'origen' = 'sistema' then
            if coalesce(v_fila->>'serie', '') not in ('BC01', 'FC01')
               or coalesce((v_fila->>'etiqueta') ~ ('^' || (v_fila->>'serie') || '-~[0-9]+~$'), false) is not true then
              raise exception '%', v_desact using errcode = 'EN001';
            end if;
          elsif v_tabla.tabla = 'notas' and v_fila->>'origen' = 'externa' then
            -- Una nota ya emitida en otro sistema trae su número: no puede repetir uno que ya está registrado (en cualquier sede)
            if exists (select 1 from public.notas_credito n where n.serie = v_fila->>'serie' and n.correlativo = (v_fila->>'correlativo')::integer) then
              raise exception 'La nota de crédito % ya está registrada.', coalesce(v_fila->>'etiqueta', '') using errcode = 'EN001';
            end if;
          end if;
        end if;
      end loop;
    end if;
  end loop;

  -- Se asignan los códigos: por cada tipo, en orden, el candado y los siguientes al más alto que existe en toda la base
  v_texto := p::text;
  for v_tok in
    select distinct m[1] as pref, m[2] as anio, m[3] as numero, m[3]::bigint as n
    from regexp_matches(v_texto, '([A-Z][A-Z0-9]{1,3})-(?:([0-9]{4})-)?~([0-9]+)~', 'g') as m
    order by 1, 2 nulls first, 4
  loop
    if v_tok.pref || '|' || coalesce(v_tok.anio, '') is distinct from v_grupo then
      v_grupo := v_tok.pref || '|' || coalesce(v_tok.anio, '');
      if v_tok.pref not in ('MAT', 'PLN', 'PAG', 'PGR', 'CJ', 'NC', 'CAI', 'SOL', 'COR', 'DEP', 'BC01', 'FC01') then
        raise exception 'El código «%» no lo asigna el sistema.', v_tok.pref using errcode = 'EN001';
      end if;
      if v_tok.anio is not null then
        raise exception 'El código «%» no lleva año.', v_tok.pref using errcode = 'EN001';
      end if;
      -- Un candado por tipo, siempre en el mismo orden (no se traban entre sí); se suelta solo al terminar la operación
      perform pg_advisory_xact_lock(hashtextextended('ensil:codigo:' || v_grupo, 0));
      v_base := app.codigo_maximo(v_tok.pref, v_tok.anio::integer);
      v_dado := 0;
    end if;
    v_dado := v_dado + 1;
    v_pad := case when v_tok.pref in ('BC01', 'FC01') then 6 when v_tok.pref = 'MAT' then 4 else 3 end;
    v_numero := (v_base + v_dado)::text;
    v_token := v_tok.pref || '-' || coalesce(v_tok.anio || '-', '') || '~' || v_tok.numero || '~';
    if v_tok.pref = 'MAT' then
      -- El número de la matrícula empieza con el código de la sede de ESA matrícula (su propia fila del envío); sin código de sede no se matricula
      select s.orden_ciudad::text || s.codigo_ciudad, s.nombre into v_codsede, v_nomsede
      from jsonb_array_elements(case when jsonb_typeof(p->'matriculas') = 'array' then p->'matriculas' else '[]'::jsonb end) as f(fila)
      join public.sedes s on s.id = f.fila->>'sede_id'
      where f.fila->>'id' = v_token
      limit 1;
      if not found then raise exception '%', v_desact using errcode = 'EN001'; end if;
      if v_codsede is null then
        raise exception 'La sede «%» no tiene código de sede: Administración debe registrarlo en Organización → Filiales antes de matricular.', v_nomsede using errcode = 'EN001';
      end if;
      v_real := v_codsede || case when length(v_numero) >= v_pad then v_numero else lpad(v_numero, v_pad, '0') end;
    else
      v_real := v_tok.pref || '-' || coalesce(v_tok.anio || '-', '') || case when length(v_numero) >= v_pad then v_numero else lpad(v_numero, v_pad, '0') end;
    end if;
    v_codigos := v_codigos || jsonb_build_object(v_token, v_real);
    v_texto := replace(v_texto, v_token, v_real);
  end loop;
  p := v_texto::jsonb;

  -- El correlativo de una nota emitida por el sistema es el número de su etiqueta (BC01-000012 → 12)
  if jsonb_typeof(p->'notas') = 'array' then
    p := jsonb_set(p, '{notas}', (
      select coalesce(jsonb_agg(case when coalesce((e.fila->>'_nueva')::boolean, false) and e.fila->>'origen' = 'sistema'
                                     then e.fila || jsonb_build_object('correlativo', substring(e.fila->>'etiqueta' from '-([0-9]+)$')::integer) else e.fila end
                                order by e.ord), '[]'::jsonb)
      from jsonb_array_elements(p->'notas') with ordinality as e(fila, ord)));
  end if;

  return app.aplicar_cambios_matricula_base(p_accion, p) || jsonb_build_object('codigos', v_codigos);
end;
$$;
comment on function app.aplicar_cambios_matricula_con_codigos(text, jsonb) is 'Asigna los códigos de los registros nuevos (los borradores del envío) con el más alto de TODA la base y llama a la función base. La matrícula toma el código de su sede + el siguiente correlativo nacional (una sede sin código no matricula). Devuelve { ok, codigos }.';

-- ---------------------------------------------------------------------------------------------------------------------
-- Permisos: estas funciones solo las llaman los disparadores y la función pública (que corre con los permisos de su dueño)
-- ---------------------------------------------------------------------------------------------------------------------
revoke execute on function app.sede_codigo_guarda() from public, anon, authenticated;
revoke execute on function app.sede_codigo_eliminar_guarda() from public, anon, authenticated;
revoke execute on function app.matricula_numero_guarda() from public, anon, authenticated;

commit;
