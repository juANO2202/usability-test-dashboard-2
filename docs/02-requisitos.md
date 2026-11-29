# 02 · Requisitos

## Requisitos funcionales

| ID | Requisito (verificable) | Pantalla / módulo | Prueba |
|---|---|---|---|
| RF-01 | Crear y consultar evaluaciones con objetivo, alcance, criterios de éxito y estado | Evaluaciones · Plan | `api.test.js` «crear evaluación valida los campos» |
| RF-02 | Definir tareas con criterio de éxito y tiempo objetivo | Evaluación · Tareas | «tareas y participantes» |
| RF-03 | Registrar participantes anónimos (código), perfil, experiencia y consentimiento obligatorio | Evaluación · Participantes | «consentimiento y anonimato» |
| RF-04 | Registrar por participante y tarea: éxito, tiempo, errores, satisfacción y observaciones; reemplazar si ya existe | Evaluación · Registro | «registro de resultados» |
| RF-05 | Capturar el SUS (10 ítems, 1–5) y calcular el puntaje 0–100 | Evaluación · SUS | `metrics.test.js` (SUS) |
| RF-06 | Registrar hallazgos con heurística, severidad 0–4, tarea, participantes afectados, mejora, referencia y validación | Evaluación · Hallazgos | «hallazgos: no se puede marcar validado…» |
| RF-07 | Dashboard con KPIs, gráficos, tabla por tarea y filtros por evaluación y tarea; estados vacío, carga y error | Dashboard | manual + `metrics.test.js` |
| RF-08 | Generar con IA resumen, clasificación, prioridad y borrador de backlog desde datos reales | Backlog con IA | «IA: respuesta válida…» |
| RF-09 | Revisión humana: aceptar, editar, descartar; registro de decisiones | Backlog con IA | «revisión humana…» |
| RF-10 | Exportar el backlog revisado a `.md` y PDF con el mismo contenido | Backlog con IA | «exportación .md y PDF…» |
| RF-11 | Comparar evaluación inicial y final con contexto y limitaciones | Comparar | «datos demo…» |
| RF-12 | Matriz de trazabilidad hallazgo → historia → mejora → validación | Trazabilidad | «datos demo…» |
| RF-13 | Distinguir datos de demostración de datos reales y poder retirarlos | Global | «datos demo: se siembran marcados…» |

## Requisitos no funcionales

| ID | Requisito | Cómo se verifica |
|---|---|---|
| RNF-01 | Responsive en 375, 768, 1024 y 1440 px sin desplazamiento horizontal de página | Revisión manual (`docs/04-heuristicas-pour-wcag.md`) |
| RNF-02 | Contraste de texto ≥ 4,5:1; foco visible; objetivos táctiles ≥ 44 px | Herramienta de contraste + revisión manual |
| RNF-03 | Operable solo con teclado; enlace «Saltar al contenido»; diálogos con foco atrapado | Revisión manual |
| RNF-04 | Formularios con etiqueta visible, error junto al campo, foco al primer error | Revisión manual + pruebas de API de validación |
| RNF-05 | Gráficos con alternativa textual (tabla oculta) y valores etiquetados | Lector de pantalla |
| RNF-06 | Respeta `prefers-reduced-motion` | Revisión manual |
| RNF-07 | Reproducible: `npm install`, `.env.example` sin claves | Instalación limpia |
| RNF-08 | Privacidad: sin nombres ni correos; la IA se ejecuta en local | Pruebas de validación + arquitectura |
| RNF-09 | Tolerancia a fallos de IA: servicio caído, JSON inválido o cifras inventadas → plantilla marcada | `api.test.js` (3 pruebas de mutación) |
| RNF-10 | Persistencia con escritura atómica | `server/db.js` |
