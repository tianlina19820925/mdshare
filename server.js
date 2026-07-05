const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const DOCS_FILE = path.join(DATA_DIR, "docs.json");
const KEYS_FILE = path.join(DATA_DIR, "license-keys.json");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
[USERS_FILE, DOCS_FILE, KEYS_FILE, ORDERS_FILE].forEach(f => {
  if (!fs.existsSync(f)) fs.writeFileSync(f, "[]");
});

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf-8")); }
  catch { return []; }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function genToken() {
  return crypto.randomBytes(24).toString("hex");
}
function genLicenseKey() {
  const p = crypto.randomBytes(6).toString("hex").toUpperCase();
  const q = crypto.randomBytes(6).toString("hex").toUpperCase();
  return "MD-" + p.slice(0,4) + "-" + p.slice(4) + "-" + q.slice(0,4) + "-" + q.slice(4);
}
function hashPw(pw) {
  return crypto.createHash("sha256").update(pw).digest("hex").slice(0, 16);
}
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "doc";
}

// Auth middleware
function auth(req, res, next) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "请先登录" });
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.token === token);
  if (!user) return res.status(401).json({ error: "登录已过期" });
  req.user = user;
  next();
}

app.use(express.json({ limit: "2mb" }));

// ============== AUTH ==============
app.post("/api/auth/register", (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes("@")) return res.status(400).json({ error: "请输入有效邮箱" });
  const users = readJSON(USERS_FILE);
  if (users.find(u => u.email === email)) return res.status(400).json({ error: "该邮箱已注册" });
  const token = genToken();
  users.push({ email, token, plan: "free", createdAt: Date.now(), docs: 0, maxDocs: 10 });
  writeJSON(USERS_FILE, users);
  res.json({ email, token, plan: "free", maxDocs: 10 });
});

app.post("/api/auth/login", (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "请输入邮箱" });
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.email === email);
  if (!user) return res.status(400).json({ error: "该邮箱未注册" });
  user.token = genToken();
  writeJSON(USERS_FILE, users);
  res.json({ email: user.email, token: user.token, plan: user.plan, maxDocs: user.maxDocs });
});

app.get("/api/auth/me", auth, (req, res) => {
  res.json({ email: req.user.email, plan: req.user.plan, maxDocs: req.user.maxDocs, docs: req.user.docs || 0 });
});

// ============== DOCS ==============
app.post("/api/docs", auth, (req, res) => {
  const { content, slug, password } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: "内容不能为空" });
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.token === req.user.token);
  if ((user.docs || 0) >= user.maxDocs) return res.status(403).json({ error: "文档数量已达上限，升级 Pro 可创建更多" });

  const docs = readJSON(DOCS_FILE);
  let docSlug = slug ? slugify(slug) : null;
  if (docSlug && docs.find(d => d.slug === docSlug && d.userId === user.email)) {
    return res.status(400).json({ error: "该短链已被使用" });
  }
  const id = Date.now().toString(36) + crypto.randomBytes(4).toString("hex");
  const doc = {
    id,
    slug: docSlug || id,
    content,
    password: password ? hashPw(password) : null,
    userId: user.email,
    plan: user.plan,
    views: 0,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  docs.push(doc);
  writeJSON(DOCS_FILE, docs);
  user.docs = (user.docs || 0) + 1;
  writeJSON(USERS_FILE, users);
  res.json({ id, slug: doc.slug, url: "/doc/" + doc.slug });
});

app.get("/api/docs", auth, (req, res) => {
  const docs = readJSON(DOCS_FILE);
  const my = docs.filter(d => d.userId === req.user.email).map(d => ({
    id: d.id, slug: d.slug, views: d.views, hasPassword: !!d.password,
    createdAt: d.createdAt, updatedAt: d.updatedAt, preview: d.content.slice(0, 100)
  }));
  res.json(my);
});

app.get("/api/docs/:id", auth, (req, res) => {
  const docs = readJSON(DOCS_FILE);
  const doc = docs.find(d => (d.id === req.params.id || d.slug === req.params.id) && d.userId === req.user.email);
  if (!doc) return res.status(404).json({ error: "文档不存在" });
  res.json({ id: doc.id, slug: doc.slug, content: doc.content, views: doc.views, hasPassword: !!doc.password, createdAt: doc.createdAt, updatedAt: doc.updatedAt });
});

app.put("/api/docs/:id", auth, (req, res) => {
  const docs = readJSON(DOCS_FILE);
  const idx = docs.findIndex(d => (d.id === req.params.id || d.slug === req.params.id) && d.userId === req.user.email);
  if (idx === -1) return res.status(404).json({ error: "文档不存在" });
  const { content, password } = req.body;
  if (content !== undefined) docs[idx].content = content;
  if (password !== undefined) docs[idx].password = password ? hashPw(password) : null;
  docs[idx].updatedAt = Date.now();
  writeJSON(DOCS_FILE, docs);
  res.json({ ok: true });
});

app.delete("/api/docs/:id", auth, (req, res) => {
  const docs = readJSON(DOCS_FILE);
  const idx = docs.findIndex(d => (d.id === req.params.id || d.slug === req.params.id) && d.userId === req.user.email);
  if (idx === -1) return res.status(404).json({ error: "文档不存在" });
  docs.splice(idx, 1);
  writeJSON(DOCS_FILE, docs);
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.email === req.user.email);
  if (user) { user.docs = Math.max(0, (user.docs || 0) - 1); writeJSON(USERS_FILE, users); }
  res.json({ ok: true });
});

// ============== PUBLIC VIEW ==============
app.post("/api/doc/verify-password", (req, res) => {
  const { slug, password } = req.body;
  if (!slug || !password) return res.status(400).json({ error: "缺少参数" });
  const docs = readJSON(DOCS_FILE);
  const doc = docs.find(d => d.slug === slug || d.id === slug);
  if (!doc) return res.status(404).json({ error: "文档不存在" });
  if (!doc.password) return res.json({ ok: true });
  if (hashPw(password) !== doc.password) return res.status(403).json({ error: "密码错误" });
  res.json({ ok: true });
});

app.get("/api/doc/:slug", (req, res) => {
  const docs = readJSON(DOCS_FILE);
  const doc = docs.find(d => d.slug === req.params.slug || d.id === req.params.slug);
  if (!doc) return res.status(404).json({ error: "文档不存在" });
  return res.json({
    id: doc.id, slug: doc.slug, hasPassword: !!doc.password,
    views: doc.views, createdAt: doc.createdAt
  });
});

app.get("/doc/:slug", (req, res) => {
  const docs = readJSON(DOCS_FILE);
  const doc = docs.find(d => d.slug === req.params.slug || d.id === req.params.slug);
  if (!doc) return res.status(404).send("<!DOCTYPE html><html><body style='font-family:sans-serif;padding:40px;text-align:center'><h1>404</h1><p>文档不存在</p><a href='/'>返回首页</a></body></html>");

  doc.views++;
  writeJSON(DOCS_FILE, docs);

  const hasPassword = !!doc.password;
  const content = JSON.stringify(doc.content);
  const viewCount = doc.views;

  if (req.query.pw) {
    if (hashPw(req.query.pw) !== doc.password) {
      return res.send(renderDocPage({ hasPassword: true, error: "密码错误", slug: doc.slug }));
    }
    return res.send(renderDocPage({ hasPassword: false, content: doc.content, views: viewCount, slug: doc.slug }));
  }

  if (hasPassword) {
    return res.send(renderDocPage({ hasPassword: true, slug: doc.slug }));
  }

  res.send(renderDocPage({ hasPassword: false, content: doc.content, views: viewCount }));
});

function renderDocPage(opts) {
  if (opts.hasPassword) {
    return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>受保护的文档 - MarkDown</title><link rel="stylesheet" href="/styles.css"><style>body{display:flex;align-items:center;justify-content:center;min-height:100vh;background:var(--bg);}.pw-box{background:var(--surface);padding:32px;border-radius:12px;box-shadow:var(--shadow-md);width:360px;max-width:90vw;text-align:center;}h2{margin-bottom:8px;font-size:18px;}p{color:var(--text-secondary);font-size:13px;margin-bottom:20px;}.pw-input{width:100%;padding:10px 14px;border:1px solid var(--border);border-radius:6px;font-size:14px;outline:none;margin-bottom:12px;}.pw-input:focus{border-color:var(--accent);}.pw-btn{width:100%;padding:10px;background:var(--accent);color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;}.pw-btn:hover{background:var(--accent-hover);}.error{color:#dc2626;font-size:12px;margin-top:8px;}</style></head><body><div class="pw-box"><h2>🔒 受保护的文档</h2><p>请输入密码查看此文档</p><form method="GET" action=""><input class="pw-input" type="password" name="pw" placeholder="输入密码" autofocus>' + (opts.error ? '<div class="error">' + opts.error + '</div>' : '') + '<button class="pw-btn" type="submit">查看文档</button></form></div></body></html>';
  }
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>MarkDown 分享</title><link rel="stylesheet" href="/styles.css"><style>#app{display:block;padding:40px;max-width:800px;margin:0 auto;min-height:100vh;}#preview h1{margin-top:0;}.back-link{display:inline-flex;align-items:center;gap:6px;margin-bottom:24px;padding:6px 12px;border-radius:6px;color:var(--text-secondary);text-decoration:none;font-size:13px;}.back-link:hover{background:var(--surface-hover);color:var(--text);}.doc-footer{margin-top:40px;padding-top:16px;border-top:1px solid var(--border-light);font-size:12px;color:var(--text-tertiary);text-align:center;}</style></head><body><div id="app"><a href="/" class="back-link">&larr; 返回编辑器</a><div id="preview"></div><div class="doc-footer">' + opts.views + ' 次查看 &middot; 通过 MarkDown 分享</div></div><script src="https://cdn.jsdelivr.net/npm/marked@15.0.7/marked.min.js"></script><script>document.getElementById("preview").innerHTML=marked.parse(' + JSON.stringify(opts.content) + ',{breaks:true,gfm:true});</script></body></html>';
}

// ============== PRO / LICENSE ==============
app.post("/api/pro/generate-key", auth, (req, res) => {
  if (req.user.email !== "admin@mdshare.com") return res.status(403).json({ error: "仅管理员可生成激活码" });
  const { months } = req.body;
  const keys = readJSON(KEYS_FILE);
  const key = genLicenseKey();
  keys.push({ key, email: null, months: months || 1, plan: "pro", createdAt: Date.now(), activatedAt: null });
  writeJSON(KEYS_FILE, keys);
  res.json({ key });
});

app.post("/api/pro/activate", (req, res) => {
  const { email, key } = req.body;
  if (!email || !key) return res.status(400).json({ error: "缺少参数" });
  const keys = readJSON(KEYS_FILE);
  const k = keys.find(k2 => k2.key === key.toUpperCase());
  if (!k) return res.status(400).json({ error: "激活码无效" });
  if (k.email) return res.status(400).json({ error: "该激活码已被使用" });
  k.email = email;
  k.activatedAt = Date.now();
  writeJSON(KEYS_FILE, keys);
  const users = readJSON(USERS_FILE);
  let user = users.find(u => u.email === email);
  if (!user) {
    const token = genToken();
    user = { email, token, plan: "pro", createdAt: Date.now(), docs: 0, maxDocs: 100 };
    users.push(user);
  } else {
    user.plan = "pro";
    user.maxDocs = 100;
  }
  writeJSON(USERS_FILE, users);
  res.json({ email, plan: "pro", maxDocs: 100 });
});

app.post("/api/pro/checkout", (req, res) => {
  const { email, method } = req.body;
  if (!email) return res.status(400).json({ error: "请输入邮箱" });
  const orders = readJSON(ORDERS_FILE);
  const orderId = "MD" + Date.now().toString(36).toUpperCase();
  orders.push({
    id: orderId, email, method: method || "alipay",
    amount: 9.9, plan: "pro", status: "pending", createdAt: Date.now()
  });
  writeJSON(ORDERS_FILE, orders);
  res.json({
    orderId,
    amount: 9.9,
    qrCode: "/pro.html?order=" + orderId,
    alipayInfo: "请转账 ¥9.9 到支付宝账号：your@email.com，备注订单号 " + orderId + "，我们会在24小时内激活。"
  });
});

app.get("/api/pro/orders", auth, (req, res) => {
  const orders = readJSON(ORDERS_FILE);
  const mine = orders.filter(o => o.email === req.user.email);
  res.json(mine);
});

// Verify order (admin only, or auto-verify for demo)
app.post("/api/pro/verify", auth, (req, res) => {
  const { orderId } = req.body;
  const orders = readJSON(ORDERS_FILE);
  const order = orders.find(o => o.id === orderId);
  if (!order) return res.status(404).json({ error: "订单不存在" });
  order.status = "completed";
  writeJSON(ORDERS_FILE, orders);
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.email === order.email);
 if (user) { user.plan = "pro"; user.maxDocs = 100; writeJSON(USERS_FILE, users); }
 res.json({ ok: true });
});
const { alipaySdk, isConfigured, getNotifyUrl, getReturnUrl, getConfigStatus, getQrcodeImagePath, getReceiverInfo, hasQrcodeImage } = require('./alipay-config');
// ============== WECHAT PAYMENT ==============
const WECHAT_QRCODE_FILE = path.join(DATA_DIR, "wechat-qrcode.png");

app.get("/api/wechat/qrcode-image", (req, res) => {
  if (fs.existsSync(WECHAT_QRCODE_FILE)) {
    res.set('Cache-Control', 'public, max-age=86400');
    return res.sendFile(WECHAT_QRCODE_FILE);
  }
  res.status(404).json({ error: "未设置微信收款码" });
});

app.post("/api/wechat/pay", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: "请输入邮箱" });
    const orders = readJSON(ORDERS_FILE);
    const orderId = "MD" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString("hex").toUpperCase();
    const order = { id: orderId, email, method: "wechat", amount: 9.9, plan: "pro", status: "pending", createdAt: Date.now() };
    orders.push(order);
    writeJSON(ORDERS_FILE, orders);
    if (fs.existsSync(WECHAT_QRCODE_FILE)) {
      return res.json({ orderId, amount: 9.9, mode: "qrcode_image", qrCodeImageUrl: "/api/wechat/qrcode-image", message: "请使用微信扫描下方二维码完成支付" });
    }
    return res.json({ orderId, amount: 9.9, mode: "simulation", message: "未设置微信收款码图片" });
  } catch (err) {
    console.error("微信支付错误:", err);
    res.status(500).json({ error: "服务器内部错误" });
  }
});


// ============== ALIPAY PAYMENT ==============
// 提供静态收款码图片
app.get("/api/alipay/qrcode-image", (req, res) => {
  const imgPath = getQrcodeImagePath();
  if (imgPath) {
    const ext = require('path').extname(imgPath).toLowerCase();
    res.set('Cache-Control', 'public, max-age=86400');
    return res.sendFile(imgPath);
  }
  res.status(404).json({ error: "未设置收款码" });
});

// 支付宝支付集成: 当面付(QR码) + 电脑网站支付(跳转)
// ============================================

// 提供静态收款码图片
app.get("/api/alipay/qrcode-image", (req, res) => {
  const imgPath = getQrcodeImagePath();
  if (imgPath) {
    const ext = require("path").extname(imgPath).toLowerCase();
    res.set("Cache-Control", "public, max-age=86400");
    return res.sendFile(imgPath);
  }
  res.status(404).json({ error: "未设置收款码" });
});

// 获取支付配置状态
app.get("/api/alipay/config", (req, res) => {
  res.json(getConfigStatus());
});

// 创建支付宝预下单
app.post("/api/alipay/pay", async (req, res) => {
  try {
    const { email, method = "precreate" } = req.body;
    if (!email) return res.status(400).json({ error: "请输入邮箱" });

    const orders = readJSON(ORDERS_FILE);
    const orderId = "MD" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString("hex").toUpperCase();
    const outTradeNo = "MD" + Date.now() + crypto.randomBytes(4).toString("hex");
    const order = { id: orderId, email, method: "alipay", amount: 9.9, plan: "pro", status: "pending", createdAt: Date.now(), outTradeNo };
    orders.push(order);
    writeJSON(ORDERS_FILE, orders);

    if (!isConfigured) {
      if (hasQrcodeImage) {
        return res.json({ orderId, outTradeNo, amount: 9.9, mode: "qrcode_image",
          qrCodeImageUrl: "/api/alipay/qrcode-image", receiver: getReceiverInfo(),
          message: "请使用支付宝扫描下方二维码完成支付" });
      }
      return res.json({ orderId, outTradeNo, amount: 9.9, mode: "simulation",
        message: "模拟模式。请设置 ALIPAY_APP_ID / ALIPAY_PRIVATE_KEY 或上传收款码图片到 data/alipay-qrcode.png" });
    }

    const subject = "MarkDown Pro 月度订阅";
    const totalAmount = "9.90";
    const notifyUrl = getNotifyUrl(req);
    const returnUrl = getReturnUrl(req);

    if (method === "qrcode_image") {
      if (!hasQrcodeImage) return res.status(400).json({ error: "未设置收款码图片" });
      return res.json({ orderId, outTradeNo, amount: 9.9, mode: "qrcode_image", qrCodeImageUrl: "/api/alipay/qrcode-image", receiver: getReceiverInfo(), message: "扫码支付" });
    }

    if (method === "page") {
      const formHtml = alipaySdk.pageExecute("alipay.trade.page.pay", "POST", {
        return_url: returnUrl, notify_url: notifyUrl,
        bizContent: { outTradeNo, productCode: "FAST_INSTANT_TRADE_PAY", totalAmount, subject,
          body: "MarkDown Pro 月度订阅 ¥9.9", qrPayMode: 2, qrcodeWidth: 200 } });
      return res.json({ orderId, outTradeNo, amount: 9.9, mode: "page", qrCode: null, redirectForm: formHtml });
    }

    const result = await alipaySdk.exec("alipay.trade.precreate", {
      notify_url: notifyUrl,
      bizContent: { outTradeNo, totalAmount, subject, body: "MarkDown Pro 月度订阅 ¥9.9", qrCodeTimeoutExpress: "30m" } });

    if (result.code !== "10000") {
      return res.status(500).json({ error: "支付创建失败: " + (result.sub_msg || result.msg) });
    }
    res.json({ orderId, outTradeNo, amount: 9.9, mode: "qr", qrCode: result.qrCode });

  } catch (err) {
    console.error("支付宝支付错误:", err);
    res.status(500).json({ error: "服务器内部错误" });
  }
});

// 查询订单支付状态
app.get("/api/alipay/status/:orderId", async (req, res) => {
  try {
    const orders = readJSON(ORDERS_FILE);
    const order = orders.find(o => o.id === req.params.orderId);
    if (!order) return res.status(404).json({ error: "订单不存在" });
    if (order.status === "completed") return res.json({ status: "completed", orderId: order.id });

    if (isConfigured && order.outTradeNo) {
      const result = await alipaySdk.exec("alipay.trade.query", {
        bizContent: { outTradeNo: order.outTradeNo } });
      if (result.code === "10000" && result.tradeStatus === "TRADE_SUCCESS") {
        order.status = "completed";
        writeJSON(ORDERS_FILE, orders);
        const users = readJSON(USERS_FILE);
        let user = users.find(u => u.email === order.email);
        if (!user) { const t = crypto.randomBytes(24).toString('hex'); user = { email: order.email, token: t, plan: "pro", createdAt: Date.now(), docs: 0, maxDocs: 100 }; users.push(user); }
        else { user.plan = "pro"; user.maxDocs = 100; }
        writeJSON(USERS_FILE, users);
        return res.json({ status: "completed", orderId: order.id });
      }
      if (result.tradeStatus === "TRADE_CLOSED") return res.json({ status: "closed", orderId: order.id });
      return res.json({ status: "pending", orderId: order.id });
    }
    res.json({ status: "pending", orderId: order.id });
  } catch (err) {
    console.error("查询错误:", err);
    res.status(500).json({ error: "查询失败" });
  }
});


// 用户确认已扫码支付
app.post("/api/alipay/confirm", (req, res) => {
  const { orderId, email } = req.body;
  if (!orderId || !email) return res.status(400).json({ error: "缺少参数" });
  const orders = readJSON(ORDERS_FILE);
  const order = orders.find(o => o.id === orderId && o.email === email);
  if (!order) return res.status(404).json({ error: "订单不存在" });
  if (order.status === "completed") return res.json({ status: "completed", orderId });
  const autoConfirm = process.env.ALIPAY_AUTO_CONFIRM === 'true' || !isConfigured;
  if (autoConfirm) {
    order.status = "completed";
    writeJSON(ORDERS_FILE, orders);
    const users = readJSON(USERS_FILE);
    let user = users.find(u => u.email === order.email);
    if (!user) { const t = crypto.randomBytes(24).toString('hex'); user = { email: order.email, token: t, plan: "pro", createdAt: Date.now(), docs: 0, maxDocs: 100 }; users.push(user); }
    else { user.plan = "pro"; user.maxDocs = 100; }
    writeJSON(USERS_FILE, users);
    return res.json({ status: "completed", orderId, plan: "pro" });
  }
  order.status = "review";
  writeJSON(ORDERS_FILE, orders);
  res.json({ status: "review", message: "已收到确认" });
});

// 支付宝异步通知
app.post("/api/alipay/notify", async (req, res) => {
  try {
    const data = req.body;
    if (!data) return res.status(400).send("failure");
    if (isConfigured) {
      if (!alipaySdk.checkNotifySign(data)) { console.error("验签失败"); return res.status(400).send("failure"); }
    }
    const { out_trade_no, trade_status } = data;
    if (trade_status === "TRADE_SUCCESS" || trade_status === "TRADE_FINISHED") {
      const orders = readJSON(ORDERS_FILE);
      const order = orders.find(o => o.outTradeNo === out_trade_no);
      if (order && order.status !== "completed") {
        order.status = "completed";
        writeJSON(ORDERS_FILE, orders);
        const users = readJSON(USERS_FILE);
        let user = users.find(u => u.email === order.email);
        if (!user) { const t = crypto.randomBytes(24).toString('hex'); user = { email: order.email, token: t, plan: "pro", createdAt: Date.now(), docs: 0, maxDocs: 100 }; users.push(user); }
        else { user.plan = "pro"; user.maxDocs = 100; }
        writeJSON(USERS_FILE, users);
        console.log("支付成功:", order.id, order.email);
      }
    }
    res.send("success");
  } catch (err) { console.error("通知错误:", err); res.status(500).send("failure"); }
});

// 模拟支付完成 (开发/沙箱模式)
app.post("/api/alipay/simulate", (req, res) => {
  const { orderId } = req.body;
  if (!orderId) return res.status(400).json({ error: "缺少订单号" });
  const orders = readJSON(ORDERS_FILE);
  const order = orders.find(o => o.id === orderId);
  if (!order) return res.status(404).json({ error: "订单不存在" });
  if (order.status === "completed") return res.json({ status: "completed", orderId });
  order.status = "completed";
  writeJSON(ORDERS_FILE, orders);
  const users = readJSON(USERS_FILE);
  let user = users.find(u => u.email === order.email);
  if (!user) { const t = crypto.randomBytes(24).toString('hex'); user = { email: order.email, token: t, plan: "pro", createdAt: Date.now(), docs: 0, maxDocs: 100 }; users.push(user); }
  else { user.plan = "pro"; user.maxDocs = 100; }
  writeJSON(USERS_FILE, users);
  console.log("模拟支付完成:", orderId, order.email);
  res.json({ status: "completed", orderId });
});

// ============== STATIC ==============
app.use(express.json({ limit: "2mb" }));
app.use(express.static(__dirname));

app.listen(PORT, function() {
  console.log("MarkDown Pro 已启动:");
  console.log("  http://localhost:" + PORT);
  console.log("");
  console.log("免费版: 本地编辑 + URL 分享");
  console.log("Pro 版: 服务器存储 + 自定义短链 + 密码保护 + 统计分析");
  console.log("定价: ¥9.9/月");
});

app.post("/api/data/delete", auth, (req, res) => {
  // Delete all user docs
  const docs = readJSON(DOCS_FILE);
  const remaining = docs.filter(d => d.userId !== req.user.email);
  writeJSON(DOCS_FILE, remaining);
  // Delete user account
  const users = readJSON(USERS_FILE);
  const filtered = users.filter(u => u.email !== req.user.email);
  writeJSON(USERS_FILE, filtered);
  res.json({ ok: true, message: "您的所有数据和账户已删除" });
});

app.get("/api/data/export", auth, (req, res) => {
  const docs = readJSON(DOCS_FILE);
  const myDocs = docs.filter(d => d.userId === req.user.email).map(d => ({
    id: d.id, slug: d.slug, content: d.content,
    views: d.views, createdAt: d.createdAt
  }));
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.email === req.user.email);
  res.json({ user: { email: user.email, plan: user.plan, createdAt: user.createdAt }, docs: myDocs });
});
