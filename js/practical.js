/*
 * 上机实操独立页面（路由 #practical，V2 满配版）
 * 4 个子 Tab：高频代码模板（15 套）/ 机考判分防坑 Checklist（12 条）/
 *            代码填空默写闯关（30 题 = 基础 15 + 扩容 15）/ 实操图解速记（6 张高清 SVG 图解）
 * 挂载在 window.AI_PREP.practical
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};
  var doc = global.document;
  var storage = AI_PREP.storage;

  var rootEl = null;

  var pState = {
    activeTab: 'templates',
    templateFilter: 'all',
    drillFilter: 'all',
    drillIndex: 0,
    replayIds: null,
    answered: {}
  };

  var CATEGORY_LABELS = { sql: 'SQL', pandas: 'pandas', sklearn: 'sklearn', exam: '考场节奏' };
  var CATEGORY_TONES = { sql: 'primary', pandas: 'teal', sklearn: 'violet', exam: 'warning' };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function notify(message, type) {
    if (AI_PREP.app && typeof AI_PREP.app.toast === 'function') {
      AI_PREP.app.toast(message, type || 'info');
    }
  }

  function scrollTop() {
    try { global.scrollTo(0, 0); } catch (e) { /* ignore */ }
  }

  function getData() {
    var d = AI_PREP.practicalData || {};
    var baseDrills = Array.isArray(d.drills) ? d.drills : [];
    var extraDrills = Array.isArray(AI_PREP.practicalExtraDrills) ? AI_PREP.practicalExtraDrills : [];
    var drills = [];
    var seen = {};
    var allDrills = baseDrills.concat(extraDrills);
    for (var i = 0; i < allDrills.length; i++) {
      var dr = allDrills[i];
      if (dr && dr.id && !seen[dr.id]) {
        seen[dr.id] = true;
        drills.push(dr);
      }
    }
    return {
      overview: d.overview || {},
      templates: Array.isArray(d.templates) ? d.templates : [],
      checklist: Array.isArray(d.checklist) ? d.checklist : [],
      drills: drills,
      visuals: Array.isArray(AI_PREP.practicalVisuals) ? AI_PREP.practicalVisuals : []
    };
  }

  function categoryLabel(cat) {
    return CATEGORY_LABELS[cat] || String(cat || '');
  }

  function categoryTone(cat) {
    return CATEGORY_TONES[cat] || 'neutral';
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
      ta.focus();
      ta.select();
      if (ta.setSelectionRange) ta.setSelectionRange(0, ta.value.length);
      var ok = false;
      if (typeof doc.execCommand === 'function') {
        try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      }
      if (ta.parentNode) ta.parentNode.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function copyText(text, successMsg) {
    if (legacyCopy(text)) {
      notify(successMsg || '已复制到剪贴板', 'success');
      return true;
    }
    try {
      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
        var p = global.navigator.clipboard.writeText(text);
        if (p && typeof p.then === 'function') {
          p.then(function () { notify(successMsg || '已复制到剪贴板', 'success'); }, function () {
            notify('自动复制失败，请长按 / 手动选择代码复制', 'warning');
          });
          return true;
        }
        notify(successMsg || '已复制到剪贴板', 'success');
        return true;
      }
    } catch (e) { /* ignore */ }
    notify('自动复制失败，请长按 / 手动选择代码复制', 'warning');
    return false;
  }

  /* ==================== 数据筛选 ==================== */

  function getFilteredTemplates() {
    var data = getData();
    if (pState.templateFilter === 'all') return data.templates;
    return data.templates.filter(function (t) { return t.category === pState.templateFilter; });
  }

  function getDrillList() {
    var data = getData();
    var list = data.drills;
    if (pState.drillFilter !== 'all') {
      list = list.filter(function (d) { return d.category === pState.drillFilter; });
    }
    if (pState.replayIds && pState.replayIds.length) {
      var set = {};
      for (var i = 0; i < pState.replayIds.length; i++) set[pState.replayIds[i]] = true;
      list = list.filter(function (d) { return !!set[d.id]; });
    }
    return list;
  }

  function currentDrill() {
    var list = getDrillList();
    if (!list.length) return null;
    if (pState.drillIndex < 0) pState.drillIndex = 0;
    if (pState.drillIndex >= list.length) pState.drillIndex = list.length - 1;
    return list[pState.drillIndex];
  }

  /* ==================== 渲染：总览与 Tab ==================== */

  function renderOverview(data, stats) {
    var ov = data.overview || {};
    var typesHtml = (ov.questionTypes || []).map(function (qt) {
      return '<div class="prac-type-card">' +
        '<div class="prac-type-head"><strong>' + esc(qt.title) + '</strong><span class="badge neutral">' + esc(qt.weightHint || '') + '</span></div>' +
        '<p>' + esc(qt.desc) + '</p>' +
      '</div>';
    }).join('');
    return '<section class="card prac-overview-card">' +
      '<div class="card-head-row"><h3>' + esc(ov.title || '上机实操机考概况') + '</h3>' +
        '<span class="badge warning">' + esc(ov.passLine || '60 分及格') + '</span></div>' +
      '<p class="lab-desc">' + esc(ov.format || '') + '</p>' +
      '<div class="prac-type-grid">' + typesHtml + '</div>' +
      '<div class="prac-overview-stats">' +
        '<span>代码模板 <strong>' + data.templates.length + '</strong> 套</span>' +
        '<span>防坑 Checklist 已自检 <strong>' + stats.checklistChecked + ' / ' + stats.checklistTotal + '</strong> 项</span>' +
        '<span>填空默写已答 <strong>' + stats.drillsAnswered + ' / ' + stats.drillsTotal + '</strong> 题 · 正确率 <strong>' + stats.drillsAccuracy.toFixed(1) + '%</strong></span>' +
        '<span>实操图解 <strong>' + data.visuals.length + '</strong> 张</span>' +
      '</div>' +
    '</section>';
  }

  function renderTabs(data, stats) {
    var tabs = [
      { id: 'templates', title: '高频代码模板', sub: data.templates.length + ' 套 · 一键复制' },
      { id: 'checklist', title: '机考判分防坑 Checklist', sub: '已自检 ' + stats.checklistChecked + ' / ' + data.checklist.length + ' 项' },
      { id: 'drills', title: '代码填空默写闯关', sub: data.drills.length + ' 题 · SQL/pandas/sklearn 即时批改' },
      { id: 'visuals', title: '实操图解速记', sub: data.visuals.length + ' 张 · 高清 SVG 图解' }
    ];
    var html = '';
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      var active = pState.activeTab === t.id;
      html += '<button type="button" class="prac-tab' + (active ? ' is-active' : '') + '" role="tab" aria-selected="' + (active ? 'true' : 'false') + '" data-prac-tab="' + t.id + '">' +
        '<strong>' + esc(t.title) + '</strong><small>' + esc(t.sub) + '</small>' +
      '</button>';
    }
    return '<div class="prac-tabs" role="tablist" aria-label="上机实操分类">' + html + '</div>';
  }

  function filterChips(current, dataAttr, items) {
    var html = '';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      html += '<button type="button" class="filter-chip' + (current === it.value ? ' is-active' : '') + '" '
        + dataAttr + '="' + esc(it.value) + '">' + esc(it.label) + ' <span class="chip-count">' + it.count + '</span></button>';
    }
    return html;
  }

  /* ==================== 子 Tab 1：高频代码模板 ==================== */

  function renderTemplatesTab(data) {
    var list = getFilteredTemplates();
    var countBy = { all: data.templates.length, sql: 0, pandas: 0, sklearn: 0 };
    data.templates.forEach(function (t) { if (countBy[t.category] != null) countBy[t.category] += 1; });
    var chips = filterChips(pState.templateFilter, 'data-prac-tpl-filter', [
      { value: 'all', label: '全部', count: countBy.all },
      { value: 'sql', label: 'SQL', count: countBy.sql },
      { value: 'pandas', label: 'pandas', count: countBy.pandas },
      { value: 'sklearn', label: 'sklearn', count: countBy.sklearn }
    ]);

    var cards = '';
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      cards += '<article class="card code-card" data-category="' + esc(t.category) + '">' +
        '<div class="code-card-head">' +
          '<div class="code-card-title">' +
            '<span class="badge code-cat cat-' + esc(t.category) + '">' + esc(categoryLabel(t.category)) + '</span>' +
            '<h3>' + esc(t.title) + '</h3>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm code-copy-btn" data-prac-copy="' + esc(t.id) + '">复制代码</button>' +
        '</div>' +
        '<p class="tpl-scene"><strong>典型场景</strong>' + esc(t.scene) + '</p>' +
        '<pre class="code-block"><code>' + esc(t.code) + '</code></pre>' +
        '<div class="tpl-notes">' +
          '<div class="tpl-note java-tip"><span class="note-label">Java 视角</span><p>' + esc(t.javaTip) + '</p></div>' +
          '<div class="tpl-note exam-trap"><span class="note-label">机考易错坑</span><p>' + esc(t.examTrap) + '</p></div>' +
        '</div>' +
      '</article>';
    }
    if (!cards) cards = '<div class="empty-mini">当前分类下暂无模板。</div>';

    return '<div class="tpl-filter-row">' +
      '<span class="picker-label">分类筛选</span>' +
      '<div class="filter-chip-row">' + chips + '</div>' +
      '<span class="muted-small">共 ' + list.length + ' 套模板 · 代码可横向滑动查看，点“复制代码”一键带走</span>' +
    '</div>' +
    '<div class="tpl-grid">' + cards + '</div>';
  }

  /* ==================== 子 Tab 2：防坑 Checklist ==================== */

  function renderChecklistTab(data, stats) {
    var total = data.checklist.length;
    var checked = stats.checklistChecked;
    var pct = total > 0 ? Math.round(checked / total * 100) : 0;
    var items = '';
    for (var i = 0; i < data.checklist.length; i++) {
      var item = data.checklist[i];
      var isChecked = storage.isPracticalChecked(item.id);
      var sevTone = item.severity === '高危' ? 'danger' : 'warning';
      items += '<button type="button" class="checklist-item' + (isChecked ? ' is-checked' : '') + '" data-prac-check="' + esc(item.id) + '" aria-pressed="' + (isChecked ? 'true' : 'false') + '">' +
        '<span class="check-box" aria-hidden="true">' + (isChecked ? '☑' : '☐') + '</span>' +
        '<span class="check-main">' +
          '<span class="check-meta">' +
            '<span class="badge ' + sevTone + '">' + esc(item.severity) + '</span>' +
            '<span class="badge neutral">' + esc(item.category) + '</span>' +
            '<span class="check-num">第 ' + (i + 1) + ' 条</span>' +
          '</span>' +
          '<strong class="check-title">' + esc(item.title) + '</strong>' +
          '<span class="check-detail">' + esc(item.detail) + '</span>' +
        '</span>' +
      '</button>';
    }
    return '<div class="card checklist-summary-card">' +
      '<div class="card-head-row"><h3>交卷前逐项自检</h3><span class="badge ' + (checked === total ? 'success' : 'primary') + '">已自检 ' + checked + ' / ' + total + ' 项</span></div>' +
      '<div class="progress"><div class="progress-inner is-good" style="width:' + pct + '%"></div></div>' +
      '<p class="muted-small">点击任意条目即可勾选 / 取消，勾选状态自动保存到本机 localStorage，并随同步码 / JSON 备份一起跨设备迁移。</p>' +
    '</div>' +
    '<div class="checklist-list">' + items + '</div>';
  }

  /* ==================== 子 Tab 3：代码填空默写闯关 ==================== */

  function highlightBlanks(code) {
    var safe = esc(code);
    return safe.replace(/_{3,}/g, '<span class="blank-mark">______</span>');
  }

  function renderDrillExplanation(drill) {
    var ex = drill.explanation || {};
    return '<div class="explanation">' +
      '<div class="explain-title"><span class="explain-title-mark">析</span>4 段式解析</div>' +
      '<div class="explain-grid">' +
        '<div class="explain-block core"><div class="explain-label">核心解析</div><p>' + esc(ex.core) + '</p></div>' +
        '<div class="explain-block analogy"><div class="explain-label">Java 视角类比</div><p>' + esc(ex.analogy) + '</p></div>' +
        '<div class="explain-block pitfall"><div class="explain-label">机考易错坑</div><p>' + esc(ex.pitfall) + '</p></div>' +
        '<div class="explain-block mnemonic"><div class="explain-label">一句话记忆口诀</div><p>' + esc(ex.mnemonic) + '</p></div>' +
      '</div>' +
    '</div>';
  }

  function renderDrillsTab(data, stats) {
    var countBy = { all: data.drills.length, sql: 0, pandas: 0, sklearn: 0 };
    data.drills.forEach(function (d) { if (countBy[d.category] != null) countBy[d.category] += 1; });
    var chips = filterChips(pState.drillFilter, 'data-prac-drill-filter', [
      { value: 'all', label: '全部', count: countBy.all },
      { value: 'sql', label: 'SQL', count: countBy.sql },
      { value: 'pandas', label: 'pandas', count: countBy.pandas },
      { value: 'sklearn', label: 'sklearn', count: countBy.sklearn }
    ]);

    var list = getDrillList();
    var drill = currentDrill();
    var head = '<div class="drill-stats-line">' +
      '<span>已答 <strong>' + stats.drillsAnswered + ' / ' + stats.drillsTotal + '</strong> 题</span>' +
      '<span>正确率 <strong>' + stats.drillsAccuracy.toFixed(1) + '%</strong></span>' +
      '<span>错题 <strong>' + stats.drillsWrongCount + '</strong> 题</span>' +
    '</div>';

    var controls = '<div class="drill-controls">' +
      '<div class="filter-chip-row">' + chips + '</div>' +
      '<div class="btn-row">' +
        (stats.drillsWrongCount > 0
          ? '<button type="button" class="btn btn-secondary btn-sm" data-prac-redo-wrong="1">重刷实操错题（' + stats.drillsWrongCount + ' 题）</button>'
          : '') +
        (pState.replayIds && pState.replayIds.length
          ? '<button type="button" class="btn btn-ghost btn-sm" data-prac-exit-replay="1">退出错题重刷</button>'
          : '') +
      '</div>' +
    '</div>';

    if (!drill) {
      return head + controls + '<div class="card empty-state"><div class="empty-state-icon">✓</div><h3>当前筛选下没有题目</h3><p>可以切换分类，或点击“退出错题重刷”回到全部填空题。</p></div>';
    }

    var answered = pState.answered[drill.id] || null;
    var selectedKeys = answered ? normalizeKeys(answered.selected) : [];
    var answerKeys = normalizeKeys(drill.answer || []);
    var isCorrect = !!(answered && answered.correct);

    var optionsHtml = '';
    for (var i = 0; i < drill.options.length; i++) {
      var opt = drill.options[i];
      var isSel = selectedKeys.indexOf(opt.key) !== -1;
      var isAns = answerKeys.indexOf(opt.key) !== -1;
      var cls = 'drill-option';
      if (answered) {
        if (isAns) cls += ' is-correct';
        else if (isSel) cls += ' is-wrong';
        if (isSel) cls += ' is-selected';
      } else if (isSel) {
        cls += ' is-selected';
      }
      var mark = '';
      if (answered) {
        if (isAns) mark = '<span class="opt-mark">✓</span>';
        else if (isSel) mark = '<span class="opt-mark">✗</span>';
      }
      optionsHtml += '<button type="button" class="' + cls + '" data-prac-answer="' + esc(opt.key) + '" data-qid="' + esc(drill.id) + '" aria-pressed="' + (isSel ? 'true' : 'false') + '"' + (answered ? ' disabled' : '') + '>' +
        '<span class="opt-key">' + esc(opt.key) + '</span>' +
        '<span class="opt-text">' + esc(opt.text) + '</span>' +
        mark +
      '</button>';
    }

    var feedbackHtml = '';
    var explanationHtml = '';
    if (answered) {
      var correctText = answerKeys.join('、');
      var yourText = selectedKeys.length ? selectedKeys.join('、') : '未作答';
      feedbackHtml = '<div class="feedback ' + (isCorrect ? 'correct' : 'wrong') + '">' +
        '<div class="feedback-icon">' + (isCorrect ? '✓' : '✗') + '</div>' +
        '<div class="feedback-body">' +
          '<div class="feedback-title">' + (isCorrect ? '回答正确！代码填空默写通过' : '回答错误') + '</div>' +
          '<div class="feedback-line">正确答案：<strong>' + esc(correctText) + '</strong>' +
            (!isCorrect ? '　你的答案：<strong>' + esc(yourText) + '</strong>' : '') + '</div>' +
          '<div class="feedback-note">已记录到实操默写正确率；' +
            (isCorrect ? '继续保持，可继续下一题。' : '已加入“实操错题”，可稍后点击“重刷实操错题”巩固。') + '</div>' +
        '</div>' +
      '</div>';
      explanationHtml = renderDrillExplanation(drill);
    }

    return head + controls +
      '<article class="card drill-card">' +
        '<div class="drill-meta">' +
          '<span class="q-number">' + esc(String(drill.id).replace('prac-', '').toUpperCase()) + '</span>' +
          '<span class="badge ' + categoryTone(drill.category) + '">' + esc(categoryLabel(drill.category)) + '</span>' +
          '<span class="badge type-badge type-single">代码填空</span>' +
          '<span class="tag-chip"># ' + esc(drill.tag) + '</span>' +
          '<span class="drill-pos">第 ' + (pState.drillIndex + 1) + ' / ' + list.length + ' 题</span>' +
        '</div>' +
        '<h2 class="q-stem">' + esc(drill.stem) + '</h2>' +
        '<pre class="code-block drill-code"><code>' + highlightBlanks(drill.codeSnippet || '') + '</code></pre>' +
        '<p class="q-hint">点选 A / B / C / D 选项即时批改，手机单手也能刷。</p>' +
        '<div class="drill-options" role="group" aria-label="代码填空选项">' + optionsHtml + '</div>' +
        feedbackHtml +
        explanationHtml +
        '<div class="drill-nav">' +
          '<button type="button" class="btn btn-secondary" data-prac-nav="-1"' + (pState.drillIndex <= 0 ? ' disabled' : '') + '>← 上一题</button>' +
          (answered ? '<button type="button" class="btn btn-ghost" data-prac-redo="' + esc(drill.id) + '">重新作答本题</button>' : '') +
          '<button type="button" class="btn btn-primary" data-prac-nav="1"' + (pState.drillIndex >= list.length - 1 ? ' disabled' : '') + '>下一题 →</button>' +
        '</div>' +
      '</article>';
  }

  /* ==================== 子 Tab 4：实操图解速记（6 张高清 SVG 图解） ==================== */

  function renderVisualsTab(data) {
    var list = data.visuals || [];
    if (!list.length) {
      return '<div class="card empty-state"><div class="empty-state-icon">图</div><h3>实操图解尚未加载</h3><p>请确认 data/practical-extra.js 已在 index.html 中正确引入。</p></div>';
    }
    var cards = '';
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      var points = (v.keyPoints || []).map(function (kp) {
        return '<li>' + esc(kp) + '</li>';
      }).join('');
      cards += '<article class="card prac-visual-card" data-prac-visual="' + esc(v.id) + '">' +
        '<div class="prac-visual-head">' +
          '<div class="prac-visual-title">' +
            '<span class="badge ' + categoryTone(v.category) + '">' + esc(categoryLabel(v.category)) + '</span>' +
            '<h3>' + esc(v.title) + '</h3>' +
          '</div>' +
          '<span class="prac-visual-num">图解 ' + (i + 1) + ' / ' + list.length + '</span>' +
        '</div>' +
        (v.subtitle ? '<p class="prac-visual-sub">' + esc(v.subtitle) + '</p>' : '') +
        '<div class="prac-visual-canvas" aria-label="' + esc(v.title) + '高清图解">' + (v.svg || '') + '</div>' +
        '<div class="prac-visual-points">' +
          '<div class="prac-visual-points-head">核心要点速记</div>' +
          '<ul>' + points + '</ul>' +
        '</div>' +
      '</article>';
    }
    return '<div class="prac-visual-intro card">' +
      '<div class="card-head-row"><h3>实操图解速记（' + list.length + ' 张高清 SVG 图解）</h3><span class="badge primary">看图秒记 · 手机自适应</span></div>' +
      '<p class="muted-small">把 SQL 联查集合图、SQL 书写顺序 vs 执行顺序、pandas 清洗 5 步流水线、to_csv 索引零分坑、sklearn 防泄露数据流与 120 分钟考场时间轴一图看懂；考前 10 分钟刷一遍就能避开绝大多数机考低级失误。</p>' +
    '</div>' +
    '<div class="prac-visual-grid">' + cards + '</div>';
  }

  /* ==================== 组装页面 ==================== */

  function buildPage() {
    var data = getData();
    var stats = storage.getPracticalStats();
    var panel = '';
    if (pState.activeTab === 'checklist') panel = renderChecklistTab(data, stats);
    else if (pState.activeTab === 'drills') panel = renderDrillsTab(data, stats);
    else if (pState.activeTab === 'visuals') panel = renderVisualsTab(data);
    else panel = renderTemplatesTab(data);

    return '<div class="prac-shell" id="practicalRoot">' +
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow-row"><span class="eyebrow">上机实操 · 120 分钟 · 60 分及格</span><span class="eyebrow pill-soft">15 模板 · 12 防坑 · 30 填空 · 6 图解</span></div>' +
          '<h1>上机实操突击工作台</h1>' +
          '<p class="page-sub">SQL / pandas / sklearn 高频模板一键复制，交卷前 12 条自动判分防坑逐项自检，再用 ' + data.drills.length + ' 题代码填空默写（SQL ' + (function () { var c = 0; data.drills.forEach(function (d) { if (d.category === 'sql') c++; }); return c; })() + ' / pandas ' + (function () { var c = 0; data.drills.forEach(function (d) { if (d.category === 'pandas') c++; }); return c; })() + ' / sklearn ' + (function () { var c = 0; data.drills.forEach(function (d) { if (d.category === 'sklearn') c++; }); return c; })() + '）把模板肌肉记忆练出来，最后用 ' + data.visuals.length + ' 张高清实操图解速记考前冲刺；手机单手也能刷。</p>' +
        '</div>' +
      '</div>' +
      renderOverview(data, stats) +
      renderTabs(data, stats) +
      '<div class="prac-panel" id="pracPanel">' + panel + '</div>' +
    '</div>';
  }

  function paint(keepScroll) {
    if (!rootEl) return;
    var y = 0;
    try { y = global.scrollY || 0; } catch (e) { /* ignore */ }
    rootEl.innerHTML = buildPage();
    bindEvents(rootEl.querySelector('#practicalRoot'));
    if (keepScroll) {
      try { global.scrollTo(0, y); } catch (e) { /* ignore */ }
    } else {
      scrollTop();
    }
  }

  function bindEvents(root) {
    if (!root) return;
    root.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      var tabBtn = target.closest('[data-prac-tab]');
      if (tabBtn) {
        var tab = tabBtn.getAttribute('data-prac-tab');
        if (tab && ['templates', 'checklist', 'drills', 'visuals'].indexOf(tab) !== -1) {
          pState.activeTab = tab;
          paint(false);
        }
        return;
      }

      var tplFilterBtn = target.closest('[data-prac-tpl-filter]');
      if (tplFilterBtn) {
        pState.templateFilter = tplFilterBtn.getAttribute('data-prac-tpl-filter') || 'all';
        paint(false);
        return;
      }

      var copyBtn = target.closest('[data-prac-copy]');
      if (copyBtn) {
        var tid = copyBtn.getAttribute('data-prac-copy');
        var data = getData();
        var found = null;
        for (var i = 0; i < data.templates.length; i++) {
          if (data.templates[i].id === tid) { found = data.templates[i]; break; }
        }
        if (found) copyText(found.code, '已复制模板代码：' + found.title);
        try { copyBtn.blur(); } catch (e1) { /* ignore */ }
        return;
      }

      var checkBtn = target.closest('[data-prac-check]');
      if (checkBtn) {
        var cid = checkBtn.getAttribute('data-prac-check');
        var checked = storage.togglePracticalChecklist(cid);
        notify(checked ? '已勾选该自检项（已保存）' : '已取消勾选', checked ? 'success' : 'info');
        paint(true);
        return;
      }

      var drillFilterBtn = target.closest('[data-prac-drill-filter]');
      if (drillFilterBtn) {
        pState.drillFilter = drillFilterBtn.getAttribute('data-prac-drill-filter') || 'all';
        pState.drillIndex = 0;
        pState.replayIds = null;
        paint(false);
        return;
      }

      var answerBtn = target.closest('[data-prac-answer]');
      if (answerBtn && !answerBtn.disabled) {
        var qid = answerBtn.getAttribute('data-qid');
        var key = answerBtn.getAttribute('data-prac-answer');
        var drill = currentDrill();
        if (!drill || drill.id !== qid) return;
        if (pState.answered[qid]) return;
        var keys = normalizeKeys([key]);
        var answerKeys = normalizeKeys(drill.answer || []);
        var correct = keys.length === answerKeys.length && keys.every(function (k, idx) { return k === answerKeys[idx]; });
        storage.recordPracticalDrill(drill, keys, correct);
        pState.answered[qid] = { selected: keys, correct: correct };
        notify(correct ? '回答正确，已记录实操默写正确率' : '回答错误，已加入实操错题', correct ? 'success' : 'warning');
        paint(true);
        return;
      }

      var navBtn = target.closest('[data-prac-nav]');
      if (navBtn && !navBtn.disabled) {
        var delta = parseInt(navBtn.getAttribute('data-prac-nav'), 10) || 0;
        var list = getDrillList();
        var next = pState.drillIndex + delta;
        if (next >= 0 && next < list.length) {
          pState.drillIndex = next;
          paint(false);
        }
        return;
      }

      var redoBtn = target.closest('[data-prac-redo]');
      if (redoBtn) {
        var rid = redoBtn.getAttribute('data-prac-redo');
        if (rid) delete pState.answered[rid];
        paint(true);
        return;
      }

      var redoWrongBtn = target.closest('[data-prac-redo-wrong]');
      if (redoWrongBtn) {
        var stats = storage.getPracticalStats();
        if (!stats.drillsWrongIds.length) {
          notify('当前没有实操错题', 'info');
          return;
        }
        pState.replayIds = stats.drillsWrongIds.slice();
        for (var w = 0; w < pState.replayIds.length; w++) delete pState.answered[pState.replayIds[w]];
        pState.drillFilter = 'all';
        pState.drillIndex = 0;
        paint(false);
        notify('已进入实操错题重刷（' + pState.replayIds.length + ' 题）', 'info');
        return;
      }

      var exitReplayBtn = target.closest('[data-prac-exit-replay]');
      if (exitReplayBtn) {
        pState.replayIds = null;
        pState.drillIndex = 0;
        paint(false);
        return;
      }
    });
  }

  function readQueryTab() {
    try {
      var hash = String(global.location && global.location.hash || '');
      var idx = hash.indexOf('?');
      if (idx === -1) return '';
      var parts = hash.slice(idx + 1).split('&');
      for (var i = 0; i < parts.length; i++) {
        var kv = parts[i].split('=');
        if (kv[0] === 'tab') return decodeURIComponent(kv[1] || '');
      }
    } catch (e) { /* ignore */ }
    return '';
  }

  function render(container) {
    if (!container) return;
    rootEl = container;
    var tab = readQueryTab();
    if (tab && ['templates', 'checklist', 'drills', 'visuals'].indexOf(tab) !== -1) {
      pState.activeTab = tab;
    }
    paint(false);
  }

  function onLeave() {
    rootEl = null;
  }

  AI_PREP.practical = {
    render: render,
    onLeave: onLeave,
    copyText: copyText,
    _state: pState,
    _getData: getData,
    _highlightBlanks: highlightBlanks
  };
})(window);
