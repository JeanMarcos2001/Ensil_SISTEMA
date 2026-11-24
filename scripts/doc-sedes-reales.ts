/**
 * Datos reales de empresas y sedes: la lista está en `src/data/realOrg.ts` (única fuente, la misma de los datos de ejemplo) y de ella salen
 *  - `supabase/seed/empresas_y_sedes_reales.sql`  → la carga repetible en la base
 *  - `docs/DATOS_SEDES.md`                        → la tabla de consulta (para no volver a pedir los datos)
 * Antes de escribir nada, valida los datos con las mismas reglas que usa la pantalla Organización.
 * Ejecutar: npx tsx scripts/doc-sedes-reales.ts
 *
 * Origen: tabla `filiales` del proyecto de la web (`jtrugvxgztnxbhwjtiou`), exportada por el usuario el 2026-11-07,
 * y la empresa de cada sede, informada por el usuario el mismo día.
 */
import { writeFileSync } from 'node:fs';
import {
  PENDING_BRANCH as PENDIENTE, PHOTO_BASE, REAL_BRANCHES as SEDES, REAL_COMPANIES as EMPRESAS, RUC, realBranchId as sedeCode, realCompanyId as empresaCode, realOrgProblems,
} from '../src/data/realOrg';

const LOADED_ON = '2026-11-07';
const SQL_FILE = 'supabase/seed/empresas_y_sedes_reales.sql';
const MD_FILE = 'docs/DATOS_SEDES.md';
const CODES_SQL_FILE = 'supabase/seed/codigos_de_sede.sql';
const CODES_MD_FILE = 'docs/CODIGOS_DE_SEDE.md';
const EMPRESA_OBSERVACION = 'Razón social informada el 2026-11-07: confirmar con la ficha RUC de SUNAT.';
const EVOLUTION = RUC.evolution;

// ------------------------------------------------------------------------------------------------------------------ SQL

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
const qOrNull = (v: string) => (v.trim() ? q(v.trim()) : 'null');

function renderSql(): string {
  const empresas = EMPRESAS.filter(e => !e.inBase)
    .map(e => `    (${q(e.ruc)}, ${q(e.name)}, ${q(e.regime)})`).join(',\n');
  const sedes = SEDES.filter(s => !s.inBase)
    .map(s => `    (${[s.name, s.ruc, s.address, s.reference, s.department, s.province, s.district].map(q).join(', ')}, ${qOrNull(s.phoneFixed)}, ${qOrNull(s.phoneMobile)})`).join(',\n');
  const evolution = EMPRESAS.find(e => e.ruc === EVOLUTION)!;
  return `-- GENERADO por \`npx tsx scripts/doc-sedes-reales.ts\` (no se edita a mano: cambie los datos en src/data/realOrg.ts y vuelva a generar).
-- Empresas y sedes reales de ENSIL. Los datos de cada sede salen de la tabla \`filiales\` del proyecto web; la empresa de cada una la informó el usuario el ${LOADED_ON}.
-- La tabla de consulta está en docs/DATOS_SEDES.md.
--
-- NO es una migración: se ejecuta a mano, una sola vez, en el SQL Editor del proyecto \`ensil-sistema\` (NO el de la web).
-- Antes: aplicar la migración 0009 (régimen laboral); deben existir SILEE y Colegio Ensil de las Américas (Organización → Empresas) y las sedes Los Olivos y Piura.
-- Es seguro repetirlo: no vuelve a crear la empresa que ya tiene ese RUC ni la sede que ya tiene ese nombre.
-- Los códigos (EMP-NNN y FIL-NNN) se asignan solos, a continuación del mayor que exista, en el orden de esta lista.
-- Ilo (de la web) NO se carga todavía: aún no tiene empresa definida.
-- Todo o nada: si algo falla, no queda nada a medias.

do $$
declare
  e   record;
  s   record;
  n   int;
  eid text;
begin
  -- 1) Empresas nuevas (la razón social va como la informó el usuario: confirmarla con la ficha RUC de SUNAT).
  for e in
    select * from (values
${empresas}
    ) as t(ruc, razon_social, regimen_laboral)
  loop
    if not exists (select 1 from public.empresas where ruc = e.ruc) then
      select coalesce(max(substring(id from 5)::int), 0) + 1 into n from public.empresas;
      insert into public.empresas (id, ruc, razon_social, estado, observaciones, regimen_laboral)
      values ('EMP-' || lpad(n::text, 3, '0'), e.ruc, e.razon_social, 'Activo', ${q(EMPRESA_OBSERVACION)}, e.regimen_laboral);
    end if;
  end loop;

  -- 2) Sedes nuevas, cada una con su empresa (se busca por RUC).
  for s in
    select * from (values
${sedes}
    ) as t(nombre, ruc, direccion, referencia, departamento, provincia, distrito, telefono_fijo, telefono_movil)
  loop
    select id into eid from public.empresas where ruc = s.ruc;
    if eid is null then
      raise exception 'No se encontró la empresa con RUC % (sede %).', s.ruc, s.nombre;
    end if;
    if not exists (select 1 from public.sedes where lower(nombre) = lower(s.nombre)) then
      select coalesce(max(substring(id from 5)::int), 0) + 1 into n from public.sedes;
      insert into public.sedes (id, nombre, empresa_id, estado, direccion, referencia, departamento, provincia, distrito, telefono_fijo, telefono_movil)
      values ('FIL-' || lpad(n::text, 3, '0'), s.nombre, eid, 'Activo', s.direccion, s.referencia, s.departamento, s.provincia, s.distrito, s.telefono_fijo, s.telefono_movil);
    end if;
  end loop;

  -- 3) Piura es de ${evolution.name} (la de «Colegio Ensil» no cuenta): se corrige la empresa de la sede que ya existía.
  select id into eid from public.empresas where ruc = ${q(EVOLUTION)};
  if eid is null then raise exception 'No se encontró la empresa con RUC ${EVOLUTION}.'; end if;
  update public.sedes set empresa_id = eid where lower(nombre) = 'piura' and empresa_id is distinct from eid;
end $$;

-- Comprobación: deben verse las ${EMPRESAS.length} empresas y las ${SEDES.length} sedes, cada sede con su empresa.
select s.id, s.nombre, e.razon_social as empresa, e.ruc, s.estado
from public.sedes s
left join public.empresas e on e.id = s.empresa_id
order by s.id;
`;
}

// ------------------------------------------------------------------------------------------------------------------ Documento

const cell = (v: string) => (v.trim() ? v.replace(/\|/g, '\\|') : '—');

function renderMd(): string {
  const empresaRows = EMPRESAS.map(e => {
    const own = SEDES.filter(s => s.ruc === e.ruc).map(s => s.name);
    return `| \`${empresaCode(e.ruc)}\` | ${e.ruc} | ${e.name} | ${e.regime} | ${own.length ? own.join(', ') : '— (ninguna por ahora)'} |`;
  }).join('\n');
  const sedeRows = SEDES.map(s =>
    `| \`${sedeCode(s.name)}\` | **${s.cityOrder}${s.cityCode}** | **${s.name}** | ${EMPRESAS.find(e => e.ruc === s.ruc)!.name} | ${s.department} | ${s.province} | ${s.district} | ${cell(s.address)} | ${cell(s.reference)} | ${cell(s.phoneFixed)} | ${cell(s.phoneMobile)} |`).join('\n');
  const extraRows = [...SEDES, PENDIENTE].map(s =>
    `| ${s.name} | ${s.webId} | [mapa](${s.maps}) | [foto](${PHOTO_BASE}${s.photo}) |`).join('\n');
  return `# Datos reales de empresas y sedes

> **Generado** con \`npx tsx scripts/doc-sedes-reales.ts\` — no se edita a mano: se cambian los datos en \`src/data/realOrg.ts\` y se vuelve a generar.
> Carga en la base: \`supabase/seed/empresas_y_sedes_reales.sql\` (ejecutada el ${LOADED_ON}).
> Los datos de ejemplo del sistema usan estos mismos códigos (\`FIL-NNN\`): ver \`seedBranches()\` en \`src/data/seedCatalog.ts\`.

**Origen.** Las direcciones, referencias y teléfonos salen de la tabla \`filiales\` del proyecto de la web (\`jtrugvxgztnxbhwjtiou\`), que el usuario exportó el ${LOADED_ON}. La empresa de cada sede y los RUC los informó el usuario el mismo día.
Este archivo existe para **no volver a pedir estos datos**: es la referencia de lo que va (y de lo que ya está) en Organización → Empresas / Filiales.

## Empresas (${EMPRESAS.length})

El almacén central pertenece a **SILEE**, igual que Los Olivos.

| Código | RUC | Razón social | Régimen laboral | Sedes |
|---|---|---|---|---|
${empresaRows}

> La razón social de las cuatro empresas nuevas se cargó **como la escribió el usuario**; falta confirmarla con la ficha RUC de SUNAT. Se corrige en Organización → Empresas (la de ENSIL INT ya la corrigió el usuario: «ENSIL INT. E.I.R.L.»). Cada una lleva esa nota en «Observaciones».
>
> **Régimen laboral:** las 6 son **MYPE** (micro y pequeña empresa; ninguna pasa de pequeña), confirmado por el usuario el 2026-11-07. Es un dato de cada empresa (\`regimen_laboral\`): en MYPE la planilla referencial muestra solo lo ordinario y la gratificación, la CTS y el aporte de salud del empleador los calcula contabilidad.

## Sedes cargadas (${SEDES.length})

El código \`FIL-NNN\` lo asigna el sistema a continuación del mayor que exista (Los Olivos y Piura ya existían). El **código de sede** (3 dígitos) es el que abre el número de toda matrícula de la sede: ver \`docs/CODIGOS_DE_SEDE.md\`.

| Código | Código de sede | Sede | Empresa | Departamento | Provincia | Distrito | Dirección | Referencia | Teléfono fijo | Teléfono móvil |
|---|---|---|---|---|---|---|---|---|---|---|
${sedeRows}

## Sede pendiente: NO cargar todavía

| Código de sede | Sede | Empresa | Departamento | Provincia | Distrito | Dirección | Referencia | Teléfono móvil |
|---|---|---|---|---|---|---|---|---|
| **${PENDIENTE.cityOrder}${PENDIENTE.cityCode}** | **${PENDIENTE.name}** | — (sin definir) | ${PENDIENTE.department} | ${PENDIENTE.province} | ${PENDIENTE.district} | ${PENDIENTE.address} | ${PENDIENTE.reference} | ${PENDIENTE.phoneMobile} (en la web, con espacios; al cargarla se escribe junto: 981116176) |

Cuando se defina su empresa: agregarla al final de la lista de sedes de \`src/data/realOrg.ts\` (con su código de sede ${PENDIENTE.cityOrder}${PENDIENTE.cityCode}), regenerar y cargar.

## Lo que la web guarda y el sistema (todavía) no

Mapa de Google, foto y número de la sede en la web (para cuando se pasen los archivos y los mapas al sistema).

| Sede | Id en la web | Mapa | Foto |
|---|---|---|---|
${extraRows}

## Decisiones y notas

- **Piura** figuraba dos veces en la tabla de empresas (Colegio Ensil y Ensil Evolution). El usuario aclaró que **la de Colegio Ensil no cuenta**: Piura es de **ENSIL EVOLUTION S.R.L.** Como la sede ya existía con Colegio Ensil, el script le corrige la empresa. Por eso **Colegio Ensil de las Américas queda sin sedes** por ahora (el usuario lo confirmó).
- **San Isidro** es de Ensil Evolution. **Ilo** se carga después (ver arriba): el usuario confirmó que **de momento no será registrada**.
- **Nombres:** se usan los de la web (\`Cajamarca\`, \`Cusco Magisterio\`, \`Cusco Marcavalle\`). Los 9 nombres que usan los datos de ejemplo del sistema (Piura, Chiclayo, Cajamarca, Los Olivos, San Isidro, Huancayo, Puno, Juliaca y Tacna) existen todos en la base. El nombre de una sede no se puede repetir.
- **Limpieza al cargar:** el enlace de mapa de Cajamarca traía un salto de línea escrito en el texto (\`\\r\\n\`) y se quitó; la dirección de Arequipa traía un espacio doble y quedó con uno.
- **Los datos no se tocaron** salvo lo anterior: «Urb. san juan» (Chiclayo) y «Mz K Teniente 14» (Ayacucho) quedan como están en la web; se corrigen en Organización → Filiales si hace falta.
- **La pantalla no cambia la empresa de una sede ya creada**: un cambio así se hace por SQL (así se corrigió Piura).
`;
}

// ------------------------------------------------------------------------------------------------------------------ Códigos de sede (migración 0036)

const CODES_DICTATED_ON = '2026-11-23';

/** Carga de los códigos de sede en las sedes que ya están en la base (se corre después de la migración 0036). Repetible. */
function renderCodesSql(): string {
  const rows = SEDES.map(s => `    (${q(s.name)}, ${s.cityOrder}, ${q(s.cityCode)})`).join(',\n');
  return `-- GENERADO por \`npx tsx scripts/doc-sedes-reales.ts\` (no se edita a mano: cambie los datos en src/data/realOrg.ts y vuelva a generar).
-- Códigos de sede de las ${SEDES.length} sedes cargadas: el orden en la ciudad (0 = sede principal) y el código de ciudad (2 dígitos). Juntos son los 3 primeros
-- dígitos del número de toda matrícula de la sede (ver docs/CODIGOS_DE_SEDE.md). Los dictó el usuario el ${CODES_DICTATED_ON}.
--
-- NO es una migración: se ejecuta a mano, una sola vez, en el SQL Editor del proyecto \`ensil-sistema\`, DESPUÉS de aplicar la migración 0036.
-- Es seguro repetirlo: solo cambia una sede cuyo código sea distinto, y la base no deja cambiar un código que ya usa una matrícula.
-- Ilo (${PENDIENTE.cityOrder}${PENDIENTE.cityCode}) no está aquí porque la sede aún no se carga: su código ya está dictado y se agrega junto con la sede.
-- Todo o nada: si falta una sede o algún código choca, no queda nada a medias.

do $$
declare
  s record;
begin
  for s in
    select * from (values
${rows}
    ) as t(nombre, orden_ciudad, codigo_ciudad)
  loop
    update public.sedes set orden_ciudad = s.orden_ciudad, codigo_ciudad = s.codigo_ciudad
    where lower(nombre) = lower(s.nombre) and (orden_ciudad is distinct from s.orden_ciudad or codigo_ciudad is distinct from s.codigo_ciudad);
    if not exists (select 1 from public.sedes where lower(nombre) = lower(s.nombre)) then
      raise exception 'No se encontró la sede «%».', s.nombre;
    end if;
  end loop;
end $$;

-- Comprobación: deben verse las ${SEDES.length} sedes, cada una con su código de sede de 3 dígitos.
select id, nombre, orden_ciudad, codigo_ciudad, orden_ciudad::text || codigo_ciudad as codigo_sede, departamento, provincia, estado
from public.sedes
order by codigo_ciudad, orden_ciudad;
`;
}

function renderCodesMd(): string {
  const all = [...SEDES.map(s => ({ ...s, inBaseNow: true })), { ...PENDIENTE, inBaseNow: false }];
  const rows = all.map(s => `| ${s.name} | ${s.department} | ${s.province} | ${s.cityOrder} | ${s.cityCode} | **${s.cityOrder}${s.cityCode}** | ${s.inBaseNow ? 'Sí' : '**No** (se carga cuando se diga)'} |`).join('\n');
  const cities = new Set(all.map(s => s.cityCode)).size;
  return `# Códigos de sede

> **Generado** con \`npx tsx scripts/doc-sedes-reales.ts\` — no se edita a mano: se cambian los datos en \`src/data/realOrg.ts\` y se vuelve a generar.
> Dictados por el usuario el ${CODES_DICTATED_ON} y revisados por él («todo ok»). Carga en la base: \`supabase/seed/codigos_de_sede.sql\` (después de la migración 0036).

## Cómo se forma el número de matrícula

**Número de matrícula (7 dígitos) = código de sede (3 dígitos) + correlativo nacional (4 dígitos).**

- **Código de sede** = **orden en la ciudad** (1 dígito) + **código de ciudad** (2 dígitos). Son dos columnas de la tabla de sedes (\`orden_ciudad\` y \`codigo_ciudad\`).
  - Orden \`0\` = la sede principal de la ciudad (la más importante, no la que más matricula; se elige a mano al ingresar el código); \`1\`, \`2\`… las demás.
  - Las sedes de una misma ciudad comparten los 2 dígitos de ciudad.
  - El código de 3 dígitos en conjunto no se repite ni se reutiliza, aunque la sede se inactive. Se corrige solo mientras ninguna matrícula lo use; después no se modifica.
  - Una sede sin código no puede matricular.
- **Correlativo**: uno solo para todo el grupo, sin repetidos, sin reinicio por año. Pasado el 9 999 sigue con 5 dígitos.
- **El número se asigna en la base al matricular, con el código de la sede donde se matricula, y queda congelado**: un traslado de sede no lo cambia (los 3 primeros dígitos dicen dónde se matriculó; la sede de hoy sale de la matrícula).
- **Primer número del sistema**: se fija una sola vez al lanzar (una línea de SQL, sin pantalla: \`update public.configuracion_matriculas set primer_numero = 2000;\`). La numeración del sistema nunca baja de ahí: así lo que siga saliendo en papel en las sedes que aún no se digitalizan no se cruza con lo del sistema. Las matrículas activas de papel se cargan con el número que ya tienen impreso.
- Ejemplo de formato (inventado): la matrícula 2001 hecha en San Isidro es \`010\` + \`2001\` = \`0102001\`.
- **Búsqueda**: por los 7 dígitos, por los 4 últimos (el correlativo ya ubica la matrícula), por sede (3 dígitos) y por ciudad (2 dígitos).
- El contrato y la ficha llevan solo el número de matrícula con su versión (los números \`CTR-\` y \`FIC-\` dejaron de existir).

## Los códigos

| Sede | Departamento | Provincia | Orden | Código de ciudad | **Código de sede** | En la base |
|---|---|---|---|---|---|---|
${rows}

${all.length} sedes, ${cities} ciudades.

## Notas

- **Ilo** (dictado «Hilo 053») se entendió como Ilo. Se carga con su sede, que todavía no se carga.
- **Puno y Juliaca comparten el código de ciudad \`51\`** (Puno principal, Juliaca secundaria), aunque son provincias distintas (Puno y San Román). El aviso de la pantalla se basa en el **departamento**: solo avisa si dos sedes de departamentos distintos comparten el código de ciudad.
- **Cusco principal = Magisterio** (orden 0); **Marcavalle** es la secundaria (orden 1).
`;
}

// ------------------------------------------------------------------------------------------------------------------ Escribir

const problems = realOrgProblems();
if (problems.length) throw new Error(`Los datos reales no cumplen las reglas de Organización:\n- ${problems.join('\n- ')}`);
writeFileSync(SQL_FILE, renderSql(), 'utf8');
writeFileSync(MD_FILE, renderMd(), 'utf8');
writeFileSync(CODES_SQL_FILE, renderCodesSql(), 'utf8');
writeFileSync(CODES_MD_FILE, renderCodesMd(), 'utf8');
console.log(`Escrito ${SQL_FILE}, ${MD_FILE}, ${CODES_SQL_FILE} y ${CODES_MD_FILE}: ${EMPRESAS.length} empresas (${EMPRESAS.filter(e => !e.inBase).length} nuevas), ${SEDES.length} sedes (${SEDES.filter(s => !s.inBase).length} nuevas) con su código de sede. Ilo queda pendiente.`);
