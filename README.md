# MarkDown — 在线 Markdown 编辑器与分享服务

简洁优雅的在线 Markdown 编辑器，支持实时预览、一键分享。

## 功能

- **实时编辑预览** — 左右分栏，输入即预览，支持 GFM 语法
- **一键分享** — 编码到 URL，无需注册即可分享，接收者打开链接直接查看
- **本地保存** — 自动保存到浏览器，关闭不丢失
- **暗色模式** — 亮色/暗色一键切换
- **代码高亮** — 代码块自动语法高亮
- **响应式** — 桌面/移动端均可使用

## 技术栈

- 前端: 原生 HTML/CSS/JavaScript, marked.js
- 后端: Node.js + Express (Pro 功能)
- 存储: localStorage (免费版) / JSON 文件 (Pro)

## 定价方案

### 免费版
- 在线编辑 + 实时预览
- URL 编码分享（无服务器存储）
- 本地自动保存
- 暗色模式

### Pro 版 — ¥9.9/月
- 自定义短链接 (yoursite.com/doc/your-slug)
- 密码保护
- 访问统计
- 更大文档限制 (500KB)
- 无广告

### 企业版 — ¥99/月
- 自定义域名
- 私有部署
- API 接入
- 无限文档
- 优先支持

## 快速开始

```bash
# 安装依赖
npm install

# 启动服务
npm start

# 打开浏览器访问
# http://localhost:3000
```

## 部署（免费版）

免费版是纯静态页面，可直接部署到：

1. **GitHub Pages** — 将 `index.html`、`styles.css`、`app.js` 上传到仓库即可
2. **Netlify / Vercel** — 拖拽文件夹即可部署

## 项目结构

```
mdshare/
├── index.html          # 主页面
├── styles.css          # 样式
├── app.js              # 前端逻辑
├── server.js           # Express 后端 (Pro 功能)
├── package.json        # 项目配置
└── data/               # 文档存储目录
```

## License

MIT
