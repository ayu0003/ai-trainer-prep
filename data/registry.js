/*
 * 统一题库与图谱聚合层
 * 把模块一 ~ 模块五的题库 / 图谱统一注册到 AI_PREP.banks / allQuestions / questionById，
 * 并提供 100 题全真综合模考组卷函数（权重 10 + 20 + 30 + 20 + 20）。
 * 依赖：data/module*-data.js、data/module3-extra.js、data/module*-map.js 先加载
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};

  /* ---------- 合并模块三：module3Quiz.questions(15) + module3ExtraQuestions(15) = 30 题 ---------- */
  var m3Quiz = AI_PREP.module3Quiz = AI_PREP.module3Quiz || { questions: [], meta: {} };
  var extra = Array.isArray(AI_PREP.module3ExtraQuestions) ? AI_PREP.module3ExtraQuestions : [];
  if (!Array.isArray(m3Quiz.questions)) m3Quiz.questions = [];
  if (extra.length) {
    var existing = {};
    for (var i = 0; i < m3Quiz.questions.length; i++) existing[m3Quiz.questions[i].id] = true;
    for (var j = 0; j < extra.length; j++) {
      if (extra[j] && extra[j].id && !existing[extra[j].id]) {
        m3Quiz.questions.push(extra[j]);
        existing[extra[j].id] = true;
      }
    }
  }
  m3Quiz.meta = m3Quiz.meta || {};
  m3Quiz.meta.total = m3Quiz.questions.length;
  m3Quiz.meta.counts = { single: 14, multi: 8, judge: 4, calc: 4 };
  m3Quiz.meta.passScore = Number(m3Quiz.meta.passScore) || 60;
  m3Quiz.meta.mockDurationSec = Number(m3Quiz.meta.mockDurationSec) || 900;

  /* ---------- 5 大模块注册表 ---------- */
  var BANK_DEFS = [
    {
      id: 'm1',
      shortTitle: '职业道德与法规',
      title: '模块一：职业道德与法律法规',
      weight: '10%',
      weightValue: 10,
      mockCount: 10,
      mockDurationSec: 900,
      quiz: AI_PREP.module1Quiz,
      map: AI_PREP.module1Map
    },
    {
      id: 'm2',
      shortTitle: 'AI 与数据基础',
      title: '模块二：AI 基础、机器学习、深度学习、大模型与数据基础',
      weight: '20%',
      weightValue: 20,
      mockCount: 20,
      mockDurationSec: 1200,
      quiz: AI_PREP.module2Quiz,
      map: AI_PREP.module2Map
    },
    {
      id: 'm3',
      shortTitle: '数据采集与标注质检',
      title: '模块三：数据采集、清洗、特征工程、多模态标注与质检',
      weight: '30%',
      weightValue: 30,
      mockCount: 30,
      mockDurationSec: 1800,
      quiz: m3Quiz,
      map: AI_PREP.module3Map
    },
    {
      id: 'm4',
      shortTitle: '业务分析与 Bad Case',
      title: '模块四：业务分析、智能客服与 Bad Case 优化闭环',
      weight: '20%',
      weightValue: 20,
      mockCount: 20,
      mockDurationSec: 1200,
      quiz: AI_PREP.module4Quiz,
      map: AI_PREP.module4Map
    },
    {
      id: 'm5',
      shortTitle: '评估指标与数据漂移',
      title: '模块五：数据集划分、评估指标与数据漂移 / 灰度',
      weight: '20%',
      weightValue: 20,
      mockCount: 20,
      mockDurationSec: 1200,
      quiz: AI_PREP.module5Quiz,
      map: AI_PREP.module5Map
    }
  ];

  var banks = [];
  var allQuestions = [];
  var questionById = {};

  for (var b = 0; b < BANK_DEFS.length; b++) {
    var def = BANK_DEFS[b];
    var quiz = def.quiz || { questions: [], meta: {} };
    if (!Array.isArray(quiz.questions)) quiz.questions = [];
    var qs = quiz.questions;
    var bank = {
      id: def.id,
      order: b + 1,
      shortTitle: def.shortTitle,
      title: def.title,
      weight: def.weight,
      weightValue: def.weightValue,
      mockCount: def.mockCount,
      mockDurationSec: def.mockDurationSec,
      quiz: quiz,
      map: def.map || { title: def.title + '知识图谱', subtitle: '', branches: [] },
      questions: qs
    };
    banks.push(bank);
    for (var k = 0; k < qs.length; k++) {
      var q = qs[k];
      q.moduleId = def.id;
      q.moduleShortTitle = def.shortTitle;
      q.moduleTitle = def.title;
      q.moduleWeight = def.weightValue;
      allQuestions.push(q);
      questionById[q.id] = q;
    }
  }

  /* ---------- 可复现随机数（供组卷洗牌） ---------- */
  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleInPlace(arr, rand) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /* ---------- 100 题全真综合模考组卷：10 + 20 + 30 + 20 + 20 ---------- */
  function buildMockPaper(options) {
    var opts = options || {};
    var rand;
    if (typeof opts.random === 'function') {
      rand = opts.random;
    } else {
      var seed = 0;
      if (typeof opts.seed === 'number' && isFinite(opts.seed)) seed = opts.seed >>> 0;
      else if (typeof opts.seed === 'string' && opts.seed) seed = hashString(opts.seed);
      else seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
      rand = mulberry32(seed);
    }

    var questions = [];
    var breakdown = [];
    for (var i = 0; i < banks.length; i++) {
      var bank = banks[i];
      var need = bank.mockCount;
      var pool = bank.questions.slice();
      shuffleInPlace(pool, rand);
      var picked = pool.slice(0, Math.min(need, pool.length));
      for (var p = 0; p < picked.length; p++) questions.push(picked[p]);
      breakdown.push({
        moduleId: bank.id,
        shortTitle: bank.shortTitle,
        title: bank.title,
        weight: bank.weight,
        weightValue: bank.weightValue,
        requiredCount: need,
        count: picked.length,
        scorePerQuestion: 1,
        moduleScore: picked.length
      });
    }
    var totalScore = 0;
    for (var t = 0; t < breakdown.length; t++) totalScore += breakdown[t].moduleScore;

    return {
      questions: questions,
      breakdown: breakdown,
      total: questions.length,
      totalScore: totalScore,
      passScore: 60,
      durationSec: 90 * 60,
      durationMinutes: 90,
      scorePerQuestion: 1,
      title: '100 题全真综合模考'
    };
  }

  function getBank(moduleId) {
    for (var i = 0; i < banks.length; i++) {
      if (banks[i].id === moduleId) return banks[i];
    }
    return null;
  }

  function getQuestion(qid) {
    return questionById[qid] || null;
  }

  function getModuleQuestions(moduleId) {
    if (!moduleId || moduleId === 'all') return allQuestions.slice();
    var bank = getBank(moduleId);
    return bank ? bank.questions.slice() : [];
  }

  function getBankMap(moduleId) {
    var bank = getBank(moduleId);
    return bank ? bank.map : null;
  }

  AI_PREP.banks = banks;
  AI_PREP.allQuestions = allQuestions;
  AI_PREP.questionById = questionById;
  AI_PREP.buildMockPaper = buildMockPaper;
  AI_PREP.registry = {
    banks: banks,
    allQuestions: allQuestions,
    questionById: questionById,
    buildMockPaper: buildMockPaper,
    getBank: getBank,
    getQuestion: getQuestion,
    getModuleQuestions: getModuleQuestions,
    getBankMap: getBankMap,
    shuffle: shuffleInPlace,
    mulberry32: mulberry32,
    _meta: {
      bankCounts: { m1: 15, m2: 20, m3: 30, m4: 20, m5: 20 },
      mockCounts: { m1: 10, m2: 20, m3: 30, m4: 20, m5: 20 }
    }
  };
})(window);
