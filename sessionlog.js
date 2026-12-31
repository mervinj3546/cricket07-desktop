// More in the app's log (log.txt, see diagnostics.js) for freezes late in a match: the gameplay settings each game
// starts with, the engine's own messages about its sound system and memory (plain messages, which the log leaves
// out: the sound bug that freezes the game shows up as one of them repeated hundreds of times), and the app's
// memory once a minute (a steady climb points to a leak).
const { app } = require('electron');
const diagnostics = require('./diagnostics');

// the settings that change the game's data or play (the graphics ones are logged by main.js)
function gameStart(s) {
  diagnostics.log('gameplay settings:', { names: s.realNames, squads: s.squads2026, legends: s.legends2006, challenge: s.challenge, edges: s.realEdges, outs: s.realOuts, pitch: s.realPitches, sixes: s.moreSixes, cpuSixes: s.cpuSixes, weather: s.moreWeather,
    tabKeys: s.tabKeys, smooth: s.auto, smoothLevel: s.autoLevel });
}

const ENGINE = /DSound buffer|heap|memory|abort|\[enhance\]/i;
function watch(win) {
  let last = '', repeats = 0;
  win.webContents.on('console-message', (e) => {
    if (e.level === 'warning' || e.level === 'error') return;   // diagnostics.js logs these
    const m = e.message || '';
    if (!ENGINE.test(m) || m.startsWith('[Snd::System::Init]')) return;   // the sound system's normal startup lines
    if (m === last) { if (++repeats % 100 === 0) diagnostics.log(`page: (same line ${repeats + 1} times so far)`); return; }
    if (repeats % 100) diagnostics.log(`page: (same line ${repeats + 1} times in all)`);
    last = m; repeats = 0;
    diagnostics.log('page:', m.slice(0, 500));
  });
  const timer = setInterval(() => {
    try {
      const m = app.getAppMetrics().map((p) => ({ type: p.type, mb: Math.round(p.memory.workingSetSize / 1024) }));
      const total = m.reduce((s, p) => s + p.mb, 0), top = m.reduce((a, b) => (b.mb > a.mb ? b : a), { mb: 0 });
      diagnostics.log(`memory: ${total} MB in all, largest ${top.type} ${top.mb} MB`);
    } catch {}
  }, 60000);
  win.on('closed', () => clearInterval(timer));
}

module.exports = { gameStart, watch };
