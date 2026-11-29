import { createApp } from './app.js';
import { load } from './db.js';
import { AI_CONFIG } from './ai.js';

try { process.loadEnvFile?.('.env'); } catch { /* .env es opcional */ }
const PORT = Number(process.env.PORT) || 3001;
load();
createApp().listen(PORT, () => {
  const ai = AI_CONFIG();
  console.log(`Usability Test Dashboard 2.0 -> http://localhost:${PORT}  (IA: ${ai.model} @ ${ai.url})`);
});
