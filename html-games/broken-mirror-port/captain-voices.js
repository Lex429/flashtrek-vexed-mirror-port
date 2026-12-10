/* Voices are chosen from the immutable crew reference on demand. The authored
   columns are classic, trader, deckhand and storyteller. Hails and clues keep
   their classic copy in the original catalogues. All substitutions are data. */
(() => {
  'use strict';
  const replies = {
    "trustUnknown": [
      "We're just getting acquainted, Captain.",
      "Too early to put you in my good book.",
      "First time I've had cause to size you up.",
      "Give it a voyage or two. I'll have an opinion then.",
    ],
    "trustDeal": [
      "I remember doing business with you. You kept your end.",
      "Your last deal cleared. I like seeing your name on a receipt.",
      "We traded. Everything counted out.",
      "I checked the manifest afterwards. Came out square, right down to the last bar.",
    ],
    "trustHelp": [
      "I remember your repair drones, Captain. My engineer says we owe you one.",
      "I'd have had quite a repair bill without those drones of yours.",
      "Your drones patched our hull. I remember that.",
      "My engineer still asks who sent those little drones. I told her to remember your ship.",
    ],
    "trustThreat": [
      "I remember when you threatened this crew.",
      "Last time you made demands I wasn't sure we'd keep our cargo.",
      "Heard your threat myself. So did the whole bridge.",
      "Last time you made demands, my pilot put her hand on the distress switch. She remembers.",
    ],
    "trustHit": [
      "Your weapons hit this ship. My crew hasn't forgotten.",
      "I've got your weapons fire entered on the wrong side of my ledger.",
      "You shot us. I was aboard.",
      "I heard your shots from the bridge. A captain tends to remember that sound.",
    ],
    "flagFriend": [
      "Your {0} transponder carries some weight with this crew.",
      "I see {0} on the registry. That opens a few doors around here.",
      "Flag reads {0}. You're welcome alongside.",
      "I read {0} on the scope and told my mate to open the channel.",
    ],
    "flagWary": [
      "Your flag reads {0}. My crew has reason to be cautious.",
      "A {0} transponder makes my partners nervous.",
      "{0}, eh? We'll keep some distance.",
      "My first officer saw {0} on the scope. Took some talking to get her to answer.",
    ],
    "flagNeutral": [
      "I see {0} on your registry. I judge the captain myself.",
      "{0}? Fine by me. I look at the transaction.",
      "I read {0}. Let's see how you do.",
      "Registry says {0}. It doesn't tell me much about the person in the chair.",
    ],
    "termsNormal": [
      "You get the usual terms.",
      "You're looking at my regular rate.",
      "Same terms I'd offer a new ship.",
      "If someone else hailed me today, I'd open my books to the same page.",
    ],
    "termsGood": [
      "I can do better than the usual rate for you.",
      "For you? A little off what I sell, a little extra on what I buy.",
      "Better rates, both ways. You've got them.",
      "I'd quote most ships a different figure. I'll give you the better end of this one.",
    ],
    "termsWary": [
      "I allow for the risk in my price. Some stores stay aboard.",
      "I charge for the risk both ways. I'm keeping part of each load.",
      "Risk costs. Some stock stays here.",
      "My engineer wants a little left in the hold when you go. I priced that risk in, too.",
    ],
    "trustClosed": [
      "My crew won't trade with you after what's happened.",
      "I'm closing my books to you, Captain.",
      "No exchange. My crew's seen enough.",
      "I asked the crew if they'd open the hold to you. Nobody moved.",
    ],
    "trustKeep": [
      "I'm keeping that much aboard. Take a look at the quantity I offered.",
      "My offer covers a smaller lot than that, Captain.",
      "Over the limit. Check the offer.",
      "That takes us past the amount I told my quartermaster to release.",
    ],
    "trustEarn": [
      "Keep your bargains. If you find us disabled, a hull repair goes a long way.",
      "Deals that clear catch my eye. Repair drones when we're stranded will get my attention quicker.",
      "Deal straight. Send drones if you find us holed.",
      "If you ever see us drifting with a hole in the hull, lend us your drones. Until then an honest trade counts.",
    ],
    "noCourse": [
      "No course plotted. For once the helm is quiet.",
      "No destination. Even a fellow like me can run out of appointments.",
      "Helm's clear. Enjoying it.",
      "We're going absolutely nowhere for a change. Rather novel.",
    ],
    "portCourse": [
      "Next stop is {0}, in the {1} system.",
      "Next stop's {0}, in {1}. Time is money.",
      "Making for {0}, {1}.",
      "We'll see {0} next. That's in {1}, if you're following along.",
    ],
    "course": [
      "Course is set for {0}.",
      "Taking this ship to {0}.",
      "Bound for {0}.",
      "If you keep following our nose, you'll end up in {0}.",
    ],
    "quiet": [
      "Quiet on this frequency. Try me another time.",
      "Nothing worth passing on today.",
      "Quiet band. Try later.",
      "Would you believe the radio finally ran out of gossip?",
    ],
    "onlyLead": [
      "That's the only lead I can vouch for.",
      "You've had my one good tip. Twice won't make it two.",
      "One lead. That's it.",
      "I could tell it again. It would still be the same lead.",
    ],
    "noLead": [
      "Nothing fresh on my scanner. You seem to be ahead of the traffic.",
      "You're ahead of my sources. Usually it's the other way round.",
      "Got nothing new. You beat us to it.",
      "Looks like everyone is repeating things you've heard already.",
    ],
    "found": [
      "That one? Check your own collection, Captain. You beat us to it.",
      "Check your inventory. You've already cornered that particular market.",
      "You picked it up. Check your hold.",
      "You should ask whoever found it. Oh, wait. That was you.",
    ],
    "noCoordinates": [
      "Heard stories about that system. Nobody gave me coordinates I would trust.",
      "Somebody offered me directions. I wouldn't spend your fuel on them.",
      "Heard the talk. No fix I'd fly by.",
      "It's a lovely story until you ask anybody to point at a chart.",
    ],
    "landmark": [
      "Try {0}, in {1}. That's as close as my source got.",
      "{0}, in {1}. That's the good part of the tip. The rest is guessing.",
      "Check {0}, {1}. Closest mark I've got.",
      "My source was quite specific about {0} in {1}. Then they got wonderfully vague.",
    ],
    "missingGood": [
      "I don't see any {0} on {1} manifest.",
      "I checked {1} manifest for {0}. Can't trade an empty line.",
      "No {0} on {1} list. Look for yourself.",
      "If {1} manifest says {0}, show me where. I seem to have missed it.",
    ],
    "lotGone": [
      "That lot of {0} is off the manifest now.",
      "Too late on that {0}. It's off the books.",
      "That {0} lot's gone.",
      "You remember the {0}? So do I. The manifest doesn't.",
    ],
    "otherSide": [
      "I don't see any available {0} on that side of the deal.",
      "Happy to talk {0}, when there's some available on that side of the table.",
      "Wrong way round. No spare {0} for that deal.",
      "Try reading the manifest from the other chair. See any spare {0} there?",
    ],
    "emptyPlayer": [
      "You've got nothing loose to sell.",
      "Can't buy anything you've got free, Captain.",
      "Nothing loose in your hold for me.",
      "Which bit am I buying? Everything on your side seems spoken for.",
    ],
    "emptyShip": [
      "Nothing loose in our hold. Try the next ship.",
      "Come back when I've got something I can actually sell.",
      "All tied down or spoken for. Try another ship.",
      "I'd show you the wares, but then we'd both be staring at an empty list.",
    ],
    "manifest": [
      "{0}. {1}{2} aboard.{3}",
      "I've got {1}{2} of {0} on the books.{3}",
      "{0}. Carrying {1}{2}.{3}",
      "You're curious about the hold? {1}{2} of {0}.{3}",
    ],
    "committed": [
      " Already spoken for.",
      " Someone else has a claim on it.",
      " Promised load.",
      " Its next owner has plans for it.",
    ],
    "engineer": [
      "My engineer needs that.",
      "I'd sell it if my engineer would let go of it.",
      "Engineer needs it aboard.",
      "Ask my engineer for that and watch the smile disappear.",
    ],
    "reserved": [
      "That load is already spoken for.",
      "Somebody beat you to that load.",
      "That's a promised load.",
      "Imagine the face of the customer if I sold that to you.",
    ],
    "insteadSell": [
      "I can sell you {0}, though.",
      "Now, I can offer you {0}.",
      "Could sell you {0}.",
      "Unless you fancy {0}? That I can sell you.",
    ],
    "insteadBuy": [
      "I could buy your {0}, though.",
      "I do have an opening for your {0}.",
      "I'll buy your {0}, though.",
      "Now your {0} is another story. I'd buy that.",
    ],
    "noDeal": [
      "Neither of us can close that deal right now.",
      "That's a deal the books won't let us make.",
      "Can't do it right now.",
      "An excellent deal, apart from the part where we can't make it.",
    ],
    "buyQuote": [
      "I'll pay {0} bars per ton for {1}. I can take up to {2} t.",
      "For {1}? I can take {2} t. I'll pay {0} bars per ton.",
      "I buy {1}. {0} bars per ton, {2} t tops.",
      "I'm the one buying the {1}, remember? {0} bars per ton. Room for {2} t.",
    ],
    "sellQuote": [
      "{0}? {1} bars per ton. Up to {2} t if you want it.",
      "{0} is {1} bars per ton. I've got {2} t for a customer who can count.",
      "{0}. {1} bars per ton. Can spare {2} t.",
      "For you, the {0} is {1} bars per ton. Before you ask, that's the price for everybody. Up to {2} t.",
    ],
    "bargain": [
      "Now you’re talking business. ",
      "Let's talk numbers. ",
      "Right, business. ",
      "I thought we'd get to the money. ",
    ],
    "peaceful": [
      "We're listening. Keep your weapons down.",
      "I'm listening. Let's keep this cheaper than a firefight.",
      "Keep the guns cold. Go ahead.",
      "You have my ear. I'd rather keep the weapons out of this.",
    ],
    "alreadyThreat": [
      "You've made your intentions clear, Captain.",
      "You've already made your offer at gunpoint.",
      "I heard your threat the first time.",
      "Yes, I got the part where you threatened us.",
    ],
    "fighting": [
      "You opened a channel. Are you calling for a ceasefire?",
      "A ceasefire? That's the only deal I'll discuss right now.",
      "Calling a ceasefire or just tying up the radio?",
      "Did you call for a ceasefire? Awfully loud out there for small talk.",
    ],
    "wary": [
      "My crew remembers you. Keep your distance.",
      "We remember you. Conduct your business at a distance.",
      "Crew knows your ship. Stay clear.",
      "My crew recognized you. Nobody wants a closer look.",
    ],
    "noBounty": [
      "I didn't offer a bounty, Captain.",
      "Who said bounty? I haven't offered a bar.",
      "Never offered a bounty.",
      "I tell you a story and suddenly I'm paying a bounty?",
    ],
    "noBuyer": [
      "I only passed along the sighting. I haven't got a buyer.",
      "I gave you a sighting. If I had a buyer I'd have mentioned my commission.",
      "Just a sighting. No buyer.",
      "That's the trouble with this story. Everybody has seen it and nobody knows a buyer.",
    ],
    "here": [
      "You're in {0}. Same patch of space as us.",
      "This is {0}. Directions on the house.",
      "{0}. Same sky I'm looking at.",
      "{0}. At least both our ships seem to agree on that.",
    ],
    "noFix": [
      "My chart has no fix here.",
      "I wouldn't sell anybody this position fix.",
      "No fix here.",
      "The chart seems as lost as you are.",
    ],
    "namedPlace": [
      "{0} is on the chart. We're in {1} right now.",
      "You'll find {0} on the chart. We're doing business in {1}.",
      "Chart shows {0}. Ship's in {1}.",
      "I can point out {0} on a map. Outside the window it's {1}.",
    ],
    "chart": [
      "Look for {0} on the galaxy chart.",
      "Look up {0} on the galaxy chart. Cheaper than burning fuel to guess.",
      "Galaxy chart. Find {0}.",
      "Try spelling {0} out on the galaxy chart.",
    ],
    "identity": [
      "{0} here. {1}. Who's asking?",
      "{0}, doing business under {1}. Who shall I say is calling?",
      "{0}. {1}. Go ahead.",
      "You're talking to {0}. {1}, since that's usually the next question.",
    ],
    "disabled": [
      "Engines out. Open the hail controls if you can spare a repair crew.",
      "Engines out. I could use repair help through this hail, if you're offering.",
      "Engines dead. Send repair help through the hail if you can.",
      "Hear how quiet it is? Engines out. The hail controls will let you send a repair crew.",
    ],
    "hull": [
      "Hull reads {0}. We're still answering hails.",
      "Hull's at {0}. I still have a ship to do business from.",
      "Hull {0}. Radio works.",
      "Hull reads {0}. Well enough to talk your ear off.",
    ],
    "thanks": [
      "Safe passage, Captain.",
      "Pleasure, Captain. Watch your overhead.",
      "Fly safe.",
      "Save me a good story for next time.",
    ],
    "confused": [
      "Didn't catch your meaning. You asking about our hold, our heading, or what's happened to us?",
      "You've lost me. Looking to trade, find a place, or hear what happened to my crew?",
      "Come again. Cargo, course, or something we saw?",
      "I'm missing a bit of that story. Were we talking about my cargo, my course, or my crew?",
    ],
    "hostileOpen": [
      "We recognize your ship. State your business.",
      "We know your ship. What exactly do you want from us?",
      "I know that hull. Speak.",
      "Oh, it's you. Let's hear why you're calling.",
    ],
    "offerStands": [
      "Our offer still stands. Take it and leave us alone.",
      "You have our offer. Take it and get your guns away from my customers.",
      "Offer stands. Take it and clear off.",
      "It's the same offer. I liked you better at a distance.",
    ],
    "threatOpen": [
      "We remember your threat. Keep your distance.",
      "A threat sticks in the ledger. Keep your distance.",
      "Remember what you said. Stay back.",
      "Oh, the one with the threats. That's quite close enough.",
    ],
    "ownCrew": [
      "We are your own crew, Captain. You already command this ship.",
      "Captain, you own this ship. Planning to send yourself a ransom demand?",
      "We're your crew. Check the name on the orders.",
      "Have a look at your fleet list. Notice a familiar name?",
    ],
    "engage": [
      "You have pushed us too far. Weapons ready. We are engaging your ship!",
      "Well, that was your last offer. Weapons ready. We're engaging!",
      "Enough. Weapons ready. Engaging your ship.",
      "There went your last chance to talk. We're engaging!",
    ],
    "orders": [
      "Your threats change nothing. We are following our standing orders.",
      "Threats won't buy a change in our orders.",
      "Orders stand. Threaten all you like.",
      "You can repeat that, but our orders will sound exactly the same.",
    ],
    "surrender": [
      "Please, do not fire. We will give you {0}. Take it and leave our crew alone.",
      "Hold your fire. {0}, and my crew walks away. That's the offer.",
      "Don't shoot. Take {0} and leave the crew be.",
      "Please. {0}. That's what we can give you. Let the crew go.",
    ],
    "refuse": [
      "No. We will not give in to your demands. Keep pushing and this may end badly.",
      "No deal. Keep pushing and it's going to cost us both.",
      "No. Push again and see where it gets you.",
      "Did you expect me to say yes to that? Don't push it.",
    ],
    "nothingLeft": [
      "There is nothing left we can give you. Leave our crew alone.",
      "My offer is an empty hold and an empty till. Leave my crew alone.",
      "Nothing left to give you. Lay off my people.",
      "Look all you like. There's nothing left we can hand over.",
    ],
    "hostileGreet": [
      "We have your greeting. It does not cancel our orders.",
      "A greeting costs nothing. Our orders still stand.",
      "Heard you. Same orders.",
      "Hello to you too. The orders are still in effect.",
    ],
    "threatGreet": [
      "A greeting does not erase a threat. We are keeping this exchange on record.",
      "I've written down the threat. ‘Hello’ doesn't balance it out.",
      "Got your hello. Logged the threat, too.",
      "That's a friendlier word. Shall I read back the earlier ones?",
    ],
    "jobDisabled": [
      "Our ship is disabled. We need repairs before we can continue.",
      "No trip, no income. We're disabled until we get repairs.",
      "Down until we get repairs.",
      "My grand plan is getting this ship repaired so we can move.",
    ],
    "job": [
      "Our current assignment is {0}.{1}",
      "What pays my way today? {0}.{1}",
      "Assigned to {0}.{1}",
      "Today the grand adventure is {0}.{1}",
    ],
    "working": [
      "We are a working vessel in this system.",
      "Working this system. It keeps the lights paid for.",
      "Local work. Nothing fancy.",
      "We're one of the ships that keeps this place running.",
    ],
    "carry": [
      " We have {0} t of {1} aboard.",
      " The manifest says {0} t of {1}.",
      " Carrying {0} t of {1}.",
      " You'd find {0} t of {1} in our hold.",
    ],
    "jobReserved": [
      " Our delivery cargo is committed and is not for sale.",
      " The delivery has a customer already.",
      " Delivery stays aboard.",
      " Somebody at the other end expects all of that delivery.",
    ],
    "tradeYes": [
      "Agreed. We can buy your goods and offer uncommitted supplies, spare equipment and star maps. Check our manifest.",
      "Now we understand each other. Open the manifest. Goods, spare gear, charts. Anything committed stays mine.",
      "Manifest's open. Can buy or sell. Spare gear and charts too. Promised stock stays put.",
      "Care to compare manifests? Goods, spare equipment, star maps. You'll forgive me for keeping what's already promised.",
    ],
    "scan": [
      "My scans indicate you have some {0} in your cargo hold. Would you like to sell some?",
      "Your hold shows {0}. Is some of that looking for a buyer?",
      "Picked up {0} on the scan. Selling any?",
      "Is that {0} I'm seeing aboard your ship? I'd be interested if you're selling.",
    ],
    "hoverBuy": [
      "I am in the market for up to {0} tons of {1}. If you have some I'll gladly buy them for {2} bars per ton.",
      "I'll take up to {0} tons of {1}. {2} bars per ton. Your move.",
      "Buying {1}. Limit {0} tons, {2} bars per ton.",
      "I'll buy {1}, up to {0} tons. Thought you'd ask the price. {2} bars per ton.",
    ],
    "hoverSell": [
      "I have {0} tons of {1} if you're interested. Price is firm at {2} per ton.",
      "{0} tons of {1} available. Firm price, {2} per ton.",
      "Got {0} tons of {1}. Firm at {2} per ton.",
      "If it's {1} you're after, there's {0} tons. Price stays at {2} per ton.",
    ],
    "static": [
      "zzzzsssshhhhhh....",
      "krrrzzzt...",
      "ssshhkkk...",
      "zzzt...ssshhh...",
    ],
    "busy": [
      "Are we done here? I am on a busy schedule.",
      "Time is about the only thing I can't sell twice.",
      "We done? I've got work.",
      "Lovely chat. I can almost hear my schedule slipping.",
    ],
    "challenge": [
      "What do you want?",
      "What's your proposal?",
      "Say it.",
      "And what exactly did you want?",
    ],
    "accepted": [
      "Apology accepted...do not let it happen again.",
      "Apology accepted. Let's call the account settled. Once.",
      "Apology accepted. Hold your fire.",
      "Apology accepted. I'd rather we didn't have this particular chat again.",
    ],
    "rejected": [
      "Apology not accepted. I'm going to enjoy destroying your ship.",
      "Apology refused. That bill's coming due with your ship on it.",
      "No ceasefire. I'm coming for your ship.",
      "Apology refused. Stay on the line and you'll hear what comes next.",
    ],
    "quietWatch": [
      "Quiet watch. I haven't got a story on that score yet.",
      "Nothing for the ledger on that one.",
      "Quiet watch. Nothing to report there.",
      "For once I haven't got that story. Give me time.",
    ],
    "noMore": [
      "That's all I remember on that subject.",
      "You've heard the whole account.",
      "That's the lot.",
      "That's where my part of the story runs out.",
    ],
    "forgot": [
      "I've lost the details of that one.",
      "I can't put my finger on that entry anymore.",
      "Lost the details. Happens.",
      "I remember having a better answer to that.",
    ],
    "neverSold": [
      "I don't recall selling you anything.",
      "If I sold you something, the sale's slipped my mind.",
      "Don't remember selling to you.",
      "You might remember buying. I can't remember selling.",
    ],
    "neverBought": [
      "I don't recall buying from you.",
      "I can't place a purchase from you.",
      "Don't remember buying off you.",
      "I usually remember parting with money. I can't place this one.",
    ],
    "neverTraded": [
      "I don't recall a deal between us, Captain.",
      "Your face rings no bells at the till.",
      "Can't recall a trade with you.",
      "Have we done business? I'm going to need a reminder.",
    ],
    "neverHelped": [
      "I don't recall your drones working on our hull.",
      "I can't place a repair call from your drones.",
      "Don't remember your drones on the hull.",
      "I'd like to thank the right crew. I can't place yours on that job.",
    ],
    "knownHail": [
      "I remember your hail, Captain.",
      "I remember the call. Didn't need a receipt for that.",
      "Heard your voice before.",
      "Ah, that voice again. We've spoken.",
    ],
    "stranger": [
      "I don't recall dealing with you before, Captain.",
      "Have we done business? Your name escapes me.",
      "Can't place you, Captain.",
      "Have we met? Give me a hint.",
    ],
    "noWitness": [
      "Nothing I've seen firsthand that I can report.",
      "I'd be selling hearsay on that one.",
      "Didn't see it myself.",
      "I love a story. Haven't seen one I could swear to here.",
    ],
    "whereEvent": [
      "It was in {0}.",
      "{0}. I can still put a pin in the chart for it.",
      "{0}. Remember the place.",
      "{0}. Funny which details stick with you.",
    ],
    "whereHelp": [
      "It was in {0}.",
      "{0}. If you're filling out an invoice, I've never heard of it.",
      "{0}. Hear a noise like that anywhere else, I reach for a wrench.",
      "{0}. That's where you earned a very appreciative wave from this bridge.",
    ],
    "noPosition": [
      "I didn't log the position.",
      "That entry doesn't have a port beside it.",
      "Didn't take a fix.",
      "I can picture it. Can't put it on the chart.",
    ],
    "recent": [
      "Less than a minute ago, by our ship clock.",
      "Less than a minute. That entry's still fresh.",
      "Under a minute, ship time.",
      "It just happened. The ship clock hasn't counted a minute yet.",
    ],
    "minutes": [
      "About {0} shipboard minute{1} ago.",
      "About {0} minute{1} ago on my clock.",
      "Roughly {0} minute{1} back, ship time.",
      "If our clock's to be believed, about {0} minute{1} ago.",
    ],
    "firstShot": [
      "I can't say who fired first.",
      "I wouldn't stake a bar on who fired first.",
      "Didn't see the first shot.",
      "I know everybody wants a culprit. I couldn't tell you who shot first.",
    ],
    "who": [
      "{0}. That's who I remember.",
      "Name on my end was {0}.",
      "{0}. I remember.",
      "{0}. Now there's a name I do remember.",
    ],
    "us": [
      "You and my crew, Captain.",
      "It was between your ship and mine.",
      "Us and you.",
      "You were there too, Captain. Or you've got a very convincing double.",
    ],
    "unknownWho": [
      "I didn't log another ship's name.",
      "Never got a name to put in the book.",
      "No other name logged.",
      "I'm good with faces. Didn't get another ship's name that time.",
    ],
    "unknownEnd": [
      "That's as much as I can vouch for.",
      "Anything after that would be a pretty poor investment in the truth.",
      "Didn't see how it finished.",
      "I'd like to know how it ended too. I only saw that much.",
    ],
    "help": [
      "Your repair drones patched our hull. My engineer remembers you.",
      "Sure I do. You patched my hull for free. Been hoping you'd take up engine work.",
      "Yeah. Heard your drones tapping through the deck. Best sound I heard all day.",
      "I knew the sound of your drones before I knew your voice. Thanks for the patch, Captain.",
    ],
    "hit": [
      "Your weapons hit my ship. My crew remembers that.",
      "Your weapons hit us. I remember which side of the repair bill you were on.",
      "You put a shot into my ship. Hard to forget.",
      "The last time you got our attention, you used weapons.",
    ],
    "threat": [
      "You threatened my crew over an open channel.",
      "You tried bargaining with a threat. My crew heard every word.",
      "You threatened my people on an open channel.",
      "Oh yes. Everyone on this bridge heard you threaten us.",
    ],
    "peaceYes": [
      "You asked for a ceasefire. I agreed.",
      "You asked for a ceasefire and I took the deal.",
      "You called for a ceasefire. I said yes.",
      "We actually agreed on something. You asked for a ceasefire and I accepted.",
    ],
    "peaceNo": [
      "You asked for a ceasefire. I turned you down.",
      "You asked for a ceasefire. I didn't take that offer.",
      "You wanted a ceasefire. I refused.",
      "I remember the ceasefire you asked for. I also remember saying no.",
    ],
    "medic": [
      "We answered a distress call and reached the casualty.",
      "We put other business on hold and reached the ship that called for help.",
      "Distress call. We got to the casualty.",
      "There's a difference between hearing a distress call and seeing the ship. We made it there.",
    ],
    "yard": [
      "We paid the yard to repair our ship.",
      "Paid the yard to put us back together. Funny how the bill survives every accident.",
      "Had the yard fix us up. Paid for the work.",
      "We left a yard with a repaired ship and considerably less money.",
    ],
    "loaded": [
      "We took on {0} t of {1}{2}.",
      "We booked {0} t of {1}{2}. Loaded, counted, ours to carry.",
      "Loaded {0} t of {1}{2}. My deck knows the weight.",
      "You'd have noticed those {0} t of {1} coming aboard{2}.",
    ],
    "delivered": [
      "We delivered {0} t of {1}{2}.",
      "We delivered {0} t of {1}{2}. I like a load on the right side of the books.",
      "Put {0} t of {1} ashore{2}. Job done.",
      "We left {0} t of {1}{2}. The hold felt a great deal bigger afterward.",
    ],
    "mined": [
      "We cut an asteroid and brought aboard {0} t of {1}.",
      "We took {0} t of {1} out of a rock. Rock didn't ask for a cut.",
      "Cut rock. Brought {0} t of {1} aboard.",
      "Funny what passes for scenery until you cut into it. Got {0} t of {1} out of that asteroid.",
    ],
    "hailed": [
      "We spoke to {0} on the local channel.",
      "Exchanged a hail with {0}. Always worth knowing who's on the band.",
      "Had {0} on local comms.",
      "{0} came through clear on the local channel. Nice to put a voice to a hull.",
    ],
    "sold": [
      "We sold you {0} for {1} bars.",
      "I sold you {0} for {1} bars. See? I remember a customer.",
      "You took {0} off us. Paid us {1} bars.",
      "You bought {0} from me. {1} bars changed hands. Funny what sticks.",
    ],
    "bought": [
      "We bought from you {0} for {1} bars.",
      "I bought {0} off you. {1} bars out of my pocket.",
      "We took {0} off you. Paid you {1} bars.",
      "You were the seller that time. We bought {0} for {1} bars.",
    ],
    "dispute": [
      "We had a dispute with {0} over {1}.",
      "{0} and I couldn't come to terms over {1}. That's putting it politely.",
      "Crossed up with {0} over {1}.",
      "Ask {0} and you'll get their version. We fell out over {1}.",
    ],
    "witnessStart": [
      "We saw {0} facing off. Couldn't tell what started it.",
      "Saw {0} squaring up. Whoever started it didn't consult me.",
      "Saw {0} facing off. Missed the start.",
      "There was {0}, head to head. I'd love to know what set them off.",
    ],
    "witnessEnd": [
      "We picked up {0} on our scope.",
      "I had {0} on my scope that time.",
      "Had {0} on the scope.",
      "The scope showed {0}. That's where I came into the story.",
    ],
    "ourEngines": [
      "Our engines went offline.",
      "Our engines quit. That stopped business rather quickly.",
      "Lost our engines.",
      "Our engines went quiet. You really notice a ship's noises when one stops.",
    ],
    "theirEngines": [
      "{0}'s engines went offline.",
      "{0} lost engine power. That's going to cost them.",
      "Engines went down on {0}.",
      "It was {0} whose engines went quiet.",
    ],
    "tradeFight": [
      "Trading is unavailable while you are fighting this ship.",
      "Stop shooting before you start shopping.",
      "We're fighting. No trade.",
      "You'd like a quote in the middle of a firefight?",
    ],
    "tradeHostile": [
      "They refuse to trade while hostile.",
      "I don't do business with a hostile ship.",
      "You're hostile. No trade.",
      "Trade with you? We've hardly settled our differences.",
    ],
    "tradeThreat": [
      "They refuse trade after your threat. Give them two minutes of flight time.",
      "Give us two minutes of flight time after that threat before we talk prices.",
      "After that threat? Give us two minutes of flight time.",
      "Try us after two minutes of flight time. We can still hear your threat.",
    ],
    "tradeDisabled": [
      "Their ship is disabled and cannot authorize trade.",
      "I've got a disabled ship. The till's shut.",
      "Disabled. Can't trade.",
      "My whole ship is down and you'd like to go shopping?",
    ],
    "theirSections": [
      "They must rejoin their separated hull sections before trading.",
      "My sections have to rejoin before I can open the books.",
      "Our hull sections must rejoin first.",
      "I'd like my whole ship back together before we trade.",
    ],
    "yourSections": [
      "Rejoin your separated hull sections before trading.",
      "Come back with your sections rejoined. Then we can trade.",
      "Rejoin your hull sections first.",
      "Could you bring your ship back in one piece before we trade?",
    ],
    "tradeRange": [
      "Move within 350 units to transport trade goods.",
      "Within 350 units, please. I don't beam merchandise on a prayer.",
      "Come inside 350 units to transport goods.",
      "Try getting within 350 units. The goods would rather arrive in one piece.",
    ],
    "poorPlayer": [
      "You do not have enough latinum.",
      "That takes more latinum than you've got.",
      "Short on latinum, Captain.",
      "Count your latinum again. I'm afraid the pile's too small.",
    ],
    "poorShip": [
      "This captain has insufficient uncommitted credits.",
      "My available credits won't cover that. Promises aren't currency.",
      "Not enough free credits on my side.",
      "I'd like to buy it. My uncommitted credits disagree.",
    ],
    "holdFull": [
      "The receiving cargo hold is full.",
      "No room in the receiving hold. Even I can't sell extra space by talking.",
      "Receiving hold's full.",
      "Where would we put it? The receiving hold's full.",
    ],
  };
  const hailTakes = {
    "1": [
      "Nobody's selling passage to Kardon. Even the Romulans won't go see what flattened their friends.",
      "Kardon used to have a planet worth visiting. Look what happened. Even the Romulans stay home now.",
      "What scares a Romulan enough to bolt the door? Ask what happened to their friends in Kardon.",
    ],
    "3": [
      "Mention Bajor to a Cardassian and there goes your pleasant little lunch. They're still sore Earth threw them out.",
      "Earth kicked Cardassia off Bajor. Heard a Cardassian talk about going back. Didn't like the sound of that.",
      "My Cardassian friend talks about Bajor like Earth took his favorite chair. There were people in that chair.",
    ],
    "5": [
      "The Klingons made a public show of torturing a human. You couldn't pay me to watch that again.",
      "They put a human on display and tortured him. Whole crowd watched. I remember the crowd worst.",
      "You think nobody would cheer for that? I've heard them. I wish I'd never gone.",
    ],
    "6": [
      "Vex? All expenses paid and I'd still want my money back. Stay clear, kid.",
      "I've been into Vex. Once. You couldn't tow me back.",
      "I've seen Vex on the far side of a viewscreen. I sleep better with it on the far side of a map.",
    ],
    "8": [
      "Earth would pawn its left arm for this war and try to sell you the sleeve separately.",
      "Humans are selling everything they can bolt down. Seen what the Klingons do to them? Explains a lot.",
      "Earth will sell you anything for the war effort. Makes you wonder what will be left to defend.",
    ],
    "9": [
      "A Bajoran counts who's coming through the door before counting your money. After two occupations, can you blame them?",
      "First Cardassia, then Earth. Now Bajor's watching the sky for Cardassia again. Let 'em breathe.",
      "There's a certain look people get when you say ‘occupation’ on Bajor. Two sets of uniforms taught them that look.",
    ],
    "10": [
      "Earth? Buy from the Ferengi. They charge extra for everything except an opinion about Earth's war.",
      "Skip Earth. Ferengi'll have the part, and they won't make you listen to a speech.",
      "Earth talks about the war over dinner. Ferengi talk about the price of dinner. I know where I'd rather eat.",
    ],
    "12": [
      "Jem'Hadar fleet in Blender, so I hear. Earth could do without that particular neighbor.",
      "Word is Blender's got Jem'Hadar in numbers. Earth's sick of 'em.",
      "Somebody said Blender was quiet. Ask Earth about the Jem'Hadar fleet before you believe that.",
    ],
    "15": [
      "Fresh paint. Guess how much it adds to the asking price. Go on.",
      "Paint's new. Mind your thrusters.",
      "You noticed the paint! Or were you about to point out a spot I missed?",
    ],
    "16": [
      "A land where latinum runs like water. I'd sell buckets.",
      "I'd settle for a quiet berth. If latinum runs out of the tap, so much the better.",
      "Imagine a peaceful planet with rivers of latinum. Wonder how long the peaceful part would last.",
    ],
    "17": [
      "Look at the dents a Cardassian left me. Bet he'd call that a free estimate.",
      "Cardassian did that. See the second dent inside the first? Good shot.",
      "Those marks on my hull? A Cardassian autograph. I'd have preferred a signed picture.",
    ],
    "18": [
      "Shop's shut.",
      "Beat it.",
      "Oh, go bother the next little light on your screen.",
    ],
    "19": [
      "Pleasure doing business with almost anybody else.",
      "You're getting on my nerves.",
      "Funny thing. I liked you better before you called.",
    ],
    "20": [
      "Nothing for you today. That includes conversation.",
      "Got nothing to say.",
      "I've thought it over. Still haven't got anything to tell you.",
    ],
    "21": [
      "If looks were latinum you'd owe me money. Terellian Slug on your mother's side?",
      "Face like a Terellian Slug. Family resemblance?",
      "Is that a bad transmission or are you related to a Terellian Slug?",
    ],
    "24": [
      "Vulcan diploma. Cost a fortune. Let me know if you find someone who'll pay me to have it.",
      "Got a Vulcan education. Still looking for work. Diploma makes a lousy wrench.",
      "Vulcan University says I'm qualified. Every employer says ‘Fascinating’ and stops calling.",
    ],
    "25": [
      "Ferengi sold me a modified Neg'Var. Funny how the modification removed everything that looks Klingon.",
      "It's supposed to be a Neg'Var. Show me the Klingon part. I'll wait.",
      "The salesman swore it was a modified Neg'Var. I must remember to ask what it was before he modified it.",
    ],
    "26": [
      "Romulans, Vulcans. Same market for ear warmers, I reckon.",
      "Vulcan ears. Romulan ears. Put a cap on either one and good luck.",
      "Imagine being the first Vulcan to meet a Romulan. Bet neither wanted to mention the ears.",
    ],
    "27": [
      "Trekkies Part 23. Twenty-two chances to quit and they're still selling seats.",
      "Another Trekkies? Wake me if the projector breaks.",
      "Trekkies Part 23 is coming. Think they'll explain parts four through nineteen?",
    ],
    "28": [
      "Ferengi sold me a Bajoran solar sail. Tin foil! I ought to sell him the matching baked potato.",
      "Bought a Bajoran solar sail. Paint flaked off. Could wrap my lunch in what's left.",
      "Ever see a Bajoran solar sail crumple into a little ball? Mine does. Lovely paint job on the foil, though.",
    ],
    "29": [
      "Teasing Lysians is free. Personally I prefer amusements that pay.",
      "Go pick on the Lysians if you've run out of things to do.",
      "Some people tease Lysians for fun. You'd think a galaxy this size could offer a better hobby.",
    ],
    "30": [
      "Biakisch? I wouldn't shake on a deal there. Takes forever to get your hand clean.",
      "Stay out of Biakisch. Slippery bunch.",
      "Been to Biakisch? Don't touch anything that looks like it's already touched you.",
    ],
    "31": [
      "Gorn's full of bodies that won't rot. Tell me who'd buy land there after what the humans did.",
      "Nothing rots on Gorn. That's the worst thing about all those dead. Humans left them there.",
      "They say time buries everything. Whoever said it never set foot on Gorn.",
    ],
    "32": [
      "If hurting helpless people is your line of work, take your business elsewhere.",
      "Been hurting anybody who can't hit back? Get off my channel.",
      "You proud of what you do to helpless people? Funny, you looked bigger before I asked.",
    ],
    "36": [
      "The programmers on Flash are clever. Try getting one to look up long enough to make a deal.",
      "Flash has good programmers. Odd crew. Rather talk to a terminal.",
      "A programmer on Flash can explain anything except why you'd want to stop talking about programming.",
    ],
    "37": [
      "Two weeks without a bath. Think of the water bill I've saved.",
      "Haven't washed in two weeks. Good thing this is radio.",
      "Two weeks since my last bath. Be honest. Can you somehow tell over subspace?",
    ],
    "38": [
      "I'd retire on Alpha Centauri. Pretty hard to beat the neighbors.",
      "Alpha Centauri. That's where I'd put my boots up.",
      "Go meet the people on Alpha Centauri. Makes retirement sound rather less like waiting around.",
    ],
    "39": [
      "Found artifacts on Iconia. Even I wanted to keep looking after I had something worth carrying.",
      "Found old things on Iconia. Strange place. Sticks with you.",
      "I went looking for artifacts on Iconia and came home with more questions than cargo.",
    ],
    "40": [
      "Those strange ships in Blender? They'll open fire before you finish introducing your merchandise.",
      "Unknown hulls in Blender. They shoot. Keep clear.",
      "I tried to get a good look at those odd ships in Blender. Their idea of a greeting rather spoiled the view.",
    ],
    "41": [
      "Some Klingons will pick a fight over your face. I'd keep the viewscreen off.",
      "Klingons might shoot you for being ugly. Radio only, friend.",
      "Lovely personality, I'm sure. Might lead with that before a Klingon gets a look at you.",
    ],
    "42": [
      "Klingons enjoy a slow public execution. I wouldn't care to be the entertainment.",
      "Hear a Klingon crowd cheering? Make sure it isn't for you.",
      "I'd avoid the Klingons. When strangers are cheering your name there, the evening can still go very badly.",
    ],
    "43": [
      "Orion women are green. There's one fact I won't charge you for.",
      "Orion women have green skin. What, you needed a second opinion?",
      "Yes, Orion women really are green. Your screen's fine.",
    ],
    "44": [
      "Like my hair? Genuine article. Very low overhead.",
      "Grew this hair myself. You got a problem with the finish?",
      "What do you mean, where did I get my hair? It came with the head.",
    ],
    "45": [
      "Half of subspace wants to sell me dirty pictures. The other half wants me to renew.",
      "Can't get a clear channel for all the porn. Used to be you could just call a ship.",
      "You know what's actually hard to find on subspace? Somebody wearing a uniform.",
    ],
    "48": [
      "Resources, my friend. Everybody wants the hero's chair. Nobody asks who sold them the metal.",
      "Haul resources. They build every fancy ship out of something.",
      "There's a fortune in a cargo hold full of ordinary stuff. Nobody writes songs about that captain.",
    ],
    "49": [
      "Ever see what humans left in Paso? Even I wouldn't try to sell that as progress.",
      "Paso's full of reminders of what humans did to the Lysians. Ugly work.",
      "On Paso I keep thinking about the Lysians. Funny who gets to call something a legacy.",
    ],
    "50": [
      "Go invoice somebody else.",
      "Piss off, will you?",
      "I had a lovely quiet moment going. Piss off.",
    ],
    "51": [
      "Sorry. Thought I had a Danubian Slime Maggot on the line. No offense to my regular customers.",
      "Thought you were a Danubian Slime Maggot. Reception's better now. A little.",
      "A Danubian Slime Maggot! Oh. Shall we both pretend I said ‘good morning’?",
    ],
    "52": [
      "A Ferengi estate can sell the deceased in pieces. Now that's having equity in yourself.",
      "Ferengi sell pieces of their dead. Don't put me down for any.",
      "Imagine attending a Ferengi funeral and coming home with change and a bit of Uncle.",
    ],
    "53": [
      "Live long. Prosper. Especially the second part.",
      "Long life to you. Prosper if you've got time.",
      "Live long and prosper. I've always wondered whether you can do those in reverse.",
    ],
    "54": [
      "May the Force be with you. Wrong franchise? Forget I quoted you.",
      "Use the Force. Hang on. Wrong ship.",
      "May the Force be with... oh dear. I know exactly which program I've been watching.",
    ],
    "55": [
      "Delpins look like dolphins. Smart enough to know when you're overcharging, too.",
      "Met a Delpin? Looks like a dolphin. Sharp as a tack.",
      "Look a Delpin in the eye and tell me which of you is studying the other.",
    ],
    "56": [
      "Another loser bought a ship. At least somebody made a sale.",
      "Great. They let you have a ship too.",
      "Oh good, another idiot with a viewscreen. The last one almost let me get some sleep.",
    ],
    "57": [
      "Beam over and collect your complimentary kick in the rear.",
      "Beam over. Got a boot I'd like you to meet.",
      "Care to beam over? I've been practicing a very specific sort of kick.",
    ],
    "58": [
      "Never seen your species. Does that face cost extra or is it standard?",
      "New face. Can't say I like the design.",
      "I've never met your kind before. Is this a flattering camera angle for you?",
    ],
    "59": [
      "Kiss my exhaust port. No charge.",
      "My exhaust port could use a kiss.",
      "There's an exhaust port back there that would love to hear your opinion.",
    ],
    "60": [
      "Fancy beaming over, gorgeous? Oh. On second thought, let's cancel that appointment.",
      "Thought you were flirting. Forget the beam-over.",
      "Well hello, gorgeous. Shall I put on some music? Oh, I see. Never mind the music.",
    ],
    "62": [
      "Ferengi ears aren't the only things that come oversized.",
      "Heard the one about Ferengi males? Wasn't about the ears.",
      "Everyone stares at a Ferengi's ears. Apparently everyone looks up too soon.",
    ],
    "63": [
      "The Great Leprechaun promises salvation. I do hope you've read the fine print.",
      "Follow the Great Leprechaun. That's what the Circle keeps telling me.",
      "The Circle of the Leprechauns would like a word about your soul. Personally I'd ask why they want it.",
    ],
    "64": [
      "Thought I saw an X-wing. Wonder what the licensing fee on that would be.",
      "Four wings, crossed. Could've sworn it was an X-wing. Must need sleep.",
      "Tell me you saw that X-wing too. Otherwise I have to have a word with the writers.",
    ],
    "65": [
      "Still no sixth Harry Potter. I'd have made a killing on advance orders by now.",
      "Still waiting on Harry Potter six. Plenty of time on watch to read the first five again.",
      "Maybe the sixth Harry Potter book is under an invisibility cloak. Only explanation I've got.",
    ],
    "66": [
      "Seventeen editions of Star Wars and now the blasters are walkie-talkies. Sell the same movie eighteen times and I might respect it.",
      "They swapped the blasters for radios in Star Wars. Guess everybody calls in the hits now.",
      "In the seventeenth cut they duel with walkie-talkies. Do you suppose the next cut will have a busy signal?",
    ],
    "67": [
      "Fine ship. Ideal place for a bird to do its business.",
      "Nice hull. Needs a great big bird dropping.",
      "Lovely ship. If I were a pigeon, I'd call it an opportunity.",
    ],
    "69": [
      "Earth or the Klingons? Whoever wins, little ships like us pay.",
      "Don't much care which side wins if both intend to turn us into phaser dust.",
      "They ask who's winning the war. Anybody asked what winning looks like from our end of a phaser?",
    ],
    "70": [
      "Are those nacelles folded up, or do I get especially good rates today?",
      "Nice nacelles. Do they always do that when somebody calls?",
      "Look at those nacelles. Should I give the two of you a minute?",
    ],
    "71": [
      "I'm carrying Orion women. Can't talk. Let's call it an important passenger consultation.",
      "Orion passengers aboard. Now is a bad time to call.",
      "The Orion ladies and I are in the middle of... well, the middle is private.",
    ],
    "72": [
      "Humans went and made cats extinct decorating their saucers. I'd pay good money just to hear one purr.",
      "Miss cats. Never should've put the little things on saucers.",
      "Who looked at a purring cat and thought ‘hood ornament’? Humans have a lot to answer for.",
    ],
    "73": [
      "Pull my nacelle. First one's free.",
      "Pull the nacelle. Other one.",
      "Go on, pull my warp nacelle. I promise this is exactly as childish as you think.",
    ],
    "74": [
      "Newgrounds owns the Internet now. Should've bought in early.",
      "Newgrounds took over the Internet. Used to be you had to type a whole address.",
      "The entire Internet belongs to Newgrounds. Does that make every website a front page?",
    ],
    "75": [
      "Six fingers. Makes counting change a little quicker.",
      "Six fingers. Family trait. Handy for hanging on.",
      "Count again. Yes, six. You should see the family waving goodbye.",
    ],
    "76": [
      "Got the whole ship wholesale. That's the bit I like people to admire.",
      "Bought her wholesale. Flies retail, same as yours.",
      "You're looking at a wholesale ship. I try to mention that before anyone asks about the paint.",
    ],
    "78": [
      "Mother said never talk to strangers. Didn't say anything about taking their orders.",
      "Mum said don't talk to strangers. You've had your warning.",
      "Mother warned me about strangers. It never occurred to her they might call long distance.",
    ],
    "79": [
      "Your ship looks like something I'd pay someone to clean up.",
      "Seen better-looking things in the head.",
      "Is that your ship? Oh. I was about to report a sanitation problem.",
    ],
    "80": [
      "May the Force be with you. It's cheaper than an escort.",
      "May the Force ride along.",
      "May the Force be with you. I rather like saying that.",
    ],
    "81": [
      "You are my sunshine... Tell me, would you pay to hear the rest?",
      "My only sunshine... Didn't know this mic was on.",
      "You are my sunshine, my only sunshine... Oh, were you calling to request something?",
    ],
    "82": [
      "On Trill, some figures are rather more distracting than the ones in my accounts.",
      "Trill women. Hard to keep my eyes where they belong.",
      "I had a perfectly sensible question for that Trill woman. Then I looked down and forgot it.",
    ],
    "83": [
      "Interested in a little kissing? No obligation.",
      "Feel like making out?",
      "We've exchanged precisely one look. Shall we skip to kissing?",
    ],
    "84": [
      "Earth made atheism the official religion. Imagine trying to fill out that tax form.",
      "Official religion on Earth is atheism. Can't make head or tail of that.",
      "If atheism is the official religion on Earth, what does a religious dissenter believe?",
    ],
    "85": [
      "An old CD player. Lovely piece. I can tell you what I want for it, if you can tell me what a CD is.",
      "Got an old CD player. Any use to you?",
      "Would you like a CD player? It looks terribly lonely without whatever a CD was.",
    ],
    "86": [
      "Come back after Star Trek. There's very little I'd interrupt this episode for.",
      "Keep it down. Star Trek's on.",
      "We can talk as soon as Star Trek is over. Unless the next one's the good one.",
    ],
    "87": [
      "You and I have more in common than either of us would admit in a negotiation.",
      "You and me? Same sort, I reckon.",
      "Funny. The longer we look at each other, the less strange you seem.",
    ],
    "88": [
      "Every time I fill this ship I half expect a thank-you note from the fuel dealer.",
      "This tub drinks fuel like it's got a second tank with no bottom.",
      "I keep wondering where all my fuel goes. Perhaps the ship has a hobby.",
    ],
    "89": [
      "New ship? Come on, you can tell me what you paid.",
      "That hull new? Still looks straight.",
      "Nice ship. Is it new, or do you just know which side to show the camera?",
    ],
    "90": [
      "Just you? I was expecting a fleet's worth of business.",
      "Where's your fleet, buddy?",
      "Did you lose the rest of your fleet or are they all late?",
    ],
    "92": [
      "Bajoran sailing ships. All that sail and I still wouldn't buy one.",
      "Give me an engine. You can keep the Bajoran sail.",
      "Bajoran sailing ships look romantic right up until you want to get somewhere.",
    ],
    "93": [
      "Could you kindly take your custom elsewhere for a little while?",
      "Leave me in peace, would you?",
      "I'd very much like to be alone. Shall we try that for a minute?",
    ],
    "94": [
      "Make it quick. You're taking up billable silence.",
      "Busy. Use fewer words.",
      "Does it look like I'm staring at this console for the scenery?",
    ],
  };
  const secondBeat = {
    "1": [
      "Think what it takes to keep a Romulan home.",
      "There's no customer in Kardon who'll sign for a delivery anymore.",
      "Romulans don't scare easy. That's what bothers me.",
      "Nobody seems able to tell me who did it. That part bothers me more than the rest.",
    ],
    "3": [
      "Bajor's had its fill of other people's flags.",
      "You should hear what my friend calls a change of management.",
      "Different uniforms. Same people getting shoved about.",
      "Funny how everybody has plans for Bajor except the people they ask.",
    ],
    "5": [
      "I wish I could forget the people watching.",
      "An audience is the part I can't forgive.",
      "It's the cheering I remember. Leave it there.",
      "Do you really want the rest of that story? I wish I hadn't seen it.",
    ],
    "6": [
      "Once was enough for me, kid.",
      "I wouldn't go back even with passage paid both ways.",
      "Nothing in Vex worth going back for. Believe me.",
      "‘What's it like?’ is a better question to live with than the answer.",
    ],
    "8": [
      "Desperate people make desperate deals.",
      "It's a lousy bargaining position when the other fellow knows you're desperate.",
      "War eats everything you feed it. Then it wants more.",
      "Who do you suppose gets to tell a whole planet it's running out of things to sell?",
    ],
    "9": [
      "Can't blame Bajor for keeping an eye on the door.",
      "I don't expect the Bajorans to take anything on trust.",
      "Let Bajor have a quiet watch for once.",
      "Two occupations will do that to a planet.",
    ],
    "10": [
      "I said the Ferengi have the goods. I didn't say they're cheap.",
      "Oh, the Ferengi will charge you. You just get spared the speech.",
      "Bring money. I said better shopping, not cheap shopping.",
      "On Earth the lecture is complimentary. On Ferenginar, I suspect they'd charge for it.",
    ],
    "12": [
      "It's the Jem'Hadar I'm hearing about. That's plenty.",
      "A tip isn't a bounty. Mind who's paying you, if anybody.",
      "Blender. Jem'Hadar. That's all I can vouch for.",
      "If you're asking how many, the story didn't come with a roll call.",
    ],
    "15": [
      "Go on, have a proper look at the paint.",
      "The paint's included. The ship itself is another matter.",
      "Just don't lean on it.",
      "I was going for ‘distinguished.’ You can say it.",
    ],
    "16": [
      "A little peace would be nice too.",
      "Buckets, my friend. Think about the buckets.",
      "I'd take the quiet berth without the fancy tap.",
      "First fellow to build a dam would spoil the whole thing.",
    ],
    "17": [
      "I'd rather show you the dents than collect another one.",
      "Dents like that are hard to pass off as a premium finish.",
      "Don't underestimate Cardassian gunners.",
      "I'd have preferred a souvenir I could put on a shelf.",
    ],
    "18": [
      "Still here?",
      "I assure you, the closed sign works on both sides.",
      "Still means go.",
      "I was hoping silence would be the next part.",
    ],
    "19": [
      "Yes, you in particular.",
      "There isn't a bulk discount on annoying me.",
      "You're doing it again.",
      "Amazing. You found a way to keep doing it.",
    ],
    "20": [
      "That about covers it.",
      "I'm fresh out of free conversation.",
      "Nothing to add.",
      "You're getting a remarkably long explanation of ‘nothing.’",
    ],
    "21": [
      "All right, maybe it's the screen.",
      "I do offer a very flattering audio-only channel.",
      "Try turning the camera off.",
      "If that was your good side, let's leave the camera where it is.",
    ],
    "24": [
      "Very impressive diploma. Very empty calendar.",
      "I'm open to offers. The diploma isn't doing much earning by itself.",
      "Paper won't fly the ship. That's what employers keep telling me.",
      "I can prove logically that somebody ought to hire me. Hasn't helped yet.",
    ],
    "25": [
      "It said Neg'Var right on the sales pitch.",
      "No, I didn't get ‘modified’ defined in writing. Very funny.",
      "Might've started life as a Neg'Var. Might've started as a spoon.",
      "I'm beginning to suspect ‘modified’ was doing a lot of work in that sentence.",
    ],
    "26": [
      "It's the ears. I keep coming back to the ears.",
      "One size fits two civilizations. Beautiful.",
      "I wouldn't try telling them apart by the ears alone.",
      "Do they notice ours are round before we notice theirs are pointed?",
    ],
    "27": [
      "Part twenty-three. You heard me.",
      "Apparently you can put any number after a title and still sell tickets.",
      "Twenty-three of them. Somebody must still be watching.",
      "I wonder if the characters have seen all the previous ones.",
    ],
    "28": [
      "Refund? The thing won't even stand up straight.",
      "A refund? From a Ferengi who sold me foil? I'd have an easier time selling it back as wrapping paper.",
      "No refund. Still got the foil. Still need a sail.",
      "Do you think he'll take it back if I wrap a sandwich in it first?",
    ],
    "29": [
      "You wanted entertainment. I never said it was clever.",
      "I can't see the profit in annoying a Lysian for free.",
      "Find something better to do.",
      "I wonder what the Lysians call the people who do the teasing.",
    ],
    "30": [
      "Slimy. You'll understand if you go.",
      "No handshake deals on Biakisch. That's my last word.",
      "Bring a rag.",
      "It's the sort of description that makes sense the instant you touch down.",
    ],
    "31": [
      "Gorn remembers what humans did, whether it wants to or not.",
      "Some things ought to make you put the ledger down. Gorn's one.",
      "Still there. All of them. I'd rather talk about something else.",
      "Usually time hides what people did. Gorn doesn't have that luxury.",
    ],
    "32": [
      "You heard exactly what I said.",
      "No sale. I meant it.",
      "Pick on somebody who can hit back.",
      "I didn't ask because I admire it.",
    ],
    "36": [
      "Clever folks. Strange company.",
      "Get one talking about Flash and you'll discover time really is money.",
      "Good with code. Less good at calling it a night.",
      "Ask one a little question. Take provisions.",
    ],
    "37": [
      "Can't smell a thing on subspace, can you?",
      "How bad can it be? You're still on the line.",
      "Two weeks. Don't make me count the days.",
      "You did lean away from the screen just then.",
    ],
    "38": [
      "It's the people I like there.",
      "Good neighbors are the one luxury you can't simply order by the ton.",
      "Alpha Centauri. I'd settle there.",
      "Funny thing about a good place to retire. It's the company you remember.",
    ],
    "39": [
      "Iconia's the part I remember best.",
      "You want a proper lead? Ask me what I've heard about Iconia.",
      "Try asking about the artifacts on Iconia.",
      "There's more to Iconia than my one story. Ask about the artifacts.",
    ],
    "40": [
      "Those ships shoot. That's the part to remember.",
      "No structure to the negotiation when the opening bid is weapons fire.",
      "Didn't stop to read the lettering. They were shooting.",
      "It's difficult to study a silhouette while it's shooting at you.",
    ],
    "41": [
      "I wouldn't tempt them with a close-up.",
      "An audio-only greeting could save a fortune on repairs.",
      "Keep your face off their screen. Can't hurt.",
      "Perhaps leave your most flattering portrait at home.",
    ],
    "42": [
      "A cheering crowd isn't always good news.",
      "Spectator is a better position than attraction.",
      "I don't care for crowds that want blood.",
      "A horrible way to discover one has an audience.",
    ],
    "43": [
      "Green. That was the entire observation.",
      "No, I don't charge by the color.",
      "Green means green.",
      "You look as though you expected another color.",
    ],
    "44": [
      "No, you can't try it on.",
      "Authentic, and very definitely attached to the original owner.",
      "Pull it and we're going to have words.",
      "I didn't expect to spend this much of the call discussing my scalp.",
    ],
    "45": [
      "Does nobody use the radio to talk anymore?",
      "I could make a fortune selling a channel that stayed quiet.",
      "I'd settle for the weather report.",
      "I suppose somebody somewhere actually clicks on all those transmissions.",
    ],
    "48": [
      "The resources don't move themselves.",
      "Look at the next ship you see. Somebody sold every ton that went into her.",
      "There's steady work in the stuff everyone needs.",
      "Funny how everybody sees the ship and nobody sees the loads it took to build it.",
    ],
    "49": [
      "Paso isn't a story the humans ought to boast about.",
      "I'd rather hear the Lysians' side before buying the human version.",
      "Don't much like looking at what was left.",
      "It's the people left out of the story I keep thinking about.",
    ],
    "50": [
      "Did you need that in writing?",
      "There's no second offer coming.",
      "Off. That was the important part.",
      "Was there something ambiguous about ‘off’?",
    ],
    "51": [
      "Never mind. The picture's clearing up.",
      "Let's quietly agree I never called you a maggot.",
      "Close enough on a bad screen.",
      "This is going to be an awfully tricky introduction to start over.",
    ],
    "52": [
      "Imagine settling that estate.",
      "They really do mean ‘a piece of the estate.’",
      "When I go, leave me out of the inventory.",
      "It changes the meaning of ‘keeping a little something to remember him by.’",
    ],
    "53": [
      "Both, if you can manage them.",
      "Prosper long enough and the other half takes care of itself.",
      "Good wishes. Take 'em.",
      "It's a nice thing to wish on a stranger.",
    ],
    "54": [
      "Wrong story. You knew what I meant.",
      "Let's call it a misquoted quotation.",
      "Wrong galaxy. Happens.",
      "I blame the holodeck for that one.",
    ],
    "55": [
      "Cute doesn't mean stupid.",
      "I wouldn't try selling one cheap glass as crystal.",
      "Give a Delpin some credit.",
      "What's a dolphin supposed to look like when it's judging you?",
    ],
    "56": [
      "Oh, I'm sure you're a very special loser.",
      "The dealer must've been delighted to see you.",
      "Don't scratch the paint proving me wrong.",
      "The galaxy does seem very generous with the keys.",
    ],
    "57": [
      "I'm still waiting over here.",
      "Collection in person only.",
      "You know which end of a boot I mean.",
      "I see you're in no hurry to accept.",
    ],
    "58": [
      "I've seen plenty of faces. Yours is new.",
      "Let's call it a memorable first impression.",
      "Ugly's my opinion. You're welcome to yours.",
      "Perhaps yours is a face that grows on a person.",
    ],
    "59": [
      "Round the back. Can't miss it.",
      "No appointment needed.",
      "Aft end. Big opening.",
      "I'd draw you a diagram, but you're a captain.",
    ],
    "60": [
      "Ah. Never mind the invitation.",
      "I think we'll both benefit from calling off that engagement.",
      "Forget I asked.",
      "We've arrived at a rather awkward silence, haven't we?",
    ],
    "62": [
      "You know perfectly well what I mean.",
      "Some dimensions I leave out of the sales literature.",
      "Don't make me draw it.",
      "I see the ears have finally stopped being the interesting part.",
    ],
    "63": [
      "The Great Leprechaun. That's what they call him.",
      "Salvation is an awfully large promise to fit in small print.",
      "It's a circle. All I know.",
      "I haven't yet found out what a leprechaun wants with a starship crew.",
    ],
    "64": [
      "An X-wing, I swear. Or a very odd shadow.",
      "No, I can't produce a bill of sale for an X-wing.",
      "I know what four wings look like. Think I'll leave it at that.",
      "It's the sort of sight that gets edited out before anybody can back you up.",
    ],
    "65": [
      "Sixth book. Still waiting.",
      "There's a limit to what even I call a reasonable delivery window.",
      "I've got an empty spot on the shelf.",
      "At this point the wait deserves its own book.",
    ],
    "66": [
      "Walkie-talkies. In place of blasters. I wish I was kidding.",
      "I'm hanging on to any copy with the blasters still in it.",
      "What are they going to do, radio each other to death?",
      "I wonder if anyone will edit the edits next time.",
    ],
    "67": [
      "I did say it was a nice ship.",
      "Such a big target. A pigeon could hardly miss.",
      "Mind the topcoat.",
      "Take my word for it. It's a compliment among birds.",
    ],
    "69": [
      "Neither side ever asks us little guys.",
      "No margin in being somebody else's phaser dust.",
      "Don't want either of 'em firing my way.",
      "The big fleets tell the story. Everybody else is trying to live through it.",
    ],
    "70": [
      "Well? Are those nacelles stuck?",
      "Interesting expansion in your nacelles there, Captain.",
      "Won't ask again. Nice nacelles, though.",
      "You've gone awfully quiet about that folding mechanism.",
    ],
    "71": [
      "Busy. You can take my word for it.",
      "Passenger privacy. It's one of my better policies.",
      "Passengers come first. Call later.",
      "Some very interesting people would like their privacy back.",
    ],
    "72": [
      "I would've liked to have a cat.",
      "Can't put a fair price on a species that's gone.",
      "A cat belonged somewhere warm. Not on a saucer.",
      "I keep trying to imagine the last purr anybody heard.",
    ],
    "73": [
      "You'll have to come closer to pull it.",
      "No charge. No refunds either.",
      "Other nacelle, I said.",
      "Isn't the suspense almost better than the joke?",
    ],
    "74": [
      "Newgrounds. The whole Internet. Imagine.",
      "Somebody made a very good investment there.",
      "Must be a hell of a server room.",
      "Where do you go when you want to leave their website?",
    ],
    "75": [
      "Six. You can count if you like.",
      "An extra finger comes in especially handy on the sixth bar.",
      "Same as the family. Nothing wrong with the glove.",
      "I'd wave goodbye, but then you'd start counting again.",
    ],
    "76": [
      "Wholesale. That's the best thing about it.",
      "I'm particularly fond of the part where I didn't pay retail.",
      "Does the work. Cost less.",
      "You'd mention the price too if you'd got my deal.",
    ],
    "78": [
      "Mother wasn't very specific about the radio.",
      "She never mentioned customers, mind you.",
      "Mum had a point.",
      "She'd be absolutely delighted to know I'm discussing her with a stranger.",
    ],
    "79": [
      "Definitely your ship. Sorry you asked?",
      "I wouldn't park it under good lighting.",
      "It's the shape. Sorry you asked.",
      "I expect it looks considerably nicer from inside.",
    ],
    "80": [
      "The Force. With you. All the best.",
      "I don't have a price list for the Force.",
      "Take the good wishes.",
      "It's one of those phrases that always sounds like it deserves music.",
    ],
    "81": [
      "My only sunshine... Now I've lost my place.",
      "Rest of the concert by arrangement.",
      "Forgot the next bit.",
      "You've made me lose the tune. Probably for the best.",
    ],
    "82": [
      "That was an observation best kept to myself.",
      "We'll leave my private accounts out of this.",
      "Enough said, I reckon.",
      "I realize staring doesn't make for scintillating conversation.",
    ],
    "83": [
      "It was just a question.",
      "A perfectly simple yes-or-no proposition.",
      "Offer stands. No pressure.",
      "We can go back to talking about the weather if you'd rather.",
    ],
    "84": [
      "Confused me too.",
      "I'd hate to audit that department.",
      "Makes my head hurt.",
      "I wonder who gets to decide what counts as heresy.",
    ],
    "85": [
      "CD player. Old. Round things go in it, apparently.",
      "The player, I have. The little shiny discs are another conversation.",
      "You find a disc, we might find out if it works.",
      "I like the idea of a machine devoted entirely to playing one sort of circle.",
    ],
    "86": [
      "You're talking over the good part.",
      "Nobody's buying or selling until the credits roll.",
      "Quiet. Good bit coming up.",
      "Do you mind? Somebody is just about to say the important line.",
    ],
    "87": [
      "We're both out here, for one thing.",
      "Two captains trying to make a living. That's a start.",
      "Same dark outside both windows.",
      "There are two viewscreens in this conversation, remember.",
    ],
    "88": [
      "No idea where it all goes.",
      "Wouldn't mind being my own fuel supplier.",
      "I notice every time I fill her.",
      "Perhaps it's feeding something in the engine room.",
    ],
    "89": [
      "New or just well looked after?",
      "I like a well-kept ship. The asking price tends to agree.",
      "Keep the finish like that if you can.",
      "I love guessing a ship's age. I hate finding out I'm wrong.",
    ],
    "90": [
      "I only see the one of you.",
      "I was counting on more customers, that's all.",
      "Just asking. I only see you.",
      "Maybe everybody else missed the meeting.",
    ],
    "92": [
      "I'd sooner take a warp engine.",
      "Lovely silhouette. Still not buying.",
      "I'd miss the engine noise.",
      "I prefer looking at a Bajoran sail from a ship with a motor.",
    ],
    "93": [
      "A little quiet, please.",
      "I'm closing the channel for personal business.",
      "Peace. Please.",
      "Think of all the people you could be talking to instead.",
    ],
    "94": [
      "I've got a schedule, you know.",
      "That clock is ticking away the good part of my day.",
      "Still busy.",
      "If you keep asking what I'm doing I'll have to answer ‘talking to you.’",
    ],
  };
  const clueTakes = {
    "earth-pearl-earring": [
      "A Risan gallery lost a shipping crate near {place}. Gold flashed when the pilot saw it turn.",
      "Look near {place}. The survey report says a flat rectangle, turning edge-on. Watch for the glint.",
      "Somewhere near {place} a gallery crate is putting on a light show for an audience of one survey pilot.",
    ],
    "earth-roadster": [
      "A Ferengi lost a whole transport carrying one old Earth car. Try {place}. Somebody got a very expensive delivery exception.",
      "Old Earth ground car. Collector's transport went missing near {place}. Nobody brought the cargo home.",
      "A collector had room to ship a whole car through space. Pity his transport disappeared near {place}.",
    ],
    "earth-vanguard-1": [
      "Raiders ditched a metal sphere with bent antennas at {place}. Look under stolen antiquities, not scrap.",
      "Bent antennas on a little metal ball. Raiders left it near {place} when they dumped the old stuff.",
      "A little metal ball with crooked whiskers turned up on a raider's cargo list. Last seen near {place}.",
    ],
    "earth-voyager": [
      "There's a gold message on that old Earth probe. Before you ask, I said message. Abandoned survey site near {place}.",
      "Silent Earth probe, gold message still on it. Look round the old survey works near {place}.",
      "Imagine sending a golden hello from home and ending up in a deserted survey camp. Try {place}.",
    ],
    "earth-lageos-1": [
      "A ball covered in mirrors went overboard with a confiscated shipment near {place}. Ought to be easy to appraise your reflection.",
      "Mirrored sphere. Jettisoned with the archive cargo near {place}. Watch for a glint.",
      "Someone confiscated a little ball of mirrors and then threw it away near {place}. I wonder which decision took more paperwork.",
    ],
    "earth-pioneer-10": [
      "A tender disappeared near {place} with an old Earth probe. The engraved greeting comes with it.",
      "Frontier survey tender went missing at {place}. Its cargo was an Earth probe with an engraving.",
      "There's a greeting carved on an Earth probe out near {place}. The tender that picked it up never made it home.",
    ],
    "earth-pioneer-11": [
      "Unfinished delivery near {place}. Battered probe, broken cargo frame. I wouldn't promise mint condition.",
      "Check the snapped courier frame at {place}. Look for the probe's dish and the long booms.",
      "An antiquities courier missed its delivery near {place}. Something with a dish and very spindly arms may still be waiting.",
    ],
    "earth-snoopy": [
      "A whole piece of Earth's early Moon program went missing on the way to an exhibit. Look near {place}.",
      "Lost museum convoy, {place}. There's a small craft from the old Moon flights among that cargo.",
      "Something that once went to Earth's Moon got lost on the way to an exhibition. Rather grand for lost property. Try {place}.",
    ],
    "earth-phoenix": [
      "That vanished convoy at {place} had a First Contact exhibit. The Human warp prototype was the interesting lot.",
      "First Contact convoy didn't make it past {place}. Check for the early warp craft.",
      "A machine that helped humans say hello to the stars has gone missing near {place}. The exhibit convoy was carrying it.",
    ],
    "earth-les-1": [
      "A Badlands storm shook an old Earth satellite off a freighter. Try the central chart marker in {system}. No delivery signature there.",
      "Old Earth comm satellite broke loose in a storm. Use the central chart marker in {system}.",
      "Somewhere by the central chart marker in {system} there's an Earth satellite that lost its ride in a storm.",
    ],
    "earth-botany-bay": [
      "Salvage tow failed near {place}. ‘Earth sleeper ship,’ says one account. I wouldn't put that on a bill of sale yet.",
      "Tow gave out near {place}. Might be an Earth sleeper hull. Records disagree.",
      "One report calls it an Earth sleeper ship. Another isn't so sure. Both agree the tow failed near {place}.",
    ],
    "earth-ares-iv": [
      "Graviton trouble cost somebody an old command module near {place}. Records tie it to an early Mars flight.",
      "Graviton wake at {place}. Look for a command module. Damaged papers say Mars, very early crewed flight.",
      "There may be a bit of an early Mars expedition near {place}. A graviton disturbance left it there. The paperwork fared worse.",
    ],
    "earth-nx-alpha": [
      "An old Human warp-test reconstruction went missing with a prototype collection. Look by the abandoned fuel stop at {place}.",
      "Derelict fuel stop near {place}. Check for a reconstructed warp-test craft from an old collection.",
      "Of all the places for an early warp-test reconstruction to end up, try the empty filling station near {place}.",
    ],
    "earth-friendship-1": [
      "Quarantine anchorage, {place}. An abandoned survey ship had an early Earth probe with a goodwill message. No reply on file.",
      "Survey crew left its ship near {place}. Look at the quarantine anchorage for the old Earth probe.",
      "An Earth greeting went halfway across creation and ended up in quarantine. Try the abandoned survey anchorage near {place}.",
    ],
    "earth-conestoga": [
      "A reconstruction can still be worth the trip. Colony ship, broken cargo frame, near {place}.",
      "Colony convoy vanished near {place}. Frame broke. Reconstructed early colony ship should be drifting loose.",
      "Near {place}, a ship once meant to carry colonists slipped out of its own cargo frame. A reconstruction, the convoy records say.",
    ],
    "earth-kataan-probe": [
      "Dealers lost a shipment by the dead relay near {place}. Supposedly one piece holds a whole civilization's memories. How do you price that?",
      "Dead relay near {place}. Dealers lost something there that's said to carry a vanished people's memories.",
      "An entire people's memories in a missing parcel, if the dealers have it right. Look by the silent relay near {place}.",
    ],
    "earth-nomad": [
      "A smuggler left an ancient probe shell at {place}. Empty casing. Anybody charging for working innards is taking you for a ride.",
      "Probe casing near {place}. Smuggler vanished. The dangerous works were stripped out long ago.",
      "A machine smuggler disappeared near {place}. The old probe casing left behind is rather less murderous now it's empty.",
    ],
    "crossover-delorean": [
      "A buoy clocked an old silver car at 88 near {place}. The fine arrived a day before the customer. That's efficient billing.",
      "Silver ground car. Eighty-eight miles an hour near {place}. Ticket beat the car to port by a day.",
      "Explain this one. A silver car does 88 near {place}, and yesterday's mail already has the ticket.",
    ],
    "crossover-ecto-1": [
      "Four blue lights near {place} and an old Earth siren on the distress relay. Somebody's getting their money's worth out of the battery.",
      "Hear an Earth siren by {place}? Check the relay. Four blue lights on the roof.",
      "Somewhere near {place}, four little blue lights are still answering an emergency that's outlived the driver.",
    ],
    "crossover-iron-giant-head": [
      "A tug found iron near {place}. Would've been ordinary scrap, except the scrap looked the tug over first.",
      "Scrap tug near {place} spotted iron with one eye still lit. Big lump of rust. Watch for the glint.",
      "What do you do when the salvage looks back? A tug near {place} got one good look at a round eye in the rust.",
    ],
    "crossover-visitor-saucer": [
      "Pictures from {place} show a dark disc, lights on the rim, little green dome. Same dome in every frame. No idea what it would fetch.",
      "Survey camera near {place}. Dark saucer, rim lights, small green dome. Can't miss the shape.",
      "The camera near {place} has a whole sequence of a dark disc. The little green dome poses exactly the same in every shot.",
    ],
    "crossover-dead-kenny": [
      "Lost property at {place}. Orange parka, mittens included. Be advised the mittens aren't empty.",
      "Check the lost-property beacon near {place}. Orange coat. Something's still in the mittens.",
      "The beacon near {place} says ‘orange parka.’ The recovery photo raises a rather important question about who is wearing it.",
    ],
    "crossover-planet-express": [
      "There's a parcel locker at {place} still after a signature. Last thing on its camera was green with a red stripe.",
      "Try the parcel locker near {place}. Wants a signature. Green hull with a red stripe on the dock camera.",
      "Imagine being the last parcel locker in space still waiting for its driver. This one's near {place}. Look for green with a red stripe.",
    ],
    "crossover-r2-upper": [
      "Three notes every night on the buoy near {place}. Camera shows a silver dome with one red light. Could be the shortest commercial ever recorded.",
      "Listen near {place}. Three notes. Buoy camera shows a small silver dome and a red light between calls.",
      "Something plays the same three notes every night near {place}. When it goes quiet, the buoy sees a red light on a silver dome.",
    ],
    "crossover-r2-lower": [
      "Salvage camera near {place} keeps logging a welder. Three empty footplates and a spark. I wouldn't approve the labor charge.",
      "Near {place}, check the salvage cradle. Three footplates. The flash between them keeps fooling the dock camera.",
      "The dock camera at {place} thinks someone's welding. Look closely. There are three footplates and nobody standing in them.",
    ],
  };

  function crewHash(ref, topic) {
    let hash = 2166136261;
    for (const character of `${topic}:${ref.category}:${ref.id}:${ref.generation || 0}`) {
      hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
    }
    return (hash ^ (hash >>> 16)) >>> 0;
  }

  function profile(ref) {
    return ref ? crewHash(ref, 'voice') % 4 : 0;
  }

  function speak(ref, key, ...values) {
    return render(ref, replies[key], ...values);
  }

  function render(ref, variants, ...values) {
    const line = variants[profile(ref)];
    return line.replace(/\{(\d+)\}/g, (_, index) => String(values[index]));
  }

  function greeting(ref, id, original) {
    return hailTakes[id]?.[profile(ref) - 1] ?? original;
  }

  function followUp(ref, id) {
    return secondBeat[id]?.[profile(ref)];
  }

  function clue(ref, id, original, landmark) {
    const take = clueTakes[id]?.[profile(ref) - 1];
    if (!take || !landmark) return original;
    return take.replace(/\{(place|system)\}/g, (_, part) => part === 'system' ? landmark.system : landmark.name + ' in ' + landmark.system);
  }

  window.nativeCaptainVoices = Object.freeze({crewHash, profile, render, speak, greeting, followUp, clue});
})();
