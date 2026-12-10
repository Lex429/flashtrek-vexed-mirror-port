// Read-only interpretation of political hails. Combat, cargo and diplomacy stay with their owners.
(() => {
  'use strict';
  const previous = window.nativeCaptainConversation;
  const world = window.VexedMirrorWorld;
  const accounts = new Map(window.nativeFactionAccounts.map(a=>[a.speaker+'|'+a.target,a]));
  const norm = text => String(text).toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const aliases = {
    1:'earth|earth empire|humans|human|terrans|terran|federation|starfleet',2:'klingons|klingon|klingon empire',
    3:'cardassia|cardassian|cardassians|cardassian order',4:'bajor|bajora|bajoran|bajorans',5:'vulcan|vulcans|vulcan command',
    6:'romulus|romulan|romulans|romulan empire',7:'ferengi|ferenginar|ferengi alliance',8:'andoria|andorian|andorians',
    9:'delpi|delpin|delpins',10:'lysia|lysian|lysians',11:'tholia|tholian|tholians|tholian syndicate',
    12:'independent|independents|non aligned',13:'dominion|jemhadar|jem hadar',14:'borg|the collective',15:'pirates|pirate',45:'orion|orions|orion syndicate'
  };
  const names = new Map();
  for (const g of world.governments) if (g.id && g.id!==16) names.set(norm(g.name),g.id);
  for (const [id,list] of Object.entries(aliases)) for(const name of list.split('|')) names.set(name,Number(id));
  for(const name of ['Harman','Kardon','Remans','Flash','Rigel','Gorn','Nausicaans','Tepos']) names.set(norm(name),name);
  names.set('nausica','Nausicaans'); names.set('nausicaan','Nausicaans');
  names.set('remus','Remans'); names.set('reman','Remans');
  const terms=[...names.keys()].sort((a,b)=>b.length-a.length);
  const label = target => world.governments.find(g=>g.id===target)?.name || String(target);
  function mentioned(q) {
    const sentence=' '+q+' ';
    return names.get(terms.find(name=>sentence.includes(' '+name+' ')));
  }
  const reports = {
    '1|8':"Earth buys ships from Andoria. They just wish the Klingons couldn't shop there too.",
    '3|2':"Cardassia was ready to fight Earth and backed out. I don't know why.",
    '4|3':"Cardassia occupied Bajor once. Plenty of Bajorans worry they'll come back.",
    '4|1':"Earth drove out the Cardassians and stayed. Ask Bajor what that was like.",
    '2|1':"Earth owned Klingons and sent them to fight. The Klingons rose up.",
    '7|1':"The Ferengi had goods Earth needed. That kept them independent.",
    '8|2':"The Klingons bought Andorian ships. Earth bought from the same yards.",
    '10|1':"Earth worked Lysian slaves on Paso. The war gave them a chance to get free."
  };
  const askOpinion=/\b(?:feel about|feelings (?:about|on)|think (?:about|of)|thoughts on|opinion (?:of|on)|make of|trust|distrust|like|hate|love|afraid of|scared of|friends with|at war with|enemies with|on good terms with|allied (?:to|with)|get along with)\b/;
  const switchTopic=/^(?:(?:okay|ok|so|well|then|but|and) )*(?:what about|how about|how do you feel about|i (?:meant|mean)|tell me about (?:your (?:take|feelings) on ))\b/;
  const explain=/^(?:(?:but|and|so|ok|okay) )?(?:why(?:s that| is that| not)?|how (?:come|so)|really|go on|then what|what happened(?: next)?|what (?:did|do) (?:they|you) (?:do|mean)|what makes you say that|tell me more|what do you mean|give me an example)$/;
  const firstHand=/\b(?:were you (?:there|on that ship)|you (?:saw|see) (?:it|that|this) (?:yourself|firsthand)|did you (?:actually )?(?:see (?:it|them|that|this)|witness (?:it|that))|firsthand|were you (?:alive|born) then)\b/;
  const personal=/^(?:(?:but|so|wait|then|and) )?(?:what about me|what did i (?:ever )?do(?: to you)?|(?:you|do you) (?:mean|hate|trust) me(?: too)?|me personally|was that me|what about my ship|what have i done to you|are you blaming me(?: for (?:it|that))?|im (?:a )?(?:human|cardassian|klingon|bajoran|ferengi) (?:do you hate me|is that my fault|are you blaming me)|i wasnt there|i didnt do that|even me)$/;
  const historyTopic=topic=>['oldChart','artifactInfo','rumor','artifactLead'].includes(topic);
  const homeSystems={1:1,2:38,3:50,4:47,5:12,6:31,7:14,8:25,9:23,10:15,11:18,13:29,14:34,15:52};
  // These are original per-system *starting* standings for a playable captain's flag.
  // Use an actual original homeworld only. A score at one port isn't a bilateral treaty.
  function unsourced(owner,target) {
    const who=label(target);
    if(owner===target)return ["My own people? What about them?","I can tell you what I think. Ask another crew and you might hear something else."];
    if(owner===14)return ["Identified. No individual opinion.","No encounter recorded."];
    if(owner===15)return ["I'd trade with them. I'd watch the hold, though.","That's how we treat most visitors to the Haven."];
    const home=homeSystems[owner], start=world.factionStarts.find(f=>f.governmentId===target);
    const standing=start?.prestigeBySystem?.[home];
    const place=world.systems.find(s=>s.id===home)?.name;
    if(Number.isFinite(standing) && standing<0)return ["They used to get a cold welcome at "+place+'.',"Ask around at "+place+". I couldn't tell you what started it."];
    if(Number.isFinite(standing) && standing>=100)return ["They used to be welcome at "+place+'.',"That's how people treated them there. I don't know of a treaty."];
    const outlook={
      1:["I've got no quarrel with them.","Keeping our own ships flying is enough for me."],
      2:["Earth's the enemy I worry about.","Did you have a particular ship in mind?"],
      3:["I haven't heard we're fighting them. Have you?","I’d want more than port gossip before I called them enemies."],
      4:["If they're heading for Bajor, I'd ask what brings them there.","We've had visitors call themselves friends before. I ask first now."],
      5:["I'd hear their captain out.","What happened? I'd want to hear their side too."],
      6:["I'd prefer they stayed across the border.","I like to know who's coming into Romulan space."],
      7:["Are they buying?","I'd want to meet their captain before I let them have credit."],
      8:["Do they need ships? I don't know much else about them.","A flag won't tell me whether they pay their bills."],
      9:["I'd ask what their survey crews have found.","Bring a good chart and we'll have something to talk about."],
      10:["What do they want here?","We only just got to decide who comes and goes."],
      11:["Never heard of a quarrel. What do they fly?","I'd know more about their ships than their politics."],
      12:["Which independent port? Nobody speaks for all of us.","Ask two ports. See if you get the same answer."],
      13:["I wouldn't call them friends.","Ask me about Blender and I can tell you what happened. I don’t know much about that flag."],
      45:["If they've come to trade, they can use our docks.","The Syndicate looks after its own first."]
    };
    return outlook[owner]||["I've got no quarrel with them.","I've never heard of a treaty between us."];
  }
  function answer(s,ref,st,raw,hint) {
    const ship=st.target.entity, owner=Number(ship.ownerGovernmentId);
    if(!owner||owner===16||ship.playerOwned)return;
    const q=norm(raw), prior=st.contact.chat||{}, ongoing=prior.topic==='factionView';
    // A political name in a question about buying an item is not necessarily the subject.
    if (/\b(?:chart|map|cargo hold|ton of|tons of|per ton|field coils|hull sections|power cells)\b/.test(q) &&
        !/\b(?:feel about|think of|think about|hate|trust) (?:the )?(?:people|captains|government)\b/.test(q))return;
    const reported=q.match(/^(?:how (?:do|does|did) (.+?) feel about (.+)|what (?:do|does|did) (.+?) think of (.+))$/);
    const subject=reported&&mentioned(reported[1]||reported[3]);
    const object=reported&&mentioned(reported[2]||reported[4]);
    if (subject!=null && object!=null && subject!==owner){
      const text=reports[subject+'|'+object] || "You'd have to ask their captain.";
      return {text,memory:{topic:'otherFactionView',speaker:subject,target:object}};
    }
    if(prior.topic==='otherFactionView' && (explain.test(q)||firstHand.test(q))){
      return {text:"That's all I know of it. Try one of their crews.",memory:prior};
    }
    const askEnemy=/^(?:who(?:m)? (?:do you (?:hate|distrust|fear)|are you (?:at war|fighting) with)|who are your enemies|whos your enemy|who are you fighting)(?: (?:most|here|now))?$/.test(q);
    const chief={1:2,2:1,3:1,4:3,5:1,6:13,7:2,8:2,9:1,10:1,11:1,12:2,13:1,14:6,15:7,45:1};
    if (askEnemy && !chief[owner])return {text:"I don't know of a war we're fighting.",memory:{topic:'social'}};
    const named=askEnemy?chief[owner]:subject===owner && object!=null?object:mentioned(q);
    const explicit=askOpinion.test(q)||askEnemy;
    // Only literal opinion prompts or known political subjects open a new exchange.
    const direct=named!==undefined && (explicit||switchTopic.test(q) && !historyTopic(prior.topic)||
      /^(?:do |did |so |you |are |were |why |what )/.test(q) && /\b(?:occup(?:y|ied)|occupied|sold ships to|sell ships to|backed out on|pulled out on|withdrew from|liberated|freed bajor)\b/.test(q));
    if(personal.test(q) && ongoing) {
      const log=ship.captainJournal;
      const entry=(log?.generation===(ship.lifeGeneration||0)?log.entries:[])?.find(e=>e.player && ['hit','trade','threaten','help'].includes(e.kind));
      if(entry)return {text:window.nativeCaptainExperiences.story(ref,entry),memory:prior};
      return {text:"You? Nothing. I was talking about your government.",memory:prior};
    }
    if(!direct && !ongoing)return;
    if(!direct && /\b(?:ceasefire|sorry|apologize|sold me|i sold you|load|are we square|where are you headed|new subject)\b/.test(q))return;
    // Keep the established Klingon answers about Earth, including their evidence checks.
    if(owner===2 && named===1 && direct)return askEnemy?previous.answer(s,ref,st,'do you hate humans?',hint):undefined;
    const target=direct?named:prior.target;
    const entry=accounts.get(owner+'|'+target);
    const memory={topic:'factionView',target};
    if (askEnemy && ![1,2,3,4,6,10,13,14].includes(owner)) return {text:({
      5:"I'd still sit down with Earth.",
      7:"The war cost us customers. Doesn't mean I want to shoot at every Klingon.",
      8:"I'd sooner sell each side a ship.",
      9:"I want our crews to go where they please.",
      11:"Earth cut the money for our designs. We aren't at war over it.",
      12:"Which port? Independents don't all go to war together.",
      15:"What's in their hold? That interests me more than their flag.",
      45:"I remember what Earth did to Orion. I've no orders to fight them."
    })[owner],memory};
    const say=(text,step)=>({text,memory:{...memory,step}});
    if(direct && window.nativeCaptainTrust.read(ship)?.flags?.[target] && !st.hostile && !st.threatened) {
      const actual=world.governments.find(g=>g.id===target);
      const known=actual && window.nativeCaptainSocial.answer(s,ref,st,'how do you feel about '+norm(actual.name),{},()=>({text:''}),'opinion');
      if(known)return known;
    }
    if(ongoing && !direct && /^(?:just curious|i was just asking|nothing in particular|just wondering)$/.test(q))return say("Fair enough.",'close');
    const responses=entry?[entry.opening,entry.why]:unsourced(owner,target);
    if(direct && (!ongoing||prior.target!==target||switchTopic.test(q)||explicit)){
      if(/^why (?:do|dont|would|did|are) you /.test(q))return say(responses[1],'why');
      return say(responses[0],'opening');
    }
    if(!ongoing)return say(responses[0],'opening');
    if (!direct && /^(?:what can i buy|can i buy|i want to buy|i will take|how much (?:for|are you asking)|do you have (?:any|some))\b/.test(q))return;
    if (firstHand.test(q))return say(owner===14?"No firsthand sighting.":"No. I wasn’t there.", 'witness');
    if(entry) {
      const line=entry.follow.find(([pattern])=>pattern.test(q));
      if(line)return say(line[1],'detail');
    }
    if(explain.test(q))return say(prior.step==='why'?"That's as much as I've heard.":responses[1],'why');
    if(/\b(?:treaty|formal allies|sign a pact|declared war)\b/.test(q))return say("I've never heard that we signed one.",'detail');
    if(/^(?:fair enough|all right thanks|thanks|got it|thanks for (?:that|clearing it up)|take care|safe trip|catch you later)$/.test(q))return {text:"Safe flying.",memory:{topic:'social'}};
    if(direct)return say(responses[0],'opening');
  }
  window.nativeCaptainConversation=Object.freeze({...previous,answer(s,ref,st,raw,hint){
    return answer(s,ref,st,raw,hint) || previous.answer(s,ref,st,raw,hint);
  }});
})();
