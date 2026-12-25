import * as THREE from 'three';
import { ALLEY_HALF, type MapDef } from './maps';
import { tr } from './i18n';

// The look of each map: floor, ring or cage, walls, lights, crowd, city.
// Everything is primitives and canvas textures, cheap enough for a phone.
// Walls are drawn one-sided facing inward, so the orbiting camera sees
// through them from outside.

export interface Arena {
  group: THREE.Group;
  background: number;
  fog: [number, number, number];
  /** Brightness of the main light and the sky light. */
  sun: number;
  hemi: number;
  /** Crates look: wood, metal bins, roof units. */
  crate: THREE.Material;
  /** Called every frame: crowd and blinking lights. `excite` 0..1 jumps on big blows. */
  update(t: number, excite: number): void;
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
  }
  return tex;
}

function noise(g: CanvasRenderingContext2D, w: number, h: number, n: number, color: string, size = 2): void {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) g.fillRect(Math.random() * w, Math.random() * h, size, size);
}

const std = (color: number, rough = 0.8, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

function mesh(g: THREE.BufferGeometry, m: THREE.Material, shadow = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.receiveShadow = shadow;
  o.castShadow = shadow;
  return o;
}


/** A sky dome: a vertical gradient, with extras drawn on it (stars, glow, silhouettes). */
function skyDome(stops: [number, string][], draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void, r = 95): THREE.Mesh {
  const tex = canvas(1024, 512, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 512);
    for (const [k, c] of stops) gr.addColorStop(k, c);
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 512);
    draw?.(g, 1024, 512);
  });
  tex.wrapS = THREE.RepeatWrapping;
  // Seen from inside: flip so text reads the right way.
  tex.repeat.x = -1;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;
  return dome;
}

/** Stars scattered over the upper half of a dome texture. */
function stars(g: CanvasRenderingContext2D, w: number, h: number, n: number, top = 0.55): void {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 0.8 + 0.2;
    g.fillStyle = `rgba(220,230,255,${a})`;
    const s = Math.random() < 0.08 ? 2 : 1;
    g.fillRect(Math.random() * w, Math.random() * h * top, s, s);
  }
}

/** A soft beam of light from a lamp: an additive cone that fades toward the floor. */
function beam(group: THREE.Group, from: THREE.Vector3, to: THREE.Vector3, radius: number, color: number, strength = 0.18): THREE.Mesh {
  const len = from.distanceTo(to);
  const fade = canvas(4, 256, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 256);
  });
  const geo = new THREE.CylinderGeometry(0.15, radius, len, 24, 1, true);
  geo.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color, alphaMap: fade, transparent: true, opacity: strength, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false,
  }));
  m.position.copy(from);
  m.lookAt(to);
  m.rotateX(-Math.PI / 2);
  group.add(m);
  return m;
}

/** A glowing sign: text drawn with a neon halo onto a plane. */
function neonSign(text: string, color: string, w: number, h: number, font = '900 110px "Russo One", Arial Black, sans-serif'): THREE.Mesh {
  const tex = canvas(512, Math.round(512 * h / w), (g) => {
    const H = g.canvas.height;
    g.fillStyle = '#05060a';
    g.fillRect(0, 0, 512, H);
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.shadowColor = color;
    g.shadowBlur = 24;
    g.strokeRect(10, 10, 492, H - 20);
    g.fillStyle = '#fff';
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(tr(text), 256, H / 2 + 4);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.globalAlpha = 0.55;
    g.fillRect(0, 0, 512, H);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.5, roughness: 0.5 }));
}

/** Falling streaks (rain) or slow drifting flakes (petals, ash) in a box round the fight. */
function fallers(group: THREE.Group, n: number, half: number, height: number, kind: 'rain' | 'petal', color: number): (t: number) => void {
  const pos = new Float32Array(n * 6);
  const seed = Array.from({ length: n }, () => Math.random());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const obj = kind === 'rain'
    ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }))
    : new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.035, transparent: true, opacity: 0.9, depthWrite: false }));
  obj.frustumCulled = false;
  group.add(obj);
  const xs = seed.map(() => (Math.random() * 2 - 1) * half);
  const zs = seed.map(() => (Math.random() * 2 - 1) * half);
  return (t) => {
    for (let i = 0; i < n; i++) {
      const sp = kind === 'rain' ? 9 + seed[i] * 3 : 0.5 + seed[i] * 0.4;
      const y = height - ((t * sp + seed[i] * height) % height);
      const sway = kind === 'rain' ? 0 : Math.sin(t * 1.3 + seed[i] * 20) * 0.6;
      const x = xs[i] + sway + (kind === 'rain' ? -0.04 * y : 0);
      const z = zs[i] + (kind === 'rain' ? 0 : Math.cos(t * 0.9 + seed[i] * 13) * 0.4);
      pos.set([x, y, z, x + (kind === 'rain' ? 0.05 : 0), y + (kind === 'rain' ? 0.35 : 0), z], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
  };
}

/** Camera flashes in the crowd: tiny white bursts, more when something big lands. */
function flashes(group: THREE.Group, inner: number, outer: number, y0: number, y1: number): (t: number, excite: number) => void {
  const n = 14;
  const mats: THREE.MeshBasicMaterial[] = [];
  const ms: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), m);
    o.scale.setScalar(1.5);
    group.add(o);
    mats.push(m);
    ms.push(o);
  }
  const life = new Float32Array(n);
  let last = 0;
  return (t, excite) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    for (let i = 0; i < n; i++) {
      life[i] -= dt * 6;
      if (life[i] <= 0 && Math.random() < dt * (0.25 + 4 * excite)) {
        life[i] = 1;
        const a = Math.random() * Math.PI * 2;
        const r = inner + Math.random() * (outer - inner);
        ms[i].position.set(Math.sin(a) * r, y0 + Math.random() * (y1 - y0), Math.cos(a) * r);
      }
      mats[i].opacity = Math.max(0, life[i]);
    }
  };
}

/**
 * A crowd round the fight: people with shoulders, heads, hair and arms, dark against the
 * lights, some holding up phones. They bounce and throw their arms up when something big lands.
 */
function crowd(group: THREE.Group, inner: number, rows: number, baseY: number, shape: 'square' | 'circle'): (t: number, excite: number) => void {
  const per = 34;
  const n = Math.round(rows * per * (shape === 'square' ? 1.2 : 1));
  // Torso: wide at the shoulders, narrow at the waist.
  const torso = new THREE.CylinderGeometry(0.24, 0.16, 0.62, 8, 1);
  torso.scale(1, 1, 0.6);
  torso.translate(0, 0.62, 0);
  const legs = new THREE.CylinderGeometry(0.15, 0.12, 0.35, 6);
  legs.scale(1, 1, 0.7);
  legs.translate(0, 0.15, 0);
  const merged = mergeInto([torso, legs]);
  const bodies = new THREE.InstancedMesh(merged, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
  const hair = new THREE.InstancedMesh(new THREE.SphereGeometry(0.125, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ roughness: 1 }), n);
  const arm = new THREE.CylinderGeometry(0.05, 0.045, 0.5, 5);
  arm.translate(0, -0.25, 0);
  const arms = new THREE.InstancedMesh(arm, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n * 2);
  const phones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.12, 0.01), new THREE.MeshBasicMaterial({ color: 0xd8ecff }), n);
  for (const o of [bodies, heads, hair, arms, phones]) o.castShadow = false;
  const places: { x: number; y: number; z: number; ph: number; fan: number; yaw: number; phone: boolean; s: number }[] = [];
  const col = new THREE.Color();
  const shirts = [0x1a1a22, 0x2a1f1a, 0x1c2433, 0x3a1a1f, 0x24301f, 0x2f2f35, 0x40324a, 0x5a2a20, 0x203a40];
  const skins = [0xd8a888, 0xb07a58, 0x7a4a32, 0xe8c0a0, 0x9a6a48];
  const hairs = [0x15100c, 0x2a1c12, 0x4a3018, 0x8a7050, 0x0c0c0e];
  for (let i = 0; i < n; i++) {
    const row = i % rows;
    const k = Math.floor(i / rows) / (n / rows);
    const a = k * Math.PI * 2 + row * 0.13 + (Math.random() - 0.5) * 0.03;
    const r = inner + row * 1.1 + (Math.random() - 0.5) * 0.25;
    let x = Math.sin(a) * r;
    let z = Math.cos(a) * r;
    if (shape === 'square') {
      const q = Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)));
      x /= q;
      z /= q;
    }
    const y = baseY + row * 0.55;
    places.push({ x, y, z, ph: Math.random() * 6.28, fan: 0.4 + Math.random() * 0.8, yaw: Math.atan2(-x, -z) + (Math.random() - 0.5) * 0.5, phone: Math.random() < 0.08, s: 0.9 + Math.random() * 0.2 });
    col.setHex(shirts[(Math.random() * shirts.length) | 0]).multiplyScalar(0.8 + Math.random() * 0.5);
    bodies.setColorAt(i, col);
    arms.setColorAt(i * 2, col);
    arms.setColorAt(i * 2 + 1, col);
    col.setHex(skins[(Math.random() * skins.length) | 0]);
    heads.setColorAt(i, col);
    col.setHex(hairs[(Math.random() * hairs.length) | 0]);
    hair.setColorAt(i, col);
  }
  group.add(bodies, heads, hair, arms, phones);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const off = new THREE.Vector3();
  let level = 0;
  return (t, excite) => {
    level += (excite - level) * 0.08;
    for (let i = 0; i < n; i++) {
      const p = places[i];
      const hype = level * p.fan;
      const jump = Math.max(0, Math.sin(t * (2 + 6 * hype) + p.ph)) * (0.03 + 0.35 * hype);
      sc.setScalar(p.s);
      q.setFromEuler(e.set(0, p.yaw, 0));
      m.compose(v.set(p.x, p.y + jump, p.z), q, sc);
      bodies.setMatrixAt(i, m);
      m.compose(v.set(p.x, p.y + jump + 1.06 * p.s, p.z), q, sc);
      heads.setMatrixAt(i, m);
      hair.setMatrixAt(i, m);
      // Arms: down by the sides, thrown up when the crowd goes wild (some always, phone up).
      const up = Math.min(1, hype * 1.6 * (0.5 + 0.5 * Math.sin(t * 3 + p.ph)) + (p.phone ? 0.85 : 0));
      for (const sd of [-1, 1]) {
        const lift = sd > 0 || !p.phone ? up : Math.min(up, 0.1);
        q.setFromEuler(e.set(0, p.yaw, sd * (0.15 + 2.7 * lift), 'YXZ'));
        off.set(sd * 0.25 * p.s, 0.9 * p.s, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw);
        m.compose(v.set(p.x + off.x, p.y + jump + off.y, p.z + off.z), q, sc);
        arms.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), m);
        if (sd > 0) {
          if (p.phone) {
            off.set(0.32 * p.s, 1.45 * p.s, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw);
            q.setFromEuler(e.set(0, p.yaw + Math.PI, 0));
            m.compose(v.set(p.x + off.x, p.y + jump + off.y, p.z + off.z), q, sc);
          } else m.makeScale(0, 0, 0);
          phones.setMatrixAt(i, m);
        }
      }
    }
    for (const o of [bodies, heads, hair, arms, phones]) o.instanceMatrix.needsUpdate = true;
  };
}

/** Joins plain geometries (same attributes) into one. */
function mergeInto(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const g of parts) {
    const gi = g.index ? g : g.toNonIndexed();
    const pa = gi.getAttribute('position');
    const na = gi.getAttribute('normal');
    for (let i = 0; i < pa.count; i++) {
      pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
      nor.push(na.getX(i), na.getY(i), na.getZ(i));
    }
    if (gi.index) for (let i = 0; i < gi.index.count; i++) idx.push(gi.index.getX(i) + base);
    else for (let i = 0; i < pa.count; i++) idx.push(i + base);
    base += pa.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

function ring(map: MapDef): Arena {
  const group = new THREE.Group();
  const S = map.size;
  const top = canvas(1024, 1024, (g) => {
    g.fillStyle = '#34406a';
    g.fillRect(0, 0, 1024, 1024);
    noise(g, 1024, 1024, 9000, 'rgba(0,0,0,0.04)', 3);
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 6;
    g.strokeRect(40, 40, 944, 944);
    g.fillStyle = 'rgba(242,193,78,0.35)';
    g.font = '900 130px "Russo One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(tr('АРЕНА'), 512, 512);
    // Corner colours.
    g.fillStyle = 'rgba(240,83,62,0.5)';
    g.beginPath();
    g.moveTo(0, 1024);
    g.lineTo(180, 1024);
    g.lineTo(0, 844);
    g.fill();
    g.fillStyle = 'rgba(63,167,255,0.5)';
    g.beginPath();
    g.moveTo(1024, 0);
    g.lineTo(844, 0);
    g.lineTo(1024, 180);
    g.fill();
  });
  const W = S * 2 + 0.6;
  const apron = canvas(1024, 128, (g) => {
    g.fillStyle = '#121a33';
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = '#f2c14e';
    g.font = '700 64px "Russo One", Arial Black, sans-serif';
    g.textBaseline = 'middle';
    for (let x = 30; x < 1024; x += 360) g.fillText(tr('ARENA FIGHT'), x, 66);
  });
  const sides = std(0xffffff, 0.7, 0, { map: apron });
  const platform = new THREE.Mesh(new THREE.BoxGeometry(W, 1.1, W), [sides, sides, std(0xffffff, 0.85, 0, { map: top }), sides, sides, sides]);
  platform.position.y = -0.55;
  platform.receiveShadow = true;
  group.add(platform);
  const floor = mesh(new THREE.CircleGeometry(30, 64), std(0x111318, 0.95), false);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.1;
  floor.receiveShadow = true;
  group.add(floor);
  // Posts with corner pads, three ropes a side.
  const corners: [number, number, number][] = [[S, S, 0x3fa7ff], [-S, -S, 0xf0533e], [S, -S, 0xeeeeee], [-S, S, 0xeeeeee]];
  for (const [x, z, c] of corners) {
    const post = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.55, 10), std(0x22252c, 0.4, 0.6));
    post.position.set(x, 0.77, z);
    const pad = mesh(new THREE.BoxGeometry(0.2, 1.0, 0.2), std(c, 0.5));
    pad.position.set(x * 0.985, 0.85, z * 0.985);
    group.add(post, pad);
  }
  const ropeCol = [0xd23b3b, 0xf2f2f2, 0x3b6fd2];
  [0.5, 0.9, 1.3].forEach((y, i) => {
    const m = std(ropeCol[i], 0.4);
    for (const sgn of [-1, 1]) {
      const a = mesh(new THREE.CylinderGeometry(0.025, 0.025, S * 2, 8), m);
      a.rotation.z = Math.PI / 2;
      a.position.set(0, y, sgn * S);
      const b = mesh(new THREE.CylinderGeometry(0.025, 0.025, S * 2, 8), m);
      b.rotation.x = Math.PI / 2;
      b.position.set(sgn * S, y, 0);
      group.add(a, b);
    }
  });
  // Lighting rig over the ring.
  const rig = mesh(new THREE.BoxGeometry(W + 1, 0.25, W + 1), std(0x15171c, 0.6, 0.5), false);
  rig.position.y = 7.5;
  group.add(rig);
  const lampMat = std(0xffffff, 0.3, 0, { emissive: 0xfff3d6, emissiveIntensity: 2 });
  for (const x of [-S * 0.6, S * 0.6]) for (const z of [-S * 0.6, S * 0.6]) {
    const lamp = mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), lampMat, false);
    lamp.position.set(x, 7.35, z);
    group.add(lamp);
  }
  const spot = new THREE.SpotLight(0xfff1dc, 60, 20, Math.PI / 5, 0.5, 1.4);
  spot.position.set(0, 7.2, 0);
  spot.target.position.set(0, 0, 0);
  group.add(spot, spot.target);
  // Beams from the rig down onto the canvas, through the smoke of the hall.
  for (const x of [-S * 0.6, S * 0.6]) for (const z of [-S * 0.6, S * 0.6]) {
    beam(group, new THREE.Vector3(x, 7.3, z), new THREE.Vector3(x * 0.4, 0, z * 0.4), 1.4, 0xfff0d0, 0.05);
  }
  // Coloured sweeping lights over the crowd.
  const sweeps = [0xff3f8e, 0x3fb6ff, 0xffc23f, 0x9a5bff].map((c, i) => {
    const b = beam(group, new THREE.Vector3(Math.sin(i * 1.57) * (S + 10), 11, Math.cos(i * 1.57) * (S + 10)), new THREE.Vector3(0, 0, 0), 1.6, c, 0.06);
    return { b, i };
  });
  // The hall: a dark dome, haze toward the floor, banners with the event's name.
  group.add(skyDome([[0, '#020205'], [0.55, '#0b0a18'], [0.75, '#1a1030'], [1, '#05040a']], (g, w, h) => {
    for (let i = 0; i < 6; i++) {
      const x = (i / 6) * w;
      g.fillStyle = i % 2 ? '#7a1028' : '#10306a';
      g.fillRect(x + 30, h * 0.38, 110, 70);
      g.fillStyle = '#f2c14e';
      g.font = '700 22px Arial Black, sans-serif';
      g.fillText(tr('НОЧЬ БОЁВ'), x + 36, h * 0.38 + 42);
    }
  }, 40));
  // A big screen box hanging over the ring, a press row at ringside.
  const screen = canvas(512, 256, (g) => {
    g.fillStyle = '#05070c';
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#d83a3a';
    g.fillRect(16, 40, 230, 120);
    g.fillStyle = '#3a6ad8';
    g.fillRect(266, 40, 230, 120);
    g.fillStyle = '#fff';
    g.font = '900 64px "Russo One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.fillText(tr('VS'), 256, 125);
    g.fillStyle = '#f2c14e';
    g.font = '700 34px Arial Black, sans-serif';
    g.fillText(tr('РАУНД 1'), 256, 215);
  });
  const scrM = new THREE.MeshStandardMaterial({ map: screen, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 1.1 });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(3, 1.5, 3), [scrM, scrM, std(0x0b0c10), std(0x0b0c10), scrM, scrM]);
  cube.position.y = 9.6;
  group.add(cube);
  const deskM = std(0x14161c, 0.6, 0.3);
  for (const sgn of [-1, 1]) {
    const desk = mesh(new THREE.BoxGeometry(S * 1.6, 0.75, 0.6), deskM);
    desk.position.set(0, -0.72, sgn * (S + 1.6));
    group.add(desk);
    for (let k = -2; k <= 2; k++) {
      const lap = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.22), new THREE.MeshBasicMaterial({ color: 0x9fd0ff }));
      lap.position.set(k * S * 0.3, -0.22, sgn * (S + 1.45));
      lap.rotation.y = sgn > 0 ? Math.PI : 0;
      lap.rotation.x = sgn * 0.25;
      group.add(lap);
    }
  }
  const bounce = crowd(group, S + 3.2, 5, -1.1, 'square');
  const flash = flashes(group, S + 3.5, S + 8, -0.2, 2.6);
  return {
    group, background: 0x07080c, fog: [0x07080c, 14, 34], sun: 1.2, hemi: 0.45,
    crate: std(0x8b6a45, 0.85),
    update: (t, e) => {
      bounce(t, e);
      flash(t, e);
      for (const { b, i } of sweeps) {
        const a = t * 0.35 + i * 1.57;
        b.lookAt(Math.sin(a) * (S + 6), -1, Math.cos(a * 1.3) * (S + 6));
        b.rotateX(-Math.PI / 2);
      }
    },
  };
}

function cage(map: MapDef): Arena {
  const group = new THREE.Group();
  const S = map.size;
  const mat = canvas(1024, 1024, (g) => {
    g.fillStyle = '#2a2c33';
    g.fillRect(0, 0, 1024, 1024);
    noise(g, 1024, 1024, 8000, 'rgba(255,255,255,0.03)', 3);
    g.translate(512, 512);
    g.strokeStyle = 'rgba(220,40,40,0.7)';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(0, 0, 180, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.font = '900 120px "Russo One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(tr('MMA'), 0, 0);
  });
  const oct = mesh(new THREE.CircleGeometry(S + 0.3, 8), std(0xffffff, 0.85, 0, { map: mat }), false);
  oct.rotation.x = -Math.PI / 2;
  oct.rotation.z = Math.PI / 8;
  oct.position.y = 0.002;
  oct.receiveShadow = true;
  const ground = mesh(new THREE.CircleGeometry(30, 48), std(0x101216, 0.95), false);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground, oct);
  // Chain-link fence panels, black posts with pads, a rail on top.
  const link = canvas(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(30,32,36,0.95)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(128, 128);
    g.moveTo(128, 0);
    g.lineTo(0, 128);
    g.stroke();
  }, [8, 6]);
  const fenceMat = new THREE.MeshStandardMaterial({ map: link, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
  const apo = S * Math.cos(Math.PI / 8);
  const len = 2 * S * Math.sin(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.9), fenceMat);
    panel.position.set(Math.sin(a) * apo, 0.95, Math.cos(a) * apo);
    panel.rotation.y = a;
    const rail = mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), std(0x18191d, 0.5, 0.3));
    rail.rotation.z = Math.PI / 2;
    rail.position.set(Math.sin(a) * apo, 1.92, Math.cos(a) * apo);
    rail.rotation.y = a;
    const pa = a + Math.PI / 8;
    const post = mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.95, 10), std(0x111111, 0.5));
    post.position.set(Math.sin(pa) * S, 0.97, Math.cos(pa) * S);
    group.add(panel, rail, post);
  }
  const spot = new THREE.SpotLight(0xf6f3ff, 55, 20, Math.PI / 4.5, 0.5, 1.4);
  spot.position.set(0, 7.5, 0);
  group.add(spot, spot.target);
  // A cold white ring of lamps over the cage, beams through the haze.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    beam(group, new THREE.Vector3(Math.sin(a) * S * 0.7, 8, Math.cos(a) * S * 0.7), new THREE.Vector3(Math.sin(a) * S * 0.3, 0, Math.cos(a) * S * 0.3), 1.2, 0xdfe8ff, 0.04);
  }
  const ringLamp = mesh(new THREE.TorusGeometry(S * 0.7, 0.08, 6, 48), std(0xffffff, 0.3, 0, { emissive: 0xe8f0ff, emissiveIntensity: 2 }), false);
  ringLamp.rotation.x = Math.PI / 2;
  ringLamp.position.y = 8;
  group.add(ringLamp);
  group.add(skyDome([[0, '#010103'], [0.6, '#070b14'], [0.78, '#12203a'], [1, '#030407']], (g, w, h) => {
    // Big screens round the hall.
    for (let i = 0; i < 4; i++) {
      const x = (i / 4) * w + 60;
      g.fillStyle = '#0b1830';
      g.fillRect(x, h * 0.36, 150, 80);
      g.fillStyle = '#d33';
      g.fillRect(x + 6, h * 0.36 + 6, 66, 68);
      g.fillStyle = '#36f';
      g.fillRect(x + 78, h * 0.36 + 6, 66, 68);
    }
  }, 42));
  const bounce = crowd(group, S + 3.5, 6, 0, 'circle');
  const flash = flashes(group, S + 3.8, S + 9, 0.6, 4);
  return {
    group, background: 0x050608, fog: [0x050608, 14, 34], sun: 1.1, hemi: 0.4,
    crate: std(0x8b6a45, 0.85),
    update: (t, e) => {
      bounce(t, e);
      flash(t, e);
    },
  };
}

function alley(map: MapDef): Arena {
  const group = new THREE.Group();
  const L = map.size + 5;
  const asphalt = canvas(512, 1024, (g) => {
    g.fillStyle = '#1c1e22';
    g.fillRect(0, 0, 512, 1024);
    noise(g, 512, 1024, 20000, 'rgba(255,255,255,0.035)', 2);
    noise(g, 512, 1024, 6000, 'rgba(0,0,0,0.25)', 3);
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      let x = Math.random() * 512;
      let y = Math.random() * 1024;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo((x += (Math.random() - 0.5) * 80), (y += Math.random() * 60));
      g.stroke();
    }
  }, [1, 2]);
  const floor = mesh(new THREE.PlaneGeometry(ALLEY_HALF * 2 + 1.2, L * 2), std(0xffffff, 0.35, 0.25, { map: asphalt }), false);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  // Wet puddles catch the neon.
  for (const [x, z, r] of [[0.8, 1.5, 0.9], [-1.2, -2.5, 1.2], [1.4, -5, 0.7], [-0.6, 5.2, 1]] as const) {
    const p = mesh(new THREE.CircleGeometry(r, 24), std(0x0b0d12, 0.05, 0.6), false);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.004, z);
    p.scale.set(1, 0.6, 1);
    p.receiveShadow = true;
    group.add(p);
  }
  // Brick walls with lit windows, drawn facing inward.
  const brick = canvas(512, 512, (g) => {
    g.fillStyle = '#3a2220';
    g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 32) {
      for (let x = (y / 32) % 2 ? -32 : 0; x < 512; x += 64) {
        g.fillStyle = `hsl(${8 + Math.random() * 10}, ${35 + Math.random() * 15}%, ${18 + Math.random() * 10}%)`;
        g.fillRect(x + 2, y + 2, 60, 28);
      }
    }
    noise(g, 512, 512, 3000, 'rgba(0,0,0,0.3)', 4);
    // Damp streaks running down from the top.
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * 512;
      const gr = g.createLinearGradient(0, 0, 0, 512);
      gr.addColorStop(0, 'rgba(0,0,0,0.35)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x, 0, 6 + Math.random() * 18, 200 + Math.random() * 300);
    }
  }, [L / 2, 2]);
  const wallMat = std(0xffffff, 0.95, 0, { map: brick, side: THREE.FrontSide });
  for (const sgn of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(L * 2, 8), wallMat);
    w.position.set(sgn * (ALLEY_HALF + 0.3), 4, 0);
    w.rotation.y = -sgn * Math.PI / 2;
    w.receiveShadow = true;
    group.add(w);
    for (let i = 0; i < 7; i++) {
      const lit = Math.random() < 0.5;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), std(lit ? 0xffd38a : 0x0e1118, 0.4, 0, lit ? { emissive: 0xffb860, emissiveIntensity: 1.2 } : {}));
      win.position.set(sgn * (ALLEY_HALF + 0.29), 3.5 + (i % 2) * 2.2, -L + 2 + i * (L * 2 - 4) / 7);
      win.rotation.y = -sgn * Math.PI / 2;
      group.add(win);
    }
  }
  // Graffiti tags along both walls, low where a hand reaches.
  const tags: [string, string, string][] = [['КУВАЛДА', '#ff4fa0', '#ffe04a'], ['ДРАКА', '#3fe0ff', '#1a1a1a'], ['ZONE', '#9dff4a', '#2a1a40'], ['БОЙ!', '#ffb02a', '#3a1010'], ['2077', '#c070ff', '#101010'], ['ULICA', '#ff5a3a', '#f0f0f0']];
  tags.forEach(([txt, fill, line], i) => {
    const tex = canvas(512, 192, (g) => {
      g.clearRect(0, 0, 512, 192);
      g.font = 'italic 900 112px "Russo One", Arial Black, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.save();
      g.translate(256, 96);
      g.rotate(-0.08 + Math.random() * 0.1);
      g.lineWidth = 18;
      g.strokeStyle = line;
      g.strokeText(tr(txt), 0, 0);
      g.fillStyle = fill;
      g.fillText(tr(txt), 0, 0);
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.strokeText(tr(txt), -3, -4);
      g.restore();
      // Drips.
      g.fillStyle = fill;
      for (let k = 0; k < 9; k++) g.fillRect(70 + Math.random() * 370, 120 + Math.random() * 20, 4, 20 + Math.random() * 50);
    });
    const side = i % 2 ? 1 : -1;
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.98), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false }));
    tag.position.set(side * (ALLEY_HALF + 0.28), 1.1 + (i % 3) * 0.25, -L + 3 + i * ((L * 2 - 6) / tags.length));
    tag.rotation.y = -side * Math.PI / 2;
    group.add(tag);
  });
  // Pipes down the walls, a dumpster, bin bags.
  const pipeM = std(0x3a3e44, 0.45, 0.7);
  for (const [sgn, z] of [[-1, -6], [1, -2.5], [-1, 2.5], [1, 6.5]] as const) {
    const pipe = mesh(new THREE.CylinderGeometry(0.06, 0.06, 8, 8), pipeM, false);
    pipe.position.set(sgn * (ALLEY_HALF + 0.18), 4, z);
    group.add(pipe);
  }
  const dumpster = mesh(new THREE.BoxGeometry(0.9, 1.1, 1.8), std(0x1f4a2e, 0.6, 0.4));
  dumpster.position.set(-ALLEY_HALF + 0.35, 0.55, -6.5);
  const lid = mesh(new THREE.BoxGeometry(0.95, 0.06, 1.85), std(0x163822, 0.6, 0.4));
  lid.position.set(-ALLEY_HALF + 0.42, 1.13, -6.5);
  lid.rotation.z = -0.25;
  group.add(dumpster, lid);
  const bagM = std(0x0e0f12, 0.25, 0.1);
  for (const [x, z, r] of [[-ALLEY_HALF + 0.3, -5.2, 0.32], [-ALLEY_HALF + 0.55, -5.0, 0.26], [ALLEY_HALF - 0.35, 3.8, 0.3]] as const) {
    const bag = mesh(new THREE.SphereGeometry(r, 10, 8), bagM);
    bag.scale.y = 0.8;
    bag.position.set(x, r * 0.75, z);
    group.add(bag);
  }
  // String lights sagging across the alley.
  const bulbs: THREE.Mesh[] = [];
  const bulbCols = [0xffd27a, 0xff7ab0, 0x7ae0ff];
  for (const z of [-4, 0.5, 5]) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const u = k / 12;
      pts.push(new THREE.Vector3(-ALLEY_HALF - 0.2 + u * (ALLEY_HALF * 2 + 0.4), 5 - Math.sin(u * Math.PI) * 0.7, z + Math.sin(u * 7) * 0.1));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x111111 })));
    for (let k = 1; k < 12; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: bulbCols[k % 3] }));
      b.position.copy(pts[k]).y -= 0.06;
      group.add(b);
      bulbs.push(b);
    }
  }
  // Steam from a grate.
  const steamTex = canvas(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });
  const steam: THREE.Sprite[] = [];
  for (let k = 0; k < 6; k++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, color: 0xb0b8d0, transparent: true, opacity: 0.25, depthWrite: false }));
    group.add(sp);
    steam.push(sp);
  }
  const grate = mesh(new THREE.PlaneGeometry(0.7, 0.5), std(0x111215, 0.5, 0.8), false);
  grate.rotation.x = -Math.PI / 2;
  grate.position.set(1.3, 0.005, -3.4);
  group.add(grate);

  // Neon sign and a street lamp.
  const neonTex = canvas(512, 160, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 512, 160);
    g.shadowColor = '#ff3fa8';
    g.shadowBlur = 30;
    g.fillStyle = '#ff7fc8';
    g.font = '900 110px "Russo One", Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(tr('БАР 24'), 256, 84);
  });
  const neonMat = new THREE.MeshStandardMaterial({ map: neonTex, emissive: 0xffffff, emissiveMap: neonTex, emissiveIntensity: 1.6, roughness: 0.5 });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75), neonMat);
  neon.position.set(ALLEY_HALF + 0.25, 3.3, -1.5);
  neon.rotation.y = -Math.PI / 2;
  const neonLight = new THREE.PointLight(0xff4fb0, 14, 9, 1.6);
  neonLight.position.set(ALLEY_HALF - 0.6, 3, -1.5);
  group.add(neon, neonLight);
  const pole = mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.5, 8), std(0x2a2c30, 0.5, 0.6));
  pole.position.set(-ALLEY_HALF + 0.3, 2.25, 3.5);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), std(0xfff0c8, 0.3, 0, { emissive: 0xffd99a, emissiveIntensity: 3 }));
  bulb.position.set(-ALLEY_HALF + 0.75, 4.4, 3.5);
  const lamp = new THREE.PointLight(0xffd59a, 22, 12, 1.5);
  lamp.position.copy(bulb.position).y -= 0.2;
  group.add(pole, bulb, lamp);
  // More signs down the alley: a cyan noodle bar, a red hotel, a green pharmacy cross.
  const signs: [string, string, number, number, number, number][] = [
    ['ЛАПША', '#3ff0ff', -1, 3.6, 4.5, 0x3ff0ff],
    ['ОТЕЛЬ', '#ff3a3a', 1, 4.6, 6.5, 0xff3a3a],
    ['24/7', '#7dff5a', -1, 2.9, -5, 0x7dff5a],
    ['КЛУБ', '#b66bff', 1, 3.1, -7.5, 0xb66bff],
  ];
  const signLights: THREE.PointLight[] = [];
  for (const [txt, css, side, y, z, c] of signs) {
    const sg = neonSign(txt, css, 1.8, 0.6);
    sg.position.set(side * (ALLEY_HALF + 0.25), y, z);
    sg.rotation.y = -side * Math.PI / 2;
    const l = new THREE.PointLight(c, 8, 7, 1.7);
    l.position.set(side * (ALLEY_HALF - 0.5), y, z);
    group.add(sg, l);
    signLights.push(l);
  }
  // A fire in an oil drum: warm light that breathes.
  const drum = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.85, 14), std(0x3a2a1e, 0.7, 0.5));
  drum.position.set(ALLEY_HALF - 0.5, 0.43, 5.5);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85 }));
  flame.position.set(ALLEY_HALF - 0.5, 1.15, 5.5);
  const fireLight = new THREE.PointLight(0xff7a2a, 10, 8, 1.6);
  fireLight.position.set(ALLEY_HALF - 0.5, 1.4, 5.5);
  group.add(drum, flame, fireLight);
  // Fire escapes: dark iron landings high on the walls.
  const iron = std(0x15161a, 0.6, 0.6);
  for (const [sgn, z] of [[-1, -3], [1, 1.5], [-1, 7]] as const) {
    for (const y of [3.2, 5.6]) {
      const land = mesh(new THREE.BoxGeometry(0.9, 0.06, 2.2), iron, false);
      land.position.set(sgn * (ALLEY_HALF - 0.15), y, z);
      const rail = mesh(new THREE.BoxGeometry(0.04, 0.8, 2.2), iron, false);
      rail.position.set(sgn * (ALLEY_HALF - 0.6), y + 0.4, z);
      group.add(land, rail);
    }
  }
  // A strip of night sky over the alley, city glow on the horizon.
  group.add(skyDome([[0, '#04040a'], [0.45, '#140c26'], [0.62, '#4a1840'], [0.72, '#140a18'], [1, '#040406']], (g, w, h) => stars(g, w, h, 160, 0.4)));
  const rain = fallers(group, 380, ALLEY_HALF + 0.2, 8, 'rain', 0xaac4ff);
  let flick = 0;
  return {
    group, background: 0x07080d, fog: [0x0a0814, 8, 26], sun: 0.35, hemi: 0.35,
    crate: std(0x2f4a33, 0.6, 0.5),
    update: (t) => {
      flick = Math.sin(t * 23) > 0.97 ? 0.3 : 1;
      neonMat.emissiveIntensity = 1.6 * flick;
      neonLight.intensity = 14 * flick;
      signLights[1].intensity = Math.sin(t * 17 + 1) > 0.96 ? 1 : 8;
      const f = 0.8 + 0.2 * Math.sin(t * 13) + 0.1 * Math.sin(t * 31);
      fireLight.intensity = 10 * f;
      flame.scale.set(1, f, 1);
      rain(t);
      steam.forEach((sp, k) => {
        const u = (t * 0.25 + k / steam.length) % 1;
        sp.position.set(1.3 + Math.sin(u * 5 + k) * 0.2, 0.1 + u * 3, -3.4);
        sp.scale.setScalar(0.6 + u * 2.2);
        sp.material.opacity = 0.28 * (1 - u) * Math.min(1, u * 5);
      });
      bulbs.forEach((b, k) => { b.visible = Math.sin(t * 0.7 + k * 1.7) > -0.95; });
    },
  };
}

function dojo(map: MapDef): Arena {
  const group = new THREE.Group();
  const S = map.size;
  const planks = canvas(512, 512, (g) => {
    for (let y = 0; y < 512; y += 64) {
      g.fillStyle = `hsl(28, ${40 + Math.random() * 10}%, ${30 + Math.random() * 8}%)`;
      g.fillRect(0, y, 512, 62);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(0, y + 62, 512, 2);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(60,30,10,0.12)';
        g.fillRect(Math.random() * 512, y + Math.random() * 60, 60 + Math.random() * 120, 1.5);
      }
    }
  }, [4, 4]);
  const floor = mesh(new THREE.PlaneGeometry(S * 2 + 0.4, S * 2 + 0.4), std(0xffffff, 0.55, 0, { map: planks }), false);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  // Tatami in the middle.
  const tatami = canvas(256, 512, (g) => {
    g.fillStyle = '#b9b98a';
    g.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 4) {
      g.fillStyle = `rgba(80,90,40,${0.06 + Math.random() * 0.06})`;
      g.fillRect(0, y, 256, 2);
    }
    g.fillStyle = '#20283a';
    g.fillRect(0, 0, 14, 512);
    g.fillRect(242, 0, 14, 512);
  });
  const tm = std(0xffffff, 0.9, 0, { map: tatami });
  const n = 4;
  const tw = (S * 1.5) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const t = mesh(new THREE.PlaneGeometry(tw * 0.98, S * 0.75 * 0.98), tm, false);
    t.rotation.x = -Math.PI / 2;
    t.position.set(-S * 0.75 + tw * (i + 0.5), 0.003, -S * 0.375 + j * S * 0.75);
    t.receiveShadow = true;
    group.add(t);
  }
  // Shoji walls facing inward, dark beams.
  const shoji = canvas(256, 256, (g) => {
    g.fillStyle = '#efe6cf';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#4a3020';
    g.lineWidth = 6;
    for (let x = 0; x <= 256; x += 64) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 256);
      g.stroke();
    }
    for (let y = 0; y <= 256; y += 85) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(256, y);
      g.stroke();
    }
  }, [S, 1]);
  const wallMat = std(0xffffff, 0.9, 0, { map: shoji, emissive: 0x3a2a14, emissiveIntensity: 0.25 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(S * 2 + 0.4, 2.6), wallMat);
    w.position.set(Math.sin(a) * (S + 0.2), 1.3, Math.cos(a) * (S + 0.2));
    w.rotation.y = a + Math.PI;
    group.add(w);
  }
  // A scroll on the far wall and paper lanterns.
  const scroll = canvas(160, 400, (g) => {
    g.fillStyle = '#f4ecd8';
    g.fillRect(0, 0, 160, 400);
    g.fillStyle = '#1a1010';
    g.font = '700 120px serif';
    g.textAlign = 'center';
    g.fillText(tr('武'), 80, 160);
    g.fillText(tr('道'), 80, 300);
  });
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.5), std(0xffffff, 0.9, 0, { map: scroll }));
  sc.position.set(0, 1.5, -S - 0.15);
  group.add(sc);
  const lantern = std(0xffe2b0, 0.6, 0, { emissive: 0xff9a40, emissiveIntensity: 1.4 });
  for (const [x, z] of [[-S * 0.6, -S * 0.6], [S * 0.6, S * 0.6], [S * 0.6, -S * 0.6], [-S * 0.6, S * 0.6]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), lantern);
    l.scale.y = 1.3;
    l.position.set(x, 2.4, z);
    const light = new THREE.PointLight(0xffb060, 6, 7, 1.6);
    light.position.copy(l.position);
    group.add(l, light);
  }
  // Dark pillars in the corners and beams overhead.
  const wood = std(0x3a2414, 0.7);
  for (const [x, z] of [[-S - 0.2, -S - 0.2], [S + 0.2, -S - 0.2], [-S - 0.2, S + 0.2], [S + 0.2, S + 0.2], [0, -S - 0.2], [0, S + 0.2], [-S - 0.2, 0], [S + 0.2, 0]]) {
    const pil = mesh(new THREE.BoxGeometry(0.28, 3.4, 0.28), wood);
    pil.position.set(x, 1.7, z);
    group.add(pil);
  }
  for (const sgn of [-1, 1]) {
    const bx = mesh(new THREE.BoxGeometry(S * 2 + 0.7, 0.25, 0.3), wood, false);
    bx.position.set(0, 3.4, sgn * (S + 0.2));
    const bz = mesh(new THREE.BoxGeometry(0.3, 0.25, S * 2 + 0.7), wood, false);
    bz.position.set(sgn * (S + 0.2), 3.4, 0);
    group.add(bx, bz);
  }
  // A weapon rack with bo staffs, a taiko drum, red banners.
  const rack = mesh(new THREE.BoxGeometry(1.4, 0.08, 0.15), wood);
  rack.position.set(S * 0.55, 1.6, -S);
  group.add(rack);
  for (let k = 0; k < 4; k++) {
    const bo = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.8, 6), std(0x9a6a3a, 0.6));
    bo.position.set(S * 0.55 - 0.5 + k * 0.33, 1.0, -S + 0.06);
    bo.rotation.z = 0.08;
    group.add(bo);
  }
  const drum = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 18), std(0x6a1e14, 0.5));
  drum.rotation.z = Math.PI / 2;
  drum.position.set(-S * 0.6, 0.6, -S + 0.4);
  const skin = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.62, 18), std(0xe8dcc0, 0.8));
  skin.rotation.z = Math.PI / 2;
  skin.position.copy(drum.position);
  skin.scale.set(1, 1, 1);
  const stand = mesh(new THREE.BoxGeometry(0.8, 0.3, 0.5), wood);
  stand.position.set(-S * 0.6, 0.15, -S + 0.4);
  group.add(skin, drum, stand);
  const banner = canvas(128, 512, (g) => {
    g.fillStyle = '#9a1a1a';
    g.fillRect(0, 0, 128, 512);
    g.fillStyle = '#f4e4c0';
    g.font = '700 90px serif';
    g.textAlign = 'center';
    g.fillText(tr('拳'), 64, 150);
    g.fillText(tr('心'), 64, 290);
    g.fillText(tr('力'), 64, 430);
  });
  for (const sgn of [-1, 1]) {
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.9), std(0xffffff, 0.9, 0, { map: banner, side: THREE.DoubleSide }));
    bn.position.set(sgn * (S + 0.05), 2.1, -S * 0.4);
    bn.rotation.y = -sgn * Math.PI / 2;
    group.add(bn);
  }
  // Evening outside: a sunset over mountains, cherry petals drifting in.
  group.add(skyDome([[0, '#1d1240'], [0.35, '#6a2a5a'], [0.55, '#e0704a'], [0.62, '#ffc070'], [0.7, '#3a2030'], [1, '#120a08']], (g, w, h) => {
    g.fillStyle = '#ffe6a8';
    g.beginPath();
    g.arc(w * 0.3, h * 0.6, 34, 0, Math.PI * 2);
    g.fill();
    for (const [c, base, amp] of [['#4a2a48', 0.6, 60], ['#2a1830', 0.66, 40]] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, h * base - Math.abs(Math.sin(x * 0.011) * amp + Math.sin(x * 0.031) * amp * 0.4));
      g.lineTo(w, h);
      g.fill();
    }
  }, 60));
  beam(group, new THREE.Vector3(-S - 2, 5, -S), new THREE.Vector3(S * 0.3, 0, S * 0.2), 1.8, 0xffb070, 0.1);
  const petals = fallers(group, 120, S + 1, 4, 'petal', 0xffb3cf);
  return {
    group, background: 0x1a120c, fog: [0x1a120c, 12, 30], sun: 0.9, hemi: 0.7,
    crate: std(0x8b6a45, 0.85),
    update: (t) => petals(t),
  };
}

function roof(map: MapDef): Arena {
  const group = new THREE.Group();
  const S = map.size;
  const tiles = canvas(512, 512, (g) => {
    g.fillStyle = '#4a4c50';
    g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, 12000, 'rgba(0,0,0,0.12)', 3);
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 512);
      g.moveTo(0, i);
      g.lineTo(512, i);
      g.stroke();
    }
  }, [S / 2, S / 2]);
  const floor = mesh(new THREE.BoxGeometry(S * 2 + 0.5, 0.4, S * 2 + 0.5), std(0xffffff, 0.9, 0, { map: tiles }), false);
  floor.position.y = -0.2;
  floor.receiveShadow = true;
  group.add(floor);
  const wall = mesh(new THREE.BoxGeometry(S * 2 + 0.5, 18, S * 2 + 0.5), std(0x26282e, 0.9), false);
  wall.position.y = -9.4;
  group.add(wall);
  const par = std(0x5c5e64, 0.85);
  for (const sgn of [-1, 1]) {
    const a = mesh(new THREE.BoxGeometry(S * 2 + 0.5, 0.45, 0.2), par);
    a.position.set(0, 0.22, sgn * (S + 0.15));
    const b = mesh(new THREE.BoxGeometry(0.2, 0.45, S * 2 + 0.5), par);
    b.position.set(sgn * (S + 0.15), 0.22, 0);
    group.add(a, b);
  }
  // A night city: towers with lit windows all round, far below.
  const win = canvas(256, 512, (g) => {
    g.fillStyle = '#0b0e16';
    g.fillRect(0, 0, 256, 512);
    for (let y = 8; y < 512; y += 24) for (let x = 8; x < 256; x += 24) {
      if (Math.random() < 0.35) {
        g.fillStyle = Math.random() < 0.7 ? '#ffd38a' : '#9fd0ff';
        g.fillRect(x, y, 12, 14);
      }
    }
  });
  const towerMat = new THREE.MeshStandardMaterial({ map: win, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 0.9, roughness: 0.9 });
  const tower = new THREE.BoxGeometry(1, 1, 1);
  const count = 140;
  const towers = new THREE.InstancedMesh(tower, towerMat, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 16 + Math.random() * 45;
    const w = 3 + Math.random() * 6;
    const h = 8 + Math.random() * (r > 35 ? 50 : 26);
    m.compose(new THREE.Vector3(Math.sin(a) * r, -20 + h / 2, Math.cos(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random()), new THREE.Vector3(w, h, w));
    towers.setMatrixAt(i, m);
  }
  group.add(towers);
  // Stars and the moon.
  const starGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.1 + Math.random() * 1.3;
    pos.set([Math.cos(a) * Math.cos(e) * 90, Math.sin(e) * 90, Math.sin(a) * Math.cos(e) * 90], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbfd0ff, size: 0.35, fog: false })));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 14), new THREE.MeshBasicMaterial({ color: 0xf1ecd6, fog: false }));
  moon.position.set(-40, 38, -60);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.18, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.copy(moon.position);
  group.add(moon, glow);
  // An antenna with a blinking red light.
  const mast = mesh(new THREE.CylinderGeometry(0.05, 0.08, 4, 8), std(0x3a3c42, 0.5, 0.6));
  mast.position.set(S - 0.6, 2, -S + 0.6);
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  blink.position.set(S - 0.6, 4.05, -S + 0.6);
  group.add(mast, blink);
  group.add(skyDome([[0, '#030614'], [0.4, '#1a1440'], [0.56, '#7a2a6a'], [0.64, '#ff6a5a'], [0.7, '#2a1030'], [1, '#05040a']], (g, w, h) => {
    stars(g, w, h, 300, 0.45);
    // Far skyline: two layers of towers against the glow, a few lit windows, spires.
    for (const [col, base, hMax, lit] of [['#2a1638', 0.66, 70, 0.12], ['#120a1c', 0.7, 110, 0.2]] as const) {
      let x = 0;
      while (x < w) {
        const bw = 12 + Math.random() * 34;
        const bh = 15 + Math.random() * hMax;
        g.fillStyle = col;
        g.fillRect(x, h * base - bh, bw, bh + h);
        if (Math.random() < 0.15) g.fillRect(x + bw / 2 - 1, h * base - bh - 18, 2, 18);
        for (let yy = h * base - bh + 4; yy < h * base; yy += 6) for (let xx = x + 3; xx < x + bw - 3; xx += 5) {
          if (Math.random() < lit) {
            g.fillStyle = Math.random() < 0.8 ? 'rgba(255,210,140,0.9)' : 'rgba(150,210,255,0.9)';
            g.fillRect(xx, yy, 2, 2);
          }
        }
        x += bw + Math.random() * 4;
      }
    }
  }, 100));
  // Rooftop clutter: vent boxes, a stair hut, pipes along the parapet.
  const metal = std(0x7a7e86, 0.5, 0.6);
  for (const [x, z, w2, d2] of [[-S + 0.6, S - 0.7, 0.9, 0.7], [S - 0.7, S - 0.6, 0.7, 0.7]] as const) {
    const vent = mesh(new THREE.BoxGeometry(w2, 0.7, d2), metal);
    vent.position.set(x, 0.35, z);
    const fan = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 12), std(0x2a2c30, 0.5, 0.6));
    fan.position.set(x, 0.72, z);
    group.add(vent, fan);
  }
  const hut = mesh(new THREE.BoxGeometry(2.2, 2.6, 1.8), std(0x3a3c44, 0.9));
  hut.position.set(-S - 2.2, 1.3, S - 1);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.8), std(0x6a2a20, 0.7));
  door.position.set(-S - 1.09, 0.9, S - 1);
  door.rotation.y = Math.PI / 2;
  const doorLamp = new THREE.PointLight(0xffc070, 4, 5, 1.6);
  doorLamp.position.set(-S - 0.8, 2.1, S - 1);
  group.add(hut, door, doorLamp);
  const garland: THREE.Mesh[] = [];
  for (let k = 0; k < 28; k++) {
    const u = k / 28;
    const side = Math.floor(u * 4);
    const f = (u * 4) % 1;
    const P = S + 0.15;
    const xz = [[-P + f * 2 * P, -P], [P, -P + f * 2 * P], [P - f * 2 * P, P], [-P, P - f * 2 * P]][side];
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffd27a : 0xff6ab0 }));
    b.position.set(xz[0], 0.62 + Math.sin(f * Math.PI * 2) * 0.04, xz[1]);
    group.add(b);
    garland.push(b);
  }
  // A billboard on the next roof and a water tower behind us.
  const board = neonSign('АРЕНА', '#ff3fa8', 6, 2);
  board.position.set(-S - 7, 6, -S - 6);
  board.rotation.y = Math.PI / 4;
  const legs = mesh(new THREE.BoxGeometry(0.2, 6, 0.2), std(0x1a1b20, 0.6, 0.5), false);
  legs.position.set(-S - 7, 2.5, -S - 6);
  group.add(board, legs);
  const tankM = std(0x5a3a28, 0.8);
  const tank = mesh(new THREE.CylinderGeometry(1, 1, 1.8, 16), tankM);
  tank.position.set(S + 3, 3.2, S - 2);
  const cap = mesh(new THREE.ConeGeometry(1.1, 0.7, 16), tankM);
  cap.position.set(S + 3, 4.45, S - 2);
  group.add(tank, cap);
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
    const l = mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), std(0x222228, 0.6, 0.5));
    l.position.set(S + 3 + dx, 1.1, S - 2 + dz);
    group.add(l);
  }
  const boardLight = new THREE.PointLight(0xff3fa8, 18, 16, 1.5);
  boardLight.position.set(-S - 5, 5, -S - 4);
  group.add(boardLight);
  return {
    group, background: 0x0a1020, fog: [0x1a1030, 30, 110], sun: 0.6, hemi: 0.55,
    crate: std(0x8a9096, 0.45, 0.6),
    update: (t) => {
      blink.visible = Math.sin(t * 3) > 0.6;
    },
  };
}


function bar(map: MapDef): Arena {
  const group = new THREE.Group();
  const S = map.size;
  // Dark floorboards, sticky from spilled beer.
  const boards = canvas(512, 512, (g) => {
    for (let y = 0; y < 512; y += 48) {
      g.fillStyle = `hsl(22, ${35 + Math.random() * 10}%, ${14 + Math.random() * 6}%)`;
      g.fillRect(0, y, 512, 46);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, y + 46, 512, 2);
    }
    noise(g, 512, 512, 4000, 'rgba(0,0,0,0.18)', 3);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(120,80,20,0.18)';
      g.beginPath();
      g.ellipse(Math.random() * 512, Math.random() * 512, 30 + Math.random() * 40, 15 + Math.random() * 20, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }, [3, 3]);
  const floor = mesh(new THREE.PlaneGeometry(S * 2 + 0.4, S * 2 + 0.4), std(0xffffff, 0.45, 0.05, { map: boards }), false);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  // Walls: wood panels below, old red wallpaper and posters above.
  const wall = canvas(512, 256, (g) => {
    g.fillStyle = '#4a1a1c';
    g.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 32) {
      g.fillStyle = 'rgba(255,200,120,0.06)';
      g.fillRect(x, 0, 3, 150);
    }
    g.fillStyle = '#3a2214';
    g.fillRect(0, 150, 512, 106);
    for (let x = 0; x < 512; x += 64) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x, 150, 3, 106);
    }
    g.fillStyle = '#20120a';
    g.fillRect(0, 146, 512, 8);
    const posters = [['БОИ', '#f2c14e'], ['ПИВО', '#d8e6f0'], ['ROCK', '#ff5a8a']];
    posters.forEach(([t, c], i) => {
      const x = 40 + i * 160;
      g.fillStyle = '#e8dcc0';
      g.fillRect(x, 30, 80, 100);
      g.fillStyle = c;
      g.fillRect(x + 6, 36, 68, 88);
      g.fillStyle = '#1a1010';
      g.font = '900 26px Arial Black, sans-serif';
      g.textAlign = 'center';
      g.fillText(tr(t), x + 40, 90);
    });
    noise(g, 512, 256, 2500, 'rgba(0,0,0,0.2)', 3);
  }, [S / 2, 1]);
  const wallMat = std(0xffffff, 0.9, 0, { map: wall });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(S * 2 + 0.4, 3), wallMat);
    w.position.set(Math.sin(a) * (S + 0.2), 1.5, Math.cos(a) * (S + 0.2));
    w.rotation.y = a + Math.PI;
    w.receiveShadow = true;
    group.add(w);
  }
  // The counter (where the physics has it) with a brass rail and a worn top.
  const wood = std(0x4a2a16, 0.6);
  const cx = 0.4, cz = -(S - 0.35), cw = S * 0.7;
  const counter = mesh(new THREE.BoxGeometry(cw * 2, 1.04, 0.62), wood);
  counter.position.set(cx, 0.52, cz);
  const top = mesh(new THREE.BoxGeometry(cw * 2 + 0.1, 0.06, 0.72), std(0x2a160a, 0.3, 0.1));
  top.position.set(cx, 1.07, cz);
  const rail = mesh(new THREE.CylinderGeometry(0.025, 0.025, cw * 2, 8), std(0xd8a84a, 0.25, 0.9));
  rail.rotation.z = Math.PI / 2;
  rail.position.set(cx, 0.22, cz + 0.36);
  group.add(counter, top, rail);
  // Glasses and a bottle on the counter, bottles on the shelves behind it.
  const glassM = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.1, transparent: true, opacity: 0.5 });
  for (let i = 0; i < 5; i++) {
    const gl = mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 8), glassM, false);
    gl.position.set(cx - cw + 0.3 + i * 0.55, 1.16, cz + 0.05);
    group.add(gl);
  }
  const shelf = std(0x2a160a, 0.7);
  const bottleCols = [0x2a7a3a, 0x8a3a1a, 0xd8b85a, 0x3a5a9a, 0xc8d8e0, 0x6a1a3a];
  const bottleGeo = new THREE.CylinderGeometry(0.035, 0.04, 0.26, 8);
  for (const y of [1.55, 1.95]) {
    const sh = mesh(new THREE.BoxGeometry(cw * 2, 0.04, 0.2), shelf, false);
    sh.position.set(cx, y, -S - 0.08);
    group.add(sh);
    for (let i = 0; i < 16; i++) {
      const b = mesh(bottleGeo, std(bottleCols[(i * 7 + Math.round(y * 10)) % bottleCols.length], 0.15, 0.1, { emissive: bottleCols[i % bottleCols.length], emissiveIntensity: 0.15 }), false);
      b.position.set(cx - cw + 0.15 + i * ((cw * 2 - 0.3) / 15), y + 0.15, -S - 0.08);
      group.add(b);
    }
  }
  // Stools at the counter.
  const stoolM = std(0x1a1a1e, 0.4, 0.6);
  const seatM = std(0x8a1a1a, 0.6);
  for (let i = 0; i < 4; i++) {
    const x = cx - cw + 0.6 + i * ((cw * 2 - 1.2) / 3);
    const leg = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 8), stoolM);
    leg.position.set(x, 0.35, cz + 0.65);
    const seat = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 12), seatM);
    seat.position.set(x, 0.72, cz + 0.65);
    group.add(leg, seat);
  }
  // A neon sign over the counter, warm lamps hanging from the ceiling.
  const sign = neonSign('БАР', '#ff5a3a', 1.6, 0.55);
  sign.position.set(cx, 2.55, -S + 0.02);
  const signLight = new THREE.PointLight(0xff5a3a, 10, 7, 1.6);
  signLight.position.set(cx, 2.3, -S + 0.6);
  group.add(sign, signLight);
  const lampM = std(0xffe0a0, 0.3, 0, { emissive: 0xffc070, emissiveIntensity: 2.2 });
  const lamps: THREE.PointLight[] = [];
  for (const [x, z] of [[-1.4, 0.6], [1.4, -0.4], [0, 2.2]]) {
    const cord = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.8, 4), std(0x111111), false);
    cord.position.set(x, 2.8, z);
    const shade = mesh(new THREE.ConeGeometry(0.22, 0.18, 12, 1, true), std(0x2a3a2a, 0.5, 0.4, { side: THREE.DoubleSide }), false);
    shade.position.set(x, 2.35, z);
    const bulb = mesh(new THREE.SphereGeometry(0.06, 8, 6), lampM, false);
    bulb.position.set(x, 2.28, z);
    const l = new THREE.PointLight(0xffc27a, 9, 6, 1.6);
    l.position.set(x, 2.2, z);
    group.add(cord, shade, bulb, l);
    lamps.push(l);
  }
  // Smoke in the air, the dark beyond the walls.
  group.add(skyDome([[0, '#0a0606'], [1, '#140a08']], undefined, 30));
  return {
    group, background: 0x0a0606, fog: [0x1a0c08, 9, 22], sun: 0.35, hemi: 0.45,
    crate: std(0x5a3a1c, 0.8),
    update: (t) => {
      // One lamp sways and flickers.
      lamps[1].intensity = 9 * (Math.sin(t * 31) > 0.985 ? 0.3 : 1);
    },
  };
}


// ---------- The basement (act 1): Михалыч's old gym under the laundry ----------

/** The old TV in the basement: a cutscene turns it on and makes Михалыч talk. */
export const TV = { on: false, talk: false, tape: 1, /** Nobody in the picture: he filmed the empty gym. */ empty: false };
/** Where its screen is (centre) and which way it faces. */
export const TV_POS = new THREE.Vector3(1.9, 1.02, 3.2);
export const TV_FACING = new THREE.Vector3(0, 0, -1);

/** Михалыч on an old tape: a pixel portrait with noise, rolling lines and a moving mouth. */
function drawTape(g: CanvasRenderingContext2D, t: number): void {
  const W = 64, H = 48;
  if (!TV.on) {
    g.fillStyle = '#07090a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(120,140,140,0.25)';
    g.fillRect(28, 22, 8, 1);
    return;
  }
  // The basement behind him: wall, the bag on its chain.
  g.fillStyle = '#3a3e3a';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#2a2c28';
  for (let y = 4; y < H; y += 6) g.fillRect(0, y, W, 1);
  g.fillStyle = '#555';
  g.fillRect(53, 0, 1, 12);
  g.fillStyle = '#6a2a1a';
  g.fillRect(49, 12, 9, 20);
  if (TV.empty) {
    // The lamp he never put out, and nobody under it.
    g.fillStyle = '#6a6a5a';
    g.fillRect(31, 0, 1, 9);
    g.fillStyle = '#ffe9a0';
    g.fillRect(29, 9, 5, 4);
    g.fillStyle = 'rgba(255,225,140,0.16)';
    for (let k = 0; k < 6; k++) g.fillRect(27 - k * 3, 13 + k * 5, 9 + k * 6, 5);
    g.fillStyle = '#4a3a2a';
    g.fillRect(12, 38, 10, 2);
    g.fillRect(13, 40, 1, 6);
    g.fillRect(20, 40, 1, 6);
  } else drawOldMan(g, t);
  tapeNoise(g, t, W, H);
}

function drawOldMan(g: CanvasRenderingContext2D, t: number): void {
  // Him: olympic jacket (blue, white stripes), grey hair, a lined face.
  const bob = Math.round(Math.sin(t * 1.3));
  g.fillStyle = '#1f3f8a';
  g.fillRect(14, 34 + bob, 36, 14);
  g.fillStyle = '#e8e8e8';
  g.fillRect(18, 34 + bob, 2, 14);
  g.fillRect(44, 34 + bob, 2, 14);
  g.fillRect(29, 34 + bob, 6, 3);
  g.fillStyle = '#c99a7a';
  g.fillRect(27, 30 + bob, 10, 5);
  g.fillRect(22, 12 + bob, 20, 20);
  g.fillStyle = '#b0b4b8';
  g.fillRect(21, 9 + bob, 22, 5);
  g.fillRect(20, 12 + bob, 3, 8);
  g.fillRect(41, 12 + bob, 3, 8);
  // Eyebrows, eyes (a blink now and then), nose, moustache, the mouth that talks.
  g.fillStyle = '#d8d8d8';
  g.fillRect(25, 17 + bob, 5, 1);
  g.fillRect(34, 17 + bob, 5, 1);
  const blink = Math.sin(t * 0.9) > 0.97;
  g.fillStyle = '#1a1a1a';
  g.fillRect(26, 19 + bob, 3, blink ? 1 : 2);
  g.fillRect(35, 19 + bob, 3, blink ? 1 : 2);
  g.fillStyle = '#a87a5a';
  g.fillRect(31, 20 + bob, 2, 5);
  g.fillStyle = '#9a9a9a';
  g.fillRect(27, 26 + bob, 10, 2);
  const open = TV.talk ? Math.max(0, Math.round(1.6 + 1.6 * Math.sin(t * 17) * Math.sin(t * 5.3))) : 0;
  g.fillStyle = '#3a1a1a';
  g.fillRect(29, 28 + bob, 6, 1 + open);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(24, 22 + bob, 2, 6);
  g.fillRect(38, 22 + bob, 2, 6);
}

function tapeNoise(g: CanvasRenderingContext2D, t: number, W: number, H: number): void {
  // The tape: snow, a rolling bar, lines, a jolt sideways now and then.
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const roll = (t * 18) % (H + 10) - 5;
  const jolt = Math.sin(t * 2.1) > 0.93 ? 3 : 0;
  for (let y = 0; y < H; y++) {
    const shift = Math.abs(y - roll) < 3 ? 2 + jolt : jolt * (y % 2);
    for (let x = W - 1; x >= 0; x--) {
      const i = (y * W + x) * 4;
      const sx = Math.max(0, x - shift);
      const j = (y * W + sx) * 4;
      const n = (Math.random() - 0.5) * 60;
      const band = Math.abs(y - roll) < 3 ? 40 : 0;
      const dark = y % 2 ? 0.82 : 1;
      d[i] = Math.min(255, (d[j] + n + band) * dark);
      d[i + 1] = Math.min(255, (d[j + 1] + n + band) * dark);
      d[i + 2] = Math.min(255, (d[j + 2] + n + band) * dark * 1.05);
    }
  }
  g.putImageData(img, 0, 0);
}

function basement(map: MapDef): Arena {
  const group = new THREE.Group();
  const S = map.size;
  // Cracked concrete with a worn rubber mat in the middle.
  const concrete = canvas(512, 512, (g) => {
    g.fillStyle = '#4a4a46';
    g.fillRect(0, 0, 512, 512);
    noise(g, 512, 512, 9000, 'rgba(0,0,0,0.16)', 3);
    noise(g, 512, 512, 3000, 'rgba(255,255,255,0.05)', 2);
    g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      let x = Math.random() * 512, y = Math.random() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) g.lineTo((x += (Math.random() - 0.5) * 90), (y += (Math.random() - 0.5) * 90));
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(20,30,30,0.25)';
      g.beginPath();
      g.ellipse(Math.random() * 512, Math.random() * 512, 40 + Math.random() * 50, 20 + Math.random() * 30, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }, [2, 2]);
  const floor = mesh(new THREE.PlaneGeometry(S * 2 + 0.4, S * 2 + 0.4), std(0xffffff, 0.9, 0, { map: concrete }), false);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const mat = mesh(new THREE.PlaneGeometry(S * 1.3, S * 1.3), std(0x2a3a4a, 0.95), false);
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.005;
  mat.receiveShadow = true;
  group.add(floor, mat);
  // Old brick, peeling paint, damp stains low down.
  const brick = canvas(512, 256, (g) => {
    g.fillStyle = '#5a3a30';
    g.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 16) {
      for (let x = (y / 16) % 2 ? -16 : 0; x < 512; x += 32) {
        g.fillStyle = `hsl(${10 + Math.random() * 10}, ${25 + Math.random() * 15}%, ${22 + Math.random() * 8}%)`;
        g.fillRect(x + 1, y + 1, 30, 14);
      }
    }
    g.fillStyle = 'rgba(200,200,180,0.35)';
    g.fillRect(0, 0, 512, 90);
    noise(g, 512, 90, 1500, 'rgba(90,60,50,0.6)', 5);
    const damp = g.createLinearGradient(0, 160, 0, 256);
    damp.addColorStop(0, 'rgba(0,0,0,0)');
    damp.addColorStop(1, 'rgba(10,25,20,0.55)');
    g.fillStyle = damp;
    g.fillRect(0, 160, 512, 96);
  }, [S / 1.5, 1]);
  const wallMat = std(0xffffff, 0.95, 0, { map: brick });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(S * 2 + 0.4, 3), wallMat);
    w.position.set(Math.sin(a) * (S + 0.2), 1.5, Math.cos(a) * (S + 0.2));
    w.rotation.y = a + Math.PI;
    w.receiveShadow = true;
    group.add(w);
  }
  // Pipes along the ceiling and down one wall.
  const pipeM = std(0x6a6a6a, 0.45, 0.7);
  for (const [x, y] of [[-S + 0.25, 2.7], [-S + 0.45, 2.55], [S - 0.3, 2.65]]) {
    const pipe = mesh(new THREE.CylinderGeometry(0.06, 0.06, S * 2, 8), pipeM, false);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(x, y, 0);
    group.add(pipe);
  }
  const riser = mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 8), pipeM, false);
  riser.position.set(-S + 0.25, 1.35, -S + 0.2);
  group.add(riser);
  // The heavy bag on its chain in the corner.
  const chain = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4), std(0x888888, 0.4, 0.8), false);
  chain.position.set(-S + 0.7, 2.55, S - 0.8);
  const bagM = std(0x6a2a1a, 0.7);
  const bag = mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.05, 14), bagM);
  bag.position.set(-S + 0.7, 1.6, S - 0.8);
  const tape = mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.08, 14), std(0x9a9a8a, 0.8), false);
  tape.position.set(-S + 0.7, 1.75, S - 0.8);
  group.add(chain, bag, tape);
  // Михалыч's corner: the old TV with a video player on a wooden stand.
  const standM = std(0x4a3020, 0.8);
  const stand = mesh(new THREE.BoxGeometry(0.9, 0.62, 0.5), standM);
  stand.position.set(TV_POS.x, 0.31, TV_POS.z + 0.08);
  const vcr = mesh(new THREE.BoxGeometry(0.62, 0.1, 0.4), std(0x1a1a1c, 0.5, 0.3));
  vcr.position.set(TV_POS.x, 0.67, TV_POS.z + 0.08);
  const vcrLed = mesh(new THREE.BoxGeometry(0.06, 0.02, 0.01), std(0x40ff60, 0.5, 0, { emissive: 0x40ff60, emissiveIntensity: 1.5 }), false);
  vcrLed.position.set(TV_POS.x + 0.2, 0.68, TV_POS.z - 0.125);
  const body = mesh(new THREE.BoxGeometry(0.74, 0.58, 0.55), std(0x2a2620, 0.6, 0.1));
  body.position.set(TV_POS.x, TV_POS.y, TV_POS.z + 0.2);
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 64;
  tvCanvas.height = 48;
  const tvG = tvCanvas.getContext('2d', { willReadFrequently: true })!;
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  tvTex.magFilter = THREE.NearestFilter;
  tvTex.minFilter = THREE.NearestFilter;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), new THREE.MeshBasicMaterial({ map: tvTex }));
  screen.position.copy(TV_POS).add(new THREE.Vector3(0, 0, -0.08));
  screen.rotation.y = Math.PI;
  const glow = new THREE.PointLight(0x9ab8ff, 0, 3, 1.6);
  glow.position.copy(TV_POS).add(new THREE.Vector3(0, 0, -0.6));
  group.add(stand, vcr, vcrLed, body, screen, glow);
  // His old belt on the wall, and a faded photo of him with a young fighter.
  const belt = mesh(new THREE.BoxGeometry(0.9, 0.16, 0.03), std(0x2a1a10, 0.5));
  belt.position.set(-0.6, 1.9, S + 0.17);
  const plate = mesh(new THREE.BoxGeometry(0.26, 0.22, 0.04), std(0x8a7a40, 0.3, 0.8));
  plate.position.set(-0.6, 1.9, S + 0.15);
  const photo = canvas(64, 80, (g) => {
    g.fillStyle = '#d8c8a0';
    g.fillRect(0, 0, 64, 80);
    g.fillStyle = '#8a7a5a';
    g.fillRect(6, 6, 52, 60);
    g.fillStyle = '#4a3a2a';
    g.fillRect(14, 22, 14, 40);
    g.fillRect(36, 26, 14, 36);
    g.fillRect(16, 12, 10, 10);
    g.fillRect(38, 16, 10, 10);
  });
  const pic = mesh(new THREE.PlaneGeometry(0.32, 0.4), std(0xffffff, 0.9, 0, { map: photo }), false);
  pic.position.set(0.5, 1.85, S + 0.18);
  pic.rotation.y = Math.PI;
  group.add(belt, plate, pic);
  // One bare bulb on a cord, swinging a little; a dim window up high.
  const cord = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4), std(0x111111), false);
  cord.position.set(0, 2.75, 0);
  const bulbM = std(0xffe0a0, 0.3, 0, { emissive: 0xffc070, emissiveIntensity: 2.5 });
  const bulb = mesh(new THREE.SphereGeometry(0.07, 8, 6), bulbM, false);
  bulb.position.set(0, 2.42, 0);
  const lamp = new THREE.PointLight(0xffc27a, 14, 9, 1.4);
  lamp.position.set(0, 2.35, 0);
  group.add(cord, bulb, lamp);
  const win = mesh(new THREE.PlaneGeometry(0.9, 0.35), std(0x8aa0b0, 0.3, 0, { emissive: 0x2a3a50, emissiveIntensity: 1 }), false);
  win.position.set(0, 2.55, -S - 0.18);
  group.add(win);
  group.add(skyDome([[0, '#0a0a0c'], [1, '#121010']], undefined, 30));
  let last = -1;
  return {
    group, background: 0x0a0a0c, fog: [0x14120f, 9, 22], sun: 0.3, hemi: 0.45,
    crate: std(0x5a3a1c, 0.8),
    update: (t) => {
      bulb.position.x = Math.sin(t * 0.9) * 0.05;
      lamp.position.x = bulb.position.x;
      lamp.intensity = 14 * (Math.sin(t * 23) > 0.992 ? 0.4 : 1);
      // The tape plays at its own low frame rate.
      if (t - last > 1 / 15) {
        last = t;
        drawTape(tvG, t);
        tvTex.needsUpdate = true;
        glow.intensity = TV.on ? 2.2 + Math.random() * 0.6 : 0;
      }
    },
  };
}

function voidArena(map: MapDef, floorTex: THREE.Texture): Arena {
  const group = new THREE.Group();
  const floor = mesh(new THREE.CircleGeometry(map.size, 96), std(0xffffff, 0.9, 0, { map: floorTex }), false);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(map.size, map.size * 0.92, 1.2, 96, 1, true),
    std(0x10131a, 1, 0, { side: THREE.DoubleSide }),
  );
  lip.position.y = -0.6;
  group.add(floor, lip);
  group.add(skyDome([[0, '#05030c'], [0.5, '#120a2a'], [0.7, '#0a1830'], [1, '#020208']], (g, w, h) => {
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w, y = h * (0.2 + Math.random() * 0.5), r = 40 + Math.random() * 120;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, i % 2 ? 'rgba(180,60,200,0.18)' : 'rgba(60,140,255,0.16)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    stars(g, w, h, 500, 0.8);
  }));
  return {
    group, background: 0x0b0e14, fog: [0x0b0e14, 22, 55], sun: 2.2, hemi: 0.9,
    crate: std(0x8b6a45, 0.85),
    update: () => {},
  };
}

/** Act 5's penthouse on the hundredth floor: glass walls, clouds below, armchairs of the rich behind the glass, a piano. */
function sky(map: MapDef): Arena {
  const group = new THREE.Group();
  const S = map.size;
  const tiles = canvas(256, 256, (g) => {
    g.fillStyle = '#6d6490';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#776e9b';
    g.fillRect(0, 0, 128, 128);
    g.fillRect(128, 128, 128, 128);
    noise(g, 256, 256, 1800, 'rgba(40,20,70,0.12)', 3);
  }, [S / 2, S / 2]);
  const floor = mesh(new THREE.BoxGeometry(S * 2 + 0.5, 0.4, S * 2 + 0.5), std(0xffffff, 0.9, 0, { map: tiles }), false);
  floor.position.y = -0.2;
  floor.receiveShadow = true;
  const house = mesh(new THREE.BoxGeometry(S * 2 + 0.5, 9, S * 2 + 0.5), std(0x5b4f7a, 0.95), false);
  house.position.y = -4.9;
  group.add(floor, house);
  const par = std(0x6f5f96, 0.85);
  for (const sgn of [-1, 1]) {
    const a = mesh(new THREE.BoxGeometry(S * 2 + 0.5, 0.45, 0.2), par);
    a.position.set(0, 0.22, sgn * (S + 0.15));
    const b = mesh(new THREE.BoxGeometry(0.2, 0.45, S * 2 + 0.5), par);
    b.position.set(sgn * (S + 0.15), 0.22, 0);
    group.add(a, b);
  }
  // The clouds: flat-shaded lumps a little below the roof, thicker far away.
  const N = 260;
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), std(0xc79ac0, 1, 0, { flatShading: true, emissive: 0x5a2a66, emissiveIntensity: 0.25 }), N);
  const m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 * 7 + Math.random();
    const r = S * 1.8 + 58 * Math.random();
    const w = 2.5 + Math.random() * 3 + r * 0.07;
    m.compose(new THREE.Vector3(Math.sin(a) * r, -5.5 - Math.random() * 1.6 + r * 0.02, Math.cos(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(w * 1.6, w * 0.55, w));
    puffs.setMatrixAt(i, m);
  }
  group.add(puffs);
  group.add(skyDome([[0, '#0b0a2a'], [0.3, '#2a1a5c'], [0.44, '#8a3a86'], [0.5, '#ff9a7a'], [0.54, '#ffd9a8'], [0.6, '#c98ab0'], [1, '#6a4a8a']], (g, w, h) => {
    stars(g, w, h, 260, 0.36);
    g.fillStyle = '#fff2cf';
    g.beginPath();
    g.arc(w * 0.3, h * 0.47, 20, 0, 7);
    g.fill();
  }, 100));
  // Glass walls with steel posts, a warm strip of light on top.
  const glass = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false });
  const steel = std(0xb8bcc8, 0.35, 0.7);
  const strip = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const B = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const E = S + 0.15;
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0): THREE.Mesh => {
    const q = mesh(geo, mat, false);
    q.position.set(x, y, z);
    q.rotation.y = ry;
    group.add(q);
    return q;
  };
  for (const sgn of [-1, 1]) {
    for (const ry of [0, Math.PI / 2]) {
      const at = (along: number, y: number): [number, number, number] => (ry ? [sgn * E, y, along] : [along, y, sgn * E]);
      put(new THREE.PlaneGeometry(S * 2 + 0.3, 3), glass, ...at(0, 1.9), ry);
      put(B(S * 2 + 0.4, 0.07, 0.07), strip, ...at(0, 3.42), ry);
      for (let i = 0; i <= 4; i++) put(B(0.09, 3.4, 0.09), steel, ...at(-S + (i * S) / 2, 1.7), ry);
    }
  }
  // A terrace round the glass: armchairs with guests, a piano, tables with champagne.
  put(B(S * 2 + 8, 0.3, S * 2 + 8), std(0x4a3f58, 0.9), 0, -0.45, 0);
  const red = std(0x8a2238, 0.8);
  const suit = std(0x1c1a26, 0.8);
  const gold = std(0xf2c14e, 0.4, 0.5);
  const heads = [0xd8a888, 0xb07a58, 0xe8c0a0].map((x) => std(x, 0.8));
  const guests: THREE.Object3D[] = [];
  for (let i = 0; i < 12; i++) {
    const side = i % 4;
    const along = (Math.floor(i / 4) - 1) * 2.6;
    const o = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const q = mesh(geo, mat, false);
      q.position.set(x, y, z);
      o.add(q);
    };
    add(B(0.8, 0.45, 0.75), red, 0, 0.0, 0);
    add(B(0.8, 0.85, 0.18), red, 0, 0.5, -0.34);
    add(B(0.44, 0.6, 0.28), suit, 0, 0.5, -0.05);
    add(new THREE.SphereGeometry(0.15, 8, 6), heads[i % 3], 0, 0.95, -0.03);
    add(new THREE.CylinderGeometry(0.03, 0.015, 0.14, 6), gold, 0.32, 0.55, 0.22);
    const d = S + 1.7;
    o.position.set(side === 0 ? along : side === 1 ? d : side === 2 ? along : -d, 0, side === 0 ? -d : side === 1 ? along : side === 2 ? d : along);
    o.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][side];
    group.add(o);
    guests.push(o.children[3]);
  }
  put(B(1.5, 0.35, 1.1), suit, S + 1.9, 0.75, -S - 0.6, 0.5);
  put(B(1.4, 0.04, 1.0), suit, S + 1.9, 1.35, -S - 0.95, 0.5).rotation.x = -0.6;
  for (const [x, z] of [[-S - 2, -S - 1.4], [-S - 1.4, S + 2], [S + 2, S + 1.4]]) {
    put(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 12), std(0xf0ece4, 0.7), x, 0.55, z);
    put(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), steel, x, 0.1, z);
    put(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 6), std(0x2a6a3a, 0.4), x, 0.72, z);
  }
  return {
    group, background: 0x3a2560, fog: [0xa8689c, 40, 95], sun: 2.0, hemi: 0.75,
    crate: std(0x8b6a45, 0.85),
    update: (t) => {
      guests.forEach((o, i) => (o.position.y = 0.95 + Math.max(0, Math.sin(t * 0.8 + i * 1.9)) * 0.03));
      puffs.rotation.y = t * 0.004;
    },
  };
}

export function buildArena(map: MapDef, voidFloor: () => THREE.Texture): Arena {
  switch (map.id) {
    case 'ring':
      return ring(map);
    case 'cage':
      return cage(map);
    case 'alley':
      return alley(map);
    case 'dojo':
      return dojo(map);
    case 'roof':
      return roof(map);
    case 'sky':
      return sky(map);
    case 'bar':
      return bar(map);
    case 'basement':
      return basement(map);
    default:
      return voidArena(map, voidFloor());
  }
}
