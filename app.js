/* Exam hub — Internal Medicine. Structure: branches.json. Questions: questions-<branch>.json */
(function () {
  'use strict';

  var app = document.getElementById('app');
  var root = document.documentElement;
  var TKEY = 'mcq-theme', SKEY = 'eh-source', CKEY = 'eh-count';

  /* ---------- theme (same key as the rest of the site) ---------- */
  function theme(t) {
    root.setAttribute('data-theme', t);
    var b = document.getElementById('themeBtn');
    if (b) {
      b.textContent = t === 'dark' ? 'Light' : 'Dark';
      b.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
  }
  function stored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  theme(stored(TKEY) || (mq && mq.matches ? 'dark' : 'light'));
  if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { if (!stored(TKEY)) theme(e.matches ? 'dark' : 'light'); });
  function toggleTheme() { var n = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; theme(n); store(TKEY, n); }

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var LET = 'ABCDE';
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[+&]/g, ' and ')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\b(lecture|lec|the|of|and|in|to|approach)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function words(s) { return norm(s).split(' ').filter(function (w) { return w.length > 2; }); }
  /* stable id for a question: branch + 32-bit FNV-1a of lecture and text.
     Saved progress is keyed on this, so it must not change between loads. */
  function hash32(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }
  function qidFor(branch, lecture, text) { return branch + '-' + hash32(String(lecture || '') + '|' + String(text || '')); }

  /* ---------- data ---------- */
  var DATA = null, ALL = [], SHORT = [], LEC = {}, BYN = {}, BYQID = {}, DONE = {};
  var S = { source: stored(SKEY) || 'all', count: stored(CKEY) || '20' };
  var Q = null; /* active quiz */

  function dot(q) {
    var cls = q.source === 'doctor' ? 'doc' : 'gen';
    var lab = q.source === 'doctor' ? 'From the doctors\u2019 files' : 'Generated question';
    return '<span class="dot ' + cls + '" title="' + lab + '" aria-label="' + lab + '"></span>';
  }

  function matchLecture(branch, name) {
    var n = parseInt(String(name || '').match(/^\s*(\d{1,2})\b/), 10);
    if (n) { var byNum = branch.lectures.filter(function (l) { return l.n === n; })[0]; if (byNum) return byNum; }
    var w = words(name);
    var best = null, bestScore = 0;
    branch.lectures.forEach(function (l) {
      var lw = words(l.title), hit = 0;
      w.forEach(function (x) { if (lw.indexOf(x) >= 0) hit++; });
      var score = w.length ? hit / Math.max(w.length, lw.length) : 0;
      if (score > bestScore) { bestScore = score; best = l; }
    });
    return bestScore >= 0.34 ? best : null;
  }

  function load() {
    fetch('exam-short.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (d) { SHORT = d || []; }).catch(function () { SHORT = []; });
    return fetch('branches.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('branches'); return r.json(); })
      .then(function (d) {
        DATA = d;
        return Promise.all(DATA.branches.map(function (b) {
          var files = b.files && b.files.length ? b.files : ['questions-' + b.id + '.json'];
          return Promise.all(files.map(function (f) {
            return fetch(f, { cache: 'no-cache' })
              .then(function (r) { return r.ok ? r.json() : []; })
              .catch(function () { return []; });
          })).then(function (parts) { return parts.reduce(function (a, p) { return a.concat(p); }, []); });
        }));
      })
      .then(function (sets) {
        DATA.branches.forEach(function (b, i) {
          b.lectures.forEach(function (l) { l.branch = b.id; LEC[l.n] = l; BYN[l.n] = b; });
          b.questions = (sets[i] || []).map(function (q) {
            var lec = matchLecture(b, q.lecture);
            var out = {
              branch: b.id,
              lec: lec ? lec.n : null,
              lecture: q.lecture || '',
              q: q.q || '',
              options: q.options || q.o || [],
              answer: typeof q.answer === 'number' ? q.answer : q.a,
              reason: q.reason || q.e || '',
              source: (q.source || 'generated').toLowerCase(),
              file: q.file || ''
            };
            if (!(out.q && out.options.length >= 2 && out.answer >= 0)) return null;
            out.qid = qidFor(b.id, out.lecture, out.q);
            BYQID[out.qid] = out;
            return out;
          }).filter(Boolean);
        });
        ALL = [];
        DATA.branches.forEach(function (b) { ALL = ALL.concat(b.questions); });
      });
  }


  /* mixed Arabic/English: isolate Latin runs so the line reads correctly */
  function hasArabic(x) { return /[\u0600-\u06FF]/.test(x); }
  function dirAttr(x) {
    var t = String(x == null ? '' : x);
    var ar = (t.match(/[\u0600-\u06FF]/g) || []).length;
    var la = (t.match(/[A-Za-z]/g) || []).length;
    if (!ar) return 'ltr';
    return la > ar ? 'ltr' : 'rtl';
  }

  function isolateLatin(escaped) {
    return escaped.split(/(<[^>]+>)/).map(function (seg) {
      if (/^</.test(seg)) return seg;
      return seg.split(/(&[a-zA-Z]+;|&#\d+;)/).map(function (part, k) {
        if (k % 2) return part;
        return part.replace(/[A-Za-z0-9][A-Za-z0-9 \t.,:\/\-+%()'"!?]*/g, function (m, offset, whole) {
          var trail = '';
          var t = m.replace(/[\s.,:!?]+$/, function (x) { trail = x; return ''; });
          if (!/[A-Za-z]/.test(t) || t.length < 2) return m;
          var prev = offset > 0 ? whole.charAt(offset - 1) : '';
          if (/[\u0600-\u06FF\u0640]/.test(prev)) return m;
          return '<bdi dir="ltr">' + t + '</bdi>' + trail;
        });
      }).join('');
    }).join('');
  }

  function rich(x) {
    var s = String(x == null ? '' : x).replace(/[\u00AB\u00BB\u201C\u201D\u2018\u2019"]/g, '');
    s = esc(s);
    // a parenthesised Latin group is one LTR unit, so its brackets never mirror
    s = s.replace(/\(([^()]*)\)/g, function (m, inner) {
      return (/[A-Za-z]/.test(inner) && !/[\u0600-\u06FF]/.test(inner)) ? '<bdi dir="ltr">(' + inner + ')</bdi>' : m;
    });
    s = isolateLatin(s);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>');
    if (hasArabic(s)) s = s.replace(/\s+[\u2014\u2013-]\s+/g, '\u060C ');
    return s;
  }

  /* ---------- tiny markdown renderer for the lecture notes ---------- */
  function mdToHtml(md) {
    var lines = String(md || '').replace(/\r/g, '').split('\n');
    var out = [], i = 0;
    function inline(x) { return rich(x); }
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }
      if (/^###\s+/.test(line)) { var h = line.replace(/^###\s+/, ''); out.push('<h3 dir="' + dirAttr(h) + '">' + inline(h) + '</h3>'); i++; continue; }
      if (/^\s*\|/.test(line)) {
        var rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(lines[i].trim()); i++; }
        var cells = rows.map(function (r) { return r.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); }); });
        var head = cells[0] || [];
        var body = cells.slice(1).filter(function (r) { return !/^[-: ]*$/.test(r.join('')); });
        out.push('<div class="tbl"><table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' + body.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>');
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, '')); i++; }
        out.push('<ul>' + items.map(function (t) { return '<li dir="' + dirAttr(t) + '">' + inline(t) + '</li>'; }).join('') + '</ul>');
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        var oitems = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { oitems.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++; }
        out.push('<ol>' + oitems.map(function (t) { return '<li dir="' + dirAttr(t) + '">' + inline(t) + '</li>'; }).join('') + '</ol>');
        continue;
      }
      var para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^\s*(#|\||[-*]\s|\d+[.)]\s)/.test(lines[i])) { para.push(lines[i]); i++; }
      var ptxt = para.join(' '); out.push('<p dir="' + dirAttr(ptxt) + '">' + inline(ptxt) + '</p>');
    }
    return out.join('');
  }

  /* ---------- shared bits ---------- */
  function topbar() {
    return '<div class="top"><span class="brand">Internal Medicine \u00b7 Midround</span>' +
      '<button class="tt" id="themeBtn" type="button">Dark</button></div>';
  }
  function bindTop() {
    var b = document.getElementById('themeBtn');
    if (b) { b.addEventListener('click', toggleTheme); theme(root.getAttribute('data-theme') || 'light'); }
  }
  function totalQ() { return ALL.length; }
  function lectureQ(n) { return ALL.filter(function (q) { return String(q.lec) === String(n); }); }
  function branchQ(id) { return ALL.filter(function (q) { return q.branch === id; }); }

  /* ---------- hub ---------- */
  function renderHub() {
    var docN = ALL.filter(function (q) { return q.source === 'doctor'; }).length;
    var html = topbar();
    html += '<section class="intro"><h1>Exam hub</h1>' +
      '<p class="lede">All 29 lectures with the points the doctors flagged, and every question in one place. Once the page has loaded it works offline.</p>' +
      '<div class="facts">' + DATA.branches.map(function (b) {
        return '<span><b>' + b.lectures.length + '</b> ' + esc(b.name) + '</span>';
      }).join('') + '<span><b>' + totalQ() + '</b> questions</span></div></section>';

    html += '<section class="start">' +
      '<div class="start-row">' +
      '<button class="primary" id="startMixed">Start a mixed quiz</button>' +
      '<button class="ghost" id="startRandom">Random 10</button>' +
      '<a class="ghost examlink" href="#/exam">Comprehensive exam \u00b7 30 MCQ + 5 short</a>' +
      '</div>' +
      '<div class="setting"><span class="lab">Questions</span><div class="seg" id="segSource">' +
      segBtn('all', 'All', S.source) + segBtn('doctor', 'Doctors\u2019 files only', S.source) +
      '</div></div>' +
      '<div class="setting"><span class="lab">Length</span><div class="seg" id="segCount">' +
      segBtn('10', '10', S.count) + segBtn('20', '20', S.count) + segBtn('all', 'All', S.count) +
      '</div></div>' +
      '<div class="legend"><span><i class="dot doc"></i>from the doctors\u2019 files</span><span><i class="dot gen"></i>generated</span>' + (docN ? '<span>' + docN + ' doctor questions</span>' : '') + '</div>' +
      '</section>';

    html += '<section class="start acct"><div class="acct-line" id="acctLine">Checking your account\u2026</div>' +
      '<div class="start-row">' +
      '<a class="primary" href="#/today">Today\u2019s questions</a>' +
      '<a class="ghost" href="#/progress">Progress</a>' +
      '<a class="ghost" href="#/account">Account</a>' +
      '</div></section>';

    html += '<div class="search"><input id="find" type="search" placeholder="Find a lecture" autocomplete="off" enterkeyhint="search"></div>';

    DATA.branches.forEach(function (b) {
      html += '<section class="branch" data-branch="' + b.id + '">' +
        '<div class="branch-head"><span class="code ' + b.id + '">' + esc(b.code) + '</span>' +
        '<h2>' + esc(b.name) + '</h2><span class="meta">' + b.lectures.length + ' lectures \u00b7 ' + b.questions.length + ' Q</span>' +
        '<a class="mini" href="#/quiz/branch/' + b.id + '">Quiz branch</a></div><ol class="lectures">';
      b.lectures.forEach(function (l) {
        var n = lectureQ(l.n).length;
        html += '<li data-row><a href="#/l/' + l.n + '"><span class="n">' + l.n + '</span>' +
          '<span class="lt">' + esc(l.title) + '</span>' +
          '<span class="lm">' + (n ? '<span class="q">' + n + '</span> Q' : '<span class="soon">soon</span>') + '</span>' +
          '<span class="chev">\u203a</span></a></li>';
      });
      html += '</ol></section>';
    });
    html += '<footer class="foot"><span>Answers are checked against the lecture packs.</span><span>' + (DATA.updated ? 'Updated ' + esc(DATA.updated) : '') + '</span></footer>';

    app.innerHTML = html;
    bindTop();
    fillAccountLine();

    document.getElementById('startMixed').addEventListener('click', function () { go('#/quiz/all/all'); });
    document.getElementById('startRandom').addEventListener('click', function () { S.count = '10'; store(CKEY, '10'); go('#/quiz/all/all'); });
    segBind('segSource', function (v) { S.source = v; store(SKEY, v); });
    segBind('segCount', function (v) { S.count = v; store(CKEY, v); });

    var find = document.getElementById('find');
    find.addEventListener('input', function () {
      var t = norm(find.value);
      Array.prototype.forEach.call(app.querySelectorAll('.branch'), function (sec) {
        var any = false;
        Array.prototype.forEach.call(sec.querySelectorAll('[data-row]'), function (row) {
          var hit = !t || norm(row.textContent).indexOf(t) >= 0;
          row.style.display = hit ? '' : 'none';
          if (hit) any = true;
        });
        sec.style.display = any ? '' : 'none';
      });
    });
  }

  function segBtn(v, label, cur) {
    return '<button type="button" data-v="' + v + '" aria-pressed="' + (String(cur) === String(v)) + '">' + label + '</button>';
  }
  function segBind(id, cb) {
    var box = document.getElementById(id);
    if (!box) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      cb(b.getAttribute('data-v'));
    });
  }

  /* ---------- branch ---------- */
  function renderBranch(id) {
    var b = DATA.branches.filter(function (x) { return x.id === id; })[0];
    if (!b) return renderHub();
    var html = topbar() + '<a class="back" href="#/">\u2190 All branches</a>' +
      '<div class="crumb">' + esc(b.code) + '</div><h1 class="lecture-h">' + esc(b.name) + '</h1>' +
      '<div class="actions"><a class="primary" href="#/quiz/branch/' + b.id + '">Quiz this branch</a>' +
      '<a class="ghost" href="#/quiz/all/all">Mixed with the others</a></div><section class="branch"><ol class="lectures">';
    b.lectures.forEach(function (l) {
      var n = lectureQ(l.n).length;
      html += '<li><a href="#/l/' + l.n + '"><span class="n">' + l.n + '</span><span class="lt">' + esc(l.title) + '</span>' +
        '<span class="lm">' + (n ? '<span class="q">' + n + '</span> Q' : '<span class="soon">soon</span>') + '</span><span class="chev">\u203a</span></a></li>';
    });
    html += '</ol></section>';
    app.innerHTML = html; bindTop();
  }

  /* ---------- lecture ---------- */
  function renderLecture(n) {
    var l = LEC[n];
    if (!l) return renderHub();
    var b = BYN[n];
    var qs = lectureQ(l.n);
    var idx = b.lectures.indexOf(l);
    var prev = b.lectures[idx - 1], next = b.lectures[idx + 1];

    var html = topbar() + '<a class="back" href="#/b/' + b.id + '">\u2190 ' + esc(b.name) + '</a>' +
      '<div class="crumb">' + esc(b.code) + ' \u00b7 lecture ' + l.n + '</div>' +
      '<h1 class="lecture-h">' + esc(l.title) + '</h1>' +
      '<div class="actions">' +
      (qs.length ? '<a class="primary" href="#/quiz/lecture/' + l.n + '">Quiz this lecture \u00b7 ' + qs.length + ' Q</a>' : '') +
      '<a class="ghost" href="#/quiz/branch/' + b.id + '">Mixed from ' + esc(b.name) + '</a></div>';

    if (l.hot && l.hot.length) {
      html += '<section class="block"><h2>Hot points</h2><ul class="hot">' +
        l.hot.map(function (h) { return '<li dir="' + dirAttr(h) + '">' + rich(h) + '</li>'; }).join('') + '</ul></section>';
    }
    if (l.pdf) {
      html += '<section class="block"><a class="pdflink" href="' + esc(l.pdf) + '" target="_blank" rel="noopener">Open the lecture PDF</a></section>';
    } else if (!(l.hot && l.hot.length)) {
      html += '<section class="block"><div class="pending">Notes for this lecture are in the doctors\u2019 files. The quiz is ready.</div></section>';
    }

    html += '<section class="block"><button class="ghost" id="lecDone" type="button">' +
      (DONE[l.n] ? '\u2713 Marked as done \u00b7 tap to undo' : 'Mark this lecture as done') + '</button>' +
      '<p class="hint">Lectures you mark done feed \u201cToday\u2019s questions\u201d.</p></section>';

    html += '<nav class="pager">' +
      (prev ? '<a href="#/l/' + prev.n + '">\u2190 Previous<b>' + esc(prev.title) + '</b></a>' : '<span></span>') +
      (next ? '<a href="#/l/' + next.n + '" style="text-align:right">Next \u2192<b>' + esc(next.title) + '</b></a>' : '<span></span>') +
      '</nav>';
    app.innerHTML = html; bindTop();

    var ld = document.getElementById('lecDone');
    if (ld) ld.addEventListener('click', function () {
      if (!window.EH || !window.EH.signedIn()) { go('#/account'); return; }
      var was = !!DONE[l.n];
      if (was) { delete DONE[l.n]; } else { DONE[l.n] = 1; }
      ld.textContent = was ? 'Mark this lecture as done' : '\u2713 Marked as done \u00b7 tap to undo';
      window.EH.setLectureDone(l.n, !was).catch(function () {});
    });
  }
  function block(x) {
    if (typeof x === 'string') return '<p>' + esc(x) + '</p>';
    if (x.h) return '<h3>' + esc(x.h) + '</h3>';
    if (x.list) return '<ul>' + x.list.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
    return '';
  }

  /* ---------- quiz ---------- */
  function labelFor(mode, id) {
    if (mode === 'lecture') { var l = LEC[id]; return l ? 'Lecture ' + l.n + ' \u00b7 ' + l.title : 'Lecture'; }
    if (mode === 'branch') { var b = DATA.branches.filter(function (x) { return x.id === id; })[0]; return b ? b.name : 'Branch'; }
    return 'All branches';
  }
  function buildPool(mode, id, onlyWrong) {
    var pool;
    if (mode === 'lecture') pool = lectureQ(id).slice();
    else if (mode === 'branch') pool = branchQ(id).slice();
    else pool = ALL.slice();
    if (onlyWrong) pool = onlyWrong.slice();
    else {
      if (S.source === 'doctor') pool = pool.filter(function (q) { return q.source === 'doctor'; });
      shuffle(pool);
      if (S.count !== 'all') pool = pool.slice(0, parseInt(S.count, 10) || 10);
    }
    return pool;
  }
  function startQuiz(mode, id, onlyWrong) {
    var pool = buildPool(mode, id, onlyWrong);
    if (!pool.length) {
      app.innerHTML = topbar() + '<a class="back" href="#/">\u2190 Home</a><h1 class="lecture-h">' + esc(labelFor(mode, id)) + '</h1>' +
        '<div class="pending">No questions in this set yet' + (S.source === 'doctor' ? ' with the doctors\u2019-files filter' : '') + '. The packs are still being written.</div>';
      bindTop();
      return;
    }
    Q = { mode: mode, id: id, pool: pool, i: 0, answers: new Array(pool.length).fill(null), label: labelFor(mode, id) };
    renderQuestion();
  }
  function score() { return Q.answers.filter(function (a, k) { return a === Q.pool[k].answer; }).length; }

  function renderQuestion() {
    var q = Q.pool[Q.i], answered = Q.answers[Q.i] !== null;
    var html = '<div class="qbar"><button class="icon" id="quit" aria-label="Leave the quiz">\u2715</button>' +
      '<div class="qbar-mid"><div class="qbar-label">' + esc(Q.label) + '</div>' +
      '<div class="qbar-sub">Question ' + (Q.i + 1) + ' of ' + Q.pool.length + '</div></div>' +
      '<div class="qbar-score"><b>' + score() + '</b><span>correct</span></div></div>' +
      '<div class="progress"><i style="width:' + (Q.i / Q.pool.length * 100) + '%"></i></div>' +
      '<article class="qcard"><div class="qhead"><span class="qnum">Q' + (Q.i + 1) + '</span>' + dot(q) + '</div>' +
      '<p class="stem">' + esc(q.q) + '</p><div class="opts" id="opts">' +
      q.options.map(function (o, k) {
        return '<button class="opt" type="button" data-k="' + k + '"><span class="k">' + LET[k] + '</span><span class="t">' + esc(o) + '</span></button>';
      }).join('') + '</div><div class="exp" id="exp" hidden></div>' +
      '<button class="primary next" id="next" hidden>' + (Q.i + 1 < Q.pool.length ? 'Next question' : 'See result') + '</button></article>';

    app.innerHTML = html;
    document.getElementById('quit').addEventListener('click', function () { go('#/'); });
    Array.prototype.forEach.call(document.querySelectorAll('#opts .opt'), function (btn) {
      btn.addEventListener('click', function () { pick(parseInt(btn.getAttribute('data-k'), 10)); });
    });
    document.getElementById('next').addEventListener('click', function () {
      if (Q.i + 1 < Q.pool.length) { Q.i++; renderQuestion(); window.scrollTo(0, 0); }
      else renderResult();
    });
    if (answered) reveal(q, Q.answers[Q.i], true);
  }

  function pick(k) {
    var q = Q.pool[Q.i];
    if (Q.answers[Q.i] !== null) return;
    Q.answers[Q.i] = k;
    recordAnswer(q, k);
    reveal(q, k, false);
    var sc = document.querySelector('.qbar-score b'); if (sc) sc.textContent = score();
  }

  function recordAnswer(q, picked) {
    try {
      if (!window.EH || !q || !q.qid) return;
      window.EH.recordAttempt({
        qid: q.qid, lecture: q.lec, branch: q.branch,
        correct: picked === q.answer,
        mode: Q.mode === 'exam' ? 'exam' : (Q.mode === 'today' ? 'today' : 'quiz')
      });
    } catch (e) {}
  }

  function reveal(q, picked, replay) {
    Array.prototype.forEach.call(document.querySelectorAll('#opts .opt'), function (b) {
      var k = parseInt(b.getAttribute('data-k'), 10);
      b.disabled = true;
      if (k === q.answer) b.classList.add('ok');
      else if (k === picked) b.classList.add('bad');
    });
    var ok = picked === q.answer;
    var exp = document.getElementById('exp');
    exp.hidden = false;
    exp.innerHTML = '<b>' + (ok ? 'Correct' : 'Answer: ' + LET[q.answer]) + '</b>' + esc(q.reason) +
      (q.file ? '<div class="src">Source file: ' + esc(q.file) + '</div>' : '');
    document.getElementById('next').hidden = false;
    if (replay) document.getElementById('next').hidden = false;
  }

  function renderResult() {
    var total = Q.pool.length, right = score(), pct = Math.round(right * 100 / total);
    var missed = [];
    Q.pool.forEach(function (q, k) { if (Q.answers[k] !== q.answer) missed.push(k + 1); });
    var html = topbar() + '<div class="result"><div class="pct">' + pct + '%</div>' +
      '<p class="rline">' + right + ' of ' + total + ' correct</p>' +
      '<p class="rline" id="examSaved" hidden></p>' +
      '<div class="rbtns"><button class="primary" id="review">Review answers</button>' +
      '<button class="ghost" id="retry">Retry</button>' +
      (missed.length ? '<button class="ghost" id="retryWrong">Retry the ' + missed.length + ' missed</button>' : '') +
      '<a class="ghost" href="#/">Home</a></div>';
    if (missed.length) {
      html += '<div class="missed"><h2>Missed</h2><ol>' + missed.map(function (n) {
        var t = Q.pool[n - 1].q;
        return '<li><b>Q' + n + '</b> ' + esc(t.length > 120 ? t.slice(0, 120) + '\u2026' : t) + '</li>';
      }).join('') + '</ol></div>';
    }
    if (Q.mode === 'exam') html += examShortHtml();
    html += '</div>';
    app.innerHTML = html; bindTop();
    if (Q.mode === 'exam') bindShort();
    if (Q.mode === 'exam') saveExamResult(total, right);
    document.getElementById('review').addEventListener('click', function () { go('#/review'); });
    document.getElementById('retry').addEventListener('click', function () { if (Q.mode === 'exam') return startExam(); startQuiz(Q.mode, Q.id); });
    var rw = document.getElementById('retryWrong');
    if (rw) rw.addEventListener('click', function () {
      var wrong = Q.pool.filter(function (q, k) { return Q.answers[k] !== q.answer; });
      Q = { mode: Q.mode, id: Q.id, pool: shuffle(wrong), i: 0, answers: new Array(wrong.length).fill(null), label: Q.label };
      renderQuestion();
    });
  }

  /* ---------- review ---------- */
  function renderReview() {
    if (!Q) return go('#/');
    var html = topbar() + '<a class="back" href="#/">\u2190 Home</a><h1 class="lecture-h">Review</h1>' +
      '<p class="rline" style="margin:0 0 10px">' + esc(Q.label) + ' \u00b7 ' + score() + ' of ' + Q.pool.length + ' correct</p>' +
      '<div class="legend" style="margin:0 0 18px"><span><i class="dot doc"></i>from the doctors\u2019 files</span><span><i class="dot gen"></i>generated</span></div>';
    Q.pool.forEach(function (q, k) {
      var a = Q.answers[k], ok = a === q.answer;
      html += '<div class="rev"><div class="rev-head"><span class="qnum">Q' + (k + 1) + '</span>' + dot(q) + '</div>' +
        '<p class="stem">' + esc(q.q) + '</p>' +
        '<div class="ans ' + (ok ? 'right' : 'wrong') + '">Your answer: <span>' + (a == null ? '\u2014' : LET[a] + '. ' + esc(q.options[a])) + '</span></div>' +
        (ok ? '' : '<div class="ans right">Correct: <span>' + LET[q.answer] + '. ' + esc(q.options[q.answer]) + '</span></div>') +
        '<div class="why">' + esc(q.reason) + '</div>' +
        (q.file ? '<div class="src">Source file: ' + esc(q.file) + '</div>' : '') + '</div>';
    });
    app.innerHTML = html; bindTop();
  }


  /* ---------- account ---------- */
  function saveExamResult(total, right) {
    var note = document.getElementById('examSaved');
    if (!window.EH || !window.EH.configured) return;
    if (!window.EH.signedIn()) {
      if (note) { note.hidden = false; note.innerHTML = '<a href="#/account">Sign in</a> to keep this result.'; }
      return;
    }
    window.EH.saveExam({ kind: 'exam', label: 'Comprehensive exam', total: total, correct: right }).then(function (r) {
      if (!note) return;
      note.hidden = false;
      note.textContent = r && r.saved ? 'Saved to your account.' : 'Could not save this result.';
    });
  }

  function fillAccountLine() {
    var el = document.getElementById('acctLine');
    if (!el) return;
    if (!window.EH || !window.EH.configured) { el.textContent = 'Accounts need a connection. Everything else works offline as before.'; return; }
    window.EH.ready().then(function (u) {
      if (!el.parentNode) return;
      if (!u) { el.innerHTML = '<b>Sign in</b> to save what you answer and get a daily set of questions.'; return; }
      el.innerHTML = 'Signed in as <b>' + esc(u.email || '') + '</b>';
      return window.EH.loadProgress().then(function (p) {
        if (!el.parentNode) return;
        var due = 0, now = Date.now();
        Object.keys(p.srs || {}).forEach(function (k) { var s = p.srs[k]; if (s && s.due && new Date(s.due).getTime() <= now) due++; });
        el.innerHTML = 'Signed in as <b>' + esc(u.email || '') + '</b> \u00b7 ' + due + ' to review \u00b7 ' + (p.lectures || []).length + ' lectures done';
      });
    }).catch(function () {});
  }

  function authMsg(id, text, kind) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'msg' + (kind ? ' ' + kind : '');
  }
  function friendlyAuthError(e) {
    var m = (e && e.message) || 'Something went wrong.';
    if (/Invalid login credentials/i.test(m)) return 'Wrong email or password.';
    if (/already registered|already been registered/i.test(m)) return 'That email already has an account. Sign in instead.';
    if (/Password should be at least/i.test(m)) return 'The password is too short (at least 6 characters).';
    if (/valid email/i.test(m)) return 'That does not look like an email address.';
    if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
    return m;
  }

  function renderAccount() {
    var head = topbar() + '<a class="back" href="#/">\u2190 Home</a><h1 class="lecture-h">Account</h1>';
    app.innerHTML = head + '<div class="pending">Checking\u2026</div>';
    bindTop();
    if (!window.EH || !window.EH.configured) {
      app.innerHTML = head + '<div class="pending">Accounts need a connection. The quizzes work without one.</div>';
      bindTop();
      return;
    }
    window.EH.ready().then(function (u) {
      if (u) {
        app.innerHTML = head +
          '<section class="block"><p>Signed in as <b>' + esc(u.email || '') + '</b></p>' +
          '<p class="hint">Every answer you give on this device is saved to this account, and the questions you get wrong come back at 1 day, 3 days, then a week.</p>' +
          '<div class="actions"><a class="primary" href="#/today">Today\u2019s questions</a><a class="ghost" href="#/progress">Progress</a></div>' +
          '<button class="ghost" id="signOut" type="button">Sign out</button></section>';
        bindTop();
        document.getElementById('signOut').addEventListener('click', function () {
          window.EH.signOut().then(function () { go('#/account'); });
        });
        return;
      }
      app.innerHTML = head +
        '<form class="block" id="formIn" autocomplete="on"><h2>Sign in</h2>' +
        '<label class="fld">Email<input id="inEmail" name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>' +
        '<label class="fld">Password<input id="inPass" name="password" type="password" autocomplete="current-password" required></label>' +
        '<div class="actions"><button class="primary" id="btnIn" type="submit">Sign in</button></div>' +
        '<p class="msg" id="msg1"></p>' +
        '<p class="hint"><a href="#/reset" id="forgot">Forgot your password?</a></p></form>' +
        '<form class="block" id="formUp" autocomplete="on"><h2>Create your account</h2>' +
        '<p class="hint">Pick your own email and password. Nothing is sent to anyone.</p>' +
        '<label class="fld">Email<input id="upEmail" name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>' +
        '<label class="fld">Password (6 characters or more)<input id="upPass" name="new-password" type="password" autocomplete="new-password" minlength="6" required></label>' +
        '<div class="actions"><button class="primary" id="btnUp" type="submit">Create account</button></div>' +
        '<p class="msg" id="msg2"></p></form>';
      bindTop();

      document.getElementById('formIn').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var email = (document.getElementById('inEmail').value || '').trim();
        var pass = document.getElementById('inPass').value || '';
        if (!email || !pass) { authMsg('msg1', 'Type your email and password.', 'bad'); return; }
        authMsg('msg1', 'Signing in\u2026');
        window.EH.signIn(email, pass).then(function () { go('#/'); }).catch(function (e) {
          authMsg('msg1', friendlyAuthError(e), 'bad');
        });
      });
      document.getElementById('formUp').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var email = (document.getElementById('upEmail').value || '').trim();
        var pass = document.getElementById('upPass').value || '';
        if (!email || !pass) { authMsg('msg2', 'Type an email and a password.', 'bad'); return; }
        if (pass.length < 6) { authMsg('msg2', 'Use at least 6 characters.', 'bad'); return; }
        authMsg('msg2', 'Creating\u2026');
        window.EH.signUp(email, pass).then(function (r) {
          if (r && r.session) { go('#/'); return; }
          authMsg('msg2', 'Account created. Check your email to confirm it, then sign in.', 'ok');
        }).catch(function (e) { authMsg('msg2', friendlyAuthError(e), 'bad'); });
      });
      var f = document.getElementById('forgot');
      if (f) f.addEventListener('click', function (ev) {
        ev.preventDefault();
        var email = (document.getElementById('inEmail').value || '').trim();
        if (!email) { authMsg('msg1', 'Type your email first, then tap the link.', 'bad'); return; }
        window.EH.resetPassword(email).then(function () { authMsg('msg1', 'Sent. Open the link in your email to set a new password.', 'ok'); })
          .catch(function (e) { authMsg('msg1', friendlyAuthError(e), 'bad'); });
      });
    }).catch(function () {
      app.innerHTML = head + '<div class="pending">Could not reach the account service.</div>';
      bindTop();
    });
  }

  /* ---------- today ---------- */
  function buildToday(p) {
    var now = Date.now(), due = [], seen = {};
    Object.keys(p.srs || {}).forEach(function (qid) {
      var s = p.srs[qid];
      if (!s || !s.due || new Date(s.due).getTime() > now) return;
      var q = BYQID[qid];
      if (q) { due.push(q); seen[qid] = 1; }
    });
    due.sort(function (a, b) { return new Date(p.srs[a.qid].due) - new Date(p.srs[b.qid].due); });
    due = due.slice(0, 12);

    var learned = (p.lectures && p.lectures.length) ? p.lectures : null;
    var fresh = ALL.filter(function (q) {
      if (seen[q.qid]) return false;
      return learned ? learned.indexOf(q.lec) >= 0 : true;
    });
    shuffle(fresh);

    var out = due.slice();
    for (var i = 0; i < fresh.length && out.length < 20; i++) out.push(fresh[i]);
    if (out.length < 20) {
      var extra = ALL.filter(function (q) { return !seen[q.qid] && out.indexOf(q) < 0; });
      shuffle(extra);
      for (var j = 0; j < extra.length && out.length < 20; j++) out.push(extra[j]);
    }
    return out;
  }

  function renderToday() {
    var head = topbar() + '<a class="back" href="#/">\u2190 Home</a><h1 class="lecture-h">Today\u2019s questions</h1>';
    app.innerHTML = head + '<div class="pending" id="todayMsg">Building today\u2019s set\u2026</div>';
    bindTop();
    if (!window.EH || !window.EH.configured) {
      document.getElementById('todayMsg').textContent = 'This needs a connection. The quizzes below work offline.';
      return;
    }
    window.EH.loadProgress().then(function (p) {
      if (!p.signed) {
        app.innerHTML = head + '<div class="pending">Sign in to get your daily set. <a href="#/account">Sign in or create an account</a></div>';
        bindTop();
        return;
      }
      DONE = {};
      (p.lectures || []).forEach(function (n) { DONE[n] = 1; });
      var pool = buildToday(p);
      if (!pool.length) {
        app.innerHTML = head + '<div class="pending">Nothing to show yet. Answer a few questions first and they will come back here.</div>';
        bindTop();
        return;
      }
      var dueCount = 0, now = Date.now();
      Object.keys(p.srs || {}).forEach(function (k) { var s = p.srs[k]; if (s && s.due && new Date(s.due).getTime() <= now) dueCount++; });
      Q = {
        mode: 'today', id: 'today', pool: pool, i: 0,
        answers: new Array(pool.length).fill(null),
        label: 'Today\u2019s questions'
      };
      renderQuestion();
    }).catch(function () {
      var m = document.getElementById('todayMsg');
      if (m) m.textContent = 'Could not load your questions. Check the connection and try again.';
    });
  }

  /* ---------- progress ---------- */
  function stat(v, label) { return '<div class="stat"><b>' + esc(v) + '</b><span>' + esc(label) + '</span></div>'; }
  function branchName(id) { var b = DATA.branches.filter(function (x) { return x.id === id; })[0]; return b ? b.name : id; }
  function fmtWhen(s) {
    try {
      var d = new Date(s);
      if (!s || isNaN(d.getTime())) return '';
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' \u00b7 ' +
        d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function renderProgress() {
    var head = topbar() + '<a class="back" href="#/">\u2190 Home</a><h1 class="lecture-h">Progress</h1>';
    app.innerHTML = head + '<div class="pending" id="pMsg">Loading\u2026</div>';
    bindTop();
    if (!window.EH || !window.EH.configured) {
      document.getElementById('pMsg').textContent = 'Progress needs a connection.';
      return;
    }
    window.EH.ready().then(function (u) {
      if (!u) {
        app.innerHTML = head + '<div class="pending">Sign in to see your progress. <a href="#/account">Sign in</a></div>';
        bindTop();
        return;
      }
      return Promise.all([window.EH.loadProgress(), window.EH.attemptRows(2000), window.EH.examHistory(20)]).then(function (r) {
        var p = r[0], rows = r[1] || [], exams = r[2] || [];
        var now = Date.now(), due = 0;
        Object.keys(p.srs || {}).forEach(function (k) { var s = p.srs[k]; if (s && s.due && new Date(s.due).getTime() <= now) due++; });
        var right = rows.filter(function (x) { return x.correct; }).length;
        var acc = rows.length ? Math.round(right * 100 / rows.length) : 0;

        var html = '<div class="stats">' +
          stat(rows.length, 'answers saved') +
          stat(acc + '%', 'correct overall') +
          stat(due, 'due for review') +
          stat((p.lectures || []).length, 'lectures done') +
          stat(exams.length, 'exams taken') + '</div>';

        var byBranch = {};
        rows.forEach(function (x) {
          if (!x.branch) return;
          var b = byBranch[x.branch] = byBranch[x.branch] || { n: 0, ok: 0 };
          b.n++; if (x.correct) b.ok++;
        });
        var keys = Object.keys(byBranch);
        if (keys.length) {
          html += '<section class="block"><h2>By branch</h2><div class="bars">' + keys.map(function (k) {
            var b = byBranch[k], pc = Math.round(b.ok * 100 / b.n);
            return '<div class="bar"><span class="lab">' + esc(branchName(k)) + '</span>' +
              '<span class="track"><i class="fill" style="width:' + pc + '%"></i></span>' +
              '<span class="num">' + pc + '%</span></div>';
          }).join('') + '</div></section>';
        }

        html += '<section class="block"><h2>Exams</h2>' + (exams.length
          ? '<ul class="hist">' + exams.map(function (e) {
              return '<li><span class="p">' + (e.pct || 0) + '%</span><span>' + esc((e.correct || 0) + ' / ' + (e.total || 0)) + '</span>' +
                '<span class="d">' + esc(fmtWhen(e.taken_at)) + '</span></li>';
            }).join('') + '</ul>'
          : '<div class="pending">No exams saved yet. <a href="#/exam">Take the comprehensive exam</a>.</div>') + '</section>';

        html += '<div class="actions"><a class="primary" href="#/today">Today\u2019s questions</a><a class="ghost" href="#/exam">New exam</a></div>';
        app.innerHTML = head + html;
        bindTop();
      });
    }).catch(function () {
      var m = document.getElementById('pMsg');
      if (m) m.textContent = 'Could not load your progress.';
    });
  }

  /* ---------- routing ---------- */

  /* ---------- comprehensive exam ---------- */
  function examMcqCount() { return Math.min(30, ALL.length); }
  function startExam() {
    var pool = shuffle(ALL.slice()).slice(0, examMcqCount());
    if (!pool.length) { app.innerHTML = topbar() + '<a class="back" href="#/">\u2190 Home</a><div class="pending">The question bank is still loading.</div>'; bindTop(); return; }
    Q = { mode: 'exam', id: 'all', pool: pool, i: 0, answers: new Array(pool.length).fill(null), label: 'Comprehensive exam' };
    renderQuestion();
  }
  function examShortHtml() {
    if (!SHORT || !SHORT.length) return '';
    var h = '<section class="block short"><h2>Short answer \u00b7 ' + SHORT.length + ' questions</h2>' +
      '<p class="hint">Answer each one in your own words first, then open the key points.</p>';
    SHORT.forEach(function (s, k) {
      h += '<div class="sq"><p class="sq-q" dir="' + dirAttr(s.q) + '"><b>' + (k + 1) + '.</b> ' + esc(s.q) + '</p>' +
        '<button class="ghost toggle" data-k="' + k + '">Show key points</button>' +
        '<ul class="keys" id="keys' + k + '" hidden>' + (s.points || []).map(function (pt) { return '<li dir="' + dirAttr(pt) + '">' + rich(pt) + '</li>'; }).join('') + '</ul></div>';
    });
    return h + '</section>';
  }
  function bindShort() {
    Array.prototype.forEach.call(document.querySelectorAll('.toggle'), function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.getAttribute('data-k'), ul = document.getElementById('keys' + k);
        if (!ul) return;
        ul.hidden = !ul.hidden;
        btn.textContent = ul.hidden ? 'Show key points' : 'Hide key points';
      });
    });
  }

  function go(h) { if (location.hash === h) route(); else location.hash = h; }
  function route() {
    if (!DATA) return;
    var parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    window.scrollTo(0, 0);
    if (parts[0] === 'l') return renderLecture(parts[1]);
    if (parts[0] === 'b') return renderBranch(parts[1]);
    if (parts[0] === 'quiz') return startQuiz(parts[1] || 'all', parts[2] || 'all');
    if (parts[0] === 'review') return renderReview();
    if (parts[0] === 'exam') return startExam();
    if (parts[0] === 'today') return renderToday();
    if (parts[0] === 'account') return renderAccount();
    if (parts[0] === 'progress') return renderProgress();
    return renderHub();
  }

  /* ---------- boot ---------- */
  app.innerHTML = '<div class="empty">Loading the question bank\u2026</div>';
  load().then(function () {
    window.addEventListener('hashchange', route);
    route();
    if (window.EH && window.EH.configured) {
      window.EH.ready().then(function (u) {
        if (!u) return;
        return window.EH.loadProgress().then(function (p) {
          DONE = {};
          (p.lectures || []).forEach(function (n) { DONE[n] = 1; });
          fillAccountLine();
        });
      }).catch(function () {});
    }
  }).catch(function () {
    app.innerHTML = topbar() + '<div class="pending">Could not load the study data. Check the connection and reload.</div>';
    bindTop();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
