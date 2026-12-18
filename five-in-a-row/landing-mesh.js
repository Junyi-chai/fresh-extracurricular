(() => {
  'use strict';
  const BOARD_HALF_EXTENT = 5.65;
  // 15 Black + 15 White tactical 11x11 game; (0, 0) completes Black's winning diagonal.
  const BOARD_STONES = [
    [-2, -2, 0], [-1, -1, 0], [1, 1, 0], [2, 2, 0],
    [-2, 1, 0], [-1, 1, 0], [0, 1, 0],
    [0, -2, 0], [1, -2, 0], [2, -1, 0], [-2, -1, 0],
    [-1, 2, 0], [1, -4, 0], [-4, 2, 0], [4, -1, 0],
    [-3, -3, 1], [3, 3, 1],
    [-3, 1, 1], [2, 1, 1],
    [0, -1, 1], [-1, 0, 1], [1, 0, 1],
    [2, -2, 1], [2, -3, 1], [3, -2, 1], [3, -1, 1],
    [-2, 2, 1], [-2, 3, 1], [-1, 4, 1], [0, 2, 1],
  ];

  const meshVertexSource = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    layout(location = 1) in vec3 aNormal;
    layout(location = 2) in float aSurface;

    uniform mat4 uViewProjection;
    uniform mat4 uModel;
    uniform mat3 uNormalMatrix;
    uniform vec2 uClipShift;

    out vec3 vWorld;
    out vec3 vLocal;
    out vec3 vNormal;
    out float vSurface;
    out float vTone;

    void main() {
      vec4 world = uModel * vec4(aPosition, 1.0);
      vec4 clip = uViewProjection * world;
      clip.xy += uClipShift * clip.w;
      gl_Position = clip;
      vWorld = world.xyz;
      vLocal = aPosition;
      vNormal = normalize(uNormalMatrix * aNormal);
      vSurface = aSurface;
      vTone = 0.0;
    }
  `;

  const boardStoneVertexSource = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    layout(location = 1) in vec3 aNormal;
    layout(location = 2) in float aSurface;
    layout(location = 3) in vec3 aInstance;

    uniform mat4 uViewProjection;
    uniform vec2 uClipShift;

    out vec3 vWorld;
    out vec3 vLocal;
    out vec3 vNormal;
    out float vSurface;
    out float vTone;

    void main() {
      vec4 world = vec4(aPosition.x + aInstance.x, aPosition.y + 0.14, aPosition.z + aInstance.y, 1.0);
      vec4 clip = uViewProjection * world;
      clip.xy += uClipShift * clip.w;
      gl_Position = clip;
      vWorld = world.xyz;
      vLocal = aPosition;
      vNormal = normalize(aNormal);
      vSurface = aSurface;
      vTone = aInstance.z;
    }
  `;

  const shadowVertexSource = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    layout(location = 1) in vec3 aNormal;
    layout(location = 2) in float aSurface;
    uniform mat4 uViewProjection;
    uniform vec2 uClipShift;
    uniform vec2 uShadowCenter;
    out vec2 vStoneLocal;
    out vec2 vCastLocal;
    void main() {
      vec3 world = vec3(aPosition.x + uShadowCenter.x, 0.002, aPosition.z + uShadowCenter.y);
      vec4 clip = uViewProjection * vec4(world, 1.0);
      clip.xy += uClipShift * clip.w;
      gl_Position = clip;
      vStoneLocal = world.xz;
      vCastLocal = aPosition.xz;
    }
  `;

  const boardShadowVertexSource = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    layout(location = 1) in vec3 aNormal;
    layout(location = 2) in float aSurface;
    layout(location = 3) in vec3 aInstance;
    uniform mat4 uViewProjection;
    uniform vec2 uClipShift;
    out vec2 vStoneLocal;
    out vec2 vCastLocal;
    void main() {
      vec3 world = vec3(aPosition.x + aInstance.x, 0.002, aPosition.z + aInstance.y);
      vec4 clip = uViewProjection * vec4(world, 1.0);
      clip.xy += uClipShift * clip.w;
      gl_Position = clip;
      vStoneLocal = aPosition.xz;
      vCastLocal = aPosition.xz;
    }
  `;

  const boardFragmentSource = `#version 300 es
    precision highp float;
    in vec3 vWorld;
    in vec3 vNormal;
    in float vSurface;
    uniform vec3 uCamera;
    uniform float uWinReveal;
    out vec4 outColor;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                 mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm2(vec2 p) {
      float sum = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 3; i++) {
        sum += amp * (noise2(p) - 0.5);
        p = p * 2.07 + vec2(13.1, 7.7);
        amp *= 0.5;
      }
      return sum;
    }
    float ditherMask(vec2 fragCoord) {
      float n = hash21(fragCoord);
      float m = hash21(fragCoord + vec2(37.0, 19.0));
      return (n + m - 1.0) / 255.0;
    }
    vec3 linearToSrgb(vec3 c) {
      c = max(c, vec3(0.0));
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(hi, lo, lessThanEqual(c, vec3(0.0031308)));
    }
    float ggxNormalDist(float NdotH, float alpha) {
      float a2 = alpha * alpha;
      float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
      return a2 / max(3.14159265 * d * d, 1e-4);
    }
    float ggxSmithG1(float NdotX, float k) {
      return NdotX / max(NdotX * (1.0 - k) + k, 1e-4);
    }

    float kayaGrain(vec2 p) {
      float warp = 0.24 * sin(p.x * 0.38 + 0.6) + 0.14 * fbm2(vec2(p.x * 0.35, p.y * 0.72));
      float ringCoord = p.y * 2.15 + warp;
      float rings = sin(ringCoord * 3.14159 + fbm2(vec2(p.x * 0.8, p.y * 1.4)) * 1.2);
      float earlywood = smoothstep(-0.7, 0.85, rings) - 0.5;
      float broad = fbm2(vec2(p.x * 0.32, p.y * 1.35));
      float medium = fbm2(vec2(p.x * 1.6, p.y * 6.5));
      float fiberFreqFade = 1.0 - smoothstep(0.04, 0.22, fwidth(p.y) * 18.0);
      float fibers = (pow(0.5 + 0.5 * sin((p.y + warp * 0.12) * 118.0 + noise2(vec2(p.x * 2.0, p.y * 7.0)) * 2.4), 12.0) - 0.22) * fiberFreqFade;
      float pores = (noise2(vec2(p.x * 5.5, p.y * 28.0)) - 0.5) * fiberFreqFade;
      return broad * 0.11 + earlywood * 0.052 + medium * 0.042 - fibers * 0.026 + pores * 0.018;
    }

    void main() {
      vec3 n = normalize(vNormal);
      vec3 view = normalize(uCamera - vWorld);
      vec3 key = normalize(vec3(-0.36, 0.86, -0.35));
      vec3 fill = normalize(vec3(0.45, 0.72, 0.52));

      vec3 color;
      if (vSurface > 0.5) {
        vec2 p = vWorld.xz;
        float g0 = kayaGrain(p);
        float gx = kayaGrain(p + vec2(0.025, 0.0)) - g0;
        float gz = kayaGrain(p + vec2(0.0, 0.025)) - g0;
        vec3 woodNormal = normalize(vec3(-gx * 0.55, 1.0, -gz * 0.55));

        // Subtle plank-to-center tonal warmth variation matching traditional kaya boards.
        float boardTone = 1.0 - 0.045 * smoothstep(2.2, 6.2, length(p));
        float plankShift = 0.014 * sin(p.y * 0.65 + 0.4);
        vec3 baseWood = vec3(0.818, 0.598, 0.278) * boardTone
                      + vec3(g0 * 0.80 + plankShift, g0 * 0.65 + plankShift * 0.7, g0 * 0.44);

        // Bounded 11x11 Goban grid (-5.0 .. +5.0) with slightly bolder outer border.
        float aaX = max(fwidth(p.x) * 0.65, 0.0012);
        float aaZ = max(fwidth(p.y) * 0.65, 0.0012);
        float dx = abs(fract(p.x + 0.5) - 0.5);
        float dz = abs(fract(p.y + 0.5) - 0.5);

        float isOuterX = step(4.5, abs(p.x));
        float isOuterZ = step(4.5, abs(p.y));
        float halfWX = max(fwidth(p.x) * 0.52, mix(0.0062, 0.0086, isOuterX));
        float halfWZ = max(fwidth(p.y) * 0.52, mix(0.0062, 0.0086, isOuterZ));
        float outerCap = max(halfWX, halfWZ);

        float spanX = 1.0 - smoothstep(5.0 + outerCap - aaX, 5.0 + outerCap + aaX, abs(p.x));
        float spanZ = 1.0 - smoothstep(5.0 + outerCap - aaZ, 5.0 + outerCap + aaZ, abs(p.y));
        float gridAreaX = 1.0 - smoothstep(5.25 - aaX, 5.25 + aaX, abs(p.x));
        float gridAreaZ = 1.0 - smoothstep(5.25 - aaZ, 5.25 + aaZ, abs(p.y));

        float lineX = (1.0 - smoothstep(halfWX - aaX, halfWX + aaX, dx)) * gridAreaX * spanZ;
        float lineZ = (1.0 - smoothstep(halfWZ - aaZ, halfWZ + aaZ, dz)) * gridAreaZ * spanX;
        float line = max(lineX, lineZ);

        // Five traditional 11x11 hoshi star points: center (0,0) and four corners (+/-3, +/-3).
        float starDist = min(length(p), length(abs(p) - vec2(3.0)));
        float starAA = max(aaX, aaZ);
        float starRadius = max(0.056, starAA * 1.6);
        float star = 1.0 - smoothstep(starRadius - starAA, starRadius + starAA, starDist);
        float inkMask = clamp(max(line * 0.94, star * 0.96), 0.0, 1.0);

        vec3 inkColor = vec3(0.205, 0.135, 0.060);
        vec3 albedo = mix(baseWood, inkColor, inkMask);

        // Winning diagonal (-2,-2)..(2,2) highlight and stone rings when the winning move lands.
        if (uWinReveal > 0.001) {
          float winAA = max(aaX, aaZ) * 1.15;
          vec2 diagDir = vec2(0.70710678, 0.70710678);
          float proj = dot(p, diagDir);
          float perp = abs(p.x - p.y) * 0.70710678;
          float reach = 2.8284271 * smoothstep(0.05, 0.85, uWinReveal);
          float segDist = length(vec2(max(abs(proj) - reach, 0.0), perp));
          float lineAlpha = smoothstep(0.0, 0.30, uWinReveal);
          float lineHalo = (1.0 - smoothstep(0.095 - winAA, 0.095 + winAA, segDist)) * lineAlpha;
          float lineCore = (1.0 - smoothstep(0.056 - winAA, 0.056 + winAA, segDist)) * lineAlpha;

          float slot = clamp(round((p.x + p.y) * 0.5), -2.0, 2.0);
          float slotProgress = smoothstep(abs(slot) * 0.16, abs(slot) * 0.16 + 0.42, uWinReveal);
          float distToStone = length(p - vec2(slot, slot));
          float isWinningMove = 1.0 - step(0.5, abs(slot));
          float ringInner = 0.440;
          float ringOuter = mix(0.492, 0.515, isWinningMove);
          float ringCore = smoothstep(ringInner - winAA, ringInner + winAA, distToStone)
                         * (1.0 - smoothstep(ringOuter - winAA, ringOuter + winAA, distToStone))
                         * slotProgress;
          float ringHalo = smoothstep(0.415 - winAA, 0.415 + winAA, distToStone)
                         * (1.0 - smoothstep(ringOuter + 0.028 - winAA, ringOuter + 0.028 + winAA, distToStone))
                         * slotProgress;

          float winHalo = clamp(max(lineHalo * 0.68, ringHalo * 0.78), 0.0, 1.0);
          float winCore = clamp(max(lineCore * 0.96, ringCore * 0.98), 0.0, 1.0);
          albedo = mix(albedo, vec3(0.97, 0.90, 0.74), winHalo);
          albedo = mix(albedo, vec3(0.275, 0.014, 0.009), winCore);
        }

        // Subtle perimeter shading near the outer board edge for crisp framing.
        float edgeDist = max(abs(p.x), abs(p.y));
        float edgeAO = 1.0 - 0.045 * smoothstep(5.32, 5.65, edgeDist);

        float NdotV = max(dot(woodNormal, view), 0.08);
        float NdotKey = max(dot(woodNormal, key), 0.0);
        float NdotFill = max(dot(woodNormal, fill), 0.0);
        float diffuse = 0.72 + 0.24 * NdotKey + 0.08 * NdotFill;

        // Satin wood lacquer specular (GGX) that responds gently when the board tilts.
        vec3 halfKey = normalize(key + view);
        float alpha = mix(0.42, 0.30, inkMask);
        float alphaSq = alpha * alpha;
        float k = (alpha + 1.0) * (alpha + 1.0) * 0.125;
        float D = ggxNormalDist(max(dot(woodNormal, halfKey), 0.0), alphaSq);
        float G = ggxSmithG1(NdotV, k) * ggxSmithG1(max(NdotKey, 0.05), k);
        float F = 0.030 + 0.970 * pow(1.0 - max(dot(halfKey, view), 0.0), 5.0);
        float spec = (D * G * F) / max(4.0 * NdotV * max(NdotKey, 0.05), 0.08);

        color = albedo * diffuse * edgeAO;
        color += vec3(0.95, 0.84, 0.64) * spec * (0.28 + 0.20 * inkMask);
      } else {
        float sideGrain = 0.5 + 0.5 * sin((vWorld.x + vWorld.z) * 22.0 + noise2(vWorld.xz * 2.4) * 2.1);
        float keyLight = max(dot(n, key), 0.0);
        float fillLight = max(dot(n, fill), 0.0);
        float sideAO = mix(0.76, 1.0, smoothstep(-0.43, -0.04, vWorld.y));
        float sideLight = (0.64 + 0.11 * sideGrain + 0.22 * keyLight + 0.08 * fillLight) * sideAO;

        vec3 halfKey = normalize(key + view);
        float bevelSpec = pow(max(dot(n, halfKey), 0.0), 22.0) * smoothstep(0.05, 0.78, n.y) * 0.22;
        vec3 sideWood = mix(vec3(0.420, 0.255, 0.110), vec3(0.735, 0.525, 0.238), smoothstep(0.18, 0.86, n.y));
        color = sideWood * sideLight + vec3(0.96, 0.84, 0.62) * bevelSpec;
      }

      vec3 srgb = linearToSrgb(color) + vec3(ditherMask(gl_FragCoord.xy));
      outColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
    }
  `;

  const stoneFragmentSource = `#version 300 es
    precision highp float;
    in vec3 vWorld;
    in vec3 vLocal;
    in vec3 vNormal;
    in float vTone;
    uniform vec3 uCamera;
    uniform vec3 uWarmDirection;
    uniform vec3 uWarmRight;
    uniform vec3 uWarmUp;
    uniform vec3 uRimDirection;
    uniform vec3 uRimRight;
    uniform vec3 uRimUp;
    uniform vec3 uStoneUp;
    uniform float uPaperReveal;
    uniform float uStoneHeight;
    out vec4 outColor;

    float hash21(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 19.19);
      return fract(p.x * p.y);
    }
    float noise2(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                 mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm2(vec2 p) {
      float sum = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 3; i++) {
        sum += amp * (noise2(p) - 0.5);
        p = p * 2.03 + vec2(17.3, 9.2);
        amp *= 0.5;
      }
      return sum;
    }
    float ditherMask(vec2 fragCoord) {
      float n = hash21(fragCoord);
      float m = hash21(fragCoord + vec2(29.0, 41.0));
      return (n + m - 1.0) / 255.0;
    }
    vec3 linearToSrgb(vec3 c) {
      c = max(c, vec3(0.0));
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(hi, lo, lessThanEqual(c, vec3(0.0031308)));
    }
    float roundedCard(vec3 reflected, vec3 direction, vec3 right, vec3 up,
                      vec2 halfSize, float corner, float softness) {
      float facingCard = dot(reflected, direction);
      if (facingCard <= 0.0) return 0.0;
      float forward = max(facingCard, 0.34);
      vec2 point = vec2(dot(reflected, right), dot(reflected, up)) / forward;
      vec2 q = abs(point) - halfSize + corner;
      float distanceToCard = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
      return 1.0 - smoothstep(-softness, softness, distanceToCard);
    }
    float ggxNormalDist(float NdotH, float alpha) {
      float a2 = alpha * alpha;
      float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
      return a2 / max(3.14159265 * d * d, 1e-4);
    }
    float ggxSmithG1(float NdotX, float k) {
      return NdotX / max(NdotX * (1.0 - k) + k, 1e-4);
    }
    vec3 ggxSpecular(vec3 n, vec3 v, vec3 l, float roughness, float F0, float lightScale) {
      float NdotL = max(dot(n, l), 0.0);
      if (NdotL <= 0.0) return vec3(0.0);
      vec3 h = normalize(v + l);
      float NdotV = max(dot(n, v), 0.04);
      float NdotH = max(dot(n, h), 0.0);
      float HdotV = max(dot(h, v), 0.0);
      float alpha = clamp(roughness * roughness, 0.015, 0.9);
      float k = (roughness + 1.0) * (roughness + 1.0) * 0.125;
      float D = ggxNormalDist(NdotH, alpha);
      float G = ggxSmithG1(NdotV, k) * ggxSmithG1(NdotL, k);
      float F = F0 + (1.0 - F0) * pow(1.0 - HdotV, 5.0);
      float spec = (D * G * F) / max(4.0 * NdotV * NdotL, 0.02);
      return vec3(spec * NdotL * lightScale);
    }
    float softExposure(float x) {
      const float knee = 0.42;
      const float range = 0.46;
      return x <= knee ? x : knee + range * (1.0 - exp(-(x - knee) / range));
    }

    float slateMicroHeight(vec3 p) {
      float radial = length(p.xz);
      float lathe = sin(radial * 42.0) * 0.08 * smoothstep(0.05, 0.24, radial);
      float grain = fbm2(p.xz * 20.0 + p.y * 9.0) * 0.62;
      return grain + lathe;
    }

    void main() {
      vec3 geomN = normalize(vNormal);
      vec3 view = normalize(uCamera - vWorld);

      // Attenuate micro-normal relief automatically when the stone is small on screen.
      float microFade = 1.0 - smoothstep(0.0025, 0.010, max(fwidth(vLocal.x), fwidth(vLocal.z)));
      vec3 tangent = cross(vec3(0.0, 1.0, 0.0), geomN);
      if (dot(tangent, tangent) < 1e-5) tangent = vec3(1.0, 0.0, 0.0);
      else tangent = normalize(tangent);
      vec3 bitangent = normalize(cross(geomN, tangent));

      float h0 = slateMicroHeight(vLocal);
      float ht = slateMicroHeight(vLocal + tangent * 0.006);
      float hb = slateMicroHeight(vLocal + bitangent * 0.006);
      float bumpStrength = 0.0085 * microFade;
      vec3 n = normalize(geomN - tangent * ((ht - h0) / 0.006) * bumpStrength
                               - bitangent * ((hb - h0) / 0.006) * bumpStrength);

      float facing = max(dot(n, view), 0.0);
      vec3 reflected = reflect(-view, n);

      float roughNoise = fbm2(vLocal.xz * 18.0 + vLocal.y * 10.0);
      float roughness = clamp(0.255 + roughNoise * 0.045 * microFade, 0.19, 0.32);

      // Deep Nachi-guro slate base color (vTone=0) vs. luminous Hamaguri clamshell ivory (vTone=1).
      float mineral = fbm2(vLocal.xz * 12.0 + vLocal.y * 8.0);
      vec3 slateAlbedo = vec3(0.0095, 0.0090, 0.0088) + vec3(0.0014, 0.0013, 0.0012) * mineral;
      float shellBands = sin((vLocal.x * 16.0 + vLocal.z * 7.0) + fbm2(vLocal.xz * 6.5) * 1.5) * microFade;
      vec3 ivoryAlbedo = vec3(0.945, 0.905, 0.820) + vec3(0.016, 0.014, 0.011) * shellBands;
      vec3 albedo = mix(slateAlbedo, ivoryAlbedo, vTone);
      float stoneRoughness = clamp(roughness + vTone * 0.025, 0.19, 0.34);

      vec3 warmFillDirection = normalize(vec3(0.18, 0.45, 0.87));
      vec3 keyDirection = normalize(vec3(-0.38, 0.86, 0.33));
      vec3 upperDirection = normalize(vec3(0.12, 0.96, -0.24));
      vec3 studioRimDir = normalize(vec3(0.42, 0.30, -0.85));
      vec3 bounceDirection = normalize(vec3(0.65, 0.25, -0.71));

      float boardPresence = smoothstep(0.05, 0.85, uPaperReveal) * 0.65 + exp(-uStoneHeight * 1.15) * 0.35;
      vec3 environmentTint = mix(vec3(0.032, 0.088, 0.052), vec3(0.295, 0.195, 0.085), uPaperReveal);

      float faceFill = max(dot(n, warmFillDirection), 0.0);
      float keyFill = max(dot(n, keyDirection), 0.0);
      float upperFill = max(dot(n, upperDirection), 0.0);
      float bounceFill = max(dot(n, bounceDirection), 0.0);
      float underBounce = max(-dot(n, uStoneUp), 0.0);

      // Sculpted spherical falloff on ivory stones so they separate crisply from golden wood.
      float ivoryRimShade = 1.0 - vTone * 0.42 * pow(1.0 - facing, 1.5);
      float ambientBase = mix(0.42, 0.24, vTone);
      vec3 color = albedo * (ambientBase + faceFill * mix(0.85, 0.38, vTone)
                           + keyFill * mix(0.95, 0.62, vTone) + upperFill * mix(0.48, 0.26, vTone)) * ivoryRimShade;
      color += environmentTint * (bounceFill * 0.05 + underBounce * mix(0.18, 0.24, vTone) * boardPresence);

      // Roughness-aware softbox reflection + physically-based GGX specular lobes.
      float F0 = mix(0.042, 0.038, vTone);
      float fresnel = F0 + (1.0 - F0) * pow(1.0 - facing, 5.0);
      float cardRoughness = clamp(stoneRoughness + 0.08, 0.22, 0.44);
      float cardSoftness = 0.14 + cardRoughness * 0.55;
      float silhouetteGuard = smoothstep(0.05, 0.36, facing);
      float specWeight = mix(1.0, 0.55, vTone);

      float warmCard = roundedCard(reflected, uWarmDirection, uWarmRight, uWarmUp,
                                   vec2(0.64, 0.40), 0.18, cardSoftness) * 1.95 * silhouetteGuard;
      vec3 keyGGX = ggxSpecular(n, view, uWarmDirection, clamp(stoneRoughness + 0.06, 0.22, 0.44), F0, 1.35 * specWeight);
      vec3 upperGGX = ggxSpecular(n, view, upperDirection, clamp(stoneRoughness + 0.12, 0.28, 0.52), F0, 0.42 * specWeight);

      // Studio rim highlight anchored in world/studio space and faded when overhead so
      // no vertical line appears across the center of the settled top-down stone.
      float overheadFade = 1.0 - smoothstep(0.52, 0.92, uPaperReveal);
      float rimMask = smoothstep(0.04, 0.30, facing) * (1.0 - smoothstep(0.32, 0.78, facing));
      vec3 rimGGX = ggxSpecular(n, view, studioRimDir, 0.34, 0.048, 0.75 * overheadFade * rimMask * specWeight);

      color += vec3(1.0, 0.77, 0.52) * (warmCard * fresnel * specWeight + keyGGX);
      color += vec3(1.0, 0.92, 0.81) * upperGGX;
      color += vec3(0.92, 0.96, 0.88) * rimGGX;

      // Soft horizon environment wrap separates the stone cleanly from the pine backdrop.
      float horizon = pow(1.0 - abs(reflected.y), 2.2);
      vec3 horizonFill = mix(vec3(0.018, 0.042, 0.026), vec3(0.055, 0.038, 0.018), uPaperReveal);
      color += horizonFill * horizon * fresnel * mix(0.42, 0.18, vTone);

      color = vec3(softExposure(color.r), softExposure(color.g), softExposure(color.b));
      vec3 srgb = linearToSrgb(color) + vec3(ditherMask(gl_FragCoord.xy));
      outColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
    }
  `;

  const shadowFragmentSource = `#version 300 es
    precision highp float;
    in vec2 vStoneLocal;
    in vec2 vCastLocal;
    uniform float uShadowHeight;
    out vec4 outColor;
    vec3 linearToSrgb(vec3 c) {
      c = max(c, vec3(0.0));
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(hi, lo, lessThanEqual(c, vec3(0.0031308)));
    }
    void main() {
      vec2 d = vCastLocal - vec2(0.032, 0.040);
      float r = length(vStoneLocal);
      float broadRadius = 0.48 + uShadowHeight * 0.42;
      float contactRadius = 0.26 + uShadowHeight * 0.16;
      float broad = exp(-dot(d * vec2(0.95, 1.06), d * vec2(0.95, 1.06)) / (broadRadius * broadRadius * 1.55));
      float contact = exp(-dot(d, d) / (contactRadius * contactRadius));
      // Tight contact ambient-occlusion ring beneath the seated stone rim.
      float aoRing = exp(-(r * r) / (0.458 * 0.458)) * exp(-uShadowHeight * 3.8);
      float opacity = 0.22 * broad + 0.44 * exp(-uShadowHeight * 2.1) * contact + 0.50 * aoRing;
      opacity = min(opacity, 0.76);
      vec3 shadow = linearToSrgb(vec3(0.018, 0.011, 0.006));
      outColor = vec4(shadow, opacity);
    }
  `;

  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(out, a, b) {
    out[0] = a[1] * b[2] - a[2] * b[1];
    out[1] = a[2] * b[0] - a[0] * b[2];
    out[2] = a[0] * b[1] - a[1] * b[0];
    return out;
  }
  function normalize(out, v) {
    const n = Math.hypot(v[0], v[1], v[2]) || 1;
    out[0] = v[0] / n; out[1] = v[1] / n; out[2] = v[2] / n;
    return out;
  }
  function perspective(out, fovDegrees, aspect, near, far) {
    const f = 1 / Math.tan(fovDegrees * Math.PI / 360);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) / (near - far);
    out[11] = -1;
    out[14] = (2 * far * near) / (near - far);
    return out;
  }
  function lookAt(out, eye, target) {
    const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
    normalize(f, f);
    let s = cross([0, 0, 0], f, [0, 1, 0]);
    if (Math.hypot(s[0], s[1], s[2]) < 1e-6) s = cross(s, f, [0, 0, 1]);
    normalize(s, s);
    const u = cross([0, 0, 0], s, f);
    out[0] = s[0]; out[1] = u[0]; out[2] = -f[0]; out[3] = 0;
    out[4] = s[1]; out[5] = u[1]; out[6] = -f[1]; out[7] = 0;
    out[8] = s[2]; out[9] = u[2]; out[10] = -f[2]; out[11] = 0;
    out[12] = -dot(s, eye); out[13] = -dot(u, eye); out[14] = dot(f, eye); out[15] = 1;
    return out;
  }
  function multiply(out, a, b) {
    for (let c = 0; c < 4; c++) {
      const bi = c * 4;
      for (let r = 0; r < 4; r++) {
        out[bi + r] = a[r] * b[bi] + a[4 + r] * b[bi + 1]
                    + a[8 + r] * b[bi + 2] + a[12 + r] * b[bi + 3];
      }
    }
    return out;
  }

  function makeBoardGeometry() {
    const data = [];
    const push = (p, n, surface) => {
      data.push(p[0], p[1], p[2], n[0], n[1], n[2], surface);
    };
    const triVerts = (a, na, b, nb, c, nc, faceNormal, surface) => {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const face = cross([0, 0, 0], ab, ac);
      if (dot(face, faceNormal) < 0) {
        [b, c] = [c, b];
        [nb, nc] = [nc, nb];
      }
      push(a, na, surface); push(b, nb, surface); push(c, nc, surface);
    };

    const h = BOARD_HALF_EXTENT;
    const top = [[-h, 0, -h], [-h, 0, h], [h, 0, -h], [h, 0, h]];
    const upNormal = [0, 1, 0];
    triVerts(top[0], upNormal, top[1], upNormal, top[2], upNormal, upNormal, 1);
    triVerts(top[2], upNormal, top[1], upNormal, top[3], upNormal, upNormal, 1);

    const bevelRings = [
      { size: BOARD_HALF_EXTENT, y: 0, upWeight: 0.96, radialWeight: 0.28 },
      { size: 5.668, y: -0.007, upWeight: 0.78, radialWeight: 0.62 },
      { size: 5.680, y: -0.022, upWeight: 0.47, radialWeight: 0.88 },
      { size: 5.685, y: -0.044, upWeight: 0, radialWeight: 1 },
      { size: 5.685, y: -0.375, upWeight: 0, radialWeight: 1 },
      { size: 5.645, y: -0.43, upWeight: -0.66, radialWeight: 0.75 },
    ];
    const corners = (size, y) => [
      [-size, y, -size], [size, y, -size], [size, y, size], [-size, y, size],
    ];
    for (let layer = 0; layer < bevelRings.length - 1; layer++) {
      const upperRing = bevelRings[layer];
      const lowerRing = bevelRings[layer + 1];
      const upper = corners(upperRing.size, upperRing.y);
      const lower = corners(lowerRing.size, lowerRing.y);
      const dr = lowerRing.size - upperRing.size;
      const dy = lowerRing.y - upperRing.y;
      for (let edge = 0; edge < 4; edge++) {
        const next = (edge + 1) % 4;
        const radial = edge === 0 ? [0, 0, -1] : edge === 1 ? [1, 0, 0]
                    : edge === 2 ? [0, 0, 1] : [-1, 0, 0];
        const faceNormal = normalize([0, 0, 0], [radial[0] * -dy, dr, radial[2] * -dy]);
        const upperNormal = normalize([0, 0, 0], [
          radial[0] * upperRing.radialWeight,
          upperRing.upWeight,
          radial[2] * upperRing.radialWeight,
        ]);
        const lowerNormal = normalize([0, 0, 0], [
          radial[0] * lowerRing.radialWeight,
          lowerRing.upWeight,
          radial[2] * lowerRing.radialWeight,
        ]);
        triVerts(upper[edge], upperNormal, lower[edge], lowerNormal, upper[next], upperNormal, faceNormal, 0);
        triVerts(upper[next], upperNormal, lower[edge], lowerNormal, lower[next], lowerNormal, faceNormal, 0);
      }
    }

    const shadow = [
      [-3.8, 0, -3.8], [-3.8, 0, 3.8], [3.8, 0, -3.8],
      [3.8, 0, -3.8], [-3.8, 0, 3.8], [3.8, 0, 3.8],
    ];
    const shadowData = [];
    for (const p of shadow) shadowData.push(p[0], p[1], p[2], 0, 1, 0, 0);
    const tileShadow = [
      [-1.05, 0, -1.05], [-1.05, 0, 1.05], [1.05, 0, -1.05],
      [1.05, 0, -1.05], [-1.05, 0, 1.05], [1.05, 0, 1.05],
    ];
    const tileShadowData = [];
    for (const p of tileShadow) tileShadowData.push(p[0], p[1], p[2], 0, 1, 0, 0);
    return {
      board: new Float32Array(data),
      shadow: new Float32Array(shadowData),
      tileShadow: new Float32Array(tileShadowData),
    };
  }

  function cubic(a, b, c, d, t) {
    const u = 1 - t;
    return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
            u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
  }
  function makeStoneGeometry(around = 144, halfSteps = 28) {
    const profile = [];
    const segments = [
      [[0, -0.14], [0.22, -0.14], [0.42, -0.068], [0.42, 0], halfSteps],
      [[0.42, 0], [0.42, 0.068], [0.22, 0.14], [0, 0.14], halfSteps],
    ];
    for (const [a, b, c, d, count] of segments) {
      for (let i = profile.length ? 1 : 0; i <= count; i++) profile.push(cubic(a, b, c, d, i / count));
    }

    const data = [];
    const vertexAt = (ring, angle) => {
      const [radius, y] = profile[ring];
      const theta = (angle % around) * Math.PI * 2 / around;
      let dr, dy;
      if (ring === 0) { dr = profile[1][0] - profile[0][0]; dy = profile[1][1] - profile[0][1]; }
      else if (ring === profile.length - 1) {
        dr = profile[ring][0] - profile[ring - 1][0]; dy = profile[ring][1] - profile[ring - 1][1];
      } else {
        dr = profile[ring + 1][0] - profile[ring - 1][0];
        dy = profile[ring + 1][1] - profile[ring - 1][1];
      }
      let n;
      if (ring === 0) n = [0, -1, 0];
      else if (ring === profile.length - 1) n = [0, 1, 0];
      else n = normalize([0, 0, 0], [dy * Math.cos(theta), -dr, dy * Math.sin(theta)]);
      return { p: [radius * Math.cos(theta), y, radius * Math.sin(theta)], n };
    };
    const tri = (a, b, c) => {
      const ab = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]];
      const ac = [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]];
      const face = cross([0, 0, 0], ab, ac);
      const expected = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]];
      if (dot(face, expected) < 0) [b, c] = [c, b];
      for (const v of [a, b, c]) data.push(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], 0);
    };

    for (let ring = 0; ring < profile.length - 1; ring++) {
      for (let i = 0; i < around; i++) {
        const a = vertexAt(ring, i);
        const b = vertexAt(ring + 1, i);
        const c = vertexAt(ring, i + 1);
        const d = vertexAt(ring + 1, i + 1);
        tri(a, b, c);
        tri(c, b, d);
      }
    }
    return new Float32Array(data);
  }

  function create(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    let gl = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        depth: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    } catch (_) {
      return null;
    }
    if (!gl) return null;

    const shaders = [];
    const programs = [];
    const buffers = [];
    const vaos = [];
    let disposed = false;
    const locations = {};

    function shader(type, source) {
      const item = gl.createShader(type);
      if (!item) throw new Error('Unable to allocate WebGL shader');
      shaders.push(item);
      gl.shaderSource(item, source);
      gl.compileShader(item);
      if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) {
        throw new Error(`Landing mesh shader failed: ${gl.getShaderInfoLog(item) || 'unknown compile error'}`);
      }
      return item;
    }
    function program(vertexSource, fragmentSource) {
      const item = gl.createProgram();
      if (!item) throw new Error('Unable to allocate WebGL program');
      programs.push(item);
      gl.attachShader(item, shader(gl.VERTEX_SHADER, vertexSource));
      gl.attachShader(item, shader(gl.FRAGMENT_SHADER, fragmentSource));
      gl.linkProgram(item);
      if (!gl.getProgramParameter(item, gl.LINK_STATUS)) {
        throw new Error(`Landing mesh program failed: ${gl.getProgramInfoLog(item) || 'unknown link error'}`);
      }
      return item;
    }
    function uniformMap(item, names) {
      const map = {};
      for (const name of names) map[name] = gl.getUniformLocation(item, name);
      return map;
    }
    function geometry(data, instanceData = null) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      if (!vao || !buffer) throw new Error('Unable to allocate landing mesh geometry');
      vaos.push(vao); buffers.push(buffer);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const stride = 7 * Float32Array.BYTES_PER_ELEMENT;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 6 * Float32Array.BYTES_PER_ELEMENT);
      let instanceCount = 0;
      if (instanceData && instanceData.length) {
        const instanceBuffer = gl.createBuffer();
        if (!instanceBuffer) throw new Error('Unable to allocate landing mesh instances');
        buffers.push(instanceBuffer);
        gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, instanceData, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 3 * Float32Array.BYTES_PER_ELEMENT, 0);
        gl.vertexAttribDivisor(3, 1);
        instanceCount = instanceData.length / 3;
      }
      gl.bindVertexArray(null);
      return { vao, count: data.length / 7, instanceCount };
    }

    try {
      const meshProgram = program(meshVertexSource, boardFragmentSource);
      const stoneProgram = program(meshVertexSource, stoneFragmentSource);
      const boardStoneProgram = program(boardStoneVertexSource, stoneFragmentSource);
      const shadowProgram = program(shadowVertexSource, shadowFragmentSource);
      const boardShadowProgram = program(boardShadowVertexSource, shadowFragmentSource);
      locations.board = uniformMap(meshProgram, [
        'uViewProjection', 'uModel', 'uNormalMatrix', 'uClipShift', 'uCamera', 'uWinReveal',
      ]);
      const stoneUniforms = [
        'uViewProjection', 'uModel', 'uNormalMatrix', 'uClipShift', 'uCamera',
        'uWarmDirection', 'uWarmRight', 'uWarmUp', 'uRimDirection', 'uRimRight', 'uRimUp',
        'uStoneUp', 'uPaperReveal', 'uStoneHeight',
      ];
      locations.stone = uniformMap(stoneProgram, stoneUniforms);
      locations.boardStone = uniformMap(boardStoneProgram, stoneUniforms);
      locations.shadow = uniformMap(shadowProgram, ['uViewProjection', 'uClipShift', 'uShadowCenter', 'uShadowHeight']);
      locations.boardShadow = uniformMap(boardShadowProgram, ['uViewProjection', 'uClipShift', 'uShadowHeight']);

      const stoneInstances = new Float32Array(BOARD_STONES.flat());
      const boardData = makeBoardGeometry();
      const board = geometry(boardData.board);
      const shadow = geometry(boardData.shadow);
      const boardShadows = geometry(boardData.tileShadow, stoneInstances);
      const stone = geometry(makeStoneGeometry(144, 28));
      const boardStones = geometry(makeStoneGeometry(48, 12), stoneInstances);
      const projection = new Float32Array(16);
      const view = new Float32Array(16);
      const viewProjection = new Float32Array(16);
      const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const model = new Float32Array(16);
      const normalMatrix = new Float32Array(9);
      const boardNormalMatrix = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      const clipShift = new Float32Array(2);
      const camera = new Float32Array(3);
      const shadowCenter = new Float32Array(2);
      const centerView = new Float32Array(3);
      const studioNormal = new Float32Array(3);
      const cameraReflection = new Float32Array(3);
      const warmDirection = new Float32Array(3);
      const warmRight = new Float32Array(3);
      const warmUp = new Float32Array(3);
      const rimRight = new Float32Array(3);
      const rimUp = new Float32Array(3);
      const worldSoftbox = new Float32Array([-0.28, 0.69, -0.66]);
      normalize(worldSoftbox, worldSoftbox);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.frontFace(gl.CCW);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.disable(gl.BLEND);

      function setCommon(item, loc, shot, eye) {
        gl.useProgram(item);
        gl.uniformMatrix4fv(loc.uViewProjection, false, viewProjection);
        gl.uniform2fv(loc.uClipShift, clipShift);
        gl.uniform3fv(loc.uCamera, eye);
      }

      function projectWorldPoint(x, y, z, rect) {
        if (disposed || !canvas.width || !canvas.height) return null;
        const clipW = viewProjection[3] * x + viewProjection[7] * y + viewProjection[11] * z + viewProjection[15];
        if (!(clipW > 0)) return null;
        const clipX = viewProjection[0] * x + viewProjection[4] * y + viewProjection[8] * z + viewProjection[12]
          + clipShift[0] * clipW;
        const clipY = viewProjection[1] * x + viewProjection[5] * y + viewProjection[9] * z + viewProjection[13]
          + clipShift[1] * clipW;
        if (!Number.isFinite(clipX / clipW) || !Number.isFinite(clipY / clipW)) return null;
        if (!rect.width || !rect.height) return null;
        return {
          x: rect.left + (clipX / clipW + 1) * 0.5 * rect.width,
          y: rect.top + (1 - clipY / clipW) * 0.5 * rect.height,
        };
      }

      function projectBoardFrontEdge() {
        if (disposed || !canvas.width || !canvas.height) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const h = BOARD_HALF_EXTENT;
        const left = projectWorldPoint(-h, 0, h, rect);
        const center = projectWorldPoint(0, 0, h, rect);
        const right = projectWorldPoint(h, 0, h, rect);
        if (!left || !center || !right) return null;
        return {
          leftX: left.x,
          rightX: right.x,
          centerY: center.y,
          width: Math.abs(right.x - left.x),
        };
      }

      function projectBoardFarEdge() {
        if (disposed || !canvas.width || !canvas.height) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const point = projectWorldPoint(0, 0, -BOARD_HALF_EXTENT, rect);
        return point ? { centerY: point.y } : null;
      }

      return {
        draw(shot) {
          if (disposed || !shot) return;
          const width = canvas.width;
          const height = canvas.height;
          if (!width || !height) return;

          const eye = shot.eye || [0, 7.7, 9.8];
          const target = shot.target || [0, 0, 0];
          camera[0] = eye[0]; camera[1] = eye[1]; camera[2] = eye[2];
          clipShift[0] = Number.isFinite(shot.offsetX) ? shot.offsetX : 0;
          clipShift[1] = Number.isFinite(shot.offsetY) ? shot.offsetY : 0;
          perspective(projection, Number.isFinite(shot.fov) ? shot.fov : 36, width / height, 0.05, 90);
          lookAt(view, eye, target);
          multiply(viewProjection, projection, view);
          gl.viewport(0, 0, width, height);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

          const winReveal = Number.isFinite(shot.winReveal) ? Math.max(0, Math.min(1, shot.winReveal)) : 0;
          const hideActor = Boolean(shot.hideActor);
          setCommon(meshProgram, locations.board, shot, eye);
          gl.uniformMatrix4fv(locations.board.uModel, false, identity);
          gl.uniformMatrix3fv(locations.board.uNormalMatrix, false, boardNormalMatrix);
          gl.uniform1f(locations.board.uWinReveal, winReveal);
          gl.bindVertexArray(board.vao);
          gl.drawArrays(gl.TRIANGLES, 0, board.count);

          const tiltX = Number.isFinite(shot.tiltX) ? shot.tiltX : 0;
          const tiltZ = Number.isFinite(shot.tiltZ) ? shot.tiltZ : 0;
          const stoneY = Number.isFinite(shot.stoneY) ? shot.stoneY : 0.14;
          const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
          const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
          const support = Math.hypot(0.14 * cz * cx, 0.42 * sz, 0.42 * cz * sx);
          const shadowHeight = Math.max(0, stoneY - support);
          shadowCenter[0] = shadowHeight * 0.24;
          shadowCenter[1] = shadowHeight * 0.34;

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          if (boardShadows.instanceCount > 0) {
            gl.useProgram(boardShadowProgram);
            gl.uniformMatrix4fv(locations.boardShadow.uViewProjection, false, viewProjection);
            gl.uniform2fv(locations.boardShadow.uClipShift, clipShift);
            gl.uniform1f(locations.boardShadow.uShadowHeight, 0);
            gl.bindVertexArray(boardShadows.vao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, boardShadows.count, boardShadows.instanceCount);
          }
          if (!hideActor) {
            gl.useProgram(shadowProgram);
            gl.uniformMatrix4fv(locations.shadow.uViewProjection, false, viewProjection);
            gl.uniform2fv(locations.shadow.uClipShift, clipShift);
            gl.uniform2fv(locations.shadow.uShadowCenter, shadowCenter);
            gl.uniform1f(locations.shadow.uShadowHeight, shadowHeight);
            gl.bindVertexArray(shadow.vao);
            gl.drawArrays(gl.TRIANGLES, 0, shadow.count);
          }
          gl.depthMask(true);
          gl.disable(gl.BLEND);

          model[0] = cz; model[1] = sz; model[2] = 0; model[3] = 0;
          model[4] = -sz * cx; model[5] = cz * cx; model[6] = sx; model[7] = 0;
          model[8] = sz * sx; model[9] = -cz * sx; model[10] = cx; model[11] = 0;
          model[12] = 0; model[13] = stoneY; model[14] = 0; model[15] = 1;
          normalMatrix[0] = model[0]; normalMatrix[1] = model[1]; normalMatrix[2] = model[2];
          normalMatrix[3] = model[4]; normalMatrix[4] = model[5]; normalMatrix[5] = model[6];
          normalMatrix[6] = model[8]; normalMatrix[7] = model[9]; normalMatrix[8] = model[10];
          centerView[0] = eye[0]; centerView[1] = eye[1] - stoneY; centerView[2] = eye[2];
          normalize(centerView, centerView);
          studioNormal[0] = -sz * cx; studioNormal[1] = cz * cx; studioNormal[2] = sx;
          normalize(studioNormal, studioNormal);
          const viewDotNormal = dot(centerView, studioNormal);
          cameraReflection[0] = -centerView[0] + 2 * viewDotNormal * studioNormal[0];
          cameraReflection[1] = -centerView[1] + 2 * viewDotNormal * studioNormal[1];
          cameraReflection[2] = -centerView[2] + 2 * viewDotNormal * studioNormal[2];
          normalize(cameraReflection, cameraReflection);
          warmDirection[0] = 0.78 * worldSoftbox[0] + 0.22 * cameraReflection[0];
          warmDirection[1] = 0.78 * worldSoftbox[1] + 0.22 * cameraReflection[1];
          warmDirection[2] = 0.78 * worldSoftbox[2] + 0.22 * cameraReflection[2];
          normalize(warmDirection, warmDirection);
          cross(warmRight, warmDirection, studioNormal);
          if (Math.hypot(warmRight[0], warmRight[1], warmRight[2]) < 1e-5) {
            warmRight[0] = 1; warmRight[1] = 0; warmRight[2] = 0;
          } else normalize(warmRight, warmRight);
          cross(warmUp, warmRight, warmDirection);
          normalize(warmUp, warmUp);
          cross(rimRight, centerView, studioNormal);
          if (Math.hypot(rimRight[0], rimRight[1], rimRight[2]) < 1e-5) {
            rimRight[0] = 1; rimRight[1] = 0; rimRight[2] = 0;
          } else normalize(rimRight, rimRight);
          cross(rimUp, rimRight, centerView);
          normalize(rimUp, rimUp);
          const paperReveal = Number.isFinite(shot.paperReveal) ? Math.max(0, Math.min(1, shot.paperReveal)) : 0;
          if (boardStones.instanceCount > 0) {
            setCommon(boardStoneProgram, locations.boardStone, shot, eye);
            gl.uniform3fv(locations.boardStone.uWarmDirection, warmDirection);
            gl.uniform3fv(locations.boardStone.uWarmRight, warmRight);
            gl.uniform3fv(locations.boardStone.uWarmUp, warmUp);
            gl.uniform3fv(locations.boardStone.uRimDirection, centerView);
            gl.uniform3fv(locations.boardStone.uRimRight, rimRight);
            gl.uniform3fv(locations.boardStone.uRimUp, rimUp);
            gl.uniform3fv(locations.boardStone.uStoneUp, studioNormal);
            gl.uniform1f(locations.boardStone.uPaperReveal, paperReveal);
            gl.uniform1f(locations.boardStone.uStoneHeight, 0);
            gl.bindVertexArray(boardStones.vao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, boardStones.count, boardStones.instanceCount);
          }
          if (!hideActor) {
            setCommon(stoneProgram, locations.stone, shot, eye);
            gl.uniformMatrix4fv(locations.stone.uModel, false, model);
            gl.uniformMatrix3fv(locations.stone.uNormalMatrix, false, normalMatrix);
            gl.uniform3fv(locations.stone.uWarmDirection, warmDirection);
            gl.uniform3fv(locations.stone.uWarmRight, warmRight);
            gl.uniform3fv(locations.stone.uWarmUp, warmUp);
            gl.uniform3fv(locations.stone.uRimDirection, centerView);
            gl.uniform3fv(locations.stone.uRimRight, rimRight);
            gl.uniform3fv(locations.stone.uRimUp, rimUp);
            gl.uniform3fv(locations.stone.uStoneUp, studioNormal);
            gl.uniform1f(locations.stone.uPaperReveal, paperReveal);
            gl.uniform1f(locations.stone.uStoneHeight, shadowHeight);
            gl.enable(gl.POLYGON_OFFSET_FILL);
            gl.polygonOffset(-1, -1);
            gl.bindVertexArray(stone.vao);
            gl.drawArrays(gl.TRIANGLES, 0, stone.count);
            gl.disable(gl.POLYGON_OFFSET_FILL);
          }
          gl.bindVertexArray(null);
        },
        projectBoardFrontEdge,
        projectBoardFarEdge,
        dispose() {
          if (disposed) return;
          disposed = true;
          for (const vao of vaos) gl.deleteVertexArray(vao);
          for (const buffer of buffers) gl.deleteBuffer(buffer);
          for (const item of programs) gl.deleteProgram(item);
          for (const item of shaders) gl.deleteShader(item);
          gl.bindVertexArray(null);
          gl.bindBuffer(gl.ARRAY_BUFFER, null);
          gl.useProgram(null);
        },
      };
    } catch (error) {
      for (const vao of vaos) gl.deleteVertexArray(vao);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      for (const item of programs) gl.deleteProgram(item);
      for (const item of shaders) gl.deleteShader(item);
      throw error;
    }
  }

  window.FiveLandingMesh = { create, boardHalfExtent: BOARD_HALF_EXTENT, boardStones: BOARD_STONES };
})();
