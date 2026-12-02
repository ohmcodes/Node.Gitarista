// Creates the Android release keystore ONCE (npm run keystore). The file and passwords are YOURS: back them up, Play needs the same key for every update.
// Output: secrets/gitarista-release.jks (gitignored) and prints the env vars build:apk -- --release expects. Never commit the keystore or passwords.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const jdk = process.env.JAVA_HOME || (process.platform === 'win32' && fs.existsSync('C:\\Java') ? fs.readdirSync('C:\\Java').filter((d) => /^jdk-17/.test(d)).map((d) => path.join('C:\\Java', d))[0] : null);
const keytool = jdk ? path.join(jdk, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool') : 'keytool';
const file = path.join(root, 'secrets', 'gitarista-release.jks');
if (fs.existsSync(file)) { console.error(`Keystore already exists: ${file}\nRefusing to overwrite (losing it means you cannot update the Play listing).`); process.exit(1); }
fs.mkdirSync(path.dirname(file), { recursive: true });
const pw = crypto.randomBytes(18).toString('base64url'), alias = 'gitarista';
const r = spawnSync(keytool, ['-genkeypair', '-v', '-keystore', file, '-alias', alias, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass', pw, '-keypass', pw, '-dname', 'CN=Gitarista, O=ohmcodes.com, C=US'], { stdio: 'inherit' });
if (r.status !== 0) { console.error('keytool failed (is JDK 17 installed? set JAVA_HOME).'); process.exit(1); }
console.log(`\nKeystore: ${file}\nSave these somewhere safe (a password manager). PowerShell:\n  $env:ANDROID_KEYSTORE='${file}'\n  $env:ANDROID_KEYSTORE_PASSWORD='${pw}'\n  $env:ANDROID_KEY_ALIAS='${alias}'\n  $env:ANDROID_KEY_PASSWORD='${pw}'\n  npm run build:apk -- --release`);
