export const VALID_EXPRESSIONS = Object.freeze([
  'grin',
  'keen',
  'shock',
  'fear',
  'focus',
  'strain',
  'tired',
  'relief',
]);

export const RADIO_SCRIPTS = Object.freeze({
  tyreCliff: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'Engineer, my tyres are completely gone!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, purple sector 2. Keep complaining, it is working.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'There is literally zero rubber left on these!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Good news: you are now driving on pure vibes.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Are we sure these are slicks and not butter?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'We are checking. Plan G is still on the table.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'tired', sweat: 0.85, cueType: 'steam', text: 'Rear tyres just filed for early retirement at Copse.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, pension request denied. Two more laps.' },
    ],
  ],
  tyreOverheat: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Front-left is basically on fire through Maggotts!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, stop drifting at 300 km/h if convenient.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Can we fry eggs on the carcass now?' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Silverstone hospitality says yes. Ease off slip.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'tired', sweat: 0.85, cueType: 'steam', text: 'Front tyres are hotter than the pit wall laptop!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'strain', sweat: 0, cueType: 'radio', text: 'Impossible, Excel just crashed twice.' },
    ],
  ],
  pitBoxConfirmed: [
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'BOX, BOX—STAY OUT! IN IN IN IN!' },
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Mate, pick a lane before I hit the bollard!' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'question', text: 'We are checking... Question: do you like Plan G?' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'No, Plan Z! What happened to Plans A through F?!' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Copy, box this lap. Crew is hiding the wrong tyres.' },
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Please confirm there are FOUR matching tyres!' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, slow button on into Vale. Pit crew awakened.' },
    ],
  ],
  pitSpeeding: [
    [
      { role: 'stewards', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'exclaim', text: 'Pit lane limit is 80 km/h, not 80 MPH. +5 seconds.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'My limiter button was morally unavailable!' },
    ],
    [
      { role: 'stewards', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Congratulations on winning the Pit Lane Speed Trap. +5s.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'No Steward, no, that was so not right!' },
    ],
  ],
  pitStopFumble: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'Good news: we found three tyres!' },
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'I REALLY need the fourth one, guys!!' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Small cross-thread on the wheel nut. Question: are you in a hurry?' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'IT IS A FORMULA 1 RACE, YES!!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'The wheel gun just went on holiday!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0.85, cueType: 'radio', text: 'Copy, we are locating a polite spanner.' },
    ],
  ],
  pitStopRecord: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Sub-2 seconds! Simply lovely!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Give the front jack guy a bonus immediately!' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'World record pace! Did we even touch the bolts?' },
      { role: 'driver', mood: 'HYPE', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Fastest tyres in Northamptonshire!' },
    ],
  ],
  pitStopComplete: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Fresh rubber fitted. Hammer time, go go go!' },
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Copy! Unleashing full sends at Abbey.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Clean release. Mind the pit-exit white line, please.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'No promises. The exit looks delicious.' },
    ],
  ],
  mandatoryPitReminder: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Reminder: mandatory pit stop required before the stewards write a novel!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Oh right! Press B before Vale!' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'question', text: 'Question: do you enjoy +30 second penalties? If not, BOX THIS LAP!' },
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Confirming I do NOT enjoy +30 seconds!' },
    ],
  ],
  mandatoryPitPenalty: [
    [
      { role: 'stewards', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'You skipped the mandatory pit stop — enjoy your +30 second FIA souvenir!' },
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'It is called a motor race, we went car racing!!' },
    ],
    [
      { role: 'stewards', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'exclaim', text: 'Zero pit stops recorded. +30 seconds applied promptly.' },
    ],
  ],
  trackLimitsWarning: [
    [
      { role: 'stewards', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'question', text: 'Track limits noted. That white line is not merely decorative.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'Surely 3 millimetres of tyre counts as staying on track?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Stewards say the laptop disagreed.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Lap time deleted. Try keeping at least two pixels on asphalt.' },
    ],
  ],
  trackLimitsPenalty: [
    [
      { role: 'stewards', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: '2 centimetres over the white line. That is +5 seconds.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Honestly! What are we doing here, karting?!' },
    ],
    [
      { role: 'stewards', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'exclaim', text: 'Esteban Award unlocked: +5 seconds time penalty.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0.85, cueType: 'question', text: 'Can I appeal this with a strongly worded meme?' },
    ],
  ],
  offTrackExcursion: [
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Just mowing the Silverstone lawn, mate.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Groundskeepers send their regards.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Who put a gravel beach in the middle of my racing line?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'That has been there since 1950, mate.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'Is there a scenic route trophy at Stowe?' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Negative. Only grass stains.' },
    ],
  ],
  wallHit: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'I am stupid. I am stupid. I switch off everything.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Copy, wall appears unharmed. Continue.' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'That barrier was definitely stationary on the last lap.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Mein Gott muss das sein!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Karma! No wait, that was actually my own steering.' },
    ],
  ],
  carContact: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'All the time you have to leave-a the space!!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Noted. Sending a polite PowerPoint to race control.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'He just turned in on me like I was invisible!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy. Checking mirrors are legally installed.' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Teammate, it is James... please abort the sidepod kiss.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Multi 21, mate. I heard nothing.' },
    ],
  ],
  jumpStart: [
    [
      { role: 'stewards', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Lights were still red, buddy. Enjoy your +5 seconds.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'My thumb slipped on the spacebar! Does that count?' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0.85, cueType: 'steam', text: 'Reaction time: 0.00 seconds. Legality: also 0.00.' },
    ],
  ],
  overtakeLead: [
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Leave me alone, I know what I am doing!' },
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Copy, silently admiring P1.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'P1!! Smooth Operator status officially confirmed!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Cue the victory music at the Wing.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'shock', sweat: 0, cueType: 'exclaim', text: 'Wait — IS THAT GLOCK?! No, that is you in P1!' },
    ],
  ],
  fastestLap: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Purple lap! Someone frame that telemetry immediately.' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Not bad for a Sunday drive around Northamptonshire.' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Simply lovely through Maggotts-Becketts!' },
    ],
  ],
  finalLap: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'exclaim', text: 'Final lap! Bring it home — no Plan Z heroics!' },
      { role: 'driver', mood: 'HYPE', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'Head down. Elbow out. Maximum send.' },
    ],
  ],
  raceFinish: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Checkered flag! What a drive — donuts strictly optional.' },
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'YEEESSS!! Tell the strategy wall I survived!' },
    ],
  ],
  frontWingDamage: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Front wing is hanging by pure hope and two strips of duct tape!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, aero balance looks fine on Excel. Box when convenient.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Why do I suddenly have the turning circle of an oil tanker?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'You donated the left endplate to Silverstone heritage.' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Heavy front wing damage! Stop using rivals as braking markers!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Relax, it just sparks creatively into Copse now.' },
    ],
  ],
  rearWingDamage: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Rear wing is wobbling harder than my confidence in Plan G!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, Active Aero X-Mode is permanently retired for today.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Good news: free drift mode unlocked! Bad news: rear downforce gone.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'This is NOT Tokyo Drift, this is Maggotts at 280!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Is my rear wing supposed to flap like a pigeon on straights?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0.85, cueType: 'radio', text: 'Negative. Call the stewards before it files for takeoff.' },
    ],
  ],
  sidepodDamage: [
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Copy, unplanned aerodynamic upgrade detected on the sidepod.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Did the barrier just redesign my radiator inlet for free?' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Engine temps are climbing — I think the sidepod is now ornamental!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Extra cooling vents installed via carbon subtraction. Keep moving.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Sidepod heavily dented. The wind tunnel just wept softly.' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Tell them asymmetrical bodywork builds character.' },
    ],
  ],
  tyrePuncture: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'PUNCTURE! Front-left just evacuated the premises!' },
      { role: 'engineer', mood: 'HYPE', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Three wheels left?! Classic Silverstone lore — limp it home!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'Delamination detected! Stay off the kerbs or we lose the floor!' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Hard to stay off kerbs when I am steering a flaming tricycle!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Why does the car suddenly sound like a bag of spanners on Club?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'That is your bare rim signing autographs in the tarmac. BOX!' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Do NOT pit me — I am finishing this on three wheels like a legend!' },
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Check the lap counter first, mate! Slow down for the corner!' },
    ],
  ],
  checkeredFlagWait: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'relief', sweat: 0.85, cueType: 'exclaim', text: 'Checkered flag! Now we pray the stewards’ calculator rounds down!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'How long until we know if I actually won or dropped to P14?!' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Crossed the line! Cooldown lap vibes while the spreadsheet cooks!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Easy pace back to parc ferme — rivals still fighting for positions!' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Provisional classification pending... stewards are sharpening pencils.' },
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'Tell them to skip the pencils and just hand over the trophy!' },
    ],
  ],
  unplannedPitEntry: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'WAIT—YOU ARE COMING IN?! NOBODY PRESSED BOX! WAKE UP THE TYRE GUYS!' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'JUST CHANGE THEM! I AM ALREADY IN THE PIT LANE!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'Code red! Unannounced pit stop! The slicks are still zipped inside the blankets!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Well unzip them faster! Press B? Too late for regrets!' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Why are you heading for our box?! Half the mechanics are mid-sandwich!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0.85, cueType: 'radio', text: 'Tell them lunch break is over — surprise pit stop!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'IN IN IN — no wait, we did NOT call you! Grab whatever tyres you see!' },
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'question', text: 'Please confirm they are at least Formula 1 tyres!' },
    ],
  ],
  unplannedPitPanic: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'WHERE ARE THE SOFT TYRES?! LUIGI IS STILL HOLDING AN ESPRESSO! +4 SECONDS!' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'PUT DOWN THE ESPRESSO AND PICK UP A WHEEL GUN!!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'STOP RUNNING IN CIRCLES! GRAB THE FRONT-LEFT! NO, THE OTHER LEFT!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Are my mechanics doing interpretive dance around the jack?!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Chaos in the box! Blankets flying! Somebody dropped a socket under the car!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'tired', sweat: 0.85, cueType: 'exclaim', text: 'I have been sitting here long enough to grow a mustache! HURRY UP!' },
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Almost there! Next time press B BEFORE Vale, I am begging you!' },
    ],
  ],
  unplannedPitPassBox: [
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Wave to the crew! Press B before Vale next lap if you want actual tyres.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Lovely drive-through rehearsal. Zero bolts touched, zero problems solved.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Empty pit box admired at 80 km/h. Back on track — remember the BOX button!' },
    ],
  ],
  latePitCall: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'BOX BOX BOX! LAST-SECOND CHANGE OF MIND! TYRES NOW!' },
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'EVERYBODY DROP YOUR TEA! Unplanned scramble — +1.6s delay!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'OH CRAP, HE HIT BOX IN THE CHUTE! Mechanics sprinting with blankets!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0.85, cueType: 'radio', text: 'Call it strategic spontaneity! Keep the wheel guns warm!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Sorry guys! Panic-slammed B! Please have four round things ready!' },
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Working on it! Currently locating the front-right jackman!' },
    ],
  ],
  wingDetached: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'UH — my wing just overtook me in the opposite direction!' },
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'Confirmed zero wing attached! BOX immediately, drive like it is ice!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Wing sheared clean off! Weight reduction: achieved. Grip: deleted.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Is this the ultimate low-drag setup we discussed?!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'That loud bang was expensive, wasn’t it?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0.85, cueType: 'radio', text: 'Half a million pounds just became trackside confetti. Box this lap.' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Marshal just flagged down your wing in sector 2! Limp back to the box!' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Turning the wheel is now purely a philosophical suggestion!' },
    ],
  ],
  bodyworkDestruction: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Sidepod is smoking like a barbecue! My mirrors are full of carbon!' },
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Heavy bodywork destruction! Box for full composite surgery!' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'tired', sweat: 0.85, cueType: 'radio', text: 'The aero department just collectively handed in their notice.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Tell them open-concept sidepods are very modern this season!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Something expensive is rattling inside my cockpit!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'Copy, that is the budget cap crying. Bring it straight to the mechanics.' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Radiator smoke visible on TV feed! Keep revs gentle until pit lane!' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0.85, cueType: 'radio', text: 'Relax, it is just tactical smokescreen defense against P2.' },
    ],
  ],
  manualComplain: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'GP2 engine! GP2! Aargh!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Copy, checking the hamster wheel under the cover.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'My seat is full of water!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Must be the water — let us add that to the words of wisdom.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Blue flags! Are we racing or playing ping-pong?!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Sir, this is Silverstone.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'My drink is not working! Is it connected?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'No, you will not have the drink.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Which button?! There are 47 buttons on this wheel!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, try the round one next to the blinking one.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Tell the team my hair looks incredible inside this helmet.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Focus on Turn 1, please.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Why is the pit wall staring at a whiteboard that says PLAN G?' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Do not ask questions you are not ready to hear.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'No Steward, no! That ruling was so not right!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'It is called a motor race, we went car racing.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'I am pushing the K1 button! Why is nothing magical happening?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Press K1 for vibes, not horsepower. Please leave me alone.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Stop inventing! Stop inventing strategy mid-corner!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'We are not inventing. We are improvising loudly.' },
    ],
  ],
});

export const CORNER_RADIO_SCRIPTS = Object.freeze({
  1: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'exclaim', text: 'Abbey flat in 8th? Tell my mum I loved her.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Simulated flat by a guy drinking cold coffee. Go for it.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Turn 1 Abbey coming up — keep both eyes open this time.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Blinking costs two hundredths, mate.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Did the car just levitate over the Abbey kerb?' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Air traffic control granted you brief clearance.' },
    ],
  ],
  2: [
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Why is Turn 2 called Farm Curve? I see zero cows.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'You keep running wide and we will get a tractor for you.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Smooth steering through Farm, save the front-left for Village.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Front-left asked for a spa day, I told it no.' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'exclaim', text: 'Tailwind just shoved me five metres wider at Farm!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'British weather sends its warmest regards.' },
    ],
  ],
  3: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Someone parked a whole caravan on the Village apex!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'That is a rival car on hard tyres. Go around.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Late on the brakes into Village — sell the dummy!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Invoice sent, divebomb delivered.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'Is Village actually a corner or a sudden lifestyle change?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Ask your brake pedal, it is crying right now.' },
    ],
  ],
  4: [
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0.85, cueType: 'question', text: 'The Loop feels like turning around in a supermarket aisle.' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Clean up in aisle 4 if you lock the rears.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Patience in The Loop, traction is everything onto Aintree.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'I left my patience in hospitality with the croissants!' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Rear axle just tried to overtake the front wing at The Loop.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Team orders apply: front stays ahead of rear.' },
    ],
  ],
  5: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Full gas through Aintree! Straighten the wheel!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Affirmative, Wellington Straight opens up now. Deploy!' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Careful on the Aintree exit kerb — white line police are watching.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'One millimetre on track still counts as a legal citizen.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Does anyone actually remember Turn 5 exists?' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Only the race engineer reading the corner list right now.' },
    ],
  ],
  6: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Brooklands braking zone is basically a bravery exam!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, try not to fail with the wall watching.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Switchback option into Brooklands, watch the inside dive!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Doors bolted shut. Calling the locksmith tomorrow.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Flat-spotted the front-right so hard it speaks morse code!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Copy, it is spelling B-O-X.' },
    ],
  ],
  7: [
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0, cueType: 'question', text: 'How long is Luffield?! I started turning two minutes ago!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Almost done. Put the kettle on at the apex.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Hold the tight line through Luffield, protect the exit.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'I am practically paying rent on this right-hander.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Front tyre just asked me to turn left for once!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Tell it to wait until Village next lap.' },
    ],
  ],
  8: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Woodcote slingshot engaged! Bye-bye grandstands!' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Clean exit! Old pit straight never looked faster.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Easy throttle through Woodcote, the wall sneaks up fast.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Me and that wall are on strictly polite terms.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Wait, do the fans in Woodcote grandstand get windburn from us?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Yes, it is included in the weekend ticket price.' },
    ],
  ],
  9: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Heading into Copse! I am already drafting an email with diagrams!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Tell race control to check their inbox before I brake.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Did NOT lift at Copse! My heart just hit 18,000 RPM!' },
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'That is the fastest rev limiter on the pit wall too.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'question', text: 'Question: did you leave space on the inside of Copse?' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'No comment. Forwarding the PDF attachment now.' },
    ],
  ],
  10: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'My neck just sent a formal resignation letter in Maggotts!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, 5G builds character. Keep it pinned.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Maggotts left-right! Trust the aero and ignore self-preservation!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Wait, which aero?! The 2026 floor is whispering prayers!' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0.85, cueType: 'exclaim', text: 'Throw it left at 290! Oh that felt illegal!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Totally legal, deeply questionable for your chiropractor.' },
    ],
  ],
  11: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Wait, there is a SECOND Maggotts?! Who designed this?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Royal Air Force pilots in 1948. Enjoy the G-force.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Hold the right kerb out of Maggotts two, feed straight into Becketts.' },
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'My eyes are still lagging behind Turn 10!' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Hit that transition smoother than my morning espresso.' },
      { role: 'engineer', mood: 'HYPE', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Telemetry agrees. Very tidy.' },
    ],
  ],
  12: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Becketts snap! Brain left, car right, helmet somewhere behind!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, reconnecting steering logic before Chapel.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Classic Becketts rhythm: left, right, pray, repeat.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'I forgot which step I am on — doing all four at once!' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'This section is why we deal with the strategy wall!' },
      { role: 'engineer', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Flattery logged. Still checking Plan D.' },
    ],
  ],
  13: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Second Becketts is squeezing my eyeballs into my visor!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, good news — the Hangar Straight is coming to rest your soul.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Sacrifice mid-corner speed here, Hangar exit pays triple.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'I already sacrificed my ribs, is that enough?' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Clipped the Becketts apex by a single blade of grass.' },
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Botanical precision! Stewards loved that.' },
    ],
  ],
  14: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Launching out of Chapel! Full battery, maximum vibes!' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Chapel exit mega! Tow engaged down Hangar Straight!' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Watch the Chapel exit kerb, do not invite the grass to the party.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Relax, I only sent a save-the-date.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Why is it called Chapel? Are we supposed to pray on exit?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Strictly recommended on worn soft tyres, yes.' },
    ],
  ],
  15: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Stowe gravel trap is waving at me like an old friend!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Do NOT wave back. Keep it between the kerbs.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Big braking into Stowe — send it around the outside!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Outbraking him by two postcodes right now.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Did someone secretly widen Stowe mid-race?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'No, you just missed the 100-metre board again.' },
    ],
  ],
  16: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Vale chicane! Pit entry bollard nearly kissed my front wing!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Stay on the LEFT of the bollard unless I say BOX!' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Vale right now — BOX? STAY OUT? Checking... stay out!' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Pick ONE syllable before I invent a new pit wall!' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Rotated into Vale cleaner than a figure skater.' },
      { role: 'engineer', mood: 'HYPE', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Judges award 9.8. Mind the Club exit.' },
    ],
  ],
  17: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'If my front-left explodes here I am finishing on THREE wheels!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Proven winning strategy at Club. Sparks look great on TV.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Club right-hander — crowd is roaring, do not bin it!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'I only bin it in private testing, thank you.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'Wait, is that flare smoke from the fans or my brakes?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'If it is orange, it is fans. If it is black, panic.' },
    ],
  ],
  18: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Full power out of Club! Crossing the line like a three-wheel legend!' },
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Keep the wheel straight, Hamilton Straight looks endless today!' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Hold the Club exit kerb, zero wheelspin onto the straight.' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Traction smoother than the post-race champagne.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Almost clipped the pit wall exit showing off for the grandstands!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0.85, cueType: 'radio', text: 'Please keep heroics within budget cap limits.' },
    ],
  ],
  hamilton_straight: [
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Waving at the Wing grandstand at 330 km/h!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Both hands on the wheel please, we paid for that aero.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Hamilton Straight — low drag mode, eyes on the pit wall board!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Why does the board just say SEND IT in glitter pen?' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Flat down the main straight — quick tea break before Abbey.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Biscuits arrive in 4.2 seconds at Turn 1.' },
    ],
  ],
  wellington_straight: [
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0, cueType: 'question', text: 'Wellington Straight is so long my electric battery just sighed.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Harvesting complete. Prepare the Brooklands dive.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Massive slipstream down Wellington — slingshot left or right!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Closing in faster than a Wi-Fi bill.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Fun fact: Wellington boots are definitely not FIA approved.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Noted. Please brake for Brooklands now.' },
    ],
  ],
  hangar_straight: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Hangar Straight at warp speed! Active aero wings flattened!' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Deploy battery, check your slipstream, unleash everything!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'If I keep flat down Hangar Straight, do I take off like a Spitfire?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Only if you forget to brake for Stowe. Do not.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Good time for a quick radio chat — 900 metres of pure straight line.' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Perfect. Disconnect the radio until Stowe.' },
    ],
  ],
});

export const SITUATION_RADIO_SCRIPTS = Object.freeze({
  pit_lane_in: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'SPEED LIMITER ON! 80 KM/H, NOT 80 VIBES!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Relax, I practically parked it on the entry line.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0, cueType: 'question', text: 'Why does pit lane feel like a haunted supermarket car park?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Eyes on the mechanics, do not bowl a strike.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Hit your marks cleanly in the box. Crew is awake. Mostly.' },
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'question', text: 'Define "mostly" right this second!' },
    ],
  ],
  pit_servicing: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'FIRE THE WHEEL GUNS! I AM AGING IN REAL TIME!' },
      { role: 'engineer', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Green zone! Green zone! Press the trigger!' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Quick tea break while the front-left guy finds his socket?' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'NO TEA! JUST BOLTS! FAST!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0.85, cueType: 'question', text: 'Four matching compounds on the car? Confirm visually!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'At least three look definitely round. Standby!' },
    ],
  ],
  pit_lane_out: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'RELEASE RELEASE! Mind the blend line into Abbey!' },
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Fresh tyres smell like pure championship hope!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Whoa — cold slicks out of the pits feel like shopping trolley wheels!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Wait two corners before sending it to the moon.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Clean exit! Traffic behind you is deeply annoyed.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Excellent. Frame that undercut for the museum.' },
    ],
  ],
  pit_requested: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Requesting pit stop! Tell the boys to drop the biscuits!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, tyres out of the blankets. Stay on the right before Vale.' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Box confirmed — wait, you actually picked a strategy before Vale?' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Historic moment. Mark the calendar.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Calling BOX! Please do not leave me on track like an orphan!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Garages open, kettle off, pit wall mildly prepared.' },
    ],
  ],
  mandatory_pit_urgent: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'RED ALERT! ZERO PIT STOPS! BOX OR GET +30 SECONDS!' },
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Okay okay okay! Pressing B with maximum panic!' },
    ],
    [
      { role: 'stewards', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Reminder: we already typed your +30s mandatory pit invoice.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Cancel the invoice! Entering Vale right now!' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Question: do you hate podiums? Because skipping pits destroys podiums.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'fear', sweat: 0.85, cueType: 'question', text: 'I forgot the rule existed! Don’t judge me!' },
    ],
  ],
  leading_clear: [
    [
      { role: 'engineer', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Gap to P2 is comfy. Even the pit wall is relaxing.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Put me on the World Champion hotline, please.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'It is suspiciously quiet out front. Is everyone okay back there?' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'They are all arguing on team radio. Carry on.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Do NOT get bored and start waving at helicopters.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Only waving at the TV camera, boss.' },
    ],
  ],
  leading_pressure: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'focus', sweat: 0.85, cueType: 'exclaim', text: 'P2 right in your mirrors! Defense mode activated!' },
      { role: 'driver', mood: 'HYPE', expression: 'strain', sweat: 0.85, cueType: 'radio', text: 'He can admire my rear diffuser all afternoon.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Tell the guy behind to stop breathing on my rear wing!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, deploying polite elbow placement.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'radio', text: 'Hit your apexes, deploy on Hangar exit, zero mistakes!' },
      { role: 'driver', mood: 'SMUG', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'Keep it quiet on the radio — I know how to hold P1!' },
    ],
  ],
  chasing_leader: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'exclaim', text: 'Leader is right there! Hunt mode engaged!' },
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0.85, cueType: 'radio', text: 'Time to ruin someone’s calm Sunday drive.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'I can literally read P1’s rear tyre sticker!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Copy, send the overtake invoice into Stowe.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'Do NOT lose your head behind P1 — dirty air bites.' },
      { role: 'driver', mood: 'HYPE', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'My head is firmly taped to the headrest, let’s go!' },
    ],
  ],
  podium_battle: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'exclaim', text: 'Smell that? That is authentic Silverstone champagne!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Stay on the road first, spray fizz later.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'Top-three scrap! Keep it clean — stewards are awake!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Define "clean" in a podium fight at 300 km/h.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Not bad for a #2 driver fighting for trophies, eh?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Corporate HR has muted this channel temporarily.' },
    ],
  ],
  midfield_train: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'We are in a six-car commuter train! Where is the ticket inspector?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Next stop: Stowe chaos. Mind the gap.' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Car ahead has DRS from the car ahead of them. Patience!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'exclaim', text: 'This is traffic jam simulator with V6 hybrids!' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Midfield elbow fighting builds spiritual strength.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Also consumes front wings. Be gentle.' },
    ],
  ],
  backmarker: [
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0, cueType: 'question', text: 'Is there a bonus point for enjoying the scenery from the back?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'No, just extra screen time when the leaders lap us.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Running dead last builds humility — I am officially a monk.' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Copy, enlightened monk. Catch the car in front.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Plenty of laps left for a miracle! Keep sending it!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0, cueType: 'question', text: 'Can miracles overtake down the Hangar Straight?' },
    ],
  ],
  recovery_charge: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Mega recovery drive! Slicing through the grid like warm butter!' },
      { role: 'driver', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Qualification was just a prank, obviously.' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0.85, cueType: 'exclaim', text: 'Driver of the Day voting opens when?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Finish first, beg for internet votes second.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Four+ places gained! The overtake counter is sweating.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Still got plenty of elbows left in the tank.' },
    ],
  ],
  ers_empty: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Battery is at 0%! I am racing a giant toaster!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Lift and coast slightly. Plugging in the extension cord now.' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'tired', sweat: 0, cueType: 'question', text: 'We have drained the 2026 pack faster than a phone on 1% brightness.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Should I pedal?! Give me pedals!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0, cueType: 'question', text: 'Where did all my hybrid horsepower go?!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'You pressed boost through every single straight.' },
    ],
  ],
  ers_deploying: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'OVERTAKE MODE! UNLIMITED 2026 ELECTRONS!' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Go go go! The laptop approves of this violence!' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Battery emptying nicely — make this pass stick!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Using every kilowatt my conscience allows.' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'That electric shove just relocated my eyebrows!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Good news, eyebrows are lighter than rear wings.' },
    ],
  ],
  tyres_dead: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'I am driving straight into Narnia on these canvas tyres!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, say hello to the lion and box this lap.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'My slicks just officially evolved into racing skis!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Impressive in July. Press B before Vale.' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Tyre life critical! Question: do you like grip?' },
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0.85, cueType: 'exclaim', text: 'Haven’t met Grip since Lap 2!' },
    ],
  ],
  tyres_cold: [
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Are these tyres frozen straight from a Norwegian glacier?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Warm them up carefully — no weaving into competitors.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0, cueType: 'steam', text: 'Zero temperature! Feels like cornering on marbles!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'One clean lap and they wake up. Stay patient.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Tyres are chilly. Put some heat in the fronts.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Sending aggressive steering wiggles now.' },
    ],
  ],
  heavy_penalties: [
    [
      { role: 'stewards', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Collecting time penalties like limited-edition trading cards, eh?' },
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0.85, cueType: 'question', text: 'Can I trade two +5s for one shiny +30s exemption?' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'At this point my race finishes sometime next Tuesday!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Just drive faster than the math, mate.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Stewards invited you for coffee and a white-line lecture.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Declined. Busy being morally right.' },
    ],
  ],
  stationary_quirk: [
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0, cueType: 'question', text: 'Telemetry shows 0 km/h. Are we admiring the Silverstone flora?' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Taking a quick mindfulness break. Gas pedal next.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Did I stall?! Do 2026 cars even stall?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Negative. Right pedal goes down to go forward.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Lovely parking job. Shall I call the valet?' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'Disconnect the radio and let me pull away!' },
    ],
  ],
  cockpit_absurdity: [
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0, cueType: 'question', text: 'I swear I just heard a seagull laughing inside my airbox.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Ignore the seagull. Its sector times are slower than yours.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0, cueType: 'exclaim', text: 'Disconnect the radio! You guys talk more than my podcast!' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Copy, leaving you in awkward silence for 3 seconds.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Could we swap the drink straw for cold iced matcha?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'No, you will not have the drink. Or the matcha.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Quick poll on the pit wall: who eats pizza with a fork?' },
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Half of Maranello just fainted. Focus on driving!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'Wait — I left the oven on back in Monaco!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Copy, sending the reserve driver with an oven mitt.' },
    ],
  ],
  final_lap_push: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'exclaim', text: 'White flag energy! Final lap — empty every drop of battery!' },
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0.85, cueType: 'exclaim', text: 'Maximum attack! Bring me the checkered flag!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Final lap hands are shaking like a washing machine!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0.85, cueType: 'radio', text: 'Smooth inputs, mate. 5.891 kilometres to glory.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Last lap! No heroics into Vale, please.' },
      { role: 'driver', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Zero guarantees. Pure cinema incoming.' },
    ],
  ],
  damage_crisis: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Car feels bent sideways — steering wheel is 12 degrees crooked!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, tilt your head 12 degrees and box for a fresh nose.' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Carbon confetti everywhere! Limp it carefully to the garage!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0.85, cueType: 'question', text: 'Can the pit crew fix my pride while changing the wing?' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'strain', sweat: 0.85, cueType: 'radio', text: 'Half a front wing, three good tyres, zero excuses!' },
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'radio', text: 'Spirit of Silverstone! Just avoid the gravel this time.' },
    ],
  ],
  slipstream_tow: [
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Monster slipstream! Getting sucked down the straight like a vacuum!' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Pull out at the 100-metre board and wave goodbye!' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Free 20 km/h tow achieved — thank the car ahead politely!' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Sending him a thank-you card from P-ahead.' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Maximum tow! Engine is singing opera at 340 km/h!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Enjoy the draft, remember the brake pedal exists!' },
    ],
  ],
  dirty_air_wake: [
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Zero front grip in this dirty air! Car won’t turn in!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Move slightly offline into clean air or send it on the straight.' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Front tyre temps spiking from turbulent wake! Back off half a car?' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'My foot physically refuses to back off when he is this close!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'tired', sweat: 0, cueType: 'question', text: 'Why does following this guy feel like driving behind a hurricane?' },
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Aerodynamics sends its sincerest apologies.' },
    ],
  ],
});

export const TEAM_RADIO_BONUS = Object.freeze({
  mclaren: [
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Papaya Rules apply. No giggling while overtaking.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Copy, smiling silently at 320 km/h.' },
    ],
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'focus', sweat: 0.85, cueType: 'question', text: 'We would like you to kindly consider maybe letting your teammate past.' },
      { role: 'driver', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Cool. Let me finish winning this corner first.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Bright orange blur coming through! Do not blink!' },
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Copy, Zak is already celebrating with a high-five.' },
    ],
  ],
  mercedes: [
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Forecast says 100% chance of apexes today.' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'And a crisp 0% chance of letting off.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Crikey! I was forecast a podium by the spreadsheet!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Copy, updating the PowerPoint slide right now.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Remember: headphones survive longer when we hit the apex.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Toto’s desk appreciates my clean sector 2.' },
    ],
  ],
  ferrari: [
    [
      { role: 'engineer', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'We are checking. We are ALWAYS checking.' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'Stop checking and tell me when to box!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'My seat feels suspiciously damp — is there a leak?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Must be the water. Adding it to the words of wisdom.' },
    ],
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Press K1 for magic. If unavailable, press Plan Q.' },
      { role: 'driver', mood: 'PANIC', expression: 'tired', sweat: 0.85, cueType: 'exclaim', text: 'Just let me race before we run out of alphabet!' },
    ],
  ],
  redbull: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Simply lovely pace. Keep it out of the gravel.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'No promises. The kerbs owe me money.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Stayed up til 3am sim racing — this track feels tiny.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Copy, please treat real Silverstone nicely.' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'question', text: 'Wait, why are you setting purple sectors while arguing?' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Multitasking is free speed, mate.' },
    ],
  ],
  williams: [
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Smooth Operator singing inside the cockpit.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Mute button considered, vocals respected.' },
    ],
    [
      { role: 'engineer', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'exclaim', text: 'Protect the carbon! We ran out of spare front wings twice!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'I promise to only lightly graze the air molecules!' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Classic Grove blue flying straight past the big spenders!' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'James is nodding intensely with a cup of espresso.' },
    ],
  ],
  astonmartin: [
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Tell everyone El Plan is still loading!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Progress bar stuck at 99% since 2023.' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'exclaim', text: 'GP2 mirrors! Wait, I checked mine — did he check his?!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Mirror usage remains legally optional in this garage.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Nice green machine — try keeping it off the matching green grass.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Camouflage is a valid overtaking tactic.' },
    ],
  ],
  racingbulls: [
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0.85, cueType: 'exclaim', text: 'Impress the big team! Zero blinking, maximum send!' },
      { role: 'driver', mood: 'PANIC', expression: 'strain', sweat: 0.85, cueType: 'steam', text: 'No pressure, just my entire career riding on Turn 9!' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'shock', sweat: 0, cueType: 'question', text: 'How many cans of energy drink count as official fuel?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Strictly zero in the tank, unlimited in the garage.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Tell Faenza our junior car is punching way above its paygrade.' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Copy, HR is hovering over the promotion button.' },
    ],
  ],
  alpine: [
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'tired', sweat: 0, cueType: 'radio', text: 'Update: the 100-race plan just reset to Race 1 again.' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0.85, cueType: 'question', text: 'Sacre bleu, I am going to be racing until 2049!' },
    ],
    [
      { role: 'driver', mood: 'PANIC', expression: 'fear', sweat: 0.85, cueType: 'steam', text: 'That wall gave me a suspicious wink as I drove past!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Maintain polite eye contact, do not hug the barrier.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Engine sounds oddly healthy today! Touch wood!' },
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'exclaim', text: 'Do NOT jinx it out loud on the radio!' },
    ],
  ],
  haas: [
    [
      { role: 'engineer', mood: 'PANIC', expression: 'shock', sweat: 0.85, cueType: 'steam', text: 'Quick reminder: white lines are strictly enforceable!' },
      { role: 'driver', mood: 'CONFUSED', expression: 'strain', sweat: 0, cueType: 'question', text: 'Is +5s a standard feature on this steering wheel?' },
    ],
    [
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Right now we look like rockstars, baby!' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Copy, enjoy it before we accidentally look like clowns.' },
    ],
    [
      { role: 'engineer', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Rookie pace looking suspiciously calm out there.' },
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Just keeping my nose clean and my visor shiny.' },
    ],
  ],
  audi: [
    [
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Vorsprung durch Technik engaged. Execute lap cleanly.' },
      { role: 'driver', mood: 'SMUG', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Four rings, one dream: finally touching that podium.' },
    ],
    [
      { role: 'driver', mood: 'CONFUSED', expression: 'focus', sweat: 0, cueType: 'question', text: 'Why is the engineering manual thicker than the steering column?' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'relief', sweat: 0, cueType: 'radio', text: 'German thoroughness. Check page 412 for overtake tips.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'exclaim', text: 'Efficiency metrics are 102% green! Keep pushing!' },
      { role: 'driver', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Tell Neuburg the coffee machine stays on tonight!' },
    ],
  ],
  cadillac: [
    [
      { role: 'driver', mood: 'SMUG', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Defense minister reporting for duty in P11.' },
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'radio', text: 'Copy, make the car 4 metres wide.' },
    ],
    [
      { role: 'driver', mood: 'SMUG', expression: 'relief', sweat: 0, cueType: 'radio', text: 'Mullet aerodynamics are worth at least two tenths down Hangar.' },
      { role: 'engineer', mood: 'DEADPAN', expression: 'focus', sweat: 0, cueType: 'radio', text: 'Wind tunnel refused to test it, we trust your vibes.' },
    ],
    [
      { role: 'engineer', mood: 'HYPE', expression: 'grin', sweat: 0, cueType: 'exclaim', text: 'Brand new American team rolling out! Freedom pace engaged!' },
      { role: 'driver', mood: 'HYPE', expression: 'keen', sweat: 0, cueType: 'radio', text: 'Traditions respected — sending it with extra horsepower!' },
    ],
  ],
});
