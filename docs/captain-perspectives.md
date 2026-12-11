# Captain dialogue and continuity

The implementation uses Edinburgh's complete NXT Switchboard dialogue-act type inventory plus a nonverbal category for typed gestures. The recognizer handles text. It cannot infer intonation, overlapping speech or microphone noise. Each type has a game response family in captain-perspectives.js. The exhaustive example test exercises every type. Concrete offers, transfers, fights, and signed agreements still go through their game owners. A word of agreement cannot settle a trade card.

Sources: [Edinburgh NXT inventory](https://groups.inf.ed.ac.uk/switchboard/datags.html), [Switchboard tag-set variants and annotation conventions](https://compprag.christopherpotts.net/swda.html).

## Which stories a captain can tell

A live crew event requires an entry from the current generation of that ship's journal. A sector archive can support a historical account. A faction account belongs to its named speaker government. Private letters, favorite meals and similar details are authored characterization. A player's report about a protected subject stays with the receiving crew as an attributed claim. A captain cannot turn it into evidence by hearing it twice.

## Television research and game decisions

| Material reviewed | Decision for the game |
| --- | --- |
| The Original Series, *Mirror, Mirror* | The Halkan council and dilithium dispute are compatible with the existing Halkan sector entry. A captain can quote that account. Serving under the Empire supplies a point of view, not eyewitness status. [Official episode guide](https://www.startrek.com/news/cadet-training-mirror-universe-episodes-mirror-mirror) |
| *The Tholian Web* and Enterprise, *In a Mirror, Darkly* I–II | The Defiant crosses continuity and time. Its history is not common navigational knowledge. A reference to the USS Defiant is insufficient to identify a ship in a local log. [Enterprise retrospect](https://www.startrek.com/en-un/news/enterprises-ambitious-arcs) |
| Deep Space Nine, *Crossover*, *Through the Looking Glass*, *Shattered Mirror*, *Resurrection*, *The Emperor's New Cloak* | The Alliance, rebellion and counterpart characters belong to a separate political history. The game keeps its already authored directional accounts of Earth, Klingon, Orion and other powers. [Episode survey](https://www.denofgeek.com/tv/star-trek-a-guide-to-all-the-mirror-universe-episodes/), [Crossover and the Enterprise](https://www.startrek.com/news/iss-enterprise-connects-three-eras) |
| Discovery, *The Wolf Inside*, *Vaulting Ambition*, *Terra Firma* I–II and *Mirrors* | Characters have privileged information about crossings, competing histories and the Guardian. An ordinary hail has no authority to certify these events. Preserve attribution on existing local archival accounts. [First-season companion](https://www.startrek.com/news/after-treks-cadet-training-episodes-to-watch), [Terra Firma](https://www.startrek.com/news/recap-star-trek-discovery-terra-firma-part-2), [Mirrors](https://www.startrek.com/news/iss-enterprise-connects-three-eras) |
| The Next Generation, *The Best of Both Worlds* | Keep the Prime battle of Wolf 359 outside common crew knowledge. Even membership in the Collective does not establish this battle in Vexed Mirror. The Worf namesake in the original game remains a separate local subject. [Official battle summary](https://www.startrek.com/videos/star-trek-the-battle-of-wolf-359) |

The 20-by-20 regression uses separate test ships, five allegiances and independently recorded freight deliveries. It checks story sources, returns to earlier topics, unsupported battles and private claims. It does not measure unrestricted conversational comprehension.

### Verified release sample

The final 400-turn scenario produced 19 different letter openings and 12 faction accounts. Each of the 20 crews related its own recorded delivery when asked about its last run. The sample uses talkative captains and controlled events, so these counts describe this scenario rather than the distribution across a player's save.

In a live browser running a controlled save, the captain reported delivering nine tons of Food at Ledger Dock and referred to the same delivery when asked what they wrote home about. Asked who attacked Wolf 359, the captain requested a source. After the player supplied a claim, the captain attributed it to the player's transmission and declined to confirm it independently.
