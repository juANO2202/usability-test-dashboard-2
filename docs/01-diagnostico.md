# 01 · Diagnóstico de la versión inicial

> **Nota de alcance (completar antes de entregar).** El equipo no contó con el código ni con capturas del aplicativo original. Este documento diagnostica una **línea base reconstruida**: un tablero de pruebas de usabilidad con las carencias habituales de este tipo de herramienta (sin filtros, sin estados vacíos, formularios sin validación, exportación poco visible). Si el docente entrega la versión original, la matriz de la sección 2 debe rehacerse sobre ella; la estructura se conserva.

## 1. Contexto y problema

Los equipos que realizan pruebas de usabilidad registran tiempos, errores y observaciones en hojas de cálculo y documentos dispersos. Consolidarlos, priorizar hallazgos y convertirlos en trabajo de desarrollo es lento y se hace sin trazabilidad.

**Objetivo del rediseño:** que un evaluador pueda registrar una evaluación, ver sus resultados, y pasar de hallazgos a un backlog revisable sin salir de la herramienta.

## 2. Evaluación heurística de la línea base (Nielsen)

Severidad: 0 no es problema · 1 cosmético · 2 menor · 3 mayor · 4 catastrófico.

| ID | Heurística | Problema observado en la línea base | Sev. | Respuesta en el rediseño |
|---|---|---|---|---|
| H-01 | H6 Reconocimiento antes que recuerdo | La acción de exportar está al final de la página, solo con ícono | 4 | Botones con texto en la cabecera de cada sección (Backlog → Exportación) |
| H-02 | H7 Flexibilidad y eficiencia | El dashboard solo muestra el agregado; no hay filtros | 3 | Filtros por evaluación y tarea con actualización inmediata |
| H-03 | H5 Prevención de errores | Formulario de registro sin validación ni etiquetas visibles | 3 | Etiquetas visibles, validación en servidor, mensaje junto al campo y foco al primer error |
| H-04 | H8 Diseño estético y minimalista | Texto gris claro sobre blanco (contraste < 4,5:1) | 3 | Paleta con contraste verificado y tamaño base de 16 px |
| H-05 | H9 Recuperación de errores | Sin estado vacío ni mensaje de error de carga | 3 | Componentes `Empty`, `ErrorState` (con reintento) y `Loading` |
| H-06 | H2 Mundo real | Etiquetas técnicas («Run», «Case») | 2 | Vocabulario del usuario: Evaluaciones, Participantes, Hallazgos |
| H-07 | H1 Visibilidad del estado | Sin confirmación al guardar | 2 | Notificación anunciada por lector de pantalla (`aria-live`) |
| H-08 | H4 Consistencia | La severidad se distingue solo por color | 2 | Insignias con texto y forma distinta por nivel |

> Estos hallazgos coinciden con los de la evaluación DEMO que trae la aplicación para ilustrar el flujo. **No son resultados de pruebas con usuarios reales.**

## 3. Revisión de accesibilidad inicial (POUR)

| Principio | Carencia en la línea base |
|---|---|
| Perceptible | Contraste insuficiente; severidad solo por color; gráficos sin alternativa textual |
| Operable | Foco no visible; objetivos táctiles pequeños; sin enlace para saltar al contenido |
| Comprensible | Errores genéricos al enviar; etiquetas técnicas |
| Robusto | Estructura sin encabezados ni regiones; controles sin nombre accesible |

## 4. Prioridades

Se ordenan por severidad × proporción de participantes afectados (la misma fórmula que usa el módulo de IA): H-01, H-02, H-03, H-04, H-05 → primer lote; H-06, H-07, H-08 → segundo lote.

## 5. Qué sigue

Los hallazgos entran al *Product Backlog* (`scrum/product-backlog.md`) y a la matriz de trazabilidad (`evidence/trazabilidad.md`). Cada corrección se valida con la evaluación final.
