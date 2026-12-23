// Flat first serve, right-hander, continental grip, platform stance, deuce court.
// Side-on stance -> toss and coil -> trophy -> racket drop on edge -> leg drive -> late internal rotation
// and pronation through contact -> pronated finish -> land on the left foot inside the court.
// Note: player x of the centre mark is home.x, so home.x = +0.6 puts the server right of the mark (deuce).

const arm = (flexion, abduction, rotation, horizontal, elbow, supination, wFlex, wDev) => ({
  upper_arm_r: { flexion, abduction, rotation, horizontal },
  forearm_r: { flexion: elbow },
  radius_r: { supination },
  hand_r: { flexion: wFlex, deviation: wDev },
});
const left = (flexion, abduction, rotation, elbow, supination = -90, horizontal = 0) => ({
  upper_arm_l: { flexion, abduction, rotation, horizontal },
  forearm_l: { flexion: elbow },
  radius_l: { supination },
  hand_l: { flexion: 0, deviation: 0 },
});
const trunk = (rotation, flexion, side_bend) => ({ spine: { rotation, flexion, side_bend } });
const scap = (protraction, elevation, upward) => ({ scapula_r: { protraction, elevation, upward } });
const neck = (flexion) => ({ neck: { rotation: 0, flexion, side_bend: 0 } });
const pelvis = (x, y, z, yaw, pitch, roll) => ({ pos: [x, y, z], yaw, pitch, roll });
const foot = (x, z, yaw, heel = 0, lift = 0) => ({ pos: [x, z], yaw, heel, lift });

// platform stance: left foot just behind the baseline toward the right net post, right foot parallel to it
const FL = (heel = 0) => foot(0.02, 0.0, -45, heel);
const FR = (heel = 0) => foot(-0.1, -0.4, -85, heel);

const STANCE = {
  pelvis: pelvis(-0.07, 0.89, -0.22, -70, 6, 0),
  footL: FL(), footR: FR(),
  angles: {
    ...trunk(-8, 10, 0), ...neck(0), ...scap(4, 0, 0),
    ...arm(15, 8, -42, 20, 78, -106, 11, 14),
    ...left(-20, 5, -5, 86, -40),
    scapula_l: { protraction: 0, elevation: 0, upward: 0 },
  },
  gripR: 0.9, gripL: 0.55, leftOnRacket: 0, lookAtBall: 0.7,
};

// Forward swing of the hitting arm, drop to follow-through, every 25-40 ms. Each channel moves one way
// into contact and accelerates, the distal ones (wrist, pronation, internal rotation) latest.
// t, upper arm flex / abd / ext. rotation / horizontal, elbow, supination, wrist flex, wrist deviation
const SWING = [
  [2.37, 125, 32, 85, 15.8, 123.8, -24, -42, 3.1],
  [2.41, 127.1, 32, 84.6, 13.8, 114.6, -24.2, -42, 4.1],
  [2.44, 128.8, 31.9, 82.8, 9.9, 102, -25.4, -41.8, 6],
  [2.47, 130.5, 31.5, 76.6, 2.7, 83.7, -29.9, -41.2, 1.3],
  [2.5, 142, 35, 62, -18, 49, -27, -38, 4],
  [2.525, 153, 37, 20, -33, 18, -63, -24, 16],
  [2.55, 162.6, 35.8, -44, -44, 4.4, -101.7, -6.9, 25],
  [2.575, 158, 24, -72, -37, 5, -138, 7, 24],
  [2.6, 149, 15, -88, -28, 7, -165, 18, 22],
  [2.66, 141, 24, -90, -4, 28, -170, 32, 21],
];
const withSwing = (keys) => {
  for (const [t, ...v] of SWING) {
    let k = keys.find((q) => q.t === t);
    if (!k) keys.push((k = { t }));
    k.angles = { ...k.angles, ...arm(...v) };
  }
  return keys.sort((a, b) => a.t - b.t);
};

export default {
  id: 'serve_flat',
  hand: 'right',
  grip: 'continental',
  twoHanded: false,
  home: { x: 0.6, z: 12.05 },
  duration: 4.4,
  contactTime: 2.55,
  // extra rise of the whole body while airborne, so contact is near full stretch
  jumpBoost: { from: 2.35, to: 2.75, height: 0.12 },
  loop: true,
  retime: { peak: 42 },
  phases: [
    { id: 'stance', t: 0 },
    { id: 'toss', t: 0.6 },
    { id: 'trophy', t: 1.8 },
    { id: 'drop', t: 2.12 },
    { id: 'drive', t: 2.39 },
    { id: 'contact', t: 2.53 },
    { id: 'pronate', t: 2.58 },
    { id: 'land', t: 2.78 },
    { id: 'recover', t: 3.3 },
  ],
  keys: withSwing([
    { t: 0, ...STANCE },
    { t: 0.6, ...STANCE },

    // both hands go down together
    { t: 1.05, pelvis: pelvis(-0.07, 0.9, -0.24, -70, 6, 0), footL: FL(), footR: FR(),
      angles: { ...trunk(-12, 10, 0), ...arm(8, 2, -20, 5, 18, -95, 0, 10), ...left(12, 8, 0, 6, -30) },
      gripL: 0.45, lookAtBall: 0.8 },

    // toss arm lifting straight from the thigh; hitting arm swings back in a relaxed pendulum
    { t: 1.45, pelvis: pelvis(-0.06, 0.85, -0.2, -69, 3, -4),
      angles: { ...trunk(-22, -2, -3), ...arm(-22, 38, 5, -8, 18, -85, -4, 8), ...left(0, 19, -8, 22, -25, -6) },
      lookAtBall: 1 },

    { t: 1.646, pelvis: pelvis(-0.06, 0.835, -0.2, -69, 2, -6),
      angles: { ...trunk(-24, -2, -10), ...left(40, 37, -10, 41, -25, -30), scapula_l: { protraction: 0, elevation: 6, upward: 6 } },
      gripL: 0.4 },

    // RELEASE: near-straight arm in front of the front foot, ball a touch right of the head, at head height
    { t: 1.726, pelvis: pelvis(-0.05, 0.9, -0.091, -58, 1, 1),
      footR: FR(12),
      angles: { ...trunk(-20, 5, -6), ...neck(-12), ...arm(0, 75, 40, -8, 55, -68, -10, 6),
        ...left(92, 33, -10, 21, -25, -30), scapula_l: { protraction: 0, elevation: 22, upward: 22 } },
      gripL: 0.12 },

    // the arm keeps rising to full reach
    { t: 1.796,
      angles: { ...left(161, 15, -10, 2, -25, 30), scapula_l: { protraction: 0, elevation: 22, upward: 22 } },
      gripL: 0.1 },

    // TROPHY: elbow at shoulder height, forearm vertical, tip up, left arm at the ball, hip into the court
    { t: 1.98, pelvis: pelvis(-0.04, 0.765, 0.02, -70, 0, -8), footL: FL(), footR: FR(22),
      angles: { ...trunk(-30, -11, -18), ...neck(-22), ...scap(0, 8, 20),
        ...arm(0, 92, 62, 0, 92, -62, -12, 5), ...left(170, 24, 0, 3, -20), scapula_l: { protraction: 0, elevation: 20, upward: 22 } } },

    { t: 2.14, pelvis: pelvis(-0.045, 0.765, 0.055, -68, 0, -8), footL: FL(8), footR: FR(32),
      angles: { ...trunk(-30, -12, -18),
        ...arm(45, 75, 75, 6, 108, -42, -18, 6), ...left(160, 22, 0, 6, -25) } },

    // RACKET DROP: legs drive up while the racket falls behind the back, on edge, butt cap up
    { t: 2.33, pelvis: pelvis(-0.05, 0.915, 0.12, -56, 2, -3), footL: FL(36), footR: foot(-0.11, -0.34, -83, 56, 0.06),
      angles: { ...trunk(-22, -9, -5), ...scap(0, 12, 22),
        ...arm(123, 32, 85, 16, 126, -24, -42, 3), ...left(100, 20, -10, 40, -60) },
      leftOnRacket: 0 },

    // DRIVE: elbow leads up, edge of the racket first; right shoulder comes up over the left
    { t: 2.43, pelvis: pelvis(-0.065, 0.965, 0.18, -48, 4, 1),
      footL: foot(0.02, 0.07, -45, 55, 0.05), footR: foot(-0.11, -0.18, -80, 58, 0.09),
      angles: { ...trunk(-10, -7, 4), ...scap(2, 20, 28),
        ...left(68, 15, -15, 72, -80), scapula_l: { protraction: 0, elevation: 6, upward: 8 } } },

    { t: 2.49, pelvis: pelvis(-0.075, 1.065, 0.31, -40, 5, 3),
      footL: foot(0.02, 0.2, -42, 55, 0.12), footR: foot(-0.13, 0.04, -70, 58, 0.15),
      angles: { ...trunk(0, -5, 10), ...scap(4, 24, 30),
         } },

    // CONTACT: arm straight, internal rotation and pronation passing through
    { t: 2.55, pelvis: pelvis(-0.08, 1.12, 0.42, -30, 5.4, 2),
      footL: foot(0.02, 0.34, -38, 57, 0.165), footR: foot(-0.15, 0.18, -60, 58, 0.18),
      angles: { ...trunk(10, 1.6, 14), ...neck(-30), ...scap(6, 22.5, 34),
        ...left(35, 5, -25, 105, -90) },
      lookAtBall: 1 },

    // PRONATE: forearm keeps turning, strings face out to the right, elbow stays high
    { t: 2.61, pelvis: pelvis(-0.08, 1.11, 0.51, -20, 8, 4),
      footL: foot(0.025, 0.42, -32, 48, 0.15), footR: foot(-0.17, 0.14, -55, 52, 0.22),
      angles: { ...trunk(16, 8, 18), ...scap(10, 20, 28),
         } },

    { t: 2.66, pelvis: pelvis(-0.07, 1.035, 0.59, -14, 11, 4),
      footL: foot(0.03, 0.52, -28, 25, 0.07), footR: foot(-0.2, 0.1, -50, 45, 0.24),
      angles: { ...trunk(18, 12, 16) },
      lookAtBall: 1 },

    // LAND on the left foot inside the court, right leg kicks back, trunk bent forward
    { t: 2.8, pelvis: pelvis(-0.02, 0.87, 0.64, -8, 14, 3),
      footL: foot(0.04, 0.58, -20), footR: foot(-0.24, 0.16, -30, 45, 0.24),
      angles: { ...trunk(18, 18, 8), ...neck(-24), ...scap(10, 6, 6),
        ...arm(65, 8, -70, 10, 35, -170, 24, 24), ...left(12, 38, -20, 75, -90) },
      leftOnRacket: 0 },

    { t: 3.0, pelvis: pelvis(0.02, 0.84, 0.66, -5, 13, 1),
      footL: foot(0.04, 0.58, -20), footR: foot(-0.27, 0.3, -30, 35, 0.17),
      angles: { ...trunk(20, 19, 5), ...neck(-22), ...scap(12, 0, 0),
        ...arm(42, -6, -45, 28, 55, -165, 20, 14), ...left(0, 40, -10, 70, -90) },
      lookAtBall: 0.8 },

    // gather
    { t: 3.3, pelvis: pelvis(-0.02, 0.87, 0.55, -10, 8, 0),
      footL: foot(0.08, 0.58, -20), footR: foot(-0.3, 0.45, -35, 0, 0),
      angles: { ...trunk(6, 10, 2), ...neck(-10), ...scap(6, 0, 0),
        ...arm(30, -8, -25, 15, 70, -120, 0, 12), ...left(5, 28, -10, 70, -90) },
      lookAtBall: 0.7 },

    // walk back to the stance: left foot first, then the right
    { t: 3.62, footL: foot(0.08, 0.58, -20), footR: foot(-0.3, 0.45, -35) },
    { t: 3.77, pelvis: pelvis(-0.1, 0.88, 0.36, -35, 8, 0), footL: foot(0.06, 0.29, -32, 0, 0.07) },
    { t: 3.92, pelvis: pelvis(-0.1, 0.86, 0.19, -45, 7, 0), footL: FL(), footR: foot(-0.3, 0.45, -35) },
    { t: 4.08, pelvis: pelvis(-0.1, 0.89, -0.08, -55, 6, 0), footR: foot(-0.22, 0.02, -60, 0, 0.08) },
    { t: 4.25, footL: FL(), footR: FR() },
    { t: 4.4, ...STANCE },
  ]),
  ball: {
    kind: 'toss',
    incoming: { release: 1.726 },
    outgoing: { target: [0.75, 17.9], flight: 0.38, spin: { top: 1.5 } },
  },
};
