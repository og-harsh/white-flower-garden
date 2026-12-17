import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// ==========================================
// CONFIGURATION (Yahan se customize karein)
// ==========================================
const CONFIG = {
  skyMessage: 'for you', // Sky mein fireflies se likhne wala text
  fieldSize: 160,        // Garden ka size
  grassCount: 220000,    // Grass blades (low-end device par 120000 kar sakte hain)
  flowerCount: 4400,     // Luminous white flowers
  petalCount: 900,       // Hawa mein udte hue white petals
  ambientFireflies: 1200,// Garden mein udne wali fireflies
  textFireflies: 4400,   // Crystal-clear "for you" + hearts fireflies
  mistCount: 42,         // Soft drifting moonlit ground mist
  treeCount: 75,         // Distant silhouetted valley trees
};

// ==========================================
// 1. SCENE, CAMERA, RENDERER & POST-PROCESS
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.2,
  550
);
camera.position.set(16, 20, 40);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.55, // Soft glow (fireflies & moon ke liye)
  0.65,
  0.85  // Pehle 0.68 tha — ab sirf bright fireflies glow karengi, flowers nahi
);
composer.addPass(bloomPass);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.maxPolarAngle = Math.PI * 0.485;
controls.minDistance = 4;
controls.maxDistance = 85;
controls.target.set(0, 6.5, -14);

// Ideal camera framing for "for you" + moonlit garden
const IDEAL_CAM_POS = new THREE.Vector3(0, 4.3, 19.5);
const IDEAL_TARGET = new THREE.Vector3(0, 9.6, -18.0);

// ==========================================
// 2. ROLLING HILLS TERRAIN
// ==========================================
function getTerrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z);
  const valleyMask = THREE.MathUtils.smoothstep(dist, 7, 50);
  const hills =
    Math.sin(x * 0.042) * Math.cos(z * 0.042) * 4.4 +
    Math.sin(x * 0.085 + 1.2) * Math.sin(z * 0.075 - 0.5) * 1.9 +
    Math.cos((x + z) * 0.028) * 2.6;
  return hills * valleyMask - 0.35;
}

const terrainGeo = new THREE.PlaneGeometry(
  CONFIG.fieldSize + 50,
  CONFIG.fieldSize + 50,
  140,
  140
);
terrainGeo.rotateX(-Math.PI / 2);
const posAttr = terrainGeo.attributes.position;
for (let i = 0; i < posAttr.count; i++) {
  const x = posAttr.getX(i);
  const z = posAttr.getZ(i);
  posAttr.setY(i, getTerrainHeight(x, z));
}
terrainGeo.computeVertexNormals();

const terrainMat = new THREE.ShaderMaterial({
  uniforms: {
    uNight: { value: 1.0 },
  },
  vertexShader: `
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform float uNight;
    varying vec3 vWorldPos;
    varying vec3 vNormal;

    void main() {
      vec3 moonDir = normalize(vec3(-0.34, 0.38, -0.86));
      float moonLight = max(dot(vNormal, moonDir), 0.0);

      vec3 dayGround = vec3(0.06, 0.14, 0.055);
      vec3 nightGround = vec3(0.010, 0.026, 0.036) + vec3(0.014, 0.028, 0.042) * moonLight;
      vec3 col = mix(dayGround, nightGround, uNight);

      // Subtle dark-to-horizon mist blend
      float dist = length(vWorldPos.xz);
      float fog = smoothstep(42.0, 96.0, dist);
      vec3 fogCol = mix(vec3(0.68, 0.42, 0.28), vec3(0.018, 0.036, 0.082), uNight);
      col = mix(col, fogCol, fog);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(terrainGeo, terrainMat));

// ==========================================
// 3. CUSTOM MIDNIGHT SKY SHADER (MOON, CLOUDS, MILKY WAY, SHOOTING STARS)
// ==========================================
const skyGeo = new THREE.SphereGeometry(260, 64, 40);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uNight: { value: 1.0 },
  },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uNight;
    varying vec3 vDir;

    float hash31(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise2D(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        v += amp * noise2D(p);
        p *= 2.05;
        amp *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, 0.0, 1.0);

      // Golden Sunset Palette
      vec3 sunsetHorizon = vec3(0.92, 0.48, 0.26);
      vec3 sunsetMid     = vec3(0.45, 0.26, 0.42);
      vec3 sunsetTop     = vec3(0.11, 0.14, 0.30);
      vec3 daySky = mix(sunsetHorizon, sunsetMid, smoothstep(0.0, 0.28, h));
      daySky = mix(daySky, sunsetTop, smoothstep(0.22, 0.78, h));

      // Deep Enchanted Midnight Palette
      vec3 nightHorizon = vec3(0.022, 0.044, 0.102);
      vec3 nightMid     = vec3(0.010, 0.020, 0.058);
      vec3 nightTop     = vec3(0.003, 0.006, 0.020);
      vec3 nightSky = mix(nightHorizon, nightMid, smoothstep(0.0, 0.32, h));
      nightSky = mix(nightSky, nightTop, smoothstep(0.26, 0.85, h));

      vec3 col = mix(daySky, nightSky, uNight);

      // Subtle Milky Way / Nebula Ribbon at Night
      if (uNight > 0.1 && h > 0.05) {
        vec2 mwUv = vec2(d.x * 1.4 + d.y * 0.9, d.z * 1.4 - d.y * 0.5);
        float band = exp(-pow(d.x * 0.85 - d.y * 0.65 + 0.15, 2.0) * 6.5);
        float neb = fbm(mwUv * 3.8 + vec2(1.4, -0.8));
        vec3 nebCol = mix(vec3(0.06, 0.11, 0.24), vec3(0.14, 0.10, 0.26), neb);
        col += nebCol * band * neb * 0.36 * uNight * smoothstep(0.05, 0.35, h);
      }

      // Sunset Sun Glow
      vec3 sunDir = normalize(vec3(0.35, mix(0.08, -0.25, uNight), -0.92));
      float sunDot = max(dot(d, sunDir), 0.0);
      col += vec3(1.0, 0.58, 0.28) * pow(sunDot, 12.0) * (1.0 - uNight) * 0.75;

      // Detailed Full Moon (Positioned cleanly to upper-left of "for you")
      vec3 moonDir = normalize(vec3(-0.34, mix(-0.15, 0.37, uNight), -0.86));
      float moonDot = dot(d, moonDir);
      float moonMask = smoothstep(0.9974, 0.9983, moonDot);

      // Soft multi-layer atmospheric moonlight halo
      float moonHalo =
        pow(max(moonDot, 0.0), 60.0) * 0.45 +
        pow(max(moonDot, 0.0), 14.0) * 0.16 +
        pow(max(moonDot, 0.0), 4.0) * 0.05;
      col += vec3(0.75, 0.86, 1.0) * moonHalo * smoothstep(0.15, 1.0, uNight);

      // Moon surface subtle craters
      if (moonMask > 0.001 && uNight > 0.2) {
        vec3 upVec = vec3(0.0, 1.0, 0.0);
        vec3 rightVec = normalize(cross(upVec, moonDir));
        vec3 orthoUp = cross(moonDir, rightVec);
        vec2 moonUv = vec2(dot(d - moonDir, rightVec), dot(d - moonDir, orthoUp)) * 45.0;
        float crater = fbm(moonUv * 1.4 + 2.1);
        vec3 moonCol = mix(vec3(0.92, 0.95, 1.0), vec3(1.24, 1.26, 1.30), smoothstep(0.32, 0.72, crater));
        col = mix(col, moonCol, moonMask * smoothstep(0.25, 0.9, uNight));
      }

      // Crisp Multi-Layer Twinkling Stars
      if (h > 0.03 && uNight > 0.15) {
        vec3 starGrid1 = floor(d * 270.0);
        float rnd1 = hash31(starGrid1);
        if (rnd1 > 0.9942) {
          float twinkle = 0.52 + 0.48 * sin(uTime * (2.2 + rnd1 * 5.0) + rnd1 * 120.0);
          float alpha = smoothstep(0.2, 0.95, uNight) * smoothstep(0.03, 0.24, h);
          vec3 sCol = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.95, 0.84), fract(rnd1 * 43.0));
          col += sCol * twinkle * alpha * 1.45;
        }

        vec3 starGrid2 = floor(d * 460.0);
        float rnd2 = hash31(starGrid2);
        if (rnd2 > 0.9965) {
          float twinkle2 = 0.6 + 0.4 * cos(uTime * 3.2 + rnd2 * 80.0);
          float alpha2 = smoothstep(0.25, 0.95, uNight) * smoothstep(0.08, 0.35, h);
          col += vec3(0.85, 0.92, 1.0) * twinkle2 * alpha2 * 0.75;
        }
      }

      // Occasional Shooting Star
      if (h > 0.18 && uNight > 0.5) {
        float cycle = mod(uTime * 0.22, 1.0);
        if (cycle < 0.18) {
          float prog = cycle / 0.18;
          vec2 skyP = d.xz / (d.y + 0.35);
          vec2 startP = vec2(0.55, -1.05);
          vec2 dirP = normalize(vec2(-0.85, 0.32));
          vec2 head = startP + dirP * (prog * 1.15);
          vec2 rel = skyP - head;
          float along = dot(rel, -dirP);
          float perp = abs(dot(rel, vec2(dirP.y, -dirP.x)));
          float trail = smoothstep(0.26, 0.0, along) * step(0.0, along) * smoothstep(0.007, 0.0, perp);
          float fade = sin(prog * 3.14159);
          col += vec3(1.15, 1.2, 1.35) * trail * fade * uNight;
        }
      }

      // Soft Wispy Moonlit Night Clouds
      if (h > 0.02) {
        vec2 cloudUv = (d.xz / (d.y + 0.22)) * 0.55 + vec2(uTime * 0.008, uTime * 0.004);
        float c1 = fbm(cloudUv * 2.2);
        float c2 = fbm(cloudUv * 4.5 - vec2(uTime * 0.005, 0.0));
        float cloud = smoothstep(0.50, 0.80, c1 * 0.7 + c2 * 0.3);
        float cloudFade = smoothstep(0.02, 0.24, h) * smoothstep(0.88, 0.35, h);

        vec3 dayCloud = vec3(0.95, 0.62, 0.44);
        vec3 nightCloud = mix(vec3(0.035, 0.06, 0.12), vec3(0.18, 0.24, 0.36), pow(max(moonDot, 0.0), 3.0));
        vec3 cloudCol = mix(dayCloud, nightCloud, uNight);

        col = mix(col, cloudCol, cloud * cloudFade * 0.42);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// ==========================================
// 4. 2,20,000 INSTANCED GRASS BLADES
// ==========================================
function createGrassField() {
  const baseGeo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    -0.045, 0.0, 0.0,
     0.045, 0.0, 0.0,
    -0.032, 0.45, 0.015,
     0.032, 0.45, 0.015,
     0.0,   1.0,  0.075,
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0, 0.45,
    1, 0.45,
    0.5, 1.0,
  ]);
  const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4];
  baseGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  baseGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  baseGeo.setIndex(indices);

  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseGeo.index;
  instGeo.attributes.position = baseGeo.attributes.position;
  instGeo.attributes.uv = baseGeo.attributes.uv;
  instGeo.instanceCount = CONFIG.grassCount;

  const offsets = new Float32Array(CONFIG.grassCount * 3);
  const scales = new Float32Array(CONFIG.grassCount);
  const rots = new Float32Array(CONFIG.grassCount);
  const seeds = new Float32Array(CONFIG.grassCount);

  for (let i = 0; i < CONFIG.grassCount; i++) {
    const x = (Math.random() - 0.5) * CONFIG.fieldSize;
    const z = (Math.random() - 0.5) * CONFIG.fieldSize;
    const y = getTerrainHeight(x, z);
    offsets[i * 3] = x;
    offsets[i * 3 + 1] = y;
    offsets[i * 3 + 2] = z;

    scales[i] = 0.55 + Math.random() * 0.95;
    rots[i] = Math.random() * Math.PI * 2;
    seeds[i] = Math.random();
  }

  instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
  instGeo.setAttribute('aRot', new THREE.InstancedBufferAttribute(rots, 1));
  instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

  const grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aOffset;
      attribute float aScale;
      attribute float aRot;
      attribute float aSeed;

      uniform float uTime;

      varying float vH;
      varying float vSeed;
      varying float vDist;
      varying float vWave;

      void main() {
        vH = uv.y;
        vSeed = aSeed;

        vec3 pos = position;
        pos.y *= aScale;
        pos.x *= mix(0.85, 1.25, aSeed);

        float c = cos(aRot);
        float s = sin(aRot);
        pos.xz = mat2(c, -s, s, c) * pos.xz;

        // Rolling meadow wind waves
        float wave = sin(uTime * 1.45 + aOffset.x * 0.13 + aOffset.z * 0.10 + aSeed * 2.4);
        float gust = cos(uTime * 0.72 + aOffset.z * 0.075 - aOffset.x * 0.05);
        vWave = wave * 0.5 + 0.5;

        pos.x += (wave * 0.22 + gust * 0.12) * vH * vH * aScale;
        pos.z += wave * 0.11 * vH * vH * aScale;

        vec4 worldPos = modelMatrix * vec4(pos + aOffset, 1.0);
        vDist = length(worldPos.xz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying float vH;
      varying float vSeed;
      varying float vDist;
      varying float vWave;

      void main() {
        vec3 dayBase = vec3(0.04, 0.14, 0.05);
        vec3 dayTip  = mix(vec3(0.22, 0.42, 0.14), vec3(0.45, 0.48, 0.18), vSeed);

        vec3 nightBase = vec3(0.008, 0.032, 0.042);
        vec3 nightTip  = mix(vec3(0.04, 0.15, 0.15), vec3(0.09, 0.22, 0.25), vSeed);

        vec3 dayCol = mix(dayBase, dayTip, smoothstep(0.0, 1.0, vH));
        vec3 nightCol = mix(nightBase, nightTip, smoothstep(0.0, 1.0, vH));
        vec3 col = mix(dayCol, nightCol, uNight);

        // Silver moonlight shimmer on wind-swept tips
        col += vec3(0.09, 0.14, 0.21) * pow(vH, 3.0) * (0.65 + 0.35 * vWave) * uNight;

        float fog = smoothstep(42.0, 88.0, vDist);
        vec3 fogCol = mix(vec3(0.68, 0.42, 0.28), vec3(0.018, 0.036, 0.082), uNight);
        col = mix(col, fogCol, fog);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(instGeo, grassMat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return grassMat;
}

// ==========================================
// 5. HIGH-DETAIL WHITE FLOWER ATLAS (4 SPECIES)
// ==========================================
function createWhiteFlowerAtlas() {
  const size = 1024;
  const half = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  function drawStem(cx, bottomY, topY, curve) {
    ctx.save();
    ctx.strokeStyle = '#184225';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, bottomY);
    ctx.quadraticCurveTo(cx + curve, (bottomY + topY) * 0.5, cx, topY);
    ctx.stroke();

    ctx.fillStyle = '#215933';
    ctx.beginPath();
    ctx.ellipse(cx - 26, bottomY - 95, 32, 11, -0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 28, bottomY - 132, 30, 10, 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPetal(cx, cy, angle, len, wid, innerCol, outerCol) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.shadowColor = 'rgba(15, 25, 40, 0.16)';
    ctx.shadowBlur = 8;
    const grad = ctx.createRadialGradient(0, -len * 0.15, 2, 0, -len * 0.55, len);
    grad.addColorStop(0, innerCol);
    grad.addColorStop(0.55, outerCol);
    grad.addColorStop(1, 'rgba(255,255,255,0.98)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid, -len * 0.34, -wid * 0.78, -len * 0.9, 0, -len);
    ctx.bezierCurveTo(wid * 0.78, -len * 0.9, wid, -len * 0.34, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  // Cell 0 (Top-Left): Moonlit White Lily
  {
    const cx = half * 0.5, cy = half * 0.40;
    drawStem(cx, half - 8, cy + 25, -18);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      drawPetal(cx, cy, a, 128, 44, '#e3efe4', '#ffffff');
    }
    ctx.fillStyle = '#f2c85b';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cell 1 (Top-Right): Pearl White Garden Rose
  {
    const cx = half * 1.5, cy = half * 0.40;
    drawStem(cx, half - 8, cy + 30, 16);
    for (let layer = 3; layer >= 1; layer--) {
      const count = 5 + layer * 2;
      const len = 42 + layer * 25;
      const wid = 28 + layer * 17;
      const shade = layer === 1 ? '#eaf0ec' : layer === 2 ? '#f5f8f6' : '#ffffff';
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + layer * 0.45;
        drawPetal(cx, cy, a, len, wid, '#d6e0dc', shade);
      }
    }
    const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
    core.addColorStop(0, '#f8f0d8');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cell 2 (Bottom-Left): White Moon Daisy
  {
    const cx = half * 0.5, cy = half * 1.40;
    drawStem(cx, size - 8, cy + 25, 14);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      drawPetal(cx, cy, a, 114, 21, '#ebf3f2', '#ffffff');
    }
    const center = ctx.createRadialGradient(cx, cy, 4, cx, cy, 32);
    center.addColorStop(0, '#ffe682');
    center.addColorStop(1, '#d99924');
    ctx.fillStyle = center;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cell 3 (Bottom-Right): White Jasmine / Mogra Cluster
  {
    const cx = half * 1.5, cy = half * 1.40;
    drawStem(cx, size - 8, cy + 35, -14);
    const blooms = [
      { x: cx, y: cy - 26, s: 1.05 },
      { x: cx - 60, y: cy + 16, s: 0.80 },
      { x: cx + 58, y: cy + 20, s: 0.78 },
    ];
    for (const b of blooms) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        drawPetal(b.x, b.y, a, 78 * b.s, 27 * b.s, '#e6f1eb', '#ffffff');
      }
      ctx.fillStyle = '#f8e291';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 10 * b.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// ==========================================
// 6. 4,400 SOFT MOONLIT 3D WHITE FLOWERS
// ==========================================
function createWhiteFlowers() {
  const p1 = new THREE.PlaneGeometry(1.05, 1.3);
  p1.translate(0, 0.65, 0);

  const p2 = new THREE.PlaneGeometry(1.05, 1.3);
  p2.rotateY(Math.PI / 2);
  p2.translate(0, 0.65, 0);

  const pos1 = p1.attributes.position.array;
  const pos2 = p2.attributes.position.array;
  const uv1 = p1.attributes.uv.array;
  const uv2 = p2.attributes.uv.array;

  const mergedPos = new Float32Array(pos1.length + pos2.length);
  mergedPos.set(pos1, 0);
  mergedPos.set(pos2, pos1.length);

  const mergedUv = new Float32Array(uv1.length + uv2.length);
  mergedUv.set(uv1, 0);
  mergedUv.set(uv2, uv1.length);

  const idx1 = Array.from(p1.index.array);
  const idx2 = Array.from(p2.index.array).map((v) => v + 4);
  const mergedIdx = new Uint16Array([...idx1, ...idx2]);

  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  instGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
  instGeo.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
  instGeo.instanceCount = CONFIG.flowerCount;

  const offsets = new Float32Array(CONFIG.flowerCount * 3);
  const scales = new Float32Array(CONFIG.flowerCount);
  const rots = new Float32Array(CONFIG.flowerCount);
  const types = new Float32Array(CONFIG.flowerCount);
  const delays = new Float32Array(CONFIG.flowerCount);

  for (let i = 0; i < CONFIG.flowerCount; i++) {
    // Organic botanical meadow clusters + lush foreground presence
    const r = Math.pow(Math.random(), 0.70) * (CONFIG.fieldSize * 0.45);
    const theta = Math.random() * Math.PI * 2;
    let x = Math.cos(theta) * r;
    let z = Math.sin(theta) * r;

    // Gentle natural clumping
    x += Math.sin(z * 0.18) * 1.4;
    z += Math.cos(x * 0.18) * 1.4;
    const y = getTerrainHeight(x, z);

    offsets[i * 3] = x;
    offsets[i * 3 + 1] = y - 0.04;
    offsets[i * 3 + 2] = z;

    scales[i] = 0.72 + Math.random() * 1.05;
    rots[i] = Math.random() * Math.PI * 2;
    types[i] = Math.floor(Math.random() * 4);
    delays[i] = Math.random();
  }

  instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
  instGeo.setAttribute('aRot', new THREE.InstancedBufferAttribute(rots, 1));
  instGeo.setAttribute('aType', new THREE.InstancedBufferAttribute(types, 1));
  instGeo.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delays, 1));

  const atlasTexture = createWhiteFlowerAtlas();

  const flowerMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 1.0 },
      uAtlas: { value: atlasTexture },
    },
    vertexShader: `
      attribute vec3 aOffset;
      attribute float aScale;
      attribute float aRot;
      attribute float aType;
      attribute float aDelay;

      uniform float uTime;

      varying vec2 vUv;
      varying float vType;
      varying float vDelay;
      varying float vDist;
      varying float vHeight;

      void main() {
        vUv = uv;
        vType = aType;
        vDelay = aDelay;
        vHeight = uv.y;

        vec3 pos = position * aScale;

        float c = cos(aRot);
        float s = sin(aRot);
        pos.xz = mat2(c, -s, s, c) * pos.xz;

        float sway = sin(uTime * 1.35 + aOffset.x * 0.15 + aOffset.z * 0.12 + aDelay * 6.0) * 0.17;
        pos.x += sway * uv.y * uv.y;
        pos.z += sway * 0.45 * uv.y * uv.y;

        vec4 worldPos = modelMatrix * vec4(pos + aOffset, 1.0);
        vDist = length(worldPos.xz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uAtlas;
      uniform float uNight;
      uniform float uTime;

      varying vec2 vUv;
      varying float vType;
      varying float vDelay;
      varying float vDist;
      varying float vHeight;

      void main() {
        float colIdx = mod(vType, 2.0);
        float rowIdx = floor(vType / 2.0);
        vec2 atlasUv = vec2(
          (vUv.x + colIdx) * 0.5,
          (vUv.y + (1.0 - rowIdx)) * 0.5
        );

        vec4 tex = texture2D(uAtlas, atlasUv);
        if (tex.a < 0.25) discard;

        vec3 dayCol = tex.rgb * vec3(0.95, 0.87, 0.79);

        // Soft, natural moonlit white petals (no harsh brightness)
        float pulse = 0.95 + 0.05 * sin(uTime * 1.5 + vDelay * 14.0);
        float petalMask = smoothstep(0.32, 0.68, vHeight) * smoothstep(0.50, 0.94, tex.r);

        vec3 nightStem = tex.rgb * vec3(0.18, 0.27, 0.34);
        vec3 moonPearl = tex.rgb * vec3(0.55, 0.61, 0.72) * pulse;
        vec3 nightCol = mix(nightStem, moonPearl, petalMask);

        vec3 col = mix(dayCol, nightCol, uNight);

        float fog = smoothstep(46.0, 88.0, vDist);
        vec3 fogCol = mix(vec3(0.68, 0.42, 0.28), vec3(0.018, 0.036, 0.082), uNight);
        col = mix(col, fogCol, fog);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(instGeo, flowerMat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return flowerMat;
}

// ==========================================
// 7. DISTANT SILHOUETTED VALLEY TREES
// ==========================================
function mergeGeometriesSimple(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    positions.set(g.attributes.position.array, vOffset * 3);
    normals.set(g.attributes.normal.array, vOffset * 3);
    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) {
        indices[iOffset + i] = idx[i] + vOffset;
      }
      iOffset += idx.length;
    } else {
      for (let i = 0; i < g.attributes.position.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += g.attributes.position.count;
    }
    vOffset += g.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function createDistantTrees() {
  const trunk = new THREE.CylinderGeometry(0.28, 0.45, 3.2, 6);
  trunk.translate(0, 1.6, 0);

  const c1 = new THREE.ConeGeometry(2.6, 5.2, 7);
  c1.translate(0, 4.8, 0);

  const c2 = new THREE.ConeGeometry(2.0, 4.6, 7);
  c2.translate(0, 7.6, 0);

  const c3 = new THREE.ConeGeometry(1.3, 3.8, 7);
  c3.translate(0, 10.2, 0);

  const baseTreeGeo = mergeGeometriesSimple([trunk, c1, c2, c3]);

  const treeMat = new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 moonDir = normalize(vec3(-0.34, 0.37, -0.86));
        float rim = pow(max(dot(vNormal, moonDir), 0.0), 2.5);

        vec3 dayCol = vec3(0.06, 0.12, 0.07) + vec3(0.18, 0.10, 0.05) * rim;
        vec3 nightCol = vec3(0.010, 0.022, 0.042) + vec3(0.06, 0.11, 0.18) * rim;
        vec3 col = mix(dayCol, nightCol, uNight);

        float dist = length(vWorldPos.xz);
        float fog = smoothstep(48.0, 92.0, dist);
        vec3 fogCol = mix(vec3(0.68, 0.42, 0.28), vec3(0.018, 0.036, 0.082), uNight);
        col = mix(col, fogCol, fog);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(baseTreeGeo, treeMat, CONFIG.treeCount);
  const dummy = new THREE.Object3D();

  let placed = 0;
  let attempts = 0;
  while (placed < CONFIG.treeCount && attempts < 500) {
    attempts++;
    const angle = Math.random() * Math.PI * 2;
    const radius = 56 + Math.random() * 24;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    // Keep the scenic central sky window clear in front of "for you" & the Moon
    if (z < -15 && Math.abs(x) < 30) continue;

    const y = getTerrainHeight(x, z) - 0.3;
    const s = 0.85 + Math.random() * 1.15;

    dummy.position.set(x, y, z);
    dummy.rotation.y = Math.random() * Math.PI * 2;
    dummy.scale.set(s * (0.85 + Math.random() * 0.3), s, s * (0.85 + Math.random() * 0.3));
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
  return treeMat;
}

// ==========================================
// 8. DRIFTING MOONLIT GROUND MIST
// ==========================================
function createGroundMist() {
  const mistGeo = new THREE.PlaneGeometry(24, 24);
  mistGeo.rotateX(-Math.PI / 2);

  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = mistGeo.index;
  instGeo.attributes.position = mistGeo.attributes.position;
  instGeo.attributes.uv = mistGeo.attributes.uv;
  instGeo.instanceCount = CONFIG.mistCount;

  const offsets = new Float32Array(CONFIG.mistCount * 3);
  const seeds = new Float32Array(CONFIG.mistCount);

  for (let i = 0; i < CONFIG.mistCount; i++) {
    const r = 8 + Math.random() * 52;
    const a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = getTerrainHeight(x, z) + 0.9 + Math.random() * 2.2;
    offsets[i * 3] = x;
    offsets[i * 3 + 1] = y;
    offsets[i * 3 + 2] = z;
    seeds[i] = Math.random();
  }

  instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aOffset;
      attribute float aSeed;
      uniform float uTime;

      varying vec2 vUv;
      varying float vSeed;

      void main() {
        vUv = uv;
        vSeed = aSeed;
        vec3 pos = position * (0.85 + aSeed * 0.9);
        vec3 drift = vec3(
          sin(uTime * 0.14 + aSeed * 12.0) * 3.5,
          sin(uTime * 0.25 + aSeed * 7.0) * 0.25,
          cos(uTime * 0.12 + aSeed * 9.0) * 3.5
        );
        vec4 wp = modelMatrix * vec4(pos + aOffset + drift, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying vec2 vUv;
      varying float vSeed;

      void main() {
        float d = length(vUv - vec2(0.5)) * 2.0;
        float soft = smoothstep(1.0, 0.0, d);
        soft = soft * soft;

        vec3 dayMist = vec3(0.92, 0.68, 0.52);
        vec3 nightMist = vec3(0.28, 0.42, 0.66);
        vec3 col = mix(dayMist, nightMist, uNight);

        float alpha = soft * mix(0.04, 0.085, uNight);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(instGeo, mistMat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mistMat;
}

// ==========================================
// 9. DRIFTING 3D LUMINOUS WHITE PETALS
// ==========================================
function createDriftingPetals() {
  const baseGeo = new THREE.PlaneGeometry(0.16, 0.24, 1, 2);
  // Slight organic petal curve
  const pAttr = baseGeo.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    const y = pAttr.getY(i);
    pAttr.setZ(i, Math.abs(y) * 0.22);
  }

  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseGeo.index;
  instGeo.attributes.position = baseGeo.attributes.position;
  instGeo.attributes.uv = baseGeo.attributes.uv;
  instGeo.instanceCount = CONFIG.petalCount;

  const origins = new Float32Array(CONFIG.petalCount * 3);
  const seeds = new Float32Array(CONFIG.petalCount);

  for (let i = 0; i < CONFIG.petalCount; i++) {
    origins[i * 3] = (Math.random() - 0.5) * 75;
    origins[i * 3 + 1] = 0.8 + Math.random() * 14.0;
    origins[i * 3 + 2] = (Math.random() - 0.5) * 75;
    seeds[i] = Math.random();
  }

  instGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 3));
  instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

  const petalMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aOrigin;
      attribute float aSeed;
      uniform float uTime;

      varying vec2 vUv;
      varying float vAlpha;

      mat3 rotXYZ(vec3 a) {
        float cx = cos(a.x), sx = sin(a.x);
        float cy = cos(a.y), sy = sin(a.y);
        float cz = cos(a.z), sz = sin(a.z);
        return mat3(
          cy*cz, -cy*sz, sy,
          sx*sy*cz + cx*sz, -sx*sy*sz + cx*cz, -sx*cy,
          -cx*sy*cz + sx*sz, cx*sy*sz + sx*cz, cx*cy
        );
      }

      void main() {
        vUv = uv;
        float t = uTime * (0.45 + aSeed * 0.45) + aSeed * 40.0;

        vec3 p = position * (0.7 + aSeed * 0.8);
        p = rotXYZ(vec3(t * 1.1, t * 1.6, t * 0.9)) * p;

        vec3 worldCenter = aOrigin;
        worldCenter.x = mod(worldCenter.x + uTime * (0.65 + aSeed * 0.45) + 37.5, 75.0) - 37.5;
        worldCenter.y = mod(worldCenter.y - uTime * (0.22 + aSeed * 0.16), 14.0) + 0.6;
        worldCenter.z += sin(uTime * 0.6 + aSeed * 25.0) * 1.8;

        vec4 wp = modelMatrix * vec4(p + worldCenter, 1.0);
        vAlpha = smoothstep(44.0, 12.0, length(wp.xz));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying vec2 vUv;
      varying float vAlpha;

      void main() {
        vec2 c = (vUv - vec2(0.5)) * vec2(2.2, 2.0);
        float mask = smoothstep(1.0, 0.25, length(c));
        if (mask < 0.05) discard;

        vec3 dayCol = vec3(1.0, 0.95, 0.90);
        vec3 nightCol = vec3(0.65, 0.72, 0.82);
        vec3 col = mix(dayCol, nightCol, uNight);

        gl_FragColor = vec4(col, mask * vAlpha * 0.78);
      }
    `,
  });

  const mesh = new THREE.Mesh(instGeo, petalMat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return petalMat;
}

// ==========================================
// 10. CRYSTAL-CLEAR "FOR YOU" + AMBIENT FIREFLIES
// ==========================================
function sampleTextAndHearts(message, count) {
  const c = document.createElement('canvas');
  c.width = 1400;
  c.height = 520;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);

  // Bold, razor-clear cursive calligraphy
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '215px "Great Vibes", cursive';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Stroke + Fill makes cursive strokes rich and unmistakably legible
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.strokeText(message, c.width * 0.5, c.height * 0.56);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(message, c.width * 0.5, c.height * 0.56);

  // Delicate floating hearts framing the message
  function drawHeart(hx, hy, s, rot) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.bezierCurveTo(-24, -14, -44, 10, 0, 38);
    ctx.bezierCurveTo(44, 10, 24, -14, 0, 12);
    ctx.fill();
    ctx.restore();
  }

  drawHeart(c.width * 0.20, c.height * 0.29, 0.92, -0.18);
  drawHeart(c.width * 0.80, c.height * 0.27, 1.05, 0.16);
  drawHeart(c.width * 0.50, c.height * 0.17, 0.55, 0.0);

  const imgData = ctx.getImageData(0, 0, c.width, c.height).data;
  const validPoints = [];

  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      const idx = (y * c.width + x) * 4;
      if (imgData[idx] > 110) {
        const wx = ((x / c.width) - 0.5) * 32.0;
        const wy = ((1.0 - y / c.height) * 12.0) + 7.8;
        const wz = -22.0 + (Math.random() - 0.5) * 0.35;
        validPoints.push([wx, wy, wz]);
      }
    }
  }

  // Fisher-Yates shuffle for perfectly uniform letter coverage (no gaps!)
  for (let i = validPoints.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = validPoints[i];
    validPoints[i] = validPoints[j];
    validPoints[j] = tmp;
  }

  const targets = new Float32Array(count * 3);
  const totalValid = validPoints.length;

  for (let i = 0; i < count; i++) {
    if (totalValid > 0) {
      const pt = validPoints[i % totalValid];
      // 92% locked crisp on letters, 8% soft stardust aura around the message
      const isAura = i > count * 0.92;
      const spread = isAura ? 1.45 : 0.07;
      targets[i * 3] = pt[0] + (Math.random() - 0.5) * spread;
      targets[i * 3 + 1] = pt[1] + (Math.random() - 0.5) * spread;
      targets[i * 3 + 2] = pt[2] + (Math.random() - 0.5) * (isAura ? 1.2 : 0.15);
    } else {
      targets[i * 3] = 0;
      targets[i * 3 + 1] = 12;
      targets[i * 3 + 2] = -22;
    }
  }
  return targets;
}

function createFireflies() {
  const total = CONFIG.ambientFireflies + CONFIG.textFireflies;
  const geo = new THREE.BufferGeometry();

  const startPos = new Float32Array(total * 3);
  const targetPos = new Float32Array(total * 3);
  const isText = new Float32Array(total);
  const seeds = new Float32Array(total);

  const textTargets = sampleTextAndHearts(CONFIG.skyMessage, CONFIG.textFireflies);

  for (let i = 0; i < total; i++) {
    const r = Math.pow(Math.random(), 0.7) * (CONFIG.fieldSize * 0.42);
    const a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = getTerrainHeight(x, z) + 0.55 + Math.random() * 4.2;

    startPos[i * 3] = x;
    startPos[i * 3 + 1] = y;
    startPos[i * 3 + 2] = z;
    seeds[i] = Math.random();

    if (i < CONFIG.textFireflies) {
      isText[i] = 1.0;
      targetPos[i * 3] = textTargets[i * 3];
      targetPos[i * 3 + 1] = textTargets[i * 3 + 1];
      targetPos[i * 3 + 2] = textTargets[i * 3 + 2];
    } else {
      isText[i] = 0.0;
      targetPos[i * 3] = x;
      targetPos[i * 3 + 1] = y + 1.4;
      targetPos[i * 3 + 2] = z;
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(startPos, 3));
  geo.setAttribute('aTarget', new THREE.BufferAttribute(targetPos, 3));
  geo.setAttribute('aIsText', new THREE.BufferAttribute(isText, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 1.0 },
      uMorph: { value: 0.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: `
      attribute vec3 aTarget;
      attribute float aIsText;
      attribute float aSeed;

      uniform float uTime;
      uniform float uNight;
      uniform float uMorph;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vSeed;
      varying float vIsText;

      void main() {
        vSeed = aSeed;
        vIsText = aIsText;

        float localMorph = smoothstep(aSeed * 0.25, aSeed * 0.25 + 0.75, uMorph);

        // Graceful upward arc while assembling into "for you"
        vec3 pos = mix(position, aTarget, localMorph * aIsText);
        float arc = sin(localMorph * 3.14159) * 3.2 * aIsText * (0.4 + 0.6 * aSeed);
        pos.y += arc;

        // Keep text ultra-sharp once locked, ambient fireflies float freely
        float driftScale = mix(1.0, 0.045, localMorph * aIsText);
        pos.x += sin(uTime * 0.9 + aSeed * 25.0) * 0.85 * driftScale;
        pos.y += cos(uTime * 1.15 + aSeed * 19.0) * 0.55 * driftScale;
        pos.z += sin(uTime * 0.75 + aSeed * 31.0) * 0.85 * driftScale;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float baseSize = mix(22.0, 31.0, aIsText);
        gl_PointSize = (baseSize * (0.72 + 0.55 * aSeed) * uPixelRatio) / -mvPosition.z;
        gl_PointSize = clamp(gl_PointSize, 1.5, 42.0);

        // Text stays steadily luminous (high readability) with subtle golden shimmer
        float ambientBlink = 0.45 + 0.55 * sin(uTime * (2.4 + aSeed * 3.2) + aSeed * 50.0);
        float textShimmer = 0.84 + 0.16 * sin(uTime * (3.0 + aSeed * 2.5) + aSeed * 40.0);
        float blink = mix(ambientBlink, textShimmer, aIsText * localMorph);

        vAlpha = blink * smoothstep(0.2, 0.85, uNight);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vSeed;
      varying float vIsText;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;

        float core = exp(-d * d * 28.0);
        float halo = exp(-d * d * 7.5) * 0.35;

        // Warm champagne gold for "for you", soft firefly yellow-white for meadow
        vec3 textCol = mix(vec3(1.0, 0.88, 0.55), vec3(1.0, 0.97, 0.88), vSeed * 0.65);
        vec3 ambCol  = mix(vec3(0.95, 0.88, 0.48), vec3(0.78, 0.95, 1.0), vSeed * 0.35);
        vec3 col = mix(ambCol, textCol, vIsText);

        float boost = mix(1.35, 1.75, vIsText);
        gl_FragColor = vec4(col * boost, (core + halo) * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return mat;
}

// ==========================================
// 11. INIT, FONT PRELOAD & NIGHT-FIRST TIMELINE
// ==========================================
const grassMat = createGrassField();
const flowerMat = createWhiteFlowers();
const treeMat = createDistantTrees();
const mistMat = createGroundMist();
const petalMat = createDriftingPetals();
let fireflyMat = null;

const loaderEl = document.getElementById('loader');

async function initFirefliesAndStart() {
  try {
    // Explicitly force Great Vibes font download before canvas text sampling
    await Promise.race([
      document.fonts.load('215px "Great Vibes"'),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
    await document.fonts.ready;
  } catch (_) {
    // Fallback gracefully if offline
  }

  fireflyMat = createFireflies();

  // Smooth curtain fade-out
  setTimeout(() => {
    if (loaderEl) loaderEl.classList.add('hidden');
  }, 250);
}

initFirefliesAndStart();

// Night-first defaults!
let cinematicTime = 0;
let isCinematic = true;
let isFocusing = false;
let targetNightMode = 1.0; // 1.0 = Night (opens directly at Night)
let currentNight = 1.0;
let currentMorph = 0.0;

controls.addEventListener('start', () => {
  isCinematic = false;
  isFocusing = false;
});

const btnFocus = document.getElementById('btn-focus');
const btnReplay = document.getElementById('btn-replay');
const btnToggle = document.getElementById('btn-toggle-time');

btnFocus.addEventListener('click', () => {
  isCinematic = false;
  isFocusing = true;
  if (targetNightMode < 0.5) {
    targetNightMode = 1.0;
    btnToggle.textContent = 'Sunset Mode';
  }
});

btnReplay.addEventListener('click', () => {
  cinematicTime = 0;
  currentMorph = 0;
  isCinematic = true;
  isFocusing = false;
  targetNightMode = 1.0;
  btnToggle.textContent = 'Sunset Mode';
});

btnToggle.addEventListener('click', () => {
  targetNightMode = targetNightMode > 0.5 ? 0.0 : 1.0;
  btnToggle.textContent = targetNightMode > 0.5 ? 'Sunset Mode' : 'Night Mode';
});

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  cinematicTime += dt;

  // Smooth Night <-> Sunset transition
  currentNight = THREE.MathUtils.lerp(currentNight, targetNightMode, dt * 1.9);

  // Fireflies start rising almost immediately and lock into crystal-clear "for you"
  const desiredMorph =
    targetNightMode < 0.5
      ? 0.0
      : THREE.MathUtils.smoothstep(cinematicTime, 0.8, 6.2);
  currentMorph = THREE.MathUtils.lerp(currentMorph, desiredMorph, dt * 2.2);

  // Smooth Night-First Cinematic Swoop into the Moonlit Garden
  if (isCinematic) {
    const t = Math.min(cinematicTime / 8.5, 1.0);
    const ease = 1.0 - Math.pow(1.0 - t, 3.0);

    const angle = (1.0 - ease) * 0.95;
    const radius = THREE.MathUtils.lerp(46.0, IDEAL_CAM_POS.z, ease);
    const camY = THREE.MathUtils.lerp(24.0, IDEAL_CAM_POS.y, ease);

    camera.position.set(
      Math.sin(angle) * radius,
      camY,
      Math.cos(angle) * radius
    );

    const lookY = THREE.MathUtils.lerp(
      2.5,
      IDEAL_TARGET.y,
      THREE.MathUtils.smoothstep(cinematicTime, 1.2, 7.2)
    );
    const lookZ = THREE.MathUtils.lerp(-6.0, IDEAL_TARGET.z, ease);
    controls.target.set(0, lookY, lookZ);

    if (cinematicTime > 9.2) {
      isCinematic = false;
    }
  } else if (isFocusing) {
    camera.position.lerp(IDEAL_CAM_POS, dt * 3.2);
    controls.target.lerp(IDEAL_TARGET, dt * 3.2);
    if (camera.position.distanceTo(IDEAL_CAM_POS) < 0.15) {
      isFocusing = false;
    }
  }

  controls.update();

  // Update all shaders
  skyMat.uniforms.uTime.value = elapsed;
  skyMat.uniforms.uNight.value = currentNight;

  terrainMat.uniforms.uNight.value = currentNight;

  grassMat.uniforms.uTime.value = elapsed;
  grassMat.uniforms.uNight.value = currentNight;

  flowerMat.uniforms.uTime.value = elapsed;
  flowerMat.uniforms.uNight.value = currentNight;

  treeMat.uniforms.uNight.value = currentNight;

  mistMat.uniforms.uTime.value = elapsed;
  mistMat.uniforms.uNight.value = currentNight;

  petalMat.uniforms.uTime.value = elapsed;
  petalMat.uniforms.uNight.value = currentNight;

  if (fireflyMat) {
    fireflyMat.uniforms.uTime.value = elapsed;
    fireflyMat.uniforms.uNight.value = currentNight;
    fireflyMat.uniforms.uMorph.value = currentMorph;
  }

  composer.render();
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});