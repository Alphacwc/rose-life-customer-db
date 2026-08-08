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

  const KNOWN = (function () {
    const set = new Set();
    ['5980', '39800'].forEach((ct) => {
      DB.allFields(ct).forEach((f) => {
        set.add(norm(f.label));
        (f.aliases || []).forEach((a) => set.add(norm(a)));
        set.add(norm(f.key));
      });
    });
    return set;
  })();

  const DATE_KEYS = (function () {
    const set = new Set();
    ['5980', '39800'].forEach((ct) => {
      DB.allFields(ct).forEach((f) => { if (f.type === 'date') set.add(f.key); });
    });
    return set;
  })();

  function isKnownHeader(cell) {
    const h = norm(cell);
    if (!h) return 0;
    if (KNOWN.has(h)) return 2;
    for (const k of KNOWN) {
      if (k.length >= 2 && (h.indexOf(k) >= 0 || k.indexOf(h) >= 0)) return 1;
    }
    return 0;
  }

  // 将 Excel 表头（可能很长/含括号注释）解析为 schema key
  function resolveKeyFor(courseType, header) {
    const h = norm(header);
    if (!h) return null;
    const fields = DB.allFields(courseType);
    // 1) 精确匹配 label
    for (const f of fields) {
      if (norm(f.label) === h) return f.key;
    }
    // 2) 精确匹配 alias
    for (const f of fields) {
      if (f.aliases && f.aliases.some((a) => norm(a) === h)) return f.key;
    }
    // 3) 双向子串匹配（应对真实 Excel 的括号注释，如「第一次沟通内容（需求/卡点/数据）」）
    for (const f of fields) {
      const n = norm(f.label);
      if (n.length >= 2 && (h.indexOf(n) >= 0 || n.indexOf(h) >= 0)) return f.key;
    }
    // 4) 直连 key（如 Excel 表头直接写 t1_name）
    for (const f of fields) {
      if (f.key === h || f.key.replace(/_/g, '') === h.replace(/_/g, '')) return f.key;
    }
    return null;
  }

  function resolveKeysAuto(headers) {
    const map = {};
    const keys = [];
    const unmatched = [];
    headers.forEach((h) => {
      if (!h) return;
      const key = resolveKeyFor('5980', h) || resolveKeyFor('39800', h);
      if (key) { map[h] = key; keys.push(key); }
      else unmatched.push(h);
    });
    return { map, keys, unmatched };
  }

  // 仅以「精确匹配已知表头」计分，避免数据行（如含"时间"的日期串）被误判为表头
  function detectHeaderRow(rows) {
    let best = -1, bestScore = 0;
    rows.forEach((r, i) => {
      if (!Array.isArray(r)) return;
      let score = 0;
      r.forEach((c) => { if (KNOWN.has(norm(c))) score += 2; });
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return bestScore > 0 ? best : -1;
  }

  // 统一日期格式 -> YYYY-MM-DD
  function fmtExcelDate(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date) {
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

  // 从字段中提取每日跟进日志
  function extractLogs(fields) {

  // 检测升单列是否明确标注升级为 39800（如"39800系统"/"升单39800"/"39800"）
  function detectUpgradeTo39800(fields) {
    const plan = String(fields.t1_upgrade_plan || '').trim();
    const time = String(fields.t1_upgrade_time || '').trim();
    const assistant = String(fields.t1_upgrade_assistant || '').trim();
    // 任一升单子字段包含 "39800" 即判定为 39800 客户
    const combined = plan + ' ' + time + ' ' + assistant;
    return /39800/.test(combined);
  }
    const logs = [];
    const add = (date, type, content) => {
      const d = fmtExcelDate(date);
      const c = (content == null ? '' : String(content)).trim();
      if (d && c) logs.push({ date: d, type, content: c });
    };
    // 加微信 + 首次沟通
    add(fields.t1_wechatDate, '微信沟通', fields.t1_comm1);
    // 再次跟进内容（无独立日期，挂在加微信日）
    if (fields.t1_comm2 && String(fields.t1_comm2).trim()) {
      add(fields.t1_wechatDate, '微信沟通', '【再次跟进】' + fields.t1_comm2);
    }
    // 成交
    if (fields.t1_dealDate) {
      const amt = fields.t1_amount ? ('（成交金额 ' + fields.t1_amount + '）') : '';
      add(fields.t1_dealDate, '成交', '成交' + amt);
    }
    // 上课
    add(fields.t1_classDate, '上课', '到店上课');
    // 升单
    if (fields.t1_upgrade_time) {
      add(fields.t1_upgrade_time, '升单', fields.t1_upgrade_plan || '升单');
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
          '<div class="upload-hint">支持 .xlsx / .xls 格式，可一次导入多名学员<br>系统自动识别 5980 / 39800 课程，并解析字段<br><b>含「加微信时间 / 成交时间 / 上课时间 / 升单时间」等日期的记录，将自动标注到学员的「跟进日历」</b></div>' +
          '<input type="file" id="file-input" accept=".xlsx,.xls" onchange="ImportPage.onFile(this)">' +
        '</div>' +
        '<div class="template-row">' +
          '<span class="template-label">下载空白模板，线下填写后导入</span>' +
          '<button class="btn btn-outline btn-sm" onclick="ImportPage.downloadTemplate(\'5980\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>5980 课程空白模板</button>' +
          '<button class="btn btn-outline btn-sm" onclick="ImportPage.downloadTemplate(\'39800\')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>39800 系统课空白模板</button>' +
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
            const hdrIdx = detectHeaderRow(rows);
            if (hdrIdx < 0) return;                       // 该 sheet 无可识别字段，跳过
            const headers = rows[hdrIdx].map((c) => String(c == null ? '' : c).trim());
            // 二级表头兼容（1）：名称列可能在表头行上方（如「系统资料收集」的顾客姓名）
            if (hdrIdx > 0 && rows[hdrIdx - 1]) {
              const above = rows[hdrIdx - 1];
              const nameCol = above.findIndex((c) => { const s = norm(c); return s === '姓名' || s === '顾客姓名'; });
              if (nameCol >= 0 && !(headers[nameCol] && norm(headers[nameCol]))) {
                headers[nameCol] = String(above[nameCol] == null ? '' : above[nameCol]).trim();
              }
            }
            // 二级表头兼容（2）：合并单元格的子表头在下方行（如「升单」→ 时间/方案/助教）
            if (ws['!merges'] && Array.isArray(ws['!merges']) && hdrIdx + 1 < rows.length) {
              const subRow = rows[hdrIdx + 1];
              if (subRow) {
                ws['!merges'].forEach((m) => {
                  if (m && m.s && m.e && m.s.r === hdrIdx && m.s.c < m.e.c) {
                    for (let c = m.s.c; c <= m.e.c; c++) {
                      const subVal = String(subRow[c] == null ? '' : subRow[c]).trim();
                      if (subVal) headers[c] = subVal;
                    }
                  }
                });
              }
            }
            const { map, keys, unmatched } = resolveKeysAuto(headers);
            if (keys.length === 0) return;               // 表头行未匹配到任何字段
            const ct = keys.some((k) => k.indexOf('t2_') === 0) ? '39800' : '5980';
            for (let i = hdrIdx + 1; i < rows.length; i++) {
              const r = rows[i];
              if (!Array.isArray(r) || r.every((c) => c === '' || c == null)) continue;
              const fields = {};
              let nameVal = '';
              headers.forEach((h, idx) => {
                const key = map[h];
                if (!key) return;
                let v = r[idx];
                if (v == null) v = '';
                if (typeof v === 'string') v = v.trim();
                if (DATE_KEYS.has(key)) v = fmtExcelDate(v);
                fields[key] = v;
                if (key === 't1_name' || key === 't2_name') nameVal = String(v);
              });
              if (!nameVal) continue;
              const logs = extractLogs(fields);
              // 升单自动识别：若「升单」任一子字段含"39800"，自动归为 39800 客户
              let finalCt = ct;
              if (ct === '5980' && detectUpgradeTo39800(fields)) finalCt = '39800';
              parsed.push({
                courseType: finalCt,
                fields,
                logs,
                matched: Object.keys(map).map((h) => ({ excel: h, field: DB.keyToLabel(map[h]) })),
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

  function downloadTemplate(type) {
    if (!XLSX_AVAILABLE()) { Toast.show('解析库未加载，请联网后刷新再下载模板', 'error'); return; }
    const fields = DB.allFields(type);
    const headers = fields.map((f) => f.label);
    const EMPTY_ROWS = 20;
    const aoa = [headers];
    for (let i = 0; i < EMPTY_ROWS; i++) aoa.push(new Array(headers.length).fill(''));

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = headers.map((h) => ({ wch: Math.min(28, Math.max(10, String(h).length + 4)) }));

    // 表头样式：品牌酒红底 + 白字加粗 + 居中
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c });
      if (!ws[addr]) continue;
      ws[addr].s = {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
        fill: { fgColor: { rgb: '6B1F2A' } },
        alignment: { horizontal: 'center', vertical: 'center' },
      };
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, type === '39800' ? '39800学员模板' : '5980学员模板');

    const guide = [
      ['玫瑰人生 · 学员档案导入模板填写说明'],
      [''],
      ['1. 请在「表头」下方的空白行中填写学员信息，每行一名学员（已预置 20 行）。'],
      ['2. 表头字段已固定，请勿修改表头文字，否则系统无法识别对应字段。'],
      ['3. 推荐必填：姓名、微信号（同名且微信号一致时导入将自动覆盖更新）。'],
      ['4. 课程类型：5980 与 39800 为两个独立模板，按学员所属课程选择对应模板填写。'],
      ['5. 顾客等级：A类客户（高意向）/ B类客户（认可但犹豫）/ C类客户（观望）。'],
      ['6. 含日期的字段（加微信时间 / 成交时间 / 上课时间 / 升单-时间）填写后，'],
      ['   导入系统会自动将这些记录标注到该学员的「跟进日历」中，无需手动录入。'],
      ['7. 填写完成后，回到系统「导入学员档案」页面上传本文件即可自动识别录入。'],
    ];
    const wsGuide = XLSX.utils.aoa_to_sheet(guide);
    wsGuide['!cols'] = [{ wch: 70 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, '填写说明');

    XLSX.writeFile(wb, '玫瑰人生_' + type + '_学员模板.xlsx');
    Toast.show('模板已下载（Excel 格式）', 'success');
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

    // 字段映射（去重）
    const mapSeen = {};
    const mappings = [];
    parsed.forEach((s) => s.matched.forEach((m) => {
      if (!mapSeen[m.excel]) { mapSeen[m.excel] = true; mappings.push(m); }
    }));
    const unmatchedAll = {};
    parsed.forEach((s) => s.unmatched.forEach((u) => { if (u) unmatchedAll[u] = true; }));
    const unmatchedList = Object.keys(unmatchedAll);

    const rows = parsed.map((s) => {
      const ns = DB.normalize({ courseType: s.courseType, fields: s.fields });
      const courseTag = s.courseType === '39800' ? 'tag-primary' : 'tag-rose';
      const upgradeHint = (s.fields.t1_upgrade_plan && /39800/.test(String(s.fields.t1_upgrade_plan)))
        ? '<span style="font-size:11px;color:var(--primary);margin-left:6px;">⟳ 升单识别</span>' : '';
      return '<tr>' +
        '<td class="cell-name">' + (ns.name || '-') + upgradeHint + '</td>' +
        '<td><span class="tag ' + courseTag + '">' + s.courseType + ' 课程</span></td>' +
        '<td>' + (ns.level || '-') + '</td>' +
        '<td>' + s.logs.length + ' 条</td>' +
        '<td>已识别</td>' +
        '</tr>';
    }).join('');

    const mappingHtml = mappings.map((m) =>
      '<div class="mapping-item"><span class="source">' + m.excel + '</span><span class="arrow">→</span><span class="target">' + m.field + '</span></div>'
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
        '<h3 style="font-size:16px;font-weight:700;margin:24px 0 16px;">已识别学员信息预览</h3>' +
        '<div class="data-table-wrapper" style="margin-bottom:24px;"><table class="data-table"><thead><tr><th>姓名</th><th>课程类型</th><th>顾客等级</th><th>跟进日志</th><th>状态</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<h3 style="font-size:16px;font-weight:700;margin-bottom:16px;">字段映射确认</h3>' +
        '<p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">系统已根据 Excel 表头自动映射以下字段，确认无误后点击「确认并录入系统」</p>' +
        '<div class="mapping-list">' + mappingHtml + '</div>' +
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
    let added = 0, updated = 0, logCount = 0;
    parsed.forEach((p) => {
      const nm = (p.fields.t1_name || p.fields.t2_name || '').toString().trim();
      const wx = (p.fields.t1_wxid || '').toString().trim();
      const existing = DB.getAll().find((e) => e.name === nm && (wx ? e.wxid === wx : true));
      let id;
      if (existing) {
        // 多 Sheet 合并：字段并集（非空覆盖），避免辅助表覆盖主表数据
        const merged = Object.assign({}, existing.fields);
        Object.keys(p.fields).forEach((k) => {
          const v = p.fields[k];
          if (v !== '' && v != null) merged[k] = v;
        });
        // 课程类型粘性：已为 39800 则保持，避免被辅助表降级为 5980
        const ct = existing.courseType === '39800' ? '39800' : p.courseType;
        DB.update(existing.id, { courseType: ct, fields: merged });
        id = existing.id;
        updated++;
      } else {
        const s = DB.add({ courseType: p.courseType, fields: p.fields });
        id = s.id;
        added++;
      }
      // 覆盖式写入日志：先清空该学员旧日志，再写入导入的日志（避免重复）
      DB.getLogsByStudent(id).forEach((l) => DB.removeLog(l.id));
      p.logs.forEach((log) => { DB.addLog(id, log); logCount++; });
    });
    Toast.show('导入完成：新增 ' + added + ' 名，更新 ' + updated + ' 名，写入 ' + logCount + ' 条跟进日志', 'success');
    ListPage.resetState();
    Router.go('list');
  }

  return { render, confirm };
})();

Router.register('import-preview', () => ImportPreview.render());
