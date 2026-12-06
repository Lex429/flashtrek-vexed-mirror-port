# Cargo transport and floating storage containers

In Inventory, select stored equipment, supplies, minerals or trade freight and
choose **Transport Out**. Stacks have a quantity field and **All** control.
The belongings move into a sealed storage container beside the ship, freeing
the inventory tile when empty and releasing their ordinary cargo weight.
Fitted equipment must first be unequipped; assigned Prometheus weapons and
delivery-contract cargo remain protected.

Close Inventory to see the containers. Each marker displays its contents and
quantity; selecting it within 350 global world units transports belongings aboard.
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
Rendering neither integrates saved state nor grants items. Containers are cargo
pickup markers, not additional ships or NPC encounters.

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
hover styling and pause/resume with the shared clock. Evidence
is written under `test-results/cargo-containers/` and is not committed.
