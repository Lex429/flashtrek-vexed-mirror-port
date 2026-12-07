# Cloak tools

Orbital shipyard **Tools** sells the Cloaking Device (model 22, 13,500 latinum),
Phase Cloaking Device (`phase-cloak`, 48,000 latinum) and Tachyon Field Generator
(model 24, 8,000 latinum).
Purchases use the ordinary verified shipyard transaction and go to the locker.
Fit each device to an ability bay in Equipment or Inventory. They use the
existing catalog artwork, saved equipment identities and instance cooldowns.
Planet shops continue to sell cargo and supplies only.

**Cloak [K]** toggles the best fitted cloaking device; the advanced phase device
takes priority if both types are fitted. The regular device costs 5 antimatter
to engage and 1 per simulation second while active. The phase device costs 15
to engage and 2 per second, with a 10-second recharge after decloaking.
Multiple devices do not stack. Both use the installed showcase's cinematic
camouflage: a ship-specific distortion wave masks the hull and its lights,
leaving background refraction, a faint shimmer and flickering damaged sections.
Faction colours, field origins and transition durations come from the same
showcase signatures, including the reverse sweep when decloaking.
The gameplay version adds a brighter narrow wave front, a soft trailing field,
finer refraction strips and a brief glint at the field emitters. Your ship and
owned fleet retain a 16% translucent hull plus a thin, gently shimmering rim
while fully cloaked, making their position and heading easier to read. Other
cloaked hulls keep the original 1.8% visibility floor. These visual differences
never affect sensors, target locks, damage or collisions.
Shields are lowered and passive shield recharge pauses. Decloaking restores
only the stored shield charge, capped by the current fitted shield system.
Explicitly raising or repairing shields reveals the ship and retains that
legitimate charge. Cloaking cannot refill shields or transfer them to a new hull.

Cloaking breaks existing guidance and prevents new enemy locks. Hostile crews
search the departure position rather than tracking the hidden ship. Cloaked
contacts are excluded from ordinary target selection and radar. Hulls remain
in the shared spatial owner. Any actual ship contact immediately reveals a
regular cloak, even with zero closing speed and no hull damage. Ordinary
cloaks still collide with rocks, ships and fragments.

The phase device passes through ships, asteroids and physical fragments without
impulses, collision damage or a contact reveal; nearby traffic does not dodge
its hidden hull. It retains normal flight, the refracted visual outline
and the same sensor concealment. It does not grant weapon or plasma immunity:
launched beams and unguided shots can still hit both cloak types. Tachyon scans
can reveal either type. On manual or forced decloaking, `ship-systems.clearArrival`
selects nearby surface-free space before restoring the solid hull. Relocation
uses the existing shared owner so neither collisions nor interpolation sweep
across the crossed obstacle. Fuel exhaustion, damage and stowing equipment use
the same re-entry path.

Firing, starting a valid mining operation,
hull damage, fuel exhaustion, stowing the device or changing hulls reveals the
ship. Docking, transit, split ship sections and spore phasing also end the cloak.

**Tachyon [J]** costs 10 antimatter and reveals cloaked ships within 900 units.
Affected devices cannot re-engage for at least 8 seconds. The pulse deals no
damage and creates no crews or equipment. Ordinary cloak recharge is 50/13
seconds after decloaking; tachyon recharge is 150/13 seconds, matching the
catalog's legacy recharge units. Readiness stays on each owned instance.

`ship-cloak.js` owns ability intent, fuel and saved activation state. Definitions
publish independent `cloaked` and `collisionPhased` fields. Neither cloak sets
`targetable:false`, removes the spatial contact or uses Spore's full `phased`
damage immunity. Combat, damage, fitting, motion and rendering retain
their shared owners. Pause freezes fuel, recharge and fading. Continue preserves
the active cloak, stored shield charge and equipment without charging to engage
again. Calendar transit decloaks the player before advancing time.

The presentation source was imported on 2026-12-06 from the actual installed
reference at `http://127.0.0.1:7788/html-games/flashtrek-broken-mirror/`:
`cinematic-cloak.js` and `cloak-signatures.js`. The renderer exports
`CinematicCloakRenderer`, allowing the opening film's older `CinematicCloak` API
to coexist. It retains the original showcase rendering as its default options;
gameplay selects the enhanced appearance and the appropriate observer visibility.
The repository's archived showcase still has
the older presentation, so it is not the source for the requested animation.

`ship-cloak.presentation` maps the actual hull type, health percentage and saved
`cloak.change` into the showcase's owner format. `set` and `snapshot` retain the
showcase's easing, damage-dependent durations and smooth mid-transition reversal.
New saved transitions include their duration in seconds; old saves retain their
original 1.4-second duration. The bootstrap/travel worker loads the same timing.
`ship-effects.paintShip` routes the normal hull and running lights through the
showcase's `render` callback. Shield/contact surfaces remain on the main canvas;
sprite/hull batches are flushed and the captured body uses ordinary Canvas
painting. The renderer receives the interpolated flight pose, zoom, current
background and simulation time, with no extra animation loop or physics owner.

Tests: `tests/ship-cloak.test.cjs`, `tests/browser-ship-cloak.py` and
`tests/browser-cloak-showcase.py`, plus equipment, mining, spore-drive, faction
defence, tactics and pose-cache regressions. Run the parity test with
`--reference http://127.0.0.1:7788` to compare source and pixels with the actual
installed showcase. It checks 80 exact rendered images across Federation,
Romulan, Klingon and Borg hulls, damage flicker, cloak/reveal, zoom, rotation and
canvas transforms in the original showcase mode. It also measures the enhanced
owner/NPC visibility, verifies the actual game integration, owned-fleet styling,
fixed-clock pixel stability and moving shimmer for the four factions. Painting
must leave the saved state unchanged. Public timing functions and the signature
metadata continue to match the installed showcase.
