// A local, north-up equirectangular plot. Ground units are approximate statute miles.
// The grid and distance bar use the same scale in both directions. No map tiles,
// routes, telemetry, device permissions or persistence are involved.
const latitude = 36.15, longitude = -115.15;
const dy = 3958.76 * Math.PI / 180, dx = dy * Math.cos(latitude * Math.PI / 180);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const mounted = new WeakMap();

export function countyPoint(point) {
  // Local plotting bounds, not a test of county membership or eligibility.
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)
      || point.lat < 34.9 || point.lat > 37.1 || point.lng < -116.2 || point.lng > -113.9) return null;
  return { x: (point.lng - longitude) * dx, y: (latitude - point.lat) * dy };
}

export function fitCountyPoints(points, width, height) {
  if (!points.length) return null;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  return {
    x: (left + right) / 2, y: (top + bottom) / 2,
    scale: Math.min(Math.max(1, width - 74) / Math.max(5, right - left),
      Math.max(1, height - 72) / Math.max(5, bottom - top))
  };
}

export function toScreen(point, view, width, height) {
  return { x: (point.x - view.x) * view.scale + width / 2, y: (point.y - view.y) * view.scale + height / 2 };
}

// Move colliding labels apart while keeping their actual campus points fixed.
// The two sites on the Rose de Lima campus have identical coordinates.
export function separateLabels(points, width, height, position = null) {
  const labels = points.map(({x,y}) => ({x,y}));
  for (let pass = 0; pass < 36; pass++) {
    let displaced = false;
    for (let i = 0; i < labels.length; i++) {
      const a = labels[i];
      for (let j = 0; j < i; j++) {
        const b = labels[j];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance >= 35.95) continue;
        const move = (36 - distance) / 2;
        const mx = distance ? move * (a.x - b.x) / distance : move;
        const my = distance ? move * (a.y - b.y) / distance : 0;
        a.x += mx; a.y += my; b.x -= mx; b.y -= my;
        displaced = true;
      }
    }
    for (const a of labels) {
      if (position) {
        const distance = Math.hypot(a.x-position.x, a.y-position.y);
        if (distance < 27) {
          a.x = position.x + (distance ? 27 * (a.x-position.x) / distance : 27);
          a.y = position.y + (distance ? 27 * (a.y-position.y) / distance : 0);
          displaced = true;
        }
      }
      a.x = clamp(a.x, 19, width - 19);
      a.y = clamp(a.y, 19, height - 19);
    }
    if (!displaced) break;
  }
  return labels;
}

function barMiles(scale) {
  const max = 78 / scale;
  const unit = 10 ** Math.floor(Math.log10(max));
  return (max >= 5 * unit ? 5 : max >= 2 * unit ? 2 : 1) * unit;
}

const svgNode = (tag, attrs = {}, text) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
};

export function mountCountyMap(root, { facilities = [], position = null, onSelect = () => {} } = {}) {
  mounted.get(root)?.();
  const entries = facilities.map((site, i) => ({ site, number: i + 1, point: countyPoint(site) }))
    .filter(entry => entry.point);
  const box = document.createElement('div');
  box.className = 'cc-plot';
  root.replaceChildren(box);
  if (!entries.length) {
    box.classList.add('cc-plot-empty');
    box.textContent = facilities.length
      ? 'No verified map coordinates for these matches. Use the directory below.'
      : 'No matching sites to map.';
    return () => {};
  }
  const here = countyPoint(position);
  box.innerHTML = `
    <div class="cc-plot-tools">
      <div class="cc-plot-title">Campus schematic<span>Approximate · drag to pan</span></div>
      <div class="cc-plot-buttons">
        <button type="button" aria-label="Zoom out">−</button>
        <button type="button" aria-label="Zoom in">+</button>
        <button type="button" aria-label="Fit all mapped sites">Fit all</button>
        <button type="button" aria-label="Zoom to Las Vegas area" hidden>Valley</button>
      </div>
    </div>
    <div class="cc-plot-frame">
      <svg class="cc-plot-svg" role="group" tabindex="0" aria-label="North-up facility map. Drag or use arrow keys to pan, plus and minus to zoom, Home to fit all. Choose a marker or select its name below.">
        <g class="cc-plot-grid" aria-hidden="true"></g>
        <g class="cc-plot-links" aria-hidden="true"></g>
        <g class="cc-plot-sites"></g>
      </svg>
      <div class="cc-plot-readout" hidden></div>
    </div>
    <div class="cc-plot-key">
      <span><i></i>Hospital</span><span><i></i>Alternate</span>
      <span class="cc-plot-here" hidden><i></i>Position</span>
      <span class="cc-plot-bar"></span>
    </div>
    <select aria-label="Open a facility by map number"></select>
    <div class="cc-plot-count"></div>`;
  const get = selector => box.querySelector(selector);
  const svg = get('svg'), grid = get('.cc-plot-grid'), leaders = get('.cc-plot-links');
  const readout = get('.cc-plot-readout'), select = get('select');
  const [minus, plus, fit, valley] = box.querySelectorAll('button');
  const count = get('.cc-plot-count'), bar = get('.cc-plot-bar');
  function addOption(label, value) {
    const option = document.createElement('option');
    option.textContent = label;
    option.value = value;
    select.append(option);
  }
  addOption('Open site by map number…', '');
  for (const entry of entries) {
    const {site, number} = entry;
    entry.label = `${number} · ${site.code ? site.code + ' · ' : ''}${site.name}`;
    addOption(entry.label,site.id);
  }
  select.onchange = () => {
    const id = select.value;
    select.selectedIndex = 0;
    if (id) onSelect(id);
  };
  function hover(entry) {
    readout.hidden = !entry;
    if (entry) readout.textContent = entry.label;
  }
  for (const entry of entries) {
    const { site, number } = entry;
    const marker = svgNode('g', {class: 'cc-plot-pin ' + (site.type === 'hospital' ? 'cc-plot-hospital' : 'cc-plot-alt'),
      tabindex: 0, role: 'button', 'aria-label': `Map ${number}, ${site.name}, ${site.code || 'alternate destination'}`});
    marker.append(svgNode('circle', {r:18, fill:'transparent'}),
      site.type === 'hospital' ? svgNode('circle', {r:14, class:'cc-plot-shape'}) :
        svgNode('rect', {x:-13, y:-13, width:26, height:26, rx:5, class:'cc-plot-shape'}),
      svgNode('text', {x:0, y:4.3, 'text-anchor':'middle'}, number));
    marker.onclick = () => onSelect(site.id);
    marker.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) onSelect(site.id);
      }
    };
    marker.onpointerenter = marker.onfocus = () => hover(entry);
    marker.onpointerleave = marker.onblur = () => hover(null);
    entry.marker = marker;
    get('.cc-plot-sites').append(marker);
  }
  const locationMark = svgNode('g', {class:'cc-plot-position', 'aria-hidden':true});
  locationMark.append(svgNode('circle', {r:12}), svgNode('circle', {r:6}));
  if (here) svg.append(locationMark);
  const points = entries.map(e => e.point);
  const all = here ? [...points, here] : points;
  // The remote Mesquite site can shrink every other pin into a single corner.
  // Keep it accessible in the picker and expose a one-tap countywide view.
  const metro = all.filter(p => Math.hypot(p.x,p.y) <= 30);
  const startLocal = metro.length >= 4 && metro.length < all.length && (!here || metro.includes(here));
  let width, height, base, view, frame, local;
  function draw() {
    const miles = barMiles(view.scale), step = miles * view.scale;
    bar.textContent = `${Number(miles.toPrecision(2))} mi`;
    bar.style.setProperty('--bar-width', step + 'px');
    const origin = toScreen({x:0,y:0}, view, width, height);
    let path = '';
    for (let x = origin.x % step; x < width; x += step) path += `M${x},0V${height}`;
    for (let y = origin.y % step; y < height; y += step) path += `M0,${y}H${width}`;
    grid.replaceChildren(svgNode('path', {d:path}),
      svgNode('path', {d:'M14 28L19 13L24 28L19 24Z', class:'cc-plot-north'}),
      svgNode('text', {x:19, y:41, 'text-anchor':'middle'}, 'N'));
    leaders.replaceChildren();
    const visible = [];
    const inFrame = p => p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
    for (const e of entries) {
      e.p = toScreen(e.point, view, width, height);
      const show = inFrame(e.p);
      e.marker.style.display = show ? '' : 'none';
      if (show) visible.push(e);
    }
    const anchors = visible.map(e => e.p);
    const position = here && toScreen(here, view, width, height);
    const labels = separateLabels(anchors, width, height, position);
    if (position) locationMark.setAttribute('transform', `translate(${position.x},${position.y})`);
    get('.cc-plot-here').hidden = !position || !inFrame(position);
    const occupied = labels.map(({x,y}) => [x-18,y-18,x+18,y+18]);
    occupied.push([0,0,34,44]);
    if (position) occupied.push([position.x-14,position.y-14,position.x+14,position.y+14]);
    visible.forEach(({p,marker,site}, index) => {
      const {x,y} = labels[index];
      marker.setAttribute('transform', `translate(${x},${y})`);
      if (Math.hypot(x-p.x,y-p.y) > 14) leaders.append(
        svgNode('line',{x1:p.x,y1:p.y,x2:x,y2:y}),svgNode('circle',{cx:p.x,cy:p.y,r:2.5}));
      // Add short labels only where they fit without crossing another label.
      const name = site.code === 'H-4' ? 'UMC' : site.code === 'H-3' ? 'Nellis' :
        site.name.replace(/^ER at /, '').replace(/ (Regional )?Hospital.*$/, '').replace(' Medical Center', '');
      const w = name.length * 6.8 + 6;
      for (const left of [x+19,x-19-w]) {
        if (left < 4 || left+w > width-4 || occupied.some(([x0,y0,x1,y1]) =>
          left < x1 && left+w > x0 && y-9 < y1 && y+9 > y0)) continue;
        leaders.append(svgNode('text',{x:left>x ? x+21 : x-21,y:y+4,
          'text-anchor':left>x ? 'start' : 'end'},name));
        occupied.push([left,y-9,left+w,y+9]);
        break;
      }
    });
    const missing = facilities.length - entries.length;
    count.textContent = [
      `${visible.length} of ${entries.length} mapped sites in view`,
      missing ? `${missing} list only` : '',
      position && !inFrame(position) ? 'Position off map' : '',
      !position && hasPosition ? 'Position outside local map' : ''
    ].filter(Boolean).join(' · ');
    minus.disabled = view.scale <= base.scale;
    plus.disabled = view.scale >= base.scale * 32;
    valley.hidden = !startLocal;
    valley.disabled = view.x === local.x && view.y === local.y && view.scale === local.scale;
  }
  const hasPosition = !!position;
  function resize() {
    if (!svg.clientWidth || !svg.clientHeight) return;
    width = svg.clientWidth; height = svg.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    base = fitCountyPoints(all,width,height);
    local = startLocal ? fitCountyPoints(metro,width,height) : base;
    view = {...local};
    draw();
  }
  function move(x, y, factor = 1) {
    if (!view) return;
    view.scale = clamp(view.scale * factor, base.scale, base.scale * 32);
    view.x -= x / view.scale; view.y -= y / view.scale;
    view.x = clamp(view.x, base.x - width / base.scale / 2, base.x + width / base.scale / 2);
    view.y = clamp(view.y, base.y - height / base.scale / 2, base.y + height / base.scale / 2);
    hover(null);
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }
  minus.onclick = () => move(0,0,0.5);
  plus.onclick = () => move(0,0,2);
  fit.onclick = () => { if (base) { view = {...base}; draw(); } };
  valley.onclick = () => { if (local) { view = {...local}; draw(); } };
  svg.onkeydown = e => {
    const args = {ArrowLeft:[48,0], ArrowRight:[-48,0], ArrowUp:[0,48], ArrowDown:[0,-48],
      '+':[0,0,2], '=':[0,0,2], '-':[0,0,0.5]}[e.key];
    if (e.key === 'Home') fit.click();
    else if (args) move(...args);
    else return;
    e.preventDefault();
  };
  let last;
  svg.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('.cc-plot-pin')) return;
    svg.setPointerCapture(event.pointerId);
    last = event;
  };
  svg.onpointermove = event => {
    if (last?.pointerId !== event.pointerId) return;
    move(event.clientX - last.clientX, event.clientY - last.clientY);
    last = event;
  };
  svg.onlostpointercapture = () => { last = null; };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  observer?.observe(svg);
  resize();
  function unmount() {
    if (frame) cancelAnimationFrame(frame);
    observer?.disconnect();
    if (mounted.get(root) === unmount) {
      mounted.delete(root);
      box.remove();
    }
  }
  mounted.set(root,unmount);
  return unmount;
}
