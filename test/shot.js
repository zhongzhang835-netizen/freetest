/**
 * test/shot.js —— 用系统 Chrome 截图各页面（开发期视觉验收用，不参与运行）。
 * 需要先 `npm run serve`（端口 8123）。用法: node test/shot.js
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = '/usr/bin/google-chrome-stable';
const BASE = process.env.BASE_URL || 'http://localhost:8123/';
const outDir = path.join(__dirname, '..', 'artifacts');
fs.mkdirSync(outDir, { recursive: true });

// 截取首屏（默认修炼页）作为视觉验收图。
const out = path.join(outDir, 'screenshot-home.png');
execFileSync(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--window-size=1100,1600',
  '--screenshot=' + out,
  '--virtual-time-budget=4000',
  BASE,
], { stdio: 'inherit' });
console.log('saved', out);
