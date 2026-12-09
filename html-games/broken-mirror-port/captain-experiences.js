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
    const lastSerial = ship.captainJournal?.generation === generation(ship) ? ship.captainJournal.serial : 0;
    const serial = (lastSerial || 0) + 1;
    const id = facts.incident == null ? serial : 'dispute-' + facts.incident;
    const entry = {id, kind, system, at, line, ...facts};
    let sameKind = 0;
    const kept = entries.filter(e => (entry.incident == null || e.incident !== entry.incident) &&
      (e.kind !== kind || ++sameKind < 3));
    ship.captainJournal = {generation: generation(ship), serial, entries: [entry, ...kept].slice(0, limit)};
  }

  function freight(ship, kind, at, quantity, name, port) {
    if (!(quantity > 0) || !name) return;
    const action = kind === 'loaded' ? 'took on' : 'delivered';
    record(ship, kind, ship.system, at, `We ${action} ${quantity.toLocaleString('en-US', {maximumFractionDigits: 3})} t of ${name}${port ? ' at ' + port : ''}.`, {port});
  }

  function playerHit(state, ship, result, impact) {
    if (result.amount > 0 && !result.destroyed && !impact.physicalContact && (impact.source || impact.sourceId != null) && window.nativeFactionDefence?.sourceId(impact) === 'player')
      record(ship, 'hit', ship.system, clock(state), 'Your weapons hit my ship. My crew remembers that.', {player: true});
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

  const continuation = /^(?:where (?:was (?:that|it)|did (?:it|that) happen)|where(?: exactly)?|which (?:system|port)(?: was (?:that|it)(?: in)?)?|when(?: was (?:that|it))?|how long ago|who(?: was (?:it|there|involved))?|who (?:was|were) they|who fired first|what happened (?:next|to them)|how did it end|did (?:they|you) (?:survive|make it|escape)|were they destroyed|what else|anything else|another (?:one|story)|tell me more)$/;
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

  function recall(state, status, words, memory) {
    const ship = status.target.entity, question = words.replace(/^(?:and|but) /, '');
    const follow = memory.topic === 'experience' && continuation.test(question);
    const filter = follow ? memory.filter : subject(words);
    if (!filter) return null;
    const entries = ship.captainJournal ? journal(ship) : legacy(ship);
    const options = entries.filter(e => matches(e,filter));
    let entry = options[0];
    const next = another.test(question);
    if (follow) {
      const index = options.findIndex(e => e.id === memory.id);
      entry = index < 0 ? undefined : options[index + (next ? 1 : 0)];
    }
    if (!entry) {
      let text = "Quiet watch. I haven't got a story on that score yet.";
      if (follow) text = next || memory.id == null ? "That's all I remember on that subject." : "I've lost the details of that one.";
      else if (filter === 'sold') text = "I don't recall selling you anything.";
      else if (filter === 'bought') text = "I don't recall buying from you.";
      else if (filter === 'trade') text = "I don't recall a deal between us, Captain.";
      else if (filter === 'help') text = "I don't recall your drones working on our hull.";
      else if (filter === 'player') text = status.contact.lastContactAt != null ? "I remember your hail, Captain." : "I don't recall dealing with you before, Captain.";
      else if (filter === 'witness') text = "Nothing I've seen firsthand that I can report.";
      return {text, memory: follow ? memory : {topic: 'experience', filter}};
    }
    const where = place(entry.system), location = [entry.port, where].filter(Boolean).join(', ');
    let text = entry.line + (entry.outcome ? ' ' + entry.outcome : '');
    if (follow && !next) {
      if (/^(?:and |but )?(?:where|which)/.test(words)) text = location ? `It was in ${location}.` : "I didn't log the position.";
      else if (/when|ago/.test(words)) {
        const minutes = Math.floor(Math.max(0, clock(state) - entry.at) / 60);
        text = minutes < 1 ? 'Less than a minute ago, by our ship clock.' : `About ${minutes} shipboard minute${minutes === 1 ? '' : 's'} ago.`;
      } else if (/fired first/.test(words)) text = "I can't say who fired first.";
      else if (/who/.test(words)) text = entry.who ? `${entry.who}. That's who I remember.` : entry.player ? 'You and my crew, Captain.' : "I didn't log another ship's name.";
      else if (/end|next|survive|escape|destroyed|make it/.test(words)) text = entry.outcome || "That's as much as I can vouch for.";
    }
    return {text, memory: {topic:'experience', id:entry.id, filter}};
  }

  window.nativeCaptainExperiences = Object.freeze({record, freight, playerHit, dispute, recall});
})();
