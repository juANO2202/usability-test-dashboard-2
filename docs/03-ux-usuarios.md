# 03 · UX y diseño centrado en el usuario

> Los perfiles son **proto-personas**: hipótesis basadas en el contexto de la asignatura. Deben contrastarse con entrevistas o con el pilotaje antes de citarse como hallazgos.

## 1. Usuarios

| Perfil | Quién es | Necesidades | Frustraciones previsibles |
|---|---|---|---|
| **Evaluador/a** (principal) | Estudiante que modera pruebas con 5–8 participantes | Registrar rápido durante la sesión; ver resultados al terminar; justificar decisiones | Hojas dispersas; cálculos manuales del SUS; perder datos |
| **Líder SCRUM / Product Owner** | Integrante que prioriza el trabajo | Pasar de hallazgos a historias con criterios claros y trazables | Backlogs sin evidencia; discusión sin datos |
| **Docente revisor** | Valida producto y proceso | Ejecutar, ver el flujo completo, verificar la trazabilidad | Datos de demostración confundidos con reales |

## 2. Tareas críticas (guía de la evaluación)

T1 crear una evaluación · T2 registrar un resultado · T3 encontrar la tarea con menor éxito · T4 filtrar el dashboard por tarea · T5 exportar el reporte · T6 identificar el hallazgo más grave. Se usan idénticas en la evaluación inicial y en la final para que sean comparables.

## 3. Recorrido y curva emocional (hipótesis del equipo)

| Momento | Acción | Emoción esperada (línea base → rediseño) | Decisión de diseño |
|---|---|---|---|
| Abrir la herramienta | Ver el dashboard | Confusión → orientación | Título, KPIs y filtros visibles; estado vacío con acción |
| Registrar durante la sesión | Capturar tiempo y errores | Presión → control | Formulario que avanza a la siguiente tarea y conserva al participante |
| Equivocarse al digitar | Valor inválido | Frustración → tranquilidad | Mensaje junto al campo; el resto se conserva |
| Ver resultados | Leer gráficos | Duda → comprensión | Valores etiquetados, título y unidades; tabla alternativa |
| Pedir ayuda a la IA | Generar borrador | Desconfianza → confianza informada | Se muestra el sustento, el origen (IA o plantilla) y el control humano |
| Exportar | Descargar | Incertidumbre → logro | Botones de texto; nombre de archivo y confirmación |

Los niveles de Norman: **visceral** (limpieza, jerarquía, sin ruido), **conductual** (flujo corto, atajos, feedback inmediato), **reflexivo** (trazabilidad que permite defender decisiones).

## 4. Principios aplicados

- **Modelo mental:** la estructura sigue el proceso real de una prueba: plan → tareas → participantes → registro → hallazgos → backlog.
- **Carga cognitiva:** un objetivo por pantalla; divulgación progresiva (la evidencia de la IA va en `<details>`).
- **Control del usuario:** la IA propone, la persona decide; todo cambio es reversible (volver a pendiente).
- **Feedback:** toasts con `aria-live`, indicador de progreso en la generación, estados de botón con `aria-busy`.
- **Prevención y recuperación de errores:** validación en servidor con mensajes específicos; confirmación antes de borrar o reemplazar decisiones.
