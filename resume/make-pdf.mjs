// Prints resume.html to public/Shivam-Kushwaha-Resume.pdf with Edge or Chrome.
// Run: npm run resume
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = resolve(here, '../public/Shivam-Kushwaha-Resume.pdf');
const browser = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
if (!browser) throw new Error('Edge or Chrome is needed to print the resume.');

const profile = mkdtempSync(join(tmpdir(), 'resume-'));
rmSync(out, { force: true });
const child = spawn(browser, [
  '--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`,
  '--allow-file-access-from-files', '--no-pdf-header-footer', `--print-to-pdf=${out}`,
  pathToFileURL(resolve(here, 'resume.html')).href,
], { stdio: ['ignore', 'ignore', 'pipe'] });
let err = ''; child.stderr.on('data', (d) => { err += d; });
child.on('close', async (code) => {
  // Edge's launcher exits before the page is printed, so wait for the file itself.
  for (let i = 0; i < 200 && !(existsSync(out) && statSync(out).size); i++) await new Promise((r) => setTimeout(r, 100));
  if (!existsSync(out)) { console.error(`No PDF written (exit ${code}).\n${err}`); process.exit(1); }
  console.log(`${out} (${Math.round(statSync(out).size / 1024)} KB)`);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold its profile */ }
});
