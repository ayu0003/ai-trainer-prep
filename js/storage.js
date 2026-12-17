/*
 * localStorage 状态管理 + JSON 备份导入/导出 + 跨设备同步码 + 刷题报告文本生成
 * 存储 key 保持 ai_trainer_l3_state（前缀 ai_trainer_l3_），兼容旧版记录并平滑迁移。
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};

  var PREFIX = 'ai_trainer_l3_';
  var STATE_KEY = PREFIX + 'state';
  var DEFAULT_EXAM_DATE = '2027-01-15';
  var SCHEMA_VERSION = 2;
  var SYNC_PREFIX = 'AIP1:';
  var state = null;

  /* ---------------- 基础工具 ---------------- */

  function detectSystemTheme() {
    try {
      if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch (e) { /* ignore */ }
    return 'light';
  }

  function isValidDateString(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    var parts = str.split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    var dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function parseDateOnly(str) {
    var parts = str.split('-');
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  }

  function formatDateOnly(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function formatDateTime(ts) {
    var d = ts ? new Date(ts) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function formatDuration(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return pad2(m) + ':' + pad2(r);
  }

  function toNonNegInt(v, fallback) {
    var n = Number(v);
    if (!isFinite(n) || n < 0) return fallback;
    return Math.floor(n);
  }

  function toTimestamp(v, fallback) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return fallback;
    return n;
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

  function getAllBankQuestions() {
    if (AI_PREP.registry && Array.isArray(AI_PREP.registry.allQuestions) && AI_PREP.registry.allQuestions.length) {
      return AI_PREP.registry.allQuestions;
    }
    if (Array.isArray(AI_PREP.allQuestions) && AI_PREP.allQuestions.length) {
      return AI_PREP.allQuestions;
    }
    var quiz = AI_PREP.module3Quiz;
    return quiz && Array.isArray(quiz.questions) ? quiz.questions : [];
  }

  function getQuestionMap() {
    if (AI_PREP.questionById && Object.keys(AI_PREP.questionById).length) {
      return AI_PREP.questionById;
    }
    var map = {};
    var qs = getAllBankQuestions();
    for (var i = 0; i < qs.length; i++) map[qs[i].id] = qs[i];
    return map;
  }

  function questionOrderIndex() {
    var map = {};
    var qs = getAllBankQuestions();
    for (var i = 0; i < qs.length; i++) map[qs[i].id] = i;
    return map;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function moduleLabel(moduleId) {
    if (moduleId === 'm1') return '模块一';
    if (moduleId === 'm2') return '模块二';
    if (moduleId === 'm3') return '模块三';
    if (moduleId === 'm4') return '模块四';
    if (moduleId === 'm5') return '模块五';
    return String(moduleId || '');
  }

  /* ---------------- 默认状态与清洗 ---------------- */

  function createDefaultState() {
    return {
      version: SCHEMA_VERSION,
      examDate: DEFAULT_EXAM_DATE,
      theme: detectSystemTheme(),
      answers: {},
      wrong: {},
      favorites: [],
      mastered: {},
      mockHistory: [],
      practicalChecklist: {},
      practicalDrills: {}
    };
  }

  function sanitizeAnswerRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    return {
      attempts: toNonNegInt(raw.attempts, 0),
      correctCount: toNonNegInt(raw.correctCount, 0),
      wrongCount: toNonNegInt(raw.wrongCount, 0),
      lastCorrect: !!raw.lastCorrect,
      lastAnswer: normalizeKeys(raw.lastAnswer),
      lastAt: toTimestamp(raw.lastAt, 0),
      lastMode: typeof raw.lastMode === 'string' ? raw.lastMode : ''
    };
  }

  function sanitizeWrongRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var now = Date.now();
    return {
      wrongCount: Math.max(1, toNonNegInt(raw.wrongCount, 1)),
      addedAt: toTimestamp(raw.addedAt, now),
      lastWrongAt: toTimestamp(raw.lastWrongAt, toTimestamp(raw.lastAt, now)),
      lastAt: toTimestamp(raw.lastAt, toTimestamp(raw.lastWrongAt, now)),
      recovered: !!raw.recovered,
      recoveredAt: raw.recovered ? toTimestamp(raw.recoveredAt, 0) : 0
    };
  }

  function sanitizeByTag(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    var out = {};
    var keys = Object.keys(raw);
    for (var i = 0; i < keys.length; i++) {
      var item = raw[keys[i]];
      if (!item || typeof item !== 'object') continue;
      out[keys[i]] = {
        correct: toNonNegInt(item.correct, 0),
        base: toNonNegInt(item.base, 0),
        rate: Number(item.rate) || 0
      };
    }
    return out;
  }

  function sanitizeByModule(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      if (!item || typeof item !== 'object') continue;
      out.push({
        moduleId: String(item.moduleId || ''),
        shortTitle: String(item.shortTitle || ''),
        total: toNonNegInt(item.total, 0),
        answered: toNonNegInt(item.answered, 0),
        correct: toNonNegInt(item.correct, 0),
        wrong: toNonNegInt(item.wrong, 0),
        base: toNonNegInt(item.base, toNonNegInt(item.total, 0)),
        rate: Math.round((Number(item.rate) || 0) * 10) / 10
      });
    }
    return out;
  }

  function sanitizeMockRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var total = Math.max(1, toNonNegInt(raw.total, 15));
    var correct = Math.min(total, toNonNegInt(raw.correctCount, 0));
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : 'mock-' + Date.now(),
      date: typeof raw.date === 'string' ? raw.date : new Date().toISOString(),
      kind: typeof raw.kind === 'string' && raw.kind ? raw.kind : 'module',
      title: typeof raw.title === 'string' ? raw.title : '',
      score: Math.round(Math.max(0, Math.min(100, Number(raw.score) || 0)) * 10) / 10,
      total: total,
      correctCount: correct,
      answeredCount: Math.min(total, toNonNegInt(raw.answeredCount, correct)),
      durationSec: toNonNegInt(raw.durationSec, 0),
      timedOut: !!raw.timedOut,
      byTag: sanitizeByTag(raw.byTag),
      byModule: sanitizeByModule(raw.byModule)
    };
  }

  function sanitizeState(raw) {
    var base = createDefaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

    if (isValidDateString(raw.examDate)) base.examDate = raw.examDate;
    if (raw.theme === 'light' || raw.theme === 'dark') base.theme = raw.theme;

    if (raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers)) {
      Object.keys(raw.answers).forEach(function (qid) {
        if (!qid) return;
        var rec = sanitizeAnswerRecord(raw.answers[qid]);
        if (rec) base.answers[qid] = rec;
      });
    }

    if (raw.wrong && typeof raw.wrong === 'object' && !Array.isArray(raw.wrong)) {
      Object.keys(raw.wrong).forEach(function (qid) {
        if (!qid) return;
        var rec = sanitizeWrongRecord(raw.wrong[qid]);
        if (rec) base.wrong[qid] = rec;
      });
    }

    if (Array.isArray(raw.favorites)) {
      raw.favorites.forEach(function (qid) {
        if (typeof qid === 'string' && qid && base.favorites.indexOf(qid) === -1) {
          base.favorites.push(qid);
        }
      });
    }

    if (raw.mastered && typeof raw.mastered === 'object' && !Array.isArray(raw.mastered)) {
      Object.keys(raw.mastered).forEach(function (qid) {
        if (!qid) return;
        var v = raw.mastered[qid];
        if (v) {
          base.mastered[qid] = typeof v === 'number' ? toTimestamp(v, Date.now()) : Date.now();
        }
      });
    }

    if (Array.isArray(raw.mockHistory)) {
      raw.mockHistory.slice(0, 50).forEach(function (item) {
        var rec = sanitizeMockRecord(item);
        if (rec) base.mockHistory.push(rec);
      });
    }

    if (raw.practicalChecklist && typeof raw.practicalChecklist === 'object' && !Array.isArray(raw.practicalChecklist)) {
      Object.keys(raw.practicalChecklist).forEach(function (cid) {
        if (!cid) return;
        var v = raw.practicalChecklist[cid];
        if (v) base.practicalChecklist[cid] = typeof v === 'number' ? toTimestamp(v, Date.now()) : Date.now();
      });
    }

    if (raw.practicalDrills && typeof raw.practicalDrills === 'object' && !Array.isArray(raw.practicalDrills)) {
      Object.keys(raw.practicalDrills).forEach(function (qid) {
        if (!qid) return;
        var rec = sanitizeAnswerRecord(raw.practicalDrills[qid]);
        if (rec) base.practicalDrills[qid] = rec;
      });
    }

    return base;
  }

  /* ---------------- 持久化 ---------------- */

  function notify() {
    try {
      if (global.document && typeof global.CustomEvent === 'function') {
        global.document.dispatchEvent(new global.CustomEvent('ai-prep:state-changed'));
      }
    } catch (e) { /* ignore */ }
  }

  function load() {
    if (state) return state;
    try {
      var rawText = global.localStorage.getItem(STATE_KEY);
      if (rawText) {
        state = sanitizeState(JSON.parse(rawText));
      } else {
        state = createDefaultState();
      }
    } catch (e) {
      state = createDefaultState();
    }
    return state;
  }

  function save() {
    var ok = false;
    try {
      global.localStorage.setItem(STATE_KEY, JSON.stringify(state));
      ok = true;
    } catch (e) {
      ok = false;
    }
    notify();
    return ok;
  }

  function getState() {
    return load();
  }

  /* ---------------- 主题与考试日期 ---------------- */

  function setTheme(theme) {
    if (theme !== 'light' && theme !== 'dark') return getState().theme;
    getState().theme = theme;
    save();
    return theme;
  }

  function getExamDate() {
    return getState().examDate;
  }

  function setExamDate(dateStr) {
    var value = typeof dateStr === 'string' ? dateStr.trim() : '';
    if (!isValidDateString(value)) return false;
    getState().examDate = value;
    save();
    return true;
  }

  function getCountdown() {
    var examDate = getExamDate();
    var target = parseDateOnly(examDate);
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diffMs = target.getTime() - today.getTime();
    var days = Math.round(diffMs / 86400000);
    var weeks = Math.floor(Math.abs(days) / 7);
    return {
      examDate: examDate,
      days: days,
      weeks: weeks,
      passed: days < 0,
      isToday: days === 0
    };
  }

  /* ---------------- 答题、错题本、收藏、掌握 ---------------- */

  function recordAnswer(question, selectedKeys, isCorrect, mode) {
    if (!question || !question.id) return null;
    var st = load();
    var qid = question.id;
    var now = Date.now();
    var keys = normalizeKeys(selectedKeys);
    var correct = !!isCorrect;

    var ans = st.answers[qid] || {
      attempts: 0,
      correctCount: 0,
      wrongCount: 0,
      lastCorrect: false,
      lastAnswer: [],
      lastAt: 0,
      lastMode: ''
    };
    ans.attempts += 1;
    if (correct) ans.correctCount += 1;
    else ans.wrongCount += 1;
    ans.lastCorrect = correct;
    ans.lastAnswer = keys;
    ans.lastAt = now;
    ans.lastMode = mode || '';
    st.answers[qid] = ans;

    if (!correct) {
      var oldWrong = st.wrong[qid];
      st.wrong[qid] = {
        wrongCount: oldWrong ? oldWrong.wrongCount + 1 : 1,
        addedAt: oldWrong ? oldWrong.addedAt : now,
        lastWrongAt: now,
        lastAt: now,
        recovered: false,
        recoveredAt: 0
      };
      if (st.mastered[qid]) delete st.mastered[qid];
    } else if (st.wrong[qid]) {
      /* 重做正确后先保留在错题本，等待用户一键“移出错题本（标为已掌握）” */
      st.wrong[qid].recovered = true;
      st.wrong[qid].recoveredAt = now;
      st.wrong[qid].lastAt = now;
    }

    save();
    return ans;
  }

  function markMastered(qid) {
    if (!qid) return false;
    var st = load();
    delete st.wrong[qid];
    st.mastered[qid] = Date.now();
    save();
    return true;
  }

  function unmarkMastered(qid) {
    if (!qid) return false;
    var st = load();
    delete st.mastered[qid];
    save();
    return true;
  }

  function toggleFavorite(qid) {
    if (!qid) return false;
    var st = load();
    var idx = st.favorites.indexOf(qid);
    if (idx === -1) st.favorites.push(qid);
    else st.favorites.splice(idx, 1);
    save();
    return idx === -1;
  }

  function isFavorite(qid) {
    return load().favorites.indexOf(qid) !== -1;
  }

  function isMastered(qid) {
    return !!load().mastered[qid];
  }

  function getWrongRecord(qid) {
    return load().wrong[qid] || null;
  }

  function sortByBankOrder(ids) {
    var order = questionOrderIndex();
    return ids.slice().sort(function (a, b) {
      var ia = typeof order[a] === 'number' ? order[a] : 9999;
      var ib = typeof order[b] === 'number' ? order[b] : 9999;
      return ia - ib;
    });
  }

  function getWrongQuestionIds() {
    var st = load();
    var qmap = getQuestionMap();
    var ids = Object.keys(st.wrong).filter(function (qid) { return !!qmap[qid]; });
    return sortByBankOrder(ids);
  }

  function getFavoriteIds() {
    var st = load();
    var qmap = getQuestionMap();
    return sortByBankOrder(st.favorites.filter(function (qid) { return !!qmap[qid]; }));
  }

  function getMasteredIds() {
    var st = load();
    var qmap = getQuestionMap();
    return sortByBankOrder(Object.keys(st.mastered).filter(function (qid) { return !!qmap[qid]; }));
  }

  /* ---------------- 分模块统计 ---------------- */

  function getModuleStats(moduleId) {
    var st = load();
    var qs = [];
    if (AI_PREP.registry && typeof AI_PREP.registry.getBank === 'function') {
      if (moduleId === 'all') qs = getAllBankQuestions();
      else {
        var bank = AI_PREP.registry.getBank(moduleId);
        qs = bank ? bank.questions : [];
      }
    } else {
      qs = getAllBankQuestions();
    }
    var answered = 0;
    var correct = 0;
    var wrongCount = 0;
    var pendingWrong = 0;
    for (var i = 0; i < qs.length; i++) {
      var qid = qs[i].id;
      var a = st.answers[qid];
      if (a && a.attempts > 0) {
        answered += 1;
        if (a.lastCorrect) correct += 1;
      }
      if (st.wrong[qid]) {
        wrongCount += 1;
        if (!st.wrong[qid].recovered) pendingWrong += 1;
      }
    }
    return {
      moduleId: moduleId,
      total: qs.length,
      answered: answered,
      correct: correct,
      accuracy: answered > 0 ? Math.round(correct / answered * 1000) / 10 : 0,
      wrongCount: wrongCount,
      pendingWrong: pendingWrong
    };
  }

  function getAllModuleStats() {
    var out = {};
    out.all = getModuleStats('all');
    var ids = ['m1', 'm2', 'm3', 'm4', 'm5'];
    for (var i = 0; i < ids.length; i++) out[ids[i]] = getModuleStats(ids[i]);
    return out;
  }

  function getStats() {
    var qmap = getQuestionMap();
    var knownIds = Object.keys(qmap);
    var st = load();
    var answeredCount = 0;
    var correctEver = 0;
    for (var i = 0; i < knownIds.length; i++) {
      var a = st.answers[knownIds[i]];
      if (a && a.attempts > 0) {
        answeredCount++;
        if (a.lastCorrect) correctEver++;
      }
    }
    var wrongIds = getWrongQuestionIds();
    var pendingWrong = 0;
    for (var j = 0; j < wrongIds.length; j++) {
      if (!st.wrong[wrongIds[j]].recovered) pendingWrong++;
    }
    var history = st.mockHistory || [];
    var latestComprehensive = null;
    for (var h = history.length - 1; h >= 0; h--) {
      if (history[h].kind === 'comprehensive') {
        latestComprehensive = history[h];
        break;
      }
    }
    return {
      total: knownIds.length,
      answeredCount: answeredCount,
      correctEver: correctEver,
      accuracy: answeredCount > 0 ? Math.round(correctEver / answeredCount * 1000) / 10 : 0,
      wrongCount: wrongIds.length,
      pendingWrong: pendingWrong,
      recoveredWrong: wrongIds.length - pendingWrong,
      masteredCount: getMasteredIds().length,
      favoritesCount: getFavoriteIds().length,
      mockCount: history.length,
      latestMock: history.length ? history[history.length - 1] : null,
      latestComprehensive: latestComprehensive,
      practical: getPracticalStats()
    };
  }

  /* ---------------- 模考历史 ---------------- */

  function recordMock(result) {
    var st = load();
    var rec = sanitizeMockRecord(Object.assign({}, result, { id: 'mock-' + Date.now() }));
    if (!rec) return null;
    st.mockHistory.push(rec);
    if (st.mockHistory.length > 20) st.mockHistory = st.mockHistory.slice(-20);
    save();
    return rec;
  }

  function getMockHistory() {
    return load().mockHistory.slice().reverse();
  }

  /* ---------------- 上机实操进度 ---------------- */

  function getPracticalDataRef() {
    return AI_PREP.practicalData || { templates: [], checklist: [], drills: [] };
  }

  /* 合并基础 15 题 + 扩容 15 题（practicalExtraDrills）= 30 道实操代码填空默写 */
  function getAllPracticalDrills() {
    var pdata = AI_PREP.practicalData || {};
    var base = Array.isArray(pdata.drills) ? pdata.drills : [];
    var extra = Array.isArray(AI_PREP.practicalExtraDrills) ? AI_PREP.practicalExtraDrills : [];
    var out = [];
    var seen = {};
    var i;
    for (i = 0; i < base.length; i++) {
      if (base[i] && base[i].id && !seen[base[i].id]) {
        seen[base[i].id] = true;
        out.push(base[i]);
      }
    }
    for (i = 0; i < extra.length; i++) {
      if (extra[i] && extra[i].id && !seen[extra[i].id]) {
        seen[extra[i].id] = true;
        out.push(extra[i]);
      }
    }
    return out;
  }

  function togglePracticalChecklist(id) {
    if (!id) return false;
    var st = load();
    if (st.practicalChecklist[id]) {
      delete st.practicalChecklist[id];
      save();
      return false;
    }
    st.practicalChecklist[id] = Date.now();
    save();
    return true;
  }

  function isPracticalChecked(id) {
    return !!load().practicalChecklist[id];
  }

  function setPracticalChecklistState(id, checked) {
    if (!id) return false;
    var st = load();
    if (checked) st.practicalChecklist[id] = Date.now();
    else delete st.practicalChecklist[id];
    save();
    return !!checked;
  }

  function recordPracticalDrill(drill, selectedKeys, isCorrect) {
    if (!drill || !drill.id) return null;
    var st = load();
    var qid = drill.id;
    var now = Date.now();
    var keys = normalizeKeys(selectedKeys);
    var correct = !!isCorrect;
    var rec = st.practicalDrills[qid] || {
      attempts: 0,
      correctCount: 0,
      wrongCount: 0,
      lastCorrect: false,
      lastAnswer: [],
      lastAt: 0,
      lastMode: ''
    };
    rec.attempts += 1;
    if (correct) rec.correctCount += 1;
    else rec.wrongCount += 1;
    rec.lastCorrect = correct;
    rec.lastAnswer = keys;
    rec.lastAt = now;
    rec.lastMode = 'practical-drill';
    st.practicalDrills[qid] = rec;
    save();
    return rec;
  }

  function getPracticalDrillRecord(id) {
    return load().practicalDrills[id] || null;
  }

  function getPracticalStats() {
    var pdata = getPracticalDataRef();
    var st = load();
    var checklist = Array.isArray(pdata.checklist) ? pdata.checklist : [];
    var drills = getAllPracticalDrills();
    var checked = 0;
    for (var i = 0; i < checklist.length; i++) {
      if (st.practicalChecklist[checklist[i].id]) checked += 1;
    }
    var answered = 0;
    var correct = 0;
    var wrongIds = [];
    for (var j = 0; j < drills.length; j++) {
      var rec = st.practicalDrills[drills[j].id];
      if (rec && rec.attempts > 0) {
        answered += 1;
        if (rec.lastCorrect) correct += 1;
        else wrongIds.push(drills[j].id);
      }
    }
    return {
      checklistTotal: checklist.length,
      checklistChecked: checked,
      drillsTotal: drills.length,
      drillsAnswered: answered,
      drillsCorrect: correct,
      drillsWrongIds: wrongIds,
      drillsWrongCount: wrongIds.length,
      drillsAccuracy: answered > 0 ? Math.round(correct / answered * 1000) / 10 : 0
    };
  }

  /* ---------------- 跨设备同步码（单行文本） ---------------- */

  function utf8ToBinary(str) {
    try {
      return unescape(encodeURIComponent(str));
    } catch (e) {
      return str;
    }
  }

  function binaryToUtf8(bin) {
    try {
      return decodeURIComponent(escape(bin));
    } catch (e) {
      return bin;
    }
  }

  function b64Encode(str) {
    var bin = utf8ToBinary(str);
    if (typeof global.btoa === 'function') return global.btoa(bin);
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bin, 'binary').toString('base64');
    }
    throw new Error('当前环境不支持 base64 编码');
  }

  function b64Decode(b64) {
    var bin;
    if (typeof global.atob === 'function') {
      bin = global.atob(b64);
    } else if (typeof Buffer !== 'undefined') {
      bin = Buffer.from(b64, 'base64').toString('binary');
    } else {
      throw new Error('当前环境不支持 base64 解码');
    }
    return binaryToUtf8(bin);
  }

  function exportSyncCode() {
    var st = load();
    var payload = {
      app: 'ai-trainer-prep',
      schema: SCHEMA_VERSION,
      kind: 'sync-code',
      state: clone(st)
    };
    return SYNC_PREFIX + b64Encode(JSON.stringify(payload));
  }

  function decodeSyncCode(text) {
    var raw = String(text == null ? '' : text).replace(/\s+/g, '');
    if (!raw) return { ok: false, message: '同步码为空：请先复制或粘贴以 AIP1: 开头的同步码。' };
    if (raw.indexOf(SYNC_PREFIX) !== 0) {
      return { ok: false, message: '同步码格式不正确：应以 AIP1: 开头。' };
    }
    try {
      return { ok: true, payload: JSON.parse(b64Decode(raw.slice(SYNC_PREFIX.length))) };
    } catch (e) {
      return { ok: false, message: '同步码解析失败：内容可能不完整或被截断，请重新复制完整同步码。' };
    }
  }

  function importSyncCode(text) {
    var decoded = decodeSyncCode(text);
    if (!decoded.ok) return decoded;
    return applyPayload(decoded.payload, 'sync');
  }

  /* ---------------- 导入 / 导出 / 清空 ---------------- */

  function exportBackup() {
    var st = load();
    var payload = {
      app: 'ai-trainer-prep',
      schema: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      exam: '人工智能训练师（三级/高级工）',
      state: clone(st)
    };
    var now = new Date();
    var filename = 'ai-trainer-l3-backup-' +
      now.getFullYear() + pad2(now.getMonth() + 1) + pad2(now.getDate()) + '-' +
      pad2(now.getHours()) + pad2(now.getMinutes()) + '.json';
    return { filename: filename, json: JSON.stringify(payload, null, 2) };
  }

  function applyPayload(parsed, source) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, message: '数据格式不正确：根节点应为对象。' };
    }
    if (parsed.app && parsed.app !== 'ai-trainer-prep') {
      return { ok: false, message: '来源不匹配：这不是本工作台导出的数据。' };
    }
    var raw = parsed.state && typeof parsed.state === 'object' && !Array.isArray(parsed.state) ? parsed.state : parsed;
    var recognized = ['answers', 'wrong', 'favorites', 'mastered', 'mockHistory', 'examDate', 'theme', 'practicalChecklist', 'practicalDrills'];
    var hasAny = recognized.some(function (k) { return Object.prototype.hasOwnProperty.call(raw, k); });
    if (!hasAny) {
      return { ok: false, message: '数据缺少可识别的备考记录字段。' };
    }
    var next = sanitizeState(raw);
    state = next;
    save();
    var stats = getStats();
    return {
      ok: true,
      message: source === 'sync'
        ? '同步成功：已恢复答题记录、错题本、收藏、已掌握、模考历史、实操勾选与默写进度。'
        : '导入成功：已恢复答题记录、错题本、收藏、已掌握标记、实操进度与考试日期。',
      state: clone(state),
      summary: stats
    };
  }

  function importBackup(text) {
    var parsed;
    try {
      parsed = JSON.parse(String(text || ''));
    } catch (e) {
      return { ok: false, message: 'JSON 解析失败：请确认选择的是有效的备份文件。' };
    }
    return applyPayload(parsed, 'backup');
  }

  function clearRecords() {
    var st = load();
    st.answers = {};
    st.wrong = {};
    st.favorites = [];
    st.mastered = {};
    st.mockHistory = [];
    st.practicalChecklist = {};
    st.practicalDrills = {};
    save();
    return true;
  }

  /* ---------------- 统计与报告 ---------------- */

  function computeTagStats(questions, results, baseOnTotal) {
    var order = [];
    var byTag = {};
    for (var i = 0; i < questions.length; i++) {
      var q = questions[i];
      var r = results ? results[q.id] : null;
      if (!byTag[q.tag]) {
        byTag[q.tag] = { tag: q.tag, total: 0, answered: 0, correct: 0, wrong: 0 };
        order.push(q.tag);
      }
      var st = byTag[q.tag];
      st.total += 1;
      if (r && r.answered) {
        st.answered += 1;
        if (r.correct) st.correct += 1;
        else st.wrong += 1;
      }
    }
    var out = [];
    for (var j = 0; j < order.length; j++) {
      var item = byTag[order[j]];
      var base = baseOnTotal ? item.total : item.answered;
      if (base <= 0) continue;
      item.base = base;
      item.rate = Math.round(item.correct / base * 1000) / 10;
      out.push(item);
    }
    return out;
  }

  function computeModuleBreakdown(questions, results, baseOnTotal) {
    var order = [];
    var map = {};
    for (var i = 0; i < questions.length; i++) {
      var q = questions[i];
      var mid = q.moduleId || 'm3';
      if (!map[mid]) {
        map[mid] = {
          moduleId: mid,
          shortTitle: q.moduleShortTitle || moduleLabel(mid),
          total: 0,
          answered: 0,
          correct: 0,
          wrong: 0
        };
        order.push(mid);
      }
      var st = map[mid];
      st.total += 1;
      var r = results ? results[q.id] : null;
      if (r && r.answered) {
        st.answered += 1;
        if (r.correct) st.correct += 1;
        else st.wrong += 1;
      } else {
        st.wrong += 1;
      }
    }
    order.sort(function (a, b) {
      var ai = parseInt(String(a).replace(/\D/g, ''), 10) || 0;
      var bi = parseInt(String(b).replace(/\D/g, ''), 10) || 0;
      return ai - bi;
    });
    var out = [];
    for (var j = 0; j < order.length; j++) {
      var item = map[order[j]];
      var base = baseOnTotal ? item.total : item.answered;
      if (base <= 0) continue;
      item.base = base;
      item.rate = Math.round(item.correct / base * 1000) / 10;
      out.push(item);
    }
    return out;
  }

  function keysToText(keys) {
    if (!keys || !keys.length) return '未作答';
    return keys.join('、');
  }

  function moduleTagOf(q) {
    if (q && q.moduleId) {
      return '[' + moduleLabel(q.moduleId) + '·' + (q.moduleShortTitle || '') + '] ';
    }
    return '';
  }

  function buildReport(options) {
    var opts = options || {};
    var questions = Array.isArray(opts.questions) ? opts.questions : [];
    var results = opts.results || {};
    var submitted = !!opts.submitted;
    var includeUnansweredAsWrong = !!opts.includeUnansweredAsWrong;
    var total = questions.length;
    var answeredCount = 0;
    var correctCount = 0;
    var wrongRows = [];
    var unansweredIds = [];

    for (var i = 0; i < total; i++) {
      var q = questions[i];
      var r = results[q.id];
      var answered = !!(r && r.answered);
      var correct = answered && !!r.correct;
      if (answered) {
        answeredCount += 1;
        if (correct) {
          correctCount += 1;
        } else {
          wrongRows.push({ q: q, selected: r.selected || [], unanswered: false });
        }
      } else {
        unansweredIds.push(q.id);
        if (includeUnansweredAsWrong) {
          wrongRows.push({ q: q, selected: [], unanswered: true });
        }
      }
    }

    var scoreBase = opts.scoreBasis === 'total' ? total : answeredCount;
    var score = scoreBase > 0 ? Math.round(correctCount / scoreBase * 1000) / 10 : 0;
    var accuracy = answeredCount > 0 ? Math.round(correctCount / answeredCount * 1000) / 10 : 0;
    var tagStats = computeTagStats(questions, results, submitted);
    var moduleStats = computeModuleBreakdown(questions, results, opts.scoreBasis === 'total');
    var stats = getStats();
    var now = Date.now();
    var elapsedSec = typeof opts.durationSec === 'number'
      ? opts.durationSec
      : Math.max(0, Math.round((now - (opts.startedAt || now)) / 1000));

    var lines = [];
    lines.push('【人工智能训练师（三级/高级工）· 刷题报告】');
    lines.push('生成时间：' + formatDateTime(now));
    lines.push('刷题模式：' + (opts.modeLabel || '综合练习'));
    if (submitted) {
      lines.push('状态：' + (opts.statusLabel || '已完成 / 已交卷') + (opts.timedOut ? '（倒计时结束自动交卷）' : ''));
    } else {
      lines.push('状态：进行中（阶段快照，已答 ' + answeredCount + ' / ' + total + ' 题）');
    }
    lines.push('用时：' + formatDuration(elapsedSec));

    if (answeredCount === 0) {
      lines.push('得分：尚无已提交作答，暂无法计算。');
    } else if (opts.scoreBasis === 'total') {
      lines.push('总分：' + score.toFixed(1) + ' / 100（' + correctCount + ' / ' + total + ' 题正确' +
        (opts.passScore ? '，' + opts.passScore + ' 分及格线' : '') + '）');
      lines.push('正确率（已答）：' + accuracy.toFixed(1) + '%（' + correctCount + ' / ' + answeredCount + '）' +
        (unansweredIds.length ? '；未作答 ' + unansweredIds.length + ' 题按错误计分' : ''));
    } else {
      lines.push('得分（按已答题折算）：' + score.toFixed(1) + ' / 100（' + correctCount + ' / ' + answeredCount + ' 题正确）');
      lines.push('正确率（已答）：' + accuracy.toFixed(1) + '%（' + correctCount + ' / ' + answeredCount + '）');
    }

    if (moduleStats.length) {
      lines.push('');
      lines.push('— 分模块得分率 —');
      for (var m = 0; m < moduleStats.length; m++) {
        var ms = moduleStats[m];
        lines.push('- ' + moduleLabel(ms.moduleId) + ' ' + ms.shortTitle + '：' +
          ms.correct + ' / ' + ms.base + '（' + Number(ms.rate).toFixed(1) + '%）');
      }
    }

    if (unansweredIds.length) {
      lines.push('');
      lines.push('未作答（' + unansweredIds.length + ' 题）：' + unansweredIds.join('、'));
    }

    lines.push('');
    lines.push('— 错题清单（' + wrongRows.length + ' 题）—');
    if (!wrongRows.length) {
      lines.push(answeredCount > 0 ? '本次已答题目全部正确。' : '暂无错题。');
    } else {
      for (var w = 0; w < wrongRows.length; w++) {
        var row = wrongRows[w];
        lines.push('- ' + moduleTagOf(row.q) + row.q.id + '｜' + row.q.tag + '｜你的答案：' +
          (row.unanswered ? '未作答' : keysToText(row.selected)) +
          '｜正确答案：' + keysToText(row.q.answer));
      }
    }

    lines.push('');
    lines.push('— 考点正确率 —');
    if (!tagStats.length) {
      lines.push('暂无已答题目。');
    } else {
      for (var t = 0; t < tagStats.length; t++) {
        var ts = tagStats[t];
        lines.push('- ' + ts.tag + '：' + ts.correct + '/' + ts.base + '（' + ts.rate.toFixed(1) + '%）');
      }
    }

    lines.push('');
    lines.push('— 学习档案累计 —');
    lines.push('错题本：' + stats.wrongCount + ' 题（待重做 ' + stats.pendingWrong + ' 题，已重做正确待移出 ' + stats.recoveredWrong + ' 题）');
    lines.push('已掌握：' + stats.masteredCount + ' / ' + stats.total + ' 题；收藏：' + stats.favoritesCount + ' 题；模考记录：' + stats.mockCount + ' 次');
    lines.push('上机实操：Checklist 已自检 ' + stats.practical.checklistChecked + ' / ' + stats.practical.checklistTotal +
      ' 项；代码填空已答 ' + stats.practical.drillsAnswered + ' / ' + stats.practical.drillsTotal +
      ' 题（正确率 ' + stats.practical.drillsAccuracy.toFixed(1) + '%）');
    if (!submitted) {
      lines.push('提示：本报告为中途阶段快照，已作答题目均来自已提交的答案。');
    }
    lines.push(wrongRows.length
      ? '请教练重点讲评以上错题对应考点与易错坑。'
      : '可继续挑战 100 题全真综合模考（限时 90 分钟），并按分模块得分率补齐薄弱模块。');

    return lines.join('\n');
  }

  /* ---------------- 对外暴露 ---------------- */

  AI_PREP.storage = {
    PREFIX: PREFIX,
    STATE_KEY: STATE_KEY,
    DEFAULT_EXAM_DATE: DEFAULT_EXAM_DATE,
    SYNC_PREFIX: SYNC_PREFIX,
    load: load,
    getState: getState,
    save: save,
    exportBackup: exportBackup,
    importBackup: importBackup,
    exportSyncCode: exportSyncCode,
    decodeSyncCode: decodeSyncCode,
    importSyncCode: importSyncCode,
    clearRecords: clearRecords,
    getExamDate: getExamDate,
    setExamDate: setExamDate,
    getCountdown: getCountdown,
    setTheme: setTheme,
    recordAnswer: recordAnswer,
    markMastered: markMastered,
    unmarkMastered: unmarkMastered,
    toggleFavorite: toggleFavorite,
    isFavorite: isFavorite,
    isMastered: isMastered,
    getWrongRecord: getWrongRecord,
    getWrongQuestionIds: getWrongQuestionIds,
    getFavoriteIds: getFavoriteIds,
    getMasteredIds: getMasteredIds,
    getModuleStats: getModuleStats,
    getAllModuleStats: getAllModuleStats,
    getStats: getStats,
    recordMock: recordMock,
    getMockHistory: getMockHistory,
    togglePracticalChecklist: togglePracticalChecklist,
    setPracticalChecklistState: setPracticalChecklistState,
    isPracticalChecked: isPracticalChecked,
    recordPracticalDrill: recordPracticalDrill,
    getPracticalDrillRecord: getPracticalDrillRecord,
    getPracticalStats: getPracticalStats,
    getAllPracticalDrills: getAllPracticalDrills,
    computeTagStats: computeTagStats,
    computeModuleBreakdown: computeModuleBreakdown,
    buildReport: buildReport,
    formatDateTime: formatDateTime,
    formatDuration: formatDuration,
    formatDateOnly: formatDateOnly,
    isValidDateString: isValidDateString,
    moduleLabel: moduleLabel
  };
})(window);
