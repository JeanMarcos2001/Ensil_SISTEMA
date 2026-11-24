-- Deshace la migración 0036 (número de matrícula = código de sede + correlativo nacional).
-- Vuelve a las funciones de la migración 0019 (la numeración `MAT-AAAA-NNN` y los números `CTR-` y `FIC-` del contrato y la ficha) y quita las columnas, los
-- índices, los disparadores y la tabla de configuración que agregó. OJO: se pierden los códigos de sede cargados (hay que volver a cargarlos si se vuelve a aplicar).
-- NO se puede deshacer si ya hay matrículas con el número nuevo (de 7 dígitos): borre o renumere esas matrículas antes (el id `MAT-AAAA-NNN` es lo único que acepta la versión anterior).
begin;

do $$
begin
  if exists (select 1 from public.matriculas where id ~ '^[0-9]{7,12}$') then
    raise exception 'No se puede deshacer: ya hay matrículas con el número nuevo (de 7 dígitos).';
  end if;
end $$;

-- Las funciones de antes (migración 0019)
create or replace function app.codigo_maximo(p_prefijo text, p_anio integer) returns integer
language plpgsql set search_path = '' as $$
declare
  v_max integer;
  v_re  text := '^' || p_prefijo || '-' || case when p_anio is null then '' else p_anio::text || '-' end || '([0-9]+)$';
begin
  if p_prefijo = 'MAT' then select max(substring(t.id from v_re)::integer) into v_max from public.matriculas t;
  elsif p_prefijo = 'PLN' then select max(substring(t.id from v_re)::integer) into v_max from public.planes t;
  elsif p_prefijo = 'PAG' then select max(substring(t.id from v_re)::integer) into v_max from public.pagos t;
  elsif p_prefijo = 'PGR' then select max(substring(t.id from v_re)::integer) into v_max from public.grupos_promocionales t;
  elsif p_prefijo = 'CJ' then select max(substring(t.id from v_re)::integer) into v_max from public.movimientos_caja t;
  elsif p_prefijo = 'NC' then select max(substring(t.id from v_re)::integer) into v_max from public.notas_credito t;
  elsif p_prefijo in ('CAI', 'SOL') then select max(substring(t.id from v_re)::integer) into v_max from public.solicitudes_matricula t;
  elsif p_prefijo = 'COR' then select max(substring(t.id from v_re)::integer) into v_max from public.correcciones_matricula t;
  elsif p_prefijo = 'CTR' then select max(substring(t.documentos->'contract'->>'number' from v_re)::integer) into v_max from public.matriculas t;
  elsif p_prefijo = 'FIC' then select max(substring(t.documentos->'ficha'->>'number' from v_re)::integer) into v_max from public.matriculas t;
  elsif p_prefijo = 'DEP' then select max(substring(t.deposito->>'code' from v_re)::integer) into v_max from public.movimientos_caja t;
  elsif p_prefijo in ('BC01', 'FC01') then select max(t.correlativo) into v_max from public.notas_credito t where t.serie = p_prefijo;
  else raise exception 'El código «%» no lo asigna el sistema.', p_prefijo using errcode = 'EN001';
  end if;
  return coalesce(v_max, 0);
end;
$$;
comment on function app.codigo_maximo(text, integer) is 'El código más alto de ese tipo (y año) que existe en TODA la base, sin el filtro por sede. Lo usa aplicar_cambios_matricula para asignar los siguientes.';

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
  for v_tabla in select * from (values ('grupos', 'PGR', false), ('matriculas', 'MAT', true), ('planes', 'PLN', false), ('pagos', 'PAG', false),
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

  -- Se asignan los códigos: por cada tipo (y año), en orden, el candado y los siguientes al más alto que existe en toda la base
  v_texto := p::text;
  for v_tok in
    select distinct m[1] as pref, m[2] as anio, m[3] as numero, m[3]::bigint as n
    from regexp_matches(v_texto, '([A-Z][A-Z0-9]{1,3})-(?:([0-9]{4})-)?~([0-9]+)~', 'g') as m
    order by 1, 2 nulls first, 4
  loop
    if v_tok.pref || '|' || coalesce(v_tok.anio, '') is distinct from v_grupo then
      v_grupo := v_tok.pref || '|' || coalesce(v_tok.anio, '');
      if v_tok.pref not in ('MAT', 'PLN', 'PAG', 'PGR', 'CJ', 'NC', 'CAI', 'SOL', 'COR', 'DEP', 'CTR', 'FIC', 'BC01', 'FC01') then
        raise exception 'El código «%» no lo asigna el sistema.', v_tok.pref using errcode = 'EN001';
      end if;
      if (v_tok.pref in ('MAT', 'CTR', 'FIC')) is distinct from (v_tok.anio is not null) then
        raise exception 'El código «%» % año.', v_tok.pref, case when v_tok.anio is null then 'lleva' else 'no lleva' end using errcode = 'EN001';
      end if;
      -- Un candado por tipo y año, siempre en el mismo orden (no se traban entre sí); se suelta solo al terminar la operación
      perform pg_advisory_xact_lock(hashtextextended('ensil:codigo:' || v_grupo, 0));
      v_base := app.codigo_maximo(v_tok.pref, v_tok.anio::integer);
      v_dado := 0;
    end if;
    v_dado := v_dado + 1;
    v_pad := case when v_tok.pref in ('BC01', 'FC01') then 6 else 3 end;
    v_numero := (v_base + v_dado)::text;
    v_token := v_tok.pref || '-' || coalesce(v_tok.anio || '-', '') || '~' || v_tok.numero || '~';
    v_real := v_tok.pref || '-' || coalesce(v_tok.anio || '-', '') || case when length(v_numero) >= v_pad then v_numero else lpad(v_numero, v_pad, '0') end;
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
comment on function app.aplicar_cambios_matricula_con_codigos(text, jsonb) is 'Aplica los cambios de una acción del dinero, todo o nada, y asigna los códigos de los registros nuevos (los borradores del envío) con el más alto de TODA la base. Devuelve { ok, codigos }.';

-- Disparadores y funciones nuevos
drop trigger if exists matriculas_numero_trg on public.matriculas;
drop function if exists app.matricula_numero_guarda();
drop trigger if exists sedes_codigo_trg on public.sedes;
drop function if exists app.sede_codigo_guarda();
drop trigger if exists sedes_codigo_eliminar_trg on public.sedes;
drop function if exists app.sede_codigo_eliminar_guarda();

-- Matrículas: el id vuelve a ser solo `MAT-AAAA-NNN`
drop index if exists public.matriculas_correlativo_uq;
alter table public.matriculas drop constraint matriculas_id_check;
alter table public.matriculas add constraint matriculas_id_check check (id ~ '^MAT-[0-9]{4}-[0-9]{3,}$');

-- Primer número del sistema
drop table if exists public.configuracion_matriculas;

-- Sedes: fuera el código de sede
drop index if exists public.sedes_codigo_sede_unico;
alter table public.sedes drop constraint if exists sedes_codigo_sede_check;
alter table public.sedes drop column if exists codigo_ciudad;
alter table public.sedes drop column if exists orden_ciudad;

commit;
