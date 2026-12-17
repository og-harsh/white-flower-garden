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
  fieldSize: 150,        // Garden ka size (150 x 150 units)
  grassCount: 220000,    // Grass blades (agar lag ho toh 120000 kar dein)
  flowerCount: 2800,     // White flowers ki sankhya
  ambientFireflies: 900, // Garden mein udne wali fireflies
  textFireflies: 1700,   // Text aur hearts banane wali fireflies
};

// ==========================================
// 1. SCENE, CAMERA, RENDERER & POST-PROCESS
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  52,
  window.innerWidth / window.innerHeight,
  0.2,
  500
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.52, // Subtle dreamy glow
  0.65,
  0.76
);
composer.addPass(bloomPass);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.maxPolarAngle = Math.PI * 0.485;
controls.minDistance = 4;
controls.maxDistance = 85;
controls.target.set(0, 3.5, 0);

// ==========================================
// 2. ROLLING HILLS TERRAIN FUNCTION
// ==========================================
function getTerrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z);
  const valleyMask = THREE.MathUtils.smoothstep(dist, 6, 48);
  const hills =
    Math.sin(x * 0.045) * Math.cos(z * 0.045) * 4.2 +
    Math.sin(x * 0.09 + 1.2) * Math.sin(z * 0.08 - 0.5) * 1.8 +
    Math.cos((x + z) * 0.03) * 2.5;
  return hills * valleyMask - 0.3;
}

const terrainGeo = new THREE.PlaneGeometry(
  CONFIG.fieldSize + 40,
  CONFIG.fieldSize + 40,
  128,
  128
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
    uNight: { value: 0 },
  },
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform float uNight;
    varying vec3 vWorldPos;
    void main() {
      vec3 dayGround = vec3(0.06, 0.13, 0.05);
      vec3 nightGround = vec3(0.012, 0.028, 0.032);
      vec3 col = mix(dayGround, nightGround, uNight);
      float dist = length(vWorldPos.xz);
      float fog = smoothstep(42.0, 92.0, dist);
      vec3 fogCol = mix(vec3(0.68, 0.42, 0.28), vec3(0.02, 0.035, 0.075), uNight);
      col = mix(col, fogCol, fog);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const terrain = new THREE.Mesh(terrainGeo, terrainMat);
scene.add(terrain);

// ==========================================
// 3. CUSTOM SKY SHADER (SUNSET -> NIGHT + MOON + STARS)
// ==========================================
const skyGeo = new THREE.SphereGeometry(230, 48, 32);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uNight: { value: 0 },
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

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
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

      // Deep Midnight Palette
      vec3 nightHorizon = vec3(0.025, 0.045, 0.095);
      vec3 nightMid     = vec3(0.012, 0.022, 0.058);
      vec3 nightTop     = vec3(0.004, 0.008, 0.022);
      vec3 nightSky = mix(nightHorizon, nightMid, smoothstep(0.0, 0.3, h));
      nightSky = mix(nightSky, nightTop, smoothstep(0.25, 0.85, h));

      vec3 col = mix(daySky, nightSky, uNight);

      // Sunset sun glow near horizon
      vec3 sunDir = normalize(vec3(0.35, mix(0.08, -0.25, uNight), -0.92));
      float sunDot = max(dot(d, sunDir), 0.0);
      col += vec3(1.0, 0.58, 0.28) * pow(sunDot, 12.0) * (1.0 - uNight) * 0.75;

      // Rising Moon
      vec3 moonDir = normalize(vec3(-0.28, mix(-0.12, 0.34, uNight), -0.88));
      float moonDot = dot(d, moonDir);
      float moonDisc = smoothstep(0.9982, 0.9989, moonDot);
      float moonHalo = pow(max(moonDot, 0.0), 48.0) * 0.42 + pow(max(moonDot, 0.0), 8.0) * 0.10;
      col += vec3(0.88, 0.93, 1.0) * moonHalo * smoothstep(0.2, 1.0, uNight);
      col = mix(col, vec3(1.15, 1.18, 1.22), moonDisc * smoothstep(0.25, 0.9, uNight));

      // Twinkling Stars
      if (h > 0.04 && uNight > 0.15) {
        vec3 starGrid = floor(d * 290.0);
        float rnd = hash(starGrid);
        if (rnd > 0.9945) {
          float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + rnd * 6.0) + rnd * 100.0);
          float starAlpha = smoothstep(0.2, 0.95, uNight) * smoothstep(0.04, 0.25, h);
          vec3 starColor = mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.96, 0.88), fract(rnd * 37.0));
          col += starColor * twinkle * starAlpha * 1.3;
        }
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
     0.0,   1.0,  0.07,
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

  const half = CONFIG.fieldSize * 0.5;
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
      uNight: { value: 0 },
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

      void main() {
        vH = uv.y;
        vSeed = aSeed;

        vec3 pos = position;
        pos.y *= aScale;
        pos.x *= mix(0.85, 1.25, aSeed);

        // Rotate blade
        float c = cos(aRot);
        float s = sin(aRot);
        pos.xz = mat2(c, -s, s, c) * pos.xz;

        // Wind wave
        float wind = sin(uTime * 1.45 + aOffset.x * 0.14 + aOffset.z * 0.11 + aSeed * 3.0) * 0.22;
        float gust = cos(uTime * 0.75 + aOffset.z * 0.08) * 0.10;
        pos.x += (wind + gust) * vH * vH * aScale;
        pos.z += wind * 0.45 * vH * vH * aScale;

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

      void main() {
        // Deep emerald green to soft moonlit tips
        vec3 dayBase = vec3(0.04, 0.14, 0.05);
        vec3 dayTip  = mix(vec3(0.22, 0.42, 0.14), vec3(0.45, 0.48, 0.18), vSeed);

        vec3 nightBase = vec3(0.01, 0.035, 0.04);
        vec3 nightTip  = mix(vec3(0.05, 0.14, 0.13), vec3(0.11, 0.20, 0.22), vSeed);

        vec3 dayCol = mix(dayBase, dayTip, smoothstep(0.0, 1.0, vH));
        vec3 nightCol = mix(nightBase, nightTip, smoothstep(0.0, 1.0, vH));
        vec3 col = mix(dayCol, nightCol, uNight);

        // Soft moonlight rim on grass tips
        col += vec3(0.08, 0.12, 0.16) * pow(vH, 3.0) * uNight;

        float fog = smoothstep(42.0, 82.0, vDist);
        vec3 fogCol = mix(vec3(0.68, 0.42, 0.28), vec3(0.02, 0.035, 0.075), uNight);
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
// 5. PROCEDURAL WHITE FLOWER ATLAS (4 SPECIES)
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
    ctx.strokeStyle = '#1b4728';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, bottomY);
    ctx.quadraticCurveTo(cx + curve, (bottomY + topY) * 0.5, cx, topY);
    ctx.stroke();

    // Small leaves
    ctx.fillStyle = '#245c34';
    ctx.beginPath();
    ctx.ellipse(cx - 24, bottomY - 95, 30, 11, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 26, bottomY - 130, 28, 10, 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPetal(cx, cy, angle, len, wid, innerCol, outerCol) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const grad = ctx.createRadialGradient(0, -len * 0.2, 2, 0, -len * 0.5, len);
    grad.addColorStop(0, innerCol);
    grad.addColorStop(0.65, outerCol);
    grad.addColorStop(1, 'rgba(255,255,255,0.96)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid, -len * 0.35, -wid * 0.75, -len * 0.9, 0, -len);
    ctx.bezierCurveTo(wid * 0.75, -len * 0.9, wid, -len * 0.35, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  // Cell 0 (Top-Left): White Lily
  {
    const cx = half * 0.5, cy = half * 0.42;
    drawStem(cx, half - 8, cy + 25, -18);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      drawPetal(cx, cy, a, 120, 42, '#e4edd8', '#ffffff');
    }
    // Stamen
    ctx.fillStyle = '#e5b84b';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cell 1 (Top-Right): White Garden Rose
  {
    const cx = half * 1.5, cy = half * 0.42;
    drawStem(cx, half - 8, cy + 30, 16);
    for (let layer = 3; layer >= 1; layer--) {
      const count = 5 + layer * 2;
      const len = 38 + layer * 24;
      const wid = 26 + layer * 16;
      const shade = layer === 1 ? '#e8ece6' : layer === 2 ? '#f4f6f4' : '#ffffff';
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + layer * 0.45;
        drawPetal(cx, cy, a, len, wid, '#d6ddd8', shade);
      }
    }
    const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 28);
    core.addColorStop(0, '#f3ebd3');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cell 2 (Bottom-Left): White Daisy
  {
    const cx = half * 0.5, cy = half * 1.42;
    drawStem(cx, size - 8, cy + 25, 14);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      drawPetal(cx, cy, a, 108, 22, '#edf2f0', '#ffffff');
    }
    const center = ctx.createRadialGradient(cx, cy, 4, cx, cy, 32);
    center.addColorStop(0, '#ffdf73');
    center.addColorStop(1, '#d99b26');
    ctx.fillStyle = center;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cell 3 (Bottom-Right): White Jasmine / Mogra Cluster
  {
    const cx = half * 1.5, cy = half * 1.42;
    drawStem(cx, size - 8, cy + 35, -14);
    const blooms = [
      { x: cx, y: cy - 22, s: 1.0 },
      { x: cx - 58, y: cy + 16, s: 0.78 },
      { x: cx + 56, y: cy + 20, s: 0.75 },
    ];
    for (const b of blooms) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        drawPetal(b.x, b.y, a, 76 * b.s, 26 * b.s, '#e6efe8', '#ffffff');
      }
      ctx.fillStyle = '#f2da83';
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
// 6. 2,800 3D-CROSSED WHITE FLOWERS
// ==========================================
function createWhiteFlowers() {
  // 2 intersecting planes for real 3D volume from every angle
  const p1 = new THREE.PlaneGeometry(1.0, 1.25);
  p1.translate(0, 0.625, 0);

  const p2 = new THREE.PlaneGeometry(1.0, 1.25);
  p2.rotateY(Math.PI / 2);
  p2.translate(0, 0.625, 0);

  // Merge both planes into one base geometry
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
    // Spread across the rolling meadow with denser beauty near center
    const r = Math.pow(Math.random(), 0.72) * (CONFIG.fieldSize * 0.46);
    const theta = Math.random() * Math.PI * 2;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const y = getTerrainHeight(x, z);

    offsets[i * 3] = x;
    offsets[i * 3 + 1] = y - 0.04;
    offsets[i * 3 + 2] = z;

    scales[i] = 0.75 + Math.random() * 0.95;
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
      uNight: { value: 0 },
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

        // Gentle floral wind sway
        float sway = sin(uTime * 1.3 + aOffset.x * 0.16 + aOffset.z * 0.14 + aDelay * 6.0) * 0.16;
        pos.x += sway * uv.y * uv.y;
        pos.z += sway * 0.5 * uv.y * uv.y;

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
        // Select quadrant from 2x2 atlas
        float colIdx = mod(vType, 2.0);
        float rowIdx = floor(vType / 2.0);
        vec2 atlasUv = vec2(
          (vUv.x + colIdx) * 0.5,
          (vUv.y + (1.0 - rowIdx)) * 0.5
        );

        vec4 tex = texture2D(uAtlas, atlasUv);
        if (tex.a < 0.25) discard;

        // Warm sunset tint during day
        vec3 dayCol = tex.rgb * vec3(1.02, 0.94, 0.86);

        // Staggered pearl-white moonlight glow at night
        float glowStart = vDelay * 0.45;
        float glowFactor = smoothstep(glowStart, glowStart + 0.55, uNight);
        float pulse = 0.92 + 0.08 * sin(uTime * 1.6 + vDelay * 12.0);

        // Keep stems dark, make white petals softly luminous
        float petalMask = smoothstep(0.35, 0.72, vHeight) * smoothstep(0.55, 0.95, tex.r);
        vec3 nightBase = tex.rgb * vec3(0.45, 0.52, 0.62);
        vec3 moonlightGlow = tex.rgb * vec3(1.08, 1.12, 1.22) * pulse;
        vec3 nightCol = mix(nightBase, moonlightGlow, petalMask * glowFactor);

        vec3 col = mix(dayCol, nightCol, uNight);

        float fog = smoothstep(45.0, 86.0, vDist);
        vec3 fogCol = mix(vec3(0.68, 0.42, 0.28), vec3(0.02, 0.035, 0.075), uNight);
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
// 7. FIREFLIES (AMBIENT + SKY TEXT & HEARTS)
// ==========================================
function sampleTextAndHearts(message, count) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);

  // Draw cursive message
  ctx.fillStyle = '#fff';
  ctx.font = '165px "Great Vibes", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, c.width * 0.5, c.height * 0.55);

  // Draw 2 small floating hearts
  function drawHeart(hx, hy, s) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.bezierCurveTo(-22, -12, -40, 10, 0, 36);
    ctx.bezierCurveTo(40, 10, 22, -12, 0, 12);
    ctx.fill();
    ctx.restore();
  }
  drawHeart(c.width * 0.22, c.height * 0.28, 0.9);
  drawHeart(c.width * 0.78, c.height * 0.26, 1.05);

  const imgData = ctx.getImageData(0, 0, c.width, c.height).data;
  const validPoints = [];

  for (let y = 0; y < c.height; y += 3) {
    for (let x = 0; x < c.width; x += 3) {
      const idx = (y * c.width + x) * 4;
      if (imgData[idx] > 140) {
        const wx = ((x / c.width) - 0.5) * 34;
        const wy = ((1 - y / c.height) * 14) + 10.5;
        const wz = -24 + (Math.random() - 0.5) * 1.8;
        validPoints.push(wx, wy, wz);
      }
    }
  }

  const targets = new Float32Array(count * 3);
  const totalValid = validPoints.length / 3;
  for (let i = 0; i < count; i++) {
    const pick = Math.floor(Math.random() * totalValid) * 3;
    targets[i * 3] = validPoints[pick] || 0;
    targets[i * 3 + 1] = validPoints[pick + 1] || 14;
    targets[i * 3 + 2] = validPoints[pick + 2] || -24;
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
    const r = Math.random() * (CONFIG.fieldSize * 0.42);
    const a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = getTerrainHeight(x, z) + 0.6 + Math.random() * 4.5;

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
      targetPos[i * 3 + 1] = y + 1.5;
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
      uNight: { value: 0 },
      uMorph: { value: 0 },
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

      void main() {
        vSeed = aSeed;
        float localMorph = smoothstep(aSeed * 0.3, aSeed * 0.3 + 0.7, uMorph);

        vec3 pos = mix(position, aTarget, localMorph * aIsText);

        // Organic floating motion
        float driftScale = mix(1.0, 0.14, localMorph * aIsText);
        pos.x += sin(uTime * 0.8 + aSeed * 25.0) * 0.85 * driftScale;
        pos.y += cos(uTime * 1.1 + aSeed * 19.0) * 0.55 * driftScale;
        pos.z += sin(uTime * 0.7 + aSeed * 31.0) * 0.85 * driftScale;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float baseSize = mix(18.0, 24.0, aIsText);
        gl_PointSize = (baseSize * (0.7 + 0.6 * aSeed) * uPixelRatio) / -mvPosition.z;

        float blink = 0.55 + 0.45 * sin(uTime * (2.5 + aSeed * 3.0) + aSeed * 50.0);
        vAlpha = blink * smoothstep(0.25, 0.85, uNight);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vSeed;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;

        float core = exp(-d * d * 24.0);
        vec3 col = mix(vec3(1.0, 0.92, 0.62), vec3(0.95, 0.98, 1.0), vSeed * 0.45);
        gl_FragColor = vec4(col * 1.4, core * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return mat;
}

// ==========================================
// 8. INIT & CINEMATIC TIMELINE
// ==========================================
const grassMat = createGrassField();
const flowerMat = createWhiteFlowers();
let fireflyMat = null;

// Wait for Great Vibes font before sampling firefly text
document.fonts.ready.then(() => {
  fireflyMat = createFireflies();
});

let cinematicTime = 0;
let isCinematic = true;
let manualNightTarget = null;
let currentNight = 0;
let currentMorph = 0;

// User drag stops auto-camera smoothly
controls.addEventListener('start', () => {
  isCinematic = false;
});

const btnReplay = document.getElementById('btn-replay');
const btnToggle = document.getElementById('btn-toggle-time');

btnReplay.addEventListener('click', () => {
  cinematicTime = 0;
  isCinematic = true;
  manualNightTarget = null;
  btnToggle.textContent = 'Switch to Day';
});

btnToggle.addEventListener('click', () => {
  if (manualNightTarget === null) {
    manualNightTarget = currentNight > 0.5 ? 0 : 1;
  } else {
    manualNightTarget = manualNightTarget > 0.5 ? 0 : 1;
  }
  btnToggle.textContent = manualNightTarget > 0.5 ? 'Switch to Day' : 'Switch to Night';
});

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  cinematicTime += dt;

  // Automatic Sunset -> Night -> Firefly Message progression
  if (manualNightTarget === null) {
    const targetNight = THREE.MathUtils.smoothstep(cinematicTime, 5.5, 14.5);
    currentNight = THREE.MathUtils.lerp(currentNight, targetNight, dt * 2.5);
  } else {
    currentNight = THREE.MathUtils.lerp(currentNight, manualNightTarget, dt * 1.8);
  }

  const targetMorph =
    manualNightTarget === 0
      ? 0
      : THREE.MathUtils.smoothstep(cinematicTime, 10.5, 17.5);
  currentMorph = THREE.MathUtils.lerp(currentMorph, targetMorph, dt * 1.8);

  // Spiral Sky-to-Garden Camera Entry
  if (isCinematic) {
    const t = Math.min(cinematicTime / 14.0, 1.0);
    const ease = 1 - Math.pow(1 - t, 3);

    const angle = (1 - ease) * Math.PI * 1.85;
    const radius = THREE.MathUtils.lerp(62, 19, ease);
    const camY = THREE.MathUtils.lerp(44, 4.6, ease);

    camera.position.set(
      Math.sin(angle) * radius,
      camY,
      Math.cos(angle) * radius
    );

    const lookY = THREE.MathUtils.lerp(1.5, 6.2, THREE.MathUtils.smoothstep(cinematicTime, 10, 16));
    controls.target.set(0, lookY, -6);

    if (cinematicTime > 18.0) {
      isCinematic = false;
    }
  }

  controls.update();

  // Update all shader uniforms
  skyMat.uniforms.uTime.value = elapsed;
  skyMat.uniforms.uNight.value = currentNight;

  terrainMat.uniforms.uNight.value = currentNight;

  grassMat.uniforms.uTime.value = elapsed;
  grassMat.uniforms.uNight.value = currentNight;

  flowerMat.uniforms.uTime.value = elapsed;
  flowerMat.uniforms.uNight.value = currentNight;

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