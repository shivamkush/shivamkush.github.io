// A small discrete simulation of the four-bot onboarding design:
// Salesforce -> dispatcher -> two queues -> two performers -> finished queue -> updater -> Salesforce.
// System errors are retried by the bots. Bad data waits for a person.
const NS = 'http://www.w3.org/2000/svg';
const CHECK_EVERY = 8;      // seconds on screen that stand for 15 minutes
const MIN_PER_SEC = 15 / CHECK_EVERY;

const COLORS = { raw: '#c3cad6', robot: '#ff9440', fault: '#ff5470', person: '#ffe2bc', done: '#62e6a3' };

const WIDE = {
  box: [1240, 440], axis: 'x', bot: [148, 74], slot: [34, 0],
  source: [86, 220], dispatcher: [306, 220], queueA: [470, 96], queueB: [470, 344],
  lab: [724, 96], billing: [724, 344], tray: [724, 220], finished: [878, 220], updater: [1010, 220], sink: [1168, 220],
};
const TALL = {
  box: [380, 900], axis: 'y', bot: [148, 66], slot: [30, 0],
  source: [190, 74], dispatcher: [190, 186], queueA: [58, 290], queueB: [232, 290],
  lab: [98, 392], billing: [282, 392], tray: [190, 502], finished: [144, 606], updater: [190, 704], sink: [190, 838],
};

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function startSimulation(root, { reducedMotion }) {
  const view = root.querySelector('.sim-view');
  const logEl = root.querySelector('.sim-log');
  const btn = (act) => root.querySelector(`[data-act="${act}"]`);
  const narrow = matchMedia('(max-width: 760px)');
  let L, svg, layer, ui, stop = () => {};

  function build() {
    stop();
    L = narrow.matches ? TALL : WIDE;
    view.textContent = '';
    logEl.textContent = '';
    svg = el('svg', { viewBox: `0 0 ${L.box[0]} ${L.box[1]}`, role: 'img', 'aria-label': 'Requests from Salesforce go through a dispatcher into two queues. A lab bot and a billing bot set up the accounts, and an updater bot reports back to Salesforce. Items with bad data wait for a person.' });
    view.append(svg);
    const wires = el('g', { fill: 'none', stroke: '#ffecd4', 'stroke-opacity': .22, 'stroke-width': 1.5 }, svg);
    const wire = (a, b, dash) => el('path', { d: curve(a, b).d, ...(dash ? { 'stroke-dasharray': '3 6' } : {}) }, wires);
    wire(L.source, L.dispatcher); wire(L.dispatcher, L.queueA); wire(L.dispatcher, L.queueB);
    wire(slotPos('queueA', 3), L.lab); wire(slotPos('queueB', 3), L.billing);
    wire(L.lab, L.finished); wire(L.billing, L.finished); wire(L.finished, L.updater); wire(L.updater, L.sink);
    wire(L.billing, L.tray, true);

    ui = {
      source: system(L.source, 'Salesforce', 'new requests'),
      sink: system(L.sink, 'Salesforce', 'clients ready: 0'),
      dispatcher: bot(L.dispatcher, 'Dispatcher'),
      lab: bot(L.lab, 'Lab bot'),
      billing: bot(L.billing, 'Billing bot'),
      updater: bot(L.updater, 'Updater'),
      tray: tray(L.tray),
    };
    queue('queueA', 'Lab queue'); queue('queueB', 'Billing queue'); queue('finished', 'Finished', 2);
    layer = el('g', {}, svg);
    stop = simulate();
  }

  const text = (x, y, str, parent, cls = '', size = 17) => {
    const t = el('text', { x, y, 'text-anchor': 'middle', 'font-size': size, class: cls }, parent);
    t.textContent = str; return t;
  };
  function system([x, y], name, sub) {
    const g = el('g', {}, svg);
    el('rect', { x: x - 68, y: y - 38, width: 136, height: 76, fill: '#05080c', stroke: '#c3cad6', 'stroke-opacity': .5 }, g);
    text(x, y - 46, name, g);
    return { sub: text(x, y + 60, sub, g, 'sub', 16) };
  }
  function bot([x, y], name) {
    const [w, h] = L.bot, g = el('g', {}, svg);
    const box = el('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, fill: '#160b04', stroke: COLORS.robot, 'stroke-width': 1.5 }, g);
    text(x, y - 4, name, g, '', 18);
    const sub = text(x, y + 18, 'idle', g, 'sub', 15);
    const bar = el('rect', { x: x - w / 2, y: y + h / 2 - 4, width: 0, height: 4, fill: COLORS.robot }, g);
    return { box, sub, bar, w };
  }
  function queue(key, name, n = 4) {
    const g = el('g', {}, svg);
    for (let i = 0; i < n; i++) {
      const [x, y] = slotPos(key, i);
      el('rect', { x: x - 14, y: y - 9, width: 28, height: 18, fill: '#000', stroke: '#ffecd4', 'stroke-opacity': .28 }, g);
    }
    const [x0, y0] = slotPos(key, 0), [x1] = slotPos(key, n - 1);
    text((x0 + x1) / 2, y0 - 20, name, g, 'sub', 15);
  }
  function tray([x, y]) {
    const g = el('g', {}, svg);
    el('rect', { x: x - 74, y: y - 24, width: 148, height: 48, fill: '#120d07', stroke: COLORS.person, 'stroke-opacity': .7, 'stroke-dasharray': '5 5' }, g);
    return { label: text(x, y + 44, 'Needs a person', g, 'sub', 15) };
  }
  // Work sits on the top edge of a bot, so the name stays readable.
  const dock = (name) => [L[name][0], L[name][1] - L.bot[1] / 2];
  function slotPos(key, i) {
    const [x, y] = L[key];
    return [x + i * L.slot[0], y];
  }
  function curve([x0, y0], [x1, y1]) {
    const k = 0.5;
    const c = L.axis === 'x'
      ? [x0 + (x1 - x0) * k, y0, x1 - (x1 - x0) * k, y1]
      : [x0, y0 + (y1 - y0) * k, x1, y1 - (y1 - y0) * k];
    return {
      d: `M${x0} ${y0}C${c.join(' ')} ${x1} ${y1}`,
      at: (t) => {
        const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
        return [a * x0 + b * c[0] + d * c[2] + e * x1, a * y0 + b * c[1] + d * c[3] + e * y1];
      },
    };
  }

  function simulate() {
    let time = 0, nextCheck = 2.5, nextArrival = 0.2, nextId = 1001, ready = 0;
    let crashNext = false, badNext = false, paused = reducedMotion, raf = 0, last = 0, visible = true;
    const jobs = [];       // timed callbacks, kept on simulated time so Pause is exact
    const moving = new Set();
    const waiting = [];    // requests not yet picked up
    const queues = { queueA: [], queueB: [], finished: [] };
    const held = [];       // items in front of a person
    const busy = { lab: null, billing: null, updater: null };

    const after = (s, fn) => jobs.push({ at: time + s, fn });
    const clock = () => {
      const m = 9 * 60 + Math.floor(time * MIN_PER_SEC);
      return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    };
    const say = (msg) => {
      const li = document.createElement('li');
      li.innerHTML = `<time>${clock()}</time>`;
      li.append(msg);
      logEl.prepend(li);
      while (logEl.children.length > 4) logEl.lastChild.remove();
    };

    function token(at, color) {
      const g = el('g', {}, layer);
      const body = el('rect', { x: -13, y: -8, width: 26, height: 16, rx: 1.5 }, g);
      for (const [x, y] of [[-8, -4], [-3, 1], [2, -4], [7, 1]]) el('rect', { x: x - 1, y, width: 2.4, height: 5, fill: '#000' }, g);
      const t = { g, body, pos: at, place(p) { t.pos = p; g.setAttribute('transform', `translate(${p[0]} ${p[1]})`); }, paint(c) { body.setAttribute('fill', COLORS[c]); } };
      t.place(at); t.paint(color);
      return t;
    }
    function move(t, to, dur, done) {
      const m = { t, path: curve(t.pos, to), start: time, dur, done };
      for (const x of moving) if (x.t === t) moving.delete(x);
      moving.add(m);
    }
    function settle(key) {
      queues[key].forEach((job, i) => {
        if (job.parked) move(job.t, slotPos(key, Math.min(i, 3)), 0.3);
      });
    }
    function enqueue(key, job) {
      const q = queues[key];
      job.parked = false; q.push(job);
      move(job.t, slotPos(key, Math.min(q.length - 1, key === 'finished' ? 1 : 3)), 0.8, () => { job.parked = true; settle(key); });
    }
    function status(name, msg, tone = 'robot') {
      ui[name].sub.textContent = msg;
      ui[name].box.setAttribute('stroke', COLORS[tone]);
      ui[name].bar.setAttribute('fill', COLORS[tone]);
    }
    function work(name, dur, msg, done) {
      busy[name] = { start: time, dur };
      status(name, msg);
      after(dur, () => { ui[name].bar.setAttribute('width', 0); done(); });
    }

    function arrive() {
      if (waiting.length < 4) {
        const t = token([L.source[0] - 90, L.source[1] + (L.axis === 'x' ? 0 : -70)], 'raw');
        const req = { id: nextId++, t, left: 2, parts: [], bad: badNext };
        badNext = false;
        waiting.push(req);
        move(t, [L.source[0] - 33 + (waiting.length - 1) * 22, L.source[1] - 12 + ((waiting.length - 1) % 2) * 24], 0.5);
      }
      nextArrival = time + 2.6 + Math.random() * 1.6;
    }

    function check() {
      nextCheck = time + CHECK_EVERY;
      const found = waiting.splice(0);
      say(found.length ? `Dispatcher found ${found.length} new request${found.length > 1 ? 's' : ''}` : 'Dispatcher found nothing new');
      status('dispatcher', 'reading requests');
      found.forEach((req, i) => after(i * 0.4, () => {
        move(req.t, dock('dispatcher'), 0.6, () => {
          req.t.paint('robot');
          const twin = token(dock('dispatcher'), 'robot');
          enqueue('queueA', { req, t: req.t, kind: 'lab', tries: 0 });
          enqueue('queueB', { req, t: twin, kind: 'billing', tries: 0, bad: req.bad });
        });
      }));
    }

    function perform(name, key) {
      const job = queues[key][0];
      if (busy[name] || !job?.parked) return;
      queues[key].shift(); settle(key);
      busy[name] = { start: time, dur: 99 };
      move(job.t, dock(name), 0.45, () => {
        const crash = name === 'lab' && crashNext;
        if (crash) crashNext = false;
        work(name, crash ? 0.9 : 1.5, job.tries ? 'second try' : 'filling screens', () => {
          if (crash) {
            job.t.paint('fault'); job.tries++;
            status(name, 'system down', 'fault');
            say(`Lab system crashed on request ${job.req.id}. Back in the queue, billing carries on`);
            enqueue(key, job);
            after(2.4, () => { say(`Lab bot restarted the system and is retrying ${job.req.id}`); job.t.paint('robot'); free(name); });
            return;
          }
          if (job.bad) {
            job.t.paint('person');
            say(`Request ${job.req.id} has a wrong address. Retrying won't help, so a person gets it`);
            held.push(job);
            move(job.t, [L.tray[0] - 48 + (held.length - 1) % 4 * 32, L.tray[1]], 0.8);
            btn('fix').disabled = false;
            ui.tray.label.textContent = `Needs a person: ${held.length}`;
            free(name);
            return;
          }
          job.t.paint('done');
          job.req.parts.push(job);
          enqueue('finished', job);
          free(name);
        });
      });
    }
    const free = (name) => { busy[name] = null; status(name, 'idle'); };

    function update() {
      if (busy.updater) return;
      const ok = queues.finished.find((j) => j.parked && j.req.parts.length === 2 && j.req.parts.every((p) => p.parked));
      if (!ok) return;
      const { req } = ok;
      queues.finished = queues.finished.filter((j) => j.req !== req); settle('finished');
      busy.updater = { start: time, dur: 99 };
      req.parts[1].t.g.remove();
      move(req.parts[0].t, dock('updater'), 0.5, () => work('updater', 0.8, 'calling the API', () => {
        move(req.parts[0].t, L.sink, 0.7, () => {
          ready++;
          ui.sink.sub.textContent = `clients ready: ${ready}`;
          say(`Request ${req.id} is set up in both systems and marked done in Salesforce`);
          after(0.5, () => req.parts[0].t.g.remove());
        });
        free('updater');
      }));
    }

    function step(dt) {
      time += dt;
      for (let i = 0; i < jobs.length; i++) if (jobs[i].at <= time) { const [j] = jobs.splice(i--, 1); j.fn(); }
      for (const m of [...moving]) {
        const t = Math.min(1, (time - m.start) / m.dur);
        m.t.place(m.path.at(ease(t)));
        if (t >= 1) { moving.delete(m); m.done?.(); }
      }
      if (time >= nextArrival) arrive();
      if (time >= nextCheck) check();
      if (nextCheck - time < CHECK_EVERY - 1.6) status('dispatcher', `next check ${Math.ceil((nextCheck - time) * MIN_PER_SEC)} min`);
      perform('lab', 'queueA'); perform('billing', 'queueB'); update();
      for (const name of ['lab', 'billing', 'updater']) {
        const b = busy[name];
        if (b && b.dur < 99) ui[name].bar.setAttribute('width', Math.min(1, (time - b.start) / b.dur) * ui[name].w);
      }
    }

    const actions = {
      crash: () => { crashNext = true; say('The next lab setup will hit a crash'); },
      bad: () => { badNext = true; say('The next request will arrive with a wrong address'); },
      fix: () => {
        held.splice(0).forEach((job) => { job.bad = false; job.t.paint('robot'); enqueue('queueB', job); });
        btn('fix').disabled = true;
        ui.tray.label.textContent = 'Needs a person';
        say('You fixed the address and sent it back to the billing queue');
      },
      pause: () => setPaused(!paused),
    };
    function setPaused(on) {
      paused = on;
      btn('pause').textContent = on ? 'Play' : 'Pause';
      btn('pause').setAttribute('aria-pressed', on);
    }
    for (const a in actions) btn(a).onclick = () => { if (paused && a !== 'pause') setPaused(false); actions[a](); };
    btn('fix').disabled = true;
    setPaused(paused);

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(root);
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (!paused && visible && !document.hidden) step(dt);
    };
    raf = requestAnimationFrame(loop);
    for (let i = 0; i < 90; i++) step(0.05); // open on a working day, not an empty one
    if (import.meta.env.DEV) window.simStep = (s) => { for (let i = 0; i < s * 20; i++) step(0.05); };
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }

  build();
  narrow.addEventListener('change', build);
}
