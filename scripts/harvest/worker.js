// Daily harvester daemon. Separate process: never blocks the web server.
import 'dotenv/config';
import cron from 'node-cron';
import { runHarvest } from './run.js';

const expr = process.env.HARVEST_CRON || '0 3 * * *';
console.log(`harvester scheduled: ${expr}`);
cron.schedule(expr, () => runHarvest().catch((e) => console.error('harvest failed', e)));
if (process.env.HARVEST_ON_START !== '0') runHarvest().catch((e) => console.error('harvest failed', e));
