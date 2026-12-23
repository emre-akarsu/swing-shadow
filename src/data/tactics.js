// Court coordinates follow docs/EXTRAS_SCHEMA.md: metres, net at z = 0, we are +z, they are -z,
// our deuce (forehand) side is x < 0, so their deuce side is x > 0. Both players right-handed.
const you = (x, z, label = 'You') => ({ id: 'A', x, z, team: 'us', label });
const opp = (x, z, label = 'Opponent') => ({ id: 'B', x, z, team: 'them', label });
const shot = (from, to, kind, label) => ({ from, to, kind, label: String(label) });
const zone = (x1, z1, x2, z2, tone, label) => ({ x1, z1, x2, z2, tone, label });

export default [
  {
    id: 'positioning_recovery',
    name: 'Court positioning and recovery',
    category: 'singles',
    summary: 'Recover to the middle of your opponent\'s possible replies, not to the middle of the court.',
    principles: [
      'Picture the widest shot they can hit each way. Stand halfway between those two.',
      'When you hit cross-court, you recover less far. The middle of their options is a step from the centre mark, on the side you just hit from.',
      'Rally from a metre or two behind the baseline, and move in when the ball lands short.',
      'Be balanced when they hit, even if you have not arrived.',
    ],
    when: 'After every groundstroke in a baseline rally.',
    steps: [
      'You hit a forehand cross-court from your deuce corner.',
      'Recover only to just on the forehand side of the centre mark.',
      'Split as they strike, then push off toward whichever side they choose.',
    ],
    diagram: {
      players: [you(-3.6, 12.6), opp(3.2, -12.4)],
      shots: [
        shot([-3.6, 12.4], [3.1, -9.8], 'drive', 1),
        shot([-3.6, 12.6], [-0.8, 12.6], 'move', 2),
      ],
      zones: [zone(-2.0, 12.0, 0.2, 13.4, 'cover', 'Wait here')],
    },
  },
  {
    id: 'cross_court_default',
    name: 'Cross-court first, line when earned',
    category: 'singles',
    summary: 'Cross-court is your safe default. Change to down the line only when the ball and your balance allow it.',
    principles: [
      'Cross-court goes over the lowest part of the net and has the longest court to land in.',
      'It also leaves you less ground to recover.',
      'Go down the line from a ball you can reach comfortably, inside or near the baseline, with your weight set.',
      'Changing direction on a fast, wide or deep ball is where many errors come from. Send it back the way it came.',
    ],
    when: 'Use cross-court in neutral rallies. Go line on a short or slow ball, or when they are camped in the other corner.',
    steps: [
      'Rally cross-court with height and margin.',
      'Wait for a ball that lands around the service line or sits up.',
      'Change down the line, aiming a full metre inside the sideline.',
      'Move toward that side to cover their cross-court reply.',
    ],
    diagram: {
      players: [you(-3.4, 12.4), opp(3.2, -12.4)],
      shots: [
        shot([-3.4, 12.2], [3.0, -9.8], 'drive', 1),
        shot([3.4, -11.8], [-2.6, 7.8], 'drive', 2),
        shot([-2.9, 9.4], [-3.0, -9.8], 'drive', 3),
        shot([-2.9, 9.6], [-1.2, 11.6], 'move', 4),
      ],
      zones: [
        zone(1.6, -11.0, 3.6, -8.4, 'target', 'Default: cross-court'),
        zone(-3.3, -11.0, -1.6, -8.4, 'target', 'Line, on the right ball'),
      ],
    },
  },
  {
    id: 'depth_and_height',
    name: 'Depth and height',
    category: 'singles',
    summary: 'A high, deep ball takes away your opponent\'s time and angle without asking you to hit harder.',
    principles: [
      'In a neutral rally, clear the net by one to two metres and let topspin bring the ball down.',
      'Aim past the service line, ideally two thirds of the way to their baseline or deeper.',
      'When you miss, miss long by a little rather than into the net, then adjust with spin.',
      'Add height when you are off balance. Lower the flight only when you are attacking.',
    ],
    when: 'Neutral rallies, when you need time, or against an opponent who likes to step in.',
    steps: [
      'Brush up on the ball and send it well above the net.',
      'Land it in the deep third of the court.',
      'Use the extra flight time to get back into position.',
    ],
    diagram: {
      players: [you(-1.8, 12.8), opp(1.8, -13.2)],
      shots: [shot([-1.8, 12.6], [1.6, -10.4], 'drive', 1)],
      zones: [
        zone(-4.1, -11.885, 4.1, -8.6, 'target', 'Deep third'),
        zone(-4.1, -6.4, 4.1, -0.5, 'danger', 'Short ball territory'),
      ],
    },
  },
  {
    id: 'attack_short_ball',
    name: 'Attacking the short ball',
    category: 'singles',
    summary: 'When the ball lands short, step in, take it early, hit to the open side and follow it.',
    principles: [
      'Decide early. Half committed is worse than staying back.',
      'Hit to a big target. Placement and depth matter more than pace.',
      'Down the line keeps your path to the net short and straight.',
      'Swing shorter the closer you get.',
    ],
    when: 'The ball lands around or inside your service line and you can reach it in balance.',
    steps: [
      'Move in quickly and set your feet.',
      'Drive down the line into the backhand corner.',
      'Close behind the shot and split as they swing.',
      'Volley into the open court.',
    ],
    diagram: {
      players: [you(-2.0, 11.6), opp(-2.2, -12.4)],
      shots: [
        shot([-2.2, 7.0], [-3.2, -9.8], 'drive', 1),
        shot([-2.0, 7.0], [-1.4, 3.2], 'move', 2),
        shot([-3.4, -11.6], [-0.4, 3.6], 'drive', 3),
        shot([-0.8, 3.2], [2.8, -4.6], 'volley', 4),
      ],
      zones: [zone(-3.9, -11.2, -2.4, -8.4, 'target', 'Approach here'), zone(1.8, -6.0, 3.8, -3.0, 'target', 'Finish here')],
    },
  },
  {
    id: 'serve_plus_one',
    name: 'Serve plus one',
    category: 'serve_return',
    summary: 'Plan your serve and your next shot together, so the serve sets up a forehand into space.',
    principles: [
      'Choose the serve for the reply it tends to bring, not only for an ace.',
      'A wide serve opens the other side. A serve down the middle limits their angle.',
      'Recover quickly and favour your forehand, but do not leave the backhand side bare.',
      'Have one plan for each box before you toss.',
    ],
    when: 'Your own service games, especially on first serves.',
    steps: [
      'Serve wide from the deuce side to pull them off the court.',
      'Expect the return to float back toward the middle.',
      'Hit your forehand into the space on the opposite side.',
    ],
    diagram: {
      players: [you(-0.8, 12.2), opp(4.4, -12.0, 'Returner')],
      shots: [
        shot([-0.8, 12.0], [3.6, -5.4], 'serve', 1),
        shot([4.8, -10.0], [-0.6, 8.8], 'drive', 2),
        shot([-0.9, 10.2], [-3.1, -9.6], 'drive', 3),
      ],
      zones: [zone(2.8, -6.4, 4.1, -4.2, 'target', 'Wide serve'), zone(-3.9, -11.0, -1.8, -8.0, 'target', 'Plus one')],
    },
  },
  {
    id: 'return_positioning',
    name: 'Return positioning',
    category: 'serve_return',
    summary: 'Stand on the line that splits the server\'s angles, and set your depth by how much time you need.',
    principles: [
      'Start in the middle of the widest and the T serve they can hit.',
      'Against a big first serve, step back and shorten the swing.',
      'Against a soft second serve, move inside the baseline and take it early.',
      'Return deep through the middle when in doubt. It gives no angle back.',
    ],
    when: 'Every return. Adjust after you have seen a few serves in each box.',
    steps: [
      'Set up near the deuce singles sideline, around the baseline.',
      'Step forward and split as the server strikes.',
      'Block or drive the return deep through the middle.',
    ],
    diagram: {
      players: [you(-3.7, 12.6, 'You (returner)'), opp(0.8, -12.1, 'Server')],
      shots: [
        shot([0.8, -12.0], [-2.2, 5.2], 'serve', 1),
        shot([-2.9, 11.6], [0.2, -10.2], 'drive', 2),
      ],
      zones: [
        zone(-4.9, 11.2, -2.6, 13.6, 'cover', 'Return position'),
        zone(-1.6, -11.6, 1.6, -8.4, 'target', 'Deep middle'),
      ],
    },
  },
  {
    id: 'play_to_weakness',
    name: 'Playing to a weakness',
    category: 'singles',
    summary: 'Find the shot that breaks down, then make them hit it on your terms.',
    principles: [
      'Test early: give each side a few high, low and deep balls and watch what fails.',
      'Do not feed the weakness every time. Move them away first, then go there.',
      'Note the kind of ball that hurts, not only the side. High to the backhand is different from low to it.',
      'Keep using it while it works. Change only when they solve it.',
    ],
    when: 'From the first games, and again after any change of ends if they adjust.',
    steps: [
      'Stretch them to their forehand side first.',
      'Then send a high, deep ball to the backhand corner.',
      'Step in on the weak reply.',
    ],
    diagram: {
      players: [you(-1.0, 12.4), opp(0.0, -12.4)],
      shots: [
        shot([-1.2, 12.2], [3.3, -9.4], 'drive', 1),
        shot([3.8, -11.6], [-0.6, 8.6], 'drive', 2),
        shot([-0.8, 10.0], [-3.2, -10.6], 'drive', 3),
      ],
      zones: [zone(-4.0, -11.885, -2.0, -9.0, 'target', 'Their weaker backhand')],
    },
  },
  {
    id: 'defending_stretched',
    name: 'Defending when stretched',
    category: 'singles',
    summary: 'Out wide and late, your job is to get one more ball back high and deep and get home.',
    principles: [
      'Height buys recovery time.',
      'Cross-court gives you the most room and the shortest way back.',
      'Shorten the backswing and keep the wrist firm on a reaching ball.',
      'A slice or a lob is a good answer. A full swing for a winner usually is not.',
    ],
    when: 'You are reaching outside the singles line or hitting while still moving away from the court.',
    steps: [
      'Run to the wide ball and brake on the outside leg.',
      'Lift it high and deep cross-court.',
      'Push back toward the middle of their replies and split.',
    ],
    diagram: {
      players: [you(-4.9, 12.6), opp(2.4, -11.6)],
      shots: [
        shot([-4.9, 12.6], [2.6, -10.6], 'lob', 1),
        shot([-4.9, 12.9], [-0.9, 12.8], 'move', 2),
      ],
      zones: [zone(1.2, -11.6, 3.9, -8.8, 'target', 'High and deep'), zone(1.6, 9.0, 4.1, 11.8, 'danger', 'Open court')],
    },
  },
  {
    id: 'doubles_formations_poaching',
    name: 'Doubles: formations and poaching',
    category: 'doubles',
    summary: 'The net player moves across to cut off the return, and the server covers behind.',
    principles: [
      'Standard start: server near the baseline, partner at the net in the other half.',
      'In the I formation the net player crouches near the centre line and breaks one way on a signal.',
      'In the Australian formation the net player starts on the same side as the server, taking away the cross-court return.',
      'Agree the signal before every point. Once you say go, go fully.',
    ],
    when: 'When the returner is grooving cross-court, or on important points to force a decision.',
    steps: [
      'Partner signals a poach behind their back.',
      'Serve down the middle so the return has little angle.',
      'Partner moves across as the returner starts to swing.',
      'You cross behind to cover the half they left.',
      'Partner volleys through the gap between the opponents.',
    ],
    diagram: {
      players: [
        you(-1.8, 12.2, 'You (server)'),
        { id: 'P', x: 2.0, z: 2.8, team: 'us', label: 'Partner' },
        opp(4.2, -12.0, 'Returner'),
        { id: 'C', x: -2.4, z: -4.6, team: 'them', label: 'Their net player' },
      ],
      shots: [
        shot([-1.8, 12.0], [0.5, -5.6], 'serve', 1),
        shot([2.0, 2.8], [-1.2, 2.2], 'move', 2),
        shot([-1.8, 12.0], [2.4, 11.0], 'move', 3),
        shot([1.4, -10.8], [-1.0, 2.6], 'drive', 4),
        shot([-1.2, 2.2], [0.4, -5.2], 'volley', 5),
      ],
      zones: [zone(0.0, -6.4, 1.4, -4.0, 'target', 'Serve down the T')],
    },
  },
  {
    id: 'doubles_up_vs_back',
    name: 'Doubles: both up or one up, one back',
    category: 'doubles',
    summary: 'Two at the net takes time away. One up and one back is safer but leaves a gap between you.',
    principles: [
      'Both up: move together as if tied by a rope, about three metres apart, and expect the lob.',
      'One up, one back: the back player builds the point, the front player hunts loose balls.',
      'The diagonal gap between a net player and a baseliner is the place opponents aim for.',
      'When one is pushed back by a lob, both should adjust. Do not leave one stranded halfway.',
    ],
    when: 'Go both up after a good serve, return or deep ball. Stay one up, one back while your shots are landing short.',
    steps: [
      'Back player hits deep cross-court.',
      'Follow it in and join your partner level at the net.',
      'Cover your half each, with the middle belonging to the player on the forehand or closer to the net, as agreed.',
    ],
    diagram: {
      players: [
        you(-2.8, 12.0),
        { id: 'P', x: 1.8, z: 3.2, team: 'us', label: 'Partner' },
        opp(3.0, -12.2),
        { id: 'C', x: -2.0, z: -3.6, team: 'them', label: 'Their net player' },
      ],
      shots: [
        shot([-2.8, 11.8], [3.0, -10.4], 'drive', 1),
        shot([-2.8, 11.6], [-1.8, 3.4], 'move', 2),
      ],
      zones: [
        zone(-4.6, 2.0, -0.2, 6.0, 'cover', 'Your half'),
        zone(0.2, 2.0, 4.6, 6.0, 'cover', 'Partner\'s half'),
        zone(-3.6, 7.0, 0.6, 9.6, 'danger', 'Gap if you stay back'),
      ],
    },
  },
  {
    id: 'scenario_wide_serve_open_court',
    name: 'Scenario: wide serve, then the open court',
    category: 'scenario',
    summary: 'A four shot pattern from the ad side that drags the returner out and finishes into space.',
    principles: [
      'The wide serve does the moving for you.',
      'Your first groundstroke goes away from where they are, with margin.',
      'Close only when they are stretched.',
    ],
    when: 'Ad side, against a returner who stands close to the singles sideline or reaches on the backhand.',
    steps: [
      'Serve wide from the ad side to their backhand.',
      'They stretch and send a short return cross-court.',
      'Step in and drive to the far corner, away from them.',
      'They scramble and float one back toward the middle.',
      'Volley into the side they have just left.',
    ],
    diagram: {
      players: [you(0.8, 12.2), opp(-4.4, -12.0, 'Returner')],
      shots: [
        shot([0.8, 12.0], [-3.6, -5.4], 'serve', 1),
        shot([-4.8, -9.8], [1.8, 6.4], 'drive', 2),
        shot([2.2, 8.0], [3.2, -9.8], 'drive', 3),
        shot([3.9, -12.0], [0.6, 4.0], 'slice', 4),
        shot([0.8, 3.0], [-3.0, -4.4], 'volley', 5),
      ],
      zones: [zone(-4.1, -6.4, -2.8, -4.2, 'target', 'Wide serve'), zone(2.0, -11.2, 3.8, -8.4, 'target', 'Far corner')],
    },
  },
  {
    id: 'scenario_moonball_to_approach',
    name: 'Scenario: break a high rally and come in',
    category: 'scenario',
    summary: 'Against a patient pusher, use height to push them back, then wait for the short ball and finish at the net.',
    principles: [
      'Do not try to end the point from behind the baseline.',
      'The short ball is your signal, not the shot count.',
      'Expect a lob once you arrive, and close no tighter than halfway to the net.',
    ],
    when: 'Against a steady opponent who sends everything back high and waits for your error.',
    steps: [
      'Forehand high and deep cross-court.',
      'They loop it back, landing near your service line.',
      'Step in and approach down the line to their backhand.',
      'They try to lob you.',
      'Turn sideways, get behind it and smash to the open deuce side.',
    ],
    diagram: {
      players: [you(-3.0, 12.4), opp(3.0, -12.8)],
      shots: [
        shot([-3.0, 12.2], [2.9, -10.8], 'drive', 1),
        shot([3.4, -12.8], [-2.0, 6.8], 'lob', 2),
        shot([-2.3, 8.2], [-3.2, -10.2], 'drive', 3),
        shot([-3.6, -12.2], [-0.8, 7.2], 'lob', 4),
        shot([-0.8, 6.0], [3.2, -5.0], 'volley', 5),
      ],
      zones: [zone(1.6, -11.6, 3.9, -9.0, 'target', 'Push them back'), zone(2.0, -6.4, 4.0, -3.0, 'target', 'Smash here')],
    },
  },
  {
    id: 'scenario_return_and_drop',
    name: 'Scenario: deep return, drop shot, finish',
    category: 'scenario',
    summary: 'Push the server back with the return, then use the space in front of them.',
    principles: [
      'Earn the drop shot with depth first.',
      'Play it from inside your baseline, not from far behind.',
      'Follow it in, because a reached drop shot comes back short.',
    ],
    when: 'On a second serve, against an opponent who stands well behind the baseline after serving.',
    steps: [
      'They hit a second serve into the deuce box.',
      'You return deep to the middle.',
      'They reply short of your baseline from far back.',
      'You play a drop shot to their forehand side.',
      'They run in and can only scoop it up.',
      'You put the volley past them into the far side.',
    ],
    diagram: {
      players: [you(-3.4, 11.8), opp(0.8, -12.2, 'Server')],
      shots: [
        shot([0.8, -12.0], [-1.6, 4.8], 'serve', 1),
        shot([-2.2, 10.4], [0.3, -10.6], 'drive', 2),
        shot([0.4, -12.6], [-1.0, 7.4], 'drive', 3),
        shot([-1.2, 8.8], [2.8, -2.0], 'drop', 4),
        shot([3.1, -2.6], [1.2, 3.4], 'slice', 5),
        shot([1.0, 3.0], [-3.2, -6.0], 'volley', 6),
      ],
      zones: [zone(1.6, -3.2, 3.9, -0.6, 'target', 'Drop shot'), zone(-4.0, -7.4, -2.2, -4.6, 'target', 'Finish')],
    },
  },
];
