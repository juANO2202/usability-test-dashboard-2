# Protocolo de evaluación de usabilidad

## 1. Objetivos

1. Medir éxito, tiempo, errores y satisfacción (SUS) de la **versión inicial**.
2. Repetir con las mismas tareas sobre la **versión final** y comparar.

## 2. Participantes

- Mínimo 5 por versión (idealmente 8). Perfil: estudiantes o docentes que no hayan participado en el desarrollo.
- Registro **anónimo**: código P01, P02… sin nombres ni correos. Consentimiento firmado (ver `consentimiento.md`).
- Anotar: perfil y experiencia (baja/media/alta).

## 3. Materiales

Computador con el aplicativo, cronómetro, hoja de sesión (`plantilla-sesion.md`), cuestionario SUS (`cuestionario-sus.md`), grabación de pantalla solo si el participante lo autoriza.

## 4. Tareas (idénticas en ambas versiones)

| Código | Tarea | Criterio de éxito |
|---|---|---|
| T1 | Crear una nueva evaluación de usabilidad | Aparece en la lista sin ayuda |
| T2 | Registrar el resultado de un participante en una tarea | El registro queda guardado y visible |
| T3 | Encontrar la tarea con menor tasa de éxito | Nombra la tarea correcta |
| T4 | Filtrar el dashboard por una sola tarea | Las métricas corresponden a esa tarea |
| T5 | Exportar el reporte (backlog) en un archivo | El archivo se descarga |
| T6 | Identificar el hallazgo de mayor severidad | Indica el hallazgo con severidad 4 |

> Estas tareas son las del escenario DEMO. Si el equipo cambia alguna, debe cambiarla en **ambas** versiones.

## 5. Definiciones constantes de medición

- **Éxito:** completa la tarea **sin ayuda del moderador**. Tasa = completadas / intentadas × 100.
- **Tiempo:** desde que lee la tarea hasta que declara terminar o se alcanza el límite de 5 min. Se reporta la **mediana**.
- **Error:** acción incorrecta o desvío que obliga a retroceder. Se cuenta por intento.
- **Satisfacción por tarea:** 1 (muy difícil) a 5 (muy fácil).
- **SUS:** 10 ítems, 1–5. Impares: respuesta − 1; pares: 5 − respuesta; suma × 2,5 → 0–100 (no es porcentaje).

## 6. Procedimiento (≈ 30 min)

1. Bienvenida y consentimiento (3 min). 2. Pre-cuestionario de perfil (2 min). 3. Seis tareas con pensamiento en voz alta (20 min). 4. SUS (3 min). 5. Preguntas finales y cierre (2 min).

**Reglas del moderador:** leer el enunciado tal cual; no explicar la interfaz; si el participante se bloquea 2 min, anotar «sin éxito» y seguir; no corregir ni sugerir.

## 7. Pilotaje

Probar el protocolo con 1 persona antes de la sesión real; corregir enunciados ambiguos y tiempos. El piloto **no** entra en los resultados.

## 8. Registro

Cada sesión se captura en la aplicación (pestañas Registro y SUS). Las observaciones y citas van en el campo de observaciones y se convierten en hallazgos con heurística y severidad.

## 9. Comparación y límites

Comparar con condiciones equivalentes (mismas tareas, mismo guion). Informar tamaño de muestra, diferencias de condiciones y limitaciones. Con menos de 5 participantes los resultados son indicativos. No atribuir una mejora que no tenga hallazgo, corrección y validación asociados.
