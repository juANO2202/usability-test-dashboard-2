import { useEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes, useLocation, Navigate } from 'react-router-dom';
import { ToastProvider, Button } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Evaluations from './pages/Evaluations.jsx';
import EvaluationDetail from './pages/EvaluationDetail.jsx';
import Analyze from './pages/Analyze.jsx';
import Backlog from './pages/Backlog.jsx';
import Compare from './pages/Compare.jsx';
import Traceability from './pages/Traceability.jsx';

// El orden y la numeración siguen el flujo de trabajo (ver la pantalla de inicio).
const LINKS = [
  ['/', 'Inicio', true],
  ['/analizar', '1 · Analizar página'],
  ['/evaluaciones', '2 · Evaluaciones'],
  ['/resultados', '3 · Resultados'],
  ['/backlog', '4 · Backlog con IA'],
  ['/comparar', '5 · Comparar'],
  ['/trazabilidad', 'Trazabilidad'],
];
const TITLES = { '/': 'Inicio', '/resultados': 'Resultados', '/evaluaciones': 'Evaluaciones', '/analizar': 'Analizar página', '/backlog': 'Backlog con IA', '/comparar': 'Comparar versiones', '/trazabilidad': 'Trazabilidad' };

export default function App() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const main = useRef(null);

  // Al navegar: título del documento, foco al contenido (lectores de pantalla) y cierre del menú móvil.
  useEffect(() => {
    const base = '/' + (loc.pathname.split('/')[1] || '');
    document.title = `${TITLES[base] || 'Usability Test Dashboard'} · Usability Test Dashboard 2.0`;
    setOpen(false);
    main.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  return (
    <ToastProvider>
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <header className="topbar">
        <NavLink to="/" className="brand" aria-label="Usability Test Dashboard 2.0, inicio">Usability Test <span>Dashboard 2.0</span></NavLink>
        <Button className="menu-btn" variant="ghost" icon="menu" aria-expanded={open} aria-controls="nav-principal" onClick={() => setOpen((o) => !o)}>Menú</Button>
        <nav id="nav-principal" className={`nav ${open ? 'open' : ''}`} aria-label="Principal">
          {LINKS.map(([to, label, end]) => <NavLink key={to} to={to} end={end}>{label}</NavLink>)}
        </nav>
      </header>
      <main id="contenido" tabIndex={-1} ref={main} style={{ outline: 'none' }}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/resultados" element={<Dashboard />} />
          <Route path="/analizar" element={<Analyze />} />
          <Route path="/evaluaciones" element={<Evaluations />} />
          <Route path="/evaluaciones/:id/*" element={<EvaluationDetail />} />
          <Route path="/backlog" element={<Backlog />} />
          <Route path="/comparar" element={<Compare />} />
          <Route path="/trazabilidad" element={<Traceability />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </ToastProvider>
  );
}
