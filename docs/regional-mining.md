# Regional asteroid belts and mineral technology

All 52 systems have two asteroid belts. Basic Trellium, Tritanium, Dilithium and
Gallicite occur throughout the galaxy; regional abundance gives travel a purpose.
The original 262 Sol asteroids retain their IDs, positions and ore types. Sol gains
360 additional rocks; other systems have 144–240 rocks each.

| Region | Main deposits | Secondary deposits |
| --- | --- | --- |
| Earth and nearby independent space | Trellium, 60% | Tritanium, Dilithium |
| Klingon | Dilithium, 60% | Tritanium, some Gallicite |
| Vulcan | Gallicite, 60% | Dilithium, Trellium |
| Cardassian | Tritanium, 60% | Dilithium, some Trellium |
| Romulan | Gallicite and Trellium, 30% each | Dilithium |
| Ferengi | Tritanium and Dilithium, 30% each | Gallicite, Trellium |
| Remote, unclaimed or dangerous frontier | Mixed basic ores, 3% Benamite | All basic ores |

These are generation weights, rounded to whole rocks. Ordinary regions have a
0.3% Benamite weight, so some individual belts have none. Sol keeps its original
rare deposits without adding new Benamite. Geology follows the original map's
territories rather than changing when a planet is conquered. Minor territories
use their nearest major region; nearby independent space uses Earth's mix and
distant independent space uses the frontier mix.

## Playing

Mining lasers are purchased as separate equipment at an orbital shipyard's
**Equipment store**. Fit a purchased laser into a mining / ability bay using
**Equipment** (or **Current Build** outside Mars), or move it from the locker in
Inventory. The strongest fitted laser sets cutting speed; additional lasers
do not stack, and tools in the locker give no bonus. Replacing a fitted tool
keeps the old one in the locker. Planet markets do not sell hardware.

Select an asteroid with a click or Shift, stop within mining range, then press
either Ctrl key to start mining. The Mine button and double-click still work.
Holding Ctrl starts one cut; menus, Inventory and text fields ignore the shortcut.

The first completed player cut of an unknown ore opens a **New ore discovered**
card with that mineral's actual ore image, a colored materialization animation,
an unlock chime, its current uses and a **Detection unlocked** explanation. The
whole simulation pauses while the card is open. Continue exploring (or Enter,
Escape, controller confirm/back) dismisses it; the ship then recognizes that ore
type whenever it is highlighted. Reduced-motion mode keeps the static reveal.

Mining records an unread receipt in `asteroidKnowledge.pendingDiscoveries` before
its durable completion callback. A reload restores an unread card. Dismissing
saves acknowledgement atomically; a failed write keeps the card open for retry.
Already identified ores, legacy knowledge imports, NPC cuts, bought cargo and
weapon destruction do not create discovery reveals. Normal and Dev saves retain
their own independent discoveries. Presentation never grants ore or knowledge.

Dev mode starts with a Quantum mining laser fitted and a nearby practice asteroid
for each new rare ore: Iridium, Void Crystal, Aetherium and Stellarium. Continuing
an older Dev save adds this setup once at the saved ship's position. The samples
use ordinary discovery, mining, ore pickup and saved physics; mined samples stay
depleted on Continue. Later manual fitting choices remain saved. These four rocks
are Dev-only additions and are excluded from NPC mining claims.

| Laser | Tier | Speed | Common ore cutting time | Latinum | Beam |
| --- | --- | --- | --- | --- | --- |
| Basic | 1 | 1x | 7.15 s | 120 | Cyan |
| Focused | 2 | 1.5x | 4.77 s | 600 | Green |
| Industrial | 3 | 2x | 3.58 s | 2,400 | Amber |
| Plasma | 4 | 3x | 2.38 s | 9,000 | Violet |
| Quantum | 5 | 4x | 1.79 s | 24,000 | Pink |

Each laser can mine its own ore tier and every lower tier:

| Minimum laser | Newly unlocked ores | Base sale value per unit |
| --- | --- | --- |
| Basic | Deuranium, Trellium, Tritanium | Existing prices |
| Focused | Dilithium, Gallicite | Existing prices |
| Industrial | Benamite, **Iridium** | Iridium: 300 L |
| Plasma | **Void Crystal** | 650 L |
| Quantum | **Aetherium**, **Stellarium** | 1,400 L / 2,000 L |

Rarer ores resist both mining and weapons. Cutting time is the laser's common-ore
time multiplied by ore hardness. Benamite has 1.5x hardness; common ores retain 1x.

| Rare ore | Hardness | Cutting time with Quantum |
| --- | --- | --- |
| Iridium | 2x | 3.58 s |
| Void Crystal | 3x | 5.36 s |
| Aetherium | 5x | 8.94 s |
| Stellarium | 8x | 14.30 s |

New cuts save hardness alongside their fitted tool profile (operation version 4).
An interrupted/reloaded cut keeps that rate even if the equipped laser changes.
Older cuts without saved hardness finish at their original rate. NPCs use the
same hardness and timing, including planned opportunities and saved cut deadlines.
The cut animation follows that rate; collection still takes its original time.
Rare rocks absorb weapon damage over multiple hits and retain damage through
reload. Weapon destruction does not yield rare ore or identify its mineral.
Damage remains in the original base-hull units, so old saved damage fractions,
environmental 25% hull floors and seeded rock geometry stay valid.

Rare deposits favor particular regions. Iridium occurs throughout the inhabited
belts; purple Void Crystal favors Klingon, Romulan and frontier geology. Cyan
Aetherium also occurs in Vulcan and Ferengi regions. Gold-white Stellarium is
limited to Ferengi and frontier profiles. Each system has only a few rare rocks,
with at most one deposit of each Quantum mineral. Regions with plentiful Iridium
pay 90% of base value, scarce local deposits pay base value, and importing a rare
mineral absent from local geology pays 125%. Stellarium sells for 2,500 L per unit
at Sol refineries, or 10,000 L for a complete four-piece deposit. Sales consume
the market's real unreserved treasury and add the same industrial ore stock as
existing refinery transactions.

Unknown deposits show their required laser, with the mineral name remaining
hidden until a successful player cut. A lower-tier fitted tool cannot start the
cut; spare lasers in storage give no access. Shared player/NPC mining checks
apply the same requirement. Weapon destruction of higher-tier ore releases no
recoverable nuggets. Mining Transport collects the new minerals normally.

Rare rocks append `system * 100000 + 92000 + oreIndex * 100 + index` IDs using
separate seeded streams. Original Sol, regional and deuranium deposits retain
their exact poses, materials and depletion IDs. Version-three player cuts save
`tierRules: 1` and their starting tool; older in-progress cuts finish under their
saved timing. NPC cuts already underway also finish; new claims and approaches
require the correct fitted tier.

The eight transparent generated sprites and their complete built-in imagegen
prompts/hashes are in `html-games/flashtrek-broken-mirror/showcase-assets/rare-ores/`.
Their actual pixel dimensions belong to the shared asteroid catalogue. Rare
damage uses the same base sprite while the shared owner retains damage/health;
painting never changes ore or discovery. `rare-ores.test.cjs` covers the complete
ore/laser matrix, historical geometry hashes, save compatibility, NPC claims,
asset signatures and economic conservation. `browser-rare-ores.py` checks actual
purchases, fitting, Ctrl mining, drops, automatic collection, sales and reload.

**Mining Transport** is a separate one-time 400-latinum purchase in the orbital
Equipment store. It unlocks immediately and uses no equipment instance or bay.
Use its OFF / ON buttons beside the repair-drone controls in Inventory, or the
Mining Transport button in flight. It starts OFF and saves its setting separately
from repair mode. The tool follows the captain through hull changes.

While ON, it collects ore from the player's completed cuts within the ordinary
360-unit range using the same collection transaction and transporter animation
as clicking the ore. Available cargo space limits each pickup; leftover pieces
remain in space and are collected when space is available. Dilithium continues
to use its strategic reserve rules. OFF retains pending player ore for later;
the pending list and toggle survive reload, including a mid-cut save. NPC cuts
do not enter this list. Pause, Inventory, docking and a destroyed hull stop
automatic transport. Mining laser speed, ore yield and discovery stay separate.

`tests/mining-transport.test.cjs` covers purchase rollback, no-bay ownership,
toggle persistence, range, cargo, pause and exactly-once collection.
`tests/browser-mining-transport.py` exercises real purchases, both switches,
automatic collection, OFF/reload/resume and compact Inventory controls.

The original `mining-laser` ID and all existing instances become Basic lasers
without changing ownership, price or base cutting speed. A cut saves its tool profile
when it starts, including its beam color and speed; reloading resumes that cut.
Legacy version-one cuts retain Basic timing. Damage and visual cutting stages
advance with the same speed. Each successful cut still grants four pickup bits
and discovery on player completion. NPC and fleet ships use the same fitted equipment;
their subsequent 4.5-second ore transport stays unchanged.

`tests/mining-tools.test.cjs` covers every tier, locker/fitting rules, legacy and
mid-cut saves, ore/discovery timing and upgraded NPC cuts. The matching
`tests/browser-mining-tools.py` checks actual purchases, fitting, visible beam
colors, Inventory and compact-screen access.

An undiscovered ore type appears as **Unknown asteroid** in both the targeting
preview and the selected-target frame. Finish mining one yourself to discover its
type: every asteroid of that ore type then displays its name, such as **Dilithium
asteroid**, throughout the galaxy. Starting a cut, collecting loose fragments,
weapon destruction and NPC mining do not discover a new type.

Knowledge is saved per game in `asteroidKnowledge` version 1, and survives reload,
ship changes and travel. New games start with no known types. Older saves import
the ore types in their existing shared `minedAsteroids` history once; that legacy
history did not distinguish player and NPC cuts. Later NPC mining cannot add
knowledge. If the geology catalogue is still loading, the import retains a saved
snapshot of the old IDs until the catalogue is ready. Highlight rendering only
reads knowledge and never changes the save.

### Map asteroid surveys

Open the map and choose the **Asteroids** icon in the 40-pixel left category rail.
Its compact floating menu supports future map categories without reserving chart
space. **Scan nearby** records existing
asteroids within 2,500 flight units of the ship, matching the local asteroid radar.
The scan follows the ship rather than the map camera. Filters support multiple
identified minerals and **Unknown** contacts; scanning never identifies a mineral.
Completed player mining samples unlock the same saved mineral knowledge used in
flight. The menu contains only the scan button, mineral toggles and a contact
count. It has no list of individual rocks or additional details card.

Selecting a map icon updates the existing destination footer with its distance,
mineral use, field, availability and required mining laser. The existing
**Select for navigation** button sets the exact asteroid's manual radar pointer
without moving the ship or mining. Asteroid selection uses tracking; the existing
cruise and warp actions remain available for planets and stations. Opening and
closing the menu, scanning, filtering and selecting preserve the chart dimensions,
current center and zoom. Filters change visibility without clearing selection.
Setting a planet, station or another navigation course replaces asteroid tracking. Collapse
the floating menu to keep just the rail and filtered markers visible.
Wide zoom summarizes scanned fields instead of drawing every asteroid. Selecting
a summary chooses its nearest observed contact without moving the camera; zoom
in to choose individual rocks. Shared saved map markers use stable asteroid IDs.
The selected rock also highlights on the radar, including an edge indicator for
distant observations. Clicking another scanned radar rock selects it on the large
map. Both use the shared silhouettes and selection ring; selecting a rock alone
does not start navigation, discover a mineral or begin mining.

`asteroid-survey.js` owns optional version-1 `asteroidSurvey` observations and the
tracked ID. Scan and track commands save through the existing navigation bridge
and mode-separated storage owner. Old saves need no migration. Out-of-range
contacts retain their last scanned coordinates; inspection must not generate
distant fields, prepare artwork, discover ore, or advance physical simulation.
`map-asteroids.js` and its stylesheet own only sidebar and marker presentation.
Run `asteroid-survey.test.cjs`, `asteroid-knowledge.test.cjs`,
`browser-map-asteroids.py`, `browser-controller-map.py` and
`browser-asteroid-identification.py` when changing this flow.

Buy the mining laser at an orbital shipyard's **Equipment store**, then fit it
from Inventory. Click an asteroid in
flight, choose **Mine**, then collect the released pieces. Mining progress,
depletion and remaining pieces survive saving and reloading in every system.
Planet shops offer **Trade goods** and **Ores & refinery**. They sell cargo and
supplies, buy raw ore, and refine Deuranium; ships, weapons, mining equipment and
hardware upgrades are purchased through shipyards. Port markets also reject old
equipment purchase requests before spending credits or changing owned items.
Each trade good, freight item and refinery ore displays its matching icon.
Planet shops and markets use the same resource and mineral artwork as Inventory,
including distinct pictures for raw Deuranium ore and refined repair supplies.

The **Local ore refinery** has an amount field and **Max** button for each ore.
The payout preview and Sell button use the chosen whole quantity. Max selects
the most that can currently be sold, limited by owned ore, available port funds
and storage after incoming reservations. Offers reflect regional abundance.
Sales require the port's available money and storage; payment comes
from its actual treasury, respecting funds reserved for existing deliveries. Raw
minerals become industrial Ore in the buyer's market after the sale. Players receive
the displayed sale total once; there is no separate industrial refining action
or extra refining payment. Dilithium uses the game's
existing Dilithium resource rather than creating a second inventory.
Successful ore, resource and freight sales share the cargo-delivery **PAID**
receipt, latinum count-up and payment sound. The receipt shows the actual money
received; purchases, failed sales and Dev actions that grant no money do not
trigger it. Closing or switching views clears the effect.

Keep minerals for the orbital shipyard's **Upgrades** and equipment purchases.
Existing saves retain the older mineral technology levels described below:

| Upgrade | Effect per level | First-level materials | Latinum |
| --- | --- | --- | --- |
| Shields | +10% capacity | 12 Trellium + 4 Tritanium | 500 |
| Hull | +10% capacity | 12 Tritanium + 4 Dilithium | 500 |
| Engines | +8% flight speed | 12 Gallicite + 4 Tritanium | 650 |
| Weapons | +8% damage | 12 Dilithium + 4 Trellium | 650 |
| Interstellar drive | +15% warp speed and fuel efficiency | 4 Benamite + 8 Gallicite | 1,200 |

Each upgrade has three levels. Level two costs twice the listed materials and
money; level three costs three times as much. Effects add per level. Upgrades
remain saved per hull model and use the shared ship definitions, movement,
navigation and weapon rules. Installation consumes materials and pays the port;
it preserves existing hull/shield damage when increasing capacity.

## NPCs, saves and performance

The existing fleet gains regional work without adding a second population.
Civilian bases and refineries use permitted inhabited systems. Miners reserve
individual rocks, work locally or make mining-only trips to nearby empty belts,
then deliver ore to an inhabited buyer. No ordinary traffic visits Dyson,
Pirates Haven, Harman, Kardon or Vex. See [civilian access](civilian-access.md)
for exclusions, old-save relocation and expedition ownership. A resident may
wait at its inhabited base when no buyer or unclaimed rock is available. Sol's
industrial freighters keep their existing jobs and ports. Belts are finite, so
depleted systems do not automatically replenish.

`regional-minerals.js` owns pure geology, prices and upgrade recipes.
`sol-asteroids.js` owns deterministic geometry and spatial queries.
`asteroid-combat.js` owns mining and ore entitlements. New asteroid IDs are
`systemId * 100000 + index`; old Sol IDs 0–261 remain valid.
`npc-lives.js` owns jobs, reservations, market settlement and installation.
Rendering and inspector reads cannot finish jobs or grant resources.

Geometry is generated per system without loading images. Nearby spatial queries
bound rendering, radar and pointer selection; distant miners use geometry without
preparing asteroid artwork. Existing identities, cargo, tasks, money, depleted
rocks and original Sol geometry are preserved during migration.

## Verification

`node --test tests/regional-mining.test.cjs` checks the original Sol hash, all
regions, unique IDs, mining pause/reload, save migration, funded sales and upgrades,
and thirty minutes of regional work using 0.25-second simulation steps.
`python tests/browser-regional-mining.py` checks actual asteroid selection, mining,
collection, local sales, hull installation and prospecting in Klingon space.

Use `python tests/browser-npc-performance.py --label NAME` for comparable browser
timings with the same saved population and viewport. Timing reports and browser
screenshots belong in ignored `test-results`, not in source control.

The October 17, 2026 before/after diagnostic used Edge 155.0.4283.45 at 1280×850
with the same 169-ship save (SHA-256 beginning `2878ea104bafcc6a`). In six-second
windows, flight simulation p95 was 0.60 ms before and after; flight callback p95
was 5.40 ms in both runs. Dev map simulation p95 remained 0.40 ms. Flight frame
interval p95 was 30.3/30.4 ms, with one/two intervals above 50 ms. These short
machine-specific measurements do not establish a smoothness improvement;
occasional frame stalls remain.

## Deuranium mining extension

Deuranium-bearing deposits supplement both belts in every system. A separate deterministic random stream assigns `system * 100000 + 90000 + index` IDs. The original 262 Sol slots and all 10,462 pre-extension regional rocks keep their exact IDs, ores, poses, sizes and artwork. Existing mined/destroyed IDs remain depleted. `regional-minerals.js` owns the immutable supplemental counts; the original geological weights and ore sequence remain unchanged.

The new transparent artwork is in `showcase-assets/deuranium/`: intact, light, heavy and severe asteroid sprites plus the matching ore nugget. The built-in image generation prompts are in `provenance.json`. Visible damage surfaces are bounded to 512 pixels and intersect the previous stage's alpha so missing stone cannot return. Mining advances saved damage over six seconds through `asteroid-combat.js`; player and scheduled NPC cuts use the same owner. Cancellation and save/load retain that damage. Environmental hits retain the existing 25% hull floor. Weapon destruction produces debris, not deuranium ore; the ordinary timed mining completion still grants exactly four pickup bits once.

Highlight asteroids to inspect them. An ore type remains unknown until the player completes a cut of that type, after which highlights identify it everywhere in that save. A purchased mineral chart can identify its own specific deposits before that global discovery. Collect raw deuranium ore, then choose **Refine 1 for repairs** at an inhabited port to replenish the existing deuranium balance, or sell raw ore to add deuranium to the port's good 7 stock. Selling other minerals adds industrial Ore to the buyer's market; players receive the displayed sale payment, not a separate refined cargo item or extra payout. Olympic crews automatically buy or mine and refine their own medical reserves; see [ship repairs](ship-repairs.md).

## Mineral star maps

Planet **Shop → Star maps** offers Iridium, Void Crystal, Aetherium and Stellarium
charts. The ordinary system Market includes the same chart shop. Hail an existing
ship, request trade, then choose **Star maps** for its two regional charts. Each
seller has a stable cartography catalog derived from its port or the captain's
identity and home system. Charts are information licenses, without cargo mass or
an equipment instance. They do not create minerals, asteroids, NPCs or jobs.

A chart reveals up to three existing, unmined deposits in one charted system with
ordinary warp access. The preview gives the mineral, region, new deposit count
and exact total price. Planet charts cost 80/150/250/350 latinum per newly revealed
Iridium/Void Crystal/Aetherium/Stellarium deposit; ship charts use a 20% markup.
The purchase transfers latinum to the existing port treasury or captain's credits,
and requires a verified save. Failure restores payment, survey and ownership,
including a treasury first initialized for that sale. Existing ship hostility,
trade consent, distance and crew-generation rules remain in force.

`mineral-charts.js` owns version-1 `state.mineralCharts.purchases` receipts with
stable chart IDs, ore/system, contact IDs, seller, price paid and acquisition day.
Normal and Dev use their existing separate saves. Buying the same chart again is
blocked, and already identified or purchased coordinates and depleted IDs are
excluded from a new sale. Saved asteroid-motion poses override authored positions.
No chart purchase changes the ship's course, collected ore, global mineral
knowledge or last-scan record.

`sol-asteroids.surveyDeposits` uses the exact shared deterministic field generator
to cache only rare-deposit metadata. It does not register physical fields, build
spatial indexes, load asteroid artwork or awaken remote simulation. The original
random draws, collision-clearance tests, IDs and all historical geometry are
unchanged. `asteroid-survey.revealChart` adds source-tagged contacts to the existing
survey archive. These contacts reveal their mineral names and colors immediately;
ordinary uncharted ore remains unknown until the first real sample. Subsequent
scans retain purchased labels and archive trimming preserves purchased contacts.

Purchased markers use the existing Asteroids toggles, destination footer,
navigation selection and shared minimap highlight. **Show on map** explicitly
opens and centers the big map around that chart's deposits. Buying, browsing and
filtering do not move the chart camera or issue a flight order. Depleted markers
disappear and a fully depleted chart's Show on map action becomes unavailable.
Mining still requires the existing laser tier and extraction owner.

`tests/mineral-charts.test.cjs` covers metadata/live-deposit parity, no remote
activation, conserved payments, failed saves, duplicate/depleted quotes,
captain consent, moved poses, local rescan behavior and Normal/Dev persistence.
`tests/browser-mineral-charts.py` exercises actual planet/ship purchases, remote
big-map markers without a scan, minimap selection, mobile shops, Continue and
depletion. Existing geology hash, trade, economy and map suites remain required.
