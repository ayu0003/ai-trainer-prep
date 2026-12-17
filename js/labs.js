/*
 * 15 大互动实验室统一目录（原有 5 个 + labs-m12.js 的 extraLabsA 5 个 + labs-m345.js 的 extraLabsB 5 个）
 * 原有 5 个：
 *   1) IoU 2D 拉框拖拽实验室（Canvas）
 *   2) Min-Max vs Z-Score 异常值冲击实验室（SVG 曲线 + 动态归一化对比）
 *   3) 标注质检 & Cohen's Kappa 计算器（2×2 矩阵 + 色带区间）
 *   4) 混淆矩阵 & ROC-AUC 阈值调参实验室（原生 Canvas ROC 曲线）
 *   5) 智能客服多轮对话 & Bad Case 归因模拟器（含分诊小练）
 * 新增 10 个：law-sandbox / svm-kernel / nn-activation / tree-ensemble / cnn-transformer /
 *            rag-temp / smote-leak / multimodal-label / overfit-kfold / drift-reg
 * 页面支持按模块筛选（按各实验 moduleId 动态统计）+ 胶囊目录切换（切换前自动 cleanup）+ #labs?id=xxx 直达
 * 挂载在 window.AI_PREP.labs
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};
  var doc = global.document;
  var rootEl = null;

  var IOU_W = 480;
  var IOU_H = 340;
  var IOU_MIN_SIZE = 30;

  var IOU_PRESETS = {
    exam: { x: 170, y: 80, w: 180, h: 180, label: '考题比例（IoU = 1/3）' },
    high: { x: 95, y: 90, w: 180, h: 180, label: '高 IoU（≥ 0.75）' },
    half: { x: 140, y: 80, w: 180, h: 180, label: '临界 0.5' },
    low: { x: 250, y: 240, w: 150, h: 80, label: '低重叠' }
  };

  var KAPPA_PRESETS = {
    agree: { a: 74, b: 6, c: 6, d: 74, label: '高度一致' },
    imbalanced: { a: 0, b: 1, c: 1, d: 98, label: '类别极度不平衡' },
    random: { a: 25, b: 25, c: 25, d: 25, label: '完全随机' }
  };

  var labsState = {
    activeTab: 'iou',
    iou: {
      real: { x: 80, y: 80, w: 180, h: 180 },
      pred: { x: 170, y: 80, w: 180, h: 180 },
      preset: 'exam'
    },
    outlier: { value: 500 },
    kappa: { a: 74, b: 6, c: 6, d: 74, preset: 'agree' },
    roc: { threshold: 0.5 },
    chat: { scenario: 'flight', threshold: 0.6, badcase: {} }
  };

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

  function formatSigned(v, digits) {
    var n = Number(v) || 0;
    return (n >= 0 ? '+' : '') + n.toFixed(digits);
  }

  function setBadge(el, text, tone) {
    if (!el) return;
    el.textContent = text;
    el.className = 'badge ' + (tone || 'neutral');
  }

  function setTextById(sel, text) {
    if (!rootEl) return;
    var el = rootEl.querySelector(sel);
    if (el) el.textContent = text;
  }

  /* ==================== 实验 1：IoU 画布 ==================== */

  function computeIoU(real, pred) {
    var rx2 = real.x + real.w;
    var ry2 = real.y + real.h;
    var px2 = pred.x + pred.w;
    var py2 = pred.y + pred.h;
    var ix1 = Math.max(real.x, pred.x);
    var iy1 = Math.max(real.y, pred.y);
    var ix2 = Math.min(rx2, px2);
    var iy2 = Math.min(ry2, py2);
    var iw = Math.max(0, ix2 - ix1);
    var ih = Math.max(0, iy2 - iy1);
    var inter = iw * ih;
    var areaR = real.w * real.h;
    var areaP = pred.w * pred.h;
    var union = areaR + areaP - inter;
    var iou = union > 0 ? inter / union : 0;
    return {
      inter: inter,
      areaR: areaR,
      areaP: areaP,
      union: union,
      iou: iou,
      iw: iw,
      ih: ih
    };
  }

  function clampIouPred() {
    var p = labsState.iou.pred;
    p.w = Math.round(clamp(Number(p.w) || IOU_MIN_SIZE, IOU_MIN_SIZE, IOU_W));
    p.h = Math.round(clamp(Number(p.h) || IOU_MIN_SIZE, IOU_MIN_SIZE, IOU_H));
    p.x = Math.round(clamp(Number(p.x) || 0, 0, IOU_W - p.w));
    p.y = Math.round(clamp(Number(p.y) || 0, 0, IOU_H - p.h));
  }

  function drawTag(ctx, text, x, y, bg, color) {
    ctx.save();
    ctx.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
    var w = ctx.measureText(text).width + 16;
    var h = 22;
    var tx = clamp(x, 4, IOU_W - w - 4);
    var ty = clamp(y, 4, IOU_H - h - 4);
    ctx.fillStyle = bg;
    ctx.fillRect(tx, ty, w, h);
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, tx + 8, ty + h / 2 + 0.5);
    ctx.restore();
  }

  function drawIoU() {
    if (!rootEl) return;
    var canvas = rootEl.querySelector('#iouCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var real = labsState.iou.real;
    var pred = labsState.iou.pred;
    var m = computeIoU(real, pred);

    ctx.clearRect(0, 0, IOU_W, IOU_H);

    /* 网格纸背景 */
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, IOU_W, IOU_H);
    ctx.strokeStyle = '#e8edf5';
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= IOU_W; gx += 20) {
      ctx.beginPath();
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, IOU_H);
      ctx.stroke();
    }
    for (var gy = 0; gy <= IOU_H; gy += 20) {
      ctx.beginPath();
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(IOU_W, gy + 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(1, 1, IOU_W - 2, IOU_H - 2);

    /* 交集高亮 */
    var ix1 = Math.max(real.x, pred.x);
    var iy1 = Math.max(real.y, pred.y);
    var ix2 = Math.min(real.x + real.w, pred.x + pred.w);
    var iy2 = Math.min(real.y + real.h, pred.y + pred.h);
    if (ix2 > ix1 && iy2 > iy1) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.36)';
      ctx.fillRect(ix1, iy1, ix2 - ix1, iy2 - iy1);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ix1 + 0.75, iy1 + 0.75, ix2 - ix1 - 1.5, iy2 - iy1 - 1.5);
    }

    /* 真实框（绿色，固定） */
    ctx.fillStyle = 'rgba(16, 185, 129, 0.13)';
    ctx.fillRect(real.x, real.y, real.w, real.h);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.strokeRect(real.x, real.y, real.w, real.h);

    /* 预测框（蓝色，可拖动） */
    ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
    ctx.fillRect(pred.x, pred.y, pred.w, pred.h);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 3;
    ctx.strokeRect(pred.x, pred.y, pred.w, pred.h);

    /* 右下角缩放手柄 */
    var hx = pred.x + pred.w;
    var hy = pred.y + pred.h;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hx - 7, hy - 7, 14, 14);
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.strokeRect(hx - 7, hy - 7, 14, 14);

    /* 标签 */
    drawTag(ctx, '真实框 GT（固定）', real.x, real.y >= 30 ? real.y - 27 : real.y + 5, 'rgba(16, 185, 129, 0.94)', '#ffffff');
    var predTagY = pred.y + pred.h + 28 <= IOU_H ? pred.y + pred.h + 5 : pred.y - 27;
    drawTag(ctx, '预测框 Pred（可拖拽）', pred.x, predTagY, 'rgba(59, 130, 246, 0.95)', '#ffffff');

    /* 画布内实时坐标提示 */
    ctx.save();
    ctx.font = '11px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.textBaseline = 'bottom';
    ctx.fillText('GT: (' + real.x + ',' + real.y + ') ' + real.w + '×' + real.h, 8, IOU_H - 8);
    ctx.textAlign = 'right';
    ctx.fillText('Pred: (' + pred.x + ',' + pred.y + ') ' + pred.w + '×' + pred.h, IOU_W - 8, IOU_H - 8);
    ctx.restore();

    if (!m) return;
  }

  function syncIouControls() {
    if (!rootEl) return;
    var p = labsState.iou.pred;
    var xEl = rootEl.querySelector('#iouX');
    var yEl = rootEl.querySelector('#iouY');
    var wEl = rootEl.querySelector('#iouW');
    var hEl = rootEl.querySelector('#iouH');
    if (!xEl || !yEl || !wEl || !hEl) return;
    xEl.max = String(IOU_W - p.w);
    yEl.max = String(IOU_H - p.h);
    wEl.max = String(IOU_W - p.x);
    hEl.max = String(IOU_H - p.y);
    xEl.value = String(p.x);
    yEl.value = String(p.y);
    wEl.value = String(p.w);
    hEl.value = String(p.h);
    var xOut = rootEl.querySelector('#iouXOut');
    var yOut = rootEl.querySelector('#iouYOut');
    var wOut = rootEl.querySelector('#iouWOut');
    var hOut = rootEl.querySelector('#iouHOut');
    if (xOut) xOut.textContent = String(p.x);
    if (yOut) yOut.textContent = String(p.y);
    if (wOut) wOut.textContent = String(p.w);
    if (hOut) hOut.textContent = String(p.h);
  }

  function updateIoUFromState() {
    if (!rootEl) return;
    var real = labsState.iou.real;
    var pred = labsState.iou.pred;
    var m = computeIoU(real, pred);
    setTextById('#iouRealArea', String(m.areaR));
    setTextById('#iouPredArea', String(m.areaP));
    setTextById('#iouInterArea', String(m.inter));
    setTextById('#iouUnionArea', String(m.union));
    setTextById('#iouValue', m.iou.toFixed(4));
    setTextById('#iouFormulaBox', 'IoU = 交集 / 并集 = ' + m.inter + ' / ' + m.union + ' = ' + m.iou.toFixed(4));
    var sub = m.inter > 0
      ? '交集 = 重叠宽 ' + m.iw + ' × 重叠高 ' + m.ih + ' = ' + m.inter + '；并集 = ' + m.areaR + ' + ' + m.areaP + ' − ' + m.inter + ' = ' + m.union
      : '两框无重叠，交集 = 0；并集 = ' + m.areaR + ' + ' + m.areaP + ' = ' + m.union;
    setTextById('#iouFormulaSub', sub);

    var b50 = rootEl.querySelector('#iouBadge50');
    var b75 = rootEl.querySelector('#iouBadge75');
    if (b50) {
      var hit50 = m.iou >= 0.5 - 1e-9;
      b50.textContent = 'IoU ≥ 0.5：' + (hit50 ? '命中 ✓' : '未命中 ✗');
      b50.className = 'threshold-badge ' + (hit50 ? 'is-hit' : 'is-miss');
    }
    if (b75) {
      var hit75 = m.iou >= 0.75 - 1e-9;
      b75.textContent = 'IoU ≥ 0.75：' + (hit75 ? '高精度命中 ✓' : '未命中 ✗');
      b75.className = 'threshold-badge ' + (hit75 ? 'is-hit' : 'is-miss');
    }
    drawIoU();
  }

  function applyIoUPreset(name) {
    var preset = IOU_PRESETS[name] || IOU_PRESETS.exam;
    labsState.iou.pred = { x: preset.x, y: preset.y, w: preset.w, h: preset.h };
    labsState.iou.preset = IOU_PRESETS[name] ? name : 'exam';
    clampIouPred();
    syncIouControls();
    updateIoUFromState();
  }

  function initIoU() {
    if (!rootEl) return;
    var canvas = rootEl.querySelector('#iouCanvas');
    if (!canvas) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = Math.round(IOU_W * dpr);
    canvas.height = Math.round(IOU_H * dpr);
    var ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    clampIouPred();
    syncIouControls();
    updateIoUFromState();

    var bindSlider = function (id, prop) {
      var el = rootEl.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('input', function () {
        labsState.iou.pred[prop] = parseInt(el.value, 10) || 0;
        clampIouPred();
        syncIouControls();
        updateIoUFromState();
      });
    };
    bindSlider('iouX', 'x');
    bindSlider('iouY', 'y');
    bindSlider('iouW', 'w');
    bindSlider('iouH', 'h');

    var presetBtns = rootEl.querySelectorAll('[data-iou-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          applyIoUPreset(btn.getAttribute('data-iou-preset'));
        });
      })(presetBtns[i]);
    }
    var resetBtn = rootEl.querySelector('#iouReset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        applyIoUPreset('exam');
      });
    }

    var drag = null;
    var pointFromEvent = function (ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) / rect.width * IOU_W,
        y: (ev.clientY - rect.top) / rect.height * IOU_H
      };
    };
    var isNearHandle = function (pt) {
      var p = labsState.iou.pred;
      var dx = pt.x - (p.x + p.w);
      var dy = pt.y - (p.y + p.h);
      return Math.sqrt(dx * dx + dy * dy) <= 20;
    };
    var isInsidePred = function (pt) {
      var p = labsState.iou.pred;
      return pt.x >= p.x && pt.x <= p.x + p.w && pt.y >= p.y && pt.y <= p.y + p.h;
    };
    var onWindowMove = function (ev) {
      if (!drag) return;
      var pt = pointFromEvent(ev);
      var p = labsState.iou.pred;
      if (drag.mode === 'move') {
        p.x = pt.x - drag.dx;
        p.y = pt.y - drag.dy;
      } else {
        p.w = drag.startW + (pt.x - drag.start.x);
        p.h = drag.startH + (pt.y - drag.start.y);
      }
      clampIouPred();
      syncIouControls();
      updateIoUFromState();
      ev.preventDefault();
    };
    var endDrag = function () {
      if (!drag) return;
      drag = null;
      global.removeEventListener('pointermove', onWindowMove);
      global.removeEventListener('pointerup', endDrag);
      global.removeEventListener('pointercancel', endDrag);
      canvas.style.cursor = 'grab';
    };
    canvas.addEventListener('pointerdown', function (ev) {
      var pt = pointFromEvent(ev);
      var p = labsState.iou.pred;
      if (isNearHandle(pt)) {
        drag = { mode: 'resize', start: pt, startW: p.w, startH: p.h };
      } else if (isInsidePred(pt)) {
        drag = { mode: 'move', dx: pt.x - p.x, dy: pt.y - p.y };
      } else {
        return;
      }
      ev.preventDefault();
      global.addEventListener('pointermove', onWindowMove);
      global.addEventListener('pointerup', endDrag);
      global.addEventListener('pointercancel', endDrag);
      canvas.style.cursor = drag.mode === 'resize' ? 'nwse-resize' : 'grabbing';
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (drag) return;
      var pt = pointFromEvent(ev);
      if (isNearHandle(pt)) canvas.style.cursor = 'nwse-resize';
      else if (isInsidePred(pt)) canvas.style.cursor = 'grab';
      else canvas.style.cursor = 'default';
    });
    canvas.addEventListener('pointerleave', function () {
      if (!drag) canvas.style.cursor = 'default';
    });
  }

  function renderIoULab() {
    var p = labsState.iou.pred;
    return '<div class="lab-grid lab-grid-iou">' +
      '<div class="card lab-canvas-card">' +
        '<div class="card-head-row"><h3>画布：拖动蓝色预测框（或拖右下角手柄缩放）</h3><span class="muted-small">逻辑坐标 480 × 340</span></div>' +
        '<div class="canvas-wrap"><canvas id="iouCanvas" width="480" height="340" aria-label="IoU 拖拽画布：绿色真实框与蓝色预测框"></canvas></div>' +
        '<div class="canvas-legend">' +
          '<span><i class="lg-dot real"></i>真实框 GT（绿色，固定）</span>' +
          '<span><i class="lg-dot pred"></i>预测框 Pred（蓝色，可拖动）</span>' +
          '<span><i class="lg-dot inter"></i>交集区域（橙色高亮）</span>' +
        '</div>' +
      '</div>' +
      '<div class="card lab-controls-card">' +
        '<div class="card-head-row"><h3>参数微调与实时指标</h3><button type="button" class="btn btn-ghost btn-xs" id="iouReset">重置</button></div>' +
        '<div class="preset-row">' +
          '<button type="button" class="btn btn-secondary btn-xs" data-iou-preset="exam">考题比例 IoU=1/3</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-iou-preset="high">高 IoU ≥0.75</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-iou-preset="half">临界 0.5</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-iou-preset="low">低重叠</button>' +
        '</div>' +
        '<div class="slider-group">' +
          '<div class="slider-row"><label for="iouX">预测框 X</label><input type="range" id="iouX" min="0" max="300" step="1" value="' + p.x + '"><output id="iouXOut">' + p.x + '</output></div>' +
          '<div class="slider-row"><label for="iouY">预测框 Y</label><input type="range" id="iouY" min="0" max="160" step="1" value="' + p.y + '"><output id="iouYOut">' + p.y + '</output></div>' +
          '<div class="slider-row"><label for="iouW">预测框 宽</label><input type="range" id="iouW" min="30" max="480" step="1" value="' + p.w + '"><output id="iouWOut">' + p.w + '</output></div>' +
          '<div class="slider-row"><label for="iouH">预测框 高</label><input type="range" id="iouH" min="30" max="340" step="1" value="' + p.h + '"><output id="iouHOut">' + p.h + '</output></div>' +
        '</div>' +
        '<div class="metric-list">' +
          '<div class="metric-row"><span>真实框面积（GT）</span><strong id="iouRealArea">32400</strong></div>' +
          '<div class="metric-row"><span>预测框面积（Pred）</span><strong id="iouPredArea">32400</strong></div>' +
          '<div class="metric-row"><span>交集面积</span><strong id="iouInterArea">16200</strong></div>' +
          '<div class="metric-row"><span>并集面积</span><strong id="iouUnionArea">48600</strong></div>' +
          '<div class="metric-row iou-total"><span>IoU = 交集 / 并集</span><strong id="iouValue">0.3333</strong></div>' +
        '</div>' +
        '<div class="iou-badges">' +
          '<span class="threshold-badge is-miss" id="iouBadge50">IoU ≥ 0.5：未命中 ✗</span>' +
          '<span class="threshold-badge is-miss" id="iouBadge75">IoU ≥ 0.75：未命中 ✗</span>' +
        '</div>' +
        '<div class="formula-box">' +
          '<div id="iouFormulaBox">IoU = 交集 / 并集 = 16200 / 48600 = 0.3333</div>' +
          '<div class="formula-sub" id="iouFormulaSub">交集 = 重叠宽 90 × 重叠高 180 = 16200；并集 = 32400 + 32400 − 16200 = 48600</div>' +
        '</div>' +
        '<p class="lab-note">提示：考题比例缩放不会改变 IoU。拖动框或调滑块，观察“交集取 max 左 / min 右，并集 = A + B − 交集”；0.5 / 0.75 阈值含等于。</p>' +
      '</div>' +
    '</div>';
  }

  /* ==================== 实验 2：异常值冲击实验室 ==================== */

  var OUTLIER_BASE = [8, 10, 12, 15, 18];

  function computeOutlierStats(x) {
    var all = OUTLIER_BASE.concat([x]);
    var n = all.length;
    var sum = 0;
    for (var i = 0; i < n; i++) sum += all[i];
    var mean = sum / n;
    var sorted = all.slice().sort(function (a, b) { return a - b; });
    var median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    var sq = 0;
    for (var j = 0; j < n; j++) sq += Math.pow(all[j] - mean, 2);
    var std = Math.sqrt(sq / n);
    var min = Math.min.apply(null, all);
    var max = Math.max.apply(null, all);
    var minmax = all.map(function (v) { return max === min ? 0 : (v - min) / (max - min); });
    var z = all.map(function (v) { return std > 1e-12 ? (v - mean) / std : 0; });
    return { all: all, mean: mean, median: median, std: std, min: min, max: max, minmax: minmax, z: z };
  }

  function buildOutlierChartSvg(currentX) {
    var W = 560, H = 240, L = 48, R = 16, T = 16, B = 32;
    var plotW = W - L - R;
    var plotH = H - T - B;
    var sx = function (x) { return L + (x - 20) / 480 * plotW; };
    var sy = function (y) { return T + plotH - (y / 100) * plotH; };

    var grid = '';
    for (var g = 0; g <= 100; g += 25) {
      var gy = sy(g);
      grid += '<line class="chart-grid-line" x1="' + L + '" y1="' + gy.toFixed(1) + '" x2="' + (W - R) + '" y2="' + gy.toFixed(1) + '"></line>';
      grid += '<text class="chart-axis-text" x="' + (L - 8) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end">' + g + '</text>';
    }
    var xticks = [20, 100, 200, 300, 400, 500];
    for (var k = 0; k < xticks.length; k++) {
      var tx = sx(xticks[k]);
      grid += '<line class="chart-grid-line" x1="' + tx.toFixed(1) + '" y1="' + T + '" x2="' + tx.toFixed(1) + '" y2="' + (T + plotH) + '"></line>';
      grid += '<text class="chart-axis-text" x="' + tx.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + xticks[k] + '</text>';
    }

    var meanPoints = [];
    for (var x = 20; x <= 500; x += 40) {
      var my = (63 + x) / 6;
      meanPoints.push(sx(x).toFixed(1) + ',' + sy(my).toFixed(1));
    }
    var meanLine = '<polyline class="chart-mean-line" points="' + meanPoints.join(' ') + '"></polyline>';
    var medY = sy(13.5);
    var medianLine = '<line class="chart-median-line" x1="' + L + '" y1="' + medY.toFixed(1) + '" x2="' + (W - R) + '" y2="' + medY.toFixed(1) + '"></line>';

    var currentMean = (63 + currentX) / 6;
    var gx = sx(currentX);
    var guide = '<line class="chart-guide" id="chartGuide" x1="' + gx.toFixed(1) + '" y1="' + T + '" x2="' + gx.toFixed(1) + '" y2="' + (T + plotH) + '"></line>';
    var meanDot = '<circle class="chart-dot mean" id="chartMeanDot" cx="' + gx.toFixed(1) + '" cy="' + sy(currentMean).toFixed(1) + '" r="5"></circle>';
    var medDot = '<circle class="chart-dot median" id="chartMedianDot" cx="' + gx.toFixed(1) + '" cy="' + medY.toFixed(1) + '" r="5"></circle>';

    var legend = '<g class="chart-legend">' +
      '<line class="chart-mean-line" x1="' + (L + 12) + '" y1="' + (T + 16) + '" x2="' + (L + 36) + '" y2="' + (T + 16) + '"></line>' +
      '<text class="chart-axis-text" x="' + (L + 42) + '" y="' + (T + 20) + '">均值 Mean</text>' +
      '<line class="chart-median-line" x1="' + (L + 118) + '" y1="' + (T + 16) + '" x2="' + (L + 142) + '" y2="' + (T + 16) + '"></line>' +
      '<text class="chart-axis-text" x="' + (L + 148) + '" y="' + (T + 20) + '">中位数 Median（稳定在 13.5）</text>' +
    '</g>';

    return '<svg id="outlierChart" class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="均值与中位数随异常高薪变化的曲线：均值快速上升，中位数保持 13.5">' +
      grid + meanLine + medianLine + guide + meanDot + medDot + legend +
    '</svg>';
  }

  function buildNormRows(stats) {
    var names = ['员工 1', '员工 2', '员工 3', '员工 4', '员工 5', '第 6 人（异常高薪）'];
    var rows = '';
    for (var i = 0; i < stats.all.length; i++) {
      var v = stats.all[i];
      var mm = stats.minmax[i];
      var z = stats.z[i];
      var mmWidth = clamp(mm * 100, 0, 100);
      var zPos = clamp((clamp(z, -1, 3) + 1) / 4 * 100, 0, 100);
      var zZero = 25;
      var zLeft = Math.min(zPos, zZero);
      var zWidth = Math.abs(zPos - zZero);
      rows += '<div class="norm-row' + (i === 5 ? ' is-outlier' : '') + '">' +
        '<div class="norm-who"><span class="emp-name">' + names[i] + '</span><span class="emp-salary">' + v + ' 千元</span></div>' +
        '<div class="norm-cell">' +
          '<div class="norm-cell-head"><span>Min-Max</span><strong>' + mm.toFixed(3) + '</strong></div>' +
          '<div class="bar-track"><div class="bar-fill minmax' + (i === 5 ? ' is-outlier' : '') + '" style="width:' + mmWidth.toFixed(2) + '%"></div></div>' +
        '</div>' +
        '<div class="norm-cell">' +
          '<div class="norm-cell-head"><span>Z-Score</span><strong>' + formatSigned(z, 2) + '</strong></div>' +
          '<div class="bar-track z-track"><div class="z-zero"></div><div class="z-fill" style="left:' + zLeft.toFixed(2) + '%;width:' + zWidth.toFixed(2) + '%"></div></div>' +
        '</div>' +
      '</div>';
    }
    return rows;
  }

  function updateOutlierUI() {
    if (!rootEl) return;
    var x = clamp(Number(labsState.outlier.value) || 500, 20, 500);
    x = Math.round(x);
    var stats = computeOutlierStats(x);
    setTextById('#outlierVal', String(x));
    setTextById('#outlierValChip', String(x));
    setTextById('#statMean', stats.mean.toFixed(2));
    setTextById('#statMedian', stats.median.toFixed(2));
    setTextById('#statStd', stats.std.toFixed(2));
    setTextById('#outlierFormula', '均值 = (8 + 10 + 12 + 15 + 18 + ' + x + ') / 6 = ' + stats.mean.toFixed(2) +
      ' 千元；中位数 = (12 + 15) / 2 = ' + stats.median.toFixed(2) + ' 千元');

    var table = rootEl.querySelector('#normTable');
    if (table) table.innerHTML = buildNormRows(stats);

    var svg = rootEl.querySelector('#outlierChart');
    if (svg) {
      var W = 560, L = 48, R = 16, T = 16, B = 32;
      var plotH = 240 - T - B;
      var gx = L + (x - 20) / 480 * (W - L - R);
      var meanY = T + plotH - (stats.mean / 100) * plotH;
      var medY = T + plotH - (stats.median / 100) * plotH;
      var guide = svg.querySelector('#chartGuide');
      var meanDot = svg.querySelector('#chartMeanDot');
      var medDot = svg.querySelector('#chartMedianDot');
      if (guide) {
        guide.setAttribute('x1', gx.toFixed(1));
        guide.setAttribute('x2', gx.toFixed(1));
      }
      if (meanDot) {
        meanDot.setAttribute('cx', gx.toFixed(1));
        meanDot.setAttribute('cy', meanY.toFixed(1));
      }
      if (medDot) {
        medDot.setAttribute('cx', gx.toFixed(1));
        medDot.setAttribute('cy', medY.toFixed(1));
      }
    }

    var normalMM = stats.minmax.slice(0, 5);
    var mmMin = Math.min.apply(null, normalMM);
    var mmMax = Math.max.apply(null, normalMM);
    var normalZ = stats.z.slice(0, 5);
    var zMin = Math.min.apply(null, normalZ);
    var zMax = Math.max.apply(null, normalZ);
    var zOut = stats.z[5];
    var insight = '当前异常高薪 ' + x + ' 千元：均值被拉到 ' + stats.mean.toFixed(2) + ' 千元，中位数保持 ' + stats.median.toFixed(2) +
      ' 千元；Min-Max 下前 5 人落在 ' + mmMin.toFixed(3) + '~' + mmMax.toFixed(3) + '，异常值独占 1.000；Z-Score 下前 5 人落在 ' +
      zMin.toFixed(2) + '~' + zMax.toFixed(2) + '，异常值约 ' + formatSigned(zOut, 2) + '。';
    if (mmMax <= 0.08) {
      insight += ' Min-Max 把前 5 人几乎压成一条线（0.00~0.02 附近），模型几乎学不到他们之间的差异。';
    } else if (mmMax >= 0.5) {
      insight += ' 此时第 6 人接近正常范围，前 5 人仍保留较大差异。';
    }
    insight += ' Z-Score 看起来没那么极端，但均值与标准差已被异常值带偏，并非免疫；更稳健的做法是先处理异常值，或使用中位数 / IQR 的 RobustScaler。';
    setTextById('#outlierInsight', insight);

    var presetBtns = rootEl.querySelectorAll('[data-outlier-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      var btn = presetBtns[i];
      if (Number(btn.getAttribute('data-outlier-preset')) === x) btn.classList.add('is-active');
      else btn.classList.remove('is-active');
    }
  }

  function initOutlier() {
    if (!rootEl) return;
    var range = rootEl.querySelector('#outlierRange');
    if (!range) return;
    range.value = String(labsState.outlier.value);
    range.addEventListener('input', function () {
      labsState.outlier.value = parseInt(range.value, 10) || 500;
      updateOutlierUI();
    });
    var presetBtns = rootEl.querySelectorAll('[data-outlier-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          labsState.outlier.value = parseInt(btn.getAttribute('data-outlier-preset'), 10) || 500;
          range.value = String(labsState.outlier.value);
          updateOutlierUI();
        });
      })(presetBtns[i]);
    }
    updateOutlierUI();
  }

  function renderOutlierLab() {
    var x = labsState.outlier.value;
    var stats = computeOutlierStats(x);
    return '<div class="lab-grid lab-grid-outlier">' +
      '<div class="card lab-controls-card outlier-controls">' +
        '<div class="card-head-row"><h3>异常值冲击实验</h3><span class="badge info">6 名员工月薪（千元）</span></div>' +
        '<p class="lab-desc">固定 5 位正常员工月薪：<strong>[8, 10, 12, 15, 18]</strong>，拖动滑块改变第 6 位“异常高薪”从 20 到 500 千元，观察均值、中位数与两种缩放结果如何被带偏。</p>' +
        '<div class="salary-chip-row">' +
          '<span class="salary-chip">员工1 <strong>8</strong></span>' +
          '<span class="salary-chip">员工2 <strong>10</strong></span>' +
          '<span class="salary-chip">员工3 <strong>12</strong></span>' +
          '<span class="salary-chip">员工4 <strong>15</strong></span>' +
          '<span class="salary-chip">员工5 <strong>18</strong></span>' +
          '<span class="salary-chip is-outlier">第6人 <strong id="outlierValChip">' + x + '</strong></span>' +
        '</div>' +
        '<div class="big-slider-row">' +
          '<div class="big-slider-head"><label for="outlierRange">第 6 位“异常高薪”</label><div class="big-slider-val">¥ <span id="outlierVal">' + x + '</span><small> 千元</small></div></div>' +
          '<input type="range" id="outlierRange" min="20" max="500" step="1" value="' + x + '" aria-label="异常高薪，20 到 500 千元">' +
          '<div class="range-scale"><span>20</span><span>150</span><span>300</span><span>500</span></div>' +
        '</div>' +
        '<div class="preset-row">' +
          '<button type="button" class="btn btn-secondary btn-xs" data-outlier-preset="20">20（接近正常）</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-outlier-preset="60">60</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-outlier-preset="200">200</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-outlier-preset="500">500（极端高薪）</button>' +
        '</div>' +
        '<div class="formula-box"><div id="outlierFormula">均值 = (8 + 10 + 12 + 15 + 18 + ' + x + ') / 6 = ' + stats.mean.toFixed(2) + ' 千元；中位数 = (12 + 15) / 2 = ' + stats.median.toFixed(2) + ' 千元</div></div>' +
      '</div>' +
      '<div class="card lab-chart-card">' +
        '<div class="card-head-row"><h3>均值 vs 中位数变化曲线</h3><span class="muted-small">横轴：第 6 人月薪（千元）· 纵轴：统计量</span></div>' +
        '<div class="chart-wrap">' + buildOutlierChartSvg(x) + '</div>' +
        '<div class="stat-compare">' +
          '<div class="stat-pill mean"><span>均值 Mean</span><strong id="statMean">' + stats.mean.toFixed(2) + '</strong><small>千元</small></div>' +
          '<div class="stat-pill median"><span>中位数 Median</span><strong id="statMedian">' + stats.median.toFixed(2) + '</strong><small>千元</small></div>' +
          '<div class="stat-pill std"><span>标准差 σ（总体）</span><strong id="statStd">' + stats.std.toFixed(2) + '</strong><small>千元</small></div>' +
        '</div>' +
      '</div>' +
      '<div class="card lab-result-card outlier-result-card">' +
        '<div class="card-head-row"><h3>Min-Max 归一化 vs Z-Score 标准化</h3><span class="muted-small">Min-Max → [0,1]；Z-Score → 均值 0、标准差 1（总体标准差 ddof=0，与 sklearn StandardScaler 一致）</span></div>' +
        '<div class="norm-compare" id="normTable">' + buildNormRows(stats) + '</div>' +
        '<div class="lab-insight" id="outlierInsight"></div>' +
        '<p class="lab-note java-note">Java 视角：Min-Max 像用 SQL 的 MAX() 当分母做进度条——一条脏数据把分母拉到 500，其他 5 人全被压成 0.00~0.02；Z-Score 用均值和标准差，像按均值和波动做标准化，仍会被异常值拉高均值、撑大标准差，只是缩小得更温和。生产上先查异常值，或用中位数 / IQR 的 RobustScaler，并记住 scaler 只能在训练集 fit，再 transform 测试集，避免数据泄露。</p>' +
      '</div>' +
    '</div>';
  }

  /* ==================== 实验 3：Cohen's Kappa 计算器 ==================== */

  function readKappaNumber(id) {
    if (!rootEl) return 0;
    var el = rootEl.querySelector('#' + id);
    if (!el) return 0;
    var v = Number(el.value);
    if (!isFinite(v) || v < 0) return 0;
    return Math.floor(v);
  }

  function computeKappa(m) {
    var N = m.a + m.b + m.c + m.d;
    if (N <= 0) {
      return { valid: false, N: 0, reason: '总样本数 N = 0，请至少填入一个样本。', m: m };
    }
    var aPos = (m.a + m.b) / N;
    var aNeg = (m.c + m.d) / N;
    var bPos = (m.a + m.c) / N;
    var bNeg = (m.b + m.d) / N;
    var po = (m.a + m.d) / N;
    var pe = aPos * bPos + aNeg * bNeg;
    var denom = 1 - pe;
    var base = { N: N, po: po, pe: pe, aPos: aPos, aNeg: aNeg, bPos: bPos, bNeg: bNeg, m: m };
    if (Math.abs(denom) < 1e-12) {
      base.valid = false;
      base.reason = '1 − Pe 为 0（所有样本都落在同一侧，类别没有变化），Kappa 无法定义。';
      return base;
    }
    base.valid = true;
    base.kappa = (po - pe) / denom;
    return base;
  }

  function kappaBand(k) {
    if (k < 0) return { key: 'neg', label: '差于随机（<0）', tone: 'danger', short: '<0 不一致' };
    if (k <= 0.4) return { key: 'slight', label: '轻微一致（0~0.4）', tone: 'danger', short: '0~0.4' };
    if (k <= 0.6) return { key: 'moderate', label: '中等一致（0.41~0.6）', tone: 'warning', short: '0.41~0.6' };
    if (k < 0.8) return { key: 'substantial', label: '较好一致（0.61~0.8）', tone: 'primary', short: '0.61~0.8' };
    return { key: 'almost', label: '验收达标（≥0.80）', tone: 'success', short: '>0.8 验收达标' };
  }

  function updateKappaUI() {
    if (!rootEl) return;
    var m = {
      a: readKappaNumber('kappaA'),
      b: readKappaNumber('kappaB'),
      c: readKappaNumber('kappaC'),
      d: readKappaNumber('kappaD')
    };
    labsState.kappa.a = m.a;
    labsState.kappa.b = m.b;
    labsState.kappa.c = m.c;
    labsState.kappa.d = m.d;

    var r = computeKappa(m);
    var valEl = rootEl.querySelector('#kappaValue');
    var formulaEl = rootEl.querySelector('#kappaFormula');
    var badgeEl = rootEl.querySelector('#kappaLevelBadge');
    var markerEl = rootEl.querySelector('#kappaMarker');
    var markerLabel = rootEl.querySelector('#kappaMarkerLabel');
    var insightEl = rootEl.querySelector('#kappaInsight');
    setTextById('#kappaN', String(r.N));

    if (r.N > 0) {
      setTextById('#kappaPo', r.po.toFixed(4));
      setTextById('#kappaPoDetail', '(' + m.a + ' + ' + m.d + ') / ' + r.N + ' = ' + (m.a + m.d) + ' / ' + r.N);
      setTextById('#kappaPe', r.pe.toFixed(4));
      setTextById('#kappaPeDetail', r.aPos.toFixed(2) + '×' + r.bPos.toFixed(2) + ' + ' + r.aNeg.toFixed(2) + '×' + r.bNeg.toFixed(2));
      setTextById('#kappaMarginals', 'A 标正 ' + (m.a + m.b) + ' 人（' + (r.aPos * 100).toFixed(1) + '%）· B 标正 ' + (m.a + m.c) +
        ' 人（' + (r.bPos * 100).toFixed(1) + '%）· 两人都标正 ' + m.a + ' 人，都标负 ' + m.d + ' 人');
    } else {
      setTextById('#kappaPo', '—');
      setTextById('#kappaPoDetail', '—');
      setTextById('#kappaPe', '—');
      setTextById('#kappaPeDetail', '—');
      setTextById('#kappaMarginals', 'A 标正 0 人 · B 标正 0 人');
    }

    var legendItems = rootEl.querySelectorAll('.band-legend span');
    for (var i = 0; i < legendItems.length; i++) legendItems[i].classList.remove('is-active');

    if (!r.valid) {
      if (valEl) valEl.textContent = '—';
      if (formulaEl) formulaEl.textContent = r.reason;
      setBadge(badgeEl, '无法计算', 'neutral');
      if (markerEl) markerEl.style.display = 'none';
      if (insightEl) insightEl.textContent = r.reason + ' 请调整 2×2 矩阵，使至少有一个正类和一个负类样本，且两人的标注不完全相同。';
    } else {
      var k = r.kappa;
      if (valEl) valEl.textContent = k.toFixed(3);
      if (formulaEl) {
        formulaEl.textContent = 'κ = (P₀ − Pₑ) / (1 − Pₑ) = (' + r.po.toFixed(3) + ' − ' + r.pe.toFixed(3) +
          ') / (1 − ' + r.pe.toFixed(3) + ') = ' + k.toFixed(3);
      }
      var band = kappaBand(k);
      setBadge(badgeEl, band.label, band.tone);
      var pos = clamp((clamp(k, -1, 1) + 1) / 2 * 100, 0, 100);
      if (markerEl) {
        markerEl.style.display = '';
        markerEl.style.left = pos.toFixed(2) + '%';
      }
      if (markerLabel) markerLabel.textContent = k.toFixed(2);
      for (var j = 0; j < legendItems.length; j++) {
        if (legendItems[j].getAttribute('data-band') === band.key) legendItems[j].classList.add('is-active');
      }
      var insight = '当前 N = ' + r.N + '：表面观察一致率 P₀ = ' + (r.po * 100).toFixed(1) + '%，扣除偶然一致后 Kappa = ' +
        k.toFixed(3) + '（' + band.label + '）。';
      if (r.po >= 0.9 && k < 0.4) {
        insight += '注意：表面一致率很高，但类别极度不平衡使 Pₑ = ' + (r.pe * 100).toFixed(1) +
          '%，几乎贴近 P₀，所以 Kappa 很低——仅看表面一致率会被“骗”。';
      } else if (k < 0) {
        insight += '两人一致性甚至差于随机猜测，建议重新对齐标签定义并做试标培训。';
      } else if (k >= 0.8) {
        insight += '达到常用标注验收线（Kappa ≥ 0.80），一致性很好；仍需结合漏标率 / 精确率与类别分布一起验收。';
      } else {
        insight += '尚未达到常用的 0.80 验收线，建议先小批量试标对齐口径、修订标注规范，再全量标注。';
      }
      if (insightEl) insightEl.textContent = insight;
    }

    var presetBtns = rootEl.querySelectorAll('[data-kappa-preset]');
    for (var p = 0; p < presetBtns.length; p++) {
      var btn = presetBtns[p];
      var key = btn.getAttribute('data-kappa-preset');
      var preset = KAPPA_PRESETS[key];
      var matches = preset && preset.a === m.a && preset.b === m.b && preset.c === m.c && preset.d === m.d;
      if (matches) btn.classList.add('is-active');
      else btn.classList.remove('is-active');
    }
  }

  function applyKappaPreset(key) {
    if (!rootEl) return;
    var preset = KAPPA_PRESETS[key] || KAPPA_PRESETS.agree;
    var map = { kappaA: preset.a, kappaB: preset.b, kappaC: preset.c, kappaD: preset.d };
    Object.keys(map).forEach(function (id) {
      var el = rootEl.querySelector('#' + id);
      if (el) el.value = String(map[id]);
    });
    labsState.kappa.preset = KAPPA_PRESETS[key] ? key : 'agree';
    updateKappaUI();
  }

  function initKappa() {
    if (!rootEl) return;
    var ids = ['kappaA', 'kappaB', 'kappaC', 'kappaD'];
    for (var i = 0; i < ids.length; i++) {
      (function (id) {
        var el = rootEl.querySelector('#' + id);
        if (!el) return;
        var handler = function () {
          var v = Number(el.value);
          if (isFinite(v) && v < 0) el.value = '0';
          updateKappaUI();
        };
        el.addEventListener('input', handler);
        el.addEventListener('change', function () {
          var v = Math.max(0, Math.floor(Number(el.value) || 0));
          el.value = String(v);
          updateKappaUI();
        });
      })(ids[i]);
    }
    var presetBtns = rootEl.querySelectorAll('[data-kappa-preset]');
    for (var j = 0; j < presetBtns.length; j++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          applyKappaPreset(btn.getAttribute('data-kappa-preset'));
        });
      })(presetBtns[j]);
    }
    var resetBtn = rootEl.querySelector('#kappaReset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        applyKappaPreset('agree');
      });
    }
    updateKappaUI();
  }

  function renderKappaLab() {
    var k = labsState.kappa;
    return '<div class="lab-grid lab-grid-kappa">' +
      '<div class="card lab-controls-card">' +
        '<div class="card-head-row"><h3>2×2 标注一致性矩阵</h3><button type="button" class="btn btn-ghost btn-xs" id="kappaReset">恢复默认</button></div>' +
        '<p class="lab-desc">两位标注员对同一批 N 个样本做“正 / 负”二分类标注。填入四个格子的人数，实时计算观察一致率 P₀、偶然一致率 Pₑ 与 Cohen\'s Kappa。</p>' +
        '<div class="preset-row kappa-presets">' +
          '<button type="button" class="btn btn-secondary btn-xs" data-kappa-preset="agree">高度一致<small>Kappa ≈ 0.85</small></button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-kappa-preset="imbalanced">类别极不平衡<small>P₀=98% · Kappa≈-0.01</small></button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-kappa-preset="random">完全随机<small>Kappa = 0.00</small></button>' +
        '</div>' +
        '<div class="matrix-table" role="table" aria-label="2x2 标注一致性矩阵">' +
          '<div class="matrix-corner">标注员 A ＼ B</div>' +
          '<div class="matrix-col-head">B 标正</div>' +
          '<div class="matrix-col-head">B 标负</div>' +
          '<div class="matrix-row-head">A 标正</div>' +
          '<label class="matrix-cell cell-a"><span>a：A正 B正</span><input type="number" id="kappaA" min="0" step="1" value="' + k.a + '" aria-label="a：A标正且B标正"></label>' +
          '<label class="matrix-cell cell-b"><span>b：A正 B负</span><input type="number" id="kappaB" min="0" step="1" value="' + k.b + '" aria-label="b：A标正且B标负"></label>' +
          '<div class="matrix-row-head">A 标负</div>' +
          '<label class="matrix-cell cell-c"><span>c：A负 B正</span><input type="number" id="kappaC" min="0" step="1" value="' + k.c + '" aria-label="c：A标负且B标正"></label>' +
          '<label class="matrix-cell cell-d"><span>d：A负 B负</span><input type="number" id="kappaD" min="0" step="1" value="' + k.d + '" aria-label="d：A标负且B标负"></label>' +
        '</div>' +
        '<p class="lab-note">a = 两人都标正；b = A 正 B 负；c = A 负 B 正；d = 两人都标负。总样本数 N = a + b + c + d，P₀ = (a + d) / N，Pₑ = P(A正)P(B正) + P(A负)P(B负)。</p>' +
      '</div>' +
      '<div class="card lab-result-card kappa-result-card">' +
        '<div class="card-head-row"><h3>实时计算结果</h3><span class="badge success" id="kappaLevelBadge">验收达标（≥0.80）</span></div>' +
        '<div class="kappa-hero">' +
          '<div class="kappa-value-wrap"><span>Cohen\'s Kappa</span><strong id="kappaValue">0.850</strong></div>' +
          '<div class="kappa-formula" id="kappaFormula">κ = (P₀ − Pₑ) / (1 − Pₑ) = (0.925 − 0.500) / (1 − 0.500) = 0.850</div>' +
        '</div>' +
        '<div class="kappa-band">' +
          '<div class="band-track" id="kappaBandTrack">' +
            '<div class="band-marker" id="kappaMarker" style="left:92.5%"><span id="kappaMarkerLabel">0.85</span></div>' +
          '</div>' +
          '<div class="band-ticks"><span style="left:0%">-1</span><span style="left:50%">0</span><span style="left:70%">0.4</span><span style="left:80%">0.6</span><span style="left:90%">0.8</span><span style="left:100%">1</span></div>' +
          '<div class="band-legend">' +
            '<span data-band="neg">&lt;0 不一致</span>' +
            '<span data-band="slight">0~0.4</span>' +
            '<span data-band="moderate">0.41~0.6</span>' +
            '<span data-band="substantial">0.61~0.8</span>' +
            '<span data-band="almost" title="常用验收口径：Kappa ≥ 0.80 达标">&gt;0.8 验收达标</span>' +
          '</div>' +
        '</div>' +
        '<div class="kappa-stats">' +
          '<div class="k-stat"><span>P₀ 观察一致率</span><strong id="kappaPo">0.9250</strong><small id="kappaPoDetail">(74 + 74) / 160 = 148 / 160</small></div>' +
          '<div class="k-stat"><span>Pₑ 偶然一致率</span><strong id="kappaPe">0.5000</strong><small id="kappaPeDetail">0.50×0.50 + 0.50×0.50</small></div>' +
          '<div class="k-stat"><span>样本总数 N</span><strong id="kappaN">160</strong><small>a + b + c + d</small></div>' +
        '</div>' +
        '<div class="kappa-marginals" id="kappaMarginals">A 标正 80 人（50.0%）· B 标正 80 人（50.0%）· 两人都标正 74 人，都标负 74 人</div>' +
        '<div class="lab-insight" id="kappaInsight"></div>' +
        '<p class="lab-note java-note">Java 视角：表面一致率像“两个接口都返回 200 的比例”，Kappa 则扣掉“本来就大概率返回 200”的基线。类别极不平衡时（如 98% 都是负样本），两人都标负就能得到 98% 的表面一致率，但扣除偶然一致后 Kappa 可能接近 0。验收看 Kappa ≥ 0.80，同时结合漏标率 / 精确率与混淆矩阵。</p>' +
      '</div>' +
    '</div>';
  }

  /* ==================== 实验 4：混淆矩阵 & ROC-AUC 阈值调参 ==================== */

  var ROC_W = 480;
  var ROC_H = 360;

  /* 26 个真实感模拟二分类样本：13 正 + 13 负，正负概率在 0.25~0.62 交叠，AUC = 0.8994（0.85~0.92） */
  var ROC_DATA = [
    { id: 'p01', p: 0.96, y: 1 }, { id: 'p02', p: 0.91, y: 1 }, { id: 'p03', p: 0.86, y: 1 },
    { id: 'p04', p: 0.82, y: 1 }, { id: 'p05', p: 0.77, y: 1 }, { id: 'p06', p: 0.73, y: 1 },
    { id: 'p07', p: 0.68, y: 1 }, { id: 'p08', p: 0.63, y: 1 }, { id: 'p09', p: 0.58, y: 1 },
    { id: 'p10', p: 0.52, y: 1 }, { id: 'p11', p: 0.46, y: 1 }, { id: 'p12', p: 0.39, y: 1 },
    { id: 'p13', p: 0.31, y: 1 },
    { id: 'n01', p: 0.62, y: 0 }, { id: 'n02', p: 0.56, y: 0 }, { id: 'n03', p: 0.50, y: 0 },
    { id: 'n04', p: 0.45, y: 0 }, { id: 'n05', p: 0.40, y: 0 }, { id: 'n06', p: 0.35, y: 0 },
    { id: 'n07', p: 0.30, y: 0 }, { id: 'n08', p: 0.25, y: 0 }, { id: 'n09', p: 0.20, y: 0 },
    { id: 'n10', p: 0.16, y: 0 }, { id: 'n11', p: 0.12, y: 0 }, { id: 'n12', p: 0.08, y: 0 },
    { id: 'n13', p: 0.04, y: 0 }
  ];

  function computeRocMetrics(threshold) {
    var t = Number(threshold);
    if (!isFinite(t)) t = 0.5;
    var tp = 0, fp = 0, fn = 0, tn = 0;
    for (var i = 0; i < ROC_DATA.length; i++) {
      var d = ROC_DATA[i];
      var pred = d.p >= t;
      if (pred) {
        if (d.y === 1) tp += 1;
        else fp += 1;
      } else {
        if (d.y === 1) fn += 1;
        else tn += 1;
      }
    }
    var precision = (tp + fp) > 0 ? tp / (tp + fp) : 0;
    var recall = (tp + fn) > 0 ? tp / (tp + fn) : 0;
    var f1 = (precision + recall) > 0 ? 2 * precision * recall / (precision + recall) : 0;
    var accuracy = (tp + fp + fn + tn) > 0 ? (tp + tn) / (tp + fp + fn + tn) : 0;
    var fpr = (fp + tn) > 0 ? fp / (fp + tn) : 0;
    var tpr = recall;
    return {
      threshold: t,
      tp: tp, fp: fp, fn: fn, tn: tn,
      precision: precision, recall: recall, f1: f1,
      accuracy: accuracy, fpr: fpr, tpr: tpr
    };
  }

  function computeRocCurve() {
    var posCount = 0, negCount = 0;
    for (var i = 0; i < ROC_DATA.length; i++) {
      if (ROC_DATA[i].y === 1) posCount += 1;
      else negCount += 1;
    }
    var probs = ROC_DATA.map(function (d) { return d.p; }).sort(function (a, b) { return b - a; });
    var unique = [];
    for (var u = 0; u < probs.length; u++) {
      if (u === 0 || probs[u] !== probs[u - 1]) unique.push(probs[u]);
    }
    var points = [{ fpr: 0, tpr: 0, threshold: 1.01 }];
    for (var j = 0; j < unique.length; j++) {
      var t = unique[j];
      var m = computeRocMetrics(t);
      points.push({ fpr: m.fpr, tpr: m.tpr, threshold: t });
    }
    var last = points[points.length - 1];
    if (last.fpr < 1 - 1e-12 || last.tpr < 1 - 1e-12) {
      points.push({ fpr: 1, tpr: 1, threshold: 0 });
    }
    return { points: points, posCount: posCount, negCount: negCount };
  }

  function computeAuc(points) {
    if (!points || points.length < 2) return 0;
    var area = 0;
    for (var i = 1; i < points.length; i++) {
      var dx = points[i].fpr - points[i - 1].fpr;
      var avgH = (points[i].tpr + points[i - 1].tpr) / 2;
      area += dx * avgH;
    }
    return area;
  }

  function bestF1Threshold() {
    var best = { threshold: 0.5, f1: -1 };
    for (var k = 0; k <= 18; k++) {
      var t = Math.round((0.05 + k * 0.05) * 100) / 100;
      var m = computeRocMetrics(t);
      if (m.f1 > best.f1 + 1e-12) {
        best = { threshold: t, f1: m.f1 };
      }
    }
    return best;
  }

  function rocPresetThreshold(key) {
    if (key === 'low') return 0.15;
    if (key === 'high') return 0.75;
    if (key === 'f1') return bestF1Threshold().threshold;
    return 0.5;
  }

  function drawRoc() {
    if (!rootEl) return;
    var canvas = rootEl.querySelector('#rocCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var L = 54, R = 18, T = 20, B = 44;
    var plotW = ROC_W - L - R;
    var plotH = ROC_H - T - B;
    var xOf = function (fpr) { return L + fpr * plotW; };
    var yOf = function (tpr) { return T + plotH - tpr * plotH; };

    ctx.clearRect(0, 0, ROC_W, ROC_H);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, ROC_W, ROC_H);

    /* 网格与刻度 */
    ctx.strokeStyle = '#e8edf5';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '11px "Microsoft YaHei", "PingFang SC", sans-serif';
    for (var g = 0; g <= 10; g++) {
      var ratio = g / 10;
      var gx = xOf(ratio);
      var gy = yOf(ratio);
      ctx.beginPath();
      ctx.moveTo(gx + 0.5, T);
      ctx.lineTo(gx + 0.5, T + plotH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(L, gy + 0.5);
      ctx.lineTo(L + plotW, gy + 0.5);
      ctx.stroke();
      if (g % 2 === 0) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(ratio.toFixed(1), gx, T + plotH + 8);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(ratio.toFixed(1), L - 8, gy);
      }
    }

    /* 坐标轴 */
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(L + 0.5, T + 0.5, plotW, plotH);
    ctx.fillStyle = '#475569';
    ctx.font = '12px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('FPR = FP / (FP + TN) 假正率', L + plotW / 2, ROC_H - 6);
    ctx.save();
    ctx.translate(14, T + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'top';
    ctx.fillText('TPR = Recall 真正率', 0, 0);
    ctx.restore();

    var curve = computeRocCurve();
    var points = curve.points;
    var auc = computeAuc(points);

    /* AUC 阴影面积 */
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    for (var i = 0; i < points.length; i++) {
      ctx.lineTo(xOf(points[i].fpr), yOf(points[i].tpr));
    }
    ctx.lineTo(xOf(1), yOf(0));
    ctx.closePath();
    ctx.fillStyle = 'rgba(59, 99, 246, 0.16)';
    ctx.fill();

    /* 对角线随机基准 */
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(1), yOf(1));
    ctx.stroke();
    ctx.restore();

    /* ROC 曲线 */
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    for (var j = 0; j < points.length; j++) {
      ctx.lineTo(xOf(points[j].fpr), yOf(points[j].tpr));
    }
    ctx.strokeStyle = '#3b63f6';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    /* 当前阈值工作点 (FPR, TPR) */
    var m = computeRocMetrics(labsState.roc.threshold);
    var cx = xOf(m.fpr);
    var cy = yOf(m.tpr);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(220, 63, 77, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, T + plotH);
    ctx.lineTo(cx, cy);
    ctx.lineTo(L, cy);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#dc3f4d';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 标注 AUC 与当前点 */
    ctx.fillStyle = '#162033';
    ctx.font = 'bold 13px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('AUC = ' + auc.toFixed(4), L + 10, T + 8);
    ctx.font = '11px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText('阴影面积 = AUC（与阈值无关）', L + 10, T + 27);
    ctx.fillStyle = '#dc3f4d';
    ctx.fillText('当前阈值 ' + labsState.roc.threshold.toFixed(2) + ' → (FPR ' + m.fpr.toFixed(2) + ', TPR ' + m.tpr.toFixed(2) + ')', L + 10, T + 43);
  }

  function updateRocUI() {
    if (!rootEl) return;
    var threshold = clamp(Number(labsState.roc.threshold) || 0.5, 0.05, 0.95);
    threshold = Math.round(threshold * 100) / 100;
    labsState.roc.threshold = threshold;
    var m = computeRocMetrics(threshold);
    var curve = computeRocCurve();
    var auc = computeAuc(curve.points);

    setTextById('#rocTP', String(m.tp));
    setTextById('#rocFP', String(m.fp));
    setTextById('#rocFN', String(m.fn));
    setTextById('#rocTN', String(m.tn));
    setTextById('#rocPrecision', (m.precision * 100).toFixed(1) + '%');
    setTextById('#rocRecall', (m.recall * 100).toFixed(1) + '%');
    setTextById('#rocF1', m.f1.toFixed(3));
    setTextById('#rocAccuracy', (m.accuracy * 100).toFixed(1) + '%');
    setTextById('#rocFPR', m.fpr.toFixed(3));
    setTextById('#rocTPR', m.tpr.toFixed(3));
    setTextById('#rocAucValue', auc.toFixed(4));
    setTextById('#rocThresholdVal', threshold.toFixed(2));
    setTextById('#rocThresholdChip', threshold.toFixed(2));
    setTextById('#rocFormula', '阈值 t = ' + threshold.toFixed(2) + '：预测为正 = 概率 ≥ ' + threshold.toFixed(2) +
      ' → TP=' + m.tp + '，FP=' + m.fp + '，FN=' + m.fn + '，TN=' + m.tn + '（正样本 ' + curve.posCount + ' · 负样本 ' + curve.negCount + '）');
    setTextById('#rocAucNote', 'ROC 曲线由 26 个样本的全部阈值点连成，曲线下阴影面积 AUC = ' + auc.toFixed(4) +
      '（0.85~0.92 区间）；拖阈值滑块只移动工作点，不会改变 AUC。');

    var insight = '';
    if (m.recall >= 0.95 && m.precision < 0.70) {
      insight = '低阈值区间：召回率 ' + (m.recall * 100).toFixed(1) + '%，几乎不漏掉正样本；但精确率只有 ' + (m.precision * 100).toFixed(1) +
        '%，误报较多（FP=' + m.fp + '）。适合医疗筛查 / 反欺诈等“宁可错杀不可漏判”的场景。';
    } else if (m.precision >= 0.95 && m.recall < 0.70) {
      insight = '高阈值区间：精确率 ' + (m.precision * 100).toFixed(1) + '%，误报很少（FP=' + m.fp + '）；但召回率降到 ' + (m.recall * 100).toFixed(1) +
        '%，漏掉 ' + m.fn + ' 个正样本。适合垃圾拦截 / 精准推荐等“宁缺毋滥”的场景。';
    } else {
      var best = bestF1Threshold();
      insight = '平衡区间：精确率 ' + (m.precision * 100).toFixed(1) + '%、召回率 ' + (m.recall * 100).toFixed(1) + '%、F1 = ' + m.f1.toFixed(3) +
        '、准确率 ' + (m.accuracy * 100).toFixed(1) + '%。当前 F1 最优阈值约 ' + best.threshold.toFixed(2) + '（F1=' + best.f1.toFixed(3) + '），可按业务误报 / 漏报成本微调。';
    }
    setTextById('#rocInsight', insight);

    var presetKeys = ['low', 'high', 'f1'];
    var presetBtns = rootEl.querySelectorAll('[data-roc-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      var btn = presetBtns[i];
      var key = btn.getAttribute('data-roc-preset');
      var target = rocPresetThreshold(key);
      if (presetKeys.indexOf(key) !== -1 && Math.abs(target - threshold) < 1e-9) btn.classList.add('is-active');
      else btn.classList.remove('is-active');
    }
    var range = rootEl.querySelector('#rocThreshold');
    if (range && Math.abs(Number(range.value) - threshold) > 1e-9) range.value = String(threshold);

    drawRoc();
  }

  function initRoc() {
    if (!rootEl) return;
    var canvas = rootEl.querySelector('#rocCanvas');
    if (!canvas) return;
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = Math.round(ROC_W * dpr);
    canvas.height = Math.round(ROC_H * dpr);
    var ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var range = rootEl.querySelector('#rocThreshold');
    if (range) {
      range.value = String(labsState.roc.threshold);
      range.addEventListener('input', function () {
        labsState.roc.threshold = clamp(parseFloat(range.value) || 0.5, 0.05, 0.95);
        updateRocUI();
      });
    }
    var presetBtns = rootEl.querySelectorAll('[data-roc-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var t = rocPresetThreshold(btn.getAttribute('data-roc-preset'));
          labsState.roc.threshold = Math.round(t * 100) / 100;
          if (range) range.value = String(labsState.roc.threshold);
          updateRocUI();
        });
      })(presetBtns[i]);
    }
    updateRocUI();
  }

  function renderRocLab() {
    var threshold = labsState.roc.threshold;
    var m = computeRocMetrics(threshold);
    var curve = computeRocCurve();
    var auc = computeAuc(curve.points);
    var best = bestF1Threshold();
    var lowT = 0.15, highT = 0.75;
    return '<div class="lab-grid lab-grid-roc">' +
      '<div class="card lab-controls-card roc-controls-card">' +
        '<div class="card-head-row"><h3>混淆矩阵与阈值调参</h3><span class="badge info">模拟测试集 26 个样本</span></div>' +
        '<p class="lab-desc">内置一组真实感模拟二分类预测概率与真实标签（13 正 + 13 负，正负概率在 0.25~0.62 交叠）。拖动阈值滑块 <code>0.05 ~ 0.95</code>（步长 0.05），实时观察 2×2 混淆矩阵、Precision / Recall / F1 / Accuracy 与 ROC 工作点变化；<strong>AUC 固定为 ' + auc.toFixed(4) + '</strong>，与阈值无关。</p>' +
        '<div class="big-slider-row">' +
          '<div class="big-slider-head"><label for="rocThreshold">分类阈值 threshold</label><div class="big-slider-val">≥ <span id="rocThresholdVal">' + threshold.toFixed(2) + '</span><small> 判为正类</small></div></div>' +
          '<input type="range" id="rocThreshold" min="0.05" max="0.95" step="0.05" value="' + threshold + '" aria-label="分类阈值 0.05 到 0.95，步长 0.05">' +
          '<div class="range-scale"><span>0.05</span><span>0.35</span><span>0.65</span><span>0.95</span></div>' +
        '</div>' +
        '<div class="preset-row roc-presets">' +
          '<button type="button" class="btn btn-secondary btn-xs" data-roc-preset="low">医疗筛查 / 反欺诈（低阈值 ' + lowT.toFixed(2) + ' · 保高召回）</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-roc-preset="high">垃圾拦截 / 精准推荐（高阈值 ' + highT.toFixed(2) + ' · 保高精准）</button>' +
          '<button type="button" class="btn btn-secondary btn-xs" data-roc-preset="f1">F1 最优平衡点（阈值 ' + best.threshold.toFixed(2) + '）</button>' +
        '</div>' +
        '<div class="confusion-matrix" role="table" aria-label="2×2 混淆矩阵">' +
          '<div class="cm-corner">实际 ＼ 预测</div>' +
          '<div class="cm-head cm-pos">预测为正</div>' +
          '<div class="cm-head cm-neg">预测为负</div>' +
          '<div class="cm-rowhead">实际正类</div>' +
          '<div class="cm-cell cm-tp"><span>TP 真正例</span><strong id="rocTP">' + m.tp + '</strong></div>' +
          '<div class="cm-cell cm-fn"><span>FN 假负例（漏报）</span><strong id="rocFN">' + m.fn + '</strong></div>' +
          '<div class="cm-rowhead">实际负类</div>' +
          '<div class="cm-cell cm-fp"><span>FP 假正例（误报）</span><strong id="rocFP">' + m.fp + '</strong></div>' +
          '<div class="cm-cell cm-tn"><span>TN 真负例</span><strong id="rocTN">' + m.tn + '</strong></div>' +
        '</div>' +
        '<div class="formula-box"><div id="rocFormula">阈值 t = ' + threshold.toFixed(2) + '</div></div>' +
      '</div>' +
      '<div class="card lab-chart-card roc-chart-card">' +
        '<div class="card-head-row"><h3>ROC 曲线（原生 Canvas 实时绘制）</h3><span class="badge primary">AUC = <span id="rocAucValue">' + auc.toFixed(4) + '</span></span></div>' +
        '<div class="canvas-wrap roc-canvas-wrap"><canvas id="rocCanvas" width="480" height="360" aria-label="ROC 曲线：横轴假正率 FPR，纵轴真正率 TPR，含对角随机基准线与当前阈值点"></canvas></div>' +
        '<div class="roc-legend">' +
          '<span><i class="lg-dot roc-line"></i>ROC 曲线（阈值 1 → 0 全部工作点）</span>' +
          '<span><i class="lg-dot roc-diag"></i>随机基准线 AUC = 0.5</span>' +
          '<span><i class="lg-dot roc-point"></i>当前阈值工作点 (FPR, TPR)</span>' +
        '</div>' +
        '<p class="muted-small" id="rocAucNote">ROC 曲线由 26 个样本的全部阈值点连成，曲线下阴影面积 AUC = ' + auc.toFixed(4) + '；拖阈值滑块只移动工作点，不会改变 AUC。</p>' +
      '</div>' +
      '<div class="card lab-result-card roc-result-card">' +
        '<div class="card-head-row"><h3>实时指标面板</h3><span class="muted-small">当前阈值 ≥ <span id="rocThresholdChip">' + threshold.toFixed(2) + '</span></span></div>' +
        '<div class="roc-metric-grid">' +
          '<div class="stat-pill mean"><span>精确率 Precision</span><strong id="rocPrecision">' + (m.precision * 100).toFixed(1) + '%</strong><small>TP / (TP + FP)</small></div>' +
          '<div class="stat-pill median"><span>召回率 Recall</span><strong id="rocRecall">' + (m.recall * 100).toFixed(1) + '%</strong><small>TP / (TP + FN)</small></div>' +
          '<div class="stat-pill std"><span>F1 分数</span><strong id="rocF1">' + m.f1.toFixed(3) + '</strong><small>2PR / (P + R)</small></div>' +
          '<div class="stat-pill mean"><span>准确率 Accuracy</span><strong id="rocAccuracy">' + (m.accuracy * 100).toFixed(1) + '%</strong><small>(TP + TN) / N</small></div>' +
          '<div class="stat-pill median"><span>FPR 假正率</span><strong id="rocFPR">' + m.fpr.toFixed(3) + '</strong><small>FP / (FP + TN)</small></div>' +
          '<div class="stat-pill std"><span>TPR 真正率</span><strong id="rocTPR">' + m.tpr.toFixed(3) + '</strong><small>= Recall</small></div>' +
        '</div>' +
        '<div class="lab-insight" id="rocInsight"></div>' +
        '<p class="lab-note java-note">Java 视角：阈值像接口熔断 / 风控规则里的分数阈值——调低阈值所有可疑请求都拦截（召回高、误报多），调高阈值只拦截最确定的（精确高、漏报多）。AUC 衡量的是“模型本身的排序能力”，与阈值无关；线上选阈值必须结合业务误报 / 漏报成本与混淆矩阵一起看。</p>' +
      '</div>' +
    '</div>';
  }

  /* ==================== 实验 5：智能客服多轮对话 & Bad Case 归因模拟器 ==================== */

  var CHAT_SCENARIOS = [
    {
      id: 'flight',
      tab: '① 订机票缺槽追问',
      brief: '缺槽位时不硬调接口，多轮追问补齐',
      title: '订机票：缺少关键槽位，多轮追问补齐',
      intent: 'book_flight（订机票）',
      confidence: 0.93,
      slots: [
        { name: '出发城市', value: '北京', filled: true },
        { name: '到达城市', value: '上海', filled: true },
        { name: '出发日期', value: '下周三', filled: true }
      ],
      messages: [
        { role: 'user', text: '帮我订一张去上海的机票' },
        { role: 'bot', text: '好的，请问您从哪个城市出发、计划哪天走呢？' },
        { role: 'user', text: '从北京出发，下周三' },
        { role: 'bot', text: '已识别：北京 → 上海，下周三出发。正在为您查询可选航班…' }
      ],
      action: '多轮追问缺失槽位（出发城市 / 出发日期）→ 补齐后调用订票 API',
      lowAction: '低于拒识阈值：先澄清意图并给出“订机票 / 查订单”候选，无法确认则转人工',
      note: '槽位未齐时不硬调接口，先用追问把必填 Slot 补全。'
    },
    {
      id: 'weather',
      tab: '② 查天气多轮上下文继承',
      brief: '“那后天呢”继承上一轮城市=上海',
      title: '查天气：多轮上下文继承“那后天呢”',
      intent: 'weather_query（天气查询）',
      confidence: 0.88,
      slots: [
        { name: '城市', value: '上海（继承上一轮）', filled: true },
        { name: '日期', value: '后天（相对时间解析）', filled: true }
      ],
      messages: [
        { role: 'user', text: '上海今天天气怎么样？' },
        { role: 'bot', text: '上海今天多云，18~24℃，东南风 3 级。' },
        { role: 'user', text: '那后天呢？' },
        { role: 'bot', text: '上海后天小雨，16~21℃，建议带伞。' }
      ],
      action: '继承上一轮上下文槽位（城市=上海），只解析新增槽位（日期=后天）后调用天气 API',
      lowAction: '低于拒识阈值：追问“您想查哪个城市后天的天气？”而不是硬猜上下文',
      note: '多轮上下文继承：不要把“那后天呢”当成孤立句子重新问城市。'
    },
    {
      id: 'vague',
      tab: '③ 低置信度模糊提问',
      brief: '置信度 0.42，对比拒识阈值看兜底',
      title: '模糊提问：低置信度触发候选澄清 / 拒识兜底',
      intent: 'refund / order_query（意图模糊，候选 2 个）',
      confidence: 0.42,
      slots: [
        { name: '业务意图', value: '不确定（候选：退款进度 / 订单查询）', filled: false },
        { name: '订单号', value: '', filled: false }
      ],
      messages: [
        { role: 'user', text: '那个东西怎么还没好？' },
        { role: 'bot', text: '抱歉没太理解您的意思，您是想问：① 退款到账进度 ② 订单发货状态 ③ 其他问题？' },
        { role: 'user', text: '退款' },
        { role: 'bot', text: '好的，请提供订单号或手机号后四位，我帮您查退款进度。' }
      ],
      action: '置信度达标：按识别到的候选意图直接答复（风险：模糊提问容易答非所问）',
      lowAction: '低于拒识阈值：触发候选澄清（列出 2~3 个可能意图）→ 仍无法确认则拒识兜底转人工',
      note: '低置信度不要硬答；先澄清候选，用户仍不清楚再拒识兜底。'
    },
    {
      id: 'transfer',
      tab: '④ 情绪激动 / 赔付转人工',
      brief: '规则优先：平滑转人工并附带摘要',
      title: '赔付投诉：情绪激动 + 涉及赔付触发平滑转人工并带摘要',
      intent: 'compensation（赔付投诉）',
      confidence: 0.91,
      forceEscalate: true,
      slots: [
        { name: '用户情绪', value: '激动（负向）', filled: true },
        { name: '诉求', value: '赔付 / 投诉升级', filled: true },
        { name: '订单号', value: 'SO-20270412', filled: true }
      ],
      messages: [
        { role: 'user', text: '你们这什么破服务！连续三天都送错，必须赔钱！' },
        { role: 'bot', text: '非常理解您的心情。已为您优先转接人工专员，无需重复描述：您的订单 SO-20270412 与问题摘要已同步过去。' },
        { role: 'user', text: '赶紧的！' },
        { role: 'bot', text: '正在接入人工客服，预计等待 15 秒，请稍候…' }
      ],
      action: '规则优先：情绪激动 + 涉及赔付 → 平滑转人工，并附带会话摘要（订单号 / 诉求 / 意图 / 已尝试方案）',
      lowAction: '',
      note: '转人工不是甩锅：带上摘要和上下文，避免用户重复描述。'
    }
  ];

  var BAD_LAYERS = ['数据/知识库层', '规则阈值层', '模型层', '工程层'];

  var BAD_CASES = [
    {
      id: 'bc1',
      title: '知识库过期：问 iPhone 17 双卡，答成 iPhone 16 参数',
      detail: '用户咨询新款手机是否支持双卡，机器人确实检索到了知识条目，但命中的是旧版产品文档，答案内容与事实不符。',
      layer: '数据/知识库层',
      explain: '根因在知识库内容过期、缺少版本校验。标准修复闭环：① 定位过期知识条目 → ② 更新知识库文档并打上版本号 / 生效日期 → ③ 将问题加入回归测试集 → ④ 灰度复验检索命中结果。'
    },
    {
      id: 'bc2',
      title: '低置信度硬答：意图置信度仅 0.38 仍直接答复',
      detail: '用户“我要取消订单”被识别为“查询订单”，置信度只有 0.38，但系统未触发澄清或拒识兜底，直接输出查询模板导致答非所问。',
      layer: '规则阈值层',
      explain: '根因是拒识阈值设置过低、缺少低置信度兜底规则。标准修复闭环：① 提高拒识阈值并配置澄清 / 转人工规则 → ② 对临界意图补规则与同义词 → ③ 用线上日志回放验证误答率 → ④ 小流量灰度观察后再全量。'
    },
    {
      id: 'bc3',
      title: '会话串线：用户消息进入后机器人重复上一轮回复',
      detail: '用户发送新问题后一直收到上一位用户的回复。排查发现多轮会话缓存 key 用了错误的分片字段，导致不同会话串读上下文。',
      layer: '工程层',
      explain: '根因在会话缓存 key / 上下文隔离的工程实现，不是模型或知识问题。标准修复闭环：① 修正缓存 key 生成与隔离逻辑 → ② 补会话级监控与串线告警 → ③ 修复后灰度发布并回归压测 → ④ 复盘值班与回滚预案。'
    }
  ];

  function currentChatScenario() {
    var id = labsState.chat.scenario;
    for (var i = 0; i < CHAT_SCENARIOS.length; i++) {
      if (CHAT_SCENARIOS[i].id === id) return CHAT_SCENARIOS[i];
    }
    return CHAT_SCENARIOS[0];
  }

  function chatDecisionFor(scn, threshold) {
    var conf = scn.confidence;
    var t = threshold;
    if (scn.forceEscalate) {
      return {
        tone: 'warning',
        status: '规则优先',
        title: scn.action,
        rule: '强制规则优先级：情绪激动 + 涉及赔付 → 不受拒识阈值影响，直接平滑转人工并携带会话摘要（置信度 ' + conf.toFixed(2) + ' vs 阈值 ' + t.toFixed(2) + '）'
      };
    }
    if (conf < t) {
      return {
        tone: 'danger',
        status: '低于拒识阈值',
        title: scn.lowAction || '低于拒识阈值：触发澄清候选 / 拒识兜底（转人工）',
        rule: '置信度 ' + conf.toFixed(2) + ' < 拒识阈值 ' + t.toFixed(2) + ' → 不得直接硬答，必须澄清候选或拒识兜底'
      };
    }
    return {
      tone: 'success',
      status: '置信度达标',
      title: scn.action,
      rule: '置信度 ' + conf.toFixed(2) + ' ≥ 拒识阈值 ' + t.toFixed(2) + ' → 按识别意图继续执行'
    };
  }

  function renderChatBubbles(scn) {
    var html = '';
    for (var i = 0; i < scn.messages.length; i++) {
      var msg = scn.messages[i];
      var isUser = msg.role === 'user';
      html += '<div class="chat-bubble-row ' + (isUser ? 'is-user' : 'is-bot') + '">' +
        '<span class="chat-avatar" aria-hidden="true">' + (isUser ? '我' : 'AI') + '</span>' +
        '<div class="chat-bubble"><small>' + (isUser ? '用户' : '智能客服') + '</small><p>' + esc(msg.text) + '</p></div>' +
      '</div>';
    }
    return html;
  }

  function renderChatSlots(scn) {
    var html = '';
    for (var i = 0; i < scn.slots.length; i++) {
      var s = scn.slots[i];
      html += '<span class="slot-chip ' + (s.filled ? 'is-filled' : 'is-missing') + '">' +
        '<i aria-hidden="true">' + (s.filled ? '✓' : '!') + '</i>' +
        '<span class="slot-name">' + esc(s.name) + '</span>' +
        '<strong>' + esc(s.filled ? s.value : '缺失，待追问') + '</strong>' +
      '</span>';
    }
    return html;
  }

  function renderBadCaseTriage() {
    var html = '';
    for (var i = 0; i < BAD_CASES.length; i++) {
      var c = BAD_CASES[i];
      var chosen = labsState.chat.badcase[c.id] || '';
      var answered = !!chosen;
      var correct = chosen === c.layer;
      var opts = '';
      for (var j = 0; j < BAD_LAYERS.length; j++) {
        var layer = BAD_LAYERS[j];
        var cls = 'bc-option';
        if (answered) {
          if (layer === c.layer) cls += ' is-correct';
          else if (layer === chosen) cls += ' is-wrong';
          if (layer === chosen) cls += ' is-selected';
        }
        opts += '<button type="button" class="' + cls + '" data-bc-case="' + esc(c.id) + '" data-bc-layer="' + esc(layer) + '"' + (answered ? ' disabled' : '') + '>' + esc(layer) + '</button>';
      }
      html += '<article class="bc-card' + (answered ? (correct ? ' is-correct' : ' is-wrong') : '') + '">' +
        '<div class="bc-head"><span class="badge neutral">Case ' + (i + 1) + '</span><h4>' + esc(c.title) + '</h4></div>' +
        '<p class="bc-detail">' + esc(c.detail) + '</p>' +
        '<div class="bc-options" role="group" aria-label="根因层级选择">' + opts + '</div>' +
        (answered
          ? '<div class="bc-result ' + (correct ? 'correct' : 'wrong') + '">' +
              '<strong>' + (correct ? '✓ 判断正确！根因：' : '✗ 再想想～正确根因：') + esc(c.layer) + '</strong>' +
              '<p>' + esc(c.explain) + '</p>' +
            '</div>'
          : '') +
      '</article>';
    }
    return html;
  }

  function updateBadCaseScore() {
    var answered = 0;
    var correct = 0;
    for (var i = 0; i < BAD_CASES.length; i++) {
      var chosen = labsState.chat.badcase[BAD_CASES[i].id];
      if (chosen) {
        answered += 1;
        if (chosen === BAD_CASES[i].layer) correct += 1;
      }
    }
    var el = rootEl && rootEl.querySelector('#bcScore');
    if (el) el.textContent = '已答对 ' + correct + ' / ' + BAD_CASES.length + ' 题' + (answered ? '（已答 ' + answered + '）' : '');
  }

  function updateChatUI() {
    if (!rootEl) return;
    var scn = currentChatScenario();
    var threshold = clamp(Number(labsState.chat.threshold) || 0.6, 0.2, 0.9);
    threshold = Math.round(threshold * 20) / 20;
    labsState.chat.threshold = threshold;
    var decision = chatDecisionFor(scn, threshold);

    var scenBtns = rootEl.querySelectorAll('[data-chat-scenario]');
    for (var i = 0; i < scenBtns.length; i++) {
      var b = scenBtns[i];
      if (b.getAttribute('data-chat-scenario') === scn.id) b.classList.add('is-active');
      else b.classList.remove('is-active');
    }

    var bubbles = rootEl.querySelector('#chatBubbles');
    if (bubbles) bubbles.innerHTML = renderChatBubbles(scn);
    setTextById('#chatIntent', scn.intent);
    var confFill = rootEl.querySelector('#chatConfFill');
    if (confFill) confFill.style.width = (scn.confidence * 100).toFixed(1) + '%';
    var marker = rootEl.querySelector('#chatThresholdMarker');
    if (marker) marker.style.left = (threshold * 100).toFixed(1) + '%';
    setTextById('#chatConfValue', scn.confidence.toFixed(2));
    setTextById('#chatThresholdVal', threshold.toFixed(2));
    setTextById('#chatThresholdLabel', threshold.toFixed(2));
    var range = rootEl.querySelector('#chatThreshold');
    if (range && Math.abs(Number(range.value) - threshold) > 1e-9) range.value = String(threshold);

    var slotEl = rootEl.querySelector('#chatSlots');
    if (slotEl) slotEl.innerHTML = renderChatSlots(scn);

    setBadge(rootEl.querySelector('#chatStatusBadge'), decision.status, decision.tone);
    var decEl = rootEl.querySelector('#chatDecision');
    if (decEl) {
      decEl.className = 'chat-decision tone-' + decision.tone;
      decEl.innerHTML = '<div class="chat-decision-head"><span>系统决策动作</span><span class="badge ' + decision.tone + '">' + esc(decision.status) + '</span></div>' +
        '<strong>' + esc(decision.title) + '</strong>' +
        '<p>' + esc(decision.rule) + '</p>' +
        '<p class="chat-note">' + esc(scn.note) + '</p>';
    }
    var triage = rootEl.querySelector('#bcTriage');
    if (triage) triage.innerHTML = renderBadCaseTriage();
    updateBadCaseScore();
  }

  function initChat() {
    if (!rootEl) return;
    var wrap = rootEl.querySelector('#chatLabWrap');
    if (!wrap) return;
    var range = wrap.querySelector('#chatThreshold');
    if (range) {
      range.value = String(labsState.chat.threshold);
      range.addEventListener('input', function () {
        labsState.chat.threshold = clamp(parseFloat(range.value) || 0.6, 0.2, 0.9);
        updateChatUI();
      });
    }
    wrap.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var scenBtn = t.closest('[data-chat-scenario]');
      if (scenBtn) {
        labsState.chat.scenario = scenBtn.getAttribute('data-chat-scenario') || 'flight';
        updateChatUI();
        return;
      }
      var bcOpt = t.closest('[data-bc-layer]');
      if (bcOpt && !bcOpt.disabled) {
        var cid = bcOpt.getAttribute('data-bc-case');
        if (cid && !labsState.chat.badcase[cid]) {
          labsState.chat.badcase[cid] = bcOpt.getAttribute('data-bc-layer');
          updateChatUI();
        }
        return;
      }
      var resetBtn = t.closest('#bcReset');
      if (resetBtn) {
        labsState.chat.badcase = {};
        updateChatUI();
      }
    });
    updateChatUI();
  }

  function renderChatLab() {
    var scn = currentChatScenario();
    var threshold = labsState.chat.threshold;
    var decision = chatDecisionFor(scn, threshold);
    var scenButtons = '';
    for (var i = 0; i < CHAT_SCENARIOS.length; i++) {
      var s = CHAT_SCENARIOS[i];
      scenButtons += '<button type="button" class="chat-scenario-btn' + (s.id === scn.id ? ' is-active' : '') + '" data-chat-scenario="' + esc(s.id) + '">' +
        '<strong>' + esc(s.tab) + '</strong><small>' + esc(s.brief) + '</small>' +
      '</button>';
    }
    return '<div class="lab-grid lab-grid-chat" id="chatLabWrap">' +
      '<div class="card lab-controls-card chat-dialog-card">' +
        '<div class="card-head-row"><h3>4 个典型对话场景</h3><span class="muted-small">点击卡片一键切换</span></div>' +
        '<div class="chat-scenario-grid">' + scenButtons + '</div>' +
        '<div class="chat-window">' +
          '<div class="chat-window-head"><strong>' + esc(scn.title) + '</strong><span class="muted-small">多轮对话气泡流</span></div>' +
          '<div class="chat-bubbles" id="chatBubbles">' + renderChatBubbles(scn) + '</div>' +
        '</div>' +
        '<p class="lab-note">提示：切到场景 ③ 后拖动右侧拒识阈值滑块，观察“置信度 0.42”与阈值的关系如何改变系统决策；场景 ④ 演示规则优先级高于置信度。</p>' +
      '</div>' +
      '<div class="card lab-controls-card chat-inspector-card">' +
        '<div class="card-head-row"><h3>训练师透视面板</h3><span class="badge success" id="chatStatusBadge">' + esc(decision.status) + '</span></div>' +
        '<div class="chat-field">' +
          '<span class="chat-field-label">识别到的 Intent 意图</span>' +
          '<strong class="chat-intent" id="chatIntent">' + esc(scn.intent) + '</strong>' +
        '</div>' +
        '<div class="chat-field">' +
          '<span class="chat-field-label">置信度 Confidence（对比拒识阈值）</span>' +
          '<div class="conf-bar-wrap">' +
            '<div class="conf-bar">' +
              '<div class="conf-fill" id="chatConfFill" style="width:' + (scn.confidence * 100).toFixed(1) + '%"></div>' +
              '<div class="conf-threshold-marker" id="chatThresholdMarker" style="left:' + (threshold * 100).toFixed(1) + '%" title="拒识阈值"></div>' +
            '</div>' +
            '<span class="conf-value" id="chatConfValue">' + scn.confidence.toFixed(2) + '</span>' +
          '</div>' +
          '<div class="conf-legend"><span>0.00</span><span>拒识阈值 <strong id="chatThresholdVal">' + threshold.toFixed(2) + '</strong></span><span>1.00</span></div>' +
        '</div>' +
        '<div class="big-slider-row chat-threshold-row">' +
          '<div class="big-slider-head"><label for="chatThreshold">拒识阈值滑块（0.20 ~ 0.90）</label><div class="big-slider-val"><span id="chatThresholdLabel">' + threshold.toFixed(2) + '</span></div></div>' +
          '<input type="range" id="chatThreshold" min="0.20" max="0.90" step="0.05" value="' + threshold + '" aria-label="拒识阈值，0.20 到 0.90，步长 0.05">' +
          '<div class="range-scale"><span>0.20 宽松</span><span>0.55</span><span>0.90 严格</span></div>' +
        '</div>' +
        '<div class="chat-field">' +
          '<span class="chat-field-label">Slot 槽位状态（已填 / 缺失）</span>' +
          '<div class="slot-list" id="chatSlots">' + renderChatSlots(scn) + '</div>' +
        '</div>' +
        '<div class="chat-decision tone-' + decision.tone + '" id="chatDecision">' +
          '<div class="chat-decision-head"><span>系统决策动作</span><span class="badge ' + decision.tone + '">' + esc(decision.status) + '</span></div>' +
          '<strong>' + esc(decision.title) + '</strong>' +
          '<p>' + esc(decision.rule) + '</p>' +
          '<p class="chat-note">' + esc(scn.note) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="card lab-result-card chat-badcase-card">' +
        '<div class="card-head-row"><h3>Bad Case 分诊互动小练</h3><span class="muted-small" id="bcScore">已答对 0 / ' + BAD_CASES.length + ' 题</span></div>' +
        '<p class="lab-desc">给出 3 个真实线上翻车 Case：先判断根因属于哪一层（数据 / 知识库层、规则阈值层、模型层、工程层），再查看标准修复闭环。训练师的日常就是把“翻车”定位到可执行的修复动作。</p>' +
        '<div id="bcTriage" class="bc-list">' + renderBadCaseTriage() + '</div>' +
        '<div class="btn-row"><button type="button" class="btn btn-secondary btn-sm" id="bcReset">重新做分诊小练</button></div>' +
      '</div>' +
    '</div>';
  }

  /* ==================== 15 大互动实验室目录与页面框架 ==================== */

  /* 原有 5 个微实验统一封装为与 labs-m12 / labs-m345 相同的目录协议 */
  var OLD_LAB_DEFS = [
    {
      id: 'iou',
      moduleId: 'm3',
      moduleLabel: '模块三 · 数据与标注质检',
      title: 'IoU 拉框实验室',
      subtitle: '拖拽预测框 · 实时 IoU / 命中判定',
      renderHtml: renderIoULab,
      bind: initIoU,
      cleanup: function () {}
    },
    {
      id: 'outlier',
      moduleId: 'm3',
      moduleLabel: '模块三 · 数据与标注质检',
      title: '异常值冲击实验室',
      subtitle: '滑块改变异常高薪 · Min-Max vs Z-Score',
      renderHtml: renderOutlierLab,
      bind: initOutlier,
      cleanup: function () {}
    },
    {
      id: 'kappa',
      moduleId: 'm3',
      moduleLabel: '模块三 · 数据与标注质检',
      title: "Kappa 计算器",
      subtitle: "2×2 矩阵 · 观察/偶然一致率 · 色带区间",
      renderHtml: renderKappaLab,
      bind: initKappa,
      cleanup: function () {}
    },
    {
      id: 'roc',
      moduleId: 'm5',
      moduleLabel: '模块五 · 评估指标与数据漂移',
      title: 'ROC-AUC 阈值调参实验室',
      subtitle: '混淆矩阵 · 滑块联动 · Canvas ROC 曲线',
      renderHtml: renderRocLab,
      bind: initRoc,
      cleanup: function () {}
    },
    {
      id: 'chat',
      moduleId: 'm4',
      moduleLabel: '模块四 · 业务分析与 Bad Case',
      title: '智能客服与 Bad Case 模拟器',
      subtitle: '多轮对话 · Intent/Slot · 拒识阈值 · 分诊小练',
      renderHtml: renderChatLab,
      bind: initChat,
      cleanup: function () {}
    }
  ];

  var MODULE_FILTER_LABELS = [
    { id: 'all', label: '全部' },
    { id: 'm1', label: '模块一·法规' },
    { id: 'm2', label: '模块二·AI与算法' },
    { id: 'm3', label: '模块三·数据与标注' },
    { id: 'm4', label: '模块四·业务客服' },
    { id: 'm5', label: '模块五·评估漂移' }
  ];

  var LAB_ID_ALIASES = { chatbot: 'chat' };

  var catalogCache = null;
  var activeCleanup = null;

  function moduleIdLabel(moduleId) {
    if (moduleId === 'm1') return '模块一 · 法规与伦理';
    if (moduleId === 'm2') return '模块二 · AI 与算法';
    if (moduleId === 'm3') return '模块三 · 数据与标注质检';
    if (moduleId === 'm4') return '模块四 · 业务分析与 Bad Case';
    if (moduleId === 'm5') return '模块五 · 评估指标与数据漂移';
    return String(moduleId || '');
  }

  function getCatalog() {
    if (catalogCache) return catalogCache;
    var out = [];
    var seen = {};
    function push(lab) {
      if (!lab || !lab.id || seen[lab.id]) return;
      seen[lab.id] = true;
      out.push(lab);
    }
    var i;
    for (i = 0; i < OLD_LAB_DEFS.length; i++) push(OLD_LAB_DEFS[i]);
    var extras = [];
    if (Array.isArray(AI_PREP.extraLabsA)) extras = extras.concat(AI_PREP.extraLabsA);
    if (Array.isArray(AI_PREP.extraLabsB)) extras = extras.concat(AI_PREP.extraLabsB);
    for (i = 0; i < extras.length; i++) {
      var lab = extras[i];
      if (!lab || !lab.id) continue;
      push({
        id: lab.id,
        moduleId: lab.moduleId || 'm2',
        moduleLabel: lab.moduleLabel || moduleIdLabel(lab.moduleId),
        title: lab.title || lab.id,
        subtitle: lab.subtitle || '',
        renderHtml: typeof lab.renderHtml === 'function' ? lab.renderHtml : function () { return ''; },
        bind: typeof lab.bind === 'function' ? lab.bind : null,
        cleanup: typeof lab.cleanup === 'function' ? lab.cleanup : null
      });
    }
    catalogCache = out;
    return out;
  }

  function getModuleCounts() {
    var list = getCatalog();
    var counts = { all: list.length };
    for (var i = 0; i < list.length; i++) {
      counts[list[i].moduleId] = (counts[list[i].moduleId] || 0) + 1;
    }
    return counts;
  }

  function resolveLabId(raw) {
    var id = String(raw || '').trim();
    if (!id) return '';
    if (LAB_ID_ALIASES[id]) id = LAB_ID_ALIASES[id];
    var list = getCatalog();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return id;
    }
    return '';
  }

  function findLab(id) {
    var list = getCatalog();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function readQueryParams() {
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

  function cleanupActive() {
    if (typeof activeCleanup === 'function') {
      try { activeCleanup(); } catch (e) { /* ignore */ }
    }
    activeCleanup = null;
  }

  function render(container) {
    if (!container) return;
    cleanupActive();
    rootEl = container;
    var catalog = getCatalog();
    var query = readQueryParams();
    var qLab = query.id || query.tab || '';
    if (qLab) {
      var resolved = resolveLabId(qLab);
      if (resolved) {
        labsState.activeTab = resolved;
        var foundLab = findLab(resolved);
        if (foundLab) labsState.activeModuleFilter = foundLab.moduleId;
      }
    }
    if (!findLab(labsState.activeTab)) {
      labsState.activeTab = catalog.length ? catalog[0].id : 'iou';
    }
    var activeFilter = labsState.activeModuleFilter || 'all';
    if (activeFilter !== 'all') {
      var hasInFilter = false;
      for (var f = 0; f < catalog.length; f++) {
        if (catalog[f].moduleId === activeFilter) { hasInFilter = true; break; }
      }
      if (!hasInFilter) {
        activeFilter = 'all';
        labsState.activeModuleFilter = 'all';
      }
    }

    /* 按模块动态统计（全部 / M1 / M2 / M3 / M4 / M5） */
    var counts = getModuleCounts();
    var filterHtml = '';
    for (var mf = 0; mf < MODULE_FILTER_LABELS.length; mf++) {
      var mfItem = MODULE_FILTER_LABELS[mf];
      var cnt = counts[mfItem.id] || 0;
      var filterActive = activeFilter === mfItem.id;
      filterHtml += '<button type="button" class="lab-module-chip' + (filterActive ? ' is-active' : '') + '" data-lab-module-filter="' + mfItem.id + '" role="tab" aria-selected="' + (filterActive ? 'true' : 'false') + '">' +
        esc(mfItem.label) + ' <span class="chip-count">' + cnt + '</span></button>';
    }

    var visibleLabs = activeFilter === 'all'
      ? catalog.slice()
      : catalog.filter(function (l) { return l.moduleId === activeFilter; });
    if (!visibleLabs.length) visibleLabs = catalog.slice();
    var activeStillVisible = false;
    for (var v = 0; v < visibleLabs.length; v++) {
      if (visibleLabs[v].id === labsState.activeTab) { activeStillVisible = true; break; }
    }
    if (!activeStillVisible && visibleLabs.length) labsState.activeTab = visibleLabs[0].id;
    var active = findLab(labsState.activeTab) || visibleLabs[0];

    var tabsHtml = '';
    for (var t = 0; t < visibleLabs.length; t++) {
      var labItem = visibleLabs[t];
      var isActive = labItem.id === active.id;
      var idxNum = catalog.indexOf(labItem) + 1;
      tabsHtml += '<button type="button" class="lab-card-tab' + (isActive ? ' is-active' : '') + '" data-lab-tab="' + esc(labItem.id) + '" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '">' +
        '<span class="lab-card-index">' + (idxNum < 10 ? '0' + idxNum : idxNum) + '</span>' +
        '<span class="lab-card-body">' +
          '<span class="lab-card-meta">' + esc(labItem.moduleLabel || moduleIdLabel(labItem.moduleId)) + '</span>' +
          '<strong>' + esc(labItem.title) + '</strong>' +
          '<small>' + esc(labItem.subtitle) + '</small>' +
        '</span>' +
      '</button>';
    }

    var html = '<div class="labs-shell">' +
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow-row"><span class="eyebrow">5 大模块 · 15 大互动实验室</span><span class="eyebrow pill-soft">动手理解公式 · 覆盖全部 5 大模块</span></div>' +
          '<h1>15 大互动实验室</h1>' +
          '<p class="page-sub">把 IoU、异常值冲击、Cohen\'s Kappa、ROC-AUC 阈值调参、智能客服 Bad Case、法规红线沙盒、SVM 核函数、梯度消失、集成学习、CNN/Transformer、RAG 与 Temperature、SMOTE 数据泄露、多模态标注、过拟合 K 折与数据漂移回归指标全部变成可以拖动、滑动、点选、试算的实验室，考场上不再死记公式。</p>' +
        '</div>' +
      '</div>' +
      '<div class="lab-module-filter" role="tablist" aria-label="按模块筛选微实验">' + filterHtml + '</div>' +
      '<div class="lab-catalog-grid" role="tablist" aria-label="15 大互动实验室目录">' + tabsHtml + '</div>' +
      '<div class="lab-panel" id="labPanel">' + active.renderHtml() + '</div>' +
    '</div>';
    container.innerHTML = html;

    var filterBtns = container.querySelectorAll('[data-lab-module-filter]');
    for (var fb = 0; fb < filterBtns.length; fb++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          labsState.activeModuleFilter = btn.getAttribute('data-lab-module-filter') || 'all';
          cleanupActive();
          render(rootEl);
        });
      })(filterBtns[fb]);
    }

    var tabBtns = container.querySelectorAll('[data-lab-tab]');
    for (var i = 0; i < tabBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-lab-tab');
          if (!id || id === labsState.activeTab) return;
          cleanupActive();
          labsState.activeTab = id;
          render(rootEl);
          var newActive = rootEl.querySelector('[data-lab-tab="' + id + '"]');
          if (newActive && newActive.focus) {
            try { newActive.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
          }
          try { global.scrollTo(0, 0); } catch (e2) { /* ignore */ }
        });
      })(tabBtns[i]);
    }

    /* 绑定当前激活实验室（切换前已自动调用上一个实验的 cleanup） */
    var panel = rootEl.querySelector('#labPanel');
    if (active && typeof active.bind === 'function') {
      activeCleanup = active.cleanup || null;
      active.bind(panel);
    } else {
      activeCleanup = active ? (active.cleanup || null) : null;
    }
  }

  function onLeave() {
    cleanupActive();
    rootEl = null;
  }

  AI_PREP.labs = {
    render: render,
    onLeave: onLeave,
    getCatalog: getCatalog,
    getModuleCounts: getModuleCounts,
    _getCatalog: getCatalog,
    _moduleCounts: getModuleCounts,
    _state: labsState,
    /* 暴露纯计算函数，便于自测与二期复用 */
    _computeIoU: computeIoU,
    _computeOutlierStats: computeOutlierStats,
    _computeKappa: computeKappa,
    _kappaBand: kappaBand,
    _computeRocMetrics: computeRocMetrics,
    _computeRocCurve: computeRocCurve,
    _computeAuc: computeAuc,
    _bestF1Threshold: bestF1Threshold,
    _rocData: ROC_DATA,
    _chatScenarios: CHAT_SCENARIOS,
    _badCases: BAD_CASES,
    _chatDecisionFor: chatDecisionFor,
    _presets: { iou: IOU_PRESETS, kappa: KAPPA_PRESETS }
  };
})(window);
