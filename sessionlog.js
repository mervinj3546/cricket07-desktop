// A log of each session, so a freeze or crash leaves a trace: the game's own messages (it prints about 40 lines
// while starting, then little), page crashes, each game start with the settings it used, and the app's memory
// once a minute (a steady climb points to a leak). Kept in <userData>/logs: session.log for this session and
// previous-session.log for the one before. Repeats of the same line are counted instead of written (the
// engine's sound bug repeats one line hundreds of times), and the file stops growing at 2 MB.
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const MAX = 2e6;
let file = null, last = '', repeats = 0, bytes = 0;
const t0 = Date.now();
const stamp = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`.padStart(8);

function write(text) {
  if (bytes > MAX) return;
  try {
    if (!file) {
      const dir = path.join(app.getPath('userData'), 'logs');
      fs.mkdirSync(dir, { recursive: true });
      file = path.join(dir, 'session.log');
      if (fs.existsSync(file)) fs.renameSync(file, path.join(dir, 'previous-session.log'));
      fs.writeFileSync(file, `${app.getName()} ${app.getVersion()}, Electron ${process.versions.electron}, ${process.platform} ${process.arch}, started ${new Date().toString()}\n`);
    }
    bytes += text.length;
    fs.appendFileSync(file, bytes > MAX ? '(log full: 2 MB)\n' : text);
  } catch {}
}

function line(text) {
  text = String(text).replace(/\s+$/, '');
  if (text === last) {
    if (++repeats % 100 === 0) write(`${stamp()}   (same line ${repeats + 1} times so far)\n`);
    return;
  }
  const more = repeats % 100 ? `${stamp()}   (same line ${repeats + 1} times in all)\n` : '';
  last = text; repeats = 0;
  write(more + `${stamp()} ${text}\n`);
}

// The game window's messages and crashes, and memory every minute (MB, all the app's processes, and the largest)
function watch(win) {
  const wc = win.webContents;
  wc.on('console-message', (e) => line((e.level === 'error' || e.level === 'warning' ? e.level + ': ' : '') + (e.message || '')));
  wc.on('render-process-gone', (_e, d) => line(`page process gone: ${d.reason} (exit code ${d.exitCode})`));
  wc.on('unresponsive', () => line('page not responding'));
  wc.on('responsive', () => line('page responding again'));
  const timer = setInterval(() => {
    try {
      const m = app.getAppMetrics().map((p) => ({ type: p.type, mb: Math.round(p.memory.workingSetSize / 1024) }));
      const total = m.reduce((s, p) => s + p.mb, 0), top = m.reduce((a, b) => (b.mb > a.mb ? b : a), { mb: 0 });
      line(`memory: ${total} MB in all, largest ${top.type} ${top.mb} MB`);
    } catch {}
  }, 60000);
  win.on('closed', () => clearInterval(timer));
}

module.exports = { line, watch };
