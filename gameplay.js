// Gameplay tuning, applied by names.js to the app's copy of Data/data.gob: settings realEdges ("Realistic edges")
// and realSixes ("Realistic sixes"), realMisses ("Play and miss"), realPitches ("Pitch character"),
// moreWeather ("Weather variety"), realBatPads ("Bat-pad catches"), and realSpeeds ("Real bowler speeds", with the current squads).
//
// The edge table (an XML file in the archive, written by HB Studios) scales each shot's chance of an edge, by
// batter (Human, CPU), match length, difficulty and timing zone (Start, Early, Ideal, Late, End; Start and End
// are the worst-timed): 0 leaves the shot's own chance, -1 means no edges, 0.4 means 40% more. The original
// barely uses timing outside Tests, gives you far fewer edges in short games, and gives the CPU fewer edges the
// harder the difficulty. This table uses the same values for every match length; timing always counts (a
// mistimed shot edges more, a well-timed one less), and difficulty mainly sets how forgiving it is to you.
//
// Runs in the page (passed in as source text by names.js), so it uses no Node or browser APIs.
const EDGES_ENTRY = 'd660f1d880cacf893fe0b4b72421b50a.xml';

// [Start, Early, Ideal, Late, End] per difficulty
const EDGE_TUNING = {
  Human: {
    Very_Easy: [-0.4, -0.7, -0.9, -0.7, -0.4],
    Easy: [-0.2, -0.5, -0.8, -0.5, -0.2],
    Medium: [0.15, -0.15, -0.5, -0.15, 0.15],
    Hard: [0.3, 0, -0.35, 0, 0.3],
    Very_Hard: [0.4, 0.1, -0.2, 0.1, 0.4],
  },
  CPU: {
    Very_Easy: [0.4, 0.2, 0.05, 0.2, 0.4],
    Easy: [0.3, 0.15, 0, 0.15, 0.3],
    Medium: [0.25, 0.1, -0.05, 0.1, 0.25],
    Hard: [0.2, 0.05, -0.1, 0.05, 0.2],
    Very_Hard: [0.15, 0, -0.15, 0, 0.15],
  },
};

// The miss table (another XML file, laid out like the edge table) changes the chance of missing the ball: 0 leaves it
// as it is, 0.4 means 40% more. It is all zeros in the original, so a mistimed shot is no more likely to be beaten
// than a perfect one. Play and miss: the worse the timing, the likelier the ball beats the bat; for you that grows
// with difficulty, for the CPU it shrinks (an easy CPU gets beaten more, a hard one less). edgesPatch writes it.
const MISS_ENTRY = '4bb869e6ec78be4f6cdfd521487abba2.xml';
const MISS_TUNING = {
  Human: {
    Very_Easy: [0.1, 0, 0, 0, 0.1],
    Easy: [0.2, 0.05, 0, 0.05, 0.2],
    Medium: [0.35, 0.1, 0, 0.1, 0.35],
    Hard: [0.5, 0.2, 0, 0.2, 0.5],
    Very_Hard: [0.6, 0.3, 0.05, 0.3, 0.6],
  },
  CPU: {
    Very_Easy: [0.6, 0.3, 0.05, 0.3, 0.6],
    Easy: [0.5, 0.25, 0.05, 0.25, 0.5],
    Medium: [0.4, 0.2, 0, 0.2, 0.4],
    Hard: [0.3, 0.1, 0, 0.1, 0.3],
    Very_Hard: [0.2, 0.05, 0, 0.05, 0.2],
  },
};

// The edge table with EDGE_TUNING's values, or the miss table with MISS_TUNING's (bytes in, bytes out), or null if the
// file isn't laid out as expected (then the original stays).
function edgesPatch(bytes, TUNING) {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  const ZONES = ['Start', 'Early', 'Ideal', 'Late', 'End'];
  let who = null, rows = 0;
  const out = text.split('\n').map((line) => {
    if (/<Human>/.test(line)) who = 'Human';
    else if (/<CPU>/.test(line)) who = 'CPU';
    const m = /^(\s*)<(Very_Easy|Easy|Medium|Hard|Very_Hard)\s[^>]*\/>(\r?)$/.exec(line);
    if (!m || !who) return line;
    rows++;
    const v = TUNING[who][m[2]];
    return `${m[1]}<${m[2]} ${ZONES.map((z, k) => `${z} = "${v[k]}"`).join(' ')} />${m[3]}`;
  }).join('\n');
  if (rows !== 70) return null;   // 7 match lengths x 5 difficulties, for Human and CPU
  const res = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) res[i] = out.charCodeAt(i) & 255;
  return res;
}

// The six-hit timing table (another XML file in the archive) shrinks the timing window for a six by a fraction,
// by format (Limited overs, Unlimited = Tests) and difficulty: 0.25 means a 25% smaller window than an ordinary
// shot's. The original asks little extra for a six on the easier settings, and not much more in Tests than in
// one-day games. This table asks for a cleaner hit throughout, more so in Tests and on the harder settings.
const SIXES_ENTRY = '25fc60848f89da6d94ccb6995fd808ba.xml';
const SIX_TUNING = {
  Limited: { Very_Easy: 0.15, Easy: 0.25, Medium: 0.35, Hard: 0.45, Very_Hard: 0.55 },
  Unlimited: { Very_Easy: 0.25, Easy: 0.35, Medium: 0.5, Hard: 0.6, Very_Hard: 0.7 },
  // The CPU doesn't time its shots, so the table above doesn't touch its sixes. Each of the game's shots (830 XML
  // files, listed in shot-attributes.json) has AI values for an attempt to hit it for six: EdgeModifier6 (the
  // chance of an edge or miscue; the original is the same as the ordinary shot's on every file, so a slog risks
  // nothing extra) and Reward6 (how much the CPU values the attempt). A six attempt edges 50% more often, and the
  // CPU values it a quarter less.
  Shots: { edge6: 1.5, reward6: 0.75 },
};

// The six-hit table with SIX_TUNING's values (bytes in, bytes out), or null if the file isn't laid out as expected.
function sixesPatch(bytes, TUNING) {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  let format = null, rows = 0;
  const out = text.split('\n').map((line) => {
    if (/<Limited>/.test(line)) format = 'Limited';
    else if (/<Unlimited>/.test(line)) format = 'Unlimited';
    const m = /^(\s*)<(Very_Easy|Easy|Medium|Hard|Very_Hard)\s+Mod\s*=\s*"[^"]*"\s*\/>(\s*)$/.exec(line);
    if (!m || !format) return line;
    rows++;
    return `${m[1]}<${m[2]} Mod = "${TUNING[format][m[2]].toFixed(2)}"/>${m[3]}`;
  }).join('\n');
  if (rows !== 10) return null;   // 5 difficulties, for Limited and Unlimited
  const res = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) res[i] = out.charCodeAt(i) & 255;
  return res;
}

// One shot file with Shots' changes to its six-attempt values (bytes in, bytes out), or null if it has no AI line
// laid out as expected.
function shotPatch(bytes, SHOTS) {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  const line = /<AI\s[^>]*\/>/.exec(text);
  if (!line) return null;
  const num = (name) => { const m = new RegExp('\\s' + name + '="(-?[0-9.]+)"').exec(line[0]); return m ? +m[1] : null; };
  const edge = num('EdgeModifier'), reward6 = num('Reward6');
  if (edge === null || num('EdgeModifier6') === null || reward6 === null) return null;
  const ai = line[0]
    .replace(/(\sEdgeModifier6=")-?[0-9.]+"/, (_m, a) => `${a}${Math.round(edge * SHOTS.edge6)}"`)
    .replace(/(\sReward6=")-?[0-9.]+"/, (_m, a) => `${a}${(reward6 * SHOTS.reward6).toFixed(6)}"`);
  const out = text.slice(0, line.index) + ai + text.slice(line.index + line[0].length);
  const res = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) res[i] = out.charCodeAt(i) & 255;
  return res;
}

// The fast-bowler list (another XML file) gives some bowlers their own top speed: MaxFake (mph, what the overlay
// shows) and MaxReal (m/s, the actual ball). It names 2006 bowlers by their player record, and the current squads put
// each 2026 player into a 2006 player's record, so whoever took Shoaib Akhtar's or Brett Lee's record bowled at
// 100 mph while today's quicks had no entry. With Real bowler speeds on (and the current squads), entries for records
// that now hold a 2026 player are dropped, and the 2026 quicks below are added at about their fastest recorded
// speeds (mph, rounded). Legends sides keep their 2006 speeds: those players keep their own records.
const SPEEDS_ENTRY = '6db25817c37163921676c2d9be05214e.xml';
const BOWLER_SPEEDS = {
  'J.Bumrah': 95, 'M.Siraj': 91, 'P.Krishna': 92,
  'P.Cummins': 94, 'M.Starc': 99, 'J.Hazlewood': 90,
  'J.Archer': 97, 'M.Wood': 99, 'G.Atkinson': 96, 'B.Carse': 94,
  'Shaheen Afridi': 94, 'Naseem Shah': 95, 'Haris Rauf': 98,
  'K.Rabada': 97, 'A.Nortje': 98, 'G.Coetzee': 96, 'L.Ngidi': 94, 'M.Jansen': 92, 'N.Burger': 93,
  'K.Jamieson': 92, "W.O'Rourke": 94, 'B.Sears': 93,
  'M.Pathirana': 96, 'L.Kumara': 96,
  'Alzarri Joseph': 96, 'Shamar Joseph': 96, 'J.Seales': 94,
  'Taskin Ahmed': 94, 'Nahid Rana': 96,
  'B.Muzarabani': 92,
};

// The fast-bowler list for the patched player table 'out' (bytes in, bytes out), or null if it isn't laid out as
// expected. Player table layout as in squads.js: records of 360 bytes from offset 4 (id: int16 at +0, name: 16 bytes
// at +4), team blocks of 2808 bytes from 432004 (20 int16 player ids).
function speedsPatch(bytes, out, SQUADS, SPEEDS) {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  const REC = 360, BASE = 4, PLAYERS = 1200, TEAMS = 432004, TEAM = 2808;
  const i16 = (o) => ((out[o] | out[o + 1] << 8) << 16) >> 16;
  const recOf = new Map();
  for (let i = 0; i < PLAYERS; i++) { const id = i16(BASE + i * REC); if (id && !recOf.has(id)) recOf.set(id, i); }
  const nameOf = (id) => { const s = BASE + recOf.get(id) * REC + 4; let n = ''; for (let k = s; k < s + 16 && out[k]; k++) n += String.fromCharCode(out[k]); return n; };
  // the records that now hold the 2026 squads
  const now = new Set();
  for (const t of SQUADS.teams) for (let k = 0; k < 20; k++) { const id = i16(TEAMS + t.team * TEAM + 2 * k); if (recOf.has(id)) now.add(id); }
  const lines = text.split('\n');
  const end = lines.findIndex((l) => /<\/Root>/.test(l));
  if (end < 0 || !lines.some((l) => /<Bowler\s+ID\s*=/.test(l))) return null;
  const eol = /\r$/.test(lines[0]) ? '\r' : '';
  const kept = lines.filter((l, i) => { const m = /<Bowler\s+ID\s*="(\d+)"/.exec(l); return i >= end || !m || !now.has(+m[1]); });
  const added = [];
  for (const id of now) {
    const name = nameOf(id), mph = SPEEDS[name];
    if (mph) added.push(`\t<Bowler ID ="${id}" MaxFake = "${mph}" MaxReal = "${(mph * 0.44704).toFixed(2)}"/>\t<!-- ${name} (2026)--/-->${eol}`);
  }
  const at = kept.findIndex((l) => /<\/Root>/.test(l));
  const res = kept.slice(0, at).concat(added, kept.slice(at)).join('\n');
  const outBytes = new Uint8Array(res.length);
  for (let i = 0; i < res.length; i++) outBytes[i] = res.charCodeAt(i) & 255;
  return outBytes;
}

// The delivery table (another XML file) sets, for each of 35 delivery types on each of 6 pitch types, the ball's
// sideways movement (SideSpin: spin for spinners, seam for cutters) and the pitch's hardness (its bounce). Some of it
// runs against how pitches play: a damp pitch seams least, a hard one turns more than a normal one, and a dusty one
// bounces more than a green one for the quicks. Pitch character scales those values per pitch type (Normal and Wet
// stay as they are): green seams and carries, dusty turns and keeps low, hard is pace and bounce, damp seams.
const PITCH_ENTRY = 'cc7e3c04d4e7cb0f30d6d6e99904efb9.xml';
const PITCH_TUNING = {
  spin: { Green: 0.8, Dusty: 1.1, Hard: 0.78, Damp: 0.85 },    // OFFSPIN_*, LEGSPIN_* SideSpin
  seam: { Green: 1.15, Dusty: 1.2, Damp: 2 },                  // *_OFFCUTTER, *_LEGCUTTER SideSpin
  paceBounce: { Green: 1.05, Dusty: 0.85 },                    // FAST_*, MFAST_*, MEDIUM_* hardness
};

// The delivery table with PITCH_TUNING's changes (bytes in, bytes out), or null if it isn't laid out as expected.
function pitchPatch(bytes, TUNING) {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  let kind = null, pitch = null, seen = 0;
  const out = text.split('\n').map((line) => {
    const d = /^(\s*<Delivery\s+type="(\w+)"[^>]*?hardness=")([\d.]+)("[^>]*pitchtype="(\w+)"[^>]*>)(\s*)$/.exec(line);
    if (d) {
      seen++;
      const type = d[2];
      pitch = d[5];
      kind = /^(OFFSPIN|LEGSPIN)_/.test(type) ? 'spin' : /_(OFFCUTTER|LEGCUTTER)$/.test(type) ? 'seam' : null;
      const bounce = /^(FAST|MFAST|MEDIUM)_/.test(type) && TUNING.paceBounce[pitch];
      return bounce ? `${d[1]}${(+d[3] * bounce).toFixed(6)}${d[4]}${d[6]}` : line;
    }
    const s = /^(\s*<SideSpin\s+min=")(-?\d+)("\s+max=")(-?\d+)("\s+default=")(-?\d+)("\s*\/>)(\s*)$/.exec(line);
    const f = s && kind && TUNING[kind][pitch];
    if (!f) return line;
    const k = (v) => Math.round(+v * f);
    return `${s[1]}${k(s[2])}${s[3]}${k(s[4])}${s[5]}${k(s[6])}${s[7]}${s[8]}`;
  }).join('\n');
  if (seen !== 210) return null;   // 35 delivery types x 6 pitch types
  const res = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) res[i] = out.charCodeAt(i) & 255;
  return res;
}

// The weather table (another XML file) says which weather, pitch and temperature each ground can have. It leaves out
// overcast days at most grounds outside England and New Zealand, and humid ones in England and New Zealand. Weather
// variety allows them; night games and pitch types are left alone (a ground without them may lack the graphics).
const WEATHER_ENTRY = '101ed25c9898b17a3d7be05a8cf97d95.xml';
const WEATHER_TUNING = {
  Overcast: ['adelaide', 'brisbane', 'perth', 'kolkata', 'dhaka', 'cape town', 'johannesburg', 'kandy', 'barbados', 'harare'],
  Humid: ['birmingham', 'bristol', 'canterbury', 'cardiff', 'chelmsford', 'chester-le-street', 'derby', 'hove', 'leeds', 'leicester',
    "lord's", 'manchester', 'northampton', 'nottingham', 'southampton', 'taunton', 'the oval', 'worcester', 'auckland', 'christchurch'],
  Mild: ['adelaide', 'brisbane', 'hobart', 'melbourne', 'perth', 'sydney', 'barbados'],
};

// The weather table with WEATHER_TUNING's grounds allowed those conditions (bytes in, bytes out), or null if it isn't
// laid out as expected.
function weatherPatch(bytes, TUNING) {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  let seen = 0;
  const out = text.split('\n').map((line) => {
    const m = /<stadium\s+Name\s*=\s*"([^"]+)"/.exec(line);
    if (!m) return line;
    seen++;
    let l = line;
    for (const [cond, grounds] of Object.entries(TUNING))
      if (grounds.includes(m[1])) l = l.replace(new RegExp(`(\\s${cond}\\s*=\\s*")0"`), '$11"');
    return l;
  }).join('\n');
  if (seen < 30) return null;
  const res = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) res[i] = out.charCodeAt(i) & 255;
  return res;
}

// The bat-pad table (another XML file, laid out like the edge table) changes the chance of the ball going bat-pad,
// the close catchers' chance: 0 leaves it as it is, 0.4 means 40% more. All zeros in the original. Bat-pad catches:
// the worse the timing, the likelier, for you more so on harder difficulties, for the CPU on easier ones; and
// strongest in Tests (close fielders), half as strong in 40-50 over games and 30% in 20 overs or fewer.
const BATPAD_ENTRY = 'd011861aa745e6e118a85d8fd954506c.xml';
const BATPAD_TUNING = {
  Human: {
    Very_Easy: [0.1, 0, 0, 0, 0.1],
    Easy: [0.2, 0.05, 0, 0.05, 0.2],
    Medium: [0.3, 0.1, 0, 0.1, 0.3],
    Hard: [0.45, 0.15, 0, 0.15, 0.45],
    Very_Hard: [0.55, 0.25, 0.05, 0.25, 0.55],
  },
  CPU: {
    Very_Easy: [0.55, 0.25, 0.05, 0.25, 0.55],
    Easy: [0.45, 0.2, 0.05, 0.2, 0.45],
    Medium: [0.35, 0.15, 0, 0.15, 0.35],
    Hard: [0.25, 0.1, 0, 0.1, 0.25],
    Very_Hard: [0.15, 0.05, 0, 0.05, 0.15],
  },
  scale: { UnlimitedOvers: 1, FiftyOvers: 0.5, FourtyFiveOvers: 0.5, FourtyOvers: 0.5, TwentyOvers: 0.3, TenOvers: 0.3, FiveOvers: 0.3 },
};

// The bat-pad table with BATPAD_TUNING's values, scaled by match length (bytes in, bytes out), or null if it isn't
// laid out as expected.
function batpadPatch(bytes, TUNING) {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  const ZONES = ['Start', 'Early', 'Ideal', 'Late', 'End'];
  let who = null, overs = null, rows = 0;
  const out = text.split('\n').map((line) => {
    if (/<Human>/.test(line)) who = 'Human';
    else if (/<CPU>/.test(line)) who = 'CPU';
    const o = /<(\w+Overs)>/.exec(line);
    if (o) overs = o[1];
    const m = /^(\s*)<(Very_Easy|Easy|Medium|Hard|Very_Hard)\s[^>]*\/>(\r?)$/.exec(line);
    if (!m || !who || !(overs in TUNING.scale)) return line;
    rows++;
    const v = TUNING[who][m[2]].map((x) => +(x * TUNING.scale[overs]).toFixed(3));
    return `${m[1]}<${m[2]} ${ZONES.map((z, k) => `${z} = "${v[k]}"`).join(' ')} />${m[3]}`;
  }).join('\n');
  if (rows !== 70) return null;
  const res = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) res[i] = out.charCodeAt(i) & 255;
  return res;
}

if (typeof module !== 'undefined') module.exports = { EDGES_ENTRY, EDGE_TUNING, edgesPatch, SIXES_ENTRY, SIX_TUNING, sixesPatch, shotPatch,
  SPEEDS_ENTRY, BOWLER_SPEEDS, speedsPatch, MISS_ENTRY, MISS_TUNING, PITCH_ENTRY, PITCH_TUNING, pitchPatch, WEATHER_ENTRY, WEATHER_TUNING,
  weatherPatch, BATPAD_ENTRY, BATPAD_TUNING, batpadPatch };
