/* 数据：先存在本机（localStorage）；在 claude.ai 上打开时，再同步到你账号下的私有数据库。 */
(function (root) {
  'use strict';

  var KEY = 'fitnessray.v1';
  var CUR = 'fitnessray.current';

  function defaults() {
    return {
      days: [1, 3, 5],          // 周一、三、五
      time: '16:00',            // 去 Goldring 的时间
      postureTime: '21:30',
      libreTime: '22:45',       // 23:00 打甘精前
      walk: true,
      walkTime: '19:30',
      start: '2026-11-16',      // 第 1 周的周一
      updatedAt: 0
    };
  }

  var state = { settings: defaults(), sessions: {}, marks: {} };
  var listeners = [];
  var remote = null;            // { col }
  var syncState = 'local';      // local | syncing | synced

  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }

  function saveLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 隐私模式等 */ }
  }

  function mergeIn(src) {
    if (!src) return;
    if (src.settings && (src.settings.updatedAt || 0) >= (state.settings.updatedAt || 0)) {
      state.settings = Object.assign(defaults(), src.settings);
    }
    if (src.sessions) {
      Object.keys(src.sessions).forEach(function (id) {
        var a = state.sessions[id], b = src.sessions[id];
        if (!a || (b.updatedAt || 0) > (a.updatedAt || 0)) state.sessions[id] = b;
      });
    }
    if (src.marks) {
      Object.keys(src.marks).forEach(function (k) {
        var set = {};
        (state.marks[k] || []).concat(src.marks[k] || []).forEach(function (d) { set[d] = 1; });
        state.marks[k] = Object.keys(set).sort();
      });
    }
  }

  try { mergeIn(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { /* noop */ }

  /* 每个文档同一时间只写一次 */
  var queues = {};
  function write(docId, body) {
    if (!remote) return;
    var prev = queues[docId] || Promise.resolve();
    queues[docId] = prev.then(function () {
      return remote.col.doc(docId).set(JSON.parse(JSON.stringify(body)));
    }).catch(function (e) {
      if (e && e.code === 'invalid_argument') { remote = null; syncState = 'local'; emit(); }
    });
  }
  function delRemote(docId) {
    if (!remote) return;
    var prev = queues[docId] || Promise.resolve();
    queues[docId] = prev.then(function () { return remote.col.doc(docId).delete(); }).catch(function () { /* noop */ });
  }

  function connect() {
    var c = root.claude;
    if (!c || typeof c.use !== 'function') return;
    syncState = 'syncing'; emit();
    Promise.all([c.use('db'), c.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (!db || !user) throw new Error('none');
      return user.id().then(function (uid) {
        if (!uid) throw new Error('no id');
        var col = db.collection('data/users/' + uid);
        return col.get().then(function (snap) {
          var src = { sessions: {}, marks: {} };
          snap.docs.forEach(function (d) {
            var v = d.data();
            if (!v) return;
            if (d.id === 'settings') src.settings = v;
            else if (d.id === 'marks') src.marks = v.marks || {};
            else if (d.id.indexOf('w-') === 0) src.sessions[v.id] = v;
          });
          var remoteIds = {};
          Object.keys(src.sessions).forEach(function (id) { remoteIds[id] = src.sessions[id].updatedAt || 0; });
          var remoteSettingsAt = src.settings ? (src.settings.updatedAt || 0) : -1;
          var remoteMarks = JSON.stringify(src.marks);
          mergeIn(src);
          remote = { col: col };
          syncState = 'synced';
          // 本机有、云端没有（或更新）的，推上去
          Object.keys(state.sessions).forEach(function (id) {
            var s = state.sessions[id];
            if (!(id in remoteIds) || (s.updatedAt || 0) > remoteIds[id]) write('w-' + id, s);
          });
          if ((state.settings.updatedAt || 0) > remoteSettingsAt) write('settings', state.settings);
          if (JSON.stringify(state.marks) !== remoteMarks) write('marks', { marks: state.marks });
          saveLocal(); emit();
        });
      });
    }).catch(function () { syncState = 'local'; emit(); });
  }

  var Store = {
    get settings() { return state.settings; },
    get sessions() { return state.sessions; },
    get syncState() { return syncState; },
    on: function (f) { listeners.push(f); },
    connect: connect,

    setSettings: function (patch) {
      state.settings = Object.assign({}, state.settings, patch, { updatedAt: Date.now() });
      saveLocal(); write('settings', state.settings); emit();
    },

    sessionList: function () {
      return Object.keys(state.sessions).map(function (k) { return state.sessions[k]; })
        .sort(function (a, b) { return a.start < b.start ? 1 : -1; });
    },
    saveSession: function (s) {
      s.updatedAt = Date.now();
      state.sessions[s.id] = s;
      saveLocal(); write('w-' + s.id, s); emit();
    },
    deleteSession: function (id) {
      delete state.sessions[id];
      saveLocal(); delRemote('w-' + id); emit();
    },

    has: function (key, date) { return (state.marks[key] || []).indexOf(date) >= 0; },
    marks: function (key) { return state.marks[key] || []; },
    toggle: function (key, date, on) {
      var list = (state.marks[key] || []).slice();
      var i = list.indexOf(date);
      if (on == null) on = i < 0;
      if (on && i < 0) list.push(date);
      if (!on && i >= 0) list.splice(i, 1);
      state.marks[key] = list.sort();
      saveLocal(); write('marks', { marks: state.marks }); emit();
      return on;
    },

    /* 进行中的训练：只存本机，手机杀掉页面也能接着练 */
    current: function () {
      try { return JSON.parse(localStorage.getItem(CUR) || 'null'); } catch (e) { return null; }
    },
    setCurrent: function (c) {
      try {
        if (c) localStorage.setItem(CUR, JSON.stringify(c));
        else localStorage.removeItem(CUR);
      } catch (e) { /* noop */ }
    }
  };

  root.Store = Store;
})(window);
