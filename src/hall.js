// The automation hall: pillars of punched paper tape on both sides, with work items
// travelling from chaos (front) through an agent, a row of robots and a door
// where a person decides. Everything is lit analytically in the shaders, so
// there are no render targets or post-processing passes.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color,
  DoubleSide, FrontSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  PerspectiveCamera, PlaneGeometry, Points, Quaternion, Scene, ShaderMaterial,
  Vector3, WebGLRenderer, Euler,
} from 'three';

const ITEMS = 12;
const Z_START = 5;
const Z_AGENT = -8;
const Z_ROBOTS = [-19, -23, -27];
const Z_DOOR = -42;
const PANEL_STEP = 2.05;

const AGENT = new Color(0.42, 0.33, 1.0);
const ROBOT = new Color(1.0, 0.36, 0.06);
const PERSON = new Color(1.0, 0.83, 0.6);
const RAW = new Color(0.62, 0.68, 0.78);
const FAULT = new Color(1.0, 0.16, 0.3);

const common = /* glsl */ `
  #define ITEMS ${ITEMS}
  uniform float uTime, uDoor, uDoorPower, uQuiet;
  uniform vec3 uItemPos[ITEMS];
  uniform vec3 uItemCol[ITEMS];
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  // Colour of the hall by depth: steel, then agent violet, robot amber, human white.
  vec3 zone(float z){
    vec3 raw = vec3(.40,.47,.60), agent = vec3(.40,.30,1.), robot = vec3(1.,.40,.08), person = vec3(1.,.80,.56);
    vec3 c = mix(raw, agent, smoothstep(0., -7., z));
    c = mix(c, robot, smoothstep(-11., -18., z));
    return mix(c, person, smoothstep(-30., -39., z));
  }
  vec3 finish(vec3 c, vec2 fc){
    c = 1. - exp(-c * 1.25);
    c = pow(c, vec3(1. / 2.2));
    c = mix(c, c * c * (3. - 2. * c), .85);
    return c + (hash(fc + fract(uTime)) - .5) / 140.;
  }
`;

const panelVert = /* glsl */ `
  attribute vec3 aInfo; // height, seed, side
  uniform float uMirror;
  varying vec3 vW; varying vec3 vN; varying vec2 vP; varying vec3 vInfo; varying float vFace;
  void main(){
    vec3 p = position; p.y = (p.y + .5) * aInfo.x;
    vP = vec2(p.x * aInfo.z, p.y); vInfo = aInfo;
    vFace = abs(normal.z);
    vec4 w = instanceMatrix * vec4(p, 1.);
    w.y *= uMirror;
    vW = w.xyz; vN = mat3(instanceMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const panelFrag = /* glsl */ `
  ${common}
  uniform float uMirror;
  varying vec3 vW; varying vec3 vN; varying vec2 vP; varying vec3 vInfo; varying float vFace;
  void main(){
    vec3 N = normalize(vN);
    vec3 toCam = cameraPosition - vW; float dist = length(toCam);
    if (dot(N, toCam) < 0.) N = -N;
    float up = abs(vW.y);
    vec3 zc = zone(vW.z);
    float bay = .55 + .45 * sin(vInfo.y * 40. + uTime * .35);
    float wave = pow(.5 + .5 * sin(vW.z * .30 + uTime * 1.1), 5.);

    // Light leaking in from behind the neighbouring card, strongest on the outer edge.
    float outer = clamp(vP.x / 2.5 + .5, 0., 1.);
    float gap = pow(outer, 3.) * exp(-up * .13);
    vec3 col = vec3(.0035, .0038, .005);
    col += zc * gap * (.22 + .62 * bay + .8 * wave) * vFace;
    // Thin inner edge catches the light from the door.
    float edgeFace = 1. - vFace;
    vec3 dl = vec3(0., 3., ${Z_DOOR.toFixed(1)}) - vW;
    col += edgeFace * vec3(1., .66, .36) * uDoorPower * (.10 + 1.5 / (1. + dot(dl, dl) * .008)) * exp(-up * .12);
    col += edgeFace * zc * .07;

    col *= 1. - uQuiet * .75 * edgeFace;
    // Work items light the pillars as they pass.
    float near = 0.;
    for (int i = 0; i < ITEMS; i++){
      vec3 L = uItemPos[i] - vec3(vW.x, up, vW.z);
      float d2 = dot(L, L);
      float nl = max(dot(N, L * inversesqrt(d2)), 0.) * .8 + .2;
      float a = 1. / (1. + d2 * .34);
      col += uItemCol[i] * nl * a * .10;
      near += a * a * 3.;
    }

    // Punched paper tape: eight data channels and a fine sprocket track, running upwards.
    // Holes fade to their average with distance to avoid shimmer.
    const float PITCH = .17;
    vec2 g = vec2(vP.x + 1.02, vP.y - uTime * (.10 + .12 * vInfo.y)) / PITCH;
    vec2 id = floor(g); vec2 f = (fract(g) - .5) * PITCH;
    float lane = step(-.5, id.x) * step(id.x, 8.5);
    float sprocket = step(abs(id.x - 5.), .1);
    float on = max(step(.56, hash(id + floor(vInfo.y * 991.))) * (1. - sprocket), sprocket) * lane;
    float sd = length(f) - mix(.052, .022, sprocket);
    float aa = fwidth(vP.y) * .9 + .0006;
    float hole = (1. - smoothstep(-aa, aa, sd)) * on;
    hole = mix(hole, .12 * lane, smoothstep(13., 30., dist)) * vFace;
    float tw = .55 + .45 * sin(uTime * (.4 + hash(id) * 1.3) + hash(id.yx) * 6.28);
    float lum = (.16 * bay + 1.6 * wave * tw + near * 1.6) * exp(-up * .15);
    float front = mix(.42, 1., smoothstep(4., 13., dist)); // keep the nearest tape quiet behind the text
    lum *= 1. - uQuiet * .8;
    col += (zc + .10) * hole * lum * 3. * front;

    col *= 1. - smoothstep(7., 13., up) * .9;
    float fog = exp(-dist * .020);
    col = mix(zc * .010 * uDoorPower, col, fog);
    if (uMirror < 0.) col *= exp(-up * .42) * .95;
    gl_FragColor = vec4(finish(col, gl_FragCoord.xy), 1.);
  }
`;

const floorVert = /* glsl */ `
  varying vec3 vW;
  void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const floorFrag = /* glsl */ `
  ${common}
  varying vec3 vW;
  void main(){
    vec3 toCam = cameraPosition - vW; float dist = length(toCam);
    float graz = 1. - clamp(toCam.y / dist, 0., 1.);
    vec3 col = vec3(.002, .0022, .003);
    for (int i = 0; i < ITEMS; i++){
      vec3 L = uItemPos[i] - vW; float d2 = dot(L, L);
      col += uItemCol[i] * (.16 / (1. + d2 * 1.5) + .02 / (1. + d2 * .2));
    }
    // Light thrown forward through the open door, widening towards the camera.
    float dz = vW.z - (${Z_DOOR.toFixed(1)});
    float half_ = .25 + uDoor * 1.9 + dz * (.035 + .05 * uDoor);
    float beam = (1. - smoothstep(half_ * .55, half_ * 1.25 + .15, abs(vW.x))) * exp(-dz * .055);
    col += vec3(1., .74, .46) * beam * uDoorPower * (.25 + .9 * uDoor);
    // Two fine guide rails.
    float rail = abs(abs(vW.x) - 1.55); float aa = fwidth(vW.x) * 1.1 + .004;
    col += zone(vW.z) * (1. - smoothstep(.006, .006 + aa, rail)) * .10 * exp(-dist * .05);
    float tile = fract(vW.z / 2.35); float ta = fwidth(vW.z / 2.35) * 1.2;
    col *= 1. - .35 * (1. - smoothstep(.0, .012 + ta, min(tile, 1. - tile))) * exp(-dist * .08);
    col *= exp(-dist * .008);
    float refl = mix(.10, .62, pow(graz, 5.));
    gl_FragColor = vec4(finish(col, gl_FragCoord.xy), 1. - refl);
  }
`;

const cardVert = /* glsl */ `
  attribute vec4 aTint; // rgb, punched 0..1
  attribute float aSeed;
  uniform float uMirror;
  varying vec2 vUv2; varying vec4 vTint; varying float vSeed; varying float vDist; varying float vUp;
  void main(){
    vUv2 = uv; vTint = aTint; vSeed = aSeed;
    vec4 w = instanceMatrix * vec4(position, 1.);
    vUp = w.y; w.y *= uMirror;
    vDist = length(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const cardFrag = /* glsl */ `
  ${common}
  uniform float uMirror;
  varying vec2 vUv2; varying vec4 vTint; varying float vSeed; varying float vDist; varying float vUp;
  void main(){
    vec2 size = vec2(1.15, .62);
    vec2 p = (vUv2 - .5) * size;
    // Rounded card with the classic clipped corner.
    vec2 b = size * .5 - .05;
    float sd = length(max(abs(p) - b, 0.)) - .04;
    sd = max(sd, dot(p - vec2(-size.x * .5 + .13, size.y * .5), vec2(-.7071, .7071)));
    float aa = fwidth(sd) + .0005;
    float body = 1. - smoothstep(-aa, aa, sd);
    if (body < .01) discard;
    float rim = 1. - smoothstep(.0, .016 + aa, abs(sd + .012));
    vec2 cell = vec2(.074, .118);
    vec2 g = (p + vec2(.48, .24)) / cell; vec2 id = floor(g); vec2 f = (fract(g) - .5) * cell;
    vec2 q = abs(f) - vec2(.013, .034); float h = max(q.x, q.y); float ha = fwidth(h) + .0005;
    float inside = step(0., g.x) * step(g.x, 13.) * step(0., g.y) * step(g.y, 4.);
    float on = step(hash(id + vSeed * 77.), .5) * step(id.x / 13., vTint.a);
    float hole = (1. - smoothstep(-ha, ha, h)) * on * inside;
    vec3 tint = vTint.rgb;
    vec3 col = tint * (.16 + .26 * vUv2.y) + tint * rim * 2.4 + (tint * 1.3 + .6) * hole * 2.;
    float fog = exp(-vDist * .012);
    col *= fog;
    if (uMirror < 0.) col *= .55 * exp(-vUp * .3);
    gl_FragColor = vec4(finish(col, gl_FragCoord.xy), body * .96);
  }
`;

const glowVert = /* glsl */ `
  attribute vec4 aTint;
  varying vec2 vUv2; varying vec3 vC;
  void main(){
    vUv2 = uv - .5; vC = aTint.rgb;
    vec4 mv = viewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
    mv.xy += position.xy * 3.6;
    gl_Position = projectionMatrix * mv;
  }
`;
const glowFrag = /* glsl */ `
  varying vec2 vUv2; varying vec3 vC;
  void main(){ float d = length(vUv2 * vec2(1., 1.25)) * 2.; float a = pow(max(1. - d, 0.), 2.6); gl_FragColor = vec4(vC * a * .34, 1.); }
`;

const doorFrag = /* glsl */ `
  ${common}
  varying vec2 vUv2;
  void main(){
    vec2 p = vUv2;
    float core = 1. - smoothstep(.05, .7, p.y) * .85;
    vec3 c = mix(vec3(1., .62, .30), vec3(1., .95, .86), smoothstep(0., .55, uDoorPower * core));
    gl_FragColor = vec4(c * (.35 + .75 * min(uDoorPower, 1.)) * core, 1.);
  }
`;
const haloFrag = /* glsl */ `
  ${common}
  varying vec2 vUv2;
  void main(){
    vec2 p = (vUv2 - .5) * 2.;
    float w = .035 + .22 * uDoor;
    float dx = max(abs(p.x) - w * .6, 0.); float dy = max(abs(p.y + .12) - .42, 0.);
    float d = sqrt(dx * dx + dy * dy);
    float a = exp(-d * 7.) * .42 + exp(-d * 2.6) * .16;
    a *= smoothstep(1., .55, abs(p.x)) * smoothstep(1., .6, abs(p.y));
    a += (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 160.;
    gl_FragColor = vec4(vec3(1., .66, .36) * a * uDoorPower * (.35 + .65 * uDoor), 1.);
  }
`;
const planeVert = /* glsl */ `
  varying vec2 vUv2;
  void main(){ vUv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

const leafFrag = /* glsl */ `
  ${common}
  varying vec3 vW; varying vec3 vN;
  void main(){
    vec3 N = normalize(vN); float d = abs(vW.x);
    float inner = exp(-max(d - uDoor * 1.95, 0.) * 2.4);
    vec3 col = vec3(.004, .0038, .004) + vec3(1., .55, .25) * inner * .05 * uDoorPower;
    if (abs(N.x) > .5) col = vec3(1., .62, .32) * .8 * uDoorPower;
    for (int i = 0; i < ITEMS; i++){ vec3 L = uItemPos[i] - vW; col += uItemCol[i] * .16 / (1. + dot(L, L) * .5); }
    float fog = exp(-length(cameraPosition - vW) * .012);
    gl_FragColor = vec4(finish(col * fog, gl_FragCoord.xy), 1.);
  }
`;
const solidVert = /* glsl */ `
  varying vec3 vW; varying vec3 vN;
  void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }
`;

const orbVert = /* glsl */ `
  attribute vec3 aDir; attribute float aRnd;
  uniform float uTime, uPx;
  varying float vA; varying float vR;
  void main(){
    vec3 d = aDir;
    float n = sin(d.x * 4.1 + uTime * .9) * sin(d.y * 3.7 - uTime * .7) * sin(d.z * 4.6 + uTime * .5);
    float shell = mix(.55, 1., step(.28, aRnd));
    float r = 1.55 * shell * (1. + .24 * n);
    float s = sin(uTime * .22), c = cos(uTime * .22);
    vec3 p = vec3(d.x * c - d.z * s, d.y, d.x * s + d.z * c) * r;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    float dist = -mv.z;
    vA = (.28 + .72 * smoothstep(-.4, .7, n)) * smoothstep(.15, 1.6, dist); vR = aRnd;
    gl_PointSize = clamp(uPx * (.016 + .022 * aRnd * aRnd) / dist, 1., 14.);
    gl_Position = projectionMatrix * mv;
  }
`;
const orbFrag = /* glsl */ `
  varying float vA; varying float vR;
  void main(){
    float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(1. - d, 0.), 1.4);
    gl_FragColor = vec4(mix(vec3(.36, .26, 1.), vec3(.74, .78, 1.), vR * vR) * a * vA * .9, 1.);
  }
`;
const dustVert = /* glsl */ `
  attribute float aRnd; uniform float uTime, uPx; varying float vA;
  void main(){
    vec3 p = position;
    p.y = mod(p.y + uTime * (.05 + .08 * aRnd), 6.);
    p.x += sin(uTime * .3 + aRnd * 30.) * .4;
    vec4 mv = modelViewMatrix * vec4(p, 1.); float dist = -mv.z;
    vA = smoothstep(.6, 3., dist) * smoothstep(34., 8., dist) * smoothstep(0., .7, p.y) * smoothstep(6., 4.5, p.y);
    gl_PointSize = clamp(uPx * .012 / dist, 1., 5.);
    gl_Position = projectionMatrix * mv;
  }
`;
const dustFrag = /* glsl */ `
  varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .78, .55) * max(1. - d, 0.) * vA * .30, 1.); }
`;
const barVert = /* glsl */ `
  varying vec2 vUv2; varying float vDist;
  void main(){ vUv2 = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vDist = -mv.z; gl_Position = projectionMatrix * mv; }
`;
const barFrag = /* glsl */ `
  uniform float uPulse; varying vec2 vUv2; varying float vDist;
  void main(){
    vec2 p = abs(vUv2 - .5) * 2.;
    float line = exp(-p.y * 22.) * 1.2 + exp(-p.y * 4.) * .16 * (1. - p.y);
    float ends = smoothstep(1., .86, p.x);
    gl_FragColor = vec4(vec3(1., .50, .15) * line * ends * (.35 + uPulse) * exp(-vDist * .012) * smoothstep(.3, 1.6, vDist), 1.);
  }
`;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
// Small seeded generator so the hall looks the same on every visit.
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function createHall(canvas, { reducedMotion = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  const scene = new Scene();
  const camera = new PerspectiveCamera(46, 1, 0.1, 140);
  const rnd = seeded(7);

  const itemPos = Array.from({ length: ITEMS }, () => new Vector3());
  const itemCol = Array.from({ length: ITEMS }, () => new Vector3());
  const shared = {
    uTime: { value: 0 }, uDoor: { value: 0.1 }, uDoorPower: { value: 0.6 }, uQuiet: { value: 0 },
    uItemPos: { value: itemPos }, uItemCol: { value: itemCol }, uPx: { value: 900 },
  };
  const material = (vertexShader, fragmentShader, extra = {}, uniforms = {}) =>
    new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, ...extra });
  const glow = { blending: AdditiveBlending, transparent: true, depthWrite: false };

  // --- Punch-card panels -------------------------------------------------
  const rows = Math.floor((8 - Z_DOOR - 2) / PANEL_STEP);
  const panelGeo = new BoxGeometry(2.5, 1, 0.16);
  const info = new Float32Array(rows * 2 * 3);
  const matrices = [];
  const q = new Quaternion(), one = new Vector3(1, 1, 1);
  for (let i = 0; i < rows; i++) {
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1, k = i * 2 + s;
      const z = 8 - i * PANEL_STEP;
      const width = 3.3 + Math.sin(i * 0.36) * 0.5;
      q.setFromEuler(new Euler(0, -side * 0.62, 0));
      matrices.push(new Matrix4().compose(new Vector3(side * (width + 1.1), 0, z), q, one));
      const h = 17 + rnd();
      info.set([h, rnd(), side], k * 3);
    }
  }
  for (const mirror of [1, -1]) {
    const geo = panelGeo.clone();
    geo.setAttribute('aInfo', new InstancedBufferAttribute(info, 3));
    const mesh = new InstancedMesh(geo,
      material(panelVert, panelFrag, { side: mirror > 0 ? FrontSide : BackSide }, { uMirror: { value: mirror } }),
      matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  // --- Floor (drawn over the mirrored hall, so it reads as a reflection) --
  const floor = new Mesh(new PlaneGeometry(60, 110), material(floorVert, floorFrag, { transparent: true }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -44); floor.renderOrder = 1;
  scene.add(floor);

  // --- Work items ----------------------------------------------------------
  const tint = new InstancedBufferAttribute(new Float32Array(ITEMS * 4), 4);
  const seeds = new InstancedBufferAttribute(Float32Array.from({ length: ITEMS }, () => rnd()), 1);
  const cardGeo = new PlaneGeometry(1.15, 0.62);
  cardGeo.setAttribute('aTint', tint); cardGeo.setAttribute('aSeed', seeds);
  const cards = [1, -1].map((mirror) => {
    const mesh = new InstancedMesh(cardGeo,
      material(cardVert, cardFrag, { side: DoubleSide, transparent: true, depthWrite: mirror > 0 }, { uMirror: { value: mirror } }), ITEMS);
    mesh.frustumCulled = false; mesh.renderOrder = mirror > 0 ? 3 : 0;
    scene.add(mesh); return mesh;
  });
  const glowGeo = new PlaneGeometry(1, 1); glowGeo.setAttribute('aTint', tint);
  const halos = new InstancedMesh(glowGeo, material(glowVert, glowFrag, glow), ITEMS);
  halos.frustumCulled = false; halos.renderOrder = 2; scene.add(halos);

  const items = Array.from({ length: ITEMS }, (_, i) => ({
    s: i / ITEMS, ox: (rnd() - 0.5) * 3.4, oy: rnd() * 1.5, rx: rnd() * 6, ry: rnd() * 6, rz: rnd() * 6,
    spin: 0.25 + rnd() * 0.4, side: rnd() > 0.5 ? 1 : -1, fault: i % 6 === 2,
  }));

  // --- Agent: a thinking cloud ---------------------------------------------
  const N = 2600, dirs = new Float32Array(N * 3), rnds = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    dirs.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); rnds[i] = rnd();
  }
  const orbGeo = new BufferGeometry();
  orbGeo.setAttribute('position', new BufferAttribute(dirs, 3));
  orbGeo.setAttribute('aDir', new BufferAttribute(dirs, 3));
  orbGeo.setAttribute('aRnd', new BufferAttribute(rnds, 1));
  const orb = new Points(orbGeo, material(orbVert, orbFrag, glow));
  orb.position.set(0, 1.75, Z_AGENT); orb.frustumCulled = false; orb.renderOrder = 4; scene.add(orb);

  // --- Robots: portal frames with a scanning bar ---------------------------
  const frameMat = material(solidVert, /* glsl */ `
    ${common}
    varying vec3 vW; varying vec3 vN;
    void main(){
      vec3 col = vec3(.02, .012, .007) + vec3(1., .48, .13) * (.10 + .25 * max(-normalize(vN).z, 0.) + .10 * abs(vN.x));
      for (int i = 0; i < ITEMS; i++){ vec3 L = uItemPos[i] - vW; col += uItemCol[i] * .30 / (1. + dot(L, L) * .8); }
      float d = length(cameraPosition - vW);
      gl_FragColor = vec4(finish(col * exp(-d * .016), gl_FragCoord.xy), 1.);
    }`);
  const bars = Z_ROBOTS.map((z, i) => {
    const g = new Group(); g.position.z = z;
    for (const [w, h, x, y] of [[0.09, 4.1, -2.25, 2.05], [0.09, 4.1, 2.25, 2.05], [4.59, 0.09, 0, 4.1]]) {
      const m = new Mesh(new BoxGeometry(w, h, 0.34), frameMat); m.position.set(x, y, 0); g.add(m);
    }
    const pulse = { value: 0 };
    const bar = new Mesh(new PlaneGeometry(4.5, 0.9), material(barVert, barFrag, { ...glow, side: DoubleSide }, { uPulse: pulse }));
    bar.renderOrder = 4; g.add(bar); scene.add(g);
    return { bar, pulse, z, phase: i * 1.3 };
  });

  // --- The door -------------------------------------------------------------
  const light = new Mesh(new PlaneGeometry(4.6, 26), material(planeVert, doorFrag));
  light.position.set(0, 12.9, Z_DOOR - 0.6); scene.add(light);
  const leafMat = material(solidVert, leafFrag);
  const leaves = [-1, 1].map((side) => {
    const m = new Mesh(new BoxGeometry(9, 26, 0.3), leafMat); m.userData.side = side; m.position.set(0, 13, Z_DOOR); scene.add(m); return m;
  });
  const halo = new Mesh(new PlaneGeometry(22, 18), material(planeVert, haloFrag, glow));
  halo.position.set(0, 5, Z_DOOR + 0.4); halo.renderOrder = 2; scene.add(halo);

  // --- Dust -----------------------------------------------------------------
  const D = 260, dp = new Float32Array(D * 3), dr = new Float32Array(D);
  for (let i = 0; i < D; i++) { dp.set([(rnd() - 0.5) * 8, rnd() * 6, 8 - rnd() * 48], i * 3); dr[i] = rnd(); }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute('position', new BufferAttribute(dp, 3)); dustGeo.setAttribute('aRnd', new BufferAttribute(dr, 1));
  const dust = new Points(dustGeo, material(dustVert, dustFrag, glow)); dust.frustumCulled = false; dust.renderOrder = 4; scene.add(dust);

  // --- Animation --------------------------------------------------------------
  const state = { mode: 'hero', progress: 0, smoothProgress: 0, door: 0, doorTarget: 0, mx: 0, my: 0, smx: 0, smy: 0 };
  const m4 = new Matrix4(), pos = new Vector3(), e = new Euler(), quat = new Quaternion(), c = new Color();
  let time = 0, vw = 1, vh = 1;

  function updateItems(dt) {
    const ending = state.mode === 'ending';
    items.forEach((it, i) => {
      let x, y, z, chaos, punched, scale = 1, power = 1;
      if (ending) {
        // One approved item passes through; the rest wait in a neat line.
        z = Z_DOOR + 5.2 + i * 3; x = 0; y = 1.25 + Math.sin(time * 1.1 + i) * 0.05; chaos = 0; punched = 1;
        if (i === 0) z = mix(z, Z_DOOR - 3, smooth(0.25, 1, state.door));
        if (i > 1) { scale = 0; power = 0; }
        c.copy(PERSON);
        if (i > 0) { c.copy(ROBOT); power = 0.6; }
      } else {
        it.s += (dt * 2.1) / (Z_START - Z_DOOR); if (it.s > 1) { it.s -= 1; }
        z = mix(Z_START, Z_DOOR - 1, it.s);
        chaos = 1 - smooth(Z_AGENT + 3, Z_AGENT - 2.2, z);
        punched = smooth(Z_AGENT, Z_AGENT - 5, z) * 0.35 + smooth(Z_ROBOTS[0] + 1, Z_ROBOTS[2] - 1, z) * 0.65;
        const inCloud = Math.exp(-Math.pow((z - Z_AGENT) / 2.4, 2));
        x = it.ox * chaos * (1 - inCloud * 0.8);
        y = mix(1.25, 0.75 + it.oy, chaos) + Math.sin(time * 0.9 + i * 2.1) * 0.07;
        const detour = it.fault ? smooth(Z_ROBOTS[0] - 1, Z_ROBOTS[0] - 4, z) * (1 - smooth(Z_ROBOTS[2] - 2, Z_ROBOTS[2] - 5, z)) : 0;
        x += detour * 1.75 * it.side;
        c.copy(RAW).lerp(AGENT, smooth(Z_AGENT + 2, Z_AGENT - 2, z))
          .lerp(ROBOT, smooth(Z_ROBOTS[0] + 2.5, Z_ROBOTS[0] - 1, z))
          .lerp(FAULT, detour)
          .lerp(PERSON, smooth(Z_ROBOTS[2] - 5, Z_DOOR + 5, z));
        power = smooth(0, 0.04, it.s) * (0.72 + 0.38 * (1 - chaos));
        scale = smooth(0, 0.03, it.s) * smooth(1, 0.985, it.s);
      }
      const t = time * it.spin;
      e.set(Math.sin(it.rx + t) * 0.9 * chaos - 0.05, Math.sin(it.ry + t * 0.8) * 1.1 * chaos, Math.sin(it.rz + t * 0.6) * 0.8 * chaos);
      quat.setFromEuler(e); pos.set(x, y, z);
      m4.compose(pos, quat, one.setScalar(Math.max(scale, 0.0001)));
      cards[0].setMatrixAt(i, m4); cards[1].setMatrixAt(i, m4); halos.setMatrixAt(i, m4);
      tint.setXYZW(i, c.r * power, c.g * power, c.b * power, punched);
      itemPos[i].copy(pos); itemCol[i].set(c.r, c.g, c.b).multiplyScalar(power * 1.35);
    });
    one.setScalar(1);
    cards[0].instanceMatrix.needsUpdate = cards[1].instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true;
    tint.needsUpdate = true;
  }

  function frame(dt) {
    time += dt;
    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
    state.smoothProgress += (state.progress - state.smoothProgress) * ease;
    state.smx += (state.mx - state.smx) * ease * 0.6; state.smy += (state.my - state.smy) * ease * 0.6;
    state.door += (state.doorTarget - state.door) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 1.7));
    const p = state.smoothProgress, ending = state.mode === 'ending', tall = vh > vw;

    shared.uTime.value = time;
    updateItems(dt);

    let door, power, shiftX = 0, shiftY;
    if (ending) {
      door = 0.035 + state.door * 0.965; power = 0.75 + state.door * 0.9;
      camera.position.set(state.smx * 0.5, 2.3 + state.smy * 0.2, Z_DOOR + (tall ? 14.4 : 13.6));
      shiftX = tall ? 0 : 0.24; shiftY = tall ? -0.2 : 0.06;
    } else {
      door = 0.16 + 0.84 * smooth(0.55, 0.98, p); power = 0.55 + 0.8 * smooth(0.5, 1, p);
      const travel = p * p * (3 - 2 * p) * 0.35 + p * 0.65;
      camera.position.set(state.smx * 0.55, 2.15 + state.smy * 0.25 + Math.sin(p * Math.PI) * 0.35, mix(8.6, Z_DOOR + 8, travel));
      const beat = smooth(0.06, 0.22, p);
      shiftY = mix(tall ? 0.2 : 0.22, tall ? -0.12 : 0.04, beat);
      shiftX = tall ? 0 : -0.17 * beat;
    }
    camera.rotation.set(0, -state.smx * 0.035, 0);
    shared.uQuiet.value = ending ? 1 : 0;
    orb.visible = !ending;
    shared.uDoor.value = door; shared.uDoorPower.value = power;
    for (const l of leaves) l.position.x = l.userData.side * (4.5 + door * 1.95);
    for (const b of bars) {
      b.bar.position.y = 1.3 + Math.sin(time * 1.5 + b.phase) * 0.95;
      let near = 0; for (const ip of itemPos) near += Math.exp(-Math.pow((ip.z - b.z) / 1.1, 2));
      b.pulse.value = Math.min(near, 1.2) * 0.9;
    }
    // Lens shift keeps the columns perfectly vertical, like an architectural photo.
    camera.setViewOffset(vw, vh, shiftX * vw, -shiftY * vh, vw, vh);
    renderer.render(scene, camera);
  }

  function resize(w, h, dpr) {
    vw = w; vh = h;
    camera.fov = h > w ? 62 : 46; camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    shared.uPx.value = h * dpr * 1.2;
  }

  return {
    frame, resize, state,
    advance: (seconds) => { for (let i = 0; i < seconds * 10; i++) { time += 0.1; updateItems(0.1); } },
    dispose: () => renderer.dispose(),
  };
}
