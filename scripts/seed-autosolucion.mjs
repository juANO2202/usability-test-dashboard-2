// Carga (o recarga desde cero) el ejemplo de AutoSolución. ATENCIÓN: con --replace borra los resultados ya registrados.
// Uso: npm run seed:autosolucion            (no hace nada si ya existe)
//      npm run seed:autosolucion -- --replace
// Con el servidor apagado: si está encendido, su memoria pisa el archivo al guardar.
import { seedAutosolucion } from '../server/seed-autosolucion.js';
console.log(seedAutosolucion({ replace: process.argv.includes('--replace') }));
