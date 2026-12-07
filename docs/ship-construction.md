# Earth Heavy Shipyard and fleet construction

Open **Shipyard** during a game, or click the large gold shipyard marker
on Sol's radar. Earth Heavy Shipyard is artwork **278**, located 2,200 units east
and 1,800 units north of Earth. Fly within 1,400 units to place an order. Mars
Orbital Shipyard remains the existing docking and outfitting service.

All Sol hull sales now lead to Earth Heavy Shipyard. Its construction catalog uses
the selected production designs from the finished Federation roster, retaining hull prices, statistics and standard
equipment. Card display, upgrade unlocks and purchase validation use the same
catalog, including in Dev. Federation facility upgrades never unlock other
factions' hulls. Existing paid foreign orders still complete once at their saved
deadlines. Orders purchase additional vessels. Multiple vessels of the
same class are supported, including the class the player already commands.

Only the original Defiant design (34, orange core and blue engine strips) is
sold. The similar newer Defiant artwork (442, 443 and 444) is excluded, including
the unmarked duplicate. Named Stargazer, Enterprise NX-01, Voyager, Enterprise-D
and Excelsior variants are also excluded. Only the main Intrepid design (36)
is sold; the identical duplicate (438) is excluded. Tug Class II (10) replaces
Oberth Tug (47) at rank two, with its existing price and 2,400 t capacity. It
appears once, rather than unlocking again at rank six. Kirk's Enterprise remains
Dev-only. These restrictions govern
shop offers, construction quotes, orders and facility unlock reveals, even in
Dev and with legacy blueprint grants. Original artwork, NPC/Dev availability,
already owned vessels and previously paid orders remain intact.

The buyable Galaxy Class (35) uses the unmarked **Galaxy Class Replacement.png**
artwork. Its intact master is an exact copy of the supplied image. Matching light,
heavy and severe damage frames, measured lamp masks and physical debris use the
same hull. Price, equipment, handling and facility rank are unchanged; the named
Enterprise-D remains excluded. Masters and generation prompts are recorded in
`showcase-assets/replacement-ships/galaxy/` and the replacement generation manifest.

Crossfield Class (450) is the unmarked science vessel based on the supplied
Discovery reference. It unlocks in the science branch at rank four, using the
Intrepid's existing price, hull, shields, cargo, equipment and propulsion balance.
Its concentric saucer, swept hull and two long nacelles have aligned intact,
light, heavy and severe frames with measured lamps and physical debris. It uses
the ordinary flight and warp systems. Masters, source-reference attribution and
the built-in imagegen prompts are in `showcase-assets/replacement-ships/crossfield/`.

The shipbuilding page displays the original hull artwork in six station ranks
with distinct **Cargo & transport**, **Combat fleet** and **Science & support**
lanes. Color, labels and connected rank lanes distinguish their purposes. Role
filters and search find classes or jobs. Every card has exactly one role and rank.
The selected design highlights its earlier designs and shows a clickable design
path, including exact station requirements. These are blueprint relationships;
owning a preceding ship is not required. Comparison panels show actual cargo,
hull, shield and DOT-bay changes, including tradeoffs.

The initial view fits all four rank-one hulls without scrolling, including short
laptop windows and phone viewports down to 360 by 640. Compact horizontal cards
show the original icon, name, price and unlock status. Their full role and stats
remain in the selected-ship panel. The shorter station strip retains the six rank
buttons; expand its summary to inspect the next upgrade's blueprint details.
Design paths and comparisons open in a separate information window. Later ranks retain normal
scrolling and the three role groups; no rank is hidden behind pagination.

Select any card, including a locked one, to inspect its price, hull, shields,
cargo, build time and equipment bays. The right side is a fixed order panel with
a small original ship image beside its name and price. The requirement, six stats,
vessel-name field, Order button and status fit without scrolling or clipping.
Selecting a ship reads the same authoritative definition and quote, without
loading an animated preview or changing the game's clock, money or equipment.
The information button opens the design path, comparisons, role and yard distance
in a separate window. Escape or controller Back closes that window first.

The fixed panel's construction summary shows the active vessel, assembly phase,
progress, remaining time and waiting count. **Open queue** opens the full saved
queue in a separate window, where waiting orders retain their start delay and
cancellation and launched orders are labelled. A long queue cannot enlarge the
order panel. Narrow or short screens open the selected ship in a focused order
view with **Back to ships**; the catalog remains independently scrollable.
Actual ship construction underneath the yard and its DOT workers still use the
shared in-world painter.
Keyboard and the existing controller navigation activate the same controls.
Selected hull artwork fits a fixed image area beside a wrapping name and price;
the image cannot extend over the requirement or statistics below it.

Upgrade the **facility** to unlock each successive role tier. Freight choices
include early bulk capacity and later industrial or armored hulls. The strongest
combat hull/shield options improve at every rank. Support branches
preserve distinct medical and exploration jobs: the six-DOT Olympic does not
become an obsolete version of an explorer. All ship statistics, prices, default
equipment and mass-based construction times retain their original owners. New
and older saves without facility progress start at level 1.

| Rank | Facility | Upgrade price | Cargo highlight | Combat highlight | Support highlight |
| --- | --- | ---: | --- | --- | --- |
| 1 | Orbital outpost | Included | 50 t runabout | Saber escort | Expedition shuttles |
| 2 | Escort assembly | 10,000 L | 2,400 t Tug Class II | Akuzi heavy escort | Nova / NX survey and exploration |
| 3 | Fleet shipyard | 25,000 L | 500 t Kingston carrier | Ambassador / Vega cruisers | Olympic medical response |
| 4 | Advanced construction | 60,000 L | 900 t Nebula freighter | Akira / Defiant / Prometheus | Intrepid exploration |
| 5 | Capital drydock | 120,000 L | 2,000 t armored freight | Sovereign / Galaxy Dreadnaught | Galaxy exploration flagship |
| 6 | Federation starbase | 300,000 L | Earlier freight designs remain available | Dreadnaught capital ship | Earlier specialist designs remain available |

The next upgrade shows its price and newly available classes. Upgrades are
immediate, sequential purchases within 1,400 units of Earth Heavy Shipyard.
Each saves the nested version-2 `shipConstruction.facility` level and receipt
history; failed verified writes restore the previous level and balance. Earlier
version-1 facility saves retain every Federation blueprint their mass-based
ranks already unlocked. Inspection derives that compatibility without mutating
the save; the next successful upgrade retains the IDs in `legacyBlueprints`.
Progress
survives Continue and flagship changes. Dev upgrades are free but still follow
the same levels. Locked purchases are rejected by the production owner as well
as disabled in the interface. Existing paid orders keep their deadlines and
finish normally, including higher-tier hulls bought before facility progression.

A successful verified upgrade triggers the station rank sequence once. The game's
original skull-and-sword emblem and both Flash Trek / Vexed Mirror wordmarks form
the rank insignia. `shipyard-ranks.js` owns six presentation palettes: gunmetal,
ice blue, reactor cyan, void violet, crimson chrome and obsidian with a crimson
core. SVG compositions retain the source PNG artwork, adding metal framing,
chevrons, blade light and progressively stronger eye/core illumination. The
wordmarks use their original lettering. Brand artwork is decoded before playback.
Each palette also supplies the ship reveal's borders, highlights and controls.
A fixed featured ship (the highest priced newly unlocked class) then appears
above the complete manifest. Each ship's original silhouette blends into full
color with a short plasma release. The complete presentation uses one
4.6-second clock: paused Web Animations are sought from the host's actual RAF
timestamps. Opacity and transforms carry motion; the station canvas is painted
only on preparation or resize. Featured artwork never switches during the reveal.
The stereo sound sequence is built from seven preserved recordings in
`assets/game-sounds/source-material/`: heavy doors and hatches, cargo machinery,
engine rumble, hull contact, a large blast and electrical arcing. Their original
hashes and collection paths are recorded in `provenance.json`. The charge uses
irregular machinery grains and pressure; the impact leads with dry steel contact;
ship unlocks use five mechanical clamp edits; the ending is a heavy chamber seal.
These cues have no oscillator-generated notes, pitch ladder or electronic chirps.
Narrow upper-band whines are suppressed while bass and contact attacks remain.
Each rank has its own charge, impact and seal treatment; higher ranks use slower,
larger material and denser mechanical pressure. The 23 generated 48-kHz recordings
carry their short room reflections inside the assets;
playback adds no live convolution work. The four cue types use the shared sound
mixer, mute setting and visibility gates. The blueprint bank cycles through its
five contact edits without changing the ship IDs or number of unlock events.
Closing or skipping stops sounds and cancels every presentation animation.
`tools/build-shipyard-audio.py --check` validates source and oversampled peaks,
stereo channels, faded tails, source hashes, sustained upper-band tones and every
rank's complete eleven-ship mix before compression. Add `--preview` to export a
full rank-six WAV/MP3 audition under ignored `test-results/shipyard-audio/`.
The sequence stays on its completed reveal until
**Explore new ships**, Skip, Escape or controller Back returns to the new rank's
highlighted cards. Reduced motion reveals the complete manifest immediately,
without animation or a burst of per-ship sounds. The preview before purchase
lists the next rank's price and improvements. Failed saves and Continue cannot
replay a rank sequence or charge again. Presentation cannot purchase an upgrade.

`tests/browser-shipyard-unlocks.py` checks the six original-art emblem treatments,
distinct palettes and pixels, shared clock, stable featured art, all rank/viewport
layouts, preparation cancellation and reduced motion.
`tests/browser-shipyard-audio.py` plays the complete eleven-ship sequence through
the real mixer, checks both output channels and all contact variants, and verifies
that mute and stopping the sequence silence its voices. It also checks that all
six ranks select their own audio profiles.
`tests/browser-shipyard-pacing.py --label before|after` records real browser RAF
intervals, reveal update intervals, callback cost and long tasks using the same
saved 1,200-crew fixture and viewport. It writes raw samples separately from the
summary; these headless browser measurements do not qualify a physical display.

Each order reserves a place in the single assembly cradle. Build time is
`36 + 9 * massClass` simulation seconds. The listed latinum price includes the
yard's materials and standard equipment. Payment is recorded as shipyard revenue;
there is no new currency or withdrawal from reserved civilian freight. Waiting
orders can be cancelled for their full payment. Twenty unfinished orders fit in
the queue. Normal game pauses and hidden tabs suspend the shared game clock.
Leaving Sol does not suspend construction; Continue retains exact deadlines.

The sequence prepares an internal berth, installs delivered structural beams,
fits machinery, welds individual hull plates, tests power and launches. Each
hull has a blueprint derived from its actual silhouette and component family.
Every beam, module and plate has a storage rack, assigned worker, collection
time, delivery path, installation point and welding interval. Materials remain
solid throughout collection, transport and installation. The exterior closes
only after its actual plates arrive; the power test changes lamp emission.

Six original Basic DOTs use `droneSprites.draw`, its real tool-tip coordinates,
and the existing `nativeRepairWork` thruster, welding and spark renderers. DOTs
collect materials, brake at the work, weld along occupied metal, inspect the
finished hull and return to hatches on opaque station geometry. The game's
repair-art owner supplies the same cached sprites through `ensureBase`, retaining
its full optional effects readiness contract for ordinary repairs.

The station's original alpha is composited over the ship and workers. Main and
small-craft berths occupy the interior of its framework. The vessel backs clear
of the lower rails and turns after release; commissioning uses the exact same
final pose. The shared plan and bounded Canvas painter run in the showcase and
game. Animation and inspection cannot charge the player, advance time or
commission a vessel.

The showcase's **Construction** tab includes all 84 non-Dev playable hulls, replay,
pause, playback speed and a progress scrubber. The canvas fills its available
stage and automatically fits the whole yard, workers, deliveries and departing
vessel. Controls remain beside the stage on desktop and accessible above it on
small screens; short windows use normal page scrolling.
Direct links accept `view=construction`, `build=<hull ID>`, `speed=1|2|4|8` and
legacy `zoom` parameters are ignored so earlier close-up links also show the
complete scene. Its generated catalog comes from
the shared definitions and existing artwork catalog:

```sh
node tools/build-ship-construction.cjs
```

On completion the production owner appends one paid, equipped `playerOwned`
vessel to `civilianTraffic.ships`. It records the order ID and a stable vessel ID,
then verifies the save before accepting the commission. Failed saves restore the
order; repeated completion cannot issue another vessel. Existing NPC crews,
markets, funded jobs and identities are retained. No second fleet simulation or
movement integrator is created.

The life owner handles fleet assignments and departure from the assembly area
through existing local routes and saved interstellar journeys. Owned ships keep
their explicit orders instead of receiving random civilian jobs or access
relocation. Their equipment, movement, collision, damage, repair and rendering
owners remain shared. The normal galaxy map includes the owned fleet's systems.

Open **Inventory [I] → Fleet** for the full-width Fleet command screen. Select
ships with their checkboxes, choose a job, choose a destination when requested,
then press **Assign**. Search filters names, classes and current systems;
**Select results** selects only matching operational ships. The destination starts with
**Choose a system…**, rather than silently assigning Sol. Ship cards show actual
artwork, hull condition, current system and job. Ships / Orders tabs give the
roster and assignment controls their own full-width views. Fleet never scrolls:
the roster uses page controls and adapts its page size to the available height.
Narrow or short windows use a compact job / confirmation flow.

Each roster entry has an **Inventory** button, including damaged ships that
cannot accept orders. It opens that vessel's real loadout and cargo inside the
same Inventory window, with **Back to Fleet**, a prominent vessel name, hull,
shield, cargo and speed numbers, and the shared hull preview, equipment slots,
item tiles and inspector. Cargo and bays paginate independently. Desktop keeps
the rig beside cargo/upgrades; small screens use loadout/cargo tabs. All of these
views fit without scrolling.

The fleet roster now has dedicated Ships / Orders views at every size, with
larger rows, two columns when space permits, status filters, natural name/system/
condition/order sorting and a direct page-number control. Selection persists
across pages; **Select results** selects only matching operational ships. Artwork
is requested only for the visible page. A 212-vessel browser fixture checks
paging, search, filtering and phone layouts without rendering the full roster.

**Transfer items** opens an in-window transport panel with both ships' cargo
capacity, paged manifests, search, category filters, quantities and **All that
fits**. Phones show one source manifest at a time while retaining both capacity
summaries. Transfers require intact owned ships in the same system within
1,400 units, with no interstellar transit or funded mining/hauling in progress.
Fitted items must be unequipped first, DOTs must be recovered and operational,
and contracted player cargo cannot leave its delivery. Range and capacity are
rechecked when confirming; the receiving panel lights only after a verified save.

`fleet-transfers.js` owns these atomic logistics requests. Actual equipment
instances move through the shared equipment transfer operation, retaining model,
grade, condition and `readyAt` (with a new ID only for an actual destination-ID
collision). Existing NPC freight/ore, repair reserves and crew funds are debited
in place; additional mixed materials and freight use optional saved
`fleetStores: {version: 1, stacks: {...}}`. Repair deuranium goes into the real
`repairDeuranium` reserve. Shared cargo usage and the NPC work capacity include
stored material/freight weight, so later mining cannot overfill those stores.
Fuel, food and currency retain their existing resource/cargo policies. Transfers
create no economic production or purchase sink. Both owners and inventory tile
positions roll back on failed or throwing storage writes. Older saves need no
rewrite; absent stores are empty. See `fleet-transfers.test.cjs` and
`browser-fleet-transfers.py` for conservation, restrictions, Continue and layouts.

`fleet-outfitting.js` resolves the registered owned holder and delegates fitting,
repairs and refits to the ordinary owners. `weapon-loadout` inventory layout,
move and grade operations accept an optional holder. Device repairs use the
selected holder's device/shield state and the command account's materials.
Paid weapon, engine, shield and other hull refits require a docked flagship and
the selected vessel in the same system within 1,400 units; ongoing mining and
cargo delivery work must settle first. Existing quotes, NEED/HAVE rows, stage
bars and installation effects are shared. Equipment IDs, recharge deadlines,
cargo, damage and saved item positions remain attached to that hull. Verified
save failures restore both its equipment and the command resources. Inventory
can be opened while the flagship is docked, retaining its docking state.

Assignments are **Protect a system**, **Mine resources**, **Raid shipping**,
**Follow me**, **Hold position** and **Travel to a system**. A successful saved
assignment closes Inventory and plays the confirmation cue. Failed assignments
stay open with their error and a rejection cue. Protection patrols
the selected system and engages hostile ships through shared combat. Mining
requires a fitted mining laser and cargo capacity, with no destination selection.
Each miner chooses available asteroids, relocates when a field is depleted, and
finds a funded refinery, including buyers outside the mining system. It claims
real asteroids and sells the ore through funded refinery deliveries. Old saved
mining orders retain active work and use autonomous selection on their next job.
After a real mining sale at a refinery berth, the shared refit owner can buy and
fit the next mining laser or faster engine, choosing the cheapest next tier.
Spending is capped by that ship's recorded mining earnings minus its previous
upgrade spending and the command account's available latinum. Other earnings
cannot increase that budget. Sale proceeds reach the command account; refit
costs use the existing shipyard ledger, and replaced equipment stays aboard in
the locker. `fleetStats.miningEarnings`, `upgradeSpending`, `upgrades` and
`lastUpgrade` persist through Continue. Failed refit saves restore the earned
funds and equipment. Raiding requires a weapon,
disables civilian shipping and transports finite cargo and latinum within range.
Cargo respects the raider's hold capacity and returns to a refinery; local law
can retaliate, including against a raider of its own faction. Real sale proceeds
and stolen latinum enter the player's account. Missing equipment is explained
before the batch can be assigned.

Orders persist through Continue. New orders wait for active mining and cargo
deliveries to settle, retaining asteroid claims, cargo, reservations and deadlines.
Assignments save together; a failed verified write restores the whole batch.
Ambient traffic offers exclude owned ships, preserving their queued command's
deadline and token during warp catch-up. The life scheduler admits at most two
explicit fleet actions per pass from the same event budget, reserving at least
half that budget for ordinary work. Due owned mining and haul steps use this
same bounded admission with their original event timestamp, deadline and escrow;
they cannot finish early or wait behind the entire warp backlog.
New fleet movement decisions use the current time and flagship
system instead of backdating a departure to an overdue pre-warp event.
Queued orders, interstellar follow waits and interceptions have distinct status
text. Explicit raid/protect orders activate a bounded 1,900-unit neighborhood
around the assigned crew, including in another system or while the flagship is
docked. These missions use the same physical steering, weapons, damage and local
defenders as nearby combat. Unassigned distant traffic and map inspection retain
the ordinary analytical policy. Mining and funded deliveries retain their saved
claims, deadlines, escrow and exactly-once payments.
Legacy owned orders join the command index during simulation initialization;
existing captains do not need to reassign their saved fleet after updating.
Existing follow/hold/travel orders remain compatible. Ship purchasing and the
assembly queue remain at Earth Heavy Shipyard. Open **Inventory > Fleet** to
manage commissioned ships.
Inventory arrangement, collectables and delivery pagination are retained.

Follow retains a scheduled retry after a failed cooperative route search. A
formation position inside a planet's clearance zone is replaced with a nearby
clear offset using the common navigation geometry. This saved intent follows
the moving flagship. Assigned escorts retain a bounded 512-unit physical area
even beyond the flagship's nearby chunks. Clear approaches use live rendezvous steering
with the flagship's velocity, rather than braking at successive stale waypoints.
Groups use distinct stations spaced for their measured hull radii, avoiding
overlapping formation rings. Traffic reroutes preserve the next follow update
and recheck detours within 250 ms instead of deferring until route arrival.
Continuous system crossings rebase free escorts in world space without a warp.
Obstructed approaches retain the shared route planner; motion,
collision, equipment speed limits and interstellar journeys retain their owners.
The roster explains when a clear route is pending. `fleet-autonomy.test.cjs`
covers remote combat/loot, local retaliation, saved recovery and moving escorts.
`fleet-convoy.test.cjs` and `browser-fleet-convoy.py` cover eleven-ship departure,
manual flight out of Sol, turning, stopping, mixed hulls and saved formations.

Combat pilots turn and brake before reversing their course. Formation pilots
choose avoidance commands from a simultaneous snapshot, track their stations
with the shared bounded vector engine, and face their actual course instead
of copying the flagship heading. Multi-vector sections retain their defined
nozzle propulsion. Fleet ownership overrides faction and wanted flags when identifying
allies. Escorts hold fire across friendly lanes, including predicted crossings;
a teammate entering after launch triggers a safety abort at the common physical
contact, consuming the shot without passing it through or damaging the teammate.
Obsolete allied locks, retaliation and disputes clear through the existing owners.

New Dev starts assign eleven distinct, equipped free military crews to the
captain and Follow. This retains the 1,200-crew population and 100 medical ships,
their equipment identities and market accounting. Paid freight, journeys,
medical crews and practice casualties are excluded. Continue restores the saved
fleet without replenishing losses. Controlled fixtures can opt out with
`?devFleet=off`. `dev-fleet.test.cjs`, `fleet-combat-safety.test.cjs` and
`browser-fleet-combat-safety.py` cover this setup and actual mixed-fleet combat.

Checks: `fleet-outfitting.test.cjs`, `fleet-follow.test.cjs` and
`browser-fleet-inventory.py` cover selected-holder transactions, rollback,
clipping/paging through 360px layouts, actual Continue and real host-loop Follow
movement, alongside the existing fleet, refit and unified-equipment suites.

**Take command** exchanges the flagship and a nearby fleet vessel. Both hulls,
names, fittings, damage and vessel identities remain owned, and the former
flagship becomes a fleet vessel. Command transfer requires an operational vessel
in the same system within 1,400 units, recovered Dots, sufficient cargo capacity
and no outstanding docking/travel, mining or cargo delivery operation. Failed verified writes restore both
vessels. Other systems retain their existing hull exchange and fitting behavior.

Verification:

```sh
node --test tests/ship-construction.test.cjs
node --test tests/fleet-missions.test.cjs
node --test tests/construction-assembly.test.cjs
python tests/browser-ship-construction.py
python tests/browser-shipyard-progression.py
python tests/browser-shipyard-first-rank.py
python tests/browser-inventory-fleet.py
python tests/browser-fleet-warp.py
python tests/browser-fleet-mining-warp.py
python tests/browser-construction-visibility.py
python tests/browser-shipyard.py
python tests/browser-shipyard-order-panel.py
python tests/browser-unified-equipment.py
python tests/browser-smoke.py
```

The construction browser check prepares every hull, checks actual DOT draws,
traces solid materials between rack and hull, and independently composites the
station artwork over the hull to verify real foreground occlusion. It also
compares five phases, buys two vessels through normal UI controls, reloads
midway, commissions once, issues fleet commands, transfers command and reloads.
These are functional checks, not delivered-frame-rate measurements.

The progression check verifies every offered card's real artwork and icon bounds,
every hull's selected-image bounds, role filtering, fixed order panel, separate
design/queue windows, long ship names at seven window sizes, distinct station rank
pixels, mobile rank presentation, reduced motion, Federation-only build validation,
locked purchases, paid upgrades, double-click protection, failed-save rollback,
controller selection, a newly unlocked purchase, Continue and layouts from
375-pixel phones through desktop windows.

`python tests/browser-crossfield.py` checks the Crossfield's real rank-four reveal,
paid order, commission, command transfer, Inventory artwork and Continue. It also
checks animated pixels at all four damage stages and reuses the shared real weapon
launch/Canvas alignment check for every stage, supported weapon and heading.
