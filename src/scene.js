import { assembleRoom } from './dust.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { drawSpineTitle } from './spine-title.js';
import { BOOKS_PER_SHELF } from './book-pages.js';

export function createRoom(container, books, onReady, onFailure) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5, 5, 4, -4, .1, 100);
  camera.position.set(8, 6.6, 13);
  camera.lookAt(0, 2.6, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // A locally generated studio environment gives metal and glaze real reflections.
  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentTarget = pmrem.fromScene(environment, .04);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = .28;
  environment.dispose();
  pmrem.dispose();
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.className = 'room-canvas';
  container.prepend(renderer.domElement);
  const room = new THREE.Group();
  scene.add(room);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let seed = 714;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const mat = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...options });
  const cream = mat('#e3dfd2');
  const sageWall = mat('#bbc5b5');
  const ivory = new THREE.MeshPhysicalMaterial({ color: '#e6dfcd', roughness: .32, clearcoat: .35, clearcoatRoughness: .28 });
  const metal = mat('#364038', { metalness: .35, roughness: .55 });
  const dark = mat('#242e2b', { roughness: .55 });
  const brass = mat('#b19255', { metalness: .6, roughness: .36 });
  const white = mat('#eee7d9');
  const terracotta = mat('#b17c61', { roughness: .78 });
  const canvasTexture = (width, height, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    draw(canvas.getContext('2d'), width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  };
  const woodTexture = canvasTexture(2048, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b29a78'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const y = random() * h;
      ctx.strokeStyle = `rgba(${random() > .5 ? '77,57,37' : '238,221,190'},${random() * .1})`;
      ctx.lineWidth = .3 + random() * 1.6;
      ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * .3, y + random() * 20, w * .7, y - random() * 20, w, y + random() * 6); ctx.stroke();
    }
  });
  const woodRelief = woodTexture.clone(); woodRelief.colorSpace = THREE.NoColorSpace;
  const wood = mat('#eee0c9', { map: woodTexture, bumpMap: woodRelief, bumpScale: .006, roughness: .48 });
  const darkWood = mat('#9f8061', { map: woodTexture, bumpMap: woodRelief, bumpScale: .006, roughness: .58 });
  // Shared fine-scale relief stays subtle, even on high-density screens.
  const grain = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18000; i++) {
      const value = 100 + Math.floor(random() * 56);
      ctx.fillStyle = `rgb(${value},${value},${value})`;
      ctx.fillRect(random() * w, random() * h, 1, 1);
    }
  });
  grain.colorSpace = THREE.NoColorSpace;
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.repeat.set(4, 4);
  for (const material of [cream, sageWall, terracotta]) { material.bumpMap = grain; material.bumpScale = .004; }
  const fabric = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#aaa08a'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = i % 8 ? '#c5bba5' : '#8c826e'; ctx.fillRect(i, 0, 1, h);
      ctx.fillStyle = i % 8 ? '#b9ae98' : '#958b77'; ctx.fillRect(0, i, w, 1);
    }
  });
  fabric.colorSpace = THREE.NoColorSpace;
  fabric.wrapS = fabric.wrapT = THREE.RepeatWrapping;
  fabric.repeat.set(3, 2);
  const geometries = new Map();
  function box(w, h, d, material, x, y, z, parent = room, rounded = 0) {
    if (!rounded && (material === wood || material === darkWood || material === metal)) rounded = Math.min(.012, w / 5, h / 5, d / 5);
    const key = `${w}/${h}/${d}/${rounded}`;
    if (!geometries.has(key)) geometries.set(key, rounded ? new RoundedBoxGeometry(w, h, d, 3, rounded) : new THREE.BoxGeometry(w, h, d));
    const geometry = geometries.get(key);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }
  function cylinder(rt, rb, h, material, x, y, z, parent = room) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 48), material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function sphere(r, material, x, y, z, parent = room) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), material);
    mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
  }
  function tube(points, radius, material, parent = room) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), material);
    parent.add(mesh); mesh.castShadow = true; return mesh;
  }
  function turned(profile, material, x, y, z, parent = room) {
    const geometry = new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(radius, height)), 64);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }
  const contactTexture = canvasTexture(128, 128, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, '#30291f70');
    gradient.addColorStop(.35, '#30291f40');
    gradient.addColorStop(1, '#30291f00');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
  });
  function contactShadow(x, y, z, width, depth, opacity = .35, parent = room) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({
      map: contactTexture, transparent: true, opacity, depthWrite: false, toneMapped: false,
    }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z);
    parent.add(mesh); return mesh;
  }
  const stages = new Map([[0, 0]]);
  // A cutaway room follows the window / desk / bookshelf arrangement of the supplied reference.
  box(7.5, .22, 4.65, darkWood, 0, -.12, .2, room, .035);
  const floorTexture = woodTexture.clone();
  floorTexture.center.set(.5, .5); floorTexture.rotation = Math.PI / 2;
  const floorRelief = floorTexture.clone(); floorRelief.colorSpace = THREE.NoColorSpace;
  const floorMaterials = ['#e1d5bf', '#d9cbb3', '#ded0b9', '#e5d9c4'].map(color => mat(color, { map: floorTexture, bumpMap: floorRelief, bumpScale: .004, roughness: .62 }));
  for (let i = 0; i < 17; i++) {
    // Offset the end joints, as in a real timber floor.
    let start = -2.1;
    const firstLength = i % 2 ? .78 : 1.53;
    for (let j = 0; start < 2.49; j++) {
      const length = Math.min(j === 0 ? firstLength : 1.53, 2.5 - start);
      box(.431, .035, length - .012, floorMaterials[(i + j) % 4], -3.52 + i * .44, .012, start + length / 2, room, .005);
      start += length;
    }
  }
  box(7.5, 5.15, .13, cream, 0, 2.55, -2.08);
  box(.13, 5.15, 4.65, sageWall, -3.77, 2.55, .2);
  box(7.4, .14, .08, ivory, 0, .12, -1.96);
  box(.08, .14, 4.5, ivory, -3.67, .12, .2);
  stages.set(room.children.length, 1);
  // Tall, luminous window with a softly painted outdoor view.
  const viewTexture = canvasTexture(1024, 1536, (ctx, w, h) => {
    ctx.scale(2, 2); w /= 2; h /= 2;
    const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#bed4c9'); sky.addColorStop(.7, '#f0eed4'); sky.addColorStop(1, '#a7b899');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 75; i++) {
      ctx.fillStyle = `rgba(94,126,103,${.025 + random() * .09})`;
      ctx.beginPath(); ctx.ellipse(random() * w, h * (.5 + random() * .6), 25 + random() * 90, 50 + random() * 130, 0, 0, Math.PI * 2); ctx.fill();
    }
  });
  box(2.45, 3.65, .13, ivory, -1.96, 3.06, -1.91);
  const windowMaterial = new THREE.MeshBasicMaterial({ map: viewTexture });
  box(2.23, 3.43, .02, windowMaterial, -1.96, 3.06, -1.831);
  for (const x of [-3.14, -.78]) box(.1, 3.6, .17, white, x, 3.06, -1.77);
  for (const y of [1.29, 3.04, 4.83]) box(2.46, .09, .17, white, -1.96, y, -1.77);
  box(.055, 3.5, .12, white, -1.96, 3.06, -1.77);
  box(2.65, .12, .44, wood, -1.96, 1.27, -1.68);
  // Two gathered linen panels expand from the sides to meet at the centre.
  const curtainMaterial = new THREE.MeshPhysicalMaterial({ color: '#d4c8ae', side: THREE.DoubleSide, bumpMap: fabric, bumpScale: .006, roughness: .95, sheen: .35, sheenColor: '#eee4ce', sheenRoughness: .85 });
  const curtainRod = cylinder(.025, .025, 2.94, brass, -1.96, 4.9, -1.46);
  curtainRod.rotation.z = Math.PI / 2;
  for (const x of [-3.46, -.46]) sphere(.045, brass, x, 4.9, -1.46);
  const curtains = [-1, 1].map(side => {
    const geometry = new THREE.PlaneGeometry(1, 3.48, 64, 24);
    const panel = new THREE.Mesh(geometry, curtainMaterial);
    panel.position.set(-1.96 + side * 1.32, 3.08, -1.49);
    panel.castShadow = true; panel.receiveShadow = true;
    room.add(panel);
    const rings = Array.from({ length: 9 }, () => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.038, .009, 8, 16), brass);
      ring.rotation.y = Math.PI / 2; ring.position.set(panel.position.x, 4.88, -1.46);
      room.add(ring); return ring;
    });
    return { panel, side, rings };
  });
  let curtainLevel = 0, curtainTarget = 0, night = false;
  function positionCurtains() {
    const width = THREE.MathUtils.lerp(.24, 1.335, curtainLevel);
    for (const { panel, side, rings } of curtains) {
      const positions = panel.geometry.attributes.position;
      const uv = panel.geometry.attributes.uv;
      for (let i = 0; i < positions.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        const fold = Math.cos(u * Math.PI * 16);
        const billow = Math.sin(v * Math.PI) * Math.sin(curtainLevel * Math.PI) * .055;
        positions.setXYZ(i, -side * u * width, (v - .5) * 3.48 + (1 - v) * fold * .012,
          fold * (.045 + curtainLevel * .025) + billow * Math.sin(u * Math.PI * 4));
      }
      positions.needsUpdate = true;
      panel.geometry.computeVertexNormals();
      panel.geometry.computeBoundingSphere();
      rings.forEach((ring, i) => { ring.position.x = panel.position.x - side * i / 8 * width; });
    }
    renderer.shadowMap.needsUpdate = true;
  }
  positionCurtains();
  // Subtle sunlight stripes on the floor.
  const sunPatch = mat('#f9df9c', { transparent: true, opacity: .15, depthWrite: false });
  for (let i = 0; i < 3; i++) { const patch = box(.6, .005, 1.8, sunPatch, -.8 + i * .65, .04, 1.15); patch.rotation.y = -.4; patch.castShadow = false; }
  // Plant construction: curved stems and individually oriented leaves.
  const leafTexture = canvasTexture(128, 256, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, '#8c9c6e'); gradient.addColorStop(.48, '#d1d9a7'); gradient.addColorStop(.52, '#a4b37d'); gradient.addColorStop(1, '#6b8259');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dfe7b677'; ctx.lineWidth = 1.5;
    for (let y = 24; y < h; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y - 32); ctx.lineTo(w / 2, y); ctx.lineTo(w, y - 32); ctx.stroke();
    }
    ctx.fillStyle = '#e1e5b6'; ctx.fillRect(w / 2 - 1, 0, 2, h);
  });
  const leafMats = ['#526c3b', '#6c8849', '#809951', '#455f35'].map(c => mat(c, { map: leafTexture, roughness: .48, side: THREE.DoubleSide }));
  const stemMat = mat('#50603a');
  const leafGeometry = new THREE.PlaneGeometry(2, 2, 8, 12);
  const leafPositions = leafGeometry.attributes.position;
  for (let i = 0; i < leafPositions.count; i++) {
    const x = leafPositions.getX(i), y = leafPositions.getY(i);
    const taper = Math.pow(Math.max(0, Math.sin((y + 1) * Math.PI / 2)), .85);
    leafPositions.setXYZ(i, x * taper, y, .22 * x * x * taper + .18 * y * y);
  }
  leafGeometry.computeVertexNormals();
  function leaf(x, y, z, size, angle, parent) {
    const mesh = new THREE.Mesh(leafGeometry, leafMats[Math.floor(random() * leafMats.length)]);
    mesh.position.set(x, y, z); mesh.scale.set(size * .48, size, size);
    mesh.rotation.set(random() * .8 - .4, random() * Math.PI, angle);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function plant(x, y, z, scale = 1, hanging = false) {
    const group = new THREE.Group(); group.position.set(x, y, z); group.scale.setScalar(scale); room.add(group);
    contactShadow(0, .003, 0, .76, .76, .4, group);
    turned([[0, 0], [.19, 0], [.22, .012], [.225, .026], [.22, .04], [.16, .04], [.165, .06],
      [.177, .09], [.224, .33], [.24, .345], [.244, .36], [.24, .378], [.225, .382],
      [.213, .37], [.207, .34], [.16, .095], [0, .095]], terracotta, 0, 0, 0, group);
    cylinder(.207, .207, .012, mat('#453b2d', { bumpMap: grain, bumpScale: .025 }), 0, .342, 0, group);
    for (let i = 0; i < (hanging ? 8 : 11); i++) {
      const angle = i * 2.4, reach = .22 + random() * .3, height = .3 + random() * .55;
      const end = [Math.cos(angle) * reach, .4 + height, Math.sin(angle) * reach];
      tube([[0, .35, 0], [end[0] * .3, .5 + height * .5, end[2] * .3], end], .009, stemMat, group);
      leaf(...end, .19 + random() * .09, -Math.cos(angle) * .9, group);
      leaf(end[0] * .65, .48 + height * .4, end[2] * .65, .16, Math.cos(angle) * 1.2, group);
    }
    if (hanging) for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * .17, length = .6 + random() * 1.5;
      const points = [[0, .4, 0], [dx, .3, .3], [dx * 1.6, -.2, .45], [dx * 1.9 + .12, -length, .48]];
      tube(points, .012, stemMat, group);
      for (let j = 0; j < 9; j++) {
        const t = j / 8;
        leaf(dx * (1 + t) + Math.sin(j * 2) * .13, .2 - t * length, .43 + random() * .1, .13 + random() * .06, (j % 2 ? 1 : -1) * .8, group);
      }
    }
    return group;
  }
  // Poinsettia in a collared terracotta pot (for the desk).
  const poinsettiaPotMat = mat('#c85c32', { roughness: .78, bumpMap: grain, bumpScale: .004 });
  const poinsettiaSoilMat = mat('#2a1d17', { bumpMap: grain, bumpScale: .025 });
  const poinsettiaStemMat = mat('#336124');
  const poinsettiaYellowMat = mat('#ebc81e', { roughness: .45 });
  function poinsettiaLeafTexture(baseColor, midribColor, veinColor) {
    return canvasTexture(128, 256, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, veinColor);
      grad.addColorStop(.48, baseColor);
      grad.addColorStop(.52, baseColor);
      grad.addColorStop(1, veinColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = midribColor;
      ctx.lineWidth = 2.5;
      for (let y = 26; y < h - 14; y += 28) {
        ctx.beginPath();
        ctx.moveTo(w / 2, y);
        ctx.quadraticCurveTo(w * .24, y - 10, 4, y - 24);
        ctx.moveTo(w / 2, y);
        ctx.quadraticCurveTo(w * .76, y - 10, w - 4, y - 24);
        ctx.stroke();
      }
      ctx.fillStyle = midribColor;
      ctx.fillRect(w / 2 - 2, 0, 4, h);
    });
  }
  const poinsettiaGreenMat = mat('#ffffff', {
    map: poinsettiaLeafTexture('#267a2f', '#174f1e', '#1e6325'),
    roughness: .5,
    side: THREE.DoubleSide,
  });
  const poinsettiaRedMat = mat('#ffffff', {
    map: poinsettiaLeafTexture('#e61c24', '#8c0a11', '#b5121a'),
    roughness: .44,
    side: THREE.DoubleSide,
  });
  const poinsettiaLeafGeo = new THREE.PlaneGeometry(2, 2, 10, 14);
  const pLeafPos = poinsettiaLeafGeo.attributes.position;
  for (let i = 0; i < pLeafPos.count; i++) {
    const lx = pLeafPos.getX(i), ly = pLeafPos.getY(i);
    const t = (ly + 1) / 2;
    const taper = Math.pow(Math.sin(t * Math.PI), .72) * (1 - .22 * t);
    const fold = .14 * Math.abs(lx) * taper - .16 * t * t + .06 * Math.sin(t * Math.PI);
    pLeafPos.setXYZ(i, lx * taper, ly + 1, fold);
  }
  poinsettiaLeafGeo.computeVertexNormals();
  function addPoinsettiaLeaf(x, y, z, width, length, rx, ry, rz, material, parent) {
    const mesh = new THREE.Mesh(poinsettiaLeafGeo, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, length, width);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function poinsettiaPot(x, y, z, scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale);
    group.rotation.y = .42;
    room.add(group);
    contactShadow(0, .003, 0, .72, .72, .4, group);
    turned([
      [0, 0], [.175, 0], [.185, .01], [.185, .025], [.172, .032],
      [.172, .038], [.215, .31], [.238, .318], [.245, .335],
      [.245, .382], [.236, .392], [.215, .392], [.205, .375],
      [.20, .34], [.165, .06], [0, .06],
    ], poinsettiaPotMat, 0, 0, 0, group);
    cylinder(.202, .202, .014, poinsettiaSoilMat, 0, .345, 0, group);
    const clusters = [
      { cx: 0, cy: .66, cz: -.05, s: 1.0, tiltX: .15, tiltZ: 0 },
      { cx: -.14, cy: .54, cz: .10, s: .92, tiltX: .38, tiltZ: .22 },
      { cx: .15, cy: .53, cz: .09, s: .90, tiltX: .36, tiltZ: -.24 },
    ];
    for (const c of clusters) {
      tube([[0, .34, 0], [c.cx * .5, .44, c.cz * .5], [c.cx, c.cy, c.cz]], .011, poinsettiaStemMat, group);
    }
    // Lower tier of green pointed leaves framing the rim.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + .2;
      const r = .04 + (i % 2) * .04;
      const ly = .39 + (i % 3) * .05;
      addPoinsettiaLeaf(
        Math.cos(a) * r, ly, Math.sin(a) * r,
        .075, .14 + (i % 2) * .025,
        1.05 + (i % 2) * .2, a, 0,
        poinsettiaGreenMat, group,
      );
    }
    // Three crimson bract rosettes with yellow cyathia centers.
    for (const c of clusters) {
      const rosette = new THREE.Group();
      rosette.position.set(c.cx, c.cy, c.cz);
      rosette.rotation.set(c.tiltX, 0, c.tiltZ);
      rosette.scale.setScalar(c.s);
      group.add(rosette);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + .25;
        addPoinsettiaLeaf(0, 0, 0, .072, .135, 1.18 + (i % 2) * .12, a, 0, poinsettiaRedMat, rosette);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + .65;
        addPoinsettiaLeaf(0, .012, 0, .052, .095, .92, a, 0, poinsettiaRedMat, rosette);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 5) * Math.PI * 2;
        const r = i === 0 ? 0 : .018;
        sphere(.012, poinsettiaYellowMat, Math.cos(a) * r, .022 + (i === 0 ? .005 : 0), Math.sin(a) * r, rosette);
      }
    }
    return group;
  }
  // Owl succulent planters for the window shelf.
  const owlBellyTexture = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d4954a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9c5e23';
    ctx.lineWidth = 3;
    for (let row = 0; row < 10; row++) {
      const y = row * 28;
      const offset = (row % 2) * 16;
      for (let x = -16; x < w + 32; x += 32) {
        ctx.fillStyle = (row + Math.floor(x / 32)) % 2 ? '#df9f54' : '#c9883e';
        ctx.beginPath();
        ctx.arc(x + offset, y, 17, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    }
  });
  const owlBellyMat = mat('#ffffff', { map: owlBellyTexture, bumpMap: owlBellyTexture, bumpScale: .012, roughness: .72 });
  const owlWingMat = mat('#7c4a26', { bumpMap: grain, bumpScale: .012, roughness: .75 });
  const owlLogMat = mat('#5a3b24', { bumpMap: grain, bumpScale: .02, roughness: .85 });
  const owlEyeWhiteMat = mat('#f5f3ee', { roughness: .32 });
  const owlPupilMat = mat('#16181a', { roughness: .2 });
  const owlCatchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const owlBeakMat = mat('#e08a24', { roughness: .48 });
  const owlClawMat = mat('#1e1d1c', { roughness: .45 });
  const succulentMats = ['#6fa35d', '#86b368', '#5e8e4f'].map(c => mat(c, { roughness: .52 }));
  const succulentPetalGeo = new THREE.SphereGeometry(1, 12, 10);
  succulentPetalGeo.scale(.48, 1.0, .22);
  succulentPetalGeo.translate(0, .85, 0);
  const beakGeo = new THREE.ConeGeometry(.026, .055, 16);
  function addSucculentRosette(cx, cy, cz, rScale, parent) {
    const rosette = new THREE.Group();
    rosette.position.set(cx, cy, cz);
    rosette.scale.setScalar(rScale);
    parent.add(rosette);
    const rings = [
      { count: 8, tilt: 1.02, size: .058, y: 0, offset: 0 },
      { count: 6, tilt: .68, size: .046, y: .012, offset: .3 },
      { count: 4, tilt: .32, size: .034, y: .022, offset: .6 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        const a = (i / ring.count) * Math.PI * 2 + ring.offset;
        const petal = new THREE.Mesh(succulentPetalGeo, succulentMats[(i + ring.count) % succulentMats.length]);
        petal.scale.setScalar(ring.size);
        petal.rotation.order = 'YXZ';
        petal.rotation.set(ring.tilt, a, 0);
        petal.position.set(0, ring.y, 0);
        petal.castShadow = true;
        petal.receiveShadow = true;
        rosette.add(petal);
      }
    }
  }
  function owlPlanter(x, y, z, scale = 1, onLog = false) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale);
    group.rotation.y = .18;
    room.add(group);
    contactShadow(0, .003, 0, .62, .56, .38, group);
    const yOff = onLog ? .085 : .025;
    if (onLog) {
      const log = cylinder(.062, .066, .44, owlLogMat, 0, .062, .02, group);
      log.rotation.z = Math.PI / 2;
    }
    turned([
      [0, 0], [.13, 0], [.185, .055], [.21, .16],
      [.198, .27], [.172, .35], [.148, .35], [.138, .28], [0, .28],
    ], owlBellyMat, 0, yOff, 0, group);
    cylinder(.145, .145, .014, poinsettiaSoilMat, 0, yOff + .29, 0, group);
    for (const side of [-1, 1]) {
      const wing = sphere(.125, owlWingMat, side * .182, yOff + .17, -.01, group);
      wing.scale.set(.42, 1.12, .75);
      wing.rotation.z = side * .14;
      const tuft = box(.09, .055, .045, owlWingMat, side * .115, yOff + .335, .11, group, .016);
      tuft.rotation.z = side * -.42;
      const eye = sphere(.066, owlEyeWhiteMat, side * .074, yOff + .265, .172, group);
      eye.scale.set(1, 1, .45);
      const pupil = sphere(.03, owlPupilMat, side * .071, yOff + .265, .196, group);
      pupil.scale.set(1, 1, .5);
      sphere(.009, owlCatchlightMat, side * .063, yOff + .277, .212, group);
      const footZ = onLog ? .125 : .165;
      const footY = onLog ? .122 : .018;
      for (let t = -1; t <= 1; t++) {
        const toe = sphere(.02, owlBeakMat, side * .082 + t * .022, footY, footZ, group);
        toe.scale.set(.85, .8, 1.25);
        sphere(.009, owlClawMat, side * .082 + t * .022, footY - .004, footZ + .022, group);
      }
    }
    const beak = new THREE.Mesh(beakGeo, owlBeakMat);
    beak.position.set(0, yOff + .232, .205);
    beak.rotation.x = Math.PI;
    beak.castShadow = true;
    group.add(beak);
    addSucculentRosette(-.045, yOff + .31, .02, 1.0, group);
    addSucculentRosette(.055, yOff + .315, -.01, .9, group);
    return group;
  }
  box(2.8, .12, .52, wood, -1.95, 4.98, -1.68);
  owlPlanter(-2.8, 5.04, -1.64, .82, false);
  owlPlanter(-1.1, 5.04, -1.64, .85, true);
  stages.set(room.children.length, 2);
  // Shelving: light framing, warm wood boards, two full rows of readable books.
  const shelfX = 1.72;
  for (const x of [.03, 3.4]) {
    box(.095, 4.35, .095, metal, x, 2.18, -.15);
    box(.095, 4.35, .095, metal, x, 2.18, -1.36);
  }
  for (const y of [.22, 1.48, 2.77, 4.13]) box(3.55, .12, 1.35, wood, shelfX, y, -.76);
  box(3.31, 1.07, .85, mat('#5f6653'), 1.72, .82, -.87, room, .025);
  for (const x of [.87, 2.57]) {
    box(1.58, 1, .04, mat('#69705b'), x, .82, -.42, room, .015);
    box(.3, .035, .07, brass, x, 1.14, -.365, room, .014);
  }
  // Hardcover & notebook volumes with articulated hinges and fanned parchment leaves.
  const bookObjects = [];
  const spineFont = "'DM Serif Display', Georgia, serif";
  const spineStyleById = {
    about: {
      textColor: '#241b14',
      ruleColor: 'rgba(242, 217, 162, 0.78)', decoration: 'doubleRule', baseFontSize: 118,
    },
    frontend: {
      textColor: '#241b14',
      ruleColor: 'rgba(242, 232, 210, 0.72)', decoration: 'doubleRule', baseFontSize: 78,
    },
    backend: {
      textColor: '#2e241b',
      ruleColor: 'rgba(53, 42, 32, 0.65)', decoration: 'flower', baseFontSize: 108,
    },
    projects: {
      textColor: '#241b14',
      ruleColor: 'rgba(232, 203, 146, 0.75)', decoration: 'doubleRule', baseFontSize: 102,
    },
    github: {
      textColor: '#241b14',
      ruleColor: 'rgba(238, 241, 245, 0.65)', decoration: 'gitBranch', baseFontSize: 108,
    },
    leetcode: {
      textColor: '#5c4b2a',
      ruleColor: 'rgba(138, 118, 72, 0.85)', decoration: 'band', baseFontSize: 102, coverPatch: '#7d6b41',
    },
    experience: {
      textColor: '#241b14',
      ruleColor: 'rgba(242, 232, 208, 0.72)', decoration: 'doubleRule', baseFontSize: 108,
    },
    education: {
      textColor: '#241b14',
      ruleColor: 'rgba(235, 206, 146, 0.78)', decoration: 'verticalAccent', baseFontSize: 114,
    },
    tools: {
      textColor: '#241b14',
      ruleColor: 'rgba(236, 241, 238, 0.7)', decoration: 'doubleRule', baseFontSize: 104,
    },
    notes: {
      textColor: '#4e3724',
      ruleColor: 'rgba(104, 71, 47, 0.75)', decoration: 'moleskine', baseFontSize: 102,
    },
    resume: {
      textColor: '#241b14',
      ruleColor: 'rgba(238, 240, 243, 0.65)', decoration: 'singleRule', baseFontSize: 104,
    },
    contact: {
      textColor: '#26201c',
      ruleColor: 'rgba(45, 38, 34, 0.25)', decoration: 'clean', baseFontSize: 106, tiltZ: .165,
    },
  };
  const pageTexture = canvasTexture(256, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#f3e7c9'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3 + Math.floor(random() * 4)) {
      ctx.fillStyle = `rgba(116,86,48,${.12 + random() * .16})`;
      ctx.fillRect(0, y, w, 1);
    }
  });
  const pageEdges = mat('#fbf3df', { map: pageTexture, roughness: .92 });
  const paper = mat('#f2e4c4', { roughness: .94 });
  const innerPageTexture = canvasTexture(512, 768, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#dfd0ae'); grad.addColorStop(.12, '#fbf3df'); grad.addColorStop(.92, '#faf0d6'); grad.addColorStop(1, '#e6d6b4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    // Subtle spine binding notches and corner flourishes matching the open-book spread.
    ctx.strokeStyle = '#734a28'; ctx.lineWidth = 3;
    for (let y = 52; y < h - 42; y += 44) {
      ctx.beginPath(); ctx.arc(10, y, 8, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(138,108,74,0.45)'; ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, w - 44, h - 44);
  });
  const innerPageMat = mat('#ffffff', { map: innerPageTexture, roughness: .9 });
  const titleTexturesToRefresh = [];
  const builtShelves = new Set();
  function buildShelf(shelfPage) {
    if (builtShelves.has(shelfPage)) return;
    builtShelves.add(shelfPage);
    books.slice(shelfPage * BOOKS_PER_SHELF, (shelfPage + 1) * BOOKS_PER_SHELF).forEach((book, index) => {
    const row = index < 6 ? 0 : 1, column = index % 6;
    const style = spineStyleById[book.id] || {
      textColor: '#241b14',
      ruleColor: 'rgba(243, 231, 207, 0.7)', decoration: 'doubleRule', baseFontSize: 82,
    };
    const widthsByRow = [
      [.42, .51, .37, .49, .44, .48],
      [.40, .48, .42, .38, .44, .42],
    ];
    const heightsByRow = [
      [1.07, 1.12, 1.00, 1.09, 1.06, 1.04],
      [1.08, 1.08, 1.00, .94, .99, .98],
    ];
    const width = widthsByRow[row][column];
    const height = heightsByRow[row][column];
    const baseTiltZ = style.tiltZ || 0;
    const group = new THREE.Group();
    const xOffsetsByRow = [
      [.27, .79, 1.29, 1.78, 2.31, 2.84],
      [.26, .76, 1.27, 1.73, 2.20, 2.77],
    ];
    const x = xOffsetsByRow[row][column];
    const base = row === 0 ? 2.84 : 1.55;
    group.position.set(x, base + height / 2 + (baseTiltZ ? .02 : 0), -.67);
    stages.set(room.children.length, 4 + column + row);
    group.userData.baseX = x;
    group.userData.baseY = group.position.y;
    room.add(group);
    const pivot = new THREE.Group();
    pivot.rotation.z = baseTiltZ;
    group.add(pivot);
    const cover = mat(book.color, { bumpMap: fabric, bumpScale: .006, roughness: .64 });
    const coverShadeColor = new THREE.Color(book.color).multiplyScalar(.82).getStyle();
    const coverEdge = mat(coverShadeColor, { bumpMap: fabric, bumpScale: .006, roughness: .68 });
    // Right/back cover board and main cream page block.
    const backCover = box(.028, height, .86, coverEdge, width / 2 - .014, 0, 0, pivot, .014);
    backCover.castShadow = true;
    const pageThickness = width - .082;
    box(pageThickness, height - .05, .79, [innerPageMat, pageEdges, paper, paper, pageEdges, pageEdges], .01, 0, -.02, pivot);
    // Clean hardcover front cover texture (visible on hover tilt & opening swing).
    const frontCoverTex = canvasTexture(256, 384, (ctx, w, h) => {
      ctx.fillStyle = book.color; ctx.fillRect(0, 0, w, h);
      const shade = ctx.createLinearGradient(0, 0, w, 0);
      shade.addColorStop(0, 'rgba(0,0,0,0.12)'); shade.addColorStop(.15, 'rgba(255,255,255,0.04)'); shade.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
      if (style.coverPatch) {
        ctx.fillStyle = style.coverPatch;
        ctx.fillRect(w * .28, h * .18, w * .44, h * .28);
      }
      if (style.decoration === 'moleskine') {
        ctx.fillStyle = '#5c3c27';
        ctx.fillRect(w * .72, 0, 22, h);
      } else {
        ctx.strokeStyle = style.ruleColor; ctx.lineWidth = 2;
        ctx.strokeRect(18, 18, w - 36, h - 36);
      }
      ctx.fillStyle = style.textColor; ctx.textAlign = 'center';
      ctx.font = `600 18px ${spineFont}`;
      const words = book.title.split(' ').slice(0, 3);
      words.forEach((word, idx) => ctx.fillText(word.slice(0, 14), w / 2, 110 + idx * 24));
    });
    const frontCoverArt = mat('#ffffff', { map: frontCoverTex, bumpMap: fabric, bumpScale: .005, roughness: .58 });
    const frontPivot = new THREE.Group();
    frontPivot.position.set(-width / 2 + .018, 0, .40);
    pivot.add(frontPivot);
    const frontBevel = style.decoration === 'moleskine' ? .02 : .014;
    box(.028, height, .85, [innerPageMat, frontCoverArt, coverEdge, coverEdge, coverEdge, coverEdge], 0, 0, -.42, frontPivot, frontBevel);
    // Five articulated parchment fan leaves that fan out smoothly between the cover and page block.
    const leafCount = 5;
    const leafPivots = [];
    const leafGeo = new THREE.PlaneGeometry(.77, height - .06);
    const leafMat = new THREE.MeshStandardMaterial({ map: innerPageTexture, roughness: .9, side: THREE.DoubleSide });
    for (let i = 0; i < leafCount; i++) {
      const lp = new THREE.Group();
      lp.position.set(-width / 2 + .034 + i * .005, 0, .375);
      pivot.add(lp);
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.rotation.y = Math.PI / 2;
      leaf.position.set(0, 0, -.385);
      lp.add(leaf);
      leafPivots.push(lp);
    }
    // Unified cloth/hardcover spine with subtle curvature, paper grain, and per-book detailing.
    const tex = canvasTexture(512, 1536, (ctx, w, h) => {
      ctx.scale(2, 2); w /= 2; h /= 2;
      ctx.fillStyle = book.color; ctx.fillRect(0, 0, w, h);
      for (let j = 0; j < 7000; j++) { ctx.fillStyle = `rgba(255,255,255,${random() * .035})`; ctx.fillRect(random() * w, random() * h, 1, 2); }
      const shade = ctx.createLinearGradient(0, 0, w, 0);
      shade.addColorStop(0, '#00000030'); shade.addColorStop(.18, '#ffffff14'); shade.addColorStop(.82, '#ffffff00'); shade.addColorStop(1, '#00000036');
      ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = style.ruleColor; ctx.lineWidth = 2.5;
      const drawRule = yy => { ctx.beginPath(); ctx.moveTo(18, yy); ctx.lineTo(w - 18, yy); ctx.stroke(); };
      if (style.decoration === 'doubleRule') {
        for (const yy of [58, 70, h - 70, h - 58]) drawRule(yy);
      } else if (style.decoration === 'singleRule') {
        for (const yy of [64, h - 64]) drawRule(yy);
      } else if (style.decoration === 'verticalAccent') {
        for (const yy of [58, 70, h - 70, h - 58]) drawRule(yy);
        ctx.beginPath(); ctx.moveTo(w / 2, h - 138); ctx.lineTo(w / 2, h - 92); ctx.stroke();
      } else if (style.decoration === 'flower') {
        for (const yy of [64, h - 64]) drawRule(yy);
        ctx.save();
        ctx.translate(w / 2, h - 106);
        ctx.strokeStyle = style.textColor; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.stroke();
        for (let p = 0; p < 8; p++) {
          const a = (p * Math.PI) / 4;
          ctx.beginPath(); ctx.arc(Math.cos(a) * 14, Math.sin(a) * 14, 5.5, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      } else if (style.decoration === 'gitBranch') {
        for (const yy of [64, h - 64]) drawRule(yy);
        ctx.save();
        ctx.translate(w / 2, h - 106);
        ctx.strokeStyle = style.textColor; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -10); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 4); ctx.quadraticCurveTo(0, -6, 11, -10); ctx.stroke();
        for (const [cx, cy] of [[0, 14], [0, -12], [11, -11]]) {
          ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      } else if (style.decoration === 'band') {
        ctx.fillStyle = style.ruleColor;
        ctx.fillRect(0, h - 98, w, 46);
      } else if (style.decoration === 'moleskine') {
        ctx.fillStyle = '#5c3c27';
        ctx.fillRect(0, 0, w, 18); ctx.fillRect(0, h - 18, w, 18);
      } else if (style.decoration === 'clean') {
        ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2;
        ctx.strokeRect(12, 12, w - 24, h - 24);
      }
    });
    const spineMaterial = mat('#ffffff', { map: tex, bumpMap: fabric, bumpScale: .005, roughness: .56 });
    const spinePivot = new THREE.Group();
    spinePivot.position.set(-width / 2 + .018, 0, .40);
    pivot.add(spinePivot);
    const spine = box(width, height, .068, [coverEdge, coverEdge, coverEdge, coverEdge, spineMaterial, coverEdge], width / 2 - .018, 0, .02, spinePivot, .03);
    const titleOpts = {
      fontFamily: spineFont,
      fontWeight: 400,
      fillStyle: style.textColor,
      strokeStyle: style.textColor,
      lineWidth: 1.3,
      baseFontSize: style.baseFontSize,
    };
    const titleW = Math.round(1536 * width / height), titleH = 1536;
    const titleCanvas = document.createElement('canvas');
    titleCanvas.width = titleW; titleCanvas.height = titleH;
    const drawTitle = () => {
      const ctx = titleCanvas.getContext('2d');
      ctx.clearRect(0, 0, titleW, titleH);
      ctx.save();
      ctx.scale(2, 2);
      drawSpineTitle(ctx, book.title, titleW / 2, titleH / 2, titleOpts);
      ctx.restore();
    };
    drawTitle();
    const titleTexture = new THREE.CanvasTexture(titleCanvas);
    titleTexture.colorSpace = THREE.SRGBColorSpace;
    titleTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    titleTexturesToRefresh.push(() => { drawTitle(); titleTexture.needsUpdate = true; });
    // Matte ink follows the room lighting along with the cloth cover.
    const titleLabel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat('#ffffff', {
      map: titleTexture, transparent: true, roughness: 1, depthWrite: false,
    }));
    titleLabel.position.set(width / 2 - .018, 0, .059);
    spinePivot.add(titleLabel);
    if (style.decoration === 'moleskine') {
      const strapMat = mat('#5c3c27', { roughness: .75 });
      // Vertical elastic band visible on top/bottom edges of the notebook.
      box(.022, height + .008, .12, strapMat, width * .32, 0, -.04, pivot, .004);
      // Pen loop / tab sticking out on the right edge of the spine.
      box(.045, .07, .03, strapMat, width / 2 + .015, -.05, .28, pivot, .008);
      // Hanging brown bookmark ribbon.
      const ribbon = box(.032, .14, .012, strapMat, -.02, -height / 2 - .04, .06, pivot);
      ribbon.rotation.z = -.18;
    }
    bookObjects.push({
      group, pivot, spine, spinePivot, frontPivot, leafPivots,
      width, height, row, column, baseTiltZ,
      baseX: x, baseZ: -.67, baseY: group.position.y,
      openProgress: 0, book, shelfPage,
    });
    });
  }
  buildShelf(0);
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      titleTexturesToRefresh.forEach(fn => fn());
      requestRender();
    });
  }
  stages.set(room.children.length, 8);
  // Objects above the shelf are decorative only.
  // A pair of tapered clay pots with rolled rims and dense, low foliage.
  const shelfClay = mat('#c56a43', { roughness: .92, bumpMap: grain, bumpScale: .006 });
  const bloomGeometry = new THREE.SphereGeometry(1, 10, 7);
  const bloomMaterial = mat('#ffffff', { roughness: .9 });
  function shelfFlowers(x, z, lavender) {
    const pot = new THREE.Group();
    pot.position.set(x, 4.19, z);
    room.add(pot);
    contactShadow(0, .003, 0, .84, .84, .48, pot);
    turned([[0, 0], [.19, 0], [.205, .015], [.273, .38], [.293, .387],
      [.298, .435], [.29, .45], [.266, .45], [.257, .438], [.25, .38]],
      shelfClay, 0, 0, 0, pot);
    cylinder(.257, .25, .025, poinsettiaSoilMat, 0, .402, 0, pot);

    // Batch the small leaves, petals and flower centers in one draw per pot.
    const count = lavender ? 23 : 12;
    const parts = new THREE.InstancedMesh(bloomGeometry, bloomMaterial, 70 + count * 6);
    parts.castShadow = parts.receiveShadow = true;
    pot.add(parts);
    const piece = new THREE.Object3D();
    let index = 0;
    function place(color) {
      piece.updateMatrix();
      parts.setMatrixAt(index, piece.matrix);
      parts.setColorAt(index++, new THREE.Color(color));
    }
    for (let i = 0; i < 70; i++) {
      const angle = i * 2.4, r = .23 * Math.sqrt(i / 70);
      piece.position.set(r * Math.cos(angle), .59 - .45 * r + .035 * Math.sin(i), r * Math.sin(angle));
      piece.rotation.set(0, -angle, .3 + .65 * Math.cos(i), 'YXZ');
      piece.scale.set(.115, .026, lavender ? .032 : .068);
      place(['#527730', '#759a42', '#3e662c', '#91ad4e'][i % 4]);
    }
    const colors = lavender ? ['#ab90ed', '#d4baff', '#9770da'] : ['#ff82a4', '#ffbac7', '#ed527d'];
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, r = .29 * Math.sqrt(i / count);
      const dx = r * Math.cos(a), dz = r * Math.sin(a);
      const y = (lavender ? .78 : .88) - r * .55 + .068 * Math.sin(i * 4);
      tube([[dx * .52, .41, dz * .52], [dx * .8, .56, dz * .8], [dx, y, dz]], .006, stemMat, pot);
      const size = lavender ? .034 : .058;
      const head = new THREE.Object3D();
      head.position.set(dx, y, dz);
      head.rotation.set(-.65 + .42 * Math.sin(a), .38 + .7 * Math.cos(a), a);
      for (let j = 0; j < 5; j++) {
        const angle = j * Math.PI * 2 / 5;
        piece.rotation.copy(head.rotation);
        piece.rotateZ(angle);
        piece.position.copy(head.position);
        piece.translateY(size * .76);
        piece.scale.set(size * .58, size * .85, size * .32);
        place(colors[i % colors.length]);
      }
      piece.position.copy(head.position);
      piece.translateZ(size * .26);
      piece.scale.setScalar(size * .39);
      place('#ffce66');
    }
  }
  shelfFlowers(.48, -.67, false);
  shelfFlowers(1.15, -.81, true);
  for (let i = 0; i < 3; i++) {
    const b = box(.83 + i * .07, .12, .65, mat(['#9f704e', '#435f59', '#c1ac83'][i]), 2.12, 4.25 + i * .13, -.77, room, .012); b.rotation.y = i % 2 ? -.06 : .04;
    box(.73 + i * .07, .065, .02, white, 2.12, 4.25 + i * .13, -.435);
  }
  turned([[0, 0], [.13, 0], [.16, .025], [.185, .09], [.2, .22], [.187, .34],
    [.15, .43], [.09, .49], [.075, .54], [.075, .65], [.07, .665], [.055, .665],
    [.052, .64], [.052, .55]], ivory, 3.02, 4.195, -.83);
  cylinder(.052, .052, .008, mat('#786f5f'), 3.02, 4.72, -.83);
  stages.set(room.children.length, 3);
  // Desk and drawers, following the reference's timber desktop and dark cabinetry.
  box(3.55, .14, 1.68, wood, -1.78, 1.66, .67, room, .045);
  for (const x of [-3.12, -.47]) {
    contactShadow(x, .034, .7, 1.05, 1.7, .45);
    box(.7, 1.5, 1.33, dark, x, .8, .7, room, .025);
    for (let i = 0; i < 3; i++) {
      box(.64, .44, .04, mat('#414941'), x, .37 + i * .46, 1.38, room, .012);
      box(.28, .035, .045, metal, x, .49 + i * .46, 1.415, room, .012);
    }
  }
  stages.set(room.children.length, 5);
  // Monitor with a custom illustrated woodland wallpaper.
  const wallpaper = document.createElement('canvas');
  const screenTex = canvasTexture(1536, 900, (ctx, w, h) => {
    ctx.scale(1.5, 1.5); w /= 1.5; h /= 1.5;
    const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#b8cdb6'); sky.addColorStop(1, '#445f53'); ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef0d4'; ctx.beginPath(); ctx.arc(w * .7, h * .29, 68, 0, Math.PI * 2); ctx.fill();
    for (let layer = 0; layer < 4; layer++) {
      ctx.fillStyle = ['#91ac91', '#6f917d', '#456f60', '#294d44'][layer];
      ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += 20) ctx.lineTo(x, h * (.5 + layer * .1) + Math.sin(x * .007 + layer * 2) * 55); ctx.lineTo(w, h); ctx.fill();
      for (let i = 0; i < 15; i++) { const x = random() * w, y = h * (.53 + layer * .1) + Math.sin(x * .007 + layer * 2) * 55, size = 45 + random() * 90; ctx.beginPath(); ctx.moveTo(x, y - size); ctx.lineTo(x - size * .23, y + 20); ctx.lineTo(x + size * .23, y + 20); ctx.fill(); }
    }
    // Keep the caption separate in the expanded view so it survives portrait cropping.
    wallpaper.width = ctx.canvas.width;
    wallpaper.height = ctx.canvas.height;
    wallpaper.getContext('2d').drawImage(ctx.canvas, 0, 0);
    wallpaper.setAttribute('aria-hidden', 'true');
    ctx.fillStyle = '#ffffffdd'; ctx.font = '20px monospace'; ctx.fillText('make something meaningful.', 36, h - 40);
  });
  const desktopGroup = new THREE.Group(); room.add(desktopGroup);
  const screenMaterial = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: '#ffffff',
    emissiveIntensity: 1,
    roughness: .22,
    metalness: .08,
  });
  const screenOnColor = new THREE.Color('#ffffff');
  const screenOffColor = new THREE.Color('#101513');
  box(1.83, 1.12, .1, dark, -1.76, 2.5, .11, desktopGroup, .035);
  const screen = box(1.69, .96, .014, screenMaterial, -1.76, 2.52, .17, desktopGroup);
  // Cool light from the display falls across the keyboard and desktop.
  // Place the emitter just in front of the glass so the monitor cannot block it.
  const monitorLight = new THREE.SpotLight('#b8e7df', .35, 4, Math.PI * .43, 1, 2);
  monitorLight.position.set(-1.76, 2.52, .205);
  monitorLight.target.position.set(-1.76, 1.74, 1.15);
  monitorLight.castShadow = true;
  monitorLight.shadow.mapSize.set(1024, 1024);
  monitorLight.shadow.camera.near = .04;
  monitorLight.shadow.camera.far = 4;
  monitorLight.shadow.bias = -.0001;
  monitorLight.shadow.normalBias = .008;
  monitorLight.shadow.radius = 2;
  scene.add(monitorLight, monitorLight.target);
  box(.09, .3, .09, metal, -1.76, 1.92, .11, desktopGroup);
  box(.65, .04, .36, metal, -1.76, 1.76, .18, desktopGroup, .02);
  box(2.03, .018, .66, mat('#41483f'), -1.68, 1.743, .96, room, .06);
  box(1.14, .045, .36, dark, -1.88, 1.78, .95, room, .02);
  const keycap = mat('#b6beb0', { roughness: .62 });
  const accentKeycap = mat('#738d7b', { roughness: .62 });
  for (let row = 0; row < 4; row++) for (let col = 0; col < 13; col++) {
    if (row === 3 && col > 2 && col < 9) continue;
    box(.069, .018, .057, col === 0 || col === 12 ? accentKeycap : keycap, -2.39 + col * .082, 1.815, .82 + row * .079, room, .007);
  }
  box(.48, .018, .057, keycap, -1.939, 1.815, 1.057, room, .007);
  const mouse = sphere(.13, dark, -.94, 1.79, .98); mouse.scale.set(.6, .34, 1);
  poinsettiaPot(-.4, 1.74, .04, .54);
  poinsettiaPot(-3.15, 1.74, .13, .55);
  stages.set(room.children.length, 6);
  // Warm articulated desk lamp.
  const lampGroup = new THREE.Group(); room.add(lampGroup);
  cylinder(.19, .2, .04, metal, -2.98, 1.75, .91, lampGroup);
  tube([[-2.98, 1.78, .91], [-3.05, 2.3, .91], [-2.77, 2.69, .75], [-2.58, 2.65, .7]], .026, brass, lampGroup);
  const lampHead = new THREE.Group();
  lampHead.position.set(-2.58, 2.57, .7);
  const beamDirection = new THREE.Vector3(.35, -1, .18).normalize();
  lampHead.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamDirection);
  lampGroup.add(lampHead);
  // An open shade lets the light leave through the aperture instead of a solid cap.
  const shadeGeometry = new THREE.CylinderGeometry(.08, .23, .23, 32, 1, true);
  const shade = new THREE.Mesh(shadeGeometry, mat('#c6a165', { metalness: .65, roughness: .3, side: THREE.DoubleSide }));
  shade.castShadow = true; shade.receiveShadow = true; lampHead.add(shade);
  const shadeLining = new THREE.Mesh(
    new THREE.CylinderGeometry(.074, .224, .225, 32, 1, true),
    mat('#eadcb7', { side: THREE.BackSide, roughness: .6, emissive: '#ffcf84', emissiveIntensity: .45 }),
  );
  shadeLining.receiveShadow = true; lampHead.add(shadeLining);
  const bulbMaterial = mat('#ffe7ad', { emissive: '#ffd287', emissiveIntensity: 4 });
  const bulb = sphere(.065, bulbMaterial, 0, -.09, 0, lampHead);
  // The emitting bulb must not shadow its own light.
  bulb.castShadow = false;
  lampHead.updateWorldMatrix(true, false);
  const aperture = lampHead.localToWorld(new THREE.Vector3(0, -.155, 0));
  const lamp = new THREE.SpotLight('#ffd49b', 9, 6.5, Math.PI * .31, .85, 2);
  lamp.position.copy(aperture);
  lamp.target.position.copy(aperture).add(beamDirection);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = .04;
  lamp.shadow.camera.far = 6.5;
  lamp.shadow.bias = -.0001;
  lamp.shadow.normalBias = .012;
  lamp.shadow.radius = 2;
  scene.add(lamp, lamp.target);
  const glowTexture = canvasTexture(64, 64, (ctx) => {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#ffe3a570'); gradient.addColorStop(.25, '#ffd28a28'); gradient.addColorStop(1, '#ffd28a00');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
  });
  const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  lampGlow.position.copy(aperture); lampGlow.scale.set(.5, .5, 1); room.add(lampGlow);
  const warmLight = new THREE.Color('#ffd49b'), coolingLight = new THREE.Color('#ff9e46');
  const unlitBulb = new THREE.Color('#b9b3a4'), litBulb = new THREE.Color('#ffe7ad');
  // A small thermal lag models a filament warming and cooling, without flicker.
  let lampLevel = 1, lampTarget = 1;
  const viewToLamp = camera.position.clone().sub(aperture).normalize();
  const glowVisibility = THREE.MathUtils.smoothstep(viewToLamp.dot(beamDirection), -.25, .5);
  function updateLamp(delta) {
    if (reducedMotion.matches) lampLevel = lampTarget;
    else {
      const responseTime = lampTarget > lampLevel ? .075 : .11;
      lampLevel = THREE.MathUtils.lerp(lampTarget, lampLevel, Math.exp(-delta / responseTime));
      if (Math.abs(lampLevel - lampTarget) < .001) lampLevel = lampTarget;
    }
    // Inverse-square distance decay and a feathered cone are handled by SpotLight.
    const power = lampLevel * lampLevel;
    lamp.intensity = 9 * power;
    lamp.color.copy(coolingLight).lerp(warmLight, lampLevel);
    bulbMaterial.emissive.copy(lamp.color);
    bulbMaterial.emissiveIntensity = 4 * power;
    shadeLining.material.emissiveIntensity = .45 * power;
    bulbMaterial.color.copy(unlitBulb).lerp(litBulb, lampLevel);
    lampGlow.material.color.copy(lamp.color);
    lampGlow.material.opacity = power * glowVisibility;
    lampGlow.scale.setScalar(.3 + .2 * lampLevel);
    lampGlow.visible = lampLevel > 0;
    // Keep the shadow-casting light in the shader as it fades, avoiding recompilation.
  }
  updateLamp(0);
  // Mug, notebook, and pencil.
  cylinder(.14, .14, .009, darkWood, -2.77, 1.738, 1.2);
  turned([[0, 0], [.075, 0], [.09, .012], [.098, .04], [.105, .18], [.102, .202],
    [.095, .208], [.087, .202], [.085, .18], [.077, .035], [0, .035]], ivory, -2.77, 1.747, 1.2);
  cylinder(.085, .085, .005, mat('#4a3426'), -2.77, 1.935, 1.2);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(.07, .017, 16, 40), ivory); handle.position.set(-2.66, 1.85, 1.2); handle.castShadow = true; room.add(handle);
  const mugRim = new THREE.Mesh(new THREE.TorusGeometry(.096, .009, 12, 48), ivory);
  mugRim.rotation.x = Math.PI / 2; mugRim.position.set(-2.77, 1.952, 1.2); room.add(mugRim);
  box(.4, .045, .53, mat('#ab7459'), -.35, 1.77, 1.08, room, .008);
  const pencil = cylinder(.013, .013, .43, brass, -.33, 1.81, 1.08); pencil.rotation.z = Math.PI / 2; pencil.rotation.y = -.4;
  stages.set(room.children.length, 1);
  // Framed botanical print on the side wall.
  const artTexture = canvasTexture(900, 1260, (ctx, w, h) => {
    ctx.scale(3, 3); w /= 3; h /= 3;
    ctx.fillStyle = '#e5dcc0'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#5c6845'; ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) { const x = 70 + i * 78; ctx.beginPath(); ctx.moveTo(x, 350); ctx.quadraticCurveTo(x - 22, 220, x + 10, 90 + i * 30); ctx.stroke(); for (let j = 0; j < 6; j++) { ctx.fillStyle = ['#657449', '#8e9968', '#475e3c'][i]; ctx.beginPath(); ctx.ellipse(x + (j % 2 ? 15 : -15), 130 + j * 33, 12, 27, j % 2 ? .7 : -.7, 0, Math.PI * 2); ctx.fill(); } }
    ctx.fillStyle = '#80785e'; ctx.font = '12px Georgia'; ctx.textAlign = 'center'; ctx.fillText('F L O R A  /  S T U D Y  N ° 0 1', w / 2, 392);
  });
  const frame = new THREE.Group(); frame.position.set(-3.66, 3.18, .48); frame.rotation.y = Math.PI / 2; room.add(frame);
  box(1.02, 1.4, .07, darkWood, 0, 0, 0, frame);
  box(.89, 1.27, .012, mat('#ffffff', { map: artTexture }), 0, 0, .045, frame);
  stages.set(room.children.length, 4);
  // Small floor plant and woven rug anchor the open edge of the room.
  plant(2.9, .05, 1.75, 1.25);
  const rugMaterial = mat('#c1b393', { bumpMap: fabric, bumpScale: .025, roughness: 1 });
  box(2.95, .025, 1.38, rugMaterial, -.4, .055, 1.7, room, .01);
  const rugThread = mat('#d3c7ac', { bumpMap: fabric, bumpScale: .015, roughness: 1 });
  for (let i = 0; i < 32; i++) box(.016, .004, 1.26, rugThread, -1.8 + i * .09, .07, 1.7);
  for (let i = 0; i < 44; i++) for (const z of [.97, 2.43]) {
    box(.013, .012, .12, rugThread, -1.82 + i * .066, .055, z, room, .004);
  }
  stages.set(room.children.length, 7);
  // TTRacing-style red gaming chair with Luffy X-scar backrest, pillows, armrests, and 5-star caster base.
  contactShadow(-1.6, .073, 2.05, 1.45, 1.25, .48);
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-1.6, .068, 2.05);
  chairGroup.rotation.y = -.82;
  room.add(chairGroup);
  const chairRed = new THREE.MeshPhysicalMaterial({
    color: '#cc2c2c', bumpMap: fabric, bumpScale: .009, roughness: .84, sheen: .35, sheenColor: '#f06060', sheenRoughness: .85,
  });
  const chairDarkRed = new THREE.MeshPhysicalMaterial({
    color: '#9b1e22', bumpMap: fabric, bumpScale: .009, roughness: .86, sheen: .3, sheenColor: '#d94848', sheenRoughness: .88,
  });
  const chairBlue = mat('#2a4d87', { bumpMap: fabric, bumpScale: .006, roughness: .7 });
  const chairBlack = mat('#1f2126', { roughness: .48, metalness: .15 });
  const chairBackTex = canvasTexture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#cc2c2c'; ctx.fillRect(0, 0, w, h);
    const shade = ctx.createLinearGradient(0, 0, w, 0);
    shade.addColorStop(0, 'rgba(0,0,0,0.16)'); shade.addColorStop(.2, 'rgba(255,255,255,0.04)');
    shade.addColorStop(.8, 'rgba(255,255,255,0.02)'); shade.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
    // Subtle vertical panel stitching lines.
    ctx.strokeStyle = 'rgba(110,16,18,0.45)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w * .22, 60); ctx.lineTo(w * .22, h - 60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * .78, 60); ctx.lineTo(w * .78, h - 60); ctx.stroke();
    // Iconic X-shaped scar motif in the center of the backrest.
    ctx.save();
    ctx.translate(w / 2, h * .44);
    ctx.strokeStyle = '#751216'; ctx.lineWidth = 22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-78, -82); ctx.lineTo(78, 82); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(78, -82); ctx.lineTo(-78, 82); ctx.stroke();
    ctx.lineWidth = 10; ctx.strokeStyle = '#5a0c10';
    for (const [sx, sy] of [[-46, -48], [46, -48], [-46, 48], [46, 48]]) {
      ctx.beginPath(); ctx.moveTo(sx - 12, sy + 12); ctx.lineTo(sx + 12, sy - 12); ctx.stroke();
    }
    ctx.restore();
  });
  const chairBackMat = mat('#ffffff', { map: chairBackTex, bumpMap: fabric, bumpScale: .008, roughness: .8 });
  // 5-star caster base and gas-lift column.
  cylinder(.09, .10, .10, chairBlack, 0, .14, 0, chairGroup);
  cylinder(.042, .052, .52, chairBlack, 0, .42, 0, chairGroup);
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    const arm = new THREE.Group();
    arm.rotation.y = angle;
    chairGroup.add(arm);
    const spoke = box(.055, .042, .48, chairBlack, 0, .11, .24, arm, .014);
    spoke.rotation.x = .10;
    // Vertical caster stem and twin-wheel caster at the tip of each spoke.
    cylinder(.014, .014, .05, chairBlack, 0, .065, .46, arm);
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .026, 20), chairBlack);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * .024, .045, .46);
      wheel.castShadow = true;
      arm.add(wheel);
    }
  }
  // Under-seat tilt mechanism and adjustment paddles.
  box(.28, .08, .32, chairBlack, 0, .68, .02, chairGroup, .015);
  box(.03, .02, .22, chairBlack, .18, .65, -.05, chairGroup, .006).rotation.z = -.2;
  box(.03, .02, .22, chairBlack, -.18, .65, -.05, chairGroup, .006).rotation.z = .2;
  // Contoured seat cushion with raised bolsters and blue trim.
  box(.76, .14, .76, chairRed, 0, .77, 0, chairGroup, .05);
  for (const side of [-1, 1]) {
    const bolster = box(.13, .17, .74, chairRed, side * .37, .81, .01, chairGroup, .05);
    bolster.rotation.z = side * -.14;
    box(.035, .06, .66, chairBlue, side * .41, .76, .01, chairGroup, .01);
    // 4D armrest post and padded top.
    const post = box(.06, .39, .08, chairBlack, side * .47, .96, .02, chairGroup, .015);
    post.rotation.z = side * -.05;
    box(.12, .048, .44, chairBlack, side * .48, 1.16, -.03, chairGroup, .018);
  }
  // High-back racing backrest with side bolsters, headrest pillow, and lumbar cushion.
  const backGroup = new THREE.Group();
  backGroup.position.set(0, .79, .33);
  backGroup.rotation.x = .14;
  chairGroup.add(backGroup);
  box(.72, 1.38, .15, [chairRed, chairRed, chairRed, chairRed, chairRed, chairBackMat], 0, .69, 0, backGroup, .06);
  box(.64, 1.22, .05, chairBlack, 0, .67, .07, backGroup, .03);
  for (const side of [-1, 1]) {
    const wing = box(.14, 1.24, .16, chairRed, side * .36, .66, -.04, backGroup, .05);
    wing.rotation.y = side * -.26;
    const bluePiping = box(.03, .72, .06, chairBlue, side * .41, .42, -.02, backGroup, .01);
    bluePiping.rotation.y = side * -.26;
  }
  // Headrest pillow + elastic strap and lumbar support cushion.
  box(.42, .22, .11, chairDarkRed, 0, 1.20, -.10, backGroup, .045);
  box(.74, .04, .17, chairBlack, 0, 1.20, 0, backGroup, .01);
  box(.50, .28, .13, chairDarkRed, 0, .24, -.11, backGroup, .05);
  // Soft studio illumination and late-afternoon sunlight.
  const ambient = new THREE.AmbientLight('#fff2d4', .5); scene.add(ambient);
  const hemisphere = new THREE.HemisphereLight('#f5f0d8', '#8b8872', 1.25); scene.add(hemisphere);
  const sunlight = new THREE.DirectionalLight('#ffe7bd', 2.6);
  sunlight.position.set(-3, 8, 5); sunlight.castShadow = true;
  sunlight.target.position.set(0, 2, 0);
  const shadowSize = Math.min(renderer.capabilities.maxTextureSize, 2048);
  sunlight.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sunlight.shadow.camera, { left: -5.8, right: 5.8, top: 5.4, bottom: -5, near: .5, far: 20 });
  sunlight.shadow.normalBias = .018; sunlight.shadow.bias = -.00008;
  sunlight.shadow.radius = 3;
  scene.add(sunlight, sunlight.target);
  const fill = new THREE.DirectionalLight('#edf2df', .85); fill.position.set(5, 4, 3); scene.add(fill);
  let desktopLevel = 1, desktopTarget = 1;
  function updateDaylight() {
    // Indirect daylight falls with the opening; a little light filters through the linen.
    const opening = 1 - curtainLevel;
    scene.environmentIntensity = (night ? .1 : .28) * (.35 + .65 * opening);
    ambient.intensity = (night ? .22 : .5) * (.3 + .7 * opening);
    hemisphere.intensity = (night ? .5 : 1.25) * (.22 + .78 * opening);
    sunlight.intensity = (night ? .45 : 2.6) * (.06 + .94 * opening);
    fill.intensity = (night ? .3 : .85) * (.3 + .7 * opening);
    sunPatch.opacity = night ? 0 : .15 * opening * opening;
    // The screen's spill becomes more apparent as daylight fades, independently of the lamp.
    const daylight = (night ? .16 : 1) * (.12 + .88 * opening);
    monitorLight.intensity = (.35 + 5 * (1 - daylight)) * (desktopLevel * desktopLevel);
  }
  function updateDesktop(delta) {
    if (desktopLevel === desktopTarget) return;
    if (reducedMotion.matches) desktopLevel = desktopTarget;
    else {
      const responseTime = desktopTarget > desktopLevel ? .08 : .1;
      desktopLevel = THREE.MathUtils.lerp(desktopTarget, desktopLevel, Math.exp(-delta / responseTime));
      if (Math.abs(desktopLevel - desktopTarget) < .001) desktopLevel = desktopTarget;
    }
    const power = desktopLevel * desktopLevel;
    screenMaterial.emissiveIntensity = power;
    screenMaterial.color.copy(screenOffColor).lerp(screenOnColor, desktopLevel);
    updateDaylight();
  }
  function updateCurtains(delta) {
    if (curtainLevel === curtainTarget) return;
    curtainLevel = reducedMotion.matches ? curtainTarget
      : THREE.MathUtils.lerp(curtainTarget, curtainLevel, Math.exp(-delta / .24));
    if (Math.abs(curtainLevel - curtainTarget) < .002) curtainLevel = curtainTarget;
    positionCurtains();
    updateDaylight();
  }
  // A feathered grounding shadow avoids projecting the cutaway walls across the page.
  contactShadow(0, -.245, .25, 11.5, 7.5, .45, scene);

  let activeBook = null, openBookId = null, frameId, previousFrameTime = 0, lastShadowUpdate = 0;
  const hits = document.getElementById('book-targets');
  const lampHit = document.getElementById('lamp-toggle');
  const desktopHit = document.getElementById('desktop-toggle');
  const curtainHit = document.getElementById('curtain-toggle');
  const curtainRaycaster = new THREE.Raycaster();
  const curtainPointer = new THREE.Vector2();
  const curtainPanels = curtains.map(({ panel }) => panel);
  function hitsCurtain(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    curtainPointer.set((event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2);
    curtainRaycaster.setFromCamera(curtainPointer, camera);
    if (!curtainRaycaster.intersectObjects(curtainPanels, false).length) return false;
    // Furniture and plants in front of the fabric should keep their own hit area.
    const nearest = curtainRaycaster.intersectObjects(room.children, true)
      .find(hit => hit.object.visible);
    return nearest && curtainPanels.includes(nearest.object);
  }
  renderer.domElement.addEventListener('click', event => {
    if (hitsCurtain(event)) curtainHit.click();
  });
  renderer.domElement.addEventListener('pointermove', event => {
    renderer.domElement.style.cursor = hitsCurtain(event) ? 'pointer' : '';
  });
  renderer.domElement.addEventListener('pointerleave', () => { renderer.domElement.style.cursor = ''; });
  const lampBounds = new THREE.Box3().setFromObject(lampGroup);
  const desktopBounds = new THREE.Box3().setFromObject(desktopGroup);
  function projectBounds(bounds, targetEl, pad = 12) {
    const w = container.clientWidth, h = container.clientHeight;
    const corners = [];
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const p = new THREE.Vector3(x, y, z).project(camera);
          corners.push({ x: (p.x + 1) * w / 2, y: (1 - p.y) * h / 2 });
        }
    const left = Math.min(...corners.map(p => p.x)), right = Math.max(...corners.map(p => p.x));
    const top = Math.min(...corners.map(p => p.y)), bottom = Math.max(...corners.map(p => p.y));
    const hitWidth = Math.max(44, right - left + pad), hitHeight = Math.max(44, bottom - top + pad);
    Object.assign(targetEl.style, { left: `${(left + right - hitWidth) / 2}px`, top: `${(top + bottom - hitHeight) / 2}px`, width: `${hitWidth}px`, height: `${hitHeight}px` });
  }
  function projectTargets() {
    const w = container.clientWidth, h = container.clientHeight;
    bookObjects.forEach(({ group, width, height, baseX, baseY, baseZ, baseTiltZ, book }) => {
      if (!group.visible) return;
      const points = [new THREE.Vector3(-width / 2, -height / 2, .46), new THREE.Vector3(width / 2, -height / 2, .46), new THREE.Vector3(width / 2, height / 2, .46), new THREE.Vector3(-width / 2, height / 2, .46)];
      // Target positions stay on the resting spines so a pulling book cannot trigger hover flicker.
      points.forEach(p => {
        if (baseTiltZ) p.applyAxisAngle(new THREE.Vector3(0, 0, 1), baseTiltZ);
        p.add(new THREE.Vector3(baseX, baseY, baseZ));
        p.project(camera);
        p.set((p.x + 1) * w / 2, (-p.y + 1) * h / 2, 0);
      });
      const minX = Math.min(...points.map(p => p.x)), minY = Math.min(...points.map(p => p.y));
      const maxX = Math.max(...points.map(p => p.x)), maxY = Math.max(...points.map(p => p.y));
      const button = hits.querySelector(`[data-book="${book.id}"]`);
      if (button) { Object.assign(button.style, { left: `${minX - 1}px`, top: `${minY - 1}px`, width: `${maxX - minX + 2}px`, height: `${maxY - minY + 2}px` }); }
    });
    projectBounds(lampBounds, lampHit);
    projectBounds(desktopBounds, desktopHit, 4);
    // An invisible, keyboard-accessible touch target sits on the gathered fabric.
    const curtainControl = new THREE.Vector3(-3.16, 3.65, -1.42).project(camera);
    Object.assign(curtainHit.style, { left: `${(curtainControl.x + 1) * w / 2}px`, top: `${(1 - curtainControl.y) * h / 2}px` });
  }
  bookObjects.forEach(o => o.group.userData.baseY = o.baseY);
  let firstFrame = true;
  function render(time = 0) {
    const delta = Math.min(Math.max((time - previousFrameTime) / 1000, 0), .1);
    previousFrameTime = time;
    updateLamp(delta);
    updateDesktop(delta);
    updateCurtains(delta);
    let booksMoving = false, shadowDirty = false;
    const focusBook = bookObjects.find(o => o.group.visible && o.book.id === (openBookId || activeBook));
    for (const object of bookObjects) {
      if (!object.group.visible) continue;
      const opened = openBookId === object.book.id;
      const hovered = !opened && activeBook === object.book.id;
      const openFocus = openBookId && focusBook && focusBook !== object && focusBook.row === object.row;
      const neighbor = openFocus ? Math.sign(object.column - focusBook.column) : 0;
      const targetZ = object.baseZ + (opened ? .88 : hovered ? .34 : 0);
      const targetY = object.baseY + (reducedMotion.matches ? 0 : opened ? .16 : hovered ? .05 : 0);
      const targetX = object.baseX + (reducedMotion.matches ? 0 : neighbor * .035);
      const targetRotX = reducedMotion.matches ? 0 : opened ? -.08 : hovered ? -.06 : 0;
      const targetRotY = reducedMotion.matches ? 0 : opened ? -1.12 : hovered ? -.14 : 0;
      const targetRotZ = (opened || hovered ? 0 : object.baseTiltZ) + (reducedMotion.matches ? 0 : neighbor * -.028);
      const targetOpen = reducedMotion.matches ? (opened ? 1 : 0) : opened ? 1 : 0;
      const blend = reducedMotion.matches ? 1 : 1 - Math.exp(-delta / .085);
      const openBlend = reducedMotion.matches ? 1 : 1 - Math.exp(-delta / .11);
      const oldX = object.group.position.x, oldY = object.group.position.y, oldZ = object.group.position.z;
      const oldRx = object.pivot.rotation.x, oldRy = object.pivot.rotation.y, oldRz = object.pivot.rotation.z;
      const oldOpen = object.openProgress;
      object.group.position.x = THREE.MathUtils.lerp(oldX, targetX, blend);
      object.group.position.y = THREE.MathUtils.lerp(oldY, targetY, blend);
      object.group.position.z = THREE.MathUtils.lerp(oldZ, targetZ, blend);
      object.pivot.rotation.x = THREE.MathUtils.lerp(oldRx, targetRotX, blend);
      object.pivot.rotation.y = THREE.MathUtils.lerp(oldRy, targetRotY, blend);
      object.pivot.rotation.z = THREE.MathUtils.lerp(oldRz, targetRotZ, blend);
      object.openProgress = THREE.MathUtils.lerp(oldOpen, targetOpen, openBlend);
      if (Math.abs(object.group.position.x - targetX) < .002) object.group.position.x = targetX;
      if (Math.abs(object.group.position.y - targetY) < .002) object.group.position.y = targetY;
      if (Math.abs(object.group.position.z - targetZ) < .002) object.group.position.z = targetZ;
      if (Math.abs(object.pivot.rotation.x - targetRotX) < .001) object.pivot.rotation.x = targetRotX;
      if (Math.abs(object.pivot.rotation.y - targetRotY) < .001) object.pivot.rotation.y = targetRotY;
      if (Math.abs(object.pivot.rotation.z - targetRotZ) < .001) object.pivot.rotation.z = targetRotZ;
      if (Math.abs(object.openProgress - targetOpen) < .004) object.openProgress = targetOpen;
      const swing = object.openProgress * Math.PI * .94;
      object.frontPivot.rotation.y = swing;
      object.spinePivot.rotation.y = swing * .5;
      object.leafPivots.forEach((lp, i) => {
        const t = THREE.MathUtils.clamp((object.openProgress - i * .055) / .73, 0, 1);
        const eased = t * t * (3 - 2 * t);
        lp.rotation.y = eased * Math.PI * (.91 - i * .012);
      });
      if (oldX !== object.group.position.x || oldY !== object.group.position.y || oldZ !== object.group.position.z ||
          oldRx !== object.pivot.rotation.x || oldRy !== object.pivot.rotation.y || oldRz !== object.pivot.rotation.z) {
        shadowDirty = true;
      }
      booksMoving ||= object.group.position.x !== targetX || object.group.position.y !== targetY ||
        object.group.position.z !== targetZ || object.pivot.rotation.x !== targetRotX ||
        object.pivot.rotation.y !== targetRotY || object.pivot.rotation.z !== targetRotZ ||
        object.openProgress !== targetOpen;
    }
    if (shadowDirty && (!booksMoving || time - lastShadowUpdate > 120)) {
      renderer.shadowMap.needsUpdate = true;
      lastShadowUpdate = time;
    }
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      if (!reducedMotion.matches) assembleRoom(renderer, scene, camera, room, stages);
    }
    // Static lighting changes reuse shadow maps; stop drawing once motion settles.
    if ((booksMoving || lampLevel !== lampTarget || desktopLevel !== desktopTarget || curtainLevel !== curtainTarget) && !document.hidden) frameId = requestAnimationFrame(render);
    else frameId = null;
  }
  function requestRender() {
    if (!frameId) {
      previousFrameTime = performance.now();
      frameId = requestAnimationFrame(render);
    }
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    // Supersample standard displays too, with a pixel budget for large screens.
    const compact = window.innerWidth <= 760;
    const desiredRatio = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), compact ? 2 : 2.5);
    const pixelBudget = compact ? 1600000 : 5000000;
    const ratio = Math.min(desiredRatio, Math.sqrt(pixelBudget / (w * h)), renderer.capabilities.maxTextureSize / Math.max(w, h));
    renderer.setPixelRatio(ratio);
    const aspect = w / h;
    const verticalSize = Math.max(8.6, 10.8 / aspect);
    camera.left = -verticalSize * aspect / 2; camera.right = verticalSize * aspect / 2;
    camera.top = verticalSize / 2; camera.bottom = -verticalSize / 2;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(); renderer.setSize(w, h);
    projectTargets(); requestRender();
  }
  const observer = new ResizeObserver(resize); observer.observe(container);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) requestRender(); });
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); cancelAnimationFrame(frameId); onFailure(); });
  resize();
  requestAnimationFrame(() => { onReady(); projectTargets(); });
  return {
    setShelfPage(page) {
      if (!Number.isInteger(page) || page < 0 || page >= Math.ceil(books.length / BOOKS_PER_SHELF)) return;
      activeBook = null;
      openBookId = null;
      buildShelf(page);
      for (const object of bookObjects) {
        object.group.visible = object.shelfPage === page;
        object.group.position.set(object.baseX, object.baseY, object.baseZ);
        object.pivot.rotation.set(0, 0, 0);
        object.openProgress = 0;
        object.frontPivot.rotation.y = 0;
        object.spinePivot.rotation.y = 0;
        object.leafPivots.forEach(lp => { lp.rotation.y = 0; });
      }
      renderer.shadowMap.needsUpdate = true;
      projectTargets(); requestRender();
    },
    hover(id) { if (activeBook !== id) { activeBook = id; requestRender(); } },
    setOpen(id) { openBookId = id; requestRender(); },
    setLamp(on) {
      lampTarget = on ? 1 : 0;
      if (reducedMotion.matches) updateLamp(0);
      requestRender();
    },
    wallpaper,
    desktopTransform(width, height) {
      // Three projected corners define the screen plane under the orthographic camera.
      const rect = renderer.domElement.getBoundingClientRect();
      const { min, max } = new THREE.Box3().setFromObject(screen);
      function project(x, y) {
        const point = new THREE.Vector3(x, y, max.z).project(camera);
        return new THREE.Vector2(rect.left + (1 + point.x) * rect.width / 2,
          rect.top + (1 - point.y) * rect.height / 2);
      }
      const origin = project(min.x, max.y);
      const across = project(max.x, max.y).sub(origin).divideScalar(width);
      const down = project(min.x, min.y).sub(origin).divideScalar(height);
      return `matrix(${across.x}, ${across.y}, ${down.x}, ${down.y}, ${origin.x}, ${origin.y})`;
    },
    setDesktop(on) {
      if (desktopTarget === Number(on)) return;
      desktopTarget = on ? 1 : 0;
      if (reducedMotion.matches) updateDesktop(0);
      requestRender();
    },
    setCurtains(closed) {
      curtainTarget = closed ? 1 : 0;
      if (reducedMotion.matches) updateCurtains(0);
      requestRender();
    },
    setTheme(theme) {
      night = theme === 'dark';
      ambient.color.set(night ? '#b8cbe0' : '#fff2d4');
      hemisphere.color.set(night ? '#9aafd0' : '#f5f0d8');
      hemisphere.groundColor.set(night ? '#343d40' : '#8b8872');
      sunlight.color.set(night ? '#9eb8e4' : '#ffe7bd');
      fill.color.set(night ? '#b4c9e7' : '#edf2df');
      windowMaterial.color.set(night ? '#415575' : '#ffffff');
      updateDaylight();
      requestRender();
    },
    resize, renderer, scene,
  };
}
