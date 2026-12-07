# Cargo transport and floating storage containers

In Inventory, select stored equipment, supplies, minerals or trade freight and
choose **Transport Out**. Stacks have a quantity field and **All** control.
The belongings move into a sealed storage container beside the ship, freeing
the inventory tile when empty and releasing their ordinary cargo weight.
Fitted equipment must first be unequipped; assigned Prometheus weapons and
delivery-contract cargo remain protected.

Close Inventory to see sealed containers with no contents labels. Tap **Shift**
or click a container to identify it. Selection uses the ordinary ship/asteroid
target square, contents name, quantity and hull meter. Unselected hover titles
and accessible labels remain generic. Clearing the lock hides the contents again.
Press either **Ctrl** key, double-click, or use **TELEPORT [CTRL]** to recover the
selected container within 350 global world units. Quick Shift taps cycle targets;
holding Shift clears the lock. Ctrl still mines a selected asteroid. Inventory
and text fields never activate flight shortcuts.

**Space** fires the actual fitted weapon at a selected container. Containers have
three hull points and no shields. Firing retains normal range, arc, recharge,
interception and projectile travel; an intervening object can receive the shot.
Destroyed containers and all contents are permanently removed after a verified
save. Destruction grants no ore, money or replacement equipment, and Continue
cannot respawn the container. Holding Space stops when that target disappears.
If only part of a stack fits, the remainder stays in that same container.
Automatic mining transport never collects these deliberately stored belongings.
Containers do not expire. Their saved global positions survive travel and Continue.
All dropped belongings use the generated sealed-container PNGs, including weapons,
drones and other equipment; no loose equipment artwork is shown in space.

`cargo-containers.js` owns version-1 `state.cargoContainers` with a monotonic
`nextId` and `items` array. Each record retains its source inventory key, display
name, amount, original system and a global motion pose timestamped with the
shared simulation clock. A pure sample uses `ship-motion.step` for gentle coast
and tumble; pause and hidden-tab gates retain the shared clock's behavior.
Rendering neither integrates saved state nor grants items. Containers register as
lightweight destructibles through `ship-systems.js`, with pure global pose samples.
They participate in shared weapon queries without becoming fleet actors, NPC jobs,
ship physics entries or galaxy inspection rows. `refreshDestructibles` publishes
membership/health changes without rebuilding ship membership.

`ship-damage.apply` computes damage on a transaction draft with ship hardware,
publication and feedback disabled. The cargo owner commits hull/contents changes
through the verified save writer, then requests the existing shared hull sparks,
explosion and sound. A failed write retains the previous hull and belongings.
Saved optional per-container `hull` defaults to three for older records; the root
`destroyed` count records completed losses without changing version-1 compatibility.

Equipment stays in an empty version-2 equipment holder with `storageContainer:true`.
The shared `weapon-loadout.transfer` owner moves the actual instance and preserves
condition, upgrades, drone damage and absolute recharge deadlines. Empty holders
never receive starter equipment or enter the ship registry. Storage transfers
allow destroyed, stowed DOTs without reviving them; deployed/mission DOTs cannot
be stored. Ordinary ship looting retains its existing eligibility rules.

Supplies retain their original reserve keys, raw minerals remain raw, and freight
retains its goods ID. Recovery follows `nativeShipEquipment.cargoUsed` and the
existing Dev starter-kit allowances, including weightless strategic reserves.
An explicit transport performs one immediate verified save through the existing
normal/Dev save owner. Failure rolls back both ownership sides, quantities,
container membership/IDs and the inventory arrangement. Old saves need no rewrite;
the additive field is created on the first successful drop.

`cargo-containers-view.js` supplies nearby clickable/keyboard-accessible container
markers and the actual ore transporter renderer through the host's existing frame
loop. `nativeAsteroidCombat.drawTransport` draws the same alpha-sampled light points,
sprite dissolution and flare for ore and container artwork. Recovery keeps the ore's
650 ms hold and 1,350 ms dematerialization; newly dropped containers play the shimmer
in reverse over 1,350 ms when flight resumes. Bounded, transparent canvases follow
the global pickup position through camera motion, and partial recovery reveals the
same container with its remaining contents after the effect. The shared simulation
clock pauses all transport effects with Inventory, pause and hidden tabs. Failed
saves never start an effect. Hover and keyboard focus light the artwork without a
background box. Offscreen containers request no artwork. Reduced motion removes the
effects and artwork rotation. Inventory contains the quantity controls and reports
validation/save failures through its existing status message.

Artwork is in `assets/cargo-containers/`: cyan-latched equipment crates and amber
resource canisters. Both were generated with the built-in image generation tool,
then copied into the project with their original RGBA transparency. Exact prompts
and provenance are in `assets/cargo-containers/generation.json`.

Validation: `node --test tests/cargo-containers.test.cjs tests/ore-rendering.test.cjs` covers conservation,
partial recovery, equipment identity/condition, damaged drones, failed writes,
global coordinates, shared pause time, reload, contract/fitting protection and Dev
capacity rules. `python tests/browser-cargo-containers.py` exercises real Inventory
buttons, both generated images, floating markers, Continue, recovery, partial
capacity, phone controls, keyboard interaction and failed-save rollback. It also
checks the shared ore renderer in both directions, actual canvas pixels, transparent
hover styling and pause/resume with the shared clock. Real keypresses cover both
Shift keys, hold-to-clear, Ctrl teleport, Inventory modifier guards, hidden contents,
the shared target frame, actual Space fire, destroyed-target hold cancellation and
destruction persistence. Targeting unit coverage is in
`tests/player-targeting.test.cjs`; cargo descriptors use shared weapon eligibility
and collision queries without entering the NPC or ship actor collections. Evidence
is written under `test-results/cargo-containers/` and is not committed.
