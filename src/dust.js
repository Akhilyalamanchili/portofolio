import * as THREE from 'three';

// Render a depth-tested ID mask once so dust lands only on visible surfaces.
function captureStages(renderer, scene, camera, room, stages, width, height) {
  const target = new THREE.WebGLRenderTarget(width, height);
  const pixels = new Uint8Array(width * height * 4);
  const originals = new Map();
  const inks = new Map();
  const previous = renderer.getRenderTarget();
  try {
    let id = 0;
    room.children.forEach((root, i) => {
      id = stages.get(i) ?? id;
      if (!inks.has(id)) inks.set(id, new THREE.MeshBasicMaterial({
        color: new THREE.Color((id + 1) / 255, 0, 0), side: THREE.DoubleSide,
      }));
      root.traverse(object => {
        if (!object.isMesh) return;
        originals.set(object, object.material);
        object.material = inks.get(id);
      });
    });
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    return pixels;
  } finally {
    renderer.setRenderTarget(previous);
    originals.forEach((material, mesh) => { mesh.material = material; });
    inks.forEach(material => material.dispose());
    target.dispose();
  }
}

export function assembleRoom(renderer, scene, camera, room, stages) {
  const source = renderer.domElement;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width = Math.min(1050, source.clientWidth);
  const h = canvas.height = Math.round(w * source.clientHeight / source.clientWidth);
  if (!w || !h) return;
  ctx.drawImage(source, 0, 0, w, h);
  const image = ctx.getImageData(0, 0, w, h);
  const ids = captureStages(renderer, scene, camera, room, stages, w, h);
  // A shared timeline lets the surface solidify locally just behind the dust.
  const stagger = 130, travel = 840, tick = 24;
  const deposits = [];
  const currents = Array.from({ length: 16 }, () => []);
  const rgba = image.data;
  const step = w < 600 ? 2 : 3;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const offset = 4 * i;
      if (!rgba[offset + 3]) continue;
      const id = ids[4 * ((h - 1 - y) * w + x)] - 1;
      const stage = id < 0 ? 0 : id;
      const u = x / w, v = y / h;
      const ripple = Math.sin(u * 18 + v * 8) * .065 + Math.sin(v * 32 - u * 7) * .035;
      const landing = stage * stagger + travel + 390 * (1 - v + ripple) + Math.random() * 95;
      const bucket = Math.ceil((landing + 50) / tick);
      (deposits[bucket] ??= []).push(i);
      if (Math.random() > 1 / (step * step)) continue;

      // Nearby particles share a winding path but separate by depth in flight.
      const stream = Math.floor(Math.random() * currents.length);
      const side = stream % 2 ? 1 : -1;
      const depth = Math.random();
      const reach = (.3 + .27 * depth) * Math.min(w, h);
      currents[stream].push({
        x, y, dx: side * reach + (Math.random() - .5) * w * .12,
        dy: (Math.sin(stream * 4.7) * .65 + Math.random() * .24 - .12) * reach,
        depth, landing, size: step * (.38 + depth * .85),
        color: `rgba(${rgba[offset]},${rgba[offset + 1]},${rgba[offset + 2]},${rgba[offset + 3] / 255})`,
      });
    }
  }

  // Each pixel is written once, after the particles at that location arrive.
  const settled = document.createElement('canvas');
  settled.width = w;
  settled.height = h;
  const paper = settled.getContext('2d');
  const result = paper.createImageData(w, h);
  const output = new Uint32Array(result.data.buffer);
  const original = new Uint32Array(image.data.buffer);
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  canvas.setAttribute('aria-hidden', 'true');
  source.after(canvas);
  source.style.visibility = 'hidden';
  let frame, start;
  function finish() {
    cancelAnimationFrame(frame);
    canvas.remove();
    source.style.visibility = '';
    for (const event of events) window.removeEventListener(event, finish);
  }
  const events = ['pointerdown', 'keydown', 'resize'];
  for (const event of events) window.addEventListener(event, finish);

  let next = 0;
  function draw(now) {
    start ??= now;
    const elapsed = now - start;
    const last = Math.min(deposits.length - 1, Math.floor(elapsed / tick));
    let changed = false;
    for (; next <= last; next++) {
      const batch = deposits[next];
      if (!batch) continue;
      changed = true;
      for (const i of batch) output[i] = original[i];
    }
    if (next === deposits.length) return finish();
    if (changed) paper.putImageData(result, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.drawImage(settled, 0, 0);
    currents.forEach((grains, stream) => {
      const phase = stream * 2.4;
      const bend = Math.min(w, h) * .16;
      for (const g of grains) {
        const remaining = g.landing - elapsed;
        if (remaining >= travel || remaining < -110) continue;
        const flight = Math.max(0, remaining / travel);
        const orbit = flight * flight;
        const arc = Math.sin(flight * Math.PI) * flight;
        const angle = phase + flight * 5 + g.depth * .6;
        const dx = g.dx * orbit + Math.cos(angle) * arc * bend;
        const dy = g.dy * orbit + Math.sin(angle) * arc * bend;
        const size = g.size * (1 + orbit * (g.depth * 1.8 - .75));
        const x = g.x + dx - size / 2, y = g.y + dy - size / 2;
        const opacity = Math.min(1, (1 - flight) * 4, (remaining + 110) / 85);
        ctx.fillStyle = g.color;
        if (g.depth > .88 && flight > .12) {
          // A few larger foreground flecks leave short, tapered trails.
          for (let j = 3; j > 0; j--) {
            ctx.globalAlpha = opacity * (.38 - .09 * j);
            ctx.fillRect(x + dx * j * .016, y + dy * j * .016, size * .75, size * .75);
          }
        }
        ctx.globalAlpha = opacity;
        ctx.fillRect(x, y, size, size);
      }
    });
    frame = requestAnimationFrame(draw);
  }
  ctx.clearRect(0, 0, w, h);
  frame = requestAnimationFrame(draw);
}
