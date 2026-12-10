// Archive identities are public. Location replies are resolved separately through the game's clue rules.
(() => {
  const relics = [
    ['earth-roadster','roadster|starman|tesla',"The red Roadster? Look in the driver's seat. That’s Starman in the spacesuit.",'did anybody actually drive it up there?',"It went up on the first Falcon Heavy test flight. Nobody drove it."],
    ['earth-vanguard-1','vanguard 1|vanguard one',"Vanguard 1. Little metal ball with antennas.",'what kept something that little running?',"Solar cells. In 1958, mind you."],
    ['earth-voyager','voyager probe|golden record|earth voyager',"Voyager carried a record from Earth.",'what would you put on a record for somebody who’s never been to earth?',"Greetings, pictures, music. Even ordinary sounds from home."],
    ['earth-lageos-1','lageos 1|lageos',"LAGEOS looks like a metal ball covered in little mirrors.",'why all the mirrors?',"They bounced lasers off those reflectors and timed the light coming back."],
    ['earth-pioneer-10','pioneer 10|pioneer ten',"Pioneer 10 was the first one past Jupiter.",'did it have to get through the belt first?',"Yes. It was the first spacecraft through the main asteroid belt."],
    ['earth-pioneer-11','pioneer 11|pioneer eleven',"Pioneer 11. That's the one that went on to Saturn.",'how much later did it get to saturn?','1979. It had already been out there six years.'],
    ['earth-snoopy','apollo 10|snoopy',"Snoopy was the lunar module. Charlie Brown stayed up in orbit.",'did snoopy actually land?',"That was the practice run. They landed on the next mission."],
    ['earth-phoenix','cochrane|phoenix',"The Phoenix? Cochrane's warp ship.",'the vulcans saw the flight?',"A Vulcan survey ship picked up the flight. That's why they came to Earth."],
    ['earth-les-1','les 1|lincoln satellite',"That Lincoln satellite went quiet for decades, then started transmitting again.",'who picked that up?',"Amateur radio operators on Earth picked it up."],
    ['earth-botany-bay','botany bay|dy 100',"The Botany Bay. Khan's old DY-100 sleeper ship.",'how did they get through a trip like that?',"They were in suspended animation when Kirk found them."],
    ['earth-ares-iv','ares iv|ares four',"Kelly's command module from the Mars mission.",'what happened to kelly?',"The graviton ellipse took him with it. Voyager recovered his logs later."],
    ['earth-nx-alpha','nx alpha|robinson’s test ship',"The NX-Alpha was Robinson’s test ship. The one out here is a reconstruction.",'what happened to the original?',"It broke up during the warp test. Robinson got out alive."],
    ['earth-friendship-1','friendship 1|friendship one',"Friendship 1 carried Earth’s greetings and a set of plans.",'what kind of plans?',"Antimatter technology was in there. It went badly wrong for the people who got the plans."],
    ['earth-conestoga','conestoga',"The passengers took the Conestoga apart when they reached Terra Nova.",'so how is there a ship to find?',"A collector rebuilt a hull from colony-ship modules. That's the one you're looking for."],
    ['earth-kataan-probe','kataan|kamin',"The Kataan probe carried the memories of people whose world was dying.",'did anybody ever get their message?',"Picard did. He remembered living a whole life there as a man called Kamin."],
    ['earth-nomad','nomad|tan ru',"Nomad? What's left is the casing. The machinery’s gone.",'what was wrong with the machinery?',"The probe merged with Tan Ru. After that it went looking for life and destroyed what it found."],
    ['crossover-delorean','delorean|time machine',"Bare steel, gull-wing doors. That's Doc Brown’s car.",'does the one out here fly?',"The wheels fold over for flight. I don't know if that one still runs."],
    ['crossover-ecto-1','ecto 1|ghostbusters',"Ecto-1. White Cadillac, all that gear on the roof.",'what else would i recognize?',"Look for the red tail fins. You can pick it out without the lettering."],
    ['crossover-iron-giant-head','iron giant|giant’s head',"Just the head. One eye’s still lit.",'what happened to the other eye?',"Cracked lens. Rust across the top of the head, too."],
    ['crossover-visitor-saucer','visitor saucer|south park saucer',"The Visitors’ saucer. Round hull with a green dome.",'the one from colorado?',"Yeah, South Park. Same town as Kenny."],
    ['crossover-dead-kenny','dead kenny|kenny|orange parka',"Orange parka? That's Kenny McCormick.",'please tell me he’s okay this time',"It's Kenny. I wouldn't count on it."],
    ['crossover-planet-express','planet express|green delivery ship',"Planet Express. Green delivery ship, red stripe.",'how do i tell which end is the front?',"Look just ahead of the stripe for the blue cockpit."],
    ['crossover-r2-upper','r2 upper|upper half|upper assembly|r2 dome',"Upper half. Blue and silver dome with one big black eye.",'are the feet attached to it?',"The feet are on the other half. You can pick the pieces up separately."],
    ['crossover-r2-lower','r2 lower|lower half|lower chassis|three feet|feet from r2|r2 feet',"All three feet are on the lower half. The dome's a separate find.",'do i need the dome before i can collect it?',"Whichever half you find first."],
    ['earth-pearl-earring','pearl earring|the vermeer|pearl ear ring',"Blue headscarf, looking back over her shoulder? That's the Vermeer.",'is it supposed to be somebody famous?',"It's a character study. I don't know her name. I remember the earring."]
  ];
  // The following accounts paraphrase the inherited planet records and opening. Speakers cite chart history.
  const history = [
    ['The overthrow','2252|earth coup|the overthrow',"Earth’s government fell in 2252. The Klingons started building a fleet in secret.",'did they attack that same year?',"Their first attack came in 2357. They'd been getting ready a long time."],
    ['The Vulcan exile','vulcan exile|2307|vulcan split',"The Vulcans helped found the Empire. Earth expelled them in 2307.",'what changed between them?',"Vulcan wanted to disarm. Earth wanted to keep fighting."],
    ['The Cardassian withdrawal','cardassian withdrawal|cardassian arms race',"Cardassia was getting ready to fight Earth with the Klingons. Then they backed out.",'why would they leave the klingons to fight alone?',"I’ve never heard why. Even the Cardassians leave that part out."],
    ['The Ferengi traders','ferengi traders|ferengi and earth',"Earth needed goods only the Ferengi could get. That's how the Ferengi stayed independent.",'so the war was good business for them?',"Business got worse once the Klingon fleet turned up, according to the traders."],
    ['Vex','vex',"I've heard about broken hulls over Vex. I wonder how old they are.",'does it say how old the wrecks are?',"No. Were they there when the planet fell, or did someone go looking later?"],
    ['Harman','harman',"The Romulans used to be in touch with Harman. After Vex, Harman went quiet too.",'did the romulans say what happened?',"People think Romulus knows. I've never heard them say what happened."],
    ['Kardon','kardon',"Kardon went quiet soon after Vex. They say its whole surface burned.",'did the same thing hit both places?',"Could be. The timing fits, but that’s all I know."],
    ['Hof-Maso','hof maso',"Hof-Maso. The Klingons built a whole fleet there without Earth finding out.",'how long did it take to hide a fleet that size?',"Over fifty years. That's how long they had the yards working."],
    ['Qo’noS','qonos|qo nos',"The uprising began on Qonos, the Klingon homeworld.",'and they built the fleet there too?',"Hof-Maso was where they built the ships."],
    ['Koann','koann',"An Earth shipyard once. Thirty stations when it was at its busiest.",'what happened to all that?',"First world the Klingons took. They used it to spy on Earth."],
    ['Andoria','andoria',"Andoria built ships for both sides.",'earth knew about that and still bought ships?',"Earth needed ships and so did the Klingons. The yards did well out of it."],
    ['Oce Nu','oce nu',"Oce Nu's halfway from Earth to the Klingon homeworld. Plenty of fighting there.",'what about the people living there?',"Most civilians kept out of it. Getting a ship in or out was hard enough."],
    ['Alpha Centauri','alpha centauri',"Earth moved a lot of its offices to Alpha Centauri during the war.",'why move it there?',"Earth itself kept coming under threat. Centauri had seen a lot less fighting."],
    ['Earth Empire','earth empire|founding of the empire',"The Empire dates to 2125. Earth annexed over a dozen peoples in its first twenty years.",'how did the klingons end up with so much of it?',"When the revolt came, the Klingons took more than half of Earth's territory."],
    ['Dyson','dyson',"They'd run out of room on Dyson. They built around their sun and moved in.",'are they actually related to humans?',"That's what people say. I don't know if they're related."],
    ['Lysia','lysia',"Earth enslaved Lysians to strip-mine Paso. They got free in the war.",'what was left of paso?',"Nothing could live on the surface by the time the mines were done."],
    ['New Switzerland','new switzerland',"Human pacifists founded New Switzerland. Later they took in people fleeing the Klingons.",'what did they make a living on?',"Laser cutters. They did a good trade in those."],
    ['Vulcan','vulcan',"After the reforms Vulcan kept to itself. It was known for its universities and research.",'what became of their fleet?',"Small fleet, lightly armed."],
    ['Blender','blender',"Earth broke the Dominion’s invasion fleet. Some survivors made it to Blender.",'did earth know they survived?',"Earth didn’t notice them at first. They started rebuilding."],
    ['Lik Prime','lik prime',"Lik Prime didn't even have warp when Earth moved in. The strip mines poisoned the water.",'where did people get water after that?',"They had to ship in drinking water."]
  ];
  window.hailResearch = {relics,history};
})();
