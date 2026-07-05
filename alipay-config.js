// ============== 支付宝支付配置 ==============
// 使用方式：设置以下环境变量即可启用真实支付宝支付
// 也可以用静态收款码图片（适合个人开发者，无需企业资质）
//   ALIPAY_QRCODE_IMAGE      - 收款码图片路径 (如 /data/qrcode.png)
//   ALIPAY_RECEIVER_ACCOUNT  - 支付宝账号 (展示用)
//   ALIPAY_RECEIVER_NAME     - 收款人姓名 (展示用)
//
// 环境变量说明:
//   ALIPAY_APP_ID            - 应用 APPID (必填)
//   ALIPAY_PRIVATE_KEY       - 应用私钥 PKCS1/PKCS8 格式 (必填)
//   ALIPAY_PUBLIC_KEY        - 支付宝公钥，用于验签 (必填)
//   ALIPAY_SANDBOX=true      - 启用沙箱环境 (默认禁用)
//   ALIPAY_GATEWAY           - 自定义网关地址 (默认正式环境)
//   ALIPAY_NOTIFY_URL        - 公网异步通知地址 (部署时填写)
//
// 快速开始:
//   1. 前往 https://open.alipay.com 创建应用，获取 APPID
//   2. 生成 RSA2 密钥，上传公钥
//   3. 设置环境变量后重启服务
//   4. 未配置时自动启用模拟模式，方便开发和演示

const { AlipaySdk } = require('alipay-sdk');
const fs = require('fs');
const path = require('path');
const QRCODE_DATA_DIR = path.join(__dirname, 'data');
const QRCODE_STATIC_FILE = 'alipay-qrcode.png';

const isSandbox = process.env.ALIPAY_SANDBOX === 'true';
const isConfigured = !!(process.env.ALIPAY_APP_ID && process.env.ALIPAY_PRIVATE_KEY);
const hasQrcodeImage = !!(process.env.ALIPAY_QRCODE_IMAGE) || fs.existsSync(path.join(QRCODE_DATA_DIR, QRCODE_STATIC_FILE));

let alipaySdk = null;

if (isConfigured) {
  // 支持从文件路径读取密钥
  function readKey(keyOrPath) {
    // 如果值看起来像文件路径且文件存在，则读取文件
    if (keyOrPath.length < 200 && fs.existsSync(keyOrPath)) {
      return fs.readFileSync(keyOrPath, 'utf-8').trim();
    }
    // 否则视为密钥字符串，替换 \n 换行符
    return keyOrPath.replace(/\\n/g, '\n');
  }

  alipaySdk = new AlipaySdk({
    appId: process.env.ALIPAY_APP_ID.trim(),
    privateKey: readKey(process.env.ALIPAY_PRIVATE_KEY),
    alipayPublicKey: process.env.ALIPAY_PUBLIC_KEY ? readKey(process.env.ALIPAY_PUBLIC_KEY) : undefined,
    gateway: isSandbox
      ? 'https://openapi-sandbox.dl.alipaydev.com/gateway.do'
      : (process.env.ALIPAY_GATEWAY || 'https://openapi.alipay.com/gateway.do'),
    signType: 'RSA2',
    camelcase: true,
    charset: 'utf-8',
    version: '1.0',
    keyType: process.env.ALIPAY_KEY_TYPE || 'PKCS1',
  });
}

/**
 * 获取异步通知地址（服务器端）
 */
function getNotifyUrl(req) {
  if (process.env.ALIPAY_NOTIFY_URL) return process.env.ALIPAY_NOTIFY_URL;
  const host = req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${host}/api/alipay/notify`;
}

/**
 * 获取支付成功同步跳转地址
 */
function getReturnUrl(req) {
  if (process.env.ALIPAY_RETURN_URL) return process.env.ALIPAY_RETURN_URL;
  const host = req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${host}/pro.html?payment_result=success`;
}

/**
 * 获取静态收款码图片的 URL
 */
function getQrcodeImageUrl(req) {
  const host = req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${host}/api/alipay/qrcode-image`;
}

/**
 * 获取静态收款码的本地文件路径
 */
function getQrcodeImagePath() {
  // 优先使用环境变量指定的路径
  if (process.env.ALIPAY_QRCODE_IMAGE) {
    if (fs.existsSync(process.env.ALIPAY_QRCODE_IMAGE)) {
      return process.env.ALIPAY_QRCODE_IMAGE;
    }
    const relativePath = path.join(__dirname, process.env.ALIPAY_QRCODE_IMAGE);
    if (fs.existsSync(relativePath)) {
      return relativePath;
    }
  }
  // 默认从 data/ 目录读取
  const defaultPath = path.join(QRCODE_DATA_DIR, QRCODE_STATIC_FILE);
  if (fs.existsSync(defaultPath)) {
    return defaultPath;
  }
  return null;
}

/**
 * 获取收款信息（展示用）
 */
function getReceiverInfo() {
  return {
    account: process.env.ALIPAY_RECEIVER_ACCOUNT || 'example@alipay.com',
    name: process.env.ALIPAY_RECEIVER_NAME || '收款人',
    amount: 9.9,
  };
}

/**
 * 获取当前支付配置状态
 */
function getConfigStatus() {
  return {
    configured: isConfigured,
    sandbox: isSandbox,
    mode: isConfigured ? (isSandbox ? 'sandbox' : 'production') : 'simulation',
    hasQrcodeImage: hasQrcodeImage,
    receiver: getReceiverInfo(),
  };
}

module.exports = {
  alipaySdk,
  isConfigured,
  isSandbox,
  getNotifyUrl,
  getReturnUrl,
  getConfigStatus,
  getQrcodeImageUrl,
  getQrcodeImagePath,
  getReceiverInfo,
  hasQrcodeImage,
};
