/**
 * Verificación del cierre del hueco de caja (migración 0035): un movimiento de caja NUEVO solo puede traer un pago asociado en `cobrar`, `matricular` y
 * `reversar_pago`. Antes la base dejaba pasar un ingreso, egreso o venta hechos a mano con un pago puesto, y así se saltaba el bloqueo de un día cerrado
 * (que deja pasar lo que trae un pago).
 *  - la regla pura del sistema (`movementWithPaymentError`) y que el servicio la aplica antes de llamar a la base;
 *  - la migración: la lista de acciones y el texto son los del sistema, la función pública es la de la migración 0023 más esa sola comprobación, la función de
 *    apoyo no se ejecuta de fuera, y su «deshacer» vuelve a la de la 0023.
 * Las pruebas contra la base (el hueco antes, el rechazo después, cobros y reversas que siguen entrando) se hicieron en Postgres en memoria con la migración aplicada.
 * Ejecutar: npx tsx scripts/check-money-payment-movements.ts
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ACTIONS_WITH_PAYMENT_MOVEMENTS, MONEY_ACTIONS, MOVEMENT_WITH_PAYMENT_MESSAGE, movementWithPaymentError } from '../src/utils/moneyDb';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${detail}`}`);
  if (!ok) failed++;
};
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const md5 = (s: string) => createHash('md5').update(s).digest('hex');
/** El cuerpo (entre los $$) de una función de una migración. */
const body = (sql: string, header: RegExp): string => {
  const m = header.exec(sql);
  if (!m) return '';
  const rest = sql.slice(m.index + m[0].length);
  const open = rest.indexOf('$$');
  const close = rest.indexOf('$$', open + 2);
  return rest.slice(open + 2, close);
};

// ------------------------------------------------------------------------------------------------------------------ La regla del sistema

const nueva = { id: 'CJ-~1~', _nueva: true, pago_id: 'PAG-001' };
const sinPago = { id: 'CJ-~2~', _nueva: true, pago_id: null };
const yaExistia = { id: 'CJ-005', pago_id: 'PAG-001' };

check('Las únicas acciones con pago son cobrar, matricular y reversar un pago', JSON.stringify([...ACTIONS_WITH_PAYMENT_MOVEMENTS].sort()) === JSON.stringify(['cobrar', 'matricular', 'reversar_pago']));
check('Todas son acciones del dinero que existen', ACTIONS_WITH_PAYMENT_MOVEMENTS.every(a => (MONEY_ACTIONS as readonly string[]).includes(a)));
check('Un ingreso, egreso, venta o depósito con pago se rechaza',
  ['ingreso_caja', 'egreso_caja', 'venta', 'deposito'].every(a => movementWithPaymentError(a as never, [nueva]) === MOVEMENT_WITH_PAYMENT_MESSAGE));
check('Cobrar, matricular y reversar un pago lo dejan pasar', ACTIONS_WITH_PAYMENT_MOVEMENTS.every(a => movementWithPaymentError(a, [nueva]) === null));
check('Cualquier otra acción del dinero con un movimiento nuevo con pago se rechaza (no hay lista de «permitidas por olvido»)',
  MONEY_ACTIONS.filter(a => !ACTIONS_WITH_PAYMENT_MOVEMENTS.includes(a)).every(a => movementWithPaymentError(a, [nueva]) === MOVEMENT_WITH_PAYMENT_MESSAGE));
check('Sin pago, o una fila que ya existía, no cuenta', movementWithPaymentError('ingreso_caja', [sinPago, yaExistia]) === null && movementWithPaymentError('ingreso_caja', []) === null);
check('Un pago en blanco cuenta como sin pago', movementWithPaymentError('ingreso_caja', [{ id: 'CJ-~3~', _nueva: true, pago_id: '  ' }]) === null);
check('Si una de varias filas nuevas trae pago, se rechaza', movementWithPaymentError('egreso_caja', [sinPago, nueva]) === MOVEMENT_WITH_PAYMENT_MESSAGE);

const service = read('src/services/money.ts');
check('El servicio aplica la regla ANTES de llamar a la base', /movementWithPaymentError\(action, diff\.payload\.movimientos\)/.test(service)
  && service.indexOf('movementWithPaymentError(action') < service.indexOf('repo.apply('), '');

// ------------------------------------------------------------------------------------------------------------------ La migración

const mig = read('supabase/migrations/20261122400000_movimientos_de_caja_con_pago.sql');
const down = read('supabase/deshacer/20261122400000_movimientos_de_caja_con_pago.down.sql');
const m23 = read('supabase/migrations/20261114160000_cronogramas_y_actividades.sql');
const HEADER = /create or replace function public\.aplicar_cambios_matricula\(p_accion text, p jsonb\) returns jsonb\n/;

const listed = /if p_accion in \(([^)]*)\) then return; end if;/.exec(mig);
const inMigration = (listed?.[1] ?? '').split(',').map(s => s.trim().replace(/'/g, '')).filter(Boolean).sort();
check('La migración deja pasar exactamente las mismas acciones que el sistema', JSON.stringify(inMigration) === JSON.stringify([...ACTIONS_WITH_PAYMENT_MOVEMENTS].sort()), JSON.stringify(inMigration));
check('La base dice lo mismo que el sistema', mig.includes(MOVEMENT_WITH_PAYMENT_MESSAGE), MOVEMENT_WITH_PAYMENT_MESSAGE);
check('Solo mira los movimientos que todavía no existen en la tabla', /not exists \(select 1 from public\.movimientos_caja mc where mc\.id = v_fila->>'id'\)/.test(mig));
check('Un pago en blanco cuenta como sin pago (igual que el sistema)', /coalesce\(btrim\(v_fila->>'pago_id'\), ''\) <> ''/.test(mig));

const nuevaPublica = body(mig, HEADER);
const vieja23 = body(m23, HEADER);
const sinLinea = nuevaPublica.replace("  if jsonb_typeof(p) = 'object' then perform app.verificar_movimientos_con_pago(p_accion, p); end if;\n", '');
check('La función pública es la de la migración 0023 con UNA sola línea más (la comprobación, al principio)', nuevaPublica !== sinLinea && md5(sinLinea) === md5(vieja23), `${md5(sinLinea)} vs ${md5(vieja23)}`);
check('La comprobación va antes que todo lo demás (antes de la de «mora» y de guardar)',
  nuevaPublica.indexOf('verificar_movimientos_con_pago') > -1 && nuevaPublica.indexOf('verificar_movimientos_con_pago') < nuevaPublica.indexOf('verificar_mora') && nuevaPublica.indexOf('verificar_movimientos_con_pago') < nuevaPublica.indexOf('aplicar_cambios_matricula_con_codigos'));
check('La función de apoyo no la ejecuta nadie de fuera y las cuentas con sesión siguen ejecutando la pública',
  /revoke execute on function app\.verificar_movimientos_con_pago\(text, jsonb\) from public, anon, authenticated;/.test(mig)
  && /revoke execute on function public\.aplicar_cambios_matricula\(text, jsonb\) from public, anon;/.test(mig) && /grant execute on function public\.aplicar_cambios_matricula\(text, jsonb\) to authenticated;/.test(mig));
check('No toca el disparador del día cerrado ni las tablas (solo agrega una comprobación)', !/create trigger|alter table|drop trigger|create table/i.test(mig));

const vieja = body(down, HEADER);
check('El «deshacer» vuelve a la función de la migración 0023, tal cual', md5(vieja) === md5(vieja23));
check('El «deshacer» quita la función de apoyo, después de volver a la función pública', /drop function if exists app\.verificar_movimientos_con_pago\(text, jsonb\);/.test(down)
  && down.indexOf('create or replace function public.aplicar_cambios_matricula') < down.indexOf('drop function if exists app.verificar_movimientos_con_pago'));

if (failed > 0) {
  console.log(`\n${failed} comprobaciones fallaron.`);
  process.exit(1);
}
console.log('\nTodas las comprobaciones pasaron.');
