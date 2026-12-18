type Vector3 = readonly [number, number, number];

export interface WaveSurfaceMotion {
  shape: [number, number];
  pressureAxis: Vector3;
  foldAxis: Vector3;
  touchOffset: Vector3;
  pointer: Vector3;
  tug: readonly [number, number];
  phase: number;
  afterglow: number;
  sway: number;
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
uniform vec2 echo;
uniform vec2 accent;
uniform vec2 signature;
uniform float foldMix;
uniform float spread;
uniform float pauseMix;
uniform vec2 projection;
uniform vec3 pressureAxis;
uniform vec3 foldAxis;
uniform vec3 touchOffset;
uniform vec3 pointer;
uniform vec2 tug;

varying mediump vec3 normal;
varying mediump vec3 point;
varying mediump vec3 materialPoint;

vec3 surface(vec3 n, out vec3 surfaceNormal) {
  float phase = rhythm.y;
  vec3 grainAxis = vec3(-1.65 + .54*signature.y,.91 + .75*signature.x,2.18);
  float grain = dot(n,grainAxis) + .83*sin(.68*phase);
  float rest = .059*sin(grain) + .084*n.x*n.y;
  vec3 gradient = .059*cos(grain)*grainAxis + .084*vec3(n.y,n.x,0.);

  vec3 current = vec3(2.4 + .58*signature.x, -2.1 + 1.2*signature.y, .95);
  float wake = dot(n,current) + 1.18*sin(phase*.85 + 1.5*n.y);
  float amplitude = .052 + .042*levels.y;
  rest += amplitude*sin(wake);
  gradient += amplitude*cos(wake)*(current + vec3(0.,1.77*cos(phase*.85 + 1.5*n.y),0.));
  vec3 pull = normalize(vec3(pointer.xy,.37));
  float reach = max(0.,dot(n,pull));
  rest += .145*pointer.z*reach*reach*reach;
  gradient += .435*pointer.z*reach*reach*pull;

  float shear = .21 * echo.y + .07*sin(phase*.9) + .12*signature.x;
  rest += shear*n.x*n.y + .046*echo.x*(1.-2.*n.y*n.y);
  gradient += shear*vec3(n.y,n.x,0.) - vec3(0.,.184*echo.x*n.y,0.);
  vec3 drag = vec3(tug*vec2(.32,.21),0.);
  float stretch = dot(n,drag);
  rest += stretch * (1.+.8*stretch);
  gradient += drag * (1.+1.6*stretch);

  float q = dot(n,pressureAxis);
  float pressure = .095*levels.x + .235*rhythm.x;
  float swell = pressure * ((1.35*q*q - .45) + q*(.57*q*q - .32));
  gradient += pressure * (2.7*q + 1.71*q*q - .32) * pressureAxis;

  vec3 bendAxis = normalize(vec3(.78,.51 + .6*signature.x,-.36 + .33*signature.y));
  float bend = dot(n,bendAxis);
  float seam = dot(n,foldAxis) + .65*bend*bend - .31 + .24*sin(phase*.76) + .115*echo.y;
  vec3 seamSlope = foldAxis + 1.30*bend*bendAxis;
  float lip = exp(-6.*seam*seam);
  float hollow = exp(-11.*(seam+.37)*(seam+.37));
  float relief = lip - .84*hollow;
  float reliefSlope = -12.*seam*lip + 18.48*(seam+.37)*hollow;
  vec3 shoulderAxis = vec3(-.52,.29,.80);
  float shoulder = .60 + .38*dot(n,shoulderAxis);
  float foldDepth = .086 + .115*levels.y + .035*foldMix;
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
  float excess = max(radius-.83,0.);
  float compression = inversesqrt(1.+excess*excess/(.23*.23));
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

void main() {
  vec3 n = normalize(direction.xyz);
  vec3 surfaceNormal;
  point = surface(n, surfaceNormal);
  if (pauseMix > 0.) shapePause(n,direction.w,point,surfaceNormal);
  materialPoint = mix(n,vec3(point.xy, .72), smoothstep(.0,1.,pauseMix));
  normal = surfaceNormal;
  float perspective = 3.8 / (3.8 - point.z);
  float park = smoothstep(.14, .98, pauseMix);
  vec2 screen = point.xy * perspective * projection * (1. - .52*park);
  screen.y += .51*park;
  gl_Position = vec4(screen, -point.z*.7, 1.);
}`;

const fragmentSource = `
precision highp float;
varying mediump vec3 normal;
varying mediump vec3 point;
varying mediump vec3 materialPoint;
uniform vec4 levels;
uniform vec2 rhythm;
uniform vec2 echo;
uniform vec2 accent;
uniform vec2 signature;
uniform vec3 edge;
uniform vec3 fold;
uniform vec3 core;
uniform vec3 pointer;
uniform float pauseMix;
uniform vec3 pressureAxis;
uniform vec3 foldAxis;

float reflectedPanel(vec3 ray, vec3 axis, vec3 tangent, vec2 sharpness) {
  vec3 bitangent = normalize(cross(axis, tangent));
  vec2 uv = vec2(dot(ray, cross(bitangent,axis)), dot(ray, bitangent));
  return exp(-dot(uv*uv,sharpness)) * smoothstep(.42,.88,dot(ray,axis));
}

void main() {
  vec3 n = normalize(normal);
  vec3 v = normalize(vec3(0.,0.,3.8)-point);
  vec3 p = normalize(materialPoint);
  float phase = rhythm.y;
  vec3 ray = reflect(-v,n);
  float facing = clamp(dot(n,v),0.,1.);
  float rim = 1. - facing;
  float fresnel = rim*rim*rim;
  vec3 travel = refract(-v,n,.69);
  vec3 q = p + travel * (1.1 + .56*facing);
  float drift = .62*sin(phase*.61) + .42*echo.y + .28*pointer.x*pointer.z;
  float bend = 2.7*q.x + 1.1*q.z + drift + signature.x;
  float side = .24*dot(q,foldAxis) + .17*sin(phase*.93);
  float a = q.y - .29*q.x + .32*sin(bend) + side + .12;
  float b = q.y + (.37+.32*signature.y)*q.x - .47*sin(5.2*q.z + 1.75*q.x + phase*.53) - .1;
  float t = .54*p.x - .55*p.y + .21*sin(2.4*p.x + phase*.43) + .18*dot(n,foldAxis);
  vec3 violet = edge*edge * (1.14 - .40*edge);
  vec3 fuchsia = fold*fold*1.26;
  vec3 peach = core*core*core*1.27;
  vec3 dye = mix(violet, fuchsia, smoothstep(-.5,.22,t));
  dye = mix(dye, peach, smoothstep(.12,.96,t));
  float depth = smoothstep(-.84,.42,q.z - .35*q.y);
  float body = .01 + .11*depth + .09*rim + .12*max(0.,-q.x);
  vec3 light = dye * body;

  float thin = 1./(1.+a*a*1800.);
  float broad = exp(-13.*(a-.15)*(a-.15));
  float second = exp(-24.*(b+.15)*(b+.15));
  vec3 warm = mix(fuchsia,peach,smoothstep(-.48,.78,q.x-q.y));
  vec3 cool = mix(violet,fuchsia,.34+.32*sin(bend));
  vec3 silk = warm * (.94*broad + 1.18*thin);
  silk += cool * (1.12*second + .72/(1.+b*b*920.));
  silk += core*thin*(.19 + .44*echo.x) + edge*second*(.45 + .22*levels.y);
  light += silk * (.65 + .52*depth + .09*levels.x);
  light += dye*(.43+.64*rhythm.x)*smoothstep(.35,.95,dot(n,pressureAxis));
  light *= 1.-.53*exp(-24.*(a+.18)*(a+.18));

  float crease = p.y + .13*p.x - .3*sin(3.9*p.x - 2.7*travel.y + drift)
               + .21*ray.x + .11*sin(6.*p.y + phase*.48);
  float lane = crease + .24 + .06*sin(6.*q.x+phase);
  float filigree = 1./(1.+3200.*lane*lane);
  float current = .5 + .5*cos(2.8*crease + .5*phase);
  vec3 inner = mix(edge*edge, peach,smoothstep(-.44,.63,p.x+.26*ray.x));
  light += (.38 + .65*current) * (inner*.59*exp(-23.*lane*lane)
           + (.25*core + inner*.72)*filigree + .53*dye*exp(-65.*crease*crease));
  light *= .59 + .41*smoothstep(-.1,.58,rim+abs(a)*.32+.14*sin(bend));
  float ridge = ray.y - .38*ray.x + .67;
  light += smoothstep(-.48,.51,ray.x) * (mix(edge,peach,.46)+.3)
         * (.64*exp(-60.*ridge*ridge) + 1.53*exp(-1360.*ridge*ridge));

  vec3 pearl = mix(vec3(1.), core, .18);
  vec3 key = normalize(vec3(-.49,.76,.34)+.5*pointer.z*vec3(pointer.xy,.08));
  float strip = dot(ray,key);
  float arc = dot(ray,vec3(.24,.88,-.22)) - .63 + .05*sin(3.6*ray.x+phase*.62);
  float panel = smoothstep(-.10,.86,strip);
  float width = .32+.68*smoothstep(-.76,.02,ray.z);
  light += panel * (violet*.65 * exp(-21.*arc*arc)
      + pearl*width*(2.2*exp(-1600.*arc*arc) + .59*exp(-150.*arc*arc)));
  float lip = ray.x - .17*ray.y - .76;
  light += smoothstep(.06,.87,-ray.z)*mix(peach,pearl,.56)
          * (.84*exp(-32.*lip*lip) + 1.6*exp(-540.*lip*lip));
  float sheen = ray.y + .36 + .45*ray.x - .2*ray.z;
  light += mix(dye,pearl,.43)*smoothstep(-.15,.83,-ray.y)*(.84*exp(-80.*sheen*sheen)+1.8*exp(-1180.*sheen*sheen));
  vec3 border = mix(edge,core,smoothstep(-.7,.7,n.x-n.y));
  light += (border+.3*pearl)*(.98*fresnel+.13*rim);
  vec3 sweep = vec3(.3*sin(accent.y),.21*cos(accent.y),0.);
  vec3 hot = normalize(vec3(-.12,.43,.66)+.34*foldAxis+.18*pressureAxis+sweep);
  float glint = reflectedPanel(ray,hot,vec3(.93,.3,-.27),vec2(46.,145.));
  light += pearl * glint * (.35 + 3.8*accent.x + 1.45*levels.z);
  light += pointer.z*pearl*reflectedPanel(ray,normalize(vec3(pointer.xy*1.4,.8)),vec3(.9,.35,0.),vec2(16.,156.))*1.47;
  light += dye * pauseMix * .35;
  float hotRim = abs(ray.y+.28*ray.x+.12);
  light += pearl*(1.+echo.x)*smoothstep(.15,.9,-ray.z)*exp(-1500.*hotRim*hotRim);
  vec3 ice = mix(violet, vec3(edge.r*edge.r, edge.g+.23*edge.b, edge.b), .48);
  float refraction = q.y + .35*sin(4.*q.x + 1.5*ray.y + .5*phase) + .23*q.x - .28;
  light += ice*exp(-23.*refraction*refraction)*smoothstep(.12,.85,-p.x)*.76;
  light += .23*echo.x*mix(peach,core,.43)*smoothstep(.08,.75,-n.y);
  light += .34*levels.w*pearl*exp(-26.*a*a);
  gl_FragColor = vec4(1.-exp(-light*1.47), 1.);
}`;

function sphereMesh() {
  const positions = [];
  const indices = [];
  const slices = 112;
  const rings = 36;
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
  const echo = uniform('echo');
  const accent = uniform('accent');
  const pressureAxis = uniform('pressureAxis');
  const foldAxis = uniform('foldAxis');
  const touchOffset = uniform('touchOffset');
  const pointer = uniform('pointer');
  const tug = uniform('tug');
  const signature = uniform('signature');
  const foldMix = uniform('foldMix');
  const spread = uniform('spread');
  const pauseMix = uniform('pauseMix');
  const projection = uniform('projection');
  const palette = ['edge', 'fold', 'core'].map(uniform);
  const rgb = new Float32Array(9);
  const target = new Float32Array(9);
  let changing = false;
  function dye(dt: number) {
    const blend = dt > 0 ? -Math.expm1(-dt * 4.6) : 1;
    changing = false;
    for (let i = 0; i < rgb.length; i++) {
      rgb[i] += (target[i] - rgb[i]) * blend;
      if (Math.abs(target[i] - rgb[i]) > .001) changing = true;
    }
    for (let i = 0; i < 3; i++) gl!.uniform3f(palette[i],rgb[3*i],rgb[3*i+1],rgb[3*i+2]);
  }
  return {
    colors(colors: readonly string[], animate = false) {
      colors.forEach((value, i) => {
        const hex = parseInt(value.slice(1), 16);
        target[3*i] = ((hex >> 16) & 255)/255;
        target[3*i + 1] = ((hex >> 8) & 255)/255;
        target[3*i + 2] = (hex & 255)/255;
      });
      changing = animate;
      if (!animate) dye(0);
    },
    draw(motion: WaveSurfaceMotion, dt = 0) {
      if (changing) dye(motion.pauseMix === 1 ? 0 : dt);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(signature, ...motion.shape);
      gl.uniform2f(accent, motion.glint, motion.glintPhase);
      gl.uniform1f(foldMix, motion.foldMix);
      gl.uniform1f(spread, motion.spread);
      gl.uniform1f(pauseMix, motion.pauseMix);
      gl.uniform4f(levels, motion.bass, motion.mid, motion.high, motion.impact);
      gl.uniform2f(rhythm, motion.kick, motion.phase);
      gl.uniform2f(echo, motion.afterglow, motion.sway);
      gl.uniform3f(pressureAxis, ...motion.pressureAxis);
      gl.uniform3f(foldAxis, ...motion.foldAxis);
      gl.uniform3f(touchOffset, ...motion.touchOffset);
      gl.uniform3f(pointer, ...motion.pointer);
      gl.uniform2f(tug, ...motion.tug);
      const basis = .89 * Math.min(canvas.height, canvas.width);
      const room = Math.max(1, Math.min(1.38, canvas.width / canvas.height));
      const width = 1 + (room - 1) * (1 - motion.pauseMix) * (.64 + .18 * motion.bass + .18 * motion.afterglow);
      gl.uniform2f(projection, width * basis / canvas.width, basis / canvas.height);
      gl.enable(gl.CULL_FACE);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(elements);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
