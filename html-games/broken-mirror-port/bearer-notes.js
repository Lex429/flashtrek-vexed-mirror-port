// A signed note has one custodian: a ship, the player, or a physical cargo pod.
(() => {
  'use strict';
  const player='player', icon='assets/ui/debt-note.svg';
  const round=n=>Math.round(n*1000)/1000;
  const tag=r=>[r.category,r.id,r.generation||0].join(':');
  const ref=(s,h)=>({category:s.solEconomy?.freighters?.includes(h)?'tug':'civilian',id:String(h.id),generation:h.lifeGeneration||0});
  const address=(s,h)=>h===s?player:tag(ref(s,h));
  const records=s=>s.bearerNotes?.claims||[];
  const contacts=s=>s.shipCommunications?.contacts||{};
  function issue(s,owner,debtor,amount,reason){
    if(!Number.isFinite(amount)||amount<=0||owner===debtor)return;
    const book=s.bearerNotes||={serial:0,claims:[]},serial=++book.serial;
    const n={id:'iou:n:'+serial,serial,holder:address(s,owner),debtor:address(s,debtor),borrower:debtor.name||s.shipName,issuer:owner.name||s.shipName,face:amount,due:amount,reason,day:s.day||1};
    book.claims.push(n);return n;
  }
  function playerLoan(s,c){
    const d=c?.debt;if(!d)return null;
    return {id:'iou:p:'+d.id,holder:d.notePod||tag(d.owner),debtor:player,borrower:s.shipName||'Player',issuer:d.originalCreditor||d.name,face:round(d.total-(d.deposit||0)),last:d.lastPayment,revision:d.revision||0,due:window.nativeCaptainContracts?.balance(s,d).total??d.due,day:d.openedDay,deadline:d.dueDay,rate:d.rate||0,loan:d,contact:c};
  }
  function lookup(s,id){
    if(id.startsWith('iou:n:'))return records(s).find(n=>n.id===id);
    const c=Object.values(contacts(s)).find(c=>c.debt&&'iou:p:'+c.debt.id===id);return playerLoan(s,c);
  }
  function owned(s,h){
    const a=address(s,h),out=records(s).filter(n=>n.holder===a&&n.due>0);
    if(h!==s){const note=playerLoan(s,contacts(s)[a]);if(note?.holder===a)out.push(note);}
    return out;
  }
  const title=n=>'IOU '+(n.serial?'#'+n.serial+' ':'')+'— '+n.borrower;
  const description=n=>n.borrower+' owes '+n.due+' bars. Issued to '+n.issuer+(n.day?' on Day '+n.day:'')+'. Original amount '+n.face+' bars.'+(n.deadline?' Due Day '+n.deadline+'.':'')+(n.rate?' Interest '+round(n.rate*100)+'% per late game day.':'')+(n.last?' Last credit '+n.last.amount+' bars on Day '+n.last.day+'.':'')+(n.reason?' '+n.reason+'.':'')+(n.inheritedFrom?' Recovered from the estate of '+n.inheritedFrom+'.':'');
  const rows=(s,h)=>owned(s,h).map(n=>({key:n.id,destinationKey:n.id,name:title(n),description:description(n),note:true,face:n.due,revision:n.revision||0,amount:1,unit:'',mass:0,icon}));
  function releaseHunt(s,d){
    const data=s.shipCommunications,order=data?.hunts?.find(v=>v.id===d.id);if(!order)return;
    // Keep the funded collection escrow with its original recipient.
    const h=order.hunter.category==='tug'?s.solEconomy?.freighters?.find(v=>String(v.id)===String(order.hunter.id)):window.nativeNpcLives.find(s,order.hunter.id);
    if(h&&(h.lifeGeneration||0)===(order.hunter.generation||0))h.credits=round((h.credits||0)+(order.fee||0));
    data.hunts=data.hunts.filter(v=>v!==order);
    return h;
  }
  function relocate(s,n,to,heir){
    if(!n.loan){
      if(!to.startsWith('pod:'))delete n.heir;
      n.holder=to;n.revision=(n.revision||0)+1;if(to===n.debtor){n.due=0;n.closed='Returned to debtor';}
      if(heir)n.inheritedFrom=heir;return;
    }
    const d=n.loan,c=n.contact;
    if(c.deal?.kind==='amendment'){c.deal=null;c.cardId=null;}
    d.revision=(d.revision||0)+1;
    if(to.startsWith('pod:')){d.notePod=to;return;}
    delete c.debt;
    if(to===player){c.writtenOff=d.id;c.noteClosed='You recovered your own IOU. The balance is zero.';return;}
    const h=[...(s.civilianTraffic?.ships||[]),...(s.solEconomy?.freighters||[])].find(v=>address(s,v)===to);
    if(!h)throw Error('The new holder is unavailable.');
    const next=s.shipCommunications.contacts[to]||={};
    if(next.debt)throw Error('That crew already holds your open account.');
    c.successor=h.name;d.originalCreditor||=d.name;d.owner=ref(s,h);d.name=h.name;delete d.notePod;delete d.estate;
    (d.events||=[]).push('Signed note recovered from '+(heir||'its former holder')+' by '+h.name+'.');next.debt=d;
  }
  function stage(s,from,to,id,n){
    const note=lookup(s,id),source=typeof from==='string'?from:address(s,from),dest=typeof to==='string'?to:address(s,to);
    if(n!==1||!note||!(note.due>0)||note.holder!==source||dest===source)return {ok:false,error:'The original signed IOU is no longer available.'};
    const ledger=s.shipCommunications,prev=note.loan?JSON.parse(JSON.stringify(ledger)):{...note};
    let hunter,fee=0;
    const undo=()=>{if(note.loan){s.shipCommunications=ledger;Object.assign(ledger,prev);if(hunter)hunter.credits=round(hunter.credits-fee);}else{for(const k of Object.keys(note))delete note[k];Object.assign(note,prev);}};
    try{
      if(note.loan){fee=s.shipCommunications.hunts?.find(v=>v.id===note.loan.id)?.fee||0;hunter=releaseHunt(s,note.loan);}
      relocate(s,note,dest);return {ok:true,destinationKey:id,undo};
    }catch(e){undo();return {ok:false,error:e.message};}
  }
  function reconcile(s,c,h){
    const n=playerLoan(s,c);if(!n||n.loan.notePod)return;
    if(h)wreck(s,h);else cancel(s,n);
  }
  function locate(s){
    return Object.values(contacts(s)).filter(c=>c.debt).map(c=>{
      const n=playerLoan(s,c);
      if(c.debt.notePod){const pod=s.cargoContainers?.items?.find(p=>p.noteId===n.id);
        return n.due+' bars: the original is in wreckage in '+(window.VexedMirrorWorld?.systems?.find(v=>v.id===pod?.system)?.name||'an uncharted system')+'.';}
      return n.due+' bars: '+c.debt.name+' holds the original.';
    }).join(' ');
  }
  function cancel(s,n){
    if(n.loan){releaseHunt(s,n.loan);n.contact.writtenOff=n.loan.id;n.contact.noteClosed='The original IOU was destroyed. The balance is zero.';delete n.contact.debt;
      if(n.contact.deal?.kind==='amendment'){n.contact.deal=null;n.contact.cardId=null;}}
    else{n.due=0;n.closed='Original destroyed';n.holder=null;}
  }
  function wreck(s,h,roll=Math.random){
    const notes=owned(s,h);if(!notes.length)return;
    const origin=window.nativeManualFlight?.anchor(h.system??s.system),p=h===s?window.nativeManualFlight?.position(s):null;
    for(const n of notes){
      if(!origin||roll()<.5){cancel(s,n);continue;}
      const root=s.cargoContainers||={version:1,nextId:1,items:[]},id='cargo:'+root.nextId++;
      const pod={id,noteId:n.id,key:n.id,amount:1,name:(n.heir===player?'Bequest for '+s.shipName+' · ':'')+title(n),estate:h.name||s.shipName,government:h.ownerGovernmentId,system:h.system??s.system,hull:3,
        pose:{x:p?.x??origin.x+h.x,y:p?.y??origin.y+h.y,heading:0,vx:0,vy:0,spin:0,at:window.nativeSimulation.seconds(s)}};
      if(n.loan)releaseHunt(s,n.loan);
      relocate(s,n,'pod:'+id);root.items.push(pod);
    }
    window.nativeShipSystems?.refreshDestructibles?.(s);
  }
  function recover(s,pod,h){
    const n=lookup(s,pod.noteId),moved=stage(s,'pod:'+pod.id,h,pod.noteId,1);
    if(moved.ok&&n&&!n.loan&&pod.estate){n.inheritedFrom=pod.estate;delete n.heir;}
    return moved;
  }
  function burn(s,pod){
    const n=lookup(s,pod.noteId);if(n?.holder!=='pod:'+pod.id)return ()=>{};
    const previous=n.loan?JSON.parse(JSON.stringify(s.shipCommunications)):{...n};cancel(s,n);
    return ()=>{if(n.loan)s.shipCommunications=previous;else{for(const k of Object.keys(n))delete n[k];Object.assign(n,previous);}};
  }
  function salvage(s){
    if(!s.cargoContainers?.items.some(p=>p.noteId))return;
    const now=window.nativeSimulation.seconds(s);
    for(const pod of s.cargoContainers.items){
      if(!pod.noteId||now-pod.pose.at<60)continue;
      const origin=window.nativeManualFlight?.anchor(pod.system);if(!origin)continue;
      const nearby=(s.civilianTraffic?.ships||[]).filter(h=>h.system===pod.system&&h.hull>0&&!h.journey&&h.phase!=='disabled'&&Math.hypot(origin.x+h.x-pod.pose.x,origin.y+h.y-pod.pose.y)<=350);
      nearby.sort((a,b)=>Number(b.ownerGovernmentId===pod.government)-Number(a.ownerGovernmentId===pod.government));
      for(const h of nearby){if(!recover(s,pod,h).ok)continue;
        s.cargoContainers.items=s.cargoContainers.items.filter(v=>v!==pod);window.nativeShipSystems?.refreshDestructibles?.(s);break;}
    }
  }
  function settle(s,n,debtor,owner,limit){
    const amount=round(Math.min(n.due,window.nativeShipComms.funds(debtor),limit));if(!(amount>0))return 0;
    debtor.credits=round(debtor.credits-amount);
    const field=owner===s?'latinum':'credits';owner[field]=round((owner[field]||0)+amount);
    n.last={amount,day:s.day||1};n.due=round(n.due-amount);if(!n.due){n.closed='Paid';n.holder=null;}return amount;
  }
  function collect(s,st,id,save){
    const n=lookup(s,id),h=st.target.entity;
    if(!n||n.holder!==player||n.debtor!==address(s,h)||st.distance>window.nativeShipComms.tradeRange||st.fighting)return {ok:false,error:'Present the original note to the named debtor within range.'};
    const before={...n},credits=h.credits,wallet=s.latinum,amount=settle(s,n,h,s,n.due);
    if(!amount)return {ok:false,error:'The debtor has no unreserved bars to pay right now.'};
    try{if(!save?.()?.ok)throw Error('Unable to save this payment.');}
    catch(e){for(const k of Object.keys(n))delete n[k];Object.assign(n,before);h.credits=credits;s.latinum=wallet;return {ok:false,error:e.message};}
    return {ok:true,text:'Collected '+amount+' bars. Remaining balance '+n.due+'.'};
  }
  function tick(s){
    salvage(s);
    let ships;
    for(const n of records(s)){
      if(!(n.due>0)||n.holder===player||!n.holder||n.holder.startsWith('pod:'))continue;
      ships||=new Map([...(s.civilianTraffic?.ships||[]),...(s.solEconomy?.freighters||[])].map(v=>[address(s,v),v]));
      const h=ships.get(n.holder),d=ships.get(n.debtor);
      if(h?.hull>0&&d?.hull>0&&!h.journey&&!d.journey&&h.phase==='docked'&&d.phase==='docked'&&h.system===d.system&&h.port===d.port&&!h.disputeId&&!d.disputeId&&Math.hypot(h.x-d.x,h.y-d.y)<=350)settle(s,n,d,h,n.due);
    }
  }
  function agreement(s,r,st,raw){
    if(!/lend|loan|inherit|bequeath|leave me|name me/i.test(raw))return null;
    const q=window.nativeCaptainBargaining.bargainingWords(raw);
    if(/^(?:if|what if|suppose)|\b(?:dont|never|wont)\b/.test(q))return null;
    let kind,details,id,amount;
    if(/\b(?:lend|loan) (?:you |your crew )?(\d+(?:\.\d+)?) (?:bars?|latinum)/.test(q)){
      amount=Number(q.match(/(?:lend|loan) (?:you |your crew )?(\d+(?:\.\d+)?)/)[1]);kind='fundNote';
      if(!(amount>0&&Math.round(amount*1000)===amount*1000&&amount<=s.latinum&&amount<=300)||st.tradeError)return {text:st.tradeError||'Offer between 0.001 and 300 bars that you have aboard.',deal:null};
      details='You lend us '+amount+' bars. We give you our signed IOU for '+amount+' bars, payable on presentation from our available funds.';
    }else if(/(?:inherit|bequeath|leave me|name me.*heir)/.test(q)&&/iou|note|heir/.test(q)){
      const notes=owned(s,st.target.entity).filter(n=>!n.loan&&n.due>0);
      const num=q.match(/#(\d+)/),note=num?notes.find(n=>n.serial===Number(num[1])):notes.length===1?notes[0]:null;
      if(!note||st.terms.tier!=='trusted'||st.tradeError)return {text:st.tradeError||(!note?'Name an IOU number that our crew holds.':'I don’t know you well enough to name you as heir.'),deal:null};
      kind='bequest';id=note.id;details='Our crew names you heir to '+title(note)+'. If the document survives our wreck, recover it before another ship does.';
    }else return null;
    return {text:details+' Tap Accept terms.',deal:{kind,details,id,amount,give:[],take:[]},memory:{topic:'captainAgreement'}};
  }
  function sign(s,h,st,card){
    if(st.tradeError)throw Error(st.tradeError);
    if(card.kind==='bequest'){
      const n=lookup(s,card.id);if(!n||n.due<=0||n.holder!==address(s,h)||st.terms.tier!=='trusted')throw Error('Those inheritance terms are no longer available.');
      const old=n.heir;n.heir=player;return ()=>{if(old===undefined)delete n.heir;else n.heir=old;};
    }
    const val=card.amount;if(!(Number.isFinite(val)&&val>0&&val<=300&&s.latinum>=val))throw Error('You can no longer fund that loan.');
    const before=s.bearerNotes?JSON.parse(JSON.stringify(s.bearerNotes)):null,wallet=s.latinum,credits=h.credits;
    s.latinum=round(wallet-val);h.credits=round((credits||0)+val);issue(s,s,h,val,'Signed cash loan');
    return ()=>{s.latinum=wallet;h.credits=credits;if(before)s.bearerNotes=before;else delete s.bearerNotes;};
  }
  window.nativeDebtNotes=Object.freeze({locate,reconcile,sign,agreement,rows,owned,title,description,lookup,stage,issue,wreck,recover,burn,tick,collect,address,icon});
})();
