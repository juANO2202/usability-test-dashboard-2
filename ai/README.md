# Integración de inteligencia artificial

## Servicio elegido y justificación

**Ollama local con `qwen2.5:3b`** (configurable con `OLLAMA_MODEL`).

| Criterio | Decisión |
|---|---|
| Privacidad | Los datos de la evaluación **no salen del equipo** |
| Costo y credenciales | Sin claves ni pagos; el repositorio no contiene secretos |
| Disponibilidad en la defensa | Funciona sin internet |
| Calidad | Suficiente para redactar borradores cortos **si** el sistema valida y un humano revisa |
| Alternativa | Un modelo en la nube mejoraría el estilo, pero exige clave, red y envío de datos |

La IA es una **ayuda de análisis y redacción**; la prioridad vigente es reproducible (se calcula con datos), la sugerida por el modelo se compara con ella y la decisión final es humana.

## Flujo (guía, sección 5)

| Paso | Implementación |
|---|---|
| 1 Entrada | `evaluationBundle()` recupera **Plan** (objetivo, alcance, criterios), **Guía** (tareas y criterio de éxito), **Registro** (éxito, tiempo, errores, satisfacción, SUS) y **Síntesis** (hallazgos) de la evaluación elegida |
| 2 Procesamiento | `server/ai.js`: una petición por hallazgo (JSON) con contexto anonimizado; el modelo **clasifica** (categoría de una lista cerrada), **sugiere prioridad** con justificación, **recomienda** y redacta; además **resume** las métricas |
| 3 Borrador | Historia (como/quiero/para), 1–4 tareas técnicas, 1–4 criterios, sustento y **vínculo con el hallazgo** (`findingId`) |
| 4 Revisión humana | Aceptar, editar, descartar, volver a pendiente; `decisions[]` con fecha y acción |
| 5 Exportación | `.md` y PDF desde `server/exporters.js`; solo ítems aceptados (opción de incluir pendientes) |

## Medidas contra recomendaciones sin sustento

1. Cada ítem nace de **un hallazgo registrado**; el modelo no puede crear hallazgos.
2. **Cifras ancladas:** toda cifra del texto del modelo debe existir en los datos enviados; si no, se descarta el borrador del modelo y se usa plantilla.
3. La **prioridad vigente** y su base (`severidad × afectados/total`) se calculan en código; la **sugerida por la IA** se muestra al lado y se señala cuando difiere, para que la persona decida.
4. El resumen del modelo no puede mencionar códigos de hallazgo; la lista de hallazgos priorizados la añade el código.
5. Cada ítem indica su **origen**: «Redactado por IA» o «Plantilla». Una edición humana se marca «Editado».
6. La aplicación muestra el prompt de sistema y las **respuestas reales** del modelo (panel «Evidencia de la integración de IA»).

## Manejo de errores

| Situación | Comportamiento | Prueba |
|---|---|---|
| Ollama apagado o modelo ausente | Plantillas marcadas; aviso con instrucciones | «servicio caído cae a plantillas» |
| JSON inválido | Ese ítem usa plantilla | «JSON inválido cae a plantillas» |
| Cifras inventadas | Se rechaza el borrador del modelo | «cifras inventadas… (mutación)» |
| Tiempo de espera | `OLLAMA_TIMEOUT_MS`; el ítem usa plantilla | — |

## Evidencia (datos de demostración)

- `ejemplos/sprint-backlog-DEMO.md` y `.pdf`: exportaciones reales de la aplicación con datos DEMO.
- `ejemplos/respuestas-modelo-DEMO.json`: prompt de sistema, **entrada enviada** (anonimizada) y respuestas reales de `qwen2.5:3b`.

### Hallazgos de calidad observados con el modelo real (honestidad técnica)

Con `qwen2.5:3b` se observó que el modelo (a) inventó un contexto ajeno («estudiantes… calidad de la enseñanza») cuando el prompt no describía la aplicación; (b) etiquetó el SUS como «satisfacción» y mezcló códigos de hallazgo en el resumen; (c) repitió criterios de aceptación casi idénticos y asignó categorías discutibles. Respuestas: se añadió el contexto de la aplicación al prompt, se separó el resumen (el modelo solo interpreta métricas) y se dejó editable la categoría y todo el contenido en la revisión humana. Los criterios repetidos siguen requiriendo edición: por eso la revisión humana es obligatoria.

> Para la entrega real: generar el backlog con los hallazgos **reales** del equipo, revisarlo, exportarlo y guardar aquí los archivos con la fecha.
