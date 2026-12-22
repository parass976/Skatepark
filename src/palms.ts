import * as T from "three";
import type { nepal } from "./weather";

// Both the colour and depth passes use this field, keeping the shadows on the moving leaves.
const windSource = `
attribute vec4 flex;
uniform vec2 flow;
uniform float clockTime, gustPower, speedPower;
vec3 windBend(vec3 p){
  float height=flex.x;
  float tip=flex.y;
  float phase=flex.z;
  vec2 root=modelMatrix[3].xz;
  float wave=clockTime*1.44-dot(root,flow)*.32;
  float gust=pow(.5+.5*sin(wave+.6*sin(wave*.38)),3.);
  float pressure=speedPower+gustPower*gust;
  float bend=(.7+.27*sin(wave*1.74)+.13*cos(wave*2.3))*height*height;
  p.xz+=flow*pressure*.21*bend;
  float flutter=sin(5.2*clockTime+phase-tip*4.6)+.37*sin(10.3*clockTime+phase*1.63+flex.w*2.8);
  p.xz+=flow*tip*tip*pressure*(.24+.12*flutter);
  p.y+=pressure*tip*(.14*flutter+.08*sin(phase+wave));
  return p;
}`;
export default function palms(
  scene: T.Scene,
  frond: T.Texture,
  bark: T.Texture,
  rand: () => number,
) {
  const flow = { value: new T.Vector2(1, 0) },
    clockTime = { value: 0 },
    gustPower = { value: 0 },
    speedPower = { value: 0 };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let target = 0,
    gust = 0,
    angle = 0,
    heading = 0;
  const leafMat = new T.MeshStandardMaterial({
    map: frond,
    alphaTest: 0.42,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.84,
    emissiveMap: frond,
    emissive: 0x2a3216,
  });
  bark.wrapT = T.RepeatWrapping;
  bark.repeat.y = 2.5;
  const trunkMat = new T.MeshStandardMaterial({
    map: bark,
    bumpMap: bark,
    bumpScale: 0.063,
    color: 0xc5ae9c,
    roughness: 1,
  });
  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: frond,
    alphaTest: 0.42,
    side: T.DoubleSide,
  });
  const trunkDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  for (const m of [leafMat, trunkMat, depth, trunkDepth]) {
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { flow, clockTime, gustPower, speedPower });
      shader.vertexShader =
        windSource +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "vec3 transformed = windBend(position);",
        );
    };
  }
  function add(x: number, z: number, h: number) {
    const lean = (rand() - 0.5) * 1.3;
    const trunk = new T.CylinderGeometry(0.12, 0.23, h, 14, 16).translate(0, h / 2, 0);
    const pos = trunk.attributes.position,
      weights = [];
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / h;
      weights.push(t, 0, 0, 0);
      pos.setX(i, pos.getX(i) + lean * t * t);
    }
    trunk.setAttribute("flex", new T.Float32BufferAttribute(weights, 4));
    trunk.computeVertexNormals();
    const stem = new T.Mesh(trunk, trunkMat);
    stem.customDepthMaterial = trunkDepth;
    const vertices: number[] = [],
      uv: number[] = [],
      indices: number[] = [],
      colors: number[] = [],
      flex: number[] = [];
    // A folded blade with an arched spine; older fronds droop below the crown.
    for (let j = 0; j < 22; j++) {
      const a = j * 2.4 + rand() * 0.3,
        dx = Math.cos(a),
        dz = Math.sin(a),
        tier = j / 21;
      const length = (2.25 + rand() * 0.96) * (1 - 0.5 * tier ** 5),
        slope = -1.87 + 3.81 * tier + rand() * 0.32;
      const tint = new T.Color(j < 3 ? 0xcd9b52 : 0xffffff).multiplyScalar(0.72 + rand() * 0.58);
      for (let k = 0; k <= 13; k++)
        for (let side = -1; side <= 1; side++) {
          const i = vertices.length / 3,
            t = k / 13,
            r = t * length,
            w = side * length * 0.24;
          vertices.push(
            lean + dx * r - dz * w,
            h + slope * t + 3.55 * t * (1 - t) - Math.abs(w) * 0.53,
            dz * r + dx * w,
          );
          flex.push(1, t, a, side);
          uv.push((side + 1) / 2, t);
          const shade = 0.45 + 0.65 * t;
          colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
          if (k && side !== -1) indices.push(i - 4, i - 3, i, i - 4, i, i - 1);
        }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("flex", new T.Float32BufferAttribute(flex, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const crown = new T.Mesh(geometry, leafMat);
    crown.customDepthMaterial = depth;
    for (const node of [stem, crown]) {
      node.position.set(x, 0, z);
      node.castShadow = node.receiveShadow = true;
      node.geometry.computeBoundingSphere();
      node.geometry.boundingSphere!.radius += 1.8;
      scene.add(node);
    }
    return lean;
  }
  return {
    add,
    climate(c: ReturnType<typeof nepal>) {
      target = c.wind;
      gust = c.gust;
      heading = c.direction;
    },
    update(dt: number) {
      if (reduced) return 0;
      clockTime.value += dt;
      angle +=
        Math.atan2(Math.sin(heading - angle), Math.cos(heading - angle)) *
        (1 - Math.exp(-dt * 1.5));
      flow.value.set(Math.sin(angle), -Math.cos(angle));
      speedPower.value = T.MathUtils.damp(speedPower.value, target, 2, dt);
      gustPower.value = T.MathUtils.damp(gustPower.value, gust, 2, dt);
      const wave = clockTime.value * 1.44;
      return (
        speedPower.value +
        gustPower.value * (0.5 + 0.5 * Math.sin(wave + 0.6 * Math.sin(wave * 0.38))) ** 3
      );
    },
    direction: flow.value,
    dispose() {
      depth.dispose();
      trunkDepth.dispose();
    },
  };
}
