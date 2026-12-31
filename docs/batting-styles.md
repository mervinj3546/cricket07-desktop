# Batting styles for the 2026 squads

## What changed

The CPU's shot selection uses the pacing table (`2bb7ad25….big`, `StrokeProb <innings> <phase> <batsman type>`,
type 0 aggressive, 1 moderate, 2 defensive). Each player's type is stored in his player record. Until now a 2026
player kept the type of the 2006 player his record was copied from, so Bumrah batted like a moderate (his model's
type) and Kohli like an aggressive slugger.

Each player in `squads-2026.json` now has a 10th element, the batting style (`"AGG"`, `"MOD"` or `"DEF"`), and
`applySquads` writes it into the record. The 8th element (commentary name id) is `null` where the player has none.

## The field

Player record (360 bytes, record `i` at `4 + i * 360` in `113964e05e69ab31d264fb8f15c58e5c.cdf`):
**byte `+131`, bits 3–4 (mask `0x18`)**. Value = `(b >> 3) & 3`: 0 Aggressive, 1 Moderate, 2 Defensive.
Bit 0 of the same byte belongs to the batting position (with `+130` bit 7); bits 1, 2, 5, 6 and 7 are 0 in every record.

Evidence:

1. **The game stores a style per player.** Its string tables (`dc371d84….english`, `1e970ae6….english`, CMN_690) and
   the Create Player screen (`da73a780….big`) have `Bat Position: Opening Batsman|Middle Order|Lower Order|Tailender`,
   then `Style: Aggressive|Moderate|Defensive`, then `Hand: Right|Left`, then `Bowl Style`. That is the record order:
   position at `+130`/`+131` bit 0, then `+131` bits 3–4, then bowling type `+132` and hand `+133`. The three
   options are in the same order as the pacing table's types 0–2.
2. **The values fit.** In the original 2006 table (1,052 named records) the field holds only 0, 1 and 2
   (193 / 538 / 321); 3 never occurs. Mean overall batting by style: 70 / 67 / 53. Of the records with both
   position bits set (tailenders), 186 of 254 are Defensive.
3. **Known players.** Defensive: Muralitharan, Kumble, Harbhajan, Ntini, Harmison, Hoggard. Aggressive: Gayle,
   Sehwag, Afridi, Gilchrist, Jayasuriya, Gibbs, Symonds, Flintoff, Pietersen, Dhoni, Tendulkar, Lara.
   Moderate: Kallis, Chanderpaul, Jayawardene, Sangakkara, Fleming, Hussey, Collingwood, Younis Khan.
   EA's data has a few odd ones (Hayden Moderate, Dravid Aggressive), but the overall pattern is clear.
4. **The other candidate doesn't fit.** `+140` has four levels (0/64/128/192), which is one more than the
   three styles. It gives fast bowlers Lee, Bond and Ntini 0 and Strauss and Trescothick 192, so it isn't the style.

Not yet checked in the game: the Create Player screen showing an edited record's style, and a CPU-vs-CPU match
before and after (the test driver's simulated keys didn't reach the menus reliably).

## Defaults (a player without a style)

| Player | Style |
|---|---|
| batting below 60 | DEF |
| openers (`OB`, `OWK`) 85+ | AGG, else MOD |
| bowlers (`OBW`, `BWL`, `SB`) 60+ | MOD |
| others (`BAT`, `WK`, `WKB`, `AR`, `ARS`) 88+ | AGG, else MOD |

## Manual review

All 200 players have a style in the JSON: the defaults, then about 60 changed by hand.
- To AGG: T20 hitters and attacking keepers (Jaiswal, Abhishek Sharma, Suryakumar, Pant, Hardik, Head, Short,
  Inglis, Marsh, David, Maxwell, Green, Duckett, Brook, Buttler, Salt, Jacks, Stokes, Curran, Fakhar, Saim Ayub,
  Rizwan, Haris, Faheem, Rickelton, Brevis, Miller, Stubbs, Jansen, Allen, Phillips, Seifert, Kusal Mendis, Perera,
  Asalanka, Shanaka, Hasaranga, Powell, Rutherford, Hetmyer, King, Shepherd, Tanzid, Litton, Jaker Ali, Shamim,
  Raza, Burl, Myers).
- To MOD: the anchors that the defaults made AGG on rating alone (Kohli, Gill, Root, Smith, Williamson, Babar,
  Hope, Markram).

Result: **50 AGG, 80 MOD, 70 DEF**. The 70 DEF are every bowler with batting below 60 (six per squad of 20, so
about three or four in each XI). The game's own 2006 table is 18% / 51% / 31%.
Compared with what the players inherited before, 86 of 200 change (e.g. Kohli AGG→MOD, Bumrah and Starc
MOD→DEF, Brook and Raza MOD→AGG).

## Testing

- Node: built the table from the original 2006 table with the old and new `applySquads`, with and without Legends.
  The only bytes that differ are bits 3–4 of `+131` in 86 records. With styles removed from the JSON the
  defaults give 13 / 117 / 70, and an unknown style throws.
- App on a scratch copy of the data folder (`test/drive.js`): the squads rebuild with no error, the page logs
  `[squads] batting styles: 50 aggressive, 80 moderate, 70 defensive`, the marker's `applied.squads` is the new
  fingerprint and the game starts.
- `node --check squads.js names.js`.

## Risks

- The mapping is from the game's own labels and the data, not from a byte diff in an editor or a measured
  match. If it were wrong, the change would still only touch two bits that already hold one of the three types,
  so the worst case is a different (still valid) style.
- Styles are a judgement call, aimed at plausible, not real strike rates.
