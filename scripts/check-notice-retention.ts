/**
 * Verificación de la limpieza de los avisos viejos de la campana (migración 0033):
 *  - las reglas puras (`utils/noticeRetention.ts`): plazo de 30 a 730 días, textos y conteos;
 *  - las operaciones (`services/noticeRetention.ts`) con un repositorio en memoria: valida antes de guardar y traduce lo que contesta la base;
 *  - la migración 0033 (configuración de una sola fila, el borrado que solo abre la limpieza, la limpieza automática una vez al día que nunca impide emitir, los
 *    permisos y deshacer), con los mismos textos que el sistema;
 *  - el registro de funciones, las plantillas de rol, el contexto y la pantalla de Configuración → Sistema → Limpieza de avisos.
 * Ejecutar: npx tsx scripts/check-notice-retention.ts
 */
import { readFileSync } from 'node:fs';
import { capabilityById } from '../src/utils/capabilities';
import { NON_CAPABILITY_ACTIONS } from '../src/utils/capabilityRegistry';
import { ROLE_TEMPLATES, templatePermissions } from '../src/utils/roleTemplates';
import { NOTICE_DAYS } from '../src/utils/noticesDb';
import {
  RETENTION_DEFAULT_DAYS, RETENTION_MAX_DAYS, RETENTION_MIN_DAYS, RETENTION_OPTIONS, RETENTION_RANGE_MESSAGE, purgeMessage, purgeQuestion, retentionError, retentionFromRow,
  retentionLabel, retentionShortensBell, type RetentionRow,
} from '../src/utils/noticeRetention';
import { loadNoticeRetention, purgeNoticesNow, saveNoticeRetention, type NoticeRetentionRepository } from '../src/services/noticeRetention';
import { SETTINGS_SECTION_CAPABILITY } from '../src/config/settingsSections';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${detail}`}`);
  if (!ok) failed++;
};
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// ------------------------------------------------------------------------------------------------------------------ Reglas puras

function rules() {
  check('El plazo es un número entero de días entre 30 y 730', retentionError(30) === null && retentionError(730) === null && retentionError(90) === null
    && retentionError(29) === RETENTION_RANGE_MESSAGE && retentionError(731) === RETENTION_RANGE_MESSAGE && retentionError(45.5) === RETENTION_RANGE_MESSAGE && retentionError(Number.NaN) === RETENTION_RANGE_MESSAGE);
  check('Los plazos que se ofrecen están dentro del rango y el de partida (90) es uno de ellos', RETENTION_OPTIONS.every(d => retentionError(d) === null) && RETENTION_OPTIONS.includes(RETENTION_DEFAULT_DAYS)
    && RETENTION_DEFAULT_DAYS === 90 && RETENTION_MIN_DAYS === 30 && RETENTION_MAX_DAYS === 730);
  check('El plazo se dice en palabras: 1 mes, 3 meses, 1 año, 2 años, 45 días', retentionLabel(30) === '1 mes' && retentionLabel(90) === '3 meses' && retentionLabel(365) === '1 año'
    && retentionLabel(730) === '2 años' && retentionLabel(45) === '45 días' && retentionLabel(180) === '6 meses');
  check('Un plazo menor a lo que muestra la campana (60 días) la acorta, y uno igual o mayor no', NOTICE_DAYS === 60 && retentionShortensBell(30) && !retentionShortensBell(60) && !retentionShortensBell(90));
  check('Lo que dice la pantalla después de limpiar: nada, uno o varios', purgeMessage(0) === 'No había avisos vencidos: no se borró nada.' && purgeMessage(1) === 'Se borró 1 aviso vencido.' && purgeMessage(12) === 'Se borraron 12 avisos vencidos.');
  check('La confirmación dice cuántos se borran, con qué plazo y que no se recuperan', /12 avisos con más de 3 meses/.test(purgeQuestion(12, 90)) && /No se pueden recuperar/.test(purgeQuestion(12, 90)));
  const row: RetentionRow = { limpieza_activa: false, conservar_dias: 180, ultima_limpieza_en: '2026-11-20T10:00:00Z', ultima_limpieza_cantidad: 7, total_avisos: 40, avisos_vencidos: 3, actualizado_en: '2026-11-19T10:00:00Z', actualizado_por: 'Ana' };
  const s = retentionFromRow(row), v = retentionFromRow({ ...row, ultima_limpieza_en: null, ultima_limpieza_cantidad: null, actualizado_en: null, actualizado_por: null });
  check('Una fila de la base es el estado del sistema (lo que no hay queda sin valor)', s.active === false && s.keepDays === 180 && s.lastRunCount === 7 && s.total === 40 && s.expired === 3 && s.updatedBy === 'Ana'
    && v.lastRunAt === undefined && v.lastRunCount === undefined && v.updatedBy === undefined);
}

// ------------------------------------------------------------------------------------------------------------------ Operaciones

async function service() {
  const calls: string[] = [];
  const row: RetentionRow = { limpieza_activa: true, conservar_dias: 90, ultima_limpieza_en: null, ultima_limpieza_cantidad: null, total_avisos: 5, avisos_vencidos: 2, actualizado_en: null, actualizado_por: null };
  const repo = (over: Partial<NoticeRetentionRepository> = {}): NoticeRetentionRepository => ({
    load: async () => { calls.push('load'); return { ok: true, data: row }; },
    save: async (a, d) => { calls.push(`save ${a} ${d}`); return { ok: true, data: null }; },
    purgeNow: async () => { calls.push('purge'); return { ok: true, data: 2 }; },
    ...over,
  });
  let r: any = await loadNoticeRetention(repo());
  check('Leer el estado trae la configuración y los conteos', r.ok && r.value.keepDays === 90 && r.value.expired === 2 && r.value.total === 5);
  r = await loadNoticeRetention(repo({ load: async () => ({ ok: false, error: 'Su rol no tiene la función «Ver la limpieza de avisos».' }) }));
  check('Si la base no contesta, se dice por qué', !r.ok && /Ver la limpieza de avisos/.test(r.error));
  r = await loadNoticeRetention(repo({ load: async () => ({ ok: false }) }));
  check('…y si no dice nada, hay un mensaje claro', !r.ok && /limpieza de avisos/.test(r.error));
  calls.length = 0;
  r = await saveNoticeRetention(repo(), { active: true, keepDays: 29 });
  check('Un plazo fuera de rango no llega a la base', !r.ok && r.error === RETENTION_RANGE_MESSAGE && calls.length === 0);
  r = await saveNoticeRetention(repo(), { active: false, keepDays: 180 });
  check('Un plazo válido llega a la base con lo que se eligió', r.ok && calls.join() === 'save false 180');
  r = await saveNoticeRetention(repo({ save: async () => ({ ok: false, error: 'Su rol no tiene la función «Configurar la limpieza de avisos».' }) }), { active: true, keepDays: 90 });
  check('Si la base lo rechaza (sin la función), se explica', !r.ok && /Configurar la limpieza de avisos/.test(r.error));
  r = await purgeNoticesNow(repo());
  check('Limpiar ahora devuelve cuántos se borraron', r.ok && r.value === 2);
  r = await purgeNoticesNow(repo({ purgeNow: async () => ({ ok: false, error: 'No se pudo.' }) }));
  check('…y si falla, el motivo', !r.ok && r.error === 'No se pudo.');
}

// ------------------------------------------------------------------------------------------------------------------ La migración 0033

function migration() {
  const sql = read('supabase/migrations/20261122200000_limpieza_de_avisos.sql');
  const down = read('supabase/deshacer/20261122200000_limpieza_de_avisos.down.sql');
  const body = (name: string) => { const i = sql.indexOf(name); return i < 0 ? '' : sql.slice(i, sql.indexOf('\n$$;', i)); };
  check('La configuración es una sola fila: activada de partida, 90 días, entre 30 y 730, con cuándo y cuántos la última vez y quién la cambió',
    /create table public\.configuracion_avisos/.test(sql) && /id\s+boolean primary key default true check \(id\)/.test(sql) && /limpieza_activa\s+boolean not null default true/.test(sql)
    && /conservar_dias\s+integer not null default 90 check \(conservar_dias between 30 and 730\)/.test(sql) && /ultima_limpieza_en/.test(sql) && /ultima_limpieza_cantidad/.test(sql) && /actualizado_por/.test(sql)
    && /insert into public\.configuracion_avisos \(id\) values \(true\)/.test(sql));
  check('Los números del sistema son los de la base: 30, 730 y 90', RETENTION_MIN_DAYS === 30 && RETENTION_MAX_DAYS === 730 && RETENTION_DEFAULT_DAYS === 90 && sql.includes(`entre ${RETENTION_MIN_DAYS} y ${RETENTION_MAX_DAYS} días`)
    && sql.includes(RETENTION_RANGE_MESSAGE));
  const inm = body('create or replace function app.aviso_inmutable()'), lect = body('create or replace function app.aviso_lectura_inmutable()');
  check('Un aviso sigue sin modificarse ni vaciarse: la puerta solo deja BORRAR, y solo cuando la abre la limpieza',
    /tg_op = 'DELETE' and coalesce\(current_setting\('app\.limpiando_avisos', true\), ''\) = 'si' then return old/.test(inm) && /raise exception 'Un aviso no se modifica ni se borra\.'/.test(inm)
    && /tg_op = 'DELETE' and coalesce\(current_setting\('app\.limpiando_avisos', true\), ''\) = 'si' then return old/.test(lect) && /raise exception 'La marca de leído de un aviso no se modifica ni se borra\.'/.test(lect));
  const limpiar = body('create function app.limpiar_avisos_viejos');
  check('La limpieza se conserva al menos 30 días, borra primero las marcas de leído y después los avisos, empieza por los más antiguos, abre la puerta solo dentro de la operación y la vuelve a cerrar',
    /p_dias < 30 then raise exception 'Los avisos se conservan al menos 30 días\.'/.test(limpiar) && /order by a\.creado_en, a\.id limit greatest\(1, coalesce\(p_maximo, 5000\)\)/.test(limpiar)
    && limpiar.indexOf('delete from public.avisos_lecturas') > 0 && limpiar.indexOf('delete from public.avisos_lecturas') < limpiar.indexOf('delete from public.avisos where')
    && /set_config\('app\.limpiando_avisos', 'si', true\)/.test(limpiar) && /set_config\('app\.limpiando_avisos', 'no', true\)/.test(limpiar) && /ultima_limpieza_cantidad = v_n/.test(limpiar));
  const auto = body('create function app.limpieza_automatica_de_avisos');
  check('La automática corre una vez al día y solo si está activada, no espera a otra que ya la hace y NUNCA impide emitir (si falla, el aviso se guarda igual)',
    /pg_try_advisory_xact_lock/.test(auto) && /not c\.limpieza_activa then return/.test(auto) && /ultima_limpieza_en > now\(\) - interval '1 day' then return/.test(auto)
    && /perform app\.limpiar_avisos_viejos\(c\.conservar_dias\)/.test(auto) && /exception when others then[\s\S]*null;/.test(auto));
  const emitir = body('create or replace function public.emitir_aviso');
  check('Emitir un aviso llama a la limpieza automática justo antes de devolver el código, y por lo demás es la función de siempre',
    /perform app\.limpieza_automatica_de_avisos\(\);\n  return v_id;/.test(emitir) && /perform app\.exigir_alguna\(v_ev\.emiten/.test(emitir) && /pg_advisory_xact_lock\(hashtextextended\('ensil:codigo:AVI\|', 0\)\)/.test(emitir)
    && /insert into public\.avisos \(id, evento, titulo/.test(emitir));
  check('Ver, configurar y limpiar ahora piden la función del registro, y la configuración repite el rango con las mismas palabras',
    /app\.exigir\('cfg-avisos:view', 'Ver la limpieza de avisos'\)/.test(body('create function public.estado_limpieza_avisos')) && /app\.exigir\('cfg-avisos:edit', 'Configurar la limpieza de avisos'\)/.test(body('create function public.guardar_configuracion_avisos'))
    && /app\.exigir\('cfg-avisos:edit', 'Configurar la limpieza de avisos'\)/.test(body('create function public.limpiar_avisos_ahora')) && /p_dias < 30 or p_dias > 730/.test(body('create function public.guardar_configuracion_avisos'))
    && !!capabilityById('cfg-avisos:view') && !!capabilityById('cfg-avisos:edit'));
  check('La tabla de configuración solo se lee (con su función); las públicas son de las cuentas con sesión y las internas de nadie desde fuera',
    /revoke all on public\.configuracion_avisos from public, anon, authenticated;\ngrant select on public\.configuracion_avisos to authenticated;/.test(sql) && /enable row level security/.test(sql) && /using \(\(select app\.tiene_funcion\('cfg-avisos:view'\)\)\)/.test(sql)
    && /revoke execute on function public\.estado_limpieza_avisos\(\), public\.guardar_configuracion_avisos\(boolean, integer\), public\.limpiar_avisos_ahora\(\) from public, anon;/.test(sql)
    && /revoke execute on function app\.limpiar_avisos_viejos\(integer, integer\), app\.limpieza_automatica_de_avisos\(\) from public, anon, authenticated;/.test(sql));
  check('No usa ninguna extensión nueva (la limpieza corre al emitir, no con un reloj aparte)', !/create extension|cron\./i.test(sql.replace(/--.*$/gm, '')));
  check('Se puede deshacer: vuelve la función de emitir de antes y los avisos a no borrarse jamás, y se quita todo lo nuevo',
    /create or replace function public\.emitir_aviso\(/.test(down) && !/limpieza_automatica_de_avisos\(\);\n  return v_id;/.test(down) && /drop function app\.limpiar_avisos_viejos\(integer, integer\);/.test(down)
    && /drop table public\.configuracion_avisos;/.test(down) && /funcion_id in \('cfg-avisos:view', 'cfg-avisos:edit'\)/.test(down)
    && /create or replace function app\.aviso_inmutable\(\)[\s\S]*?raise exception 'Un aviso no se modifica ni se borra\.'/.test(down) && !/limpiando_avisos/.test(down));
}

// ------------------------------------------------------------------------------------------------------------------ Registro, plantillas, contexto y pantalla

function registryAndScreens() {
  const view = capabilityById('cfg-avisos:view')!, edit = capabilityById('cfg-avisos:edit')!;
  check('Las funciones: «Ver la limpieza de avisos» y «Configurar la limpieza de avisos» (que necesita ver y es la que guarda y limpia)',
    view.label === 'Ver la limpieza de avisos' && edit.label === 'Configurar la limpieza de avisos' && edit.requires.includes('cfg-avisos:view') && edit.actions.includes('saveNoticeRetention') && edit.actions.includes('purgeNoticesNow'));
  check('Ver el estado es una consulta del contexto (no una acción con función propia)', /Consulta/.test(NON_CAPABILITY_ACTIONS.loadNoticeRetention ?? ''));
  const adminGeneral = new Set(templatePermissions(ROLE_TEMPLATES.find(t => t.id === 'admin-general')!)), superusuario = new Set(templatePermissions(ROLE_TEMPLATES.find(t => t.id === 'superusuario')!));
  check('Administración general y el Superusuario la tienen; las sedes y el almacén no', adminGeneral.has('cfg-avisos:view') && adminGeneral.has('cfg-avisos:edit') && superusuario.has('cfg-avisos:edit')
    && ROLE_TEMPLATES.filter(t => !['admin-general', 'superusuario'].includes(t.id)).every(t => !templatePermissions(t).includes('cfg-avisos:edit')));
  check('La sección de Configuración «Limpieza de avisos» pide «Ver la limpieza de avisos»', SETTINGS_SECTION_CAPABILITY.notices === 'cfg-avisos:view');
  const settings = read('src/pages/settings/SettingsPage.tsx'), page = read('src/pages/settings/NoticesConfig.tsx'), ctx = read('src/context/DataContext.tsx');
  check('La pantalla está en Configuración → Sistema', /id: 'sistema', title: 'Sistema'/.test(settings) && /id: 'notices', label: 'Limpieza de avisos', render: \(\) => <NoticesConfig \/>/.test(settings));
  check('La pantalla muestra el estado, deja elegir el plazo y si se limpia solo, y borrar ahora pide una confirmación que dice que no se recupera; solo quien puede configurar ve los botones',
    /can\('cfg-avisos:edit'\)/.test(page) && /Borrar los avisos viejos automáticamente/.test(page) && /Conservar los avisos durante/.test(page) && /<ConfirmDialog/.test(page) && /purgeQuestion\(/.test(page)
    && /Limpiar ahora/.test(page) && /Avisos guardados/.test(page) && /Ya pasaron el plazo/.test(page) && /Última limpieza/.test(page) && /canEdit \? \(/.test(page) && /Solo quien tiene «Configurar la limpieza de avisos»/.test(page));
  check('Avisa cuando el plazo acorta la campana y no deja guardar ni limpiar con un cambio sin guardar', /retentionShortensBell\(days\)/.test(page) && /disabled=\{!changed \|\| !!problem \|\| busy\}/.test(page) && /disabled=\{busy \|\| changed\}/.test(page));
  check('El contexto ofrece las tres acciones con el repositorio de Supabase, sin guardar estado', /loadNoticeRetention: \(\) => Promise<OpResult<NoticeRetention>>;/.test(ctx) && /saveNoticeRetention: \(input: \{ active: boolean; keepDays: number \}\) => Promise<OpResult>;/.test(ctx)
    && /purgeNoticesNow: \(\) => Promise<OpResult<number>>;/.test(ctx) && /createSupabaseNoticeRetentionRepository\(supabase\)/.test(ctx));
  const repo = read('src/services/noticeRetentionRepository.ts');
  check('El repositorio llama a las tres funciones de la base con lo que esperan', /rpc\('estado_limpieza_avisos'\)/.test(repo) && /rpc\('guardar_configuracion_avisos', \{ p_activa: active, p_dias: days \}\)/.test(repo) && /rpc\('limpiar_avisos_ahora'\)/.test(repo));
}

rules();
await service();
migration();
registryAndScreens();

if (failed > 0) {
  console.log(`\n${failed} comprobaciones fallaron.`);
  process.exit(1);
}
console.log('\nTodas las comprobaciones pasaron.');
