/**
 * test.js —— 《凡人缉凶录》自动化测试
 * --------------------------------------------------
 * 用法：node test/test.js
 * 内容：
 *   1. 数据完整性检查（悬赏/收集卡/事件引用是否对得上）
 *   2. 单元测试（还款、结算、突破、盲盒、事件触发、生擒公式…）
 *   3. 蒙特卡洛整局模拟：让"机器人玩家"用固定策略打完
 *      200 局，统计通关率与结局分布，验证难度曲线可通关且有张力。
 */

'use strict';

var core = require('../js/game.js');
var Game = core.Game;
var DATA = core.DATA;

var passed = 0, failed = 0;

function assert(cond, name) {
  if (cond) { passed++; }
  else { failed++; console.error('  ✗ 失败: ' + name); }
}

/** 可复现的伪随机源（mulberry32） */
function seeded(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============ 1. 数据完整性 ============ */
console.log('— 数据完整性 —');

assert(DATA.BOUNTIES.length === 25, '共 25 张悬赏令');
assert(DATA.TERRITORIES.length === 5, '共 5 大秘境地界');
DATA.TERRITORIES.forEach(function (t) {
  assert(t.locations.length === 6, t.name + ' 有 6 个探索点');
});
DATA.BOUNTIES.forEach(function (b) {
  assert(DATA.TERRITORIES.some(function (t) { return t.id === b.terr; }), b.name + ' 地界存在');
  if (b.dropCard) {
    assert(DATA.CARDS.some(function (c) { return c.id === b.dropCard; }), b.name + ' 掉落卡存在');
  }
});
DATA.STORY_EVENTS.forEach(function (ev) {
  ev.needCards.forEach(function (cid) {
    assert(DATA.CARDS.some(function (c) { return c.id === cid; }), ev.name + ' 需求卡 ' + cid + ' 存在');
  });
});
DATA.SHOP_ITEMS.forEach(function (it) {
  if (it.buyCard) {
    assert(DATA.CARDS.some(function (c) { return c.id === it.cardId; }), '商铺卡 ' + it.cardId + ' 存在');
  }
});
var types = {};
DATA.CARDS.forEach(function (c) { types[c.type] = 1; });
assert(Object.keys(types).length === 4, '收集卡覆盖角色/道具/场景/事件四类');
var totalDebt = DATA.DEBT_PLAN.reduce(function (a, p) { return a + p.amount; }, 0);
assert(totalDebt === DATA.TOTAL_DEBT, '四期还款合计 = 总欠款 10000');
// 多入口验证：事件所需的珍品关键卡（筑基丹/血色试炼）除盲盒外还有商铺或首擒掉落路径
['c_it_zhujidan', 'c_ev_xuese'].forEach(function (cid) {
  var viaShop = DATA.SHOP_ITEMS.some(function (i) { return i.cardId === cid; });
  var viaDrop = DATA.BOUNTIES.some(function (b) { return b.dropCard === cid; });
  assert(viaShop || viaDrop, cid + ' 有盲盒之外的第二获取入口');
});

/* ============ 2. 单元测试 ============ */
console.log('— 单元测试 —');

// 新档初始状态
var g = new Game(seeded(1));
g.newGame();
assert(g.state.day === 1 && g.state.phase === 'home', '开局在第 1 天缉妖堂');
assert(g.state.player.layer === 3 && g.state.player.stones === 200, '初始练气三层、200 灵石');
assert(g.spellsForLayer(3).length === 2, '三层会 2 个法术（御剑术+火弹术）');

// 悬赏板：隐藏与解锁条件
var av = g.availableBounties();
assert(!av.some(function (e) { return e.data.id === 'b23'; }), '隐藏悬赏未解锁前不可见');
assert(!av.some(function (e) { return e.data.id === 'b25'; }), '最终悬赏未达成 20 张前不可见');
// 人气加成
var b01 = av.filter(function (e) { return e.data.id === 'b01'; })[0];
assert(b01.pay === Math.round(380 * (1 + 88 / 500)), '赏金含地界人气加成');

// 还款违约 → 败局
g = new Game(seeded(2));
g.newGame();
g.state.player.stones = 0;
g.state.day = 29;
g.advanceDays(1);
assert(g.state.phase === 'ended' && g.state.ending === 'bankrupt', '月末付不出账 → 违约败局');

// 正常结算：本源产出公式
g = new Game(seeded(3));
g.newGame();
g.state.player.stones = 5000;
g.state.monthStats = { bounties: 3, captures: 2, newCards: 4 };
g.state.day = 29;
g.advanceDays(1);
var r0 = DATA.ORIGIN_RULE;
var expectOrigin = 3 * r0.perBounty + 2 * r0.perCapture + 4 * r0.perNewCard + r0.diligence;
assert(g.state.player.origin === expectOrigin, '界域结算本源 = ' + expectOrigin);
assert(g.state.player.stones === 5000 - 1500, '第一期还款扣除 1500');
assert(g.state.debtPaidCount === 1, '还款期数 +1');
assert(g.state.monthStats.bounties === 0, '月度统计清零');

// 突破：修为 + 本源双门槛
g = new Game(seeded(4));
g.newGame();
g.state.player.exp = 999;
g.state.player.origin = 0;
assert(!g.canBreakthrough(), '本源不足不能突破（练气三层需 20 本源）');
g.state.player.origin = 20;
assert(g.canBreakthrough(), '修为+本源都够 → 可突破');
var oldAtk = g.state.player.atk;
g.breakthrough();
assert(g.state.player.layer === 4 && g.state.player.origin === 0, '突破消耗本源、层数+1');
assert(g.state.player.atk > oldAtk, '突破后属性成长');

// 盲盒：扣本源、得卡、重复折算
g = new Game(seeded(5));
g.newGame();
g.state.player.origin = 300;
var firstCard = g.drawGacha();
assert(firstCard && g.state.player.origin === 270, '盲盒扣 30 本源');
assert(g.state.cards[firstCard.card.id] === 1, '新卡入库');
var newCards = g.state.monthStats.newCards;
assert(newCards === 1, '新卡计入月度统计');
// 连抽直到出重复
var gotDup = false;
for (var i = 0; i < 8 && !gotDup; i++) {
  var r = g.drawGacha();
  if (r && r.dup) gotDup = true;
}
// 不强制断言 gotDup（概率问题），只验证不出负本源
assert(g.state.player.origin >= 0, '本源不为负');

// 原著事件：网状触发 + 效果生效
g = new Game(seeded(6));
g.newGame();
g.addCard('c_ch_modaifu');
assert(g.state.eventsTriggered.length === 0, '只有一张卡不触发事件');
g.addCard('c_sc_shenshougu');
assert(g.state.eventsTriggered.indexOf('ev_mo') !== -1, '集齐组合触发「墨大夫的传承」');
assert(g.state.effects.pillBoost === true, '事件效果 pillBoost 生效');
g.state.player.hp = 1;
g.state.player.items.healPill = 1;
g.useItemOutOfCombat('healPill');
assert(g.state.player.hp === 1 + 75, '丹药效果 ×1.5（50→75）');
// senseUp 事件
var oldSense = g.state.player.sense;
g.addCard('c_ch_hanli');
g.addCard('c_ev_tainan');
assert(g.state.player.sense === oldSense + 8, '「太南小会问道」神识 +8');
// 隐藏悬赏解锁
g.addCard('c_sc_xuese');
g.addCard('c_ev_xuese');
assert(g.state.effects.unlockHidden === true, '「血色禁地的机缘」解锁隐藏悬赏');
assert(g.availableBounties().some(function (e) { return e.data.id === 'b23'; }), '隐藏悬赏 b23 出现在悬赏板');

// 商铺：折扣与卡片购买
g = new Game(seeded(7));
g.newGame();
g.state.player.stones = 5000;
g.buyShopItem('healPill');
assert(g.state.player.items.healPill === 3 && g.state.player.stones === 4920, '买疗伤丹扣 80');
g.state.effects.shopDiscount = true;
g.buyShopItem('healPill');
assert(g.state.player.stones === 4920 - 72, '九折后疗伤丹 72');
g.buyShopItem('card_xuese');
assert(g.state.cards['c_ev_xuese'] === 1, '商铺购卡入库（多入口）');
assert(!g.buyShopItem('card_xuese'), '已有卡不能重复购买');

// 生擒公式
g = new Game(seeded(8));
g.newGame();
g.state.hunt = { clues: 5, bountyId: 'b01' };
g.state.player.sense = 10;
var c1 = g.captureChance(false);
assert(Math.abs(c1 - (0.15 + 0.30 + 0.15)) < 1e-9, '生擒基础公式：15%+线索30%+神识15%');
assert(Math.abs(g.captureChance(true) - 0.90) < 1e-9, '定身符 +30% 后封顶 90%');
assert(Math.abs(g.captureChance(true, 0.3) - 0.90) < 1e-9, '低血量 +20% 仍封顶 90%');

// 接悬赏 → 赶路耗时 → 进入秘境
g = new Game(seeded(9));
g.newGame();
g.acceptBounty('b01');
assert(g.state.phase === 'hunt' && g.state.day === 2, '接 b01 赶路 1 天进入追踪');
assert(g.state.hunt.daysLeft === 7 && g.state.hunt.actions === 2, '青牛镇追踪期 7 天、每天 2 行动');

// 探索消耗行动点、入夜换天
var before = g.state.day;
g.explore(0);
if (g.state.phase === 'combat') { g.flee(false); while (g.state.phase === 'combat') g.castSpell('sword'); }
if (g.state.phase === 'hunt') {
  g.explore(1);
  if (g.state.phase === 'combat') { while (g.state.phase === 'combat' && g.state.player.hp > 0) g.castSpell('sword'); }
}
assert(g.state.day >= before, '探索推进时间无异常');

// 战败不判死：重伤回家扣钱扣时间
g = new Game(seeded(10));
g.newGame();
g.acceptBounty('b01');
g.state.player.hp = 1;
g.state.player.stones = 1000;
g.startCombat(true); // 敌方先手直接打死
assert(g.state.phase === 'home', '战败自动遁回缉妖堂');
assert(g.state.player.stones === 850, '战败损失 15% 灵石');
assert(g.state.player.hp > 0, '战败不死，保留 30% 气血');

/* ============ 3. 蒙特卡洛整局模拟 ============ */
console.log('— 整局模拟（机器人策略 × 200 局）—');

/**
 * 机器人策略（模拟一个会玩但不完美的玩家）：
 *  - 挑自己境界附近最赚钱的悬赏
 *  - 血少先休整；秘境里攒线索、满线索设伏，否则斗法
 *  - 战斗里用最强法术，血危吃药，敌方残血且有情报时试生擒
 *  - 修为满且本源够就突破；本源多余就开盲盒
 */
function playBot(seed) {
  var bot = new Game(seeded(seed));
  bot.newGame();
  var s = bot.state;
  var guard = 0;

  while (s.phase !== 'ended' && guard++ < 5000) {
    if (s.phase === 'home') {
      while (bot.canBreakthrough()) bot.breakthrough();
      // 屯一点本源突破用，多余的开盲盒
      var lvCost = bot.levelInfo().originCost;
      while (s.player.origin >= lvCost + DATA.GACHA.cost) bot.drawGacha();
      if (s.player.hp < s.player.maxHp * 0.7) { bot.restAtHome(); continue; }
      // 补给
      if (s.player.items.healPill < 2 && s.player.stones > 600) bot.buyShopItem('healPill');
      if (s.player.items.holdTalisman < 1 && s.player.stones > 900) bot.buyShopItem('holdTalisman');
      // 选悬赏：层数不超过自己+1 中赏金最高的；没有就选最弱的
      var list = bot.availableBounties();
      if (!list.length) { bot.restAtHome(); continue; }
      var fit = list.filter(function (e) { return e.data.layer <= s.player.layer + 1; });
      var pick;
      if (fit.length) {
        fit.sort(function (a, b) { return b.pay - a.pay; });
        pick = fit[0];
      } else {
        list.sort(function (a, b) { return a.data.layer - b.data.layer; });
        pick = list[0];
      }
      bot.acceptBounty(pick.data.id);
    } else if (s.phase === 'hunt') {
      var need = bot.bountyOf(s.hunt.bountyId).infoNeed;
      if (s.player.hp < s.player.maxHp * 0.4) { bot.restInWild(); continue; }
      if (s.hunt.found) {
        if (s.hunt.clues >= need) bot.ambushCapture();
        else bot.duelTarget();
      } else if (s.hunt.clues >= need || s.hunt.daysLeft <= 2) {
        bot.trackTarget();
      } else {
        // 探最容易出线索的点（前两个点普遍情报权重高）
        bot.explore(seed % 2 === 0 ? 0 : 1);
      }
    } else if (s.phase === 'combat') {
      var e = s.combat.enemy;
      if (s.player.hp < s.player.maxHp * 0.3 && s.player.items.healPill > 0) {
        bot.useItemInCombat('healPill');
        continue;
      }
      if (s.player.hp < s.player.maxHp * 0.25 && e.hp > e.maxHp * 0.5) {
        bot.flee(false);
        continue;
      }
      if (s.combat.isBounty && e.hp < e.maxHp * 0.35 &&
          bot.captureChance(s.player.items.holdTalisman > 0, e.hp / e.maxHp) > 0.5) {
        bot.attemptCapture();
        continue;
      }
      var spells = bot.spellsForLayer(s.player.layer).filter(function (sp) { return s.player.mp >= sp.mpCost; });
      bot.castSpell(spells[spells.length - 1].id);
    }
  }
  return { ending: s.ending, day: s.day, done: s.bountiesDone.length, layer: s.player.layer,
           cards: Object.keys(s.cards).length, events: s.eventsTriggered.length, guard: guard };
}

var stats = {}, wins = 0, totalDone = 0, totalLayer = 0, totalCards = 0, totalEvents = 0, guardHit = 0;
var RUNS = 200;
for (var run = 0; run < RUNS; run++) {
  var r = playBot(run * 7919 + 13);
  stats[r.ending] = (stats[r.ending] || 0) + 1;
  if (r.ending && r.ending !== 'bankrupt') wins++;
  if (r.guard >= 5000) guardHit++;
  totalDone += r.done; totalLayer += r.layer; totalCards += r.cards; totalEvents += r.events;
}
console.log('  结局分布:', JSON.stringify(stats));
console.log('  通关率: ' + (wins / RUNS * 100).toFixed(1) + '%　平均完成悬赏 ' + (totalDone / RUNS).toFixed(1) +
  ' 张　平均境界 练气' + (totalLayer / RUNS).toFixed(1) + '层　平均收集 ' + (totalCards / RUNS).toFixed(1) +
  ' 张　平均事件 ' + (totalEvents / RUNS).toFixed(1) + ' 个');
assert(guardHit === 0, '无死循环（所有局都自然结束）');
assert(wins / RUNS >= 0.35, '机器人通关率 ≥ 35%（游戏可通关）');
assert(wins / RUNS <= 0.98, '机器人通关率 ≤ 98%（游戏有张力）');
assert(totalDone / RUNS >= 4, '平均每局至少完成 4 张悬赏（核心循环运转）');
assert(totalEvents / RUNS > 0.05, '原著事件在真实对局中可被触发');

/* ============ 汇总 ============ */
console.log('\n通过 ' + passed + ' 项，失败 ' + failed + ' 项');
process.exit(failed === 0 ? 0 : 1);
