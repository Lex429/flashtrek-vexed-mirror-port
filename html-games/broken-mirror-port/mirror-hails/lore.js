/* Deterministic answers. The communications API owns persistence and action settlement. */
(()=>{
  'use strict';
  const previous=window.nativeCaptainConversation;
  const norm=text=>String(text??'').normalize('NFKD').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const whole=(q,w)=>(' '+q+' ').includes(' '+w+' ');
  const cards=new Map(), alias=[];
  for(const c of window.mirrorLoreData.cards){
    const compiled={...c,beats:c.beats.map(([pattern,text])=>[new RegExp(pattern),text])};
    cards.set(c.id,compiled);
    for(const word of c.aliases)alias.push([norm(word),c.id]);
  }
  alias.sort((a,b)=>b[0].length-a[0].length);
  const worlds=window.mirrorLoreData.worlds;
  const worldNames=worlds.map(w=>[norm(w.name),w]).sort((a,b)=>b[0].length-a[0].length);
  const worldQuestions=new Map(worlds.flatMap(w=>w.qs.map((q,i)=>[norm(q),[w,i]])));
  const explicitInterest=/^(?:what do |what does |how do |how does ).*(?:feel about|think (?:of|about))|do you (?:hate|like|trust)|you backed out|who are your enemies|who are you fighting/;
  const witness=/firsthand|personally (?:see|visit)|were you (?:there|aboard|with)|did you (?:actually )?(?:go|visit|see|witness)|have you (?:ever )?been|did you make (?:it|that trip)|you yourself|with your own eyes|you went|you were there/;
  const next=/^(?:ok |okay |but |well |and |so |then |hang on |wait |no |really |just |please )*(?:what|why|how|when|where|was|were|who|which|did|do|does|would|could|can|are|is|has|have|any|tell|explain|go on|say more|source|you|me|the|proof|firsthand|got a|give|whose|that|i mean|i meant|i heard|i thought|someone|somebody|he |she |they |same|honestly|just a guess|nobody)/;
  const closing=/^(?:thanks|thank you|thank you captain|got it|fair enough|good to know|safe trip|take care|bye|ill let you go|next time then|see you around|catch you later|thats all i needed|that answers it|thanks for clearing that up)$/;
  const genericDetail=/^(?:(?:and|well|but|so|then) )?(?:why|how come|go on|say more|tell me more|what else|then what|and then|what happened next|what happened after that|how so|really)$/;
  const personalAction=/you attacked me|did you (?:attack|shoot)|who fired|did i steal|\bi (?:stole|took|bought|sold)|you sold me|(?:chart|map).*sold|what did i (?:take|do)|ceasefire|truce|we good|are we square|repair (?:my|your)|fix (?:my|your)|help (?:me|us)|surrender|i apologize|our deal|your cargo|your hold|give me your|i will take it/;
  const clueAction=/coordinates|where.*(?:relic|collectible|satellite|probe|painting|earring|r2|truck)|your tip|found it|beamed it aboard|last report put|my collection/;
  const lorePolitics={ '6|Harman':'harman','6|Kardon':'kardon','6|7':'warbird','12|2':'pollen','14|6':'wrecks'};
  const specialized={
    '7|scout':"They gave him half before he left. Should’ve waited for him to get back.",
    '6|scout':"We paid for a scout. Nobody ever got a report from him.",
    '14|vex':"Vex. No ships returned. Wreckage unconfirmed.",
    '2|vex':"Name one ship that came home. Just one.",
    '6|vex':"Everyone asks Romulus about Vex. Nobody came home to tell us either.",
    '7|vex':"I've heard about the wrecks. You couldn't pay me to take a charter there.",
    '4|vex':"Name of a ship that got out? I don’t know one.",
    '1|vex':"People talk about hulls in orbit. Nobody came back.",
    '6|harman':"We used to be in touch with Harman. That was before it froze.",
    '13|blender':"Earth broke our fleet. The survivors got to Blender. Earth didn't see us rebuilding.",
    '1|blender':"We smashed their fleet. Took us a while to find out some had got away to Blender.",
    '8|designer':"We drew up plans. Dyson’s people already lived inside theirs.",
    '4|bajorhole':"Through the natural hole? Dyson, if you go in from Bajora.",
    '15|haven':"Coming from Kardon? Look for X-8.",
    '9|badlands':"Set your arrival at the edge. Nothing inside but plasma.",
    '4|badlands':"No port out there. You'll come out of warp at the edge.",
    '3|badlands':"You'll drop out at the perimeter. Watch the currents once you're inside.",
    '14|badlands':"Starless region. Plasma currents. Warp arrival at perimeter.",
    '10|paso':"Earth worked our people in those mines until nothing could live on Paso. X-Base is still in orbit.",
    '2|museum':"The skulls in that museum were Klingon. Earth put them on display.",
    '6|warbird':"Ferengi traders claimed they saw huge ships in our space. Ask them.",
    '14|wrecks':"Wreckage reported. Ownership unknown.",
    '8|dyson':"Dyson’s people built that one. Our yards drew up plans for one of our own."
  };
  function wantsGovernment(q){
    const match=q.match(/^what about (?:the )?(.+)$/);
    return match&&window.VexedMirrorWorld.governments.some(g=>norm(g.name)===match[1]||norm(g.name).split(' ')[0]===match[1]);
  }
  function tie(q,prior){
    if(/\bworfs?\b/.test(q))return 'worf';
    if(/maquis|janeway|caretaker/.test(q))return 'badtrek';
    if(/(?:fee|advance|paid|commission|contract|hir(?:e|ed)|scout).*(vex|romulan)|(?:vex|romulan).*(hire|paid|scout|advance|money)/.test(q))return 'scout';
    if(/(?:captain|man|trader).*came from harmon|harmon.*warning/.test(q))return 'demon';
    if(/stone.*slab|rows of flat stones/.test(q))return 'stones';
    if(/demons?|harmon.*(?:captain|survivor)/.test(q))return 'demon';
    if(/(?:ally|allied|allies).*(?:kardon)|kardon.*(?:ally|allies)/.test(q))return 'sector';
    if(/(?:huge|enormous|massive|giant|large|big).*romulan.*(?:ship|fleet)|romulan.*(?:huge|enormous|massive).*ship/.test(q))return 'warbird';
    if(/(?:wreck|hull).*(?:vex)|vex.*(?:wreck|hull)/.test(q))return 'wrecks';
    if(/(?:dyson|sphere).*andorian|andorian.*(?:dyson|sphere)/.test(q))return 'designer';
    if(/dyson.*vex|vex.*dyson/.test(q))return 'gate';
    if(/(?:disease|sick).*(?:artifact|relic)|(?:artifact|relic).*(?:sick|disease)/.test(q))return 'disease';
    if(/(?:force ?field|shielded).*(?:relic|artifact)|(?:relic|artifact).*(?:force ?field)/.test(q))return 'field';
    if(/klingon.*(?:skulls|museum)|museum.*(?:earth|skull)/.test(q))return 'museum';
    if(/what.* (?:fleet|ships).*(?:come|came) from/.test(q)&&prior==='blender')return 'blender';
    return null;
  }
  const clarification=/^(?:(?:but|and|so|no|wait|hang on) )?(?:who|which|was|did|are|what|you mean|i mean|i meant|then|who|how)/;
  // These event summaries come from the game's system dossiers. An orbit or
  // present-day visit is never evidence of having seen an historical incident.
  const sectorAccounts={
    53:["The Halkan council refused the Empire access to its dilithium. They wouldn’t let anyone use it to wage war.","Their refusal covered the deposits on their homeworld. The public mining fields are out among the uninhabited asteroids."],
    54:["The Tholians held the captured Defiant at a facility among Vintaak’s moons.","The ringed giant helped shelter the facility."],
    55:["The imperial shipyards operated at Epsilon Indi.","I have the location of the yards. I don’t have a casualty list."],
    56:["The Charon bombarded the resistance headquarters at Harlak.","Our charts identify the headquarters. I don’t have a roll of survivors."],
    58:["Kirk had five thousand colonists executed on Vega IX.","Five thousand is the number in the account. I don’t have their names."],
    59:["Kirk destroyed the Gorlan rebels’ home planet.","Gorlan Station is a separate place. The account names the planet."],
    61:["Lorca recruited allies on Priors World before he crossed universes.","I don’t have the names of the people he recruited."],
    68:["Georgiou claimed she wiped out Mintaka III.","That’s Georgiou’s account. I have no independent count of the dead."],
    70:["Georgiou claimed she exterminated the Talosians and their singing plants.","That account comes from Georgiou. Nobody on this ship witnessed it."],
    76:["Bareil told an escape story about Ventar, then admitted he’d exaggerated it.","I wouldn’t swear to the details of that escape."],
    83:["I can place Archer’s Planet in the Gamma Trianguli sector. I don’t have a verified account of what happened on its surface.","Archer IV is a different world, in the 61 Ursae Majoris system. Our chart keeps the two separate."],
    82:["Archer IV is charted at 61 Ursae Majoris. Archer’s Planet is a separate entry.","The similar names are easy to mix up. I don’t have a battle report for Archer IV."]
  };
  const sectorNames=(window.VexedMirrorWorld?.systems||[]).filter(w=>w.id>=53&&w.id!==73)
    .map(w=>[norm(w.name),w]).sort((a,b)=>b[0].length-a[0].length);
  const klingonHome=window.VexedMirrorWorld?.systems.find(w=>w.name==='Qonos')?.id;
  function localHistory(s,ship,q,memory){
    const follow=memory.topic==='sectorHistory';
    const gov=Number(ship.ownerGovernmentId);
    const historyReply=(text,system,beat)=>({text,memory:{topic:'sectorHistory',system,beat}});
    const klingonChains=/\b(?:klingons?|cleons?)\b/.test(q)&&/enslav|slav(?:e|ery)|in chains/.test(q)&&/humans?|earth|terran/.test(q);
    const orionAnnex=/\borions?\b/.test(q)&&/annex|enslav|slave trade/.test(q)&&/humans?|earth|terran/.test(q)&&q!=='why did earth annex orion';
    const source=witness.test(q)||/how do you know|who told|where did you hear|your source|prove it|just hearsay|hear that from/.test(q);
    const political=memory.topic==='sectorHistory'&&[2,klingonHome].includes(memory.system)||memory.id==='world:2';
    const viewpoint=/what.*(?:think|feel)|how.*feel|your (?:view|take|opinion)|how.*your (?:crew|people)/.test(q);
    if(klingonChains||orionAnnex||political&&(viewpoint||memory.topic==='sectorHistory'&&(source||genericDetail.test(q)||/when|fired first/.test(q)))){
      const klingon=klingonChains||!orionAnnex&&memory.system===klingonHome,id=klingon?klingonHome:2;
      if(!klingonChains&&!orionAnnex&&source)
        return historyReply('I got that from '+(klingon&&gov===2||!klingon&&gov===45?'the history my people keep':'the old sector records')+'. I didn’t witness the enslavement myself.',id,'source');
      if(!klingonChains&&!orionAnnex&&viewpoint)return historyReply(klingon?
        (gov===2?'Earth sent our warriors to fight its wars in chains. You can see why our people built their own fleet.':'Our records call them Earth’s soldiers. Those people had no choice about serving.'):
        (gov===45?'Our people kept Earth’s offices running and still weren’t free. That’s what annexation meant to us.':gov===7?'Earth took control of a trade that already existed. It was profitable for the people holding the chains.':'Calling it annexation leaves out what happened to the Orions. Earth kept people in bondage.'),id,'view');
      if(!klingonChains&&!orionAnnex)return historyReply(klingon?'Earth’s government fell in 2252. The Klingons built their fleet in secret and attacked in 2357.':'Enslaved Orions ran most of Earth’s administration. The Empire depended on the very people it owned.',id,'detail');
      return historyReply(klingon?(gov===2?'Earth enslaved our people and made our warriors serve in its military.':'The Earth Empire enslaved the Klingons and used them as soldiers.'):'Earth annexed Orion to take control of its existing slave trade.',id,'open');
    }
    const historical=/\b(?:what happened|history|account of|story (?:of|behind|with)|tell me about|what do you know|what happened to|what became|who (?:attacked|enslaved)|why did)\b/.test(q);
    let id;
    if(historical||source||follow){
      if(/\bhalkans?\b/.test(q))id=53;
      else if(/\barcher (?:iv|4|four)\b/.test(q))id=82;
      else if(/\barchers? planet\b/.test(q))id=83;
      else id=sectorNames.find(([word])=>whole(q,word))?.[1].id;
      if(id==null&&historical&&/^(?:what happened here|tell me the history of this system)$/.test(q)&&ship.system>=53&&ship.system!==73)id=ship.system;
    }
    const named=!!id;
    const bothered = /^(?:does (?:it|that) (?:ever )?(?:bother|trouble|upset) you|does that weigh on you)\b/.test(q);
    if(!id&&!follow)return null;
    if(!id&&(!source&&!bothered&&!/^(?:why|why is that|how come|what else|tell me more|go on|and then|what happened (?:next|there)|when|when was (?:that|it)|who survived|what about the survivors|what do you think|how do you feel about (?:it|that)|what did you see|what do you remember|what do you know about the people there|have you been there|were you there yourself|is there proof|do you have names|is that (?:true|confirmed))\b/.test(q)))return null;
    if(id&&!historical&&!source&&!follow)return null;
    id||=memory.system;
    const sys=window.VexedMirrorWorld.systems.find(w=>w.id===id);
    if(!sys)return null;
    const lines=sectorAccounts[id];
    const reply=(text,beat)=>({text,memory:{topic:'sectorHistory',system:id,beat}});
    if(source||/what did you see|what do you remember/.test(q)){
      const journal=ship.captainJournal;
      const visit=journal?.generation===(ship.lifeGeneration||0)&&journal.entries?.find(e=>e.system===id&&e.line);
      return reply(visit?'From our own log at '+sys.name+': '+visit.line+' That’s a separate event. I didn’t witness the old history.':
        lines?'I got that from the sector records. I wasn’t there to see it myself.':'I can verify the chart entry. I have no eyewitness report of an incident there.','source');
    }
    if(/when|survivors?|how many died|who died|names|massacre|was .*destroyed|who (?:fired|attacked)/.test(q)&&(!lines||id===53||id===83))
      return reply('I don’t have a record that establishes that at '+sys.name+'.','limit');
    if(follow&&memory.system===id&&bothered&&id===53)
      return reply("It does. Imagine having to ask what someone might do with your crystals while their warship waits overhead.",'view');
    if(follow&&memory.system===id&&/think|feel|your view/.test(q))
      return reply(id===53?({1:'The Empire wanted fuel. The council understood exactly what those ships would do with it.',2:'They stood by their word with an imperial ship overhead. That took courage.',7:'No price would buy those crystals. Their council had already decided.'}[gov]||'They knew what their dilithium could power. I understand why they held out.'):'I’d want the original logs before I laid blame.','view');
    if(!lines)return reply('I have '+sys.name+' on the chart. My records don’t tell me what happened there.','limit');
    if(id===53&&follow&&memory.system===id&&/^(?:why|how come)\b/.test(q))return reply('They believed giving up the crystals would make them responsible for the violence those ships could carry out.','reason');
    if(follow&&memory.system===id&&!named)
      return reply(memory.beat==='detail'?'That’s as far as my records go.':lines[1],'detail');
    return reply(lines[0],'open');
  }
  function answer(s,ref,st,raw,hint){
    const ship=st.target.entity,gov=Number(ship.ownerGovernmentId);
    const q=norm(raw);
    if(!q||ship.playerOwned||st.fighting||st.threatened||st.hostile)return previous.answer(s,ref,st,raw,hint);
    const memory=st.contact.chat || (genericDetail.test(q)?window.nativeShipComms.opening(s,ref).topic:{}) || {};
    const sector=localHistory(s,ship,q,memory);if(sector)return sector;
    const topic=memory.topic;
    const say=(text,id,beat='open')=>({text,memory:{topic:'mirrorLore',id,beat}});
    const normal=()=>previous.answer(s,ref,st,raw,hint);
    if(gov===2&&/^k(?:Humans|History)$/.test(topic)&&/empire.*(?:chains|enslav)|enslav.*your people/.test(q))
      return {text:"Yes. The Earth Empire put us in chains.",memory:{topic:'kHistory'}};
    if((topic==='factionView'||/^k[A-Z]/.test(topic))&&/did (?:i|we) (?:personally |ever )*(?:hurt|harm|wrong) (?:you|your crew)/.test(q))
      return previous.answer(s,ref,st,'what did i ever do to you?',hint);
    if(memory.id==='vex'&&/anyone.*name|name.*single survivor/.test(q))
      return say("I couldn't name one.",'vex','source');
    if(['vex','wrecks'].includes(memory.id)&&/whose ships.*wreck|who.*wrecks supposed to belong/.test(q))
      return say("Nobody knows whose ships they were.",'wrecks','origin');
    if((memory.id==='badlands'||/bad ?lands/.test(q))&&/(jump|warp).*cent(?:er|re)|cent(?:er|re).*(jump|warp)/.test(q))
      return say("At the edge. You'd have to fly the rest.",'badlands','detail');
    if(memory.id==='badlands'&&/anywhere.*put down|somewhere.*land/.test(q))
      return say("There’s nowhere to land in there.",'badlands','detail');
    if(gov===3&&/klingons.*(?:went after|attacked) earth/.test(q)&&/your fleet|go with them/.test(q))
      return {text:"No. Our ships stayed home when the Klingons went in.",memory:{topic:'factionView',target:2,step:'withdrawal'}};
    if(gov===3&&topic==='factionView'&&memory.step==='withdrawal'&&/peace|treaty|order|command/.test(q))
      return {text:/order|command/.test(q)?"I don't know who gave that order.":"Peace with Earth? No. We stayed out of that attack.",memory};
    if(memory.id==='worf'&&/good at|made him famous|which fight/.test(q))
      return say(/good at/.test(q)?"Tactics. That's what he's remembered for.":"I couldn't name a particular battle.",'worf','detail');
    if((memory.id==='designer'||/sphere.*dyson|dyson.*sphere/.test(q))&&/andorian yards.*put it there/.test(q))
      return say("No. The people of Dyson built that one. The Andorians drew up plans for their own.",'designer','detail');
    if(memory.id==='designer'&&/who (?:moved|went) (?:into|inside)|andoria.*drew up|plans.*ever.*built/.test(q))
      return say(/who (?:moved|went)/.test(q)?"Dyson's people. They'd run out of room on the planet.":"I’ve only heard about the design. Never heard they'd built one.",'designer','detail');
    if(topic==='chartOther'&&/(?:sure|certain).*(?:your ship|you sold)|really your ship/.test(q))
      return {text:"I think you’ve got the wrong ship.",memory};
    if(topic==='relicTalk'&&memory.id==='earth-pearl-earring'&&/pearl.*(?:real|imitation)|(?:real|fake).*pearl/.test(q))
      return {text:"Couldn't tell you whether the pearl she wore was real.",memory};

    if (/^(?:what species are you|are you actually a klingon|what species is your captain|what race are you|is that your species or your flag)$/.test(q)){
      const specie=ship.captainSpecies||ship.crewSpecies;
      return {text:typeof specie==='string'&&specie.trim()?'Our captain is '+specie+'.':"You know who we fly for. That's all I can tell you.",memory:{topic:'social'}};
    }
    const openingRole=window.mirrorHailRole(s,ref);
    if(/hidden starting choice|secret starting (role|choice)|hidden start screen/.test(q)||topic==='interfaceQuestion'&&/dominion|ship would know/.test(q))
      return {text:gov===14?"Identify the vessel.":"Which ship do you mean?",memory:{topic:'interfaceQuestion'}};
    const provenance=/^(?:where did you hear that|where did you hear it|were you there)$/.test(q);
    if(provenance){
      const last=window.nativeShipComms.chatHistory(s,ref).slice(-1)[0];
      if(memory.id==='sail'&&openingRole===28)return {text:"I bought it. I wish you'd seen that thing unrolled.",memory};
      if(memory.id==='iconia'&&openingRole===39){
        const ancient=last&&/wiped|destroyed|enemies|war/.test(last.text);
        return {text:ancient?"I dug there. The war was over thousands of years before I got to Iconia.":"Yes. I went digging there myself.",memory};
      }
      if(memory.id==='scout')return {text:openingRole==='scout'?"I took their money. Never went to Vex.":"I heard about the advance from other traders. It wasn't me they hired.",memory};
      if(topic==='kPeace'||topic==='peaceTalk')return {text:"You're asking the captain. My ship's holding fire.",memory};
      if(topic==='cargo'||last&&/on our manifest|do you have .* for sale/i.test(last.text+' '+last.message))
        return {text:"I’ve got the manifest in front of me.",memory};
      if(/^world:/.test(memory.id||'')){
        const w=worlds.find(w=>'world:'+w.id===memory.id);
        if(w)return {text:"The survey of "+w.name+". That's where I got it.",memory};
      }
      if(q.startsWith('where')&&(topic==='factionView'||topic==='otherFactionView'||/^k[A-Z]/.test(topic||'')))
        return {text:gov===45&&memory.target===1?"Our people worked those desks. Ask any Orion what Earth used them for.":gov===2?"Klingons fought in Earth's armies as slaves. We remember.":"That's how I heard it growing up.",memory};
      if(q.startsWith('where')&&memory.id==='vex')return {text:"Other crews. Nobody ever named a ship that got back.",memory};
    }
    if((topic==='factionView'||/^k[A-Z]/.test(topic||''))&&/did my crew ever do anything to yours|was that me personally/.test(q))
      return previous.answer(s,ref,st,'what did i ever do to you?',hint);
    if(gov===8&&topic==='factionView'&&Number(memory.target)===8){
      if(/both sides|same ships|same designs/.test(q))return {text:"Both fleets bought the same hulls.",memory};
      if(/feel about|why.*yards/.test(q))return {text:"Earth wanted our ships. They wanted us to stop selling them to the Klingons, too.",memory};
    }
    if(gov===4&&topic==='factionView'&&Number(memory.target)===3&&/worry|afraid.*back/.test(q))
      return {text:"Bajor's been occupied once. Yes, I worry.",memory};
    if(gov===3&&topic==='factionView'&&/made peace with earth/.test(q))
      return {text:"Peace? We stayed out of one attack.",memory};
    if(/who (?:runs|owns|controls) orion/.test(q))return {text:"The Syndicate.",memory:{topic:'factionView',target:45,step:'opening'}};
    if(gov===45&&topic==='factionView'&&Number(memory.target)===1&&/worked.*office|who.*bureaucracy|free to leave/.test(q))
      return {text:/free/.test(q)?"No. Earth owned them.":"Orions. We ran most of Earth's offices.",memory};
    if(/who (?:did|handled|wrote).*programming/.test(q)&&[8,11].includes(gov))
      return {text:"Flash did the programming for both yards.",memory:{topic:'mirrorLore',id:'world:19',beat:'detail'}};
    if(/who did the andorians sell ships to|who bought (?:the )?andorian ships/.test(q))
      return {text:"Earth and the Klingons. Same designs for both.",memory:{topic:'factionView',target:8,step:'detail'}};

    if((topic==='factionView'||/^k[A-Z]/.test(topic||''))&&/what did i personally do to you/.test(q))return previous.answer(s,ref,st,'what did i ever do to you?',hint);
    let prior=topic==='mirrorLore'?memory.id:topic==='greeting'?({6:'vex',39:'iconia',28:'sail',31:'gorn',25:'negvar',64:'joke',72:'cats',1:'sector'})[memory.id]:undefined;
    if(!prior&&topic==='oldChart')prior=alias.find(([word])=>word===norm(memory.id))?.[1];
    if(!prior&&topic==='factionView')prior=lorePolitics[gov+'|'+memory.target];
    if(/^(hi|hello|hail|hey|greetings)\b/.test(q)||closing.test(q)||personalAction.test(q)||clueAction.test(q)||/\b(?:course plotted|your destination|your heading|your next stop|ready to buy|you sell me|pickup|field coils|per ton|taking stuff)\b/.test(q))return normal();
    if(window.hailResearch.relics.some(row=>row[1].split('|').some(a=>whole(q,norm(a)))) && !/what (?:made|became of).*enterprise|(?:ruins|excavat).*iconia/.test(q))return normal();
    if((topic==='factionView'||/^k[A-Z]/.test(topic||''))&&wantsGovernment(q))return normal();
    if(explicitInterest.test(q)||/^(?:(?:so|okay|ok) )?what about (?:the )?(?:cardassians|ferengi|klingons|dominion|humans|bajorans|earth|andorians|romulans)$/.test(q))return normal();
    const legacy=window.hailResearch.history.find(row=>row[1].split('|').some(word=>whole(q,norm(word))));
    const oldStory=window.hailResearch.history.find(row=>row[0]===memory.id);
    if(topic==='oldChart'&&oldStory&&(norm(oldStory[3])===q||witness.test(q)) && !/go.*vex|come back|return/.test(q))return normal();
    if(legacy&&/^(?:what happened at|what about|tell me about|know any history about|whats the story behind|back to the history tell me about) /.test(q)&&!['Vex','Harman','Kardon','Blender','Dyson','Hof-Maso'].includes(legacy[0]))return normal();
    if(/(?:our last|my drones|my profit|cargo|\b(?:do you have|have you got).*for sale|truck|how.s she holding|hows she holding|shape is the hull|where are you head|what load|next stop|remember|my repairs|sold you|you bought)/.test(q)&&!/(?:artifact|how much.*reward|old market|solar sail|excavat|raids)/.test(q))return normal();
    if(['chartSale','chartOther'].includes(topic)&&!/romulans?.*(?:hire|paid|pay)|who paid the scout|different question|tell me about/.test(q))return normal();
    if(legacy&&['Vex','Harman','Kardon','Blender','Dyson','Hof-Maso'].includes(legacy[0])&&['what happened at ','tell me about ','know any history about ','whats the story behind ','back to the history tell me about ','what about '].some(prefix=>q===prefix+norm(legacy[0]))&&!['factionView','otherFactionView'].includes(topic))return normal();
    const worldTest=worldNames.find(([word])=>whole(q,word))?.[1];
    if(worldTest&&/old survey (?:for|of)|world record (?:on|for)|original description of|planetary history of/.test(q))return say(worldTest.answers[0],'world:'+worldTest.id);
    const focused=prior?.startsWith('world:')?worlds.find(w=>'world:'+w.id===prior):null;
    if(focused){const i=focused.qs.findIndex(v=>norm(v)===q);if(i>=0)return say(focused.answers[i],prior,i?'detail':'open');}
    const wq=worldQuestions.get(q);
    if(wq && (whole(q,norm(wq[0].name))||prior==='world:'+wq[0].id)) {const [w,i]=wq;return say(w.answers[i],'world:'+w.id,i?'detail':'open');}
    const wm=prior?.startsWith('world:')?worlds.find(w=>'world:'+w.id===prior):null;
    if(wm && (genericDetail.test(q)||/^(?:and )?what happened there next$/.test(q)))return say(wm.answers[1],prior,'detail');
    if(wm&&witness.test(q))return say("I read it in the survey of "+wm.name+".",prior,'source');
    const specific=tie(q,prior);
    let id=specific||alias.find(([word])=>whole(q,word))?.[1];
    const loc=worldNames.find(([word])=>whole(q,word))?.[1];
    if(!id && loc && /survey|settle|history|historical|world record|what happened (?:on|at)|tell me about/.test(q)){
      if(window.hailResearch.history.some(row=>norm(row[0])===norm(loc.name))&&!/world record|old survey (?:of|for)/.test(q))return normal();
      return say(loc.answers[0],'world:'+loc.id);
    }
    // A comparison or correction may name a second place without opening a different story.
    if(prior&&clarification.test(q)){
      if(prior==='harman'&&/burn|which one froz/.test(q))id=prior;
      if(prior==='kardon'&&/anomaly|spatial|spacial/.test(q))id=prior;
      if(prior==='designer'&&id==='dyson'&&!/sphere around the sun at dyson/.test(q))id=prior;
      if(prior==='gate'&&id==='bajorhole')id=prior;
      if(prior==='blender'&&id==='bajorhole')id=prior;
      if(prior==='proto'&&id==='negvar'&&!/^what about the modified/.test(q)||prior==='ice'&&id==='harman'&&!/what do people say about/.test(q)||prior==='nanites'&&id==='vex'&&/that war|the war/.test(q))id=prior;
    }
    if(prior==='bajorhole'&&/go back through|other way through/.test(q))return say("Bajora, if you're coming back through from Dyson.",'bajorhole','route');
    if((prior==='bajorhole'||prior==='gate')&&/generator.*vex/.test(q))id='gate';
    if(prior==='haven'&&/back to kardon|other end/.test(q))id='haven';
    if(prior==='designer'&&/^related to humans|related to the humans/.test(q))return say("Related to humans, supposedly. I don't know who first came up with that.",'dyson','story');
    if(prior==='gate'&&/the generator or the natural/.test(q))id='gate';
    if(prior==='haven'&&/from kardon|kardon end|kardon side|back the same way/.test(q))id='haven';
    if(prior==='raids'&&/strange ships/.test(q))id='raids';
    if(prior==='ends'&&id==='paso'&&/same|got the one/.test(q))return say("X-Base sold the Paso ship. Earth gave the other one to the captain who won the war.",'ends','compare');
    if(prior==='disease'&&id==='field'&&/same|was that/.test(q))id='disease';
    if(prior==='demon'&&id==='harman'&&/left|when/.test(q))id='demon';
    if(topic==='factionView'&&!id&&/^(why|how come|go on)$/.test(q))return normal();
    if(topic==='factionView'&&gov===4&&memory.target===3&&/how (?:do|would) you know|who told|seen (?:it|them)/.test(q))return {text:"I haven't seen a fleet coming back. I remember what the last occupation cost Bajor.",memory};
    if(topic==='otherFactionView'&&memory.speaker===10&&memory.target===1&&/work|mine|dig/.test(q))return {text:"Earth made them dig on Paso.",memory};
    if(['vex','wrecks','scout','harman','kardon','demon'].includes(prior)&&/you (?:told|said).*went|somebody said you came back|you came back|told me hed been/.test(q))return say("Then somebody told you wrong. Nobody came back.",prior,'source');
    if(['vex','wrecks','demon','kardon','harman','sector'].includes(prior)&&!id&&/only one (?:who|that)|which (?:one|ship|crew) got (?:away|out)|made it out alive|flight recorder|send .*coordinates|show me .*log|saw (?:it|them) happen|did anybody actually see|where did the story come from/.test(q)){
      const report=/recorder|coordinates|log/.test(q)?"You've heard there's a record? I haven't got one.":/where did/.test(q)?"Other crews. Nobody can point to anybody who came home.":"No one came back to tell us.";
      return say(report,prior,'source');
    }
    if(['vex','wrecks'].includes(prior)&&/who did you hear it from/.test(q))return say("From other crews. I don't know who started it.",prior,'source');
    if(prior==='vex'&&!id&&/come home|came home|go home|make it home/.test(q))id='vex';
    if(topic==='greeting'&&!id&&!genericDetail.test(q)&&!witness.test(q)&&!/(artifact|wreck|foil|refund|money back|hull|who (said|saw)|went there|nobody came)/.test(q))return normal();
    const contextual=!id&&prior&&(next.test(q)||/^(?:a cemetery|some trader|a trader|a captain|people (?:say|blame|think)|no i mean|not asking|not mine|well the)/.test(q));
    if(!id&&!contextual)return normal();
    const card=cards.get(id||prior);
    if(!card)return normal();
    const same=prior===card.id;
    const knownRole=openingRole==='scout'&&card.id==='scout';
    const reply=(line,beat)=>say(line,card.id,beat);
    const specializedRecords={nanites:[5,6,11,14],facility:[1,3,5,11],smuggler:[7,8,15,45],shuttle:[1,4,9,12],trillbar:[7,12,15,45],rebels:[1,2,3,4,13],mime:[5,9,12],rock:[7,11,12],scatter:[5,9,11],quiet:[9,12]};
    const access=specializedRecords[card.id];
    if(access&&!access.includes(gov)&&window.nativeCaptainVoices.crewHash(ref,'away:'+card.id)%3!==0){
      const short=card.aliases[0];
      if(witness.test(q))return reply("No. That wasn't my crew.",'unfamiliar');
      if(same)return reply("I haven’t read that report.",'unfamiliar');
      return reply("You mean the "+short+"? I've heard of it. That's about all.",'unfamiliar');
    }
    if(card.id==='bajorhole'&&/ever been through|did you take it yourself/.test(q))return reply("It's on the chart. Take the natural passage from Bajora and you come out at Dyson.",'source');
    if(card.id==='scout'&&!knownRole&&/was it you|did you personally take|were you the (?:one|scout)/.test(q))return reply("Wasn't me. I heard the same story you did.",'source');
    if(card.id==='scout'&&knownRole){
      if(/how much|price|amount|how many/.test(q))return reply("Half up front. That's all I'm telling you.",'price');
      if(/go|went|see|find|found|been|job|visit|return/.test(q)&&!/(?:hire|pay|paid).*go/.test(q))return reply("No. I took the advance and left.",'witness');
      if(/money|paid|pay|refund|advance|kept/.test(q))return reply("I kept the advance. Never filed a report.",'money');
      return reply("The Romulans hired me. I took half up front and never went.",'open');
    }
    if(card.id==='iconia'&&openingRole===39){
      if(q==='go on')return reply("I went digging there myself.",'detail');
      if(/you find|you dig|you bring|artifacts/.test(q))return reply("Artifacts. Couldn't tell you who made them.",'find');
      if(witness.test(q))return reply("Yes. I went to Iconia to dig.",'source');
    }
    if(card.id==='sail'&&openingRole===28){
      if(/refund|money back/.test(q))return reply("Refund? I'm still out the price of a sail.",'refund');
      if(q==='go on')return reply("He swore it was a Bajoran sail. I believed him.",'buy');
      if(/what|you buy|who/.test(q))return reply("Painted tin foil. I didn't see it till I got it home.",'detail');
    }
    if(card.id==='badlands'&&/vex/.test(q))return reply("The Badlands are on the chart. Nobody came back from Vex.",'limit');
    if(['vex','wrecks','kardon','harman','demon','sector'].includes(card.id)&&/surviv|came (?:home|back)|come (?:home|back)|returned|who.*made it|you go|you (?:get|got|went) (?:in|out|back)|you.*been|you actually go|you.*(?:met|know).*someone|(?:flew|flew into)|were you (?:there|aboard)|he.d been|hed been|nobody came|made it home/.test(q))return reply(gov===14?"No crew returned.":"No. Nobody came home from there.",'source');
    if(same&&/honestly just a guess|just guessing|only a guess/.test(q))return reply("I’ve wondered whose they were too.",'guess');
    if(card.id==='blender'&&/how did .*get here|where .*from|(?:fleets?|force).*(?:originate|origin)|where.*invasion/.test(q))return reply("Gamma, through the Bajoran wormhole.",'route');
    if(card.id==='scout'&&/^who .*hir/.test(q))return reply(card.open,'open');
    if(['vex','wrecks'].includes(card.id)&&/whose|who owned|belong/.test(q)&&!/borg/.test(q))return reply("Nobody identified the ships.",'origin');
    if(card.id==='wrecks'&&gov===14&&witness.test(q))return reply("No firsthand sighting. Wrecks unidentified.",'source');
    const special=window.mirrorFollowups[card.id]?.find(([re])=>re.test(q));
    if(special && (same||!/^tell me about|^give me the story/.test(q)))return reply(special[1],'detail');
    if(card.id==='wrecks'&&gov===14&&/your|own|borg/.test(q))return reply("Wreckage unconfirmed. Origin unknown.",'origin');
    if(card.id==='kardon'&&/anon|anomal/.test(q))return reply("Vex was the anomaly story. Kardon was the one that burned.",'cause');
    if(topic==='factionView'&&!id&&prior&&(personalAction.test(q)||/blam|brib|peace|fight|someone you|what about me/.test(q)))return normal();
    if(card.id==='field'&&/same|disease/.test(q))return reply("Two different finds. One chamber was infected. The other had a forcefield.",'compare');
    if(same&&witness.test(q) && card.id!=='warbird')return reply(card.kind==='expedition'?"I read the away team's report. Wasn't my crew.":card.id==='badlands'?"It's on the chart. I haven't crossed it.":"I wasn’t there. I’ve heard it from other crews.",'source');
    if(card.kind==='expedition'){
      if(/^(?:who told|how do you know|where did you hear|source|firsthand)/.test(q))return reply("From the crew’s report.",'source');
      return reply(same||/who (?:got|kept|owned)|what happened (?:when|once)|who (?:had title|ended up)/.test(q)?card.end:card.open,same?'detail':'open');
    }
    if(/where did you hear|how do you know|what.s your source|who told you|who passed/.test(q)&&same && !['warbird','scout','vex','demon','pollen'].includes(card.id))return reply(card.id==='badlands'?"It's on the navigation chart.":"I read about it. I wasn't there.",'source');
    const introduction=/^(?:tell me about|what (?:happened|became of) (?:on|at|to)|what do you know about|know any history about|whats the story (?:with|behind)|what about|ever heard of|have you heard of|give me the story (?:on|behind)|any word on) /.test(q);
    const match=card.beats.find(([re])=>re.test(q));
    if(match&&(same||!introduction))return reply(match[1],'detail');
    if(same&&genericDetail.test(q))return reply(memory.beat==='detail'?card.end:card.beats[0]?.[1]||card.end,'detail');
    if(same&&!id)return reply(card.end,'limit');
    return reply(specialized[gov+'|'+card.id]||card.open,'open');
  }
  function captainReply(s,ref,st,raw,hint){
    const result=answer(s,ref,st,raw,hint);
    if(!result||typeof result.text!=='string')return result;
    const text=result.text
      .replace(/^I've got ([\d,.]+) t of (.+?) on the books\. Someone else has a claim on it\.$/,"I'm carrying $1 t of $2 for somebody else.")
      .replace(/^(.+?) is ([\d,.]+) bars per ton\. I've got ([\d,.]+) t for a customer who can count\.$/,"$2 bars per ton for $1. I can sell you $3 t.")
      .replace(/^Now you’re talking business\. (.+?)\? ([\d,.]+) bars per ton\. Up to ([\d,.]+) t if you want it\.$/,"$1? I've got $3 t. $2 bars per ton.")
      .replace(/^(.+?)\. ([\d,.]+) t aboard\. Already spoken for\.$/,"$2 t of $1. It's already spoken for.");
    return text===result.text?result:{...result,text};
  }
  window.nativeCaptainConversation=Object.freeze({...previous,answer:captainReply});
})();
