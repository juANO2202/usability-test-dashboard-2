# 06 · Sitemap y flujos de usuario

## Sitemap

```mermaid
flowchart TD
  A[Dashboard /] --> B[Evaluaciones /evaluaciones]
  A --> C[Backlog con IA /backlog]
  A --> D[Comparar /comparar]
  A --> E[Trazabilidad /trazabilidad]
  B --> F[Evaluación /evaluaciones/:id]
  F --> F1[Plan]
  F --> F2[Tareas]
  F --> F3[Participantes]
  F --> F4[Registro]
  F --> F5[SUS]
  F --> F6[Hallazgos]
```

## Flujo principal: de la prueba al backlog

```mermaid
flowchart LR
  S([Inicio]) --> P[Crear evaluación]
  P --> T[Definir tareas]
  T --> U[Registrar participantes con consentimiento]
  U --> R[Registrar resultados y SUS]
  R --> H[Registrar hallazgos]
  H --> D[Ver dashboard]
  D --> G[Generar borrador con IA]
  G --> V{Revisión humana}
  V -- Aceptar --> X[Exportar .md y PDF]
  V -- Editar --> V
  V -- Descartar --> V
  X --> M[Implementar mejora]
  M --> C[Evaluación final y comparación]
  C --> Z([Trazabilidad])
```

## Rama de error recuperable (generación con IA)

```mermaid
flowchart TD
  G[Generar borrador] --> O{¿Ollama disponible?}
  O -- No --> PL[Plantillas basadas en datos, marcadas «Plantilla»]
  O -- Sí --> LLM[Llamada al modelo por hallazgo]
  LLM --> J{¿JSON válido, categoría válida y cifras presentes en los datos?}
  J -- Sí --> OK[Ítem marcado «IA»]
  J -- No --> PL
  PL --> REV[Revisión humana]
  OK --> REV
```
