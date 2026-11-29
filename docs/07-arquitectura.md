# 07 · Arquitectura

## Componentes

```mermaid
flowchart LR
  subgraph Cliente [Cliente · React + Vite]
    UI[Páginas y componentes] --> API[api.js]
    UI --> SH1[shared/metrics.js]
  end
  subgraph Servidor [Servidor · Express]
    R[app.js · rutas REST] --> V[validate.js]
    R --> DB[(db.js · data/db.json)]
    R --> AI[ai.js]
    R --> EX[exporters.js]
    R --> SH2[shared/metrics.js]
  end
  API -->|JSON| R
  AI -->|HTTP local| OL[Ollama · qwen2.5:3b]
  EX --> OUT[.md / PDF]
```

## Decisiones

| Decisión | Motivo | Alternativa descartada |
|---|---|---|
| React + Vite + Express | Separa interfaz y API, un solo `npm install`; el servidor sirve la compilación | Next.js: más infraestructura de la necesaria |
| Persistencia en un JSON con escritura atómica | Sin base de datos que instalar; fácil de revisar y de reiniciar | SQLite: dependencia nativa en Windows |
| `shared/metrics.js` | Una sola fórmula de SUS, éxito y mediana: lo que se ve es lo que se exporta | Duplicar cálculos |
| IA local con Ollama | Sin claves, sin costo, privacidad (datos no salen del equipo), demostrable sin internet | API en la nube: requiere clave y red durante la defensa |
| Prioridad calculada por código | Explicable y reproducible (severidad × proporción de participantes afectados); la IA no decide prioridades | Prioridad dictada por el modelo |
| pdfkit en el servidor | PDF idéntico en cualquier navegador, sin dependencias de impresión | `window.print()` |

## Flujo de datos de la IA

1. `generateBacklog()` toma los hallazgos abiertos de la evaluación (`status ≠ validado`) y los ordena por prioridad calculada.
2. Por **cada hallazgo** se envía una petición pequeña a Ollama (`/api/chat`, `format: json`, temperatura 0,2) con el hallazgo, su tarea y las métricas, **anonimizados**.
3. La respuesta se valida: estructura, categoría de una lista cerrada y **toda cifra citada debe existir en los datos enviados**.
4. Si falla algo, ese ítem se genera con plantillas y se marca «Plantilla». Se registra la incidencia en `log`.
5. Se guarda el borrador con las respuestas reales del modelo (`evidence.calls`) y el prompt de sistema, como evidencia.
6. La revisión humana (`PATCH …/items/:id`) deja cada decisión en `decisions`.

## Modelo de datos (resumen)

`evaluations` 1—N `tasks`, `participants`, `findings`; `results` (participante × tarea); `sus` (participante); `backlogs` 1—1 evaluación con `items[]` que apuntan a un `findingId`.

## API (resumen)

`GET/POST /api/evaluations` · `GET/PUT/DELETE /api/evaluations/:id` · `POST …/tasks|participants|results|sus|findings` · `GET …/stats?task=` · `GET /api/compare?base=&target=` · `GET /api/traceability` · `POST …/backlog/generate` + `GET /api/jobs/:id` · `PATCH …/backlog/items/:id` · `GET …/backlog.md|.pdf` · `GET /api/ai/status` · `POST/DELETE /api/demo`.

## Pruebas

`npm test` ejecuta 24 pruebas: fórmulas (SUS, mediana, prioridad), validaciones de la API, ciclo completo de registro, tres **pruebas de mutación** de la IA (cifras inventadas, JSON inválido, servicio caído), revisión humana, exportación `.md`/PDF y datos demo. La IA se simula con un servidor Ollama falso para que las pruebas sean deterministas.
