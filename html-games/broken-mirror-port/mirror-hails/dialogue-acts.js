// Service-dialogue acts adapted for ship assistance. The existing action owners
// settle repairs and trades. Speaking, previewing and asking "what if" are read-only.
(() => {
  'use strict';
  const previous = window.nativeCaptainConversation;
  const repair = /\b(repairs?|repairing|fix|fixing|patch|patching|repair drones?|repair dots?)\b/;
  const raid = /\b(raid|raiding|board|boarding|loot|looting)\b/;
  const help = /\b(help|helping|hand|assistance)\b/;
  const decline = /^(?:no(?: thanks)?|never mind|forget it|i (?:changed my mind|withdraw my offer))$/;
  const accept = /^(?:yes|yeah|sure|okay|ok|deal|agreed|send them|lets do it|ill send them|can i send them now|what do you need)$/;
  const reason = /^(?:why|why repairs|how come|why is that|why do you say that)$/;
  const topic = 'shipAssistance';
  const clean = raw => raw.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const say = (text, act, stage) => ({text, memory:{topic, act, stage}});
  const end = text => ({text, memory:{}});
  const voice = (ref, lines) => lines[window.nativeCaptainVoices.profile(ref)];

  function preference(s, ref, st, act, choice) {
    const personal = st.terms?.personal?.times || {};
    const peace = window.nativeShipComms.ceasefireFor(s, st.target.entity, ref.category);
    if (st.fighting || st.hostile || st.threatened) {
      const line = personal.hit != null ? 'Your weapons hit us. Keep them cold first.' : 'Hold fire first. Keep your boarding party where it is.';
      return say((choice ? 'Of those two? Repairs. ' : '') + line, act, 'hold');
    }
    if (!st.disabled) return say(choice ? 'Neither. We can still fly. Keep your boarders aboard.' : 'We can still fly under our own power. Save your repair crew.', act, 'declined');
    const line = voice(ref, ['Repairs. Send your DOTs across.', 'Repairs, please. Every minute we sit here costs us.', 'Repairs. DOTs only.', 'I’d like to hear my engines again. Send the repair crew.']);
    const history = peace ? 'Our ceasefire stands. ' : personal.help != null ? 'I remember your repair crew. ' : '';
    return say(history + line + (choice ? ' No boarders.' : ''), act, 'review');
  }

  function answer(s, ref, st, raw, hint) {
    const delegate = (message = raw) => previous.answer(s, ref, st, message, hint);
    if (st.target.entity.playerOwned) return delegate();
    const q = clean(raw);
    const memory = st.contact.chat;
    const active = memory?.topic === topic;
    const decision=active && (memory.choiceDecision || (memory.act==='choice'?memory.stage:null));
    const continued=(text,act)=>({text,memory:{...memory,act,...(decision?{choiceDecision:decision}:{})}});
    const redirect = raw.match(/^(?:forget (?:it|the deal|the repairs)|never mind|change of subject)[.,!?\s]+(.+)/i);
    if (redirect) return delegate(redirect[1]);
    const fixing = repair.test(q), boarding = raid.test(q);
    if (/\b(?:wont|will not|dont (?:want|intend|plan) to|not (?:going to|here to)) (?:raid|board|loot)\b/.test(q)) {
      if (fixing) return preference(s, ref, st, 'correct', false);
      return say('Understood. Your boarding party stays aboard.', 'inform', 'clarified');
    }
    if (!(active && /send (?:just )?one (?:drone|dot)/.test(q)) && (fixing || boarding) && /^(?:hypothetically|what (?:if|would happen if)|suppose|lets say)\b/.test(q)) {
      return say(boarding ? 'If you sent boarders, we’d take that as a hostile act.' : 'If we were disabled, your repair DOTs could work on our hull.', 'hypothetical', 'clarified');
    }
    if (/^(?:are we still under (?:a |our )?(?:truce|ceasefire)|does our (?:truce|ceasefire) still (?:stand|hold)|you promised (?:a truce|safe passage))$/.test(q)) {
      const peace = window.nativeShipComms.ceasefireFor(s, st.target.entity, ref.category);
      return end(peace ? 'Our ceasefire still holds. You can pass.' : 'I have no standing ceasefire with your ship.');
    }
    if (boarding && /\bor\b/.test(q) && (fixing || help.test(q))){
      const turn=preference(s,ref,st,'choice',true);
      turn.memory.choiceDecision=turn.memory.stage;
      return turn;
    }
    if (fixing && /\b(?:my|our) (?:ship|hull|engines)|\b(?:repair|fix|patch) (?:me|us)\b/.test(q) && /\b(?:can|could|would|will|please|need)\b/.test(q))
      return say('We can’t dispatch repair DOTs to your ship through this channel.', 'request', 'declined');
    const offering = /\b(?:want me to|shall i|should i|can i|could i|let me|i (?:can|could|meant)|ill|do you (?:want|need)|want my (?:repair )?(?:drones|dots)|offering to)\b/.test(q);
    if ((fixing && offering) || (st.disabled && /^(?:need a hand|want a hand|need help|want help|can i help(?: you)?|do you need (?:a hand|help))$/.test(q)))
      return preference(s, ref, st, 'offer', false);
    if (active && /^(?:what if i send (?:just )?one (?:drone|dot)|can i send (?:just )?one (?:drone|dot)|can we (?:board|come aboard) unarmed)$/.test(q))
      return continued('Keep your crew aboard. We can take outside repairs if the flight line is clear.', 'counteroffer');
    if (/^(?:what are (?:your|the) terms|what (?:else )?can you offer|i accept your offer|is that your final offer)$/.test(q) && st.contact.extortionOffer) {
      const offer = window.nativeShipComms.offerStatus(s, ref);
      return end(offer.ok ? 'Our terms are ' + offer.summary + '. Use the transfer controls when you’re ready.' : offer.error);
    }
    if (active && decline.test(q)) return end('Understood. We’ll stand down the repair crew.');
    if (active && reason.test(q)) {
      if (memory.stage === 'review' && st.disabled) return continued('Our engines are out. Your DOTs can get to the hull without anyone boarding.', 'explain');
      if (memory.stage === 'hold') return continued('My engineers would be outside the hull. I need a quiet firing line before I send them out.', 'explain');
      if (memory.stage === 'declined') return continued('There’s no repair transfer arranged between our ships.', 'explain');
    }
    if (active && accept.test(q) && ['hold','review'].includes(memory.stage))
      return preference(s, ref, st, 'affirm', false);
    const askChoice=/^(?:(?:so|okay|wait|then) )*(?:which (?:one|option)(?: (?:was it|did you (?:want|pick|choose|prefer)))?|which (?:did|do|would) you (?:want|pick|choose|prefer)|what (?:did you (?:pick|choose|decide)|was your (?:choice|answer|decision))|whats your (?:choice|answer))(?: again| then)?$/;
    if(decision && askChoice.test(q)){
      const answer={declined:'Neither. We can still fly. Keep your boarders aboard.',
        review:'Repairs, Captain. Send the repair DOTs and keep your boarding party aboard.',
        hold:'Repairs, once you hold fire. Keep your boarders aboard.'}[decision];
      if(answer)return {text:answer,memory:{...memory,act:'confirm',choiceDecision:decision}};
    }
    if (active && /^(?:the other one|which one|do the other one|what about that)$/.test(q))
      return continued('Do you mean sending repair DOTs or sending a boarding party?', 'clarify');
    return delegate();
  }
  window.nativeCaptainConversation = Object.freeze({...previous, answer});
})();
