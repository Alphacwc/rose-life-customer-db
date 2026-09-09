/* ============================================================
 * data.js — 数据层（模块驱动，严格对齐 Excel 表头）
 * 每个 Excel 工作表 = 一个「模块」(MODULE)，模块含该表全部表头
 * 字段展示标签 = Excel 原文字（合并子表头用「父 — 子」显示）；
 * 内部 key = 稳定 id（m1_*..m7_*）；别名 aliases 用于导入模糊匹配
 * 学员记录：{ id, name, courseType, fields:{m1_*:..., m7_*:...}, createdAt, updatedAt }
 *
 * 模块权限（按课程类型）：
 *   courseMin='5980'  → 任何学员都可看/录入（模块 1~4）
 *   courseMin='39800' → 仅 39800 学员可见（模块 5~7，升级后解锁）
 * 全局对象：DB
 * ============================================================ */
const DB = (function () {
  const KEY = 'rose_life_students_v3';

  /* ---------------- 模块注册表（7 张表 = 7 个模块） ---------------- */
  const MODULES = {
    m1: {
      id: 'm1', sheet: '5980顾客登记表', title: '5980顾客登记表', courseMin: '5980',
      groups: [
        { title: '顾客登记', fields: [
          { key: 'm1_seq', label: '序号', type: 'text' },
          { key: 'm1_wechatDate', label: '加微信时间', type: 'date' },
          { key: 'm1_wxid', label: '微信号', type: 'text' },
          { key: 'm1_name', label: '姓名', type: 'text', required: true, nameField: true },
          { key: 'm1_comm1', label: '第一次沟通内容（需求/卡点/数据）', type: 'textarea' },
          { key: 'm1_comm2', label: '再次跟进内容（互动方式）资料/参观视频/好评视频', type: 'textarea' },
        ]},
        { title: '成交跟进', fields: [
          { key: 'm1_level', label: '顾客等级', type: 'select', options: ['A类客户（高意向）', 'B类客户（认可但犹豫）', 'C类客户（观望）'] },
          { key: 'm1_noreason', label: '未成交原因', type: 'text' },
          { key: 'm1_dealDate', label: '成交时间', type: 'date' },
          { key: 'm1_amount', label: '成交金额', type: 'number' },
          { key: 'm1_classDate', label: '上课时间', type: 'date' },
        ]},
        { title: '升单', layout: 'cards', fields: [
          { key: 'm1_upg_time', label: '升单 — 时间', type: 'text', aliases: ['时间', '升单时间', '升单-时间'] },
          { key: 'm1_upg_plan', label: '升单 — 方案', type: 'textarea', aliases: ['方案', '升单方案', '升单-方案'] },
          { key: 'm1_upg_tutor', label: '升单 — 助教', type: 'text', aliases: ['助教', '升单助教', '升单-助教'] },
          { key: 'm1_referrer', label: '老带新', type: 'text' },
        ]},
      ],
    },
    m2: {
      id: 'm2', sheet: '5980资料收集版本', title: '5980资料收集版本', courseMin: '5980',
      groups: [
        { title: '基础信息', fields: [
          { key: 'm2_seq', label: '序号', type: 'text' },
          { key: 'm2_name', label: '姓名', type: 'text', nameField: true },
          { key: 'm2_city', label: '城市', type: 'text' },
        ]},
        { title: '门店布局', layout: 'cards', fields: [
          { key: 'm2_area', label: '门店布局 — 面积', type: 'text', aliases: ['面积', '门店布局面积'] },
          { key: 'm2_rooms', label: '门店布局 — 房间数', type: 'text', aliases: ['房间数', '门店布局房间数'] },
        ]},
        { title: '经营概况', fields: [
          { key: 'm2_openYear', label: '开店年份', type: 'text' },
          { key: 'm2_decor', label: '装修/转型', type: 'text' },
          { key: 'm2_team', label: '团队人数', type: 'text' },
        ]},
        { title: '近三年数据盘点', layout: 'series', fields: [
          { key: 'm2_dates', label: '近三年数据盘点 — 日期', type: 'text', aliases: ['日期', '近三年日期'] },
          { key: 'm2_perf', label: '近三年数据盘点 — 业绩', type: 'text', aliases: ['业绩', '近三年业绩'], series: '业绩' },
          { key: 'm2_profit', label: '近三年数据盘点 — 利润', type: 'text', aliases: ['利润', '近三年利润'], series: '利润' },
        ]},
        { title: '客户盘点', layout: 'distribution', fields: [
          { key: 'm2_totalCust', label: '客户盘点 — 顾客总数', type: 'text', aliases: ['顾客总数', '客户盘点顾客总数'], dist: true },
          { key: 'm2_visit', label: '客户盘点 — 今年到店人数', type: 'text', aliases: ['今年到店人数'], dist: true },
          { key: 'm2_cs5k', label: '客户盘点 — 5000-1万', type: 'text', aliases: ['5000-1万'], dist: true },
          { key: 'm2_cs2w', label: '客户盘点 — 2万', type: 'text', aliases: ['2万'], dist: true },
          { key: 'm2_cs5w', label: '客户盘点 — 5万以上', type: 'text', aliases: ['5万以上'], dist: true },
          { key: 'm2_bigCust', label: '客户盘点 — 大客户', type: 'text', aliases: ['大客户'], dist: true },
        ]},
      ],
    },
    m3: {
      id: 'm3', sheet: '课程中', title: '课程中', courseMin: '5980',
      groups: [
        { title: '顾客每日总结表', layout: 'cards', fields: [
          { key: 'm3_name', label: '顾客姓名', type: 'text', nameField: true },
          { key: 'm3_learn1', label: '今天我学到了（几点收获）①', type: 'textarea' },
          { key: 'm3_learn2', label: '今天我学到了（几点收获）②', type: 'textarea' },
          { key: 'm3_case1', label: '我以前..（以前的案例）①', type: 'textarea' },
          { key: 'm3_case2', label: '我以前..（以前的案例）②', type: 'textarea' },
          { key: 'm3_action', label: '所以我要回去落地…(行动）', type: 'textarea' },
        ]},
      ],
    },
    m4: {
      id: 'm4', sheet: '课程顾客分析表', title: '课程顾客分析表', courseMin: '5980',
      groups: [
        { title: '基础信息', fields: [
          { key: 'm4_seq', label: '序号', type: 'text' },
          { key: 'm4_name', label: '姓名', type: 'text', nameField: true },
        ]},
        { title: '当前状态', layout: 'cards', fields: [
          { key: 'm4_state_high', label: '当前状态 — 高意向', type: 'text', aliases: ['高意向'] },
          { key: 'm4_state_consider', label: '当前状态 — 认可但考虑', type: 'text', aliases: ['认可但考虑'] },
          { key: 'm4_state_none', label: '当前状态 — 暂无需求', type: 'text', aliases: ['暂无需求'] },
        ]},
        { title: '最大痛点', layout: 'cards', fields: [
          { key: 'm4_pain_space', label: '最大痛点 — 空间', type: 'text', aliases: ['空间'] },
          { key: 'm4_pain_team', label: '最大痛点 — 团队', type: 'text', aliases: ['团队'] },
          { key: 'm4_pain_customer', label: '最大痛点 — 客户', type: 'text', aliases: ['客户'] },
          { key: 'm4_pain_profit', label: '最大痛点 — 盈利', type: 'text', aliases: ['盈利'] },
        ]},
        { title: '今日触达', layout: 'cards', fields: [
          { key: 'm4_touch_talk', label: '今日触达 — 聊了什么', type: 'textarea', aliases: ['聊了什么'] },
          { key: 'm4_touch_feedback', label: '今日触达 — 客户反馈', type: 'textarea', aliases: ['客户反馈'] },
        ]},
        { title: '明日动作', layout: 'cards', fields: [
          { key: 'm4_act_link', label: '明日动作 — 继续链接', type: 'textarea', aliases: ['继续链接'] },
          { key: 'm4_act_teacher', label: '明日动作 — 安排老师沟通', type: 'textarea', aliases: ['安排老师沟通'] },
          { key: 'm4_act_follow', label: '明日动作 — 重点跟进', type: 'textarea', aliases: ['重点跟进'] },
        ]},
      ],
    },
    m5: {
      id: 'm5', sheet: '系统资料收集', title: '系统资料收集', courseMin: '39800',
      groups: [
        { title: '学员信息', fields: [
          { key: 'm5_name', label: '顾客姓名', type: 'text', required: true, nameField: true },
        ]},
        { title: '门店基础经营数据', layout: 'series', fields: [
          { key: 'm5_perf2024', label: '2024年业绩', type: 'text', series: '业绩' },
          { key: 'm5_profit2024', label: '2024年利润', type: 'text', series: '利润' },
          { key: 'm5_perf2025', label: '2025年业绩', type: 'text', series: '业绩' },
          { key: 'm5_profit2025', label: '2025年利润', type: 'text', series: '利润' },
          { key: 'm5_perf2026', label: '2026年业绩', type: 'text', series: '业绩' },
          { key: 'm5_profit2026', label: '2026年利润', type: 'text', series: '利润' },
        ]},
        { title: '顾客资产盘点', layout: 'distribution', fields: [
          { key: 'm5_totalCustomers', label: '门店总顾客数量', type: 'text', dist: true },
          { key: 'm5_visit2025', label: '2025年到店顾客总数', type: 'text', dist: true },
          { key: 'm5_visit2026', label: '2026年至今到店顾客总数', type: 'text', dist: true },
          { key: 'm5_cs5k_1w', label: '年消费5000-1万元人数', type: 'text', dist: true },
          { key: 'm5_cs2w_plus', label: '年消费2万元以上人数', type: 'text', dist: true },
          { key: 'm5_bigSpender', label: '特殊大消费顾客', type: 'text', dist: true },
          { key: 'm5_annualAvg', label: '单人年均消费', type: 'text' },
        ]},
        { title: '门店项目与团队盘点', fields: [
          { key: 'm5_mainProject', label: '门店主营项目品牌/核心项目', type: 'text' },
          { key: 'm5_teamSize', label: '团队总人数', type: 'text' },
        ]},
        { title: '门店优劣势分析', layout: 'benchmark', fields: [
          { key: 'm5_strength', label: '门店核心优势', type: 'textarea' },
          { key: 'm5_weakness', label: '门店现存弱点', type: 'textarea' },
        ]},
        { title: '顾客与行业头部调研', layout: 'cards', fields: [
          { key: 'm5_lackCustomers', label: '门店目前缺客数量', type: 'text' },
          { key: 'm5_wantType', label: '想要引进的顾客类型', type: 'text' },
          { key: 'm5_localTop', label: '当地美业头部门店', type: 'text' },
          { key: 'm5_herStrength', label: '她的核心优势', type: 'textarea' },
          { key: 'm5_herWeakness', label: '她的门店弱势', type: 'textarea' },
          { key: 'm5_herProfit', label: '她的核心利润板块', type: 'textarea' },
        ]},
        { title: '全域资源盘点', layout: 'cards', fields: [
          { key: 'm5_resFriend', label: '朋友圈优质资源（职业/行业）', type: 'textarea' },
          { key: 'm5_resRelatives', label: '有生意资源的亲友（职业/行业）', type: 'textarea' },
          { key: 'm5_resCore', label: '高度认可你的核心顾客（职业/行业）', type: 'textarea' },
          { key: 'm5_resNearby', label: '周边3公里女性品类头部门店', type: 'text' },
          { key: 'm5_resHigh', label: '身边高身份圈层人脉（职业/行业）', type: 'textarea' },
        ]},
        { title: '个人初心与未来规划', fields: [
          { key: 'm5_futureLife', label: '10年后向往的生活状态', type: 'textarea' },
          { key: 'm5_favorite', label: '最喜欢做的事', type: 'textarea' },
          { key: 'm5_regret', label: '目前最遗憾的事', type: 'textarea' },
          { key: 'm5_growthStory', label: '创始人关键成长故事（从小到大，结婚，入行，关键时期，转折时期所有重要经历）', type: 'textarea' },
          { key: 'm5_futureStore', label: '最期待自己未来门店是什么样的，都有哪一些功能区', type: 'textarea' },
          { key: 'm5_coreCommunity', label: '门店3公里内核心小区，住哪一些人群', type: 'textarea' },
          { key: 'm5_communityHabit', label: '小区住户日常兴趣、生活习惯', type: 'textarea' },
          { key: 'm5_learningNeed', label: '本次学习诉求', type: 'textarea' },
        ]},
      ],
    },
    m6: {
      id: 'm6', sheet: '系统客户分析表', title: '系统客户分析表', courseMin: '39800',
      groups: [
        { title: '基础信息', fields: [
          { key: 'm6_seq', label: '序号', type: 'text' },
          { key: 'm6_name', label: '姓名', type: 'text', nameField: true },
          { key: 'm6_painpoint', label: '目前经营卡点', type: 'textarea' },
        ]},
        { title: '课程收获', layout: 'steps', fields: [
          { key: 'm6_gain1', label: '课程收获 — Day1', type: 'textarea', aliases: ['Day1'] },
          { key: 'm6_gain2', label: '课程收获 — Day2', type: 'textarea', aliases: ['Day2'] },
          { key: 'm6_gain3', label: '课程收获 — Day3', type: 'textarea', aliases: ['Day3'] },
          { key: 'm6_gain4', label: '课程收获 — Day4', type: 'textarea', aliases: ['Day4'] },
        ]},
        { title: '作业完成', layout: 'steps', fields: [
          { key: 'm6_hw1', label: '作业完成 — Day1', type: 'textarea', aliases: ['Day1'] },
          { key: 'm6_hw2', label: '作业完成 — Day2', type: 'textarea', aliases: ['Day2'] },
          { key: 'm6_hw3', label: '作业完成 — Day3', type: 'textarea', aliases: ['Day3'] },
          { key: 'm6_hw4', label: '作业完成 — Day4', type: 'textarea', aliases: ['Day4'] },
        ]},
        { title: '总结', fields: [
          { key: 'm6_custGain', label: '客户的收获', type: 'textarea' },
          { key: 'm6_follow', label: '跟进重点', type: 'textarea' },
        ]},
      ],
    },
    m7: {
      id: 'm7', sheet: '课后回访', title: '课后回访', courseMin: '39800',
      groups: [
        { title: '学员课后回访', layout: 'chain', fields: [
          { key: 'm7_name', label: '顾客姓名', type: 'text', nameField: true },
          { key: 'm7_date', label: '回访日期', type: 'date' },
          { key: 'm7_done', label: '客户完成动作', type: 'textarea' },
          { key: 'm7_problem', label: '遇到问题', type: 'textarea' },
          { key: 'm7_result', label: '拿到结果', type: 'textarea' },
          { key: 'm7_need', label: '客户需求', type: 'textarea' },
          { key: 'm7_upgrade', label: '升单', type: 'textarea' },
        ]},
      ],
    },
  };

  const MODULE_IDS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'];

  // 姓名解析优先级（避免 5980/39800 重名冲突，优先取主表姓名）
  const NAME_PRIORITY = ['m1', 'm5', 'm2', 'm4', 'm6', 'm7', 'm3'];

  // ---------- 工具：归一化（去空白/换行，用于表头匹配） ----------
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }

  function getModule(id) { return MODULES[id] || null; }
  function moduleBySheet(name) {
    const n = norm(name);
    for (const id of MODULE_IDS) {
      if (norm(MODULES[id].sheet) === n) return MODULES[id];
    }
    return null;
  }
  function moduleIds() { return MODULE_IDS.slice(); }

  // 模块全部字段（扁平，带 group 标题）
  function allModuleFields(modId) {
    const mod = MODULES[modId];
    if (!mod) return [];
    const out = [];
    mod.groups.forEach((g) => g.fields.forEach((f) => out.push(Object.assign({ group: g.title, modId }, f))));
    return out;
  }

  // 全部模块全部字段（用于导入全局匹配 / 模板）
  function allFields() {
    let out = [];
    MODULE_IDS.forEach((id) => { out = out.concat(allModuleFields(id)); });
    return out;
  }

  // 由 Excel 表头（任意）查找所属模块与 key（全局搜索，精确 label 或 alias）
  function resolveField(header) {
    const h = norm(header);
    if (!h) return null;
    for (const id of MODULE_IDS) {
      for (const f of allModuleFields(id)) {
        if (norm(f.label) === h) return { modId: id, key: f.key, field: f };
        if (f.aliases && f.aliases.some((a) => norm(a) === h)) return { modId: id, key: f.key, field: f };
      }
    }
    return null;
  }

  // key -> { modId, field }
  function keyInfo(key) {
    for (const id of MODULE_IDS) {
      const f = allModuleFields(id).find((x) => x.key === key);
      if (f) return { modId: id, field: f };
    }
    return null;
  }

  function keyToLabel(key) {
    const info = keyInfo(key);
    return info ? info.field.label : key;
  }

  // 某课程类型可见的模块（录入/查询权限）
  function visibleModuleIdsForCourse(courseType) {
    const ct = courseType === '39800' ? '39800' : '5980';
    return MODULE_IDS.filter((id) => MODULES[id].courseMin === '5980' || ct === '39800');
  }
  // 某学员可见的模块（基于其 courseType）
  function visibleModuleIds(student) {
    const ct = student && student.courseType === '39800' ? '39800' : '5980';
    return MODULE_IDS.filter((id) => MODULES[id].courseMin === '5980' || ct === '39800');
  }
  // 某学员被锁定（不可见）的模块
  function lockedModuleIds(student) {
    const ct = student && student.courseType === '39800' ? '39800' : '5980';
    if (ct === '39800') return [];
    return MODULE_IDS.filter((id) => MODULES[id].courseMin === '39800');
  }

  // 空白字段（覆盖指定模块）
  function blankFieldsForMods(modIds) {
    const obj = {};
    modIds.forEach((id) => allModuleFields(id).forEach((f) => { obj[f.key] = ''; }));
    return obj;
  }
  function blankFieldsForCourse(courseType) {
    return blankFieldsForMods(visibleModuleIdsForCourse(courseType));
  }

  // 从 fields 派生姓名（按优先级）
  function deriveName(fields) {
    for (const mid of NAME_PRIORITY) {
      const nf = allModuleFields(mid).find((f) => f.nameField);
      if (nf && fields[nf.key]) return String(fields[nf.key]).trim();
    }
    return '';
  }

  // ---------- 派生字段（供列表 / 统计 / 搜索使用） ----------
  function normalize(student) {
    const ct = student.courseType === '39800' ? '39800' : '5980';
    const f = student.fields || {};
    const name = deriveName(f);
    let level = '';
    let dealStatus;
    let amount;
    if (ct === '5980') {
      const lv = (f.m1_level || '').toString();
      level = lv.indexOf('A类') >= 0 ? 'A' : lv.indexOf('B类') >= 0 ? 'B' : lv.indexOf('C类') >= 0 ? 'C' : '';
      const hasDeal = (f.m1_amount != null && f.m1_amount !== '') || (f.m1_dealDate != null && f.m1_dealDate !== '');
      dealStatus = hasDeal ? '已成交' : '跟进中';
      amount = Number(f.m1_amount) || 0;
    } else {
      // 39800：同样从 m1_level 提取等级（该字段在导入/录入时均有值）
      const lv = (f.m1_level || '').toString();
      level = lv.indexOf('A类') >= 0 ? 'A' : lv.indexOf('B类') >= 0 ? 'B' : lv.indexOf('C类') >= 0 ? 'C' : '';
      dealStatus = '已成交';
      amount = 39800;
    }
    student.courseType = ct;
    student.name = name;
    student.level = level;
    student.dealStatus = dealStatus;
    student.amount = amount;
    student.wxid = (f.m1_wxid || '').toString();
    student.referrer = (f.m1_referrer || '-').toString();
    student.wechatDate = (f.m1_wechatDate || '').toString();
    student.classDate = (f.m1_classDate || '').toString();
    // 上课剩余次数（顶层属性，独立维护，不属于 Excel 表头）
    student.remainSessions = Math.max(0, Number(student.remainSessions) || 0);
    return student;
  }

  // 由 courseType + 部分字段 创建一个待入库记录（已 normalize，无 id）
  function create(courseType, partialFields) {
    const fields = blankFieldsForCourse(courseType);
    Object.keys(partialFields || {}).forEach((k) => { if (k in fields) fields[k] = partialFields[k]; });
    return normalize({ courseType, fields });
  }

  // ---------- 云存储层（替换 localStorage：本地缓存 + 云函数同步） ----------
  // 读操作同步取本地缓存（保证现有业务代码零改动）；
  // 写操作先更新本地缓存（UI 即时响应），再异步调用云函数同步到云端；
  // 启动/登录后调用 DB.init() 从云拉取全量数据填充缓存。
  // 依赖 window.Cloud（见 cloud.js）。若 Cloud 缺失或云不可用，自动回退本地种子。

  let cache = null;            // 学员缓存
  let ledgerCache = null;      // 流水缓存
  let leadCache = null;        // 客资缓存（独立模块，与 students 互不引用）
  let cloudReady = false;
  const Cloud = (typeof window !== 'undefined' && window.Cloud) ? window.Cloud : null;

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // 云函数返回的学员行 → 本地记录（fields 来自 profile JSONB）
  function rowToStudent(row) {
    const rec = {
      id: row.id,
      courseType: row.courseType === '39800' ? '39800' : '5980',
      fields: row.profile || {},
    };
    normalize(rec);
    rec.id = row.id;
    if (row.sessions != null) rec.remainSessions = Number(row.sessions) || 0;
    rec.createdAt = row.createdAt ? String(row.createdAt) : today();
    rec.updatedAt = row.updatedAt ? String(row.updatedAt) : today();
    rec.createdByName = row.created_by_name || row.createdByName || '';
    return rec;
  }
  // 云函数返回的流水行 → 本地记录
  function rowToLedger(row) {
    return {
      id: row.no,
      dbId: row.id,
      studentId: Number(row.student_id),
      type: row.type,
      date: row.date ? String(row.date).slice(0, 10) : (row.created_at ? String(row.created_at).slice(0, 10) : ''),
      content: row.content || '',
      amount: Number(row.amount) || 0,
      sessions: Number(row.sessions) || 0,
      category: row.category || '',
      project: row.project || '',
      payMethod: row.pay_method || '',
      activityCode: row.campaign_code || '',
      note: row.remark || '',
      operator: row.operator || '',
      operatorName: row.operator_name || row.operatorName || '',
      createdAt: row.created_at,
    };
  }

  // 云函数返回的客资行 → 本地记录
  function rowToLead(row) {
    return {
      id: row.id,
      wechatId: row.wechatId || row.wechat_id || '',
      name: row.name || '',
      phone: row.phone || '',
      tutor: row.tutor || '',
      status: row.status || '跟进中',
      createdBy: row.createdBy || row.created_by || '',
      createdAt: row.createdAt || row.created_at || '',
      updatedAt: row.updatedAt || row.updated_at || ''
    };
  }

  // 异步初始化：从云拉取全量数据（启动/登录后必须 await）
  async function init() {
    if (!Cloud) { cache = seed(); ledgerCache = seedLedger(); leadCache = seedLeads(); loadLogs(); return; }
    try {
      const [stuRes, ledRes, leadRes] = await Promise.all([
        Cloud.call('student_list', { full: true, pageSize: 200 }),
        Cloud.call('ledger_list', { pageSize: 200 }),
        Cloud.call('lead_list', {})
      ]);
      if (stuRes && stuRes.ok && Array.isArray(stuRes.list) && ledRes && ledRes.ok && Array.isArray(ledRes.list)) {
        cache = stuRes.list.map(rowToStudent);
        ledgerCache = ledRes.list.map(rowToLedger);
        cloudReady = true;
      } else {
        console.warn('[DB] 云返回异常，回退本地种子：', stuRes && stuRes.error, ledRes && ledRes.error);
        cache = seed(); ledgerCache = seedLedger();
      }
      // 客资表独立判断成败
      if (leadRes && leadRes.ok && Array.isArray(leadRes.list)) {
        leadCache = leadRes.list.map(rowToLead);
      } else {
        console.warn('[DB] 客资云返回异常，回退空集合：', leadRes && leadRes.error);
        leadCache = seedLeads();
      }
      loadLogs();
    } catch (e) {
      console.error('[DB] 云初始化失败，使用本地种子：', e);
      cache = seed(); ledgerCache = seedLedger(); leadCache = seedLeads(); loadLogs();
    }
  }

  function ensureCache() { if (!cache) cache = []; return cache; }
  function ensureLedger() { if (!ledgerCache) ledgerCache = []; return ledgerCache; }

  // 兼容整数 ID（本地/种子）和 UUID 字符串（云端）
  function nextId() {
    const list = ensureCache();
    if (!list.length) return 1;
    const maxNum = list.reduce((m, s) => { const n = parseInt(s.id, 10); return !isNaN(n) && n > m ? n : m; }, 0);
    if (maxNum > 0) return maxNum + 1;
    return 'local_' + Date.now();
  }
  function nextLedgerNo() {
    let max = 0;
    ensureLedger().forEach((r) => { const m = String(r.id || '').match(/GD(\d+)/); if (m) max = Math.max(max, parseInt(m[1], 10)); });
    return 'GD' + String(max + 1).padStart(4, '0');
  }

  function getAll() { return (cache || []).slice(); }
  function getById(id) { return (cache || []).find((s) => String(s.id) === String(id)) || null; }

  function seed() {
    const list = [];
    // 张美琳：5980 报名，升单为 39800 → 全模块可见
    list.push(normalize({
      courseType: '39800',
      remainSessions: 12,
      createdByName: '王校长',
      fields: {
        m1_seq: '1', m1_wechatDate: '2023-05-12', m1_wxid: 'zhangmeilin_888', m1_name: '张美琳',
        m1_comm1: '主动咨询，门店客流下滑，寻求拓客方案', m1_comm2: '发送门店案例视频，邀约到店',
        m1_level: 'A类客户（高意向）', m1_noreason: '', m1_dealDate: '2023-06-01', m1_amount: 5980, m1_classDate: '2023-07-10',
        m1_upg_time: '2024-03-15', m1_upg_plan: '升级 39800 系统课，搭建门店 SOP', m1_upg_tutor: '李娜', m1_referrer: '李芳',
        m2_seq: '1', m2_name: '张美琳', m2_city: '杭州', m2_area: '180㎡', m2_rooms: '6', m2_openYear: '2019', m2_decor: '轻奢风', m2_team: '12',
        m2_dates: '2021-2023', m2_perf: '¥280万', m2_profit: '¥84万', m2_totalCust: '420', m2_visit: '310', m2_cs5k: '180', m2_cs2w: '55', m2_cs5w: '20', m2_bigCust: '8',
        m3_name: '张美琳', m3_learn1: '系统课框架', m3_learn2: '客户分层方法', m3_case1: '老客复购案例', m3_case2: '异业合作案例', m3_action: '落地客户分层 SOP',
        m4_seq: '1', m4_name: '张美琳', m4_state_high: '✓', m4_pain_space: '✓', m4_touch_talk: '沟通门店动线', m4_act_link: '每周回访',
        m5_name: '张美琳',
        m5_perf2024: '¥320万', m5_profit2024: '¥96万', m5_perf2025: '¥360万', m5_profit2025: '¥112万', m5_perf2026: '¥400万', m5_profit2026: '¥128万',
        m5_totalCustomers: '512', m5_visit2025: '380', m5_visit2026: '296', m5_cs5k_1w: '210', m5_cs2w_plus: '64', m5_bigSpender: '12（年消费5万+）', m5_annualAvg: '¥7200',
        m5_mainProject: '皮肤管理 / 抗衰', m5_teamSize: '14',
        m5_strength: '品牌定位清晰，营销能力强', m5_weakness: '团队执行力待加强',
        m5_lackCustomers: '约 80 人', m5_wantType: '高净值宝妈', m5_localTop: 'XX美学', m5_herStrength: '服务细节到位', m5_herWeakness: '拓客模型未跑通', m5_herProfit: '会员卡项',
        m5_resFriend: '医生 2 / 律师 1', m5_resRelatives: '建材老板 1', m5_resCore: '美业协会会长', m5_resNearby: '高端瑜伽馆', m5_resHigh: '商会副会长',
        m5_futureLife: '有第二家分店，时间自由', m5_favorite: '旅行', m5_regret: '没早做品牌', m5_growthStory: '从美容师做到主理人', m5_futureStore: '科技感+自然疗愈功能区', m5_coreCommunity: '翡翠湾 / 中央公园', m5_communityHabit: '晨练、亲子', m5_learningNeed: '门店系统化运营',
        m6_seq: '1', m6_name: '张美琳', m6_painpoint: '新客增长乏力', m6_gain1: '理清经营模型', m6_gain2: '客户分层', m6_gain3: '私域打法', m6_gain4: '团队管理', m6_hw1: '完成客户盘点', m6_hw2: '写分层表', m6_hw3: '设计话术', m6_hw4: '复盘会', m6_custGain: '方向更清晰', m6_follow: '月度复盘',
        m7_name: '张美琳', m7_date: '2024-04-20', m7_done: '落地 SOP', m7_problem: '团队执行偏差', m7_result: '到店提升', m7_need: '陪跑', m7_upgrade: '续费增值包',
      },
    }));
    // 王芳：纯 5980（仅前 4 模块）
    list.push(normalize({
      courseType: '5980',
      remainSessions: 8,
      createdByName: '王芳',
      fields: {
        m1_seq: '2', m1_wechatDate: '2024-01-20', m1_wxid: 'wangfang_88', m1_name: '王芳',
        m1_comm1: '想提升门店业绩', m1_comm2: '参观同行动线，发好评视频',
        m1_level: 'B类客户（认可但犹豫）', m1_noreason: '对价格敏感', m1_dealDate: '2024-02-10', m1_amount: 5980, m1_classDate: '2024-03-05',
        m1_upg_time: '', m1_upg_plan: '', m1_upg_tutor: '', m1_referrer: '-',
        m2_seq: '2', m2_name: '王芳', m2_city: '成都', m2_area: '120㎡', m2_rooms: '4', m2_openYear: '2020', m2_decor: '简约', m2_team: '8',
        m2_dates: '2021-2023', m2_perf: '¥150万', m2_profit: '¥45万', m2_totalCust: '260', m2_visit: '190', m2_cs5k: '110', m2_cs2w: '30', m2_cs5w: '8', m2_bigCust: '3',
        m3_name: '王芳', m3_learn1: '沟通话术', m3_learn2: '成交技巧', m3_case1: '案例A', m3_case2: '案例B', m3_action: '练习话术',
        m4_seq: '2', m4_name: '王芳', m4_state_consider: '✓', m4_pain_customer: '✓', m4_touch_talk: '聊价格方案', m4_act_link: '周末回访',
      },
    }));
    // 李静：纯 5980
    list.push(normalize({
      courseType: '5980',
      remainSessions: 6,
      createdByName: '王芳',
      fields: {
        m1_seq: '3', m1_wechatDate: '2024-04-01', m1_wxid: 'lijing_66', m1_name: '李静',
        m1_comm1: '抖音来的新客，对系统课有兴趣', m1_comm2: '发送系统课大纲',
        m1_level: 'C类客户（观望）', m1_noreason: '还在对比', m1_dealDate: '', m1_amount: '', m1_classDate: '2024-05-15',
        m1_upg_time: '', m1_upg_plan: '', m1_upg_tutor: '', m1_referrer: '王芳',
        m2_seq: '3', m2_name: '李静', m2_city: '武汉', m2_area: '90㎡', m2_rooms: '3', m2_openYear: '2021', m2_decor: '温馨', m2_team: '5',
        m2_dates: '2022-2024', m2_perf: '¥90万', m2_profit: '¥27万', m2_totalCust: '160', m2_visit: '120', m2_cs5k: '70', m2_cs2w: '15', m2_cs5w: '4', m2_bigCust: '1',
        m3_name: '李静', m3_learn1: '门店定位', m3_learn2: '客户维护', m3_case1: '案例C', m3_case2: '案例D', m3_action: '做定位海报',
        m4_seq: '3', m4_name: '李静', m4_state_none: '✓', m4_pain_profit: '✓', m4_touch_talk: '聊盈利模型', m4_act_link: '下月回访',
      },
    }));
    // 赵晓彤：39800（全模块）
    list.push(normalize({
      courseType: '39800',
      remainSessions: 10,
      createdByName: '王校长',
      fields: {
        m1_seq: '4', m1_wechatDate: '2023-09-01', m1_wxid: 'zhaoxiaotong', m1_name: '赵晓彤',
        m1_comm1: '老客转介绍，直接报系统课', m1_comm2: '发系统课权益',
        m1_level: 'A类客户（高意向）', m1_noreason: '', m1_dealDate: '2023-09-20', m1_amount: 5980, m1_classDate: '2023-10-10',
        m1_upg_time: '2024-01-10', m1_upg_plan: '39800 系统课 + 供应链', m1_upg_tutor: '王琳', m1_referrer: '张美琳',
        m2_seq: '4', m2_name: '赵晓彤', m2_city: '南京', m2_area: '200㎡', m2_rooms: '7', m2_openYear: '2018', m2_decor: '法式', m2_team: '16',
        m2_dates: '2021-2023', m2_perf: '¥360万', m2_profit: '¥108万', m2_totalCust: '600', m2_visit: '450', m2_cs5k: '260', m2_cs2w: '80', m2_cs5w: '30', m2_bigCust: '15',
        m5_name: '赵晓彤',
        m5_perf2024: '¥360万', m5_profit2024: '¥108万', m5_perf2025: '¥400万', m5_profit2025: '¥124万', m5_perf2026: '¥440万', m5_profit2026: '¥140万',
        m5_totalCustomers: '600', m5_visit2025: '450', m5_visit2026: '360', m5_cs5k_1w: '260', m5_cs2w_plus: '80', m5_bigSpender: '15', m5_annualAvg: '¥7800',
        m5_mainProject: '皮肤管理 / 抗衰 / 美甲', m5_teamSize: '16',
        m5_strength: '会员体系成熟', m5_weakness: '线上获客弱',
        m5_lackCustomers: '约 100 人', m5_wantType: '白领女性', m5_localTop: 'XX名媛', m5_herStrength: '老客复购高', m5_herWeakness: '新客少', m5_herProfit: '套盒',
        m5_resFriend: '幼师 3', m5_resRelatives: '餐饮老板 1', m5_resCore: '老客 KOL', m5_resNearby: '高端女装店', m5_resHigh: '妇联成员',
        m5_futureLife: '稳定盈利、团队自治', m5_favorite: '插花', m5_regret: '没早做私域', m5_growthStory: '夫妻店做起', m5_futureStore: '自然系疗愈空间', m5_coreCommunity: '滨江壹号', m5_communityHabit: '下午茶、阅读', m5_learningNeed: '私域裂变',
        m6_seq: '2', m6_name: '赵晓彤', m6_painpoint: '线上引流弱', m6_gain1: '公域打法', m6_gain2: '私域承接', m6_gain3: '社群运营', m6_gain4: '转化设计', m6_hw1: '拍探店视频', m6_hw2: '建社群', m6_hw3: '做活动', m6_hw4: '复盘数据', m6_custGain: '有方法论', m6_follow: '双周复盘',
        m7_name: '赵晓彤', m7_date: '2024-02-15', m7_done: '建私域社群', m7_problem: '内容产出慢', m7_result: '社群活跃', m7_need: '内容模板', m7_upgrade: '年度顾问',
      },
    }));
    list.forEach((s, i) => { s.id = i + 1; s.createdAt = today(); s.updatedAt = today(); });
    return list;
  }

  // ---------- 学员写操作：本地缓存即时更新 + 云函数异步同步 ----------
  // 本地记录 → 云函数入参 record
  function toRecord(s) {
    const f = s.fields || {};
    return {
      name: s.name || (f.m1_name || ''),
      courseType: s.courseType || '5980',
      wechatId: (f.m1_wxid || '').toString(),
      phone: (f.m1_phone || '').toString(),
      level: (f.m1_level || '').toString(),
      sessions: Number(s.remainSessions) || 0,
      fields: f,
    };
  }
  // 安全异步同步（失败仅告警，不阻塞 UI）
  function syncStudent(fn, payload) {
    if (!Cloud) return;
    (async () => { try { await Cloud.call(fn, payload); } catch (e) { console.error('[DB] ' + fn + ' 同步失败', e); } })();
  }

  function add(student) {
    normalize(student);
    student.id = nextId();          // 本地临时 id，云返回真实 id 后回写
    student.createdAt = today();
    student.updatedAt = today();
    student.createdByName = (typeof Auth !== 'undefined' && Auth.username) ? Auth.username() : (student.createdByName || '');
    ensureCache().unshift(student);
    if (Cloud) {
      (async () => {
        try {
          const res = await Cloud.call('student_add', { record: toRecord(student) });
          if (res && res.ok && res.id) {
            const local = (cache || []).find((s) => s.id === student.id);
            if (local) local.id = res.id;
          }
        } catch (e) { console.error('[DB] student_add 同步失败', e); }
      })();
    }
    return student;
  }

  function update(id, patch) {
    const list = ensureCache();
    const idx = list.findIndex((s) => String(s.id) === String(id));
    if (idx >= 0) {
      const merged = Object.assign({}, list[idx], patch);
      if (patch.fields) merged.fields = Object.assign({}, list[idx].fields, patch.fields);
      normalize(merged);
      merged.updatedAt = today();
      list[idx] = merged;
      syncStudent('student_update', { id: String(merged.id), record: toRecord(merged) });
      return list[idx];
    }
    return null;
  }

  function remove(id) {
    const list = ensureCache();
    const idx = list.findIndex((s) => String(s.id) === String(id));
    if (idx >= 0) {
      const [removed] = list.splice(idx, 1);
      syncStudent('student_delete', { ids: [String(removed.id)] });
      return true;
    }
    return false;
  }

  // 仅移除本地缓存（不调云端），供"先云端后本地"模式使用
  function removeManyLocal(ids) {
    const set = new Set(ids.map((i) => String(i)));
    const before = ensureCache().length;
    cache = ensureCache().filter((s) => !set.has(String(s.id)));
    return before - cache.length;
  }

  function removeMany(ids) {
    const set = new Set(ids.map((i) => String(i)));
    const before = ensureCache().length;
    cache = ensureCache().filter((s) => !set.has(String(s.id)));
    syncStudent('student_delete', { ids: Array.from(set) });
    return before - cache.length;
  }

  // ---------- 客资表（leads）—— 独立模块，与 students 互不引用 ----------
  function ensureLeads() { if (!leadCache) leadCache = []; return leadCache; }

  // 全部客资（无任何过滤）
  function getAllLeads() { return (leadCache || []).slice(); }

  // 按 id 查找
  function getLeadById(id) { return (leadCache || []).find((l) => String(l.id) === String(id)) || null; }

  // 客户端筛选（云端已按 keyword/status/tutor 筛过；这里用于离线回退 / 二次过滤）
  function filterLeads(opts) {
    const o = opts || {};
    let list = getAllLeads();
    if (o.status) list = list.filter((l) => l.status === o.status);
    if (o.tutor)  list = list.filter((l) => l.tutor === o.tutor);
    if (o.keyword && o.keyword.trim()) {
      const kw = o.keyword.trim().toLowerCase();
      list = list.filter((l) =>
        (l.name || '').toLowerCase().includes(kw) ||
        (l.wechatId || '').toLowerCase().includes(kw) ||
        (l.phone || '').toLowerCase().includes(kw) ||
        (l.tutor || '').toLowerCase().includes(kw)
      );
    }
    return list;
  }

  // 安全异步同步（失败仅告警）
  function syncLead(fn, payload) {
    if (!Cloud) return;
    (async () => { try { await Cloud.call(fn, payload); } catch (e) { console.error('[DB] ' + fn + ' 同步失败', e); } })();
  }

  // 客户端预查重（仅查客资表本地缓存；UI 上 OR 检测与云端一致）
  function duplicateLeadLocal(record) {
    const wx = String(record.wechatId || '').trim();
    const ph = String(record.phone || '').trim();
    if (!wx && !ph) return null;
    const list = ensureLeads();
    // 排除同 id（编辑自己不算重复）
    const excludedId = record.id != null ? String(record.id) : null;
    for (const l of list) {
      if (excludedId && String(l.id) === excludedId) continue;
      if (wx && String(l.wechatId || '').trim() === wx) return l;
      if (ph && String(l.phone || '').trim() === ph) return l;
    }
    return null;
  }

  function addLead(record) {
    const now = today();
    const lead = {
      id: 'local_lead_' + Date.now(),
      wechatId: String(record.wechatId || '').trim(),
      name: String(record.name || '').trim(),
      phone: String(record.phone || '').trim(),
      tutor: String(record.tutor || '').trim(),
      status: '跟进中',
      createdBy: (typeof Auth !== 'undefined' && Auth.username) ? Auth.username() : '',
      createdAt: now,
      updatedAt: now
    };
    ensureLeads().unshift(lead);
    if (Cloud) {
      (async () => {
        try {
          const res = await Cloud.call('lead_add', { record: {
            wechatId: lead.wechatId, name: lead.name, phone: lead.phone, tutor: lead.tutor
          }});
          if (res && res.ok && res.id) {
            const local = (leadCache || []).find((x) => x.id === lead.id);
            if (local) local.id = res.id;
          } else if (res && res.duplicate) {
            // 云端查重命中：回滚本地新增，确保不会在前端留下假记录
            const local = (leadCache || []).find((x) => x.id === lead.id);
            if (local) leadCache = leadCache.filter((x) => x.id !== lead.id);
            // 暴露给调用方用于弹窗
            console.warn('[DB] lead_add 云端查重命中：', res.hit);
          }
        } catch (e) { console.error('[DB] lead_add 同步失败', e); }
      })();
    }
    return lead;
  }

  function updateLead(id, patch) {
    const list = ensureLeads();
    const idx = list.findIndex((l) => String(l.id) === String(id));
    if (idx < 0) return null;
    list[idx] = Object.assign({}, list[idx], patch, { updatedAt: today() });
    if (Cloud) {
      syncLead('lead_update', { id: String(list[idx].id), record: {
        wechatId: list[idx].wechatId, name: list[idx].name,
        phone: list[idx].phone, tutor: list[idx].tutor
      }});
    }
    return list[idx];
  }

  function updateLeadStatus(id, status) {
    if (!['跟进中', '已成交'].includes(status)) return null;
    const list = ensureLeads();
    const idx = list.findIndex((l) => String(l.id) === String(id));
    if (idx < 0) return null;
    list[idx].status = status;
    list[idx].updatedAt = today();
    if (Cloud) syncLead('lead_updateStatus', { id: String(list[idx].id), status });
    return list[idx];
  }

  function removeLead(id) {
    const list = ensureLeads();
    const idx = list.findIndex((l) => String(l.id) === String(id));
    if (idx < 0) return false;
    const [removed] = list.splice(idx, 1);
    if (removed && removed.id != null) syncLead('lead_delete', { ids: [String(removed.id)] });
    return true;
  }

  function removeLeadsLocal(ids) {
    const set = new Set(ids.map((i) => String(i)));
    const before = ensureLeads().length;
    leadCache = ensureLeads().filter((l) => !set.has(String(l.id)));
    return before - leadCache.length;
  }

  // 助教候选名单（用于顾客表 + 客资表的下拉/联想）
  // 合并：学员表"升单-助教" + 客资表已有助教，去重 + 去空
  function getTutorList() {
    const set = new Set();
    ensureCache().forEach((s) => {
      const t = s.fields && s.fields.m1_upg_tutor;
      if (t && String(t).trim()) set.add(String(t).trim());
    });
    ensureLeads().forEach((l) => {
      if (l.tutor && String(l.tutor).trim()) set.add(String(l.tutor).trim());
    });
    return Array.from(set);
  }

  function seedLeads() {
    return [
      { id: 'seed_lead_1', wechatId: 'wx_demo_001', name: '陈丽华', phone: '13900000001', tutor: '李娜',  status: '跟进中',  createdBy: '王校长', createdAt: '2026-09-01', updatedAt: '2026-09-01' },
      { id: 'seed_lead_2', wechatId: 'wx_demo_002', name: '孙雨晴', phone: '13900000002', tutor: '王琳',  status: '已成交',  createdBy: '王校长', createdAt: '2026-08-22', updatedAt: '2026-09-03' }
    ];
  }

  // 暴露给前端：把云端客资列表整批写入缓存（不触发云端写入）
  function replaceLeads(list) {
    leadCache = (list || []).map(rowToLead);
    return leadCache;
  }

  function replaceAll(list) {
    cache = list.map((s) => normalize(Object.assign({}, s)));
    // 云端全量替换：先清空再逐条写入（无批量接口，离线时跳过）
    if (Cloud) {
      (async () => {
        try {
          const existing = await Cloud.call('student_list', { pageSize: 200 });
          if (existing && existing.ok && Array.isArray(existing.list) && existing.list.length) {
            await Cloud.call('student_delete', { ids: existing.list.map((r) => r.id) });
          }
          cache.forEach((s) => syncStudent('student_add', { record: toRecord(s) }));
        } catch (e) { console.error('[DB] replaceAll 同步失败', e); }
      })();
    }
    return cache;
  }

  function reset() { cache = seed(); return cache; }

  // 设置课程类型（升级/降级）——解锁或收起对应模块
  function setCourseType(id, courseType) {
    const s = getById(id);
    if (!s) return null;
    const ct = courseType === '39800' ? '39800' : '5980';
    // 解锁 39800 模块时，补齐空白字段
    if (ct === '39800') {
      const blank = blankFieldsForMods(lockedModuleIds(s));
      s.fields = Object.assign({}, blank, s.fields);
    }
    s.courseType = ct;
    normalize(s);
    s.updatedAt = today();
    const list = ensureCache();
    const idx = list.findIndex((x) => String(x.id) === String(id));
    if (idx >= 0) {
      list[idx] = s;
      syncStudent('student_update', { id: String(s.id), record: toRecord(s) });
    }
    return s;
  }

  // 升单：5980 -> 39800（姓名带入，m5-m7 补空白）
  function upgradeTo39800(id) { return setCourseType(id, '39800'); }

  function stats() {
    const list = ensureCache();
    const total = list.length;
    const a = list.filter((s) => s.level === 'A').length;
    const b = list.filter((s) => s.level === 'B').length;
    const c = list.filter((s) => s.level === 'C').length;
    const closed = list.filter((s) => s.dealStatus === '已成交').length;
    const following = list.filter((s) => s.dealStatus === '跟进中').length;
    const c5980 = list.filter((s) => s.courseType === '5980').length;
    const c39800 = list.filter((s) => s.courseType === '39800').length;
    return { total, a, b, c, closed, following, c5980, c39800 };
  }

  // ============================================================
  // 每日跟进日志（dailyLogs）— 关联学员，用于跟进日历
  // 结构: { id, studentId, date(YYYY-MM-DD), type, content, createdAt, updatedAt }
  // ============================================================
  const LOGS_KEY = 'rose_life_daily_logs_v1';
  let logCache = null;

  function nowTs() { return Date.now(); }
  function fmtDate(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function loadLogs() {
    if (logCache) return logCache;
    const raw = localStorage.getItem(LOGS_KEY);
    if (raw) {
      try { logCache = JSON.parse(raw); } catch (e) { logCache = null; }
    }
    if (!logCache || !Array.isArray(logCache) || logCache.length === 0) {
      logCache = seedLogs();
      saveLogs();
    }
    return logCache;
  }

  function saveLogs() { localStorage.setItem(LOGS_KEY, JSON.stringify(logCache)); }

  function nextLogId() {
    const list = loadLogs();
    return list.reduce((m, l) => Math.max(m, Number(l.id) || 0), 0) + 1;
  }

  function getLogsByStudent(studentId) {
    return loadLogs().filter((l) => Number(l.studentId) === Number(studentId));
  }

  function getLogsByDate(studentId, date) {
    return getLogsByStudent(studentId)
      .filter((l) => l.date === date)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }

  function getLogsInMonth(studentId, year, month) {
    const map = {};
    getLogsByStudent(studentId).forEach((l) => {
      const d = new Date(l.date);
      if (d.getFullYear() === year && (d.getMonth() + 1) === month) {
        (map[l.date] = map[l.date] || []).push(l);
      }
    });
    return map;
  }

  function addLog(studentId, partial) {
    const list = loadLogs();
    const log = Object.assign({
      id: nextLogId(),
      studentId: Number(studentId),
      date: today(),
      type: '微信沟通',
      content: '',
      createdAt: nowTs(),
      updatedAt: nowTs(),
    }, partial);
    log.studentId = Number(studentId);
    list.push(log);
    saveLogs();
    return log;
  }

  function updateLog(id, patch) {
    const list = loadLogs();
    const idx = list.findIndex((l) => Number(l.id) === Number(id));
    if (idx >= 0) {
      list[idx] = Object.assign({}, list[idx], patch, { updatedAt: nowTs() });
      saveLogs();
      return list[idx];
    }
    return null;
  }

  function removeLog(id) {
    const list = loadLogs();
    const idx = list.findIndex((l) => Number(l.id) === Number(id));
    if (idx >= 0) { list.splice(idx, 1); saveLogs(); return true; }
    return false;
  }

  function logStats(studentId) {
    const list = getLogsByStudent(studentId);
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth() + 1;
    const monthDates = new Set();
    list.forEach((l) => {
      const d = new Date(l.date);
      if (d.getFullYear() === y && (d.getMonth() + 1) === m) monthDates.add(l.date);
    });
    const monthCount = monthDates.size;
    const dateSet = new Set(list.map((l) => l.date));
    let streak = 0;
    const cursor = new Date();
    while (dateSet.has(fmtDate(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return { monthCount, streak };
  }

  function seedLogs() {
    const logs = [];
    let id = 1;
    const zhang = [
      ['2026-08-03', '微信沟通', '主动询问门店近期客流情况，发送拓客方案案例'],
      ['2026-08-05', '电话沟通', '沟通价格顾虑，约周末到店体验'],
      ['2026-08-07', '微信沟通', '主动询问门店近期客流情况，客户反馈周末到店率有所下滑，约定下周二发送拓客方案案例。'],
      ['2026-08-10', '到店接待', '到店体验，演示门店 SOP 系统的落地路径'],
      ['2026-08-12', '微信沟通', '发送系统课资料，客户表示认可'],
      ['2026-08-14', '电话沟通', '确认升单意向，安排助教对接'],
      ['2026-08-17', '微信沟通', '发送学员案例，答疑解惑'],
      ['2026-08-19', '到店接待', '二次到店，确定升单方案'],
      ['2026-08-21', '微信沟通', '跟进升单进度，客户无异议'],
      ['2026-08-24', '微信沟通', '确认 39800 系统课报名'],
      ['2026-08-26', '电话沟通', '对接开课时间，确认排期'],
      ['2026-08-28', '微信沟通', '发送课前准备清单'],
    ];
    zhang.forEach(([date, type, content]) => {
      logs.push({ id: id++, studentId: 1, date, type, content, createdAt: nowTs(), updatedAt: nowTs() });
    });
    return logs;
  }

  // ============================================================
  // 课程流水（ledger）— 关联学员，主数据源：消费总金额 + 剩余课时
  // 结构:
  //  { id:'GD0001', studentId, type:'purchase'|'adjust'|'init',
  //    date(YYYY-MM-DD), content, amount(Number 可正可负),
  //    sessions(Number 可正可负), category:'项目'|'套品'|'调整'|'初始',
  //    payMethod, activityCode, note, createdAt }
  // 消费总金额 = Σ amount；剩余课时 = Σ sessions（全部记录累加，含初始化）
  // ============================================================
  // 本地流水 → 云函数入参 record
  function toLedgerRecord(r) {
    return {
      studentId: Number(r.studentId),
      type: r.type || 'purchase',
      category: r.category || '',
      project: r.project || '',
      content: r.content || '',
      amount: Number(r.amount) || 0,
      sessions: Number(r.sessions) || 0,
      payMethod: r.payMethod || '',
      campaignCode: r.activityCode || '',
      remark: r.note || '',
      date: r.date || '',
    };
  }
  // 安全异步同步（失败仅告警，不阻塞 UI）
  function syncLedger(fn, payload) {
    if (!Cloud) return;
    (async () => { try { await Cloud.call(fn, payload); } catch (e) { console.error('[DB] ' + fn + ' 同步失败', e); } })();
  }
  // 流水缓存统一使用顶部声明的 ledgerCache（由 init() 从云拉取填充），本地不再用独立 KEY
  function loadLedger() { return ensureLedger(); }
  function saveLedger() { try { localStorage.setItem('rose_life_ledger_v1', JSON.stringify(ledgerCache || [])); } catch (e) {} }

  // 自增单号 GD + 4 位补零：实现见顶部云存储层 nextLedgerNo（基于 ledgerCache）

  // 从消费内容解析课时数（如「身体 x10」→ 10）
  function parseSessions(content) {
    if (!content) return 0;
    const m = String(content).match(/[xX]\s*(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }

  // 全部流水（不分学员），用于流水页总览
  function getAllLedger() { return loadLedger().slice(); }

  // 某学员的流水（按时间倒序）
  function getLedger(studentId) {
    return loadLedger()
      .filter((r) => Number(r.studentId) === Number(studentId))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  // 聚合：消费总金额 + 剩余课时（全部记录累加）
  function ledgerTotal(studentId) {
    const recs = getLedger(studentId);
    let amount = 0, sessions = 0;
    recs.forEach((r) => { amount += Number(r.amount) || 0; sessions += Number(r.sessions) || 0; });
    return { amount, sessions };
  }

  function addLedger(partial) {
    const type = partial.type || 'purchase';
    const content = (partial.content || '').trim();
    const sessions = (partial.sessions !== undefined && partial.sessions !== '' && !isNaN(Number(partial.sessions)))
      ? Number(partial.sessions)
      : (type === 'purchase' ? parseSessions(content) : (Number(partial.sessions) || 0));
    const rec = {
      id: nextLedgerNo(),
      dbId: null,
      studentId: Number(partial.studentId),
      type: type,
      date: partial.date || today(),
      content: content,
      amount: Number(partial.amount) || 0,
      sessions: sessions,
      category: partial.category || (type === 'purchase' ? '项目' : (type === 'init' ? '初始' : '调整')),
      project: (partial.project || '').trim(),
      payMethod: (partial.payMethod || '').trim(),
      activityCode: (partial.activityCode || '').trim(),
      note: (partial.note || '').trim(),
      operator: (typeof Auth !== 'undefined' && Auth.username) ? Auth.username() : '',
      operatorName: (typeof Auth !== 'undefined' && Auth.username) ? Auth.username() : '',
      createdAt: nowTs(),
    };
    ensureLedger().push(rec);
    saveLedger();
    // 异步同步云端：用云端返回的真实单号 / PK 回写本地
    if (Cloud) {
      (async () => {
        try {
          const res = await Cloud.call('ledger_add', { record: toLedgerRecord(rec) });
          if (res && res.ok && res.no) {
            const local = (ledgerCache || []).find((r) => r.id === rec.id);
            if (local) { local.dbId = res.id; local.id = res.no; saveLedger(); }
          }
        } catch (e) { console.error('[DB] ledger_add 同步失败', e); }
      })();
    }
    return rec;
  }

  function updateLedger(id, patch) {
    const list = ensureLedger();
    const idx = list.findIndex((r) => String(r.id) === String(id));
    if (idx >= 0) {
      const merged = Object.assign({}, list[idx], patch);
      if (merged.type === 'purchase') {
        merged.sessions = (patch.sessions !== undefined && patch.sessions !== '' && !isNaN(Number(patch.sessions)))
          ? Number(patch.sessions) : parseSessions(merged.content);
      } else if (patch.sessions !== undefined) {
        merged.sessions = Number(patch.sessions) || 0;
      }
      if (patch.amount !== undefined) merged.amount = Number(patch.amount) || 0;
      if (patch.project !== undefined) merged.project = (patch.project || '').trim();
      list[idx] = merged;
      saveLedger();
      if (merged.dbId != null) syncLedger('ledger_update', { id: merged.dbId, record: toLedgerRecord(merged) });
      return list[idx];
    }
    return null;
  }

  function removeLedger(id) {
    const list = ensureLedger();
    const idx = list.findIndex((r) => String(r.id) === String(id));
    if (idx >= 0) {
      const [removed] = list.splice(idx, 1);
      saveLedger();
      if (removed && removed.dbId != null) syncLedger('ledger_delete', { ids: [removed.dbId] });
      return true;
    }
    return false;
  }

  function studentName(id) {
    const s = getById(id);
    return s ? (s.name || ('#' + id)) : ('#' + id);
  }

  function seedLedger() {
    const recs = [];
    let no = 1;
    const push = (o) => recs.push(Object.assign({ id: 'GD' + String(no++).padStart(4, '0'), dbId: null, type: 'purchase', category: '项目', payMethod: '', activityCode: '', note: '', operator: 'admin_001', operatorName: '王校长', createdAt: nowTs() }, o));
    // 张美琳（id 1）：报名 → 升级 39800 → 复购套盒 → 年度顾问
    push({ studentId: 1, date: '2023-06-01', content: '报名 5980 课程', amount: 5980 });
    push({ studentId: 1, date: '2024-03-15', content: '升级 39800 系统课', amount: 33820 });
    push({ studentId: 1, date: '2024-09-10', content: '复购抗衰套盒', amount: 12000 });
    push({ studentId: 1, date: '2025-05-20', content: '年度顾问增值包', amount: 8000 });
    // 赵晓彤（id 4）
    push({ studentId: 4, date: '2023-09-20', content: '报名 5980 课程', amount: 5980 });
    push({ studentId: 4, date: '2024-01-10', content: '升级 39800 系统课', amount: 33820 });
    push({ studentId: 4, date: '2024-06-15', content: '私域顾问服务', amount: 15000 });
    // 王芳（id 2）
    push({ studentId: 2, date: '2024-02-10', content: '报名 5980 课程', amount: 5980, operatorName: '王芳' });
    // 李静（id 3）：跟进中，暂无消费记录
    // 初始化剩余课时（type='init'，仅贡献剩余课时，金额 0）
    const initSessions = { 1: 12, 2: 8, 3: 6, 4: 10 };
    Object.keys(initSessions).forEach((sid) => {
      recs.push({
        id: 'GD' + String(no++).padStart(4, '0'), dbId: null, type: 'init', category: '初始',
        studentId: Number(sid), date: today(), content: '课时初始化',
        amount: 0, sessions: initSessions[sid],
        payMethod: '', activityCode: '', note: '系统初始剩余课时', createdAt: nowTs(),
      });
    });
    return recs;
  }

  // ---------- 上课剩余次数（顶层属性，独立于 Excel 表头，持久化到云端 students.sessions） ----------
  function getSessions(id) {
    const s = getById(id);
    return s ? (Number(s.remainSessions) || 0) : 0;
  }
  function persistSessions(s) {
    s.updatedAt = today();
    if (s.id != null) syncStudent('student_update', { id: String(s.id), record: toRecord(s) });
  }
  function setSessions(id, n) {
    const s = getById(id);
    if (s) { s.remainSessions = Math.max(0, Math.floor(Number(n) || 0)); persistSessions(s); return s.remainSessions; }
    return 0;
  }
  function deductSession(id) {
    const s = getById(id);
    if (s) { s.remainSessions = Math.max(0, (Number(s.remainSessions) || 0) - 1); persistSessions(s); return s.remainSessions; }
    return 0;
  }
  function addSession(id) {
    const s = getById(id);
    if (s) { s.remainSessions = (Number(s.remainSessions) || 0) + 1; persistSessions(s); return s.remainSessions; }
    return 0;
  }

  // 顶部「数据概览」取值（仅 39800 模块字段有意义）
  // 顶部概览：按课程类型给出不同的平行对比视角（字段名均来自表头，不改）
  function getOverview(student) {
    const f = (student && student.fields) || {};
    const ct = (student && student.courseType) || '5980';
    const itemOf = (k) => {
      const label = keyToLabel(k);
      const yr = (k.match(/(\d{4})/) || [,''])[1];
      return { key: k, label: label, short: yr || label.replace(/^.*— /, ''), value: f[k] };
    };
    let series = [], stats = [];
    if (ct === '39800') {
      // 39800：跨年对比（业绩 / 利润 / 到店）——平行数据最密集
      series = [
        { label: '业绩（万元）', keys: ['m5_perf2024', 'm5_perf2025', 'm5_perf2026'] },
        { label: '利润（万元）', keys: ['m5_profit2024', 'm5_profit2025', 'm5_profit2026'] },
        { label: '到店总数', keys: ['m5_visit2025', 'm5_visit2026'] },
      ].map((s) => {
        const items = s.keys.map(itemOf);
        const nums = items.map((it) => parseFloat(it.value)).filter((n) => !isNaN(n));
        const max = nums.length ? Math.max.apply(null, nums) : 0;
        return { label: s.label, items, max };
      });
      stats = [
        { label: '门店总顾客数', key: 'm5_totalCustomers' },
        { label: '年消费2万+人数', key: 'm5_cs2w_plus' },
      ];
    } else {
      // 5980：无跨年数据，概览聚焦关键成交指标
      stats = [
        { label: '成交金额', key: 'm1_amount' },
        { label: '加微信时间', key: 'm1_wechatDate' },
        { label: '上课时间', key: 'm1_classDate' },
      ];
    }
    const statsOut = stats.map((st) => ({ label: st.label, value: (f[st.key] != null && f[st.key] !== '') ? f[st.key] : '-' }));
    const has = series.some((s) => s.items.some((it) => it.value !== '' && it.value != null))
      || statsOut.some((st) => st.value && st.value !== '-');
    return { series, stats: statsOut, has };
  }

  return {
    MODULES, KEY, SCHEMAS: MODULES, // 兼容旧引用
    getOverview,
    moduleIds, getModule, moduleBySheet,
    allModuleFields, allFields, resolveField, keyInfo, keyToLabel,
    visibleModuleIds, visibleModuleIdsForCourse, lockedModuleIds,
    blankFieldsForMods, blankFieldsForCourse, normalize, create, deriveName,
    getAll, getById, add, update, remove, removeMany, removeManyLocal, replaceAll, reset,
    setCourseType, upgradeTo39800, stats, init,
    // 每日跟进日志
    addLog, updateLog, removeLog, getLogsByStudent, getLogsByDate, getLogsInMonth, logStats,
    // 课程流水（ledger）
    getAllLedger, getLedger, ledgerTotal, addLedger, updateLedger, removeLedger,
    nextLedgerNo, parseSessions, studentName,
    // 上课剩余次数
    getSessions, setSessions, deductSession, addSession,
    // 客资表（leads）—— 独立模块
    getAllLeads, getLeadById, filterLeads, addLead, updateLead, updateLeadStatus,
    removeLead, removeLeadsLocal, duplicateLeadLocal, getTutorList, replaceLeads
  };
})();
