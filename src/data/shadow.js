// Shadow coach routines. A 3D coach performs the motion in a loop and the player shadow-swings along, no ball needed.
// Motion ids are stroke ids or fw_* footwork ids that have a matching strokes/<id>.motion.js file.
// Speeds: 0.25 slow, 0.5 half, 0.75 three quarters, 1 full.

export default [
  // ---- Strokes (same order as strokes/index.js) ----
  {
    id: 'stroke_forehand_topspin', title: 'Topspin forehand', kind: 'stroke',
    summary: 'Rehearse the forehand path from the split to the finish, one checkpoint at a time, with no ball.',
    focus: ['Racket drops loose below the hand', 'Brush up and let the ball turn', 'Finish across, elbow through'],
    sets: [
      { motion: 'forehand_topspin', reps: 6, speed: 0.25, cue: 'Feel the butt cap lead the racket toward the ball.' },
      { motion: 'forehand_topspin', reps: 6, speed: 0.5, cue: 'Feel the palm lead and the brush go up through contact.' },
      { motion: 'forehand_topspin', reps: 5, speed: 0.75, cue: 'Keep the grip loose, firm, then loose again through the swing.' },
      { motion: 'forehand_topspin', reps: 4, speed: 1, cue: 'Point across the body, then let the elbow hug in, staying balanced.' },
    ],
  },
  {
    id: 'stroke_backhand_two_handed', title: 'Two-handed backhand', kind: 'stroke',
    summary: 'Rehearse the two-handed backhand from split to finish, with both hands moving together and no ball.',
    focus: ['Heavy head, soft wrists', 'Left hand leads like a forehand', 'Reach forward, then bring it over'],
    sets: [
      { motion: 'backhand_two_handed', reps: 6, speed: 0.25, cue: 'Keep the head heavy and the wrists soft through the turn.' },
      { motion: 'backhand_two_handed', reps: 6, speed: 0.5, cue: 'Let the left arm lead the swing the way a forehand would.' },
      { motion: 'backhand_two_handed', reps: 5, speed: 0.75, cue: 'Hold the squeeze until just before the strike, not early.' },
      { motion: 'backhand_two_handed', reps: 4, speed: 1, cue: 'Reach forward first, then let the racket come over the shoulder.' },
    ],
  },
  {
    id: 'stroke_backhand_one_handed', title: 'One-handed backhand', kind: 'stroke',
    summary: 'Rehearse the one-handed backhand from the big turn to the rise, keeping the wings open.',
    focus: ['Big turn, drop behind the hip', 'Knuckles lead the swing', 'Wings open at the finish'],
    sets: [
      { motion: 'backhand_one_handed', reps: 6, speed: 0.25, cue: 'Keep the arm soft so it does not straighten too early.' },
      { motion: 'backhand_one_handed', reps: 6, speed: 0.5, cue: 'Lift the swing from the shoulder, knuckles toward the target.' },
      { motion: 'backhand_one_handed', reps: 5, speed: 0.75, cue: 'Show the sky your palm as the racket rises.' },
      { motion: 'backhand_one_handed', reps: 4, speed: 1, cue: 'Spread your wings and keep the belt buckle sideways at the finish.' },
    ],
  },
  {
    id: 'stroke_backhand_slice', title: 'Backhand slice', kind: 'stroke',
    summary: 'Rehearse the slice from the high turn to the wide finish, keeping a long path and a steady head.',
    focus: ['Head up, hands together', 'Unroll the arm, do not chop', 'Long, low path through the ball'],
    sets: [
      { motion: 'backhand_slice', reps: 6, speed: 0.25, cue: 'Keep your head up and both hands on the racket.' },
      { motion: 'backhand_slice', reps: 6, speed: 0.5, cue: 'Unroll the arm, keeping the same wrist before and after.' },
      { motion: 'backhand_slice', reps: 5, speed: 0.75, cue: 'Keep the strings looking up as you go long through the ball.' },
      { motion: 'backhand_slice', reps: 4, speed: 1, cue: 'Split your hands apart at the finish and keep the body firm.' },
    ],
  },
  {
    id: 'stroke_forehand_volley', title: 'Forehand volley', kind: 'stroke',
    summary: 'Rehearse the short forehand volley: set early, push through the ball and hold the finish.',
    focus: ['Racket set up early', 'Push, do not swing', 'Strings point at the target'],
    sets: [
      { motion: 'forehand_volley', reps: 6, speed: 0.25, cue: 'Set the racket once up front and keep it there.' },
      { motion: 'forehand_volley', reps: 6, speed: 0.5, cue: 'Keep the elbow in front of you and the strings on target.' },
      { motion: 'forehand_volley', reps: 5, speed: 0.75, cue: 'Push the ball forward with a short motion, not a swing.' },
      { motion: 'forehand_volley', reps: 4, speed: 1, cue: 'Freeze the finish with the strings showing the target.' },
    ],
  },
  {
    id: 'stroke_backhand_volley', title: 'Backhand volley', kind: 'stroke',
    summary: 'Rehearse the backhand volley, with the left hand setting the racket and a firm punch in front.',
    focus: ['Left hand sets the racket', 'Lock the wrist, punch from the chest', 'Same face from start to finish'],
    sets: [
      { motion: 'backhand_volley', reps: 6, speed: 0.25, cue: 'Let the left hand turn the shoulders and set the racket.' },
      { motion: 'backhand_volley', reps: 6, speed: 0.5, cue: 'Lock the wrist and punch out from the chest.' },
      { motion: 'backhand_volley', reps: 5, speed: 0.75, cue: 'Keep the same racket face from the set to the finish.' },
      { motion: 'backhand_volley', reps: 4, speed: 1, cue: 'Squeeze the ball away and keep your nose over the front knee.' },
    ],
  },
  {
    id: 'stroke_half_volley', title: 'Half volley', kind: 'stroke',
    summary: 'Rehearse the low half volley: a frozen wrist, a bent seat and a firm face on the short hop.',
    focus: ['Frozen wrist, tall face', 'Sit down, do not bow', 'Firm face on the short hop'],
    sets: [
      { motion: 'half_volley', reps: 6, speed: 0.25, cue: 'Freeze the wrist and keep the racket face tall.' },
      { motion: 'half_volley', reps: 6, speed: 0.5, cue: 'Sit down rather than bow, keeping the elbow ahead of the hip.' },
      { motion: 'half_volley', reps: 5, speed: 0.75, cue: 'Hold a firm handshake grip and slide up the ramp.' },
      { motion: 'half_volley', reps: 4, speed: 1, cue: 'Keep the arms wide and the body quiet as you move on.' },
    ],
  },
  {
    id: 'stroke_overhead_smash', title: 'Overhead smash', kind: 'stroke',
    summary: 'Rehearse the overhead from a point and turn to a loose, reaching finish across the body.',
    focus: ['Point, turn, then load under it', 'Reach up, not down', 'Loose arm, like a throw'],
    sets: [
      { motion: 'overhead_smash', reps: 6, speed: 0.25, cue: 'Point at the ball with your left hand until you swing.' },
      { motion: 'overhead_smash', reps: 6, speed: 0.5, cue: 'Scratch your back with the racket edge, elbow high.' },
      { motion: 'overhead_smash', reps: 5, speed: 0.75, cue: 'Reach up to the ball, not down at it, at full extension.' },
      { motion: 'overhead_smash', reps: 4, speed: 1, cue: 'Stay loose like a throw and let the arm turn through.' },
    ],
  },
  {
    id: 'stroke_serve_flat', title: 'Flat serve', kind: 'stroke',
    summary: 'Rehearse the flat serve rhythm: toss, trophy, racket drop and a reach up to a balanced landing.',
    focus: ['Tossing hand stays up', 'Racket scratches down the back', 'Reach up, never slap down'],
    sets: [
      { motion: 'serve_flat', reps: 6, speed: 0.25, cue: 'Keep the tossing hand up and leave it there after the toss.' },
      { motion: 'serve_flat', reps: 6, speed: 0.5, cue: 'Let the racket scratch down your back on its edge.' },
      { motion: 'serve_flat', reps: 5, speed: 0.75, cue: 'Throw the elbow crease toward the target as you drive up.' },
      { motion: 'serve_flat', reps: 4, speed: 1, cue: 'Reach up fully, turn through, and land balanced in the court.' },
    ],
  },
  {
    id: 'stroke_serve_slice', title: 'Slice serve', kind: 'stroke',
    summary: 'Rehearse the slice serve: a toss a little right, an edge down the back and a carve across the ball.',
    focus: ['Toss a little right', 'Edge down the back, loose shoulder', 'Carve the outside of the ball'],
    sets: [
      { motion: 'serve_slice', reps: 6, speed: 0.25, cue: 'Point the toss right of your head, not behind it.' },
      { motion: 'serve_slice', reps: 6, speed: 0.5, cue: 'Keep a loose shoulder while the edge runs down your back.' },
      { motion: 'serve_slice', reps: 5, speed: 0.75, cue: 'Peel the right side of the ball as you swing right.' },
      { motion: 'serve_slice', reps: 4, speed: 1, cue: 'Bring the elbow high, then drop it toward the left pocket.' },
    ],
  },
  {
    id: 'stroke_serve_kick', title: 'Kick serve', kind: 'stroke',
    summary: 'Rehearse the kick serve: a left toss, a deep drop and an upward brush that finishes high to the right.',
    focus: ['Toss left and close', 'Brush up the back, not over', 'Finish high before you come down'],
    sets: [
      { motion: 'serve_kick', reps: 6, speed: 0.25, cue: 'Toss the ball left, where you could almost head it.' },
      { motion: 'serve_kick', reps: 6, speed: 0.5, cue: 'Let the racket hang toward the left pocket on the deep drop.' },
      { motion: 'serve_kick', reps: 5, speed: 0.75, cue: 'Comb up the back of the ball from left to right.' },
      { motion: 'serve_kick', reps: 4, speed: 1, cue: 'Finish up and out to the right, staying sideways a beat longer.' },
    ],
  },
  {
    id: 'stroke_return_of_serve', title: 'Return of serve', kind: 'stroke',
    summary: 'Rehearse a compact return: turn early, keep the backswing short and move forward through the ball.',
    focus: ['Turn, do not take back', 'Soft to wait, firm to meet', 'Land low and go forward'],
    sets: [
      { motion: 'return_of_serve', reps: 6, speed: 0.25, cue: 'Turn the shoulders early and keep the backswing short.' },
      { motion: 'return_of_serve', reps: 6, speed: 0.5, cue: 'Stay soft while you wait, then firm as you meet it.' },
      { motion: 'return_of_serve', reps: 5, speed: 0.75, cue: 'Keep the wrist back, meeting the ball in front of the hip.' },
      { motion: 'return_of_serve', reps: 4, speed: 1, cue: 'Land low, go forward, and split again for the next shot.' },
    ],
  },
  {
    id: 'stroke_approach_shot', title: 'Approach shot', kind: 'stroke',
    summary: 'Rehearse the approach: turn while you run, drive through a deep ball, then keep moving toward the net.',
    focus: ['Turn while you run', 'Through first, over second', 'Keep running after you hit'],
    sets: [
      { motion: 'approach_shot', reps: 5, speed: 0.25, cue: 'Turn the shoulders as you move, not after you arrive.' },
      { motion: 'approach_shot', reps: 5, speed: 0.5, cue: 'Drive through the ball first, then let the body follow.' },
      { motion: 'approach_shot', reps: 4, speed: 0.75, cue: 'Press the ball deep and catch your left side on the finish.' },
      { motion: 'approach_shot', reps: 3, speed: 1, cue: 'Hit and keep going, ready to split before the next ball.' },
    ],
  },
  {
    id: 'stroke_drop_shot', title: 'Drop shot', kind: 'stroke',
    summary: 'Rehearse the drop shot: a full forehand look, a soft hand and a cradle finish.',
    focus: ['Full forehand disguise', 'Freeze the wrist, move the arm', 'Cradle the ball, then follow it in'],
    sets: [
      { motion: 'drop_shot', reps: 6, speed: 0.25, cue: 'Hold the racket like a small bird, palm peeking at the sky.' },
      { motion: 'drop_shot', reps: 6, speed: 0.5, cue: 'Freeze the wrist and move only the arm through the swing.' },
      { motion: 'drop_shot', reps: 5, speed: 0.75, cue: 'Slow down into the contact, catching the ball, not hitting it.' },
      { motion: 'drop_shot', reps: 4, speed: 1, cue: 'Carry it over the net on a tray, then follow it in.' },
    ],
  },
  {
    id: 'stroke_topspin_lob', title: 'Topspin lob', kind: 'stroke',
    summary: 'Rehearse the topspin lob: a deep drop, a brush to the sky and a high finish that buys recovery time.',
    focus: ['Sink and hang, hand up first', 'Brush to the sky', 'Finish high, then recover back'],
    sets: [
      { motion: 'topspin_lob', reps: 6, speed: 0.25, cue: 'Sink low and let the hand go up first.' },
      { motion: 'topspin_lob', reps: 6, speed: 0.5, cue: 'Let the elbow go up as the racket brushes toward the sky.' },
      { motion: 'topspin_lob', reps: 5, speed: 0.75, cue: 'Let the ball go overhead while you push up and stay back.' },
      { motion: 'topspin_lob', reps: 4, speed: 1, cue: 'Finish high with just enough firmness, then recover.' },
    ],
  },

  // ---- Footwork (6 patterns, motion ids fw_*) ----
  {
    id: 'footwork_ready_position', title: 'Wait and watch', kind: 'footwork',
    summary: 'The quiet part of the cycle. A balanced, neutral stance from which either side is one move away.',
    focus: ['Heels light', 'Racket out front', 'Loose hands, quiet head'],
    sets: [
      { motion: 'fw_ready_position', reps: 4, speed: 0.25, cue: 'Bend the knees until weight sits on the balls of your feet.' },
      { motion: 'fw_ready_position', reps: 6, speed: 0.5, cue: 'Keep elbows off the ribs and the left hand at the throat.' },
      { motion: 'fw_ready_position', reps: 6, speed: 1, cue: 'Keep your heels light and bounce ready to move either way.' },
    ],
  },
  {
    id: 'footwork_split_step', title: 'Hop as they hit', kind: 'footwork',
    summary: 'Every ball you receive starts here. A low hop, timed to their swing, puts you on spring-loaded legs just as you learn where the ball is going.',
    focus: ['Hop as they hit', 'Land light on the balls of your feet', 'Far foot pushes'],
    sets: [
      { motion: 'fw_split_step', reps: 4, speed: 0.25, cue: 'Start the small hop as the opponent begins the forward swing.' },
      { motion: 'fw_split_step', reps: 6, speed: 0.5, cue: 'Hop low and be in the air at the moment of contact.' },
      { motion: 'fw_split_step', reps: 6, speed: 1, cue: 'Land wide and soft, then push off the far foot.' },
    ],
  },
  {
    id: 'footwork_unit_turn', title: 'Turn and set', kind: 'footwork',
    summary: 'You have read the side. Turn feet, hips, shoulders and racket together, travel, then plant the leg you will hit from.',
    focus: ['Turn first, run second', 'Both hands on the racket', 'Back shoulder to the fence'],
    sets: [
      { motion: 'fw_unit_turn', reps: 5, speed: 0.25, cue: 'Pivot the near foot so the toes point where you will go.' },
      { motion: 'fw_unit_turn', reps: 6, speed: 0.5, cue: 'Turn hips and shoulders as one piece, both hands on.' },
      { motion: 'fw_unit_turn', reps: 6, speed: 1, cue: 'Turn first, run second, and stay turned while you move.' },
    ],
  },
  {
    id: 'footwork_recovery_steps', title: 'Get back', kind: 'footwork',
    summary: 'The shot is gone and the next one is coming. Stop your momentum, push off and settle where you can cover both of their choices.',
    focus: ['Stop, then go', 'Cross to cover, shuffle to settle', 'Split where you are'],
    sets: [
      { motion: 'fw_recovery_steps', reps: 4, speed: 0.25, cue: 'Brake on the outside leg with the knee bent.' },
      { motion: 'fw_recovery_steps', reps: 6, speed: 0.5, cue: 'Push back off the outside foot as the swing finishes.' },
      { motion: 'fw_recovery_steps', reps: 6, speed: 1, cue: 'Shuffle with your chest to the net, then split where you stand.' },
    ],
  },
  {
    id: 'footwork_approach_and_volley', title: 'Follow a short ball in', kind: 'footwork',
    summary: 'A ball lands short and you take the chance. Hit on the way through, close in, stop as they swing, then volley.',
    focus: ['Through, not to', 'Split before you volley', 'Follow your ball'],
    sets: [
      { motion: 'fw_approach_and_volley', reps: 4, speed: 0.25, cue: 'Keep your body moving forward through the short ball.' },
      { motion: 'fw_approach_and_volley', reps: 5, speed: 0.5, cue: 'Take two small steps after contact, then split on time.' },
      { motion: 'fw_approach_and_volley', reps: 5, speed: 1, cue: 'Split, turn the shoulders, then step across into the volley.' },
    ],
  },
  {
    id: 'footwork_chasing_a_lob', title: 'Go back for a lob', kind: 'footwork',
    summary: 'They put it over your head. Turn side-on first, then decide whether to smash it or run it down.',
    focus: ['Turn, never backpedal', 'Run wide of the ball', 'Buy time with height'],
    sets: [
      { motion: 'fw_chasing_a_lob', reps: 4, speed: 0.25, cue: 'Drop the hitting-side foot back and open the hips.' },
      { motion: 'fw_chasing_a_lob', reps: 5, speed: 0.5, cue: 'Curve around the bounce so the ball ends up at your side.' },
      { motion: 'fw_chasing_a_lob', reps: 5, speed: 1, cue: 'Look over your shoulder at the ball and trust your steps.' },
    ],
  },

  // ---- On court drills (10, shadow versions: no ball, no partner) ----
  {
    id: 'drill_shadow_forehand', title: 'Mirror forehands', kind: 'drill',
    summary: 'Shadow the forehand with no ball, slowly enough to check each position, then at normal speed.',
    focus: ['Left arm across the body', 'Loose wrist, racket below the hand', 'Balanced finish held 3 seconds'],
    sets: [
      { motion: 'forehand_topspin', reps: 5, speed: 0.25, cue: 'Turn as one piece and hold; check the left arm crosses.' },
      { motion: 'forehand_topspin', reps: 5, speed: 0.5, cue: 'Let the racket drop below your hand with a loose wrist.' },
      { motion: 'forehand_topspin', reps: 5, speed: 0.75, cue: 'Swing through the front contact point, then across the body.' },
      { motion: 'forehand_topspin', reps: 5, speed: 1, cue: 'Finish balanced and hold three seconds without moving your feet.' },
    ],
  },
  {
    id: 'drill_shadow_backhand', title: 'Mirror backhands', kind: 'drill',
    summary: 'Shadow the backhand drive and slice with no ball. Use a floor line to mark the target direction.',
    focus: ['Right shoulder toward the ball', 'Drop below contact, drive up', 'Contact in front of the front hip'],
    sets: [
      { motion: 'backhand_two_handed', reps: 6, speed: 0.25, cue: 'Turn until your right shoulder points at the incoming ball.' },
      { motion: 'backhand_two_handed', reps: 6, speed: 0.5, cue: 'Drop the racket below contact height, then drive up and through.' },
      { motion: 'backhand_one_handed', reps: 6, speed: 0.75, cue: 'Sit into the back leg and meet the ball out front.' },
      { motion: 'backhand_slice', reps: 6, speed: 0.75, cue: 'Slice on a high to low path with a firm wrist.' },
      { motion: 'backhand_one_handed', reps: 5, speed: 1, cue: 'Finish with the racket high and the chest still side-on.' },
    ],
  },
  {
    id: 'drill_shadow_serve', title: 'Serve rehearsal', kind: 'drill',
    summary: 'Shadow the serve with no ball in your hand, learning the rhythm and the reach up to contact.',
    focus: ['Trophy position held', 'Racket drops behind the back', 'Land on the front foot and freeze'],
    sets: [
      { motion: 'serve_flat', reps: 8, speed: 0.25, cue: 'Raise both arms together and hold at the trophy position.' },
      { motion: 'serve_flat', reps: 8, speed: 0.5, cue: 'Let the racket drop behind your back with a relaxed elbow.' },
      { motion: 'serve_slice', reps: 6, speed: 0.75, cue: 'Carve across the outside of the ball and finish to the left.' },
      { motion: 'serve_kick', reps: 6, speed: 0.75, cue: 'Brush up the back of the ball, finishing out to the right.' },
      { motion: 'serve_flat', reps: 8, speed: 1, cue: 'Land on the front foot and freeze for two seconds.' },
    ],
  },
  {
    id: 'drill_wall_rally_control', title: 'Steady hitting on the wall', kind: 'drill',
    summary: 'Shadow version with no wall or ball: half-pace swings on each wing, then full pace, splitting between swings.',
    focus: ['Smooth half-pace swings', 'Finish a little above the line', 'Split before each swing'],
    sets: [
      { motion: 'forehand_topspin', reps: 6, speed: 0.5, cue: 'Swing smoothly at half pace, finishing a little above the line.' },
      { motion: 'forehand_topspin', reps: 6, speed: 0.75, cue: 'Split between swings, as you would when the ball hits the wall.' },
      { motion: 'backhand_two_handed', reps: 6, speed: 0.5, cue: 'Switch to the backhand with the same smooth, half-pace swing.' },
      { motion: 'backhand_one_handed', reps: 6, speed: 0.5, cue: 'Try the one-handed version with the same relaxed rhythm.' },
      { motion: 'backhand_two_handed', reps: 5, speed: 1, cue: 'Alternate sides at full pace, splitting before every swing.' },
    ],
  },
  {
    id: 'drill_wall_volleys', title: 'Quick hands at the wall', kind: 'drill',
    summary: 'Shadow volleys with no wall or ball: short, firm punches on each side, alternating with no backswing.',
    focus: ['Set the racket once', 'No backswing past the shoulder', 'Same grip on both sides'],
    sets: [
      { motion: 'forehand_volley', reps: 6, speed: 0.25, cue: 'Set the racket up once and keep it there.' },
      { motion: 'forehand_volley', reps: 6, speed: 0.5, cue: 'Push forward with no backswing past the shoulder.' },
      { motion: 'backhand_volley', reps: 6, speed: 0.5, cue: 'Left hand sets the racket, then punch out in front.' },
      { motion: 'backhand_volley', reps: 6, speed: 0.75, cue: 'Keep the face the same from start to finish.' },
      { motion: 'forehand_volley', reps: 5, speed: 1, cue: 'Alternate forehand and backhand shadow volleys with the same grip.' },
    ],
  },
  {
    id: 'drill_wall_serve_targets', title: 'Box serving on a wall', kind: 'drill',
    summary: 'Shadow the flat, slice and kick serves with no wall, box or balls, keeping an even rhythm throughout.',
    focus: ['Even, easy rhythm', 'Reach up to full extension', 'Land balanced on the front foot'],
    sets: [
      { motion: 'serve_flat', reps: 6, speed: 0.25, cue: 'Keep the rhythm easy and even, as if tossing a ball.' },
      { motion: 'serve_flat', reps: 8, speed: 0.5, cue: 'Drive up to full reach and turn the face through.' },
      { motion: 'serve_slice', reps: 8, speed: 0.75, cue: 'Carve the outside of the ball with a loose shoulder.' },
      { motion: 'serve_kick', reps: 8, speed: 0.75, cue: 'Brush up the back of the ball and finish high.' },
      { motion: 'serve_flat', reps: 6, speed: 1, cue: 'Reach up at full speed and land balanced on the front foot.' },
    ],
  },
  {
    id: 'drill_partner_crosscourt', title: 'Deep diagonals', kind: 'drill',
    summary: 'Shadow the cross-court strokes and recovery with no partner or ball, alternating forehand and backhand.',
    focus: ['Finish toward the far diagonal', 'Recover to the middle', 'Stop, push, then split'],
    sets: [
      { motion: 'forehand_topspin', reps: 6, speed: 0.5, cue: 'Swing the forehand smoothly, finishing toward the far diagonal.' },
      { motion: 'fw_recovery_steps', reps: 4, speed: 0.5, cue: 'Brake on the outside leg, then push back toward the middle.' },
      { motion: 'backhand_two_handed', reps: 6, speed: 0.5, cue: 'Swing the backhand with the same smooth shape, finishing diagonal.' },
      { motion: 'fw_recovery_steps', reps: 4, speed: 0.75, cue: 'Stop, push, then shuffle back to a balanced split.' },
      { motion: 'forehand_topspin', reps: 6, speed: 1, cue: 'Full-speed forehand: finish high and recover to the middle.' },
      { motion: 'backhand_one_handed', reps: 6, speed: 1, cue: 'Full-speed one-handed backhand, then recover to the middle.' },
    ],
  },
  {
    id: 'drill_partner_approach_volley', title: 'Short ball to finish', kind: 'drill',
    summary: 'Shadow the trip from baseline to net, the lob and the smash, with no partner feeding balls.',
    focus: ['Turn while you run', 'Split on time, then volley', 'Point, then reach up to smash'],
    sets: [
      { motion: 'approach_shot', reps: 5, speed: 0.5, cue: 'Turn while you run and drive through the approach ball.' },
      { motion: 'fw_approach_and_volley', reps: 4, speed: 0.5, cue: 'Close in, split on time, then step into the volley.' },
      { motion: 'forehand_volley', reps: 5, speed: 0.75, cue: 'Set early, push the volley forward, and freeze the finish.' },
      { motion: 'backhand_volley', reps: 5, speed: 0.75, cue: 'Left hand sets, then punch out from the chest.' },
      { motion: 'topspin_lob', reps: 4, speed: 0.75, cue: 'Sink low, brush the sky, then stay back to recover.' },
      { motion: 'overhead_smash', reps: 5, speed: 1, cue: 'Point at the ball, then reach up and turn through.' },
    ],
  },
  {
    id: 'drill_plan_first_eight_weeks', title: 'Eight-week starter', kind: 'drill',
    summary: 'Shadow the strokes from the eight-week starter with no ball or partner, building from slow to full speed.',
    focus: ['Turn as one piece', 'Toss a little right', 'Set early, then hold the finish'],
    sets: [
      { motion: 'forehand_topspin', reps: 6, speed: 0.25, cue: 'Turn as one piece, then let the racket drop loose.' },
      { motion: 'backhand_two_handed', reps: 6, speed: 0.25, cue: 'Keep the head heavy and the wrists soft through the swing.' },
      { motion: 'serve_slice', reps: 5, speed: 0.5, cue: 'Toss a little right and let the edge run down your back.' },
      { motion: 'return_of_serve', reps: 5, speed: 0.5, cue: 'Turn early and keep the backswing short and compact.' },
      { motion: 'forehand_volley', reps: 5, speed: 0.75, cue: 'Set the racket up early, then push through and hold.' },
      { motion: 'backhand_volley', reps: 5, speed: 1, cue: 'Punch from the chest with a locked wrist and the same face.' },
    ],
  },
  {
    id: 'drill_plan_60_minute_session', title: 'One-hour hit', kind: 'drill',
    summary: 'Shadow version of the hour with no partner: warm up, groove the strokes, then serve, return and approach.',
    focus: ['Warm up light', 'One focus through every block', 'Finish with a clear note'],
    sets: [
      { motion: 'fw_split_step', reps: 6, speed: 0.25, cue: 'Warm up with small hops, landing light on your feet.' },
      { motion: 'forehand_topspin', reps: 6, speed: 0.5, cue: 'Groove the forehand, checking the brush and the finish.' },
      { motion: 'backhand_two_handed', reps: 6, speed: 0.5, cue: 'Groove the backhand with the left hand leading.' },
      { motion: 'serve_flat', reps: 6, speed: 0.75, cue: 'Keep the trophy position and drive up on the edge.' },
      { motion: 'return_of_serve', reps: 5, speed: 0.75, cue: 'Keep the return compact and move forward after contact.' },
      { motion: 'approach_shot', reps: 5, speed: 1, cue: 'Turn while you run, then drive through and keep moving.' },
    ],
  },
];
