# Faction shipyards

Every government with authored territory has a physical dockable service yard.
There are 17 stations covering 16 governments; the Earth Empire retains both
Mars and its Imperial yard at Epsilon Indi. Placeholder governments without any
territory receive no invented systems. Existing station IDs and offsets stay intact.

| Government | System / station |
| --- | --- |
| Earth Empire | Sol / Mars Orbital Shipyard; Epsilon Indi / Imperial Shipyard |
| Klingon Empire | Hof-Maso Fleet Yard |
| Cardassian Order | Cardassia Prime / Cardassia Fleet Yard |
| Bajoran | Bajor / Bajoran Refit Yard |
| Vulcan Command | Vulcan Orbital Shipyard |
| Romulan Empire | Romulus Naval Yard (also accessible from the Remus coordinate view) |
| Ferengi Alliance | Ferenginar Exchange Yard |
| Andorian | Andoria / Andorian Fleet Yard |
| Delpin | Delpi Shipyard |
| Lysian | Lysia / Lysian Service Yard |
| Tholian Syndicate | Vintaak Tholian Salvage Yard |
| Independent | New Switzerland Civilian Shipyard |
| Dominion | Blender / Dominion Fleet Yard |
| Borg | Vex / Borg Refit Nexus |
| Pirates | Pirates Haven Salvage Yard |
| Orion Syndicate | Orion Syndicate Shipyard |

Find the local station's gold service square on the radar. Click it to contact
the yard, or click the station in space. Fly within 1,400 units of the service
berth and request docking. The existing controller physically approaches the
berth, clamps the ship and opens upgrades, weapons, shields, materials and the
current build. Paid thruster improvements and hull refits use the same verified
atomic transactions. Undocking physically clears the berth. Docked and partly
completed approaches survive Continue.

The map's **Stations** icon shares the 40-pixel left category rail with Asteroids.
Its small floating menu contains only type toggles: shipyards, construction yards
and stations. It has no named facility list. Selecting a facility's map icon
updates the existing destination footer with its name, services, distance, system
and standing. The existing **Cruise to**, **Warp to**, **Select for navigation**
and marker buttons operate on that facility; no separate station detail card or
travel controls are created. Navigation tracks the exact station, and a saved
map marker uses its stable station ID rather than its parent planet's ID.
Each facility remains individually selectable at galaxy scale; nearby icons fan
out with leader lines. Dev exposes all 21 facilities; ordinary games retain system
discovery. Counts describe existing facilities, not new settlements.
Browsing, selecting stations and changing type filters preserve the chart's
viewport and camera. Type filters change visibility without clearing the selected
destination. L1 opens Asteroids and R1 opens Stations; their filter menus share
the same space. Selecting a planet or system replaces the selected station.

`station-navigation.js` reads existing registry/catalog positions without artwork,
physics activation, crew creation or market initialization. Its optional saved
`stationNavTarget` references one stable facility ID. Explicit tracking uses the
existing navigation bridge, verified mode-separated save owner and radar guidance.
Station, asteroid and ordinary navigation commands replace one another's targets;
no docking, cruise or teleport occurs when tracking. Romulus/Remus resolve the
same physical yard across either legacy coordinate frame. `map-stations.js` owns
the menu and markers; station catalog bodies receive one map marker each.
`map-selection.js` owns the shared runtime selection for the chart and radar.
Both maps retain the same stable object reference when the chart closes. Radar
clicks select charted bodies and scanned rocks in the chart too; existing yard
contact actions remain available. Selecting a marker changes no flight order,
resource, simulation clock or save field. Existing saved navigation targets supply
the initial highlight when a world is restored. Distant selections have a matching
marker and direction indicator at the radar edge. `map-markers.js` provides the
same SVG/Canvas silhouettes, mineral colors and selection-ring color to both views.
Run `map-selection.test.cjs`, `radar-presentation.test.cjs` and
`browser-linked-maps.py` when changing this shared presentation.
`native-navigation.js` resolves station IDs through that same catalog, using the
existing cruise/warp distance and fuel rules. Saved cruises retain the optional
`localCruise.station` ID alongside the legacy parent body; transit receipts retain
`destinationStationId`. Both cruise stops and warp approaches use the facility's
actual position and size, without landing on its parent planet. Movement, time,
fuel and durable commits remain with their existing owners.
The existing Warp button shows its antimatter cost, with a compact fuel gauge
above it. The gauge shows current stock against the required load, marks the
launch minimum and colors missing fuel red. Its short status changes from
"Need N more" to "Ready" as the button lights up. Hovering or focusing the control
explains consumption, the existing onboard minimum and the balance after travel.
The control occupies a fixed slot in the action row, so fuel updates and switching
between cruise, warp and asteroid tracking do not resize the chart. The recovered
fuel rules stay unchanged; previews never spend fuel. Dev shows zero cost and
unlimited availability.
Run `station-navigation.test.cjs` and `browser-map-stations.py` alongside the
asteroid and controller map checks when extending this directory.

The **Equipment store** sells mining lasers, engines and ordinary shield
generators at their existing prices. Purchases go into the ship's locker for
fitting through Equipment or Inventory. Weapons and advanced deflectors remain
in their dedicated shipyard stores. Planet markets trade cargo and ore, and
do not sell ships, weapons, mining equipment or hardware upgrades.

`faction-shipyards.js` registers static metadata after the world and physical
catalog load, in both the main page and bootstrap worker. It indexes yards by
legacy and physical system IDs. Positions use the current catalog coordinate
view; Romulus and Remus therefore resolve one facility without duplicating it.
The existing `nativeMarsShipyard` renderer delegates these queries to the
registry, retaining its API for older callers. Its visibility test still runs
before artwork requests, and all yards share the two existing lit/unlit Earth
yard 280 textures and work-light canvas. These are faction service locations,
not new faction-specific artwork or equipment balance.

Registration does not alter crew populations, jobs, escrow, asteroid IDs,
planet populations or civilian access. The Borg and Pirate stations do not
create civilian markets or admit civilian residents to prohibited systems.
Station locations remain fixed when players conquer a planet, as existing
facilities did; faction names describe the native station.

New yards sit 850 units east and 500 north of their home body. New Switzerland
uses 1,000 north to clear Helvetia and large hull approach paths. The registry is
not a simulation loop; offscreen stations do not need individual updates.

Validation: `node --test tests/faction-shipyards.test.cjs
tests/shipyard-refits.test.cjs tests/radar-presentation.test.cjs`,
`python tests/browser-faction-shipyards.py`, and
`python tests/browser-shipyard.py`. The faction browser checks all 86 playable
hulls against each of the 12 new approaches, then uses real canvas/radar clicks,
shared movement, UI purchases and departure at every station plus the Remus
view. Orion and Remus include full page reloads while docked. Deterministic
simulation ticks in this functional test are not an FPS benchmark.
