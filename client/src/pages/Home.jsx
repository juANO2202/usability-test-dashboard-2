import { Link } from 'react-router-dom';
import { useEvaluations } from '../api.js';
import { Loading, Notice } from '../components/ui.jsx';

// Pasos de cada camino. «to» es la pantalla donde se hace el paso.
const PATH_A = [
  ['Analizar la página', 'Pega la dirección de la página (o usa «Con inicio de sesión» si exige contraseña). La app crea sola la evaluación con tareas y hallazgos.', '/analizar', 'Ir a Analizar página'],
  ['Revisar la auditoría', 'Abre la evaluación creada → pestaña «Auditoría y propuesta». Ahí están las 5 matrices; completa lo que quedó «no verificado».', '/evaluaciones', 'Ver mis evaluaciones'],
  ['Generar la interfaz mejorada', 'En la misma pestaña, pulsa «Generar interfaz»: la IA propone una pantalla corregida según los hallazgos.', '/evaluaciones', 'Ver mis evaluaciones'],
  ['Crear el backlog', 'Convierte los hallazgos en historias de usuario y tareas; tú aceptas o descartas.', '/backlog', 'Ir al Backlog con IA'],
];
const PATH_B = [
  ['Crear la evaluación', 'Define objetivo, alcance y criterio de éxito.', '/evaluaciones?nueva=1', 'Nueva evaluación'],
  ['Definir tareas y participantes', 'Dentro de la evaluación: pestañas «Tareas» y «Participantes» (solo códigos P01, P02…).', '/evaluaciones', 'Abrir una evaluación'],
  ['Registrar las sesiones', 'Pestañas «Registro» (éxito, tiempo, errores) y «SUS» (cuestionario).', '/evaluaciones', 'Abrir una evaluación'],
  ['Anotar los hallazgos', 'Pestaña «Hallazgos»: cada problema con evidencia, heurística y severidad.', '/evaluaciones', 'Abrir una evaluación'],
  ['Ver los resultados', 'El panel muestra éxito, tiempos, errores y SUS.', '/resultados', 'Ir a Resultados'],
  ['Crear el backlog', 'La IA propone historias y tareas desde los hallazgos; tú decides.', '/backlog', 'Ir al Backlog con IA'],
  ['Comparar y comprobar', 'Tras aplicar mejoras, repite la prueba y compara; la trazabilidad une hallazgo → mejora → validación.', '/comparar', 'Ir a Comparar'],
];

function nextStep(list) {
  if (!list.length) return { text: 'Aún no tienes evaluaciones. Empieza analizando una página (camino A) o creando una evaluación (camino B).', to: '/analizar', label: 'Analizar una página' };
  const e = list[list.length - 1];
  const ev = `/evaluaciones/${e.id}`;
  if (!e.counts.tasks) return { text: `«${e.name}» no tiene tareas todavía.`, to: `${ev}/tareas`, label: 'Agregar tareas' };
  if (!e.counts.findings && !e.counts.participants) return { text: `«${e.name}» aún no tiene participantes ni hallazgos.`, to: `${ev}/participantes`, label: 'Registrar participantes' };
  if (!e.counts.findings) return { text: `«${e.name}» tiene sesiones pero ningún hallazgo.`, to: `${ev}/hallazgos`, label: 'Anotar hallazgos' };
  if (!e.hasBacklog) return { text: `«${e.name}» ya tiene hallazgos: el siguiente paso es el backlog.`, to: `/backlog?e=${e.id}`, label: 'Generar backlog con IA' };
  return { text: `«${e.name}» ya tiene backlog. Revisa los resultados o compara con una versión final.`, to: `/resultados?e=${e.id}`, label: 'Ver resultados' };
}

const Steps = ({ steps }) => (
  <ol style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'grid', gap: 12 }}>
    {steps.map(([title, text, to, label], i) => (
      <li key={title} style={{ display: 'grid', gridTemplateColumns: '36px 1fr', gap: 12, alignItems: 'start' }}>
        <span className="badge neutral" style={{ justifyContent: 'center', fontWeight: 700 }} aria-hidden="true">{i + 1}</span>
        <div><strong>{title}</strong><div className="muted small" style={{ margin: '2px 0 6px' }}>{text}</div><Link className="btn sm" to={to}>{label}</Link></div>
      </li>
    ))}
  </ol>
);

export default function Home() {
  const list = useEvaluations();
  const next = list.data ? nextStep(list.data) : null;
  return (
    <div className="stack">
      <header>
        <h1>¿Por dónde empiezo?</h1>
        <p className="muted">Elige un camino y sigue los pasos en orden. Los números del menú superior (1 → 5) siguen el mismo orden.</p>
      </header>

      {list.loading ? <Loading /> : next && (
        <Notice tone="info"><div className="row spread"><span><strong>Tu siguiente paso:</strong> {next.text}</span><Link className="btn primary sm" to={next.to}>{next.label}</Link></div></Notice>
      )}

      <div className="grid two">
        <section className="card" aria-labelledby="ca">
          <h2 id="ca">Camino A · Evaluar una página que ya existe</h2>
          <p className="muted">Rápido y sin participantes: la app revisa la página por ti (evaluación de expertos).</p>
          <Steps steps={PATH_A} />
        </section>
        <section className="card" aria-labelledby="cb">
          <h2 id="cb">Camino B · Probar con usuarios reales</h2>
          <p className="muted">Más completo: mide éxito, tiempo, errores y SUS con personas.</p>
          <Steps steps={PATH_B} />
        </section>
      </div>
    </div>
  );
}
