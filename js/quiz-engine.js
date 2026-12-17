/*
 * 全模块刷题引擎：300 题专项刷题（支持每次抽 15/20 题小测、只刷未做题）/
 * 模块限时测验 / 100 题全真综合模考（90 分钟，优先未做题）/
 * 跨模块错题重刷 / 收藏夹练习 / 分模块成绩报告 / 4 段式解析联动考点图解
 * 挂载在 window.AI_PREP.quizEngine
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};
  var doc = global.document;
  var storage = AI_PREP.storage;

  var rootEl = null;
  var session = null;
  var ticker = null;

  var landing = {
    moduleId: 'all',
    typeFilter: 'all',
    unansweredOnly: false,
    sampleSize: 'all'
  };

  /* ==================== 通用工具 ==================== */

  function getRegistry() {
    return AI_PREP.registry || {
      banks: [],
      allQuestions: [],
      questionById: {},
      getBank: function () { return null; },
      getQuestion: function (qid) { return AI_PREP.questionById ? AI_PREP.questionById[qid] : null; }
    };
  }

  function getAllQuestions() {
    var reg = getRegistry();
    if (reg.allQuestions && reg.allQuestions.length) return reg.allQuestions;
    return Array.isArray(AI_PREP.allQuestions) ? AI_PREP.allQuestions : [];
  }

  function getQuestionVisual(q) {
    var reg = getRegistry();
    if (reg && typeof reg.getVisualForQuestion === 'function') {
      try { return reg.getVisualForQuestion(q); } catch (e) { return null; }
    }
    return null;
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function normalizeKeys(keys) {
    var arr = Array.isArray(keys) ? keys : [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var k = String(arr[i] || '').trim().toUpperCase();
      if (k && out.indexOf(k) === -1) out.push(k);
    }
    out.sort();
    return out;
  }

  function sameKeys(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function evaluate(q, selectedKeys) {
    var keys = normalizeKeys(selectedKeys);
    var answer = normalizeKeys(q.answer || []);
    var answered = keys.length > 0;
    return { selected: keys, answered: answered, correct: answered && sameKeys(keys, answer) };
  }

  function moduleLabel(moduleId) {
    if (storage && typeof storage.moduleLabel === 'function') return storage.moduleLabel(moduleId);
    if (moduleId === 'm1') return '模块一';
    if (moduleId === 'm2') return '模块二';
    if (moduleId === 'm3') return '模块三';
    if (moduleId === 'm4') return '模块四';
    if (moduleId === 'm5') return '模块五';
    return String(moduleId || '');
  }

  function shortId(q) {
    var m = /q(\d+)$/i.exec((q && q.id) || '');
    var num = m ? ('Q' + (m[1].length < 2 ? '0' + m[1] : m[1])) : String((q && q.id) || '');
    if (q && q.moduleId) {
      return 'M' + String(q.moduleId).replace(/^m/i, '') + '-' + num;
    }
    return num;
  }

  function paletteLabel(q) {
    var m = /q(\d+)$/i.exec((q && q.id) || '');
    var num = m ? parseInt(m[1], 10) : 0;
    if (q && q.moduleId) return String(q.moduleId).replace(/^m/i, '') + '·' + (num < 10 ? '0' + num : num);
    return 'Q' + num;
  }

  function typeLabel(type) {
    if (type === 'single') return '单选';
    if (type === 'multi') return '多选';
    if (type === 'judge') return '判断';
    if (type === 'calc') return '计算';
    return String(type || '');
  }

  function typeHint(q) {
    if (q.type === 'multi') return '多选题：少选、多选、错选均不得分，请选出所有正确选项。';
    if (q.type === 'judge') return '判断题：请判断上述表述正确或错误。';
    if (q.type === 'calc') return '计算题：以单选形式作答，建议写出公式分步计算。';
    return '单选题：请选出最符合题意的一项。';
  }

  function difficultyStars(d) {
    var n = Math.max(1, Math.min(3, Number(d) || 1));
    var out = '';
    for (var i = 0; i < 3; i++) out += i < n ? '★' : '☆';
    return out;
  }

  function keysText(keys) {
    if (!keys || !keys.length) return '未作答';
    return keys.join('、');
  }

  function notify(message, type) {
    if (AI_PREP.app && typeof AI_PREP.app.toast === 'function') {
      AI_PREP.app.toast(message, type || 'info');
    }
  }

  function scrollTop() {
    try { global.scrollTo(0, 0); } catch (e) { /* ignore */ }
  }

  function navigateTo(route) {
    try {
      if (global.location.hash !== '#' + route) {
        global.location.hash = '#' + route;
      }
    } catch (e) { /* ignore */ }
  }

  function readHashQuery() {
    var out = {};
    try {
      var hash = String(global.location && global.location.hash || '');
      var idx = hash.indexOf('?');
      if (idx === -1) return out;
      var parts = hash.slice(idx + 1).split('&');
      for (var i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        var kv = parts[i].split('=');
        out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
      }
    } catch (e) { /* ignore */ }
    return out;
  }

  /* ==================== 题库筛选 ==================== */

  function baseQuestionsOf(moduleId) {
    var reg = getRegistry();
    if (!moduleId || moduleId === 'all') return getAllQuestions();
    var bank = reg.getBank(moduleId);
    return bank ? bank.questions.slice() : [];
  }

  function resolveQuestions(moduleId, filters) {
    var f = filters || {};
    var qs = baseQuestionsOf(moduleId);
    var type = f.typeFilter || f.type || 'all';
    if (type !== 'all') {
      qs = qs.filter(function (q) { return q.type === type; });
    }
    if (f.unansweredOnly) {
      var st = storage.getState();
      qs = qs.filter(function (q) {
        var a = st.answers[q.id];
        return !(a && a.attempts > 0);
      });
    }
    return qs;
  }

  function countTypes(questions) {
    var counts = { all: questions.length, single: 0, multi: 0, judge: 0, calc: 0 };
    for (var i = 0; i < questions.length; i++) {
      var t = questions[i].type;
      if (typeof counts[t] === 'number') counts[t] += 1;
    }
    return counts;
  }

  function scopeTitle(moduleId, filters, count, modeText) {
    var reg = getRegistry();
    var base;
    if (!moduleId || moduleId === 'all') {
      base = '全部题库（' + count + ' 题）';
    } else {
      var bank = reg.getBank(moduleId);
      base = moduleLabel(moduleId) + ' · ' + (bank ? bank.shortTitle : '') + '（' + count + ' 题）';
    }
    var extras = [];
    var type = filters && (filters.typeFilter || filters.type);
    if (type && type !== 'all') extras.push(typeLabel(type));
    if (filters && filters.unansweredOnly) extras.push('只刷未做题');
    return base + (extras.length ? ' [' + extras.join(' · ') + ']' : '') + ' · ' + modeText;
  }

  /* ==================== 会话管理 ==================== */

  function createSession(mode, questions, options) {
    var opts = options || {};
    var now = Date.now();
    var qs = questions.slice();
    var startIndex = typeof opts.startIndex === 'number' ? opts.startIndex : 0;
    startIndex = qs.length ? Math.max(0, Math.min(qs.length - 1, startIndex)) : 0;
    var durationSec = Number(opts.mockDurationSec) || 900;
    return {
      mode: mode,
      origin: opts.origin || mode,
      title: opts.title || '',
      questions: qs,
      baseQids: qs.map(function (q) { return q.id; }),
      index: startIndex,
      working: {},
      answers: {},
      result: null,
      startedAt: now,
      deadline: mode === 'mock' ? now + durationSec * 1000 : null,
      mockDurationSec: durationSec,
      passScore: Number(opts.passScore) || 60,
      mockKind: opts.mockKind || (mode === 'mock' ? 'module' : mode),
      moduleId: opts.moduleId || 'all',
      filters: opts.filters || { typeFilter: 'all', unansweredOnly: false },
      paperBreakdown: opts.paperBreakdown || null
    };
  }

  function currentQuestion() {
    if (!session || !session.questions.length) return null;
    return session.questions[session.index] || session.questions[0];
  }

  function activateSession() {
    if (!rootEl) return;
    paint();
    scrollTop();
    if (session && session.mode === 'mock' && !session.result) startTicker();
  }

  function startPractice(options) {
    var opts = options || {};
    var moduleId = opts.moduleId || landing.moduleId || 'all';
    var filters = opts.filters || (opts.moduleId
      ? { typeFilter: 'all', unansweredOnly: false }
      : { typeFilter: landing.typeFilter, unansweredOnly: landing.unansweredOnly });
    var qs = resolveQuestions(moduleId, filters);
    var startIndex = 0;
    if (opts.startId) {
      var found = -1;
      for (var i = 0; i < qs.length; i++) {
        if (qs[i].id === opts.startId) { found = i; break; }
      }
      if (found === -1) {
        qs = resolveQuestions(moduleId, { typeFilter: 'all', unansweredOnly: false });
        filters = { typeFilter: 'all', unansweredOnly: false };
        for (var j = 0; j < qs.length; j++) {
          if (qs[j].id === opts.startId) { found = j; break; }
        }
      }
      if (found !== -1) startIndex = found;
    }
    if (!qs.length) {
      notify('当前筛选条件下没有可练习的题目，请切换模块 / 题型或关闭“只刷未做题”', 'info');
      return null;
    }
    /* 每次抽 15 / 20 题小测（从当前筛选结果中随机抽题，防止一次点开 85 题压力过大） */
    var sampleSize = opts.startId ? 'all' : (opts.sampleSize != null ? opts.sampleSize : landing.sampleSize);
    var sampledCount = 0;
    if (sampleSize && sampleSize !== 'all') {
      var n = parseInt(sampleSize, 10) || 0;
      if (n > 0 && qs.length > n) {
        var shuffled = qs.slice();
        for (var si = shuffled.length - 1; si > 0; si--) {
          var sj = Math.floor(Math.random() * (si + 1));
          var tmp = shuffled[si];
          shuffled[si] = shuffled[sj];
          shuffled[sj] = tmp;
        }
        qs = shuffled.slice(0, n);
        sampledCount = n;
        startIndex = 0;
      }
    }
    stopTicker();
    session = createSession('practice', qs, {
      origin: opts.origin || 'practice',
      title: opts.title || scopeTitle(moduleId, filters, qs.length, sampledCount ? ('随机抽 ' + sampledCount + ' 题小测') : '逐题闯关'),
      startIndex: startIndex,
      mockKind: 'practice',
      moduleId: moduleId,
      filters: filters,
      sampledCount: sampledCount
    });
    activateSession();
    return session;
  }

  function startModuleMock(options) {
    var opts = options || {};
    var moduleId = opts.moduleId || landing.moduleId || 'all';
    var filters = opts.filters || (opts.moduleId
      ? { typeFilter: 'all', unansweredOnly: false }
      : { typeFilter: landing.typeFilter, unansweredOnly: landing.unansweredOnly });
    var qs = resolveQuestions(moduleId, filters);
    if (!qs.length) {
      notify('当前筛选条件下没有可测验的题目，请切换模块 / 题型或关闭“只刷未做题”', 'info');
      return null;
    }
    var reg = getRegistry();
    var bank = moduleId !== 'all' ? reg.getBank(moduleId) : null;
    var durationSec;
    if (opts.durationSec) {
      durationSec = opts.durationSec;
    } else if (bank) {
      durationSec = Math.max(300, Math.round((bank.mockDurationSec || 900) * qs.length / Math.max(1, bank.questions.length)));
    } else {
      durationSec = Math.max(600, Math.round(qs.length * 40));
    }
    stopTicker();
    session = createSession('mock', qs, {
      origin: 'module-mock',
      title: opts.title || scopeTitle(moduleId, filters, qs.length, '限时测验'),
      mockDurationSec: durationSec,
      passScore: 60,
      mockKind: 'module',
      moduleId: moduleId,
      filters: filters
    });
    activateSession();
    return session;
  }

  function startComprehensiveMock() {
    var reg = getRegistry();
    if (!reg || typeof reg.buildMockPaper !== 'function') {
      notify('题库聚合层尚未加载，无法组卷', 'error');
      return null;
    }
    var paper = reg.buildMockPaper({ preferUnanswered: true });
    if (!paper || !paper.questions || !paper.questions.length) {
      notify('题库尚未加载', 'error');
      return null;
    }
    stopTicker();
    session = createSession('mock', paper.questions, {
      origin: 'comprehensive',
      title: '100 题全真综合模考',
      mockDurationSec: paper.durationSec || 5400,
      passScore: paper.passScore || 60,
      mockKind: 'comprehensive',
      moduleId: 'all',
      filters: { typeFilter: 'all', unansweredOnly: false },
      paperBreakdown: paper.breakdown || null
    });
    if (paper.unseenCount > 0) {
      notify('已从 ' + getAllQuestions().length + ' 题库按 10/20/30/20/20 权重组卷，优先抽取未做过的题 ' + paper.unseenCount + ' 道', 'info');
    }
    activateSession();
    return session;
  }

  function startReview(qids, options) {
    var opts = options || {};
    var qmap = getRegistry().questionById || {};
    if (!qmap || !Object.keys(qmap).length) {
      var all = getAllQuestions();
      qmap = {};
      for (var a = 0; a < all.length; a++) qmap[all[a].id] = all[a];
    }
    var ids = Array.isArray(qids) ? qids : [];
    var seen = {};
    var qs = [];
    for (var j = 0; j < ids.length; j++) {
      var q = qmap[ids[j]];
      if (q && !seen[q.id]) {
        seen[q.id] = true;
        qs.push(q);
      }
    }
    if (!qs.length) {
      notify('没有可练习的题目', 'info');
      return null;
    }
    var origin = opts.origin || 'wrong';
    var title = opts.title || (origin === 'favorite'
      ? '收藏夹专项练习'
      : (qs.length === 1 ? '错题重做' : '错题本重刷'));
    stopTicker();
    session = createSession('review', qs, {
      origin: origin,
      title: title,
      mockKind: 'review'
    });
    activateSession();
    return session;
  }

  function openQuestion(qid) {
    var qmap = getRegistry().questionById || {};
    var q = qmap[qid];
    if (!q) return false;

    if (session && !session.result) {
      if (session.mode === 'mock') {
        var okMock = global.confirm('当前有一场进行中的限时测验 / 模考，跳转到专项题会放弃本次进度，是否继续？');
        if (!okMock) return false;
        stopTicker();
        session = null;
      } else {
        var existingIdx = -1;
        for (var j = 0; j < session.questions.length; j++) {
          if (session.questions[j].id === qid) { existingIdx = j; break; }
        }
        if (existingIdx !== -1) {
          session.index = existingIdx;
          if (rootEl) {
            paint();
            scrollTop();
          }
          return true;
        }
        var hasProgress = Object.keys(session.answers).length > 0 ||
          Object.keys(session.working).some(function (k) { return (session.working[k] || []).length > 0; });
        if (hasProgress) {
          var okPractice = global.confirm('当前有进行中的练习，跳转到该题将结束当前练习（已提交的答题记录会保留），是否继续？');
          if (!okPractice) return false;
        }
        stopTicker();
        session = null;
      }
    }
    startPractice({
      moduleId: q.moduleId || 'm3',
      filters: { typeFilter: 'all', unansweredOnly: false },
      startId: qid,
      origin: 'map'
    });
    return true;
  }

  /* ==================== 计时器 ==================== */

  function stopTicker() {
    if (ticker) {
      global.clearInterval(ticker);
      ticker = null;
    }
  }

  function updateTimerDom(remainSec) {
    if (!doc) return;
    var el = doc.getElementById('qeTimer');
    if (!el) return;
    var sec = Math.max(0, Math.ceil(remainSec));
    el.textContent = '剩余 ' + storage.formatDuration(sec);
    if (sec <= 60) el.classList.add('is-warning');
    else el.classList.remove('is-warning');
  }

  function startTicker() {
    stopTicker();
    if (!session || session.mode !== 'mock' || session.result || !session.deadline) return;
    var elapsed = Date.now() - session.startedAt;
    var remain = Math.max(0, Math.ceil((session.mockDurationSec * 1000 - elapsed) / 1000));
    updateTimerDom(remain);
    ticker = global.setInterval(function () {
      if (!session || session.mode !== 'mock' || session.result) {
        stopTicker();
        return;
      }
      var remainMs = session.deadline - Date.now();
      if (remainMs <= 0) {
        stopTicker();
        submitMock(true);
        return;
      }
      updateTimerDom(Math.ceil(remainMs / 1000));
    }, 250);
  }

  /* ==================== 答题操作 ==================== */

  function selectOption(qid, key) {
    if (!session || session.result) return;
    var q = currentQuestion();
    if (!q || q.id !== qid) return;
    if (session.mode !== 'mock' && session.answers[qid]) return;
    var cur = (session.working[qid] || []).slice();
    if (q.type === 'multi') {
      var pos = cur.indexOf(key);
      if (pos === -1) cur.push(key);
      else cur.splice(pos, 1);
      cur.sort();
    } else {
      cur = [key];
    }
    session.working[qid] = cur;
    if (rootEl) paint();
  }

  function submitCurrentAnswer() {
    if (!session || session.result || session.mode === 'mock') return;
    var q = currentQuestion();
    if (!q) return;
    if (session.answers[q.id]) return;
    var keys = normalizeKeys(session.working[q.id] || []);
    if (!keys.length) {
      notify('请先选择答案再提交', 'info');
      return;
    }
    var ev = evaluate(q, keys);
    session.answers[q.id] = {
      selected: keys,
      correct: ev.correct,
      answered: true,
      submittedAt: Date.now()
    };
    storage.recordAnswer(q, keys, ev.correct, session.mode === 'review' ? 'review' : 'practice');
    if (rootEl) paint();
  }

  function goNext() {
    if (!session || session.result) return;
    if (session.mode !== 'mock') {
      var q = currentQuestion();
      if (q && !session.answers[q.id]) {
        notify('请先提交本题，再进入下一题', 'info');
        return;
      }
    }
    if (session.index < session.questions.length - 1) {
      session.index += 1;
      if (rootEl) paint();
      scrollTop();
    } else if (session.mode === 'mock') {
      notify('已是最后一题，检查后可点击“交卷”', 'info');
    } else {
      finishImmediate(false);
    }
  }

  function goPrev() {
    if (!session || session.result) return;
    if (session.index > 0) {
      session.index -= 1;
      if (rootEl) paint();
      scrollTop();
    }
  }

  function toggleFavorite(qid) {
    if (!session) return;
    var q = currentQuestion();
    var id = qid || (q ? q.id : '');
    if (!id) return;
    var added = storage.toggleFavorite(id);
    if (rootEl) paint();
    notify(added ? '已加入收藏夹，可随时重点复习' : '已取消收藏', 'info');
  }

  function markCurrentMastered() {
    if (!session || !session.answers) return;
    var q = currentQuestion();
    if (!q) return;
    var ans = session.answers[q.id];
    if (!ans || !ans.correct) {
      notify('先在重做中答对本题，再移出错题本', 'info');
      return;
    }
    storage.markMastered(q.id);
    if (rootEl) paint();
    notify('已移出错题本并标为已掌握', 'success');
  }

  function exitSession() {
    if (!session) return;
    if (!session.result) {
      var hasProgress = Object.keys(session.answers).length > 0 ||
        Object.keys(session.working).some(function (k) { return (session.working[k] || []).length > 0; });
      if (hasProgress) {
        var ok = global.confirm('确定退出本次练习吗？已提交的答题记录会保留，未提交的作答将丢失。');
        if (!ok) return;
      }
    }
    stopTicker();
    session = null;
    if (rootEl) paint();
    scrollTop();
  }

  function goHome() {
    stopTicker();
    session = null;
    if (rootEl) paint();
    scrollTop();
  }

  function goWrongbook() {
    var origin = session ? session.origin : 'wrong';
    stopTicker();
    session = null;
    if (AI_PREP.app && typeof AI_PREP.app.openWrongbookTab === 'function') {
      AI_PREP.app.openWrongbookTab(origin === 'favorite' ? 'favorites' : 'wrong');
    }
    navigateTo('wrong');
  }

  /* ==================== 结果与交卷 ==================== */

  function buildResult(timedOut) {
    var qs = session.questions;
    var total = qs.length;
    var correctCount = 0;
    var answeredCount = 0;
    var wrongIds = [];
    var incorrectIds = [];
    var unansweredIds = [];
    for (var i = 0; i < total; i++) {
      var q = qs[i];
      var a = session.answers[q.id];
      if (a && a.answered) {
        answeredCount += 1;
        if (a.correct) {
          correctCount += 1;
        } else {
          wrongIds.push(q.id);
          incorrectIds.push(q.id);
        }
      } else {
        unansweredIds.push(q.id);
        wrongIds.push(q.id);
      }
    }
    var score = total > 0 ? Math.round(correctCount / total * 1000) / 10 : 0;
    var accuracy = answeredCount > 0 ? Math.round(correctCount / answeredCount * 1000) / 10 : 0;
    var completedAt = Date.now();
    var elapsed = Math.max(0, Math.round((completedAt - session.startedAt) / 1000));
    var durationSec = elapsed;
    if (session.mode === 'mock') {
      durationSec = timedOut ? session.mockDurationSec : Math.min(session.mockDurationSec, elapsed);
    }
    var passScore = Number(session.passScore) || 60;
    var byTag = storage.computeTagStats(qs, session.answers, true);
    var byModule = storage.computeModuleBreakdown(qs, session.answers, session.mode === 'mock');
    return {
      total: total,
      correctCount: correctCount,
      answeredCount: answeredCount,
      wrongIds: wrongIds,
      incorrectIds: incorrectIds,
      unansweredIds: unansweredIds,
      score: score,
      accuracy: accuracy,
      durationSec: durationSec,
      timedOut: !!timedOut,
      passScore: passScore,
      passed: score >= passScore,
      byTag: byTag,
      byModule: byModule,
      mockKind: session.mockKind || 'module',
      completedAt: completedAt
    };
  }

  function submitMock(timedOut) {
    if (!session || session.mode !== 'mock' || session.result) return;
    stopTicker();
    var qs = session.questions;
    var now = Date.now();
    for (var i = 0; i < qs.length; i++) {
      var q = qs[i];
      var keys = normalizeKeys(session.working[q.id] || []);
      var ev = evaluate(q, keys);
      session.answers[q.id] = {
        selected: keys,
        answered: keys.length > 0,
        correct: ev.correct,
        submittedAt: now
      };
    }
    session.result = buildResult(!!timedOut);
    for (var j = 0; j < qs.length; j++) {
      var item = qs[j];
      var ans = session.answers[item.id];
      storage.recordAnswer(item, ans.selected, ans.correct, 'mock');
    }
    var tagSummary = {};
    for (var k = 0; k < session.result.byTag.length; k++) {
      var t = session.result.byTag[k];
      tagSummary[t.tag] = { correct: t.correct, base: t.base, rate: t.rate };
    }
    var moduleSummary = [];
    for (var m = 0; m < session.result.byModule.length; m++) {
      var ms = session.result.byModule[m];
      moduleSummary.push({
        moduleId: ms.moduleId,
        shortTitle: ms.shortTitle,
        total: ms.total,
        answered: ms.answered,
        correct: ms.correct,
        wrong: ms.wrong,
        base: ms.base,
        rate: ms.rate
      });
    }
    storage.recordMock({
      date: new Date().toISOString(),
      kind: session.mockKind || 'module',
      title: session.title,
      score: session.result.score,
      total: session.result.total,
      correctCount: session.result.correctCount,
      answeredCount: session.result.answeredCount,
      durationSec: session.result.durationSec,
      timedOut: !!timedOut,
      byTag: tagSummary,
      byModule: moduleSummary
    });
    if (rootEl) {
      paint();
      scrollTop();
    }
    notify(timedOut ? '倒计时结束，已自动交卷并完成评分' : '已交卷，已生成总分、分模块得分率与考点正确率', timedOut ? 'warning' : 'success');
  }

  function confirmSubmitMock() {
    if (!session || session.mode !== 'mock' || session.result) return;
    var unanswered = 0;
    for (var i = 0; i < session.questions.length; i++) {
      var q = session.questions[i];
      if (!(session.working[q.id] && session.working[q.id].length)) unanswered += 1;
    }
    var msg = unanswered > 0
      ? '还有 ' + unanswered + ' 题未作答，未作答将按错误计分并收入错题本。确认交卷？'
      : '确认交卷并查看总分、分模块得分率与考点正确率？';
    if (!global.confirm(msg)) return;
    submitMock(false);
  }

  function finishImmediate(force) {
    if (!session || session.result || session.mode === 'mock') return;
    var total = session.questions.length;
    var answered = Object.keys(session.answers).length;
    if (answered === 0) {
      notify('至少提交 1 题后才能查看成绩', 'info');
      return;
    }
    if (!force && answered < total) {
      var ok = global.confirm('还有 ' + (total - answered) + ' 题未作答，确认结束本次练习并查看成绩吗？');
      if (!ok) return;
    }
    session.result = buildResult(false);
    if (rootEl) {
      paint();
      scrollTop();
    }
  }

  function resumeSession() {
    if (!session || !session.result || session.mode === 'mock') return;
    var firstUnanswered = -1;
    for (var i = 0; i < session.questions.length; i++) {
      if (!session.answers[session.questions[i].id]) { firstUnanswered = i; break; }
    }
    if (firstUnanswered === -1) return;
    session.result = null;
    session.index = firstUnanswered;
    if (rootEl) {
      paint();
      scrollTop();
    }
  }

  function reviewIdsOfResult() {
    if (!session || !session.result) return [];
    return session.mode === 'mock' ? session.result.wrongIds.slice() : session.result.incorrectIds.slice();
  }

  function reviewWrongFromResult() {
    var ids = reviewIdsOfResult();
    if (!ids.length) {
      notify('本次没有错题，无需重刷', 'info');
      return;
    }
    startReview(ids, { origin: 'review-result', title: '本次错题重刷' });
  }

  function retrySession() {
    if (!session) return;
    var mode = session.mode;
    var baseQids = session.baseQids.slice();
    var origin = session.origin;
    var title = session.title;
    if (mode === 'mock') {
      if (session.mockKind === 'comprehensive') {
        startComprehensiveMock();
      } else {
        startModuleMock({
          moduleId: session.moduleId || 'all',
          filters: session.filters || { typeFilter: 'all', unansweredOnly: false }
        });
      }
    } else if (mode === 'practice') {
      startPractice({
        moduleId: session.moduleId || 'all',
        filters: session.filters || { typeFilter: 'all', unansweredOnly: false }
      });
    } else {
      startReview(baseQids, { origin: origin, title: title });
    }
  }

  /* ==================== 报告复制 ==================== */

  function modeBadgeText() {
    if (!session) return '';
    if (session.mode === 'practice') return '逐题闯关';
    if (session.mode === 'mock') {
      return session.mockKind === 'comprehensive' ? '100 题全真模考' : '模块限时测验';
    }
    if (session.origin === 'favorite') return '收藏夹练习';
    if (session.questions.length === 1) return '单题重做';
    if (session.origin === 'wrong') return '错题重刷';
    return '专项重刷';
  }

  function modeDescription() {
    if (!session) return '';
    var minutes = Math.max(1, Math.round(session.mockDurationSec / 60));
    if (session.mode === 'practice') return '提交当题即出对错与 4 段式解析 · 答错自动收入错题本 · 支持跨 5 大模块出题';
    if (session.mode === 'mock') {
      if (session.mockKind === 'comprehensive') {
        return '严格按人社部权重 10+20+30+20+20 组卷 · 100 题 / 100 分 · 限时 90 分钟 · 交卷按 5 大模块统计得分率';
      }
      return '限时 ' + minutes + ' 分钟 · 全部答完统一交卷 · 交卷后统计分模块得分率与考点正确率';
    }
    if (session.origin === 'favorite') return '逐题重做收藏题 · 答错会自动收入错题本';
    if (session.origin === 'custom') return '重温已掌握题 · 保持手感、查漏补缺';
    return '逐题重做 · 答对后可一键移出错题本并标为已掌握';
  }

  function reportModeLabel() {
    if (!session) return '';
    if (session.mode === 'practice') {
      return session.title + '（逐题闯关 · 共 ' + session.questions.length + ' 题）';
    }
    if (session.mode === 'mock') {
      if (session.mockKind === 'comprehensive') {
        return '100 题全真综合模考（模块一 10 + 模块二 20 + 模块三 30 + 模块四 20 + 模块五 20 · 满分 100 分 · 限时 90 分钟）';
      }
      return session.title + '（限时 ' + Math.max(1, Math.round(session.mockDurationSec / 60)) + ' 分钟 · 共 ' + session.questions.length + ' 题）';
    }
    if (session.origin === 'favorite') return '收藏夹专项练习（共 ' + session.questions.length + ' 题）';
    if (session.origin === 'wrong') {
      return session.questions.length === 1
        ? '错题本重做（单题）'
        : '错题本重刷（共 ' + session.questions.length + ' 题）';
    }
    return (session.title || '专项重刷') + '（共 ' + session.questions.length + ' 题）';
  }

  function currentReportText() {
    if (!session) return '';
    var now = Date.now();
    var results = {};
    var submitted = !!session.result;
    var scoreBasis = 'answered';
    var includeUnansweredAsWrong = false;
    var statusLabel = '';
    var timedOut = false;
    var durationSec = 0;
    var passScore = 0;

    if (submitted) {
      results = session.answers;
      scoreBasis = 'total';
      includeUnansweredAsWrong = session.mode === 'mock';
      statusLabel = session.mode === 'mock' ? '已交卷' : '已完成';
      timedOut = !!session.result.timedOut;
      durationSec = session.result.durationSec;
      if (session.mode === 'mock') passScore = session.result.passScore;
    } else if (session.mode === 'mock') {
      for (var i = 0; i < session.questions.length; i++) {
        var q = session.questions[i];
        var ev = evaluate(q, session.working[q.id] || []);
        results[q.id] = { selected: ev.selected, answered: ev.answered, correct: ev.correct };
      }
      scoreBasis = 'answered';
      includeUnansweredAsWrong = false;
      durationSec = Math.min(session.mockDurationSec, Math.max(0, Math.round((now - session.startedAt) / 1000)));
    } else {
      results = session.answers;
      scoreBasis = 'answered';
      includeUnansweredAsWrong = false;
      durationSec = Math.max(0, Math.round((now - session.startedAt) / 1000));
    }

    return storage.buildReport({
      questions: session.questions,
      results: results,
      modeLabel: reportModeLabel(),
      submitted: submitted,
      statusLabel: statusLabel,
      scoreBasis: scoreBasis,
      includeUnansweredAsWrong: includeUnansweredAsWrong,
      timedOut: timedOut,
      durationSec: durationSec,
      passScore: passScore
    });
  }

  function legacyCopy(text) {
    if (!doc || !doc.body) return false;
    try {
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      var selection = doc.getSelection ? doc.getSelection() : null;
      var savedRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
      ta.focus();
      ta.select();
      if (ta.setSelectionRange) ta.setSelectionRange(0, ta.value.length);
      var ok = false;
      if (typeof doc.execCommand === 'function') {
        try { ok = doc.execCommand('copy'); } catch (e1) { ok = false; }
      }
      if (ta.parentNode) ta.parentNode.removeChild(ta);
      if (selection) {
        try {
          selection.removeAllRanges();
          if (savedRange) selection.addRange(savedRange);
        } catch (e2) { /* ignore */ }
      }
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function showReportFallback(text) {
    if (!doc || !doc.body) return;
    var old = doc.getElementById('qeReportModal');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var wrap = doc.createElement('div');
    wrap.id = 'qeReportModal';
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = '<div class="modal-card report-modal" role="dialog" aria-modal="true" aria-label="刷题报告手动复制">' +
      '<div class="modal-head"><h3>刷题报告（手动复制）</h3><button type="button" class="modal-close" data-role="close" aria-label="关闭">×</button></div>' +
      '<p class="modal-desc">自动复制未成功，请点击下方文本框后按 Ctrl+A / Ctrl+C 复制，粘贴发给教练。</p>' +
      '<textarea class="report-textarea" id="qeReportTextArea" readonly></textarea>' +
      '<div class="modal-actions"><button type="button" class="btn btn-primary btn-sm" data-role="select">全选文本</button><button type="button" class="btn btn-secondary btn-sm" data-role="close">关闭</button></div>' +
      '</div>';
    doc.body.appendChild(wrap);
    var ta = wrap.querySelector('#qeReportTextArea');
    if (ta) ta.value = text;
    function close() {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }
    wrap.addEventListener('click', function (ev) {
      if (ev.target === wrap) { close(); return; }
      var role = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-role') : null;
      if (role === 'close') close();
      if (role === 'select' && ta) {
        ta.focus();
        ta.select();
        try { ta.setSelectionRange(0, ta.value.length); } catch (e) { /* ignore */ }
      }
    });
    if (ta) {
      ta.focus();
      try { ta.select(); } catch (e) { /* ignore */ }
    }
  }

  function copyReport() {
    var text = currentReportText();
    if (!text) {
      notify('暂无可复制的报告', 'info');
      return;
    }
    if (legacyCopy(text)) {
      notify('已复制本次刷题报告，可直接粘贴发给教练', 'success');
      return;
    }
    try {
      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
        var p = global.navigator.clipboard.writeText(text);
        if (p && typeof p.then === 'function') {
          p.then(function () {
            notify('已复制本次刷题报告，可直接粘贴发给教练', 'success');
          }, function () {
            showReportFallback(text);
          });
          return;
        }
        notify('已复制本次刷题报告，可直接粘贴发给教练', 'success');
        return;
      }
    } catch (e) { /* fall through */ }
    showReportFallback(text);
  }

  /* ==================== 渲染：题目 / 解析 / 侧栏 ==================== */

  function renderExplanation(q) {
    var vis = getQuestionVisual(q);
    var visualHtml = '';
    if (vis && vis.svg) {
      visualHtml = '<details class="explain-visual-card" open>' +
        '<summary class="explain-visual-summary">' +
          '<span class="explain-visual-icon" aria-hidden="true">🖼️</span>' +
          '<span class="explain-visual-title"><strong>关联考点图解（看图秒记）</strong>' +
            '<small>' + esc(vis.nodeTitle || '') + (vis.branchTitle ? ' · ' + esc(vis.branchTitle) : '') + '</small>' +
          '</span>' +
          '<span class="explain-visual-toggle" aria-hidden="true">展开 / 收起</span>' +
        '</summary>' +
        '<div class="explain-visual-body">' +
          '<div class="explain-visual-canvas" aria-label="关联考点高清图解">' + vis.svg + '</div>' +
          (vis.caption ? '<p class="explain-visual-caption"><span class="caption-tag">看图要点</span>' + esc(vis.caption) + '</p>' : '') +
          '<div class="explain-visual-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-qe-action="open-map-node" data-node-id="' + esc(vis.nodeId) + '" data-module="' + esc(vis.moduleId || '') + '">打开完整考点卡 →</button>' +
            '<span class="muted-small">' + esc(moduleLabel(vis.moduleId)) + ' · 图文知识图谱考点</span>' +
          '</div>' +
        '</div>' +
      '</details>';
    }
    return '<div class="explanation">' +
      '<div class="explain-title"><span class="explain-title-mark">析</span>4 段式解析</div>' +
      '<div class="explain-grid">' +
        '<div class="explain-block core">' +
          '<div class="explain-label">核心解析</div>' +
          '<p>' + esc(q.explanation.core) + '</p>' +
        '</div>' +
        '<div class="explain-block analogy">' +
          '<div class="explain-label">Java 视角类比</div>' +
          '<p>' + esc(q.explanation.analogy) + '</p>' +
        '</div>' +
        '<div class="explain-block pitfall">' +
          '<div class="explain-label">人社部三级易错坑</div>' +
          '<p>' + esc(q.explanation.pitfall) + '</p>' +
        '</div>' +
        '<div class="explain-block mnemonic">' +
          '<div class="explain-label">一句话记忆口诀</div>' +
          '<p>' + esc(q.explanation.mnemonic) + '</p>' +
        '</div>' +
      '</div>' +
      visualHtml +
    '</div>';
  }

  function renderActiveOptions(q, selectedKeys, graded) {
    var answerKeys = q.answer || [];
    var html = '';
    for (var i = 0; i < q.options.length; i++) {
      var opt = q.options[i];
      var isSel = selectedKeys.indexOf(opt.key) !== -1;
      var isCorrect = answerKeys.indexOf(opt.key) !== -1;
      var cls = 'option-btn';
      if (graded) {
        if (isCorrect) cls += ' is-correct';
        else if (isSel) cls += ' is-wrong';
        if (isSel) cls += ' is-selected';
      } else if (isSel) {
        cls += ' is-selected';
      }
      var mark = '';
      if (graded) {
        if (isCorrect) mark = '<span class="opt-mark">✓</span>';
        else if (isSel) mark = '<span class="opt-mark">✗</span>';
      }
      html += '<button type="button" class="' + cls + '" data-qe-action="select-option" data-qid="' + esc(q.id) + '" data-key="' + esc(opt.key) + '" aria-pressed="' + (isSel ? 'true' : 'false') + '"' + (graded ? ' disabled' : '') + '>' +
        '<span class="opt-key">' + esc(opt.key) + '</span>' +
        '<span class="opt-text">' + esc(opt.text) + '</span>' +
        mark +
      '</button>';
    }
    return html;
  }

  function renderStaticOptions(q, selectedKeys) {
    var answerKeys = q.answer || [];
    var html = '';
    for (var i = 0; i < q.options.length; i++) {
      var opt = q.options[i];
      var isSel = selectedKeys.indexOf(opt.key) !== -1;
      var isCorrect = answerKeys.indexOf(opt.key) !== -1;
      var cls = 'option-static';
      if (isCorrect) cls += ' is-correct';
      else if (isSel) cls += ' is-wrong';
      var tag = '';
      if (isCorrect) tag = '<span class="opt-tag correct">正确答案</span>';
      else if (isSel) tag = '<span class="opt-tag wrong">你的选择</span>';
      html += '<div class="' + cls + '">' +
        '<span class="opt-key">' + esc(opt.key) + '</span>' +
        '<span class="opt-text">' + esc(opt.text) + '</span>' +
        tag +
      '</div>';
    }
    return html;
  }

  function renderFeedback(q, answer) {
    var isCorrect = !!answer.correct;
    var correctText = keysText(q.answer);
    var yourText = keysText(answer.selected);
    var note = '';
    if (isCorrect) {
      var wrongRec = storage.getWrongRecord(q.id);
      if (wrongRec && !storage.isMastered(q.id)) {
        note = '这道题此前在错题本中，已重做正确；可点击下方“移出错题本（标为已掌握）”。';
      } else if (storage.isMastered(q.id)) {
        note = '已标记为已掌握，继续保持。';
      } else {
        note = '回答正确，已记录本次答题。';
      }
    } else {
      var rec = storage.getWrongRecord(q.id);
      note = '已自动收入错题本' + (rec ? '（累计答错 ' + rec.wrongCount + ' 次）' : '') + '，可稍后在错题本中重刷。';
      if (q.type === 'multi') note += ' 多选题少选、多选、错选均不得分。';
    }
    return '<div class="feedback ' + (isCorrect ? 'correct' : 'wrong') + '">' +
      '<div class="feedback-icon">' + (isCorrect ? '✓' : '✗') + '</div>' +
      '<div class="feedback-body">' +
        '<div class="feedback-title">' + (isCorrect ? '回答正确！' : '回答错误') + '</div>' +
        '<div class="feedback-line">正确答案：<strong>' + esc(correctText) + '</strong>' +
          (!isCorrect ? '　你的答案：<strong>' + esc(yourText) + '</strong>' : '') +
        '</div>' +
        '<div class="feedback-note">' + esc(note) + '</div>' +
      '</div>' +
    '</div>';
  }

  function selectedForCurrent(q) {
    if (session.mode !== 'mock' && session.answers[q.id]) {
      return session.answers[q.id].selected || [];
    }
    return session.working[q.id] || [];
  }

  function countProgress() {
    var qs = session.questions;
    var count = 0;
    if (session.mode === 'mock') {
      for (var i = 0; i < qs.length; i++) {
        if ((session.working[qs[i].id] || []).length > 0) count += 1;
      }
    } else {
      count = Object.keys(session.answers).length;
    }
    return count;
  }

  function renderPalette() {
    var qs = session.questions;
    var immediate = session.mode !== 'mock';
    var count = countProgress();
    var buttons = '';
    for (var i = 0; i < qs.length; i++) {
      var q = qs[i];
      var stateClass = 'is-todo';
      var stateLabel = '未答';
      if (immediate) {
        var a = session.answers[q.id];
        if (a) {
          stateClass = a.correct ? 'is-correct' : 'is-wrong';
          stateLabel = a.correct ? '回答正确' : '回答错误';
        } else if ((session.working[q.id] || []).length) {
          stateClass = 'is-selected';
          stateLabel = '已选未提交';
        }
      } else if ((session.working[q.id] || []).length) {
        stateClass = 'is-selected';
        stateLabel = '已选';
      }
      if (i === session.index) stateClass += ' is-current';
      buttons += '<button type="button" class="palette-btn ' + stateClass + '" data-qe-action="jump" data-index="' + i + '" ' +
        'title="' + esc(shortId(q) + ' · ' + q.tag + ' · ' + stateLabel) + '" ' +
        'aria-label="' + esc(shortId(q) + ' ' + stateLabel) + '">' + esc(paletteLabel(q)) + '</button>';
    }
    var legend = immediate
      ? '<span><i class="dot current"></i>当前</span><span><i class="dot correct"></i>正确</span><span><i class="dot wrong"></i>错误</span><span><i class="dot selected"></i>已选</span><span><i class="dot todo"></i>未答</span>'
      : '<span><i class="dot current"></i>当前</span><span><i class="dot selected"></i>已选</span><span><i class="dot todo"></i>未答</span>';
    var paletteCls = qs.length > 40 ? 'palette palette-many' : 'palette';
    return '<aside class="quiz-side card">' +
      '<div class="side-head"><h3>题号跳转</h3><span>' + (immediate ? '已答' : '已选') + ' ' + count + ' / ' + qs.length + '</span></div>' +
      '<div class="' + paletteCls + '" role="navigation" aria-label="题号跳转">' + buttons + '</div>' +
      '<div class="palette-legend">' + legend + '</div>' +
      '<div class="side-tip"><strong>键盘快捷键</strong><p>' + (immediate ? 'A–E 选择答案 · Enter 提交 / 下一题' : 'A–E 选择答案 · Enter 下一题') + '</p></div>' +
    '</aside>';
  }

  function renderActive() {
    var qs = session.questions;
    var total = qs.length;
    var idx = session.index;
    var q = currentQuestion();
    var immediate = session.mode !== 'mock';
    var submitted = immediate && !!session.answers[q.id];
    var answer = submitted ? session.answers[q.id] : null;
    var selected = selectedForCurrent(q);
    var fav = storage.isFavorite(q.id);
    var count = countProgress();
    var pct = total > 0 ? Math.round(count / total * 100) : 0;
    var graded = submitted;

    var timerHtml = session.mode === 'mock'
      ? '<span class="timer-chip" id="qeTimer">剩余 ' + storage.formatDuration(session.mockDurationSec) + '</span>'
      : '';
    var finishBtn = immediate && count > 0
      ? '<button type="button" class="btn btn-sm btn-secondary" data-qe-action="finish-practice">查看成绩</button>'
      : '';
    var submitMockBtn = session.mode === 'mock'
      ? '<button type="button" class="btn btn-sm btn-primary" data-qe-action="submit-mock">交卷</button>'
      : '';

    var favBtn = '<button type="button" class="fav-btn' + (fav ? ' is-active' : '') + '" data-qe-action="favorite" data-qid="' + esc(q.id) + '" aria-pressed="' + (fav ? 'true' : 'false') + '">' +
      (fav ? '★ 已收藏' : '☆ 收藏') + '</button>';

    var actions = '';
    if (idx > 0) {
      actions += '<button type="button" class="btn btn-secondary" data-qe-action="prev-question">← 上一题</button>';
    }
    if (immediate) {
      if (!submitted) {
        actions += '<button type="button" class="btn btn-primary" data-qe-action="submit-answer"' + (selected.length ? '' : ' disabled') + '>提交本题</button>' +
          '<span class="kbd-hint">快捷键：A–E 选择 · Enter 提交 / 下一题</span>';
      } else {
        var wrongRec = storage.getWrongRecord(q.id);
        var mastered = storage.isMastered(q.id);
        if (answer.correct && wrongRec && !mastered) {
          actions += '<button type="button" class="btn btn-success" data-qe-action="master-current">移出错题本（标为已掌握）</button>';
        } else if (mastered) {
          actions += '<span class="badge success mastered-badge">已掌握 ✓</span>';
        }
        var nextLabel = idx < total - 1 ? '下一题 →' : '查看成绩 →';
        actions += '<button type="button" class="btn btn-primary" data-qe-action="next-question">' + nextLabel + '</button>';
        if (session.mode === 'review') {
          actions += '<button type="button" class="btn btn-ghost" data-qe-action="go-wrongbook">返回错题本</button>';
        }
        actions += '<span class="kbd-hint">Enter 下一题</span>';
      }
    } else {
      if (idx < total - 1) {
        actions += '<button type="button" class="btn btn-primary" data-qe-action="next-question">下一题 →</button>';
      } else {
        actions += '<button type="button" class="btn btn-primary" data-qe-action="submit-mock">交卷并查看成绩</button>';
      }
      actions += '<span class="kbd-hint">A–E 选择 · Enter 下一题 · 交卷前可随时修改</span>';
    }

    var feedbackHtml = submitted ? renderFeedback(q, answer) : '';
    var explanationHtml = submitted ? renderExplanation(q) : '';

    return '<div class="quiz-shell" id="quizRoot">' +
      '<div class="quiz-topbar card">' +
        '<div class="quiz-topbar-main">' +
          '<div class="quiz-topbar-info">' +
            '<span class="mode-pill mode-' + session.mode + '">' + esc(modeBadgeText()) + '</span>' +
            '<div>' +
              '<h1>' + esc(session.title) + '</h1>' +
              '<p>' + esc(modeDescription()) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="quiz-topbar-actions">' +
            timerHtml +
            '<button type="button" class="btn btn-sm btn-secondary" data-qe-action="copy-report" title="生成总分、分模块得分率、错题编号与对应考点标签，复制后可直接粘贴发给教练">复制刷题报告</button>' +
            finishBtn +
            submitMockBtn +
            '<button type="button" class="btn btn-sm btn-ghost" data-qe-action="exit-session">退出</button>' +
          '</div>' +
        '</div>' +
        '<div class="quiz-progress-row">' +
          '<div class="progress"><div class="progress-inner" style="width:' + pct + '%"></div></div>' +
          '<span class="quiz-progress-label">' + (immediate ? '已答' : '已选') + ' ' + count + ' / ' + total + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="quiz-layout">' +
        '<main class="question-card card">' +
          '<div class="q-meta">' +
            '<div class="q-meta-left">' +
              '<span class="q-number">' + esc(shortId(q)) + '</span>' +
              '<span class="badge module-badge module-' + esc(q.moduleId || 'm3') + '">' + esc(moduleLabel(q.moduleId)) + '</span>' +
              '<span class="q-pos">第 ' + (idx + 1) + ' / ' + total + ' 题</span>' +
              '<span class="badge type-badge type-' + esc(q.type) + '">' + esc(typeLabel(q.type)) + '</span>' +
              '<span class="tag-chip"># ' + esc(q.tag) + '</span>' +
              '<span class="q-diff" title="难度 ' + esc(q.difficulty) + ' / 3">' + difficultyStars(q.difficulty) + '</span>' +
            '</div>' +
            favBtn +
          '</div>' +
          '<h2 class="q-stem">' + esc(q.stem) + '</h2>' +
          '<p class="q-hint">' + esc(typeHint(q)) + '</p>' +
          '<div class="options" role="group" aria-label="选项">' + renderActiveOptions(q, selected, graded) + '</div>' +
          '<div class="q-actions">' + actions + '</div>' +
          feedbackHtml +
          explanationHtml +
        '</main>' +
        renderPalette() +
      '</div>' +
    '</div>';
  }

  /* ==================== 渲染：刷题大厅 ==================== */

  function renderMockHistoryList(history) {
    if (!history.length) {
      return '<div class="empty-mini">还没有模考记录，完成一次 100 题全真模考或模块限时测验后会在这里留档。</div>';
    }
    var list = history.slice(0, 4);
    var html = '';
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var ts = Date.parse(item.date);
      var kindLabel = item.kind === 'comprehensive' ? '100 题模考' : '限时测验';
      var kindCls = item.kind === 'comprehensive' ? 'danger' : 'info';
      var title = item.title || (item.kind === 'comprehensive' ? '100 题全真综合模考' : '模块限时测验');
      html += '<div class="mock-history-item">' +
        '<div class="mock-history-main"><strong>' + Number(item.score).toFixed(1) + ' 分</strong>' +
        '<span class="mock-date">' + esc(storage.formatDateTime(ts)) + '</span></div>' +
        '<div class="mock-meta"><span class="badge ' + kindCls + '">' + kindLabel + '</span> ' + esc(title) + ' · ' +
        item.correctCount + ' / ' + item.total + ' 题 · 用时 ' + storage.formatDuration(item.durationSec) +
        (item.timedOut ? ' · 超时自动交卷' : '') + '</div>' +
      '</div>';
    }
    return html;
  }

  function renderLanding() {
    var reg = getRegistry();
    var banks = reg.banks || [];
    var allQs = getAllQuestions();
    var stats = storage.getStats();
    var history = storage.getMockHistory();
    var wrongIds = storage.getWrongQuestionIds();
    var favoriteIds = storage.getFavoriteIds();
    var latestComp = stats.latestComprehensive;

    var moduleId = landing.moduleId || 'all';
    if (moduleId !== 'all' && !reg.getBank(moduleId)) moduleId = 'all';
    var baseQs = baseQuestionsOf(moduleId);
    var typeCounts = countTypes(baseQs);
    var filtered = resolveQuestions(moduleId, landing);
    var selectedBank = moduleId !== 'all' ? reg.getBank(moduleId) : null;
    var selectedStats = storage.getModuleStats(moduleId);
    var sampleSize = landing.sampleSize || 'all';
    var sampleN = sampleSize === 'all' ? 0 : (parseInt(sampleSize, 10) || 0);
    var willSample = sampleN > 0 && filtered.length > sampleN;

    /* 模块切换 chips */
    var moduleChips = '<button type="button" class="filter-chip' + (moduleId === 'all' ? ' is-active' : '') + '" data-qe-action="set-module" data-module="all">全部 ' + allQs.length + ' 题</button>';
    for (var b = 0; b < banks.length; b++) {
      var bank = banks[b];
      moduleChips += '<button type="button" class="filter-chip' + (moduleId === bank.id ? ' is-active' : '') + '" data-qe-action="set-module" data-module="' + esc(bank.id) + '" title="' + esc(bank.title) + '">' +
        esc(moduleLabel(bank.id)) + ' · ' + esc(bank.shortTitle) + '（' + bank.questions.length + '）</button>';
    }

    /* 题型过滤 chips */
    var typeKeys = ['all', 'single', 'multi', 'judge', 'calc'];
    var typeChips = '';
    for (var t = 0; t < typeKeys.length; t++) {
      var tk = typeKeys[t];
      var cnt = typeCounts[tk] || 0;
      var disabled = tk !== 'all' && cnt === 0;
      var active = landing.typeFilter === tk;
      typeChips += '<button type="button" class="filter-chip' + (active ? ' is-active' : '') + (disabled ? ' is-disabled' : '') + '" data-qe-action="set-type" data-type="' + tk + '"' + (disabled ? ' disabled' : '') + '>' +
        (tk === 'all' ? '全部题型' : typeLabel(tk)) + ' <span class="chip-count">' + cnt + '</span></button>';
    }

    var filterSummary = filtered.length
      ? '当前筛选：<strong>' + filtered.length + ' 题</strong>（' +
        (moduleId === 'all' ? '全部 5 大模块' : moduleLabel(moduleId) + ' · ' + esc(selectedBank.shortTitle)) +
        (landing.typeFilter !== 'all' ? ' · 仅' + typeLabel(landing.typeFilter) : '') +
        (landing.unansweredOnly ? ' · 只刷未做题' : '') +
        (willSample ? ' · 每次随机抽 ' + sampleN + ' 题小测' : ' · 全量刷') + '） · 已作答 ' + selectedStats.answered + ' / ' + selectedStats.total +
        ' · 正确率 ' + selectedStats.accuracy.toFixed(1) + '% · 错题 ' + selectedStats.wrongCount + ' 题'
      : '当前筛选下没有题目' + (landing.unansweredOnly ? '（该范围未做题已刷完，可关闭“只刷未做题”）' : '（请切换模块或题型）');

    var moduleMockMinutes = selectedBank
      ? Math.max(1, Math.round(Math.max(300, Math.round((selectedBank.mockDurationSec || 900) * filtered.length / Math.max(1, selectedBank.questions.length))) / 60))
      : Math.max(1, Math.round(Math.max(600, Math.round(filtered.length * 40)) / 60));

    /* 100 题全真模考主推卡片 */
    var breakdownChips = '';
    for (var w = 0; w < banks.length; w++) {
      breakdownChips += '<span class="weight-pill">' + esc(moduleLabel(banks[w].id)) + ' ' + banks[w].mockCount + ' 题 · ' + banks[w].weightValue + ' 分</span>';
    }
    var compLatestHtml = latestComp
      ? '<p class="last-mock-note">上次 100 题模考：<strong>' + Number(latestComp.score).toFixed(1) + ' 分</strong> · ' +
        latestComp.correctCount + '/' + latestComp.total + ' 题 · 用时 ' + storage.formatDuration(latestComp.durationSec) + '</p>'
      : '<p class="last-mock-note">还没有 100 题模考记录：建议先刷一轮模块三专项，再用整卷检验 90 分钟节奏。</p>';

    var wrongButtons = wrongIds.length
      ? '<button type="button" class="btn btn-primary btn-sm" data-qe-action="start-wrong">重刷全部错题（' + wrongIds.length + ' 题）</button>'
      : '<button type="button" class="btn btn-secondary btn-sm" data-qe-action="start-practice">先去做专项练习</button>';
    var favButtons = favoriteIds.length
      ? '<button type="button" class="btn btn-secondary btn-sm" data-qe-action="start-favorites">练习收藏题（' + favoriteIds.length + ' 题）</button>'
      : '<span class="muted-small">刷题时点击右上角“☆ 收藏”，即可把重点题集中到这里。</span>';

    return '<div id="quizRoot" class="quiz-landing">' +
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow-row"><span class="eyebrow">全模块题库 · ' + allQs.length + ' 题</span><span class="eyebrow pill-soft">M1 ' + (reg.getBank('m1') ? reg.getBank('m1').questions.length : 35) + ' / M2 ' + (reg.getBank('m2') ? reg.getBank('m2').questions.length : 65) + ' / M3 ' + (reg.getBank('m3') ? reg.getBank('m3').questions.length : 85) + ' / M4 ' + (reg.getBank('m4') ? reg.getBank('m4').questions.length : 55) + ' / M5 ' + (reg.getBank('m5') ? reg.getBank('m5').questions.length : 60) + '</span></div>' +
          '<h1>刷题大厅与 100 题全真模考</h1>' +
          '<p class="page-sub">' + allQs.length + ' 题理论大库按模块专项刷题，支持按题型筛选、只刷未做题与每次抽 15 / 20 题小测；也可直接挑战从 ' + allQs.length + ' 题库按 10/20/30/20/20 权重随机组卷、优先未做题的 100 题全真综合模考。每题 4 段式解析底部自动联动「关联考点图解」，错题 / 收藏 / 模考记录跨 5 大模块互通。</p>' +
        '</div>' +
      '</div>' +
      '<div class="quiz-stats-strip">' +
        '<div class="mini-stat"><span>题库总量</span><strong>' + allQs.length + '<small> 题</small></strong></div>' +
        '<div class="mini-stat"><span>已作答</span><strong>' + stats.answeredCount + '<small> / ' + stats.total + '</small></strong></div>' +
        '<div class="mini-stat"><span>正确率</span><strong>' + stats.accuracy.toFixed(1) + '<small> %</small></strong></div>' +
        '<div class="mini-stat"><span>错题本</span><strong>' + stats.wrongCount + '<small> 题</small></strong></div>' +
        '<div class="mini-stat"><span>收藏夹</span><strong>' + stats.favoritesCount + '<small> 题</small></strong></div>' +
        '<div class="mini-stat"><span>模考次数</span><strong>' + stats.mockCount + '<small> 次</small></strong></div>' +
      '</div>' +
      '<article class="card mock-hero-card">' +
        '<div class="mock-hero-head">' +
          '<div>' +
            '<div class="eyebrow-row"><span class="badge danger">主推 · 全真模考</span><span class="badge neutral">满分 100 分</span><span class="badge success">60 分及格</span><span class="badge primary">优先未做题</span></div>' +
            '<h2>100 题全真综合模考（90 分钟）</h2>' +
            '<p>从 <strong>' + allQs.length + ' 题大题库</strong>中严格按人社部考纲权重随机组卷：<strong>模块一 10 + 模块二 20 + 模块三 30 + 模块四 20 + 模块五 20 = 100 题</strong>，并自动<strong>优先从未刷过的题里抽</strong>（连刷 3 套全真卷几乎零重复）；每题 1 分，限时 90 分钟，交卷后按 5 大模块分维度展示得分率并标出最薄弱模块。</p>' +
            '<div class="weight-pill-row">' + breakdownChips + '</div>' +
            compLatestHtml +
          '</div>' +
          '<div class="mock-hero-action">' +
            '<button type="button" class="btn btn-primary btn-block mock-start-btn" data-qe-action="start-comprehensive-mock">开始 100 题全真模考</button>' +
            '<span class="muted-small">优先未做题 · 整卷交卷 · 错题自动汇总进错题本</span>' +
          '</div>' +
        '</div>' +
      '</article>' +
      '<section class="card quiz-picker-card">' +
        '<div class="card-head-row"><h3>按模块专项刷题</h3><span class="muted-small">模块（' + allQs.length + ' 题）· 题型 · 只刷未做题 · 每次抽 15/20 题</span></div>' +
        '<div class="picker-row"><span class="picker-label">模块范围</span><div class="filter-chip-row">' + moduleChips + '</div></div>' +
        '<div class="picker-row"><span class="picker-label">题型过滤</span><div class="filter-chip-row">' + typeChips +
          '<button type="button" class="filter-chip toggle-chip' + (landing.unansweredOnly ? ' is-active' : '') + '" data-qe-action="toggle-unanswered" aria-pressed="' + (landing.unansweredOnly ? 'true' : 'false') + '">' +
          (landing.unansweredOnly ? '✓ 只刷未做题' : '只刷未做题') + '</button></div></div>' +
        '<div class="picker-row"><span class="picker-label">每次题量</span><div class="filter-chip-row">' +
          '<button type="button" class="filter-chip' + (sampleSize === 'all' ? ' is-active' : '') + '" data-qe-action="set-sample" data-sample="all">全量刷（' + filtered.length + ' 题）</button>' +
          '<button type="button" class="filter-chip' + (sampleSize === '15' ? ' is-active' : '') + '" data-qe-action="set-sample" data-sample="15">每次抽 15 题小测</button>' +
          '<button type="button" class="filter-chip' + (sampleSize === '20' ? ' is-active' : '') + '" data-qe-action="set-sample" data-sample="20">每次抽 20 题小测</button>' +
        '</div></div>' +
        '<div class="filter-summary">' + filterSummary + '</div>' +
        '<div class="picker-actions">' +
          '<button type="button" class="btn btn-primary" data-qe-action="start-practice"' + (filtered.length ? '' : ' disabled') + '>' +
            (willSample ? '开始随机抽 ' + sampleN + ' 题小测' : '开始逐题闯关（' + filtered.length + ' 题）') + '</button>' +
          '<button type="button" class="btn btn-secondary" data-qe-action="start-module-mock"' + (filtered.length ? '' : ' disabled') + '>开始模块限时测验（' + filtered.length + ' 题 · ' + moduleMockMinutes + ' 分钟）</button>' +
        '</div>' +
        '<p class="muted-small picker-hint">逐题闯关 / 小测：提交当题立即出对错与 4 段式解析（底部联动考点图解）；每次抽 15/20 题小测更适合小步快跑、降低心理压力；模块限时测验：整卷倒计时、统一交卷，按总题数折算 100 分制并统计分模块得分率。</p>' +
      '</section>' +
      '<div class="quiz-secondary-grid">' +
        '<div class="card quick-card">' +
          '<div class="card-head-row"><h3>跨模块错题本</h3><span class="badge ' + (wrongIds.length ? 'danger' : 'success') + '">' + (wrongIds.length ? wrongIds.length + ' 题待攻克' : '暂无错题') + '</span></div>' +
          '<p>全部 5 大模块答错的题都会自动收录；可按模块筛选、一键重刷，重做正确后移出错题本并标为已掌握。' + (stats.recoveredWrong ? ' 当前有 ' + stats.recoveredWrong + ' 题已重做正确，等待移出。' : '') + '</p>' +
          '<div class="btn-row">' + wrongButtons + '<a class="btn btn-ghost btn-sm" href="#wrong">打开错题本</a></div>' +
        '</div>' +
        '<div class="card quick-card">' +
          '<div class="card-head-row"><h3>收藏夹专项</h3><span class="badge ' + (favoriteIds.length ? 'primary' : 'neutral') + '">' + (favoriteIds.length ? favoriteIds.length + ' 题已收藏' : '暂无收藏') + '</span></div>' +
          '<p>刷题时点击右上角“☆ 收藏”即可标记跨模块重点题，集中练习高频易错考点。</p>' +
          '<div class="btn-row">' + favButtons + '<a class="btn btn-ghost btn-sm" href="#wrong">查看收藏夹</a></div>' +
        '</div>' +
        '<div class="card quick-card mock-history-card">' +
          '<div class="card-head-row"><h3>最近模考记录</h3><span class="muted-small">最多保留 20 次</span></div>' +
          renderMockHistoryList(history) +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ==================== 渲染：成绩与解析回顾 ==================== */

  function resultTitle() {
    var r = session.result;
    if (session.mode === 'mock') {
      if (session.mockKind === 'comprehensive') {
        return r.passed ? '100 题模考达标，节奏稳住！' : '距 60 分及格线还差一点，按模块补薄弱项！';
      }
      return r.passed ? '模块限时测验达标，保持手感！' : '还差一点，重点补错题！';
    }
    if (r.unansweredIds.length > 0) return '已结束本次作答';
    if (r.correctCount === r.total) {
      return r.total === 1 ? '单题重做正确！' : '全部答对，状态在线！';
    }
    if (session.mode === 'review') return '本次重刷完成';
    return '练习完成，错题已收录';
  }

  function renderTagStats(byTag, note) {
    if (!byTag || !byTag.length) {
      return '<div class="empty-mini">暂无可统计的考点数据。</div>';
    }
    var rows = '';
    for (var i = 0; i < byTag.length; i++) {
      var t = byTag[i];
      var rate = Math.max(0, Math.min(100, Number(t.rate) || 0));
      var tone = rate >= 80 ? 'is-good' : (rate >= 60 ? 'is-mid' : 'is-low');
      rows += '<div class="tag-stat-row">' +
        '<div class="tag-stat-head"><span class="tag-name">' + esc(t.tag) + '</span>' +
        '<span class="tag-num">' + t.correct + ' / ' + t.base + ' · ' + Number(t.rate).toFixed(1) + '%</span></div>' +
        '<div class="progress"><div class="progress-inner ' + tone + '" style="width:' + rate + '%"></div></div>' +
      '</div>';
    }
    return '<div class="tag-stat-list">' + rows + '</div>' +
      (note ? '<p class="muted-small tag-note">' + esc(note) + '</p>' : '');
  }

  function weakestOf(byModule) {
    if (!byModule || !byModule.length) return null;
    var min = byModule[0];
    for (var i = 1; i < byModule.length; i++) {
      if (byModule[i].rate < min.rate) min = byModule[i];
    }
    return min;
  }

  function renderModuleBreakdown(r) {
    var list = r.byModule || [];
    if (!list.length) return '';
    var reg = getRegistry();
    var weakest = weakestOf(list);
    var isComp = session.mockKind === 'comprehensive';
    var rows = '';
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      var bank = reg.getBank(m.moduleId);
      var rate = Math.max(0, Math.min(100, Number(m.rate) || 0));
      var tone = rate >= 80 ? 'is-good' : (rate >= 60 ? 'is-mid' : 'is-low');
      var isWeak = weakest && m.moduleId === weakest.moduleId && list.length > 1;
      rows += '<div class="module-stat-row' + (isWeak ? ' is-weakest' : '') + '">' +
        '<div class="tag-stat-head">' +
          '<span class="tag-name">' + esc(moduleLabel(m.moduleId)) + ' · ' + esc(m.shortTitle || '') +
            (bank ? ' <span class="weight-chip">权重 ' + esc(bank.weight) + '</span>' : '') +
            (isWeak ? ' <span class="badge danger">薄弱优先补</span>' : '') +
          '</span>' +
          '<span class="tag-num">' + m.correct + ' / ' + m.base + ' 题 · 得分率 ' + Number(m.rate).toFixed(1) + '%</span>' +
        '</div>' +
        '<div class="progress"><div class="progress-inner ' + tone + '" style="width:' + rate + '%"></div></div>' +
      '</div>';
    }
    var note = isComp
      ? '按人社部权重组卷：模块一 10 + 模块二 20 + 模块三 30 + 模块四 20 + 模块五 20 = 100 题 / 100 分；得分率 = 模块答对题数 ÷ 该模块题数。'
      : '按本卷各模块题数统计得分率，未作答按错误计分。';
    return '<div class="card module-breakdown-card">' +
      '<div class="card-head-row"><h3>5 大模块分维度得分率</h3><span class="muted-small">' +
        (isComp ? '100 题全真综合模考 · 90 分钟' : '模块限时测验') + '</span></div>' +
      '<div class="tag-stat-list">' + rows + '</div>' +
      '<p class="muted-small tag-note">' + esc(note) + '</p>' +
    '</div>';
  }

  function renderReviewSection() {
    var r = session.result;
    var qs = session.questions;
    var ids = session.mode === 'mock' ? r.wrongIds : r.incorrectIds;
    var reviewQs = [];
    for (var i = 0; i < qs.length; i++) {
      if (ids.indexOf(qs[i].id) !== -1) reviewQs.push(qs[i]);
    }
    if (!reviewQs.length) {
      var extra = '';
      if (r.unansweredIds.length > 0 && session.mode !== 'mock') {
        extra = '<p>另有 ' + r.unansweredIds.length + ' 题未作答，可点击“继续作答剩余题目”补齐后再查看解析。</p>';
      }
      return '<div class="card result-review-card all-correct">' +
        '<div class="review-empty-icon">✓</div>' +
        '<h3>本次没有错题</h3>' +
        (extra || '<p>答得漂亮！可以把本次报告复制给教练，或直接挑战 100 题全真综合模考。</p>') +
      '</div>';
    }

    var items = '';
    for (var j = 0; j < reviewQs.length; j++) {
      var q = reviewQs[j];
      var a = session.answers[q.id];
      var answered = !!(a && a.answered);
      var selected = answered ? (a.selected || []) : [];
      items += '<details class="review-item">' +
        '<summary>' +
          '<span class="review-qid">' + esc(shortId(q)) + '</span>' +
          '<span class="badge module-badge module-' + esc(q.moduleId || 'm3') + '">' + esc(moduleLabel(q.moduleId)) + '</span>' +
          '<span class="review-tag">' + esc(q.tag) + '</span>' +
          '<span class="review-meta">你的答案：' + esc(answered ? keysText(selected) : '未作答') + ' · 正确答案：' + esc(keysText(q.answer)) + '</span>' +
          '<span class="badge ' + (answered ? 'danger' : 'warning') + '">' + (answered ? '错误' : '未作答') + '</span>' +
        '</summary>' +
        '<div class="review-body">' +
          '<p class="review-stem">' + esc(q.stem) + '</p>' +
          '<div class="options options-static">' + renderStaticOptions(q, selected) + '</div>' +
          renderExplanation(q) +
        '</div>' +
      '</details>';
    }

    var note = '';
    if (session.mode !== 'mock' && r.unansweredIds.length > 0) {
      note = '<p class="review-note">另有 ' + r.unansweredIds.length + ' 题未作答（' + esc(r.unansweredIds.join('、')) + '），可点击“继续作答剩余题目”完成后再查看解析。</p>';
    }
    return '<div class="card result-review-card">' +
      '<div class="card-head-row"><h3>错题与解析回顾（' + reviewQs.length + ' 题）</h3><span class="muted-small">点击题目展开 4 段式解析</span></div>' +
      note +
      '<div class="review-list">' + items + '</div>' +
    '</div>';
  }

  function renderResult() {
    var r = session.result;
    var reviewIds = reviewIdsOfResult();
    var isMock = session.mode === 'mock';
    var isReview = session.mode === 'review';
    var isComp = isMock && session.mockKind === 'comprehensive';

    var desc = '';
    if (isMock) {
      desc = (isComp ? '100 题全真综合模考' : '模块限时测验') + '得分 ' + r.score.toFixed(1) + ' / 100' +
        (isComp ? '（每题 1 分）' : '（按本卷总题数折算）') + '，及格线 ' + r.passScore + ' 分；答对 ' +
        r.correctCount + ' / ' + r.total + ' 题，用时 ' + storage.formatDuration(r.durationSec) + '。';
    } else {
      desc = '本次共 ' + r.total + ' 题，已答 ' + r.answeredCount + ' 题，答对 ' + r.correctCount + ' 题' +
        (r.unansweredIds.length ? '，未作答 ' + r.unansweredIds.length + ' 题' : '') + '，用时 ' + storage.formatDuration(r.durationSec) + '。';
    }

    var badges = '';
    if (isMock) {
      badges += '<span class="badge ' + (r.passed ? 'success' : 'danger') + '">' + (r.passed ? '✓ 达到 ' + r.passScore + ' 分及格线' : '未达 ' + r.passScore + ' 分及格线') + '</span>';
    } else {
      var tone = r.accuracy >= 80 ? 'success' : (r.accuracy >= 60 ? 'warning' : 'danger');
      badges += '<span class="badge ' + tone + '">正确率 ' + r.accuracy.toFixed(1) + '%</span>';
    }
    if (r.timedOut) badges += '<span class="badge warning">倒计时结束自动交卷</span>';
    badges += '<span class="badge neutral">用时 ' + storage.formatDuration(r.durationSec) + '</span>';
    if (r.wrongIds.length) {
      badges += '<span class="badge danger">错题已自动汇总进错题本（' + r.wrongIds.length + ' 题）</span>';
    }

    var suggestion = '';
    if (isMock) {
      var weak = weakestOf(r.byModule);
      if (isComp) {
        if (r.passed) {
          suggestion = '总分达到 60 分及格线。' + (weak
            ? '本次最薄弱模块是「' + moduleLabel(weak.moduleId) + ' · ' + weak.shortTitle + '」（得分率 ' + Number(weak.rate).toFixed(1) + '%），建议先重刷该模块错题并回知识图谱补考点，再隔天二刷 100 题模考。'
            : '建议把本次错题全部重刷并移出错题本，保持手感。');
        } else {
          suggestion = '总分未达 60 分及格线。' + (weak
            ? '最低分模块是「' + moduleLabel(weak.moduleId) + ' · ' + weak.shortTitle + '」（得分率 ' + Number(weak.rate).toFixed(1) + '%），请优先逐题重做本次错题、回看知识图谱对应考点，再二刷 100 题模考。'
            : '建议先逐题重做本次错题，再回看知识图谱补齐考点。');
        }
      } else {
        suggestion = r.passed
          ? '模块限时测验达标。建议把本次错题全部重刷并移出错题本，再挑战 100 题全真综合模考检验整卷节奏。'
          : '建议先逐题重做本次错题，回到知识图谱补齐对应考点，再重测本模块。';
      }
    } else if (r.unansweredIds.length > 0) {
      suggestion = '本次有未作答题目，可继续作答补齐，或重刷已答错题。错题已自动收入错题本。';
    } else if (reviewIds.length > 0) {
      suggestion = '错题已自动收入错题本。先看解析理解易错坑，再重刷本次错题；答对后可一键移出错题本并标为已掌握。';
    } else {
      suggestion = '本次已答题目全部正确。建议前往知识图谱抽查口诀，或直接挑战 100 题全真综合模考检验整卷节奏。';
    }

    var tagNote = isMock && r.unansweredIds.length > 0
      ? '按本卷题数统计，未作答计错'
      : '按本卷各考点题数统计';

    var resumeBtn = (!isMock && r.unansweredIds.length > 0)
      ? '<button type="button" class="btn btn-primary" data-qe-action="resume-session">继续作答剩余 ' + r.unansweredIds.length + ' 题</button>'
      : '';
    var reviewWrongBtn = reviewIds.length > 0
      ? '<button type="button" class="btn ' + (resumeBtn ? 'btn-secondary' : 'btn-primary') + '" data-qe-action="review-wrong">重刷本次错题（' + reviewIds.length + ' 题）</button>'
      : '';
    var retryLabel;
    if (isMock) retryLabel = isComp ? '再做一次 100 题全真模考' : '再做一次模块限时测验';
    else if (isReview) retryLabel = session.questions.length === 1 ? '再做一次本题' : '再做一次本次题组';
    else retryLabel = '再练一次本组题（' + session.questions.length + ' 题）';
    var retryBtn = '<button type="button" class="btn btn-secondary" data-qe-action="retry-session">' + retryLabel + '</button>';
    var returnBtn = isReview
      ? '<button type="button" class="btn btn-secondary" data-qe-action="go-wrongbook">返回错题本 / 收藏夹</button>'
      : '';

    var breakdownHtml = isMock ? renderModuleBreakdown(r) : '';

    return '<div class="result-shell" id="quizRoot">' +
      '<div class="result-hero card">' +
        '<div class="score-ring" style="--pct:' + r.score + '">' +
          '<div class="score-ring-inner"><strong>' + r.score.toFixed(1) + '</strong><span>分</span></div>' +
        '</div>' +
        '<div class="result-hero-body">' +
          '<div class="eyebrow-row"><span class="eyebrow">' + esc(modeBadgeText()) + ' · 成绩报告</span><span class="eyebrow pill-soft">' + esc(session.title) + '</span></div>' +
          '<h1>' + esc(resultTitle()) + '</h1>' +
          '<p class="result-desc">' + esc(desc) + '</p>' +
          '<div class="result-badges">' + badges + '</div>' +
          '<div class="btn-row result-top-actions">' +
            '<button type="button" class="btn btn-primary" data-qe-action="copy-report">复制刷题报告（发给教练）</button>' +
            '<button type="button" class="btn btn-ghost" data-qe-action="go-home">返回刷题大厅</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="result-stats-grid">' +
        '<div class="stat-tile"><span>答对</span><strong>' + r.correctCount + '<small> / ' + r.total + '</small></strong></div>' +
        '<div class="stat-tile"><span>答错（已答）</span><strong>' + r.incorrectIds.length + '<small> 题</small></strong></div>' +
        '<div class="stat-tile"><span>未作答</span><strong>' + r.unansweredIds.length + '<small> 题</small></strong></div>' +
        '<div class="stat-tile"><span>正确率（已答）</span><strong>' + r.accuracy.toFixed(1) + '<small> %</small></strong></div>' +
      '</div>' +
      breakdownHtml +
      '<div class="card tag-stats-card">' +
        '<div class="card-head-row"><h3>考点正确率统计</h3><span class="muted-small">' + esc(tagNote) + '</span></div>' +
        renderTagStats(r.byTag, '') +
      '</div>' +
      renderReviewSection() +
      '<div class="card result-next-card">' +
        '<div class="card-head-row"><h3>下一步建议</h3></div>' +
        '<p>' + esc(suggestion) + '</p>' +
        '<div class="btn-row">' + resumeBtn + reviewWrongBtn + retryBtn + returnBtn +
          '<button type="button" class="btn btn-ghost" data-qe-action="copy-report">复制报告</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ==================== 主渲染与事件 ==================== */

  function paint() {
    if (!rootEl) return;
    if (!session) {
      rootEl.innerHTML = renderLanding();
      return;
    }
    if (session.result) {
      rootEl.innerHTML = renderResult();
      return;
    }
    rootEl.innerHTML = renderActive();
    if (session.mode === 'mock' && session.deadline) {
      var remain = Math.max(0, Math.ceil((session.deadline - Date.now()) / 1000));
      updateTimerDom(remain);
    }
  }

  function applyQueryModule(moduleId) {
    var reg = getRegistry();
    if (moduleId !== 'all' && !reg.getBank(moduleId)) return;
    landing.moduleId = moduleId;
    var baseQs = baseQuestionsOf(moduleId);
    var counts = countTypes(baseQs);
    if (landing.typeFilter !== 'all' && !counts[landing.typeFilter]) landing.typeFilter = 'all';
  }

  function render(container) {
    rootEl = container;
    var query = readHashQuery();

    if (query.module) {
      if (session && !session.result && session.moduleId && session.moduleId !== query.module) {
        var okSwitch = global.confirm('当前有其他模块的练习进度，切换到目标模块将返回刷题大厅（已提交记录会保留），是否继续？');
        if (okSwitch) {
          stopTicker();
          session = null;
          applyQueryModule(query.module);
        }
      } else if (!session || session.result) {
        if (session && session.result) {
          session = null;
        }
        applyQueryModule(query.module);
      }
    }
    if (query.type) landing.typeFilter = query.type;
    if (query.unanswered === '1') landing.unansweredOnly = true;
    if (query.sample) landing.sampleSize = query.sample;

    if (query.mock === '100' || query.mock === 'comprehensive') {
      var canStart = true;
      if (session && !session.result) {
        canStart = !!global.confirm('当前有进行中的练习，开始 100 题全真模考将放弃当前进度（已提交记录保留），是否继续？');
      }
      if (canStart) {
        startComprehensiveMock();
        return;
      }
    }

    if (session && session.mode === 'mock' && !session.result && session.deadline && Date.now() >= session.deadline) {
      stopTicker();
      submitMock(true);
      return;
    }
    paint();
    if (session && session.mode === 'mock' && !session.result) startTicker();
  }

  function onLeave() {
    rootEl = null;
  }

  function handleAction(action, btn) {
    var q, idx, ids;
    switch (action) {
      case 'set-module':
        applyQueryModule(btn.getAttribute('data-module') || 'all');
        if (rootEl) paint();
        break;
      case 'set-type':
        landing.typeFilter = btn.getAttribute('data-type') || 'all';
        if (rootEl) paint();
        break;
      case 'toggle-unanswered':
        landing.unansweredOnly = !landing.unansweredOnly;
        if (rootEl) paint();
        break;
      case 'set-sample':
        var sample = btn.getAttribute('data-sample') || 'all';
        landing.sampleSize = (sample === '15' || sample === '20') ? sample : 'all';
        if (rootEl) paint();
        break;
      case 'start-practice':
        startPractice();
        break;
      case 'start-module-mock':
        startModuleMock();
        break;
      case 'start-comprehensive-mock':
        startComprehensiveMock();
        break;
      case 'start-wrong':
        ids = storage.getWrongQuestionIds();
        if (!ids.length) {
          notify('当前错题本是空的，先做一组练习吧', 'info');
          break;
        }
        startReview(ids, { origin: 'wrong', title: '错题本重刷' });
        break;
      case 'start-favorites':
        ids = storage.getFavoriteIds();
        if (!ids.length) {
          notify('收藏夹还是空的，刷题时点击“☆ 收藏”即可加入', 'info');
          break;
        }
        startReview(ids, { origin: 'favorite', title: '收藏夹专项练习' });
        break;
      case 'select-option':
        selectOption(btn.getAttribute('data-qid'), btn.getAttribute('data-key'));
        break;
      case 'submit-answer':
        submitCurrentAnswer();
        break;
      case 'next-question':
        goNext();
        break;
      case 'prev-question':
        goPrev();
        break;
      case 'jump':
        idx = parseInt(btn.getAttribute('data-index'), 10);
        if (!isNaN(idx) && session && session.questions.length) {
          session.index = Math.max(0, Math.min(session.questions.length - 1, idx));
          if (rootEl) paint();
          scrollTop();
        }
        break;
      case 'favorite':
        toggleFavorite(btn.getAttribute('data-qid'));
        break;
      case 'master-current':
        markCurrentMastered();
        break;
      case 'copy-report':
        copyReport();
        break;
      case 'exit-session':
        exitSession();
        break;
      case 'finish-practice':
        finishImmediate(false);
        break;
      case 'submit-mock':
        confirmSubmitMock();
        break;
      case 'resume-session':
        resumeSession();
        break;
      case 'review-wrong':
        reviewWrongFromResult();
        break;
      case 'retry-session':
        retrySession();
        break;
      case 'go-home':
        goHome();
        break;
      case 'go-wrongbook':
        goWrongbook();
        break;
      case 'open-map-node':
        var nid = btn.getAttribute('data-node-id');
        var nmod = btn.getAttribute('data-module') || '';
        if (nid) {
          var mapHash = '#map?module=' + encodeURIComponent(nmod) + '&node=' + encodeURIComponent(nid);
          if (global.location.hash === mapHash && AI_PREP.app && typeof AI_PREP.app.renderRoute === 'function') {
            AI_PREP.app.renderRoute();
          } else {
            global.location.hash = mapHash;
          }
        }
        break;
      default:
        break;
    }
  }

  function onDocumentClick(e) {
    if (!rootEl) return;
    var target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    var btn = target.closest('[data-qe-action]');
    if (!btn || !rootEl.contains(btn)) return;
    if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
    handleAction(btn.getAttribute('data-qe-action'), btn);
    try { btn.blur(); } catch (err) { /* ignore */ }
  }

  function onDocumentKeydown(e) {
    if (!doc) return;
    var reportModal = doc.getElementById('qeReportModal');
    if (reportModal && e.key === 'Escape') {
      if (reportModal.parentNode) reportModal.parentNode.removeChild(reportModal);
      return;
    }
    if (!rootEl || !session) return;
    if (!doc.getElementById('quizRoot')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (session.result) return;

    var key = e.key || '';
    if (key === 'Enter') {
      if (t && (t.tagName === 'BUTTON' || t.tagName === 'A')) return;
      e.preventDefault();
      if (session.mode === 'mock') {
        goNext();
      } else {
        var q = currentQuestion();
        if (!q) return;
        if (!session.answers[q.id]) submitCurrentAnswer();
        else goNext();
      }
      return;
    }
    if (key.length !== 1) return;
    var letter = key.toUpperCase();
    if (letter < 'A' || letter > 'E') return;
    var q2 = currentQuestion();
    if (!q2) return;
    var valid = false;
    for (var i = 0; i < q2.options.length; i++) {
      if (q2.options[i].key === letter) { valid = true; break; }
    }
    if (!valid) return;
    e.preventDefault();
    selectOption(q2.id, letter);
    return;
  }

  if (doc) {
    doc.addEventListener('click', onDocumentClick);
    doc.addEventListener('keydown', onDocumentKeydown);
  }

  AI_PREP.quizEngine = {
    render: render,
    onLeave: onLeave,
    startPractice: startPractice,
    startModuleMock: startModuleMock,
    startComprehensiveMock: startComprehensiveMock,
    startMock: startComprehensiveMock,
    startReview: startReview,
    openQuestion: openQuestion,
    _landing: landing,
    _readHashQuery: readHashQuery,
    _buildResult: buildResult
  };
})(window);
