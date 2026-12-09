/* Local text conversations. The rules choose dialogue; the ship simulation owns
   cargo, prices, diplomacy and every consequence of a player's actions. */
(() => {
  'use strict';
  const limit = 240;
  const clean = value => value.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const number = n => n.toLocaleString('en-US', {maximumFractionDigits: 3});
  const result = (text, memory = {}) => ({text, memory});
  const mention = (words, name) => Boolean(name && (' ' + words + ' ').includes(' ' + clean(name) + ' '));
  const tradeIntent = /\b(buy|buying|sell|selling|trade|trading|sale|spare|price|cost|costs|afford|purchase|offer|pay|paying|charge|charging|asking|much for|how much|how many|any left|take some|have some|available)\b/;
  const manifestIntent = /\b(hauling|haulin|carrying|carry|cargo|shipment|hold|freight|manifest|loaded|on board|onboard|aboard|what have you got|what do you have|what you got|do you have|got any)\b/;
  const locationIntent = /\b(where|whereabouts|location|destination|headed|heading|bound|course|route|next stop|exactly|which (port|system)|going)\b/;
  const another = /\b(what else|anything else|another (?:one|lead)|any others|any more)\b/;
  const rumorIntent = /\b(rumou?rs?|gossip|news|leads?|artifacts?|artefacts?|relics?|salvage|heard anything|hear anything|have you heard|whats new|tips?|something interesting|anything interesting)\b/;

  function shipDestination(ship) {
    const job = ship.task?.status === 'active' ? ship.task.destination : null;
    const stop = job || (ship.assignment?.to != null ? {system: 1, port: ship.assignment.to} : null);
    const id = stop?.system ?? ship.destinationSystem;
    const system = window.VexedMirrorWorld.systems.find(entry => entry.id === id);
    if (!system) return result('No course plotted. For once the helm is quiet.', {topic: 'route'});
    const port = window.nativeSystemCatalog?.bodies(id).find(body => body.id === stop?.port);
    return result(port ? `Next stop is ${port.name}, in the ${system.name} system.` : `Course is set for ${system.name}.`, {topic: 'route'});
  }

  function lead(state, memory, words, ref) {
    const library = window.nativeCollectables;
    if (!library) return result('Quiet on this frequency. Try me another time.');
    const recovered = new Set((state.collectables || []).map(item => item.id));
    let item;
    if (mention(words, 'Iconia')) item = library.get('earth-kataan-probe');
    else if (memory.topic === 'rumor' && !rumorIntent.test(words) && !another.test(words)) item = library.get(memory.id);
    else {
      const candidates = library.catalog.filter(entry => !recovered.has(entry.id) && library.clues(state, entry.id)?.available);
      if (candidates.length) {
        const previous = candidates.findIndex(entry => entry.id === memory.id);
        if (previous >= 0 && candidates.length === 1 && another.test(words)) return result("That's the only lead I can vouch for.", memory);
        const first = window.nativeShipHailDialogue.wantedFreight(ref, candidates);
        item = candidates[previous < 0 ? first : (previous + 1) % candidates.length];
      }
    }
    if (!item) return result('Nothing fresh on my scanner. You seem to be ahead of the traffic.');
    if (recovered.has(item.id)) return result('That one? Check your own collection, Captain. You beat us to it.');
    const clue = library.clues(state, item.id);
    const next = {topic: 'rumor', id: item.id};
    if (!clue?.available) return result('Heard stories about that system. Nobody gave me coordinates I would trust.', next);
    if (memory.id === item.id && /where|exactly|closer|landmark|which|coordinates/.test(words)) {
      return result(`Try ${clue.reference.name}, in ${clue.reference.system}. That's as close as my source got.`, next);
    }
    return result(clue.text, next);
  }

  const itemMemory = (row, direction) => ({topic: 'cargo', key: row.key, product: row.destinationKey || row.key, name: row.name, direction});
  function merchandise(state, ref, status, words, memory, trading) {
    const api = window.nativeShipComms;
    const direction = /\b(can i sell|i (?:want to |can |will )?sell|sell you|sell my|buy from me|will you buy|do you buy|are you buying|what (?:will|would) you pay|my (?:cargo|goods))\b/.test(words) ? 'sell'
      : /\b(can i buy|i want to buy|for sale|what (?:do|will) you sell|are you selling|buy from you)\b/.test(words) ? 'buy'
      : trading && memory.topic === 'cargo' ? memory.direction : 'buy';
    const otherLot = another.test(words) && memory.topic === 'cargo';
    const rows = api.rows(state, ref, direction).filter(row => !row.equipment && !(otherLot && row.key === memory.key));
    const explicit = rows.filter(row => mention(words, row.name));
    // An explicit product always wins over the last one mentioned. Prefer
    // tradeable stock if spare and committed stacks share a commodity name.
    let row = explicit.find(entry => !entry.blocked) || explicit[0];
    const knownNames = [...window.nativeSolEconomy.goods, 'Antimatter', 'Dilithium', ...Object.values(window.nativeRegionalMinerals?.ores || {}).map(ore => ore.name)];
    const namedGood = knownNames.find(name => mention(words, name));
    if (!row && namedGood) return result(`I don't see any ${namedGood} on ${direction === 'sell' ? 'your' : 'our'} manifest.`);
    if (!row && trading && !otherLot && memory.topic === 'cargo' && direction === memory.direction) {
      row = rows.find(entry => entry.key === memory.key && (entry.destinationKey || entry.key) === memory.product);
      if (!row) return result(`That lot of ${memory.name} is off the manifest now.`);
    }
    if (!row && trading && memory.topic === 'cargo' && direction !== memory.direction) {
      row = rows.find(entry => (entry.destinationKey || entry.key) === memory.product && !entry.blocked);
      if (!row) return result(`I don't see any available ${memory.name} on that side of the deal.`);
    }
    if (!row && !trading) row = rows.find(entry => ['freight:hold','assigned-freight','freight:ore'].includes(entry.key)) || rows.find(entry => !entry.blocked);
    if (!row && trading) row = rows.find(entry => !entry.blocked);
    if (!row) return result(direction === 'sell' ? "You've got nothing loose to sell." : "Nothing loose in our hold. Try the next ship.");
    const next = itemMemory(row, direction);
    if (!trading) return result(`${row.name}. ${number(row.amount)}${row.unit} aboard.${row.blocked ? ' Already spoken for.' : ''}`, next);
    if (status.tradeError) return result(status.tradeError, next);
    if (row.blocked) {
      const spare = rows.find(entry => !entry.blocked && api.previewQuote(state, ref, direction, entry.key).maximum > 0);
      const reason = /repair/i.test(row.blocked) ? 'My engineer needs that.' : 'That load is already spoken for.';
      if (!spare) return result(reason, next);
      const alternative = direction === 'buy' ? `I can sell you ${spare.name}, though.` : `I could buy your ${spare.name}, though.`;
      return result(`${reason} ${alternative}`, itemMemory(spare, direction));
    }
    const quote = api.previewQuote(state, ref, direction, row.key);
    if (!(quote.maximum > 0)) return result(quote.error || 'Neither of us can close that deal right now.', next);
    const price = number(row.unitPrice), amount = number(quote.maximum);
    const terms = direction === 'sell' ? `I'll pay ${price} bars per ton for ${row.name}. I can take up to ${amount} t.`
      : `${row.name}? ${price} bars per ton. Up to ${amount} t if you want it.`;
    const bargaining = status.target.entity.ownerGovernmentId === 7 ? 'Now you’re talking business. ' : '';
    return result(bargaining + terms, next);
  }

  function answer(state, ref, status, message) {
    const words = clean(message), ship = status.target.entity;
    const memory = status.contact.chat || window.nativeShipComms.opening(state, ref).topic || {};
    if (/^(?:sorry\b|im sorry\b|i am sorry\b|i apologi[sz]e\b|my apologies\b|cease fire$|lets call a truce$)/.test(words)) {
      return status.fighting ? {action: 'apologize', memory: {}} : result("We're listening. Keep your weapons down.");
    }
    if (/^(?:(?:hand|turn) over your (?:cargo|goods|credits)|surrender(?: now)?|ill (?:shoot|destroy) you|i will (?:shoot|destroy) you)(?: or else)?$/.test(words)) {
      return status.fighting ? result("You've made your intentions clear, Captain.") : {action:'threaten', memory:{}};
    }
    const experience = window.nativeCaptainExperiences?.recall(state, status, words, memory);
    if (experience && (!(status.hostile || status.threatened) || ['player','help','trade','sold','bought'].includes(experience.memory.filter))) return experience;
    if (status.hostile || status.threatened) return result(status.fighting ? 'You opened a channel. Are you calling for a ceasefire?' : 'My crew remembers you. Keep your distance.');
    if (/\b(bounty|reward|(?:who|earth|federation).*pay.*(?:probe|relic|artifact))\b/.test(words)) return result("I didn't offer a bounty, Captain.", memory);
    if (memory.topic === 'rumor' && /\b(how much|worth|pay|pays|buyer|sell|value)\b/.test(words)) return result("I only passed along the sighting. I haven't got a buyer.", memory);
    if (rumorIntent.test(words) || mention(words,'Iconia') || (memory.topic === 'rumor' && (another.test(words) || /where|exactly|tell me more|coordinates|which|landmark/.test(words)))) return lead(state, memory, words, ref);
    if (/\b(where are we|where am i|what system (?:is this|are we in))\b/.test(words)) {
      const here = window.VexedMirrorWorld.systems.find(entry => entry.id === state.system);
      return result(here ? `You're in ${here.name}. Same patch of space as us.` : 'My chart has no fix here.');
    }
    if (locationIntent.test(words)) {
      const named = window.VexedMirrorWorld.systems.find(entry => mention(words, entry.name));
      if (named) return result(`${named.name} is on the chart. We're in ${window.VexedMirrorWorld.systems.find(entry => entry.id === state.system)?.name || 'local space'} right now.`, {topic:'place', id:named.id});
      if (memory.topic === 'place' && /where|exactly|which/.test(words)) {
        const system = window.VexedMirrorWorld.systems.find(entry=>entry.id===memory.id);
        if (system) return result(`Look for ${system.name} on the galaxy chart.`, memory);
      }
      return shipDestination(ship);
    }
    if (memory.topic === 'cargo' && another.test(words)) return merchandise(state, ref, status, words, memory, true);
    if (/^what about\b/.test(words) && memory.topic === 'cargo') return merchandise(state, ref, status, words, memory, true);
    if (tradeIntent.test(words) || manifestIntent.test(words)) return merchandise(state, ref, status, words, memory, tradeIntent.test(words));
    if (/\b(who are you|your name|identify|who is this|whos this|what faction|who do you work for)\b/.test(words)) return result(`${status.name} here. ${window.nativeShipComms.faction(ship)}. Who's asking?`);
    if (/\b(job|work|assignment|mission|doing|business)\b/.test(words)) return {action:'work', memory:{topic:'route'}};
    if (/\b(damage|repairs?|hurt|okay|ok)\b/.test(words)) return result(status.disabled ? 'Engines out. Open the hail controls if you can spare a repair crew.' : `Hull reads ${number(ship.hull)}. We're still answering hails.`);
    if (/^(hello|hey|hi|hail|greetings|howdy)\b/.test(words)) return {action:'greet', memory:{}};
    if (/^(thanks|thank you|cheers)\b/.test(words)) return result('Safe passage, Captain.', memory);
    return result("Didn't catch your meaning. You asking about our hold, our heading, or what's happened to us?", memory);
  }
  window.nativeCaptainConversation = Object.freeze({limit, answer});
})();
