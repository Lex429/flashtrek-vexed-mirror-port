# Losing target contact

Prometheus separation and Crossfield teleport/phase release confuse former
pursuers for six seconds of simulation time. They search the last known world
position instead of following the actual ship. Prometheus's player hull and all
three possible section IDs share the same loss, including after a pilot change.
Owned/NPC sections inherit a carrier's lost contact as observers too.

`combat-shots.breakLocks` owns both launched guidance loss and the optional
reacquisition interval. It captures existing attackers from live/recent shot
events, saved retaliation/dispute pairs and faction defence orders. It does not
scan or create a fleet, erase hostilities, cancel paid work or reset weapons.
Ships that did not have contact are not put into the extended search interval.
Crossfield retains its original 0.9-second disruption for those new observers.

The capability durations live in definitions: `sporeDrive.reacquire` and
`multiVectorReacquire`. `weaponCombat.lostContacts[targetId]` stores version 1,
system, `at`, `until`, the last known pose and the affected observer IDs. Readers
perform direct target lookup; expired entries are pruned at the next lock break.
Pause and saved continuation use the existing simulation clock. Old saves and
old Crossfield `last.lostUntil` records remain readable without migration.

Held phase saves its prior observer IDs in `sporeDrive.phase.observers`. Release
renews their search from the original departure pose even when the original
encounter or projectile has expired during the hold. The saved last-jump marker
`trackingVersion:1` distinguishes the scoped interval from older global delays.

`firingStatus` and `fireFor` use the same shared gate before consuming charge.
`perceivedTarget` supplies independent poses to civilian tactics, Prometheus
tactics and faction approach orders. Civilian search uses ordinary orbit intent
and shared motion; live projectile evasion and cargo/medical survival take
precedence. Tactical command reuse invalidates immediately on contact loss and
expiry. Incoming projectiles continue unguided through the physical collision
owner; old beams keep their departure aim. The ability grants no damage immunity.

Regression coverage: `spore-drive.test.cjs`, `prometheus-tactics.test.cjs`,
`tactical-cadence.test.cjs`, `civilian-tactics.test.cjs`, faction defence,
Prometheus ownership/loadouts and the real-control `browser-spore-drive.py` and
`browser-prometheus.py` checks. Include long phase holds, unrelated observers,
pilot switching, pause, JSON continuation and unchanged owned equipment.
