/* Fitnessray 动作动画引擎
 * 2D 侧面火柴人：两段式反向运动学（IK）+ 关键帧插值，画在 canvas 上。
 * 坐标系：240 × 200，地面 y = 184，人默认面朝右（+x）。
 */
(function (root) {
  'use strict';

  var VW = 240, VH = 200, G = 184;
  var LEN = { torso: 46, neck: 17, head: 10, ua: 27, fa: 25, th: 38, sh: 37, foot: 13 };
  var RAD = Math.PI / 180;

  /* ---------- 数学 ---------- */
  function ik(a, b, l1, l2, sign) {
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var d = Math.hypot(dx, dy) || 0.0001;
    var ux = dx / d, uy = dy / d;
    var dd = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
    var x = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
    var h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    var px = -uy, py = ux;
    return [
      [a[0] + ux * x + px * h * sign, a[1] + uy * x + py * h * sign],
      [a[0] + ux * dd, a[1] + uy * dd]
    ];
  }

  function lerp(a, b, t) {
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
    if (Array.isArray(a) && Array.isArray(b)) return a.map(function (v, i) { return lerp(v, b[i], t); });
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      var o = {}, k;
      for (k in a) o[k] = (k in b) ? lerp(a[k], b[k], t) : a[k];
      for (k in b) if (!(k in a)) o[k] = b[k];
      return o;
    }
    return t < 0.5 ? a : b;
  }

  var EASE = {
    io: function (t) { return 0.5 - 0.5 * Math.cos(Math.PI * t); },
    lin: function (t) { return t; }
  };

  /* 目标点：数组 = 绝对坐标；{s:[dx,dy]} = 相对肩膀；{h:[dx,dy]} = 相对髋 */
  function resolve(t, sh, hip) {
    if (Array.isArray(t)) return t;
    if (t && t.s) return [sh[0] + t.s[0], sh[1] + t.s[1]];
    if (t && t.h) return [hip[0] + t.h[0], hip[1] + t.h[1]];
    return [sh[0], sh[1] + 50];
  }

  /* bend 是数字时 = IK 弯曲方向；是点时 = 直接指定肘/膝位置（用于出画面的动作，自带透视缩短） */
  function limb(rootPt, target, l1, l2, bend, sh, hip) {
    var end = resolve(target, sh, hip);
    if (bend && typeof bend === 'object') return [rootPt, resolve(bend, sh, hip), end];
    var r = ik(rootPt, end, l1, l2, bend == null ? 1 : bend);
    return [rootPt, r[0], r[1]];
  }

  function num(v, d) { return v == null ? d : v; }

  function solveSide(p) {
    var hip = p.hip;
    var th = p.sh ? Math.atan2(p.sh[0] - hip[0], -(p.sh[1] - hip[1])) : num(p.torso, 0) * RAD;
    var td = [Math.sin(th), -Math.cos(th)];
    var sh = [hip[0] + td[0] * LEN.torso, hip[1] + td[1] * LEN.torso];
    var na = th + num(p.neck, 0) * RAD;
    var nd = [Math.sin(na), -Math.cos(na)];
    var fd = [-nd[1], nd[0]];
    var hf = num(p.hf, 0);
    var head = [sh[0] + nd[0] * LEN.neck + fd[0] * hf, sh[1] + nd[1] * LEN.neck + fd[1] * hf];
    var armN = limb(sh, p.hN, LEN.ua * num(p.uaN, 1), LEN.fa * num(p.faN, 1), num(p.eN, 1), sh, hip);
    var armF = limb(sh, p.hF, LEN.ua * num(p.uaF, 1), LEN.fa * num(p.faF, 1), num(p.eF, 1), sh, hip);
    var legN = limb(hip, p.fN, LEN.th, LEN.sh, num(p.kN, -1), sh, hip);
    var legF = limb(hip, p.fF, LEN.th, LEN.sh, num(p.kF, -1), sh, hip);
    var fs = num(p.footScale, 1);
    function foot(leg, ang) {
      var a = num(ang, 0) * RAD, an = leg[2], c = Math.cos(a), s = Math.sin(a);
      return [[an[0] - c * 3 * fs, an[1] - s * 3 * fs], [an[0] + c * LEN.foot * fs, an[1] + s * LEN.foot * fs]];
    }
    return {
      view: 'side', hip: hip, sh: sh, head: head, td: td, nd: nd, fd: fd,
      front: [-td[1], td[0]],
      armN: armN, armF: armF, legN: legN, legF: legF,
      footN: foot(legN, p.toeN), footF: foot(legF, p.toeF),
      face: p.face !== false
    };
  }

  function solveFront(p) {
    var pel = p.pel;
    var neck = [pel[0], pel[1] - LEN.torso];
    var shL = [neck[0] - 15, neck[1] + 3], shR = [neck[0] + 15, neck[1] + 3];
    var head = [neck[0], neck[1] - LEN.neck];
    function arm(s, el, ha, m) { return [s, [s[0] + el[0] * m, s[1] + el[1]], [s[0] + ha[0] * m, s[1] + ha[1]]]; }
    var hipL = [pel[0] - 9, pel[1]], hipR = [pel[0] + 9, pel[1]];
    var anL = [pel[0] - 11, 180], anR = [pel[0] + 11, 180];
    function leg(h, a) { return [h, [(h[0] + a[0]) / 2, (h[1] + a[1]) / 2], a]; }
    return {
      view: 'front', pel: pel, neck: neck, head: head, shL: shL, shR: shR, hipL: hipL, hipR: hipR,
      armL: arm(shL, p.el, p.ha, -1), armR: arm(shR, p.el, p.ha, 1),
      legL: leg(hipL, anL), legR: leg(hipR, anR),
      footL: [[anL[0] + 2, anL[1]], [anL[0] - 8, anL[1] + 2]],
      footR: [[anR[0] - 2, anR[1]], [anR[0] + 8, anR[1] + 2]]
    };
  }

  /* ---------- 关键帧编译 ---------- */
  function compile(m) {
    var prev = null;
    var frames = m.frames.map(function (f) {
      var pose = Object.assign({}, prev || {}, f.pose);
      prev = pose;
      return { pose: pose, t: num(f.t, 1), hold: num(f.hold, 0), label: f.label || '' };
    });
    var n = frames.length, segs = [], total = 0;
    frames.forEach(function (f, i) {
      if (f.t > 0) { segs.push({ a: (i - 1 + n) % n, b: i, d: f.t, label: f.label, i: i }); total += f.t; }
      if (f.hold > 0) { segs.push({ a: i, b: i, d: f.hold, label: f.label, i: i }); total += f.hold; }
    });
    m.frames = frames; m.segs = segs; m.total = total;
    m.ease = EASE[m.ease] || EASE.io;
    m.solve = m.view === 'front' ? solveFront : solveSide;
    return m;
  }

  function poseAt(m, time) {
    var cyc = Math.floor(time / m.total);
    var t = time - cyc * m.total;
    for (var i = 0; i < m.segs.length; i++) {
      var s = m.segs[i];
      if (t <= s.d || i === m.segs.length - 1) {
        var pose = s.a === s.b ? m.frames[s.a].pose
          : lerp(m.frames[s.a].pose, m.frames[s.b].pose, m.ease(Math.min(1, t / s.d)));
        return { pose: pose, label: s.label, idx: s.i, cycle: cyc };
      }
      t -= s.d;
    }
  }

  /* ---------- 画图工具 ---------- */
  function line(ctx, pts, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
  function dot(ctx, p, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); }
  function rr(ctx, x, y, w, h, r, col) {
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.fill();
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function off(p, v, k) { return [p[0] + v[0] * k, p[1] + v[1] * k]; }

  /* 竞技壶铃的常见配色：8 粉 / 12 蓝 / 16 黄 / 20 紫 / 24 绿 / 28 橙 / 32 红 */
  var KB = [[0, '#9AA3B5'], [8, '#E2729F'], [12, '#3A78D8'], [16, '#EDBE2C'], [20, '#8E5DC8'], [24, '#2F9D5D'], [28, '#EE7F2D'], [32, '#D63E3E']];
  function kbColor(kg) {
    var c = KB[0][1];
    for (var i = 0; i < KB.length; i++) if ((kg || 0) >= KB[i][0]) c = KB[i][1];
    return c;
  }
  function kettlebell(ctx, c, hand, kg, r) {
    r = r || 9;
    ctx.lineCap = 'round';
    line(ctx, [[hand[0] - r * 0.62, hand[1] + r * 0.95], [hand[0] - r * 0.55, hand[1] - 0.5], [hand[0] + r * 0.55, hand[1] - 0.5], [hand[0] + r * 0.62, hand[1] + r * 0.95]], 3, c.propDark);
    dot(ctx, [hand[0], hand[1] + r * 1.75], r, kbColor(kg));
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.beginPath(); ctx.arc(hand[0] - r * 0.35, hand[1] + r * 1.4, r * 0.32, 0, Math.PI * 2); ctx.fill();
  }

  var S = {
    floor: function (ctx, c, k, scroll) {
      line(ctx, [[6, G + 1], [234, G + 1]], 2, c.floor);
      if (scroll) {
        var o = (k.time * scroll) % 26;
        ctx.globalAlpha = 0.7;
        for (var x = 240 - o; x > -20; x -= 26) line(ctx, [[x, G + 7], [x + 10, G + 7]], 2, c.floor);
        ctx.globalAlpha = 1;
      }
    },
    shadow: function (ctx, c, x, w) {
      ctx.fillStyle = c.shadow; ctx.beginPath(); ctx.ellipse(x, G + 1, w, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    },
    keiser: function (ctx, c, side, pulley) {
      var x = side < 0 ? 14 : 214;
      rr(ctx, x, 26, 12, 158, 3, c.prop);
      rr(ctx, x - 10, 179, 32, 6, 2, c.prop);
      var pivot = [x + 6, 118];
      ctx.lineCap = 'round';
      line(ctx, [pivot, pulley], 6, c.prop);
      dot(ctx, pivot, 4.5, c.propDark);
      dot(ctx, pulley, 4.5, c.propDark);
    },
    cable: function (ctx, c, from, to) { line(ctx, [from, to], 1.6, c.propDark); },
    handle: function (ctx, c, p) { line(ctx, [[p[0], p[1] - 4], [p[0], p[1] + 4]], 4, c.propDark); },
    mat: function (ctx, c, x0, x1) { rr(ctx, x0, G - 3, x1 - x0, 4, 2, c.mat); },
    wall: function (ctx, c, x) { ctx.fillStyle = c.wall; ctx.fillRect(0, 0, x, G); line(ctx, [[x, 4], [x, G]], 2.5, c.prop); }
  };

  /* ---------- 绘制整个人 ---------- */
  function glowPaths(s, key) {
    if (s.view === 'front') {
      if (key === 'ua') return [[s.armL[0], s.armL[1]], [s.armR[0], s.armR[1]]];
      if (key === 'back') return [[s.shL, s.shR]];
      return [];
    }
    var mid = function (a, b, t) { return mix(a, b, t); };
    switch (key) {
      case 'thigh': return [[s.legF[0], s.legF[1]], [s.legN[0], s.legN[1]]];
      case 'thighN': return [[s.legN[0], s.legN[1]]];
      case 'hams': return [[off(s.legN[0], s.front, -2), off(s.legN[1], s.front, -2)]];
      case 'shin': return [[s.legN[1], s.legN[2]]];
      case 'ua': return [[s.armF[0], s.armF[1]], [s.armN[0], s.armN[1]]];
      case 'fa': return [[s.armN[1], s.armN[2]]];
      case 'torso': return [[s.hip, s.sh]];
      case 'core': return [[mid(s.hip, s.sh, 0.08), mid(s.hip, s.sh, 0.7)]];
      case 'chest': return [[off(mid(s.hip, s.sh, 0.55), s.front, 4), off(s.sh, s.front, 4)]];
      case 'back': return [[off(mid(s.hip, s.sh, 0.45), s.front, -4), off(s.sh, s.front, -4)]];
      case 'lowback': return [[off(s.hip, s.front, -4), off(mid(s.hip, s.sh, 0.45), s.front, -4)]];
      case 'glute': return [[off(off(s.hip, s.front, -6), s.td, -3), off(off(s.hip, s.front, -6), s.td, 6)]];
      case 'neck': return [[s.sh, mix(s.sh, s.head, 0.75)]];
    }
    return [];
  }

  function drawSide(ctx, c, s, m, k) {
    var near = c.fig, far = c.far, W = 7.5;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 发力部位光晕
    if (m.focus && k.glow !== false) {
      ctx.globalAlpha = 0.45 + 0.25 * Math.sin(k.time * 3.2);
      m.focus.forEach(function (f) { glowPaths(s, f).forEach(function (p) { line(ctx, p, 17, c.glow); }); });
      ctx.globalAlpha = 1;
    }
    line(ctx, s.legF, W, far); line(ctx, s.footF, 6, far);
    line(ctx, s.armF, W - 0.5, far); dot(ctx, s.armF[2], 3.6, far);
    if (m.far) m.far(ctx, c, s, k);
    line(ctx, [s.hip, s.sh], 11, near);
    line(ctx, [s.sh, mix(s.sh, s.head, 0.7)], 6, near);
    dot(ctx, s.head, LEN.head, near);
    if (s.face) {
      dot(ctx, off(off(s.head, s.fd, 5.2), s.nd, 1.6), 1.6, c.stage);
    }
    if (m.mid) m.mid(ctx, c, s, k);
    line(ctx, s.legN, W, near); line(ctx, s.footN, 6, near);
    line(ctx, s.armN, W - 0.5, near); dot(ctx, s.armN[2], 3.8, near);
    if (m.front) m.front(ctx, c, s, k);
  }

  function drawFront(ctx, c, s, m, k) {
    var col = c.fig, W = 7.5;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (m.focus) {
      ctx.globalAlpha = 0.45 + 0.25 * Math.sin(k.time * 3.2);
      m.focus.forEach(function (f) { glowPaths(s, f).forEach(function (p) { line(ctx, p, 17, c.glow); }); });
      ctx.globalAlpha = 1;
    }
    line(ctx, s.legL, W, col); line(ctx, s.legR, W, col);
    line(ctx, s.footL, 6, col); line(ctx, s.footR, 6, col);
    line(ctx, [s.hipL, s.hipR], 8, col);
    line(ctx, [s.pel, s.neck], 11, col);
    line(ctx, [s.shL, s.shR], 8, col);
    line(ctx, [s.neck, mix(s.neck, s.head, 0.7)], 6, col);
    dot(ctx, s.head, LEN.head, col);
    line(ctx, s.armL, W - 0.5, col); dot(ctx, s.armL[2], 3.8, col);
    line(ctx, s.armR, W - 0.5, col); dot(ctx, s.armR[2], 3.8, col);
    if (m.front) m.front(ctx, c, s, k);
  }

  function render(ctx, m, time, c, opts) {
    var r = poseAt(m, time);
    var s = m.solve(r.pose);
    var k = { time: time, opts: opts || {}, pose: r.pose };
    ctx.clearRect(0, 0, VW, VH);
    if (m.scene) m.scene(ctx, c, s, k);
    if (s.view === 'side') {
      if (m.shadow !== false) S.shadow(ctx, c, (s.legN[2][0] + s.legF[2][0]) / 2 + 4, 26);
      drawSide(ctx, c, s, m, k);
    } else {
      S.shadow(ctx, c, s.pel[0], 30);
      drawFront(ctx, c, s, m, k);
    }
    return r;
  }

  /* ---------- 动作库 ---------- */
  var MOVES = {};
  function def(id, m) { m.id = id; m.view = m.view || 'side'; MOVES[id] = compile(m); }

  function walkFrames(o) {
    var hx = o.hipX || 110, gy = o.gy || 180, hy = o.hipY || 106, st = 20;
    var arm = function (sw) {
      if (o.carry) return { hN: { s: [3, 50] }, hF: { s: [1, 50] } };
      return { hN: { s: [sw * 13, 46] }, hF: { s: [-sw * 13, 46] } };
    };
    var dt = o.dt || 0.3;
    return [
      { t: dt, pose: Object.assign({ hip: [hx, hy + 2], torso: o.lean || 2, neck: 0, fN: [hx + st, gy], toeN: 0, fF: [hx - st, gy - 4], toeF: 34 }, arm(-1)), label: o.label },
      { t: dt, pose: Object.assign({ hip: [hx, hy - 1], fN: [hx + 1, gy], toeN: 0, fF: [hx + 4, gy - 11], toeF: -6 }, arm(0)), label: o.label },
      { t: dt, pose: Object.assign({ hip: [hx, hy + 2], fN: [hx - st, gy - 4], toeN: 34, fF: [hx + st, gy], toeF: 0 }, arm(1)), label: o.label },
      { t: dt, pose: Object.assign({ hip: [hx, hy - 1], fN: [hx + 4, gy - 11], toeN: -6, fF: [hx + 1, gy], toeF: 0 }, arm(0)), label: o.label }
    ];
  }

  // 跑步机快走（热身 / 收尾）
  def('walk', {
    ease: 'lin', shadow: false,
    frames: walkFrames({ label: '快走 · 能说完整句子' }),
    scene: function (ctx, c, s, k) {
      rr(ctx, 30, G - 1, 172, 9, 3, c.prop);
      var o = (k.time * 68) % 22;
      ctx.lineCap = 'round';
      for (var x = 196 - o; x > 34; x -= 22) line(ctx, [[x, G + 3], [x - 8, G + 3]], 1.6, c.stage);
      line(ctx, [[196, G + 2], [184, 98]], 5, c.prop);
      rr(ctx, 168, 84, 28, 14, 3, c.prop);
      line(ctx, [[184, 114], [150, 114]], 4, c.prop);
      line(ctx, [[20, G + 9], [220, G + 9]], 2, c.floor);
    }
  });

  // 饭后散步（休息日）
  def('stroll', {
    ease: 'lin',
    frames: walkFrames({ label: '饭后散步 15–20 分钟', dt: 0.34 }),
    scene: function (ctx, c, s, k) { S.floor(ctx, c, k, 60); }
  });

  // 高脚杯深蹲 / 自重深蹲
  function squat(withKb) {
    var top = withKb
      ? { hN: { s: [13, 2] }, hF: { s: [12, 3] } }
      : { hN: { s: [40, 14] }, hF: { s: [39, 15] } };
    var bot = withKb
      ? { hN: { s: [13, 2] }, hF: { s: [12, 3] } }
      : { hN: { s: [48, 6] }, hF: { s: [47, 7] } };
    return {
      focus: ['thigh', 'glute'],
      frames: [
        { t: 1.0, hold: 0.7, label: '脚掌踩地 · 发力站起', pose: Object.assign({ hip: [110, 105], torso: 4, neck: 0, fN: [118, 180], fF: [114, 180], toeN: 0, toeF: 0 }, top) },
        { t: 2.0, hold: 0.5, label: '慢慢坐下 2 秒 · 轻碰凳子', pose: Object.assign({ hip: [90, 146], torso: 30, neck: -14 }, bot) }
      ],
      scene: function (ctx, c) {
        S.floor(ctx, c, {});
        if (withKb) { rr(ctx, 54, 152, 40, 6, 2, c.prop2); rr(ctx, 58, 156, 32, 28, 2, c.prop2); }
      },
      mid: withKb ? function (ctx, c, s, k) { kettlebell(ctx, c, mix(s.armN[2], s.armF[2], 0.5), k.opts.kg || 12, 8.5); } : null
    };
  }
  def('goblet_squat', squat(true));
  def('bw_squat', squat(false));

  // Keiser 站姿推胸（背对机器）
  def('chest_press', {
    focus: ['chest', 'ua'],
    frames: [
      { t: 2.0, hold: 0.4, label: '慢慢收回 2 秒', pose: { hip: [114, 107], torso: 8, neck: -6, hN: { s: [7, 6] }, hF: { s: [6, 7] }, fN: [138, 180], fF: [94, 176], toeN: 0, toeF: 30 } },
      { t: 1.0, hold: 0.35, label: '呼气 · 往前推', pose: { hN: { s: [47, 3] }, hF: { s: [46, 4] } } }
    ],
    scene: function (ctx, c) { S.floor(ctx, c, {}); S.keiser(ctx, c, -1, [62, 66]); },
    far: function (ctx, c, s) { S.cable(ctx, c, [62, 66], s.armF[2]); S.cable(ctx, c, [62, 66], s.armN[2]); },
    front: function (ctx, c, s) { S.handle(ctx, c, s.armN[2]); }
  });

  // 高位下拉
  def('lat_pulldown', {
    focus: ['back', 'ua'],
    frames: [
      { t: 2.0, hold: 0.3, label: '慢慢放回 2 秒', pose: { hip: [100, 138], torso: -8, neck: 6, hN: [105, 42], hF: [104, 43], fN: [142, 180], fF: [138, 180], toeN: 0, toeF: 0 } },
      { t: 1.0, hold: 0.6, label: '挺胸 · 横杆拉到锁骨', pose: { hN: [104, 98], hF: [103, 99] } }
    ],
    scene: function (ctx, c, s) {
      S.floor(ctx, c, {});
      rr(ctx, 194, 4, 10, 180, 3, c.prop);
      rr(ctx, 100, 4, 104, 7, 3, c.prop);
      dot(ctx, [106, 12], 4.5, c.propDark);
      rr(ctx, 72, 144, 46, 7, 3, c.prop2);
      rr(ctx, 92, 151, 7, 33, 2, c.prop2);
      line(ctx, [[150, 133], [194, 133]], 4, c.prop);
      rr(ctx, 124, 128, 30, 9, 4, c.prop2);
      S.cable(ctx, c, [106, 12], mix(s.armN[2], s.armF[2], 0.5));
    },
    mid: function (ctx, c, s) {
      var h = mix(s.armN[2], s.armF[2], 0.5);
      line(ctx, [[h[0] - 11, h[1] + 1], [h[0] + 11, h[1] - 1]], 4.5, c.propDark);
    }
  });

  // Keiser 站姿划船（面对机器）
  def('row', {
    focus: ['back', 'ua'],
    frames: [
      { t: 2.0, hold: 0.3, label: '慢慢放回 2 秒', pose: { hip: [96, 110], torso: 16, neck: -10, hN: { s: [49, 6] }, hF: { s: [48, 7] }, fN: [124, 180], fF: [84, 176], toeN: 0, toeF: 30 } },
      { t: 1.0, hold: 1.0, label: '拉到肚子 · 夹紧肩胛停 1 秒', pose: { torso: 8, neck: -4, hN: { s: [8, 31] }, hF: { s: [7, 32] } } }
    ],
    scene: function (ctx, c) { S.floor(ctx, c, {}); S.keiser(ctx, c, 1, [182, 74]); },
    far: function (ctx, c, s) { S.cable(ctx, c, [182, 74], s.armF[2]); S.cable(ctx, c, [182, 74], s.armN[2]); },
    front: function (ctx, c, s) { S.handle(ctx, c, s.armN[2]); }
  });

  // Face Pull（面对机器，绳索在脸的高度）
  def('face_pull', {
    focus: ['back', 'ua'],
    frames: [
      { t: 1.8, hold: 0.3, label: '慢慢放回', pose: { hip: [100, 105], torso: 0, neck: 0, hN: { s: [46, -13] }, hF: { s: [45, -12] }, eN: { s: [23, -3] }, eF: { s: [22, -2] }, fN: [120, 180], fF: [98, 179], toeN: 0, toeF: 10 } },
      { t: 1.0, hold: 0.8, label: '往脸拉 · 手肘张开比手高', pose: { torso: -3, hN: { s: [3, -21] }, hF: { s: [2, -20] }, eN: { s: [-12, -2] }, eF: { s: [-13, -1] } } }
    ],
    scene: function (ctx, c) { S.floor(ctx, c, {}); S.keiser(ctx, c, 1, [184, 46]); },
    far: function (ctx, c, s) { S.cable(ctx, c, [184, 46], s.armF[2]); },
    front: function (ctx, c, s) { S.cable(ctx, c, [184, 46], s.armN[2]); dot(ctx, s.armN[2], 2.6, c.propDark); }
  });

  // 死虫式（仰卧，头朝左）
  var DB0 = { hip: [132, 171], torso: -90, neck: 0, hN: { s: [0, -50] }, hF: { s: [3, -49] }, fN: [168, 134], fF: [165, 137], toeN: -40, toeF: -40, kN: -1, kF: -1 };
  def('dead_bug', {
    focus: ['core'], shadow: false,
    frames: [
      { t: 1.4, hold: 0.5, label: '手脚朝天 · 下背贴地', pose: DB0 },
      { t: 2.0, hold: 0.6, label: '对侧手脚慢慢伸远 · 呼气', pose: { hN: { s: [-50, -5] }, fF: [205, 163], toeF: -8 } },
      { t: 1.4, hold: 0.4, label: '收回', pose: { hN: DB0.hN, fF: DB0.fF, toeF: DB0.toeF } },
      { t: 2.0, hold: 0.6, label: '换另一侧', pose: { hF: { s: [-50, -4] }, fN: [206, 164], toeN: -8 } }
    ],
    scene: function (ctx, c) { S.floor(ctx, c, {}); S.mat(ctx, c, 36, 214); },
    front: function (ctx, c) { line(ctx, [[102, G - 6], [128, G - 6]], 3, c.accent); }
  });

  // 农夫行走
  def('farmer_carry', {
    ease: 'lin', focus: ['back', 'core'],
    frames: walkFrames({ carry: true, lean: 0, label: '肩膀下沉 · 站高 · 小步走' }),
    scene: function (ctx, c, s, k) { S.floor(ctx, c, k, 66); },
    far: function (ctx, c, s, k) { kettlebell(ctx, c, s.armF[2], k.opts.kg || 12, 8); },
    front: function (ctx, c, s, k) { kettlebell(ctx, c, s.armN[2], k.opts.kg || 12, 8); }
  });

  // 壶铃罗马尼亚硬拉 / 徒手髋铰链
  function hinge(withKb) {
    var hands = withKb ? { hN: { s: [3, 50] }, hF: { s: [2, 50] } } : { hN: { h: [5, -5] }, hF: { h: [4, -5] } };
    var handsB = withKb ? { hN: { s: [-5, 50] }, hF: { s: [-6, 50] } } : hands;
    return {
      focus: ['hams', 'glute'],
      frames: [
        { t: 1.0, hold: 0.5, label: '夹臀站直', pose: Object.assign({ hip: [104, 105], torso: 0, neck: 0, fN: [114, 180], fF: [110, 180], toeN: 0, toeF: 0 }, hands) },
        { t: 2.0, hold: 0.4, label: '屁股往后推 2 秒 · 背挺直', pose: Object.assign({ hip: [80, 116], torso: 62, neck: -8 }, handsB) }
      ],
      scene: function (ctx, c) { S.floor(ctx, c, {}); },
      mid: withKb ? function (ctx, c, s, k) { kettlebell(ctx, c, mix(s.armN[2], s.armF[2], 0.5), k.opts.kg || 16, 9); } : null
    };
  }
  def('kb_rdl', hinge(true));
  def('hip_hinge', hinge(false));

  // 分腿蹲（双手叉腰）
  def('split_squat', {
    focus: ['thighN', 'glute'],
    frames: [
      { t: 1.0, hold: 0.5, label: '前脚推地 · 站起', pose: { hip: [102, 112], torso: 2, neck: 0, hN: { h: [6, -4] }, hF: { h: [5, -4] }, fN: [128, 180], fF: [74, 175], toeN: 0, toeF: 28 } },
      { t: 2.0, hold: 0.4, label: '垂直往下 2 秒 · 后膝接近地面', pose: { hip: [100, 140], torso: 4 } }
    ],
    scene: function (ctx, c) { S.floor(ctx, c, {}); }
  });

  // 上斜俯卧撑（手撑凳子）
  function plank(ax, ay, phi) {
    var cs = Math.cos(phi * RAD), sn = Math.sin(phi * RAD);
    return { hip: [ax + 75 * cs, ay - 75 * sn], torso: 90 - phi };
  }
  def('incline_pushup', {
    focus: ['chest', 'ua'], shadow: false,
    frames: [
      { t: 1.0, hold: 0.5, label: '推起 · 头到脚一条直线', pose: Object.assign(plank(70, 177, 42), { neck: 0, hN: [170, 144], hF: [168, 145], fN: [70, 177], fF: [68, 177], toeN: 30, toeF: 30, kN: 1, kF: 1 }) },
      { t: 2.0, hold: 0.3, label: '胸口靠近凳子 2 秒', pose: plank(70, 177, 30) }
    ],
    scene: function (ctx, c) {
      S.floor(ctx, c, {});
      rr(ctx, 160, 146, 50, 7, 3, c.prop2);
      rr(ctx, 164, 153, 6, 31, 2, c.prop2); rr(ctx, 200, 153, 6, 31, 2, c.prop2);
    }
  });

  // 侧平板（面朝镜头，头在右）
  def('side_plank', {
    focus: ['core', 'glute'], shadow: false,
    frames: [
      { t: 1.2, hold: 0.6, label: '放下休息', pose: { hip: [122, 174], sh: [168, 152], neck: 0, face: false, hN: { s: [3, 30] }, faN: 0.25, eN: 1, hF: { h: [3, -9] }, eF: 1, fN: [52, 178], fF: [55, 175], toeN: 0, toeF: 0, footScale: 0.55, kN: -1, kF: -1 } },
      { t: 1.2, hold: 2.6, label: '抬起屁股 · 头到脚一条直线', pose: { hip: [125, 162], sh: [170, 151.5] } }
    ],
    scene: function (ctx, c) { S.floor(ctx, c, {}); S.mat(ctx, c, 36, 214); }
  });

  // 收下巴（背靠墙）
  def('chin_tuck', {
    focus: ['neck'],
    frames: [
      { t: 1.0, hold: 0.7, label: '放松', pose: { hip: [95, 105], torso: 0, neck: -7, hf: 7, hN: { s: [3, 50] }, hF: { s: [2, 50] }, fN: [103, 180], fF: [99, 180], toeN: 0, toeF: 0 } },
      { t: 1.0, hold: 2.6, label: '下巴往后收 · 后脑勺贴墙 · 停 5 秒', pose: { neck: 4, hf: -1.5 } }
    ],
    scene: function (ctx, c) { S.wall(ctx, c, 84); S.floor(ctx, c, {}); }
  });

  // 门框拉伸
  def('doorway_stretch', {
    focus: ['chest'],
    frames: [
      { t: 1.4, hold: 0.5, label: '前臂贴门框 · 手肘和肩一样高', pose: { hip: [100, 105], torso: 0, neck: 0, hN: [110, 35], hF: [109, 36], eN: [110, 60], eF: [109, 61], fN: [108, 180], fF: [100, 180], toeN: 0, toeF: 0 } },
      { t: 2.0, hold: 2.6, label: '身体前倾 · 胸口拉伸 30 秒', pose: { hip: [112, 108], torso: 12, fN: [134, 180], fF: [98, 178], toeF: 14 } }
    ],
    scene: function (ctx, c) {
      S.floor(ctx, c, {});
      rr(ctx, 107, 6, 7, 178, 2, c.prop2);
      rr(ctx, 100, 4, 22, 6, 2, c.prop2);
    }
  });

  // 靠墙天使（正面）
  def('wall_angel', {
    view: 'front', focus: ['back'],
    frames: [
      { t: 1.6, hold: 0.4, label: '手背、手肘贴墙 · W 字', pose: { pel: [120, 105], el: [24, 2], ha: [26, -22] } },
      { t: 2.0, hold: 0.4, label: '慢慢往上滑 · Y 字', pose: { el: [12, -25], ha: [21, -50] } }
    ],
    scene: function (ctx, c) {
      rr(ctx, 56, 0, 128, G, 0, c.wall);
      S.floor(ctx, c, {});
    }
  });

  /* ---------- 播放器：一个 rAF 循环驱动页面上所有可见的动画 ---------- */
  var players = [];
  var colors = null;
  var reduce = false;
  try { reduce = root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* noop */ }

  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    var v = function (n, d) { return (cs.getPropertyValue(n) || '').trim() || d; };
    colors = {
      fig: v('--fig', '#131c2e'), far: v('--fig-far', '#8a93a6'), prop: v('--prop', '#9aa3b5'),
      prop2: v('--prop-2', '#c9cfdb'), propDark: v('--prop-dark', '#4a5468'), floor: v('--floor', '#c9cfdb'),
      glow: v('--glow', '#ff5a3c'), accent: v('--accent', '#f5b700'), wall: v('--wall', '#e7eaf0'),
      mat: v('--mat', '#3a78d8'), stage: v('--stage', '#ffffff'), shadow: v('--shadow', 'rgba(0,0,0,.08)')
    };
    players.forEach(function (p) { p.dirty = true; });
  }

  var io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var p = e.target.__player;
      if (p) { p.visible = e.isIntersecting; p.dirty = true; }
    });
    tick.start();
  }) : null;

  function size(p) {
    var w = p.canvas.clientWidth || 240;
    var dpr = Math.min(root.devicePixelRatio || 1, 3);
    var bw = Math.round(w * dpr), bh = Math.round(w * VH / VW * dpr);
    if (p.canvas.width !== bw || p.canvas.height !== bh) { p.canvas.width = bw; p.canvas.height = bh; }
    p.scale = bw / VW;
  }

  function Player(canvas, moveId, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts || {};
    this.move = MOVES[moveId] || MOVES.walk;
    this.playing = this.opts.autoplay !== false && !reduce;
    this.time = this.opts.still != null ? this.opts.still : this.restTime();
    this.visible = !io;
    this.dirty = true;
    this.label = null;
    this.onLabel = this.opts.onLabel || null;
    canvas.__player = this;
    canvas.setAttribute('role', 'img');
    if (io) io.observe(canvas);
    players.push(this);
    // 先画一帧静止姿势，屏幕外的卡片也不会是空白
    try { if (canvas.clientWidth) this.draw(); } catch (e) { /* noop */ }
    this.dirty = true;
    tick.start();
  }
  Player.prototype.restTime = function () {
    // 静止时停在“发力”那一帧（第二个关键帧开始保持的时刻）
    var m = this.move, t = 0;
    for (var i = 0; i < m.segs.length; i++) {
      var s = m.segs[i];
      t += s.d;
      if (s.a === s.b && s.i === Math.min(1, m.frames.length - 1)) return t - s.d / 2;
    }
    return m.total / 2;
  };
  Player.prototype.setMove = function (id, opts) {
    this.move = MOVES[id] || this.move;
    if (opts) this.opts = Object.assign({}, this.opts, opts);
    this.time = this.playing ? 0 : this.restTime();
    this.label = null; this.dirty = true;
  };
  Player.prototype.setOpts = function (o) { this.opts = Object.assign({}, this.opts, o); this.dirty = true; };
  Player.prototype.play = function () { this.playing = true; this.dirty = true; tick.start(); };
  Player.prototype.pause = function () { this.playing = false; this.dirty = true; };
  Player.prototype.toggle = function () { if (this.playing) this.pause(); else this.play(); return this.playing; };
  Player.prototype.destroy = function () {
    if (io) io.unobserve(this.canvas);
    var i = players.indexOf(this); if (i >= 0) players.splice(i, 1);
  };
  Player.prototype.draw = function () {
    size(this);
    var ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    var r = render(ctx, this.move, this.time, colors, this.opts);
    if (r && r.label !== this.label) {
      this.label = r.label;
      this.canvas.setAttribute('aria-label', (this.opts.name || '') + '动作示意：' + r.label);
      if (this.onLabel) this.onLabel(r.label, r);
    }
    this.dirty = false;
  };

  var tick = (function () {
    var running = false, last = 0;
    function frame(now) {
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      var any = false;
      for (var i = players.length - 1; i >= 0; i--) {
        var p = players[i];
        if (!p.canvas.isConnected) { p.destroy(); continue; }
        if (!p.visible) continue;
        if (p.playing) { p.time += dt * (p.opts.speed || 1); p.dirty = true; any = true; }
        if (p.dirty) p.draw();
      }
      if (any || players.some(function (p) { return p.dirty && p.visible; })) requestAnimationFrame(frame);
      else { running = false; last = 0; }
    }
    return {
      start: function () { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } }
    };
  })();

  function refreshTheme() { readColors(); tick.start(); }

  if (typeof document !== 'undefined') {
    readColors();
    try { root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refreshTheme); } catch (e) { /* noop */ }
    try {
      new MutationObserver(refreshTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    } catch (e) { /* noop */ }
    root.addEventListener('resize', function () { players.forEach(function (p) { p.dirty = true; }); tick.start(); });
  }

  root.Figure = {
    MOVES: MOVES,
    Player: Player,
    kbColor: kbColor,
    refreshTheme: refreshTheme,
    reducedMotion: reduce,
    // 给测试页用：画一帧
    drawAt: function (canvas, moveId, time, opts) {
      if (!colors) readColors();
      var ctx = canvas.getContext('2d');
      var sc = canvas.width / VW;
      ctx.setTransform(sc, 0, 0, sc, 0, 0);
      return render(ctx, MOVES[moveId], time, colors, opts || {});
    }
  };
})(window);
