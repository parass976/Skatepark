import { wall } from "./layout.ts";
import * as T from "three";

export default function atmosphere(park: T.Group, shrubs: T.Texture, random: () => number) {
  const hedge = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshStandardMaterial({ map: shrubs, alphaTest: 0.49, side: T.DoubleSide, roughness: 1 }),
    44,
  );
  const transform = new T.Object3D(),
    tint = new T.Color();
  // Two staggered rows beyond each fence give the skyline a near parallax layer.
  for (let i = 0; i < 44; i++) {
    const angle = (Math.floor(i / 11) * Math.PI) / 2,
      row = i % 11,
      near = row < 6;
    const h = near ? 2.6 + random() * 2 : 4.5 + random() * 2.9;
    transform.position
      .set((near ? row - 2.5 : row - 8) * (near ? 13 : 16), h / 2, near ? -wall - 1.6 : -wall - 7)
      .applyAxisAngle(new T.Vector3(0, 1, 0), angle);
    transform.rotation.set(0, angle + random() * 0.22 - 0.11, 0);
    transform.scale.set(near ? 14 : 17, h, 1);
    transform.updateMatrix();
    hedge.setMatrixAt(i, transform.matrix);
    hedge.setColorAt(i, tint.setScalar(near ? 1.03 : 0.78));
  }
  hedge.receiveShadow = true;
  park.add(hedge);
  const blade = new T.BufferGeometry();
  blade.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        0, 0, -0.6, -0.23, 0.06, -0.12, -0.17, 0.03, 0.34, 0, 0.01, 0.5, 0.2, 0.07, 0.25, 0.17,
        0.13, -0.24, 0, 0.15, 0,
      ],
      3,
    ),
  );
  blade.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]);
  blade.computeVertexNormals();
  const leaves = new T.InstancedMesh(
    blade,
    new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 }),
    420,
  );
  leaves.receiveShadow = true;
  park.add(leaves);
  for (let i = 0; i < leaves.count; i++) {
    const angle = random() * 6.28,
      radius = random() ** 2 * 4;
    const x = i % 2 ? 8.6 : -8.6;
    transform.position.set(
      i % 4 < 2 ? x + Math.sin(angle) * radius : random() * 56 - 28,
      0.008,
      i % 4 < 2 ? -16 + Math.cos(angle) * radius : random() * 56 - 28,
    );
    transform.rotation.set(0, angle, 0);
    transform.scale.setScalar(0.073 + random() * 0.108);
    transform.updateMatrix();
    leaves.setMatrixAt(i, transform.matrix);
    leaves.setColorAt(i, tint.setHSL(0.055 + random() * 0.097, 0.49, 0.2 + random() * 0.29));
  }
  const dust = new T.BufferGeometry(),
    coords = new Float32Array(3 * 800);
  for (let i = 0; i < coords.length; i += 3) {
    coords[i] = random() * 60 - 30;
    coords[i + 1] = random() * 6;
    coords[i + 2] = random() * 60 - 30;
  }
  const pos = new T.BufferAttribute(coords, 3).setUsage(T.DynamicDrawUsage);
  dust.setAttribute("position", pos);
  const pollen = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffda99,
      transparent: true,
      opacity: 0.42,
      size: 0.016,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  park.add(pollen);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let time = 0,
    fall = 0;
  return {
    update(dt: number, breeze: number, direction: T.Vector2, wet: boolean, day: number) {
      pollen.visible = !wet && !reduced;
      pollen.material.opacity = 0.12 + day * 0.36;
      if (reduced || !park.visible) return;
      time += dt;
      fall += dt * (0.58 + breeze * 0.24);
      for (let i = 0; i < 30; i++) {
        const a = time * (0.42 + i * 0.004) + i * 33;
        const height = Math.max(0.012, 5.8 - ((fall + i * 3.61) % 7.5));
        transform.position.set(
          Math.sin(i * 45) * 22 + Math.sin(a) + direction.x * breeze * (3 - height),
          height,
          Math.cos(i * 33) * 23 + Math.cos(a) + direction.y * breeze * (3 - height),
        );
        transform.rotation.set(Math.sin(4 * a), a, Math.cos(6 * a) * 0.75);
        transform.scale.setScalar(0.106);
        transform.updateMatrix();
        leaves.setMatrixAt(i, transform.matrix);
      }
      leaves.instanceMatrix.addUpdateRange(0, 30 * 16);
      leaves.instanceMatrix.needsUpdate = true;
      if (!pollen.visible) return;
      for (let i = 0; i < coords.length; i += 3) {
        coords[i] += dt * breeze * 0.32 * direction.x;
        coords[i + 2] += dt * breeze * 0.32 * direction.y;
        if (coords[i] < -30) coords[i] += 60;
        if (coords[i + 2] > 30) coords[i + 2] -= 60;
        if (coords[i + 2] < -30) coords[i + 2] += 60;
        if (coords[i] > 30) coords[i] -= 60;
        coords[i + 1] += dt * 0.19 * Math.sin(i + time * 1.1);
      }
      pos.needsUpdate = true;
    },
    dispose() {
      leaves.dispose();
      hedge.dispose();
      dust.dispose();
      pollen.material.dispose();
    },
  };
}
