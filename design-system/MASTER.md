# Design System · Usability Test Dashboard 2.0

Derivado de la búsqueda *ui-ux-pro-max* («usability testing analytics dashboard», estilo **Data-Dense Dashboard**) y ajustado a la preferencia del equipo: minimalista, sin logotipo, blanco/grises con un acento verde oscuro.

## Tokens (`client/src/styles.css`)

| Token | Valor | Uso |
|---|---|---|
| `--bg` | #f6f6f4 | Fondo |
| `--surface` | #ffffff | Tarjetas |
| `--ink` | #111312 | Texto (18,9:1 sobre blanco) |
| `--muted` | #566058 | Texto secundario (7,1:1) |
| `--accent` | #163a2c | Acción primaria, selección (12,4:1) |
| `--line` / `--line-strong` | #dcdedb / #b9bdb8 | Bordes |
| `--bad` / `--warn` / `--ok` / `--info` | #9b1c1c / #8a4b00 / #1d5c3a / #274b7a | Semántica con texto |
| `--radius` | 12 px | Tarjetas |
| Espaciado | 4·8·12·16·24·32·48 | Ritmo |

## Reglas

1. Objetivo táctil ≥ 44 px. 2. Foco visible 3 px en todos los controles. 3. Nunca solo color: añadir texto o forma. 4. Todo gráfico: título, unidades, valores y tabla alternativa. 5. Etiqueta visible en cada campo; error bajo el campo con `role=alert`. 6. Movimiento breve y anulable. 7. Sin emoji como íconos: SVG con `aria-hidden`. 8. Datos de demostración siempre con insignia **DEMO**.

## Anti-patrones evitados

Placeholder como única etiqueta · errores solo arriba · íconos sin texto · hover como única señal · gris sobre gris · scroll horizontal de página.
