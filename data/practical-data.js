/*
 * 上机实操专区全量内置数据
 * 三级 / 高级工上机实操：SQL + pandas + scikit-learn 模板库、自动判分防坑清单与 15 题代码填空默写
 * 所有内容挂载在 window.AI_PREP.practicalData，纯原生 JS、零外网、file:// 直接可用。
 */
(function (global) {
  "use strict";

  var AI_PREP = global.AI_PREP = global.AI_PREP || {};

  AI_PREP.practicalData = {
    /* =====================================================================
     * 1. overview：实操机考概况与提分策略
     * ===================================================================== */
    overview: {
      title: "上机实操机考概况",
      duration: "120 分钟",
      durationMinutes: 120,
      totalScore: 100,
      passScore: 60,
      passLine: "60 分及格（满分 100 分，考试时长 120 分钟）",
      format: "机考实操 + 自动判分：按考题要求读取数据、编写 SQL / Python 代码完成取数、清洗与建模，并把结果按指定文件名、列名、编码和精度要求保存为文件。",
      questionTypes: [
        {
          id: "sql",
          title: "SQL 业务取数与清洗",
          desc: "多表联查、分组聚合、子查询、CASE WHEN 条件分箱、空值处理与 Top N 排序；重点考察业务口径准确、别名规范与 NULL 逻辑。",
          weightHint: "通常 1~2 题"
        },
        {
          id: "pandas",
          title: "Python pandas 数据预处理",
          desc: "读取中文 CSV、缺失值分类型填充、重复值处理、IQR / 3σ 异常值过滤、特征构造、pd.cut 分箱、独热编码与结果文件安全导出。",
          weightHint: "通常 1~2 题"
        },
        {
          id: "sklearn",
          title: "scikit-learn 建模预测与结果文件输出",
          desc: "分层切分与防泄露缩放、分类 / 回归建模与评估、K 折交叉验证与网格搜索、按考题模板合并 id 与 pred 并导出 CSV。",
          weightHint: "通常 1~2 题"
        }
      ],
      coreStrategies: [
        {
          title: "先保基础分：让基础代码先跑通",
          detail: "按“读数据 → 预处理 / 统计 → 建模 → 导出”的骨架先写出最小可运行版本并成功保存结果文件，再回头优化特征、模型与精度；切忌卡在一个细节上导致整题 0 分。"
        },
        {
          title: "严格核对输出契约",
          detail: "交卷前逐字核对输出文件名、列名与大小写、列顺序、行数、无索引列、小数位数、CSV 编码；自动判分只认最终保存的结果文件，不认代码里的思路。"
        },
        {
          title: "防泄露 + 可复现",
          detail: "train_test_split 固定 random_state=42，分类切分加 stratify=y；StandardScaler 只在训练集 fit_transform，测试集只 transform；所有随机过程固定随机种子。"
        },
        {
          title: "预留最终复检时间",
          detail: "建议预留 10~15 分钟收尾：把已保存的 CSV 重新读回来，用 shape、head()、isnull().sum()、列名列表逐项验证，确认无 NaN、行数匹配、编码正确。"
        }
      ],
      timePlan: [
        { range: "0~10 分钟", action: "通读全部题目与输出要求，逐题记下文件名、列名、编码、小数位和提交格式清单。" },
        { range: "10~55 分钟", action: "优先完成 SQL 取数题与 pandas 清洗题，每完成一题立刻保存结果文件并回读校验。" },
        { range: "55~100 分钟", action: "完成 sklearn 建模预测题：切分 → 缩放 → 建模 → 评估 → 按模板导出预测结果。" },
        { range: "100~120 分钟", action: "全量复检：重跑脚本确认可复现，核对输出文件名 / 列名 / 行数 / NaN / 小数位 / 编码，清理临时文件。" }
      ],
      scoringReminder: "自动判分通常按结果文件逐列比对：格式错误（多索引列、列名大小写不符、文件名不对、NaN、行数不匹配）往往直接不得分，代码跑通之后一定要把格式细节当成第一优先级。"
    },

    /* =====================================================================
     * 2. templates：三大高频实操代码模板库（SQL 5 / pandas 5 / sklearn 5）
     * ===================================================================== */
    templates: [
      /* ------------------------------ SQL 5 套 ------------------------------ */
      {
        id: "tpl-sql-01",
        category: "sql",
        title: "多表联查：INNER JOIN / LEFT JOIN + AS 严格别名",
        scene: "查询用户订单数与消费总额：既要能只取有订单用户，也要能保留从未下单的全部用户。",
        code: `-- 写法 A：INNER JOIN 只保留两表都匹配上的用户（有订单的用户）
SELECT
    u.user_id         AS user_id,       -- 输出列名必须与考题要求一字不差
    u.user_name       AS user_name,
    COUNT(o.order_id) AS order_cnt,     -- COUNT(订单主键) 统计真实订单数
    COALESCE(SUM(o.amount), 0) AS total_amount
FROM users AS u                          -- 表起短别名，后续统一用 u / o
INNER JOIN orders AS o                   -- 只保留有匹配订单的用户
    ON u.user_id = o.user_id
WHERE o.status = 'paid'                  -- INNER JOIN 的右表过滤可放 WHERE
GROUP BY u.user_id, u.user_name          -- 非聚合列全部写入 GROUP BY
ORDER BY total_amount DESC;

-- 写法 B：LEFT JOIN 保留左表全部用户（含从未下单用户，订单数为 0）
SELECT
    u.user_id         AS user_id,
    u.user_name       AS user_name,
    COUNT(o.order_id) AS order_cnt,      -- 无订单时为 0；不要写成 COUNT(*)
    COALESCE(SUM(o.amount), 0) AS total_amount
FROM users AS u
LEFT JOIN orders AS o                    -- 左表 users 全部保留
    ON u.user_id = o.user_id
   AND o.status = 'paid'                 -- 右表过滤条件必须放 ON，不能放 WHERE
GROUP BY u.user_id, u.user_name
ORDER BY total_amount DESC, user_id ASC; -- 金额并列时补次级排序保证顺序稳定`,
        javaTip: "JOIN 像手写的关联查询；LEFT JOIN 像左表元素全保留的 left outer join，匹配不到用 null 占位。AS 就是给列 / 表起一个固定变量名，起了别名之后后续只能用别名。",
        examTrap: "① LEFT JOIN 后把右表条件 o.status='paid' 写进 WHERE，会把无订单用户过滤掉，LEFT JOIN 退化成 INNER JOIN；② COUNT(*) 会把无订单用户算成 1，必须 COUNT(o.order_id)；③ 非聚合列漏写进 GROUP BY 会报错或结果不确定；④ 同一列同名冲突时必须用 AS 明确输出列名。"
      },
      {
        id: "tpl-sql-02",
        category: "sql",
        title: "分组聚合：GROUP BY + HAVING 过滤聚合结果（对比 WHERE）",
        scene: "按城市统计已支付订单的订单数与总金额，只保留订单数不少于 5 且总金额超过 1000 的城市。",
        code: `SELECT
    city                    AS city,
    COUNT(order_id)         AS order_cnt,       -- 分组内订单数
    SUM(amount)             AS total_gmv,       -- 分组内总金额
    ROUND(AVG(amount), 2)   AS avg_order_amount
FROM orders
WHERE status = 'paid'                           -- WHERE：分组前过滤“行”，不能用聚合函数
  AND amount IS NOT NULL                        -- 过滤掉金额为空的行，避免 SUM 口径偏差
GROUP BY city                                   -- 按城市分组；非聚合列必须出现在 GROUP BY
HAVING COUNT(order_id) >= 5                     -- HAVING：分组后过滤“组”，可使用聚合函数
   AND SUM(amount) > 1000                        -- 建议写完整聚合表达式，不依赖别名兼容性
ORDER BY total_gmv DESC, city ASC;              -- 并列时补 city 保证结果顺序稳定`,
        javaTip: "WHERE 像 stream().filter() 在分组之前过滤每个元素；GROUP BY 像 Collectors.groupingBy；HAVING 像对分组后的 Map 再做一次过滤，可以直接用聚合结果判断。",
        examTrap: "① WHERE 中写 COUNT(*) / SUM(amount) 会直接报错，聚合过滤必须放 HAVING；② HAVING 引用 SELECT 别名在部分数据库 / 判题引擎不兼容，建议写完整聚合表达式；③ GROUP BY 漏掉 SELECT 中的非聚合列；④ NULL 值会被单独分成一组，合计前确认是否需要用 WHERE 排除 NULL。"
      },
      {
        id: "tpl-sql-03",
        category: "sql",
        title: "子查询与 WHERE IN / NOT IN（含 NULL 陷阱提醒）",
        scene: "找出下过已支付订单、且不在黑名单里的用户，并规避 NOT IN 遇到 NULL 查不出数据的坑。",
        code: `-- 1) WHERE IN：子查询必须只返回一列，建议先 DISTINCT 去重并排除 NULL
SELECT
    user_id,
    user_name
FROM users
WHERE user_id IN (
    SELECT DISTINCT user_id
    FROM orders
    WHERE status = 'paid'
      AND user_id IS NOT NULL
);

-- 2) NOT IN 的 NULL 陷阱：子查询结果只要含一个 NULL，整个 NOT IN 条件恒不成立，
--    可能一条数据都查不出来（三值逻辑：x NOT IN (..., NULL) 结果为 UNKNOWN）。
-- 错误写法示例（blacklist 表若存在 NULL 会踩坑）：
-- SELECT user_id
-- FROM users
-- WHERE user_id NOT IN (SELECT blacklist_user_id FROM blacklist);

-- 正确写法 A：子查询中显式排除 NULL
SELECT user_id
FROM users
WHERE user_id NOT IN (
    SELECT blacklist_user_id
    FROM blacklist
    WHERE blacklist_user_id IS NOT NULL
);

-- 正确写法 B（更推荐）：使用 NOT EXISTS，天然规避 NULL 问题
SELECT
    u.user_id,
    u.user_name
FROM users AS u
WHERE NOT EXISTS (
    SELECT 1
    FROM blacklist AS b
    WHERE b.blacklist_user_id = u.user_id
);

-- 3) 相关子查询常用写法：按用户找最近一笔已支付订单
SELECT
    o.user_id,
    o.order_id,
    o.amount
FROM orders AS o
WHERE o.status = 'paid'
  AND o.order_time = (
      SELECT MAX(o2.order_time)
      FROM orders AS o2
      WHERE o2.user_id = o.user_id
        AND o2.status = 'paid'
  );`,
        javaTip: "IN 像 collection.contains；NOT IN 遇到 null 就像集合里混进 null 导致判断整体失效，NOT EXISTS 更像显式的 for 循环逐个判空比较，语义最稳。",
        examTrap: "① NOT IN 子查询包含 NULL 时结果恒不成立（返回空集），务必加 IS NOT NULL 过滤或改用 NOT EXISTS；② 子查询返回多列会报错；③ IN / NOT IN 子查询没去重可能导致口径重复；④ 数据量大时 IN 子查询性能差，优先 EXISTS 或 JOIN 后 DISTINCT。"
      },
      {
        id: "tpl-sql-04",
        category: "sql",
        title: "CASE WHEN 条件分箱统计（高 / 中 / 低客群）",
        scene: "按用户累计消费金额划分高价值（≥5000）、中价值（1000~4999）、低价值（<1000）客群并统计人数与金额。",
        code: `WITH user_spend AS (                     -- 第一步：先按用户汇总已支付消费金额
    SELECT
        user_id,
        SUM(amount) AS total_amount
    FROM orders
    WHERE status = 'paid'
      AND amount IS NOT NULL
    GROUP BY user_id
),
segmented AS (                           -- 第二步：用 CASE WHEN 给每个用户打标签
    SELECT
        user_id,
        total_amount,
        CASE
            WHEN total_amount >= 5000 THEN '高价值'   -- 条件从上往下匹配，命中即停
            WHEN total_amount >= 1000 THEN '中价值'   -- 必须写在 >=5000 之后
            ELSE '低价值'                             -- ELSE 兜底，避免出现 NULL 分组
        END AS segment
    FROM user_spend
)
SELECT
    segment,
    COUNT(user_id)    AS user_cnt,       -- 各客群人数
    SUM(total_amount) AS segment_amount  -- 各客群消费总额
FROM segmented
GROUP BY segment
ORDER BY segment_amount DESC;`,
        javaTip: "CASE WHEN 像 Java 的 if / else if / else 表达式，从上到下命中即停；分箱条件顺序决定边界值归属。先 CTE 汇总再打标签，逻辑像拆成了两个方法，清晰且好排查。",
        examTrap: "① 条件顺序写反会把边界值分错档（先写 >=1000 再写 >=5000，高价值永远命中不到）；② 漏写 ELSE 时未命中记录变成 NULL 单独成组；③ CASE 结束必须写 END，且要 AS 起别名；④ GROUP BY 要复用同一个 CASE 表达式或像模板一样外层包一层子查询 / CTE，避免各数据库方言差异导致报错。"
      },
      {
        id: "tpl-sql-05",
        category: "sql",
        title: "空值判断 IS NULL / COALESCE 与排序 ORDER BY DESC LIMIT N",
        scene: "统计手机号缺失人数、把 NULL 兜底成默认值，并取出消费金额最高的 Top 10 用户。",
        code: `-- 1) 统一清洗：空字符串不是 NULL，需要先 TRIM 后转成 NULL（只读查询可用 CASE 表达式替代）
UPDATE users
SET phone = NULL
WHERE TRIM(phone) = '';

-- 2) 统计 phone 为空的人数：必须用 IS NULL
SELECT COUNT(*) AS null_phone_cnt
FROM users
WHERE phone IS NULL;                    -- 禁止写 phone = NULL，结果恒为空

-- 3) COALESCE：把 NULL 兜底成默认值，避免导出结果中出现空值
SELECT
    user_id,
    COALESCE(phone, '未知') AS phone,   -- phone 为 NULL 时返回 '未知'
    COALESCE(city, '未知')  AS city
FROM users;

-- 4) ORDER BY ... DESC LIMIT N：取消费金额最高的前 10 名用户
SELECT
    user_id,
    COALESCE(total_amount, 0) AS total_amount
FROM user_spend
ORDER BY total_amount DESC, user_id ASC -- 金额降序；金额相同时按 user_id 升序保证顺序稳定
LIMIT 10;                               -- 只保留前 10 行`,
        javaTip: "IS NULL 像专门的 == null 判空；= NULL 像用 equals(null) 永远不成立。COALESCE(a, b) 像 Optional.ofNullable(a).orElse(b)；ORDER BY DESC LIMIT 10 像 stream 排序后 limit(10)。",
        examTrap: "① phone = NULL / phone != NULL 永远不返回有效结果，只能用 IS NULL / IS NOT NULL；② 空字符串 '' 与空白串不等于 NULL，题面口径不清时先看样例数据；③ 金额并列时只写一个排序键可能导致 Top N 顺序不稳定，补次级排序键；④ 题目若禁止修改原表，不要执行 UPDATE，用 SELECT CASE WHEN TRIM(phone) = '' THEN NULL ELSE phone END 代替。"
      },

      /* ------------------------------ pandas 5 套 ------------------------------ */
      {
        id: "tpl-pandas-01",
        category: "pandas",
        title: "数据读取与探查：read_csv 编码 / info / isnull / describe",
        scene: "拿到考题 CSV 后第一步：正确读取中文文件，快速看清字段类型、缺失情况与分布。",
        code: `import pandas as pd

# 1) 读取中文 CSV：优先 utf-8，遇到 UnicodeDecodeError 再换 gbk / gb18030
try:
    df = pd.read_csv('data.csv', encoding='utf-8')
except UnicodeDecodeError:
    df = pd.read_csv('data.csv', encoding='gbk')

# 其他常见读取方式按题面切换：
# df = pd.read_excel('data.xlsx')
# df = pd.read_csv('data.csv', sep='\\t', encoding='utf-8')  # 制表符分隔

# 2) 结构探查：行数、列数、字段类型、非空数量
print('shape:', df.shape)
df.info()                                  # info() 直接打印，不能赋值给变量

# 3) 缺失值统计：按列查看缺失数量与占比
print(df.isnull().sum())
print((df.isnull().mean() * 100).round(2))

# 4) 数值列描述性统计：count / mean / std / min / 四分位 / max
print(df.describe())

# 5) 抽样查看数据与类别列取值
print(df.head())
for col in df.select_dtypes(include='object').columns:
    print(col, '类别数:', df[col].nunique(), '示例:', list(df[col].unique()[:10]))`,
        javaTip: "read_csv + info 像拿到一批数据后先看 schema 和空值；encoding 选错像用错字符集解码 byte[]，轻则乱码重则抛异常。先探查再动手，就像写业务前先看数据库表结构和脏数据。",
        examTrap: "① 编码选错直接抛 UnicodeDecodeError，utf-8 失败要切换 gbk；② info() 只打印不返回 DataFrame，写成 df = df.info() 会把 df 变成 None；③ describe() 默认只统计数值列，类别列要看 value_counts() / nunique()；④ 若 CSV 没有表头，需要加 header=None 并自行设置 columns，否则第一行数据会被当表头吃掉。"
      },
      {
        id: "tpl-pandas-02",
        category: "pandas",
        title: "缺失值分类型填充与 drop_duplicates 去重",
        scene: "收入字段右偏用中位数填充、城市类别用众数填充；同一 user_id 多条记录保留最后一条。",
        code: `import pandas as pd

df = pd.read_csv('user_data.csv', encoding='utf-8')

# 1) 数值型缺失：右偏 / 含极端值优先用中位数填充（比均值更稳健）
df['income'] = df['income'].fillna(df['income'].median())
df['age'] = df['age'].fillna(df['age'].median())

# 2) 类别型缺失：用众数填充；mode() 返回 Series，必须取 [0] 才是单个值
city_mode = df['city'].mode()[0]
df['city'] = df['city'].fillna(city_mode)

# 其他兜底写法：按业务含义填“未知”或按分组统计值填充
# df['city'] = df['city'].fillna('未知')
# df['income'] = df.groupby('city')['income'].transform(lambda s: s.fillna(s.median()))

# 3) 去重：同一 user_id 只保留最后一条记录（keep='last'），并重置索引
df = df.sort_values('updated_at')              # 若“最后一条”按时间口径，先按时间升序排序
df = df.drop_duplicates(subset=['user_id'], keep='last')
df = df.reset_index(drop=True)                 # 删行后重置索引，避免后续 concat 对不齐

# 4) 复核：确认缺失值已处理、行数符合预期
print(df.isnull().sum())
print('shape:', df.shape)`,
        javaTip: "fillna 像给集合里的 null 统一补默认值；中位数 / 众数像先统计再批量回填；drop_duplicates(subset=['user_id'], keep='last') 像遍历时用 LinkedHashMap.put 按 key 覆盖，最终保留最后一条。",
        examTrap: "① mode() 返回的是 Series 不是标量，直接 fillna(df['city'].mode()) 可能出问题，必须 mode()[0]；② 连续数值用均值还是中位数看分布，右偏 / 有极端值选 median；③ keep='last' 的“最后”不一定等于最新，若题面按时间判定最新，先 sort_values 再 drop_duplicates；④ 删除重复行或过滤行后忘了 reset_index(drop=True)，后续赋值、concat 会因索引错位产生 NaN。"
      },
      {
        id: "tpl-pandas-03",
        category: "pandas",
        title: "异常值过滤：IQR 四分位距法与 3σ 法",
        scene: "对右偏收入字段用 IQR 过滤极端值，对近似正态的身高字段用 3σ 法则剔除异常样本。",
        code: `import pandas as pd
import numpy as np

df = pd.read_csv('data.csv', encoding='utf-8')

# 方法一：IQR 四分位距法（对偏态 / 长尾分布更稳健）
Q1 = df['income'].quantile(0.25)
Q3 = df['income'].quantile(0.75)
IQR = Q3 - Q1
lower_iqr = Q1 - 1.5 * IQR
upper_iqr = Q3 + 1.5 * IQR

mask_iqr = df['income'].between(lower_iqr, upper_iqr)  # 保留区间内的正常值
df_iqr = df[mask_iqr].copy().reset_index(drop=True)    # 过滤后必须重置索引

# 方法二：3σ 法（要求数据近似正态分布）
mean = df['height'].mean()
std = df['height'].std()
lower_sigma = mean - 3 * std
upper_sigma = mean + 3 * std

mask_sigma = (df['height'] >= lower_sigma) & (df['height'] <= upper_sigma)
df_sigma = df[mask_sigma].copy().reset_index(drop=True)

print('过滤前:', df.shape)
print('IQR 过滤后:', df_iqr.shape)
print('3σ 过滤后:', df_sigma.shape)

# 异常值不一定删除：按题面也可能要求截断（盖帽）到边界
# df['income'] = df['income'].clip(lower=lower_iqr, upper=upper_iqr)`,
        javaTip: "IQR 像按分位数画两条警戒线，只留中间正常区间的元素；mask 就是 stream.filter；copy() 防止 SettingWithCopyWarning，reset_index(drop=True) 像重新从 0 编号，避免数组下标出现空洞。",
        examTrap: "① 偏态 / 长尾数据优先 IQR，3σ 以均值和标准差为基准，本身容易被极端值拉偏，要求近似正态；② 过滤删行后必须 reset_index(drop=True)，否则索引不连续导致后续赋值或 concat 错位；③ 测试集应复用训练集算出的上下界，不能各自重算；④ 题面说“处理异常值”不一定是删除，也可能是截断或单独标记，先看清输出行数要求。"
      },
      {
        id: "tpl-pandas-04",
        category: "pandas",
        title: "特征构造、分箱 pd.cut 与独热编码 pd.get_dummies",
        scene: "由消费金额构造客群分箱，并把城市、渠道、客群等类别特征转为模型可用的 0/1 数值列。",
        code: `import pandas as pd

df = pd.read_csv('data.csv', encoding='utf-8')

# 1) 特征构造：先明确业务含义，再做列运算（clip 防止分母为 0）
df['avg_monthly_amount'] = df['total_amount'] / df['active_months'].clip(lower=1)

# 时间字段拆解示例（按题面决定用不用）：
# df['order_dt'] = pd.to_datetime(df['order_time'])
# df['order_hour'] = df['order_dt'].dt.hour
# df['order_month'] = df['order_dt'].dt.month

# 2) 分箱 pd.cut：按金额阈值切成 低 / 中 / 高 三档
bins = [-float('inf'), 1000, 5000, float('inf')]
labels = ['低价值', '中价值', '高价值']
df['segment'] = pd.cut(df['total_amount'], bins=bins, labels=labels, right=False)
# right=False 表示左闭右开 [1000, 5000)：1000 归中价值，5000 归高价值

# 等频分箱示例（按分位数四等分）：
# df['income_level'] = pd.qcut(df['income'], q=4, labels=['Q1', 'Q2', 'Q3', 'Q4'])

# 3) 独热编码：类别列展开为 0/1；drop_first=True 去掉基准列防多重共线性，dtype=int 固定整数
df = pd.get_dummies(
    df,
    columns=['city', 'channel', 'segment'],
    drop_first=True,
    dtype=int
)

print(df.head())
print('shape:', df.shape)`,
        javaTip: "pd.cut 像写一段分段 if，把连续金额映射成枚举；pd.get_dummies 像把枚举字段展开成多个 int 标志位，drop_first=True 相当于只保留 k-1 个枚举并用基准列做参照。",
        examTrap: "① pd.cut 默认 right=True（左开右闭），边界值归属容易和题面不一致，需要时显式写 right=False 并核对边界；② pd.get_dummies 在新版 pandas 中默认输出 bool 而非 0/1，必须加 dtype=int；③ drop_first=True 会少生成一列，别写死列数；④ 独热编码通常只对类别列做，把 id 或连续数值列也编码会特征爆炸；⑤ 训练集与测试集独热后的列必须对齐，按题面要求统一用 get_dummies 或复用训练集列。"
      },
      {
        id: "tpl-pandas-05",
        category: "pandas",
        title: "安全导出结果文件：to_csv(index=False) + round(4) + 回读复检",
        scene: "所有处理完成后按考题文件名、列名、小数位与编码导出结果，避免格式细节导致自动判分丢分。",
        code: `import pandas as pd

# 假设 result 已按考题要求整理好列顺序、列名与行数
# 1) 浮点列统一保留考题要求的小数位（示例保留 4 位）
num_cols = result.select_dtypes(include='number').columns
result[num_cols] = result[num_cols].round(4)

# 2) 导出前强制校验：无缺失值、列名齐全、行数正确
assert not result.isnull().any().any(), '结果中存在缺失值，需先处理'
print('shape:', result.shape)
print('columns:', list(result.columns))

# 3) 安全导出：index=False 去掉无名索引列；中文编码按题面选 utf-8 / utf-8-sig / gbk
result.to_csv('result.csv', index=False, encoding='utf-8')
# Excel 打开中文乱码时可改用：encoding='utf-8-sig'
# 判分系统明确要求 GBK 时改用：encoding='gbk'

# 4) 保存后重新读取复检，确认落盘文件符合判分要求
check = pd.read_csv('result.csv', encoding='utf-8')
print('回读 shape:', check.shape)
print(check.head())`,
        javaTip: "to_csv(index=False) 就像序列化接口返回值时不要把内部自增序号也带出去；round(4) 像导出前统一用 BigDecimal 控制精度；回读复检就像写完文件立刻跑一条断言单测。",
        examTrap: "① 忘记 index=False 会产生 Unnamed: 0 索引列，列数多一列直接判错；② 文件名、列名、大小写、列顺序必须与考题一字不差；③ 编码读的时候 utf-8 写的时候 gbk（或反过来）没有按题面统一，中文可能乱码；④ 同一个文件多次 to_csv(mode='a') 追加会重复写表头；⑤ round 只改变数值，不保证字符串格式（如 0.50 可能显示 0.5），以题面要求为准。"
      },

      /* ------------------------------ sklearn 5 套 ------------------------------ */
      {
        id: "tpl-sklearn-01",
        category: "sklearn",
        title: "防泄露数据集切分与缩放：stratify + StandardScaler",
        scene: "分类建模第一步：按比例分层切分训练 / 测试集，并只用训练集统计量做标准化。",
        code: `import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

df = pd.read_csv('train.csv', encoding='utf-8')

# 1) 拆分特征 X 与标签 y（id 列不参与建模）
X = df.drop(columns=['id', 'label'])
y = df['label']

# 2) 分层切分：stratify=y 保持类别比例；random_state 固定保证每次运行结果可复现
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    stratify=y,          # 分类任务必加；回归任务不要加
    random_state=42
)

# 特征若含类别列，需在切分前或 Pipeline 中先编码为数值（如 pd.get_dummies）

# 3) 标准化：只在训练集 fit_transform，测试集只 transform，防止测试集信息泄露
scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)   # 用训练集均值 / 方差拟合并转换
X_test_scaled = scaler.transform(X_test)         # 复用训练集统计量，只转换

print('训练集缩放后:', X_train_scaled.shape)
print('测试集缩放后:', X_test_scaled.shape)`,
        javaTip: "train_test_split 像把数据按比例拆成训练集和测试集；fit 像在训练集上统计口径（比如接口平均耗时），transform 像用同一口径处理新数据。测试集再 fit 一次，就像拿考题答案提前调参，属于作弊。",
        examTrap: "① 测试集误用 fit_transform（或重新 new 一个 scaler 再 fit_transform）会造成数据泄露，且训练 / 测试缩放口径不一致；② 分类切分忘加 stratify=y，不平衡数据测试集可能几乎没有少数类；③ 回归任务加了 stratify=y 会报错；④ 不固定 random_state 会导致每次划分不同，判分结果不可复现；⑤ 先对全量数据缩放再切分，同样属于数据泄露。"
      },
      {
        id: "tpl-sklearn-02",
        category: "sklearn",
        title: "分类模型全流程：逻辑回归 / 随机森林 + 指标评估",
        scene: "二分类考题：训练模型、输出硬标签与正类概率，并计算报告、混淆矩阵、F1 与 ROC AUC。",
        code: `import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    classification_report, confusion_matrix, f1_score, roc_auc_score
)

df = pd.read_csv('train.csv', encoding='utf-8')

# 1) 特征与标签
X = df.drop(columns=['id', 'label'])
y = df['label']

# 2) 分层切分
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=42
)

# 3) 仅用训练集拟合标准化器
scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_test_scaled = scaler.transform(X_test)

# 4) 训练逻辑回归（类别不平衡时可加 class_weight='balanced'）
clf = LogisticRegression(max_iter=1000, class_weight='balanced', random_state=42)
clf.fit(X_train_scaled, y_train)

# 随机森林基线（可对比择优；随机森林对特征缩放不敏感）
# clf = RandomForestClassifier(n_estimators=200, class_weight='balanced', random_state=42)
# clf.fit(X_train_scaled, y_train)

# 5) 预测：predict 输出 0/1 硬标签；predict_proba 输出概率矩阵
y_pred = clf.predict(X_test_scaled)
y_proba = clf.predict_proba(X_test_scaled)[:, 1]   # 取正类（标签为 1）概率算 AUC

# 6) 评估指标
print('confusion_matrix:')
print(confusion_matrix(y_test, y_pred))
print('classification_report:')
print(classification_report(y_test, y_pred, zero_division=0))
print('f1:', round(f1_score(y_test, y_pred), 4))
print('roc_auc:', round(roc_auc_score(y_test, y_proba), 4))`,
        javaTip: "fit 像训练模型，predict 像返回通过 / 拒绝的硬标签，predict_proba 像返回置信度分数；算 AUC 必须用连续概率排序，就像风控区分能力要用评分而不是二值结果。",
        examTrap: "① 用 predict 的 0/1 硬标签算 roc_auc_score 会报错或结果失真，必须用 predict_proba(X_test)[:, 1]；② [:, 0] 是负类概率，取错会得到倒数 AUC；若标签不是 0/1 而是字符串，要先确认正类列位置（看 clf.classes_）；③ f1_score 默认正类为 1，标签编码要统一；④ 不要用测试集训练或调参；⑤ 报告里的 precision / recall / f1 与题面要求保留的小数位要一致。"
      },
      {
        id: "tpl-sklearn-03",
        category: "sklearn",
        title: "回归模型全流程：线性回归 / 随机森林回归 + MAE / MSE / R²",
        scene: "房价、销量等连续值预测题：训练回归模型并计算常见回归评估指标。",
        code: `import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

df = pd.read_csv('house.csv', encoding='utf-8')

# 1) 特征与目标（id 列不参与建模）
X = df.drop(columns=['id', 'price'])
y = df['price']

# 2) 回归切分不需要 stratify，固定 random_state 保证可复现
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42
)

# 3) 线性回归基线
reg = LinearRegression()
reg.fit(X_train, y_train)
y_pred = reg.predict(X_test)

# 随机森林回归（非线性更强，可与线性回归对比择优）
# reg = RandomForestRegressor(n_estimators=200, random_state=42)
# reg.fit(X_train, y_train)
# y_pred = reg.predict(X_test)

# 4) 回归指标：MAE / MSE / RMSE / R²
mae = mean_absolute_error(y_test, y_pred)
mse = mean_squared_error(y_test, y_pred)
rmse = np.sqrt(mse)                 # 兼容新版 sklearn：新版已移除 squared=False 参数
r2 = r2_score(y_test, y_pred)

print('MAE :', round(mae, 4))
print('MSE :', round(mse, 4))
print('RMSE:', round(rmse, 4))
print('R2  :', round(r2, 4))`,
        javaTip: "MAE 像平均绝对偏差；MSE 平方后放大异常误差；RMSE 开根号回到原量纲更直观；R² 像拟合优度，越接近 1 拟合越好。评估回归就像压测看平均误差和 P99，量纲不同指标不能直接混比。",
        examTrap: "① 新版 sklearn 已移除 mean_squared_error(..., squared=False)，写 RMSE 直接用 np.sqrt(mse) 最稳；② 回归任务不要加 stratify=y；③ 线性回归若含类别特征必须先编码，否则报错；④ 指标结果按题面要求输出文件名、列名和小数位，不要只打印到控制台；⑤ 特征量纲差异大时可做标准化，且只能 fit 训练集。"
      },
      {
        id: "tpl-sklearn-04",
        category: "sklearn",
        title: "K 折交叉验证与超参网格搜索：StratifiedKFold + GridSearchCV",
        scene: "在训练集内部做分层 K 折评估和网格调参，选出最优模型后再到测试集上评估一次。",
        code: `import pandas as pd
from sklearn.model_selection import (
    train_test_split, StratifiedKFold, cross_val_score, GridSearchCV
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score

df = pd.read_csv('train.csv', encoding='utf-8')
X = df.drop(columns=['id', 'label'])
y = df['label']

# 1) 先划出最终测试集，测试集全程不参与交叉验证与调参
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=42
)

# 2) 分层 K 折：分类任务用 StratifiedKFold，保持每折类别比例
skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

# 3) Pipeline 把缩放和模型绑在一起：每一折只在自己训练折上 fit，防止交叉验证数据泄露
pipe = Pipeline([
    ('scaler', StandardScaler()),
    ('clf', LogisticRegression(max_iter=1000, random_state=42))
])

scores = cross_val_score(pipe, X_train, y_train, cv=skf, scoring='f1')
print('cv f1:', round(scores.mean(), 4), '+-', round(scores.std(), 4))

# 4) 网格搜索：参数名格式是“Pipeline 步骤名 + 双下划线 + 参数名”
param_grid = {
    'clf__C': [0.1, 1.0, 10.0],
    'clf__class_weight': [None, 'balanced']
}
grid = GridSearchCV(
    estimator=pipe,
    param_grid=param_grid,
    cv=skf,
    scoring='f1',
    n_jobs=-1
)
grid.fit(X_train, y_train)

print('best_params:', grid.best_params_)
print('best_cv_score:', round(grid.best_score_, 4))

# 5) 用最优模型在测试集上评估
best_model = grid.best_estimator_
y_pred = best_model.predict(X_test)
print('test f1:', round(f1_score(y_test, y_pred), 4))`,
        javaTip: "StratifiedKFold 像分层抽样做多轮模拟考取平均分；GridSearchCV 像双层 for 循环遍历参数组合，每组都用交叉验证打分取最优；Pipeline 像把预处理和模型封装成一条责任链，避免每一步单独调用漏掉状态。",
        examTrap: "① GridSearchCV 参数名必须带步骤名和双下划线（如 clf__C），写成 C 会报错；② 用测试集做 cross_val_score 或 GridSearchCV 属于数据泄露，测试集只能最后评估一次；③ StratifiedKFold 必须 shuffle=True 才受 random_state 影响；④ 原始特征需缩放时要在 Pipeline 里做，不能先对全量数据缩放再做交叉验证；⑤ 题面若要求输出最优参数，注意参数值类型（如 None 和字符串 'balanced'）与输出格式。"
      },
      {
        id: "tpl-sklearn-05",
        category: "sklearn",
        title: "预测结果按考题模板导出：合并 id + pred，校验无 NaN 与 index=False",
        scene: "建模完成后按考题模板合并测试集 id 与预测值，校验行数与缺失值后输出提交 CSV。",
        code: `import pandas as pd

# 前提：已训练好模型 model，测试集文件为 test.csv，且训练 / 测试特征列一致
test_df = pd.read_csv('test.csv', encoding='utf-8')
train_df = pd.read_csv('train.csv', encoding='utf-8')

# 1) 按训练集特征顺序取列（排除 id 与标签列），保证预测特征对齐
feature_cols = [c for c in train_df.columns if c not in ['id', 'label']]
X_test = test_df[feature_cols].copy()

# 若训练时做了标准化 / 缺失值填充，这里必须复用同一个 scaler / 填充值，只做 transform
# X_test = scaler.transform(X_test)

# 2) 预测：保持与 test_df 原始行序一一对应，不要先排序、删行
pred = model.predict(X_test)
# 分类题若要求输出正类概率则改为：
# pred = model.predict_proba(X_test)[:, 1]

# 3) 按考题模板组装结果：列名、列顺序、大小写必须与要求一字不差
result = pd.DataFrame({
    'id': test_df['id'],
    'pred': pred
})
result['pred'] = result['pred'].round(4)   # 按题面要求保留小数位

# 4) 导出前强制校验：行数一致、id 无缺失、预测无 NaN、主键不重复
assert len(result) == len(test_df), '预测行数与测试集不一致'
assert result['id'].notnull().all(), 'id 列存在缺失'
assert not result['pred'].isnull().any(), '预测结果存在 NaN'
assert not result.duplicated(subset=['id']).any(), 'id 存在重复'

# 5) 安全导出并回读复检
result.to_csv('result.csv', index=False, encoding='utf-8')
check = pd.read_csv('result.csv', encoding='utf-8')
print('回读 shape:', check.shape)
print(check.head())`,
        javaTip: "导出结果就像写接口返回 DTO：字段名、字段顺序、行数必须严格符合契约；assert 就像接口入参校验，宁可在提交前报错，也不要悄悄导出错位结果。",
        examTrap: "① 预测结果含 NaN 多为测试集特征有缺失值未按训练同口径填充，或类别列独热后列对不齐；② 行数不匹配常见于测试集过滤 / 去重 / 排序后仍按原索引拼接；③ 导出忘写 index=False 多出索引列；④ id 与 pred 的对应关系必须保持测试集原始顺序，最稳的是直接用 test_df['id'] 与同顺序预测结果组装；⑤ 导出后务必回读检查列名和行数。"
      }
    ],

    /* =====================================================================
     * 3. checklist：12 条机考自动判分防坑红线
     * ===================================================================== */
    checklist: [
      {
        id: "chk-01",
        category: "格式",
        severity: "高危",
        title: "to_csv 必须写 index=False，禁止导出无名索引列",
        detail: "pandas 导出 CSV 默认 index=True，会把行号作为第一列写出，生成 Unnamed: 0 索引列，导致列数多一列、列名和列顺序全部对不上，自动判分直接判错。固定写成 df.to_csv('result.csv', index=False, encoding='utf-8')。"
      },
      {
        id: "chk-02",
        category: "格式",
        severity: "高危",
        title: "输出文件名、列名、大小写与列顺序一字不差",
        detail: "自动判分按题面契约读取文件：文件名、目录、列名大小写（如 user_id 与 user_ID 视为不同）、列顺序都要完全一致。交卷前把 list(result.columns) 与题面要求逐字比对，多余列（如中间特征、原表标签）必须 drop 掉。"
      },
      {
        id: "chk-03",
        category: "格式",
        severity: "高危",
        title: "中文 CSV 编码：读写统一，按题面选 utf-8 / utf-8-sig / gbk",
        detail: "读取中文 CSV 若 utf-8 报 UnicodeDecodeError，要切换 gbk / gb18030；写出时按题面要求选择 encoding='utf-8'（通用）、'utf-8-sig'（Excel 打开不乱码）或 'gbk'。读写编码不一致会导致回读乱码、列名匹配失败或数值解析出错。"
      },
      {
        id: "chk-04",
        category: "SQL",
        severity: "高危",
        title: "判断空值必须用 IS NULL / IS NOT NULL，不能写 = NULL",
        detail: "SQL 中 NULL 表示未知，任何与 NULL 的等值比较结果都是 UNKNOWN 而非 TRUE，WHERE phone = NULL 永远查不出数据，phone != NULL 同样无效。判断空值一律用 IS NULL / IS NOT NULL；需要展示默认值时用 COALESCE(col, '未知')。同时注意空字符串 '' 不是 NULL。"
      },
      {
        id: "chk-05",
        category: "SQL",
        severity: "必查",
        title: "WHERE 不能过滤聚合结果，GROUP BY 后必须用 HAVING",
        detail: "WHERE 在分组之前过滤原始行，不能使用 COUNT / SUM / AVG 等聚合函数；需要按分组统计值筛选（如订单数 >= 5、总金额 > 1000）必须写在 GROUP BY 之后的 HAVING 子句里。行级过滤放 WHERE 还能减少参与分组的数据量，两者分工不要混。"
      },
      {
        id: "chk-06",
        category: "sklearn",
        severity: "高危",
        title: "StandardScaler 测试集只能用 transform，严禁 fit_transform",
        detail: "训练集用 scaler.fit_transform(X_train) 计算并保存训练集均值 / 方差；测试集只能用 scaler.transform(X_test) 复用训练集统计量。对测试集再调用 fit_transform 会造成数据泄露、训练与测试缩放口径不一致，模型评估结果失真。"
      },
      {
        id: "chk-07",
        category: "sklearn",
        severity: "必查",
        title: "不平衡分类切分必须加 stratify=y，固定 random_state",
        detail: "正负样本比例悬殊时，普通随机切分可能让测试集里少数类极少甚至没有。分类任务 train_test_split 必须加 stratify=y 保持训练 / 测试类别比例一致，并固定 random_state=42 保证可复现；回归任务不要加 stratify。"
      },
      {
        id: "chk-08",
        category: "sklearn",
        severity: "高危",
        title: "预测结果不能含 NaN，行数与 id 顺序必须与测试集一致",
        detail: "导出前强制检查：len(result) == len(test_df)、id 无缺失无重复、pred 无 NaN、id 与预测值一一对应。常见根因是测试集特征有缺失未按训练集统计量填充、独热后列对不齐、过滤 / 排序后索引错位；最稳妥是直接用 test_df['id'] 与同顺序预测结果组装。"
      },
      {
        id: "chk-09",
        category: "格式",
        severity: "必查",
        title: "浮点数精度与四舍五入严格按题面要求",
        detail: "题面通常会明确“保留 2 位 / 4 位小数”或“四舍五入到小数点后几位”。导出前对数值列统一 round(4)（或题目要求位数）；注意 round 后 0.50 可能仍显示为 0.5，若判分严格要求格式化字符串需再确认题面；金额、概率、AUC 等指标的小数位要求最容易丢分。"
      },
      {
        id: "chk-10",
        category: "sklearn",
        severity: "必查",
        title: "所有随机过程固定 random_state，保证结果可复现",
        detail: "train_test_split、LogisticRegression、RandomForestClassifier、StratifiedKFold、GridSearchCV 等带随机性的 API 都要显式固定 random_state（如 42）。不固定会导致每次运行切分、初始化、结果都不同，重跑脚本无法复现，自动判分比对可能不稳定。"
      },
      {
        id: "chk-11",
        category: "pandas",
        severity: "必查",
        title: "删行或过滤后 reset_index(drop=True)，防止索引错位",
        detail: "dropna / 条件过滤 / 去重 / 异常值剔除后，原索引会保留不连续空洞。若直接拿结果列与另一张表或原表列做 concat、赋值，pandas 会按索引对齐，导致大量 NaN 或数据错位。删行后立刻 reset_index(drop=True)，需要拼接时优先按业务主键 merge / join 并校验行数。"
      },
      {
        id: "chk-12",
        category: "pandas",
        severity: "必查",
        title: "保存后必须回读结果文件，用 head() 和 shape 复检",
        detail: "交卷前用 pd.read_csv 重新读取已保存的 CSV，检查 shape 是否符合题面行数 / 列数要求、list(columns) 是否与列名一致、head() 数据是否正常、isnull().sum() 是否全为 0。不要只相信内存里的 DataFrame，也不要忘了确认文件确实写在题目指定路径。"
      }
    ],

    /* =====================================================================
     * 4. drills：15 道手机友好型“核心代码填空默写”闯关题（prac-q01 ~ prac-q15）
     * ===================================================================== */
    drills: [
      /* ------------------------------ SQL 5 题 ------------------------------ */
      {
        id: "prac-q01",
        category: "sql",
        tag: "IS NULL 判空",
        stem: "查询 users 表中 phone 字段为空的用户。下列 SQL 横线处应填入哪个条件？（　）",
        codeSnippet: "SELECT user_id, user_name\nFROM users\nWHERE phone ______;",
        options: [
          { key: "A", text: "= NULL" },
          { key: "B", text: "IS NOT NULL" },
          { key: "C", text: "IS NULL" },
          { key: "D", text: "!= NULL" }
        ],
        answer: ["C"],
        explanation: {
          core: "正确选项 C。SQL 中 NULL 表示“未知值”，用 =、!= 与 NULL 比较的结果是 UNKNOWN 而不是 TRUE，WHERE 只保留条件为 TRUE 的行，所以 phone = NULL 和 phone != NULL 都查不出有效数据。判断空值必须使用专用的 IS NULL / IS NOT NULL；想展示默认值可配合 COALESCE(phone, '未知')。",
          analogy: "就像 Java 里判断对象是否为空要用 obj == null，而不是调用 obj.equals(null)；用 equals 比较 null 引用本身还会直接抛空指针。SQL 的 IS NULL 就是专门给 NULL 准备的判空运算符。",
          pitfall: "① 写成 = NULL 或 != NULL；② 混淆 IS NULL 与 IS NOT NULL 方向；③ 忽略空字符串 '' 和空白串：phone = '   ' 并不是 NULL，题面要求“缺失”时可能需要先 TRIM 再判断或用 CASE 转 NULL。",
          mnemonic: "NULL 不做等值比，判空只认 IS NULL。"
        }
      },
      {
        id: "prac-q02",
        category: "sql",
        tag: "HAVING 过滤聚合",
        stem: "按城市统计已支付订单数，且只保留订单数不少于 5 的城市。横线处应填入哪个关键字？（　）",
        codeSnippet: "SELECT city, COUNT(*) AS order_cnt\nFROM orders\nWHERE status = 'paid'\nGROUP BY city\n______ COUNT(*) >= 5;",
        options: [
          { key: "A", text: "WHERE" },
          { key: "B", text: "HAVING" },
          { key: "C", text: "AND" },
          { key: "D", text: "ORDER BY" }
        ],
        answer: ["B"],
        explanation: {
          core: "正确选项 B。SQL 执行顺序大致为 FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT。WHERE 在分组之前过滤原始行，不能使用 COUNT / SUM 等聚合函数；HAVING 在 GROUP BY 之后过滤分组，可以直接对聚合结果 COUNT(*) >= 5 做筛选。本句 WHERE status = 'paid' 完成行级过滤，HAVING 完成组级过滤。",
          analogy: "WHERE 像 Java Stream 里分组前的 filter()，逐个元素过滤；GROUP BY 像 Collectors.groupingBy；HAVING 像分组完成后对每个分组的统计结果再做一次过滤，当然可以使用 count / sum 这类聚合结果。",
          pitfall: "① 在 WHERE 里写 COUNT(*) >= 5 会直接语法 / 聚合报错；② HAVING 位置写到 GROUP BY 前面；③ HAVING 中引用 SELECT 别名（如 order_cnt）在部分数据库不兼容，建议写完整聚合表达式；④ 漏掉 WHERE 行的行级过滤条件。",
          mnemonic: "行过滤用 WHERE，组过滤用 HAVING；聚合条件不放 WHERE。"
        }
      },
      {
        id: "prac-q03",
        category: "sql",
        tag: "LEFT JOIN 保留左表",
        stem: "查询所有用户及其订单数，希望从未下单的用户也保留且订单数显示为 0。横线处应填入哪种连接？（　）",
        codeSnippet: "SELECT u.user_id, COUNT(o.order_id) AS order_cnt\nFROM users AS u\n______ orders AS o ON u.user_id = o.user_id\nGROUP BY u.user_id;",
        options: [
          { key: "A", text: "INNER JOIN" },
          { key: "B", text: "RIGHT JOIN" },
          { key: "C", text: "LEFT JOIN" },
          { key: "D", text: "CROSS JOIN" }
        ],
        answer: ["C"],
        explanation: {
          core: "正确选项 C。以 users 为左表，LEFT JOIN 会保留左表全部用户，右表 orders 匹配不到时用 NULL 补齐；配合 COUNT(o.order_id) 统计每个分组中非空的订单主键个数，无订单用户自然得到 0。INNER JOIN 会丢掉没有订单的用户；RIGHT JOIN 以右表 orders 为准，也会丢掉无订单用户；CROSS JOIN 是笛卡尔积，行数会爆炸。",
          analogy: "LEFT JOIN 就像遍历左表用户时逐个去订单表里查找：找到了就合并，找不到仍然保留该用户并把订单字段置空，相当于 Java Stream 的 left outer join，不是按右表来筛左表。",
          pitfall: "① 用 INNER JOIN 漏掉从未下单用户；② 用 COUNT(*) 代替 COUNT(o.order_id)，无订单用户会被算成 1 条；③ 把右表过滤条件（如 o.status = 'paid'）写进 WHERE 而不是 ON，会让 LEFT JOIN 退化成 INNER JOIN，无订单用户再次消失。",
          mnemonic: "保左用 LEFT JOIN，右表条件放 ON，计数只数右表主键。"
        }
      },
      {
        id: "prac-q04",
        category: "sql",
        tag: "AS 列别名",
        stem: "按城市统计已支付订单总金额，要求输出列名为 city_name 与 total_amount。横线处应填入哪个关键字？（　）",
        codeSnippet: "SELECT city ______ city_name, SUM(amount) AS total_amount\nFROM orders\nWHERE status = 'paid'\nGROUP BY city\nORDER BY total_amount DESC;",
        options: [
          { key: "A", text: "AS" },
          { key: "B", text: "IS" },
          { key: "C", text: "=" },
          { key: "D", text: "TO" }
        ],
        answer: ["A"],
        explanation: {
          core: "正确选项 A。SQL 中使用 AS 给列或表起别名：city AS city_name 会把输出列名改为 city_name，SUM(amount) AS total_amount 同理。自动判分通常按输出列名逐列比对，别名写错、漏写或大小写不一致都会导致列名不匹配。AS 在列别名中有的数据库可省略，但显式写 AS 最清晰规范。",
          analogy: "AS 就像 Java 里给变量或 DTO 字段起固定名字，后续代码和序列化都认这个名字；表别名 u、o 也一样，起了之后 SELECT、ON、GROUP BY 必须统一使用别名，不能混用原表名。",
          pitfall: "① 用 = 或 IS 当作列别名语法会报错；② 别名写错大小写或带空格未加引号，导致输出列名与考题不一致；③ 给表起别名后仍混用原表名引用列；④ ORDER BY 中使用聚合别名在部分 SQL 引擎支持，但最稳是写完整表达式或保证兼容性。",
          mnemonic: "列起别名写 AS，输出列名一字不差。"
        }
      },
      {
        id: "prac-q05",
        category: "sql",
        tag: "ORDER BY DESC LIMIT 10",
        stem: "从 user_spend 表取 total_amount 最高的前 10 名用户。横线处应填入哪个排序与截断子句？（　）",
        codeSnippet: "SELECT user_id, total_amount\nFROM user_spend\nORDER BY total_amount ______;",
        options: [
          { key: "A", text: "ASC LIMIT 10" },
          { key: "B", text: "ASC OFFSET 10" },
          { key: "C", text: "DESC OFFSET 10" },
          { key: "D", text: "DESC LIMIT 10" }
        ],
        answer: ["D"],
        explanation: {
          core: "正确选项 D。ORDER BY total_amount DESC 表示按金额从高到低降序排列，LIMIT 10 表示只保留排序后的前 10 行，二者组合才是“最高的前 10 名”。ASC 是从低到高取到的是最低的 10 名；OFFSET 10 是跳过前 10 行，与 LIMIT 语义不同。",
          analogy: "就像 Java 里 stream.sorted(Comparator.comparing(amount).reversed()).limit(10)，先按降序比较器排好序，再截取前 10 个元素。",
          pitfall: "① 只写 ORDER BY 忘了 LIMIT，返回全部行；② 写成 ASC 取成最低值；③ 把 LIMIT 10 误写成 OFFSET 10；④ 金额并列时没有次级排序键（如 user_id）导致 Top 10 边界顺序不稳定；⑤ 不同数据库取 Top N 语法不同（如 SQL Server 用 TOP），按题面数据库方言作答。",
          mnemonic: "取最大：DESC 降序配 LIMIT N；取最小：ASC 升序配 LIMIT N。"
        }
      },

      /* ------------------------------ pandas 5 题 ------------------------------ */
      {
        id: "prac-q06",
        category: "pandas",
        tag: "to_csv 导出",
        stem: "将结果 DataFrame result 导出为 result.csv，不能多出无名索引列，中文正常显示。横线处应填入哪个参数？（　）",
        codeSnippet: "result.to_csv('result.csv', ______, encoding='utf-8')",
        options: [
          { key: "A", text: "index=True" },
          { key: "B", text: "header=False" },
          { key: "C", text: "index=False" },
          { key: "D", text: "drop_index=True" }
        ],
        answer: ["C"],
        explanation: {
          core: "正确选项 C。pandas 的 to_csv 默认 index=True，会把 DataFrame 的索引（行号）作为第一列写出，读回来就是 Unnamed: 0 索引列，导致列数、列名与考题要求不符。必须显式写 index=False 去掉索引列；同时按题面保留 header=True（默认）以输出列名，并设置中文编码。",
          analogy: "就像 Java 序列化 JSON 给接口返回 DTO，只输出业务字段，不要把内部自增行号也一起序列化出去；index=False 就是只导出约定的字段。",
          pitfall: "① 漏写 index=False，结果多出 Unnamed: 0 列导致判分列数不符；② 写 header=False 把列名也删掉；③ drop_index 并不是 to_csv 的合法参数，会直接报错；④ 编码不符合题面（utf-8 / utf-8-sig / gbk）导致中文乱码；⑤ 导出后没有回读确认列名和 shape。",
          mnemonic: "导出 CSV 先加 index=False，再去核对列名和编码。"
        }
      },
      {
        id: "prac-q07",
        category: "pandas",
        tag: "中位数填充缺失",
        stem: "income 字段明显右偏且存在缺失值，要求用中位数填充缺失。横线处应填入哪个表达式？（　）",
        codeSnippet: "df['income'] = df['income'].fillna(______)",
        options: [
          { key: "A", text: "df['income'].mean()" },
          { key: "B", text: "df['income'].mode()" },
          { key: "C", text: "df['income'].mode()[0]" },
          { key: "D", text: "df['income'].median()" }
        ],
        answer: ["D"],
        explanation: {
          core: "正确选项 D。中位数由排序后的中间位置决定，对极端值不敏感，是右偏、含极端高值连续数值缺失填充的稳健选择。mean() 会被少数高消费用户拉高，不能代表典型水平；mode() 返回的是 Series（用于类别众数），且众数适合类别型字段，不适合连续型财富收入字段。",
          analogy: "就像看接口响应耗时：平均值容易被几个超慢请求拉爆，P50 中位数才代表大多数用户的真实体验；缺失的耗时用中位数补更稳健。",
          pitfall: "① 看到“数值型缺失”就固定选均值，忽略题干“右偏 / 极端值”关键词；② mode() 没取 [0] 返回 Series 导致 fillna 出问题；③ 把连续数值字段当类别用众数；④ 生产场景中填充统计量应只用训练集计算，再应用到测试集，避免泄露。",
          mnemonic: "偏态有极端，均值会跑偏；数值缺中位填，类别缺众数填。"
        }
      },
      {
        id: "prac-q08",
        category: "pandas",
        tag: "drop_duplicates 去重",
        stem: "同一 user_id 有多条记录，要求只保留最后出现的一条记录。横线处应填入哪个参数？（　）",
        codeSnippet: "df = df.drop_duplicates(subset=['user_id'], ______).reset_index(drop=True)",
        options: [
          { key: "A", text: "keep='first'" },
          { key: "B", text: "keep=False" },
          { key: "C", text: "keep='last'" },
          { key: "D", text: "keep=True" }
        ],
        answer: ["C"],
        explanation: {
          core: "正确选项 C。drop_duplicates 的 subset 指定按哪些列判重，keep 控制保留哪一条：keep='first' 保留第一次出现（默认行为），keep='last' 保留最后一次出现，keep=False 则把所有重复记录全部删除。题目要求“保留最后一条”，因此必须 keep='last'；末尾 reset_index(drop=True) 用来重置删行后的索引。",
          analogy: "就像用 LinkedHashMap 按 user_id 做 key 遍历记录，put 会不断用后来的值覆盖旧值，最终保留的就是最后一条；keep=False 则像把出现过两次以上的 key 整个移除。",
          pitfall: "① 忽略默认值 keep='first'，不写参数结果保留的是最早记录；② 把 keep=False 当“保留最后”导致重复用户全部消失；③ “最后一条”若题面按更新时间口径，应先按时间排序再 drop_duplicates；④ 去重后忘记 reset_index(drop=True)，索引不连续影响后续 concat / 赋值对齐。",
          mnemonic: "保留最早 first，保留最后 last；全都删掉用 False。"
        }
      },
      {
        id: "prac-q09",
        category: "pandas",
        tag: "类别众数填充",
        stem: "类别字段 city 存在缺失值，要求用众数（出现次数最多的城市）填充。横线处应填入哪个表达式？（　）",
        codeSnippet: "df['city'] = df['city'].fillna(______)",
        options: [
          { key: "A", text: "df['city'].mode()" },
          { key: "B", text: "df['city'].mode()[0]" },
          { key: "C", text: "df['city'].median()" },
          { key: "D", text: "df['city'].mean()" }
        ],
        answer: ["B"],
        explanation: {
          core: "正确选项 B。类别字段没有大小和数值均值概念，缺失填充应使用众数。pandas 的 mode() 返回按频次排序的 Series（可能有多个众数），必须用 mode()[0] 取出现次数最多的那个标量值，再传给 fillna 才能正确填充字符串类别列。median / mean 对字符串列会直接报错或返回 NaN。",
          analogy: "就像统计访客最多的城市作为默认城市来补缺，而不是把城市名拿去做平均；mode() 给出的是一个候选列表，[0] 就是票数最高的冠军。",
          pitfall: "① 直接写 mode() 返回 Series 而非标量，fillna 行为异常或报错；② 对类别列用 median() / mean()；③ 多个众数并列时 [0] 按字典序取第一个，若题面有业务优先级需额外指定；④ 填充前确认类别列没有大量空白字符串未清洗。",
          mnemonic: "类别缺失找众数，mode() 返回列表取 [0]。"
        }
      },
      {
        id: "prac-q10",
        category: "pandas",
        tag: "get_dummies 独热编码",
        stem: "把类别列 city 转为独热编码，要求去掉第一列避免多重共线性，并输出 0/1 整数。横线处应填入哪个参数组合？（　）",
        codeSnippet: "df = pd.get_dummies(df, columns=['city'], ______)",
        options: [
          { key: "A", text: "drop_first=False, dtype=float" },
          { key: "B", text: "drop_first=True, dtype=str" },
          { key: "C", text: "dummy_na=True, dtype=object" },
          { key: "D", text: "drop_first=True, dtype=int" }
        ],
        answer: ["D"],
        explanation: {
          core: "正确选项 D。pd.get_dummies 的 columns 指定要编码的类别列；drop_first=True 会为每个类别列少生成一列（把第一个类别作为基准参照），避免线性模型中的多重共线性；dtype=int 强制输出 0/1 整数，避免新版 pandas 默认返回布尔值或旧版返回 uint8 与题面要求不符。",
          analogy: "就像把枚举字段展开成多个开关标志位：城市有 3 个取值，本来需要 3 个开关，但知道前两个都是 0 就能推出第三个是 1，所以 drop_first=True 只保留 2 个开关，并用第一个取值做基准参照。",
          pitfall: "① 漏写 dtype=int，新版 pandas 输出 bool 类型，导出或比对 0/1 时容易不一致；② 忘写 drop_first=True 导致特征共线性、列数与题面不符；③ 把 id 或连续数值列也放进 columns 盲目编码导致特征爆炸；④ drop_first=True 会少一列，后续硬编码列名会 KeyError，应按题面确认保留哪些列。",
          mnemonic: "独热编码记三点：columns 指定列、drop_first 去基准、dtype=int 出 0/1。"
        }
      },

      /* ------------------------------ sklearn 5 题 ------------------------------ */
      {
        id: "prac-q11",
        category: "sklearn",
        tag: "测试集只 transform",
        stem: "用训练集拟合 StandardScaler 后，分别转换训练集和测试集，防止数据泄露。横线处应填入哪个调用？（　）",
        codeSnippet: "scaler = StandardScaler()\nX_train_scaled = scaler.fit_transform(X_train)\nX_test_scaled = ______",
        options: [
          { key: "A", text: "scaler.fit_transform(X_test)" },
          { key: "B", text: "scaler.transform(X_test)" },
          { key: "C", text: "StandardScaler().fit_transform(X_test)" },
          { key: "D", text: "X_test" }
        ],
        answer: ["B"],
        explanation: {
          core: "正确选项 B。StandardScaler 的 fit 会根据传入数据计算均值和标准差，transform 用已保存的统计量做换算。测试集必须只调用 scaler.transform(X_test)，复用训练集的均值 / 标准差完成与训练集一致的缩放；若在测试集上调用 fit_transform 或新建 scaler 重新拟合，就会把测试集分布信息泄露进预处理，且训练集与测试集缩放口径不一致，评估结果失真。",
          analogy: "就像线上风控模型用训练样本算出的阈值来给新用户打分；如果每来一批新用户就重新算一遍均值阈值，等于拿未来的数据调口径，线上结果和离线训练完全对不上。",
          pitfall: "① 对测试集调用 fit_transform，最常见的数据泄露错误；② 重新 new 一个 StandardScaler().fit_transform(X_test)，本质同样是重新拟合；③ 根本不对测试集做任何缩放（选 D），导致训练 / 测试特征量纲不一致；④ 先对全量数据 fit 再切分，也是数据泄露。",
          mnemonic: "训练集 fit_transform，测试集只 transform；fit 只能出现一次。"
        }
      },
      {
        id: "prac-q12",
        category: "sklearn",
        tag: "stratify 分层切分",
        stem: "分类数据正负样本比例约 1:9，划分训练集 / 测试集时要保持两者类别比例一致。横线处应填入哪个参数？（　）",
        codeSnippet: "X_train, X_test, y_train, y_test = train_test_split(\n    X, y, test_size=0.2, ______, random_state=42\n)",
        options: [
          { key: "A", text: "stratify=X" },
          { key: "B", text: "shuffle=False" },
          { key: "C", text: "stratify=y" },
          { key: "D", text: "class_weight='balanced'" }
        ],
        answer: ["C"],
        explanation: {
          core: "正确选项 C。train_test_split 的 stratify 参数接收分层依据（通常是标签 y），stratify=y 会让训练集和测试集中的各类别比例与原始数据保持一致，避免不平衡数据中少数类在测试集里过少甚至缺失。同时搭配 random_state=42 保证每次切分可复现。",
          analogy: "就像把 10% 的少数类样本均匀分到训练和测试两个桶里，每个桶都要保持 1:9 的正负比，而不是随机抓一把导致某个桶里几乎没有坏样本。",
          pitfall: "① 传成 stratify=X 会按特征列分层（不连续或多列直接报错），分层依据必须是标签 y；② shuffle=False 放弃随机打乱，若原始数据按时间或类别排序会造成严重偏差；③ class_weight='balanced' 是模型参数不是切分参数；④ 回归任务不要加 stratify；⑤ 还要同时固定 random_state。",
          mnemonic: "分类切分防失衡，stratify=y 不能忘。"
        }
      },
      {
        id: "prac-q13",
        category: "sklearn",
        tag: "predict_proba 取正类概率",
        stem: "要计算 ROC AUC，需要正类（标签为 1）的连续预测概率，而不是 0/1 硬标签。横线处应填入哪个调用？（　）",
        codeSnippet: "# model 为已训练好的二分类模型\n# 取正类概率用于计算 AUC\ny_proba = model.______",
        options: [
          { key: "A", text: "predict_proba(X_test)" },
          { key: "B", text: "predict_proba(X_test)[:, 1]" },
          { key: "C", text: "predict_proba(X_test)[:, 0]" },
          { key: "D", text: "predict(X_test)" }
        ],
        answer: ["B"],
        explanation: {
          core: "正确选项 B。predict_proba(X_test) 返回形状为 (n_samples, n_classes) 的概率矩阵，二分类时第 0 列是类别 0 的概率、第 1 列是类别 1 的概率。roc_auc_score 需要正类（标签 1）的连续概率作为打分，必须用 [:, 1] 取出正类概率列；我们也可以结合 model.classes_ 确认正类列位置。predict(X_test) 返回的是 0/1 硬标签，不能体现排序能力。",
          analogy: "就像风控模型给用户输出 0~1 的信用违约概率，AUC 衡量的是把坏用户排在前面的排序能力；如果只给“通过 / 拒绝”的 0/1 结果，就丢失了置信度信息，算不出真正的区分度。",
          pitfall: "① 忘记切片，直接把 n×2 概率矩阵传给 roc_auc_score 会报错；② 取成 [:, 0] 负类概率，得到的 AUC 会变成 1 - 正确 AUC；③ 用 predict() 的硬标签算 AUC，结果失真或报错；④ 标签为字符串时正类不一定是第 1 列，要先看 model.classes_；⑤ 若题目只要 AUC，不必额外把概率 round 成整数。",
          mnemonic: "predict 出硬标签，predict_proba 出概率；AUC 取 [:, 1] 正类列。"
        }
      },
      {
        id: "prac-q14",
        category: "sklearn",
        tag: "f1_score 评估",
        stem: "已得到测试集真实标签 y_test 与模型预测的 0/1 标签 y_pred，计算 F1 值。横线处应填入哪个调用？（　）",
        codeSnippet: "from sklearn.metrics import f1_score\n\nf1 = ______",
        options: [
          { key: "A", text: "accuracy_score(y_test, y_pred)" },
          { key: "B", text: "f1_score(y_pred, y_proba)" },
          { key: "C", text: "f1_score(y_test, y_proba)" },
          { key: "D", text: "f1_score(y_test, y_pred)" }
        ],
        answer: ["D"],
        explanation: {
          core: "正确选项 D。f1_score(y_true, y_pred) 接收真实标签与预测的硬标签，计算精确率与召回率的调和平均 F1 = 2PR / (P + R)，是不平衡分类中兼顾查准与查全的核心指标。accuracy_score 返回的是准确率，不是 F1；y_proba 是连续概率，不能直接传给 f1_score 当作类别标签，需要先按阈值转成 0/1。",
          analogy: "准确率像“所有样本中判对的比例”，在 99% 都是负样本时全猜负也能拿 99 分；F1 像同时考核“抓到的坏人有几个真坏（精确率）”和“真坏人里抓到了几个（召回率）”，对少数类更敏感。",
          pitfall: "① 用 accuracy_score 冒充 F1；② 把 predict_proba 的概率数组直接传给 f1_score；③ 参数顺序写反虽然二元 F1 可能数值相近，但语义上应保持 (y_true, y_pred)，多分类时更要注意；④ 默认 pos_label=1，若标签不是 0/1 要显式指定 pos_label 或 average 策略。",
          mnemonic: "F1 是精确率与召回率的调和平均，接硬标签 y_test 与 y_pred。"
        }
      },
      {
        id: "prac-q15",
        category: "sklearn",
        tag: "class_weight 类别加权",
        stem: "欺诈检测数据正负样本比例约 1:99，希望训练逻辑回归时按类别频率反比自动加权，提升少数类召回。横线处应填入哪个参数？（　）",
        codeSnippet: "model = LogisticRegression(______, max_iter=1000, random_state=42)\nmodel.fit(X_train, y_train)",
        options: [
          { key: "A", text: "class_weight=None" },
          { key: "B", text: "sample_weight='balanced'" },
          { key: "C", text: "class_weight='balanced'" },
          { key: "D", text: "stratify='balanced'" }
        ],
        answer: ["C"],
        explanation: {
          core: "正确选项 C。LogisticRegression 的 class_weight='balanced' 会按与类别频率成反比的权重自动调整损失函数，让少数类样本的误分代价更大，从而提升少数类召回，缓解类别不平衡。class_weight=None（默认）对所有样本一视同仁，模型容易偏向多数类。",
          analogy: "就像考试里 99 个普通题各占 1 分、只有 1 个压轴题；把压轴题分值加权放大后，模型才会真正花力气把这 1 个少数类判对，而不是全猜多数类混高分。",
          pitfall: "① sample_weight 是 fit() 的参数而不是 LogisticRegression 构造参数，写在构造里会报错；② stratify='balanced' 不是模型参数，stratify=y 只属于 train_test_split；③ class_weight=None 等于不处理不平衡；④ 随机森林同样支持 class_weight='balanced'，但不同模型参数名需查清；⑤ 加权可配合 stratification、适当阈值调整或重采样，单一手段未必最优。",
          mnemonic: "不平衡想提召回，模型参数写 class_weight='balanced'。"
        }
      }
    ]
  };
})(typeof window !== "undefined" ? window : globalThis);
