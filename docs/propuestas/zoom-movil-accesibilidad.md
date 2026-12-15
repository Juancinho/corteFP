# Accesibilidad · Permitir ampliar la página mediante zoom en móvil

> Estado: **implementado en el worktree** (rama `t3/mobile-accessibility-zoom`) el 15/12/2026. Este documento conserva el análisis, las decisiones y el plan; al final se indica qué se ha implementado y qué queda pendiente de verificación en dispositivos reales.

## 1. Resumen ejecutivo y recomendación

CorteFP bloqueaba el zoom en móvil con `maximumScale: 1` y `userScalable: false` en el `viewport` de `src/app/layout.tsx` (líneas 84–94 antes del cambio). Esa decisión estaba documentada como «comportamiento de app nativa» (`README.md` §7 y §8; `DESIGN.md` «Móvil y comportamiento nativo») y obligaba a desactivar a propósito la regla `meta-viewport` de axe-core en las auditorías (`README.md` línea 364).

El bloqueo es incompatible con **WCAG 2.2 · 1.4.4 Resize Text (AA)**: el texto debe poder ampliarse hasta el 200 % sin pérdida de contenido ni funcionalidad, y la técnica G142 exige no impedir el zoom del navegador. La regla `meta-viewport` de axe-core (impacto crítico; WCAG 2.0/2.1/2.2 AA y EN 301 549) exige eliminar `user-scalable="no"` y que `maximum-scale` no sea menor que 2. Además, según MDN, **iOS 10+ ya ignora `maximum-scale` y `user-scalable` en Safari por defecto**, de modo que el bloqueo solo afectaba de forma efectiva a Android Chrome y navegadores/webviews que sí lo respetan: la experiencia ya era inconsistente entre plataformas.

**Recomendación (y decisión tomada):**

1. Eliminar `maximumScale` y `userScalable` del viewport (sin tope artificial; si alguna vez se pusiera, nunca por debajo de 2 y MDN recomienda 5).
2. Mantener la sensación nativa **sin bloquear el gesto**: `touch-action: manipulation` solo en controles (equivale a `pan-x pan-y pinch-zoom`: **no** bloquea el pellizco, solo elimina el doble toque), campos de texto a 16 px en todos los anchos para que iOS no amplíe por su cuenta al enfocar, `viewport-fit=cover` y `safe-area-inset`.
3. Hacer que la interfaz sobreviva al zoom: con viewport corto (`max-height: 480px`, típico del zoom de escritorio al 200–400 % y de móvil apaisado) la navbar pasa al flujo normal, la barra de filtros sticky se suelta, el dock del comparador deja de ser fijo y las hojas/buscador pasan a pantalla completa con un único scroll. Al ampliar con pellizco en móvil (`visualViewport.scale`), se retiran navbar y dock y se suelta la barra sticky.
4. Actualizar `README.md` y `DESIGN.md`, mantener `meta-viewport` activa en axe y añadir pruebas Vitest de regresión.

El núcleo es de bajo riesgo y esfuerzo pequeño–medio; el grueso del trabajo está en probar zoom real en iOS Safari, Android Chrome y lectores de pantalla.

## 2. Estado actual relevante (antes del cambio)

| Área | Archivo y líneas | Situación |
| --- | --- | --- |
| Viewport | `src/app/layout.tsx:84-94` | `maximumScale: 1`, `userScalable: false`, `viewportFit: "cover"`. Next emite `maximum-scale=1, user-scalable=no` (verificado en `node_modules/next/dist/lib/metadata/metadata-elements.js:52-56` del checkout principal, solo lectura). |
| Documentación | `README.md:355`, `README.md:364`, `DESIGN.md:109`, `DESIGN.md:134` | Declaran el bloqueo de zoom como decisión de producto y la desactivación deliberada de `meta-viewport` en axe. |
| CSS global | `src/app/globals.css:179-245` | `html` con `scroll-behavior: smooth`, `scroll-padding-top: 6rem`, `overscroll-behavior-y: none`; `body` con `overflow-x: clip` y `min-height: 100dvh`; `touch-action: manipulation` en `a, button, [role=button]`; campos forzados a 16 px **solo** bajo `@media (max-width: 639px)`. |
| Navbar | `src/components/layout/FloatingNavbar.tsx:32-36` | `header` fijo arriba con `safe-area-inset-top`, `Glass` en píldora, textos de 11,5–13 px; cambio de tema oculto por debajo de 390 px. |
| Barra de filtros fija | `src/components/fp/CommunityExplorer.tsx:363,379`; `src/components/fp/FilterBar.tsx` | Dos wrappers `sticky` con `top: calc(4.55rem / 4.95rem / 5rem + safe-area-inset-top)`; cápsula móvil con botón de 40 px y textos de 12–13 px; inputs de 13 px (`FilterBar.tsx:104,460,703`); `CommandInput` de 13 px; `PopoverContent` con `min-w-[280px]` (`FilterBar.tsx:201`). |
| Hojas | `src/components/ui/sheet.tsx:57-66,106`; `src/components/fp/DetailSheet.tsx:140-180,614`; `src/components/fp/CommunityExplorer.tsx:442-488` | Hoja inferior `max-h-[92dvh]` en móvil (`<768px`) y lateral derecha `w-full sm:max-w-[580px]`; cabecera y pie `shrink-0`, contenido central con scroll propio; pie con `safe-area-inset-bottom`. |
| Buscador global | `src/components/search/SearchDialog.tsx:165,195,327,348` | Móvil a pantalla completa `h-[100dvh]`; desde 640 px, diálogo centrado `max-h-[82dvh]`; input `text-[16px] sm:text-[15.5px]` (15,5 px en horizontal/iPad → auto-zoom iOS al enfocar). |
| Mapa | `src/components/map/SpainMap.tsx:546-665,719-803`; `globals.css:546-563,677-688` | SVG `viewBox 0 0 1000 760` a `width: 100%`; `.map-canvas { overflow: hidden }`; tooltip de 264 px oculto en `(hover: none)`; controles móviles en una fila de 44 px; vista de lista alternativa (`VistaLista`, `SpainMap.tsx:300-403`) con filas de 56 px. No hay `touch-action: none`. |
| Tabla y tarjetas | `src/components/fp/ResultsTable.tsx:312,384,608-754` | Tabla de escritorio solo desde `lg` (1024 px); en móvil/tablet lista plana que refluye. Algunos metadatos usan `truncate`/`line-clamp` (el nombre completo está en la ficha). |
| Comparador | `src/components/fp/CompareView.tsx:185`; `src/components/fp/CompareDock.tsx:35,60,104` | Rejilla con scroll horizontal y primera columna sticky (excepción válida de tabla); dock fijo inferior con chips de 172 px y scroll horizontal. |
| Pruebas | `tests/fp.test.ts`; `package.json` | 36 pruebas de dominio; sin pruebas de accesibilidad ni de viewport. `axe-core` 4.14.1 aparece solo como dependencia transitiva de `eslint-plugin-jsx-a11y` (`package-lock.json:4488,5694-5703`); no hay script de auditoría axe en el repo. |

Limitaciones detectadas en el análisis:

- El bloqueo de zoom no evitaba el auto-zoom de iOS al enfocar inputs en horizontal/iPad porque la regla de 16 px solo cubría `< 640px` y `SearchDialog` bajaba a 15,5 px desde `sm`.
- Las barras fijas consumen altura fija en píxeles CSS: a 400 % de zoom de escritorio (viewport ≈ 320×192 CSS px) la navbar (~52 px) más la barra sticky (~52 px) dejarían poco más de 80 px de contenido; en hojas, cabecera y pie fijos pueden dejar el contenido central casi sin altura.
- `body { overflow-x: clip }` oculta desbordes horizontales en lugar de permitir scroll; es una red de seguridad que puede esconder recortes al ampliar y debe auditarse en pruebas reales.
- La auditoría axe «0 violaciones» no es reproducible desde el repo (no hay script ni informe versionado) y además excluía `meta-viewport`.

## 3. Propuesta funcional

### 3.1 Comportamiento esperado

- **Pellizco en móvil**: el usuario puede ampliar y desplazarse por cualquier pantalla (inicio, mapa, comunidad, tabla/tarjetas, catálogo, fuentes, comparador, hojas abiertas y buscador). El zoom es cosa del navegador; no se añade botón A+/A− ni se guarda estado.
- **Doble toque**: en controles (`a`, `button`, `[role="button"]` y componentes interactivos de Glisse) `touch-action: manipulation` sigue desactivando el doble toque para eliminar retardo; en el resto del contenido el doble toque amplía si el navegador lo ofrece. El pellizco funciona en todas partes. No se usa `touch-action: none` en mapa, cuerpo ni overlays.
- **Sensación nativa**: sin resaltado táctil, sin rebote (`overscroll-behavior-y: none`), `safe-area` respetada, sin retardo de doble toque, y **sin zoom automático al enfocar**: todos los `input` de texto, `select` y `textarea` tienen 16 px en cualquier ancho (móvil vertical, horizontal, tablet), manteniendo el zoom solo cuando la persona lo pide.
- **Al ampliar (viewport corto o pellizco)**:
  - Navbar: con `max-height: 480px` pasa al flujo normal (deja de tapar) y el hueco superior de páginas y cabeceras se reduce a 1 rem; con pellizco móvil (`data-zoom="in"`) se oculta mientras dura la ampliación (vuelve al reducir; el flujo no se desplaza porque es `fixed`).
  - Barra de filtros sticky: se suelta (`position: static`) tanto con viewport corto como con pellizco; conserva su espacio en flujo, así que no hay salto de scroll.
  - Hojas (filtros y ficha): con viewport corto ocupan toda la pantalla (`100dvh`, sin radios) y pasan a tener un único scroll con cabecera, contenido y pie en flujo, de modo que los botones «Cerrar», «Ver N resultados» y «Añadir al comparador» son alcanzables aunque el viewport tenga ~200 px de alto.
  - Buscador global: con viewport corto vuelve al formato pantalla completa (también desde 640 px), sin pie de atajos, con input y lista utilizables.
  - Dock del comparador: deja de ser fijo con viewport corto (queda en flujo tras el pie) y se oculta durante el pellizco; el estado del comparador no se pierde.
- **Mapa**: no se implementan gestos propios de pan/zoom (evitar `touch-action: none` y complejidad accesible). El pellizco amplía el SVG completo; la vista de lista (`Cambiar a vista de lista de comunidades`) sigue siendo la alternativa reflow-friendly para pantallas pequeñas o zoom alto, con filas de 56 px y enlaces de 44 px.
- **Mobile/escritorio**: en escritorio el zoom del navegador reduce el viewport CSS (200 % sobre 1280 px ≈ 640 px; 400 % ≈ 320 px) y activa los breakpoints existentes (tarjetas móviles en lugar de tabla, barra sticky en lugar de toolbar). Con `max-height: 480px` se liberan las capas fijas. En móvil el pellizco no cambia el viewport CSS y lo cubre `usePageZoom` + CSS.
- **Textos**: no se añade copy nuevo visible ni cambios de tono; se mantienen etiquetas accesibles existentes (`aria-label` de mapa, filtros, «Mi nota sobre 28», etc.). En la ficha y filtros, textos de leyenda de escalas autonómicas (`/28`, `/70`, «escala autonómica») deben seguir legibles y no recortados al 200–400 %.

### 3.2 Casos límite

- Móvil apaisado (p. ej. 844×390 CSS px): ancho `≥ sm`, por lo que antes los inputs quedaban a 13–15,5 px y disparaban auto-zoom iOS; ahora quedan a 16 px. Altura 390 ≤ 480 → navbar static, filtros static, hojas/buscador a pantalla completa.
- Teclado virtual + zoom: `interactive-widget` por defecto redimensiona el viewport visual; el input enfocado permanece visible porque no hay auto-zoom añadido y el scroll interno de hojas sigue funcionando.
- Zoom con hoja abierta: Radix Dialog bloquea scroll del fondo y atrapa el foco; el contenido de la hoja (scroll único en viewport corto) sigue desplazándose y el cierre está accesible por botón, `Esc` o overlay.
- Zoom + `prefers-reduced-motion`: las reglas nuevas no añaden animaciones; `data-zoom` solo conmuta posición/visibilidad.
- Truncados: nombres de ciclo/centro en tarjetas móviles usan `line-clamp`/`truncate`; el contenido completo está en la ficha (permitido por 1.4.4 si es accesible al activar). En el combobox de familia el valor seleccionado puede truncarse a 400 %; la lista completa se abre al pulsar.

### 3.3 Accesibilidad y pruebas con lectores

- El zoom no altera el árbol de accesibilidad: `role="button"` + `aria-label` en regiones del mapa, Ceuta/Melilla y filas de lista; `aria-current`, `aria-pressed`, `aria-live` del comparador y buscador se mantienen.
- VoiceOver/TalkBack: los gestos de lector no se ven afectados por `touch-action`; al ampliar con zoom de navegador o de sistema, el foco y las etiquetas deben seguir anunciándose. Verificar que ocultar la navbar con `data-zoom="in"` no atrapa el foco (la navbar solo se oculta visualmente con `display:none`, por lo que sus enlaces salen del orden de tabulación mientras dura el pellizco y vuelven al reducir; el foco no queda dentro porque el gesto de pellizco no enfoca enlaces).
- Mejoras relacionadas opcionales (no incluidas para no mezclar alcance): llevar a 44–48 px objetivos táctiles hoy de 24–36 px (cerrar hoja `size-9`, limpiar búsqueda `size-8`, quitar del comparador `size-8`, paginación `size-8`, botón de info `size-6`); referencia web.dev: 48 px y 8 px de separación.

## 4. Propuesta técnica

### 4.1 Modelo de datos y estado

- Sin cambios en `data/`, esquemas Zod ni payloads.
- El zoom es estado del navegador: **no** se guarda en `localStorage`, URL ni cookies.
- `src/lib/viewport.ts`: `VIEWPORT_POLICY` (`width`, `initialScale`, `viewportFit`) tipado con `satisfies Omit<Viewport, "themeColor">`; `layout.tsx` lo expande y añade `themeColor`.
- `src/lib/zoom.ts`: `ZOOM_ENTRADA = 1.2`, `ZOOM_SALIDA = 1.05` y `esZoomActivo(escala, activo)` con histéresis y tolerancia a valores no finitos.
- `src/hooks/use-page-zoom.ts`: escucha `window.visualViewport` (`resize`, pasivo, throttled con `requestAnimationFrame`) y alterna `document.documentElement.dataset.zoom = "in"`; limpia listener, rAF y atributo al desmontar. No usa `scroll` (solo interesa `scale`).

### 4.2 Archivos tocados

| Archivo | Cambio |
| --- | --- |
| `src/app/layout.tsx` | Viewport sin `maximumScale` ni `userScalable`; usa `VIEWPORT_POLICY`. |
| `src/lib/viewport.ts` (nuevo) | Política de viewport reutilizable y testeable. |
| `src/lib/zoom.ts` (nuevo) | Histéresis de detección de zoom. |
| `src/hooks/use-page-zoom.ts` (nuevo) | Hook de `visualViewport` → `data-zoom`. |
| `src/components/providers/AppProviders.tsx` | Llama a `usePageZoom()` una vez para toda la app. |
| `src/app/globals.css` | 16 px global en campos (fuera del media query de 639 px); comentario de `touch-action`; reglas fuera de `@layer` para `@media (max-height: 480px)` (`.site-navbar`, `.page-top`, `.filter-bar-sticky`, `.compare-dock`, `.sheet-content`, `.sheet-scroll`, `.sheet-header`, `.sheet-footer`, `.search-dialog-content`, `.search-dialog-footer`) y para `html[data-zoom="in"]`. |
| `src/components/layout/FloatingNavbar.tsx` | Clase `site-navbar`. |
| `src/components/home/HomeHero.tsx`, `CommunityHeader.tsx`, `EmptyCommunity.tsx`, páginas `fuentes`, `ciclos`, `comunidades`, `comparar`, `not-found` y `loading.tsx` | Clase `page-top` en el contenedor con `pt-28 sm:pt-32 lg:pt-36`. |
| `src/components/fp/CommunityExplorer.tsx` | Clases `filter-bar-sticky` en ambas barras, `sheet-filtros` en la hoja y `sheet-scroll` en su contenido. |
| `src/components/fp/DetailSheet.tsx` | Clases `sheet-header`, `sheet-scroll` y `sheet-footer`. |
| `src/components/ui/sheet.tsx` | Clases base `sheet-content`, `sheet-header`, `sheet-footer`. |
| `src/components/search/SearchDialog.tsx` | `search-dialog-content`, `search-dialog-footer`; input a `text-[16px]` también desde `sm` (se elimina `sm:text-[15.5px]`). |
| `src/components/fp/CompareDock.tsx` | Clase `compare-dock` en los dos contenedores fijos (dock y aviso de deshacer). |
| `tests/a11y-zoom.test.ts` (nuevo) | 5 pruebas: política de viewport sin bloqueo, `layout.tsx` sin `maximumScale`/`userScalable`, 16 px sin media query y ausencia de `touch-action: none`, histéresis de zoom y valores no finitos. |
| `README.md`, `DESIGN.md` | Documentación actualizada (zoom permitido, 16 px globales, viewport corto, `visualViewport`, regla `meta-viewport` activa, 41 pruebas). |

### 4.3 Rendimiento y presupuesto JS

- Sin dependencias nuevas.
- El meta viewport y el CSS no añaden bytes de JS; el hook `usePageZoom` y `esZoomActivo` suponen menos de ~1 KB gzip y se ejecutan una vez por carga con un listener pasivo y rAF solo durante el gesto. No se añade nada al servidor ni a los payloads.
- Las reglas CSS nuevas son acotadas por media query/atributo y no animan propiedades; no afectan al render en estado normal.

### 4.4 Actualización de axe/README

- `README.md` §8 ya no dice que `meta-viewport` se desactive; indica que se mantiene activa y que debe repetirse la auditoría con axe DevTools/Lighthouse sin exclusiones. `meta-viewport` pasa con `width=device-width, initial-scale=1, viewport-fit=cover` (sin `maximum-scale` ni `user-scalable`).
- No se añade dependencia `axe-core`/Playwright: la comprobación automatizada del repo es Vitest (`tests/a11y-zoom.test.ts`); la auditoría axe sigue siendo manual/DevTools (o futura devDependency si se quiere CI).

## 5. Datos y fuentes necesarios

No hacen falta datos nuevos de dominio. Para verificar se necesitan pruebas en dispositivos/navegadores reales y fuentes normativas:

- W3C, *Understanding SC 1.4.4 Resize Text (Level AA)*, https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html (consultado 15/12/2026; página actualizada 06/09/2026).
- W3C, *Understanding SC 1.4.10 Reflow (Level AA)*, https://www.w3.org/WAI/WCAG22/Understanding/reflow.html (consultado 15/12/2026; actualizada 04/10/2026).
- Deque University, *axe rule meta-viewport (axe-core 4.10)*, https://dequeuniversity.com/rules/axe/4.10/meta-viewport (consultado 15/12/2026; impacto crítico, WCAG 1.4.4, exige ausencia de `user-scalable="no"` y `maximum-scale >= 2`).
- MDN, *`<meta name="viewport">`*, https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport (consultado 15/12/2026; actualizado 23/09/2026; iOS 10+ ignora `maximum-scale` y `user-scalable` por defecto; recomienda `width=device-width`; mínimo WCAG 2× y buena práctica 5×).
- MDN, *`touch-action`*, https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action (consultado 15/12/2026; modificado 20/04/2026; `manipulation` = pan + pinch-zoom sin doble toque; `none` inhibe el zoom).
- web.dev, *Accessible tap targets*, https://web.dev/articles/accessible-tap-targets (consultado 15/12/2026; 48 px y 8 px de separación como referencia).
- Next.js local: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-viewport.md` y `node_modules/next/dist/lib/metadata/metadata-elements.js:52-56` (cómo se serializan `maximumScale`/`userScalable`).

Datos no presentes en el repo: informe/script de la auditoría axe anterior, resultados de pruebas en dispositivos reales, y métricas de uso de zoom. No se inventan: deben obtenerse ejecutando la matriz de pruebas y registrando fecha/versión del navegador; si se quiere CI, valorar `@axe-core/playwright` como devDependency justificada.

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Cambios de layout por 16 px global en inputs (más densidad visual en barra de filtros/buscador) | Los controles ya tienen altura 40–44 px; revisar capturas a 320–1440 px y ajustar padding si hiciera falta. Afecta solo a campos de texto, no a sliders/checks. |
| Auto-zoom iOS persiste en inputs de Glisse (`SearchField`) o controles con `font-size` propio | `globals.css` fuerza `font-size: 16px !important` a todo `input` de texto; probar en iPhone real el hero (readOnly) y el buscador global. |
| Chrome/Safari móvil no respetan `visualViewport.resize` o va con retraso | El atributo es mejora progresiva: si no se activa, se mantiene el layout normal y el CSS de viewport corto; histéresis 1,2/1,05 evita parpadeos; listener pasivo + rAF. |
| Navbar/dock ocultos con pellizco pueden desorientar | Es temporal y reversible con el gesto de reducir; no se pierde estado ni navegación por enlaces del contenido/pie; alternativa futura: navbar compacta en flujo si pruebas de usuario lo prefieren. |
| Hojas a pantalla completa con scroll único en viewport corto cambian el patrón de cabecera/pie fijos | Solo aplica con `max-height: 480px`; el contenido y las acciones siguen accesibles; verificar foco y `Esc` en Radix Dialog. |
| `body { overflow-x: clip }` puede ocultar recortes al 400 % | No se ha tocado en esta iteración para no abrir regresiones; auditar con `document.documentElement.scrollWidth` y revisión visual a 320 CSS px; si hay recortes, corregir el componente y valorar limitar `clip` a elementos decorativos. |
| Precisión orientativa de estimaciones | El worktree no tenía navegador ni dispositivos; las estimaciones son de código y deben confirmarse con la matriz real. |
| Privacidad | Cero impacto: el zoom no se persiste ni se envía; `usePageZoom` solo lee `visualViewport.scale` en memoria. |
| Escalas autonómicas (Madrid 28/16, La Rioja 70/80/90, Castilla y León 26/16, Cataluña 17/10, CLM 22) | Probar ficha, badges y slider «Mi nota» con esas comunidades a 200 % y 400 % / pellizco: los sufijos `/28`, textos de baremo y leyendas deben envolver sin recortarse. No cambia ningún dato ni validación. |
| Accesibilidad más allá de axe | axe no detecta todo (foco oscurecido, orden de tabulación al ocultar navbar, legibilidad real). Complementar con teclado, VoiceOver/TalkBack y revisión manual WCAG 1.4.4/1.4.10/2.4.11. |
| Duplicidad con otras mejoras en paralelo | Los cambios se limitan a viewport, CSS global, clases de layout/hojas/buscador/dock y pruebas; no se tocan datos, filtros ni rutas. Si otra mejora añade nuevas capas fijas, debe reutilizar las clases `site-navbar`/`filter-bar-sticky`/`compare-dock` o aplicar el mismo patrón. |

## 7. Plan de implantación por fases (orientativo)

| Fase | Contenido | Esfuerzo |
| --- | --- | --- |
| 0. Base y documentación | Viewport sin bloqueo, `VIEWPORT_POLICY`, 16 px globales, tests Vitest, README/DESIGN/axe. **Implementado.** | 0,5–1 día |
| 1. Layout a prueba de zoom | `max-height: 480px` para navbar, barras, dock, hojas y buscador; auditoría de overflow a 320 CSS px. **Implementado en código; falta prueba visual real.** | 1–1,5 días |
| 2. Pellizco móvil | Hook `visualViewport` + `data-zoom`; validar con iOS/Android reales y ajustar umbral si hace falta. **Implementado en código; pendiente de dispositivo.** | 0,5–1 día |
| 3. Pruebas reales y cierre | Matriz iOS Safari/Android Chrome/VoiceOver/TalkBack, 200 % y 400 % escritorio, horizontal, axe/Lighthouse sin exclusiones, corregir hallazgos. | 1–2 días |
| Total | MVP (fases 0–1) ~1,5–2,5 días; completo ~3–5 días persona. | |

## 8. Criterios de aceptación y pruebas

Automatizables ahora:

1. `tests/a11y-zoom.test.ts` pasa: `VIEWPORT_POLICY` sin `maximumScale`/`userScalable`, `layout.tsx` sin bloqueo, 16 px globales sin `@media (max-width: 639px)`, sin `touch-action: none`, histéresis correcta. (`npm test`: 41 pruebas.)
2. `npm run typecheck`, `npm run lint`, `npm run build` pasan (ver nota de build con junction al final).
3. El HTML construido de `/` y `/comunidades/madrid` contiene `name="viewport"` con `width=device-width, initial-scale=1, viewport-fit=cover` y **no** contiene `maximum-scale` ni `user-scalable`.
4. `axe-core` (DevTools o Lighthouse) con `meta-viewport` activa: 0 violaciones en home escritorio/móvil, comunidad, hoja de filtros, ficha, buscador, catálogo, fuentes y comparador.

Manual en dispositivos/navegadores (pendiente de ejecutar y documentar):

5. **Android Chrome**: pellizco en inicio, mapa, comunidad (tarjetas), hoja de filtros, ficha y buscador; alcanza ≥200 %; se puede volver a 100 %; al ampliar desaparecen navbar/dock y la barra sticky se desplaza con el contenido; no hay scroll horizontal de página no deseado.
6. **iOS Safari** (vertical y horizontal): pellizco ≥200 % en las mismas pantallas; al enfocar búsqueda de filtros, catálogo, buscador global y filtro de familia no hay auto-zoom (font-size computado ≥16 px); `safe-area` respetada; hojas con scroll único y botones alcanzables.
7. **VoiceOver (iOS) y TalkBack (Android)**: recorrer mapa (regiones y Ceuta/Melilla), abrir ficha, cerrar hoja, usar filtros y buscador; etiquetas y estados se anuncian; el zoom de sistema/navegador no rompe el foco.
8. **Escritorio (Chrome, Firefox, Safari)** a 200 % y 400 % (o viewport 320×192 CSS px): sin scroll horizontal de página (salvo contenedores de tabla/comparador/mapa permitidos); navbar y controles enfocables no quedan tapados; hojas y buscador utilizables con scroll; `Esc` y foco visible funcionan.
9. **Tablet/iPad y móvil apaisado (≥640 px de ancho)**: inputs a 16 px; sin auto-zoom iOS; diálogo de búsqueda usable.
10. **Regresión**: anchos 320, 360, 390, 768, 1024, 1280 y 1440 px sin desbordes; modo oscuro y `prefers-reduced-motion` correctos; 36 pruebas previas + 5 nuevas en verde.

## 9. Decisiones abiertas y alternativas descartadas

- **Tope de zoom**: decidido no declarar `maximumScale` (sin tope artificial; axe exige ≥2 y MDN recomienda 5). Si producto quisiera un tope, el mínimo razonable sería 5, nunca 1.
- **`visualViewport` frente a solo CSS**: se implementa el hook porque las media queries no detectan el zoom por pellizco móvil (el viewport CSS no cambia); se mantiene como mejora progresiva y se valorará en pruebas reales si el umbral 1,2/1,05 necesita ajuste.
- **Ocultar navbar/dock al ampliar con pellizco frente a moverlos al flujo**: ocultar no provoca saltos de scroll; se descarta por ahora convertirlos en flujo en móvil ampliado por el coste de compensar paddings. Con viewport corto (escritorio/landscape) sí pasan a flujo estático.
- **Descartado** `user-scalable=yes` con `maximum-scale=1` o `maximum-scale=2`: sigue limitando el zoom y el primero falla axe.
- **Descartado** botón propio A+/A−: el zoom del navegador ya cumple; un control propio añadiría estado, persistencia y mantenimiento sin mejorar a quien usa pellizco.
- **Descartado** pan/zoom propio en el mapa con `touch-action: none`: perjudicaría el zoom de página y la accesibilidad; se mantiene SVG + vista de lista.
- **Descartado** eliminar `touch-action: manipulation` en controles: el pellizco ya está permitido y se conserva la respuesta táctil sin doble toque; Glisse también lo aplica en sus controles interactivos.
- **Descartado** añadir Playwright/`@axe-core/playwright` ahora: no hay infraestructura E2E en el repo; se deja como opción si se quiere CI de accesibilidad. Vitest cubre el contrato de viewport/zoom.
- **Abierto**: objetivos táctiles de 44–48 px y tratamiento de `overflow-x: clip` en `body`; recomendable abordarlos tras la matriz de pruebas reales.
- **Nota de verificación del build**: el worktree no trae `node_modules`; se enlazó con junction al del checkout principal (sin escribir en él). `npm run build` (Turbopack) falla al resolver `next/package.json` a través de un junction fuera de la raíz del workspace (`Could not find the Next.js package`), causa ajena al cambio. El mismo build con `npx next build --webpack` compila correctamente (26 páginas estáticas/SSG generadas) y el HTML resultante emite `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>` sin `maximum-scale` ni `user-scalable`. En un checkout con `node_modules` propio o `npm ci`, `npm run build` (Turbopack) funciona sin cambios de configuración.
