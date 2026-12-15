# Calculadora de baremo de FP (08-calculadora-baremo)

- **Fecha del análisis y verificación:** 15 de diciembre de 2026.
- **Curso de referencia:** 2026-2027.
- **Estado:** implementado en la rama `t3/proponer-calculadora-baremo` (fase 1). Este documento recoge el análisis, las fuentes oficiales consultadas, las decisiones tomadas y lo que queda pendiente de verificar o cablear.

---

## 1. Resumen ejecutivo y recomendación

CorteFP ya compara notas de corte con una nota introducida a mano («Mi nota», `FilterBar.tsx`, `CommunityExplorer.tsx`), pero el estudiante no siempre sabe **qué nota de admisión tiene** en su comunidad: Madrid puntúa sobre 28, Cataluña sobre 17 en Grado Superior, La Rioja sobre 70/80/90, Castilla-La Mancha sobre 22, Ceuta y Melilla sobre 22 y Castilla y León sobre 16/26. Sin calcular esa puntuación, «Mi nota» obliga a adivinar una cifra en una escala que no es la del expediente.

**Recomendación:** una calculadora **declarativa, versionada por comunidad/curso/grado y separada de la UI**, con reglas en JSON validadas con Zod, un motor puro y explicación paso a paso. Fase 1 implementada con **7 territorios** (Madrid, Cataluña, Castilla y León, Castilla-La Mancha, La Rioja, Ceuta y Melilla) que cubren todos los baremos autonómicos documentados en el README, más Grado Básico de Madrid y La Rioja. El resto de comunidades queda en estado «pendiente» honesto: en varias (Andalucía, Aragón, Baleares, Galicia, Murcia, Navarra, Comunidad Valenciana...) la admisión se ordena por cupos/prioridades con nota media sobre 10 y **no** es un baremo aditivo; Extremadura suma hasta 19 puntos pese a que el README la incluya en «resto 10».

**Hallazgos que corrigen el README y los metadatos actuales** (detalle en §5):

1. **Castilla-La Mancha:** la convocatoria oficial 2025-2026 y la 2026-2027 fijan **22 puntos** para Grado Medio y Superior (nota media + 12 en CLM o 2 fuera), no 10. Los cortes cargados de GM/GS están a escala 10, así que la calculadora bloquea «usar como nota» en esos dos grados hasta auditar los datos.
2. **Ceuta y Melilla:** los componentes son 5 (año reciente) + 5 (ciudad/empadronamiento) + 2 (vinculación), no «8 + 4».
3. **La Rioja:** los puntos por año son 70/60/50/40 (GM) y 60/50/40/30 (GS), no «hasta 60/70 por año»; el Grado Básico usa un bloque único 80/70/…/10 + nota, no «40 + 30 + 10 + nota».
4. **Madrid:** el máximo de 28 solo se alcanza en ciclos bilingües con C2; sin bilingüe el máximo es 23. El año de titulación puntúa 5/4/2 (no por cada año).
5. **«Resto 10» no es una regla:** las comunidades con cortes sobre 10 usan prioridades sucesivas (cupos, años de finalización, afinidad) y no un baremo de puntos; Extremadura (sin cortes cargados) usa hasta 19 puntos en GM y 19/25 en GS.

**Esfuerzo orientativo** (días-desarrollador, no medidos): fase 0 (motor, esquema, página, pruebas) 4–6 d; fase 1 (7 territorios y sus reglas) 10–14 d; integración y pulido 3–5 d; fase 2 (comunidades de nota media/prioridades) 6–10 d. En este worktree ya están implementadas la fase 0, la fase 1 y la integración mínima descrita en §4.

---

## 2. Estado actual relevante (punto de partida)

- **Datos y escala:** `data/ccaa/*.json` con `admision.escalaMaxima` por registro (`src/types/fp.ts:111-121`), escalas 10/16/17/22/26/28/70/80/90. `CcaaMetadata.escalaHabitual` y `sistemaBaremo` en `src/data/ccaa-metadata.ts:23-26,46-59`; el README (líneas 176–188) resume los baremos, con las imprecisiones de §5.
- **«Mi nota» actual:** estado local en `FilterBar.tsx:48-59` (`FiltrosUI`), slider en `FilterBar.tsx:288-397` y barra fija en `FilterBar.tsx:766-871`. `CommunityExplorer.tsx:94-99` lee `?nota=` y lo limita a la escala del grado; `CommunityExplorer.tsx:266-287` sincroniza los filtros con la URL con `history.replaceState`.
- **Comparación:** `compararNotaConUsuario` en `src/lib/fp-utils.ts:155-223` convierte la nota del usuario a la escala del registro mediante una regla de tres (`notaEnEscala = notaUsuario * escalaMaxima / escalaUsuario`, líneas 194-196). Es una normalización de conveniencia: **no** hace equivalentes dos baremos con méritos distintos. Cualquier integración de la calculadora debe restringirse a la misma comunidad y grado (y, si aplica, mismo ciclo).
- **Escala por grado:** `getEscalaParaGrado` (`fp-utils.ts:294-299`) elige la escala del grado seleccionado cuando el archivo mezcla baremos (Castilla y León, Cataluña, La Rioja, Madrid GB).
- **Persistencia existente:** `CompareProvider.tsx` guarda el comparador en `localStorage` (`cortefp-compare-v1`) con validación ligera en cliente para no meter Zod en el bundle. Ese patrón se ha seguido para `cortefp-mi-nota-v1`.
- **Estado URL:** patrón consolidado en `CommunityExplorer`, `CatalogoCiclos` y `HomeExplorer`; las páginas son SSG y aplican la query tras hidratar.
- **Rendimiento y diseño:** `src/types/fp-base.ts` separa constantes sin Zod del esquema; `DESIGN.md` pide superficies sólidas con filetes hairline, un solo acento, cifras tabulares, sin cápsulas repetidas y sin Motion en páginas estáticas. La calculadora sigue ese lenguaje y no usa Glisse/Motion.
- **Lo que no existía en `main` al analizar:** no hay rutas ni componentes de «¿Dónde me da la nota?» ni de «Mi nota global». La integración se ha dejado preparada mediante contratos de URL y un almacén mínimo (`src/lib/mi-nota.ts`), sin enlazar a rutas inexistentes.

---

## 3. Propuesta funcional

### 3.1 Flujo y pantallas

1. **`/calculadora` (índice):** explica los 3 pasos, lista las comunidades con regla verificada y sus grados disponibles, y muestra «Aún sin calculadora» con el motivo honesto por comunidad y enlace a su portal oficial (`COMUNIDADES_BAREMO_PENDIENTES` en `src/data/baremo-repository.ts`).
2. **`/calculadora/[comunidad]` (SSG por comunidad):** formulario a la izquierda y panel de resultado a la derecha (en escritorio queda `sticky`; en móvil va debajo del formulario).
   - Cabecera: comunidad, grado (ToggleGroup con los grados disponibles), vía de acceso (selector Radix si hay más de una) y resumen del baremo del grado.
   - Campos dinámicos generados desde la regla: nota media (input decimal, acepta coma), año de obtención (selector de año con última opción «20XX o antes»), opciones y multiplicadores. Los enlaces a anexos oficiales (Anexos II, III, IV, XII) aparecen junto a la ayuda cuando la regla los declara.
   - Contador «X de Y campos» y botón «Borrar los datos introducidos».
3. **Panel de resultado:**
   - Puntuación grande `total / escala` con cifras tabulares; si el máximo de la vía es menor que la escala general (p. ej. La Rioja con Título de Técnico, máximo 10 sobre 80), se indica.
   - Desglose paso a paso: cada concepto con su detalle y `+puntos`, la línea de suma (`8,42 + 5,00 + 5,00 + 3,00 = 21,42`) y la equivalencia en el texto del multiplicador (`6,50 × 1,7 = 11,05`).
   - Avisos de la regla y del grado (máximos condicionales, ventana de años móvil, modalidad presencial).
   - Aviso permanente de resultado orientativo, enlace al portal oficial y `<details>` con normativa, versión y fecha de verificación.
   - Acciones: «Ver ciclos con esta nota» (activa «Mi nota» en `/comunidades/<id>?grado=…&nota=…&origen=calculadora`), «Guardar como mi nota» (localStorage `cortefp-mi-nota-v1`), y «¿Dónde me da la nota?» solo si la ruta hermana existe en el árbol (`src/app/donde-me-da-la-nota`).

### 3.2 Formulario por comunidad (fase 1)

| Comunidad | Grados | Campos y particularidades |
| --- | --- | --- |
| Madrid | Básico, Medio, Superior | GM: vía A (ESO/Técnico Básico) o vías B/C; nota media; año (5/4/2); Madrid o empadronamiento (5); Técnico Básico misma familia (3); idioma bilingüe (B2 2 / C1 4 / C2 5). GS: nota; año; Madrid; una sola vinculación de 3 (Técnico GM misma familia, modalidad vinculada o prueba vinculada); idioma. GB: curso de ESO (10/5) y edad/semestre (6…1); sin nota media. |
| Cataluña | Medio, Superior | GM: vía (ESO/Técnico Básico, prueba/curso, Técnico/TS) y nota media; sin puntos extra. GS: vía Bachillerato, Técnico GM, prueba o Técnico Superior; nota media; en las dos primeras, selector «¿es preferente?» que aplica ×1,7 (máx. 17) o ×1 (se queda en la nota, siempre en escala 17). |
| La Rioja | Básico, Medio, Superior | GM: ESO/Técnico Básico (año 70/60/50/40 + nota) o prueba GM 30, prueba GS 20, PAU +25 10, Técnico/TS 0. GS: Bachiller/Técnico (año 60/50/40/30 + nota) o prueba GS 20, PAU +25 10, Técnico Superior 0. GB: perfil único de 80 a 10 (edad, 3.º/2.º ESO, centro en La Rioja u otra CCAA) + nota. |
| Ceuta y Melilla | Medio, Superior | GM vía A: nota + año (5 si 2024-2026; 3 si 2023 o antes) + ciudad/empadronamiento (5) + Técnico Básico misma familia (2); vías B/C sin el punto de Técnico Básico. GS: nota + año + ciudad + vinculación (2: Bachillerato vinculado, Técnico GM misma familia o ninguna). Solo presencial. |
| Castilla-La Mancha | Medio, Superior, Especialización | Nota media + 12 si el título/prueba se obtuvo en CLM o 2 si fuera. En GM/GS, vías de titulación o prueba/curso; en Especialización, titulación de Técnico/TS. |
| Castilla y León | Medio, Superior | GM: ESO, Técnico Básico (con preferencia Anexo II), prueba o Técnico/TS; nota + familia numerosa (2) + ubicación CyL 2 / limítrofe 1 / otra 0 + preferencia GB (2 en Técnico Básico). GS: Bachiller/Técnico (nota + modalidad Anexo III 5 + materia 2 + GM misma opción Anexo IV 5 + familia numerosa 2 + ubicación 2/1/0), prueba o Técnico Superior (máx. 14). Criterios dependientes del ciclo se preguntan con enlace al PDF oficial. |

**Validaciones:** nota numérica entre 0 y 10 (coma o punto, 2 decimales), año entre 1960 y 2026 (sin fechas futuras), opciones cerradas; errores inline con `aria-invalid`/`aria-describedby`; el resultado no se muestra como «ok» hasta que no faltan campos ni hay errores.

**Casos límite:** cambio de grado o de vía conserva solo nota y año (evita arrastrar respuestas con otro significado); campos vacíos muestran lista de lo que falta y suma parcial; opciones que no suman (0 puntos) se muestran igualmente en el desglose; la rama «no escolarizado» de La Rioja GB y el Grado Básico de Castilla y León no se calculan (se remite a la convocatoria); CLM GM/GS no ofrece «Ver ciclos con esta nota» y explica el desajuste de escala; Ceuta/Melilla y la modalidad virtual quedan fuera (solo presencial).

**Móvil/escritorio:** una columna en móvil con campos a 16 px (evita zoom iOS) y botones de 44 px; dos columnas en escritorio con panel de resultado `sticky`. Sin animaciones ni portales pesados.

**Accesibilidad:** `<label htmlFor>` en todos los campos, `aria-live="polite"` en el resultado, `role="status"` al guardar, ayudas y errores enlazados por `aria-describedby`, foco visible, `<details>` nativo para la normativa, enlaces externos con icono `aria-hidden` y texto visible, sin depender solo del color.

**Textos clave:** «Resultado orientativo: la normativa y las convocatorias pueden cambiar en cada curso. La información vinculante es la que publica el portal oficial de tu comunidad.» / «Se guarda solo el resultado y su contexto, no los datos intermedios del formulario.» / «Solo debe compararse con notas de corte de la misma comunidad y grado: cada baremo mide méritos distintos.»

---

## 4. Propuesta técnica (implementada)

### 4.1 Modelo de datos declarativo

`src/types/baremo-base.ts` (sin Zod, seguro para cliente) y `src/types/baremo.ts` (esquema Zod 4 para servidor/scripts). Una regla `data/baremo/<curso>/<comunidad>.json` contiene:

- `id`, `comunidadId`, `curso`, `version`, `estado: "verificado" | "pendiente_verificacion"`, `fechaVerificacion`, `normativa[]` (título, URL, fecha y nota) y `avisos[]`.
- `grados[grado]`: `escalaMaxima`, `resumen`, `avisos[]`, `integracionNota: { permitida, motivo? }` y `vias[]`.
- `vias[]`: `id`, `etiqueta`, `descripcion?` y `componentes[]`. Tipos de componente:
  - `nota` (0–10, decimales),
  - `opcion` (lista cerrada valor → puntos),
  - `antiguedad` (tramos por años transcurridos; se evalúan contra el año de la convocatoria),
  - `multiplicador` (factor sobre un componente `nota` de la misma vía, p. ej. ×1,7),
  - `puntos_fijos` (puntos automáticos de una vía, p. ej. prueba de acceso de La Rioja).

Zod valida en carga que los tramos de antigüedad sean contiguos y abiertos por arriba, que los ids no se repitan, que el multiplicador apunte a una nota existente y que toda regla cite normativa y tenga al menos un grado. `scripts/validate-baremo.ts` (`npm run data:validate:baremo`) hace la misma comprobación en CLI y verifica que carpeta, `comunidadId` y `curso` coincidan.

### 4.2 Motor y capa de datos

- `src/lib/baremo/motor.ts`: `evaluarBaremo(regla, grado, viaId, valores, anioSolicitud)` es una función pura y determinista que devuelve `estado`, `total`, `escalaMaxima`, `maximoVia`, `pasos[]`, `faltan[]`, `errores{}` y `avisos[]`; `validarValorComponente`, `maximoVia`, `opcionesAnio`, `gradoPorDefecto`, `notaEquivalente10` (solo para resúmenes). Redondeo half-up a 2 decimales con epsilon para evitar `12,3249…`.
- `src/lib/baremo/url.ts`: lee y escribe `grado`, `via` y los parámetros de cada componente (`nota`, `anio`, id de opción/multiplicador); constructores `construirUrlComunidadConNota` y `construirUrlDondeMeDaLaNota`.
- `src/data/baremo-repository.ts`: lee `data/baremo/<curso>/<id>.json` con `fs`, valida con Zod y memoriza por proceso (mismo patrón que `repository.ts`). `next.config.ts` incluye `./data/baremo/**/*.json` en `outputFileTracingIncludes`.
- `src/lib/mi-nota.ts`: `guardarMiNota` / `leerMiNota` sobre `localStorage` (`cortefp-mi-nota-v1`) y evento `cortefp:minota`. Guarda solo `{ valor, escala, comunidadId, grado, origen, reglaId, curso, maximoVia, actualizadoEn }`.

### 4.3 Archivos nuevos y tocados

**Nuevos:** `src/types/baremo-base.ts`, `src/types/baremo.ts`, `src/lib/baremo/motor.ts`, `src/lib/baremo/url.ts`, `src/lib/mi-nota.ts`, `src/data/baremo-repository.ts`, `src/components/calculadora/CalculadoraBaremo.tsx`, `src/app/calculadora/page.tsx`, `src/app/calculadora/[comunidad]/page.tsx`, `data/baremo/2026-2027/{madrid,cataluna,la-rioja,ceuta,melilla,castilla-la-mancha,castilla-y-leon}.json`, `scripts/validate-baremo.ts`, `tests/baremo.test.ts`, este documento.

**Tocados (integración mínima):** `src/components/layout/Footer.tsx` (enlace a la calculadora), `src/components/fp/CommunityHeader.tsx` (enlace «Calcular mi baremo en …» en la franja de escala), `src/components/fp/CommunityExplorer.tsx` (origen `calculadora` en la URL y aviso «Nota importada de la calculadora de baremo»), `next.config.ts`, `package.json` (script `data:validate:baremo`).

### 4.4 Estado URL y localStorage

- **URL:** `/calculadora/<comunidad>?grado=superior&via=via-a-b-c&nota=8,42&anio=2026&madrid=si&vinculo=tecnico&bilingue=no`. Se lee tras hidratar y se actualiza con `history.replaceState` (sin navegación), igual que `CommunityExplorer`; valores inválidos caen a grado/vía por defecto. Permite recargar y compartir un cálculo.
- **Privacidad:** el resultado del cálculo es una consecuencia de los campos del formulario; la URL puede contener datos personales académicos (nota, año, familia numerosa, empadronamiento). No se envían a servidor ni a analítica. «Guardar como mi nota» solo persiste el resultado y su contexto, no las respuestas.
- **Integración con «Mi nota»:** al pulsar «Ver ciclos con esta nota» se navega a `/comunidades/<id>?grado=…&nota=<total>&origen=calculadora`. `CommunityExplorer` ya activaba `usarNota` con `?nota=`; se ha añadido `origen=calculadora` para mostrar el aviso y conservarlo mientras no se mueva el slider. La comparación es correcta porque la nota se pasa en la escala nativa del baremo (28, 17, 80…), la misma de los cortes de esa comunidad/grado.
- **Límite consciente:** si se cambiara de comunidad con esa nota, `compararNotaConUsuario` la reescalaría linealmente (p. ej. 21,42/28 → 7,65/10), lo que **no** es una equivalencia real entre baremos. Por eso la integración no propaga la nota entre comunidades y el panel avisa de que solo debe compararse en la misma comunidad y grado. Para CLM GM/GS ni siquiera se ofrece el botón (`integracionNota.permitida: false`).

### 4.5 Rendimiento y presupuesto JS

- `/calculadora` y las 7 fichas `/calculadora/[comunidad]` son SSG (34 páginas estáticas en el build, frente a 26 antes).
- La regla se pasa ya validada como JSON desde el servidor; el cliente solo importa tipos de `baremo-base` (sin Zod, sin `fs`) y el motor puro. Sin Motion ni Glisse en la ruta; solo primitivas Radix ya presentes (Select, ToggleGroup) y `lucide-react`.
- No se cargan las tablas de afinidad de Cataluña ni los Anexos III/IV de Castilla y León: por ahora se resuelven con una pregunta asistida y enlace oficial, lo que mantiene el payload pequeño. Cuando se incorporen tablas conviene hacerlo como JSON de la regla o carga diferida por comunidad.
- **Dependencias nuevas:** ninguna. Zod ya está; no se añade librería de formularios ni de estado.

---

## 5. Datos y fuentes necesarios (verificación oficial, consulta 15/12/2026)

### 5.1 Reglas verificadas para 2026-2027

| Comunidad | Normativa y URL oficial | Regla verificada |
| --- | --- | --- |
| **Madrid** | Instrucciones GM 2026-27 (`https://www.comunidad.madrid/docs/2026-05/instrucciones_admision_cfgm_26_27_sello.pdf`), GS (`.../instrucciones_admision_cfgs_26_27_vf_sello.pdf`), GB (`.../instrucciones_admision_gb_26_27_vf_sello.pdf`), publicadas 22/05/2026; portal actualizado 11/09/2026 (`https://www.comunidad.madrid/educacion/admision-formacion-profesional`). | GM: nota (10) + año 5/4/2 + Madrid/empadronamiento 5 + Técnico Básico misma familia 3 + bilingüe 0/2/4/5 (máx. 28, sin bilingüe 23). GS: nota + año 5/4/2 + Madrid 5 + una vinculación 3 + bilingüe 0/2/4/5 (máx. 28). GB: 3.º ESO 10 / 2.º 5 + edad 6/5/4/3/2/1 (máx. 16). |
| **Cataluña** | Resolució EDF/814/2026, de 19/03/2026 (DOGC 9630, 23/03/2026), normativa en `https://preinscripcio.gencat.cat/ca/estudis/fp-grau-superior/ajuda/normativa/`; criterios actualizados 23/03/2026 (`.../fp-grau-superior/informat/criteris-assignacio/`) y 20/03/2026 (`.../fp-grau-mitja/informat/criteris-assignacio/`). | GM: qualificació mitjana sobre 10, sin multiplicador; vías 80/15/5 % y prioridad de los tres últimos cursos. GS: vía Bachillerato/Técnico: ×1,7 si modalidad o familia preferente (máx. 17); vías prueba (15 %) y Técnico Superior (5 %) sin multiplicador. |
| **Castilla y León** | Orden EDU/602/2022, de 31/05/2022, modificada por Orden EDU/464/2024, de 10/05/2024; Resolución 21/05/2026; criterios y Anexos en `https://www.educa.jcyl.es/fp/es/admision-alumnado-87329/criterios-baremacion/criterios-baremacion-grado-medio-superior`; admisión 2026-27 en `https://www.educa.jcyl.es/fp/es/admision-alumnado-acf5e`. | GM: nota + familia numerosa 2 + preferencia GB 2 (solo Técnico Básico) + CyL 2 / limítrofe 1 (máx. 16; ESO 14; prueba y Técnico 14). GS: nota + modalidad 5 + materia 2 + GM misma opción 5 + familia numerosa 2 + CyL 2 / limítrofe 1 (máx. 26; prueba y TS 14). GB: sin puntos (criterios sucesivos). |
| **Castilla-La Mancha** | Resolución 22/04/2026 (DOCM 29/04/2026; `https://docm.jccm.es/docm/verArchivoHtml.do?ruta=2026%2F04%2F29%2Fhtml%2F2026_3122.html&tipo=rutaDocm`, Anexo III); Resolución 25/05/2026 para cursos de especialización (Anexo I); la Resolución 15/04/2025 (curso 2025-26) ya tenía el mismo Anexo III. | GM/GS y Especialización: nota media + 12 si el título/estudio/prueba se obtuvo en CLM + 2 si fuera (máx. 22). |
| **La Rioja** | Resolución 8/2026 y Resolución 9/2026, de 11/05/2026 (GM y GS 2026/27); tablas oficiales de baremación GM (`https://www.larioja.org/larioja-client/cm/educarioja-fp/images?idMmedia=1622073`) y GB 2026/27 (`https://iesvallecidacos.larioja.edu.es/wp-content/uploads/2026/05/TiposyCriteriosAccesoyBaremoGB.pdf`, copia de centro público; falta enlazar el PDF original del portal). | GM: ESO/Técnico Básico año 70/60/50/40 + nota; prueba GM 30, prueba GS 20, PAU +25 10, Técnico/TS 0 (máx. 80). GS: Bachiller/Técnico año 60/50/40/30 + nota; prueba GS 20, PAU +25 10, TS 0 (máx. 70). GB: perfil 80/70/60/50/40/30/20/10 + nota (máx. 90). |
| **Ceuta y Melilla** | Instrucciones del Ministerio de Educación, FP y Deportes para 2026-2027 (Anexos V, VI y XII; `https://www.educacionfpydeportes.gob.es/dam/jcr:337cb1b6-3477-4db5-b8e0-8ea94930b6a6/instrucciones-admision-fp-26-27.pdf`), publicadas en las páginas oficiales de Ceuta y Melilla. | GM presencial: nota + año (5 si 2024-2026; 3 si 2023 o antes) + ciudad/empadronamiento 5 + Técnico Básico misma familia 2 (vía A, máx. 22; vías B/C máx. 20). GS presencial: nota + año 5/3 + ciudad 5 + vinculación 2 (máx. 22). |

### 5.2 Discrepancias detectadas con el repositorio

- `README.md:183` y `ccaa-metadata.ts:52-53` dicen que Castilla-La Mancha publica GM/GS sobre 10 y solo Especialización sobre 22. **Incorrecto para 2025-26 y 2026-27:** el Anexo III de ambas convocatorias da 22 también en GM/GS. Los cortes de `data/ccaa/castilla-la-mancha.json` de GM/GS (2025-2026) están a escala 10 (máximos 7,75 y 9,44), mientras Especialización 2026-2027 está a escala 22. Hay que auditar los ficheros oficiales de notas de corte 2025-2026 antes de reetiquetar los datos; mientras tanto, la regla bloquea la integración con «Mi nota».
- `README.md:184` y `ccaa-metadata.ts:58-59` describen La Rioja como «hasta 60/70 puntos por año» y el GB como «40 + 30 + 10 + nota». La norma vigente asigna 60/70/50/40 (GS/GM) según año, 60/50/40/30, y un bloque único para GB.
- `README.md:185` y `ccaa-metadata.ts:49` dicen Ceuta/Melilla «hasta 8 por año/residencia + hasta 4 por modalidad o título preferente»; son 5 + 5 + 2.
- `README.md:180` y `ccaa-metadata.ts:51` dicen Madrid «hasta 5 por año de titulación»; son 5/4/2 según mismo año, anterior o dos o más años. El máximo de 28 exige ciclo bilingüe.
- `README.md:186` «Resto 10» mezcla comunidades con ordenación por prioridades y nota media sobre 10 (Andalucía, Aragón, Baleares, Canarias, Cantabria, Comunidad Valenciana, Galicia, Murcia, Navarra) con otras sin cortes cargados que **no** usan escala 10 (Extremadura: GM hasta 19 y GS hasta 19/25). No debe implementarse una regla genérica «resto = 10».
- En Castilla y León existe una versión de baremo para modalidad virtual/adultos con «Residentes en CyL +4» y «No estar en posesión de título superior +2» que no aparece en la página oficial de criterios de presencial (máx. 26); se ha seguido la página oficial y se marca la variante como pendiente de contraste con la Orden consolidada si se amplía a virtual.
- La fecha de referencia de edad del GB de La Rioja aparece como 31/12/2025 en la copia de centro del documento 2026/27; la interfaz evita fijar una fecha dudosa («edad a 31 de diciembre del año de referencia») y se marca pendiente de confirmar en la resolución anual.

### 5.3 Pendiente de recopilar o tabular (ya reflejado en la app)

- Tablas oficiales de **modalidades preferentes de Bachillerato** y **afinidades entre familias** de Cataluña (para sustituir la pregunta «¿es preferente?» por cálculo automático).
- **Anexos III y IV** de Castilla y León (modalidades/materias y opciones de familias por ciclo) y lista oficial de **provincias limítrofes**. Hasta entonces se pregunta con enlace al PDF.
- **Anexo XII** de Ceuta/Melilla (modalidades y materias de Bachillerato vinculadas) para el punto de vinculación.
- **Reglas de fase 2:** Andalucía, Aragón, Baleares, Canarias, Cantabria, Comunidad Valenciana, Galicia, Murcia y Navarra (modelo de prioridades/cupos + nota media sobre 10, una a una); Extremadura (baremo propio con puntos por año, +1 afinidad, +6 opción preferente en cupo 2); Asturias y País Vasco (sin cortes públicos; baremo con residencia/prioridades pendiente de verificar la convocatoria 2026-2027). En el índice se explica el motivo de cada una.

---

## 6. Matriz comunidad × viabilidad y esfuerzo

Viabilidad: **A** = normativa 2026-2027 verificada, fórmula estable y datos de corte alineados; **B** = fórmula verificada pero requiere tablas por ciclo o hay desajuste de datos; **C** = ordenación por prioridades sin puntos o normativa/datos pendientes. Esfuerzo orientativo por comunidad (regla + formulario + pruebas): S ≤ 1 d, M 1,5–3 d, G 4–6 d.

| Comunidad | Escala 2026-27 (GM/GS/GB/CE) | Viabilidad | Fase | Esfuerzo | Motivo / qué falta |
| --- | --- | --- | --- | --- | --- |
| Madrid | 28 (23 sin bilingüe) / 28 / 16 / — | A | 1 (hecha) | M | Bilingüe, GB y vías A/B/C; tablas de vinculación se preguntan con enlace |
| Cataluña | 10 / 17 (o 10 sin afinidad) / — / — | A/B | 1 (hecha) | M | Falta tabular tablas de modalidades preferentes y afinidades para automatizar el ×1,7 |
| La Rioja | 80 / 70 / 90 / — | A | 1 (hecha) | M | 3 grados y muchas vías; falta PDF original del GB en larioja.org y confirmar fecha de edad |
| Ceuta y Melilla | 22 / 22 / — / — | A | 1 (hecha) | S–M | Misma regla para dos territorios; solo presencial; falta Anexo XII tabulado |
| Castilla-La Mancha | 22 / 22 / — / 22 | B | 1 (hecha) | M | Motor S–M; auditoría de datos de corte GM/GS (escala 10 en repo frente a 22 oficial) |
| Castilla y León | 16 / 26 / — / — | B | 1 (hecha) | M–G | Coeficientes verificados; faltan Anexos II/III/IV y provincias limítrofes tabulados; GB sin baremo numérico |
| Andalucía | 10 / 10 / — / — | C | 2 | S–M | Cupos y prioridades (Orden 10/07/2024) + nota media; no suma puntos |
| Aragón | 10 / 10 / 10 / — | C | 2 | S–M | Orden ECU/794/2026: ordenación sucesiva (expediente, año, sorteo); GB por verificar |
| Illes Balears | 10 / 10 / — / — | C | 2 | S–M | Resolución 2026-27: vías y prioridades + nota media; GB sin verificar |
| Canarias | 10 / 10 / — / — | C | 2 | M | Resolución 13/02/2026: cupos, prioridades y anexos de modalidades/materias; falta modelar |
| Cantabria | 10 / 10 / — / — | C | 2 | S–M | Resolución 25/03/2026: cupos y nota media; falta modelar prioridades |
| Comunidad Valenciana | 10 / 10 / — / — | C | 2 | M | Orden 10/2024 y Resolución 23/04/2026: cupos y prioridades; GB por edad |
| Galicia | 10 / 10 / — / — | C | 2 | M | Orden 15/06/2016 e instrucciones 2026-27: grupos, prioridades y desempates |
| Región de Murcia | 10 / 10 / — / — | C | 2 | M–G | Instrucciones 11/05/2026: anexos V-A/V-B con muchos subgrupos |
| Navarra | 10 / 10 / — / — | C | 2 | M | Orden Foral 40/2024: dígitos de prioridad + nota (no se suman); modalidad virtual aparte |
| Extremadura | 19 (GM) / 19 o 25 (GS) / — / — | C | 2–3 | M | DOE 29/05/2026: +9/8/7 por año, +1/+0,5 afinidad, +6 opción preferente; sin cortes en repo |
| Asturias | Sin cortes públicos; baremo propio | C | 3 | M–G | Resolución 22/05/2026 y baremo con residencia/prioridades; sin listado público de cortes |
| País Vasco | Sin cortes públicos; prioridades + expediente | C | 3 | M–G | Orden 16/04/2026; prioridades por modalidad/afinidad; sin listado público de cortes |

**Resumen de esfuerzo por fases (orientativo):**

| Fase | Contenido | Esfuerzo |
| --- | --- | --- |
| 0 | Esquema, motor, repositorio, URL, página, integración mínima, pruebas | 4–6 d (hecho) |
| 1 | 7 territorios, reglas verificadas y formularios | 10–14 d (hecho; quedan tablas §5.3) |
| 2 | Integración con «Mi nota global» y «¿Dónde me da la nota?» cuando existan; banner y URLs ya preparados | 2–4 d |
| 3 | Comunidades de prioridades/nota media (9) y Extremadura; auditoría datos CLM | 7–12 d |
| 4 | Asturias y País Vasco si se consigue normativa y datos verificables; tablas automáticas Cataluña/CyL/Ceuta-Melilla | 4–7 d |
| Mantenimiento anual | Revisar convocatorias (jun–sep), actualizar año de referencia, ventanas de años, coeficientes, normativa y fixtures | 0,5 d por comunidad + 1 d de cierre; ~4–6 d solo fase 1 |

---

## 7. Riesgos y mitigaciones

- **Precisión orientativa:** una nota de corte no es un requisito fijo; depende de oferta y demanda. Mitigación: aviso permanente, enlace a la convocatoria oficial y a la normativa versionada; no se muestra una nota de corte calculada.
- **Normativa cambiante:** cada regla tiene `curso`, `version`, `fechaVerificacion` y fuentes; la ventana de años de Ceuta/Melilla y los años de La Rioja/Madrid se evalúan contra el año de la convocatoria (`anioSolicitudDeCurso`), no contra el año del sistema. Al cambiar de curso basta añadir `data/baremo/<nuevo-curso>/` y actualizar `CURSO_BAREMO_ACTUAL`/el curso por defecto.
- **Escalas autonómicas y comparación engañosa:** el riesgo principal es reutilizar una nota de 28 en una comunidad de 10 (o al revés). Mitigación: la acción «Ver ciclos con esta nota» solo navega a la misma comunidad y grado; CLM GM/GS está bloqueada; aviso explícito en el panel; no se propaga la nota a otras comunidades.
- **Datos de corte incoherentes (CLM):** riesgo de comparar 19,10/22 con cortes de 10. Mitigación: `integracionNota.permitida: false` y motivo visible; tarea de auditoría en §5.3.
- **Privacidad:** la URL refleja el cálculo (nota, año, circunstancias) y puede quedar en el historial; localStorage guarda solo resultado/contexto. Mitigación: no hay envío a servidor ni analítica; botón «Borrar los datos introducidos»; texto explicativo en la ficha; no se piden nombres, DNI ni datos de contacto. Decisión abierta: si se quiere URL no compartible, habría que pasar el estado a `sessionStorage` y dejar la URL solo con comunidad/grado.
- **Tablas pendientes (Cataluña, CyL, Ceuta/Melilla):** riesgo de que el estudiante responda mal a «¿es preferente?» y obtenga una puntuación incorrecta. Mitigación: la pregunta lleva enlace al anexo oficial, el aviso lo indica y se marca como pendiente de automatizar; los tests cubren ambos resultados.
- **Accesibilidad:** controles Radix con etiquetas, `aria-live` y foco visible; no se ha pasado una auditoría axe ni prueba con lector de pantalla en este entorno (sin navegador); queda como verificación manual antes de publicar.
- **Rendimiento:** reglas pequeñas y sin Zod en cliente; si se añaden tablas grandes (CyL/Cataluña) habrá que vigilar el peso del payload de `/calculadora/[comunidad]` o cargarlas bajo demanda.

---

## 8. Criterios de aceptación y pruebas

**Criterios de aceptación de la fase 1 (cumplidos en el worktree):**

1. `/calculadora` lista 7 comunidades verificadas y explica las pendientes con enlace oficial.
2. `/calculadora/[comunidad]` es estática, tiene metadatos y canonical, y funciona sin JS para el HTML inicial (el cálculo es cliente).
3. Cada regla valida con Zod, cita normativa con URL https, fecha de verificación y versión; `npm run data:validate:baremo` devuelve 7/7.
4. El resultado muestra total, escala, máximo de la vía, desglose por concepto y suma; nunca supera la escala máxima.
5. Los campos vacíos muestran lo que falta y no una puntuación falsa; las notas fuera de 0–10 y años futuros muestran error accesible.
6. «Ver ciclos con esta nota» lleva a la comunidad y grado con `nota` y `origen=calculadora`; el explorador activa «Mi nota» y muestra el aviso; CLM GM/GS no ofrece el botón y explica por qué.
7. «Guardar como mi nota» escribe `cortefp-mi-nota-v1` y muestra confirmación `role="status"`.
8. Un enlace a `/donde-me-da-la-nota` solo se renderiza si la ruta existe en el árbol (evita 404 antes de la integración hermana).
9. Sin dependencias nuevas y sin Zod/Motion/Glisse en la ruta.

**Pruebas automatizadas (`tests/baremo.test.ts`, 33 casos nuevos; 69 en total):**

- Esquema y carga de los 7 JSON; rechazo de reglas sin normativa/grados o con `comunidadId` incoherente; estados solo `verificado`.
- Casos numéricos derivados de los anexos oficiales (no hay ejemplos resueltos publicados en las fuentes consultadas; se construyen aplicando literalmente los coeficientes):
  - Madrid: 8,42 + 5 + 5 + 3 + 0 = 21,42; con C2 26,42; máximo 28; año 5/4/2; GS 8 + 4 + 0 + 3 + 2 = 17; GB 14, 11 y 16.
  - Cataluña: 6,50 × 1,7 = 11,05; 6,50 × 1 = 6,50; 7,25 × 1,7 = 12,33; máximo 17; vías de prueba sin multiplicador.
  - La Rioja: GM 78/68/58/48, prueba GM 37,5, prueba GS 27,5, PAU 17,5, Técnico 8 (máx. 10, y aviso); GS 68/58/48/38, prueba GS 27, Técnico Superior 8,5; GB 88,5, 18,5 y 90.
  - Ceuta y Melilla: GM 19,5 / 17,5 / 10,5; vía B/C 17,5 (máx. 20); GS 20 y 11.
  - CLM: 19,10 y 9,10 en GM/GS; 20,25 y 10,25 en Especialización; bloqueo de integración en GM/GS.
  - CyL: GM 12, 14, 16 y 9; GS 23,25, 8,25, 26, prueba 11 (máx. 14), TS 8,5; GB no aplicable.
- Motor: estados incompletos, lista de faltantes, errores de nota/año, coma decimal y redondeo, tope de escala, máximos de vía, tramos de antigüedad, opciones de año.
- URL: round-trip de query, valores inválidos, URLs de comunidad y de «¿Dónde me da la nota?».

**Verificación ejecutada:**

- `npm run typecheck`: correcto.
- `npm run lint`: correcto (0 errores, 0 avisos).
- `npm test`: 69/69 (2 archivos).
- `npm run data:validate:baremo`: 7/7 reglas válidas.
- `npm run build`: correcto; 34 páginas estáticas, incluidas `/calculadora` y las 7 `/calculadora/[comunidad]`.
- Nota: el junction de `node_modules` al checkout principal no lo resuelve Turbopack («Could not find the Next.js package»), así que se instaló con `npm ci` en el worktree. No se tocó el checkout principal.

**Pruebas manuales recomendadas antes de publicar:** recorrer un caso por comunidad en móvil y escritorio; comprobar foco y orden de tabulación; leer el resultado con lector de pantalla; verificar que «Ver ciclos con esta nota» activa el slider en la escala correcta en Madrid, Cataluña, La Rioja, Ceuta, Melilla y CyL.

---

## 9. Decisiones abiertas y alternativas descartadas

1. **Regla genérica «resto = 10»:** descartada. Es engañosa: en la mayoría de esas comunidades la nota es solo la nota media y la plaza se decide antes por cupo/prioridades; Extremadura ni siquiera usa escala 10. Se modelarán una a una en fase 2/3.
2. **Calcular CLM GM/GS sobre 10 como hacen los datos actuales:** descartado. La normativa vigente dice 22; falsear la regla para cuadrar con datos sin auditar ocultaría un error de datos. Se bloquea la integración y se documenta la auditoría.
3. **Incrustar tablas de afinidad de Cataluña y anexos de CyL ya:** pospuesto. No se han podido extraer con garantías en esta iteración; se pregunta con enlace oficial y se marca pendiente. Es preferible a inventar o transcribir mal tablas extensas.
4. **«Mi nota global» como un único valor reutilizable entre comunidades:** descartado en su forma ingenua. Los baremos miden méritos distintos; un 21,42/28 de Madrid no equivale a 7,65/10 en Cataluña. Si «Mi nota global» guarda un valor, debe llevar comunidad, grado y escala, y la calculadora solo lo rellena para su ámbito. El almacén `cortefp-mi-nota-v1` ya incluye ese contexto.
5. **URL solo con comunidad/grado o estado solo en memoria:** se optó por reflejar todos los campos en la URL (patrón del proyecto, recarga y enlace compartible), aceptando el trade-off de privacidad documentado en §7. Alternativa futura: `sessionStorage` + URL mínima.
6. **Añadir la calculadora a la navbar superior:** pospuesto. La navbar tiene dos enlaces y ancho ajustado en móvil; se enlaza desde pie, desde la franja de baremo de cada comunidad y desde el resultado. Se puede añadir cuando se integre con la navegación de las demás mejoras.
7. **Librería de formularios (react-hook-form) o de reglas:** descartada; un formulario de 2–7 campos dinámicos no la justifica y el presupuesto JS manda.
8. **Qué hacer con la variante virtual de Ceuta/Melilla, Madrid y CyL:** fuera de la fase 1; solo presencial. Se indica en los avisos de cada regla.

---

## 10. Cableado pendiente con otras mejoras

- **«Mi nota global»:** `src/lib/mi-nota.ts` escribe `cortefp-mi-nota-v1` y emite `cortefp:minota` con `{ valor, escala, comunidadId, grado, origen, reglaId, curso, maximoVia, actualizadoEn }`. Si la mejora hermana crea un `Provider` propio, debe leer esta clave o mapearla, y decidir cómo muestra una nota cuyo ámbito sea otra comunidad/grado (no reescalar sin avisar). La calculadora no depende de ese provider para funcionar.
- **«¿Dónde me da la nota?»:** `construirUrlDondeMeDaLaNota` genera `/donde-me-da-la-nota?comunidad=…&grado=…&nota=…&escala=…&regla=…&curso=…&origen=calculadora`. El botón aparece automáticamente cuando exista `src/app/donde-me-da-la-nota` (hoy no existe). La página destino debe leer `comunidad`, `grado`, `nota` y `escala` y no reinterpretar la nota en otra escala.
- **Explorador:** ya acepta `?nota=` y ahora `?origen=calculadora`; muestra «Nota importada de la calculadora de baremo». Si «Mi nota global» cambia el formato del parámetro `nota`, mantener la compatibilidad con el valor numérico.

---

## 11. Fuentes consultadas (fecha de consulta: 15/12/2026)

- Madrid: `https://www.comunidad.madrid/educacion/admision-formacion-profesional` (actualizada 11/09/2026); instrucciones 2026-27 GM, GS y GB enlazadas arriba; Anexo II-C bilingüe en las instrucciones de GS.
- Cataluña: `https://preinscripcio.gencat.cat/ca/estudis/fp-grau-superior/ajuda/normativa/`; `https://preinscripcio.gencat.cat/ca/estudis/fp-grau-superior/informat/criteris-assignacio/` (actualizado 23/03/2026); `https://preinscripcio.gencat.cat/ca/estudis/fp-grau-mitja/informat/criteris-assignacio/` (actualizado 20/03/2026).
- Castilla y León: `https://www.educa.jcyl.es/fp/es/admision-alumnado-87329/criterios-baremacion/criterios-baremacion-grado-medio-superior`; `https://www.educa.jcyl.es/fp/es/admision-alumnado-acf5e`; PDFs de modalidades, preferencias desde GB y desde GM enlazados en la página oficial.
- Castilla-La Mancha: `https://docm.jccm.es/docm/verArchivoHtml.do?ruta=2026%2F04%2F29%2Fhtml%2F2026_3122.html&tipo=rutaDocm`; `https://educacion.castillalamancha.es/fp/preguntas-frecuentes-ciclos-formativos-de-grado-basico-grado-medio-y-grado-superior`; Resolución 25/05/2026 de cursos de especialización; Resolución 15/04/2025 (2025-26).
- La Rioja: `https://www.larioja.org/larioja-client/cm/educarioja-fp/tkContent?idContent=1547185&locale=es`; `https://www.larioja.org/educarioja-fp/es/grado-superior/acceso-ciclos-grado-superior/admision-grado-superior`; `https://www.larioja.org/larioja-client/cm/educarioja-fp/images?idMmedia=1622073`; `https://iesvallecidacos.larioja.edu.es/wp-content/uploads/2026/05/TiposyCriteriosAccesoyBaremoGB.pdf`.
- Ceuta y Melilla: `https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/ceuta/formacionprofesional/admision-fp.html`; `https://www.educacionfpydeportes.gob.es/contenidos/ba/ceuta-melilla/melilla/portada/formacion-profesional/admision-alumnos-fp.html`; instrucciones 2026-27 en `https://www.educacionfpydeportes.gob.es/dam/jcr:337cb1b6-3477-4db5-b8e0-8ea94930b6a6/instrucciones-admision-fp-26-27.pdf`.
- Resto (contraste de fase 2/3): Orden de 10/07/2024 y Resolución de escolarización 2026-27 de Andalucía; Orden ECU/794/2026 de Aragón; Resolución 2026-27 de Illes Balears (BOIB); Resolución 13/02/2026 de Canarias (BOC 26/02/2026); Resolución 25/03/2026 de Cantabria; Orden 10/2024 y Resolución 23/04/2026 de Comunidad Valenciana; Orden de 15/06/2016 e instrucciones 2026-27 de Galicia; instrucciones de 11/05/2026 de Murcia (BORM 16/05/2026); Orden Foral 40/2024 y explicación del baremo de Navarra; DOE 29/05/2026 de Extremadura; Orden de 27/04/2026 y Resolución de 22/05/2026 de Asturias; Orden de 16/04/2026 de País Vasco. Estas fuentes se han usado solo para clasificar viabilidad y esfuerzo; no se han implementado sus reglas.
