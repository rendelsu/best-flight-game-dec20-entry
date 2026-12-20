// The fourteen sorties of the Saltfire mail run. Each names a departure strip, a
// destination strip, a sky, a ring course laid between the islands, a par time and
// the score that earns each medal. Later sorties add crosswind, squalls, dusk
// arrivals, low rings over the surf and strips tucked against the volcanoes.

export const MISSIONS = [
  { id: 1, name: 'First Post', from: 'Brinehaven', to: 'Kelpwick', sky: 'dawn', rings: 4, ringAlt: 150, par: 150, mail: 'Birthday cards for the lighthouse keeper', brief: 'A gentle hop at first light. Thread the rings, land into the breeze.' },
  { id: 2, name: 'Kelpwick Return', from: 'Kelpwick', to: 'Brinehaven', sky: 'morning', rings: 5, ringAlt: 170, par: 165, mail: 'Salted fish invoices, urgent', brief: 'The trade wind is up. Crab into it and mind your drift on final.' },
  { id: 3, name: 'Over the Caldera', from: 'Brinehaven', to: 'Ashfall', sky: 'morning', rings: 6, ringAlt: 320, par: 210, mail: 'Seismograph paper for the ash watch', brief: 'Climb over the great caldera. Thin air, fat thermals, one narrow strip.' },
  { id: 4, name: 'Surf Line', from: 'Kelpwick', to: 'Gullspire', sky: 'golden', rings: 6, ringAlt: 80, par: 180, mail: 'Love letters, slightly damp', brief: 'Low rings along the surf at golden hour. Stay off the water, stay awake.' },
  { id: 5, name: 'The Long Water', from: 'Brinehaven', to: 'Far Lantern', sky: 'morning', rings: 5, ringAlt: 220, par: 300, mail: 'Medicine for the far station', brief: 'The longest over-water leg on the board. Pick a plane with a tank.' },
  { id: 6, name: 'Squall Post', from: 'Gullspire', to: 'Kelpwick', sky: 'squall', rings: 6, ringAlt: 190, par: 200, mail: 'Storm warnings, ironically', brief: 'A squall line sits on the route. Gusts will shove you sideways; answer early.' },
  { id: 7, name: 'Twin Peaks Slalom', from: 'Ashfall', to: 'Gullspire', sky: 'dawn', rings: 8, ringAlt: 260, par: 230, mail: 'Wedding invitations (fragile)', brief: 'Eight rings weaving between the twin peaks. The Kestrel was born for this.' },
  { id: 8, name: 'Dusk Delivery', from: 'Kelpwick', to: 'Ashfall', sky: 'dusk', rings: 6, ringAlt: 240, par: 215, mail: 'Lantern oil and a christening gown', brief: 'Arrive in violet dusk. The strip lights are your only honest friends.' },
  { id: 9, name: 'Ferry Beater', from: 'Brinehaven', to: 'Gullspire', sky: 'morning', rings: 5, ringAlt: 160, par: 140, mail: 'Race results the ferry must not beat', brief: 'Pure pace. Full throttle, tidy turns, and a landing you can brag about.' },
  { id: 10, name: 'Caldera Descent', from: 'Ashfall', to: 'Brinehaven', sky: 'golden', rings: 7, ringAlt: 200, par: 205, mail: 'Volcanic glass samples', brief: 'Spiral down off the ash field through descending rings to the home strip.' },
  { id: 11, name: 'Crosswind Exam', from: 'Gullspire', to: 'Brinehaven', sky: 'squall', rings: 5, ringAlt: 150, par: 195, mail: 'Exam papers for the navigation school', brief: 'A howling crosswind on both strips. Slip her in or go around.' },
  { id: 12, name: 'Night Lantern Run', from: 'Brinehaven', to: 'Far Lantern', sky: 'dusk', rings: 7, ringAlt: 210, par: 320, mail: 'Spare lamp mantles, handle with care', brief: 'Out to the far light and down before full dark. Fuel is a decision here.' },
  { id: 13, name: 'The Postmaster\'s Loop', from: 'Kelpwick', to: 'Kelpwick', sky: 'dawn', rings: 10, ringAlt: 180, par: 260, mail: 'A loop of the whole archipelago', brief: 'Ten rings, every island, home for breakfast. The full Saltfire loop.' },
  { id: 14, name: 'Saltfire Grand Tour', from: 'Brinehaven', to: 'Ashfall', sky: 'squall', rings: 12, ringAlt: 230, par: 360, mail: 'The Golden Stamp itself', brief: 'Twelve rings through a squall to the ash strip. Earn the Golden Stamp.' },
];

export function medalFor(score, mission) {
  const gold = 900 + mission.rings * 160;
  if (score >= gold) return 'GOLD';
  if (score >= gold * 0.72) return 'SILVER';
  if (score >= gold * 0.45) return 'BRONZE';
  return null;
}

export function scoreSortie(result, mission) {
  // Rings carry the score; time, fuel, hull and the landing grade separate good from great.
  let score = result.ringsHit * 160;
  if (result.landed) score += 400;
  score += Math.max(0, Math.round((mission.par - result.seconds) * 2.2));
  score += Math.round(result.fuelLeft * 1.6);
  score += Math.round(Math.max(0, result.hullLeft) * 1.2);
  score += { greaser: 260, firm: 150, rough: 60, crash: 0, none: 0 }[result.landing] || 0;
  if (result.ringsHit === mission.rings) score += 220; // clean sweep of the post rings
  return Math.max(0, score);
}
