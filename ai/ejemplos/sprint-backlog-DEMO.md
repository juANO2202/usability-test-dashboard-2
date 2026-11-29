# Sprint Backlog – Usability Test Dashboard – evaluación inicial (DEMO)

> **DATOS DE DEMOSTRACIÓN.** Los resultados de esta evaluación son ficticios y no deben citarse como evidencia real.

- **Evaluación:** Usability Test Dashboard – evaluación inicial (DEMO)
- **Generado:** 29 nov 2026, 11:48 a. m.
- **Motor:** IA local (qwen2.5:3b)
- **Datos:** DEMOSTRACIÓN (ficticios, no son resultados reales)

## Resumen

El puntaje SUS de 49.4 indica una mala experiencia de usuario. La tasa de éxito en la tarea fue del 39.6%, lo que sugiere que los participantes tuvieron dificultades significativas. La mediana de tiempo de 129.5 segundos también indica que los usuarios estaban ocupados y posiblemente frustrados. Los hallazgos prioritarios no se mencionan, pero sugieren que hay problemas significativos que deben ser resueltos. Hallazgos priorizados: H-04 (Texto gris sobre fondo blanco con contraste insuficiente); H-05 (No hay estado vacío ni mensaje cuando fallan los datos); H-07 (No hay confirmación al guardar un registro).

## Métricas de la evaluación

| Indicador | Valor |
|---|---|
| Participantes | 8 |
| Intentos de tarea | 48 |
| Éxito de tareas | 39.6 % |
| Mediana de tiempo | 129.5 s |
| Errores totales | 91 |
| SUS promedio (0–100) | 49.4 (Mala) |

## Resumen del backlog

| ID | Prioridad | Hallazgo | Categoría | Origen |
|---|---|---|---|---|
| HU-01 | Media | H-04 | Rendimiento | IA |
| HU-02 | Media | H-05 | Retroalimentación | IA |
| HU-03 | Baja | H-07 | Navegación | IA |
| HU-04 | Baja | H-08 | Etiquetado y contenido | IA |

## HU-01 · Identificar y mejorar la tarea con menor tasa de éxito

- **Prioridad:** Media (severidad 3 × 4/8 participantes afectados = 1.5)
- **Hallazgo vinculado:** H-04 – Texto gris sobre fondo blanco con contraste insuficiente
- **Categoría:** Rendimiento

- **Recomendación:** Corregir el contraste de los textos para mejorar la legibilidad.
- **Prioridad sugerida por la IA:** Media

**Historia de usuario**

Como Evaluador de usabilidad que busca tareas con baja tasa de éxito, quiero Identificar y mejorar la tarea con menor tasa de éxito, para Aumentar la satisfacción del usuario y mejorar la tasa de éxito de la tarea.

**Tareas técnicas**

- [ ] **T-01.1** Identificar la tarea con la menor tasa de éxito — Busca la tarea con la menor tasa de éxito (50%) y el mayor número de errores (1.75)
- [ ] **T-01.2** Corregir el contraste de los textos — Aumenta el contraste de los textos para mejorar su legibilidad
- [ ] **T-01.3** Revisar y confirmar el cambio de contraste — Verifica que el cambio de contraste no afecte la funcionalidad y legibilidad de la tarea
- [ ] **T-01.4** Reevaluar la tarea después del cambio — Reevalúa la tarea para asegurar que su tasa de éxito y satisfacción de usuario han mejorado

**Criterios de aceptación**

1. Dado un evaluador de usabilidad que busca la tarea con la menor tasa de éxito (50%) y el mayor número de errores (1.75) cuando identifica la tarea, entonces la tarea se identifica correctamente.
2. Dado un evaluador de usabilidad que identifica la tarea con la menor tasa de éxito, cuando corrige el contraste de los textos, entonces el contraste de los textos es mayor que 4,5:1.
3. Dado un evaluador de usabilidad que corrige el contraste de los textos, cuando revisa y confirma el cambio, entonces el cambio de contraste no afecta la funcionalidad ni la legibilidad de la tarea.
4. Dado un evaluador de usabilidad que reevalúa la tarea después del cambio, cuando la tarea se reevalúa, entonces la tasa de éxito de la tarea es mayor que 50% y la satisfacción de usuario es mayor que 3.5.

**Justificación (datos):** La tarea con la menor tasa de éxito (50%) y el mayor número de errores (1.75) debe ser identificada y corregida. El contraste de los textos debe ser aumentado para mejorar la legibilidad, lo que debería mejorar la tasa de éxito y la satisfacción de usuario. Los criterios de aceptación aseguran que el cambio no afecta la funcionalidad ni la legibilidad de la tarea.

## HU-02 · Obtener retroalimentación clara cuando no hay datos disponibles en el dashboard

- **Prioridad:** Media (severidad 3 × 4/8 participantes afectados = 1.5)
- **Hallazgo vinculado:** H-05 – No hay estado vacío ni mensaje cuando fallan los datos
- **Categoría:** Retroalimentación

- **Recomendación:** Corregir la retroalimentación para indicar que no hay datos disponibles.
- **Prioridad sugerida por la IA:** Media

**Historia de usuario**

Como Evaluador de usabilidad que utiliza la aplicación para registrar pruebas de usabilidad, quiero Obtener retroalimentación clara cuando no hay datos disponibles en el dashboard, para Evitar confusiones y garantizar que los participantes comprendan que no hay datos para analizar.

**Tareas técnicas**

- [ ] **T-02.1** Corregir la retroalimentación para indicar que no hay datos disponibles — Añadir un mensaje o estado vacío que indique que no hay datos disponibles en el dashboard de resultados de pruebas de usabilidad.
- [ ] **T-02.2** Actualizar la retroalimentación para informar sobre la ausencia de datos — Modificar la retroalimentación para que muestre un mensaje que indique que no hay datos disponibles para analizar, evitando confusiones entre los participantes.

**Criterios de aceptación**

1. Dado que un evaluador de usabilidad intenta visualizar los resultados de una prueba de usabilidad en la aplicación
2. Cuando no hay datos disponibles en el dashboard de resultados de pruebas de usabilidad
3. Entonces el dashboard mostrará un mensaje o estado vacío indicando que no hay datos disponibles para analizar.

**Justificación (datos):** La retroalimentación actual puede causar confusión entre los participantes, ya que no se especifica que no hay datos disponibles. Esto puede llevar a errores de interpretación y malas decisiones en la investigación de usabilidad.

## HU-03 · Garantizar que los cambios en los registros se reflejen visualmente y no se vuelvan a guardar accidentalmente

- **Prioridad:** Baja (severidad 2 × 3/8 participantes afectados = 0.75)
- **Hallazgo vinculado:** H-07 – No hay confirmación al guardar un registro
- **Categoría:** Navegación

- **Recomendación:** Corregir la navegación para confirmar el guardado de registros.
- **Prioridad sugerida por la IA:** Alta (difiere de la calculada; se mantiene la calculada con datos)

**Historia de usuario**

Como Evaluador de usabilidad que registra resultados de una tarea, quiero Garantizar que los cambios en los registros se reflejen visualmente y no se vuelvan a guardar accidentalmente, para Evitar que los participantes vean guardados duplicados y pierdan tiempo en tareas innecesarias.

**Tareas técnicas**

- [ ] **T-03.1** Añadir un mensaje de confirmación visual al guardar un registro — Implementar un mensaje de confirmación que aparezca en pantalla después de guardar un registro, indicando que los cambios se han guardado correctamente.
- [ ] **T-03.2** Ajustar la navegación para que aparezca el mensaje de confirmación — Modificar la navegación para que el mensaje de confirmación aparezca en la parte superior de la pantalla después de guardar un registro, facilitando su visualización.

**Criterios de aceptación**

1. Dado un participante que registra un resultado en la aplicación de pruebas de usabilidad, cuando presiona el botón de guardar, entonces debería aparecer un mensaje de confirmación visual que indique que los cambios se han guardado correctamente.
2. Dado un participante que registra un resultado en la aplicación de pruebas de usabilidad, cuando presiona el botón de guardar, entonces el mensaje de confirmación debería aparecer en la parte superior de la pantalla para que sea fácil de visualizar.

**Justificación (datos):** El hallazgo indica que los participantes estaban volviendo a presionar el botón de guardar debido a la falta de confirmación visual. Añadir un mensaje de confirmación visual y ajustar la navegación para que este mensaje aparezca en la parte superior de la pantalla resolverá este problema y mejorará la experiencia del usuario.

## HU-04 · la aplicación tenga un sistema de etiquetado de severidad que incluya texto descriptivo para mejorar la accesibilidad

- **Prioridad:** Baja (severidad 2 × 3/8 participantes afectados = 0.75)
- **Hallazgo vinculado:** H-08 – La severidad solo se distingue por color
- **Categoría:** Etiquetado y contenido

- **Recomendación:** Implementar un sistema de etiquetado de severidad que incluya texto descriptivo.
- **Prioridad sugerida por la IA:** Alta (difiere de la calculada; se mantiene la calculada con datos)

**Historia de usuario**

Como evaluador de usabilidad que busca mejorar la accesibilidad de la aplicación, quiero la aplicación tenga un sistema de etiquetado de severidad que incluya texto descriptivo para mejorar la accesibilidad, para los participantes de pruebas de usabilidad puedan entender la severidad de los hallazgos sin necesidad de una leyenda, mejorando así la accesibilidad para personas con daltonismo.

**Tareas técnicas**

- [ ] **T-04.1** Implementar un sistema de etiquetado de severidad con texto descriptivo — Crear una etiqueta de severidad que incluya un texto descriptivo para cada nivel de severidad (1, 2, 3, 4).
- [ ] **T-04.2** Validar la implementación del sistema de etiquetado de severidad — Realizar pruebas de usabilidad con participantes para asegurar que los hallazgos de severidad sean entendibles sin la leyenda.

**Criterios de aceptación**

1. Dado un evaluador de usabilidad que busca mejorar la accesibilidad de la aplicación, cuando implementa un sistema de etiquetado de severidad con texto descriptivo, entonces los participantes de pruebas de usabilidad pueden entender la severidad de los hallazgos sin necesidad de una leyenda.
2. Dado un evaluador de usabilidad que busca mejorar la accesibilidad de la aplicación, cuando realiza pruebas de usabilidad con participantes, entonces los hallazgos de severidad deben ser entendibles sin la leyenda.

**Justificación (datos):** La implementación de un sistema de etiquetado de severidad con texto descriptivo mejorará la accesibilidad para personas con daltonismo, lo que es especialmente importante dado que el hallazgo afecta a 3 de los 8 participantes de pruebas de usabilidad. Además, la baja prioridad calculada no refleja la gravedad de este problema, ya que afecta a un número significativo de participantes.

## Revisión humana

0 de 4 ítems revisados: 0 aceptados, 0 descartados, 0 editados.
