// city.js — процедурный Манхэттен для THE INCREDIBLE HULK (единицы = футы).
// Сетка как в Манхэттене: авеню 800 фт, улицы 264 фт; небоскрёбы, тротуары, разметка, машины,
// светофоры, фонари, Центральный парк, вода по краям. Всё на InstancedMesh: ~15 draw calls.
// API: city.update(dt), city.setDetail(q), city.buildings, city.buildingAt(x,z), city.removeBuilding(id)
export function buildCity(THREE, scene, opts = {}) {
  const AX = 800, SZ = 264, AW = 50, SW = 30, SIDE = 14, I0 = -3, I1 = 3, J0 = -14, J1 = 5;
  const WX = I1 * AX + AW + 40, WZ0 = J0 * SZ - SW - 40, ZP0 = J1 * SZ + SW, WZ1 = ZP0 + 1400;
  let s = (opts.seed || 7) >>> 0;
  const rnd = () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  const group = new THREE.Group(); scene.add(group);
  const unit = () => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); return g; };
  const M = (x, y, z, sx, sy, sz, rot) => rot
    ? [0, 0, -sx, 0, 0, sy, 0, 0, sz, 0, 0, 0, x, y, z, 1]
    : [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, x, y, z, 1];
  function mesh(geo, mat, mats, cols, shadow) {
    const n = mats.length / 16, m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.array.set(mats);
    if (cols) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cols), 3);
    m.castShadow = !!shadow; m.receiveShadow = true; group.add(m); return m;
  }

  // ---------- шейдер земли: асфальт, разметка, зебры, тротуар, парк, вода ----------
  const K = `const float AX=${AX}.0,SZ=${SZ}.0,AW=${AW}.0,SW=${SW}.0,WX=${WX}.0,WZ0=${WZ0}.0,WZ1=${WZ1}.0,ZP0=${ZP0}.0;`;
  function groundMat() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp4=vec4(transformed,1.0);
          #ifdef USE_INSTANCING
          wp4=instanceMatrix*wp4;
          #endif
          vW=(modelMatrix*wp4).xyz;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; ${K}
        float gR=0.9; float gM=0.0;
        float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 p=vW.xz;
          float ax=mod(p.x+AX*0.5,AX)-AX*0.5; float sz=mod(p.y+SZ*0.5,SZ)-SZ*0.5;
          float dx=abs(ax), dz=abs(sz);
          bool water=abs(p.x)>WX||p.y<WZ0||p.y>WZ1;
          bool park=!water&&p.y>ZP0;
          bool onAve=dx<AW, onSt=dz<SW;
          bool road=!water&&!park&&(onAve||onSt);
          float g=hs(floor(p*0.8));
          vec2 t=mod(p,6.0); float line=min(step(t.x,0.12)+step(t.y,0.12),1.0);
          vec3 col=vec3(0.30,0.30,0.31)*(0.88+0.2*g)*(1.0-0.22*line);
          gR=0.85;
          float dEdge=min(dx-AW,dz-SW);
          if(!road&&dEdge<0.9) col=vec3(0.5);
          if(road){
            col=vec3(0.07,0.07,0.08)*(0.75+0.5*g)*(0.9+0.2*hs(floor(p*0.25)));
            float yel=0.0, wht=0.0;
            if(onAve&&!onSt){ yel+=step(dx,1.5)*step(0.5,dx); wht+=step(abs(dx-18.0),0.3)*step(mod(p.y,24.0),12.0)+step(abs(dx-34.0),0.25); }
            if(onSt&&!onAve){ yel+=step(dz,0.4)*step(mod(p.x,24.0),12.0); }
            if(onSt&&!onAve&&dx<AW+14.0) wht+=step(mod(sz+SW,4.0),2.0);
            if(onAve&&!onSt&&dz<SW+14.0) wht+=step(mod(ax+AW,4.0),2.0);
            col=mix(col,vec3(0.85,0.68,0.08),min(yel,1.0));
            col=mix(col,vec3(0.78),min(wht,1.0)*0.9);
            gR=0.92;
          }
          if(park){
            col=vec3(0.07,0.17,0.06)*(0.7+0.6*g);
            float pa=min(step(abs(mod(p.x,400.0)-200.0),5.0)+step(abs(mod(p.y,300.0)-150.0),5.0),1.0);
            col=mix(col,vec3(0.42,0.37,0.3),pa); gR=0.95;
          }
          if(water){ col=vec3(0.02,0.07,0.1)+0.03*hs(floor(p*0.05)); gR=0.12; gM=0.15; }
          diffuseColor.rgb=col;
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=gR;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=gM;');
    };
    return m;
  }

  // ---------- шейдер фасадов: окна, этажи, подсветка, витрины ----------
  function facadeMat() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82, metalness: .05 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aWin; attribute vec4 aGlass;
        varying vec4 vWin; varying vec4 vGlass; varying vec3 vLocal; varying vec3 vSize; varying vec3 vNrm;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vLocal=position; vNrm=normal; vWin=aWin; vGlass=aGlass;
          vSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vWin; varying vec4 vGlass; varying vec3 vLocal; varying vec3 vSize; varying vec3 vNrm;
        float gWin=0.0; vec3 gGlow=vec3(0.0);
        float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 n=normalize(vNrm);
          float vert=1.0-step(0.5,abs(n.y)); float roof=step(0.5,n.y);
          float u=(abs(n.x)>0.5)?vLocal.z*vSize.z:vLocal.x*vSize.x;
          float v=vLocal.y*vSize.y;
          float seed=vGlass.w;
          vec2 cell=vec2((u+seed*53.0)/vWin.x,v/vWin.y);
          vec2 id=floor(cell); vec2 f=fract(cell);
          float mg=(1.0-vWin.z)*0.5;
          float win=step(mg,f.x)*step(f.x,1.0-mg)*step(0.2,f.y)*step(f.y,0.8);
          float ground=step(v,vWin.y*1.05);
          float sf=step(0.08,f.x)*step(f.x,0.92)*step(0.12,f.y)*step(f.y,0.85);
          win=mix(win,sf,ground)*vert*step(v,vSize.y-2.0);
          float hh=h21(id+seed*17.0);
          float lit=step(1.0-vWin.w,hh)*win;
          vec3 glass=vGlass.rgb*(0.7+0.6*hh);
          vec3 facade=diffuseColor.rgb;
          float band=smoothstep(0.0,0.08,f.y)*smoothstep(1.0,0.92,f.y);
          facade*=mix(0.8,1.0,band)*(0.55+0.45*smoothstep(0.0,30.0,v));
          facade=mix(facade,diffuseColor.rgb*0.4,roof*0.5);
          diffuseColor.rgb=mix(facade,glass,win);
          gWin=win;
          gGlow=vec3(1.0,0.72,0.38)*lit*1.3+vec3(1.0,0.8,0.5)*ground*sf*step(0.5,hh)*0.5;
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.15,gWin);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,0.55,gWin);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gGlow;');
    };
    return m;
  }

  // ---------- здания ----------
  const ST = [
    { cw: 9, fh: 11, fr: .5, lit: .35, cols: [0x8a4a38, 0x7d5240, 0x9a6a50, 0x6e4a3e], glass: [.05, .07, .1] },    // кирпич
    { cw: 11, fh: 13, fr: .42, lit: .4, cols: [0xb8ae98, 0xa9a08c, 0x9c9486, 0xc4baa4], glass: [.05, .07, .1] },  // известняк / ар-деко
    { cw: 6, fh: 13.5, fr: .82, lit: .3, cols: [0x2d4152, 0x34495c, 0x3a4650, 0x28384a], glass: [.08, .14, .22] }, // стекло
    { cw: 8, fh: 12, fr: .6, lit: .35, cols: [0x7d7f84, 0x6e7076, 0x8b8a86], glass: [.06, .09, .13] },            // бетон
    { cw: 4, fh: 12, fr: .12, lit: .15, cols: [0xc8ccd0, 0xbfc4c8], glass: [.1, .12, .15] }                       // сталь (короны)
  ];
  const B = { m: [], c: [], w: [], g: [] }; let BN = 0;
  const buildings = [], tanks = [], spires = [], slabs = [];
  function box(b, x, y, z, w, h, d, st) {
    const S = ST[st];
    B.m.push(w, 0, 0, 0, 0, h, 0, 0, 0, 0, d, 0, x, y, z, 1);
    B.c.push(b.col[0] * (st === b.st ? 1 : 1.05), b.col[1], b.col[2]);
    B.w.push(S.cw, S.fh, S.fr, S.lit); B.g.push(S.glass[0], S.glass[1], S.glass[2], rnd());
    b.inst.push(BN++);
  }
  function floors(hf) { let F = 4 + Math.floor(hf * 72 * Math.pow(rnd(), .6) + rnd() * 8); if (hf > .35 && rnd() < .1) F = Math.floor(F * 1.45); return Math.min(F, 100); }
  function autoTiers(b, H) {
    if (b.F <= 14) return [{ sw: 1, sd: 1, h: H }];
    if (b.F <= 40) return [{ sw: 1, sd: 1, h: H * .78 }, { sw: .72, sd: .72, h: H * .22 }];
    if (b.st === 2) return [{ sw: 1, sd: 1, h: H }, { sw: .5, sd: .5, h: 14 }];
    return [{ sw: 1, sd: 1, h: H * .46 }, { sw: .76, sd: .76, h: H * .28 }, { sw: .54, sd: .54, h: H * .16 }, { sw: .32, sd: .32, h: H * .10 }, { sw: .18, sd: .18, h: H * .05, st: 4 }];
  }
  function make(b) {
    const S = ST[b.st], H = b.F * S.fh, tiers = b.tiers || autoTiers(b, H);
    let y = 0, cx = b.x, cz = b.z;
    for (const t of tiers) {
      const w = b.w * t.sw, d = b.d * t.sd;
      if (y > 0) { cx += (rnd() - .5) * (b.w - w) * .25; cz += (rnd() - .5) * (b.d - d) * .25; }
      box(b, cx, y, cz, w, t.h, d, t.st ?? b.st); y += t.h;
    }
    b.h = y;
    if (b.spire) spires.push({ x: cx, y, z: cz, h: b.spire });
    else if (b.F > 40 && rnd() < .45) spires.push({ x: cx, y, z: cz, h: 30 + rnd() * 60 });
    else if (b.F >= 4 && b.F <= 30 && rnd() < .3) tanks.push({ x: b.x + (rnd() - .5) * b.w * .5, y, z: b.z + (rnd() - .5) * b.d * .5 });
    if (b.F > 6 && rnd() < .5) box(b, b.x + (rnd() - .5) * b.w * .4, y, b.z + (rnd() - .5) * b.d * .4, Math.min(14, b.w * .3), 8 + rnd() * 6, Math.min(14, b.d * .3), 3);
    buildings.push(b);
  }
  const ESB = [{ sw: 1, sd: 1, h: 85 }, { sw: .74, sd: .8, h: 420 }, { sw: .62, sd: .66, h: 200 }, { sw: .5, sd: .52, h: 180 }, { sw: .34, sd: .36, h: 110 }, { sw: .18, sd: .2, h: 70, st: 4 }];
  const CHR = [{ sw: 1, sd: 1, h: 200 }, { sw: .82, sd: .82, h: 260 }, { sw: .68, sd: .68, h: 200 }, { sw: .6, sd: .6, h: 120 }, { sw: .5, sd: .5, h: 70, st: 4 }, { sw: .42, sd: .42, h: 60, st: 4 }, { sw: .34, sd: .34, h: 55, st: 4 }, { sw: .26, sd: .26, h: 50, st: 4 }, { sw: .18, sd: .18, h: 45, st: 4 }];
  const HF = (x, z) => Math.max(Math.exp(-((x / 1500) ** 2 + ((z + 250) / 1000) ** 2)), .85 * Math.exp(-(((x + 200) / 1300) ** 2 + ((z + 2900) / 650) ** 2)));
  const newB = (st, x, z, w, d, F, extra) => ({ id: buildings.length, st, x, z, w: w - 2, d: d - 2, F, col: rgb(pick(ST[st].cols)).map(c => c * (.9 + rnd() * .2)), inst: [], ...extra });

  for (let i = I0; i < I1; i++) for (let j = J0; j < J1; j++) {
    const x0 = i * AX + AW + SIDE, x1 = (i + 1) * AX - AW - SIDE, z0 = j * SZ + SW + SIDE, z1 = (j + 1) * SZ - SW - SIDE, zm = (z0 + z1) / 2;
    slabs.push([i * AX + AW, j * SZ + SW, (i + 1) * AX - AW, (j + 1) * SZ - SW]);
    let x = x0, col = 0;
    while (x < x1 - 20) {
      const hf = HF(x + 60, zm), key = i + ',' + j;
      let w = (key === '0,-1' && col === 0) ? 220 : (key === '-1,-2' && col === 0) ? 170 : pick(hf > .4 ? [60, 80, 100, 120, 160, 200] : hf > .15 ? [40, 50, 60, 80, 100] : [25, 30, 35, 40, 50]);
      w = Math.min(w, x1 - x); if (x1 - (x + w) < 20) w = x1 - x;
      const cx = x + w / 2;
      if (key === '0,-1' && col === 0) make(newB(1, cx, zm, w, z1 - z0 - 30, 0, { tiers: ESB, spire: 200, landmark: 'Empire State' }));
      else if (key === '-1,-2' && col === 0) make(newB(1, cx, zm, w, z1 - z0 - 30, 0, { tiers: CHR, spire: 150, landmark: 'Chrysler' }));
      else if (hf > .45 && w >= 100 && rnd() < .55) {
        const F = Math.max(45, floors(hf)); make(newB(pick([1, 1, 2, 2, 3]), cx, zm, w, z1 - z0, F));
      } else for (const r of [0, 1]) {
        const F = floors(hf), st = F <= 14 ? (rnd() < .7 ? 0 : 3) : F <= 40 ? pick([1, 1, 3, 2]) : pick([1, 1, 2, 2, 3]);
        const d = (zm - 2 - z0), zc = r ? zm + 2 + d / 2 : z0 + d / 2;
        make(newB(st, cx, zc, w, d, F));
      }
      x += w; col++;
    }
  }
  const bGeo = unit();
  bGeo.setAttribute('aWin', new THREE.InstancedBufferAttribute(new Float32Array(B.w), 4));
  bGeo.setAttribute('aGlass', new THREE.InstancedBufferAttribute(new Float32Array(B.g), 4));
  const bMesh = mesh(bGeo, facadeMat(), B.m, B.c, true);

  // ---------- земля, тротуарные плиты, вода/парк ----------
  const gm = groundMat();
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(2 * WX + 8000, WZ1 - WZ0 + 8000), gm);
  gnd.rotation.x = -Math.PI / 2; gnd.position.set(0, .02, (WZ0 + WZ1) / 2); gnd.receiveShadow = true; group.add(gnd);
  const slabM = []; for (const [a, b, c, d] of slabs) slabM.push(...M((a + c) / 2, 0, (b + d) / 2, c - a, .7, d - b));
  mesh(unit(), gm, slabM, null, false);

  // ---------- водонапорные башни и антенны ----------
  const tankM = [], roofM = [], tCol = [];
  for (const t of tanks) { tankM.push(...M(t.x, t.y + 4, t.z, 9, 10, 9)); roofM.push(...M(t.x, t.y + 14, t.z, 10, 4, 10)); tCol.push(.2, .13, .09); }
  if (tanks.length) {
    mesh(new THREE.CylinderGeometry(.5, .5, 1, 8).translate(0, .5, 0), new THREE.MeshStandardMaterial({ roughness: .9 }), tankM, tCol, true);
    mesh(new THREE.ConeGeometry(.5, 1, 8).translate(0, .5, 0), new THREE.MeshStandardMaterial({ roughness: .9 }), roofM, tCol, false);
  }
  const spM = []; for (const p of spires) spM.push(...M(p.x, p.y, p.z, 2.2, p.h, 2.2));
  if (spM.length) mesh(new THREE.CylinderGeometry(.5, .2, 1, 6).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: .8, roughness: .3 }), spM, null, true);

  // ---------- Центральный парк: деревья ----------
  const treeL = [];
  for (let x = -WX + 30; x < WX - 30; x += 55) for (let z = ZP0 + 40; z < WZ1 - 40; z += 55) if (rnd() > .2) treeL.push([x + (rnd() - .5) * 30, z + (rnd() - .5) * 30, 6 + rnd() * 5]);
  shuffle(treeL);
  const crM = [], crC = [], trM = [];
  for (const [x, z, r] of treeL) { crM.push(...M(x, 9, z, r * 1.6, r * 1.4, r * 1.6)); const g = .5 + rnd() * .5; crC.push(.05 * g, .16 * g, .04 * g); trM.push(...M(x, 0, z, 1.6, 10, 1.6)); }
  const canopy = mesh(new THREE.IcosahedronGeometry(.5, 0).translate(0, .5, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), crM, crC, true);
  const trunks = mesh(new THREE.CylinderGeometry(.5, .6, 1, 5).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 1 }), trM, null, false);

  // ---------- фонари и светофоры ----------
  const lampL = [], tlL = [];
  const nearX = x => Math.abs(((x + AX / 2) % AX + AX) % AX - AX / 2), nearZ = z => Math.abs(((z + SZ / 2) % SZ + SZ) % SZ - SZ / 2);
  for (let i = I0; i <= I1; i++) for (const sd of [-1, 1]) for (let z = WZ0 + 40; z < ZP0 - 10; z += 120) if (nearZ(z) > SW + 12) lampL.push([i * AX + sd * (AW + 4), z]);
  for (let j = J0; j <= J1; j++) for (const sd of [-1, 1]) for (let x = -WX + 40; x < WX - 40; x += 120) if (nearX(x) > AW + 12) lampL.push([x, j * SZ + sd * (SW + 4)]);
  shuffle(lampL);
  const lpM = [], lhM = []; for (const [x, z] of lampL) { lpM.push(...M(x, 0, z, .7, 22, .7)); lhM.push(...M(x, 21.5, z, 2.4, 1, 2.4)); }
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .6, metalness: .5 });
  const lampPoles = mesh(unit(), poleMat, lpM, null, false);
  const lampHeads = mesh(unit(), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), lhM, null, false);
  const tpM = [], thM = [], thC = [];
  for (let i = I0; i <= I1; i++) for (let j = J0; j <= J1; j++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = i * AX + sx * (AW + 3), z = j * SZ + sz * (SW + 3);
    tpM.push(...M(x, 0, z, .6, 17, .6));
    tlL.push({ axis: 0 }); thM.push(...M(x - sx * 1.2, 14, z, 1.4, 3.4, 1.4)); thC.push(0, 1, 0);
    tlL.push({ axis: 1 }); thM.push(...M(x, 17.6, z - sz * 1.2, 1.4, 3.4, 1.4)); thC.push(1, 0, 0);
  }
  mesh(unit(), poleMat, tpM, null, false);
  const tlHeads = mesh(unit(), new THREE.MeshBasicMaterial({ color: 0xffffff }), thM, thC, false);

  // ---------- машины ----------
  const palette = [0xf2b400, 0xf2b400, 0xf2b400, 0x151515, 0x1d1d20, 0xdcdcdc, 0xa8a8a8, 0x7d1a1a, 0x1b2c4a, 0x3c4a3c].map(rgb);
  const lanes = [];
  for (let i = I0; i <= I1; i++) for (const o of [-26, -10, 10, 26]) lanes.push({ axis: 0, c: i * AX + o, dir: o < 0 ? 1 : -1, a: WZ0 + 10, b: ZP0 - 5 });
  for (let j = J0; j <= J1; j++) for (const o of [-8, 8]) lanes.push({ axis: 1, c: j * SZ + o, dir: j % 2 ? 1 : -1, a: -WX + 10, b: WX - 10 });
  const cars = [];
  for (const L of lanes) {
    const len = L.b - L.a, sp = 26 + rnd() * 14;
    for (let t = rnd() * 120; t < len; t += 110 + rnd() * 140) cars.push({ L, t, sp, col: pick(palette) });
  }
  shuffle(cars);
  const NCAR = cars.length, cbA = new Float32Array(NCAR * 16), ccA = new Float32Array(NCAR * 16), cc = [];
  for (const c of cars) cc.push(...c.col);
  const carMat = new THREE.MeshStandardMaterial({ roughness: .45, metalness: .35 });
  const carBody = mesh(unit(), carMat, Array.from(cbA), cc, false);
  const carCab = mesh(unit(), new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: .25, metalness: .6 }), Array.from(ccA), null, false);
  function setCar(k, x, z, rot, back) {
    const bo = k * 16, ox = rot ? back : 0, oz = rot ? 0 : back;
    const set = (A, off, y, sx, sy, sz, dx, dz) => {
      A.set(rot ? [0, 0, -sx, 0, 0, sy, 0, 0, sz, 0, 0, 0, x + dx, y, z + dz, 1] : [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, x + dx, y, z + dz, 1], off);
    };
    set(carBody.instanceMatrix.array, bo, 1, 6, 3, 15, 0, 0);
    set(carCab.instanceMatrix.array, bo, 4, 5.4, 2.4, 8, ox, oz);
  }
  function placeCar(k, dtm) {
    const c = cars[k], L = c.L, len = L.b - L.a;
    c.t = (c.t + c.sp * dtm) % len;
    const p = L.dir > 0 ? L.a + c.t : L.b - c.t, back = -2.2 * L.dir;
    if (L.axis === 0) setCar(k, L.c, p, 0, back); else setCar(k, p, L.c, 1, back);
  }
  for (let k = 0; k < NCAR; k++) placeCar(k, 0);
  // припаркованные
  const pkM = [], pkC = [];
  const park = [];
  for (let i = I0; i <= I1; i++) for (const sd of [-1, 1]) for (let z = WZ0 + 60; z < ZP0 - 30; z += 22) if (nearZ(z) > SW + 20 && rnd() < .55) park.push([i * AX + sd * 42, z, 0]);
  for (let j = J0; j <= J1; j++) for (const sd of [-1, 1]) for (let x = -WX + 60; x < WX - 60; x += 22) if (nearX(x) > AW + 20 && rnd() < .55) park.push([x, j * SZ + sd * 22, 1]);
  shuffle(park);
  const pkBody = [], pkCab = [];
  for (const [x, z, rot] of park) { pkBody.push(...M(x, 1, z, 6, 3, 15, rot)); pkCab.push(...M(x, 4, z, 5.4, 2.4, 8, rot)); pkC.push(...pick(palette)); }
  const parkedBody = mesh(unit(), carMat, pkBody, pkC, false);
  const parkedCab = mesh(unit(), carCab.material, pkCab, null, false);

  // ---------- управление ----------
  let movingN = 500, phase = 0, tmr = 0;
  const lights = tlHeads.instanceColor;
  function setLights() { for (let k = 0; k < tlL.length; k++) lights.setXYZ(k, tlL[k].axis === phase ? 0 : 1, tlL[k].axis === phase ? 1 : 0, 0); lights.needsUpdate = true; }
  setLights();
  const api = {
    group, buildings, bounds: { x0: -WX, x1: WX, z0: WZ0, z1: WZ1 }, landmarks: buildings.filter(b => b.landmark),
    update(dt) {
      dt = Math.min(dt, .05);
      for (let k = 0; k < movingN; k++) placeCar(k, dt);
      if (movingN) { carBody.instanceMatrix.needsUpdate = true; carCab.instanceMatrix.needsUpdate = true; }
      if ((tmr += dt) > 12) { tmr = 0; phase ^= 1; setLights(); }
    },
    setDetail(q) {
      movingN = Math.min(NCAR, [0, 80, 250, 500, 900, 1600][q]);
      carBody.count = carCab.count = movingN;                      // стоящие в потоке не рисуем: плотность задаёт movingN
      parkedBody.count = parkedCab.count = Math.min(park.length, [0, 250, 700, 1200, 1800, 2600][q]);
      lampPoles.count = lampHeads.count = Math.min(lampL.length, [0, 300, 800, 1400, 2000, 2700][q]);
      canopy.count = trunks.count = Math.min(treeL.length, [150, 400, 800, 1300, 1800, 2400][q]);
    },
    buildingAt(x, z) { return buildings.find(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2) || null; },
    removeBuilding(id) {                                              // база для разрушения: прячем все объёмы здания
      const b = buildings[id]; if (!b || b.gone) return false;
      for (const k of b.inst) bMesh.instanceMatrix.array.fill(0, k * 16, k * 16 + 16);
      bMesh.instanceMatrix.needsUpdate = true; b.gone = true; return true;
    }
  };
  api.setDetail(opts.q ?? 3);
  return api;
}
