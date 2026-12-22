import { MathUtils } from "three";
import type ride from "./ride";

const { smoothstep, damp } = MathUtils;
// Separate the rider's anticipation and follow-through from board physics.
export default function bodyMotion() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let clock = 0,
    idleTime = 0,
    pivotPhase = 0,
    look = 0,
    twist = 0,
    weight = 0,
    idle = 1,
    brake = 0,
    reverse = 0,
    reach = 0,
    wasGrounded = true,
    gesture = "",
    gestureTime = Infinity,
    side = 1,
    balance = 0,
    pivot = 0,
    landing = 0;
  function update(p: ReturnType<typeof ride>["p"], dt: number, drive: number, steer: number) {
    clock += dt;
    const speed = Math.abs(p.speed),
      standing = 1 - smoothstep(speed, 0.05, 1.5);
    const resting = p.grounded && !drive && !steer && !p.pop && !p.rail && speed < 0.12;
    idleTime = resting ? idleTime + dt : 0;
    idle = damp(idle, resting ? 1 : 0, 6, dt);
    const cycle = idleTime % 12;
    const breath = reduced ? 0 : Math.sin(clock * 1.98) + 0.28 * Math.sin(clock * 3.87);
    const shift = reduced
      ? 0
      : idle * (Math.sin(clock * 1.22) * 0.78 + Math.sin(clock * 2.11) * 0.22);
    const glance =
      (smoothstep(cycle, 0.85, 1.65) - smoothstep(cycle, 2.5, 3.3)) * 0.61 -
      (smoothstep(cycle, 7, 7.6) - smoothstep(cycle, 8.4, 9.3)) * 0.46;
    const cap = reduced ? 0 : smoothstep(cycle, 4, 4.64) - smoothstep(cycle, 5.21, 5.95);
    // Changing tricks resets p.time. Pick once at takeoff, not once per trick.
    if (wasGrounded && !p.grounded) {
      const roll = Math.random();
      const choice =
        reduced || !p.trick || p.vy < 4
          ? ""
          : roll < 0.1
            ? "cap"
            : roll < 0.28
              ? "wrist"
              : roll < 0.43
                ? "shirt"
                : roll < 0.56 && (p.trick === "Ollie" || p.trick === "Ramp air")
                  ? "shoe"
                  : "";
      gesture = choice === gesture ? "" : choice;
      gestureTime = p.time;
      side = Math.random() < 0.5 ? -1 : 1;
    } else gestureTime += dt;
    wasGrounded = p.grounded;
    const catchTime = gesture === "cap" ? gestureTime : Infinity;
    const touch = smoothstep(gestureTime, 0.035, 0.28) - smoothstep(gestureTime, 0.34, 0.59);
    const wristTurn = gesture === "wrist" ? touch * Math.sin(gestureTime * 11 - 1.1) : 0;
    const shirt = gesture === "shirt" ? touch : 0;
    const tug = shirt * smoothstep(gestureTime, 0.26, 0.37);
    const shoe = gesture === "shoe" ? touch : 0;
    const catchReach = smoothstep(catchTime, 0.07, 0.36) - smoothstep(catchTime, 0.78, 1.05);
    const capLift = smoothstep(catchTime, 0.045, 0.29) - smoothstep(catchTime, 0.32, 0.69);
    const capSlip = smoothstep(catchTime, 0.08, 0.36) - smoothstep(catchTime, 0.37, 0.64);
    const press = smoothstep(catchTime, 0.59, 0.7) - smoothstep(catchTime, 0.7, 0.81);
    reach = Math.max(catchReach, damp(reach, cap, 14, dt));
    reverse = damp(reverse, smoothstep(-p.speed, 0.08, 1.1), 7, dt);
    brake = damp(brake, p.grounded && drive * p.speed < -0.35 ? 1 : 0, 10, dt);
    // The shoulders and hips catch up after the head leads into a carve.
    look = damp(look, steer * 0.68 + reverse * 0.92 + (!reduced ? glance * idle : 0), 12, dt);
    twist = damp(twist, p.turn * 0.33 + reverse * 0.78 + shift * 0.095, 7, dt);
    weight = damp(weight, p.lean * 0.94 + p.turn * standing * 0.52, 5.8, dt);
    balance = damp(balance, p.rail ? 1 : 0, 10, dt);
    landing = damp(landing, p.impact, p.impact > landing ? 26 : 10, dt);
    const pivoting = standing * Math.abs(p.turn) * (p.grounded && !p.rail && !p.pop ? 1 : 0);
    pivot = damp(pivot, pivoting, 14, dt);
    if (pivot > 0.01) pivotPhase += dt * 10.4;
    else pivotPhase = 0;
    const kick = pivot * (1 - Math.cos(pivotPhase)) * 0.5;
    const beat = p.push ? 1 - p.push / 0.77 : 0;
    // Raise the shoe, plant beside the board, drive it backwards, then recover.
    const stride = (smoothstep(beat, 0, 0.3) - smoothstep(beat, 0.65, 1)) * (1 - brake);
    const plant = (smoothstep(beat, 0.19, 0.36) - smoothstep(beat, 0.55, 0.7)) * stride;
    const sweep = (smoothstep(beat, 0.24, 0.71) - 0.5) * stride;
    return {
      shift,
      breath,
      reach,
      capLift,
      capSlip,
      press,
      side,
      wristTurn,
      shirt,
      tug,
      shoe,
      look,
      twist,
      weight,
      reverse,
      brake,
      balance,
      landing,
      kick,
      pivotYaw: -pivot * p.turn * 0.127 * Math.sin(pivotPhase),
      stride,
      plant,
      sweep,
      nod:
        reach * (0.18 + 0.04 * Math.sin(cycle * 15)) +
        0.035 * breath -
        0.28 * capLift +
        0.075 * press,
      railSway: balance * Math.sin(clock * 5) * 0.14,
    };
  }
  return update;
}
