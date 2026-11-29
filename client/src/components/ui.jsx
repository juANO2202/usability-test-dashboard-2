import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';

/* Íconos SVG (sin emoji). Decorativos: aria-hidden. */
const P = {
  check: 'M5 13l4 4L19 7', x: 'M6 6l12 12M18 6L6 18', alert: 'M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  info: 'M12 8h.01M11 12h1v5h1M12 22a10 10 0 100-20 10 10 0 000 20z', download: 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14', plus: 'M12 5v14M5 12h14',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z', menu: 'M4 7h16M4 12h16M4 17h16', edit: 'M4 20h4L19 9l-4-4L4 16v4z', trash: 'M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  refresh: 'M20 12a8 8 0 11-2.3-5.7M20 4v5h-5', circle: 'M12 21a9 9 0 100-18 9 9 0 000 18z', diamond: 'M12 3l9 9-9 9-9-9z', square: 'M5 5h14v14H5z', tri: 'M12 4l9 16H3z', dot: 'M12 15a3 3 0 100-6 3 3 0 000 6z',
};
export const Icon = ({ name, ...p }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...p}><path d={P[name]} /></svg>
);

export const Button = ({ variant = '', size = '', icon, children, loading, ...p }) => (
  <button type="button" className={`btn ${variant} ${size}`} aria-busy={loading || undefined} disabled={loading || p.disabled} {...p}>
    {loading ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} />}{children}
  </button>
);

export const DemoBadge = () => <span className="badge demo" title="Datos ficticios de demostración">DEMO</span>;

/* Severidad de Nielsen: texto + forma distinta (no depende solo del color). */
const SEV = { 0: ['neutral', 'dot'], 1: ['neutral', 'circle'], 2: ['ok', 'square'], 3: ['warn', 'diamond'], 4: ['bad', 'tri'] };
const SEV_L = ['0 · No es problema', '1 · Cosmético', '2 · Menor', '3 · Mayor', '4 · Catastrófico'];
export const SeverityBadge = ({ level }) => {
  const [tone, icon] = SEV[level] ?? SEV[0];
  return <span className={`badge ${tone}`}><Icon name={icon} />{SEV_L[level] ?? level}</span>;
};
export const PriorityBadge = ({ level }) => <span className={`badge ${level === 'Alta' ? 'bad' : level === 'Media' ? 'warn' : 'neutral'}`}>{level}</span>;
export const StatusBadge = ({ status }) => {
  const tone = { validado: 'good', corregido: 'ok', 'en progreso': 'warn', abierto: 'neutral', aceptado: 'good', descartado: 'neutral', pendiente: 'warn' }[status] || 'neutral';
  return <span className={`badge ${tone}`}>{status}</span>;
};

export function Field({ label, error, help, children, full }) {
  const id = useId();
  const child = children({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': [error && `${id}-e`, help && `${id}-h`].filter(Boolean).join(' ') || undefined });
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {child}
      {help && <span className="help" id={`${id}-h`}>{help}</span>}
      {error && <span className="err" id={`${id}-e`} role="alert"><Icon name="alert" width="16" height="16" />{error}</span>}
    </div>
  );
}

export const Notice = ({ tone = 'info', children, className = '', ...p }) => (
  <div className={`notice ${tone} ${className}`} role={tone === 'bad' ? 'alert' : 'note'} {...p}><Icon name={tone === 'bad' || tone === 'warn' ? 'alert' : 'info'} /><div>{children}</div></div>
);

export const Empty = ({ title, children, action }) => (
  <div className="empty reveal"><h2>{title}</h2><p>{children}</p>{action}</div>
);
export const ErrorState = ({ error, onRetry }) => (
  <div className="notice bad" role="alert"><Icon name="alert" /><div><strong>No se pudieron cargar los datos.</strong><p>{error?.message || 'Error desconocido.'}</p>{onRetry && <Button size="sm" icon="refresh" onClick={onRetry} style={{ marginTop: 8 }}>Reintentar</Button>}</div></div>
);
export const Loading = ({ label = 'Cargando…' }) => (
  <div role="status" aria-live="polite"><span className="sr-only">{label}</span><div className="skeleton" /><div className="skeleton" style={{ marginTop: 12, minHeight: 160 }} /></div>
);

/* Toasts con región aria-live. */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, tone = 'ok') => {
    const id = Math.random();
    setItems((l) => [...l, { id, message, tone }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite" aria-atomic="false">
        {items.map((t) => <div key={t.id} className={`toast ${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'}><Icon name={t.tone === 'error' ? 'alert' : 'check'} width="18" height="18" /><span>{t.message}</span></div>)}
      </div>
    </ToastCtx.Provider>
  );
}

/* Diálogo de confirmación accesible (usa <dialog>: foco atrapado y Esc cierran). */
export function ConfirmDialog({ open, title, children, confirmLabel = 'Confirmar', danger, onConfirm, onCancel }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onCancel(); }} aria-labelledby="dlg-t">
      <h2 id="dlg-t">{title}</h2>
      <div style={{ margin: '12px 0 20px' }} className="muted">{children}</div>
      <div className="actions" style={{ justifyContent: 'flex-end' }}>
        <Button onClick={onCancel}>Cancelar</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </dialog>
  );
}

export const fmt = (n, unit = '', dash = '—') => (n == null ? dash : `${String(n).replace('.', ',')}${unit ? ' ' + unit : ''}`);
export const fmtTime = (s) => (s == null ? '—' : s >= 120 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${String(s).replace('.', ',')} s`);
