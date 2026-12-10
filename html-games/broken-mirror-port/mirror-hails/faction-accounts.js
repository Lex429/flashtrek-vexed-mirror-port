// The source keys point to original faction introductions, planet surveys and numbered hails.
// Each relationship is directional. Short follow-ups are matched only in that conversation.
(() => {
  const entries = [];
  function add(speaker, target, source, opening, why, follow = []) {
    entries.push({speaker, target, source, opening, why, follow});
  }
  add(1,2,'Earth Officer; Koann; Klingon Warrior',
    "I want those worlds back. The Klingons have taken half our territory already.",
    "Take Koann. We built ships there. Now the Klingons sit there watching us.",[
      [/(?:you|earth|humans) (?:owned|enslaved)|slaves|what earth did|started it/, "Yes, we enslaved them. We made them fight for us. I still want Koann back."],
      [/how many|shipyards?|how big/, "Thirty stations when the yards were running flat out."],
      [/scared|afraid|lose|losing/, "Of course I'm afraid of losing. Look at the map."]
    ]);
  add(1,8,'Andoria',"Good hulls. I wish they'd stop selling them to the Klingons.",
    "You can meet the exact same ship coming the other way, with a Klingon at the helm.",[
      [/stop buying|why (?:still )?buy|boycott|somewhere else/, "Where else are we going to get them? We've lost Koann."],
      [/same|both sides/, "Same designs. Whoever can pay gets one."]
    ]);
  add(1,5,'Earth Officer; Vulcan Explorer',"We founded the Empire with Vulcan. Imagine trying that now.",
    "They wanted to disarm. Earth wanted them fighting. We threw them out.",[
      [/when|what year/, '2307.'],
      [/left|walked|quit|chose to go/, "We expelled them. They didn't leave of their own accord."]
    ]);
  add(1,13,'Dominion Soldier; Blender',"Their invasion fleet came through the Bajoran wormhole. I'd like them to stay on the other side.",
    "We broke their fleet. Some of them got back together at Blender.",[
      [/every|all of them|wiped|any left/, "Some got away to Blender."]
    ]);
  add(1,4,'hail 3; hail 9',"We drove the Cardassians off Bajor. I know what you're going to ask.",
    "Yes, we stayed and occupied it ourselves.");
  add(1,7,'Ferengi Merchant',"The Ferengi could get us things nobody else sold.",
    "We needed them. They got to bargain with us.");
  add(1,3,'Cardassian Minion',"Cardassia was building ships for a war with us. Then they called it off.",
    "The Klingons went in without them. I never found out why Cardassia backed out.");
  add(1,45,'Orion',"We took Orion for the slave trade. Then we put Orions to work in our offices.",
    "Most of the paperwork in the Empire went across an enslaved Orion's desk.");
  add(2,3,'Cardassian Minion',"Cardassia was supposed to fight Earth with us. Where were their ships?",
    "They called off their campaign. We went ahead with ours.",[
      [/brib|paid them|bought them/, "Paid them? I don't know that. Ask the Order."],
      [/order|deal|scared/, "All I know is their ships stayed home."]
    ]);
  add(2,8,'Andoria',"Andoria sold us ships. Sold the same designs to Earth.",
    "An enemy with enough money can buy the same hull you just bought.");
  add(3,1,'Cardassian Minion; hail 3',"Earth drove us off Bajor. Do you think I'm fond of them?",
    "Ask Bajor who took over after Earth drove us out.",[
      [/peace|friends|allies|deal/, "We stayed out of that attack. That's all."]
    ]);
  add(3,2,'Cardassian Minion; Cardassian Gul',"Yes. We were ready to fight alongside the Klingons. When they went in, we stayed home.",
    "The Order called it off. They didn't tell me why.",[
      [/whose order|who gave|who ordered|why|brib|secret deal|scared|chicken/, "I don’t know who gave the order."],
      [/friend|ally|peace|on earths side|like earth|love earth/, "Earth? They drove us off Bajor. I remember."],
      [/left them|abandon|alone/, "Yes. The Klingons fought those first battles alone."]
    ]);
  add(3,4,'hail 3; hail 9; Cardassia enemy field',"I still resent Earth for driving us off Bajor.",
    "After our occupation? Of course a Bajoran wants to know what our ships are doing.",[
      [/going back|invade|orders|reclaim|again/, "I don’t know what the Order plans for Bajor."],
      [/liberat|freed|free them/, "Earth forced us out. Then they took over."]
    ]);
  add(4,1,'hail 3; hail 9',"At first we were glad Earth drove the Cardassians out.",
    "Then Earth stayed.",[
      [/did (?:you|they)|free|liberat|what happened|then what/, "Bajor was still occupied. Just by somebody else."],
      [/better|prefer|rather|worse|which/, "I'd like Bajorans running Bajor for a change."]
    ]);
  add(4,3,'hail 9; Bajora enemy field',"I'd want to know what a Cardassian ship was doing at Bajor.",
    "They occupied us once. People worry they'll come back.",[
      [/back|again|coming|invasion|know for sure|actually seen|did you see/, "I haven’t seen an invasion fleet. I'd still ask where that ship was going."],
      [/earth|humans|freed/, "Earth drove them out, then stayed on as occupiers."]
    ]);
  add(5,1,'Vulcan Explorer; Earth Officer',"I would talk to an Earth captain. Our peoples founded the Empire together.",
    "We chose to disarm. Earth wanted us to keep fighting and expelled us.",[
      [/when|what year/, '2307. By then we had been part of the Empire for nearly two centuries.'],
      [/chose to leave|walked|quit|turned (?:your|their) back/, "We chose peace. Earth chose to expel us."],
      [/defen[cd]|protect|unarmed|what if/, "Several neighbors offered Vulcan protection. Who would come today? I couldn't say."]
    ]);
  add(6,1,'Romulan Soldier; Romulus',"Earth mostly left us alone. I'd like to keep it that way.",
    "As long as their war stays away from Romulus, they can fight it without me.",[
      [/curious|why are you out|explor|leave home/, "I want to explore. I still don't want their navy coming home with me."]
    ]);
  add(6,2,'Romulan Soldier',"The Klingons can fight Earth. Keep Romulus out of it.",
    "We’ve kept out of their wars this long. Why change that?");
  add(6,7,'Romulan Soldier',"Ask a Ferengi about us and you'll hear about the size of our ships.",
    "A few traders say they saw enormous warships in our space.",[
      [/true|really|saw|you see|confirm|real|how (?:big|many)|were there/, "You'd have to ask those traders. I didn't see the ships."]
    ]);
  add(6,13,'Remus and Romulus enemy fields',"A Dominion ship at Romulus? The watch treats it as hostile.",
    "Remus does too. I don’t know how it started.");
  add(6,'Harman','Harman',"We used to talk to Harman. That was before it froze.",
    "After Vex was destroyed, Harman went quiet. I don't know what happened between the two.",[
      [/did you|froze it|who did|proof|know who|weapon/, "I don't know what froze it."],
      [/kardon|burn/, "Harman froze. You're thinking of Kardon for the fire."]
    ]);
  add(6,'Kardon','hail 1; Kardon',"An ally near Kardon? I've heard that story too.",
    "It's a traders' story. I don't know the name of the world or of any treaty.");
  add(6,'Remans','Remus',"Remans mine the dilithium. They're slaves of the Empire.",
    "Romulus gets the profit. Nobody asks the Remans.");
  add(7,1,'Ferengi Merchant',"Good customers. We could get them things nobody else had.",
    "Earth needed our ships trading. That's how we stayed free.",[
      [/like what|what (?:cargo|goods|did you sell|were you selling)|which (?:goods|cargo)/, "I wish I knew what was in those holds."],
      [/rooting|side|loyal|friends|allies/, "I wanted my customers back. Their war was their business."],
      [/war|trade|business|better|money|profit/, "When the Klingon fleet arrived, trade dropped off."]
    ]);
  add(7,2,'Ferengi Merchant',"It was better for business before their fleet showed up.",
    "Earth used to buy from us regularly. We lost some of that trade.",[
      [/buy|made up|instead|orders|more business/, "No. I'd have been glad of the business."],
      [/rooting|side|loyal|friends/, "I wanted my customers back. Their war was their business."]
    ]);
  add(7,6,'Romulan Soldier',"There's a story about enormous warships near Romulus. I'd ask the traders who went there.",
    "A few Ferengi said they'd seen them. That's who I'd ask.",[
      [/yourself|did you see|proof|really/, "Me? No. One of the other traders made that trip."]
    ]);
  add(8,1,'Andoria',"Earth buys our ships. Then they complain about the other customers.",
    "Klingons. They buy the same hulls here.",[
      [/stop|choose|side|exclusive|only to them/, "Earth can have the whole yard to itself when it pays for the whole yard."],
      [/cheap|price|business|profit/, "Give somebody a good price and maybe they'll buy a second ship."]
    ]);
  add(8,2,'Andoria',"Yes, we sell to the Klingons. Earth buys the same models.",
    "Both need ships. Both ask what we've sold the other.",[
      [/same|identical|different model/, "Same hull. Imagine recognizing it across a battlefield."],
      [/tell (?:him|her|them|earth)|stop|pick a side|exclusive/, "Earth can have the whole yard to itself when it pays for the whole yard."],
      [/who wins|longer|profitable|profit|good for/, "Both fleets need replacements. That's work for us."]
    ]);
  add(8,'Rigel','Rigel',"We protect Rigel. They govern themselves.",
    "Andoria claims Rigel. Protecting the people there goes with it.");
  add(8,'Flash','Flash',"I like the people on Flash. Their programmers do good work for our ships.",
    "Tholian yards hire them too.");
  add(9,1,'Delpi',"Earth sent us out on those long surveys. I prefer choosing our own course.",
    "We explored for Earth. Now a Delpin crew gets to decide where to go.",[
      [/warship|weapons|fight|military/, "Fast ships, long range. That's what Earth wanted us for."],
      [/where next|which (?:planet|system)|where are you going/, "I meant the old survey runs."]
    ]);
  add(10,1,'Lysia; Paso; Lysia enemy field',"Earth can dig its own mines on Paso from now on.",
    "They sent us there to strip-mine the place. The war was our chance to get free.",[
      [/what.*(?:digging|mining for)|what (?:ore|mineral)/, "It was strip mining. Nobody told me what ore Earth wanted."],
      [/pay|paid|job|wages|hire/, "Pay? We were slaves."],
      [/done|left|what happened to paso|live there|anything grow/, "Nothing could live on Paso by the time they were done."],
      [/back|again|trust|free now/, "I'd like to stay free."]
    ]);
  add(10,2,'Lysia; Klingon Warrior',"The Klingons rose up. That gave us our chance.",
    "Earth lost its grip on us when the war started. Before that we were digging on Paso.",[
      [/rescue|freed you|allies|treaty|fought for you/, "We got ourselves out when the war came. I didn't say the Klingons came for us."]
    ]);
  add(11,1,'Tholia',"Earth paid us to design ships. Then the money dried up.",
    "Earth wanted our shipwrights free. After the funding stopped we could only turn out one kind of trader.",[
      [/any good|bought it|popular|sold|one class|how many|buy that|buy it|buy the design/, "One design, yes. Those traders were everywhere."]
    ]);
  add(11,'Flash','Flash',"Our yards hired the programmers on Flash. Good people.",
    "Andoria hired them too.");
  add(12,1,'Non-Aligned Humanoid',"Ask at another independent port and you'll hear something else. Plenty of us left Earth on purpose.",
    "Some couldn't stomach the Empire. Others just didn't want to be there if the Klingons won.",[
      [/everyone|all independent|all of you|one government/, "Who speaks for all of us? Try asking that at Opusab and then at Tepos."]
    ]);
  add(12,2,'Non-Aligned Humanoid; Opusab',"Some colonies took in people fleeing the Klingons. On Opusab humans and Klingons are neighbors.",
    "The locals say it's the flowers. I don't know if pollen can make people get along.",[
      [/flower|pollen|really|prove/, "That's what people on Opusab say about the pollen."]
    ]);
  add(13,1,'Dominion Soldier; Blender',"Earth broke our fleet. Ask one of the survivors what they think of Earth.",
    "We came through the Bajoran wormhole to take this quadrant. What was left of our fleet ended up at Blender.",[
      [/invad|started|came here|first/, "Yes. We came to conquer. We lost to Earth."],
      [/all|any left|survived|wiped/, "Enough Jem’Hadar got away to start again at Blender."]
    ]);
  add(13,4,'Dominion Soldier',"Through the Bajoran wormhole. That's how we came in.",
    "From Gamma. I've heard nothing about a deal with Bajor.",[
      [/help|allies|invit|let you|permission|on your side/, "Bajor didn't invite us as far as I know. We came to invade."]
    ]);
  add(14,6,'Vex enemy field; Borg start',"Romulan vessels are hostile.",
    "In the Vex system. Cause unknown.",[
      [/wreck|destroy|assimilated vex|killed|who did/, "Wreckage reported. Ownership unknown."]
    ]);
  add(15,7,'Pirates Haven; Ferenginar',"I like what the Ferengi carry. I might even pay for it.",
    "They're welcome to trade at the Haven. I’d leave as soon as the deal was done.",[
      [/robbed|did you rob|actually taken|whose cargo/, "Did I say I'd robbed that ship?"]
    ]);
  add(45,1,'Orion; port Orion Syndicate',"Orions ran Earth's offices. Earth got to decide if we could ever leave.",
    "Earth annexed Orion. Our people ran most of its offices as slaves.",[
      [/always free|who runs|still owned|still slaves|your own/, "We run our own docks now."],
      [/privilege|better|paid/, "A desk job was easier than digging on Paso. We were still slaves."]
    ]);
  add(45,10,'Orion; Lysia',"Lysians dug. Orions got desks. All of us belonged to Earth.",
    "Earth sent Lysians to the mines and Orions to the offices.");
  add(1,10,'Lysia; Paso',"Would you want us back after we sent your people to dig on Paso?",
    "Slaves. We had them digging until there was nothing left alive on the surface.");
  add(1,9,'Delpi',"The Delpin did long-range surveys for us. I'd trust their charts.",
    "Fast ships with good range. They choose their own runs now.");
  add(1,11,'Tholia',"We paid for Tholian designs once. You still see their traders all over.",
    "Earth wanted those designers working for us. Tholia got better terms than Lysia ever did.");
  add(1,'Gorn','Gorn',"Gorn? We wiped them out. I’m hardly proud of it.",
    "Their fleet went, and their people with it.");
  add(4,13,'Dominion Soldier',"Our wormhole. We don't get to choose the friends of everyone who comes through.",
    "The Dominion invaded through there. Earth fought them. I've never heard that Bajor agreed to help.");
  add(8,11,'Flash; Andoria; Tholia',"Ask the programmers at Flash about Tholian ships. They've worked on plenty.",
    "Both yards hired the same programmers. That's the connection I know about.");
  add(11,8,'Flash; Andoria; Tholia',"Andoria builds good hulls. We both buy software from Flash.",
    "We share programmers. Nobody said we shared a fleet.");
  add(12,'Nausicaans','Nausica',"Nausicaans fought for Earth once. Plenty trade on their own now.",
    "When they got free, there wasn't a Nausicaan navy for them to join.");
  add(12,'Tepos','Tepos',"Tepos sells weapons. Imagine what two empires at war do for business.",
    "They're arms dealers. You'd hear a different answer at another independent port.");
  add(1,'Nausicaans','Nausica',"They fought for us once. They’re independent now.",
    "A lot of them took up trading after that.");
  add(12,8,'Rigel',"Andoria claims Rigel and protects it. Rigel still governs itself.",
    "That's how it works at Rigel. You'd have to ask at the other ports.");
  window.nativeFactionAccounts=Object.freeze(entries);
})();
