import { wall } from "./layout.ts";
export type Obstacle = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rail?: boolean;
  lean?: number;
  topRadius?: number;
};
const rewards: Record<string, number> = {
  Kickflip: 250,
  "Shove-it": 200,
  Heelflip: 300,
  "Tre flip": 450,
  "360 spin": 350,
};
const clamp = (x: number, max: number) => Math.max(-max, Math.min(max, x));
export default function ride(
  terrain: (x: number, z: number) => number,
  obstacles: Obstacle[],
  notify: (text: string, points: number) => void,
  touchdown?: (x: number, y: number, z: number, yaw: number, speed: number, force: number) => void,
) {
  const initial = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    vy: 0,
    grounded: true,
    rail: 0,
    lean: 0,
    pitch: 0,
    roll: 0,
    impact: 0,
    pop: 0,
    trick: "",
    time: 0,
    push: 0,
    turn: 0,
  };
  const p = { ...initial };
  let pending = "",
    vx = 0,
    vz = 0,
    grind = 0,
    buffer = 0;
  function reset() {
    Object.assign(p, initial);
    pending = "";
    vx = vz = grind = buffer = 0;
  }
  function jump(name: string) {
    if (p.grounded && !pending) {
      pending = name;
      p.pop = 0.115;
    } else if (
      !p.grounded &&
      name !== "Ollie" &&
      (p.trick === "Ollie" || p.trick === "Ramp air") &&
      p.time < 0.17
    ) {
      p.trick = name;
      p.time = 0;
    }
  }
  function deflect(nx: number, nz: number) {
    const inward = vx * nx + vz * nz;
    if (inward >= 0) return;
    // Remove only motion into the surface. Glancing contacts keep their tangent.
    vx -= nx * inward * 1.18;
    vz -= nz * inward * 1.18;
    if (inward < -2) {
      notify("Impact", 0);
      p.impact = 0.9;
      p.trick = "";
      p.push = 0;
    }
    p.speed = -vx * Math.sin(p.yaw) - vz * Math.cos(p.yaw);
  }
  function step(dt: number, drive: number, steer: number) {
    const speed = Math.abs(p.speed);
    p.turn += (steer - p.turn) * dt * 10;
    p.lean += (p.turn * Math.min(1, speed / 3) - p.lean) * dt * 9;
    p.impact = Math.max(0, p.impact - dt * 3.6);
    if (!p.rail) p.yaw += p.turn * dt * (p.grounded ? 2.9 - speed * 0.12 : 0.65);
    const ax = -Math.sin(p.yaw),
      az = -Math.cos(p.yaw);
    // A short probe distinguishes steep transitions from vertical walls.
    const slope = (dx: number, dz: number) => {
      const span = 0.035;
      const center = terrain(p.x, p.z),
        ahead = terrain(p.x + dx * span, p.z + dz * span) - center,
        behind = center - terrain(p.x - dx * span, p.z - dz * span);
      if (Math.abs(ahead) > 0.17) return Math.abs(behind) > 0.17 ? 0 : behind / span;
      if (Math.abs(behind) > 0.17) return ahead / span;
      return (ahead + behind) / (2 * span);
    };
    const grade = p.rail ? 0 : slope(ax, az);
    if (p.grounded) {
      const brake = p.speed * drive < 0;
      if (!p.rail) {
        p.speed += dt * (drive * (brake ? 15 : 6.3) - (10 * grade) / (1 + grade * grade));
        p.speed = clamp(p.speed, drive < 0 && !brake ? 5 : 10);
      }
      p.speed -= clamp(p.speed, dt * (0.49 + speed * 0.08));
      if (drive && !brake && speed < (drive > 0 ? 8 : 4) && !p.rail && p.push === 0) p.push = 0.77;
      const forward = p.speed / Math.hypot(1, grade);
      vx = ax * forward;
      vz = az * forward;
      p.vy = grade * forward;
      if (pending) {
        p.push = 0;
        p.pop -= dt;
        if (p.pop <= 0) {
          p.pop = 0;
          p.trick = pending;
          pending = "";
          p.grounded = false;
          p.rail = 0;
          p.time = 0;
          p.vy = 6.75 + Math.min(1.1, Math.abs(p.speed) * 0.15) + Math.max(-0.8, p.vy * 0.7);
        }
      }
    } else {
      // Allow small corrections in the air without resetting takeoff momentum.
      const turn = p.turn * dt * 0.65;
      const oldX = vx;
      vx = vx * Math.cos(turn) + vz * Math.sin(turn);
      vz = vz * Math.cos(turn) - oldX * Math.sin(turn);
      const push = drive * dt * 2 * Math.max(0, 1 - Math.hypot(vx, vz) / 5);
      vx += ax * push;
      vz += az * push;
    }
    p.push = Math.max(0, p.push - dt);
    const previousY = p.y;
    const inFlight = !p.grounded;
    if (!p.grounded) {
      p.time += dt;
      p.vy -= 19 * dt;
      p.y += p.vy * dt;
    }
    const limit = wall - 0.45;
    let nx = clamp(p.x + vx * dt, limit),
      nz = clamp(p.z + vz * dt, limit);
    if (Math.abs(nx) === limit) deflect(-Math.sign(nx), 0);
    if (Math.abs(nz) === limit) deflect(0, -Math.sign(nz));
    const base = terrain(nx, nz);
    // Test the rise of the surface, not the distance fallen through it this step.
    // Even the steepest quarter pipe (4.4:1) is a landing, not a vertical face.
    const rise = base - terrain(p.x, p.z);
    const verticalFace =
      rise > 0.155 && (!inFlight || rise > 4.41 * Math.hypot(nx - p.x, nz - p.z));
    if (verticalFace && base > Math.max(previousY, p.y) + 0.02) {
      const blockX = terrain(nx, p.z) > previousY + 0.02;
      const blockZ = terrain(p.x, nz) > previousY + 0.02;
      if (blockX || !blockZ) {
        deflect(-Math.sign(nx - p.x), 0);
        nx = p.x;
      }
      if (blockZ) {
        deflect(0, -Math.sign(nz - p.z));
        nz = p.z;
      }
    }
    let floor = terrain(nx, nz),
      rail = 0;
    for (const o of obstacles) {
      if (p.y > o.h || Math.abs(nz - o.z) > o.d / 2 + 0.16) continue;
      const t = Math.max(0, p.y / o.h);
      const dx = nx - o.x - (o.lean ?? 0) * t * t;
      const dz = o.rail ? Math.max(0, Math.abs(nz - o.z) - o.d / 2) : Math.abs(nz - o.z);
      const radius = o.w / 2 + ((o.topRadius ?? o.w / 2) - o.w / 2) * t + (o.rail ? 0.1 : 0.14);
      if (dx * dx + dz * dz > radius * radius) continue;
      if (previousY >= o.h - 0.01 && p.vy <= 0) {
        floor = Math.max(floor, o.h);
        if (o.rail && Math.abs(ax) < 0.43) rail = o.x;
      } else if (p.y < o.h - 0.01) {
        const distance = Math.hypot(dx, dz);
        const normalX = distance ? dx / distance : 1;
        const normalZ = distance ? (Math.sign(nz - o.z) * dz) / distance : 0;
        deflect(normalX, normalZ);
        nx += normalX * (radius - distance + 0.001);
        nz += normalZ * (radius - distance + 0.001);
        floor = terrain(nx, nz);
      }
    }
    // Carry the approach tangent over a crest, even if this step crosses onto a flat deck.
    if (p.grounded && !rail && p.vy > 0 && terrain(nx + vx * dt, nz + vz * dt) <= floor) {
      const rise = p.y - terrain(p.x - vx * dt, p.z - vz * dt);
      if (rise > 0 && rise < 0.156) {
        const up = Math.max(p.vy, rise / dt);
        const scale = Math.abs(p.speed) / Math.hypot(vx, up, vz);
        vx *= scale;
        vz *= scale;
        p.vy = up * scale;
      }
      if (p.vy > 2.8) p.y = Math.max(p.y, floor);
    }
    p.x = nx;
    p.z = nz;
    if (p.grounded && (floor < p.y - 0.155 || (p.vy > 2.8 && floor <= p.y))) {
      p.grounded = false;
      p.time = 0;
      p.trick = p.vy > 2.8 ? "Ramp air" : "";
      p.push = 0;
      pending = "";
      p.pop = 0;
    }
    if (p.grounded || (inFlight && p.y <= floor && (p.vy <= 0 || rise > 0))) {
      if (!p.grounded) {
        if (!rail && p.vy < -1.5 && floor === terrain(nx, nz))
          touchdown?.(nx, floor, nz, p.yaw, p.speed, Math.min(1, -p.vy / 10));
        p.impact = Math.min(1, Math.abs(p.vy) / 8);
        if (p.trick) {
          const bonus = rewards[p.trick] ?? 100;
          notify(p.trick, bonus);
        }
        p.trick = "";
        p.time = 0;
      }
      p.grounded = true;
      p.y = floor;
      p.vy = 0;
      if (rail) {
        p.x = rail;
        p.yaw = Math.round(p.yaw / Math.PI) * Math.PI;
        grind += Math.abs(vz) * dt;
        if (grind >= 0.75) {
          notify("50-50 grind", 50);
          grind -= 0.75;
        }
      } else grind = 0;
    } else rail = 0;
    p.rail = rail;
    p.pitch += ((p.grounded ? Math.atan(grade) : clamp(p.vy * 0.04, 0.42)) - p.pitch) * dt * 16;
    p.roll += ((p.grounded && !rail ? Math.atan(slope(-az, ax)) : 0) - p.roll) * dt * 16;
  }
  function update(dt: number, drive: number, steer: number) {
    buffer += Math.min(0.1, dt);
    while (buffer >= 1 / 120) {
      step(1 / 120, drive, steer);
      buffer -= 1 / 120;
    }
  }
  return { p, reset, update, jump };
}
