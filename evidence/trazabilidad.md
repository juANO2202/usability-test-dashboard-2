# Matriz de trazabilidad

Hallazgo → historia del backlog → mejora implementada → verificación → validación con datos.

La aplicación genera esta matriz en la pantalla **Trazabilidad** (se alimenta del campo *mejora*, *referencia* y *validación* de cada hallazgo). Copiar aquí la versión final con enlaces reales.

| Hallazgo | Sev. | Historia (backlog) | Mejora implementada | Referencia (issue/commit/PR) | Verificación | Éxito antes → después (tarea) |
|---|---|---|---|---|---|---|
| H-01 La opción de exportar no se encuentra | 4 | HU-__ | Botón «Exportar» con texto, operable con teclado | [COMPLETAR] | Prueba de exportación + captura antes/después | [COMPLETAR] |
| H-02 Sin filtro por tarea | 3 | HU-__ | Filtros por evaluación y tarea | [COMPLETAR] | Prueba manual T4 | [COMPLETAR] |
| H-03 Formulario sin validación | 3 | HU-__ | Etiquetas, validación y mensajes junto al campo | [COMPLETAR] | `api.test.js` | [COMPLETAR] |
| H-04 Contraste insuficiente | 3 | HU-__ | Paleta ≥ 4,5:1 | [COMPLETAR] | Reporte Lighthouse | [COMPLETAR] |
| H-05 Sin estado vacío/error | 3 | HU-__ | `Empty`, `ErrorState`, `Loading` | [COMPLETAR] | Captura de estados | [COMPLETAR] |
| H-06 Etiquetas técnicas | 2 | HU-__ | Vocabulario del usuario | [COMPLETAR] | Test de comprensión | [COMPLETAR] |
| H-07 Sin confirmación al guardar | 2 | HU-__ | Toast `aria-live` | [COMPLETAR] | NVDA | [COMPLETAR] |
| H-08 Severidad solo por color | 2 | HU-__ | Insignias con texto y forma | [COMPLETAR] | Simulación de daltonismo | [COMPLETAR] |

> Los hallazgos H-01…H-08 son los de la línea base reconstruida (`docs/01-diagnostico.md`). Sustituirlos o confirmarlos con los hallazgos de las sesiones reales. Una fila solo se considera **validada** cuando la columna final tiene datos reales de la evaluación final.

## Trazabilidad requisito → prueba

Ver tabla de `docs/02-requisitos.md` (columna *Prueba*).

## Colaboración (GitHub)

| Integrante | Rama | Issues | PR propios | PR revisados |
|---|---|---|---|---|
| Sandro | [COMPLETAR] | | | |
| Shantall | [COMPLETAR] | | | |
| Korayma | [COMPLETAR] | | | |
| Juan | [COMPLETAR] | | | |

Regla de commits sugerida: mensaje en español con prefijo de componente y número de issue, por ejemplo `server: validar consentimiento del participante (#12)`.
