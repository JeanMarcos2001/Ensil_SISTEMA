/**
 * Verificación de la recepción anticipada de transferencias (migración 0034): la sede que recibe puede recibir una transferencia antes de su fecha de llegada si
 * escribe el motivo; un envío del almacén sigue igual.
 *  - las reglas puras (`receptionAccess`, `earlyReceptionReasonError` y sus textos, que la base repite igual);
 *  - la migración 0034 (columna con su restricción, una sola función de cinco parámetros, permisos, textos iguales a los del sistema) y su «deshacer»;
 *  - el aviso nuevo (evento, quién lo emite, archivo de carga al día) y las pantallas (Recepciones pide el motivo y lo manda; el contexto avisa a la sede que mandó).
 * Las operaciones del servicio (lo que viaja a la base) se verifican en `check-stock-db.ts`. Ejecutar: npx tsx scripts/check-early-reception.ts
 */
import { readFileSync } from 'node:fs';
import {
  EARLY_RECEPTION_REASON_MAX, EARLY_RECEPTION_REASON_MESSAGE, EARLY_RECEPTION_REASON_MIN, RECEPTION_NO_ETA, earlyReceptionNeedsReasonMessage, earlyReceptionReasonError,
  etaLabel, receptionAccess, receptionTooEarlyMessage, receptionWindow,
} from '../src/utils/logisticsDocs';
import { EVENTS } from '../src/utils/capabilityRegistry';
import { capabilityById } from '../src/utils/capabilities';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${detail}`}`);
  if (!ok) failed++;
};
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// ------------------------------------------------------------------------------------------------------------------ Reglas puras

const now = { date: '2026-11-21', time: '10:00' };
const tomorrow = { status: 'En tránsito', eta: '2026-11-22' };
const today = { status: 'En tránsito', eta: '2026-11-21' };
const past = { status: 'En tránsito', eta: '2026-11-20' };

const tAhead = receptionAccess('Transferencia', tomorrow, now);
check('Una transferencia que llega mañana se puede abrir, pero como recepción anticipada (pide el motivo)', tAhead.open && tAhead.early && tAhead.reason === earlyReceptionNeedsReasonMessage('22/11/2026'), JSON.stringify(tAhead));
const tNoEta = receptionAccess('Transferencia', { status: 'En tránsito' }, now);
check('Sin fecha de llegada también se puede recibir con motivo', tNoEta.open && tNoEta.early && tNoEta.reason === earlyReceptionNeedsReasonMessage(), JSON.stringify(tNoEta));
check('Con la fecha cumplida (hoy o antes) es una recepción normal, sin motivo',
  JSON.stringify(receptionAccess('Transferencia', today, now)) === JSON.stringify({ open: true, early: false }) && JSON.stringify(receptionAccess('Transferencia', past, now)) === JSON.stringify({ open: true, early: false }));
check('Habilitada a mano o «Listo para recepción» tampoco pide motivo',
  !receptionAccess('Transferencia', { ...tomorrow, manualEnable: true }, now).early && !receptionAccess('Transferencia', { status: 'Listo para recepción', eta: '2026-11-22' }, now).early
  && receptionAccess('Transferencia', { ...tomorrow, manualEnable: true }, now).open);
const eAhead = receptionAccess('Envío', tomorrow, now);
check('Un envío del almacén NO se recibe antes: sigue solo en vista, con el texto de siempre (lo habilita Logística)',
  !eAhead.open && !eAhead.early && eAhead.reason === receptionTooEarlyMessage('22/11/2026') && eAhead.reason === receptionWindow(tomorrow, now).reason, JSON.stringify(eAhead));
check('Un envío sin fecha de llegada sigue sin poder recibirse', !receptionAccess('Envío', { status: 'En tránsito' }, now).open && receptionAccess('Envío', { status: 'En tránsito' }, now).reason === RECEPTION_NO_ETA);
check('Un envío en fecha se recibe normal', JSON.stringify(receptionAccess('Envío', today, now)) === JSON.stringify({ open: true, early: false }));
check('La hora cuenta igual que antes: una transferencia de hoy a las 6 p. m. es anticipada a las 10 a. m. (la fecha de llegada de una transferencia no lleva hora, pero la regla sí la respeta)',
  receptionAccess('Transferencia', { status: 'En tránsito', eta: '2026-11-21', etaTime: '18:00' }, now).early && !receptionAccess('Transferencia', { status: 'En tránsito', eta: '2026-11-21', etaTime: '09:00' }, now).early);

check('El motivo debe tener de 5 a 300 letras, sin contar los espacios de los extremos',
  earlyReceptionReasonError('abcd') === EARLY_RECEPTION_REASON_MESSAGE && earlyReceptionReasonError('  abcd  ') === EARLY_RECEPTION_REASON_MESSAGE && earlyReceptionReasonError('abcde') === null
  && earlyReceptionReasonError('  abcde  ') === null && earlyReceptionReasonError('x'.repeat(300)) === null && earlyReceptionReasonError('x'.repeat(301)) === EARLY_RECEPTION_REASON_MESSAGE);
check('Un motivo vacío o en blanco pide escribirlo', /Escriba el motivo/.test(earlyReceptionReasonError('') ?? '') && /Escriba el motivo/.test(earlyReceptionReasonError('   ') ?? '') && /Escriba el motivo/.test(earlyReceptionReasonError(undefined) ?? ''));
check('Los límites son 5 y 300', EARLY_RECEPTION_REASON_MIN === 5 && EARLY_RECEPTION_REASON_MAX === 300);
check('Los textos no usan la sigla «ETA»', ![EARLY_RECEPTION_REASON_MESSAGE, earlyReceptionNeedsReasonMessage(), earlyReceptionNeedsReasonMessage('22/11/2026')].some(t => /\bETA\b/.test(t)));
check('La fecha del aviso sale igual que en la lista de recepciones', earlyReceptionNeedsReasonMessage(etaLabel('2026-11-22')).includes('22/11/2026'));

// ------------------------------------------------------------------------------------------------------------------ La migración 0034 y su «deshacer»

const mig = read('supabase/migrations/20261122300000_recepcion_anticipada_de_transferencias.sql');
const down = read('supabase/deshacer/20261122300000_recepcion_anticipada_de_transferencias.down.sql');
// Los textos que la base dice tienen que ser los del sistema, con la fecha puesta en el «%»
check('La base dice lo mismo que el sistema cuando falta el motivo (con y sin fecha de llegada)',
  mig.includes(earlyReceptionNeedsReasonMessage('%')) && mig.includes(earlyReceptionNeedsReasonMessage()));
check('La base dice lo mismo que el sistema cuando el motivo no cumple el largo', mig.includes(EARLY_RECEPTION_REASON_MESSAGE));
check('La base repite el límite de 5 a 300 letras también como restricción de la columna', /check \(recepcion_anticipada_motivo is null or char_length\(btrim\(recepcion_anticipada_motivo\)\) between 5 and 300\)/.test(mig));
check('La migración deja UNA sola función: quita la de cuatro parámetros y crea la de cinco con el motivo opcional',
  /drop function public\.confirmar_recepcion\(text, text, jsonb, text\);/.test(mig) && /create function public\.confirmar_recepcion\(p_tipo text, p_doc text, p_lineas jsonb, p_observacion text, p_motivo_anticipado text default null\)/.test(mig));
check('Los permisos de la función nueva: nada para anónimos, sí para las cuentas con sesión',
  /revoke execute on function public\.confirmar_recepcion\(text, text, jsonb, text, text\) from public, anon;/.test(mig) && /grant execute on function public\.confirmar_recepcion\(text, text, jsonb, text, text\) to authenticated;/.test(mig));
check('Solo una transferencia se recibe antes (un envío conserva su texto y su regla)', /if p_tipo = 'Envío' then[\s\S]*?pida a Logística que la registre o que habilite la recepción manual[\s\S]*?pida a Logística que habilite la recepción manual/.test(mig));
check('El motivo solo se guarda en la transferencia, nunca en un envío', /update public\.transferencias t set [^;]*recepcion_anticipada_motivo = v_anticipada/.test(mig) && !/update public\.envios e set [^;]*recepcion_anticipada_motivo/.test(mig));
check('Se sigue exigiendo la función, la sede y el estado «en tránsito»', /app\.exigir\('log-transfer:receive', 'Recepcionar transferencia'\)/.test(mig) && /perform app\.exigir_mover\(v_destino\)/.test(mig) && /solo se recibe lo que está en tránsito/.test(mig));
check('El «deshacer» vuelve a la función de cuatro parámetros y quita la columna',
  /drop function if exists public\.confirmar_recepcion\(text, text, jsonb, text, text\);/.test(down) && /create function public\.confirmar_recepcion\(p_tipo text, p_doc text, p_lineas jsonb, p_observacion text\) returns void/.test(down)
  && /alter table public\.transferencias drop column if exists recepcion_anticipada_motivo;/.test(down) && /pida a Logística que habilite la recepción manual/.test(down));

// ------------------------------------------------------------------------------------------------------------------ Aviso, contexto y pantallas

const early = EVENTS.find(e => e.id === 'transfer_received_early');
const normal = EVENTS.find(e => e.id === 'transfer_received');
check('Hay un aviso propio para la sede que mandó, con los mismos destinatarios que «Transferencia recibida»',
  !!early && early.trigger === 'accion' && JSON.stringify(early.recipients) === JSON.stringify(normal?.recipients) && early.fallback === normal?.fallback, JSON.stringify(early));
const receive = capabilityById('log-transfer:receive');
check('Quien recepciona una transferencia es quien lo emite', !!receive?.emits.includes('transfer_received_early') && !!receive?.emits.includes('transfer_received'), JSON.stringify(receive?.emits));
check('El archivo de carga de avisos trae el evento nuevo (se vuelve a cargar al aplicar la migración)', /'transfer_received_early'/.test(read('supabase/seed/avisos_eventos.sql')));

const ctx = read('src/context/DataContext.tsx');
check('El contexto manda el motivo a la base y avisa a la sede que mandó (sin duplicar el aviso si no hay diferencias)',
  /earlyReason/.test(ctx) && /notify\('transfer_received_early'/.test(ctx) && /if \(outcome\.hasDifferences \|\| !early\)/.test(ctx) && /receptionAccess\(docType, doc, clockNow\(\)\)\.early/.test(ctx));
const rec = read('src/pages/logistics/Receptions.tsx');
check('Recepciones ofrece «Recibir antes de la fecha» solo cuando corresponde y lo enciende',
  /gate\.early \? 'Recibir antes de la fecha' : 'Recepcionar'/.test(rec) && /disabled=\{!ready\}/.test(rec) && /receptionAccess\(doc\.docType, timingOf\(doc\), clockNow\(\)\)/.test(rec));
check('La recepción anticipada pide el motivo, lo valida antes de pedir la confirmación y lo manda solo si de verdad es anticipada',
  /id="early-reason"/.test(rec) && /earlyReceptionReasonError\(earlyReason\)/.test(rec) && /earlyReason: anticipated \? earlyReason\.trim\(\) : undefined/.test(rec) && /maxLength=\{EARLY_RECEPTION_REASON_MAX\}/.test(rec));
check('La confirmación dice que es una recepción anticipada y que se avisa a la sede que la mandó', /Es una recepción anticipada/.test(rec) && /se avisa a la sede que la mandó/.test(rec));
check('Un documento ya recibido muestra el motivo de la recepción anticipada', /closedInfo\.earlyReceptionReason/.test(rec) && /Se recibió antes de la fecha de llegada\. Motivo:/.test(rec));
check('En la vista de solo lectura una transferencia explica que puede recibirse antes con motivo (no manda a pedirle a Logística)', /Todavía no llegó la fecha, pero puede recibirla antes si escribe el motivo/.test(rec));
check('El origen ve en el resumen de la transferencia que se recibió antes de la fecha y por qué', /selectedTransfer\.earlyReceptionReason/.test(read('src/pages/logistics/Transfers.tsx')) && /Recibida antes de la fecha de llegada/.test(read('src/pages/logistics/Transfers.tsx')));
const db = read('src/utils/stockDb.ts');
check('El motivo guardado se lee de la base', /recepcion_anticipada_motivo/.test(db) && /earlyReceptionReason: opt\(r\.recepcion_anticipada_motivo\)/.test(db));
const repo = read('src/services/logisticsRepository.ts');
check('El motivo solo viaja cuando existe (una recepción en fecha llama a la función como antes)', /\.\.\.\(earlyReason \? \{ p_motivo_anticipado: earlyReason \} : \{\}\)/.test(repo));


if (failed > 0) {
  console.log(`\n${failed} comprobaciones fallaron.`);
  process.exit(1);
}
console.log('\nTodas las comprobaciones pasaron.');
