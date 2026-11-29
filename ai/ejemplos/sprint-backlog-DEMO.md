# Sprint Backlog – Usability Test Dashboard – evaluación inicial (DEMO)

> **DATOS DE DEMOSTRACIÓN.** Los resultados de esta evaluación son ficticios y no deben citarse como evidencia real.

- **Evaluación:** Usability Test Dashboard – evaluación inicial (DEMO)
- **Generado:** 29 nov 2026, 10:53 a. m.
- **Motor:** IA local (qwen2.5:3b)
- **Datos:** DEMOSTRACIÓN (ficticios, no son resultados reales)

## Resumen

El puntaje SUS es de 49.4. Se identificaron tres hallazgos prioritarios: H-04 con contraste insuficiente, H-05 sin estado de error y mensaje de fallo de datos, y H-08 sin confirmación de guardar registro. Hallazgo H-07 tiene baja prioridad.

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
| HU-01 | Media | H-04 | Accesibilidad | IA |
| HU-02 | Media | H-05 | Navegación | IA |
| HU-03 | Baja | H-07 | Rendimiento | IA |
| HU-04 | Baja | H-08 | Rendimiento | IA |

## HU-01 · Encontrar y corregir tareas con texto de baja legibilidad

- **Prioridad:** Media (severidad 3 × 4/8 participantes afectados = 1.5)
- **Hallazgo vinculado:** H-04 – Texto gris sobre fondo blanco con contraste insuficiente
- **Categoría:** Accesibilidad

**Historia de usuario**

Como moderador de usabilidad que busca mejorar la accesibilidad de la herramienta, quiero Encontrar y corregir tareas con texto de baja legibilidad, para Asegurar que todos los participantes puedan leer y entender los elementos de la interfaz.

**Tareas técnicas**

- [ ] **T-01.1** Identificar tareas con texto de baja legibilidad — Localizar las tareas que tienen texto de color gris claro sobre fondo blanco con relación de contraste menor a 4,5:1
- [ ] **T-01.2** Corregir el texto de baja legibilidad — Cambiar el color del texto a un color de texto más claro que el fondo para mejorar el contraste
- [ ] **T-01.3** Revisar el cambio de color — Verificar que el cambio de color no afecte la legibilidad de los elementos de texto en pantallas pequeñas
- [ ] **T-01.4** Revisar el cambio de color en diferentes pantallas — Verificar que el cambio de color no afecte la legibilidad de los elementos de texto en pantallas grandes y pequeñas

**Criterios de aceptación**

1. Dado un elemento de texto en la herramienta de usabilidad, cuando su relación de contraste con el fondo es menor a 4,5:1, entonces su legibilidad debe mejorar
2. Dado un elemento de texto en la herramienta de usabilidad, cuando su relación de contraste con el fondo es menor a 4,5:1, entonces su legibilidad debe ser igual o mejor en pantallas grandes y pequeñas
3. Dado un elemento de texto en la herramienta de usabilidad, cuando su relación de contraste con el fondo es menor a 4,5:1, entonces su legibilidad debe ser igual o mejor en pantallas de diferentes tamaños
4. Dado un elemento de texto en la herramienta de usabilidad, cuando su relación de contraste con el fondo es menor a 4,5:1, entonces su legibilidad debe ser igual o mejor en pantallas de diferentes tamaños y resoluciones

**Justificación (datos):** Asegurar que todos los participantes puedan leer y entender los elementos de la interfaz, especialmente en pantallas pequeñas, es crucial para garantizar la accesibilidad y la satisfacción del usuario.

## HU-02 · el dashboard muestre un mensaje de advertencia cuando no hay datos para mostrar

- **Prioridad:** Media (severidad 3 × 4/8 participantes afectados = 1.5)
- **Hallazgo vinculado:** H-05 – No hay estado vacío ni mensaje cuando fallan los datos
- **Categoría:** Navegación

**Historia de usuario**

Como Evaluador de usabilidad que busca soluciones rápidas, quiero el dashboard muestre un mensaje de advertencia cuando no hay datos para mostrar, para evitar confusión y ayudar a los usuarios a entender que algo está en proceso o no hay datos disponibles.

**Tareas técnicas**

- [ ] **T-02.1** Crear un mensaje de advertencia en el dashboard — Generar un mensaje que indique que no hay datos disponibles para mostrar en el dashboard
- [ ] **T-02.2** Implementar el mensaje de advertencia en la página de gráficos vacíos — Insertar el mensaje de advertencia en la página del dashboard cuando no hay datos para mostrar

**Criterios de aceptación**

1. Dado que el dashboard muestra gráficos vacíos sin explicación, cuando no hay datos para mostrar, entonces debe mostrar un mensaje de advertencia indicando que no hay datos disponibles para mostrar
2. Dado que el dashboard muestra gráficos vacíos sin explicación, cuando no hay datos para mostrar, entonces el mensaje de advertencia debe ser visible y legible para los usuarios
3. Dado que el dashboard muestra gráficos vacíos sin explicación, cuando no hay datos para mostrar, entonces el mensaje de advertencia debe incluir información sobre cómo recuperarse de este estado
4. Dado que el dashboard muestra gráficos vacíos sin explicación, cuando no hay datos para mostrar, entonces el mensaje de advertencia debe ser visible en todas las páginas del dashboard

**Justificación (datos):** El hallazgo H-05 (severidad 3) afectó a 4 de 8 participantes; en la tarea T3 la tasa de éxito fue 50% y la mediana de tiempo 111.5 s.

## HU-03 · el sistema muestre una confirmación visual al guardar un registro

- **Prioridad:** Baja (severidad 2 × 3/8 participantes afectados = 0.75)
- **Hallazgo vinculado:** H-07 – No hay confirmación al guardar un registro
- **Categoría:** Rendimiento

**Historia de usuario**

Como moderador de usabilidad que registra resultados de pruebas, quiero el sistema muestre una confirmación visual al guardar un registro, para evitar que los participantes vuelvan a presionar el botón y duplicen los registros.

**Tareas técnicas**

- [ ] **T-03.1** Implementar una confirmación visual al guardar un registro — Crear un mensaje de confirmación visible en la pantalla después de guardar un registro
- [ ] **T-03.2** Ajustar el tiempo de espera después de guardar un registro — Incrementar el tiempo de espera después de guardar un registro para dar tiempo al moderador de leer el mensaje de confirmación

**Criterios de aceptación**

1. Dado que el sistema muestra una confirmación visual al guardar un registro, cuando un moderador presiona el botón de guardar, entonces el moderador ve el mensaje de confirmación en la pantalla
2. Dado que el sistema tiene un tiempo de espera después de guardar un registro, cuando un moderador presiona el botón de guardar, entonces el moderador tiene tiempo para leer el mensaje de confirmación

**Justificación (datos):** El hallazgo H-07 (severidad 2) afectó a 3 de 8 participantes; en la tarea T2 la tasa de éxito fue 50% y la mediana de tiempo 141.5 s.

## HU-04 · Identificar el hallazgo de mayor severidad de manera clara y accesible

- **Prioridad:** Baja (severidad 2 × 3/8 participantes afectados = 0.75)
- **Hallazgo vinculado:** H-08 – La severidad solo se distingue por color
- **Categoría:** Rendimiento

**Historia de usuario**

Como moderador de usabilidad que necesita identificar y priorizar hallazgos de usabilidad, quiero Identificar el hallazgo de mayor severidad de manera clara y accesible, para Garantizar que todos los hallazgos de usabilidad sean entendibles y accesibles para todos los participantes.

**Tareas técnicas**

- [ ] **T-04.1** Crear una leyenda de severidad — Crear una leyenda de severidad que incluya grados de severidad (menos grave, moderado, severo) con colores distintivos y una leyenda explicativa
- [ ] **T-04.2** Implementar la leyenda en la aplicación — Implementar la leyenda de severidad en la aplicación de Usabilidad Test Dashboard para que sea visible en todas las evaluaciones de usabilidad
- [ ] **T-04.3** Realizar una revisión de accesibilidad — Realizar una revisión de accesibilidad de la aplicación para asegurar que la leyenda de severidad sea accesible para usuarios con daltonismo
- [ ] **T-04.4** Actualizar la documentación de accesibilidad — Actualizar la documentación de accesibilidad de la aplicación para incluir la leyenda de severidad y su uso

**Criterios de aceptación**

1. Dado un usuario moderador de usabilidad que utiliza la aplicación de Usabilidad Test Dashboard, cuando identifica un hallazgo de usabilidad, entonces la leyenda de severidad debe estar disponible y accesible
2. Dado un usuario moderador de usabilidad con daltonismo, cuando revisa la aplicación de Usabilidad Test Dashboard, entonces la leyenda de severidad debe ser accesible y legible
3. Dado un usuario moderador de usabilidad, cuando revisa la aplicación de Usabilidad Test Dashboard, entonces la leyenda de severidad debe incluir grados de severidad (menos grave, moderado, severo) con colores distintivos
4. Dado un usuario moderador de usabilidad, cuando revisa la aplicación de Usabilidad Test Dashboard, entonces la leyenda de severidad debe incluir una leyenda explicativa

**Justificación (datos):** El hallazgo H-08 (severidad 2) afectó a 3 de 8 participantes; en la tarea T6 la tasa de éxito fue 37.5% y la mediana de tiempo 120 s.

## Revisión humana

1 de 4 ítems revisados: 1 aceptados, 0 descartados, 0 editados.

| Fecha | Ítem | Decisión |
|---|---|---|
| 29 nov 2026, 10:54 a. m. | HU-01 | aceptado |
