import { banks, bowl, featureHeight, mapScale, wall } from "./layout.ts";
import palms from "./palms";
import atmosphere from "./atmosphere";
import bodyMotion from "./bodyMotion";
import launch from "./launch";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { nepal } from "./weather";
import ride, { type Obstacle } from "./ride";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const ink = 0x202030,
  yellow = 0xffbb09,
  red = 0xff503c,
  white = 0xfff9e9,
  blue = 0x37c5ca;
const pi = Math.PI;
export default function park(
  canvas: HTMLCanvasElement,
  world: HTMLDivElement,
  dot: HTMLElement,
  stops: { x: number; z: number }[],
  show: (i: number) => void,
  points: (n: number) => void,
  message: (s: string) => void,
  onReady: () => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1, 0.05, 150);
  scene.fog = new T.FogExp2(0xffc9a7, 0.014);
  scene.background = new T.Color(0x80b4e6);
  const sky = new T.HemisphereLight(0xc7d6ff, 0xf9ae94, 1.38),
    sun = new T.DirectionalLight(0xffd09b, 4.2);
  const solarDirection = new T.Vector3();
  const fill = new T.DirectionalLight(0xffd7ba, 0.52);
  fill.position.set(6, 4, 9);
  scene.add(fill);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -50,
    right: 50,
    top: 50,
    bottom: -50,
    near: 0.1,
    far: 120,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.00013;
  sun.shadow.radius = 2.3;
  scene.add(sky, sun);
  function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  type Color = number | T.Material;
  const materials = new Map<number, T.Material>();
  function mesh(g: T.Object3D, geo: T.BufferGeometry, c: Color, x: number, y: number, z: number) {
    if (typeof c === "number") {
      if (!materials.has(c))
        materials.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.92 }));
      c = materials.get(c)!;
    }
    const m = new T.Mesh(geo, c);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  }
  function box(
    g: T.Object3D,
    c: Color,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) {
    return mesh(
      g,
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
    );
  }
  function ball(
    g: T.Object3D,
    c: Color,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const m = mesh(g, new T.SphereGeometry(1, 16, 12), c, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function rod(g: T.Object3D, c: Color, a: number[], b: number[], r: number, r2 = r) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      mid = start.clone().lerp(end, 0.5);
    const m = mesh(
      g,
      new T.CylinderGeometry(r2, r, start.distanceTo(end), 10),
      c,
      mid.x,
      mid.y,
      mid.z,
    );
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize());
    return m;
  }
  function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const el = document.createElement("canvas");
    el.width = w;
    el.height = h;
    draw(el.getContext("2d")!);
    const tex = new T.CanvasTexture(el);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const manager = new T.LoadingManager();
  const loader = new T.TextureLoader(manager);
  function texture(name: string) {
    const tex = loader.load(`./${name}.webp`);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  const valley = texture("valley");
  valley.wrapS = T.MirroredRepeatWrapping;
  valley.repeat.x = -4;
  valley.offset.x = 2.5;
  const horizon = new T.Mesh(
    new T.CylinderGeometry(85, 85, 68, 128, 1, true),
    new T.MeshBasicMaterial({ map: valley, side: T.BackSide, fog: false, depthWrite: false }),
  );
  horizon.renderOrder = -10;
  scene.add(horizon);
  const ground = texture("concrete");
  ground.wrapS = ground.wrapT = T.RepeatWrapping;
  ground.repeat.set(14, 14);
  ground.offset.set(0.45, 0.35);
  // Static ambient shadows anchor fixtures independently of the directional sun.
  const occlusion = paint(1536, 1536, (c) => {
    c.fillStyle = "white";
    c.fillRect(0, 0, 1536, 1536);
    c.translate(768, 768);
    c.scale(19.2, 19.2);
    function shade(x: number, z: number, w: number, d: number) {
      for (let i = 0; i < 12; i++) {
        const spread = i * 0.055;
        c.fillStyle = `rgba(0,0,0,${0.106 - i * 0.008})`;
        c.fillRect(x - w / 2 - spread, z - d / 2 - spread, w + 2 * spread, d + 2 * spread);
      }
    }
    for (const bank of banks) {
      const a = bank.shape[0][0],
        b = bank.shape[bank.shape.length - 1][0];
      shade(bank.x, bank.z + (a + b) / 2, bank.w, b - a);
    }
    for (const s of [-1, 1]) {
      shade(s * 5, -11.45, 4, 5.3);
      shade(s * 6.5, -3, 4.9, 6);
      shade(s * 19, -13, 7, 14);
      shade(s * 12, 13, 8, 12);
      shade(s * wall, 0, 0.6, wall * 2);
      shade(0, s * wall, wall * 2, 0.6);
      for (const z of [-2.25, 0, 2.25]) shade(s * 2.75, z - 5, 0.12, 0.16);
      for (const z of [-8, -12, 7, 10]) shade(s * (z > 0 ? 4 : 2.3), z, 0.54, 0.54);
    }
    shade(0, 23, 14, 5);
  });
  occlusion.colorSpace = T.NoColorSpace;
  const pavement = new T.MeshStandardMaterial({
    map: ground,
    bumpMap: ground,
    bumpScale: 0.018,
    roughness: 0.67,
    roughnessMap: ground,
    aoMap: occlusion,
  });
  const floorMesh = mesh(scene, new T.PlaneGeometry(80, 80), pavement, 0, 0, 0);
  floorMesh.rotation.x = -pi / 2;
  floorMesh.castShadow = false;
  const steel = new T.MeshStandardMaterial({ color: 0x77767b, metalness: 0.56, roughness: 0.32 });
  const stone = texture("concrete");
  stone.wrapS = stone.wrapT = T.RepeatWrapping;
  stone.repeat.set(0.3, 0.3);
  const cement = new T.MeshStandardMaterial({
    map: stone,
    color: 0xd8d3d6,
    bumpMap: stone,
    bumpScale: 0.017,
    roughness: 0.84,
  });
  const mural = texture("mural"),
    muralRed = texture("mural-red");
  function decal(
    g: T.Object3D,
    texture: T.Texture,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ) {
    const m = mesh(
      g,
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: texture, transparent: true }),
      x,
      y,
      z,
    );
    m.castShadow = false;
    return m as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  }
  const halo = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fffccaee");
    g.addColorStop(0.13, "#ffca6990");
    g.addColorStop(0.44, "#ff8c412b");
    g.addColorStop(1, "#ff632500");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const glow = new T.SpriteMaterial({
    map: halo,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  function light(parent: T.Object3D, x: number, y: number, z: number, size: number) {
    const sprite = new T.Sprite(glow);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    parent.add(sprite);
  }
  const bulb = new T.MeshBasicMaterial({ color: 0xfff3bd });
  let live = true;
  let seed = 81;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const obstacles: Obstacle[] = [];
  const trees = palms(scene, texture("frond"), texture("palm"), rand);
  function palm(x: number, z: number, h: number) {
    const lean = trees.add(x, z, h);
    obstacles.push({ x, z, w: 0.46, d: 0.46, h, lean, topRadius: 0.12 });
  }
  const link = paint(64, 64, (c) => {
    c.strokeStyle = "#2b292d";
    c.lineWidth = 3;
    c.stroke(new Path2D("M0 0L64 64M64 0L0 64"));
  });
  link.wrapS = link.wrapT = T.RepeatWrapping;
  link.repeat.set(wall * 6.8, 7);
  const fence = new T.MeshStandardMaterial({ map: link, side: T.DoubleSide, alphaTest: 0.14 });
  const paintedWalls = ["wall-art", "wall-city", "wall-space"].map((name) => {
    const map = texture(name);
    return new T.MeshStandardMaterial({
      map,
      bumpMap: stone,
      bumpScale: 0.022,
      roughness: 0.94,
      emissiveMap: map,
      emissive: 0x484355,
    });
  });
  // Each atlas contributes one different strip to each side of the park.
  const panels = [
    [8, 0, 4],
    [5, 2, 9],
    [3, 10, 7],
    [11, 6, 1],
  ];
  for (let i = 0; i < 4; i++) {
    const side = group(scene);
    side.rotation.y = (i * pi) / 2;
    box(side, cement, 0, 0.6, -wall, wall * 2 + 0.5, 1.2, 0.5);
    mesh(side, new T.PlaneGeometry(wall * 2, 1.8), fence, 0, 2.1, -wall).castShadow = false;
    box(side, ink, 0, 1.25, -wall, wall * 2 + 0.5, 0.1, 0.6);
    for (let j = -wall; j <= wall; j += 3.5) {
      box(side, ink, j, 2, -wall, 0.08, 2, 0.08);
    }
    box(side, ink, 0, 3, -wall, wall * 2, 0.1, 0.1);
    const face = -wall + 0.31;
    for (const [y, color, height] of [
      [0.39, 0x18354a, 0.38],
      [0.67, 0x159a9c, 0.18],
      [0.86, 0xfdb12c, 0.09],
    ]) {
      box(side, color, 0, y, -wall + 0.25, wall * 2 - 0.52, height, 0.012);
    }
    panels[i].forEach((id, j) => {
      const row = id % 4;
      const x = (j - 1) * 21;
      const painting = new T.PlaneGeometry(14, 3.5);
      const uv = painting.attributes.uv;
      // Inset each strip of the atlas to keep adjacent paint out of the edges.
      for (let k = 0; k < uv.count; k++) {
        uv.setY(k, (3 - row + 0.018 + 0.964 * uv.getY(k)) / 4);
      }
      mesh(side, painting, paintedWalls[Math.floor(id / 4)], x, 1.85, face);
      box(side, ink, x, 3.63, -wall + 0.15, 14.12, 0.07, 0.36);
      for (const edge of [-7, 7]) {
        box(side, ink, x + edge, 1.85, -wall + 0.15, 0.085, 3.5, 0.36);
      }
    });
  }
  for (const s of [-1, 1]) {
    for (const [x, z, h] of [
      [8.6, -16, 6.5],
      [12, -13, 6.8],
      [18, -23, 7],
      [10, -29, 6],
      [22, -4, 8],
      [17, 12, 9],
      [10, 22, 7],
      [25, 20, 8],
    ])
      palm(s * x, z, h + rand() * 1.6);
    const pole = group(scene, s * 14.5, 0, -15);
    rod(pole, ink, [0, 0, 0], [0, 8, 0], 0.09);
    box(pole, ink, 0, 8, 0, 2.1, 1, 0.21);
    light(pole, 0, 8, 0.23, 4.2);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++)
        box(pole, bulb, i * 0.5 - 0.75, 7.76 + j * 0.48, 0.12, 0.36, 0.34, 0.05);
  }
  // Sagging lines of fabric pennants frame the sides of the park.
  const streamers: T.Mesh[] = [];
  const flags = paint(640, 192, (c) => {
    ["#3155a1", "#efe7cf", "#c5352a", "#1f835e", "#eab426"].forEach((shade, i) => {
      const x = i * 128;
      c.fillStyle = shade;
      c.fillRect(x, 0, 110, 185);
      c.strokeStyle = "#24203088";
      c.lineWidth = 3;
      c.strokeRect(x + 9, 10, 92, 162);
      for (let j = 0; j < 19; j++) {
        for (let k = 0; k < 18; k++) {
          c.fillStyle = "#34243088";
          c.fillRect(x + 15 + k * 4, 17 + j * 8, 2, rand() * 5);
        }
      }
    });
  });
  flags.wrapS = T.RepeatWrapping;
  flags.repeat.x = 4;
  const flagMaterial = new T.MeshStandardMaterial({
    map: flags,
    side: T.DoubleSide,
    alphaTest: 0.45,
    emissive: 0x4d2113,
    emissiveIntensity: 0.3,
  });
  for (const s of [-1, 1]) {
    const line = group(scene, 0, 0, 0);
    const height = (u: number) => 6.6 - u * 2.5 - 1.15 * Math.sin(pi * u);
    const cloth = new T.PlaneGeometry(1, 1, 60, 2),
      attr = cloth.attributes.position;
    for (let j = 0; j < attr.count; j++) {
      const u = cloth.attributes.uv.getX(j),
        v = 1 - cloth.attributes.uv.getY(j);
      attr.setXYZ(j, s * (6.35 + u * 17.15), height(u) - 0.69 * v, -17.4 + u * 4.5);
    }
    cloth.computeVertexNormals();
    streamers.push(mesh(line, cloth, flagMaterial, 0, 0, 0));
    for (let j = 0; j < 10; j++) {
      const point = (u: number) => [s * (6.35 + u * 17.15), height(u), -17.4 + u * 4.5];
      rod(line, ink, point(j / 10), point((j + 1) / 10), 0.016);
    }
    rod(line, steel, [s * 6.35, 0, -17.4], [s * 6.35, 6.6, -17.4], 0.054);
    obstacles.push({ x: s * 6.35, z: -17.4, w: 0.11, d: 0.11, h: 6.6 });
    obstacles.push({ x: s * 23.5, z: -12.9, w: 0.11, d: 0.11, h: 4.1 });
    rod(line, steel, [s * 23.5, 0, -12.9], [s * 23.5, 4.1, -12.9], 0.054);
  }
  const ramps: { x: number; z: number; a: number; w: number; h: number; d: number }[] = [];
  function ramp(x: number, z: number, a: number, w: number, h: number, d: number, color: number) {
    ramps.push({ x, z, a, w, h, d });
    const g = group(scene, x, 0, z);
    g.rotation.y = a;
    const shape = new T.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(-d / 2, h);
    shape.quadraticCurveTo(0, -h, d / 2, h);
    shape.lineTo(d / 2, 0);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geo.translate(0, 0, -w / 2);
    geo.rotateY(pi / 2);
    mesh(
      g,
      geo,
      new T.MeshStandardMaterial({ map: stone, color, bumpMap: stone, bumpScale: 0.018 }),
      0,
      0.008,
      0,
    );
    for (const s of [-1, 1]) {
      box(g, ink, 0, h, (s * d) / 2, w + 0.08, 0.1, 0.12);
      for (let j = 0; j < w * 3; j++)
        for (let k = 0; k < 2; k++)
          box(
            g,
            (j + k) % 2 ? ink : white,
            -w / 2 + (j + 0.5) / 3,
            h - 0.2 - k * 0.3,
            s * (d / 2 + 0.01),
            0.337,
            0.302,
            0.04,
          );
      for (let j = 0; j < 14; j++) {
        const t = (j + 0.5) / 14;
        box(
          g,
          white,
          s * (w / 2 - 0.18),
          h * (2 * t - 1) ** 2 + 0.018,
          d * (t - 0.5),
          0.13,
          0.026,
          (d / 13) * Math.hypot(1, (4 * h * (2 * t - 1)) / d),
        ).rotation.x = -Math.atan((4 * h * (2 * t - 1)) / d);
      }
    }
  }
  // Quarter pipes facing the starting lane, with an open approach.
  for (const side of [-1, 1]) {
    const g = group(scene, 0, 0, -3);
    g.scale.x = side;
    const curve = new T.Shape();
    curve.moveTo(3.5, 0);
    curve.quadraticCurveTo(6.7, 0, 8, 2.2);
    curve.lineTo(9, 2.2);
    curve.lineTo(9, 0);
    curve.closePath();
    const geo = new T.ExtrudeGeometry(curve, { depth: 6, bevelEnabled: false });
    geo.translate(0, 0, -3);
    const uv = geo.attributes.uv,
      pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      const u = pos.getZ(i) / 6 + 0.5,
        v = (pos.getX(i) - 3.5) / 5.5;
      uv.setXY(i, side === 1 ? u : 1 - u, v);
    }
    const art = side < 0 ? muralRed : mural;
    mesh(
      g,
      geo,
      new T.MeshStandardMaterial({ map: art, bumpMap: art, bumpScale: 0.023, roughness: 0.7 }),
      0,
      0.01,
      0,
    );
    box(g, ink, 8, 2.22, 0, 0.11, 0.11, 6.1);
    for (let j = 0; j < 20; j++)
      for (let k = 0; k < 2; k++)
        box(
          g,
          (j + k) % 2 ? ink : white,
          8.19 + k * 0.3,
          2.23,
          -2.85 + j * 0.3,
          0.303,
          0.025,
          0.303,
        );
    for (let j = 0; j < 16; j++) {
      const t = (j + 0.5) / 16,
        dx = 6.4 - 3.8 * t,
        dy = 4.4 * t;
      for (const edge of [-1, 1])
        box(
          g,
          white,
          3.5 + 6.4 * t - 1.9 * t * t,
          2.2 * t * t + 0.032,
          edge * 2.84,
          Math.hypot(dx, dy) / 15,
          0.025,
          0.11,
        ).rotation.z = Math.atan2(dy, dx);
    }
  }
  // The concrete bowl has a shallow centre, a curved transition, coping and an entry bank.
  const lip = new T.MeshStandardMaterial({ map: stone, color: 0x469cad, roughness: 0.78 });
  const bowlGroup = group(scene, bowl.x, 0, bowl.z);
  const basin = new T.LatheGeometry(
    bowl.profile.map(([r, h]) => new T.Vector2(r, h)),
    96,
  );
  const bowlUV = basin.attributes.uv;
  for (let i = 0; i < bowlUV.count; i++) bowlUV.setXY(i, bowlUV.getX(i) * 26, bowlUV.getY(i) * 9);
  mesh(
    bowlGroup,
    basin,
    new T.MeshStandardMaterial({
      map: stone,
      side: T.DoubleSide,
      color: 0x9bc5ca,
      roughness: 0.75,
    }),
    0,
    0.008,
    0,
  );
  for (const [radius, y, width, mat] of [
    [4.4, 1.808, 0.046, steel],
    [4.295, 1.55, 0.045, white],
    [5.09, 1.803, 0.04, yellow],
  ] as const) {
    mesh(bowlGroup, new T.TorusGeometry(radius, width, 7, 96), mat, 0, y, 0).rotation.x = pi / 2;
  }
  for (const { x, z, w, shape } of banks) {
    const g = group(scene, x, 0, z),
      section = new T.Shape();
    section.moveTo(shape[0][0], 0);
    for (const [run, h] of shape) section.lineTo(run, h);
    section.lineTo(shape[shape.length - 1][0], 0);
    section.closePath();
    const geo = new T.ExtrudeGeometry(section, { depth: w, bevelEnabled: false });
    // Local profile X becomes world Z; unwrap the riding face in metres.
    geo.translate(0, 0, -w / 2);
    geo.rotateY(-pi / 2);
    const { position, uv, normal } = geo.attributes;
    for (let i = 0; i < position.count; i++)
      uv.setXY(
        i,
        position.getZ(i),
        Math.abs(normal.getX(i)) > 0.5 ? position.getY(i) : position.getX(i),
      );
    mesh(g, geo, shape.length === 2 ? lip : cement, 0, 0.008, 0);
    for (let i = 1; i < shape.length; i++) {
      const [a, lo] = shape[i - 1],
        [b, hi] = shape[i];
      const top = hi === lo;
      for (const s of [-1, 1]) {
        const edge = s * (w / 2 - 0.065);
        box(
          g,
          top ? steel : yellow,
          edge,
          (hi + lo) / 2 + 0.018,
          (a + b) / 2,
          0.125,
          0.026,
          Math.hypot(b - a, hi - lo) + 0.008,
        ).rotation.x = -Math.atan2(hi - lo, b - a);
        if (shape.length > 2) {
          box(
            g,
            white,
            s * (w / 2 - 0.225),
            (hi + lo) / 2 + 0.018,
            (a + b) / 2,
            0.036,
            0.02,
            Math.hypot(b - a, hi - lo),
          ).rotation.x = -Math.atan2(hi - lo, b - a);
        }
      }
      if (top) {
        for (const end of [a, b])
          rod(g, steel, [-w / 2, hi + 0.018, end], [w / 2, hi + 0.018, end], 0.036);
        if (hi > 2)
          for (const s of [-1, 1]) {
            box(g, lip, s * (w / 2 - 0.42), hi + 0.012, (a + b) / 2, 0.36, 0.018, b - a);
          }
      }
    }
  }
  function flatRail(x: number, z: number, length: number, height: number) {
    obstacles.push({ x, z, w: 0.12, d: length, h: height + 0.057, rail: true });
    const rail = group(scene, x, 0, z),
      end = length / 2;
    rod(rail, steel, [0, height, -end], [0, height, end], 0.057);
    for (const offset of [-end + 0.05, 0, end - 0.05]) {
      rod(rail, steel, [0, 0, offset], [0, height, offset], 0.055);
      box(rail, steel, 0, 0.024, offset, 0.25, 0.048, 0.25, 0.018);
      for (const dx of [-0.085, 0.085]) ball(rail, ink, dx, 0.052, offset, 0.023, 0.016, 0.023);
    }
  }
  flatRail(30.4, 5, 7, 0.55);
  flatRail(-12, 25, 5, 0.54);
  ramp(-19, -13, 0, 7, 3, 14, blue);
  ramp(19, -13, 0, 7, 3, 14, red);
  ramp(-12, 13, 0, 8, 2.5, 12, yellow);
  ramp(12, 13, 0, 8, 2.5, 12, red);
  ramp(0, 23, pi / 2, 5, 2, 14, blue);
  for (const s of [-1, 1]) {
    obstacles.push({ x: s * 14.5, z: -15, w: 0.18, d: 0.18, h: 8 });
    flatRail(s * 2.75, -5, 4.6, 0.67);
    flatRail(s * 4, -20.5, 6.6, 0.61);
    for (let i = 0; i < 7; i++) {
      box(scene, cement, s * 5, (i + 1) * 0.1, -9 - i * 0.45, 4, (i + 1) * 0.2, 0.46);
      box(scene, steel, s * 5, (i + 1) * 0.2, -8.8 - i * 0.45, 4, 0.04, 0.07);
    }
    box(scene, cement, s * 5, 0.7, -13, 4, 1.4, 2.3);
    for (const z of [-8, -12, 7, 10]) {
      obstacles.push({ x: s * (z > 0 ? 4 : 2.3), z, w: 0.48, d: 0.48, h: 0.7, topRadius: 0.04 });
      const cone = group(scene, s * (z > 0 ? 4 : 2.3), 0, z);
      box(cone, red, 0, 0.045, 0, 0.52, 0.09, 0.52);
      rod(cone, red, [0, 0, 0], [0, 0.7, 0], 0.24, 0.04);
      rod(cone, white, [0, 0.3, 0], [0, 0.44, 0], 0.16, 0.12);
    }
    for (let i = 0; i < 14; i++) box(scene, white, s * 2, 0.01, 3 - i * 1.1, 0.083, 0.014, 0.64);
  }
  // One draw call for all nine stencils, in atlas order (x, z, diameter, rotation).
  const stencils = [
    [0, -3.6, 3.75, 0],
    [12.6, 1.6, 6.3, -0.19],
    [-13.5, -26, 7.4, 0.15],
    [-26, 25.5, 9, 0.38],
    [0, 10.8, 7.1, Math.PI],
    [26, 26, 9.5, -0.48],
    [13.5, -26, 7.3, -0.15],
    [0, 30, 7.5, Math.PI],
    [-12.5, 1.8, 6.6, 0.22],
  ].map(([x, z, size, angle], id) => {
    const geo = new T.PlaneGeometry(size, size);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, ((id % 3) + uv.getX(k)) / 3, (2 - Math.floor(id / 3) + uv.getY(k)) / 3);
    }
    return geo.rotateX(-pi / 2).rotateY(angle).translate(x, 0.009, z);
  });
  const floorPaint = new T.MeshStandardMaterial({
    map: texture("ground-art"),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    bumpMap: ground,
    bumpScale: 0.015,
    roughness: 0.89,
  });
  const artwork = mesh(scene, mergeGeometries(stencils), floorPaint, 0, 0, 0);
  artwork.castShadow = false;
  artwork.renderOrder = -2;
  stencils.forEach((geo) => geo.dispose());
  // Painted landing marks
  stops.forEach(({ x, z }, i) => {
    for (const r of [1.45, 1.65])
      mesh(
        scene,
        new T.RingGeometry(r, r + 0.09, 48),
        new T.MeshBasicMaterial({ color: yellow }),
        x,
        0.02,
        z,
      ).rotation.x = -pi / 2;
    const mark = paint(128, 128, (c) => {
      c.fillStyle = "#fff";
      c.font = "bold 90px sans-serif";
      c.textAlign = "center";
      c.fillText("0" + (i + 1), 64, 98);
    });
    decal(scene, mark, x, 0.025, z, 2, 2).rotation.x = -pi / 2;
  });
  const night = texture("night");
  night.wrapS = T.MirroredRepeatWrapping;
  const dusk = { value: 0 },
    overcast = { value: 0 },
    golden = { value: 0 };
  // Both panoramas share one cylinder so the horizon never moves at twilight.
  horizon.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { nightMap: { value: night }, dusk, overcast, golden });
    shader.fragmentShader =
      `uniform sampler2D nightMap; uniform float dusk; uniform float overcast;uniform float golden;\n` +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
      #include <map_fragment>
      // Exclude the fixed sunset in the left part of the mirrored daytime panorama.
      float u=1.-abs(mod(vMapUv.x,2.)-1.);
      vec3 day=texture2D(map,vec2(.32+.68*u,vMapUv.y)).rgb;
      day*=mix(vec3(.86,1.05,1.21),vec3(1.22,.8,.61),golden);
      diffuseColor.rgb=mix(day,texture2D(nightMap,vMapUv).rgb,dusk);
      vec3 stormGrey=mix(vec3(.245,.295,.38),vec3(.025,.034,.08),dusk);
      diffuseColor.rgb=mix(diffuseColor.rgb,stormGrey,overcast*.73);
    `,
      );
  };
  const lamps = [
    [-14.5, -15],
    [14.5, -15],
    [-19, 16],
    [19, 16],
  ].map(([x, z]) => {
    const lamp = new T.PointLight(x < 0 ? 0xffcc8f : 0x99caff, 0, 31, 2);
    lamp.position.set(x, 7.9, z);
    scene.add(lamp);
    if (z > 0) {
      rod(scene, steel, [x, 0, z], [x, 8, z], 0.095);
      box(scene, ink, x, 8, z, 1.7, 0.83, 0.22);
      box(scene, bulb, x, 8, z - 0.12, 1.52, 0.67, 0.05);
      light(scene, x, 8, z - 0.23, 4.6);
      obstacles.push({ x, z, w: 0.19, d: 0.19, h: 8 });
    }
    return lamp;
  });
  const streetLight = new T.PointLight(0xffd8a3, 0, 20);
  streetLight.position.set(0, 5, -9);
  scene.add(streetLight);
  const particles = new T.BufferGeometry(),
    drops = new Float32Array(1150 * 6);
  for (let j = 0; j < drops.length; j += 6) {
    drops[j] = rand() * 30 - 15;
    drops[j + 1] = rand() * 15;
    drops[j + 2] = rand() * 30 - 15;
    drops[j + 5] = drops[j + 2];
  }
  const streaks = new T.BufferAttribute(drops, 3).setUsage(T.DynamicDrawUsage);
  particles.setAttribute("position", streaks);
  const rain = new T.LineSegments(
    particles,
    new T.LineBasicMaterial({
      color: 0xc8e4ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  const snow = new T.Points(
    particles,
    new T.PointsMaterial({
      size: 0.047,
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  rain.frustumCulled = snow.frustumCulled = false;
  scene.add(rain, snow);
  let breeze = 1;
  function climate(c: ReturnType<typeof nepal>) {
    const n = 1 - c.daylight,
      cloud = c.clouds;
    trees.climate(c);
    dusk.value = n;
    overcast.value = cloud;
    rain.visible = c.rain;
    snow.visible = c.snow;
    glow.opacity = 0.28 + 0.72 * n;
    const fog = scene.fog as T.FogExp2;
    fog.density = c.fog ? 0.054 : c.storm ? 0.04 : 0.012 + 0.015 * cloud;
    fog.color.set(0xffc9a7).lerp(new T.Color(0xb6cad7), cloud).lerp(new T.Color(0x182442), n);
    sky.intensity = 1.58 - 0.92 * n;
    sky.color.set(0xc7d6ff).lerp(new T.Color(0x899cfc), n);
    sun.color
      .set(0xffc08a)
      .lerp(new T.Color(0xfff6e5), Math.max(0, c.elevation))
      .lerp(new T.Color(0x9abaff), n);
    solarDirection.set(c.sunX, c.elevation, c.sunZ);
    golden.value = 1 - T.MathUtils.smoothstep(c.elevation, 0.04, 0.55);
    sun.intensity = 4.1 * T.MathUtils.smoothstep(c.elevation, 0, 0.16) * (1 - 0.83 * cloud);
    sun.position.copy(solarDirection).multiplyScalar(65);
    // Keep a cool, diffuse fill after sunset, not a sun beneath the floor.
    sun.visible = c.elevation > 0;
    sky.intensity += 0.35 * n;
    sunlight.visible = c.elevation > 0;
    sunlight.material.opacity = c.daylight * (1 - cloud) ** 2;
    sunlight.material.color.copy(sun.color);
    fill.intensity = 0.48 - 0.25 * n;
    lamps.forEach((lamp) => (lamp.intensity = 360 * n + 42 * cloud));
    streetLight.intensity = 84 * n;
    pavement.roughness = c.rain ? 0.31 : 0.67;
    pavement.color.set(c.rain ? 0x909da7 : 0xffffff);
  }
  function precipitation(x: number, z: number, dt: number) {
    if (!rain.visible && !snow.visible) return;
    const length = snow.visible ? 0.015 : 0.36;
    for (let i = 0; i < drops.length; i += 6) {
      drops[i + 1] -= dt * (snow.visible ? 1.25 : 14);
      if (drops[i + 1] < 0) drops[i + 1] += 15;
      drops[i] += dt * breeze * trees.direction.x;
      drops[i + 2] += dt * breeze * trees.direction.y;
      if (drops[i] < -15) drops[i] += 30;
      if (drops[i + 2] < -15) drops[i + 2] += 30;
      if (drops[i + 2] > 15) drops[i + 2] -= 30;
      drops[i + 5] = drops[i + 2] - 0.048 * breeze * trees.direction.y;
      if (drops[i] > 15) drops[i] -= 30;
      drops[i + 3] = drops[i] - 0.048 * breeze * trees.direction.x;
      drops[i + 4] = drops[i + 1] + length;
    }
    streaks.needsUpdate = true;
    rain.position.set(x, 0, z);
    snow.position.copy(rain.position);
  }
  // Bake static repeats (checker tiles, fence posts, bolts) in local space, preserving mirrored ramps.
  function batch(parent: T.Object3D) {
    const batches = new Map<T.Material, T.Mesh[]>();
    for (const child of parent.children) {
      if (child instanceof T.Group) batch(child);
      if (
        !(child instanceof T.Mesh) ||
        !child.geometry.index ||
        !child.castShadow ||
        child.customDepthMaterial ||
        streamers.includes(child) ||
        child.material.transparent
      )
        continue;
      const list = batches.get(child.material) ?? [];
      list.push(child);
      batches.set(child.material, list);
    }
    for (const [mat, parts] of batches) {
      if (parts.length < 4) continue;
      const merged = mergeGeometries(
        parts.map((part) => {
          part.updateMatrix();
          return part.geometry.clone().applyMatrix4(part.matrix);
        }),
      );
      if (!merged) continue;
      for (const part of parts) {
        parent.remove(part);
        part.geometry.dispose();
      }
      mesh(parent, merged, mat, 0, 0, 0);
    }
  }
  batch(scene);
  const surroundings = new T.Group();
  for (const node of [...scene.children]) {
    if (node === floorMesh || node instanceof T.Light) continue;
    surroundings.add(node);
  }
  scene.add(surroundings);
  const air = atmosphere(surroundings, texture("shrubs"), rand);
  const sunDisc = paint(256, 256, (c) => {
    const glow = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.045, "#ffffff");
    glow.addColorStop(0.06, "#fff2cab0");
    glow.addColorStop(0.22, "#ffd98c44");
    glow.addColorStop(1, "#ff994400");
    c.fillStyle = glow;
    c.fillRect(0, 0, 256, 256);
  });
  const sunlight = new T.Sprite(
    new T.SpriteMaterial({
      map: sunDisc,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  sunlight.scale.setScalar(23);
  surroundings.add(sunlight);
  const player = group(scene),
    stance = group(player),
    deck = group(stance, 0, 0.087),
    hips = group(player),
    torso = group(hips);
  function textile(name: string, bumpScale: number, repeat = 1) {
    const map = texture(name);
    map.wrapS = T.RepeatWrapping;
    map.repeat.x = repeat;
    return new T.MeshStandardMaterial({
      map,
      bumpMap: map,
      bumpScale,
      roughness: 0.91,
      side: T.DoubleSide,
    });
  }
  const cotton = textile("shirt", 0.006),
    sleeve = textile("cotton", 0.006),
    denim = textile("jeans", 0.008, 2),
    canvasCloth = textile("twill", 0.004),
    skin = textile("skin", 0.002),
    black = 0x141419,
    rubber = 0xded4ba;
  // Ring profiles follow the skeleton. Vary the radius around each seam to form creases.
  function cloth(parent: T.Object3D, material: T.Material, profile: number[][], wrinkle: number) {
    const pos: number[] = [],
      uv: number[] = [],
      indexes: number[] = [];
    profile.forEach(([y, w, d, offset = 0], i) => {
      for (let j = 0; j <= 40; j++) {
        const a = pi * (j / 20 - 1),
          f =
            1 +
            wrinkle *
              (Math.cos(a * 9 + y * 5) +
                Math.sin(5 * a - y * 22) +
                0.45 * Math.cos(a * 13 + y * 48));
        pos.push(
          Math.sin(a) * w * f,
          y + wrinkle * 0.09 * Math.sin(a * 5 + y * 15),
          Math.cos(a) * d * f + offset,
        );
        uv.push(j / 40, (y - profile[0][0]) / (profile.at(-1)![0] - profile[0][0]));
        const k = i * 41 + j;
        if (i && j) indexes.push(k - 42, k - 41, k, k - 42, k, k - 1);
      }
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indexes);
    geometry.computeVertexNormals();
    return mesh(parent, geometry, material, 0, 0, 0);
  }
  const tee = cloth(
    torso,
    cotton,
    [
      [-0.145, 0.251, 0.213, 0.018],
      [-0.132, 0.252, 0.214, 0.016],
      [-0.12, 0.245, 0.21, 0.016],
      [-0.064, 0.239, 0.204, 0.013],
      [0, 0.219, 0.181, 0.012],
      [0.055, 0.204, 0.145],
      [0.082, 0.196, 0.14],
      [0.15, 0.204, 0.144],
      [0.24, 0.219, 0.146],
      [0.33, 0.236, 0.15],
      [0.406, 0.244, 0.135],
      [0.46, 0.219, 0.113],
      [0.482, 0.16, 0.1],
      [0.51, 0.092, 0.086],
    ],
    0.022,
  );
  const basePositions = tee.geometry.attributes.position.array.slice();
  rod(torso, skin, [0, 0.465, 0], [0, 0.62, -0.025], 0.071, 0.066);
  rod(torso, 0xbbb5a8, [0, 0.504, 0], [0, 0.517, 0], 0.094);
  const head = group(torso, 0, 0.64, -0.048);
  // A tapered chin, jaw and temples rather than overlapping spheres.
  cloth(
    head,
    skin,
    [
      [-0.135, 0.029, 0.042, -0.046],
      [-0.124, 0.051, 0.065, -0.032],
      [-0.098, 0.072, 0.081, -0.02],
      [-0.06, 0.081, 0.093, -0.012],
      [-0.025, 0.093, 0.105, 0],
      [0.02, 0.093, 0.113, 0.006],
      [0.078, 0.086, 0.099, 0.012],
      [0.106, 0.05, 0.067, 0.012],
    ],
    0,
  );
  ball(head, skin, 0, -0.03, -0.107, 0.015, 0.028, 0.017).rotation.x = 0.32;
  ball(head, 0x68382f, 0, -0.079, -0.104, 0.026, 0.004, 0.003);
  const hair = texture("hair");
  const hairMat = new T.MeshStandardMaterial({
    map: hair,
    bumpMap: hair,
    bumpScale: 0.004,
    side: T.DoubleSide,
    roughness: 0.68,
  });
  const locks = group(head);
  // Continuous wavy hairline with overlapping, independently tapered ends.
  const strands: number[] = [],
    hairUV: number[] = [],
    faces: number[] = [];
  for (let j = 0; j < 52; j++) {
    const a = -1.79 + (3.58 * j) / 51,
      offset = rand() * 0.8,
      len = 0.094 + 0.046 * rand() + 0.018 * Math.cos(a),
      wave = rand() * 6;
    for (let k = 0; k <= 10; k++)
      for (let side = -1; side <= 1; side++) {
        const index = strands.length / 3,
          t = k / 10;
        const azimuth =
          a + side * 0.141 * (1 - 0.97 * t ** 5) + 0.047 * Math.sin(wave + t * 7) + 0.089 * t;
        const radius =
          0.099 +
          Math.sin(t * 3.5) * 0.009 +
          0.007 * t +
          0.005 * Math.cos(wave + t * 10) -
          Math.abs(side) * 0.004;
        strands.push(
          Math.sin(azimuth) * radius,
          0.038 - len * t,
          0.016 + Math.cos(azimuth) * radius * 1.13,
        );
        hairUV.push(offset + 0.086 * (1 + side), 1 - t);
        if (k > 0 && side !== -1)
          faces.push(index - 4, index - 1, index, index - 4, index, index - 3);
      }
  }
  const hairGeo = new T.BufferGeometry();
  hairGeo.setAttribute("position", new T.Float32BufferAttribute(strands, 3));
  hairGeo.setAttribute("uv", new T.Float32BufferAttribute(hairUV, 2));
  hairGeo.setIndex(faces);
  hairGeo.computeVertexNormals();
  mesh(locks, hairGeo, hairMat, 0, 0, 0);
  ball(head, hairMat, 0, 0.038, 0.009, 0.102, 0.094, 0.12);
  const hat = group(head, 0, 0.035);
  hat.rotation.x = -0.08;
  ball(hat, canvasCloth, 0, 0.036, 0, 0.116, 0.097, 0.14);
  rod(hat, canvasCloth, [0, 0, 0], [0, 0.049, 0], 0.116, 0.115).scale.z = 1.19;
  ball(hat, canvasCloth, 0, 0.001, -0.137, 0.109, 0.011, 0.084);
  ball(hat, canvasCloth, 0, 0.132, 0, 0.011, 0.008, 0.011);
  // Panel seams and metal eyelets follow the cap as the skater adjusts it.
  for (let j = 0; j < 6; j++) {
    const a = (j * pi) / 3;
    const seam = new T.CatmullRomCurve3(
      Array.from({ length: 9 }, (_, i) => {
        const angle = (i * pi) / 16;
        return new T.Vector3(
          0.117 * Math.cos(angle) * Math.sin(a),
          0.036 + 0.098 * Math.sin(angle),
          0.141 * Math.cos(angle) * Math.cos(a),
        );
      }),
    );
    mesh(hat, new T.TubeGeometry(seam, 9, 0.0016, 4, false), 0x393532, 0, 0, 0);
    ball(
      hat,
      0x665b50,
      0.094 * Math.sin(a + 0.48),
      0.094,
      0.114 * Math.cos(a + 0.48),
      0.004,
      0.004,
      0.004,
    );
  }
  box(hat, 0x362b25, 0, 0.02, 0.141, 0.094, 0.017, 0.005);
  box(hat, steel, 0.027, 0.02, 0.145, 0.02, 0.02, 0.005);
  const chain = new T.CatmullRomCurve3(
    Array.from({ length: 32 }, (_, i) => {
      const a = (i * pi) / 16;
      return new T.Vector3(
        0.129 * Math.cos(a),
        0.502 - 0.028 * Math.abs(Math.sin(a)),
        0.113 * Math.sin(a),
      );
    }),
    true,
  );
  mesh(
    torso,
    new T.TubeGeometry(chain, 64, 0.0034, 6, true),
    new T.MeshStandardMaterial({ color: 0xffd298, roughness: 0.25, metalness: 0.35 }),
    0,
    0,
    0,
  );
  const grip = textile("twill", 0.008);
  const maple = 0xbe7844;
  box(deck, maple, 0, 0, 0, 0.227, 0.018, 0.704, 0.009);
  box(deck, grip, 0, 0.011, 0, 0.225, 0.005, 0.704);
  box(deck, 0xa32316, 0, -0.011, 0, 0.224, 0.005, 0.704);
  const wheels: T.Group[] = [],
    legs: T.Group[] = [],
    arms: T.Group[] = [],
    elbows: T.Group[] = [],
    wrists: T.Group[] = [],
    shins: T.Group[] = [],
    feet: T.Group[] = [];
  ball(hips, denim, 0, -0.043, 0, 0.141, 0.119, 0.16);
  for (const s of [-1, 1]) {
    ball(head, skin, s * 0.102, -0.035, -0.011, 0.014, 0.032, 0.019).rotation.x = -0.3;
    ball(head, 0x713d30, s * 0.114, -0.032, -0.011, 0.004, 0.019, 0.01);
    ball(head, steel, s * 0.113, -0.056, -0.015, 0.004, 0.004, 0.004);
    ball(head, black, s * 0.042, -0.01, -0.098, 0.027, 0.017, 0.009);
    box(head, black, s * 0.086, -0.004, -0.05, 0.009, 0.009, 0.115).rotation.y = -s * 0.31;
    const tip = group(deck, 0, 0, s * 0.346);
    tip.rotation.x = -s * 0.26;
    ball(tip, maple, 0, 0, 0, 0.114, 0.012, 0.115);
    ball(tip, grip, 0, 0.01, 0, 0.113, 0.005, 0.114);
    rod(deck, 0xa7a3a2, [-0.109, -0.049, s * 0.268], [0.109, -0.049, s * 0.268], 0.012);
    box(deck, 0x838088, 0, -0.029, s * 0.268, 0.064, 0.036, 0.052);
    for (const k of [-1, 1]) {
      const wheel = group(deck, k * 0.099, -0.049, s * 0.268);
      wheels.push(wheel);
      rod(wheel, rubber, [-0.021, 0, 0], [0.021, 0, 0], 0.038);
      ball(wheel, black, k * 0.021, 0, 0, 0.004, 0.015, 0.015);
      ball(wheel, red, k * 0.021, 0.023, 0, 0.002, 0.005, 0.005);
      for (const n of [-1, 1])
        ball(deck, 0x84817c, k * 0.026, 0.014, s * 0.268 + n * 0.023, 0.005, 0.002, 0.005);
    }
    const leg = group(player),
      shin = group(player),
      foot = group(player);
    legs.push(leg);
    shins.push(shin);
    feet.push(foot);
    cloth(
      leg,
      denim,
      [
        [-1.1, 0.083, 0.087],
        [-1, 0.103, 0.113],
        [-0.94, 0.112, 0.11],
        [-0.89, 0.103, 0.106],
        [-0.8, 0.11, 0.115],
        [-0.58, 0.119, 0.122],
        [-0.3, 0.113, 0.116],
        [0, 0.087, 0.088],
      ],
      0.035,
    );
    cloth(
      shin,
      denim,
      [
        [-1.03, 0.092, 0.106],
        [-0.98, 0.097, 0.112],
        [-0.935, 0.084, 0.094],
        [-0.86, 0.108, 0.115],
        [-0.8, 0.096, 0.097],
        [-0.76, 0.1, 0.104],
        [-0.45, 0.109, 0.103],
        [-0.25, 0.11, 0.109],
        [-0.17, 0.103, 0.105],
        [0, 0.105, 0.102],
        [0.1, 0.085, 0.08],
      ],
      0.046,
    );
    ball(shin, denim, 0, 0, 0, 0.108, 0.224, 0.11);
    // Raised heel collar, suede toe, two-tone sole and crossed lacing.
    box(foot, canvasCloth, 0, 0.102, 0.033, 0.121, 0.065, 0.146, 0.027);
    box(foot, 0x362e2e, 0, 0.055, -0.148, 0.125, 0.081, 0.101, 0.035);
    box(foot, 0x61422d, 0, 0.012, -0.043, 0.123, 0.022, 0.308, 0.011);
    box(foot, rubber, 0, 0.024, -0.043, 0.121, 0.037, 0.304, 0.018);
    box(foot, canvasCloth, 0, 0.062, -0.04, 0.123, 0.082, 0.29, 0.04);
    box(foot, rubber, 0, 0.061, 0.098, 0.075, 0.03, 0.009);
    for (let j = 0; j < 5; j++)
      for (const direction of [-1, 1])
        box(foot, white, 0, 0.102, -0.123 + j * 0.017, 0.072, 0.005, 0.006).rotation.y =
          direction * 0.24;
    for (const k of [-1, 1])
      box(foot, white, k * 0.061, 0.063, -0.032, 0.006, 0.014, 0.135).rotation.x = 0.19;
    const pocket = group(leg, 0, -0.54, s * 0.105);
    box(pocket, denim, 0, 0, 0, 0.161, 0.32, 0.044, 0.018);
    box(pocket, denim, 0, 0.119, s * 0.015, 0.164, 0.1, 0.039, 0.012);
    box(pocket, 0xb89467, 0.046, 0.104, s * 0.038, 0.043, 0.048, 0.005);
    for (const edge of [-1, 1])
      box(pocket, 0x88745e, 0.072 * edge, -0.045, s * 0.023, 0.002, 0.19, 0.002);
    const arm = group(torso, s * 0.214, 0.397, 0);
    arms.push(arm);
    cloth(
      arm,
      sleeve,
      [
        [-0.307, 0.098, 0.113],
        [-0.292, 0.099, 0.111],
        [-0.282, 0.095, 0.108],
        [-0.2, 0.098, 0.105],
        [-0.112, 0.105, 0.113],
        [-0.055, 0.104, 0.107],
        [0, 0.088, 0.094],
        [0.05, 0.055, 0.055],
        [0.064, 0.001, 0.001],
      ],
      0.027,
    );
    rod(arm, skin, [0, -0.272, 0], [0, -0.368, 0], 0.061, 0.051);
    ball(arm, skin, 0, -0.362, 0, 0.052, 0.053, 0.055);
    const elbow = group(arm, 0, -0.362, 0),
      wrist = group(elbow, 0, -0.252, 0);
    elbows.push(elbow);
    wrists.push(wrist);
    cloth(
      elbow,
      skin,
      [
        [-0.267, 0.03, 0.027],
        [-0.242, 0.032, 0.029],
        [-0.206, 0.035, 0.031],
        [-0.164, 0.039, 0.037],
        [-0.098, 0.05, 0.047, 0.003],
        [-0.056, 0.054, 0.051, 0.004],
        [-0.018, 0.048, 0.048],
        [0, 0.046, 0.046],
      ],
      0,
    );
    if (s === 1) {
      rod(elbow, black, [0, -0.202, 0], [0, -0.24, 0], 0.043);
      box(elbow, steel, 0.038, -0.221, 0, 0.016, 0.049, 0.044, 0.006);
      box(elbow, 0x181d22, 0.048, -0.221, 0, 0.006, 0.039, 0.034, 0.003);
    } else
      for (let i = 0; i < 3; i++)
        rod(
          elbow,
          [0x633027, 0xd4b388, 0x201b20][i],
          [0, -0.216 - i * 0.01, 0],
          [0, -0.224 - i * 0.01, 0],
          0.039,
        );

    cloth(
      wrist,
      skin,
      [
        [-0.087, 0.014, 0.033],
        [-0.073, 0.021, 0.043],
        [-0.041, 0.024, 0.042],
        [-0.014, 0.026, 0.032],
        [0.008, 0.029, 0.028],
      ],
      0,
    );
    for (let j = 0; j < 4; j++) {
      const curl = 0.016 + j * 0.003,
        length = [0.071, 0.08, 0.073, 0.058][j],
        z = (j - 1.5) * 0.02;
      const path = new T.CatmullRomCurve3([
        new T.Vector3(0, -0.071, z),
        new T.Vector3(-s * 0.002, -0.078 - length * 0.39, z * 1.04),
        new T.Vector3(-s * curl * 0.58, -0.078 - length * 0.75, z * 1.08),
        new T.Vector3(-s * curl, -0.078 - length, z * 1.1),
      ]);
      mesh(wrist, new T.TubeGeometry(path, 6, 0.0095 - j * 0.00035, 7, false), skin, 0, 0, 0);
      ball(wrist, skin, -s * curl, -0.078 - length, z * 1.1, 0.0085, 0.009, 0.0085);
    }
    ball(wrist, skin, -s * 0.019, -0.059, -0.041, 0.013, 0.039, 0.014).rotation.x = 0.43;
  }
  batch(head);
  feet.forEach(batch);
  arms.forEach(batch);
  let animateBody = bodyMotion();
  const downAxis = new T.Vector3(0, -1, 0);
  function limb(node: T.Group, start: T.Vector3, end: T.Vector3) {
    node.position.copy(start);
    const axis = end.clone().sub(start);
    node.scale.y = axis.length();
    node.quaternion.setFromUnitVectors(downAxis, axis.normalize());
  }
  let stanceAngle = 0.46;
  function pose(now: number, dt: number, drive: number, steer: number) {
    const {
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
      pivotYaw,
      stride,
      plant,
      sweep,
      nod,
      railSway,
    } = animateBody(motion.p, dt, drive, steer);

    const { x, y, z, speed, yaw, lean, pitch, roll, trick, time, pop, grounded, rail } = motion.p;
    const t = now * 0.001,
      wind = Math.abs(speed) * 0.1,
      phase = intro.locked ? intro.stunt.phase : Math.min(1, time / 0.62),
      lift = Math.sin(phase * pi),
      flip = intro.locked || trick === "Kickflip" || trick === "Heelflip" || trick === "Tre flip",
      spin = trick === "Shove-it";
    const compression =
      (intro.locked ? intro.stunt.crouch : 0) +
      landing * 0.26 +
      0.062 * Math.abs(weight) +
      0.074 * brake +
      0.047 * kick +
      0.021 * shift * shift +
      Math.sin((pi * pop) / 0.115) * 0.24 +
      lift * 0.18 +
      shoe * 0.16 +
      wind * 0.048 +
      stride * 0.065 +
      plant * 0.05;
    player.position.set(x, y, z);
    stanceAngle = T.MathUtils.damp(
      stanceAngle,
      grounded && !rail && !pop
        ? 0.46 *
            (1 - T.MathUtils.smoothstep(Math.abs(speed), 0, 1.35)) *
            (1 - Math.abs(motion.p.turn))
        : 0,
      14,
      dt,
    );
    player.rotation.y = yaw + stanceAngle + pivotYaw;
    // Lift the nose about the rear truck during a stationary kickturn.
    const nose = kick * 0.175;
    player.position.y += 0.268 * Math.sin(nose) + Math.abs(lean) * 0.007;

    stance.rotation.set(pitch + nose + 0.28 * Math.sin(phase * 2 * pi), 0, roll + 0.075 * lean);
    const turn = T.MathUtils.smoothstep(phase, 0.1, 0.9);
    const rotation = turn * 2 * pi;
    if (trick === "360 spin") player.rotation.y += rotation;
    deck.rotation.set(
      0,
      spin ? turn * pi : trick === "Tre flip" ? rotation : 0,
      flip ? rotation * (trick === "Heelflip" ? -1 : 1) : 0,
      "YXZ",
    );
    wheels.forEach(
      (w) => (w.rotation.x -= (dt * (intro.locked ? intro.stunt.speed : speed)) / 0.038),
    );
    const direction = 1 - 2 * reverse;
    hips.position.set(
      0.08 + compression * 0.41 - 0.095 * weight - 0.045 * stride + 0.022 * shift,
      0.964 - compression + 0.011 * breath,
      0.016 +
        pitch * 0.095 +
        0.066 * shift +
        0.09 * kick +
        direction * (0.058 * brake - 0.09 * stride - 0.034 * wind),
    );
    hips.rotation.z = weight * 0.25 + roll * 0.24 + railSway;
    torso.rotation.set(
      -0.09 - 0.15 * wind - compression * 0.47 - 0.11 * stride + 0.03 * breath - shoe * 0.38,
      0.68 + twist - 0.27 * stride + sweep * 0.36 - 0.12 * reach,
      0.11 + compression * 0.34 + 0.05 * shift - 0.1 * brake,
      "YXZ",
    );
    head.rotation.set(
      0.08 + compression * 0.38 - nod + pitch * 0.18 - shoe * 0.32 - shirt * 0.13,
      -0.7 + look - twist * 0.57 + 0.2 * stride - 0.12 * reach,
      -weight * 0.17 - shift * 0.045 - railSway,
      "YXZ",
    );
    // The brim tips up, drifts off the crown and dips as the hand presses it down.
    hat.position.set(0.124 * capSlip, 0.035 + 0.218 * capLift - 0.009 * press, 0.09 * capSlip);
    hat.rotation.set(-0.08 + 0.06 * reach + 0.36 * capLift, -0.24 * capSlip, -0.46 * capSlip);
    locks.rotation.x = -wind * 0.13 + breeze * 0.043 * Math.sin(t * 4.35);
    locks.rotation.z = -0.047 * breeze * trees.direction.x * Math.sin(t * 3.9) - weight * 0.055;
    const crosswind =
      trees.direction.x * Math.cos(player.rotation.y) -
      trees.direction.y * Math.sin(player.rotation.y);

    const attr = tee.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const a = i * 3,
        u = Math.max(0, 0.28 - basePositions[a + 1]),
        wave = Math.sin(t * (5 + wind * 8) + basePositions[a] * 23 + u * 14);
      const pull =
        tug *
        T.MathUtils.smoothstep(side * basePositions[a], 0.04, 0.23) *
        (1 - T.MathUtils.smoothstep(basePositions[a + 1], -0.12, 0.09));
      attr.setX(
        i,
        basePositions[a] +
          u * u * breeze * crosswind * (0.115 + 0.034 * wave) +
          side * pull * 0.058,
      );
      attr.setY(
        i,
        basePositions[a + 1] + u * (0.01 + wind * 0.04 + breeze * 0.026) * wave + pull * 0.05,
      );
      attr.setZ(i, basePositions[a + 2] + u * (wind * 0.14 + 0.038 * wave));
    }
    attr.needsUpdate = true;
    tee.geometry.computeVertexNormals();
    for (let i = 0; i < 2; i++) {
      const s = i * 2 - 1,
        back = i === 1,
        foot = feet[i],
        pushing = back === reverse < 0.5,
        step = pushing ? stride : 0,
        drag = pushing ? brake : 0;
      const sole = new T.Vector3(
        -0.28 * step - 0.225 * drag - (back ? 0 : lift * (trick === "Heelflip" ? -0.125 : 0.125)),
        0.103 +
          lift * (flip || spin ? 0.23 : 0.064) +
          (back ? 0 : shoe * 0.15) +
          (pushing ? 0.082 * (stride - plant) - plant * 0.103 : 0) -
          0.102 * drag,
        s * 0.256 + step * (direction * 0.76 * sweep - s * 0.19) + s * 0.092 * drag,
      ).applyQuaternion(stance.quaternion);
      foot.position.copy(sole);
      // Keep the shoes oriented on the deck while the trucks tilt.
      foot.quaternion.copy(stance.quaternion);
      foot.rotateY(1.25 + s * 0.24 - step * 1.35 - (pushing ? 0 : stride * 0.74) - drag * 0.68);
      foot.rotateX(step * (sweep * 0.55) * (1 - plant) + lift * (back ? -0.2 : 0.24));
      const hip = hips.position.clone().add(new T.Vector3(0, 0, s * 0.062)),
        ankle = sole.clone().add(new T.Vector3(0, 0.089, 0)),
        knee = hip.clone().lerp(ankle, 0.52);
      knee.x -= Math.sqrt(Math.max(0.008, 0.425 ** 2 - hip.distanceToSquared(ankle) * 0.25)) * 0.84;
      knee.z += s * (0.055 + compression * 0.23) - direction * 0.075 * stride;
      knee.x -= weight * 0.04;

      limb(legs[i], hip, knee);
      limb(shins[i], knee, ankle);
      const arm = arms[i],
        elbow = elbows[i],
        hand = wrists[i];
      const spread =
        0.35 +
        lift * 0.96 +
        balance * 0.9 +
        wind * 0.13 +
        landing * 0.38 +
        Math.abs(weight) * 0.3 +
        kick * 0.25;
      arm.rotation.set(
        -0.14 +
          s * (0.16 + 0.076 * shift + 0.9 * sweep + 0.18 * wind) +
          compression * 0.5 +
          0.06 * breath,
        -s * 0.13 + twist * 0.22,
        s * spread + weight * 0.29 - railSway + 0.05 * shift,
        "ZXY",
      );
      elbow.rotation.set(
        0.22 + 0.34 * wind + 0.37 * lift + 0.49 * stride + 0.15 * (1 + s * shift),
        0,
        -s * (0.1 + 0.23 * lift),
      );
      hand.rotation.set(-0.14 - 0.2 * stride + 0.08 * breath, s * 0.13, -s * 0.13 - weight * 0.17);
      if (s === side) {
        elbow.rotation.x += wristTurn * 0.28;
        hand.rotation.y += s * wristTurn * 0.93;
        hand.rotation.x -= wristTurn * 0.52;
      }
      const pinch = s === side ? shirt : 0;
      const tap = back ? 0 : shoe;
      const amount = Math.max(back ? reach : 0, pinch, tap);
      if (amount > 0.001) {
        // Solve in torso space so the fingers follow the shoe, hem or moving brim.
        const target = tap
          ? new T.Vector3(0, 0.11, -0.055)
              .applyQuaternion(foot.quaternion)
              .add(sole)
              .sub(hips.position)
              .applyQuaternion(hips.quaternion.clone().invert())
              .applyQuaternion(torso.quaternion.clone().invert())
          : pinch
            ? new T.Vector3(s * (0.25 + 0.058 * tug), -0.128 + 0.05 * tug, -0.05)
            : new T.Vector3(0.064, 0.003, -0.18)
                .applyQuaternion(hat.quaternion)
                .add(hat.position)
                .applyQuaternion(head.quaternion)
                .add(head.position);
        target.sub(arm.position);
        const normal = target.clone().normalize(),
          out = new T.Vector3(s * 0.62, -0.3, pinch || tap ? 0.45 : -0.9);
        out.addScaledVector(normal, -out.dot(normal)).normalize();
        const mid = target
          .clone()
          .multiplyScalar(0.5)
          .addScaledVector(out, Math.sqrt(Math.max(0, 0.362 ** 2 - target.lengthSq() * 0.25)));
        const upper = new T.Quaternion().setFromUnitVectors(downAxis, mid.clone().normalize());
        const lower = new T.Quaternion().setFromUnitVectors(
          downAxis,
          target.sub(mid).normalize().applyQuaternion(upper.clone().invert()),
        );
        arm.quaternion.slerp(upper, amount);
        elbow.quaternion.slerp(lower, amount);
        hand.quaternion.slerp(new T.Quaternion(), amount);
      }
    }
  }
  const contact = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 1, 64, 64, 64);
    g.addColorStop(0, "#45242daa");
    g.addColorStop(1, "#45242d00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const shadow = decal(scene, contact, 0, 0.018, 0, 0.85, 1.85);
  shadow.rotation.order = "YXZ";
  shadow.rotation.x = -pi / 2;
  const intro = launch(
    scene,
    camera,
    surroundings,
    player,
    shadow,
    onReady,
    floorMesh,
    texture("plaza"),
    dusk,
    overcast,
  );
  manager.onProgress = (_, loaded, total) => {
    if (live) intro.load(loaded / total);
  };
  const held = new Set<string>();
  let paused = false,
    cameraYaw = 0,
    cameraHeight = 0,
    score = 0,
    enabled = false,
    context: AudioContext | undefined,
    toast = 0;
  function tone(f: number) {
    if (!context || !enabled) return;
    const osc = context.createOscillator(),
      gain = context.createGain();
    osc.frequency.value = f;
    osc.connect(gain);
    gain.connect(context.destination);
    gain.gain.setValueAtTime(0.1, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.17);
    osc.start();
    osc.stop(context.currentTime + 0.18);
  }
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dustMap = paint(96, 96, (c) => {
    for (let i = 0; i < 85; i++) {
      const angle = rand() * 2 * pi,
        r = rand() * 30;
      const x = 48 + r * Math.cos(angle),
        y = 48 + r * Math.sin(angle);
      const gradient = c.createRadialGradient(x, y, 0, x, y, 6 + 12 * rand());
      gradient.addColorStop(0, "#ffffff55");
      gradient.addColorStop(1, "#ffffff00");
      c.fillStyle = gradient;
      c.fillRect(x - 18, y - 18, 36, 36);
    }
  });
  const puffs = Array.from({ length: 16 }, () => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: dustMap, color: 0xe0cdb3, transparent: true, depthWrite: false }),
    );
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, velocity: new T.Vector3(), life: 0, duration: 0, size: 0, opacity: 0 };
  });
  let nextPuff = 0;
  function touchdown(x: number, y: number, z: number, yaw: number, speed: number, force: number) {
    if (reducedMotion || rain.visible || snow.visible) return;
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    for (let i = 0; i < 4 + Math.round(force * 7); i++) {
      const puff = puffs[nextPuff++ % puffs.length],
        { sprite } = puff;
      const side = i % 2 ? 1 : -1,
        truck = i % 4 < 2 ? -0.26 : 0.26;
      const px = x + sin * truck + cos * side * 0.09,
        pz = z + cos * truck - sin * side * 0.09;
      const height = terrain(px, pz);
      sprite.position.set(px, (Math.abs(height - y) < 0.35 ? height : y) + 0.06, pz);
      sprite.material.rotation = rand() * pi * 2;
      sprite.visible = true;
      const out = side * (0.35 + rand() * 1.25) * force,
        back = speed * (0.025 + rand() * 0.085);
      puff.velocity.set(
        cos * out + sin * back,
        0.15 + rand() * 0.65 * force,
        cos * back - sin * out,
      );
      puff.life = puff.duration = 0.32 + rand() * 0.4;
      puff.size = (0.38 + rand() * 0.64) * (0.45 + force);
      puff.opacity = (0.28 + 0.32 * rand()) * force;
    }
  }
  function driftDust(dt: number) {
    for (const puff of puffs) {
      const { sprite, velocity } = puff;
      if (!sprite.visible) continue;
      puff.life = Math.max(0, puff.life - dt);
      const t = 1 - puff.life / puff.duration;
      sprite.visible = puff.life > 0;
      sprite.position.addScaledVector(velocity, dt);
      sprite.position.x += trees.direction.x * breeze * t * dt;
      sprite.position.z += trees.direction.y * breeze * t * dt;
      velocity.multiplyScalar(Math.exp(-2.4 * dt));
      sprite.material.opacity = puff.opacity * (1 - t) ** 2 * (1 - 0.64 * dusk.value);
      const size = puff.size * (0.21 + Math.sqrt(t));
      sprite.scale.set(size, size * 0.72, 1);
    }
  }
  const motion = ride(
    terrain,
    obstacles,
    (name, add) => {
      score += add;
      points(score);
      tone(add ? 350 : 86);
      message(name + (add ? " +" + add : ""));
      clearTimeout(toast);
      toast = window.setTimeout(() => message(""), 950);
    },
    touchdown,
  );
  // Pool short-lived sparks rather than allocating on each grind contact.
  const sparks = new T.BufferGeometry(),
    sparkPositions = new T.BufferAttribute(new Float32Array(36 * 6), 3).setUsage(
      T.DynamicDrawUsage,
    );
  sparks.setAttribute("position", sparkPositions);
  const trail = new T.LineSegments(
    sparks,
    new T.LineBasicMaterial({
      color: 0xffbc4a,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  trail.frustumCulled = false;
  scene.add(trail);
  const bits = Array.from({ length: 36 }, () => ({
    life: 0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
  }));
  function grindSparks(dt: number) {
    const { x, y, z, yaw, speed, rail } = motion.p;
    let count = 0;
    for (const b of bits) {
      if (b.life <= 0 && rail && Math.abs(speed) > 1.2) {
        b.life = 0.07 + rand() * 0.23;
        b.x = x;
        b.y = y + 0.06;
        b.z = z;
        b.vx = (rand() - 0.5) * 3;
        b.vy = rand() * 2;
        b.vz = Math.cos(yaw) * speed * rand() * 0.45;
      }
      if (b.life <= 0) continue;
      sparkPositions.setXYZ(count++, b.x, b.y, b.z);
      b.life -= dt;
      b.vy -= dt * 10;
      b.x += dt * b.vx;
      b.y += dt * b.vy;
      b.z += dt * b.vz;
      sparkPositions.setXYZ(count++, b.x + 0.016 * b.vx, b.y + 0.016 * b.vy, b.z + 0.016 * b.vz);
    }
    trail.visible = count > 0;
    sparks.setDrawRange(0, count);
    sparkPositions.needsUpdate = true;
  }
  function reset() {
    animateBody = bodyMotion();
    motion.reset();
    cameraYaw = cameraHeight = clearance = 0;
    for (const puff of puffs) puff.sprite.visible = false;
    held.clear();
    message("");
  }
  const skills: Record<string, string> = {
    Space: "Ollie",
    KeyF: "Kickflip",
    KeyG: "Shove-it",
    KeyH: "Heelflip",
    KeyJ: "Tre flip",
    KeyK: "360 spin",
  };
  function press(key: string, on: boolean) {
    if (!on) {
      held.delete(key);
      return;
    }
    if (intro.locked || paused || held.has(key)) return;
    held.add(key);
    if (key === "KeyR") reset();
    if (key === "KeyE") {
      const { x, z } = motion.p;
      const i = stops.findIndex((s) => Math.hypot(x - s.x, z - s.z) < 2.4);
      if (i !== -1) {
        show(i);
        tone(600);
      }
    }
    if (skills[key]) {
      motion.jump(skills[key]);
      tone(170);
    }
  }
  function down(e: KeyboardEvent) {
    if (
      !paused &&
      !intro.locked &&
      ["Space", "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].includes(e.code)
    )
      e.preventDefault();
    if (!e.repeat) press(e.code, true);
  }
  function up(e: KeyboardEvent) {
    press(e.code, false);
  }
  function clear() {
    held.clear();
  }
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", clear);
  const labels = Array.from(world.children) as HTMLElement[];
  const pads = labels.map(() => 65);
  const labelObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const label = entry.target as HTMLElement;
      if (label.offsetWidth) pads[labels.indexOf(label)] = label.offsetWidth / 2 + 10;
    }
  });
  labels.forEach((l) => labelObserver.observe(l));
  let width = 0,
    height = 0;
  let quality = 1,
    frames = 0,
    elapsed = 0,
    clearance = 0;
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.6, Math.sqrt(2450000 / Math.max(1, width * height))) * quality,
    );
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = 51 + Math.max(0, 1 - camera.aspect) * 22;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);
  function terrain(x: number, z: number) {
    if (z < 0 && z > -6 && Math.abs(x) > 3.5 && Math.abs(x) < 9) {
      const t = (6.4 - Math.sqrt(6.4 ** 2 - 7.6 * (Math.min(8, Math.abs(x)) - 3.5))) / 3.8;
      return 2.2 * t * t;
    }
    for (const r of ramps) {
      const u = (x - r.x) * Math.cos(r.a) - (z - r.z) * Math.sin(r.a),
        v = (x - r.x) * Math.sin(r.a) + (z - r.z) * Math.cos(r.a);
      if (Math.abs(u) < r.w / 2 && Math.abs(v) < r.d / 2) return r.h * ((v * 2) / r.d) ** 2;
    }
    if (Math.abs(x) > 3 && Math.abs(x) < 7 && z < -8.78 && z > -14.15)
      return Math.min(1.4, Math.ceil((-z - 8.78) / 0.45) * 0.2);
    return featureHeight(x, z);
  }
  let last = performance.now(),
    frame = 0;
  const hit = (a: string, b: string) => Number(held.has(a) || held.has(b));
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (paused) return;
    elapsed += dt;
    frames++;
    if (elapsed > 2) {
      const fps = frames / elapsed;
      const next = T.MathUtils.clamp(quality + (fps < 44 ? -0.1 : fps > 57 ? 0.05 : 0), 0.65, 1);
      if (next !== quality) {
        quality = next;
        resize();
      }
      elapsed = frames = 0;
    }
    const steer = hit("ArrowLeft", "KeyA") - hit("ArrowRight", "KeyD"),
      drive = hit("ArrowUp", "KeyW") - hit("ArrowDown", "KeyS");
    if (intro.locked) intro.advance(dt);
    else motion.update(dt, drive, steer);
    const { x, y, z, yaw, speed, grounded, pitch, roll } = motion.p;
    breeze = trees.update(dt);
    pose(now, dt, intro.locked ? 0 : drive, intro.locked ? 0 : steer);
    grindSparks(dt);
    driftDust(dt);
    const floor = terrain(x, z);
    shadow.position.set(x, floor + 0.027, z);
    shadow.rotation.set(grounded ? pitch : 0, player.rotation.y, grounded ? roll : 0, "YXZ");
    shadow.rotateX(-pi / 2);
    shadow.material.opacity = Math.max(0.19, 1 - (y - floor) * 0.58);
    const narrow = Math.max(0, 1 - camera.aspect);
    cameraYaw = T.MathUtils.damp(cameraYaw, yaw, 6, dt);
    cameraHeight = T.MathUtils.damp(cameraHeight, y * (grounded ? 1 : 0.72), 8, dt);
    const distance = 5.36 + narrow * 2.35 + Math.abs(speed) * 0.06;
    // Sample the sightline against actual park geometry instead of hiding the landing surface.
    let raise = 0;
    const focus = y + 1.04,
      normalHeight = 2.54 + cameraHeight + narrow * 1.23 + Math.abs(speed) * 0.04;
    for (let j = 1; j <= 22; j++) {
      const f = j / 22;
      const top = terrain(
        x + distance * f * Math.sin(cameraYaw),
        z + distance * f * Math.cos(cameraYaw),
      );
      raise = Math.max(raise, focus + (top + 0.34 - focus) / f - normalHeight);
    }
    clearance = T.MathUtils.damp(clearance, Math.min(5, raise), raise > clearance ? 18 : 5, dt);
    camera.position.set(
      x + distance * Math.sin(cameraYaw),
      normalHeight + clearance,
      z + distance * Math.cos(cameraYaw),
    );
    camera.rotation.set(
      -0.144 - narrow * 0.08 - Math.atan2(clearance, distance) * 0.87,
      cameraYaw,
      0,
      "YXZ",
    );
    intro.frame(dt, breeze);
    air.update(dt, breeze, trees.direction, rain.visible || snow.visible, 1 - dusk.value);
    sunlight.position.copy(camera.position).addScaledVector(solarDirection, 74);
    precipitation(x, z, dt);
    camera.updateMatrixWorld();
    horizon.position.copy(camera.position);
    horizon.position.y += 25;
    for (const flag of streamers) {
      const pos = flag.geometry.attributes.position,
        uv = flag.geometry.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i),
          v = 1 - uv.getY(i);
        pos.setZ(
          i,
          -17.4 +
            u * 4.5 +
            v *
              (0.16 +
                breeze * 0.13 * Math.sin(26 * u + now * 0.0028) +
                0.064 * Math.cos(87 * u + now * 0.0035)),
        );
      }
      pos.needsUpdate = true;
      flag.geometry.computeVertexNormals();
    }
    if (!intro.locked)
      stops.forEach((s, i) => {
        const label = labels[i],
          high = i === 1 || i === 2;
        const v = new T.Vector3(s.x, high ? 2.7 : 1.16, s.z).project(camera);
        const pad = pads[i];
        label.style.display =
          v.z > 1 || v.z < 0 || Math.abs(v.x) > Math.max(1.2, 1.25 / camera.aspect)
            ? "none"
            : "flex";
        label.style.left = T.MathUtils.clamp(((1 + v.x) * width) / 2, pad, width - pad) + "px";
        label.style.top =
          ((1 - v.y) * height) / 2 + (camera.aspect < 1 ? (high ? 55 : 85) : 0) + "px";
      });
    dot.style.left = 50 + x * mapScale + "%";
    dot.style.top = 50 + z * mapScale + "%";
    dot.style.transform = `translate(-50%,-50%) rotate(${-yaw - pi / 4}rad)`;
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(draw);
  return {
    press,
    enter() {
      intro.enter();
      tone(290);
    },
    title() {
      reset();
      intro.reset();
    },
    hover: intro.hover,
    climate,
    reset,
    pause(value: boolean) {
      paused = value;
      clear();
    },
    audio(value: boolean) {
      enabled = value;
      if (value) {
        context ??= new AudioContext();
        context.resume();
        tone(520);
      }
    },
    destroy() {
      live = false;
      labelObserver.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      clearTimeout(toast);
      context?.close();
      scene.traverse((node) => {
        if (node instanceof T.Mesh) {
          node.geometry.dispose();
          node.material.map?.dispose();
          node.material.dispose();
        }
      });
      sparks.dispose();
      dustMap.dispose();
      for (const puff of puffs) puff.sprite.material.dispose();
      trail.material.dispose();
      particles.dispose();
      rain.material.dispose();
      snow.material.dispose();
      night.dispose();
      halo.dispose();
      glow.dispose();
      occlusion.dispose();
      trees.dispose();
      air.dispose();
      sunDisc.dispose();
      sunlight.material.dispose();
      intro.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
