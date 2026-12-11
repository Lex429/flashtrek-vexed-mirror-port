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
  function validateCredit(st,d){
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
  function evidence(s,owner,target,reason,value){
    if(!alive(owner)||!alive(target)||owner===target||owner.playerOwned||target.playerOwned)return;
    const at=now(s),old=owner.bountyGrievance;
    if(old?.generation===(owner.lifeGeneration||0) && same(old.target,refOf(target)) && at-old.at<180)return;
    owner.bountyGrievance={generation:owner.lifeGeneration||0,target:refOf(target),reason,value:Math.max(1,Math.ceil(value)),at,
      id:key(refOf(owner))+'/'+key(refOf(target))+'/'+at};
  }
  function impact(s,h,result,hit){
    if(result.destroyed){
      const job=s.shipCommunications?.bounty;
      if(job && !job.proof && same(job.target,refOf(h))){
        const shooter=window.nativeFactionDefence?.sourceId(hit);
        if(job.type==='destroy' && !hit.physicalContact && hit.source!=='environment' && ((hit.source==='player'||hit.sourceId!=null)&&shooter==='player'||hit.sourcePlayerOwned===true))
          job.proof={kind:'flight recorder',at:now(s),target:job.target};
        else job.failed='The assigned ship was destroyed before you obtained the required proof.';
      }
    }else if(result.hullDamage>0 && hit.source==='ai' && !hit.sourcePlayerOwned && !hit.physicalContact && hit.sourceId!=null && (!h.bountyGrievance || h.bountyGrievance.generation!==(h.lifeGeneration||0) || now(s)-h.bountyGrievance.at>=180)){
      const other=window.nativeNpcLives.find(s,hit.sourceId);
      if(other)evidence(s,h,other,'damage to our hull',result.hullDamage*2);
    }
  }
  const bountyName={collect:'Debt collection',raid:'Boarding contract',destroy:'Destruction contract'};
  function location(s,r){
    const h=ship(s,r);
    if(!alive(h))return 'out of contact';
    const id=h.system;
    return window.VexedMirrorWorld.systems.find(v=>v.id===id)?.name||'system '+id;
  }
  function objective(j){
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
    const job={issuer:r,issuerName:st.name,target:g.target,name:h.name||('Ship '+h.id),claim:g.id,type,amount:g.value,reward:fee,reason:g.reason};
    return say((reward>fee?'My limit is '+fee+' bars. ':'')+'Over '+g.reason+'. '+objective(job)+' Last known in '+location(s,job.target)+'. I’ll pay '+fee+' bars on proof.',{kind:'bounty',give:[],take:[],job});
  }
  function assigned(s,r){
    const data=s.shipCommunications;
    if(contact(s,r).debt)return {owner:r,debt:contact(s,r).debt};
    const order=data?.hunts?.find(h=>same(h.hunter,r));
    const debt=order && contact(s,order.owner).debt;
    return debt?{owner:order.owner,debt}:null;
  }
  function summary(debt){return 'You paid '+debt.deposit+' of '+debt.total+' bars. You still owe '+debt.due+' bars to '+debt.name+'.';}
  const laterRefusal=/^(?:(?:no |sorry )?(?:not now|maybe later|ill pay (?:you )?(?:later|next time)|i will pay (?:you )?(?:later|next time)|i cant pay(?: you)?(?: now)?|i wont pay(?: you)?|im not paying(?: you)?|i refuse to pay|give me more time|i need more time)|youll get your money later)$/;
  function answer(s,r,st,raw,hint){
    if(st.target.entity.playerOwned)return previous.answer(s,r,st,raw,hint);
    const q=clean(raw),account=assigned(s,r),job=s.shipCommunications?.bounty,card=st.contact.deal;
    if(!account && !card && st.contact.lastRepayment && /\b(?:owe|balance|paid you|debt)\b/.test(q))
      return say('Your balance is zero. You paid me the last '+st.contact.lastRepayment.amount+' bars.');
    if(account){
      if(laterRefusal.test(q))return {...say(summary(account.debt)),refuseDebt:account.owner};
      if(/\b(?:owe|debt|balance|repay|pay (?:you|off|the rest|my|now)|settle up|how much is left)\b/.test(q) && !/\b(?:bounty|job|for \d)\b/.test(q))
        return say(summary(account.debt)+' Tap Pay balance on the account card.');
    }
    if(job && (/\b(?:my bounty|my contract|bounty status|my target|where.*target|my proof|i (?:destroyed|boarded|raided) (?:it|them|the target)|turn (?:it|this) in)\b/.test(q) || same(job.target,r)&&/\b(?:pay up|collect|warrant|bounty|pay the debt)\b/.test(q)))
      return say(job.failed?job.failed:job.proof?'Proof secured. Return to '+job.issuerName+' in '+location(s,job.issuer)+' to claim '+job.reward+' bars.':objective(job)+' Target last known in '+location(s,job.target)+'.');
    if(/\b(?:bounties|bounty jobs?|collection jobs?|boarding jobs?|destruction (?:jobs?|contracts?)|any (?:open )?warrants?)\b/.test(q)||/^(?:got|have|offer|any|show|give me|do you have|is there) .*\bbounty\b/.test(q)){
      const type=/collect|debt|money/.test(q)?'collect':/raid|board/.test(q)?'raid':/destroy|destruction|dead|kill/.test(q)?'destroy':undefined;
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
    return finance(s,r,st,raw,hint,q)||previous.answer(s,r,st,raw,hint);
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
      started:now(s),lastVisit:now(s),visit:0,dodgedVisit:0,dodges:0};
  }
  function chooseHunter(s,owner,debt){
    const creditor=ship(s,owner);
    if(!creditor)return null;
    const fee=Math.min(Math.ceil(debt.due*.2),Math.floor(comms().funds(creditor)));
    if(owner.category==='civilian' && (creditor.crewTraits?.aggression>=.65 || !fee))return {hunter:owner,fee:0};
    const crew=window.nativeNpcLives.members(s,creditor.system).find(h=>h!==creditor && alive(h) && !h.playerOwned && !h.journey &&
      h.phase!=='disabled' && !h.disputeId && !h.retaliationId && !h.factionResponse && !h.cargo && !h.scriptedDemo &&
      !h.task?.agreement && !contact(s,refOf(h)).debt && !s.shipCommunications?.hunts?.some(v=>same(v.hunter,refOf(h))));
    if(crew&&fee)return {hunter:refOf(crew),fee};
    return owner.category==='civilian'?{hunter:owner,fee:0}:null;
  }
  function panels(s,r){
    const result=[],a=assigned(s,r),job=s.shipCommunications?.bounty;
    if(a)result.push({title:'Outstanding balance',text:summary(a.debt),button:'Pay '+a.debt.due+' bars',action:'pay-debt',id:a.debt.id});
    if(job){
      let text=objective(job)+' Reward: '+job.reward+' bars. ';
      if(job.failed)text+=job.failed;
      else if(job.proof)text+='Proof aboard: '+job.proof.kind+'. Return to '+job.issuerName+' in '+location(s,job.issuer)+'.';
      else text+='Target last known in '+location(s,job.target)+'.';
      const panel={title:bountyName[job.type],text,id:job.id};
      if(job.proof&&same(job.issuer,r))Object.assign(panel,{button:'Turn in proof · '+job.reward+' bars',action:'redeem-bounty'});
      if(!job.failed&&!job.proof&&same(job.target,r)&&job.type==='collect')Object.assign(panel,{button:'Demand outstanding funds',action:'collect-bounty'});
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
    let text;
    try{
      if(['visit-debt','defer-debt','pay-debt'].includes(action)){
        if(!account||account.debt.id!==id)throw Error('That account is no longer open.');
        const c=next.contacts[key(account.owner)],debt=c.debt;
        if(action==='visit-debt'){debt.visit++;debt.lastVisit=at;}
        if(action==='defer-debt'&&(!debt.visit||debt.visit===debt.dodgedVisit))text=summary(debt)+' I’ll ask again on a later hail.';
        else if(action==='defer-debt'){
          debt.dodges++;debt.dodgedVisit=debt.visit;
          text=debt.dodges===1?'I’ll give you time. I’m writing this down.':'I’ve asked more than once. Next time I’ll send someone to collect.';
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
        if(action==='pay-debt'){
          if(st.distance>comms().tradeRange)throw Error('Move within transfer range to pay.');
          const creditor=ship(s,account.owner);
          if(!alive(creditor))throw Error('The creditor is no longer available.');
          change(s,-debt.due);change(creditor,debt.due);
          const hunt=next.hunts?.find(v=>v.id===id);
          if(hunt?.fee){const hunter=ship(s,hunt.hunter);change(alive(hunter)?hunter:creditor,hunt.fee);}
          if(hunt)next.hunts=next.hunts.filter(v=>v.id!==id);
          c.lastRepayment={id,amount:debt.due,at};c.repaidCount=debt.dodges?Math.max(0,(c.repaidCount||0)-1):(c.repaidCount||0)+1;delete c.debt;
          text='Paid '+debt.due+' bars to '+debt.name+'. Your balance is zero.';
        }
      }else{
        if(!job||id!==job.id)throw Error('That bounty is no longer open.');
        const j=next.bounty,issuer=ship(s,j.issuer);
        if(action==='collect-bounty'){
          if(j.type!=='collect'||j.proof||j.failed||!same(r,j.target))throw Error('This is not the named debtor.');
          if(st.distance>comms().tradeRange)throw Error('Move within transfer range to collect.');
          if(!st.disabled && (st.fighting||st.target.entity.crewTraits?.aggression>=.65))throw Error('I dispute that claim. You’ll have to disable my ship to collect.');
          const n=round(j.amount-(j.recovered||0));
          change(st.target.entity,-n);change(s,n);j.recovered=j.amount;
          j.proof={kind:'collection receipt',target:j.target,at};
          text='Received '+n+' bars. Return '+j.amount+' to '+j.issuerName+' for your reward.';
        }else if(action==='redeem-bounty'){
          if(j.failed||!same(r,j.issuer)||!j.proof||!same(j.proof.target,j.target)||st.distance>comms().tradeRange)throw Error('Bring the required proof back within range of the issuing ship.');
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
        next.history.push({at,ship:key(r),name:st.name,action,message:spoken||({'pay-debt':'Pay balance','defer-debt':'Payment deferred','collect-bounty':'Collect funds','redeem-bounty':'Turn in proof','abandon-bounty':'Abandon contract'})[action],text});
        next.history=next.history.slice(-40);
      }
      s.shipCommunications=next;
      const result=(save||(()=>window.nativeSaveStorage.write(s)))();
      if(!result?.ok)throw Error(result?.error||'Unable to save this agreement.');
      return {ok:true,text};
    }catch(e){
      for(const [h,b] of balances)h[h===s?'latinum':'credits']=b;
      s.shipCommunications=data;return {ok:false,error:e.message};
    }
  }
  function loot(s,r,item,n){
    const j=s.shipCommunications?.bounty;
    if(!j||j.failed||j.proof||!same(j.target,r)||!(n>0)||j.type==='destroy')return;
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
          window.nativeCivilianTraffic.hail(s,h,'Open a channel. I’m here for the '+contact(s,hunt.owner).debt.due+' bars you owe.');hunt.announced=true;
        }
      }
    }
  }
  window.nativeCaptainContracts=Object.freeze({validateCredit,validateJob,recordSale,assigned,summary,panels,operate,loot,impact,evidence,pursue,collectionTarget,objective});
  window.nativeCaptainConversation=Object.freeze({...previous,answer});
})();
