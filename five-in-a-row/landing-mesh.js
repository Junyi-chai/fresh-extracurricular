(() => {
  'use strict';
  const BOARD_HALF_EXTENT = 5.65;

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

    void main() {
      vec4 world = uModel * vec4(aPosition, 1.0);
      vec4 clip = uViewProjection * world;
      clip.xy += uClipShift * clip.w;
      gl_Position = clip;
      vWorld = world.xyz;
      vLocal = aPosition;
      vNormal = normalize(uNormalMatrix * aNormal);
      vSurface = aSurface;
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
    out vec3 vWorld;
    void main() {
      vec3 world = vec3(aPosition.x + uShadowCenter.x, 0.002, aPosition.z + uShadowCenter.y);
      vec4 clip = uViewProjection * vec4(world, 1.0);
      clip.xy += uClipShift * clip.w;
      gl_Position = clip;
      vWorld = world;
    }
  `;

  const boardFragmentSource = `#version 300 es
    precision highp float;
    in vec3 vWorld;
    in vec3 vNormal;
    in float vSurface;
    uniform vec3 uCamera;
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
    vec3 linearToSrgb(vec3 c) {
      c = max(c, vec3(0.0));
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(hi, lo, lessThanEqual(c, vec3(0.0031308)));
    }

    void main() {
      vec3 n = normalize(vNormal);
      vec3 key = normalize(vec3(-0.38, 0.88, 0.28));
      float diffuse = 0.78 + 0.22 * max(dot(n, key), 0.0);
      vec3 wood;
      if (vSurface > 0.5) {
        vec2 p = vWorld.xz;
        float broad = noise2(vec2(p.x * 0.58, p.y * 2.1));
        float medium = noise2(vec2(p.x * 2.7, p.y * 8.3));
        float fleck = noise2(vec2(p.x * 8.0, p.y * 24.0));
        float fiberPath = p.y + 0.018 * sin(p.x * 1.7) + 0.004 * sin(p.x * 6.1);
        float fibers = pow(0.5 + 0.5 * sin(fiberPath * 132.0 + noise2(p * 5.0) * 2.8), 16.0);
        float grain = (broad - 0.5) * 0.105 + (medium - 0.5) * 0.045
                    + (fleck - 0.5) * 0.018 - fibers * 0.027;
        wood = vec3(0.800, 0.585, 0.270) + vec3(grain * 0.82, grain * 0.68, grain * 0.48);

        float dx = abs(fract(p.x + 0.5) - 0.5);
        float dz = abs(fract(p.y + 0.5) - 0.5);
        float aaX = max(fwidth(p.x) * 0.15, 0.0007);
        float aaZ = max(fwidth(p.y) * 0.15, 0.0007);
        float lineWidthX = max(fwidth(p.x) * 0.50, 0.0060);
        float lineWidthZ = max(fwidth(p.y) * 0.50, 0.0060);
        float lineX = 1.0 - smoothstep(lineWidthX - aaX, lineWidthX + aaX, dx);
        float lineZ = 1.0 - smoothstep(lineWidthZ - aaZ, lineWidthZ + aaZ, dz);
        float line = max(lineX, lineZ);
        float lineEdge = max(1.0 - smoothstep(0.019 - max(aaX, aaZ), 0.019 + max(aaX, aaZ), min(dx, dz)) - line, 0.0);
        wood = mix(wood, vec3(0.430, 0.280, 0.120), line * 0.95);
        wood += vec3(0.035, 0.018, 0.007) * lineEdge * 0.16;

        float starDistance = length(p);
        float star = 1.0 - smoothstep(0.039 - max(aaX, aaZ), 0.052 + max(aaX, aaZ), starDistance);
        wood = mix(wood, vec3(0.400, 0.240, 0.095), star * (1.0 - line));
      } else {
        float sideGrain = 0.5 + 0.5 * sin(vWorld.x * 24.0 + noise2(vWorld.xz * 2.2) * 2.0);
        float keyLight = max(dot(n, key), 0.0);
        float sideLight = 0.71 + 0.13 * sideGrain + 0.16 * keyLight;
        float bevelKey = pow(keyLight, 2.0) * smoothstep(0.08, 0.72, n.y);
        wood = vec3(0.420, 0.250, 0.105) * sideLight;
        wood += vec3(0.075, 0.038, 0.012) * bevelKey;
      }

      vec3 color = wood * diffuse;
      outColor = vec4(linearToSrgb(color), 1.0);
    }
  `;

  const stoneFragmentSource = `#version 300 es
    precision highp float;
    in vec3 vWorld;
    in vec3 vLocal;
    in vec3 vNormal;
    uniform vec3 uCamera;
    uniform vec3 uWarmDirection;
    uniform vec3 uWarmRight;
    uniform vec3 uWarmUp;
    uniform vec3 uRimDirection;
    uniform vec3 uRimRight;
    uniform vec3 uRimUp;
    uniform vec3 uStoneUp;
    uniform float uPaperReveal;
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
      float forward = max(facingCard, 0.28);
      vec2 point = vec2(dot(reflected, right), dot(reflected, up)) / forward;
      vec2 q = abs(point) - halfSize + corner;
      float distanceToCard = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
      return 1.0 - smoothstep(-softness, softness, distanceToCard);
    }
    float softExposure(float x) {
      const float knee = 0.40;
      const float range = 0.44;
      return x <= knee ? x : knee + range * (1.0 - exp(-(x - knee) / range));
    }

    void main() {
      vec3 n = normalize(vNormal);
      vec3 view = normalize(uCamera - vWorld);
      float facing = max(dot(n, view), 0.0);
      vec3 reflected = reflect(-view, n);
      float roughNoise = noise2(vLocal.xz * 34.0 + vLocal.y * 17.0) - 0.5;
      float angularNoise = sin(atan(vLocal.z, vLocal.x) * 2.0 + vLocal.y * 17.0) * 0.5;
      float roughness = clamp(0.235 + roughNoise * 0.065 + angularNoise * 0.018, 0.16, 0.31);

      float fresnel = 0.040 + 0.960 * pow(1.0 - facing, 5.0);
      vec3 warmFillDirection = normalize(vec3(0.18, 0.43, 0.89));
      vec3 keyDirection = normalize(vec3(-0.38, 0.88, 0.28));
      vec3 upperDirection = normalize(vec3(0.13, 0.97, -0.17));
      vec3 bounceDirection = normalize(vec3(0.72, 0.24, -0.65));
      vec3 environmentTint = mix(vec3(0.035, 0.090, 0.052), vec3(0.220, 0.145, 0.066), uPaperReveal);

      float faceFill = max(dot(n, warmFillDirection), 0.0);
      float keyFill = max(dot(n, keyDirection), 0.0);
      float upperFill = max(dot(n, upperDirection), 0.0);
      float environmentFill = max(dot(n, bounceDirection), 0.0);
      vec3 ink = vec3(0.0028, 0.0025, 0.0024);
      vec3 baseFill = vec3(0.0065, 0.0058, 0.0055);
      vec3 color = ink + baseFill * (0.34 + faceFill * 1.18 + upperFill * 0.40);
      color += vec3(0.0080, 0.0065, 0.0053) * keyFill;
      color += environmentTint * environmentFill * 0.16;

      float cardNoise = clamp(1.0 + roughNoise * 0.12 + angularNoise * 0.035, 0.93, 1.06);
      float warmCard = roundedCard(reflected, uWarmDirection, uWarmRight, uWarmUp,
                                   vec2(0.68, 0.43), 0.16, 0.12) * 3.6;
      float upperHemisphere = smoothstep(-0.26, 0.12, dot(n, uStoneUp));
      float frontFacing = smoothstep(0.05, 0.52, facing);
      float rimCard = roundedCard(reflected, uRimDirection, uRimRight, uRimUp,
                                  vec2(0.052, 0.58), 0.038, 0.026)
                    * 1.3 * upperHemisphere * frontFacing;
      float ceilingCard = pow(max(dot(reflected, upperDirection), 0.0), mix(28.0, 18.0, roughness)) * 0.28;
      float bounceCard = pow(max(dot(reflected, bounceDirection), 0.0), 16.0) * 0.19;
      vec3 cards = vec3(1.0, 0.72, 0.47) * warmCard
                 + vec3(1.0, 0.94, 0.83) * rimCard
                 + vec3(1.0, 0.91, 0.78) * ceilingCard
                 + environmentTint * bounceCard;
      color += cards * fresnel * cardNoise;

      // A low environmental reflection follows the dark pine opening into the
      // pale amber board fill without drawing a painted rim onto the stone.
      float horizon = pow(1.0 - abs(reflected.y), 2.3);
      vec3 horizonFill = mix(vec3(0.004, 0.010, 0.006), vec3(0.025, 0.018, 0.009), uPaperReveal);
      color += horizonFill * horizon * fresnel * 0.30;
      float subtleMarble = (noise2(vLocal.xy * 58.0 + vLocal.z * 31.0) - 0.5) * 0.0010;
      color += vec3(subtleMarble * 0.82, subtleMarble * 0.74, subtleMarble * 0.68);
      color = vec3(softExposure(color.r), softExposure(color.g), softExposure(color.b));
      outColor = vec4(linearToSrgb(color), 1.0);
    }
  `;

  const shadowFragmentSource = `#version 300 es
    precision highp float;
    in vec3 vWorld;
    uniform vec2 uShadowCenter;
    uniform float uShadowHeight;
    out vec4 outColor;
    vec3 linearToSrgb(vec3 c) {
      c = max(c, vec3(0.0));
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(hi, lo, lessThanEqual(c, vec3(0.0031308)));
    }
    void main() {
      vec2 d = vWorld.xz - uShadowCenter;
      float broadRadius = 0.48 + uShadowHeight * 0.42;
      float contactRadius = 0.20 + uShadowHeight * 0.16;
      float broad = exp(-dot(d * vec2(0.92, 1.08), d * vec2(0.92, 1.08)) / (broadRadius * broadRadius * 1.55));
      float contact = exp(-dot(d, d) / (contactRadius * contactRadius));
      float opacity = 0.22 * broad + 0.53 * exp(-uShadowHeight * 2.1) * contact;
      opacity = min(opacity, 0.62);
      vec3 shadow = linearToSrgb(vec3(0.018, 0.012, 0.007));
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
    const tri = (a, b, c, normal, surface) => {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const face = cross([0, 0, 0], ab, ac);
      if (dot(face, normal) < 0) [b, c] = [c, b];
      push(a, normal, surface); push(b, normal, surface); push(c, normal, surface);
    };

    const h = BOARD_HALF_EXTENT;
    const top = [[-h, 0, -h], [-h, 0, h], [h, 0, -h], [h, 0, h]];
    tri(top[0], top[1], top[2], [0, 1, 0], 1);
    tri(top[2], top[1], top[3], [0, 1, 0], 1);

    const sizes = [BOARD_HALF_EXTENT, 5.68, 5.68, BOARD_HALF_EXTENT];
    const ys = [0, -0.022, -0.345, -0.43];
    const corners = (size, y) => [
      [-size, y, -size], [size, y, -size], [size, y, size], [-size, y, size],
    ];
    for (let layer = 0; layer < sizes.length - 1; layer++) {
      const upper = corners(sizes[layer], ys[layer]);
      const lower = corners(sizes[layer + 1], ys[layer + 1]);
      const dr = sizes[layer + 1] - sizes[layer];
      const dy = ys[layer + 1] - ys[layer];
      const profileUp = dr;
      const profileOut = -dy;
      for (let edge = 0; edge < 4; edge++) {
        const next = (edge + 1) % 4;
        const radial = edge === 0 ? [0, 0, -1] : edge === 1 ? [1, 0, 0]
                    : edge === 2 ? [0, 0, 1] : [-1, 0, 0];
        const normal = normalize([0, 0, 0], [radial[0] * profileOut, profileUp, radial[2] * profileOut]);
        tri(upper[edge], lower[edge], upper[next], normal, 0);
        tri(upper[next], lower[edge], lower[next], normal, 0);
      }
    }

    const shadow = [
      [-3.8, 0, -3.8], [-3.8, 0, 3.8], [3.8, 0, -3.8],
      [3.8, 0, -3.8], [-3.8, 0, 3.8], [3.8, 0, 3.8],
    ];
    const shadowData = [];
    for (const p of shadow) shadowData.push(p[0], p[1], p[2], 0, 1, 0, 0);
    return { board: new Float32Array(data), shadow: new Float32Array(shadowData) };
  }

  function cubic(a, b, c, d, t) {
    const u = 1 - t;
    return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
            u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
  }
  function makeStoneGeometry() {
    const profile = [];
    const segments = [
      [[0, -0.14], [0.13, -0.138], [0.42, -0.035], [0.42, -0.012], 22],
      [[0.42, -0.012], [0.42, -0.004], [0.42, 0.004], [0.42, 0.012], 10],
      [[0.42, 0.012], [0.42, 0.035], [0.13, 0.138], [0, 0.14], 22],
    ];
    for (const [a, b, c, d, count] of segments) {
      for (let i = profile.length ? 1 : 0; i <= count; i++) profile.push(cubic(a, b, c, d, i / count));
    }

    const around = 96;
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
    function geometry(data) {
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
      gl.bindVertexArray(null);
      return { vao, count: data.length / 7 };
    }

    try {
      const meshProgram = program(meshVertexSource, boardFragmentSource);
      const stoneProgram = program(meshVertexSource, stoneFragmentSource);
      const shadowProgram = program(shadowVertexSource, shadowFragmentSource);
      locations.board = uniformMap(meshProgram, ['uViewProjection', 'uModel', 'uNormalMatrix', 'uClipShift', 'uCamera']);
      locations.stone = uniformMap(stoneProgram, [
        'uViewProjection', 'uModel', 'uNormalMatrix', 'uClipShift', 'uCamera',
        'uWarmDirection', 'uWarmRight', 'uWarmUp', 'uRimDirection', 'uRimRight', 'uRimUp', 'uStoneUp', 'uPaperReveal',
      ]);
      locations.shadow = uniformMap(shadowProgram, ['uViewProjection', 'uClipShift', 'uShadowCenter', 'uShadowHeight']);

      const boardData = makeBoardGeometry();
      const board = geometry(boardData.board);
      const shadow = geometry(boardData.shadow);
      const stone = geometry(makeStoneGeometry());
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

          setCommon(meshProgram, locations.board, shot, eye);
          gl.uniformMatrix4fv(locations.board.uModel, false, identity);
          gl.uniformMatrix3fv(locations.board.uNormalMatrix, false, boardNormalMatrix);
          gl.bindVertexArray(board.vao);
          gl.drawArrays(gl.TRIANGLES, 0, board.count);

          const tiltX = Number.isFinite(shot.tiltX) ? shot.tiltX : 0;
          const tiltZ = Number.isFinite(shot.tiltZ) ? shot.tiltZ : 0;
          const stoneY = Number.isFinite(shot.stoneY) ? shot.stoneY : 0.14;
          const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
          const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
          const support = Math.hypot(0.14 * cz * cx, 0.42 * sz, 0.42 * cz * sx);
          const shadowHeight = Math.max(0, stoneY - support);
          shadowCenter[0] = -shadowHeight * 0.30;
          shadowCenter[1] = -shadowHeight * 0.38;

          gl.useProgram(shadowProgram);
          gl.uniformMatrix4fv(locations.shadow.uViewProjection, false, viewProjection);
          gl.uniform2fv(locations.shadow.uClipShift, clipShift);
          gl.uniform2fv(locations.shadow.uShadowCenter, shadowCenter);
          gl.uniform1f(locations.shadow.uShadowHeight, shadowHeight);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.bindVertexArray(shadow.vao);
          gl.drawArrays(gl.TRIANGLES, 0, shadow.count);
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
          const paperReveal = Number.isFinite(shot.paperReveal) ? Math.max(0, Math.min(1, shot.paperReveal)) : 0;
          gl.uniform1f(locations.stone.uPaperReveal, paperReveal);
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-1, -1);
          gl.bindVertexArray(stone.vao);
          gl.drawArrays(gl.TRIANGLES, 0, stone.count);
          gl.disable(gl.POLYGON_OFFSET_FILL);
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

  window.FiveLandingMesh = { create, boardHalfExtent: BOARD_HALF_EXTENT };
})();
