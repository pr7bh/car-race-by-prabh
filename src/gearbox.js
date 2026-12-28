// Six-speed gearbox shared by the dashboard and the engine sound.

// Top speed of every gear, as a share of the car's top speed. Close together at the top, like in a
// race car, because that is where most of the driving happens.
const GEAR_TOPS = [0.24, 0.42, 0.58, 0.73, 0.87, 1.04];

// Gear for a speed (share of the top speed). Pass the current gear to get the small delay
// that keeps a gearbox from switching back and forth.
export function gearFor(ratio, current = 1) {
  let gear = current;
  while (gear < GEAR_TOPS.length && ratio > GEAR_TOPS[gear - 1]) gear++;
  while (gear > 1 && ratio < GEAR_TOPS[gear - 2] * 0.88) gear--;
  return gear;
}

// Engine speed as a share of the redline
export const revsIn = (gear, ratio) => ratio / GEAR_TOPS[gear - 1];
