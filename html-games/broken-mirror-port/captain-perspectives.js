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
  // The five conversational-QA relations follow Yatskar (2019), table 2.
  // A relation identifies the thread; the facet identifies what to answer about it.
  const clarification=/^(?:(?:no|sorry|wait|actually)[ ,]+)*(?:i meant|i mean|im asking|what i meant was)\b/;
  const returning=/\b(?:back to|return to|earlier|before that|previous subject|previous topic|we were talking about)\b/;
  const defining=/\b(?:define|definition of|what does .+ mean|what do you mean by|what exactly is|whats (?:a|an)|what is (?:a|an))\b/;
  const glossary=[
    ['vegetable stock',/\b(?:stock|broth)\b/,'Vegetable stock is the liquid left after vegetables simmer in water. It forms the base of my soup.'],
    ['watch',/\bwatch\b/,'A watch is one crew shift on duty.'],
    ['manifest',/\bmanifest\b/,'The manifest is the list of cargo aboard this ship.'],
    ['hearsay',/\b(?:hearsay|unverified|independent confirmation)\b/,'An independent source would have its own observation. Two captains repeating the same transmission still count as one source.'],
    ['IOU',/\b(?:iou|promissory note)\b/,'An IOU is a signed claim for an unpaid balance. The holder of the original note can collect it.'],
    ['dilithium',/\bdilithium\b/,'Dilithium is a crystal used in warp propulsion.']
  ];
  const facetRules=[
    ['proof',/\b(?:(?:do you have|have you got|have you seen) (?:a |the |any )?(?:sensor (?:trace|log|reading)|scan data)|(?:sensors?|logs?|scans?) (?:back|bear) (?:that|it|the story) (?:up|out)|what (?:would|could|will) (?:convince|prove|persuade|change your mind)|what (?:would )?counts? as (?:proof|evidence)|what (?:proof|evidence|kind of (?:proof|evidence))|what (?:could|can) i show you|what would it take to verify|would (?:you (?:want|need|accept) )?(?:a |another |one )?(?:dated sensor log|second witness)|(?:log|records?).*(?:look at|help|enough)|(?:can|could) you prove (?:it|that)|(?:how )?(?:could|can|would) (?:i|we|you) (?:prove|verify|check)|would .* (?:convince|be enough))\b/],
    ['belief',/\b(?:believe (?:it|that|me|them|this|the)|trust (?:it|that|them|the report)|(?:you buy|you buying) (?:it|that(?: story| claim)?|the story|their story)(?: yourself)?$|buy (?:that story|that claim)|think (?:that|it) (?:actually |really )?happened|stand behind (?:it|that(?: story| report)?)$|vouch for (?:it|that(?: story| report)?|the (?:story|report))$|(?:youd|you would|you could) vouch for$|put your (?:name|reputation) (?:behind|on(?: the line)?)|ring true|how seriously do you take|bet your .+ on|sound (?:true|credible|plausible)|think (?:its|it is|thats|that is) true|stake your .+ on|convinced|how sure|how confident)\b/],
    ['source',/\b(?:who (?:first |else )?(?:told|reported|mentioned|said)|who passed (?:it|that) along|whose story|did it come from|who did you hear|where(?:d| did) (?:it|that|.+ (?:story|report|rumor)) come from|(?:whos|who is|who was) (?:the|your) source|where did you (?:hear|get)|how do you know|anyone (?:else|besides me)|another source|who did (?:it|that) come from)\b/],
    ['noEvidence',/\b(?:no (?:log|proof|evidence)|dont have (?:a log|proof|evidence)|just hearsay|never said i saw it)\b/],
    ['name',/\b(?:have (?:an? (?:actual |proper |local )?)?(?:name|title)|(?:whats|what is) (?:its|the|your) (?:local )?name|what .*(?:called|call (?:it|that|this))|name (?:for|of) (?:it|that|this)|what name .* (?:use|give)|local name)\b/],
    ['substitute',/\b(?:without|leave out|skip|omit|instead of|substitute)\b.*\b(?:oil|onions?|lentils?|salt|flour)\b/]
  ];
  // Match a named source question against the reports this crew actually heard.
  // Shared vocabulary alone is ambiguous if two reports tie.
  function namedSource(q,claims){
    const match=q.match(/\b(?:who (?:first )?(?:told you (?!to )(?:about |that )?|mentioned |reported )|(?:whos|who is|who was) your source (?:for|on) )(.+)/) || q.match(/where(?:d| did) (.+) (?:story|report|rumor) come from/);
    if(!match)return null;
    const filler=/^(?:a|about|again|an|and|at|did|do|failed|first|had|has|in|is|it|me|my|of|on|or|out|that|the|their|there|this|to|was|went|were|you|your)$/;
    const words=[...new Set(match[1].split(' ').filter(w=>!filler.test(w)))];
    if(!words.length)return null;
    const candidates=claims.map(([id,text])=>{
      const heard=new Set(clean(text).split(' '));
      return {id,hits:words.filter(w=>heard.has(w)).length};
    }).sort((a,b)=>b.hits-a.hits);
    const best=candidates[0];
    return {id:best && best.hits>=Math.min(2,words.length) && best.hits!==candidates[1]?.hits ? best.id : null};
  }
  function currentQuestion(raw){
    // Discard only a topic-change preamble before a new informational question.
    // Keep complete offers, cancellations and corrections in their original form.
    const shift=raw.match(/^(?:speaking of (?:dinner|music|food|freight|letters)|different (?:subject|question|topic)|switching (?:gears|subjects)|(?:never mind|forget|leave|enough about) (?:the |your )?(?:music|supper|food|freight|letter|rumou?r|cargo)(?: for a (?:minute|second))?)[.,:!?]+\s*((?:who|what|where|which|how|does|do)\b.+)$/i);
    return shift && !/\b(?:buy|sell|deal|offer|pay|accept|counter|cancel|owe|loan)\b/i.test(shift[1]) ? shift[1] : raw;
  }
  function followup(status,raw){
    const q=clean(raw), contact=status.contact, current=contact.chat||{};
    const prior=contact.hailThreads||[];
    const resume=returning.test(q), correction=clarification.test(q);
    const definition=defining.test(q);
    const namedMeal=/\b(?:soup|flatbread|your recipe|that dish)\b/.test(q);
    const namedReport=/\b(?:rumou?r|report|hearsay|claim)\b/.test(q);
    let topic=namedMeal?'meal':namedReport?'report':null;
    if(!topic && (resume||correction) && /\b(?:halkan|council|crystals)\b/.test(q))topic='halkan';
    if(!topic && resume && /\b(?:other|previous|before that|we were talking about)\b/.test(q))topic=prior.find(t=>t!==threadOf(current,contact.socialStory));
    const facet=facetRules.find(([,pattern])=>pattern.test(q))?.[0];
    if(!topic && (resume||correction)){
      for(const [pattern,key] of [[/\b(?:home|homeworld)\b/,'home'],[/\b(?:letters?|postcard)\b/,'letters'],[/\b(?:work|orders|patrol)\b/,'duty'],[/\b(?:music|song)\b/,'music']]){
        if(pattern.test(q)){topic=key;break;}
      }
    }
    return {q,topic,facet,definition,correction,resume};
  }
  function threadOf(memory,story){
    if(memory?.topic==='personalStory')return story?.id==='food'?'meal':story?.id||'personalStory';
    if(memory?.topic==='knowledge')return 'report';
    if(memory?.topic==='sectorHistory'&&memory.system===53)return 'halkan';
    return memory?.topic;
  }
  function threadUpdate(contact,turn,follow){
    const subject=threadOf(turn.memory,turn.socialStory||contact.socialStory);
    if(!subject)return null;
    const last=threadOf(contact.chat,contact.socialStory),trail=contact.hailThreads||[];
    const relation=follow.definition?'definition':follow.correction?'clarification':subject===last?'drill-down':
      trail.includes(subject)?'return':'shift';
    return {relation,trail:[subject,...trail.filter(t=>t!==subject)].slice(0,8)};
  }
  // Only rewrite informational returns. Real trades and combat always use the
  // player's original message, so revisiting a topic cannot settle a card.
  const topicQuestions={meal:'Earlier you mentioned cooking.',report:'Remember that rumor I told you?',halkan:'What happened at Halkan?',letters:'Earlier you mentioned letters.',home:'Where did you grow up?',duty:'What are you doing out here?',music:'Earlier you mentioned music.'};
  function contextualQuestion(f,contact){
    if(f.correction && !f.facet){
      const clarified=f.q.replace(clarification,'').trim().replace(/^about /,'');
      if(/^(?:where are you headed|what happened at halkan|what do you like to cook|do you write letters|where did you grow up|what are you doing out here)$/.test(clarified))return clarified;
    }
    if(!f.resume || !f.topic || f.facet || !contact.hailThreads?.includes(f.topic))return null;
    const plainReturn=/^(?:(?:ok|okay|anyway|so) )?(?:lets (?:go|get) |can we (?:go|get) )?back to (?:the |that |your |my |our )?[a-z ]{1,30}$/;
    if(!plainReturn.test(f.q)||/\b(?:what|why|how|who|where|when|sell|buy|accept|cancel|attack|pay|would|could|did|does|is|are)\b/.test(f.q))return null;
    return topicQuestions[f.topic]||null;
  }
  function historyFollowup(f,st){
    const contact=st.contact;
    if(!(contact.chat?.topic==='sectorHistory' && contact.chat.system===53 || f.topic==='halkan' && contact.hailThreads?.includes('halkan')))return null;
    const q=f.q, reply=(text,beat)=>({text,memory:{topic:'sectorHistory',system:53,beat}});
    if(/\b(?:hospital|medical|medicine|healer)\b/.test(q) && /\b(?:if|hypothetical|would|could|instead)\b/.test(q))
      return reply("For a hospital ship? The account records the council's refusal over weapons. I couldn't tell you how they would have voted on medical use.",'hypothetical');
    if(/\b(?:what (?:you|would you) (?:would )?have done|would you have (?:agreed|refused|given)|your personal take)\b/.test(q))
      return reply("I'd want to know who controlled the crystals after delivery. A captain's promise is easy to give from orbit.",'view');
    return null;
  }
  function definitionReply(f,status){
    if(!f.definition || /\b(?:buy|sell|offer|price|pay|accept|cancel|instead of)\b/.test(f.q))return null;
    const term=glossary.find(([,pattern])=>pattern.test(f.q));
    if(!term)return /\b(?:it|that|you mean)\b/.test(f.q)?{text:"Which word would you like me to explain, Captain?",memory:status.contact.chat||{}}:null;
    return {text:term[2],memory:status.contact.chat||{}};
  }
  const reportLead=/^(?:i (?:heard|was told)(?: (?:a|the) rumou?r)?|(?:a|another|some) (?:trader|freighter|pilot|captain) (?:said|told me)|(?:an? )?update\s*[:,]|correction\s*[:,])(?: that)?\s+/i;
  function reportClause(note){
    return note.trim().replace(reportLead,'').replace(/[.!?]+$/,'');
  }
  function reportSubject(clause){
    // Use the subject before the first recognizable predicate. Retain the whole
    // statement for the reply, including negation, time and attributed uncertainty.
    const subject=clean(clause).match(/^(.+?) (?:is|was|are|were|will|would|has|have|had|might|may|could|can|did|went|ran|lost|left|broke|came|[a-z]{3,}ed)\b/);
    return subject?.[1].replace(/^(?:the|a|an) /,'');
  }
  function reportComparison(q,claims,memory){
    if(/\b(?:my (?:loan|trade|offer|debt)|buy|sell|counteroffer|pay|accept|cancel)\b/.test(q))return null;
    const update=/\b(?:any(?:thing)? (?:new|updates?|news|word)|(?:an|the latest) update|(?:heard|learned|heard anything|know anything) (?:more|else|since)|still .+ or (?:did|has)|(?:did|has) (?:that|it|anything) chang(?:e|ed)|whats (?:new|the latest)|what changed)\b/.test(q);
    const compare=/^(?:was it|is it|were (?:they|you)|which|what (?:did i|was it)|(?:can you )?(?:compare|remind me|tell me))\b/.test(q) && /\b(?:and|or)\b/.test(q);
    const recall=/\b(?:what (?:did i|have i) (?:tell you|say|report)|what i (?:told you|said|reported)|remind me (?:what|about))\b/.test(q);
    if(!compare && !update && !recall)return null;

    const records=claims.filter(([id,note])=>id.startsWith('report:') && typeof note==='string').map(([id,note])=>{
      const clause=reportClause(note);
      const source=note.match(/^((?:a|another|some) (?:trader|freighter|pilot|captain)) (?:said|told me)\b/i)?.[1].toLowerCase();
      return {id,note,quote:'“'+clause+'.”',source,subject:reportSubject(clause)};
    });
    const subjects=[...new Set(records.map(r=>r.subject).filter(Boolean))];
    // Match whole names and prefer "east dock" over the overlapping "dock".
    let remaining=' '+q+' ';
    const named=[];
    for(const subject of subjects.sort((a,b)=>b.length-a.length)){
      const phrase=' '+subject+' ';
      if(remaining.includes(phrase)){
        named.push(subject);
        remaining=remaining.replaceAll(phrase,' ');
      }
    }
    const current=records.find(r=>r.id===memory?.subject);
    if(compare && named.length<2){
      if(!named.length)return null;
      const last=records.filter(r=>r.subject===named[0]).at(-1);
      return {text:'For the '+named[0]+', your transmission said “'+last.note+'” Which other report should I compare it with?',memory:{topic:'knowledge',subject:last.id}};
    }
    const explicit=/\b(?:about|on|from|with|at|regarding) (?!that\b|this\b|those\b|them\b|it\b|either\b|both\b|the same\b)(?:the )?[a-z]+/.test(q);
    if(!named.length && explicit && (update||recall) && current){
      return {text:"I don't have a report from you on that subject. What did you hear?",memory};
    }
    if(!named.length && (explicit || !current || recall))return null;
    const focus=named.length?named:(memory.comparedReports||[current.subject]).filter(s=>subjects.includes(s));
    if(!focus.length)return null;
    const relevant=records.filter(r=>focus.includes(r.subject));
    const summaries=[...new Set(relevant.map(r=>r.subject))].map(s=>{
      const group=relevant.filter(r=>r.subject===s),first=group[0],last=group.at(-1);
      const attribution=last.source?'You said '+last.source+' reported ':'You reported ';
      if(group.length===1)return attribution+last.quote;
      return 'Earlier you reported '+first.quote+' '+attribution.replace(/^You /,'Then you ')+last.quote;
    });
    const lines=[];
    if(compare && focus.length===2)lines.push('You mentioned both.');
    lines.push(...summaries);
    if(update){
      if(relevant.length>focus.length)lines.push("That's the latest I have from you. I have no independent confirmation.");
      else lines.push("I haven't heard anything newer.");
    }
    return {text:lines.join(' '),memory:{topic:'knowledge',subject:relevant.at(-1).id,comparedReports:focus}};
  }
  function reportDetail(note,q){
    const eventWords=q.replace(/\b(?:due|set|supposed) to\b/g,'going to').replace(/\bshut(?:ting)? (?:down|(?:its|their|the) doors)\b/g,'close');
    const which=eventWords.match(/^(?:(?:wait|so|again) )*(?:(?:what|which (?:place|facility|site|one|ship|station))(?: exactly)? (?:is|was|were|will be|would be) (?:going to )?([a-z]+)|what(?:s| was| is) (?:going to|supposed to) ([a-z]+))(?: again| exactly)?$/);
    const timing=/^(?:when(?: exactly| was that| is that| did (?:it|that) happen| (?:is|was|will|would|did) (?:it|that|the .+) (?:be )?[a-z]+)?|(?:at )?what time(?: was that)?|did (?:i|they) (?:say|mention) when)$/.test(q);
    if(!which && !timing)return null;
    // Keep the report as supplied. Only extract from a single affirmative
    // clause. Quoting the original preserves negation, uncertainty and alternatives.
    const clause=reportClause(note);
    const parts=clause.match(/^((?:[a-z][\w’'-]*\s+){0,5}[a-z][\w’'-]*)\s+(?:is|was|are|were|will be|would be)\s+(?:going to )?([a-z]+)(?:\s+((?:at|on|in|by|after|before|this|next|last)\s+.+|tomorrow(?:\s+.+)?|today|tonight|yesterday))?$/i);
    const quoted='Your transmission said “'+note+'”';
    if(!parts || /\b(?:and|or|maybe|perhaps|if|not|never|said|heard)\b/i.test(clause)){
      const verb=which?.[1] || which?.[2];
      return !verb || clean(clause).split(' ').includes(verb)?quoted:null;
    }
    const [,subject,event,detail]=parts;
    const questionVerb=which?.[1]||which?.[2];
    const stem=v=>/^(?:clos(?:e|ing|ed)|shut(?:ting)?)$/i.test(v)?'close':v.toLowerCase().replace(/(?:ing|ed|e)$/,'');
    if(which && stem(questionVerb)!==stem(event))return null;
    if(which)return subject[0].toUpperCase()+subject.slice(1)+". That's what you reported.";
    const namedEvent=q.match(/^when (?:is|was|will|would|did) (the .+?) (?:be )?([a-z]+)$/);
    if(namedEvent && (clean(namedEvent[1])!==clean(subject) || stem(namedEvent[2])!==stem(event)))return null;
    if(!detail)return "You didn't give me a time for that, Captain.";
    if(/^(?:today|tonight|tomorrow|yesterday|(?:at|by|on|in|after|before|this|next|last) (?:\d|dawn|dusk|noon|midnight|sunrise|sunset|night|morning|shift|watch|week|month|day|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday))/i.test(detail))
      return 'You said “'+detail+'”, Captain.';
    return quoted;
  }
  function knowledge(ref,status,raw,context=followup(status,raw)) {
    const q=clean(raw), ship=status.target.entity, memory=status.contact.chat;
    const claims=Object.entries(status.contact.heardClaims||{});
    const activeNote=memory?.topic==='knowledge' && status.contact.heardClaims?.[memory.subject];
    if(!restricted.some(([,pattern])=>pattern.test(q)) && !reportLead.test(raw)){
      const comparison=reportComparison(q,claims,memory);
      if(comparison)return comparison;
    }
    if(typeof activeNote==='string'){
      const detail=reportDetail(activeNote,q);
      if(detail)return {text:detail,memory};
    }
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
    const facilityReport=/^(?:the |our |a |an )?(?:(?:east|west|north|south|main|orbital) )?(?:dock|docks|port|depot|refinery|station|shipyard) (?:is|are|was|were|will be|might be) (?:closed|closing|reopening|shutting down|under attack|out of supplies)\b/.test(q);
    const hearsay=(reportLead.test(raw) || facilityReport) && !raw.includes('?') && !/\b(?:buy|sell|offer|trade|pay)\b/.test(q);
    const evidence=memory?.topic==='knowledge' && /\b(?:no log|no proof|told me|just hearsay|besides me|apart from me|another source|anyone else|anybody else)\b/.test(q);
    const reportFacet=['source','belief','proof','noEvidence'].includes(context.facet);
    if(status.contact.deal && /^(?:will|would|can|could) you buy (?:it|that)$/.test(q))return null;
    const target=context.facet==='source' && !named ? namedSource(q,claims) : null;
    if(target && !target.id)return {text:"I don't have a source for that report. What did you hear?",memory:memory||{}};
    const resumed=context.topic==='report' && (context.resume||context.correction||reportFacet);
    const onReport=memory?.topic==='knowledge' && reportFacet && !context.topic && !/\b(?:your family|your ship(?! on)|your job|my debt|price|my cargo|my offer|my trade)\b/.test(q);
    if(!named&&!follow&&!recall&&!hearsay&&!evidence&&!resumed&&!onReport&&!target)return null;
    const id=named?.[0]==='crossing' ? 'crossing:'+q.match(named[1])[0] : named?.[0]||target?.id||(hearsay?'report:'+q:recall||resumed?claims.at(-1)?.[0]:memory?.subject);
    const knownRecord=ship.captainJournal?.generation===(ship.lifeGeneration||0) &&
      ship.captainJournal.entries.find(e=>e.kind==='hail' && e.who && /\bborg\b/i.test(e.who));
    const note=status.contact.heardClaims?.[id];
    const assertion=named && !raw.includes('?') && /^(?:i (?:heard|saw|was told)|someone told me|the borg (?:attacked|destroyed)|borg attacked)/.test(q);
    const memoryOut={topic:'knowledge',subject:id};
    if(assertion||hearsay)return {text:"I'll remember that you told me. Do you have a ship's log for it?",heardClaim:{id,text:raw},memory:memoryOut};
    if(!note && (resumed||onReport) && reportFacet)return {text:"Which report do you mean? I don't have one from you on that subject.",memory:memoryOut};
    if(note && reportFacet){
      const answers={
        source:'You brought it to me, Captain. Your transmission said “'+note+'”',
        belief:"I'd take it seriously enough to check. Yours is the only report I have, so I wouldn't change course on it yet.",
        proof:(/\b(?:sensor (?:trace|reading)|(?:sensors?|scans?) (?:back|bear))\b/.test(q)?"I have no sensor reading that confirms it. ":"")+"A dated sensor log with a location, or a second ship that saw it firsthand. Another copy of the same story wouldn't settle it.",
        noEvidence:"Understood. I'll keep it down as something you heard. I don't have a second source."
      };
      return {text:answers[context.facet],memory:memoryOut};
    }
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
  window.nativeCaptainPerspectives=Object.freeze({acts:acts.map(([id])=>id),classify,currentQuestion,followup,threadUpdate,contextualQuestion,historyFollowup,definitionReply,knowledge,account,personalLines,conversationalReply});
})();
