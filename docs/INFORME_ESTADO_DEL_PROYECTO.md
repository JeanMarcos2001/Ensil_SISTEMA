# Informe de estado del proyecto — Sistema ENSIL

**Fecha:** 2026-12-14 · **Versión revisada:** `main`, commit `33f3963` · **No se cambió ningún archivo de código.**

---

## 1. Resumen

- **El sistema está construido y publicado** en `ensil-sistema.vercel.app`. Todas las pantallas del menú funcionan con la base de datos, salvo dos que todavía no existen (Preferencias y Ayuda).
- **Todavía no está listo para datos reales.** Casi todo lo cargado es de prueba, no hay respaldos (plan gratis) y varias funciones nunca se usaron con cuentas reales.
- **Lo siguiente que recomiendo:** probar con las cuentas reales lo que tiene cero registros (transferencias, requerimientos, cronogramas, actividades y recordatorios). Es lo más barato y puede cambiar lo que venga después.

### En qué fase del plan de lanzamiento estamos

| Fase ([`PLAN_LANZAMIENTO.md`](PLAN_LANZAMIENTO.md)) | Estado |
|---|---|
| 0. Seguridad pendiente (contraseñas y claves expuestas) | ⬜ Sin hacer (es del usuario) |
| 1. Servicios de producción (planes, dominio, entorno de pruebas) | ⬜ Sin hacer |
| 2. Datos reales | 🟡 Parcial: empresas, sedes, almacén y códigos de sede cargados |
| 3. Todo el sistema en la base | ✅ Hecha |
| 4. Legal y facturación | ⬜ Solo decidido que la facturación va fuera del sistema en la primera versión |
| 5. Archivos y mensajes automáticos | ⬜ Sin hacer |
| 6. Calidad y pruebas | 🟡 Pruebas de reglas en verde; faltan las pruebas con personas |
| 7 a 9. Piloto, olas y después | ⬜ Sin empezar |

---

## 2. Cómo se hizo la revisión

- **Documentos:** `CLAUDE.md`, reglas de negocio, pendientes, plan de lanzamiento, planes por lote, plan de roles, revisión inicial, informe de conexiones, guías y diagramas. **No existen documentos de «Sprint»:** el proyecto se organizó en «lotes» y «tandas».
- **Código:** verificación de tipos, compilación y los 59 scripts de reglas (3 547 casos): **todo en verde**.
- **Base de datos:** solo lectura. 69 tablas, todas con seguridad por filas; recuento de filas; avisos de seguridad de Supabase; la función de usuarios activa (versión 6).
- **Límite de esta revisión:** no recorrí las pantallas del sistema real, porque requiere contraseña. Las pruebas de pantalla anteriores se hicieron con datos de mentira.

---

## 3. Estado actual en cifras

| Qué | Cantidad |
|---|---|
| Cambios subidos (commits) | 44, entre el 6 de octubre y el 30 de noviembre |
| Migraciones de base | 37 |
| Tablas | 69, todas con seguridad por filas |
| Funciones asignables a un rol | 192 (3 reservadas), en 54 funcionalidades |
| Scripts de verificación | 59, con 3 547 casos |
| Cuentas y roles | 5 cuentas y 7 roles |
| Paquete principal que descarga el navegador | 2,3 MB (587 kB comprimido) |

---

## 4. Estado por módulo del menú

«Registros reales» cuenta lo que hay hoy en la base. Que haya registros no significa que la función esté probada a fondo.

| Módulo | Pantallas | Construido | Registros en la base |
|---|---|---|---|
| Dashboard | Resumen general | ✅ | No guarda nada |
| Operación | Matrículas, Planes y cartera, Pagos, Verificación, Caja, Caja chica | ✅ | 6 matrículas, 11 pagos, 2 cierres. Sin notas de crédito ni recordatorios |
| Logística | Catálogo, Stock, Envíos, Transferencias, Recepciones, Kardex, Ajustes | ✅ | 10 artículos, 3 envíos. **0 transferencias y 0 requerimientos** |
| Psicopedagogía | Programación, Historial, Cronogramas, Recordatorios | ✅ | 2 asesorías. **0 cronogramas, actividades y recordatorios** |
| Personas | Alumnos, Titulares, Personal, Contratos, Asignaciones, Planilla | ✅ (planilla solo informativa) | 6 alumnos, 4 fichas, 1 contrato, 1 planilla |
| Oferta comercial | Programas, Niveles, Tipos de pago, Tarifarios, Promociones, Recetas | ✅ | Cargado con precios de prueba |
| Organización | Empresas, Filiales, Almacenes, Roles, Permisos, Usuarios | ✅ | 6 empresas y 16 sedes reales, 1 almacén |
| Reportes | Los 7 reportes | ✅ | Se calculan al momento |
| Sistema | Auditoría, Solicitudes, Cierres, Reaperturas | ✅ | 1 solicitud |
| Sistema | Preferencias, Ayuda | ⬜ «Vista en construcción» | — |

**Una buena señal:** la primera matrícula con el número nuevo salió bien (`0740001`, Chiclayo, 30 de noviembre).

---

## 5. Lo que se hizo, por etapas

| Fechas | Qué se construyó |
|---|---|
| 6 a 10 de octubre | Base del proyecto (todo en memoria), tarifarios, promociones, catálogo, asistente de matrícula y primera revisión |
| 16 a 23 de octubre | Psicopedagogía con calendario, pagos, ciclo de la matrícula (caída, corrección, reversas), reglas de cobranza y verificación |
| 26 a 31 de octubre | Personal con usuarios y planilla, reportes, limpieza del modelo de datos, registro único de funciones |
| 2 y 3 de noviembre | Avisos dirigidos, permisos en cada acción, constructor de roles, pruebas por rol |
| 5 a 7 de noviembre | Base en Supabase: inicio de sesión, empresas y sedes reales, personal, contratos, catálogo y artículos |
| 9 y 10 de noviembre | Stock, envíos, titulares y alumnos, matrículas y dinero en la base |
| 12 y 13 de noviembre | Kits, cierres de caja, caja chica, solicitudes, códigos asignados por la base, cobranza, agenda |
| 14 a 18 de noviembre | Cronogramas, recordatorios, avisos de la campana, recepción y creación de envíos |
| 19 a 21 de noviembre | Tablero de envíos en vivo, requerimientos, transferencias entre sedes, limpieza de avisos |
| 23 a 30 de noviembre | Número de matrícula nuevo, gimnasias del material, confirmación al cerrar el asistente |

---

## 6. Lo que se dio por terminado y después se corrigió

### 6.1 Fallos

| Qué se daba por hecho | Qué fallaba | Cómo quedó | Fecha |
|---|---|---|---|
| Transferencias y envíos | Restaban el stock dos veces | Sale una sola vez, al despachar | 10 oct |
| Stock y kardex | El stock podía quedar negativo y el kardex se duplicaba | No se permite saldo negativo | 10 oct |
| Asistente de matrícula | No guardaba programa, nivel ni sede (no se podía verificar) y el precio se escribía a mano | Usa el catálogo y guarda todo | 10 oct |
| Pagos, Caja chica, Contratos, Asignaciones, Programación | Eran maquetas o no guardaban | Guardan de verdad | 17 a 23 oct |
| 26 opciones de los menús de cada fila | No hacían nada | Todas tienen función | 22 y 23 oct |
| Refinanciar una cuota | Duplicaba el saldo del plan | Pasa el saldo a una cuota nueva | 23 oct |
| Permisos | Se guardaban, pero ninguna pantalla los aplicaba | Cada acción pide su función | 2 nov |
| Códigos de pagos, contratos y personal | Dos sedes podían repetirlos | Los asigna la base | 13 nov |
| Responsables de asesorías | La lista salía vacía para el Administrador de sede | La base entrega la lista sin abrir las fichas | 18 nov |
| Avisos de la campana | No llegaban a otra cuenta | Se guardan en la base | 18 nov |
| Recepción de envíos | Se podía recibir antes de la fecha de llegada | Se bloquea; en transferencias se permite con motivo | 18 y 21 nov |
| Crear envío con la cuenta de Logística | Decía que nadie recibía en Chiclayo, y sí había | La base responde quién puede recibir | 18 nov |
| Caja cerrada | Una petición armada por fuera de la pantalla podía saltarse el bloqueo | La base la rechaza | 21 nov |
| Asistente de matrícula | Un clic afuera borraba lo escrito | Pregunta antes de cerrar | 30 nov |

### 6.2 Decisiones que cambiaron

| Antes | Ahora | Fecha |
|---|---|---|
| El almacén era la sede Los Olivos | Almacén central aparte | 5 nov |
| Cambio de usuario con PIN | Correo y contraseña; el PIN se retiró | 5 nov |
| Dos listas de roles (asignación y usuario) | Un solo rol, en Usuarios | 6 nov |
| La empresa del contrato salía de la sede | Se elige libremente | 7 nov |
| La planilla se marcaba «Pagada» | Planilla informativa: el sistema no paga | 3 a 7 nov |
| «Paquete» | «Kit», con composición obligatoria | 11 nov |
| Transferencias con aprobación, pasando por el almacén | De sede a sede, sin aprobación | 21 nov |
| Mensajería de ejemplo | Se retiró | 21 nov |
| Matrícula `MAT-año-número` | Código de sede + número correlativo nacional | 24 nov |
| Contador de gimnasias por sesión | Tres casillas | 30 nov |

### 6.3 Errores míos que hubo que corregir

- **7 de noviembre:** la agenda mezcló contratos reales con personal de ejemplo. Corregido el mismo día.
- **23 de noviembre:** calculé el tamaño de la agenda tomando 100 a 150 asesorías al mes. Eran solo las primeras asesorías; la cifra real es mucho mayor.
- **Hasta hoy:** varios documentos decían «falta aplicar» o «falta subir» cuando ya estaba hecho. Corregido en esta revisión.

---

## 7. Lo que falta, en orden

### Primero: probar con cuentas reales
| Qué | Con quién |
|---|---|
| Transferencias entre sedes (también recibir antes de la fecha) | Dos cuentas de sede y Logística |
| Requerimientos de las sedes y mensajes anclados | Carla y Levi |
| Cronogramas, actividades y recordatorios de Psicopedagogía | Cuenta de sede, Julieta y Luli |
| Contrato y ficha impresos, cobro, verificación, cierre de caja y caja chica | Cuenta de sede |
| Envíos en vivo con dos cuentas | Levi y Carla |

### Segundo: cuentas y seguridad
- Cambiar las contraseñas y claves que quedaron expuestas (Fase 0 del plan).
- Crear una **segunda cuenta de Superusuario** de respaldo.
- Crear cuentas de **Administración general** y **Contabilidad**: hoy solo el Superusuario puede aprobar solicitudes.
- Quitar el rol de prueba «Prueba01».

### Tercero: datos reales
- Marcar [`DATOS_REALES_Y_DE_PRUEBA.md`](DATOS_REALES_Y_DE_PRUEBA.md). Con eso se arma el borrado de lo de prueba (todavía no existe).
- **Antes de cargar matrículas reales:** borrar las de prueba y fijar el primer número del sistema (hoy vale 1, y la de prueba ya usó el 1).
- Precios y tarifarios reales, inventario contado, personal y cuentas, matrículas activas en papel.
- Precio de venta de «KIDS I - Lectura Integral» y del kit de bienvenida.
- Sede Ilo y razón social exacta de las 4 empresas nuevas.

### Cuarto: servicios, antes del primer dato real
- **Supabase Pro** (respaldos diarios) y probar una restauración.
- Vercel Pro, dominio propio y un proyecto de pruebas separado.
- Verificación automática en cada subida y protección de la rama `main`.
- Protección de contraseñas filtradas, cabeceras de seguridad y limitar quién puede llamar a la función de usuarios.

### Quinto: legal
- Revisión legal del contrato y la ficha.
- Datos de menores: política de privacidad y consentimiento del apoderado.

### Sexto: mejoras de construcción
| Mejora | Por qué |
|---|---|
| La agenda se lee por fechas (Lote 12) | Hoy se lee entera al iniciar sesión; con 16 sedes serían cientos de miles de filas por año |
| Reglas de Personal también en la base | Vacaciones y cese con agenda solo las comprueba el navegador |
| Selector de sede en todas las pantallas | No filtra Planes, Pagos, Verificación ni Personas |
| Registro de cambios de roles, cuentas, sedes y fichas | Hoy no queda quién los cambió |
| Hora de Lima en la pantalla | La pantalla usa la hora de la computadora |
| Guardar los archivos adjuntos | Hoy solo se guarda el nombre |
| Envío de WhatsApp y correo | Hoy se prepara el texto y se envía a mano |
| Aligerar lo que descarga el navegador | 2,3 MB; el 7 de octubre eran 1,1 MB |
| Preferencias y Ayuda | Dicen «Vista en construcción» |
| Manual por rol y capacitación | Antes del piloto |

### Detalles de código que vi y no toqué
- Restos de la plantilla original sin uso: `mockData.ts`, `api.ts`, `useSupabaseQuery.ts`, los paquetes `express`, `@google/genai`, `dotenv`, `framer-motion` y `@supabase/server`, una clave de Gemini en `vite.config.ts` y el nombre `react-example`. No hay `README.md`.
- El diálogo «Eliminar Empresa» dice que borra «todos los datos asociados», pero el sistema en realidad no deja borrar una empresa con sedes, almacenes o contratos.

---

## 8. Documentos actualizados en esta revisión

| Documento | Qué se hizo |
|---|---|
| `CLAUDE.md` | Se corrigieron frases desfasadas (lo que «seguía en memoria», las reglas de kits «sin aplicar») |
| `PLAN_LANZAMIENTO.md` | Estado de hoy y casillas al día |
| `PENDIENTES_SISTEMA.md` | Nuevo «Estado actual» y tanda 68 |
| Planes de los lotes 8, 9 y 10 y plan de roles | Estado de cada entrega |
| `REGLAS_DE_NEGOCIO.md` | Nota de lectura y tres frases desfasadas |
| `DATOS_REALES_Y_DE_PRUEBA.md` | Cifras de hoy |
| Revisión inicial, informe de conexiones, prompts de video, plantilla de Supabase y diagramas | Marcados como históricos o desactualizados |

Los documentos generados desde el código (catálogo de funciones, pruebas por rol y datos de sedes) ya estaban al día.
