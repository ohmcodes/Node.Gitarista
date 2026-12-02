// Tiny entry point. Everything real lives in /routes, /functions, /libs.
import 'dotenv/config';
import https from 'node:https';
import { createApp } from './libs/app.js';
import { devCert, lanIps } from './libs/https.js';

const port = Number(process.env.PORT) || 3020;
const app = createApp();
app.listen(port, () => console.log(`Node.Gitarista on http://localhost:${port}`));

// Dev/LAN HTTPS so tablets and phones can use the microphone (secure context). Off in production (the reverse proxy does TLS).
if (process.env.HTTPS !== '0' && process.env.NODE_ENV !== 'production') {
  const sport = Number(process.env.HTTPS_PORT) || port + 1;
  devCert().then((c) => {
    https.createServer({ key: c.key, cert: c.cert }, app).listen(sport, () => {
      console.log(`HTTPS (self-signed) on https://localhost:${sport}`);
      for (const ip of lanIps()) console.log(`  Tablet/phone mic: https://${ip}:${sport}  (accept the certificate warning once)`);
    });
  }).catch((e) => console.warn('HTTPS disabled:', e.message));
}
