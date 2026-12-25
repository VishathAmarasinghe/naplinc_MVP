#!/usr/bin/env node
// Start only the dev servers you name, each in its own terminal window.
//
//   npm run dev nap-fe nap-be        two windows
//   npm run dev vis caro             groups (see dev.config.json)
//   npm run dev all
//   npm run dev -- --inline vis-be   run here, in this terminal, with prefixed output
//   npm run dev -- --write-tasks     regenerate .vscode/tasks.json (Run Task → "dev: …")
//   npm run dev                      list what you can start
//
// Run from a VS Code terminal, each service opens in a new VS Code terminal tab
// (needs Accessibility permission for VS Code, asked once). Elsewhere it opens
// Terminal.app windows. Set "terminal" in dev.config.json to force one:
// "auto" | "vscode" | "Terminal" | "iTerm".
//
// Services, ports and groups live in dev.config.json at the repo root.

import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(root, 'dev.config.json'), 'utf8'));
const { services, groups = {} } = config;

const args = process.argv.slice(2);
const inline = args.includes('--inline') || args.includes('-i');
const force = args.includes('--force') || args.includes('-f');
const here = args.includes('--here');
const writeTasks = args.includes('--write-tasks');
const names = args.filter((a) => !a.startsWith('-'));

function usage() {
  console.log('\nUsage: npm run dev <service|group> [...]   (add "-- --inline" to run in this terminal)\n');
  console.log('Services:');
  for (const [name, s] of Object.entries(services)) {
    console.log(`  ${name.padEnd(12)} ${s.title}${s.port ? `  (http://localhost:${s.port})` : ''}`);
  }
  console.log('\nGroups:');
  for (const [name, list] of Object.entries(groups)) console.log(`  ${name.padEnd(12)} ${list.join(' ')}`);
  console.log('');
}

// --here <service>: run one service in this terminal (what each new VS Code tab runs).
if (here) {
  const s = services[names[0]];
  if (!s) {
    console.error(`Unknown service: "${names[0]}"`);
    process.exit(1);
  }
  process.stdout.write(`\x1b]0;${names[0]}\x07`);
  // The child shares this terminal, so Ctrl+C and closing the tab reach it directly;
  // a kill aimed at this wrapper alone is passed on.
  const child = spawn(s.cmd, { cwd: join(root, s.dir), shell: true, stdio: 'inherit' });
  process.on('SIGINT', () => {});
  for (const sig of ['SIGTERM', 'SIGHUP']) process.on(sig, () => child.kill(sig));
  child.on('exit', (code) => process.exit(code ?? 0));
} else if (writeTasks) {
  writeVscodeTasks();
} else {
  main();
}

function writeVscodeTasks() {
  const task = (label, extra) => ({ label, ...extra });
  const tasks = [
    ...Object.entries(services).map(([name, s]) =>
      task(`dev: ${name}`, {
        type: 'shell',
        command: s.cmd,
        options: { cwd: `\${workspaceFolder}/${s.dir}` },
        isBackground: true,
        problemMatcher: [],
        presentation: { panel: 'dedicated', reveal: 'always', focus: false, clear: true },
      }),
    ),
    ...Object.entries(groups).map(([name, list]) =>
      task(`dev: ${name}`, { dependsOn: list.map((n) => `dev: ${n}`), dependsOrder: 'parallel', problemMatcher: [] }),
    ),
  ];
  const dir = join(root, '.vscode');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'tasks.json'), JSON.stringify({ version: '2.0.0', tasks }, null, 2) + '\n');
  console.log(`Wrote .vscode/tasks.json (${tasks.length} tasks). Cmd+Shift+P → "Tasks: Run Task" → dev: …`);
}

function main() {
if (names.length === 0) {
  usage();
  process.exit(0);
}

// Expand groups, keep order, drop duplicates.
const selected = [];
for (const n of names) {
  const list = groups[n] ?? [n];
  for (const s of list) {
    if (!services[s]) {
      console.error(`Unknown service or group: "${s}"`);
      usage();
      process.exit(1);
    }
    if (!selected.includes(s)) selected.push(s);
  }
}

function portInUse(port) {
  try {
    execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const toStart = selected.filter((name) => {
  const { port } = services[name];
  if (port && !force && portInUse(port)) {
    console.log(`- ${name}: port ${port} is already in use, skipping (it is probably running; --force to start anyway)`);
    return false;
  }
  return true;
});

const terminal =
  !config.terminal || config.terminal === 'auto'
    ? process.env.TERM_PROGRAM === 'vscode'
      ? 'vscode'
      : 'Terminal'
    : config.terminal;

function openVscodeTab(name) {
  const s = services[name];
  const line = `node ${shQuote(join(root, 'scripts', 'dev.mjs'))} --here ${name}`;
  // Ctrl+Shift+` (key code 50) is VS Code's "Terminal: Create New Terminal".
  const script = `tell application "Visual Studio Code" to activate
    delay 0.3
    tell application "System Events"
      key code 50 using {control down, shift down}
      delay 1.5
      keystroke ${asQuote(line)}
      key code 36
    end tell`;
  try {
    execFileSync('osascript', ['-e', script], { stdio: 'pipe' });
  } catch (e) {
    console.error(`\nCould not open a VS Code terminal for ${name}: ${String(e.stderr || e.message).trim()}`);
    console.error(
      'Allow it in System Settings → Privacy & Security → Accessibility → Visual Studio Code (on), then run again.\n' +
        'Or use the tasks: Cmd+Shift+P → "Tasks: Run Task" → "dev: …" (npm run dev -- --write-tasks to refresh them).',
    );
    process.exit(1);
  }
  console.log(`+ ${name.padEnd(12)} ${s.title}${s.port ? `  http://localhost:${s.port}` : ''}`);
}

function shQuote(s) {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}
const asQuote = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function openWindow(name) {
  const s = services[name];
  const dir = join(root, s.dir);
  // Set the tab title, then run the command; the shell stays open after it exits.
  const shell = `printf '\\033]0;%s\\007' ${shQuote(name)}; cd ${shQuote(dir)} && ${s.cmd}`;
  const script =
    terminal === 'iTerm'
      ? `tell application "iTerm"
           activate
           set w to (create window with default profile)
           tell current session of w
             set name to ${asQuote(name)}
             write text ${asQuote(shell)}
           end tell
         end tell`
      : `tell application "Terminal"
           activate
           set t to do script ${asQuote(shell)}
           set custom title of t to ${asQuote(name)}
         end tell`;
  execFileSync('osascript', ['-e', script], { stdio: 'ignore' });
  console.log(`+ ${name.padEnd(12)} ${s.title}${s.port ? `  http://localhost:${s.port}` : ''}`);
}

const colors = [36, 35, 33, 32, 34, 31, 96];
function runInline(name, i) {
  const s = services[name];
  const tag = `\x1b[${colors[i % colors.length]}m[${name}]\x1b[0m `;
  const child = spawn(s.cmd, { cwd: join(root, s.dir), shell: true, env: { ...process.env, FORCE_COLOR: '1' } });
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d;
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const l of lines) out.write(tag + l + '\n');
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => console.log(`${tag}exited with code ${code}`));
  return child;
}

if (toStart.length === 0) process.exit(0);

if (inline || process.platform !== 'darwin') {
  const children = toStart.map(runInline);
  const stop = () => {
    for (const c of children) c.kill('SIGTERM');
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} else if (terminal === 'vscode') {
  for (const name of toStart) openVscodeTab(name);
} else {
  for (const name of toStart) openWindow(name);
}
}
