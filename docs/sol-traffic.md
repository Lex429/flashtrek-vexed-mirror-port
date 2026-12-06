# Sol traffic

Normal and Dev games share the same small Sol NPC roster: six resident crews,
including one Olympic medical ship, alongside the nine existing company cargo
tugs. Player-owned ships and temporary medical responders are additional.
The galaxy still has 840 NPC crews, including 70 medics; the reduced Sol share
is allocated to other inhabited systems.

`sol-traffic.js` permits common Federation hulls sold by Earth's shipyard at
facility levels 1–3. Named variants, foreign ships, dreadnaughts and advanced or
experimental level 4–6 hulls do not join the ambient Sol fleet. This policy
does not restrict the player's purchases, equipped hull or owned fleet.
Initial residents use Saber, Centaur, Excelsior, Nova, Aries and Olympic hulls.
Later berth commissions may use other approved common hulls.

The existing population and traffic owners create the crews. The life owner
filters delivery, mining, supply and patrol destinations before reserving goods
or money. Sol patrol crews stay local; residents doing ordinary commercial work
can return. Other regional fleets do not choose Sol as a new destination.
Sol's medic stays on local coverage; allowed regional medical crews can still
respond to genuine distress calls in Sol. Initial corridor casualty placement
does not bring additional crews into Sol or take its residents away.

On Continue, excess or unsupported Sol crews receive another inhabited operating
base and leave through real saved journeys. Inbound crews turn away at their
actual galaxy positions. The life owner cancels affected incoming contracts and
releases their reservations; cargo already bought stays aboard. Existing funded
outbound trips continue. Wallets, hulls, equipment, identities and market stock
are preserved. Owned ships, active repairs, disabled crews and combat responders
are protected; deferred departures are checked every five simulation seconds.
Nothing is hidden, deleted or replaced with a different hull to reduce clutter.

The saved `civilianTraffic.solFleet` stores resident identities and the next audit
time. Both the game and startup worker load this policy. Tests are
`tests/sol-traffic.test.cjs` and `tests/browser-sol-traffic.py`; the browser test
covers worker startup, normal and Dev games, old-save Continue, possessions,
continuous journey positions and repeated reloads.
