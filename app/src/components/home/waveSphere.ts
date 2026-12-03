type Vector3 = readonly [number, number, number];

export interface WaveSurfaceMotion {
  pressureAxis: Vector3;
  foldAxis: Vector3;
  touchOffset: Vector3;
  phase: number;
  bass: number;
  mid: number;
  high: number;
  kick: number;
  impact: number;
  foldMix: number;
  glint: number;
  glintPhase: number;
  spread: number;
  pauseMix: number;
}

const vertexSource = `
precision highp float;
attribute vec4 direction;
uniform vec4 levels;
uniform vec2 rhythm;
uniform vec2 accent;
uniform bool lightPass;
varying mediump vec3 ribbon;
uniform float foldMix;
uniform float spread;
uniform float pauseMix;
uniform vec2 projection;
uniform vec3 pressureAxis;
uniform vec3 foldAxis;
uniform vec3 touchOffset;

varying mediump vec3 normal;
varying mediump vec3 point;
varying mediump vec3 materialPoint;

vec3 surface(vec3 n, out vec3 surfaceNormal) {
  float phase = rhythm.y;
  vec3 grainAxis = vec3(-1.65,.91,2.18);
  float grain = dot(n,grainAxis) + .55*sin(.42*phase);
  float rest = .034*sin(grain) + .026*n.x*n.y;
  vec3 gradient = .034*cos(grain)*grainAxis + .026*vec3(n.y,n.x,0.);

  float q = dot(n,pressureAxis);
  float pressure = .085*levels.x + .255*rhythm.x;
  float swell = pressure * ((1.35*q*q - .45) + q*(.57*q*q - .32));
  gradient += pressure * (2.7*q + 1.71*q*q - .32) * pressureAxis;

  vec3 bendAxis = vec3(.78,.51,-.36);
  float bend = dot(n,bendAxis);
  float seam = dot(n,foldAxis) + .65*bend*bend - .31 + .16*sin(phase*.48);
  vec3 seamSlope = foldAxis + 1.30*bend*bendAxis;
  float lip = exp(-6.*seam*seam);
  float hollow = exp(-11.*(seam+.37)*(seam+.37));
  float relief = lip - .84*hollow;
  float reliefSlope = -12.*seam*lip + 18.48*(seam+.37)*hollow;
  vec3 shoulderAxis = vec3(-.52,.29,.80);
  float shoulder = .60 + .38*dot(n,shoulderAxis);
  float foldDepth = .055 + .12*levels.y + .035*foldMix;
  float ridge = foldDepth*relief*shoulder;
  gradient += foldDepth*(reliefSlope*seamSlope*shoulder + .38*relief*shoulderAxis);

  float strength = length(touchOffset);
  vec3 contact = touchOffset / max(strength,.0001);
  float at = max(dot(n,contact),0.);
  float at2 = at*at;
  float dent = strength*at2*(.22 - .40*at2*at2);
  gradient += strength*at*(.44 - 2.40*at2*at2)*contact;
  vec3 flowAxis = vec3(2.35,.22,-1.54);
  float flow = dot(n,flowAxis) + .72*sin(.29*phase);
  float pool = (.69 - .43*n.y)*(1.-n.y*n.y);
  float shoulderWidth = .23 + .075*sin(flow);
  float pooling = spread*(pool*shoulderWidth - .135*n.y*n.y);
  gradient += spread*(pool*.075*cos(flow)*flowAxis +
    vec3(0.,shoulderWidth*(-.43 - 1.38*n.y + 1.29*n.y*n.y) - .27*n.y,0.));
  float radius = .764 + rest + swell + ridge + dent + pooling;
  float excess = max(radius-.97,0.);
  float compression = inversesqrt(1.+excess*excess/(.095*.095));
  radius += excess*(compression-1.);
  gradient *= compression*compression*compression;
  surfaceNormal = normalize(n*(radius + dot(n,gradient)) - gradient);
  return n*radius;
}

vec2 rotatePair(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}

void shapePause(vec3 n, float side, inout vec3 position, inout vec3 shadingNormal) {
  float a = abs(n.x);
  vec3 g = vec3(side*(2.*a*a-1.), 2.*a*n.yz);
  vec3 cube = g*g*g;
  float fourth = dot(cube,g);
  vec3 size = vec3(.173,.655,.187);
  vec3 scale = size*inversesqrt(sqrt(fourth));
  float shape = smoothstep(0.,.78,pauseMix);
  vec3 bar = scale*g;
  bar.x += side*(size.x + .13*smoothstep(.78,1.,pauseMix));
  if (shape < 1.) {
    float r = length(n.yz);
    vec2 meridian = r > .0001 ? n.yz/r : vec2(1.,0.);
    vec3 u = vec3(-side*r, a*meridian);
    vec3 v = vec3(0.,-meridian.y,meridian.x);
    float radius = length(position);
    vec3 slope = shadingNormal / max(.001,dot(n,shadingNormal));
    vec3 du = vec3(-4.*side*a*r, 2.*(2.*a*a-1.)*meridian);
    vec3 dv = (2.*a)*v;
    vec3 tangent = mix(radius*(u-n*dot(slope,u)),scale*(du-g*dot(cube,du)/fourth),shape);
    vec3 bitangent = mix(radius*(v-n*dot(slope,v)),scale*(dv-g*dot(cube,dv)/fourth),shape);
    shadingNormal = side*normalize(cross(tangent,bitangent));
  } else {
    shadingNormal = normalize(cube / size);
  }
  position = mix(position,bar,shape);
  float turn = sin(3.14159265*pauseMix);
  position.xz = rotatePair(position.xz,.30*turn);
  position.xy = rotatePair(position.xy,-.52*turn);
  shadingNormal.xz = rotatePair(shadingNormal.xz,.30*turn);
  shadingNormal.xy = rotatePair(shadingNormal.xy,-.52*turn);
}

void lightRibbon(vec3 strip) {
  float t = strip.x;
  float group = floor(strip.z / 2.);
  float streak = mod(strip.z,2.);
  float glint = clamp(2.8*accent.x + .8*levels.z, 0., 1.);
  float pressure = rhythm.x;
  vec2 sourceAxis = group < .5 ? pressureAxis.xy : group < 1.5 ? -pressureAxis.xy : foldAxis.xy;
  if (group > 2.5) sourceAxis = touchOffset.xy;
  vec2 axis = sourceAxis / max(.05,length(sourceAxis));
  vec2 side = vec2(-axis.y,axis.x);
  float click = pow(max(0.,dot(axis,touchOffset.xy)),4.) * levels.w;
  float gate = .5 + .5*cos(accent.y + group*2.61);
  float power = min(1.,glint*gate + pressure*.16 + click*.22);
  if (group > 2.5) power = levels.w*.72;
  power *= smoothstep(.16,.76,length(sourceAxis));
  vec3 unusedNormal;
  vec3 source = surface(normalize(vec3(axis,.21)), unusedNormal);
  vec2 start = source.xy * (3.8 / (3.8-source.z));
  float distance = mix(.13 + .34*power, .16 + .38*power, streak);
  float bend = .08*sin(accent.y + group)*power;
  float width = mix(.12 + .13*power, .027 + .03*power, streak) * (1. - .48*t);
  vec2 path = start*.89 + distance*t*axis + side*(bend*t*t + width*strip.y);
  vec2 border = abs(path * projection);
  float edgeFade = 1. - smoothstep(.88,1.,max(border.x,border.y));
  float strength = mix(.72*power, .32*smoothstep(.53,1.,power), streak);
  ribbon = vec3(t, strip.y, strength*edgeFade*(1.-smoothstep(0.,.55,pauseMix)));
  gl_Position = vec4(path*projection, .98, 1.);
}

void main() {
  if (lightPass) {
    lightRibbon(direction.xyz);
    return;
  }
  ribbon = vec3(0.);
  vec3 n = normalize(direction.xyz);
  vec3 surfaceNormal;
  point = surface(n, surfaceNormal);
  if (pauseMix > 0.) shapePause(n,direction.w,point,surfaceNormal);
  materialPoint = mix(n,vec3(point.xy, .72), smoothstep(.0,1.,pauseMix));
  normal = surfaceNormal;
  float perspective = 3.8 / (3.8 - point.z);
  gl_Position = vec4(point.xy * perspective * projection, -point.z*.7, 1.);
}`;

const fragmentSource = `
precision highp float;
varying mediump vec3 normal;
varying mediump vec3 point;
varying mediump vec3 materialPoint;
uniform vec4 levels;
uniform vec2 rhythm;
uniform vec2 accent;
uniform bool lightPass;
varying mediump vec3 ribbon;
uniform vec3 edge;
uniform vec3 fold;
uniform vec3 core;
uniform vec3 pressureAxis;
uniform vec3 foldAxis;

float reflectedPanel(vec3 ray, vec3 axis, vec3 tangent, vec2 sharpness) {
  vec3 bitangent = normalize(cross(axis, tangent));
  vec2 uv = vec2(dot(ray, cross(bitangent,axis)), dot(ray, bitangent));
  return exp(-dot(uv*uv,sharpness)) * smoothstep(.42,.88,dot(ray,axis));
}

void main() {
  if (lightPass) {
    float along = ribbon.x, across = abs(ribbon.y);
    float softness = 1. - smoothstep(.05,1.,across);
    float spine = exp(-20.*across*across);
    float fade = smoothstep(0.,.11,along) * pow(1.-along,1.45);
    float alpha = fade * (.36*softness + .60*spine) * ribbon.z;
    vec3 lightColor = mix(fold,core,spine*(1.-along));
    lightColor = mix(lightColor,vec3(1.,.95,.90),.5*spine*ribbon.z);
    gl_FragColor = vec4(lightColor*alpha,alpha);
    return;
  }
  vec3 n = normalize(normal);
  vec3 v = normalize(vec3(0.,0.,3.8)-point);
  vec3 p = normalize(materialPoint);
  float phase = rhythm.y;
  float tide = dot(p,vec3(.52,-.64,.17))
             + .29*sin(2.8*p.y - 1.6*p.z + .40*sin(phase*.30))
             + .16*levels.y*dot(p,foldAxis);
  vec3 dye = mix(edge,fold,smoothstep(-.47,.44,tide));
  dye = mix(dye,core,.93*smoothstep(.16,.84,tide));
  vec3 inside = p + .62*refract(-v,n,.74);
  float vein = inside.y + .52*inside.x - .35*inside.z + .31*sin(2.7*inside.x + .8*inside.z);
  float innerGlow = exp(-4.8*vein*vein) * smoothstep(-.75,.65,inside.x-.42*inside.y);
  dye = mix(dye,mix(fold,core,.72),.42*innerGlow);
  float depthFlow = 1.9*inside.x - 2.3*inside.y + inside.z + .24*sin(.27*phase);
  float stratum = vein + .30*sin(depthFlow + levels.y*.62) - .18;
  float silk = exp(-19.*stratum*stratum) * smoothstep(-.70,.65,inside.y+inside.z);
  dye = mix(dye,mix(edge,core,.54),(.18+.32*levels.y)*silk);
  vec3 key = normalize(vec3(-.54,.79,.49));
  float diffuse = smoothstep(-.63,.96,dot(n,key));
  float facing = clamp(dot(n,v),0.,1.);
  float fresnel = pow(1.-facing,2.4);
  float recess = 1.-smoothstep(.67,.80,length(point));
  vec3 body = dye*(.32 + .59*diffuse - .12*recess + .16*innerGlow);
  vec3 reflected = reflect(-v,n);
  vec3 broadAxis = normalize(vec3(-.56,.77,.22));
  float soft = reflectedPanel(reflected,broadAxis,vec3(.82,.34,-.30),vec2(2.6,18.));
  vec3 rimAxis = normalize(vec3(.73,-.27,-.66));
  float rim = reflectedPanel(reflected,rimAxis,vec3(.22,.97,.08),vec2(2.8,32.));
  float grazing = smoothstep(-.53,.92,dot(n,-key)) * (1.-.68*facing);
  body += mix(fold,core,.68)*grazing*(.26 + .12*levels.x);

  vec3 pearl = mix(core,vec3(1.,.98,.95),.76);
  vec3 light = body + soft*mix(edge,pearl,.70)*(.67+.30*fresnel);
  light += rim*mix(core,pearl,.52)*(.68 + .24*levels.w);
  light += dye*fresnel*.18;
  vec3 sweep = vec3(.32*sin(accent.y), .18*cos(accent.y), 0.);
  vec3 glintAxis = normalize(vec3(-.32,.46,.78) + .38*foldAxis + .14*pressureAxis + levels.z*sweep);
  float glint = reflectedPanel(reflected,glintAxis,vec3(.90,.32,-.18),vec2(9.,104.));
  light += pearl*glint*(.21 + 1.46*accent.x + .50*levels.z);
  float backlight = smoothstep(.06,.94,dot(n,pressureAxis)) * (.42+.58*fresnel);
  light += mix(fold,core,.58)*backlight*rhythm.x*.56;
  gl_FragColor = vec4(light/(1.+.16*light),1.);
}`;

function sphereMesh() {
  const positions = [];
  const indices = [];
  const slices = 96;
  const rings = 32;
  for (const side of [-1, 1]) {
    const first = positions.length / 4;
    for (let row = 0; row <= rings; row++) {
      const angle = .5 * Math.PI * row / rings;
      const x = row === rings ? 0 : side * Math.cos(angle);
      const radius = Math.sin(angle);
      for (let col = 0; col <= slices; col++) {
        const longitude = 2 * Math.PI * col / slices;
        positions.push(x, radius * Math.cos(longitude), radius * Math.sin(longitude), side);
        if (row < rings && col < slices) {
          const a = first + row * (slices + 1) + col;
          const b = a + slices + 1;
          if (side > 0) indices.push(a,b,a+1, b,b+1,a+1);
          else indices.push(a,a+1,b, b,a+1,b+1);
        }
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint16Array(indices) };
}

function lightRibbons() {
  const positions: number[] = [];
  const segments = 12;
  for (let lane = 0; lane < 8; lane++) {
    for (let i = 0; i < segments; i++) {
      const t = i / segments, next = (i + 1) / segments;
      positions.push(t,-1,lane, next,-1,lane, next,1,lane,
                     t,-1,lane, next,1,lane, t,1,lane);
    }
  }
  return new Float32Array(positions);
}

export function createWaveSphere(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true, powerPreference: 'low-power' });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { gl.deleteProgram(program); return; }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
  gl.useProgram(program);
  const mesh = sphereMesh();
  const strips = lightRibbons();
  const lightVertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lightVertices);
  gl.bufferData(gl.ARRAY_BUFFER, strips, gl.STATIC_DRAW);
  const vertices = gl.createBuffer();
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
  const direction = gl.getAttribLocation(program, 'direction');
  gl.enableVertexAttribArray(direction);
  gl.vertexAttribPointer(direction, 4, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const levels = uniform('levels');
  const rhythm = uniform('rhythm');
  const accent = uniform('accent');
  const pressureAxis = uniform('pressureAxis');
  const foldAxis = uniform('foldAxis');
  const touchOffset = uniform('touchOffset');
  const lightPass = uniform('lightPass');
  const foldMix = uniform('foldMix');
  const spread = uniform('spread');
  const pauseMix = uniform('pauseMix');
  const projection = uniform('projection');
  const palette = ['edge', 'fold', 'core'].map(uniform);
  return {
    colors(colors: string[]) {
      colors.forEach((value, i) => {
        const rgb = parseInt(value.slice(1), 16);
        gl.uniform3f(palette[i], ((rgb >> 16) & 255)/255, ((rgb >> 8) & 255)/255, (rgb & 255)/255);
      });
    },
    draw(motion: WaveSurfaceMotion) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(accent, motion.glint, motion.glintPhase);
      gl.uniform1f(foldMix, motion.foldMix);
      gl.uniform1f(spread, motion.spread);
      gl.uniform1f(pauseMix, motion.pauseMix);
      gl.uniform4f(levels, motion.bass, motion.mid, motion.high, motion.impact);
      gl.uniform2f(rhythm, motion.kick, motion.phase);
      gl.uniform3f(pressureAxis, ...motion.pressureAxis);
      gl.uniform3f(foldAxis, ...motion.foldAxis);
      gl.uniform3f(touchOffset, ...motion.touchOffset);
      const basis = .87 * Math.min(canvas.height, canvas.width);
      gl.uniform2f(projection, basis / canvas.width, basis / canvas.height);
      if (motion.pauseMix < .55 && motion.glint + motion.high + motion.kick + motion.impact > .012) {
        gl.uniform1i(lightPass, 1);
        gl.bindBuffer(gl.ARRAY_BUFFER, lightVertices);
        gl.vertexAttribPointer(direction, 3, gl.FLOAT, false, 0, 0);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES, 0, strips.length / 3);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
        gl.vertexAttribPointer(direction, 4, gl.FLOAT, false, 0, 0);
      }
      gl.uniform1i(lightPass, 0);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      gl.deleteBuffer(lightVertices);
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(elements);
      gl.deleteProgram(program);
    },
  };
}
