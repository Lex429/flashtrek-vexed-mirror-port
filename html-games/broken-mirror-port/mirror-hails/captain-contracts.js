// Saved credit and bounty agreements belong to the two named crews, across hails.
(() => {
  'use strict';
  const comms=()=>window.nativeShipComms, barter=window.nativeCaptainBargaining;
  const previous=window.nativeCaptainConversation;
  const cash='supply:latinum', now=s=>window.nativeSimulation.seconds(s);
  const key=r=>r && [r.category,String(r.id),r.generation||0].join(':');
  const same=(a,b)=>!!a && !!b && key(a)===key(b);
  const refOf=h=>({category:'civilian',id:String(h.id),generation:h.lifeGeneration||0});
  const round=n=>Math.round(n*1000)/1000;
  const clone=d=>JSON.parse(JSON.stringify(d));
  const say=(text,deal)=>({text,memory:{topic:'captainAgreement'},...(deal===undefined?{}:{deal})});
  const clean=s=>s.toLowerCase().replace(/[’']/g,'').replace(/[?,!.](?!\d)/g,' ').replace(/\s+/g,' ').trim();
  const contact=(s,r)=>s.shipCommunications?.contacts?.[key(r)]||{};
  function ship(s,r){
    if(!r)return null;
    const h=r.category==='tug'?s.solEconomy?.freighters?.find(v=>String(v.id)===String(r.id)):window.nativeNpcLives.find(s,r.id);
    return h&&(h.lifeGeneration||0)===(r.generation||0)?h:null;
  }
  const alive=h=>h && h.hull>0 && h.phase!=='destroyed';
  const money=n=>({key:cash,product:cash,name:'bars',n});
  function creditLimit(st){
    const tier=st.terms.tier;
    if(tier==='closed'||tier==='wary')return 0;
    const paid=st.contact.repaidCount||0;
    return ({standard:30,friendly:120,trusted:300}[tier]||0)+Math.min(paid,5)*25;
  }
  function creditOffer(st,d,half,requestedDeposit,requestedRest){
    if(st.tradeError)return say(st.tradeError,null);
    if(st.contact.debt)return say('Clear your existing balance with us first.',null);
    if(d?.kind!=='barter'||d.give.length!==1||d.give[0].key!==cash||!d.take.length||d.take.some(l=>l.key===cash))
      return say('Give me the cargo, quantity and total price you want to buy on credit.',null);
    const total=d.give[0].n,limit=creditLimit(st);
    if(!limit)return say('I don’t trust you with an open tab. Payment up front.',null);
    const fullCredit=st.terms.tier==='trusted'||(st.contact.repaidCount||0)>=2;
    const minimum=fullCredit?0:Math.ceil(total*500)/1000;
    const desired=requestedDeposit??(half?Math.ceil(total*500)/1000:0);
    if(desired<0 || desired>=total || (requestedRest!=null && round(desired+requestedRest)!==total))
      return say('Those payments don’t add up to this price. The total is '+total+' bars. How much now and how much next hail?',null);
    const deposit=round(Math.max(desired,minimum,total-limit));
    const due=round(total-deposit);
    if(due<=0)return say('For that amount I need payment in full.',null);
    const line=deposit>desired?'I’ll carry some of that, on these terms.':'I can work with that.';
    return say(line+' You get '+barter.list(d.take)+' now. '+deposit+' bars now, '+due+' next time you hail me.',{
      kind:'credit',give:deposit?[money(deposit)]:[],take:d.take,total,due,half,requestedDeposit
    });
  }
  function validateCredit(st,d,s){
    if(d.dueDay!=null&&d.dueDay<gameDay(s))throw Error('That due date has passed. Ask for new terms.');
    const deposit=d.give[0]?.n||0;
    if(st.contact.debt || !Number.isFinite(d.due)||d.due<=0||d.due>creditLimit(st) ||
      d.give.length>1 || (deposit && d.give[0].key!==cash) || !d.take.length || d.take.some(l=>l.key===cash) ||
      round(deposit+d.due)!==d.total || st.terms.tier!=='trusted'&&(st.contact.repaidCount||0)<2 && deposit<d.due)
      throw Error('Those credit terms are no longer available.');
  }
  function finance(s,ref,st,raw,hint,q){
    q=q.replace(/\b(?:up ?front|today|right now)\b/g,'now').replace(/\bthe other half\b/g,'half')
      .replace(/\bthe next time\b/g,'next time').replace(/\band (?:ill|i will) (?:give|pay) you the rest\b/g,'and the rest');
    const schedule=q.match(/(?:^| )(\d+(?:\.\d+)?)(?: (?:bars?|latinum|platinum|credits?))? now and (?:the (?:remaining )?|another )?(\d+(?:\.\d+)?|rest|balance)(?: (?:bars?|latinum|platinum|credits?))? (?:next|when|on )/);
    const deposit=schedule?Number(schedule[1]):undefined;
    const rest=schedule && Number.isFinite(Number(schedule[2]))?Number(schedule[2]):undefined;
    const later=/\b(?:next (?:time|hail)|when (?:we|i|you) (?:next |meet|hail|see)|on (?:the |our |my )?next hail|on (?:our |my )?next contact)\b/;
    const halves=/\b(?:half|50\s*%)\b/.test(q);
    const credit=st.contact.deal?.kind==='credit'?st.contact.deal:null;
    const explicit=(later.test(q)||/\bhalf now(?: and)? (?:the rest|half) later\b/.test(q))&&(!!schedule||/\b(?:pay|owe|rest|balance|half|other 50)\b/.test(q));
    if(!explicit && !credit){
      if(st.contact.chat?.topic==='creditTerms' && /^(?:\d|one |two |three |four |five |six |seven |eight |nine |ten |sell me |ill buy )/.test(q)){
        const item=q.replace(/^(?:sell me|ill buy) /,'');
        return finance(s,ref,{...st,contact:{...st.contact,chat:{}}},raw,hint,'sell me '+item+(st.contact.chat.half?' half now and half next time':' and ill pay next time'));
      }
      return null;
    }
    if(credit && /^(?:is (?:this|that)|are (?:we|you) saying|did we agree) /.test(q))return say(barter.terms(credit));
    if(explicit && /\b(?:only if|provided|on condition|as long as|after delivery|on delivery)\b/.test(q))
      return say('I can offer credit until the next hail. Extra services or delivery conditions need a separate agreement.',null);
    if(explicit && /\b(?:dont|wont|never|not going to|if i|suppose|hypothetically)\b/.test(q))
      return say('If you want credit, tell me the cargo, total price and how much you’ll pay today.',null);
    const prior=credit?{kind:'barter',give:[money(credit.total)],take:credit.take}:st.contact.deal;
    const full={...st,creditQuote:true,contact:{...st.contact,deal:prior}};
    if(explicit){
      // Keep an inline cargo offer intact and strip just the deferred-payment clause.
      const mark=schedule?schedule.index:q.search(/\b(?:half now|50% now|(?:i will |ill |i can |can i |could i |let me )?pay (?:you |it |the rest |the other half |in full |for it )?(?:all )?(?:next|when|on (?:my|our|the) next)|(?:the )?(?:rest|balance) next)/);
      let head=mark<0?'':q.slice(0,mark).trim().replace(/\b(?:and|but|can i|could i|ill|i will|with|i can|let me|pay|you|do|it|do it)(?:\s+(?:i|pay|you|do|it))*$/,'').trim();
      if(head && /\bfor\b/.test(head)){
        const base=previous.answer(s,ref,full,head,hint);
        if(!base.deal)return {...base,deal:null};
        return affordable(s,st,base.deal,halves,deposit,rest);
      }
      const item=head.match(/^(?:can i (?:have|get|buy|take)|(?:ill|i will) (?:take|buy)|give me|sell me) (.+?)(?: now)?$/);
      if(item){
        try{
          const take=barter.offerLegs(s,ref,'buy',item[1]),rows=comms().rows(s,ref,'buy');
          const total=round(take.reduce((v,l)=>v+l.n*(rows.find(r=>r.key===l.key)?.unitPrice||0),0));
          if(total<=0 || take.some(l=>l.key===cash))return say('Which cargo do you want?',null);
          barter.validate(s,ref,full,{kind:'barter',give:[money(total)],take});
          return affordable(s,st,{kind:'barter',give:[money(total)],take},halves,deposit,rest);
        }catch(e){return say(e.message,null);}
      }
      if(head && !/^(?:(?:i|we) (?:offer|propose|will give|can give|will pay)|ill (?:give|pay)|i offer you|can (?:i|we)|how about|what about|id like to|could (?:i|we)|lets|can we do)(?: you)?$/.test(head))
        return say('Which goods and total price should I put on the credit card?',null);
      if(!prior)return {...say('Which cargo and quantity? You can include a total price.',null),memory:{topic:'creditTerms',half:halves}};
      return affordable(s,st,prior,halves,deposit,rest);
    }
    if(/\b(?:what.*(?:owe|deal|terms|due)|how much|who pays|whos paying|when.*pay|gift|why|remind me)\b/.test(q))
      return say(barter.terms(credit));
    const changed=previous.answer(s,ref,full,raw,hint);
    if(!changed.deal)return changed.memory?.draft?{...changed,memory:{topic:'captainAgreement'},text:'Tell me the revised cargo and total price, including what you want left on credit.'}:changed;
    return affordable(s,st,changed.deal,credit.half,credit.requestedDeposit);
  }
  function affordable(s,st,d,half,deposit,rest){
    const turn=creditOffer(st,d,half,deposit,rest);
    if(turn.deal && (turn.deal.give[0]?.n||0)>s.latinum)return say('You don’t have the deposit I’d need for that trade.',null);
    return turn;
  }
  function evidence(s,owner,target,reason,value,incident){
    if(!alive(owner)||!alive(target)||owner===target||owner.playerOwned||target.playerOwned)return;
    const at=now(s),old=owner.bountyGrievance;
    if(old?.generation===(owner.lifeGeneration||0) && same(old.target,refOf(target)) && at-old.at<180)return;
    owner.bountyGrievance={generation:owner.lifeGeneration||0,target:refOf(target),reason,incident,system:owner.system,eventDay:gameDay(s),eventMinute:eventMinute(s),value:Math.max(1,Math.ceil(value)),at,
      id:key(refOf(owner))+'/'+key(refOf(target))+'/'+at};
  }
  function impact(s,h,result,hit){
    if(result.destroyed){
      const job=s.shipCommunications?.bounty;
      if(job && (!job.proof||job.type==='capture') && same(job.target,refOf(h))){
        const shooter=window.nativeFactionDefence?.sourceId(hit);
        if(job.type==='destroy' && !hit.physicalContact && hit.source!=='environment' && ((hit.source==='player'||hit.sourceId!=null)&&shooter==='player'||hit.sourcePlayerOwned===true))
          job.proof={kind:'flight recorder',at:now(s),target:job.target};
        else{delete job.proof;job.failed='The assigned ship was destroyed before the warrant could be fulfilled.';}
      }
    }else if(result.hullDamage>0 && hit.source==='ai' && !hit.sourcePlayerOwned && !hit.physicalContact && hit.sourceId!=null && (!h.bountyGrievance || h.bountyGrievance.generation!==(h.lifeGeneration||0) || now(s)-h.bountyGrievance.at>=180)){
      const other=window.nativeNpcLives.find(s,hit.sourceId);
      if(other)evidence(s,h,other,'damage to our hull',result.hullDamage*2);
    }
  }
  const bountyName={collect:'Debt collection',raid:'Boarding contract',destroy:'Destruction contract',capture:'Live surrender contract'};
  function location(s,r){
    const h=ship(s,r);
    if(!alive(h))return 'out of contact';
    const id=h.system;
    return window.VexedMirrorWorld.systems.find(v=>v.id===id)?.name||'system '+id;
  }
  function objective(j){
    if(j.type==='capture')return 'Disable '+j.name+' and hail the living crew. Record their surrender, keep them alive, and return their signed transponder record to '+j.issuerName+'.';
    if(j.type==='collect')return 'Recover '+j.amount+' bars from '+j.name+' and return them to '+j.issuerName+'.';
    if(j.type==='raid')return 'Disable and board '+j.name+', take an item and bring the boarding receipt to '+j.issuerName+'.';
    return 'Destroy '+j.name+' and return its authenticated flight recorder to '+j.issuerName+'.';
  }
  function commission(s,r,st,type,reward){
    const g=st.target.entity.bountyGrievance, h=ship(s,g?.target);
    if(s.shipCommunications?.bounty)return say('Finish or abandon your current bounty first.',null);
    if(!g||g.generation!==(st.target.entity.lifeGeneration||0)||st.contact.closedClaim===g.id||!alive(h)||h.playerOwned)
      return say('No open bounty from my crew. Ask a captain who’s had a cargo dispute or taken fire.',null);
    if(st.tradeError)return say(st.tradeError,null);
    const unpaid=/unpaid|payment|debt|bill/.test(g.reason);
    if(unpaid && type && type!=='collect')return say('This is an unpaid bill. Bring back the money and leave the ship intact.',null);
    if(type==='destroy' && !/damage|attack|fire|destroy|vendetta/.test(g.reason))
      return say('I want compensation or a boarding record for this dispute. I haven’t commissioned a kill.',null);
    type||=unpaid?'collect':/theft|mining claim/.test(g.reason)?'raid':(st.target.entity.crewTraits?.aggression||0)>=.8?'destroy':'collect';
    const ceiling=Math.min(Math.floor(comms().funds(st.target.entity)),Math.max(30,Math.min(600,g.value*3)));
    if(ceiling<1)return say('I can’t fund a bounty right now.',null);
    const fee=Math.min(ceiling,reward??Math.max(1,Math.floor(ceiling*.65)));
    if(!(fee>0))return say('Name a positive reward.',null);
    const job={issuer:r,issuerName:st.name,target:g.target,name:h.name||('Ship '+h.id),claim:g.id,type,amount:g.value,reward:fee,reason:g.reason,system:g.system,eventDay:g.eventDay,eventMinute:g.eventMinute,incident:g.incident};
    return say((reward>fee?'My limit is '+fee+' bars. ':'')+'Over '+g.reason+'. '+objective(job)+' Last known in '+location(s,job.target)+'. I’ll pay '+fee+' bars on proof.',{kind:'bounty',give:[],take:[],job});
  }
  function assigned(s,r){
    const data=s.shipCommunications;
    if(contact(s,r).debt)return {owner:r,debt:contact(s,r).debt};
    const order=data?.hunts?.find(h=>same(h.hunter,r));
    const debt=order && contact(s,order.owner).debt;
    return debt?{owner:order.owner,debt}:null;
  }
  function gameDay(s){
    const minute=window.nativeWorldTime?.elapsedMinutes?.(s);
    return Number.isFinite(minute)?1+Math.floor(minute/1440):Math.max(1,Math.floor(Number(s.day)||1));
  }
  function dateLabel(s,day,minute){
    const time=window.nativeWorldTime;
    return 'Day '+day+(time?.earthDate&&Number.isFinite(minute)?' ('+time.earthDate(minute,s.campaignStartUtc)+')':'');
  }
  const deadlineLabel=(s,day)=>dateLabel(s,day,day*1440-1);
  const eventMinute=s=>window.nativeWorldTime?.elapsedMinutes?.(s);
  function balance(s,d){
    const principal=d.due,late=d.dueDay==null?0:Math.max(0,gameDay(s)-(d.interestDay??d.dueDay));
    // Basis-point thousandths retain sub-bar interest across amendments. Round only the payable quote.
    const tickRate=Math.round((d.rate||0)*10000);
    const interestTicks=(d.interestTicks??Math.round((d.interest||0)*1e7))+Math.round(principal*1000)*tickRate*late;
    const interest=Math.max(0,round(interestTicks/1e7));
    return {principal,interest,interestTicks,total:round(principal+interest)};
  }
  function payToken(s,d){
    const b=balance(s,d);
    return d.revision||b.interest?d.id+'/pay/'+(d.revision||0)+'/'+b.total:d.id;
  }
  function summary(d,s){
    const b=balance(s,d),paid=round(d.deposit+(d.paid||0));
    return 'Your original price was '+d.total+' bars. We credited '+paid+' bars'+(d.cargoCredit?' ('+d.cargoCredit+' from cargo)':'')+'. You still owe '+b.total+' bars to '+d.name+
      '. Principal '+b.principal+', interest '+b.interest+'. '+(d.dueDay?'Due '+deadlineLabel(s,d.dueDay)+'.':'Due on your next hail.')+
      (d.rate?' Simple interest is '+round(d.rate*100)+'% per late game day.':' No interest.');
  }
  function creditSchedule(s,turn,schedule){
    if(turn.deal?.kind!=='credit')return turn;
    const d=turn.deal;
    Object.assign(d,schedule);
    d.deadline=d.dueDay?deadlineLabel(s,d.dueDay):'your next hail';
    d.conditions='Due '+d.deadline+'. '+(d.rate?round(d.rate*100)+'% simple interest per late game day on unpaid principal.':'No interest.');
    return {...turn,text:turn.text.replace(' next time you hail me.',' due '+d.deadline+'.')+' '+(d.rate?'After that, '+round(d.rate*100)+'% per day on unpaid principal.':'No interest.')};
  }
  function newCredit(s,r,st,raw,hint,q){
    const words=barter.bargainingWords(q);
    const due=words.match(/\b(?:on (?:campaign )?day (\d+)|in (\d+) (?:game )?days?)\b/);
    const old=st.contact.deal?.kind==='credit'?st.contact.deal:null;
    let normalized=q,deadline=old?.dueDay;
    if((old||/\b(?:pay|half|balance|rest|due|owe)\b/.test(words))&&/\b(?:in|day) [-+]\d|\d+\.\d+ (?:game )?days?\b/.test(words))return say('Use a positive whole number of game days.',null);
    if(due&&(old||/\b(?:pay|half|balance|rest|due|owe)\b/.test(words))){
      deadline=due[1]?Number(due[1]):gameDay(s)+Number(due[2]);
      if(!Number.isSafeInteger(deadline)||deadline<gameDay(s)||deadline-gameDay(s)>365)return say('Offer a due date within the next 365 game days.',null);
      normalized=old&&words.startsWith(due[0])?'pay next hail':words.replace(due[0],'next hail').replace(/\b(due|balance due) next hail/,'pay next hail');
    }else if(/next (?:time|hail)/.test(q))deadline=undefined;
    const turn=finance(s,r,st,raw,hint,normalized);
    if(!turn)return null;
    return creditSchedule(s,turn,{dueDay:deadline,rate:old?old.rate||0:st.terms.tier==='trusted'?0:.01});
  }
  function accountOffer(s,r,st,a,q){
    const d=a.debt,b=balance(s,d),words=barter.bargainingWords(q);
    const duration=words.match(/\b(\d+|a|an|another) (?:more |extra |game )?(days?|weeks?)\b/);
    const tomorrow=/\btomorrow\b/.test(words);
    const extension=duration||tomorrow||/\b(?:extension|extend|more time|extra time|how much longer|longer to pay|push .*back|\d+ (?:more |extra )?days?|another day|until (?:day|tomorrow)|tomorrow instead)\b/.test(words);
    const partial=words.match(/\b(?:repay|pay|put down|give you|offer you|take|accept) (?:you |another |just )?(\d+(?:\.\d+)?|half)\b/)||words.match(/^(?:how about |i have |i can do )?(\d+(?:\.\d+)?|half)(?: bars?)? (?:now|today|toward my debt)\b/);
    const cargo=words.match(/\b(?:(?:pay|settle|clear|cover) (?:you |it |my debt |the debt |the balance |my balance )?(?:in|with)|(?:give|offer|trade) (?:you )?|(?:would|will|could|can) you (?:take|accept) |take )\s*(.+?)(?: (?:instead|toward|towards|against|off my|for what i owe|for (?:my|the) (?:debt|balance)|as payment)|$)/);
    const hasCargo=cargo&&!/^(?:it$|that$|this$|me |us |another |more time)/.test(cargo[1])&&!/^(?:\d+(?:\.\d+)?(?: (?:bars?|latinum|credits?|of the|now|today|of my)|$)|half(?: now| today|$)|more time)/.test(cargo[1]);
    const partialWording=/\b(?:partial payment|part of|some (?:of it |money )?now|installment|pay part|pay something|cargo instead|ore instead)\b/.test(words);
    if(!extension&&!partial&&!hasCargo&&!partialWording)return null;
    if(/\b(?:dont|wont|never|what if|hypothetically)\b/.test(words))return say(summary(d,s),null);
    if(!same(a.owner,r))return say('I can collect the balance. Negotiate changes directly with '+d.name+'.',null);
    if(st.distance>comms().tradeRange)return say('Come within transfer range to review new terms.',null);
    const offer={kind:'amendment',account:d.id,revision:d.revision||0,quotedDay:gameDay(s),give:[],take:[]};
    if(extension&&!hasCargo){
      if(/[-+]\d|\d+\.\d+|and a half/.test(words))return say('Ask for a whole number of extra days.',null);
      if(partial)return say('Which should we settle first, your payment or the extension?',null);
      const until=words.match(/\buntil (?:campaign )?day (\d+)/);
      const baseDay=Math.max(gameDay(s),d.dueDay||0);
      const count=duration&&Number(duration[1]);
      const extra=duration?(Number.isFinite(count)?count:1)*(duration[2].startsWith('week')?7:1):3;
      const days=until?Number(until[1])-baseDay:tomorrow?gameDay(s)+1-baseDay:extra;
      if((until||tomorrow)&&days<=0)return say('You already have through '+deadlineLabel(s,baseDay)+'. '+summary(d,s),null);
      const limit=({trusted:14,friendly:7,standard:3}[st.terms.tier]||0);
      if(days<1||!Number.isSafeInteger(days)||days>limit||(d.extensions||0)>=2||d.dodges>=2)
        return say('I won’t extend those terms. '+summary(d,s),null);
      offer.until=baseDay+days;
      offer.details='Move the deadline to '+deadlineLabel(s,offer.until)+'. Interest already earned stays at '+b.interest+' bars. No new interest through that day.';
    }else if(hasCargo){
      try{
        const phrase=cargo[1].replace(/^(?:you |some of |my )/,'').trim();
        if(/^(?:cargo|goods|an item|something)$/.test(phrase))return say('Which item and how much can you offer from your hold?',null);
        if(/\byour\b/.test(phrase))return say('Offer cargo from your own hold. Which item and how much?',null);
        offer.give=barter.offerLegs(s,r,'sell',phrase);
        if(!offer.give.length||offer.give.some(l=>l.key===cash))return say('Quote your cash and cargo separately.',null);
        const price=barter.values(s,r,st,offer)[0];
        if(!(price>0))return say('My crew can’t use that cargo as payment.',null);
        offer.amount=round(Math.min(b.total,price));
        offer.details='You transfer '+barter.list(offer.give)+' to us. I’ll credit '+offer.amount+' bars against your debt. Balance afterward '+round(b.total-offer.amount)+' bars.'+(price>b.total?' No change paid.':'');
      }catch(error){return say(error.message,null);}
    }else if(partial){
      if(/\b(?:for (?:your|my|\d)|if you|only if)\b/.test(words))return null;
      const amount=partial[1]==='half'?round(b.total/2):Number(partial[1]);
      if(!(amount>0)||round(amount)!==amount||amount>b.total)return say('Offer a payment between 0.001 and '+b.total+' bars.',null);
      if(s.latinum<amount)return say('You don’t have '+amount+' bars available.',null);
      offer.amount=amount;offer.give=[money(amount)];
      offer.details='You pay '+amount+' bars to '+d.name+'. Balance afterward '+round(b.total-amount)+' bars.';
    }else return say('How much can you pay? Name an amount in bars, or offer a quantity of cargo.',null);
    return say(offer.details+' Tap Accept terms to confirm.',offer);
  }
  const laterRefusal=/^(?:(?:no |sorry )?(?:not now|maybe later|ill pay (?:you )?(?:later|next time)|i will pay (?:you )?(?:later|next time)|i cant pay(?: you)?(?: now)?|i wont pay(?: you)?|im not paying(?: you)?|i refuse to pay)|youll get your money later)$/;
  function answer(s,r,st,raw,hint){
    if(st.target.entity.playerOwned)return previous.answer(s,r,st,raw,hint);
    const q=clean(raw),account=assigned(s,r),job=s.shipCommunications?.bounty,card=st.contact.deal;
    if(!account && !card && st.contact.lastRepayment && /\b(?:owe|balance|paid you|debt)\b/.test(q))
      return say('Your balance is zero. The last payment was '+st.contact.lastRepayment.amount+' bars'+(st.contact.lastRepayment.goods?' in cargo ('+st.contact.lastRepayment.goods+')':'')+'.');
    if(card?.kind==='amendment'||card?.kind==='bountyChange'){
      if(/^(?:cancel|no deal|never ?mind|forget it|pass|no thanks|withdraw)/.test(q))return {...say('Revised terms withdrawn.',null),canceled:true};
      if(/^(?:deal|yes|ok|i accept|accept|sounds good|done|sold)$/.test(q))return say('Tap Accept terms on the current card.');
      if(/^(?:what are the terms|what did you offer|repeat the offer)$/.test(q))return say(card.details);
    }
    if(account){
      if(laterRefusal.test(q))return {...say(summary(account.debt,s)),refuseDebt:account.owner};
      if(/\b(?:last payment|last installment|credit (?:me|my cargo)|what (?:did i pay|happened to my)|how much (?:did i|have i) (?:already )?paid?)\b/.test(q)){
        const p=account.debt.lastPayment;
        return say((p?'I credited '+p.amount+' bars'+(p.goods?' for '+p.goods:' in cash')+' on '+dateLabel(s,p.day,p.minute)+'. ':'Your deposit was '+account.debt.deposit+' bars. ')+summary(account.debt,s));
      }
      if(/(?:how (?:many days|long|late)|am i).*(?:late|overdue)|how late am i/.test(q)){
        const days=account.debt.dueDay==null?0:Math.max(0,gameDay(s)-account.debt.dueDay);
        return say((days?'You’re '+days+' game '+(days===1?'day':'days')+' late. ':'You’re still within the agreed terms. ')+summary(account.debt,s));
      }
      const offer=accountOffer(s,r,st,account,q);
      if(offer)return offer;
      if(/\b(?:owe|debt|balance|interest|principal|deadline|due|rate|repay|pay (?:you|off|the rest|my|now)|settle up|how much is left|when (?:do i|must i|should i) pay)\b/.test(q) && !/\b(?:bounty|job|for \d)\b/.test(q))
        return say(summary(account.debt,s)+' Tap Pay balance on the account card.');
    }
    const bountyReply=bountyConversation(s,r,st,q,job,card);
    if(bountyReply)return bountyReply;
    if(job && (/\b(?:my bounty|my contract|bounty status|my target|where.*target|my proof|i (?:destroyed|boarded|raided) (?:it|them|the target)|turn (?:it|this) in)\b/.test(q) || same(job.target,r)&&/\b(?:pay up|collect|warrant|bounty|pay the debt)\b/.test(q)))
      return say(job.failed?job.failed:job.proof?'Proof secured. Return to '+job.issuerName+' in '+location(s,job.issuer)+' to claim '+job.reward+' bars.':objective(job)+' Target last known in '+location(s,job.target)+'.');
    if(/\b(?:bounties|bounty jobs?|collection jobs?|boarding jobs?|destruction (?:jobs?|contracts?)|any (?:open )?warrants?)\b/.test(q)||/^(?:got|have|offer|any|show|give me|do you have|is there) .*\bbounty\b/.test(q)){
      const type=/alive|surrender|capture/.test(q)?'capture':/collect|debt|money/.test(q)?'collect':/raid|board/.test(q)?'raid':/destroy|destruction|dead|kill/.test(q)?'destroy':undefined;
      return commission(s,r,st,type);
    }
    if(card?.kind==='bounty'){
      const bid=q.match(/^(?:how about|make it|i want|ill do it for|ill take|pay me|what about) (\d+)(?: (?:bars?|credits?|latinum|platinum))?(?: instead)?$/);
      if(bid)return commission(s,r,st,card.job.type,Number(bid[1]));
      if(/\b(?:terms|target|proof|reward|why|where|deal)\b/.test(q) && !/^(?:no deal|deal)$/.test(q))
        return say(objective(card.job)+' Payment is '+card.job.reward+' bars. Target last known in '+location(s,card.job.target)+'.');
      if(/^(?:cancel|no deal|never mind|forget it|pass|no thanks)/.test(q))return {...say('Bounty offer withdrawn.',null),canceled:true};
      if(/^(?:deal|yes|accept|i accept(?: the contract| your offer)?|sounds good|sold|done)$/.test(q))return say('Tap Accept contract to take the bounty.');
      if(!/\b(?:buy|trade|sell|swap|for)\b/.test(q))return say('Name a reward, accept the contract card, or cancel it.');
      return previous.answer(s,r,{...st,contact:{...st.contact,deal:null}},raw,hint);
    }
    return newCredit(s,r,st,raw,hint,q)||previous.answer(s,r,st,raw,hint);
  }
  function bountyConversation(s,r,st,q,job,card){
    const offer=card?.kind==='bounty'?card.job:null;
    const j=offer||job;
    if(!j||(!same(r,j.issuer)&&!same(r,j.target)))return null;
    const issuer=same(r,j.issuer),name=issuer?j.name:j.issuerName;
    if(!/\b(?:dont want|do not want|anything but) (?:them |the target )?alive\b/.test(q)&&/\b(?:alive|surrender|spare (?:them|the target)|without killing|no kill|nonlethal|no killing)\b/.test(q)){
      if(!issuer)return say(j.type==='capture'?'Disable our engines and open the warrant here. The surrender record will identify this crew.':'Your warrant doesn’t offer surrender terms. Take that up with '+name+'.');
      if(j.type==='collect')return say('Keep the debtor alive. Return the outstanding '+j.amount+' bars and the collection receipt.');
      if(j.failed||j.proof)return say('That warrant has already been resolved. Its terms are closed.',null);
      if(j.type==='capture')return say(objective(j));
      if(offer)return commission(s,r,st,'capture',j.reward);
      const details=objective({...j,type:'capture'})+' The reserved reward stays '+j.reward+' bars.';
      return say('I’ll take a surrender. '+details,{kind:'bountyChange',jobId:j.id,details,give:[],take:[]});
    }
    const context=st.contact.chat?.topic==='bountyAccount';
    const motive=/\b(?:why|motive|reason|your side|their side|your (?:own )?(?:story|version)|what (?:did (?:they|you) do|happened|is this (?:for|about))|who (?:started|shot|fired)|shoot first|fired first|what did they owe|tell me about (?:the |your )?(?:claim|warrant|target))\b/.test(q);
    const placeQuestion=/^(?:where|when) (?:did (?:this|it|that)(?: happen| start)?|was (?:that|this|the (?:attack|dispute|incident)))\b/.test(q);
    if(!placeQuestion&&!motive&&!(context&&/^(?:how do you know|what else|were you there|can you prove it|and then|tell me more)$/.test(q)))return null;
    const reply=text=>({text,memory:{topic:'bountyAccount',claim:j.claim}});
    if(placeQuestion){
      const system=window.VexedMirrorWorld.systems.find(v=>v.id===j.system);
      return reply((issuer?'Our log':'The claim')+(system?' places it in '+system.name:' has no location for it')+(j.eventDay?' on '+dateLabel(s,j.eventDay,j.eventMinute):', with no recorded date')+'.');
    }
    if(/first|started/.test(q))return reply('The claim records '+j.reason+'. It doesn’t establish who fired first.');
    if(!issuer){
      const journal=st.target.entity.captainJournal;
      const memory=journal?.generation===(r.generation||0)&&journal.entries?.find(e=>j.incident!=null&&e.incident===j.incident&&e.kind==='dispute');
      if(memory)return reply(memory.line+(memory.outcome?' '+memory.outcome:''));
      return reply(name+' says this was over '+j.reason+'. '+(/debt|unpaid|bill|payment/.test(j.reason)?'The claim is for '+j.amount+' bars. I can see their figure.':'That’s their account of it.')+' I have no separate log showing how it started.');
    }
    const place=j.system!=null?window.VexedMirrorWorld.systems.find(v=>v.id===j.system)?.name:null;
    const where=(place?' in '+place:'')+(j.eventDay?' on '+dateLabel(s,j.eventDay,j.eventMinute):'');
    if(/damage|attack|fire/.test(j.reason))return reply('Our damage log names '+name+' in the hit on our hull'+where+'. That hit is why I posted the warrant.');
    if(/unpaid|bill|payment|debt/.test(j.reason))return reply(name+' left a bill of '+j.amount+' bars unpaid'+where+'. I want the money returned to my crew.');
    return reply('My crew filed this claim against '+name+' over '+j.reason+where+'. '+objective(j));
  }
  function validateJob(s,r,st,j){
    const target=ship(s,j.target),g=st.target.entity.bountyGrievance;
    if(st.tradeError)throw Error(st.tradeError);
    if(!same(r,j.issuer)||!g||g.id!==j.claim||st.contact.closedClaim===j.claim||s.shipCommunications?.bounty||!alive(target)||target.playerOwned)
      throw Error('That commission is no longer available.');
    if(comms().funds(st.target.entity)<j.reward)throw Error('The reward is no longer funded.');
  }
  function recordSale(s,r,st,d){
    return {id:st.contact.cardId,owner:r,name:st.name,total:d.total,deposit:round(d.total-d.due),due:d.due,items:clone(d.take),
      openedDay:gameDay(s),dueDay:d.dueDay,rate:d.rate||0,started:now(s),lastVisit:now(s),visit:0,dodgedVisit:0,dodges:0};
  }
  function chooseHunter(s,owner,debt){
    const creditor=ship(s,owner);
    if(!creditor)return null;
    const fee=Math.min(Math.ceil(balance(s,debt).total*.2),Math.floor(comms().funds(creditor)));
    if(owner.category==='civilian' && (creditor.crewTraits?.aggression>=.65 || !fee))return {hunter:owner,fee:0};
    const crew=window.nativeNpcLives.members(s,creditor.system).find(h=>h!==creditor && alive(h) && !h.playerOwned && !h.journey &&
      h.phase!=='disabled' && !h.disputeId && !h.retaliationId && !h.factionResponse && !h.cargo && !h.scriptedDemo &&
      !h.task?.agreement && !contact(s,refOf(h)).debt && !s.shipCommunications?.hunts?.some(v=>same(v.hunter,refOf(h))));
    if(crew&&fee)return {hunter:refOf(crew),fee};
    return owner.category==='civilian'?{hunter:owner,fee:0}:null;
  }
  function panels(s,r){
    const result=[],a=assigned(s,r),job=s.shipCommunications?.bounty;
    if(a)result.push({title:'Outstanding balance',text:summary(a.debt,s),button:'Pay '+balance(s,a.debt).total+' bars',action:'pay-debt',id:payToken(s,a.debt)});
    if(job){
      let text=objective(job)+' Reward: '+job.reward+' bars. ';
      if(job.failed)text+=job.failed;
      else if(job.proof)text+='Proof aboard: '+job.proof.kind+'. Return to '+job.issuerName+' in '+location(s,job.issuer)+'.';
      else text+='Target last known in '+location(s,job.target)+'.';
      const panel={title:bountyName[job.type],text,id:job.id};
      if(job.proof&&same(job.issuer,r))Object.assign(panel,{button:'Turn in proof · '+job.reward+' bars',action:'redeem-bounty'});
      if(!job.failed&&!job.proof&&same(job.target,r)&&job.type==='collect')Object.assign(panel,{button:'Demand outstanding funds',action:'collect-bounty'});
      if(!job.failed&&!job.proof&&same(job.target,r)&&job.type==='capture')Object.assign(panel,{button:'Record crew surrender',action:'surrender-bounty'});
      result.push(panel);
      if(!job.proof || !alive(ship(s,job.issuer)))result.push({title:'Contract controls',text:'Release this commission and its reserved reward.',button:'Abandon contract',action:'abandon-bounty',id:job.id});
    }
    return result;
  }
  function operate(s,r,st,action,id,save,spoken){
    const data=s.shipCommunications;
    if(!data)return {ok:false,error:'No active agreement.'};
    const account=assigned(s,r),job=data.bounty,at=now(s);
    if(action==='visit-debt'&&(!account || st.distance>comms().tradeRange || at-account.debt.lastVisit<60))return {ok:true};

    const next=clone(data),balances=new Map();
    function change(h,n){
      if(!h||!Number.isFinite(n))throw Error('The account is unavailable.');
      const field=h===s?'latinum':'credits';
      if(n<0 && (h===s?h.latinum:comms().funds(h)) < -n)throw Error('There are not enough available bars to cover that payment.');
      if(!balances.has(h))balances.set(h,h[field]);
      h[field]=round((h[field]||0)+n);
    }
    let text,undoCargo;
    try{
      if(['visit-debt','defer-debt','pay-debt','accept-amendment'].includes(action)){
        const amend=action==='accept-amendment'?st.contact.deal:null;
        if(!account)throw Error('That account is no longer open.');
        const c=next.contacts[key(account.owner)],debt=c.debt,b=balance(s,debt);
        if(amend){
          if(id!==st.contact.cardId||amend.kind!=='amendment'||amend.account!==debt.id||amend.revision!==(debt.revision||0)||amend.quotedDay!==gameDay(s)||!same(r,account.owner))
            throw Error('Those terms have changed. Ask for a fresh card.');
        }else if(id!==(action==='pay-debt'?payToken(s,debt):debt.id))throw Error('That balance has changed. Use the current account card.');
        if(action==='visit-debt'){
          debt.visit++;debt.lastVisit=at;
          if(debt.dueDay==null)debt.interestDay=debt.dueDay=gameDay(s);
        }else if(action==='defer-debt'){
          if(spoken&&c.deal?.kind==='amendment'){
            const row=next.history.find(v=>v.card?.id===c.cardId);
            if(row)row.card.status='Canceled';
            c.deal=null;c.cardId=null;
          }
          if(!debt.visit||debt.visit===debt.dodgedVisit||gameDay(s)<(debt.dueDay||0)){
            text=summary(debt,s)+' I’ll ask again on a later hail.';
          }else{
            debt.dodges++;debt.dodgedVisit=debt.visit;
            text=debt.dodges===1?'You passed on payment this time. I’m writing this down.':'I’ve asked more than once. Next time I’ll send someone to collect.';
            if(debt.dodges>=3){
              const hunts=next.hunts||=[];
              if(!hunts.some(v=>v.id===debt.id)){
                const assignment=chooseHunter(s,account.owner,debt);
                if(assignment){
                  if(assignment.fee)change(ship(s,account.owner),-assignment.fee);
                  hunts.push({id:debt.id,owner:account.owner,...assignment});
                }
              }
              const hunt=hunts.find(v=>v.id===debt.id);
              text=hunt?(hunt.fee?'I’ve hired '+ship(s,hunt.hunter).name+' to collect.':'I’m coming to collect this myself.'):'I’m looking for a collector.';
            }
          }
        }else{
          const creditor=ship(s,account.owner);
          if(st.distance>comms().tradeRange||!alive(creditor))throw Error('Meet the creditor or collector within transfer range.');
          if(amend?.until){
            if(amend.until<=gameDay(s)||debt.dodges>=2||st.terms.tier==='closed'||st.terms.tier==='wary')throw Error('Those extension terms are no longer available.');
            debt.interest=b.interest;debt.interestTicks=b.interestTicks;debt.dueDay=debt.interestDay=amend.until;
            debt.extensions=(debt.extensions||0)+1;
            text='Extension granted. '+summary(debt,s);
          }else{
            const amount=amend?amend.amount:b.total;
            if(!(amount>0&&amount<=b.total))throw Error('That payment exceeds the current balance.');
            if(amend&&amend.give[0].key!==cash){
              const value=barter.values(s,r,st,amend)[0];
              if(round(value)<amount)throw Error('The cargo valuation has changed. Ask for a fresh card.');
              undoCargo=barter.settle(s,r,st,amend);
            }else{change(s,-amount);change(creditor,amount);}
            const interestPaid=Math.min(b.interest,amount);
            debt.interestTicks=b.interestTicks-Math.round(interestPaid*1e7);debt.interest=round(debt.interestTicks/1e7);debt.due=round(debt.due-(amount-interestPaid));
            debt.interestDay=Math.max(debt.dueDay||gameDay(s),gameDay(s));
            debt.paid=round((debt.paid||0)+amount);
            const goods=amend&&amend.give[0].key!==cash?barter.list(amend.give):null;
            if(goods)debt.cargoCredit=round((debt.cargoCredit||0)+amount);
            debt.lastPayment={day:gameDay(s),minute:eventMinute(s),amount,goods};
            if(amount===b.total){
              const hunt=next.hunts?.find(v=>v.id===debt.id);
              if(hunt?.fee){const hunter=ship(s,hunt.hunter);change(alive(hunter)?hunter:creditor,hunt.fee);}
              if(hunt)next.hunts=next.hunts.filter(v=>v.id!==debt.id);
              c.lastRepayment={id:debt.id,amount,at,...debt.lastPayment};c.repaidCount=debt.dodges?Math.max(0,(c.repaidCount||0)-1):(c.repaidCount||0)+1;delete c.debt;
              text='Credited '+amount+' bars to '+debt.name+'. Your balance is zero.';
            }else text='Credited '+amount+' bars. '+summary(debt,s);
          }
          debt.revision=(debt.revision||0)+1;debt.dodgedVisit=debt.visit;
          if(c.deal?.kind==='amendment'){
            const row=next.history.find(v=>v.card?.id===c.cardId);
            if(row)row.card.status=amend?'Completed':'Replaced';
            c.deal=null;c.cardId=null;
          }
        }
      }else{
        const amendment=action==='accept-bounty-change'?st.contact.deal:null;
        if(!job||(amendment?amendment.kind!=='bountyChange'||st.contact.cardId!==id||amendment.jobId!==job.id:id!==job.id))throw Error('That bounty is no longer open.');
        const j=next.bounty,issuer=ship(s,j.issuer);
        if(action==='accept-bounty-change'){
          if(!amendment||!same(r,j.issuer)||j.proof||j.failed||j.type==='collect'||!alive(ship(s,j.target))||st.distance>comms().tradeRange)throw Error('The warrant can no longer be revised.');
          j.type='capture';const c=next.contacts[key(r)];c.deal=null;c.cardId=null;
          const row=next.history.find(v=>v.card?.id===id);if(row)row.card.status='Accepted';
          text='Surrender terms accepted. '+objective(j);
        }else if(action==='surrender-bounty'){
          if(j.type!=='capture'||j.proof||j.failed||!same(r,j.target)||!alive(st.target.entity)||!st.disabled||st.distance>comms().tradeRange)throw Error('Hail the named, disabled ship within transfer range while its crew is alive.');
          j.proof={kind:'signed surrender record',target:j.target,at};text='Our crew surrenders. Our transponder has signed the warrant. Keep us alive until you turn it in.';
        }else if(action==='collect-bounty'){
          if(j.type!=='collect'||j.proof||j.failed||!same(r,j.target))throw Error('This is not the named debtor.');
          if(st.distance>comms().tradeRange)throw Error('Move within transfer range to collect.');
          if(!st.disabled && (st.fighting||st.target.entity.crewTraits?.aggression>=.65))throw Error('I dispute that claim. You’ll have to disable my ship to collect.');
          const n=round(j.amount-(j.recovered||0));
          change(st.target.entity,-n);change(s,n);j.recovered=j.amount;
          j.proof={kind:'collection receipt',target:j.target,at};
          text='Received '+n+' bars. Return '+j.amount+' to '+j.issuerName+' for your reward.';
        }else if(action==='redeem-bounty'){
          if(j.failed||j.type==='capture'&&!alive(ship(s,j.target))||!same(r,j.issuer)||!j.proof||!same(j.proof.target,j.target)||st.distance>comms().tradeRange)throw Error('Bring the required proof back within range of the issuing ship.');
          if(j.type==='collect'){change(s,-j.amount);change(issuer,j.amount);}
          change(s,j.reward);next.contacts[key(r)].closedClaim=j.claim;
          delete next.bounty;text='Proof verified. '+j.reward+' bars paid. Contract complete.';
        }else if(action==='abandon-bounty'){
          if(issuer&&j.type==='collect'&&j.recovered>0){
            const amount=j.recovered;change(s,-amount);change(issuer,amount);
            next.contacts[key(j.issuer)].closedClaim=j.claim;
          }
          if(issuer)change(issuer,j.reward);
          delete next.bounty;text='Contract released. No reward claimed.';
        }else throw Error('Unknown contract action.');
      }
      if(text){
        next.history.push({at,ship:key(r),name:st.name,action,message:spoken||({'accept-amendment':'Accept terms','accept-bounty-change':'Accept terms','surrender-bounty':'Record surrender','pay-debt':'Pay balance','defer-debt':'Payment deferred','collect-bounty':'Collect funds','redeem-bounty':'Turn in proof','abandon-bounty':'Abandon contract'})[action],text});
        next.history=next.history.slice(-40);
      }
      s.shipCommunications=next;
      const result=(save||(()=>window.nativeSaveStorage.write(s)))();
      if(!result?.ok)throw Error(result?.error||'Unable to save this agreement.');
      return {ok:true,text};
    }catch(e){
      undoCargo?.();
      for(const [h,b] of balances)h[h===s?'latinum':'credits']=b;
      s.shipCommunications=data;return {ok:false,error:e.message};
    }
  }
  function loot(s,r,item,n){
    const j=s.shipCommunications?.bounty;
    if(!j||j.failed||j.proof||!same(j.target,r)||!(n>0)||!['collect','raid'].includes(j.type))return;
    const before=j.recovered||0;
    if(j.type==='collect'){
      if(item!==cash)return;
      j.recovered=Math.min(j.amount,round(before+n));
      if(j.recovered===j.amount)j.proof={kind:'collection receipt',target:r,at:now(s)};
    }else j.proof={kind:'boarding receipt',item,target:r,at:now(s)};
    return ()=>{delete j.proof;if(before)j.recovered=before;else delete j.recovered;};
  }
  function collectionTarget(s,h){
    if(!h.factionResponse?.collection||h.system!==s.system||s.hull<=0||s.landed||s.journey||s.localCruise)return null;
    if(!s.shipCommunications?.hunts?.some(v=>same(v.hunter,refOf(h))))return null;
    return window.nativeShipDefinitions.describe(s,s,{category:'player'});
  }
  function pursue(s){
    const data=s.shipCommunications;
    if(!data?.hunts?.length)return;
    const at=now(s);
    if((data.nextCollectionAt||0)>at)return;
    data.nextCollectionAt=at+5;
    for(const hunt of data.hunts){
      let h=ship(s,hunt.hunter);
      const creditor=ship(s,hunt.owner);
      if(!alive(creditor)){
        data.hunts=data.hunts.filter(v=>v!==hunt);
        const c=data.contacts[key(hunt.owner)];
        if(c?.debt?.id===hunt.id){c.writtenOff=hunt.id;delete c.debt;}
        if(creditor&&hunt.fee)creditor.credits=round(creditor.credits+hunt.fee);
        continue;
      }
      if(!alive(h)||h.playerOwned){
        if(hunt.fee){creditor.credits=round(creditor.credits+hunt.fee);hunt.fee=0;}
        if(hunt.owner.category==='civilian'){hunt.hunter=hunt.owner;h=creditor;}else continue;
      }
      if(h.journey||h.disputeId||h.retaliationId||h.phase==='disabled'||h.factionResponse&&!h.factionResponse.collection)continue;
      if(h.system!==s.system){
        if(!h.cargo && !h.task?.agreement && !h.dockingMove && !h.warpVisual && (h.task?.reason!=='Following an unpaid captain'||h.task.status!=='active'||h.task.destination?.system!==s.system))
          window.nativeNpcLives.transfer(s,h,s.system,'Following an unpaid captain');
        continue;
      }
      if(s.landed||s.journey||s.localCruise||s.hull<=0||window.nativeShipComms.ceasefireFor(s,h) || window.nativeShipCloak?.canTrack(s,{id:h.id,entity:h},{id:'player',entity:s})===false)continue;
      const target=window.nativeShipDefinitions.describe(s,s,{category:'player'});
      if(window.nativeNpcLives.respondToThreat(s,h,target) && h.factionResponse){
        h.factionResponse.collection=true;
        if(!hunt.announced && Math.hypot(h.x-target.x,h.y-target.y)<800){
          window.nativeCivilianTraffic.hail(s,h,'Open a channel. I’m here for the '+balance(s,contact(s,hunt.owner).debt).total+' bars you owe.');hunt.announced=true;
        }
      }
    }
  }
  window.nativeCaptainContracts=Object.freeze({validateCredit,validateJob,recordSale,assigned,summary,balance,panels,operate,loot,impact,evidence,pursue,collectionTarget,objective});
  window.nativeCaptainConversation=Object.freeze({...previous,answer});
})();
