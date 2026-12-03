import * as T from '../../vendor/three.js';
// Beeldafwerking: de scène wordt niet rechtstreeks op het scherm getekend maar in een
// HDR-doek, en daarna in één keten afgewerkt:
//   1. heldere delen eruit (zon, glitter, lampen, verlichte ramen)   → bloom
//   2. die in drie steeds grovere stappen uitsmeren                  → de gloed
//   3. alles weer samen, met de miniatuurband (tilt-shift)           → het miniatuurbeeld
//   4. kleur: iets meer contrast en verzadiging, koele schaduwen,
//      warme lichten, en een zachte donkere rand                      → de afwerking
// De scène staat in het doek nog lineair en onbegrensd (three.js slaat tone mapping over
// zodra er naar een doek getekend wordt), dus de drempel voor de gloed klopt echt: alles
// boven wit gloeit. Pas in de laatste stap gaat het door ACES naar het scherm.
// De zuivere functies (blurAt, bloomWeight) staan los van WebGL, zodat de test ze nakijkt.
export const TILT = { band: 0.16, reach: 0.42, maxBlur: 2.8 };
export function blurAt(y, focusY = 0.5, t = TILT) {
  const d = Math.max(0, Math.abs(y - focusY) - t.band) / t.reach;
  const k = Math.min(1, d);
  return k * k * (3 - 2 * k);
}
// Hoeveel een beeldpunt meedoet aan de gloed. Onder de drempel niets, erboven het
// overschot, met een zachte knie ertussen zodat er geen harde rand om lichte vlakken komt.
export const BLOOM = { day: 1.05, night: 0.52, knee: 0.55, strength: 0.55 };
export function bloomWeight(luma, threshold = BLOOM.day, knee = BLOOM.knee) {
  if (luma <= threshold - knee) return 0;
  if (luma >= threshold + knee) return luma - threshold;
  const t = (luma - threshold + knee) / (2 * knee);
  return knee * t * t;
}
// 's Nachts gloeit alles eerder en sterker: lantaarns en ramen zijn dan het licht.
export const thresholdAt = (night) => BLOOM.day + (BLOOM.night - BLOOM.day) * night;
export const strengthAt = (night) => BLOOM.strength * (1 + night * 0.75);
const quadVertex = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export function createPostFx(renderer, { levels = 3 } = {}) {
  if (!renderer?.getDrawingBufferSize || !renderer.setRenderTarget) return null; // tests
  const size = new T.Vector2();
  let scene3d = null; // het doek waar de scène in gaat
  const mips = []; // per stap: { w, h, a, b }
  const target = (w, h, depth) =>
    new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: T.HalfFloatType,
      depthBuffer: depth,
      samples: depth ? 4 : 0,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    });
  // Stap 1: alleen wat helderder is dan wit, en dan het overschot. Zelfde zachte knie
  // als bloomWeight hierboven.
  const bright = new T.ShaderMaterial({
    uniforms: {
      map: { value: null },
      threshold: { value: BLOOM.day },
      knee: { value: BLOOM.knee },
      exposure: { value: 1 },
    },
    vertexShader: quadVertex,
    fragmentShader: `varying vec2 vUv;uniform sampler2D map;uniform float threshold;uniform float knee;uniform float exposure;
void main(){vec3 c=texture2D(map,vUv).rgb*exposure;
float l=dot(c,vec3(.2126,.7152,.0722));
float w=l<=threshold-knee?0.:(l>=threshold+knee?l-threshold:knee*pow((l-threshold+knee)/(2.*knee),2.));
gl_FragColor=vec4(c*(w/max(l,1e-4)),1.);}`,
    depthTest: false,
    depthWrite: false,
  });
  // Stap 2: uitsmeren, eerst in de breedte en dan in de hoogte (negen monsters per keer).
  const blur = new T.ShaderMaterial({
    uniforms: { map: { value: null }, dir: { value: new T.Vector2(1, 0) } },
    vertexShader: quadVertex,
    fragmentShader: `varying vec2 vUv;uniform sampler2D map;uniform vec2 dir;
void main(){vec3 c=texture2D(map,vUv).rgb*.2270270;
c+=(texture2D(map,vUv+dir*1.3846153846).rgb+texture2D(map,vUv-dir*1.3846153846).rgb)*.3162162;
c+=(texture2D(map,vUv+dir*3.2307692308).rgb+texture2D(map,vUv-dir*3.2307692308).rgb)*.0702702;
gl_FragColor=vec4(c,1.);}`,
    depthTest: false,
    depthWrite: false,
  });
  // Stap 3 en 4: de scène, de gloed erbij, de miniatuurband, en de kleurafwerking.
  const compose = new T.ShaderMaterial({
    uniforms: {
      map: { value: null },
      glow0: { value: null },
      glow1: { value: null },
      glow2: { value: null },
      px: { value: new T.Vector2(1, 1) },
      focus: { value: 0.5 },
      band: { value: TILT.band },
      reach: { value: TILT.reach },
      maxBlur: { value: TILT.maxBlur },
      tilt: { value: 1 },
      glow: { value: BLOOM.strength },
      night: { value: 0 },
      vignette: { value: 0.42 },
      levels: { value: levels },
    },
    vertexShader: quadVertex,
    fragmentShader: `varying vec2 vUv;uniform sampler2D map;uniform sampler2D glow0;uniform sampler2D glow1;uniform sampler2D glow2;
uniform vec2 px;uniform float focus;uniform float band;uniform float reach;uniform float maxBlur;uniform float tilt;
uniform float glow;uniform float night;uniform float vignette;uniform float levels;
void main(){
// de miniatuurband: scherp over het schip, naar boven en beneden steeds waziger
float d=clamp(max(0.,abs(vUv.y-focus)-band)/reach,0.,1.);float k=d*d*(3.-2.*d)*tilt;
vec3 c=texture2D(map,vUv).rgb;
if(k>.01){vec2 r=px*maxBlur*k;vec3 s=c;
s+=texture2D(map,vUv+r*vec2(.0,1.)).rgb;s+=texture2D(map,vUv+r*vec2(.87,.5)).rgb;s+=texture2D(map,vUv+r*vec2(.87,-.5)).rgb;
s+=texture2D(map,vUv+r*vec2(.0,-1.)).rgb;s+=texture2D(map,vUv+r*vec2(-.87,-.5)).rgb;s+=texture2D(map,vUv+r*vec2(-.87,.5)).rgb;
s+=texture2D(map,vUv+r*vec2(.5,.0)).rgb;s+=texture2D(map,vUv+r*vec2(-.25,.43)).rgb;s+=texture2D(map,vUv+r*vec2(-.25,-.43)).rgb;
c=s/10.;}
// de gloed: de fijne stap voor de kern, de grove voor de wijde schijn eromheen
vec3 b=texture2D(glow0,vUv).rgb*.55;
if(levels>1.5)b+=texture2D(glow1,vUv).rgb*.33;
if(levels>2.5)b+=texture2D(glow2,vUv).rgb*.22;
c+=b*glow;
// kleur: iets meer kracht en verzadiging, koele schaduwen en warme lichten
c=pow(max(c,0.),vec3(1.055));
float l=dot(c,vec3(.2126,.7152,.0722));
c=mix(vec3(l),c,1.14+night*.06);
float t=smoothstep(0.,.55,l);
c*=mix(vec3(.945,.985,1.085),vec3(1.06,1.005,.935),t);
// een zachte donkere rand, 's nachts iets sterker
float v=length((vUv-.5)*vec2(1.12,1.));
c*=1.-vignette*(1.+night*.35)*smoothstep(.34,.86,v);
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), compose);
  quad.frustumCulled = false;
  const quadScene = new T.Scene(),
    quadCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadScene.add(quad);
  const draw = (material, to) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(quadScene, quadCamera);
  };
  function resize(w, h) {
    for (const m of mips) (m.a.dispose(), m.b.dispose());
    mips.length = 0;
    scene3d?.dispose();
    scene3d = target(w, h, true);
    compose.uniforms.map.value = scene3d.texture;
    compose.uniforms.px.value.set(1 / w, 1 / h);
    for (let i = 0; i < levels; i++) {
      const s = 2 << i; // half, kwart, achtste
      const mw = Math.max(2, Math.round(w / s)),
        mh = Math.max(2, Math.round(h / s));
      mips.push({ w: mw, h: mh, a: target(mw, mh, false), b: target(mw, mh, false) });
      compose.uniforms['glow' + i].value = mips[i].a.texture;
    }
    // Ongebruikte lagen wijzen naar de laatste, zodat de shader altijd een doek heeft.
    for (let i = levels; i < 3; i++)
      compose.uniforms['glow' + i].value = mips[levels - 1].a.texture;
  }
  return {
    // focusY: schermhoogte (0 onder … 1 boven) die scherp blijft.
    // tilt 0 = overal scherp (stuurhuis), night 0…1 stuurt de gloed.
    render(scene, camera, focusY = 0.5, { tilt = 1, night = 0, exposure = 1 } = {}) {
      renderer.getDrawingBufferSize(size);
      if (!scene3d || scene3d.width !== size.x || scene3d.height !== size.y) resize(size.x, size.y);
      renderer.setRenderTarget(scene3d);
      renderer.render(scene, camera);
      // de heldere delen, van het scherpste doek naar steeds grovere
      bright.uniforms.threshold.value = thresholdAt(night);
      bright.uniforms.exposure.value = exposure;
      bright.uniforms.map.value = scene3d.texture;
      for (const [i, m] of mips.entries()) {
        // De eerste laag zeeft de heldere delen uit de scène; elke volgende smeert de
        // vorige nog eens uit op de halve maat, zodat de schijn steeds wijder wordt.
        // Het klaargemaakte doek van een laag is altijd m.a.
        if (i === 0) draw(bright, m.a);
        // Elke laag gaat liggend én staand door de veeg, anders wordt de schijn
        // een streep in plaats van een hof.
        blur.uniforms.map.value = (i === 0 ? m.a : mips[i - 1].a).texture;
        blur.uniforms.dir.value.set(1 / m.w, 0);
        draw(blur, m.b);
        blur.uniforms.map.value = m.b.texture;
        blur.uniforms.dir.value.set(0, 1 / m.h);
        draw(blur, m.a);
      }
      compose.uniforms.focus.value = focusY;
      compose.uniforms.tilt.value = tilt;
      compose.uniforms.night.value = night;
      compose.uniforms.glow.value = strengthAt(night);
      draw(compose, null);
    },
  };
}
