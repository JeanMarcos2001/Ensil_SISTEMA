/**
 * Número de matrícula (migración 0036). Funciones puras, sin React ni estado.
 *
 * **Número de matrícula = código de sede (3 dígitos) + correlativo (4 dígitos o más)**, por ejemplo `0730051`.
 *  - El **correlativo es nacional**: uno solo para todas las sedes, sin repetidos, sin reinicio por año. Después del 9 999 sigue con 5 dígitos.
 *  - El **código de sede** son dos columnas de la sede: el **orden en la ciudad** (1 dígito; 0 = la sede principal de la ciudad, la más importante,
 *    que se elige a mano) y el **código de ciudad** (2 dígitos; igual en todas las sedes de la ciudad). Lo que no se repite ni se reutiliza es el
 *    código de 3 dígitos en conjunto. Se puede corregir mientras ninguna matrícula lo use; después no se modifica.
 *  - El número se asigna **en la base**, al matricular, con el código de la sede donde se matricula, y queda **congelado**: un traslado de sede
 *    no lo cambia (los 3 primeros dígitos dicen dónde se matriculó; la sede de hoy sale de la matrícula).
 *  - Una sede sin código no puede matricular.
 *  - Las matrículas de prueba que ya estaban (`MAT-AAAA-NNN`) siguen siendo válidas hasta que se borren con el resto de los datos de prueba.
 *
 * La base repite lo imprescindible (formato, unicidad del código de sede y del correlativo, bloqueo del código, número asignado con el código de la
 * sede); aquí están las mismas reglas para avisar antes de enviar. `check-matricula-number.ts` compara ambas con la migración.
 */

/** Número de matrícula nuevo: 3 dígitos de la sede + de 4 a 9 de correlativo (igual que la restricción de `matriculas.id`: de 7 a 12 dígitos). */
export const MATRICULA_NUMBER_PATTERN = /^\d{7,12}$/;
/** Las 5 matrículas de prueba de antes: siguen existiendo hasta que se borre lo de prueba. */
export const LEGACY_MATRICULA_PATTERN = /^MAT-\d{4}-\d{3,}$/;
/** El orden en la ciudad es un dígito; el código de ciudad, dos. */
export const CITY_CODE_PATTERN = /^\d{2}$/;
/** El correlativo se rellena a 4 dígitos; pasado el 9 999 crece sin recortarse. */
export const CORRELATIVE_PAD = 4;

export interface BranchCodeParts { cityOrder?: number | null; cityCode?: string | null }
export interface CodedBranch extends BranchCodeParts { id: string; name: string; department?: string; status?: string }

/** El código de sede de 3 dígitos (orden + ciudad), o `null` si la sede aún no lo tiene completo. */
export function branchCodeOf(b: BranchCodeParts | undefined | null): string | null {
  if (!b || b.cityOrder === undefined || b.cityOrder === null || !b.cityCode) return null;
  if (!Number.isInteger(b.cityOrder) || b.cityOrder < 0 || b.cityOrder > 9 || !CITY_CODE_PATTERN.test(b.cityCode)) return null;
  return `${b.cityOrder}${b.cityCode}`;
}

export interface ParsedMatricula {
  /** Los 3 primeros dígitos: la sede donde se matriculó. */
  branchCode: string;
  /** El primer dígito: 0 = sede principal de la ciudad. */
  order: string;
  /** Los dígitos 2 y 3: la ciudad. */
  cityCode: string;
  /** El correlativo sin ceros a la izquierda (el número que cuenta). */
  correlative: number;
  /** El correlativo como se imprime (4 dígitos o más, con ceros). */
  correlativeText: string;
}

/** Separa un número de matrícula nuevo en sus partes; `null` si no lo es (una de prueba `MAT-AAAA-NNN` o cualquier otro texto). */
export function parseMatriculaNumber(id: string | undefined | null): ParsedMatricula | null {
  if (!id || !MATRICULA_NUMBER_PATTERN.test(id)) return null;
  const text = id.slice(3);
  return { branchCode: id.slice(0, 3), order: id[0], cityCode: id.slice(1, 3), correlative: Number(text), correlativeText: text };
}

/** Arma el número de matrícula: el código de sede y el correlativo rellenado a 4 dígitos (si es más largo, no se recorta). */
export function formatMatriculaNumber(branchCode: string, correlative: number): string {
  return `${branchCode}${String(correlative).padStart(CORRELATIVE_PAD, '0')}`;
}

/** El correlativo más alto que hay en una lista de números de matrícula (solo cuentan los nuevos; 0 si no hay ninguno). */
export const highestCorrelative = (ids: (string | undefined | null)[]): number =>
  ids.reduce<number>((a, id) => Math.max(a, parseMatriculaNumber(id)?.correlative ?? 0), 0);

/**
 * El siguiente correlativo: uno más que el más alto que existe, pero nunca menos que el **primer número del sistema** (`firstNumber`, que se fija una sola
 * vez al lanzar: así lo que siga saliendo en papel en las sedes que aún no se digitalizan no se cruza con lo del sistema). Sin eso, empieza en 1.
 */
export const nextCorrelative = (highest: number, firstNumber = 1): number => Math.max(highest, Math.max(firstNumber, 1) - 1) + 1;

/** ¿Algún número de matrícula nuevo empieza con ese código de sede? Si es así, el código ya se usó y no se cambia ni se reutiliza. */
export const branchCodeInUse = (code: string, ids: (string | undefined | null)[]): boolean => ids.some(id => parseMatriculaNumber(id)?.branchCode === code);

export const NO_BRANCH_CODE_MESSAGE = (branchName: string): string =>
  `La sede «${branchName}» no tiene código de sede: Administración debe registrarlo en Organización → Filiales antes de matricular.`;

/** Por qué una sede no puede matricular todavía (sin código de sede completo), o `null`. */
export const enrollmentBranchCodeProblem = (branch: (BranchCodeParts & { name: string }) | undefined): string | null =>
  !branch || branchCodeOf(branch) ? null : NO_BRANCH_CODE_MESSAGE(branch.name);

export const BRANCH_CODE_LOCKED_MESSAGE = (code: string): string =>
  `No se puede cambiar el código de sede ${code}: ya hay matrículas con ese número. Los números ya impresos no se modifican.`;

// ------------------------------------------------------------------------------------------------------------------ Validación del formulario

export type CodeFieldErrors = Partial<Record<'cityOrder' | 'cityCode', string>>;

const isBlank = (v: unknown) => v === undefined || v === null || v === '';

/**
 * Errores del código de sede de una filial (claves `cityOrder` y `cityCode`). Los dos campos son opcionales, pero van juntos: o se completan los dos o
 * ninguno (una sede sin código puede existir, pero no puede matricular). `selfId` = la sede que se edita (no se compara consigo misma). Se revisan todas
 * las sedes, también las inactivas: el código de una sede no se reutiliza.
 */
export function branchCodeErrors(input: BranchCodeParts, branches: CodedBranch[], selfId?: string): CodeFieldErrors {
  const errors: CodeFieldErrors = {};
  const noOrder = isBlank(input.cityOrder);
  const noCity = isBlank(input.cityCode);
  if (noOrder && noCity) return errors;
  if (noOrder) errors.cityOrder = 'Indique el orden en la ciudad (0 = sede principal).';
  else if (!Number.isInteger(input.cityOrder) || (input.cityOrder as number) < 0 || (input.cityOrder as number) > 9) errors.cityOrder = 'El orden en la ciudad es un dígito del 0 al 9 (0 = sede principal).';
  if (noCity) errors.cityCode = 'Indique el código de ciudad (2 dígitos).';
  else if (!CITY_CODE_PATTERN.test(String(input.cityCode))) errors.cityCode = 'El código de ciudad debe tener exactamente 2 dígitos.';
  if (errors.cityOrder || errors.cityCode) return errors;
  const code = branchCodeOf(input)!;
  const same = branches.filter(b => b.id !== selfId).find(b => branchCodeOf(b) === code);
  // El código de 3 dígitos es único; como el orden 0 también es parte del código, esto ya garantiza una sola sede principal por ciudad
  if (same) {
    if (input.cityOrder === 0) errors.cityOrder = `La ciudad ${input.cityCode} ya tiene su sede principal (orden 0): «${same.name}».`;
    else errors.cityCode = `El código de sede ${code} ya lo tiene la sede «${same.name}». Cada sede tiene el suyo y no se reutiliza.`;
  }
  return errors;
}

/** Avisos que no impiden guardar: el código de ciudad ya se usa en otro departamento, o la ciudad aún no tiene su sede principal. */
export function branchCodeWarnings(input: BranchCodeParts & { department?: string }, branches: CodedBranch[], selfId?: string): string[] {
  if (!branchCodeOf(input)) return [];
  const warnings: string[] = [];
  const sameCity = branches.filter(b => b.id !== selfId && b.cityCode === input.cityCode);
  const dept = (input.department ?? '').trim().toLowerCase();
  const other = dept ? sameCity.find(b => (b.department ?? '').trim().toLowerCase() !== dept && (b.department ?? '').trim() !== '') : undefined;
  if (other) warnings.push(`El código de ciudad ${input.cityCode} también lo usa «${other.name}», que es de otro departamento (${other.department}). Compruebe que sea la misma ciudad.`);
  if (input.cityOrder !== 0 && !sameCity.some(b => b.cityOrder === 0)) warnings.push(`La ciudad ${input.cityCode} todavía no tiene una sede principal (orden 0).`);
  return warnings;
}

// ------------------------------------------------------------------------------------------------------------------ Búsqueda

/**
 * ¿La búsqueda encuentra esta matrícula? Con solo dígitos:
 *  - 2 dígitos = la ciudad (los dígitos 2 y 3 del número);
 *  - 3 dígitos = la sede donde se matriculó (los 3 primeros);
 *  - 4 dígitos = el correlativo (único en todo el grupo: ya ubica la matrícula);
 *  - 5 dígitos o más = esa parte del número (empieza, termina o está dentro).
 * Con letras (o una matrícula de prueba `MAT-…`) basta que el texto esté dentro del código. Una búsqueda vacía encuentra todo.
 */
export function matriculaQueryMatches(query: string, id: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (!/^\d+$/.test(q)) return id.toLowerCase().includes(q);
  const p = parseMatriculaNumber(id);
  if (!p) return id.toLowerCase().includes(q);
  if (q.length === 2) return p.cityCode === q;
  if (q.length === 3) return p.branchCode === q;
  if (q.length === 4) return p.correlativeText === q || p.correlativeText.endsWith(q);
  return id.includes(q);
}
