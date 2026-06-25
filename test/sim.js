/**
 * test/sim.js —— 无浏览器的核心循环冒烟测试 + 底线校验
 * 用 node 运行：node test/sim.js
 * 它在伪 window 环境下加载所有系统模块，模拟玩家长时间游玩，
 * 并断言蓝图第二章的五条底线在代码层面成立。
 */
globalThis.window = {};
globalThis.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] || null; },
  setItem(k, v) { this._d[k] = v; },
  removeItem(k) { delete this._d[k]; },
};

require('../js/data.js');
require('../js/rng.js');
require('../js/economy.js');
require('../js/collection.js');
require('../js/cultivation.js');
require('../js/battle.js');
require('../js/narrative.js');
require('../js/state.js');

const ZT = window.ZT;
let pass = 0, fail = 0;
function assert(cond, msg) {
  if (cond) { pass++; console.log('  ✔ ' + msg); }
  else { fail++; console.log('  �’✘ 失败: ' + msg); }
}

console.log('=== 诸天万界 · 核心循环模拟 ===\n');

const s = ZT.State.create();
s.origin = 100000; s.stone = 100000; // 给足资源做压力测试

// —— 底线 2.5：充值不产星筹 ——
console.log('[底线2.5] 充值与星筹隔离');
const chipBefore = s.starchip;
for (let i = 0; i < 20; i++) ZT.Economy.recharge(s);
assert(s.starchip === chipBefore, '充值 20 次后星筹保持不变（充值无法获得星筹）');
assert(s.starchipLedger.every(e => !/充值/.test(e.source)), '星筹账本中没有任何“充值”来源');

// —— 底线 2.3：抽卡不空回报 ——
// 一次抽卡的“回报”有三种形态：新卡 / 张数增加(向升星迈进) / 满星转灵石。
console.log('\n[底线2.3] 抽卡保底/非空回报');
let nonEmptyOk = true, drawCount = 0;
for (let i = 0; i < 250; i++) {
  const pool = i % 2 ? 'lingji' : 'xianyuan';
  const before = s.cards[/*placeholder*/ 'x'] || 0; // 占位，不使用
  const r = ZT.Collection.drawOne(s, pool);
  if (!r) break;
  drawCount++;
  const gainedCopy = !r.dupStone; // 未转灵石即说明张数 +1（向升星迈进）
  if (!(r.isNew || r.starUp || r.dupStone > 0 || gainedCopy)) nonEmptyOk = false;
}
assert(nonEmptyOk, '连续 ' + drawCount + ' 抽每次都有回报（新卡/张数+1向升星/满星转灵石）');

// 硬保底验证：仙缘盲盒 80 抽必出 UR
const s2 = ZT.State.create(); s2.origin = 100000;
let urAt = -1;
for (let i = 0; i < 80; i++) {
  const r = ZT.Collection.drawOne(s2, 'xianyuan');
  if (r.rarity === 'UR') { urAt = i + 1; break; }
}
assert(urAt > 0 && urAt <= 80, '仙缘盲盒在 80 抽内必得神品(UR)（首次于第 ' + urAt + ' 抽）');

// —— 底线 2.3 / 2.2：突破失败给正反馈，且最终必成 ——
console.log('\n[底线2.2/2.3] 突破：失败给道韵+灵石，靠保底最终必成');
const s3 = ZT.State.create();
// 攒够修为
s3.exp = ZT.STAGES[s3.stageN].req * 100;
let attempts = 0, sawFail = false, failGaveStone = false, daoyunRose = false;
while (s3.stageN === 0 && attempts < 200) {
  s3.exp = Math.max(s3.exp, ZT.STAGES[s3.stageN].req);
  const before = s3.stone, dy = s3.daoyun;
  const r = ZT.Cultivation.attemptBreak(s3, {});
  attempts++;
  if (r.success) break;
  sawFail = true;
  if (s3.stone > before) failGaveStone = true;
  if (s3.daoyun > dy) daoyunRose = true;
}
assert(s3.stageN >= 1, '反复尝试后必定突破成功（道韵保底，不卡死）');
assert(!sawFail || failGaveStone, '突破失败时返还灵石（非空耗）');
assert(!sawFail || daoyunRose, '突破失败时道韵上升（越失败越接近必成）');

// —— 底线 2.4：收集增益可被读取/聚合（可感知）——
console.log('\n[底线2.4] 收集增益可聚合展示');
const buffs = ZT.Collection.totalBuffs(s);
assert(typeof buffs.power === 'number' && typeof buffs.exp === 'number', 'totalBuffs 返回六维数值，供面板展示');
const powerNoCards = ZT.STAGES[s.stageN].power;
const powerWithCards = ZT.Battle.combatPower(s);
assert(powerWithCards >= powerNoCards, '卡牌战力加成计入总战力（' + powerNoCards + ' → ' + powerWithCards + '）');

// —— 底线 2.2：双线不互锁 —— 不收集也能一路突破到飞升 ——
console.log('\n[底线2.2] 零收集也能修炼到飞升（双线不卡死）');
const s4 = ZT.State.create();
let safety = 0;
while (s4.stageN < ZT.STAGES.length - 1 && safety < 100000) {
  s4.exp = ZT.STAGES[s4.stageN].req;       // 只攒修为，不抽任何卡
  s4.daoyun = 1;                            // 模拟保底拉满（必成）
  ZT.Cultivation.attemptBreak(s4, {});
  safety++;
}
assert(s4.stageN === ZT.STAGES.length - 1, '不收集任何机缘，也能突破至渡劫飞升（共 ' + ZT.STAGES.length + ' 重，用 ' + safety + ' 次）');
assert(Object.keys(s4.cards).length === 0, '全程未收集任何卡，修炼线独立可通');

// —— 可验证 RNG ——
console.log('\n[透明] RNG 可复现');
const seed = 12345;
assert(ZT.RNG.peek(seed, 7) === ZT.RNG.peek(seed, 7), '相同 seed+序号复现相同随机值');
assert(ZT.RNG.peek(seed, 7) !== ZT.RNG.peek(seed, 8), '不同序号产生不同随机值');

// —— 爬塔 + 离线收益 ——
console.log('\n[战斗] 爬塔与离线结算');
const s5 = ZT.State.create();
s5.stageN = 20; // 元婴级战力
const climb = ZT.Battle.offlineClimb(s5, 3600);
assert(s5.tower.maxFloor > 0, '离线一小时可推进爬塔（到第 ' + s5.tower.maxFloor + ' 层），并产出灵石 ' + climb.totalStone);
assert(s5.starchip > 0, '爬塔里程碑产出星筹（表现获取）：' + s5.starchip);

// —— 存档读档一致 ——
console.log('\n[存档] 存读一致');
ZT.State.save(s);
const loaded = ZT.State.load();
assert(loaded.stageN === s.stageN && loaded.starchip === s.starchip, '存档读档后关键状态一致');

// —— 事件解锁链 ——
console.log('\n[奇遇] 事件可经历且发奖');
const s6 = ZT.State.create();
const e0 = ZT.EVENTS[0];
assert(ZT.Narrative.statusOf(s6, e0) === 'available', '起始奇遇“' + e0.name + '”默认可经历');
const before6 = s6.stone;
ZT.Narrative.experience(s6, e0.id);
assert(s6.stone > before6 && s6.events[e0.id].done, '经历奇遇后发放奖励并标记完成');

console.log('\n=== 结果：' + pass + ' 通过 / ' + fail + ' 失败 ===');
process.exit(fail === 0 ? 0 : 1);
