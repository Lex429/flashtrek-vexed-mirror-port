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
    shareHome: ["How long since you were last home, Captain?", "A long run feels longer when you miss someone. Who's waiting for you?", "I hear you. What do you miss most?", "Even with a full crew it can get lonely. Been away long?"],
    motivation: ["A good watch crew. I'd miss them if I went ashore.", "Finding something worth the trip at the next port.", "Somebody has to bring this crew home.", "That moment when a new port comes into view."],
    childhood: ["As a kid? I mostly wanted to see what was past the port lights.", "I pictured owning a ship. The paperwork came as a surprise.", "I wanted the helm. Nobody mentioned the night watches.", "At that age I would've gone aboard anything that flew."],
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
  const sharesHomesickness = /\b(?:i (?:really |also )?miss (?:my |being (?:back )?)?home|im homesick|i get homesick)\b/;
  const homeDetail = /\bwhat (?:do you miss|is it you miss)(?: the)? (?:most|about)\b/;
  const motivation = /^(?:so )?what keeps you going(?: out here)?$/;
  const childhood = /\b(?:when you were (?:young|younger|a kid)|as a kid|childhood dream)\b/;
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
    if (sharesHomesickness.test(words)) key = 'shareHome';
    else if (homeDetail.test(words)) key = 'homeDetail';
    else if (motivation.test(words)) key = 'motivation';
    else if (/\b(?:miss(?:ing)?|homesick|long for|think about|feel about)\b/.test(words)) key = misses ? 'miss' : 'roam';
    else if (/\b(?:return|back|visit|again)\b/.test(words)) {
      const next = ship.task?.status === 'active' ? ship.task.destination?.system : null;
      key = here ? 'atHome' : (next ?? (ship.assignment ? 1 : ship.destinationSystem)) === id ? 'return' : 'noReturn';
    } else if (/\b(?:far|near|close|away|here now)\b/.test(words)) key = here ? 'atHome' : 'away';
    else if (follow.test(words) || /\b(?:like (?:there|about it)|miss (?:the )?most|favorite thing)\b/.test(words)) key = misses ? 'homeDetail' : 'roamDetail';
    let text = say(ref,key,place);
    if ((key === 'miss' || key === 'roam') && status.contact.chat?.topic !== 'home') text = say(ref,'home',place) + ' ' + text;
    return {text, home:{system:id, port}, memory:{topic:'home',beat:key}};
  }

  const jobs = {freight:'a freight delivery',delivery:'a cargo delivery',trade:'a supply run',mining:'a mining run',repair:'a repair mission',rescue:'a rescue mission',patrol:'patrol duty',reposition:'our next port of call',idle:'standby duty'};
  const asksOrders = /^(?:(?:okay|ok|so|anyway|and|now|then|but|different (?:topic|subject)|(?:enough about|forget|never mind|leave aside) (?:her|(?:your|the) (?:sister|family))) )*(?:what (?:are|were) your (?:current |standing )?orders|(?:what is|whats) your (?:current )?(?:assignment|mission|job)|what (?:were|are) you (?:ordered|assigned|sent) to do|(?:what about|tell me about|lets talk about|back to) your (?:orders|assignment|patrol)|your orders)(?: (?:then|now|out here|today|instead))?$/;
  const asksReason = /^(?:(?:and|so|but|okay|then) )*(?:why(?: is that|s that| though| exactly| those orders| did they send you(?: there)?| were you sent(?: there)?| (?:that|the) (?:assignment|patrol))?|how come|what(?:s| is) (?:the reason|that for)|what for)$/;
  function orders(ref, ship, explain) {
    const job = ship.task?.status === 'active' ? ship.task : null;
    const patrol = job?.requirements?.fleetPatrol || job?.kind === 'patrol' || (!job && ship.role === 'patrol');
    const reason = job?.reason || '';
    const destination = systemName(job?.destination?.system);
    const solShortage = job?.kind==='freight' && /unmet Sol port shortage/i.test(reason);
    const port = solShortage && window.nativeSolEconomy.names[job.toPort ?? ship.assignment?.to];
    const freight = solShortage && window.nativeSolEconomy.goods[job.good ?? ship.assignment?.good];
    let text;
    if (explain) {
      const demand = reason.match(/^(.+? needs .+?)(?:;|$)/i);
      const cause = (reason || job?.description || '').match(/\bbecause (.+?)[.!]?$/i);
      if (cause) text = 'Because ' + cause[1] + '.';
      else if (demand) text = demand[1] + '.';
      else if (solShortage) text = (port || 'The receiving port') + ' is short of ' + (freight?.toLowerCase() || 'supplies') + '.';
      else if (job?.kind === 'medical' && job.requirements?.callId != null) text = 'A disabled ship called for help.';
      else if (patrol && reason && !/^(?:.*\bterritorial patrol|.*\bpatrol between .+|(?:patrol|check|inspect|monitor) .+)[.!]?$/i.test(reason) && !/^patrol(?: duty)?[.!]?$/i.test(reason))
        text = reason.replace(/[.!]+$/,'')+'.';
      else if (patrol) text = "They didn't say. All I got was where to patrol.";
      else if (!job && !ship.assignment) text = "I'm waiting for someone to give me a job.";
      else text = "That's all the brief says. They didn't tell me why.";
    } else if (port && freight) {
      text = "We're taking " + freight.toLowerCase() + ' to ' + port + '.';
    } else if (job?.requirements?.fleetPatrol || (!job && patrol)) {
      const here = systemName(ship.system);
      text = here && destination && destination !== here ? "We're on patrol between " + here + ' and ' + destination + '.'
        : here ? "We're patrolling " + here + '.' : "We're on patrol.";
    } else {
      text = duty(ref,ship,'orders').text;
    }
    return {text,memory:{topic:'duty',beat:'orders'}};
  }
  function duty(ref, ship, words, route) {
    const job = ship.task?.status === 'active' ? ship.task : null;
    const assignment = ship.assignment;
    const cargo = ship.cargo?.tons > 0 ? ship.cargo : assignment && ship.tons > 0 ? {tons:ship.tons,good:ship.good} : null;
    const manifest = cargo ? speak(ref,'carry',cargo.tons.toLocaleString(),cargo.name || window.nativeSolEconomy.goods[cargo.good] || 'cargo').trim() : null;
    const detail = job?.reason || job?.description;
    let text;
    if (childhood.test(words)) text = say(ref,'childhood');
    else if (location.test(words)) text = route(ship,ref).text;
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
    const asksWhichPlace=/^(?:(?:so|and|wait) )*(?:(?:which|what) (?:star )?system (?:are we talking about|(?:is|was) (?:it|that)(?: in)?)|where (?:is|was) (?:it|that))(?: again| exactly)?$/.test(q);
    if (memory.topic === 'home' && /^(?:where are you (?:headed|going)|whats your destination)(?: next)?$/.test(q)) return route(status.target.entity,ref);
    if (asksWhichPlace && memory.topic === 'home') return home(ref,status,'');
    if (asksWhichPlace && memory.topic === 'route') return route(status.target.entity,ref);
    if (memory.topic === 'home' && memory.beat === 'shareHome' && /^(?:(?:its been|about|nearly|almost|maybe|for) )*(?:a|one|two|three|four|six|several|many|[0-9]+) (?:days?|weeks?|months?|years?)(?: now)?$/.test(q))
      return {text:"That's a stretch to be away. I hope you get a chance to head back.",memory:{topic:'home',beat:'duration'}};
    if (sharesHomesickness.test(q) || aboutHome || hint === 'home' || memory.topic === 'home' && (homeDetail.test(q) || motivation.test(q) || follow.test(q) || location.test(q) || /^(?:(?:do you |ever )?(?:miss (?:it|the place)|go back|visit)|(?:how )?(?:far|close) (?:is it|away)|what(?:s it like there| do you miss most)|(?:are you|going|headed|when are you going) (?:back|there)|is it (?:near|far))\b/.test(q))) {
      return home(ref,status,q);
    }
    const flag = flags.find(g => g.match.test(q));
    if (flag && (hint === 'opinion' || /\b(?:feel|thoughts|opinion|think|like|trust|hate|views|make of|take on|what about|fond of)\b/.test(q))) return opinion(ref,status,flag,q);
    if (memory.topic === 'opinion' && (follow.test(q) || location.test(q) || personal.test(q) || /^(?:what (?:happened|did (?:they|i) do)|all of them|(?:so )?every crew|give me an example)$/.test(q))) {
      if (personal.test(q) && q.includes('remember') && !memory.event) return null;
      const last = flags.find(g => g.id === memory.flag);
      if (last) return opinion(ref,status,last,q,memory);
    }
    if (memory.topic === 'duty' && /^(?:sorry )?i meant where (?:are you headed|are you going)(?: next)?$/.test(q))
      return duty(ref,status.target.entity,'next stop',route);
    if (hint === 'duty' || /\b(?:what (?:are you|re you|brings you|brought you) (?:doing|out here|here)|what brings you|what are your orders|why are you (?:here|out here)|whats your (?:job|assignment|mission)|what keeps you busy)\b/.test(q) ||
      memory.topic === 'duty' && (childhood.test(q) || follow.test(q) || location.test(q) || /^(?:whats (?:aboard|in the hold)|what are you (?:hauling|carrying)|any cargo)(?: on (?:this|that) run)?$/.test(q))) return duty(ref,status.target.entity,q,route);
    return null;
  }
  // Each topic has an opening and two details. Remember the subject across a
  // business interruption, but only resume it when the player asks to go back.
  const stories = [
    {id:'family',match:/\b(?:family|siblings?|brother|sister|parents?|someone waiting|who do you miss)\b/,lines:[
      "My sister sends me voice letters. I keep the last one for a quiet watch.",
      "She records them in the kitchen. Half the time I can hear the kettle better than her.",
      "I could ask her to move the recorder. Truth is, I like hearing that kettle."]},
    {id:'letters',match:/\b(?:letters?|recorder|recordings?|write back)\b/,lines:[
      "I record my answers on the bridge after shift. The engines always come through louder than I expect.",
      "Last time I sent a whole minute of engine noise before I realized the mic was on.",
      "She wrote back asking whether the engine had anything else to say."]},
    {id:'sleep',match:/\b(?:sleep|nightmares?|dreams?|bunk)\b/,lines:[
      "I leave my cabin door cracked when I sleep. I like hearing the change of watch.",
      "When the footsteps stop, I wake up. Silence aboard a ship usually means something.",
      "On shore I leave the window open. Took me years to figure out why that helped."]},
    {id:'food',match:/\b(?:favorite meal|favourite meal|like to eat|favorite food|favourite food|cook|cooking|galley)\b/,lines:[
      "I like cooking when the galley is empty. Nobody telling me the pan is too hot.",
      "Flatbread. You can make it on a single hot plate even when the main oven is down.",
      "The trick is giving the first one to whoever's on watch. That one's usually burnt."]},
    {id:'music',match:/\b(?:music|songs?|sing|instruments?)\b/,lines:[
      "One of my crew hums the same tune every time we clear a port.",
      "I asked for the name once. Turns out they only remember four bars of it.",
      "Now the rest of us join in. Four bars is plenty if nobody knows the fifth."]},
    {id:'fear',match:/\b(?:afraid|scares you|scared|biggest fear)\b/,lines:[
      "An open channel that suddenly goes quiet. I always wait a beat before I try them again.",
      "You can fix a bad transmitter. It's the waiting to find out that gets to me.",
      "If somebody answers, even just to tell me to clear off, I'm glad to hear a voice."]},
    {id:'shore',match:/\b(?:shore leave|day off|days off|free time)\b/,lines:[
      "On my first day ashore I like to walk far enough that I can't see the docks.",
      "I take the first turning that smells like somebody's making lunch.",
      "One time I walked right around the port and ended up eating aboard my own ship."]}
  ];
  const storyQuestions={
    family:[/where does she record|what can you hear|what are the letters like/,/why (?:the kettle|keep it)|does (?:the noise|that) bother you/],
    letters:[/what did you send|what happened (?:last time|with the mic)/,/what did she (?:say|think)|did she (?:reply|answer)/],
    sleep:[/what wakes you|why (?:leave|keep) (?:it|the door) open/,/what about (?:on shore|ashore)|how do you sleep ashore/],
    food:[/what (?:do you make|dish|kind of bread)|what can you make/,/who gets the first|any (?:tips|tricks)|what.s the trick/],
    music:[/what(?:s| is) (?:it|the tune) called|do you know the name/,/do you (?:ever )?join in|does anyone sing along/],
    fear:[/what worries you about (?:it|that)|why is silence scary/,/what if (?:someone|they) answers?/],
    shore:[/where do you walk|how do you choose where to go/,/ever get lost|did you find (?:lunch|anything)/]
  };
  const businessWords=/\b(?:buy|sell|trade|offer|deal|pay|price|loan|owe|debt|cargo|bars|latinum|platinum|credits|raid|attack|repair|bounty|contract|deliver|swap|exchange|afford|cost|lend)\b/;
  const elaborate=/^(?:(?:and|so|well|but) )?(?:why(?: is that)?|how come|what (?:else|happened next|do you mean)|go on|tell me more(?: about (?:that|it))?|and then|then what|really|how so)$/;
  function conversationStyle(ref) {
    return ['mock','business','talkative','talkative','talkative','talkative'][crewHash(ref,'channel manners')%6];
  }
  function focusedTurn(ref,status,raw) {
    const q=raw.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
    const contact=status.contact, prior=contact.socialStory;
    if (asksOrders.test(q)) return orders(ref,status.target.entity,false);
    if (/^who (?:gave you (?:your|those) orders|ordered you to do that|assigned you (?:the|that) (?:job|mission|patrol))$/.test(q))
      return {text:status.target.entity.task?.status==='active'||status.target.entity.assignment?"I couldn't tell you who signed the order.":"I haven't been given an assignment.",memory:{topic:'duty',beat:'orders'}};
    if (contact.chat?.topic==='duty' && contact.chat.beat==='orders' && asksReason.test(q))
      return orders(ref,status.target.entity,true);

    const named=/\byour sister\b/.test(q);
    const familyActive=contact.chat?.topic==='personalStory' && prior?.id==='family';
    if ((!named && !familyActive) || conversationStyle(ref)!=='talkative')return null;
    const misses=/^(?:(?:and|so|but|do you|dont you|did you|you|ever|still|really|sometimes) )*miss (?:her|your sister)(?: (?:much|sometimes|at all|out here|when youre away))?$/.test(q) ||
      /^is it hard (?:being|to be) away from (?:her|your sister)$/.test(q);
    const missed=/^(?:(?:and|so|but) )?(?:does|did) (?:she|your sister) (?:ever |still )?miss you(?: (?:too|much|at all))?$/.test(q);
    if (!misses && !missed)return null;
    const family=stories.find(story=>story.id==='family');
    const established=prior?.id==='family' && (prior.relative==='sister' ||
      /\bmy sister\b/i.test((window.nativeCaptainPerspectives?.personalLines(ref,status.target.entity,family)||family.lines)[0]));
    if (!named && !established)return null;
    const story=established?prior:{id:'family',relative:'sister',beat:0,visited:{...prior?.visited,family:0}};
    const text=missed?"She writes. I hope that means she does.":established?"Yeah. Sometimes I play the same letter twice.":"Yeah. She sends me voice letters. Sometimes I play the same one twice.";
    return {text,memory:{topic:'personalStory'},socialStory:story};
  }
  function personalTurn(ref,status,raw,follow) {
    const q=raw.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
    if(status.hostile || status.threatened || status.disabled || status.target.entity.playerOwned)return null;
    const contact=status.contact, prior=contact.socialStory, active=contact.chat?.topic==='personalStory';
    const explicitFreight=/\b(?:cargo|hold|freight|shipment|crates)\b/.test(q);
    const explicitMusic=/\b(?:music|song|tune|melody|sing)\b/.test(q);
    const explicitLetters=/\b(?:letters?|postcards?|writing to|write to)\b/.test(q);
    const namedSingers=/\b(?:anyone|everyone|your crew|shipmates)\b.*\b(?:sing|hum|tap)(?:s)?\b/.test(q);
    const crewPractice=/\b(?:others|crew|shipmates|everyone|everybody|rest of (?:them|you))\b.*\b(?:too|same|join in|as well)\b/.test(q);
    const mealReference=/\b(?:soup|flatbread|recipe|(?:the|that|your) dish)\b/.test(q);
    const ingredients=/\b(?:ingredients?|vegetarian|vegan|meat|broth|whats in|what is in|whats actually in|what goes (?:in|into)|what did you put|what do you put|made (?:of|with)|allerg|animal products|how do you make|how do you cook|what went in)\b/.test(q);
    const mealActive=active && prior?.id==='food';
    const mealFacet=['name','substitute'].includes(follow?.facet);
    const mealReturn=follow?.topic==='meal' && (follow.resume||follow.correction);
    const interested=conversationStyle(ref)==='talkative';
    const mealQuestion=(mealReference || mealActive || mealReturn) && !explicitMusic && !explicitLetters && !explicitFreight;
    const tradingMeal=/\b(?:buying|selling|could i buy|can i buy)\b/.test(q) && !/\bnot (?:buying|selling)\b/.test(q);
    if((prior?.visited?.food!==undefined || interested && mealReference) && mealQuestion && !tradingMeal &&
      (mealFacet || crewPractice || ingredients || mealReference && /talking about|meant|not buying|you cook|your soup/.test(q)) &&
      !/\b(?:sell me|buy your|buy my|i want to buy|how much|for sale|per ton|trade my)\b/.test(q)){
      const food=stories.find(entry=>entry.id==='food');
      const lines=window.nativeCaptainPerspectives?.personalLines(ref,status.target.entity,food)||food.lines;
      const soup=lines[0].includes('soup');
      const dietary=/\b(?:meat|vegetarian|vegan|animal products)\b/.test(q);
      let text;
      if(crewPractice)text=soup?"On this ship we all call it watch soup. If someone calls for two bowls, the cook knows what they mean.":"Pan bread. Even the new hands call it that after their first watch.";
      else if(follow?.facet==='name')text=soup?"On my ship we call it watch soup. A bowl between shifts is about all the ceremony it gets.":"We call it pan bread at home. You can make it wherever there's a hot plate.";
      else if(follow?.facet==='substitute'){
        if(/oil/.test(q))text=soup?"Sure. The onions can go straight into the stock.":"Sure. Use a dry pan and turn the bread before it sticks.";
        else if(/onion|salt/.test(q))text="Leave it out if you like. Nobody on my watch measures the seasoning.";
        else text=soup?"The lentils make it thick. Without them I'd use beans.":"Flour holds the dough together. I'd make a different dish without it.";
      }
      else text=dietary?(soup?"No meat. I use vegetable stock for the lentils.":"No meat in mine. Just flour, water, salt and oil."):soup?"My soup? Lentils, onions and vegetable stock. No meat. I slice the onions thin so they cook before my watch ends.":"My flatbread is flour, water, salt and oil. No meat. I cook it on the hot plate.";
      if(!soup && /\byour soup\b/.test(q))text="I was talking about bread. "+text;
      return {text,memory:{topic:'personalStory'},socialStory:{...prior,id:'food',beat:1,visited:{...prior?.visited,food:1}}};
    }
    if(businessWords.test(q) || explicitFreight)return null;
    if(interested){
      const scope=explicitLetters?'letters':explicitMusic?'music':active?prior?.id:null;
      const recipient=/\b(?:who (?:was (?:that|it) (?:meant|intended) for|was going to get|gets?|did you (?:send|write)|do you (?:send|write)|were you writing to)|who is the recipient)\b/.test(q);
      const trigger=/\b(?:what (?:brought .* on|set .* off|caused)|how(?:d| did) (?:it|that) happen|why .* (?:scare|bother|under your skin))\b/.test(q);
      let text;
      if(active && prior.id==='music' && /\b(?:it|that)\b/.test(q) && /\b(?:family recipe|recipe for)\b/.test(q))
        return {text:"We were talking about music. Did you want to ask about the galley instead?",memory:contact.chat};
      if(scope==='letters' && recipient)text="My letters go to my family back home. I'll share what I sent, but I keep their names off an open channel.";
      if(scope==='music' && /\b(?:sheet music|written score|write (?:it|that) down)\b/.test(q))
        text="We do it by ear, Captain. Nobody on this watch has a score to give you.";
      if(scope==='music' && (follow?.facet==='name' || /\b(?:title|called)\b/.test(q) || crewPractice || namedSingers)){
        const music=stories.find(s=>s.id==='music');
        const lines=window.nativeCaptainPerspectives.personalLines(ref,status.target.entity,music);
        const rhythm=lines[0].includes('rhythms');
        text=(crewPractice||namedSingers)?(rhythm?"My navigator taps back. Sometimes it's just the two of us keeping time.":lines[2]):lines[1];
      }
      const relief=/\b(?:if|when) (?:someone|somebody|they) (?:finally )?answers?\b/.test(q);
      if(scope==='fear' && (trigger||relief)){
        const fear=stories.find(s=>s.id==='fear');
        text=window.nativeCaptainPerspectives.personalLines(ref,status.target.entity,fear)[relief?2:1];
      }
      if(text)return {text,memory:{topic:'personalStory'},socialStory:{...prior,id:scope,beat:1,visited:{...prior?.visited,[scope]:1}}};
    }
    const back=/\b(?:earlier|back to|you mentioned|you said)\b/.test(q);
    const addressed=/\b(?:you|your|aboard|on board)\b/.test(q);
    const direct=(addressed||active||back) && stories.find(story=>story.match.test(q));
    const detail=active && prior && storyQuestions[prior.id]?.findIndex(pattern=>pattern.test(q));
    const isDetail=Number.isInteger(detail) && detail>=0;
    const callback=back && direct && prior?.visited?.[direct.id]!==undefined;
    const story=(isDetail && stories.find(entry=>entry.id===prior.id)) || direct || ((back || active && elaborate.test(q)) && stories.find(entry=>entry.id===prior?.id));
    const question=/^(?:do|did|are|were|have|how|what|whats|why|where|who|can|could|tell|is|would|does|will|which)\b/.test(q);
    const personal=question && (story || /\b(?:miss home|miss your home|homesick|your childhood|miss most|miss about|keeps you going)\b/.test(q));
    if(active && !/\b(?:no|never|dont|hate|lost)\b/.test(q) && /^(?:i|my)\b/.test(q) && !/\b(?:want|need|offer|will|can i)\b/.test(q)){
      const reactions={family:"Sounds like you have someone worth making the trip home for.",letters:"Funny how much a message can mean that far out.",sleep:"Sounds like we'd both notice if the engines went quiet.",food:"Now you've got me thinking about my next meal.",music:"I'd listen to that on a long watch.",fear:"I appreciate you telling me. Most captains keep that to themselves.",shore:"It's good to hear what another crew does with a little time ashore."};
      if(reactions[prior?.id] && stories.find(entry=>entry.id===prior.id).match.test(q))
        return {text:reactions[prior.id],memory:{topic:'personalStory'},socialStory:prior};
    }
    if(!story&&!personal)return null;
    if(!question && !isDetail && !(active && elaborate.test(q) || back))return null;
    const style=conversationStyle(ref);
    if(style!=='talkative' && personal){
      const count=(contact.personalQuestions||0)+1;
      if(count>=2+(crewHash(ref,'patience')%2)){
        let upper=false;
        const echo=raw.replace(/[a-z]/gi,c=>{upper=!upper;return upper?c.toLowerCase():c.toUpperCase();});
        return {text:style==='mock'?echo+' — Shut up.':'You have my answer. This channel is for business. Goodbye.',endHail:true};
      }
      return {text:count===1?'That’s personal. Did you call to do business?':'You’re keeping my channel busy. State your business.',personalQuestions:count};
    }
    if(!story)return null;
    const visited=prior?.visited || {};
    const beat=isDetail ? detail+1 : callback ? 0 : prior?.id===story.id ? Math.min(3,prior.beat+1) : 0;
    const namedSister=story.id==='family' && (/\bsister\b/.test(q) || (prior?.id==='family' && prior.relative==='sister'));
    const lines=namedSister?story.lines:window.nativeCaptainPerspectives?.personalLines(ref,status.target.entity,story)||story.lines;
    const relative=story.id==='family' && /\bmy sister\b/i.test(lines[0]) ? {relative:'sister'} : {};
    return {text:lines[beat] || "That's about all I have to tell on that one, Captain.",memory:{topic:'personalStory'},socialStory:{id:story.id,beat,...relative,visited:{...visited,[story.id]:beat}}};
  }
  window.nativeCaptainSocial = Object.freeze({answer,duty,focusedTurn,personalTurn,conversationStyle});
})();
