/* Local text conversations. The rules choose dialogue; the ship simulation owns
   cargo, prices, diplomacy and every consequence of a player's actions. */
(() => {
  'use strict';
  const {speak} = window.nativeCaptainVoices;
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

  function shipDestination(ship, ref) {
    const job = ship.task?.status === 'active' ? ship.task.destination : null;
    const stop = job || (ship.assignment?.to != null ? {system: 1, port: ship.assignment.to} : null);
    const id = stop?.system ?? ship.destinationSystem;
    const system = window.VexedMirrorWorld.systems.find(entry => entry.id === id);
    if (!system) return result(speak(ref, 'noCourse'), {topic: 'route'});
    const port = window.nativeSystemCatalog?.bodies(id).find(body => body.id === stop?.port);
    return result(port ? speak(ref, 'portCourse', port.name, system.name) : speak(ref, 'course', system.name), {topic: 'route'});
  }

  function lead(state, memory, words, ref) {
    const library = window.nativeCollectables;
    if (!library) return result(speak(ref, 'quiet'));
    const recovered = new Set((state.collectables || []).map(item => item.id));
    let item;
    if (mention(words, 'Iconia')) item = library.get('earth-kataan-probe');
    else if (memory.topic === 'rumor' && !rumorIntent.test(words) && !another.test(words)) item = library.get(memory.id);
    else {
      const candidates = library.catalog.filter(entry => !recovered.has(entry.id) && library.clues(state, entry.id)?.available);
      if (candidates.length) {
        const previous = candidates.findIndex(entry => entry.id === memory.id);
        if (previous >= 0 && candidates.length === 1 && another.test(words)) return result(speak(ref, 'onlyLead'), memory);
        const first = window.nativeShipHailDialogue.wantedFreight(ref, candidates);
        item = candidates[previous < 0 ? first : (previous + 1) % candidates.length];
      }
    }
    if (!item) return result(speak(ref, 'noLead'));
    if (recovered.has(item.id)) return result(speak(ref, 'found'));
    const clue = library.clues(state, item.id);
    const next = {topic: 'rumor', id: item.id};
    if (!clue?.available) return result(speak(ref, 'noCoordinates'), next);
    if (memory.id === item.id && /where|exactly|closer|landmark|which|coordinates|tell me more|go on/.test(words)) {
      return result(speak(ref, 'landmark', clue.reference.name, clue.reference.system), next);
    }
    return result(window.nativeCaptainVoices.clue(ref, item.id, clue.text, clue.reference), next);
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
    if (!row && namedGood) return result(speak(ref, 'missingGood', namedGood, direction === 'sell' ? 'your' : 'our'));
    if (!row && trading && !otherLot && memory.topic === 'cargo' && direction === memory.direction) {
      row = rows.find(entry => entry.key === memory.key && (entry.destinationKey || entry.key) === memory.product);
      if (!row) return result(speak(ref, 'lotGone', memory.name));
    }
    if (!row && trading && memory.topic === 'cargo' && direction !== memory.direction) {
      row = rows.find(entry => (entry.destinationKey || entry.key) === memory.product && !entry.blocked);
      if (!row) return result(speak(ref, 'otherSide', memory.name));
    }
    if (!row && !trading) row = rows.find(entry => ['freight:hold','assigned-freight','freight:ore'].includes(entry.key)) || rows.find(entry => !entry.blocked);
    if (!row && trading) row = rows.find(entry => !entry.blocked);
    if (!row) return result(direction === 'sell' ? speak(ref, 'emptyPlayer') : speak(ref, 'emptyShip'));
    const next = itemMemory(row, direction);
    if (!trading) return result(speak(ref, 'manifest', row.name, number(row.amount), row.unit, row.blocked ? speak(ref, 'committed') : ''), next);
    if (status.tradeError) return result(status.tradeError, next);
    if (row.blocked) {
      const spare = rows.find(entry => !entry.blocked && api.previewQuote(state, ref, direction, entry.key).maximum > 0);
      const reason = /repair/i.test(row.blocked) ? speak(ref, 'engineer') : speak(ref, 'reserved');
      if (!spare) return result(reason, next);
      const alternative = direction === 'buy' ? speak(ref, 'insteadSell', spare.name) : speak(ref, 'insteadBuy', spare.name);
      return result(`${reason} ${alternative}`, itemMemory(spare, direction));
    }
    const quote = api.previewQuote(state, ref, direction, row.key);
    if (!(quote.maximum > 0)) return result(quote.error || speak(ref, 'noDeal'), next);
    next.quoted=true;
    const price = number(row.unitPrice), amount = number(quote.maximum);
    const terms = direction === 'sell' ? speak(ref, 'buyQuote', price, row.name, amount)
      : speak(ref, 'sellQuote', row.name, price, amount);
    const bargaining = status.target.entity.ownerGovernmentId === 7 ? speak(ref, 'bargain') : '';
    return result(bargaining + terms, next);
  }

  function directedQuote(state,ref,status,message){
    const words=clean(message);
    // Priced offers, bundle revisions and hypothetical terms belong to bargaining.
    if(/\b(?:bars?|latinum|platinum|credits?|each|per ton|for (?:my|your|all|half|one|two|three|four|five|six|seven|eight|nine|ten|\d+)|in exchange|what if|suppose|if you|if i)\b/.test(words))return null;
    const cannotSupply=/\b(?:im out of|i am out of|i (?:dont|do not) have any|i have (?:no|none)|i (?:cant|cannot) sell you any)\b/.test(words);
    const contact=status.contact;
    if(cannotSupply && (contact.chat?.topic==='cargo'||contact.deal?.kind==='barter') &&
      !/\b(?:instead|but i can|except|unless|could you sell|sell me)\b/.test(words)){
      const goods=window.nativeSolEconomy.goods;
      const product=goods.find(name=>mention(words,name))||contact.chat?.name||contact.lastQuotedGood;
      if(!product)return null;
      const reply=result("Understood. I won't count on getting "+product+" from you.",contact.chat?.topic==='cargo'?contact.chat:{});
      if(contact.deal?.give?.some(l=>clean(l.name)===clean(product))){reply.deal=null;reply.canceled=true;}
      return reply;
    }
    const declared=words.match(/^(?:(?:no|actually|wait) )*(im|i am|youre|you are) (buying|selling) (.+)$/);
    const request=words.match(/^(?:can i|could i|i want to|i meant to|let me) (buy|sell) (.+)$/);
    const explicitBuy=request ? request[1]==='buy' : null;
    const declaredBuy=declared && (declared[1].startsWith('i') === (declared[2]==='buying'));
    const buyer=declaredBuy===true || explicitBuy===true || /\b(?:you(?:re| are) selling (?:it |that |them )?to me|i want yours|you sell i buy|buy yours|sell (?:it |them |some |that )?to me|sell me|you(?:d| re)? (?:are )?(?:selling|sell) to me|i(?:m| am) (?:the (?:one )?)?buy(?:er|ing)|i (?:want|meant|need) to buy|buy (?:it |some |them )?from you|im buying)\b/.test(words);
    const seller=declaredBuy===false || explicitBuy===false || /\b(?:you(?:re| are) buying (?:it |that |them )?from me|i want you to buy|you buy i sell|im offering mine|buy (?:some of mine|mine|it from me|from me|my)|im selling|i am selling|you(?:re| are) (?:the )?buyer|i(?:m| am) (?:the )?seller|sell (?:it |some |them )?to you)\b/.test(words);
    const draft=contact.tradeDraft;
    const turnAround=/^(?:(?:no|wait|actually) )*(?:reverse it|other way (?:round|around)|swap (?:sides|roles))$/.test(words);
    const names=[...window.nativeSolEconomy.goods,'Antimatter','Dilithium',...Object.values(window.nativeRegionalMinerals?.ores||{}).map(o=>o.name)];
    const draftItem=draft && words.replace(/^(?:(?:yes|yeah|actually|i meant|i mean|the item is) )+/,'').replace(/^(?:the|some) /,'');
    const confirmation=draft && contact.chat?.confirmItem && /^(?:yes|yes please|thats right|correct)$/.test(words);
    const resolved=draft && (names.find(n=>clean(n)===draftItem) || (confirmation && draft.suggestion));
    const reverse=turnAround && draft;
    if((!resolved && !reverse && buyer===seller) || /\b(?:sell me|sell you|buy my) .+ for /.test(words))return null;
    if(/\b(?:dont|wont|not|never) (?:want to )?(?:buy|sell)\b/.test(words) && !/\bi (?:want|meant|need) to (?:sell|buy)\b/.test(words))return null;
    const named=names.filter(n=>mention(words,n));
    if(named.length>1)return null;
    const direction=resolved?draft.direction:reverse?(draft.direction==='buy'?'sell':'buy'):buyer?'buy':'sell';
    const playerBuys=direction==='buy';
    const itemPhrase=declared?.[3] || request?.[2];
    const object=itemPhrase?.replace(/ (?:from|to) (?:me|you|us)$/,'').replace(/^(?:the|your|my|some|our) /,'');
    const itemWords=object && !/^(?:it|that|them|some|anything|yours|mine|from you|from me|to you|to me)$/.test(object) ? object : null;
    const namedStock=itemWords && window.nativeShipComms.rows(state,ref,direction).find(row=>!row.equipment && clean(row.name)===itemWords)?.name;
    const unresolved=itemWords && !namedStock && !named.length ? itemWords : null;
    const old=status.contact.chat;
    const deal=status.contact.deal;
    const lots=[...(deal?.give||[]),...(deal?.take||[])].filter(l=>l.key!=='supply:latinum');
    const product=resolved || namedStock || named[0] || (!unresolved && !draft && (lots.length===1?lots[0].name:old?.topic==='cargo'?old.name:status.contact.lastQuotedGood));
    if(deal && deal.kind!=='barter')return null;
    if(!product){
      const label=unresolved || draft?.label || '';
      const suggestion=/^(?:soup|stew|broth)$/.test(label)?'Food':null;
      const role=playerBuys?"You'd pay us.":"We'd pay you.";
      const item=suggestion?'By “'+label+'”, do you mean Food from '+(playerBuys?'our':'your')+' hold?':
        label?'What manifest item do you mean by “'+label+'”?':'Which item do you mean?';
      return {text:role+' '+item,memory:{topic:'tradeDraft',confirmItem:!!suggestion},tradeDraft:{direction,label,suggestion},...(deal?{deal:null,canceled:true}:{})};
    }
    const reply=merchandise(state,ref,status,(playerBuys?'can i buy ':'can i sell ')+clean(product),{},true);
    if(reply.memory?.topic!=='cargo')reply.memory={topic:'cargo',name:product,direction,product:null};
    if(old?.direction!==direction && (deal||old?.topic==='cargo'||status.contact.lastQuotedGood)){
      reply.text=(playerBuys?'You want to buy '+product+' from us. ':'You want to sell us '+product+'. ')+reply.text;
    }
    if(deal){reply.deal=null;reply.canceled=true;}
    return reply;
  }
  function freightEndpoint(ref,ship,origin){
    const cargo=ship.cargo, task=ship.task, assignment=ship.assignment;
    const job=task?.status==='active' && ['freight','trade','delivery'].includes(task.kind) &&
      cargo && task.requirements?.good===cargo.good ? task : null;
    const port=origin?cargo?.fromPort:cargo?.toPort;
    const system=origin?cargo?.fromSystem:cargo?.toSystem;
    const endpoint=port?{port,system:system??job?.[origin?'origin':'destination']?.system}:job?.[origin?'origin':'destination'];
    const stop=endpoint || (ref.category==='tug' && assignment ? {system:1,port:origin?assignment.from:assignment.to} : null);
    if(!stop?.port)return null;
    if(stop.system==null)return null;
    return stop.system===1 ? window.nativeSolEconomy.names[stop.port] : window.nativeSystemCatalog?.bodies(stop.system)?.find(p=>p.id===stop.port)?.name;
  }
  function situationalDetail(state,ref,status,q,memory){
    const ship=status.target.entity;
    if(/\b(?:trade|sell|buy|offer|accept|instead|pay|owe|inherit|dies?|killed)\b/.test(q))return null;
    const recipient=/\b(?:who (?:was (?:it|that|this) (?:meant|intended) for|was going to get|(?:is |was )?supposed to (?:get|receive)|ordered|gets?|takes? delivery)|whos (?:expecting|supposed to receive)|who (?:do|did) you (?:send|write)|who were you writing to|who (?:are|were) (?:they|you) (?:for|sending))\b/.test(q);
    const cargo=/\b(?:cargo|shipment|freight|crates?|consignment|cargo bay)\b/.test(q);
    const letter=/\b(?:letters?|postcards?)\b/.test(q);
    if(recipient && (cargo && letter || !cargo && !letter && !['cargo','personalStory'].includes(memory.topic)))
      return {text:"Do you mean who gets my letters, or who takes delivery of the freight?",memory:{topic:'recipientClarification'}};
    if(memory.topic==='recipientClarification' && /^(?:(?:the|your) )?(?:letters?|mail|freight|cargo|shipment)$/.test(q))
      return {redirect:letter||q==='mail'||q.endsWith(' mail')?'Who gets your letters?':'Who ordered the shipment?'};
    const freight=cargo || memory.topic==='cargo' && !letter && memory.direction!=='sell';
    if(freight && (recipient || /\b(?:where(?:d| did) (?:you get|that come from|it come from)|(?:which|what) port (?:loaded|shipped)|(?:the |your )?(?:pickup|loading) port|where (?:was|did).*(?:load|pick)|where did .* originate)\b/.test(q))){
      const name=freightEndpoint(ref,ship,!recipient);
      const text=recipient?(name?'The receiving dock at '+name+' is down for this shipment.':"There's no consignee listed for this freight. I couldn't give you a buyer's name."):
        (name?'We picked up the cargo at '+name+'.':"The manifest doesn't list a loading port for this freight.");
      return result(text,memory.topic==='cargo'?memory:{topic:'cargo'});
    }
    if(memory.topic==='cargo' && memory.direction!=='sell' && /^(?:whats in yours|what did you put in there|what went in there)$/.test(q))
      return merchandise(state,ref,status,'what are you hauling',memory,false);
    const cause=/^(?:how(?:d| did) (?:that|it) happen|what (?:brought (?:that|it) on|set (?:that|it) off|caused (?:that|it)|made (?:that|it) happen)|any idea what caused (?:it|that))$/.test(q);
    const hullCause=/\b(?:what|who) (?:put|made|caused|left) (?:that |the )?(?:hole|dent|damage|scorch|burn)\b/.test(q);
    if(hullCause || cause && memory.topic==='damage'){
      const log=ship.captainJournal;
      const hit=log?.generation===(ship.lifeGeneration||0) && log.entries.find(e=>e.kind==='hit' && e.line);
      return result(hit?('The last hit in our log? '+hit.line):"I haven't got a damage report that says what caused it.",{topic:'damage'});
    }
    if(cause && memory.topic!=='personalStory')return result("What incident are you asking about, Captain?",memory);
    return null;
  }
  function answer(state, ref, status, message, hint) {
    const words = clean(message).replace(/^sorry i meant (where (?:are you headed|are you going)(?: next)?)$/, 'i meant $1'), ship = status.target.entity;
    let memory = status.contact.chat || window.nativeShipComms.opening(state, ref).topic || {};
    if (/^(?:sorry\b|im sorry\b|i am sorry\b|i apologi[sz]e\b|my apologies\b|cease fire$|lets call a truce$)/.test(words)) {
      return status.fighting ? {action: 'apologize', memory: {}} : result(speak(ref, 'peaceful'));
    }
    if (/^(?:(?:hand|turn) over your (?:cargo|goods|credits)|surrender(?: now)?|ill (?:shoot|destroy) you|i will (?:shoot|destroy) you)(?: or else)?$/.test(words)) {
      return status.fighting ? result(speak(ref, 'alreadyThreat')) : {action:'threaten', memory:{}};
    }
    if(!status.hostile && !status.threatened){
      const detail=situationalDetail(state,ref,status,words,memory);
      if(detail?.redirect)return window.nativeCaptainSocial.personalTurn(ref,status,detail.redirect) || answer(state,ref,status,detail.redirect);
      if(detail)return detail;
    }
    const trust = window.nativeCaptainTrust;
    if (memory.topic === 'trust' && /^(?:why|how come|tell me more|what happened|what do you mean)$/.test(words)) {
      const account = window.nativeCaptainExperiences.recall(state,status,'what happened between us',{},ref);
      if (account?.memory.id != null) return account;
      return result(speak(ref,'trustEarn'), memory);
    }
    const flagQuestion = /\b(my (?:flag|faction|government|transponder)|our factions|because of my flag)\b/.test(words);
    const earn = /make it up to you/.test(words) || /\b(earn|regain|win back|build|improve|gain|restore)\b.*\b(trust|terms|reputation)\b/.test(words);
    const priceWhy = /\b(why|better|lower|higher|cheaper|discount|surcharge|markup|deal)\b/.test(words) &&
      /\b(why (?:so (?:much|expensive)|that (?:much|price))|prices?|rates?|terms|discount|surcharge|markup|better deal|so expensive)\b/.test(words);
    const refusal = /why (?:wont|cant|wouldnt|dont) (?:you|we) (?:trade|deal|sell|buy)/.test(words);
    if (flagQuestion || earn || priceWhy || refusal || /\btrust (?:me|us)|\b(?:can|do) (?:i|we) trust you|\bour (?:standing|relationship)|\b(?:like|dislike) me\b/.test(words) ||
        memory.topic === 'cargo' && /^(?:why|how come|why is that)$/.test(words)) {
      const terms = status.terms || trust.terms(state,ship);
      const explanation = earn ? speak(ref,'trustEarn') : flagQuestion ? trust.flagReason(ref,terms) : trust.reason(ref,terms);
      const policy = status.tradeError || trust.policy(ref,terms);
      return result(explanation + ' ' + policy, memory.topic === 'cargo' ? memory : {topic:'trust'});
    }
    if (!status.hostile && !status.threatened && memory.topic === 'greeting' &&
        (/^(?:go on|tell me more(?: about (?:it|that))?|and then|what happened next|what do you mean|why|really|how come|what else|say more)$/.test(words) ||
         memory.id === 28 && /refund|money back|foil|sandwich/.test(words))) {
      const reply = window.nativeCaptainVoices.followUp(ref, memory.id);
      if ((memory.id === 12 || memory.id === 40) && window.nativeShipHailDialogue.topic(state,ref).id !== memory.id) {
        return result(speak(ref,'noLead'));
      }
      if (reply) return memory.told ? result(speak(ref,'noMore'),memory) : result(reply,{...memory,told:true});
    }
    if (memory.topic === 'greeting' && memory.id === 39) memory = {topic:'rumor', id:'earth-kataan-probe'};
    if (!status.hostile && !status.threatened) {
      const social = window.nativeCaptainSocial.answer(state, ref, status, words, memory, shipDestination);
      if (social) return social;
    }
    const experience = window.nativeCaptainExperiences?.recall(state, status, words, memory, ref);
    if (experience && (!(status.hostile || status.threatened) || (experience.memory.topic === 'trust' || ['player','help','trade','sold','bought'].includes(experience.memory.filter)))) return experience;
    if (status.hostile || status.threatened) return result(status.fighting ? speak(ref, 'fighting') : speak(ref, 'wary'));
    if (/\b(bounty|reward|(?:who|earth|federation).*pay.*(?:probe|relic|artifact))\b/.test(words)) return result(speak(ref, 'noBounty'), memory);
    if (memory.topic === 'rumor' && /\b(how much|worth|pay|pays|buyer|sell|value)\b/.test(words)) return result(speak(ref, 'noBuyer'), memory);
    if (rumorIntent.test(words) || mention(words,'Iconia') || (memory.topic === 'rumor' && (another.test(words) || /where|exactly|tell me more|go on|coordinates|which|landmark/.test(words)))) return lead(state, memory, words, ref);
    if (/\b(where are we|where am i|what system (?:is this|are we in))\b/.test(words)) {
      const here = window.VexedMirrorWorld.systems.find(entry => entry.id === state.system);
      return result(here ? speak(ref, 'here', here.name) : speak(ref, 'noFix'));
    }
    if (locationIntent.test(words)) {
      const named = window.VexedMirrorWorld.systems.find(entry => mention(words, entry.name));
      if (named) return result(speak(ref, 'namedPlace', named.name, window.VexedMirrorWorld.systems.find(entry => entry.id === state.system)?.name || 'local space'), {topic:'place', id:named.id});
      if (memory.topic === 'place' && /where|exactly|which/.test(words)) {
        const system = window.VexedMirrorWorld.systems.find(entry=>entry.id===memory.id);
        if (system) return result(speak(ref, 'chart', system.name), memory);
      }
      return shipDestination(ship, ref);
    }
    if (memory.topic === 'cargo' && /^(?:tell me more|go on|what are the terms)$/.test(words)) return merchandise(state, ref, status, words, memory, true);
    if (memory.topic === 'cargo' && another.test(words)) return merchandise(state, ref, status, words, memory, true);
    if (/^what about\b/.test(words) && memory.topic === 'cargo') return merchandise(state, ref, status, words, memory, true);
    if (tradeIntent.test(words) || manifestIntent.test(words)) return merchandise(state, ref, status, words, memory, tradeIntent.test(words));
    if (/\b(who are you|your name|identify|who is this|whos this|what faction|who do you work for)\b/.test(words)) return result(speak(ref, 'identity', status.name, window.nativeShipComms.faction(ship)));
    if (/\b(job|work|assignment|mission|doing|business)\b/.test(words)) return {action:'work', memory:{topic:'route'}};
    if (/\b(damaged?|repairs?|hurt|okay|ok)\b/.test(words)) return result(status.disabled ? speak(ref, 'disabled') : speak(ref, 'hull', number(ship.hull)),{topic:'damage'});
    if (/^(hello|hey|hi|hail|greetings|howdy)\b/.test(words)) return {action:'greet', memory:{}};
    if (/^(thanks|thank you|cheers)\b/.test(words)) return result(speak(ref, 'thanks'), memory);
    const paraphrases = {recognize:'remember me',home:'where do you call home',homesick:'do you miss home',
      duty:'what brings you here', cargo:'what are you hauling', route:'where are you headed',rumor:'any rumors',damage:'any damage'};
    if (Object.hasOwn(paraphrases,hint)) return answer(state,ref,status,paraphrases[hint]);
    if (hint) {
      const social = window.nativeCaptainSocial.answer(state, ref, status, words, memory, shipDestination, hint);
      if (social) return social;
    }
    return {...result(speak(ref, 'confused'), memory), unrecognized:true};
  }
  window.nativeCaptainConversation = Object.freeze({limit, answer, directedQuote});
})();
