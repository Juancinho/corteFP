# 01 · Rediseño de la barra superior de navegación

> Estado: **implementado y verificado** en este worktree (rama `t3/redesign-top-navigation`, commit de la mejora). Este documento conserva el análisis, las decisiones, la propuesta funcional y técnica y lo que queda cableado para la integración con otras mejoras.

## 1. Resumen ejecutivo y recomendación

La barra superior pasa de dos enlaces («Inicio» y «Comparar») a una navegación completa y contenida en una sola fila:

**CorteFP | Mapa · Comunidades ▾ · Ciclos ▾ · Comparar (contador) · Mi lista (CTA azul) · buscador · tema**

- **Mapa** sustituye a Inicio (`/`): el logo ya vuelve al inicio y la home es el mapa.
- **Comunidades** abre un panel bajo demanda con las 19 siluetas de `CCAA_METADATA`, agrupadas en 16 territorios con notas cargadas y 3 sin listado público (Asturias, Extremadura y País Vasco).
- **Ciclos** abre un panel con el catálogo oficial completo (224 ciclos, dato servido desde el layout) y las 27 familias profesionales enlazadas a `/ciclos?familia=…`.
- **Comparar** mantiene el contador existente de `CompareProvider` como **contador canónico único** en la navbar; se elimina el número duplicado del CTA del dock (`CompareDock.tsx:163`) sin tocar el proveedor.
- **Mi lista** ocupa el hueco de CTA azul a la derecha. Como `/mi-lista` aún no existe en este worktree (pertenece a la mejora de lista personal), se muestra deshabilitado con «Próximamente» y un flag de una línea (`MI_LISTA_DISPONIBLE`) lo convierte en enlace cuando la ruta esté integrada; nunca lleva a un 404.
- **Cápsula activa deslizante** en CSS puro (`transform`/`width`, `.nav-pill`), sin importar Motion en ninguna página; `prefers-reduced-motion` la desactiva.
- **Móvil y tablet (< 1024 px)**: toda la navegación se pliega en un desplegable **«Explorar»** bajo la barra (accesos, comunidades con siluetas, familias plegables, fuentes y selector de tema Claro/Oscuro/Automático), evitando saturación y solapes desde 320 px.
- **Sin dependencias nuevas**: los desplegables siguen el patrón *disclosure* de WAI-ARIA APG (botón con `aria-expanded` + `aria-controls`, Escape, clic fuera, salida de foco, flechas), no el patrón `menu`/`menubar`.

**Recomendación**: integrar tal cual y activar «Mi lista» en el mismo PR o inmediatamente después de que aterrice `/mi-lista` (cambio de `MI_LISTA_DISPONIBLE = true` en `src/lib/nav.ts:33`). El resto de rutas futuras de otras mejoras (calendario, «dónde me da la nota», etc.) no se han inventado ni enlazado.

## 2. Estado actual relevante (análisis previo a la implementación)

| Pieza | Situación encontrada |
| --- | --- |
| `src/components/layout/FloatingNavbar.tsx` (94 líneas antes) | Solo dos enlaces: Inicio (`/`) y Comparar (`/comparar`) con `match` por `pathname`; sin iconos, sin desplegables. Cápsula activa como `span` absoluto con `animate-in fade-in-0` (solo fade). Badge del comparador anidado dentro del enlace con `aria-label` en un `span` (nombre accesible duplicado). Botón de búsqueda `GlassButton` de 40 px con `prefetchSearch` en puntero; `ThemeToggle` oculto por debajo de 390 px (`span.hidden.min-[390px]:block`). |
| `src/components/layout/PrefetchLink.tsx` | `next/link` con `prefetch={false}` y `router.prefetch()` en `mouseEnter`, `focus` y `touchStart`. Base del prefetch selectivo actual. |
| `src/components/layout/ThemeToggle.tsx` y `providers/ThemeProvider.tsx` | Tema claro/oscuro/sistema en `localStorage` (`cortefp-theme`), script inline sin destello, `cycleTheme` y `setTheme`. |
| `src/components/search/GlobalSearch.tsx` y `SearchDialog.tsx` | `GlobalSearchProvider` envuelve toda la app; `openSearch`, `prefetchSearch`; diálogo con `next/dynamic` (`ssr: false`), `Cmd/Ctrl + K`, debounce 110 ms, caché de 60 consultas y sugerencias desde `/api/busqueda`. |
| `src/components/fp/CompareDock.tsx`, `providers/CompareProvider.tsx`, `providers/AppProviders.tsx` | Fuente única `items`/`hydrated` (`localStorage` `cortefp-compare-v1`, máximo 4). El dock se importa en diferido solo cuando hay elementos o aviso de vaciado; usa `motion/react` + `Glass`. Contador visible a la vez en navbar y en el CTA del dock (dos números con el mismo dato) y chip «Comparador n/4» solo en `lg`. |
| `src/app/layout.tsx` | `FloatingNavbar` dentro de `AppProviders`; `viewportFit: "cover"`; enlace «Saltar al contenido»; páginas con `pt-28 sm:pt-32 lg:pt-36`. |
| `src/app/globals.css` | Tokens claro/oscuro, `--accent-strong` (`#1f5bff` / `#7fb0ff`), foco global `:focus-visible`, `.skip-link`, `.thin-scrollbar`, bloque global `prefers-reduced-motion` que anula duraciones de animación/transición. |
| Datos | `src/data/ccaa-metadata.ts` (19 territorios con `silueta: { viewBox, path }`, `notasPublicas`, colores), `src/data/ccaa-siluetas.json` (41,8 KB, ya incluido en el bundle cliente a través de `CompareProvider → ccaa-metadata`), `src/data/familias.ts` (27 familias con iconos Lucide), `data/catalogo-ciclos.json` (224 ciclos), `getResumenCatalogo()` en `src/data/repository.ts` (memorizado). |
| Rutas existentes | `/`, `/comunidades`, `/comunidades/[slug]` (19), `/ciclos` (lee `?q=`, `?grado=`, `?familia=`, `?con-notas=1` y escucha `cortefp:urlparams`), `/comparar`, `/fuentes`, `/api/busqueda`. **No existe** `/mi-lista` ni otras rutas de mejoras paralelas. |
| Documentación | `DESIGN.md` (Glass solo en capa funcional, cápsulas solo en navbar/CTA/dock, movimiento, móvil) y `README.md` §7 (26 páginas estáticas/SSG, prefetch selectivo, presupuesto JS, Motion solo donde anima, 14 scripts y ~1,39 MB decodificados en Galicia). `docs/screenshots/*.png` son capturas antiguas (muestran Inicio · Comunidades · Comparar) y no reflejan el estado actual. |

Fuentes oficiales consultadas el **15/12/2026**:

- Apple Human Interface Guidelines · Materials (<https://developer.apple.com/design/human-interface-guidelines/materials>): Liquid Glass como capa funcional de controles y navegación, variante `regular` para paneles con texto y uso moderado del efecto.
- W3C WAI-ARIA APG · Example Disclosure Navigation Menu (<https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/>): botón `aria-expanded` + `aria-controls`, `aria-current="page"` en el enlace activo, Escape devuelve el foco al botón, salir del bloque cierra, sin rol `menu`.
- Convenciones de Next.js 16.5: `node_modules/next/dist/docs/app/api-reference/components/link.md` y `.../guides/prefetching.md` (comportamiento de `prefetch` y `usePathname` en componentes cliente dentro del layout).

## 3. Propuesta funcional (implementada)

### 3.1 Escritorio (≥ 1024 px)

- **Marca** a la izquierda: logo + wordmark (solo icono por debajo de 640 px), enlace a `/` con `aria-label="CorteFP · Inicio"` y `PrefetchLink`.
- **Navegación principal** centrada en una lista `<ul>` con `<nav aria-label="Navegación principal">`:
  - **Mapa** (icono `Map`) → `/`, `aria-current="page"` cuando `pathname === "/"`.
  - **Comunidades** (icono `MapPinned` + chevron) → botón desplegable. Panel anclado bajo la barra (máx. 760 px, `Glass` regular) con cabecera «Comunidades · 16 con notas cargadas · 3 sin listado público», enlace «Ver todas» → `/comunidades` y rejilla de 2/3 columnas con las 19 siluetas monocromas y su nombre. Cada territorio enlaza a `/comunidades/<id>` con `PrefetchLink`; la comunidad abierta lleva `aria-current="page"`.
  - **Ciclos** (icono `GraduationCap` + chevron) → botón desplegable. Panel con dos tarjetas de acceso («Catálogo oficial completo · 224 ciclos · 4 niveles formativos» → `/ciclos`; «Familias en la portada» → `/#familias`) y la lista de las 27 familias con punto de color y enlace `/ciclos?familia=<nombre codificado>`.
  - **Comparar** (icono `GitCompareArrows`) → `/comparar`, con badge numérico (`items.length`) cuando `hydrated && items.length > 0`; el nombre accesible es «Comparar, 2 de 4 elementos seleccionados» (el badge es `aria-hidden`).
  - **Cápsula activa**: una sola `li.nav-pill` absoluta detrás de los enlaces que se desliza al cambiar de sección (Mapa, Comunidades, Ciclos o Comparar). Se oculta (opacidad 0) en rutas sin sección (`/fuentes`, `/mi-lista`).
- **Acciones a la derecha**: **Mi lista** (botón azul `Bookmark`, texto desde 640 px; deshabilitado con `title="Mi lista · próximamente"` mientras `MI_LISTA_DISPONIBLE === false`), **buscador** (botón circular `GlassButton` de 40 px; cierra cualquier panel y abre el buscador global; `aria-keyshortcuts="Control+K Meta+K"`) y **tema** (`ThemeToggle` circular de 40 px).

### 3.2 Móvil y tablet (< 1024 px)

- La barra queda en una sola fila: logo (mark; mark + wordmark desde 640 px) + **Explorar** (icono `Compass` + chevron, con icono en azul cuando hay sección activa) + **Mi lista** (círculo azul de 40 px con icono en < 640 px; icono + texto desde 640 px) + **buscador** (40 px). El toggle de tema sale de la barra por debajo de 640 px y aparece desde 640 px.
- **Explorar** abre un panel `Glass` a ancho completo bajo la barra, con scroll interno (`max-h` descontando `safe-area-inset-top/bottom`, `overscroll-contain`, `.thin-scrollbar`):
  1. Rejilla 2×2 de accesos: **Mapa**, **Ciclos** (catálogo · 224 ciclos), **Comparar** (hasta 4 opciones, con contador) y **Mi lista** (deshabilitado «Próximamente» mientras no exista la ruta).
  2. **Comunidades**: cabecera con «Ver todas» y la misma rejilla de 19 siluetas (2 columnas en móvil).
  3. **Familias profesionales · 27**: `<details>` nativo plegado por defecto con las 27 familias en 2 columnas.
  4. Pie: enlace «Fuentes oficiales y metodología» → `/fuentes` y selector de tema segmentado **Claro / Oscuro / Automático** (`aria-pressed`, `setTheme` directo, estado sincronizado con `ThemeProvider`).
- El panel se cierra al navegar, al pulsar fuera, con Escape (devolviendo el foco a `#nav-trigger-explorar`), al salir el foco y al cruzar el breakpoint de 1024 px.

### 3.3 Flujos y casos límite

- **Abrir/cerrar desplegable**: clic/Enter/Espacio en el botón alterna; `ArrowDown` abre (o entra si ya está abierto) y enfoca el primer control del panel; dentro del panel `ArrowDown/ArrowUp/Home/End` recorren los controles visibles; `Tab` sigue el orden natural y al salir el foco se cierra; Escape cierra y devuelve el foco; clic/toque fuera cierra. Solo hay un panel abierto a la vez.
- **Navegación desde un panel**: cualquier enlace cierra el panel al pulsar (`onNavigate`), además de cerrarse al cambiar `pathname` (cubre atrás/adelante).
- **Ruta activa desconocida** (`/fuentes`, 404): sin `aria-current` y cápsula oculta.
- **Hidratación**: en el HTML estático `usePathname()` devuelve `null` (igual que antes, el estado activo aparece tras hidratar). La cápsula se pinta en su sitio con `data-ready="false"` (sin transición) y solo después habilita las transiciones, de modo que no “vuela” desde 0 al cargar; el contador del comparador no muestra «0» antes de `hydrated`.
- **Comparador**: al añadir/quitar desde una ficha el badge de la navbar se actualiza al instante (mismo contexto); si cambia el ancho del enlace activo (por ejemplo al vaciar el comparador estando en `/comparar`), `ResizeObserver` + dependencia del efecto recalculan la cápsula. El dock sigue mostrando sus chips, el chip «Comparador n/4» en `lg` y el aviso `aria-live`; su CTA ya no repite el número.
- **Rutas que aún no existen**: «Mi lista» nunca enlaza a `/mi-lista` con el flag en `false`; no hay enlaces a otras rutas futuras.

### 3.4 Accesibilidad

- Landmarks `header` / `nav[aria-label="Navegación principal"]`; paneles con `role="region"` y `aria-label`; enlaces reales `<Link>` para destinos y `<button type="button">` para disclosures (sin `role="menu"`).
- `aria-expanded` y `aria-controls` en los tres disparadores; `aria-current="page"` en el enlace o disparador de la sección activa y en la comunidad abierta dentro del panel.
- Foco visible en todos los controles (`focus-visible:ring-2 ring-ring/50`); enlace «Saltar al contenido» se mantiene como primer foco; iconos decorativos con `aria-hidden="true"`; el botón de búsqueda conserva `aria-label` y `aria-keyshortcuts`.
- Objetivos táctiles: controles de barra de 40 px con separación de 6–8 px; filas de paneles con `min-h-11`/`min-h-12`; enlaces de familias `min-h-9` (35 px) dentro del panel con scroll.
- Contraste: texto con tokens `--foreground`/`--muted-foreground`; CTA azul con `text-white` en claro y `dark:text-neutral-950` en oscuro (mismo patrón que `.cta-primary` y el CTA del dock). El estado deshabilitado de «Mi lista» tiene opacidad 50 % y `disabled` (exento de contraste AA).
- Movimiento: la cápsula usa `.nav-pill` y el bloque global `prefers-reduced-motion` + regla explícita dejan la transición en `0s`; los paneles usan `animate-in` (fade + 4 px) también anulado.
- `forced-colors`: la cápsula mantiene borde y fondo de sistema (`ButtonText`/`ButtonFace`).
- No se usa trampa de foco porque los paneles no son modales (no bloquean el scroll ni oscurecen la página); el foco vuelve al disparador con Escape y el panel se cierra al salir del bloque.

### 3.5 Textos

- Navegación: «Mapa», «Comunidades», «Ciclos», «Comparar», «Mi lista», «Explorar».
- Paneles: «Ver todas», «Con notas cargadas», «Aún sin listado público de notas», «Catálogo oficial completo», «Familias en la portada», «Familias profesionales», «Fuentes oficiales y metodología», «Tema de la interfaz», «Claro», «Oscuro», «Automático», «Próximamente».
- Accesibles: «CorteFP · Inicio», «Abrir búsqueda global (Cmd o Ctrl + K)», «Comparar, N de 4 elementos seleccionados», «Ir al comparador (N de 4)», «Mi lista (próximamente)».

## 4. Propuesta técnica (implementada)

### 4.1 Arquitectura de componentes y archivos

| Archivo | Papel |
| --- | --- |
| `src/lib/nav.ts` (nuevo, 89 líneas) | Módulo puro sin React: `NAV_PRINCIPAL` (Mapa, Comunidades, Ciclos, Comparar), `RUTA_MI_LISTA`, `MI_LISTA_DISPONIBLE`, `getSeccionActiva`, `getComunidadActiva`, `hrefComunidad`, `hrefFamilia`, `agruparPorNotas`, `etiquetaContadorComparador`. Testeable en Vitest sin DOM. |
| `src/data/familias-base.ts` (nuevo) | `FAMILIAS_BASE` con `id`, `nombre`, `color`, `consolidada` de las 27 familias, sin iconos. Evita que la navbar arrastre los 28 iconos Lucide de `FAMILIAS_META`. |
| `src/data/familias.ts` (refactor) | Construye `FAMILIAS_META` mapeando `FAMILIAS_BASE` + `ICONO_POR_ID` (`FAMILIAS_META` en línea 71); mismas exportaciones y comportamiento que antes. |
| `src/components/layout/FloatingNavbar.tsx` (reescrito, 530 líneas) | Barra, marca, nav de escritorio con cápsula, botón «Explorar», `BotonMiLista`, buscador/tema, estado `panel`, medición de cápsula y manejadores de teclado/foco/fuera. |
| `src/components/layout/NavPanels.tsx` (nuevo, 539 líneas) | `PanelComunidades`, `PanelCiclos`, `PanelExplorar` y subcomponentes (`ListaComunidades`, `ItemComunidad`, `ListaFamilias`, `TarjetaCiclos`, `FilaAcceso`, `SelectorTema`). |
| `src/app/layout.tsx` | `getResumenCatalogo().total` en servidor (línea 104) y prop `catalogoTotal` a `FloatingNavbar` (línea 123); un único número en el payload RSC. |
| `src/app/globals.css` | `.nav-pill` y `[data-ready="false"]` (líneas 285–300), `forced-colors` y `prefers-reduced-motion` (línea 974). |
| `src/components/fp/CompareDock.tsx` | CTA sin el número duplicado; `aria-label="Ir al comparador (N de 4)"` (línea 163). El contador canónico queda en la navbar. |
| `tests/nav.test.ts` (nuevo) | 9 pruebas de helpers, agrupación de territorios, siluetas y coherencia `FAMILIAS_BASE`/`FAMILIAS_META`. |
| `DESIGN.md`, `README.md` | Actualizados: navegación, móvil, cápsula CSS, presupuesto JS y recuento de tests (45). |

### 4.2 Estado: URL y `localStorage`

- **URL**: la sección activa y la comunidad abierta se derivan de `usePathname()`; el estado del panel es local (`openPanel`), no se persiste ni ensucia la URL/historial. Los enlaces de familia usan `?familia=<nombre>` (ya soportado por `CatalogoCiclos` al montar y vía `cortefp:urlparams`).
- **`localStorage`**: no se añade ninguna clave nueva. Se reutilizan `cortefp-compare-v1` (comparador) y `cortefp-theme` (tema). «Mi lista» usará la clave que defina su propia mejora cuando se active el flag.

### 4.3 Rendimiento y presupuesto JS

- **Motion fuera de la navbar**: cero importaciones de `motion/react` en `FloatingNavbar`/`NavPanels`; la cápsula es CSS (`transform`/`width`/`opacity`) y los paneles usan `tw-animate-css` (ya presente). Verificado en el build: 0 scripts iniciales con `motion/react`/`MotionConfig` en `/ciclos`.
- **Paneles condicionales**: `PanelComunidades`, `PanelCiclos` y `PanelExplorar` solo se renderizan cuando `panel` coincide; el HTML estático no contiene `id="nav-panel-…"` ni las 19 siluetas ni las 27 familias.
- **Prefetch selectivo**: se mantiene `PrefetchLink` (prefetch al pasar el puntero, enfocar o tocar) en marca, enlaces de nav, territorios, familias y accesos. No se usa `prefetch` automático de Next; el footer sigue con `prefetch={false}`. El panel no precarga nada al abrirse salvo los enlaces que el puntero/foco vaya tocando.
- **Datos**: las siluetas ya viajaban en el bundle cliente por `CompareProvider → ccaa-metadata`; `FAMILIAS_BASE` evita añadir iconos; el único dato nuevo en RSC es `catalogoTotal` (número).
- **Medición del build (15/12/2026, `/ciclos`)**: 16 scripts iniciales frente a 15 del build anterior del checkout principal; 1.029,4 KB decodificados frente a 1.006,9 KB (+22,5 KB) y **329,6 KB gzip frente a 323,1 KB gzip (+6,5 KB gzip)**. El chunk de la navbar/paneles mide 28,4 KB sin comprimir / 8,2 KB gzip; no hay chunks de Motion entre los scripts iniciales. Medición aproximada con hashes de chunk distintos entre builds.
- **CSS**: solo se añaden ~15 líneas (`.nav-pill`, `forced-colors`, `prefers-reduced-motion`).

### 4.4 Dependencias

Ninguna dependencia nueva. Se descartó añadir `@radix-ui/react-navigation-menu` o `@radix-ui/react-dropdown-menu`, y también reutilizar `Popover` de Radix en la navbar (ya instalado pero habría sumado su chunk al layout raíz y no aporta más que el patrón disclosure para listas de enlaces).

## 5. Datos y fuentes necesarios

- **Existentes y usados**: `CCAA_METADATA` (19 territorios, `notasPublicas`, `silueta`, colores), `FAMILIAS_BASE`/`FAMILIAS_META` (27 familias), `getResumenCatalogo().total` (224 ciclos oficiales; `data/catalogo-ciclos.json`), contador de `CompareProvider` y estado de `ThemeProvider`.
- **No existen en el repo**: la ruta `/mi-lista`, su modelo de datos, su proveedor y su clave de `localStorage` (los definirá la mejora de lista personal); métricas de uso de la barra (no hay analítica); capturas actualizadas de la nueva barra en `docs/screenshots/`.
- **Verificación**: no se han necesitado datos externos nuevos. Cualquier ampliación futura (por ejemplo contadores por familia en el panel «Ciclos») debería calcularse en servidor con `getCatalogoCiclos()` y pasarse como prop, no importando `data/catalogo-ciclos.json` (118 KB) en cliente.

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| **Precisión orientativa**: la navbar podría sugerir rankings o dificultad | Los paneles solo listan territorios, familias y accesos; no muestran notas ni colores de dificultad. El color de familia es solo punto identificativo y se mantiene el aviso legal del pie. |
| **Privacidad**: contadores y «Mi lista» en cliente | Todo vive en `localStorage` del dispositivo; no hay cookies, analítica ni envío de datos al servidor. No se añade clave nueva; la futura lista personal deberá seguir el mismo criterio. |
| **Escalas autonómicas**: posible mezcla visual | La navbar no muestra cifras de corte; si en el futuro se añaden rangos a los paneles, deben respetar la escala original de cada comunidad (como en tabla y ficha) y no normalizar sin avisar. |
| **Accesibilidad**: foco, contraste del cristal, zoom bloqueado | Patrón disclosure APG, Escape/clic fuera/cierre al salir, `aria-current`, foco visible, `aria-hidden` en iconos y badge, `prefers-reduced-motion`, `forced-colors`. El viewport sigue bloqueando zoom por decisión de producto anterior (README §8); se recomienda prueba con lector de pantalla y zoom de navegador en la integración. |
| **Desincronización del contador** | Fuente única `CompareProvider`; la navbar solo lee `items.length` y `hydrated`; se eliminó el segundo número del dock. |
| **Regresión de rendimiento** | Sin Motion ni dependencias nuevas; paneles condicionales; `FAMILIAS_BASE` separado; medición de +6,5 KB gzip en `/ciclos`. |
| **Confusión con «Mi lista» deshabilitado** | Estado visual atenuado + `title` + texto «Próximamente» en Explorar; se activa con flag en cuanto exista la ruta. |
| **Enlaces rotos con mejoras paralelas** | Solo se enlaza a rutas existentes (`/`, `/comunidades`, `/comunidades/<id>`, `/ciclos`, `/comparar`, `/fuentes`, `/#familias`). |

## 7. Plan de implantación por fases y esfuerzo

Estimaciones orientativas (no medidas con cronómetro):

| Fase | Trabajo | Esfuerzo estimado |
| --- | --- | --- |
| 0 | Análisis de navbar, buscador, dock, estilos, rendimiento y accesibilidad | 2–3 h |
| 1 | `nav.ts`, `familias-base.ts`, barra de escritorio, cápsula CSS, contador canónico y CTA del dock | 3–4 h |
| 2 | Paneles Comunidades (siluetas) y Ciclos (catálogo + familias) con disclosure accesible | 4–5 h |
| 3 | «Explorar» móvil con siluetas, familias plegables y selector de tema | 3–4 h |
| 4 | Tests Vitest, documentación (DESIGN/README/propuesta) y verificación typecheck/lint/test/build + Edge headless | 2–3 h |
| 5 | Integración final con `/mi-lista` (activar flag, revisar prefetch y provider) | 1–2 h (fuera de este worktree) |
| **Total** | Fases 0–4 completadas en este worktree | **~14–19 h** |

## 8. Criterios de aceptación y pruebas

**Automatizadas (ejecutadas el 15/12/2026):**

- `npm run typecheck` → **exit 0**.
- `npm run lint` → **exit 0** (0 errores, 0 avisos).
- `npm test` → **exit 0**: 2 archivos, **45 tests superados** (36 previos + 9 nuevos en `tests/nav.test.ts`: orden y etiquetas de `NAV_PRINCIPAL`, sección activa para todas las rutas y nulos, comunidad activa y URIs malformadas, `hrefFamilia` codificado para las 27 familias, flag de «Mi lista», etiqueta accesible del contador, 16/3 territorios, siluetas con `viewBox`/`path`, coherencia de 27 familias base/meta).
- `npm run build` → **exit 0**: 26 páginas estáticas/SSG (las mismas rutas que antes) + `/api/busqueda` dinámica; `prebuild` regenera el índice de búsqueda (5.880 destinos).

**Comprobación funcional en navegador (Edge headless vía CDP contra `next start`, 15/12/2026):** 29 de 30 comprobaciones superadas; la única marcada como fallo fue un selector defectuoso del propio script de verificación (buscaba el primer `[aria-hidden]` del enlace y encontraba el icono SVG en vez del badge); el DOM confirmó texto `Comparar1` y `aria-label="Comparar, 1 de 4 elemento seleccionado"`. Comprobado:

- Escritorio 1280×900 en `/ciclos`: etiquetas `["Mapa","Comunidades","Ciclos","Comparar"]`, `aria-current="page"` en Ciclos, cápsula visible alineada (x/w exactos) y con `transition-property: transform, width, opacity`; «Explorar» oculto; toggle de tema visible; «Mi lista» deshabilitado con aviso.
- Panel Comunidades: 19 enlaces y 19 siluetas, `aria-expanded="true"`, textos 16/3; Escape cierra y devuelve el foco a `nav-trigger-comunidades`; clic fuera (pointerdown) cierra; navegar a `/comunidades/madrid` cierra el panel, marca Comunidades y la comunidad activa dentro del panel.
- Panel Ciclos: 27 enlaces de familia (primero `/ciclos?familia=Actividades%20F%C3%ADsicas%20y%20Deportivas`), texto «224 ciclos».
- Comparador: añadir un elemento actualiza badge y `aria-label` de la navbar; el CTA del dock queda en «Comparar» con `aria-label="Ir al comparador (1 de 4)"`.
- Mapa como sección activa en `/`, cápsula deslizada a su posición; en `/fuentes` sin `aria-current` y cápsula con opacidad 0.
- Móvil 390×844: nav de escritorio oculta, «Explorar» visible, tema fuera de la barra; panel con 19 comunidades, 27 familias (en `<details>`), selector Claro/Oscuro/Automático; cambiar a Oscuro aplica `.dark`, guarda `cortefp-theme=dark` y actualiza `aria-pressed`; el panel se cierra al pasar a escritorio.
- Sin desborde horizontal ni de barra en 320, 360, 390, 640, 768, 1024, 1280 y 1440 px.
- Con `prefers-reduced-motion: reduce`, `transition-duration` de `.nav-pill` es `0s`.

**Criterios de aceptación para la integración final:**

1. `MI_LISTA_DISPONIBLE = true` solo cuando exista `/mi-lista`; el botón pasa a `<PrefetchLink>` azul con `aria-label="Mi lista"` y la fila de Explorar deja de estar deshabilitada.
2. Si la mejora de lista personal añade contador, que provenga de su propio provider con `hydrated` y sin mostrar «0» antes de hidratar.
3. Pasar axe-core y prueba manual con teclado y lector de pantalla sobre la barra, ambos paneles y «Explorar» en claro y oscuro.
4. Mantener el presupuesto: sin Motion en scripts iniciales de páginas estáticas y sin rutas nuevas enlazadas que no existan.

## 9. Decisiones abiertas y alternativas descartadas

- **«Mapa» → `/` frente a `/#explorador`**: se eligió `/` (home = mapa, activo en la portada, misma convención que el logo). Descartado `/#explorador` por ambigüedad de estado activo y por el scroll a hash en navegación cliente; el ancla `#explorador` sigue disponible desde el hero.
- **Desplegables al pasar el puntero**: descartado en esta fase; abrir con clic/teclado evita aperturas accidentales, funciona igual en táctil y simplifica foco/Escape. Podría añadirse *hover-intent* con retardo como mejora posterior.
- **Radix Popover / `@radix-ui/react-navigation-menu` / menú de Glisse**: descartados para no sumar JS al layout raíz ni una dependencia nueva; el patrón disclosure cubre los requisitos de accesibilidad sin rol `menu`.
- **Mover el contador del dock a la navbar**: hecho; el dock conserva chips y chip de capacidad `n/4` en `lg`, y su CTA mantiene solo texto + `aria-label` con el conteo.
- **«Mi lista» deshabilitado frente a enlazar a `/mi-lista`**: elegido deshabilitado con flag para no provocar 404 en este worktree. **Decisión abierta**: confirmar la ruta definitiva (`/mi-lista`), la clave de `localStorage` y el nombre del provider con la mejora de lista personal; el cableado es cambiar `MI_LISTA_DISPONIBLE` y, si aporta contador, conectar su contexto en `FloatingNavbar`.
- **`catalogoTotal` por prop desde el layout frente a constante o importar el JSON**: elegido servidor → prop; una constante `224` se desincronizaría al regenerar el catálogo e importar el JSON en cliente añadiría 118 KB.
- **Poner el toggle de tema también en la barra móvil**: descartado por espacio; en < 640 px vive en «Explorar» (siempre accesible, también por debajo de 390 px, donde antes se ocultaba).
- **Rutas futuras** (`/calendario`, `/donde-me-da-la-nota`, etc.): no se han implementado ni enlazado; si se incorporan, «Explorar» y los paneles admiten más filas sin ensanchar la barra de escritorio.
