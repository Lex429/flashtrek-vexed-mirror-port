/* Vex Xiang's FlashTrek: Broken Mirror, trdtxt. Keep the original one-based
   IDs so restored features can enable their lines without renumbering them. */
(() => {
  'use strict';
  const greetings = Object.freeze({
    1: "I hear rumors that the Romulans were close allies with a race in the Kardon sector. The planet had been utterly destroyed by some alien invader. Ever since, the Romulans haven't been outside their system. Something sure scared them.",
    3: "According to a Cardassian friend of mine, their government is up in arms that the Earth Empire ended their occupation of this planet called Bajor. They'd like nothing more than for someone to come in and wipe those people off the map.",
    5: "Ever witnessed a Klingon public torture of a human? Its pretty common sport these days. Never thought I'd see a human skinned alive. It's a sight you don't soon forget, let me tell you.",
    6: "I've been to the Vex system, yeah. Strange things go on there...like you wouldn't believe. Its your worst nightmare come true. Never even venture there. You'll be dead before you know what happened. Take it from me, kid.",
    8: "Humans are so desperate. They'll sell their left arm if it means supporting their war effort. Can't say I blame them. The Klingons are brutal to those people...I guess the humans finally got what was coming to them, eh?",
    9: "The Bajorans are pretty frightened of other races at the moment. They suffered a long occupation from the Cardassians, and then the Earth Empire. With Earth out of the way, they're waiting for Cardassia to claim them again. I'm sure they'd be happy to be rid of the Cardassians once and for all.",
    10: "Earth is a waste dump. No use going there anymore. Try the Ferengi, they sell just about anything and you won't have to hear them whine about their stupid war.",
    12: "I hear there's a fleet of Jem'Hadar ships in the Blender system. They're a real thorn in Earth's backside. No one would miss them, that's for sure, if you know what I mean.",
    15: "Like my ship? I just had it repainted. There's no reason to go around looking like a scum-bag, now is there?",
    16: "I wish there was a land where latinum flows like water and all is peaceful and happy.",
    17: "Look at my ship all bruised. I had a run-in with a Cardassian. Those people sure do know how to fight.",
    18: "Go away.",
    19: "You're annoying me.",
    20: "I have nothing to say to you.",
    21: "You're an ugly looking thing, aren't you? Was your mother a Terellian Slug?",
    24: "Like my degree? I just completed a full range of courses at a Vulcan University! But I still can't find a job.",
    25: "I just bought this ship from a Ferengi who told me it was a modified Klingon Neg'Var Class. I don't know, it just doesn't look like one to me. But, why would he lie?",
    26: "Vulcans and Romulans both have pointed ears. Isn't that strange?",
    27: "Trekkies Part 23 is coming out to a holodeck near you. Don't miss it!",
    28: "I bought a Bajoran Solar Sail from a Ferengi trader, but it turned out to be painted tin foil.",
    29: "Looking for some fun? Go tease some Lysians, those people are so pathetic.",
    30: "Stay away from Biakisch, those people are slimy.",
    31: "Ever been to Gorn? The whole planet is covered with corpses that just won't decompose. Oh, what a legacy humans have left behind.",
    32: "Torture any helpless species today? You make me sick.",
    36: "There's some pretty smart programmers on Flash. But they're all a bunch of geeks.",
    37: "It's been two weeks since I had a bath. You can't tell can you?",
    38: "If you're smart you'll retire on Alpha Centauri. Its the best population nowadays.",
    39: "I found some great artifacts on Iconia last time I was there. Its such a mysterious world.",
    40: "There are some strange looking ships in the Blender system. I've never seen them before. But be careful if you go there, they don't hesitate to attack you.",
    41: "Be careful, friend. Some Klingons will come after you just for the fact that you're ugly.",
    42: "Unless you like to die slowly while surrounded by laughing and cheering spectators, I'd stay away from the Klingons if I were you.",
    43: "Orion women have green skin.",
    44: "Do you like my hair? I grow it myself.",
    45: "Subspace comm networks are clogged with nothing but porn. What's the galaxy coming to?",
    48: "Selling resources is a pretty big business. There are fortunes to be made, my friend.",
    49: "Ever been to Paso? It's one of those human legacies. Maybe they should dig up some Lysian skeletons and piss on them just to seal the deal.",
    50: "Piss off.",
    51: "What the? How did you learn to...oh, wait, I mistook you for a Danubian Slime Maggot.",
    52: "Did you know the Ferengi cut up their dead into little pieces and sell them?",
    53: "Live long and prosper!",
    54: "May the force be with you! No, wait, that's not right.",
    55: "Ever seen a Delpin? Cute little dolphin-looking aliens. Smart, too.",
    56: "Oh, good, another loser with a ship. Don't have enough of those already.",
    57: "Why don't you beam over here so I can kick you in the tooshie?",
    58: "I've never seen one of you before. You sure are ugly.",
    59: "Kiss my exhaust port.",
    60: "Hey there sexy, want to beam over and have some fun? I can do...oh wait, you're impotent. Nevermind.",
    62: "Ferengi males don't just have big ears, if you know what I mean.",
    63: "Follow the Path of the Great Leprechaun. Join the Circle of the Leprechauns and save your soul.",
    64: "I could have sworn I saw an X-Wing fly by. But that kind of cross-over would never happen.",
    65: "Can you believe the sixth Harry Potter book STILL  isn't out?",
    66: "The seventeenth special edition Star Wars movie just came out. They replaced all the blasters with walkie talkies.",
    67: "Nice ship. For me to poop on!",
    69: "Who will win the war? No one can say, but at any rate, I'd rather it not be either the Klingons or the Humans. We're phaser-dust either way.",
    70: "Are your warp nacelles folded up or are you just happy to see me?",
    71: "I can't talk now, I'm transporting Orion Green Women. We're, um, busy.",
    72: "I love kitty cats. Too bad the humans used them as starship saucer ornaments and they went extinct.",
    73: "Pull my warp nacelle.",
    74: "Can you believe Newgrounds.com took over the Internet?",
    75: "I have six fingers. Its a family thing.",
    76: "Like my ship? I bought it wholesale.",
    78: "My mother told me not to talk to strangers.",
    79: "Your ship looks like my poo.",
    80: "May the force be with you.",
    81: "You are my sunshine, my only sunshine...",
    82: "Trill women have huge knockers.",
    83: "Wanna make out?",
    84: "Earth made atheism the official religion, and people just got confused.",
    85: "Wanna buy an old CD player?",
    86: "Excuse me, I'm busy watching Star Trek.",
    87: "We're not all unalike, you and me.",
    88: "My ship sure does use alot of fuel.",
    89: "Hey, nice ship. Brand new?",
    90: "Where's the rest of your fleet buddy?",
    92: "Bajoran sailing ships suck.",
    93: "Can you leave me alone please?",
    94: "Can't you see I'm busy?",
  });
  const ids = Object.keys(greetings).map(Number);

  // A crew's voice survives reopening, travel and reload, including old saves.
  function crewHash(ref, topic) {
    let hash = 2166136261;
    for (const character of `${topic}:${ref.category}:${ref.id}:${ref.generation || 0}`) {
      hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
    }
    return (hash ^ (hash >>> 16)) >>> 0;
  }

  function greeting(state, ref) {
    const start = crewHash(ref, 'hail') % ids.length;
    for (let offset = 0; offset < ids.length; offset++) {
      const id = ids[(start + offset) % ids.length];
      if (id === 12 || id === 40) {
        // Only a populated Dominion Blender can field its original fleet.
        const blender = window.VexedMirrorWorld.systems.find(system => system.id === 29);
        const government = state.planetGovts?.[29] ?? blender.governmentId;
        const population = state.planetPopulationCounts?.[29] ?? (state.planetPopulations?.[29] ?? blender.populationBillions) * 1e9;
        if (government !== 13 || population <= 0) continue;
        if (id === 40 && (!(state.localPrestige?.[29] < 0) ||
            window.nativeShipComms.ceasefireForRegion(state, 29, 13))) continue;
      }
      return greetings[id];
    }
  }

  const format = n => n.toLocaleString('en-US', {maximumFractionDigits: 3});
  function tradeQuote(direction, row, maximum) {
    if (row.equipment || row.unit?.trim() !== 't' || !(maximum > 0)) return '';
    const tons = format(maximum), price = format(row.unitPrice);
    return direction === 'sell'
      ? `I am in the market for up to ${tons} tons of ${row.name}. If you have some I'll gladly buy them for ${price} bars per ton.`
      : `I have ${tons} tons of ${row.name} if you're interested. Price is firm at ${price} per ton.`;
  }
  window.nativeShipHailDialogue = Object.freeze({
    greeting, tradeQuote,
    topicFor: text => text === greetings[39] ? {topic: 'rumor', id: 'earth-kataan-probe'} : {},
    wantedFreight: (ref, goods) => crewHash(ref, 'freight') % goods.length,
    scan: name => `My scans indicate you have some ${name} in your cargo hold. Would you like to sell some?`,
    static: 'zzzzsssshhhhhh....',
    busy: 'Are we done here? I am on a busy schedule.',
    challenge: 'What do you want?',
    accepted: 'Apology accepted...do not let it happen again.',
    rejected: "Apology not accepted. I'm going to enjoy destroying your ship."
  });
})();
