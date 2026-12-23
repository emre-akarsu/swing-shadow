// Reference ranges. Everything here comes from Swing Atlas's own stroke models: docs/STROKES.md (the written
// targets) or the same quantity computed on the animated 3D model at contact. They are NOT motion-capture
// statistics of professional players.

export const STROKE_TYPES = {
  forehand: { label: 'Forehand', lab: 'forehand_topspin', contactT: 1.9, loadT: 1.3 },
  backhand: { label: 'Backhand (one hand)', lab: 'backhand_one_handed', contactT: 1.92, loadT: 1.3 },
  backhand2: { label: 'Backhand (two hands)', lab: 'backhand_two_handed', contactT: 1.9, loadT: 1.3 },
  serve: { label: 'Serve', lab: 'serve_flat', contactT: 2.55, loadT: 1.85 },
  overhead: { label: 'Overhead', lab: 'overhead_smash', contactT: 1.95, loadT: 1.3 },
  groundstroke: { label: 'Groundstroke (side unclear)', lab: null, contactT: 0, loadT: 0 },
};

export const METRICS = {
  separation: { label: 'Hip-shoulder separation', unit: '°', digits: 0, scale: 10, priority: 0.85, axis: [0, 70] },
  kneeLoad: { label: 'Knee bend while loading', unit: '°', digits: 0, scale: 14, priority: 0.8, axis: [0, 110] },
  elbow: { label: 'Hitting-arm elbow bend at contact', unit: '°', digits: 0, scale: 18, priority: 0.9, axis: [0, 120] },
  otherElbow: { label: 'Other-arm elbow bend at contact', unit: '°', digits: 0, scale: 20, priority: 0.6, axis: [0, 120] },
  front: { label: 'Hand ahead of hips at contact', unit: ' m', digits: 2, scale: 0.15, priority: 1, axis: [-0.4, 1] },
  contactRel: { label: 'Contact height (0 = hips, 1 = shoulders)', unit: '', digits: 2, scale: 0.25, priority: 0.75, axis: [-0.6, 1.6] },
  contactHeight: { label: 'Hand height at contact ÷ body height', unit: '×', digits: 2, scale: 0.07, priority: 0.9, axis: [0.6, 1.25] },
  lean: { label: 'Trunk lean at contact', unit: '°', digits: 0, scale: 10, priority: 0.5, axis: [0, 50] },
  head: { label: 'Head movement through contact', unit: ' × height', digits: 3, scale: 0.02, priority: 0.7, axis: [0, 0.1] },
  trophyKnee: { label: 'Knee bend at trophy position', unit: '°', digits: 0, scale: 14, priority: 0.95, axis: [0, 110] },
  trophyElbow: { label: 'Elbow height at trophy (0 = shoulder)', unit: ' × height', digits: 2, scale: 0.05, priority: 0.65, axis: [-0.25, 0.2] },
};

const spec = 'Swing Atlas spec';
const model = 'Swing Atlas 3D model';
const guide = 'Swing Atlas guidance';
const r = (lo, hi, src) => ({ lo, hi, src });

export const RANGES = {
  forehand: {
    separation: r(25, 40, spec), kneeLoad: r(55, 70, spec), elbow: r(20, 40, spec), front: r(0.35, 0.6, model),
    contactRel: r(0.3, 0.85, model), lean: r(0, 20, model), head: r(0, 0.03, guide),
  },
  backhand: {
    separation: r(30, 45, model), kneeLoad: r(50, 75, model), elbow: r(0, 15, spec), front: r(0.45, 0.65, spec),
    contactRel: r(0.25, 0.75, model), lean: r(0, 20, model), head: r(0, 0.03, guide),
  },
  backhand2: {
    separation: r(30, 45, model), kneeLoad: r(50, 75, model), elbow: r(10, 25, spec), otherElbow: r(20, 40, spec), front: r(0.25, 0.55, spec),
    contactRel: r(0.05, 0.55, model), lean: r(0, 22, model), head: r(0, 0.03, guide),
  },
  serve: {
    trophyKnee: r(60, 75, spec), trophyElbow: r(-0.08, 0.05, model), elbow: r(0, 12, spec), contactHeight: r(0.98, 1.1, model), lean: r(10, 30, model),
  },
  overhead: { elbow: r(0, 15, spec), contactHeight: r(0.98, 1.1, model), lean: r(0, 25, model), head: r(0, 0.04, guide) },
  groundstroke: {},
};

export const rangeKey = (stroke) => (stroke.type === 'backhand' && stroke.twoHanded ? 'backhand2' : stroke.type);

/** 'good' | 'rough' | 'unreliable' for a metric seen from a camera view. */
export function reliability(metric, view) {
  const depthView = view === 'behind' || view === 'front';
  switch (metric) {
    case 'contactRel': case 'contactHeight': case 'head': case 'trophyElbow': return 'good';
    case 'front': return view === 'side' ? 'good' : view === 'oblique' ? 'rough' : 'unreliable';
    case 'separation': return view === 'side' ? 'unreliable' : 'rough';
    case 'lean': return view === 'side' ? 'good' : 'rough';
    case 'kneeLoad': case 'trophyKnee': return depthView ? 'rough' : 'good';
    case 'elbow': case 'otherElbow': return view === 'side' || view === 'oblique' ? 'good' : 'rough';
    default: return 'rough';
  }
}

export const VIEW_TEXT = {
  side: 'side-on', behind: 'from behind', front: 'from the front', oblique: 'at an angle', unknown: 'at an unknown angle',
};

/** [why it matters, what to do, lab link builder] per metric and direction. */
export const ADVICE = {
  separation: {
    low: ['Without a turn of the shoulders past the hips the trunk cannot stretch and fire, so the arm has to do the work.', 'Turn the shoulders further than the hips early (show your back a little), then start the forward swing from the hips.'],
    high: ['A very large twist is slow to unwind and hard to time.', 'Let the hips turn a little more with the shoulders during the preparation.'],
    glossary: 'hip_shoulder_separation',
  },
  kneeLoad: {
    low: ['Straight legs give no ground force to drive up and through the ball.', 'Sit into the outside leg as you set the racket, then push up as you swing.'],
    high: ['Sinking very low costs balance and time.', 'Keep the load athletic: bend, but stay able to push straight back up.'],
    glossary: 'leg_drive',
  },
  trophyKnee: {
    low: ['The legs start the serve chain. Little bend means little drive into the ball and a lower contact.', 'At the trophy position bend the knees until you feel the thighs load, then drive up before the racket drops fully.'],
    high: ['A very deep bend is hard to reverse in rhythm.', 'Bend a little less and keep the toss and leg drive in one smooth motion.'],
    glossary: 'trophy_position',
  },
  trophyElbow: {
    low: ['A low elbow in the trophy position shortens the racket drop and loads the shoulder badly.', 'Lift the hitting elbow to shoulder height, in line with the shoulders, as the toss arm reaches up.'],
    high: ['An elbow far above the shoulder line restricts the drop.', 'Keep the elbow level with the shoulder line at the trophy position.'],
    glossary: 'trophy_position',
  },
  elbow: {
    low: ['A locked arm at contact loses the double bend that lets the racket accelerate, and is harsher on the elbow.', 'Keep a soft, stable elbow and meet the ball a comfortable arm length away.'],
    high: ['A bent, cramped arm at contact shortens the lever and usually means the ball got too close to you.', 'Set your feet so the ball is further from your body and extend out to it.'],
    lab: true,
  },
  otherElbow: {
    low: ['The top hand drives the two-handed backhand; a locked arm cannot do that.', 'Keep the top elbow softly bent and push through the ball with that hand.'],
    high: ['A very bent top arm crowds the swing.', 'Give yourself more room and extend both hands toward the target.'],
    lab: true,
  },
  front: {
    low: ['A late contact point forces the wrist and arm to rescue the shot and the ball goes off line.', 'Prepare earlier and meet the ball out in front of the leading hip.'],
    high: ['Reaching too far forward leaves you off balance and loses power.', 'Let the ball come a little closer before you hit.'],
    glossary: 'contact_point',
  },
  contactRel: {
    low: ['Contact well below the ideal zone makes you lift the ball and shortens the swing.', 'Get down with the legs so the ball is around the waist, or take it earlier on the rise.'],
    high: ['Shoulder-high balls are weak contact points for most grips.', 'Move back a step or take the ball earlier so you can hit it around the waist.'],
    glossary: 'contact_point',
  },
  contactHeight: {
    low: ['A low serve contact lowers the margin over the net and costs speed.', 'Toss a little higher and reach up with a straight arm while the legs drive.'],
    high: ['Over-reaching can mean the toss is too high and the timing rushed.', 'Meet the toss just below full stretch.'],
    lab: true,
  },
  lean: {
    low: ['An upright trunk on the serve suggests the toss is behind you and weight is not going forward.', 'Toss further into the court and let the body follow it.'],
    high: ['Bending the trunk at contact drops the head and contact point.', 'Stay tall through the hit and bend the legs instead of the back.'],
    glossary: 'weight_transfer',
  },
  head: {
    low: ['', ''],
    high: ['A head that moves at contact pulls the shoulders and racket face off line.', 'Hold your gaze on the contact point until the ball has left the strings, then lift your eyes.'],
    glossary: 'contact_point',
  },
};
