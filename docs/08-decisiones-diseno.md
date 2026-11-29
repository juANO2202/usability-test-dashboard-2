# 08 · Decisiones de diseño (sistema visual)

Fuente: `design-system/MASTER.md` y `client/src/styles.css`.

| Elemento | Decisión | Justificación |
|---|---|---|
| Estilo | Minimalista, tablero de datos denso pero aireado; blanco y grises con **un solo acento verde oscuro** (#163A2C) | Reduce ruido en una herramienta de lectura de datos; el acento marca la acción principal |
| Navegación | Barra superior flotante, 5 destinos, menú colapsable en móvil | Estructura simple y predecible; ≤ 5 elementos |
| Tipografía | Segoe UI / system-ui, base 16 px, interlineado 1,5 | Legible, sin dependencia de red; respeta la configuración del usuario |
| Color semántico | Rojo oscuro (grave), ámbar oscuro (mayor), azul (menor), gris (cosmético), verde (correcto) — siempre con texto/forma | Contraste ≥ 4,5:1 y no depender del color |
| Gráficos | Barras con valores etiquetados, ejes mínimos, título y unidades; comparaciones en gris (inicial) y verde (final) | Dataviz legible y daltónico-seguro |
| Movimiento | 120–500 ms con curva de desaceleración; entradas con *rise*; todo se anula con `prefers-reduced-motion` | Feedback sin distracción |
| Espaciado | Escala 4/8/12/16/24/32/48 | Ritmo consistente |
| Componentes | `Button`, `Field`, `Badge`, `Notice`, `Empty`, `ErrorState`, `Loading`, `ConfirmDialog`, `Toast`, `BarChart`, `ColumnChart`, `SusGauge` | Reutilización y consistencia |

## Atomic Design

- **Átomos:** `Button`, `Icon`, `Badge`, `input/select/textarea`.
- **Moléculas:** `Field` (etiqueta + control + ayuda + error), `Notice`, `Kpi`, `Scale` (escala 1–5).
- **Organismos:** formularios de Plan/Tarea/Participante/Registro/SUS/Hallazgo, `StoryCard`, gráficos, tablas.
- **Plantillas y páginas:** `App` (cabecera, saltar al contenido, `main`), páginas por ruta.

## Responsive

Rejilla con `auto-fit/minmax`; tablas con desplazamiento interno (`overflow-x`) sin desbordar la página; menú colapsable bajo 860 px; toasts a ancho completo en móvil.

## Correspondencia prototipo ↔ software

El prototipo navegable en Figma (https://www.figma.com/design/tbzTfbV0wPz4Dnpx9cprFY, 6 pantallas enlazadas; copia HTML en `docs/prototipo/index.html`) define las seis pantallas principales; cada una tiene su página implementada con el mismo nombre y orden de contenidos.
