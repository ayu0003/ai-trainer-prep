/*
 * 人工智能训练师（三级/高级工）备考概况数据（V2 满配版）
 * 全量内置：300 题理论大库、76 个图文并茂知识图谱考点、15 个交互实验室、
 * 30 题上机实操代码填空默写 + 6 张高清实操图解；对「软考软件设计师转 AI 零基础冲刺」友好。
 */
(function (global) {
  'use strict';

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};

  AI_PREP.profile = {
    exam: {
      name: '人工智能训练师（三级/高级工）',
      shortName: 'AI 训练师三级',
      code: '4-04-05-05',
      level: '三级 / 高级工',
      authority: '人力资源和社会保障部',
      officialSite: 'zscx.osta.org.cn',
      officialUrl: 'https://zscx.osta.org.cn/',
      defaultExamDate: '2027-01-15',
      examWindow: '2027 年 1 月中旬（具体日期以准考证 / 认定机构通知为准）',
      theory: {
        title: '理论机考',
        format: '单选 / 多选 / 判断 / 计算',
        pass: '60 / 100',
        note: '多选题按人社部规则：少选、多选、错选均不得分'
      },
      practical: {
        title: '上机实操',
        duration: '120 分钟',
        pass: '60 / 100',
        note: 'SQL / pandas / sklearn 模板 15 套、12 条判分防坑、30 题代码填空默写 + 6 张高清实操图解'
      }
    },

    /* 「软考软件设计师转 AI 零基础冲刺」友好学习路线标注 */
    learnerRoute: {
      title: '软考软件设计师转 AI 零基础冲刺 · 友好路线',
      subtitle: '有 Java / 数据库 / 软件工程基础，转 AI 只需把「工程语言」对接到「AI 概念与标注质检」。',
      badges: ['300 题理论大库', '76 节点图文并茂', '15 个交互实验室', '30 题实操默写 + 6 张实操图解'],
      steps: [
        '第 1 步 · 先看图再看题：知识图谱 76 张高清图解 + 考点精要，配合软考/Java 程序员类比快速建立直觉。',
        '第 2 步 · 小步快跑刷题：模块专项每次抽 15 / 20 题，开启“只刷未做题”，答完看 4 段式解析与关联考点图解。',
        '第 3 步 · 动手玩 15 个微实验：IoU、SVM 核函数、梯度消失、SMOTE、ROC-AUC、数据漂移等拖动即懂。',
        '第 4 步 · 上机实操保底：15 套 SQL / pandas / sklearn 模板 + 12 条防坑 + 30 题填空默写 + 6 张实操图解。',
        '第 5 步 · 100 题全真模考：按 10/20/30/20/20 权重随机组卷并优先未做题，连刷 3 套几乎零重复。'
      ]
    },

    /* 6 大备考模块：全部内置就绪，实时进度由看板动态统计 */
    modules: [
      {
        id: 'm1',
        order: 1,
        title: '职业道德与法律法规',
        shortTitle: '职业道德与法规',
        weight: '10%',
        weightValue: 10,
        status: 'ready',
        desc: '职业道德规范、相关法律法规与数据合规底线。',
        note: '全量内置就绪（35 题 · 12 个图文并茂图谱考点 · 1 个互动实验室）',
        actions: [
          { label: '专项刷题', route: 'quiz', query: { module: 'm1' }, primary: true },
          { label: '微实验', route: 'labs', query: { id: 'law-sandbox' } },
          { label: '知识图谱', route: 'map', query: { module: 'm1' } }
        ]
      },
      {
        id: 'm2',
        order: 2,
        title: 'AI 基础、机器学习、深度学习、大模型与数据基础',
        shortTitle: 'AI 与数据基础',
        weight: '20%',
        weightValue: 20,
        status: 'completed',
        desc: 'AI 基础、机器学习、深度学习、大模型与数据基础。',
        note: '全量内置就绪（65 题 · 15 个图文并茂图谱考点 · 5 个互动实验室）',
        actions: [
          { label: '专项刷题', route: 'quiz', query: { module: 'm2' }, primary: true },
          { label: '微实验', route: 'labs', query: { id: 'svm-kernel' } },
          { label: '知识图谱', route: 'map', query: { module: 'm2' } }
        ]
      },
      {
        id: 'm3',
        order: 3,
        title: '数据采集、清洗、特征工程、多模态标注与质检',
        shortTitle: '数据采集与标注质检',
        weight: '30%',
        weightValue: 30,
        status: 'in_progress',
        desc: '数据采集与脱敏、清洗与特征工程、图像 / 文本 / 语音标注、标注质检闭环。',
        note: '当前冲刺（85 题 · 16 个图文并茂图谱考点 · 5 个互动实验室）',
        actions: [
          { label: '专项刷题', route: 'quiz', query: { module: 'm3' }, primary: true },
          { label: '微实验', route: 'labs', query: { id: 'iou' } },
          { label: '知识图谱', route: 'map', query: { module: 'm3' } }
        ]
      },
      {
        id: 'm4',
        order: 4,
        title: '业务分析、智能客服与 Bad Case 优化闭环',
        shortTitle: '业务分析与 Bad Case',
        weight: '20%',
        weightValue: 20,
        status: 'ready',
        desc: '业务需求分析、智能客服流程与 Bad Case 发现—归因—优化—验证闭环。',
        note: '全量内置就绪（55 题 · 18 个图文并茂图谱考点 · 智能客服 Bad Case 微实验）',
        actions: [
          { label: '专项刷题', route: 'quiz', query: { module: 'm4' }, primary: true },
          { label: '微实验', route: 'labs', query: { id: 'chat' } },
          { label: '知识图谱', route: 'map', query: { module: 'm4' } }
        ]
      },
      {
        id: 'm5',
        order: 5,
        title: '数据集划分、评估指标与数据漂移 / 灰度',
        shortTitle: '评估指标与数据漂移',
        weight: '20%',
        weightValue: 20,
        status: 'ready',
        desc: '训练 / 验证 / 测试集划分、分类与回归评估指标、数据漂移与灰度发布。',
        note: '全量内置就绪（60 题 · 15 个图文并茂图谱考点 · 3 个互动实验室）',
        actions: [
          { label: '专项刷题', route: 'quiz', query: { module: 'm5' }, primary: true },
          { label: '微实验', route: 'labs', query: { id: 'roc' } },
          { label: '知识图谱', route: 'map', query: { module: 'm5' } }
        ]
      },
      {
        id: 'practical',
        order: 6,
        title: '上机实操突击：SQL / pandas / sklearn 模板与自动判分防坑',
        shortTitle: '上机实操突击',
        weight: '实操',
        weightValue: 0,
        status: 'ready',
        desc: 'SQL 查询、pandas 清洗与特征处理、sklearn 建模评估模板，以及常见自动判分踩坑点。',
        note: '全量内置就绪（15 套模板 · 12 条防坑 · 30 题代码填空默写 · 6 张实操图解）',
        actions: [
          { label: '模板 & 填空闯关', route: 'practical', query: { tab: 'templates' }, primary: true },
          { label: '防坑 Checklist', route: 'practical', query: { tab: 'checklist' } },
          { label: '实操图解速记', route: 'practical', query: { tab: 'visuals' } }
        ]
      }
    ],

    /* 4 周冲刺节奏建议（软考软件设计师转 AI 零基础冲刺友好版） */
    sprintPlan: [
      {
        week: '第 1 周',
        focus: '模块三主攻 + 全量打底',
        detail: '模块三 85 题按每次 15/20 题小步刷完第 1 轮（开启“只刷未做题”）+ 5 个数据与标注微实验 + 建立错题本，顺手完成实操 15 套模板通读。'
      },
      {
        week: '第 2 周',
        focus: '模块四 / 五 + 上机实操',
        detail: '模块四 55 题、模块五 60 题过一轮，配合 Bad Case 与评估/漂移微实验；在实操页练熟 SQL / pandas / sklearn 模板、30 题代码填空与 6 张实操图解。'
      },
      {
        week: '第 3 周',
        focus: '模块一 + 模块二巩固',
        detail: '模块一 35 题、模块二 65 题巩固；重点用图文知识图谱 + SVM 核函数 / 梯度消失 / 集成学习微实验吃透 SVM、过拟合与偏差方差。'
      },
      {
        week: '第 4 周',
        focus: '100 题全真模考 + 错题清零',
        detail: '严格 90 分钟做 100 题全真综合模考（10/20/30/20/20 权重、优先未做题，连刷 3 套几乎零重复），按分模块得分率补薄弱模块，重刷错题并逐题移出错题本。'
      }
    ],

    /* 手机在家刷题指南（由报考备忘页渲染） */
    mobileGuide: {
      title: '手机在家刷题指南',
      subtitle: '电脑与手机都能离线刷题；在家同 Wi-Fi 直连，外出可用静态托管 + 同步码续接进度。',
      steps: [
        {
          num: '1',
          title: '家里同一个 Wi-Fi：双击 serve-lan.bat',
          detail: '在电脑上双击项目文件夹里的 serve-lan.bat，命令行会自动打印本机局域网地址（形如 http://192.168.x.x:8899）。手机连同一个 Wi-Fi，用浏览器输入该地址即可开刷，无需安装任何 App，所有记录保存在手机浏览器本地。'
        },
        {
          num: '2',
          title: '外出也能刷：拖到 Cloudflare Pages 或推 GitHub Pages',
          detail: '需要出门也能刷时，把整个项目文件夹直接拖到 Cloudflare Pages（Direct Upload）或推送到 GitHub 开启 Pages，即可获得专属 https 网址；全站纯静态、无后端依赖，手机收藏到桌面即可像 App 一样打开。'
        },
        {
          num: '3',
          title: '跨设备续接进度：复制 / 粘贴同步码',
          detail: '在总览看板或本页的数据同步区点击“复制同步码”，把单行同步码发到微信“文件传输助手”；手机打开页面点“粘贴同步码恢复”，1 秒同步错题本、已刷记录、收藏、模考历史与实操勾选进度（仍支持 JSON 文件导入导出）。'
        }
      ],
      tips: [
        '苹果 Safari / 安卓 Chrome 均支持“添加到主屏幕”，添加后接近原生 App 体验。',
        '手机端底部固定导航栏常驻：看板 / 刷题 / 实操 / 图谱 / 错题。',
        '同步码包含个人答题记录，请只发给自己或可信设备；导入会覆盖当前设备记录。'
      ]
    },

    /* 成都报考与补贴备忘 */
    chengdu: {
      title: '成都报考与补贴备忘',
      updatedNote: '机构备案名单与补贴政策会动态调整，报名前请以四川省人社厅、技能人才评价工作网及“四川 e 就业”最新公示为准。',
      agencies: [
        {
          name: '成都国信安信息产业基地有限公司',
          area: '高新区',
          address: '高新区云华路333号',
          code: 'S000051010006',
          contact: '李汝龙',
          phone: '15982831664'
        },
        {
          name: '四川省科教兴川促进会',
          area: '锦江区',
          address: '锦江区永兴巷15号',
          code: 'S000051000003',
          contact: '成章国',
          phone: '18682768887'
        },
        {
          name: '腾讯智慧科技(成都)有限公司',
          area: '龙泉驿区',
          address: '龙泉驿区（详细地址以机构通知为准）',
          code: '',
          contact: '',
          phone: '18723019527'
        },
        {
          name: '成都市现代制造职业技术学校',
          area: '新都区',
          address: '新都区（详细地址以机构通知为准）',
          code: '',
          contact: '',
          phone: '13981721327'
        },
        {
          name: '成都蜀州惠民公共服务发展有限公司',
          area: '崇州市',
          address: '崇州市（详细地址以机构通知为准）',
          code: '',
          contact: '',
          phone: '18782266886'
        }
      ],
      excluded: [
        {
          name: '四川巨量引擎',
          reason: '仅开展五级 / 四级认定，暂不覆盖三级。'
        },
        {
          name: '阿里巴巴(成都)',
          reason: '已于 2025-08-06 终止备案，不再作为三级续存备案机构。'
        }
      ],
      cost: {
        title: '费用避坑参考',
        items: [
          {
            label: '纯鉴定费',
            range: '约 200–600 元',
            tone: 'good',
            note: '只参加鉴定、不报培训时重点关注鉴定费本身。'
          },
          {
            label: '合理助学打包',
            range: '1500–2800 元',
            tone: 'info',
            note: '含培训、题库、实操辅导的合理区间。'
          },
          {
            label: '溢价坑',
            range: '3000 元以上',
            tone: 'danger',
            note: '明显溢价，警惕“包过 / 内部名额 / 保过班”话术。'
          }
        ],
        tip: '报名前要求机构列明“鉴定费 / 培训费 / 教材资料费”明细并索要正规票据；不要轻信“包过”“内部题库”等承诺。'
      },
      subsidy: {
        title: '失业保险技能提升补贴',
        eligibility: '企业在职并累计缴纳失业保险满 12 个月（以申领时最新政策为准）。',
        channel: '“四川 e 就业”平台 / 当地就业服务经办机构',
        amounts: [
          { label: '常规职业（工种）', value: '2000 元' },
          { label: '紧缺急需职业（工种）', value: '2500 元' }
        ],
        note: '关注 2026-12-31 后新政衔接：技能提升补贴政策可能调整，证书核发后请在规定时限内申领，具体以“四川 e 就业”最新公告为准。'
      },
      tax: {
        title: '个税专项附加扣除',
        value: '3600 元 / 年',
        note: '继续教育（职业资格继续教育）专项附加扣除，在取得证书的当年按规定申报；以“个人所得税”App 及最新政策口径为准。'
      },
      checklist: [
        '电话核实目标机构：三级是否续存备案、近期开考计划、认定工种与考点。',
        '确认费用明细：鉴定费与培训费分开列示，拒绝“包过”“内部名额”话术。',
        '核对报考条件与材料：身份证、学历 / 工作证明、证件照等以机构要求为准。',
        '考后保存好证书与票据，关注“四川 e 就业”补贴申领时限及个税年度汇算时间。'
      ]
    }
  };
})(window);
