// Los enlaces del menú de una propuesta de interfaz no navegan (evitan el error de abrir «#» dentro del marco aislado):
// avisan a la página que la muestra, que cambia a la propuesta de esa pantalla. Los enlaces internos (#main) siguen funcionando.
// Se usa en el servidor (al guardar) y en la interfaz (al mostrar), para que también funcionen las propuestas generadas antes.
export const NAV_SCRIPT = `document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;var id=a.getAttribute('href').slice(1);if(id&&document.getElementById(id))return;e.preventDefault();var t=(a.textContent||'').trim();if(t&&window.parent!==window)parent.postMessage({utd:'nav',label:t},'*');});`;

export function withNavScript(html) {
  if (html.includes("utd:'nav'")) return html;
  const tag = `<script>${NAV_SCRIPT}</script>`;
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${tag}</body>`) : html + tag;
}
