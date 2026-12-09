/* Personal details and conversation topics are local to the crew and its saved contact. */
(() => {
  'use strict';
  const {crewHash, render, speak} = window.nativeCaptainVoices;
  const world = window.VexedMirrorWorld;
  const lines = {
    home: ["Home is {0}, Captain.", "Put {0} down as my home port.", "{0}. That's home.", "Out here I give a ship's name. Back in {0}, I can give my own."],
    miss: ["I miss it. I like waking up and knowing exactly where I am.", "I'd give up a paying run for a night in my own bunk back home.", "Yeah. Strange what you'd give for a floor that stays put.", "Sometimes I wake before my watch and for a second I think I'm there."],
    roam: ["I'm happy aboard. Ask me after a longer watch.", "I like home fine. I also like seeing what's for sale at the next stop.", "Give me a ship. I sleep better with the engines on.", "I like coming home. I like the morning we cast off almost as much."],
    homeDetail: ["It's the familiar voices I miss first.", "At home I know who'll give me credit. Takes time to earn that.", "I can find my bunk in the dark. Counts for a lot.", "A whole port can be talking and I'll still pick out a voice I know."],
    roamDetail: ["I like having a different view when I come off watch.", "There's always another port. I like finding out what's there.", "Can't stay tied up long. I get restless.", "Half the pleasure is seeing a light on the scope and wondering who's aboard."],
    atHome: ["We're in my home system now.", "Close to home today. Saves me a long trip back.", "Home system. Already here.", "Look out a port. Those are the stars I know best."],
    away: ["We're away from home at present.", "Home's a trip from here.", "Different stars out here.", "It's a different sky from the one I grew up under."],
    noReturn: ["I haven't set a course home.", "No homeward run booked.", "No orders to head home.", "I'd have to change my course to promise you a homecoming."],
    return: ["Our present course takes us back there.", "As it happens, home is my next stop.", "Already headed that way.", "Look at my course and you'll see I'm on my way back."],
    standby: ["Standing by for an assignment.", "I haven't signed for another run yet.", "Between jobs. Keeping watch.", "Quiet watch. The next set of orders hasn't come through."],
    tug: ["Sol freight duty. This run goes to {0}.", "I've got a delivery booked for {0}.", "Freight run. Next stop's {0}.", "Somebody at {0} is expecting a freighter. That's us."],
    orders: ["My orders read, “{0}”", "The contract says, “{0}”", "Here's the order. “{0}”", "I'll read you the line they gave me. “{0}”"],
    noReason: ["That's the extent of my orders.", "That's all I've agreed to.", "That's the whole job.", "If there's a grander plan, nobody thought to send me a copy."],
    noCargo: ["I've no freight in the hold for this run.", "There's no consignment aboard at present.", "No freight in the hold.", "You're welcome to read the manifest. It's a short read today."],
    same: ["{0}? That's my own flag.", "My registry says {0}. It means something to me.", "{0}. My people.", "I've flown the {0} colors long enough to call them mine."],
    warm: ["{0}? I'd open a channel.", "I'd hear a {0} captain's offer.", "{0}? I'd hail them first.", "If I saw {0} on the scope, I'd want to know who was on watch."],
    wary: ["{0}? I'd keep a little distance until we spoke.", "I'd want terms up front with a {0} captain.", "{0}? Shields ready till I know the crew.", "If {0} comes up on the scope, I like to have a word before they get too close."],
    neutral: ["{0}? Depends on the captain.", "With {0}, I'd look at the terms.", "{0}? Ask me which ship.", "I've never got much out of talking to a flag. I'd hail the {0} crew."],
    good: ["I've reason to welcome a {0} hail.", "A {0} transponder has some credit with me.", "{0}? One crew did right by us.", "I can think of a {0} ship I'd be glad to see again."],
    bad: ["I've reason to be careful around a {0} ship.", "Somebody flying the {0} flag cost me peace of mind.", "{0}? One of those ships gave us trouble.", "I remember hearing {0} on the channel and wishing for a quieter watch."],
    noIncident: ["That's my opinion. I have no particular incident to report.", "Personal judgment. I've no specific deal to point to.", "Just my take. Got no story to go with it.", "That's how I feel. I couldn't give you a ship and a date for it."],
    individual: ["I'd judge the next captain on their own conduct.", "A new captain gets a chance to make their own deal.", "Different crew, different story.", "Next time that flag comes up, there'll be somebody else's voice on the channel."],
    you: ["Yes, Captain. You were flying {0} then.", "Your ship. I had you down as {0} at the time.", "You. Flag read {0} that day.", "I knew the voice. Your transponder said {0} when it happened."],
    noYou: ["I wasn't referring to you personally.", "I'm talking about the flag in general.", "No. I meant the flag.", "I meant the colors on the hull. I wasn't telling a story about your ship."],
  };
  const say = (ref, key, ...facts) => render(ref, lines[key], ...facts);
  const systemName = id => id === 1 ? 'Sol' : world.systems.find(s => s.id === id)?.name;
  const aliases = {1:'earth|terran|terrans|humans',2:'klingons?',3:'cardassians?',4:'bajorans?',5:'vulcans?',6:'romulans?',7:'ferengi',8:'andorians?',9:'delpins?',10:'lysians?',11:'tholians?',12:'independents?',13:'dominion|jem hadar',14:'borg',15:'pirates?'};
  const flags = world.governments.filter(g => g.id && g.id !== 16).map(g => ({
    ...g, match:new RegExp('\\b(?:' + g.name.toLowerCase() + (aliases[g.id] ? '|' + aliases[g.id] : '') + ')\\b')
  }));
  const follow = /^(?:why(?: is that|s that| not)?|how (?:come|so)|tell me more(?: about (?:that|it))?|go on|what (?:else|do you mean)|really|and then)$/;
  const location = /^(?:where(?: (?:exactly|to|is (?:that|it)|was (?:that|it)|did (?:that|it) happen|are you (?:going|headed)))?|which (?:port|system)(?: was that(?: in)?)?|next stop)$/;
  const personal = /^(?:(?:wait |so )?(?:you mean me|(?:do )?you (?:mean|remember) (?:me|us)|was that me|was it me|me))$/;
  function home(ref, status, words) {
    const ship = status.target.entity;
    const base = status.contact.home || ship.homeBase;
    const id = base?.system || ship.homeSystem || ship.seedSystem || (ref.category === 'tug' ? 1 : null);
    if (!systemName(id)) return {text:speak(ref,'noPosition'), memory:{topic:'home'}};
    const port = base?.port || 0, system = systemName(id);
    const body = port && (id === 1 ? window.nativeSolEconomy.names[port] : window.nativeSystemCatalog?.bodies(id).find(b => b.id === port)?.name);
    const place = body && body !== system ? body + ', ' + system : system;
    const misses = crewHash(ref,'homesick') % 2 === 0;
    const here = ship.system === id;
    let key = 'home';
    if (/\b(?:miss(?:ing)?|homesick|long for|think about|feel about)\b/.test(words)) key = misses ? 'miss' : 'roam';
    else if (/\b(?:return|back|visit|again)\b/.test(words)) {
      const next = ship.task?.status === 'active' ? ship.task.destination?.system : null;
      key = here ? 'atHome' : (next ?? (ship.assignment ? 1 : ship.destinationSystem)) === id ? 'return' : 'noReturn';
    } else if (/\b(?:far|near|close|away|here now)\b/.test(words)) key = here ? 'atHome' : 'away';
    else if (follow.test(words) || /\b(?:like (?:there|about it)|miss (?:the )?most|favorite thing)\b/.test(words)) key = misses ? 'homeDetail' : 'roamDetail';
    let text = say(ref,key,place);
    if ((key === 'miss' || key === 'roam') && status.contact.chat?.topic !== 'home') text = say(ref,'home',place) + ' ' + text;
    return {text, home:{system:id, port}, memory:{topic:'home'}};
  }

  const jobs = {freight:'a freight delivery',delivery:'a cargo delivery',trade:'a supply run',mining:'a mining run',repair:'a repair mission',rescue:'a rescue mission',patrol:'patrol duty',reposition:'our next port of call',idle:'standby duty'};
  function duty(ref, ship, words, route) {
    const job = ship.task?.status === 'active' ? ship.task : null;
    const assignment = ship.assignment;
    const cargo = ship.cargo?.tons > 0 ? ship.cargo : assignment && ship.tons > 0 ? {tons:ship.tons,good:ship.good} : null;
    const manifest = cargo ? speak(ref,'carry',cargo.tons.toLocaleString(),cargo.name || window.nativeSolEconomy.goods[cargo.good] || 'cargo').trim() : null;
    const detail = job?.reason || job?.description;
    let text;
    if (location.test(words)) text = route(ship,ref).text;
    else if (/\b(?:carrying|cargo|hauling|on board|in the hold)\b/.test(words)) text = manifest || say(ref,'noCargo');
    else if (ship.phase === 'disabled') text = speak(ref,'jobDisabled');
    else if (follow.test(words)) text = detail ? say(ref,'orders',detail) : (assignment ? say(ref,'tug',window.nativeSolEconomy.names[assignment.to] || 'the receiving port') : say(ref,'noReason'));
    else {
      text = job ? speak(ref,'job',jobs[job.kind] || 'local operations',detail ? ' '+detail : '')
        : assignment ? say(ref,'tug',window.nativeSolEconomy.names[assignment.to] || 'the receiving port') : say(ref,'standby');
      if (manifest) text += ' ' + manifest;
      if (assignment || job && cargo) text += speak(ref,'jobReserved');
    }
    return {text, memory:{topic:'duty'}};
  }

  function opinion(ref, status, flag, words, prior) {
    const ship = status.target.entity;
    const evidence = prior?.event || window.nativeCaptainTrust.read(ship)?.flags?.[flag.id];
    const memory = {topic:'opinion',flag:flag.id,...(evidence ? {event:evidence} : {})};
    const hasStory = evidence && ['hit','help','trade','threaten'].includes(evidence.kind);
    let text;
    if (personal.test(words)) text = hasStory ? say(ref,'you',flag.name) + ' ' + window.nativeCaptainExperiences.story(ref,evidence) : say(ref,'noYou');
    else if (location.test(words)) text = hasStory && systemName(evidence.system) ? speak(ref,'whereEvent',systemName(evidence.system)) : say(ref,'noIncident');
    else if (/\b(?:all of them|every (?:one|crew)|all (?:of )?the|whole faction)\b/.test(words)) text = say(ref,'individual');
    else if (follow.test(words) || /\b(?:what happened|did they do|did (?:they|i) do|give me an example)\b/.test(words)) {
      text = hasStory ? window.nativeCaptainExperiences.story(ref,evidence) : say(ref,'noIncident');
    } else {
      const lean = ['warm','neutral','wary'][crewHash(ref,'opinion-'+flag.id)%3];
      const key = hasStory ? (['help','trade'].includes(evidence.kind) ? 'good' : 'bad')
        : window.nativeFactionDefence.allegiance(ship) === flag.id ? 'same' : lean;
      text = say(ref,key,flag.name);
    }
    return {text,memory};
  }

  function answer(state, ref, status, words, memory, route, hint) {
    const q = words.replace(/^(?:and |but )/,'');
    const aboutHome = /\b(?:your (?:home|homeworld|hometown)|homesick|back home|miss home|miss your home|call home|feel about home|wheres home|where (?:are you|do you come|did you grow up) from|where did you grow up|where you from)\b/.test(q);
    if (aboutHome || hint === 'home' || memory.topic === 'home' && (follow.test(q) || location.test(q) || /^(?:(?:do you |ever )?(?:miss (?:it|the place)|go back|visit)|(?:how )?(?:far|close) (?:is it|away)|what(?:s it like there| do you miss most)|(?:are you|going|headed|when are you going) (?:back|there)|is it (?:near|far))\b/.test(q))) {
      return home(ref,status,q);
    }
    const flag = flags.find(g => g.match.test(q));
    if (flag && (hint === 'opinion' || /\b(?:feel|thoughts|opinion|think|like|trust|hate|views|make of|take on|what about|fond of)\b/.test(q))) return opinion(ref,status,flag,q);
    if (memory.topic === 'opinion' && (follow.test(q) || location.test(q) || personal.test(q) || /^(?:what (?:happened|did (?:they|i) do)|all of them|(?:so )?every crew|give me an example)$/.test(q))) {
      if (personal.test(q) && q.includes('remember') && !memory.event) return null;
      const last = flags.find(g => g.id === memory.flag);
      if (last) return opinion(ref,status,last,q,memory);
    }
    if (hint === 'duty' || /\b(?:what (?:are you|re you|brings you|brought you) (?:doing|out here|here)|what brings you|what are your orders|why are you (?:here|out here)|whats your (?:job|assignment|mission)|what keeps you busy)\b/.test(q) ||
      memory.topic === 'duty' && (follow.test(q) || location.test(q) || /^(?:whats (?:aboard|in the hold)|what are you (?:hauling|carrying)|any cargo)(?: on (?:this|that) run)?$/.test(q))) return duty(ref,status.target.entity,q,route);
    return null;
  }
  window.nativeCaptainSocial = Object.freeze({answer,duty});
})();
