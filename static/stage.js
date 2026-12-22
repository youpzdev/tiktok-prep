"use strict";

(() => {
  const canvas = document.querySelector("#stage");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const opaque = matchMedia("(prefers-reduced-transparency: reduce)");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) { console.warn("stage: WebGL2 is unavailable, using the flat background"); return; }

  const MAX_PANELS = 4;
  const MAX_PIXELS = 3.2e6;
  const LENS = 96;
  const vertex = `#version 300 es
    in vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform vec2 size; uniform float ratio, time, mush, solid, cell;
    uniform vec4 panels[${MAX_PANELS}]; uniform float radii[${MAX_PANELS}]; uniform int panelCount;
    uniform vec4 lens; uniform vec2 stretch; uniform vec4 titleBox, clean; uniform float rowHeight, rowWidth;
    uniform sampler2D titleMap, rowMap;
    out vec4 color;

    const vec3 RED = vec3(1., .165, .07), GLOW = vec3(1., .36, .2), INK = vec3(.075, .012, .01);
    float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    float chance(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float drift(vec2 p) {
      vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
      return mix(mix(chance(i), chance(i + vec2(1, 0)), f.x), mix(chance(i + vec2(0, 1)), chance(i + 1.), f.x), f.y);
    }
    vec3 picture(vec2 p, float soft) {
      float row = floor(p.y / rowHeight), side = mod(row, 2.) * 2. - 1.;
      vec2 at = vec2((p.x + side * time * 26. + row * 137.) / rowWidth, fract(p.y / rowHeight));
      vec3 c = mix(RED, GLOW, textureLod(rowMap, at, soft).a);
      vec2 t = (p - titleBox.xy) / titleBox.zw;
      if (all(greaterThan(t, vec2(0))) && all(lessThan(t, vec2(1)))) c = mix(c, INK, textureLod(titleMap, t, soft).a);
      return c;
    }
    float box(vec2 p, vec2 half_, float r) { vec2 q = abs(p) - half_ + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
    vec3 crushed(vec2 p) {
      float tick = floor(time * 5.);
      float damage = mush * smoothstep(.22, .72, drift(p / 210. + vec2(time * .11, -time * .07)));
      damage *= smoothstep(0., 90., box(p - clean.xy - clean.zw * .5, clean.zw * .5, 0.));
      float block = cell * (damage > .62 ? 16. : damage > .3 ? 8. : damage > .1 ? 4. : 0.);
      if (block == 0.) return picture(p, 0.);
      vec2 macro = floor(p / (16. * cell));
      float slip = step(.86, chance(macro + tick * 7.)) * damage;
      vec2 q = (floor(p / block) + .5) * block + vec2((chance(macro + 3.) - .5) * 70. * slip, 0.);
      vec3 c = picture(q, log2(block * ratio) - 1.);
      c += (chance(floor(p / block) + tick) - .5) * .09 * damage;
      return floor(c * 9. + .5) / 9.;
    }
    float bend(float inside, float bezel, float depth, float gap) {
      float t = clamp(inside / bezel, .015, 1.), u = 1. - t, h = pow(1. - u * u * u * u, .25);
      float a = atan(u * u * u / (h * h * h) * depth / bezel), b = asin(sin(a) / 1.5);
      return (h * depth + gap) * tan(a - b);
    }
    vec3 light(vec3 c, vec2 n, float inside) {
      float rim = exp(-pow((inside - .75) / .62, 2.)), glow = exp(-pow(max(0., inside - .8) / 2.8, 2.));
      float lamp = abs(dot(n, normalize(vec2(-.55, -.83))));
      c += (rim * .62 + glow * .2) * lamp * lamp;
      return c * (1. - .3 * exp(-pow((inside + .2) / .55, 2.)));
    }
    vec3 dim(vec3 c) {
      vec3 lin = pow(max(c, 0.), vec3(2.2));
      float y = dot(lin, vec3(.2126, .7152, .0722)), level = mix(.004, .052, smoothstep(.1, .36, y));
      return pow(mix(lin * level / max(y, .004), vec3(.07, .0037, .0015), solid), vec3(1. / 2.2));
    }
    void main() {
      vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
      vec3 c = crushed(p);
      vec2 local = p - lens.xy;
      vec2 axis = length(stretch) > .001 ? normalize(stretch) : vec2(1, 0), side = vec2(-axis.y, axis.x);
      float pull = length(stretch);
      vec2 shaped = vec2(dot(local, axis) / (1. + .21 * pull), dot(local, side) / (1. - .3 * pull));
      float inside = lens.z - length(shaped);
      if (lens.z > 1. && inside > -1.) {
        vec2 n = normalize(local + .0001), along = vec2(-n.y, n.x);
        float edge = max(inside, 0.), d = bend(edge, min(34., lens.z), 36., 14.);
        vec2 q = lens.xy + local / 1.13 - n * d;
        float split = (1. + 1.5 * pull) * (1. - smoothstep(.0, 30., edge)) * 2.2;
        vec3 g = vec3(picture(q + along * split, .4).r, picture(q, .4).g, picture(q - along * split, .4).b);
        c = mix(c, light(g * 1.04, n, edge), clamp(inside + 1., 0., 1.) * lens.w);
      }
      for (int i = 0; i < panelCount; i++) {
        vec2 half_ = panels[i].zw * .5, mid = panels[i].xy + half_, v = p - mid;
        float r = radii[i], d = box(v, half_, r);
        if (d > 14.) continue;
        if (d > 0.) { c *= 1. - .16 * exp(-d / 5.); if (d > 1.) continue; }
        vec2 e = vec2(.5, 0.);
        vec2 n = normalize(vec2(box(v + e.xy, half_, r) - box(v - e.xy, half_, r), box(v + e.yx, half_, r) - box(v - e.yx, half_, r)) + .00001);
        float inner = max(-d, 0.), band = min(30., min(half_.x, half_.y));
        vec2 q = p - n * bend(inner, band, 40., 16.);
        float soft = mix(.3, 2.6, smoothstep(band * .7, band * 2.6, inner));
        vec3 g = picture(q, soft);
        float calmness = smoothstep(2., band * .9, inner);
        g = mix(g * .8, dim(g), calmness);
        c = mix(c, light(g, n, inner), clamp(.5 - d, 0., 1.));
      }
      color = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
    }`;

  function compile(kind, source) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`stage shader: ${gl.getShaderInfoLog(shader)}`);
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`stage program: ${gl.getProgramInfoLog(program)}`);
  gl.useProgram(program);
  const uniform = Object.fromEntries(["size", "ratio", "time", "mush", "panels", "radii", "panelCount", "lens", "stretch", "titleBox", "clean", "solid", "cell", "rowHeight", "rowWidth", "titleMap", "rowMap"].map(name => [name, gl.getUniformLocation(program, name)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, "corner"); gl.vertexAttribPointer(gl.getAttribLocation(program, "corner"), 2, gl.FLOAT, false, 0, 0);

  function texture(unit, wrap) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return source => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D);
    };
  }
  const uploadTitle = texture(0, gl.CLAMP_TO_EDGE), uploadRow = texture(1, gl.REPEAT);
  gl.uniform1i(uniform.titleMap, 0); gl.uniform1i(uniform.rowMap, 1);

  const title = document.querySelector("#hero-title");
  const work = document.querySelector("#workspace");
  const glass = [...document.querySelectorAll("[data-glass]")];
  const lens = { x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, sx: 0, sy: 0 };
  let ratio = 1, width = 0, height = 0, pointer = null, dropping = false, mush = 1, clock = 0, last = 0, frame = 0, home = null;

  function drawWords() {
    const bounds = title.getBoundingClientRect(), pad = 24, style = getComputedStyle(title);
    const fontSize = parseFloat(style.fontSize), lineHeight = parseFloat(style.lineHeight);
    const map = document.createElement("canvas");
    map.width = Math.ceil((bounds.width + pad * 2) * ratio); map.height = Math.ceil((bounds.height + pad * 2) * ratio);
    const pen = map.getContext("2d");
    pen.scale(ratio, ratio); pen.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`; pen.letterSpacing = style.letterSpacing;
    for (const line of title.children) {
      const place = line.getBoundingClientRect(), metrics = pen.measureText(line.textContent);
      const ascent = metrics.fontBoundingBoxAscent, descent = metrics.fontBoundingBoxDescent;
      pen.fillText(line.textContent, place.left - bounds.left + pad, place.top - bounds.top + pad + (lineHeight - ascent - descent) / 2 + ascent);
    }
    uploadTitle(map);
    gl.uniform1f(uniform.cell, Math.max(.4, Math.min(1, fontSize / 135)));
    gl.uniform4f(uniform.titleBox, bounds.left + scrollX - pad, bounds.top + scrollY - pad, bounds.width + pad * 2, bounds.height + pad * 2);
    const spared = [title.lastElementChild, ...document.querySelectorAll(".hero p")].map(node => node.getBoundingClientRect()).filter(area => area.width);
    const left = Math.min(...spared.map(area => area.left)), top = Math.min(...spared.map(area => area.top));
    gl.uniform4f(uniform.clean, left + scrollX, top + scrollY, Math.max(...spared.map(area => area.right)) - left, Math.max(...spared.map(area => area.bottom)) - top);
    home = { x: bounds.left + scrollX, y: bounds.top + scrollY, w: bounds.width, h: bounds.height };

    const rowHeight = Math.max(92, Math.min(190, width * .12)), row = document.createElement("canvas"), brush = row.getContext("2d");
    const words = `${title.dataset.row} `, font = `900 ${rowHeight * .92}px ${style.fontFamily}`;
    brush.font = font;
    const rowWidth = brush.measureText(words).width;
    row.width = Math.ceil(rowWidth * ratio); row.height = Math.ceil(rowHeight * ratio);
    brush.scale(row.width / rowWidth, ratio); brush.font = font; brush.textBaseline = "middle"; brush.fillText(words, 0, rowHeight * .54);
    uploadRow(row);
    gl.uniform1f(uniform.rowHeight, rowHeight); gl.uniform1f(uniform.rowWidth, rowWidth);
  }

  function layout() {
    width = document.documentElement.clientWidth; height = document.body.offsetHeight;
    ratio = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (width * height)));
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniform.size, width, canvas.height / ratio); gl.uniform1f(uniform.ratio, ratio);
    drawWords(); wake();
  }

  function placeGlass() {
    const shapes = glass.filter(node => node.offsetParent !== null).slice(0, MAX_PANELS), rects = [], radii = [];
    for (const node of shapes) {
      const bounds = node.getBoundingClientRect();
      rects.push(bounds.left + scrollX, bounds.top + scrollY, bounds.width, bounds.height);
      radii.push(Math.min(parseFloat(getComputedStyle(node).borderTopLeftRadius), bounds.height / 2, bounds.width / 2));
    }
    gl.uniform1i(uniform.panelCount, shapes.length);
    if (shapes.length) { gl.uniform4fv(uniform.panels, rects); gl.uniform1fv(uniform.radii, radii); }
  }

  function spring(value, speed, target, tempo, damping, dt) {
    const next = speed + (tempo * tempo * (target - value) - 2 * damping * tempo * speed) * dt;
    return [value + next * dt, next];
  }

  function moveLens(dt) {
    let x = home.x + home.w * (.5 + .42 * Math.sin(clock * .43)), y = home.y + home.h * (.5 + .36 * Math.sin(clock * .71 + 1)), r = Math.min(LENS, width * .17);
    if (pointer) { x = pointer.x + scrollX; y = pointer.y + scrollY; if (pointer.covered) r = 0; }
    if (dropping) r = Math.hypot(width, height);
    if (calm.matches) { lens.x = home.x + home.w * .8; lens.y = home.y + home.h * .5; lens.r = dropping ? r : Math.min(LENS, width * .17); lens.sx = lens.sy = 0; return; }
    for (let i = 0; i < 2; i++) {
      [lens.x, lens.vx] = spring(lens.x, lens.vx, x, 17, .72, dt / 2);
      [lens.y, lens.vy] = spring(lens.y, lens.vy, y, 17, .72, dt / 2);
      [lens.r, lens.vr] = spring(lens.r, lens.vr, r, dropping ? 7 : 13, .8, dt / 2);
    }
    const ease = 1 - Math.exp(-dt / .06), speed = Math.hypot(lens.vx, lens.vy) || 1, pull = Math.tanh(speed / 1400);
    lens.sx += (lens.vx / speed * pull - lens.sx) * ease; lens.sy += (lens.vy / speed * pull - lens.sy) * ease;
  }

  function paint(now) {
    frame = 0;
    const dt = Math.min(.034, (now - last) / 1000 || .016); last = now;
    if (!calm.matches) clock += dt;
    const progress = Number(document.body.dataset.progress || 0);
    mush += ((1 - progress) - mush) * (calm.matches ? 1 : 1 - Math.exp(-dt / .35));
    moveLens(dt); placeGlass();
    gl.uniform1f(uniform.time, clock); gl.uniform1f(uniform.mush, mush); gl.uniform1f(uniform.solid, opaque.matches ? 1 : 0);
    gl.uniform4f(uniform.lens, lens.x, lens.y, Math.max(0, lens.r), 1); gl.uniform2f(uniform.stretch, lens.sx, lens.sy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!calm.matches && !document.hidden) frame = requestAnimationFrame(paint);
  }
  function wake() { if (!frame) frame = requestAnimationFrame(paint); }

  addEventListener("pointermove", event => {
    pointer = { x: event.clientX, y: event.clientY, covered: work.contains(event.target) || !!event.target.closest?.("[data-glass]") };
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer = null; });
  addEventListener("pointerup", event => { if (event.pointerType !== "mouse") pointer = null; });
  addEventListener("pointercancel", () => { pointer = null; });
  document.addEventListener("visibilitychange", wake); calm.addEventListener("change", wake); opaque.addEventListener("change", wake);
  canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); document.documentElement.classList.remove("staged"); console.error("stage: WebGL context lost"); });
  new MutationObserver(wake).observe(document.body, { attributes: true, attributeFilter: ["data-progress"] });
  new MutationObserver(drawWords).observe(title, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-row"] });
  new MutationObserver(() => { dropping = !document.querySelector("#drop-veil").hidden; wake(); }).observe(document.querySelector("#drop-veil"), { attributes: true, attributeFilter: ["hidden"] });

  Promise.all([document.fonts.load("900 100px Unbounded", "Жм"), document.fonts.ready]).then(() => {
    layout(); lens.x = home.x + home.w * .6; lens.y = home.y + home.h * .5;
    new ResizeObserver(layout).observe(document.body); new ResizeObserver(wake).observe(work);
    document.documentElement.classList.add("staged");
  });
})();
