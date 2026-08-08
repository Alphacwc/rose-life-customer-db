/* ============================================================
 * import.js — Excel 导入（SheetJS 真实解析）+ 模板下载 + 预览
 * 注册到 Router: Router.register('entry-import' / 'import-preview')
 * 全局对象：ImportPage, ImportPreview
 *
 * 关键能力：
 *  1. 多 Sheet 解析，自动识别表头行（兼容真实 Excel 的「标题行 + 字段行」二级表头）
 *  2. 字段模糊匹配：将 Excel 表头映射到 schema 内部 key（t1_* / t2_*）
 *  3. 日期字段自动转换（Excel Date / 序列号 / 文本）
 *  4. 从「加微信时间 / 成交时间 / 上课时间 / 升单时间」等提取每日跟进日志，
 *     导入后自动标注到对应学员的「跟进日历」
 * ============================================================ */
const ImportPage = (function () {
  let parsed = [];   // [{ courseType, fields, logs, matched:[{excel,field}], unmatched:[excel] }]

  // 已识别字段集合（用于表头行检测 / 模糊匹配）
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }

  const ALL_FIELDS = DB.allFields();   // [{key,label,type,aliases,group,modId}]

  // 全局已知表头（label / alias / key）—— 用于「哪一行是表头行」的检测
  const KNOWN = (function () {
    const set = new Set();
    ALL_FIELDS.forEach((f) => {
      set.add(norm(f.label));
      (f.aliases || []).forEach((a) => set.add(norm(a)));
      set.add(norm(f.key));
    });
    return set;
  })();

  // 按模块缓存「已知表头集合」，同表检测更准
  const MOD_KNOWN = (function () {
    const m = {};
    DB.moduleIds().forEach((id) => {
      const set = new Set();
      DB.allModuleFields(id).forEach((f) => {
        set.add(norm(f.label));
        (f.aliases || []).forEach((a) => set.add(norm(a)));
        set.add(norm(f.key));
      });
      m[id] = set;
    });
    return m;
  })();

  // 「字段全称」集合（不含别名）——用于表头行判定：
  // 子表头行（如 Day1/Day2、时间/方案/助教）全是别名，若把别名计入会误判为表头行
  const LABELS = new Set(ALL_FIELDS.map((f) => norm(f.label)));
  const MOD_LABELS = (function () {
    const m = {};
    DB.moduleIds().forEach((id) => { m[id] = new Set(DB.allModuleFields(id).map((f) => norm(f.label))); });
    return m;
  })();

  function isDateVal(v) {
    return v != null && (Object.prototype.toString.call(v) === '[object Date]' || typeof v.getMonth === 'function');
  }

  const DATE_KEYS = (function () {
    const set = new Set();
    ALL_FIELDS.forEach((f) => { if (f.type === 'date') set.add(f.key); });
    return set;
  })();

  // 在「指定模块」内解析表头 → key（优先级：精确 label → 精确 alias → 双向子串 → 直连 key）
  function resolveInModule(modId, header) {
    const h = norm(header);
    if (!h) return null;
    const fields = DB.allModuleFields(modId);
    for (const f of fields) if (norm(f.label) === h) return f.key;
    for (const f of fields) if (f.aliases && f.aliases.some((a) => norm(a) === h)) return f.key;
    for (const f of fields) {
      const n = norm(f.label);
      if (n.length >= 3 && (h.indexOf(n) >= 0 || n.indexOf(h) >= 0)) return f.key;
    }
    for (const f of fields) {
      if (f.key === h || f.key.replace(/_/g, '') === h.replace(/_/g, '')) return f.key;
    }
    return null;
  }

  // 全局解析（当 Sheet 名无法匹配到模块时兜底）
  function resolveGlobal(header) {
    const hit = DB.resolveField(header);           // 精确 label / alias
    if (hit) return { key: hit.key, modId: hit.modId };
    const h = norm(header);
    if (!h) return null;
    for (const f of ALL_FIELDS) {                  // 双向子串
      const n = norm(f.label);
      if (n.length >= 3 && (h.indexOf(n) >= 0 || n.indexOf(h) >= 0)) return { key: f.key, modId: f.modId };
    }
    for (const f of ALL_FIELDS) {                  // 直连 key
      if (f.key === h || f.key.replace(/_/g, '') === h.replace(/_/g, '')) return { key: f.key, modId: f.modId };
    }
    return null;
  }

  /**
   * 将一行表头解析为 { map: {excelHeader: key}, keys, unmatched, mods }
   * modId 存在时优先在该模块内匹配（保证「归档到所属表头之下」），否则全局兜底
   */
  function resolveKeysAuto(headers, modId) {
    const map = {}, keys = [], unmatched = [], mods = {};
    headers.forEach((h) => {
      if (!h) return;
      let key = null, mid = modId || null;
      if (modId) key = resolveInModule(modId, h);
      if (!key) {
        const g = resolveGlobal(h);
        if (g) { key = g.key; mid = g.modId; }
      }
      if (key) { map[h] = key; keys.push(key); mods[mid] = true; }
      else unmatched.push(h);
    });
    return { map, keys, unmatched, mods: Object.keys(mods) };
  }

  // 按「精确命中集合」为每一行计分，返回得分最高的行号
  function scoreRows(rows, set) {
    let best = -1, bestScore = 0;
    rows.forEach((r, i) => {
      if (!Array.isArray(r)) return;
      let score = 0;
      r.forEach((c) => { if (set.has(norm(c))) score += 2; });
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return { row: best, score: bestScore };
  }

  /**
   * 表头行检测。三级策略：
   *  ① 只用「字段全称」计分 —— 子表头行（Day1/时间/方案）与分组行（门店基础经营数据）不会抢占
   *  ② 全称都没命中时，才放宽到别名/key
   *  ③ 模块内仍无命中 → 退回全局集合
   */
  function detectHeaderRow(rows, modId) {
    const labelSet = modId && MOD_LABELS[modId] ? MOD_LABELS[modId] : LABELS;
    let r = scoreRows(rows, labelSet);
    if (r.score > 0) return r.row;
    const anySet = modId && MOD_KNOWN[modId] ? MOD_KNOWN[modId] : KNOWN;
    r = scoreRows(rows, anySet);
    if (r.score > 0) return r.row;
    if (modId) return detectHeaderRow(rows, null);
    return -1;
  }

  /**
   * 二级表头归一：把 Excel 的「标题行 / 分组行 / 合并父表头 + 子表头」拍平成一维表头数组
   * 返回 { headers, dataStart }
   */
  function buildHeaders(rows, hdrIdx, merges) {
    const headers = (rows[hdrIdx] || []).map((c) => String(c == null ? '' : c).trim());
    let dataStart = hdrIdx + 1;

    // (1) 姓名列可能落在表头行上方（如「系统资料收集」的顾客姓名为纵向合并单元格）
    if (hdrIdx > 0 && rows[hdrIdx - 1]) {
      const above = rows[hdrIdx - 1];
      above.forEach((c, i) => {
        const s = norm(c);
        if ((s === '姓名' || s === '顾客姓名' || s === '序号') && !norm(headers[i])) {
          headers[i] = String(c).trim();
        }
      });
    }

    // (2) 合并父表头 + 下一行子表头（如「升单」→ 时间/方案/助教）→ 拼成「父 — 子」
    if (merges && Array.isArray(merges) && hdrIdx + 1 < rows.length) {
      const subRow = rows[hdrIdx + 1] || [];
      let used = false;
      merges.forEach((m) => {
        if (!m || !m.s || !m.e) return;
        if (m.s.r !== hdrIdx || m.s.c >= m.e.c) return;      // 只处理表头行的横向合并
        const parent = String(rows[hdrIdx][m.s.c] == null ? '' : rows[hdrIdx][m.s.c]).trim();
        for (let c = m.s.c; c <= m.e.c; c++) {
          const sub = String(subRow[c] == null ? '' : subRow[c]).trim();
          if (!sub) continue;
          headers[c] = parent ? (parent + ' — ' + sub) : sub;
          used = true;
        }
      });
      if (used) dataStart = hdrIdx + 2;                       // 子表头行不是数据行
    }
    return { headers, dataStart };
  }

  // 统一日期格式 -> YYYY-MM-DD
  function fmtExcelDate(v) {
    if (v == null || v === '') return '';
    if (isDateVal(v)) {
      const d = v;
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    if (typeof v === 'number') {
      // Excel 序列号（1900 日期系统）
      const d = new Date((v - 25569) * 86400 * 1000);
      if (!isNaN(d.getTime())) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      }
    }
    const s = String(v).trim();
    const m = s.match(/^(\d{4})\D(\d{1,2})\D(\d{1,2})/);
    if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    return s;
  }

  // 检测「升单」列是否标注升级到 39800（如"39800系统"/"升单39800"）
  function detectUpgradeTo39800(fields) {
    const combined = [
      fields.m1_upg_time, fields.m1_upg_plan, fields.m1_upg_tutor, fields.m7_upgrade,
    ].map((v) => String(v == null ? '' : v)).join(' ');
    return /39800/.test(combined);
  }

  // 从模块字段中提取每日跟进日志（仅 m1「5980顾客登记表」+ m7「课后回访」含日期语义）
  function extractLogs(fields) {
    const logs = [];
    const add = (date, type, content) => {
      const d = fmtExcelDate(date);
      const c = (content == null ? '' : String(content)).trim();
      if (d && c) logs.push({ date: d, type, content: c });
    };
    // 加微信 + 首次沟通
    add(fields.m1_wechatDate, '微信沟通', fields.m1_comm1);
    // 再次跟进内容（无独立日期，挂在加微信日）
    if (fields.m1_comm2 && String(fields.m1_comm2).trim()) {
      add(fields.m1_wechatDate, '微信沟通', '【再次跟进】' + fields.m1_comm2);
    }
    // 成交
    if (fields.m1_dealDate) {
      const amt = fields.m1_amount ? ('（成交金额 ' + fields.m1_amount + '）') : '';
      add(fields.m1_dealDate, '成交', '成交' + amt);
    }
    // 上课
    add(fields.m1_classDate, '上课', '到店上课');
    // 升单（升单-时间可能是"2026-03-05"或纯文本，非日期则跳过）
    if (fields.m1_upg_time && /\d{4}\D\d{1,2}\D\d{1,2}/.test(String(fields.m1_upg_time))) {
      add(fields.m1_upg_time, '升单', fields.m1_upg_plan || '升单');
    }
    // 课后回访
    if (fields.m7_date) {
      const parts = [fields.m7_done, fields.m7_result, fields.m7_problem]
        .map((v) => String(v == null ? '' : v).trim()).filter(Boolean);
      add(fields.m7_date, '回访', parts.length ? parts.join('；') : '课后回访');
    }
    return logs;
  }

  // ---------- 页面渲染 ----------
  function render() {
    if (!Auth.can('entry')) {
      const root = document.getElementById('content-entry-import');
      root.innerHTML = '<div class="page-header"><h1>导入学员档案</h1></div><div class="page-body"><p style="color:var(--text-tertiary);">当前账号无录入权限。</p></div>';
      return;
    }
    const root = document.getElementById('content-entry-import');
    root.innerHTML = '' +
      '<div class="page-header"><div style="display:flex;align-items:center;gap:12px;">' +
        '<button class="btn btn-ghost btn-sm" onclick="Router.go(\'list\')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>返回学员列表</button>' +
        '<h1>导入学员档案</h1>' +
      '</div><div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div></div>' +
      '<div class="page-body">' +
        '<div class="upload-zone" id="upload-zone" onclick="document.getElementById(\'file-input\').click()">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' +
          '<h3>拖拽 Excel 文件到此处</h3>' +
          '<p>或点击选择文件上传</p>' +
          '<div class="upload-hint">支持 .xlsx / .xls 格式，可一次导入多张工作表 / 多名学员<br>系统按「工作表名 = 数据模块」自动归档到对应表头之下，并按姓名合并同一学员<br><b>含「加微信时间 / 成交时间 / 上课时间 / 回访日期」等日期的记录，将自动标注到学员的「跟进日历」</b></div>' +
          '<input type="file" id="file-input" accept=".xlsx,.xls" onchange="ImportPage.onFile(this)">' +
        '</div>' +
        renderModuleMap() +
        '<div class="template-row">' +
          '<span class="template-label">下载空白模板，线下填写后导入</span>' +
          '<button class="btn btn-outline btn-sm" onclick="ImportPage.downloadTemplate(\'5980\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>5980 课程模板（前 4 个模块）</button>' +
          '<button class="btn btn-outline btn-sm" onclick="ImportPage.downloadTemplate(\'39800\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>39800 系统课模板（全部 7 个模块）</button>' +
        '</div>' +
        '<div class="auth-divider" style="margin:32px 0;">其他录入方式</div>' +
        '<div style="text-align:center;">' +
          '<button class="btn btn-ghost" onclick="Router.go(\'entry-manual\')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>逐条手动录入学员信息 →</button>' +
        '</div>' +
        (XLSX_AVAILABLE() ? '' : '<p style="text-align:center;color:var(--warning);margin-top:16px;font-size:12px;">⚠ 解析库未加载（需联网），请联网后刷新再导入</p>') +
      '</div>';
    bindDragDrop();
  }

  function XLSX_AVAILABLE() { return typeof XLSX !== 'undefined'; }

  // 「工作表 → 模块」对照表，让用户一眼看懂数据会归档到哪里
  function renderModuleMap() {
    const cards = DB.moduleIds().map((id, i) => {
      const mod = DB.getModule(id);
      const cnt = DB.allModuleFields(id).length;
      const is39800 = mod.courseMin === '39800';
      return '<div class="mod-map-item' + (is39800 ? ' locked' : '') + '">' +
        '<span class="mod-map-num">' + (i + 1) + '</span>' +
        '<div class="mod-map-body"><div class="mod-map-name">' + mod.sheet + '</div>' +
        '<div class="mod-map-meta">' + cnt + ' 个表头 · ' + (is39800 ? '39800 解锁' : '5980 可用') + '</div></div>' +
      '</div>';
    }).join('');
    return '<div class="mod-map">' +
      '<div class="mod-map-head">系统已内置 7 个数据模块（对应 Excel 的 7 张表）' +
        '<span class="mod-map-tip">前 4 个模块 5980 学员即可录入与查询，后 3 个模块升级 39800 后解锁</span></div>' +
      '<div class="mod-map-grid">' + cards + '</div>' +
    '</div>';
  }

  function bindDragDrop() {
    const zone = document.getElementById('upload-zone');
    if (!zone) return;
    ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove('dragover'); }));
    zone.addEventListener('drop', (e) => {
      const file = e.dataTransfer.files[0];
      if (file) readFile(file);
    });
  }

  function onFile(input) {
    if (input.files && input.files[0]) readFile(input.files[0]);
  }

  function readFile(file) {
    if (!XLSX_AVAILABLE()) { Toast.show('解析库未加载，请联网后重试', 'error'); return; }
    const reader = new FileReader();
    reader.onload = (e) => {
      let wb;
      // 尝试多种读取方式（某些浏览器/文件组合下 cellDates:true 可能抛异常）
      const readOpts = [
        { type: 'array', cellDates: true },
        { type: 'array', cellDates: false },
        { type: 'binary', cellDates: false },
      ];
      for (const opts of readOpts) {
        try { wb = XLSX.read(e.target.result, opts); break; } catch (ignored) {}
      }
      if (!wb) {
        Toast.show('文件格式不支持或已损坏（仅支持 .xlsx / .xls）', 'error'); return;
      }
      try {
        parsed = [];
        const sheetErrors = [];
        wb.SheetNames.forEach((name) => {
          // 每个 sheet 独立 try/catch，一个出错不影响其他
          try {
            const ws = wb.Sheets[name];
            if (!ws) return;
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            if (!rows.length) return;

            // ① Sheet 名 → 模块（「每个表格 = 一个模块」，导入即归档到该模块表头之下）
            const mod = DB.moduleBySheet(name);
            const modId = mod ? mod.id : null;

            // ② 表头行检测（兼容「标题行 / 分组行 + 字段行」）
            const hdrIdx = detectHeaderRow(rows, modId);
            if (hdrIdx < 0) return;

            // ③ 二级表头拍平（含合并父表头 → 「父 — 子」）
            const built = buildHeaders(rows, hdrIdx, ws['!merges']);
            const headers = built.headers;

            // ④ 表头 → 模块内字段 key
            const res = resolveKeysAuto(headers, modId);
            const map = res.map, keys = res.keys, unmatched = res.unmatched;
            if (keys.length === 0) return;

            // ⑤ 课程类型：优先取模块归属（m5~m7 = 39800），否则由命中的 key 推断
            let ct = '5980';
            if (mod) ct = mod.courseMin;
            else if (keys.some((k) => { const i = DB.keyInfo(k); return i && DB.getModule(i.modId).courseMin === '39800'; })) ct = '39800';

            const modLabel = mod ? mod.title : name;
            const matched = Object.keys(map).map((h) => ({
              excel: h,
              field: DB.keyToLabel(map[h]),
              module: (function () { const i = DB.keyInfo(map[h]); return i ? DB.getModule(i.modId).title : modLabel; })(),
            }));

            for (let i = built.dataStart; i < rows.length; i++) {
              const r = rows[i];
              if (!Array.isArray(r) || r.every((c) => c === '' || c == null)) continue;
              const fields = {};
              const hitMods = {};
              headers.forEach((h, idx) => {
                const key = map[h];
                if (!key) return;
                let v = r[idx];
                if (v == null) v = '';
                if (typeof v === 'string') v = v.trim();
                // 日期字段、或单元格本身就是日期（如文本型的「升单 — 时间」）统一格式化为 YYYY-MM-DD
                if (DATE_KEYS.has(key) || isDateVal(v)) v = fmtExcelDate(v);
                fields[key] = v;
                if (v !== '') { const info = DB.keyInfo(key); if (info) hitMods[info.modId] = true; }
              });
              const nameVal = DB.deriveName(fields);
              if (!nameVal) continue;                     // 无姓名 → 视为说明/空行
              const logs = extractLogs(fields);
              // 升单自动识别：「升单」任一子字段含 39800 → 自动升级为 39800 客户
              let finalCt = ct;
              if (ct === '5980' && detectUpgradeTo39800(fields)) finalCt = '39800';
              parsed.push({
                courseType: finalCt,
                sheet: name,
                moduleId: modId,
                moduleTitle: modLabel,
                modules: Object.keys(hitMods),
                fields,
                logs,
                matched,
                unmatched,
              });
            }
          } catch (sheetErr) {
            sheetErrors.push('「' + name + '」' + sheetErr.message);
          }
        });
        if (sheetErrors.length > 0 && parsed.length === 0) {
          // 所有 sheet 都失败了
          Toast.show('解析失败：' + sheetErrors.join('；'), 'error'); return;
        } else if (sheetErrors.length > 0) {
          // 部分 sheet 失败，有部分数据可用
          console.warn('Import: 部分sheet解析跳过:', sheetErrors);
        }
        if (parsed.length === 0) { Toast.show('未识别到有效学员（需包含「姓名 / 顾客姓名」列）', 'error'); return; }
        Router.go('import-preview');
      } catch (err) {
        Toast.show('解析失败：' + err.message, 'error');
      }
    };
    reader.onerror = () => { Toast.show('文件读取失败，请检查文件是否损坏或被占用', 'error'); };
    reader.readAsArrayBuffer(file);
  }

  // 按课程类型生成「每个模块 = 一张工作表」的空白模板
  function downloadTemplate(type) {
    if (!XLSX_AVAILABLE()) { Toast.show('解析库未加载，请联网后刷新再下载模板', 'error'); return; }
    const EMPTY_ROWS = 20;
    const modIds = DB.visibleModuleIdsForCourse(type);
    const wb = XLSX.utils.book_new();

    modIds.forEach((mid) => {
      const mod = DB.getModule(mid);
      const fields = DB.allModuleFields(mid);
      const groupRow = fields.map((f) => f.group);        // 第 1 行：分组（模块内小节）
      const headerRow = fields.map((f) => f.label);       // 第 2 行：字段（Excel 原表头）
      const aoa = [groupRow, headerRow];
      for (let i = 0; i < EMPTY_ROWS; i++) aoa.push(new Array(headerRow.length).fill(''));

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = headerRow.map((h) => ({ wch: Math.min(30, Math.max(10, String(h).length + 4)) }));
      // 表头样式：分组行浅玫瑰底 / 字段行品牌酒红底白字
      for (let c = 0; c < headerRow.length; c++) {
        const g = ws[XLSX.utils.encode_cell({ r: 0, c })];
        if (g) g.s = { font: { bold: true, color: { rgb: '6B1F2A' }, sz: 10 }, fill: { fgColor: { rgb: 'F5EDEE' } }, alignment: { horizontal: 'center', vertical: 'center' } };
        const h = ws[XLSX.utils.encode_cell({ r: 1, c })];
        if (h) h.s = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 }, fill: { fgColor: { rgb: '6B1F2A' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
      }
      // Sheet 名与系统模块一一对应（导入时据此自动归档）
      XLSX.utils.book_append_sheet(wb, ws, mod.sheet.slice(0, 31));
    });

    const modList = modIds.map((mid, i) => '   ' + (i + 1) + '）' + DB.getModule(mid).sheet + '（' + DB.allModuleFields(mid).length + ' 个字段）');
    const guide = [
      ['玫瑰人生 · 学员档案导入模板填写说明（' + type + ' 课程）'],
      [''],
      ['本模板每一张工作表 = 系统中的一个「数据模块」，共 ' + modIds.length + ' 个模块：'],
    ].concat(modList.map((t) => [t])).concat([
      [''],
      ['1. 每张表第 1 行为分组、第 2 行为字段表头，请从第 3 行开始逐行填写（已预置 20 行）。'],
      ['2. 请勿修改工作表名称与表头文字，系统据此自动把数据归档到对应模块表头之下。'],
      ['3. 各表通过「姓名 / 顾客姓名」自动关联为同一名学员，多表可分别填写、一次导入。'],
      ['4. 顾客等级：A类客户（高意向）/ B类客户（认可但犹豫）/ C类客户（观望）。'],
      ['5. 权限说明：5980 课程学员仅开放前 4 个模块；升级 39800 后自动解锁后 3 个模块。'],
      ['6. 「5980顾客登记表」的升单列若填写含 39800 的内容，导入时自动升级为 39800 学员。'],
      ['7. 含日期的字段（加微信时间 / 成交时间 / 上课时间 / 回访日期）导入后会自动'],
      ['   标注到该学员的「跟进日历」，无需手动录入。'],
    ]);
    const wsGuide = XLSX.utils.aoa_to_sheet(guide);
    wsGuide['!cols'] = [{ wch: 78 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, '填写说明');

    XLSX.writeFile(wb, '玫瑰人生_' + type + '_学员档案模板.xlsx');
    Toast.show('模板已下载：' + modIds.length + ' 个模块工作表', 'success');
  }

  return { render, onFile, readFile, downloadTemplate, getParsed: () => parsed };
})();

Router.register('entry-import', () => ImportPage.render());

/* ---------------- Preview Page ---------------- */
const ImportPreview = (function () {
  function render() {
    const parsed = ImportPage.getParsed();
    const root = document.getElementById('content-import-preview');
    if (!parsed || parsed.length === 0) {
      root.innerHTML = '<div class="page-header"><h1>导入预览</h1></div><div class="page-body"><p style="color:var(--text-tertiary);">没有可预览的数据，请重新导入。</p></div>';
      return;
    }
    const c5980 = parsed.filter((s) => s.courseType === '5980').length;
    const c39800 = parsed.filter((s) => s.courseType === '39800').length;
    const logTotal = parsed.reduce((sum, s) => sum + s.logs.length, 0);
    const studentWithLog = parsed.filter((s) => s.logs.length > 0).length;

    // 字段映射（按模块分组去重）
    const mapSeen = {};
    const byModule = {};   // { 模块标题: [{excel, field}] }
    parsed.forEach((s) => s.matched.forEach((m) => {
      const k = (m.module || '') + '|' + m.excel;
      if (mapSeen[k]) return;
      mapSeen[k] = true;
      const mt = m.module || '未归类';
      (byModule[mt] = byModule[mt] || []).push(m);
    }));
    // 识别到的模块（按系统模块顺序）
    const sheetSeen = {};
    parsed.forEach((s) => { if (s.moduleTitle) sheetSeen[s.moduleTitle] = s.moduleId || ''; });
    const recognizedMods = Object.keys(sheetSeen);
    const unmatchedAll = {};
    parsed.forEach((s) => s.unmatched.forEach((u) => { if (u) unmatchedAll[u] = true; }));
    const unmatchedList = Object.keys(unmatchedAll);

    const rows = parsed.map((s) => {
      const ns = DB.normalize({ courseType: s.courseType, fields: s.fields });
      const courseTag = s.courseType === '39800' ? 'tag-primary' : 'tag-rose';
      const upgradeHint = /39800/.test(String(s.fields.m1_upg_plan || '') + String(s.fields.m1_upg_time || '') + String(s.fields.m1_upg_tutor || ''))
        ? '<span style="font-size:11px;color:var(--primary);margin-left:6px;">⟳ 升单识别</span>' : '';
      const fieldCount = Object.keys(s.fields).filter((k) => s.fields[k] !== '' && s.fields[k] != null).length;
      return '<tr>' +
        '<td class="cell-name">' + (ns.name || '-') + upgradeHint + '</td>' +
        '<td><span class="tag ' + courseTag + '">' + s.courseType + ' 课程</span></td>' +
        '<td><span class="mod-chip">' + (s.moduleTitle || '-') + '</span></td>' +
        '<td>' + fieldCount + ' 项</td>' +
        '<td>' + s.logs.length + ' 条</td>' +
        '<td>已归档</td>' +
        '</tr>';
    }).join('');

    const mappingHtml = Object.keys(byModule).map((mt) =>
      '<div class="mapping-group">' +
        '<div class="mapping-group-title">' + mt + '<span class="cnt">' + byModule[mt].length + ' 个字段</span></div>' +
        '<div class="mapping-list">' + byModule[mt].map((m) =>
          '<div class="mapping-item"><span class="source">' + m.excel + '</span><span class="arrow">→</span><span class="target">' + m.field + '</span></div>'
        ).join('') + '</div>' +
      '</div>'
    ).join('');

    const unmatchedHtml = unmatchedList.length
      ? '<div class="preview-warn" style="margin-top:16px;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><div>以下表头未匹配到系统字段，已自动跳过：<b>' + unmatchedList.join('、') + '</b></div></div>'
      : '';

    root.innerHTML = '' +
      '<div class="page-header"><div style="display:flex;align-items:center;gap:12px;">' +
        '<button class="btn btn-ghost btn-sm" onclick="Router.go(\'entry-import\')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>返回导入页</button>' +
        '<h1>导入预览</h1>' +
      '</div><div class="page-header-actions"><span class="user-badge"></span><div class="user-avatar"></div></div></div>' +
      '<div class="page-body">' +
        '<div class="preview-banner">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' +
          '<div><h3>成功识别 ' + parsed.length + ' 名学员档案</h3><p>系统自动识别到 ' + c5980 + ' 名 5980 课程学员，' + c39800 + ' 名 39800 系统课学员</p></div>' +
        '</div>' +
        '<div class="preview-stats">' +
          '<div class="preview-stat"><div class="num">' + parsed.length + '</div><div class="label">导入学员总数</div></div>' +
          '<div class="preview-stat"><div class="num">' + c5980 + '</div><div class="label">5980 课程学员</div></div>' +
          '<div class="preview-stat"><div class="num">' + c39800 + '</div><div class="label">39800 系统课学员</div></div>' +
          '<div class="preview-stat" style="background:var(--rose-bg);"><div class="num">' + logTotal + '</div><div class="label">跟进日志（自动入日历）</div></div>' +
        '</div>' +
        (logTotal > 0 ? '<div class="preview-banner" style="background:var(--rose-bg);border-color:var(--rose-border);color:var(--primary);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><div><h3 style="color:var(--primary);">已自动提取 ' + logTotal + ' 条跟进记录</h3><p style="color:var(--text-secondary);">覆盖 ' + studentWithLog + ' 名学员，确认导入后将直接标注到对应学员的「跟进日历」。</p></div></div>' : '') +
        '<h3 style="font-size:16px;font-weight:700;margin:24px 0 12px;">已识别数据模块</h3>' +
        '<div class="mod-chip-row">' + recognizedMods.map((t) => '<span class="mod-chip lg">' + t + '</span>').join('') + '</div>' +
        '<h3 style="font-size:16px;font-weight:700;margin:24px 0 16px;">已识别学员信息预览</h3>' +
        '<div class="data-table-wrapper" style="margin-bottom:24px;"><table class="data-table"><thead><tr><th>姓名</th><th>课程类型</th><th>归档模块</th><th>已填字段</th><th>跟进日志</th><th>状态</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<h3 style="font-size:16px;font-weight:700;margin-bottom:16px;">字段归档确认</h3>' +
        '<p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">系统已把 Excel 表头按「工作表 → 模块」归档到下列字段，确认无误后点击「确认并录入系统」</p>' +
        mappingHtml +
        unmatchedHtml +
        '<div style="display:flex;justify-content:flex-end;gap:12px;margin-top:32px;">' +
          '<button class="btn btn-outline" onclick="Router.go(\'entry-import\')">重新上传</button>' +
          '<button class="btn btn-primary" onclick="ImportPreview.confirm()">确认并录入系统</button>' +
        '</div>' +
      '</div>';
  }

  function confirm() {
    const parsed = ImportPage.getParsed();
    if (!parsed || parsed.length === 0) return;
    let added = 0, updated = 0, logCount = 0, upgraded = 0;
    const logBucket = {};    // studentId -> logs（多 Sheet 合并后一次性写入）
    parsed.forEach((p) => {
      const nm = DB.deriveName(p.fields);
      if (!nm) return;
      const wx = (p.fields.m1_wxid || '').toString().trim();
      // 学员识别：① 微信号优先（唯一）② 姓名兜底（各模块表之间正是以姓名关联）
      const list = DB.getAll();
      let existing = wx ? list.find((e) => e.wxid && e.wxid === wx) : null;
      if (!existing) existing = list.find((e) => e.name === nm);
      let id;
      if (existing) {
        // 多 Sheet 合并：字段并集（非空覆盖），避免辅助表覆盖主表数据
        const merged = Object.assign({}, existing.fields);
        Object.keys(p.fields).forEach((k) => {
          const v = p.fields[k];
          if (v !== '' && v != null) merged[k] = v;
        });
        // 课程类型粘性：任一来源为 39800 即升级，不会被辅助表降级
        const ct = (existing.courseType === '39800' || p.courseType === '39800') ? '39800' : '5980';
        // 先解锁 39800 模块（补齐 m5~m7 空白字段），再写入合并后的字段
        if (ct === '39800' && existing.courseType !== '39800') { DB.setCourseType(existing.id, '39800'); upgraded++; }
        DB.update(existing.id, { courseType: ct, fields: merged });
        id = existing.id;
        updated++;
      } else {
        // create() 会按课程类型补齐该课程可见模块的全部空白字段，再入库
        const s = DB.add(DB.create(p.courseType, p.fields));
        id = s.id;
        added++;
      }
      (logBucket[id] = logBucket[id] || []).push.apply(logBucket[id], p.logs);
    });
    // 覆盖式写入日志：先清空该学员旧日志，再按日期+内容去重写入
    Object.keys(logBucket).forEach((sid) => {
      const id = isNaN(Number(sid)) ? sid : Number(sid);
      DB.getLogsByStudent(id).forEach((l) => DB.removeLog(l.id));
      const seen = {};
      logBucket[sid].forEach((log) => {
        const k = log.date + '|' + log.type + '|' + log.content;
        if (seen[k]) return;
        seen[k] = true;
        DB.addLog(id, log);
        logCount++;
      });
    });
    Toast.show('导入完成：新增 ' + added + ' 名，更新 ' + updated + ' 名'
      + (upgraded ? '（其中 ' + upgraded + ' 名自动升级 39800）' : '')
      + '，写入 ' + logCount + ' 条跟进日志', 'success');
    ListPage.resetState();
    Router.go('list');
  }

  return { render, confirm };
})();

Router.register('import-preview', () => ImportPreview.render());
