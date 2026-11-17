/* Goldring 训练流程 v3：动作资料、A/B 课表、血糖规则、加量规则 */
(function (root) {
  'use strict';

  // scheme: sets 组数, lo–hi 次数范围, time 秒, side 每侧, rest 组间休息秒
  var EX = {
    walk: {
      name: '跑步机快走', short: '快走', move: 'walk', equip: '跑步机或 Concept2 单车',
      cues: ['强度：能说完整的句子', '也可以骑 Concept2 单车']
    },
    stroll: { name: '饭后散步', short: '散步', move: 'stroll', equip: '不需要', cues: ['饭后 15–20 分钟', '餐后血糖会平稳很多'] },
    bw_squat: { name: '自重深蹲', short: '深蹲', move: 'bw_squat', equip: '不需要', target: '10 下', cues: ['双手往前伸，坐下再站起', '膝盖朝脚尖方向'] },
    hip_hinge: { name: '髋铰链', short: '髋铰链', move: 'hip_hinge', equip: '不需要', target: '10 下', cues: ['双手叉腰，膝盖微弯', '屁股往后推，直到大腿后侧有感觉'] },

    goblet_squat: {
      name: '高脚杯深蹲', short: '深蹲', move: 'goblet_squat', equip: '壶铃', where: '窗边架子上，彩色、圆球带提手',
      unit: 'kg', start: 12, step: 4, scheme: { sets: 3, lo: 8, hi: 12, rest: 90 },
      muscles: '大腿前侧、臀部',
      cues: ['壶铃抱在胸前，手肘朝下', '坐到凳子上再站起，膝盖朝脚尖方向', '脚跟不离地，背挺直']
    },
    chest_press: {
      name: '站姿推胸', short: '推胸', move: 'chest_press', equip: 'Keiser', where: '蓝色、两条可调手臂的机器',
      unit: '格', start: 1, step: 2, scheme: { sets: 3, lo: 8, hi: 12, rest: 90 },
      muscles: '胸、手臂后侧',
      cues: ['手臂调到胸口高度，背对机器，一脚在前', '呼气往前推，推到手臂快伸直', '慢慢收回 2 秒；拇指按钮调阻力，从最低开始']
    },
    lat_pulldown: {
      name: '高位下拉', short: '下拉', move: 'lat_pulldown', equip: '窗边 Life Fitness 绳索机', where: '有横杆的那台',
      unit: 'kg', start: null, step: 5, stepText: '+1 片', scheme: { sets: 3, lo: 8, hi: 12, rest: 90 },
      muscles: '背阔肌（背的两侧）',
      cues: ['大腿卡在垫子下，挺胸', '横杆拉到锁骨，手肘往下往后', '身体不要往后甩']
    },
    face_pull: {
      name: 'Face Pull', short: 'Face Pull', move: 'face_pull', equip: 'Keiser', where: '手臂调到脸的高度',
      unit: '格', start: 1, step: 2, scheme: { sets: 3, lo: 12, hi: 15, rest: 60 },
      muscles: '后肩、上背（矫正圆肩）',
      cues: ['往脸的方向拉', '手肘向两边张开，比手高', '重量要轻，最后停 1 秒']
    },
    dead_bug: {
      name: '死虫式', short: '死虫', move: 'dead_bug', equip: '垫子',
      unit: '', scheme: { sets: 2, lo: 6, hi: 8, side: true, rest: 60 },
      muscles: '核心',
      cues: ['躺下，手脚朝天，膝盖 90°', '对侧手脚同时慢慢伸远，呼气', '下背一直贴地；贴不住就伸得近一点'],
      bwUp: '每下伸远后停 2 秒'
    },
    farmer_carry: {
      name: '农夫行走', short: '农夫走', move: 'farmer_carry', equip: '两个壶铃',
      unit: 'kg', start: 12, step: 4, scheme: { sets: 2, time: 30, rest: 60 },
      muscles: '握力、上背、核心',
      cues: ['两手各提一个壶铃（每个的重量）', '肩膀往后往下沉，站高', '小步走 30 秒，不摇晃']
    },
    kb_rdl: {
      name: '壶铃罗马尼亚硬拉', short: '硬拉', move: 'kb_rdl', equip: '壶铃',
      unit: 'kg', start: 16, step: 4, scheme: { sets: 3, lo: 8, hi: 12, rest: 90 },
      muscles: '大腿后侧、臀部、下背',
      cues: ['双手提壶铃，膝盖微弯', '屁股往后推，背挺直，壶铃贴着腿往下', '大腿后侧拉紧就停，夹臀站直']
    },
    row: {
      name: '站姿划船', short: '划船', move: 'row', equip: 'Keiser',
      unit: '格', start: 1, step: 2, scheme: { sets: 3, lo: 10, hi: 12, rest: 90 },
      muscles: '上背、肩胛',
      cues: ['面对机器，手臂调到胸口高度', '拉到肚子，手肘贴着身体往后', '夹紧肩胛骨停 1 秒']
    },
    split_squat: {
      name: '分腿蹲', short: '分腿蹲', move: 'split_squat', equip: '自重，熟练后两手各拿壶铃',
      unit: 'kg', start: 0, step: 4, stepText: '两手各拿一个', scheme: { sets: 2, lo: 8, hi: 10, side: true, rest: 75 },
      muscles: '前腿的大腿和臀部',
      cues: ['前后分腿站，后脚脚尖着地', '身体垂直往下，后膝接近地面', '前脚整个脚掌踩稳，推地站起']
    },
    incline_pushup: {
      name: '上斜俯卧撑', short: '俯卧撑', move: 'incline_pushup', equip: '凳子或箱子',
      unit: '', scheme: { sets: 3, lo: 8, hi: 12, rest: 75 },
      muscles: '胸、手臂后侧、前锯肌',
      cues: ['手撑凳子边，比肩稍宽', '头到脚一条直线，不塌腰', '胸口靠近凳子再推起'],
      bwUp: '换矮一点的凳子'
    },
    side_plank: {
      name: '侧平板', short: '侧平板', move: 'side_plank', equip: '垫子',
      unit: '', scheme: { sets: 2, time: 20, maxTime: 40, side: true, rest: 45 },
      muscles: '腰侧、臀部',
      cues: ['手肘在肩膀正下方', '屁股抬起，头到脚一条直线', '正常呼吸，每侧做完再换']
    },

    chin_tuck: {
      name: '收下巴', short: '收下巴', move: 'chin_tuck', equip: '一面墙', target: '停 5 秒 × 10 次',
      cues: ['后脑勺贴墙', '下巴往后收（像做双下巴），不是低头', '停 5 秒再放松']
    },
    doorway_stretch: {
      name: '门框拉伸', short: '门框', move: 'doorway_stretch', equip: '门框', target: '30 秒 × 2',
      cues: ['双臂撑门框，手肘和肩一样高', '一脚往前，身体慢慢前倾', '胸口有拉伸感，不痛']
    },
    wall_angel: {
      name: '靠墙天使', short: '靠墙天使', move: 'wall_angel', equip: '一面墙', target: '10 次',
      cues: ['背、屁股、后脑勺贴墙', '手背和手肘贴墙，从 W 滑到 Y', '慢，贴不住就滑短一点']
    }
  };

  var DAYS = {
    A: { key: 'A', name: 'A 天', theme: '深蹲 + 下拉', list: ['goblet_squat', 'chest_press', 'lat_pulldown', 'face_pull', 'dead_bug', 'farmer_carry'] },
    B: { key: 'B', name: 'B 天', theme: '硬拉 + 划船', list: ['kb_rdl', 'row', 'split_squat', 'incline_pushup', 'face_pull', 'side_plank'] }
  };

  var WARM = [['bw_squat', '10 下'], ['hip_hinge', '10 下'], ['wall_angel', '8 下']];
  var POSTURE = [
    { id: 'chin_tuck', reps: 10, hold: 5 },
    { id: 'doorway_stretch', reps: 2, hold: 30 },
    { id: 'wall_angel', reps: 10, hold: 0 }
  ];
  var MID_CHECK_AFTER = 3; // 做完第 3 个动作看一眼 Libre

  /* 本次的组数：第 1–2 周每个动作 2 组；上次练完第二天又累又困 → 少一组 */
  function setsFor(id, week, tired) {
    var sc = EX[id].scheme;
    var n = sc.sets;
    if (week <= 2) n = Math.min(n, 2);
    if (tired) n = Math.max(1, n - 1);
    return n;
  }

  function targetText(id) {
    var sc = EX[id].scheme;
    if (sc.time) return (sc.side ? '每侧 ' : '') + sc.time + ' 秒';
    return (sc.side ? '每侧 ' : '') + sc.lo + '–' + sc.hi + ' 下';
  }

  function loadText(id, load) {
    var ex = EX[id];
    if (!ex.unit) return '自重';
    if (load == null || load === '') return '—';
    if (ex.unit === 'kg' && +load === 0) return '自重';
    return load + ' ' + ex.unit;
  }

  /* 双重进阶：所有组都做到次数上限、而且不吃力 → 下次加重 */
  function suggest(id, last) {
    var ex = EX[id], sc = ex.scheme;
    if (!last) {
      if (!ex.unit) return { load: null, time: sc.time, up: false, text: sc.time ? '第一次：每侧 ' + sc.time + ' 秒，撑不住就提前结束' : '第一次：自重，先把动作做标准' };
      return { load: ex.start, up: false, text: ex.start == null ? '第一次：选能标准做 ' + sc.hi + ' 下的重量' : '从 ' + loadText(id, ex.start) + ' 开始' };
    }
    var sets = last.sets || [];
    var goal = sc.time || sc.hi;
    var allTop = sets.length > 0 && sets.every(function (r) { return r >= goal; });
    var anyLow = sets.some(function (r) { return r < (sc.time ? sc.time * 0.7 : sc.lo); });
    if (allTop && last.feel !== 'hard') {
      if (sc.time && !ex.unit) {
        var nt = Math.min(sc.maxTime || 60, (last.time || sc.time) + 5);
        return { load: last.load, time: nt, up: true, text: '上次每组都做满了：今天每组 ' + nt + ' 秒' };
      }
      if (!ex.unit) return { load: last.load, up: true, text: '上次每组都做满了：今天' + (ex.bwUp || '加难度') };
      var nl = (+last.load || 0) + ex.step;
      return { load: nl, up: true, text: '上次每组都做满了：加到 ' + loadText(id, nl) + (ex.stepText ? '（' + ex.stepText + '）' : '') };
    }
    var keep = sc.time && !ex.unit ? '保持每侧 ' + (last.time || sc.time) + ' 秒' : '保持 ' + loadText(id, last.load);
    if (last.feel === 'hard' || anyLow) return { load: last.load, time: last.time, up: false, text: keep + '，先做稳' };
    return { load: last.load, time: last.time, up: false, text: keep + (sc.time ? '，争取每组做满' : '，争取每组多 1 下') };
  }

  /* 血糖规则（数字照搬 v2，只加了一条：Libre 箭头向下，糖多吃一份） */
  var TRENDS = [
    { k: 'up', s: '↑', t: '上升' },
    { k: 'flat', s: '→', t: '平稳' },
    { k: 'down', s: '↘', t: '下降' },
    { k: 'downFast', s: '↓', t: '快速下降' }
  ];
  function glucoseAdvice(g, trend, symptoms, phase) {
    if (g == null || g === '' || isNaN(g)) return null;
    g = +g;
    var falling = trend === 'down' || trend === 'downFast';
    if (phase === 'mid' && g < 4.4) {
      return { lvl: 'stop', title: '马上停', items: ['吃 3–4 颗糖', '15 分钟后再看', '今天不再继续'], timer: 15 };
    }
    if (g > 13.9 && symptoms) {
      return { lvl: 'stop', title: '今天不练', items: ['测血酮', '按医生给你的高血糖方案处理'] };
    }
    var band = g < 5.0 ? 0 : g <= 7.0 ? 1 : 2;
    var note = falling && band > 0 ? '箭头向下：糖多吃一份' : '';
    var go = phase === 'mid' ? '继续练' : '开始';
    var r;
    if (band === 0) r = { lvl: 'wait', title: '先别练', items: ['吃 3–4 颗糖', '15 分钟后再看一次'], timer: 15 };
    else if (band === 1 && falling) r = { lvl: 'eat', title: '吃 3–4 颗糖再练', items: ['吃完就可以' + go, '糖带在身上'] };
    else if (band === 1) r = { lvl: 'eat', title: '吃 1–2 颗糖再练', items: ['吃完就可以' + go, '糖带在身上'] };
    else if (falling) r = { lvl: 'eat', title: '吃 1–2 颗糖再练', items: ['吃完就可以' + go, '糖带在身上'] };
    else r = { lvl: 'go', title: phase === 'mid' ? '继续练' : '可以练', items: ['糖 4–5 颗带在身上'] };
    r.note = note;
    if (g > 13.9 && r.lvl === 'go') r.items = ['没有恶心、呕吐、肚子痛：可以练', '多喝水'];
    return r;
  }

  root.Plan = {
    EX: EX, DAYS: DAYS, WARM: WARM, POSTURE: POSTURE, MID_CHECK_AFTER: MID_CHECK_AFTER, TRENDS: TRENDS,
    setsFor: setsFor, targetText: targetText, loadText: loadText, suggest: suggest, glucoseAdvice: glucoseAdvice
  };
})(window);
