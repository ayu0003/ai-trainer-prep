/*
 * 应用主控：路由视图切换、总览看板（倒计时/6 大模块动态进度/数据同步）、
 * 多模块错题本与收藏夹、全模块知识图谱（跨模块搜索）、上机实操与报考备忘
 * 挂载在 window.AI_PREP.app
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};
  var doc = global.document;
  var storage = AI_PREP.storage;
  var profile = AI_PREP.profile || { exam: {}, modules: [], chengdu: {} };

  var ROUTES = ['dashboard', 'quiz', 'practical', 'wrong', 'labs', 'map', 'profile'];
  var ROUTE_TITLES = {
    dashboard: '总览看板',
    quiz: '刷题大厅',
    practical: '上机实操',
    wrong: '错题本',
    labs: '微实验',
    map: '知识图谱',
    profile: '报考备忘'
  };

  var currentRoute = 'dashboard';
  var wrongTab = 'wrong';
  var wrongModuleFilter = 'all';
  var countdownTimer = null;
  var mapModalState = { lastFocused: null };
  var mapState = { moduleId: 'm3', search: '' };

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

  function moduleLabel(moduleId) {
    if (moduleId === 'm1') return '模块一';
    if (moduleId === 'm2') return '模块二';
    if (moduleId === 'm3') return '模块三';
    if (moduleId === 'm4') return '模块四';
    if (moduleId === 'm5') return '模块五';
    return String(moduleId || '');
  }

  function qShortId(q) {
    if (!q) return '';
    var m = /q(\d+)$/i.exec(q.id || '');
    var num = m ? ('Q' + (m[1].length < 2 ? '0' + m[1] : m[1])) : String(q.id || '');
    if (q.moduleId) return 'M' + String(q.moduleId).replace(/^m/i, '') + '-' + num;
    return num;
  }

  function typeLabel(type) {
    if (type === 'single') return '单选';
    if (type === 'multi') return '多选';
    if (type === 'judge') return '判断';
    if (type === 'calc') return '计算';
    return String(type || '');
  }

  function difficultyStars(d) {
    var n = Math.max(1, Math.min(3, Number(d) || 1));
    var out = '';
    for (var i = 0; i < 3; i++) out += i < n ? '★' : '☆';
    return out;
  }

  function getQuestionMap() {
    if (AI_PREP.questionById && Object.keys(AI_PREP.questionById).length) return AI_PREP.questionById;
    var map = {};
    var qs = Array.isArray(AI_PREP.allQuestions) ? AI_PREP.allQuestions : [];
    for (var i = 0; i < qs.length; i++) map[qs[i].id] = qs[i];
    return map;
  }

  function getBanks() {
    return (AI_PREP.registry && Array.isArray(AI_PREP.registry.banks)) ? AI_PREP.registry.banks : [];
  }

  function scrollTop() {
    try { global.scrollTo(0, 0); } catch (e) { /* ignore */ }
  }

  function navigateTo(route) {
    var target = '#' + route;
    if (global.location.hash === target) {
      renderRoute();
    } else {
      global.location.hash = target;
    }
  }

  function readHashQuery() {
    var out = {};
    try {
      var hash = String(global.location.hash || '');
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

  /* ==================== Toast 通知 ==================== */

  function toast(message, type) {
    if (!doc || !doc.body) return;
    var stack = doc.getElementById('toastStack');
    if (!stack) {
      stack = doc.createElement('div');
      stack.id = 'toastStack';
      stack.className = 'toast-stack';
      stack.setAttribute('aria-live', 'polite');
      doc.body.appendChild(stack);
    }
    var kind = type || 'info';
    var el = doc.createElement('div');
    el.className = 'toast toast-' + kind;
    el.setAttribute('role', 'status');
    var icon = doc.createElement('span');
    icon.className = 'toast-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = kind === 'success' ? '✓' : (kind === 'error' || kind === 'warning') ? '!' : 'i';
    var textEl = doc.createElement('span');
    textEl.className = 'toast-text';
    textEl.textContent = String(message);
    el.appendChild(icon);
    el.appendChild(textEl);
    stack.appendChild(el);
    while (stack.children.length > 3) stack.removeChild(stack.firstChild);
    global.setTimeout(function () {
      el.classList.add('is-leaving');
      global.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 280);
    }, 3200);
  }

  /* ==================== 主题 ==================== */

  function applyTheme(theme) {
    if (!doc) return;
    var t = theme === 'dark' ? 'dark' : 'light';
    doc.documentElement.setAttribute('data-theme', t);
    var btn = doc.getElementById('themeToggle');
    if (btn) {
      btn.innerHTML = t === 'dark'
        ? '<span class="theme-icon" aria-hidden="true">☀</span><span class="theme-label">浅色</span>'
        : '<span class="theme-icon" aria-hidden="true">☾</span><span class="theme-label">深色</span>';
      btn.setAttribute('aria-label', t === 'dark' ? '切换到浅色模式' : '切换到深色模式');
      btn.setAttribute('title', t === 'dark' ? '切换到浅色模式' : '切换到深色模式');
    }
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0d1220' : '#f4f6fb');
  }

  function toggleTheme() {
    var current = doc.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var next = current === 'dark' ? 'light' : 'dark';
    storage.setTheme(next);
    applyTheme(next);
    toast(next === 'dark' ? '已切换到深色模式' : '已切换到浅色模式', 'info');
  }

  /* ==================== 顶部导航与角标 ==================== */

  function updateNav(route) {
    var links = doc.querySelectorAll('.nav-link, .mobile-bottom-nav [data-route]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('data-route') === route) {
        links[i].classList.add('is-active');
        links[i].setAttribute('aria-current', 'page');
      } else {
        links[i].classList.remove('is-active');
        links[i].removeAttribute('aria-current');
      }
    }
  }

  function updateChrome() {
    if (!storage) return;
    var stats = storage.getStats();
    var badges = [doc.getElementById('navWrongBadge'), doc.getElementById('mobileWrongBadge')];
    for (var i = 0; i < badges.length; i++) {
      var badge = badges[i];
      if (!badge) continue;
      if (stats.wrongCount > 0) {
        badge.hidden = false;
        badge.textContent = String(stats.wrongCount);
      } else {
        badge.hidden = true;
        badge.textContent = '0';
      }
    }
  }

  /* ==================== 倒计时 ==================== */

  function getCountdownDisplay() {
    var c = storage.getCountdown();
    if (c.days > 0) {
      return {
        label: '距离目标考试日还有',
        days: String(c.days),
        unit: '天',
        hint: '约 ' + Math.max(1, Math.round(c.days / 7)) + ' 周 · 点击日期选择器可自由修改，已自动保存到本机',
        examDate: c.examDate,
        rawDays: c.days
      };
    }
    if (c.days === 0) {
      return {
        label: '目标考试日',
        days: '今天',
        unit: '',
        hint: '就是今天，稳住节奏，检查证件与考场信息；日期可随时修改。',
        examDate: c.examDate,
        rawDays: 0
      };
    }
    return {
      label: '目标考试日已过去',
      days: String(Math.abs(c.days)),
      unit: '天',
      hint: '可在日期选择器中更新下一次考试日期，已自动保存到本机。',
      examDate: c.examDate,
      rawDays: c.days
    };
  }

  function updateCountdownUI() {
    if (!doc) return;
    var cd = getCountdownDisplay();
    var setText = function (id, text) {
      var el = doc.getElementById(id);
      if (el) el.textContent = text;
    };
    setText('countdownLabel', cd.label);
    setText('countdownDays', cd.days);
    setText('countdownUnit', cd.unit);
    setText('countdownHint', cd.hint);
    setText('countdownPill', '目标日：' + cd.examDate);
    var picker = doc.getElementById('examDatePicker');
    if (picker && picker.value !== cd.examDate) picker.value = cd.examDate;
  }

  function stopCountdownTimer() {
    if (countdownTimer) {
      global.clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function startCountdownTimer() {
    stopCountdownTimer();
    countdownTimer = global.setInterval(function () {
      if (currentRoute === 'dashboard') updateCountdownUI();
      else stopCountdownTimer();
    }, 60000);
  }

  /* ==================== 总览看板 ==================== */

  function statusMeta(status) {
    if (status === 'completed') return { label: '已完成首轮', badge: 'success', icon: '✓' };
    if (status === 'in_progress') return { label: '当前冲刺', badge: 'primary', icon: '●' };
    if (status === 'ready') return { label: '内置就绪', badge: 'info', icon: '✦' };
    return { label: '待启动', badge: 'neutral', icon: '○' };
  }

  function buildCountdownHtml(cd) {
    return '<div class="hero-countdown" aria-label="考试倒计时">' +
      '<div class="countdown-top">' +
        '<span class="countdown-label" id="countdownLabel">' + esc(cd.label) + '</span>' +
        '<span class="countdown-pill" id="countdownPill">目标日：' + esc(cd.examDate) + '</span>' +
      '</div>' +
      '<div class="countdown-number"><span id="countdownDays">' + esc(cd.days) + '</span><span class="countdown-unit" id="countdownUnit">' + esc(cd.unit) + '</span></div>' +
      '<div class="countdown-date-row">' +
        '<label for="examDatePicker">目标考试日期</label>' +
        '<input type="date" id="examDatePicker" value="' + esc(cd.examDate) + '" aria-label="选择目标考试日期">' +
      '</div>' +
      '<p class="countdown-hint" id="countdownHint">' + esc(cd.hint) + '</p>' +
      '<button type="button" class="countdown-reset" id="resetExamDate">恢复默认 ' + esc(profile.exam.defaultExamDate) + '</button>' +
    '</div>';
  }

  function buildHeroHtml(cd) {
    var exam = profile.exam;
    return '<section class="hero-card">' +
      '<div class="hero-main">' +
        '<div class="hero-eyebrow">人力资源和社会保障部 · 职业技能等级认定</div>' +
        '<h1>人工智能训练师 <span class="hero-level">三级 / 高级工</span></h1>' +
        '<div class="hero-chips">' +
          '<span class="hero-chip">职业编码 ' + esc(exam.code) + '</span>' +
          '<span class="hero-chip">理论机考 ' + esc(exam.theory.pass) + '</span>' +
          '<span class="hero-chip">上机实操 ' + esc(exam.practical.duration) + ' · ' + esc(exam.practical.pass) + '</span>' +
          '<span class="hero-chip">成都考区</span>' +
        '</div>' +
        '<p class="hero-desc">预计 <strong>' + esc(exam.examWindow) + '</strong>。V2 满配大集成：<strong>300 题理论大库</strong>（35 / 65 / 85 / 55 / 60）、<strong>76 个考点 100% 高清图文并茂</strong>、<strong>15 个交互式微实验</strong>、<strong>30 题实操代码填空默写 + 6 张实操图解</strong>，外加 100 题全真综合模考与跨模块错题本；对「软考软件设计师转 AI 零基础冲刺」特别友好，电脑与手机离线都能爽刷。</p>' +
        '<div class="hero-actions">' +
          '<a class="btn btn-light" href="#quiz?mock=100">开始 100 题全真模考</a>' +
          '<a class="btn btn-ghost-light" href="#quiz">刷题大厅</a>' +
          '<a class="btn btn-ghost-light" href="#practical">上机实操</a>' +
        '</div>' +
      '</div>' +
      buildCountdownHtml(cd) +
    '</section>';
  }

  function buildQuickTilesHtml() {
    var stats = storage.getStats();
    var latestComp = stats.latestComprehensive;
    var pstats = stats.practical || storage.getPracticalStats();
    var totalQ = getTotalQuestionsCount();
    var bankCounts = (AI_PREP.registry && AI_PREP.registry.getBankCounts) ? AI_PREP.registry.getBankCounts() : { m1: 35, m2: 65, m3: 85, m4: 55, m5: 60 };
    var nodeVisualCount = Object.keys(AI_PREP.nodeVisuals || {}).length;
    var tiles = [
      {
        href: '#quiz', icon: '刷', badge: totalQ + ' 题', title: '全模块刷题大厅',
        desc: '模块一 ~ 五专项（' + bankCounts.m1 + '/' + bankCounts.m2 + '/' + bankCounts.m3 + '/' + bankCounts.m4 + '/' + bankCounts.m5 + '）· 每次抽 15/20 题 · 只刷未做题 · 解析联动考点图解',
        meta: '已作答 ' + stats.answeredCount + ' / ' + stats.total + ' 题 · 正确率 ' + stats.accuracy.toFixed(1) + '%'
      },
      {
        href: '#quiz?mock=100', icon: '模', badge: '90 分钟', title: '100 题全真综合模考',
        desc: '从 ' + totalQ + ' 题库按 10/20/30/20/20 权重随机组卷 · 优先未做题 · 连刷 3 套几乎零重复',
        meta: latestComp
          ? '最近模考 ' + Number(latestComp.score).toFixed(1) + ' 分 · ' + latestComp.correctCount + '/' + latestComp.total + ' 题'
          : '尚未模考，建议先刷一轮再上整卷'
      },
      {
        href: '#practical', icon: '实', badge: '15+12+30+6', title: '上机实操工作台',
        desc: 'SQL / pandas / sklearn 模板一键复制 · 12 条防坑 · 30 题代码填空默写 · 6 张高清实操图解',
        meta: 'Checklist 已自检 ' + pstats.checklistChecked + ' / ' + pstats.checklistTotal + ' 项 · 默写 ' + pstats.drillsAnswered + '/' + pstats.drillsTotal + ' · 正确率 ' + pstats.drillsAccuracy.toFixed(1) + '%'
      },
      {
        href: '#labs', icon: '验', badge: '15 个', title: '15 大交互式实验室',
        desc: '法规沙盒 · SVM 核函数 · 梯度消失 · 树集成 · CNN/Transformer · RAG · SMOTE · 多模态标注 · IoU · Kappa · ROC · 过拟合 · 漂移',
        meta: '按模块筛选（1 / 5 / 5 / 1 / 3）· 覆盖全部 5 大模块 · 点击即拖动试算'
      },
      {
        href: '#map', icon: '图', badge: nodeVisualCount + ' 图解', title: '图文知识图谱',
        desc: '76 个考点 100% 高清 SVG 图文并茂 · 卡片缩略图 + 点击弹窗看大图 + 跨模块搜索',
        meta: '搜“SVM”“梯度消失”“漂移”秒出图文卡片 · 直连刷题与微实验'
      },
      {
        href: '#wrong', icon: '错', badge: stats.wrongCount + ' 题', title: '跨模块错题本与收藏夹',
        desc: '按模块筛选错题 · 一键重刷 · 标为已掌握移出',
        meta: '待重做 ' + stats.pendingWrong + ' 题 · 已掌握 ' + stats.masteredCount + ' / ' + stats.total
      }
    ];
    var html = tiles.map(function (t) {
      return '<a class="quick-tile card" href="' + t.href + '">' +
        '<span class="quick-tile-icon">' + esc(t.icon) + '</span>' +
        '<div class="quick-tile-body">' +
          '<div class="quick-tile-head"><strong>' + esc(t.title) + '</strong><span class="badge neutral">' + esc(t.badge) + '</span></div>' +
          '<p>' + esc(t.desc) + '</p>' +
          '<small>' + esc(t.meta) + '</small>' +
        '</div>' +
        '<span class="quick-tile-arrow" aria-hidden="true">→</span>' +
      '</a>';
    }).join('');
    return '<section class="dash-section">' +
      '<div class="section-head"><div><h2>快捷入口</h2><p>300 题刷题、100 题模考、图文知识图谱、15 个微实验、上机实操与错题闭环，全站 5 大模块与实操数据一键直达。</p></div></div>' +
      '<div class="quick-grid">' + html + '</div>' +
    '</section>';
  }

  function actionHref(action) {
    var href = '#' + (action.route || 'dashboard');
    if (action.query) {
      var pairs = [];
      Object.keys(action.query).forEach(function (k) {
        pairs.push(encodeURIComponent(k) + '=' + encodeURIComponent(action.query[k]));
      });
      if (pairs.length) href += '?' + pairs.join('&');
    }
    return href;
  }

  function buildModuleLiveStatsHtml(m) {
    if (m.id === 'practical') {
      var ps = storage.getPracticalStats();
      return '<div class="module-live-stats">' +
        '<span>模板 <strong>15</strong> 套</span>' +
        '<span>Checklist <strong>' + ps.checklistChecked + ' / ' + ps.checklistTotal + '</strong></span>' +
        '<span>代码填空 <strong>' + ps.drillsAnswered + ' / ' + ps.drillsTotal + '</strong> · 正确率 <strong>' + ps.drillsAccuracy.toFixed(1) + '%</strong></span>' +
        '<span>实操图解 <strong>' + ((AI_PREP.practicalVisuals && AI_PREP.practicalVisuals.length) || 6) + '</strong> 张</span>' +
      '</div>';
    }
    if (['m1', 'm2', 'm3', 'm4', 'm5'].indexOf(m.id) !== -1) {
      var s = storage.getModuleStats(m.id);
      return '<div class="module-live-stats">' +
        '<span>已刷 <strong>' + s.answered + ' / ' + s.total + '</strong></span>' +
        '<span>正确率 <strong>' + s.accuracy.toFixed(1) + '%</strong></span>' +
        '<span>错题 <strong>' + s.pendingWrong + '</strong> 题</span>' +
      '</div>';
    }
    return '';
  }

  function buildModulesHtml() {
    var modules = profile.modules || [];
    var completed = 0, inProgress = 0, ready = 0, pending = 0;
    for (var i = 0; i < modules.length; i++) {
      if (modules[i].status === 'completed') completed += 1;
      else if (modules[i].status === 'in_progress') inProgress += 1;
      else if (modules[i].status === 'ready') ready += 1;
      else pending += 1;
    }
    var cards = modules.map(function (m) {
      var meta = statusMeta(m.status);
      var share = m.weightValue > 0 ? Math.min(100, Math.round(m.weightValue / 30 * 100)) : 100;
      var actions = '';
      if (m.actions && m.actions.length) {
        actions = '<div class="module-actions">' + m.actions.map(function (a) {
          return '<a class="btn btn-sm ' + (a.primary ? 'btn-primary' : 'btn-secondary') + '" href="' + actionHref(a) + '">' + esc(a.label) + '</a>';
        }).join('') + '</div>';
      }
      return '<article class="module-card card status-' + esc(m.status) + (m.id === 'm3' ? ' is-highlight' : '') + '">' +
        '<div class="module-top"><span class="module-order">' + (m.order < 10 ? '0' + m.order : m.order) + '</span><span class="badge ' + meta.badge + '">' + meta.icon + ' ' + meta.label + '</span></div>' +
        '<h3>' + esc(m.title) + '</h3>' +
        '<div class="module-weight-row">' +
          '<span class="weight-chip">' + (m.weightValue > 0 ? '权重 ' + esc(m.weight) : '上机实操') + '</span>' +
          '<div class="weight-track"><div class="weight-fill" style="width:' + share + '%"></div></div>' +
        '</div>' +
        '<p class="module-desc">' + esc(m.desc) + '</p>' +
        buildModuleLiveStatsHtml(m) +
        '<div class="module-note ' + esc(m.status) + '"><span class="note-dot" aria-hidden="true"></span>' + esc(m.note) + '</div>' +
        actions +
      '</article>';
    }).join('');
    return '<section class="dash-section">' +
      '<div class="section-head">' +
        '<div><h2>6 大备考模块（全量内置就绪）</h2><p>当前进度：' + completed + ' 项已完成首轮 · ' + inProgress + ' 项当前冲刺 · ' + ready + ' 项内置就绪' + (pending ? ' · ' + pending + ' 项待启动' : '') + '。题库、图谱与实操均实时统计已刷数、正确率与错题数。</p></div>' +
        '<span class="badge success">全量内置：' + getTotalQuestionsCount() + ' 题 + 76 图解 + 15 实验室 + 实操</span>' +
      '</div>' +
      '<div class="module-grid">' + cards + '</div>' +
    '</section>';
  }

  function buildBottomHtml() {
    var plan = profile.sprintPlan || [];
    var stats = storage.getStats();
    var ps = stats.practical || storage.getPracticalStats();
    var lr = profile.learnerRoute;
    var learnerHtml = '';
    if (lr) {
      learnerHtml = '<section class="card learner-route-card">' +
        '<div class="card-head-row"><h3>' + esc(lr.title || '零基础友好路线') + '</h3><span class="badge primary">软考软件设计师转 AI 友好</span></div>' +
        '<p class="learner-route-sub">' + esc(lr.subtitle || '') + '</p>' +
        '<div class="learner-badge-row">' + (lr.badges || []).map(function (b) {
          return '<span class="weight-pill">' + esc(b) + '</span>';
        }).join('') + '</div>' +
        '<ol class="learner-step-list">' + (lr.steps || []).map(function (s) {
          return '<li>' + esc(s) + '</li>';
        }).join('') + '</ol>' +
      '</section>';
    }
    var planHtml = plan.map(function (item) {
      return '<li class="plan-item">' +
        '<span class="plan-week">' + esc(item.week) + '</span>' +
        '<div><strong>' + esc(item.focus) + '</strong><p>' + esc(item.detail) + '</p></div>' +
      '</li>';
    }).join('');
    return learnerHtml + '<div class="dash-bottom-grid">' +
      '<section class="card plan-card">' +
        '<div class="card-head-row"><h3>4 周冲刺节奏</h3><span class="badge neutral">建议路线</span></div>' +
        '<ol class="plan-list">' + planHtml + '</ol>' +
      '</section>' +
      '<section class="card backup-card">' +
        '<div class="card-head-row"><h3>本地数据与跨设备同步</h3><span class="badge neutral">离线 localStorage</span></div>' +
        '<p>所有答题记录、错题本、已掌握标记、收藏、模考历史、实操勾选 / 默写进度、考试日期与主题偏好都保存在本机浏览器（key 前缀 <code>ai_trainer_l3_</code>），不会上传网络。</p>' +
        '<div class="backup-status">当前已保存：已答 <strong>' + stats.answeredCount + ' / ' + stats.total + '</strong> 题 · 错题 <strong>' + stats.wrongCount +
          '</strong> 题 · 收藏 <strong>' + stats.favoritesCount + '</strong> 题 · 已掌握 <strong>' + stats.masteredCount +
          '</strong> 题 · 模考 <strong>' + stats.mockCount + '</strong> 次 · 实操自检 <strong>' + ps.checklistChecked + '/' + ps.checklistTotal +
          '</strong> · 默写 <strong>' + ps.drillsAnswered + '/' + ps.drillsTotal + '</strong></div>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary btn-sm" data-sync-action="copy">复制同步码</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-sync-action="paste">粘贴同步码恢复</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="exportBackupBtn">导出 JSON 备份</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="importBackupBtn">导入 JSON 恢复</button>' +
          '<button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" id="clearRecordsBtn">清空答题记录</button>' +
        '</div>' +
        '<input type="file" id="importFileInput" accept=".json,application/json" class="sr-only" aria-hidden="true" tabindex="-1">' +
        '<p class="muted-small">手机与电脑同步：在电脑点“复制同步码”，把单行同步码（<code>AIP1:</code> 开头）发到微信“文件传输助手”，手机打开本页点“粘贴同步码恢复”即可 1 秒同步错题本、已刷记录、收藏、模考历史与实操进度；仍支持 JSON 备份文件导入导出。导入会覆盖当前记录；清空记录不会删除考试日期和主题设置。</p>' +
      '</section>' +
    '</div>';
  }

  function buildDashboardHtml() {
    var cd = getCountdownDisplay();
    return '<div class="dash-shell">' +
      buildHeroHtml(cd) +
      buildQuickTilesHtml() +
      buildModulesHtml() +
      buildBottomHtml() +
    '</div>';
  }

  function handleExportBackup() {
    try {
      var backup = storage.exportBackup();
      var blob = new global.Blob([backup.json], { type: 'application/json;charset=utf-8' });
      var url = global.URL.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url;
      a.download = backup.filename;
      a.style.display = 'none';
      doc.body.appendChild(a);
      a.click();
      global.setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        global.URL.revokeObjectURL(url);
      }, 1200);
      toast('已导出备份：' + backup.filename, 'success');
    } catch (e) {
      toast('导出失败：当前浏览器可能限制本地下载，请换用 Chrome / Edge 重试', 'error');
    }
  }

  function bindDashboardEvents() {
    var picker = doc.getElementById('examDatePicker');
    if (picker) {
      picker.addEventListener('change', function () {
        var val = picker.value;
        if (!storage.setExamDate(val)) {
          picker.value = storage.getExamDate();
          toast('考试日期格式无效，请重新选择', 'error');
          return;
        }
        updateCountdownUI();
        toast('考试日期已更新为 ' + val + '，已保存到本机', 'success');
      });
    }
    var resetBtn = doc.getElementById('resetExamDate');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        storage.setExamDate(profile.exam.defaultExamDate);
        updateCountdownUI();
        toast('已恢复默认考试日期 ' + profile.exam.defaultExamDate, 'info');
      });
    }
    var exportBtn = doc.getElementById('exportBackupBtn');
    if (exportBtn) exportBtn.addEventListener('click', handleExportBackup);

    var importBtn = doc.getElementById('importBackupBtn');
    var fileInput = doc.getElementById('importFileInput');
    if (importBtn && fileInput) {
      importBtn.addEventListener('click', function () {
        fileInput.value = '';
        fileInput.click();
      });
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
          fileInput.value = '';
          toast('备份文件过大（超过 5MB），请确认是否选错文件', 'error');
          return;
        }
        var reader = new global.FileReader();
        reader.onload = function () {
          var result = storage.importBackup(String(reader.result || ''));
          fileInput.value = '';
          if (!result.ok) {
            toast(result.message, 'error');
            return;
          }
          applyTheme(storage.getState().theme);
          renderRoute();
          toast(result.message, 'success');
        };
        reader.onerror = function () {
          fileInput.value = '';
          toast('读取备份文件失败，请重试', 'error');
        };
        reader.readAsText(file, 'utf-8');
      });
    }

    var clearBtn = doc.getElementById('clearRecordsBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        var ok = global.confirm('确定清空全部本地答题记录吗？\n错题本、收藏夹、已掌握标记、模考记录与实操勾选 / 默写进度都会清空（考试日期和主题设置保留）。\n建议先点击“复制同步码”或“导出 JSON 备份”。');
        if (!ok) return;
        storage.clearRecords();
        renderRoute();
        toast('已清空全部答题记录（考试日期和主题保留）', 'info');
      });
    }
  }

  /* ==================== 跨设备同步码交互 ==================== */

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
        try { ok = doc.execCommand('copy'); } catch (e1) { ok = false; }
      }
      if (ta.parentNode) ta.parentNode.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function copyText(text) {
    if (legacyCopy(text)) return true;
    try {
      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
        var p = global.navigator.clipboard.writeText(text);
        if (p && typeof p.then === 'function') {
          p.then(function () { toast('已复制到剪贴板', 'success'); }, function () { /* ignore */ });
        }
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  function closeSyncModal() {
    var modal = doc.getElementById('syncModal');
    if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
    if (!doc.getElementById('mapModal')) doc.body.classList.remove('modal-open');
  }

  function showSyncCopyModal(text) {
    closeSyncModal();
    var wrap = doc.createElement('div');
    wrap.id = 'syncModal';
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = '<div class="modal-card sync-modal" role="dialog" aria-modal="true" aria-label="复制同步码">' +
      '<div class="modal-head"><h3>复制同步码（手动复制）</h3><button type="button" class="modal-close" data-sync-close aria-label="关闭">×</button></div>' +
      '<p class="modal-desc">自动复制未成功：请长按 / 点击下方文本框全选，手动复制这一行同步码，发送到微信“文件传输助手”或另一台设备。</p>' +
      '<textarea id="syncCodeOutput" class="report-textarea sync-textarea" readonly></textarea>' +
      '<div class="modal-actions"><button type="button" class="btn btn-primary btn-sm" data-sync-role="select">全选同步码</button><button type="button" class="btn btn-secondary btn-sm" data-sync-close>关闭</button></div>' +
      '</div>';
    doc.body.appendChild(wrap);
    doc.body.classList.add('modal-open');
    var ta = wrap.querySelector('#syncCodeOutput');
    if (ta) ta.value = text;
    wrap.addEventListener('click', function (e) {
      var t = e.target;
      if (t === wrap || (t.closest && t.closest('[data-sync-close]'))) {
        closeSyncModal();
        return;
      }
      if (t.closest && t.closest('[data-sync-role="select"]') && ta) {
        ta.focus();
        ta.select();
        try { ta.setSelectionRange(0, ta.value.length); } catch (err) { /* ignore */ }
      }
    });
    if (ta) {
      try { ta.focus(); ta.select(); } catch (e2) { /* ignore */ }
    }
  }

  function copySyncCode() {
    var code;
    try {
      code = storage.exportSyncCode();
    } catch (e) {
      toast('生成同步码失败：' + (e && e.message ? e.message : e), 'error');
      return;
    }
    if (copyText(code)) {
      toast('已复制同步码（' + code.length + ' 字符），可发到微信文件传输助手同步到手机', 'success');
    } else {
      showSyncCopyModal(code);
      toast('自动复制未成功，请在弹出的文本框中手动复制同步码', 'warning');
    }
  }

  function openSyncPasteModal() {
    closeSyncModal();
    var wrap = doc.createElement('div');
    wrap.id = 'syncModal';
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = '<div class="modal-card sync-modal" role="dialog" aria-modal="true" aria-labelledby="syncModalTitle">' +
      '<div class="modal-head"><h3 id="syncModalTitle">粘贴同步码恢复</h3><button type="button" class="modal-close" data-sync-close aria-label="关闭">×</button></div>' +
      '<p class="modal-desc">在电脑 / 旧设备点“复制同步码”，把单行 <code>AIP1:</code> 开头的同步码发到微信“文件传输助手”；在手机长按复制后粘贴到下方，点“确认恢复”即可 1 秒同步错题本、已刷记录、收藏、模考历史与实操勾选 / 默写进度。</p>' +
      '<textarea id="syncCodeInput" class="report-textarea sync-textarea" placeholder="在这里长按粘贴同步码（AIP1:...）" spellcheck="false"></textarea>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-sync-role="clipboard">读取剪贴板</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-sync-role="confirm">确认恢复</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-sync-close>取消</button>' +
      '</div>' +
      '<p class="muted-small" id="syncModalMsg">导入会覆盖当前设备的答题记录；如当前设备已有记录，请先复制一份同步码备份。</p>' +
      '</div>';
    doc.body.appendChild(wrap);
    doc.body.classList.add('modal-open');
    var ta = wrap.querySelector('#syncCodeInput');
    var msgEl = wrap.querySelector('#syncModalMsg');

    wrap.addEventListener('click', function (e) {
      var t = e.target;
      if (t === wrap || (t.closest && t.closest('[data-sync-close]'))) {
        closeSyncModal();
        return;
      }
      if (!t.closest) return;
      if (t.closest('[data-sync-role="clipboard"]')) {
        try {
          if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.readText === 'function') {
            global.navigator.clipboard.readText().then(function (text) {
              if (ta) ta.value = String(text || '');
              if (msgEl) msgEl.textContent = text ? '已读取剪贴板内容，点击“确认恢复”完成同步。' : '剪贴板为空，请先复制同步码。';
            }, function () {
              if (msgEl) msgEl.textContent = '浏览器未授权读取剪贴板：请长按上方文本框手动粘贴同步码。';
            });
          } else if (msgEl) {
            msgEl.textContent = '当前浏览器不支持读取剪贴板：请长按上方文本框手动粘贴同步码。';
          }
        } catch (err) {
          if (msgEl) msgEl.textContent = '无法读取剪贴板：请长按上方文本框手动粘贴同步码。';
        }
        return;
      }
      if (t.closest('[data-sync-role="confirm"]')) {
        var text = ta ? ta.value.trim() : '';
        if (!text) {
          if (msgEl) msgEl.textContent = '请先粘贴以 AIP1: 开头的同步码。';
          toast('请先粘贴同步码', 'info');
          return;
        }
        var res = storage.importSyncCode(text);
        if (!res.ok) {
          if (msgEl) msgEl.textContent = res.message;
          toast(res.message, 'error');
          return;
        }
        closeSyncModal();
        applyTheme(storage.getState().theme);
        renderRoute();
        toast(res.message, 'success');
      }
    });
    global.setTimeout(function () {
      try { if (ta) ta.focus(); } catch (e) { /* ignore */ }
    }, 60);
  }

  function handleSyncAction(action) {
    if (action === 'copy') copySyncCode();
    else if (action === 'paste') openSyncPasteModal();
  }

  /* ==================== 错题本 / 收藏夹 / 已掌握 ==================== */

  function emptyStateHtml(icon, title, desc, actionHtml) {
    return '<div class="empty-state card">' +
      '<div class="empty-state-icon">' + esc(icon) + '</div>' +
      '<h3>' + esc(title) + '</h3>' +
      '<p>' + esc(desc) + '</p>' +
      (actionHtml || '') +
    '</div>';
  }

  function wbPanelHead(title, desc, actionsHtml) {
    return '<div class="wb-panel-head">' +
      '<div><h2>' + esc(title) + '</h2><p>' + esc(desc) + '</p></div>' +
      '<div class="btn-row">' + (actionsHtml || '') + '</div>' +
    '</div>';
  }

  function getFilteredWrongIds(allIds) {
    if (wrongModuleFilter === 'all') return allIds.slice();
    return allIds.filter(function (qid) {
      var q = getQuestionMap()[qid];
      return q && q.moduleId === wrongModuleFilter;
    });
  }

  function buildWrongModuleFilterHtml(allIds) {
    var qMap = getQuestionMap();
    var counts = { all: allIds.length, m1: 0, m2: 0, m3: 0, m4: 0, m5: 0 };
    for (var i = 0; i < allIds.length; i++) {
      var q = qMap[allIds[i]];
      if (q && counts[q.moduleId] != null) counts[q.moduleId] += 1;
    }
    var keys = ['all', 'm1', 'm2', 'm3', 'm4', 'm5'];
    var chips = '';
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      var label = key === 'all' ? '全部模块' : moduleLabel(key);
      chips += '<button type="button" class="filter-chip' + (wrongModuleFilter === key ? ' is-active' : '') + '" data-wb-module="' + key + '">' +
        esc(label) + ' <span class="chip-count">' + counts[key] + '</span></button>';
    }
    return '<div class="wb-filter-row"><span class="picker-label">按模块筛选错题</span><div class="filter-chip-row">' + chips + '</div></div>';
  }

  function buildWrongPanel(allIds, stats, qMap, state) {
    if (!allIds.length) {
      return emptyStateHtml('✓', '错题本目前是空的', '做完任意模块的专项练习、100 题模考或模块限时测验后，答错的题会自动收录到这里；可按模块筛选、一键重刷，答对后移出并标为已掌握。', '<a class="btn btn-primary" href="#quiz">去刷题</a>');
    }
    var ids = getFilteredWrongIds(allIds);
    if (wrongModuleFilter !== 'all' && !ids.length) {
      return wbPanelHead('错题本 · 当前模块暂无错题', '模块筛选：' + moduleLabel(wrongModuleFilter) + '。切换回“全部模块”可查看其他模块错题。', '') +
        '<div class="btn-row"><button type="button" class="btn btn-secondary btn-sm" data-wb-module="all">查看全部模块错题</button></div>';
    }
    var cards = '';
    for (var i = 0; i < ids.length; i++) {
      var qid = ids[i];
      var q = qMap[qid];
      var rec = state.wrong[qid];
      var ans = state.answers[qid];
      if (!q || !rec) continue;
      var lastAnswer = ans && ans.lastAnswer && ans.lastAnswer.length ? ans.lastAnswer.join('、') : '未作答';
      var lastResult = ans && ans.attempts ? (ans.lastCorrect ? '正确' : '错误') : '—';
      var masterBtn = rec.recovered
        ? '<button type="button" class="btn btn-success btn-sm" data-wb-action="master" data-qid="' + esc(q.id) + '">移出错题本（标为已掌握）</button>'
        : '<span class="wb-tip">先在“重做本题”中答对更稳，也可直接移出</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-wb-action="master" data-qid="' + esc(q.id) + '">标为已掌握并移出</button>';
      cards += '<article class="wb-card card">' +
        '<div class="wb-card-head">' +
          '<div class="wb-card-meta">' +
            '<span class="q-number">' + esc(qShortId(q)) + '</span>' +
            '<span class="badge module-badge module-' + esc(q.moduleId || 'm3') + '">' + esc(moduleLabel(q.moduleId)) + ' · ' + esc(q.moduleShortTitle || '') + '</span>' +
            '<span class="badge type-badge type-' + esc(q.type) + '">' + esc(typeLabel(q.type)) + '</span>' +
            '<span class="tag-chip"># ' + esc(q.tag) + '</span>' +
            '<span class="q-diff" title="难度 ' + esc(q.difficulty) + ' / 3">' + difficultyStars(q.difficulty) + '</span>' +
          '</div>' +
          '<span class="badge ' + (rec.recovered ? 'success' : 'danger') + '">' + (rec.recovered ? '已重做正确 · 可移出' : '待重做') + '</span>' +
        '</div>' +
        '<p class="wb-stem">' + esc(q.stem) + '</p>' +
        '<div class="wb-info-row">' +
          '<span>累计答错 <strong>' + rec.wrongCount + '</strong> 次</span>' +
          '<span>最近答错：' + esc(storage.formatDateTime(rec.lastWrongAt)) + '</span>' +
          '<span>上次作答：<strong>' + esc(lastAnswer) + '</strong>（' + lastResult + '）</span>' +
        '</div>' +
        '<div class="wb-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-wb-action="redo-wrong" data-qid="' + esc(q.id) + '">重做本题</button>' +
          masterBtn +
        '</div>' +
      '</article>';
    }
    var headTitle = '错题本 · 待攻克 ' + ids.length + ' 题' + (wrongModuleFilter !== 'all' ? '（' + moduleLabel(wrongModuleFilter) + '）' : '');
    var desc = '全部 5 大模块合计 ' + allIds.length + ' 题 · 待重做 ' + stats.pendingWrong + ' 题' +
      (stats.recoveredWrong ? ' · 已重做正确待移出 ' + stats.recoveredWrong + ' 题' : '') +
      '。支持按模块筛选，一键重刷当前筛选错题；标为已掌握后移出错题本。';
    return wbPanelHead(
      headTitle,
      desc,
      '<button type="button" class="btn btn-primary btn-sm" data-wb-action="redo-all-wrong">重刷当前筛选错题（' + ids.length + ' 题）</button>'
    ) + '<div class="wb-list">' + cards + '</div>';
  }

  function buildFavoritesPanel(ids, qMap) {
    if (!ids.length) {
      return emptyStateHtml('☆', '收藏夹还是空的', '刷题时点击题目右上角的“☆ 收藏”，即可把跨模块重点题集中到这里，方便考前二刷。', '<a class="btn btn-primary" href="#quiz">去刷题</a>');
    }
    var cards = '';
    for (var i = 0; i < ids.length; i++) {
      var q = qMap[ids[i]];
      if (!q) continue;
      cards += '<article class="wb-card card">' +
        '<div class="wb-card-head">' +
          '<div class="wb-card-meta">' +
            '<span class="q-number">' + esc(qShortId(q)) + '</span>' +
            '<span class="badge module-badge module-' + esc(q.moduleId || 'm3') + '">' + esc(moduleLabel(q.moduleId)) + '</span>' +
            '<span class="badge type-badge type-' + esc(q.type) + '">' + esc(typeLabel(q.type)) + '</span>' +
            '<span class="tag-chip"># ' + esc(q.tag) + '</span>' +
            '<span class="q-diff" title="难度 ' + esc(q.difficulty) + ' / 3">' + difficultyStars(q.difficulty) + '</span>' +
          '</div>' +
          '<span class="badge primary">★ 已收藏</span>' +
        '</div>' +
        '<p class="wb-stem">' + esc(q.stem) + '</p>' +
        '<div class="wb-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-wb-action="redo-fav" data-qid="' + esc(q.id) + '">重做本题</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-wb-action="unfavorite" data-qid="' + esc(q.id) + '">取消收藏</button>' +
        '</div>' +
      '</article>';
    }
    return wbPanelHead(
      '收藏夹 · 共 ' + ids.length + ' 题',
      '集中练习收藏的跨模块重点题；做错的题仍会自动进入错题本。',
      '<button type="button" class="btn btn-primary btn-sm" data-wb-action="practice-favorites">练习全部收藏题（' + ids.length + ' 题）</button>'
    ) + '<div class="wb-list">' + cards + '</div>';
  }

  function buildMasteredPanel(ids, qMap, state) {
    if (!ids.length) {
      return emptyStateHtml('★', '还没有已掌握的题目', '在错题本中把错题重做正确，或直接点击“标为已掌握并移出”，题目会归档到这里。',
        '<button type="button" class="btn btn-primary" data-wb-tab="wrong">去错题本看看</button>');
    }
    var cards = '';
    for (var i = 0; i < ids.length; i++) {
      var q = qMap[ids[i]];
      if (!q) continue;
      var ts = state.mastered[q.id];
      var ans = state.answers[q.id];
      cards += '<article class="wb-card card mastered-card">' +
        '<div class="wb-card-head">' +
          '<div class="wb-card-meta">' +
            '<span class="q-number">' + esc(qShortId(q)) + '</span>' +
            '<span class="badge module-badge module-' + esc(q.moduleId || 'm3') + '">' + esc(moduleLabel(q.moduleId)) + '</span>' +
            '<span class="badge type-badge type-' + esc(q.type) + '">' + esc(typeLabel(q.type)) + '</span>' +
            '<span class="tag-chip"># ' + esc(q.tag) + '</span>' +
            '<span class="q-diff" title="难度 ' + esc(q.difficulty) + ' / 3">' + difficultyStars(q.difficulty) + '</span>' +
          '</div>' +
          '<span class="badge success">已掌握 ✓</span>' +
        '</div>' +
        '<p class="wb-stem">' + esc(q.stem) + '</p>' +
        '<div class="wb-info-row">' +
          '<span>标记已掌握：' + esc(storage.formatDateTime(ts)) + '</span>' +
          '<span>累计答对 <strong>' + (ans ? ans.correctCount : 0) + '</strong> 次</span>' +
        '</div>' +
        '<div class="wb-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-wb-action="redo-mastered" data-qid="' + esc(q.id) + '">再做一次</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-wb-action="unmaster" data-qid="' + esc(q.id) + '">取消已掌握标记</button>' +
        '</div>' +
      '</article>';
    }
    return wbPanelHead(
      '已掌握 · 共 ' + ids.length + ' 题',
      '这些题已从错题本移出并标记为已掌握；建议考前再过一遍，保持手感。',
      ''
    ) + '<div class="wb-list">' + cards + '</div>';
  }

  function buildWrongHtml() {
    var stats = storage.getStats();
    var state = storage.getState();
    var qMap = getQuestionMap();
    var wrongIds = storage.getWrongQuestionIds();
    var favoriteIds = storage.getFavoriteIds();
    var masteredIds = storage.getMasteredIds();
    var tabs = [
      { key: 'wrong', label: '错题本', count: wrongIds.length },
      { key: 'favorites', label: '收藏夹', count: favoriteIds.length },
      { key: 'mastered', label: '已掌握', count: masteredIds.length }
    ];
    var tabsHtml = tabs.map(function (t) {
      var active = wrongTab === t.key;
      return '<button type="button" class="wb-tab' + (active ? ' is-active' : '') + '" role="tab" aria-selected="' + (active ? 'true' : 'false') + '" data-wb-tab="' + t.key + '">' +
        esc(t.label) + '<span class="wb-tab-count">' + t.count + '</span>' +
      '</button>';
    }).join('');
    var filterHtml = wrongTab === 'wrong' && wrongIds.length ? buildWrongModuleFilterHtml(wrongIds) : '';
    var panelHtml = wrongTab === 'favorites'
      ? buildFavoritesPanel(favoriteIds, qMap)
      : wrongTab === 'mastered'
        ? buildMasteredPanel(masteredIds, qMap, state)
        : buildWrongPanel(wrongIds, stats, qMap, state);

    return '<div class="wrong-shell" id="wrongRoot">' +
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow-row"><span class="eyebrow">学习闭环 · 跨模块错题本</span><span class="eyebrow pill-soft">答对 → 一键移出 → 已掌握</span></div>' +
          '<h1>错题本与收藏夹</h1>' +
          '<p class="page-sub">全部 5 大模块答错的题都会自动收录；支持按模块筛选错题、一键重刷当前筛选错题，重做正确或直接标为已掌握后移出错题本。收藏夹用于集中攻克跨模块重点题。</p>' +
        '</div>' +
      '</div>' +
      '<div class="wb-tabs" role="tablist" aria-label="错题本分类">' + tabsHtml + '</div>' +
      filterHtml +
      '<div class="wb-panel">' + panelHtml + '</div>' +
    '</div>';
  }

  function renderWrongView() {
    var root = doc.getElementById('viewRoot');
    if (!root) return;
    root.innerHTML = buildWrongHtml();
    bindWrongEvents();
    updateChrome();
  }

  function bindWrongEvents() {
    var root = doc.getElementById('wrongRoot');
    if (!root) return;
    root.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      var tabBtn = target.closest('[data-wb-tab]');
      if (tabBtn) {
        var tab = tabBtn.getAttribute('data-wb-tab');
        if (['wrong', 'favorites', 'mastered'].indexOf(tab) !== -1) {
          wrongTab = tab;
          renderWrongView();
          scrollTop();
        }
        return;
      }
      var modBtn = target.closest('[data-wb-module]');
      if (modBtn) {
        wrongModuleFilter = modBtn.getAttribute('data-wb-module') || 'all';
        renderWrongView();
        scrollTop();
        return;
      }
      var btn = target.closest('[data-wb-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-wb-action');
      var qid = btn.getAttribute('data-qid');
      var qe = AI_PREP.quizEngine;
      if (action === 'redo-wrong') {
        if (qe) {
          qe.startReview([qid], { origin: 'wrong', title: '单题重做' });
          navigateTo('quiz');
        }
      } else if (action === 'redo-fav') {
        if (qe) {
          qe.startReview([qid], { origin: 'favorite', title: '收藏夹练习' });
          navigateTo('quiz');
        }
      } else if (action === 'redo-mastered') {
        if (qe) {
          qe.startReview([qid], { origin: 'custom', title: '已掌握题重温' });
          navigateTo('quiz');
        }
      } else if (action === 'redo-all-wrong') {
        var ids = getFilteredWrongIds(storage.getWrongQuestionIds());
        if (qe && ids.length) {
          qe.startReview(ids, { origin: 'wrong', title: wrongModuleFilter === 'all' ? '错题本重刷' : moduleLabel(wrongModuleFilter) + '错题重刷' });
          navigateTo('quiz');
        }
      } else if (action === 'practice-favorites') {
        var fids = storage.getFavoriteIds();
        if (qe && fids.length) {
          qe.startReview(fids, { origin: 'favorite', title: '收藏夹专项练习' });
          navigateTo('quiz');
        }
      } else if (action === 'master') {
        storage.markMastered(qid);
        toast('已移出错题本并标为已掌握', 'success');
        renderWrongView();
      } else if (action === 'unfavorite') {
        storage.toggleFavorite(qid);
        toast('已取消收藏', 'info');
        renderWrongView();
      } else if (action === 'unmaster') {
        storage.unmarkMastered(qid);
        toast('已取消已掌握标记', 'info');
        renderWrongView();
      }
      try { btn.blur(); } catch (err) { /* ignore */ }
    });
  }

  function openWrongbookTab(tab) {
    if (['wrong', 'favorites', 'mastered'].indexOf(tab) === -1) return;
    wrongTab = tab;
    if (currentRoute === 'wrong') renderWrongView();
  }

  /* ==================== 知识图谱与弹窗 ==================== */

  function getNodeVisual(nodeId) {
    var visuals = AI_PREP.nodeVisuals || {};
    return visuals[nodeId] || null;
  }

  function getTotalQuestionsCount() {
    if (Array.isArray(AI_PREP.allQuestions) && AI_PREP.allQuestions.length) return AI_PREP.allQuestions.length;
    if (AI_PREP.registry && Array.isArray(AI_PREP.registry.allQuestions)) return AI_PREP.registry.allQuestions.length;
    return 300;
  }

  /* 考点 → 对应交互微实验（用于知识图谱弹窗一键跳转） */
  var NODE_LAB_MAP = {
    'map-qa-iou': { id: 'iou', title: 'IoU 拉框实验室' },
    'map-clean-outlier': { id: 'outlier', title: '异常值冲击实验室' },
    'map-clean-scale': { id: 'outlier', title: '异常值冲击实验室' },
    'map-qa-kappa': { id: 'kappa', title: 'Kappa 计算器' },
    'map-m5-roc-auc': { id: 'roc', title: 'ROC-AUC 阈值调参实验室' },
    'map-m4-faq-task': { id: 'chat', title: '智能客服与 Bad Case 模拟器' },
    'map-m4-intent-slot': { id: 'chat', title: '智能客服与 Bad Case 模拟器' },
    'map-m4-confidence': { id: 'chat', title: '智能客服与 Bad Case 模拟器' },
    'map-m4-handoff': { id: 'chat', title: '智能客服与 Bad Case 模拟器' },
    'map-m4-intent-rootcause': { id: 'chat', title: '智能客服与 Bad Case 模拟器' },
    'map-m1-redline': { id: 'law-sandbox', title: 'AI 法规与合规红线判定沙盒' },
    'map-m1-genai': { id: 'law-sandbox', title: 'AI 法规与合规红线判定沙盒' },
    'map-m1-pipl': { id: 'law-sandbox', title: 'AI 法规与合规红线判定沙盒' },
    'map-m1-csl': { id: 'law-sandbox', title: 'AI 法规与合规红线判定沙盒' },
    'map-m1-dsl': { id: 'law-sandbox', title: 'AI 法规与合规红线判定沙盒' },
    'map-m2-svm-core': { id: 'svm-kernel', title: 'SVM 最大间隔与核函数' },
    'map-m2-svm-kernel': { id: 'svm-kernel', title: 'SVM 最大间隔与核函数' },
    'map-m2-nn': { id: 'nn-activation', title: '神经网络前向传播与激活函数' },
    'map-m2-ensemble': { id: 'tree-ensemble', title: '决策树剪枝 & Bagging vs Boosting' },
    'map-m2-classic': { id: 'tree-ensemble', title: '决策树剪枝 & Bagging vs Boosting' },
    'map-m2-cnn': { id: 'cnn-transformer', title: 'CNN 卷积滑窗 & Transformer 自注意力' },
    'map-m2-seq': { id: 'cnn-transformer', title: 'CNN 卷积滑窗 & Transformer 自注意力' },
    'map-m2-llm': { id: 'rag-temp', title: 'RAG 防幻觉 & Temperature 采样实验室' },
    'map-clean-smote': { id: 'smote-leak', title: 'SMOTE 少数类插值 & 数据泄露对比实验室' },
    'map-label-box': { id: 'multimodal-label', title: '多模态标注实训台' },
    'map-label-seg': { id: 'multimodal-label', title: '多模态标注实训台' },
    'map-label-nlp': { id: 'multimodal-label', title: '多模态标注实训台' },
    'map-label-asr': { id: 'multimodal-label', title: '多模态标注实训台' },
    'map-m5-over-under': { id: 'overfit-kfold', title: '过拟合 / 欠拟合 & K 折交叉验证' },
    'map-m5-anti-overfit': { id: 'overfit-kfold', title: '过拟合 / 欠拟合 & K 折交叉验证' },
    'map-m5-kfold': { id: 'overfit-kfold', title: '过拟合 / 欠拟合 & K 折交叉验证' },
    'map-m5-drift': { id: 'drift-reg', title: '数据漂移 & 回归误差计算器' },
    'map-m5-regression-metrics': { id: 'drift-reg', title: '数据漂移 & 回归误差计算器' }
  };

  function getLabForNode(nodeId) {
    return NODE_LAB_MAP[nodeId] || null;
  }

  function getMapModules() {
    var banks = getBanks();
    var out = [];
    for (var i = 0; i < banks.length; i++) {
      var bank = banks[i];
      var map = bank.map || { title: bank.title + '知识图谱', subtitle: '', branches: [] };
      var branches = map.branches || [];
      var nodeCount = 0;
      var quizSet = {};
      for (var b = 0; b < branches.length; b++) {
        var nodes = branches[b].nodes || [];
        nodeCount += nodes.length;
        for (var n = 0; n < nodes.length; n++) {
          var qids = nodes[n].quizIds || [];
          for (var q = 0; q < qids.length; q++) quizSet[qids[q]] = true;
        }
      }
      out.push({
        moduleId: bank.id,
        shortTitle: bank.shortTitle,
        title: bank.title,
        map: map,
        branches: branches,
        nodeCount: nodeCount,
        linkedCount: Object.keys(quizSet).length
      });
    }
    return out;
  }

  function getMapModule(moduleId) {
    var mods = getMapModules();
    for (var i = 0; i < mods.length; i++) {
      if (mods[i].moduleId === moduleId) return mods[i];
    }
    return mods[0] || null;
  }

  function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightText(text, keyword) {
    var safe = esc(text);
    if (!keyword) return safe;
    try {
      var re = new RegExp('(' + escapeRegex(keyword) + ')', 'gi');
      return safe.replace(re, '<mark class="map-hit">$1</mark>');
    } catch (e) {
      return safe;
    }
  }

  function searchMapNodes(keyword) {
    var kw = String(keyword || '').trim().toLowerCase();
    if (!kw) return [];
    var mods = getMapModules();
    var results = [];
    for (var m = 0; m < mods.length; m++) {
      var mod = mods[m];
      for (var b = 0; b < mod.branches.length; b++) {
        var branch = mod.branches[b];
        var nodes = branch.nodes || [];
        for (var n = 0; n < nodes.length; n++) {
          var node = nodes[n];
          var vis = getNodeVisual(node.id);
          var haystack = [
            node.title, node.preview, node.analogy,
            (node.points || []).join(' '),
            vis ? vis.caption : '',
            branch.title, branch.tagline, mod.shortTitle, mod.title
          ].join(' ').toLowerCase();
          if (haystack.indexOf(kw) !== -1) {
            results.push({ module: mod, branch: branch, node: node });
          }
        }
      }
    }
    return results;
  }

  function buildMapBodyHtml() {
    var mods = getMapModules();
    var keyword = String(mapState.search || '').trim();
    if (keyword) {
      var results = searchMapNodes(keyword);
      if (!results.length) {
        return '<div class="empty-state card"><div class="empty-state-icon">⌕</div><h3>没有找到匹配“' + esc(keyword) + '”的考点</h3>' +
          '<p>试试更短的关键词，例如：SVM、漂移、Kappa、缺失值、脱敏、过拟合、ROC、数据泄露、Bad Case。</p></div>';
      }
      var cards = '';
      for (var r = 0; r < results.length; r++) {
        var item = results[r];
        var itemVis = getNodeVisual(item.node.id);
        cards += '<button type="button" class="map-node map-search-result has-visual" data-map-node="' + esc(item.node.id) + '" data-map-module="' + esc(item.module.moduleId) + '" data-map-branch="' + esc(item.branch.id) + '">' +
          '<span class="map-node-head">' +
            '<span class="node-dot" aria-hidden="true"></span>' +
            '<span class="node-main">' +
              '<span class="map-result-meta">' +
                '<span class="badge module-badge module-' + esc(item.module.moduleId) + '">' + esc(moduleLabel(item.module.moduleId)) + ' · ' + esc(item.module.shortTitle) + '</span>' +
                '<span class="map-result-branch">' + esc(item.branch.title) + '</span>' +
              '</span>' +
              '<strong>' + highlightText(item.node.title, keyword) + '</strong>' +
              '<small>' + highlightText(item.node.preview, keyword) + '</small>' +
            '</span>' +
            '<span class="node-side"><span class="node-quiz-count">关联 ' + (item.node.quizIds || []).length + ' 题</span><span class="node-arrow" aria-hidden="true">›</span></span>' +
          '</span>' +
          (itemVis ? '<span class="node-visual-thumb" aria-hidden="true">' + itemVis.svg + '</span>' : '') +
        '</button>';
      }
      return '<div class="map-search-summary">跨 5 大模块搜索“<strong>' + esc(keyword) + '</strong>”：找到 <strong>' + results.length + '</strong> 个考点</div>' +
        '<div class="map-search-list">' + cards + '</div>';
    }

    var mod = getMapModule(mapState.moduleId) || mods[0];
    if (!mod) return '<div class="empty-mini">图谱数据尚未加载。</div>';
    var branchCards = mod.branches.map(function (branch) {
      var nodesHtml = (branch.nodes || []).map(function (node) {
        var nodeVis = getNodeVisual(node.id);
        return '<button type="button" class="map-node' + (nodeVis ? ' has-visual' : '') + '" data-map-node="' + esc(node.id) + '" data-map-module="' + esc(mod.moduleId) + '" data-map-branch="' + esc(branch.id) + '">' +
          '<span class="map-node-head">' +
            '<span class="node-dot" aria-hidden="true"></span>' +
            '<span class="node-main"><strong>' + esc(node.title) + '</strong><small>' + esc(node.preview) + '</small></span>' +
            '<span class="node-side"><span class="node-quiz-count">关联 ' + (node.quizIds || []).length + ' 题</span><span class="node-arrow" aria-hidden="true">›</span></span>' +
          '</span>' +
          (nodeVis ? '<span class="node-visual-thumb" aria-hidden="true">' + nodeVis.svg + '</span>' : '') +
        '</button>';
      }).join('');
      return '<section class="map-branch card branch-' + esc(branch.color) + '">' +
        '<div class="branch-head">' +
          '<span class="branch-badge">' + esc(branch.badge) + '</span>' +
          '<div class="branch-title"><h2>' + esc(branch.title) + '</h2><p>' + esc(branch.tagline) + '</p></div>' +
          '<span class="branch-count">' + (branch.nodes || []).length + ' 个考点</span>' +
        '</div>' +
        '<div class="branch-tree">' + nodesHtml + '</div>' +
      '</section>';
    }).join('');
    return '<div class="map-active-meta">' +
      '<div><span class="badge module-badge module-' + esc(mod.moduleId) + '">' + esc(moduleLabel(mod.moduleId)) + '</span>' +
      '<strong>' + esc(mod.map.title || '') + '</strong>' +
      '<span class="muted-small">' + mod.branches.length + ' 大主干 · ' + mod.nodeCount + ' 个核心考点 · 关联 ' + mod.linkedCount + ' 题</span></div>' +
      '<p class="map-active-sub">' + esc(mod.map.subtitle || '') + '</p>' +
    '</div>' +
    '<div class="map-grid">' + branchCards + '</div>';
  }

  function buildMapHtml() {
    var mods = getMapModules();
    var totalNodes = 0;
    var totalLinkedSet = {};
    var activeNodeCount = 0;
    var visualCovered = 0;
    var activeModuleId = mapState.moduleId;
    if (activeModuleId !== 'all' && !getMapModule(activeModuleId)) activeModuleId = mods.length ? mods[0].moduleId : 'm3';
    mapState.moduleId = activeModuleId || 'm3';
    for (var i = 0; i < mods.length; i++) {
      totalNodes += mods[i].nodeCount;
      if (mods[i].moduleId === mapState.moduleId) activeNodeCount = mods[i].nodeCount;
      for (var b = 0; b < mods[i].branches.length; b++) {
        var nodes = mods[i].branches[b].nodes || [];
        for (var n = 0; n < nodes.length; n++) {
          var qids = nodes[n].quizIds || [];
          for (var q = 0; q < qids.length; q++) totalLinkedSet[qids[q]] = true;
          if (getNodeVisual(nodes[n].id)) visualCovered += 1;
        }
      }
    }
    var tabHtml = '';
    for (var t = 0; t < mods.length; t++) {
      var mod = mods[t];
      var active = mod.moduleId === mapState.moduleId && !String(mapState.search || '').trim();
      tabHtml += '<button type="button" class="map-module-tab' + (active ? ' is-active' : '') + '" data-map-module-tab="' + esc(mod.moduleId) + '">' +
        '<span class="map-tab-label"><strong>' + esc(moduleLabel(mod.moduleId)) + '</strong><small>' + esc(mod.shortTitle) + '</small></span>' +
        '<span class="map-tab-count">' + mod.nodeCount + ' 考点</span>' +
      '</button>';
    }
    return '<div class="map-shell" id="mapRoot">' +
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow-row"><span class="eyebrow">5 大模块 · 图文知识图谱</span><span class="eyebrow pill-soft">' + totalNodes + ' 个考点 · 100% 高清图文并茂</span></div>' +
          '<h1>全模块图文知识图谱</h1>' +
          '<p class="page-sub">一张图秒懂一个考点：每个考点卡片自带高清 SVG 图解缩略预览，点击弹出高清大图 + 一句话看图要点、考点精要与软考/Java 程序员类比；顶部切换模块或在搜索框跨 5 大模块搜“SVM”“梯度消失”“漂移”秒出图文卡片，还能一键跳到对应刷题与互动微实验。</p>' +
        '</div>' +
      '</div>' +
      '<div class="map-summary-strip">' +
        '<div class="mini-stat"><span>覆盖模块</span><strong>' + mods.length + '<small> 大</small></strong></div>' +
        '<div class="mini-stat"><span>核心考点</span><strong>' + totalNodes + '<small> 个</small></strong></div>' +
        '<div class="mini-stat"><span>图文图解</span><strong>' + visualCovered + '<small> / ' + totalNodes + '</small></strong></div>' +
        '<div class="mini-stat"><span>关联题库</span><strong>' + Object.keys(totalLinkedSet).length + '<small> / ' + getTotalQuestionsCount() + ' 题</small></strong></div>' +
        '<div class="mini-stat"><span>当前模块</span><strong class="mini-stat-text">' + activeNodeCount + ' 个考点</strong></div>' +
      '</div>' +
      '<div class="card map-controls-card">' +
        '<div class="map-module-tabs" role="tablist" aria-label="知识图谱模块切换">' + tabHtml + '</div>' +
        '<div class="map-search-row">' +
          '<label class="sr-only" for="mapSearchInput">跨模块搜索考点</label>' +
          '<input type="search" id="mapSearchInput" class="map-search-input" placeholder="跨 5 大模块搜索考点：如 SVM、梯度消失、漂移、Kappa、缺失值、脱敏、ROC…" value="' + esc(mapState.search || '') + '" autocomplete="off">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-map-clear="1">清空</button>' +
        '</div>' +
      '</div>' +
      '<div id="mapBody">' + buildMapBodyHtml() + '</div>' +
      '<p class="map-footnote">点击任意图文卡片 → 弹窗顶部看高清大图与一句话看图要点，下方接考点精要、软考/Java 程序员类比、直达关联刷题与对应微实验按钮（跨 5 大模块通用）。</p>' +
    '</div>';
  }

  function rerenderMapBody() {
    var body = doc.getElementById('mapBody');
    if (!body) return;
    body.innerHTML = buildMapBodyHtml();
    var root = doc.getElementById('mapRoot');
    if (!root) return;
    var tabs = root.querySelectorAll('[data-map-module-tab]');
    var keyword = String(mapState.search || '').trim();
    for (var i = 0; i < tabs.length; i++) {
      var id = tabs[i].getAttribute('data-map-module-tab');
      if (id === mapState.moduleId && !keyword) tabs[i].classList.add('is-active');
      else tabs[i].classList.remove('is-active');
    }
  }

  function bindMapEvents() {
    var root = doc.getElementById('mapRoot');
    if (!root) return;
    var input = root.querySelector('#mapSearchInput');
    if (input) {
      input.addEventListener('input', function () {
        mapState.search = input.value || '';
        rerenderMapBody();
      });
    }
    root.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      var tabBtn = target.closest('[data-map-module-tab]');
      if (tabBtn) {
        var mid = tabBtn.getAttribute('data-map-module-tab');
        if (mid) {
          mapState.moduleId = mid;
          mapState.search = '';
          var inp = root.querySelector('#mapSearchInput');
          if (inp) inp.value = '';
          rerenderMapBody();
          scrollTop();
        }
        return;
      }
      var clearBtn = target.closest('[data-map-clear]');
      if (clearBtn) {
        mapState.search = '';
        var inp2 = root.querySelector('#mapSearchInput');
        if (inp2) inp2.value = '';
        rerenderMapBody();
        return;
      }
      var nodeBtn = target.closest('[data-map-node]');
      if (!nodeBtn) return;
      openMapModal(nodeBtn.getAttribute('data-map-module'), nodeBtn.getAttribute('data-map-branch'), nodeBtn.getAttribute('data-map-node'), nodeBtn);
    });
  }

  function getMapBranchesForModule(moduleId) {
    var mod = getMapModule(moduleId);
    return mod ? mod.branches : [];
  }

  function findMapNode(moduleId, branchId, nodeId) {
    var mods = getMapModules();
    for (var m = 0; m < mods.length; m++) {
      if (moduleId && mods[m].moduleId !== moduleId) continue;
      var mod = mods[m];
      for (var i = 0; i < mod.branches.length; i++) {
        if (branchId && mod.branches[i].id !== branchId) continue;
        var nodes = mod.branches[i].nodes || [];
        for (var j = 0; j < nodes.length; j++) {
          if (nodes[j].id === nodeId) {
            return { module: mod, branch: mod.branches[i], node: nodes[j] };
          }
        }
      }
    }
    return null;
  }

  function closeMapModal() {
    var modal = doc.getElementById('mapModal');
    if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
    if (!doc.getElementById('syncModal')) doc.body.classList.remove('modal-open');
    var last = mapModalState.lastFocused;
    mapModalState.lastFocused = null;
    if (last && last.focus && doc.body.contains(last)) {
      try { last.focus(); } catch (e) { /* ignore */ }
    }
  }

  function openMapModal(moduleId, branchId, nodeId, trigger) {
    var found = findMapNode(moduleId, branchId, nodeId) || findMapNode(null, null, nodeId);
    if (!found) return;
    closeMapModal();
    var mod = found.module;
    var branch = found.branch;
    var node = found.node;
    var qMap = getQuestionMap();
    var linksHtml = (node.quizIds || []).map(function (qid) {
      var q = qMap[qid];
      var tag = q ? q.tag : qid;
      var meta = q ? moduleLabel(q.moduleId) + ' · ' + typeLabel(q.type) + ' · 难度 ' + difficultyStars(q.difficulty) : '';
      return '<button type="button" class="map-quiz-btn" data-map-quiz="' + esc(qid) + '">' +
        '<span class="map-quiz-id">' + esc(q ? qShortId(q) : qid) + '</span>' +
        '<span class="map-quiz-text"><strong>' + esc(tag) + '</strong><small>' + esc(meta) + '</small></span>' +
        '<span class="map-quiz-go">去做题 →</span>' +
      '</button>';
    }).join('');
    var pointsHtml = (node.points || []).map(function (p) {
      return '<li>' + esc(p) + '</li>';
    }).join('');
    var nodeVisual = getNodeVisual(node.id);
    var visualHtml = nodeVisual
      ? '<div class="modal-visual-wrap">' +
          '<div class="modal-visual-canvas" aria-label="考点高清图解">' + nodeVisual.svg + '</div>' +
          (nodeVisual.caption ? '<p class="modal-visual-caption"><span class="caption-tag">看图要点</span>' + esc(nodeVisual.caption) + '</p>' : '') +
        '</div>'
      : '';
    var labInfo = getLabForNode(node.id);
    var labBtnHtml = labInfo
      ? '<button type="button" class="btn btn-primary btn-sm map-lab-btn" data-map-lab="' + esc(labInfo.id) + '">🧪 去动手做对应微实验：' + esc(labInfo.title) + ' →</button>'
      : '';

    var wrap = doc.createElement('div');
    wrap.id = 'mapModal';
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = '<div class="modal-card map-modal" role="dialog" aria-modal="true" aria-labelledby="mapModalTitle">' +
      '<div class="modal-head">' +
        '<div class="modal-title-group">' +
          '<span class="branch-badge branch-' + esc(branch.color) + '">' + esc(branch.badge) + '</span>' +
          '<div><span class="modal-eyebrow"><span class="badge module-badge module-' + esc(mod.moduleId) + '">' + esc(moduleLabel(mod.moduleId)) + '</span> ' + esc(branch.title) + '</span><h3 id="mapModalTitle">' + esc(node.title) + '</h3></div>' +
        '</div>' +
        '<button type="button" class="modal-close" data-map-close aria-label="关闭弹窗">×</button>' +
      '</div>' +
      '<div class="modal-body">' +
        visualHtml +
        '<p class="modal-preview">' + esc(node.preview) + '</p>' +
        '<div class="modal-section"><h4>考点精要</h4><ul class="modal-points">' + pointsHtml + '</ul></div>' +
        '<div class="modal-section analogy-box"><h4>软考 / Java 程序员视角类比</h4><p>' + esc(node.analogy) + '</p></div>' +
        '<div class="modal-section"><h4>直达关联刷题（点击直接去对应模块做题）</h4><div class="modal-quiz-links">' + linksHtml + '</div>' +
          (labBtnHtml ? '<div class="map-lab-row">' + labBtnHtml + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-secondary btn-sm" data-map-close>关闭</button></div>' +
    '</div>';
    doc.body.appendChild(wrap);
    doc.body.classList.add('modal-open');
    mapModalState.lastFocused = trigger || doc.activeElement;

    wrap.addEventListener('click', function (e) {
      var t = e.target;
      if (t === wrap) {
        closeMapModal();
        return;
      }
      if (!t || !t.closest) return;
      if (t.closest('[data-map-close]')) {
        closeMapModal();
        return;
      }
      var labBtn = t.closest('[data-map-lab]');
      if (labBtn) {
        var labId = labBtn.getAttribute('data-map-lab');
        closeMapModal();
        try {
          global.location.hash = '#labs?id=' + encodeURIComponent(labId || '');
        } catch (e3) { /* ignore */ }
        return;
      }
      var qBtn = t.closest('[data-map-quiz]');
      if (qBtn) {
        var qid = qBtn.getAttribute('data-map-quiz');
        var ok = AI_PREP.quizEngine && AI_PREP.quizEngine.openQuestion(qid);
        if (!ok) return;
        closeMapModal();
        if (currentRoute !== 'quiz') navigateTo('quiz');
        else scrollTop();
      }
    });
    var closeBtn = wrap.querySelector('.modal-close');
    if (closeBtn) {
      try { closeBtn.focus(); } catch (e2) { /* ignore */ }
    }
  }

  /* ==================== 报考备忘 ==================== */

  function buildMobileGuideHtml() {
    var g = profile.mobileGuide;
    if (!g || !g.steps || !g.steps.length) return '';
    var stepsHtml = g.steps.map(function (s) {
      return '<div class="guide-step">' +
        '<span class="guide-num">' + esc(s.num) + '</span>' +
        '<div class="guide-step-body"><strong>' + esc(s.title) + '</strong><p>' + esc(s.detail) + '</p></div>' +
      '</div>';
    }).join('');
    var tipsHtml = (g.tips || []).map(function (tip) {
      return '<li>' + esc(tip) + '</li>';
    }).join('');
    return '<section class="card mobile-guide-card">' +
      '<div class="card-head-row"><h3>' + esc(g.title || '手机在家刷题指南') + '</h3><span class="badge success">同 Wi-Fi 直连 / 外出静态托管</span></div>' +
      '<p class="lab-desc">' + esc(g.subtitle || '') + '</p>' +
      '<div class="guide-steps">' + stepsHtml + '</div>' +
      (tipsHtml ? '<ul class="guide-tips">' + tipsHtml + '</ul>' : '') +
      '<div class="btn-row">' +
        '<button type="button" class="btn btn-primary btn-sm" data-sync-action="copy">复制同步码</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-sync-action="paste">粘贴同步码恢复</button>' +
        '<a class="btn btn-ghost btn-sm" href="#dashboard">去总览看板数据同步区</a>' +
      '</div>' +
      '<p class="muted-small">同步码是单行文本（<code>AIP1:</code> 开头），可直接发到微信“文件传输助手”；在手机打开本页粘贴即可恢复错题本、已刷记录、收藏、模考历史与实操勾选 / 默写进度。</p>' +
    '</section>';
  }

  function buildProfileHtml() {
    var exam = profile.exam || {};
    var cd = profile.chengdu || {};
    var c = storage.getCountdown();
    var countdownText = c.days > 0 ? '距目标日还有 ' + c.days + ' 天' : (c.days === 0 ? '就是今天' : '已过 ' + Math.abs(c.days) + ' 天');
    var agencies = cd.agencies || [];
    var agenciesHtml = agencies.map(function (a, idx) {
      var phoneDigits = String(a.phone || '').replace(/[^0-9+]/g, '');
      return '<article class="agency-card card">' +
        '<div class="agency-top"><span class="agency-num">' + (idx + 1 < 10 ? '0' + (idx + 1) : (idx + 1)) + '</span><span class="badge primary">' + esc(a.area) + '</span></div>' +
        '<h3>' + esc(a.name) + '</h3>' +
        '<dl class="agency-info">' +
          '<div><dt>地址</dt><dd>' + esc(a.address) + '</dd></div>' +
          '<div><dt>备案号</dt><dd>' + (a.code ? '<code>' + esc(a.code) + '</code>' : '<span class="muted-small">以官方最新公示为准</span>') + '</dd></div>' +
          '<div><dt>联系</dt><dd>' + (a.contact ? esc(a.contact) + ' · ' : '') + '<a href="tel:' + esc(phoneDigits) + '">' + esc(a.phone) + '</a></dd></div>' +
        '</dl>' +
      '</article>';
    }).join('');
    var excludedHtml = (cd.excluded || []).map(function (item) {
      return '<li><strong>' + esc(item.name) + '</strong>：' + esc(item.reason) + '</li>';
    }).join('');
    var costHtml = ((cd.cost && cd.cost.items) || []).map(function (item) {
      return '<div class="price-card tone-' + esc(item.tone) + '">' +
        '<span class="price-label">' + esc(item.label) + '</span>' +
        '<strong>' + esc(item.range) + '</strong>' +
        '<p>' + esc(item.note) + '</p>' +
      '</div>';
    }).join('');
    var subsidyAmounts = ((cd.subsidy && cd.subsidy.amounts) || []).map(function (a) {
      return '<span class="subsidy-amount"><small>' + esc(a.label) + '</small><strong>' + esc(a.value) + '</strong></span>';
    }).join('');
    var checklistHtml = (cd.checklist || []).map(function (item) {
      return '<li>' + esc(item) + '</li>';
    }).join('');
    var theory = exam.theory || {};
    var practical = exam.practical || {};

    return '<div class="profile-shell">' +
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow-row"><span class="eyebrow">报考备忘 · 成都考区</span><span class="eyebrow pill-soft">信息以官方最新公示为准</span></div>' +
          '<h1>报考、机构与补贴备忘</h1>' +
          '<p class="page-sub">整理成都考区三级续存备案机构、费用避坑、失业保险技能提升补贴与个税专项附加扣除要点；同时附上手机在家刷题与跨设备同步指南。</p>' +
        '</div>' +
      '</div>' +
      buildMobileGuideHtml() +
      '<section class="card dossier-card">' +
        '<div class="card-head-row"><h3>考试档案</h3><span class="badge primary">' + esc(exam.level) + '</span></div>' +
        '<div class="dossier-grid">' +
          '<div class="dossier-item"><span>职业名称</span><strong>' + esc(exam.name) + '</strong></div>' +
          '<div class="dossier-item"><span>职业编码</span><strong>' + esc(exam.code) + '</strong></div>' +
          '<div class="dossier-item"><span>认定 / 查询</span><strong>' + esc(exam.authority) + ' · <a href="' + esc(exam.officialUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(exam.officialSite) + ' ↗</a></strong><small>官网查询需联网</small></div>' +
          '<div class="dossier-item"><span>目标考试日</span><strong>' + esc(c.examDate) + '（' + esc(countdownText) + '）</strong><small><a href="#dashboard">去总览看板修改日期</a></small></div>' +
        '</div>' +
        '<div class="exam-parts-grid">' +
          '<div class="exam-part"><div class="exam-part-head"><span class="badge primary">' + esc(theory.title) + '</span><strong>' + esc(theory.pass) + '</strong></div><p>题型：' + esc(theory.format) + '</p><small>' + esc(theory.note) + '</small></div>' +
          '<div class="exam-part"><div class="exam-part-head"><span class="badge warning">' + esc(practical.title) + '</span><strong>' + esc(practical.duration) + ' · ' + esc(practical.pass) + '</strong></div><p>上机完成 SQL / pandas / sklearn 等任务</p><small>' + esc(practical.note) + '</small></div>' +
        '</div>' +
        '<p class="muted-small">预计考试窗口：' + esc(exam.examWindow) + '。</p>' +
      '</section>' +
      '<section class="profile-section">' +
        '<div class="section-head"><div><h2>成都 5 家三级续存备案机构</h2><p>以下为当前整理的 5 家机构信息；备案状态与开考计划请以官方最新公示及电话核实为准。</p></div><span class="badge neutral">5 家</span></div>' +
        '<div class="agency-grid">' + agenciesHtml + '</div>' +
        '<div class="excluded-box"><strong>已排除 / 不适用（避坑）</strong><ul>' + excludedHtml + '</ul></div>' +
        '<p class="muted-small profile-note">' + esc(cd.updatedNote) + '</p>' +
      '</section>' +
      '<section class="profile-section">' +
        '<div class="section-head"><div><h2>' + esc(cd.cost && cd.cost.title) + '</h2><p>纯鉴定费 vs 合理助学打包 vs 溢价坑，先看价格区间再谈报名。</p></div></div>' +
        '<div class="price-grid">' + costHtml + '</div>' +
        '<div class="tip-banner"><strong>避坑提示</strong><span>' + esc(cd.cost && cd.cost.tip) + '</span></div>' +
      '</section>' +
      '<section class="profile-section">' +
        '<div class="section-head"><div><h2>补贴与个税</h2><p>企业在职职工关注失业保险技能提升补贴；取得证书当年关注个税专项附加扣除。</p></div></div>' +
        '<div class="benefit-grid">' +
          '<article class="card benefit-card">' +
            '<div class="card-head-row"><h3>' + esc(cd.subsidy && cd.subsidy.title) + '</h3><span class="badge success">可申领补贴</span></div>' +
            '<div class="subsidy-amounts">' + subsidyAmounts + '</div>' +
            '<dl class="agency-info">' +
              '<div><dt>申领条件</dt><dd>' + esc(cd.subsidy && cd.subsidy.eligibility) + '</dd></div>' +
              '<div><dt>申领渠道</dt><dd>' + esc(cd.subsidy && cd.subsidy.channel) + '</dd></div>' +
            '</dl>' +
            '<div class="warn-note">' + esc(cd.subsidy && cd.subsidy.note) + '</div>' +
          '</article>' +
          '<article class="card benefit-card">' +
            '<div class="card-head-row"><h3>' + esc(cd.tax && cd.tax.title) + '</h3><span class="badge primary">继续教育</span></div>' +
            '<div class="tax-value">' + esc(cd.tax && cd.tax.value) + '</div>' +
            '<p>' + esc(cd.tax && cd.tax.note) + '</p>' +
          '</article>' +
        '</div>' +
      '</section>' +
      '<section class="card checklist-card">' +
        '<div class="card-head-row"><h3>报名前核对清单</h3><span class="badge neutral">建议逐项核对</span></div>' +
        '<ul class="checklist">' + checklistHtml + '</ul>' +
      '</section>' +
    '</div>';
  }

  /* ==================== 路由 ==================== */

  function parseRoute() {
    var raw = String(global.location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return ROUTES.indexOf(raw) !== -1 ? raw : 'dashboard';
  }

  function setPageTitle(route) {
    var name = ROUTE_TITLES[route] || '总览看板';
    doc.title = name + ' · AI 训练师三级备考工作台';
  }

  function renderRoute() {
    if (!doc) return;
    var route = parseRoute();
    currentRoute = route;
    closeMapModal();
    stopCountdownTimer();
    if (route !== 'quiz' && AI_PREP.quizEngine) AI_PREP.quizEngine.onLeave();
    if (route !== 'labs' && AI_PREP.labs) AI_PREP.labs.onLeave();
    if (route !== 'practical' && AI_PREP.practical) AI_PREP.practical.onLeave();

    var query = readHashQuery();
    if (route === 'map' && query.module && ['m1', 'm2', 'm3', 'm4', 'm5'].indexOf(query.module) !== -1) {
      mapState.moduleId = query.module;
      mapState.search = '';
    }

    var root = doc.getElementById('viewRoot');
    if (!root) return;
    updateNav(route);

    if (route === 'quiz' && AI_PREP.quizEngine) {
      AI_PREP.quizEngine.render(root);
    } else if (route === 'practical' && AI_PREP.practical) {
      AI_PREP.practical.render(root);
    } else if (route === 'wrong') {
      root.innerHTML = buildWrongHtml();
      bindWrongEvents();
    } else if (route === 'labs' && AI_PREP.labs) {
      AI_PREP.labs.render(root);
    } else if (route === 'map') {
      root.innerHTML = buildMapHtml();
      bindMapEvents();
      if (query.node) {
        var nodeFound = findMapNode(query.module || null, null, query.node);
        if (nodeFound) {
          openMapModal(nodeFound.module.moduleId, nodeFound.branch.id, nodeFound.node.id, null);
        }
      }
    } else if (route === 'profile') {
      root.innerHTML = buildProfileHtml();
    } else {
      root.innerHTML = buildDashboardHtml();
      bindDashboardEvents();
      startCountdownTimer();
    }

    updateChrome();
    setPageTitle(route);
    scrollTop();
  }

  /* ==================== 初始化 ==================== */

  function init() {
    var st = storage.load();
    applyTheme(st.theme);

    var themeBtn = doc.getElementById('themeToggle');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

    var skipBtn = doc.getElementById('skipLink');
    if (skipBtn) {
      skipBtn.addEventListener('click', function () {
        var root = doc.getElementById('viewRoot');
        if (root) {
          root.setAttribute('tabindex', '-1');
          try { root.focus(); } catch (e) { /* ignore */ }
        }
      });
    }

    doc.addEventListener('ai-prep:state-changed', updateChrome);
    doc.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (doc.getElementById('mapModal')) closeMapModal();
      if (doc.getElementById('syncModal')) closeSyncModal();
    });
    doc.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      var syncBtn = target.closest('[data-sync-action]');
      if (!syncBtn) return;
      handleSyncAction(syncBtn.getAttribute('data-sync-action'));
    });
    global.addEventListener('hashchange', function () {
      renderRoute();
    });
    renderRoute();
  }

  AI_PREP.app = {
    toast: toast,
    applyTheme: applyTheme,
    renderRoute: renderRoute,
    openWrongbookTab: openWrongbookTab,
    copySyncCode: copySyncCode,
    openSyncPasteModal: openSyncPasteModal
  };

  if (doc) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(window);
