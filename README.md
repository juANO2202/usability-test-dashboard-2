# Usability Test Dashboard 2.0

Aplicación web para **planificar, registrar, analizar y comunicar pruebas de usabilidad**, y convertir los hallazgos en un **Sprint Backlog asistido por IA** (historias de usuario, tareas técnicas y criterios de aceptación) que se revisa a mano y se exporta a **Markdown y PDF**.

Proyecto integrador de Interacción Humano–Computador · Universidad Técnica de Ambato · FISEI · Carrera de Software · Quinto semestre.

> **Aviso sobre los datos.** El botón **«Cargar datos demo»** precarga la evaluación de **AutoSolución**: plan, 4 tareas, 5 participantes (P01–P05), 5 hallazgos medidos en su login y **resultados y SUS SIMULADOS** (20 intentos, 5 cuestionarios; SUS 46,5). Por ser simulados, la evaluación lleva la insignia amarilla *DEMO* y las pantallas y exportaciones avisan que son ficticios: **no los presentes como resultados reales**. Para una prueba real, usa `npm run seed:autosolucion -- --replace --empty` (con el servidor apagado) y registra tus propios resultados. El consentimiento de cada participante queda pendiente. El conjunto ficticio del propio dashboard solo se carga por API con `{"set":"dashboard"}`.

> **¿Por dónde empiezo?** La pantalla de **Inicio** ofrece dos caminos con los pasos numerados (A: evaluar una página existente; B: probar con usuarios) y te indica tu siguiente paso. El menú sigue el mismo orden: 1 · Analizar página → 2 · Evaluaciones → 3 · Resultados → 4 · Backlog con IA → 5 · Comparar.

## Integrantes y GitHub

| Integrante | Usuario GitHub | Responsabilidad principal |
|---|---|---|
| Sandro Fernández | [COMPLETAR] | Diagnóstico heurístico y catálogo de componentes |
| Shantall Aguirre | [COMPLETAR] | Requisitos, arquitectura de información y trazabilidad |
| Korayma Pico | [COMPLETAR] | Diseño UI, mockups y accesibilidad |
| Juan | [COMPLETAR] | Evaluaciones con usuarios, IA, README y defensa |

> Las responsabilidades repiten el plan de repartición del grupo; confirmar o ajustar y completar los usuarios de GitHub antes de entregar.

## Enlaces

| Recurso | Enlace |
|---|---|
| Repositorio | https://github.com/juANO2202/usability-test-dashboard-2 |
| Aplicativo | Local o Docker (ver abajo) · imagen: https://hub.docker.com/r/juano2202/utd-app |
| Prototipo navegable | Figma: https://www.figma.com/design/tbzTfbV0wPz4Dnpx9cprFY (6 pantallas con enlaces de navegación) · alternativa HTML: `docs/prototipo/index.html` |
| Informe técnico final | `evidence/Informe_Tecnico_Final.pdf` |
| Versión evaluable | Etiqueta `v2.0.0` en la rama `main` |

## Ejecución local

Requisitos: **Node.js 20 o superior**. La IA es opcional y se ejecuta en local con [Ollama](https://ollama.com).

```bash
npm install
npm run seed        # opcional: carga el ejemplo de AutoSolución con resultados simulados (lo mismo que el botón «Cargar datos demo»)
npm run build       # compila la interfaz
npm start           # http://localhost:3001  (API + interfaz)
```

Modo desarrollo con recarga (interfaz en 5173, API en 3001): `npm run dev`.

### Con Docker Hub (sin compilar; para compañeros)

```bash
docker compose -f docker-compose.hub.yml up      # http://localhost:3001
```

Descarga la imagen publicada [`juano2202/utd-app`](https://hub.docker.com/r/juano2202/utd-app) (app + base de datos, con el ejemplo de AutoSolución al primer arranque), el Ollama oficial y el modelo `qwen2.5:3b`. Para empezar en blanco: `SEED_DEMO=false docker compose -f docker-compose.hub.yml up`.

### Con Docker (construyendo desde el código)

```bash
docker compose up --build        # http://localhost:3001
```

Levanta tres servicios: `app` (interfaz + API), `ollama` (IA local) y `modelo` (descarga `qwen2.5:3b` una sola vez, ≈ 1,9 GB, y termina). Los datos quedan en el volumen `utd-data` (la «base de datos» es un archivo JSON, no un servicio aparte). Datos de demostración: `docker compose exec app node scripts/seed.mjs`; borrarlos: `docker compose exec app node scripts/reset.mjs`. Solo la app, sin IA: `docker build -t utd . && docker run -p 3001:3001 -v utd-data:/app/data utd`.

### Activar la IA (opcional)

```bash
ollama serve
ollama pull qwen2.5:3b
```

Sin Ollama, la aplicación **no falla**: genera el borrador con plantillas basadas en datos y lo marca como *Plantilla* (no como IA). Variables en `.env.example` (`OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_MS`); no hay claves ni credenciales.

### Pruebas

```bash
npm test            # 24 pruebas: métricas, API, IA simulada, revisión y exportación
```

## Flujo de demostración (defensa)

1. **Evaluaciones → Nueva evaluación**: plan, objetivo y criterios de éxito.
2. Pestañas **Tareas** y **Participantes** (solo códigos, con consentimiento).
3. **Registro**: éxito, tiempo, errores y satisfacción por participante y tarea. **SUS**: cuestionario con puntaje automático.
4. **Hallazgos**: heurística de Nielsen, severidad 0–4, participantes afectados.
5. **Resultados** (menú «3 · Resultados»): indicadores, gráficos y filtros por evaluación y tarea.
6. **Backlog con IA**: generar borrador → aceptar, editar o descartar → descargar `.md` y PDF.
7. **Comparar** y **Trazabilidad**: inicial frente a final, y hallazgo → historia → mejora → validación.

## Analizar una página y proponer una interfaz mejorada

1. **Analizar página** (menú superior): pega una URL pública o el HTML de la página. La app la revisa y crea sola la evaluación con tareas, hallazgos (con evidencia), lista WCAG 2.2, esfuerzo y mejora por hallazgo.
2. Pestaña **Auditoría y propuesta**: cinco matrices (Nielsen × severidad, tareas × resultados, WCAG, Gestalt, impacto × esfuerzo), **Editar auditoría** para completar lo que no se mide solo (contraste, teclado, Gestalt) y **Generar interfaz** con IA local; cada cambio cita el hallazgo que lo origina y, sin IA, se usa una plantilla.
3. **Backlog con IA** convierte esos hallazgos en historias de usuario, tareas y criterios de aceptación.

Modos de análisis:
- **Desde una dirección (URL):** páginas públicas. Marca *Renderizar con navegador* para ejecutar el JavaScript (SPA) y medir contraste y tamaño de controles, y *Permitir dirección local* para `localhost` o redes privadas.
- **Con inicio de sesión (navegador):** *Abrir navegador* muestra una ventana de Chrome; **inicias sesión tú** (la app no escribe ni guarda contraseñas, y la sesión vive solo mientras la ventana está abierta). *Capturar pantallas* despliega el menú, recorre los enlaces del mismo sitio (solo navegación, sin pulsar botones ni enviar formularios) y analiza cada pantalla en **una sola evaluación**. Los datos de las tablas se reemplazan por «[dato]» antes de analizar.
- **Pegar HTML:** respaldo (`copy(document.documentElement.outerHTML)` en la consola).

**Añadir a una evaluación existente:** en *Destino del análisis* elige una evaluación y cada pantalla nueva se suma a ella; los hallazgos repetidos se agrupan con la evidencia de cada pantalla y en la lista WCAG «no cumple» nunca se pierde.

Seguridad: la renderización, las direcciones locales y la ventana de navegador solo se aceptan desde el mismo equipo (conexión desde localhost). En un servidor remoto o Docker se rechazan (403) salvo `ALLOW_PRIVATE_URLS=true`. Requiere Google Chrome o Microsoft Edge instalado (se usa `playwright-core`, sin descargar otro navegador).

Límites: sin navegador el análisis es estático. El recorrido con teclado y los principios de Gestalt quedan «no verificados» para la revisión manual. Es una evaluación de expertos: no inventa participantes ni métricas.

`npm run seed:autosolucion` carga además el ejemplo real del login de AutoSolución (medido con el navegador, sin credenciales).

## Estructura del repositorio

```
client/        Interfaz React + Vite (responsive, accesible)
server/        API Express, persistencia JSON, módulo de IA y exportadores
shared/        Fórmulas de métricas (SUS, éxito, mediana) usadas por cliente y servidor
tests/         Pruebas técnicas (node --test)
docs/          Diagnóstico, requisitos, UX, arquitectura, heurísticas/WCAG, prototipo
evaluation/    Protocolo, consentimiento, SUS, plantillas de sesión y comparativa
ai/            Integración de IA: justificación, prompts y ejemplos de exportación
scrum/         Product Backlog, Sprint Backlogs, revisiones y retrospectivas
evidence/      Trazabilidad, lista de comprobación e informe técnico final
design-system/ Tokens y reglas de diseño
```

## Arquitectura en una línea

`React (Vite)` ⇄ `API REST Express` ⇄ `data/db.json` (escritura atómica) · `server/ai.js` → `Ollama (local)` · `server/exporters.js` → `.md` / `PDF (pdfkit)`. Detalle en [`docs/07-arquitectura.md`](docs/07-arquitectura.md).

## Privacidad y seguridad

Participantes solo por código; el servidor rechaza correos en perfiles y hallazgos; el consentimiento es obligatorio para registrar a una persona. La IA corre en local: ningún dato sale del equipo. Sin claves en el repositorio.
