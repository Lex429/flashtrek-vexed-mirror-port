/* Personal relationships belong to a single saved crew, across systems and jobs. */
(() => {
  'use strict';
  const world = window.VexedMirrorWorld;
  const changes = {trade: 1, help: 7, threaten: -4, hit: -9};
  const debounce = {trade: 60, help: 120, hit: 60, threaten: 0};
  const reasons = {trade: 'trustDeal', help: 'trustHelp', threaten: 'trustThreat', hit: 'trustHit'};
  const generation = ship => ship.lifeGeneration || 0;

  // The original diplomatic standings are per system. Use the typical starting
  // standing across the captain's government's territory, even when met abroad.
  const flags = new Map();
  for (const start of world.factionStarts) {
    const standings = new Map();
    for (const system of world.systems) {
      const value = start.prestigeBySystem[system.id];
      if (!Number.isFinite(value)) continue;
      if (!standings.has(system.governmentId)) standings.set(system.governmentId, []);
      standings.get(system.governmentId).push(value);
    }
    const opinions = new Map();
    for (const [id, values] of standings) {
      values.sort((a,b) => a-b);
      const median = (values[Math.floor((values.length-1)/2)] + values[Math.floor(values.length/2)]) / 2;
      opinions.set(id, median < 0 ? -3 : median >= 75 ? 3 : 0);
    }
    const name = world.governments.find(g => g.id === start.governmentId)?.name || start.name;
    flags.set(start.selectionId-1, {id: start.governmentId, name, opinions});
  }

  function playerFlag(state) {
    return state.faction == null ? undefined : flags.get(Number(state.faction));
  }

  function apply(record, kind, at, facts) {
    if (!facts.player || !Object.hasOwn(changes, kind) || !Number.isFinite(at)) return record;
    // Timestamped, bounded awards keep volleys and split payments from
    // multiplying the effect. A receipt can still be recalled independently.
    if (kind === 'trade' && ['bought','sold'].includes(facts.verb) && !record?.deals?.[facts.verb]) {
      record = {...(record || {score:0, times:{}}), deals:{...record?.deals, [facts.verb]:true}};
    }
    // Keep one firsthand example per playable flag after the short journal rolls over.
    if (facts.playerGovernmentId != null && facts.system != null && [...flags.values()].some(flag => flag.id === facts.playerGovernmentId)) {
      const {system, playerGovernmentId, lot, bars, verb, line} = facts;
      const encounter = {kind, at, system, playerGovernmentId, lot, bars, verb, line};
      record = {...(record || {score:0, times:{}}), flags:{...record?.flags, [playerGovernmentId]:encounter}};
    }
    const previous = record?.times[kind];
    if (previous != null && at-previous < debounce[kind]) return record;
    if (kind === 'trade' && facts.bars != null && facts.bars < 1) return record;
    const score = Math.max(-18, Math.min(18, (record?.score || 0) + changes[kind]));
    return {...record, score, times: {...record?.times, [kind]: at}, last: kind};
  }

  function read(ship) {
    const gen = generation(ship), saved = ship.captainTrust;
    if (saved?.version === 1 && saved.generation === gen) return saved;
    const journal = ship.captainJournal;
    if (!journal || journal.generation !== gen) return null;
    let record = null;
    for (let i = journal.entries.length-1; i >= 0; i--) {
      const e = journal.entries[i];
      if (!(ship.playerOwned && e.kind === 'trade')) record = apply(record, e.kind, e.at, e);
    }
    return record;
  }

  function observe(ship, kind, at, facts) {
    const before = read(ship);
    const next = ship.playerOwned && kind === 'trade' ? before : apply(before, kind, at, facts);
    if (next && next !== ship.captainTrust)
      ship.captainTrust = {...next, version: 1, generation: generation(ship)};
  }

  function terms(state, ship) {
    const flag = playerFlag(state), owner = window.nativeFactionDefence.allegiance(ship);
    let bias = 0;
    if (flag && owner && owner !== 16) {
      bias = flag.id === owner && owner !== 12 ? 3 : flag.opinions.get(owner) || 0;
    }
    const personal = read(ship), score = bias + (personal?.score || 0);
    const tier = score <= -12 ? 'closed' : score <= -3 ? 'wary' : score >= 6 ? 'trusted' : score >= 3 ? 'friendly' : 'standard';
    const adjustment = {closed: 0, wary: -.15, standard: 0, friendly: .08, trusted: .15}[tier];
    return {flag: flag?.name, bias, personal, tier, adjustment};
  }

  function price(base, direction, terms) {
    const multiplier = direction === 'buy' ? 1.2 - terms.adjustment : .65 + terms.adjustment;
    return Math.max(1, Math.round(base * multiplier));
  }

  function available(row, direction, terms) {
    if (direction !== 'buy' || row.equipment || row.blocked) return row.amount;
    if (terms.tier === 'wary') return Math.min(8, Math.max(0, row.amount - 2));
    if (terms.tier === 'standard') return Math.min(row.amount, 12);
    return row.amount;
  }

  function reason(ref, terms) {
    const speak = window.nativeCaptainVoices.speak, record = terms.personal;
    if (!record) return flagReason(ref, terms);
    let event = record.last || 'trade';
    if (record.score < 0) event = (record.times.hit ?? -1) >= (record.times.threaten ?? -1) ? 'hit' : 'threaten';
    else if (record.score > 0 && record.times.help != null) event = 'help';
    return speak(ref, reasons[event]);
  }
  function flagReason(ref, terms) {
    const speak = window.nativeCaptainVoices.speak;
    if (!terms.flag) return speak(ref, 'trustUnknown');
    return speak(ref, terms.bias > 0 ? 'flagFriend' : terms.bias < 0 ? 'flagWary' : 'flagNeutral', terms.flag);
  }
  function policy(ref, terms) {
    const keys = {closed:'trustClosed', wary:'termsWary', standard:'termsNormal', friendly:'termsGood', trusted:'termsGood'};
    return window.nativeCaptainVoices.speak(ref, keys[terms.tier]);
  }
  window.nativeCaptainTrust = Object.freeze({playerFlag, observe, read, terms, price, available, reason, flagReason, policy});
})();
