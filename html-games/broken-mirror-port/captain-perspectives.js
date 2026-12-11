// Corpus inventory and continuity decisions are documented in docs/captain-perspectives.md.
(() => {
  'use strict';
  const clean = text => text.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
  // Precedence matters: a tag question, a quote or an offered choice is more
  // informative than the generic question or statement it also resembles.
  const acts = [
    ['excluded',/^$/,'noise'], ['nonverbal',/^\[(?:laughs?|sighs?|silence)\]$/i,'listen'],
    ['abandon',/(?:—|\.\.\.)$/,'hold'], ['uninterp',/^(?:uh um|huh uh|erm uh)$/i,'clarify'],
    ['third_pty',/^(?:helm|ensign|crew),/i,'hold'], ['self_talk',/^note to self/i,'hold'],
    ['quote',/^(?:["“]|you said ["“])/i,'clarify'], ['or',/^or (?:would|did|is|maybe|was)/i,'clarify'],
    ['tag_q',/,? (?:right|isn.t it|didn.t you)\?$/i,'confirm'], ['decl_q',/^you .+ (?:where|when|what)\?$/i,'clarify'],
    ['yn_decl_q',/^you .+\?$/i,'confirm'], ['backchannel_q',/^(?:really|is that so|is that right)\??$/i,'continue'],
    ['repeat_q',/^(?:come again|say that again|what do you mean)\??$/i,'clarify'],
    ['rhet_q',/^who (?:could blame you|wouldn.t)\??$/i,'listen'],
    ['open_q',/^(?:what.s on your mind|how.s it going|what about you)\??$/i,'continue'],
    ['commit',/^(?:i (?:can offer|promise|will pay)|would you rather|shall i)/i,'business'],
    ['directive',/^(?:tell me|show me|go on|let.s|explain)\b/i,'continue'],
    ['wh_q',/^(?:what|who|where|when|which|how|why)\b/i,'question'],
    ['yn_q',/^(?:do|does|did|have|has|would|could|can|are|is|were|was)\b/i,'question'],
    ['apology',/^(?:sorry|i.m sorry|my apologies)\b/i,'social'], ['thank',/^(?:thank you|thanks)\b/i,'social'],
    ['close',/^(?:goodbye|bye|see you later|safe travels)[.!]?$/i,'close'],
    ['open',/^(?:hi|hello|good evening|hey there)[.!]?$/i,'social'],
    ['hold',/^(?:hang on|one second|let me think)\b/i,'hold'],
    ['sum',/^(?:so you mean|in other words|if i understand)/i,'clarify'],
    ['completion',/^(?:and that.s when|and then you must have)/i,'clarify'],
    ['repeat',/^(?:you just said|to repeat your words)/i,'clarify'],
    ['downplay',/^(?:no big deal|don.t mention it)/i,'listen'],
    ['reject',/^(?:i disagree|that.s wrong|no deal)/i,'disagree'],
    ['ans_dispref',/^(?:i.d rather not|prefer not to say)/i,'respect'],
    ['maybe',/^(?:maybe|partly|in part)[.!]?$/i,'listen'],
    ['hedge',/^(?:i guess|i.m not sure|as far as i know)/i,'listen'],
    ['agree',/^(?:i agree|exactly|that.s right)[.!]?$/i,'listen'],
    ['affirm',/^(?:it is|i do|i have)[.!]?$/i,'listen'],
    ['neg',/^(?:i don.t|it isn.t|never have)[.!]?$/i,'listen'],
    ['yes',/^(?:yes|yeah|yep)[.!]?$/i,'listen'], ['no',/^(?:no|nope)[.!]?$/i,'listen'],
    ['acknowledge',/^(?:oh okay|got it|understood)[.!]?$/i,'listen'],
    ['apprec',/^(?:that.s (?:rough|wonderful)|i can imagine|sounds lovely)/i,'listen'],
    ['backchannel',/^(?:uh.huh|mm.hm|mhm|okay)[.!]?$/i,'continue'],
    ['answer',/^(?:the answer is|neither|both of them)/i,'listen'],
    ['opinion',/^(?:i think|i feel|in my opinion)/i,'listen'],
    ['other',/^(?:anyway|well then|moving on)[.!]?$/i,'change'],
    ['statement',/[a-z\d]/i,'listen']
  ];
  function classify(raw) {
    const entry=acts.find(([,pattern])=>pattern.test(raw.trim())) || acts[0];
    return {act:entry[0],move:entry[2]};
  }

  const restricted=[
    ['battle',/\b(?:wolf\s*(?:359|three five nine)|locutus|best of both worlds)\b/],
    ['collective',/\b(?:borgs?|assimilation|collective|unimatrix)\b/],
    ['crossing',/\b(?:guardian of forever|kelvin timeline|georgiou.s portal|section 31 crossover|mirror (?:worf|bashir|sisko|burnham)|worf (?:at wolf|aboard the enterprise|on the enterprise)|enterprise.d|jean.luc picard|benjamin sisko|seven of nine|mirror spock|mirror kira|terok nor|terran rebellion|intendant kira|emperors new cloak|burnham|mycelial network|prime universe|uss defiant|uss discovery)\b/]
  ];
  const getGov=ship=>window.nativeFactionDefence.allegiance(ship);
  function knowledge(ref,status,raw) {
    const q=clean(raw), ship=status.target.entity, memory=status.contact.chat;
    const claims=Object.entries(status.contact.heardClaims||{});
    const recall=/\b(?:rumou?r|story|report|claim|thing|tip) (?:that )?i (?:mentioned|told|shared|passed|gave)|\b(?:what|anything) (?:was (?:it|that) )?(?:did )?i (?:tell|told) you|\bmy (?:earlier |old )?(?:rumou?r|report|tip)\b/.test(q);
    const reserve=restricted.some(([,pattern])=>pattern.test(q));
    if(!reserve && /\bhalkans?\b/.test(q) && /\b(?:personal account|your archive|your records|your people|your version)\b/.test(q)){
      const gov=getGov(ship);
      const account=gov===1?"The requisition was for dilithium. The council refused access. That is a record, not a recollection of mine.":
        gov===2?"The council held its ground under an imperial demand. I learned that story; I didn't stand in their chamber.":
        "The sector account says the council refused the Empire access to its crystals. I have no personal account of that meeting.";
      return {text:account,memory:{topic:'sectorHistory',system:53,beat:'source'}};
    }
    const named=restricted.find(([,pattern])=>pattern.test(q));
    const follow=memory?.topic==='knowledge' && /^(?:why|really|who told you|how do you know|were you there|what happened|tell me more|what did i tell you|is (?:it|that) true|what did you see)$/.test(q);
    if(!named && recall && !claims.length)return {text:"I haven't got a report from you in my log. Remind me what it was about?",memory:{topic:'playerReport'}};
    const hearsay=/^(?:i (?:heard|was told)|(?:a|another|some) (?:freighter|trader|pilot|captain) (?:told me|said))\b/.test(q) && !raw.includes('?') && !/\b(?:buy|sell|offer|trade|pay)\b/.test(q);
    const evidence=memory?.topic==='knowledge' && /\b(?:no log|no proof|told me|just hearsay|besides me|apart from me|another source|anyone else|anybody else)\b/.test(q);
    if(!named&&!follow&&!recall&&!hearsay&&!evidence)return null;
    const id=named?.[0]==='crossing' ? 'crossing:'+q.match(named[1])[0] : named?.[0]||(hearsay?'report:'+q:recall?claims.at(-1)?.[0]:memory?.subject);
    const knownRecord=ship.captainJournal?.generation===(ship.lifeGeneration||0) &&
      ship.captainJournal.entries.find(e=>e.kind==='hail' && e.who && /\bborg\b/i.test(e.who));
    const note=status.contact.heardClaims?.[id];
    const assertion=named && !raw.includes('?') && /^(?:i (?:heard|saw|was told)|someone told me|the borg (?:attacked|destroyed)|borg attacked)/.test(q);
    const memoryOut={topic:'knowledge',subject:id};
    if(assertion||hearsay)return {text:"I'll remember that you told me. Do you have a ship's log for it?",heardClaim:{id,text:raw},memory:memoryOut};
    if(note)return {text:'Your transmission said “'+note+'” I have no independent confirmation of that report.',memory:memoryOut};
    if(id==='collective' && getGov(ship)===14)return {text:'We are the Collective. Specify your inquiry.',memory:memoryOut};
    if(id==='collective' && knownRecord)return {text:knownRecord.line+' That contact is all I can vouch for.',memory:memoryOut};
    return {text:follow?"I have no firsthand account or verified report of that.": "I don't have a record of that. Where did you hear about it?",memory:memoryOut};
  }

  const posts=['the galley','the chart table','the cargo hatch','the observation port','my cabin','the quiet end of the bridge'];
  const customs={
    1:'I keep the official log brief. What goes home is my own affair.',
    2:'A boast is cheap. I like a story somebody can stand behind.',
    7:'A letter home is the one dispatch I never charge by the word.',
    5:'I keep observations apart from my guesses. Even in a personal letter.',
    8:'I draw the hull before I try to describe it.',
    45:'At home they ask whose name is on the orders. I always check.'
  };
  const letters=[
    ['a sketch of the port lights','I drew the lights and left the hulls out.','They wanted to know which light was mine.'],
    ['a little weather report','I described what the clouds looked like from orbit.','They sent me the weather from their window. Fair exchange.'],
    ['a handwritten recipe','I copied our cook’s instructions, including the crossed-out bits.','They tried it. Apparently our idea of a pinch is generous.'],
    ['a puzzle from my watch','I sent half a star pattern for them to finish.','They drew in a fish. I had a freighter in mind.'],
    ['a description of my watch','I wrote down every sound from one minute on duty.','They recognized the squeak of my chair.']
  ];
  const otherStories={
    family:['My family trades riddles with me. No answers until the next letter.','The last one was about something with a mouth that never eats.','A river. I had to ask.'],
    sleep:['I turn my pillow over at the change of watch. Never figured out why.','One side stays cool against the bulkhead.','A spare blanket against the wall helps ashore.'],
    food:['I like soup you can finish before the next watch.','I slice everything thin. A hot bowl is worth more to me than a fancy spread.','Leave a portion for whoever relieves you.'],
    music:['I tap out rhythms with a finger. My navigator taps the answer.','No tune to name. It’s a game to see who loses the beat first.','We stop when somebody needs the channel.'],
    fear:['A hatch alarm without a deck number makes my stomach drop.','You lose seconds finding out which end of the ship needs you.','Hearing a voice from that deck helps more than another alarm.'],
    shore:['On leave I look for somewhere with real stairs.','I like climbing until the port is small enough to cover with one hand.','I count the landings on the way up. On the way down I forget.']
  };
  function personalLines(ref,ship,story){
    const hash=t=>window.nativeCaptainVoices.crewHash(ref,t);
    const gov=getGov(ship)||0;
    if(story.id==='letters'){
      const packet=letters[hash('packet-'+gov)%letters.length];
      const desk=posts[hash('writing place')%posts.length];
      const journal=ship.captainJournal?.generation===(ship.lifeGeneration||0)?ship.captainJournal.entries:[];
      const entry=journal.find(e=>e.line && ['loaded','delivered','medical','repaired','dispute','help'].includes(e.kind));
      return ["I write from "+desk+". Last time I sent "+packet[0]+"."+(customs[gov]?" "+customs[gov]:""),
        entry?"I enclosed this from our watch log. "+entry.line:packet[1],
        entry?"That's from my outgoing mail. I haven't logged an answer to that entry.":packet[2]];
    }
    return otherStories[story.id] && hash(story.id+':'+gov)%2 ? otherStories[story.id] : story.lines;
  }
  function account(ref,status,raw){
    const q=clean(raw), ship=status.target.entity, mem=status.contact.chat;
    const events=ship.captainJournal?.generation===(ship.lifeGeneration||0)?ship.captainJournal.entries:[];
    const favor=/\b(?:favor|favour|helped you|did you a good turn)\b/.test(q);
    const another=mem?.topic==='crewAccount' && /^(?:another story|got another|tell me another(?: story)?)$/.test(q);
    const ask=/^(?:whats on your mind|any stories|tell me (?:your|a) story|what happened to you|what do you remember most|what happened on your last run)\b/.test(q);
    const perspective=/^(?:what does your (?:flag|faction) mean to you|how do your people see it|what shaped your view)$/.test(q);
    const reply=(text,fields={})=>({text,memory:{topic:'crewAccount',...fields}});
    if(perspective){
      const gov=getGov(ship);
      const records=(window.nativeFactionAccounts||[]).filter(a=>a.speaker===gov);
      const record=records[window.nativeCaptainVoices.crewHash(ref,'account')%records.length];
      return reply(record?record.opening:customs[gov]||"I'd judge another ship by the crew at the helm.",{source:'faction',target:record?.target});
    }
    if(ask||favor||another){
      const e=events.find(e=>e.line && (!another||e.id!==mem.event) && (!favor||['help','medical','repaired'].includes(e.kind)));
      return e?reply(e.line,{source:'journal',event:e.id}):reply(favor?"I can't put a name to a favor in this log.":"Quiet log so far. Ask me after our next run.",{source:'empty'});
    }
    if(mem?.topic!=='crewAccount')return null;
    if(!/^(?:where(?: was (?:it|that))?|who(?: was it)?|were you there(?: yourself)?|why|how (?:so|do you know)|what happened next|tell me more|is that firsthand|did you see it)$/.test(q))return null;
    const e=events.find(e=>e.id===mem.event);
    if(mem.source==='faction'){
      const record=(window.nativeFactionAccounts||[]).find(a=>a.speaker===getGov(ship)&&a.target===mem.target);
      return {text:/why|more|next|how so/.test(q)&&record?record.why:"That's the account I learned under my flag. I wasn't an eyewitness.",memory:mem};
    }
    if(!e)return {text:"I have no entry I can show you for that.",memory:mem};
    const place=window.VexedMirrorWorld.systems.find(s=>s.id===e.system)?.name;
    return {text:q.startsWith('where')?(place?'Our log puts it at '+place+'.':'Our log gives no location.'):q.startsWith('who')?(e.player?'Your ship, Captain.':e.who||'The entry gives no other name.'):q.includes('next')?(e.outcome||'That’s where the entry ends.'):'Our own ship logged it. '+e.line,memory:mem};
  }
  function conversationalReply(classified,status){
    if(!['personalStory','crewAccount'].includes(status.contact.chat?.topic))return null;
    const responses={respect:"Fair enough. You can keep that to yourself.",hold:"Take your time.",disagree:"Which part do you see differently?",clarify:"Which part do you want me to explain?",change:"What would you like to talk about?",close:"Safe passage, Captain."};
    const text=responses[classified.move]||({thank:"You're welcome.",apology:"No harm done.",apprec:"I appreciate you saying that.",agree:"Glad we understand each other.",opinion:"How did you come to see it that way?",hedge:"What part are you unsure about?",nonverbal:"I hear you.",sum:"Is that how it sounded to you?"})[classified.act];
    const ordinary={listen:"I'm listening, Captain.",continue:"Which part would you like to hear more about?",confirm:"What would you like me to confirm?",question:"Are you asking about my crew or the entry in my log?",social:"Good to hear you, Captain.",noise:"Your signal broke up.",business:"What terms did you have in mind?"};
    const line=text||ordinary[classified.move];
    return line?{text:line,memory:status.contact.chat,...(classified.move==='close'?{endConversation:true}:{})}:null;
  }
  window.nativeCaptainPerspectives=Object.freeze({acts:acts.map(([id])=>id),classify,knowledge,account,personalLines,conversationalReply});
})();
