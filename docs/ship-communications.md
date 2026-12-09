# Ship communications

Select an intact civilian, military vessel or company tug with Shift or a click,
then press Ctrl or use **Hail ship [Ctrl]**. Space retains ordinary combat.
The communications console offers greetings, questions about actual assignments,
trade requests and threats. Hostile captains retain their orders. A threat is
remembered for 120 simulation seconds and prevents trade; greetings do not reset
hostility or the threat timer. This timer runs during flight, after ending the hail.

Hailing a disabled but intact ship also offers **Help ship** and **Raid ship**.
Help shows the available fitted repair DOTs and the maximum deuranium cost before
**Launch repairs** commits a saved mission. Meet the casualty within 350 units.
The player's actual DOTs fly to the other hull, consume the player's deuranium at
the shared rate of five hull per ton, and return through the normal repair owner.
Partial supplies allow partial repairs; later replenishment cannot exceed the
accepted mission's resource budget. Failed saves undo the complete launch.
An existing repair mission prevents a second one. Completion resumes the ship's
retained work through its existing civilian or company-freight owner.

Raid opens the same ship's existing inventory, with individual item transfers and
**Take all**. The ship must remain disabled, its shields must be down, and it must
be within 350 units. Cargo, repair reserves, stored trade goods, actual credits
and fitted/spare equipment transfer from their real owners; deployed or destroyed
DOTs stay aboard. Cargo capacity limits each transfer, leaving any excess with
the casualty. A rejected save restores all goods, credits, equipment and ledgers.

Threats can provoke an armed crew into attacking, produce a refusal, or lead to
an offer of cargo, spare equipment and/or credits. The crew compares current hull,
shields and fitted weapon strength with the player's ship, alongside its saved
caution and aggression. Damaged or outmatched crews are more likely to surrender;
repeated demands increase the chance that an armed crew fights back. The saved
per-contact random state advances once per committed demand, so reloading an
outstanding demand does not generate another reward or reroll that demand.

Use **Take offer** within 350 units to accept the actual listed goods for free.
**Demand more** can be used before or after acceptance. A renewed demand can replace
an earlier offer or cause an attack. Offers expire after 120 simulation seconds,
survive save/reload, and are checked against the same ship generation and current
stock. If only part of the goods fits, the remainder stays in the offer; credits
already accepted are removed from it. A withdrawn or accepted offer cannot be
collected again. Repair reserves, fitted equipment and deployed DOTs stay aboard.

`npc-lives.takeCommsOffer` settles these gifts through the existing reversible
inventory owner. Surrendering delivery cargo uses the cargo owner's seizure
boundary, releasing its former buyer's escrow and preventing a later delivery
payment for stolen goods. Company freight uses `sol-economy.surrenderCargo`, with
exact fractional cargo and assignment quantities. Failed verified writes restore
the offer, both holders, item identity, layouts, commitments and ledgers.

An attacking response saves a bounded `combatPending` reference and the crew's
`commsHostility` intent. The console closes immediately. On resumed physical time,
`civilian-traffic` consumes the intent through its existing retaliation controller;
ordinary motion, weapon ownership, recharge, collision and damage still execute
the attack. Combat suspension retains valid working cargo and jobs. No damage is
applied by the conversation, and unarmed or disabled crews cannot invent weapons.

The console displays the latest crew reply. Accepted trade opens a separate
exchange with the same item rows and direct Buy / Sell buttons as planet markets.
Choose 1, 5, 10 or Max units; each action shows its quantity and total latinum cost.
Max rechecks stock, funds and receiving cargo space for that specific action.
Equipment always trades one owned copy at a time. Goods and spare equipment have
separate tabs; fitted hardware and reserved goods are omitted from the exchange.
Item page size adapts to the available window height, with previous/next buttons
instead of scrolling panels. Conversation returns to the crew's latest reply.
Conversation actions occupy fixed rows, with a reserved offer row and a fixed
status footer. Changing replies, showing or accepting offers, and switching from
Threaten to Demand more keep all action buttons in the same position.

During an active fight, **Request trade** is disabled and the Threaten / Demand
more button becomes **Apologize** in the same position. Combat is recognized from
retaliation, responding defence orders, pending threat aggression and actual
recent weapon launches, including the player's first shot. The transaction owner
also rejects trade during the fight, including requests made outside the console.

Apologies can be accepted or rejected. Crew caution, aggression, damage, relative
strength and the player's recent threats and extortion affect the saved roll.
Rejection leaves the fight running. Acceptance records a ceasefire for that
ship's regional faction and responding ships; independent ships use their actual
ship identity. Other factions and NPC-versus-NPC fights are retained. Standing
and existing payments are unchanged. Valid interrupted jobs resume through their
existing owner, and separated hulls recall through the existing controller.

Accepted ceasefires clear the relevant defence alert, retaliation and pending
aggression, and cancel both sides' already launched shots in that engagement.
Weapon charge is not refunded. The shared firing owner prevents automatic fleet
fire during the ceasefire. A new actual player attack breaks the agreement and
can restart normal defence and retaliation. Ceasefires survive Continue; the
verified acceptance includes a pending cleanup record so interrupted saves cannot
restore fighting ships without replaying the stand-down before resumed combat.

`ship-comms.js` owns contact references, dialogue, consent, manifest policy and
quotes. References include the real category, ship ID and life generation to
prevent contacting a replacement crew through a stale selection. Hails require
sensor contact within 1,800 units; trade additionally requires 350 units, intact
operational ships, rejoined hull sections and a consenting captain.

`npc-lives.tradeWithPlayer` settles each transaction against real player latinum,
crew credits and owned stock. `fleet-transfers.stage` supplies a reversible
inventory operation; typed equipment transfers use `nativeShipEquipment.transfer`
and preserve identity, condition, upgrades and recharge. Imported goods enter the
existing `fleetStores.stacks`, without replacing a crew's working cargo or task.
No merchant ships, market inventories or money are created for this feature.
Prices use existing goods/mineral/equipment values with a buy/sell spread.

Fitted hardware, deployed DOTs, delivery cargo, player contract goods and crew
repair reserves cannot be sold. Unspent job purchasing commitments remain
unavailable to voluntary trade. Stock, both balances and receiving cargo capacity
are rechecked at settlement. A failed verified write undoes inventory, payment
and arrangement changes. Mode-separated save ownership remains unchanged.

Ordinary ship hails use the first Flash game's one-based `trdtxt` IDs.
`ship-hail-dialogue.js` includes 77 greetings, including 19 beyond the original
73-entry draw. The crew ID, category and life generation select a stable reply
even for older saves. A cargo scan can take precedence on opening; Greet still
returns the crew's greeting. Cargo scans and trade previews use real stock,
free space and uncommitted credits. The scan does not authorize a sale.

Withhold IDs 2, 4, 7, 11, 13, 14, 22, 23, 33–35, 46, 47, 61, 68, 77 and 91
until their quests, access rules, venues or transactions are playable. The
Blender fleet sighting (12) requires a populated Dominion system. The attack
warning (40) also requires hostile local standing. Iconia's artifact lead (39)
already points to a collectible.

**Talk to captain** opens a typed channel. The bundled JavaScript rules run on
Send and use ship-specific cargo, mission, destination, faction, hostility and
unlocked collectible clues. The cargo and clue topics survive a verified save,
are keyed to the ship's life generation, and are checked against current stock
and recovery state on follow-ups. The shared 40-entry log keeps recent turns.
Asking for a price is informational. Use Request trade to complete a sale or
the surrender controls to accept an offer. Direct threats and apologies use the
same consequences as the buttons. An unsuccessful save keeps the typed draft.

A crew's category, ID and life generation also select a permanent speaking
style. The classic, trader, deckhand and storyteller deliveries share the same
cargo, location and event facts. Each of the 77 greetings has a second beat.
The artifact dialogue draws from the 24 real collectible sites. The speaker
keeps the same style in a trade preview, a typed follow-up and a later hail,
including when recalling a journal entry from an older save.

A captain gives the home port from their saved base on the first home question.
That answer survives a transfer to another operating base. Their feelings about
home follow the same crew across visits. Work and destination answers use the
current assignment. Completed player dealings record the flag flown at the
time. A crew keeps one encounter per flag beyond the short journal. An older
log with no flag still supports personal recognition.

Common questions use the built-in text rules immediately. Opening the typed
channel starts a single-threaded, same-origin MiniLM sentence matcher in a
worker when supported. Data Saver skips it. Once ready, the matcher can route
an unfamiliar phrase to an authored answer. It receives only the current
question. Its topics are read-only. A low-confidence match, slow response or
unavailable download falls back to the regular dialogue. The first model
download is about 34 MB including the tokenizer and one WebAssembly engine.

For a local checkout, run `python tools/prepare_captain_language.py` once
to install the pinned assets. The publisher performs the same step before
creating the deployment receipt. Source URLs, byte lengths and SHA-256 hashes
are in `captain-language/assets.json`. Run the typed browser test with
`--captain-chat --captain-model` to exercise an offline paraphrase after loading.

Run the dedicated end-to-end typed conversation test with
`python tests/browser-ship-comms.py --captain-chat`. Append `--webkit` to
exercise touch controls with the iPhone device profile. The Chromium scenario
uses 4× CPU throttling during the conversation. Both test offline replies,
persisted follow-ups, failure recovery and viewport sizes.

Contact memory and the latest 40 communication records live in the additive
`state.shipCommunications` version 1 document; no migration is needed for older
saves. Greeting and threat responses are saved immediately and roll back on a
failed write. `ship-comms-view.js` owns presentation, focus containment and inert
background restoration. Its active state joins the shared simulation pause gate
and emits `native-flightgatechange` checkpoints on opening and closing.
Pause-menu's capture handler routes Escape to the communications owner. Opening
the console clears held weapons and flight input; ending it restores focus.

Checks: `node --test tests/ship-comms.test.cjs`,
`node --test tests/player-ship-assistance.test.cjs tests/ship-looting.test.cjs`,
`python tests/browser-ship-comms.py`, `python tests/browser-ship-extortion.py`,
shared fleet transfer/equipment, targeting,
combat controls and inventory browser regressions.
