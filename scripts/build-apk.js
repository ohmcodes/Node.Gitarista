// Build a debug APK with Capacitor 6 (JDK 17). Run: npm run build:apk
// Needs: JDK 17 (JAVA_HOME or C:\Java\jdk-17*), Android SDK (ANDROID_HOME or %LOCALAPPDATA%\Android\Sdk).
// Play Store release:  npm run keystore  (once)  then  npm run build:apk -- --release   -> dist/android/gitarista-release.aab (+ signed .apk)
//   needs env ANDROID_KEYSTORE (path), ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD. Bump the version in package.json first (Play needs a higher versionCode every upload).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';
const findJdk = () => process.env.JAVA_HOME || (win && fs.existsSync('C:\\Java') ? fs.readdirSync('C:\\Java').filter((d) => /^jdk-17/.test(d)).map((d) => path.join('C:\\Java', d))[0] : null);
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA || os.homedir(), 'Android', 'Sdk');
const jdk = findJdk();
if (!jdk || !fs.existsSync(sdk)) { console.error(`Missing toolchain. JAVA_HOME=${jdk} ANDROID_HOME=${sdk}`); process.exit(1); }
const env = { ...process.env, JAVA_HOME: jdk, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, PATH: `${path.join(jdk, 'bin')}${path.delimiter}${process.env.PATH}` };
const run = (cmd, args, cwd = root) => { const r = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: win }); if (r.status !== 0) { console.error(`failed: ${cmd} ${args.join(' ')}`); process.exit(r.status || 1); } };

const release = process.argv.includes('--release');
run('node', ['scripts/build-all.js', ...process.argv.slice(2).filter((a) => a !== '--release')]);
if (!fs.existsSync(path.join(root, 'android'))) run('npx', ['cap', 'add', 'android']);
run('npx', ['cap', 'sync', 'android']);

// sdk location + microphone permissions (idempotent)
fs.writeFileSync(path.join(root, 'android', 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '\\\\')}\n`);
const manifest = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'); let m = fs.readFileSync(manifest, 'utf8');
for (const p of ['RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS']) if (!m.includes(`android.permission.${p}`)) m = m.replace('</manifest>', `    <uses-permission android:name="android.permission.${p}" />\n</manifest>`);
if (!m.includes('android.hardware.microphone')) m = m.replace('</manifest>', '    <uses-feature android:name="android.hardware.microphone" android:required="false" />\n</manifest>');
fs.writeFileSync(manifest, m);

const gradle = win ? '.\\gradlew.bat' : './gradlew';
if (release) {
  for (const k of ['ANDROID_KEYSTORE', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']) if (!process.env[k]) { console.error(`Release build needs env ${k} (see npm run keystore).`); process.exit(1); }
  if (!fs.existsSync(process.env.ANDROID_KEYSTORE)) { console.error('Keystore file not found: ' + process.env.ANDROID_KEYSTORE); process.exit(1); }
  // idempotent patch of android/app/build.gradle: signing config from env + version from package.json
  const gf = path.join(root, 'android', 'app', 'build.gradle'); let g = fs.readFileSync(gf, 'utf8');
  const ver = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version; const [maj, min, pat] = ver.split('.').map((x) => parseInt(x, 10) || 0);
  g = g.replace(/versionCode \d+/, `versionCode ${maj * 10000 + min * 100 + pat}`).replace(/versionName "[^"]*"/, `versionName "${ver}"`);
  if (!g.includes('signingConfigs')) g = g.replace('    buildTypes {', `    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {`);
  if (!g.includes('signingConfig signingConfigs.release')) g = g.replace(/(release \{\n)(\s+minifyEnabled)/, '$1            signingConfig signingConfigs.release\n$2');
  fs.writeFileSync(gf, g);
  run(gradle, ['bundleRelease', 'assembleRelease'], path.join(root, 'android'));
  const o = path.join(root, 'dist', 'android'); fs.mkdirSync(o, { recursive: true });
  fs.copyFileSync(path.join(root, 'android', 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab'), path.join(o, 'gitarista-release.aab'));
  fs.copyFileSync(path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'), path.join(o, 'gitarista-release.apk'));
  console.log(`Release -> dist/android/gitarista-release.aab (upload to Play Console) and gitarista-release.apk (signed, versionName ${ver})`);
  process.exit(0);
}
run(gradle, ['assembleDebug'], path.join(root, 'android'));
const apk = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const out = path.join(root, 'dist', 'android'); fs.mkdirSync(out, { recursive: true }); fs.copyFileSync(apk, path.join(out, 'gitarista-debug.apk'));
console.log(`APK -> dist/android/gitarista-debug.apk (${(fs.statSync(apk).size / 1e6).toFixed(1)} MB)`);
