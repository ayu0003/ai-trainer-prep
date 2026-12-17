/*
 * 统一题库与图谱聚合层（V2 满配版）
 * 1) 合并 5 大模块扩容题库：m1 35 + m2 65 + m3 85 + m4 55 + m5 60 = 300 题
 * 2) 建立「题目 → 关联考点图文」反查索引 AI_PREP.registry.getVisualForQuestion(q)
 * 3) 100 题全真综合模考组卷（权重 10 + 20 + 30 + 20 + 20），支持 preferUnanswered
 * 依赖：data/module*-data.js、data/module3-extra.js、data/quiz-expansion-*.js、
 *       data/visuals-m123.js、data/visuals-m45.js 先加载
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};

  /* ---------- 合并模块三：module3Quiz(15) + module3ExtraQuestions(15) + m3Extra2Questions(55) = 85 题 ---------- */
  var m3Quiz = AI_PREP.module3Quiz = AI_PREP.module3Quiz || { questions: [], meta: {} };
  if (!Array.isArray(m3Quiz.questions)) m3Quiz.questions = [];
  var m3ExtraSources = [
    Array.isArray(AI_PREP.module3ExtraQuestions) ? AI_PREP.module3ExtraQuestions : [],
    Array.isArray(AI_PREP.m3Extra2Questions) ? AI_PREP.m3Extra2Questions : []
  ];
  (function mergeM3Extras() {
    var existing = {};
    var k;
    for (k = 0; k < m3Quiz.questions.length; k++) {
      if (m3Quiz.questions[k] && m3Quiz.questions[k].id) existing[m3Quiz.questions[k].id] = true;
    }
    for (var s = 0; s < m3ExtraSources.length; s++) {
      var list = m3ExtraSources[s];
      for (k = 0; k < list.length; k++) {
        var q = list[k];
        if (q && q.id && !existing[q.id]) {
          m3Quiz.questions.push(q);
          existing[q.id] = true;
        }
      }
    }
  })();

  /* ---------- 5 大模块注册表（含扩容题库来源） ---------- */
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
      extras: [AI_PREP.m1ExtraQuestions],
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
      extras: [AI_PREP.m2ExtraQuestions],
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
      extras: [],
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
      extras: [AI_PREP.m4ExtraQuestions],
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
      extras: [AI_PREP.m5ExtraQuestions],
      map: AI_PREP.module5Map
    }
  ];

  function emptyTypeCounts() {
    return { single: 0, multi: 0, judge: 0, calc: 0 };
  }

  function mergeExtraIntoQuiz(quiz, extras) {
    if (!quiz) return;
    if (!Array.isArray(quiz.questions)) quiz.questions = [];
    var existing = {};
    var i, j;
    for (i = 0; i < quiz.questions.length; i++) {
      if (quiz.questions[i] && quiz.questions[i].id) existing[quiz.questions[i].id] = true;
    }
    var lists = Array.isArray(extras) ? extras : [];
    for (j = 0; j < lists.length; j++) {
      var list = Array.isArray(lists[j]) ? lists[j] : [];
      for (i = 0; i < list.length; i++) {
        var q = list[i];
        if (q && q.id && !existing[q.id]) {
          quiz.questions.push(q);
          existing[q.id] = true;
        }
      }
    }
  }

  var banks = [];
  var allQuestions = [];
  var questionById = {};

  for (var b = 0; b < BANK_DEFS.length; b++) {
    var def = BANK_DEFS[b];
    var quiz = def.quiz || { questions: [], meta: {} };
    if (!Array.isArray(quiz.questions)) quiz.questions = [];
    mergeExtraIntoQuiz(quiz, def.extras);

    /* 同步 meta.total 与 meta.counts */
    var typeCounts = emptyTypeCounts();
    for (var t = 0; t < quiz.questions.length; t++) {
      var qt = quiz.questions[t].type;
      if (typeof typeCounts[qt] === 'number') typeCounts[qt] += 1;
    }
    quiz.meta = quiz.meta || {};
    quiz.meta.total = quiz.questions.length;
    quiz.meta.counts = typeCounts;
    quiz.meta.passScore = Number(quiz.meta.passScore) || 60;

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
      questions: quiz.questions
    };
    banks.push(bank);
    for (var k = 0; k < quiz.questions.length; k++) {
      var q = quiz.questions[k];
      q.moduleId = def.id;
      q.moduleShortTitle = def.shortTitle;
      q.moduleTitle = def.title;
      q.moduleWeight = def.weightValue;
      allQuestions.push(q);
      questionById[q.id] = q;
    }
  }

  /* =====================================================================
   * 题目 → 关联图谱节点图文 反查索引
   * ===================================================================== */

  var nodeVisuals = AI_PREP.nodeVisuals || {};

  /* 每个考点的人工精炼关键词（用于扩容题智能匹配最贴切考点） */
  var NODE_KEYWORDS = {
    /* ---------- 模块一 ---------- */
    'map-m1-role': ['职业定义', '核心职责', '职业技能等级', '工作内容', '人工智能训练师', '职业编码', '等级设置', '主要工作'],
    'map-m1-ethics': ['职业道德', '诚实守信', '客观公正', '职业操守', '保密义务', '团队协作', '职业规范', '职业守则'],
    'map-m1-redline': ['合规红线', '红线', '日常数据', '模型工作', '数据合规', '最小必要', '合规底线', '底线'],
    'map-m1-report': ['风险发现', '上报', '持续修复', '应急处置', '补救通知', '风险处置', '投诉举报', '风险报告', '隐患'],
    'map-m1-csl': ['网络安全法', '实名制', '漏洞修复', '等级保护', '网络运行安全', '网络安全'],
    'map-m1-dsl': ['数据安全法', '分类分级', '重要数据', '核心数据', '风险评估', '数据交易', '数据中介', '数据出口'],
    'map-m1-pipl': ['个人信息保护法', '敏感个人信息', '单独同意', '撤回同意', '自动化决策', '跨境', '影响评估', 'PIA', '个人权利', '未成年人', '大数据杀熟', '最短必要', '最小必要', '知情同意', '个人信息'],
    'map-m1-public': ['已公开', '公开个人信息', '合理处理', '合法公开'],
    'map-m1-three-laws': ['三驾马车', '三法', '法律体系', '法律对比', '三驾', '协同'],
    'map-m1-genai': ['生成式', '暂行办法', '深度合成', '深度伪造', 'Deepfake', '算法推荐', '训练数据', '标注要求', '知识产权', '开源许可证', '版权', '算法备案'],
    'map-m1-bias': ['算法偏见', '公平性', '偏见', '歧视', '公平', '伦理审查', '伦理'],
    'map-m1-xai': ['可解释性', '可解释', '人类监督', '可控性', '透明度', '伦理治理', '问责', '可追溯'],

    /* ---------- 模块二 ---------- */
    'map-m2-schools': ['三大学派', '符号主义', '连接主义', '行为主义', '图灵测试', '专家系统', '发展史', '黄金时代', '知识推理', '学派'],
    'map-m2-stages': ['三阶段', 'ANI', 'AGI', 'ASI', '通用人工智能', '强人工智能', '弱人工智能', '发展阶段', '超人工智能'],
    'map-m2-paradigm': ['学习范式', '监督学习', '半监督', '强化学习', '机器学习范式', 'MDP', '马尔可夫', '探索利用', '智能体', '有监督', '无监督学习'],
    'map-m2-unsup': ['无监督', 'K-Means', 'KMeans', '聚类', 'PCA', '主成分', '降维', 'Apriori', '关联规则', 'DBSCAN', '支持度', '置信度', '轮廓系数', '密度聚类', 'K 值'],
    'map-m2-reg': ['线性回归', '逻辑回归', 'Sigmoid', 'Softmax', '最小二乘', '多重共线性', '回归模型', '回归方程'],
    'map-m2-svm-core': ['SVM', '支持向量', '最大间隔', '软间隔', '松弛变量', '感知机', '异或', '间隔'],
    'map-m2-svm-kernel': ['核函数', 'RBF', '惩罚系数', '核技巧', '高斯核', '多项式核', 'SVM', '支持向量机'],
    'map-m2-classic': ['决策树', '朴素贝叶斯', 'KNN', '拉普拉斯', '信息熵', '基尼', '剪枝', '惰性学习', '距离度量', 'K 值', 'K值', '分类算法', '近邻'],
    'map-m2-ensemble': ['集成学习', 'Bagging', 'Boosting', '随机森林', 'XGBoost', 'AdaBoost', '梯度提升', '弱学习器'],
    'map-m2-nn': ['神经网络', '激活函数', 'ReLU', '梯度消失', '反向传播', 'Dropout', 'BatchNorm', '前向传播', '非线性', '参数', '超参数', '学习率', '梯度下降', '正则化', 'L1', 'L2', '残差', 'ResNet', '感知机', '深层网络', '权值', '权重衰减', 'BGD', 'SGD', 'Mini-batch', '归一化层'],
    'map-m2-cnn': ['CNN', '卷积', '卷积核', '特征图', '池化', '感受野', '步长', '填充', 'padding', 'stride', '特征提取'],
    'map-m2-seq': ['RNN', 'LSTM', '循环神经网络', '序列模型', '注意力', 'Attention', 'Seq2Seq', '词向量', 'Word2Vec', 'Embedding', 'Transformer', '上下文'],
    'map-m2-llm': ['大模型', '预训练', 'SFT', 'Prompt', '提示工程', 'RAG', '微调', '对齐', 'RLHF', 'Temperature', 'Token', '上下文窗口', '提示词注入', '幻觉', '大语言模型', 'LLM', '指令微调', '解码器', '编码器', '生成式大模型'],
    'map-m2-format': ['数据格式', 'CSV', 'JSON', 'JSONL', 'XML', '文件格式', '数据仓库', '数据湖'],
    'map-m2-storage': ['数据库', '存储引擎', '关系型', 'NoSQL', '向量数据库', 'ANN', '索引', '数据仓库', '数据湖', 'MongoDB', 'Redis'],

    /* ---------- 模块三 ---------- */
    'map-collect-source': ['采集渠道', '数据采集', 'robots.txt', 'API', '分页', '断点续传', '日志埋点', '传感器', '众包', '版权归属', '防刷单', '爬虫', '采集边界', '采样频率', '时钟同步', '限流', '429'],
    'map-collect-deid': ['去标识化', '匿名化', '差分隐私', 'K-匿名', '假名化', '隐私保护', '再识别'],
    'map-collect-masking': ['数据脱敏', '脱敏', '静态脱敏', '动态脱敏', '敏感字段', '掩码', '最小权限', '遮蔽'],
    'map-clean-missing': ['缺失值', '缺失比例', '均值填充', '中位数', 'MCAR', 'MAR', 'MNAR', '高缺失', '时间序列缺失', '插值', '空值'],
    'map-clean-outlier': ['异常值', '3σ', 'IQR', '四分位', '缩尾', 'Winsorization', '离群', 'RobustScaler', '异常检测'],
    'map-clean-scale': ['特征缩放', 'Min-Max', 'Z-Score', '归一化', '标准化', '量纲', 'RobustScaler', '分箱'],
    'map-clean-encode': ['类别特征', 'One-Hot', '独热', '高基数', 'Ordinal', '有序类别', '标签编码', '编码', 'TF-IDF', '文本特征', '特征选择', 'Filter', 'Wrapper', 'Embedded', '特征衍生', '共线性', 'VIF', '特征工程', '分箱', 'log(1+x)', '特征表示'],
    'map-clean-smote': ['不均衡', 'SMOTE', '类别不均衡', '欠采样', '过采样', '合成', '样本不均衡', '采样'],
    'map-label-box': ['拉框', '2D', '标注框', '边界框', '矩形框', '框选', '拉框标注', '标注规范', '标注质量'],
    'map-label-seg': ['语义分割', '实例分割', '全景分割', '分割', '多边形', '像素级', '图像标注类型', '图像标注', '分类标注', '多标签', '单标签', '检测框'],
    'map-label-nlp': ['NLP', 'NER', 'BIO', 'BMES', '命名实体', '序列标注', '情感分析', '关系抽取', '摘要', '问答对', '任务型对话', '文本标注', 'RLHF', '偏好排序', 'SFT', '文本实体', '标注类型'],
    'map-label-asr': ['语音', 'ASR', '转写', '说话人分离', 'Diarization', '语音情感', '副语言', '音频标注', '语音数据', '录音'],
    'map-qa-loop': ['标注流程', '5 步闭环', '质检闭环', '试标', '角色分工', '抽检策略', '预标注', '锚定偏差', '打回重标', '批次', '众包质检', '黄金题', '蜜罐', '标注规范', '标注团队', '质检', '返工'],
    'map-qa-kappa': ['Kappa', 'Cohen', '一致性', 'Fleiss', '试标一致', '标注员一致', '评估者一致'],
    'map-qa-metrics': ['漏标率', '精确率', '召回率', '抽检合格率', '质检指标', '返工判定', '标注合格率', '漏标', '多标'],
    'map-qa-iou': ['IoU', '交并比', '命中判定', '检测框', '重叠面积', '交集', '并集', '包围框'],

    /* ---------- 模块四 ---------- */
    'map-m4-requirement': ['需求分析', '首要原则', '规则引擎', '业务需求', '规则优先', '真痛点', '规则 vs 模型', '需求变更', '干系人', '规则模型', '业务问题'],
    'map-m4-task-mapping': ['业务目标', '技术任务', '任务建模', '建模选型', 'OCR', '业务问题建模', '任务类型', '映射'],
    'map-m4-feasibility': ['可行性', '可行性评估', 'ROI', '算力', '延迟', 'SLA', 'MVP', '原型', '冷启动', '成本', '投入产出'],
    'map-m4-faq-task': ['FAQ', '检索式', '任务型', '多轮对话', '常见问题', '闲聊', '路由优先级', '知识库', '标准答案'],
    'map-m4-intent-slot': ['意图', '槽位', '追问', 'NLU', 'DM', 'NLG', '对话管理', 'DST', 'Policy', '槽位校验', '容错重问', '多意图', '同义词', '相似问', '主动引导', '话术', '快捷按钮', '专有名词', '词典'],
    'map-m4-context': ['上下文', '指代消解', '多轮', '上下文继承', '共指', '省略'],
    'map-m4-confidence': ['置信度', '阈值', '拒识', '兜底', '低置信度', '置信度阈值', '模糊提问'],
    'map-m4-handoff': ['转人工', 'Handoff', '人工客服', '长尾', '规则兜底', '人工兜底', '情绪'],
    'map-m4-kg-triple': ['三元组', '知识图谱', '多跳', '推理', 'Schema', '模式层', '数据层', '自顶向下', '自底向上', '图谱构建', '增量更新', '过期事实', '实体关系', '图谱'],
    'map-m4-disambiguation': ['实体消歧', '共指消解', '实体链接', 'Entity Linking', '实体对齐'],
    'map-m4-kg-build': ['知识图谱构建', '构建步骤', '知识图谱', 'Schema', '模式层', '本体', '增量更新', '过期事实'],
    'map-m4-faq-ops': ['FAQ 知识库', '知识库运营', '相似问', '标准答案', '知识库', '同义词库', '护栏', 'Guardrails', 'RAG', '大模型客服', '标准问答对'],
    'map-m4-attribution': ['Bad Case', '归因', '定位', '根因', '错因', '归因矩阵', '归因优先级', '问题定位'],
    'map-m4-intent-rootcause': ['意图误识别', '意图', '根因', '词典缺失', '意图边界', '意图识别'],
    'map-m4-pdca': ['PDCA', '优化闭环', 'Bad Case 闭环', '热修复', '根因修复', '问题分级', 'P0', 'P1', 'P2', '采集渠道', '长尾问题', '优化闭环', 'Bad Case'],
    'map-m4-regression': ['回归集', '回归验证', '黄金回归集', '防回归', '回归评测', '持续监测', '版本对比', '评测', '上线后'],
    'map-m4-catastrophic': ['灾难性遗忘', '遗忘', '微调', '错误微调', '混合训练', '灾难性'],
    'map-m4-business-metrics': ['业务指标', '北极星', '转化率', 'AUC', '业务转化', '指标口径', '核心业务指标', 'SLA', '成本', '业务价值', '离线指标'],

    /* ---------- 模块五 ---------- */
    'map-m5-split-roles': ['训练集', '验证集', '测试集', '训练/验证/测试', '留出法', 'Hold-out', 'Bootstrap', '自助法', 'OOB', '留一法', 'LOO', '数据集划分', '袋外'],
    'map-m5-stratified-time': ['分层抽样', '时间顺序', 'stratify', '时间序列切分', '未来泄露', 'TimeSeriesSplit', '滚动窗口', '时间切分', '时序切分', '时间穿越'],
    'map-m5-leakage': ['数据泄露', 'Data Leakage', '泄露', '防泄露', '目标编码', '训练-服务偏斜', 'Training-Serving Skew', '偏斜', '先切分', '测试集信息'],
    'map-m5-kfold': ['K 折', 'K折', '交叉验证', 'KFold', 'StratifiedKFold', 'GroupKFold', '5 折', '5折', '留一', '折数', '分组切分'],
    'map-m5-over-under': ['过拟合', '欠拟合', '学习曲线', '偏差方差', '偏差', '方差', '诊断', '泛化'],
    'map-m5-anti-overfit': ['缓解过拟合', '正则化', '早停', 'Early Stopping', 'Dropout', '数据增强', '剪枝', '超参数', '网格搜索', '随机搜索', '贝叶斯优化', '调优', '抗过拟合'],
    'map-m5-accuracy-paradox': ['准确率悖论', '准确率', 'Accuracy', '样本不均衡', '不平衡评估', '类别不平衡'],
    'map-m5-precision-recall': ['精确率', '召回率', 'Precision', 'Recall', 'PR 曲线', 'PR-AUC', 'F1', '阈值移动', '跷跷板', '业务选型', '查准', '查全'],
    'map-m5-confusion-calc': ['混淆矩阵', 'TP', 'FP', 'TN', 'FN', 'F1', 'Macro-F1', 'Micro-F1', 'Weighted-F1', '多分类', 'LogLoss'],
    'map-m5-roc-auc': ['ROC', 'AUC', 'TPR', 'FPR', '曲线下面积', '阈值调参', 'ROC 曲线'],
    'map-m5-regression-metrics': ['回归指标', 'MAE', 'MSE', 'RMSE', 'R²', 'R2', '决定系数', 'MAPE', 'Adjusted R²', '残差', '回归误差'],
    'map-m5-nlp-metrics': ['BLEU', 'ROUGE', 'PPL', '困惑度', '语言模型评估', 'LLM-as-a-Judge', '人工盲评', '对数损失', '校准', 'Calibration', '排序指标', 'Top-K', 'MRR', 'NDCG', '检索指标', '轮廓系数', 'Silhouette', '聚类评估', '大模型评估'],
    'map-m5-drift': ['数据漂移', '概念漂移', '漂移', 'PSI', '分布变化', '协变量', '标签漂移', 'Label Shift', '群体稳定性', '漂移监控', '分布偏移'],
    'map-m5-rollout': ['影子模式', '灰度', 'A/B', 'AB 测试', 'AB测试', '上线', '分流', '灰度发布', '辛普森悖论', '实验组', '对照组', '发布治理'],
    'map-m5-monitoring': ['在线监控', '重训练', '监控', '告警', '降级', '超时', '反馈', '指标监控', '数据质量监控', '持续监测', '规则引擎兜底', '降级兜底']
  };

  var nodeCatalog = [];           /* 全部 76 个节点 */
  var nodeById = {};              /* nodeId -> nodeEntry */
  var quizIdToNode = {};          /* quizId -> nodeEntry（图谱 quizIds 精确匹配） */
  var questionVisualCache = {};   /* questionId -> result */

  function normalizeText(text) {
    return String(text == null ? '' : text).toLowerCase();
  }

  function buildNodeCatalog() {
    for (var i = 0; i < banks.length; i++) {
      var bank = banks[i];
      var map = bank.map || {};
      var branches = map.branches || [];
      for (var bi = 0; bi < branches.length; bi++) {
        var branch = branches[bi];
        var nodes = branch.nodes || [];
        for (var ni = 0; ni < nodes.length; ni++) {
          var node = nodes[ni];
          if (!node || !node.id) continue;
          var visual = nodeVisuals[node.id] || null;
          var entry = {
            moduleId: bank.id,
            moduleShortTitle: bank.shortTitle,
            moduleTitle: bank.title,
            branchId: branch.id,
            branchTitle: branch.title,
            branchBadge: branch.badge,
            branchColor: branch.color,
            nodeId: node.id,
            nodeTitle: node.title,
            node: node,
            visual: visual,
            caption: visual ? (visual.caption || '') : '',
            svg: visual ? (visual.svg || '') : ''
          };
          nodeCatalog.push(entry);
          if (!nodeById[node.id]) nodeById[node.id] = entry;
          var qids = node.quizIds || [];
          for (var qi = 0; qi < qids.length; qi++) {
            if (!quizIdToNode[qids[qi]]) quizIdToNode[qids[qi]] = entry;
          }
        }
      }
    }
  }

  function extraKeywordsOf(entry) {
    var base = NODE_KEYWORDS[entry.nodeId] ? NODE_KEYWORDS[entry.nodeId].slice() : [];
    var node = entry.node || {};
    var auto = [node.title || ''];
    var points = node.points || [];
    for (var i = 0; i < points.length; i++) auto.push(points[i] || '');
    var joined = normalizeText(auto.join(' ') + ' ' + entry.caption);
    return { explicit: base, autoText: joined };
  }

  /* 预处理每个节点的匹配资料 */
  function prepareNodeMatchers() {
    for (var i = 0; i < nodeCatalog.length; i++) {
      var entry = nodeCatalog[i];
      var kw = extraKeywordsOf(entry);
      entry._keywords = [];
      var seen = {};
      for (var j = 0; j < kw.explicit.length; j++) {
        var k = normalizeText(kw.explicit[j]).trim();
        if (k && k.length >= 2 && !seen[k]) {
          seen[k] = true;
          entry._keywords.push(k);
        }
      }
      entry._autoText = kw.autoText;
    }
  }

  function scoreNodeForQuestion(entry, q) {
    var tag = normalizeText(q.tag);
    var stem = normalizeText(q.stem);
    var score = 0;
    var kws = entry._keywords || [];
    for (var i = 0; i < kws.length; i++) {
      var kw = kws[i];
      if (!kw) continue;
      var lenBonus = Math.min(6, kw.length);
      if (tag && tag.indexOf(kw) !== -1) score += 9 + lenBonus;
      else if (stem && stem.indexOf(kw) !== -1) score += 2.5 + Math.min(4, kw.length) * 0.6;
    }
    return score;
  }

  function bigramScore(a, b) {
    if (!a || !b) return 0;
    var s1 = String(a).replace(/\s+/g, '');
    var s2 = String(b).replace(/\s+/g, '');
    if (s1.length < 2 || s2.length < 2) return 0;
    var grams = {};
    var i, g;
    for (i = 0; i < s1.length - 1; i++) {
      g = s1.slice(i, i + 2);
      grams[g] = (grams[g] || 0) + 1;
    }
    var hit = 0;
    for (i = 0; i < s2.length - 1; i++) {
      g = s2.slice(i, i + 2);
      if (grams[g]) {
        hit += 1;
        grams[g] -= 1;
      }
    }
    return hit / Math.max(1, s2.length - 1);
  }

  function findBestNodeByKeywords(q) {
    var moduleId = q.moduleId;
    var best = null;
    var bestScore = 0;
    var fallback = null;
    for (var i = 0; i < nodeCatalog.length; i++) {
      var entry = nodeCatalog[i];
      if (moduleId && entry.moduleId !== moduleId) continue;
      if (!fallback) fallback = entry;
      var sc = scoreNodeForQuestion(entry, q);
      if (sc > bestScore) {
        bestScore = sc;
        best = entry;
      }
    }
    if (best && bestScore > 0) return { entry: best, matchedBy: 'keywords' };

    /* 关键词零命中：退化为字符二元组相似度 */
    var qText = normalizeText((q.tag || '') + ' ' + (q.stem || ''));
    var bestSim = 0;
    var simBest = null;
    for (var j = 0; j < nodeCatalog.length; j++) {
      var e = nodeCatalog[j];
      if (moduleId && e.moduleId !== moduleId) continue;
      var sim = bigramScore(qText, e._autoText);
      if (sim > bestSim) {
        bestSim = sim;
        simBest = e;
      }
    }
    if (simBest && bestSim > 0) return { entry: simBest, matchedBy: 'similarity' };
    return { entry: fallback, matchedBy: 'fallback' };
  }

  function makeVisualResult(entry, matchedBy) {
    if (!entry) return null;
    return {
      moduleId: entry.moduleId,
      moduleShortTitle: entry.moduleShortTitle,
      branchId: entry.branchId,
      branchTitle: entry.branchTitle,
      branchBadge: entry.branchBadge,
      branchColor: entry.branchColor,
      nodeId: entry.nodeId,
      nodeTitle: entry.nodeTitle,
      node: entry.node,
      visual: entry.visual,
      caption: entry.caption,
      svg: entry.svg,
      matchedBy: matchedBy
    };
  }

  function getVisualForQuestion(q) {
    if (!q) return null;
    var question = typeof q === 'string' ? questionById[q] : q;
    if (!question || !question.id) return null;
    if (questionVisualCache[question.id] !== undefined) return questionVisualCache[question.id];

    var entry = quizIdToNode[question.id] || null;
    var matchedBy = 'quizIds';
    if (!entry) {
      var res = findBestNodeByKeywords(question);
      entry = res ? res.entry : null;
      matchedBy = res ? res.matchedBy : 'none';
    }
    var out = makeVisualResult(entry, matchedBy);
    questionVisualCache[question.id] = out;
    return out;
  }

  function getVisualByNodeId(nodeId) {
    var entry = nodeById[nodeId];
    if (!entry) return null;
    return makeVisualResult(entry, 'nodeId');
  }

  function getNodeEntry(nodeId) {
    return nodeById[nodeId] || null;
  }

  buildNodeCatalog();
  prepareNodeMatchers();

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

  function getAnsweredIdSet() {
    var set = {};
    try {
      var st = AI_PREP.storage && typeof AI_PREP.storage.getState === 'function'
        ? AI_PREP.storage.getState()
        : null;
      if (st && st.answers && typeof st.answers === 'object') {
        Object.keys(st.answers).forEach(function (qid) {
          var a = st.answers[qid];
          if (a && Number(a.attempts) > 0) set[qid] = true;
        });
      }
    } catch (e) { /* ignore */ }
    return set;
  }

  /* ---------- 100 题全真综合模考组卷：10 + 20 + 30 + 20 + 20 ----------
   * options:
   *   random: 自定义随机函数
   *   seed: 可复现种子
   *   preferUnanswered: true 时优先从未刷过的题里抽（不足再回退到已刷题）
   */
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

    var preferUnanswered = !!opts.preferUnanswered;
    var answeredSet = preferUnanswered ? getAnsweredIdSet() : null;
    var excludeSet = {};
    if (Array.isArray(opts.excludeIds)) {
      for (var e = 0; e < opts.excludeIds.length; e++) excludeSet[opts.excludeIds[e]] = true;
    }

    var questions = [];
    var breakdown = [];
    var unseenTotal = 0;
    for (var i = 0; i < banks.length; i++) {
      var bank = banks[i];
      var need = bank.mockCount;
      var pool = bank.questions.slice();
      var picked;

      if (preferUnanswered || Object.keys(excludeSet).length) {
        var unseen = [];
        var seen = [];
        for (var s = 0; s < pool.length; s++) {
          var item = pool[s];
          if (excludeSet[item.id]) continue;
          if (preferUnanswered && answeredSet[item.id]) seen.push(item);
          else unseen.push(item);
        }
        shuffleInPlace(unseen, rand);
        shuffleInPlace(seen, rand);
        if (preferUnanswered) pool = unseen.concat(seen);
        else pool = unseen;
      } else {
        shuffleInPlace(pool, rand);
      }

      picked = pool.slice(0, Math.min(need, pool.length));
      if (preferUnanswered) {
        for (var u = 0; u < picked.length; u++) {
          if (!answeredSet[picked[u].id]) unseenTotal += 1;
        }
      }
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
      preferUnanswered: preferUnanswered,
      unseenCount: unseenTotal,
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

  function getBankCounts() {
    var out = {};
    for (var i = 0; i < banks.length; i++) out[banks[i].id] = banks[i].questions.length;
    return out;
  }

  AI_PREP.banks = banks;
  AI_PREP.allQuestions = allQuestions;
  AI_PREP.questionById = questionById;
  AI_PREP.buildMockPaper = buildMockPaper;
  AI_PREP.buildComprehensiveMockPaper = buildMockPaper;
  AI_PREP.registry = {
    banks: banks,
    allQuestions: allQuestions,
    questionById: questionById,
    nodeVisuals: nodeVisuals,
    nodeCatalog: nodeCatalog,
    buildMockPaper: buildMockPaper,
    buildComprehensiveMockPaper: buildMockPaper,
    getBank: getBank,
    getQuestion: getQuestion,
    getModuleQuestions: getModuleQuestions,
    getBankMap: getBankMap,
    getVisualForQuestion: getVisualForQuestion,
    getVisualByNodeId: getVisualByNodeId,
    getNodeEntry: getNodeEntry,
    getBankCounts: getBankCounts,
    shuffle: shuffleInPlace,
    mulberry32: mulberry32,
    _meta: {
      bankCounts: getBankCounts(),
      mockCounts: { m1: 10, m2: 20, m3: 30, m4: 20, m5: 20 },
      nodeCount: nodeCatalog.length,
      visualCount: Object.keys(nodeVisuals).length,
      keywordMapSize: Object.keys(NODE_KEYWORDS).length
    }
  };
})(window);
