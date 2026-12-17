/*
 * 零依赖纯 Node.js 静态文件服务：手机同一 Wi-Fi 直连刷题
 * 用法：node serve-lan.js  （或双击 serve-lan.bat）
 * 监听 0.0.0.0:8899，启动时自动打印本机所有 IPv4 局域网地址。
 */
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8899;
const HOST = '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
};

function getLanAddresses() {
  const out = [];
  const ifaces = os.networkInterfaces();
  Object.keys(ifaces).forEach(function (name) {
    const list = ifaces[name] || [];
    list.forEach(function (info) {
      if (!info || info.internal) return;
      const family = typeof info.family === 'string' ? info.family : String(info.family);
      if (family === 'IPv4' || family === '4') {
        if (!out.includes(info.address)) out.push(info.address);
      }
    });
  });
  return out;
}

function send(res, status, body, headers) {
  const h = Object.assign({
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  }, headers || {});
  res.writeHead(status, h);
  res.end(body);
}

function resolveRequestPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch (e) {
    return null;
  }
  if (decoded.split(/[\\/]+/).some(function (seg) { return seg === '..'; })) {
    return null;
  }
  if (decoded === '/' || decoded === '') decoded = '/index.html';
  const safePath = path.normalize(decoded).replace(/^([/\\])+/, '');
  const fullPath = path.resolve(ROOT, safePath);
  const rootWithSep = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
  if (fullPath !== ROOT && !fullPath.startsWith(rootWithSep)) return null;
  return fullPath;
}

const server = http.createServer(function (req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method Not Allowed');
    return;
  }
  const filePath = resolveRequestPath(req.url || '/');
  if (!filePath) {
    send(res, 400, 'Bad Request');
    return;
  }
  fs.stat(filePath, function (err, stat) {
    if (err || !stat) {
      send(res, 404, '404 Not Found');
      return;
    }
    let target = filePath;
    if (stat.isDirectory()) {
      target = path.join(filePath, 'index.html');
    }
    fs.readFile(target, function (readErr, data) {
      if (readErr) {
        send(res, 404, '404 Not Found');
        return;
      }
      const ext = path.extname(target).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': type,
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      };
      res.writeHead(200, headers);
      if (req.method === 'HEAD') res.end();
      else res.end(data);
    });
  });
});

server.on('error', function (err) {
  if (err && err.code === 'EADDRINUSE') {
    console.error('[serve-lan] 端口 ' + PORT + ' 已被占用：请关闭占用进程，或设置环境变量 PORT=其他端口 后重试。');
  } else {
    console.error('[serve-lan] 启动失败：' + (err && err.message ? err.message : err));
  }
  process.exit(1);
});

server.listen(PORT, HOST, function () {
  const lan = getLanAddresses();
  console.log('============================================================');
  console.log('  AI 训练师三级备考工作台 · 局域网静态服务已启动');
  console.log('  项目目录：' + ROOT);
  console.log('  本机访问：http://127.0.0.1:' + PORT + '/');
  if (lan.length) {
    console.log('  手机同一 Wi-Fi 打开以下地址（任选其一）：');
    lan.forEach(function (ip) {
      console.log('    http://' + ip + ':' + PORT + '/');
    });
  } else {
    console.log('  未检测到局域网 IPv4 地址：请确认电脑已连接 Wi-Fi / 热点。');
  }
  console.log('  使用提示：手机浏览器输入上面 http://192.168.x.x:' + PORT + ' 即可刷题；');
  console.log('            按 Ctrl+C 或关闭本窗口即可停止服务。');
  console.log('============================================================');
});

function shutdown() {
  console.log('\n[serve-lan] 正在关闭服务…');
  server.close(function () {
    process.exit(0);
  });
  setTimeout(function () { process.exit(0); }, 800);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
