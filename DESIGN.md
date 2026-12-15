# CorteFP · Dirección de diseño

## Punto de partida

CorteFP es una herramienta de consulta: la persona llega con una duda concreta —«¿me da la nota para este ciclo?»— y necesita orientarse en segundos. El diseño anterior acumulaba señales de plantilla generada: titular con degradado, etiquetas en mayúsculas sobre cada sección, tarjetas redondeadas idénticas, insignias en cápsula por todas partes y cristal decorativo. Se sustituyó por una dirección más cercana a Apple y a los mejores productos de datos:

- **Claridad:** una idea por pantalla. El mapa es el protagonista; los filtros son una barra, no un muro.
- **Deferencia:** la interfaz no compite con los datos. Sin degradados en el texto, sin sombras apiladas, sin «kickers» decorativos.
- **Profundidad:** el cristal de Glisse se usa en la capa funcional y controles principales (navbar con `Glass` y `Button`, controles del mapa, buscador del hero, barra de filtros fija con `Glass`/`Switch`/`Slider`, switch del catálogo, botón principal de la ficha y dock del comparador). Las filas y tarjetas repetidas son superficies sólidas con filetes hairline para mantener 60 FPS en móvil y Safari.
- **Datos sin ruido:** jerarquía tipográfica en lugar de cápsulas de color repetidas; los datos constantes (`Adjudicación publicada`, `/10`) viven en cabeceras o pies y solo se pintan en la fila cuando son excepción. Cifras tabulares y alineación a la derecha en tablas.

## Referencias

- **Apple HIG — Clarity, Deference, Depth** y **WWDC25 «Meet Liquid Glass»**: el material vítreo solo tiene sentido como capa de controles y navegación sobre contenido que se mueve por debajo.
- **Apple Newsroom, iOS 26 / macOS Tahoe 26**: tipografía compacta, controles en cápsula, escasa saturación en el fondo, jerarquía por peso y espacio.
- **Linear / Raycast**: disciplina en tablas de datos, separadores finos, estados de foco nítidos y consistencia de controles.
- **Flighty / Apple Weather**: números grandes y limpios, resúmenes que se leen de un vistazo y estados vacíos honestos.
- **Web Interface Guidelines (Vercel)**: foco visible, etiquetas, `aria-live`, URL como estado y respeto a `prefers-reduced-motion`.

## Tipografía

| Rol | Fuente | Uso |
| --- | --- | --- |
| Display | **Instrument Sans** (600–700) | Titulares, nombres de comunidad, títulos de ciclo, cifras de rango |
| Texto y datos | **Inter** (400–600) | Párrafos, tablas, etiquetas, controles; `font-variant-numeric: tabular-nums` en todas las cifras |

- Escala de titulares: `clamp(2.8rem, 8vw, 5rem)` para el `h1` de páginas y `clamp(2.75rem, 13.5vw, 6.1rem)` en la home; `h2` de sección 24–30 px; cuerpo 13–16 px; metadatos 11–12.5 px; notas 19–38 px según contexto.
- Tracking de display entre `-0.03em` y `-0.04em`; nunca por debajo de `-0.04em`. Titulares en semibold (600) y títulos de ciclo en 600; se reserva 700 para números y `h1`.
- `tabular-nums` en notas, rangos, contadores y años; los números de tabla se alinean a la derecha. En tabla, las tres primeras columnas comparten jerarquía (título arriba, metadato debajo) y `Corte` alinea cabecera y cifras al mismo borde derecho. Bajo cada nota hay una micro-barra de 2 px proporcional a la escala (azul cobalto tenue por defecto; verde/ámbar/rojo con «Mi nota» activo). Máximo dos bloques de texto por celda en escritorio y filas móviles planas con divisores.
- Sin mayúsculas forzadas ni `letter-spacing` en etiquetas. Las etiquetas son frases cortas en caja baja.
- Copy en español, segunda persona, verbos concretos: «Ver página completa», «Añadir al comparador», «Limpiar filtros», «Deshacer».

## Paleta

### Modo claro

| Token | Valor | Uso |
| --- | --- | --- |
| `--background` | `#f5f5f5` | Lienzo neutro |
| `--surface-solid` | `#ffffff` | Tablas, fichas, panel lateral |
| `--surface-soft` | `#fafafa` | Cabeceras de tabla, bloques secundarios |
| `--foreground` | `#0a0a0a` | Tinta principal |
| `--muted-foreground` | `#636363` | Texto secundario (contraste ≥ 4,5:1) |
| `--ink-faint` | `#6b6b6b` | Etiquetas discretas (contraste ≥ 4,5:1) |
| `--accent-strong` | `#1f5bff` | Cobalto de acción, foco y enlaces |
| `--accent-2` | `#0b9a96` | Acento secundario del ambiente |
| `--success` / `--warning` / `--danger` | `#0f7a3b` / `#96560a` / `#b3261e` | Comparación con «Mi nota» y excepciones |

### Modo oscuro

| Token | Valor |
| --- | --- |
| `--background` | `#0a0a0a` |
| `--surface-solid` | `#141414` |
| `--surface-soft` | `#191919` |
| `--foreground` | `#f5f5f5` |
| `--muted-foreground` | `#a3a3a3` |
| `--ink-faint` | `#8f8f8f` |
| `--accent-strong` | `#7fb0ff` |
| `--accent-2` | `#4fd1c5` |

El fondo ambiental es un campo muy tenue de orbes desenfocados (cobalto y turquesa con opacidad baja) que cambia suavemente con la comunidad seleccionada en el mapa. No hay rejillas decorativas ni patrones de puntos: el único patrón con derecho propio es la geometría del mapa. El contenedor ambiental no activa la refracción WebGL de Glisse para no penalizar la navegación.

### Mapa

Cinco niveles de cobalto (sin datos, 0, y cuatro tramos crecientes de número de ciclos) más gris azulado para territorios sin archivo. Tonos propios en claro y oscuro; las etiquetas usan halo para mantener legibilidad sobre cualquier relleno. El color indica **cantidad de ciclos**, nunca dificultad.

## Espacio, forma y elevación

- Rejilla base de 4 px; `shell` de 1240 px con 16 px lateral en móvil y 24 px desde 640 px. Cabeceras de página con `pt-28 sm:pt-32 lg:pt-36`; secciones separadas por 56–80 px en móvil y 64–96 px en escritorio. Filas de datos con 12–14 px verticales y celdas de tabla de 10 px; hojas y paneles con 16–24 px internos.
- Radios: controles 8–12 px; hojas de datos y tarjetas 14–18 px; paneles y mapa 18–20 px; cápsulas solo en navbar, barra móvil de filtros, CTA y dock.
- Elevación única: paneles principales con borde hairline (`black/[0.06]` o `white/[0.06]`) y sombra amplia muy suave; tarjetas y filas repetidas sin sombra. No se apilan sombras.
- Una sola escala de grises y un solo acento fuerte por pantalla; los colores de comunidad solo aparecen como punto identificativo. Los acentos semánticos (`Concertado`, escala distinta de 10, estados especiales y comparación con «Mi nota») son la única excepción cromática.
- Barras de desplazamiento integradas (`.thin-scrollbar`): pista transparente, pulgar de 8 px sin flechas y hover sutil; controles de cierre circulares de 36 px con filete y fondo `surface-soft`.

## Patrones por pantalla

### Home

1. **Hero compacto:** titular «¿Te acercas al último corte?» en Instrument Sans, una frase de apoyo, buscador Glisse y botón «Ver el mapa». Sin tarjeta de métricas ni insignias decorativas. Debajo, una línea factual: comunidades con datos, registros y atajo de teclado.
2. **Mapa directo:** mapa a la izquierda y, a la derecha, una ayuda ligera con accesos directos a las comunidades con datos. Pulsar una comunidad en el mapa o en la lista navega directamente a su página completa, sin panel ni hoja intermedia; las estadísticas de la comunidad viven ya en su ficha.
3. **Familias:** hoja de datos única con 27 filas (26 familias consolidadas + IA y Data) en una cuadrícula de 1/2/3 columnas. Sin tarjetas individuales: icono plano, nombre y contador.
4. **Ciclos:** lista editorial ordenada por número de centros, con rango de corte a la derecha. No es una estadística de demanda.

### Comunidad

- Cabecera con migas, titular, resumen, metadatos útiles (curso, actualización, portal oficial) y silueta en un campo tintado sin marco pesado. Debajo, una franja compacta de estadísticas de la comunidad: ciclos, centros, registros, rango de corte, desglose por nivel con micro-barras y enlaces a los ciclos con más centros. La explicación del baremo vive en una franja entre dos filetes, no en una tarjeta más.
- **Barra de filtros fija** con `Glass` de Glisse: búsqueda, grado, familia, «Más filtros» y control «Mi nota» (`Switch` y `Slider` de Glisse). En móvil se compacta en una cápsula de cristal con «Filtros», slider de nota cuando está activo y contador de resultados. La hoja de filtros (lateral en escritorio, inferior en móvil) contiene todos los criterios a 44 px de alto táctil y el bloque de nota con su leyenda. Los filtros solo listan opciones con resultados (o la ya seleccionada): las opciones incompatibles se eliminan en lugar de mostrarse deshabilitadas, y los campos sin alternativas se ocultan (Localidad hasta elegir provincia, etc.).
- **Tabla tipo libro mayor:** sin tarjeta contenedora con sombra; cabecera sutil con ordenación, filas densas de dos bloques por celda, título arriba y metadato debajo en Ciclo, Centro y Vía, metadatos tipográficos (`Grado Superior · Sanidad`, `Localidad, Provincia · Público`), nota alineada a la derecha en cifras tabulares con micro-barra de 2 px proporcional a la escala y cabecera `Último corte` alineada al mismo borde. La escala común vive en la cabecera de la columna y `/10` o `Adjudicación publicada` se omiten salvo excepción. El botón de comparar es ghost y solo se rellena al estar activo. En móvil las filas son una lista plana con divisores, toda la tarjeta es tocable (salvo el botón `+`) y el nombre del ciclo sigue siendo el control accesible. Al activar «Mi nota», la cifra, la micro-barra y la fila se tiñen suavemente y aparece un resumen de cuántos ciclos superan el último corte / quedan cerca del corte (±0,5) / quedan por debajo del último corte. El copy evita promesas de plaza y muestra curso de referencia, escala y carácter orientativo.
- **Ficha lateral:** resumen de la oferta en tarjeta sobria, desglose por vía/cupo en lista con divisores, evolución histórica (o estado vacío explicando que la fuente no la publica), ubicación con búsqueda limpia en OpenStreetMap, accesos a «Cómo llegar» y «Ver en Google Maps», y trazabilidad de la fuente. Si el registro oficial incluye la web del centro o una página concreta del ciclo se enlaza directamente en la ficha; si no consta una URL verificada, no se muestra enlace ni se genera una búsqueda de Google. CTA fija al pie con `Button` de Glisse.

### Catálogo oficial (`/ciclos`)

- Mismo lenguaje editorial que el resto: titular, cuatro cifras de cobertura entre filetes, filtros en una fila (buscador, familia, grado y switch «Solo con cortes publicados») y lista en `data-sheet`.
- Cada fila muestra grado, familia, nombre oficial, disponibilidad y CTA: «Ver cortes en…» si hay último corte publicado, o «Ficha oficial en TodoFP» + «Dónde estudiarlo» si aún no hay datos publicados. Los ciclos con cortes publicados aparecen primero.

### Fuentes oficiales (`/fuentes`)

- Misma cabecera editorial y cuatro cifras de cobertura; lista tipo libro mayor con los 19 territorios, su referencia oficial de admisión o cortes publicados, estado (con cortes publicados o sin listado público) y CTA principal a la web oficial.
- En los territorios sin listado público se explica el motivo en la propia fila (sin cifras inventadas) y se ofrecen enlaces al canal oficial y al portal de FP.
- Cierra con tres bloques de metodología y una nota de procedencia y transparencia.
- Las fichas de comunidad sin datos publicados usan el mismo tono: motivo concreto + CTA a la web oficial, nunca un enlace a un agregador.

### Móvil y comportamiento nativo

- **Navegación instantánea:** Inicio (el mapa), las 19 fichas de comunidad, el directorio `/comunidades`, Catálogo y Fuentes se prerrenderizan estáticamente; solo el buscador es dinámico. La barra superior de escritorio queda con **Mapa** (sustituye a Inicio: el logo ya vuelve al inicio), **Comunidades** (desplegable con las 19 siluetas, agrupadas en 16 con notas y 3 sin listado público), **Ciclos** (catálogo oficial y las 27 familias profesionales), **Comparar** (con el contador del comparador), **Mi lista** (botón azul que enlaza a `/mi-lista`) y los botones circulares de búsqueda y tema. En pantallas menores de 1024 px la navegación se pliega en un desplegable **«Explorar»** bajo la barra (accesos, comunidades con siluetas, familias plegables, fuentes y selector de tema Claro/Oscuro/Automático) para evitar saturación. Los paneles solo se montan al abrirse y no usan Motion. Navbar, migas y listas precargan bajo demanda al pasar el puntero, enfocar o tocar (`PrefetchLink`) y el footer evita descargas automáticas. `loading.tsx` muestra esqueletos inmediatos si la red tarda.
- **Cristal Apple:** la navbar conserva Glisse (`Glass` + botones de búsqueda y tema) y sus paneles desplegables usan una superficie `Glass` regular que solo existe mientras están abiertos; la barra de filtros usa `Glass` con `Switch` y `Slider` de Glisse, igual que el switch del catálogo, el CTA de la ficha y el dock. El fondo ambiental no activa la refracción de Glisse y la ficha lateral se carga en diferido tras montar la comunidad.
- **Navbar limpia:** búsqueda y tema son botones circulares de Glisse de 40 px con 8 px de separación en móvil (12 px desde 640 px). Por debajo de 640 px el tema vive dentro de «Explorar» (disponible desde 320 px sin solapes) y el botón «Mi lista» se compacta a icono; desde 640 px el toggle de tema vuelve a la barra. Los iconos de navegación son Lucide de trazo fino (`strokeWidth` 1,75) y 16 px.
- Zoom habilitado (WCAG 1.4.4): el viewport no declara `maximum-scale` ni `user-scalable=no`. La interfaz conserva la sensación de app nativa sin bloquear el pellizco: sin resaltado táctil, sin rebote de scroll, campos a 16 px en todos los anchos, `touch-action: manipulation` solo en controles (no bloquea pinch-zoom) y áreas seguras respetadas en navbar y hojas. Con viewport corto (`max-height: 480px`) la navbar pasa al flujo y las barras fijas/hojas se adaptan; al ampliar con pellizco se retiran navbar y dock y se suelta la barra de filtros sticky.
- En el mapa, los controles de métrica y vista se compactan en una única fila en móvil (conmutador de tres posiciones + botón de cambio a lista); en escritorio flotan sobre el mapa y, en la vista de lista, pasan a flujo encima de la hoja para no tapar su cabecera. La leyenda se compacta y desaparece la ayuda redundante. Al pulsar una comunidad en el mapa o en la lista se abre directamente su ficha, sin panel intermedio; las cifras, rango, niveles y ciclos con más centros aparecen en la franja de estadísticas de la cabecera de la comunidad.
- En la ficha de comunidad, el baremo se pliega en un desplegable en móvil y la cabecera se compacta para que los resultados queden a la vista antes.
- Los rangos normalizados se escriben «base 10» en lugar de asteriscos y la escala solo se repite en filas cuando es una excepción; los códigos de ciclo se reservan a la ficha.
- Los desplegables de filtros usan el componente temático (Radix) en claro y oscuro, nunca el `<select>` nativo del sistema.
- El buscador global se abre a pantalla completa en móvil (con «Cancelar»), muestra sugerencias curadas antes de escribir, conserva el foco al pulsar chips o «Limpiar búsqueda» y presenta resultados agrupados con total y estado de carga/error/vacío.

### Comparador

- Rejilla con columna de etiquetas fija al hacer scroll horizontal; hasta cuatro columnas. La columna de etiquetas se estrecha en móvil/tablet (`clamp(112px, 15vw, 164px)`) para que la primera opción se lea completa y asome la siguiente. Solo se muestran las filas de tendencia e histórico si alguna opción tiene serie publicada. El «último corte más bajo» se marca solo cuando hay un mínimo único, comparando en base 10 (normalización orientativa).
- El dock inferior es una superficie Glisse que aparece al añadir elementos, con chips, CTA y acción de vaciado con ventana de «Deshacer» de 5 s.
- En la tabla y en la ficha conviven dos acciones por elemento: el comparador (`+`/check) y «Mi lista» (`ListPlus`/`ListChecks`); cuando la lista está llena (20) su botón se deshabilita con explicación, igual que el comparador. En `/comparar`, «Guardar en mi lista» pasa las opciones a la lista sin vaciar el comparador.

### Mi lista de preferencias (`/mi-lista`)

- Misma cabecera editorial y contenedor `.shell`: estado («8 de 20 · guardada en este dispositivo»), barra de acciones sobria (Compartir lista, Imprimir o guardar en PDF, Vaciar lista) y ayuda de una línea para el diálogo de impresión.
- Lista ordenada dentro de `.data-sheet`, sin tarjetas apiladas: número de posición y asa de arrastre en una columna estrecha; identidad del ciclo y del centro con enlaces sutiles; corte en cifras tabulares con `/escala` siempre visible y micro-barra de 2 px; margen con el texto y color semánticos ya usados en «Mi nota» (`score-*`) o campo compacto de nota cuando falta; acciones «Subir», «Bajar» y «Quitar». En móvil la fila se apila en cuatro bloques y los botones de orden pasan a 44 px con texto visible; en escritorio se alinean en columnas y los botones muestran solo icono con `aria-label`.
- Las notas se agrupan por escala («Tus notas por escala»), con la misma superficie `--surface-soft` y borde hairline que otros bloques secundarios; cada escala se compara consigo misma y la ayuda explica el baremo sin convertir entre escalas.
- El estado vacío es honesto y con acciones directas (mapa, buscador y, si hay opciones en el comparador, «Pasar las N opciones de mi comparador»). Los avisos de añadir, quitar, vaciar e importar reutilizan la píldora inferior negra/blanca con «Deshacer» y `aria-live`.
- La vista previa de una lista compartida es un panel sobrio sobre la lista local: recuento, orden recibido, elementos no disponibles marcados en texto (no solo color) y acciones «Añadir a mi lista», «Sustituir mi lista» (con confirmación) y «Descartar».
- **Impresión:** la versión impresa `.solo-impresion.lista-impresa` solo existe con `@media print`: cabecera con título, fecha, número y notas; elementos numerados con ciclo, centro, localidad, modalidad/turno/vía, corte/escala/curso, margen y fuente con URL; pie con aviso legal y fecha. Fuerza paleta clara en tema oscuro, oculta navbar, footer, dock y controles, y evita cortar un elemento entre páginas (`break-inside: avoid`).

## Movimiento

- Muelles `stiffness: 320, damping: 30` en mapa, comparador y dock. La cápsula activa de navegación se desliza con `transform`/`width` y una transición CSS (`.nav-pill`, 320 ms, `cubic-bezier(0.22, 1, 0.36, 1)`), sin Motion y sin animar el primer pintado; los paneles de la navbar entran con fade y un desplazamiento mínimo CSS (`tw-animate-css`).
- Entrada escalonada solo en las filas de familias y en la lista de comunidades; el resto de transiciones son de respuesta a la acción (hover, apertura, cambio de vista).
- `prefers-reduced-motion`: cada componente con Motion usa `MotionConfig reducedMotion="user"` + CSS que detiene orbes ambientales, shimmer y desplazamientos.

## Auditoría aplicada (resumen)

- **Limpieza visual y ritmo:** sin cápsulas de color repetidas en filas; metadatos tipográficos, acentos semánticos solo en excepciones, densidad equilibrada en tabla y móvil, notas a la derecha con cifras tabulares, una escala coherente de cabeceras (24–30 px), paddings de página unificados (`pt-28 sm:pt-32 lg:pt-36`) y controles táctiles de 44 px en hojas.
- **Revisión de espaciado:** comprobado en 320, 360, 390, 768, 1024, 1280 y 1440 px sin desborde horizontal; navbar sin solapes, controles de lista del mapa sin tapar la cabecera, comparador móvil con una columna completa visible y cierre/scrollbar consistentes en panel y hojas.
- **Teclado:** mapa, fichas, filtros, buscador, comparador y «Mi lista de preferencias» operables sin ratón; el orden de la lista se cambia con botones «Subir»/«Bajar» además de arrastrando el asa (WCAG 2.2 SC 2.5.7), con anuncios `aria-live`; foco visible; `Esc` cierra diálogos, hojas y cancela el arrastre; `Cmd/Ctrl + K` abre el buscador; enlace «Saltar al contenido» como primer foco.
- **URL:** filtros, orden, página, nota y registro abierto se sincronizan con la query string.
- **Formularios:** atributos `name`, `autoComplete="off"`, `spellCheck={false}` y etiquetas accesibles en búsquedas.
- **Táctil:** controles de la hoja móvil a 40–44 px, `overscroll-contain` en hojas y `touch-action: manipulation` (permite pan y pinch-zoom; solo elimina el doble toque). Los campos de texto mantienen 16 px también en horizontal/iPad para que iOS no amplíe por su cuenta al enfocar.
- **Rendimiento:** páginas estáticas/SSG con caché de CDN y navegación cliente ~15–145 ms; prefetch solo al interactuar (navbar, migas y listas), esqueletos de carga y `DetailSheet` diferido hasta el primer gesto sobre resultados; búsqueda server-side con índice y sugerencias precocinados en `prebuild`, caché CDN (`s-maxage` de 1 h en consultas y 24 h en sugerencias con `stale-while-revalidate`), caché en memoria de 200 consultas y 60 en cliente; JS cliente sin Zod (constantes en `fp-base.ts`), Motion limitado a rutas que animan y dock diferido. En local, Galicia pasa de 24 a 14 scripts iniciales y de ~2,05 MB a ~1,39 MB decodificados. Payload columnar v2 con diccionarios y webs (`web`/`webCiclo`) y cachés en repositorio; tablas paginadas y transiciones limitadas a propiedades compositivas.
- **Pendiente razonable:** no se virtualiza el índice de búsqueda porque nunca se renderizan más de 40 resultados y el filtrado ocurre en servidor; el filtrado de una comunidad grande (5.221 filas) es lineal en memoria y usa `useDeferredValue`. Los centros de Galicia ya tienen web y coordenadas oficiales (762 registros) y el ciclo de Anatomía Patológica y Citodiagnóstico del IES Lamas de Abade enlaza su página verificada; el resto de comunidades se irán enriqueciendo con fuentes oficiales equivalentes y, mientras tanto, no se inventan URLs ni se cae a búsquedas de Google. En cobertura, 190 de los 224 ciclos oficiales tienen notas públicas cargadas: faltan 5 de Grado Básico, 24 Cursos de Especialización y 5 títulos de GM/GS de nueva implantación, además de Asturias, Extremadura y País Vasco, cuyas administraciones no publican listados abiertos de corte (consulta individual o acceso restringido).
