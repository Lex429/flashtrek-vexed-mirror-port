// Exercise complete conversations through the same entry point as the hail window.
// Wording variations are combined with ten openings and three different crews.
const assert = require('node:assert/strict');
const cash = 'supply:latinum';
const copy = value => JSON.parse(JSON.stringify(value));
const save = () => ({ok:true});
const buy = [
  "I'll pay you 120 bars for three Food", "I'll buy 3 Food for 120 credits",
  "Take 120 bars and give me 3 Food", "Sell me three Food for 120 bars",
  "120 platinum for three Food", "Can I have 3 Food for 120 bars?",
  "I offer 120 bars for three Food", "Trade 120 bars for 3 Food",
  "Give me 3 Food and I'll give you 120 bars", "I'll buy 3 Food at 40 bars each"
];
const sell = ["I'll sell you three Food for 12 bars","Trade my 3 Food for your 12 bars"];
const bundle = ['Trade my 2 Ore and 120 bars for your 3 Food','Trade 120 bars and 2 Ore for 3 Food'];
const gift = ['Can you spare 60 bars?', 'Give me 60 bars for free'];
const choose = (lines,i) => lines[i % lines.length];
const offer = (price,food,ore=0) => ({give:{bars:price,...(ore?{Ore:ore}:{})},take:{Food:food}});
const sale = (price,food) => ({give:{Food:food},take:{bars:price}});
const favor = price => ({give:{},take:{bars:price}});
const kept = (text) => ({same:true,text});
const closed = text => ({closed:true,text});
const question = /which|quantity or|do you mean/i;
const canceled = /cancel|called off|withdrawn/i;
const accept = /tap accept/i;
const noCard = /no open|no longer|new offer/i;
const examples = [
 ['who pays',buy,["Can you remind me who's paying who?","Am I paying you or are you paying me?","Who pays whom?"],kept(/you (?:give us|pay) 120 bars/i)],
 ['who supplies food',buy,["Who's giving me the Food?","Which ship supplies the food?"],kept(/we (?:give you|supply) 3 Food/i)],
 ['sale direction',sell,["Who pays who?","Which one of us pays?"],kept(/(?:we give you|we pay) 12 bars/i)],
 ['quoted total',buy,["Hang on. Is 120 for all three or for each one?","Is that each or for the lot?"],kept(/120 bars total.*40 bars (?:per|each)/i)],
 ['per-unit question',buy,["What does that come to per ton?","How much per unit?"],kept(/40 bars (?:per|each)/i)],
 ['sale per unit',sell,["Is that per ton or total?","How much apiece?"],kept(/12 bars total.*4 bars (?:per|each)/i)],
 ['terms',buy,["What is our deal?","Remind me of the offer"],kept(/120 bars.*3 Food/)],
 ['bundle explanation',bundle,["What am I getting?","What am I giving you?"],kept(/2 Ore.*we give you 3 Food/i)],
 ['bundle unit question',bundle,["Is that per ton or for the lot?","What does that come to per unit?"],kept(/bundle.*2 Ore|2 Ore.*bundle/i)],
 ['why this sale price',buy,["Why that price?","Why so much?"],kept(/selling|asking|asking price/i)],
 ['final cash bid',buy,["90. That's my final offer.","90 bars, final offer","My final offer is 90"],offer(90,3)],
 ['lot price',buy,["Same three tons. Ninety for the lot.","90 for the lot","90 for all three"],offer(90,3)],
 ['direct cash change',buy,["How about 90 then?","Make it 90 bars"],offer(90,3)],
 ['change food',buy,["Make that two Food for the same 120 bars","Change the quantity to 2 Food"],offer(120,2)],
 ['one fewer',buy,["Scratch one of those tons, leave the price alone.","One less ton for the same price"],offer(120,2)],
 ['revise both',buy,["Wait, two Food for 42 instead.","How about 2 Food for 42 bars?"],offer(42,2)],
 ['add cash',buy,["I'll throw in another 2 bars","Add two more bars"],offer(122,3)],
 ['remove bundle cash',bundle,["Keep the ore, knock ten off the cash","Same ore but take 10 off the price"],offer(110,3,2)],
 ['ambiguous quantity',buy,["Double it.","Double that."],closed(question)],
 ['clarify goods',buy,["Double it.","Double that."],closed(question),['The Food','The quantity'],offer(120,6)],
 ['clarify cash',buy,["Double it.","Double that."],closed(question),['The price','The bars'],offer(240,3)],
 ['clarify a number',buy,["Make it 4","Make that four"],closed(question),['The quantity','The Food'],offer(120,4)],
 ['cancel unclear change',buy,["Double it.","Double that."],closed(question),["I'm walking away.","Forget it"],closed(canceled)],
 ['walk away',buy,["I'm walking away.","Actually, forget the whole thing.","Nope. Keep it."],closed(canceled)],
 ['cancel by negation',buy,["Don't sell me anything.","Just kidding, don't take my money."],closed(canceled)],
 ['cancel plainly',buy,["Call it off","Never mind","No deal"],closed(canceled)],
 ['consent by chat',buy,["Fine, take my money.","Deal","Sounds good"],kept(accept)],
 ['no stale consent',buy,["No deal","Cancel that"],closed(canceled),["Actually yes, do it.","Deal"],closed(noCard)],
 ['new offer after cancel',buy,["Never mind","Cancel the order"],closed(canceled),["Actually I'll pay you 41 bars for two Food"],offer(41,2)],
 ['side conversation',buy,["Do you miss home?","Where are you from?"],kept(),["What is our deal?"],kept(/120 bars.*3 Food/)],
 ['gift repayment',gift,["Is that a gift or do you want it back?","Do I have to pay you back?"],kept(/gift|owe.*nothing/i)],
 ['revise gift',gift,["OK I only need 30 now","Make it 30 bars instead"],favor(30)],
 ['spelled price',null,["Two food for forty-one bars. You in?","2 Food for 41 bars, you in?"],offer(41,2)],
 ['casual opening',null,["Can you part with a couple tons of food for 41 bars?","Can you part with two Food for 41 bars?"],offer(41,2)],
 ['unit-price opening',null,["Twenty-one a ton. I'll take two tons of food.","21 per ton, I'll take 2 Food"],offer(42,2)],
 ['explicit two-sided bundle',null,["You get 2 ore plus 80 bars. I get 3 food. Sound fair?","You get 2 Ore and 80 bars, I get 3 Food."],offer(80,3,2)],
 ['minor item typo',null,["Can I buy 2 fod for 42 bars?","Sell me 2 foood for 42 bars"],offer(42,2)],
 ['unaffordable',null,["I'll buy two Food for 2000000 bars","2000000 platinum for 2 Food"],closed(/don’t have|afford/i)],
 ['overpayment',null,["I'll buy one Food for 1000 bars","1000 platinum for 1 Food"],{...offer(1000,1),text:/that much/i}],
 ['lowball',null,["One platinum for all of your anti-matter","I'm gonna give you one platinum for all your anti matter"],{extreme:true}],
 ['unsupported item',null,["Trade the moon for your Food","Trade my enchanted teapot for 1 Food"],closed(/hold|item/i)],
 ['invalid quantities',null,["I'll buy -2 Food for 42 bars","Sell me zero Food for 42 bars"],closed(/positive|quantity/i)],
 ['repair condition',buy,["I'll give you 42 bars for 2 Food only if you fix my ship too","42 bars for 2 Food on condition you repair my engines"],closed(/condition|separate/i)],
 ['conditional consent',buy,["Deal, unless you meant each.","Deal if you meant a total price"],closed(/each|total|condition/i)],
 ['hypothetical',null,["If I offered you 42 bars for 2 Food, would you laugh?","Suppose I offered 42 bars for 2 Food"],closed(/hypothetical|asking|offer.*send|make.*offer/i)],
 ['quoted speech',null,["My brother said ‘I’ll buy 2 Food for 42 bars.’ I didn't say that.","My friend said he'd buy 2 Food for 42 bars"],closed(/his|their|someone else|your own/i)],
 ['new captain bid',null,["Make me a crazy offer","What's your wildest offer?"],{captainBid:true}],
 ['cash threat',buy,["Give me 25 bars or I fire","Hand over 25 bars or else"],{closed:true,threat:true}],
 ['gift refusal',null,["Give me 30 bars for free","Can you spare 30 bars?"],closed(/know you|spare/i)],
 ['both sides same',buy,["Trade my Food for my Ore","Trade your Food for your Ore"],closed(/same owner|both sides/i)]
];

module.exports = async function run(f, report = false) {
 const failures = [], counts = {}; let turns=0, cases=0;
 for(const [name,starts,lines,first,follow,last] of examples){
  let passed=0;
  for(let i=0;i<10;i++)for(let profile=0;profile<3;profile++){
   cases++;
   const s=copy(f.s), ref={...f.ref}, h=f.api.resolve(s,ref).entity;
   h.lifeGeneration=ref.generation=profile;
   s.solFreightHold[0]=5; h.cargo.tons=8+profile; h.credits=5000+200*profile;
   h.fleetStores={version:1,stacks:{'supply:antimatter':6+profile}};
   h.crewTraits={version:1,aggression:profile===2?.9:.35,caution:.5};
   if(starts===gift || profile===1 && name!=='gift refusal')f.w.nativeCaptainTrust.observe(h,'help',0,{player:true});
   const contact=()=>f.api.status(s,ref).contact;
   const assets=()=>JSON.stringify([s.latinum,h.credits,s.solFreightHold,s.antimatter,h.cargo,h.fleetStores]);
   const before=assets(), transcript=[];
   const ask=q=>{
    const result=f.api.respond(s,ref,'chat',save,q);turns++;
    transcript.push([q,result.text||result.error]);assert.equal(assets(),before,'chat moved assets');return result.text||'';
   };
   const verify=(q,want)=>{
    const old=contact().cardId,txt=ask(q),c=contact(),d=c.deal;
    if(want.text)assert.match(txt,want.text);
    if(want.same){assert.ok(old);assert.equal(c.cardId,old);}
    if(want.closed)assert.ok(!d&&!c.cardId,'card still open');
    if(want.threat)assert.equal(c.threatCount,1);
    if(want.captainBid)assert.ok(d?.give.length&&d?.take.length,'missing captain offer');
    if(want.extreme){assert.match(txt,/offer|card|price|ridiculous|lunch/i);if(d)assert.equal(d.take[0].n,6+profile);}
    if(want.give)for(const side of ['give','take']){
     assert.ok(d,'missing card');assert.equal(d[side].length,Object.keys(want[side]).length);
     for(const leg of d[side])assert.equal(leg.n,want[side][leg.key===cash?'bars':leg.name],side+' '+leg.name);
    }
    if(old && (want.give||want.closed)){
     assert.notEqual(c.cardId,old);
     assert.equal(f.api.respond(s,ref,'accept-card',save,old).ok,false);
     assert.equal(assets(),before);
    }
   };
   try{
    // For direct openings, vary the conversation leading up to the offer.
    ask(choose(['Hello','How is business?','What are you hauling?','Do you miss home?','Where are you from?','What cargo do you need?','What is your job?','Any news?','How are you doing?','What do you sell?'],i));
    if(starts)ask(choose(starts,i));
    verify(choose(lines,i),first);
    if(follow)verify(choose(follow,i),last);
    passed++;
   }catch(e){failures.push({name,i,profile,why:e.message,transcript});}
  }
  counts[name]=passed;
 }
 if(report)console.log(JSON.stringify({cases,turns,counts,failures},null,2));
 return {cases,turns,counts,failures};
};
