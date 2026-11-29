# 1. Introducción

El presente informe documenta el rediseño, la implementación y la validación de Usability Test Dashboard 2.0, una aplicación web para planificar, registrar, analizar y comunicar pruebas de usabilidad. El equipo incorporó principios de diseño centrado en el usuario, accesibilidad, un módulo de inteligencia artificial que propone un borrador de Sprint Backlog y la gestión ágil mediante SCRUM.

**Enlaces.** Repositorio: https://github.com/juANO2202/usability-test-dashboard-2. Aplicativo: ejecución local o con Docker (imagen publicada en https://hub.docker.com/r/juano2202/utd-app; instrucciones en el README del repositorio). Prototipo: `docs/prototipo/index.html` y Figma (https://www.figma.com/design/tbzTfbV0wPz4Dnpx9cprFY). Versión evaluable: etiqueta v2.0.0.

# 2. Objetivos

Objetivo general: mejorar el aplicativo para que un evaluador pueda registrar una evaluación, visualizar sus resultados y convertir los hallazgos en acciones de mejora trazables.

Objetivos específicos:

- Diagnosticar las limitaciones de la versión inicial y fundamentar el rediseño con principios de IHC.
- Construir una interfaz funcional, accesible y adaptable, con navegación comprensible y retroalimentación.
- Integrar un módulo de IA que transforme datos de evaluación en un borrador editable de Sprint Backlog.
- Validar las mejoras con usuarios mediante métricas comparables, incluido el cuestionario SUS.
- Documentar arquitectura, trazabilidad y colaboración en GitHub.

# 3. Diagnóstico de la versión inicial

El equipo no dispuso del código del aplicativo original; el diagnóstico se realizó sobre una línea base reconstruida con las carencias habituales de este tipo de herramienta. Si el docente proporciona la versión original, la matriz debe rehacerse sobre ella. La Tabla 1 resume los hallazgos heurísticos con su severidad (0 a 4).

Tabla: Evaluación heurística de la línea base (Nielsen)

| ID | Heurística | Problema | Sev. |
|---|---|---|---|
| H-01 | H6 Reconocimiento | La acción de exportar está al final y solo con ícono | 4 |
| H-02 | H7 Flexibilidad | Dashboard sin filtros | 3 |
| H-03 | H5 Prevención de errores | Formulario sin validación ni etiquetas visibles | 3 |
| H-04 | H8 Minimalismo | Contraste insuficiente del texto gris | 3 |
| H-05 | H9 Recuperación | Sin estado vacío ni error de carga | 3 |
| H-06 | H2 Mundo real | Etiquetas técnicas | 2 |
| H-07 | H1 Visibilidad | Sin confirmación al guardar | 2 |
| H-08 | H4 Consistencia | Severidad solo por color | 2 |

La revisión por principios POUR detectó carencias de contraste y uso del color (perceptible), foco y objetivos táctiles (operable), mensajes de error genéricos (comprensible) y falta de estructura semántica (robusto). El detalle se encuentra en `docs/01-diagnostico.md`.

# 4. Diseño UX/UI

## 4.1 Usuarios y necesidades

El equipo definió tres perfiles hipotéticos (evaluador, líder SCRUM y docente revisor) que deben contrastarse con el pilotaje. El recorrido y la curva emocional previstos se documentan en `docs/03-ux-usuarios.md`: la herramienta busca pasar de la confusión a la orientación al abrir el tablero, y de la desconfianza a una confianza informada al usar la IA.

## 4.2 Principios aplicados

- **Heurísticas de Nielsen:** matriz de aplicación en `docs/04-heuristicas-pour-wcag.md`.
- **Gestalt:** proximidad en formularios, similitud en acciones, región común en tarjetas, jerarquía visual en KPIs.
- **Metáforas:** carpeta de evaluación, tarjeta de historia, medidor del SUS.
- **Factor humano:** pocos elementos por pantalla (memoria de trabajo), objetivos de 44 píxeles (ley de Fitts) y divulgación progresiva.

## 4.3 Prototipado

El sitemap y los flujos (principal y de error de la IA) se encuentran en `docs/06-sitemap-userflow.md`. Los mockups navegables de seis pantallas están en `docs/prototipo/index.html`; el aplicativo implementado actúa como prototipo de alta fidelidad y conserva el mismo orden de contenidos. El sistema visual (minimalista, grises y un acento verde oscuro) se describe en `design-system/MASTER.md`.

# 5. Arquitectura e implementación

La interfaz se construyó con React y Vite; el servidor, con Express y persistencia en un archivo JSON con escritura atómica. Las fórmulas de métricas se comparten entre cliente y servidor para que lo que se visualiza coincida con lo que se exporta. La IA se ejecuta en local con Ollama. El detalle se encuentra en `docs/07-arquitectura.md`.

Tabla: Módulos funcionales implementados

| Módulo | Requisito | Descripción |
|---|---|---|
| Plan de evaluación | RF-01 | Objetivo, alcance, criterios de éxito y estado |
| Guía y registro | RF-02 a RF-05 | Tareas, participantes anónimos con consentimiento, resultados y SUS |
| Síntesis | RF-06 | Hallazgos con heurística, severidad, afectados, mejora y validación |
| Dashboard | RF-07 | KPIs, gráficos con alternativa textual, filtros, estados vacío, carga y error |
| IA y backlog | RF-08 a RF-10 | Borrador, revisión humana y exportación .md y PDF |
| Comparación y trazabilidad | RF-11, RF-12 | Inicial frente a final y matriz hallazgo a validación |

Se verificó la ejecución con 24 pruebas automáticas (`npm test`), que cubren las fórmulas, las validaciones, el ciclo de registro, el comportamiento de la IA ante fallos y la exportación.

# 6. Inteligencia artificial

**Servicio.** Se eligió Ollama con el modelo `qwen2.5:3b` por privacidad (los datos no salen del equipo), ausencia de claves y costos, y funcionamiento sin internet durante la defensa.

**Flujo.** El sistema recupera el plan, la guía de tareas, los registros y los hallazgos de la evaluación, envía al modelo una petición por hallazgo con datos anonimizados (objetivo y criterios del plan, criterio de éxito de la tarea, éxito, tiempo, errores y satisfacción), valida la respuesta, genera historias, tareas técnicas y criterios de aceptación vinculados a cada hallazgo, y permite aceptar, editar o descartar cada ítem. Lo aceptado se exporta a Markdown y PDF con el mismo contenido.

**Control de calidad.** El modelo sugiere una prioridad con su justificación, pero la prioridad vigente se calcula con datos (severidad multiplicada por la proporción de participantes afectados) y la interfaz señala cuándo ambas difieren, para que la revisión humana decida. Toda cifra citada por el modelo debe existir en los datos enviados; si no, el ítem se genera con plantillas y se marca como tal. Si Ollama no está disponible o devuelve un JSON inválido, el sistema continúa con plantillas.

**Observaciones con el modelo real.** En las pruebas con `qwen2.5:3b` el equipo observó que el modelo inventó un contexto ajeno cuando el prompt no describía la aplicación, confundió el SUS con la satisfacción en un resumen y repitió criterios de aceptación. Se corrigió el prompt, se restringió el resumen a la interpretación de métricas y se mantuvo la revisión humana obligatoria. Las respuestas reales se conservan en `ai/ejemplos/`.

# 7. Evaluación de usabilidad

El protocolo, el consentimiento, la hoja de sesión y el cuestionario SUS se encuentran en `evaluation/`. Las definiciones de medición son constantes: éxito sin ayuda del moderador; tiempo como mediana; errores por intento; satisfacción por tarea de 1 a 5; y SUS con la fórmula estándar (impares menos 1, pares 5 menos la respuesta, suma por 2,5; escala de 0 a 100, no porcentaje).

**Resultados reales de la evaluación inicial.** [COMPLETAR: n, perfil, éxito, mediana, errores, SUS].

**Resultados reales de la evaluación final.** [COMPLETAR].

Tabla: Comparación inicial y final (completar con datos reales)

| Indicador | Inicial | Final | Cambio |
|---|---|---|---|
| Éxito de tareas (%) | [COMPLETAR] | [COMPLETAR] | |
| Mediana de tiempo (s) | [COMPLETAR] | [COMPLETAR] | |
| Errores por intento | [COMPLETAR] | [COMPLETAR] | |
| SUS (0 a 100) | [COMPLETAR] | [COMPLETAR] | |

**Limitaciones.** [COMPLETAR: tamaño de muestra, participantes distintos, efecto de aprendizaje, diferencias de condiciones]. El equipo no atribuye una mejora que no cuente con un hallazgo, una corrección y una validación asociados.

**Accesibilidad.** Los resultados de la revisión manual y de herramientas se registran en `evaluation/plantilla-accesibilidad.md`: [COMPLETAR].

# 8. Trazabilidad

La pantalla Trazabilidad del aplicativo y el archivo `evidence/trazabilidad.md` relacionan cada hallazgo con su historia del backlog, la mejora implementada, su referencia en GitHub (issue, commit o pull request) y la validación con datos de la evaluación final.

# 9. SCRUM y trabajo colaborativo

El equipo organizó el trabajo en cuatro sprints (semanas 10 a 16). El Product Backlog, los Sprint Backlogs, las revisiones y las retrospectivas se encuentran en `scrum/`. Los integrantes, sus usuarios de GitHub y sus aportes verificables se detallan en el README y en `evidence/trazabilidad.md`: [COMPLETAR].

# 10. Conclusiones

[COMPLETAR con los resultados reales]. Con base en lo construido, el equipo concluye que (a) un flujo único de registro, análisis y backlog reduce el trabajo manual y mejora la trazabilidad; (b) la IA resulta útil como ayuda de redacción solo cuando se valida su salida y existe revisión humana; y (c) la validez de las mejoras depende de datos reales de usuarios, que son el principal trabajo pendiente antes de la defensa.

# 11. Referencias

- Nielsen, J. (1994). 10 Usability Heuristics for User Interface Design. Nielsen Norman Group.
- Brooke, J. (1996). SUS: A quick and dirty usability scale. En Usability Evaluation in Industry. Taylor & Francis.
- Bangor, A., Kortum, P. y Miller, J. (2009). Determining what individual SUS scores mean. Journal of Usability Studies, 4(3).
- W3C (2023). Web Content Accessibility Guidelines (WCAG) 2.2.
- Norman, D. (2013). The Design of Everyday Things. Basic Books.
- Schwaber, K. y Sutherland, J. (2020). La Guía de Scrum.
