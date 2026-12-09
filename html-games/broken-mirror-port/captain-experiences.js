/* Firsthand accounts belong to the saved crew. Only simulation events write them. */
(() => {
  'use strict';
  const limit = 12, witnessRange = 600;
  const clock = state => window.nativeSimulation.seconds(state);
  const generation = ship => ship.lifeGeneration || 0;
  const place = id => id === 1 ? 'Sol' : window.VexedMirrorWorld?.systems.find(system => system.id === id)?.name;

  function journal(ship) {
    return ship.captainJournal?.generation === generation(ship) ? ship.captainJournal.entries : [];
  }

  function record(ship, kind, system, at, line, facts = {}) {
    const entries = ship.captainJournal ? journal(ship) : legacy(ship);
    // One attack can register many impacts. Keep one recollection per burst.
    if (kind === 'hit' && entries.some(e => e.kind === kind && e.system === system && at >= e.at && at - e.at < 60)) return;
    window.nativeCaptainTrust.observe(ship, kind, at, {...facts, system, line});
    const lastSerial = ship.captainJournal?.generation === generation(ship) ? ship.captainJournal.serial : 0;
    const serial = (lastSerial || 0) + 1;
    const id = facts.incident == null ? serial : 'dispute-' + facts.incident;
    const entry = {id, kind, system, at, line, ...facts};
    let sameKind = 0;
    const kept = entries.filter(e => (entry.incident == null || e.incident !== entry.incident) &&
      (e.kind !== kind || ++sameKind < 3));
    ship.captainJournal = {generation: generation(ship), serial, entries: [entry, ...kept].slice(0, limit)};
  }

  function recordPlayer(state, ship, kind, system, at, line, facts = {}) {
    const flag = window.nativeCaptainTrust.playerFlag(state);
    record(ship, kind, system, at, line, {...facts, player:true, ...(flag ? {playerGovernmentId:flag.id} : {})});
  }

  function freight(ship, kind, at, quantity, name, port) {
    if (!(quantity > 0) || !name) return;
    const action = kind === 'loaded' ? 'took on' : 'delivered';
    const amount = quantity.toLocaleString('en-US', {maximumFractionDigits: 3});
    record(ship, kind, ship.system, at, `We ${action} ${amount} t of ${name}${port ? ' at ' + port : ''}.`, {port, amount, cargoName:name});
  }

  function playerHit(state, ship, result, impact) {
    if (result.amount > 0 && !result.destroyed && !impact.physicalContact && (impact.source || impact.sourceId != null) && window.nativeFactionDefence?.sourceId(impact) === 'player')
      recordPlayer(state, ship, 'hit', ship.system, clock(state), 'Your weapons hit my ship. My crew remembers that.');
  }

  function dispute(state, incident, a, b, disabled) {
    if (!a || !b || a.system !== incident.system || b.system !== incident.system || a.journey || b.journey) return;
    const at = clock(state), system = incident.system;
    const visible = (observer, actor) => window.nativeShipCloak?.canTrack(state, observer, {id: actor.id, entity: actor}) !== false;
    const prior = ship => journal(ship).find(e => e.incident === incident.id);
    const ended = disabled && `${disabled.name}'s engines went offline.`;
    for (const [ship, other] of [[a,b],[b,a]]) {
      if (ship.hull <= 0) continue;
      const seen = visible({id: ship.id, entity: ship}, other);
      if (!seen && (disabled !== ship || !prior(ship))) continue;
      const outcome = disabled === ship ? 'Our engines went offline.' : ended;
      const line = prior(ship)?.line || `We had a dispute with ${other.name} over ${incident.reason}.`;
      record(ship, 'dispute', system, at, line, {who: other.name, incident: incident.id, ...(outcome ? {outcome} : {})});
    }
    const contacts = window.nativeShipSystems?.query(state, {system, minX: a.x-witnessRange, minY: a.y-witnessRange,
      maxX: a.x+witnessRange, maxY: a.y+witnessRange, swept: false, categories: ['civilian','tug']}).bystanders || [];
    for (const observer of contacts) {
      const ship = observer.entity;
      if (ship === a || ship === b || ship.journey || ![a,b].every(actor =>
        Math.hypot(observer.x-actor.x, observer.y-actor.y) <= witnessRange && visible(observer,actor))) continue;
      const who = a.name + ' and ' + b.name;
      const line = prior(ship)?.line || (ended ? `We picked up ${who} on our scope.` : `We saw ${who} facing off. Couldn't tell what started it.`);
      record(ship, 'witness', system, at, line, {who, incident: incident.id, ...(ended ? {outcome: ended} : {})});
    }
  }

  // Retain supported freight records from old saves when the first new event arrives.
  // Stop at the most recent replacement hull. Older records have no reliable location.
  function legacy(ship) {
    const logs = ship.recentEvents || [], boundary = logs.findIndex(e => e.kind === 'replacement');
    return logs.slice(0, boundary < 0 ? logs.length : boundary).flatMap(event => {
      if (!['loaded','delivered'].includes(event.kind)) return [];
      const lot = /^(?:Loaded|Delivered|Transferred) ([\d.]+) t (?:of )?(.+?)(?: and received | from | into |\.$|$)/.exec(event.message);
      if (!lot) return [];
      const id = [event.kind, event.at, event.message].join('|');
      return [{id, kind: event.kind, at: event.at, line: `We ${event.kind === 'loaded' ? 'took on' : 'delivered'} ${lot[1]} t of ${lot[2]}.`}];
    });
  }

  const continuation = /^(?:where (?:was (?:that|it)|did (?:it|that) happen)|where(?: exactly)?|you mean me|was that me|which (?:system|port)(?: was (?:that|it)(?: in)?)?|when(?: was (?:that|it))?|how long ago|who(?: was (?:it|there|involved))?|who (?:was|were) they|who fired first|what happened (?:next|to them)|how did it end|did (?:they|you) (?:survive|make it|escape)|were they destroyed|what else|anything else|another (?:one|story)|tell me more)$/;
  const another = /^(?:what else|anything else|another (?:one|story))$/;
  function subject(words) {
    if (/\b(?:did you (?:ever )?buy|bought) from me\b/.test(words)) return 'bought';
    if (/\b(?:did you (?:ever )?sell (?:to )?me|sold (?:to )?me (?:before|last time))\b/.test(words)) return 'sold';
    if (/\b(did we (?:ever )?trade|we (?:ever )?traded|traded (?:with me|before))\b/.test(words)) return 'trade';
    if (/\b((?:remember my|did my) (?:repair )?drones|my (?:repair )?drones (?:helped|repaired)|i (?:helped|repaired) you|did i (?:help|repair) you)\b/.test(words)) return 'help';
    if (/\b(remember me|remember us|met (?:me|before)|(?:have|did) we (?:ever )?meet|between us|what did i do|why (?:are you|so) (?:angry|hostile))\b/.test(words)) return 'player';
    if (/\b(witness(?:ed)?|(?:seen|see) (?:anything|a fight|any fights)|what did you see|what have you seen)\b/.test(words)) return 'witness';
    if (/\b(last delivery|what did you deliver)\b/.test(words)) return 'delivered';
    if (/\b(your last (?:job|run)|what have you been (?:doing|up to))\b/.test(words)) return 'work';
    if (/\bwho (?:have you|did you) (?:meet|met|hail|hailed|speak to|spoken to)\b/.test(words)) return 'company';
    if (/\b(your (?:story|stories|experiences?|past|history)|what(?:s| has)? happened|been through|tell me a story|tell me about yourself|anything happen(?:ed)?|any (?:stories|experiences)|what have you experienced)\b/.test(words)) return 'all';
    return null;
  }

  function matches(entry, filter) {
    switch (filter) {
      case 'all': return true;
      case 'player': return !!entry.player;
      case 'sold': case 'bought': return entry.kind === 'trade' && entry.verb === filter;
      case 'company': return !!entry.who;
      case 'work': return ['delivered','loaded','mined','medical','repaired'].includes(entry.kind);
      default: return entry.kind === filter;
    }
  }

  // Previous saves hold the captain's account in a small set of known forms.
  // New events carry the delivery/transaction facts directly. An unfamiliar
  // historical record is read verbatim rather than guessing its contents.
  function story(ref, entry) {
    const say = (key, ...args) => window.nativeCaptainVoices.speak(ref, key, ...args);
    switch (entry.kind) {
      case 'hit': return say('hit');
      case 'help': return say('help');
      case 'threaten': return say('threat');
      case 'apologize':
        if (entry.line.endsWith('I agreed.')) return say('peaceYes');
        if (entry.line.endsWith('I turned you down.')) return say('peaceNo');
        break;
      case 'medical': return say('medic');
      case 'repaired': return say('yard');
      case 'hail': if (entry.who) return say('hailed', entry.who); break;
      case 'loaded':
      case 'delivered': {
        const port = entry.port ? ' at ' + entry.port : '';
        if (entry.cargoName) return say(entry.kind, entry.amount, entry.cargoName, port);
        const body = port && entry.line.endsWith(port + '.') ? entry.line.slice(0, -port.length-1) + '.' : entry.line;
        const match = /^We (?:took on|delivered) ([\d.,]+) t of (.+)\.$/.exec(body);
        if (match) return say(entry.kind, match[1], match[2], port);
        break;
      }
      case 'mined': {
        const match = /^We cut an asteroid and brought aboard ([\d.,]+) t of (.+)\.$/.exec(entry.line);
        if (match) return say('mined', match[1], match[2]);
        break;
      }
      case 'trade': {
        if (entry.lot && entry.verb) return say(entry.verb,entry.lot,entry.bars);
        const match = /^We (sold you|bought from you) (.+) for ([\d.,]+) bars\.$/.exec(entry.line);
        if (match) return say(match[1] === 'sold you' ? 'sold' : 'bought', match[2], match[3]);
        break;
      }
      case 'dispute': {
        const prefix = 'We had a dispute with ' + entry.who + ' over ';
        if (entry.who && entry.line.startsWith(prefix)) return say('dispute', entry.who, entry.line.slice(prefix.length,-1));
        break;
      }
      case 'witness':
        if (entry.who && entry.line.startsWith('We saw ')) return say('witnessStart', entry.who);
        if (entry.who && entry.line.startsWith('We picked up ')) return say('witnessEnd', entry.who);
        break;
    }
    return entry.line;
  }

  function outcome(ref, entry) {
    const line = entry.outcome, suffix = "'s engines went offline.";
    if (line === 'Our engines went offline.') return window.nativeCaptainVoices.speak(ref, 'ourEngines');
    if (line?.endsWith(suffix)) return window.nativeCaptainVoices.speak(ref, 'theirEngines', line.slice(0, -suffix.length));
    return line;
  }

  function recall(state, status, words, memory, ref) {
    const {speak} = window.nativeCaptainVoices;
    const ship = status.target.entity, question = words.replace(/^(?:and|but) /, '');
    const follow = memory.topic === 'experience' && continuation.test(question);
    const filter = follow ? memory.filter : subject(words);
    if (!filter) return null;
    const entries = ship.captainJournal ? journal(ship) : legacy(ship);
    const options = entries.filter(e => matches(e,filter));
    if (['player','help','trade','sold','bought'].includes(filter)) {
      const flags = window.nativeCaptainTrust.read(ship)?.flags || {};
      for (const e of Object.values(flags)) {
        if (!matches({...e, player:true},filter) || options.some(v => v.kind === e.kind && v.at === e.at && v.system === e.system)) continue;
        options.push({...e, player:true, id:'flag-' + e.playerGovernmentId + '-' + e.kind + '-' + e.at});
      }
      options.sort((a,b) => b.at-a.at);
    }
    let entry = options[0];
    const next = another.test(question);
    if (follow) {
      const index = options.findIndex(e => e.id === memory.id);
      entry = index < 0 ? undefined : options[index + (next ? 1 : 0)];
    }
    if (!entry) {
      if (follow) return {text:speak(ref, next || memory.id == null ? 'noMore' : 'forgot'), memory};
      const personal = window.nativeCaptainTrust.read(ship);
      if (personal && filter === 'player') return {text:window.nativeCaptainTrust.reason(ref,{personal}), memory:{topic:'trust'}};
      if (personal && (personal.deals?.[filter] || filter === 'trade' && personal.times.trade != null || filter === 'help' && personal.times.help != null)) {
        return {text:speak(ref, filter === 'help' ? 'trustHelp' : 'trustDeal'), memory:{topic:'trust'}};
      }
      const empty = {sold:'neverSold', bought:'neverBought', trade:'neverTraded', help:'neverHelped', witness:'noWitness',
        player:status.contact.lastContactAt != null ? 'knownHail' : 'stranger'};
      return {text:speak(ref, empty[filter] || 'quietWatch'), memory:{topic:'experience', filter}};
    }
    const where = place(entry.system), location = [entry.port, where].filter(Boolean).join(', ');
    let text = story(ref, entry) + (entry.outcome ? ' ' + outcome(ref, entry) : '');
    if (follow && !next) {
      if (/^(?:and |but )?(?:where|which)/.test(words) || question === 'tell me more' && !entry.outcome) text = location ? speak(ref, entry.kind === 'help' ? 'whereHelp' : 'whereEvent', location) : speak(ref, 'noPosition');
      else if (/when|ago/.test(words)) {
        const minutes = Math.floor(Math.max(0, clock(state) - entry.at) / 60);
        text = minutes < 1 ? speak(ref, 'recent') : speak(ref, 'minutes', minutes, minutes === 1 ? '' : 's');
      } else if (/fired first/.test(words)) text = speak(ref, 'firstShot');
      else if (question === 'you mean me' || question === 'was that me') text = entry.player ? speak(ref,'us') + ' ' + story(ref,entry) : speak(ref,'unknownWho');
      else if (/who/.test(words)) text = entry.who ? speak(ref, 'who', entry.who) : entry.player ? speak(ref, 'us') : speak(ref, 'unknownWho');
      else if (/end|next|survive|escape|destroyed|make it|tell me more/.test(words)) text = outcome(ref, entry) || speak(ref, 'unknownEnd');
    }
    return {text, memory: {topic:'experience', id:entry.id, filter}};
  }

  window.nativeCaptainExperiences = Object.freeze({record, recordPlayer, story, freight, playerHit, dispute, recall});
})();
