/* Local communications and the same direct Buy / Sell flow as planet markets. */
(()=>{
 'use strict';
 const dialogue=window.nativeShipHailDialogue;
 const api=()=>window.nativeShipComms,fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:3});
 const panel=document.createElement('section');panel.id='ship-comms';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','ship-comms-title');
 panel.innerHTML=`<div class="comms-console"><header><div><small data-comms-heading>SUBSPACE COMMUNICATIONS</small><h2 id="ship-comms-title"></h2><p data-comms-identity></p></div><div class="comms-header-actions"><button type="button" data-comms-back hidden>← Conversation</button><button type="button" data-comms-close>End hail <kbd>Esc</kbd></button></div></header>
 <div class="comms-body"><aside><div class="comms-ship"><canvas data-ship-preview role="img" aria-label="Contacted ship"></canvas><span>CHANNEL OPEN</span></div><p data-comms-contact></p></aside>
 <main><section class="comms-conversation"><div class="comms-log" role="log" aria-live="polite" aria-label="Crew reply"></div><section class="comms-offer" hidden aria-label="Surrender offer"><div><small>THEIR OFFER</small><strong data-comms-offer-items></strong><p data-comms-offer-status></p></div><button type="button" data-comms-take-offer>Take offer</button></section><nav aria-label="Communication options"><button type="button" data-comms-action="greet">Greet</button><button type="button" data-comms-action="work">Ask about their work</button><button type="button" data-comms-action="trade">Request trade</button><button type="button" data-comms-action="threaten"><span data-comms-threat-label>Threaten</span><small>May fight or surrender</small></button></nav></section>
 <section class="comms-chat" aria-label="Talk to the captain" hidden><div class="comms-transcript" role="log" aria-live="polite" aria-label="Conversation history"></div><form class="comms-compose"><input data-chat-input aria-label="Message to the captain" placeholder="Message the captain…" maxlength="240" autocomplete="off" enterkeyhint="send"><button type="submit">Send</button></form></section>
 <section class="comms-trade" hidden><div class="encounter-trade-top"><div><strong data-comms-wallet></strong><span> latinum</span><small data-comms-hold></small></div><div class="comms-captain-funds"><span>Their funds</span><strong data-comms-funds></strong></div></div>
 <div class="comms-market-tools"><div class="encounter-service-tabs" role="group" aria-label="Trade items"><button type="button" data-comms-category="goods" aria-pressed="true">Goods</button><button type="button" data-comms-category="equipment" aria-pressed="false">Equipment</button></div><div class="encounter-trade-quantity" role="group" aria-label="Trade quantity"><span>Units</span><button type="button" data-comms-quantity="1" aria-pressed="true">1</button><button type="button" data-comms-quantity="5" aria-pressed="false">5</button><button type="button" data-comms-quantity="10" aria-pressed="false">10</button><button type="button" data-comms-quantity="max" aria-pressed="false">Max</button></div></div>
 <div class="comms-items encounter-trade-list" role="group" aria-label="Trade goods"></div><div class="comms-pages encounter-service-pages"><button type="button" data-comms-page="previous" aria-label="Previous items">←</button><span data-comms-page-label></span><button type="button" data-comms-page="next" aria-label="Next items">→</button></div></section></main></div><footer><p class="comms-notice" role="status"></p><button type="button" data-comms-talk>Talk to captain</button></footer></div>`;
 document.body.append(panel);
 const launch=document.createElement('button');launch.id='hailBtn';launch.type='button';launch.hidden=true;launch.textContent='Hail ship [Ctrl]';launch.setAttribute('aria-haspopup','dialog');document.querySelector('.game-actions').append(launch);
 const $=selector=>panel.querySelector(selector),log=$('.comms-log'),trade=$('.comms-trade'),manifest=$('.comms-items');
 $('.comms-conversation nav').insertAdjacentHTML('beforeend','<button type="button" data-comms-help hidden>Help ship<small>Use your repair DOTs and deuranium</small></button><button type="button" data-comms-raid hidden>Raid ship<small>Take cargo, supplies and equipment</small></button>');
 $('.comms-offer').insertAdjacentHTML('afterend','<section class="comms-assistance" hidden aria-label="Repair assistance"><div><small>YOUR REPAIR OFFER</small><strong data-comms-help-cost></strong><p data-comms-help-detail></p></div><button type="button" data-comms-confirm-help>Launch repairs</button></section>');
 const chartsTab=document.createElement('button');chartsTab.type='button';chartsTab.dataset.commsCategory='charts';chartsTab.setAttribute('aria-pressed','false');chartsTab.textContent='Star maps';$('[aria-label="Trade items"]').append(chartsTab);
 let bridge=null,ref=null,state=null,previousFocus=null,background=[],category='goods',units=1,page=0,resizeFrame=0,reviewingHelp=false;
 const gate=()=>dispatchEvent(new CustomEvent('native-flightgatechange',{detail:{at:performance.now()}}));
 function reply(speaker,text){const entry=document.createElement('p'),label=document.createElement('strong'),body=document.createElement('span');label.textContent=speaker;body.textContent=text;entry.append(label,body);log.replaceChildren(entry);}
 function notice(text){$('.comms-notice').textContent=text||'';}
 // Quote previews yield to purchases, errors and other transaction feedback.
 function previewReply(button,getText,onLeave){
  let spoken='',previous='';
  const show=()=>{
   const text=getText();if(!text||text===spoken)return;
   previous=$('.comms-notice').textContent;spoken=text;notice(text);
  };
  const leave=()=>{
   if(spoken&&$('.comms-notice').textContent===spoken)notice(onLeave||previous);
   spoken='';
  };
  button.onpointerenter=show;button.onpointerleave=leave;
  button.onfocus=show;button.onblur=leave;
 }
 const chat=$('.comms-chat'),transcript=$('.comms-transcript'),input=$('[data-chat-input]');
 function bubble(speaker,text,player=false){
  const entry=document.createElement('p'),label=document.createElement('strong'),body=document.createElement('span');
  entry.className=player?'outgoing':'incoming';label.textContent=speaker;body.textContent=text;entry.append(label,body);transcript.append(entry);
 }
 let chatSession=0, waiting=false, chatOpening=null;
 function resetChat(){
  chatSession++;waiting=false;input.readOnly=false;
 }
 const reviewRepairs=document.createElement('button');
 reviewRepairs.type='button';reviewRepairs.textContent='Review repair assistance';reviewRepairs.hidden=true;
 chat.append(reviewRepairs);
 reviewRepairs.onclick=()=>{
  showTrade(false);reviewingHelp=true;renderOffer();
  const confirm=$('[data-comms-confirm-help]');
  (confirm.disabled?$('[data-comms-help]'):confirm).focus();
 };
 function syncRepairReview(status){
  reviewRepairs.hidden=!(status.disabled && status.contact.chat?.topic==='shipAssistance' && status.contact.chat.stage==='review');
 }
 function tradeCard(deal,title,status,id){
  const node=document.createElement('article');
  node.className='comms-trade-card'+(title==='Your offer'?' sent':'');
  node.setAttribute('aria-label',title);
  const heading=document.createElement('h3');
  heading.textContent=title;node.append(heading);
  const details=document.createElement('dl');
  for(const [label,legs] of [['You give',deal.give],['You receive',deal.take]]){
   const term=document.createElement('dt'),value=document.createElement('dd');
   term.textContent=label;value.textContent=window.nativeCaptainBargaining.list(legs)||'Nothing';
   details.append(term,value);
  }
  if(deal.kind==='credit'){
   const term=document.createElement('dt'),value=document.createElement('dd');
   term.textContent='Deferred payment';value.textContent=deal.due+' bars. '+(deal.conditions||'Due next hail.');details.append(term,value);
  }
  if(['bounty','bountyChange','amendment','fundNote','bequest'].includes(deal.kind)){
   const desc=document.createElement('p');desc.textContent=window.nativeCaptainBargaining.terms(deal);node.append(desc);
  }else node.append(details);
  if(status==='Open'){
   const actions=document.createElement('div');actions.className='comms-card-actions';
   for(const [label,action] of [[deal.kind==='bounty'?'Accept contract':['amendment','bountyChange','fundNote','bequest'].includes(deal.kind)?'Accept terms':'Accept trade','accept-card'],['Cancel','cancel-card']]){
    const button=document.createElement('button');button.type='button';button.textContent=label;
    button.dataset.cardAction=action;button.dataset.cardId=id;
    button.onclick=()=>{
     if(waiting||chat.hidden||!node.isConnected)return;
     const result=api().respond(state,ref,action,bridge.save,id);
     if(result.ok)bridge.refresh();
     drawTranscript();renderOffer();notice(result.text||result.error);
     input.focus();
    };
    actions.append(button);
   }
   node.append(actions);
  }else{
   const tag=document.createElement('small');tag.textContent=status;node.append(tag);
  }
  transcript.append(node);
 }
 function drawTranscript(){
  const history=api().chatHistory(state,ref),current=api().status(state,ref).contact;
  transcript.replaceChildren();
  if(chatOpening?.ok)bubble(chatOpening.name,chatOpening.text);
  for(const turn of history){
   bubble('You',turn.message,true);
   if(turn.proposal)tradeCard(turn.proposal,'Your offer','Sent');
   bubble(turn.name,turn.text);
   if(turn.card)tradeCard(turn.card.deal,'Trade with '+turn.name,turn.card.id===current.cardId?'Open':turn.card.status==='Open'?'Replaced':turn.card.status,turn.card.id);
  }
  if(current.deal && current.cardId && !history.some(t=>t.card?.id===current.cardId))
   tradeCard(current.deal,'Current trade','Open',current.cardId);
  for(const info of window.nativeCaptainContracts?.panels(state,ref)||[]){
   const node=document.createElement('article'),title=document.createElement('h3'),body=document.createElement('p');
   node.className='comms-trade-card';title.textContent=info.title;body.textContent=info.text;node.append(title,body);
   const actions=document.createElement('div');actions.className='comms-card-actions';
   function button(label,action){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.accountAction=action;
    b.onclick=()=>{
     if(waiting||!node.isConnected)return;
     const result=api().respond(state,ref,action,bridge.save,action==='chat'?'Could I have more time to pay?':info.id);
     if(result.ok)bridge.refresh();drawTranscript();renderOffer();notice(result.text||result.error);input.focus();
    };actions.append(b);
   }
   if(info.action)button(info.button,info.action);
   if(info.action==='pay-debt')button('Ask for more time','chat');
   node.append(actions);transcript.append(node);
  }
  transcript.scrollTop=transcript.scrollHeight;
 }
 function showChat(){
  resetChat();
  window.nativeCaptainIntents.warm();
  syncRepairReview(api().status(state,ref));
  chatOpening=api().chatHistory(state,ref).length?null:api().opening(state,ref);
  drawTranscript();
  chat.hidden=false;trade.hidden=true;$('.comms-conversation').hidden=true;
  $('[data-comms-talk]').hidden=true;$('[data-comms-back]').hidden=false;
  $('[data-comms-heading]').textContent='CAPTAIN CHANNEL';panel.dataset.view='chat';
  const grievance=api().status(state,ref).target.entity.bountyGrievance;
  notice(grievance?'This crew has a grievance. Ask “Any bounties?” to discuss a contract.':'Ask about cargo, paying next hail, work, or your last encounter.');input.value='';input.focus();transcript.scrollTop=transcript.scrollHeight;
 }
 $('[data-comms-talk]').onclick=showChat;
 $('.comms-compose').onsubmit=async event=>{
  event.preventDefault();if(chat.hidden||!ref||!input.value.trim())return;
  if(waiting)return;
  const message=input.value.trim(),session=chatSession,matcher=window.nativeCaptainIntents;
  let hint=null;
  if(matcher.ready){
   const contact=api().status(state,ref);
   if(contact.ok&&window.nativeCaptainConversation.answer(state,ref,contact,message).unrecognized){
    waiting=true;input.readOnly=true;
    hint=await matcher.match(message);
    if(session!==chatSession)return;
    waiting=false;input.readOnly=false;
   }
  }
  const result=api().respond(state,ref,'chat',bridge.save,message,hint);
  if(!result.ok){notice(result.error);return;}
  const status=api().status(state,ref);
  syncRepairReview(status);
  input.value='';drawTranscript();
  if(result.attack||result.endHail){close();bridge.message(status.name+': '+result.text);return;}
  renderOffer();notice(result.apology?(result.accepted?'Ceasefire agreed.':'Combat continues.'):status.contact.extortionOffer?'Return to conversation controls to review their offer.':'');
  input.focus();
 };
 function showTrade(show){
  resetChat();
  chat.hidden=true;$('[data-comms-talk]').hidden=show;
  trade.hidden=!show;$('.comms-conversation').hidden=show;$('[data-comms-back]').hidden=!show;panel.dataset.view=show?'trade':'conversation';
  $('[data-comms-heading]').textContent=show?'SHIP EXCHANGE':'SUBSPACE COMMUNICATIONS';
  notice(show?'Choose units, then Buy or Sell. Fitted equipment and reserved cargo stay aboard.':'Choose a message to send to the crew.');
  if(show)renderTrade();
 }
 function close({restore=true}={}){
  if(panel.hidden)return;
  resetChat();
  cancelAnimationFrame(resizeFrame);window.nativeOutfittingView.stopPreview(panel);panel.hidden=true;document.body.classList.remove('ship-comms-open');gate();
  for(const {node,inert}of background)node.inert=inert;background=[];bridge?.clearInput();ref=null;state=null;
  if(restore)(previousFocus?.isConnected&&!previousFocus.closest('[hidden]')?previousFocus:document.getElementById('space')).focus({preventScroll:true});
 }
 function leaveByChoice(){
  const account=ref&&window.nativeCaptainContracts?.assigned(state,ref);
  if(account && account.debt.visit>account.debt.dodgedVisit && api().status(state,ref).distance<=api().tradeRange){
   const result=api().respond(state,ref,'defer-debt',bridge.save,account.debt.id);
   if(!result.ok){notice(result.error);return;}
   if(result.text)bridge.message(result.text);
  }
  close();
 }
 function open(){
  if(!panel.hidden)return true;
  if(!bridge?.allowed())return false;
  const s=bridge.state(),candidate=api().reference(bridge.target());if(!candidate)return false;
  let a=api().opening(s,candidate);if(!a.ok){bridge.message(a.error);return true;}
  if(a.contact.quietUntil>window.nativeSimulation.seconds(s)){
   const reply=api().respond(s,candidate,'rehail',bridge.save);
   if(!reply.ok||reply.attack){bridge.message(reply.error||a.name+': '+reply.text);return true;}
   a.text=reply.text;
  }
  const account=window.nativeCaptainContracts?.assigned(s,candidate);
  if(account){
   const visit=api().respond(s,candidate,'visit-debt',bridge.save,account.debt.id);
   if(!visit.ok){bridge.message(visit.error);return true;}
   const greeting=a.text; a=api().opening(s,candidate); a.text=greeting;
  }
  previousFocus=document.activeElement;bridge.clearInput();window.nativeShipLootView?.close({restore:false});state=s;ref=candidate;category='goods';units=1;page=0;
  reviewingHelp=false;
  $('#ship-comms-title').textContent=a.name;
  $('[data-comms-identity]').textContent=api().faction(a.target.entity)+' · '+a.target.definition.name;
  $('[data-comms-contact]').textContent=`${Math.round(a.distance).toLocaleString()} units away · ${a.hostile?'Hostile':a.threatened?'Wary':a.contact.greeted?'Friendly contact':'Open channel'}`;
  if(a.disabled)$('[data-comms-contact]').textContent=`${Math.round(a.distance).toLocaleString()} units away · Disabled ship`;
  reply(a.name,a.text);showTrade(false);renderOffer();panel.hidden=false;document.body.classList.add('ship-comms-open');gate();
  background=[document.getElementById('game'),document.querySelector('body > footer'),document.getElementById('controller-status')].filter(Boolean).map(node=>({node,inert:node.inert}));for(const {node}of background)node.inert=true;
  window.nativeOutfittingView.preview(panel,a.target.entity,a.target.definition,{state:s,category:candidate.category});
  $('[data-comms-action="greet"]').focus({preventScroll:true});return true;
 }
 function marketRows(){
  const groups=new Map(),rows=[];
  for(const direction of ['buy','sell'])for(const row of api().rows(state,ref,direction)){
   if(row.blocked||!!row.equipment!==(category==='equipment'))continue;
   const id=row.equipment?direction+':'+row.key:row.destinationKey||row.key;
   let candidates=groups.get(id);if(!candidates){candidates=[];groups.set(id,candidates);}
   let group=candidates.find(g=>!g[direction]);
   if(!group){group={id:id+'#'+candidates.length,name:row.name,equipment:!!row.equipment,spec:row};candidates.push(group);rows.push(group);}
   group[direction]=row;
  }
  return rows.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 }
 function offerFor(row,direction){
  if(!row)return {ok:false,error:direction==='buy'?'No stock aboard this ship.':'None aboard your ship.',quantity:0};
  const check=api().quote(state,ref,{direction,key:row.key,quantity:1});
  const amount=row.equipment||row.note?1:units==='max'?check.maximum||0:units;
  return {...api().quote(state,ref,{direction,key:row.key,quantity:amount}),quantity:amount};
 }
 function purchase(row,direction,focusId){
  const offer=offerFor(row,direction);if(!offer.ok){notice(offer.error);return;}
  const result=window.nativeNpcLives.tradeWithPlayer(state,ref,{direction,key:row.key,quantity:offer.quantity},bridge.save);
  if(result.ok)bridge.refresh();renderTrade();
  const next=[...manifest.querySelectorAll('[data-comms-trade]')].find(b=>b.dataset.commsRow===focusId&&b.dataset.commsTrade===direction&&!b.disabled)||manifest.querySelector('button:not(:disabled)')||$('[data-comms-category="'+category+'"]');next.focus({preventScroll:true});notice(result.message||result.error);
 }
 function renderTrade(){
  const a=api().status(state,ref);if(!a.ok){showTrade(false);notice(a.error);return;}
  const owner=window.nativeShipEquipment;
  $('[data-comms-wallet]').textContent=fmt(state.latinum);$('[data-comms-funds]').textContent=fmt(api().funds(a.target.entity))+' L';
  $('[data-comms-hold]').textContent=`Your cargo ${fmt(owner.cargoUsed(state))} / ${fmt(window.nativeShipDefinitions.forEntity(state,state).cargo)} t`;
  for(const b of panel.querySelectorAll('[data-comms-category]'))b.setAttribute('aria-pressed',String(b.dataset.commsCategory===category));
  for(const b of panel.querySelectorAll('[data-comms-quantity]'))b.setAttribute('aria-pressed',String(b.dataset.commsQuantity===String(units)));
  $('.encounter-trade-quantity').hidden=category==='equipment'||category==='charts';
  if(category==='charts'){
   manifest.innerHTML=window.nativeMineralChartShop.markup(state,{kind:'ship',ref},!a.tradeError);$('.comms-pages').hidden=true;
   window.nativeMineralChartShop.bind(manifest,{state:()=>state,seller:()=>({kind:'ship',ref}),buy:(id,price)=>window.nativeMineralCharts.buy(state,{kind:'ship',ref},id,{save:bridge.save,price}),show:ids=>{close({restore:false});window.nativeGalaxyMap.showChart(ids);},result:result=>{if(result.ok)bridge.refresh();renderTrade();}});return;
  }
  $('.comms-pages').hidden=false;
  const rows=marketRows(),style=getComputedStyle(manifest),rowHeight=parseFloat(style.getPropertyValue('--comms-row-height'))||76,gap=parseFloat(style.rowGap)||7;
  const available=manifest.clientHeight-(parseFloat(style.paddingTop)||0)-(parseFloat(style.paddingBottom)||0);
  const size=Math.max(1,Math.min(5,Math.floor((available+gap)/(rowHeight+gap)))),pages=Math.max(1,Math.ceil(rows.length/size));page=Math.min(page,pages-1);
  manifest.replaceChildren();
  for(const item of rows.slice(page*size,(page+1)*size)){
   const article=document.createElement('article');article.className='encounter-trade-item';article.dataset.commsItem=item.id;
   const product=document.createElement('div');product.className='port-item';const icon=document.createElement('span');icon.className='comms-icon';icon.setAttribute('aria-hidden','true');
   const row=item.spec;
   if(row.equipment)icon.innerHTML=window.nativeOutfittingView.art(row.model);else{const image=document.createElement('img');image.alt='';image.src=row.icon||'assets/ui/freight.svg';icon.append(image);}
   const copy=document.createElement('div'),name=document.createElement('strong'),stock=document.createElement('small');name.textContent=item.name;name.title=item.name;
   const kind=row.note?row.description:item.equipment?(row.instance.condition!=null?fmt(row.instance.condition)+'% condition':'Spare equipment'):(row.destinationKey||row.key).startsWith('freight:')?'Freight':(row.destinationKey||row.key).startsWith('mineral:')?'Ore':'Supplies';
   const detail=document.createElement('small');detail.className='comms-item-kind';detail.textContent=kind;
   stock.textContent=`Aboard ${fmt(item.sell?.amount)} · Ship ${fmt(item.buy?.amount)}`;copy.append(name,stock,detail);product.append(icon,copy);
   const actions=document.createElement('div');actions.className='encounter-trade-buttons';
   for(const direction of ['buy','sell']){
    const source=item[direction],offer=offerFor(source,direction),button=document.createElement('button'),cost=document.createElement('small');button.type='button';button.dataset.commsTrade=direction;button.dataset.commsRow=item.id;if(source)button.dataset.commsKey=source.key;
    const verb=direction==='buy'?'Buy':'Sell';button.append(document.createTextNode(verb+(source?' '+fmt(offer.quantity||1):'')));
    cost.textContent=source&&offer.quantity>0?fmt(source.unitPrice*offer.quantity)+' L':direction==='buy'?'No stock':'None aboard';button.append(cost);button.disabled=!offer.ok;
    button.title=offer.ok?`${verb} ${fmt(offer.quantity)} ${item.name} for ${fmt(offer.total)} latinum.`:offer.error;
    const preview=offer.ok&&dialogue.tradeQuote(direction,source,offer.maximum,ref);
    if(preview)previewReply(button,()=>preview,window.nativeCaptainVoices.speak(ref,'busy'));
    button.setAttribute('aria-label',button.title);button.onclick=()=>purchase(source,direction,item.id);actions.append(button);
   }
   article.append(product,actions);manifest.append(article);
  }
  if(!rows.length){const empty=document.createElement('p');empty.className='comms-empty';empty.textContent=category==='equipment'?'Neither ship has spare equipment to trade. Fitted items stay aboard.':'Neither ship has unreserved goods to trade.';manifest.append(empty);}
  $('[data-comms-page-label]').textContent=rows.length?`${page*size+1}–${Math.min((page+1)*size,rows.length)} of ${rows.length}`:'No items';
  $('[data-comms-page="previous"]').disabled=page===0;$('[data-comms-page="next"]').disabled=page===pages-1;
 }
 function renderDisabledActions(){
  const status=api().status(state,ref),disabled=status.ok&&status.disabled;
  panel.dataset.disabled=String(!!disabled);
  $('[data-comms-help]').hidden=$('[data-comms-raid]').hidden=!disabled;
  if(!disabled)reviewingHelp=false;
  $('.comms-assistance').hidden=!reviewingHelp;
  if(!disabled)return;
  const raid=window.nativeShipLoot.status(state,ref);
  $('[data-comms-raid]').disabled=!raid.ok;
  $('[data-comms-raid]').title=raid.error||'Open their inventory and take belongings.';
  $('[data-comms-raid] small').textContent=raid.ok?'Take cargo, supplies and equipment':raid.target?.shields>0?'Their shields must be down':raid.distance>raid.range?'Move within 350 units':raid.error;
  if(!reviewingHelp)return;
  const quote=window.nativeShipRepairs.playerAssistanceQuote(state,ref);
  $('[data-comms-help-cost]').textContent=quote.cost>0?`Up to ${fmt(quote.cost)} deuranium · ${quote.available} repair DOT${quote.available===1?'':'s'}`:'Repair assistance unavailable';
  $('[data-comms-help-detail]').textContent=quote.ok?(quote.partial?`Partial repair: up to ${fmt(quote.hull)} hull. More supplies are needed for full recovery.`:'Your DOTs repair their hull, then return. Supplies are spent as repairs proceed.'):quote.error;
  $('[data-comms-confirm-help]').disabled=!quote.ok;
 }
 function renderOffer(){
  renderDisabledActions();
  const account=window.nativeCaptainContracts?.assigned(state,ref);
  $('[data-comms-close]').firstChild.textContent=account && account.debt.visit>account.debt.dodgedVisit && api().status(state,ref).distance<=api().tradeRange?'Leave without paying ':'End hail ';
  const current=api().offerStatus(state,ref),status=api().status(state,ref),contact=status.contact;
  $('.comms-offer').hidden=reviewingHelp||status.fighting||!current.offer;
  $('[data-comms-action="trade"]').disabled=!!status.fighting;
  $('[data-comms-action="trade"]').title=status.fighting?'Trading is unavailable during this fight.':'';
  $('[data-comms-threat-label]').textContent=status.fighting?'Apologize':contact.extortionOffer||contact.acceptedDemands?'Demand more':'Threaten';
  $('[data-comms-action="threaten"] small').textContent=status.fighting?'Ask their fleet to cease fire':'May fight or surrender';
  if(!current.offer)return;
  $('[data-comms-offer-items]').textContent=current.summary||api().offerText(current.offer);
  $('[data-comms-offer-status]').textContent=current.ok?(current.partial?'Take what fits now; the rest stays in the offer.':'Free transfer. You pay nothing.'):current.error;
  $('[data-comms-take-offer]').disabled=!current.ok;
  $('[data-comms-take-offer]').dataset.offerId=current.offer.id;
 }
 function communicate(action){
  const result=api().respond(state,ref,action,bridge.save);if(!result.ok){notice(result.error);return;}
  reviewingHelp=false;
  if(result.attack){const name=api().status(state,ref).name;close();bridge.message(name+': '+result.text);return;}
  reply(api().status(state,ref).name,result.text);
  if(action==='threaten')$('[data-comms-contact]').textContent='Wary contact · Trade refused';
  if(action==='greet'&&!api().status(state,ref).hostile&&!api().status(state,ref).threatened)$('[data-comms-contact]').textContent='Friendly contact · Channel open';
  if(action==='apologize')$('[data-comms-contact]').textContent=result.accepted?'Ceasefire agreed':'Apology rejected · Combat continues';
  showTrade(action==='trade'&&result.trade);renderOffer();
  if(!trade.hidden)$('[data-comms-category="'+category+'"]').focus({preventScroll:true});
 }
 $('[data-comms-take-offer]').onclick=()=>{
  const result=window.nativeNpcLives.takeCommsOffer(state,ref,$('[data-comms-take-offer]').dataset.offerId,bridge.save);
  if(result.ok){bridge.refresh();reply(api().status(state,ref).name,result.partial?'Take the rest when you have room. Then leave us alone.':'You have what you demanded. Now leave us alone.');}
  renderOffer();notice(result.message||result.error);if(result.ok)$('[data-comms-action="threaten"]').focus({preventScroll:true});
 };
 $('[data-comms-help]').onclick=()=>{reviewingHelp=true;renderOffer();notice('Review the resource cost, then launch your repair DOTs.');};
 $('[data-comms-confirm-help]').onclick=()=>{
  const status=api().status(state,ref),result=status.ok?window.nativeShipRepairs.assistPlayer(state,ref,{save:bridge.save}):status;
  if(!result.ok){renderOffer();notice(result.error);return;}
  bridge.refresh();close();bridge.message(result.message);
 };
 $('[data-comms-raid]').onclick=()=>{
  const status=api().status(state,ref),raid=status.ok?window.nativeShipLoot.status(state,ref):status;
  if(!raid.ok){renderOffer();notice(raid.error);return;}
  const reference={...ref};close({restore:false});window.nativeShipLootView.open({reference});
 };
 $('[data-comms-close]').onclick=leaveByChoice;launch.onclick=open;
 $('[data-comms-back]').onclick=()=>{const fromChat=!chat.hidden;showTrade(false);renderOffer();$(fromChat?'[data-comms-talk]':'[data-comms-action="trade"]').focus({preventScroll:true});};
 previewReply($('[data-comms-action="threaten"]'),()=>ref&&api().status(state,ref).fighting?window.nativeCaptainVoices.speak(ref,'challenge'):'');
 for(const b of panel.querySelectorAll('[data-comms-action]'))b.onclick=()=>communicate(b.dataset.commsAction==='threaten'&&api().status(state,ref).fighting?'apologize':b.dataset.commsAction);
 for(const b of panel.querySelectorAll('[data-comms-category]'))b.onclick=()=>{category=b.dataset.commsCategory;page=0;renderTrade();};
 for(const b of panel.querySelectorAll('[data-comms-quantity]'))b.onclick=()=>{units=b.dataset.commsQuantity==='max'?'max':Number(b.dataset.commsQuantity);renderTrade();};
 for(const b of panel.querySelectorAll('[data-comms-page]'))b.onclick=()=>{page+=b.dataset.commsPage==='next'?1:-1;renderTrade();if(b.disabled)(b.dataset.commsPage==='next'?$('[data-comms-page="previous"]'):$('[data-comms-page="next"]')).focus({preventScroll:true});};
 panel.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();leaveByChoice();return;}
  if(event.target===input&&event.key!=='Tab'){event.stopPropagation();return;}
  if(event.key==='Tab'){const nodes=[...panel.querySelectorAll('button:not(:disabled),input:not(:disabled)')].filter(n=>n.getClientRects().length),first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
 });
 const resize=new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{if(!panel.hidden&&!trade.hidden)renderTrade();});});resize.observe(manifest);
 function update(s,target,{visible=false}={}){
  launch.hidden=!visible||!api().reference(target);
  if(panel.hidden)return;
  if(s!==state){close({restore:false});return;}
  const channel=api().status(s,ref);
  if(channel.ok)return;
  close({restore:false});
  if(channel.distance>channel.range)bridge.message('Carrier lost. The other ship is out of hail range.');
 }
 window.nativeShipCommsView=Object.freeze({attach(value){bridge=value;},open,close,update,get active(){return !panel.hidden;}});
})();
