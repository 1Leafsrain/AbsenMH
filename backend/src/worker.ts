// The second process of the backend: it sends the guardian messages that taps have queued. Run exactly one.
import { Db } from './database/db.js';
import { dispatchPending, SimulatedWhatsAppSender } from './modules/guardian-messages.js';

const INTERVAL_MS = 5_000;

const db = new Db();
const sender = new SimulatedWhatsAppSender();
let running = true;
let timer: NodeJS.Timeout | undefined;

async function tick() {
  try {
    const sent = await dispatchPending(db, sender);
    if (sent) console.log(`${new Date().toISOString()} ${sent} pesan wali diproses`);
  } catch (error) {
    console.error('Antrean pesan wali gagal diproses:', error instanceof Error ? error.message : error);
  }
  if (running) timer = setTimeout(tick, INTERVAL_MS);
}

async function stop() {
  running = false;
  clearTimeout(timer);
  await db.onModuleDestroy();
  process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
console.log('Worker pesan wali berjalan. Pengirim: simulasi (belum ada penyedia WhatsApp).');
await tick();
