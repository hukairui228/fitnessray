/* Fitnessray：今天 / 计划 / 体态 / 记录 / 提醒 + 训练模式 */
(function () {
  'use strict';

  const EX = Plan.EX;
  // 在 claude.ai 上作为 Artifact 打开时（不能直接下载 .ics）
  const IN_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- 日期 ---------- */
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseYmd = (s) => { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const WK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const WK1 = ['日', '一', '二', '三', '四', '五', '六'];
  const cnDate = (d) => (d.getMonth() + 1) + '月' + d.getDate() + '日';
  const atTime = (d, t) => { const x = sod(d); const p = (t || '00:00').split(':'); x.setHours(+p[0], +p[1], 0, 0); return x; };
  const hhmm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + pad(s % 60); };
  const mondayOf = (d) => addDays(sod(d), -((d.getDay() + 6) % 7));
  const daysBetween = (a, b) => Math.round((sod(b) - sod(a)) / 864e5);
  function dur(min) {
    if (min < 60) return Math.max(1, Math.round(min)) + ' 分钟';
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    if (h < 24) return h + ' 小时' + (m ? ' ' + m + ' 分钟' : '');
    const dd = Math.floor(h / 24);
    return dd + ' 天' + (h % 24 ? ' ' + (h % 24) + ' 小时' : '');
  }

  /* ---------- 图标 ---------- */
  const SV = (p, w) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  const I = {
    check: SV('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 3),
    pause: SV('<path d="M8 5v14M16 5v14"/>', 3),
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>',
    x: SV('<path d="M6 6l12 12M18 6L6 18"/>', 2.4),
    back: SV('<path d="M15 5l-7 7 7 7"/>', 2.4),
    dot: SV('<circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>'),
    drop: SV('<path d="M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10z"/>'),
    cal: SV('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>')
  };

  /* ---------- 状态 ---------- */
  const st = () => Store.settings;
  const sessions = () => Store.sessionList();
  const real = () => sessions().filter((s) => !s.skipped);
  const isTrainDay = (d) => st().days.indexOf(d.getDay()) >= 0;
  const weekNo = (d) => Math.max(1, Math.floor(daysBetween(parseYmd(st().start), d) / 7) + 1);
  const lastReal = () => real()[0] || null;
  const nextKey = () => { const l = lastReal(); return l ? (l.day === 'A' ? 'B' : 'A') : 'A'; };
  const onDate = (ds) => sessions().filter((s) => s.date === ds);

  function missedDay() {
    const t = sod(new Date());
    for (let i = 1; i <= 3; i++) {
      const d = addDays(t, -i);
      if (!isTrainDay(d)) continue;
      const ds = ymd(d);
      if (ds < st().start) return null;
      if (sessions().some((s) => s.date >= ds)) return null;
      return d;
    }
    return null;
  }

  function nextTraining() {
    const now = new Date();
    for (let i = 0; i < 8; i++) {
      const d = addDays(sod(now), i);
      if (!isTrainDay(d)) continue;
      if (i === 0 && onDate(ymd(d)).length) continue;
      return atTime(d, st().time);
    }
    return null;
  }

  function weekStats() {
    const mon = mondayOf(new Date());
    const goal = st().days.length || 3;
    const count = (m) => { const a = ymd(m), b = ymd(addDays(m, 6)); return real().filter((s) => s.date >= a && s.date <= b).length; };
    const done = count(mon);
    let streak = done >= goal ? 1 : 0;
    for (let k = 1; k < 60; k++) {
      const m = addDays(mon, -7 * k);
      if (ymd(addDays(m, 6)) < st().start) break;
      if (count(m) >= goal) streak++; else break;
    }
    let ps = 0;
    let d = sod(new Date());
    if (!Store.has('posture', ymd(d))) d = addDays(d, -1);
    while (Store.has('posture', ymd(d))) { ps++; d = addDays(d, -1); }
    return { done, goal, streak, ps };
  }

  /* 每 4 周拍照、每 2 周量腰围 */
  function nextCheck(every) {
    const s = parseYmd(st().start), t = sod(new Date());
    let k = Math.max(0, Math.ceil(daysBetween(s, t) / every));
    return addDays(s, k * every);
  }

  /* ---------- 动画舞台 ---------- */
  function kbText(kg) {
    const c = Figure.kbColor(kg).replace('#', '');
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1B1400' : '#FFFFFF';
  }
  function stage(move, o) {
    o = o || {};
    const kg = o.kg;
    return '<div class="stage">' +
      (kg > 0 ? '<span class="kg" style="background:' + Figure.kbColor(kg) + ';color:' + kbText(kg) + '">' + kg + ' kg</span>' : '') +
      '<canvas data-move="' + move + '"' + (kg != null ? ' data-kg="' + kg + '"' : '') + ' data-name="' + esc(o.name || '') + '" width="480" height="400"></canvas>' +
      '<button class="pp" type="button" data-act="pp" aria-label="暂停或播放动画">' + I.pause + '</button>' +
      (o.cap === false ? '' : '<div class="cap"><span data-cap></span></div>') +
      '</div>';
  }
  function mount(root) {
    $$('canvas[data-move]', root).forEach((cv) => {
      if (cv.__player) return;
      const cap = cv.parentNode.querySelector('[data-cap]');
      const p = new Figure.Player(cv, cv.dataset.move, {
        kg: cv.dataset.kg ? +cv.dataset.kg : undefined,
        name: cv.dataset.name,
        onLabel: (l) => { if (cap) cap.textContent = l; }
      });
      ppIcon(cv.parentNode, p.playing);
    });
  }
  function ppIcon(stageEl, playing) {
    const b = stageEl.querySelector('.pp');
    if (b) { b.innerHTML = playing ? I.pause : I.play; b.setAttribute('aria-label', playing ? '暂停动画' : '播放动画'); }
  }

  /* ---------- 杂项 ---------- */
  let toastT = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }

  let AC = null;
  function ensureAudio() {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
    } catch (e) { AC = null; }
  }
  function beep(n) {
    try { if (navigator.vibrate) navigator.vibrate(n > 2 ? [200, 100, 200, 100, 300] : [180, 90, 180]); } catch (e) { /* noop */ }
    if (!AC) return;
    try {
      for (let i = 0; i < (n || 2); i++) {
        const t0 = AC.currentTime + i * 0.26;
        const o = AC.createOscillator(), g = AC.createGain();
        o.type = 'sine'; o.frequency.value = i === (n || 2) - 1 ? 1175 : 880;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + 0.2);
      }
    } catch (e) { /* noop */ }
  }

  let wl = null;
  function wake(on) {
    try {
      if (on && navigator.wakeLock && !wl) navigator.wakeLock.request('screen').then((l) => { wl = l; l.addEventListener('release', () => { wl = null; }); }).catch(() => {});
      if (!on && wl) { wl.release(); wl = null; }
    } catch (e) { /* noop */ }
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('已复制'); return; } catch (e) { /* 退回到手动复制 */ }
    openSheet('<h2>复制下面的文字</h2><textarea id="copybox" class="inp" style="max-width:none;min-height:240px;padding:12px;font-size:14px" readonly>' + esc(text) + '</textarea><button class="btn big" data-act="sheet-close">好了</button>');
    const ta = $('#copybox'); if (ta) { ta.focus(); ta.select(); }
  }

  /* ---------- 底部弹出 ---------- */
  function openSheet(inner) {
    closeSheet();
    const w = document.createElement('div');
    w.id = 'sheetwrap';
    w.innerHTML = '<div class="backdrop" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true"><div class="in">' + inner + '</div></div>';
    document.body.appendChild(w);
    const f = w.querySelector('button, input, textarea'); if (f) f.focus({ preventScroll: true });
  }
  function closeSheet() { const w = $('#sheetwrap'); if (w) w.remove(); }

  /* =========================================================
   *  路由
   * ========================================================= */
  const ROUTES = ['today', 'plan', 'posture', 'log', 'remind'];
  let route = 'today';
  let planTab = null;
  let dayOverride = null;
  let logLimit = 8;

  function readRoute() {
    const h = (location.hash || '').replace('#', '');
    route = ROUTES.indexOf(h) >= 0 ? h : 'today';
  }

  function render() {
    const v = $('#view');
    const html = { today: viewToday, plan: viewPlan, posture: viewPosture, log: viewLog, remind: viewRemind }[route]();
    v.innerHTML = html;
    mount(v);
    $$('.tab').forEach((t) => {
      if (t.dataset.route === route) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    badges();
    $('#barSub').textContent = '第 ' + weekNo(new Date()) + ' 周 · ' + cnDate(new Date()) + ' ' + WK[new Date().getDay()];
  }

  function badges() {
    const now = new Date(), t0 = ymd(now);
    const trainPending = (isTrainDay(now) && !onDate(t0).length) || (!!missedDay() && !onDate(t0).length && !Store.has('restok', t0));
    const posturePending = !Store.has('posture', t0) && now >= atTime(now, st().postureTime);
    setBadge('today', trainPending);
    setBadge('posture', posturePending);
  }
  function setBadge(r, on) {
    const t = $('.tab[data-route="' + r + '"]');
    if (!t) return;
    let b = t.querySelector('.badge');
    if (on && !b) { b = document.createElement('span'); b.className = 'badge'; b.setAttribute('aria-label', '有待办'); t.appendChild(b); }
    if (!on && b) b.remove();
  }

  /* =========================================================
   *  今天
   * ========================================================= */
  function viewToday() {
    const now = new Date(), t0 = ymd(now), s = st();
    const today = onDate(t0);
    const done = today.find((x) => !x.skipped);
    const train = isTrainDay(now);
    const miss = !train && !done && !Store.has('restok', t0) ? missedDay() : null;
    const key = dayOverride || nextKey();
    const D = Plan.DAYS[key];
    const nt = nextTraining();
    let h = '';

    /* --- 主卡 --- */
    if (W) {
      const stp = W.steps[W.i];
      h += hero('训练进行中', Plan.DAYS[W.day].name + ' · 第 ' + (W.i + 1) + ' / ' + W.steps.length + ' 步：' + stepTitle(stp),
        stage(stp.t === 'ex' ? EX[stp.id].move : 'walk', { kg: stp.t === 'ex' && EX[stp.id].unit === 'kg' ? (W.ex[stp.id] || {}).load : undefined }),
        '<button class="btn big primary" data-act="wo-open">继续训练</button>',
        '<button class="link" data-act="wo-close">结束这次训练</button>');
    } else if (done) {
      const mins = Math.round((new Date(done.end) - new Date(done.start)) / 60000);
      h += hero('今天练完了', Plan.DAYS[done.day].name + ' · 用时 ' + mins + ' 分钟 · ' + done.ex.length + ' 个动作',
        '', '<button class="btn big" data-act="go" data-to="log">看今天的记录</button>', '');
    } else if (train || miss) {
      const tt = atTime(now, s.time);
      let when;
      if (miss) when = WK[miss.getDay()] + '的训练还没做。今天补上，后面照常。';
      else if (now < tt) when = '计划 ' + s.time + ' 出发 · 还有 ' + dur((tt - now) / 60000);
      else when = '计划 ' + s.time + ' · 现在去也行';
      const first = D.list[0];
      const sg = Plan.suggest(first, lastEntry(first));
      h += hero(miss ? '补练 ' + D.name : '今天练 ' + D.name,
        D.theme + ' · 6 个动作 · 约 45 分钟<br>' + when,
        stage(EX[first].move, { kg: EX[first].unit === 'kg' ? sg.load : undefined, name: EX[first].name }),
        '<button class="btn big primary" data-act="wo-start">开始训练</button>',
        '<button class="link" data-act="swap-day">改练 ' + (key === 'A' ? 'B' : 'A') + ' 天</button>' +
        (miss ? '<button class="link" data-act="rest-ok">今天就休息</button>' : ''));
    } else {
      h += hero('休息日', '饭后散步 15–20 分钟，加 5 分钟体态。' + (nt ? '<br>下次训练：' + WK[nt.getDay()] + ' ' + hhmm(nt) + ' · ' + Plan.DAYS[key].name : ''),
        stage('stroll'),
        Store.has('posture', t0) ? '<button class="btn big" data-act="go" data-to="posture">体态已完成 · 再看看动作</button>' : '<button class="btn big primary" data-act="posture-start">开始 5 分钟体态</button>',
        '<button class="link" data-act="wo-start">今天想练也可以</button>');
    }

    /* --- 第二天感觉 --- */
    const l = lastReal();
    if (l && !l.nextDayFeel && l.date !== t0 && daysBetween(parseYmd(l.date), now) <= 2) {
      h += '<section class="nudge info"><div><strong>' + WK[parseYmd(l.date).getDay()] + '练完，第二天感觉怎么样？</strong><div class="small muted">又累又困的话，下次每个动作自动少一组。</div></div>' +
        '<div class="row"><button class="btn small" data-act="feel-next" data-v="ok">正常</button><button class="btn small" data-act="feel-next" data-v="tired">又累又困</button></div></section>';
    }

    /* --- 提醒设置 --- */
    if (!Store.has('calset', 'once') && !Store.has('caldismiss', 'once')) {
      h += '<section class="nudge info"><div><strong>让手机准点提醒你</strong><div class="small muted">把训练、体态、打甘精前看 Libre 加进日历，到点会弹通知。</div></div>' +
        '<div class="row"><button class="btn small primary" data-act="go" data-to="remind">去设置</button><button class="link" data-act="cal-dismiss">不用了</button></div></section>';
    }

    /* --- 本周 --- */
    h += '<section class="card"><div class="row between"><h2>本周</h2><span class="small muted">' + weekLine(nt, key) + '</span></div>' + weekStrip() +
      '<div class="legend"><span><i style="background:var(--accent)"></i>练了</span><span><i style="border:2px dashed var(--ink-3)"></i>计划</span><span><i style="border:2px solid var(--bad)"></i>漏了</span><span><i style="background:var(--ok)"></i>体态</span></div></section>';

    /* --- 今天要做 --- */
    h += '<section class="card"><h2>今天要做</h2><ul class="todo">' + todoItems(now, train || !!miss, done).join('') + '</ul></section>';

    /* --- 数字 --- */
    const ws = weekStats();
    h += '<section class="tiles">' +
      tile(ws.done + '<small>/' + ws.goal + '</small>', '本周训练') +
      tile(ws.streak + '<small> 周</small>', '连续达标') +
      tile(ws.ps + '<small> 天</small>', '体态连续') + '</section>';
    return h;
  }

  function hero(title, sub, stageHtml, primary, secondary) {
    return '<section class="hero"><div class="meta"><span>' + cnDate(new Date()) + ' ' + WK[new Date().getDay()] + '</span><span>·</span><span>第 ' + weekNo(new Date()) + ' 周</span></div>' +
      '<div class="stack" style="gap:6px"><h1>' + title + '</h1><p>' + sub + '</p></div>' + (stageHtml || '') +
      '<div class="stack">' + primary + (secondary ? '<div class="row acts">' + secondary + '</div>' : '') + '</div></section>';
  }
  function tile(v, label) { return '<div class="tile"><b>' + v + '</b><span>' + label + '</span></div>'; }

  function weekLine(nt, key) {
    if (!nt) return '';
    const d = daysBetween(new Date(), nt);
    return '下次：' + (d === 0 ? '今天' : d === 1 ? '明天' : WK[nt.getDay()]) + ' ' + hhmm(nt) + ' · ' + key + ' 天';
  }

  function weekStrip() {
    const mon = mondayOf(new Date()), t0 = ymd(new Date());
    let h = '<div class="week">';
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i), ds = ymd(d);
      const ss = onDate(ds), r = ss.find((x) => !x.skipped), sk = ss.find((x) => x.skipped);
      const planned = isTrainDay(d) && ds >= st().start;
      let cls = '', txt = d.getDate();
      if (r) { cls = 'done'; txt = r.day; }
      else if (sk) cls = 'skip';
      else if (planned && ds < t0) cls = 'miss';
      else if (planned) cls = 'plan';
      h += '<div class="day' + (ds === t0 ? ' today' : '') + '"><span>' + WK1[d.getDay()] + '</span><span class="dot ' + cls + '">' + txt + '</span><span class="pm' + (Store.has('posture', ds) ? ' on' : '') + '"></span></div>';
    }
    return h + '</div>';
  }

  function todoItems(now, trainToday, done) {
    const s = st(), t0 = ymd(now), out = [];
    const item = (o) => {
      const on = o.key ? Store.has(o.key, t0) : false;
      const left = o.key ? '<button class="check" type="button" data-act="mark" data-k="' + o.key + '" aria-pressed="' + on + '" aria-label="' + esc(o.t) + '">' + I.check + '</button>'
        : '<span class="bullet">' + I.dot + '</span>';
      const right = o.go ? '<button class="btn small" data-act="' + o.go + '">' + o.goText + '</button>' : '<span class="tm">' + (o.tm || '') + '</span>';
      return '<li class="' + (on ? 'done-t' : '') + '">' + left + '<div><div class="t">' + o.t + '</div>' + (o.s ? '<div class="s">' + o.s + '</div>' : '') + '</div>' + right + '</li>';
    };
    if (trainToday && !done) {
      const tt = atTime(now, s.time);
      out.push(item({ key: 'meal', tm: hhmm(new Date(tt - 120 * 60000)) + '–' + hhmm(new Date(tt - 60 * 60000)), t: '吃饭', s: '饭后 1–2 小时再练；14:00 以后不喝咖啡' }));
      out.push(item({ tm: hhmm(new Date(tt - 20 * 60000)), t: '出门前看 Libre', s: '开始训练时输入读数，帮你判断要不要吃糖' }));
      out.push(item({ key: 'pack', t: '带上：糖 4–5 颗、水、手机' }));
    }
    if (done) {
      const end = new Date(done.end), dl = new Date(+end + 60 * 60000);
      const left = (dl - now) / 60000;
      out.push(item({ key: 'protein', tm: hhmm(dl) + ' 前', t: '吃蛋白质', s: (left > 0 ? '还剩 ' + dur(left) + '。' : '') + '鸡胸肉、去皮鸡腿、虾仁、2 个鸡蛋 + 卤牛肉，或希腊酸奶 + 燕麦脆片' }));
      out.push(item({ key: 'libre', tm: s.libreTime, t: '打甘精前看 Libre', s: '低于 6.0 先吃一小份碳水' }));
    }
    const l = lastReal();
    if (l && l.date !== t0 && daysBetween(parseYmd(l.date), now) <= 2) {
      out.push(item({ t: '前两天练过，今天也更容易低血糖', s: '运动后 24–48 小时都要多看几次 Libre' }));
    }
    if (!trainToday && s.walk) out.push(item({ key: 'walk', tm: s.walkTime, t: '饭后散步 15–20 分钟', s: '休息日也动一动，餐后血糖更平稳' }));
    const pDone = Store.has('posture', t0);
    out.push(item(pDone ? { key: 'posture', tm: s.postureTime, t: '5 分钟体态' } : { t: '5 分钟体态', s: s.postureTime + ' · 收下巴 · 门框拉伸 · 靠墙天使', go: 'posture-start', goText: '开始' }));
    const photo = nextCheck(28), waist = nextCheck(14);
    if (ymd(photo) === t0) out.push(item({ key: 'photo', t: '拍体态照', s: '侧面、正面、背面各一张，双手自然垂下' }));
    if (ymd(waist) === t0) out.push(item({ key: 'waist', t: '量腰围', s: '肚脐高度，记下来' }));
    return out;
  }

  /* =========================================================
   *  计划
   * ========================================================= */
  function viewPlan() {
    const tab = planTab || nextKey();
    const wk = weekNo(new Date());
    const seg = [['A', 'A 天'], ['B', 'B 天'], ['warm', '热身收尾'], ['rules', '规则']]
      .map(([k, t]) => '<button type="button" data-act="plan-tab" data-k="' + k + '" aria-pressed="' + (tab === k) + '">' + t + '</button>').join('');
    let h = '<div class="seg" role="group" aria-label="切换">' + seg + '</div>';
    if (tab === 'A' || tab === 'B') {
      const D = Plan.DAYS[tab];
      h += '<section class="card"><div class="row between"><h2>' + D.name + ' · ' + D.theme + '</h2><span class="pill ' + tab.toLowerCase() + '">' + tab + '</span></div>' +
        '<p class="muted small">每周 3 次，A、B 轮流：这周 A B A，下周 B A B。顺序：血糖检查 → 热身 7 分钟 → 6 个动作 → 收尾 10 分钟 → 吃蛋白质。</p>' +
        '<div class="chips"><span class="chip acc">第 ' + wk + ' 周' + (wk <= 2 ? '：每个动作 2 组，先学动作' : '：做满组数') + '</span><span class="chip">每组留 2–3 下余力</span></div></section>';
      h += '<div class="grid2">';
      D.list.forEach((id, i) => {
        h += exCard(id, i + 1, wk);
        if (i === Plan.MID_CHECK_AFTER - 1) {
          h += '<section class="card" style="align-content:center"><div class="row">' + '<span class="bullet">' + I.drop + '</span><div><div class="t" style="font-weight:700">中途看一眼 Libre</div><div class="small muted">按出门前那张表处理；箭头向下，糖多吃一份。</div></div></div></section>';
        }
      });
      h += '</div><p class="small muted">拉的动作（下拉、划船、Face Pull）比推的多，是故意的，用来改善圆肩。</p>';
    } else if (tab === 'warm') {
      h += '<article class="ex">' + stage('walk', { name: '快走' }) + '<div class="ex-body"><div class="ex-head"><span class="n">1</span><h3>热身 5 分钟</h3></div><p class="muted">跑步机快走，或 Concept2 单车。强度：能说完整的句子。</p></div></article>';
      h += '<section class="card"><div class="ex-head"><span class="n">2</span><h3>动态热身 2 分钟</h3></div><p class="small muted">做完再开始第一个动作。第一个动作先用一半重量做 1 组热身组。</p><div class="grid2">';
      Plan.WARM.forEach(([id, tgt]) => {
        h += '<div class="warmrow">' + stage(EX[id].move, { cap: false, name: EX[id].name }) + '<div><div style="font-weight:700">' + EX[id].name + '</div><div class="small muted">' + tgt + ' · ' + EX[id].cues[0] + '</div></div></div>';
      });
      h += '</div></section>';
      h += '<article class="ex">' + stage('walk', { name: '收尾' }) + '<div class="ex-body"><div class="ex-head"><span class="n">3</span><h3>收尾 10 分钟</h3></div><p class="muted">跑步机快走或单车，轻松强度。先力量后有氧，血糖更稳；这一段降血糖效果最好，别省。</p></div></article>';
    } else {
      h += rulesHtml();
    }
    return h;
  }

  function exCard(id, n, wk) {
    const e = EX[id], sc = e.scheme;
    const sets = Plan.setsFor(id, wk, false);
    const last = lastEntry(id);
    const sg = Plan.suggest(id, last);
    const kg = e.unit === 'kg' ? (sg.load || e.start) : undefined;
    return '<article class="ex">' + stage(e.move, { kg: kg, name: e.name }) +
      '<div class="ex-body"><div class="ex-head"><span class="n">' + n + '</span><h3>' + e.name + '</h3></div>' +
      '<p class="small muted">' + e.equip + (e.where ? ' · ' + e.where : '') + '</p>' +
      '<div class="chips"><span class="chip acc">' + sets + ' 组 × ' + Plan.targetText(id) + '</span><span class="chip">休息 ' + sc.rest + ' 秒</span>' +
      (e.unit ? '<span class="chip">' + (last ? '上次 ' + Plan.loadText(id, last.load) : '起始 ' + (e.start == null ? '自己试' : Plan.loadText(id, e.start))) + '</span>' : '') + '</div>' +
      '<ul class="cues">' + e.cues.map((c) => '<li>' + c + '</li>').join('') + '</ul>' +
      (e.muscles ? '<p class="small muted">练：' + e.muscles + '</p>' : '') + '</div></article>';
  }

  function rulesHtml() {
    return '<section class="card rule"><h2>v3 改了什么</h2><ul class="cues">' +
      '<li>一套课表变成 A/B 两天轮流，每次 6 个动作，时间不变</li>' +
      '<li>加了髋铰链（壶铃罗马尼亚硬拉）、单腿（分腿蹲）、农夫行走和侧平板</li>' +
      '<li>每个动作给次数范围（如 8–12 下），做满上限再加重</li>' +
      '<li>热身多了 2 分钟动态热身；中途看一眼 Libre</li>' +
      '<li>血糖数字没改，只加了一条：Libre 箭头向下，糖多吃一份</li></ul></section>' +
      '<section class="card rule"><h2>怎么加量</h2><ul class="cues">' +
      '<li>第 1–2 周：每个动作只做 2 组，先学会动作</li>' +
      '<li>第 3 周起：做满组数</li>' +
      '<li>所有组都做到次数上限，而且还留 2 下余力 → 下次加重：壶铃 +4 kg，Keiser +2 格，下拉 +1 片</li>' +
      '<li>加重后次数会掉回下限，再一点点爬上去</li>' +
      '<li>自重动作：死虫式每下停 2 秒；俯卧撑换矮一点的凳子；侧平板每次 +5 秒</li>' +
      '<li>第二天又累又困：下次每个动作少一组（App 会自动减）</li></ul></section>' +
      '<section class="card rule"><h2>出门前看血糖</h2><p class="small muted">饭后 1–2 小时再练。单位 mmol/L。</p><div class="gtable">' +
      '<div class="lv-wait"><b>&lt; 5.0</b><span>吃 3–4 颗糖，15 分钟后再看</span></div>' +
      '<div class="lv-eat"><b>5.0–7.0</b><span>吃 1–2 颗糖再练</span></div>' +
      '<div class="lv-go"><b>&gt; 7.0</b><span>直接练</span></div>' +
      '<div class="lv-stop"><b>&gt; 13.9</b><span>而且恶心、呕吐或肚子痛：不练，测血酮</span></div></div>' +
      '<p class="small">Libre 箭头向下（↘ 或 ↓）：糖多吃一份——高于 7.0 吃 1–2 颗，5.0–7.0 吃 3–4 颗；低于 5.0 照常等 15 分钟。带上糖 4–5 颗、水、手机。14:00 以后不喝咖啡。</p></section>' +
      '<section class="card rule" style="border-color:color-mix(in srgb,var(--bad) 45%,var(--line))"><h2>练的时候不舒服</h2><p class="small muted">发虚、手抖、出冷汗、心慌，或 Libre 低于 4.4：</p><ol style="margin:0;padding-left:20px;font-weight:600"><li>马上停</li><li>吃 3–4 颗糖</li><li>15 分钟后再看</li><li>今天不再继续</li></ol><p class="small muted">训练模式右上角一直有“不舒服”按钮。</p></section>' +
      '<section class="card rule"><h2>练完以后</h2><ul class="cues"><li>1 小时内吃蛋白质</li><li>23:00 打甘精前看 Libre：低于 6.0 先吃一小份碳水</li><li>运动后 24–48 小时都更容易低血糖</li></ul></section>';
  }

  /* =========================================================
   *  体态
   * ========================================================= */
  function viewPosture() {
    const t0 = ymd(new Date());
    const done = Store.has('posture', t0);
    const ws = weekStats();
    let h = '<section class="card"><div class="row between"><h2>每天 5 分钟体态</h2>' + (done ? '<span class="chip" style="background:var(--ok-soft);color:var(--ok)">今天已完成</span>' : '<span class="chip">连续 ' + ws.ps + ' 天</span>') + '</div>' +
      '<p class="muted small">在家做，' + st().postureTime + ' 提醒。跟着动画和计时走，做完自动打卡。</p>' +
      '<button class="btn big ' + (done ? '' : 'primary') + '" data-act="posture-start">' + (done ? '再练一次' : '开始跟练') + '</button></section>';
    h += '<div class="grid2">';
    Plan.POSTURE.forEach((p, i) => {
      const e = EX[p.id];
      h += '<article class="ex">' + stage(e.move, { name: e.name }) + '<div class="ex-body"><div class="ex-head"><span class="n">' + (i + 1) + '</span><h3>' + e.name + '</h3></div>' +
        '<div class="chips"><span class="chip acc">' + e.target + '</span><span class="chip">' + e.equip + '</span></div><ul class="cues">' + e.cues.map((c) => '<li>' + c + '</li>').join('') + '</ul></div></article>';
    });
    h += '</div>';
    h += '<section class="card"><h2>学习的时候</h2><ul class="cues"><li>屏幕顶部和眼睛平齐</li><li>每 30 分钟站起来一次，顺便做 3 次收下巴</li></ul></section>';
    const photo = nextCheck(28), waist = nextCheck(14), t = sod(new Date());
    const rel = (d) => { const n = daysBetween(t, d); return n === 0 ? '今天' : n === 1 ? '明天' : n + ' 天后'; };
    h += '<section class="card"><h2>定期检查</h2><ul class="todo">' +
      '<li><span class="bullet">' + I.cal + '</span><div><div class="t">拍全身照</div><div class="s">每 4 周一次：侧面、正面、背面各一张，双手自然垂下</div></div><span class="tm">' + cnDate(photo) + '<br><small>' + rel(photo) + '</small></span></li>' +
      '<li><span class="bullet">' + I.cal + '</span><div><div class="t">量腰围</div><div class="s">每 2 周一次，肚脐高度</div></div><span class="tm">' + cnDate(waist) + '<br><small>' + rel(waist) + '</small></span></li>' +
      '<li><span class="bullet">' + I.dot + '</span><div><div class="t">体重看一周平均</div><div class="s">不看单次</div></div><span class="tm"></span></li></ul></section>';
    return h;
  }

  /* =========================================================
   *  记录
   * ========================================================= */
  function lastEntry(id) {
    for (const s of real()) {
      const e = (s.ex || []).find((x) => x.id === id);
      if (e && e.sets && e.sets.length) return e;
    }
    return null;
  }

  function spark(vals) {
    if (vals.length < 2) return '<svg class="spark" viewBox="0 0 90 28" aria-hidden="true"><circle cx="84" cy="14" r="3" fill="var(--accent)"/></svg>';
    const min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), rng = max - min || 1;
    const pts = vals.map((v, i) => [4 + i * (82 / (vals.length - 1)), 24 - ((v - min) / rng) * 20]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const last = pts[pts.length - 1];
    return '<svg class="spark" viewBox="0 0 90 28" aria-hidden="true"><path d="M4 26 H86" stroke="var(--line)" stroke-width="1"/><path d="' + d + '" fill="none" stroke="var(--ink-3)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3.2" fill="var(--accent)"/></svg>';
  }

  function entryLine(e) {
    const x = EX[e.id];
    if (!x) return '';
    const unit = x.scheme.time ? ' 秒' : '';
    return '<span><b>' + x.short + '</b> ' + (x.unit ? Plan.loadText(e.id, e.load) + ' · ' : '') + e.sets.join('/') + unit + '</span>';
  }

  function viewLog() {
    const list = real();
    let h = '';
    if (!list.length) {
      h += '<section class="card"><h2>还没有记录</h2><p class="muted">练完一次，这里会自动出现每个动作的重量和次数，还有加量建议。</p></section>';
      h += '<section class="card sess example"><div class="row between"><div class="row"><span class="pill a">A</span><b>11月16日 周一</b></div><span class="tag">示例</span></div>' +
        '<div class="small muted">练前 6.4 → · 用时 46 分钟</div><div class="lines"><span><b>深蹲</b> 12 kg · 10/10</span><span><b>推胸</b> 3 格 · 12/12</span><span><b>下拉</b> 25 kg · 10/9</span></div></section>';
      return h;
    }
    const month = ymd(new Date()).slice(0, 7);
    h += '<section class="tiles">' + tile(list.length, '总共练了') + tile(list.filter((s) => s.date.slice(0, 7) === month).length, '这个月') + tile(weekStats().streak + '<small> 周</small>', '连续达标') + '</section>';

    // 每个动作的进步
    const ids = [];
    Object.values(Plan.DAYS).forEach((d) => d.list.forEach((id) => { if (ids.indexOf(id) < 0) ids.push(id); }));
    let rows = '';
    ids.forEach((id) => {
      const ents = list.slice().reverse().map((s) => (s.ex || []).find((x) => x.id === id)).filter((e) => e && e.sets && e.sets.length).slice(-10);
      if (!ents.length) return;
      const x = EX[id];
      const vals = ents.map((e) => (x.unit ? +e.load || 0 : e.sets.reduce((a, b) => a + b, 0)));
      const lastE = ents[ents.length - 1];
      const v = x.unit ? Plan.loadText(id, lastE.load) : lastE.sets.join('/') + (x.scheme.time ? '秒' : '');
      rows += '<li><div><div style="font-weight:600">' + x.name + '</div><div class="small muted">' + Plan.suggest(id, lastE).text + '</div></div>' + spark(vals) + '<div class="v">' + v + '</div></li>';
    });
    h += '<section class="card"><h2>每个动作</h2><ul class="prog">' + rows + '</ul></section>';

    // 每次训练
    h += '<section class="card"><div class="row between"><h2>训练记录</h2><button class="btn small" data-act="copy-log">复制成文字</button></div>';
    list.slice(0, logLimit).forEach((s) => {
      const d = parseYmd(s.date);
      const mins = s.end ? Math.round((new Date(s.end) - new Date(s.start)) / 60000) : null;
      const tr = Plan.TRENDS.find((x) => x.k === (s.glucose && s.glucose.preTrend)) || { s: '' };
      h += '<div class="sess" style="border-top:1px solid var(--line);padding-top:12px">' +
        '<div class="row between"><div class="row"><span class="pill ' + s.day.toLowerCase() + '">' + s.day + '</span><b>' + cnDate(d) + ' ' + WK[d.getDay()] + '</b>' + (s.partial ? '<span class="tag">没练完</span>' : '') + '</div>' +
        '<button class="link" data-act="del-sess" data-id="' + s.id + '">删除</button></div>' +
        '<div class="small muted">' + [s.glucose && s.glucose.pre != null ? '练前 ' + s.glucose.pre + ' ' + tr.s : '', mins ? '用时 ' + mins + ' 分钟' : '', s.nextDayFeel ? '第二天' + (s.nextDayFeel === 'tired' ? '又累又困' : '正常') : ''].filter(Boolean).join(' · ') + '</div>' +
        '<div class="lines">' + (s.ex || []).map(entryLine).join('') + '</div></div>';
    });
    if (list.length > logLimit) h += '<button class="btn" data-act="more-log">再看 ' + Math.min(8, list.length - logLimit) + ' 次</button>';
    h += '</section>';
    return h;
  }

  function logText() {
    const marks = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];
    return real().map((s) => {
      const tr = Plan.TRENDS.find((x) => x.k === (s.glucose && s.glucose.preTrend)) || { s: '' };
      const lines = ['日期：' + s.date + '（' + s.day + ' 天，第 ' + s.week + ' 周）', '练前血糖：' + (s.glucose && s.glucose.pre != null ? s.glucose.pre + ' ' + tr.s : '')];
      if (s.glucose && s.glucose.mid != null) lines.push('中途血糖：' + s.glucose.mid);
      (s.ex || []).forEach((e, i) => {
        const x = EX[e.id]; if (!x) return;
        lines.push((marks[i] || '·') + ' ' + x.short + '：' + (x.unit ? Plan.loadText(e.id, e.load) + ' × ' : '') + e.sets.join('/') + (x.scheme.time ? ' 秒' : '') + (e.feel ? '（' + ({ easy: '轻松', ok: '刚好', hard: '吃力' }[e.feel]) + '）' : ''));
      });
      lines.push('第二天感觉：' + (s.nextDayFeel ? (s.nextDayFeel === 'tired' ? '又累又困' : '正常') : ''));
      return lines.join('\n');
    }).join('\n\n');
  }

  /* =========================================================
   *  提醒
   * ========================================================= */
  function viewRemind() {
    const s = st();
    const days = [1, 2, 3, 4, 5, 6, 0].map((d) => '<button type="button" data-act="day-toggle" data-d="' + d + '" aria-pressed="' + (s.days.indexOf(d) >= 0) + '">' + WK1[d] + '</button>').join('');
    let h = '<section class="card"><h2>什么时候练</h2>' +
      '<div class="field"><span class="lbl">训练日</span><div class="daypick">' + days + '</div><span class="hint">每周 3 次，中间隔一天。</span></div>' +
      '<div class="field"><label for="f-time">去 Goldring 的时间</label><input class="inp num" id="f-time" type="time" data-set="time" value="' + s.time + '"><span class="hint">饭后 1–2 小时。会提前 2 小时提醒你吃饭。</span></div>' +
      '<div class="field"><label for="f-start">第 1 周从哪天开始</label><input class="inp num" id="f-start" type="date" data-set="start" value="' + s.start + '"><span class="hint">决定现在是第几周（前两周每个动作 2 组）。</span></div></section>';

    h += '<section class="card"><h2>每天的提醒</h2>' +
      '<div class="field"><label for="f-posture">5 分钟体态</label><input class="inp num" id="f-posture" type="time" data-set="postureTime" value="' + s.postureTime + '"></div>' +
      '<div class="field"><label for="f-libre">训练日：打甘精前看 Libre</label><input class="inp num" id="f-libre" type="time" data-set="libreTime" value="' + s.libreTime + '"><span class="hint">23:00 打甘精，低于 6.0 先吃一小份碳水。</span></div>' +
      '<div class="switch"><div><div class="lbl" style="font-weight:600">休息日饭后散步</div><div class="hint small muted">15–20 分钟</div></div><button type="button" class="tog" data-act="walk-toggle" aria-pressed="' + !!s.walk + '" aria-label="休息日饭后散步提醒"></button></div>' +
      (s.walk ? '<div class="field"><label for="f-walk">散步提醒时间</label><input class="inp num" id="f-walk" type="time" data-set="walkTime" value="' + s.walkTime + '"></div>' : '') + '</section>';

    const evs = calEvents();
    h += '<section class="card"><h2>加到手机日历</h2><p class="small muted">到点手机会弹通知，不用打开这个页面。改了上面的时间，重新加一次。</p>' +
      '<ul class="evlist">' + evs.map((e) => '<li><span class="tm">' + e.time + '</span><div><div style="font-weight:600">' + e.title + '</div><div class="small muted">' + e.when + '</div></div></li>').join('') + '</ul>' +
      '<div class="stack"><span class="lbl" style="font-weight:600">Google 日历（每个点一下，打开后点“保存”）</span><div class="chips">' +
      evs.map((e, i) => '<a class="btn small" target="_blank" rel="noopener" data-act="gcal" href="' + esc(gcalUrl(e)) + '">+ ' + e.short + '</a>').join('') + '</div></div>' +
      (IN_CLAUDE
        ? '<p class="hint small muted">Google 日历在 iPhone 上也能用。想用 iPhone 自带日历：在仓库里打开 app/ 网页版，这一页会多一个下载 .ics 的按钮。</p></section>'
        : '<div class="stack"><span class="lbl" style="font-weight:600">iPhone 日历 / Outlook</span><button class="btn" data-act="ics">下载日历文件 (.ics)</button><span class="hint small muted">打开文件就会加进日历，提醒时间已经设好。</span></div></section>');

    h += '<section class="card"><h2>页面里的提醒</h2><ul class="cues"><li>“今天”页会告诉你今天该做什么，漏练会提示补上</li><li>练完会倒计时提醒吃蛋白质、晚上看 Libre</li><li>底部标签有红点 = 今天还有事没做</li></ul>' +
      '<p class="small muted">' + ({ synced: '记录已同步到你的 Claude 账号，换手机也在。', syncing: '正在连接你的账号…', local: '记录保存在这台手机的浏览器里。' }[Store.syncState]) + '</p></section>';
    return h;
  }

  function firstOn(days, time) {
    const now = new Date();
    for (let i = 0; i < 8; i++) {
      const d = addDays(sod(now), i);
      if (days.indexOf(d.getDay()) >= 0) {
        const t = atTime(d, time);
        if (t > now || i > 0) return t;
      }
    }
    return atTime(addDays(now, 1), time);
  }

  function calEvents() {
    const s = st(), BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    const tdays = s.days.slice().sort(), rdays = [0, 1, 2, 3, 4, 5, 6].filter((d) => tdays.indexOf(d) < 0);
    const names = (ds) => ds.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WK1[d]).join('、');
    const out = [];
    if (tdays.length) {
      out.push({ id: 'train', short: '训练', title: 'Goldring 训练', time: s.time, when: '每周' + names(tdays) + ' · 提前 2 小时提醒吃饭，提前 20 分钟提醒看 Libre',
        start: firstOn(tdays, s.time), min: 60, rrule: 'FREQ=WEEKLY;BYDAY=' + tdays.map((d) => BY[d]).join(','),
        desc: '顺序：血糖检查 → 热身 7 分钟 → 6 个动作（A/B 轮流）→ 收尾 10 分钟 → 吃蛋白质。\n出门前看 Libre：低于 5.0 吃 3–4 颗糖等 15 分钟；5.0–7.0 吃 1–2 颗；高于 7.0 直接练。箭头向下，糖多吃一份。\n带上：糖 4–5 颗、水、手机。',
        alarms: [['-PT2H', '2 小时后训练：现在吃饭，14:00 后不喝咖啡'], ['-PT20M', '出门前看 Libre，带糖 4–5 颗、水、手机'], ['END', '练完了？1 小时内吃蛋白质']] });
      out.push({ id: 'libre', short: '看 Libre', title: '打甘精前看 Libre', time: s.libreTime, when: '训练日晚上 · 低于 6.0 先吃一小份碳水',
        start: firstOn(tdays, s.libreTime), min: 10, rrule: 'FREQ=WEEKLY;BYDAY=' + tdays.map((d) => BY[d]).join(','),
        desc: '今天练过：23:00 打甘精前看 Libre，低于 6.0 先吃一小份碳水。运动后 24–48 小时都更容易低血糖。', alarms: [['PT0M', '打甘精前看 Libre：低于 6.0 先吃一小份碳水']] });
    }
    out.push({ id: 'posture', short: '体态', title: '5 分钟体态', time: s.postureTime, when: '每天 · 收下巴、门框拉伸、靠墙天使',
      start: firstOn([0, 1, 2, 3, 4, 5, 6], s.postureTime), min: 5, rrule: 'FREQ=DAILY',
      desc: '收下巴：停 5 秒 × 10 次\n门框拉伸：30 秒 × 2\n靠墙天使：10 次', alarms: [['PT0M', '5 分钟体态']] });
    if (s.walk && rdays.length) {
      out.push({ id: 'walk', short: '散步', title: '饭后散步 15–20 分钟', time: s.walkTime, when: '每周' + names(rdays) + '（休息日）',
        start: firstOn(rdays, s.walkTime), min: 20, rrule: 'FREQ=WEEKLY;BYDAY=' + rdays.map((d) => BY[d]).join(','),
        desc: '休息日也动一动，餐后血糖更平稳。', alarms: [['PT0M', '饭后散步 15–20 分钟']] });
    }
    return out;
  }

  const icsDate = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
  const icsEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  function fold(line) {
    const enc = new TextEncoder();
    let out = '', cur = '', n = 0, limit = 75;
    for (const ch of line) {
      const b = enc.encode(ch).length;
      if (n + b > limit) { out += cur + '\r\n '; cur = ''; n = 0; limit = 74; }
      cur += ch; n += b;
    }
    return out + cur;
  }
  function icsText() {
    const now = new Date();
    const stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + 'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//fitnessray//goldring v3//ZH', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Fitnessray 提醒'];
    calEvents().forEach((e) => {
      const end = new Date(+e.start + e.min * 60000);
      L.push('BEGIN:VEVENT', 'UID:fitnessray-' + e.id + '@fitnessray', 'DTSTAMP:' + stamp, 'DTSTART:' + icsDate(e.start), 'DTEND:' + icsDate(end),
        'RRULE:' + e.rrule, 'SUMMARY:' + icsEsc(e.title), 'DESCRIPTION:' + icsEsc(e.desc));
      e.alarms.forEach(([trig, text]) => {
        L.push('BEGIN:VALARM', 'ACTION:DISPLAY', trig === 'END' ? 'TRIGGER;RELATED=END:PT0M' : 'TRIGGER:' + trig, 'DESCRIPTION:' + icsEsc(text), 'END:VALARM');
      });
      L.push('END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }
  function gcalUrl(e) {
    const end = new Date(+e.start + e.min * 60000);
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (x) { /* noop */ }
    const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: icsDate(e.start) + '/' + icsDate(end), details: e.desc + '\n\n来自 Fitnessray', recur: 'RRULE:' + e.rrule });
    if (tz) q.set('ctz', tz);
    return 'https://calendar.google.com/calendar/render?' + q.toString();
  }
  function downloadIcs() {
    const text = icsText(), name = 'fitnessray-reminders.ics';
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      Store.toggle('calset', 'once', true);
      toast('已下载，打开它就能加进日历');
    } catch (e) { toast('下载失败，用上面的 Google 日历按钮'); }
  }

  /* =========================================================
   *  训练模式
   * ========================================================= */
  let W = null;      // 进行中的训练
  let PW = null;     // 进行中的体态跟练
  let tickT = 0;

  function stamp() { const d = new Date(); return ymd(d).replace(/-/g, '') + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()); }

  function buildWorkout(key) {
    const last = lastReal();
    const steps = [{ t: 'check' }, { t: 'cardio', min: 5, title: '热身 · 快走', key: 'warm' }, { t: 'warm' }];
    Plan.DAYS[key].list.forEach((id, i) => {
      steps.push({ t: 'ex', id: id });
      if (i === Plan.MID_CHECK_AFTER - 1) steps.push({ t: 'mid' });
    });
    steps.push({ t: 'cardio', min: 10, title: '收尾 · 轻松走', key: 'cool' });
    steps.push({ t: 'done' });
    return {
      id: stamp(), date: ymd(new Date()), start: new Date().toISOString(), day: key, week: weekNo(new Date()),
      steps: steps, i: 0,
      askTired: !!(last && !last.nextDayFeel && last.date !== ymd(new Date())), lastId: last ? last.id : null,
      tired: !!(last && last.nextDayFeel === 'tired'),
      g: { pre: null, preTrend: 'flat', sym: false, mid: null, midTrend: 'flat' },
      pack: {}, warm: {}, ex: {}, timer: null, rest: null, hypo: null, saved: false
    };
  }

  function stepTitle(s) {
    if (!s) return '';
    return { check: '看血糖', cardio: s.title, warm: '动态热身', mid: '中途看 Libre', done: '练完了' }[s.t] || EX[s.id].name;
  }

  function persist() { Store.setCurrent(W); }

  function exState(id) {
    if (!W.ex[id]) {
      const last = lastEntry(id);
      const sg = Plan.suggest(id, last);
      const sc = EX[id].scheme;
      W.ex[id] = { load: sg.load == null ? '' : sg.load, sets: [], feel: null, n: Plan.setsFor(id, W.week, W.tired), reps: sc.time ? null : sc.hi, time: sg.time || sc.time || null, sg: sg.text, up: sg.up };
    }
    return W.ex[id];
  }

  function startWorkout(key) {
    ensureAudio();
    if (!W) { W = buildWorkout(key || dayOverride || nextKey()); persist(); }
    openWO();
  }
  function openWO() {
    ensureAudio();
    const wo = $('#wo');
    wo.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    wake(true);
    renderWO();
    if (!tickT) tickT = setInterval(tick, 250);
  }
  function hideWO() {
    $('#wo').hidden = true;
    $('#wo').innerHTML = '';
    document.documentElement.style.overflow = '';
    wake(false);
    clearInterval(tickT); tickT = 0;
    closeSheet();
    render();
  }

  function slotKey(step) {
    if (!step) return '';
    if (step.t === 'ex') { const e = W ? W.ex[step.id] : null; return 'ex:' + step.id + ':' + (e && EX[step.id].unit === 'kg' ? e.load : ''); }
    return step.t + ':' + (step.key || '');
  }

  function renderWO() {
    const wo = $('#wo');
    if (PW) return renderPosture();
    if (!W) return hideWO();
    const step = W.steps[W.i];
    if (step.t === 'ex') exState(step.id);
    // 保留同一步的动画，避免每次点按钮都从头播
    const keep = {};
    $$('[data-slot]', wo).forEach((n) => { keep[n.dataset.slot] = n; });
    const prog = W.steps.map((s, i) => '<i class="' + (i < W.i ? 'd' : i === W.i ? 'c' : '') + '"></i>').join('');
    let h = '<div class="wo-in"><div class="wo-top"><div class="row">' +
      '<button class="iconbtn" type="button" data-act="wo-close" aria-label="暂停或结束训练">' + I.x + '</button>' +
      '<div class="wo-title">' + Plan.DAYS[W.day].name + ' · ' + stepTitle(step) + '</div>' +
      '<span class="elapsed" data-elapsed></span>' +
      '<button class="sos" type="button" data-act="sos">不舒服</button></div><div class="prog-bar" aria-hidden="true">' + prog + '</div></div>';
    h += ({ check: woCheck, cardio: woCardio, warm: woWarm, ex: woEx, mid: woMid, done: woDone })[step.t](step);
    h += '</div>';
    h += woFoot(step);
    if (W.rest) h += restHtml();
    wo.innerHTML = h;
    $$('[data-slot]', wo).forEach((n) => { const old = keep[n.dataset.slot]; if (old) n.replaceWith(old); });
    mount(wo);
    tick();
  }
  const slot = (key, html) => '<div data-slot="' + esc(key) + '">' + html + '</div>';

  function woFoot(step) {
    let back = W.i > 0 && step.t !== 'done' ? '<button class="iconbtn" style="width:52px;height:52px" type="button" data-act="wo-prev" aria-label="上一步">' + I.back + '</button>' : '<span></span>';
    let main = '';
    if (step.t === 'check') {
      const a = Plan.glucoseAdvice(W.g.pre, W.g.preTrend, W.g.sym, 'pre');
      if (a && a.lvl === 'stop') main = '<button class="btn big danger" data-act="wo-skip-day">今天不练</button>';
      else main = '<button class="btn big primary" data-act="wo-next"' + (a && (a.lvl === 'go' || a.lvl === 'eat') ? '' : ' disabled') + '>' + (a && a.lvl === 'wait' ? '等 15 分钟再看' : '开始热身') + '</button>';
    } else if (step.t === 'cardio') {
      main = '<button class="btn big primary" data-act="wo-next">' + (step.key === 'warm' ? '下一步：动态热身' : '练完了') + '</button>';
    } else if (step.t === 'warm') {
      main = '<button class="btn big primary" data-act="wo-next">开始第一个动作</button>';
    } else if (step.t === 'ex') {
      const e = W.ex[step.id];
      if (e.sets.length >= e.n) main = '<button class="btn big primary" data-act="wo-next"' + (e.feel ? '' : ' disabled') + '>' + (e.feel ? '下一个' : '先选感觉') + '</button>';
      else if (EX[step.id].scheme.time) main = W.timer && W.timer.kind === 'work' ? '<button class="btn big" data-act="work-stop">提前结束这组</button>' : '<button class="btn big primary" data-act="work-start">开始第 ' + (e.sets.length + 1) + ' 组 · ' + e.time + ' 秒</button>';
      else main = '<button class="btn big primary" data-act="set-done">完成第 ' + (e.sets.length + 1) + ' 组 · ' + e.reps + ' 下</button>';
    } else if (step.t === 'mid') {
      const a = Plan.glucoseAdvice(W.g.mid, W.g.midTrend, false, 'mid');
      main = a && a.lvl === 'stop' ? '<button class="btn big danger" data-act="wo-end-save">结束今天的训练</button>'
        : '<button class="btn big primary" data-act="wo-next"' + (a && a.lvl !== 'wait' ? '' : ' disabled') + '>继续练</button>';
    } else if (step.t === 'done') {
      back = '<button class="btn" data-act="copy-one">复制记录</button>';
      main = '<button class="btn big primary" data-act="wo-finish">完成</button>';
    }
    return '<div class="wo-foot"><div class="in">' + back + main + '</div></div>';
  }

  function trendPick(field, val) {
    return '<div class="trend" role="group" aria-label="Libre 箭头">' + Plan.TRENDS.map((t) =>
      '<button type="button" data-act="trend" data-f="' + field + '" data-v="' + t.k + '" aria-pressed="' + (val === t.k) + '"><b>' + t.s + '</b>' + t.t + '</button>').join('') + '</div>';
  }
  function adviceHtml(a, timerAllowed) {
    if (!a) return '<div class="advice" style="background:var(--surface-2)"><p class="muted">输入 Libre 读数，这里会告诉你要不要吃糖。</p></div>';
    let h = '<div class="advice ' + a.lvl + '"><h3>' + a.title + '</h3>' + (a.note ? '<p class="small">' + a.note + '</p>' : '') + '<ol>' + a.items.map((x) => '<li>' + x + '</li>').join('') + '</ol>';
    if (a.timer && timerAllowed) {
      const tm = W.timer && W.timer.kind === 'wait' ? W.timer : null;
      if (tm && !tm.done) h += '<div class="big-timer sm" data-timer>' + mmss(tm.total) + '</div>';
      else if (tm && tm.done) h += '<p><b>15 分钟到了：再看一次 Libre，把新读数填上面。</b></p>';
      else h += '<button class="btn" data-act="wait-start">开始 15 分钟计时</button>';
    }
    return h + '</div>';
  }

  function woCheck() {
    let h = '<div class="stack" style="gap:4px"><span class="eyebrow">第 1 步 · 出门前</span><h2>看血糖</h2><p class="muted small">饭后 1–2 小时再练。</p></div>';
    if (W.askTired && W.tiredAns == null) {
      h += '<section class="nudge info"><strong>上次练完，第二天感觉？</strong><div class="row"><button class="btn small" data-act="tired" data-v="ok">正常</button><button class="btn small" data-act="tired" data-v="tired">又累又困</button></div></section>';
    } else if (W.tired) {
      h += '<section class="nudge info"><strong>上次练完第二天很累：今天每个动作少一组。</strong></section>';
    }
    h += '<div class="field"><label for="g-pre">Libre 读数</label><div class="gin"><input id="g-pre" data-g="pre" type="number" inputmode="decimal" step="0.1" min="1" max="30" placeholder="6.5" value="' + (W.g.pre == null ? '' : W.g.pre) + '"><span>mmol/L</span></div></div>';
    h += '<div class="field"><span class="lbl">箭头</span>' + trendPick('preTrend', W.g.preTrend) + '</div>';
    if (W.g.pre > 13.9) h += '<button type="button" class="tickrow" data-act="sym"><span class="check" aria-pressed="' + !!W.g.sym + '">' + I.check + '</span>恶心、呕吐或肚子痛</button>';
    h += '<div data-advice>' + adviceHtml(Plan.glucoseAdvice(W.g.pre, W.g.preTrend, W.g.sym, 'pre'), true) + '</div>';
    h += '<div class="field"><span class="lbl">带上</span><div class="ticks">' + ['糖 4–5 颗', '水', '手机'].map((x, i) =>
      '<button type="button" class="tickrow" data-act="pack" data-i="' + i + '"><span class="check" aria-pressed="' + !!W.pack[i] + '">' + I.check + '</span>' + x + '</button>').join('') + '</div></div>';
    return h;
  }

  function woCardio(step) {
    const tm = W.timer && W.timer.step === W.i ? W.timer : null;
    const total = step.min * 60;
    let h = '<div class="stack" style="gap:4px"><span class="eyebrow">' + (step.key === 'warm' ? '热身 · 5 分钟' : '收尾 · 10 分钟') + '</span><h2>' + (step.key === 'warm' ? '跑步机快走' : '轻松快走') + '</h2></div>';
    h += slot(slotKey(step), stage('walk', { name: '快走' }));
    h += '<div class="big-timer" data-timer>' + mmss(tm ? (tm.left != null ? tm.left : total) : total) + '</div>';
    if (tm && tm.done) h += '<p style="text-align:center"><b>时间到 ✓</b></p>';
    else if (!tm) h += '<button class="btn big" data-act="cardio-start">开始 ' + step.min + ' 分钟计时</button>';
    else h += '<button class="btn big" data-act="cardio-pause">' + (tm.left != null ? '继续' : '暂停') + '</button>';
    h += '<p class="muted small" style="text-align:center">' + (step.key === 'warm' ? '强度：能说完整的句子。也可以骑 Concept2 单车。' : '先力量后有氧，血糖更稳。这一段降血糖效果最好，别省。') + '</p>';
    return h;
  }

  function woWarm(step) {
    let h = '<div class="stack" style="gap:4px"><span class="eyebrow">热身 · 2 分钟</span><h2>动态热身</h2><p class="muted small">做完再开始。第一个动作先用一半重量做 1 组热身组。</p></div><div class="stack">';
    Plan.WARM.forEach(([id, tgt], i) => {
      h += '<div class="warmrow">' + slot('warm:' + id, stage(EX[id].move, { cap: false, name: EX[id].name })) +
        '<button type="button" class="tickrow" style="border:0;padding:4px" data-act="warm-tick" data-i="' + i + '"><span class="check" aria-pressed="' + !!W.warm[i] + '">' + I.check + '</span><span><b>' + EX[id].name + '</b><br><span class="small muted">' + tgt + ' · ' + EX[id].cues[0] + '</span></span></button></div>';
    });
    return h + '</div>';
  }

  function woEx(step) {
    const id = step.id, x = EX[id], e = W.ex[id], sc = x.scheme;
    const idx = Plan.DAYS[W.day].list.indexOf(id) + 1;
    let h = '<div class="stack" style="gap:4px"><span class="eyebrow">第 ' + idx + ' / 6 个动作 · ' + x.equip + '</span><h2>' + x.name + '</h2></div>';
    h += slot(slotKey(step), stage(x.move, { kg: x.unit === 'kg' ? +e.load : undefined, name: x.name }));
    h += '<div class="chips"><span class="chip acc">' + e.n + ' 组 × ' + (sc.time ? (sc.side ? '每侧 ' : '') + e.time + ' 秒' : Plan.targetText(id)) + '</span><span class="chip">休息 ' + sc.rest + ' 秒</span>' + (x.where ? '<span class="chip">' + x.where + '</span>' : '') + '</div>';
    h += '<div class="sugg ' + (e.up ? 'up' : '') + '">' + e.sg + '</div>';
    if (x.unit) {
      h += '<div class="field"><span class="lbl">重量' + (id === 'farmer_carry' ? '（每个壶铃）' : '') + '</span><div class="stepper"><button type="button" data-act="load" data-d="-1" aria-label="减重量">−</button>' +
        '<div class="val">' + (e.load === '' ? '—' : (x.unit === 'kg' && +e.load === 0 ? '自重' : e.load + '<small>' + x.unit + '</small>')) + '</div>' +
        '<button type="button" data-act="load" data-d="1" aria-label="加重量">+</button></div></div>';
    }
    if (e.sets.length < e.n) {
      if (sc.time) {
        const tm = W.timer && W.timer.kind === 'work' && W.timer.step === W.i ? W.timer : null;
        h += '<div class="big-timer" data-timer>' + mmss(tm ? (tm.per || tm.total) : e.time) + '</div>' + (sc.side ? '<p style="text-align:center;font-weight:700" data-phase>' + (tm ? '' : '一侧 ' + e.time + ' 秒 → 换边 5 秒 → 另一侧') + '</p>' : '');
        if (!tm) h += '<div class="field"><span class="lbl">每组秒数</span><div class="stepper"><button type="button" data-act="time" data-d="-5" aria-label="减 5 秒">−</button><div class="val">' + e.time + '<small>秒</small></div><button type="button" data-act="time" data-d="5" aria-label="加 5 秒">+</button></div></div>';
      } else {
        h += '<div class="field"><span class="lbl">这组做了几下' + (sc.side ? '（每侧）' : '') + '</span><div class="stepper"><button type="button" data-act="reps" data-d="-1" aria-label="少一下">−</button><div class="val">' + e.reps + '<small>下</small><span class="u">目标 ' + sc.lo + '–' + sc.hi + '</span></div><button type="button" data-act="reps" data-d="1" aria-label="多一下">+</button></div></div>';
      }
    }
    h += '<div class="sets" aria-label="组">';
    for (let i = 0; i < e.n; i++) {
      const v = e.sets[i];
      h += '<span class="set ' + (v != null ? 'done' : i === e.sets.length ? 'now' : '') + '">' + (v != null ? v : i + 1) + '</span>';
    }
    h += '</div>';
    if (e.sets.length >= e.n) {
      h += '<div class="field"><span class="lbl">这个动作感觉</span><div class="feel" role="group">' +
        [['easy', '轻松', '还能做 4 下以上'], ['ok', '刚好', '留了 2–3 下'], ['hard', '吃力', '几乎做不动']].map(([k, t, s]) =>
          '<button type="button" data-act="feel" data-v="' + k + '" aria-pressed="' + (e.feel === k) + '">' + t + '<small>' + s + '</small></button>').join('') + '</div></div>';
    }
    h += '<ul class="cues">' + x.cues.map((c) => '<li>' + c + '</li>').join('') + '</ul>';
    return h;
  }

  function woMid() {
    let h = '<div class="stack" style="gap:4px"><span class="eyebrow">中途检查</span><h2>看一眼 Libre</h2><p class="muted small">已经做完 3 个动作。按出门前那张表处理。</p></div>';
    h += '<div class="field"><label for="g-mid">Libre 读数</label><div class="gin"><input id="g-mid" data-g="mid" type="number" inputmode="decimal" step="0.1" min="1" max="30" placeholder="6.5" value="' + (W.g.mid == null ? '' : W.g.mid) + '"><span>mmol/L</span></div></div>';
    h += '<div class="field"><span class="lbl">箭头</span>' + trendPick('midTrend', W.g.midTrend) + '</div>';
    h += '<div data-advice>' + adviceHtml(Plan.glucoseAdvice(W.g.mid, W.g.midTrend, false, 'mid'), true) + '</div>';
    return h;
  }

  function woDone() {
    if (!W.saved) saveWorkout(false);
    const s = Store.sessions[W.id];
    const mins = Math.round((new Date(s.end) - new Date(s.start)) / 60000);
    const sets = (s.ex || []).reduce((a, e) => a + e.sets.length, 0);
    const dl = new Date(+new Date(s.end) + 60 * 60000);
    let h = '<div class="stack" style="gap:4px"><span class="eyebrow">' + Plan.DAYS[W.day].name + ' · 第 ' + W.week + ' 周</span><h2>练完了</h2></div>';
    h += '<section class="tiles">' + tile(mins + '<small> 分</small>', '用时') + tile((s.ex || []).length, '个动作') + tile(sets, '组') + '</section>';
    h += '<section class="card"><h2>接下来</h2><ul class="todo">' +
      '<li><span class="bullet">' + I.dot + '</span><div><div class="t">' + hhmm(dl) + ' 前吃蛋白质</div><div class="s">鸡胸肉、去皮鸡腿、虾仁、2 个鸡蛋 + 卤牛肉，或希腊酸奶 + 燕麦脆片</div></div><span class="tm"></span></li>' +
      '<li><span class="bullet">' + I.dot + '</span><div><div class="t">23:00 打甘精前看 Libre</div><div class="s">低于 6.0 先吃一小份碳水</div></div><span class="tm">' + st().libreTime + '</span></li>' +
      '<li><span class="bullet">' + I.dot + '</span><div><div class="t">运动后 24–48 小时更容易低血糖</div><div class="s">明天多看几次 Libre</div></div><span class="tm"></span></li></ul></section>';
    h += '<section class="card"><h2>今天的记录</h2><div class="sess"><div class="lines">' + (s.ex || []).map(entryLine).join('') + '</div></div><p class="small muted">明天打开时会问你第二天的感觉。</p></section>';
    return h;
  }

  function restHtml() {
    const step = W.steps[W.i], e = W.ex[step.id];
    return '<div class="rest" role="dialog" aria-label="组间休息"><div class="in"><div class="lbl">组间休息 · 下一组：第 ' + (e.sets.length + 1) + ' / ' + e.n + ' 组</div>' +
      '<div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" stroke="rgba(255,255,255,.14)" stroke-width="8" fill="none"/><circle data-ring cx="50" cy="50" r="44" stroke="var(--accent)" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="276.5" stroke-dashoffset="0"/></svg><div class="t" data-rest>' + mmss(W.rest.total) + '</div></div>' +
      '<div class="lbl">喝口水。发虚、手抖就点右上角“不舒服”。</div>' +
      '<div class="row"><button class="btn small" data-act="rest-add">+15 秒</button><button class="btn small primary" data-act="rest-skip">开始下一组</button></div></div></div>';
  }

  function saveWorkout(partial) {
    const ex = Object.keys(W.ex).filter((id) => W.ex[id].sets.length).map((id) => {
      const e = W.ex[id];
      return { id: id, load: EX[id].unit ? (e.load === '' ? null : +e.load) : null, sets: e.sets.slice(), feel: e.feel, time: e.time };
    });
    const s = {
      id: W.id, date: W.date, start: W.start, end: new Date().toISOString(), day: W.day, week: W.week,
      glucose: { pre: W.g.pre, preTrend: W.g.preTrend, mid: W.g.mid, midTrend: W.g.midTrend }, tired: W.tired,
      ex: ex, partial: !!partial, nextDayFeel: null
    };
    Store.saveSession(s);
    W.saved = true; persist();
  }

  /* 计时：全部用时间戳，锁屏回来也准 */
  function startTimer(kind, sec) {
    W.timer = { kind: kind, step: W.i, total: sec, until: Date.now() + sec * 1000, left: null, done: false };
    persist();
  }
  function remaining(t) { return t.left != null ? t.left : Math.max(0, (t.until - Date.now()) / 1000); }

  function tick() {
    const wo = $('#wo');
    if (PW) return tickPosture();
    if (!W || wo.hidden) return;
    const el = $('[data-elapsed]', wo);
    if (el) el.textContent = mmss((Date.now() - new Date(W.start)) / 1000);
    if (W.timer && !W.timer.done) {
      const r = remaining(W.timer);
      if (W.timer.per) {
        const used = W.timer.total - r, per = W.timer.per;
        const ph = used < per ? 0 : used < per + 5 ? 1 : 2;
        const left = ph === 0 ? per - used : ph === 1 ? per + 5 - used : W.timer.total - used;
        $$('[data-timer]', wo).forEach((n) => { n.textContent = mmss(left); });
        const pl = $('[data-phase]', wo); if (pl) pl.textContent = ['第一侧', '换另一侧', '第二侧'][ph];
        if (W.timer.ph != null && W.timer.ph !== ph) beep(ph === 1 ? 2 : 1);
        W.timer.ph = ph;
      } else $$('[data-timer]', wo).forEach((n) => { n.textContent = mmss(r); });
      if (r <= 0 && W.timer.left == null) timerDone();
    }
    if (W.rest) {
      const r = Math.max(0, (W.rest.until - Date.now()) / 1000);
      const t = $('[data-rest]', wo); if (t) t.textContent = mmss(r);
      const ring = $('[data-ring]', wo); if (ring) ring.setAttribute('stroke-dashoffset', (276.5 * (1 - r / W.rest.total)).toFixed(1));
      if (r <= 0) { W.rest = null; persist(); beep(3); renderWO(); }
    }
    if (W.hypo) {
      const r = Math.max(0, (W.hypo.until - Date.now()) / 1000);
      const n = $('[data-hypo]'); if (n) n.textContent = r > 0 ? mmss(r) : '再看 Libre';
      if (r <= 0 && !W.hypo.done) { W.hypo.done = true; persist(); beep(3); }
    }
  }

  function timerDone() {
    const t = W.timer;
    if (t.kind === 'work') {
      const step = W.steps[W.i], e = W.ex[step.id];
      W.timer = null;
      e.sets.push(e.time);
      beep(3);
      afterSet(step.id);
    } else {
      t.done = true;
      beep(3);
      if (t.kind === 'wait') { if (W.steps[W.i].t === 'mid') W.g.mid = null; else W.g.pre = null; }
      persist();
      renderWO();
    }
  }

  function afterSet(id) {
    const e = W.ex[id];
    if (e.sets.length < e.n) W.rest = { total: EX[id].scheme.rest, until: Date.now() + EX[id].scheme.rest * 1000 };
    persist();
    renderWO();
  }

  function goStep(i) {
    W.i = Math.max(0, Math.min(W.steps.length - 1, i));
    W.rest = null;
    W.timer = null;
    persist();
    $('#wo').scrollTop = 0;
    renderWO();
  }

  /* ---------- 体态跟练 ---------- */
  function postureSegs(p) {
    const segs = [];
    if (p.id === 'chin_tuck') for (let r = 1; r <= p.reps; r++) { segs.push({ lab: '第 ' + r + '/' + p.reps + ' 次 · 收住', d: 5 }); if (r < p.reps) segs.push({ lab: '放松', d: 2 }); }
    else if (p.id === 'doorway_stretch') for (let r = 1; r <= p.reps; r++) { segs.push({ lab: '第 ' + r + '/' + p.reps + ' 次 · 前倾', d: 30 }); if (r < p.reps) segs.push({ lab: '放松，换一只脚在前', d: 8 }); }
    else for (let r = 1; r <= p.reps; r++) segs.push({ lab: '第 ' + r + '/' + p.reps + ' 次 · W → Y → W', d: 4.4 });
    return segs;
  }
  function startPosture() {
    ensureAudio();
    PW = { i: 0, run: null };
    const wo = $('#wo');
    wo.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    wake(true);
    renderPosture();
    if (!tickT) tickT = setInterval(tick, 250);
  }
  function renderPosture() {
    const wo = $('#wo');
    const keep = {};
    $$('[data-slot]', wo).forEach((n) => { keep[n.dataset.slot] = n; });
    const list = Plan.POSTURE;
    const done = PW.i >= list.length;
    const prog = list.map((p, i) => '<i class="' + (i < PW.i ? 'd' : i === PW.i ? 'c' : '') + '"></i>').join('');
    let h = '<div class="wo-in"><div class="wo-top"><div class="row"><button class="iconbtn" type="button" data-act="p-close" aria-label="关闭">' + I.x + '</button><div class="wo-title">5 分钟体态</div></div><div class="prog-bar" aria-hidden="true">' + prog + '</div></div>';
    let foot;
    if (done) {
      h += '<div class="stack" style="gap:4px"><span class="eyebrow">今天的体态</span><h2>完成了</h2><p class="muted">已经打卡。学习时屏幕顶部和眼睛平齐，每 30 分钟站起来一次。</p></div>';
      h += '<section class="tiles">' + tile(weekStats().ps + '<small> 天</small>', '体态连续') + '</section>';
      foot = '<span></span><button class="btn big primary" data-act="p-close">好</button>';
    } else {
      const p = list[PW.i], e = EX[p.id];
      const segs = postureSegs(p);
      const r = PW.run;
      h += '<div class="stack" style="gap:4px"><span class="eyebrow">第 ' + (PW.i + 1) + ' / ' + list.length + ' 个 · ' + e.equip + '</span><h2>' + e.name + '</h2></div>';
      h += slot('p:' + p.id, stage(e.move, { name: e.name }));
      h += '<div class="chips"><span class="chip acc">' + e.target + '</span></div>';
      h += '<div class="big-timer" data-ptimer>' + mmss(r ? 0 : segs[0].d) + '</div><p style="text-align:center;font-weight:700" data-plabel>' + (r ? '' : '准备好就开始') + '</p>';
      h += '<ul class="cues">' + e.cues.map((c) => '<li>' + c + '</li>').join('') + '</ul>';
      foot = '<button class="btn" data-act="p-skip">跳过</button>' + (r && r.finished ? '<button class="btn big primary" data-act="p-next">下一个</button>'
        : r ? '<button class="btn big" data-act="p-pause">' + (r.pausedAt ? '继续' : '暂停') + '</button>'
          : '<button class="btn big primary" data-act="p-run">开始</button>');
    }
    h += '</div><div class="wo-foot"><div class="in">' + foot + '</div></div>';
    wo.innerHTML = h;
    $$('[data-slot]', wo).forEach((n) => { const old = keep[n.dataset.slot]; if (old) n.replaceWith(old); });
    mount(wo);
    tickPosture();
  }
  function tickPosture() {
    if (!PW || !PW.run || PW.run.finished) return;
    const p = Plan.POSTURE[PW.i];
    const segs = postureSegs(p);
    const now = PW.run.pausedAt || Date.now();
    let t = (now - PW.run.start) / 1000, k = 0;
    while (k < segs.length && t >= segs[k].d) { t -= segs[k].d; k++; }
    if (k !== PW.run.k) { if (PW.run.k != null && k < segs.length) beep(1); PW.run.k = k; }
    if (k >= segs.length) {
      PW.run.finished = true;
      beep(3);
      renderPosture();
      return;
    }
    const tm = $('[data-ptimer]'); if (tm) tm.textContent = mmss(segs[k].d - t);
    const lb = $('[data-plabel]'); if (lb) lb.textContent = segs[k].lab;
  }
  function closePosture() {
    if (PW && PW.i >= Plan.POSTURE.length) { Store.toggle('posture', ymd(new Date()), true); }
    PW = null;
    hideWO();
  }

  /* =========================================================
   *  事件
   * ========================================================= */
  document.addEventListener('click', (ev) => {
    const tab = ev.target.closest('.tab');
    if (tab) { location.hash = tab.dataset.route; return; }
    const cv = ev.target.closest('canvas[data-move]');
    if (cv && cv.__player) { ppIcon(cv.parentNode, cv.__player.toggle()); return; }
    const b = ev.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const a = b.dataset.act;
    const t0 = ymd(new Date());
    switch (a) {
      case 'pp': { const c = b.parentNode.querySelector('canvas'); if (c && c.__player) ppIcon(b.parentNode, c.__player.toggle()); break; }
      case 'go': location.hash = b.dataset.to; break;
      case 'swap-day': dayOverride = (dayOverride || nextKey()) === 'A' ? 'B' : 'A'; render(); break;
      case 'rest-ok': Store.toggle('restok', t0, true); toast('好，今天休息。下次照常。'); break;
      case 'cal-dismiss': Store.toggle('caldismiss', 'once', true); break;
      case 'feel-next': {
        const l = lastReal(); if (!l) break;
        l.nextDayFeel = b.dataset.v; Store.saveSession(l);
        toast(b.dataset.v === 'tired' ? '记下了：下次每个动作少一组' : '记下了');
        break;
      }
      case 'mark': {
        const on = Store.toggle(b.dataset.k, t0);
        if (on && b.dataset.k === 'posture') toast('体态打卡 ✓');
        break;
      }
      case 'plan-tab': planTab = b.dataset.k; render(); break;
      case 'copy-log': copyText(logText()); break;
      case 'more-log': logLimit += 8; render(); break;
      case 'del-sess': {
        const id = b.dataset.id;
        openSheet('<h2>删除这次记录？</h2><p class="muted">删除后不能恢复。</p><button class="btn big danger" data-act="del-yes" data-id="' + esc(id) + '">删除</button><button class="btn big ghost" data-act="sheet-close">取消</button>');
        break;
      }
      case 'del-yes': Store.deleteSession(b.dataset.id); closeSheet(); toast('已删除'); break;
      case 'day-toggle': {
        const d = +b.dataset.d, days = st().days.slice(), i = days.indexOf(d);
        if (i >= 0) days.splice(i, 1); else days.push(d);
        Store.setSettings({ days: days.sort() });
        break;
      }
      case 'walk-toggle': Store.setSettings({ walk: !st().walk }); break;
      case 'gcal': Store.toggle('calset', 'once', true); break;
      case 'ics': downloadIcs(); break;
      case 'sheet-close': closeSheet(); break;

      // 训练
      case 'wo-start': startWorkout(); break;
      case 'wo-open': openWO(); break;
      case 'posture-start': startPosture(); break;
      case 'wo-close':
        openSheet('<h2>先停一下？</h2><button class="btn big primary" data-act="wo-min">先放一边，等下继续</button>' +
          '<button class="btn big" data-act="wo-end-save">保存已做的，结束</button><button class="btn big danger" data-act="wo-discard">放弃这次（不保存）</button>' +
          '<button class="btn big ghost" data-act="sheet-close">继续练</button>');
        break;
      case 'wo-min': closeSheet(); hideWO(); break;
      case 'wo-end-save':
        closeSheet();
        if (W && Object.keys(W.ex).some((id) => W.ex[id].sets.length)) { saveWorkout(true); toast('已保存'); }
        W = null; persist(); hideWO();
        break;
      case 'wo-discard': closeSheet(); W = null; persist(); hideWO(); toast('这次没有保存'); break;
      case 'wo-skip-day':
        Store.saveSession({ id: W.id, date: W.date, start: W.start, end: new Date().toISOString(), day: W.day, week: W.week, skipped: true, reason: 'glucose', glucose: { pre: W.g.pre, preTrend: W.g.preTrend }, ex: [] });
        W = null; persist(); hideWO(); toast('今天不练。按医生给你的方案处理。');
        break;
      case 'wo-finish': W = null; persist(); hideWO(); toast('练完了，记得吃蛋白质'); break;
      case 'wo-next': goStep(W.i + 1); break;
      case 'wo-prev': goStep(W.i - 1); break;
      case 'copy-one': { const s = Store.sessions[W.id]; if (s) { const keepList = real(); copyText(logText().split('\n\n')[keepList.indexOf(s)] || ''); } break; }
      case 'tired':
        W.tiredAns = b.dataset.v; W.tired = b.dataset.v === 'tired';
        if (W.lastId && Store.sessions[W.lastId]) { const l = Store.sessions[W.lastId]; l.nextDayFeel = b.dataset.v; Store.saveSession(l); }
        W.ex = {}; persist(); renderWO();
        break;
      case 'trend': W.g[b.dataset.f] = b.dataset.v; persist(); renderWO(); break;
      case 'sym': W.g.sym = !W.g.sym; persist(); renderWO(); break;
      case 'pack': W.pack[b.dataset.i] = !W.pack[b.dataset.i]; persist(); renderWO(); break;
      case 'wait-start': startTimer('wait', 15 * 60); renderWO(); break;
      case 'cardio-start': startTimer('cardio', W.steps[W.i].min * 60); renderWO(); break;
      case 'cardio-pause': {
        const t = W.timer;
        if (t.left != null) { t.until = Date.now() + t.left * 1000; t.left = null; } else { t.left = remaining(t); }
        persist(); renderWO();
        break;
      }
      case 'warm-tick': W.warm[b.dataset.i] = !W.warm[b.dataset.i]; persist(); renderWO(); break;
      case 'load': {
        const id = W.steps[W.i].id, x = EX[id], e = W.ex[id];
        const step = id === 'lat_pulldown' ? 5 : x.unit === 'kg' ? 4 : 1;
        const v = e.load === '' ? (x.start || (id === 'lat_pulldown' ? 20 : x.unit === 'kg' ? 12 : 1)) : +e.load + step * +b.dataset.d;
        e.load = Math.max(0, Math.round(v * 10) / 10);
        persist(); renderWO();
        break;
      }
      case 'reps': { const e = W.ex[W.steps[W.i].id]; e.reps = Math.max(0, Math.min(50, e.reps + +b.dataset.d)); persist(); renderWO(); break; }
      case 'time': { const e = W.ex[W.steps[W.i].id]; e.time = Math.max(10, Math.min(120, e.time + +b.dataset.d)); persist(); renderWO(); break; }
      case 'set-done': { const id = W.steps[W.i].id; W.ex[id].sets.push(W.ex[id].reps); beep(1); afterSet(id); break; }
      case 'work-start': {
        const id = W.steps[W.i].id, e = W.ex[id];
        if (EX[id].scheme.side) { startTimer('work', e.time * 2 + 5); W.timer.per = e.time; } else startTimer('work', e.time);
        persist(); renderWO();
        break;
      }
      case 'work-stop': {
        const id = W.steps[W.i].id, e = W.ex[id];
        const used = W.timer.total - remaining(W.timer);
        e.sets.push(Math.max(0, Math.round(W.timer.per ? Math.min(e.time, used > W.timer.per + 5 ? used - W.timer.per - 5 : used) : used))); W.timer = null; afterSet(id);
        break;
      }
      case 'feel': W.ex[W.steps[W.i].id].feel = b.dataset.v; persist(); renderWO(); break;
      case 'rest-add': W.rest.until += 15000; W.rest.total += 15; persist(); tick(); break;
      case 'rest-skip': W.rest = null; persist(); renderWO(); break;
      case 'sos':
        openSheet('<h2>发虚、手抖、出冷汗、心慌？</h2><ol><li><b>马上停</b></li><li>吃 3–4 颗糖</li><li>15 分钟后再看 Libre</li><li>今天不再继续</li></ol>' +
          (W.hypo ? '<div class="big-timer sm" data-hypo></div>' : '<button class="btn big primary" data-act="hypo-start">开始 15 分钟计时</button>') +
          '<button class="btn big danger" data-act="wo-end-save">结束今天的训练（保存已做的）</button><button class="btn big ghost" data-act="sheet-close">我没事，继续</button>');
        tick();
        break;
      case 'hypo-start': W.hypo = { until: Date.now() + 15 * 60000 }; persist(); b.outerHTML = '<div class="big-timer sm" data-hypo>15:00</div>'; tick(); break;

      // 体态跟练
      case 'p-run': PW.run = { start: Date.now(), k: null }; renderPosture(); break;
      case 'p-pause': {
        const r = PW.run;
        if (r.pausedAt) { r.start += Date.now() - r.pausedAt; r.pausedAt = null; } else r.pausedAt = Date.now();
        renderPosture();
        break;
      }
      case 'p-next': case 'p-skip':
        PW.i++; PW.run = null;
        if (PW.i >= Plan.POSTURE.length) { Store.toggle('posture', t0, true); }
        $('#wo').scrollTop = 0;
        renderPosture();
        break;
      case 'p-close': closePosture(); break;
    }
  });

  document.addEventListener('input', (ev) => {
    const g = ev.target.dataset && ev.target.dataset.g;
    if (g && W) {
      const v = ev.target.value === '' ? null : Math.round(parseFloat(ev.target.value) * 10) / 10;
      const before = W.g.pre;
      W.g[g] = isNaN(v) ? null : v;
      if (W.timer && W.timer.kind === 'wait' && W.timer.done) W.timer = null;
      persist();
      const step = W.steps[W.i];
      const crossed = g === 'pre' && ((before > 13.9) !== (W.g.pre > 13.9));
      if (crossed) { renderWO(); const inp = $('#g-pre'); if (inp) { inp.focus(); const n = inp.value.length; try { inp.setSelectionRange(n, n); } catch (e) { /* number 输入框不支持 */ } } return; }
      const box = $('[data-advice]');
      if (box) box.innerHTML = adviceHtml(Plan.glucoseAdvice(W.g[g], W.g[g + 'Trend'], g === 'pre' ? W.g.sym : false, g), true);
      const foot = $('.wo-foot');
      if (foot) foot.outerHTML = woFoot(step);
    }
  });

  document.addEventListener('change', (ev) => {
    const k = ev.target.dataset && ev.target.dataset.set;
    if (k && ev.target.value) Store.setSettings({ [k]: ev.target.value });
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && $('#sheetwrap')) closeSheet();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if ((W || PW) && !$('#wo').hidden) { wake(true); tick(); }
    else if (!$('#wo') || $('#wo').hidden) render();
  });

  window.addEventListener('hashchange', () => { readRoute(); render(); window.scrollTo(0, 0); });

  Store.on(() => {
    if (!$('#wo').hidden) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) { badges(); return; }
    render();
  });

  // 今天页每分钟刷新一次倒计时
  setInterval(() => {
    if (!$('#wo').hidden || $('#sheetwrap')) return;
    if (route === 'today') render(); else badges();
  }, 60000);

  /* ---------- 启动 ---------- */
  (function boot() {
    const cur = Store.current();
    if (cur && cur.steps) {
      const age = Date.now() - new Date(cur.start);
      if (age < 12 * 3600e3) W = cur;
      else {
        W = cur;
        if (!W.saved && Object.keys(W.ex || {}).some((id) => W.ex[id].sets.length)) saveWorkout(true);
        W = null; Store.setCurrent(null);
      }
    }
    readRoute();
    render();
    Store.connect();
  })();
})();
