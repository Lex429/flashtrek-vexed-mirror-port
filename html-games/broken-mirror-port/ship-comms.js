/* Consent and conversation policy. NPC lives owns settlement; shared holders
   keep every item, credit and cargo commitment. No synthetic merchant stock. */
(()=>{
 'use strict';
 const {speak}=window.nativeCaptainVoices;
 const dialogue=window.nativeShipHailDialogue;
 const range=1800,tradeRange=350,qty=n=>Math.max(0,Number(n)||0);
 const key=ref=>`${ref.category}:${ref.id}:${ref.generation||0}`;
 function reference(target){
  if(!target?.entity||!['civilian','tug'].includes(target.category))return null;
  return {category:target.category,id:String(target.entity.id),generation:target.entity.lifeGeneration||0};
 }
 function resolve(s,ref){
  if(!s||!ref||!['civilian','tug'].includes(ref.category))return null;
  const t=window.nativeShipSystems.resolve(s,ref.category==='tug'?'tug:'+ref.id:ref.id,s.system);
  return t?.category===ref.category&&(t.entity.lifeGeneration||0)===(ref.generation||0)?t:null;
 }
 const time=s=>window.nativeSimulation.seconds(s);
 const contact=(s,ref)=>s.shipCommunications?.contacts?.[key(ref)]||{};
 // Relay only at a physical NPC-to-NPC hail selected by the life simulation.
 const rumorDay=s=>Math.max(1,Math.floor(Number(s.day)||1));
 function exchangeRumors(s,a,b){
  const contacts=s.shipCommunications?.contacts;
  if(!contacts||a===b||a.system!==b.system)return;
  const crewKey=ship=>key({category:'civilian',id:ship.id,generation:ship.lifeGeneration});
  const ka=crewKey(a),kb=crewKey(b);
  const fromA=contacts[ka]?.rumorLog||[],fromB=contacts[kb]?.rumorLog||[];
  function pass(sender,to,known,other){
   const report=known.slice().reverse().find(r=>r.path.length<6 && !r.path.includes(to) && !other.some(o=>o.id===r.id));
   if(!report)return;
   const recipient=contacts[to]||={};
   recipient.rumorLog=[...other.slice(-11),{...report,from:sender.name,previousFrom:report.from||'Your ship',previousDay:report.day,day:rumorDay(s),path:[...report.path,to]}];
  }
  pass(a,kb,fromA,fromB);pass(b,ka,fromB,fromA);
 }
 // Recall the last speaker's actual words on this channel, including ordinary
 // statements that were never classified as a rumor. Do not quote a prior recall.
 const recallWords=/^(?:wait |so |again )?(?:what (?:did|have) (i|you) (?:just |last )?(?:say|said|(?:tell|told) (you|me))|what was (?:it|that) (i|you) (?:just |last )?(?:said|told (you|me)))(?: just now| again)?$/;
 const normalizedWords=text=>text.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 function recallTurn(s,ref,message,contact){
  const match=recallWords.exec(normalizedWords(message));
  if(!match)return null;
  const player=(match[1]||match[3])==='i',recipient=match[2]||match[4];
  if(recipient && recipient!==(player?'you':'me'))return null;
  const history=chatHistory(s,ref);
  const previous=player?history.findLast(t=>!recallWords.test(normalizedWords(t.message)) &&
   !/\?\s*$/.test(t.message) && !/^(?:who|what|when|where|why|how|which|do you|does|did|can (?:i|you)|could (?:i|you)|are you|is it)\b/.test(normalizedWords(t.message))):history.at(-1);
  const words=player?(previous?.message||Object.values(contact.heardClaims||{}).at(-1)):previous?.text;
  return {text:words?(player?'You said, “':'I said, “')+words+'”':
   (player?"I didn't catch anything from you before that.":"I haven't said anything to you on this channel yet."),memory:contact.chat||{}};
 }
 function relayReply(c,message){
  const received=(c.rumorLog||[]).filter(r=>r.path.length>1);
  if(!received.length)return null;
  const q=message.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').trim();
  const asking=/^(?:any|heard|have you heard|what|who|where|when|how|did|is|was|can you|tell me|got)\b/.test(q);
  if(!asking||/\b(?:price|buy|sell|trade|offer|repair|course|destination|home|family|letters|song|debt)\b/.test(q))return null;
  const named=received.filter(r=>r.text.toLowerCase().split(/[^a-z0-9]+/).some(w=>w.length>=3 && !/^(?:the|was|are|heard|told|rumor|that|said|some|trader|pilot|captain|from|you|closing)$/.test(w) && q.split(' ').includes(w)));
  const active=received.find(r=>r.id===c.chat?.reportId);
  const generic=/\b(?:rumou?rs?|gossip|local news|heard anything|word around)\b/.test(q);
  if(!generic&&!active&&!named.length)return null;
  if(/\b(?:rumor|rumour|news|word|heard anything) (?:on|about) (?:the |a )?(?!that\b|it\b|this\b)\w+/.test(q) && !named.length)return null;
  const r=named.at(-1)||active||received.at(-1);
  const first=r.first,day='day '+r.day;
  let text;
  if(/\bwho told (?:them|him|her)\b/.test(q) && r.path.length>2)
   text=r.previousFrom+' told '+r.from+' on day '+r.previousDay+'. The original report came from you.';
  else if(/\b(?:originally|original source|start with|started|who told (?:them|him|her)|from me|my own|back to me|was (?:it|that) me)\b/.test(q))
   text='It started with you. You told '+first+' on day '+r.originDay+'. '+r.from+' passed it to us on '+day+'.';
  else if(/\b(?:confirm|proof|firsthand|yourself|believe|independent)\b/.test(q))
   text="I heard it from "+r.from+". I have no independent confirmation.";
  else if(/\b(?:when|how long|what day)\b/.test(q))text='We heard it from '+r.from+' on '+day+'.';
  else if(/\b(?:who|source|where did)\b/.test(q))text=r.from+' told us on '+day+'. The original transmission was yours.';
  else if(generic||named.length && /\b(?:heard|news|word|about)\b/.test(q))text=r.from+' passed this along on '+day+': “'+r.text+'” They traced it back to your ship.';
  if(!text)return null;
  return {text,memory:{topic:'relayedRumor',reportId:r.id}};
 }
 function ceasefireForRegion(s,system,government){return (s.shipCommunications?.ceasefires||[]).find(c=>c.government&&c.government===government&&c.system===system)||null;}
 function ceasefireFor(s,ship,category='civilian'){
  if(!s.shipCommunications?.ceasefires?.length||!ship||ship===s)return null;
  const defence=window.nativeFactionDefence,government=defence?.allegiance(ship),region=defence?.region(s,ship)??ship.system??s.system;
  return ceasefireForRegion(s,region,government)||(s.shipCommunications?.ceasefires||[]).find(c=>c.participants.some(r=>r.category===category&&r.id===String(ship.id)&&(r.generation||0)===(ship.lifeGeneration||0)))||null;
 }
 function fighting(s,ship,category='civilian'){
  if(ceasefireFor(s,ship,category))return false;
  if(ship.retaliationTargetId==='player'&&qty(ship.retaliationUntil)>time(s)||ship.factionResponse?.targetId==='player'&&!ship.factionResponse.collection||ship.commsHostility?.until>time(s))return true;
  if(s.factionDefence?.orders?.some(o=>String(o.shipId)===String(ship.id)&&o.targetId==='player'))return true;
  return (s.shipCommunications?.engagements||[]).some(r=>r.category===category&&r.id===String(ship.id)&&(r.generation||0)===(ship.lifeGeneration||0)&&r.until>time(s));
 }
 function hostile(s,ship,category='civilian'){return !ceasefireFor(s,ship,category)&&!!(fighting(s,ship,category)||window.nativeFactionDefence?.hostileToPlayer(s,ship));}
 function ceasefireScope(s,ref){
  const ship=resolve(s,ref)?.entity;if(!ship)return null;
  const defence=window.nativeFactionDefence,government=defence?.allegiance(ship)||null,order=s.factionDefence?.orders?.find(o=>String(o.shipId)===String(ship.id)&&o.targetId==='player');
  const system=order?.system??defence?.region(s,ship)??ship.system??s.system;
  const participants=[{...ref}];
  const candidates=new Map(window.nativeNpcLives.members(s).map(other=>[String(other.id),other]));
  for(const order of s.factionDefence?.orders||[])if(order.system===system&&order.targetId==='player'){const other=window.nativeNpcLives.find(s,order.shipId);if(other)candidates.set(String(other.id),other);}
  if(government)for(const other of candidates.values()){
   if(other===ship||other.playerOwned||defence.allegiance(other)!==government)continue;
   if((defence.region(s,other)??other.system)!==system&&!s.factionDefence?.orders?.some(o=>String(o.shipId)===String(other.id)&&o.system===system&&o.targetId==='player'))continue;
   participants.push({category:'civilian',id:String(other.id),generation:other.lifeGeneration||0});
  }
  return {id:`peace:${system}:${government||key(ref)}`,system,government,participants,at:time(s)};
 }
 function breakCeasefire(s,ship,category='civilian'){
  const ceasefire=ceasefireFor(s,ship,category);if(!ceasefire)return false;
  const data=s.shipCommunications;data.ceasefires=data.ceasefires.filter(c=>c.id!==ceasefire.id);data.peacePending=(data.peacePending||[]).filter(id=>id!==ceasefire.id);
  window.nativeFactionDefence?.invalidate?.(s);return true;
 }
 function firingAllowed(s,shooter,target){
  if(!target||!s.shipCommunications?.ceasefires?.length)return true;
  if((target.id==='player'||target.entity?.playerOwned)&&!shooter.entity?.playerOwned&&shooter.id!=='player'){
   const owner=window.nativeNpcPrometheus?.sourceOwner(shooter.id),ship=owner!=null?window.nativeNpcLives.find(s,owner):shooter.entity;
   return !ceasefireFor(s,ship,shooter.category);
  }
  if(shooter.id!=='player'&&(shooter.entity?.playerOwned||window.nativePrometheus?.isSource(shooter.id)))return !ceasefireFor(s,target.entity,target.category);
  return true;
 }
 function weaponFired(s,shooter,target){
  if(!target)return;
  const playerShot=!!(shooter.id==='player'||shooter.entity?.playerOwned||window.nativePrometheus?.isSource(shooter.id)),atPlayer=!!(target.id==='player'||target.entity?.playerOwned);
  if(playerShot===!!atPlayer)return;
  const actor=playerShot?target:shooter,carrier=window.nativeNpcPrometheus?.sourceOwner(actor.id),entity=carrier!=null?window.nativeNpcLives.find(s,carrier):actor.entity;
  const ref=reference({...actor,entity});if(!ref)return;
  if(playerShot)breakCeasefire(s,entity,ref.category);
  const data=s.shipCommunications||={version:1,contacts:{},history:[]};data.engagements=[...(data.engagements||[]).filter(r=>r.until>time(s)&&key(r)!==key(ref)),{...ref,until:time(s)+20}].slice(-32);
 }
 function status(s,ref){
  const target=resolve(s,ref),out={ok:false,target,range,tradeRange,contact:ref?contact(s,ref):{}};
  const fail=error=>({...out,error});
  if(!target)return fail('Select a ship to hail.');
  const ship=target.entity;out.name=ship.name||target.definition.name;out.disabled=ship.phase==='disabled';
  if(!(s.hull>0)||s.landed||s.journey||s.localCruise||s.arrivalApproach)return fail('Hail ships during local flight.');
  if(!(target.hull>0)||['destroyed','warp','arriving'].includes(ship.phase)||ship.journey)return fail('That ship is no longer answering this channel.');
  if(window.nativeShipCloak?.canTrack(s,{id:'player',entity:s},target)===false)return fail('The ship is outside sensor contact.');
  const player=window.nativeShipDefinitions.describe(s,s,{category:'player'});out.distance=Math.hypot(target.x-player.x,target.y-player.y);
  if(out.distance>range)return fail('Move within 1,800 units to hail this ship.');
  out.fighting=fighting(s,ship,ref.category);out.hostile=hostile(s,ship,ref.category);out.threatened=qty(out.contact.threatUntil)>time(s);
  out.terms=window.nativeCaptainTrust.terms(s,ship);
  out.tradeError=out.fighting?speak(ref, 'tradeFight'):out.hostile?speak(ref, 'tradeHostile'):out.threatened?speak(ref, 'tradeThreat'):ship.phase==='disabled'?speak(ref, 'tradeDisabled'):window.nativeNpcPrometheus?.active(ship)?speak(ref, 'theirSections'):window.nativePrometheus?.blockedTravel(s)?speak(ref, 'yourSections'):out.distance>tradeRange?speak(ref, 'tradeRange'):out.terms.tier==='closed'?speak(ref,'trustClosed'):'';
  return {...out,ok:true};
 }
 function faction(ship){
  const id=Number(ship.ownerGovernmentId),governments=window.VexedMirrorWorld.governments;
  if(!id)return 'Independent vessel';
  const entry=Array.isArray(governments)?governments.find(g=>g.id===id):governments?.[id];
  return (typeof entry==='string'?entry:entry?.name)||`Government ${id}`;
 }
 function opening(s,ref){
  const a=status(s,ref);if(!a.ok)return a;
  let text,topic={};
  if(a.fighting)text=speak(ref, 'static');
  else if(a.hostile)text=speak(ref, 'hostileOpen');
  else if(a.contact.extortionOffer?.until>time(s))text=speak(ref, 'offerStands');
  else if(a.threatened)text=speak(ref, 'threatOpen');
  else if(a.terms.personal){
   text=window.nativeCaptainTrust.reason(ref,a.terms);topic={topic:'trust'};
  }else{
   text=dialogue.greeting(s,ref);topic=dialogue.topic(s,ref);
   if(!a.tradeError&&!a.target.entity.playerOwned){
    const wanted='freight:'+dialogue.wantedFreight(ref,window.nativeSolEconomy.goods);
    const cargo=rows(s,ref,'sell').find(row=>!row.blocked&&(row.destinationKey||row.key)===wanted);
    if(cargo&&quoteRow(s,ref,a,cargo,'sell',1).maximum>0){
     text=dialogue.scan(cargo.name,ref);
     topic={topic:'cargo',key:cargo.key,product:wanted,name:cargo.name,direction:'sell'};
    }
   }
   if(a.terms.bias)text=window.nativeCaptainTrust.flagReason(ref,a.terms)+' '+text;
  }
  const account=window.nativeCaptainContracts?.assigned(s,ref);
  if(account)text=window.nativeCaptainContracts.summary(account.debt,s)+' Open our channel to pay.';
  return {...a,text,topic};
 }
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function strength(s,holder,category){
  const definition=window.nativeShipDefinitions.forEntity(s,holder,{category});let firepower=0;
  for(const entry of window.nativeShipEquipment.equipped(s,holder)){
   if((window.nativeShipEquipment.condition(entry.instance)??100)<=0)continue;
   const spec=window.nativeWeaponRules.weaponSpec(entry.weapon,window.nativeCombatShots.weaponVisual(entry.weapon).kind);
   firepower+=spec.damage/Math.max(.25,spec.recharge);
  }
  return {power:Math.max(1,qty(holder.hull)+qty(holder.shields)*.6+firepower*8),damage:clamp(1-qty(holder.hull)/Math.max(1,definition.hull),0,1),armed:firepower>0};
 }
 function threatAssessment(s,ref){
  const a=status(s,ref);if(!a.ok)return a;
  const ship=a.target.entity,player=strength(s,s,'player'),other=strength(s,ship,ref.category),traits=window.nativeCivilianCombatAI.traits(ship),attempts=qty(a.contact.threatCount);
  const ratio=player.power/other.power,overmatched=clamp((ratio-1)/2,0,1),confident=clamp((1-ratio)*1.3,0,1);
  const armed=ref.category==='civilian'&&other.armed&&ship.phase!=='disabled'&&ship.hull>a.target.definition.hull*.25;
  const attackChance=armed?clamp(.15+traits.aggression*.28+confident*.24+Math.min(8,attempts)*.055-other.damage*.25-overmatched*.18,.025,.88):0;
  const surrenderChance=clamp(.18+traits.caution*.2+other.damage*.43+overmatched*.34-traits.aggression*.08+Math.min(5,attempts)*.025,.08,.97);
  return {...a,ratio,damage:other.damage,attackChance,surrenderChance};
 }
 function surrenderRows(s,ref){
  const target=resolve(s,ref);if(!target)return [];
  const rows=window.nativeFleetTransfers.items(s,target.entity).filter(r=>!r.blocked&&r.key!=='supply:latinum'&&r.key!=='supply:deuranium').map(r=>({...r}));
  for(const row of rows){if(row.key==='freight:hold')row.surrenderField='cargo';if(row.key==='freight:ore')row.surrenderField='oreHold';}
  if(ref.category==='tug'&&target.entity.tons>0)rows.push({key:'assigned-freight',destinationKey:'freight:'+target.entity.good,name:window.nativeSolEconomy.goods[target.entity.good],amount:target.entity.tons,unit:' t',mass:1,surrenderField:'tons'});
  return rows;
 }
 function offerText(offer){
  const parts=[];if(offer.item)parts.push(`${Number(offer.item.quantity.toFixed(3)).toLocaleString()}${offer.item.unit||''} ${offer.item.name}`);if(offer.credits>0)parts.push(`${Number(offer.credits.toFixed(3)).toLocaleString()} latinum`);return parts.join(' and ');
 }
 function demand(s,ref,a,amount){
  const ship=a.target.entity,assessment=threatAssessment(s,ref),count=qty(a.contact.threatCount)+1;
  if(window.nativeWeaponRules.playerOwned(s,ship))return {text:speak(ref, 'ownCrew'),patch:{},attack:false};
  let seed=a.contact.threatSeed;
  if(!Number.isInteger(seed)){seed=2166136261;for(const c of key(ref)+':'+a.name)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;}
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const roll=seed/4294967296,patch={tradeApproved:false,threatUntil:time(s)+120,threatCount:count,threatSeed:seed,extortionOffer:null};
  if(a.hostile||roll<assessment.attackChance)return {text:ref.category==='civilian'&&assessment.attackChance>0?speak(ref, 'engage'):speak(ref, 'orders'),patch,attack:ref.category==='civilian'&&assessment.attackChance>0};
  const stock=surrenderRows(s,ref),credits=funds(ship),fraction=clamp(.12+assessment.damage*.18+Math.max(0,assessment.ratio-1)*.07+Math.min(8,count-1)*.055,.12,.75);
  // A demand keeps an existing offer unless the crew chooses to increase it,
  // refuse it or fight. Nothing is removed before explicit acceptance.
  if((roll-assessment.attackChance)/Math.max(.01,1-assessment.attackChance)<assessment.surrenderChance&&(stock.length||credits>0)){
   const row=stock.find(r=>!r.equipment)||stock[0];
   let item=null;if(row){const amount=row.equipment?1:Math.min(row.amount,Math.max(Math.min(1,row.amount),Math.floor(row.amount*fraction*1000)/1000));item={key:row.key,name:row.name,unit:row.unit||'',quantity:amount};}
   if(amount>0)item=null;
   const offeredCredits=Math.min(amount>0?amount:Infinity,credits,Math.max(Math.min(1,credits),Math.floor(credits*fraction)));
   const offer={id:key(ref)+':demand:'+count,at:time(s),until:time(s)+120,item,credits:offeredCredits};
   if(!item && !offeredCredits)return {text:speak(ref,'nothingLeft'),patch,attack:false};
   patch.extortionOffer=offer;
   return {text:speak(ref, 'surrender', offerText(offer)),patch,attack:false};
  }
  return {text:stock.length||credits>0?speak(ref, 'refuse'):speak(ref, 'nothingLeft'),patch,attack:false};
 }
 function offerStatus(s,ref,id){
  const a=status(s,ref);if(!a.ok)return a;
  const offer=a.contact.extortionOffer,out={offer,target:a.target,ok:false};
  if(!offer||id&&offer.id!==id)return {...out,error:'That offer is no longer available.'};
  out.summary=offerText(offer);
  if(offer.until<=time(s))return {...out,error:'The offer has expired. Hail them and demand a new one.'};
  if(a.hostile)return {...out,error:'They are hostile and have withdrawn their offer.'};
  if(a.distance>tradeRange)return {...out,error:'Move within 350 units to take the offer.'};
  if(window.nativePrometheus?.blockedTravel(s)||window.nativeNpcPrometheus?.active(a.target.entity))return {...out,error:'Rejoin separated hull sections before transporting an offer.'};
  const row=offer.item?surrenderRows(s,ref).find(r=>r.key===offer.item.key):null;
  if(offer.item&&(!row||row.amount<offer.item.quantity))return {...out,error:'Those offered goods are no longer aboard. Demand a new offer.'};
  if(offer.credits>funds(a.target.entity))return {...out,error:'The offered credits are no longer available. Demand a new offer.'};
  const free=Math.max(0,window.nativeShipDefinitions.forEntity(s,s).cargo-window.nativeShipEquipment.cargoUsed(s)),amount=offer.item?Math.min(offer.item.quantity,row.mass?free/row.mass:offer.item.quantity):0;
  if(!(amount>0)&&!(offer.credits>0))return {...out,error:'Your cargo hold is full. Free space before taking this offer.'};
  return {...out,ok:true,row,quantity:amount,credits:offer.credits,partial:!!offer.item&&amount<offer.item.quantity};
 }
 function respond(s,ref,action,save,message,hint){
  const a=status(s,ref);if(!a.ok)return a;
  const ship=a.target.entity;let text,patch={},attack=false,peace=null,accepted=false;
  const journalBefore=ship.captainJournal,trustBefore=ship.captainTrust,traitsBefore=ship.crewTraits,hostilityBefore=ship.commsHostility;
  const contracts=window.nativeCaptainContracts;
  if(action==='collect-note')return window.nativeDebtNotes.collect(s,a,message,save||(()=>window.nativeSaveStorage.write(s)));
  if(['pay-debt','collect-bounty','redeem-bounty','surrender-bounty','abandon-bounty','visit-debt','defer-debt'].includes(action))
   return contracts?.operate(s,ref,a,action,message,save)||{ok:false,error:'No agreement available.'};
  if(action==='accept-card'&&a.contact.deal?.kind==='amendment')
   return contracts.operate(s,ref,a,'accept-amendment',message,save);
  if(action==='accept-card'&&a.contact.deal?.kind==='bountyChange')
   return contracts.operate(s,ref,a,'accept-bounty-change',message,save);
  let turn=null,settlement=null;
  const cardAction=action==='accept-card'||action==='cancel-card';
  if(cardAction){
   if(!a.contact.deal || typeof message!=='string' || message!==a.contact.cardId)return {ok:false,error:'That trade card is no longer open.'};
   if(action==='accept-card'){
    try{
     const deal=a.contact.deal;
     if(['fundNote','bequest'].includes(deal.kind)){if(a.tradeError)throw Error(a.tradeError);}
     else if(deal.kind==='bounty')contracts.validateJob(s,ref,a,deal.job);
     else{
      if(deal.kind==='credit')contracts.validateCredit(a,deal,s);
      window.nativeCaptainBargaining.validate(s,ref,a,deal);
     }
     settlement=deal;
    }
    catch(error){text=error.message;}
   }
   patch.deal=null;
   if(settlement?.kind==='bounty')text='Commission accepted. '+contracts.objective(settlement.job);
   text=text||(settlement?'Transfer complete. '+window.nativeCaptainBargaining.terms(settlement):'Trade canceled.');
  }
  if(action==='rehail'){
   if(!(a.contact.quietUntil>time(s)))return {ok:true};
   const aggressive=ref.category==='civilian' && !ship.playerOwned && !a.disabled && !a.fighting &&
    !ceasefireFor(s,ship,ref.category) && window.nativeCivilianCombatAI.traits(ship).aggression>=0.55 && threatAssessment(s,ref).attackChance>0;
   attack=aggressive && !!a.contact.hailWarning;
   text=attack?'I warned you. Weapons free.':aggressive?'Keep this to business. Call again before I finish this watch and I will open fire.':'Business only. What are you offering?';
   patch.hailWarning=aggressive;
   if(attack){
    ship.commsHostility={version:1,until:time(s)+90,sourceId:'player',pending:true};
    patch.quietUntil=0;
   }
  }
  if(action==='chat'){
   if(typeof message!=='string'||!message.trim()||message.length>window.nativeCaptainConversation.limit)return {ok:false,error:'Enter a message of 1–240 characters.'};
   message=message.trim();
   const perspectives=window.nativeCaptainPerspectives;
   const classified=perspectives?.classify(message);
   const conversational=!a.hostile&&!a.threatened&&!ship.playerOwned;
   const personal=conversational && !a.disabled && window.nativeCaptainSocial.conversationStyle(ref)==='talkative';
   const subject=conversational ? perspectives?.currentQuestion(message) || message : message;
   const follow=perspectives?.followup(a,subject);
   const question=(conversational && perspectives?.contextualQuestion(follow,a.contact)) || subject;
   turn=(conversational && recallTurn(s,ref,subject,a.contact)) ||
    (conversational && !a.disabled && window.nativeCaptainSocial.focusedTurn?.(ref,a,subject)) ||
    (conversational && (perspectives?.definitionReply(follow,a) || perspectives?.historyFollowup(follow,a))) || (conversational && relayReply(a.contact,question)) || perspectives?.knowledge(ref,a,question,follow) || (personal && perspectives?.account(ref,a,question)) ||
    window.nativeCaptainSocial.personalTurn(ref,a,question,follow) || window.nativeCaptainConversation.answer(s,ref,a,question,hint);
   if(personal && classified && turn.unrecognized)turn=perspectives.conversationalReply(classified,a)||turn;
   if(follow){
    const update=perspectives.threadUpdate(a.contact,turn,follow);
    if(update){patch.hailThreads=update.trail;patch.lastTurnRelation=update.relation;}
   }
   if(classified)patch.lastDialogueAct=classified.act;
   if(turn.heardClaim){
    const claims=Object.entries(a.contact.heardClaims||{}).filter(([id])=>id!==turn.heardClaim.id);
    if(turn.heardClaim.id.startsWith('report:')){
     const log=a.contact.rumorLog||[],id=turn.heardClaim.id;
     if(!log.some(r=>r.id===id))patch.rumorLog=[...log.slice(-11),{id,text:turn.heardClaim.text,first:a.name,originDay:rumorDay(s),day:rumorDay(s),path:[key(ref)]}];
    }
    patch.heardClaims=Object.fromEntries([...claims.slice(-11),[turn.heardClaim.id,turn.heardClaim.text]]);
   }
   if(turn.memory?.topic==='cargo' && turn.memory.name)patch.lastQuotedGood=turn.memory.name;
   else if(/bars per (?:ton|unit)|bars? (?:each|a ton)/i.test(turn.text||'')){
    const quoted=window.nativeSolEconomy.goods.find(name=>turn.text.toLowerCase().includes(name.toLowerCase()));
    if(quoted)patch.lastQuotedGood=quoted;
   }
   if(turn.socialStory)patch.socialStory=turn.socialStory;
   if(turn.personalQuestions)patch.personalQuestions=turn.personalQuestions;
   if(turn.endHail){
    if(!(a.contact.quietUntil>time(s)))patch.hailWarning=false;
    patch.quietUntil=time(s)+120;
    patch.personalQuestions=0;
   }
   if(turn.deal){patch.personalQuestions=0;patch.quietUntil=0;patch.hailWarning=false;}
   if(turn.refuseDebt){
    const owed=contracts.assigned(s,ref);
    return contracts.operate(s,ref,a,'defer-debt',owed?.debt.id,save,message);
   }
   action=turn.action||'chat';
  }
  if(action==='threaten'&&a.fighting)return {ok:false,error:'Use Apologize to ask for a ceasefire while fighting.'};
  if(action==='rehail'){ /* Contact policy already applied above. */ }
  else if(cardAction){ /* Handled above using the displayed card ID. */ }
  else if(action==='chat')text=turn.text;
  else if(action==='greet'){
   text=a.hostile?speak(ref, 'hostileGreet'):a.threatened?speak(ref, 'threatGreet'):dialogue.greeting(s,ref);
   if(!a.hostile&&!a.threatened){
    if(a.terms.personal||a.terms.bias)text=window.nativeCaptainTrust.reason(ref,a.terms)+' '+text;
    patch={greeted:true};
   }
  }else if(action==='work'){
   text=window.nativeCaptainSocial.duty(ref,ship,'').text;
  }else if(action==='trade'){
   text=a.tradeError||speak(ref, 'tradeYes');
   if(!a.tradeError)patch={tradeApproved:true,personalQuestions:0,quietUntil:0,hailWarning:false};
  }else if(action==='apologize'){
   if(!a.fighting)return {ok:false,error:'You are not currently fighting this ship.'};
   const assessment=threatAssessment(s,ref),traits=window.nativeCivilianCombatAI.traits(ship),attempts=qty(a.contact.apologyCount);
   const seed=(Math.imul(Number.isInteger(a.contact.apologySeed)?a.contact.apologySeed:193561+Number(ref.id||0),1664525)+1013904223)>>>0;
   const chance=clamp(.5+traits.caution*.25-traits.aggression*.22+assessment.damage*.2+clamp(assessment.ratio-1,0,1)*.1-Math.min(6,qty(a.contact.threatCount))*.035-Math.min(4,qty(a.contact.acceptedDemands))*.07-Math.min(5,attempts)*.04,.05,.9);
   accepted=seed/4294967296<chance;patch={apologySeed:seed,apologyCount:attempts+1,tradeApproved:false};
   if(accepted){peace=ceasefireScope(s,ref);Object.assign(patch,{threatUntil:0,extortionOffer:null});text=speak(ref, 'accepted');}
   else text=speak(ref, 'rejected');
  }else if(action==='threaten'){
   ({text,patch,attack}=demand(s,ref,a,turn?.demandAmount));
   if(attack)ship.commsHostility={version:1,until:time(s)+90,sourceId:'player',pending:true};
  }else return {ok:false,error:'Choose a communication option.'};
  const previous=s.shipCommunications;
  const next=JSON.parse(JSON.stringify(previous||{version:1,contacts:{},history:[]}));next.contacts||={};next.history||=[];
  if(peace){next.ceasefires=[...(next.ceasefires||[]).filter(c=>c.id!==peace.id),peace].slice(-24);next.peacePending=[...new Set([...(next.peacePending||[]),peace.id])];}
  if(attack){const oldPeace=ceasefireFor(s,ship,ref.category);if(oldPeace){next.ceasefires=next.ceasefires.filter(c=>c.id!==oldPeace.id);next.peacePending=(next.peacePending||[]).filter(id=>id!==oldPeace.id);}}
  if(action==='threaten'||action==='apologize'){
   const account=action==='threaten'?'You threatened my crew over an open channel.':accepted?'You asked for a ceasefire. I agreed.':'You asked for a ceasefire. I turned you down.';
   if(action!=='threaten'||patch.threatCount)window.nativeCaptainExperiences?.recordPlayer(s,ship,action,ship.system,time(s),account);
  }
  let undoBargain;
  if(['fundNote','bequest'].includes(settlement?.kind)){
   try{undoBargain=window.nativeDebtNotes.sign(s,ship,a,settlement);}catch(error){return {ok:false,error:error.message};}
   text=settlement.kind==='fundNote'?'Funds transferred. Their signed IOU is in your inventory.':'Inheritance recorded on the original note.';
  }else if(settlement?.kind==='bounty'){
   const credits=ship.credits;
   ship.credits-=settlement.job.reward;
   undoBargain=()=>{ship.credits=credits;};
   next.bounty={...settlement.job,id:a.contact.cardId};
  }else if(settlement){
   if(settlement.kind==='credit')patch.debt=contracts.recordSale(s,ref,a,settlement);
   try{undoBargain=window.nativeCaptainBargaining.settle(s,ref,a,settlement);}
   catch(error){return {ok:false,error:error.message};}
   if(settlement.take.some(l=>l.key.startsWith('iou:p:'))){
    next.contacts=JSON.parse(JSON.stringify(s.shipCommunications.contacts));next.hunts=s.shipCommunications.hunts;
   }
   patch.lastBargain=settlement;
   if(settlement.kind==='favor')patch.giftPaid=(a.contact.giftPaid||0)+settlement.take[0].n;
   window.nativeCaptainExperiences?.recordPlayer(s,ship,settlement.kind==='favor'?'gift':'trade',ship.system,time(s),text);
  }
  if(turn && Object.hasOwn(turn,'deal'))patch.deal=turn.deal;
  if(action==='threaten')patch.deal=null;
  let card;
  if(Object.hasOwn(patch,'deal')){
   const last=next.history.find(entry=>entry.card?.id===a.contact.cardId && entry.ship===key(ref) && entry.card);
   if(last)last.card.status=settlement?.kind==='bounty'||settlement?.kind==='credit'?'Accepted':settlement?'Completed':action==='accept-card'?'Unavailable':action==='cancel-card'||turn?.canceled?'Canceled':'Replaced';
   patch.cardId=null;
   if(patch.deal){
    patch.cardSequence=(a.contact.cardSequence||0)+1;
    patch.cardId=key(ref)+':trade:'+patch.cardSequence;
    card={id:patch.cardId,status:'Open',deal:patch.deal};
   }
  }
  if(turn?.tradeDraft)patch.tradeDraft=turn.tradeDraft;
  else if(a.contact.tradeDraft && (Object.hasOwn(patch,'deal') || turn?.memory?.topic==='cargo'))patch.tradeDraft=null;
  if(turn?.home)patch.home=turn.home;
  if(action==='greet'&&!a.hostile&&!a.threatened)patch.chat=dialogue.topic(s,ref);
  else if(turn)patch.chat=turn.memory;
  else if(action==='work')patch.chat={topic:'duty'};
  next.contacts[key(ref)]={...(next.contacts[key(ref)]||a.contact),...patch,lastContactAt:time(s)};
  if(attack)next.combatPending=[...(next.combatPending||[]).filter(r=>key(r)!==key(ref)),{...ref}];
  next.history.push({at:time(s),ship:key(ref),name:a.name,action,text,...(turn?{message}:{}),...(card?{card}:{}),...(turn?.proposal?{proposal:turn.proposal}:{})});next.history=next.history.slice(-40);
  s.shipCommunications=next;
  try{const written=(save||(()=>window.nativeSaveStorage.write(s)))();if(!written?.ok)throw Error(written?.error||'Unable to save this communication.');}
  catch(error){undoBargain?.();if(trustBefore===undefined)delete ship.captainTrust;else ship.captainTrust=trustBefore;if(journalBefore===undefined)delete ship.captainJournal;else ship.captainJournal=journalBefore;if(previous===undefined)delete s.shipCommunications;else s.shipCommunications=previous;if(traitsBefore===undefined)delete ship.crewTraits;else ship.crewTraits=traitsBefore;if(hostilityBefore===undefined)delete ship.commsHostility;else ship.commsHostility=hostilityBefore;return {ok:false,error:error.message};}
  if(peace)window.nativeCivilianTraffic.applyCeasefires(s);
  if(ref.category==='civilian')window.nativeCivilianTraffic.hail(s,ship,text);
  return {ok:true,text,attack,endHail:!!(turn?.endHail||turn?.endConversation),apology:action==='apologize',accepted,trade:action==='trade'&&!a.tradeError,refused:action==='trade'&&!!a.tradeError};
 }
 function rows(s,ref,direction='buy'){
  const target=resolve(s,ref);if(!target)return [];
  const holder=direction==='buy'?target.entity:s;
  const out=window.nativeFleetTransfers.items(s,holder).filter(r=>(r.destinationKey||r.key)!=='supply:latinum').map(r=>({...r}));
  out.push(...(window.nativeDebtNotes?.rows(s,holder)||[]));
  if(holder!==s){
   const committed=holder.task?.status==='active'||!!s.civilianTraffic?.life?.reservations?.[holder.task?.id];
   for(const r of out){
    if(committed&&['freight:hold','freight:ore'].includes(r.key))r.blocked='Reserved for this ship\'s current assignment.';
    if(r.key==='supply:deuranium')r.blocked='Reserved for this crew\'s repairs.';
   }
   if(holder.tons>0)out.push({key:'assigned-freight',name:window.nativeSolEconomy.goods[holder.good]||'Assigned freight',amount:holder.tons,unit:' t',blocked:'Reserved delivery cargo is not for sale.'});
  }
  const trust=window.nativeCaptainTrust,terms=trust.terms(s,target.entity);
  return out.map(r=>({...r,available:trust.available(r,direction,terms),unitPrice:unitPrice(r,direction,terms)}));
 }
 function unitPrice(row,direction,terms){
  const [kind,id]=(row.destinationKey||row.key).split(':');let base=0;
  if(row.note)base=row.face*.75;
  else if(row.equipment){base=qty(row.model.price)*(.25+.75*(window.nativeShipEquipment.condition(row.instance)??100)/100);base*=1+Math.max(0,(Number(row.instance.grade)||1)-1)*.15;}
  else if(kind==='freight')base=window.nativeNpcLives.tradePrices[Number(id)]||0;
  else if(kind==='mineral')base=window.nativeRegionalMinerals.ores[id]?.value||0;
  else if(kind==='supply')base={antimatter:30,dilithium:32,deuranium:55,food:16}[id]||0;
  return window.nativeCaptainTrust.price(base,direction,terms);
 }
 function funds(ship){return Math.max(0,qty(ship.credits)-Math.max(qty(ship.fundsReserved),ship.task?.status==='active'&&!ship.cargo?qty(ship.task.requirements?.credits):0));}
 function quote(s,ref,{direction='buy',key:itemKey,quantity=1}={}){
  const a=status(s,ref);if(!a.ok)return a;
  if(a.tradeError)return {ok:false,error:a.tradeError};
  if(!a.contact.tradeApproved)return {ok:false,error:'Ask this captain to trade first.'};
  if(!['buy','sell'].includes(direction))return {ok:false,error:'Choose Buy or Sell.'};
  const row=rows(s,ref,direction).find(r=>r.key===itemKey);if(!row)return {ok:false,error:'That item is no longer aboard.'};
  return quoteRow(s,ref,a,row,direction,quantity);
 }
 // A spoken price never authorizes a transfer. Settlement still requires quote().
 function previewQuote(s,ref,direction,itemKey){
  const a=status(s,ref);
  if(!a.ok||a.tradeError)return {ok:false,error:a.error||a.tradeError};
  const row=rows(s,ref,direction).find(entry=>entry.key===itemKey);
  return row?quoteRow(s,ref,a,row,direction,1):{ok:false,error:'That lot is gone.'};
 }
 function chatHistory(s,ref){return (s.shipCommunications?.history||[]).filter(turn=>turn.ship===key(ref)&&turn.message);}
 function quoteRow(s,ref,a,row,direction,quantity){
  const holder=a.target.entity,from=direction==='buy'?holder:s,to=direction==='buy'?s:holder;
  const reserved=to!==s?(ref.category==='tug'?Math.max(0,qty(holder.assignment?.tons)-qty(holder.tons)):holder.task?.status==='active'&&!holder.cargo?qty(s.civilianTraffic?.life?.reservations?.[holder.task.id]?.tons):0):0;
  const free=Math.max(0,window.nativeShipDefinitions.forEntity(s,to).cargo-window.nativeShipEquipment.cargoUsed(s,to)-reserved);
  const mass=row.mass&&!(to===s&&s.devMode&&row.destinationKey==='supply:deuranium')?row.mass:0;
  const balance=direction==='buy'?qty(s.latinum):funds(holder),maximum=Math.max(0,Math.min(row.available,mass?free/mass:row.amount,balance/row.unitPrice));
  const out={row,holder,from,to,quantity,maximum:row.equipment?Math.floor(maximum):Math.floor(maximum*1000)/1000,free,total:row.unitPrice*quantity,direction};
  if(row.blocked)return {...out,ok:false,error:row.blocked};
  if(!Number.isFinite(quantity)||quantity<=0||(row.equipment||row.note)&&quantity!==1)return {...out,ok:false,error:'Choose a positive quantity.'};
  if(quantity>row.amount)return {...out,ok:false,error:'That quantity is no longer aboard.'};
  if(quantity>row.available)return {...out,ok:false,error:speak(ref,'trustKeep')};
  if(out.total>balance)return {...out,ok:false,error:direction==='buy'?speak(ref, 'poorPlayer'):speak(ref, 'poorShip')};
  if(mass&&quantity*mass>free)return {...out,ok:false,error:speak(ref, 'holdFull')};
  return {...out,ok:true};
 }
 window.nativeShipComms=Object.freeze({exchangeRumors,range,tradeRange,reference,resolve,status,faction,opening,respond,rows,quote,previewQuote,chatHistory,funds,threatAssessment,surrenderRows,offerStatus,offerText,fighting,ceasefireFor,ceasefireForRegion,breakCeasefire,firingAllowed,weaponFired});
})();
