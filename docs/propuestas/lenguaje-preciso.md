# 12 · Lenguaje más preciso

**Estado:** análisis cerrado e implementado en la rama `t3/precise-admission-language` (worktree propio). Las líneas de la tabla de auditoría corresponden al estado previo a la implementación; los textos propuestos son los aplicados salvo que se indique «pendiente».

## 1. Resumen ejecutivo y recomendación

CorteFP mostraba el corte como si fuera una frontera estable de admisión: el estado verde se etiquetaba «Entras», el resumen de la tabla decía «N entras / N al límite / N por encima» y la home preguntaba «¿Te da la nota?». Esos textos prometen plaza, ocultan que cada registro pertenece a un **curso de referencia** concreto y mezclan escalas autonómicas muy distintas (10, 16, 17, 22, 26, 28, 70, 80, 90).

Recomendación: sustituir la promesa por una comparación factual con el **último corte publicado**, mostrar siempre curso y escala, añadir avisos de **orientativo**, y distinguir estados no numéricos (`plazas vacantes`, `por prioridad`, `sin datos publicados`). Se ha centralizado el vocabulario en `src/lib/copy.ts` y `src/lib/constants.ts`, se ha corregido la comparación con «Mi nota» (incluida la coincidencia exacta y la conversión entre escalas) y se ha revisado el copy visible, metadatos, OG, leyendas, fichas, comparador, buscador, fuentes, estados vacíos, `aria-label` y documentación (`README.md`, `DESIGN.md`).

Resultado de la implementación: **typecheck, lint, 37 tests y build pasan** (ver sección 8). No se han añadido dependencias.

## 2. Estado actual relevante (previo a la implementación)

- **Comparación con «Mi nota»** en `src/lib/fp-utils.ts:155-223`: etiquetas `Entras` (verde), `Al límite` (ámbar) y `Por encima` (rojo). El rojo describía el corte («El corte queda X por encima») con un sujeto ambiguo que en la tabla se lee como «N por encima» (¿el corte o tu nota?). En la coincidencia exacta (`diferencia === 0`) el detalle decía «Solo 0,00 por encima del corte». `DetailSheet` (`src/components/fp/DetailSheet.tsx:338-347`) repetía la diferencia dos veces.
- **Leyenda y resumen**: `FilterBar.tsx:376-393` («Entras / Al límite (±0,5) / Por encima») y `ResultsTable.tsx:338-357` (`N entras`, `N al límite`, `N por encima`, `N sin corte numérico`). El umbral ±0,5 no indicaba que se mide en la escala del registro (en escalas 70/80/90 es mucho más estrecho que en 10).
- **Titular y copys de portada**: `HomeHero.tsx:51` «¿Te da la nota?»; `HomeHero.tsx:42,61-66` «Notas de corte reales»; `HomeExplorer.tsx`, `FamilyGrid.tsx` y `SpainMap.tsx` usan «notas cargadas», «sin notas», «con notas» sin distinguir corte publicado de dato ausente.
- **Curso y escala poco visibles**: `DetailSheet.tsx:196` «Nota de corte», `CompareView.tsx:263,292,301` «Nota de corte», «Corte más bajo», «Equivale a X sobre 10» sin matiz; `CommunityHeader.tsx:81` mostraba un único `EscalaBadge` con `meta.escalaHabitual` aunque el territorio mezcle escalas por grado (Madrid 16/28, Cataluña 10/17, Castilla y León 16/26, La Rioja 70/80/90, Castilla-La Mancha 10/22) y los rangos por grado no llevaban escala. `CommunityHeader.tsx:83-84` y `CompareView.tsx:499` etiquetaban `fuente.fechaActualizacion` como «actualizado el», aunque en los datos compilados es la fecha de recopilación y no la del curso.
- **Procedencia**: `DetailSheet.tsx:558-607` llamaba «Fuente oficial» a la referencia oficial de la comunidad y afirmaba «Dato de la convocatoria oficial de tu comunidad» incluso para los 23.413 registros compilados vía Educaweb (el dataset distingue `origenCompilacion`; 561 registros sí enlazan a documento oficial concreto). `/fuentes` afirmaba «Cada nota de corte y cada ciclo enlazan a la web oficial» (no todos los ciclos enlazan a la web de la comunidad; los del catálogo enlazan a TodoFP).
- **Estados no numéricos**: el esquema y la UI soportan `sin_corte_vacantes`, `por_prioridad` y `sin_datos_publicados`, pero **los 23.974 registros actuales son `con_corte`** (comprobado en `data/ccaa/*.json`). Aun así, el copy de esos estados debía ser correcto para futuras cargas.
- **Datos**: cursos presentes: 2025-2026 (22.359), 2023-2024 (1.587: Galicia y Canarias) y 2026-2027 (28: Especialización de Castilla-La Mancha). Adjudicaciones: «Adjudicación publicada» (23.865) y «Adjudicación definitiva» (109). Los datos **no traen histórico** en ningún registro, aunque la UI y los metadatos prometían «tendencia, histórico» sin condicionar.
- **Hardcodes**: `CatalogoCiclos.tsx:306,354` fijaban «224 ciclos» y «16 comunidades»; `ciclos/page.tsx:75` fijaba «14 de diciembre de 2026» y «16 comunidades»; `comunidades/page.tsx:165-168` y `EmptyCommunity.tsx:102-112` mostraban comandos `npm run data:validate` y rutas `data/ccaa/` al usuario final.
- **Fallos de accesibilidad/UX detectados de paso**: tooltip de escala con `aria-label` «Pulsa o enfoca» (el tooltip no se abre necesariamente al pulsar); leyenda del mapa «Sin datos» también se aplicaba a comunidades con datos pero 0 ciclos en la métrica seleccionada; `EmptyCommunity` ofrecía «Admisión y notas en la web oficial» aunque el motivo fuera que no hay listado público de cortes.

### 2.1 Auditoría de textos (archivo:línea del estado previo → propuesta)

| Archivo:línea | Texto actual (antes) | Texto propuesto / implementado | Motivo |
| --- | --- | --- | --- |
| `src/lib/fp-utils.ts:202` | `Entras` | `Superas el último corte` | «Entras» promete plaza; el corte es histórico y orientativo. |
| `src/lib/fp-utils.ts:203` | `Tu nota supera el corte +0,42` | `Tu nota supera el último corte publicado: +0,42 en la escala del registro` | Nombrar el dato real, la escala y evitar duplicar la diferencia en la ficha. |
| `src/lib/fp-utils.ts:210` | `Al límite` | `Cerca del último corte` | «Al límite» insinúa plaza inminente; la banda ±0,5 incluye por debajo. |
| `src/lib/fp-utils.ts:213` | `Solo 0,00 por encima del corte` (si `diferencia === 0`) | `Tu nota coincide con el último corte publicado (0,00; margen menor de 0,5 en la escala del registro)` | Corrige un texto falso en la coincidencia exacta y quita «solo». |
| `src/lib/fp-utils.ts:214` | `Te faltan X para el corte` | `Tu nota está X por debajo del último corte publicado (margen menor de 0,5 en la escala del registro)` | Factual, sin lenguaje de aprobar/suspender. |
| `src/lib/fp-utils.ts:220-221` | `Por encima` / `El corte queda X por encima` | `Por debajo del último corte` / `Tu nota queda X por debajo del último corte publicado (escala del registro)` | El sujeto era ambiguo («N por encima» parecía la nota). |
| `src/lib/fp-utils.ts:166` | `Activa «Mi nota» para comparar` | `Activa «Mi nota» para comparar tu nota con el último corte publicado` | Explicitar contra qué se compara. |
| `src/lib/fp-utils.ts:175-185` | `Vacantes`, `Por prioridad`, `Sin datos` y detalles | `Plazas vacantes`, `Por prioridad`, `Sin datos publicados`; detalles con «sin corte publicado» y «curso de referencia» | Glosario y atribución a la fuente. |
| `src/lib/constants.ts:48-53` | `Con nota de corte`, `Vacantes · sin corte`, `Admisión por prioridad`, `Sin datos publicados` | `Con último corte publicado`, `Plazas vacantes · sin corte publicado`, `Por prioridad`, `Sin datos publicados` | Unifica badges, tablas y ficha. |
| `src/lib/constants.ts:62-67` | «Última nota con la que se adjudicó plaza en esta vía», «Hubo vacantes…», «La plaza se asigna…» | «Último corte publicado: nota mínima con la que se adjudicó plaza en esta vía y curso, según la fuente oficial», etc. | Define el término, añade curso y fuente; evita absolutos sin fuente. |
| `src/lib/constants.ts:69-74` | `Nota de corte` (selector de orden) | `Último corte publicado` | Glosario. |
| `src/components/fp/FilterBar.tsx:379-393` | `Entras`, `Al límite (±0,5)`, `Por encima`; «Verde: superas el corte…» | `Superas el último corte`, `Cerca del último corte (±0,5)`, `Por debajo del último corte`; leyenda con «en la escala del registro», «orientativo, no una previsión de admisión» y aviso de recolocación al cambiar de grado | Evita promesa y aclara el umbral y el cambio de escala. |
| `src/components/fp/FilterBar.tsx:306,340,357,775,835` | `aria-label`: «Comparar los cortes con mi nota», «Mi nota sobre X» | «Comparar mi nota con el último corte publicado», «Mi nota en la escala sobre X» | Accesibilidad y coherencia semántica. |
| `src/components/fp/FilterBar.tsx:311-336` | «Escala de esta selección: sobre X», «Se compara con los cortes de la escala activa» | «Escala activa: sobre X. Escribe tu nota en esa escala», «Compara tu nota con el último corte publicado… El resultado es orientativo» + `AVISO_ORIENTATIVO_CORTO` y aviso de cambio de grado | El usuario debe saber que introduce su nota en el baremo, no siempre en base 10. |
| `src/components/fp/ResultsTable.tsx:345-356` | `N entras`, `N al límite`, `N por encima`, `N sin corte numérico` | `N supera(n) el último corte`, `N cerca del corte (±0,5)`, `N por debajo del último corte`, `N sin corte numérico o sin datos publicados` + «frente al último corte publicado · orientativo» | Coherencia, plural y estados no numéricos. |
| `src/components/fp/ResultsTable.tsx:290-292` | Tooltip de registro sin «curso» | «…centro, ciclo, modalidad, turno, curso, vía de acceso y adjudicación…» | La clave funcional incluye el curso (`fp-utils.ts:51-64`). |
| `src/components/fp/ResultsTable.tsx:387,412` | `Resultados de notas de corte`, cabecera `Corte` | `Resultados de últimos cortes publicados`, cabecera `Último corte` (título «Ordenar por último corte publicado») | Forma abreviada definida en glosario y accesible. |
| `src/components/fp/DetailSheet.tsx:196` | `Nota de corte` | `Último corte publicado` + línea «Curso de referencia … · sobre …» | Glosario y contexto visible. |
| `src/components/fp/DetailSheet.tsx:339-346` | `Con tu nota X: {detalle} (+X en la escala del registro)` (diferencia duplicada) | `Con tu nota X sobre Y: {detalle}.` + aviso de conversión proporcional si procede + `AVISO_ORIENTATIVO_CORTO` | Elimina duplicación y avisa cuando los baremos no son equivalentes. |
| `src/components/fp/DetailSheet.tsx:440` | «Nota de corte de esta vía en cursos anteriores» | «Últimos cortes publicados de esta vía en cursos anteriores, si la fuente los incluye» | No prometer histórico inexistente. |
| `src/components/fp/DetailSheet.tsx:558-582` | `Fuente oficial`, `Última actualización`, `Curso`, `Escala de la nota` / «baremo autonómico» | `Referencia oficial` o `Documento oficial de origen`, `Fecha de la referencia`, `Curso de referencia`, `Escala del corte` / «baremo de la convocatoria» | Distingue documento oficial de recopilación y no atribuye el baremo solo a comunidades (Ceuta/Melilla dependen del Ministerio). |
| `src/components/fp/DetailSheet.tsx:604-607` | «Dato de la convocatoria oficial de tu comunidad… es orientativa y no sustituye a las bases oficiales» | Nota según procedencia + «es orientativo, puede cambiar cada curso y no garantiza plaza…» + enlace a metodología (`/fuentes`) | Transparencia de procedencia y fecha; evita promesa. |
| `src/components/fp/CompareView.tsx:263,292,301` | `Nota de corte`, `Corte más bajo`, `Equivale a X sobre 10.` | `Último corte publicado`, `Último corte más bajo`, `Equivale a X sobre 10 (normalización proporcional orientativa).` | Glosario y límite de la normalización. |
| `src/components/fp/CompareView.tsx:383-394,405-442,479,499` | `Vía de acceso y curso`, `Sin serie histórica suficiente`, `Sin cursos anteriores publicados.`, `Actualizado el …` | `…curso de referencia`, `Sin dos cursos publicados para calcular tendencia`, `Sin datos publicados de cursos anteriores.`, `Fecha de la referencia: …` | Precisión de curso/fecha y estados vacíos. |
| `src/components/fp/CompareView.tsx:516-521` | «Corte más bajo»… «depende de la demanda, las plazas y la vía de acceso de cada curso» | «Último corte más bajo»… añade cupo, curso, y «la normalización es orientativa porque los baremos no son equivalentes» + nota sobre la fecha | Evita leer «más bajo» como «más fácil». |
| `src/components/fp/CompareDock.tsx:126-133` | Nota numérica o `—` sin contexto | Conserva cifra/escala; si no hay corte muestra `ESTADO_LABEL`; `title` con «Último corte publicado… curso …» | Evita un guion ambiguo y da contexto en el dock. |
| `src/components/fp/CommunityExplorer.tsx:424,438,455-458` | «registros de notas de corte… Fuente oficial», «Activa «Mi nota» para ver en qué ciclos entrarías», «comparar los cortes con tu nota» | «…últimos cortes publicados… Referencia oficial», «…comparar tu nota con el último corte publicado», «…comparar tu nota con el último corte publicado» + aviso orientativo al comparar | Elimina «entrarías» y matiza la comparación. |
| `src/components/fp/CommunityHeader.tsx:69-76` | «Notas de corte de FP en X… compara con tu nota» | «Últimos cortes publicados de FP en X… compara tu nota con el corte de cada curso» | Glosario y curso. |
| `src/components/fp/CommunityHeader.tsx:81-84` | Badge único con `escalaHabitual`; «actualizado el …» | Badge de escala real o `Varias escalas`; «Curso(s) de referencia … · fecha de la referencia: …» | Evita ocultar escalas múltiples y confundir fecha de recopilación con curso. |
| `src/components/fp/CommunityHeader.tsx:139-166` | `Rango de corte`, `Sin corte`, `· sin corte` por grado sin escala | `Rango de cortes publicados`, `Sin corte numérico publicado`, rango por grado con `(sobre X)`/`(base 10)` + nota de rango orientativo | Evita comparar rangos de escalas distintas sin avisar. |
| `src/components/fp/CommunityHeader.tsx:219,228` | Solo `meta.sistemaBaremo` | Añade `AVISO_BAREMO` («Resumen orientativo… puede cambiar cada curso») | Los baremos cambian por convocatoria. |
| `src/components/fp/Badges.tsx:30,37-38` | «Nota expresada sobre X. Pulsa o enfoca…», «La nota de corte se expresa sobre X según el baremo de esta comunidad…» | «Escala del último corte publicado: sobre X…», tooltip con «según el baremo de la convocatoria (puede variar por grado o curso)» y normalización orientativa; nuevo `VariasEscalasBadge` | Ceuta/Melilla no son comunidad autónoma y hay territorios con varias escalas. |
| `src/components/fp/EmptyCommunity.tsx:29-31,46,83,92,102-116` | «no hay notas de corte públicas cargadas…», CTA «Admisión y notas en la web oficial», «Escala habitual», instrucciones `npm run data:validate`, `data/ccaa/…` | «no hay datos públicos de cortes cargados…», «Consultar la admisión oficial», aviso de baremo orientativo, texto para usuario con enlace a `/fuentes`, sr-only «últimos cortes publicados» | Honestidad, glosario y eliminar copy de desarrollo en UI pública. |
| `src/components/home/HomeHero.tsx:42,51,61-66` | «Notas de corte…», «¿Te da la nota?», «notas reales / notas de corte reales» | «Últimos cortes publicados…», «¿Te acercas al último corte?», «cortes publicados donde hay datos… compara tu nota con el último corte / corte de referencia» | El titular anterior planteaba un sí/no de admisión; el nuevo orienta la comparación. |
| `src/components/home/HomeExplorer.tsx:136,161,172,196,219,246,273,340,358,378` | «Con notas cargadas ahora», «Sin datos», «…adjudicaciones», «con notas publicadas», «Corte X–X», «sin nota de corte», etc. | «Con cortes publicados», «Sin datos publicados», «resultados de adjudicación», «cortes publicados», «Último corte X–X», «sin corte numérico publicado», aviso orientativo | Glosario y no insinuar datos «en vivo». |
| `src/components/home/FamilyGrid.tsx:80,83,91` | `Sin notas · N oficiales`, sr-only «sin notas cargadas» / «con datos cargados» | `Sin datos · N oficiales`, sr-only «sin datos publicados» / «con cortes publicados» | Glosario y accesibilidad. |
| `src/components/map/SpainMap.tsx:94-98,150-159,179-183,197-205,326,374,384,843-871` | «notas de corte entre…», «sin notas numéricas de corte», `Sin datos`, «Rango de corte», «Todavía no hay notas cargadas…», «Ver portal oficial» (enlazaba a la ficha), «Sin datos cargados», «sin corte», leyenda `Sin datos` | «últimos cortes publicados entre…», «sin cortes numéricos publicados», `Sin datos publicados`, «Rango de cortes publicados», «Todavía no hay datos públicos de cortes cargados…», «Ver ficha y portal oficial», «Sin datos publicados», «sin corte numérico», leyenda `Sin datos o 0 ciclos`, aviso «ciclos con cortes publicados, no dificultad» | La leyenda anterior etiquetaba como «sin datos» también 0 ciclos en una métrica; el enlace del tooltip no llevaba al portal. |
| `src/components/ciclos/CatalogoCiclos.tsx:151-152,265,272,306,333,345,354,369` | «Con notas de corte», «Sin notas publicadas», «Solo con notas cargadas», «224 ciclos», «16 comunidades», «Ver notas en…» | «Con cortes publicados», «Sin datos publicados», «Solo con cortes publicados», número dinámico de ciclos y comunidades, «Sin datos publicados de este ciclo en las N comunidades con datos cargados…», «Ver cortes en…» | Glosario y evitar cifras fijas que queden obsoletas. |
| `src/components/fp/TrendChart.tsx:32-36,82-84,164-168` | «La fuente oficial de esta convocatoria…», «Evolución de la nota de corte…», «Las notas de corte son orientativas…» | «Las fuentes cargadas no incluyen cortes de cursos anteriores…», «Evolución de los últimos cortes publicados…», «El último corte publicado es orientativo, no una previsión del próximo curso» | Precisión de fuente y de la naturaleza del dato. |
| `src/components/fp/Sparkline.tsx:28,57-59` | «Evolución de la nota de corte…» sin escala | «Evolución de los últimos cortes publicados… (escala sobre X)» | Accesibilidad y escala. |
| `src/components/fp/CommunityHeader.tsx` + `EmptyCommunity.tsx` (baremos) / `src/data/ccaa-metadata.ts:46-47,135,321,438` | «Las notas de corte se publican sobre 10…», «No existe un listado público…», «no publica notas de corte por ciclo» | «El último corte publicado se expresa sobre 10…», «No consta un listado público de cortes…», «no publica listados abiertos de cortes…» | Lenguaje preciso y no absoluto ante cambios de las administraciones. |
| `src/data/repository.ts:419,432,547,589,607` | Subtítulos «curso X» (incluso con varios cursos), «N ciclos cargados», «Sin notas publicadas» | «curso/cursos», «N ciclos con cortes publicados», «Sin datos publicados» | Búsqueda y sugerencias coherentes con la UI. |
| `src/components/layout/Footer.tsx:16-17,111-112` | «Notas de corte… Datos reales…», «Las notas de corte son orientativas… tu comunidad autónoma» | «Últimos cortes publicados… curso de referencia, escala original…», aviso con curso, no garantía de plaza y «administración educativa competente» | Aviso legal preciso (incluye Ceuta/Melilla). |
| `src/app/layout.tsx:36,40,62-73` | Metadatos/OG/Twitter con «notas de corte…» sin matiz | Título por defecto con «(orientativas)»; OG/Twitter «Últimos cortes publicados…»; descripciones con «último corte publicado», «datos orientativos con curso de referencia y enlace a la fuente» | Metadatos y OG honestos. |
| `src/app/page.tsx:18-20` | «Notas de corte de FP en España · Mapa interactivo», descripción sin matiz | «Últimos cortes publicados de FP en España · Mapa interactivo», descripción con último corte publicado y comparación por curso | Portada precisa. |
| `src/app/comunidades/page.tsx:14,59,82-85,91,130-131,146,165-178,196` | «notas de corte cargadas», «Sin corte», «Aún sin notas cargadas», bloque con comandos npm | «cortes publicados cargados», «Sin corte numérico / publicado», «Aún sin datos publicados», estado vacío con enlace a `/fuentes` | Glosario y UX pública. |
| `src/app/comunidades/[slug]/page.tsx:31-35,67` | Títulos/descripciones «Notas de corte…» sin matiz | «Últimos cortes publicados…»; descripción con curso de referencia, escala y datos orientativos; `aria-label` «Explorador de últimos cortes publicados» | Metadatos y accesibilidad. |
| `src/app/ciclos/page.tsx:13,52-53,74-84` | «notas de corte cargadas», fecha y 16 comunidades fijas | «cortes publicados», fecha de catálogo dinámica (`getFechaCatalogo`), número dinámico de comunidades, aviso orientativo | Evita datos obsoletos y promesas. |
| `src/app/fuentes/page.tsx:19,55-56,63-64,126-127,142,182,195-197,205-207,215-223` | «Cada nota de corte y cada ciclo enlazan a la web oficial», `Con consulta individual`, «Admisión y notas», «las notas son orientativas…» | «Cada registro enlaza a la página o documento oficial… y cada ciclo a su ficha de TodoFP», `Sin listado público`, «Admisión y cortes», «la consulta es individual o restringida», «no garantiza plaza» y fecha de referencia | Precisión factual y glosario. |
| `src/app/comparar/page.tsx:10,39-40` | «nota de corte… tendencia, histórico y fuente» sin condicionar | «último corte publicado, escala, curso de referencia… tendencia e histórico cuando la fuente los publica», «datos orientativos», «se guardan solo en este dispositivo» | No prometer histórico inexistente. |
| `src/app/not-found.tsx:16` | «notas de corte de FP» | «últimos cortes publicados de FP» | Glosario. |
| `README.md:3,5,239,388` y `DESIGN.md:80,89,94-95,99,102,118` | «notas de corte reales», «¿Te da la nota?», «N entras / estás al límite / quedas por encima», «Solo con notas cargadas», «Ver notas en…», «corte más bajo» | Terminología actualizada + sección «Lenguaje preciso» en README y copy de diseño alineado | Mantener documentación sincronizada con la UI. |

## 3. Propuesta funcional

### 3.1 Glosario (implementado en `src/lib/copy.ts` y `src/lib/constants.ts`)

- **último corte publicado**: nota mínima con la que se adjudicó plaza en una vía y curso concretos, según la fuente. En cabeceras estrechas se abrevia **último corte** (con `title`/contexto «último corte publicado»).
- **curso de referencia**: curso al que corresponde el registro (2025-2026, 2023-2024 o 2026-2027; puede haber varios en una comunidad).
- **escala**: baremo de la convocatoria (10, 16, 17, 22, 26, 28, 70, 80, 90…). La normalización a base 10 es solo orientativa.
- **orientativo**: el corte cambia cada curso, depende de cupos, desempates y criterios de prioridad, y no garantiza plaza.
- **plazas vacantes**: hubo plazas libres y todas las solicitudes de esa vía obtuvieron plaza en el curso de referencia, según la fuente.
- **por prioridad**: la admisión se resuelve por criterios de prioridad, sin corte numérico publicado.
- **sin datos publicados**: la administración no publicó un corte para esa vía en el curso de referencia.
- **sin corte numérico publicado**: no hay cifra numérica que comparar (agrupa vacantes, prioridad o ausencia de dato cuando no se detalla el estado).

### 3.2 Reglas de estilo

1. No usar «entras», «entrarías», «admitido», «seguro», «tu plaza» ni preguntas que impliquen un sí/no de admisión.
2. Escribir «último corte publicado» (o «último corte» en cabeceras estrechas), nunca «nota de corte» a secas en copy visible.
3. Mostrar siempre que sea posible **curso de referencia** y **escala**; si hay varias escalas, avisarlo.
4. No ocultar incertidumbre: toda comparación con «Mi nota» lleva un aviso orientativo y el umbral ±0,5 se mide en la escala del registro.
5. Distinguir hecho (dato publicado), comparación (tu nota frente al corte) y previsión (no se hace).
6. No prometer histórico ni tendencia si la fuente no los publica: «cuando consta» / «si la fuente los incluye».
7. Distinguir «referencia oficial» de «documento oficial de origen»; la fecha mostrada es la de la referencia/recopilación, no la del curso.
8. Nada de copy de desarrollo (`npm run …`, rutas `data/…`) en pantallas de usuario.
9. Cifras y fechas dependientes de datos se calculan; no se fijan en el copy.

### 3.3 Flujos y pantallas

- **Inicio**: titular «¿Te acercas al último corte?»; subtítulo con «cortes publicados donde hay datos»; accesos y leyendas con glosario; mapa con leyenda `Sin datos o 0 ciclos` y tooltip «Rango de cortes publicados»; familias «Sin datos · N oficiales».
- **Comunidad**: cabecera con «Curso(s) de referencia» y «fecha de la referencia», badge de escala real o «Varias escalas», rangos por grado con su escala y nota de rango orientativo, aviso de baremo. Tabla con cabecera «Último corte» y resumen «N superan el último corte / N cerca del corte (±0,5) / N por debajo del último corte / N sin corte numérico o sin datos publicados». Ficha con «Último corte publicado», curso y escala junto a la cifra, comparación sin duplicar la diferencia, aviso de conversión proporcional si la nota viene de otra escala, desglose por vías, histórico con copy condicional y bloque de fuente/procedencia diferenciado.
- **«Mi nota»**: el interruptor y el slider usan la escala activa; se indica explícitamente que la nota se escribe en esa escala, que el resultado es orientativo y que al cambiar de grado la escala puede cambiar y la nota se recoloca. El bloque compacto de la hoja de filtros incluye la leyenda de colores y el aviso.
- **Comparador**: fila «Último corte publicado», insignia «Último corte más bajo» con nota sobre normalización orientativa, «Curso de referencia», «Fecha de la referencia», estados vacíos de histórico y tendencia precisos. El dock muestra el estado no numérico cuando no hay cifra y añade `title` con curso y escala.
- **Buscador**: subtítulos con «Sin datos publicados», «cursos» cuando hay varios y «ciclos con cortes publicados».
- **Catálogo, fuentes, estados vacíos**: glosario, números dinámicos (ciclos, comunidades, fecha de consulta a TodoFP) y enlaces a `/fuentes` en lugar de comandos de desarrollo.
- **Móvil/escritorio**: los textos nuevos caben en los bloques existentes; en móvil el bloque compacto de nota añade una línea de aviso; la cabecera de comunidad pliega el baremo igual que antes. No se añaden controles ni rutas nuevas.

### 3.4 Casos límite tratados

- Nota exactamente igual al corte (`diferencia === 0`): «Tu nota coincide con el último corte publicado».
- Nota en escala distinta a la del registro: se marca `escalaConvertida`, se muestra la nota equivalente en la escala del registro y se avisa de que los baremos no son equivalentes.
- Registros sin corte numérico: `Plazas vacantes`, `Por prioridad`, `Sin datos publicados`; no se inventa comparación y el resumen los cuenta aparte.
- Comunidades con varias escalas o varios cursos: badge «Varias escalas», rango con escala o base 10 y aviso de normalización orientativa.
- Histórico vacío: copy «Las fuentes cargadas no incluyen cortes de cursos anteriores…»; en comparador «Sin datos publicados de cursos anteriores.».
- Fechas de recopilación vs. fechas de documento oficial: etiqueta «Fecha de la referencia» y nota aclaratoria.

### 3.5 Accesibilidad

- `aria-label` de switches, sliders, mapa y regiones actualizados al glosario («Comparar mi nota con el último corte publicado», «Mi nota en la escala sobre X», «Escala del último corte publicado: sobre X»).
- El tooltip de escala ya no dice «Pulsa» (no se abre con clic): usa «Más información»; el dato esencial (escala) es texto visible (`Sobre X` o `/X` en filas).
- Sparkline/TrendChart amplían su texto alternativo con «últimos cortes publicados» y, en Sparkline, la escala.
- Se mantiene el aviso textual además del color (verde/ámbar/rojo siempre acompañados de etiqueta).

## 4. Propuesta técnica

- **Nuevo módulo `src/lib/copy.ts`**: constantes puras sin Zod ni React (`TERMINOS`, `AVISO_ORIENTATIVO`, `AVISO_ORIENTATIVO_CORTO`, `AVISO_BAREMO`, `AVISO_ESCALA_CONVERTIDA`, `ETIQUETAS_COMPARACION`). Importable en cliente, servidor y tests; impacto en bundle mínimo (<1 KB).
- **`src/types/fp.ts`**: `ComparacionNota` añade `escalaConvertida: boolean` y `notaEnEscala: number | null`.
- **`src/lib/fp-utils.ts`**: `compararNotaConUsuario` usa `ETIQUETAS_COMPARACION`, genera detalles orientativos, resuelve la coincidencia exacta y marca la conversión de escala.
- **`src/lib/constants.ts`**: `ESTADO_LABEL`, `ESTADO_DESCRIPCION` y `SORT_LABEL` actualizados.
- **Componentes cliente**: `FilterBar`, `ResultsTable`, `DetailSheet`, `CompareView`, `CompareDock`, `CommunityExplorer`, `SpainMap`, `CatalogoCiclos`, `Sparkline`, `TrendChart`, `HomeHero`, `HomeExplorer`, `FamilyGrid`, `Badges` (nuevo `VariasEscalasBadge`).
- **Componentes servidor y metadatos**: `CommunityHeader`, `EmptyCommunity`, `Footer`, páginas `layout`, `page`, `comunidades`, `comunidades/[slug]`, `ciclos`, `fuentes`, `comparar`, `not-found`.
- **Datos**: `src/data/ccaa-metadata.ts` (texto de baremo general y motivos sin notas); `src/data/repository.ts` (subtítulos de búsqueda, `getFechaCatalogo()`).
- **Estado URL/localStorage**: sin cambios. `Mi nota` sigue en query (`nota`) y comparador en `localStorage` (`cortefp-compare-v1`); no se persiste ningún dato personal nuevo.
- **Rendimiento y presupuesto JS**: sin dependencias nuevas; sin librerías de i18n; los textos están en módulos tree-shakeables o cadenas literales. No se añaden efectos ni re-renders; `VariasEscalasBadge` reutiliza Radix Tooltip ya presente.
- **Cableado pendiente**: no aplica con otras mejoras; no se añaden rutas nuevas.

## 5. Datos y fuentes necesarios

- No se requieren datos nuevos para esta mejora. Se usan `admision.curso`, `admision.escalaMaxima`, `admision.adjudicacion`, `admision.fuente` y `meta.portalAdmision` ya presentes.
- Para distinguir procedencia se compara `admision.fuente.url` con `meta.portalAdmision.url` (documento oficial concreto vs. referencia de comunidad). Si en el futuro se quiere una etiqueta explícita por registro, conviene añadir `origen` (`oficial_documento` | `compilado`) y separar `fechaDato` de `fechaConsulta` en el esquema; hoy `fechaActualizacion` mezcla ambas semánticas (2026-12-14 en registros compilados de cursos 2023-2024).
- Los textos de baremo de `ccaa-metadata.ts` son resúmenes estáticos: se han marcado como orientativos y remitidos a la convocatoria oficial. Si se actualizan baremos por curso, conviene versionarlos por curso.

## 6. Riesgos y mitigaciones

- **Precisión orientativa**: el umbral ±0,5 es una heurística absoluta en la escala del registro; en escalas 70/80/90 es más estricto que en 10. Mitigación aplicada: se indica «en la escala del registro» y «no una previsión de admisión». Decisión abierta: umbral relativo o configurable.
- **Conversión entre escalas**: `compararNotaConUsuario` convierte proporcionalmente si la nota del usuario está en otra escala; los baremos no son proporcionales (méritos, cupos). Mitigación: `escalaConvertida` + aviso explícito en la ficha con la nota equivalente.
- **Escalas autonómicas**: `meta.escalaHabitual` puede no coincidir con todos los grados; mitigación: badge calculado desde los rangos reales y badge «Varias escalas» + escala por grado.
- **Fechas**: `fechaActualizacion` de datos compilados es fecha de recopilación; mitigación: etiqueta «Fecha de la referencia» y nota; pendiente separar campos en datos.
- **Privacidad**: «Mi nota» no sale del navegador (estado/URL) y comparador en localStorage; sin cambios. Los avisos no introducen analítica ni cookies.
- **Accesibilidad**: se mantiene contraste y texto alternativo; no se depende solo del color. Limitación preexistente: `viewport` bloquea el zoom (`layout.tsx`), decisión de producto que sigue siendo un riesgo WCAG 1.4.4 y conviene revisar en otra mejora.

## 7. Plan de implantación por fases y esfuerzo

| Fase | Trabajo | Esfuerzo |
| --- | --- | --- |
| 1. Auditoría y glosario | Inventario de copy, definición de términos y reglas | 2–3 h |
| 2. Núcleo de comparación y constantes | `copy.ts`, `fp-utils.ts`, `types`, `constants`, tests | 2 h |
| 3. Componentes de comunidad y comparador | `FilterBar`, `ResultsTable`, `DetailSheet`, `CompareView`, `CompareDock`, `CommunityExplorer`, `CommunityHeader`, `Badges`, mapas y catálogo | 5–6 h |
| 4. Metadatos, páginas, estados vacíos y documentos | Páginas, `Footer`, `repository`, `ccaa-metadata`, README/DESIGN | 2–3 h |
| 5. Verificación | typecheck, lint, tests, build y revisión final | 1 h |
| **Total** | | **~12–15 h** |

Implementado en esta iteración: fases 1–5.

## 8. Criterios de aceptación y pruebas

- No queda en `src/` copy visible con «Entras», «entrarías», «Al límite», «Por encima» (como estado de nota) ni «¿Te da la nota?»; comprobado con búsqueda global (`rg`).
- `compararNotaConUsuario` devuelve `Superas el último corte`, `Cerca del último corte` o `Por debajo del último corte`; el caso `diferencia === 0` dice «coincide»; los estados sin corte usan `Plazas vacantes` / `Por prioridad` / `Sin datos publicados`; `escalaConvertida` y `notaEnEscala` se calculan bien. Tests añadidos en `tests/fp.test.ts` (37 tests en total).
- Badges, selector de orden y descripciones de estado usan el glosario centralizado (`tests/fp.test.ts` lo comprueba).
- `npm run typecheck`, `npm run lint`, `npm test` y `npm run build` pasan (evidencia en el commit/entrega).
- Sin dependencias nuevas ni cambios en URL/localStorage.

## 9. Decisiones abiertas / alternativas descartadas

- **Titular de la home**: se eligió «¿Te acercas al último corte?»; alternativa conservadora «¿Cómo se compara tu nota?». Mantener «¿Te da la nota?» se descartó por prometer un sí/no de admisión.
- **Término principal**: «último corte publicado» en lugar de «nota de corte orientativa» o «corte de referencia»; en cabeceras estrechas se acepta «último corte» como forma abreviada. En `<title>` y keywords se conserva «notas de corte» como término de búsqueda, matizado en descripciones y OG.
- **Umbral ±0,5**: se mantiene la lógica numérica existente (solo cambia el copy y se explicita la escala). Alternativa futura: banda relativa (p. ej., 5 % de la escala) o eliminar bandas de color.
- **Normalización a base 10**: se conserva para rangos y comparador, con aviso de que es orientativa; alternativa descartada: ocultar comparaciones entre escalas distintas.
- **Histórico**: no se inventan datos; los textos condicionan («si la fuente los incluye», «cuando constan»). Queda pendiente, si se incorpora histórico real, revisar `TrendChart`/`CompareView` para mostrarlo.
- **Zoom bloqueado** (`maximumScale: 1`): no se cambia en esta mejora porque es una decisión de producto preexistente; se recomienda revisarla por accesibilidad.
