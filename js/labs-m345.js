/*
 * 交互式微实验 6 ~ 10（纯原生 JS + Canvas/SVG，零外部依赖、无 ES Module、无 fetch，兼容 file:// 与 390px 手机窄屏）
 * 6) rag-temp          —— RAG 防幻觉对比 + Temperature 采样概率柱状图
 * 7) smote-leak        —— SMOTE 少数类插值 + 数据泄露对比
 * 8) multimodal-label  —— 图像四模式标注对比（SVG）+ 文本 NER BIO 亲手标注
 * 9) overfit-kfold     —— 多项式阶数偏差-方差权衡 + 5 折交叉验证轮转动画
 * 10) drift-reg        —— 数据漂移 P(X) vs 概念漂移 P(Y|X) + 回归四大指标计算器
 * 挂载在 window.AI_PREP.extraLabsB
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};
  var doc = global.document;

  /* ==================== 通用工具 ==================== */

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function roundTo(v, digits) {
    var p = Math.pow(10, digits == null ? 2 : digits);
    return Math.round((Number(v) || 0) * p) / p;
  }

  function fmtNum(v, digits) {
    var n = Number(v);
    if (!isFinite(n)) return '--';
    return n.toFixed(digits == null ? 2 : digits);
  }

  function createScope() {
    var listeners = [];
    var timeouts = [];
    var intervals = [];
    var observer = null;
    var disposed = false;

    function on(el, type, fn) {
      if (!el || !el.addEventListener) return;
      el.addEventListener(type, fn, false);
      listeners.push({ el: el, type: type, fn: fn });
    }

    function later(fn, ms) {
      var id = global.setTimeout(function () {
        var idx = timeouts.indexOf(id);
        if (idx !== -1) timeouts.splice(idx, 1);
        if (!disposed) fn();
      }, ms);
      timeouts.push(id);
      return id;
    }

    function cancelLater(id) {
      var idx = timeouts.indexOf(id);
      if (idx !== -1) {
        timeouts.splice(idx, 1);
        global.clearTimeout(id);
      }
    }

    function every(fn, ms) {
      var id = global.setInterval(function () {
        if (!disposed) fn();
      }, ms);
      intervals.push(id);
      return id;
    }

    function cancelEvery(id) {
      var idx = intervals.indexOf(id);
      if (idx !== -1) {
        intervals.splice(idx, 1);
        global.clearInterval(id);
      }
    }

    function watchTheme(redraw) {
      if (!doc || !doc.documentElement || typeof global.MutationObserver !== 'function') return;
      try {
        observer = new global.MutationObserver(function () {
          if (!disposed && typeof redraw === 'function') redraw();
        });
        observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      } catch (e) {
        observer = null;
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      var i;
      for (i = 0; i < listeners.length; i++) {
        try { listeners[i].el.removeEventListener(listeners[i].type, listeners[i].fn, false); } catch (e) { /* ignore */ }
      }
      listeners = [];
      for (i = 0; i < timeouts.length; i++) global.clearTimeout(timeouts[i]);
      timeouts = [];
      for (i = 0; i < intervals.length; i++) global.clearInterval(intervals[i]);
      intervals = [];
      if (observer) {
        try { observer.disconnect(); } catch (e2) { /* ignore */ }
        observer = null;
      }
    }

    return {
      on: on,
      later: later,
      cancelLater: cancelLater,
      every: every,
      cancelEvery: cancelEvery,
      watchTheme: watchTheme,
      dispose: dispose
    };
  }

  function isDarkTheme() {
    try {
      return !!(doc && doc.documentElement && doc.documentElement.getAttribute('data-theme') === 'dark');
    } catch (e) {
      return false;
    }
  }

  function canvasPalette() {
    if (isDarkTheme()) {
      return {
        bg: '#101a2c',
        grid: '#22314a',
        axis: '#41567a',
        text: '#dce6f7',
        muted: '#92a4c0',
        border: '#2e415e',
        surface: '#162238'
      };
    }
    return {
      bg: '#fbfcff',
      grid: '#e7edf6',
      axis: '#94a3b8',
      text: '#1e293b',
      muted: '#64748b',
      border: '#cbd5e1',
      surface: '#ffffff'
    };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function drawTag(ctx, text, x, y, bg, color, font) {
    ctx.save();
    ctx.font = font || 'bold 11px "Microsoft YaHei", "PingFang SC", sans-serif';
    var w = ctx.measureText(text).width + 14;
    var h = 20;
    roundRectPath(ctx, x, y, w, h, 6);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 7, y + h / 2 + 0.5);
    ctx.restore();
  }

  function getCanvas(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    try { return canvas.getContext('2d'); } catch (e) { return null; }
  }

  function hasRoot(container, cls) {
    if (!container) return false;
    if (container.classList && container.classList.contains(cls)) return true;
    return typeof container.querySelector === 'function' && !!container.querySelector('.' + cls);
  }

  /* ==================== 实验 6：rag-temp ==================== */

  var RT_LOGITS = [2.2, 1.6, 1.2, 0.7];

  var RT_CANDS = [
    { name: '火锅', color: '#3b82f6' },
    { name: '串串', color: '#14b8a6' },
    { name: '担担面', color: '#f59e0b' },
    { name: '披萨', color: '#8b5cf6' }
  ];

  var RT_QUESTIONS = [
    {
      q: '2026 年成都 AI 训练师三级紧缺补贴多少？',
      short: '2026 年成都 AI 训练师三级紧缺补贴多少？',
      tag: '地方最新政策',
      hallucination: '根据我的知识，2026 年成都 AI 训练师三级紧缺补贴为 5000 元，拿证后可直接申领到账，无需其他条件。',
      hallucinationWhy: '模型知识截止于 2024 年，没有 2026 年成都地方新政，也没有私有政策库；它不知道答案，却“自信”编造了金额和申领方式。',
      chunks: [
        { id: '成都市 2026 年急需紧缺职业目录', score: 0.94, text: '人工智能训练师（三级/高级工）纳入《成都市 2026 年急需紧缺职业（工种）目录》，技能提升补贴按高级工标准 2000 元执行。' },
        { id: '成都市人社局技能补贴申领指南', score: 0.89, text: '紧缺职业补贴须在证书核发之日起 12 个月内申领，同一职业同一等级只能享受 1 次，可通过“成都人社”线上提交申请。' }
      ],
      rejected: '其他政策片段最高余弦相似度 0.41（低于阈值 0.70，未入选 Top-2）',
      answer: '根据《成都市 2026 年急需紧缺职业目录》与《成都市人社局技能补贴申领指南》：AI 训练师（三级/高级工）已纳入急需紧缺目录，补贴标准为 2000 元；须在证书核发 12 个月内申领，同一职业同一等级只能享受 1 次。',
      cites: ['出处①：成都市紧缺职业目录（0.94）', '出处②：成都市人社局申领指南（0.89）']
    },
    {
      q: '公司内部请假流程几天需总监审批？',
      short: '公司内部请假流程几天需总监审批？',
      tag: '企业内部制度',
      hallucination: '员工请假 3 天以上就需要总监审批，直接在 OA 里提交申请就可以了。',
      hallucinationWhy: '预训练语料里没有你们公司的《员工手册》，模型只能按“一般公司都这样”的套路去猜，结果把审批天数猜错了。',
      chunks: [
        { id: '员工手册 V3.2 · 第 4.3 条', score: 0.94, text: '连续请假 2 天（含）以内由直属主管审批；连续请假超过 2 天至 5 天（含）须部门总监审批；超过 5 天须总经理审批。' },
        { id: 'OA 请假办理指引', score: 0.89, text: '连续请假 3 天及以上需在 OA 提交申请并抄送 HRBP，同时上传工作交接清单。' }
      ],
      rejected: '其他制度片段最高余弦相似度 0.43（低于阈值 0.70，未入选 Top-2）',
      answer: '根据《员工手册 V3.2》第 4.3 条：连续请假超过 2 天至 5 天（含）须部门总监审批；超过 5 天须总经理审批。另按《OA 请假办理指引》，连续请假 3 天及以上还需在 OA 提交并抄送 HRBP、附交接清单。',
      cites: ['出处①：员工手册 V3.2 第 4.3 条（0.94）', '出处②：OA 请假办理指引（0.89）']
    }
  ];

  function rtSoftmax(logits, T) {
    var tt = Math.max(0.01, Number(T) || 1);
    var scaled = [];
    var exps = [];
    var maxV = -Infinity;
    var i;
    var sum = 0;
    for (i = 0; i < logits.length; i++) {
      var s = logits[i] / tt;
      scaled.push(s);
      if (s > maxV) maxV = s;
    }
    for (i = 0; i < logits.length; i++) {
      var e = Math.exp(scaled[i] - maxV);
      exps.push(e);
      sum += e;
    }
    var probs = [];
    for (i = 0; i < exps.length; i++) probs.push(exps[i] / sum);
    return { probs: probs, scaled: scaled };
  }

  function rtRagHtml(mode, qIndex) {
    var q = RT_QUESTIONS[qIndex] || RT_QUESTIONS[0];
    if (mode !== 'on') {
      return '<div class="rt-card rt-card-danger">' +
        '<div class="rt-card-head"><strong>纯预训练模型（关闭 RAG）</strong><span class="badge danger">⚠ 幻觉警告</span></div>' +
        '<div class="rt-bubble rt-bubble-bad">“' + esc(q.hallucination) + '”</div>' +
        '<div class="rt-why"><strong>为什么会一本正经地胡说？</strong><span>' + esc(q.hallucinationWhy) + '</span></div>' +
        '<div class="rt-fact-row">' +
          '<span class="rt-chip">知识截止：2024 年</span>' +
          '<span class="rt-chip">无企业私有数据</span>' +
          '<span class="rt-chip">无外部检索</span>' +
          '<span class="rt-chip">只靠参数记忆 → 张口就编</span>' +
        '</div>' +
      '</div>';
    }
    var chunkHtml = '';
    for (var i = 0; i < q.chunks.length; i++) {
      var ch = q.chunks[i];
      var pct = Math.round(ch.score * 100);
      chunkHtml += '<div class="rt-chunk">' +
        '<div class="rt-chunk-head"><span class="rt-chunk-title">片段' + (i === 0 ? '①' : '②') + ' · ' + esc(ch.id) + '</span>' +
        '<span class="rt-score">余弦相似度 <strong>' + ch.score.toFixed(2) + '</strong></span></div>' +
        '<div class="rt-score-bar"><div style="width:' + pct + '%"></div></div>' +
        '<p class="rt-chunk-text">' + esc(ch.text) + '</p>' +
      '</div>';
    }
    var citeHtml = '';
    for (var c = 0; c < q.cites.length; c++) {
      citeHtml += '<span class="rt-cite">' + esc(q.cites[c]) + '</span>';
    }
    var promptText = '[系统] 你是企业知识助手，只能依据下列资料回答，并标注出处。\n' +
      '[资料①｜相似度 ' + q.chunks[0].score.toFixed(2) + '] ' + q.chunks[0].text + '\n' +
      '[资料②｜相似度 ' + q.chunks[1].score.toFixed(2) + '] ' + q.chunks[1].text + '\n' +
      '[用户] ' + q.q;
    return '<div class="rt-card rt-card-success">' +
      '<div class="rt-card-head"><strong>开启 RAG（检索增强生成）</strong><span class="badge success">✅ 有据可查 · 带出处作答</span></div>' +
      '<div class="rt-pipeline">' +
        '<div class="rt-step" style="animation-delay:0ms">' +
          '<div class="rt-step-title"><span class="rt-step-num">1</span>Query 向量化（Embedding）</div>' +
          '<div class="rt-step-body">' +
            '<span class="rt-query-text">“' + esc(q.q) + '”</span>' +
            '<span class="rt-arrow-inline">→</span>' +
            '<code class="rt-code">[0.18, -0.72, 0.44, ...]</code>' +
            '<span class="rt-muted">1024 维向量</span>' +
          '</div>' +
        '</div>' +
        '<div class="rt-step" style="animation-delay:110ms">' +
          '<div class="rt-step-title"><span class="rt-step-num">2</span>Milvus 向量库检索 Top-2（余弦相似度）</div>' +
          '<div class="rt-chunks">' + chunkHtml + '</div>' +
          '<div class="rt-rejected">' + esc(q.rejected) + '</div>' +
        '</div>' +
        '<div class="rt-step" style="animation-delay:220ms">' +
          '<div class="rt-step-title"><span class="rt-step-num">3</span>拼接 Prompt（系统提示 + 召回片段 + 用户问题）</div>' +
          '<pre class="rt-prompt">' + esc(promptText) + '</pre>' +
        '</div>' +
        '<div class="rt-step" style="animation-delay:330ms">' +
          '<div class="rt-step-title"><span class="rt-step-num">4</span>LLM 带出处精准作答</div>' +
          '<div class="rt-bubble rt-bubble-good">“' + esc(q.answer) + '”</div>' +
          '<div class="rt-cite-row">' + citeHtml + '</div>' +
          '<div class="rt-pin">🔒 <strong>RAG 不修改模型权重</strong>：知识更新只需更新向量库里的文档与索引，不需要重新训练或微调模型。</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function rtTempVerdict(T) {
    if (T <= 0.35) {
      return {
        tone: 'cool',
        title: '❄ 低温 · 稳重精准',
        text: '分布极度尖锐（“火锅”接近 99%），几乎等价于贪心 argmax：答案稳定但缺乏多样性，适合代码生成、事实问答、结构化抽取。'
      };
    }
    if (T <= 1.05) {
      return {
        tone: 'warm',
        title: '🌤 常温 · 均衡自然',
        text: '兼顾准确与表达多样性：“火锅”仍占优，其他合理候选也有机会；通用对话常设 T ≈ 0.7。'
      };
    }
    return {
      tone: 'hot',
      title: '🔥 高温 · 脑洞发散',
      text: '分布被拉平，“披萨”这类离谱候选的概率显著飙升；适合创意发散，但 T > 1.5 容易答非所问、胡说八道。'
    };
  }

  function rtUpdateTemp(container, state) {
    var T = clamp(state.temp, 0.1, 1.8);
    var res = rtSoftmax(RT_LOGITS, T);
    var valEl = container.querySelector('#rtTempVal');
    if (valEl) valEl.textContent = T.toFixed(2);
    var range = container.querySelector('#rtTempRange');
    if (range && Math.abs(parseFloat(range.value) - T) > 0.0001) range.value = String(T);
    for (var i = 0; i < RT_CANDS.length; i++) {
      var pct = res.probs[i] * 100;
      var probEl = container.querySelector('[data-rt-prob="' + i + '"]');
      var fillEl = container.querySelector('[data-rt-fill="' + i + '"]');
      var logitEl = container.querySelector('[data-rt-logit="' + i + '"]');
      if (probEl) probEl.textContent = (pct >= 10 ? pct.toFixed(1) : pct.toFixed(2)) + '%';
      if (fillEl) fillEl.style.height = Math.max(pct, 1.4).toFixed(2) + '%';
      if (logitEl) logitEl.innerHTML = '<span>logit ' + RT_LOGITS[i].toFixed(2) + '</span><span>÷T = ' + res.scaled[i].toFixed(2) + '</span>';
    }
    var formula = container.querySelector('#rtFormula');
    if (formula) {
      var scaledTxt = [];
      for (var s = 0; s < RT_CANDS.length; s++) scaledTxt.push(RT_CANDS[s].name + ' ' + res.scaled[s].toFixed(2));
      formula.innerHTML = '<span class="rt-formula-main">P(词) = softmax(logit / T) = exp(logit/T) ÷ Σ exp(logit/T)</span>' +
        '<span class="rt-formula-sub">当前 T = ' + T.toFixed(2) + ' 时 logit/T：' + esc(scaledTxt.join(' · ')) + '</span>';
    }
    var verdictEl = container.querySelector('#rtTempVerdict');
    if (verdictEl) {
      var v = rtTempVerdict(T);
      verdictEl.className = 'rt-verdict rt-verdict-' + v.tone;
      verdictEl.innerHTML = '<div class="rt-verdict-title">' + esc(v.title) + '<span class="rt-top-word">最可能续写：火锅 ' + (res.probs[0] * 100).toFixed(1) + '%</span></div>' +
        '<p>' + esc(v.text) + '</p>';
    }
    var presets = container.querySelectorAll('[data-rt-temp]');
    for (var p = 0; p < presets.length; p++) {
      var pv = parseFloat(presets[p].getAttribute('data-rt-temp'));
      if (Math.abs(pv - T) < 0.001) presets[p].classList.add('is-active');
      else presets[p].classList.remove('is-active');
    }
  }

  function setupRagTemp(container) {
    var scope = createScope();
    var state = { tab: 'rag', mode: 'on', q: 0, temp: 0.7 };
    var ragOut = container.querySelector('#rtRagOut');

    function syncTabs() {
      var tabs = container.querySelectorAll('[data-rt-tab]');
      for (var i = 0; i < tabs.length; i++) {
        var active = tabs[i].getAttribute('data-rt-tab') === state.tab;
        tabs[i].classList.toggle('is-active', active);
        tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
      }
      var panels = container.querySelectorAll('[data-rt-panel]');
      for (var j = 0; j < panels.length; j++) {
        panels[j].hidden = panels[j].getAttribute('data-rt-panel') !== state.tab;
      }
    }

    function syncRag() {
      var modeBtns = container.querySelectorAll('[data-rt-mode]');
      for (var i = 0; i < modeBtns.length; i++) {
        var isOn = modeBtns[i].getAttribute('data-rt-mode') === state.mode;
        modeBtns[i].classList.toggle('is-active', isOn);
        modeBtns[i].setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }
      var qBtns = container.querySelectorAll('[data-rt-q]');
      for (var j = 0; j < qBtns.length; j++) {
        var isCur = parseInt(qBtns[j].getAttribute('data-rt-q'), 10) === state.q;
        qBtns[j].classList.toggle('is-active', isCur);
        qBtns[j].setAttribute('aria-pressed', isCur ? 'true' : 'false');
      }
      if (ragOut) ragOut.innerHTML = rtRagHtml(state.mode, state.q);
    }

    scope.on(container, 'click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var tabBtn = t.closest('[data-rt-tab]');
      if (tabBtn) {
        state.tab = tabBtn.getAttribute('data-rt-tab') || 'rag';
        syncTabs();
        return;
      }
      var modeBtn = t.closest('[data-rt-mode]');
      if (modeBtn) {
        state.mode = modeBtn.getAttribute('data-rt-mode') === 'on' ? 'on' : 'off';
        syncRag();
        return;
      }
      var qBtn = t.closest('[data-rt-q]');
      if (qBtn) {
        var qi = parseInt(qBtn.getAttribute('data-rt-q'), 10);
        state.q = qi === 1 ? 1 : 0;
        syncRag();
        return;
      }
      var tempBtn = t.closest('[data-rt-temp]');
      if (tempBtn) {
        state.temp = clamp(parseFloat(tempBtn.getAttribute('data-rt-temp')) || 0.7, 0.1, 1.8);
        rtUpdateTemp(container, state);
      }
    });

    scope.on(container, 'input', function (e) {
      if (e.target && e.target.id === 'rtTempRange') {
        state.temp = clamp(parseFloat(e.target.value) || 0.7, 0.1, 1.8);
        rtUpdateTemp(container, state);
      }
    });

    syncTabs();
    syncRag();
    rtUpdateTemp(container, state);
    return function () { scope.dispose(); };
  }

  var ragTempCleanup = null;

  var labRagTemp = {
    id: 'rag-temp',
    moduleId: 'm2',
    moduleLabel: '模块二 · AI 与数据基础',
    title: 'RAG 防幻觉 & Temperature 采样实验室',
    subtitle: '一键对比“关闭 RAG 自信编造”与“开启 RAG 带出处作答”，拖动温度滑块看 softmax(logit/T) 如何改变采样概率',
    renderHtml: function () {
      var style = [
        '.rt-root{display:flex;flex-direction:column;gap:14px;min-width:0;color:var(--text);}',
        '.rt-root *{box-sizing:border-box;}',
        '.rt-subtabs{display:flex;flex-wrap:wrap;gap:8px;min-width:0;}',
        '.rt-subtab{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);border-radius:999px;padding:9px 14px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;min-height:40px;display:inline-flex;align-items:center;gap:6px;transition:all .18s ease;}',
        '.rt-subtab:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.rt-subtab.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);box-shadow:0 2px 8px rgba(59,99,246,.14);}',
        '.rt-panel{min-width:0;}',
        '.rt-panel[hidden]{display:none;}',
        '.rt-block{border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:16px;min-width:0;box-shadow:var(--shadow-sm);}',
        '.rt-block + .rt-block{margin-top:12px;}',
        '.rt-toggle-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;}',
        '.rt-toggle{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:12px;padding:10px 13px;font:inherit;font-size:12.8px;font-weight:600;cursor:pointer;min-height:42px;transition:all .18s ease;text-align:left;}',
        '.rt-toggle:hover{border-color:var(--border-strong);}',
        '.rt-toggle.is-active[data-rt-mode="off"]{background:var(--danger-soft);border-color:var(--danger);color:var(--danger);}',
        '.rt-toggle.is-active[data-rt-mode="on"]{background:var(--success-soft);border-color:var(--success);color:var(--success-strong);}',
        '.rt-q-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;}',
        '.rt-q-btn{appearance:none;-webkit-appearance:none;flex:1 1 220px;min-width:0;border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);border-radius:12px;padding:10px 12px;font:inherit;font-size:12.8px;line-height:1.55;cursor:pointer;text-align:left;min-height:44px;transition:all .18s ease;overflow-wrap:anywhere;}',
        '.rt-q-btn:hover{border-color:var(--primary);}',
        '.rt-q-btn.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);font-weight:600;}',
        '.rt-q-tag{display:inline-block;margin-right:6px;padding:1px 6px;border-radius:999px;background:var(--surface-3);color:var(--text-muted);font-size:10.5px;font-weight:600;}',
        '.rt-compare-hint{margin:0 0 10px;padding:8px 10px;border-radius:10px;background:var(--surface-2);border:1px dashed var(--border-strong);font-size:11.4px;line-height:1.68;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.rt-compare-hint strong{color:var(--text);}',
        '.rt-card{border-radius:14px;padding:14px;border:1px solid var(--border);background:var(--surface-2);min-width:0;}',
        '.rt-card-danger{border-color:var(--danger);background:var(--danger-soft);}',
        '.rt-card-success{border-color:var(--success);background:var(--success-soft);}',
        '.rt-card-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;font-size:13.5px;}',
        '.rt-bubble{border-radius:12px;padding:11px 13px;font-size:13px;line-height:1.75;overflow-wrap:anywhere;}',
        '.rt-bubble-bad{background:var(--surface);border:1px dashed var(--danger);color:var(--text);}',
        '.rt-bubble-good{background:var(--surface);border:1px solid var(--success);color:var(--text);}',
        '.rt-why{margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--surface);font-size:12.3px;line-height:1.7;color:var(--text-secondary);display:flex;flex-direction:column;gap:4px;overflow-wrap:anywhere;}',
        '.rt-why strong{color:var(--danger);}',
        '.rt-fact-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;}',
        '.rt-chip{display:inline-flex;align-items:center;padding:4px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--border);color:var(--text-secondary);font-size:11px;line-height:1.4;}',
        '.rt-pipeline{display:flex;flex-direction:column;gap:10px;}',
        '.rt-step{border:1px solid var(--border);border-radius:13px;background:var(--surface);padding:11px 12px;min-width:0;animation:rtFadeUp .38s ease both;}',
        '@keyframes rtFadeUp{from{opacity:0;transform:translateY(7px);}to{opacity:1;transform:none;}}',
        '.rt-step-title{display:flex;align-items:center;gap:7px;font-size:12.8px;font-weight:700;color:var(--text);margin-bottom:8px;}',
        '.rt-step-num{width:20px;height:20px;border-radius:50%;background:var(--success);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11.5px;flex:0 0 auto;}',
        '.rt-step-body{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;font-size:12.2px;line-height:1.65;color:var(--text-secondary);min-width:0;overflow-wrap:anywhere;}',
        '.rt-query-text{color:var(--text);font-weight:600;overflow-wrap:anywhere;}',
        '.rt-arrow-inline{color:var(--success);font-weight:700;}',
        '.rt-code{font-family:var(--mono);font-size:11.5px;padding:2px 6px;border-radius:6px;background:var(--surface-3);color:var(--teal);overflow-wrap:anywhere;}',
        '.rt-muted{color:var(--text-muted);font-size:11.5px;}',
        '.rt-chunks{display:flex;flex-direction:column;gap:8px;}',
        '.rt-chunk{border:1px solid var(--border);border-radius:11px;padding:9px 11px;background:var(--surface-2);min-width:0;}',
        '.rt-chunk-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font-size:12px;}',
        '.rt-chunk-title{font-weight:700;color:var(--text);overflow-wrap:anywhere;}',
        '.rt-score{color:var(--success-strong);font-size:11.5px;white-space:nowrap;}',
        '.rt-score strong{font-family:var(--mono);font-size:13px;}',
        '.rt-score-bar{height:6px;border-radius:999px;background:var(--surface-3);overflow:hidden;margin:7px 0;}',
        '.rt-score-bar > div{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--success),var(--teal));}',
        '.rt-chunk-text{margin:0;font-size:12px;line-height:1.7;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.rt-rejected{margin-top:7px;font-size:11.2px;color:var(--text-muted);line-height:1.6;}',
        '.rt-prompt{margin:0;padding:10px 11px;border-radius:10px;background:var(--surface-3);border:1px solid var(--border);font-family:var(--mono);font-size:11.2px;line-height:1.68;color:var(--text-secondary);white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;overflow-x:auto;}',
        '.rt-cite-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}',
        '.rt-cite{display:inline-flex;align-items:center;padding:3px 8px;border-radius:999px;background:var(--success-soft);border:1px solid var(--success);color:var(--success-strong);font-size:11px;font-weight:600;overflow-wrap:anywhere;}',
        '.rt-pin{margin-top:10px;padding:8px 10px;border-radius:10px;background:var(--primary-soft);border:1px dashed var(--primary);color:var(--text-secondary);font-size:11.8px;line-height:1.65;overflow-wrap:anywhere;}',
        '.rt-pin strong{color:var(--primary-strong);}',
        '.rt-prompt-line{font-size:13px;margin-bottom:12px;color:var(--text-secondary);display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;}',
        '.rt-prompt-line strong{color:var(--text);font-size:14px;}',
        '.rt-slider-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12.8px;font-weight:600;color:var(--text-secondary);margin-bottom:6px;}',
        '.rt-temp-val strong{font-family:var(--mono);font-size:20px;color:var(--primary-strong);}',
        '.rt-range{width:100%;height:32px;accent-color:var(--primary);cursor:pointer;touch-action:manipulation;}',
        '.rt-scale{display:flex;justify-content:space-between;gap:6px;font-size:10.8px;color:var(--text-muted);margin-bottom:10px;}',
        '.rt-preset-row{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:14px;}',
        '.rt-preset{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:999px;padding:6px 11px;font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;min-height:34px;transition:all .16s ease;}',
        '.rt-preset:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.rt-preset.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);}',
        '.rt-bars{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;align-items:end;padding:12px 10px 8px;border:1px solid var(--border);border-radius:14px;background:var(--surface-2);min-width:0;}',
        '.rt-col{display:flex;flex-direction:column;align-items:center;min-width:0;}',
        '.rt-prob{font-family:var(--mono);font-size:12px;font-weight:700;color:var(--text);height:20px;line-height:20px;white-space:nowrap;}',
        '.rt-bar-track{width:100%;max-width:54px;height:146px;border-radius:10px 10px 6px 6px;background:var(--surface-3);display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;margin:4px 0 8px;}',
        '.rt-bar-fill{width:100%;border-radius:9px 9px 4px 4px;transition:height .22s ease;min-height:3px;}',
        '.rt-cand{font-size:12.5px;font-weight:700;color:var(--text);line-height:1.4;}',
        '.rt-cand-logit{font-family:var(--mono);font-size:9.5px;color:var(--text-muted);margin-top:2px;text-align:center;line-height:1.5;display:flex;flex-direction:column;gap:1px;min-width:0;}',
        '.rt-cand-logit span{display:block;white-space:nowrap;}',
        '.rt-formula{margin-top:12px;padding:10px 12px;border-radius:12px;background:var(--surface-2);border:1px solid var(--border);display:flex;flex-direction:column;gap:5px;min-width:0;}',
        '.rt-formula-main{font-family:var(--mono);font-size:11.8px;font-weight:700;color:var(--primary-strong);overflow-wrap:anywhere;}',
        '.rt-formula-sub{font-size:11.4px;color:var(--text-muted);line-height:1.65;overflow-wrap:anywhere;}',
        '.rt-verdict{margin-top:10px;padding:11px 12px;border-radius:12px;border:1px solid var(--border);background:var(--surface-2);min-width:0;}',
        '.rt-verdict-title{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 10px;font-size:13px;font-weight:700;margin-bottom:5px;}',
        '.rt-top-word{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--surface);border:1px solid var(--border);color:var(--text-secondary);}',
        '.rt-verdict p{margin:0;font-size:12.3px;line-height:1.7;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.rt-verdict-cool{border-color:var(--primary);background:var(--primary-soft);}',
        '.rt-verdict-cool .rt-verdict-title{color:var(--primary-strong);}',
        '.rt-verdict-warm{border-color:var(--success);background:var(--success-soft);}',
        '.rt-verdict-warm .rt-verdict-title{color:var(--success-strong);}',
        '.rt-verdict-hot{border-color:var(--danger);background:var(--danger-soft);}',
        '.rt-verdict-hot .rt-verdict-title{color:var(--danger);}',
        '@media (prefers-reduced-motion: reduce){.rt-step{animation:none;}}',
        '@media (max-width:520px){',
        '.rt-bars{gap:5px;padding:10px 6px 8px;}',
        '.rt-prob{font-size:10.5px;}',
        '.rt-cand{font-size:11.5px;}',
        '.rt-bar-track{height:120px;}',
        '.rt-subtab{flex:1 1 auto;justify-content:center;}',
        '}'
      ].join('\n');

      var qButtons = '';
      for (var qi = 0; qi < RT_QUESTIONS.length; qi++) {
        qButtons += '<button type="button" class="rt-q-btn' + (qi === 0 ? ' is-active' : '') + '" data-rt-q="' + qi + '" aria-pressed="' + (qi === 0 ? 'true' : 'false') + '">' +
          '<span class="rt-q-tag">' + esc(RT_QUESTIONS[qi].tag) + '</span>' + esc(RT_QUESTIONS[qi].short) +
        '</button>';
      }

      var barCols = '';
      for (var ci = 0; ci < RT_CANDS.length; ci++) {
        barCols += '<div class="rt-col">' +
          '<div class="rt-prob" data-rt-prob="' + ci + '">0%</div>' +
          '<div class="rt-bar-track"><div class="rt-bar-fill" data-rt-fill="' + ci + '" style="height:1.4%;background:' + RT_CANDS[ci].color + ';"></div></div>' +
          '<div class="rt-cand">' + esc(RT_CANDS[ci].name) + '</div>' +
          '<div class="rt-cand-logit" data-rt-logit="' + ci + '"><span>logit ' + RT_LOGITS[ci].toFixed(2) + '</span><span>÷T = ' + (RT_LOGITS[ci] / 0.7).toFixed(2) + '</span></div>' +
        '</div>';
      }

      return '<style>' + style + '</style>' +
        '<div class="rt-root">' +
          '<div class="rt-subtabs" role="tablist" aria-label="RAG 与 Temperature 子实验切换">' +
            '<button type="button" class="rt-subtab is-active" data-rt-tab="rag" role="tab" aria-selected="true">① RAG 防幻觉开关对比</button>' +
            '<button type="button" class="rt-subtab" data-rt-tab="temp" role="tab" aria-selected="false">② Temperature 采样实验室</button>' +
          '</div>' +
          '<div class="rt-panel" data-rt-panel="rag">' +
            '<div class="rt-block">' +
              '<div class="rt-toggle-row">' +
                '<button type="button" class="rt-toggle" data-rt-mode="off" aria-pressed="false">关闭 RAG（纯预训练模型）</button>' +
                '<button type="button" class="rt-toggle is-active" data-rt-mode="on" aria-pressed="true">开启 RAG（外挂向量库）</button>' +
              '</div>' +
              '<div class="rt-compare-hint"><strong>关闭 RAG：</strong>只靠参数记忆 → 知识截止 2024 年且无企业私有数据，容易触发幻觉警告、自信编造错误答案。<br><strong>开启 RAG：</strong>Query 向量化 → Milvus 向量库 Top-2 召回（余弦相似度 0.94 / 0.89）→ 拼接 Prompt → 带出处精准作答，且不修改模型权重。</div>' +
              '<div class="rt-q-row">' + qButtons + '</div>' +
              '<div id="rtRagOut">' + rtRagHtml('on', 0) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="rt-panel" data-rt-panel="temp" hidden>' +
            '<div class="rt-block">' +
              '<div class="rt-prompt-line"><span>给定前文：</span><strong>“成都的特色美食有____”</strong></div>' +
              '<div class="rt-slider-head">' +
                '<label for="rtTempRange">Temperature 温度滑块（0.1 ~ 1.8）</label>' +
                '<span class="rt-temp-val"><strong id="rtTempVal">0.70</strong></span>' +
              '</div>' +
              '<input type="range" id="rtTempRange" class="rt-range" min="0.1" max="1.8" step="0.05" value="0.7" aria-label="Temperature 温度，范围 0.1 到 1.8">' +
              '<div class="rt-scale"><span>0.1 稳重精准</span><span>0.7 均衡</span><span>1.8 脑洞发散</span></div>' +
              '<div class="rt-preset-row">' +
                '<button type="button" class="rt-preset" data-rt-temp="0.1">0.1 极稳</button>' +
                '<button type="button" class="rt-preset is-active" data-rt-temp="0.7">0.7 均衡</button>' +
                '<button type="button" class="rt-preset" data-rt-temp="1.6">1.6 脑洞</button>' +
              '</div>' +
              '<div class="rt-bars" id="rtBars">' + barCols + '</div>' +
              '<div class="rt-formula" id="rtFormula"></div>' +
              '<div class="rt-verdict" id="rtTempVerdict"></div>' +
            '</div>' +
          '</div>' +
        '</div>';
    },
    bind: function (container) {
      if (ragTempCleanup) { ragTempCleanup(); ragTempCleanup = null; }
      if (!container || typeof container.querySelector !== 'function') return;
      if (!hasRoot(container, 'rt-root')) return;
      ragTempCleanup = setupRagTemp(container);
    },
    cleanup: function () {
      if (ragTempCleanup) { ragTempCleanup(); ragTempCleanup = null; }
    }
  };

  /* ==================== 实验 7：smote-leak ==================== */

  var SL_W = 460;
  var SL_H = 280;

  function slRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function slGauss(rng) {
    var u1 = Math.max(rng(), 1e-9);
    var u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  var SL_DATA = (function () {
    var rng = slRng(20260617);
    var blue = [];
    var i;
    for (i = 0; i < 38; i++) {
      blue.push({
        x: clamp(0.34 + slGauss(rng) * 0.115, 0.05, 0.95),
        y: clamp(0.60 + slGauss(rng) * 0.115, 0.06, 0.94)
      });
    }
    for (i = 0; i < 22; i++) {
      blue.push({
        x: clamp(0.73 + slGauss(rng) * 0.095, 0.05, 0.95),
        y: clamp(0.32 + slGauss(rng) * 0.095, 0.06, 0.94)
      });
    }
    var red = [
      { x: 0.30, y: 0.64 },
      { x: 0.43, y: 0.52 },
      { x: 0.55, y: 0.61 },
      { x: 0.47, y: 0.41 },
      { x: 0.64, y: 0.45 },
      { x: 0.59, y: 0.70 }
    ];
    var pairs = [];
    var synth = [];
    var lines = [];
    var seen = {};
    for (i = 0; i < red.length; i++) {
      var best = -1;
      var bestD = Infinity;
      for (var j = 0; j < red.length; j++) {
        if (j === i) continue;
        var dx = red[i].x - red[j].x;
        var dy = red[i].y - red[j].y;
        var d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = j; }
      }
      pairs.push(best);
      var key = Math.min(i, best) + '-' + Math.max(i, best);
      if (!seen[key]) {
        seen[key] = true;
        lines.push({ from: i, to: best });
      }
      var ts = [0.20 + 0.08 * (i % 3), 0.48 + 0.05 * (i % 3), 0.76 + 0.04 * (i % 3)];
      for (var k = 0; k < ts.length; k++) {
        var t = ts[k];
        synth.push({
          x: red[i].x + (red[best].x - red[i].x) * t,
          y: red[i].y + (red[best].y - red[i].y) * t,
          from: i,
          to: best
        });
      }
    }
    var keepBlue = [5, 16, 27, 42, 50, 57];
    var kept = {};
    for (i = 0; i < keepBlue.length; i++) kept[keepBlue[i]] = true;
    return { blue: blue, red: red, synth: synth, lines: lines, keepBlue: keepBlue, kept: kept, pairs: pairs };
  })();

  function slModeInfo(mode) {
    if (mode === 'undersample') {
      return {
        title: '② 随机欠采样',
        badge: '平衡但丢信息',
        tone: 'warning',
        desc: '从 60 个蓝点里随机只保留 6 个，其余 54 个（90%）全部变灰划掉。正负样本变成 6:6 看似平衡，但白白扔掉了 90% 的正常用户特征信息，模型见过的正常行为太少、边界不稳定，而且每次下采样结果还不一样。',
        stats: [
          { label: '正常样本', value: '6 / 60' },
          { label: '丢弃蓝点', value: '54 个（90%）', tone: 'warning' },
          { label: '欺诈样本', value: '6' },
          { label: '新合成样本', value: '0' },
          { label: '信息保留率', value: '10%', tone: 'warning' }
        ]
      };
    }
    if (mode === 'smote') {
      return {
        title: '③ SMOTE 过采样',
        badge: '推荐 · 不丢信息',
        tone: 'success',
        desc: '对每个红点找最近邻红点，在两点连线上做线性插值：x_new = x_i + λ·(x_zi − x_i)，λ ∈ (0, 1)。6 个红点各生成 3 个金色新样本，共 +18 个。注意：不是简单复制粘贴，而是连线上的“混血”新样本；60 个蓝点一个不丢。',
        stats: [
          { label: '正常样本', value: '60（全部保留）', tone: 'success' },
          { label: '欺诈 6 → 24', value: '合成 +18 个', tone: 'success' },
          { label: '样本总数', value: '84' },
          { label: '欺诈占比', value: '28.6%', tone: 'success' },
          { label: '信息保留率', value: '100%', tone: 'success' }
        ]
      };
    }
    if (mode === 'leak') {
      return {
        title: '④ 切分前 SMOTE（泄露陷阱 ❌）',
        badge: '数据泄露',
        tone: 'danger',
        desc: '先对全体数据 SMOTE 再切分训练/测试：合成点与原始红点高度相似，会同时落进训练集和测试集，测试集不再是“没见过的数据”。结果离线评分虚高到 98%，一上线面对真实新客群就跌到 61%。正确做法：先切分，再只对训练集做 SMOTE。',
        stats: [
          { label: '离线验证分', value: '98%（虚高）', tone: 'danger' },
          { label: '上线真实分', value: '61%（崩盘）', tone: 'danger' },
          { label: '根因', value: '测试集近亲泄漏', tone: 'danger' },
          { label: '正确顺序', value: '先切分，后 SMOTE', tone: 'success' }
        ]
      };
    }
    return {
      title: '① 原始不平衡',
      badge: '多数类主导',
      tone: 'danger',
      desc: '60 个蓝点（正常用户）+ 6 个红点（欺诈样本，仅占 9.1%）。直接训练分类器时，模型只要把所有样本都猜成“正常”，准确率就有 90.9%，于是偷懒全猜正常——6 个欺诈样本全部漏检，欺诈召回率 = 0%。',
      stats: [
        { label: '正常样本', value: '60' },
        { label: '欺诈样本', value: '6（占 9.1%）' },
        { label: '欺诈召回率', value: '0%', tone: 'danger' },
        { label: '表面准确率', value: '90.9%（假象）', tone: 'warning' },
        { label: '漏检欺诈', value: '6 / 6', tone: 'danger' }
      ]
    };
  }

  function slDrawAxes(ctx, pal, padL, padT, pw, ph) {
    var gx;
    var gy;
    ctx.save();
    roundRectPath(ctx, padL, padT, pw, ph, 10);
    ctx.fillStyle = pal.bg;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (gx = 1; gx < 6; gx++) {
      var x = padL + (pw * gx) / 6;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, padT);
      ctx.lineTo(x + 0.5, padT + ph);
      ctx.stroke();
    }
    for (gy = 1; gy < 5; gy++) {
      var y = padT + (ph * gy) / 5;
      ctx.beginPath();
      ctx.moveTo(padL, y + 0.5);
      ctx.lineTo(padL + pw, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = pal.muted;
    ctx.font = '10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.fillText('特征① 消费频次 →', padL + pw - 4, padT + ph + 8);
    ctx.textAlign = 'left';
    ctx.fillText('↑ 特征② 夜间交易占比', padL, padT + ph + 8);
    ctx.restore();
  }

  function slDrawDiamond(ctx, x, y, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  function slDrawLeakCanvas(ctx, pal) {
    ctx.clearRect(0, 0, SL_W, SL_H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, SL_W, SL_H);
    var boxes = [
      { x: 12, y: 10, w: 214, h: 244, good: false, title: '❌ 先 SMOTE 再切分' },
      { x: 234, y: 10, w: 214, h: 244, good: true, title: '✅ 先切分，仅训练集 SMOTE' }
    ];
    var trainBlue = [
      [0.15, 0.22], [0.32, 0.18], [0.50, 0.28], [0.72, 0.20], [0.85, 0.35], [0.22, 0.50],
      [0.42, 0.45], [0.62, 0.55], [0.78, 0.62], [0.15, 0.78], [0.38, 0.82], [0.86, 0.82]
    ];
    var trainRed = [[0.35, 0.65], [0.60, 0.35]];
    var trainGold = [[0.48, 0.50], [0.70, 0.45], [0.28, 0.62], [0.55, 0.75], [0.80, 0.70]];
    var testBlue = [[0.30, 0.20], [0.70, 0.82]];
    var testRed = [[0.50, 0.50], [0.35, 0.75]];
    var testGold = [[0.25, 0.40], [0.68, 0.30], [0.45, 0.65], [0.75, 0.55]];
    var b;
    var i;
    var px;
    var py;

    for (var bi = 0; bi < boxes.length; bi++) {
      b = boxes[bi];
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fillStyle = pal.surface;
      ctx.fill();
      ctx.strokeStyle = b.good ? '#10b981' : '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.save();
      ctx.fillStyle = b.good ? '#0f9f77' : '#dc3f4d';
      if (isDarkTheme()) ctx.fillStyle = b.good ? '#41d3a4' : '#ff7f8a';
      ctx.font = 'bold 11.5px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(b.title, b.x + 10, b.y + 8);
      ctx.restore();

      var rx = b.x + 10;
      var ry = b.y + 32;
      var rw = b.w - 20;
      var rh = 146;
      var gap = 6;
      var trainW = Math.round(rw * 0.66);
      var testW = rw - trainW - gap;
      var tX = rx + trainW + gap;

      roundRectPath(ctx, rx, ry, trainW, rh, 8);
      ctx.fillStyle = isDarkTheme() ? 'rgba(59,130,246,0.14)' : 'rgba(59,130,246,0.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(59,130,246,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      roundRectPath(ctx, tX, ry, testW, rh, 8);
      ctx.fillStyle = b.good
        ? (isDarkTheme() ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.10)')
        : (isDarkTheme() ? 'rgba(239,68,68,0.16)' : 'rgba(239,68,68,0.10)');
      ctx.fill();
      ctx.strokeStyle = b.good ? 'rgba(16,185,129,0.6)' : 'rgba(239,68,68,0.6)';
      ctx.stroke();

      ctx.save();
      ctx.font = '9.5px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('训练集', rx + 5, ry + 5);
      ctx.fillText('测试集', tX + 4, ry + 5);
      ctx.restore();

      var py0 = ry + 16;
      var phInner = rh - 22;
      for (i = 0; i < trainBlue.length; i++) {
        px = rx + trainBlue[i][0] * trainW;
        py = py0 + trainBlue[i][1] * phInner;
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#3b82f6';
        ctx.fill();
      }
      for (i = 0; i < trainRed.length; i++) {
        px = rx + trainRed[i][0] * trainW;
        py = py0 + trainRed[i][1] * phInner;
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
      }
      for (i = 0; i < trainGold.length; i++) {
        px = rx + trainGold[i][0] * trainW;
        py = py0 + trainGold[i][1] * phInner;
        slDrawDiamond(ctx, px, py, 4, '#f59e0b', '#b45309');
      }
      for (i = 0; i < testBlue.length; i++) {
        px = tX + testBlue[i][0] * testW;
        py = py0 + testBlue[i][1] * phInner;
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#3b82f6';
        ctx.fill();
      }
      for (i = 0; i < testRed.length; i++) {
        px = tX + testRed[i][0] * testW;
        py = py0 + testRed[i][1] * phInner;
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
      }
      if (!b.good) {
        for (i = 0; i < testGold.length; i++) {
          px = tX + testGold[i][0] * testW;
          py = py0 + testGold[i][1] * phInner;
          slDrawDiamond(ctx, px, py, 4.2, '#f59e0b', '#b45309');
        }
      }

      var noteY = ry + rh + 8;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      if (b.good) {
        ctx.fillStyle = isDarkTheme() ? '#41d3a4' : '#0f9f77';
        ctx.font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillText('测试集保持原始未见样本 ✓', rx, noteY);
        ctx.fillStyle = pal.text;
        ctx.font = '10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillText('离线 92% ≈ 上线 90%（评分可信）', rx, noteY + 18);
      } else {
        ctx.fillStyle = isDarkTheme() ? '#ff7f8a' : '#dc3f4d';
        ctx.font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillText('测试集混入合成点与源样本近亲 ✗', rx, noteY);
        ctx.fillStyle = pal.text;
        ctx.font = '10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillText('离线 98%（虚高）→ 上线 61%（崩盘）', rx, noteY + 18);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = pal.muted;
    ctx.font = '9.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('金菱形 = SMOTE 合成的新样本（红框标出泄漏位置）', SL_W / 2, SL_H - 5);
    ctx.restore();
  }

  function drawSlCanvas(canvas, mode) {
    var ctx = getCanvas(canvas);
    if (!ctx) return;
    var pal = canvasPalette();
    if (mode === 'leak') {
      slDrawLeakCanvas(ctx, pal);
      return;
    }
    ctx.clearRect(0, 0, SL_W, SL_H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, SL_W, SL_H);

    var padL = 40;
    var padR = 14;
    var padT = 34;
    var padB = 36;
    var pw = SL_W - padL - padR;
    var ph = SL_H - padT - padB;
    function mx(x) { return padL + x * pw; }
    function my(y) { return padT + (1 - y) * ph; }

    slDrawAxes(ctx, pal, padL, padT, pw, ph);

    var i;
    var p;
    ctx.save();
    roundRectPath(ctx, padL, padT, pw, ph, 10);
    ctx.clip();

    if (mode === 'undersample') {
      for (i = 0; i < SL_DATA.blue.length; i++) {
        if (SL_DATA.kept[i]) continue;
        p = SL_DATA.blue[i];
        var gx = mx(p.x);
        var gy = my(p.y);
        ctx.beginPath();
        ctx.arc(gx, gy, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = isDarkTheme() ? 'rgba(148,163,184,0.42)' : 'rgba(148,163,184,0.55)';
        ctx.fill();
        ctx.strokeStyle = isDarkTheme() ? 'rgba(148,163,184,0.65)' : 'rgba(100,116,139,0.75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(gx - 3.6, gy - 3.6);
        ctx.lineTo(gx + 3.6, gy + 3.6);
        ctx.moveTo(gx + 3.6, gy - 3.6);
        ctx.lineTo(gx - 3.6, gy + 3.6);
        ctx.stroke();
      }
    }

    if (mode === 'smote') {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = isDarkTheme() ? 'rgba(255,127,138,0.85)' : 'rgba(220,63,77,0.75)';
      ctx.lineWidth = 1.6;
      for (i = 0; i < SL_DATA.lines.length; i++) {
        var ln = SL_DATA.lines[i];
        ctx.beginPath();
        ctx.moveTo(mx(SL_DATA.red[ln.from].x), my(SL_DATA.red[ln.from].y));
        ctx.lineTo(mx(SL_DATA.red[ln.to].x), my(SL_DATA.red[ln.to].y));
        ctx.stroke();
      }
      ctx.restore();
    }

    for (i = 0; i < SL_DATA.blue.length; i++) {
      if (mode === 'undersample' && !SL_DATA.kept[i]) continue;
      p = SL_DATA.blue[i];
      ctx.beginPath();
      ctx.arc(mx(p.x), my(p.y), 4.1, 0, Math.PI * 2);
      ctx.fillStyle = '#3b82f6';
      ctx.fill();
      ctx.strokeStyle = pal.bg;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (mode === 'smote') {
      for (i = 0; i < SL_DATA.synth.length; i++) {
        p = SL_DATA.synth[i];
        slDrawDiamond(ctx, mx(p.x), my(p.y), 4.8, '#f59e0b', '#ffffff');
      }
    }

    for (i = 0; i < SL_DATA.red.length; i++) {
      p = SL_DATA.red[i];
      ctx.beginPath();
      ctx.arc(mx(p.x), my(p.y), 5.6, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.strokeStyle = pal.bg;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();

    var leftText = '正常 ' + (mode === 'undersample' ? '6' : '60') + ' · 欺诈 ' + (mode === 'smote' ? '6+18合成' : '6');
    drawTag(ctx, leftText, padL + 2, 6, pal.surface, pal.text);
    var statusText = '欺诈召回率 0%';
    var statusColor = '#dc3f4d';
    if (mode === 'undersample') { statusText = '信息损失 90%'; statusColor = '#a86400'; }
    if (mode === 'smote') { statusText = '合成 +18 个新样本'; statusColor = '#0f9f77'; }
    ctx.save();
    ctx.font = 'bold 11px "Microsoft YaHei", "PingFang SC", sans-serif';
    var tw = ctx.measureText(statusText).width + 14;
    ctx.restore();
    var tagColor = statusColor;
    if (isDarkTheme()) {
      if (mode === 'raw') tagColor = '#ff7f8a';
      else if (mode === 'undersample') tagColor = '#ffc15a';
      else tagColor = '#41d3a4';
    }
    drawTag(ctx, statusText, padL + pw - tw - 2, 6, pal.surface, tagColor);
  }

  function setupSmoteLeak(container) {
    var scope = createScope();
    var state = { mode: 'raw' };

    function sync() {
      var btns = container.querySelectorAll('[data-sl-mode]');
      for (var i = 0; i < btns.length; i++) {
        var active = btns[i].getAttribute('data-sl-mode') === state.mode;
        btns[i].classList.toggle('is-active', active);
        btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      var canvas = container.querySelector('#slCanvas');
      drawSlCanvas(canvas, state.mode);
      var info = slModeInfo(state.mode);
      var titleEl = container.querySelector('#slModeTitle');
      if (titleEl) titleEl.textContent = info.title;
      var badgeEl = container.querySelector('#slModeBadge');
      if (badgeEl) {
        badgeEl.textContent = info.badge;
        badgeEl.className = 'badge ' + info.tone;
      }
      var descEl = container.querySelector('#slModeDesc');
      if (descEl) descEl.textContent = info.desc;
      var statsEl = container.querySelector('#slStats');
      if (statsEl) {
        var html = '';
        for (var s = 0; s < info.stats.length; s++) {
          var st = info.stats[s];
          html += '<div class="sl-stat' + (st.tone ? ' sl-stat-' + st.tone : '') + '">' +
            '<span>' + esc(st.label) + '</span><strong>' + esc(st.value) + '</strong></div>';
        }
        statsEl.innerHTML = html;
      }
      var leakEl = container.querySelector('#slLeak');
      if (leakEl) leakEl.hidden = state.mode !== 'leak';
    }

    scope.on(container, 'click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var btn = t.closest('[data-sl-mode]');
      if (!btn) return;
      var mode = btn.getAttribute('data-sl-mode');
      if (mode !== 'raw' && mode !== 'undersample' && mode !== 'smote' && mode !== 'leak') return;
      if (mode === state.mode) return;
      state.mode = mode;
      sync();
    });

    scope.watchTheme(function () {
      drawSlCanvas(container.querySelector('#slCanvas'), state.mode);
    });

    sync();
    return function () { scope.dispose(); };
  }

  var smoteCleanup = null;

  var labSmoteLeak = {
    id: 'smote-leak',
    moduleId: 'm3',
    moduleLabel: '模块三 · 数据采集与标注质检',
    title: 'SMOTE 少数类插值 & 数据泄露对比实验室',
    subtitle: '一键切换原始不平衡 / 随机欠采样 / SMOTE 连线插值 / 切分前后 SMOTE 对比，看懂样本合成与数据泄露陷阱',
    renderHtml: function () {
      var style = [
        '.sl-root{display:flex;flex-direction:column;gap:14px;min-width:0;color:var(--text);}',
        '.sl-root *{box-sizing:border-box;}',
        '.sl-ops{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0;}',
        '.sl-op{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);border-radius:12px;padding:10px 12px;font:inherit;font-size:12.8px;font-weight:600;cursor:pointer;min-height:46px;text-align:left;line-height:1.45;transition:all .18s ease;overflow-wrap:anywhere;}',
        '.sl-op:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.sl-op.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);box-shadow:0 2px 8px rgba(59,99,246,.14);}',
        '.sl-op[data-sl-mode="leak"].is-active{background:var(--danger-soft);border-color:var(--danger);color:var(--danger);box-shadow:none;}',
        '.sl-op[data-sl-mode="smote"].is-active{background:var(--success-soft);border-color:var(--success);color:var(--success-strong);box-shadow:none;}',
        '.sl-main{display:grid;grid-template-columns:minmax(0,1.22fr) minmax(0,1fr);gap:14px;align-items:start;min-width:0;}',
        '.sl-card{border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:14px;min-width:0;box-shadow:var(--shadow-sm);}',
        '.sl-canvas-wrap{width:100%;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--surface-2);}',
        '.sl-canvas-wrap canvas{display:block;width:100%;max-width:100%;height:auto;}',
        '.sl-legend{display:flex;flex-wrap:wrap;gap:7px 14px;margin-top:10px;font-size:11.3px;color:var(--text-secondary);line-height:1.5;}',
        '.sl-legend span{display:inline-flex;align-items:center;gap:5px;}',
        '.sl-dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex:0 0 auto;}',
        '.sl-dot-blue{background:#3b82f6;}',
        '.sl-dot-red{background:#ef4444;}',
        '.sl-dot-gold{background:#f59e0b;transform:rotate(45deg);border-radius:2px;}',
        '.sl-dot-grey{background:#94a3b8;}',
        '.sl-info-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;font-size:14px;}',
        '.sl-desc{margin:0 0 12px;font-size:12.6px;line-height:1.75;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.sl-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0;}',
        '.sl-stat{border:1px solid var(--border);border-radius:11px;background:var(--surface-2);padding:8px 10px;display:flex;flex-direction:column;gap:3px;min-width:0;}',
        '.sl-stat span{font-size:10.8px;color:var(--text-muted);line-height:1.4;}',
        '.sl-stat strong{font-size:13px;color:var(--text);line-height:1.4;overflow-wrap:anywhere;}',
        '.sl-stat-danger{border-color:var(--danger);background:var(--danger-soft);}',
        '.sl-stat-danger strong{color:var(--danger);}',
        '.sl-stat-warning{border-color:var(--warning);background:var(--warning-soft);}',
        '.sl-stat-warning strong{color:var(--warning);}',
        '.sl-stat-success{border-color:var(--success);background:var(--success-soft);}',
        '.sl-stat-success strong{color:var(--success-strong);}',
        '.sl-leak{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;min-width:0;}',
        '.sl-leak[hidden]{display:none;}',
        '.sl-flow{border:1px solid var(--border);border-radius:14px;padding:13px;background:var(--surface);min-width:0;box-shadow:var(--shadow-sm);}',
        '.sl-flow-bad{border-color:var(--danger);background:var(--danger-soft);}',
        '.sl-flow-good{border-color:var(--success);background:var(--success-soft);}',
        '.sl-flow-title{font-size:13px;font-weight:700;margin-bottom:10px;line-height:1.5;}',
        '.sl-flow-bad .sl-flow-title{color:var(--danger);}',
        '.sl-flow-good .sl-flow-title{color:var(--success-strong);}',
        '.sl-chain{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:12px;}',
        '.sl-node{display:inline-flex;align-items:center;padding:6px 9px;border-radius:9px;background:var(--surface);border:1px solid var(--border);font-size:11.5px;line-height:1.45;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.sl-node-gold{border-color:#f59e0b;color:var(--warning);}',
        '.sl-node-bad{border-color:var(--danger);color:var(--danger);font-weight:600;}',
        '.sl-node-good{border-color:var(--success);color:var(--success-strong);font-weight:600;}',
        '.sl-arrow{color:var(--text-muted);font-size:12px;font-weight:700;}',
        '.sl-score-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0;}',
        '.sl-score{border-radius:11px;padding:9px 10px;background:var(--surface);border:1px solid var(--border);display:flex;flex-direction:column;gap:2px;min-width:0;}',
        '.sl-score small{font-size:10.5px;color:var(--text-muted);}',
        '.sl-score strong{font-family:var(--mono);font-size:20px;line-height:1.25;}',
        '.sl-score span{font-size:10.8px;color:var(--text-muted);}',
        '.sl-score-bad strong{color:var(--danger);}',
        '.sl-score-good strong{color:var(--success-strong);}',
        '.sl-leak-note{border:1px dashed var(--primary);border-radius:12px;background:var(--primary-soft);padding:10px 12px;font-size:12px;line-height:1.7;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.sl-leak-note strong{color:var(--primary-strong);}',
        '@media (max-width:760px){',
        '.sl-main{grid-template-columns:minmax(0,1fr);}',
        '.sl-leak{grid-template-columns:minmax(0,1fr);}',
        '}',
        '@media (max-width:430px){',
        '.sl-ops{grid-template-columns:minmax(0,1fr);}',
        '}'
      ].join('\n');

      return '<style>' + style + '</style>' +
        '<div class="sl-root">' +
          '<div class="sl-ops" role="group" aria-label="SMOTE 与数据泄露操作切换">' +
            '<button type="button" class="sl-op is-active" data-sl-mode="raw" aria-pressed="true">① 原始不平衡</button>' +
            '<button type="button" class="sl-op" data-sl-mode="undersample" aria-pressed="false">② 随机欠采样</button>' +
            '<button type="button" class="sl-op" data-sl-mode="smote" aria-pressed="false">③ SMOTE 过采样（亮点）</button>' +
            '<button type="button" class="sl-op" data-sl-mode="leak" aria-pressed="false">④ 切分前 vs 切分后 SMOTE</button>' +
          '</div>' +
          '<div class="sl-main">' +
            '<div class="sl-card">' +
              '<div class="sl-canvas-wrap">' +
                '<canvas id="slCanvas" width="460" height="280" role="img" aria-label="SMOTE 少数类插值与数据切分对比散点图" style="display:block;width:100%;max-width:100%;height:auto;"></canvas>' +
              '</div>' +
              '<div class="sl-legend">' +
                '<span><i class="sl-dot sl-dot-blue"></i>正常用户（60 个蓝点）</span>' +
                '<span><i class="sl-dot sl-dot-red"></i>欺诈样本（6 个红点，占 9.1%）</span>' +
                '<span><i class="sl-dot sl-dot-gold"></i>SMOTE 合成点（18 个金菱形）</span>' +
                '<span><i class="sl-dot sl-dot-grey"></i>被丢弃的多数类样本</span>' +
              '</div>' +
            '</div>' +
            '<div class="sl-card">' +
              '<div class="sl-info-head"><strong id="slModeTitle">① 原始不平衡</strong><span class="badge danger" id="slModeBadge">多数类主导</span></div>' +
              '<p class="sl-desc" id="slModeDesc"></p>' +
              '<div class="sl-stats" id="slStats"></div>' +
            '</div>' +
          '</div>' +
          '<div class="sl-leak" id="slLeak" hidden>' +
            '<div class="sl-flow sl-flow-bad">' +
              '<div class="sl-flow-title">❌ 错误：先 SMOTE 再切分（泄露陷阱）</div>' +
              '<div class="sl-chain">' +
                '<span class="sl-node">原始 66 条</span><span class="sl-arrow">→</span>' +
                '<span class="sl-node sl-node-gold">全体 SMOTE +18 条（84 条）</span><span class="sl-arrow">→</span>' +
                '<span class="sl-node">随机切分训练 59 / 测试 25</span><span class="sl-arrow">→</span>' +
                '<span class="sl-node sl-node-bad">测试集混入合成点与源样本“近亲”</span>' +
              '</div>' +
              '<div class="sl-score-row">' +
                '<div class="sl-score sl-score-bad"><small>离线验证分（虚高）</small><strong>98%</strong><span>测试集泄露了答案</span></div>' +
                '<div class="sl-score sl-score-bad"><small>上线真实分（崩盘）</small><strong>61%</strong><span>遇到真实新样本就露馅</span></div>' +
              '</div>' +
            '</div>' +
            '<div class="sl-flow sl-flow-good">' +
              '<div class="sl-flow-title">✅ 正确：先切分，再仅对训练集 SMOTE</div>' +
              '<div class="sl-chain">' +
                '<span class="sl-node">原始 66 条</span><span class="sl-arrow">→</span>' +
                '<span class="sl-node">先切分：训练 46 / 测试 20</span><span class="sl-arrow">→</span>' +
                '<span class="sl-node sl-node-gold">只对训练集 SMOTE 合成</span><span class="sl-arrow">→</span>' +
                '<span class="sl-node sl-node-good">测试集保持原始未见样本</span>' +
              '</div>' +
              '<div class="sl-score-row">' +
                '<div class="sl-score sl-score-good"><small>离线验证分（可信）</small><strong>92%</strong><span>衡量真实泛化能力</span></div>' +
                '<div class="sl-score sl-score-good"><small>上线真实分（稳定）</small><strong>90%</strong><span>离线 ≈ 上线，无泄露</span></div>' +
              '</div>' +
            '</div>' +
            '<div class="sl-leak-note" style="grid-column:1 / -1;">' +
              '<strong>判断口诀：</strong>任何会利用全体样本统计量的操作（SMOTE 过采样、随机欠采样、归一化 / 标准化、特征选择、缺失值填充）都必须只在<strong>训练集内部拟合</strong>；先切分，再处理训练集，测试集全程保持“没见过”。' +
            '</div>' +
          '</div>' +
        '</div>';
    },
    bind: function (container) {
      if (smoteCleanup) { smoteCleanup(); smoteCleanup = null; }
      if (!container || typeof container.querySelector !== 'function') return;
      if (!hasRoot(container, 'sl-root')) return;
      smoteCleanup = setupSmoteLeak(container);
    },
    cleanup: function () {
      if (smoteCleanup) { smoteCleanup(); smoteCleanup = null; }
    }
  };

  /* ==================== 实验 8：multimodal-label ==================== */

  var MM_MODES = [
    {
      id: 'cls',
      short: '图像分类',
      title: '图像分类（Image Classification）',
      tone: 'primary',
      text: '整张图 → 只输出 1 个类别标签（“街道”）。它不告诉你车在哪里、有几辆，更不会定位到像素。三级必考区分点：图像分类是“整图级标签”，不定位、不分个体。'
    },
    {
      id: 'det',
      short: '2D 目标检测',
      title: '2D 目标检测（Object Detection）',
      tone: 'warning',
      text: '对每个目标拉矩形框：类别 + 位置 (x, y, w, h) + 置信度。能数出“2 辆车 + 1 个行人”并定位，但框内像素不做逐像素归属。三级必考区分点：检测 = 类别 + 边界框，重点在“在哪里、有几个”。'
    },
    {
      id: 'sem',
      short: '语义分割',
      title: '语义分割（Semantic Segmentation）',
      tone: 'info',
      text: '逐像素分类：每个像素只给“类别标签”。两辆车都属于“汽车”，所以全涂同一种蓝色，彼此不区分个体。三级必考区分点：语义分割 = 逐像素 + 只分类别，同类同色、不分实例。'
    },
    {
      id: 'inst',
      short: '实例分割',
      title: '实例分割（Instance Segmentation）',
      tone: 'success',
      text: '逐像素 + 区分个体：两辆车虽同属“汽车”，但分别涂成亮蓝（汽车 #1）和翠绿（汽车 #2），像素级轮廓和个体身份都分得清。三级必考区分点：实例分割 = 逐像素 + 实例 ID，同类也要逐个编号。'
    }
  ];

  var MM_SENTENCES = [
    {
      chars: ['帮', '我', '订', '明', '天', '去', '成', '都', '旅', '游'],
      gold: ['O', 'O', 'O', 'B-TIME', 'I-TIME', 'O', 'B-LOC', 'I-LOC', 'O', 'O']
    },
    {
      chars: ['昨', '晚', '在', '上', '海', '召', '开', '了', '发', '布', '会'],
      gold: ['B-TIME', 'I-TIME', 'O', 'B-LOC', 'I-LOC', 'O', 'O', 'O', 'O', 'O', 'O']
    },
    {
      chars: ['下', '周', '五', '从', '北', '京', '出', '发', '去', '杭', '州'],
      gold: ['B-TIME', 'I-TIME', 'I-TIME', 'O', 'B-LOC', 'I-LOC', 'O', 'O', 'O', 'B-LOC', 'I-LOC']
    }
  ];

  var MM_BRUSHES = [
    { tag: 'B-TIME', hint: '时间-开始' },
    { tag: 'I-TIME', hint: '时间-续接' },
    { tag: 'B-LOC', hint: '地点-开始' },
    { tag: 'I-LOC', hint: '地点-续接' },
    { tag: 'O', hint: '非实体' }
  ];

  function mmPrepareSentence(sent) {
    var spans = [];
    var map = [];
    var i = 0;
    while (i < sent.chars.length) {
      var tag = sent.gold[i];
      if (tag.indexOf('B-') === 0) {
        var type = tag.slice(2);
        var start = i;
        var j = i + 1;
        while (j < sent.gold.length && sent.gold[j] === 'I-' + type) j++;
        var span = {
          type: type,
          typeLabel: type === 'TIME' ? '时间' : '地点',
          text: sent.chars.slice(start, j).join(''),
          start: start,
          end: j - 1,
          tags: sent.gold.slice(start, j)
        };
        spans.push(span);
        for (var k = start; k < j; k++) map[k] = span;
        i = j;
      } else {
        map[i] = null;
        i++;
      }
    }
    sent._spans = spans;
    sent._map = map;
    return sent;
  }

  (function () {
    for (var i = 0; i < MM_SENTENCES.length; i++) mmPrepareSentence(MM_SENTENCES[i]);
  })();

  function mmSvgTag(x, y, w, text, bg, color) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="19" rx="6" fill="' + bg + '"/>' +
      '<text x="' + (x + w / 2) + '" y="' + (y + 13.5) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + color + '" font-family="Microsoft YaHei, PingFang SC, sans-serif">' + esc(text) + '</text>';
  }

  function mmDetBox(x, y, w, h, color, label, labelW) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" fill="none" stroke="' + color + '" stroke-width="2.6"/>' +
      '<rect x="' + x + '" y="' + (y - 19) + '" width="' + labelW + '" height="17" rx="4" fill="' + color + '"/>' +
      '<text x="' + (x + labelW / 2) + '" y="' + (y - 7) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff" font-family="Microsoft YaHei, PingFang SC, sans-serif">' + esc(label) + '</text>';
  }

  function mmSceneBase() {
    return '<rect x="0" y="0" width="420" height="240" fill="#e6f3ff"/>' +
      '<circle cx="362" cy="34" r="17" fill="#fde68a"/>' +
      '<circle cx="306" cy="30" r="12" fill="#f1f5f9"/><circle cx="322" cy="27" r="15" fill="#f1f5f9"/><circle cx="338" cy="32" r="11" fill="#f1f5f9"/>' +
      '<rect x="14" y="46" width="46" height="104" rx="4" fill="#bfd7f0"/>' +
      '<rect x="66" y="70" width="38" height="80" rx="4" fill="#c9d9ee"/>' +
      '<rect x="330" y="44" width="52" height="106" rx="4" fill="#c3d3ec"/>' +
      '<rect x="386" y="74" width="26" height="76" rx="3" fill="#cfdcf0"/>' +
      '<g fill="#eef6ff" opacity="0.9">' +
        '<rect x="21" y="56" width="10" height="12" rx="1"/><rect x="37" y="56" width="10" height="12" rx="1"/>' +
        '<rect x="21" y="76" width="10" height="12" rx="1"/><rect x="37" y="76" width="10" height="12" rx="1"/>' +
        '<rect x="21" y="96" width="10" height="12" rx="1"/><rect x="37" y="96" width="10" height="12" rx="1"/>' +
        '<rect x="73" y="80" width="9" height="11" rx="1"/><rect x="88" y="80" width="9" height="11" rx="1"/>' +
        '<rect x="73" y="100" width="9" height="11" rx="1"/><rect x="88" y="100" width="9" height="11" rx="1"/>' +
        '<rect x="338" y="54" width="11" height="12" rx="1"/><rect x="356" y="54" width="11" height="12" rx="1"/>' +
        '<rect x="338" y="76" width="11" height="12" rx="1"/><rect x="356" y="76" width="11" height="12" rx="1"/>' +
        '<rect x="338" y="98" width="11" height="12" rx="1"/><rect x="356" y="98" width="11" height="12" rx="1"/>' +
      '</g>' +
      '<rect x="0" y="150" width="420" height="12" fill="#e2e8f0"/>' +
      '<rect x="0" y="162" width="420" height="78" fill="#64748b"/>' +
      '<line x1="8" y1="212" x2="412" y2="212" stroke="#f8fafc" stroke-width="4" stroke-dasharray="22 18"/>' +
      '<g>' +
        '<rect x="34" y="128" width="112" height="38" rx="9" fill="#ef4444"/>' +
        '<rect x="52" y="108" width="72" height="26" rx="7" fill="#b91c1c"/>' +
        '<rect x="58" y="112" width="28" height="16" rx="3" fill="#dbeafe"/>' +
        '<rect x="90" y="112" width="28" height="16" rx="3" fill="#dbeafe"/>' +
        '<circle cx="58" cy="168" r="11" fill="#1e293b"/><circle cx="58" cy="168" r="4.5" fill="#cbd5e1"/>' +
        '<circle cx="124" cy="168" r="11" fill="#1e293b"/><circle cx="124" cy="168" r="4.5" fill="#cbd5e1"/>' +
        '<circle cx="143" cy="142" r="4" fill="#fef3c7"/>' +
      '</g>' +
      '<g>' +
        '<rect x="258" y="130" width="118" height="38" rx="9" fill="#0ea5e9"/>' +
        '<rect x="276" y="110" width="78" height="26" rx="7" fill="#0369a1"/>' +
        '<rect x="282" y="114" width="30" height="16" rx="3" fill="#e0f2fe"/>' +
        '<rect x="316" y="114" width="30" height="16" rx="3" fill="#e0f2fe"/>' +
        '<circle cx="282" cy="170" r="11" fill="#1e293b"/><circle cx="282" cy="170" r="4.5" fill="#cbd5e1"/>' +
        '<circle cx="352" cy="170" r="11" fill="#1e293b"/><circle cx="352" cy="170" r="4.5" fill="#cbd5e1"/>' +
        '<circle cx="372" cy="144" r="4" fill="#fef3c7"/>' +
      '</g>' +
      '<g>' +
        '<circle cx="206" cy="120" r="10" fill="#fbbf24"/>' +
        '<rect x="199" y="130" width="14" height="26" rx="5" fill="#f97316"/>' +
        '<line x1="201" y1="156" x2="196" y2="173" stroke="#1e3a8a" stroke-width="4.5" stroke-linecap="round"/>' +
        '<line x1="211" y1="156" x2="216" y2="173" stroke="#1e3a8a" stroke-width="4.5" stroke-linecap="round"/>' +
        '<line x1="199" y1="136" x2="190" y2="150" stroke="#f97316" stroke-width="4" stroke-linecap="round"/>' +
        '<line x1="213" y1="136" x2="222" y2="150" stroke="#f97316" stroke-width="4" stroke-linecap="round"/>' +
      '</g>';
  }

  function mmSceneSvg(mode) {
    var base = mmSceneBase();
    var overlay = '';
    if (mode === 'cls') {
      overlay = '<rect x="4" y="4" width="412" height="232" rx="10" fill="none" stroke="#2563eb" stroke-width="3" stroke-dasharray="9 5"/>' +
        mmSvgTag(112, 10, 196, '整图 → 1 个标签：街道', '#1d4ed8', '#ffffff');
    } else if (mode === 'det') {
      overlay = mmSvgTag(10, 8, 146, '检测：类别 + 位置框', '#1d4ed8', '#ffffff') +
        mmDetBox(28, 104, 124, 76, '#d97706', '汽车 0.96', 74) +
        mmDetBox(252, 106, 130, 76, '#d97706', '汽车 0.92', 74) +
        mmDetBox(188, 102, 36, 74, '#059669', '行人 0.88', 70);
    } else if (mode === 'sem') {
      overlay = mmSvgTag(112, 8, 196, '语义分割：同类同色，不分个体', '#1d4ed8', '#ffffff') +
        '<rect x="0" y="150" width="420" height="12" fill="#94a3b8" opacity="0.32"/>' +
        '<rect x="0" y="162" width="420" height="78" fill="#6366f1" opacity="0.42"/>' +
        '<rect x="34" y="106" width="112" height="72" rx="11" fill="#3b82f6" opacity="0.88"/>' +
        '<rect x="258" y="108" width="118" height="72" rx="11" fill="#3b82f6" opacity="0.88"/>' +
        '<rect x="190" y="108" width="32" height="66" rx="13" fill="#22c55e" opacity="0.86"/>' +
        mmSvgTag(34, 86, 80, '汽车（同类）', '#2563eb', '#ffffff') +
        mmSvgTag(258, 88, 80, '汽车（同类）', '#2563eb', '#ffffff') +
        mmSvgTag(180, 88, 52, '行人', '#16a34a', '#ffffff') +
        mmSvgTag(10, 214, 58, '道路', '#4f46e5', '#ffffff');
    } else {
      overlay = mmSvgTag(104, 8, 212, '实例分割：同类也分个体（#1 / #2）', '#1d4ed8', '#ffffff') +
        '<rect x="0" y="150" width="420" height="12" fill="#94a3b8" opacity="0.3"/>' +
        '<rect x="0" y="162" width="420" height="78" fill="#6366f1" opacity="0.28"/>' +
        '<rect x="34" y="106" width="112" height="72" rx="11" fill="#2563eb" opacity="0.86" stroke="#1d4ed8" stroke-width="1.6"/>' +
        '<rect x="258" y="108" width="118" height="72" rx="11" fill="#10b981" opacity="0.86" stroke="#047857" stroke-width="1.6"/>' +
        '<rect x="190" y="108" width="32" height="66" rx="13" fill="#a855f7" opacity="0.86" stroke="#7c3aed" stroke-width="1.5"/>' +
        mmSvgTag(34, 86, 74, '汽车 #1', '#2563eb', '#ffffff') +
        mmSvgTag(258, 88, 74, '汽车 #2', '#059669', '#ffffff') +
        mmSvgTag(178, 88, 68, '行人 #1', '#7c3aed', '#ffffff');
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 240" role="img" aria-label="街道场景示意图：两辆汽车、一个行人和道路" style="display:block;width:100%;max-width:100%;height:auto;">' +
      base + overlay + '</svg>';
  }

  function mmModeInfo(mode) {
    for (var i = 0; i < MM_MODES.length; i++) {
      if (MM_MODES[i].id === mode) return MM_MODES[i];
    }
    return MM_MODES[0];
  }

  function mmEntitySummary(sent) {
    var parts = [];
    for (var i = 0; i < sent._spans.length; i++) {
      var sp = sent._spans[i];
      parts.push(sp.typeLabel + '实体「' + sp.text + '」→ ' + sp.tags.join(' + '));
    }
    return parts.join('；');
  }

  function mmExplain(sent, idx, actual) {
    var expected = sent.gold[idx];
    var ch = sent.chars[idx];
    var span = sent._map[idx];
    if (expected === 'O') {
      if (!actual) return '「' + ch + '」不属于时间或地点实体，应标 O（Outside，非实体）；你还没有给它标注。';
      return '「' + ch + '」不属于时间或地点实体（你标了 ' + actual + '），应标 O（Outside，非实体）。';
    }
    var prefix = expected.slice(0, 2);
    var type = expected.slice(2);
    if (prefix === 'B-') {
      if (actual === 'I-' + type) {
        return '「' + ch + '」是' + span.typeLabel + '实体「' + span.text + '」的第一个字，必须以 B-' + type + '（Begin）开头，不能先标 I-' + type + '。';
      }
      if (!actual) return '「' + ch + '」是' + span.typeLabel + '实体「' + span.text + '」的起始字，应标 ' + expected + '（Begin，实体开始）；你还没有给它标注。';
      return '「' + ch + '」是' + span.typeLabel + '实体「' + span.text + '」的起始字，应标 ' + expected + '（Begin，实体开始）。';
    }
    if (actual === 'B-' + type) {
      return '「' + ch + '」位于' + span.typeLabel + '实体「' + span.text + '」内部，应延续标 ' + expected + '（Inside）；重新标 B-' + type + ' 会把一个实体切成两段。';
    }
    if (!actual) return '「' + ch + '」是' + span.typeLabel + '实体「' + span.text + '」的一部分，应标 ' + expected + '（I- 表示实体内部续接）；你还没有给它标注。';
    return '「' + ch + '」是' + span.typeLabel + '实体「' + span.text + '」的一部分，应标 ' + expected + '（I- 表示实体内部续接）。';
  }

  function mmEmptyTags(sent) {
    var arr = [];
    for (var i = 0; i < sent.chars.length; i++) arr.push(null);
    return arr;
  }

  function mmBrushesHtml(state) {
    var html = '';
    for (var i = 0; i < MM_BRUSHES.length; i++) {
      var b = MM_BRUSHES[i];
      var active = state.brush === b.tag;
      html += '<button type="button" class="mm-brush mm-tag-' + b.tag + (active ? ' is-active' : '') + '" data-mm-brush="' + b.tag + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<span class="mm-brush-tag">' + esc(b.tag) + '</span><span class="mm-brush-hint">' + esc(b.hint) + '</span></button>';
    }
    return html;
  }

  function mmTokensHtml(sent, state) {
    var html = '';
    for (var i = 0; i < sent.chars.length; i++) {
      var tag = state.tags[i];
      var cls = 'mm-token ' + (tag ? 'mm-tag-' + tag : 'mm-tag-none');
      var mark = '';
      if (state.checked) {
        var ok = tag === sent.gold[i];
        cls += ok ? ' is-correct' : ' is-wrong';
        mark = '<span class="mm-mark">' + (ok ? '✓' : '✗') + '</span>';
      }
      html += '<button type="button" class="' + cls + '" data-mm-idx="' + i + '" aria-label="第 ' + (i + 1) + ' 个字 ' + esc(sent.chars[i]) + '，当前标签 ' + esc(tag || '未标注') + '">' +
        mark +
        '<span class="mm-ch">' + esc(sent.chars[i]) + '</span>' +
        '<span class="mm-taglabel">' + esc(tag || '未标') + '</span>' +
      '</button>';
    }
    return html;
  }

  function mmResultHtml(sent, state) {
    var html = '';
    var summary = mmEntitySummary(sent);
    if (state.revealed) {
      html += '<div class="mm-answer-box">' +
        '<strong>📖 标准答案已填入</strong>' +
        '<p>' + esc(summary) + '；其余字全部标 O。</p>' +
        '<p class="mm-tip">BIO 规则：B- 表示实体开始（Begin），I- 表示实体内部续接（Inside），O 表示非实体（Outside）。多字实体的第一个字标 B-，后续字必须全部标 I-，不能每个字都标 B-。</p>' +
      '</div>';
    }
    if (!state.checked) {
      html += '<div class="mm-hint-box">① 先点选上方“标签笔” → ② 逐字点击句子里的汉字完成标注 → ③ 点「检查标注」查看逐字对错与讲解。</div>';
      return html;
    }
    var total = sent.chars.length;
    var wrong = [];
    for (var i = 0; i < total; i++) {
      var actual = state.tags[i];
      var expected = sent.gold[i];
      if (actual !== expected) {
        wrong.push({ idx: i, ch: sent.chars[i], actual: actual, expected: expected });
      }
    }
    if (wrong.length === 0) {
      html += '<div class="mm-ok-box"><strong>🎉 全部正确（' + total + ' / ' + total + '）！</strong>' +
        '<p>' + esc(summary) + '；其余字均标 O。</p></div>';
      return html;
    }
    html += '<div class="mm-bad-box"><strong>标对 ' + (total - wrong.length) + ' / ' + total + '，有 ' + wrong.length + ' 处需要修正：</strong>' +
      '<ul class="mm-wrong-list">';
    for (var w = 0; w < wrong.length; w++) {
      var item = wrong[w];
      html += '<li>' +
        '<span class="mm-wrong-head">第 ' + (item.idx + 1) + ' 字「' + esc(item.ch) + '」：你标了 <em class="mm-tagchip mm-tagchip-bad">' + esc(item.actual || '未标注') + '</em> ❌，正确应为 <em class="mm-tagchip mm-tagchip-ok">' + esc(item.expected) + '</em> ✅</span>' +
        '<span class="mm-wrong-why">' + esc(mmExplain(sent, item.idx, item.actual)) + '</span>' +
      '</li>';
    }
    html += '</ul></div>';
    return html;
  }

  function setupMultimodal(container) {
    var scope = createScope();
    var state = {
      mode: 'cls',
      brush: 'O',
      sentIndex: 0,
      tags: mmEmptyTags(MM_SENTENCES[0]),
      checked: false,
      revealed: false
    };

    function syncMode() {
      var btns = container.querySelectorAll('[data-mm-mode]');
      for (var i = 0; i < btns.length; i++) {
        var active = btns[i].getAttribute('data-mm-mode') === state.mode;
        btns[i].classList.toggle('is-active', active);
        btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      var scene = container.querySelector('#mmScene');
      if (scene) scene.innerHTML = mmSceneSvg(state.mode);
      var info = mmModeInfo(state.mode);
      var desc = container.querySelector('#mmModeDesc');
      if (desc) {
        desc.className = 'mm-mode-desc mm-tone-' + info.tone;
        desc.innerHTML = '<strong>' + esc(info.title) + '</strong><p>' + esc(info.text) + '</p>';
      }
    }

    function syncNer() {
      var sent = MM_SENTENCES[state.sentIndex];
      var idxEl = container.querySelector('#mmSentIdx');
      if (idxEl) idxEl.textContent = '第 ' + (state.sentIndex + 1) + ' / ' + MM_SENTENCES.length + ' 句';
      var brushes = container.querySelector('#mmBrushes');
      if (brushes) brushes.innerHTML = mmBrushesHtml(state);
      var tokens = container.querySelector('#mmTokens');
      if (tokens) tokens.innerHTML = mmTokensHtml(sent, state);
      var result = container.querySelector('#mmResult');
      if (result) result.innerHTML = mmResultHtml(sent, state);
      var sentText = container.querySelector('#mmSentText');
      if (sentText) sentText.textContent = '原句：' + sent.chars.join('');
      var curBrush = container.querySelector('#mmCurBrush');
      if (curBrush) {
        curBrush.innerHTML = '当前标签笔：<em class="mm-tagchip mm-tagchip-' + state.brush + '">' + esc(state.brush) + '</em>';
      }
    }

    scope.on(container, 'click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var modeBtn = t.closest('[data-mm-mode]');
      if (modeBtn) {
        var m = modeBtn.getAttribute('data-mm-mode');
        if (m === 'cls' || m === 'det' || m === 'sem' || m === 'inst') {
          state.mode = m;
          syncMode();
        }
        return;
      }
      var brushBtn = t.closest('[data-mm-brush]');
      if (brushBtn) {
        var tag = brushBtn.getAttribute('data-mm-brush');
        if (tag) {
          state.brush = tag;
          syncNer();
        }
        return;
      }
      var tok = t.closest('[data-mm-idx]');
      if (tok) {
        var idx = parseInt(tok.getAttribute('data-mm-idx'), 10);
        var sent = MM_SENTENCES[state.sentIndex];
        if (idx >= 0 && idx < sent.chars.length) {
          state.tags[idx] = state.brush;
          if (state.revealed) state.revealed = false;
          syncNer();
        }
        return;
      }
      var act = t.closest('[data-mm-act]');
      if (act) {
        var a = act.getAttribute('data-mm-act');
        var curSent = MM_SENTENCES[state.sentIndex];
        if (a === 'check') {
          state.checked = true;
          state.revealed = false;
          syncNer();
        } else if (a === 'answer') {
          state.tags = curSent.gold.slice();
          state.checked = true;
          state.revealed = true;
          syncNer();
        } else if (a === 'next') {
          state.sentIndex = (state.sentIndex + 1) % MM_SENTENCES.length;
          state.tags = mmEmptyTags(MM_SENTENCES[state.sentIndex]);
          state.checked = false;
          state.revealed = false;
          syncNer();
        } else if (a === 'reset') {
          state.tags = mmEmptyTags(curSent);
          state.checked = false;
          state.revealed = false;
          syncNer();
        }
      }
    });

    syncMode();
    syncNer();
    return function () { scope.dispose(); };
  }

  var multimodalCleanup = null;

  var labMultimodal = {
    id: 'multimodal-label',
    moduleId: 'm3',
    moduleLabel: '模块三 · 数据采集与标注质检',
    title: '多模态标注实训台：四模式图像标注 + NER BIO 亲手标',
    subtitle: '一键切换分类 / 检测 / 语义分割 / 实例分割看穿必考区别，再亲手用 B-TIME / I-TIME / B-LOC / I-LOC / O 标注文本实体',
    renderHtml: function () {
      var style = [
        '.mm-root{display:flex;flex-direction:column;gap:14px;min-width:0;color:var(--text);}',
        '.mm-root *{box-sizing:border-box;}',
        '.mm-card{border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:14px;min-width:0;box-shadow:var(--shadow-sm);}',
        '.mm-sec-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;}',
        '.mm-sec-title{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:var(--text);line-height:1.45;}',
        '.mm-num{width:22px;height:22px;border-radius:50%;background:var(--primary);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:12px;flex:0 0 auto;}',
        '.mm-modes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:10px;}',
        '.mm-mode-btn{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:11px;padding:9px 6px;font:inherit;font-size:12.3px;font-weight:600;cursor:pointer;min-height:44px;text-align:center;line-height:1.35;transition:all .16s ease;overflow-wrap:anywhere;}',
        '.mm-mode-btn:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.mm-mode-btn.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);box-shadow:0 2px 8px rgba(59,99,246,.14);}',
        '.mm-scene-wrap{width:100%;border:1px solid var(--border);border-radius:14px;overflow:hidden;background:#e6f3ff;min-width:0;}',
        '.mm-scene-wrap svg{display:block;width:100%;max-width:100%;height:auto;}',
        '.mm-mode-desc{margin-top:10px;padding:11px 12px;border-radius:12px;border:1px solid var(--border);background:var(--surface-2);min-width:0;overflow-wrap:anywhere;}',
        '.mm-mode-desc strong{display:block;font-size:13px;margin-bottom:4px;}',
        '.mm-mode-desc p{margin:0;font-size:12.4px;line-height:1.72;color:var(--text-secondary);}',
        '.mm-tone-primary{border-color:var(--primary);background:var(--primary-soft);}',
        '.mm-tone-primary strong{color:var(--primary-strong);}',
        '.mm-tone-warning{border-color:var(--warning);background:var(--warning-soft);}',
        '.mm-tone-warning strong{color:var(--warning);}',
        '.mm-tone-info{border-color:var(--info);background:var(--info-soft);}',
        '.mm-tone-info strong{color:var(--info);}',
        '.mm-tone-success{border-color:var(--success);background:var(--success-soft);}',
        '.mm-tone-success strong{color:var(--success-strong);}',
        '.mm-summary-strip{margin-top:8px;font-size:11.4px;line-height:1.65;color:var(--text-muted);overflow-wrap:anywhere;}',
        '.mm-desc{margin:0 0 10px;font-size:12.5px;line-height:1.72;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.mm-brushes{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:10px;}',
        '.mm-brush{appearance:none;-webkit-appearance:none;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:1.5px solid transparent;border-radius:11px;padding:7px 10px;font:inherit;cursor:pointer;min-width:68px;min-height:48px;transition:all .15s ease;}',
        '.mm-brush-tag{font-family:var(--mono);font-size:12px;font-weight:700;line-height:1.2;}',
        '.mm-brush-hint{font-size:9.8px;opacity:.85;line-height:1.2;white-space:nowrap;}',
        '.mm-brush:hover{filter:brightness(1.03);}',
        '.mm-brush.is-active{box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--primary);transform:translateY(-1px);}',
        '.mm-brush.mm-tag-O{border-color:var(--border-strong);}',
        '.mm-brush.mm-tag-O.is-active{background:var(--primary-soft);color:var(--primary-strong);border-color:var(--primary);}',
        '.mm-brush-status{font-size:12px;color:var(--text-secondary);margin-bottom:10px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;}',
        '.mm-sentence-text{font-size:12.8px;font-weight:600;color:var(--text);margin-bottom:8px;line-height:1.6;overflow-wrap:anywhere;}',
        '.mm-sentence{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:12px 8px;border:1px solid var(--border);border-radius:14px;background:var(--surface-2);margin-bottom:10px;min-width:0;}',
        '.mm-token{position:relative;appearance:none;-webkit-appearance:none;min-width:48px;min-height:58px;padding:6px 4px 5px;border-radius:11px;border:1.5px solid transparent;font:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;transition:transform .12s ease,box-shadow .12s ease;flex:0 0 auto;}',
        '.mm-token:active{transform:scale(.95);}',
        '.mm-ch{font-size:20px;font-weight:700;line-height:1.08;}',
        '.mm-taglabel{font-family:var(--mono);font-size:9.5px;font-weight:700;line-height:1.2;letter-spacing:-.2px;white-space:nowrap;}',
        '.mm-mark{position:absolute;top:1px;right:4px;font-size:11px;font-weight:700;line-height:1;}',
        '.mm-token.is-correct{border-color:#0f9f77;box-shadow:inset 0 -3px 0 #0f9f77;}',
        '.mm-token.is-wrong{border-color:#dc3f4d;box-shadow:inset 0 -3px 0 #dc3f4d;}',
        '.mm-token.is-correct .mm-mark{color:#0f9f77;}',
        '.mm-token.is-wrong .mm-mark{color:#dc3f4d;}',
        '.mm-tag-B-TIME{background:#2563eb;color:#ffffff;border-color:#2563eb;}',
        '.mm-tag-I-TIME{background:#93c5fd;color:#12306b;border-color:#60a5fa;}',
        '.mm-tag-B-LOC{background:#0f9f77;color:#ffffff;border-color:#0f9f77;}',
        '.mm-tag-I-LOC{background:#8ce8c6;color:#064e3b;border-color:#34d399;}',
        '.mm-tag-O{background:var(--surface);color:var(--text-secondary);border-color:var(--border-strong);}',
        '.mm-tag-none{background:var(--surface);color:var(--text-muted);border:1.5px dashed var(--border-strong);}',
        '.mm-token.is-correct .mm-mark,.mm-token.is-wrong .mm-mark{background:var(--surface);border-radius:50%;width:15px;height:15px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;top:-5px;right:-5px;border:1.5px solid currentColor;}',
        '.mm-actions{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;}',
        '.mm-btn{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:11px;padding:9px 13px;font:inherit;font-size:12.6px;font-weight:600;cursor:pointer;min-height:42px;transition:all .16s ease;}',
        '.mm-btn:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.mm-btn-primary{background:var(--primary);border-color:var(--primary);color:#ffffff;}',
        '.mm-btn-primary:hover{background:var(--primary-strong);border-color:var(--primary-strong);color:#ffffff;}',
        '.mm-btn-gold{background:var(--warning-soft);border-color:var(--warning);color:var(--warning);}',
        '.mm-result{min-width:0;}',
        '.mm-hint-box,.mm-ok-box,.mm-bad-box,.mm-answer-box{border-radius:12px;padding:11px 12px;border:1px solid var(--border);background:var(--surface-2);font-size:12.4px;line-height:1.7;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.mm-answer-box{border-color:var(--warning);background:var(--warning-soft);margin-bottom:10px;}',
        '.mm-answer-box strong,.mm-ok-box strong,.mm-bad-box strong{display:block;font-size:13px;margin-bottom:4px;}',
        '.mm-answer-box strong{color:var(--warning);}',
        '.mm-answer-box p,.mm-ok-box p{margin:0 0 4px;}',
        '.mm-tip{font-size:11.6px;color:var(--text-secondary);}',
        '.mm-ok-box{border-color:var(--success);background:var(--success-soft);}',
        '.mm-ok-box strong{color:var(--success-strong);}',
        '.mm-bad-box{border-color:var(--danger);background:var(--danger-soft);}',
        '.mm-bad-box strong{color:var(--danger);}',
        '.mm-wrong-list{margin:6px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:7px;}',
        '.mm-wrong-list li{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;}',
        '.mm-wrong-head{font-size:12.2px;font-weight:600;color:var(--text);line-height:1.65;}',
        '.mm-wrong-why{font-size:11.8px;color:var(--text-secondary);line-height:1.65;}',
        '.mm-tagchip{display:inline-block;font-family:var(--mono);font-style:normal;font-size:10.8px;font-weight:700;padding:1px 6px;border-radius:6px;border:1px solid var(--border);vertical-align:baseline;}',
        '.mm-tagchip-ok{background:var(--success-soft);color:var(--success-strong);border-color:var(--success);}',
        '.mm-tagchip-bad{background:var(--danger-soft);color:var(--danger);border-color:var(--danger);}',
        '.mm-tagchip-B-TIME{background:#2563eb;color:#fff;border-color:#2563eb;}',
        '.mm-tagchip-I-TIME{background:#93c5fd;color:#12306b;border-color:#60a5fa;}',
        '.mm-tagchip-B-LOC{background:#0f9f77;color:#fff;border-color:#0f9f77;}',
        '.mm-tagchip-I-LOC{background:#8ce8c6;color:#064e3b;border-color:#34d399;}',
        '.mm-tagchip-O{background:var(--surface-2);color:var(--text-secondary);}',
        '@media (max-width:640px){',
        '.mm-modes{grid-template-columns:repeat(2,minmax(0,1fr));}',
        '.mm-token{min-width:44px;min-height:54px;}',
        '.mm-brush{flex:1 1 60px;min-width:58px;padding:7px 6px;}',
        '}',
        '@media (max-width:430px){',
        '.mm-sentence{gap:6px;padding:10px 5px;}',
        '.mm-token{min-width:42px;}',
        '.mm-btn{flex:1 1 auto;}',
        '}'
      ].join('\n');

      var modeBtns = '';
      for (var i = 0; i < MM_MODES.length; i++) {
        modeBtns += '<button type="button" class="mm-mode-btn' + (i === 0 ? ' is-active' : '') + '" data-mm-mode="' + MM_MODES[i].id + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' +
          (i + 1) + '. ' + esc(MM_MODES[i].short) + '</button>';
      }

      var sent0 = MM_SENTENCES[0];
      var initState = { brush: 'O', tags: mmEmptyTags(sent0), checked: false, revealed: false };
      var initInfo = MM_MODES[0];

      return '<style>' + style + '</style>' +
        '<div class="mm-root">' +
          '<div class="mm-card">' +
            '<div class="mm-sec-head">' +
              '<div class="mm-sec-title"><span class="mm-num">1</span>图像标注四模式对比台</div>' +
              '<span class="muted-small">同一张街道画面 · 4 种标注颗粒度</span>' +
            '</div>' +
            '<div class="mm-modes" role="group" aria-label="图像标注四模式切换">' + modeBtns + '</div>' +
            '<div class="mm-scene-wrap" id="mmScene">' + mmSceneSvg('cls') + '</div>' +
            '<div class="mm-mode-desc mm-tone-primary" id="mmModeDesc"><strong>' + esc(initInfo.title) + '</strong><p>' + esc(initInfo.text) + '</p></div>' +
            '<div class="mm-summary-strip">一句话口诀：<strong>分类</strong> = 整图 1 标签 · <strong>检测</strong> = 框出“类别 + 位置” · <strong>语义分割</strong> = 逐像素只分类别（两车同色）· <strong>实例分割</strong> = 逐像素还分个体（两车异色编号）</div>' +
          '</div>' +
          '<div class="mm-card">' +
            '<div class="mm-sec-head">' +
              '<div class="mm-sec-title"><span class="mm-num">2</span>文本 NER BIO 亲手标注练习</div>' +
              '<span class="badge neutral" id="mmSentIdx">第 1 / 3 句</span>' +
            '</div>' +
            '<p class="mm-desc">先点选“标签笔”，再逐字点击句子中的每个字完成标注；B- 表示实体开始（Begin），I- 表示实体内部续接（Inside），O 表示非实体（Outside）。点「检查标注」实时逐字判对错并给出精确讲解。</p>' +
            '<div class="mm-brushes" id="mmBrushes">' + mmBrushesHtml(initState) + '</div>' +
            '<div class="mm-brush-status" id="mmCurBrush">当前标签笔：<em class="mm-tagchip mm-tagchip-O">O</em></div>' +
            '<div class="mm-sentence-text" id="mmSentText">原句：帮我订明天去成都旅游</div>' +
            '<div class="mm-sentence" id="mmTokens">' + mmTokensHtml(sent0, initState) + '</div>' +
            '<div class="mm-actions">' +
              '<button type="button" class="mm-btn mm-btn-primary" data-mm-act="check">检查标注</button>' +
              '<button type="button" class="mm-btn mm-btn-gold" data-mm-act="answer">一键查看标准答案</button>' +
              '<button type="button" class="mm-btn" data-mm-act="next">换一句</button>' +
              '<button type="button" class="mm-btn" data-mm-act="reset">重置本句</button>' +
            '</div>' +
            '<div class="mm-result" id="mmResult">' + mmResultHtml(sent0, initState) + '</div>' +
          '</div>' +
        '</div>';
    },
    bind: function (container) {
      if (multimodalCleanup) { multimodalCleanup(); multimodalCleanup = null; }
      if (!container || typeof container.querySelector !== 'function') return;
      if (!hasRoot(container, 'mm-root')) return;
      multimodalCleanup = setupMultimodal(container);
    },
    cleanup: function () {
      if (multimodalCleanup) { multimodalCleanup(); multimodalCleanup = null; }
    }
  };

  /* ==================== 实验 9：overfit-kfold ==================== */

  var OK_TRAIN_X = [0.02, 0.11, 0.20, 0.29, 0.38, 0.47, 0.56, 0.65, 0.74, 0.83, 0.92, 0.99];
  var OK_TRAIN_Y = [0.158, 0.353, 1.184, 0.882, 0.652, 0.468, -0.206, -1.001, -0.934, -0.713, -0.656, 0.123];
  var OK_VAL_X = [0.065, 0.245, 0.425, 0.605, 0.785, 0.965];
  var OK_VAL_Y = [0.422, 0.994, 0.451, -0.599, -0.989, -0.202];
  var OK_FOLD_SCORES = [0.86, 0.88, 0.85, 0.89, 0.87];
  var OK_PW = 560;
  var OK_PH = 320;

  function okSolveLinear(A, b) {
    var m = b.length;
    var i;
    var j;
    var k;
    for (k = 0; k < m; k++) {
      var piv = k;
      for (i = k + 1; i < m; i++) {
        if (Math.abs(A[i][k]) > Math.abs(A[piv][k])) piv = i;
      }
      if (piv !== k) {
        var tmp = A[k];
        A[k] = A[piv];
        A[piv] = tmp;
        var tb = b[k];
        b[k] = b[piv];
        b[piv] = tb;
      }
      var diag = A[k][k];
      if (Math.abs(diag) < 1e-12) continue;
      for (i = k + 1; i < m; i++) {
        var f = A[i][k] / diag;
        if (f === 0) continue;
        for (j = k; j < m; j++) A[i][j] -= f * A[k][j];
        b[i] -= f * b[k];
      }
    }
    var x = new Array(m);
    for (i = m - 1; i >= 0; i--) {
      var s = b[i];
      for (j = i + 1; j < m; j++) s -= A[i][j] * x[j];
      x[i] = Math.abs(A[i][i]) > 1e-12 ? s / A[i][i] : 0;
    }
    return x;
  }

  function okFitPoly(xs, ys, degree) {
    var m = degree + 1;
    var A = [];
    var b = [];
    var i;
    var j;
    var r;
    for (i = 0; i < m; i++) {
      var row = [];
      for (j = 0; j < m; j++) row.push(0);
      A.push(row);
      b.push(0);
    }
    for (r = 0; r < xs.length; r++) {
      var t = 2 * xs[r] - 1;
      var pows = [1];
      for (i = 1; i < m; i++) pows.push(pows[i - 1] * t);
      for (i = 0; i < m; i++) {
        b[i] += pows[i] * ys[r];
        for (j = 0; j < m; j++) A[i][j] += pows[i] * pows[j];
      }
    }
    return okSolveLinear(A, b);
  }

  function okEvalPoly(coeffs, x) {
    var t = 2 * x - 1;
    var s = 0;
    for (var i = coeffs.length - 1; i >= 0; i--) s = s * t + coeffs[i];
    return s;
  }

  function okMse(coeffs, xs, ys) {
    var sum = 0;
    for (var i = 0; i < xs.length; i++) {
      var e = okEvalPoly(coeffs, xs[i]) - ys[i];
      sum += e * e;
    }
    return sum / xs.length;
  }

  var OK_FITS = (function () {
    var fits = [];
    var minVal = Infinity;
    var bestDeg = 3;
    for (var d = 1; d <= 9; d++) {
      var coeffs = okFitPoly(OK_TRAIN_X, OK_TRAIN_Y, d);
      var trainMse = okMse(coeffs, OK_TRAIN_X, OK_TRAIN_Y);
      var valMse = okMse(coeffs, OK_VAL_X, OK_VAL_Y);
      fits.push({ degree: d, coeffs: coeffs, trainMse: trainMse, valMse: valMse });
      if (valMse < minVal) {
        minVal = valMse;
        bestDeg = d;
      }
    }
    return { fits: fits, minVal: minVal, bestDeg: bestDeg };
  })();

  function okVerdict(deg) {
    var fit = OK_FITS.fits[deg - 1];
    var best = OK_FITS.minVal;
    if (deg <= 2) {
      return {
        tone: 'danger',
        label: '欠拟合（高偏差）',
        text: '训练误差 ' + fmtNum(fit.trainMse, 4) + ' 与验证误差 ' + fmtNum(fit.valMse, 4) + ' 双高：模型太简单（近似一条直线），连正弦曲线的基本走势都没抓住，训练集和验证集表现都差。'
      };
    }
    if (deg === 3) {
      return {
        tone: 'success',
        label: '恰当拟合（偏差-方差平衡）',
        text: '验证误差最低（' + fmtNum(fit.valMse, 4) + '），训练误差适中（' + fmtNum(fit.trainMse, 4) + '）：既抓住了正弦趋势，又没有去拟合噪声，泛化能力最好。'
      };
    }
    if (deg <= 5) {
      return {
        tone: 'primary',
        label: '较合适（复杂度略升）',
        text: '验证误差 ' + fmtNum(fit.valMse, 4) + ' 仍接近最低，但训练误差下降有限；阶数再升高就会开始追着训练噪声跑，偏差略降、方差抬头。'
      };
    }
    if (deg <= 7) {
      return {
        tone: 'warning',
        label: '偏复杂（方差抬头）',
        text: '训练误差已降到 ' + fmtNum(fit.trainMse, 4) + '，验证误差回升到 ' + fmtNum(fit.valMse, 4) + '（约为最低值的 ' + fmtNum(fit.valMse / best, 2) + ' 倍）：模型开始记住训练集里的噪声。'
      };
    }
    return {
      tone: 'orange',
      label: '过拟合（高方差）',
      text: '曲线疯狂震荡、几乎穿过每个训练点（Train MSE → ' + fmtNum(fit.trainMse, 4) + '），但验证误差暴涨到 ' + fmtNum(fit.valMse, 4) + '（约为最低值的 ' + fmtNum(fit.valMse / best, 0) + ' 倍）！模型背下了训练集噪声，上线泛化极差。'
    };
  }

  function okShortVerdict(deg) {
    if (deg <= 2) return '欠拟合';
    if (deg === 3) return '恰当拟合';
    if (deg <= 5) return '较合适';
    if (deg <= 7) return '偏复杂';
    return '过拟合';
  }

  function drawOkPoly(canvas, degree) {
    var ctx = getCanvas(canvas);
    if (!ctx) return;
    var pal = canvasPalette();
    var fit = OK_FITS.fits[degree - 1];
    var W = OK_PW;
    var H = OK_PH;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    var padL = 44;
    var padR = 16;
    var padT = 16;
    var padB = 40;
    var pw = W - padL - padR;
    var ph = H - padT - padB;
    var xMin = 0;
    var xMax = 1;
    var yMin = -1.6;
    var yMax = 2.2;
    function mx(x) { return padL + ((x - xMin) / (xMax - xMin)) * pw; }
    function my(y) { return padT + ((yMax - y) / (yMax - yMin)) * ph; }

    roundRectPath(ctx, padL, padT, pw, ph, 8);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    var yi;
    var xi;
    var s;
    ctx.save();
    ctx.font = '10px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var yTicks = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
    for (yi = 0; yi < yTicks.length; yi++) {
      var yv = yTicks[yi];
      var gy = my(yv);
      ctx.strokeStyle = yv === 0 ? pal.axis : pal.grid;
      ctx.lineWidth = yv === 0 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
      ctx.fillText(String(yv), padL - 6, gy);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var xTicks = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
    for (xi = 0; xi < xTicks.length; xi++) {
      var xv = xTicks[xi];
      var gxx = mx(xv);
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gxx, padT);
      ctx.lineTo(gxx, padT + ph);
      ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.fillText(xv.toFixed(1), gxx, padT + ph + 6);
    }
    ctx.fillText('x（输入特征）', padL + pw / 2, padT + ph + 21);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, padL, padT, pw, ph, 8);
    ctx.clip();

    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    for (s = 0; s <= 240; s++) {
      var tx = s / 240;
      var ty = Math.sin(2 * Math.PI * tx);
      var tcx = mx(tx);
      var tcy = my(ty);
      if (s === 0) ctx.moveTo(tcx, tcy);
      else ctx.lineTo(tcx, tcy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = degree <= 2 ? '#ef4444' : (degree <= 5 ? '#2563eb' : '#f97316');
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (s = 0; s <= 360; s++) {
      var fx = s / 360;
      var fy = okEvalPoly(fit.coeffs, fx);
      var fpx = mx(fx);
      var fpy = my(fy);
      if (s === 0) ctx.moveTo(fpx, fpy);
      else ctx.lineTo(fpx, fpy);
    }
    ctx.stroke();

    var vi;
    for (vi = 0; vi < OK_VAL_X.length; vi++) {
      var vx = OK_VAL_X[vi];
      var vyTrue = OK_VAL_Y[vi];
      var vyPred = clamp(okEvalPoly(fit.coeffs, vx), yMin, yMax);
      ctx.strokeStyle = 'rgba(245,158,11,0.8)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(mx(vx), my(vyTrue));
      ctx.lineTo(mx(vx), my(vyPred));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    var ti;
    for (ti = 0; ti < OK_TRAIN_X.length; ti++) {
      var tpx = mx(OK_TRAIN_X[ti]);
      var tpy = my(OK_TRAIN_Y[ti]);
      ctx.beginPath();
      ctx.arc(tpx, tpy, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#3b82f6';
      ctx.fill();
      ctx.strokeStyle = pal.surface;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    for (vi = 0; vi < OK_VAL_X.length; vi++) {
      var qx = mx(OK_VAL_X[vi]);
      var qy = my(OK_VAL_Y[vi]);
      ctx.beginPath();
      ctx.moveTo(qx, qy - 6.5);
      ctx.lineTo(qx + 6.5, qy);
      ctx.lineTo(qx, qy + 6.5);
      ctx.lineTo(qx - 6.5, qy);
      ctx.closePath();
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = pal.surface;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();

    drawTag(ctx, 'degree = ' + degree + ' · ' + okShortVerdict(degree), padL + 8, padT + 8, pal.surface, pal.text);
  }

  function okUpdatePoly(container, state) {
    var deg = clamp(parseInt(state.degree, 10) || 3, 1, 9);
    state.degree = deg;
    var fit = OK_FITS.fits[deg - 1];
    var verdict = okVerdict(deg);
    var range = container.querySelector('#okDegree');
    if (range && parseInt(range.value, 10) !== deg) range.value = String(deg);
    var degVal = container.querySelector('#okDegVal');
    if (degVal) degVal.textContent = String(deg);
    drawOkPoly(container.querySelector('#okPolyCanvas'), deg);

    var trainEl = container.querySelector('#okTrainMse');
    var valEl = container.querySelector('#okValMse');
    if (trainEl) trainEl.textContent = fmtNum(fit.trainMse, 4);
    if (valEl) valEl.textContent = fmtNum(fit.valMse, 4);
    var trainBar = container.querySelector('#okTrainBar');
    var valBar = container.querySelector('#okValBar');
    if (trainBar) trainBar.style.width = clamp((fit.trainMse / 0.36) * 100, 2, 100).toFixed(1) + '%';
    if (valBar) valBar.style.width = clamp((fit.valMse / 0.36) * 100, 2, 100).toFixed(1) + '%';
    if (trainBar) trainBar.style.background = deg <= 2 ? '#ef4444' : (deg <= 7 ? '#3b82f6' : '#f97316');
    if (valBar) valBar.style.background = verdict.tone === 'success' ? '#10b981' : (verdict.tone === 'danger' ? '#ef4444' : (verdict.tone === 'orange' ? '#f97316' : '#f59e0b'));

    var verdictEl = container.querySelector('#okVerdict');
    if (verdictEl) {
      verdictEl.className = 'ok-verdict ok-verdict-' + verdict.tone;
      verdictEl.innerHTML = '<div class="ok-verdict-head"><strong>' + esc('degree = ' + deg + ' · ' + verdict.label) + '</strong>' +
        '<span class="ok-ratio">Val MSE 是最低值的 ' + fmtNum(fit.valMse / OK_FITS.minVal, 2) + ' 倍</span></div>' +
        '<p>' + esc(verdict.text) + '</p>';
    }
    var noteEl = container.querySelector('#okNote');
    if (noteEl) {
      noteEl.textContent = '最低验证误差出现在 degree = ' + OK_FITS.bestDeg + '（Val MSE = ' + fmtNum(OK_FITS.minVal, 4) + '，Train MSE = ' + fmtNum(OK_FITS.fits[OK_FITS.bestDeg - 1].trainMse, 4) + '）。偏差-方差权衡：阶数太低 → 高偏差（欠拟合）；太高 → 高方差（过拟合）。';
    }
    var presets = container.querySelectorAll('[data-ok-degree]');
    for (var p = 0; p < presets.length; p++) {
      var pd = parseInt(presets[p].getAttribute('data-ok-degree'), 10);
      presets[p].classList.toggle('is-active', pd === deg);
    }
  }

  function okFoldRowHtml(j, active, evaluated) {
    var isActive = j === active;
    var isDone = j < evaluated;
    var cls = 'ok-fold-row' + (isActive ? ' is-active' : '') + (isDone ? ' is-done' : '');
    var blocks = '';
    for (var k = 0; k < 5; k++) {
      if (k === j) blocks += '<span class="ok-blk ok-blk-val" title="验证集 160 条">验证</span>';
      else blocks += '<span class="ok-blk ok-blk-train" title="训练集 160 条">训练</span>';
    }
    var scoreHtml;
    if (isDone) scoreHtml = '<div class="ok-fold-score is-done">' + OK_FOLD_SCORES[j].toFixed(2) + '</div>';
    else if (isActive) scoreHtml = '<div class="ok-fold-score">评估中</div>';
    else scoreHtml = '<div class="ok-fold-score">待评估</div>';
    return '<div class="' + cls + '">' +
      '<div class="ok-fold-name">第 ' + (j + 1) + ' 折<small>验证 160 / 训练 640</small></div>' +
      '<div class="ok-fold-blocks">' + blocks + '</div>' +
      scoreHtml +
    '</div>';
  }

  function okUpdateCv(container, cv) {
    var evaluated = cv.evaluated;
    var active = evaluated > 0 ? evaluated - 1 : -1;
    var avg = 0;
    var sumTxt = [];
    var i;
    for (i = 0; i < evaluated; i++) {
      avg += OK_FOLD_SCORES[i];
      sumTxt.push(OK_FOLD_SCORES[i].toFixed(2));
    }
    if (evaluated > 0) avg = avg / evaluated;

    var poolHtml = '<div class="ok-pool-seg ok-pool-test' + (cv.unlocked ? ' is-open' : '') + '" title="独立测试集 200 条">' +
      '<span>' + (cv.unlocked ? '🔓 测试集' : '🔒 测试集') + '</span><strong>200 条</strong></div>';
    for (i = 0; i < 5; i++) {
      var cls = 'ok-pool-seg';
      if (active >= 0 && i === active) cls += ' is-val';
      else if (active >= 0) cls += ' is-train';
      if (i < evaluated) cls += ' is-done';
      poolHtml += '<div class="' + cls + '" title="第 ' + (i + 1) + ' 折，160 条">' +
        '<span>折' + (i + 1) + '</span><strong>160</strong></div>';
    }
    var poolEl = container.querySelector('#okPool');
    if (poolEl) poolEl.innerHTML = poolHtml;

    var testBox = container.querySelector('#okTestBox');
    if (testBox) {
      if (cv.unlocked) {
        testBox.className = 'ok-testbox is-open';
        testBox.innerHTML = '<span class="ok-lock-icon">🔓</span><div class="ok-testbox-text"><strong>独立测试集已开锁评估 1 次：0.862</strong>' +
          '<p>与 5 折平均分 ' + fmtNum(avg, 3) + ' 很接近 → 泛化表现稳定。测试集已使用 1 次，不可再拿来调参。</p></div>';
      } else {
        testBox.className = 'ok-testbox';
        testBox.innerHTML = '<span class="ok-lock-icon">🔒</span><div class="ok-testbox-text"><strong>独立测试集 200 条：全程锁定</strong>' +
          '<p>不参与训练，也不参与 5 折交叉验证；只在调参结束后开锁使用 1 次。</p></div>';
      }
    }

    var rowsEl = container.querySelector('#okCvRows');
    if (rowsEl) {
      var rowsHtml = '';
      for (i = 0; i < 5; i++) rowsHtml += okFoldRowHtml(i, active, evaluated);
      rowsEl.innerHTML = rowsHtml;
    }

    var statusEl = container.querySelector('#okCvStatus');
    if (statusEl) {
      if (evaluated === 0) {
        statusEl.textContent = '未开始';
        statusEl.className = 'badge neutral';
      } else if (evaluated >= 5) {
        statusEl.textContent = '5 折已完成';
        statusEl.className = 'badge success';
      } else {
        statusEl.textContent = '已评估 ' + evaluated + ' / 5 折';
        statusEl.className = 'badge primary';
      }
    }

    var avgBadge = container.querySelector('#okCvAvgBadge');
    if (avgBadge) {
      if (evaluated === 0) {
        avgBadge.textContent = '平均分 --';
        avgBadge.className = 'badge neutral';
      } else if (evaluated >= 5) {
        avgBadge.textContent = '5 折平均 ' + fmtNum(avg, 3);
        avgBadge.className = 'badge success';
      } else {
        avgBadge.textContent = '累计平均 ' + fmtNum(avg, 3);
        avgBadge.className = 'badge primary';
      }
    }

    var resultEl = container.querySelector('#okCvResult');
    if (resultEl) {
      if (evaluated === 0) {
        resultEl.innerHTML = '<strong>操作提示</strong><p>点击「下一折」或「自动演示」，让第 1 ~ 5 折轮流当验证集（每次 160 条），其余 4 折共 640 条作训练集；5 折分数逐步累加求平均。</p>';
      } else if (evaluated < 5) {
        resultEl.innerHTML = '<strong>第 ' + evaluated + ' 折已完成：验证 160 条得分 ' + OK_FOLD_SCORES[evaluated - 1].toFixed(2) + '</strong>' +
          '<p>训练集 640 条（其余 4 折）→ 验证集 160 条（第 ' + evaluated + ' 折）→ 得分 ' + OK_FOLD_SCORES[evaluated - 1].toFixed(2) + '。累计平均分 = (' + sumTxt.join(' + ') + ') / ' + evaluated + ' = <strong>' + fmtNum(avg, 3) + '</strong>。</p>';
      } else {
        resultEl.innerHTML = '<strong>🎉 5 折交叉验证完成！平均分 = (' + sumTxt.join(' + ') + ') / 5 = ' + fmtNum(avg, 3) + '</strong>' +
          '<p>每一折都轮到当 1 次验证集，评估更稳定、不依赖单次随机划分。接下来才开锁独立测试集评估 1 次' + (cv.unlocked ? '（已完成：0.862）。' : '。') + '</p>';
      }
    }

    var summaryEl = container.querySelector('#okCvSummary');
    if (summaryEl) {
      summaryEl.innerHTML = '<span class="ok-sum-chip">训练集：640 条（当前 4 折）</span>' +
        '<span class="ok-sum-chip">验证集：160 条（当前 1 折）</span>' +
        '<span class="ok-sum-chip">' + (cv.unlocked ? '🔓' : '🔒') + ' 独立测试集：200 条</span>';
    }

    var nextBtn = container.querySelector('#okCvNext');
    if (nextBtn) {
      nextBtn.disabled = evaluated >= 5;
      nextBtn.textContent = evaluated >= 5 ? '5 折已完成' : '下一折（第 ' + (evaluated + 1) + ' 折）';
    }
    var unlockBtn = container.querySelector('#okCvUnlock');
    if (unlockBtn) {
      unlockBtn.disabled = !(evaluated >= 5 && !cv.unlocked);
      if (cv.unlocked) unlockBtn.textContent = '🔓 测试集已使用 1 次';
      else unlockBtn.textContent = evaluated >= 5 ? '🔓 开锁用测试集评估 1 次' : '🔒 开锁用测试集评估 1 次';
    }
  }

  function setupOverfitKfold(container) {
    var scope = createScope();
    var state = { tab: 'poly', degree: 3, evaluated: 0, unlocked: false };
    var autoId = null;

    function stopAuto() {
      if (autoId !== null) {
        scope.cancelEvery(autoId);
        autoId = null;
      }
      var autoBtn = container.querySelector('#okCvAuto');
      if (autoBtn) {
        autoBtn.textContent = '自动演示';
        autoBtn.classList.remove('is-running');
      }
    }

    function startAuto() {
      if (autoId !== null) {
        stopAuto();
        return;
      }
      if (state.evaluated >= 5) {
        state.evaluated = 0;
        state.unlocked = false;
        okUpdateCv(container, state);
      }
      var autoBtn = container.querySelector('#okCvAuto');
      if (autoBtn) {
        autoBtn.textContent = '⏸ 暂停演示';
        autoBtn.classList.add('is-running');
      }
      autoId = scope.every(function () {
        if (state.evaluated >= 5) {
          stopAuto();
          return;
        }
        state.evaluated += 1;
        okUpdateCv(container, state);
        if (state.evaluated >= 5) stopAuto();
      }, 950);
    }

    function syncTabs() {
      var tabs = container.querySelectorAll('[data-ok-tab]');
      for (var i = 0; i < tabs.length; i++) {
        var active = tabs[i].getAttribute('data-ok-tab') === state.tab;
        tabs[i].classList.toggle('is-active', active);
        tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
      }
      var panels = container.querySelectorAll('[data-ok-panel]');
      for (var j = 0; j < panels.length; j++) {
        panels[j].hidden = panels[j].getAttribute('data-ok-panel') !== state.tab;
      }
      if (state.tab === 'poly') drawOkPoly(container.querySelector('#okPolyCanvas'), state.degree);
    }

    scope.on(container, 'click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var tabBtn = t.closest('[data-ok-tab]');
      if (tabBtn) {
        state.tab = tabBtn.getAttribute('data-ok-tab') === 'cv' ? 'cv' : 'poly';
        syncTabs();
        return;
      }
      var preset = t.closest('[data-ok-degree]');
      if (preset) {
        var d = parseInt(preset.getAttribute('data-ok-degree'), 10);
        if (d >= 1 && d <= 9) {
          state.degree = d;
          okUpdatePoly(container, state);
        }
        return;
      }
      if (t.closest('#okCvNext')) {
        stopAuto();
        if (state.evaluated < 5) {
          state.evaluated += 1;
          okUpdateCv(container, state);
        }
        return;
      }
      if (t.closest('#okCvAuto')) {
        startAuto();
        return;
      }
      if (t.closest('#okCvReset')) {
        stopAuto();
        state.evaluated = 0;
        state.unlocked = false;
        okUpdateCv(container, state);
        return;
      }
      if (t.closest('#okCvUnlock')) {
        if (state.evaluated >= 5 && !state.unlocked) {
          state.unlocked = true;
          okUpdateCv(container, state);
        }
      }
    });

    scope.on(container, 'input', function (e) {
      if (e.target && e.target.id === 'okDegree') {
        state.degree = clamp(parseInt(e.target.value, 10) || 3, 1, 9);
        okUpdatePoly(container, state);
      }
    });

    scope.watchTheme(function () {
      drawOkPoly(container.querySelector('#okPolyCanvas'), state.degree);
    });

    syncTabs();
    okUpdatePoly(container, state);
    okUpdateCv(container, state);
    return function () {
      stopAuto();
      scope.dispose();
    };
  }

  var overfitCleanup = null;

  var labOverfitKfold = {
    id: 'overfit-kfold',
    moduleId: 'm5',
    moduleLabel: '模块五 · 评估指标与数据漂移',
    title: '过拟合 / 欠拟合 & K 折交叉验证动画',
    subtitle: '拖动多项式阶数 1~9 看 Train MSE 与 Val MSE 此消彼长，再用 5 折轮转动画理解“为什么还要锁 200 条独立测试集”',
    renderHtml: function () {
      var style = [
        '.ok-root{display:flex;flex-direction:column;gap:14px;min-width:0;color:var(--text);}',
        '.ok-root *{box-sizing:border-box;}',
        '.ok-tabs{display:flex;flex-wrap:wrap;gap:8px;min-width:0;}',
        '.ok-tab{appearance:none;-webkit-appearance:none;flex:1 1 220px;border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);border-radius:12px;padding:10px 13px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;min-height:44px;text-align:center;line-height:1.4;transition:all .16s ease;overflow-wrap:anywhere;}',
        '.ok-tab:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.ok-tab.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);box-shadow:0 2px 8px rgba(59,99,246,.14);}',
        '.ok-panel{min-width:0;display:flex;flex-direction:column;gap:14px;}',
        '.ok-panel[hidden]{display:none;}',
        '.ok-poly-grid,.ok-cv-grid{display:grid;grid-template-columns:minmax(0,1.22fr) minmax(0,1fr);gap:14px;align-items:start;min-width:0;}',
        '.ok-card{border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:14px;min-width:0;box-shadow:var(--shadow-sm);}',
        '.ok-canvas-wrap{width:100%;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--surface-2);}',
        '.ok-canvas-wrap canvas{display:block;width:100%;max-width:100%;height:auto;}',
        '.ok-legend{display:flex;flex-wrap:wrap;gap:7px 14px;margin-top:10px;font-size:11.3px;color:var(--text-secondary);line-height:1.5;}',
        '.ok-legend span{display:inline-flex;align-items:center;gap:5px;}',
        '.ok-lg-dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex:0 0 auto;}',
        '.ok-lg-train{background:#3b82f6;}',
        '.ok-lg-val{background:#f59e0b;border-radius:2px;transform:rotate(45deg);width:9px;height:9px;}',
        '.ok-lg-line{width:18px;height:3px;border-radius:999px;background:linear-gradient(90deg,#2563eb,#f97316);display:inline-block;}',
        '.ok-lg-true{width:18px;height:0;border-top:2px dashed #94a3b8;display:inline-block;}',
        '.ok-slider-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12.8px;font-weight:600;color:var(--text-secondary);margin-bottom:6px;}',
        '.ok-deg-val{font-family:var(--mono);font-size:22px;font-weight:700;color:var(--primary-strong);}',
        '.ok-range{width:100%;height:32px;accent-color:var(--primary);cursor:pointer;touch-action:manipulation;}',
        '.ok-scale{display:flex;justify-content:space-between;gap:6px;font-size:10.8px;color:var(--text-muted);margin-bottom:10px;}',
        '.ok-presets{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:12px;}',
        '.ok-preset{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:999px;padding:6px 11px;font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;min-height:34px;transition:all .16s ease;}',
        '.ok-preset:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.ok-preset.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);}',
        '.ok-verdict{border-radius:12px;border:1px solid var(--border);background:var(--surface-2);padding:11px 12px;margin-bottom:10px;min-width:0;overflow-wrap:anywhere;}',
        '.ok-verdict-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 10px;margin-bottom:5px;font-size:13px;}',
        '.ok-verdict-head strong{line-height:1.5;}',
        '.ok-ratio{font-size:10.8px;padding:2px 7px;border-radius:999px;background:var(--surface);border:1px solid var(--border);color:var(--text-secondary);white-space:nowrap;}',
        '.ok-verdict p{margin:0;font-size:12.3px;line-height:1.72;color:var(--text-secondary);}',
        '.ok-verdict-danger{border-color:var(--danger);background:var(--danger-soft);}',
        '.ok-verdict-danger .ok-verdict-head strong{color:var(--danger);}',
        '.ok-verdict-success{border-color:var(--success);background:var(--success-soft);}',
        '.ok-verdict-success .ok-verdict-head strong{color:var(--success-strong);}',
        '.ok-verdict-primary{border-color:var(--primary);background:var(--primary-soft);}',
        '.ok-verdict-primary .ok-verdict-head strong{color:var(--primary-strong);}',
        '.ok-verdict-warning{border-color:var(--warning);background:var(--warning-soft);}',
        '.ok-verdict-warning .ok-verdict-head strong{color:var(--warning);}',
        '.ok-verdict-orange{border-color:var(--orange);background:var(--orange-soft);}',
        '.ok-verdict-orange .ok-verdict-head strong{color:var(--orange);}',
        '.ok-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;min-width:0;}',
        '.ok-metric{border:1px solid var(--border);border-radius:11px;background:var(--surface-2);padding:9px 10px;min-width:0;}',
        '.ok-metric small{display:block;font-size:10.8px;color:var(--text-muted);line-height:1.4;margin-bottom:3px;}',
        '.ok-metric strong{display:block;font-family:var(--mono);font-size:17px;line-height:1.3;color:var(--text);}',
        '.ok-meter{height:7px;border-radius:999px;background:var(--surface-3);overflow:hidden;margin-top:6px;}',
        '.ok-meter > div{height:100%;border-radius:999px;transition:width .2s ease;min-width:3px;}',
        '.ok-note{margin:0;font-size:11.6px;line-height:1.7;color:var(--text-muted);overflow-wrap:anywhere;}',
        '.ok-cv-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;}',
        '.ok-cv-head h4{margin:0;font-size:13.5px;line-height:1.45;color:var(--text);}',
        '.ok-pool{display:flex;gap:5px;align-items:stretch;min-width:0;margin-bottom:7px;}',
        '.ok-pool-seg{flex:1 1 0;min-width:0;border:1px solid var(--border);border-radius:9px;background:var(--surface-2);padding:7px 2px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center;transition:all .18s ease;}',
        '.ok-pool-seg span{font-size:10px;color:var(--text-muted);line-height:1.25;white-space:nowrap;}',
        '.ok-pool-seg strong{font-family:var(--mono);font-size:10.5px;color:var(--text);line-height:1.25;white-space:nowrap;}',
        '.ok-pool-test{flex:1.45 1 0;border-color:var(--warning);background:var(--warning-soft);}',
        '.ok-pool-test span,.ok-pool-test strong{color:var(--warning);}',
        '.ok-pool-test.is-open{border-color:var(--success);background:var(--success-soft);}',
        '.ok-pool-test.is-open span,.ok-pool-test.is-open strong{color:var(--success-strong);}',
        '.ok-pool-seg.is-val{border-color:var(--orange);background:var(--orange-soft);box-shadow:0 0 0 1px var(--orange) inset;}',
        '.ok-pool-seg.is-val span,.ok-pool-seg.is-val strong{color:var(--orange);}',
        '.ok-pool-seg.is-train{border-color:var(--primary);background:var(--primary-soft);}',
        '.ok-pool-seg.is-train span,.ok-pool-seg.is-train strong{color:var(--primary-strong);}',
        '.ok-pool-seg.is-done{box-shadow:inset 0 -3px 0 var(--success);}',
        '.ok-pool-note{font-size:10.8px;color:var(--text-muted);line-height:1.6;margin-bottom:10px;}',
        '.ok-testbox{display:flex;align-items:flex-start;gap:9px;border:1px dashed var(--warning);border-radius:12px;background:var(--warning-soft);padding:10px 11px;margin-bottom:10px;min-width:0;}',
        '.ok-testbox.is-open{border-color:var(--success);background:var(--success-soft);}',
        '.ok-lock-icon{font-size:20px;line-height:1.2;flex:0 0 auto;}',
        '.ok-testbox-text{min-width:0;}',
        '.ok-testbox-text strong{display:block;font-size:12.5px;color:var(--warning);margin-bottom:3px;line-height:1.45;overflow-wrap:anywhere;}',
        '.ok-testbox.is-open .ok-testbox-text strong{color:var(--success-strong);}',
        '.ok-testbox-text p{margin:0;font-size:11.6px;line-height:1.65;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.ok-cv-actions{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;}',
        '.ok-btn{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:11px;padding:8px 12px;font:inherit;font-size:12.4px;font-weight:600;cursor:pointer;min-height:42px;transition:all .16s ease;}',
        '.ok-btn:hover:not(:disabled){border-color:var(--primary);color:var(--primary-strong);}',
        '.ok-btn:disabled{opacity:.5;cursor:not-allowed;}',
        '.ok-btn-primary{background:var(--primary);border-color:var(--primary);color:#ffffff;}',
        '.ok-btn-primary:hover:not(:disabled){background:var(--primary-strong);border-color:var(--primary-strong);color:#ffffff;}',
        '.ok-btn-gold{background:var(--warning-soft);border-color:var(--warning);color:var(--warning);}',
        '.ok-btn.is-running{background:var(--danger-soft);border-color:var(--danger);color:var(--danger);}',
        '.ok-cv-result,.ok-cv-summary{border:1px solid var(--border);border-radius:12px;background:var(--surface-2);padding:10px 12px;font-size:12.2px;line-height:1.7;color:var(--text-secondary);min-width:0;overflow-wrap:anywhere;}',
        '.ok-cv-result strong{display:block;color:var(--text);font-size:12.6px;margin-bottom:3px;}',
        '.ok-cv-result p{margin:0;}',
        '.ok-cv-summary{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;padding:0;border:none;background:transparent;}',
        '.ok-sum-chip{display:inline-flex;align-items:center;padding:4px 9px;border-radius:999px;border:1px solid var(--border);background:var(--surface-2);font-size:11px;line-height:1.4;color:var(--text-secondary);}',
        '.ok-cv-rows{display:flex;flex-direction:column;gap:8px;margin-bottom:4px;}',
        '.ok-fold-row{display:grid;grid-template-columns:96px minmax(0,1fr) 56px;gap:9px;align-items:center;padding:8px 10px;border:1px solid var(--border);border-radius:11px;background:var(--surface-2);transition:all .18s ease;min-width:0;}',
        '.ok-fold-row.is-active{border-color:var(--orange);background:var(--orange-soft);box-shadow:0 2px 10px rgba(217,106,18,.16);}',
        '.ok-fold-name{font-size:12px;font-weight:700;color:var(--text);line-height:1.35;min-width:0;}',
        '.ok-fold-name small{display:block;font-size:9.5px;font-weight:500;color:var(--text-muted);line-height:1.35;white-space:nowrap;}',
        '.ok-fold-blocks{display:flex;gap:3px;min-width:0;}',
        '.ok-fold-row:not(.is-active):not(.is-done) .ok-fold-blocks{opacity:.5;}',
        '.ok-blk{flex:1 1 0;min-width:0;height:21px;border-radius:5px;display:flex;align-items:center;justify-content:center;font-size:9.5px;font-weight:700;line-height:1;overflow:hidden;white-space:nowrap;}',
        '.ok-blk-val{background:var(--orange);color:#ffffff;}',
        '.ok-blk-train{background:var(--primary-soft);color:var(--primary-strong);border:1px solid rgba(59,99,246,.2);}',
        '.ok-fold-score{font-family:var(--mono);font-size:11.5px;font-weight:700;text-align:center;border:1px solid var(--border);border-radius:8px;padding:4px 2px;background:var(--surface);color:var(--text-muted);white-space:nowrap;}',
        '.ok-fold-score.is-done{background:var(--success-soft);border-color:var(--success);color:var(--success-strong);}',
        '.ok-fold-row.is-active .ok-fold-score.is-done{background:var(--surface);border-color:var(--success);color:var(--success-strong);}',
        '.ok-cv-note{border:1px dashed var(--primary);border-radius:12px;background:var(--primary-soft);padding:10px 12px;font-size:12px;line-height:1.72;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.ok-cv-note strong{color:var(--primary-strong);}',
        '@media (max-width:780px){',
        '.ok-poly-grid,.ok-cv-grid{grid-template-columns:minmax(0,1fr);}',
        '}',
        '@media (max-width:520px){',
        '.ok-fold-row{grid-template-columns:minmax(0,1fr) 58px;grid-template-areas:"name score" "blocks blocks";gap:6px 8px;}',
        '.ok-fold-name{grid-area:name;}',
        '.ok-fold-blocks{grid-area:blocks;}',
        '.ok-fold-score{grid-area:score;}',
        '.ok-btn{flex:1 1 auto;}',
        '}'
      ].join('\n');

      var p0 = OK_FITS.fits[2];
      var v0 = okVerdict(3);

      return '<style>' + style + '</style>' +
        '<div class="ok-root">' +
          '<div class="ok-tabs" role="tablist" aria-label="过拟合与交叉验证子实验切换">' +
            '<button type="button" class="ok-tab is-active" data-ok-tab="poly" role="tab" aria-selected="true">① 多项式阶数与偏差-方差权衡</button>' +
            '<button type="button" class="ok-tab" data-ok-tab="cv" role="tab" aria-selected="false">② 5 折交叉验证轮转动画</button>' +
          '</div>' +
          '<div class="ok-panel" data-ok-panel="poly">' +
            '<div class="ok-poly-grid">' +
              '<div class="ok-card">' +
                '<div class="ok-canvas-wrap">' +
                  '<canvas id="okPolyCanvas" width="560" height="320" role="img" aria-label="多项式拟合曲线：训练点、验证点与拟合曲线" style="display:block;width:100%;max-width:100%;height:auto;"></canvas>' +
                '</div>' +
                '<div class="ok-legend">' +
                  '<span><i class="ok-lg-dot ok-lg-train"></i>训练点（12 个）</span>' +
                  '<span><i class="ok-lg-dot ok-lg-val"></i>验证点（6 个，橙虚线 = 验证误差）</span>' +
                  '<span><i class="ok-lg-line"></i>当前拟合曲线</span>' +
                  '<span><i class="ok-lg-true"></i>真实规律 y = sin(2πx)</span>' +
                '</div>' +
              '</div>' +
              '<div class="ok-card">' +
                '<div class="ok-slider-head"><label for="okDegree">多项式阶数 degree（1 ~ 9）</label><span class="ok-deg-val" id="okDegVal">3</span></div>' +
                '<input type="range" id="okDegree" class="ok-range" min="1" max="9" step="1" value="3" aria-label="多项式阶数，1 到 9">' +
                '<div class="ok-scale"><span>1 太简单（欠拟合）</span><span>3 刚刚好</span><span>9 太复杂（过拟合）</span></div>' +
                '<div class="ok-presets">' +
                  '<button type="button" class="ok-preset" data-ok-degree="1">degree=1 欠拟合</button>' +
                  '<button type="button" class="ok-preset is-active" data-ok-degree="3">degree=3 恰当拟合</button>' +
                  '<button type="button" class="ok-preset" data-ok-degree="9">degree=9 过拟合</button>' +
                '</div>' +
                '<div class="ok-verdict ok-verdict-success" id="okVerdict">' +
                  '<div class="ok-verdict-head"><strong>degree = 3 · ' + esc(v0.label) + '</strong><span class="ok-ratio">Val MSE 是最低值的 1.00 倍</span></div>' +
                  '<p>' + esc(v0.text) + '</p>' +
                '</div>' +
                '<div class="ok-metrics">' +
                  '<div class="ok-metric"><small>Train MSE（12 个训练点）</small><strong id="okTrainMse">' + fmtNum(p0.trainMse, 4) + '</strong><div class="ok-meter"><div id="okTrainBar" style="width:10%;background:#3b82f6;"></div></div></div>' +
                  '<div class="ok-metric"><small>Val MSE（6 个验证点）</small><strong id="okValMse">' + fmtNum(p0.valMse, 4) + '</strong><div class="ok-meter"><div id="okValBar" style="width:2%;background:#10b981;"></div></div></div>' +
                '</div>' +
                '<p class="ok-note" id="okNote"></p>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ok-panel" data-ok-panel="cv" hidden>' +
            '<div class="ok-cv-grid">' +
              '<div class="ok-card">' +
                '<div class="ok-cv-head"><h4>1000 条样本划分与操作</h4><span class="badge neutral" id="okCvStatus">未开始</span></div>' +
                '<div class="ok-pool" id="okPool"></div>' +
                '<div class="ok-pool-note">训练/验证池 800 条 = 5 折 × 160 条；独立测试集 200 条单独锁定，不参与 5 折轮转。</div>' +
                '<div class="ok-testbox" id="okTestBox"></div>' +
                '<div class="ok-cv-actions">' +
                  '<button type="button" class="ok-btn ok-btn-primary" id="okCvNext">下一折（第 1 折）</button>' +
                  '<button type="button" class="ok-btn" id="okCvAuto">自动演示</button>' +
                  '<button type="button" class="ok-btn" id="okCvReset">重新开始</button>' +
                  '<button type="button" class="ok-btn ok-btn-gold" id="okCvUnlock" disabled>🔒 开锁用测试集评估 1 次</button>' +
                '</div>' +
                '<div class="ok-cv-result" id="okCvResult"></div>' +
              '</div>' +
              '<div class="ok-card">' +
                '<div class="ok-cv-head"><h4>5 折轮转安排（每折轮流做验证集）</h4><span class="badge neutral" id="okCvAvgBadge">平均分 --</span></div>' +
                '<div class="ok-cv-rows" id="okCvRows"></div>' +
                '<div class="ok-cv-summary" id="okCvSummary"></div>' +
              '</div>' +
            '</div>' +
            '<div class="ok-cv-note">🔐 <strong>为什么还要独立测试集？</strong>5 折平均分仍被用来选模型、调超参，属于“参与过决策”的分数；只有全程锁定、只在调参结束后<strong>开锁用 1 次</strong>的独立测试集，才能给出最终无偏的泛化估计。绝不能拿测试集来调参，否则就会重演数据泄露。</div>' +
          '</div>' +
        '</div>';
    },
    bind: function (container) {
      if (overfitCleanup) { overfitCleanup(); overfitCleanup = null; }
      if (!container || typeof container.querySelector !== 'function') return;
      if (!hasRoot(container, 'ok-root')) return;
      overfitCleanup = setupOverfitKfold(container);
    },
    cleanup: function () {
      if (overfitCleanup) { overfitCleanup(); overfitCleanup = null; }
    }
  };

  /* ==================== 实验 10：drift-reg ==================== */

  var DR_W = 560;
  var DR_H = 300;
  var DR_BIN_CENTERS = [22.5, 27.5, 32.5, 37.5, 42.5, 47.5, 52.5, 57.5, 62.5, 67.5];
  var DR_TRUE = [10, 20, 30, 40];
  var DR_DEFAULT_PREDS = [12, 18, 34, 36];
  var DR_PRESETS = {
    default: [12, 18, 34, 36],
    mean: [25, 25, 25, 25],
    outlier: [12, 18, 34, 0]
  };

  function drGaussDist(mean, sd, centers) {
    var cs = centers || DR_BIN_CENTERS;
    var w = [];
    var sum = 0;
    var i;
    for (i = 0; i < cs.length; i++) {
      var d = (cs[i] - mean) / sd;
      var v = Math.exp(-0.5 * d * d);
      w.push(v);
      sum += v;
    }
    var out = [];
    for (i = 0; i < w.length; i++) out.push(w[i] / sum);
    return out;
  }

  function drPsi(base, online) {
    var s = 0;
    for (var i = 0; i < base.length; i++) {
      var p = Math.max(base[i], 1e-9);
      var q = Math.max(online[i], 1e-9);
      s += (q - p) * Math.log(q / p);
    }
    return s;
  }

  function drSnapshot(scenario, shiftPct) {
    var s = clamp((Number(shiftPct) || 0) / 100, 0, 1);
    var effS = scenario === 'normal' ? 0 : s;
    var base = drGaussDist(36, 9.5);
    var onlineMean = 36;
    var onlineSd = 9.5;
    if (scenario === 'data') {
      onlineMean = 36 + 11 * effS;
      onlineSd = 9.5;
    } else if (scenario === 'concept') {
      onlineMean = 37.8;
      onlineSd = 9.8;
    }
    var online = drGaussDist(onlineMean, onlineSd);
    var psi = drPsi(base, online);
    var acc;
    if (scenario === 'data') acc = 95 - 24 * effS;
    else if (scenario === 'concept') acc = 95 - 46 * effS;
    else acc = 95;
    return {
      scenario: scenario,
      shift: effS,
      base: base,
      online: online,
      baseMean: 36,
      baseSd: 9.5,
      onlineMean: onlineMean,
      onlineSd: onlineSd,
      psi: psi,
      acc: acc
    };
  }

  function drPsiStatus(psi) {
    if (psi < 0.1) return { tone: 'success', label: '绿灯 · 稳定', short: '绿灯', color: '#10b981' };
    if (psi < 0.25) return { tone: 'warning', label: '黄灯 · 需关注', short: '黄灯', color: '#f59e0b' };
    return { tone: 'danger', label: '红灯 · 显著漂移', short: '红灯', color: '#ef4444' };
  }

  function drAccStatus(acc, scenario) {
    if (acc >= 88) return { tone: 'success', label: '表现正常' };
    if (acc >= 75) return { tone: 'warning', label: '明显下滑' };
    return { tone: 'danger', label: scenario === 'concept' ? '决策边界失效' : '严重下滑' };
  }

  function drDensity(x, mean, sd) {
    var d = (x - mean) / sd;
    return Math.exp(-0.5 * d * d) / (sd * Math.sqrt(2 * Math.PI));
  }

  function drawDriftCanvas(canvas, snap) {
    var ctx = getCanvas(canvas);
    if (!ctx) return;
    var pal = canvasPalette();
    var W = DR_W;
    var H = DR_H;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    var padL = 46;
    var padR = 18;
    var padT = 26;
    var padB = 46;
    var pw = W - padL - padR;
    var ph = H - padT - padB;
    var xMin = 18;
    var xMax = 72;
    var maxPdf = 0;
    var i;
    var x;
    for (i = 0; i <= 180; i++) {
      x = xMin + ((xMax - xMin) * i) / 180;
      var bv = drDensity(x, snap.baseMean, snap.baseSd);
      var ov = drDensity(x, snap.onlineMean, snap.onlineSd);
      if (bv > maxPdf) maxPdf = bv;
      if (ov > maxPdf) maxPdf = ov;
    }
    if (maxPdf <= 0) maxPdf = 1;
    function mx(xx) { return padL + ((xx - xMin) / (xMax - xMin)) * pw; }
    function my(pdf) { return padT + ph - (pdf / (maxPdf * 1.13)) * ph; }

    roundRectPath(ctx, padL, padT, pw, ph, 10);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    ctx.font = '10px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillStyle = pal.muted;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (i = 1; i <= 4; i++) {
      var gy = padT + (ph * i) / 5;
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('相对密度', padL - 6, padT - 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var xTicks = [20, 30, 40, 50, 60, 70];
    for (i = 0; i < xTicks.length; i++) {
      var tx = xTicks[i];
      var gx = mx(tx);
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + ph);
      ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.fillText(String(tx), gx, padT + ph + 6);
    }
    ctx.fillStyle = pal.muted;
    ctx.fillText('年龄（岁）', padL + pw / 2, padT + ph + 23);
    ctx.restore();

    function paintCurve(mean, sd, stroke, fill, lineWidth, dash) {
      var k;
      var xx;
      ctx.save();
      roundRectPath(ctx, padL, padT, pw, ph, 10);
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(mx(xMin), my(0));
      for (k = 0; k <= 200; k++) {
        xx = xMin + ((xMax - xMin) * k) / 200;
        ctx.lineTo(mx(xx), my(drDensity(xx, mean, sd)));
      }
      ctx.lineTo(mx(xMax), my(0));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      for (k = 0; k <= 200; k++) {
        xx = xMin + ((xMax - xMin) * k) / 200;
        var px = mx(xx);
        var py = my(drDensity(xx, mean, sd));
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      if (dash) ctx.setLineDash(dash);
      ctx.stroke();
      ctx.restore();
    }

    paintCurve(snap.baseMean, snap.baseSd, '#2563eb', isDarkTheme() ? 'rgba(59,130,246,0.17)' : 'rgba(59,130,246,0.13)', 2.5, null);
    if (snap.scenario === 'normal') {
      paintCurve(snap.onlineMean, snap.onlineSd, '#10b981', 'rgba(16,185,129,0.10)', 2.2, [6, 4]);
    } else if (snap.scenario === 'data') {
      paintCurve(snap.onlineMean, snap.onlineSd, '#f97316', isDarkTheme() ? 'rgba(249,115,22,0.20)' : 'rgba(249,115,22,0.16)', 2.5, null);
    } else {
      paintCurve(snap.onlineMean, snap.onlineSd, '#10b981', isDarkTheme() ? 'rgba(16,185,129,0.12)' : 'rgba(16,185,129,0.10)', 2.2, [6, 4]);
    }

    ctx.save();
    roundRectPath(ctx, padL, padT, pw, ph, 10);
    ctx.clip();
    if (snap.scenario === 'data') {
      ctx.strokeStyle = isDarkTheme() ? 'rgba(147,197,253,0.7)' : 'rgba(37,99,235,0.55)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mx(snap.baseMean), padT + 4);
      ctx.lineTo(mx(snap.baseMean), padT + ph);
      ctx.stroke();
      ctx.strokeStyle = isDarkTheme() ? 'rgba(253,186,116,0.85)' : 'rgba(234,88,12,0.7)';
      ctx.beginPath();
      ctx.moveTo(mx(snap.onlineMean), padT + 4);
      ctx.lineTo(mx(snap.onlineMean), padT + ph);
      ctx.stroke();
      ctx.setLineDash([]);
      if (Math.abs(snap.onlineMean - snap.baseMean) >= 3) {
        drawTag(ctx, '基准均值 36 岁', mx(snap.baseMean) - 46, padT + ph - 26, pal.surface, '#2563eb', 'bold 10px "Microsoft YaHei", "PingFang SC", sans-serif');
        drawTag(ctx, '线上均值 ' + snap.onlineMean.toFixed(1) + ' 岁', mx(snap.onlineMean) - 48, padT + ph - 50, pal.surface, isDarkTheme() ? '#ffa552' : '#d96a12', 'bold 10px "Microsoft YaHei", "PingFang SC", sans-serif');
      }
    }
    ctx.restore();

    var leftLabel = 'P(X) 重合 · 稳定';
    if (snap.scenario === 'data') leftLabel = 'P(X) 客群整体右移';
    if (snap.scenario === 'concept') leftLabel = 'P(X) 几乎没变';
    drawTag(ctx, leftLabel, padL + 7, padT + 6, pal.surface, pal.text);
    var st = drPsiStatus(snap.psi);
    var rightText = 'PSI ' + snap.psi.toFixed(3) + ' · ' + st.short;
    ctx.save();
    ctx.font = 'bold 11px "Microsoft YaHei", "PingFang SC", sans-serif';
    var tw = ctx.measureText(rightText).width + 14;
    ctx.restore();
    var rightColor = st.color;
    if (isDarkTheme()) {
      if (st.tone === 'success') rightColor = '#41d3a4';
      else if (st.tone === 'warning') rightColor = '#ffc15a';
      else rightColor = '#ff7f8a';
    }
    drawTag(ctx, rightText, padL + pw - tw - 4, padT + 6, pal.surface, rightColor);
  }

  function drRegMetrics(preds, truth) {
    var t = truth || DR_TRUE;
    var n = t.length;
    var i;
    var mean = 0;
    for (i = 0; i < n; i++) mean += t[i];
    mean /= n;
    var absSum = 0;
    var sse = 0;
    var sst = 0;
    var maxAbs = 0;
    var maxIdx = 0;
    var errors = [];
    var absErrors = [];
    var sqErrors = [];
    for (i = 0; i < n; i++) {
      var e = (Number(preds[i]) || 0) - t[i];
      var ae = Math.abs(e);
      errors.push(e);
      absErrors.push(ae);
      sqErrors.push(e * e);
      absSum += ae;
      sse += e * e;
      if (ae > maxAbs) {
        maxAbs = ae;
        maxIdx = i;
      }
      var dev = t[i] - mean;
      sst += dev * dev;
    }
    var mae = absSum / n;
    var mse = sse / n;
    var rmse = Math.sqrt(mse);
    var r2 = sst > 0 ? 1 - sse / sst : 0;
    return {
      n: n,
      mean: mean,
      mae: mae,
      mse: mse,
      rmse: rmse,
      r2: r2,
      sse: sse,
      sst: sst,
      absSum: absSum,
      maxAbs: maxAbs,
      maxIdx: maxIdx,
      errors: errors,
      absErrors: absErrors,
      sqErrors: sqErrors
    };
  }

  function drawDrRegCanvas(canvas, preds, m) {
    var ctx = getCanvas(canvas);
    if (!ctx) return;
    var pal = canvasPalette();
    var W = DR_W;
    var H = DR_H;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    var padL = 46;
    var padR = 20;
    var padT = 22;
    var padB = 46;
    var pw = W - padL - padR;
    var ph = H - padT - padB;
    var xMin = 0.4;
    var xMax = 4.6;
    var yMin = 0;
    var yMax = 52;
    function mx(i) { return padL + (((i + 1) - xMin) / (xMax - xMin)) * pw; }
    function my(y) { return padT + ((yMax - y) / (yMax - yMin)) * ph; }

    roundRectPath(ctx, padL, padT, pw, ph, 10);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    var i;
    ctx.save();
    ctx.font = '10px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var yv = 0; yv <= 50; yv += 10) {
      var gy = my(yv);
      ctx.strokeStyle = yv === 0 ? pal.axis : pal.grid;
      ctx.lineWidth = yv === 0 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + pw, gy);
      ctx.stroke();
      ctx.fillText(String(yv), padL - 6, gy);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (i = 0; i < 4; i++) {
      var gx = mx(i);
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + ph);
      ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.fillText('样本' + (i + 1), gx, padT + ph + 6);
    }
    ctx.fillText('真实值固定 [10, 20, 30, 40] · 竖线为误差 e = ŷ − y', padL + pw / 2, padT + ph + 23);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, padL, padT, pw, ph, 10);
    ctx.clip();

    ctx.strokeStyle = 'rgba(59,130,246,0.55)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (i = 0; i < 4; i++) {
      if (i === 0) ctx.moveTo(mx(i), my(DR_TRUE[i]));
      else ctx.lineTo(mx(i), my(DR_TRUE[i]));
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(249,115,22,0.65)';
    ctx.beginPath();
    for (i = 0; i < 4; i++) {
      if (i === 0) ctx.moveTo(mx(i), my(preds[i]));
      else ctx.lineTo(mx(i), my(preds[i]));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    for (i = 0; i < 4; i++) {
      var x = mx(i);
      var abs = m.absErrors[i];
      var col = abs <= 5 ? '#10b981' : (abs <= 12 ? '#f59e0b' : '#ef4444');
      ctx.strokeStyle = col;
      ctx.lineWidth = abs > 12 ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.moveTo(x, my(DR_TRUE[i]));
      ctx.lineTo(x, my(preds[i]));
      ctx.moveTo(x - 5, my(DR_TRUE[i]));
      ctx.lineTo(x + 5, my(DR_TRUE[i]));
      ctx.moveTo(x - 5, my(preds[i]));
      ctx.lineTo(x + 5, my(preds[i]));
      ctx.stroke();
    }

    for (i = 0; i < 4; i++) {
      var tpx = mx(i);
      var tpy = my(DR_TRUE[i]);
      ctx.beginPath();
      ctx.arc(tpx, tpy, 5.6, 0, Math.PI * 2);
      ctx.fillStyle = '#3b82f6';
      ctx.fill();
      ctx.strokeStyle = pal.surface;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    for (i = 0; i < 4; i++) {
      var ppx = mx(i);
      var ppy = my(preds[i]);
      var pcol = m.absErrors[i] > 12 ? '#ef4444' : '#f97316';
      ctx.fillStyle = pcol;
      ctx.fillRect(ppx - 5.2, ppy - 5.2, 10.4, 10.4);
      ctx.strokeStyle = pal.surface;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ppx - 5.2, ppy - 5.2, 10.4, 10.4);
    }

    for (i = 0; i < 4; i++) {
      var lx0 = mx(i);
      var midY = (my(DR_TRUE[i]) + my(preds[i])) / 2;
      var err = m.errors[i];
      var txt = 'e=' + (err >= 0 ? '+' : '') + err.toFixed(0);
      var absE = Math.abs(err);
      var font = 'bold 10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.save();
      ctx.font = font;
      var tw = ctx.measureText(txt).width + 12;
      ctx.restore();
      var lx = Math.min(lx0 + 9, padL + pw - tw - 2);
      var ly = clamp(midY - 10, padT + 4, padT + ph - 24);
      var labCol;
      if (isDarkTheme()) labCol = absE <= 5 ? '#41d3a4' : (absE <= 12 ? '#ffc15a' : '#ff7f8a');
      else labCol = absE <= 5 ? '#0f9f77' : (absE <= 12 ? '#a86400' : '#dc3f4d');
      roundRectPath(ctx, lx, ly, tw, 20, 6);
      ctx.fillStyle = pal.surface;
      ctx.fill();
      ctx.strokeStyle = labCol;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.save();
      ctx.fillStyle = labCol;
      ctx.font = font;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, lx + 6, ly + 10.5);
      ctx.restore();
    }
    ctx.restore();

    drawTag(ctx, 'MAE ' + m.mae.toFixed(2) + ' · RMSE ' + m.rmse.toFixed(2), padL + 8, padT + 8, pal.surface, pal.text);
    if (m.maxAbs >= 15) {
      var warnTxt = '异常大误差 |e|max = ' + m.maxAbs.toFixed(0);
      ctx.save();
      ctx.font = 'bold 11px "Microsoft YaHei", "PingFang SC", sans-serif';
      var wtw = ctx.measureText(warnTxt).width + 14;
      ctx.restore();
      drawTag(ctx, warnTxt, padL + pw - wtw - 4, padT + 8, pal.surface, isDarkTheme() ? '#ff7f8a' : '#dc3f4d');
    }
  }

  function drRuleHtml(scenario, shiftPct) {
    if (scenario === 'normal') {
      return '<div class="dr-rule-row"><span class="dr-rule-chip">P(Y|X) 规律</span><span>高龄 + 夜间大额交易 → 欺诈概率高</span><span class="dr-rule-ok">✓ 线上规律一致</span></div>' +
        '<div class="dr-rule-tip">正常稳定：输入分布 P(X) 与条件规律 P(Y|X) 都没变，模型持续有效，按常规周期监控即可。</div>';
    }
    if (scenario === 'data') {
      return '<div class="dr-rule-row"><span class="dr-rule-chip">基准规律 P(Y|X)</span><span>高龄 + 夜间大额交易 → 欺诈概率高</span></div>' +
        '<div class="dr-rule-row"><span class="dr-rule-chip">线上规律 P(Y|X)</span><span>高龄 + 夜间大额交易 → 欺诈概率高</span><span class="dr-rule-ok">✓ 规律本身没变</span></div>' +
        '<div class="dr-rule-tip">数据漂移（当前强度 ' + shiftPct + '%）：变的是输入特征分布 <strong>P(X)</strong>——客群整体老龄化右移，模型学到的规律仍成立，但看到的高龄样本占比与训练期不同，精度下降且 PSI 升高。</div>';
    }
    return '<div class="dr-rule-row"><span class="dr-rule-chip">训练期旧规律</span><span>高龄 + 夜间大额交易 → 欺诈概率高</span></div>' +
      '<div class="dr-rule-row"><span class="dr-rule-chip">线上新规律</span><span>低龄 + 白天小额高频 → 欺诈概率高（规律反转）</span><span class="dr-rule-bad">✗ 旧决策边界失效</span></div>' +
      '<div class="dr-rule-tip">概念漂移（当前强度 ' + shiftPct + '%）：变的是给定 X 后 Y 的条件概率 <strong>P(Y|X)</strong>——输入分布 X 几乎没动（PSI 绿灯），但特征与标签的真实关系反了，旧决策边界随之失效，准确率断崖式下跌。</div>';
  }

  function drInsightHtml(snap, acc) {
    var psi = snap.psi;
    var st = drPsiStatus(psi);
    var tone = st.tone;
    var title;
    var body;
    if (snap.scenario === 'normal') {
      tone = 'success';
      title = '✅ 正常稳定：P(X) 与 P(Y|X) 都没变';
      body = '基准与线上客群年龄分布几乎完全重合，PSI = ' + psi.toFixed(4) + '（< 0.10 绿灯），线上准确率维持 ' + acc.toFixed(1) + '%。继续常规监控即可。';
    } else if (snap.scenario === 'data') {
      if (psi >= 0.25) {
        tone = 'danger';
        title = '🚨 数据漂移 P(X)：PSI 红灯预警';
      } else if (psi >= 0.1) {
        tone = 'warning';
        title = '🟡 数据漂移 P(X)：分布开始偏移';
      } else {
        tone = 'success';
        title = '👀 数据漂移 P(X)：当前偏移较轻';
      }
      body = '输入特征 X 的分布变了（客群整体老龄化右移），但“什么特征对应欺诈”的规律 P(Y|X) 没有变。当前 PSI = ' + psi.toFixed(4) +
        (psi >= 0.25 ? '（已超过 0.25 阈值 → 红灯预警）' : '（尚未超过 0.25 阈值，需持续关注）') +
        '，线上准确率降到 ' + acc.toFixed(1) + '%。应排查数据源 / 客群结构变化，补充老龄客群样本并迭代重训模型。';
    } else {
      tone = 'danger';
      title = '🚨 概念漂移 P(Y|X)：PSI 绿灯，但模型已失效';
      body = '输入分布 X 几乎没变（PSI = ' + psi.toFixed(4) + ' < 0.10 绿灯），但特征与标签的真实关系反转了：原来的“正常行为”现在可能是欺诈，旧决策边界失效，线上准确率骤降到 ' + acc.toFixed(1) + '%' +
        (snap.shift >= 0.99 ? '（≈ 随机猜测 50%）' : '') + '。仅靠 PSI 监控发现不了，必须监控准确率 / 业务指标，重新标注新数据并重训模型。';
    }
    return '<div class="dr-insight dr-tone-' + tone + '"><strong>' + esc(title) + '</strong><p>' + esc(body) + '</p></div>';
  }

  function drUpdateDrift(container, state) {
    var scenBtns = container.querySelectorAll('[data-dr-scen]');
    for (var i = 0; i < scenBtns.length; i++) {
      var active = scenBtns[i].getAttribute('data-dr-scen') === state.scenario;
      scenBtns[i].classList.toggle('is-active', active);
      scenBtns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    var snap = drSnapshot(state.scenario, state.shift);
    var range = container.querySelector('#drShift');
    if (range) {
      range.disabled = state.scenario === 'normal';
      var rv = state.scenario === 'normal' ? 0 : state.shift;
      if (parseInt(range.value, 10) !== rv) range.value = String(rv);
    }
    var shiftVal = container.querySelector('#drShiftVal');
    if (shiftVal) shiftVal.textContent = state.scenario === 'normal' ? '0%（稳定）' : (state.scenario === 'data' ? '有效强度 ' : '有效强度 ') + Math.round(snap.shift * 100) + '%';

    drawDriftCanvas(container.querySelector('#drDriftCanvas'), snap);

    var psiEl = container.querySelector('#drPsiVal');
    if (psiEl) psiEl.textContent = snap.psi.toFixed(4);
    var psiBadge = container.querySelector('#drPsiBadge');
    var st = drPsiStatus(snap.psi);
    if (psiBadge) {
      psiBadge.textContent = st.label;
      psiBadge.className = 'badge ' + st.tone;
    }
    var marker = container.querySelector('#drPsiMarker');
    if (marker) marker.style.left = clamp((snap.psi / 0.5) * 100, 0, 100).toFixed(1) + '%';

    var accEl = container.querySelector('#drAccVal');
    if (accEl) accEl.textContent = snap.acc.toFixed(1) + '%';
    var accBadge = container.querySelector('#drAccBadge');
    var ast = drAccStatus(snap.acc, snap.scenario);
    if (accBadge) {
      accBadge.textContent = ast.label;
      accBadge.className = 'badge ' + ast.tone;
    }
    var accFill = container.querySelector('#drAccFill');
    if (accFill) {
      accFill.style.width = clamp(snap.acc, 0, 100).toFixed(1) + '%';
      accFill.style.background = ast.tone === 'success' ? '#10b981' : (ast.tone === 'warning' ? '#f59e0b' : '#ef4444');
    }

    var insightEl = container.querySelector('#drInsight');
    if (insightEl) insightEl.innerHTML = drInsightHtml(snap, snap.acc);
    var ruleEl = container.querySelector('#drRule');
    if (ruleEl) {
      ruleEl.innerHTML = drRuleHtml(state.scenario, state.scenario === 'normal' ? 0 : Math.round(snap.shift * 100));
    }
  }

  function drUpdateReg(container, state) {
    var preds = state.preds;
    var i;
    for (i = 0; i < 4; i++) {
      var range = container.querySelector('#drPred' + i);
      if (range && parseInt(range.value, 10) !== preds[i]) range.value = String(preds[i]);
      var valEl = container.querySelector('[data-dr-predval="' + i + '"]');
      if (valEl) valEl.textContent = String(preds[i]);
    }
    var m = drRegMetrics(preds, DR_TRUE);
    drawDrRegCanvas(container.querySelector('#drRegCanvas'), preds, m);

    var maeEl = container.querySelector('#drMae');
    var mseEl = container.querySelector('#drMse');
    var rmseEl = container.querySelector('#drRmse');
    var r2El = container.querySelector('#drR2');
    if (maeEl) maeEl.textContent = m.mae.toFixed(3);
    if (mseEl) mseEl.textContent = m.mse.toFixed(3);
    if (rmseEl) rmseEl.textContent = m.rmse.toFixed(3);
    if (r2El) r2El.textContent = m.r2.toFixed(3);

    var absParts = [];
    for (i = 0; i < 4; i++) absParts.push('|' + (m.errors[i] >= 0 ? '+' : '') + m.errors[i].toFixed(0) + '|');
    var maeCalc = container.querySelector('#drMaeCalc');
    var mseCalc = container.querySelector('#drMseCalc');
    var rmseCalc = container.querySelector('#drRmseCalc');
    var r2Calc = container.querySelector('#drR2Calc');
    if (maeCalc) maeCalc.textContent = '(' + absParts.join(' + ') + ') / 4 = ' + m.absSum.toFixed(0) + ' / 4 = ' + m.mae.toFixed(3);
    if (mseCalc) mseCalc.textContent = '(' + m.sqErrors.map(function (v) { return v.toFixed(0); }).join(' + ') + ') / 4 = ' + m.sse.toFixed(0) + ' / 4 = ' + m.mse.toFixed(3);
    if (rmseCalc) rmseCalc.textContent = '√' + m.mse.toFixed(3) + ' = ' + m.rmse.toFixed(3);
    if (r2Calc) r2Calc.textContent = '1 − SSE / SST = 1 − ' + m.sse.toFixed(0) + ' / ' + m.sst.toFixed(0) + ' = ' + m.r2.toFixed(3);

    var resEl = container.querySelector('#drResTable');
    if (resEl) {
      var cells = '';
      for (i = 0; i < 4; i++) {
        var err = m.errors[i];
        var big = Math.abs(err) >= 15;
        cells += '<div class="dr-res-cell' + (big ? ' is-big' : '') + '">' +
          '<span class="dr-res-idx">样本 ' + (i + 1) + '</span>' +
          '<span>真实 <strong>' + DR_TRUE[i] + '</strong> · 预测 <strong>' + preds[i] + '</strong></span>' +
          '<span class="dr-res-err">e = ' + (err >= 0 ? '+' : '') + err.toFixed(0) + '</span>' +
          '<small>e² = ' + m.sqErrors[i].toFixed(0) + '</small>' +
        '</div>';
      }
      resEl.innerHTML = cells;
    }

    var insightEl = container.querySelector('#drRegInsight');
    if (insightEl) {
      var html = '';
      if (m.maxAbs >= 15) {
        html += '<div class="dr-alert-box"><strong>⚠ 异常大误差提醒：样本 ' + (m.maxIdx + 1) + ' 的 |e| = ' + m.maxAbs.toFixed(1) + '</strong>' +
          '<p>MAE 仅从 3.000 升到 ' + m.mae.toFixed(3) + '，而 MSE 从 10.000 飙到 ' + m.mse.toFixed(3) + '、RMSE 从 3.162 飙到 ' + m.rmse.toFixed(3) + '，R² 跌到 ' + m.r2.toFixed(3) +
          (m.r2 < 0 ? '（比直接猜均值还差）' : '') + '。平方会把大误差放大，所以 MSE / RMSE 对异常值极其敏感。</p></div>';
      } else if (m.maxAbs === 0) {
        html += '<div class="dr-ok-box"><strong>✅ 完美拟合：所有预测值都等于真实值</strong><p>MAE = 0、MSE = 0、RMSE = 0、R² = 1.000。</p></div>';
      }
      var ratio = m.mae > 0 ? m.rmse / m.mae : 1;
      html += '<p class="dr-reg-text"><strong>RMSE 与 MAE 的关系：</strong>RMSE (' + m.rmse.toFixed(3) + ') ≥ MAE (' + m.mae.toFixed(3) + ')，当前比值 ' + ratio.toFixed(3) + '。误差越集中，两者越接近；一旦出现异常大误差，MSE / RMSE 会比 MAE 飙升得剧烈得多。</p>';
      if (Math.abs(m.r2) < 0.0005) {
        html += '<p class="dr-reg-text">当前 R² = 0：预测值恒等于真实均值 25，等价于“全猜均值”，没有解释任何方差（所以 R² 的基准就是均值预测）。</p>';
      } else if (m.r2 < 0) {
        html += '<p class="dr-reg-text">当前 R² < 0：模型比“直接用真实值均值去猜”还差，说明预测严重偏离。</p>';
      }
      insightEl.innerHTML = html;
    }

    var presets = container.querySelectorAll('[data-dr-preset]');
    for (var p = 0; p < presets.length; p++) {
      var key = presets[p].getAttribute('data-dr-preset');
      var target = DR_PRESETS[key];
      var same = !!target && target[0] === preds[0] && target[1] === preds[1] && target[2] === preds[2] && target[3] === preds[3];
      presets[p].classList.toggle('is-active', same);
    }
  }

  function setupDriftReg(container) {
    var scope = createScope();
    var state = { tab: 'drift', scenario: 'data', shift: 70, preds: DR_DEFAULT_PREDS.slice() };

    function syncTabs() {
      var tabs = container.querySelectorAll('[data-dr-tab]');
      for (var i = 0; i < tabs.length; i++) {
        var active = tabs[i].getAttribute('data-dr-tab') === state.tab;
        tabs[i].classList.toggle('is-active', active);
        tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
      }
      var panels = container.querySelectorAll('[data-dr-panel]');
      for (var j = 0; j < panels.length; j++) {
        panels[j].hidden = panels[j].getAttribute('data-dr-panel') !== state.tab;
      }
      if (state.tab === 'drift') drUpdateDrift(container, state);
      else drUpdateReg(container, state);
    }

    scope.on(container, 'click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var tabBtn = t.closest('[data-dr-tab]');
      if (tabBtn) {
        state.tab = tabBtn.getAttribute('data-dr-tab') === 'reg' ? 'reg' : 'drift';
        syncTabs();
        return;
      }
      var scenBtn = t.closest('[data-dr-scen]');
      if (scenBtn) {
        var sc = scenBtn.getAttribute('data-dr-scen');
        if (sc === 'normal' || sc === 'data' || sc === 'concept') {
          state.scenario = sc;
          drUpdateDrift(container, state);
        }
        return;
      }
      var presetBtn = t.closest('[data-dr-preset]');
      if (presetBtn) {
        var key = presetBtn.getAttribute('data-dr-preset');
        if (DR_PRESETS[key]) {
          state.preds = DR_PRESETS[key].slice();
          drUpdateReg(container, state);
        }
      }
    });

    scope.on(container, 'input', function (e) {
      var target = e.target;
      if (!target) return;
      if (target.id === 'drShift') {
        state.shift = clamp(parseInt(target.value, 10) || 0, 0, 100);
        drUpdateDrift(container, state);
        return;
      }
      if (target.getAttribute && target.getAttribute('data-dr-pred') !== null) {
        var idx = parseInt(target.getAttribute('data-dr-pred'), 10);
        if (idx >= 0 && idx < 4) {
          state.preds[idx] = clamp(parseInt(target.value, 10) || 0, 0, 50);
          drUpdateReg(container, state);
        }
      }
    });

    scope.watchTheme(function () {
      if (state.tab === 'drift') {
        drawDriftCanvas(container.querySelector('#drDriftCanvas'), drSnapshot(state.scenario, state.shift));
      } else {
        var m = drRegMetrics(state.preds, DR_TRUE);
        drawDrRegCanvas(container.querySelector('#drRegCanvas'), state.preds, m);
      }
    });

    syncTabs();
    return function () { scope.dispose(); };
  }

  var driftCleanup = null;

  var labDriftReg = {
    id: 'drift-reg',
    moduleId: 'm5',
    moduleLabel: '模块五 · 评估指标与数据漂移',
    title: '数据漂移 P(X) vs 概念漂移 P(Y|X) & 回归误差计算器',
    subtitle: '切换场景与强度实时计算 PSI 与线上准确率，彻底分清数据漂移和概念漂移；再拖动 4 个预测值看 MAE / MSE / RMSE / R² 如何变化',
    renderHtml: function () {
      var style = [
        '.dr-root{display:flex;flex-direction:column;gap:14px;min-width:0;color:var(--text);}',
        '.dr-root *{box-sizing:border-box;}',
        '.dr-tabs{display:flex;flex-wrap:wrap;gap:8px;min-width:0;}',
        '.dr-tab{appearance:none;-webkit-appearance:none;flex:1 1 220px;border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);border-radius:12px;padding:10px 13px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;min-height:44px;text-align:center;line-height:1.4;transition:all .16s ease;overflow-wrap:anywhere;}',
        '.dr-tab:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.dr-tab.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);box-shadow:0 2px 8px rgba(59,99,246,.14);}',
        '.dr-panel{min-width:0;}',
        '.dr-panel[hidden]{display:none;}',
        '.dr-grid{display:grid;grid-template-columns:minmax(0,1.22fr) minmax(0,1fr);gap:14px;align-items:start;min-width:0;}',
        '.dr-card{border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:14px;min-width:0;box-shadow:var(--shadow-sm);}',
        '.dr-scen-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-bottom:12px;}',
        '.dr-scen{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:11px;padding:8px 5px;font:inherit;font-size:11.8px;font-weight:600;cursor:pointer;min-height:46px;text-align:center;line-height:1.35;transition:all .16s ease;overflow-wrap:anywhere;}',
        '.dr-scen:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.dr-scen.is-active[data-dr-scen="normal"]{background:var(--success-soft);border-color:var(--success);color:var(--success-strong);box-shadow:0 2px 8px rgba(16,185,129,.14);}',
        '.dr-scen.is-active[data-dr-scen="data"]{background:var(--orange-soft);border-color:var(--orange);color:var(--orange);box-shadow:0 2px 8px rgba(217,106,18,.14);}',
        '.dr-scen.is-active[data-dr-scen="concept"]{background:var(--danger-soft);border-color:var(--danger);color:var(--danger);box-shadow:0 2px 8px rgba(220,63,77,.14);}',
        '.dr-slider-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12.6px;font-weight:600;color:var(--text-secondary);margin-bottom:4px;}',
        '.dr-shift-val{font-family:var(--mono);font-size:14px;font-weight:700;color:var(--primary-strong);}',
        '.dr-range{width:100%;height:32px;accent-color:var(--primary);cursor:pointer;touch-action:manipulation;}',
        '.dr-range:disabled{opacity:.45;cursor:not-allowed;}',
        '.dr-scale{display:flex;justify-content:space-between;gap:6px;font-size:10.6px;color:var(--text-muted);margin-bottom:8px;}',
        '.dr-canvas-wrap{width:100%;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--surface-2);}',
        '.dr-canvas-wrap canvas{display:block;width:100%;max-width:100%;height:auto;}',
        '.dr-legend{display:flex;flex-wrap:wrap;gap:7px 14px;margin-top:9px;font-size:11.3px;color:var(--text-secondary);line-height:1.5;}',
        '.dr-legend span{display:inline-flex;align-items:center;gap:5px;}',
        '.dr-lg-line{display:inline-block;width:18px;height:3px;border-radius:999px;}',
        '.dr-lg-base{background:#2563eb;}',
        '.dr-lg-online{background:#f97316;}',
        '.dr-lg-same{background:#10b981;}',
        '.dr-lg-dot{width:9px;height:9px;border-radius:50%;display:inline-block;}',
        '.dr-lg-square{width:9px;height:9px;border-radius:2px;display:inline-block;background:#f97316;}',
        '.dr-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:10px;min-width:0;}',
        '.dr-metric{border:1px solid var(--border);border-radius:13px;background:var(--surface-2);padding:11px 12px;min-width:0;display:flex;flex-direction:column;gap:5px;}',
        '.dr-metric small{font-size:11px;color:var(--text-muted);line-height:1.4;}',
        '.dr-metric strong{font-family:var(--mono);font-size:23px;line-height:1.2;color:var(--text);}',
        '.dr-metric .badge{align-self:flex-start;}',
        '.dr-gauge{position:relative;height:10px;border-radius:999px;background:linear-gradient(90deg,#10b981 0%,#10b981 20%,#f59e0b 20%,#f59e0b 50%,#ef4444 50%,#ef4444 100%);margin-top:4px;}',
        '.dr-gauge-marker{position:absolute;top:-4px;width:5px;height:18px;border-radius:3px;background:var(--text);border:2px solid var(--surface);transform:translateX(-50%);transition:left .2s ease;left:0%;}',
        '.dr-gauge-scale{display:flex;justify-content:space-between;font-size:10px;color:var(--text-muted);line-height:1.4;}',
        '.dr-acc-bar{height:9px;border-radius:999px;background:var(--surface-3);overflow:hidden;margin-top:4px;}',
        '.dr-acc-bar > div{height:100%;border-radius:999px;transition:width .2s ease,background .2s ease;width:95%;}',
        '.dr-formula{font-family:var(--mono);font-size:10.6px;line-height:1.6;color:var(--text-muted);background:var(--surface-2);border:1px solid var(--border);border-radius:9px;padding:7px 9px;margin-bottom:10px;overflow-wrap:anywhere;}',
        '.dr-insight{border:1px solid var(--border);border-radius:12px;background:var(--surface-2);padding:11px 12px;margin-bottom:10px;min-width:0;overflow-wrap:anywhere;}',
        '.dr-insight strong{display:block;font-size:13px;line-height:1.5;margin-bottom:4px;color:var(--text);}',
        '.dr-insight p{margin:0;font-size:12.3px;line-height:1.72;color:var(--text-secondary);}',
        '.dr-insight.dr-tone-success{border-color:var(--success);background:var(--success-soft);}',
        '.dr-insight.dr-tone-success strong{color:var(--success-strong);}',
        '.dr-insight.dr-tone-warning{border-color:var(--warning);background:var(--warning-soft);}',
        '.dr-insight.dr-tone-warning strong{color:var(--warning);}',
        '.dr-insight.dr-tone-danger{border-color:var(--danger);background:var(--danger-soft);}',
        '.dr-insight.dr-tone-danger strong{color:var(--danger);}',
        '.dr-rule{border:1px dashed var(--border-strong);border-radius:12px;background:var(--surface-2);padding:10px 12px;display:flex;flex-direction:column;gap:7px;font-size:12px;line-height:1.65;color:var(--text-secondary);overflow-wrap:anywhere;}',
        '.dr-rule-row{display:flex;flex-wrap:wrap;align-items:center;gap:5px 7px;}',
        '.dr-rule-chip{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:var(--surface);border:1px solid var(--border);color:var(--text-secondary);white-space:nowrap;}',
        '.dr-rule-ok{font-size:10.8px;color:var(--success-strong);font-weight:700;}',
        '.dr-rule-bad{font-size:10.8px;color:var(--danger);font-weight:700;}',
        '.dr-rule-tip{font-size:11.5px;color:var(--text-muted);line-height:1.68;}',
        '.dr-rule-tip strong{color:var(--primary-strong);}',
        '.dr-reg-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px 10px;margin-bottom:10px;}',
        '.dr-reg-head h4{margin:0;font-size:13px;line-height:1.5;color:var(--text);}',
        '.dr-pred-list{display:flex;flex-direction:column;gap:7px;margin-bottom:10px;}',
        '.dr-pred-row{display:grid;grid-template-columns:122px minmax(0,1fr) 34px;gap:8px;align-items:center;min-width:0;}',
        '.dr-pred-row label{font-size:11.8px;color:var(--text-secondary);font-weight:600;line-height:1.4;}',
        '.dr-pred-row label small{display:block;font-size:10px;font-weight:500;color:var(--text-muted);line-height:1.35;}',
        '.dr-pred-val{font-family:var(--mono);font-size:14px;font-weight:700;text-align:right;color:var(--primary-strong);}',
        '.dr-presets{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:10px;}',
        '.dr-preset{appearance:none;-webkit-appearance:none;border:1px solid var(--border);background:var(--surface-2);color:var(--text-secondary);border-radius:999px;padding:6px 11px;font:inherit;font-size:11.4px;font-weight:600;cursor:pointer;min-height:34px;transition:all .16s ease;}',
        '.dr-preset:hover{border-color:var(--primary);color:var(--primary-strong);}',
        '.dr-preset.is-active{background:var(--primary-soft);border-color:var(--primary);color:var(--primary-strong);}',
        '.dr-mgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-bottom:10px;min-width:0;}',
        '.dr-mcard{border:1px solid var(--border);border-radius:12px;background:var(--surface-2);padding:10px 11px;min-width:0;display:flex;flex-direction:column;gap:4px;}',
        '.dr-mcard small{font-size:10.8px;color:var(--text-muted);line-height:1.4;}',
        '.dr-mcard strong{font-family:var(--mono);font-size:21px;line-height:1.25;color:var(--text);}',
        '.dr-mcard code{font-family:var(--mono);font-size:10.4px;color:var(--primary-strong);background:var(--primary-soft);padding:2px 6px;border-radius:6px;align-self:flex-start;max-width:100%;overflow-wrap:anywhere;}',
        '.dr-calc{font-family:var(--mono);font-size:10.4px;color:var(--text-secondary);line-height:1.55;overflow-wrap:anywhere;}',
        '.dr-mcard em{font-style:normal;font-size:10.4px;color:var(--text-muted);line-height:1.45;}',
        '.dr-res-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:10px;min-width:0;}',
        '.dr-res-cell{border:1px solid var(--border);border-radius:10px;background:var(--surface-2);padding:7px 8px;display:flex;flex-direction:column;gap:2px;min-width:0;font-size:10.5px;line-height:1.5;color:var(--text-secondary);}',
        '.dr-res-cell strong{color:var(--text);}',
        '.dr-res-idx{font-size:10px;font-weight:700;color:var(--text-muted);}',
        '.dr-res-err{font-family:var(--mono);font-size:11.5px;font-weight:700;color:var(--primary-strong);}',
        '.dr-res-cell small{font-family:var(--mono);font-size:10px;color:var(--text-muted);}',
        '.dr-res-cell.is-big{border-color:var(--danger);background:var(--danger-soft);}',
        '.dr-res-cell.is-big .dr-res-err{color:var(--danger);}',
        '.dr-reg-insight{border:1px solid var(--border);border-radius:12px;background:var(--surface-2);padding:10px 12px;min-width:0;overflow-wrap:anywhere;}',
        '.dr-reg-text{margin:0 0 6px;font-size:12px;line-height:1.7;color:var(--text-secondary);}',
        '.dr-reg-text:last-child{margin-bottom:0;}',
        '.dr-reg-text strong{color:var(--text);}',
        '.dr-alert-box{border:1px solid var(--danger);border-radius:10px;background:var(--danger-soft);padding:9px 10px;margin-bottom:8px;}',
        '.dr-alert-box strong{display:block;font-size:12.4px;color:var(--danger);margin-bottom:3px;line-height:1.5;}',
        '.dr-alert-box p{margin:0;font-size:11.8px;line-height:1.68;color:var(--text-secondary);}',
        '.dr-ok-box{border:1px solid var(--success);border-radius:10px;background:var(--success-soft);padding:9px 10px;margin-bottom:8px;}',
        '.dr-ok-box strong{display:block;font-size:12.4px;color:var(--success-strong);margin-bottom:3px;}',
        '.dr-ok-box p{margin:0;font-size:11.8px;line-height:1.65;color:var(--text-secondary);}',
        '@media (max-width:820px){',
        '.dr-grid{grid-template-columns:minmax(0,1fr);}',
        '}',
        '@media (max-width:520px){',
        '.dr-metrics{grid-template-columns:minmax(0,1fr);}',
        '.dr-mgrid{grid-template-columns:repeat(2,minmax(0,1fr));}',
        '.dr-res-grid{grid-template-columns:repeat(2,minmax(0,1fr));}',
        '.dr-pred-row{grid-template-columns:96px minmax(0,1fr) 30px;gap:6px;}',
        '.dr-pred-row label{font-size:11px;}',
        '.dr-scen{font-size:11px;}',
        '}'
      ].join('\n');

      var predRows = '';
      var trueLabels = ['10', '20', '30', '40'];
      for (var pi = 0; pi < 4; pi++) {
        predRows += '<div class="dr-pred-row">' +
          '<label for="drPred' + pi + '">预测 ŷ' + (pi + 1) + '<small>对应真实值 y' + (pi + 1) + ' = ' + trueLabels[pi] + '</small></label>' +
          '<input type="range" id="drPred' + pi + '" class="dr-range" data-dr-pred="' + pi + '" min="0" max="50" step="1" value="' + DR_DEFAULT_PREDS[pi] + '" aria-label="第 ' + (pi + 1) + ' 个预测值，对应真实值 ' + trueLabels[pi] + '">' +
          '<strong class="dr-pred-val" data-dr-predval="' + pi + '">' + DR_DEFAULT_PREDS[pi] + '</strong>' +
        '</div>';
      }

      var initS = { scenario: 'data', shift: 70 };
      var snap0 = drSnapshot(initS.scenario, initS.shift);
      var st0 = drPsiStatus(snap0.psi);
      var ast0 = drAccStatus(snap0.acc, initS.scenario);

      return '<style>' + style + '</style>' +
        '<div class="dr-root">' +
          '<div class="dr-tabs" role="tablist" aria-label="漂移与回归指标子实验切换">' +
            '<button type="button" class="dr-tab is-active" data-dr-tab="drift" role="tab" aria-selected="true">① 数据漂移 P(X) vs 概念漂移 P(Y|X)</button>' +
            '<button type="button" class="dr-tab" data-dr-tab="reg" role="tab" aria-selected="false">② 回归四大指标计算器</button>' +
          '</div>' +
          '<div class="dr-panel" data-dr-panel="drift">' +
            '<div class="dr-grid">' +
              '<div class="dr-card">' +
                '<div class="dr-scen-row" role="group" aria-label="漂移场景切换">' +
                  '<button type="button" class="dr-scen" data-dr-scen="normal" aria-pressed="false">正常稳定</button>' +
                  '<button type="button" class="dr-scen is-active" data-dr-scen="data" aria-pressed="true">数据漂移 P(X)</button>' +
                  '<button type="button" class="dr-scen" data-dr-scen="concept" aria-pressed="false">概念漂移 P(Y|X)</button>' +
                '</div>' +
                '<div class="dr-slider-head"><label for="drShift">漂移强度滑块（0 ~ 100%）</label><span class="dr-shift-val" id="drShiftVal">有效强度 70%</span></div>' +
                '<input type="range" id="drShift" class="dr-range" min="0" max="100" step="5" value="70" aria-label="漂移强度，0 到 100%">' +
                '<div class="dr-scale"><span>0% 无漂移</span><span>50%</span><span>100% 极强</span></div>' +
                '<div class="dr-canvas-wrap"><canvas id="drDriftCanvas" width="560" height="300" role="img" aria-label="基准分布与线上分布对比曲线" style="display:block;width:100%;max-width:100%;height:auto;"></canvas></div>' +
                '<div class="dr-legend">' +
                  '<span><i class="dr-lg-line dr-lg-base"></i>基准分布 P(X)（客群年龄）</span>' +
                  '<span><i class="dr-lg-line dr-lg-online"></i>数据漂移：线上分布右移</span>' +
                  '<span><i class="dr-lg-line dr-lg-same"></i>正常 / 概念漂移：线上分布几乎重合</span>' +
                '</div>' +
              '</div>' +
              '<div class="dr-card">' +
                '<div class="dr-metrics">' +
                  '<div class="dr-metric">' +
                    '<small>PSI 群体稳定性指标</small>' +
                    '<strong id="drPsiVal">' + snap0.psi.toFixed(4) + '</strong>' +
                    '<span class="badge ' + st0.tone + '" id="drPsiBadge">' + st0.label + '</span>' +
                    '<div class="dr-gauge"><div class="dr-gauge-marker" id="drPsiMarker" style="left:' + clamp((snap0.psi / 0.5) * 100, 0, 100).toFixed(1) + '%;"></div></div>' +
                    '<div class="dr-gauge-scale"><span>0</span><span>0.10</span><span>0.25</span><span>0.50+</span></div>' +
                  '</div>' +
                  '<div class="dr-metric">' +
                    '<small>线上模型准确率</small>' +
                    '<strong id="drAccVal">' + snap0.acc.toFixed(1) + '%</strong>' +
                    '<span class="badge ' + ast0.tone + '" id="drAccBadge">' + ast0.label + '</span>' +
                    '<div class="dr-acc-bar"><div id="drAccFill" style="width:' + snap0.acc.toFixed(1) + '%;background:' + (ast0.tone === 'success' ? '#10b981' : (ast0.tone === 'warning' ? '#f59e0b' : '#ef4444')) + ';"></div></div>' +
                    '<div class="dr-gauge-scale"><span>0%</span><span>50% 随机猜</span><span>100%</span></div>' +
                  '</div>' +
                '</div>' +
                '<div class="dr-formula">PSI = Σ (实际占比 − 基准占比) × ln(实际占比 / 基准占比)；<br>判读：&lt; 0.10 稳定（绿） · 0.10 ~ 0.25 需关注（黄） · &gt; 0.25 显著漂移（红）</div>' +
                '<div id="drInsight"></div>' +
                '<div class="dr-rule" id="drRule"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="dr-panel" data-dr-panel="reg" hidden>' +
            '<div class="dr-grid">' +
              '<div class="dr-card">' +
                '<div class="dr-reg-head"><h4>真实值固定 [10, 20, 30, 40]，拖动 4 个预测值</h4><span class="muted-small">经典题库默认 [12, 18, 34, 36]</span></div>' +
                '<div class="dr-pred-list">' + predRows + '</div>' +
                '<div class="dr-presets">' +
                  '<button type="button" class="dr-preset is-active" data-dr-preset="default">经典题默认 [12, 18, 34, 36]</button>' +
                  '<button type="button" class="dr-preset" data-dr-preset="mean">全猜均值 [25, 25, 25, 25]</button>' +
                  '<button type="button" class="dr-preset" data-dr-preset="outlier">拉偏第 4 点 [12, 18, 34, 0]</button>' +
                '</div>' +
                '<div class="dr-canvas-wrap"><canvas id="drRegCanvas" width="560" height="300" role="img" aria-label="真实值、预测值与误差棒对比图" style="display:block;width:100%;max-width:100%;height:auto;"></canvas></div>' +
                '<div class="dr-legend">' +
                  '<span><i class="dr-lg-dot" style="background:#3b82f6;"></i>真实值 y（蓝点）</span>' +
                  '<span><i class="dr-lg-square"></i>预测值 ŷ（橙方块，大误差变红）</span>' +
                  '<span>竖线：误差 e = ŷ − y（绿 ≤5，橙 ≤12，红 &gt;12）</span>' +
                '</div>' +
              '</div>' +
              '<div class="dr-card">' +
                '<div class="dr-mgrid">' +
                  '<div class="dr-mcard"><small>MAE 平均绝对误差</small><strong id="drMae">3.000</strong><code>MAE = (1/n)Σ|y − ŷ|</code><span class="dr-calc" id="drMaeCalc"></span><em>线性惩罚，受异常值影响较温和</em></div>' +
                  '<div class="dr-mcard"><small>MSE 均方误差</small><strong id="drMse">10.000</strong><code>MSE = (1/n)Σ(y − ŷ)²</code><span class="dr-calc" id="drMseCalc"></span><em>平方放大异常误差，量纲是 y 的平方</em></div>' +
                  '<div class="dr-mcard"><small>RMSE 均方根误差</small><strong id="drRmse">3.162</strong><code>RMSE = √MSE</code><span class="dr-calc" id="drRmseCalc"></span><em>与 y 同量纲，对异常值敏感</em></div>' +
                  '<div class="dr-mcard"><small>R² 决定系数</small><strong id="drR2">0.920</strong><code>R² = 1 − SSE / SST</code><span class="dr-calc" id="drR2Calc"></span><em>越接近 1 拟合越好；可为负</em></div>' +
                '</div>' +
                '<div class="dr-res-grid" id="drResTable"></div>' +
                '<div class="dr-reg-insight" id="drRegInsight"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    },
    bind: function (container) {
      if (driftCleanup) { driftCleanup(); driftCleanup = null; }
      if (!container || typeof container.querySelector !== 'function') return;
      if (!hasRoot(container, 'dr-root')) return;
      driftCleanup = setupDriftReg(container);
    },
    cleanup: function () {
      if (driftCleanup) { driftCleanup(); driftCleanup = null; }
    }
  };

  /* ==================== 统一注册与自测工具 ==================== */

  AI_PREP.extraLabsB = [labRagTemp, labSmoteLeak, labMultimodal, labOverfitKfold, labDriftReg];

  AI_PREP.labM345Utils = {
    softmaxWithTemp: rtSoftmax,
    regMetrics: drRegMetrics,
    psi: drPsi,
    gaussianBins: drGaussDist,
    driftSnapshot: drSnapshot,
    fitPoly: okFitPoly,
    evalPoly: okEvalPoly,
    polyMse: okMse,
    polyFits: OK_FITS,
    trueValues: DR_TRUE,
    defaultPreds: DR_DEFAULT_PREDS,
    roundTo: roundTo
  };

})(window);
