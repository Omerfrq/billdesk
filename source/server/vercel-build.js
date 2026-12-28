// Runs only on Vercel: gathers the page files in public/, so they are served without waking the server.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { VENDOR, forBrowser } from './index.js';

rmSync('public', { recursive: true, force: true });
cpSync('web', 'public', { recursive: true });
for (const folder of ['core', 'samples']) cpSync(folder, `public/${folder}`, { recursive: true });
for (const [address, file] of Object.entries(VENDOR)) cpSync(file, `public${address}`);
writeFileSync('public/vendor/hooks.js', forBrowser(readFileSync('public/vendor/hooks.js')));
