# Códigos de sede

> **Generado** con `npx tsx scripts/doc-sedes-reales.ts` — no se edita a mano: se cambian los datos en `src/data/realOrg.ts` y se vuelve a generar.
> Dictados por el usuario el 2026-11-23 y revisados por él («todo ok»). Carga en la base: `supabase/seed/codigos_de_sede.sql` (después de la migración 0036).

## Cómo se forma el número de matrícula

**Número de matrícula (7 dígitos) = código de sede (3 dígitos) + correlativo nacional (4 dígitos).**

- **Código de sede** = **orden en la ciudad** (1 dígito) + **código de ciudad** (2 dígitos). Son dos columnas de la tabla de sedes (`orden_ciudad` y `codigo_ciudad`).
  - Orden `0` = la sede principal de la ciudad (la más importante, no la que más matricula; se elige a mano al ingresar el código); `1`, `2`… las demás.
  - Las sedes de una misma ciudad comparten los 2 dígitos de ciudad.
  - El código de 3 dígitos en conjunto no se repite ni se reutiliza, aunque la sede se inactive. Se corrige solo mientras ninguna matrícula lo use; después no se modifica.
  - Una sede sin código no puede matricular.
- **Correlativo**: uno solo para todo el grupo, sin repetidos, sin reinicio por año. Pasado el 9 999 sigue con 5 dígitos.
- **El número se asigna en la base al matricular, con el código de la sede donde se matricula, y queda congelado**: un traslado de sede no lo cambia (los 3 primeros dígitos dicen dónde se matriculó; la sede de hoy sale de la matrícula).
- **Primer número del sistema**: se fija una sola vez al lanzar (una línea de SQL, sin pantalla: `update public.configuracion_matriculas set primer_numero = 2000;`). La numeración del sistema nunca baja de ahí: así lo que siga saliendo en papel en las sedes que aún no se digitalizan no se cruza con lo del sistema. Las matrículas activas de papel se cargan con el número que ya tienen impreso.
- Ejemplo de formato (inventado): la matrícula 2001 hecha en San Isidro es `010` + `2001` = `0102001`.
- **Búsqueda**: por los 7 dígitos, por los 4 últimos (el correlativo ya ubica la matrícula), por sede (3 dígitos) y por ciudad (2 dígitos).
- El contrato y la ficha llevan solo el número de matrícula con su versión (los números `CTR-` y `FIC-` dejaron de existir).

## Los códigos

| Sede | Departamento | Provincia | Orden | Código de ciudad | **Código de sede** | En la base |
|---|---|---|---|---|---|---|
| Los Olivos | Lima | Lima | 1 | 10 | **110** | Sí |
| Piura | Piura | Piura | 0 | 73 | **073** | Sí |
| Chiclayo | Lambayeque | Chiclayo | 0 | 74 | **074** | Sí |
| Cajamarca | Cajamarca | Cajamarca | 0 | 76 | **076** | Sí |
| Trujillo | La Libertad | Trujillo | 0 | 44 | **044** | Sí |
| San Isidro | Lima | Lima | 0 | 10 | **010** | Sí |
| Huancayo | Junín | Huancayo | 0 | 64 | **064** | Sí |
| Puno | Puno | Puno | 0 | 51 | **051** | Sí |
| Juliaca | Puno | San Román | 1 | 51 | **151** | Sí |
| Arequipa | Arequipa | Arequipa | 0 | 54 | **054** | Sí |
| Cusco Magisterio | Cusco | Cusco | 0 | 84 | **084** | Sí |
| Cusco Marcavalle | Cusco | Cusco | 1 | 84 | **184** | Sí |
| Tacna | Tacna | Tacna | 0 | 52 | **052** | Sí |
| Huaraz | Áncash | Huaraz | 0 | 43 | **043** | Sí |
| Ica | Ica | Ica | 0 | 56 | **056** | Sí |
| Ayacucho | Ayacucho | Huamanga | 0 | 66 | **066** | Sí |
| Ilo | Moquegua | Ilo | 0 | 53 | **053** | **No** (se carga cuando se diga) |

17 sedes, 14 ciudades.

## Notas

- **Ilo** (dictado «Hilo 053») se entendió como Ilo. Se carga con su sede, que todavía no se carga.
- **Puno y Juliaca comparten el código de ciudad `51`** (Puno principal, Juliaca secundaria), aunque son provincias distintas (Puno y San Román). El aviso de la pantalla se basa en el **departamento**: solo avisa si dos sedes de departamentos distintos comparten el código de ciudad.
- **Cusco principal = Magisterio** (orden 0); **Marcavalle** es la secundaria (orden 1).
