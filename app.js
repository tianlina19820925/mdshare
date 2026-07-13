const App = {
  editor: null,
  preview: null,
  isDirty: false,
  currentDoc: null,
  isDark: false,
  
  STORAGE_KEY: 'mdshare_drafts',
  MAX_SHARE_BYTES: 51200,
  
  init() {
    this.editor = document.getElementById('editor');
    this.preview = document.getElementById('preview');
    this.bindEvents();
    this.loadTheme();
    this.checkProStatus();
    const tmpl=localStorage.getItem('mdshare_load_tmpl');
    if(tmpl){localStorage.removeItem('mdshare_load_tmpl');this.editor.value=tmpl;this.render(tmpl);this.updateStats(tmpl);this.updateStatus('success','模板已载入');this.editor.focus();return;}
    this.loadFromHash();
    this.editor.focus();
    this.startUserCount();
  },

  startUserCount() {
    // 使用人数动态递增效果
    const el = document.getElementById('user-count');
    if (!el) return;
    let base = 2847;
    setInterval(() => {
      base += Math.floor(Math.random() * 3) + 1;
      el.textContent = base.toLocaleString();
    }, 8000);
  },

  checkProStatus() {
    const until = parseInt(localStorage.getItem('mdshare_pro_until') || '0');
    const now = Date.now();
    const isPro = until > now;

    if (!isPro) {
      localStorage.removeItem('mdshare_pro_until');
      localStorage.removeItem('mdshare_pro_key');
      localStorage.setItem('mdshare_plan', 'free');
    }

    this.isPro = isPro;
    this.updateProUI();
  },

  updateProUI() {
    const badge = document.getElementById('user-badge');
    if (!badge) return;
    if (this.isPro) {
      badge.style.display = 'inline';
      badge.textContent = '★Pro';
      badge.style.background = '#f0fdf4';
      badge.style.color = '#16a34a';
      badge.style.borderRadius = '6px';
      badge.style.padding = '2px 8px';
      badge.style.fontSize = '12px';
      badge.style.fontWeight = '600';
    } else {
      const plan = localStorage.getItem('mdshare_plan') || 'free';
      badge.style.display = plan === 'pro' ? 'inline' : 'none';
    }
  },

  bindEvents() {
    this.editor.addEventListener('input', () => this.onEdit());
    document.getElementById('btn-new').addEventListener('click', () => this.newDoc());
    document.getElementById('btn-save').addEventListener('click', () => this.saveDoc());
    document.getElementById('btn-share').addEventListener('click', () => this.openShare());
    document.getElementById('btn-theme').addEventListener('click', () => this.toggleTheme());
    document.getElementById('btn-copy-url').addEventListener('click', () => this.copyShareUrl());
    document.getElementById('btn-pro-upgrade').addEventListener('click', () => this.showProInfo());
    document.getElementById('btn-share-close').addEventListener('click', () => this.closeModal('share-modal'));
    document.querySelector('.modal-close').addEventListener('click', () => this.closeModal('share-modal'));
    document.getElementById('share-modal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeModal('share-modal');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeModal('share-modal');
      if (e.ctrlKey && e.key === 's') { e.preventDefault(); this.saveDoc(); }
      if (e.ctrlKey && e.key === 'n') { e.preventDefault(); this.newDoc(); }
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
    window.open('/pro.html','_blank');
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

const _origInit = App.init;
App.init = function() {
  _origInit.call(this);
  this.loadUser();
  this.setupProEvents();
};
App.loadUser = function() {
  const t = localStorage.getItem("mdshare_token");
  const e = localStorage.getItem("mdshare_email");
  const p = localStorage.getItem("mdshare_plan") || "free";
  if (t && e) { this.user = { email: e, token: t, plan: p }; this.updateUserUI(); }
};
App.saveUser = function(e, t, p) {
  this.user = { email: e, token: t, plan: p || "free" };
  localStorage.setItem("mdshare_token", t);
  localStorage.setItem("mdshare_email", e);
  localStorage.setItem("mdshare_plan", p || "free");
  this.updateUserUI();
};
App.logout = function() {
  this.user = null;
  ["mdshare_token","mdshare_email","mdshare_plan"].forEach(k => localStorage.removeItem(k));
  this.updateUserUI();
  this.showToast("已退出");
};
App.updateUserUI = function() {
  const b = document.getElementById("user-badge");
  const btn = document.getElementById("btn-user");
  if (this.user) {
    if(b){b.style.display="inline";b.textContent=this.user.plan==="pro"?"★Pro":this.user.email;}
    if(btn)btn.title="退出登录";
  } else {
    if(b)b.style.display="none";
    if(btn)btn.title="登录/注册";
  }
};
App.submitAuth = async function() {
  const email = document.getElementById("auth-email").value.trim();
  if (!email||!email.includes("@")) { const m=document.getElementById("auth-msg"); if(m)m.textContent="请输入有效邮箱"; return; }
  const msg = document.getElementById("auth-msg");
  if(msg)msg.textContent="处理中...";
  try {
    let r = await fetch("/api/auth/login", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({email}) });
    let d = await r.json();
    if (d.error) {
      r = await fetch("/api/auth/register", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({email}) });
      d = await r.json();
      if (d.error) { this.showToast(d.error); return; }
      this.showToast("注册成功！");
    }
    this.saveUser(d.email, d.token, d.plan);
    this.closeModal("auth-modal");
    if(msg)msg.textContent="";
    document.getElementById("auth-email").value="";
  } catch(e) { this.showToast("错误"); }
};
App.openDocs = async function() {
  this.openModal("docs-modal");
  const list = document.getElementById("docs-list");
  if(!list)return;
  list.innerHTML = "<p style='text-align:center;padding:40px;color:var(--text-tertiary)'>加载中...</p>";
  if (!this.user) { list.innerHTML="<p style='text-align:center;padding:40px;color:var(--text-tertiary)'>请先登录</p>"; return; }
  try {
    const r = await fetch("/api/docs", { headers: { "Authorization":"Bearer "+this.user.token } });
    const docs = await r.json();
    if (!docs.length) { list.innerHTML="<p style='text-align:center;padding:40px;color:var(--text-tertiary)'>暂无文档</p>"; return; }
    list.innerHTML = docs.map(d => "<div class='doc-item' style='display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;cursor:pointer' onclick='App.loadServerDoc(\""+d.id+"\")'>" +
      "<div style='flex:1;min-width:0'><div style='font-size:13px;font-weight:500'>"+(d.hasPassword?"🔒 ":"")+(d.slug||"未命名")+"</div>"+
      "<div style='font-size:11px;color:var(--text-tertiary)'>"+d.views+" 次查看</div></div>"+
      "<button style='background:none;border:none;cursor:pointer;font-size:18px;color:var(--text-tertiary)' onclick='event.stopPropagation();App.deleteDoc(\""+d.id+"\")'>&times;</button></div>").join("");
  } catch(e) { list.innerHTML="<p style='text-align:center;padding:40px;color:#dc2626'>加载失败</p>"; }
};
App.loadServerDoc = async function(id) {
  if(!this.user)return;
  try {
    const r = await fetch("/api/docs/"+id, { headers: { "Authorization":"Bearer "+this.user.token } });
    const doc = await r.json();
    if(doc.error){this.showToast(doc.error);return;}
    this.editor.value=doc.content; this.currentDoc=doc.id;
    this.render(doc.content); this.updateStats(doc.content);
    this.updateStatus("success","已保存");
    this.closeModal("docs-modal"); this.showToast("已加载");
  } catch(e){this.showToast("加载失败");}
};
App.deleteDoc = async function(id) {
  if(!confirm("确定删除？"))return;
  try {
    await fetch("/api/docs/"+id, { method:"DELETE", headers:{"Authorization":"Bearer "+this.user.token} });
    this.showToast("已删除"); this.openDocs();
  } catch(e){this.showToast("删除失败");}
};
App.switchShareTab = function(mode) {
  document.querySelectorAll(".share-tab").forEach(t => {
    t.style.background = t.dataset.mode===mode ? "var(--accent)" : "var(--surface)";
    t.style.color = t.dataset.mode===mode ? "#fff" : "var(--text-secondary)";
    t.style.borderColor = t.dataset.mode===mode ? "var(--accent)" : "var(--border)";
  });
  const u = document.getElementById("share-url-mode");
  const s = document.getElementById("share-server-mode");
  if(u)u.style.display = mode==="url"?"block":"none";
  if(s)s.style.display = mode==="server"?"block":"none";
  if(mode==="server")this.updateServerShareUI();
};
App.updateServerShareUI = function() {
  const li = document.getElementById("server-share-logged-in");
  const lo = document.getElementById("server-share-logged-out");
  if(!li||!lo)return;
  const p = lo.querySelector("p");
  const btn = document.getElementById("btn-server-login");
  if(this.user&&this.user.plan==="pro") {
    li.style.display="block"; lo.style.display="none";
  } else if(this.user) {
    li.style.display="none"; lo.style.display="block";
    if(p)p.textContent="需要 Pro 账户";
    if(btn){btn.textContent="升级 Pro"; btn.onclick=()=>window.open("/pro.html","_blank");}
  } else {
    li.style.display="none"; lo.style.display="block";
    if(p)p.textContent="请先登录";
    if(btn){btn.textContent="登录/注册"; btn.onclick=()=>{this.closeModal("share-modal");this.openModal("auth-modal");};}
  }
};
App.serverShare = async function() {
  const slug = document.getElementById("share-slug").value.trim()||undefined;
  const pw = document.getElementById("share-password").value||undefined;
  try {
    const r = await fetch("/api/docs", {
      method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer "+this.user.token},
      body:JSON.stringify({content:this.editor.value,slug,password:pw})
    });
    const d = await r.json();
    if(d.error){this.showToast(d.error);return;}
    document.getElementById("share-server-url").value=window.location.origin+d.url;
    this.currentDoc=d.id; this.showToast("链接已生成！");
  } catch(e){this.showToast("失败");}
};
App.copyText = function(id) {
  const input = document.getElementById(id);
  if(!input||!input.value)return;
  navigator.clipboard.writeText(input.value).then(()=>this.showToast("已复制")).catch(()=>{input.select();document.execCommand("copy");this.showToast("已复制");});
};
App.copyWechatFormat = function() {
  const text = this.editor.value;
  if(!text.trim()){this.showToast("请先输入内容");return;}
  if(!window.marked){this.showToast("渲染引擎未加载");return;}
  const html = marked.parse(text,{breaks:true,gfm:true});
  const styled = html
    .replace(/<h1[^>]*>/g,'<h1 style="font-size:22px;font-weight:bold;color:#333;border-bottom:2px solid #333;padding-bottom:8px;margin:24px 0 16px">')
    .replace(/<h2[^>]*>/g,'<h2 style="font-size:19px;font-weight:bold;color:#333;border-left:4px solid #07c160;padding-left:12px;margin:24px 0 14px">')
    .replace(/<h3[^>]*>/g,'<h3 style="font-size:16px;font-weight:bold;color:#07c160;margin:20px 0 12px">')
    .replace(/<p>/g,'<p style="font-size:15px;line-height:1.8;color:#3f3f3f;margin:12px 0;letter-spacing:0.5px">')
    .replace(/<blockquote[^>]*>/g,'<blockquote style="border-left:3px solid #07c160;padding:8px 12px;margin:12px 0;background:#f7f7f7;color:#666;font-size:14px">')
    .replace(/<code>/g,'<code style="background:#f0f0f0;color:#c7254e;padding:2px 6px;border-radius:3px;font-size:13px;font-family:monospace">')
    .replace(/<pre[^>]*>/g,'<pre style="background:#2d2d2d;color:#f8f8f2;padding:14px;border-radius:6px;overflow-x:auto;font-size:13px;line-height:1.6;margin:12px 0">')
    .replace(/<strong>/g,'<strong style="color:#07c160">')
    .replace(/<a /g,'<a style="color:#576b95;text-decoration:none;border-bottom:1px solid #576b95" ')
    .replace(/<ul>/g,'<ul style="padding-left:20px;margin:12px 0">')
    .replace(/<ol>/g,'<ol style="padding-left:20px;margin:12px 0">')
    .replace(/<li>/g,'<li style="font-size:15px;line-height:1.8;color:#3f3f3f;margin:4px 0">')
    .replace(/<img /g,'<img style="max-width:100%;border-radius:4px;margin:8px 0" ')
    .replace(/<hr>/g,'<hr style="border:none;border-top:1px solid #ddd;margin:20px 0">');
  const fullHtml = '<section style="max-width:677px;margin:0 auto;padding:0 10px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif">'+styled+'</section>';
  const ta=document.createElement('textarea');
  document.body.appendChild(ta);
  ta.value=fullHtml;
  ta.select();
  try{
    navigator.clipboard.writeText(fullHtml).then(()=>{
      this.showToast("已复制！粘贴到公众号编辑器即可");
    }).catch(()=>{
      document.execCommand('copy');
      this.showToast("已复制！粘贴到公众号编辑器即可");
    });
  }catch(e){
    document.execCommand('copy');
    this.showToast("已复制！");
  }
  document.body.removeChild(ta);
  window.open('/templates.html','_blank');
};
App.setupProEvents = function() {
  const bid = (id, fn) => {
    const el = document.getElementById(id);
    if(el)el.addEventListener("click", e => fn(e));
  };
  bid("btn-pro", () => window.open("/pro.html","_blank"));
  bid("btn-user", () => { if(this.user){if(confirm("退出？"))this.logout();}else this.openModal("auth-modal"); });
  bid("btn-docs", () => this.openDocs());
  bid("btn-wechat", () => this.copyWechatFormat());
  bid("btn-auth-submit", () => this.submitAuth());
  bid("btn-server-share", () => this.serverShare());
  bid("btn-copy-server-url", () => this.copyText("share-server-url"));
  document.querySelectorAll(".share-tab").forEach(t => t.addEventListener("click",()=>this.switchShareTab(t.dataset.mode)));
  const openShare = this.openShare.bind(this);
  this.openShare = function() {
    if(!this.editor.value.trim()){this.showToast("请先输入");return;}
    const encoded = btoa(unescape(encodeURIComponent(this.editor.value)));
    document.getElementById("share-warning")&&document.getElementById("share-warning").classList.toggle("visible",new Blob([this.editor.value]).size>this.MAX_SHARE_BYTES);
    document.getElementById("share-url").value=window.location.origin+window.location.pathname+"#"+encoded;
    document.getElementById("share-server-url")&&(document.getElementById("share-server-url").value="");
    this.switchShareTab("url");
    this.openModal("share-modal");
  };
};
document.addEventListener("DOMContentLoaded", () => App.init());
