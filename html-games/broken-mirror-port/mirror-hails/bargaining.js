// Price proposals and counters (CraigslistBargain), needs and persuasion
// (CaSiNo). Chat previews read the same proposal that respond() settles.
(() => {
  'use strict';
  const previous=window.nativeCaptainConversation, api=()=>window.nativeShipComms;
  const cash='supply:latinum', words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
  const clean=s=>s.toLowerCase().replace(/[’']/g,'').replace(/\bplatinum\b/g,'latinum').replace(/\banti[-‐‑– ]matter\b/g,'antimatter').replace(/[?!]/g,' ').replace(/\.(?!\d)/g,' ').replace(/\s+/g,' ').trim();
  const number=/^(\d+(?:\.\d{1,3})?|one|two|three|four|five|six|seven|eight|nine|ten)\b/;
  const currency=/^(?:bars?(?: (?:of )?latinum)?|latinum|credits?|money|cash)$/;
  const money=n=>({key:cash,product:cash,name:'bars',n});
  const list=legs=>legs.map(l=>l.n+' '+(l.key===cash && l.n===1?'bar':l.name)).join(' and ');
  const terms=d=>d.give.length?'You give us '+list(d.give)+'; we give you '+list(d.take)+'.':'We give you '+list(d.take)+' as a favor.';
  const say=(text,deal)=>({text,memory:{topic:'bargaining'},...(deal===undefined?{}:{deal})});
  const amt=m=>words[m]??Number(m);
  const add=(legs,leg)=>{const found=legs.find(l=>l.key===leg.key);if(found)found.n+=leg.n;else legs.push(leg);};
  function parse(s,ref,side,txt,implicit){
    txt=txt.replace(/^(?:my|your|a|an|the) /,'').trim();
    const match=txt.match(number),n=match?amt(match[1]):1;
    if(!(n>0 && n<=1e9) || /^[-+]|\d[.,]\d{4}/.test(txt))throw Error('Give me a positive quantity.');
    const name=txt.replace(number,'').trim().replace(/^(?:tons?|units?)(?: of)?\s+/,'').replace(/^(?:my|your|the) /,'');
    if(currency.test(name)||(!name && implicit && match))return money(n);

    const rows=api().rows(s,ref,side);
    const named=rows.filter(r=>clean(r.name)===name);
    const found=named.length?named:rows.filter(r=>name && (' '+clean(r.name)+' ').includes(' '+name+' '));
    if(!found.length)throw Error(side==='sell'?'I can’t find that item in your hold.':'We have no such item to offer.');
    const loose=found.filter(r=>!r.blocked);
    if(!loose.length)throw Error(found[0].blocked);
    if(new Set(loose.map(r=>r.name)).size>1)throw Error('Which item? '+[...new Set(loose.map(r=>r.name))].slice(0,4).join(', ')+'.');
    const r=loose.find(r=>r.available>=n)||loose[0];
    return {key:r.key,product:r.destinationKey||r.key,name:r.name,n};
  }
  // Resolve "all" once when making the offer. Acceptance rechecks these exact lots.
  function offerLegs(s,ref,side,phrase){
    const out=[];
    for(const part of phrase.split(' and ')){
      const whole=part.match(/^(?:all(?: of)?|every last|the whole stock of) (?:(?:your|my|the|our) )?(.+)$/);
      if(!whole){add(out,parse(s,ref,side,part,true));continue;}
      if(currency.test(whole[1])){
        const n=side==='buy'?api().funds(api().resolve(s,ref).entity):s.latinum;
        if(!(n>0))throw Error('There is no available latinum on that side of the deal.');
        add(out,money(n));continue;
      }
      const named=parse(s,ref,side,whole[1]);
      const rows=api().rows(s,ref,side).filter(r=>r.name===named.name&&!r.blocked&&r.available>0);
      if(!rows.length)throw Error('None of that stock is available to trade.');
      for(const r of rows)add(out,{key:r.key,product:r.destinationKey||r.key,name:r.name,n:r.available});
    }
    return out;
  }
  function disposition(ref,st){
    const roll=window.nativeCaptainVoices.crewHash(ref,'bargaining temperament')%12;
    if(st.terms.tier==='closed'||st.terms.tier==='wary'||st.target.entity.crewTraits?.aggression>=.8)return 'angry';
    if(roll===0 || (roll===1 && st.terms.tier==='trusted'))return 'generous';
    if(roll<5)return 'amused';
    if(roll<8)return 'angry';
    return 'bold';
  }
  function extremeCounter(s,ref,st,d,cost){
    const mood=disposition(ref,st);
    if(mood==='angry')return say('You think my crew is that desperate? Keep your offer.',null);
    if(mood==='generous')return say('You know what? Take it. '+terms(d)+' Say “deal” before I change my mind.',d);
    if(mood==='amused')return null;
    // Quote a deliberately steep reciprocal price; never promise unavailable goods.
    const credits=d.give.find(l=>l.key===cash);
    const ask=Math.ceil(cost*3);
    if(d.take.some(l=>l.key===cash)||ask>s.latinum)return null;
    if(credits)credits.n=ask;else add(d.give,money(ask));
    return say('If we’re naming ridiculous prices, here’s mine. '+terms(d)+' Your move.',d);
  }
  function captainOffer(s,ref,st){
    if(st.tradeError)return say(st.tradeError,null);
    const stock=api().rows(s,ref,'buy').filter(r=>!r.blocked && r.available>=1 && r.unitPrice>0);
    if(!stock.length)return say('Nothing aboard that I can part with.',null);
    const i=window.nativeCaptainVoices.crewHash(ref,'opening cargo bid')%stock.length;
    const row=stock[i],mood=disposition(ref,st),n=row.equipment?1:Math.min(3,Math.floor(row.available));
    const price=mood==='generous'?1:Math.ceil(n*row.unitPrice*(mood==='bold'?3:1));
    const d={kind:'barter',give:[money(price)],take:[{key:row.key,product:row.destinationKey||row.key,name:row.name,n}]};
    if(mood==='bold'){
      // Some captains will name an actual spare piece of gear as their price.
      const gear=api().rows(s,ref,'sell').find(r=>r.equipment&&!r.blocked && r.available>=1 && r.unitPrice>=n*row.unitPrice*2 && r.key!==row.key);
      if(gear)d.give=[{key:gear.key,product:gear.key,name:gear.name,n:1}];
    }
    values(s,ref,st,d);
    const opener=mood==='generous'?'Clear me a little space and it’s yours.':mood==='bold'?'Maybe you want it badly enough.':'Here’s something I can part with.';
    return say(opener+' '+terms(d)+' Interested?',d);
  }
  function wanted(st){
    const h=st.target.entity;
    return h.task?.status==='active'&&!h.cargo?h.task.requirements?.good:undefined;
  }
  function values(s,ref,st,d){
    if(st.tradeError)throw Error(st.tradeError);
    return [d.give,d.take].map((legs,index)=>{
      const direction=index?'buy':'sell',rows=api().rows(s,ref,direction);
      let value=0,space=0,free=Infinity;
      for(const l of legs){
        if(!Number.isFinite(l.n)||l.n<=0)throw Error('Invalid quantity.');
        if(l.key===cash){
          if(l.n>(index?api().funds(st.target.entity):s.latinum))throw Error(index?'We can’t spare that much latinum.':'You don’t have that much latinum.');
          value+=l.n;continue;
        }
        const row=rows.find(r=>r.key===l.key && (r.destinationKey||r.key)===l.product);
        if(!row||row.available<l.n||row.equipment&&l.n!==1)throw Error('That quantity of '+l.name+' is no longer available.');
        if(row.blocked)throw Error(row.blocked);
        free=Math.min(free,api().previewQuote(s,ref,direction,row.key).free??0);
        space+=l.n*(row.mass||0);
        value+=row.unitPrice*l.n*(!index&&l.product==='freight:'+wanted(st)?1.25:1);
      }
      if(space>free)throw Error('There isn’t enough free cargo space for that shipment.');
      return value;
    });
  }
  function evaluate(s,ref,st,d){
    if(d.give.some(a=>d.take.some(b=>a.product===b.product)))return say('You’ve put the same item on both sides. What did you mean to offer?');
    const [value,cost]=values(s,ref,st,d);
    const returning=st.contact.deal?.kind==='barter' && st.contact.chat?.topic==='bargaining';
    const allowance=returning?value*(['friendly','trusted'].includes(st.terms.tier)?.12:.05):0;
    if(!value||!cost)return say('I can’t put a value on that trade.');
    const extreme=value*8<=cost;
    if(extreme){
      const reaction=extremeCounter(s,ref,st,d,cost);
      if(reaction)return reaction;
    }
    if(value>=cost*8)return say('That much? You’ve got yourself a deal. '+terms(d)+' Say “deal” to confirm.',d);
    if(value>=cost*(['friendly','trusted'].includes(st.terms.tier)?.85:.95))return say('Agreed on the terms. '+terms(d)+' Say “deal” to confirm.',d);
    const price=d.take.find(l=>l.key===cash),item=d.take[0];
    if(price && Math.floor(price.n-cost+value+allowance)>0)price.n=Math.floor(price.n-cost+value+allowance);
    else if(d.take.length===1 && item.key!==cash && Math.floor(item.n*value/cost)>0)item.n=Math.floor(item.n*value/cost);
    else if(price)return say('That bundle is too expensive even without the cash. Try a smaller lot.');
    else add(d.give,money(Math.ceil(cost-value)));
    values(s,ref,st,d);
    const openings={2:'Those terms favor your ship. Here are mine.',7:'Leave me a margin and we can do business.'};
    const opener=extreme && disposition(ref,st)==='amused'?'Ha! Buy my lunch first. Here’s my price.':openings[st.target.entity.ownerGovernmentId];
    return say((opener||'Here’s what I could do.')+' '+terms(d)+' Does that work?',d);
  }
  function cap(st){
    const earned=(st.terms.personal?.score||0)*20-(st.contact.giftPaid||0);
    return Math.max(0,Math.floor(Math.min(earned,api().funds(st.target.entity)*.12)));
  }
  function answer(s,ref,st,raw,hint){
    const fallback=()=>previous.answer(s,ref,st,raw,hint);
    if(st.target.entity.playerOwned)return fallback();
    const q=clean(raw),prior=st.contact.deal,active=prior && st.contact.chat?.topic==='bargaining';
    const cashWords=/\b(?:money|latinum|credits?|bars?)\b/.test(q);
    const threat=/^(?:give me|pay me|send me|hand over|transfer)\b/.test(q)&&/\bor (?:else|ill|we|well|i)\b/.test(q)||/^hand over\b|^(?:ill|i will|well|we will) (?:fire|shoot|attack|board) (?:unless|if you dont)\b/.test(q);
    const amount=q.match(/\b(\d+(?:\.\d{1,3})?|one|two|three|four|five|six|seven|eight|nine|ten|a hundred|one hundred)\s+(?:bars?|credits?|latinum)\b/);
    const requested=amount ? (amount[1].endsWith('hundred')?100:amt(amount[1])) : undefined;
    if(threat && cashWords && !st.fighting)return {action:'threaten',memory:{},deal:null,demandAmount:requested};
    if(threat && cashWords && st.fighting)return say('We’re already under fire. Hail us for a ceasefire if you want terms.',null);
    try{
      if(/^(?:make me (?:an?|your) (?:crazy |wild |ridiculous )?offer|whats your (?:craziest|wildest) offer|offer me something(?: ridiculous| crazy)?)$/.test(q))return captainOffer(s,ref,st);
      if(/^(?:what (?:was our last deal|did we (?:trade|exchange) last time)|remember our last (?:deal|barter))$/.test(q) && st.contact.lastBargain)
        return say('Our last settled terms were these. '+terms(st.contact.lastBargain));
      if(active && /\b(?:i (?:fixed|repaired|helped|rescued) you|you owe me|after what i did for you)\b/.test(q)){
        const helped=st.terms.personal?.times?.help!=null;
        return say((helped?'I remember your repair crew. I’ve taken that into account.':'I don’t remember you repairing this ship.')+' '+terms(prior));
      }
      // CaSiNo social and preference moves keep the current terms in scope.
      if(active && /^(?:nice (?:to meet you|doing business with you)|how is business|how are you doing)$/.test(q))
        return say('Keeping the hold moving. Now, where were we? '+terms(prior));
      if(active && /^(?:i (?:understand|hear you)|that sounds (?:rough|hard)|sorry to hear that)$/.test(q))
        return say('I appreciate that, Captain. '+terms(prior));
      if(active && /^(?:i dont need|we dont need|we have plenty of) /.test(q))
        return say('Then tell me what you’d take in its place. '+terms(prior));
      if(active && /^(?:you dont (?:really )?need|you already have enough|you can get) /.test(q))
        return say('I keep a reserve for the crew. Make me an offer for what’s available.');
      if(active && /^(?:my crew needs|we need|i really need|my (?:engineer|passengers) need) /.test(q))
        return say('I hear you. What quantity would get your crew through? '+terms(prior));
      if(active && /^(?:your crew needs|you need|your (?:engineers|passengers) need) /.test(q)){
        const good=window.nativeSolEconomy.goods[wanted(st)];
        return say(good?'The manifest says '+good+'. Do you have any to trade?':'We have no requisition for that. I’d buy it at resale value.');
      }
      if(active && /^(?:can we |lets )?(?:split the difference|split it|work something out)$/.test(q))
        return say('We can change the quantities or the price. How much did you have in mind? '+terms(prior));
      if(active && /^(?:thats too (?:much|little|high|low)|that isnt fair|meet me halfway|can you do better)$/.test(q)){
        if(prior.kind==='favor')return say('That’s everything I’m willing to give away. '+terms(prior));
        return say('Name your counteroffer. '+terms(prior));
      }
      const preference=q.match(/^(?:do you need|would you (?:want|buy)|are you interested in) (?:my |some )?(.+)$/);
      if(preference && !/\b(help|repair|hand|me|us)\b/.test(preference[1])){
        const item=parse(s,ref,'sell',preference[1]);
        const requested=item.product==='freight:'+wanted(st);
        return say((requested?'Yes. My current job calls for ':'I have no order for ')+item.name+(requested?'. What do you want in exchange?':', but I’ll consider it for resale. Name your terms.'));
      }
      if(active && /^(?:yes|agreed|accept|i accept(?: your offer)?|deal|sounds good|you have a deal|lets do it)$/.test(q)){
        values(s,ref,st,prior);
        if(prior.kind==='favor'&&prior.take[0].n>cap(st))return say('I can’t spare that payment anymore.',null);
        return {text:'Transfer complete. '+terms(prior),memory:{},deal:null,settle:prior};
      }
      if(prior && (active||st.contact.chat?.topic==='bargainClarification') && /^(?:no|no thanks|no deal|forget it|never mind|withdraw my offer|i refuse)$/.test(q))return say('All right. We keep what’s ours.',null);
      if(prior && /^(?:what (?:is|was) (?:our|the) deal|remind me of (?:our|the) (?:deal|offer))$/.test(q))return say(terms(prior)+' Still interested?');
      const good=window.nativeSolEconomy.goods[wanted(st)];
      if((active && /^(?:why|why so (?:much|little)|why that price|is that your best offer|why do you need .+)$/.test(q)) || !st.disabled && /^(?:what (?:do you|does your crew) (?:want|need)(?: to buy)?|what are you short (?:of|on)|what cargo do you need)$/.test(q)){
        if(active && prior.kind==='favor')return say('I remember how you treated this crew. That’s what I can spare.');
        const need=good?'We have an outstanding job for '+good+'.':'We have no outstanding cargo order. I’m buying for resale.';
        return say(need+(active?' '+terms(prior):' What have you got?'));
      }
      if(!threat && cashWords && /^(?:(?:can|could|will|would) you (?:spare|give|send)|(?:please )?(?:give me|send me|spare me)|i need)\b/.test(q) && !/\bfor\b(?! free| nothing)/.test(q)){
        if(st.tradeError)return say(st.tradeError,null);
        const max=cap(st);
        if(!max)return say(st.terms.personal?.score>0 && api().funds(st.target.entity)<9?'I remember you, but I have no money to spare.':st.contact.giftPaid?'I’ve already given you all I can spare.':'Free latinum? I don’t know you well enough to pay your bills.',null);
        const n=Math.min(requested??50,max);
        if(!n)return say('How many bars do you need?');
        return say('I can spare '+n+' bars for you. Say “deal” and I’ll send them.',{kind:'favor',give:[],take:[money(n)]});
      }
      let d;
      const counter=q.match(/^(?:how about|what about|make it|would you take) (.+?)(?: then| instead)?$/);
      const extra=q.match(/^(?:(?:ill|i can) )?(?:throw in|add) (.+)$/);
      if(active && prior.kind==='barter' && (counter||extra)){
        d=JSON.parse(JSON.stringify(prior));
        if(extra)add(d.give,parse(s,ref,'sell',extra[1]));
        else{
          const leg=[...d.give,...d.take].find(l=>l.key===cash),m=counter[1].match(number);
          const tail=counter[1].replace(number,'').trim();
          if(leg && m && (!tail||currency.test(tail)))leg.n=amt(m[1]);
          else {
            const name=counter[1].replace(number,'').trim().replace(/^(?:tons?|units?) of /,'');
            const giving=d.give.find(l=>clean(l.name)===name);
            if(giving && m)giving.n=amt(m[1]);else d.take=offerLegs(s,ref,'buy',counter[1]);
          }
        }
      }else{
        const offer=q.match(/^(?:(?:ill|i will|im gonna|im going to|i can|let me|can i) (?:sell you|trade you|give you|offer you|swap)|i offer|would you take|will you take|trade you|trade|swap) (.+?) for (.+)$/) || q.match(/^((?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten) (?:bars?(?: of latinum)?|latinum|credits?)) for (.+)$/);
        const buy=q.match(/^(?:(?:ill|i will|can i) buy|sell me) (.+?) for (.+)$/);
        if(!offer&&!buy)return fallback();
        const [,left,right]=offer||buy;
        const quote=st.contact.chat;
        const contextual=(active&&prior.give.find(l=>l.key!==cash)) || (quote?.topic==='cargo'&&quote.direction==='sell'?quote:null);
        d={kind:'barter',give:offer && contextual && number.test(left) && /^\S+ (?:tons?|units?)$/.test(left)?[{...contextual,n:amt(left.split(' ')[0])}]:offerLegs(s,ref,'sell',offer?left:right),take:offerLegs(s,ref,'buy',offer?right:left)};
      }
      return evaluate(s,ref,st,d);
    }catch(error){
      return {text:error.message+(prior?' Ask “what is our deal?” to review the previous terms.':''),memory:{topic:'bargainClarification'}};
    }
  }
  function settle(s,ref,st,d){
    values(s,ref,st,d);
    const undo=[];
    try{
      for(const [legs,from,to] of [[d.give,s,st.target.entity],[d.take,st.target.entity,s]])for(const leg of legs){
        const step=window.nativeFleetTransfers.stage(s,from,to,leg.key,leg.n);
        if(!step.ok)throw Error(step.error);
        undo.unshift(step.undo);
      }
    }catch(error){for(const revert of undo)revert();throw error;}
    return ()=>{for(const revert of undo)revert();};
  }
  window.nativeCaptainBargaining=Object.freeze({settle});
  window.nativeCaptainConversation=Object.freeze({...previous,answer});
})();
