-- =====================================================================================================================
-- 0035 · Un movimiento de caja a mano no puede traer un pago asociado
-- ---------------------------------------------------------------------------------------------------------------------
-- El hueco. Un día cerrado no admite movimientos a mano: un disparador de `movimientos_caja` (migración 0017) rechaza un ingreso, un egreso o una venta
-- nuevos si su fecha ya está cubierta por un cierre de esa sede y moneda. Pero deja pasar todo movimiento que lleve un pago asociado (`pago_id`), porque los
-- cobros y las reversas de pagos entran aunque la caja ya esté cerrada (el cierre queda «desactualizado» y se avisa). La pantalla nunca pone un pago a un
-- ingreso, egreso o venta hechos a mano; pero la base no lo impedía: quien armara la petición por fuera de la pantalla y le pusiera el código de un pago
-- que ya existe se saltaba el bloqueo del día cerrado.
--
-- El arreglo. Un movimiento de caja NUEVO solo puede traer un pago en las tres acciones que de verdad lo hacen: `cobrar`, `matricular` (con su pago inicial) y
-- `reversar_pago`. En cualquier otra (ingreso, egreso, venta, depósito…) la base lo rechaza antes de guardar nada. Es una comprobación previa
-- (`app.verificar_movimientos_con_pago`, como la de «mora») que la función pública del dinero llama primero; el resto de la función no cambia.
-- Los movimientos que ya existen no se miran (de ellos solo cambian el estado, la reversa y el lote de depósito).
--
-- Nada cambia para quien usa el sistema con normalidad: ninguna pantalla manda un pago en esas acciones.
-- Los errores de negocio usan el código EN001 (texto en español, el mismo que el sistema: `MOVEMENT_WITH_PAYMENT_MESSAGE` en `utils/moneyDb.ts`).
-- Para deshacer: supabase/deshacer/20261122400000_movimientos_de_caja_con_pago.down.sql
-- =====================================================================================================================

begin;

-- p: lo que viaja de la operación (`movimientos`: lista de filas; una fila que aún no existe en la tabla es nueva).
create function app.verificar_movimientos_con_pago(p_accion text, p jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_fila jsonb;
begin
  if p_accion in ('matricular', 'cobrar', 'reversar_pago') then return; end if;
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'movimientos') is distinct from 'array' then return; end if;
  for v_fila in select * from jsonb_array_elements(p->'movimientos') loop
    if jsonb_typeof(v_fila) = 'object'
       and coalesce(btrim(v_fila->>'pago_id'), '') <> ''
       and not exists (select 1 from public.movimientos_caja mc where mc.id = v_fila->>'id') then
      raise exception 'En esta operación un movimiento de caja nuevo no puede traer un pago asociado: solo un cobro, una matrícula o la reversa de un pago lo llevan.' using errcode = 'EN001';
    end if;
  end loop;
end;
$$;
comment on function app.verificar_movimientos_con_pago(text, jsonb) is 'Antes de guardar una acción del dinero: un movimiento de caja nuevo solo trae un pago asociado en cobrar, matricular y reversar_pago (si no, el bloqueo de un día cerrado se podría saltar).';
-- Solo la llama la función pública (que corre con los permisos de su dueño): las cuentas con sesión no la ejecutan directo
revoke execute on function app.verificar_movimientos_con_pago(text, jsonb) from public, anon, authenticated;

-- La función pública del dinero (la de la migración 0023), igual que antes pero con la comprobación nueva al principio
create or replace function public.aplicar_cambios_matricula(p_accion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_agenda jsonb;
  v_act    jsonb;
  v_res    jsonb;
  v_cod    jsonb;
  v_ag     jsonb;
  v_at     jsonb;
  v_tocada boolean := false;
begin
  if jsonb_typeof(p) = 'object' then perform app.verificar_movimientos_con_pago(p_accion, p); end if;
  if p_accion = 'mora' and jsonb_typeof(p) = 'object' then perform app.verificar_mora(p); end if;
  if jsonb_typeof(p) = 'object' and p ? 'agenda' then
    if p_accion not in ('matricular', 'caida', 'traslado') then raise exception 'Esta operación no cambia la agenda.' using errcode = 'EN001'; end if;
    v_agenda := p->'agenda';
    p := p - 'agenda';
    if jsonb_typeof(v_agenda) = 'object' and v_agenda ? 'actividades' then
      if p_accion not in ('caida', 'traslado') then raise exception 'Esta operación no cambia las actividades.' using errcode = 'EN001'; end if;
      v_act := v_agenda->'actividades';
      v_agenda := v_agenda - 'actividades';
    end if;
  end if;
  v_res := app.aplicar_cambios_matricula_con_codigos(p_accion, p);
  v_cod := coalesce(v_res->'codigos', '{}'::jsonb);
  if v_agenda is not null and v_agenda <> '{}'::jsonb then
    -- Los borradores de la matrícula (MAT-2026-~1~…) ya tienen su código real: la agenda los nombra con él
    v_agenda := app.reemplazar_borradores(v_agenda, v_res->'codigos');
    v_ag := app.aplicar_agenda(p_accion, v_agenda, true);
    v_cod := v_cod || coalesce(v_ag->'codigos', '{}'::jsonb);
    v_tocada := true;
  end if;
  if v_act is not null then
    v_at := app.aplicar_actividades(p_accion, v_act, true);
    v_cod := v_cod || coalesce(v_at->'codigos', '{}'::jsonb);
    v_tocada := true;
  end if;
  if v_tocada then v_res := v_res || jsonb_build_object('codigos', v_cod); end if;
  return v_res;
end;
$$;
comment on function public.aplicar_cambios_matricula(text, jsonb) is 'Aplica los cambios de una acción del dinero, todo o nada, y asigna los códigos de los registros nuevos. Antes de todo, un movimiento de caja nuevo solo trae un pago asociado en cobrar, matricular y reversar_pago. En «mora» vigila antes que lo cobrado no pase de lo que dice la política. En matricular, caida y traslado acepta `agenda` (primera asesoría y cancelaciones) y, en caida y traslado, `agenda.actividades` (inscripciones que salen): todo se guarda en la misma operación. Devuelve { ok, codigos }.';

revoke execute on function public.aplicar_cambios_matricula(text, jsonb) from public, anon;
grant execute on function public.aplicar_cambios_matricula(text, jsonb) to authenticated;

commit;
