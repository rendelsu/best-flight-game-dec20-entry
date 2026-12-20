// Screenshot scenes behind ?shot=cover|squall|landing|hangar. Each stages a real
// sortie with the real flight model and renderer — same code the player flies —
// frozen at a composed moment: cover (dawn, gold ring and coral strip ahead),
// squall (banked in rain over the sea), landing (golden-hour final approach),
// hangar (the seven-plane board). Deterministic: same shot, same frame.

export const SHOT_PLANS = {
  cover: {
    screen: 'fly', mission: 0, plane: 1, camMode: 'chase',
    // On the run to the last ring with Ashfall's strip beyond it.
    place: 'beforeLastRing', back: 540, altAbove: 18, bank: 0.30, pitch: 0.03,
    throttle: 0.72, gear: false, ringsHit: 4,
  },
  squall: {
    screen: 'fly', mission: 5, plane: 4, camMode: 'chase',
    place: 'beforeRing', ring: 2, back: 540, altAbove: 44, bank: -0.46, pitch: 0.05,
    throttle: 0.85, gear: false, ringsHit: 2,
  },
  landing: {
    screen: 'fly', mission: 3, plane: 5, camMode: 'chase',
    place: 'finalApproach', back: 830, altAbove: 88, bank: 0.06, pitch: -0.07,
    throttle: 0.34, gear: true, flaps: true, ringsHit: 6,
  },
  hangar: {
    screen: 'hangar', mission: 0, plane: 6, camMode: 'chase',
    place: 'scenic', ringsHit: 0,
  },
};

export function shotPlan(name) {
  return SHOT_PLANS[name] || null;
}
