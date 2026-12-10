/* Load after ship-hail-dialogue and before ship-comms captures its API. */
(()=>{
  const old=window.nativeShipHailDialogue;
  const voices=window.nativeCaptainVoices;
  const pick=ref=>voices.crewHash(ref,'commission')%3;
  // Period stories missing from the port's greeting table. Only a subset of casual
  // greetings change. Personal accounts stay with the crew selected to tell them.
  const restored=[
    [4,'kmarket',"Buying from a Klingon yard? Used to matter who you fought for."],
    [7,'gesture',"Ever hear what it would take to get Romulus talking again? A grand gesture, one trader reckoned."],
    [11,'raids',"Earth was offering a reward over those raids on the outer colonies."],
    [13,'denland',"I've heard you could pick up territory near Denmark while Earth was busy."],
    [14,'duqot',"Looking for an old Klingon hull? Try asking around Du’Qot."],
    [22,'museum',"Did you hear what Earth put in its museum? Klingon skulls. A whole wing of them."],
    [23,'delpinwater',"A visitor told me about a water park at Delpi. Ever been?"],
    [33,'demon',"There's an old story about demons at Harman. Nobody came back from there."],
    [34,'designer',"The Andorian yards have plans for a sphere. Who's got that kind of money?"],
    [35,'quark',"A man told me he bought women in a bar over Trill."],
    [46,'ownworld',"Ever thought of owning a planet?"],
    [47,'shipdeal',"Some traders reckon there's money in buying and selling ships."],
    [61,'lysraid',"Heard a captain say he blew up the same Lysian station every time they rebuilt it."],
    [68,'kmarket',"Used to be you had to be Earth's enemy to buy from the Klingons."],
    [77,'bajorhole',"You heading for the Bajoran wormhole?"],
    [91,'tepguns',"If it's weapons you're after, Tepos used to deal in them."]
  ];
  function extra(ref,original){
    if(![36,51,57,65,67,70,73,74,78,79,80,81,83,87,89,93].includes(original.id))return;
    const hash=voices.crewHash(ref,'restored stories');
    return hash%4===0?restored[(hash>>>2)%restored.length]:undefined;
  }
  function memory(s,ref) {
    const original=old.topic(s,ref);
    if(original.id===6)return {topic:'mirrorLore',id:pick(ref)===0?'scout':'vex',beat:'open'};
    if(original.id===1)return {topic:'mirrorLore',id:'sector',beat:'open'};
    const add=extra(ref,original);
    return add?{topic:'mirrorLore',id:add[1],beat:'open',originalHail:add[0]}:original;
  }
  const crewStories={28:"I once bought a Bajoran solar sail off a Ferengi. Still feel stupid about that.",39:"I dug up a few things on Iconia. You ever been?"};
  function opening(s,ref){
    const m=memory(s,ref);
    if(crewStories[m.id])return crewStories[m.id];
    if(m.originalHail)return restored.find(row=>row[0]===m.originalHail)[2];
    if(m.id==='scout')return "Romulus paid me half up front to scout Vex. I kept it. Never went.";
    if(m.id==='vex')return "Vex? Nobody’s come home from there. Who’s asking?";
    if(m.id==='sector')return "I heard the Romulans lost an ally in the Kardon sector. Don't know which world.";
    return old.greeting(s,ref);
  }
  window.nativeShipHailDialogue=Object.freeze({...old,topic:memory,greeting:opening});
  window.nativeCaptainVoices=Object.freeze({...voices,
    greeting(ref,id,original){if(crewStories[id])return crewStories[id];if(id===6)return "Nobody ever came home from Vex.";if(id===1)return "A trader said the Romulans lost an ally near Kardon.";return voices.greeting(ref,id,original);},
    followUp(ref,id){if(id===6)return "Never went. Nobody came back from Vex.";if(id===1)return "He didn't name the planet.";return voices.followUp(ref,id);}
  });
  window.mirrorHailRole=(s,ref)=>memory(s,ref).id;
})();
