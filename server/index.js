import { createApp } from './app.js';
import { load } from './db.js';
import { AI_CONFIG } from './ai.js';
import { seedDemo } from './seed-data.js';

try { process.loadEnvFile?.('.env'); } catch { /* .env es opcional */ }
const PORT = Number(process.env.PORT) || 3001;
// SEED_DEMO=true carga datos de demostración (marcados DEMO) solo si la base está vacía.
if (process.env.SEED_DEMO === 'true' && load().evaluations.length === 0) console.log('[seed]', seedDemo().message ?? 'datos DEMO cargados');
else load();
createApp().listen(PORT, () => {
  const ai = AI_CONFIG();
  console.log(`Usability Test Dashboard 2.0 -> http://localhost:${PORT}  (IA: ${ai.model} @ ${ai.url})`);
});
