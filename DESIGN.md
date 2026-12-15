# CorteFP · Dirección de diseño

## Punto de partida

CorteFP es una herramienta de consulta: la persona llega con una duda concreta —«¿me da la nota para este ciclo?»— y necesita orientarse en segundos. El diseño anterior acumulaba señales de plantilla generada: titular con degradado, etiquetas en mayúsculas sobre cada sección, tarjetas redondeadas idénticas, insignias en cápsula por todas partes y cristal decorativo. Se sustituyó por una dirección más cercana a Apple y a los mejores productos de datos:

- **Claridad:** una idea por pantalla. El mapa es el protagonista; los filtros son una barra, no un muro.
- **Deferencia:** la interfaz no compite con los datos. Sin degradados en el texto, sin sombras apiladas, sin «kickers» decorativos.
- **Profundidad:** el cristal de Glisse se reserva para la capa funcional que flota sobre el contenido (navbar, controles del mapa, barra de filtros fija, controles de nota, dock del comparador). Las filas y tarjetas repetidas son superficies sólidas adaptativas para mantener 60 FPS en móvil y Safari.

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

- Escala de titulares: `clamp(3rem, 8vw, 5.4rem)` para el `h1` de home y comunidad; `h2` de sección 26–32 px; cuerpo 15–16 px; metadatos 12–13 px.
- Tracking de display entre `-0.03em` y `-0.04em`; nunca por debajo de `-0.04em`.
- Sin mayúsculas forzadas ni `letter-spacing` en etiquetas. Las etiquetas son frases cortas en caja baja.
- Copy en español, segunda persona, verbos concretos: «Ver página completa», «Añadir al comparador», «Limpiar filtros», «Deshacer».

## Paleta

### Modo claro

| Token | Valor | Uso |
| --- | --- | --- |
| `--background` | `#f4f6fa` | Lienzo porcelana frío |
| `--surface-solid` | `#ffffff` | Tablas, fichas, panel lateral |
| `--surface-soft` | `#f7f9fc` | Cabeceras de tabla, bloques secundarios |
| `--foreground` | `#0b1324` | Tinta principal |
| `--muted-foreground` | `#5a687e` | Texto secundario (contraste ≥ 4,5:1) |
| `--ink-faint` | `#5b6a80` | Etiquetas discretas (contraste ≥ 4,5:1) |
| `--accent-strong` | `#1f5bff` | Cobalto de acción, foco y enlaces |
| `--accent-2` | `#0b9a96` | Acento secundario del ambiente |
| `--success` / `--warning` / `--danger` | `#0f7a3b` / `#96560a` / `#b3261e` | Comparación con «Mi nota» |

### Modo oscuro

| Token | Valor |
| --- | --- |
| `--background` | `#080c16` |
| `--surface-solid` | `#0f1626` |
| `--surface-soft` | `#121b2d` |
| `--foreground` | `#f3f6fc` |
| `--muted-foreground` | `#96a4bd` |
| `--accent-strong` | `#7fb0ff` |
| `--accent-2` | `#4fd1c5` |

El fondo ambiental es un campo de tres orbes desenfocados (azul cobalto, turquesa y un tercer acento tenue) que cambia suavemente con la comunidad seleccionada en el mapa. No hay rejillas decorativas ni patrones de puntos: el único patrón con derecho propio es la geometría del mapa. El contenedor ambiental lleva `data-glisse-backdrop` para que la refracción de Glisse funcione también en Safari y Firefox.

### Mapa

Cinco niveles de cobalto (sin datos, 0, y cuatro tramos crecientes de número de ciclos) más gris azulado para territorios sin archivo. Tonos propios en claro y oscuro; las etiquetas usan halo para mantener legibilidad sobre cualquier relleno. El color indica **cantidad de ciclos**, nunca dificultad.

## Espacio, forma y elevación

- Rejilla base de 4 px; secciones separadas por 64–96 px en escritorio y 56–64 px en móvil.
- Radios: controles 10–12 px; tarjetas y hojas de datos 16–20 px; paneles principales 22–26 px; cápsulas solo en navbar, barra móvil de filtros y botones de acción.
- Elevación única: los paneles principales usan borde fino + sombra amplia y suave; las tarjetas repetidas usan solo borde. No se apilan sombras.
- Una sola escala de grises y un solo acento fuerte por pantalla; los colores de comunidad solo aparecen como punto identificativo, silueta y tinte del ambiente.

## Patrones por pantalla

### Home

1. **Hero compacto:** titular «¿Te da la nota?» en Instrument Sans, una frase de apoyo, buscador Glisse y botón «Ver el mapa». Sin tarjeta de métricas ni insignias decorativas. Debajo, una línea factual: comunidades con datos, registros y atajo de teclado.
2. **Mapa + inspector:** mapa a la izquierda; a la derecha, un inspector ligero que, sin selección, explica los tres pasos y lista las comunidades con datos como filas limpias. Con selección, aparece el panel de la comunidad (rango, por nivel, baremo, CTA).
3. **Familias:** hoja de datos única con 27 filas (26 familias consolidadas + IA y Data) en una cuadrícula de 1/2/3 columnas. Sin tarjetas individuales: icono plano, nombre y contador.
4. **Ciclos:** lista editorial ordenada por número de centros, con rango de corte a la derecha. No es una estadística de demanda.

### Comunidad

- Cabecera con migas, titular, resumen, metadatos útiles (curso, actualización, portal oficial) y silueta en un campo tintado sin marco pesado. La explicación del baremo vive en una franja entre dos filetes, no en una tarjeta más.
- **Barra de filtros fija** en cristal: búsqueda, grado, familia, «Más filtros» y control «Mi nota» (switch + slider Glisse). En móvil se compacta en una cápsula con «Filtros», slider de nota cuando está activo y contador de resultados. La hoja de filtros (lateral en escritorio, inferior en móvil) contiene todos los criterios y el bloque de nota con su leyenda.
- **Tabla tipo libro mayor:** sin tarjeta contenedora con sombra; cabecera de columnas en caja baja, filas amplias, nota de corte grande en cifras tabulares, badge de escala en la cabecera de la columna (no repetido en cada fila), estado de comparación como punto + etiqueta. Al activar «Mi nota», la fila se tiñe suavemente y aparece un resumen de cuántos ciclos entras / estás al límite / quedas por encima.
- **Ficha lateral:** resumen de la oferta, desglose por vía/cupo, evolución histórica (o estado vacío explicando que la fuente no la publica), ubicación con búsqueda limpia en OpenStreetMap, tarjeta clicable, «Cómo llegar» y «Ver en Google Maps», y trazabilidad de la fuente. Si el registro oficial incluye la web del centro o del ciclo se enlaza directamente; si no, se ofrece una búsqueda acotada del ciclo en la web del centro. CTA fija al pie.

### Catálogo oficial (`/ciclos`)

- Mismo lenguaje editorial que el resto: titular, cuatro cifras de cobertura entre filetes, filtros en una fila (buscador, familia, grado y switch «Solo con notas cargadas») y lista en `data-sheet`.
- Cada fila muestra grado, familia, nombre oficial, disponibilidad y CTA: «Ver notas en…» si hay cortes, o «Ficha oficial en TodoFP» + «Dónde estudiarlo» si aún no los hay. Los ciclos con notas aparecen primero.

### Fuentes oficiales (`/fuentes`)

- Misma cabecera editorial y cuatro cifras de cobertura; lista tipo libro mayor con los 19 territorios, su referencia oficial de admisión o notas de corte, estado (con notas o consulta individual) y CTA principal a la web oficial.
- En los territorios sin listado público se explica el motivo en la propia fila (sin cifras inventadas) y se ofrecen enlaces al canal oficial y al portal de FP.
- Cierra con tres bloques de metodología y una nota de procedencia y transparencia.
- Las fichas de comunidad sin notas y el panel del mapa usan el mismo tono: motivo concreto + CTA a la web oficial, nunca un enlace a un agregador.

### Móvil y comportamiento nativo

- **Navegación instantánea:** Inicio, Comunidades, las 19 fichas de comunidad, Catálogo y Fuentes se prerrenderizan estáticamente; solo el buscador es dinámico. La navbar y los elementos principales usan prefetch de Next, mientras la lista de comunidades precarga al pasar el puntero o tocar (`PrefetchLink`) y el footer evita descargas automáticas innecesarias. `loading.tsx` muestra esqueletos inmediatos si la red tarda.
- **Cristal ligero:** la navbar conserva Glisse; la barra de filtros usa cristal CSS `.glass-panel` y controles propios (switch y slider) para no montar lentes WebGL en cada cambio de ruta. El fondo ambiental no activa la refracción de Glisse y la ficha lateral se carga en diferido tras montar la comunidad.
- Viewport bloqueado para gestos de zoom; la interfaz se comporta como app nativa: sin resaltado táctil, sin rebote de scroll, campos a 16 px y áreas seguras respetadas en navbar y hojas.
- En el mapa, los controles de métrica y vista se compactan en una única fila (conmutador de tres posiciones + botón de cambio a lista), la leyenda se compacta y desaparece la ayuda redundante. El panel de comunidad prioriza cifras, rango, niveles y tres ciclos con más centros; el baremo extenso vive en la ficha.
- En la ficha de comunidad, el baremo se pliega en un desplegable en móvil y la cabecera se compacta para que los resultados queden a la vista antes.
- Los rangos normalizados se escriben «base 10» en lugar de asteriscos; los subtítulos de cada ciclo usan una insignia discreta de corte.
- Los desplegables de filtros usan el componente temático (Radix) en claro y oscuro, nunca el `<select>` nativo del sistema.
- El buscador global se abre a pantalla completa en móvil (con «Cancelar»), muestra sugerencias curadas antes de escribir, conserva el foco al pulsar chips o «Limpiar búsqueda» y presenta resultados agrupados con total y estado de carga/error/vacío.

### Comparador

- Rejilla con columna de etiquetas fija al hacer scroll horizontal; hasta cuatro columnas. Solo se muestran las filas de tendencia e histórico si alguna opción tiene serie publicada. El «corte más bajo» se marca solo cuando hay un mínimo único, comparando en base 10.
- El dock inferior es una superficie Glisse que aparece al añadir elementos, con chips, CTA y acción de vaciado con ventana de «Deshacer» de 5 s.

## Movimiento

- Muelles `stiffness: 320, damping: 30` en panel de comunidad, tooltip, dock y píldora activa de navegación (`layoutId`).
- Entrada escalonada solo en las filas de familias y en la lista de comunidades; el resto de transiciones son de respuesta a la acción (hover, apertura, cambio de vista).
- `prefers-reduced-motion`: `MotionConfig reducedMotion="user"` + CSS que detiene orbes ambientales, shimmer y desplazamientos.

## Auditoría aplicada (resumen)

- **axe-core (WCAG 2 A/AA + best practices):** 0 violaciones en home (escritorio y móvil), comunidad, hoja de filtros móvil, buscador y comparador. Se corrigieron contrastes de `--ink-faint`, textos con opacidad y el nombre accesible de las filas de familia y del combobox.
- **Teclado:** mapa, fichas, filtros, buscador y comparador operables sin ratón; foco visible; `Esc` cierra; `Cmd/Ctrl + K` abre el buscador.
- **URL:** filtros, orden, página, nota y registro abierto se sincronizan con la query string.
- **Formularios:** atributos `name`, `autoComplete="off"`, `spellCheck={false}` y etiquetas accesibles en búsquedas.
- **Táctil:** controles de la hoja móvil a 40–44 px, `overscroll-contain` en hojas y `touch-action: manipulation`.
- **Rendimiento:** páginas estáticas/SSG con caché de CDN y navegación cliente ~15–145 ms, prefetch selectivo y esqueletos de carga; búsqueda server-side con índice y sugerencias precocinados en `prebuild` (`/api/busqueda` en ~5–70 ms), sugerencias de ~4,6 KB y como máximo 40 resultados agrupados; el índice de ~1,8 MB nunca llega al cliente; payload columnar v2 con diccionarios y webs (`web`/`webCiclo`) y cachés en repositorio; tablas paginadas y transiciones limitadas a propiedades compositivas.
- **Pendiente razonable:** no se virtualiza el índice de búsqueda porque nunca se renderizan más de 40 resultados y el filtrado ocurre en servidor; el filtrado de una comunidad grande (5.221 filas) es lineal en memoria y usa `useDeferredValue`. Las webs de los centros aún no están enriquecidas en los JSON (los campos están soportados y se muestra el fallback de búsqueda). En cobertura, 190 de los 224 ciclos oficiales tienen notas públicas cargadas: faltan 5 de Grado Básico, 24 Cursos de Especialización y 5 títulos de GM/GS de nueva implantación, además de Asturias, Extremadura y País Vasco, cuyas administraciones no publican listados abiertos de corte (consulta individual o acceso restringido).
