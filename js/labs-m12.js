/*
 * 二期交互微实验 A 组（W7）
 * 1) law-sandbox    模块一：AI 法规与合规红线判定沙盒
 * 2) svm-kernel     模块二：SVM 最大间隔、支持向量 & RBF 核函数实验室
 * 3) nn-activation  模块二：神经网络前向传播 & 激活函数 / 梯度消失实验室
 * 4) tree-ensemble  模块二：决策树深度剪枝 & Bagging vs Boosting 实验室
 * 5) cnn-transformer 模块二：CNN 卷积滑窗 & Transformer 自注意力实验室
 *
 * 纯原生 JS + HTML5 Canvas / SVG，零外部依赖、无 ES Module、无 fetch，
 * 兼容 file:// 与手机 390px 竖屏；挂载在 window.AI_PREP.extraLabsA。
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

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function hypot(a, b) {
    return Math.sqrt(a * a + b * b);
  }

  function nowMs() {
    if (global.performance && typeof global.performance.now === 'function') {
      return global.performance.now();
    }
    return Date.now();
  }

  function requestFrame(cb) {
    if (typeof global.requestAnimationFrame === 'function') {
      return global.requestAnimationFrame(cb);
    }
    return setTimeout(function () { cb(nowMs()); }, 16);
  }

  function cancelFrame(id) {
    if (id == null) return;
    if (typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(id);
    } else {
      clearTimeout(id);
    }
  }

  function findClosest(el, attr, stopAt) {
    while (el && el !== stopAt) {
      if (el.getAttribute && el.getAttribute(attr) !== null) return el;
      el = el.parentNode;
    }
    return null;
  }

  function safeFocus(el) {
    if (!el || typeof el.focus !== 'function') return;
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  function canvasPoint(canvas, evt, logicalW, logicalH) {
    var rect = { left: 0, top: 0, width: logicalW, height: logicalH };
    if (canvas && typeof canvas.getBoundingClientRect === 'function') {
      var r = canvas.getBoundingClientRect();
      if (r && r.width > 0) rect = r;
    }
    var cx = (evt && typeof evt.clientX === 'number') ? evt.clientX : 0;
    var cy = (evt && typeof evt.clientY === 'number') ? evt.clientY : 0;
    return {
      x: (cx - rect.left) * (logicalW / (rect.width || logicalW)),
      y: (cy - rect.top) * (logicalH / (rect.height || logicalH))
    };
  }

  function fmtPct(v, digits) {
    return (Math.round(v * Math.pow(10, digits)) / Math.pow(10, digits)).toFixed(digits) + '%';
  }

  /* ==================== 作用域样式（亮/暗主题通用） ==================== */

  var MX_CSS = [
    '.mx-lab{--mx-surface:var(--surface,var(--card,#ffffff));--mx-surface2:var(--surface-2,#f8fafc);--mx-surface3:var(--surface-3,#edf1f8);--mx-border:var(--border,#e2e8f1);--mx-border-strong:var(--border-strong,#cbd5e1);--mx-text:var(--text,#162033);--mx-text2:var(--text-secondary,#475569);--mx-muted:var(--text-muted,#77859a);--mx-primary:var(--primary,#3b63f6);--mx-primary-strong:var(--primary-strong,#2647d3);--mx-primary-soft:var(--primary-soft,#eaf0ff);--mx-success:var(--success,#0f9f77);--mx-success-strong:var(--success-strong,#0a7d5d);--mx-success-soft:var(--success-soft,#e6f7f1);--mx-danger:var(--danger,#dc3f4d);--mx-danger-soft:var(--danger-soft,#fdecee);--mx-warning:var(--warning,#a86400);--mx-warning-soft:var(--warning-soft,#fff4dc);--mx-info:var(--info,#2474d8);--mx-info-soft:var(--info-soft,#e8f3ff);--mx-mono:var(--mono,"Cascadia Code",Consolas,"Courier New",monospace);color:var(--mx-text);font-size:13px;line-height:1.6;min-width:0;max-width:100%;}',
    '.mx-lab *{box-sizing:border-box;}',
    '.mx-lab .mx-grid{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,0.92fr);gap:16px;align-items:start;min-width:0;}',
    '.mx-lab .mx-grid-even{grid-template-columns:repeat(2,minmax(0,1fr));}',
    '.mx-lab .mx-stack{display:flex;flex-direction:column;gap:14px;min-width:0;}',
    '.mx-lab .mx-card{padding:18px;min-width:0;border-radius:16px;background:var(--mx-surface);border:1px solid var(--mx-border);box-shadow:var(--shadow-sm,0 2px 8px rgba(22,32,51,.05));}',
    '.mx-lab .mx-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;}',
    '.mx-lab h3{margin:0;font-size:15px;font-weight:800;color:var(--mx-text);line-height:1.45;}',
    '.mx-lab h4{margin:0;font-size:13.5px;font-weight:800;color:var(--mx-text);line-height:1.5;}',
    '.mx-lab .mx-desc{margin:0 0 12px;color:var(--mx-text2);font-size:12.8px;line-height:1.75;}',
    '.mx-lab .mx-note{margin:10px 0 0;color:var(--mx-muted);font-size:12px;line-height:1.7;}',
    '.mx-lab .mx-hidden{display:none !important;}',
    '.mx-lab .mx-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}',
    '.mx-lab .btn{padding:9px 13px;font-size:13px;}',
    '.mx-lab .btn.btn-sm{padding:7px 11px;font-size:12.5px;}',
    '.mx-lab .btn.btn-xs{padding:5px 9px;font-size:11.5px;}',
    '.mx-lab .btn.is-active{border-color:var(--mx-primary);background:var(--mx-primary-soft);color:var(--mx-primary-strong);box-shadow:0 0 0 2px rgba(59,99,246,.10);}',
    '.mx-lab .btn-primary.is-active{border-color:transparent;background:linear-gradient(135deg,#4b6bf7,#6c58e8);color:#ffffff;}',
    '.mx-lab .badge{max-width:100%;white-space:normal;}',
    '.mx-lab .mx-canvas-wrap{overflow:hidden;border:1px solid var(--mx-border);border-radius:14px;background:#f8fafc;max-width:100%;}',
    '.mx-lab .mx-canvas-wrap canvas{display:block;width:100%;max-width:100%;height:auto;touch-action:none;user-select:none;-webkit-user-select:none;cursor:default;}',
    '.mx-lab .mx-canvas-wrap canvas.is-draggable{cursor:grab;}',
    '.mx-lab .mx-canvas-wrap canvas.is-dragging{cursor:grabbing;}',
    '.mx-lab .mx-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;color:var(--mx-muted);font-size:11.5px;line-height:1.6;}',
    '.mx-lab .mx-legend span{display:inline-flex;align-items:center;gap:5px;}',
    '.mx-lab .mx-dot{display:inline-block;width:10px;height:10px;border-radius:50%;flex:0 0 auto;}',
    '.mx-lab .mx-dot.blue{background:#3b82f6;}',
    '.mx-lab .mx-dot.red{background:#ef4444;}',
    '.mx-lab .mx-dot.gold{background:transparent;border:2.5px solid #f59e0b;width:12px;height:12px;}',
    '.mx-lab .mx-dot.green{background:#10b981;}',
    '.mx-lab .mx-dot.orange{background:#f97316;}',
    '.mx-lab .mx-slider-row{display:grid;grid-template-columns:96px minmax(0,1fr) 58px;align-items:center;gap:10px;margin:8px 0;color:var(--mx-text2);font-size:12px;}',
    '.mx-lab .mx-slider-row label{font-weight:700;white-space:nowrap;}',
    '.mx-lab .mx-slider-row output{font-family:var(--mx-mono);font-weight:700;text-align:right;color:var(--mx-text);font-size:12px;font-variant-numeric:tabular-nums;}',
    '.mx-lab .mx-callout{padding:10px 12px;border-radius:12px;border:1px solid var(--mx-border);background:var(--mx-surface2);color:var(--mx-text2);font-size:12.5px;line-height:1.72;overflow-wrap:anywhere;}',
    '.mx-lab .mx-callout.is-info{background:var(--mx-info-soft);border-color:rgba(36,116,216,.28);color:var(--mx-text);}',
    '.mx-lab .mx-callout.is-success{background:var(--mx-success-soft);border-color:rgba(15,159,119,.30);color:var(--mx-text);}',
    '.mx-lab .mx-callout.is-warning{background:var(--mx-warning-soft);border-color:rgba(168,100,0,.32);color:var(--mx-text);}',
    '.mx-lab .mx-callout.is-danger{background:var(--mx-danger-soft);border-color:rgba(220,63,77,.32);color:var(--mx-text);}',
    '.mx-lab .mx-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:9px;}',
    '.mx-lab .mx-stat{padding:10px 11px;border:1px solid var(--mx-border);border-radius:12px;background:var(--mx-surface2);display:flex;flex-direction:column;gap:2px;min-width:0;}',
    '.mx-lab .mx-stat span{color:var(--mx-muted);font-size:11px;line-height:1.4;}',
    '.mx-lab .mx-stat strong{font-family:var(--mx-mono);font-size:16px;color:var(--mx-text);line-height:1.3;overflow-wrap:anywhere;}',
    '.mx-lab .mx-stat small{color:var(--mx-muted);font-size:10.5px;line-height:1.4;}',
    '.mx-lab .mx-formula{padding:10px 12px;border:1px dashed var(--mx-border-strong);border-radius:12px;background:var(--mx-surface2);font-family:var(--mx-mono);font-size:11.8px;line-height:1.75;color:var(--mx-text);overflow-wrap:anywhere;word-break:break-word;max-width:100%;}',
    '.mx-lab .mx-formula strong{color:var(--mx-primary-strong);font-size:13px;white-space:nowrap;}',
    '.mx-lab .mx-section{margin-top:14px;padding-top:14px;border-top:1px dashed var(--mx-border);}',
    '.mx-lab .mx-java{margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--mx-surface2);color:var(--mx-text2);font-size:12px;line-height:1.75;}',
    '.mx-lab .mx-chart-box{margin-top:12px;border:1px solid var(--mx-border);border-radius:12px;background:var(--mx-surface2);padding:8px;max-width:100%;}',
    '.mx-lab .mx-chart-box svg{display:block;width:100%;height:auto;max-width:100%;}',
    '.mx-lab .mx-grid-line{stroke:var(--mx-border);stroke-width:1;}',
    '.mx-lab .mx-axis-line{stroke:var(--mx-border-strong);stroke-width:1;}',
    '.mx-lab .mx-chart-txt{fill:var(--mx-muted);font-size:9.5px;font-family:var(--mono);}',
    '.mx-lab .mx-chart-lbl{fill:var(--mx-text2);font-size:10.5px;font-weight:700;}',
    /* 实验 1：法规沙盒 */
    '.mx-lab .mx-law-scenarios{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-bottom:12px;}',
    '.mx-lab .mx-law-scn{display:flex;align-items:flex-start;gap:6px;text-align:left;padding:9px 10px;border:1px solid var(--mx-border);border-radius:11px;background:var(--mx-surface2);color:var(--mx-text);font-size:12px;line-height:1.45;cursor:pointer;transition:border-color .15s ease,background .15s ease;}',
    '.mx-lab .mx-law-scn:hover{border-color:var(--mx-primary);}',
    '.mx-lab .mx-law-scn.is-active{border-color:var(--mx-primary);background:var(--mx-primary-soft);color:var(--mx-primary-strong);font-weight:700;}',
    '.mx-lab .mx-law-scn.is-passed{border-color:rgba(15,159,119,.45);}',
    '.mx-lab .mx-law-scn-no{flex:0 0 auto;font-family:var(--mx-mono);font-size:11px;font-weight:800;color:var(--mx-primary);}',
    '.mx-lab .mx-law-scn.is-passed .mx-law-scn-no{color:var(--mx-success);}',
    '.mx-lab .mx-law-case{padding:13px 14px;border:1px solid var(--mx-border);border-radius:13px;background:var(--mx-surface2);}',
    '.mx-lab .mx-law-case-tag{display:inline-block;margin-bottom:6px;padding:2px 8px;border-radius:999px;background:var(--mx-primary-soft);color:var(--mx-primary-strong);font-size:11px;font-weight:700;}',
    '.mx-lab .mx-law-case h4{margin:0 0 6px;font-size:14px;line-height:1.55;}',
    '.mx-lab .mx-law-case p{margin:0;font-size:12.8px;line-height:1.8;color:var(--mx-text2);}',
    '.mx-lab .mx-law-field{margin-bottom:13px;}',
    '.mx-lab .mx-law-field-title{display:flex;align-items:center;gap:6px;margin:0 0 8px;font-size:12.5px;font-weight:800;color:var(--mx-text);}',
    '.mx-lab .mx-law-opts{display:flex;flex-wrap:wrap;gap:7px;}',
    '.mx-lab .mx-law-opt{padding:8px 11px;border:1.5px solid var(--mx-border);border-radius:11px;background:var(--mx-surface2);color:var(--mx-text);font-size:12.2px;font-weight:600;line-height:1.45;text-align:left;cursor:pointer;transition:border-color .15s ease,background .15s ease;max-width:100%;}',
    '.mx-lab .mx-law-opt:hover{border-color:var(--mx-primary);}',
    '.mx-lab .mx-law-opt.is-sel{border-color:var(--mx-primary);background:var(--mx-primary-soft);color:var(--mx-primary-strong);font-weight:800;box-shadow:0 0 0 2px rgba(59,99,246,.12);}',
    '.mx-lab .mx-law-opt.is-verdict.is-violation.is-sel{border-color:var(--mx-danger);background:var(--mx-danger-soft);color:var(--mx-danger);box-shadow:0 0 0 2px rgba(220,63,77,.12);}',
    '.mx-lab .mx-law-opt.is-verdict.is-compliant.is-sel{border-color:var(--mx-success);background:var(--mx-success-soft);color:var(--mx-success-strong);box-shadow:0 0 0 2px rgba(15,159,119,.12);}',
    '.mx-lab .mx-audit{padding:14px 15px;border:1px solid var(--mx-border);border-radius:14px;background:var(--mx-surface2);}',
    '.mx-lab .mx-audit.is-pass{border-left:4px solid var(--mx-success);}',
    '.mx-lab .mx-audit.is-fail{border-left:4px solid var(--mx-danger);}',
    '.mx-lab .mx-audit-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;}',
    '.mx-lab .mx-stamp{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border:2px solid currentColor;border-radius:8px;font-size:12px;font-weight:900;letter-spacing:.5px;}',
    '.mx-lab .mx-stamp.is-violation{color:var(--mx-danger);background:var(--mx-danger-soft);}',
    '.mx-lab .mx-stamp.is-compliant{color:var(--mx-success-strong);background:var(--mx-success-soft);}',
    '.mx-lab .mx-audit-wrong{padding:9px 11px;border-radius:10px;background:var(--mx-danger-soft);border:1px solid rgba(220,63,77,.28);color:var(--mx-text);font-size:12.3px;line-height:1.7;margin-bottom:10px;}',
    '.mx-lab .mx-audit-block{margin-top:10px;}',
    '.mx-lab .mx-audit-block h5{margin:0 0 4px;font-size:11.5px;font-weight:800;color:var(--mx-muted);letter-spacing:.3px;}',
    '.mx-lab .mx-audit-block p{margin:0;font-size:12.6px;line-height:1.78;color:var(--mx-text2);}',
    '.mx-lab .mx-audit-block ul{margin:0;padding-left:17px;font-size:12.4px;line-height:1.78;color:var(--mx-text2);}',
    '.mx-lab .mx-audit-block li{margin-bottom:4px;}',
    '.mx-lab .mx-audit-legal{font-weight:800;color:var(--mx-text);}',
    '.mx-lab .mx-audit-placeholder{padding:16px 14px;border:1px dashed var(--mx-border-strong);border-radius:13px;background:var(--mx-surface2);color:var(--mx-text2);font-size:12.6px;line-height:1.8;text-align:center;}',
    '.mx-lab .mx-audit-placeholder strong{display:block;margin-bottom:4px;color:var(--mx-text);font-size:13.5px;}',
    /* 实验 2：SVM */
    '.mx-lab .mx-svm-msg{margin-top:12px;font-weight:700;}',
    '.mx-lab .mx-svm-stats{margin-top:10px;}',
    '.mx-lab .mx-svm-c{margin-top:12px;padding-top:12px;border-top:1px dashed var(--mx-border);}',
    /* 实验 3：激活函数 & Softmax */
    '.mx-lab .mx-nn-acts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px;}',
    '.mx-lab .mx-nn-act{padding:9px 10px;border:1.5px solid var(--mx-border);border-radius:11px;background:var(--mx-surface2);color:var(--mx-text);font-size:12.5px;font-weight:700;cursor:pointer;text-align:center;line-height:1.4;transition:border-color .15s ease,background .15s ease;}',
    '.mx-lab .mx-nn-act.is-active{border-color:var(--mx-primary);background:var(--mx-primary-soft);color:var(--mx-primary-strong);box-shadow:0 0 0 2px rgba(59,99,246,.10);}',
    '.mx-lab .mx-nn-banner{margin-top:12px;min-height:58px;}',
    '.mx-lab .mx-softmax{margin-top:14px;padding-top:14px;border-top:1px dashed var(--mx-border);}',
    '.mx-lab .mx-softmax-row{display:grid;grid-template-columns:46px minmax(0,1fr) 62px;align-items:center;gap:9px;margin:8px 0;}',
    '.mx-lab .mx-softmax-name{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:800;color:var(--mx-text);}',
    '.mx-lab .mx-softmax-track{height:14px;border-radius:999px;background:var(--mx-surface3);overflow:hidden;}',
    '.mx-lab .mx-softmax-fill{height:100%;border-radius:999px;transition:width .18s ease;}',
    '.mx-lab .mx-softmax-val{font-family:var(--mx-mono);font-size:12.3px;font-weight:800;text-align:right;color:var(--mx-text);}',
    '.mx-lab .mx-softmax-logits{display:flex;flex-direction:column;gap:2px;margin:8px 0 6px;}',
    /* 实验 4：决策树 & 集成学习 */
    '.mx-lab .mx-tree-acc{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));margin-bottom:12px;}',
    '.mx-lab .mx-acc-card{padding:10px 12px;border:1px solid var(--mx-border);border-radius:12px;background:var(--mx-surface2);min-width:0;}',
    '.mx-lab .mx-acc-card span{display:block;font-size:11px;color:var(--mx-muted);line-height:1.4;}',
    '.mx-lab .mx-acc-card strong{display:block;font-family:var(--mx-mono);font-size:21px;line-height:1.25;color:var(--mx-text);}',
    '.mx-lab .mx-acc-card small{display:block;font-size:10.5px;color:var(--mx-muted);margin-top:2px;line-height:1.4;}',
    '.mx-lab .mx-acc-bar{height:6px;border-radius:999px;background:var(--mx-surface3);overflow:hidden;margin-top:6px;}',
    '.mx-lab .mx-acc-bar i{display:block;height:100%;border-radius:999px;transition:width .2s ease;}',
    '.mx-lab .mx-tree-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;font-size:11.5px;color:var(--mx-muted);line-height:1.6;}',
    '.mx-lab .mx-tree-legend span{display:inline-flex;align-items:center;gap:5px;}',
    '.mx-lab .mx-tree-legend i{width:10px;height:10px;border-radius:50%;display:inline-block;flex:0 0 auto;}',
    '.mx-lab .mx-ens-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px;}',
    '.mx-lab .mx-bag-samples{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;}',
    '.mx-lab .mx-bag-sample{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;border:1px solid var(--mx-border);background:var(--mx-surface2);font-size:11px;color:var(--mx-text2);}',
    '.mx-lab .mx-bag-sample i{width:9px;height:9px;border-radius:50%;display:inline-block;flex:0 0 auto;}',
    '.mx-lab .mx-bag-sample i.blue{background:#3b82f6;}',
    '.mx-lab .mx-bag-sample i.red{background:#ef4444;}',
    '.mx-lab .mx-tree-cards{display:flex;flex-direction:column;gap:8px;}',
    '.mx-lab .mx-tree-card{padding:10px 12px;border:1px solid var(--mx-border);border-radius:12px;background:var(--mx-surface2);opacity:.32;transform:translateY(4px);transition:opacity .28s ease,transform .28s ease,border-color .28s ease,box-shadow .28s ease;}',
    '.mx-lab .mx-tree-card.is-on{opacity:1;transform:none;border-color:var(--mx-primary);box-shadow:0 4px 14px rgba(59,99,246,.12);}',
    '.mx-lab .mx-tree-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;}',
    '.mx-lab .mx-tree-card-title{display:inline-flex;align-items:center;gap:6px;font-weight:800;font-size:12.5px;color:var(--mx-text);}',
    '.mx-lab .mx-tree-ico{display:inline-flex;width:23px;height:23px;color:var(--mx-primary);flex:0 0 auto;}',
    '.mx-lab .mx-tree-ico svg{width:100%;height:100%;display:block;}',
    '.mx-lab .mx-tree-card-body{font-size:11.8px;line-height:1.68;color:var(--mx-text2);}',
    '.mx-lab .mx-bag-dots{display:flex;gap:4px;margin-top:6px;flex-wrap:wrap;}',
    '.mx-lab .mx-bag-dot{position:relative;width:17px;height:17px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:800;color:#ffffff;border:1.5px solid transparent;line-height:1;}',
    '.mx-lab .mx-bag-dot.blue{background:#3b82f6;}',
    '.mx-lab .mx-bag-dot.red{background:#ef4444;}',
    '.mx-lab .mx-bag-dot.is-off{background:var(--mx-surface3) !important;color:var(--mx-muted);border:1px dashed var(--mx-border-strong);}',
    '.mx-lab .mx-vote{margin-top:10px;padding:9px 11px;border-radius:11px;border:1px dashed var(--mx-border-strong);background:var(--mx-surface2);font-size:12.2px;font-weight:700;color:var(--mx-text);line-height:1.65;}',
    '.mx-lab .mx-vote.is-on{border-style:solid;border-color:var(--mx-primary);background:var(--mx-primary-soft);color:var(--mx-primary-strong);}',
    '.mx-lab .mx-boost-strip{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;}',
    '.mx-lab .mx-boost-sample{position:relative;flex:1 1 56px;min-width:54px;max-width:86px;padding:6px 6px 5px;border:1.5px solid var(--mx-border);border-radius:10px;background:var(--mx-surface2);display:flex;flex-direction:column;align-items:center;gap:3px;transition:border-color .25s ease,background .25s ease,transform .25s ease,box-shadow .25s ease;}',
    '.mx-lab .mx-boost-dot{width:12px;height:12px;border-radius:50%;display:block;}',
    '.mx-lab .mx-boost-dot.blue{background:#3b82f6;}',
    '.mx-lab .mx-boost-dot.red{background:#ef4444;}',
    '.mx-lab .mx-boost-name{font-size:10px;color:var(--mx-muted);line-height:1.2;}',
    '.mx-lab .mx-boost-w{font-family:var(--mx-mono);font-size:10px;font-weight:800;color:var(--mx-text2);line-height:1.2;}',
    '.mx-lab .mx-weight-track{width:100%;height:4px;border-radius:999px;background:var(--mx-surface3);overflow:hidden;}',
    '.mx-lab .mx-weight-fill{height:100%;width:33%;border-radius:999px;background:var(--mx-primary);transition:width .3s ease,background .3s ease;}',
    '.mx-lab .mx-boost-x{position:absolute;top:-5px;right:-5px;width:15px;height:15px;border-radius:50%;background:#dc3f4d;color:#ffffff;font-size:10px;font-weight:900;display:none;align-items:center;justify-content:center;line-height:1;}',
    '.mx-lab .mx-boost-sample.is-error{border-color:var(--mx-danger);background:var(--mx-danger-soft);transform:translateY(-2px);}',
    '.mx-lab .mx-boost-sample.is-error .mx-boost-x{display:inline-flex;}',
    '.mx-lab .mx-boost-sample.is-error .mx-weight-fill{background:#dc3f4d;}',
    '.mx-lab .mx-boost-sample.is-focus{box-shadow:0 0 0 2px rgba(245,158,11,.38);}',
    '.mx-lab .mx-step-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}',
    '.mx-lab .mx-step-chip{padding:2px 8px;border-radius:999px;background:var(--mx-surface3);color:var(--mx-text2);font-size:10.8px;font-weight:700;line-height:1.6;}',
    /* 实验 5：CNN & Self-Attention */
    '.mx-lab .mx-matrix-pair{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;justify-content:space-around;}',
    '.mx-lab .mx-matrix-block{flex:1 1 168px;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;}',
    '.mx-lab .mx-matrix-label{font-size:11.5px;font-weight:700;color:var(--mx-text2);text-align:center;line-height:1.5;}',
    '.mx-lab .mx-matrix{display:grid;gap:3px;width:100%;margin:0 auto;}',
    '.mx-lab .mx-matrix-cell{aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;border-radius:5px;font-family:var(--mx-mono);font-size:9.5px;font-weight:700;line-height:1;overflow:hidden;border:1px solid transparent;position:relative;}',
    '.mx-lab .mx-matrix-cell.is-pix{border-color:rgba(15,23,42,.12);}',
    '.mx-lab .mx-matrix-cell.is-pad{background:var(--mx-surface3) !important;color:var(--mx-muted) !important;border:1px dashed var(--mx-border-strong);}',
    '.mx-lab .mx-matrix-cell.is-win{box-shadow:0 0 0 2px #f59e0b,0 0 0 4px rgba(245,158,11,.26);z-index:2;}',
    '.mx-lab .mx-matrix-cell.is-cur{box-shadow:0 0 0 2px #f59e0b,0 0 0 4px rgba(245,158,11,.26);z-index:2;}',
    '.mx-lab .mx-kernel-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;width:132px;max-width:100%;}',
    '.mx-lab .mx-kernel-cell{aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;border:1px solid var(--mx-border);border-radius:7px;background:var(--mx-surface2);font-family:var(--mx-mono);font-size:12px;font-weight:800;color:var(--mx-text);}',
    '.mx-lab .mx-kernel-cell.is-neg{color:var(--mx-danger);background:var(--mx-danger-soft);}',
    '.mx-lab .mx-kernel-cell.is-pos{color:var(--mx-info);background:var(--mx-info-soft);}',
    '.mx-lab .mx-kernel-cell.is-zero{color:var(--mx-muted);}',
    '.mx-lab .mx-mac-chips{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;}',
    '.mx-lab .mx-mac-chip{padding:3px 6px;border:1px solid var(--mx-border);border-radius:7px;background:var(--mx-surface2);font-family:var(--mx-mono);font-size:10.5px;color:var(--mx-text2);white-space:nowrap;}',
    '.mx-lab .mx-mac-chip.is-pad{border-style:dashed;color:var(--mx-muted);}',
    '.mx-lab .mx-dim-box{margin-top:10px;}',
    '.mx-lab .mx-cnn-info{margin-top:10px;font-size:12px;color:var(--mx-text2);line-height:1.7;}',
    '.mx-lab .mx-attn-svg{display:block;width:100%;height:auto;max-width:100%;}',
    '.mx-lab .mx-attn-token{cursor:pointer;color:var(--mx-text);}',
    '.mx-lab .mx-attn-token text{fill:var(--mx-text);user-select:none;-webkit-user-select:none;pointer-events:none;}',
    '.mx-lab .mx-attn-token.is-selected text{fill:#ffffff;}',
    '.mx-lab .mx-attn-focus{padding:11px 12px;border:1px solid var(--mx-border);border-radius:12px;background:var(--mx-surface2);}',
    '.mx-lab .mx-attn-focus-title{font-size:13px;font-weight:800;color:var(--mx-text);margin-bottom:4px;line-height:1.6;}',
    '.mx-lab .mx-attn-focus-title b{color:var(--mx-primary-strong);}',
    '.mx-lab .mx-attn-focus p{margin:0;font-size:12.3px;line-height:1.75;color:var(--mx-text2);}',
    '.mx-lab .mx-attn-list{display:flex;flex-direction:column;gap:6px;margin:12px 0;}',
    '.mx-lab .mx-attn-row{display:grid;grid-template-columns:54px minmax(0,1fr) 44px;align-items:center;gap:8px;font-size:12px;}',
    '.mx-lab .mx-attn-row.is-top{font-weight:800;}',
    '.mx-lab .mx-attn-row-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--mx-text2);}',
    '.mx-lab .mx-attn-row.is-top .mx-attn-row-label{color:var(--mx-primary-strong);}',
    '.mx-lab .mx-attn-bar-track{height:9px;border-radius:999px;background:var(--mx-surface3);overflow:hidden;}',
    '.mx-lab .mx-attn-bar-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#60a5fa,#3b63f6);transition:width .2s ease;}',
    '.mx-lab .mx-attn-row.is-top .mx-attn-bar-fill{background:linear-gradient(90deg,#fbbf24,#f97316);}',
    '.mx-lab .mx-attn-row-val{font-family:var(--mx-mono);font-weight:800;text-align:right;color:var(--mx-text);font-size:11.5px;}',
    '.mx-lab .mx-attn-note{margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--mx-surface2);border:1px dashed var(--mx-border-strong);font-size:11.8px;line-height:1.75;color:var(--mx-text2);}',
    '@media (max-width:760px){.mx-lab .mx-grid,.mx-lab .mx-grid-even{grid-template-columns:1fr;}.mx-lab .mx-card{padding:14px;}.mx-lab .mx-slider-row{grid-template-columns:82px minmax(0,1fr) 50px;gap:8px;}}',
    '@media (max-width:420px){.mx-lab .mx-law-scenarios{grid-template-columns:1fr 1fr;}.mx-lab .mx-slider-row{grid-template-columns:76px minmax(0,1fr) 48px;gap:7px;}.mx-lab .mx-attn-row{grid-template-columns:48px minmax(0,1fr) 40px;gap:6px;}}'
  ];

  MX_CSS.push(
    '.mx-lab .mx-legend-line{display:inline-block;width:16px;height:0;border-top:2.5px solid #3b82f6;flex:0 0 auto;}',
    '.mx-lab .mx-legend-line.orange{border-top:2.5px dashed #f97316;}',
    '.mx-lab .mx-legend-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#10b981;flex:0 0 auto;}',
    '.mx-lab code{font-family:var(--mx-mono);font-size:11.5px;padding:1px 4px;border-radius:5px;background:var(--mx-surface3);color:var(--mx-text);overflow-wrap:anywhere;}',
    '.mx-lab .mx-svm-stats{grid-template-columns:repeat(2,minmax(0,1fr));}',
    '.mx-lab .mx-svm-rbf-stats{grid-template-columns:repeat(3,minmax(0,1fr));}',
    '.mx-lab .mx-svm-rbf-stats .mx-stat strong{font-size:14px;line-height:1.45;}',
    '.mx-lab .mx-bag-samples{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-bottom:10px;}',
    '.mx-lab .mx-bag-sample{padding:3px 6px;font-size:11px;justify-content:center;}',
    '.mx-lab .mx-boost-strip{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px;margin-bottom:10px;}',
    '.mx-lab .mx-boost-sample{flex:none;min-width:0;max-width:none;padding:5px 2px 4px;}',
    '.mx-lab .mx-matrix-holder{width:100%;display:flex;justify-content:center;min-width:0;}'
  );
  var STYLE_OPEN = '<style>' + MX_CSS.join('\n') + '</style>';

  /* ==================== 实验 1：law-sandbox ==================== */

  var LAW_OPTIONS = [
    { id: 'pipl', label: '《个人信息保护法》', short: '个保法' },
    { id: 'dsl', label: '《数据安全法》', short: '数安法' },
    { id: 'csl', label: '《网络安全法》', short: '网安法' },
    { id: 'genai', label: '《生成式人工智能服务管理暂行办法》', short: '生成式AI暂行办法' },
    { id: 'ethics', label: 'AI 伦理（公平公正 / 安全可控 / 透明可解释 / 人类监督）', short: 'AI 伦理' }
  ];

  var LAW_SCENARIOS = [
    {
      id: 'crawl',
      no: '01',
      tag: '数据采集 · 网络爬虫',
      title: '爬取未设 robots.txt 的网站用户手机号建画像',
      facts: '某营销公司想快速扩充用户画像库，安排工程师写爬虫抓取一个没有设置 robots.txt 的公开网站上的用户手机号，抓回后按消费偏好打标签建模，全程未联系网站方，也未向用户告知或取得同意。',
      law: 'pipl',
      lawAccept: ['pipl'],
      verdict: 'violation',
      legalTitle: '主管法律：《个人信息保护法》（关联《网络安全法》第 41 条）',
      basis: [
        '《个人信息保护法》第 6 条：处理个人信息应具有明确、合理的目的，并与处理目的直接相关，采取对个人权益影响最小的方式；收集个人信息应限于实现处理目的的最小范围。',
        '《个人信息保护法》第 10、13、14、17 条：处理个人信息应取得个人同意，并以显著方式、清晰易懂的语言真实、准确、完整地告知处理目的、方式、种类、保存期限等。',
        '《网络安全法》第 41 条：网络运营者收集、使用个人信息，应遵循合法、正当、必要原则，公开收集使用规则，明示目的、方式和范围，并经被收集者同意。'
      ],
      analysis: '“网站没有设置 robots.txt”只是技术爬虫协议上的默认放行，不是收集个人信息的合法性依据。手机号属于可识别自然人的个人信息，未经告知同意批量爬取并用于画像建模，既缺少合法性基础，也违反最小必要原则。',
      fixes: [
        '只采集业务必需字段，先取得合法授权或做去标识化、匿名化处理；不得抓取手机号等可识别信息。',
        '若确需收集，须显式告知用途并取得同意、留存同意记录；同时尊重 robots 协议与网站服务条款。',
        '软考/研发要点：爬虫合规要过“授权关、范围关、脱敏关”，设计评审阶段就应输出数据采集清单与合法性评估。'
      ]
    },
    {
      id: 'face',
      no: '02',
      tag: '敏感信息 · 生物特征',
      title: '人脸识别考勤未单独弹窗征求同意',
      facts: '某公司上线人脸识别打卡系统，只在《员工手册》里夹带一句“公司可采用人脸识别考勤”，没有单独弹窗征求意见，也不提供刷卡、指纹等其他打卡方式；人脸模板存放在考勤机厂商的公有云上，未说明保存期限。',
      law: 'pipl',
      lawAccept: ['pipl'],
      verdict: 'violation',
      legalTitle: '主管法律：《个人信息保护法》（敏感个人信息专章）',
      basis: [
        '《个人信息保护法》第 28 条：人脸等生物识别信息属于敏感个人信息，一旦泄露或被非法使用，容易导致人格尊严受损或人身、财产安全受危害。',
        '《个人信息保护法》第 29 条：处理敏感个人信息应当取得个人的单独同意；法律、行政法规规定应当取得书面同意的，从其规定。',
        '《个人信息保护法》第 30 条：处理敏感个人信息应告知处理的必要性以及对个人权益的影响；第 6 条要求采取对个人权益影响最小的方式。'
      ],
      analysis: '“在员工手册里夹带一句话”不构成单独同意。人脸信息属于敏感个人信息，必须单独弹窗、明确告知必要性及影响并取得单独同意；同时应提供非人脸替代方案，并明确存储期限与删除机制。',
      fixes: [
        '单独弹窗告知并取得员工单独同意，提供刷卡/指纹等替代方案，不得以“不同意就辞退”变相强迫。',
        '人脸模板本地化或加密存储、限定保存期限、离职即删除，严格限制访问权限并做安全审计。',
        '软考/研发要点：敏感个人信息 = 单独同意 + 必要性/影响评估（PIA）+ 最小化；系统设计默认关闭非必要生物识别。'
      ]
    },
    {
      id: 'encrypt-sell',
      no: '03',
      tag: '数据交易 · 伪匿名化',
      title: '手机号加密映射表存库后对外出售，宣称“已匿名化”',
      facts: '某数据公司把用户手机号做哈希/加密后存成一张映射表，再与消费记录关联打包出售给第三方营销机构，并对外宣称“号码已加密，属于匿名化数据，可以自由买卖”。',
      law: 'dsl',
      lawAccept: ['dsl', 'pipl'],
      verdict: 'violation',
      legalTitle: '主管法律：《数据安全法》（同时涉及《个人信息保护法》匿名化规则）',
      basis: [
        '《数据安全法》第 27 条：开展数据处理活动应依照法律法规规定，建立健全全流程数据安全管理制度，采取相应技术措施保障数据安全。',
        '《数据安全法》第 32 条：任何组织、个人收集数据应采取合法、正当的方式；法律法规对收集、使用数据的目的、范围有规定的，应在其目的和范围内收集、使用数据。',
        '《个人信息保护法》第 4、73 条：匿名化是指个人信息经过处理无法识别特定自然人且不能复原；仅加密/哈希而保留映射表仍可复原，属于去标识化而非匿名化，仍是个人信息。第 10 条禁止非法出售、提供个人信息。'
      ],
      analysis: '加密映射表只要还能通过映射关系或明文碰撞还原到个人，就仍然具有可识别性，属于个人信息而不是匿名化数据。未经同意对外出售可识别信息，违反数据安全保护义务与个人信息保护规定，情节严重还可能触犯侵犯公民个人信息罪。',
      fixes: [
        '出售前必须真正匿名化（不可复原、不可重识别），或取得个人单独同意并签署合法数据交易合同。',
        '建立数据分类分级、访问审批、脱敏评估与数据交易合规审查机制，严禁“假匿名化”包装。',
        '软考/研发要点：去标识化（可复原，仍属个人信息）≠ 匿名化（不可复原）；数据交易先审来源与授权链条。'
      ]
    },
    {
      id: 'genai-service',
      no: '04',
      tag: '生成式 AI · 标识与备案',
      title: '面向公众的生成式 AI 客服未做标识且未备案',
      facts: '某科技公司直接调用开源大模型上线面向公众的“AI 智能客服”，未向网信部门履行备案/登记手续，也没有在页面或生成内容中做显式/隐式标识；训练与知识语料直接抓取网络文章，未做版权与违法不良信息过滤。',
      law: 'genai',
      lawAccept: ['genai'],
      verdict: 'violation',
      legalTitle: '主管法律：《生成式人工智能服务管理暂行办法》（关联《网络安全法》《数据安全法》《个人信息保护法》）',
      basis: [
        '《生成式人工智能服务管理暂行办法》第 7 条：生成式 AI 服务提供者应使用具有合法来源的数据和基础模型，不得侵害他人依法享有的知识产权，涉及个人信息的应取得同意或符合法定情形。',
        '第 12 条：提供者应按照《互联网信息服务深度合成管理规定》对生成内容进行标识；第 14 条：发现违法内容应及时采取停止生成、停止传输、消除等措施。',
        '第 17 条：提供具有舆论属性或者社会动员能力的生成式 AI 服务，应按国家有关规定开展安全评估，并履行算法备案手续；面向公众服务应保障用户知情权和选择权。'
      ],
      analysis: '面向公众提供生成式 AI 服务，需要完成算法备案/安全评估、落实生成内容显式与隐式标识、过滤违法不良信息与侵权语料，并建立投诉举报与内容处置机制。“开源模型”不豁免提供者的主体责任。',
      fixes: [
        '上线前完成安全评估与算法备案/登记，页面显著位置说明 AI 生成属性，并按要求添加隐式水印/元数据标识。',
        '建立语料版权与内容审核机制、违法内容过滤与人工接管通道，对客服输出做抽检与留痕。',
        '软考/研发要点：生成式 AI 合规三件套 = 数据来源合法 + 内容标识/审核 + 备案/安全评估；向公众服务还要保护用户输入信息。'
      ]
    },
    {
      id: 'hiring-bias',
      no: '05',
      tag: '算法公平 · 招聘决策',
      title: '招聘模型用历史偏向男性的简历训练，导致歧视女性',
      facts: '某公司用过去 5 年历史招聘数据训练简历筛选模型，历史数据中男性候选人占比高且录用多。模型上线后，对同等条件的女性候选人系统性降分，部分岗位几乎不推荐女性，且没有任何人工复核或解释说明。',
      law: 'ethics',
      lawAccept: ['ethics', 'pipl'],
      verdict: 'violation',
      legalTitle: '核心原则：AI 伦理（公平公正、透明可解释、人工复核）+ 关联《个人信息保护法》第 24 条',
      basis: [
        '《生成式人工智能服务管理暂行办法》第 4 条：在算法设计、训练数据选择、模型生成和优化、提供服务等过程中，防止产生民族、信仰、国别、地域、性别、年龄、职业、健康等歧视。',
        '《个人信息保护法》第 24 条：利用个人信息进行自动化决策，应保证决策的透明度和结果公平、公正，不得对个人在交易价格等交易条件上实行不合理的差别待遇。',
        'AI 伦理原则：公平无偏见、透明可解释、可问责；对高风险招聘决策应保留人工复核和申诉救济渠道。'
      ],
      analysis: '模型会“学”历史数据中的性别偏见，把过去的歧视固化并放大，属于典型的算法歧视。以“算法自动算出来的”为由免责不能成立，企业必须对训练数据的代表性、偏差检测、可解释性和人工复核负责。',
      fixes: [
        '清洗历史数据中的偏见因素，移除性别、年龄、婚育等非岗位必需特征，开展公平性指标评估与去偏处理。',
        '上线前做偏见测试与对抗测试，保留人工复核和申诉渠道，向候选人说明模型用途与决策逻辑。',
        '软考/研发要点：数据偏差 → 模型歧视；公平性评估应贯穿数据、训练、部署全生命周期，并保留人类监督。'
      ]
    },
    {
      id: 'medical-ai',
      no: '06',
      tag: '医疗 AI · 安全可控与人类监督',
      title: '医疗影像 AI 自动出诊断报告并直接下药，无医生复核',
      facts: '某医院引入影像 AI 系统，规定 AI 看完 CT 后自动生成诊断结论并直接推送处方到药房，全程没有执业医师复核签字；当 AI 对疑难影像给出低置信度结果时，系统也不提示医生介入，且无法追溯模型版本与判断依据。',
      law: 'ethics',
      lawAccept: ['ethics'],
      verdict: 'violation',
      legalTitle: '核心原则：AI 伦理（安全可控、人类监督、责任可追溯）+ 医疗法规要求',
      basis: [
        'AI 伦理基本原则：AI 应安全可控、可解释、可追溯，在医疗等高风险场景必须坚持“人类监督”与医生最终决策权，不能由算法替代执业医师独立诊疗。',
        '《医师法》《互联网诊疗监管细则》等要求：诊疗行为须由执业医师完成并签字负责，人工智能不得自动生成处方、替代医师作出最终诊断和用药决策。',
        '《个人信息保护法》第 28-30 条：医疗健康属于敏感个人信息，处理需取得单独同意并采取严格保护措施；《数据安全法》要求建立数据安全应急处置与溯源机制。'
      ],
      analysis: '医疗 AI 属于高风险应用，生命健康后果不可逆。AI 只能作为辅助诊断工具，必须由医生复核并签字对最终诊断与用药负责；低置信度结果应强制触发人工介入，并保留模型版本、输入影像及决策日志便于追溯问责。',
      fixes: [
        '明确“AI 辅助、医生决策”边界：诊断报告和处方必须经执业医师复核签字，低置信度或疑难病例强制转人工。',
        '建立模型版本管理、置信度阈值、决策日志与不良事件回溯机制，确保责任可追溯；对患者告知 AI 参与情况及申诉渠道。',
        '软考/研发要点：高风险 AI = 人类监督（Human-in-the-loop）+ 可解释 + 可追溯 + 安全兜底；关键决策不能完全自动化。'
      ]
    }
  ];

  var lawState = { index: 0, sel: {}, audit: {}, passed: {} };

  function lawOptionById(id) {
    for (var i = 0; i < LAW_OPTIONS.length; i++) if (LAW_OPTIONS[i].id === id) return LAW_OPTIONS[i];
    return null;
  }

  function lawPassedCount() {
    var n = 0;
    for (var i = 0; i < LAW_SCENARIOS.length; i++) if (lawState.passed[LAW_SCENARIOS[i].id]) n++;
    return n;
  }

  function getLawSel(id) {
    if (!lawState.sel[id]) lawState.sel[id] = { law: null, verdict: null };
    return lawState.sel[id];
  }

  function lawEvaluate(scn, sel) {
    if (!sel || !sel.law || !sel.verdict) return { ready: false, pass: false };
    var okLaw = scn.lawAccept.indexOf(sel.law) !== -1;
    var okVerdict = sel.verdict === scn.verdict;
    var lawNames = [];
    for (var i = 0; i < scn.lawAccept.length; i++) {
      var o = lawOptionById(scn.lawAccept[i]);
      if (o) lawNames.push(o.label);
    }
    return {
      ready: true,
      pass: okLaw && okVerdict,
      okLaw: okLaw,
      okVerdict: okVerdict,
      lawNames: lawNames
    };
  }

  function buildLawAuditHtml(scn, sel) {
    var audited = !!lawState.audit[scn.id];
    if (!audited) {
      return '<div class="mx-audit-placeholder"><strong>📋 等待出具审计结论</strong>请完成「主管法律 / 核心原则」与「合规判定」两项点选，然后点击「出具审计结论」，这里会生成合规审计单、法条依据与整改建议。</div>';
    }
    var res = lawEvaluate(scn, sel);
    if (!res.ready) {
      return '<div class="mx-audit-placeholder"><strong>📋 还差一步</strong>请先完成两项点选，再点「出具审计结论」。</div>';
    }
    var chosenLaw = lawOptionById(sel.law);
    var verdictLabel = scn.verdict === 'violation' ? '高危违规' : '合规';
    var stamp = '<span class="mx-stamp ' + (scn.verdict === 'violation' ? 'is-violation' : 'is-compliant') + '">' + verdictLabel + '</span>';
    var html = '<div class="mx-audit ' + (res.pass ? 'is-pass' : 'is-fail') + '" data-law-audit="1">' +
      '<div class="mx-audit-head">' +
        '<h4>合规审计单 · 场景 ' + esc(scn.no) + '</h4>' +
        '<span class="badge ' + (res.pass ? 'success' : 'danger') + '">' + (res.pass ? '✓ 判定正确 · 已通关' : '✗ 判定有误 · 请对照法条') + '</span>' +
      '</div>' +
      '<div class="mx-tools" style="margin-bottom:10px">' + stamp + '<span class="muted-small">审计结论：' + verdictLabel + '</span></div>';
    if (!res.pass) {
      html += '<div class="mx-audit-wrong"><strong>' + esc(scn.title) + '</strong><br>你的选择：主管法律/原则「' + esc(chosenLaw ? chosenLaw.label : '未选') + '」· 判定「' + (sel.verdict === 'violation' ? '高危违规' : '合规') + '」。<br>正确结论：主管法律/原则「' + esc(res.lawNames.join(' 或 ')) + '」· 判定「' + verdictLabel + '」。请对照下方法条后再试一次。</div>';
    }
    html += '<div class="mx-audit-block"><h5>主管法律 / 核心原则</h5><p class="mx-audit-legal">' + esc(scn.legalTitle) + '</p></div>' +
      '<div class="mx-audit-block"><h5>法条依据</h5><ul>' + scn.basis.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="mx-audit-block"><h5>违规 / 合规分析</h5><p>' + esc(scn.analysis) + '</p></div>' +
      '<div class="mx-audit-block"><h5>软考 / 研发整改建议</h5><ul>' + scn.fixes.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul></div>';
    if (lawPassedCount() === LAW_SCENARIOS.length) {
      html += '<div class="mx-callout is-success" style="margin-top:12px"><strong>🎉 已通关全部 6 个场景！</strong> 记住口诀：个人信息看《个保法》（告知同意、最小必要、敏感信息单独同意）；数据安全与交易看《数安法》；生成式 AI 看备案 + 标识；公平与高风险决策看 AI 伦理与人类监督。</div>';
    }
    html += '</div>';
    return html;
  }

  function lawBodyHtml() {
    var idx = clamp(lawState.index, 0, LAW_SCENARIOS.length - 1);
    var scn = LAW_SCENARIOS[idx];
    var sel = getLawSel(scn.id);
    var passedCount = lawPassedCount();
    var scnBtns = LAW_SCENARIOS.map(function (s, i) {
      var cls = 'mx-law-scn' + (i === idx ? ' is-active' : '') + (lawState.passed[s.id] ? ' is-passed' : '');
      return '<button type="button" class="' + cls + '" data-law-scn="' + i + '" aria-pressed="' + (i === idx ? 'true' : 'false') + '">' +
        '<span class="mx-law-scn-no">' + (lawState.passed[s.id] ? '✓' : esc(s.no)) + '</span>' +
        '<span>' + esc(s.title) + '</span></button>';
    }).join('');
    var lawBtns = LAW_OPTIONS.map(function (o) {
      var on = sel.law === o.id;
      return '<button type="button" class="mx-law-opt' + (on ? ' is-sel' : '') + '" data-law-opt="' + o.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(o.label) + '</button>';
    }).join('');
    var verdictBtns =
      '<button type="button" class="mx-law-opt is-verdict is-compliant' + (sel.verdict === 'compliant' ? ' is-sel' : '') + '" data-law-verdict="compliant" aria-pressed="' + (sel.verdict === 'compliant' ? 'true' : 'false') + '">✅ 合规（未触碰红线）</button>' +
      '<button type="button" class="mx-law-opt is-verdict is-violation' + (sel.verdict === 'violation' ? ' is-sel' : '') + '" data-law-verdict="violation" aria-pressed="' + (sel.verdict === 'violation' ? 'true' : 'false') + '">🚨 高危违规（触碰红线）</button>';
    var hint;
    if (sel.law && sel.verdict) {
      hint = '已选择：' + esc(lawOptionById(sel.law).short) + ' · ' + (sel.verdict === 'violation' ? '高危违规' : '合规') + '。点击「出具审计结论」查看法条依据与整改建议。';
    } else if (sel.law) {
      hint = '已选主管法律，还需要选择「合规判定」。';
    } else if (sel.verdict) {
      hint = '已选合规判定，还需要选择「主管法律 / 核心原则」。';
    } else {
      hint = '阅读左侧场景后，依次点选主管法律/核心原则与合规判定，再点「出具审计结论」。';
    }
    return '<div class="mx-grid">' +
      '<div class="mx-stack">' +
        '<div class="card lab-controls-card mx-card">' +
          '<div class="mx-head"><h3>① 选择业务场景</h3><span class="badge ' + (passedCount === LAW_SCENARIOS.length ? 'success' : 'info') + '">已通关 ' + passedCount + ' / ' + LAW_SCENARIOS.length + '</span></div>' +
          '<div class="mx-law-scenarios">' + scnBtns + '</div>' +
          '<div class="mx-law-case">' +
            '<span class="mx-law-case-tag">场景 ' + esc(scn.no) + ' · ' + esc(scn.tag) + '</span>' +
            '<h4>' + esc(scn.title) + '</h4>' +
            '<p>' + esc(scn.facts) + '</p>' +
          '</div>' +
          '<p class="mx-note">提示：先抓关键词判断行为性质，再对照主管法律与红线原则；审计单会给出法条原文依据与研发整改清单。</p>' +
        '</div>' +
        '<div class="card lab-controls-card mx-card">' +
          '<div class="mx-head"><h3>② 点选主管法律 / 核心原则与合规判定</h3><span class="badge neutral">法律 + 判定双项</span></div>' +
          '<div class="mx-law-field">' +
            '<div class="mx-law-field-title">① 主管法律 / 核心原则</div>' +
            '<div class="mx-law-opts">' + lawBtns + '</div>' +
          '</div>' +
          '<div class="mx-law-field">' +
            '<div class="mx-law-field-title">② 合规判定</div>' +
            '<div class="mx-law-opts">' + verdictBtns + '</div>' +
          '</div>' +
          '<div class="mx-tools">' +
            '<button type="button" class="btn btn-primary btn-sm" id="lawAuditBtn" data-law-action="audit">出具审计结论</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-law-action="reset">重置本场景</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-law-action="next">下一个场景 →</button>' +
          '</div>' +
          '<p class="mx-note" id="lawHint">' + hint + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="mx-stack">' +
        '<div class="card lab-controls-card mx-card" id="lawAuditCard">' +
          '<div class="mx-head"><h3>③ 合规审计单</h3><span class="badge neutral">即时生成</span></div>' +
          buildLawAuditHtml(scn, sel) +
        '</div>' +
        '<div class="mx-callout is-info"><strong>法规速记：</strong>《个保法》管个人信息全生命周期；《数安法》管数据处理与安全义务；《网安法》管网络运行安全与网络运营者义务；《生成式 AI 暂行办法》管生成式服务备案、标识与内容安全；AI 伦理强调公平、安全可控、透明可解释与人类监督。</div>' +
      '</div>' +
    '</div>';
  }

  function renderLawWebHtml() {
    return STYLE_OPEN + '<div class="mx-lab mx-law">' +
      '<div class="mx-law-body" id="lawBody">' + lawBodyHtml() + '</div>' +
    '</div>';
  }

  var lawCleanup = null;

  function bindLawSandbox(container) {
    if (lawCleanup) { lawCleanup(); lawCleanup = null; }
    var root = container.querySelector('.mx-law');
    if (!root) return;
    var body = root.querySelector('.mx-law-body');
    if (!body) body = root;
    function sync() {
      body.innerHTML = lawBodyHtml();
    }
    function onClick(evt) {
      var t = evt.target;
      var scnNode = findClosest(t, 'data-law-scn', root);
      if (scnNode) {
        var idx = parseInt(scnNode.getAttribute('data-law-scn'), 10);
        if (!isNaN(idx) && idx >= 0 && idx < LAW_SCENARIOS.length) {
          lawState.index = idx;
          sync();
          safeFocus(root.querySelector('[data-law-scn="' + idx + '"]'));
        }
        return;
      }
      var lawNode = findClosest(t, 'data-law-opt', root);
      if (lawNode) {
        var lawId = lawNode.getAttribute('data-law-opt');
        var scn = LAW_SCENARIOS[lawState.index];
        var sel = getLawSel(scn.id);
        sel.law = lawId;
        delete lawState.audit[scn.id];
        sync();
        safeFocus(root.querySelector('[data-law-opt="' + lawId + '"]'));
        return;
      }
      var verdictNode = findClosest(t, 'data-law-verdict', root);
      if (verdictNode) {
        var verdict = verdictNode.getAttribute('data-law-verdict');
        var scn2 = LAW_SCENARIOS[lawState.index];
        var sel2 = getLawSel(scn2.id);
        sel2.verdict = verdict;
        delete lawState.audit[scn2.id];
        sync();
        safeFocus(root.querySelector('[data-law-verdict="' + verdict + '"]'));
        return;
      }
      var actionNode = findClosest(t, 'data-law-action', root);
      if (actionNode) {
        var action = actionNode.getAttribute('data-law-action');
        var curScn = LAW_SCENARIOS[lawState.index];
        var curSel = getLawSel(curScn.id);
        if (action === 'audit') {
          if (!curSel.law || !curSel.verdict) {
            var hintEl = root.querySelector('#lawHint');
            if (hintEl) {
              hintEl.textContent = '请先完成两项点选（主管法律/核心原则 + 合规判定），再出具审计结论。';
              hintEl.style.color = 'var(--danger, #dc3f4d)';
            }
            return;
          }
          lawState.audit[curScn.id] = true;
          var res = lawEvaluate(curScn, curSel);
          if (res.pass) lawState.passed[curScn.id] = true;
          sync();
          safeFocus(root.querySelector('#lawAuditBtn'));
          var card = root.querySelector('#lawAuditCard');
          if (card && typeof card.scrollIntoView === 'function') {
            try { card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* ignore */ }
          }
        } else if (action === 'reset') {
          lawState.sel[curScn.id] = { law: null, verdict: null };
          delete lawState.audit[curScn.id];
          sync();
          safeFocus(root.querySelector('[data-law-scn="' + lawState.index + '"]'));
        } else if (action === 'next') {
          lawState.index = (lawState.index + 1) % LAW_SCENARIOS.length;
          sync();
          safeFocus(root.querySelector('[data-law-scn="' + lawState.index + '"]'));
        }
      }
    }
    root.addEventListener('click', onClick);
    sync();
    lawCleanup = function () {
      try { root.removeEventListener('click', onClick); } catch (e) { /* ignore */ }
    };
  }

  var lawSandboxLab = {
    id: 'law-sandbox',
    moduleId: 'm1',
    moduleLabel: '模块一 · AI 法规与伦理',
    title: 'AI 法规与合规红线判定沙盒',
    subtitle: '6 个真实高发职场场景：点选主管法律与合规判定，一键出具绿/红合规审计单与整改建议',
    renderHtml: renderLawWebHtml,
    bind: bindLawSandbox,
    cleanup: function () {
      if (lawCleanup) { lawCleanup(); lawCleanup = null; }
    }
  };

  /* ==================== Canvas 通用绘制辅助 ==================== */

  function prepareCanvas(canvas, W, H) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var dpr = 1;
    if (global.devicePixelRatio && global.devicePixelRatio > 1) dpr = Math.min(2, global.devicePixelRatio);
    if (canvas.width !== W * dpr) canvas.width = W * dpr;
    if (canvas.height !== H * dpr) canvas.height = H * dpr;
    if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function drawCanvasBackground(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e8edf5';
    ctx.lineWidth = 1;
    var gx, gy;
    for (gx = 0; gx <= W; gx += 20) {
      ctx.beginPath();
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, H);
      ctx.stroke();
    }
    for (gy = 0; gy <= H; gy += 20) {
      ctx.beginPath();
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(W, gy + 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  }

  function drawCanvasTag(ctx, text, x, y, bg, color, W, H, align) {
    ctx.save();
    ctx.font = 'bold 11.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    var tw = 0;
    try {
      var m = ctx.measureText(text);
      tw = (m && typeof m.width === 'number') ? m.width : 0;
    } catch (e) { tw = 0; }
    if (!tw) tw = String(text).length * 7;
    var w = tw + 16;
    var h = 22;
    var tx = align === 'right' ? x - w : x;
    tx = clamp(tx, 4, Math.max(4, W - w - 4));
    var ty = clamp(y, 4, Math.max(4, H - h - 4));
    ctx.fillStyle = bg;
    ctx.fillRect(tx, ty, w, h);
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, tx + 8, ty + h / 2 + 0.5);
    ctx.restore();
  }

  /* ==================== 实验 2：svm-kernel ==================== */

  var SVM_W = 460;
  var SVM_H = 300;
  var RBF_GAMMA = 2.5;
  var RBF_Z_SCALE = 1.45;
  var RBF_Z_CUT = 0.35;

  function createSvmBasePoints() {
    return [
      { x: 150, y: 95, cls: 1 },
      { x: 185, y: 70, cls: 1 },
      { x: 120, y: 130, cls: 1 },
      { x: 200, y: 115, cls: 1 },
      { x: 105, y: 85, cls: 1 },
      { x: 310, y: 205, cls: -1 },
      { x: 275, y: 230, cls: -1 },
      { x: 340, y: 170, cls: -1 },
      { x: 255, y: 195, cls: -1 },
      { x: 330, y: 235, cls: -1 },
      { x: 70, y: 60, cls: 1 },
      { x: 400, y: 250, cls: -1 }
    ];
  }

  function cloneSvmPoints(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) out.push({ x: pts[i].x, y: pts[i].y, cls: pts[i].cls });
    return out;
  }

  var RBF_POINTS = (function () {
    var arr = [];
    var i, ang, r;
    for (i = 0; i < 10; i++) {
      ang = (i / 10) * Math.PI * 2 + 0.25 + 0.12 * Math.sin(i * 2.1);
      r = 0.34 + 0.045 * ((1 + Math.sin(i * 1.7 + 0.6)) / 2);
      arr.push({ u: Math.cos(ang) * r, v: Math.sin(ang) * r, r: r, cls: 1, color: '#ef4444' });
    }
    for (i = 0; i < 14; i++) {
      ang = (i / 14) * Math.PI * 2 + 0.1;
      r = 0.84 + 0.13 * ((1 + Math.sin(i * 2.7 + 0.9)) / 2);
      arr.push({ u: Math.cos(ang) * r, v: Math.sin(ang) * r, r: r, cls: -1, color: '#3b82f6' });
    }
    return arr;
  })();

  var RBF_BASE_KERNEL = (function () {
    var sumRed = 0, nRed = 0, sumBlue = 0, nBlue = 0;
    for (var i = 0; i < RBF_POINTS.length; i++) {
      var k = Math.exp(-RBF_GAMMA * RBF_POINTS[i].r * RBF_POINTS[i].r);
      if (RBF_POINTS[i].cls === 1) { sumRed += k; nRed++; } else { sumBlue += k; nBlue++; }
    }
    return { kRed: sumRed / nRed, kBlue: sumBlue / nBlue };
  })();

  var svmState = {
    mode: 'linear',
    points: createSvmBasePoints(),
    C: 5,
    rbfT: 0,
    farDemo: null,
    svDemo: null
  };

  /* 线性 SVM 对偶问题坐标上升（SMO）求解：仅支持向量（α>0）决定超平面 */
  function solveSVMLinear(pts, C) {
    var n = pts.length;
    var xs = [], ys = [], K = [];
    var i, j;
    for (i = 0; i < n; i++) {
      xs.push([(pts[i].x - 230) / 100, (150 - pts[i].y) / 100]);
      ys.push(pts[i].cls);
    }
    for (i = 0; i < n; i++) {
      K.push([]);
      for (j = 0; j < n; j++) K[i].push(xs[i][0] * xs[j][0] + xs[i][1] * xs[j][1]);
    }
    var alpha = new Array(n);
    for (i = 0; i < n; i++) alpha[i] = 0;
    var b = 0;

    function fNoB(k) {
      var s = 0;
      for (var q = 0; q < n; q++) s += alpha[q] * ys[q] * K[q][k];
      return s;
    }
    function calcB() {
      var sum = 0, cnt = 0, k;
      for (k = 0; k < n; k++) {
        if (alpha[k] > 1e-6 && alpha[k] < C - 1e-6) {
          sum += ys[k] - fNoB(k);
          cnt++;
        }
      }
      if (cnt > 0) return sum / cnt;
      var maxNeg = -Infinity, minPos = Infinity;
      for (k = 0; k < n; k++) {
        var fk = fNoB(k);
        if (ys[k] === -1) { if (fk > maxNeg) maxNeg = fk; }
        else if (fk < minPos) minPos = fk;
      }
      if (isFinite(maxNeg) && isFinite(minPos)) return -(maxNeg + minPos) / 2;
      return 0;
    }

    var pass, maxDelta;
    for (pass = 0; pass < 200; pass++) {
      maxDelta = 0;
      for (i = 0; i < n; i++) {
        for (j = i + 1; j < n; j++) {
          var eta = K[i][i] + K[j][j] - 2 * K[i][j];
          if (eta <= 1e-12) continue;
          var Ei = fNoB(i) + b - ys[i];
          var Ej = fNoB(j) + b - ys[j];
          var t = ys[i] * (Ej - Ei) / eta;
          var lo, hi;
          if (ys[i] === ys[j]) {
            lo = Math.max(-alpha[i], alpha[j] - C);
            hi = Math.min(C - alpha[i], alpha[j]);
          } else {
            lo = Math.max(-alpha[i], -alpha[j]);
            hi = Math.min(C - alpha[i], C - alpha[j]);
          }
          if (hi <= lo) continue;
          var tc = clamp(t, lo, hi);
          if (Math.abs(tc) < 1e-9) continue;
          if (ys[i] === ys[j]) { alpha[i] += tc; alpha[j] -= tc; }
          else { alpha[i] += tc; alpha[j] += tc; }
          if (Math.abs(tc) > maxDelta) maxDelta = Math.abs(tc);
          b = calcB();
        }
      }
      if (maxDelta < 1e-6) break;
    }
    b = calcB();
    var w = [0, 0];
    for (i = 0; i < n; i++) {
      w[0] += alpha[i] * ys[i] * xs[i][0];
      w[1] += alpha[i] * ys[i] * xs[i][1];
    }
    var wNorm = hypot(w[0], w[1]);
    var sv = [], marginSides = [], violations = 0;
    for (i = 0; i < n; i++) {
      var side = ys[i] * (fNoB(i) + b);
      marginSides.push(side);
      if (alpha[i] > 1e-4) sv.push(i);
      if (side < 1 - 1e-3) violations++;
    }
    return {
      ok: wNorm > 1e-6 && sv.length > 0,
      alpha: alpha,
      w: w,
      b: b,
      wNorm: wNorm,
      marginPx: wNorm > 1e-9 ? 200 / wNorm : 99999,
      sv: sv,
      marginSides: marginSides,
      violations: violations,
      passes: pass
    };
  }

  function svmPixelLine(solve) {
    var w0 = solve.w[0], w1 = solve.w[1], b = solve.b;
    var A = w0, B = -w1, C0 = 150 * w1 - 230 * w0 + 100 * b;
    var norm = hypot(A, B) || 1;
    return {
      A: A,
      B: B,
      C0: C0,
      norm: norm,
      x0: -A * C0 / (norm * norm),
      y0: -B * C0 / (norm * norm),
      dx: B / norm,
      dy: -A / norm,
      angleDeg: Math.atan2(-w1, w0) * 180 / Math.PI
    };
  }

  function svmChanged(a, b) {
    if (!a || !b || !a.ok || !b.ok) return true;
    return Math.abs(a.w[0] - b.w[0]) + Math.abs(a.w[1] - b.w[1]) + Math.abs(a.b - b.b) > 1e-3 ||
      Math.abs(a.marginPx - b.marginPx) > 0.05;
  }

  function drawSvmLinear(canvas, points, solve, opts) {
    var ctx = prepareCanvas(canvas, SVM_W, SVM_H);
    if (!ctx) return;
    drawCanvasBackground(ctx, SVM_W, SVM_H);
    var activeIdx = opts && typeof opts.activeIndex === 'number' ? opts.activeIndex : -1;
    var i;

    if (solve && solve.ok) {
      var geo = svmPixelLine(solve);
      var mpx = Math.min(solve.marginPx, 1400);
      var lineAngle = Math.atan2(geo.dy, geo.dx);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, SVM_W, SVM_H);
      ctx.clip();
      ctx.save();
      ctx.translate(geo.x0, geo.y0);
      ctx.rotate(lineAngle);
      ctx.fillStyle = 'rgba(59,130,246,0.11)';
      ctx.fillRect(-700, -mpx / 2, 1400, mpx);
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(79,70,229,0.62)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-700, -mpx / 2);
      ctx.lineTo(700, -mpx / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-700, mpx / 2);
      ctx.lineTo(700, mpx / 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(geo.x0, geo.y0);
      ctx.rotate(lineAngle);
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-700, 0);
      ctx.lineTo(700, 0);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    /* 支持向量金色光环 */
    if (solve && solve.alpha) {
      for (i = 0; i < points.length; i++) {
        if (solve.alpha[i] > 1e-4) {
          var pv = points[i];
          ctx.save();
          ctx.beginPath();
          ctx.arc(pv.x, pv.y, 14.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(245,158,11,0.22)';
          ctx.fill();
          ctx.lineWidth = 2.8;
          ctx.strokeStyle = '#f59e0b';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pv.x, pv.y, 18, 0, Math.PI * 2);
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = 'rgba(245,158,11,0.45)';
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    /* 样本点 */
    for (i = 0; i < points.length; i++) {
      var p = points[i];
      var isActive = i === activeIdx;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, isActive ? 9.2 : 7.5, 0, Math.PI * 2);
      ctx.fillStyle = p.cls === 1 ? '#3b82f6' : '#ef4444';
      ctx.fill();
      ctx.lineWidth = isActive ? 2.8 : 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    }

    if (solve && solve.ok) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      drawCanvasTag(ctx, '最大间隔 Margin ≈ ' + solve.marginPx.toFixed(1) + ' px', 10, 10, 'rgba(29,78,216,0.92)', '#ffffff', SVM_W, SVM_H);
      drawCanvasTag(ctx, '支持向量 ' + solve.sv.length + ' 个', SVM_W - 10, 10, 'rgba(180,83,9,0.92)', '#ffffff', SVM_W, SVM_H, 'right');
      ctx.restore();
      if (activeIdx >= 0 && activeIdx < points.length) {
        var ap = points[activeIdx];
        var aVal = solve.alpha[activeIdx];
        var isSv = aVal > 1e-4;
        drawCanvasTag(
          ctx,
          'α = ' + aVal.toFixed(2) + (isSv ? '（支持向量）' : '（非支持向量）'),
          clamp(ap.x + 13, 8, SVM_W - 135),
          ap.y - 34 < 8 ? ap.y + 14 : ap.y - 34,
          isSv ? 'rgba(180,83,9,0.94)' : 'rgba(71,85,105,0.92)',
          '#ffffff',
          SVM_W, SVM_H
        );
      }
    } else {
      drawCanvasTag(ctx, '样本退化，请重置点位', 10, 10, 'rgba(220,63,77,0.92)', '#ffffff', SVM_W, SVM_H);
    }
  }

  function projectRbf(u, v, z, t) {
    var az = 0.42 * t;
    var tilt = 0.98 * t;
    var ca = Math.cos(az), sa = Math.sin(az);
    var ru = u * ca - v * sa;
    var rv = u * sa + v * ca;
    var S = 105;
    return {
      x: 230 + ru * S,
      y: 172 + (rv * Math.cos(tilt) - z * Math.sin(tilt)) * S
    };
  }

  function drawRbfGroundShape(ctx, radius, z, t, fill, stroke, dash) {
    var pts = [];
    var i, seg = 56;
    for (i = 0; i < seg; i++) {
      var ang = (i / seg) * Math.PI * 2;
      pts.push(projectRbf(Math.cos(ang) * radius, Math.sin(ang) * radius, z, t));
    }
    ctx.save();
    ctx.beginPath();
    for (i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) {
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash(dash || []);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = dash ? 1.4 : 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSvmRbf(canvas, pct) {
    var ctx = prepareCanvas(canvas, SVM_W, SVM_H);
    if (!ctx) return;
    var t = clamp(pct / 100, 0, 1);
    drawCanvasBackground(ctx, SVM_W, SVM_H);

    /* 地面圆盘与同心圆参考 */
    drawRbfGroundShape(ctx, 1.12, 0, t, t > 0.04 ? 'rgba(148,163,184,0.09)' : 'rgba(148,163,184,0.06)', 'rgba(148,163,184,0.42)', [4, 4]);
    drawRbfGroundShape(ctx, 0.40, 0, t, null, 'rgba(239,68,68,0.22)', [4, 4]);
    drawRbfGroundShape(ctx, 0.90, 0, t, null, 'rgba(59,130,246,0.22)', [4, 4]);

    /* 2D 平面阶段的“直线切不开”提示线 */
    if (t < 0.22) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t / 0.22);
      ctx.strokeStyle = 'rgba(100,116,139,0.9)';
      ctx.lineWidth = 2.2;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(122, 268);
      ctx.lineTo(364, 76);
      ctx.stroke();
      ctx.restore();
    }

    var items = [];
    var i;
    for (i = 0; i < RBF_POINTS.length; i++) {
      var p = RBF_POINTS[i];
      var k = Math.exp(-RBF_GAMMA * p.r * p.r);
      var z = t * RBF_Z_SCALE * k;
      var gpos = projectRbf(p.u, p.v, 0, t);
      var pos = projectRbf(p.u, p.v, z, t);
      items.push({ p: p, k: k, z: z, gpos: gpos, pos: pos, above: k > RBF_Z_CUT });
    }
    var zPlane = t * RBF_Z_SCALE * RBF_Z_CUT;
    var below = [], above = [];
    for (i = 0; i < items.length; i++) {
      if (items[i].above) above.push(items[i]);
      else below.push(items[i]);
    }
    function byDepth(a, b) { return a.pos.y - b.pos.y; }
    below.sort(byDepth);
    above.sort(byDepth);

    function drawPoint(it) {
      if (t > 0.04) {
        ctx.save();
        ctx.strokeStyle = it.above ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.35)';
        ctx.lineWidth = 1.4;
        if (typeof ctx.setLineDash === 'function') ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(it.gpos.x, it.gpos.y);
        ctx.lineTo(it.pos.x, it.pos.y);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(it.pos.x, it.pos.y, 6.4, 0, Math.PI * 2);
      ctx.fillStyle = it.p.color;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    }

    if (t > 0.04) {
      for (i = 0; i < below.length; i++) drawPoint(below[i]);

      /* 绿色半透明水平分隔面 */
      var planePts = [];
      var seg = 48;
      for (i = 0; i < seg; i++) {
        var ang = (i / seg) * Math.PI * 2;
        planePts.push(projectRbf(Math.cos(ang) * 1.12, Math.sin(ang) * 1.12, zPlane, t));
      }
      ctx.save();
      ctx.beginPath();
      for (i = 0; i < planePts.length; i++) {
        if (i === 0) ctx.moveTo(planePts[i].x, planePts[i].y);
        else ctx.lineTo(planePts[i].x, planePts[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(16,185,129,0.22)';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      for (i = 0; i < above.length; i++) drawPoint(above[i]);
    } else {
      for (i = 0; i < items.length; i++) drawPoint(items[i]);
    }

    var tagText = t < 0.05 ? '2D 平面视角：红内圈 + 蓝外圈' : '3D 升维视角 · 进度 ' + Math.round(pct) + '%';
    drawCanvasTag(ctx, tagText, 10, 10, 'rgba(30,41,59,0.88)', '#ffffff', SVM_W, SVM_H);
    drawCanvasTag(
      ctx,
      t < 0.05 ? '2D 直线准确率 ≈ 50%' : '水平面分类准确率 100%',
      SVM_W - 10, 10,
      t < 0.05 ? 'rgba(220,63,77,0.92)' : 'rgba(15,159,119,0.94)',
      '#ffffff', SVM_W, SVM_H, 'right'
    );
    if (t > 0.06) {
      drawCanvasTag(ctx, '绿色水平面 z = 0.35：一刀切开红/蓝', 10, SVM_H - 32, 'rgba(16,185,129,0.92)', '#ffffff', SVM_W, SVM_H);
    }
  }

  function svmLinearPanelHtml() {
    return '<div class="card lab-controls-card mx-card" id="svmLinearPanel">' +
      '<div class="mx-head"><h3>线性最大间隔 · 支持向量实验</h3><span class="badge primary">C = ' + svmState.C.toFixed(1) + '</span></div>' +
      '<p class="mx-desc">SVM 的目标是找到一条让两类样本间隔最大的分隔超平面。蓝色 / 红色点可以直接<strong>拖动（鼠标或手指）</strong>，也可以点下面按钮自动演示：拖动远离边界的普通点，超平面纹丝不动；拖动金色光环的支持向量，超平面立刻改变！</p>' +
      '<div class="mx-tools" style="margin-bottom:10px">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-svm-action="move-far">挪动普通远离点</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-svm-action="move-sv">挪动支持向量</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-svm-action="reset-points">重置样本点</button>' +
      '</div>' +
      '<div class="mx-callout mx-svm-msg is-info" id="svmMsg">🖱️ 拖动任意样本点试试：拖走远离边界的普通点，<strong>超平面与间隔纹丝不动！因为 SVM 只看支持向量</strong>；拖动金色光环的支持向量，超平面会立刻旋转/移动、间隔宽度实时变化。</div>' +
      '<div class="mx-stats mx-svm-stats">' +
        '<div class="mx-stat"><span>最大间隔宽度 2/||w||</span><strong id="svmMargin">—</strong><small>两条虚线间的垂直距离</small></div>' +
        '<div class="mx-stat"><span>支持向量个数</span><strong id="svmSvCount">—</strong><small>α &gt; 0，金圈高亮</small></div>' +
        '<div class="mx-stat"><span>间隔内 / 越界点</span><strong id="svmViol">—</strong><small>C 越小容错越多</small></div>' +
        '<div class="mx-stat"><span>分隔面法向角</span><strong id="svmAngle">—</strong><small>拖动支持向量时实时旋转</small></div>' +
      '</div>' +
      '<div class="mx-svm-c">' +
        '<div class="slider-row mx-slider-row">' +
          '<label for="svmC">惩罚系数 C</label>' +
          '<input type="range" id="svmC" min="0.1" max="10" step="0.1" value="' + svmState.C + '" aria-label="惩罚系数 C，0.1 到 10">' +
          '<output id="svmCOut">' + svmState.C.toFixed(1) + '</output>' +
        '</div>' +
        '<div class="mx-callout is-info" id="svmCNote">C 越大越接近硬间隔，C 越小越宽容。</div>' +
        '<p class="mx-note">口诀：<strong>支持向量决定超平面</strong>，普通点再多也不影响；<strong>C 大 → 间隔窄、怕噪声易过拟合</strong>；<strong>C 小 → 间隔宽、容错强易欠拟合</strong>。软考常考：间隔 = 2/||w||，目标 min ½||w||² + C·Σξ。</p>' +
      '</div>' +
    '</div>';
  }

  function svmRbfPanelHtml() {
    return '<div class="card lab-controls-card mx-card mx-hidden" id="svmRbfPanel">' +
      '<div class="mx-head"><h3>RBF 核函数（Kernel Trick）升维</h3><span class="badge warning" id="svmRbfBadge">2D 不可分 · 约 50%</span></div>' +
      '<p class="mx-desc">2D 平面上红点在圆心内圈、蓝点在外圈，构成<strong>同心圆</strong>：任何直线都切不开！拖动滑块或点「一键升维动画」，看所有点按径向距离 <strong>z = exp(−γr²)</strong> 抬升到 3D：红点升起成山峰、蓝点留在平地，一张绿色半透明水平面轻松一刀切开，准确率瞬间飙到 100%！</p>' +
      '<div class="slider-row mx-slider-row">' +
        '<label for="svmRbf">升维进度</label>' +
        '<input type="range" id="svmRbf" min="0" max="100" step="1" value="' + svmState.rbfT + '" aria-label="核函数升维进度，0 到 100 百分比">' +
        '<output id="svmRbfOut">' + Math.round(svmState.rbfT) + '%</output>' +
      '</div>' +
      '<div class="mx-tools" style="margin:8px 0 10px">' +
        '<button type="button" class="btn btn-primary btn-sm" id="svmRbfPlay" data-svm-action="rbf-play">▶ 一键升维动画</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-svm-action="rbf-reset">回到 2D 平面</button>' +
      '</div>' +
      '<div class="mx-callout is-warning" id="svmRbfStatus">⚠️ <strong>2D 平面：不可分！</strong> 红内圈 + 蓝外圈是同心圆，任意一条 2D 直线最多只能切对一半，线性分类准确率约 50%。</div>' +
      '<div class="mx-stats mx-svm-stats mx-svm-rbf-stats">' +
        '<div class="mx-stat"><span>升维进度</span><strong id="svmRbfProg">' + Math.round(svmState.rbfT) + '%</strong><small>0% 平面 → 100% 山峰</small></div>' +
        '<div class="mx-stat"><span>核值 z = exp(−γr²)</span><strong id="svmRbfKernel">红 ' + RBF_BASE_KERNEL.kRed.toFixed(2) + '<br>蓝 ' + RBF_BASE_KERNEL.kBlue.toFixed(2) + '</strong><small>γ = ' + RBF_GAMMA + '，红高蓝低</small></div>' +
        '<div class="mx-stat"><span>水平面分类准确率</span><strong id="svmRbfAcc">≈ 50%</strong><small>z = 0.35 作阈值</small></div>' +
      '</div>' +
      '<div class="mx-formula" style="margin-top:10px">RBF 核：K(xᵢ, xⱼ) = exp(−γ‖xᵢ − xⱼ‖²)<br>本例：γ = ' + RBF_GAMMA + '，r² = x² + y²（到圆心距离平方）→ z = exp(−γr²)<br>红点 z ≈ ' + RBF_BASE_KERNEL.kRed.toFixed(2) + ' &gt; 0.35（水平面之上）；蓝点 z ≈ ' + RBF_BASE_KERNEL.kBlue.toFixed(2) + ' &lt; 0.35（水平面之下）</div>' +
      '<div class="mx-java"><strong>Java / 软考类比：</strong>2D 平面里只能写 <code>if (x*x + y*y &lt; R*R)</code> 这种圆形规则，线性模型（一条直线）怎么都切不开；核函数相当于给每个样本对象加一个派生字段 <code>distanceToCenter = exp(-γ·r²)</code>，升维后原本写不出的逻辑变成一行 <code>if (z &gt; 0.35)</code> 就搞定。核技巧不用真的计算高维坐标，只算样本两两之间的 K(xᵢ, xⱼ)。软考要点：RBF 核可解非线性可分；γ 越大边界越复杂易过拟合，γ 越小越平滑易欠拟合。</div>' +
    '</div>';
  }

  function renderSvmKernelHtml() {
    return STYLE_OPEN + '<div class="mx-lab mx-svm">' +
      '<div class="mx-grid">' +
        '<div class="card lab-canvas-card mx-card">' +
          '<div class="mx-head"><h3>SVM 最大间隔 &amp; 核函数实验室</h3><span class="badge primary" id="svmModeBadge">线性最大间隔</span></div>' +
          '<div class="mx-tools" style="margin-bottom:10px">' +
            '<button type="button" class="btn btn-secondary btn-sm is-active" data-svm-mode="linear">线性最大间隔</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-svm-mode="rbf">RBF 核升维</button>' +
          '</div>' +
          '<div class="mx-canvas-wrap"><canvas id="svmCanvas" width="460" height="300" aria-label="SVM 最大间隔与 RBF 核升维交互画布"></canvas></div>' +
          '<div class="mx-legend" id="svmLegendLinear">' +
            '<span><i class="mx-dot blue"></i>类别 +1（蓝）</span>' +
            '<span><i class="mx-dot red"></i>类别 −1（红）</span>' +
            '<span><i class="mx-dot gold"></i>支持向量（金色光环）</span>' +
            '<span>蓝色实线 = 超平面 · 虚线 = 间隔边界</span>' +
            '<span>可直接拖动任意点</span>' +
          '</div>' +
          '<div class="mx-legend mx-hidden" id="svmLegendRbf">' +
            '<span><i class="mx-dot red"></i>内圈红点 → 升成山峰</span>' +
            '<span><i class="mx-dot blue"></i>外圈蓝点 → 留在平地</span>' +
            '<span><i class="mx-dot green"></i>绿色水平面 = 3D 中的分隔超平面</span>' +
          '</div>' +
        '</div>' +
        '<div class="mx-stack">' +
          svmLinearPanelHtml() +
          svmRbfPanelHtml() +
        '</div>' +
      '</div>' +
    '</div>';
  }

  var svmCleanupFn = null;

  function bindSvmKernel(container) {
    if (svmCleanupFn) { svmCleanupFn(); svmCleanupFn = null; }
    var root = container.querySelector('.mx-svm');
    if (!root) return;
    var canvas = root.querySelector('#svmCanvas');
    if (!canvas) return;

    var linearMsg = {
      html: '🖱️ 拖动任意样本点试试：拖走远离边界的普通点，<strong>超平面与间隔纹丝不动！因为 SVM 只看支持向量</strong>；拖动金色光环的支持向量，超平面会立刻旋转/移动、间隔宽度实时变化。',
      tone: 'info'
    };
    var dragIndex = -1;
    var dragBefore = null;
    var lastActive = -1;
    var animRaf = null;
    var animToken = 0;
    var rbfRaf = null;
    var rbfPlaying = false;

    function q(sel) { return root.querySelector(sel); }
    function setTxt(sel, txt) { var el = q(sel); if (el) el.textContent = txt; }
    function getSolve() { return solveSVMLinear(svmState.points, svmState.C); }

    function updateLinearStats(solve) {
      if (solve && solve.ok) {
        setTxt('#svmMargin', solve.marginPx.toFixed(1) + ' px');
        setTxt('#svmSvCount', solve.sv.length + ' 个');
        setTxt('#svmViol', solve.violations + ' 个');
        setTxt('#svmAngle', svmPixelLine(solve).angleDeg.toFixed(1) + '°');
      } else {
        setTxt('#svmMargin', '—');
        setTxt('#svmSvCount', '—');
        setTxt('#svmViol', '—');
        setTxt('#svmAngle', '—');
      }
      var badges = root.querySelectorAll('#svmLinearPanel .badge');
      for (var bi = 0; bi < badges.length; bi++) badges[bi].textContent = 'C = ' + svmState.C.toFixed(1);
      var cOut = q('#svmCOut');
      if (cOut) cOut.textContent = svmState.C.toFixed(1);
      var cSlider = q('#svmC');
      if (cSlider && String(cSlider.value) !== String(svmState.C)) cSlider.value = String(svmState.C);
    }

    function paintCallout(html, tone) {
      var el = q('#svmMsg');
      if (!el) return;
      el.className = 'mx-callout mx-svm-msg is-' + (tone || 'info');
      if (html != null) el.innerHTML = html;
    }
    function setLinearMsg(html, tone) {
      linearMsg.html = html;
      linearMsg.tone = tone || 'info';
      paintCallout(html, linearMsg.tone);
    }

    function updateCNote() {
      var el = q('#svmCNote');
      if (!el) return;
      var c = svmState.C;
      var html, tone;
      if (c <= 0.8) {
        tone = 'warning';
        html = '<strong>C = ' + c.toFixed(1) + '（偏小 · 软间隔宽容）：</strong>允许更多样本落入间隔带甚至被分错，间隔带被拉宽、边界更平滑；容错强，但太小会欠拟合。';
      } else if (c < 4) {
        tone = 'info';
        html = '<strong>C = ' + c.toFixed(1) + '（适中）：</strong>在“间隔尽量宽”和“越界惩罚”之间折中，常作为调参起点。';
      } else {
        tone = 'warning';
        html = '<strong>C = ' + c.toFixed(1) + '（偏大 · 接近硬间隔）：</strong>几乎不容忍越界点，间隔收窄；数据有噪声或异常点时容易过拟合，模型对个别点过度敏感。';
      }
      el.className = 'mx-callout is-' + tone;
      el.innerHTML = html;
    }

    function refreshLinear() {
      var solve = getSolve();
      drawSvmLinear(canvas, svmState.points, solve, { activeIndex: lastActive });
      updateLinearStats(solve);
      paintCallout(linearMsg.html, linearMsg.tone);
      return solve;
    }

    function cancelLinearAnim() {
      animToken++;
      if (animRaf != null) {
        cancelFrame(animRaf);
        animRaf = null;
      }
    }

    function animatePointMove(idx, from, to, duration, onFrame, onDone) {
      cancelLinearAnim();
      var token = animToken;
      var t0 = nowMs();
      function step() {
        if (token !== animToken) return;
        var p = svmState.points[idx];
        if (!p) { animRaf = null; return; }
        var k = clamp((nowMs() - t0) / duration, 0, 1);
        var e = easeInOut(k);
        p.x = lerp(from.x, to.x, e);
        p.y = lerp(from.y, to.y, e);
        if (onFrame) onFrame(k);
        if (k < 1) {
          animRaf = requestFrame(step);
        } else {
          animRaf = null;
          if (onDone) onDone();
        }
      }
      step();
    }

    function pickFarPoint(solve) {
      if (!solve || !solve.ok) return -1;
      var best = -1, bestSide = -Infinity;
      for (var i = 0; i < svmState.points.length; i++) {
        if (solve.alpha[i] <= 1e-4) {
          var side = solve.marginSides[i];
          if (side > bestSide) { bestSide = side; best = i; }
        }
      }
      return best;
    }

    function runFarDemo() {
      cancelLinearAnim();
      var solve = getSolve();
      if (!solve.ok) return;
      var idx = pickFarPoint(solve);
      if (idx < 0) {
        setLinearMsg('当前所有点都是支持向量（α &gt; 0），没有可演示的普通点；把 C 调大或重置点位试试。', 'warning');
        refreshLinear();
        return;
      }
      var p = svmState.points[idx];
      var from = { x: p.x, y: p.y };
      var to = null;
      var reused = false;
      var fd = svmState.farDemo;
      if (fd && fd.index === idx) {
        var atAlt = Math.abs(p.x - fd.alt.x) < 1 && Math.abs(p.y - fd.alt.y) < 1;
        var atBase = Math.abs(p.x - fd.base.x) < 1 && Math.abs(p.y - fd.base.y) < 1;
        if (atAlt && !atBase) { to = { x: fd.base.x, y: fd.base.y }; reused = true; }
        else if (atBase) { to = { x: fd.alt.x, y: fd.alt.y }; reused = true; }
      }
      if (!to) {
        var nrm = hypot(solve.w[0], solve.w[1]) || 1;
        var tanX = solve.w[1] / nrm;
        var tanY = solve.w[0] / nrm;
        var offsets = [30, -30, 20, -20];
        for (var c = 0; c < offsets.length && !to; c++) {
          var cand = {
            x: clamp(p.x + tanX * offsets[c], 24, SVM_W - 24),
            y: clamp(p.y + tanY * offsets[c], 24, SVM_H - 24)
          };
          if (Math.abs(cand.x - from.x) < 2 && Math.abs(cand.y - from.y) < 2) continue;
          var testPts = cloneSvmPoints(svmState.points);
          testPts[idx].x = cand.x;
          testPts[idx].y = cand.y;
          var s2 = solveSVMLinear(testPts, svmState.C);
          if (s2.ok && s2.alpha[idx] <= 1e-4 && !svmChanged(solve, s2)) to = cand;
        }
      }
      if (!to || (Math.abs(to.x - from.x) < 1 && Math.abs(to.y - from.y) < 1)) {
        setLinearMsg('这个普通点已经远离边界，换一个点或点击「重置样本点」后再试。', 'info');
        refreshLinear();
        return;
      }
      if (!reused) {
        svmState.farDemo = { index: idx, base: { x: from.x, y: from.y }, alt: { x: to.x, y: to.y } };
      }
      lastActive = idx;
      var before = solve;
      setLinearMsg('正在移动<strong>远离边界的普通点</strong>（α = 0）…观察：<strong>超平面与间隔纹丝不动！因为 SVM 只看支持向量。</strong>', 'info');
      animatePointMove(idx, from, to, 520, function () {
        var s = getSolve();
        drawSvmLinear(canvas, svmState.points, s, { activeIndex: idx });
        updateLinearStats(s);
        paintCallout(linearMsg.html, linearMsg.tone);
      }, function () {
        var s = getSolve();
        var changed = svmChanged(before, s);
        if (!changed) {
          setLinearMsg('✅ <strong>超平面与间隔纹丝不动！因为 SVM 只看支持向量。</strong> 被移动的普通点 α = 0，离间隔边界足够远，它的位置对最优超平面没有任何影响。', 'info');
        } else {
          setLinearMsg('这个点移动后进入了间隔带，变成了新的支持向量，超平面随之改变——这就是支持向量的威力。', 'warning');
        }
        refreshLinear();
      });
    }

    function runSvDemo() {
      cancelLinearAnim();
      var solve = getSolve();
      if (!solve.ok || solve.sv.length === 0) {
        setLinearMsg('当前没有支持向量，无法演示；请重置样本点。', 'warning');
        refreshLinear();
        return;
      }
      var sd = svmState.svDemo;
      if (sd && sd.moved && sd.index >= 0 && sd.index < svmState.points.length) {
        var idxBack = sd.index;
        var pBack = svmState.points[idxBack];
        var fromBack = { x: pBack.x, y: pBack.y };
        var toBack = { x: sd.orig.x, y: sd.orig.y };
        lastActive = idxBack;
        var beforeBack = solve;
        setLinearMsg('正在把支持向量移回原位…观察超平面与间隔如何随它变化。', 'warning');
        animatePointMove(idxBack, fromBack, toBack, 480, function () {
          var s = getSolve();
          drawSvmLinear(canvas, svmState.points, s, { activeIndex: idxBack });
          updateLinearStats(s);
          paintCallout(linearMsg.html, linearMsg.tone);
        }, function () {
          svmState.svDemo = null;
          var s = getSolve();
          setLinearMsg('支持向量回到原位后，<strong>超平面与间隔也恢复到原来的位置</strong>：间隔 ' + beforeBack.marginPx.toFixed(1) + ' → ' + s.marginPx.toFixed(1) + ' px。', 'success');
          refreshLinear();
        });
        return;
      }
      var best = solve.sv[0];
      for (var i = 1; i < solve.sv.length; i++) {
        if (solve.alpha[solve.sv[i]] > solve.alpha[best]) best = solve.sv[i];
      }
      var idx = best;
      var p = svmState.points[idx];
      var from = { x: p.x, y: p.y };
      var nrm = hypot(solve.w[0], solve.w[1]) || 1;
      var nx = solve.w[0] / nrm;
      var ny = -solve.w[1] / nrm;
      var side = p.cls;
      var inwardX = -side * nx;
      var inwardY = -side * ny;
      var tanX = -ny;
      var tanY = nx;
      var target = null;
      var dists = [18, 24, 13];
      for (var di = 0; di < dists.length && !target; di++) {
        var d = dists[di];
        var cand = {
          x: clamp(Math.round((p.x + inwardX * d + tanX * 5) * 10) / 10, 20, SVM_W - 20),
          y: clamp(Math.round((p.y + inwardY * d + tanY * 5) * 10) / 10, 20, SVM_H - 20)
        };
        var testPts = cloneSvmPoints(svmState.points);
        testPts[idx].x = cand.x;
        testPts[idx].y = cand.y;
        var s2 = solveSVMLinear(testPts, svmState.C);
        if (s2.ok && svmChanged(solve, s2) && Math.abs(s2.marginPx - solve.marginPx) > 3) target = cand;
      }
      if (!target) {
        setLinearMsg('这个支持向量移动后变化不明显，请直接拖动金圈点，或调大 C 后再试。', 'info');
        refreshLinear();
        return;
      }
      svmState.svDemo = { index: idx, orig: { x: from.x, y: from.y }, moved: true };
      var before = solve;
      lastActive = idx;
      setLinearMsg('正在移动<strong>金色光环支持向量</strong>（α &gt; 0）…观察超平面与间隔实时变化！', 'warning');
      animatePointMove(idx, from, target, 520, function () {
        var s = getSolve();
        drawSvmLinear(canvas, svmState.points, s, { activeIndex: idx });
        updateLinearStats(s);
        paintCallout(linearMsg.html, linearMsg.tone);
      }, function () {
        var s = getSolve();
        setLinearMsg('✅ <strong>支持向量一动，超平面立刻旋转/平移，间隔宽度实时变化！</strong> 间隔从 ' + before.marginPx.toFixed(1) + ' px 变为 ' + s.marginPx.toFixed(1) + ' px，当前支持向量 ' + s.sv.length + ' 个。SVM 的最优解只由支持向量决定。', 'warning');
        refreshLinear();
      });
    }

    function syncRbfSliderAndUI() {
      var pct = clamp(svmState.rbfT, 0, 100);
      var slider = q('#svmRbf');
      if (slider && String(slider.value) !== String(Math.round(pct))) slider.value = String(Math.round(pct));
      setTxt('#svmRbfOut', Math.round(pct) + '%');
      setTxt('#svmRbfProg', Math.round(pct) + '%');
      var kernelEl = q('#svmRbfKernel');
      if (kernelEl) kernelEl.innerHTML = '红 ' + RBF_BASE_KERNEL.kRed.toFixed(2) + '<br>蓝 ' + RBF_BASE_KERNEL.kBlue.toFixed(2);
      var accEl = q('#svmRbfAcc');
      var badgeEl = q('#svmRbfBadge');
      var statusEl = q('#svmRbfStatus');
      if (pct < 5) {
        if (accEl) accEl.textContent = '≈ 50%';
        if (badgeEl) { badgeEl.textContent = '2D 不可分 · 约 50%'; badgeEl.className = 'badge warning'; }
        if (statusEl) {
          statusEl.className = 'mx-callout is-warning';
          statusEl.innerHTML = '⚠️ <strong>2D 平面：不可分！</strong> 红内圈 + 蓝外圈是同心圆，任意一条 2D 直线最多只能切对一半，线性分类准确率约 50%。';
        }
      } else if (pct < 100) {
        if (accEl) accEl.textContent = '100%';
        if (badgeEl) { badgeEl.textContent = '升维中 · ' + Math.round(pct) + '%'; badgeEl.className = 'badge info'; }
        if (statusEl) {
          statusEl.className = 'mx-callout is-info';
          statusEl.innerHTML = '🚀 <strong>核函数升维中（' + Math.round(pct) + '%）：</strong> 按 z = exp(−γr²) 抬升后，红点越升越高形成山峰，蓝点留在平地；当红点全部越过 z = 0.35 的绿色水平面，就变得线性可分了！';
        }
      } else {
        if (accEl) accEl.textContent = '100%';
        if (badgeEl) { badgeEl.textContent = '3D 线性可分 · 100%'; badgeEl.className = 'badge success'; }
        if (statusEl) {
          statusEl.className = 'mx-callout is-success';
          statusEl.innerHTML = '✅ <strong>升维完成：</strong> 红点山峰全部在 z = 0.35 绿色水平面之上、蓝点平地在面之下，一张水平超平面 100% 一刀切开！原本 2D 里怎么画直线都不行的同心圆，在 3D 里只需一个阈值 <code>if (z &gt; 0.35)</code>。';
        }
      }
      if (svmState.mode === 'rbf') drawSvmRbf(canvas, pct);
    }

    function setRbfPlayLabel(txt) {
      var btn = q('#svmRbfPlay');
      if (btn) btn.textContent = txt;
    }

    function stopRbfAnim() {
      rbfPlaying = false;
      if (rbfRaf != null) {
        cancelFrame(rbfRaf);
        rbfRaf = null;
      }
      setRbfPlayLabel('▶ 一键升维动画');
    }

    function startRbfAnim() {
      if (rbfPlaying) {
        stopRbfAnim();
        return;
      }
      var startPct = svmState.rbfT >= 99.5 ? 0 : clamp(svmState.rbfT, 0, 100);
      svmState.rbfT = startPct;
      rbfPlaying = true;
      setRbfPlayLabel('⏸ 停止动画');
      var t0 = nowMs();
      var dur = Math.max(320, 1600 * (100 - startPct) / 100);
      function step() {
        if (!rbfPlaying) return;
        var p = startPct + (100 - startPct) * clamp((nowMs() - t0) / dur, 0, 1);
        svmState.rbfT = Math.round(p);
        syncRbfSliderAndUI();
        if (p < 100) {
          rbfRaf = requestFrame(step);
        } else {
          svmState.rbfT = 100;
          rbfPlaying = false;
          rbfRaf = null;
          setRbfPlayLabel('▶ 重新演示升维');
          syncRbfSliderAndUI();
        }
      }
      step();
    }

    function applySvmModeUI() {
      var mode = svmState.mode;
      var btns = root.querySelectorAll('[data-svm-mode]');
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var on = b.getAttribute('data-svm-mode') === mode;
        if (b.classList) b.classList.toggle('is-active', on);
      }
      var lp = q('#svmLinearPanel');
      var rp = q('#svmRbfPanel');
      var ll = q('#svmLegendLinear');
      var lr = q('#svmLegendRbf');
      if (lp && lp.classList) lp.classList.toggle('mx-hidden', mode !== 'linear');
      if (rp && rp.classList) rp.classList.toggle('mx-hidden', mode !== 'rbf');
      if (ll && ll.classList) ll.classList.toggle('mx-hidden', mode !== 'linear');
      if (lr && lr.classList) lr.classList.toggle('mx-hidden', mode !== 'rbf');
      var badge = q('#svmModeBadge');
      if (badge) {
        badge.textContent = mode === 'linear' ? '线性最大间隔' : 'RBF 核升维';
        badge.className = 'badge ' + (mode === 'linear' ? 'primary' : 'warning');
      }
      if (canvas.classList) canvas.classList.toggle('is-draggable', mode === 'linear');
    }

    function switchMode(mode) {
      if (mode !== 'linear' && mode !== 'rbf') return;
      if (svmState.mode === mode) return;
      cancelLinearAnim();
      dragIndex = -1;
      dragBefore = null;
      if (canvas.classList) canvas.classList.remove('is-dragging');
      if (mode === 'linear') stopRbfAnim();
      svmState.mode = mode;
      applySvmModeUI();
      if (mode === 'linear') {
        refreshLinear();
      } else {
        updateCNote();
        syncRbfSliderAndUI();
      }
    }

    function nearestPoint(pos) {
      var best = -1, bestD = 21;
      for (var i = 0; i < svmState.points.length; i++) {
        var p = svmState.points[i];
        var d = hypot(p.x - pos.x, p.y - pos.y);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    }

    function onPointerDown(evt) {
      if (svmState.mode !== 'linear') return;
      var pos = canvasPoint(canvas, evt, SVM_W, SVM_H);
      var idx = nearestPoint(pos);
      if (idx < 0) return;
      cancelLinearAnim();
      dragIndex = idx;
      lastActive = idx;
      var s0 = getSolve();
      dragBefore = s0;
      try {
        if (canvas.setPointerCapture && evt && evt.pointerId != null) canvas.setPointerCapture(evt.pointerId);
      } catch (e) { /* ignore */ }
      if (canvas.classList) canvas.classList.add('is-dragging');
      if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
      var isSv = s0.alpha[idx] > 1e-4;
      setLinearMsg('正在拖动' + (isSv ? '<strong>支持向量</strong>（金色光环点）…观察超平面和间隔如何随之变化！' : '<strong>普通远离点</strong>（非支持向量）…观察超平面是否变化？'), isSv ? 'warning' : 'info');
      drawSvmLinear(canvas, svmState.points, s0, { activeIndex: idx });
      updateLinearStats(s0);
    }

    function onPointerMove(evt) {
      if (dragIndex < 0 || svmState.mode !== 'linear') return;
      var pos = canvasPoint(canvas, evt, SVM_W, SVM_H);
      var p = svmState.points[dragIndex];
      if (!p) return;
      p.x = clamp(pos.x, 16, SVM_W - 16);
      p.y = clamp(pos.y, 16, SVM_H - 16);
      var s = getSolve();
      var changed = svmChanged(dragBefore, s);
      var nowSv = s.alpha[dragIndex] > 1e-4;
      var wasSv = dragBefore && dragBefore.alpha[dragIndex] > 1e-4;
      if (!changed) {
        setLinearMsg('超平面与间隔纹丝不动！因为 SVM 只看支持向量。当前拖动的点 α = ' + s.alpha[dragIndex].toFixed(2) + '，离间隔边界足够远，不影响最优解。', 'info');
      } else {
        setLinearMsg(
          '超平面立刻跟着' + (wasSv ? '旋转/平移' : '改变') + '！间隔 ' + dragBefore.marginPx.toFixed(1) + ' → ' + s.marginPx.toFixed(1) + ' px；' +
          (nowSv ? '该点成为支持向量（α = ' + s.alpha[dragIndex].toFixed(2) + '）。' : '支持向量集合已重新计算。'),
          'warning'
        );
      }
      drawSvmLinear(canvas, svmState.points, s, { activeIndex: dragIndex });
      updateLinearStats(s);
      if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
    }

    function onPointerUp(evt) {
      if (dragIndex < 0) return;
      var idx = dragIndex;
      dragIndex = -1;
      dragBefore = null;
      if (canvas.classList) canvas.classList.remove('is-dragging');
      try {
        if (canvas.releasePointerCapture && evt && evt.pointerId != null) canvas.releasePointerCapture(evt.pointerId);
      } catch (e) { /* ignore */ }
      svmState.farDemo = null;
      svmState.svDemo = null;
      var s = getSolve();
      drawSvmLinear(canvas, svmState.points, s, { activeIndex: idx });
      updateLinearStats(s);
    }

    function onClick(evt) {
      var t = evt.target;
      var modeNode = findClosest(t, 'data-svm-mode', root);
      if (modeNode) {
        switchMode(modeNode.getAttribute('data-svm-mode'));
        return;
      }
      var actNode = findClosest(t, 'data-svm-action', root);
      if (!actNode) return;
      var action = actNode.getAttribute('data-svm-action');
      if (action === 'move-far') {
        runFarDemo();
      } else if (action === 'move-sv') {
        runSvDemo();
      } else if (action === 'reset-points') {
        cancelLinearAnim();
        stopRbfAnim();
        dragIndex = -1;
        dragBefore = null;
        svmState.points = createSvmBasePoints();
        svmState.farDemo = null;
        svmState.svDemo = null;
        lastActive = -1;
        linearMsg.html = '已重置样本点。拖动任意样本点试试：普通点移动时<strong>超平面与间隔纹丝不动！因为 SVM 只看支持向量</strong>。';
        linearMsg.tone = 'info';
        refreshLinear();
      } else if (action === 'rbf-play') {
        startRbfAnim();
      } else if (action === 'rbf-reset') {
        stopRbfAnim();
        svmState.rbfT = 0;
        syncRbfSliderAndUI();
      }
    }

    function onInput(evt) {
      var target = evt && evt.target;
      if (!target || !target.id) return;
      if (target.id === 'svmC') {
        var c = parseFloat(target.value);
        if (isNaN(c)) return;
        svmState.C = clamp(c, 0.1, 10);
        svmState.svDemo = null;
        svmState.farDemo = null;
        updateCNote();
        refreshLinear();
      } else if (target.id === 'svmRbf') {
        stopRbfAnim();
        var v = parseFloat(target.value);
        if (isNaN(v)) return;
        svmState.rbfT = clamp(v, 0, 100);
        syncRbfSliderAndUI();
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('lostpointercapture', onPointerUp);
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);

    applySvmModeUI();
    updateCNote();
    if (svmState.mode === 'linear') {
      refreshLinear();
    } else {
      syncRbfSliderAndUI();
    }

    svmCleanupFn = function () {
      cancelLinearAnim();
      stopRbfAnim();
      try {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('lostpointercapture', onPointerUp);
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
      } catch (e) { /* ignore */ }
    };
  }

  var svmKernelLab = {
    id: 'svm-kernel',
    moduleId: 'm2',
    moduleLabel: '模块二 · 机器学习',
    title: 'SVM 最大间隔与核函数',
    subtitle: '拖动样本点验证支持向量，一键看 RBF 核如何切开同心圆',
    renderHtml: renderSvmKernelHtml,
    bind: bindSvmKernel,
    cleanup: function () {
      if (svmCleanupFn) { svmCleanupFn(); svmCleanupFn = null; }
    }
  };

  /* ==================== 实验 3：nn-activation ==================== */

  var NN_W = 460;
  var NN_H = 300;
  var NN_SOFTMAX_NAMES = ['猫', '狗', '鸟'];
  var NN_SOFTMAX_COLORS = ['#3b82f6', '#f59e0b', '#10b981'];

  function sigmoidSafe(z) {
    if (z >= 0) {
      var e = Math.exp(-z);
      return 1 / (1 + e);
    }
    var e2 = Math.exp(z);
    return e2 / (1 + e2);
  }

  function tanhSafe(z) {
    if (z > 20) return 1;
    if (z < -20) return -1;
    var e = Math.exp(2 * z);
    return (e - 1) / (e + 1);
  }

  var NN_ACTS = {
    relu: {
      label: 'ReLU',
      f: function (z) { return z > 0 ? z : 0; },
      df: function (z) { return z > 0 ? 1 : 0; },
      yMin: -1.4, yMax: 6.4,
      ticks: [-1, 0, 1, 2, 3, 4, 5, 6],
      formula: 'max(0, z)',
      dFormula: '1（z > 0），0（z < 0）'
    },
    sigmoid: {
      label: 'Sigmoid',
      f: sigmoidSafe,
      df: function (z) { var s = sigmoidSafe(z); return s * (1 - s); },
      yMin: -1.35, yMax: 1.35,
      ticks: [-1, -0.5, 0, 0.5, 1],
      formula: '1 / (1 + e^(−z))',
      dFormula: 'f(z)·(1 − f(z))，最大值 0.25'
    },
    tanh: {
      label: 'Tanh',
      f: tanhSafe,
      df: function (z) { var t = tanhSafe(z); return 1 - t * t; },
      yMin: -1.35, yMax: 1.35,
      ticks: [-1, -0.5, 0, 0.5, 1],
      formula: '(e^z − e^(−z)) / (e^z + e^(−z))',
      dFormula: '1 − f(z)²，最大值 1'
    },
    linear: {
      label: '无激活（纯线性）',
      f: function (z) { return z; },
      df: function () { return 1; },
      yMin: -6.4, yMax: 6.4,
      ticks: [-6, -4, -2, 0, 2, 4, 6],
      formula: 'z',
      dFormula: '1'
    }
  };

  var nnState = { act: 'relu', z: 1.2, logits: [2.0, 1.0, 0.1] };

  function nnFormatSigned(v, digits) {
    var n = Number(v) || 0;
    return (n >= 0 ? '+' : '') + n.toFixed(digits);
  }

  function nnFormatChain(v) {
    if (v <= 0) return '0';
    if (v < 0.001) return v.toExponential(2);
    return v.toFixed(4);
  }

  function computeSoftmax(logits) {
    var max = Math.max(logits[0], logits[1], logits[2]);
    var ex = [
      Math.exp(logits[0] - max),
      Math.exp(logits[1] - max),
      Math.exp(logits[2] - max)
    ];
    var sum = ex[0] + ex[1] + ex[2] || 1;
    return [ex[0] / sum, ex[1] / sum, ex[2] / sum];
  }

  function drawNnCanvas(canvas, actKey, z0) {
    var ctx = prepareCanvas(canvas, NN_W, NN_H);
    if (!ctx) return;
    var act = NN_ACTS[actKey] || NN_ACTS.relu;
    drawCanvasBackground(ctx, NN_W, NN_H);
    var padL = 50, padR = 16, padT = 20, padB = 36;
    var pw = NN_W - padL - padR;
    var ph = NN_H - padT - padB;
    var yMin = act.yMin, yMax = act.yMax;
    function X(z) { return padL + (z + 6) / 12 * pw; }
    function Y(v) { return padT + (yMax - v) / (yMax - yMin) * ph; }
    var i, tick, yy, xx;

    /* 坐标网格与刻度 */
    ctx.save();
    ctx.font = '10.5px "Microsoft YaHei", "PingFang SC", sans-serif';
    for (i = 0; i < act.ticks.length; i++) {
      tick = act.ticks[i];
      yy = Y(tick);
      if (yy < padT - 1 || yy > padT + ph + 1) continue;
      ctx.strokeStyle = tick === 0 ? '#94a3b8' : 'rgba(148,163,184,0.28)';
      ctx.lineWidth = tick === 0 ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + pw, yy);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(tick), padL - 7, yy);
    }
    for (i = -6; i <= 6; i++) {
      xx = X(i);
      ctx.strokeStyle = i === 0 ? '#94a3b8' : 'rgba(148,163,184,0.22)';
      ctx.lineWidth = i === 0 ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(xx, padT);
      ctx.lineTo(xx, padT + ph);
      ctx.stroke();
    }
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var xTicks = [-6, -3, 0, 3, 6];
    for (i = 0; i < xTicks.length; i++) {
      ctx.fillText(xTicks[i] > 0 ? '+' + xTicks[i] : String(xTicks[i]), X(xTicks[i]), padT + ph + 8);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('f(z)', 8, padT - 6);
    ctx.restore();

    /* 曲线与当前点（裁剪到绘图区） */
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    var started = false;
    for (i = 0; i <= 240; i++) {
      var zz = -6 + 12 * i / 240;
      var vv = act.f(zz);
      var px = X(zz), py = Y(vv);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.3;
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([7, 5]);
    if (actKey === 'relu') {
      ctx.beginPath();
      ctx.moveTo(X(-6), Y(0));
      ctx.lineTo(X(0), Y(0));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(X(0), Y(1));
      ctx.lineTo(X(6), Y(1));
      ctx.stroke();
    } else {
      ctx.beginPath();
      started = false;
      for (i = 0; i <= 240; i++) {
        var zd = -6 + 12 * i / 240;
        var vd = act.df(zd);
        var dx0 = X(zd), dy0 = Y(vd);
        if (!started) { ctx.moveTo(dx0, dy0); started = true; }
        else ctx.lineTo(dx0, dy0);
      }
      ctx.stroke();
    }
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

    var f0 = act.f(z0);
    var df0 = act.df(z0);

    /* 当前点切线 */
    var tz1 = z0 - 1.25, tz2 = z0 + 1.25;
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(X(tz1), Y(f0 + df0 * (tz1 - z0)));
    ctx.lineTo(X(tz2), Y(f0 + df0 * (tz2 - z0)));
    ctx.stroke();

    /* 竖直辅助虚线 */
    ctx.strokeStyle = 'rgba(100,116,139,0.62)';
    ctx.lineWidth = 1.2;
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(X(z0), Y(0));
    ctx.lineTo(X(z0), Y(f0));
    ctx.stroke();
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

    /* 当前点与导数点 */
    var pX = X(z0), pY = Y(f0);
    ctx.beginPath();
    ctx.arc(pX, pY, 7.2, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    var dX = X(z0), dY = Y(df0);
    ctx.beginPath();
    ctx.arc(dX, dY, 5.6, 0, Math.PI * 2);
    ctx.fillStyle = '#f97316';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.restore();

    /* 画布内标签 */
    var fTagX = pX > NN_W / 2 ? pX - 12 : pX + 12;
    var fTagY = pY - 32 < 6 ? pY + 14 : pY - 32;
    drawCanvasTag(
      ctx,
      'f(' + z0.toFixed(1) + ') = ' + f0.toFixed(3) + ' · 斜率 ' + df0.toFixed(3),
      fTagX, fTagY,
      'rgba(37,99,235,0.94)', '#ffffff', NN_W, NN_H,
      pX > NN_W / 2 ? 'right' : 'left'
    );
    if (Math.abs(pY - dY) > 34) {
      var dTagX = dX > NN_W / 2 ? dX - 12 : dX + 12;
      var dTagY = dY - 30 < 6 ? dY + 12 : dY - 30;
      drawCanvasTag(
        ctx,
        "f'(z) = " + df0.toFixed(4),
        dTagX, dTagY,
        'rgba(234,88,12,0.94)', '#ffffff', NN_W, NN_H,
        dX > NN_W / 2 ? 'right' : 'left'
      );
    }
  }

  function nnActButtonsHtml() {
    var acts = ['relu', 'sigmoid', 'tanh', 'linear'];
    return acts.map(function (key) {
      var a = NN_ACTS[key];
      var on = nnState.act === key;
      return '<button type="button" class="mx-nn-act' + (on ? ' is-active' : '') + '" data-nn-act="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(a.label) + '</button>';
    }).join('');
  }

  function nnLogitSlidersHtml() {
    return NN_SOFTMAX_NAMES.map(function (name, i) {
      var val = nnState.logits[i];
      return '<div class="slider-row mx-slider-row">' +
        '<label for="nnLogit' + i + '">' + name + ' logit</label>' +
        '<input type="range" id="nnLogit' + i + '" min="-5" max="5" step="0.1" value="' + val + '" aria-label="' + name + '的原始得分 logit，-5 到 5">' +
        '<output id="nnLogitOut' + i + '">' + Number(val).toFixed(1) + '</output>' +
      '</div>';
    }).join('');
  }

  function nnSoftmaxRowsHtml() {
    var probs = computeSoftmax(nnState.logits);
    return NN_SOFTMAX_NAMES.map(function (name, i) {
      var pct = probs[i] * 100;
      return '<div class="mx-softmax-row">' +
        '<span class="mx-softmax-name"><i class="mx-dot" style="background:' + NN_SOFTMAX_COLORS[i] + '"></i>' + name + '</span>' +
        '<div class="mx-softmax-track"><div class="mx-softmax-fill" id="nnProbFill' + i + '" style="width:' + pct.toFixed(1) + '%;background:' + NN_SOFTMAX_COLORS[i] + '"></div></div>' +
        '<span class="mx-softmax-val" id="nnProbVal' + i + '">' + pct.toFixed(1) + '%</span>' +
      '</div>';
    }).join('');
  }

  function nnSoftmaxFormulaText(logits) {
    var probs = computeSoftmax(logits);
    return 'logits [' + logits.map(function (v) { return Number(v).toFixed(1); }).join(', ') + '] → exp 后归一化 → 概率 [' +
      probs.map(function (p) { return (p * 100).toFixed(1) + '%'; }).join(', ') + ']，总和 = 100.0%';
  }

  function renderNnActivationHtml() {
    return STYLE_OPEN + '<div class="mx-lab mx-nn">' +
      '<div class="mx-grid">' +
        '<div class="card lab-canvas-card mx-card">' +
          '<div class="mx-head"><h3>前向传播：f(z) 输出与导数 / 梯度 f\'(z)</h3><span class="badge info" id="nnActBadge">ReLU</span></div>' +
          '<p class="mx-desc">蓝线是激活函数输出 <strong>f(z)</strong>，橙色虚线是它的导数 <strong>f\'(z)</strong>（反向传播时梯度要逐层连乘 f\'(z)）。拖动输入 z，观察当前点、切线斜率与梯度变化。</p>' +
          '<div class="mx-canvas-wrap"><canvas id="nnCanvas" width="460" height="300" aria-label="激活函数与导数曲线交互画布"></canvas></div>' +
          '<div class="mx-legend">' +
            '<span><i class="mx-legend-line"></i>f(z) 激活输出（蓝线）</span>' +
            '<span><i class="mx-legend-line orange"></i>f\'(z) 梯度 / 导数（橙虚线）</span>' +
            '<span><i class="mx-legend-dot"></i>当前点与切线（绿线）</span>' +
          '</div>' +
          '<p class="mx-note">横轴 z ∈ [−6, +6]，滑块步长 0.1；纵轴范围随激活函数自动缩放（Sigmoid / Tanh 为 [−1.35, 1.35]，ReLU 与线性为 [−1.4, 6.4] / [−6.4, 6.4]）。</p>' +
        '</div>' +
        '<div class="card lab-controls-card mx-card">' +
          '<div class="mx-head"><h3>激活函数与输入 z</h3><span class="badge neutral">实时求导</span></div>' +
          '<div class="mx-nn-acts" id="nnActs">' + nnActButtonsHtml() + '</div>' +
          '<div class="slider-row mx-slider-row">' +
            '<label for="nnZ">输入 z</label>' +
            '<input type="range" id="nnZ" min="-6" max="6" step="0.1" value="' + nnState.z + '" aria-label="输入值 z，-6 到 6">' +
            '<output id="nnZOut">' + nnFormatSigned(nnState.z, 1) + '</output>' +
          '</div>' +
          '<div class="mx-stats" style="margin-top:10px">' +
            '<div class="mx-stat"><span>f(z) 输出</span><strong id="nnFVal">—</strong><small>当前激活值</small></div>' +
            '<div class="mx-stat"><span>f\'(z) 导数 / 梯度</span><strong id="nnDfVal">—</strong><small>当前点切线斜率</small></div>' +
            '<div class="mx-stat"><span>5 层连乘梯度 (f\'(z))⁵</span><strong id="nnChain">—</strong><small>反向传播连乘 5 层</small></div>' +
          '</div>' +
          '<div class="mx-callout mx-nn-banner is-info" id="nnBanner">拖动 z 滑块观察当前点的梯度变化。</div>' +
          '<div class="mx-formula" id="nnFormula" style="margin-top:10px"></div>' +
          '<p class="mx-note">软考要点：Sigmoid 导数最大 0.25、两端饱和；Tanh 输出以 0 为中心且导数最大 1；ReLU 正区间梯度恒 1、缓解梯度消失，但负区间可能 Dead ReLU；无激活时多层堆叠仍等价于单层线性变换。</p>' +
        '</div>' +
      '</div>' +
      '<div class="card lab-controls-card mx-card" style="margin-top:16px">' +
        '<div class="mx-head"><h3>附：Softmax 概率转换沙盒</h3><span class="badge success" id="nnSoftmaxSum">总和 = 100.0%</span></div>' +
        '<p class="mx-desc">多分类输出层把 3 个任意实数得分（logits）转成总和为 100% 的概率分布：<strong>softmax(zᵢ) = exp(zᵢ) / Σexp(zⱼ)</strong>。拖动猫 / 狗 / 鸟的原始得分，看概率条如何此消彼长。</p>' +
        '<div class="mx-grid mx-grid-even" style="gap:16px">' +
          '<div>' +
            '<div class="mx-softmax-logits">' + nnLogitSlidersHtml() + '</div>' +
            '<div class="mx-tools">' +
              '<button type="button" class="btn btn-secondary btn-xs" data-nn-logit-preset="sharp">拉大分差</button>' +
              '<button type="button" class="btn btn-secondary btn-xs" data-nn-logit-preset="flat">拉平得分</button>' +
              '<button type="button" class="btn btn-ghost btn-xs" data-nn-logit-preset="reset">恢复默认</button>' +
            '</div>' +
          '</div>' +
          '<div>' + nnSoftmaxRowsHtml() + '</div>' +
        '</div>' +
        '<div class="mx-formula" id="nnSoftmaxFormula" style="margin-top:10px">' + esc(nnSoftmaxFormulaText(nnState.logits)) + '</div>' +
        '<p class="mx-note">性质：所有概率都在 (0, 1) 之间且总和恒等于 1（100%）；logits 差值越大，概率越集中于最高分（接近 one-hot）；差值越小，分布越接近均匀。</p>' +
      '</div>' +
    '</div>';
  }

  var nnCleanup = null;

  function bindNnActivation(container) {
    if (nnCleanup) { nnCleanup(); nnCleanup = null; }
    var root = container.querySelector('.mx-nn');
    if (!root) return;
    var canvas = root.querySelector('#nnCanvas');
    if (!canvas) return;

    function q(sel) { return root.querySelector(sel); }
    function setTxt(sel, txt) { var el = q(sel); if (el) el.textContent = txt; }

    function updateNnUI() {
      var key = NN_ACTS[nnState.act] ? nnState.act : 'relu';
      nnState.act = key;
      var act = NN_ACTS[key];
      var z = clamp(nnState.z, -6, 6);
      nnState.z = Math.round(z * 10) / 10;
      var f0 = act.f(nnState.z);
      var df0 = act.df(nnState.z);
      var chain = Math.pow(df0, 5);

      var btns = root.querySelectorAll('[data-nn-act]');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-nn-act') === key;
        if (btns[i].classList) btns[i].classList.toggle('is-active', on);
        if (btns[i].setAttribute) btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      var zSlider = q('#nnZ');
      if (zSlider && String(zSlider.value) !== String(nnState.z)) zSlider.value = String(nnState.z);
      setTxt('#nnZOut', nnFormatSigned(nnState.z, 1));
      setTxt('#nnActBadge', act.label);

      setTxt('#nnFVal', f0.toFixed(3));
      setTxt('#nnDfVal', df0.toFixed(4));
      setTxt('#nnChain', nnFormatChain(chain));

      var banner = q('#nnBanner');
      if (banner) {
        var tone = 'info';
        var html = '';
        var az = Math.abs(nnState.z);
        if (key === 'sigmoid') {
          if (az > 3.5) {
            tone = 'warning';
            html = '⚠️ <strong>梯度消失区！</strong>导数仅 ' + df0.toFixed(4) + '，反向传播连乘 5 层后梯度几乎归零（≈ ' + chain.toExponential(2) + '），权重学不动了！';
          } else {
            tone = 'info';
            html = 'Sigmoid 把输出压缩到 (0, 1)，导数最大只有 0.25（z = 0 处），多层连乘天然容易衰减。试着把 z 拖到 ±4 以外进入<strong>梯度消失区</strong>。';
          }
        } else if (key === 'tanh') {
          if (az > 3.5) {
            tone = 'warning';
            html = '⚠️ <strong>Tanh 饱和区：</strong>导数仅 ' + df0.toFixed(4) + '，连乘 5 层后 ≈ ' + chain.toExponential(2) + '，深层仍会梯度消失（不过输出以 0 为中心，比 Sigmoid 稍好）。';
          } else {
            tone = 'info';
            html = 'Tanh 输出范围 (−1, 1)，均值接近 0，导数最大为 1（z = 0 处），比 Sigmoid 更利于优化；但两端仍会饱和，试试把 z 拖到 ±5。';
          }
        } else if (key === 'relu') {
          if (nnState.z > 0) {
            tone = 'success';
            html = '✅ <strong>梯度恒为 1，有效缓解深层梯度消失！</strong> 正区间导数不衰减，输出与梯度计算都只需一次 max(0, z)。';
          } else if (nnState.z < 0) {
            tone = 'warning';
            html = '⚠️ <strong>Dead ReLU 风险：</strong>当前 z &lt; 0，输出为 0、梯度也为 0；如果神经元长期落在这个区域，权重将不再更新（“死亡”）。';
          } else {
            tone = 'info';
            html = 'z = 0 是 ReLU 的拐点，数学上不可导；工程实现通常取次梯度 0 或 1，一般避开正好落在 0 的位置。';
          }
        } else {
          tone = 'warning';
          html = '⚠️ <strong>无激活函数：</strong>多层线性变换叠加仍然等价于一次线性变换（W₂(W₁x) = (W₂W₁)x），网络再深也学不会非线性边界。';
        }
        banner.className = 'mx-callout mx-nn-banner is-' + tone;
        banner.innerHTML = html;
      }
      var formula = q('#nnFormula');
      if (formula) {
        formula.innerHTML = '当前激活：<strong>' + esc(act.label) + '</strong><br>f(z) = ' + esc(act.formula) + '<br>f\'(z) = ' + esc(act.dFormula) + '<br>代入 z = ' + nnState.z.toFixed(1) + '：f(z) = ' + f0.toFixed(3) + '，f\'(z) = ' + df0.toFixed(4) + '，5 层连乘 = ' + nnFormatChain(chain);
      }
      drawNnCanvas(canvas, key, nnState.z);
    }

    function updateSoftmaxUI() {
      var logits = nnState.logits;
      var probs = computeSoftmax([logits[0], logits[1], logits[2]]);
      for (var i = 0; i < 3; i++) {
        var slider = q('#nnLogit' + i);
        if (slider && String(slider.value) !== String(logits[i])) slider.value = String(logits[i]);
        setTxt('#nnLogitOut' + i, Number(logits[i]).toFixed(1));
        var fill = q('#nnProbFill' + i);
        if (fill && fill.style) fill.style.width = (probs[i] * 100).toFixed(1) + '%';
        setTxt('#nnProbVal' + i, (probs[i] * 100).toFixed(1) + '%');
      }
      var sumEl = q('#nnSoftmaxSum');
      if (sumEl) sumEl.textContent = '总和 = ' + ((probs[0] + probs[1] + probs[2]) * 100).toFixed(1) + '%';
      var formula = q('#nnSoftmaxFormula');
      if (formula) formula.textContent = nnSoftmaxFormulaText(logits) + (Math.max(logits[0], logits[1], logits[2]) - Math.min(logits[0], logits[1], logits[2]) >= 6 ? '　（分差大 → 概率高度集中）' : (Math.max(logits[0], logits[1], logits[2]) - Math.min(logits[0], logits[1], logits[2]) < 1 ? '　（分差小 → 概率接近均匀分布）' : ''));
    }

    function onClick(evt) {
      var t = evt.target;
      var actNode = findClosest(t, 'data-nn-act', root);
      if (actNode) {
        var key = actNode.getAttribute('data-nn-act');
        if (NN_ACTS[key]) {
          nnState.act = key;
          updateNnUI();
        }
        return;
      }
      var presetNode = findClosest(t, 'data-nn-logit-preset', root);
      if (presetNode) {
        var preset = presetNode.getAttribute('data-nn-logit-preset');
        if (preset === 'sharp') nnState.logits = [4.0, 0.0, -4.0];
        else if (preset === 'flat') nnState.logits = [1.0, 1.0, 1.0];
        else nnState.logits = [2.0, 1.0, 0.1];
        updateSoftmaxUI();
      }
    }

    function onInput(evt) {
      var target = evt && evt.target;
      if (!target || !target.id) return;
      if (target.id === 'nnZ') {
        var z = parseFloat(target.value);
        if (isNaN(z)) return;
        nnState.z = clamp(z, -6, 6);
        updateNnUI();
      } else if (target.id.indexOf('nnLogit') === 0) {
        var idx = parseInt(target.id.slice(7), 10);
        if (isNaN(idx) || idx < 0 || idx > 2) return;
        var v = parseFloat(target.value);
        if (isNaN(v)) return;
        nnState.logits[idx] = clamp(v, -5, 5);
        updateSoftmaxUI();
      }
    }

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    updateNnUI();
    updateSoftmaxUI();

    nnCleanup = function () {
      try {
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
      } catch (e) { /* ignore */ }
    };
  }

  var nnActivationLab = {
    id: 'nn-activation',
    moduleId: 'm2',
    moduleLabel: '模块二 · 深度学习',
    title: '神经网络前向传播与激活函数',
    subtitle: '拖动 z 看 f(z) 与导数曲线，验证梯度消失 / Dead ReLU 并动手玩转 Softmax',
    renderHtml: renderNnActivationHtml,
    bind: bindNnActivation,
    cleanup: function () {
      if (nnCleanup) { nnCleanup(); nnCleanup = null; }
    }
  };

  /* ==================== 实验 4：tree-ensemble ==================== */

  var TREE_W = 460;
  var TREE_H = 300;
  var TREE_SEED = 10;
  var TREE_CFG = { cx1: 165, cy1: 105, cx2: 295, cy2: 195, sx: 64, sy: 58, noise: 0.05 };
  var BAG_SAMPLES = [1, 1, 1, -1, -1, 1, 1, -1];
  var BOOST_SAMPLES = [1, 1, -1, -1, 1, -1, 1, -1];
  var BAG_TREES = [
    { boot: [0, 0, 1, 2, 4, 5, 6, 7], pred: 1 },
    { boot: [0, 1, 3, 3, 4, 5, 6, 7], pred: 1 },
    { boot: [0, 0, 1, 2, 4, 5, 7, 7], pred: -1 }
  ];

  function treeMulberry32(a) {
    return function () {
      var t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function treeGauss(rng) {
    var u = Math.max(1e-9, rng());
    var v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function treeGini(pts) {
    var n = pts.length;
    if (!n) return 0;
    var p = 0;
    for (var i = 0; i < n; i++) if (pts[i].cls === 1) p++;
    var q = n - p;
    return 1 - (p / n) * (p / n) - (q / n) * (q / n);
  }

  function treeMajority(pts) {
    var p = 0;
    for (var i = 0; i < pts.length; i++) if (pts[i].cls === 1) p++;
    return p >= pts.length - p ? 1 : -1;
  }

  function treeBuildNode(pts, depth, maxDepth) {
    var node = { cls: treeMajority(pts), n: pts.length, depth: depth, leaf: true };
    if (depth >= maxDepth || pts.length < 2 || treeGini(pts) < 1e-9) return node;
    var best = null;
    for (var f = 0; f < 2; f++) {
      var key = f === 0 ? 'x' : 'y';
      var sorted = pts.slice().sort(function (a, b) { return a[key] - b[key]; });
      for (var i = 1; i < sorted.length; i++) {
        if (sorted[i][key] - sorted[i - 1][key] < 1e-9) continue;
        var left = sorted.slice(0, i);
        var right = sorted.slice(i);
        var score = (left.length * treeGini(left) + right.length * treeGini(right)) / sorted.length;
        if (!best || score < best.score - 1e-12) {
          best = { score: score, key: key, thr: (sorted[i][key] + sorted[i - 1][key]) / 2, left: left, right: right };
        }
      }
    }
    if (!best) return node;
    node.leaf = false;
    node.key = best.key;
    node.thr = best.thr;
    node.left = treeBuildNode(best.left, depth + 1, maxDepth);
    node.right = treeBuildNode(best.right, depth + 1, maxDepth);
    return node;
  }

  function treePredict(node, p, maxDepth) {
    var cur = node;
    while (!cur.leaf && cur.depth < maxDepth) {
      cur = p[cur.key] <= cur.thr ? cur.left : cur.right;
    }
    return cur.cls;
  }

  function treeAccuracy(tree, pts, depth) {
    var ok = 0;
    for (var i = 0; i < pts.length; i++) {
      if (treePredict(tree, pts[i], depth) === pts[i].cls) ok++;
    }
    return ok / pts.length * 100;
  }

  var treeExpCache = null;

  function getTreeExperiment() {
    if (treeExpCache) return treeExpCache;
    var rng = treeMulberry32(TREE_SEED);
    function make(n, isVal) {
      var arr = [];
      for (var i = 0; i < n; i++) {
        var cls = i % 2 === 0 ? 1 : -1;
        var cx = cls === 1 ? TREE_CFG.cx1 : TREE_CFG.cx2;
        var cy = cls === 1 ? TREE_CFG.cy1 : TREE_CFG.cy2;
        var x = cx + treeGauss(rng) * TREE_CFG.sx;
        var y = cy + treeGauss(rng) * TREE_CFG.sy;
        x = Math.max(18, Math.min(442, x));
        y = Math.max(18, Math.min(282, y));
        var label = cls;
        if (rng() < TREE_CFG.noise) label = -label;
        arr.push({ x: x, y: y, cls: label, origCls: cls, isVal: isVal });
      }
      return arr;
    }
    var train = make(80, false);
    var val = make(100, true);
    var full = treeBuildNode(train, 0, 10);
    var trainAcc = [], valAcc = [];
    var d;
    for (d = 1; d <= 10; d++) {
      trainAcc.push(treeAccuracy(full, train, d));
      valAcc.push(treeAccuracy(full, val, d));
    }
    var bestDepth = 1, bestVal = valAcc[0];
    for (d = 2; d <= 10; d++) {
      if (valAcc[d - 1] > bestVal + 1e-9) {
        bestVal = valAcc[d - 1];
        bestDepth = d;
      }
    }
    treeExpCache = {
      train: train,
      val: val,
      full: full,
      trainAcc: trainAcc,
      valAcc: valAcc,
      bestDepth: bestDepth,
      bestVal: bestVal
    };
    return treeExpCache;
  }

  function treeCollectLeaves(node, maxDepth, bounds, out) {
    if (node.leaf || node.depth >= maxDepth) {
      out.push({ x0: bounds.x0, y0: bounds.y0, x1: bounds.x1, y1: bounds.y1, cls: node.cls, depth: node.depth });
      return;
    }
    if (node.key === 'x') {
      var xm = clamp(node.thr, bounds.x0, bounds.x1);
      treeCollectLeaves(node.left, maxDepth, { x0: bounds.x0, y0: bounds.y0, x1: xm, y1: bounds.y1 }, out);
      treeCollectLeaves(node.right, maxDepth, { x0: xm, y0: bounds.y0, x1: bounds.x1, y1: bounds.y1 }, out);
    } else {
      var ym = clamp(node.thr, bounds.y0, bounds.y1);
      treeCollectLeaves(node.left, maxDepth, { x0: bounds.x0, y0: bounds.y0, x1: bounds.x1, y1: ym }, out);
      treeCollectLeaves(node.right, maxDepth, { x0: bounds.x0, y0: ym, x1: bounds.x1, y1: bounds.y1 }, out);
    }
  }

  function drawTreeCanvas(canvas, depth) {
    var ctx = prepareCanvas(canvas, TREE_W, TREE_H);
    if (!ctx) return;
    var exp = getTreeExperiment();
    drawCanvasBackground(ctx, TREE_W, TREE_H);
    var leaves = [];
    treeCollectLeaves(exp.full, depth, { x0: 0, y0: 0, x1: TREE_W, y1: TREE_H }, leaves);
    var i;
    for (i = 0; i < leaves.length; i++) {
      var lf = leaves[i];
      ctx.fillStyle = lf.cls === 1 ? 'rgba(59,130,246,0.17)' : 'rgba(239,68,68,0.17)';
      ctx.fillRect(lf.x0, lf.y0, lf.x1 - lf.x0, lf.y1 - lf.y0);
    }
    ctx.strokeStyle = 'rgba(100,116,139,0.42)';
    ctx.lineWidth = 1;
    for (i = 0; i < leaves.length; i++) {
      var l2 = leaves[i];
      ctx.strokeRect(l2.x0 + 0.5, l2.y0 + 0.5, Math.max(0, l2.x1 - l2.x0 - 1), Math.max(0, l2.y1 - l2.y0 - 1));
    }
    /* 训练样本 */
    for (i = 0; i < exp.train.length; i++) {
      var pt = exp.train[i];
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = pt.cls === 1 ? '#3b82f6' : '#ef4444';
      ctx.fill();
    }
    /* 验证样本：白边小点 */
    for (i = 0; i < exp.val.length; i++) {
      var pv = exp.val[i];
      ctx.beginPath();
      ctx.arc(pv.x, pv.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = pv.cls === 1 ? '#3b82f6' : '#ef4444';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    drawCanvasTag(ctx, 'max_depth = ' + depth + ' · 轴平行切分区域 ' + leaves.length + ' 块', 10, 10, 'rgba(30,41,59,0.88)', '#ffffff', TREE_W, TREE_H);
  }

  function buildTreeChartSvg(exp, depth) {
    var W = 360, H = 188, padL = 34, padR = 12, padT = 20, padB = 26;
    var pw = W - padL - padR;
    var ph = H - padT - padB;
    var yMin = 60, yMax = 100;
    function X(d) { return padL + (d - 1) / 9 * pw; }
    function Y(a) { return padT + (yMax - a) / (yMax - yMin) * ph; }
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="训练集与验证集准确率随最大深度变化曲线">';
    var ticks = [60, 70, 80, 90, 100];
    var i;
    for (i = 0; i < ticks.length; i++) {
      var yy = Y(ticks[i]);
      s += '<line class="mx-grid-line" x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yy.toFixed(1) + '"/>';
      s += '<text class="mx-chart-txt" x="' + (padL - 6) + '" y="' + (yy + 3).toFixed(1) + '" text-anchor="end">' + ticks[i] + '%</text>';
    }
    s += '<line class="mx-axis-line" x1="' + padL + '" y1="' + (padT + ph) + '" x2="' + (W - padR) + '" y2="' + (padT + ph) + '"/>';
    for (i = 1; i <= 10; i++) {
      s += '<text class="mx-chart-txt" x="' + X(i).toFixed(1) + '" y="' + (padT + ph + 14) + '" text-anchor="middle">' + i + '</text>';
    }
    s += '<text class="mx-chart-txt" x="' + (padL + pw / 2).toFixed(1) + '" y="' + (H - 3) + '" text-anchor="middle">max_depth（1 → 10）</text>';

    var bx = X(exp.bestDepth);
    s += '<line x1="' + bx.toFixed(1) + '" y1="' + padT + '" x2="' + bx.toFixed(1) + '" y2="' + (padT + ph) + '" stroke="#10b981" stroke-width="1.5" stroke-dasharray="4 4"/>';
    var bestLabelAnchor = exp.bestDepth <= 6 ? 'start' : 'end';
    var bestLabelX = exp.bestDepth <= 6 ? bx + 5 : bx - 5;
    s += '<text class="mx-chart-lbl" x="' + bestLabelX.toFixed(1) + '" y="' + (padT - 5) + '" text-anchor="' + bestLabelAnchor + '" style="fill:#0f9f77">最佳剪枝深度 ' + exp.bestDepth + '</text>';

    var curX = X(depth);
    s += '<line x1="' + curX.toFixed(1) + '" y1="' + padT + '" x2="' + curX.toFixed(1) + '" y2="' + (padT + ph) + '" stroke="#3b63f6" stroke-width="1.2" stroke-opacity="0.45"/>';

    function polyline(arr, color) {
      var pts = [];
      for (var k = 0; k < 10; k++) pts.push(X(k + 1).toFixed(1) + ',' + Y(arr[k]).toFixed(1));
      return '<polyline fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="' + pts.join(' ') + '"/>';
    }
    s += polyline(exp.trainAcc, '#3b82f6');
    s += polyline(exp.valAcc, '#f97316');

    for (i = 0; i < 10; i++) {
      var d = i + 1;
      var isCur = d === depth;
      var r = isCur ? 4.2 : 2.3;
      s += '<circle cx="' + X(d).toFixed(1) + '" cy="' + Y(exp.trainAcc[i]).toFixed(1) + '" r="' + r + '" fill="#3b82f6" stroke="#ffffff" stroke-width="' + (isCur ? 1.6 : 0.8) + '"/>';
      s += '<circle cx="' + X(d).toFixed(1) + '" cy="' + Y(exp.valAcc[i]).toFixed(1) + '" r="' + r + '" fill="#f97316" stroke="#ffffff" stroke-width="' + (isCur ? 1.6 : 0.8) + '"/>';
    }
    /* 当前深度数值标签 */
    var tY = Y(exp.trainAcc[depth - 1]);
    var vY = Y(exp.valAcc[depth - 1]);
    var labelAnchor = depth <= 6 ? 'start' : 'end';
    var lx = depth <= 6 ? curX + 7 : curX - 7;
    var trainAbove = tY <= vY;
    var trainLabY = trainAbove ? Math.max(padT + 9, tY - 7) : Math.min(padT + ph - 3, tY + 15);
    var valLabY = trainAbove ? Math.min(padT + ph - 3, vY + 15) : Math.max(padT + 9, vY - 7);
    s += '<text class="mx-chart-txt" x="' + lx.toFixed(1) + '" y="' + trainLabY.toFixed(1) + '" text-anchor="' + labelAnchor + '" style="fill:#1d4ed8;font-weight:700">训练 ' + exp.trainAcc[depth - 1].toFixed(1) + '%</text>';
    s += '<text class="mx-chart-txt" x="' + lx.toFixed(1) + '" y="' + valLabY.toFixed(1) + '" text-anchor="' + labelAnchor + '" style="fill:#c2410c;font-weight:700">验证 ' + exp.valAcc[depth - 1].toFixed(1) + '%</text>';
    s += '</svg>';
    return s;
  }

  function treeIconSvg() {
    return '<span class="mx-tree-ico" aria-hidden="true"><svg viewBox="0 0 28 28"><path d="M14 5v7M14 12L7 21M14 12l7 9" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="14" cy="5" r="3.2" fill="currentColor"/><circle cx="7" cy="21" r="2.7" fill="currentColor"/><circle cx="21" cy="21" r="2.7" fill="currentColor"/></svg></span>';
  }

  function bagDotRowHtml(bootstrap, samples) {
    var counts = [0, 0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < bootstrap.length; i++) counts[bootstrap[i]]++;
    var html = '<div class="mx-bag-dots">';
    for (i = 0; i < 8; i++) {
      var cls = counts[i] > 0 ? (samples[i] === 1 ? 'blue' : 'red') : 'is-off';
      html += '<span class="mx-bag-dot ' + cls + '" title="样本' + i + ' 被抽中 ' + counts[i] + ' 次">' + (counts[i] > 1 ? counts[i] : '') + '</span>';
    }
    html += '</div>';
    return html;
  }

  function bagCardHtml(t, idx) {
    var counts = [0, 0, 0, 0, 0, 0, 0, 0];
    var i;
    for (i = 0; i < t.boot.length; i++) counts[t.boot[i]]++;
    var parts = [];
    var unique = 0;
    for (i = 0; i < 8; i++) {
      if (counts[i] > 0) {
        unique++;
        parts.push(i + (counts[i] > 1 ? '(×' + counts[i] + ')' : ''));
      }
    }
    var predText = t.pred === 1 ? '蓝 ✓' : '红 ✗';
    return '<div class="mx-tree-card" data-bag-card="' + idx + '">' +
      '<div class="mx-tree-card-head"><span class="mx-tree-card-title">' + treeIconSvg() + '第 ' + (idx + 1) + ' 棵树 T' + (idx + 1) + '</span>' +
      '<span class="badge ' + (t.pred === 1 ? 'success' : 'danger') + '">独立预测：' + predText + '</span></div>' +
      '<div class="mx-tree-card-body">随机有放回抽样 8 次：抽中 ' + unique + '/8 个不同样本 → ' + parts.join('、') + '（数字 = 重复抽中次数）' +
      bagDotRowHtml(t.boot, BAG_SAMPLES) + '</div>' +
    '</div>';
  }

  function boostCardHtml(idx, title, body) {
    return '<div class="mx-tree-card" data-boost-card="' + idx + '">' +
      '<div class="mx-tree-card-head"><span class="mx-tree-card-title">' + treeIconSvg() + '第 ' + (idx + 1) + ' 棵树 · 第 ' + (idx + 1) + ' 轮</span><span class="badge warning">串行接力</span></div>' +
      '<div class="mx-tree-card-body">' + body + '</div>' +
    '</div>';
  }

  function bagSamplesHtml() {
    return BAG_SAMPLES.map(function (cls, i) {
      return '<span class="mx-bag-sample"><i class="' + (cls === 1 ? 'blue' : 'red') + '"></i>样本' + i + '</span>';
    }).join('');
  }

  function boostStripHtml() {
    return BOOST_SAMPLES.map(function (cls, i) {
      return '<div class="mx-boost-sample" data-boost-sample="' + i + '">' +
        '<span class="mx-boost-x" aria-hidden="true">✕</span>' +
        '<span class="mx-boost-dot ' + (cls === 1 ? 'blue' : 'red') + '"></span>' +
        '<span class="mx-boost-name">样本' + i + '</span>' +
        '<span class="mx-boost-w">×1.0</span>' +
        '<div class="mx-weight-track"><div class="mx-weight-fill" style="width:33%"></div></div>' +
      '</div>';
    }).join('');
  }

  var treeState = { subtab: 'tree', depth: 4 };

  function treePanelHtml() {
    var exp = getTreeExperiment();
    var depth = clamp(Math.round(treeState.depth), 1, 10);
    var tr = exp.trainAcc[depth - 1];
    var va = exp.valAcc[depth - 1];
    return '<div class="mx-grid">' +
      '<div class="card lab-canvas-card mx-card">' +
        '<div class="mx-head"><h3>带噪声二分类点集 &amp; 轴平行切分边界</h3><span class="badge info">Canvas 460×300</span></div>' +
        '<p class="mx-desc">图中蓝 / 红两类点带轻微重叠与标签噪声。拖动右侧 <strong>最大深度 max_depth</strong> 滑块：浅层只有几块大矩形（欠拟合），越深矩形切得越碎（把噪声也背下来 → 过拟合）。</p>' +
        '<div class="mx-canvas-wrap"><canvas id="treeCanvas" width="460" height="300" aria-label="决策树切分区域与二分类样本点画布"></canvas></div>' +
        '<div class="mx-tree-legend">' +
          '<span><i style="background:rgba(59,130,246,0.5)"></i>蓝色区域 = 预测蓝类</span>' +
          '<span><i style="background:rgba(239,68,68,0.5)"></i>红色区域 = 预测红类</span>' +
          '<span><i style="background:#3b82f6"></i>实心点 = 训练集 80 个</span>' +
          '<span><i style="background:#ef4444;border:2px solid #fff;box-shadow:0 0 0 1px #cbd5e1"></i>白边点 = 验证集 100 个</span>' +
        '</div>' +
        '<p class="mx-note">切分规则：每个节点按 Gini 不纯度下降最大的特征阈值做<strong>轴平行切分</strong>；深度就是最多切几刀，叶子越多模型越复杂。</p>' +
      '</div>' +
      '<div class="card lab-controls-card mx-card">' +
        '<div class="mx-head"><h3>决策树 max_depth 与剪枝过拟合</h3><span class="badge primary" id="treeDepthBadge">当前深度 ' + depth + '</span></div>' +
        '<div class="slider-row mx-slider-row">' +
          '<label for="treeDepth">最大深度</label>' +
          '<input type="range" id="treeDepth" min="1" max="10" step="1" value="' + depth + '" aria-label="决策树最大深度，1 到 10">' +
          '<output id="treeDepthOut">' + depth + '</output>' +
        '</div>' +
        '<div class="mx-tree-acc">' +
          '<div class="mx-acc-card"><span>训练集准确率</span><strong id="treeTrainAcc">' + tr.toFixed(1) + '%</strong><small>80 个训练样本（可记忆）</small><div class="mx-acc-bar"><i id="treeTrainBar" style="background:#3b82f6;width:' + clamp((tr - 60) / 40 * 100, 0, 100).toFixed(0) + '%"></i></div></div>' +
          '<div class="mx-acc-card"><span>验证集准确率</span><strong id="treeValAcc">' + va.toFixed(1) + '%</strong><small>100 个未见样本（真实泛化）</small><div class="mx-acc-bar"><i id="treeValBar" style="background:#f97316;width:' + clamp((va - 60) / 40 * 100, 0, 100).toFixed(0) + '%"></i></div></div>' +
          '<div class="mx-acc-card"><span>最佳剪枝深度</span><strong id="treeBestDepth">深度 ' + exp.bestDepth + '</strong><small>验证集峰值 ' + exp.bestVal.toFixed(1) + '%</small></div>' +
        '</div>' +
        '<div class="mx-callout is-info" id="treeInsight" style="margin-top:10px">拖动滑块观察训练集与验证集准确率的分化。</div>' +
        '<div class="mx-chart-box" id="treeChartBox">' + buildTreeChartSvg(exp, depth) + '</div>' +
        '<div class="mx-tree-legend" style="margin-top:8px">' +
          '<span><i style="background:#3b82f6"></i>训练集准确率</span>' +
          '<span><i style="background:#f97316"></i>验证集准确率</span>' +
          '<span><i style="background:#10b981"></i>最佳剪枝深度</span>' +
        '</div>' +
        '<p class="mx-note">软考要点：树越深模型越复杂 → 训练误差下降、方差增大；验证集先升后降说明深度 &gt; 最佳值时<strong>过拟合</strong>。剪枝手段：预剪枝（限制 max_depth / min_samples_leaf / min_samples_split）、后剪枝、增加训练数据、随机森林集成。</p>' +
      '</div>' +
    '</div>';
  }

  function ensemblePanelHtml() {
    return '<div class="mx-ens-toolbar">' +
        '<button type="button" class="btn btn-primary btn-sm" id="treeRunBtn" data-tree-action="run">▶ 运行一轮对比</button>' +
        '<span class="muted-small" id="treeRunStatus">点击按钮开始推演：左列 3 棵树并行，右列 3 棵树串行。</span>' +
      '</div>' +
      '<div class="mx-grid mx-grid-even">' +
        '<div class="card lab-controls-card mx-card">' +
          '<div class="mx-head"><h3>Bagging · 随机森林</h3><span class="badge primary">并行 · 降方差</span></div>' +
          '<p class="mx-desc">8 个训练样本。对训练集做<strong>有放回随机抽样</strong>训练 3 棵树（每棵约 63% 不同样本被抽中），3 棵树<strong>同时、独立</strong>预测，再少数服从多数<strong>投票</strong>。</p>' +
          '<div class="mx-bag-samples">' + bagSamplesHtml() + '</div>' +
          '<div class="mx-tree-cards" id="treeBagCards">' +
            bagCardHtml(BAG_TREES[0], 0) +
            bagCardHtml(BAG_TREES[1], 1) +
            bagCardHtml(BAG_TREES[2], 2) +
          '</div>' +
          '<div class="mx-vote" id="treeBagVote">等待 3 棵树投票…</div>' +
          '<div class="mx-callout is-info" id="treeBagMsg" style="margin-top:10px">点击「运行一轮对比」，观察 3 棵树如何并行抽样并多数投票。</div>' +
        '</div>' +
        '<div class="card lab-controls-card mx-card">' +
          '<div class="mx-head"><h3>Boosting · XGBoost</h3><span class="badge warning">串行 · 降偏差</span></div>' +
          '<p class="mx-desc">3 棵树<strong>串行接力</strong>：第 1 棵分错的样本打上红叉 ✗ 并<strong>放大权重</strong>；第 2 棵专攻这些高权重样本继续纠错；第 3 棵再攻剩余最大权重样本，最终加权求和。</p>' +
          '<div class="mx-boost-strip" id="treeBoostStrip">' + boostStripHtml() + '</div>' +
          '<div class="mx-tree-cards" id="treeBoostCards">' +
            boostCardHtml(0, '第 1 轮', '8 个样本等权（×1.0）训练 → 分错样本 2、5（红叉 ✗）→ 权重放大到 ×2.0，交给第 2 棵重点学习。') +
            boostCardHtml(1, '第 2 轮', '聚焦高权重红叉样本 2、5 → 纠正样本 2，仍分错样本 5 → 样本 5 权重继续升到 ×3.0。') +
            boostCardHtml(2, '第 3 轮', '专攻剩余最大权重样本 5 → 全部纠正，误差 2/8 → 1/8 → 0/8；3 棵树加权相加，偏差显著下降。') +
          '</div>' +
          '<div class="mx-callout is-info" id="treeBoostMsg" style="margin-top:10px">点击「运行一轮对比」，观察 3 棵树如何串行接力纠错。</div>' +
        '</div>' +
      '</div>' +
      '<div class="mx-callout is-info" style="margin-top:14px"><strong>一句话区分：</strong>Bagging（随机森林）= 多棵深树<strong>并行</strong>、样本随机抽样、<strong>多数投票</strong>，主要降低<strong>方差</strong>（防过拟合、更稳）；Boosting（XGBoost / AdaBoost）= 多棵浅树<strong>串行</strong>、后一棵关注前一棵分错的样本（放大权重 / 拟合残差）、加权求和，主要降低<strong>偏差</strong>（把弱模型练成强模型）。</div>';
  }

  function renderTreeEnsembleHtml() {
    var tab = treeState.subtab === 'ensemble' ? 'ensemble' : 'tree';
    return STYLE_OPEN + '<div class="mx-lab mx-tree">' +
      '<div class="mx-tools" style="margin-bottom:12px">' +
        '<button type="button" class="btn btn-secondary btn-sm' + (tab === 'tree' ? ' is-active' : '') + '" data-tree-tab="tree">① 决策树 max_depth 与剪枝</button>' +
        '<button type="button" class="btn btn-secondary btn-sm' + (tab === 'ensemble' ? ' is-active' : '') + '" data-tree-tab="ensemble">② Bagging vs Boosting 推演</button>' +
      '</div>' +
      '<div id="treePanelTree"' + (tab === 'tree' ? '' : ' class="mx-hidden"') + '>' + treePanelHtml() + '</div>' +
      '<div id="treePanelEnsemble"' + (tab === 'ensemble' ? '' : ' class="mx-hidden"') + '>' + ensemblePanelHtml() + '</div>' +
    '</div>';
  }

  var treeCleanupFn = null;

  function bindTreeEnsemble(container) {
    if (treeCleanupFn) { treeCleanupFn(); treeCleanupFn = null; }
    var root = container.querySelector('.mx-tree');
    if (!root) return;
    var canvas = root.querySelector('#treeCanvas');
    var timers = [];
    var runSeq = 0;

    function q(sel) { return root.querySelector(sel); }
    function setTxt(sel, txt) { var el = q(sel); if (el) el.textContent = txt; }
    function later(fn, ms) {
      var id = setTimeout(function () {
        for (var i = 0; i < timers.length; i++) if (timers[i] === id) { timers.splice(i, 1); break; }
        fn();
      }, ms);
      timers.push(id);
      return id;
    }
    function clearTimers() {
      for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      timers = [];
      runSeq++;
    }

    function updateTreeUI() {
      var exp = getTreeExperiment();
      var depth = clamp(Math.round(treeState.depth), 1, 10);
      treeState.depth = depth;
      var tr = exp.trainAcc[depth - 1];
      var va = exp.valAcc[depth - 1];
      var slider = q('#treeDepth');
      if (slider && String(slider.value) !== String(depth)) slider.value = String(depth);
      setTxt('#treeDepthOut', String(depth));
      setTxt('#treeDepthBadge', '当前深度 ' + depth);
      setTxt('#treeTrainAcc', tr.toFixed(1) + '%');
      setTxt('#treeValAcc', va.toFixed(1) + '%');
      setTxt('#treeBestDepth', '深度 ' + exp.bestDepth);
      var barT = q('#treeTrainBar');
      if (barT && barT.style) barT.style.width = clamp((tr - 60) / 40 * 100, 0, 100).toFixed(0) + '%';
      var barV = q('#treeValBar');
      if (barV && barV.style) barV.style.width = clamp((va - 60) / 40 * 100, 0, 100).toFixed(0) + '%';

      var insight = q('#treeInsight');
      if (insight) {
        if (depth < exp.bestDepth) {
          insight.className = 'mx-callout is-info';
          insight.innerHTML = '<strong>欠拟合区（深度 ' + depth + ' &lt; 最佳 ' + exp.bestDepth + '）：</strong>切分还太粗，训练集 ' + tr.toFixed(1) + '%、验证集 ' + va.toFixed(1) + '%，两边都还没学好 → 模型太简单、偏差高。试着把深度调大。';
        } else if (depth === exp.bestDepth) {
          insight.className = 'mx-callout is-success';
          insight.innerHTML = '✅ <strong>最佳剪枝深度 = ' + exp.bestDepth + '：</strong>验证集准确率 ' + va.toFixed(1) + '% 达到峰值，训练集 ' + tr.toFixed(1) + '%；偏差与方差平衡最好，工程上优先选它（剪枝到这一层）。';
        } else {
          insight.className = 'mx-callout is-warning';
          insight.innerHTML = '⚠️ <strong>过拟合区（深度 ' + depth + ' &gt; 最佳 ' + exp.bestDepth + '）：</strong>训练集一路飙到 ' + tr.toFixed(1) + '%，验证集却从峰值 ' + exp.bestVal.toFixed(1) + '% 跌到 ' + va.toFixed(1) + '%。树越深切得越碎，把噪声也当规律背下来了 → 剪枝 / 限制 max_depth / 提高 min_samples_leaf / 增加数据。';
        }
      }
      var chart = q('#treeChartBox');
      if (chart) chart.innerHTML = buildTreeChartSvg(exp, depth);
      if (canvas) drawTreeCanvas(canvas, depth);
    }

    function applyTreeTabUI() {
      var tab = treeState.subtab === 'ensemble' ? 'ensemble' : 'tree';
      var btns = root.querySelectorAll('[data-tree-tab]');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-tree-tab') === tab;
        if (btns[i].classList) btns[i].classList.toggle('is-active', on);
      }
      var pT = q('#treePanelTree');
      var pE = q('#treePanelEnsemble');
      if (pT && pT.classList) pT.classList.toggle('mx-hidden', tab !== 'tree');
      if (pE && pE.classList) pE.classList.toggle('mx-hidden', tab !== 'ensemble');
      if (tab === 'tree') updateTreeUI();
    }

    function setBagCardsOn(on) {
      var cards = root.querySelectorAll('[data-bag-card]');
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].classList) cards[i].classList.toggle('is-on', !!on);
      }
    }
    function setBoostCardOn(idx, on) {
      var cards = root.querySelectorAll('[data-boost-card]');
      for (var i = 0; i < cards.length; i++) {
        if (parseInt(cards[i].getAttribute('data-boost-card'), 10) === idx && cards[i].classList) {
          cards[i].classList.toggle('is-on', !!on);
        }
      }
    }
    function setBoostState(weights, errors, focus) {
      for (var i = 0; i < 8; i++) {
        var node = q('[data-boost-sample="' + i + '"]');
        if (!node) continue;
        var w = weights[i] || 1;
        if (node.classList) {
          node.classList.toggle('is-error', !!errors[i]);
          node.classList.toggle('is-focus', !!(focus && focus[i]));
        }
        var wEl = node.querySelector('.mx-boost-w');
        if (wEl) wEl.textContent = '×' + w.toFixed(1);
        var fill = node.querySelector('.mx-weight-fill');
        if (fill && fill.style) fill.style.width = Math.round(w / 3 * 100) + '%';
      }
    }

    function resetEnsembleUI() {
      setBagCardsOn(false);
      for (var i = 0; i < 3; i++) setBoostCardOn(i, false);
      setBoostState([1, 1, 1, 1, 1, 1, 1, 1], [false, false, false, false, false, false, false, false], null);
      var vote = q('#treeBagVote');
      if (vote) {
        if (vote.classList) vote.classList.remove('is-on');
        vote.textContent = '等待 3 棵树投票…';
      }
      var bagMsg = q('#treeBagMsg');
      if (bagMsg) {
        bagMsg.className = 'mx-callout is-info';
        bagMsg.innerHTML = '点击「运行一轮对比」，观察 3 棵树如何并行抽样并多数投票。';
      }
      var boostMsg = q('#treeBoostMsg');
      if (boostMsg) {
        boostMsg.className = 'mx-callout is-info';
        boostMsg.innerHTML = '点击「运行一轮对比」，观察 3 棵树如何串行接力纠错。';
      }
      setTxt('#treeRunStatus', '点击按钮开始推演：左列 3 棵树并行，右列 3 棵树串行。');
    }

    function runEnsembleDemo() {
      clearTimers();
      var seq = runSeq;
      resetEnsembleUI();
      setTxt('#treeRunStatus', '⏳ 推演中：左列 3 棵树并行抽样，右列 3 棵树串行接力…');

      later(function () {
        if (seq !== runSeq) return;
        /* Bagging：3 棵树同时点亮（并行）+ Boosting 第 1 轮 */
        setBagCardsOn(true);
        var bagMsg = q('#treeBagMsg');
        if (bagMsg) {
          bagMsg.className = 'mx-callout is-info';
          bagMsg.innerHTML = '⏳ 3 棵树正在<strong>同时、独立</strong>地完成随机抽样与训练，各自给出预测…';
        }
        setBoostCardOn(0, true);
        setBoostState(
          [1, 1, 2, 1, 1, 2, 1, 1],
          [false, false, true, false, false, true, false, false],
          [false, false, true, false, false, true, false, false]
        );
        var bMsg = q('#treeBoostMsg');
        if (bMsg) {
          bMsg.className = 'mx-callout is-warning';
          bMsg.innerHTML = '第 1 棵树：8 个样本等权（×1.0）训练 → 分错样本 2、5（红叉 ✗）→ <strong>权重放大到 ×2.0</strong>，交给第 2 棵重点学习。';
        }
      }, 60);

      later(function () {
        if (seq !== runSeq) return;
        var vote = q('#treeBagVote');
        if (vote) {
          if (vote.classList) vote.classList.add('is-on');
          vote.innerHTML = '投票结果：蓝 2 票 vs 红 1 票 → 集成预测：<strong>蓝 ✓</strong>（单棵树方差大，多数投票降方差）';
        }
        var bagMsg = q('#treeBagMsg');
        if (bagMsg) {
          bagMsg.className = 'mx-callout is-success';
          bagMsg.innerHTML = '✅ <strong>并行抽样完成：</strong>3 棵树各自在不同抽样集上独立预测（蓝 ✓、蓝 ✓、红 ✗），<strong>多数投票 2:1 → 蓝 ✓</strong>。单棵树的随机波动被投票抵消，结果更稳 → <strong>降方差</strong>。';
        }
        setBoostCardOn(1, true);
        setBoostState(
          [1, 1, 1, 1, 1, 3, 1, 1],
          [false, false, false, false, false, true, false, false],
          [false, false, false, false, false, true, false, false]
        );
        var bMsg = q('#treeBoostMsg');
        if (bMsg) {
          bMsg.className = 'mx-callout is-warning';
          bMsg.innerHTML = '第 2 棵树：聚焦高权重红叉样本 2、5 → <strong>纠正样本 2</strong>，仍分错样本 5 → 样本 5 权重继续升到 <strong>×3.0</strong>。';
        }
      }, 780);

      later(function () {
        if (seq !== runSeq) return;
        setBoostCardOn(2, true);
        setBoostState(
          [1, 1, 1, 1, 1, 1, 1, 1],
          [false, false, false, false, false, false, false, false],
          null
        );
        var bMsg = q('#treeBoostMsg');
        if (bMsg) {
          bMsg.className = 'mx-callout is-success';
          bMsg.innerHTML = '✅ <strong>串行接力完成：</strong>第 3 棵树专攻剩余最大权重样本 5 → 全部纠正，误差 <strong>2/8 → 1/8 → 0/8</strong>；3 棵树按权重相加，<strong>偏差显著下降</strong>。';
        }
        setTxt('#treeRunStatus', '✅ 对比推演完成：Bagging 并行抽样 + 多数投票降方差；Boosting 串行接力 + 放大错题权重降偏差。');
      }, 1520);
    }

    function onClick(evt) {
      var t = evt.target;
      var tabNode = findClosest(t, 'data-tree-tab', root);
      if (tabNode) {
        var tab = tabNode.getAttribute('data-tree-tab');
        if (tab === 'tree' || tab === 'ensemble') {
          treeState.subtab = tab;
          applyTreeTabUI();
        }
        return;
      }
      var actNode = findClosest(t, 'data-tree-action', root);
      if (actNode && actNode.getAttribute('data-tree-action') === 'run') {
        runEnsembleDemo();
      }
    }

    function onInput(evt) {
      var target = evt && evt.target;
      if (!target || target.id !== 'treeDepth') return;
      var d = parseInt(target.value, 10);
      if (isNaN(d)) return;
      treeState.depth = clamp(d, 1, 10);
      updateTreeUI();
    }

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    applyTreeTabUI();
    resetEnsembleUI();

    treeCleanupFn = function () {
      clearTimers();
      try {
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
      } catch (e) { /* ignore */ }
    };
  }

  var treeEnsembleLab = {
    id: 'tree-ensemble',
    moduleId: 'm2',
    moduleLabel: '模块二 · 机器学习',
    title: '决策树深度剪枝 & Bagging vs Boosting',
    subtitle: '拖动 max_depth 看训练/验证准确率分化找最佳剪枝深度，一键推演随机森林与 XGBoost',
    renderHtml: renderTreeEnsembleHtml,
    bind: bindTreeEnsemble,
    cleanup: function () {
      if (treeCleanupFn) { treeCleanupFn(); treeCleanupFn = null; }
    }
  };

  /* ==================== 实验 5：cnn-transformer ==================== */

  var CNN_SIZE = 6;
  var CNN_KERNEL = [
    [-1, 0, 1],
    [-1, 0, 1],
    [-1, 0, 1]
  ];
  var CNN_PATTERNS = {
    vertical: { label: '竖线图案', matrix: buildCnnPattern('vertical') },
    cross: { label: '十字图案', matrix: buildCnnPattern('cross') }
  };

  function buildCnnPattern(kind) {
    var m = [];
    for (var r = 0; r < CNN_SIZE; r++) {
      var row = [];
      for (var c = 0; c < CNN_SIZE; c++) {
        var v;
        if (kind === 'vertical') v = (c === 2 || c === 3) ? 240 : 20;
        else v = (r === 2 || r === 3 || c === 2 || c === 3) ? 240 : 20;
        row.push(v);
      }
      m.push(row);
    }
    return m;
  }

  function cnnOutSize(stride, padding) {
    return Math.floor((CNN_SIZE - 3 + 2 * padding) / stride) + 1;
  }

  function cnnCompute(state) {
    var pat = CNN_PATTERNS[state.pattern] || CNN_PATTERNS.vertical;
    var mat = pat.matrix;
    var S = state.stride === 2 ? 2 : 1;
    var P = state.padding === 1 ? 1 : 0;
    var n = cnnOutSize(S, P);
    var out = [], positions = [], maxAbs = 0;
    for (var oy = 0; oy < n; oy++) {
      for (var ox = 0; ox < n; ox++) {
        var acc = 0;
        var terms = [];
        for (var ky = 0; ky < 3; ky++) {
          for (var kx = 0; kx < 3; kx++) {
            var iy = oy * S + ky - P;
            var ix = ox * S + kx - P;
            var isPad = iy < 0 || iy >= CNN_SIZE || ix < 0 || ix >= CNN_SIZE;
            var val = isPad ? 0 : mat[iy][ix];
            var kv = CNN_KERNEL[ky][kx];
            acc += val * kv;
            terms.push({ val: val, kv: kv, prod: val * kv, pad: isPad });
          }
        }
        out.push(acc);
        positions.push({ oy: oy, ox: ox, val: acc, terms: terms });
        if (Math.abs(acc) > maxAbs) maxAbs = Math.abs(acc);
      }
    }
    return { matrix: mat, n: n, out: out, positions: positions, maxAbs: maxAbs, stride: S, padding: P };
  }

  function buildCnnInputGridHtml(comp, state) {
    var P = comp.padding;
    var dim = CNN_SIZE + 2 * P;
    var posIdx = clamp(state.step, 0, comp.positions.length - 1);
    var pos = comp.positions[posIdx];
    var wy0 = pos.oy * comp.stride - P;
    var wx0 = pos.ox * comp.stride - P;
    var html = '<div class="mx-matrix" style="grid-template-columns:repeat(' + dim + ',minmax(0,1fr));max-width:' + Math.min(280, dim * 35) + 'px">';
    for (var r = -P; r < CNN_SIZE + P; r++) {
      for (var c = -P; c < CNN_SIZE + P; c++) {
        var isPad = r < 0 || r >= CNN_SIZE || c < 0 || c >= CNN_SIZE;
        var inWin = r >= wy0 && r <= wy0 + 2 && c >= wx0 && c <= wx0 + 2;
        var cls = 'mx-matrix-cell ' + (isPad ? 'is-pad' : 'is-pix') + (inWin ? ' is-win' : '');
        if (isPad) {
          html += '<div class="' + cls + '" title="Padding 零填充">0</div>';
        } else {
          var v = comp.matrix[r][c];
          var txtColor = v > 128 ? '#0f172a' : '#f8fafc';
          html += '<div class="' + cls + '" title="输入像素(' + r + ',' + c + ') = ' + v + '" style="background:rgb(' + v + ',' + v + ',' + v + ');color:' + txtColor + '">' + v + '</div>';
        }
      }
    }
    html += '</div>';
    return html;
  }

  function buildCnnOutputGridHtml(comp, state) {
    var n = comp.n;
    var curIdx = clamp(state.step, 0, comp.positions.length - 1);
    var cur = comp.positions[curIdx];
    var maxAbs = comp.maxAbs || 1;
    var html = '<div class="mx-matrix" style="grid-template-columns:repeat(' + n + ',minmax(0,1fr));max-width:' + Math.min(280, n * 38) + 'px">';
    for (var oy = 0; oy < n; oy++) {
      for (var ox = 0; ox < n; ox++) {
        var v = comp.out[oy * n + ox];
        var isCur = oy === cur.oy && ox === cur.ox;
        var cls = 'mx-matrix-cell is-pix' + (isCur ? ' is-cur' : '');
        var ratio = clamp(Math.abs(v) / maxAbs, 0, 1);
        var style;
        if (v > 0) style = 'background:rgba(59,130,246,' + (0.12 + ratio * 0.50).toFixed(2) + ');';
        else if (v < 0) style = 'background:rgba(239,68,68,' + (0.12 + ratio * 0.50).toFixed(2) + ');';
        else style = 'background:var(--mx-surface3);';
        html += '<div class="' + cls + '" style="' + style + '" title="输出特征图[' + oy + '][' + ox + '] = ' + v + '">' + v + '</div>';
      }
    }
    html += '</div>';
    return html;
  }

  function cnnKernelGridHtml() {
    var html = '<div class="mx-kernel-grid">';
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        var v = CNN_KERNEL[r][c];
        var cls = 'mx-kernel-cell ' + (v < 0 ? 'is-neg' : (v > 0 ? 'is-pos' : 'is-zero'));
        html += '<div class="' + cls + '">' + (v > 0 ? '+' + v : String(v)) + '</div>';
      }
    }
    html += '</div>';
    return html;
  }

  function buildCnnMacHtml(pos, comp) {
    var parts = [];
    var chips = [];
    var hasPad = false;
    for (var k = 0; k < pos.terms.length; k++) {
      var t = pos.terms[k];
      if (t.pad) hasPad = true;
      parts.push(t.val + '×(' + t.kv + ')');
      chips.push('<span class="mx-mac-chip' + (t.pad ? ' is-pad' : '') + '">' + t.val + '×(' + t.kv + ')=' + t.prod + '</span>');
    }
    return '<div class="mx-mac-chips">' + chips.join('') + '</div>' +
      '<div class="mx-formula">乘累加：Σ = ' + parts.join(' + ') + ' = <strong>' + pos.val + '</strong>' +
      (hasPad ? '<br><span class="muted-small">当前窗口越出 6×6 边界，越界位置按 Padding 补 0 参与卷积。</span>' : '') +
      '</div>';
  }

  function cnnPanelHtml() {
    var comp = cnnCompute(cnnState);
    var total = comp.positions.length;
    if (cnnState.step < 0 || cnnState.step >= total) cnnState.step = 0;
    var step = cnnState.step;
    var pos = comp.positions[step];
    var P = comp.padding;
    var S = comp.stride;
    var winY = pos.oy * S - P;
    var winX = pos.ox * S - P;
    var inputLabel = '6×6' + (P ? '（P=1 → 8×8 含补 0 环）' : '');
    return '<div class="mx-grid">' +
      '<div class="card lab-canvas-card mx-card">' +
        '<div class="mx-head"><h3>CNN 卷积滑窗步进器</h3><span class="badge info" id="cnnConfigBadge">6×6 输入 · 3×3 卷积核</span></div>' +
        '<p class="mx-desc">左侧 6×6 灰度矩阵内置<strong>竖线 / 十字</strong>清晰图案，右侧 3×3 <strong>竖边检测卷积核</strong>（左列 −1、中列 0、右列 +1）。点「单步滑动」或「自动滑窗」，实时高亮当前 3×3 感受野、展示 9 项乘累加公式，并动态填出输出特征图；切换 Stride / Padding 观察尺寸公式 <code>floor((W−K+2P)/S)+1</code> 的变化。</p>' +
        '<div class="mx-matrix-pair">' +
          '<div class="mx-matrix-block">' +
            '<div class="mx-matrix-label">输入像素矩阵<br><span id="cnnInputLabel">' + inputLabel + '</span></div>' +
            '<div id="cnnInputGrid" class="mx-matrix-holder">' + buildCnnInputGridHtml(comp, cnnState) + '</div>' +
          '</div>' +
          '<div class="mx-matrix-block">' +
            '<div class="mx-matrix-label">输出特征图<br><span id="cnnOutputLabel">' + comp.n + '×' + comp.n + ' · S=' + S + ', P=' + P + '</span></div>' +
            '<div id="cnnOutputGrid" class="mx-matrix-holder">' + buildCnnOutputGridHtml(comp, cnnState) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="mx-legend">' +
          '<span><i class="mx-dot orange"></i>金色描边 = 当前 3×3 感受野窗口 / 当前输出格</span>' +
          '<span><i class="mx-dot blue"></i>正输出（左暗右亮）</span>' +
          '<span><i class="mx-dot red"></i>负输出（左亮右暗）</span>' +
        '</div>' +
        '<p class="mx-note">卷积核 [[−1, 0, 1], [−1, 0, 1], [−1, 0, 1]] 对<strong>水平方向亮度变化</strong>（竖直边缘）响应最强：左暗右亮得正值，左亮右暗得负值，平坦区域接近 0。</p>' +
      '</div>' +
      '<div class="mx-stack">' +
        '<div class="card lab-controls-card mx-card">' +
          '<div class="mx-head"><h3>3×3 竖边检测卷积核 &amp; 滑窗控制</h3><span class="badge warning" id="cnnStepBadge">位置 ' + (step + 1) + ' / ' + total + '</span></div>' +
          '<div class="mx-matrix-pair" style="align-items:center;gap:12px">' +
            '<div class="mx-matrix-block" style="flex:0 1 auto">' +
              '<div class="mx-matrix-label">卷积核 K（3×3）</div>' +
              '<div id="cnnKernelGrid">' + cnnKernelGridHtml() + '</div>' +
            '</div>' +
            '<div class="mx-matrix-block" style="flex:1 1 160px;align-items:flex-start">' +
              '<div class="mx-matrix-label" style="text-align:left">图案</div>' +
              '<div class="mx-tools">' +
                '<button type="button" class="btn btn-secondary btn-xs" data-cnn-pattern="vertical">竖线图案</button>' +
                '<button type="button" class="btn btn-secondary btn-xs" data-cnn-pattern="cross">十字图案</button>' +
              '</div>' +
              '<div class="mx-matrix-label" style="text-align:left;margin-top:6px">Stride 步长</div>' +
              '<div class="mx-tools">' +
                '<button type="button" class="btn btn-secondary btn-xs" data-cnn-stride="1">Stride = 1</button>' +
                '<button type="button" class="btn btn-secondary btn-xs" data-cnn-stride="2">Stride = 2</button>' +
              '</div>' +
              '<div class="mx-matrix-label" style="text-align:left;margin-top:6px">Padding 零填充</div>' +
              '<div class="mx-tools">' +
                '<button type="button" class="btn btn-secondary btn-xs" data-cnn-padding="0">Padding = 0</button>' +
                '<button type="button" class="btn btn-secondary btn-xs" data-cnn-padding="1">Padding = 1</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="mx-section" style="margin-top:12px;padding-top:12px">' +
            '<div class="mx-tools" style="margin-bottom:8px">' +
              '<button type="button" class="btn btn-primary btn-sm" data-cnn-action="next">单步滑动 →</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" id="cnnAutoBtn" data-cnn-action="auto">▶ 自动滑窗</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-cnn-action="reset">回到第 1 步</button>' +
            '</div>' +
            '<div class="mx-cnn-info" id="cnnStepInfo">位置 <strong>' + (step + 1) + ' / ' + total + '</strong>：3×3 感受野窗口左上角 (' + winY + ', ' + winX + ') → 输出特征图 [' + pos.oy + '][' + pos.ox + '] = <strong>' + pos.val + '</strong></div>' +
            '<div class="mx-formula mx-dim-box" id="cnnDimFormula">输出尺寸 = floor((W − K + 2P) / S) + 1 = floor((6 − 3 + 2×' + P + ') / ' + S + ') + 1 = <strong>' + comp.n + '</strong> → 特征图 <strong>' + comp.n + ' × ' + comp.n + '</strong></div>' +
            '<div style="margin-top:10px" id="cnnMacBox">' + buildCnnMacHtml(pos, comp) + '</div>' +
            '<p class="mx-note">感受野 3×3 每步覆盖 9 个位置、做 9 次乘累加得到 1 个输出值；Stride 越大输出越小；Padding=1 在四周补一圈 0，可保住边界信息并改变输出尺寸。</p>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ---------- Transformer 自注意力 ---------- */

  var ATTN_SVG_W = 420;
  var ATTN_SVG_H = 344;
  var ATTN_TOKEN_Y = 18;
  var ATTN_TOKEN_H = 34;
  var ATTN_BASE_Y = 312;

  var ATTN_SENTENCES = [
    {
      id: 'cat',
      label: '例句 1：小猫追毛线球',
      tokens: ['小猫', '追着', '毛线球', '，', '它', '跑得', '很快'],
      pronoun: 4,
      weights: [
        [55, 20, 15, 2, 4, 2, 2],
        [55, 15, 25, 1, 2, 1, 1],
        [18, 32, 38, 2, 7, 2, 1],
        [12, 10, 10, 40, 10, 9, 9],
        [68, 5, 12, 1, 6, 5, 3],
        [14, 6, 3, 1, 52, 20, 4],
        [10, 3, 3, 1, 35, 40, 8]
      ],
      focusExplain: '『它』把 68% 的最高注意力给了『小猫』——模型在一次并行计算里直接建立跨 4 个词的长距离指代关系；如果换成 RNN，需要把『小猫』的信息一步步传过 4 个时间步，容易遗忘。'
    },
    {
      id: 'dev',
      label: '例句 2：程序员修 Bug',
      tokens: ['程序员', '修复了', '线上', 'Bug', '，', '用户', '夸奖了', '他'],
      pronoun: 7,
      weights: [
        [48, 24, 10, 8, 2, 4, 2, 2],
        [52, 14, 12, 18, 1, 1, 1, 1],
        [12, 22, 32, 28, 2, 1, 1, 2],
        [12, 28, 24, 29, 2, 1, 1, 3],
        [8, 10, 8, 10, 38, 10, 8, 8],
        [8, 5, 2, 3, 2, 40, 25, 15],
        [16, 8, 2, 4, 2, 52, 12, 4],
        [63, 6, 3, 5, 1, 14, 4, 4]
      ],
      focusExplain: '『他』把 63% 的最高注意力给了『程序员』，而不是距离更近的『用户』——跨越『，用户 夸奖了』准确抓住真正的指代对象，体现了自注意力对长距离依赖的建模能力。'
    }
  ];

  var cnnState = {
    subtab: 'cnn',
    pattern: 'vertical',
    stride: 1,
    padding: 0,
    step: 0,
    sentence: 0,
    selectedToken: 4
  };

  function attnTokenWidth(text) {
    var w = 0;
    for (var i = 0; i < text.length; i++) {
      w += text.charCodeAt(i) > 255 ? 13.5 : 8;
    }
    return Math.round(w + 16);
  }

  function attnLayout(sentence) {
    var tokens = sentence.tokens;
    var widths = [], total = 0, gap = 6;
    var i;
    for (i = 0; i < tokens.length; i++) {
      var w = attnTokenWidth(tokens[i]);
      widths.push(w);
      total += w;
    }
    total += gap * (tokens.length - 1);
    var maxW = 400;
    var scale = total > maxW ? maxW / total : 1;
    var effGap = gap * scale;
    var effTotal = total * scale;
    var x = (ATTN_SVG_W - effTotal) / 2;
    var boxes = [];
    for (i = 0; i < tokens.length; i++) {
      var bw = widths[i] * scale;
      boxes.push({ x: x, w: bw, cx: x + bw / 2, text: tokens[i] });
      x += bw + effGap;
    }
    return boxes;
  }

  function attnValidSelection(sentence, idx) {
    var n = sentence.tokens.length;
    if (typeof idx !== 'number' || isNaN(idx) || idx < 0 || idx >= n) return sentence.pronoun;
    return idx;
  }

  function buildAttnSvg(sentence, selIdx) {
    var boxes = attnLayout(sentence);
    var n = sentence.tokens.length;
    var sel = attnValidSelection(sentence, selIdx);
    var row = sentence.weights[sel];
    var xSel = boxes[sel].cx;
    var topIdx = -1, topW = -1;
    var i, j;
    for (j = 0; j < n; j++) {
      if (j !== sel && row[j] > topW) { topW = row[j]; topIdx = j; }
    }
    var svg = '<svg class="mx-attn-svg" viewBox="0 0 ' + ATTN_SVG_W + ' ' + ATTN_SVG_H + '" role="img" aria-label="自注意力弧线连线图">';
    /* 每个词到基线的虚线引导 */
    for (i = 0; i < n; i++) {
      svg += '<line x1="' + boxes[i].cx.toFixed(1) + '" y1="' + (ATTN_TOKEN_Y + ATTN_TOKEN_H + 3) + '" x2="' + boxes[i].cx.toFixed(1) + '" y2="' + ATTN_BASE_Y + '" stroke="currentColor" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="2 3"/>';
    }
    for (i = 0; i < n; i++) {
      svg += '<circle cx="' + boxes[i].cx.toFixed(1) + '" cy="' + ATTN_BASE_Y + '" r="2.6" fill="#94a3b8"/>';
    }
    var arcs = [];
    for (j = 0; j < n; j++) {
      if (j === sel) continue;
      arcs.push({ j: j, w: row[j] });
    }
    arcs.sort(function (a, b) { return a.w - b.w; });
    var arcInfos = [];
    for (i = 0; i < arcs.length; i++) {
      var a = arcs[i];
      var xj = boxes[a.j].cx;
      var dist = Math.abs(xj - xSel);
      var h = Math.min(170, 22 + dist * 0.52);
      var mx = (xSel + xj) / 2;
      var cy = ATTN_BASE_Y - 2 * h;
      var isTop = a.j === topIdx;
      var color = isTop ? '#f97316' : '#3b63f6';
      var sw = 1.1 + (a.w / 100) * 9.4;
      var op = 0.16 + (a.w / 100) * 0.80;
      svg += '<path d="M ' + xSel.toFixed(1) + ' ' + ATTN_BASE_Y + ' Q ' + mx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + xj.toFixed(1) + ' ' + ATTN_BASE_Y + '" fill="none" stroke="' + color + '" stroke-width="' + sw.toFixed(2) + '" stroke-linecap="round" stroke-opacity="' + op.toFixed(2) + '"/>';
      arcInfos.push({ j: a.j, w: a.w, mx: mx, apexY: ATTN_BASE_Y - h, isTop: isTop });
    }
    /* 权重百分比标签：>= 4% 的弧线显示 */
    arcInfos.sort(function (a, b) { return a.w - b.w; });
    for (i = 0; i < arcInfos.length; i++) {
      var info = arcInfos[i];
      if (info.w < 4) continue;
      var label = info.w + '%';
      var lw = label.length * 6.4 + 12;
      var ly = info.apexY - 9;
      if (ly < 60) ly = 60;
      var rectFill = info.isTop ? '#f97316' : '#ffffff';
      var rectStroke = info.isTop ? '#ea580c' : '#cbd5e1';
      var txtFill = info.isTop ? '#ffffff' : '#1e293b';
      svg += '<rect x="' + (info.mx - lw / 2).toFixed(1) + '" y="' + (ly - 15).toFixed(1) + '" width="' + lw.toFixed(1) + '" height="15" rx="7.5" fill="' + rectFill + '" stroke="' + rectStroke + '" stroke-width="1"/>';
      svg += '<text x="' + info.mx.toFixed(1) + '" y="' + (ly - 4).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="800" fill="' + txtFill + '">' + label + '</text>';
    }
    /* 词块（可点击） */
    for (i = 0; i < n; i++) {
      var box = boxes[i];
      var isSel = i === sel;
      var wt = row[i];
      var fill, stroke, swd;
      if (isSel) {
        fill = '#3b63f6';
        stroke = '#2647d3';
        swd = 2;
      } else {
        var al = 0.05 + (wt / 100) * 0.36;
        fill = 'rgba(59,99,246,' + al.toFixed(2) + ')';
        stroke = i === topIdx ? '#f97316' : 'rgba(59,99,246,' + (0.25 + (wt / 100) * 0.55).toFixed(2) + ')';
        swd = i === topIdx ? 2 : 1.5;
      }
      svg += '<g class="mx-attn-token' + (isSel ? ' is-selected' : '') + '" data-token-index="' + i + '" tabindex="0" role="button" aria-label="查看「' + esc(sentence.tokens[i]) + '」的注意力分布" aria-pressed="' + (isSel ? 'true' : 'false') + '">';
      svg += '<rect x="' + box.x.toFixed(1) + '" y="' + ATTN_TOKEN_Y + '" width="' + box.w.toFixed(1) + '" height="' + ATTN_TOKEN_H + '" rx="9" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + swd + '"/>';
      svg += '<text x="' + box.cx.toFixed(1) + '" y="' + (ATTN_TOKEN_Y + 22) + '" text-anchor="middle" font-size="13.5" font-weight="' + (isSel ? '800' : '700') + '">' + esc(sentence.tokens[i]) + '</text>';
      svg += '</g>';
    }
    svg += '</svg>';
    return svg;
  }

  function buildAttnSideHtml(sentence, selIdx) {
    var tokens = sentence.tokens;
    var sel = attnValidSelection(sentence, selIdx);
    var row = sentence.weights[sel];
    var items = [];
    var i;
    for (i = 0; i < tokens.length; i++) {
      if (i === sel) continue;
      items.push({ i: i, token: tokens[i], w: row[i] });
    }
    items.sort(function (a, b) { return b.w - a.w; });
    var top = items[0];
    var listHtml = items.map(function (it, idx) {
      return '<div class="mx-attn-row' + (idx === 0 ? ' is-top' : '') + '">' +
        '<span class="mx-attn-row-label">' + esc(it.token) + '</span>' +
        '<div class="mx-attn-bar-track"><div class="mx-attn-bar-fill" style="width:' + it.w + '%"></div></div>' +
        '<span class="mx-attn-row-val">' + it.w + '%</span>' +
      '</div>';
    }).join('');
    var isPronoun = sel === sentence.pronoun;
    var explanation = isPronoun
      ? sentence.focusExplain
      : '「' + tokens[sel] + '」把最高注意力（' + top.w + '%）给了「' + top.token + '」。每个词都会同时看向句中所有词，权重由 Query 与 Key 的点积经 Softmax 归一化得到，整句可并行计算。';
    return '<div class="mx-head"><h3>注意力焦点与权重排行</h3><span class="badge primary">每行合计 100%</span></div>' +
      '<div class="mx-attn-focus">' +
        '<div class="mx-attn-focus-title">当前焦点：<b>「' + esc(tokens[sel]) + '」</b> → 最高连向 <b>「' + esc(top.token) + '」' + top.w + '%</b></div>' +
        '<p>' + esc(explanation) + '</p>' +
      '</div>' +
      '<div class="mx-attn-list">' + listHtml + '</div>' +
      '<div class="mx-attn-note"><strong>自注意力公式：</strong>Attention(Q, K, V) = softmax(QKᵀ / √d_k) · V。Q（查询）、K（键）、V（值）都由输入词向量线性投影得到：Query 与每个 Key 做点积算相关性，除以 √d_k 防止梯度饱和，再经 Softmax 变成总和 100% 的注意力权重，最后对 Value 加权求和。</div>' +
      '<div class="mx-attn-note"><strong>为什么强：</strong>① <strong>并行计算</strong>——所有词同时两两算注意力，不像 RNN 必须按顺序一步步传；② <strong>长距离依赖</strong>——「它」→「小猫」跨越 4 个词仍能拿到 68%，不会被距离衰减；③ <strong>软考 / 研发提示</strong>：多头注意力（Multi-Head）在不同子空间并行捕捉指代、语法、语义关系，位置编码（Positional Encoding）负责补回词序信息。</div>';
  }

  function attnButtonsHtml() {
    return ATTN_SENTENCES.map(function (s, i) {
      var on = cnnState.sentence === i;
      return '<button type="button" class="btn btn-secondary btn-sm' + (on ? ' is-active' : '') + '" data-cnn-sentence="' + i + '">' + esc(s.label) + '</button>';
    }).join('');
  }

  function renderCnnTransformerHtml() {
    var tab = cnnState.subtab === 'attn' ? 'attn' : 'cnn';
    var sent = ATTN_SENTENCES[cnnState.sentence] || ATTN_SENTENCES[0];
    var sel = attnValidSelection(sent, cnnState.selectedToken);
    return STYLE_OPEN + '<div class="mx-lab mx-cnn">' +
      '<div class="mx-tools" style="margin-bottom:12px">' +
        '<button type="button" class="btn btn-secondary btn-sm' + (tab === 'cnn' ? ' is-active' : '') + '" data-cnn-tab="cnn">① CNN 卷积滑窗步进器</button>' +
        '<button type="button" class="btn btn-secondary btn-sm' + (tab === 'attn' ? ' is-active' : '') + '" data-cnn-tab="attn">② Transformer 自注意力连线器</button>' +
      '</div>' +
      '<div id="cnnPanelCnn"' + (tab === 'cnn' ? '' : ' class="mx-hidden"') + '>' + cnnPanelHtml() + '</div>' +
      '<div id="cnnPanelAttn"' + (tab === 'attn' ? '' : ' class="mx-hidden"') + '>' +
        '<div class="mx-grid">' +
          '<div class="card lab-canvas-card mx-card">' +
            '<div class="mx-head"><h3>Transformer 自注意力连线器</h3><span class="badge primary">Self-Attention</span></div>' +
            '<div class="mx-tools" style="margin-bottom:10px" id="cnnSentBtns">' + attnButtonsHtml() + '</div>' +
            '<p class="mx-desc">点击任意词块，SVG 会用不同粗细和透明度的弧线，高亮该词对其他词的<strong>注意力权重百分比</strong>（每行合计 100%）。例如点「它」，连向「小猫」的粗亮弧线高达 68%！</p>' +
            '<div id="cnnAttnSvgBox">' + buildAttnSvg(sent, sel) + '</div>' +
            '<div class="mx-legend">' +
              '<span><i class="mx-legend-line" style="border-top-color:#f97316"></i>橙色粗线 = 最高注意力（Top-1）</span>' +
              '<span><i class="mx-legend-line"></i>蓝色弧线越粗越亮 = 权重越高</span>' +
              '<span>弧线旁数字 = 注意力权重 %</span>' +
            '</div>' +
          '</div>' +
          '<div class="card lab-controls-card mx-card" id="cnnAttnSide">' + buildAttnSideHtml(sent, sel) + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  var cnnCleanupFn = null;

  function bindCnnTransformer(container) {
    if (cnnCleanupFn) { cnnCleanupFn(); cnnCleanupFn = null; }
    var root = container.querySelector('.mx-cnn');
    if (!root) return;
    var autoTimer = null;
    var autoRunning = false;

    function q(sel) { return root.querySelector(sel); }
    function setTxt(sel, txt) { var el = q(sel); if (el) el.textContent = txt; }
    function setHtml(sel, html) { var el = q(sel); if (el) el.innerHTML = html; }

    function syncAutoBtn() {
      var btn = q('#cnnAutoBtn');
      if (btn) btn.textContent = autoRunning ? '⏸ 暂停滑窗' : '▶ 自动滑窗';
    }
    function stopAutoTimerOnly() {
      if (autoTimer != null) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
    }
    function stopAuto() {
      stopAutoTimerOnly();
      autoRunning = false;
      syncAutoBtn();
    }

    function syncCnnConfigButtons() {
      var nodes, i, on;
      nodes = root.querySelectorAll('[data-cnn-pattern]');
      for (i = 0; i < nodes.length; i++) {
        on = nodes[i].getAttribute('data-cnn-pattern') === cnnState.pattern;
        if (nodes[i].classList) nodes[i].classList.toggle('is-active', on);
      }
      nodes = root.querySelectorAll('[data-cnn-stride]');
      for (i = 0; i < nodes.length; i++) {
        on = parseInt(nodes[i].getAttribute('data-cnn-stride'), 10) === cnnState.stride;
        if (nodes[i].classList) nodes[i].classList.toggle('is-active', on);
      }
      nodes = root.querySelectorAll('[data-cnn-padding]');
      for (i = 0; i < nodes.length; i++) {
        on = parseInt(nodes[i].getAttribute('data-cnn-padding'), 10) === cnnState.padding;
        if (nodes[i].classList) nodes[i].classList.toggle('is-active', on);
      }
    }

    function updateCnnUI() {
      var comp = cnnCompute(cnnState);
      var total = comp.positions.length;
      if (cnnState.step < 0 || cnnState.step >= total) cnnState.step = 0;
      var step = cnnState.step;
      var pos = comp.positions[step];
      var P = comp.padding;
      var S = comp.stride;
      var winY = pos.oy * S - P;
      var winX = pos.ox * S - P;
      syncCnnConfigButtons();
      setHtml('#cnnInputGrid', buildCnnInputGridHtml(comp, cnnState));
      setHtml('#cnnOutputGrid', buildCnnOutputGridHtml(comp, cnnState));
      setTxt('#cnnInputLabel', '6×6' + (P ? '（P=1 → 8×8 含补 0 环）' : ''));
      setTxt('#cnnOutputLabel', comp.n + '×' + comp.n + ' · S=' + S + ', P=' + P);
      setTxt('#cnnStepBadge', '位置 ' + (step + 1) + ' / ' + total);
      setHtml('#cnnStepInfo', '位置 <strong>' + (step + 1) + ' / ' + total + '</strong>：3×3 感受野窗口左上角 (' + winY + ', ' + winX + ') → 输出特征图 [' + pos.oy + '][' + pos.ox + '] = <strong>' + pos.val + '</strong>');
      setHtml('#cnnDimFormula', '输出尺寸 = floor((W − K + 2P) / S) + 1 = floor((6 − 3 + 2×' + P + ') / ' + S + ') + 1 = <strong>' + comp.n + '</strong> → 特征图 <strong>' + comp.n + ' × ' + comp.n + '</strong>');
      setHtml('#cnnMacBox', buildCnnMacHtml(pos, comp));
      syncAutoBtn();
    }

    function updateAttnUI() {
      var sent = ATTN_SENTENCES[cnnState.sentence] || ATTN_SENTENCES[0];
      if (cnnState.sentence < 0 || cnnState.sentence >= ATTN_SENTENCES.length) cnnState.sentence = 0;
      var sel = attnValidSelection(sent, cnnState.selectedToken);
      cnnState.selectedToken = sel;
      var btns = root.querySelectorAll('[data-cnn-sentence]');
      for (var i = 0; i < btns.length; i++) {
        var on = parseInt(btns[i].getAttribute('data-cnn-sentence'), 10) === cnnState.sentence;
        if (btns[i].classList) btns[i].classList.toggle('is-active', on);
      }
      setHtml('#cnnAttnSvgBox', buildAttnSvg(sent, sel));
      setHtml('#cnnAttnSide', buildAttnSideHtml(sent, sel));
    }

    function applyCnnTabUI() {
      var tab = cnnState.subtab === 'attn' ? 'attn' : 'cnn';
      var btns = root.querySelectorAll('[data-cnn-tab]');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-cnn-tab') === tab;
        if (btns[i].classList) btns[i].classList.toggle('is-active', on);
      }
      var pC = q('#cnnPanelCnn');
      var pA = q('#cnnPanelAttn');
      if (pC && pC.classList) pC.classList.toggle('mx-hidden', tab !== 'cnn');
      if (pA && pA.classList) pA.classList.toggle('mx-hidden', tab !== 'attn');
    }

    function startAuto() {
      stopAutoTimerOnly();
      var comp = cnnCompute(cnnState);
      var total = comp.positions.length;
      if (cnnState.step >= total - 1) {
        cnnState.step = 0;
        updateCnnUI();
      }
      autoRunning = true;
      syncAutoBtn();
      autoTimer = setInterval(function () {
        var c = cnnCompute(cnnState);
        var t = c.positions.length;
        if (cnnState.step < t - 1) {
          cnnState.step++;
          updateCnnUI();
          if (cnnState.step >= t - 1) stopAuto();
        } else {
          stopAuto();
        }
      }, 650);
    }

    function onClick(evt) {
      var t = evt.target;
      var tabNode = findClosest(t, 'data-cnn-tab', root);
      if (tabNode) {
        var tab = tabNode.getAttribute('data-cnn-tab');
        if (tab === 'cnn' || tab === 'attn') {
          if (tab !== 'cnn') stopAuto();
          cnnState.subtab = tab;
          applyCnnTabUI();
        }
        return;
      }
      var patNode = findClosest(t, 'data-cnn-pattern', root);
      if (patNode) {
        var pat = patNode.getAttribute('data-cnn-pattern');
        if (CNN_PATTERNS[pat]) {
          stopAuto();
          cnnState.pattern = pat;
          cnnState.step = 0;
          updateCnnUI();
        }
        return;
      }
      var strideNode = findClosest(t, 'data-cnn-stride', root);
      if (strideNode) {
        var sVal = parseInt(strideNode.getAttribute('data-cnn-stride'), 10);
        if (sVal === 1 || sVal === 2) {
          stopAuto();
          cnnState.stride = sVal;
          cnnState.step = 0;
          updateCnnUI();
        }
        return;
      }
      var padNode = findClosest(t, 'data-cnn-padding', root);
      if (padNode) {
        var pVal = parseInt(padNode.getAttribute('data-cnn-padding'), 10);
        if (pVal === 0 || pVal === 1) {
          stopAuto();
          cnnState.padding = pVal;
          cnnState.step = 0;
          updateCnnUI();
        }
        return;
      }
      var actNode = findClosest(t, 'data-cnn-action', root);
      if (actNode) {
        var action = actNode.getAttribute('data-cnn-action');
        if (action === 'next') {
          stopAuto();
          var comp = cnnCompute(cnnState);
          cnnState.step = (cnnState.step + 1) % comp.positions.length;
          updateCnnUI();
        } else if (action === 'auto') {
          if (autoRunning) stopAuto();
          else startAuto();
        } else if (action === 'reset') {
          stopAuto();
          cnnState.step = 0;
          updateCnnUI();
        }
        return;
      }
      var sentNode = findClosest(t, 'data-cnn-sentence', root);
      if (sentNode) {
        var sIdx = parseInt(sentNode.getAttribute('data-cnn-sentence'), 10);
        if (!isNaN(sIdx) && sIdx >= 0 && sIdx < ATTN_SENTENCES.length) {
          cnnState.sentence = sIdx;
          cnnState.selectedToken = ATTN_SENTENCES[sIdx].pronoun;
          updateAttnUI();
        }
        return;
      }
      var tokNode = findClosest(t, 'data-token-index', root);
      if (tokNode) {
        var tIdx = parseInt(tokNode.getAttribute('data-token-index'), 10);
        var sent = ATTN_SENTENCES[cnnState.sentence] || ATTN_SENTENCES[0];
        if (!isNaN(tIdx) && tIdx >= 0 && tIdx < sent.tokens.length) {
          cnnState.selectedToken = tIdx;
          updateAttnUI();
        }
      }
    }

    function onKeyDown(evt) {
      var key = evt && evt.key;
      if (key !== 'Enter' && key !== ' ' && key !== 'Spacebar') return;
      var tokNode = findClosest(evt.target, 'data-token-index', root);
      if (!tokNode) return;
      if (typeof evt.preventDefault === 'function') evt.preventDefault();
      var tIdx = parseInt(tokNode.getAttribute('data-token-index'), 10);
      var sent = ATTN_SENTENCES[cnnState.sentence] || ATTN_SENTENCES[0];
      if (!isNaN(tIdx) && tIdx >= 0 && tIdx < sent.tokens.length) {
        cnnState.selectedToken = tIdx;
        updateAttnUI();
      }
    }

    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeyDown);

    applyCnnTabUI();
    updateCnnUI();
    updateAttnUI();

    cnnCleanupFn = function () {
      stopAuto();
      try {
        root.removeEventListener('click', onClick);
        root.removeEventListener('keydown', onKeyDown);
      } catch (e) { /* ignore */ }
    };
  }

  var cnnTransformerLab = {
    id: 'cnn-transformer',
    moduleId: 'm2',
    moduleLabel: '模块二 · 深度学习',
    title: 'CNN 卷积滑窗 & Transformer 自注意力',
    subtitle: '单步/自动滑窗看 3×3 卷积核填出特征图，点击词块用弧线看清自注意力权重',
    renderHtml: renderCnnTransformerHtml,
    bind: bindCnnTransformer,
    cleanup: function () {
      if (cnnCleanupFn) { cnnCleanupFn(); cnnCleanupFn = null; }
    }
  };

  AI_PREP.extraLabsA = [
    lawSandboxLab,
    svmKernelLab,
    nnActivationLab,
    treeEnsembleLab,
    cnnTransformerLab
  ];
})(window);
