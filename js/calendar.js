/* ============================================================
 * calendar.js — 跟进日历弹窗
 * 按学员展示每日跟进记录（导入 Excel 后按日期自动落到对应格子）
 * 入口：CalendarPage.open(studentId)
 * 交互：月切换 / 点击日期 / 添加·编辑·删除当日跟进
 * 全局对象：CalendarPage
 * ============================================================ */
const CalendarPage = (function () {
  const LOG_TYPES = ['微信沟通', '电话沟通', '到店接待', '其他'];
  let state = { studentId: null, year: 0, month: 0, selectedDate: null, editing: null };
  let bodyEl = null;

  function pad(n) { return String(n).padStart(2, '0'); }
  function fmt(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function todayStr() { const d = new Date(); return fmt(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
  function escapeHtml(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function hhmm(ts) { const d = new Date(ts || Date.now()); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  // 打开弹窗并定位到当前月
  function open(studentId) {
    const s = DB.getById(studentId);
    if (!s) { Toast.show('未找到学员', 'error'); return; }
    const now = new Date();
    state = {
      studentId: Number(studentId),
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      selectedDate: todayStr(),
      editing: null,
    };
    render();
    Modal.open('calendar-modal');
  }

  function buildCells(year, month) {
    const first = new Date(year, month - 1, 1);
    const startWeekday = (first.getDay() + 6) % 7; // 周一=0 … 周日=6
    const days = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= days; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }

  function render() {
    if (!bodyEl) bodyEl = document.getElementById('calendar-body');
    if (!bodyEl) return;
    const s = DB.getById(state.studentId);
    const logsMap = DB.getLogsInMonth(state.studentId, state.year, state.month);
    const stats = DB.logStats(state.studentId);
    const t = todayStr();

    let html = '';
    // 头部：月份切换 + 学员标签
    html += '<div class="cal-header">';
    html += '<button class="cal-arrow" data-action="prev" type="button" aria-label="上个月"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>';
    html += '<div class="cal-title-wrap"><div class="cal-title">' + state.year + '年' + state.month + '月</div>';
    html += '<div class="cal-student-tag"><span class="cal-tag-dot"></span>' + escapeHtml(s ? s.name : '') + '</div></div>';
    html += '<button class="cal-arrow" data-action="next" type="button" aria-label="下个月"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button>';
    html += '</div>';

    // 统计
    html += '<div class="cal-stats">';
    html += '<div class="cal-stat"><div class="cal-stat-val">' + stats.monthCount + ' 天</div><div class="cal-stat-label">本月跟进</div></div>';
    html += '<div class="cal-stat cal-stat-right"><div class="cal-stat-val">' + stats.streak + ' 天</div><div class="cal-stat-label">连续跟进</div></div>';
    html += '</div>';

    // 星期行（周一开头）
    const wks = ['一', '二', '三', '四', '五', '六', '日'];
    html += '<div class="cal-week">' + wks.map((w, i) => '<div class="cal-wk ' + (i >= 5 ? 'wk-end' : '') + '">' + w + '</div>').join('') + '</div>';

    // 日历网格
    html += '<div class="cal-grid">';
    buildCells(state.year, state.month).forEach((d) => {
      if (d == null) { html += '<div class="cal-cell empty"></div>'; return; }
      const dateStr = fmt(state.year, state.month, d);
      const hasLog = !!(logsMap[dateStr] && logsMap[dateStr].length > 0);
      const isToday = dateStr === t;
      const isSel = dateStr === state.selectedDate;
      const cls = ['cal-cell'];
      if (hasLog) cls.push('has-log');
      if (isToday) cls.push('today');
      if (isSel) cls.push('selected');
      html += '<div class="' + cls.join(' ') + '" data-action="day" data-date="' + dateStr + '">';
      html += '<span class="cal-num">' + d + '</span>';
      if (hasLog) html += '<span class="cal-dot"></span>';
      html += '</div>';
    });
    html += '</div>';

    // 图例
    html += '<div class="cal-legend">';
    html += '<span class="cal-leg"><span class="cal-leg-dot has"></span>已跟进</span>';
    html += '<span class="cal-leg"><span class="cal-leg-dot today"></span>今天</span>';
    html += '<span class="cal-leg"><span class="cal-leg-dot none"></span>未跟进</span>';
    html += '</div>';

    // 当日详情
    html += renderDetail(logsMap);

    bodyEl.innerHTML = html;
  }

  function renderDetail(logsMap) {
    let html = '<div class="cal-detail">';
    if (!state.selectedDate) {
      html += '<div class="cal-detail-empty">点击日历中的日期，查看或添加当天的跟进记录</div></div>';
      return html;
    }
    const dateStr = state.selectedDate;
    const [yy, mm, dd] = dateStr.split('-');
    const wkNames = ['日', '一', '二', '三', '四', '五', '六'];
    const wd = new Date(Number(yy), Number(mm) - 1, Number(dd)).getDay();
    const isToday = dateStr === todayStr();

    html += '<div class="cal-detail-head"><span class="cal-detail-date">' + Number(mm) + '月' + Number(dd) + '日 · 周' + wkNames[wd] + (isToday ? ' · 今天' : '') + '</span>';
    if (!(state.editing && state.editing.mode === 'add')) {
      html += '<button class="btn btn-outline btn-sm" data-action="add" type="button"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>添加跟进</button>';
    }
    html += '</div>';

    // 添加表单
    if (state.editing && state.editing.mode === 'add') {
      html += logFormHtml('add', null);
    }

    const logs = (logsMap[dateStr] || []).slice().sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    if (logs.length === 0 && !(state.editing && state.editing.mode === 'add')) {
      html += '<div class="cal-detail-empty small">当天暂无跟进记录</div>';
    }
    logs.forEach((log) => {
      if (state.editing && state.editing.mode === 'edit' && state.editing.logId === log.id) {
        html += logFormHtml('edit', log);
      } else {
        html += '<div class="cal-log-item">';
        html += '<div class="cal-log-top"><span class="cal-log-type">' + escapeHtml(log.type) + '</span><span class="cal-log-time">' + hhmm(log.createdAt) + ' 录入</span></div>';
        html += '<div class="cal-log-content">' + escapeHtml(log.content) + '</div>';
        html += '<div class="cal-log-actions"><span class="cal-log-edit" data-action="edit" data-log-id="' + log.id + '">编辑</span><span class="cal-log-del" data-action="del" data-log-id="' + log.id + '">删除</span></div>';
        html += '</div>';
      }
    });

    html += '</div>';
    return html;
  }

  function logFormHtml(mode, log) {
    const valType = log ? log.type : '微信沟通';
    const valContent = log ? log.content : '';
    let html = '<div class="cal-log-form">';
    html += '<select class="cal-form-type" id="cal-log-type">';
    html += LOG_TYPES.map((tp) => '<option value="' + tp + '"' + (tp === valType ? ' selected' : '') + '>' + tp + '</option>').join('');
    html += '</select>';
    html += '<textarea class="cal-form-content" id="cal-log-content" rows="3" placeholder="填写当天跟进内容…">' + escapeHtml(valContent) + '</textarea>';
    html += '<div class="cal-form-actions">';
    html += '<button class="btn btn-outline btn-sm" data-action="cancel" type="button">取消</button>';
    html += '<button class="btn btn-primary btn-sm" data-action="save" type="button">' + (mode === 'edit' ? '保存' : '添加') + '</button>';
    html += '</div></div>';
    return html;
  }

  // 事件委托
  function onBodyClick(e) {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    if (action === 'prev') shiftMonth(-1);
    else if (action === 'next') shiftMonth(1);
    else if (action === 'day') { state.selectedDate = target.dataset.date; state.editing = null; render(); }
    else if (action === 'add') { state.editing = { mode: 'add', date: state.selectedDate }; render(); }
    else if (action === 'cancel') { state.editing = null; render(); }
    else if (action === 'save') saveLog();
    else if (action === 'edit') { state.editing = { mode: 'edit', logId: Number(target.dataset.logId) }; render(); }
    else if (action === 'del') delLog(Number(target.dataset.logId));
  }

  function shiftMonth(delta) {
    let m = state.month + delta;
    let y = state.year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    state.year = y; state.month = m; state.editing = null;
    render();
  }

  function saveLog() {
    const typeEl = document.getElementById('cal-log-type');
    const contentEl = document.getElementById('cal-log-content');
    if (!typeEl || !contentEl) return;
    const content = contentEl.value.trim();
    if (!content) { Toast.show('请填写跟进内容', 'error'); return; }
    if (state.editing.mode === 'add') {
      DB.addLog(state.studentId, { date: state.selectedDate, type: typeEl.value, content });
      Toast.show('已添加跟进记录', 'success');
    } else if (state.editing.mode === 'edit') {
      DB.updateLog(state.editing.logId, { type: typeEl.value, content });
      Toast.show('已保存修改', 'success');
    }
    state.editing = null;
    render();
  }

  function delLog(id) {
    if (!confirm('确定删除这条跟进记录吗？')) return;
    DB.removeLog(id);
    state.editing = null;
    Toast.show('已删除记录', 'success');
    render();
  }

  function bind() {
    const el = document.getElementById('calendar-body');
    if (el) el.addEventListener('click', onBodyClick);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  return { open };
})();
