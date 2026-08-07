/* ============================================================
 * import.js — Excel 导入（SheetJS 真实解析）+ 模板下载 + 预览
 * 注册到 Router: Router.register('entry-import' / 'import-preview')
 * 全局对象：ImportPage, ImportPreview
 * ============================================================ */
const ImportPage = (function () {
  let parsed = [];     // 解析出的学员
  let headers = [];    // 文件中的表头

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
          '<div class="upload-hint">支持 .xlsx / .xls 格式，单次可导入多名学员<br>系统将自动识别 5980 / 39800 课程，并解析字段</div>' +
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

  function XLSX_AVAILABLE() {
    return typeof XLSX !== 'undefined';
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
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        headers = Object.keys(rows[0] || {});
        parsed = rows.map(mapRow).filter((s) => s && s.name);
        if (parsed.length === 0) { Toast.show('未识别到有效学员（需包含「姓名」列）', 'error'); return; }
        Router.go('import-preview');
      } catch (err) {
        Toast.show('解析失败：' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function mapRow(row) {
    const s = { tags: '', referrer: '-' };
    Object.keys(row).forEach((hk) => {
      const key = DB.HEADER_MAP[hk.trim()];
      if (key) s[key] = row[hk];
    });
    if (!s.name) return null;
    // 课程类型推断
    const ct = String(s.courseType || '');
    s.courseType = ct.indexOf('39800') >= 0 ? '39800' : '5980';
    s.upgraded = s.courseType === '39800';
    s.level = (s.level || 'B').toString().charAt(0).toUpperCase();
    if (!['A', 'B', 'C'].includes(s.level)) s.level = 'B';
    s.dealStatus = s.dealStatus || '跟进中';
    s.amount = Number(s.amount) || (s.courseType === '39800' ? 39800 : 5980);
    s.phone = s.phone || '';
    s.wxid = s.wxid || '';
    s.city = s.city || '';
    s.gender = s.gender || '女';
    s.source = s.source || '';
    if (s.courseType === '39800' && !s.profile39800) {
      s.profile39800 = { perf2024: '-', perf2025: '-', customers: '-', team: '-', advantage: '-' };
    }
    return s;
  }

  function downloadTemplate(type) {
    if (!XLSX_AVAILABLE()) { Toast.show('解析库未加载，无法生成模板', 'error'); return; }
    const labels = Object.values(DB.FIELD_LABELS);
    const aoa = [labels, []]; // 表头 + 一行空
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, type + '学员模板');
    XLSX.writeFile(wb, '玫瑰人生_' + type + '_学员模板.xlsx');
    Toast.show('模板已下载', 'success');
  }

  return { render, onFile, downloadTemplate, getParsed: () => parsed, getHeaders: () => headers };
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

    const rows = parsed.map((s) => {
      const courseTag = s.courseType === '39800' ? 'tag-primary' : 'tag-rose';
      return '<tr><td class="cell-name">' + s.name + '</td><td>' + (s.city || '-') + '</td><td class="cell-wxid">' + (s.wxid || '-') + '</td><td><span class="tag ' + courseTag + '">' + s.courseType + ' 课程</span></td><td>已识别</td></tr>';
    }).join('');

    const mappings = Object.keys(DB.HEADER_MAP).map((h) => {
      return '<div class="mapping-item"><span class="source">' + h + '</span><span class="arrow">→</span><span class="target">' + DB.FIELD_LABELS[DB.HEADER_MAP[h]] + '</span></div>';
    }).join('');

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
        '</div>' +
        '<h3 style="font-size:16px;font-weight:700;margin-bottom:16px;">已识别学员信息预览</h3>' +
        '<div class="data-table-wrapper" style="margin-bottom:32px;"><table class="data-table"><thead><tr><th>姓名</th><th>城市</th><th>微信号</th><th>级别</th><th>表单完整性</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<h3 style="font-size:16px;font-weight:700;margin-bottom:16px;">字段映射确认</h3>' +
        '<p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">系统已根据 Excel 表头自动映射以下字段，确认无误后点击「确认并录入系统」</p>' +
        '<div class="mapping-list">' + mappings + '</div>' +
        '<div style="display:flex;justify-content:flex-end;gap:12px;margin-top:32px;">' +
          '<button class="btn btn-outline" onclick="Router.go(\'entry-import\')">重新上传</button>' +
          '<button class="btn btn-primary" onclick="ImportPreview.confirm()">确认并录入系统</button>' +
        '</div>' +
      '</div>';
  }

  function confirm() {
    const parsed = ImportPage.getParsed();
    if (!parsed || parsed.length === 0) return;
    let added = 0, updated = 0;
    parsed.forEach((s) => {
      // 覆盖逻辑：同名且(同微信或同手机)则更新，否则新增
      const existing = DB.getAll().find((e) =>
        e.name === s.name && ((s.wxid && e.wxid === s.wxid) || (s.phone && e.phone === s.phone))
      );
      if (existing) {
        DB.update(existing.id, s);
        updated++;
      } else {
        DB.add(s);
        added++;
      }
    });
    Toast.show('导入完成：新增 ' + added + ' 名，更新 ' + updated + ' 名', 'success');
    ListPage.resetState();
    Router.go('list');
  }

  return { render, confirm };
})();

Router.register('import-preview', () => ImportPreview.render());
