// 水面。アプリの Hamon/Views/Ripple/HamonWater.metal(hamonWater)を WebGL に移した物。LP と部屋の入口のページで使う
// 水の底(地の色に、上から下へ淡くなる青を重ねた物)を、波の高さの傾きで屈折させ、光に向いた斜面と谷に青をなじませる
// 波は、いつもの輪(2本、7秒で一周)、開いた時の輪(入室の波)、触れた所の滴、の3つ
//
// startWater(canvas, options)
//   center: () => ({ x, y }) いつもの輪と開いた時の輪の中心(画面の座標)。なければ画面の真ん中
//   ambient: いつもの輪を出すか
//   pulse: 開いた時の輪を出すか
//   thin: 輪の太さ(1 がアプリと同じ)。calm: 輪の強さ(1 がアプリと同じ)
//   floor: { light: [上, 下], dark: [上, 下] } 地に重ねる青の濃さ(アプリは 0.18 から 0.04)
// 戻り値の drop(x, y, strength) で、好きな所に滴を落とせる
export function startWater(canvas, options = {}) {
  const gl = canvas.getContext("webgl", { antialias: false });
  if (!gl) return { drop() {} };
  const {
    center = () => ({ x: innerWidth / 2, y: innerHeight / 2 }),
    ambient = true, pulse = true, thin = 1, calm = 1,
    floor = { light: [0.18, 0.04], dark: [0.18, 0.04] },
  } = options;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");

  const vs = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
  const fs = `
precision highp float;
uniform vec2 size; uniform float dpr; uniform vec2 center; uniform float time;
uniform float ambient; uniform float pulseAge; uniform vec4 drops[8];
uniform vec3 blue; uniform vec3 base; uniform vec2 floorTint;
uniform float thin; uniform float calm; uniform float wavelength;
const float PI = 3.14159265;
const float period = 7.0;
void addSource(inout float height, inout vec2 gradient, vec2 position, vec2 origin, float radius, float amplitude, float width, float k) {
  vec2 d = position - origin; float r = length(d);
  if (r < 0.001 || amplitude <= 0.0) return;
  float x = r - radius; float g = exp(-(x * x) / (width * width));
  float c = cos(k * x); float s = sin(k * x);
  height += amplitude * c * g;
  gradient += (d / r) * (amplitude * (-k * s - 2.0 * x / (width * width) * c) * g);
}
float ambientFade(float p) { return pow(1.0 - p, 1.6) * smoothstep(0.0, 0.12, p); }
vec3 floorColor(vec2 position) {
  float t = clamp(position.y / size.y, 0.0, 1.0);
  return mix(base, blue, mix(floorTint.x, floorTint.y, t));
}
void main() {
  vec2 position = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr;
  float maxRadius = length(size) * 0.65;
  float height = 0.0; vec2 gradient = vec2(0.0);
  if (ambient > 0.5) {
    for (int i = 0; i < 2; i++) {
      float p = fract(time / period + float(i) / 2.0);
      float k = 2.0 * PI / (wavelength * (1.0 + 0.8 * p));
      addSource(height, gradient, position, center, maxRadius * p, 2.0 * calm * ambientFade(p), (40.0 + 70.0 * p) * thin, k);
    }
  }
  float pp = pulseAge / 3.2;
  if (pp > 0.0 && pp < 1.0) {
    float eased = 1.0 - pow(1.0 - pp, 2.0);
    float k = 2.0 * PI / (wavelength * (1.0 + 0.6 * pp));
    addSource(height, gradient, position, center, maxRadius * eased, 4.5 * calm * pow(1.0 - pp, 1.5), (45.0 + 60.0 * pp) * thin, k);
  }
  for (int i = 0; i < 8; i++) {
    vec4 dr = drops[i]; float p = dr.z / 4.0;
    if (p <= 0.0 || p >= 1.0) continue;
    float eased = 1.0 - pow(1.0 - p, 1.8);
    float k = 2.0 * PI / (wavelength * (1.0 + 0.8 * p));
    float amplitude = 2.6 * calm * dr.w * pow(1.0 - p, 1.6) * smoothstep(0.0, 0.04, p);
    addSource(height, gradient, position, dr.xy, maxRadius * 0.55 * eased, amplitude, (35.0 + 70.0 * p) * thin, k);
  }
  vec3 color = floorColor(clamp(position - gradient * 12.0, vec2(0.5), size - 0.5));
  vec3 normal = normalize(vec3(-gradient * 1.6, 1.0));
  vec3 light = normalize(vec3(-0.45, -0.6, 1.0));
  float highlight = clamp((dot(normal, light) - light.z) * 1.4, 0.0, 0.25);
  float trough = clamp(-height * 0.06, 0.0, 0.18);
  color = mix(color, blue, (highlight + trough) * 0.5);
  gl_FragColor = vec4(color, 1.0);
}`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vs));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return { drop() {} };
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = name => gl.getUniformLocation(program, name);

  let width = 0, height = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    width = innerWidth; height = innerHeight;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  addEventListener("resize", resize);

  const start = performance.now();
  let drops = [];
  // 動く物がない間は描くのを止めて、電池を使わない(いつもの輪がない LP では、滴が消えたら止まる)
  let running = false;
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  const drop = (x, y, strength = 1) => {
    if (reduceMotion.matches) return;
    // 滴はページの上の位置で覚える。スクロールしたら、ページと一緒に動く(画面に貼り付いたままにしない)
    drops.push({ x: x + scrollX, y: y + scrollY, t: performance.now(), s: strength });
    if (drops.length > 8) drops.shift();
    wake();
  };
  dark.addEventListener("change", wake);
  addEventListener("resize", wake);
  addEventListener("pointerdown", e => drop(e.clientX, e.clientY));

  const frame = now => {
    const seconds = (now - start) / 1000;
    drops = drops.filter(d => now - d.t < 4000);
    const c = center();
    gl.uniform2f(u("size"), width, height);
    gl.uniform1f(u("dpr"), dpr);
    gl.uniform2f(u("center"), c.x, c.y);
    // 動きを減らす設定の時は、輪を止めたままにする(アプリと同じ)
    gl.uniform1f(u("time"), reduceMotion.matches ? 2.0 : seconds);
    gl.uniform1f(u("ambient"), ambient ? 1 : 0);
    gl.uniform1f(u("pulseAge"), pulse && !reduceMotion.matches ? seconds - 0.2 : -1);
    const values = new Float32Array(32);
    drops.forEach((d, i) => values.set([d.x - scrollX, d.y - scrollY, (now - d.t) / 1000, d.s], i * 4));
    gl.uniform4fv(u("drops"), values);
    // アプリの水面の青(HamonWater.blue)。暗い設定では少し明るい青、地は黒
    const isDark = dark.matches;
    gl.uniform3fv(u("blue"), isDark ? [0.04, 0.52, 1.0] : [0.0, 0.48, 1.0]);
    gl.uniform3fv(u("base"), isDark ? [0, 0, 0] : [1, 1, 1]);
    gl.uniform2fv(u("floorTint"), isDark ? floor.dark : floor.light);
    gl.uniform1f(u("thin"), thin);
    gl.uniform1f(u("calm"), calm);
    gl.uniform1f(u("wavelength"), 70 * thin);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const moving = !reduceMotion.matches && (ambient || (pulse && seconds < 3.5) || drops.length > 0);
    if (moving) requestAnimationFrame(frame); else running = false;
  };
  wake();
  return { drop };
}
