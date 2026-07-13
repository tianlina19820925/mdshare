const App = {
  editor: null,
  preview: null,
  isDirty: false,
  currentDoc: null,
  isDark: false,
  
  STORAGE_KEY: 'mdshare_drafts',
  MAX_SHARE_BYTES: 51200,
  
const App = {
  editor: null,
  preview: null,
  isDirty: false,
  currentDoc: null,
  isDark: false,
  isFullscreen: false,

  STORAGE_KEY: 'mdshare_drafts',
  MAX_SHARE_BYTES: 51200,

  init() {
    this.editor = document.getElementById('editor');
    this.preview = document.getElementById('preview');
    this.bindEvents();
    this.loadTheme();
    this.loadFromHash();
    this.checkProCallback();
    this.renderDocList();
    this.editor.focus();
  },

  bindEvents() {
    this.editor.addEventListener('input', () => this.onEdit());

    // Toolbar buttons
    document.getElementById('btn-new').addEventListener('click', () => this.newDoc());
    document.getElementById('btn-save').addEventListener('click', () => this.saveDoc());
    document.getElementById('btn-share').addEventListener('click', () => this.openShare());
    document.getElementById('btn-theme').addEventListener('click', () => this.toggleTheme());
    document.getElementById('btn-docs').addEventListener('click', () => this.toggleDocList());
    document.getElementById('btn-export').addEventListener('click', () => this.exportMd());
    document.getElementById('btn-fullscreen').addEventListener('click', () => this.toggleFullscreen());
    document.getElementById('btn-help').addEventListener('click', () => this.openHelp());
    document.getElementById('btn-more').addEventListener('click', () => this.showMenu());

    // Format buttons
    document.getElementById('fmt-bold').addEventListener('click', () => this.format('bold'));
    document.getElementById('fmt-italic').addEventListener('click', () => this.format('italic'));
    document.getElementById('fmt-heading').addEventListener('click', () => this.format('heading'));
    document.getElementById('fmt-list').addEventListener('click', () => this.format('list'));
    document.getElementById('fmt-code').addEventListener('click', () => this.format('code'));
    document.getElementById('fmt-link').addEventListener('click', () => this.format('link'));
    document.getElementById('fmt-quote').addEventListener('click', () => this.format('quote'));
    document.getElementById('fmt-hr').addEventListener('click', () => this.format('hr'));

    // Share modal
    document.getElementById('btn-copy-url').addEventListener('click', () => this.copyShareUrl());
    document.getElementById('btn-pro-upgrade').addEventListener('click', () => this.showProInfo());
    document.getElementById('btn-share-close').addEventListener('click', () => this.closeModal('share-modal'));
    document.querySelector('.modal-close').addEventListener('click', () => this.closeModal('share-modal'));
    document.getElementById('share-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeModal('share-modal');
    });

    // Help modal
    document.getElementById('btn-help-close').addEventListener('click', () => this.closeModal('help-modal'));
    document.getElementById('help-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeModal('help-modal');
    });

    // Doc list
    document.getElementById('doc-list-backdrop').addEventListener('click', () => this.toggleDocList());

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeModal('share-modal');
        this.closeModal('help-modal');
        if (this.isFullscreen) this.toggleFullscreen();
      }
      if (e.ctrlKey && e.key === 's') { e.preventDefault(); this.saveDoc(); }
      if (e.ctrlKey && e.key === 'n') { e.preventDefault(); this.newDoc(); }
      if (e.ctrlKey && e.key === 'b') { e.preventDefault(); this.format('bold'); }
      if (e.ctrlKey && e.key === 'i') { e.preventDefault(); this.format('italic'); }
      if (e.ctrlKey && e.key === 'k') { e.preventDefault(); this.format('link'); }
      if (e.ctrlKey && e.key === 'e') { e.preventDefault(); this.exportMd(); }
      if (e.ctrlKey && e.key === 'd') { e.preventDefault(); this.toggleDocList(); }
    });
    this.initResize();
  },

  render(text) {
    if (!window.marked) {
      this.preview.innerHTML = '<p style="color:var(--text-tertiary)">加载渲染引擎中...</p>';
      return;
    }
    if (!text || !text.trim()) {
      this.preview.innerHTML = '<p style="color:var(--text-tertiary)"><em>在此输入 Markdown，右侧将会实时预览</em></p>';
      return;
    }
    const html = marked.parse(text, { breaks: true, gfm: true });
    this.preview.innerHTML = html;
  },

  onEdit() {
    const text = this.editor.value;
    this.render(text);
    this.updateStats(text);
    this.isDirty = true;
    this.updateStatus('danger', '未保存');
    this.autoSave();
  },

  updateStats(text) {
    const chars = text.length;
    const words = text.replace(/\s+/g, ' ').trim() ? text.replace(/\s+/g, ' ').trim().split(' ').length : 0;
    const lines = text ? text.split('\n').length : 0;
    document.getElementById('word-count').textContent = `${chars} 字`;
    document.getElementById('line-count').textContent = `${lines} 行`;
  },

  updateStatus(type, msg) {
    const badge = document.getElementById('status-badge');
    badge.textContent = msg;
    badge.style.background = type === 'danger' ? '#fef2f2' : type === 'success' ? '#f0fdf4' : 'var(--accent-light)';
    badge.style.color = type === 'danger' ? '#dc2626' : type === 'success' ? '#16a34a' : 'var(--accent)';
    if (document.body.classList.contains('dark')) {
      badge.style.background = type === 'danger' ? '#3b1a1a' : type === 'success' ? '#1a3b1a' : 'var(--accent-light)';
    }
    document.getElementById('save-status').textContent = msg === '未保存' ? '等待保存...' : '已保存';
  },

  autoSave() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this.saveToLocal();
    }, 2000);
  },

  saveToLocal() {
    try {
      const drafts = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      const text = this.editor.value;
      if (!text.trim()) return;
      const existing = drafts.findIndex(d => d.id === this.currentDoc);
      if (existing >= 0) {
        drafts[existing].content = text;
        drafts[existing].updatedAt = Date.now();
      } else {
        const id = this.currentDoc || Date.now().toString(36);
        this.currentDoc = id;
        drafts.unshift({ id, content: text, createdAt: Date.now(), updatedAt: Date.now() });
      }
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(drafts.slice(0, 50)));
      this.isDirty = false;
      this.updateStatus('success', '已保存');
      document.getElementById('doc-title').textContent = this.getDocTitle(text) || '未命名文档';
    } catch (e) {
      console.warn('Save failed:', e);
    }
  },

  getDocTitle(text) {
    const match = text.match(/^#\s+(.+)/m);
    return match ? match[1].trim().slice(0, 40) : null;
  },

  loadFromLocal(id) {
    try {
      const drafts = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      const doc = drafts.find(d => d.id === id);
      if (doc) {
        this.currentDoc = id;
        this.editor.value = doc.content;
        this.render(doc.content);
        this.updateStats(doc.content);
        document.getElementById('doc-title').textContent = this.getDocTitle(doc.content) || '未命名文档';
        this.updateStatus('success', '已保存');
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  },

  newDoc() {
    if (this.isDirty && this.editor.value.trim()) {
      if (!confirm('当前文档未保存，确定新建吗？')) return;
    }
    this.editor.value = '';
    this.currentDoc = null;
    this.isDirty = false;
    this.render('');
    this.updateStats('');
    document.getElementById('doc-title').textContent = '未命名文档';
    this.updateStatus('success', '就绪');
    this.editor.focus();
  },

  saveDoc() {
    this.saveToLocal();
    this.showToast('文档已保存到本地');
  },

  loadFromHash() {
    const hash = window.location.hash.slice(1);
    if (!hash) {
      const saved = this.getLatestDraft();
      if (saved) {
        this.currentDoc = saved.id;
        this.editor.value = saved.content;
        this.render(saved.content);
        this.updateStats(saved.content);
        document.getElementById('doc-title').textContent = this.getDocTitle(saved.content) || '未命名文档';
        this.updateStatus('success', '已保存');
      }
      return;
    }
    try {
      const decoded = atob(decodeURIComponent(hash));
      this.editor.value = decoded;
      this.render(decoded);
      this.updateStats(decoded);
      document.getElementById('doc-title').textContent = this.getDocTitle(decoded) || '查看的文档';
      this.updateStatus('success', '只读');
      this.editor.setAttribute('readonly', 'true');
    } catch (e) {
      this.showToast('链接无效或已损坏');
      window.location.hash = '';
    }
  },

  getLatestDraft() {
    try {
      const drafts = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      return drafts.length > 0 ? drafts[0] : null;
    } catch (e) { return null; }
  },

  openShare() {
    const text = this.editor.value;
    if (!text.trim()) {
      this.showToast('请先输入内容再分享');
      return;
    }
    const encoded = btoa(unescape(encodeURIComponent(text)));
    const byteSize = new Blob([text]).size;
    const warning = document.getElementById('share-warning');
    if (byteSize > this.MAX_SHARE_BYTES) {
      warning.classList.add('visible');
    } else {
      warning.classList.remove('visible');
    }
    const url = `${window.location.origin}${window.location.pathname}#${encoded}`;
    document.getElementById('share-url').value = url;
    document.getElementById('share-modal').classList.add('active');
  },

  async copyShareUrl() {
    const input = document.getElementById('share-url');
    try {
      await navigator.clipboard.writeText(input.value);
      this.showToast('链接已复制到剪贴板');
    } catch (e) {
      input.select();
      document.execCommand('copy');
      this.showToast('链接已复制');
    }
  },

  closeModal(id) {
    document.getElementById(id).classList.remove('active');
  },

  showProInfo() {
    this.closeModal('share-modal');
    this.showToast('Pro 功能已免费开放给所有用户！');
  }

  checkProCallback() {
    try {
      if (!localStorage.getItem('mdshare_pro')) {
        localStorage.setItem('mdshare_pro', 'true');
        localStorage.setItem('mdshare_pro_date', Date.now().toString());
      }
    } catch(e) {}
    const params = new URLSearchParams(window.location.search);
    const paid = params.get('pro_paid');
    if (paid === 'success' || paid === '1') {
      try { localStorage.setItem('mdshare_pro', 'true'); localStorage.setItem('mdshare_pro_date', Date.now().toString()); } catch(e) {}
      this.showToast('🎉 Pro 已激活！感谢支持');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  checkProStatus() {
    try { return localStorage.getItem('mdshare_pro') === 'true'; } catch(e) { return false; }
  }

  getRemainingProDays() {
    try {
      const date = parseInt(localStorage.getItem('mdshare_pro_date') || '0');
      if (!date) return 0;
      const days = 30 - Math.floor((Date.now() - date) / 86400000);
      return Math.max(0, days);
    } catch(e) { return 0; }
  },

  toggleTheme() {
    this.isDark = !this.isDark;
    document.body.classList.toggle('dark', this.isDark);
    localStorage.setItem('mdshare_theme', this.isDark ? 'dark' : 'light');
    const icon = document.getElementById('theme-icon');
    if (this.isDark) {
      icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    } else {
      icon.innerHTML = '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
    }
  },

  loadTheme() {
    const saved = localStorage.getItem('mdshare_theme');
    if (saved === 'dark') {
      this.isDark = true;
      document.body.classList.add('dark');
      document.getElementById('theme-icon').innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    }
  },

  initResize() {
    const handle = document.getElementById('resize-handle');
    let isResizing = false;
    handle.addEventListener('mousedown', (e) => {
      isResizing = true;
      handle.classList.add('active');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    });
    document.addEventListener('mousemove', (e) => {
      if (!isResizing) return;
      const area = document.getElementById('editor-area');
      const rect = area.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(25, Math.min(75, pct));
      document.getElementById('editor-pane').style.flex = `${clamped}%`;
      document.getElementById('preview-pane').style.flex = `${100 - clamped}%`;
    });
    document.addEventListener('mouseup', () => {
      if (isResizing) {
        isResizing = false;
        handle.classList.remove('active');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    });
  },

  showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.add('visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.remove('visible'), 2500);
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
  format(type) {
    const ta = this.editor;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const text = ta.value;
    const selected = text.substring(start, end);
    let before, after, replacement;

    switch(type) {
      case 'bold':
        before = text.substring(0, start);
        after = text.substring(end);
        replacement = selected ? `**${selected}**` : '**粗体文字**';
        ta.value = before + replacement + after;
        break;
      case 'italic':
        before = text.substring(0, start);
        after = text.substring(end);
        replacement = selected ? `*${selected}*` : '*斜体文字*';
        ta.value = before + replacement + after;
        break;
      case 'heading':
        replacement = `\n## ${selected || '标题'} \n`;
        ta.value = text.substring(0, start) + replacement + text.substring(end);
        break;
      case 'list':
        replacement = selected.split('\n').map(l => l.trim() ? `- ${l}` : l).join('\n');
        if (!selected) replacement = '- 列表项';
        ta.value = text.substring(0, start) + '\n' + replacement + '\n' + text.substring(end);
        break;
      case 'code':
        before = text.substring(0, start);
        after = text.substring(end);
        replacement = selected.includes('\n')
          ? `\`\`\`\n${selected}\n\`\`\``
          : `\`${selected || '代码'}\``;
        ta.value = before + replacement + after;
        break;
      case 'link':
        before = text.substring(0, start);
        after = text.substring(end);
        replacement = selected ? `[${selected}](url)` : '[链接文字](url)';
        ta.value = before + replacement + after;
        break;
      case 'quote':
        replacement = selected.split('\n').map(l => `> ${l}`).join('\n');
        if (!selected) replacement = '> 引用文字';
        ta.value = text.substring(0, start) + '\n' + replacement + '\n' + text.substring(end);
        break;
      case 'hr':
        ta.value = text.substring(0, start) + '\n\n---\n\n' + text.substring(end);
        break;
    }
    this.onEdit();
    ta.focus();
  },

  exportMd() {
    const text = this.editor.value;
    if (!text.trim()) {
      this.showToast('文档为空，无法导出');
      return;
    }
    const title = this.getDocTitle(text) || 'untitled';
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}.md`;
    a.click();
    URL.revokeObjectURL(url);
    this.showToast('已导出 .md 文件');
  },

  toggleFullscreen() {
    this.isFullscreen = !this.isFullscreen;
    document.body.classList.toggle('fullscreen', this.isFullscreen);
    document.getElementById('btn-fullscreen').classList.toggle('active', this.isFullscreen);
    this.showToast(this.isFullscreen ? '已进入全屏模式' : '已退出全屏模式');
  },

  renderDocList() {
    const list = document.getElementById('doc-list-items');
    try {
      const drafts = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      list.innerHTML = drafts.length === 0
        ? '<div class="doc-list-empty">暂无保存的文档</div>'
        : drafts.map(d => `
          <div class="doc-list-item ${d.id === this.currentDoc ? 'active' : ''}" onclick="App.loadDoc('${d.id}')">
            <div class="doc-list-title">${this.getDocTitle(d.content) || '未命名文档'}</div>
            <div class="doc-list-date">${new Date(d.updatedAt).toLocaleString('zh-CN')}</div>
          </div>
        `).join('');
    } catch(e) { list.innerHTML = '<div class="doc-list-empty">暂无保存的文档</div>'; }
  },

  toggleDocList() {
    document.getElementById('doc-list-panel').classList.toggle('open');
    if (document.getElementById('doc-list-panel').classList.contains('open')) {
      this.renderDocList();
    }
  },

  loadDoc(id) {
    try {
      const drafts = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '[]');
      const doc = drafts.find(d => d.id === id);
      if (doc) {
        this.currentDoc = id;
        this.editor.value = doc.content;
        this.editor.removeAttribute('readonly');
        this.render(doc.content);
        this.updateStats(doc.content);
        document.getElementById('doc-title').textContent = this.getDocTitle(doc.content) || '未命名文档';
        this.updateStatus('success', '已保存');
        this.isDirty = false;
        this.toggleDocList();
        this.renderDocList();
      }
    } catch(e) { /* ignore */ }
  },

  openHelp() {
    document.getElementById('help-modal').classList.add('active');
  },

  showMenu() {
    // For future menu expansion - currently a placeholder
  },
};

