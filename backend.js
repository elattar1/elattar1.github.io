/* Exam hub — accounts and saved progress (Supabase).
   Loaded before app.js. Everything here fails soft: with no account, no
   connection or no backend, the rest of the site keeps working as before. */
(function () {
  'use strict';

  var CFG = {
    url: 'https://udczzxtnvgarfrulpamp.supabase.co',
    key: 'sb_publishable_A2eUpQmN09BpQlktovf1-A_X92CqbYI'
  };

  var sb = null;
  try {
    if (window.supabase && window.supabase.createClient) {
      sb = window.supabase.createClient(CFG.url, CFG.key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
    }
  } catch (e) { sb = null; }

  /* stage -> days until the question comes back (wrong answers start at 1 day) */
  var DAYS = [0, 1, 3, 7, 14, 30];

  var user = null;
  var settled = false;
  var watchers = [];

  function notify() {
    watchers.splice(0).forEach(function (f) {
      try { f(user); } catch (e) {}
    });
  }

  var initP = new Promise(function (resolve) {
    if (!sb) { settled = true; resolve(null); return; }
    var done = false;
    function fin(u) {
      if (done) return;
      done = true; settled = true; user = u || null;
      resolve(user); notify();
    }
    try {
      sb.auth.onAuthStateChange(function (ev, session) {
        var u = session && session.user ? session.user : null;
        var changed = (!!u) !== (!!user) || (u && user && u.id !== user.id);
        user = u;
        if (settled && changed) notify();
      });
    } catch (e) {}
    var timer = setTimeout(function () { fin(user); }, 5000);
    sb.auth.getSession().then(function (r) {
      clearTimeout(timer);
      var s = r && r.data ? r.data.session : null;
      fin(s ? s.user : null);
    }).catch(function () { clearTimeout(timer); fin(null); });
  });

  function signedIn() { return !!user; }

  function daysFromNow(n) {
    return new Date(Date.now() + n * 86400000).toISOString();
  }

  /* ---------- auth ---------- */
  function signIn(email, password) {
    if (!sb) return Promise.reject(new Error('no-backend'));
    return sb.auth.signInWithPassword({ email: email, password: password }).then(function (r) {
      if (r.error) throw r.error;
      user = r.data.user; settled = true; notify();
      return r.data.user;
    });
  }

  function signUp(email, password) {
    if (!sb) return Promise.reject(new Error('no-backend'));
    return sb.auth.signUp({ email: email, password: password }).then(function (r) {
      if (r.error) throw r.error;
      if (r.data.session && r.data.session.user) { user = r.data.session.user; settled = true; notify(); }
      return r.data;
    });
  }

  function signOut() {
    if (!sb) return Promise.resolve();
    return sb.auth.signOut().then(function () { user = null; notify(); }).catch(function () { user = null; notify(); });
  }

  function resetPassword(email) {
    if (!sb) return Promise.reject(new Error('no-backend'));
    return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/' }).then(function (r) {
      if (r.error) throw r.error;
      return true;
    });
  }

  /* ---------- progress ---------- */
  function loadProgress() {
    return initP.then(function () {
      var u = user;
      if (!u) return { signed: false, srs: {}, lectures: [], attempts: 0 };
      return Promise.all([
        sb.from('srs').select('question_id,stage,due_at,lapses'),
        sb.from('lectures_done').select('lecture_n'),
        sb.from('attempts').select('id', { count: 'exact', head: true })
      ]).then(function (r) {
        var srs = {};
        ((r[0] && r[0].data) || []).forEach(function (x) {
          srs[x.question_id] = { stage: x.stage, due: x.due_at, lapses: x.lapses };
        });
        var lectures = ((r[1] && r[1].data) || []).map(function (x) { return x.lecture_n; });
        return {
          signed: true,
          srs: srs,
          lectures: lectures,
          attempts: (r[2] && r[2].count) || 0
        };
      });
    });
  }

  function scheduleFor(uid, qid, correct) {
    return sb.from('srs').select('stage,lapses').eq('user_id', uid).eq('question_id', qid).maybeSingle()
      .then(function (r) {
        var cur = r && r.data;
        if (!correct) {
          if (!cur) {
            return sb.from('srs').insert({ user_id: uid, question_id: qid, stage: 1, due_at: daysFromNow(1), lapses: 1 });
          }
          return sb.from('srs').update({
            stage: 1, due_at: daysFromNow(1),
            lapses: (cur.lapses || 0) + 1, updated_at: new Date().toISOString()
          }).eq('user_id', uid).eq('question_id', qid);
        }
        if (!cur) return Promise.resolve({});
        var st = Math.min((cur.stage || 1) + 1, DAYS.length - 1);
        return sb.from('srs').update({
          stage: st, due_at: daysFromNow(DAYS[st]), updated_at: new Date().toISOString()
        }).eq('user_id', uid).eq('question_id', qid);
      });
  }

  function recordAttempt(a) {
    if (!sb || !user || !a || !a.qid) return Promise.resolve({ saved: false });
    var uid = user.id;
    var row = {
      user_id: uid,
      question_id: a.qid,
      lecture: (a.lecture == null ? null : a.lecture),
      branch: a.branch || null,
      correct: !!a.correct,
      mode: a.mode || 'quiz'
    };
    return sb.from('attempts').insert(row).then(function (r) {
      if (r.error) throw r.error;
      return scheduleFor(uid, a.qid, !!a.correct);
    }).then(function () {
      return { saved: true };
    }).catch(function (e) {
      return { saved: false, error: (e && e.message) || 'failed' };
    });
  }

  function setLectureDone(n, done) {
    if (!sb || !user) return Promise.resolve({ saved: false });
    var uid = user.id;
    var p = done
      ? sb.from('lectures_done').upsert({ user_id: uid, lecture_n: n }, { onConflict: 'user_id,lecture_n' })
      : sb.from('lectures_done').delete().eq('user_id', uid).eq('lecture_n', n);
    return p.then(function (r) {
      if (r.error) throw r.error;
      return { saved: true, done: !!done };
    }).catch(function (e) { return { saved: false, error: (e && e.message) || 'failed' }; });
  }

  function saveExam(x) {
    if (!sb || !user) return Promise.resolve({ saved: false });
    var total = x.total || 0, correct = x.correct || 0;
    return sb.from('exams').insert({
      user_id: user.id,
      kind: x.kind || 'exam',
      label: x.label || 'Comprehensive exam',
      total: total,
      correct: correct,
      pct: total ? Math.round(correct * 100 / total) : 0
    }).then(function (r) {
      if (r.error) throw r.error;
      return { saved: true };
    }).catch(function (e) { return { saved: false, error: (e && e.message) || 'failed' }; });
  }

  function examHistory(limit) {
    if (!sb || !user) return Promise.resolve([]);
    return sb.from('exams').select('id,kind,label,total,correct,pct,taken_at')
      .order('taken_at', { ascending: false }).limit(limit || 20)
      .then(function (r) { return (r && r.data) || []; })
      .catch(function () { return []; });
  }

  function attemptRows(limit) {
    if (!sb || !user) return Promise.resolve([]);
    return sb.from('attempts').select('branch,lecture,correct,answered_at,mode')
      .order('answered_at', { ascending: false }).limit(limit || 2000)
      .then(function (r) { return (r && r.data) || []; })
      .catch(function () { return []; });
  }

  window.EH = {
    configured: !!(sb && CFG.url && CFG.url.indexOf('http') === 0),
    ready: function () { return initP.then(function () { return user; }); },
    onChange: function (f) { watchers.push(f); if (settled) { try { f(user); } catch (e) {} } },
    user: function () { return user; },
    signedIn: signedIn,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    resetPassword: resetPassword,
    loadProgress: loadProgress,
    recordAttempt: recordAttempt,
    setLectureDone: setLectureDone,
    saveExam: saveExam,
    examHistory: examHistory,
    attemptRows: attemptRows
  };
})();
