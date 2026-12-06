# Crossfield tactical spore drive

Crossfield Class 450 has an intrinsic spore drive. Press **V** with a ship locked
to jump behind its heading and face it. Without a ship lock, V jumps away from a
recent attacker, or ahead along the nose if there is no attacker. **Shift+V**
forces escape while retaining the lock. Each jump consumes four antimatter and
recharges for three seconds of active simulation time. The HUD shows readiness.

`ship-definitions.js` owns the capability profile; `spore-drive.js` chooses a
bounded clear arrival using shared world queries. `ship-systems.relocate` handles
local coordinate offsets, velocity rebasing, previous poses, spatial publication
and interpolation reset. No collision sweeps across the jump route. Arrival
preserves speed along the new heading and accepts normal physical contacts.

`combat-shots.breakLocks` releases launched guidance, retains projectile momentum
and freezes old beam aim/source positions as appropriate. Those shots continue to
query real physical contacts. Shared firing admission prevents new locks for
0.9 seconds; civilian tactics pursue the departure position during that interval.
NPC identities, funded work, cargo, equipment and health are retained.

The version-1 `state.sporeDrive` record stores the cooldown and last jump in
simulation seconds, including the brief reacquisition window. Old saves need no
migration. Presentation derives from this record: bounded canvas rings, spinning
ship artwork and curved spore filaments, with reduced-motion support and no
texture creation on the trigger frame. Camera/starfield history resets on a jump.

The short recorded spatial rupture uses the shared sound mixer and mute/pause
gates. Rebuild/check its source hashes, onset, peak and tonal profile with
`python tools/build-spore-audio.py [--check]`.

Validation:

- `node --test tests/spore-drive.test.cjs tests/flight-feel.test.cjs tests/game-sounds.test.cjs`
- `python tests/browser-spore-drive.py`: real keys, pending beam, escape, held
  fire, gates, save/Continue, matched full-fleet RAF samples and three live jumps.
- For a fresh before/after measurement, run `--baseline` before changing code.
  The fixture and raw timestamps remain in ignored `test-results/spore-drive`.
  Controlled functional-clock screenshots are separate from real-RAF samples;
  headless measurements do not qualify a physical monitor refresh rate.
