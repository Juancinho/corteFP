# «Mi lista de preferencias»: simulador de preinscripción

> **Tipo:** análisis y propuesta funcional/técnica. **No implementa código.**
> **Fecha:** 15/12/2026. **Repositorio analizado:** worktree `t3/analyze-preferences-list` (rama creada desde `main`, commit `7ba3251`).
> **Fuentes web consultadas:** 15/12/2026 (ver §5.3).
>
> **Estado (15/12/2026 tras implementar):** implementado en la rama `t3/analyze-preferences-list` con estas diferencias respecto al análisis inicial: (a) cuando la lista está llena, los botones de añadir de la tabla y la ficha se deshabilitan con explicación (igual que el comparador) en lugar de mostrar un aviso al pulsar; (b) el puente con el comparador incluye «Guardar en mi lista» en `/comparar` y «Pasar las N opciones de mi comparador» en el estado vacío, pero no una casilla «Comparar» por elemento; (c) la copia de seguridad JSON y el botón «Actualizar cortes» quedan pendientes como mejoras posteriores; (d) el valor del parámetro `l` con 20 claves mide 341 caracteres (343 contando `l=`).

---

## 1. Resumen ejecutivo y recomendación

**Recomendación:** construir «Mi lista de preferencias» como una funcionalidad **separada del comparador**, en una ruta nueva `/mi-lista`, con su propio proveedor y su propia clave de `localStorage` (`cortefp-lista-v1`). El comparador actual (`/comparar`, máximo 4, `cortefp-compare-v1`) se mantiene intacto salvo la extracción de la validación ligera a un módulo compartido y la incorporación de un segundo botón de añadido en la tabla y en la ficha.

La lista guarda **hasta 20 preferencias ordenadas**. Cada preferencia es una instantánea de un registro concreto (**centro + ciclo + modalidad + turno + vía de acceso**, con su curso y adjudicación) y se identifica con una **clave estable nueva** (`p-…`, 16 caracteres) que excluye curso y adjudicación para que los enlaces compartidos sobrevivan al cambio de curso. El margen frente al último corte se calcula **solo en la escala propia del registro**, con una nota por escala: una común sobre 10 y una por comunidad para los baremos compuestos (Madrid 28, La Rioja 70/80/90, Castilla y León 26/16, Cataluña 17, Ceuta y Melilla 22, Castilla-La Mancha 22). No se convierte linealmente entre baremos aditivos.

El orden se cambia con **botones «Subir» y «Bajar»** (teclado, lector de pantalla, un solo puntero; obligatorio para WCAG 2.2 AA, SC 2.5.7) y, además, **arrastrando el asa** con Pointer Events (ratón y táctil). El PDF se resuelve con **hoja de impresión (`@media print`) + `window.print()`**, sin librerías. Compartir usa una **URL corta con claves compactas** (`/mi-lista?l=1.p-…,p-…`, unos 385 caracteres con 20 elementos) que se resuelven contra los datos vigentes mediante un endpoint `GET /api/lista`; si una clave ya no existe, se muestra como no disponible y no rompe la importación. La lista local y las notas **nunca salen del dispositivo** salvo que la persona comparta el enlace o imprima el PDF. **Cero dependencias nuevas.**

| Decisión solicitada | Recomendación | Motivo breve |
| --- | --- | --- |
| ¿Lista separada o evolución del comparador? | **Lista separada** que convive con el comparador; puente entre ambos en fase posterior | El comparador es una rejilla horizontal de 4 columnas (`CompareView.tsx:117-119`) y un `+` con semántica de selección; mezclarlo con orden y 20 elementos rompe su UX y su formato guardado |
| Límite | **20 elementos** (`MAX_LISTA = 20`) | Suficiente para una preinscripción realista, trivial de renderizar y de compartir; constante configurable, no es un límite normativo |
| Unidad guardada | **Oferta + vía** (centro, ciclo, grado, modalidad, turno, vía) | El corte depende de la vía; evita duplicados entre adjudicaciones y cursos |
| Clave estable | `p-` + doble FNV-1a de 32 bits (14 caracteres base 36) sobre la clave funcional sin curso ni adjudicación | Estable entre cursos y rondas; 0 colisiones comprobadas en los 23.974 registros actuales |
| Ordenación accesible | **Botones Subir/Bajar** (siempre visibles) + **arrastre por asa** con Pointer Events + región `aria-live` | Cumple SC 2.5.7 (alternativa sin arrastre con un solo puntero) y 2.1.1 sin añadir librería |
| Margen con escalas distintas | **Nota por escala** (`10` común; `comunidadId:escala` para escalas ≠ 10); margen solo en la escala del registro | Los baremos de 16, 17, 22, 26, 28, 70, 80 y 90 no son proporcionales a 10; convertir induce a error |
| PDF | **Impresión del navegador con CSS de impresión** | 0 KB de JS, texto seleccionable, accesible, A4 y sin mantener una maqueta paralela |
| Compartir | **URL `?l=1.<clave>.<clave>…` + `GET /api/lista`**; no incluye notas; vista previa antes de importar; copia JSON en fase posterior | URL corta, sin backend de almacenamiento, resistente a registros desaparecidos |
| Ruta | **`/mi-lista`** | Clara, en español como el resto (`/comparar`, `/ciclos`, `/fuentes`) |
| Dependencias nuevas | **Ninguna** | El presupuesto de JS del proyecto es explícito (`README.md:352`) |

**Esfuerzo estimado:** 9–13 días-persona ideales (1 desarrollador con contexto del repo), de los cuales el MVP (fases 0–3: lista local, orden, notas/margen y PDF) son 4,5–6,5 días y compartir + puente con el comparador y copia JSON añaden 4–6 días. Detalle en §7.

---

## 2. Estado actual relevante

### 2.1 Comparador actual

- **Estado y persistencia.** `src/components/providers/CompareProvider.tsx` define `MAX_COMPARE = 4` (línea 22), `STORAGE_KEY = "cortefp-compare-v1"` (línea 23) y guarda un **array plano** de `CompareItem` (`id`, `comunidadId`, `comunidadNombre`, `registro` completo; tipo en `src/types/fp.ts:456-466`). La hidratación se hace en un `useEffect` inicial (líneas 139-146) y la escritura en otro `useEffect` con `try/catch` silencioso (líneas 148-155): si `localStorage` falla, el comparador sigue en memoria.
- **Validación ligera.** `esRegistroAdmision` (líneas 34-70) comprueba tipos básicos sin Zod, deliberadamente, para no meter ~120 KB de esquema en cliente (comentario en líneas 29-33). `leerGuardado` (líneas 87-130) descarta la entrada si no valida, recorta a 4 (`parsed.slice(0, MAX_COMPARE)`, línea 95), **confía en `candidato.id` si es una cadena no vacía** (líneas 107-110), deduplica por `id` (línea 111) y normaliza `isSampleData`.
- **Acciones.** `toggleItem` añade o quita (líneas 210-239); si está lleno avisa «El comparador admite 4 elementos…» (líneas 218-224). `removeItem` y `clear` guardan el estado anterior en `ultimoRetiradoRef` y muestran un aviso con «Deshacer» durante 5 s (líneas 164-168 y 201-208). `undo` solo permite **un nivel** de deshacer y no persiste tras recargar.
- **Sin sincronización entre pestañas** (no hay listener de `storage`) y **sin versión dentro del JSON** (la versión está solo en el nombre de la clave).
- **UI del comparador.** `CompareDock` (`src/components/fp/CompareDock.tsx`) es un dock inferior Glisse con chips **sin orden ni arrastre** (líneas 104-147), se oculta solo en `/comparar` (líneas 20-23) y se carga de forma diferida en `AppProviders.tsx:11-32` solo cuando hay elementos o aviso de vaciado. `CompareView` (`src/components/fp/CompareView.tsx`) pinta una rejilla con columna de etiquetas fija y hasta 4 columnas (`columnas`, líneas 117-119), estado vacío (líneas 60-97), aviso de datos de ejemplo (líneas 174-182) y «corte más bajo» normalizando a base 10 y solo con mínimo único (líneas 104-115). La página `/comparar` (`src/app/comparar/page.tsx`) es estática.

### 2.2 Puntos de entrada actuales

- **Tabla de resultados** (`src/components/fp/ResultsTable.tsx`): botón `+`/check en cada fila, en escritorio (líneas 569-599) y en móvil (líneas 642-663), con `aria-pressed`, `aria-label` descriptivo y `disabled={compareFull && !seleccionado}`. La columna de escritorio mide un 6 % (línea 419). No existe ninguna acción de lista.
- **Ficha lateral** (`src/components/fp/DetailSheet.tsx`): CTA fija al pie con `GlassButton` de Glisse que alterna «Añadir al comparador» / «En el comparador · quitar» y se deshabilita con «Comparador lleno (4/4)» (líneas 613-636), más un enlace «Ver comparador» oculto en móvil.
- **Orquestación** (`src/components/fp/CommunityExplorer.tsx:212-217` y `334-339`): lee `useCompare`, construye `compareIds` y pasa `compareIds`, `compareFull` y `onToggleCompare` a `ResultsTable` y `DetailSheet`.
- **Navegación:** `FloatingNavbar.tsx:14-21` solo tiene «Inicio» y «Comparar»; el badge de contador del comparador está en líneas 64-71. El footer enlaza «Mi comparador» (`Footer.tsx:55-61`). A 320 px la navbar ya va justa (el toggle de tema se oculta por debajo de 390 px, `FloatingNavbar.tsx:87-89`).
- **Providers** (`AppProviders.tsx:34-51`): `Theme → Ambient → GlobalSearch → Compare → Tooltip → children + CompareDockHost`.

### 2.3 Identificadores y datos

- **Id actual de registro** (`src/lib/fp-utils.ts:38-69`): `buildRegistroId` = `r-` + FNV-1a de 32 bits en base 36 sobre `getClaveUnicaRegistro`, que concatena normalizados `comunidadId | codigoCentro | codigoCiclo | modalidad | turno | curso | adjudicacion | viaAcceso`. Se usa en servidor (`prepararRegistros`) y en cliente al descomprimir el payload (`src/lib/payload.ts:274-278`), y como `?registro=` en las fichas (`CommunityExplorer.tsx:154-161` y `282`).
- **Comprobación propia sobre `data/ccaa/*.json` (15/12/2026):** 23.974 registros → 23.974 ids únicos (`r-…`), **0 colisiones**, longitudes de 6 a 9 caracteres (7 de 6, 324 de 7, 11.936 de 8 y 11.707 de 9). El id cambia si cambia el curso, la adjudicación, la vía o los códigos; los códigos `EDU-` son hashes SHA-1 de nombre + localidad (centro) o nombre del ciclo (`scripts/scrape-educaweb.mjs:209-234`), por lo que también cambian si se renombra el centro o el ciclo.
- **Volumen y forma de los datos:** 23.974 registros en 16 comunidades (Asturias, Extremadura y País Vasco sin datos; `README.md:194-212`, `tests/fp.test.ts:329-357`). Recuento propio: 13.959 ofertas distintas (centro + ciclo + modalidad + turno + curso; mediana 1 fila, máximo 8, media 1,72) y 13.193 pares centro + ciclo. Tamaño JSON de un registro: media 695 B, máximo 955 B → una lista de 20 elementos ocupa ~15–20 KB, muy lejos de la cuota de `localStorage`.
- **Escalas presentes (recuento propio):** 10 (17.416 registros), 16 (1.468), 17 (1.906), 22 (115), 26 (1.176), 28 (1.667), 70 (70), 80 (75) y 90 (81). La tabla de baremos está en `README.md:176-188` y los textos por comunidad en `src/data/ccaa-metadata.ts:46-59` (`sistemaBaremo`).
- **Cursos distintos:** Canarias y Galicia traen 2023-2024; la mayoría 2025-2026; Castilla-La Mancha (Especialización) 2026-2027 (`README.md:194-212`, `tests/fp.test.ts:526-546`). «Último corte» no significa el mismo curso en todas las comunidades.
- **Registros sin nota numérica:** 0 en los datos actuales, aunque el esquema admite `sin_corte_vacantes`, `por_prioridad` y `sin_datos_publicados` con `notaCorte: null` (`src/types/fp.ts:123-179`). La lista debe soportarlos aunque hoy no aparezcan.

### 2.4 «Mi nota», escalas y margen

- `compararNotaConUsuario(registro, notaUsuario, escalaUsuario, activo)` (`src/lib/fp-utils.ts:155-223`) devuelve estado (`verde` ≥ +0,5; `ambar` entre −0,5 y +0,5; `rojo` < −0,5; `sin_corte`; `inactivo`), diferencia redondeada a 2 decimales y textos. **Si las escalas no coinciden, convierte proporcionalmente** (`notaEnEscala = notaUsuario * escalaMaxima / escalaUsuario`, líneas 194-196); el test `tests/fp.test.ts:175-180` consolida esa regla.
- En la ficha de comunidad, «Mi nota» vive **solo en la URL** (`nota`, `grado`, etc.; `CommunityExplorer.tsx:94-99`, `267-287`) y la escala del slider se deriva del grado seleccionado (`getEscalaParaGrado`, `fp-utils.ts:294-299`). No se persiste en `localStorage` ni se comparte entre comunidades.
- `CompareView` muestra «Equivale a X sobre 10» para escalas ≠ 10 (líneas 299-303) y calcula el corte más bajo normalizando linealmente a base 10 (líneas 104-115). Es una equivalencia aritmética, no una conversión de baremo.

### 2.5 Rendimiento, estilos, accesibilidad y pruebas

- **Presupuesto JS:** el proyecto evita Zod en cliente, limita Motion a rutas que animan, carga el dock bajo demanda y documenta ~1,39 MB decodificados y 14 scripts iniciales en Galicia (`README.md:352`). `layout.tsx` importa Glisse y fuentes; no hay `node_modules` en este worktree, así que **no se ha ejecutado build ni medición**.
- **CSS global:** `src/app/globals.css` define tokens claro/oscuro, `.data-sheet`, `.panel`, `.tnum`, estilos de comparación `.score-*` y `.result-row[data-score]` (líneas 843-899) y reglas de `prefers-reduced-motion` (líneas 935-957). **No existe ningún `@media print` ni clase `print:` en `src/`.**
- **Accesibilidad:** auditoría axe con 0 violaciones y navegación por teclado documentada (`README.md:362-370`). El viewport bloquea el zoom por decisión de producto (`layout.tsx:84-94`). Los botones de la tabla miden 32 px en escritorio y 36 px en móvil; los CTA de hojas usan 44 px.
- **Pruebas:** Vitest en entorno `node` (`vitest.config.mts:10-13`), sin jsdom ni Testing Library; 36 pruebas en `tests/fp.test.ts` (esquema, comparación, filtros, payload, datos reales, catálogo, fuentes).

### 2.6 Limitaciones concretas que condicionan el diseño

1. El comparador no tiene orden ni notas; su tabla de 4 columnas no escala a 20.
2. El id de registro incluye curso y adjudicación: **no es una clave estable entre cursos** para enlaces guardados o compartidos.
3. «Mi nota» no persiste y está ligada a una única escala; una lista mezcla comunidades con baremos muy distintos.
4. `CompareProvider` no sincroniza pestañas y su `catch` de escritura es silencioso.
5. `CompareDock` solo se oculta en `/comparar`; si no se toca, aparecería también sobre `/mi-lista`.
6. No hay estilos de impresión ni endpoint para resolver registros por clave.
7. `leerGuardado` del comparador confía en el `id` guardado; en la lista conviene recalcular siempre las claves a partir de la instantánea.

---

## 3. Propuesta funcional

### 3.1 Concepto: dos herramientas que se complementan

| | Comparador (existente) | Mi lista de preferencias (nueva) |
| --- | --- | --- |
| Pregunta que responde | «¿En qué se diferencian estas 4 opciones?» | «¿En qué orden las pediría y qué margen tengo en cada una?» |
| Tamaño | 4 | 20 |
| Orden | No (orden de añadido) | **Sí, explícito y persistente** |
| Notas del usuario | No | Por escala, opcionales |
| Salida | Comparación lado a lado | PDF imprimible y enlace para compartir |
| Almacenamiento | `cortefp-compare-v1` (sin tocar) | `cortefp-lista-v1` |
| Ruta | `/comparar` | `/mi-lista` |

Ambas comparten la instantánea del registro, la validación ligera y los avisos con «Deshacer». El puente implementado incluye «Guardar en mi lista» en `/comparar` y «Pasar las N opciones de mi comparador» en el estado vacío de `/mi-lista`; comparar una selección de la lista queda como mejora posterior.

### 3.2 Ruta y navegación

- Ruta **`/mi-lista`**, página estática (SSG) con `metadata` propia y `robots: { index: false, follow: true }` para que los enlaces compartidos no se indexen.
- **Navbar:** añadir «Mi lista» después de «Comparar», con badge de contador igual que el comparador (`FloatingNavbar.tsx:64-71`). A 320–360 px hay que verificar que quepa; si no, la marca ya es un enlace a Inicio (`FloatingNavbar.tsx:38-45`) y se puede quitar el texto «Inicio» o compactar paddings. Esta comprobación es parte de la fase 1.
- **Footer:** enlace «Mi lista de preferencias» junto a «Mi comparador».
- **Dock:** ocultar `CompareDock` también en `/mi-lista` (`CompareDock.tsx:20-23`) para no tapar el final de la lista ni imprimirse; el acceso al comparador queda en la navbar con su contador.

### 3.3 Añadir y quitar desde la app

- **Ficha lateral (`DetailSheet`):** pie con dos acciones visibles:
  - Primaria actual: «Añadir al comparador» / «En el comparador · quitar» (sin cambios de comportamiento).
  - Secundaria nueva: «Añadir a mi lista» / «En tu lista · quitar». En móvil, el pie pasa a dos filas (primaria y secundaria, ambas de 44 px) manteniendo «Ver comparador» solo en escritorio.
  - Si la lista está llena y el elemento no está en ella, el botón se deshabilita con el texto «Lista llena (20/20)» y un `aria-label`/`title` que explica el motivo (igual que el comparador). El proveedor mantiene además el aviso «Tu lista está llena (20/20)…» como salvaguarda.
- **Tabla de resultados:** segunda acción por fila, icono `ListPlus` (añadido) / `ListChecks` (ya en la lista) junto al `+` del comparador, con `aria-pressed`, `aria-label` («Añadir {ciclo} de {centro} a mi lista» / «Quitar … de mi lista») y 36–40 px de objetivo táctil. En escritorio la columna de acciones pasa de 6 % a ~10 %; en móvil los dos botones van juntos arriba a la derecha y el título mantiene `flex-1 min-w-0`.
- **Semántica:** pulsar sobre un elemento ya guardado lo quita (igual que el comparador) y ofrece «Deshacer» durante 5 s. Un elemento nuevo se añade **al final** (menor preferencia) y se anuncia «Añadido a tu lista (3/20) · posición 3».
- **Deduplicación:** se hace por `clave` (misma oferta y vía). Si se añade una fila de la misma oferta y vía con otra adjudicación o curso, se actualiza la instantánea en su posición actual en lugar de duplicar.

### 3.4 Página `/mi-lista`

**Cabecera.** Migas `Inicio › Mi lista de preferencias`; `h1` «Mi lista de preferencias»; entradilla: «Ordena por preferencia los ciclos y centros que te interesan y comprueba tu margen respecto a la última nota de corte publicada. Se guarda solo en este dispositivo; no hace falta registrarte». Línea de estado: «8 de 20 · guardada en este dispositivo».

**Barra de acciones.**
- «Compartir lista» (abre diálogo con enlace, copiar y compartir nativo si existe).
- «Imprimir o guardar en PDF» (ayuda breve: «Se abrirá el diálogo de impresión; elige “Guardar como PDF”»).
- «Vaciar lista» (pide confirmación en diálogo y ofrece «Deshacer» 5 s; se guarda también el estado de las notas para restaurarlas).

**Notas por escala.** No se muestra un formulario con todas las escalas posibles, sino:
- En cada elemento sin nota para su escala, la celda de margen muestra un campo compacto «Tu nota sobre 28» con botón «Guardar» (acepta coma decimal, p. ej. `21,44`; rechaza fuera de rango con mensaje).
- En la cabecera, un resumen de notas introducidas («Tus notas: sobre 10 → 7,40 · Madrid sobre 28 → 21,30») con opción de editarlas o quitarlas.
- Ayuda por escala (constante `ESCALA_AYUDA`): p. ej. «Sobre 28: baremo de Madrid (nota media más méritos). No convertimos notas entre baremos.» Para las escalas compuestas se puede enlazar a la ficha de la comunidad, donde ya se explica el `sistemaBaremo`.

**Anatomía de cada elemento** (`<ol>` semántico, filas dentro de `.data-sheet`, sin tarjetas apiladas):
1. **Asa de arrastre** (solo puntero; `aria-hidden`, `tabIndex={-1}`) y **número de posición** grande y tabular.
2. **Identidad:** nombre del ciclo (enlace «Abrir ficha» a `/comunidades/{comunidadId}?registro={id}`), grado · familia; centro; localidad, provincia; modalidad · turno; vía de acceso; punto de color y nombre de comunidad.
3. **Corte:** cifra grande `formatNota(nota)` con `/escala` (siempre visible en la lista aunque sea 10, para evitar ambigüedad), «Curso 2025-2026 · Adjudicación publicada» cuando sea excepción, y fecha de actualización de la fuente. Si no hay corte numérico: `—` + `EstadoBadge` + explicación. Si es dato de ejemplo: aviso visible.
4. **Margen:** si hay nota para su escala: chip textual + cifra (`Entras · +1,24 sobre el corte`, `Al límite · −0,20`, `Por encima · el corte queda 0,84 por encima`), reutilizando `compararNotaConUsuario` y las clases `score-*`. Si no hay nota: campo compacto de nota. Si no hay corte: «Sin nota de corte numérica: no hay margen que calcular».
5. **Acciones:** «Subir», «Bajar» (siempre visibles; `aria-disabled` en los extremos para no perder el foco) y «Quitar». La selección de elementos para comparar queda pendiente.

**Estados vacíos.**
- Lista vacía: icono, «Tu lista de preferencias está vacía», explicación de cómo añadir desde cualquier tabla o ficha y dos CTA: «Explorar el mapa» y «Buscar un ciclo». Si el comparador tiene elementos, tercera acción «Pasar las N opciones de mi comparador» (implementada).
- Lista compartida sin resolver / enlace inválido: ver §3.7.
- Sin resultados no aplica (no hay búsqueda en esta página).

### 3.5 Ordenación accesible

- **Botones «Subir» y «Bajar»** por elemento, siempre presentes, con objetivo táctil de 44 px. Son la vía principal para teclado, lectores de pantalla y personas que no pueden arrastrar. En los extremos se usa `aria-disabled="true"` y el manejador no hace nada (el botón sigue siendo enfocable; no se pierde el foco como ocurre con `disabled`). Tras mover, el foco permanece en el botón pulsado porque la clave de React es `clave` y el nodo se reordena con el elemento.
- **Arrastre con puntero** desde el asa, con Pointer Events y `setPointerCapture`:
  - Ratón: `cursor: grab/grabbing`; táctil: `touch-action: none` **solo en el asa**, de modo que el resto de la fila sigue desplazando la página.
  - Al iniciar, se marca la fila arrastrada (borde y elevación ligera, sin sombra apilada), se calcula el índice destino con los puntos medios de las filas y se muestra una línea indicadora; el orden se consolida al soltar (o en vivo con transformaciones, según presupuesto de la fase 2).
  - Auto-scroll cerca de los bordes superior/inferior con `requestAnimationFrame`.
  - `Esc` o soltar fuera cancela y devuelve la lista a su orden inicial.
  - `prefers-reduced-motion`: sin animaciones de desplazamiento; la fila simplemente cambia de sitio.
- **Anuncios:** región `role="status" aria-live="polite"` única que anuncia ««Desarrollo de Aplicaciones Web · IES Las Musas» movida a la posición 2 de 8» tras cada movimiento (botón o arrastre). No se anuncia cada `pointermove`.
- **Ayuda visible:** «Para cambiar el orden, usa las flechas de cada elemento o arrastra desde el asa.»

### 3.6 Margen frente al último corte

- **Unidad de comparación:** `notaUsuario` se introduce en la **misma escala** que el registro; se llama a `compararNotaConUsuario(registro, nota, escalaMaxima, true)`, de modo que no se activa la conversión proporcional de `fp-utils.ts:194-196`.
- **Clave de nota (`claveNota`):**
  - `"10"` si `admision.escalaMaxima === 10` (la nota sobre 10 es común a todas las comunidades con escala 10).
  - `"{comunidadId}:{escalaMaxima}"` si la escala es distinta de 10 (p. ej. `madrid:28`, `la-rioja:70`, `castilla-y-leon:16`, `cataluna:17`, `ceuta:22`, `castilla-la-mancha:22`). Así se evita que un mismo 16 de Madrid Grado Básico se compare con el 16 de Castilla y León Grado Medio, o un 22 de Ceuta con el 22 de Especialización de Castilla-La Mancha.
- **Umbrales:** se conservan los actuales (±0,5 en la escala del registro: verde ≥ +0,5, ámbar entre −0,5 y +0,5, rojo < −0,5) para que el resultado coincida con la ficha de comunidad cuando se usa la misma nota. Se indica en la ayuda que la banda son 0,5 puntos de esa escala (en `/28` es más estrecha en términos relativos que en `/10`); cambiarla a un porcentaje de la escala es una decisión abierta (§9).
- **Sin conversión entre baremos:** no se muestra «equivale a X sobre 10» en la lista ni en el PDF para escalas compuestas; el margen solo aparece si existe nota para la `claveNota` del registro. Si el usuario tiene 8/10 en Cataluña y quiere comparar con un corte sobre 17, introduce su nota resultante sobre 17 (la ayuda recuerda que Cataluña multiplica por 1,7 cuando la modalidad o familia es preferente).
- **Registros sin corte numérico:** se muestran con su estado y sin margen; nunca se tratan como 0.
- **Curso y vigencia:** cada fila muestra el curso del corte y la fecha de la fuente; el PDF añade una nota de que los cursos no son homogéneos entre comunidades. No se presenta como «probabilidad de entrar»: el texto dice «según el último corte publicado».

### 3.7 Compartir

**Formato del enlace.** `/mi-lista?l=1.p-abc123def4567,p-xyz…` → parámetro `l` = versión (`1`) + lista de claves separadas por comas. Las claves son opacas (no contienen nombres ni notas). Con 20 claves el valor de `l` mide 341 caracteres (343 con `l=`) y la URL completa queda por debajo de 450 caracteres, lejos de los límites prácticos de navegadores y mensajería. No se incluyen las notas del usuario.

**Emisor (diálogo «Compartir lista»):**
- Campo de solo lectura con la URL generada y botón «Copiar enlace». Si `navigator.share` existe y está en contexto seguro, botón principal «Compartir…» con `{ title, text, url }`; si la persona cancela (`AbortError`), no se muestra error (MDN, `Navigator.share`). Sin API de portapapeles o si falla, se muestra la URL seleccionable y la instrucción «Copia el enlace».
- Confirmación accesible «Enlace copiado» en la región de estado.
- Si la lista está vacía, el botón está deshabilitado con explicación.
- Aviso en el propio diálogo: «Quien abra el enlace verá tu lista ordenada. Tu nota no se incluye.»

**Receptor (`/mi-lista?l=…`):**
1. Al montar, se decodifica `l` de forma estricta (versión, regex de clave, máximo 20, duplicados colapsados, orden conservado). Si no hay ninguna clave válida o la versión es desconocida: aviso «Este enlace no contiene una lista válida o es de una versión más reciente» y opción de descartarlo, sin tocar la lista local.
2. Se llama a `GET /api/lista?c=clave1,clave2,…` (con `AbortController`). Mientras carga, esqueleto en la franja de vista previa; si falla, «No hemos podido cargar la lista compartida» + «Reintentar» (la lista local sigue intacta).
3. Se muestra una **franja de vista previa** (no se importa sola): «Lista compartida · 8 elementos» con el orden recibido; los resueltos aparecen con sus datos actuales y los no disponibles como «Ya no está disponible en los datos actuales (clave p-…)», sin romper el resto. Botones:
   - **«Añadir a mi lista»**: añade al final los resueltos que falten, respeta duplicados (se saltan) y el límite de 20; informe «Se añadieron 5; 2 ya estaban en tu lista; 1 ya no está disponible».
   - **«Sustituir mi lista»** (solo si la lista local tiene elementos): confirmación previa; la lista anterior queda en «Deshacer» 5 s.
   - **«Descartar»**: limpia el parámetro `l` de la URL con `history.replaceState`.
4. Tras importar o descartar se limpia `?l=` para que recargar no repita la vista previa. Ninguna de estas acciones modifica `localStorage` ajeno (el comparador no se toca).

**Compatibilidad hacia atrás:** si un registro desaparece o cambia su clave, el enlace sigue funcionando para el resto y lo indica con claridad. Si la lista no tiene ningún elemento resoluble, la vista previa lo dice y ofrece «Descartar» (no crea una lista vacía).

### 3.8 Exportar a PDF (imprimible)

- Botón **«Imprimir o guardar en PDF»** que hace `window.print()` (MDN: abre el diálogo de impresión y se bloquea mientras está abierto). No genera un archivo descargable directo: en el diálogo se elige «Guardar como PDF»; el nombre del archivo lo decide el navegador.
- **Qué se imprime** (solo el documento de la lista, con hoja `@media print`):
  - Cabecera: «Mi lista de preferencias», fecha de generación, número de elementos, resumen de notas introducidas (si las hay).
  - Elementos numerados en orden: ciclo, grado y familia; centro; localidad y provincia; comunidad; modalidad, turno y vía; curso y adjudicación; corte `8,42 / 10` (o `21,44 / 28`); estado de margen si hay nota, con texto además de color; «Dato de ejemplo» si aplica; nombre y URL de la fuente oficial en letra pequeña (URL con `word-break`).
  - Pie: aviso de que las notas son orientativas, de que el curso varía por comunidad y de que la información vinculante es la de la comunidad autónoma; «Generado con CorteFP el 15/12/2026». Opcional: URL del enlace compartido si la lista se va a enviar en papel (decisión abierta).
- **Qué se oculta:** navbar, footer del sitio, dock, fondo ambiental, botones, asas, campos de nota y avisos de interfaz.
- **Reglas de impresión:** forzar paleta clara aunque el tema sea oscuro (sobrescribir tokens en `@media print`); `@page { size: A4; margin: 14mm 12mm }`; `break-inside: avoid` por elemento; `thead { display: table-header-group }` si se usa tabla; sin `line-clamp` ni truncados; bordes y texto en negro/gris (sin depender de fondos de color, que algunos navegadores no imprimen). Si no hay notas: no se imprime el resumen de notas.
- **Por qué no una librería:** `jsPDF`/`html2canvas` añaden decenas o cientos de KB de JS, rasterizan o reconstruyen el texto (peor accesibilidad y selección), obligan a mantener una maqueta paralela y a incrustar fuentes; la impresión del navegador produce PDF vectorial y accesible con 0 KB de JS. Contrapartida: el flujo depende del diálogo del navegador (en iOS Safari se guarda desde la hoja de compartir) → se acompaña de la ayuda textual y se prueba en los tres motores.

### 3.9 Copia de seguridad JSON (pendiente, mejora posterior)

- «Exportar copia (.json)» descarga `{ v: 1, exportadaEl, items, notas }` con las instantáneas completas; «Importar copia» valida, muestra vista previa (mismo patrón que lista compartida) y permite añadir o sustituir. Sirve para cambiar de dispositivo, recuperarse de un borrado de almacenamiento o conservar los cortes de un curso cuando los datos cambien. No es la vía principal de compartir (el PDF y el enlace cubren ese caso).

### 3.10 Estados vacíos y casos límite

| Caso | Comportamiento |
| --- | --- |
| Lista vacía | Estado vacío con CTA; las notas no se muestran |
| Lista llena (20) | Añadir muestra aviso; el elemento nuevo no entra; al quitar uno se libera plaza |
| Añadir duplicado (misma `clave`) | Se quita (toggle) con «Deshacer»; si viene de otra adjudicación/curso, actualiza la instantánea en su posición |
| Mismo centro y ciclo en otro turno o modalidad | Es otra preferencia (clave distinta) |
| Registro sin corte numérico | `EstadoBadge` + explicación; sin margen; se permite en la lista |
| Dato de ejemplo (`isSampleData`) | Badge y aviso; también en el PDF |
| Sin nota para esa escala | Campo compacto de nota; sin margen ni inventado |
| Nota fuera de rango o no numérica | Error en línea («La nota debe estar entre 0 y 28»); no se guarda |
| Nota con coma decimal | Se acepta (`21,44`) y se muestra con `Intl es-ES` |
| Varias escalas en la lista | Una nota por `claveNota`; los elementos sin nota de su escala no usan la de otra |
| Eliminar / vaciar | Aviso con «Deshacer» 5 s; vaciar pide confirmación previa |
| Reordenar en extremos | Botón con `aria-disabled`, sin acción; el foco no se pierde |
| Arrastrar y cancelar | `Esc` o soltar fuera restaura el orden inicial sin aviso de cambio |
| Enlace inválido, versión desconocida o > 20 claves | Se ignoran claves inválidas o sobrantes con aviso; sin claves válidas, mensaje y descartar |
| Clave compartida que ya no existe | Marcador «no disponible»; el resto se importa |
| API caída o sin red | Error con «Reintentar»; lista local intacta |
| `localStorage` bloqueado, lleno o corrupto | La lista sigue en memoria y se avisa («No se puede guardar en este dispositivo…»); corrupción → estado vacío con aviso y opción de importar copia |
| Versión futura del formato (`v: 2`) | No se interpreta ni se sobrescribe; aviso «Actualiza la página para ver tu lista» y escritura deshabilitada |
| Dos pestañas abiertas | Evento `storage`: la otra pestaña refleja los cambios |
| Tema oscuro al imprimir | La hoja de impresión fuerza fondo blanco y texto oscuro |
| Nombres muy largos | En pantalla hasta 2 líneas o truncado con `title`; en impresión sin truncar |
| Sin JavaScript | La página estática muestra la cabecera y un `<noscript>` con «Activa JavaScript para usar tu lista» |
| Usuario con elementos en el comparador entra en `/mi-lista` | El dock no se muestra allí; el contador del comparador sigue en la navbar |

### 3.11 Móvil y escritorio

- **Móvil (< 768 px):** una columna; cada elemento es una fila plana con divisores dentro de `.data-sheet` (siguiendo `DESIGN.md:89` y `DESIGN.md:104-114`), sin tarjetas redondeadas apiladas. Distribución: fila 1 [asa + posición] [título y metadatos] [quitar]; fila 2 [corte + escala + curso] [margen o campo de nota]; fila 3 [Subir] [Bajar] a 44 px. Barra de acciones en dos columnas (Compartir / PDF) y «Vaciar» como acción secundaria. Sin barra fija nueva para no competir con la navbar ni con el dock; margen inferior suficiente.
- **Escritorio (≥ 1024 px):** contenedor `max-w-[980px]` dentro de `.shell`; fila en rejilla `[asa+pos 72px] [identidad 1fr] [corte 170px] [margen 220px] [acciones 132px]`. Asa con hover; el resto de la fila no es arrastrable para no interferir con la selección de texto.
- **Tablet (768–1023 px):** rejilla intermedia de dos bloques (identidad + corte/margen) con las mismas acciones.

### 3.12 Accesibilidad

- **WCAG 2.2 AA:** SC 2.5.7 «Dragging Movements» exige que toda función con arrastre se pueda hacer con un solo puntero y sin arrastrar; los botones Subir/Bajar lo cumplen. La nota de W3C aclara que la equivalencia por teclado no basta por sí sola para 2.5.7, así que se ofrecen ambos: botones (puntero y teclado) y arrastre (puntero).
- **Semántica:** `h1` único, `h2` «Tu lista», `<ol>`/`<li>` con posición textual, campos de nota con `<label>` visible, `inputMode="decimal"`, `autoComplete="off"`, `aria-invalid` y `aria-describedby` para el error; botones con `aria-label` que incluyen ciclo, centro y posición; iconos `aria-hidden`.
- **Foco:** al quitar un elemento, el foco pasa al siguiente elemento (o al anterior / encabezado si era el último); al importar o descartar, foco a la cabecera de la vista previa o a la región de estado; los diálogos (Radix `Dialog`, ya disponible en `src/components/ui/dialog.tsx`) atrapan el foco y cierran con `Esc`.
- **Estado:** una única región `aria-live="polite"` para avisos de añadido/eliminado/orden/copiado/importación; los errores de nota usan `role="alert"` o `aria-describedby`.
- **Color:** los estados de margen llevan texto («Entras», «Al límite», «Por encima») además de color, también en PDF.
- **Movimiento:** sin Motion en esta ruta; transiciones CSS breves y desactivadas con `prefers-reduced-motion` (ya global en `globals.css:935-957`).
- **Táctil:** objetivos ≥ 44 px; asa con `touch-action: none`; el resto de la fila permite scroll.
- **Deuda existente:** el viewport bloquea zoom (`layout.tsx:84-94`), decisión de producto que no cambia esta propuesta; sí se exige reflujo a 320 px y texto al 200 % sin pérdida de contenido.

### 3.13 Textos propuestos (español, segunda persona, verbos concretos)

| Contexto | Texto |
| --- | --- |
| Título / entradilla | «Mi lista de preferencias» · «Ordena por preferencia los ciclos y centros que te interesan y comprueba tu margen respecto a la última nota de corte publicada. Se guarda solo en este dispositivo; no hace falta registrarte.» |
| Estado | «8 de 20 · guardada en este dispositivo» |
| Añadir (ficha) | «Añadir a mi lista» / «En tu lista · quitar» |
| Aviso añadir | «Añadido a tu lista (3/20) · posición 3» |
| Aviso lleno | «Tu lista está llena (20/20). Quita uno para añadir otro.» |
| Aviso quitar / vaciar | «Eliminado de tu lista» + «Deshacer» · «Lista vaciada» + «Deshacer» |
| Confirmar vaciado | «¿Vaciar tu lista? Se quitarán 12 elementos y tus notas.» [Cancelar] [Vaciar] |
| Orden | «Subir {ciclo} de {centro}» / «Bajar …» · «Para cambiar el orden, usa las flechas de cada elemento o arrastra desde el asa.» |
| Anuncio orden | ««{ciclo} · {centro}» movida a la posición 2 de 8» |
| Nota | «Tu nota sobre 28» · ayuda: «Se compara solo con las notas de esta misma escala.» |
| Margen | «Entras · +1,24 sobre el corte» · «Al límite · −0,20» · «Por encima · el corte queda 0,84 por encima» |
| Sin nota / sin corte | «Escribe tu nota sobre 28 para ver el margen» · «Sin nota de corte numérica: no hay margen que calcular» |
| Compartir | «Compartir lista» · «Copiar enlace» · «Enlace copiado» · «Quien abra el enlace verá tu lista ordenada. Tu nota no se incluye.» |
| Vista previa | «Lista compartida · 8 elementos» · «Añadir a mi lista» · «Sustituir mi lista» · «Descartar» · «1 elemento ya no está disponible en los datos actuales.» |
| PDF | «Imprimir o guardar en PDF» · «Se abrirá el diálogo de impresión. Elige “Guardar como PDF”.» |
| Pie del PDF | «Las notas de corte son orientativas, cambian cada curso y pueden variar según la vía y la adjudicación. La información vinculante es la que publica tu comunidad autónoma.» |

---

## 4. Propuesta técnica

### 4.1 Arquitectura y archivos

**Módulos nuevos**

| Archivo | Responsabilidad | Notas |
| --- | --- | --- |
| `src/types/lista.ts` | Tipos `PreferenciaItem`, `ListaGuardada`, `ListaNotice`, resultado de resolución | Solo `import type`; nada de Zod en cliente |
| `src/lib/lista-preferencias.ts` | Lógica pura sin React/DOM: constantes (`MAX_LISTA = 20`, `LISTA_VERSION = 1`, `LISTA_STORAGE_KEY = "cortefp-lista-v1"`, `ESCALA_AYUDA`), `getClavePreferencia`, `getClaveNota`, `crearPreferencia`, `moverElemento`, `insertarPreferencias` (añadir/sustituir con dedupe y límite), `calcularMargen`, `leerListaGuardada`/`serializarLista`, `codificarListaUrl`/`decodificarListaUrl` | Importa solo `@/types/fp-base` y `normalizarTexto`/`compararNotaConUsuario`/`buildRegistroId` de `fp-utils` (sin Zod) |
| `src/lib/registro-validacion.ts` | `esObjeto` y `esRegistroAdmision` extraídos de `CompareProvider.tsx:25-70`, endurecidos con enumerados de `fp-base` y coherencia `estado`/`notaCorte`/`escalaMaxima` | Lo comparten comparador y lista; el formato guardado del comparador no cambia |
| `src/components/providers/ListaProvider.tsx` | Contexto de lista y notas: hidratación, persistencia versionada, `storage` entre pestañas, avisos con «Deshacer» 5 s, acciones `addItem`, `removeItem`, `moveItem`, `clear`, `undo`, `setNota`, `reemplazarLista`, `importarLista` | Patrón de `CompareProvider`, pero con envoltorio versionado y aviso de error de almacenamiento |
| `src/components/lista/ListaView.tsx` | Composición de la página: cabecera de estado, barra de acciones, resumen de notas, vista previa de lista compartida, lista, documento imprimible, estado vacío, diálogos y aviso con «Deshacer» | Sin `motion/react` |
| `src/components/lista/ListaItemRow.tsx` | Fila (`ListaItemRow`): asa + posición, identidad, corte, margen/campo de nota, acciones, arrastre con Pointer Events y auto-scroll; versión impresa (`ListaItemImpreso`) | La versión impresa solo se muestra con `@media print` |
| `src/components/lista/NotaCampo.tsx` | Campo de nota por escala con validación, coma decimal y mensajes | Reutilizable en resumen y por fila |
| `src/components/lista/CompartirListaDialog.tsx` | Diálogo con URL, copiar, `navigator.share`, aviso de privacidad | Usa `src/components/ui/dialog.tsx` |
| `src/components/lista/ImportarListaBanner.tsx` | Vista previa de `?l=`, estados de carga/error/no disponibles, acciones de importación | `history.replaceState` al terminar |
| `src/app/mi-lista/page.tsx` | Página estática, `metadata`, `robots: { index: false, follow: true }`, migas, `<ListaView />` y `<noscript>` | Sin `generateStaticParams` |
| `src/app/api/lista/route.ts` | `GET /api/lista?c=clave1,clave2,…` → registros vigentes o `no_disponible` | `dynamic = "force-dynamic"`, cabeceras de caché tipo `/api/busqueda` |
| `tests/lista-preferencias.test.ts` | Pruebas unitarias de la lógica pura, codec, almacenamiento, margen y resolución | Entorno `node` como el resto |

**Archivos existentes a modificar**

| Archivo | Cambio |
| --- | --- |
| `src/types/fp.ts` o `src/lib/fp-base.ts` | Nada obligatorio; si se prefiere, mover constantes de escala a `fp-base.ts`. `CompareItem` se mantiene igual |
| `src/lib/fp-utils.ts` | Sin cambios: el hash nuevo, `elegirRegistroVigente` y el índice de claves viven en `lista-preferencias.ts` |
| `src/data/repository.ts` | `getRegistrosPorClavesPreferencia(claves: string[])`: índice `Map<clave, RegistroFP>` memorizado a partir de `getAllRegistrosCargados()` (líneas 290-295), eligiendo el vigente según §4.3 |
| `src/components/providers/AppProviders.tsx` | Envolver con `<ListaProvider>` (dentro de `CompareProvider`, fuera de `TooltipProvider`) y **no** cargar nada pesado adicional |
| `src/components/providers/CompareProvider.tsx` | Importar `esRegistroAdmision`/`esObjeto` del módulo compartido; sin cambios de formato ni de comportamiento |
| `src/components/fp/CommunityExplorer.tsx` | Leer `useLista()`, memoizar `listIds`, pasar `listIds`, `listFull`, `onToggleList` a `ResultsTable` y `DetailSheet` |
| `src/components/fp/ResultsTable.tsx` | Segundo botón por fila (escritorio y móvil) con estado propio; ampliar la columna de acciones de escritorio |
| `src/components/fp/DetailSheet.tsx` | Segunda acción en el pie; props `enLista`, `listaFull`, `onToggleList`; reordenar el pie en móvil |
| `src/components/fp/CompareDock.tsx` | Ocultar también en `/mi-lista` (`pathname.startsWith`) |
| `src/components/layout/FloatingNavbar.tsx` | Enlace «Mi lista» con badge de contador; ajuste fino a 320 px |
| `src/components/layout/Footer.tsx` | Enlace «Mi lista de preferencias» |
| `src/app/globals.css` | Bloque `@media print` y estilos de arrastre/impresión; sin tocar tokens existentes |
| `README.md`, `DESIGN.md` | Documentar `/mi-lista`, claves de almacenamiento, privacidad, PDF y decisiones de diseño (en la fase de implementación; no ahora) |
| `tests/fp.test.ts` | Sin cambios previsibles; si se endurece `esRegistroAdmision`, añadir casos en el nuevo archivo de pruebas |

No se toca `package.json`: **cero dependencias nuevas**.

### 4.2 Modelo de datos

```ts
// src/types/lista.ts (solo tipos; las constantes de runtime viven en lista-preferencias.ts)
import type { ComunidadId, RegistroFP } from "./fp";

export interface PreferenciaItem {
  clave: string;                // "p-" + 14 chars base36; estable entre cursos/adjudicaciones
  id: string;                   // registro.id recalculado con buildRegistroId(registro)
  comunidadId: ComunidadId;
  comunidadNombre: string;      // p. ej. "Madrid"
  registro: RegistroFP;         // instantánea completa validada ligeramente
  capturadoEl: string;          // AAAA-MM-DD del momento de captura
}

export interface ListaGuardada {
  v: 1;                         // versión del formato
  items: PreferenciaItem[];     // orden = preferencia; máx. 20; claves únicas
  notas: Record<string, number>; // claveNota -> nota (0..escala); p. ej. { "10": 7.4, "madrid:28": 21.44 }
  actualizadoEl: string;        // ISO 8601
}

export type ResultadoResolucion =
  | { clave: string; estado: "ok"; comunidadNombre: string; registro: RegistroFP }
  | { clave: string; estado: "no_disponible" };
```

**Invariantes** (se verifican al leer de `localStorage` y al importar):
1. `items.length ≤ 20`, sin claves repetidas; el orden del array es el orden de preferencia.
2. `clave`, `id` y `comunidadId` se **recalculan** siempre desde `registro`; nunca se confía en los guardados.
3. `notas` solo contiene claves `claveNota` presentes en `items`, con valor finito `0 ≤ nota ≤ escala` de esa clave.
4. Las notas no salen del dispositivo ni viajan en `?l=`.
5. `CompareItem` y `cortefp-compare-v1` no cambian.

### 4.3 Clave de preferencia y resolución

**Cálculo**

```ts
// Base normalizada (normalizarTexto: NFD, sin acentos, minúsculas, no alfanumérico → espacio)
// [comunidadId, centro.codigoCentro, ciclo.codigoCiclo, ciclo.grado,
//  ciclo.modalidad, ciclo.turno, admision.viaAcceso].map(normalizarTexto).join("|")

// Doble FNV-1a de 32 bits:
//   h1 = fnv1a(base)                              (semilla 0x811c9dc5, primo 0x01000193)
//   h2 = fnv1a("#" + base, semilla 0x9e3779b9, primo 0x01000193)
//   clave = "p-" + h1.toString(36).padStart(7, "0") + h2.toString(36).padStart(7, "0")
```

- **Longitud fija 16** (`p-` + 14 caracteres `[0-9a-z]`), validable con `/^p-[0-9a-z]{14}$/`.
- **Se excluyen** `curso` y `adjudicacion`: la misma oferta y vía en otro curso o ronda conserva la clave. **Se incluye** `grado` para desambiguar códigos de ciclo que pudieran repetirse entre niveles.
- **Comprobación propia (15/12/2026)** sobre los 23.974 registros reales con este algoritmo: 23.974 claves únicas, 0 colisiones, longitud máxima 16. Al ser de 64 bits, la probabilidad de colisión es despreciable frente a los 32 bits del id actual.
- **Limitación conocida:** la clave depende de los códigos de centro y ciclo, del grado, de modalidad, turno y del texto normalizado de la vía. Si una comunidad renombra un centro o cambia la etiqueta de una vía entre cursos, la clave cambia y un enlace antiguo puede quedar «no disponible»; se acepta y se comunica en la vista previa.

**Resolución (`getRegistrosPorClavesPreferencia` + `GET /api/lista`)**

- Índice `Map<clave, RegistroFP>` construido una vez por proceso a partir de `getAllRegistrosCargados()` (`src/data/repository.ts:290-295`), memorizado como los demás cachés del repositorio (líneas 75-83). Coste de construcción: una pasada de ~24.000 registros; memoria del orden de unos pocos MB.
- Si en el futuro conviven varias filas con la misma clave (varios cursos o adjudicaciones), se elige el **vigente** con este orden: `curso` descendente (comparación de cadenas `AAAA-AAAA`), `ordenAdjudicacion` descendente (`fp-utils.ts:439-446`: definitiva/final 9 > genérica 5 > 3ª 3 > 2ª 2 > 1ª 1), `estado === "con_corte"` antes que sin corte, `fuente.fechaActualizacion` descendente y `id` ascendente como desempate determinista. La respuesta incluye el registro elegido con su curso y adjudicación, de modo que la UI siempre muestra de qué corte se trata.
- **Contrato de `GET /api/lista`:**
  - Entrada: `c` = claves separadas por comas (máx. 20 tras deduplicar; se ignoran tokens inválidos; si no queda ninguna válida → `400 { error: "claves_invalidas" }`; si hay más de 20 se toman las 20 primeras).
  - Salida `200`: `{ v: 1, items: ResultadoResolucion[] }` en el orden pedido. Respuesta típica de 20 elementos: ~15–20 KB sin comprimir.
  - Cabeceras: `cache-control: public, max-age=60, s-maxage=3600, stale-while-revalidate=86400` (y variantes CDN) como `/api/busqueda/route.ts:13-17`; `dynamic = "force-dynamic"` como ese endpoint.
  - Validación estricta de la forma de cada clave antes de buscar; sin reflejar la entrada en la respuesta.
- **Alternativa descartada:** cargar en cliente los payloads de todas las comunidades presentes en el enlace (cientos de KB y varias peticiones) o incluir la instantánea completa en la URL (varios KB, se trunca en mensajería). El endpoint dedicado es pequeño y reutiliza la capa de datos ya validada con Zod en servidor.

### 4.4 Persistencia, validación ligera, versionado y migración

**Clave y envoltorio.** `localStorage["cortefp-lista-v1"]` guarda `JSON.stringify(ListaGuardada)` con `v: 1` **dentro** del JSON (a diferencia del comparador, cuya versión solo está en el nombre de la clave). Así una migración futura puede leer el contenido aunque cambie el nombre de la clave.

**Lectura (`leerListaGuardada`)**

1. Sin clave → `{ items: [], notas: {}, estado: "vacia" }`.
2. `JSON.parse` falla o no es objeto → `{ items: [], notas: {}, estado: "corrupta" }`; aviso descartable «No se pudo leer tu lista guardada en este dispositivo». El dato crudo no se sobrescribe hasta que la persona haga un cambio.
3. `v` ausente y el valor es un array (hipotético formato legado) → se intenta migrar como lista de elementos; se recalculan claves e ids y se marca `migrada` para persistir la envoltura v1.
4. `v` numérico mayor que `LISTA_VERSION` → `{ items: [], notas: {}, estado: "incompatible" }`: **no se interpreta ni se sobrescribe**; se muestra «Tu lista se guardó con una versión más reciente de CorteFP. Actualiza la página para verla» y se deshabilita la escritura en esa pestaña hasta recargar.
5. `v === 1`:
   - `items`: array; se recorren en orden; cada `registro` debe pasar `esRegistroAdmision` (tipos + enumerados de `fp-base` + `estado` coherente con `notaCorte` y `0 ≤ notaCorte ≤ escalaMaxima` + `getCcaaMeta(comunidadId)` existente). Se recalcula `id = buildRegistroId(registro)`, `clave = getClavePreferencia(registro)`, `comunidadNombre = meta.nombre`; se conserva `capturadoEl` si es fecha ISO válida o se usa hoy. Se descartan inválidos y duplicados por `clave` (se conserva el primero, que es el de mayor preferencia) y se corta a 20.
   - `notas`: solo se conservan las claves `claveNota` presentes en los `items` resultantes; valor numérico finito entre 0 y la escala de la clave (la escala sale del sufijo tras `:` o de `10`). El resto se descarta sin romper la lista.
   - Cualquier campo extra se ignora.

**Escritura.** `useEffect` con `hydrated === true` (nunca antes de hidratar, para no pisar `localStorage` con el estado vacío del servidor). `try { localStorage.setItem(...) } catch { setStorageError(true) }`: a diferencia del comparador, el fallo **se muestra** («No se puede guardar en este dispositivo (almacenamiento bloqueado o lleno). Tu lista se perderá al recargar; puedes imprimirla o exportar una copia») porque la lista es el artefacto principal. En modo privado, MDN recuerda que los datos de `localStorage` se borran al cerrar la última pestaña privada; el aviso y la exportación cubren ese caso.

**Sincronización entre pestañas.** `window.addEventListener("storage", …)` filtrando `key === LISTA_STORAGE_KEY`: se vuelve a leer y se actualiza el estado si no estamos en modo incompatible. Evita pisar cambios hechos en otra pestaña; `setItem` en la misma pestaña no dispara el evento.

**Deshacer.** Un único nivel en memoria (como `CompareProvider`): `ultimoRetiradoRef` guarda `{ items, notas }` completos en quitar, vaciar, sustituir o importar-sustituyendo; el aviso dura 5 s. Reordenar no usa «Deshacer» (los botones permiten revertir).

**Migración futura.** Cualquier cambio incompatible (p. ej. pasar a guardar notas por `claveNota` distinta o cambiar la forma de `PreferenciaItem`) incrementa `v` y añade una función `migrarDeV1`; el lector despacha por `v` y escribe de nuevo solo tras una acción de la persona. La lista de claves de `localStorage` queda documentada en `README.md`.

**Privacidad del almacenamiento.** No se guardan datos personales: ni nombre, ni DNI, ni correo; solo la nota numérica que la persona decide escribir y las instantáneas de datos públicos. «Vaciar lista» elimina también las notas y el aviso de almacenamiento.

### 4.5 URL y compartición

- **Codificación:** `l = "1." + claves.join(",")` (las claves ya son `[0-9a-z-]`, no necesitan escapado; el punto y la coma son caracteres válidos en query). `codificarListaUrl(items)` genera `1.p-…,p-…`; `decodificarListaUrl(raw)`:
  - rechaza si `raw` no empieza por `"1."` (versión desconocida → `{ estado: "version_desconocida" }`);
  - divide por comas, valida contra `/^p-[0-9a-z]{14}$/`, deduplica conservando el primer orden, corta a 20 y marca `sobrantes`/`invalidas` para avisar;
  - vacío → `{ estado: "invalida" }`.
- **Tamaño:** 20 claves × 16 + 19 comas + 2 (`1.`) = 341 caracteres de valor (343 con `l=`); URL completa < 450 caracteres. Sin compresión adicional (no hace falta `lz-string`).
- **URL como estado:** `/mi-lista` sin parámetros es la URL canónica de la lista local. El parámetro `l` es efímero (vista previa de compartida) y se elimina con `window.history.replaceState(null, "", "/mi-lista")` tras importar o descartar. El orden y las notas **no** se reflejan en la URL local (evita crecer el historial y filtrar preferencias a registros y Referer).
- **Lectura sin romper el SSG:** leer `window.location.search` en un `useEffect` tras montar (patrón de `CommunityExplorer.tsx:192-210`), no `useSearchParams` sin Suspense, para que la página siga siendo estática.
- **Privacidad del enlace:** `metadata.robots = { index: false, follow: true }`; las claves son opacas pero cualquiera con el enlace puede resolverlas con la API y ver los centros/ciclos. El diálogo lo advierte. Las notas nunca viajan en la URL. Alternativa de privacidad más fuerte (fragmento `#l=` no enviado al servidor) discutida en §9.
- **`navigator.share`:** comprobar `typeof navigator.share === "function"` y contexto seguro; capturar `AbortError` sin mostrar error y otros errores mostrando el enlace para copiar (MDN, `Navigator.share`: disponibilidad limitada, requiere activación transitoria). Fallback de copia: `navigator.clipboard.writeText` si existe; si no o falla, seleccionar el campo de solo lectura con un botón «Seleccionar enlace».

### 4.6 Margen y notas por escala

```ts
export function getClaveNota(registro: Pick<RegistroFP, "comunidadId" | "admision">): string {
  return registro.admision.escalaMaxima === 10
    ? "10"
    : `${registro.comunidadId}:${registro.admision.escalaMaxima}`;
}

export function calcularMargen(registro: RegistroFP, notas: Record<string, number>) {
  const clave = getClaveNota(registro);
  const nota = notas[clave];
  if (registro.admision.estado !== "con_corte" || registro.admision.notaCorte === null) {
    return { tipo: "sin_corte" as const };
  }
  if (nota === undefined) return { tipo: "sin_nota" as const, clave, escala: registro.admision.escalaMaxima };
  // Misma escala: no se activa la conversión proporcional de compararNotaConUsuario
  return {
    tipo: "margen" as const,
    ...compararNotaConUsuario(registro, nota, registro.admision.escalaMaxima, true),
  };
}
```

- La escala de una `claveNota` se deriva de la propia clave (`"10"` → 10; `madrid:28` → 28) o del registro; el campo de nota valida `0 ≤ valor ≤ escala`, redondea a 2 decimales (no a 1 como el slider, porque 28/70/90 lo necesitan) y acepta coma con el parser de `CommunityExplorer.tsx:51-55` (`replace(",", ".")`).
- `ESCALA_AYUDA` (constante, documentada a partir de `README.md:176-188`): textos breves para 10, 16, 17, 22, 26, 28, 70, 80 y 90; para baremos compuestos, enlace «Cómo se calcula» a `/comunidades/{comunidadId}` (donde se muestra `sistemaBaremo` de `ccaa-metadata.ts`).
- No se reutiliza la conversión proporcional del comparador para márgenes entre escalas; el comportamiento del comparador y de las fichas no cambia en esta propuesta.

### 4.7 Reordenación: estado y puntero

- Funciones puras en `lista-preferencias.ts`: `moverElemento(items, from, to)` (valida índices, devuelve nuevo array, no muta), `subir(items, i)` / `bajar(items, i)` como casos particulares. Se prueba con índices fuera de rango y extremos.
- El estado `items` del `ListaProvider` es la fuente de verdad; los movimientos se aplican con `moveItem(from, to)` y se persisten como cualquier otro cambio.
- **Puntero (en `ListaItemRow`):**
  - `onPointerDown` en el asa: `setPointerCapture(e.pointerId)`, guardar `pointerId`, índice origen, `rect` inicial y orden de partida; añadir listeners de `pointermove`, `pointerup`, `pointercancel` y `keydown` (`Escape`) en `window` mientras dura el gesto.
  - `pointermove` limitado con `requestAnimationFrame`: calcular índice destino comparando `clientY` con los puntos medios de las filas (`getBoundingClientRect` una vez al inicio o en scroll); mostrar indicador de inserción y, si se quiere feedback directo, trasladar la fila con `transform: translateY(...)` (sin reordenar el DOM en cada movimiento).
  - `pointerup`: si el índice destino difiere, `moveItem(origen, destino)` y anuncio en la región de estado; limpiar estilos y listeners. `pointercancel`/`Escape`: restaurar sin cambio.
  - Auto-scroll: si `clientY` está a menos de ~80 px del borde superior o inferior del viewport, `window.scrollBy(0, ±12)` por frame mientras dure el arrastre.
  - Accesibilidad: el asa es un `<span>`/`<div>` con `aria-hidden="true"` y sin `tabIndex` (solo puntero); los botones Subir/Bajar son la alternativa operable. No se usa el API HTML5 de drag & drop (mal soporte táctil y de teclado).
- **Sin Motion:** transiciones CSS de `transform`/`border-color`; `prefers-reduced-motion` ya las anula globalmente (`globals.css:935-957`).

### 4.8 Impresión

- Bloque `@media print` en `src/app/globals.css` (o `src/app/mi-lista/print.css` importado solo por la página si se prefiere aislar; Next admite CSS global importado en la página; decisión menor de implementación):
  - Forzar tokens claros dentro de `@media print` (`:root, .dark { --background:#fff; --foreground:#000; --muted-foreground:#333; --border:#bbb; ... }`), `body { background:#fff !important; }`.
  - Ocultar `header`, `footer`, `aside[aria-label="Comparador de ciclos y centros"]`, `.ambient`, `.skip-link`, `[data-print="ocultar"]`.
  - Mostrar `.solo-impresion` (cabecera y pie del documento).
  - `@page { size: A4; margin: 14mm 12mm; }`; `li, tr, .lista-item { break-inside: avoid; }`; `a[href]::after` solo si se decide incluir URLs de fuente (mejor imprimir la URL como texto en la fila de fuente, controlado, y no con `::after` genérico que afectaría a todos los enlaces).
  - Quitar sombras, radios y `overflow: hidden` de `.data-sheet` para que nada se recorte entre páginas; `line-clamp: unset`, `white-space: normal`.
- El botón hace `window.print()` tras confirmar que el campo de nota activo (si lo hay) ha confirmado su valor (`onBlur` o guardado inmediato al escribir válido).
- Pruebas manuales: Chrome/Edge (A4 y Carta), Firefox, Safari macOS/iOS; tema claro y oscuro; 1 y 20 elementos; nombres largos; sin notas y con notas de varias escalas; comprobar que el texto del PDF es seleccionable y que no aparece nada de la interfaz.

### 4.9 Rendimiento y presupuesto de JavaScript

- **Dependencias nuevas:** 0 (`package.json` intacto). No se importa `motion/react`, Zod, `@dnd-kit`, jsPDF ni polyfills.
- **Coste compartido:** `ListaProvider` + validación entran en el bundle común de todas las rutas (como `CompareProvider`); objetivo ≤ 2 KB gzip incrementales. Se mide con `next build` (tabla de First Load JS por ruta) antes/después.
- **Coste de `/mi-lista`:** chunk propio de la ruta con `ListaView`, fila, campos y diálogo; objetivo ≤ 20–25 KB gzip de código de aplicación (sin runtime de React/Next). Sin `CompareDock` en esa ruta.
- **Impresión:** 0 KB de JS; ~2–3 KB de CSS.
- **Servidor:** `/api/lista` no añade JS cliente; índice de claves memorizado una vez por proceso (~24.000 entradas, orden de pocos MB) y respuestas de ~15–20 KB para 20 claves, cacheables en CDN.
- **Render:** 20 filas como máximo; `React.memo` por fila; sin virtualización; cálculo de margen O(1) por fila; arrastre con `transform` y `requestAnimationFrame`.
- **Nota de honestidad:** estas cifras son objetivos de diseño; en este worktree no hay `node_modules` y no se ha ejecutado `next build`, así que la medición real queda como criterio de aceptación de la fase 1.

### 4.10 Alternativas técnicas descartadas (resumen)

| Alternativa | Por qué se descarta |
| --- | --- |
| Unificar comparador y lista en un único store de 20 con «selección de 4» | Rompe `/comparar`, su tabla de 4 columnas y `cortefp-compare-v1`; mezcla dos flujos mentales; mayor riesgo de regresión |
| Guardar la lista dentro de `cortefp-compare-v1` | `leerGuardado` recorta a 4 (`CompareProvider.tsx:95`) y el formato no admite orden ni notas |
| Librería de drag & drop (`@dnd-kit`, `sortablejs`) | ~decenas de KB de JS para una sola lista de 20; el arrastre propio con Pointer Events + botones cubre el caso; reconsiderar si aparecen listas múltiples o tableros |
| PDF con `jsPDF`/`html2canvas` | Peso, texto rasterizado, maqueta duplicada, fuentes; la impresión nativa da mejor accesibilidad y 0 KB |
| Enlace con instantánea completa en la URL | Varios KB por lista, se trunca en chats/correos; obliga a codificar/decodificar datos complejos y a mimar longitudes |
| Enlace solo con ids `r-…` actuales | Incluyen curso y adjudicación: el enlace muere en la siguiente actualización de datos |
| Lista en la URL como estado (como los filtros de comunidad) | URL larga, historial contaminado, filtra preferencias; la lista es persistente por naturaleza |
| Zod en cliente para validar `localStorage`/URL | ~120 KB de esquema en cliente, contrario al presupuesto documentado (`README.md:352`); validación ligera + regex basta |
| Guardar solo ids sin instantánea | Obliga a pedir datos en cada carga, rompe el uso local/offline y depende de la API para ver la lista |
| Nota única sobre 10 convertida proporcionalmente a todas las escalas | Matemáticamente engañosa en baremos aditivos (Madrid 28, La Rioja 70/80/90, CyL 26/16, CLM 22, Ceuta/Melilla 22) |

---

## 5. Datos y fuentes necesarios

### 5.1 Datos existentes que se reutilizan (sin cambios)

- `data/ccaa/*.json` (16 datasets, 23.974 registros) vía `src/data/repository.ts`; `ccaa-metadata.ts` para nombres, colores, portales y `sistemaBaremo`; `fp-base.ts`/`constants.ts` para enumerados y etiquetas; `format.ts` para cifras (`formatNota`, `formatDiferencia`, `formatFecha`); `score-styles.ts` para clases de estado.
- No hace falta ningún archivo de datos nuevo ni script de ingesta.

### 5.2 Hechos verificados en el repositorio (recuento propio, 15/12/2026)

| Hecho | Valor |
| --- | ---: |
| Registros totales | 23.974 |
| Ids actuales `r-…` únicos / colisiones | 23.974 / 0 (longitud 6–9) |
| Ofertas (centro + ciclo + modalidad + turno + curso) | 13.959 (mediana 1; máx. 8; media 1,72) |
| Pares centro + ciclo distintos | 13.193 |
| Registros por escala: 10 / 16 / 17 / 22 / 26 / 28 / 70 / 80 / 90 | 17.416 / 1.468 / 1.906 / 115 / 1.176 / 1.667 / 70 / 75 / 81 |
| Registros sin corte numérico en datos actuales | 0 (el esquema admite 3 estados sin nota) |
| Tamaño JSON por registro (media / máximo) | 695 B / 955 B |
| Claves propuestas `p-…` únicas / longitud / colisiones | 23.974 / 16 / 0 |
| Longitud del valor de `l` con 20 claves | 341 caracteres (343 con `l=`) |

### 5.3 Fuentes web consultadas (15/12/2026)

- **W3C WAI, Understanding Success Criterion 2.5.7: Dragging Movements (WCAG 2.2)** — https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html (página actualizada el 10/08/2026; consultada el 15/12/2026). Exige una alternativa con un solo puntero sin arrastre y aclara que la equivalencia por teclado no satisface por sí sola el 2.5.7.
- **MDN, Window: print() method** — https://developer.mozilla.org/en-US/docs/Web/API/Window/print (modificada el 21/08/2026; consultada el 15/12/2026). Abre el diálogo de impresión del documento actual y se bloquea mientras está abierto.
- **MDN, Navigator: share() method** — https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share (modificada el 16/07/2026; consultada el 15/12/2026). Disponibilidad limitada, contexto seguro, requiere activación transitoria; `AbortError` si se cancela; `application/pdf` entre los tipos compartibles.
- **MDN, Window: localStorage property** — https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage (modificada el 12/10/2026; consultada el 15/12/2026). Persistencia entre sesiones; en navegación privada se borra al cerrar la última pestaña privada; lanza `SecurityError` si el navegador bloquea la persistencia.

### 5.4 Datos que NO están en el repo y no se deben inventar

- Calendarios oficiales de preinscripción, número máximo de solicitudes por comunidad, desempates y cupos por curso: no están en el repositorio. Si en el futuro se quiere mostrar «plazo de preinscripción» o «nº de peticiones permitidas» junto a la lista, hay que verificarlo en el `portalAdmision` de cada comunidad (`src/data/ccaa-metadata.ts`) y citar URL y fecha de consulta. Esta propuesta **no** incluye esas cifras.
- No se ha podido verificar el comportamiento de impresión a PDF en dispositivos reales (requiere ejecutar la app); queda como prueba manual de la fase 3.

---

## 6. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
| --- | --- | --- |
| **Precisión orientativa:** el corte es el último publicado y cambia cada curso; los cursos no son homogéneos (2023-2024 en Canarias/Galicia, 2026-2027 en CLM Especialización) | La persona puede interpretar «Entras» como certeza | Mostrar curso, adjudicación, fecha de fuente y curso en cada elemento; copy «según el último corte publicado»; aviso en PDF; botón «Actualizar cortes» (fase 4) para refrescar instantáneas guardadas |
| **Escalas autonómicas:** baremos aditivos no proporcionales; mismo número de escala con distinto significado (16 Madrid GB vs CyL GM; 22 Ceuta/Melilla vs CLM Especialización); umbral ±0,5 absoluto en escalas de 70/90 | Márgenes falsos o comparaciones injustas | Notas por `claveNota` (10 común, `comunidadId:escala` para el resto); margen solo en la escala del registro; sin «equivale a X/10» en la lista; ayuda por escala y enlace al baremo de la comunidad; umbral ±0,5 coherente con el resto de la app, con texto que indica la escala |
| **Privacidad:** enlace compartido revela centros/ciclos de interés; la nota es dato personal si se comparte el PDF; `l` aparece en logs del servidor/CDN | Exposición no deseada | Notas nunca en la URL; aviso en el diálogo; `robots: noindex`; PDF solo local (la persona decide a quién lo envía); no se añaden analíticas; alternativa de fragmento `#l=` en §9 |
| **Almacenamiento local:** modo privado, cuota, bloqueo de cookies, borrado por el navegador, cambio de dispositivo | Pérdida de la lista | Aviso explícito si falla la escritura; exportación JSON (fase 5); PDF y enlace como respaldos; `storage` entre pestañas; estado corrupto no se pisa hasta acción del usuario |
| **Accesibilidad:** arrastre inaccesible sin alternativa; pérdida de foco al reordenar o eliminar; estado solo por color | Incumplimiento WCAG 2.2 AA | Botones Subir/Bajar siempre presentes (SC 2.5.7 y 2.1.1); `aria-disabled` en extremos para conservar foco; gestión de foco al quitar/importar; texto además de color; región `aria-live`; objetivos 44 px; axe + teclado + lector de pantalla |
| **Claves y datos:** cambio de nombre de centro/ciclo (`EDU-`), de etiqueta de vía o de código; colisión de hash | Enlace o ficha que no resuelven | Clave de 64 bits (0 colisiones hoy); resolver devuelve `no_disponible` sin romper el resto; enlace «Abrir ficha» puede no abrir la ficha si el id ya no existe (se muestra la comunidad); prueba sobre datos reales en CI |
| **Impresión:** navegadores que no imprimen fondos, cabeceras/pies propios, Safari iOS con hoja de compartir, saltos de página | PDF incompleto o feo | Texto y bordes en negro/gris (sin depender de fondos); `break-inside: avoid`; ayuda textual; QA en Chrome, Firefox y Safari; tamaños A4 y Carta |
| **URL/seguridad:** parámetro `l` manipulado o gigantesco; versión desconocida | Errores o consumo de recursos | Decodificación estricta con regex, máximo 20 claves y versión; API valida y limita; nunca se evalúa ni se inserta HTML; ignorar tokens inválidos |
| **Regresión del comparador:** tocar `CompareProvider`, tabla o ficha | Romper el flujo más asentado | Formato `cortefp-compare-v1` y `MAX_COMPARE = 4` intactos; extracción de validación cubierta por pruebas; segundo botón con props independientes; pruebas existentes (36) deben seguir pasando |
| **Presupuesto JS:** proveedor global y nuevos componentes | Engordar todas las rutas | Sin dependencias nuevas; sin Motion/Zod en cliente; medir First Load JS antes/después con `next build`; proveedor mínimo |
| **Cambios de datos durante el curso:** instantáneas guardadas quedan obsoletas sin aviso | Decisión con datos viejos | `capturadoEl` visible en la ficha del elemento o en el detalle; botón «Actualizar cortes» que re-resuelve por clave vía `/api/lista`; si la clave desaparece, se avisa y se conserva la instantánea marcada |

---

## 7. Plan de implantación por fases y estimación

Estimaciones en **días-persona ideales** (1 desarrollador con contexto del repo), incluyendo pruebas unitarias y QA manual de la fase; no incluyen tiempo de revisión externa ni traducciones (no hay i18n).

| Fase | Alcance | Entregables | Estimación |
| --- | --- | --- | --- |
| **0. Base y decisiones** | Cerrar decisiones abiertas bloqueantes (límite, notas por escala, ruta, formato de enlace); extraer `esRegistroAdmision` a módulo compartido; crear `lista-preferencias.ts` con claves, mover, almacenamiento, codec y margen + pruebas | Módulo puro probado; `CompareProvider` sin cambio de formato | 0,5–1 d |
| **1. Núcleo local** | `ListaProvider` con envoltorio v1, `storage` y avisos; `/mi-lista` con cabecera, estado vacío, lista, notas por escala, margen, Subir/Bajar, quitar/vaciar/deshacer; botones en `ResultsTable` y `DetailSheet`; navbar/footer; ocultar dock en `/mi-lista`; estilos base y responsive | Lista usable y persistente; pruebas unitarias de estado y almacenamiento; medición de bundle | 2–2,5 d |
| **2. Arrastre con puntero** | Asa con Pointer Events, captura, indicador de destino, auto-scroll, cancelación con `Esc`, anuncios `aria-live`, ajuste táctil y foco | Reordenación completa ratón/táctil/teclado; QA móvil | 1–1,5 d |
| **3. PDF imprimible** | Hoja `@media print`, cabecera/pie del documento, ocultación de UI, tema oscuro→claro, saltos de página; ayuda del botón | PDF de 1 y 20 elementos verificado en Chrome, Firefox y Safari | 1–1,5 d |
| **4. Compartir y resolver** | `GET /api/lista`, índice en repositorio, selector de vigente, decodificación estricta; diálogo Compartir (copiar, `navigator.share`); franja de vista previa con añadir/sustituir/descartar, no disponibles, errores y reintento; «Actualizar cortes» (opcional) | Enlace corto funcional y resistente a claves ausentes; pruebas de codec y resolutor | 2–3 d |
| **5. Puente, copia JSON y pulido** | «Pasar comparador a mi lista» y «Comparar seleccionadas» (máx. 4, sin pisar el comparador); exportar/importar JSON; auditoría axe y teclado/lector; revisión de textos; `README.md`/`DESIGN.md` | Funcionalidad completa documentada; criterios de §8 verificados | 1,5–2 d |
| **Total** | | | **8–11,5 d** (con revisión y holguras: **9–13 d**) |
| **MVP recomendado (0–3)** | Lista local ordenable, margen, PDF | Se puede publicar sin compartir | 4,5–6,5 d |

**Orden sugerido:** 0 → 1 → 2 → 3 (MVP) → 4 → 5. Las fases 1 y 4 dependen de la 0; la 3 solo depende de la 1 y puede hacerse en paralelo con la 2 si hay dos personas.

---

## 8. Criterios de aceptación y pruebas

### 8.1 Pruebas unitarias (Vitest, entorno `node`, `tests/lista-preferencias.test.ts`)

El repositorio no tiene jsdom ni Testing Library (`vitest.config.mts:10-13`); no se propone añadirlos. La lógica se concentra en funciones puras y la UI se valida con QA manual/axe como el resto del proyecto.

1. **`getClavePreferencia`:** determinista; normaliza acentos, mayúsculas y espacios; cambia con comunidad, centro, ciclo, grado, modalidad, turno o vía; **no cambia** con curso, adjudicación, nota de corte, fuente ni nombre del centro si los códigos no cambian; cumple `/^p-[0-9a-z]{14}$/`; sobre los 23.974 registros reales de `getAllRegistrosCargados()` hay 23.974 claves únicas (0 colisiones); `buildRegistroId` sigue produciendo el id actual (sin regresión en `?registro=`).
2. **`moverElemento` / subir / bajar:** mueve correctamente; no muta el array; índices fuera de rango y extremos no rompen; el resto del orden se conserva.
3. **`insertarPreferencias`:** añade al final; deduplica por clave conservando la posición del existente y actualizando la instantánea; respeta el máximo 20 y reporta cuántos entraron, cuántos eran duplicados y cuántos no cupieron; «sustituir» reemplaza todo; orden de entrada preservado.
4. **Almacenamiento:**
   - ida y vuelta de una `ListaGuardada` válida;
   - JSON corrupto, `null`, array de basura, objeto sin `v` → estados `corrupta`/`vacia`/`migrada` según §4.4 sin lanzar;
   - elemento inválido (falta `centro`, `estado` desconocido, `con_corte` con nota `null`, nota fuera de escala) se descarta;
   - `clave`, `id` y `comunidadNombre` manipulados se recalculan;
   - duplicados por clave y exceso de 20 se recortan;
   - notas inválidas (fuera de rango, NaN, texto, clave de escala ausente) se descartan;
   - `v: 2` devuelve `incompatible` y no se marca para escritura.
5. **Codec de URL:** ida y vuelta con 1 y 20 claves; orden preservado; duplicados colapsados; tokens inválidos ignorados; > 20 recortado con aviso; versión distinta de `1` → `version_desconocida`; cadena vacía → `invalida`; la longitud del valor de `l` con 20 claves es 341 (343 con `l=`).
6. **Margen:** con nota en la misma escala coincide exactamente con `compararNotaConUsuario(registro, nota, escala, true)` (verde/ámbar/rojo y diferencia); sin nota para la clave → `sin_nota`; registro sin corte → `sin_corte` aunque haya nota; una nota `"10"` no afecta a un registro `madrid:28`; `"madrid:28"` no afecta a `castilla-y-leon:16`; coma decimal y límites 0 y escala.
7. **Resolutor:** `elegirRegistroVigente` con fixtures (dos cursos, varias adjudicaciones, empate) elige curso más reciente, luego definitiva, luego con corte; `getRegistrosPorClavesPreferencia` resuelve claves reales y devuelve ausente para una clave sintética; prueba de integración del handler o llamada directa comprobando orden de respuesta y límite de 20.
8. **Regresión:** las 36 pruebas existentes de `tests/fp.test.ts` siguen pasando; `npm run typecheck`, `npm run lint` y `npm run build` sin errores (a ejecutar en el entorno con dependencias).

### 8.2 Criterios de aceptación funcionales (QA manual)

**Añadir y persistir**
- [ ] Desde la tabla (escritorio y móvil) y desde la ficha se añade y quita un elemento de la lista; el estado visual (icono, `aria-pressed`, texto del botón) cambia y se anuncia.
- [ ] Al recargar, la lista y su orden siguen ahí; el comparador y su clave `cortefp-compare-v1` no se alteran.
- [ ] Añadir un elemento ya guardado lo quita y permite «Deshacer» durante 5 s; añadir con 20 elementos muestra el aviso y no modifica la lista.
- [ ] Dos pestañas abiertas: un cambio en una se refleja en la otra.

**Orden**
- [ ] Arrastrar desde el asa con ratón y con táctil reordena y persiste; soltar fuera o pulsar `Esc` durante el arrastre no cambia el orden.
- [ ] Con teclado: Tab hasta «Subir»/«Bajar», Intro/Espacio mueven el elemento; el foco se mantiene en el elemento movido; en los extremos el botón no actúa y no se pierde el foco.
- [ ] El lector de pantalla anuncia la nueva posición tras cada movimiento; el orden visual y el del DOM coinciden.
- [ ] En móvil, arrastrar el asa no desplaza la página y tocar fuera del asa sí permite hacer scroll.

**Notas y margen**
- [ ] Sin nota, cada elemento muestra el campo de nota de su escala y no inventa margen.
- [ ] Con nota, el estado y la diferencia coinciden con los de la ficha de comunidad para la misma nota y registro (verde/ámbar/rojo y ±0,5).
- [ ] Lista mixta (p. ej. Andalucía /10, Madrid /28, La Rioja /70, Ceuta /22): cada elemento usa su propia nota; no aparecen conversiones «equivale a X/10».
- [ ] Nota fuera de rango o no numérica muestra error y no se guarda; `21,44` se acepta y se formatea como `21,44`.
- [ ] Un registro sin corte numérico (fixture o dato de ejemplo) muestra su estado y «Sin nota de corte numérica».
- [ ] Vaciar pide confirmación y «Deshacer» restaura elementos y notas.

**PDF**
- [ ] En Chrome, Firefox y Safari (claro y oscuro), la vista previa de impresión muestra solo el documento: título, fecha, número, notas, elementos en orden con corte/escala/curso/vía, fuentes y aviso legal; sin navbar, footer, dock, botones ni campos.
- [ ] Con 1 y con 20 elementos no hay cortes dentro de un elemento ni contenido recortado; los nombres largos se leen completos; el texto del PDF es seleccionable y los estados se distinguen sin color.
- [ ] El PDF indica la fecha de generación y que las notas son orientativas.

**Compartir**
- [ ] El diálogo genera un enlace `?l=1.p-…` con las claves en orden; «Copiar enlace» confirma «Enlace copiado»; en móvil compatible se ofrece «Compartir…» y cancelar no muestra error.
- [ ] Abrir el enlace en una ventana privada muestra la vista previa sin tocar la lista local; «Añadir a mi lista» respeta orden, duplicados y límite; «Sustituir» pide confirmación y se puede deshacer; tras la acción la URL queda en `/mi-lista`.
- [ ] Un enlace con una clave inexistente muestra «no disponible» y permite importar el resto; un enlace inválido o con versión desconocida muestra un mensaje claro y no rompe la página.
- [ ] Con la API caída, la vista previa muestra error y «Reintentar»; la lista local permanece intacta.
- [ ] `/mi-lista` incluye `noindex`; las notas nunca aparecen en la URL.

**Almacenamiento y errores**
- [ ] Con `localStorage` bloqueado o lleno, la lista funciona en memoria y se muestra el aviso de que no se guardará.
- [ ] Con un valor corrupto o con `v: 2`, la página no falla y muestra el estado correspondiente sin sobrescribir datos ajenos.

### 8.3 Accesibilidad, rendimiento y regresión

- [ ] **axe-core (WCAG 2 A/AA + buenas prácticas): 0 violaciones** en `/mi-lista` vacía, con elementos, con notas, con vista previa compartida y con el diálogo de compartir/confirmación (misma metodología que `README.md:364`).
- [ ] Recorrido completo solo con teclado (añadir desde ficha al menos una vez, ordenar, quitar, deshacer, compartir, imprimir, importar) sin trampas de foco.
- [ ] Sin desbordamiento horizontal a 320, 360, 390, 768, 1024, 1280 y 1440 px; navbar con tres enlaces legible a 320 px; texto al 200 % sin pérdida de contenido.
- [ ] `prefers-reduced-motion`: sin animaciones de reordenación ni transiciones.
- [ ] **Presupuesto JS:** `next build` no muestra aumento de más de ~3 KB gzip en el First Load JS de `/comunidades/[slug]` ni de más de ~25 KB gzip en el chunk de `/mi-lista`; no aparecen `motion`, `zod`, librerías de drag ni de PDF en los chunks de `/mi-lista`.
- [ ] `npm test` (36 existentes + nuevas), `npm run typecheck`, `npm run lint` y `npm run build` en verde.

---

## 9. Decisiones abiertas y alternativas descartadas

### 9.1 Decisiones abiertas (para confirmar antes de la fase 1)

1. **Acción principal en ficha y tabla.** ¿Se mantiene «Añadir al comparador» como primaria y «Añadir a mi lista» como secundaria, o se promociona la lista a primaria? *Recomendación:* ambas visibles, comparador primario en la fase 1; revisar con uso real. Afecta al pie de `DetailSheet` (dos filas en móvil).
2. **Límite de la lista.** 20 propuesto; alternativas 15 o 25–30. *Recomendación:* 20 como constante `MAX_LISTA`, sin costo si se cambia antes de publicar.
3. **Modelo de notas.** Nota común sobre 10 + una por `comunidadId:escala` para baremos ≠ 10 (propuesto) frente a una única nota con conversión proporcional (cómodo pero engañoso) o pedir la nota por cada elemento (inviable). *Recomendación:* el propuesto; opcionalmente, un asistente para Cataluña que aplique ×1,7 cuando corresponda.
4. **Umbral de la banda.** Mantener ±0,5 puntos en la escala del registro (coherente con la app) o usar un porcentaje de la escala (p. ej. 5 %) para escalas de 70/90. *Recomendación:* mantener ±0,5 ahora y revisarlo para toda la app a la vez.
5. **Formato del enlace compartido.** Query `?l=` (propuesto, coherente con el resto de la app) frente a fragmento `#l=` (no se envía al servidor, más privado, pero menos habitual y puede perderse en algún cliente). *Recomendación:* `?l=` con `noindex`; cambiar a `#` es un ajuste local de 10 líneas si se considera necesario.
6. **Resolución de enlaces.** Endpoint `GET /api/lista` (propuesto) frente a URL con instantánea (sin servidor, pero larga) o compartir solo PDF/JSON. *Recomendación:* endpoint; el proyecto ya tiene `/api/busqueda` dinámico.
7. **Notas en el PDF.** Incluirlas por defecto (propuesto: son útiles para familia/orientador) o añadir una casilla «Incluir mi nota en el PDF» desmarcada por privacidad. *Recomendación:* incluir con aviso visible en el diálogo de impresión; la casilla es fácil de añadir.
8. **Actualización automática o manual de cortes guardados.** *Recomendación:* manual («Actualizar cortes»), para no hacer peticiones en cada visita ni cambiar datos bajo los pies sin avisar.
9. **Puente con el comparador.** ¿«Pasar comparador a mi lista» y «Comparar seleccionadas» en fase 5, o solo lo primero? *Recomendación:* ambos, con el límite de 4 del comparador y sin vaciarlo nunca sin confirmación.
10. **Nombre y navegación.** «Mi lista» en navbar frente a «Preferencias» o solo acceso desde el footer/ficha. *Recomendación:* «Mi lista», con badge; si a 320 px no cabe con «Inicio», dejar la marca como enlace a Inicio.

### 9.2 Alternativas descartadas

- **Convertir el comparador en la lista** (evolución de `CompareProvider` a 20 elementos con modo «comparar 4»): rompe la tabla de 4 columnas, `cortefp-compare-v1`, los textos «de 4» y el flujo actual; se descarta por riesgo/beneficio.
- **Lista = selección de 4 del comparador reordenada**: no aprovecha el comparador para lo que ya hace bien (lado a lado) y obliga a quitar elementos para añadir nuevos.
- **Almacenar la lista solo como ids**: obliga a red en cada carga y a cargar payloads enormes; las instantáneas locales son pequeñas (~15–20 KB para 20 elementos).
- **Enlace con datos completos o comprimidos en la URL**: frágil por longitud y truncado; el endpoint dedicado resuelve el mismo problema con URLs de < 450 caracteres.
- **Arrastre con API HTML5 o con `@dnd-kit`**: HTML5 no funciona bien en táctil y no aporta teclado; la librería añade JS sin necesidad para 20 filas; se puede reconsiderar si se añaden listas múltiples o tableros.
- **Generar PDF en cliente con librería**: peso, accesibilidad y mantenimiento; la impresión nativa es superior para este caso.
- **Validar con Zod en cliente**: contra el presupuesto de JS documentado; la validación ligera compartida con el comparador es suficiente porque los datos proceden de la app y se revalidan en servidor.
- **Notas libres por elemento** («por qué me gusta este centro»): posible dato personal y más superficie de privacidad; fuera de alcance.
- **Sincronizar en cuenta/nube**: el requisito es guardar localmente sin registro; no se introduce backend de usuario.
