/**
 * test/dom.js —— 用 jsdom 真实加载 index.html，校验页面可启动、可交互。
 * node test/dom.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const BASE = process.env.BASE_URL || 'http://localhost:8123/';

let pass = 0, fail = 0;
const assert = (c, m) => { if (c) { pass++; console.log('  ✔ ' + m); } else { fail++; console.log('  ✘ ' + m); } };

const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  resources: 'usable',
  url: BASE,
  beforeParse(window) {
    // jsdom 默认无 performance.now 在某些版本里存在；确保存在
    if (!window.performance) window.performance = { now: () => Date.now() };
  },
});

const { window } = dom;
window.localStorage.clear();

// 等待全部资源（含 game.js）加载完成后再断言
function run() {
  const doc = window.document;
  try {
    assert(!!window.ZT, '全局 ZT 命名空间已加载');
    assert(window.ZT.STAGES.length === 42, '境界共 42 重小境界');
    assert(window.ZT.CARDS.length >= 30, '卡牌图鉴 ' + window.ZT.CARDS.length + ' 张');

    const view = doc.getElementById('view');
    assert(view && view.innerHTML.length > 100, '主视图已渲染内容');
    assert(/修为进境/.test(view.innerHTML), '默认进入“修炼”页');

    // HUD
    assert(doc.getElementById('hud-realm').textContent.includes('炼气'), 'HUD 显示初始境界');

    // 切到盲盒页
    const gachaTab = [...doc.querySelectorAll('.tab')].find(t => t.dataset.tab === 'gacha');
    gachaTab.click();
    assert(/灵机盲盒/.test(doc.getElementById('view').innerHTML), '可切换到盲盒页并渲染');

    // 给资源并抽卡
    window.ZT.game.state.stone = 100000;
    const draw10 = [...doc.querySelectorAll('[data-action="draw10"]')][0];
    draw10.click();
    const got = Object.keys(window.ZT.game.state.cards).length;
    assert(got > 0, '十连抽后获得机缘卡 ' + got + ' 种');
    assert(/连结果/.test(doc.getElementById('modal-host').innerHTML), '抽卡弹窗正常显示');
    doc.querySelector('[data-action="closeModal"]').click();

    // 切到修炼页，攒满修为并突破
    const cultTab = [...doc.querySelectorAll('.tab')].find(t => t.dataset.tab === 'cultivation');
    cultTab.click();
    const st = window.ZT.game.state;
    st.exp = window.ZT.STAGES[st.stageN].req * 5;
    st.daoyun = 1; // 拉满保底必成
    window.ZT.UI.renderTab(st);
    const breakBtn = doc.querySelector('[data-action="break"]');
    const stageBefore = st.stageN;
    breakBtn.click();
    assert(st.stageN === stageBefore + 1, '点击突破后境界 +1（' + stageBefore + ' → ' + st.stageN + '）');

    // 切到星筹页，校验透明信息渲染
    const scTab = [...doc.querySelectorAll('.tab')].find(t => t.dataset.tab === 'starchip');
    scTab.click();
    assert(/无法充值/.test(doc.getElementById('view').innerHTML), '星筹页声明“无法充值”');
    assert(/掉率/.test(doc.getElementById('view').innerHTML), '星筹页公开掉率表');

    console.log('\n=== DOM 冒烟测试：' + pass + ' 通过 / ' + fail + ' 失败 ===');
    process.exit(fail === 0 ? 0 : 1);
  } catch (e) {
    console.error('运行异常：', e);
    process.exit(2);
  }
}
// game.js 在 load 后还需等一个 tick 完成 init；轮询 ZT.game 就绪
let waited = 0;
const poll = setInterval(() => {
  waited += 100;
  if (window.ZT && window.ZT.game && window.ZT.game.state) { clearInterval(poll); run(); }
  else if (waited >= 5000) { clearInterval(poll); console.error('超时：game 未初始化'); process.exit(3); }
}, 100);
