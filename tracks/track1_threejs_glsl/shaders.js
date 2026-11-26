import * as THREE from 'three';

// ============================================================================
// CUSTOM GLSL SHADER LIBRARY FOR TRACK 1 (WebGL2 / Linear HDR for EffectComposer)
// ============================================================================

const GLSL_NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}
`;

// ----------------------------------------------------------------------------
// 0. NORMAL-EXTRUDED CRISP INK OUTLINE MATERIAL (for Morph 2 Ghibli Cel-Shading!)
// Extrudes smoothly along vertex normals so curved beaks, pouches & wings get
// uniform hand-inked contours without origin-scale offset artifacts!
// ----------------------------------------------------------------------------
export function createInkOutlineMaterial(thickness = 0.0085, colorHex = 0x241a15) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: /* glsl */ `
      uniform float uThickness;
      void main() {
        vec3 extruded = position + normalize(normal) * uThickness;
        vec4 mvPos = modelViewMatrix * vec4(extruded, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
}

// ----------------------------------------------------------------------------
// 1. PAINTERLY GOUACHE / CEL-TOON SHADER (World 2 + Morph 2 Ghibli Pelican)
// Supports InstancedMesh (#ifdef USE_INSTANCING), warm 3200K rim light,
// gouache brush-stroke grain, rich saturated Studio Ghibli cel lighting!
// ----------------------------------------------------------------------------
export function createPainterlyToonMaterial(options = {}) {
  const baseColor = new THREE.Color(options.color ?? 0xf4efe6);
  const shadowColor = new THREE.Color(options.shadowColor ?? 0x456b96);
  const rimColor = new THREE.Color(options.rimColor ?? 0xffc870);
  const lightDir = (options.lightDir ?? new THREE.Vector3(0.62, 0.72, 0.55)).clone().normalize();
  const brushScale = options.brushScale ?? 14.0;
  const brushStrength = options.brushStrength ?? 0.085;
  const rimStrength = options.rimStrength ?? 0.52;
  const specStrength = options.specStrength ?? 0.14;
  const mapRepeat = options.mapRepeat ?? [1.0, 1.0];

  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: baseColor },
      uShadowColor: { value: shadowColor },
      uRimColor: { value: rimColor },
      uLightDir: { value: lightDir },
      uBrushScale: { value: brushScale },
      uBrushStrength: { value: brushStrength },
      uRimStrength: { value: rimStrength },
      uSpecStrength: { value: specStrength },
      uFogColor: { value: new THREE.Color(0x96cae8) },
      uFogDensity: { value: 0.0 },
      uMap: { value: options.map || null },
      uHasMap: { value: options.map ? 1.0 : 0.0 },
      uUvRepeat: { value: new THREE.Vector2(mapRepeat[0], mapRepeat[1]) },
      uUvOffset: { value: new THREE.Vector2(0, 0) },
      uEmissive: { value: new THREE.Color(options.emissive ?? 0x000000) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vPosL;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vPosL = position;
        mat4 worldMat = modelMatrix;
        #ifdef USE_INSTANCING
          worldMat = modelMatrix * instanceMatrix;
        #endif
        vec4 worldPos = worldMat * vec4(position, 1.0);
        vPosW = worldPos.xyz;
        vNormalW = normalize(mat3(worldMat) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uShadowColor;
      uniform vec3 uRimColor;
      uniform vec3 uLightDir;
      uniform float uBrushScale;
      uniform float uBrushStrength;
      uniform float uRimStrength;
      uniform float uSpecStrength;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform vec2 uUvRepeat;
      uniform vec2 uUvOffset;
      uniform vec3 uEmissive;

      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vPosL;
      varying vec2 vUv;

      ${GLSL_NOISE}

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        vec3 L = normalize(uLightDir);

        // Directional gouache brush strokes in local space
        vec2 brushCoord = vec2(vPosL.x * uBrushScale * 1.35, (vPosL.y + vPosL.z * 0.7) * uBrushScale * 0.55);
        float strokeA = vnoise2(brushCoord);
        float strokeB = vnoise2(brushCoord * 2.3 + vec2(4.2, 9.1));
        float brush = (strokeA * 0.65 + strokeB * 0.35) * 2.0 - 1.0;

        // Crisp 3-band Ghibli painterly cel shading
        float ndl = dot(N, L) + brush * 0.075;
        float bandMid = smoothstep(-0.14, 0.05, ndl);
        float bandHi  = smoothstep(0.42, 0.58, ndl);

        vec3 albedo = uBaseColor;
        if (uHasMap > 0.5) {
          vec4 tex = texture2D(uMap, vUv * uUvRepeat + uUvOffset);
          albedo *= tex.rgb;
        }
        albedo *= (1.0 + brush * uBrushStrength);

        // Rich saturated shadow & warm golden highlight (kept strictly < 1.05 so sky/walls never wash out in Bloom!)
        vec3 deepShadow = albedo * mix(vec3(0.36, 0.45, 0.64), uShadowColor, 0.45);
        vec3 warmMid    = albedo * vec3(0.88, 0.84, 0.78);
        vec3 goldenHi   = albedo * vec3(1.06, 0.99, 0.86);

        vec3 col = mix(deepShadow, warmMid, bandMid);
        col = mix(col, goldenHi, bandHi * 0.78);

        // Soft sky-bounce hemisphere ambient lift
        float upBounce = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
        col += albedo * vec3(0.06, 0.10, 0.14) * upBounce;

        // Crisp stylized gouache specular dab
        vec3 H = normalize(L + V);
        float spec = smoothstep(0.88, 0.95, max(dot(N, H), 0.0));
        col += vec3(0.95, 0.84, 0.66) * spec * uSpecStrength;

        // Warm 3200K Golden Fresnel Rim Light
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.7);
        float rimMask = smoothstep(-0.20, 0.55, dot(N, L) + 0.30);
        col += uRimColor * fresnel * rimMask * uRimStrength;

        col += uEmissive;

        // Subtle atmospheric distance perspective
        if (uFogDensity > 0.0001) {
          float dist = length(cameraPosition - vPosW);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor * 0.65, 0.0, 0.65));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: options.side ?? THREE.FrontSide,
  });
}

// ----------------------------------------------------------------------------
// 2. GHIBLI ATMOSPHERIC SKY DOME + VOLUMETRIC DRIFTING CUMULUS CLOUDS
// Vivid saturated Mediterranean azure sky + warm golden-cream clouds kept
// cleanly below Bloom threshold (only sun core exceeds 1.3!)
// ----------------------------------------------------------------------------
export function createGhibliSkyDome() {
  const geo = new THREE.SphereGeometry(85, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.24, -0.74).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      ${GLSL_NOISE}

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.1, 1.0);

        // Rich Studio Ghibli Mediterranean coastal sky (vivid azure -> cerulean -> golden apricot horizon!)
        vec3 zenith  = vec3(0.05, 0.28, 0.65);
        vec3 midSky  = vec3(0.16, 0.52, 0.78);
        vec3 horizon = vec3(0.92, 0.76, 0.52);
        vec3 seaLow  = vec3(0.18, 0.48, 0.66);

        vec3 sky = mix(horizon, midSky, smoothstep(0.0, 0.24, h));
        sky = mix(sky, zenith, smoothstep(0.22, 0.72, h));
        sky = mix(seaLow, sky, smoothstep(-0.05, 0.02, h));

        // Warm golden sun glow & crisp sun core (core triggers subtle bloom!)
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        sky += vec3(0.85, 0.58, 0.28) * pow(sunDot, 12.0) * 0.45;
        sky += vec3(1.65, 1.38, 0.92) * smoothstep(0.995, 0.999, sunDot) * 0.95;

        // Towering billowing painterly Ghibli cumulus clouds!
        float cloudPlaneMask = smoothstep(0.02, 0.13, h) * (1.0 - smoothstep(0.46, 0.78, h));
        vec2 cUv = vec2(atan(d.x, -d.z) * 1.75 + uTime * 0.020, h * 4.6);
        float puff1 = fbm2(cUv * vec2(1.45, 1.85));
        float puff2 = fbm2(cUv * vec2(3.1, 3.4) + vec2(3.7 - uTime * 0.015, 1.2));
        float billow = puff1 * 0.68 + puff2 * 0.32;

        float towerProfile = smoothstep(0.42, 0.68, billow + (0.16 - abs(h - 0.18)) * 0.55);
        float cloudAlpha = clamp(towerProfile * cloudPlaneMask * 1.12, 0.0, 1.0);

        // Rich sculptural cloud shading: lavender-peach shadow bellies vs warm cream sunlit crowns!
        float cloudLight = smoothstep(0.32, 0.72, puff1 * 0.60 + h * 0.95 + sunDot * 0.25);
        vec3 cloudShadow = vec3(0.46, 0.44, 0.58);
        vec3 cloudWarm   = vec3(0.86, 0.68, 0.52);
        vec3 cloudSunlit = vec3(0.98, 0.92, 0.80);

        vec3 cloudCol = mix(cloudShadow, cloudWarm, smoothstep(0.0, 0.52, cloudLight));
        cloudCol = mix(cloudCol, cloudSunlit, smoothstep(0.48, 0.96, cloudLight));

        vec3 finalCol = mix(sky, cloudCol, cloudAlpha);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// ----------------------------------------------------------------------------
// 3. GHIBLI FRESNEL SHIMMERING OCEAN SHADER WITH FOAM & HDR SUN SPARKLES
// ----------------------------------------------------------------------------
export function createGhibliOcean() {
  const geo = new THREE.PlaneGeometry(180, 95, 96, 64);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScrollX: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.24, -0.74).normalize() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uScrollX;
      varying vec3 vPosW;
      varying vec2 vWaveUv;
      void main() {
        vec3 p = position;
        float wx = p.x + uScrollX;
        float wz = p.z;
        p.y += sin(wx * 0.45 + uTime * 2.1 + wz * 0.25) * 0.10
             + cos(wx * 0.85 - uTime * 1.7 + wz * 0.65) * 0.06;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vPosW = wp.xyz;
        vWaveUv = vec2(wx, wz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vPosW;
      varying vec2 vWaveUv;

      ${GLSL_NOISE}

      void main() {
        vec2 uv = vWaveUv;
        float t = uTime;

        float n1 = vnoise2(uv * vec2(0.55, 0.95) + vec2(t * 0.42, t * 0.24));
        float n2 = vnoise2(uv * vec2(1.45, 2.15) + vec2(-t * 0.65, t * 0.36));
        float n3 = vnoise2(uv * vec2(3.60, 4.90) + vec2(t * 1.10, -t * 0.72));

        vec3 N = normalize(vec3(
          (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.24 + (n3 - 0.5) * 0.18,
          1.0,
          (n2 - 0.5) * 0.30 + (n3 - 0.5) * 0.22
        ));
        vec3 V = normalize(cameraPosition - vPosW);
        vec3 L = normalize(uSunDir);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);

        // Deep vivid Mediterranean turquoise-to-cobalt water (inspired by K2_ghibli_coast!)
        float depthFactor = smoothstep(-2.0, -45.0, vPosW.z);
        vec3 shallowCol = vec3(0.02, 0.44, 0.52);
        vec3 midCol     = vec3(0.01, 0.26, 0.46);
        vec3 deepCol    = vec3(0.04, 0.20, 0.44);
        vec3 waterCol   = mix(shallowCol, midCol, smoothstep(0.0, 0.45, depthFactor));
        waterCol        = mix(waterCol, deepCol, smoothstep(0.4, 1.0, depthFactor));

        float crest = smoothstep(0.60, 0.76, n1 * 0.55 + n2 * 0.45);
        waterCol = mix(waterCol, vec3(0.10, 0.58, 0.66), crest * 0.52);

        vec3 skyReflect = mix(vec3(0.20, 0.58, 0.78), vec3(0.86, 0.72, 0.52), smoothstep(0.3, 0.9, depthFactor));
        vec3 col = mix(waterCol, skyReflect, clamp(fresnel * 0.62, 0.0, 0.68));

        // Crisp sparkling Ghibli sun-glitter jewels across the ocean!
        vec3 R = reflect(-L, N);
        float specBase = max(dot(R, V), 0.0);
        float sparkleNoise = vnoise2(uv * vec2(2.8, 5.8) + vec2(t * 1.5, -t * 0.9));
        float sparkle = pow(specBase, 34.0) * smoothstep(0.52, 0.78, sparkleNoise) * 2.6;
        float broadGlint = pow(specBase, 9.0) * 0.42;
        col += vec3(1.40, 1.24, 0.92) * (sparkle + broadGlint);

        // Delicate white shoreline foam near promenade cliff
        float shoreBand = exp(-abs(vPosW.z + 3.2) * 0.65);
        float foam = smoothstep(0.50, 0.68, n2 * 0.6 + n3 * 0.4 + sin(vPosW.z * 2.4 + t * 2.2) * 0.14);
        col = mix(col, vec3(0.92, 0.95, 0.96), clamp(shoreBand * foam * 0.75, 0.0, 0.78));

        float horizonMist = smoothstep(38.0, 84.0, length(cameraPosition - vPosW));
        col = mix(col, vec3(0.76, 0.72, 0.60), horizonMist * 0.78);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

// ----------------------------------------------------------------------------
// 4. WET ASPHALT RIPPLED REFLECTOR SHADER (for THREE.Reflector in World 3!)
// ----------------------------------------------------------------------------
export function createWetAsphaltReflectorShader() {
  return {
    name: 'WetAsphaltReflectorShader',
    uniforms: {
      color: { value: new THREE.Color(0x0c1522) },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uTime: { value: 0 },
      uScrollX: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vPosW;
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uScrollX;
      varying vec4 vUv;
      varying vec3 vPosW;

      ${GLSL_NOISE}

      void main() {
        vec2 roadCoord = vec2(vPosW.x + uScrollX, vPosW.z);

        float puddle = smoothstep(0.24, 0.62, fbm2(roadCoord * 0.35 + vec2(2.1, 4.7)));
        float grain  = vnoise2(roadCoord * 12.0) * 0.5 + vnoise2(roadCoord * 28.0) * 0.5;

        // Animated concentric raindrop ripples across the wet street!
        vec2 cell = floor(roadCoord * 1.45);
        vec2 f = fract(roadCoord * 1.45) - 0.5;
        float h = hash21(cell);
        float rippleT = fract(uTime * 1.15 + h * 6.283);
        float d = length(f);
        float ring = sin((d - rippleT * 0.45) * 44.0) * exp(-d * 7.5) * (1.0 - rippleT) * smoothstep(0.0, 0.08, rippleT);
        vec2 rippleOffset = normalize(f + 1e-4) * ring * 0.015;

        vec4 projUv = vUv;
        float microPerturb = (grain - 0.5) * (0.020 - puddle * 0.012);
        projUv.x += (rippleOffset.x + microPerturb) * projUv.w;
        projUv.y += (rippleOffset.y + microPerturb * 1.35) * projUv.w;

        vec3 reflC = texture2DProj(tDiffuse, projUv).rgb;
        vec4 pUp = projUv; pUp.y += 0.009 * projUv.w;
        vec4 pDn = projUv; pDn.y -= 0.009 * projUv.w;
        vec3 reflBlur = (reflC * 0.58 + texture2DProj(tDiffuse, pUp).rgb * 0.21 + texture2DProj(tDiffuse, pDn).rgb * 0.21);

        vec3 V = normalize(cameraPosition - vPosW);
        float fresnel = clamp(0.35 + 0.65 * pow(1.0 - max(V.y, 0.0), 2.3), 0.0, 1.0);

        vec3 asphaltBase = color * (0.55 + grain * 0.55) * (1.0 - puddle * 0.45);
        float laneLine = smoothstep(0.09, 0.04, abs(vPosW.z + 0.85)) * smoothstep(0.45, 0.55, sin(roadCoord.x * 1.4));
        asphaltBase += vec3(0.18, 0.22, 0.26) * laneLine * 0.30;

        float reflWeight = mix(0.45, 0.88, puddle) * fresnel;
        vec3 col = mix(asphaltBase, reflBlur * 0.96, reflWeight);

        col += vec3(0.03, 0.16, 0.22) * abs(ring) * 0.45;

        float dist = length(cameraPosition - vPosW);
        float fogF = 1.0 - exp(-0.038 * 0.038 * dist * dist);
        col = mix(col, vec3(0.010, 0.020, 0.040), clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  };
}

// ----------------------------------------------------------------------------
// 5. ASTRAL STARLIGHT & VIOLET-INDIGO NEBULA SKY DOME (World 4)
// Deep velvety midnight cosmos so golden lanterns, origami cranes & 5 portals POP!
// ----------------------------------------------------------------------------
export function createAstralNebulaSkyDome() {
  const geo = new THREE.SphereGeometry(90, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;

      ${GLSL_NOISE}

      void main() {
        vec3 d = normalize(vDir);
        vec2 sph = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));

        // Rich velvety deep cosmic indigo & violet nebula (kept strictly below bloom threshold!)
        vec3 voidCol   = vec3(0.008, 0.010, 0.042);
        vec3 indigoCol = vec3(0.045, 0.028, 0.145);
        vec3 violetNeb = vec3(0.220, 0.075, 0.360);
        vec3 magNeb    = vec3(0.340, 0.095, 0.340);
        vec3 goldDust  = vec3(0.550, 0.380, 0.140);

        float band = exp(-pow(d.y * 2.2 - sin(sph.x * 1.4) * 0.45, 2.0));
        vec2 nUv = sph * vec2(1.8, 2.6) + vec2(uTime * 0.015, -uTime * 0.008);
        float nA = fbm2(nUv);
        float nB = fbm2(nUv * 2.2 + vec2(nA * 1.8, -nA * 1.4));
        float nC = fbm2(nUv * 3.8 + vec2(-2.3, 5.1));

        vec3 col = mix(voidCol, indigoCol, smoothstep(0.22, 0.85, nA * 0.65 + band * 0.50));
        col += violetNeb * smoothstep(0.40, 0.84, nB) * (0.40 + band * 0.72);
        col += magNeb * smoothstep(0.56, 0.90, nB * nA * 1.65) * 0.48;
        col += goldDust * smoothstep(0.68, 0.92, nC) * band * 0.24;

        // Crisp pinpoint twinkling starfield!
        vec3 cell1 = floor(d * 155.0);
        vec3 f1 = fract(d * 155.0) - 0.5;
        float r1 = hash31(cell1);
        if (r1 > 0.964) {
          float dist1 = length(f1);
          float twinkle = 0.72 + 0.28 * sin(uTime * 4.5 + r1 * 120.0);
          float star = smoothstep(0.22, 0.02, dist1) * twinkle;
          vec3 sCol = mix(vec3(0.70, 0.82, 1.15), vec3(1.18, 0.98, 0.62), fract(r1 * 97.3));
          col += sCol * star * 1.15;
        }

        // Hero celestial stars
        vec3 cell2 = floor(d * 62.0);
        vec3 f2 = fract(d * 62.0) - 0.5;
        float r2 = hash31(cell2 + 19.7);
        if (r2 > 0.985) {
          float dist2 = length(f2);
          float twinkle2 = 0.78 + 0.22 * sin(uTime * 3.1 + r2 * 85.0);
          float core = smoothstep(0.20, 0.01, dist2);
          float halo = exp(-dist2 * 10.0) * 0.35;
          vec3 sCol2 = mix(vec3(0.80, 0.88, 1.35), vec3(1.35, 1.08, 0.52), fract(r2 * 53.1));
          col += sCol2 * (core + halo) * twinkle2 * 1.10;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// ----------------------------------------------------------------------------
// 6. DIMENSIONAL PORTAL RING ENERGY SHADER (World 4 — Crisp Golden-Violet Fire!)
// ----------------------------------------------------------------------------
export function createPortalEnergyMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: 0 },
      uCyanBlend: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      uniform float uCyanBlend;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Razor-crisp concentric luminous energy rings (won't wash out into white blob!)
        float ringMain  = exp(-pow((r - 0.85) * 26.0, 2.0));
        float ringInner = exp(-pow((r - 0.75) * 32.0, 2.0)) * 0.52;
        float ringOuter = exp(-pow((r - 0.94) * 28.0, 2.0)) * 0.45;

        float swirl = 0.62 + 0.38 * sin(ang * 12.0 - uTime * 3.2 + uPhase);
        float ticks = 0.68 + 0.32 * sin(ang * 48.0 + uTime * 1.4);

        vec3 goldCol   = vec3(1.28, 0.92, 0.30);
        vec3 violetCol = vec3(0.58, 0.32, 1.18);
        vec3 cyanCol   = vec3(0.20, 1.15, 1.48);

        vec3 baseGold = mix(goldCol, cyanCol, uCyanBlend);
        vec3 col = baseGold * ringMain * (0.95 + swirl * 0.40)
                 + mix(violetCol, cyanCol, uCyanBlend * 0.65) * ringOuter * ticks * 0.90
                 + vec3(1.05, 0.82, 0.45) * ringInner * swirl * 0.72;

        // Subtle ethereal inner shimmer membrane (kept translucent so deep nebula & cranes show through!)
        float innerGlow = smoothstep(0.82, 0.25, r) * 0.055 * (0.6 + 0.4 * sin(r * 16.0 - uTime * 3.6 + ang * 3.0));
        col += mix(violetCol * 0.65, cyanCol * 0.65, uCyanBlend) * innerGlow;

        float alpha = clamp((ringMain + ringInner + ringOuter) * 0.85 + innerGlow, 0.0, 0.92);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
