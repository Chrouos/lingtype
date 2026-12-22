// The moving picture behind the reading page. Colours live in style.css under
// [data-scene]; this file only draws what moves and the shapes it moves around.
// The middle of the page, where the text is, stays quiet.
const TAU = Math.PI * 2;
const many = (count, make) => Array.from({ length:count }, (_, i) => make(i));
const between = (from, to) => from + Math.random() * (to - from);

// A line of hills or treetops across the page: always the same shape for the same seed.
function ridge(c, w, h, { base, height, seed, step = 24, spikes = false, fill }) {
  c.fillStyle = fill; c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    const wave = Math.sin(x * .0042 + seed) * .5 + Math.sin(x * .011 + seed * 2.3) * .3 + Math.sin(x * .023 + seed * 4.1) * .2;
    const y = base - (wave * .5 + .5) * height;
    if (spikes) { const tall = 16 + (Math.sin(x * 12.9898 + seed) * .5 + .5) * 34; c.lineTo(x - step * .5, y); c.lineTo(x, y - tall); }
    else c.lineTo(x, y);
  }
  c.lineTo(w, h); c.closePath(); c.fill();
}
function glow(c, x, y, radius, rgb, alpha) {
  const light = c.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, `rgba(${rgb},${alpha})`); light.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = light; c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

const drawings = {
  // A window at night: town lights out of focus, drops falling outside and running down the glass.
  rain(w, h) {
    const lights = many(Math.ceil(w / 58), () => ({ x:between(0, w), y:h - between(20, h * .2), r:between(10, 34), rgb:['255,196,120', '255,150,110', '150,190,255', '255,225,170'][Math.floor(Math.random() * 4)], a:between(.1, .3), beat:between(0, TAU) }));
    const drops = many(Math.ceil(w * h / 9500), () => ({ x:between(0, w), y:between(0, h), speed:between(520, 980), length:between(9, 24), a:between(.04, .16) }));
    const trails = many(Math.ceil(w / 110), () => ({ x:between(0, w), y:between(-h, h), speed:between(14, 60), r:between(1.4, 3) }));
    return (c, t, dt) => {
      ridge(c, w, h, { base:h * .93, height:h * .1, seed:3, step:46, fill:'rgba(9,14,24,.55)' });
      for (const light of lights) glow(c, light.x, light.y, light.r, light.rgb, light.a * (.85 + .15 * Math.sin(t * .8 + light.beat)));
      c.strokeStyle = '#bcd3ff'; c.lineWidth = 1;
      for (const drop of drops) {
        drop.y += drop.speed * dt; if (drop.y > h) { drop.y = -30; drop.x = between(0, w); }
        c.globalAlpha = drop.a; c.beginPath(); c.moveTo(drop.x, drop.y); c.lineTo(drop.x - drop.length * .12, drop.y + drop.length); c.stroke();
      }
      for (const trail of trails) {
        trail.y += trail.speed * dt * (1 + Math.sin(t * 1.7 + trail.x)); if (trail.y > h) { trail.y = -10; trail.x = between(0, w); }
        c.globalAlpha = .1; c.beginPath(); c.moveTo(trail.x, trail.y - 46); c.lineTo(trail.x, trail.y); c.stroke();
        c.globalAlpha = .28; c.fillStyle = '#cfe0ff'; c.beginPath(); c.arc(trail.x, trail.y, trail.r, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    };
  },
  // By the fireplace: light that breathes from below, and sparks going up.
  fire(w, h) {
    const sparks = many(Math.ceil(w / 34), () => ({ x:between(0, w), y:between(h * .3, h), speed:between(16, 58), r:between(.7, 2.1), sway:between(0, TAU) }));
    return (c, t, dt) => {
      const breath = .82 + .09 * Math.sin(t * 2.1) + .06 * Math.sin(t * 5.3) + .03 * Math.sin(t * 11);
      glow(c, w * .5, h * 1.12, Math.max(w * .55, h * .8), '255,120,40', .34 * breath);
      glow(c, w * .82, h * 1.05, h * .55, '255,170,70', .22 * breath);
      for (const spark of sparks) {
        spark.y -= spark.speed * dt; if (spark.y < h * .3) { spark.y = h + 6; spark.x = between(0, w); }
        c.globalAlpha = Math.min(1, Math.max(0, (spark.y / h - .3) / .5)) * .75; c.fillStyle = '#ffb35c';
        c.beginPath(); c.arc(spark.x + Math.sin(t * 1.3 + spark.sway) * 12, spark.y, spark.r, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    };
  },
  // A clearing after dark: treetops, stars and fireflies.
  forest(w, h) {
    const stars = many(Math.ceil(w / 22), () => ({ x:between(0, w), y:between(0, h * .5), r:between(.4, 1.1), beat:between(0, TAU) }));
    const flies = many(Math.ceil(w / 62), () => ({ x:between(0, w), y:between(h * .56, h * .97), beat:between(0, TAU), drift:between(.2, .7) }));
    return (c, t) => {
      c.fillStyle = '#dff3dc';
      for (const star of stars) { c.globalAlpha = .2 + .2 * Math.sin(t * .9 + star.beat); c.beginPath(); c.arc(star.x, star.y, star.r, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
      ridge(c, w, h, { base:h * .87, height:h * .07, seed:1, step:30, spikes:true, fill:'rgba(20,46,38,.75)' });
      ridge(c, w, h, { base:h * .97, height:h * .07, seed:5, step:42, spikes:true, fill:'rgba(8,24,20,.92)' });
      for (const fly of flies) {
        const x = fly.x + Math.sin(t * fly.drift + fly.beat) * 46, y = fly.y + Math.cos(t * fly.drift * .8 + fly.beat * 2) * 26, light = Math.max(0, Math.sin(t * 1.1 + fly.beat));
        glow(c, x, y, 15, '214,255,130', .5 * light); c.fillStyle = `rgba(240,255,190,${light})`; c.beginPath(); c.arc(x, y, 1.5, 0, TAU); c.fill();
      }
    };
  },
  // A beach in the morning: slow clouds, a low sun and waves reaching the sand.
  sea(w, h) {
    const clouds = many(5, i => ({ x:w * i / 4, y:between(h * .04, h * .2), size:between(60, 130), speed:between(3, 8) }));
    return (c, t, dt) => {
      glow(c, w * .78, h * .74, h * .34, '255,214,150', .8);
      for (const cloud of clouds) {
        cloud.x += cloud.speed * dt; if (cloud.x > w + 220) cloud.x = -220;
        for (const [dx, dy, r] of [[-.8, .1, .5], [0, 0, .75], [.8, .12, .55]]) glow(c, cloud.x + dx * cloud.size, cloud.y + dy * cloud.size, r * cloud.size, '255,255,255', .55);
      }
      for (const [level, reach, speed, fill] of [[.8, 5, .5, 'rgba(150,200,218,.6)'], [.85, 7, .65, 'rgba(112,178,203,.6)'], [.905, 10, .8, 'rgba(84,155,186,.62)']]) {
        const y = h * level + Math.sin(t * speed) * 5;
        c.fillStyle = fill; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w + 18; x += 18) c.lineTo(x, y + Math.sin(x * .011 + t * speed + level * 40) * reach);
        c.lineTo(w, h); c.closePath(); c.fill();
      }
      const shore = h * (.955 - .018 * Math.sin(t * 1.05));
      for (const [lift, fill] of [[-5, 'rgba(255,255,255,.8)'], [0, '#f1dfbf']]) {
        c.fillStyle = fill; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w + 18; x += 18) c.lineTo(x, shore + lift + Math.sin(x * .013 + 1) * 7 + Math.sin(x * .031) * 3);
        c.lineTo(w, h); c.closePath(); c.fill();
      }
    };
  },
};

const FRAME = 1000 / 30;
export function createScene(canvas) {
  const context = canvas?.getContext?.('2d');
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let name = null, draw = null, frame = 0, last = 0, width = 0, height = 0;
  function size() {
    if (!context || !drawings[name]) { draw = null; context?.clearRect(0, 0, width, height); return; }
    const scale = Math.min(1.5, globalThis.devicePixelRatio || 1), w = width = globalThis.innerWidth, h = height = globalThis.innerHeight;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    draw = drawings[name](w, h);
  }
  function paint(now) {
    context.clearRect(0, 0, width, height);
    draw(context, now / 1000, Math.min(.1, (now - last) / 1000)); last = now;
  }
  function step(now) {
    frame = globalThis.requestAnimationFrame(step);
    if (now - last >= FRAME - 2) paint(now);
  }
  function run() {
    globalThis.cancelAnimationFrame?.(frame);
    if (!draw || globalThis.document.hidden) return;
    last = performance.now(); paint(last);
    if (!still?.matches) frame = globalThis.requestAnimationFrame(step);
  }
  // A phone's address bar and keyboard change only the height, often: the picture
  // stands on the bottom edge and is made anew only when it no longer fills the page.
  globalThis.addEventListener?.('resize', () => { if (name && (globalThis.innerWidth !== width || globalThis.innerHeight > height)) { size(); run(); } });
  globalThis.document?.addEventListener?.('visibilitychange', run);
  still?.addEventListener?.('change', run);
  return { show(next) { if (next === name) return; name = next; size(); run(); } };
}
