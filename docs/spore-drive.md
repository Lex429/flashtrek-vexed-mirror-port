# Crossfield tactical spore drive

Crossfield Class 450 has an intrinsic spore drive. Press **V** with a ship locked
to jump behind its heading and face it. Without a ship lock, V jumps away from a
recent attacker, or ahead along the nose if there is no attacker. **Shift+V**
forces escape while retaining the lock. Each jump consumes four antimatter and
recharges for three seconds of active simulation time. A compact V/B / SPORE row
beneath shields and hull shows readiness and recharge.

Hold **B** to disappear and steer a translucent phase image with the ordinary
flight controls. Release B to materialize at that position and heading, retaining
flight momentum. If the image overlaps a ship, asteroid or planet, release uses
nearby clear space. This mode shares V's 2,400-unit tactical range, four-antimatter
cost and three-second cooldown; the cost is paid once at entry and cooldown
begins at release. While held, the bar shows remaining reach and PHASE/RANGE.

The phased ship has a saved world pose but no physical surface. Definitions
derive `phased` and `targetable`; spatial queries, damage, contacts, hostile
tracking, firing and transport honor that shared state. The same motion owner
integrates controls without traffic deflection or environmental currents. Other
ships, launched shots and their jobs continue normally. There is no separate
preview fleet or duplicate motion model. The preview remains visible at 26%
opacity while held; only entry and release play the disintegration/assembly.

Release, focus loss and opening menus settle once through the shared relocation
owner. Loading a save captured while B was held also settles the saved phase at
clear space, preserving equipment and cargo. No collision sweeps through the
traversed route or old contact history. Firing and mining require materialization.

`ship-definitions.js` owns the capability profile; `spore-drive.js` chooses a
bounded clear arrival using shared world queries. `ship-systems.relocate` handles
local coordinate offsets, velocity rebasing, previous poses, spatial publication
and interpolation reset. No collision sweeps across the jump route. Arrival
preserves speed along the new heading and accepts normal physical contacts.

`combat-shots.breakLocks` releases launched guidance, retains projectile momentum
and freezes old beam aim/source positions as appropriate. Those shots continue to
query real physical contacts. Former pursuers lose their lock for six simulation
seconds after a jump or phase release and search the departure position. Their
actual prior shots, active encounters and defence assignments identify them;
new observers retain the original 0.9-second arrival disruption. Held B remembers
the former pursuers and renews their six-second search on release, even after a
long hold. Shared firing admission rejects relocking before spending charge.
NPC identities, funded work, cargo, equipment and health are retained. See
`target-reacquisition.md` for the shared saved contact-loss contract.

The version-1 `state.sporeDrive` record stores the cooldown and last jump in
simulation seconds, including the brief reacquisition window. Old saves need no
migration. Presentation derives from this record: a perspective barrel roll,
actual hull-alpha disintegration, blue electrical fractures, silhouette-sampled
spores and reverse assembly. The camera retains departure for 180 ms while the
physical ship immediately moves to arrival. All world rendering shares that
temporary camera; it never changes collision or aiming. Arrival presentation
follows the moving player and blends into the ordinary lit hull by 740 ms.

`spore-dissolve.js` prewarms a bounded 320-square WebGL surface, the current
damage-stage texture and at most 280 opaque artwork sample points before input.
Animation does no image readback or texture uploads. A clipped source-tile
fallback retains actual disintegration after context loss. Reduced motion
disables the barrel roll and departure camera hold. Artwork, physical debris and
ship damage are unchanged. The completed visual tail lasts 880 ms; controls,
cooldown and collision always remain owned by the simulation.

The short recorded spatial rupture uses the shared sound mixer and mute/pause
gates. Rebuild/check its source hashes, onset, peak and tonal profile with
`python tools/build-spore-audio.py [--check]`.

Validation:

- `node --test tests/spore-drive.test.cjs tests/flight-feel.test.cjs tests/game-sounds.test.cjs`
- `python tests/browser-spore-drive.py`: real keys, pending beam, escape, held
  fire, gates, save/Continue, matched full-fleet RAF samples and three live jumps.
- `python tests/browser-spore-disintegration.py`: real pixels across all four
  damage stages, perspective roll, every transition, immediate physical arrival,
  unchanged health, no jump-time preparation, context-loss fallback and reduced
  motion. Phase screenshots use an explicitly controlled functional clock.
- `python tests/browser-controlled-phase.py`: actual B hold, W/A steering,
  transparent preview, passage through a real hull, incoming shot, safe release,
  menu/focus interruptions and recovery of an active-phase save with owned fitting.
- For a fresh before/after measurement, run `--baseline` before changing code.
  The fixture and raw timestamps remain in ignored `test-results/spore-drive`.
  Controlled functional-clock screenshots are separate from real-RAF samples;
  headless measurements do not qualify a physical monitor refresh rate.
