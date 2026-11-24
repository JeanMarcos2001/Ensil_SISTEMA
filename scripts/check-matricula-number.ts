/**
 * Verificación del número de matrícula (migración 0036, `src/utils/matriculaNumber.ts`):
 *  - el número = código de sede (3 dígitos: orden en la ciudad + código de ciudad) + correlativo nacional (4 dígitos o más, sin año);
 *  - el correlativo siguiente nunca baja del primer número del sistema (se fija una vez al lanzar) y no se recorta pasado el 9 999;
 *  - el código de sede: completo o ninguno, único entre todas las sedes (también inactivas), una sola principal por ciudad, aviso por departamento;
 *  - una sede sin código no puede matricular; el código no se cambia ni se elimina si una matrícula ya lo usa;
 *  - la búsqueda por 7 dígitos, por los 4 últimos, por sede (3) y por ciudad (2);
 *  - el cableado: la migración (columnas, restricciones, índice único del correlativo, disparadores, primer número, función de asignación), el «deshacer», la pantalla
 *    de Filiales, la lectura y escritura de la sede, las búsquedas y el contrato y la ficha (número de la matrícula).
 * La base se prueba aparte contra una copia (flujos reales con cuentas de varias sedes). Ejecutar: npx tsx scripts/check-matricula-number.ts
 */
import { readFileSync } from 'node:fs';
import {
  branchCodeErrors, branchCodeInUse, branchCodeOf, branchCodeWarnings, enrollmentBranchCodeProblem, formatMatriculaNumber, highestCorrelative, LEGACY_MATRICULA_PATTERN,
  matriculaQueryMatches, MATRICULA_NUMBER_PATTERN, nextCorrelative, NO_BRANCH_CODE_MESSAGE, parseMatriculaNumber, type CodedBranch,
} from '../src/utils/matriculaNumber';
import { branchFromRow, branchPatchToRow, branchToRow, dbErrorMessage, type SedeRow } from '../src/utils/orgDirectory';
import { buildPeopleSeed } from '../src/data/seedPeople';
import { SEED_REFERENCE_DAY } from '../src/utils/peopleSeedSql';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${detail}`}`);
  if (!ok) failed++;
};
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// ------------------------------------------------------------------------------------------------------------------ El número
check('El código de sede son 3 dígitos: orden en la ciudad + código de ciudad (San Isidro 010, Los Olivos 110, Cusco Marcavalle 184)',
  branchCodeOf({ cityOrder: 0, cityCode: '10' }) === '010' && branchCodeOf({ cityOrder: 1, cityCode: '10' }) === '110' && branchCodeOf({ cityOrder: 1, cityCode: '84' }) === '184');
check('Una sede sin código completo (nada, solo el orden, solo la ciudad, ciudad de 1 o 3 dígitos, orden fuera de 0 a 9) no tiene código de sede',
  [undefined, null, {}, { cityOrder: 0 }, { cityCode: '10' }, { cityOrder: 0, cityCode: '1' }, { cityOrder: 0, cityCode: '100' }, { cityOrder: 10, cityCode: '10' }, { cityOrder: -1, cityCode: '10' }, { cityOrder: 1.5, cityCode: '10' }, { cityOrder: 0, cityCode: 'ab' }]
    .every(b => branchCodeOf(b as never) === null));
check('El número se arma con el código de sede y el correlativo de 4 dígitos: 0730051; el correlativo no se recorta pasado el 9 999',
  formatMatriculaNumber('073', 51) === '0730051' && formatMatriculaNumber('010', 2001) === '0102001' && formatMatriculaNumber('184', 9999) === '1849999' && formatMatriculaNumber('073', 10000) === '07310000' && formatMatriculaNumber('073', 1) === '0730001');
check('Un número se separa en sede (3 primeros), orden, ciudad y correlativo; las de prueba MAT-AAAA-NNN y otros textos no son un número nuevo',
  (() => { const p = parseMatriculaNumber('1840052'); return !!p && p.branchCode === '184' && p.order === '1' && p.cityCode === '84' && p.correlative === 52 && p.correlativeText === '0052'; })()
  && parseMatriculaNumber('07310000')?.correlative === 10000 && parseMatriculaNumber('MAT-2026-001') === null && parseMatriculaNumber('123456') === null && parseMatriculaNumber('') === null && parseMatriculaNumber(undefined) === null && parseMatriculaNumber('073005A') === null);
check('El formato del número nuevo coincide con el de la base (de 7 a 12 dígitos) y las de prueba siguen siendo válidas',
  MATRICULA_NUMBER_PATTERN.test('0730051') && MATRICULA_NUMBER_PATTERN.test('073999999999') && !MATRICULA_NUMBER_PATTERN.test('073005') && !MATRICULA_NUMBER_PATTERN.test('0730000000000') && LEGACY_MATRICULA_PATTERN.test('MAT-2026-001') && !LEGACY_MATRICULA_PATTERN.test('0730051'));
{
  const seed = buildPeopleSeed(SEED_REFERENCE_DAY);
  check('Las matrículas de prueba de ejemplo conservan su MAT-AAAA-NNN y no cuentan para el correlativo nacional', seed.enrollments.length > 0 && seed.enrollments.every(e => LEGACY_MATRICULA_PATTERN.test(e.id) && parseMatriculaNumber(e.id) === null) && highestCorrelative(seed.enrollments.map(e => e.id)) === 0);
}

// ------------------------------------------------------------------------------------------------------------------ El correlativo siguiente
check('El correlativo más alto sale de TODOS los números nuevos (cualquier sede); sin ninguno vale 0', highestCorrelative(['0730050', '0740049', '1840048', 'MAT-2026-009']) === 50 && highestCorrelative([]) === 0 && highestCorrelative(['MAT-2026-009']) === 0);
check('El siguiente es uno más que el más alto, y nunca menos que el primer número del sistema (sin él empieza en 1)',
  nextCorrelative(0) === 1 && nextCorrelative(50) === 51 && nextCorrelative(0, 2000) === 2000 && nextCorrelative(1500, 2000) === 2000 && nextCorrelative(2000, 2000) === 2001 && nextCorrelative(2500, 2000) === 2501 && nextCorrelative(0, 0) === 1);
check('Con el primer número del sistema en 2000, lo que sigue saliendo en papel por debajo (hasta 1999) no choca con lo que numera el sistema',
  (() => { const papel = ['0841780', '0841781', '0731782']; const next = nextCorrelative(highestCorrelative(papel), 2000); return next === 2000 && !papel.some(id => Number(id.slice(3)) === next); })());

// ------------------------------------------------------------------------------------------------------------------ El código de sede de una filial
const sedes: CodedBranch[] = [
  { id: 'FIL-001', name: 'Los Olivos', department: 'Lima', cityOrder: 1, cityCode: '10', status: 'Activo' },
  { id: 'FIL-006', name: 'San Isidro', department: 'Lima', cityOrder: 0, cityCode: '10', status: 'Activo' },
  { id: 'FIL-002', name: 'Piura', department: 'Piura', cityOrder: 0, cityCode: '73', status: 'Inactivo' },
  { id: 'FIL-017', name: 'Sin código', department: 'Lima', status: 'Activo' },
];
check('Los dos campos son opcionales pero van juntos: o se completan los dos o ninguno',
  Object.keys(branchCodeErrors({}, sedes)).length === 0 && Object.keys(branchCodeErrors({ cityOrder: 2, cityCode: '55' }, sedes)).length === 0
  && !!branchCodeErrors({ cityOrder: 2 }, sedes).cityCode && !!branchCodeErrors({ cityCode: '55' }, sedes).cityOrder);
check('El orden es un dígito de 0 a 9 y el código de ciudad son exactamente 2 dígitos',
  !!branchCodeErrors({ cityOrder: 10, cityCode: '55' }, sedes).cityOrder && !!branchCodeErrors({ cityOrder: -1, cityCode: '55' }, sedes).cityOrder && !!branchCodeErrors({ cityOrder: 1.5, cityCode: '55' }, sedes).cityOrder
  && !!branchCodeErrors({ cityOrder: 1, cityCode: '5' }, sedes).cityCode && !!branchCodeErrors({ cityOrder: 1, cityCode: '555' }, sedes).cityCode && !!branchCodeErrors({ cityOrder: 1, cityCode: 'ab' }, sedes).cityCode);
check('El código de 3 dígitos en conjunto no se repite, ni siquiera con una sede inactiva (no se reutiliza)',
  /Piura/.test(branchCodeErrors({ cityOrder: 0, cityCode: '73' }, sedes).cityOrder ?? '') && /Los Olivos/.test(branchCodeErrors({ cityOrder: 1, cityCode: '10' }, sedes).cityCode ?? ''));
check('Una ciudad tiene una sola sede principal (orden 0), pero puede tener varias sedes con otro orden', /ya tiene su sede principal/.test(branchCodeErrors({ cityOrder: 0, cityCode: '10' }, sedes).cityOrder ?? '')
  && Object.keys(branchCodeErrors({ cityOrder: 2, cityCode: '10' }, sedes)).length === 0);
check('Al editar una sede no se compara consigo misma (se puede guardar el mismo código)', Object.keys(branchCodeErrors({ cityOrder: 0, cityCode: '10' }, sedes, 'FIL-006')).length === 0);
check('Aviso (no bloqueo): el código de ciudad ya lo usa una sede de OTRO departamento, o la ciudad todavía no tiene su sede principal',
  branchCodeWarnings({ cityOrder: 1, cityCode: '73', department: 'Lima' }, sedes).some(w => /otro departamento/.test(w))
  && branchCodeWarnings({ cityOrder: 1, cityCode: '99', department: 'Lima' }, sedes).some(w => /sede principal/.test(w))
  && branchCodeWarnings({ cityOrder: 1, cityCode: '10', department: 'Lima' }, sedes).length === 0);
check('Puno y Juliaca comparten el código de ciudad 51 (provincias distintas, mismo departamento): no hay aviso',
  branchCodeWarnings({ cityOrder: 1, cityCode: '51', department: 'Puno' }, [{ id: 'FIL-008', name: 'Puno', department: 'Puno', cityOrder: 0, cityCode: '51' }]).length === 0);
check('Una sede sin código no puede matricular (mensaje claro con su nombre); con código completo sí',
  enrollmentBranchCodeProblem({ name: 'Ayacucho' }) === NO_BRANCH_CODE_MESSAGE('Ayacucho') && /Ayacucho.*Organización → Filiales/.test(NO_BRANCH_CODE_MESSAGE('Ayacucho'))
  && enrollmentBranchCodeProblem({ name: 'Ayacucho', cityOrder: 0 }) !== null && enrollmentBranchCodeProblem({ name: 'Ayacucho', cityOrder: 0, cityCode: '66' }) === null);
check('El código de sede ya usado por una matrícula no se cambia: se sabe por los números que ya existen (los de prueba no cuentan)',
  branchCodeInUse('073', ['0730051', '0740052']) && !branchCodeInUse('075', ['0730051', '0740052', 'MAT-2026-001']) && !branchCodeInUse('073', []) && !branchCodeInUse('202', ['MAT-2026-001']));

// ------------------------------------------------------------------------------------------------------------------ La búsqueda
check('Buscar por los 7 dígitos, por los 4 últimos (el correlativo ya ubica la matrícula), por sede (3) y por ciudad (2)',
  matriculaQueryMatches('0730051', '0730051') && !matriculaQueryMatches('0730052', '0730051') && matriculaQueryMatches('0051', '0730051') && matriculaQueryMatches('0051', '1840051') && !matriculaQueryMatches('0052', '0730051')
  && matriculaQueryMatches('073', '0730051') && !matriculaQueryMatches('073', '1840051') && matriculaQueryMatches('184', '1840051')
  && matriculaQueryMatches('84', '0840051') && matriculaQueryMatches('84', '1840051') && !matriculaQueryMatches('84', '0730051'));
check('Una búsqueda vacía encuentra todo; con letras (o una matrícula de prueba) basta que el texto esté dentro del código; 5 dígitos o más busca esa parte del número',
  matriculaQueryMatches('', '0730051') && matriculaQueryMatches('  ', 'MAT-2026-001') && matriculaQueryMatches('mat-2026', 'MAT-2026-001') && !matriculaQueryMatches('mat-2027', 'MAT-2026-001')
  && matriculaQueryMatches('2026', 'MAT-2026-001') && matriculaQueryMatches('30051', '0730051') && matriculaQueryMatches('73005', '0730051') && !matriculaQueryMatches('73006', '0730051'));
check('Un correlativo de 5 dígitos también se encuentra por sus 4 últimos (el número no se recorta pasado el 9 999)', matriculaQueryMatches('0000', '07310000') && matriculaQueryMatches('10000', '07310000') && matriculaQueryMatches('073', '07310000'));

// ------------------------------------------------------------------------------------------------------------------ La sede en la base (lectura y escritura)
const row = (over: Partial<SedeRow> = {}): SedeRow => ({
  id: 'FIL-006', nombre: 'San Isidro', empresa_id: 'EMP-005', estado: 'Activo', direccion: 'Calle', referencia: null, departamento: 'Lima', provincia: 'Lima', distrito: 'San Isidro',
  telefono_fijo: null, telefono_movil: null, correo: null, responsable_id: null, observaciones: null, orden_ciudad: 0, codigo_ciudad: '10', ...over,
});
check('Leer una sede trae su código de sede (orden y ciudad); una sin código no trae ninguno', (() => {
  const b = branchFromRow(row());
  const sin = branchFromRow(row({ orden_ciudad: null, codigo_ciudad: null }));
  return b.cityOrder === 0 && b.cityCode === '10' && branchCodeOf(b) === '010' && !('cityOrder' in sin) && !('cityCode' in sin) && branchCodeOf(sin) === null;
})());
check('Guardar una sede escribe el código de sede en sus dos columnas; sin código escribe null', (() => {
  const b = branchFromRow(row());
  const r = branchToRow(b);
  const sin = branchToRow({ ...b, cityOrder: undefined, cityCode: undefined });
  return r.orden_ciudad === 0 && r.codigo_ciudad === '10' && sin.orden_ciudad === null && sin.codigo_ciudad === null;
})());
check('Un cambio de sede solo toca el código si viene en el cambio (inactivar no lo toca); si viene, va en pareja y se puede quitar',
  !('orden_ciudad' in branchPatchToRow({ status: 'Inactivo' })) && !('codigo_ciudad' in branchPatchToRow({ name: 'Otra' }))
  && (() => { const r = branchPatchToRow({ cityOrder: 1, cityCode: '10' }); return r.orden_ciudad === 1 && r.codigo_ciudad === '10'; })()
  && (() => { const r = branchPatchToRow({ cityOrder: undefined, cityCode: undefined }); return r.orden_ciudad === null && r.codigo_ciudad === null; })());
check('Los errores de la base sobre el código de sede salen en español claro (repetido, a medias, ya usado)',
  /ya lo tiene otra sede/.test(dbErrorMessage({ code: '23505', message: 'duplicate key value violates unique constraint "sedes_codigo_sede_unico"' }))
  && /2 campos/.test(dbErrorMessage({ code: '23514', message: 'new row violates check constraint "sedes_codigo_sede_check"' }))
  && /Los números ya impresos no se modifican/.test(dbErrorMessage({ code: 'EN001', message: 'No se puede cambiar el código de sede 073: ya hay matrículas con ese número. Los números ya impresos no se modifican.' })));

// ------------------------------------------------------------------------------------------------------------------ La migración 0036
const mig = read('supabase/migrations/20261124100000_numeracion_de_matriculas.sql');
const down = read('supabase/deshacer/20261124100000_numeracion_de_matriculas.down.sql');
check('La sede lleva dos columnas (orden 0 a 9 y ciudad de 2 dígitos), completas o ninguna, y el código de 3 dígitos en conjunto es único (lo que también da una sola principal por ciudad)',
  /alter table public\.sedes add column orden_ciudad smallint;/.test(mig) && /alter table public\.sedes add column codigo_ciudad text;/.test(mig) && /constraint sedes_codigo_sede_check check \(/.test(mig)
  && /orden_ciudad is not null and codigo_ciudad is not null and orden_ciudad between 0 and 9 and codigo_ciudad ~ '\^\[0-9\]\{2\}\$'/.test(mig) && /create unique index sedes_codigo_sede_unico on public\.sedes \(orden_ciudad, codigo_ciudad\);/.test(mig));
check('El código de sede ya usado por una matrícula no se cambia ni se quita, y la sede no se elimina (se mira TODAS las matrículas: la función corre con los permisos del dueño)',
  /create function app\.sede_codigo_guarda\(\) returns trigger\s+language plpgsql security definer/.test(mig) && /left\(m\.id, 3\) = v_antes/.test(mig) && /before update of orden_ciudad, codigo_ciudad on public\.sedes/.test(mig)
  && /create function app\.sede_codigo_eliminar_guarda\(\)/.test(mig) && /before delete on public\.sedes/.test(mig) && /Los números ya impresos no se modifican/.test(mig));
check('El número de matrícula acepta de 7 a 12 dígitos (y las de prueba MAT-AAAA-NNN), el correlativo es único en todas las sedes y debe empezar con el código de una sede',
  /check \(id ~ '\^\[0-9\]\{7,12\}\$' or id ~ '\^MAT-\[0-9\]\{4\}-\[0-9\]\{3,\}\$'\)/.test(mig) && /create unique index matriculas_correlativo_uq on public\.matriculas \(\(substr\(id, 4\)::bigint\)\) where id ~ '\^\[0-9\]\{7,12\}\$';/.test(mig)
  && /create trigger matriculas_numero_trg before insert on public\.matriculas/.test(mig) && /no empieza con el código de ninguna sede/.test(mig));
check('El primer número del sistema vive en una tabla de una sola fila que nadie lee desde el navegador (seguridad por fila sin políticas, sin permisos para las cuentas) y por defecto es 1',
  /create table public\.configuracion_matriculas/.test(mig) && /id\s+boolean primary key default true check \(id\)/.test(mig) && /primer_numero\s+integer not null default 1 check \(primer_numero >= 1\)/.test(mig)
  && /alter table public\.configuracion_matriculas enable row level security;/.test(mig) && /revoke all on public\.configuracion_matriculas from public, anon, authenticated;/.test(mig));
check('`app.codigo_maximo` da para la matrícula el correlativo nacional (nunca menos que el primer número del sistema menos uno) y ya no tiene contrato ni ficha',
  /if p_prefijo = 'MAT' then\s+select greatest\(coalesce\(max\(substr\(t\.id, 4\)::integer\), 0\), coalesce\(\(select c\.primer_numero - 1 from public\.configuracion_matriculas c\), 0\)\)/.test(mig)
  && !/'CTR'|'FIC'/.test(mig.slice(mig.indexOf('create or replace function app.codigo_maximo'), mig.indexOf('comment on function app.codigo_maximo'))));
check('La asignación pone al número el código de la sede de ESA matrícula (su propia fila del envío), rechaza una sede sin código y no recorta pasado el 9 999',
  /from jsonb_array_elements\(case when jsonb_typeof\(p->'matriculas'\) = 'array'/.test(mig) && /join public\.sedes s on s\.id = f\.fila->>'sede_id'/.test(mig) && /where f\.fila->>'id' = v_token/.test(mig)
  && /no tiene código de sede: Administración debe registrarlo en Organización → Filiales antes de matricular/.test(mig) && /v_real := v_codsede \|\| case when length\(v_numero\) >= v_pad then v_numero else lpad\(v_numero, v_pad, '0'\) end/.test(mig)
  && /\('matriculas', 'MAT', false\)/.test(mig));
check('Se puede deshacer (vuelve a las funciones de la 0019 y quita columnas, índices, disparadores y la tabla) y no deja si ya hay números nuevos',
  /create or replace function app\.codigo_maximo/.test(down) && /create or replace function app\.aplicar_cambios_matricula_con_codigos/.test(down) && /drop trigger if exists matriculas_numero_trg/.test(down) && /drop trigger if exists sedes_codigo_trg/.test(down)
  && /drop index if exists public\.matriculas_correlativo_uq/.test(down) && /drop table if exists public\.configuracion_matriculas/.test(down) && /drop column if exists orden_ciudad/.test(down) && /No se puede deshacer: ya hay matrículas con el número nuevo/.test(down));
check('El mensaje de la sede sin código es el mismo en la base y en el sistema (la base pone el nombre de la sede donde dice «%»)',
  mig.includes(NO_BRANCH_CODE_MESSAGE('%')) && NO_BRANCH_CODE_MESSAGE('Piura') === 'La sede «Piura» no tiene código de sede: Administración debe registrarlo en Organización → Filiales antes de matricular.');

// ------------------------------------------------------------------------------------------------------------------ El cableado en el sistema
const branches = read('src/pages/organization/Branches.tsx');
check('La pantalla de Filiales pide el orden y el código de ciudad, muestra el código de sede, avisa y bloquea el cambio si una matrícula ya lo usa',
  /Orden en la ciudad/.test(branches) && /Código de ciudad \(2 dígitos\)/.test(branches) && /Código de sede/.test(branches) && /branchCodeInUse\(savedCode, enrollments\.map\(e => e\.id\)\)/.test(branches) && /disabled=\{codeLocked\}/.test(branches)
  && /branchCodeWarnings\(formData, branches, selectedBranch\?\.id\)/.test(branches) && /Sin código/.test(branches));
check('El formulario de la filial valida el código de sede con las mismas reglas (en `branchFieldErrors`)', /branchCodeErrors\(\{ cityOrder: input\.cityOrder, cityCode: input\.cityCode \}, branches, selfId\)/.test(read('src/utils/orgDirectory.ts')));
check('Matricular exige el código de la sede (`validateContext`) y la matrícula usa el borrador `MAT-~N~` (sin año)', /enrollmentBranchCodeProblem\(branch\)/.test(read('src/utils/enrollment.ts')) && /draftId\('MAT'\)/.test(read('src/utils/enrollment.ts')));
check('La lista de matrículas y la de Verificación buscan con la regla del número (7 dígitos, 4 últimos, sede, ciudad)',
  /matriculaQueryMatches\(searchTerm, e\.id\)/.test(read('src/pages/Enrollments.tsx')) && /matriculaQueryMatches\(searchTerm, e\.id\)/.test(read('src/pages/Verification.tsx')));
check('El contrato y la ficha llevan el número de la matrícula y su versión («Contrato N.º 0730051 · versión 1»); ya no existen CTR-/FIC-',
  /number: existing\?\.number \?\? built\.enrollmentId/.test(read('src/utils/enrollmentDocuments.ts')) && /DOC_NOUN\[doc\.kind\]\} N\.º \$\{issued\.number\}/.test(read('src/utils/enrollmentDocuments.ts')) && !/DOC_PREFIX|'CTR'|'FIC'/.test(read('src/utils/enrollmentDocuments.ts'))
  && /N\.º \{issued\.number\}/.test(read('src/components/enrollment/EnrollmentDocumentsPanel.tsx')));
check('Los datos de las sedes reales (única fuente) traen el código de sede y los de ejemplo lo usan', /cityOrder: number; cityCode: string;/.test(read('src/data/realOrg.ts')) && /cityOrder: b\.cityOrder, cityCode: b\.cityCode/.test(read('src/data/seedCatalog.ts')));

if (failed > 0) {
  console.log(`\n${failed} comprobaciones fallaron.`);
  process.exit(1);
}
console.log('\nTodo en verde.');
