/*
 * The endings. In each one the cards leave the foundations, put on a show, and
 * land as small cards that spell the winning words. There are more letters than
 * one deck can fill, so the deck repeats.
 *
 *   tornado   the cards pour into a tornado, and the letters fly out of it
 *   dance     the cards make a stick figure, who dances, leaps and bursts into
 *             the letters
 *   fireworks small decks shoot up and burst, and the fallen cards rise as the
 *             letters
 *
 * Everything is drawn on one canvas. A frame depends only on the time, so the
 * finished words can also be drawn at once, without the show.
 */
(function (root) {
  'use strict';

  // Seconds.
  const POUR = 1.7;            // until the last card has left the foundations
  const RISE = 1;              // each card's trip into the tornado, or to the dancer
  const LEAVE = 4.6;           // when the first letter starts to leave the tornado
  const BEAT = 0.42;           // of the dance
  const BURST = 0.75;          // from the dancer bursting to the first letter starting to form
  const GATHER = 0.8;          // each card's trip to its firework
  const CLIMB = 0.75;          // from a firework leaving the ground to its burst
  const PER_LETTER = 0.15;     // between letters
  const FLY = 0.95;            // each card's trip to its letter
  const WAVE = 1.2;            // how long a ripple takes to cross the finished words
  const HOP = 0.5;             // each card's part in it
  const SHAPE = 1.45;          // a card's height for its width

  // Capitals five dots wide and seven tall, one row per number.
  const FONT = {
    A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14],
    D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
    G: [14, 17, 16, 23, 17, 17, 14], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14],
    J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
    M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
    P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
    S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
    V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17],
    Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31], '!': [4, 4, 4, 4, 4, 0, 4]
  };

  // The dots of a line of words, as { col, row, letter }, and how wide it is.
  function dotsOf(line) {
    const dots = [];
    let left = 0;
    [...line].forEach((ch, letter) => {
      if (ch === ' ') { left += 3; return; }
      const rows = FONT[ch], used = rows.reduce((a, b) => a | b, 0);
      const cols = [0, 1, 2, 3, 4].filter((c) => used & (16 >> c));       // narrow letters take less room
      rows.forEach((bits, row) => cols.forEach((c) => {
        if (bits & (16 >> c)) { dots.push({ col: left + c - cols[0], row: row, letter: letter }); }
      }));
      left += cols[cols.length - 1] - cols[0] + 2;
    });
    return { dots: dots, width: left - 1 };
  }

  // Where every small card lands, inside `area`. Each line is as big as its
  // width allows, up to a limit, so a long name does not shrink the other words.
  function arrange(lines, area) {
    const set = lines.map(dotsOf), GAP = 1.2;                              // between lines, in rows
    const wide = set.map((l) => Math.min(area.width / l.width, area.width / 29));
    const tall = wide.map((w) => w * 1.4);
    const needed = tall.reduce((sum, h) => sum + h * (7 + GAP), 0) - tall[tall.length - 1] * GAP;
    const squeeze = Math.min(1, area.height / needed), spots = [];
    let letters = 0, top = area.top + (area.height - needed * squeeze) / 2;
    set.forEach((l, n) => {
      const cellH = tall[n] * squeeze, cellW = Math.min(wide[n], cellH);
      const left = area.left + (area.width - l.width * cellW) / 2;
      l.dots.forEach((d) => spots.push({
        x: left + (d.col + 0.5) * cellW, y: top + (d.row + 0.5) * cellH, size: cellW * 0.95, letter: letters + d.letter, line: n
      }));
      top += cellH * (7 + GAP);
      letters += [...lines[n]].length;
    });
    return { spots: spots, letters: letters };
  }

  const clamp = (v) => Math.max(0, Math.min(1, v));
  const smooth = (v) => v * v * (3 - 2 * v);
  const land = (v) => 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2);     // goes a touch too far, then back

  /* ---- Pictures of the cards ---- */

  function picture(w, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.round(w * SHAPE);
    const g = c.getContext('2d');
    g.beginPath();
    const r = w * 0.11, h = c.height;
    g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r);
    g.closePath();
    g.clip();
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    draw(g, w, h);
    g.lineWidth = w * 0.05;
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.stroke();
    return c;
  }

  function face(card, w, paths) {
    const suit = new Path2D(paths[card[1]]), red = card[1] === 'H' || card[1] === 'D';
    return picture(w, (g) => {
      const put = (x, y, size) => {
        g.save(); g.translate(x * w, y * w); g.scale(size * w / 100, size * w / 100); g.fill(suit); g.restore();
      };
      g.fillStyle = red ? '#c4001a' : '#111';
      g.font = '700 ' + w * 0.5 + 'px -apple-system, "Helvetica Neue", Arial, sans-serif';
      g.textBaseline = 'top';
      g.fillText(card[0] === 'T' ? '10' : card[0], w * 0.07, w * 0.06, w * 0.5);
      put(0.62, 0.08, 0.32);
      put(0.18, 0.72, 0.64);
    });
  }

  /* ---- The dancer ----
   * Measured in body heights, from the ground up, with x = 0 in the middle.
   * Limbs are [upper, lower] in degrees: 0 hangs down, 90 points out to its own
   * side, 180 points up. Right means the right of the screen.
   */
  const TORSO = 0.29, HEAD = 0.105, ARM = 0.165, LEG = 0.215;
  const DOTS = { head: 12, body: 6, arm: 7, leg: 10 };            // 12 + 6 + 14 + 20 = one deck

  const pose = (armL, armR, legL, legR, lean, x) => ({ armL, armR, legL, legR, lean: lean || 0, x: x || 0 });
  const mirror = (p) => pose(p.armR, p.armL, p.legR, p.legL, -p.lean, -p.x);
  const POSES = {
    stand: pose([22, 12], [22, 12], [9, 9], [9, 9]),
    waveOut: pose([55, -50], [125, 120], [9, 9], [12, 12], 3),
    waveIn: pose([55, -50], [125, 185], [9, 9], [12, 12], -3),
    pointR: pose([50, -50], [132, 132], [32, 4], [20, 20], 9, 0.07),
    kickR: pose([115, 140], [80, 60], [4, 4], [82, 68], -13, -0.05),
    dip: pose([80, 170], [80, 170], [52, -22], [52, -22]),
    open: pose([145, 165], [145, 165], [27, 27], [27, 27]),
    shut: pose([25, 10], [25, 10], [4, 4], [4, 4]),
    cheer: pose([138, 150], [138, 150], [22, 22], [22, 22])
  };
  POSES.pointL = mirror(POSES.pointR);
  POSES.kickL = mirror(POSES.kickR);

  // Steps are [pose, beats, hop, turns]. The dancer bursts at the top of the last.
  const DANCE = [
    ['waveOut', 1], ['waveIn', 1], ['waveOut', 1], ['waveIn', 1],
    ['pointR', 1], ['pointL', 1], ['pointR', 1], ['pointL', 1],
    ['kickR', 1, 0.05], ['kickL', 1, 0.05], ['kickR', 1, 0.05], ['kickL', 1, 0.05],
    ['open', 1, 0.07], ['shut', 1, 0.07], ['open', 1, 0.07], ['shut', 1, 0.07],
    ['dip', 1], ['shut', 2, 0.16, 1],
    ['dip', 1.5], ['cheer', 2, 0.24]
  ];

  const mix = (a, b, v) => Array.isArray(a) ? a.map((n, i) => mix(n, b[i], v)) : a + (b - a) * v;
  const blend = (a, b, v) => { const p = {}; Object.keys(a).forEach((k) => { p[k] = mix(a[k], b[k], v); }); return p; };

  // Where the 52 cards go for a pose, as { x, y, roll }. The lower foot is on
  // the ground, so bending the knees brings the whole body down.
  function figure(p) {
    const rad = Math.PI / 180, dots = [];
    const limb = (from, side, angles, length) => {
      const points = [from];
      angles.forEach((a) => {
        const last = points[points.length - 1];
        points.push({ x: last.x + side * Math.sin(a * rad) * length, y: last.y - Math.cos(a * rad) * length });
      });
      return points;
    };
    const reach = (angles) => LEG * (Math.cos(angles[0] * rad) + Math.cos(angles[1] * rad));
    const hip = { x: p.x, y: Math.max(reach(p.legL), reach(p.legR)) }, lean = p.lean * rad;
    const up = (d) => ({ x: hip.x + Math.sin(lean) * d, y: hip.y + Math.cos(lean) * d });
    // Cards along a line of equal pieces, each one turned to follow it.
    const along = (points, n, first) => {
      for (let i = 0; i < n; i++) {
        const at = (first + (1 - first) * i / (n - 1)) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(at));
        const a = points[k], b = points[k + 1];
        dots.push({ x: mix(a.x, b.x, at - k), y: mix(a.y, b.y, at - k), dx: a.x - b.x, dy: a.y - b.y });
      }
    };
    along(limb(hip, -1, p.legL, LEG), DOTS.leg, 0.08);
    along(limb(hip, 1, p.legR, LEG), DOTS.leg, 0.08);
    along([up(TORSO), hip], DOTS.body, 0);
    along(limb(up(TORSO * 0.88), -1, p.armL, ARM), DOTS.arm, 0.14);
    along(limb(up(TORSO * 0.88), 1, p.armR, ARM), DOTS.arm, 0.14);
    const middle = up(TORSO + HEAD + 0.03);
    for (let i = 0; i < DOTS.head; i++) {
      const a = i / DOTS.head * Math.PI * 2 + lean;
      dots.push({ x: middle.x + Math.sin(a) * HEAD, y: middle.y + Math.cos(a) * HEAD, dx: Math.cos(a), dy: -Math.sin(a) });
    }
    return dots;
  }

  /* ---- The shows ----
   * Each is given the stage (see play) and returns
   *   cards     every card, with its picture in `pic`
   *   place     (card, time) -> { x, y, w, roll, flip, depth }
   *   under     (time) draws whatever goes behind the cards
   *   leave     when the letters start to form
   *   wordsAt   when they are finished
   *   end       when everything is still
   */
  const SHOWS = {};

  SHOWS.tornado = function (stage) {
    const { o, g, W, H } = stage, plan = arrange(o.lines, o.area), count = plan.spots.length, wide = Math.min(W, H * 0.6);
    const wordsAt = LEAVE + plan.letters * PER_LETTER + FLY + 0.25;

    // Which spot each card heads for is mixed up, so every letter is drawn from
    // all over the tornado.
    const cards = stage.mixed(plan.spots).map((spot, i) => {
      const rand = Math.random;
      return Object.assign(stage.card(i), {
        spot: spot,
        start: i / count * POUR,
        leave: LEAVE + spot.letter * PER_LETTER + rand() * 0.25,
        high: Math.pow(rand(), 0.75), wide: 0.7 + rand() * 0.45, around: rand() * Math.PI * 2, phase: rand() * 6.28
      });
    });

    const turned = (t) => 3 * t + 0.75 * t * t;                      // spins faster and faster
    const middle = (t, h) => W / 2 + Math.sin(t * 1.6) * wide * 0.11 + Math.sin(t * 2.7 + h * 4) * wide * 0.05;
    const reach = (h) => wide * (0.05 + 0.4 * Math.pow(h, 1.4));
    const level = (h) => H * 0.9 - h * H * 0.76;

    function place(c, t) {
      if (t < c.start) { return stage.waiting(c); }
      const h = clamp(c.high + 0.07 * Math.sin(t * 1.3 + c.phase)), angle = c.around + turned(t) * (1.35 - 0.75 * h), r = reach(h) * c.wide;
      const near = Math.sin(angle), age = t - c.start;
      const p = {
        x: middle(t, h) + Math.cos(angle) * r, y: level(h) + near * r * 0.28,
        w: o.cardWidth * (0.6 + 0.25 * near), roll: c.roll * age, flip: c.flip * age, depth: near
      };
      const up = smooth(clamp(age / RISE));
      p.x = c.fromX + (p.x - c.fromX) * up;
      p.y = c.fromY + (p.y - c.fromY) * up;
      p.w = o.cardWidth + (p.w - o.cardWidth) * up;
      return stage.toLetter(p, c, t, wordsAt);
    }

    // Faint rings of wind, so the funnel has a shape between the cards.
    function under(t) {
      const strength = smooth(clamp((t - 0.4) / 1.2)) * (1 - smooth(clamp((t - LEAVE) / 1.4)));
      if (!strength) { return; }
      g.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const h = i / 25, r = reach(h) * 1.05, a = turned(t) * (1.5 - 0.7 * h) + i * 2.4;
        g.beginPath();
        g.ellipse(middle(t, h), level(h), r, r * 0.28, 0, a, a + 3.6);
        g.lineWidth = 1.5 + 5 * h;
        g.strokeStyle = 'rgba(255,255,255,' + 0.13 * strength + ')';
        g.stroke();
      }
    }

    return { cards, place, under, leave: LEAVE, wordsAt, end: wordsAt + WAVE + HOP };
  };

  SHOWS.dance = function (stage) {
    const { o, g, W, H } = stage, plan = arrange(o.lines, o.area), count = plan.spots.length;
    const size = Math.min(H * 0.55, W), floor = H * 0.53 + size / 2;

    const steps = [];
    let next = POUR + RISE * 0.6;                                    // the last few cards catch up
    DANCE.forEach((s) => {
      steps.push({ at: next, long: s[1] * BEAT, pose: POSES[s[0]], hop: s[2] || 0, turns: s[3] || 0 });
      next += s[1] * BEAT;
    });
    const leap = steps[steps.length - 1], boom = leap.at + leap.long / 2;
    const wordsAt = boom + BURST + plan.letters * PER_LETTER * 0.7 + FLY + 0.25;

    // The dancer at one moment: every dot's place on the screen.
    function dancer(t) {
      let n = steps.length - 1;
      while (n > 0 && steps[n].at > t) { n--; }
      const s = steps[n], v = clamp((t - s.at) / s.long), before = n ? steps[n - 1].pose : POSES.stand;
      const spin = smooth(v) * s.turns * Math.PI * 2, hop = Math.sin(v * Math.PI) * s.hop;
      // Each move is quick, then held until the next beat.
      const dots = figure(blend(before, s.pose, smooth(clamp((t - s.at) / Math.min(s.long, BEAT * 0.8))))).map((d) => ({
        x: W / 2 + d.x * Math.cos(spin) * size, y: floor - (d.y + hop) * size,
        roll: Math.atan2(d.dx * Math.cos(spin), d.dy)
      }));
      return { dots, spin, hop };
    }
    let latest = null, at = null;
    const now = (t) => {
      t = Math.min(t, boom);
      if (t !== at) { latest = dancer(t); at = t; }
      return latest;
    };

    // Every card is part of the dancer, a few deep, so there are enough to spell
    // with. The burst throws them outward to fill the screen.
    const total = DOTS.head + DOTS.body + 2 * (DOTS.arm + DOTS.leg), order = stage.mixed([...Array(total).keys()]);
    const last = dancer(boom).dots, heart = { x: W / 2, y: floor - (0.55 + leap.hop) * size };
    const cards = stage.mixed(plan.spots).map((spot, i) => {
      const dot = order[i % total], rand = Math.random;
      const angle = Math.atan2(last[dot].y - heart.y, last[dot].x - heart.x) + (rand() - 0.5) * 3, far = Math.sqrt(rand());
      return Object.assign(stage.card(i), {
        spot: spot, dot: dot, start: i / count * POUR,
        leave: boom + BURST + spot.letter * PER_LETTER * 0.7 + rand() * 0.25,
        burstX: heart.x + Math.cos(angle) * far * W * 0.5, burstY: heart.y + Math.sin(angle) * far * H * (Math.sin(angle) < 0 ? 0.36 : 0.45),
        near: 0.5 + rand() * 0.5, tumble: 1 + rand() * 11, phase: rand() * 6.28
      });
    });

    function place(c, t) {
      if (t < c.start) { return stage.waiting(c); }
      const d = now(t), dot = d.dots[c.dot], small = size * 0.07;
      if (t < boom) {
        const age = t - c.start, v = clamp(age / RISE), e = land(v), s = smooth(v);
        return {
          x: mix(c.fromX, dot.x, e), y: mix(c.fromY, dot.y, e), w: mix(o.cardWidth, small, s),
          roll: mix(c.roll * age, dot.roll, s), flip: c.flip * age * (1 - s) + d.spin, depth: 5 + c.dot / 100
        };
      }
      // Out fast, then hanging in the air, sinking a little.
      const age = t - boom, out = 1 - Math.exp(-5 * age);
      return stage.toLetter({
        x: mix(dot.x, c.burstX, out) + Math.sin(age * 2 + c.phase) * 6 * out, y: mix(dot.y, c.burstY, out) + 14 * age * age,
        w: mix(small, o.cardWidth * c.near, out), roll: dot.roll + c.roll * age, flip: c.tumble * age, depth: c.near
      }, c, t, wordsAt);
    }

    function under(t) {
      // A shadow on the floor, smaller while the dancer is in the air.
      const r = size * 0.27 * (1 - 1.5 * now(t).hop), strength = smooth(clamp((t - 0.6) / 1.2)) * (1 - clamp((t - boom) / 0.25));
      if (strength) {
        g.beginPath();
        g.ellipse(W / 2, floor + size * 0.03, r, r * 0.16, 0, 0, Math.PI * 2);
        g.fillStyle = 'rgba(0,0,0,' + 0.35 * strength + ')';
        g.fill();
      }
      // Rings rushing out from the burst.
      [0, 0.1].forEach((late) => {
        const v = (t - boom - late) / 0.6;
        if (v <= 0 || v >= 1) { return; }
        g.beginPath();
        g.arc(heart.x, heart.y, size * (0.1 + 0.9 * (1 - (1 - v) * (1 - v))), 0, Math.PI * 2);
        g.lineWidth = 1 + 16 * (1 - v);
        g.strokeStyle = 'rgba(255,255,255,' + 0.4 * (1 - v) + ')';
        g.stroke();
      });
    }

    return { cards, place, under, leave: boom, wordsAt, end: wordsAt + WAVE + HOP };
  };

  // The fireworks, in the order they go off: which deck along the bottom, when it
  // leaves, where on the screen it bursts, and the color of its sparks.
  const ROCKETS = [
    { pad: 2, at: 2.6, x: 0.46, y: 0.36, color: '255,213,74' },
    { pad: 4, at: 3.3, x: 0.64, y: 0.27, color: '255,255,255' },
    { pad: 0, at: 4, x: 0.36, y: 0.3, color: '255,150,110' },
    { pad: 5, at: 4.7, x: 0.6, y: 0.4, color: '255,213,74' },
    { pad: 1, at: 5.4, x: 0.38, y: 0.24, color: '255,255,255' },
    { pad: 3, at: 5.65, x: 0.6, y: 0.34, color: '255,213,74' }
  ];

  SHOWS.fireworks = function (stage) {
    const { o, g, W, H } = stage, plan = arrange(o.lines, o.area), count = plan.spots.length;
    const deckWidth = o.cardWidth * 0.75, thick = o.cardWidth * 0.014, floor = H * 0.98;

    // One deck for each firework, waiting in a row along the bottom. One nearer
    // the side of the screen makes a smaller burst, so its cards stay in view.
    const shells = ROCKETS.map((r) => {
      const x = r.x * W, y = r.y * H;
      return {
        fromX: (r.pad + 0.5) / ROCKETS.length * W, fromY: floor - deckWidth * SHAPE / 2, x, y, launch: r.at, boom: r.at + CLIMB,
        size: Math.min(W * 0.42, H * 0.21, Math.min(x, W - x) - o.cardWidth * 0.3), color: r.color, cards: []
      };
    });
    const climb = (s, t) => {
      const v = clamp((t - s.launch) / CLIMB), e = 1 - (1 - v) * (1 - v);
      return { x: mix(s.fromX, s.x, e * v), y: mix(s.fromY, s.y, e) };
    };

    const cards = stage.mixed(plan.spots).map((spot, i) => {
      const shell = shells[i % shells.length], c = Object.assign(stage.card(i), { spot, shell, slot: shell.cards.length, start: i / count * POUR });
      shell.cards.push(c);
      return c;
    });

    // Each burst is two rings. Its cards shoot out, slow down in the air, and
    // flutter to a heap along the floor.
    const thrown = (age) => 1 - Math.exp(-4 * age);
    const fallen = (age) => H * 0.42 * (age - (1 - Math.exp(-1.5 * age)) / 1.5);
    const height = (c, age) => c.shell.y + c.outY * thrown(age) + fallen(age) * c.heavy;
    shells.forEach((s) => {
      const outer = Math.round(s.cards.length * 0.6);
      s.cards.forEach((c, n) => {
        const rand = Math.random, ring = n < outer, angle = (ring ? n / outer : (n - outer + 0.5) / (s.cards.length - outer)) * Math.PI * 2 + (rand() - 0.5) * 0.12;
        const far = s.size * (ring ? 1 : 0.55) * (0.95 + rand() * 0.1);
        c.outX = Math.cos(angle) * far;
        c.outY = Math.sin(angle) * far;
        c.point = Math.atan2(Math.cos(angle), -Math.sin(angle));     // the way it is thrown
        c.near = 0.36 + rand() * 0.3;
        c.heavy = 0.88 + rand() * 0.3;
        c.phase = rand() * 6.28;
        const w = o.cardWidth * c.near, edge = w * 0.75;
        c.drift = mix(s.x + c.outX, mix(edge, W - edge, rand()), 0.55);
        c.drift = Math.max(edge, Math.min(W - edge, c.drift)) - s.x - c.outX;
        // The smaller cards are at the back of the heap, so they lie higher.
        const rest = floor - w * SHAPE / 2 - ((0.66 - c.near) / 0.3 * 0.7 + rand() * 0.3) * H * 0.075;
        let early = 0, late = 10;
        for (let k = 0; k < 30; k++) { const half = (early + late) / 2; if (height(c, half) < rest) { early = half; } else { late = half; } }
        c.falls = late;
        c.flips = Math.PI * (2 + Math.floor(rand() * 4));              // whole or half turns, so it lands flat
      });
    });

    const rise = Math.max(...cards.map((c) => c.shell.boom + c.falls)) + 0.4;
    cards.forEach((c) => { c.leave = rise + c.spot.line * 0.35 + clamp(c.spot.x / W) * 0.5 + Math.random() * 0.2; });
    const wordsAt = rise + (o.lines.length - 1) * 0.35 + 0.7 + FLY + 0.1;

    // Where a card is, this long after its firework went off.
    function flying(c, age) {
      age = Math.min(age, c.falls);
      const v = age / c.falls;
      return {
        x: c.shell.x + c.outX * thrown(age) + c.drift * smooth(v) + Math.sin(age * 4 + c.phase) * Math.sin(v * Math.PI) * o.cardWidth * 0.15,
        y: height(c, age)
      };
    }

    function place(c, t) {
      if (t < c.start) { return stage.waiting(c); }
      const s = c.shell, side = (c.slot - s.cards.length / 2) * thick * 0.4;
      if (t < s.boom) {
        const age = t - c.start, v = smooth(clamp(age / GATHER)), deck = climb(s, t);
        return {
          x: mix(c.fromX, deck.x + side, v), y: mix(c.fromY, deck.y - c.slot * thick, v), w: mix(o.cardWidth, deckWidth, v),
          roll: c.roll * age * (1 - v), flip: c.flip * age * (1 - v), depth: 5 + c.slot / 100
        };
      }
      const age = Math.min(t - s.boom, c.falls), out = thrown(age), p = flying(c, age), stack = 1 - out;
      return stage.toLetter({
        x: p.x + side * stack, y: p.y - c.slot * thick * stack, w: mix(deckWidth, o.cardWidth * c.near, out),
        roll: c.point * out + c.roll * 0.5 * age, flip: c.flips * age / c.falls, depth: c.near
      }, c, t, wordsAt);
    }

    function under(t) {
      g.lineCap = 'round';
      shells.forEach((s) => {
        const age = t - s.boom;
        // Sparks trailing the deck on its way up.
        if (t > s.launch && age < 0.35) {
          const head = climb(s, t), fade = 1 - clamp(age / 0.35);
          for (let i = 1; i <= 30; i++) {
            const at = climb(s, t - i * 0.012), old = i / 31;
            if (at.y - head.y < 1 && age < 0) { continue; }
            g.beginPath();
            g.arc(at.x + Math.sin(i * 2.4 + t * 30) * deckWidth * (0.12 + 0.3 * old), at.y + deckWidth * 0.6, deckWidth * 0.075 * (1.2 - old), 0, Math.PI * 2);
            g.fillStyle = 'rgba(' + s.color + ',' + 0.9 * fade * (1 - old) + ')';
            g.fill();
          }
        }
        if (age <= 0) { return; }
        // The flash, and a ring rushing out.
        if (age < 0.45) {
          const v = age / 0.45, r = s.size * (0.5 + 0.9 * v), glow = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
          glow.addColorStop(0, 'rgba(255,255,255,' + 0.9 * (1 - v) + ')');
          glow.addColorStop(0.35, 'rgba(' + s.color + ',' + 0.5 * (1 - v) + ')');
          glow.addColorStop(1, 'rgba(' + s.color + ',0)');
          g.fillStyle = glow;
          g.beginPath();
          g.arc(s.x, s.y, r, 0, Math.PI * 2);
          g.fill();
        }
        // Loose sparks, thrown a little past the cards.
        if (age < 1.3) {
          g.beginPath();
          for (let i = 0; i < 40; i++) {
            const a = i * 2.4, far = s.size * (0.75 + 0.6 * ((i * 7) % 11) / 10);
            const spark = (v) => ({ x: s.x + Math.cos(a) * far * thrown(v), y: s.y + Math.sin(a) * far * thrown(v) + H * 0.07 * v * v });
            const from = spark(Math.max(0, age - 0.05)), to = spark(age);
            g.moveTo(from.x, from.y);
            g.lineTo(to.x, to.y + 0.1);
          }
          g.lineWidth = o.cardWidth * 0.07;
          g.strokeStyle = 'rgba(' + s.color + ',' + (1 - age / 1.3) + ')';
          g.stroke();
        }
        // A streak behind every card.
        if (age < 0.9) {
          g.beginPath();
          s.cards.forEach((c) => {
            const a = flying(c, Math.max(0, age - 0.22)), b = flying(c, age);
            g.moveTo(a.x, a.y);
            g.lineTo(b.x, b.y);
          });
          g.lineWidth = o.cardWidth * 0.06;
          g.strokeStyle = 'rgba(' + s.color + ',' + 0.85 * (1 - age / 0.9) + ')';
          g.stroke();
        }
      });
    }

    return { cards, place, under, leave: rise, wordsAt, end: wordsAt + WAVE + HOP };
  };

  /* ---- Playing one ----
   * o.show      which show, by its name in SHOWS
   * o.lines     the words, one string for each line
   * o.area      where they go: { left, top, width, height } on the screen
   * o.piles     the four foundations: { x, y, suit }, by their top left corners
   * o.cardWidth, o.paths (suit shapes), o.back (an image for the card backs)
   * o.instant   skip the show
   * o.onWords   called once, when the words are ready
   */
  function play(o) {
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    canvas.id = 'party';
    document.body.appendChild(canvas);
    const box = canvas.getBoundingClientRect(), W = box.width, H = box.height, sharp = Math.min(root.devicePixelRatio || 1, 3);
    canvas.width = W * sharp;
    canvas.height = H * sharp;

    const pics = {}, RANKS = 'KQJT98765432A';
    const backPic = picture(Math.round(o.cardWidth * 2), (c, w, h) => { try { c.drawImage(o.back, 0, 0, w, h); } catch (e) { c.fillStyle = '#24508f'; c.fillRect(0, 0, w, h); } });

    // What every show needs.
    const stage = {
      o, g, W, H,
      mixed: (list) => {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
        return out;
      },
      // The i-th card off the foundations, taking one from each in turn.
      card: (i) => {
        const pile = o.piles[i % 4], name = RANKS[Math.floor(i / 4) % 13] + pile.suit;
        pics[name] = pics[name] || face(name, Math.round(o.cardWidth * 2), o.paths);
        return {
          pic: pics[name], i: i, fromX: pile.x + o.cardWidth / 2, fromY: pile.y + o.cardWidth * SHAPE / 2,
          roll: (Math.random() - 0.5) * 5, flip: 3 + Math.random() * 5
        };
      },
      waiting: (c) => ({ x: c.fromX, y: c.fromY, w: o.cardWidth, roll: 0, flip: 0, depth: -10 - c.i }),
      // Takes a card from where the show has it, p, to its place in a letter.
      toLetter: (p, c, t, wordsAt) => {
        const out = clamp((t - c.leave) / FLY);
        if (!out) { return p; }
        const e = land(out), s = smooth(out);
        p.x += (c.spot.x - p.x) * e;
        p.y += (c.spot.y - p.y) * e;
        p.w += (c.spot.size - p.w) * s;
        p.roll *= 1 - s;
        p.flip *= 1 - s;
        p.depth += 3 * s;
        const ripple = (t - wordsAt - (c.spot.x / W + c.spot.line * 0.35) / (0.65 + 0.35 * o.lines.length) * WAVE) / HOP;
        if (ripple > 0 && ripple < 1) {
          p.y -= Math.sin(ripple * Math.PI) * c.spot.size * 0.9;
          p.w *= 1 + 0.35 * Math.sin(ripple * Math.PI);
          p.depth += 1;
        }
        return p;
      }
    };
    const show = SHOWS[o.show](stage), wordsAt = show.wordsAt, end = show.end;

    function draw(t) {
      g.setTransform(sharp, 0, 0, sharp, 0, 0);
      g.clearRect(0, 0, W, H);
      g.fillStyle = 'rgba(0,0,0,' + (0.45 * smooth(clamp(t / 1.5)) - 0.15 * smooth(clamp((t - show.leave) / 2))) + ')';
      g.fillRect(0, 0, W, H);
      show.under(t);
      show.cards.map((c) => ({ c: c, p: show.place(c, t) })).sort((a, b) => a.p.depth - b.p.depth).forEach((d) => {
        const p = d.p, turn = Math.cos(p.flip), h = p.w * SHAPE;
        const cos = Math.cos(p.roll) * sharp, sin = Math.sin(p.roll) * sharp, thin = Math.max(0.06, Math.abs(turn));
        g.setTransform(cos * thin, sin * thin, -sin, cos, p.x * sharp, p.y * sharp);
        g.drawImage(turn >= 0 ? d.c.pic : backPic, -p.w / 2, -h / 2, p.w, h);
      });
    }

    let time = 0, before = null, frame = null, told = false;
    function step(now) {
      // A pause, such as leaving the app, does not skip ahead.
      time += before === null ? 0 : Math.min(0.05, (now - before) / 1000);
      before = now;
      draw(Math.min(time, end));
      if (time >= wordsAt && !told) { told = true; canvas.className = 'done'; o.onWords(); }
      frame = time < end ? root.requestAnimationFrame(step) : null;
    }
    function skip() { if (time < wordsAt) { time = wordsAt; } }

    canvas.addEventListener('pointerdown', skip);
    if (o.instant) { time = end; }
    step(root.performance.now());

    return {
      width: W, height: H,
      stop: () => { root.cancelAnimationFrame(frame); canvas.remove(); }
    };
  }

  root.Party = { play, dotsOf, arrange, figure, POSES, SHOWS, FONT };
})(this);
