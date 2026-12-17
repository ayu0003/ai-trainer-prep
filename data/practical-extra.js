/*
 * 上机实操扩容包：15 道代码填空默写题（prac-q16 ~ prac-q30） + 6 张高清内联 SVG 实操速记图解
 * 挂载在 window.AI_PREP.practicalExtraDrills 与 window.AI_PREP.practicalVisuals，
 * 纯原生 JS、零外网、零 ES Module、file:// 直接可用，UTF-8 编码。
 */
(function (global) {
  "use strict";

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};

  /* =====================================================================
   * 1. practicalExtraDrills：SQL 5 + pandas 5 + sklearn 5（prac-q16 ~ prac-q30）
   * ===================================================================== */
  AI_PREP.practicalExtraDrills = [
    /* ------------------------------ SQL 5 题（q16 ~ q20） ------------------------------ */
    {
      id: "prac-q16",
      category: "sql",
      tag: "COUNT(DISTINCT) 去重计数",
      stem: "统计 orders 表中已支付订单的下单用户数，同一用户下多单只算 1 人。横线处应填入哪个表达式？（　）",
      codeSnippet: "SELECT COUNT(______) AS user_cnt\nFROM orders\nWHERE status = 'paid';",
      options: [
        { key: "A", text: "*" },
        { key: "B", text: "DISTINCT user_id" },
        { key: "C", text: "user_id" },
        { key: "D", text: "DISTINCT *" }
      ],
      answer: ["B"],
      explanation: {
        core: "正确选项 B。COUNT(DISTINCT user_id) 先对 user_id 去重再计数，同一用户无论下多少单只算 1 个，才是“下单用户数”。COUNT(*) 统计 orders 表的行数即订单总数；COUNT(user_id) 只统计 user_id 非空的行，同一用户多单仍会被重复计数；COUNT(DISTINCT *) 不是合法语法。",
        analogy: "像演唱会清点“来了多少位观众”要按身份证去重，而不是数入场闸机的刷卡次数；同一位观众进出多次，闸机有多条记录，但人数仍然只有 1 人。",
        pitfall: "① 用 COUNT(*) 把订单数当成用户数；② 用 COUNT(user_id) 忘了多单用户会重复计数；③ 写 COUNT(DISTINCT *) 直接语法报错；④ 过滤条件（如 status = 'paid'）必须放在 WHERE 中先过滤再计数，否则口径变成全部订单；⑤ 想同时输出订单数和用户数时，应写 COUNT(*) AS order_cnt, COUNT(DISTINCT user_id) AS user_cnt。",
        mnemonic: "数订单用 COUNT(*)，数人头用 COUNT(DISTINCT 用户ID)。"
      }
    },
    {
      id: "prac-q17",
      category: "sql",
      tag: "CASE WHEN 必写 END",
      stem: "按订单金额把订单打上“高 / 普通”标签，输出列名为 amount_level。SQL 中 CASE 表达式必须以什么关键字收尾？（　）",
      codeSnippet: "SELECT order_id,\n       CASE WHEN amount >= 1000 THEN '高' ELSE '普通' ______ AS amount_level\nFROM orders;",
      options: [
        { key: "A", text: "END" },
        { key: "B", text: "END IF" },
        { key: "C", text: "ESAC" },
        { key: "D", text: "CLOSE" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。CASE WHEN ... THEN ... ELSE ... END 是 SQL 的条件表达式，必须以 END 收尾；漏写 END 是机考最高频语法错误之一，数据库会一直向后解析到语句结束再报语法错误。这里在 SELECT 中按 amount 给每条订单打上“高 / 普通”标签，别名 AS amount_level 写在 END 之后。",
        analogy: "像 Java 的 if...else 代码块必须用大括号闭合，也像 switch 必须收尾；SQL 中 CASE 这个“代码块”的结束标记就是 END。",
        pitfall: "① 漏写 END 直接报语法错误（本题核心陷阱）；② 写成 ENDIF / END CASE / ESAC 等错误关键字（ENDIF、ESAC 属于其他语言或存储过程语法）；③ ELSE 漏写时未命中条件的行会返回 NULL；④ THEN 与 ELSE 返回类型不一致，如 '高' 与数字混写发生隐式转换；⑤ 列别名必须写在 END 之后，写成 CASE ... AS amount_level ... END 会报错。",
        mnemonic: "CASE 开头，WHEN 分支，ELSE 兜底，END 封口。"
      }
    },
    {
      id: "prac-q18",
      category: "sql",
      tag: "COALESCE 空值兜底",
      stem: "计算 evaluations 表 score 字段的平均分，业务口径要求“未评分的记录按 0 分计入”，避免直接 AVG 把 NULL 忽略导致均值虚高。横线处应填入哪个表达式？（　）",
      codeSnippet: "SELECT AVG(______) AS avg_score\nFROM evaluations;",
      options: [
        { key: "A", text: "score" },
        { key: "B", text: "COALESCE(score, 0)" },
        { key: "C", text: "COALESCE(0, score)" },
        { key: "D", text: "NULLIF(score, 0)" }
      ],
      answer: ["B"],
      explanation: {
        core: "正确选项 B。AVG(score) 会忽略 NULL 行，只把非空值计入分子和分母；如果“未评分”按 0 分参与计算，直接 AVG 会让平均分虚高。COALESCE(score, 0) 先返回第一个非空参数，即把 NULL 替换成 0 再求平均；MySQL 中的 IFNULL(score, 0) 效果相同。",
        analogy: "统计班级平均分时，缺考同学按 0 分计入全班人数，和直接把缺考的人踢出总人数，平均分差距很大；COALESCE 就是先把缺考登记成 0 再算平均。",
        pitfall: "① 直接用 AVG(score) 忽略 NULL 导致均值虚高；② 参数顺序写反：COALESCE(0, score) 第一个参数 0 非空，会永远返回 0；③ 用 COALESCE(score, '') 把字符串混进数值列造成类型问题；④ NULLIF(score, 0) 是把 0 变成 NULL，语义正好相反；⑤ 是否真的按 0 分口径要看清题干，题目要求忽略 NULL 时则不应替换。",
        mnemonic: "空值当 0 先兜底：COALESCE(字段, 0)，再聚合。"
      }
    },
    {
      id: "prac-q19",
      category: "sql",
      tag: "WHERE IN 与 NOT IN 的 NULL 坑",
      stem: "筛选状态为 paid 或 done 的订单，且 status 字段允许为 NULL（注意：写成 status NOT IN ('cancel') 时会因表中存在 NULL 行而整条查询返回空集）。横线处应填入哪个条件？（　）",
      codeSnippet: "SELECT order_id, status\nFROM orders\nWHERE ______;",
      options: [
        { key: "A", text: "status = 'paid' AND status = 'done'" },
        { key: "B", text: "status IN ('paid', 'done')" },
        { key: "C", text: "status = 'paid' OR 'done'" },
        { key: "D", text: "status IN ('paid', NULL)" }
      ],
      answer: ["B"],
      explanation: {
        core: "正确选项 B。status IN ('paid', 'done') 等价于 status = 'paid' OR status = 'done'，只要命中列表中的任一值就为 TRUE，是筛选多枚举值的标准写法。延伸考点：NOT IN 遇 NULL 会“全空”——若子查询或列表中含 NULL，status NOT IN ('cancel', NULL) 对任何行都返回 UNKNOWN，WHERE 只保留 TRUE 行，最终结果集为空；排查时可加 status IS NOT NULL 或改用 NOT EXISTS。",
        analogy: "就像 Java 里判断 status 是否属于某个候选集合，用集合 contains 最清晰；而 NOT IN 列表里的 NULL 像一个“未知选项”，与它比较永远无法确认“不包含”，于是整批行都被排除。",
        pitfall: "① 写成 status = 'paid' OR 'done'，第二个 'done' 被当成布尔常量；② 用 AND 连接导致同一行不可能同时等于两个值，结果为空；③ NOT IN 的子查询返回 NULL 导致整条查询结果为空；④ 忽略大小写敏感：'Paid' 不等于 'paid'；⑤ OR 条件与其他条件 AND 组合时忘记加括号改变优先级。",
        mnemonic: "多值筛选用 IN，反向 NOT IN 先排 NULL 防全空。"
      }
    },
    {
      id: "prac-q20",
      category: "sql",
      tag: "多条件排序",
      stem: "查询员工表，要求先按部门 dept 升序、同一部门内再按薪资 salary 降序排列。横线处应填入哪个排序子句？（　）",
      codeSnippet: "SELECT user_id, dept, salary\nFROM employees\nORDER BY ______;",
      options: [
        { key: "A", text: "dept ASC, salary DESC" },
        { key: "B", text: "dept DESC, salary ASC" },
        { key: "C", text: "salary DESC" },
        { key: "D", text: "dept ASC salary DESC" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。多条件排序在 ORDER BY 后依次写排序键与方向，用英文逗号分隔：ORDER BY dept ASC, salary DESC 表示先按 dept 升序，同一 dept 内再按 salary 降序。ASC 是默认方向可省略，DESC 必须显式写；越靠前的排序键优先级越高。",
        analogy: "像 Excel 的多级排序：第一关键字部门升序，第二关键字工资降序；先按第一关键字排好，遇到并列时再看第二关键字。",
        pitfall: "① 两个排序键之间漏写逗号（dept ASC salary DESC）直接语法错误；② 排序方向与题干相反（dept DESC, salary ASC）；③ 只写一个排序键，导致组内顺序不确定；④ 与 GROUP BY 混用时，排序键必须出现在分组列或聚合结果中；⑤ Top N 场景下并列值多时，建议补一个唯一键（如 user_id）作为末级排序保证结果稳定。",
        mnemonic: "多级排序逗号隔，先写主键再写次键，每键各自带方向。"
      }
    },

    /* ------------------------------ pandas 5 题（q21 ~ q25） ------------------------------ */
    {
      id: "prac-q21",
      category: "pandas",
      tag: "read_csv 中文乱码编码",
      stem: "读取 Windows 下保存的中文 CSV 文件 data.csv，文件为 GBK 编码，直接默认读取会报编码错误或中文乱码。横线处应填入哪个参数？（　）",
      codeSnippet: "df = pd.read_csv('data.csv', ______)",
      options: [
        { key: "A", text: "encoding='gbk'" },
        { key: "B", text: "encoding='utf-8'" },
        { key: "C", text: "encoding='latin-1'" },
        { key: "D", text: "encoding='ascii'" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。Windows 下由 Excel 或本地系统另存的中文 CSV 常为 GBK / GB18030 编码，pandas 默认按 utf-8 读取会抛 UnicodeDecodeError 或出现乱码；指定 encoding='gbk' 即可正常读入中文列名与内容。若文件实际是带 BOM 的 UTF-8，则应使用 encoding='utf-8-sig'。",
        analogy: "编码就像文件使用的“字典”：文件用 GBK 字典写，你却拿 UTF-8 字典去翻译，中文自然变成乱码；换成同一本字典就能读懂。",
        pitfall: "① 不写 encoding 用默认 utf-8 读 GBK 文件报错或乱码；② 所有文件都盲目写 gbk，遇到 UTF-8 / utf-8-sig 文件又乱码，应先探测或按题面试错；③ 导出时也要按判分要求选编码（utf-8 / utf-8-sig / gbk）；④ BOM 会导致首列列名多出 '\\ufeff'，用 encoding='utf-8-sig' 解决；⑤ 分隔符不是逗号时还需同时设置 sep。",
        mnemonic: "中文乱码别硬扛，Windows 文件先试 encoding='gbk'。"
      }
    },
    {
      id: "prac-q22",
      category: "pandas",
      tag: "reset_index(drop=True) 重置索引",
      stem: "对 df 过滤异常值后，需要重置索引为连续的 0~n-1，避免后续 pd.concat 按索引对齐时产生大量 NaN。横线处应填入哪个方法？（　）",
      codeSnippet: "df = df[df['sales'] >= 0]   # 过滤异常值\nresult = df.______          # 重置连续索引",
      options: [
        { key: "A", text: "reset_index(drop=False)" },
        { key: "B", text: "reset_index(drop=True)" },
        { key: "C", text: "set_index(drop=True)" },
        { key: "D", text: "dropna(ignore_index=True)" }
      ],
      answer: ["B"],
      explanation: {
        core: "正确选项 B。布尔条件 df[df['sales'] >= 0] 过滤后，索引会变成 [1, 3, 5, ...] 的断层片段；后续用 pd.concat 按索引对齐拼接时，对不上的位置会被补成 NaN。df.reset_index(drop=True) 丢弃旧索引并重新生成 0..n-1 连续索引；drop=False 会把旧索引保留成新增列，不满足“重置”要求。",
        analogy: "就像把一叠编号 1、3、5 的纸张跟编号 0、1、2 的纸张按编号拼在一起，对不上的插槽只能留空；重新从 0 开始连续编号后就能整齐对齐。",
        pitfall: "① 过滤后不重置索引直接 concat，产生大量 NaN；② reset_index() 忘写 drop=True，多出一列旧索引；③ 误用 set_index(drop=True)（set_index 没有 drop 参数，会报错）；④ 用 dropna() 无法解决索引错位问题；⑤ 不管是否 concat，过滤后接 reset_index(drop=True) 都是机考最稳的固定动作。",
        mnemonic: "过滤完先 reset_index(drop=True)，再拼数据不出 NaN。"
      }
    },
    {
      id: "prac-q23",
      category: "pandas",
      tag: "groupby + agg 分组聚合",
      stem: "按城市 city 统计销售额 sales 的平均值与订单条数，输出列名用 mean 与 count。横线处应填入哪个表达式？（　）",
      codeSnippet: "result = df.______",
      options: [
        { key: "A", text: "groupby('city')['sales'].agg(['mean', 'count'])" },
        { key: "B", text: "groupby('city')['sales'].agg(['sum', 'mean'])" },
        { key: "C", text: "groupby('sales')['city'].agg(['mean', 'count'])" },
        { key: "D", text: "groupby('city')['sales'].count()" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。df.groupby('city')['sales'].agg(['mean', 'count']) 先按 city 分组、取出 sales 指标列，再一次计算均值与计数，返回以 city 为索引、列名为 mean 和 count 的 DataFrame。分组键是 city、被聚合的指标是 sales，写反就变成“按销售额分组统计城市”，业务逻辑完全错误。",
        analogy: "像班长按“城市”把同学分成若干小组，再对每组的“销售额”这一科统一算平均分和人数；分组依据和统计对象不能弄反。",
        pitfall: "① groupby('sales')['city'] 把分组键与指标列写反；② agg 函数列表与题目要求的列名不符（如写成 ['sum', 'mean']）；③ 在 agg 之外又重复调用 .mean()/.count() 造成列重复；④ 分组键有缺失值时默认丢弃（dropna=True），需要保留时设置 dropna=False；⑤ agg 结果 city 会成为索引，导出前可能需要 reset_index() 把 city 变回普通列。",
        mnemonic: "groupby 写分组键，方括号取指标列，agg 列表给统计函数。"
      }
    },
    {
      id: "prac-q24",
      category: "pandas",
      tag: "merge how='left' 等价 LEFT JOIN",
      stem: "以订单表 orders 为主表，保留全部订单并带出 users 表中的用户信息，等价于 SQL 的 orders LEFT JOIN users。横线处应填入哪个参数值？（　）",
      codeSnippet: "df = pd.merge(orders, users, on='user_id', how=______)",
      options: [
        { key: "A", text: "'inner'" },
        { key: "B", text: "'left'" },
        { key: "C", text: "'right'" },
        { key: "D", text: "'outer'" }
      ],
      answer: ["B"],
      explanation: {
        core: "正确选项 B。pd.merge(orders, users, on='user_id', how='left') 以左表 orders 为基准保留全部订单，users 中匹配不到的行以 NaN 补齐，与 SQL 的 orders LEFT JOIN users ON user_id 等价。how='inner' 只保留两表都匹配的行会丢订单；how='right' 以 users 为基准；how='outer' 取并集，会引入没有订单的用户。",
        analogy: "LEFT JOIN 就是拿着左表 orders 的每一行去右表 users 里查资料，查到就补上用户信息，查不到的订单也保留、用户字段留空。",
        pitfall: "① how 写成 inner，未匹配订单直接丢失；② orders 与 users 左右表写反，保留基准变成 users；③ 两表关联键名字不同时需用 left_on / right_on 而非 on；④ 两表有同名列且未指定 suffixes 会产生 _x / _y 后缀，需检查并重命名；⑤ 合并后行数异常膨胀通常是右表 user_id 不唯一，联查前应先确认右表键唯一。",
        mnemonic: "pd.merge 的 how='left' 就是 SQL 的 LEFT JOIN，左表全部保留。"
      }
    },
    {
      id: "prac-q25",
      category: "pandas",
      tag: "round(4) 保留小数位",
      stem: "判分要求预测值保留 4 位小数，需对 pred 列统一四舍五入后再导出。横线处应填入哪个方法调用？（　）",
      codeSnippet: "df['pred'] = df['pred'].______\ndf.to_csv('result.csv', index=False)",
      options: [
        { key: "A", text: "round(4)" },
        { key: "B", text: "round(2)" },
        { key: "C", text: "astype(int)" },
        { key: "D", text: "fillna(0)" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。判分常按固定小数位或数值容差比对，df['pred'].round(4) 将预测值四舍五入保留 4 位小数，既满足格式要求，也避免浮点长尾引发比对异常。round(2) 位数不对；astype(int) 会把概率或回归值截断成整数，精度直接丢失；fillna(0) 只处理缺失值，不解决小数位。",
        analogy: "像答题卡要求保留 4 位小数，写 3 位或多写一长串都判格式错；round(4) 就是按答题卡精度统一誊写。",
        pitfall: "① 位数写错（round(2) / round(3)）；② 用 astype(int) 截断造成精度丢失；③ 只在中途 round、后续运算又引入长尾，应在最终导出前对输出列统一 round；④ 分类题若输出类别标签或概率，要看清题干对小数位的要求再决定是否 round；⑤ pandas 的 round 使用银行家舍入，极端边界可能差 1 个末位，导出后回读确认。",
        mnemonic: "保留 4 位小数别手改，df['pred'].round(4) 一步到位。"
      }
    },

    /* ------------------------------ sklearn 5 题（q26 ~ q30） ------------------------------ */
    {
      id: "prac-q26",
      category: "sklearn",
      tag: "Pipeline 防数据泄露",
      stem: "把标准化与逻辑回归封装进 Pipeline，保证交叉验证时每个折只用训练折学习均值方差、杜绝数据泄露。横线处应填入哪个步骤？（　）",
      codeSnippet: "from sklearn.pipeline import Pipeline\nfrom sklearn.preprocessing import StandardScaler\nfrom sklearn.linear_model import LogisticRegression\n\npipe = Pipeline([('scaler', StandardScaler()), ______])",
      options: [
        { key: "A", text: "('clf', LogisticRegression())" },
        { key: "B", text: "{'clf': LogisticRegression()}" },
        { key: "C", text: "LogisticRegression()" },
        { key: "D", text: "'clf': LogisticRegression()" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。Pipeline 接收由 (步骤名, 估计器) 二元组组成的列表：Pipeline([('scaler', StandardScaler()), ('clf', LogisticRegression())])。交叉验证时每个折都会在该折训练集上 fit_transform，验证折不参与缩放参数 μ / σ 的估计，从流程上杜绝数据泄露；预测新数据时 pipe.predict 会自动复用同一套转换。",
        analogy: "像一条流水线前段洗菜、后段炒菜：每次只拿训练那批菜练手调洗菜标准，测试或新来的菜直接走同一条流水线，不能重新调标准。",
        pitfall: "① 步骤写成字典 {'clf': ...} 或裸估计器，Pipeline 会报错；② 先对全量数据 StandardScaler 再交叉验证，验证集均值方差泄露进训练过程；③ 两个步骤名重复导致后者覆盖前者；④ 也可用 make_pipeline 自动命名，但网格搜索调参时参数名需写成 clf__C 这种双下划线格式；⑤ 数据泄露会让交叉验证分数虚高，线上或真实测试集表现明显下滑。",
        mnemonic: "缩放进 Pipeline，交叉验证零泄露；步骤写成 (名字, 模型) 元组列表。"
      }
    },
    {
      id: "prac-q27",
      category: "sklearn",
      tag: "StratifiedKFold 5 折分层",
      stem: "对不平衡数据做 5 折分层交叉验证，并要求每折切分前打乱且结果可复现（random_state=42）。横线处应填入哪个参数组合？（　）",
      codeSnippet: "from sklearn.model_selection import StratifiedKFold, cross_val_score\n\ncv = StratifiedKFold(______)\nscores = cross_val_score(pipe, X, y, cv=cv, scoring='f1')",
      options: [
        { key: "A", text: "n_splits=5, shuffle=True, random_state=42" },
        { key: "B", text: "n_splits=5, stratify=y, random_state=42" },
        { key: "C", text: "n_splits=5, shuffle=False, random_state=42" },
        { key: "D", text: "n_splits=5, random_state=42" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。StratifiedKFold 本身就是按标签 y 的比例做分层切折，不接受 stratify 参数；要让每折在切分前先打乱，必须显式写 shuffle=True，否则数据按原始顺序分折（若数据按类别排序会导致各折类别比例严重失真），并且 shuffle=False 时 random_state 不生效还会告警。因此正确写法是 StratifiedKFold(n_splits=5, shuffle=True, random_state=42)。",
        analogy: "分层抽样像把男女生按比例分到 5 个考场，shuffle=True 相当于先随机打乱名单再按比例分，既保证每个考场性别比例接近，又保证每次分组可复现。",
        pitfall: "① 把 train_test_split 的 stratify=y 错写进 StratifiedKFold 构造器，直接报参数错误；② 漏写 shuffle=True 导致 random_state 无效并产生警告；③ 普通 KFold 用于不平衡数据，某折可能几乎没有少数类样本；④ n_splits 小于 2 或大于最小类别样本数会报错；⑤ 未固定 random_state 导致每次运行分数不同、无法复现。",
        mnemonic: "StratifiedKFold 自带分层，记住 n_splits、shuffle=True、random_state 三件套。"
      }
    },
    {
      id: "prac-q28",
      category: "sklearn",
      tag: "RMSE 计算开平方",
      stem: "回归模型评估要求输出 RMSE（均方根误差），而不是 MSE。横线处应填入哪个表达式？（　）",
      codeSnippet: "import numpy as np\nfrom sklearn.metrics import mean_squared_error\n\nrmse = ______",
      options: [
        { key: "A", text: "mean_squared_error(y_test, y_pred)" },
        { key: "B", text: "np.sqrt(mean_squared_error(y_test, y_pred))" },
        { key: "C", text: "mean_squared_error(y_test, y_pred) ** 2" },
        { key: "D", text: "abs(mean_squared_error(y_test, y_pred))" }
      ],
      answer: ["B"],
      explanation: {
        core: "正确选项 B。mean_squared_error(y_test, y_pred) 返回的是均方误差 MSE，单位是原目标的平方，RMSE 需要再开平方：np.sqrt(mean_squared_error(y_test, y_pred))；新版 sklearn 也可直接用 root_mean_squared_error(y_test, y_pred)。把 MSE 直接当 RMSE 上报，数值偏小且量纲错误，是回归题的高频失分点。",
        analogy: "MSE 像“面积”，RMSE 是把它开方回到“边长”，量纲才与原始目标值一致，才能直观说平均误差多少元、多少米。",
        pitfall: "① 直接把 mean_squared_error 的结果当 RMSE 提交；② 写成 ** 2 变成四次方量纲；③ 对 MSE 取 abs 毫无意义，反而掩盖错误；④ 混淆 MAE（平均绝对误差）与 RMSE；⑤ 参数顺序保持 (y_true, y_pred)，并确认 y_pred 与 y_test 顺序对齐。",
        mnemonic: "RMSE = sqrt(MSE)，开平方别忘；新版可直接 root_mean_squared_error。"
      }
    },
    {
      id: "prac-q29",
      category: "sklearn",
      tag: "混淆矩阵与分类评估报告",
      stem: "对分类模型输出混淆矩阵与完整评估报告（精确率、召回率、F1、支持度）。横线处应填入哪个参数组合？（　）",
      codeSnippet: "from sklearn.metrics import confusion_matrix, classification_report\n\ncm = confusion_matrix(______)\nprint(cm)\nprint(classification_report(y_test, y_pred))",
      options: [
        { key: "A", text: "y_test, y_pred" },
        { key: "B", text: "X_test, y_pred" },
        { key: "C", text: "y_test, y_pred_proba" },
        { key: "D", text: "y_pred, y_pred" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。confusion_matrix(y_test, y_pred) 与 classification_report(y_test, y_pred) 的第一个参数是真实标签、第二个是预测标签；混淆矩阵按“行是真实类别、列是预测类别”统计，报告则给出每类精确率、召回率、F1 与样本支持度。X_test 是特征不能当标签传入，概率数组也不能直接替代硬标签。",
        analogy: "像考试对答案：先拿标准答案（y_test）和学生答卷（y_pred）逐题比对，再统计每类对错分布与各项得分率。",
        pitfall: "① 把 X_test 或 y_pred_proba 传给函数导致形状 / 类型错误；② 混淆矩阵行列顺序理解反，把 FN 与 FP 弄混；③ 多分类时混淆 macro avg 与 weighted avg 的差异；④ labels 顺序未与业务类别顺序对齐；⑤ 只打印不落盘，若题目要求保存评估结果还需导出文件。",
        mnemonic: "评估函数参数顺序永远是 (真实 y_test, 预测 y_pred)。"
      }
    },
    {
      id: "prac-q30",
      category: "sklearn",
      tag: "提交文件模板核对",
      stem: "用训练好的模型预测测试集，并按机考模板输出提交文件：第一列 id 与 test_df 一一对应，第二列 label 为预测类别，且文件不能出现索引列。横线处应填入哪个变量？（　）",
      codeSnippet: "y_pred = model.predict(X_test)\nsubmit = pd.DataFrame({'id': test_df['id'], 'label': ______})\nsubmit.to_csv('submit.csv', index=False)",
      options: [
        { key: "A", text: "y_pred" },
        { key: "B", text: "y_test" },
        { key: "C", text: "test_df['id']" },
        { key: "D", text: "y_train" }
      ],
      answer: ["A"],
      explanation: {
        core: "正确选项 A。提交模板要求按测试集顺序把 id 与预测结果并成一行一个样本的文件：'id' 来自 test_df['id']，'label' 必须填入与之一一对应的 y_pred（由 model.predict(X_test) 得到）。若填 y_test，测试集通常没有真实标签或造成答案泄露；填 test_df['id'] 或 y_train 则语义与行数都不对。后面 to_csv('submit.csv', index=False) 去掉索引列，列顺序 id、label 与模板一致。",
        analogy: "像把答题卡上的准考证号和答案按同一行号填进机读卡，行号一旦错位后面全错；y_pred 必须与 test_df 的行顺序严格对齐。",
        pitfall: "① 预测前对 test_df 排过序或过滤掉缺失行，导致 y_pred 与 id 行序错位；② 忘写 index=False 多出索引列；③ 列名写成 'id'、'pred' 与模板要求的 'id'、'label' 不符；④ 行数与 test_df 不一致（如中途 dropna 少行）；⑤ 未回读 submit.csv 核对文件名大小写、列名、列顺序、行数与无 NaN。",
        mnemonic: "提交文件对模板：id 对齐、列名一致、index=False、行数相符。"
      }
    }
  ];

  /* =====================================================================
   * 2. practicalVisuals：6 张高清内联 SVG 实操速记图解
   *    统一画布 #f8fafc 浅色底板 + 深色字 #0f172a + 高饱和强调色，亮/暗主题下均锐利可读
   * ===================================================================== */
  AI_PREP.practicalVisuals = [
    {
      id: "pv-sql-join",
      category: "sql",
      title: "SQL INNER / LEFT / RIGHT JOIN 集合图 × pd.merge 对照",
      subtitle: "两圆分别代表左表与右表，绿色区域是 JOIN 最终保留的行，下方对应 pandas 的 pd.merge(how=...)。",
      keyPoints: [
        "INNER JOIN = 两表都匹配才保留，等价 pd.merge(..., how='inner')",
        "LEFT JOIN = 保留左表全部行，右表匹配不到的字段补 NaN，等价 how='left'",
        "RIGHT JOIN = 保留右表全部行，等价 how='right'，实际可左右互换写成 LEFT JOIN",
        "右表过滤条件必须写在 ON 上，写到 WHERE 会让 LEFT JOIN 退化成 INNER JOIN",
        "关联键不唯一会导致行数膨胀，联查前先确认右表键唯一"
      ],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" role="img" aria-label="SQL INNER LEFT RIGHT JOIN 与 pd.merge 对照图">
  <rect x="0" y="0" width="640" height="280" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">SQL JOIN 三兄弟 × pd.merge 一一对照</text>
  <text x="24" y="46" font-size="11" fill="#475569" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">左圆 = 左表 users，右圆 = 右表 orders，绿色区域 = JOIN 最终保留的行</text>

  <!-- INNER JOIN -->
  <rect x="18" y="56" width="186" height="192" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <text x="111" y="77" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">INNER JOIN</text>
  <circle cx="79" cy="140" r="42" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
  <circle cx="143" cy="140" r="42" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
  <path d="M 111 112.8 A 42 42 0 0 1 111 167.2 A 42 42 0 0 1 111 112.8 Z" fill="#22c55e" stroke="#15803d" stroke-width="1"/>
  <text x="67" y="145" text-anchor="middle" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">左表</text>
  <text x="155" y="145" text-anchor="middle" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">右表</text>
  <text x="111" y="196" text-anchor="middle" font-size="11" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">只保留两表都匹配的行</text>
  <text x="111" y="216" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">pd.merge(df1, df2,</text>
  <text x="111" y="232" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">on='id', how='inner')</text>

  <!-- LEFT JOIN -->
  <rect x="227" y="56" width="186" height="192" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <text x="320" y="77" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">LEFT JOIN</text>
  <circle cx="288" cy="140" r="42" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
  <circle cx="352" cy="140" r="42" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
  <circle cx="288" cy="140" r="42" fill="#93c5fd" stroke="#2563eb" stroke-width="1.5"/>
  <path d="M 320 112.8 A 42 42 0 0 1 320 167.2 A 42 42 0 0 1 320 112.8 Z" fill="#22c55e" stroke="#15803d" stroke-width="1"/>
  <text x="276" y="145" text-anchor="middle" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">左表</text>
  <text x="364" y="145" text-anchor="middle" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">右表</text>
  <text x="320" y="196" text-anchor="middle" font-size="11" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">保留左表全部 + 右表匹配</text>
  <text x="320" y="216" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">pd.merge(df1, df2,</text>
  <text x="320" y="232" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">on='id', how='left')</text>

  <!-- RIGHT JOIN -->
  <rect x="436" y="56" width="186" height="192" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <text x="529" y="77" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">RIGHT JOIN</text>
  <circle cx="497" cy="140" r="42" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
  <circle cx="561" cy="140" r="42" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
  <circle cx="561" cy="140" r="42" fill="#fdba74" stroke="#ea580c" stroke-width="1.5"/>
  <path d="M 529 112.8 A 42 42 0 0 1 529 167.2 A 42 42 0 0 1 529 112.8 Z" fill="#22c55e" stroke="#15803d" stroke-width="1"/>
  <text x="485" y="145" text-anchor="middle" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">左表</text>
  <text x="573" y="145" text-anchor="middle" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">右表</text>
  <text x="529" y="196" text-anchor="middle" font-size="11" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">保留右表全部 + 左表匹配</text>
  <text x="529" y="216" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">pd.merge(df1, df2,</text>
  <text x="529" y="232" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">on='id', how='right')</text>
</svg>`
    },
    {
      id: "pv-sql-order",
      category: "sql",
      title: "SQL 书写顺序 vs 数据库真实执行顺序",
      subtitle: "你写 SQL 的顺序和引擎执行顺序并不相同：SELECT 在第 6 步才执行，所以 WHERE 里既不能用别名也不能用聚合函数。",
      keyPoints: [
        "书写顺序：SELECT → FROM → JOIN → WHERE → GROUP BY → HAVING → ORDER BY → LIMIT",
        "真实执行顺序：FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT",
        "WHERE 早于 SELECT 和 GROUP BY，不能引用 SELECT 中定义的别名，也不能使用 COUNT()/SUM() 等聚合函数",
        "HAVING 在 GROUP BY 之后执行，可以直接按 COUNT()/SUM() 等聚合结果过滤分组",
        "ORDER BY 在 SELECT 之后执行，可以使用 SELECT 中定义的列别名排序"
      ],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" role="img" aria-label="SQL 书写顺序与真实执行顺序流程图">
  <rect x="0" y="0" width="640" height="280" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">SQL 书写顺序 ≠ 执行顺序</text>
  <text x="616" y="28" text-anchor="end" font-size="11" fill="#475569" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">8 步走完，才轮到 SELECT 出场</text>

  <text x="30" y="54" font-size="11" font-weight="700" fill="#1d4ed8" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">① 你写 SQL 的顺序（书写顺序）</text>
  <rect x="30" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="63" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">SELECT</text>
  <polygon points="97.5,76 97.5,86 102.5,81" fill="#64748b"/>
  <rect x="103.4" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="136.4" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">FROM</text>
  <polygon points="170.9,76 170.9,86 175.9,81" fill="#64748b"/>
  <rect x="176.8" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="209.8" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">JOIN</text>
  <polygon points="244.3,76 244.3,86 249.3,81" fill="#64748b"/>
  <rect x="250.2" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="283.2" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">WHERE</text>
  <polygon points="317.7,76 317.7,86 322.7,81" fill="#64748b"/>
  <rect x="323.6" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="356.6" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">GROUP BY</text>
  <polygon points="391.1,76 391.1,86 396.1,81" fill="#64748b"/>
  <rect x="397" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="430" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">HAVING</text>
  <polygon points="464.5,76 464.5,86 469.5,81" fill="#64748b"/>
  <rect x="470.4" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="503.4" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">ORDER BY</text>
  <polygon points="537.9,76 537.9,86 542.9,81" fill="#64748b"/>
  <rect x="543.8" y="64" width="66" height="34" rx="7" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.2"/>
  <text x="576.8" y="86" text-anchor="middle" font-size="10.5" fill="#1e3a8a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">LIMIT</text>

  <text x="30" y="126" font-size="11" font-weight="700" fill="#c2410c" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">② 数据库真实执行顺序（引擎执行）</text>
  <circle cx="63" cy="142" r="8" fill="#0f172a"/>
  <text x="63" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1</text>
  <rect x="30" y="154" width="66" height="34" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
  <text x="63" y="176" text-anchor="middle" font-size="10.5" fill="#78350f" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">FROM</text>
  <polygon points="97.5,166 97.5,176 102.5,171" fill="#64748b"/>
  <circle cx="136.4" cy="142" r="8" fill="#0f172a"/>
  <text x="136.4" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">2</text>
  <rect x="103.4" y="154" width="66" height="34" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
  <text x="136.4" y="176" text-anchor="middle" font-size="10.5" fill="#78350f" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">JOIN</text>
  <polygon points="170.9,166 170.9,176 175.9,171" fill="#64748b"/>
  <circle cx="209.8" cy="142" r="8" fill="#0f172a"/>
  <text x="209.8" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">3</text>
  <rect x="176.8" y="154" width="66" height="34" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
  <text x="209.8" y="176" text-anchor="middle" font-size="10.5" fill="#78350f" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">WHERE</text>
  <polygon points="244.3,166 244.3,176 249.3,171" fill="#64748b"/>
  <circle cx="283.2" cy="142" r="8" fill="#0f172a"/>
  <text x="283.2" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">4</text>
  <rect x="250.2" y="154" width="66" height="34" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
  <text x="283.2" y="176" text-anchor="middle" font-size="10.5" fill="#78350f" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">GROUP BY</text>
  <polygon points="317.7,166 317.7,176 322.7,171" fill="#64748b"/>
  <circle cx="356.6" cy="142" r="8" fill="#0f172a"/>
  <text x="356.6" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">5</text>
  <rect x="323.6" y="154" width="66" height="34" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
  <text x="356.6" y="176" text-anchor="middle" font-size="10.5" fill="#78350f" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">HAVING</text>
  <polygon points="391.1,166 391.1,176 396.1,171" fill="#64748b"/>
  <circle cx="430" cy="142" r="8" fill="#16a34a"/>
  <text x="430" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">6</text>
  <rect x="397" y="154" width="66" height="34" rx="7" fill="#bbf7d0" stroke="#16a34a" stroke-width="1.6"/>
  <text x="430" y="176" text-anchor="middle" font-size="10.5" font-weight="700" fill="#14532d" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">SELECT</text>
  <polygon points="464.5,166 464.5,176 469.5,171" fill="#64748b"/>
  <circle cx="503.4" cy="142" r="8" fill="#0f172a"/>
  <text x="503.4" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">7</text>
  <rect x="470.4" y="154" width="66" height="34" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
  <text x="503.4" y="176" text-anchor="middle" font-size="10.5" fill="#78350f" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">ORDER BY</text>
  <polygon points="537.9,166 537.9,176 542.9,171" fill="#64748b"/>
  <circle cx="576.8" cy="142" r="8" fill="#0f172a"/>
  <text x="576.8" y="145.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">8</text>
  <rect x="543.8" y="154" width="66" height="34" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.2"/>
  <text x="576.8" y="176" text-anchor="middle" font-size="10.5" fill="#78350f" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">LIMIT</text>

  <rect x="24" y="198" width="592" height="60" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <text x="36" y="217" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">① WHERE 在 SELECT 之前执行 → 不能用 SELECT 别名，也不能用 COUNT() 等聚合函数</text>
  <text x="36" y="235" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">② HAVING 在 GROUP BY 之后执行 → 可直接用 COUNT()/SUM() 过滤分组</text>
  <text x="36" y="253" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">③ ORDER BY 在 SELECT 之后执行 → 可按 SELECT 中定义的列别名排序</text>
</svg>`
    },
    {
      id: "pv-pandas-pipe",
      category: "pandas",
      title: "pandas 数据清洗 5 步标准流水线",
      subtitle: "读取探查 → 缺失填充 → 去重改型 → 异常过滤 + 重置索引 → 编码与 index=False 导出。",
      keyPoints: [
        "读取时先看 shape、head()、info() 与缺失值，Windows 中文 CSV 先试 encoding='gbk'",
        "缺失值按列类型填充：数值列用中位数抗偏态，类别列用众数，不要盲目 drop 丢样本",
        "先 drop_duplicates() 去重，再 astype 统一类型、pd.to_datetime 转日期",
        "异常值用 IQR 或 3σ 过滤后立刻 reset_index(drop=True)，防止后续 concat 行错位产生 NaN",
        "类别特征用 get_dummies 编码，to_csv(..., index=False) 导出并回读核对列名、行数、无 NaN"
      ],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" role="img" aria-label="pandas 数据清洗 5 步标准流水线图">
  <rect x="0" y="0" width="640" height="280" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="20" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">pandas 数据清洗 5 步标准流水线</text>
  <text x="620" y="28" text-anchor="end" font-size="11" fill="#475569" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">按顺序照抄，每步都打印 shape 自检</text>

  <!-- Step 1 -->
  <rect x="20" y="54" width="112" height="164" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <circle cx="42" cy="80" r="11" fill="#3b82f6"/>
  <text x="42" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1</text>
  <text x="59" y="85" font-size="11" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">读取探查</text>
  <text x="32" y="123" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">pd.read_csv()</text>
  <text x="32" y="143" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">encoding='gbk'</text>
  <text x="32" y="163" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">head() / info()</text>
  <text x="32" y="183" font-size="10" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">看 shape 与缺失</text>
  <text x="76" y="203" text-anchor="middle" font-size="9" font-weight="700" fill="#3b82f6" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">STEP 1</text>
  <polygon points="139,129 146,136 139,143" fill="#f97316"/>

  <!-- Step 2 -->
  <rect x="142" y="54" width="112" height="164" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <circle cx="164" cy="80" r="11" fill="#8b5cf6"/>
  <text x="164" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">2</text>
  <text x="181" y="85" font-size="11" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">缺失填充</text>
  <text x="154" y="123" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">isnull().sum()</text>
  <text x="154" y="143" font-size="10" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">数值 → 中位数</text>
  <text x="154" y="163" font-size="10" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">类别 → 众数</text>
  <text x="154" y="183" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">df.fillna(值)</text>
  <text x="198" y="203" text-anchor="middle" font-size="9" font-weight="700" fill="#8b5cf6" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">STEP 2</text>
  <polygon points="261,129 268,136 261,143" fill="#f97316"/>

  <!-- Step 3 -->
  <rect x="264" y="54" width="112" height="164" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <circle cx="286" cy="80" r="11" fill="#0ea5e9"/>
  <text x="286" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">3</text>
  <text x="303" y="85" font-size="11" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">去重改型</text>
  <text x="276" y="123" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">drop_duplicates</text>
  <text x="276" y="143" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">astype('int64')</text>
  <text x="276" y="163" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">to_datetime()</text>
  <text x="276" y="183" font-size="10" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">统一类型日期</text>
  <text x="320" y="203" text-anchor="middle" font-size="9" font-weight="700" fill="#0ea5e9" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">STEP 3</text>
  <polygon points="383,129 390,136 383,143" fill="#f97316"/>

  <!-- Step 4 -->
  <rect x="386" y="54" width="112" height="164" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <circle cx="408" cy="80" r="11" fill="#f97316"/>
  <text x="408" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">4</text>
  <text x="425" y="82" font-size="11" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">异常过滤</text>
  <text x="425" y="96" font-size="11" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">+ 重置索引</text>
  <text x="398" y="123" font-size="10" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">过滤 IQR / 3σ</text>
  <text x="398" y="143" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">df.reset_index(</text>
  <text x="398" y="163" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">drop=True)</text>
  <text x="398" y="183" font-size="10" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">防拼接行错位</text>
  <text x="442" y="203" text-anchor="middle" font-size="9" font-weight="700" fill="#f97316" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">STEP 4</text>
  <polygon points="505,129 512,136 505,143" fill="#f97316"/>

  <!-- Step 5 -->
  <rect x="508" y="54" width="112" height="164" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
  <circle cx="530" cy="80" r="11" fill="#16a34a"/>
  <text x="530" y="84" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">5</text>
  <text x="547" y="85" font-size="11" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">编码与导出</text>
  <text x="520" y="123" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">get_dummies()</text>
  <text x="520" y="143" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">to_csv(...,</text>
  <text x="520" y="163" font-size="9.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">index=False)</text>
  <text x="520" y="183" font-size="10" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">回读核对 shape</text>
  <text x="564" y="203" text-anchor="middle" font-size="9" font-weight="700" fill="#16a34a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">STEP 5</text>

  <!-- Bottom banner -->
  <rect x="20" y="228" width="600" height="36" rx="10" fill="#fff7ed" stroke="#f97316" stroke-width="1.2"/>
  <text x="32" y="251" font-size="11" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">铁律：每步打印 df.shape → 过滤异常后 reset_index(drop=True) → 导出必带 index=False 并回读验证</text>
</svg>`
    },
    {
      id: "pv-csv-trap",
      category: "pandas",
      title: "机考头号零分坑：to_csv 默认带 Unnamed: 0 索引列",
      subtitle: "to_csv 默认 index=True 会多写一列行号索引；加 index=False 才能得到与模板一致的干净 CSV。",
      keyPoints: [
        "to_csv 默认 index=True，会在第一列多出 Unnamed: 0 索引列，列数多 1 列直接判 0 分",
        "正确写法：to_csv('result.csv', index=False, encoding='utf-8')",
        "导出前逐字核对：文件名、列名与大小写、列顺序、行数、小数位数、无 NaN",
        "交卷前用 pd.read_csv 回读结果文件，确认 shape、columns 与 isnull().sum() 符合模板",
        "自动判分只认最终结果文件，代码思路正确但输出格式错误同样不得分"
      ],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" role="img" aria-label="to_csv 默认索引列与 index=False 正确格式对比图">
  <rect x="0" y="0" width="640" height="280" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">机考头号零分坑：to_csv 默认带索引列</text>
  <text x="616" y="28" text-anchor="end" font-size="11" font-weight="700" fill="#b91c1c" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">格式不对 = 直接 0 分</text>

  <!-- Wrong card -->
  <rect x="20" y="46" width="290" height="188" rx="12" fill="#fef2f2" stroke="#ef4444" stroke-width="1.5"/>
  <rect x="32" y="58" width="266" height="26" rx="6" fill="#fee2e2" stroke="#fca5a5" stroke-width="1"/>
  <text x="42" y="75" font-size="10.5" fill="#991b1b" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">✗ df.to_csv('result.csv')</text>

  <rect x="32" y="94" width="100" height="24" fill="#fee2e2" stroke="#fca5a5" stroke-width="1"/>
  <rect x="132" y="94" width="66" height="24" fill="#fee2e2" stroke="#fca5a5" stroke-width="1"/>
  <rect x="198" y="94" width="100" height="24" fill="#fee2e2" stroke="#fca5a5" stroke-width="1"/>
  <text x="82" y="110" text-anchor="middle" font-size="10" font-weight="700" fill="#991b1b" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">Unnamed: 0</text>
  <text x="165" y="110" text-anchor="middle" font-size="10.5" font-weight="700" fill="#991b1b" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">id</text>
  <text x="248" y="110" text-anchor="middle" font-size="10.5" font-weight="700" fill="#991b1b" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">pred</text>

  <rect x="32" y="118" width="100" height="24" fill="#fee2e2" stroke="#fecaca" stroke-width="1"/>
  <rect x="132" y="118" width="66" height="24" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
  <rect x="198" y="118" width="100" height="24" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
  <text x="82" y="134" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b91c1c" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0</text>
  <text x="165" y="134" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1001</text>
  <text x="248" y="134" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0.8732</text>

  <rect x="32" y="142" width="100" height="24" fill="#fee2e2" stroke="#fecaca" stroke-width="1"/>
  <rect x="132" y="142" width="66" height="24" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
  <rect x="198" y="142" width="100" height="24" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
  <text x="82" y="158" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b91c1c" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1</text>
  <text x="165" y="158" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1002</text>
  <text x="248" y="158" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0.2145</text>

  <rect x="32" y="166" width="100" height="24" fill="#fee2e2" stroke="#fecaca" stroke-width="1"/>
  <rect x="132" y="166" width="66" height="24" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
  <rect x="198" y="166" width="100" height="24" fill="#ffffff" stroke="#fecaca" stroke-width="1"/>
  <text x="82" y="182" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b91c1c" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">2</text>
  <text x="165" y="182" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1003</text>
  <text x="248" y="182" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0.6601</text>

  <text x="32" y="208" font-size="11" font-weight="700" fill="#b91c1c" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">多出 Unnamed: 0 索引列（列数 +1）</text>
  <text x="32" y="225" font-size="10.5" fill="#7f1d1d" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">列名 / 列数对不上模板 → 直接判 0 分</text>

  <!-- Correct card -->
  <rect x="330" y="46" width="290" height="188" rx="12" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.5"/>
  <rect x="342" y="58" width="266" height="26" rx="6" fill="#dcfce7" stroke="#86efac" stroke-width="1"/>
  <text x="352" y="75" font-size="10.5" fill="#166534" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">✓ df.to_csv('result.csv', index=False)</text>

  <rect x="375" y="94" width="90" height="24" fill="#dcfce7" stroke="#86efac" stroke-width="1"/>
  <rect x="465" y="94" width="110" height="24" fill="#dcfce7" stroke="#86efac" stroke-width="1"/>
  <text x="420" y="110" text-anchor="middle" font-size="10.5" font-weight="700" fill="#166534" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">id</text>
  <text x="520" y="110" text-anchor="middle" font-size="10.5" font-weight="700" fill="#166534" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">pred</text>

  <rect x="375" y="118" width="90" height="24" fill="#ffffff" stroke="#bbf7d0" stroke-width="1"/>
  <rect x="465" y="118" width="110" height="24" fill="#ffffff" stroke="#bbf7d0" stroke-width="1"/>
  <text x="420" y="134" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1001</text>
  <text x="520" y="134" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0.8732</text>

  <rect x="375" y="142" width="90" height="24" fill="#ffffff" stroke="#bbf7d0" stroke-width="1"/>
  <rect x="465" y="142" width="110" height="24" fill="#ffffff" stroke="#bbf7d0" stroke-width="1"/>
  <text x="420" y="158" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1002</text>
  <text x="520" y="158" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0.2145</text>

  <rect x="375" y="166" width="90" height="24" fill="#ffffff" stroke="#bbf7d0" stroke-width="1"/>
  <rect x="465" y="166" width="110" height="24" fill="#ffffff" stroke="#bbf7d0" stroke-width="1"/>
  <text x="420" y="182" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">1003</text>
  <text x="520" y="182" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0.6601</text>

  <text x="342" y="208" font-size="11" font-weight="700" fill="#166534" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">列名、列数、行数完全对齐模板</text>
  <text x="342" y="225" font-size="10.5" fill="#14532d" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">无额外索引列 → 格式分稳拿</text>

  <!-- Bottom banner -->
  <rect x="20" y="242" width="600" height="30" rx="8" fill="#fff7ed" stroke="#f97316" stroke-width="1.2"/>
  <text x="32" y="261" font-size="10.5" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">交卷前回读 result.csv 核对：文件名 / 列名大小写 / 列顺序 / 行数 / 小数位 / 编码 / 无 NaN</text>
</svg>`
    },
    {
      id: "pv-sklearn-leak",
      category: "sklearn",
      title: "scikit-learn 防数据泄露黄金数据流",
      subtitle: "先切分，再让训练集 fit_transform 学 μ/σ，测试集只 transform；严禁对全量数据先 fit。",
      keyPoints: [
        "先 train_test_split 切分，固定 random_state=42，分类任务加 stratify=y",
        "训练集用 fit_transform 学习 μ/σ 并完成转换；测试集只能用 transform 复用训练集的 μ/σ",
        "封装 Pipeline 后交叉验证自动在每折训练集内 fit，验证折不参与任何预处理参数估计",
        "红线：严禁先对全量 X 做 fit_transform、缺失填充或特征选择再切分，否则测试集信息泄露",
        "数据泄露会让本地验证分数虚高，但真实测试集或线上表现大幅下滑"
      ],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" role="img" aria-label="scikit-learn 防数据泄露黄金数据流图">
  <rect x="0" y="0" width="640" height="280" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">scikit-learn 防数据泄露黄金数据流</text>
  <text x="616" y="28" text-anchor="end" font-size="11" fill="#475569" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">先切分 → 再 fit → 只 transform</text>

  <!-- Raw data -->
  <rect x="20" y="90" width="96" height="68" rx="10" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
  <text x="68" y="118" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">原始数据</text>
  <text x="68" y="138" text-anchor="middle" font-size="11" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">X, y</text>
  <line x1="116" y1="124" x2="138" y2="124" stroke="#475569" stroke-width="2"/>
  <polygon points="138,118 138,130 146,124" fill="#475569"/>

  <!-- Split -->
  <rect x="146" y="90" width="132" height="68" rx="10" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.5"/>
  <text x="212" y="113" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">train_test_split</text>
  <text x="212" y="131" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">stratify=y</text>
  <text x="212" y="148" text-anchor="middle" font-size="10" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">random_state=42</text>

  <!-- Branch connector -->
  <line x1="278" y1="124" x2="294" y2="124" stroke="#475569" stroke-width="2"/>
  <line x1="294" y1="76" x2="294" y2="188" stroke="#475569" stroke-width="2"/>
  <line x1="294" y1="76" x2="308" y2="76" stroke="#475569" stroke-width="2"/>
  <polygon points="308,70 308,82 316,76" fill="#475569"/>
  <line x1="294" y1="188" x2="308" y2="188" stroke="#475569" stroke-width="2"/>
  <polygon points="308,182 308,194 316,188" fill="#475569"/>

  <!-- Train branch -->
  <rect x="316" y="44" width="132" height="64" rx="10" fill="#dcfce7" stroke="#16a34a" stroke-width="1.5"/>
  <text x="382" y="63" text-anchor="middle" font-size="11" font-weight="700" fill="#14532d" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">X_train 训练集</text>
  <text x="382" y="81" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">fit_transform()</text>
  <text x="382" y="99" text-anchor="middle" font-size="9.5" fill="#166534" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">学习 μ / σ 并转换</text>
  <line x1="448" y1="76" x2="470" y2="76" stroke="#475569" stroke-width="2"/>
  <polygon points="470,70 470,82 478,76" fill="#475569"/>

  <rect x="480" y="44" width="144" height="64" rx="10" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
  <text x="552" y="63" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">model.fit()</text>
  <text x="552" y="81" text-anchor="middle" font-size="9.5" fill="#0c4a6e" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">用缩放后的训练集训练</text>
  <text x="552" y="99" text-anchor="middle" font-size="9.5" fill="#0c4a6e" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">不接触测试集，防泄露</text>

  <!-- Test branch -->
  <rect x="316" y="156" width="132" height="64" rx="10" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
  <text x="382" y="176" text-anchor="middle" font-size="11" font-weight="700" fill="#78350f" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">X_test 测试集</text>
  <text x="382" y="194" text-anchor="middle" font-size="10.5" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">transform()</text>
  <text x="382" y="212" text-anchor="middle" font-size="9.5" fill="#92400e" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">仅用训练集的 μ/σ</text>
  <line x1="448" y1="188" x2="470" y2="188" stroke="#475569" stroke-width="2"/>
  <polygon points="470,182 470,194 478,188" fill="#475569"/>

  <rect x="480" y="156" width="144" height="64" rx="10" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
  <text x="552" y="176" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">model.predict()</text>
  <text x="552" y="194" text-anchor="middle" font-size="9.5" fill="#0c4a6e" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">在缩放后的测试集预测</text>
  <text x="552" y="212" text-anchor="middle" font-size="9.5" fill="#0c4a6e" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">输出预测结果 y_pred</text>

  <text x="600" y="138" text-anchor="end" font-size="10.5" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">训练集学 μ/σ，测试集只复用</text>

  <!-- Warning banner -->
  <rect x="20" y="230" width="600" height="36" rx="10" fill="#fef2f2" stroke="#ef4444" stroke-width="1.6"/>
  <text x="34" y="253" font-size="11" fill="#991b1b" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">红线：严禁先对全量 X 做 fit_transform 再切分 → 测试集信息泄露，分数虚高、线上翻车</text>
</svg>`
    },
    {
      id: "pv-exam-time",
      category: "exam",
      title: "120 分钟三级上机实操黄金时间分配时间轴",
      subtitle: "0-15m 审题读数据 → 15-45m SQL 稳拿分 → 45-85m pandas+sklearn 跑通基线 → 85-105m 调优提分 → 105-120m 终检。",
      keyPoints: [
        "0-15m：通读全部题目，圈出每题的文件名、列名、编码、小数位和输出模板",
        "15-45m：先做 SQL 题，联查与过滤聚合写完立刻核对列别名、输出列名与行数",
        "45-85m：完成 pandas 清洗 + sklearn 基线，先保存第一版符合模板的提交文件",
        "85-105m：在跑通基线上做特征、参数与交叉验证调优，不推翻已经拿到的格式分",
        "105-120m：终检文件名、列名、行数、无 NaN、index=False、小数位与编码"
      ],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" role="img" aria-label="120 分钟上机实操考场黄金时间分配时间轴">
  <rect x="0" y="0" width="640" height="280" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="24" y="28" font-size="16" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">120 分钟实操考场黄金时间分布</text>
  <text x="616" y="28" text-anchor="end" font-size="11" fill="#475569" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">先稳分 → 再提分 → 最后终检</text>

  <line x1="126" y1="52" x2="126" y2="248" stroke="#cbd5e1" stroke-width="3"/>

  <!-- 0-15m -->
  <text x="112" y="70" text-anchor="end" font-size="12" font-weight="700" fill="#1d4ed8" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">0-15m</text>
  <circle cx="126" cy="66" r="7" fill="#2563eb" stroke="#ffffff" stroke-width="2"/>
  <rect x="148" y="49" width="472" height="34" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
  <rect x="152" y="54" width="4" height="24" rx="2" fill="#2563eb"/>
  <text x="166" y="65" font-size="11.5" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">审题读数据</text>
  <text x="166" y="80" font-size="9.8" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">圈出每题的文件名、列名、编码、小数位；先看数据 shape 与缺失值</text>

  <!-- 15-45m -->
  <text x="112" y="112" text-anchor="end" font-size="12" font-weight="700" fill="#15803d" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">15-45m</text>
  <circle cx="126" cy="108" r="7" fill="#16a34a" stroke="#ffffff" stroke-width="2"/>
  <rect x="148" y="91" width="472" height="34" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
  <rect x="152" y="96" width="4" height="24" rx="2" fill="#16a34a"/>
  <text x="166" y="107" font-size="11.5" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">SQL 稳拿分</text>
  <text x="166" y="122" font-size="9.8" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">先做联查与过滤聚合，写完立刻核对列别名、输出列名与行数</text>

  <!-- 45-85m -->
  <text x="112" y="154" text-anchor="end" font-size="12" font-weight="700" fill="#c2410c" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">45-85m</text>
  <circle cx="126" cy="150" r="7" fill="#ea580c" stroke="#ffffff" stroke-width="2"/>
  <rect x="148" y="133" width="472" height="34" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
  <rect x="152" y="138" width="4" height="24" rx="2" fill="#ea580c"/>
  <text x="166" y="149" font-size="11.5" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">pandas + sklearn 跑通基线</text>
  <text x="166" y="164" font-size="9.8" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">清洗流水线 → 切分缩放建模 → 先保存第一版符合模板的提交文件</text>

  <!-- 85-105m -->
  <text x="112" y="196" text-anchor="end" font-size="12" font-weight="700" fill="#6d28d9" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">85-105m</text>
  <circle cx="126" cy="192" r="7" fill="#7c3aed" stroke="#ffffff" stroke-width="2"/>
  <rect x="148" y="175" width="472" height="34" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
  <rect x="152" y="180" width="4" height="24" rx="2" fill="#7c3aed"/>
  <text x="166" y="191" font-size="11.5" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">调优提分</text>
  <text x="166" y="206" font-size="9.8" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">特征工程、参数与交叉验证小步优化，不推翻已跑通的格式分</text>

  <!-- 105-120m -->
  <text x="112" y="238" text-anchor="end" font-size="12" font-weight="700" fill="#b91c1c" font-family="'Cascadia Mono', 'Consolas', 'Courier New', monospace">105-120m</text>
  <circle cx="126" cy="234" r="7" fill="#dc2626" stroke="#ffffff" stroke-width="2"/>
  <rect x="148" y="217" width="472" height="34" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
  <rect x="152" y="222" width="4" height="24" rx="2" fill="#dc2626"/>
  <text x="166" y="233" font-size="11.5" font-weight="700" fill="#0f172a" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">终检交卷</text>
  <text x="166" y="248" font-size="9.8" fill="#334155" font-family="'Microsoft YaHei', 'PingFang SC', 'Segoe UI', Arial, sans-serif">核对文件名、列名、行数、无 NaN、index=False、小数位与编码</text>
</svg>`
    }
  ];
})(typeof window !== "undefined" ? window : globalThis);
