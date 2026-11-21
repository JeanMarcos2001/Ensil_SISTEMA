-- =====================================================================================================================
-- 0034 · Recibir una transferencia antes de la fecha de llegada, con su motivo
-- ---------------------------------------------------------------------------------------------------------------------
-- Hasta ahora una transferencia en tránsito solo se podía recibir desde su fecha de llegada, salvo que la sede que la mandó habilitara la recepción manual
-- (migraciones 0027 y 0028). Si Cusco recibía la caja un día antes, tenía que pedírselo a Juliaca. Con esta migración **la sede que recibe puede recibirla antes
-- si escribe el motivo**:
--
--   · Solo para transferencias. Un envío del almacén sigue igual: antes de su fecha de llegada solo se ve y lo habilita Logística.
--   · El motivo (de 5 a 300 letras) se guarda en la transferencia (`recepcion_anticipada_motivo`) junto con quién la recibió y cuándo (`recibido_por`,
--     `recepcion_fecha`, que ya existían). Si la recepción es en fecha, no se guarda motivo.
--   · Quien recibe sigue necesitando «Recepcionar transferencia» y alcanzar la sede destino; el stock se suma al destino igual que siempre (todo o nada).
--   · Una transferencia sin fecha de llegada también se puede recibir con motivo (antes no se podía recibir de ninguna manera).
--   · El aviso a la sede que mandó lo emite el sistema (evento nuevo `transfer_received_early`; se carga con `supabase/seed/avisos_eventos.sql`).
--
-- `confirmar_recepcion` gana un quinto parámetro opcional, `p_motivo_anticipado`; la función de cuatro parámetros se quita (si no, quedarían dos con el mismo
-- nombre). Quien llame con cuatro argumentos sigue funcionando: el quinto vale nulo. Los errores de negocio usan el código EN001 (texto en español).
-- Para deshacer: supabase/deshacer/20261122300000_recepcion_anticipada_de_transferencias.down.sql
-- =====================================================================================================================

begin;

alter table public.transferencias
  add column recepcion_anticipada_motivo text
    check (recepcion_anticipada_motivo is null or char_length(btrim(recepcion_anticipada_motivo)) between 5 and 300);
comment on column public.transferencias.recepcion_anticipada_motivo is 'Si la sede destino la recibió antes de la fecha de llegada, por qué (de 5 a 300 letras). Quién y cuándo: recibido_por y recepcion_fecha.';

drop function public.confirmar_recepcion(text, text, jsonb, text);

-- `p_lineas`: lista de {articulo_id, cantidad, estado ('ok' | 'missing' | 'damaged' | 'extra'), observacion}. Suma al stock del destino lo recibido,
-- registra una incidencia por cada diferencia y deja el documento recibido (con o sin diferencias). Todo o nada; solo sobre un documento en tránsito.
-- `p_motivo_anticipado`: solo cuenta para una transferencia que se recibe antes de su fecha de llegada (y sin recepción habilitada): es obligatorio.
create function public.confirmar_recepcion(p_tipo text, p_doc text, p_lineas jsonb, p_observacion text, p_motivo_anticipado text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_destino    text;
  v_estado     text;
  v_lineas     jsonb;
  v_linea      jsonb;
  v_vistos     text[] := '{}';
  v_cant       numeric;
  v_esperada   integer;
  v_estado_li  text;
  v_dif        boolean := false;
  v_final      text;
  v_alm        boolean;
  v_eta        date;
  v_eta_hora   text;
  v_manual     boolean;
  v_desde      timestamp;
  v_fecha      text;
  v_anticipada text := null;
begin
  if p_tipo = 'Envío' then
    perform app.exigir('log-recepciones:confirm', 'Confirmar la recepción de un envío');
    select e.sede_destino_id, e.estado, e.lineas, e.eta, e.eta_hora, e.habilitar_recepcion_manual into v_destino, v_estado, v_lineas, v_eta, v_eta_hora, v_manual
      from public.envios e where e.id = p_doc for update;
  elsif p_tipo = 'Transferencia' then
    perform app.exigir('log-transfer:receive', 'Recepcionar transferencia');
    select t.destino_id, t.estado, t.lineas, t.eta, null::text, t.habilitar_recepcion_manual into v_destino, v_estado, v_lineas, v_eta, v_eta_hora, v_manual
      from public.transferencias t where t.id = p_doc for update;
  else
    raise exception 'No se encontró el documento a recepcionar.' using errcode = 'EN001';
  end if;
  if v_estado is null then raise exception 'No se encontró el documento a recepcionar.' using errcode = 'EN001'; end if;
  if v_estado not in ('En tránsito', 'Listo para recepción') then
    raise exception 'El % % está «%»: solo se recibe lo que está en tránsito.', lower(p_tipo), p_doc, v_estado using errcode = 'EN001';
  end if;
  -- Solo desde la fecha (y hora) de llegada (hora de Lima): antes el documento solo se ve. Si llegó antes, Logística la habilita a mano (recepción manual) o lo
  -- marca «Listo para recepción». **Una transferencia además se puede recibir antes si quien recibe escribe el motivo** (lo mismo dice `receptionAccess` del sistema).
  if v_estado <> 'Listo para recepción' and not coalesce(v_manual, false) then
    v_desde := case when v_eta is null then null when v_eta_hora is not null then v_eta + v_eta_hora::time else v_eta::timestamp end;
    if v_eta is null or v_desde > (now() at time zone 'America/Lima') then
      v_fecha := case when v_eta is null then null else
        to_char(v_desde, 'DD/MM/YYYY') || case when v_eta_hora is not null then ' ' || to_char(v_desde, 'FMHH12')
          || case when extract(minute from v_desde) <> 0 then ':' || to_char(v_desde, 'MI') else '' end
          || case when extract(hour from v_desde) >= 12 then ' p. m.' else ' a. m.' end else '' end end;
      if p_tipo = 'Envío' then
        if v_eta is null then
          raise exception 'Este documento no tiene fecha de llegada: pida a Logística que la registre o que habilite la recepción manual.' using errcode = 'EN001';
        end if;
        raise exception 'La recepción se habilita desde la fecha de llegada (%). Si llegó antes, pida a Logística que habilite la recepción manual.', v_fecha using errcode = 'EN001';
      end if;
      v_anticipada := nullif(btrim(coalesce(p_motivo_anticipado, '')), '');
      if v_anticipada is null then
        if v_eta is null then
          raise exception 'Esta transferencia no tiene fecha de llegada. Para recibirla escriba el motivo de la recepción anticipada (de 5 a 300 letras).' using errcode = 'EN001';
        end if;
        raise exception 'La fecha de llegada es %. Para recibirla antes escriba el motivo de la recepción anticipada (de 5 a 300 letras).', v_fecha using errcode = 'EN001';
      end if;
      if char_length(v_anticipada) < 5 or char_length(v_anticipada) > 300 then
        raise exception 'El motivo de la recepción anticipada debe tener entre 5 y 300 letras.' using errcode = 'EN001';
      end if;
    end if;
  end if;
  perform app.exigir_mover(v_destino);
  v_alm := app.ubicacion_es_almacen(v_destino);
  if jsonb_typeof(p_lineas) is distinct from 'array' or jsonb_array_length(p_lineas) = 0 then raise exception 'Indique lo que se recibió.' using errcode = 'EN001'; end if;

  -- Primero se revisa todo
  for v_linea in select * from jsonb_array_elements(p_lineas) loop
    v_cant := case when jsonb_typeof(v_linea->'cantidad') = 'number' then (v_linea->>'cantidad')::numeric else null end;
    v_estado_li := coalesce(v_linea->>'estado', 'ok');
    if coalesce(v_linea->>'articulo_id', '') = '' or v_cant is null or v_cant < 0 or v_cant <> trunc(v_cant) then
      raise exception 'Cada artículo recibido necesita su cantidad (un entero de 0 en adelante).' using errcode = 'EN001';
    end if;
    if v_estado_li not in ('ok', 'missing', 'damaged', 'extra') then raise exception 'El estado de un artículo recibido no es válido.' using errcode = 'EN001'; end if;
    if (v_linea->>'articulo_id') = any (v_vistos) then raise exception 'Hay artículos repetidos en la recepción.' using errcode = 'EN001'; end if;
    v_vistos := v_vistos || (v_linea->>'articulo_id');
    if not exists (select 1 from public.articulos a where a.id = v_linea->>'articulo_id') then raise exception 'Un artículo recibido no existe en el catálogo.' using errcode = 'EN001'; end if;
    v_esperada := coalesce((select (l->>'cantidad')::integer from jsonb_array_elements(v_lineas) l where l->>'articulo_id' = v_linea->>'articulo_id'), 0);
    if v_estado_li <> 'ok' or v_cant::integer <> v_esperada then v_dif := true; end if;
  end loop;
  v_final := case when p_tipo = 'Envío' then case when v_dif then 'Recibido con diferencias' else 'Recibido' end
                  else case when v_dif then 'Recibida con diferencias' else 'Recibida' end end;

  -- El origen ya se descontó al despachar: aquí solo se suma lo recibido al destino y se anotan las diferencias
  for v_linea in select * from jsonb_array_elements(p_lineas) loop
    v_cant := (v_linea->>'cantidad')::numeric;
    v_estado_li := coalesce(v_linea->>'estado', 'ok');
    v_esperada := coalesce((select (l->>'cantidad')::integer from jsonb_array_elements(v_lineas) l where l->>'articulo_id' = v_linea->>'articulo_id'), 0);
    if v_estado_li <> 'ok' then
      insert into public.incidencias_recepcion (doc_tipo, doc_id, articulo_id, tipo, cantidad, observacion, sede_id, almacen_id)
      values (p_tipo, p_doc, v_linea->>'articulo_id', v_estado_li, case when v_estado_li = 'missing' then greatest(v_esperada - v_cant::integer, 0) else v_cant::integer end,
        coalesce(btrim(v_linea->>'observacion'), ''), case when v_alm then null else v_destino end, case when v_alm then v_destino else null end);
    end if;
    if v_cant > 0 then
      perform app.mover_stock(v_destino, v_linea->>'articulo_id', v_cant::integer, case when p_tipo = 'Envío' then 'Ingreso' else 'Transferencia Entrada' end, p_doc,
        'Recepción de ' || p_tipo || ' ' || p_doc || '. Estado: ' || v_estado_li || '. ' || coalesce(btrim(v_linea->>'observacion'), ''));
    end if;
  end loop;

  if p_tipo = 'Envío' then
    update public.envios e set estado = v_final, recepcion_observacion = app.jtexto(jsonb_build_object('o', p_observacion), 'o'), recepcion_fecha = now(),
      recibido_por = app.quien(null), actualizado_por = app.quien(null), actualizado_en = now() where e.id = p_doc;
  else
    update public.transferencias t set estado = v_final, recepcion_observacion = app.jtexto(jsonb_build_object('o', p_observacion), 'o'), recepcion_fecha = now(),
      recibido_por = app.quien(null), recepcion_anticipada_motivo = v_anticipada, actualizado_por = app.quien(null), actualizado_en = now() where t.id = p_doc;
  end if;
end;
$$;

comment on function public.confirmar_recepcion(text, text, jsonb, text, text) is 'Confirma la recepción de un envío o de una transferencia en tránsito: suma lo recibido al stock del destino y anota las diferencias. Solo desde la fecha (y hora) de llegada, salvo recepción manual o «Listo para recepción»; una transferencia también se puede recibir antes si se escribe el motivo. Todo o nada.';

revoke execute on function public.confirmar_recepcion(text, text, jsonb, text, text) from public, anon;
grant execute on function public.confirmar_recepcion(text, text, jsonb, text, text) to authenticated;

commit;
