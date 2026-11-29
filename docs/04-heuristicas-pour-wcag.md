# 04 · Heurísticas de Nielsen, POUR y WCAG sobre el rediseño

Estado: **Implementado** (visible en el código) · **Por verificar** (requiere prueba manual del equipo, con evidencia en `evidence/`).

## 1. Matriz heurística

| Heurística | Cómo se aplica | Dónde |
|---|---|---|
| H1 Visibilidad del estado | Progreso de generación con `role=progressbar`; toasts; botones con `aria-busy` | `Backlog.jsx`, `ui.jsx` |
| H2 Mundo real | Etiquetas en español del dominio (Evaluaciones, Hallazgos, Participantes) | Navegación |
| H3 Control y libertad | Cancelar edición, «Volver a pendiente», confirmación antes de reemplazar | `Backlog.jsx` |
| H4 Consistencia | Un solo conjunto de componentes y tokens (`styles.css`) | Global |
| H5 Prevención de errores | Consentimiento obligatorio, rangos numéricos, selects en vez de texto libre | `validate.js` |
| H6 Reconocimiento | Acciones principales con texto; migas y pestañas visibles | Global |
| H7 Flexibilidad | Filtros, avance automático a la siguiente tarea al registrar, URL con estado (`?e=`, `?t=`) | Dashboard, Registro |
| H8 Minimalismo | Paleta de grises y un acento; un objetivo por pantalla | Global |
| H9 Recuperación de errores | Errores por campo + resumen + foco; `ErrorState` con reintento | `EvaluationDetail.jsx` |
| H10 Ayuda | Ayudas bajo los campos, notas de fórmulas (SUS), avisos de muestra pequeña | Formularios |

## 2. POUR y WCAG 2.2

| Criterio | Estado | Evidencia / cómo verificar |
|---|---|---|
| 1.1.1 Contenido no textual | Implementado | Gráficos con `<title>`, `aria-labelledby` y tabla `sr-only`; íconos `aria-hidden` |
| 1.3.1 Información y relaciones | Implementado | `<header>`, `<nav>`, `<main>`, encabezados, `<th scope>`, `<fieldset>/<legend>`, `<label for>` |
| 1.4.1 Uso del color | Implementado | Severidad con texto + forma; éxito con «Sí/No» |
| 1.4.3 Contraste mínimo | Por verificar con herramienta | Texto principal #111312 sobre #fff (≈18:1); secundario #566058 (≈7:1). Capturar reporte de Lighthouse/axe |
| 1.4.4 / 1.4.10 Redimensionar y reflujo | Por verificar | Probar zoom 200 % y 320 px de ancho |
| 2.1.1 Teclado | Implementado | Todo con controles nativos; `<dialog>` modal |
| 2.4.1 Saltar bloques | Implementado | Enlace «Saltar al contenido» |
| 2.4.2 Título de página | Implementado | `document.title` por ruta |
| 2.4.3 Orden del foco | Implementado | Al navegar, el foco pasa a `<main>` |
| 2.4.7 / 2.4.11 Foco visible | Implementado | `:focus-visible` con contorno de 3 px; la barra superior es *sticky* pero no cubre el foco por completo — **verificar** |
| 2.5.8 Tamaño del objetivo | Implementado | Altura mínima de 44 px en botones, campos y pestañas |
| 3.3.1 / 3.3.3 Identificar y sugerir | Implementado | Mensajes específicos junto al campo |
| 3.3.2 Etiquetas o instrucciones | Implementado | Etiqueta visible en cada campo; ayuda bajo el campo |
| 4.1.2 Nombre, función, valor | Implementado | `aria-expanded`, `aria-current`, `aria-pressed`, `aria-invalid`, `aria-describedby` |
| 4.1.3 Mensajes de estado | Implementado | Regiones `aria-live` para toasts, progreso y puntaje SUS |
| Movimiento reducido | Implementado | `prefers-reduced-motion` anula animaciones |

## 3. Lista de pruebas manuales a ejecutar (y fotografiar)

1. Navegar todo el flujo solo con teclado (Tab, Shift+Tab, Enter, Esc).
2. Lighthouse (Accesibilidad) en Dashboard, Registro y Backlog; guardar el reporte en `evidence/`.
3. Lector de pantalla (NVDA): formulario de registro y gráfico de éxito.
4. Zoom 200 % y ancho 320 px.
5. Simulación de daltonismo (DevTools) en insignias de severidad.
6. Anchos 375, 768, 1024 y 1440 px.

Registrar cada resultado en la tabla de `evaluation/plantilla-accesibilidad.md`.
