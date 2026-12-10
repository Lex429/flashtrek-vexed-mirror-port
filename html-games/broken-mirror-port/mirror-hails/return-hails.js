// Install after captain-conversation.js. Unhandled input continues down the existing path.
(() => {
  const original=window.nativeCaptainConversation;
  const voices=window.nativeCaptainVoices;
  const leads={
  "earth-roadster": [
    "Lost transport near {p}. A Ferengi collector had an old Earth car in the hold.",
    "A collector lost a whole transport over one car. Last position was {p}."
  ],
  "earth-vanguard-1": [
    "Raiders ditched a little metal sphere at {p}. Look for bent antennas.",
    "Try {p}. The stolen lot included a satellite with its antennas bent."
  ],
  "earth-voyager": [
    "Try the abandoned survey site at {p}. The probe had a gold record on it.",
    "A survey crew left a probe near {p}. If it has the record from Earth, you've got the right one."
  ],
  "earth-lageos-1": [
    "A confiscated shipment went overboard near {p}. One piece was a ball covered in mirrors.",
    "Look near {p} for the reflective sphere. It was in a shipment somebody jettisoned."
  ],
  "earth-pioneer-10": [
    "A survey tender went missing near {p}. They had the Earth probe with the engraved greeting.",
    "The trail ends at {p}. A tender had picked up a probe with a greeting engraved on it."
  ],
  "earth-pioneer-11": [
    "The courier never made the delivery. Try {p} for the probe and its broken cargo frame.",
    "Look near {p}. There should still be a dish and booms on that probe."
  ],
  "earth-snoopy": [
    "An exhibit shipment went missing near {p}. It had a little lunar craft aboard.",
    "Try {p}. The missing shipment carried a piece of Earth's old Moon program."
  ],
  "earth-phoenix": [
    "The missing convoy was carrying a First Contact exhibit. Last position, {p}.",
    "There's a warp prototype from the First Contact exhibit missing near {p}."
  ],
  "earth-les-1": [
    "A freighter lost that satellite in a Badlands storm. Check {p}.",
    "Try {p}. The freighter got caught in a storm with an old communications satellite aboard."
  ],
  "earth-botany-bay": [
    "A salvage tow failed near {p}. They may have been towing an Earth sleeper ship.",
    "Try {p}. There’s a report of a sleeper ship coming loose from a tow there."
  ],
  "earth-ares-iv": [
    "A command module turned up near {p} after a graviton disturbance. Might be the Mars one.",
    "Try {p}. The damaged records tie that module to an early Mars flight."
  ],
  "earth-nx-alpha": [
    "Someone lost a collection of prototypes near the old fuel stop at {p}. The warp test ship was a reconstruction.",
    "A reconstructed warp test ship went missing near {p}. The old fuel stop was its last stop."
  ],
  "earth-friendship-1": [
    "Look near the quarantine anchorage at {p}. A survey ship there carried the Earth probe.",
    "Try {p}. They abandoned the ship that had the goodwill probe aboard."
  ],
  "earth-conestoga": [
    "The cargo frame broke near {p}. The reconstructed colony ship should still be drifting there.",
    "I'd try {p}. The lost convoy's cargo included a reconstructed colony ship."
  ],
  "earth-kataan-probe": [
    "Try the dead relay near {p}. An antiquities shipment with a memory probe went missing there.",
    "Last lead I heard was {p}, near a dead relay. Dealers had a probe from a lost civilization aboard."
  ],
  "earth-nomad": [
    "A smuggler left a probe casing near {p}. Empty, as far as anyone knows.",
    "Try {p}. You're looking for the shell of the probe. The machinery was gone."
  ],
  "crossover-delorean": [
    "A traffic buoy near {p} clocked a silver car at 88 miles an hour.",
    "Try {p}. Look up the traffic citation for the silver car doing 88."
  ],
  "crossover-ecto-1": [
    "The relay near {p} keeps picking up a siren. Look for four blue lights.",
    "Four blue roof lights near {p}. There's an old Earth siren on the relay there, too."
  ],
  "crossover-iron-giant-head": [
    "A scrap tug spotted a piece of iron near {p}. One eye was still lit.",
    "Try {p}. The tug crew swears the scrap they found had one eye looking back at them."
  ],
  "crossover-visitor-saucer": [
    "A survey camera near {p} caught a dark disc with a green dome.",
    "Try {p}. The pictures show lights around the rim and a little green dome."
  ],
  "crossover-dead-kenny": [
    "Lost property near {p}. Orange coat, brown mittens. The coat isn't empty.",
    "Check the recovery picture at {p}. You can see the orange parka and both mittens."
  ],
  "crossover-planet-express": [
    "Look at the parcel locker's last picture near {p}. Green hull, red stripe.",
    "Try {p}. A parcel locker’s camera caught the delivery ship there."
  ],
  "crossover-r2-upper": [
    "A listening buoy near {p} picks up the same three notes. There's a silver dome on camera.",
    "Look near {p} for a silver dome with a red light. The buoy there keeps playing three notes."
  ],
  "crossover-r2-lower": [
    "Try the salvage cradle at {p}. The camera shows three feet and a spark between them.",
    "Check {p}. What the camera took for a welder looks like three empty footplates."
  ],
  "earth-pearl-earring": [
    "A gallery lost a crate near {p}. A pilot saw a rectangle turning in the light.",
    "I'd look near {p}. The pilot saw a flash of gold each time the missing picture turned."
  ]
};
  window.nativeCaptainVoices=Object.freeze({...voices,clue(ref,id,originalClue,landmark){
    if(!leads[id]||!landmark)return voices.clue(ref,id,originalClue,landmark);
    const place=landmark.name+' in '+landmark.system;
    return leads[id][voices.profile(ref)%2].replace('{p}',()=>place);
  }});
  const clean = text => String(text ?? '').normalize('NFKD').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const wordsIn = (q,alias) => (' '+q+' ').includes(' '+clean(alias)+' ');
  const subject = (q, rows) => rows.find(row => row[1].split('|').some(x=>wordsIn(q,x)));
  const {relics,history} = window.hailResearch;
  function handle(s,ref,st,raw) {
    const q=clean(raw), m=st.contact.chat || {}, ship=st.target.entity;
    const say=(text,memory)=>({text,memory:memory || m});
    const journals=ship.captainJournal?.generation===(ship.lifeGeneration||0)?ship.captainJournal.entries:[];
    const api=window.nativeShipComms;
    const peace=api.ceasefireFor(s,ship,ref.category);
    if (/^(are we square|we still good|is the ceasefire still on|we still have a truce|we okay after that|you still holding fire)$/.test(q)) {
      return say(peace?'Our ceasefire stands, Captain.':st.fighting?"We're still fighting. Are you asking for a ceasefire?" :st.hostile?"Square? I wouldn't go that far.":"We're at peace. What did you need?",{topic:'peaceTalk'});
    }
    if (m.topic==='peaceTalk' && /still (mad|angry|upset)|meant you|personally/.test(q)) {
      const personal=journals.some(e=>e.player&&['hit','threaten','apologize'].includes(e.kind));
      return say(personal?"I remember. Leave it there.":"You and me? We're fine.");
    }
    if (m.topic==='peaceTalk' && !st.fighting && /sorry|apolog|owe you that/.test(q)) return say("I appreciate it.");
    if (st.fighting || st.hostile || st.threatened) return null;
    const job=ship.task?.status==='active'&&ship.task.kind==='freight'?ship.task:null;
    if(job && /(?:taking|heading|headed|delivery|pickup|pick up|drop off|loaded|unload|other way)|^heading$/.test(q)){
      const place=stop=>stop&&(window.nativeSystemCatalog?.bodies(stop.system).find(x=>x.id===stop.port)?.name||window.nativeSystemCatalog?.name(stop.system));
      const from=place(job.origin),to=place(job.destination);
      if(from && to && from!==to){
        if(wordsIn(q,from)&&/taking|heading|headed|delivery|drop off|unload/.test(q))return say('Other way around. We loaded at '+from+'. The delivery is for '+to+'.',{topic:'route'});
        if(wordsIn(q,to)&&/pickup|pick up|loaded/.test(q))return say(to+' is the delivery. We loaded at '+from+'.',{topic:'route'});
      }
      if(to && /^(?:heading|heading where|where are you (?:headed|heading)|wheres the drop off)$/.test(q)){
        const system=window.nativeSystemCatalog.name(job.destination.system);
        return say(to+(to===system?'':', in '+system)+'.',{topic:'route'});
      }
    }
    if(s.system===1&&/there is no earth system|we are in sol|were in sol|isnt this sol|thats sol/.test(q))return say("Right. Earth’s the planet. We're in Sol.",{topic:'place',id:1});
    const sellerKey='ship:'+ref.category+':'+ref.id+':'+(ref.generation||0);
    const maps=()=>(window.nativeMineralCharts?.receipts(s)||[]).filter(x=>x.seller===sellerKey);
    const mapName=r=>(window.nativeRegionalMinerals.ores[r.type]?.name||r.type)+' chart';
    if (/\b(map|chart)\b/.test(q) && /you sold|sold me|selling me|did you sell|bought (?:off|from) you|was it you|did i buy|you the one|was that you|got (?:rich|lucky)|owe you|remember|wrong ship/.test(q)) {
      const named=Object.entries(window.nativeRegionalMinerals.ores).find(([,ore])=>wordsIn(q,ore.name));
      const rows=maps().filter(r=>!named||named[0]===r.type),r=rows.at(-1);
      if(!r)return say("I don’t remember selling you one. Could've been another ship.",{topic:'chartOther'});
      const name=mapName(r);
      if(/which system|what system|where did|where was/.test(q))return say("That one covered "+window.nativeSystemCatalog.name(r.system)+'.',{topic:'chartSale',id:r.id});
      const text=rows.length>1&&!named
        ? 'I sold you a few. Last one was the '+name+'.'
        : 'The '+name+'? You paid me '+r.paid+' bars.';
      return say(text,{topic:'chartSale',id:r.id});
    }
    if (m.topic==='chartSale' || m.topic==='chartOther') {
      const r=m.topic==='chartSale'&&maps().find(x=>x.id===m.id);
      if(r && m.beat==='askedReturn' && /^(?:about |maybe |around )?[0-9][0-9 ]*(?: (?:bars|latinum))?$|i (?:made|got|cleared|pulled in)|paid for my|enough (?:to|for)|rather not say|lost money|lost my shirt/.test(q)){
        const reply=/rather not/.test(q)?'Fair enough.':/lost money|lost my shirt/.test(q)?"Ah, hell. Sorry to hear it.":/ship|freighter|shuttle/.test(q)?"Enough for a ship? What did you buy?":"I always wonder how those turn out. Glad you came back.";
        return say(reply,{topic:'chartSale',id:r.id});
      }
      if (/did (?:i|you) (?:make|get)|know (?:how much|what i made)|what was my profit|what i made|what i pulled in/.test(q))return say(r?"What did you get for it?":"You'd have to ask whoever bought your haul.",r?{topic:'chartSale',id:r.id,beat:'askedReturn'}:m);
      if (/how much|did i pay|paid|price|what did (?:i|it) cost|was it \d+|\d+ bars|what did you charge|thought (?:i|it)|gave you|charged me|hundred|thousand|^\d+$/.test(q)){
        if(!r)return say("I don't know what they charged you.");
        return say(/thought|gave you|charged me|hundred|thousand/.test(q)?'It was '+r.paid+" for the whole chart.":r.paid+' bars.');
      }
      const namedPlace=window.VexedMirrorWorld.systems.find(x=>wordsIn(q,x.name));
      if(r && namedPlace && /one for|that for|this for|covered|took me|sent me|was it|you mean/.test(q)){
        const correct=window.nativeSystemCatalog.name(r.system);
        return say(namedPlace.id===r.system?'Yeah, '+correct+'.':"That was the chart for "+correct+'.');
      }
      if (/where|which system|what system|whereabouts/.test(q))return say(r?'It covered '+window.nativeSystemCatalog.name(r.system)+'.':"I don't know where that chart takes you.");
      if (/who (sold|was)|which ship/.test(q)&&!r)return say("I didn't see who sold it to you.");
      if (/thank|appreciate|just wanted/.test(q))return say(r?'You’re welcome, Captain. Glad the old chart earned its keep.':"Good luck finding them.",{topic:'social'});
    }
    if (/\b(trade|traded|deal|cargo|sold|bought)\b/.test(q) && /last time|remember|what did|was it you|we did business|other day|last deal/.test(q)) {
      const direction=/i sold|you bought|sell you/.test(q)?'bought':/i bought|you sold|sell me/.test(q)?'sold':null;
      const r=journals.find(e=>e.kind==='trade'&&e.player&&(!direction||e.verb===direction)&&e.lot);
      if(r){
        const lot=r.lot.replace(/^(\d+) t /,(_,qty)=>qty+(qty==='1'?' ton of ':' tons of '));
        return say((r.verb==='bought'?'You sold me ':'You bought ')+lot+(r.verb==='bought'?'':' from me')+' for '+r.bars+' bars.',{topic:'cargoDeal',id:r.id});
      }
    }
    if(m.topic==='cargoDeal') {
      const r=journals.find(e=>e.id===m.id&&e.kind==='trade'&&e.player);
      if(r && /total|each|per ton|a ton|how much|whole lot/.test(q))return say(r.bars+' bars for the whole lot.');
      if(r && /where|which port|which system/.test(q))return say('We were in '+window.nativeSystemCatalog.name(r.system)+'.');
      if(r && /who paid|other way|bought from|sold to|you paid me|i paid you/.test(q))return say(r.verb==='bought'?"I paid you. I took the cargo.":"You paid me. You took the cargo.");
    }
    if (/what load|which load|what was spoken for|what cargo was that/.test(q)) {
      const h=ship.cargo, name=h&&window.nativeSolEconomy.goods[h.good];
      if(name && h.tons>0)return say(h.tons+(h.tons===1?' ton of ':' tons of ')+name+'.'+(job?" It's spoken for.":''),{topic:'loadNow'});
    }
    if (m.topic==='loadNow' && /sell|available|spare|buy|spoken for/.test(q)) return original.answer(s,ref,st,'can I buy some');
    if (/^(?:hows she holding up|how is she holding up|hows the hull|remember my drones|did my drones help|did i fix you|were those my repair drones)$/.test(q)) {
      const helped=journals.find(e=>e.kind==='help'&&e.player);
      return say(helped?"Your drones patched our hull. Yeah, I remember.":"I don’t remember your drones working on us.",{topic:'repairVisit',helped:!!helped});
    }
    if(m.topic==='repairVisit' && /how much|how bad|what shape|how is|hull now/.test(q))return say('Hull’s at '+Number(ship.hull).toLocaleString('en-US',{maximumFractionDigits:1})+' now.');
    if(m.topic==='repairVisit' && /where|which system|which port/.test(q)){
      const e=journals.find(x=>x.kind==='help'&&x.player);
      return say(e?'We were in '+window.nativeSystemCatalog.name(e.system)+'.':"I couldn’t put a place to it.");
    }
    if (m.topic==='loadNow' && /where|headed|delivery|drop off/.test(q))return original.answer(s,ref,st,'next stop');
    const correction=q.match(/(?:i meant|i mean|instead i meant|rather the|but the|actually the) (.+)$/);
    const artifact=(correction&&subject(correction[1],relics))||subject(q,relics), oldRelic=relics.find(r=>r[0]===m.id);
    const oldStory=history.find(r=>r[0]===m.id);
    if(m.topic==='rumor'&&!artifact&&!/found it|your tip paid off|beamed it aboard/.test(q))return null;
    if(m.topic==='opinion'&&q.startsWith('what about '))return null;
    const recoveredName=artifact || oldRelic;
    if (recoveredName && /found it|i found|got it aboard|beamed it aboard|your tip paid off/.test(q)){
      const id=recoveredName[0], hasItem=(s.collectables||[]).some(x=>x.id===id);
      const clue=window.nativeCollectables?.clues(s,id);
      const lastLocation=clue?.reference && "Last I heard it was near "+clue.reference.name+' in '+clue.reference.system+'.';
      const theirTip=m.id===id&&(m.hasLead||m.topic==='rumor')||!!lastLocation&&api.chatHistory(s,ref).some(t=>(t.text===lastLocation||t.text==='Last report put it near '+clue.reference.name+' in '+clue.reference.system+'.'));
      if(!hasItem)return say("Did you get it aboard?",{topic:'reportedFind',id});
      return say(theirTip?"You found it? I wondered if it'd still be there.":"Glad you found it.",{topic:'reportedFind',id,hadLead:!!theirTip});
    }
    if(m.topic==='reportedFind' && /was it you|were you the one|your tip|who gave|you sent me/.test(q))return say(m.hadLead?"Yeah, I gave you that tip. You found it?":"I don't remember giving you that tip.");
    if (/pizza planet|pizza truck/.test(q))return say("I've got no lead on a Pizza Planet truck.",{topic:'unlistedTruck'});
    if (m.topic==='unlistedTruck' && /where|lead|coordinates|sure/.test(q) && !artifact)return say("I haven't got a location for you.");
    if(oldRelic && m.topic==='relicTalk' && oldRelic[0].startsWith('crossover-r2-') && /separately|both at once|together|other half first/.test(q))return say("They're separate pieces. Pick up whichever you find first.");
    const lookup=artifact || (['relicTalk','rumor'].includes(m.topic)?oldRelic:null);
    if (lookup && (artifact || clean(lookup[3])===q || /original|where|which system|landmark|whereabouts|you see|yourself|firsthand|who saw|what else|tell me more|how do|what kind|what happened|^(did|why|so|is it|what |the one|how |who |are |does |do |please)/.test(q))) {
      const [id,,identity,question,detail]=lookup, cat=window.nativeCollectables, item=cat?.get(id);
      if(!item)return null;
      const next={topic:'relicTalk',id};
      if (clean(question)===q || /tell me more|what else do you know|how do you recognize|what gives it away/.test(q))return say(detail,{...next,...(m.id===id&&m.hasLead?{hasLead:true}:{})});
      if (/firsthand|yourself|you see|who saw/.test(q))return say("No. I haven’t seen it.",{...next,...(m.id===id&&m.hasLead?{hasLead:true}:{})});
      if (/where|location|coordinates|lead on|any leads|what system|which system|landmark|what port|narrow it down|whereabouts/.test(q)) {
        const gate=cat.clues(s,id), owned=new Set((s.collectables||[]).map(x=>x.id));
        const eligible=cat.catalog.filter(x=>!owned.has(x.id)&&cat.clues(s,x.id)?.available);
        const first=eligible.length?eligible[window.nativeShipHailDialogue.wantedFreight(ref,eligible)]:null;
        // A named query cannot turn a locked or unrelated generic lead into a sighting.
        const held=first?.id===id || m.id===id&&(m.topic==='rumor'||m.topic==='relicTalk'&&m.hasLead);
        if(owned.has(id)||!gate?.available||!held)return say("I know the one. I don't know where it is.",next);
        return say("Last I heard it was near "+gate.reference.name+' in '+gate.reference.system+'.',{...next,hasLead:true});
      }
      if(artifact)return say(identity,{...next,...(m.id===id&&(m.hasLead||m.topic==='rumor')?{hasLead:true}:{})});
    }
    const topic=subject(q,history);
    if(oldStory && m.topic==='oldChart'&&(q===clean(oldStory[3])||/what else|tell me more|how come|what happened (?:after|next)|any more to that/.test(q)))return say(oldStory[4]);
    if(m.topic==='oldChart'&&m.beat==='askedBorg'&&/guess|just wondered|i don.t know|i dont|no idea|shape|looked like/.test(q))return say("I've wondered whose they were too.",{topic:'oldChart',id:m.id});
    if(oldStory && m.topic==='oldChart' && oldStory[0]==='Vex' && /borg|who (?:did|built|owned|those)|belong|whose (?:ships|wrecks)/.test(q))return say(/borg/.test(q)?"Why Borg?":"Just broken hulls in orbit, according to the survey. Nobody identified them.",{topic:'oldChart',id:m.id,beat:/borg/.test(q)?'askedBorg':null});
    if (topic && /what happened|tell me about|know (?:anything )?about|story (?:with|behind)|what about|ever heard|heard of|history|what was/.test(q))return say(topic[2],{topic:'oldChart',id:topic[0]});
    if (m.topic==='oldChart' && /did you see|were you there|firsthand|yourself/.test(q))return say("I read the old survey. I wasn’t there.");
    if(/^(got it|fair enough|good to know|that answers it)$/.test(q))return say("All right.",{topic:'social'});
    if(/^(i had (?:that|it) backwards|that clears it up)$/.test(q))return say("Easy mistake.",{topic:'social'});
    if(/^(ill let you go|see you around|catch you later)$/.test(q))return say("See you around.",{topic:'social'});
    if(/^(got it|fair enough|that answers it|good to know|that clears it up|i had that backwards|i had it backwards|all right thanks|thanks for clearing that up|thats all i needed|just wanted to say thanks|thanks for your time|take care|see you around|safe trip|catch you later|ill let you go)[ .!]*$/.test(q))return say(/safe trip|take care|later|see you|let you go/.test(q)?"You too.":"Anytime.",{topic:'social'});
    return null;
  }
  window.nativeCaptainConversation=Object.freeze({...original,answer(s,ref,st,text,hint){
    return handle(s,ref,st,text) || original.answer(s,ref,st,text,hint);
  }});
})();
