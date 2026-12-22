export const wall = 35;
export const mapScale = 44 / wall;
// Cross sections run along local Z. The mesh and the board sample the same vertices.
type Profile = [number, number][];
export const bowl = {
  x: -24,
  z: 5,
  profile: [
    [0, 0.04],
    [1.8, 0.04],
    [2.4, 0.09],
    [3, 0.24],
    [3.5, 0.5],
    [3.9, 0.88],
    [4.2, 1.31],
    [4.4, 1.8],
    [5.15, 1.8],
    [7.55, 0],
  ] as Profile,
};
const table: Profile = [
  [-4, 0],
  [-1.35, 1.12],
  [1.35, 1.12],
  [4, 0],
];
const spine: Profile = [
  [-3.6, 0],
  [-2.5, 0.14],
  [-1.6, 0.48],
  [-0.82, 1],
  [-0.23, 1.74],
  [0.23, 1.74],
  [0.82, 1],
  [1.6, 0.48],
  [2.5, 0.14],
  [3.6, 0],
];
const quarter: Profile = [
  [-3.3, 2.65],
  [-1.9, 2.65],
  [-1.75, 1.99],
  [-1.4, 1.31],
  [-0.92, 0.8],
  [-0.15, 0.36],
  [0.8, 0.1],
  [2, 0],
];
const ledge: Profile = [
  [-3, 0.47],
  [3, 0.47],
];
export const banks = [
  { x: 0, z: -12, w: 4.5, shape: table },
  { x: 0, z: -27, w: 16, shape: quarter },
  { x: 24, z: 5, w: 5.5, shape: table },
  { x: 19.6, z: 5, w: 1.25, shape: ledge },
  { x: 27.7, z: 5, w: 1.25, shape: ledge },
  { x: -27, z: -11, w: 6, shape: spine },
  { x: 27, z: -11, w: 6, shape: spine },
  { x: 27, z: -26, w: 8, shape: quarter },
  { x: -27, z: -26, w: 8, shape: quarter },
  { x: 16, z: 25, w: 7, shape: spine },
  { x: -16, z: 25, w: 7, shape: table },
];
function sample(profile: Profile, v: number) {
  for (let i = 1; i < profile.length; i++) {
    const [b, h] = profile[i];
    if (v <= b + 0.000001) {
      const [a, k] = profile[i - 1];
      return k + ((h - k) * (v - a)) / (b - a);
    }
  }
  return 0;
}
export function featureHeight(x: number, z: number) {
  if (Math.abs(x - bowl.x) < 7.55 && Math.abs(z - bowl.z) < 7.55)
    return sample(bowl.profile, Math.hypot(x - bowl.x, z - bowl.z));
  for (const bank of banks) {
    if (Math.abs(x - bank.x) > bank.w * 0.5) continue;
    const v = z - bank.z;
    if (v >= bank.shape[0][0] - 0.000001 && v <= bank.shape[bank.shape.length - 1][0] + 0.000001)
      return sample(bank.shape, v);
  }
  return 0;
}
