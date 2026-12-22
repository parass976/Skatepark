import * as T from "three";

// The grid and the skater share a ground plane, so the ring stays in perspective
// as the camera pulls out and the skatepark comes into view.
export default function launch(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  park: T.Group,
  player: T.Group,
  shadow: T.Mesh<T.BufferGeometry, T.Material>,
  onReady: () => void,
  floor: T.Mesh<T.BufferGeometry, T.Material>,
  plaza: T.Texture,
  dusk: { value: number },
  overcast: { value: number },
) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const uniforms = {
    radius: { value: 0 },
    time: { value: 0 },
    progress: { value: 0 },
    hover: { value: 0 },
    fade: { value: 1 },
    ripple: { value: 1 },
  };
  const concrete = floor.material;
  const catcher = new T.ShadowMaterial({ color: 0x140e1a, opacity: 0.61, depthWrite: false });
  const backdrop = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        plaza: { value: plaza },
        dusk,
        overcast,
        aspect: { value: 1 },
        clock: uniforms.time,
        breeze: { value: 0 },
        drift: { value: 0 },
      },
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: `varying vec2 v;uniform float aspect,dusk,overcast,clock,drift,breeze;uniform sampler2D plaza;
    void main(){
      vec2 fit=min(vec2(aspect/1.778,1.778/aspect),vec2(1.));
      vec2 uv=(v-.5)*fit*(.954+.015*cos(clock*.26))+.5;
      uv.x+=drift-.13*(1.-fit.x);
      float canopy=smoothstep(.53,.75,uv.y)*(1.-smoothstep(.04,.13,uv.x)+1.-smoothstep(.013,.047,abs(uv.x-.34))+smoothstep(.92,1.,uv.x));
      uv.x+=canopy*breeze*(.005*sin(clock*1.8+uv.y*5.)+.0017*sin(uv.y*55.+clock*4.));
      vec3 sky=texture2D(plaza,uv).rgb;
      float haze=exp(-length((uv-vec2(.137,.77))*vec2(1.78,1.))*4.);
      sky+=haze*vec3(.29,.085,.022);
      sky=mix(sky,vec3(dot(sky,vec3(.3,.55,.15)))*vec3(.78,.87,1.08),overcast*.65);
      sky=mix(sky,sky*vec3(.08,.21,.57)+pow(sky,vec3(4.))*.26,dusk);
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  backdrop.renderOrder = -100;
  backdrop.frustumCulled = false;
  scene.add(backdrop);
  // The flash bridges the photographic opening and the playable scene.
  const flare = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { amount: { value: 0 } },
      vertexShader: `void main(){gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `uniform float amount;void main(){gl_FragColor=vec4(1.,.89,.73,amount);}`,
    }),
  );
  flare.renderOrder = 100;
  flare.frustumCulled = false;
  scene.add(flare);
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 ground;
 void main(){vec4 p=modelMatrix*vec4(position,1.);ground=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec2 ground;
 uniform float radius,time,progress,hover,fade,ripple;
 void main(){
  float delta=abs(length(ground)-radius);
  float angle=fract(atan(ground.x,-ground.y)/6.2831853+1.);
  float arc=smoothstep(angle-.002,angle+.002,progress);
  float tracer=pow(max(0.,cos(angle*6.2831853-time*2.5)),16.);
  float glow=.34+.06*sin(time*2.)+.29*hover+.65*tracer;
  float alpha=(glow*exp(-delta*12.)+.47*(1.-smoothstep(.008,.018,delta)))*arc;
  float wave=abs(length(ground)-.16-2.5*ripple);
  alpha+=.88*(1.-ripple)*exp(-wave*23.);
  gl_FragColor=vec4(1.,.68,.28,alpha*fade);
  #include <colorspace_fragment>
 }`,
  });
  const grid = new T.Mesh(new T.PlaneGeometry(240, 240), material);
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = 0.006;
  grid.renderOrder = -1;
  scene.add(grid);
  const key = new T.PointLight(0xffd4af, 0, 6),
    rim = new T.PointLight(0xffad54, 0, 5);
  key.position.set(1.7, 2.8, 1.35);
  rim.position.set(-1.2, 2.1, -1.2);
  scene.add(key, rim);
  let time = 0,
    opening = 0,
    leaving = false,
    reveal = 0,
    ready = false,
    hovered = false,
    progress = 0,
    active = true;
  // Drive the real board and rider pose without advancing gameplay or awarding tricks.
  const stunt = { phase: 0, crouch: 0, speed: 0 };
  function advance(dt: number) {
    if (!active) return;
    time += dt;
    if (progress === 1) opening += dt;
    if (leaving) reveal += dt;
    if (reduced) return;
    const beat = leaving ? reveal : opening;
    stunt.phase = T.MathUtils.clamp((beat - 0.26) / 0.62, 0, 1);
    const bend = (at: number, duration: number) =>
      Math.sin(Math.PI * T.MathUtils.clamp((beat - at) / duration, 0, 1));
    stunt.crouch = 0.23 * bend(0, 0.26) + 0.19 * bend(0.88, 0.28);
    stunt.speed = leaving ? 0 : 8 * (1 - T.MathUtils.clamp(opening / 1.12, 0, 1)) ** 2;
    uniforms.ripple.value = beat < 0.88 ? 1 : Math.min(1, (beat - 0.88) / 0.8);
  }
  function reset() {
    active = grid.visible = true;
    time = opening = reveal = 0;
    leaving = hovered = false;
    ready = false;
    park.visible = false;
  }
  function frame(dt: number, breeze: number) {
    if (!active) return;
    backdrop.material.uniforms.breeze.value = breeze;
    const u = uniforms;
    const start = reduced ? 1 : T.MathUtils.smootherstep(opening, 0, 1.12);
    const zoom = reduced ? Number(leaving) : T.MathUtils.smootherstep(reveal, 0, 1.85);
    if (!ready && progress === 1 && (reduced || opening >= 0.88)) {
      ready = true;
      onReady();
    }
    u.time.value = reduced ? 0 : time;
    u.progress.value = Math.min(progress, reduced ? 1 : time * 1.4);
    u.hover.value = T.MathUtils.damp(u.hover.value, Number(hovered), 7, dt);
    u.radius.value = 1.17 * (0.58 + 0.42 * start) + zoom ** 2 * 35;
    u.fade.value = 1 - T.MathUtils.smoothstep(zoom, 0.19, 0.85);
    const offset = 1 - zoom;
    park.visible = zoom > 0.34;
    backdrop.visible = !park.visible;
    floor.material = park.visible ? concrete : catcher;
    backdrop.material.uniforms.aspect.value = camera.aspect;
    backdrop.material.uniforms.drift.value = reduced ? 0 : 0.008 * Math.sin(time * 0.6);
    flare.material.uniforms.amount.value =
      1 - T.MathUtils.smoothstep(Math.abs(zoom - 0.34), 0.07, 0.34);
    flare.visible = flare.material.uniforms.amount.value > 0;

    key.intensity = offset * 3.1;
    rim.intensity = offset * 12;
    const portrait = camera.aspect < 0.9;
    const distance = Math.max(1, 0.52 / camera.aspect, portrait ? 1.22 : 1) * (1.18 - 0.18 * start);
    const swing = reduced ? 0 : Math.sin(time * 0.6) * 0.07;
    const sweep = reduced ? 0 : Math.sin(zoom * Math.PI);
    const angle = (swing + 0.47 * (1 - start)) * offset + 0.38 * sweep;
    const jump = 4 * stunt.phase * (1 - stunt.phase);
    const camRadius = T.MathUtils.lerp(camera.position.z, 5.35 * distance, offset) + 1.6 * sweep;
    camera.position.y = T.MathUtils.lerp(
      camera.position.y,
      (1.22 - 0.47 * (1 - start) + 0.34 * jump) * distance,
      offset,
    );
    camera.position.x = camRadius * Math.sin(angle);
    camera.position.z = camRadius * Math.cos(angle);
    camera.position.y += 1.35 * sweep;
    camera.rotation.x =
      T.MathUtils.lerp(camera.rotation.x, -0.056 + 0.08 * (1 - start), offset) - 0.16 * sweep;
    camera.rotation.y = angle;
    camera.fov = T.MathUtils.lerp(51 + Math.max(0, 1 - camera.aspect) * 22, 33, offset);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = portrait ? 0 : 0.27 * offset;
    camera.projectionMatrix.elements[9] = portrait ? 0.18 * offset : 0;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const approach = reduced ? 0 : 1 - Math.min(1, opening / 1.12);
    player.position.x -= 3 * approach ** 3;
    player.position.y += 0.55 * jump;
    player.rotation.y += offset * (-1.51 + swing * 0.5 - 0.52 * (1 - start));
    shadow.position.x = player.position.x;
    shadow.material.opacity *= 1 - 0.72 * jump;
    shadow.rotation.y = player.rotation.y;
    player.visible = shadow.visible = progress === 1;
    if (zoom === 1) {
      active = false;
      grid.visible = false;
      park.scale.y = 1;
    }
  }
  reset();
  return {
    advance,
    stunt,
    frame,
    reset,
    dispose() {
      plaza.dispose();
      concrete.dispose();
      catcher.dispose();
    },
    load(value: number) {
      progress = value;
    },
    get locked() {
      return active;
    },
    hover(value: boolean) {
      hovered = value;
    },
    enter() {
      if (ready && !leaving) leaving = true;
    },
  };
}
