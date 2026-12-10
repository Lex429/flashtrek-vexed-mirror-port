// Install once after ship-comms.js and return-hails.js in the Volume 2 preview.
(() => {
  'use strict';
  const comms = window.nativeShipComms;
  const conversation = window.nativeCaptainConversation;
  const isKlingon = ship => Number(ship?.ownerGovernmentId) === 2 && !ship.playerOwned;
  const politicalCrew = ship => Number(ship?.ownerGovernmentId)>0 && Number(ship.ownerGovernmentId)!==16 && !ship.playerOwned;
  const normalize = line => line.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const sameCrew = (left, right) => left?.category === right.category &&
    String(left.id) === String(right.id) && (left.generation || 0) === (right.generation || 0);
  const opinions = {
    humans: [
      "Yes.",
      "I do.",
      "I hate them.",
      "Yes. Why?"
    ],
    earth: [
      "Earth's fleet? I’d like it out of our space.",
      "I'll be glad to see the last of their ships.",
      "I remember who owned our people. What do you think I feel about that flag?",
      "I want their ships out of Klingon space."
    ]
  };
  // A fighting flag alone does not say who fired. This callback runs after shot admission.
  // Keep one direction-specific fact per crew, in its ordinary saved ship object.
  window.nativeShipComms = Object.freeze({...comms, weaponFired(state, shooter, target) {
    comms.weaponFired(state, shooter, target);
    if (target?.id !== 'player' || !politicalCrew(shooter?.entity) || !comms.reference(shooter)) return;
    const field=isKlingon(shooter.entity)?'klingonLastShot':'captainLastDirectedShot';
    shooter.entity[field] = {
      generation: shooter.entity.lifeGeneration || 0, system: shooter.entity.system,
      at: window.nativeSimulation.seconds(state)
    };
  }});

  function answer(state, ref, status, message) {
    const ship = status.target.entity;
    if (!politicalCrew(ship)) return;
    const q = normalize(message);
    const contact = status.contact, prior = contact.chat?.topic || '';
    const say = (text, topic) => ({text, memory: {topic}});
    const peace = comms.ceasefireFor(state, ship, ref.category);
    const shots = isKlingon(ship)?ship.klingonLastShot:ship.captainLastDirectedShot;
    const fired = !!shots && shots.generation === (ship.lifeGeneration || 0);
    const entries = ship.captainJournal?.generation === (ship.lifeGeneration || 0) ? ship.captainJournal.entries : [];
    const hit = entries.some(e => e.kind === 'hit' && e.player);
    const theft = (state.shipLoot?.history || []).find(e => e.quantity > 0 && sameCrew(e.from, ref));
    const surrendered = contact.acceptedDemands > 0;
    const elapsed = at => {
      const seconds = window.nativeSimulation.seconds(state) - at;
      if (!Number.isFinite(seconds) || seconds < 0) return '';
      if (seconds < 60) return 'Just now. ';
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return minutes+' minute'+(minutes===1?'':'s')+' ago. ';
      const hours = Math.floor(minutes / 60);
      return hours+' hour'+(hours===1?'':'s')+' ago. ';
    };
    const personal = () => {
      if (theft) return 'You took '+theft.name+' off my ship when we were disabled.';
      if (surrendered) return "We handed over what you demanded.";
      if (hit) return "You hit my ship.";
      if (entries.some(e=>e.player && e.kind==='help')) return "Your drones patched our hull. I haven't forgotten.";
      if (entries.some(e=>e.player && e.kind==='trade')) return "We traded. I remember you.";
      return /^k(?:Humans|History)$/.test(prior) ? "You? Nothing. You asked about humans." : "Nothing that I remember.";
    };
    if (/^(?:(?:but|so|wait|then) )?(?:(?:when|what|why) (?:did|would) i (?:ever )?(?:take|steal)|(?:did i|are you saying i|you think i) (?:take|steal|stole)|(?:what|when) did (?:i|we) rob|i (?:never|didnt) (?:take|steal)|you said i stole)\b/.test(q)) {
      if (theft) return say((q.startsWith('when')?elapsed(theft.at):'')+'Your transporter pulled '+theft.name+' off my disabled ship.', 'kTheft');
      if (surrendered) {
        const crewKey=[ref.category,ref.id,ref.generation||0].join(':');
        const record=(state.shipCommunications?.history||[]).filter(e=>e.ship===crewKey && e.action==='take-offer').at(-1);
        const lot=record?.text?.match(/^Taken (.+?)\. No payment made\./)?.[1];
        return say((q.startsWith('when')?elapsed(contact.lastTakenAt):'')+(lot?'You demanded we hand it over. We gave you '+lot+'.':"When you demanded it. We handed it over."),'kTheft');
      }
      return say(prior==='kShots'?"Took what? I never said you stole from me.":"I couldn't name anything you took.", 'kTheft');
    }
    if (/^(?:(?:why|when) did you |you |did you |your ship )(?:just )?(?:attack(?:ed)?|fir(?:e|ed) (?:at|on)|sh(?:oot|ot)(?: at)?) (?:me|us|my ship)\b/.test(q)) {
      if (fired) return say(peace?"Yes, we fired. Then we agreed to a ceasefire.":"Yes. We fired on you.", 'kShots');
      if (hit) return say("You hit us. Is that what you mean?", 'kShots');
      return say(status.fighting?"We're fighting. I don't know who started it.":"Where? I don’t remember firing on you.", 'kShots');
    }
    if (prior==='kShots' && !fired && /^(?:(?:it was |back |we were )?in |at |near )/.test(q)) {
      const named=q.replace(/^(?:(?:it was |back |we were )?in |at |near )/,'');
      const place=(window.VexedMirrorWorld.systems||[]).map(s=>window.nativeSystemCatalog.name(s.id)).find(name=>name && normalize(name)===named);
      if (place) return say(place+'? I still can’t say that was us.', 'kShots');
    }
    if (prior==='kShots' && /^(?:where(?: was (?:it|that))?|which system|who (?:shot|fired) first|did you (?:shoot|fire) first|why|why did you (?:fire|shoot))$/.test(q)) {
      if (fired && /where|which system/.test(q)) {
        const place=window.nativeSystemCatalog.name(shots.system);
        if(place) return say('We fired on you in '+place+'.', 'kShots');
      }
      return say("I don't know who fired first.", 'kShots');
    }
    if (!isKlingon(ship) && !['kShots','kTheft','kPeace'].includes(prior)) return;
    if (/^(?:i am sorry|im sorry|sorry|i apologize|my apologies)\b/.test(q)) {
      if (status.fighting) return {action:'apologize',memory:{topic:'kPeace'}};
      return say(peace?"I gave you my word. The ceasefire holds.":'Fine. Keep your distance.', 'kPeace');
    }
    if (/^(?:are we square|(?:are )?we (?:still )?good|do we have a (?:ceasefire|truce)|are you (?:still )?holding (?:your )?fire|is the ceasefire still on)$/.test(q))
      return say(peace?"We agreed to hold fire. I will.":status.fighting?"We're still fighting. Do you want a truce?":('Go on, '+(String(state.shipName||'').replace(/^(?:(?:ISS|USS)\s+)/i,'').trim()||'Captain')+'.'), 'kPeace');

    if (!isKlingon(ship)) return;
    const view = window.nativeCaptainVoices.profile(ref);
    const opinion = /\b(?:feel|think|hate|trust|like|opinion|friends|enemies|enemy)\b/.test(q) || /^(?:and |what about )?(?:the )?(?:federation|earth empire|humans|terrans)$/.test(q);
    if (opinion && /\b(?:federation|earth empire|earths fleet|earth fleet|starfleet)\b/.test(q)) return say(opinions.earth[view], 'kEarth');
    if (opinion && /\b(?:humans?|humanity|terrans?|earthlings?)\b/.test(q)) {
      if (/\b(?:trust|like|friends)\b/.test(q)) return say('No.', 'kHumans');
      if (/^(?:(?:do|did) you|you) hate /.test(q)) return say(opinions.humans[view], 'kHumans');
      return say('I have no love for humans.', 'kHumans');
    }
    if (/^k(?:Earth|Humans|Trey|History|Personal|Peace|Shots|Theft)$/.test(prior) &&
        /^(?:what did i (?:ever )?do(?: to you)?|what about me|(?:do you |so you )?hate me(?: too)?|you mean me|even me|me personally|(?:but )?im human(?: too)?|(?:but )?i (?:never enslaved you|didnt do (?:it|that)|helped you)|i wasnt (?:the one|even there))$/.test(q))
      return say(personal(), 'kPersonal');
    if (/^k(?:Earth|Humans|Trey|History)$/.test(prior)) {
      if (/\btrey\b/.test(q) || /what (?:did|happened to) (?:the |our |your )?(?:guards|prisoners)/.test(q))
        return say("Human guards tortured our prisoners on Trey.", 'kTrey');
      if (/^(?:why|how come|what did (?:they|humans|earth) do(?: to (?:you|your people))?|tell me more|what happened|what did you mean)$/.test(q))
        return say(prior==='kTrey'?"Those cells on Trey still held Klingons while the war went on.":"We were slaves. They made us fight for them.", 'kHistory');
      if (/\b(?:were you there|did you see|firsthand|were you a slave)\b/.test(q))
        return say("That happened to my people. I wasn’t there.", 'kHistory');
    }
  }
  window.nativeCaptainConversation = Object.freeze({...conversation, answer(state, ref, status, message, hint) {
    return answer(state, ref, status, message) || conversation.answer(state, ref, status, message, hint);
  }});
})();
