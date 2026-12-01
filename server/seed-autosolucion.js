// Ejemplo precargado para la prueba de usabilidad del login de AutoSolución
// (https://autosolucion-mecanica-a8194d62bbbf.herokuapp.com/login). Es lo que carga el botón «Cargar datos demo».
//  - plan, 4 tareas y 5 participantes (solo códigos P01–P05) listos para registrar en vivo;
//  - hallazgos REALES medidos sobre la pantalla (2026-11-30), lista WCAG y Gestalt.
// NO inventa resultados ni SUS: esos se registran durante la prueba. El consentimiento queda «pendiente»
// (consent: false) hasta que cada estudiante lo firme. No guarda credenciales.
// La evaluación lleva preloaded: true (no isDemo): no se marca como ficticia, pero se quita con «Quitar datos demo».
import { load, save, uid, now } from './db.js';

export const AUTOSOLUCION_NAME = 'AutoSolución — Inicio de sesión (prueba de usabilidad)';
const OLD_NAMES = [AUTOSOLUCION_NAME, 'AutoSolución — Inicio de sesión (evaluación heurística)'];
const NAME = AUTOSOLUCION_NAME;

/** Crea la evaluación. Si ya existe no hace nada (para no pisar resultados registrados), salvo replace: true. */
export function seedAutosolucion({ replace = false } = {}) {
  const db = load();
  const existing = db.evaluations.filter((e) => OLD_NAMES.includes(e.name));
  if (existing.length && !replace) return { created: false, message: 'El ejemplo de AutoSolución ya está cargado.' };
  for (const old of existing) {
    db.evaluations = db.evaluations.filter((e) => e.id !== old.id);
    for (const k of ['tasks', 'participants', 'results', 'sus', 'findings', 'backlogs', 'audits', 'prototypes']) db[k] = db[k].filter((x) => x.evaluationId !== old.id);
  }
const ev = {
  id: uid('ev'), name: NAME, version: 'inicial', status: 'planificada', isDemo: false, preloaded: true, createdAt: now(),
  objective: 'Evaluar la usabilidad y accesibilidad de la pantalla de inicio de sesión del sistema del taller AutoSolución y proponer mejoras priorizadas.',
  scope: 'Pantalla de inicio de sesión (/login) del sistema del taller AutoSolución. Prueba moderada con 5 estudiantes; las pantallas internas se pueden agregar desde «Analizar página».',
  successCriteria: 'Un usuario nuevo inicia sesión o recupera el acceso en menos de 30 segundos y sin errores.',
  method: 'Prueba moderada con pensamiento en voz alta (5 participantes, un equipo, una sesión de unos 10 minutos), más evaluación heurística de expertos (Nielsen), lista WCAG 2.2, Gestalt y matriz impacto × esfuerzo.',
  baselineId: null,
};
db.evaluations.push(ev);

const T = (code, title, description, successCriteria, targetSeconds) => ({ id: uid('ta'), evaluationId: ev.id, code, title, description, successCriteria, targetSeconds });
const tasks = [
  T('T1', 'Iniciar sesión con credenciales válidas', 'Ingresar correo y contraseña y llegar al sistema.', 'Accede al panel sin errores ni ayuda.', 30),
  T('T2', 'Recuperar el acceso tras olvidar la contraseña', 'Encontrar cómo restablecer la contraseña desde el login.', 'Encuentra la opción de recuperación en menos de 20 s.', 20),
  T('T3', 'Solicitar una cuenta nueva o ayuda', 'Descubrir cómo obtener acceso si no se tiene cuenta.', 'Identifica a quién o dónde pedir acceso.', 30),
  T('T4', 'Instalar la aplicación en el equipo', 'Usar el botón de instalación sin confundirlo con el inicio de sesión.', 'Abre el diálogo de instalación sin iniciar sesión por error.', 20),
];
db.tasks.push(...tasks);

// Participantes: solo códigos y perfil general (sin nombres). Consentimiento pendiente hasta que lo firmen.
const PROFILES = [['Estudiante de Software, 5.º semestre', 'Alta'], ['Estudiante de Software, 5.º semestre', 'Media'], ['Estudiante de Software, 5.º semestre', 'Media'], ['Estudiante de Software, 5.º semestre', 'Baja'], ['Estudiante de Software, 5.º semestre', 'Baja']];
db.participants.push(...PROFILES.map(([profile, experience], i) => ({
  id: uid('pa'), evaluationId: ev.id, code: `P${String(i + 1).padStart(2, '0')}`, profile, experience, consent: false,
  notes: 'Consentimiento informado pendiente de firma el día de la prueba.', createdAt: now(),
})));
const tid = (c) => tasks.find((t) => t.code === c).id;

const F = (n, key, title, description, evidence, heuristic, severity, task) => ({
  id: uid('fi'), evaluationId: ev.id, code: `H-${String(n).padStart(2, '0')}`, key, title, description, evidence,
  taskId: tid(task), heuristic, severity, participantIds: [], status: 'abierto', improvement: '', reference: '', validation: null, createdAt: now(),
});
db.findings.push(
  F(1, 'sin-recuperacion', 'No existe recuperación de contraseña ni ningún enlace', 'La pantalla no ofrece «¿Olvidaste tu contraseña?» ni otra salida; la página no contiene ningún enlace.', 'Inspección del DOM: 0 elementos <a> en /login.', 'H3 Control y libertad del usuario', 3, 'T2'),
  F(2, 'sin-ayuda-cuenta', 'Sin ayuda para quien no tiene cuenta', 'No se indica cómo obtener una cuenta ni a quién contactar; el usuario sin acceso no tiene siguiente paso.', 'Captura de /login: solo formulario y botón «Instalar aplicación».', 'H10 Ayuda y documentación', 2, 'T3'),
  F(3, 'boton-compite', 'El botón «Instalar aplicación» compite con la acción principal', 'Ambos botones usan el mismo azul sólido (rgb 23,90,145) y contraste 7,22:1; la acción secundaria tiene el mismo peso visual que «Iniciar sesión».', 'Estilos calculados: fondo rgb(23,90,145) en los dos botones.', 'H8 Diseño estético y minimalista', 2, 'T4'),
  F(4, 'contraste', 'Placeholders con contraste insuficiente', 'El texto de ejemplo de los campos tiene contraste 3,76:1, menor al mínimo 4,5:1 de WCAG 1.4.3.', 'Contraste calculado del placeholder sobre blanco: 3,76:1.', 'H4 Consistencia y estándares', 2, 'T1'),
  F(5, 'sin-recordar', 'No hay opción de mantener la sesión iniciada', 'No se ofrece «Mantener sesión» ni acceso rápido para usuarios frecuentes del taller.', 'Captura de /login: sin casilla ni opción equivalente.', 'H7 Flexibilidad y eficiencia de uso', 1, 'T1'),
);

const W = (criterion, level, status, note) => ({ criterion, level, status, note });
const G = (principle, status, note) => ({ principle, status, note });
db.audits = db.audits.filter((a) => a.evaluationId !== ev.id);
db.audits.push({
  evaluationId: ev.id, updatedAt: now(), screens: ['/login'],
  wcag: [
    W('1.1.1 Contenido no textual', 'A', 'cumple', 'El logo tiene texto alternativo «Logo de Autotronica Diego Acosta».'),
    W('1.3.1 Información y relaciones', 'A', 'cumple', 'Cada campo tiene su etiqueta visible asociada.'),
    W('1.4.3 Contraste mínimo', 'AA', 'no cumple', 'Placeholders 3,76:1 (mínimo 4,5:1). Texto de botones 7,22:1 y etiquetas correctos.'),
    W('1.4.10 Reflujo', 'AA', 'cumple', 'Meta viewport responsive; la tarjeta se adapta al ancho.'),
    W('2.1.1 Teclado', 'A', 'no verificado', 'Falta probar el recorrido completo con Tab y Enter.'),
    W('2.5.8 Tamaño del objetivo (mínimo)', 'AA', 'cumple', 'El botón más pequeño mide 38 × 38 px (mínimo 24 px).'),
    W('3.1.1 Idioma de la página', 'A', 'cumple', 'html lang="es".'),
    W('3.3.1 Identificación de errores', 'A', 'cumple', 'Con el formulario vacío muestra «Ingresa tu correo electrónico.» y «Ingresa tu contraseña.» junto a cada campo.'),
    W('3.3.2 Etiquetas o instrucciones', 'A', 'cumple', 'Etiquetas visibles; sin instrucciones de formato.'),
    W('3.3.8 Autenticación accesible', 'AA', 'cumple', 'autocomplete="username" y "current-password"; botón para mostrar la contraseña.'),
    W('4.1.3 Mensajes de estado', 'AA', 'cumple', 'Existe una región aria-live="polite".'),
  ],
  gestalt: [
    G('Proximidad', 'cumple', 'Etiqueta, campo y mensaje de error forman grupos claros.'),
    G('Similitud', 'no cumple', 'Dos botones azules idénticos mezclan una acción primaria y una secundaria.'),
    G('Figura–fondo', 'cumple', 'La tarjeta blanca se separa del fondo gris con sombra.'),
    G('Continuidad / alineación', 'cumple', 'Todo el contenido sigue una sola columna alineada.'),
    G('Jerarquía visual', 'cumple', 'El título «Iniciar sesión» y el botón principal destacan correctamente.'),
  ],
  actions: {
    'H-01': { effort: 'Bajo', proposal: 'Agregar el enlace «¿Olvidaste tu contraseña?» bajo el campo de contraseña.' },
    'H-02': { effort: 'Bajo', proposal: 'Añadir un texto «¿No tienes cuenta? Solicítala en el taller» con un contacto.' },
    'H-03': { effort: 'Bajo', proposal: 'Pasar «Instalar aplicación» a botón secundario (contorno) y separarlo del formulario.' },
    'H-04': { effort: 'Bajo', proposal: 'Oscurecer el color del placeholder a un contraste mínimo de 4,5:1.' },
    'H-05': { effort: 'Medio', proposal: 'Agregar la casilla «Mantener sesión iniciada» con una sesión de duración limitada.' },
  },
});
  save();
  return { created: true, evaluationId: ev.id, evaluations: [ev.id], tasks: tasks.length, participants: PROFILES.length };
}
