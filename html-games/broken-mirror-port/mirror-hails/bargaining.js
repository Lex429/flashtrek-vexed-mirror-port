// Price proposals and counters (CraigslistBargain), needs and persuasion
// (CaSiNo). Chat previews read the same proposal that respond() settles.
(() => {
  'use strict';
  const previous=window.nativeCaptainConversation, api=()=>window.nativeShipComms;
  const cash='supply:latinum', words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,zero:0};
  const clean=s=>s.toLowerCase().replace(/[’']/g,'').replace(/\bplatinum\b/g,'latinum').replace(/\banti[-‐‑– ]matter\b/g,'antimatter').replace(/(?<=\d),(?=\d{3}(?:\D|$))/g,'').replace(/(^|\s)\.(?=\d)/g,'$10.').replace(/[?!,]/g,' ').replace(/\.(?!\d)/g,' ').replace(/\s+/g,' ').trim();
  const number=/^(\d+(?:\.\d{1,3})?|one|two|three|four|five|six|seven|eight|nine|ten|zero)\b/;
  const currency=/^(?:bars?(?: (?:of )?latinum)?|latinum|credits?|money|cash)$/;
  const money=n=>({key:cash,product:cash,name:'bars',n});
  const list=legs=>legs.map(l=>l.n+' '+(l.key===cash && l.n===1?'bar':l.name)).join(' and ');
  const terms=d=>['amendment','bountyChange','fundNote','bequest'].includes(d.kind)?d.details:d.kind==='bounty'?window.nativeCaptainContracts.objective(d.job)+' Reward: '+d.job.reward+' bars.':
    d.kind==='credit'?'You receive '+list(d.take)+' now. You pay '+(d.give[0]?.n||0)+' bars now and owe '+d.due+' bars. '+(d.conditions||'Due on your next hail.'):d.give.length?'You give us '+list(d.give)+'; we give you '+list(d.take)+'.':'We give you '+list(d.take)+' as a favor.';
  const say=(text,deal)=>({text,memory:{topic:'bargaining'},...(deal===undefined?{}:{deal})});
  const amt=m=>words[m]??Number(m);
  const add=(legs,leg)=>{const found=legs.find(l=>l.key===leg.key);if(found)found.n+=leg.n;else legs.push(leg);};
  const smallNumbers={...words,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
  const tens={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
  const digitWords=Object.keys(words).filter(w=>w!=='ten'&&w!=='zero').join('|');
  const spokenTens=new RegExp('\\b('+Object.keys(tens).join('|')+')(?:[ -]('+digitWords+'))?\\b','g');
  const spokenSmall=new RegExp('\\b('+Object.keys(smallNumbers).join('|')+')\\b','g');
  function bargainingWords(raw){
    return clean(raw).replace(/^(?:(?:ok(?:ay)?|actually|hang on|hold on|wait|fine|well|look|so|just so were clear|hey captain|captain|listen) )+/,'')
      .replace(/\b(?:a )?couple (?:of )?/g,'2 ').replace(spokenTens,(_,ten,unit)=>tens[ten]+(words[unit]||0))
      .replace(spokenSmall,word=>smallNumbers[word])
      .replace(/\b(a|\d+) (hundred|thousand|million)\b/g,(_,n,scale)=>(n==='a'?1:Number(n))*({hundred:100,thousand:1000,million:1e6})[scale])
      .replace(/\b(\d+00) (?:and )?(\d{1,2})\b/g,(_,base,n)=>Number(base)+Number(n));
  }
  function oneLetterOff(a,b){
    if(Math.min(a.length,b.length)<3 || Math.abs(a.length-b.length)>1)return false;
    if(a.length>b.length)return oneLetterOff(b,a);
    let i=0,j=0,edits=0;
    while(i<a.length && j<b.length){
      if(a[i]===b[j]){i++;j++;continue;}
      if(++edits>1)return false;
      if(a.length===b.length)i++;
      j++;
    }
    return edits+(b.length-j)+(a.length-i)===1;
  }
  const clone=d=>JSON.parse(JSON.stringify(d));
  function proposal(s,ref,st,d){
    const original=clone(d);
    const reply=evaluate(s,ref,st,d);
    return {...reply,proposal:original,deal:reply.deal||null};
  }
  function priceExplanation(d){
    if(d.kind==='favor')return 'It’s a gift. '+terms(d)+' You owe us nothing.';
    const legs=[...d.give,...d.take],payment=legs.find(l=>l.key===cash),items=legs.filter(l=>l.key!==cash);
    if(!payment||new Set(items.map(l=>l.product)).size!==1 || legs.some(l=>l.key!==cash && d.give.includes(l)===d.give.includes(payment)))
      return 'That price is for the whole bundle. '+terms(d);
    const quantity=items.reduce((n,l)=>n+l.n,0);
    const unit=payment.n/quantity,rounded=Math.round(unit*1000)/1000;
    return payment.n+' bars total for '+quantity+' '+items[0].name+'. '+(Math.abs(rounded-unit)>1e-9?'About ':'')+rounded+' bars per unit. '+terms(d);
  }
  function askingPrice(s,ref,d){
    const rows=api().rows(s,ref,'buy');
    let normal=0;
    for(const item of d.take){
      const row=rows.find(r=>r.key===item.key && (r.destinationKey||r.key)===item.product);
      if(!row)return 'That’s our asking price for this shipment. '+terms(d);
      normal+=item.n*row.unitPrice;
    }
    const offered=d.give[0].n;
    const reason=offered>normal?'That’s above my usual asking price. I’d normally ask ':
      offered<normal?'I’m selling below my usual price. I’d normally ask ':'At my usual asking price, that cargo comes to ';
    return reason+(Math.round(normal*1000)/1000)+' bars. '+priceExplanation(d);
  }
  function revisedQuantity(change,leg){
    if(change.op==='set')return change.n;
    if(change.op==='double')return leg.n*2;
    return leg.n+change.n;
  }
  function revision(s,ref,st,d,change,which){
    const draft=clone(d),legs=[...draft.give,...draft.take];
    const goods=legs.filter(l=>l.key!==cash);
    const label=which.replace(/^(?:(?:i meant|i mean|just|the|my|your) )+/,'').replace(/ (?:amount|quantity)$/,'');
    const found=legs.filter(l=>l.key===cash?currency.test(label)||label==='price'||label==='payment':
      clean(l.name)===label || goods.length===1 && /^(?:quantity|cargo|tons?|units?|items?)$/.test(label));
    if(found.length>1)throw Error('That item is split across lots. State both sides of the new offer so I can check the available stock.');
    if(!found.length){
      const choices=legs.map(l=>(l.key===cash?'the price':l.name)+' ('+l.n+' → '+revisedQuantity(change,l)+')');
      return {text:'Which did you mean, '+choices.join(' or ')+'?',memory:{topic:'bargainClarification',draft:d,change},deal:null};
    }
    found[0].n=revisedQuantity(change,found[0]);
    return proposal(s,ref,st,draft);
  }
  function asksWhoPays(q){
    if(/\bwhos (?:actually )?paying for (?:the |this |that |these |those )?[a-z ]+$/.test(q) && !/\b(?:instead|if|unless|cancel|reverse)\b/.test(q))return true;
    const question=q.replace(/^(?:(?:hold up|remind me|tell me|so) )+/,'')
      .replace(/ on (?:this|the) (?:swap|trade|deal|card)$/,'');
    return /^(?:whos? (?:paying(?: whom| who)?|footing the bill)|who pays(?: whom| who)?|which (?:of us|ship) (?:pays|sends the (?:money|latinum|bars)))$/.test(question)
      || /^whose (?:wallet|pocket) (?:is (?:it|this|that) coming (?:out of|from)|are we using)$/.test(question)
      || /^is (?:this|that|it) coming out of (?:my|your) pocket(?: or (?:mine|yours))?$/.test(question)
      || /^are (?:the|those) (?:bars|credits) (?:leaving|coming (?:in|from)) (?:my|your) ship(?: or coming in)?$/.test(question);
  }
  function termsQuestion(q,d){
    if(d.kind==='favor' && /^(?:is|do|am|will|would|are|must|what if) /.test(q) && /\b(?:gift|pay (?:you|it) back|want it back|repay|owe you|loan)\b/.test(q))
      return 'It’s a gift. '+terms(d)+' You owe us nothing.';
    if(/^(?:(?:can|could) you (?:tell|remind) me )?(?:whos? (?:paying|pays|giving|gets|gives|supplies|sending (?:the )?(?:money|cash|cargo))|which (?:1 of us|ship) (?:pays|supplies)|am i (?:paying|getting)|are you paying|what (?:am i|are you) (?:giving|getting)|what do (?:i|you) (?:give|get)|what goes from (?:my|your) ship|how much (?:do i owe|will i pay|are you paying))\b/.test(q))
      return terms(d);
    if(/^(?:is |are |does |what(?:s)? |how much|how many|per (?:ton|unit)|each or |total or )/.test(q) && /\b(?:each|apiece|per (?:ton|unit|item)|total|(?:cover|for) (?:all|the lot|the whole)|(?:a |1 )?single (?:ton|unit))\b/.test(q))
      return priceExplanation(d);
  }
  function parse(s,ref,side,txt,implicit){
    txt=txt.replace(/^(?:my|your|a|an|the) /,'').trim();
    const match=txt.match(number),n=match?amt(match[1]):1;
    if(!(n>0 && n<=1e9) || /^[-+]|\d[.,]\d{4}/.test(txt))throw Error('Give me a positive quantity.');
    const name=txt.replace(number,'').trim().replace(/^(?:tons?|units?)(?: of)?\s+/,'').replace(/^(?:my|your|the) /,'');
    if(currency.test(name)||(!name && implicit && match))return money(n);

    const rows=api().rows(s,ref,side);
    const serial=name.match(/^(?:iou|note|debt note)\s*#?(\d+)$/);
    const named=serial?rows.filter(r=>r.key==='iou:n:'+serial[1]):rows.filter(r=>clean(r.name)===name);
    let found=named.length?named:rows.filter(r=>name && (' '+clean(r.name)+' ').includes(' '+name+' '));
    if(!found.length && /^[a-z]+$/.test(name)){
      const near=rows.filter(r=>oneLetterOff(name,clean(r.name)));
      if(new Set(near.map(r=>r.name)).size===1)found=near;
    }
    if(!found.length)throw Error(side==='sell'?'I can’t find that item in your hold.':'We have no such item to offer.');
    const loose=found.filter(r=>!r.blocked);
    if(!loose.length)throw Error(found[0].blocked);
    if(new Set(loose.map(r=>r.name)).size>1)throw Error('Which item? '+[...new Set(loose.map(r=>r.name))].slice(0,4).join(', ')+'.');
    const r=loose.find(r=>r.available>=n)||loose[0];
    return {key:r.key,product:r.destinationKey||r.key,name:r.name,n,...(r.note?{face:r.face,noteRevision:r.revision}:{})};
  }
  // Resolve "all" once when making the offer. Acceptance rechecks these exact lots.
  function offerLegs(s,ref,side,phrase){
    const out=[];
    for(const part of phrase.split(' and ')){
      const half=part.match(/^half (?:of )?(?:(?:my|your|our|the) )?(.+)$/);
      if(half){
        for(const leg of offerLegs(s,ref,side,'all '+half[1])){
          if(leg.key.startsWith('equipment:'))throw Error('Equipment can only be traded whole.');
          add(out,{...leg,n:Math.floor(leg.n*500)/1000});
        }
        continue;
      }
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
    if(mood==='generous')return say('You know what? Take it. '+terms(d)+' The card’s yours.',d);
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
          if((index||!st.creditQuote) && l.n>(index?api().funds(st.target.entity):s.latinum))throw Error(index?'We can’t spare that much latinum.':'You don’t have that much latinum.');
          value+=l.n;continue;
        }
        const row=rows.find(r=>r.key===l.key && (r.destinationKey||r.key)===l.product);
        if(!row||row.available<l.n||(row.equipment||row.note)&&l.n!==1||row.note&&l.face!=null&&(l.face!==row.face||l.noteRevision!==row.revision))throw Error('That quantity of '+l.name+' is no longer available.');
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
    if(d.give.some(a=>d.take.some(b=>a.product===b.product||clean(a.name)===clean(b.name))))throw Error('You’ve put the same item on both sides. What did you mean to offer?');
    const [value,cost]=values(s,ref,st,d);
    const returning=st.contact.deal?.kind==='barter' && st.contact.chat?.topic==='bargaining';
    const allowance=returning?value*(['friendly','trusted'].includes(st.terms.tier)?.12:.05):0;
    if(!value||!cost)return say('I can’t put a value on that trade.');
    const extreme=value*8<=cost;
    if(extreme){
      const reaction=extremeCounter(s,ref,st,d,cost);
      if(reaction)return reaction;
    }
    if(value>=cost*8)return say('That much? You’ve got yourself a deal. '+terms(d)+' Review the trade card.',d);
    if(value>=cost*(['friendly','trusted'].includes(st.terms.tier)?.85:.95))return say('Agreed on the terms. '+terms(d)+' Review the trade card.',d);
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
  function giftOffer(st,requested){
    if(st.tradeError)return say(st.tradeError,null);
    const max=cap(st);
    if(!max)return say(st.terms.personal?.score>0 && api().funds(st.target.entity)<9?'I remember you, but I have no money to spare.':st.contact.giftPaid?'I’ve already given you all I can spare.':'Free latinum? I don’t know you well enough to pay your bills.',null);
    const n=Math.min(requested??50,max);
    if(!(n>0))return {text:'How many bars do you need? Give me a positive amount.',memory:{topic:'giftAmount'},deal:null};
    return say('I can spare '+n+' bars for you. Tap Accept on the card and I’ll send them.',{kind:'favor',give:[],take:[money(n)]});
  }
  function answer(s,ref,st,raw,hint){
    const fallback=()=>previous.answer(s,ref,st,raw,hint);
    if(st.target.entity.playerOwned)return fallback();
    let q=bargainingWords(raw);
    const prior=st.contact.deal,active=!!prior;
    const cashWords=/\b(?:money|latinum|credits?|bars?)\b/.test(q);
    const threat=/^(?:give me|pay me|send me|hand over|transfer)\b/.test(q)&&/\bor (?:else|ill|we|well|i)\b/.test(q)||/^hand over\b|^(?:ill|i will|well|we will) (?:fire|shoot|attack|board) (?:unless|if you dont)\b/.test(q);
    const amount=q.match(/(?:^|\s)(-?\d+(?:\.\d+)?)\s+(?:bars?|credits?|latinum)\b/);
    const requested=amount ? Number(amount[1]) : undefined;
    if(threat && cashWords && requested!=null && requested<=0)return say('What payment are you demanding?',null);
    if(threat && cashWords && !st.fighting)return {action:'threaten',memory:{},deal:null,demandAmount:requested};
    if(threat && cashWords && st.fighting)return say('We’re already under fire. Hail us for a ceasefire if you want terms.',null);
    try{
      const chat=st.contact.chat;
      // A payer question reads this contact's open terms. A correction proposes
      // a different direction and must still go through directedQuote below.
      if(asksWhoPays(q)){
        if(!prior){
          const proposal=st.contact.tradeDraft;
          if(proposal)return {text:(proposal.direction==='buy'?"You'd pay us.":"We'd pay you.")+" We're still discussing the item; there's no open trade card.",memory:{topic:'tradeDraft'}};
          if(chat?.topic==='cargo' && chat.product && chat.direction && chat.quoted)
            return {text:(chat.direction==='buy'?"You'd pay us":"We'd pay you")+' for '+chat.name+". There's no open trade card.",memory:chat};
          return say("There's no open trade card between us.");
        }
        if(prior.kind!=='barter')return say(terms(prior));
        const you=prior.give.some(l=>l.key===cash), us=prior.take.some(l=>l.key===cash);
        const payer=you && us?'Both ships send bars.':you?'You pay us.':us?'We pay you.':'Neither ship pays bars. This is a swap.';
        return say(payer+' '+terms(prior));
      }
      const directed=window.nativeCaptainConversation.directedQuote?.(s,ref,st,raw);
      if(directed)return directed;
      const pending=chat?.topic==='bargainClarification'?chat:null;
      const cancel=/^(?:no|no thanks(?: ill pass)?|no deal|forget (?:it|the whole thing|the deal)|never ?mind|(?:i )?withdraw my offer|i refuse|cancel(?: (?:the |my |this )?(?:order|trade|purchase|offer|deal)| that)?|call (?:it|the deal) off|lets cancel the trade|i changed my mind|pass|im (?:out|walking away)|lets (?:drop it|call (?:it|the whole thing) off)|(?:nope )?keep it|(?:just kidding )?dont (?:sell me anything|take my money)|keep your .+|i dont need .+ anymore)$/;
      if((prior||pending||st.contact.tradeDraft||chat?.topic==='giftAmount') && cancel.test(q))return {...say('Trade canceled.',null),canceled:true};
      if(!active && chat?.topic==='giftAmount'){
        const reply=q.match(/^(?:i (?:just |only )?(?:need|want) )?(\d+(?:\.\d+)?)(?: bars?| credits?| latinum)?(?: please)?$/);
        if(reply)return giftOffer(st,Number(reply[1]));
      }
      const mentionsTrade=cashWords || /\b(?:buy|sell|barter|trade|offer|deal)\b/.test(q);
      if(mentionsTrade && /^(?:if i (?:offered|were to offer)|suppose i|hypothetically|what if i (?:offered|were to))\b/.test(q))
        return say('Asking what I’d take? Send the terms as your own offer and I’ll give you an answer.');
      if(mentionsTrade && /^(?:my \w+|someone|they|he|she) (?:said|says|told me)\b/.test(q))
        return say('Those are their terms. What would you offer from your own hold?');
      if(active && /^deal (?:unless|if) .*\b(?:each|total)\b/.test(q)){
        const text=priceExplanation(prior)+' Did you mean that total?';
        return {text,memory:{topic:'bargainClarification',draft:prior,basis:true},deal:null};
      }
      if(mentionsTrade && /\b(?:only if|on condition|provided (?:that|you)|as long as|unless|if you (?:meant|fix|repair))\b/.test(q))
        return say((prior && /\b(?:each|total)\b/.test(q)?priceExplanation(prior)+' ':'')+'That condition needs a separate agreement. Send a fresh offer if you want to trade.',null);
      if(active && /\b(?:installments?|(?:half|some|\d+ bars?) now .+ (?:later|after|on delivery)|pay (?:the rest|you) (?:later|on delivery))\b/.test(q))
        return say('The card settles in one transfer. I can’t promise a second payment later.',null);
      if(active && /\b(?:a gift|for free)\b/.test(q) && /\b(?:dont want (?:a |to )?trade|instead of (?:a )?trade)\b/.test(q))
        return {text:'We can talk about a gift. How many bars are you asking for?',memory:{topic:'giftAmount'},deal:null};
      if(active){
        const explanation=termsQuestion(q,prior);
        if(explanation)return say(explanation,st.contact.cardId?undefined:prior);
      }
      if(!active && pending?.basis && /^(?:yes|yes (?:the )?total|(?:the )?total|for the lot|for all of (?:it|them))$/.test(q)){
        if(pending.draft.kind==='favor')return giftOffer(st,pending.draft.take[0].n);
        return proposal(s,ref,st,clone(pending.draft));
      }
      if(pending?.draft && pending.change && !active){
        if(/^(?:deal|yes|accept|sold|done)$/.test(q))
          return {...say('There’s no open trade card. Which term did you mean?'),memory:pending};
        if(!/\b(?:for|buy|sell|trade|swap|instead|add|offer|spare)\b/.test(q))
          return revision(s,ref,st,pending.draft,pending.change,q);
      }
      if(active && prior.kind==='favor'){
        const change=q.match(/^(?:(?:i )?(?:only |just )?(?:need|want)|make (?:it|that)) (\d+(?:\.\d+)?)(?: (?:bars?|credits?|latinum))?(?: now| instead)?$/);
        if(change)return giftOffer(st,Number(change[1]));
      }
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
      if(active && !q.endsWith(' anymore') && /^(?:i dont need|we dont need|we have plenty of) /.test(q))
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
      if((prior||st.contact.cardSequence) && /^(?:yes(?: please| do it)?|take my money|(?:sure )?lets do it|agreed|accept|i accept(?: your offer)?|deal|sounds good|(?:you|we) have a deal|i agree|sold|go ahead with (?:the )?trade|confirm (?:the )?order|done)$/.test(q))
        return prior?say('Tap Accept on the trade card to complete the transfer.',st.contact.cardId?undefined:prior):say('There’s no open trade card. Send me a new offer.');
      if(prior && /^(?:what (?:is|was) (?:our|the) deal|remind me of (?:our|the) (?:deal|offer))$/.test(q))return say(terms(prior)+' See the trade card.',st.contact.cardId?undefined:prior);
      const preference=q.match(/^(?:do you need|would you (?:want|buy)|are you interested in) (?:my |some )?(.+)$/);
      if(preference && !/\b(help|repair|hand|me|us)\b/.test(preference[1])){
        const item=parse(s,ref,'sell',preference[1]);
        const requested=item.product==='freight:'+wanted(st);
        return say((requested?'Yes. My current job calls for ':'I have no order for ')+item.name+(requested?'. What do you want in exchange?':', but I’ll consider it for resale. Name your terms.'));
      }
      const good=window.nativeSolEconomy.goods[wanted(st)];
      if((active && /^(?:why|why so (?:much|little)|why that price|is that your best offer|why do you need .+)$/.test(q)) || !st.disabled && /^(?:what (?:do you|does your crew) (?:want|need)(?: to buy)?|what are you short (?:of|on)|what cargo do you need)$/.test(q)){
        if(active && prior.kind==='favor')return say('I remember how you treated this crew. That’s what I can spare.');
        if(active && prior.give.some(l=>l.key===cash) && !prior.give.some(l=>l.key!==cash))
          return say(askingPrice(s,ref,prior));
        const need=good?'We have an outstanding job for '+good+'.':'We have no outstanding cargo order. I’m buying for resale.';
        return say(need+(active?' '+terms(prior):' What have you got?'));
      }
      if(/^(?:can i borrow|give me a loan|lend me)\b/.test(q))return say('We don’t issue loans. Ask for a gift or propose a trade.',null);
      if(/^give me (?:(?:all (?:of )?your )?(?:latinum|credits|bars)|(?:\d+(?:\.\d+)?|one|two|three) .+) for (?!free|nothing)/.test(q))q=q.replace(/^give me /,'sell me ');
      if(!q.includes(' if i give you ') && !q.includes(' and ill give you ') && !threat && cashWords && /^(?:(?:can|could|will|would) you (?:spare|give|send)|(?:please )?(?:give me|send me|spare me)|i need)\b/.test(q) && !/\bfor\b(?! free| nothing)/.test(q)){
        return giftOffer(st,requested);
      }
      // Translate alternate sentence orders before assigning the player/captain sides.
      q=q.replace(/ (?:you in|sound fair)$/,'').replace(/( for .+) instead$/,'$1')
        .replace(/^(?:id|i would) like (.+ for .+)$/,'sell me $1')
        .replace(/^you get (.+?) i get (.+)$/,'trade $1 for $2')
        .replace(/\bplus\b/g,'and')
        .replace(/^(\d+(?:\.\d+)?)(?: bars?| credits?| latinum)? (?:a|per) (?:ton|unit) ill take (.+)$/,'sell me $2 for $1 bars each')
        .replace(/^(?:could|can|would) you part with /,'sell me ')
        .replace(/^(?:ill |i will )?(?:chip in|throw in) /,'throw in ')
        .replace(/^throw in another /,'throw in ')
        .replace(/^(add|throw in) (\d+(?:\.\d+)?) more /,'$1 $2 ')
        .replace(/^actually /,'').replace(/ deal$/,'')
        .replace(/^take (.+?) and give me (.+)$/,'sell me $2 for $1')
        .replace(/^give me (.+?) and ill give you (.+)$/,'sell me $1 for $2')
        .replace(/^give me (.+?) if i give you (.+)$/,'sell me $1 for $2')
        .replace(/^can i have |^i want to buy /,'sell me ')
        .replace(/^(.+? (?:food|ore|antimatter)) (.+? (?:bars?|latinum|credits?)) total$/,'sell me $1 for $2')
        .replace(/ at (.+ (?:per ton|each))$/,' for $1');
      if(active){
        if(prior.kind==='barter'){
          const double=q.match(/^double (.+)$/);
          if(double)return revision(s,ref,st,prior,{op:'double'},double[1]);
          const ambiguous=q.match(/^(?:(?:make it|make that) (\d+(?:\.\d+)?)|how about (\d+(?:\.\d+)?) instead)$/);
          if(ambiguous)return revision(s,ref,st,prior,{op:'set',n:Number(ambiguous[1]||ambiguous[2])},'');
          q=q.replace(/^(?:ill do|id go as high as|i can go (?:up )?to) (\d+(?:\.\d+)?)(?: bars?)?$/,'$1 final offer')
            .replace(/^ill do (\d+(?:\.\d+)?) for the lot$/,'$1 for the lot')
            .replace(/^(?:can|could) we make (?:it|that) (\d+(?:\.\d+)?) (?:bars?|latinum|credits?)(?: total)?$/,'$1 final offer')
            .replace(/^leave the (.+?) alone /,'keep the $1 ');
          const finalBid=q.match(/^(?:(?:my )?(?:best|final|last) offer(?: is)? (\d+(?:\.\d+)?)|(?:same \d+ (?:tons?|units?) )?(\d+(?:\.\d+)?)(?: bars?| credits?| latinum)? (?:thats my (?:best|final|last) offer|(?:my )?(?:best|final|last) offer|for (?:the lot|all \d+)))$/);
          if(finalBid){
            const quantity=q.match(/(?:^same |for all )(\d+(?:\.\d+)?)/);
            if(quantity){
              const goods=[...prior.give,...prior.take].filter(l=>l.key!==cash);
              if(new Set(goods.map(l=>l.product)).size!==1 || Number(quantity[1])!==goods.reduce((sum,l)=>sum+l.n,0))
                throw Error('Which item and quantity do you want for that price? The card lists '+terms(prior));
            }
            return revision(s,ref,st,prior,{op:'set',n:Number(finalBid[1]||finalBid[2])},'price');
          }
          const fewer=q.match(/^(?:scratch (\d+) (?:of those )?tons? leave the price alone|(\d+) (?:less|fewer) tons? for the same price)$/);
          if(fewer)return revision(s,ref,st,prior,{op:'add',n:-Number(fewer[1]||fewer[2])},'quantity');
          const discount=q.match(/^(?:keep the|same) (.+?)(?: but)? (?:knock|take) (\d+(?:\.\d+)?)(?: bars?| credits?| latinum)? off (?:the )?(?:price|cash)$/);
          if(discount){
            if(![...prior.give,...prior.take].some(l=>clean(l.name)===discount[1]))throw Error('Which item stays in the bundle?');
            return revision(s,ref,st,prior,{op:'add',n:-Number(discount[2])},'price');
          }
        }
        q=q.replace(/^(?:change the quantity to|i only want|same price but just|make that) (.+?)(?: now| for the same .+)?$/,'make it $1')
          .replace(/^give me (.+?) instead of .+$/,'make it $1')
          .replace(/^(.+?) instead still .+$/,'make it $1');
        const revised=q.match(/^(?:how about|what about) (.+?) for (.+)$/);
        if(revised){
          const left=revised[1].replace(number,'').trim().replace(/^(?:tons?|units?)(?: of)? /,'');
          const belongsTo=legs=>legs.some(l=>l.key===cash?currency.test(left):clean(l.name)===left);
          const selling=belongsTo(prior.give) || !belongsTo(prior.take) && prior.take.some(l=>l.key===cash);
          q=(selling?'trade ':'sell me ')+revised[1]+' for '+revised[2];
        }
      }
      if(/^(?:my|our|your) .+ for (?:my|our|your) /.test(q))q='trade '+q;
      if(/^\d+(?:\.\d+)? (?!bars?\b|credits?\b|latinum\b)[a-z ]+ for \d+(?:\.\d+)?(?: (?:bars?|credits?|latinum))?$/.test(q)){
        const selling=active && prior.give.some(l=>l.key!==cash) && prior.take.some(l=>l.key===cash);
        q=(selling?'trade ':'sell me ')+q;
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
            const matches=[...d.give,...d.take].filter(l=>clean(l.name)===name);
            if(matches.length===1 && m)matches[0].n=amt(m[1]);
            else if(d.take.length===1 && !matches.length)d.take=offerLegs(s,ref,'buy',counter[1]);
            else throw Error('Which part of the bundle should change? Name both sides of the revised offer.');
          }
        }
      }else{
        const offer=q.match(/^(?:(?:ill|i will|im gonna|im going to|i can|let me|can i) (?:pay you|sell you|trade you|give you|offer you|swap)|i offer|would you take|will you take|trade you|trade|swap) (.+?) for (.+)$/) || q.match(/^((?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten) (?:bars?(?: of latinum)?|latinum|credits?)) for (.+)$/);
        const buy=q.match(/^(?:(?:ill|i will|can i) buy|sell me) (.+?) for (.+)$/);
        if(!offer&&!buy){
          const reply=fallback();
          if(prior && (reply.unrecognized||/\b(?:offer|counter|trade|purchase|deal|quantity|price|instead|change|selling|buying|confirm)\b/.test(q)||/^(?:no|actually|change|cancel|instead|swap|what if|i want|i meant|i wont|dont)\b/.test(q)))throw Error('Please restate who gives what and how much.');
          return reply;
        }
        let [,left,right]=offer||buy;
        let selling=!!offer;
        const owner=phrase=>{
          const owners=new Set((phrase.match(/\b(?:my|our|your)\b/g)||[]).map(w=>w==='your'?'your':'my'));
          if(owners.size>1)throw Error('Who supplies each item? List your side first, then mine.');
          return [...owners][0];
        };
        const aOwner=owner(left),bOwner=owner(right);
        if(aOwner && bOwner && (aOwner==='your')===(bOwner==='your'))throw Error('Both sides name the same owner. Who gives each item?');
        if(aOwner||bOwner)selling=aOwner?aOwner!=='your':bOwner==='your';
        if((buy&&selling)||(/^(?:ill|i will|i can|can i) sell you /.test(q)&&!selling))
          throw Error('The owners and trade direction disagree. Who is selling which item?');
        const rate=right.match(/^(.+?) (?:per ton|each)$/);
        if(rate)right=rate[1];
        const quote=st.contact.chat;
        const contextual=(active&&prior.give.find(l=>l.key!==cash)) || (quote?.topic==='cargo'&&quote.direction==='sell'?quote:null);
        d={kind:'barter',give:selling && contextual && number.test(left) && /^\S+ (?:tons?|units?)$/.test(left)?[{...contextual,n:amt(left.split(' ')[0])}]:offerLegs(s,ref,'sell',selling?left:right),take:offerLegs(s,ref,'buy',selling?right:left)};
        if(rate){
          const goods=selling?d.give:d.take, payment=selling?d.take:d.give;
          if(goods.length!==1||goods[0].key===cash||payment.length!==1||payment[0].key!==cash)throw Error('Which item does that unit price apply to?');
          payment[0].n=Math.round(payment[0].n*goods[0].n*1000)/1000;
        }
      }
      return proposal(s,ref,st,d);
    }catch(error){
      return {text:error.message,memory:{topic:'bargainClarification'},deal:null};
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
  function validate(s,ref,st,d){
    values(s,ref,st,d);
    if(d.kind==='favor' && d.take[0].n>cap(st))throw Error('I can’t spare that payment anymore.');
  }
  window.nativeCaptainBargaining=Object.freeze({settle,validate,terms,list,offerLegs,bargainingWords,values});
  window.nativeCaptainConversation=Object.freeze({...previous,answer});
})();
