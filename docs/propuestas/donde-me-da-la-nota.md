# «¿Dónde me da la nota?» · Análisis, propuesta e implementación

> Estado: **propuesta implementada en el worktree** (rama de trabajo, sin commit al redactar este documento).  
> Fecha de análisis: 2026-12-15. No se han consultado fuentes web externas: todos los datos de este documento proceden del propio repositorio (`data/`, `src/`, `README.md`, `DESIGN.md`, `tests/`).

## 1. Resumen ejecutivo y recomendación

«¿Dónde me da la nota?» es una nueva vista estática `/donde-me-da-la-nota` que pide al estudiante su **nota media sobre 10**, su **procedencia académica**, el **grado** que quiere estudiar, una **familia profesional** opcional y las **comunidades** donde estudiaría. Devuelve ciclos agrupados y ordenados según su situación frente al último corte publicado: **verde** (con margen), **naranja** (cerca), **rojo** (por debajo) y **azul** (hubo vacantes). La comparación es siempre orientativa, muestra la escala original y la vía de acceso, y **no compara cupos cuya equivalencia con la procedencia del estudiante no esté verificada**.

Hallazgos clave del repositorio:

- El modelo (`src/types/fp.ts:111-179`) guarda `notaCorte`, `escalaMaxima`, `estado` (`con_corte`, `sin_corte_vacantes`, `por_prioridad`, `sin_datos_publicados`) y `viaAcceso` como texto libre. **No existe** ningún campo que relacione `viaAcceso` con la procedencia académica del estudiante ni que describa la fórmula del baremo.
- Los 23.974 registros actuales son todos `con_corte`; los estados `sin_corte_vacantes`, `por_prioridad` y `sin_datos_publicados` **tienen 0 filas hoy**, aunque el esquema y la UI ya los contemplan. El estado azul (vacantes) se ha implementado y probado con datos sintéticos, listo para cuando lleguen filas reales.
- Cada combinación `(comunidad, grado)` usa **una única escala** en los datos actuales (comprobado: 10, 16, 17, 22, 26, 28, 70, 80, 90), pero la escala no es proporcional entre comunidades: 28 en Madrid, 26 en Castilla y León, 70/80/90 en La Rioja, 22 en Ceuta/Melilla y Castilla-La Mancha (Especialización) o 17 en Cataluña son **baremos aditivos o multiplicativos**, no notas sobre 10 reescaladas.
- La comparación existente `compararNotaConUsuario` (`src/lib/fp-utils.ts:155-223`) convierte proporcionalmente `notaUsuario * escalaMaxima / escalaUsuario` y aplica un margen fijo de ±0,5 en la escala del registro. Eso **no es correcto** para baremos aditivos (un 7,5 sobre 10 no equivale a 21 sobre 28) y hace que ±0,5 sea muy distinto en /10 que en /90.
- Hay 1.982 grupos ciclo×comunidad×grado, 13.959 ofertas centro+ciclo+modalidad+turno y 23.974 filas oferta×vía. El índice compacto real de todo el país ocupa 1.028 KB JSON (166,9 KB gzip / 119,7 KB brotli), viable para una página estática sin endpoint nuevo.

Recomendación: implementar la comparación **en cliente con un índice columnar precalculado en servidor** (mismo patrón que `payload.ts`), con una tabla declarativa de baremos y vías (`src/lib/match-baremos.ts`), evaluación honesta por **rango** cuando el baremo es aditivo/multiplicativo y no se conoce la puntuación exacta, y **comparación exacta** si el estudiante introduce su baremo (o lo aporta la futura calculadora). Los cupos codificados (`Cupo A`, `Cupo 1A`, …) se muestran aparte, sin colorear, como «pendientes de verificar» hasta recopilar su equivalencia oficial.

## 2. Estado actual relevante

- **Tipos y validación**: `src/types/fp.ts:111-179` (Zod de admisión y registro), `src/types/fp-base.ts:29-77` (grados, familias, estados, modalidades, turnos, titularidades). El registro exige `con_corte` con nota numérica y `null` en el resto de estados. `historico` es opcional y no hay datos históricos.
- **Escalas autonómicas**: documentadas en `README.md:176-188` y en `src/data/ccaa-metadata.ts:46-59` (`sistemaBaremo`). Madrid 28 (GM/GS) y 16 (GB) con méritos aditivos; Castilla y León 26/16 aditivo; La Rioja 70/80/90 aditivo; Castilla-La Mancha 10 y 22 (Especialización); Cataluña 17 (GS, multiplicador 1,7 si preferente) y 10 (GM); Ceuta y Melilla 22 aditivo; resto 10.
- **Comparación «Mi nota» actual**: `src/lib/fp-utils.ts:155-223`, usada en `ResultsTable.tsx:236-263`, `DetailSheet.tsx:108` y `CommunityExplorer.tsx:436-438`. El slider vive en `FilterBar.tsx:288-397, 609, 766-797, 829-851`. Solo admite una nota en la escala del grado seleccionado y normaliza proporcionalmente al comparar escalas.
- **Datos**: 16 comunidades con datos (`data/ccaa/*.json`, 23.974 registros, 2.694 centros, 457 códigos de ciclo, 26 familias con datos; «Inteligencia Artificial y Data» no tiene notas). 3 territorios sin listado público (Asturias, Extremadura, País Vasco) con `motivoSinNotas` en `ccaa-metadata.ts`. Reparto por grado: 533 Básico, 10.024 Medio, 13.389 Superior, 28 Especialización. Todos los registros actuales son `con_corte`; 23.865 «Adjudicación publicada» y 109 «Adjudicación definitiva» (La Rioja Básico y CLM Especialización). Cada oferta×vía aparece una sola vez (no hay cursos duplicados en los datos actuales).
- **Vías/cupos**: etiquetas literales en Baleares, Canarias, Cantabria, Ceuta, Galicia, Madrid, Melilla, La Rioja y Parte de Aragón/CLM (`ESO`, `Bachillerato`, `Acceso general`, `Titulación de acceso`), y códigos opacos (`Cupo A`–`D`, `Cupo 1A`–`2D`, `Otros Accesos 1/2`) en Andalucía, Aragón (GM/GS), Castilla-La Mancha (GM/GS), Castilla y León, Cataluña, Comunidad Valenciana, Murcia, Navarra y La Rioja (`Otros Accesos`). Ver `README.md:241`.
- **Catálogo**: `data/catalogo-ciclos.json` (224 ciclos oficiales, 27 familias) y utilidades de emparejamiento en `src/lib/catalogo.ts` (`claveCicloComparacion`, `partesCicloEducaweb`). `CatalogoCiclos.tsx` sirve de patrón para filtros y URL.
- **Payload y rendimiento**: `src/lib/payload.ts` comprime por comunidad (columnar v2 con diccionarios). `repository.ts` cachea por proceso; `prebuild` genera caché del buscador (`scripts/build-search-cache.ts`). Páginas estáticas con estado en URL leído tras hidratar (`CommunityExplorer.tsx:192-210`, `CatalogoCiclos.tsx:84-116`, `UrlParamsObserver.tsx`). JS de cliente sin Zod (`fp-base.ts`).
- **Diseño**: `DESIGN.md` (grises neutros, acento cobalto, semántica verde/ámbar/rojo, sin cápsulas repetidas, filas con divisores, móvil con controles de 44 px, `aria-live`, `prefers-reduced-motion`). Tokens `--success`, `--warning`, `--danger` en `src/app/globals.css:76-84,145-153`; no hay token azul semántico (el acento cobalto existe).
- **Limitaciones a cubrir**: no hay página/ruta de match, ni tabla de baremos, ni equivalencia de vías, ni integración con «Mi lista» o calculadora de baremo (esas funcionalidades no existen aún en el repo; se definen contratos y se documenta el cableado pendiente).

## 3. Propuesta funcional

### 3.1 Entrada y flujo

1. **Formulario** (panel lateral en escritorio, bloque superior en móvil):
   - **Nota media sobre 10** (obligatoria; acepta coma o punto; 0–10; error accesible si no es válida).
   - **Procedencia académica**: ESO, Bachillerato, FP Básico, Técnico de Grado Medio, Técnico Superior, Prueba de acceso, Otros. Por defecto se sugiere Bachillerato si el grado es Superior, ESO si es Medio/Básico y Técnico Superior si es Especialización, pero el usuario puede cambiarla.
   - **Grado que quieres estudiar**: Básico / Medio / Superior / Especialización (selección única).
   - **Familia profesional**: desplegable con «Todas las familias» + las 27 familias oficiales (mismo orden y etiquetas que el catálogo).
   - **Comunidades donde estudiarías**: casillas agrupadas con «Todas con datos» / «Quitar todas»; las 3 sin notas se muestran marcadas y, si se seleccionan, aparecen como bloque informativo con su motivo y enlace oficial. Por defecto están las 16 con datos.
   - **Puntuación exacta de baremo (opcional)**: se despliega solo si hay comunidades seleccionadas con escala > 10; permite introducir la puntuación exacta (p. ej. 21,4 sobre 28) si la persona la conoce o la obtiene de la calculadora. Si se deja vacío se usa un rango.
2. **Cálculo inmediato** en cuanto hay nota válida (sin botón obligatorio; el botón principal es «Ver resultados» en móvil si se quiere desplazar, pero el resultado se actualiza solo).
3. **Resultados**:
   - Resumen con conteo por estado (verde / vacantes / cerca / por debajo) y filtro rápido por estado (`aria-pressed`).
   - Secciones por estado en orden: **Con margen (verde)** → **Hubo vacantes (azul)** → **Cerca (naranja)** → **Por debajo (rojo)**.
   - Cada fila es un **ciclo × comunidad**; muestra nombre, grado, familia, comunidad, rango de corte en su escala original (p. ej. `5,00–9,44 / 10` o `Corte 13,6 / 22`) y el número de centros. Al expandir se listan los centros/vías ordenados de mejor a peor situación, con localidad, provincia, titularidad, modalidad, turno, vía, corte, diferencia explicada y enlace «Ver en la comunidad» (explorador filtrado por grado y ciclo).
   - Los **cupos pendientes de verificar** van en una sección separada, sin color, con aviso explícito de que no se comparan con la nota.
   - Las **comunidades sin listado público** seleccionadas se listan con su motivo y enlace oficial.
   - Paginación progresiva: 20 grupos iniciales y «Mostrar más» (evita renderizar miles de filas).
4. **Persistencia y compartición**: todo el estado relevante viaja en la URL (`nota`, `origen`, `grado`, `familia`, `ccaa`, `baremos`, `estado`); se sincroniza con `history.replaceState` tras hidratar y se escucha `cortefp:urlparams`, igual que el resto de la app. Además se guarda un perfil ligero en `localStorage` (`cortefp-perfil-nota-v1`) que podrá reutilizar «Mi nota global».

### 3.2 Reglas de comparación (escalas, baremos y vías)

**Principio**: nunca se convierte una nota proporcionalmente a otra escala. Se compara **solo dentro de la misma escala** (`escalaMaxima` del registro) calculando la **puntuación del estudiante en el baremo de esa comunidad y grado**:

| Tipo | Comunidades / grado | Puntuación del estudiante |
| --- | --- | --- |
| Directa (escala 10) | Resto | `notaBase` (0–10) |
| Multiplicativa (17) | Cataluña Grado Superior | Rango `[notaBase, min(17, notaBase × 1,7)]` (sin/con preferencia) |
| Aditiva (16, 22, 26, 28, 70, 80, 90) | Madrid, Castilla y León, La Rioja, CLM Especialización, Ceuta y Melilla | Rango `[notaBase, min(escala, notaBase + (escala − 10))]` (sin méritos / con todos los méritos posibles) |
| Puntuación exacta | Cualquiera con escala > 10 | Valor introducido por el estudiante (0–escala) o aportado por la calculadora |

- **Umbral de «cerca»**: 0,5 puntos sobre la escala de referencia de nota media (10). En escalas aditivas/exactas son 0,5 puntos de baremo; en Cataluña GS (×1,7) son `0,5 × 1,7 = 0,85` puntos sobre 17. Es coherente con el «±0,5» actual en /10 y evita que ±0,5 sea trivial en /90.
- **Clasificación exacta** (`d = puntuación − corte`): `d ≥ +umbral` → verde; `−umbral ≤ d < +umbral` → naranja; `d < −umbral` → rojo.
- **Clasificación por rango** (`dMin = min − corte`, `dMax = max − corte`): `dMin ≥ +umbral` → verde (incluso sin méritos superas con margen); `dMax < −umbral` → rojo (ni con todos los méritos); en otro caso → naranja («Cerca»; el detalle explica si depende de méritos o preferencia). Así un 7,5 sobre 10 frente a un corte de 18 sobre 28 no se declara «rojo» falsamente: se indica que el rango es 7,5–25,5 y que depende de los méritos.
- **Estados no numéricos** (cuando existan datos): `sin_corte_vacantes` → azul «Hubo vacantes»; `por_prioridad` y `sin_datos_publicados` → sin color, texto explicativo.
- **Vías**: tabla declarativa `clasificarVia(via)` → orígenes verificados o `pendiente`. Hoy se verifican las etiquetas literales observadas en los datos: `ESO` → ESO; `Bachillerato` → Bachillerato; `Acceso general` (Básico) → ESO; `Titulación de acceso` (CLM Especialización) → Técnico Superior. Cualquier `Cupo …` u `Otros Accesos …` queda como `pendiente`: se muestra en la sección sin colorear y **no** se compara, porque los datos no contienen su significado oficial. Cuando se recopile la equivalencia oficial por comunidad y curso, basta ampliar la tabla en `src/lib/match-baremos.ts`.

### 3.3 Ordenación y agrupación

- Agrupación por `(comunidad, grado, clave normalizada de ciclo)` usando `claveCicloComparacion` (`src/lib/catalogo.ts:46-51`), para unir variantes de nombre del mismo título.
- Estado del grupo = mejor estado entre sus filas (verde < vacantes < naranja < rojo < sin comparar).
- Orden global: estado → margen relativo (`margen / umbral`, adimensional para poder comparar escalas sin mezclarlas) descendente → comunidad → nombre de ciclo. Dentro del grupo: estado → margen relativo → centro → modalidad/turno.
- «Mostrar más» de 20 en 20. El número de gruposcomparables es como máximo 1.982 en todo el país (normalmente decenas tras filtrar grado/familia/comunidades).

### 3.4 Móvil, escritorio y accesibilidad

- Móvil: formulario en columna, controles táctiles de 40–44 px, campos a 16 px (evita zoom iOS), resultados a ancho completo, sin scroll horizontal; escritorio: formulario fijo a la izquierda (`lg:sticky`) y resultados a la derecha.
- Accesibilidad: `label` asociado a cada campo, `aria-invalid`/`aria-describedby` en la nota, `fieldset`/`legend` en comunidades, grupos de toggles con `aria-label`, resumen con `role="status" aria-live="polite"`, acordeones con `aria-expanded`/`aria-controls`, color acompañado siempre de texto (nunca solo color), foco visible, enlace «Saltar al contenido» global existente, contraste con tokens existentes (`--success`, `--warning`, `--danger`) y un azul semántico nuevo `--info` con contraste AA en claro y oscuro.
- Textos: segunda persona, sin promesas («Con margen», «Cerca», «Por debajo», «Hubo vacantes», «Cupo sin verificar»), aviso legal visible en cabecera y pie de resultados, y explicación del cálculo por baremo en cada fila.

## 4. Propuesta técnica

### 4.1 Modelo de datos e índice

- Nuevo `src/types/match.ts`: `OrigenAcademico`, `EstadoMatch`, `EvaluacionCorte`, `RegistroMatch`, `PayloadMatch`, `GrupoCiclo`, `FiltrosMatch`.
- Nuevo `src/lib/payload-match.ts`: compresión columnar con diccionarios (`grupos`, `centros`, `vias`, `cursos`, `adjudicaciones`, `filas`) y descompresión a `RegistroMatch[]`. Medido con datos reales: 1.028 KB JSON, 166,9 KB gzip / 119,7 KB brotli para todo el país (el payload no incluye coordenadas, webs ni fuentes; se enlaza al portal de la comunidad). El HTML estático prerenderizado de la página mide 1,14 MB sin comprimir, 185,1 KB gzip / 131,0 KB brotli (build con webpack).
- Nuevo `src/data/match-index.ts`: `getPayloadMatch()` carga `getAllRegistrosCargados()` una vez por proceso y comprime; se pasa como prop desde el Server Component de la página (SSG), sin endpoint nuevo ni Zod en cliente.
- Nuevo `src/lib/match-baremos.ts`: configuración de baremos (tipo, factor, bonificación máxima, umbral) y clasificación de vías. Funciones puras, sin dependencias de React.
- Nuevo `src/lib/match.ts`: evaluación por fila, agrupación por ciclo, ordenación, filtros y conteos; y helpers de parseo/serialización de URL (`parsearParamsMatch`, `serializarParamsMatch`). Todo puro y testeable.
- Nuevo `src/lib/perfil-nota.ts`: lectura/escritura defensiva del perfil en `localStorage` (`cortefp-perfil-nota-v1`) y evento `cortefp:perfil-nota` para futura integración con «Mi nota global».
- **Integración con otras mejoras (sin acoplarse)**:
  - *Mi nota global*: comparte el perfil (`notaBase`, `origen`, `grado`, `familia`, `comunidades`); nuestra página lo lee si la URL no trae `nota` y lo actualiza al cambiar. No importa componentes ajenos.
  - *Calculadora de baremo*: el contrato es el mapa `baremos: Partial<Record<ComunidadId, number>>` (puntuación exacta en la escala de cada comunidad/grado). Puede rellenarse a mano en el formulario o por la futura calculadora escribiendo en el mismo perfil/URL. Si no hay valor, se usa el rango honesto.
  - *Mi lista*: no se implementa aquí. Los resultados exponen `comunidadId`, `grado`, `cicloNombre/codigo`, `viaAcceso` y el enlace al explorador; queda pendiente un adaptador que convierta una fila en referencia de lista (documentado en el código de `MatchResults`).

### 4.2 Archivos a tocar/crear

- Crear: `src/types/match.ts`, `src/lib/match-baremos.ts`, `src/lib/match.ts`, `src/lib/payload-match.ts`, `src/data/match-index.ts`, `src/lib/perfil-nota.ts`, `src/components/match/DondeMeDaLaNota.tsx`, `src/components/match/MatchResults.tsx`, `src/app/donde-me-da-la-nota/page.tsx`, `tests/match.test.ts`, este documento.
- Modificar mínimo: `src/app/globals.css` (tokens `--info`), `src/components/layout/Footer.tsx` y `src/components/home/HomeHero.tsx` (enlaces a la nueva vista). No se toca `FilterBar`/`CommunityExplorer` para no acoplar; el enlace «Ver en la comunidad» usa sus parámetros existentes (`grado`, `q`, `familia`).
- Sin dependencias nuevas.

### 4.3 URL, localStorage y rendimiento

- URL: `/donde-me-da-la-nota?nota=7.8&origen=eso&grado=medio&familia=informatica-comunicaciones&ccaa=madrid,andalucia&baremos=madrid:21.4&estado=verde`. Se omiten valores por defecto; `ccaa=ninguna` representa lista vacía. Se aplica en cliente tras montar (página estática) y se sincroniza sin navegación.
- Presupuesto JS: la página reutiliza componentes ya presentes (Radix Select, ToggleGroup, Input, lucide) y no importa Zod, Motion ni Glisse; las familias y comunidades ligeras se pasan como props desde el servidor para no arrastrar iconos ni siluetas al cliente. El coste principal es el payload RSC (166,9 KB gzip / 119,7 KB brotli en el peor caso, todas las comunidades y grados; 185,1 KB gzip de HTML total) y el cálculo O(24k) en memoria al cambiar filtros, del orden de pocos milisegundos. Para una fase 2 se podría servir el índice por comunidad bajo demanda desde una API cacheada, pero no es necesario para el caso de uso actual.
- Pruebas: Vitest con casos sintéticos (escalas, rangos, umbrales, vías, agrupación, URL) y de integración con datos reales (payload roundtrip, invariantes de escala única por comunidad+grado).

## 5. Datos y fuentes necesarios

- **Ya disponibles en el repo**: 23.974 registros con corte, escala, estado, curso, vía, centro y enlaces oficiales (`data/ccaa/*.json`); metadatos de los 19 territorios y sus portales (`src/data/ccaa-metadata.ts:66-510`); catálogo de 224 ciclos (`data/catalogo-ciclos.json`); descripciones de baremos en `README.md:176-188` y `ccaa-metadata.ts:46-59`.
- **Pendiente de recopilar/verificar** (no se inventa):
  1. **Significado oficial de los cupos codificados** por comunidad, grado y curso (Andalucía A–D; Aragón A/B; CLM 1A–2D; CyL 1A–2B; Cataluña A/B; CV A–C; Murcia 1A–2B; Navarra A–C; La Rioja «Otros Accesos 1/2»). Conseguir de las convocatorias oficiales enlazadas en `portalAdmision` de cada territorio y registrar la equivalencia con orígenes académicos en `src/lib/match-baremos.ts`.
  2. **Coeficientes y reglas de baremo por curso**: preferencias de Cataluña (tabla modalidad/familia), méritos de Madrid, Castilla y León, La Rioja, Ceuta/Melilla y CLM Especialización. Los máximos están en el README, pero la fórmula exacta por curso debe contrastarse con la convocatoria vigente y fecharse (`fuenteUrl`, `curso`). Mientras tanto la app usa rangos mínimos/máximos y avisa.
  3. **Datos de vacantes, prioridad y sin datos**: el esquema los admite pero los datasets actuales no tienen filas; cuando las fuentes los publiquen, el índice y la UI ya los muestran (azul para vacantes; neutro para el resto).
  4. **Histórico de cortes**: el esquema lo admite (`historico`, no usado en los datos); no es necesario para esta vista, pero permitiría afinar «cerca» en el futuro.
  5. **Fuentes consultadas**: solo el repositorio local; no se ha hecho verificación web en esta iteración. Fecha de análisis: 2026-12-15.

## 6. Riesgos y mitigaciones

- **Precisión orientativa / falsas promesas**: los cortes cambian cada curso y dependen de cupos, desempates y demanda. Mitigación: colores con texto («Con margen», «Cerca», «Por debajo», «Hubo vacantes»), aviso legal visible, no usar «Entras/Admitido», mostrar la escala original, la vía y el curso, y comparar por rango cuando no hay baremo exacto.
- **Escalas autonómicas**: mezclar baremos aditivos con proporciones sería incorrecto. Mitigación: tabla de tipos de baremo, umbral específico (0,85 en Cataluña GS), rangos honestos y validación de invariante (una escala por comunidad+grado) en tests. Si en el futuro una comunidad+grado mezcla escalas, la agrupación calcula el rango solo si comparten escala y cada fila se evalúa con la suya.
- **Vías/cupos**: comparar contra un cupo que no es el del estudiante sería engañoso. Mitigación: solo se colorean vías literales verificadas; los cupos codificados se muestran aparte, sin color y con enlace a las bases oficiales. Documentado como dato pendiente.
- **Privacidad**: la nota y la procedencia son datos personales sensibles para el usuario. Mitigación: todo el cálculo ocurre en cliente; no se envía a ningún servidor ni analytics; el perfil se guarda en `localStorage` local con opción de no usarlo (la URL compartida solo lleva lo que el usuario decide compartir; se avisa de que el enlace contiene su nota si la comparte).
- **Accesibilidad**: no depender del color; contraste AA de tokens en claro/oscuro; foco visible; controles táctiles; `aria-live` en el resumen; inputs con etiqueta; textos claros.
- **Rendimiento**: payload de ~158 KB gzip y cálculo lineal; paginación progresiva y memoización; sin librerías nuevas. Riesgo bajo en móvil; si el payload crece, dividir por comunidad en fase 2.
- **Mantenimiento de datos**: las reglas de baremo y vías son datos, no código disperso; centralizadas en `match-baremos.ts` con comentarios de fuente. La calculadora de baremo podrá aportar valores exactos sin cambiar la lógica de comparación.

## 7. Plan de implantación por fases (estimación orientativa)

1. **Fase 1 — Núcleo (implementada en este worktree, ~1–1,5 días)**: tipos, índice compacto, baremos/rangos, clasificación de vías literales, agrupación/orden, página `/donde-me-da-la-nota`, formulario, resultados, URL/localStorage, enlaces, estilos, tests y build. Incluye estados vacíos honestos y cupos pendientes sin colorear.
2. **Fase 2 — Datos oficiales de vías y baremos (~1–2 días de recopilación + integración)**: rellenar la tabla de equivalencias de cupos por comunidad/curso con fuentes oficiales y fecha de verificación; ampliar tests de datos; opcionalmente mostrar selector de cupo cuando la equivalencia sea ambigua.
3. **Fase 3 — Integración con el ecosistema (~1 día)**: conectar «Mi nota global» (ya comparte `cortefp-perfil-nota-v1`), la calculadora de baremo (rellena `baremos` exactos) y «Mi lista» (adaptador de fila a referencia); valorar endpoint `/api/match` por comunidad si el payload crece.

## 8. Criterios de aceptación y pruebas

- `npm run typecheck`, `npm run lint`, `npm test` y `npm run build` pasan.
- Tests unitarios:
  - escala directa: corte 8,0, nota 8,5 → verde; 8,4 → naranja; 8,0 → naranja; 7,5 → naranja (límite); 7,4 → rojo.
  - escala aditiva (Madrid 28): sin baremo, nota 7,5 → rango 7,5–25,5; corte 22 → naranja (depende de méritos); corte 5 → verde; corte 26 → rojo. Con baremo exacto 21,4 y corte 21,44 → naranja; con corte 20,9 → verde.
  - escala multiplicativa (Cataluña 17): nota 8 → rango 8–13,6; umbral 0,85; corte 13,0 → naranja; corte 7,0 → verde; corte 14,5 → rojo.
  - umbral en /90 (con baremo exacto 60): corte 59,5 → verde; 59,51 → naranja; 60,5 → naranja; 60,51 → rojo.
  - vacantes → azul; por_prioridad / sin_datos → sin comparar; cupo pendiente → sin comparar.
  - filtros por grado/familia/comunidad, agrupación por ciclo normalizado, orden verde → vacantes → naranja → rojo, y empate por margen relativo.
  - parseo/serialización de URL (nota con coma, comunidades, baremos, estado; entradas inválidas se ignoran).
  - roundtrip de payload con datos reales (mismo número de filas y campos) y tamaño comprimido menor que el JSON completo.
  - invariante de datos reales: una sola escala por comunidad+grado.
- Manual/UX: enlace compartido restaura estado; sin nota muestra estado vacío guía; comunidad sin datos muestra motivo oficial; no hay desbordes en 320–1440 px; foco visible y navegación por teclado; `aria-live` anuncia cambios.

## 9. Decisiones abiertas y alternativas descartadas

- **Normalización proporcional a base 10** (como `CompararView` o `getRangoNotas`): descartada para comparar, porque un 7,5/10 no equivale a 21/28 ni a 67,5/90 en baremos aditivos. Se conserva solo como referencia visual de rangos en otras vistas.
- **Comparar solo si hay baremo exacto** (y ocultar el resto hasta que exista calculadora): descartada porque dejaría la vista vacía para la mayoría; se usa rango mínimo–máximo claramente etiquetado.
- **Colorear todos los cupos codificados**: descartado por riesgo de comparar contra una vía que no corresponde; se muestran aparte sin color y se documenta la recopilación pendiente.
- **Cálculo en servidor con endpoint por consulta**: aplazado; el índice estático de 166,9 KB gzip (119,7 KB brotli) es suficientemente ligero y evita latencia y estado servidor. Si el catálogo/índice crece, se dividirá por comunidad.
- **Orden de estados**: se elige verde → vacantes → cerca → por debajo por utilidad para el estudiante (las vacantes son una situación favorable sin corte numérico); el filtro y la leyenda usan siempre texto además de color. Alternativa: mantener el orden literal del enunciado (verde, naranja, rojo, azul) solo como leyenda; abierto a ajustar producto.
- **Multi-selección de familias**: la v1 usa una familia opcional (o todas) para mantener el formulario simple y la URL corta; ampliar a varias es sencillo si se pide.
- **Integración con calculadora/Mi lista**: contratos definidos por datos (perfil y `baremos`), sin importar código de otras mejoras; el cableado de UI de «Mi lista» queda pendiente de que exista esa ruta en la integración final.
