/**
 * game.js —— 《凡人缉凶录》核心游戏逻辑（纯逻辑层）
 * --------------------------------------------------
 * 设计原则：
 *   1. 本文件不接触任何 DOM / 界面，只负责游戏规则运算，
 *      因此可以同时在浏览器和 Node.js（自动化测试）中运行。
 *   2. 所有随机数走 this.rng()，测试时可注入固定种子随机源。
 *   3. 所有关键判定都会写入 this.state.log（监控手段），
 *      浏览器控制台可通过 window.game.state.log 查看掷骰详情。
 *
 * 模块索引：
 *   构造与存档     ：Game / newState / save / load
 *   时间与结算     ：advanceDays / monthlySettlement / checkEnding
 *   悬赏板         ：availableBounties / acceptBounty / abandonHunt
 *   秘境探索       ：explore / trackTarget / restInWild / endHuntDay
 *   斗法与生擒     ：startCombat / castSpell / useItemInCombat /
 *                    attemptCapture / flee / enemyTurn / finishBounty
 *   成长线         ：gainExp / canBreakthrough / breakthrough
 *   收集线与事件   ：drawGacha / addCard / checkStoryEvents
 *   经济           ：buyShopItem / useItemOutOfCombat / restAtHome
 */

(function (root) {
  'use strict';

  var DATA = (typeof module !== 'undefined' && module.exports)
    ? require('./data.js')
    : root.GAME_DATA;

  /* ============ 工具函数 ============ */

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function deepCopy(obj) { return JSON.parse(JSON.stringify(obj)); }

  /** 按权重表随机取键，如 {info:40, stones:20,...} */
  function weightedPick(rng, weights) {
    var total = 0, k;
    for (k in weights) total += weights[k];
    var roll = rng() * total;
    for (k in weights) {
      roll -= weights[k];
      if (roll <= 0) return k;
    }
    return k; // 理论到不了，保底返回最后一个键
  }

  /* ============ 游戏主类 ============ */

  /**
   * @param {function} [rng] 可选随机源（0~1），默认 Math.random，测试注入用
   */
  function Game(rng) {
    this.rng = rng || Math.random;
    this.state = null;
  }

  /** 开新档 */
  Game.prototype.newGame = function () {
    var p = deepCopy(DATA.PLAYER_INIT);
    this.state = {
      day: 1,
      phase: 'home',            // home | hunt | combat | ended
      player: p,
      spells: this.spellsForLayer(p.layer),
      debtPaidCount: 0,         // 已还期数
      bountiesDone: [],         // 已完成悬赏 id
      capturedIds: [],          // 其中生擒的 id
      failedOnce: [],           // 逃脱过一次的悬赏（赏金打折）
      cards: {},                // 收集卡 { id: 数量 }
      eventsTriggered: [],      // 已触发原著事件 id
      effects: {},              // 永久增益开关
      monthStats: { bounties: 0, captures: 0, newCards: 0 },
      hunt: null,               // 追踪中的秘境状态
      combat: null,             // 战斗状态
      ending: null,             // 结局 id
      log: [],                  // 调试监控日志
      msg: []                   // 给界面的叙事消息队列
    };
    this.tell(DATA.MONOLOGUES.opening, 'monologue');
    this.log('新游戏开始');
    return this.state;
  };

  /** 监控日志（第 2 条监控手段：所有判定细节留痕） */
  Game.prototype.log = function (text) {
    this.state.log.push('[第' + this.state.day + '天] ' + text);
    if (this.state.log.length > 500) this.state.log.shift();
  };

  /** 给界面的叙事消息 */
  Game.prototype.tell = function (text, kind) {
    this.state.msg.push({ text: text, kind: kind || 'info', day: this.state.day });
    if (this.state.msg.length > 200) this.state.msg.shift();
  };

  /** 取出并清空消息队列（界面层调用） */
  Game.prototype.drainMsg = function () {
    var m = this.state.msg;
    this.state.msg = [];
    return m;
  };

  /* ============ 存档 ============ */

  Game.prototype.save = function () {
    if (typeof localStorage !== 'undefined' && this.state) {
      localStorage.setItem('frxxz_bounty_save', JSON.stringify(this.state));
    }
  };

  Game.prototype.load = function () {
    if (typeof localStorage === 'undefined') return false;
    var raw = localStorage.getItem('frxxz_bounty_save');
    if (!raw) return false;
    try {
      this.state = JSON.parse(raw);
      return true;
    } catch (e) {
      return false;
    }
  };

  Game.prototype.clearSave = function () {
    if (typeof localStorage !== 'undefined') localStorage.removeItem('frxxz_bounty_save');
  };

  /* ============ 时间与结算 ============ */

  /**
   * 推进 n 天，逐天检查是否撞上月末还款日。
   * 返回 true 表示游戏仍在继续，false 表示已结束（违约或通关）。
   */
  Game.prototype.advanceDays = function (n) {
    for (var i = 0; i < n; i++) {
      if (this.state.phase === 'ended') return false;
      this.state.day += 1;
      var due = this.dueToday();
      if (due) {
        if (!this.monthlySettlement(due)) return false;
      }
      if (this.state.day > DATA.TOTAL_DAYS) {
        this.checkEnding();
        return false;
      }
    }
    return this.state.phase !== 'ended';
  };

  /** 今天是否是还款日 */
  Game.prototype.dueToday = function () {
    var plan = DATA.DEBT_PLAN[this.state.debtPaidCount];
    return (plan && plan.day === this.state.day) ? plan : null;
  };

  /** 距下一个还款日还有几天 & 金额（界面显示用） */
  Game.prototype.nextDue = function () {
    var plan = DATA.DEBT_PLAN[this.state.debtPaidCount];
    if (!plan) return null;
    return { daysLeft: plan.day - this.state.day, amount: plan.amount, day: plan.day };
  };

  /**
   * 月末界域结算：先付账，后发本源（核心文档：结算是本源唯一核心渠道）
   * 付不起 → 违约 → 游戏结束。
   */
  Game.prototype.monthlySettlement = function (plan) {
    var s = this.state;
    if (s.player.stones < plan.amount) {
      s.phase = 'ended';
      s.ending = 'bankrupt';
      this.tell('第' + s.day + '天，万宝楼的人上门收账。你翻遍储物袋也凑不出 ' + plan.amount +
        ' 灵石。缉妖堂的牌匾被摘了下来……', 'bad');
      this.log('违约：应还' + plan.amount + '，仅有' + s.player.stones);
      return false;
    }
    s.player.stones -= plan.amount;
    s.debtPaidCount += 1;

    var r = DATA.ORIGIN_RULE;
    var m = s.monthStats;
    var origin = m.bounties * r.perBounty + m.captures * r.perCapture +
                 m.newCards * r.perNewCard + r.diligence;
    s.player.origin += origin;
    this.log('月末结算：还款' + plan.amount + '，产出本源' + origin +
      '（悬赏' + m.bounties + '×' + r.perBounty + ' + 生擒' + m.captures + '×' + r.perCapture +
      ' + 新卡' + m.newCards + '×' + r.perNewCard + ' + 勤勉' + r.diligence + '）');
    this.tell('【界域结算】第 ' + s.debtPaidCount + ' 期欠款 ' + plan.amount +
      ' 灵石已还清。本月完成悬赏 ' + m.bounties + ' 张、生擒 ' + m.captures +
      ' 人、新增收集 ' + m.newCards + ' 张，界域结算产出本源 ' + origin + ' 点。', 'good');
    var mono = DATA.MONOLOGUES.settlement[(s.debtPaidCount - 1) % DATA.MONOLOGUES.settlement.length];
    this.tell(mono, 'monologue');
    s.monthStats = { bounties: 0, captures: 0, newCards: 0 };

    if (s.debtPaidCount >= DATA.DEBT_PLAN.length) {
      this.checkEnding();
      return false;
    }
    return true;
  };

  /** 还清全部欠款后判定结局档次 */
  Game.prototype.checkEnding = function () {
    var s = this.state;
    s.phase = 'ended';
    var beatFinal = s.bountiesDone.indexOf('b25') !== -1;
    if (beatFinal && s.effects.trueEndingKey) {
      s.ending = 'trueEnding';
      this.tell('【真结局 · 问鼎筑基】债已清，仇已了。你在青牛镇外结庐闭关，将那颗筑基丹送入腹中。' +
        '三日后，一声轻雷自丹田响起——伪灵根又如何？这条路，你走通了。', 'good');
    } else if (beatFinal) {
      s.ending = 'revenge';
      this.tell('【结局 · 快意恩仇】你押着钱通宝走进万宝楼，当着掌柜的面把最后一笔账划清。' +
        '从今往后，缉妖堂的牌匾，比越国任何一块都硬。', 'good');
    } else {
      s.ending = 'debtFree';
      this.tell('【结局 · 债清身安】四个月，一万灵石，你咬着牙还清了。钱通宝依旧下落不明，' +
        '但缉妖堂保住了。江湖路长，来日方长。', 'good');
    }
    this.log('游戏结束，结局：' + s.ending);
  };

  /* ============ 悬赏板 ============ */

  /** 当前可接的悬赏列表（含解锁与人气加成后的实际赏金） */
  Game.prototype.availableBounties = function () {
    var s = this.state, self = this;
    return DATA.BOUNTIES.filter(function (b) {
      if (s.bountiesDone.indexOf(b.id) !== -1) return false;
      if (b.hidden && !s.effects.unlockHidden) return false;
      if (b.requires && s.bountiesDone.length < b.requires) return false;
      return true;
    }).map(function (b) {
      var t = self.territoryOf(b.terr);
      var pay = Math.round(b.bounty * (1 + t.popularity / DATA.POP_DIVISOR));
      if (s.failedOnce.indexOf(b.id) !== -1) pay = Math.round(pay * 0.9);
      return { data: b, pay: pay, territory: t };
    });
  };

  Game.prototype.territoryOf = function (terrId) {
    for (var i = 0; i < DATA.TERRITORIES.length; i++) {
      if (DATA.TERRITORIES[i].id === terrId) return DATA.TERRITORIES[i];
    }
    return null;
  };

  /** 接下悬赏并赶路进入秘境（消耗 distance 天） */
  Game.prototype.acceptBounty = function (bountyId) {
    var s = this.state;
    if (s.phase !== 'home') return false;
    var entry = null;
    this.availableBounties().forEach(function (e) { if (e.data.id === bountyId) entry = e; });
    if (!entry) return false;

    var t = entry.territory;
    if (!this.advanceDays(t.distance)) return false;

    s.hunt = {
      bountyId: bountyId,
      pay: entry.pay,
      terrId: t.id,
      daysLeft: t.trackDays,
      actions: 2,
      clues: 0,
      found: false
    };
    s.phase = 'hunt';
    this.log('接下悬赏 ' + entry.data.name + '，赶路' + t.distance + '天抵达' + t.name);
    this.tell('你快马加鞭赶了 ' + t.distance + ' 天路，抵达【' + t.name + '】。' +
      t.desc + ' 追踪期 ' + t.trackDays + ' 天，每天 2 次行动。目标：' + entry.data.name +
      '（' + entry.data.desc + '）', 'info');
    if (entry.data.final) this.tell(DATA.MONOLOGUES.finalUnlock, 'monologue');
    return true;
  };

  /** 中途放弃追踪，赶回缉妖堂 */
  Game.prototype.abandonHunt = function () {
    var s = this.state;
    if (s.phase !== 'hunt') return false;
    var t = this.territoryOf(s.hunt.terrId);
    this.huntFail('你收拾行囊，提前撤出了' + t.name + '。悬赏退回了悬赏板。');
    return true;
  };

  /** 追踪失败/放弃的统一收尾：悬赏退回、打 9 折标记、返程 */
  Game.prototype.huntFail = function (text) {
    var s = this.state;
    var t = this.territoryOf(s.hunt.terrId);
    if (s.failedOnce.indexOf(s.hunt.bountyId) === -1) s.failedOnce.push(s.hunt.bountyId);
    this.log('追踪失败/放弃：' + s.hunt.bountyId);
    s.hunt = null;
    s.phase = 'home';
    this.tell(text + '（该悬赏赏金降为 9 折，可再次接取）', 'bad');
    this.advanceDays(t.distance);
  };

  /* ============ 秘境探索 ============ */

  /** 消耗 1 行动点，若当天行动耗尽则自动入夜推 1 天 */
  Game.prototype.spendAction = function () {
    var s = this.state;
    s.hunt.actions -= 1;
    if (s.hunt.actions <= 0) {
      s.hunt.actions = 2;
      s.hunt.daysLeft -= 1;
      if (!this.advanceDays(1)) return false;
      if (s.hunt && s.hunt.daysLeft <= 0 && s.phase === 'hunt') {
        this.huntFail('追踪期已尽，目标察觉风声远遁而去。');
        return false;
      }
      if (s.phase === 'hunt') this.tell('—— 夜幕降临，你回到落脚点歇息。新的一天开始了。 ——', 'dim');
    }
    return s.phase === 'hunt' || s.phase === 'combat';
  };

  /**
   * 探索地点。返回结果对象供界面渲染；如触发遭遇战则 phase 转为 combat。
   * @param {number} locIndex 地点下标 0~5
   */
  Game.prototype.explore = function (locIndex) {
    var s = this.state;
    if (s.phase !== 'hunt') return null;
    var t = this.territoryOf(s.hunt.terrId);
    var loc = t.locations[locIndex];
    if (!loc) return null;
    var kind = weightedPick(this.rng, loc.weights);
    this.log('探索「' + loc.name + '」→ ' + kind);

    var bounty = this.bountyOf(s.hunt.bountyId);
    var result = { kind: kind, loc: loc.name };

    if (kind === 'info') {
      s.hunt.clues += 1;
      var hints = [
        '一位老农压低声音：「前几日确实见过这么号人，往' + this.randHintPlace(t) + '方向去了。」',
        '茶棚伙计收下你两枚铜钱：「那位爷脾气不小，在这一带露过面。」',
        '你在泥地里辨认出可疑的足迹与灵力残痕，方向渐渐清晰。',
        '一个货郎比划着：「悬赏令上这张脸？见过见过，就在附近！」'
      ];
      result.text = hints[Math.floor(this.rng() * hints.length)] +
        '（线索 ' + s.hunt.clues + '/' + bounty.infoNeed + '）';
    } else if (kind === 'stones') {
      var got = 20 + Math.floor(this.rng() * 40) + this.state.player.layer * 3;
      s.player.stones += got;
      result.text = '你翻检废墟与遗骸，搜出了 ' + got + ' 块灵石。';
    } else if (kind === 'herb') {
      if (this.rng() < 0.5) {
        s.player.items.healPill += 1;
        result.text = '你采到一株血芝，顺手炼成了一枚疗伤丹。';
      } else {
        s.player.items.manaPill += 1;
        result.text = '你挖到几根黄精草，炼成了一枚聚灵丹。';
      }
    } else if (kind === 'fight') {
      result.text = '草木一分，一名不速之客拦住了去路！';
      this.startRandomEncounter(t);
    } else { // lore
      var lores = [
        '你听说，七玄门当年有个叫韩立的记名弟子，靠一手医术在门里站稳了脚。',
        '茶客闲谈：血色禁地五年一开，各派弟子进去十个能出来三个就不错了。',
        '有人说太南谷又要办小会了，散修们都盼着去捡点仙缘。',
        '酒肆里的老修士念叨：「四灵根想筑基？除非吞下一颗筑基丹，还得看天意。」',
        '传闻墨大夫离开神手谷后，去了彩霞山附近的一个小门派做供奉。',
        '越国七大仙门里，黄枫谷广收门徒，据说入门考核马上又要开始了。'
      ];
      result.text = '【风闻】' + lores[Math.floor(this.rng() * lores.length)];
    }

    if (s.phase !== 'combat') this.spendAction();
    else this.pendingActionAfterCombat = true; // 遭遇战结束后再扣行动点
    return result;
  };

  Game.prototype.randHintPlace = function (t) {
    var loc = t.locations[Math.floor(this.rng() * t.locations.length)];
    return loc.name;
  };

  Game.prototype.bountyOf = function (id) {
    for (var i = 0; i < DATA.BOUNTIES.length; i++) {
      if (DATA.BOUNTIES[i].id === id) return DATA.BOUNTIES[i];
    }
    return null;
  };

  /** 野外歇息：1 行动点，回复气血/灵力 */
  Game.prototype.restInWild = function () {
    var s = this.state;
    if (s.phase !== 'hunt') return false;
    var p = s.player;
    var hp = Math.round(p.maxHp * 0.25), mp = Math.round(p.maxMp * 0.3);
    p.hp = clamp(p.hp + hp, 0, p.maxHp);
    p.mp = clamp(p.mp + mp, 0, p.maxMp);
    this.tell('你寻了处背风的山坳打坐调息，恢复气血 ' + hp + '、灵力 ' + mp + '。', 'info');
    this.log('野外歇息 +' + hp + 'HP +' + mp + 'MP');
    this.spendAction();
    return true;
  };

  /**
   * 追踪目标：1 行动点。成功率随线索与神识提升。
   * 成功后 hunt.found = true，可选择设伏生擒或正面斗法。
   */
  Game.prototype.trackTarget = function () {
    var s = this.state;
    if (s.phase !== 'hunt' || s.hunt.found) return null;
    var bounty = this.bountyOf(s.hunt.bountyId);
    var chance = 0.20 + s.hunt.clues * 0.15 + s.player.sense * 0.02;
    chance = clamp(chance, 0, 0.95);
    var roll = this.rng();
    this.log('追踪判定：成功率' + Math.round(chance * 100) + '%，掷出' + roll.toFixed(2));
    if (roll < chance) {
      s.hunt.found = true;
      this.tell('功夫不负苦心人——你终于摸到了【' + bounty.name + '】的老巢！' +
        '是设伏生擒，还是正面斗法，你说了算。', 'good');
      this.spendAction();
      return true;
    }
    this.tell('你循着线索搜了半日，只找到一处废弃的落脚点。目标狡猾得很。', 'bad');
    this.spendAction();
    return false;
  };

  /** 生擒成功率（0~0.9），design 文档中的公式 */
  Game.prototype.captureChance = function (useHold, targetHpRatio) {
    var s = this.state;
    var c = 0.15 + s.hunt.clues * 0.06 + s.player.sense * 0.015;
    if (useHold) c += 0.30;
    if (targetHpRatio !== undefined && targetHpRatio < 0.4) c += 0.20;
    return clamp(c, 0, 0.90);
  };

  /**
   * 设伏生擒（找到目标后、进入战斗前的选项）。
   * 成功直接完成悬赏；失败则被迫进入斗法且敌方先手。
   */
  Game.prototype.ambushCapture = function () {
    var s = this.state;
    if (s.phase !== 'hunt' || !s.hunt.found) return null;
    var useHold = false;
    if (s.player.items.holdTalisman > 0) {
      s.player.items.holdTalisman -= 1;
      useHold = true;
    }
    var chance = this.captureChance(useHold);
    var roll = this.rng();
    this.log('设伏生擒：成功率' + Math.round(chance * 100) + '%' + (useHold ? '（含定身符+30%）' : '') +
      '，掷出' + roll.toFixed(2));
    if (roll < chance) {
      this.tell('你埋伏整夜，趁其运功之际' + (useHold ? '祭出定身符' : '暴起发难') +
        '，一举将目标生擒捆缚！', 'good');
      this.finishBounty(true);
      return true;
    }
    this.tell('伏击暴露了！目标暴起反扑，抢得先手——', 'bad');
    this.startCombat(true);
    return false;
  };

  /** 正面斗法（找到目标后的选项） */
  Game.prototype.duelTarget = function () {
    var s = this.state;
    if (s.phase !== 'hunt' || !s.hunt.found) return false;
    this.tell('你踏前一步，亮出悬赏令：「拿命来，或者跟我走一趟。」', 'info');
    this.startCombat(false);
    return true;
  };

  /* ============ 斗法 ============ */

  /** 与悬赏目标开战。enemyFirst=true 表示敌方先手（伏击失败惩罚） */
  Game.prototype.startCombat = function (enemyFirst) {
    var s = this.state;
    var b = this.bountyOf(s.hunt.bountyId);
    s.combat = {
      enemy: { name: b.name, hp: b.hp, maxHp: b.hp, atk: b.atk, spd: b.spd, layer: b.layer },
      isBounty: true,
      turn: (enemyFirst || b.spd > s.player.spd) ? 'enemy' : 'player',
      round: 1
    };
    s.phase = 'combat';
    this.log('斗法开始 vs ' + b.name + '，先手：' + s.combat.turn);
    if (s.combat.turn === 'enemy') this.enemyTurn();
  };

  /** 探索遭遇战：随机小怪，强度按地界悬赏均值的 6 成 */
  Game.prototype.startRandomEncounter = function (t) {
    var s = this.state;
    var pool = DATA.BOUNTIES.filter(function (b) { return b.terr === t.id; });
    var avg = pool.reduce(function (a, b) { return a + b.layer; }, 0) / pool.length;
    var names = ['拦路盗修', '暴走妖兽', '游荡邪徒', '落草炼气士'];
    var name = names[Math.floor(this.rng() * names.length)];
    var scale = 0.6;
    s.combat = {
      enemy: {
        name: name,
        hp: Math.round((40 + avg * 14) * scale) + Math.floor(this.rng() * 15),
        atk: Math.round((6 + avg * 2.2) * scale) + Math.floor(this.rng() * 3),
        spd: Math.round(avg * 0.8),
        layer: Math.round(avg)
      },
      isBounty: false,
      turn: 'player',
      round: 1
    };
    s.combat.enemy.maxHp = s.combat.enemy.hp;
    s.phase = 'combat';
    this.log('遭遇战 vs ' + name + '（HP' + s.combat.enemy.hp + '/ATK' + s.combat.enemy.atk + '）');
  };

  /** 当前境界可用的法术列表 */
  Game.prototype.spellsForLayer = function (layer) {
    return DATA.SPELLS.filter(function (sp) { return sp.unlockLayer <= layer; });
  };

  /** 玩家施法 */
  Game.prototype.castSpell = function (spellId) {
    var s = this.state;
    if (s.phase !== 'combat' || s.combat.turn !== 'player') return null;
    var spell = null;
    this.spellsForLayer(s.player.layer).forEach(function (sp) { if (sp.id === spellId) spell = sp; });
    if (!spell || s.player.mp < spell.mpCost) return null;

    s.player.mp -= spell.mpCost;
    var dmg = Math.round(s.player.atk * spell.power * (0.85 + this.rng() * 0.3));
    s.combat.enemy.hp -= dmg;
    this.log('施展' + spell.name + '，伤害' + dmg + '，敌余' + Math.max(0, s.combat.enemy.hp));
    this.tell('你掐诀施展【' + spell.name + '】，对' + s.combat.enemy.name + '造成 ' + dmg + ' 点伤害！', 'info');

    if (s.combat.enemy.hp <= 0) return this.winCombat(false);
    this.enemyTurn();
    return { dmg: dmg };
  };

  /** 战斗中用消耗品（丹药/符箓） */
  Game.prototype.useItemInCombat = function (itemId) {
    var s = this.state;
    if (s.phase !== 'combat' || s.combat.turn !== 'player') return null;
    if (!s.player.items[itemId] || s.player.items[itemId] <= 0) return null;

    var boost = s.effects.pillBoost ? 1.5 : 1;
    if (itemId === 'healPill') {
      s.player.items.healPill -= 1;
      var heal = Math.round(50 * boost);
      s.player.hp = clamp(s.player.hp + heal, 0, s.player.maxHp);
      this.tell('你吞下一枚疗伤丹，恢复 ' + heal + ' 点气血。', 'good');
    } else if (itemId === 'manaPill') {
      s.player.items.manaPill -= 1;
      var mana = Math.round(30 * boost);
      s.player.mp = clamp(s.player.mp + mana, 0, s.player.maxMp);
      this.tell('你服下聚灵丹，恢复 ' + mana + ' 点灵力。', 'good');
    } else if (itemId === 'fireTalisman') {
      s.player.items.fireTalisman -= 1;
      s.combat.enemy.hp -= 45;
      this.tell('火蟒符化作赤红巨蟒扑向敌人，造成 45 点伤害！', 'good');
      if (s.combat.enemy.hp <= 0) return this.winCombat(false);
    } else if (itemId === 'hideTalisman') {
      return this.flee(true);
    } else {
      return null;
    }
    this.log('战斗中使用' + itemId);
    this.enemyTurn();
    return true;
  };

  /**
   * 战斗中尝试生擒（只对悬赏目标有效）。
   * 失败惩罚：目标暴起，本回合+下回合连续两次攻击。
   */
  Game.prototype.attemptCapture = function () {
    var s = this.state;
    if (s.phase !== 'combat' || s.combat.turn !== 'player' || !s.combat.isBounty) return null;
    var useHold = false;
    if (s.player.items.holdTalisman > 0) {
      s.player.items.holdTalisman -= 1;
      useHold = true;
    }
    var ratio = s.combat.enemy.hp / s.combat.enemy.maxHp;
    var chance = this.captureChance(useHold, ratio);
    var roll = this.rng();
    this.log('战斗生擒：成功率' + Math.round(chance * 100) + '%（敌血' + Math.round(ratio * 100) +
      '%' + (useHold ? '，定身符+30%' : '') + '），掷出' + roll.toFixed(2));
    if (roll < chance) {
      this.tell((useHold ? '定身符金光一闪，' : '') + '你欺身而上封住对方气海——生擒成功！', 'good');
      this.winCombat(true);
      return true;
    }
    this.tell('对方拼死挣脱，狂性大发，连出杀招！', 'bad');
    this.enemyTurn();
    if (s.phase === 'combat') this.enemyTurn(); // 暴起：连击两次
    if (s.phase === 'combat') s.combat.turn = 'player';
    return false;
  };

  /** 遁走。guaranteed=true（隐匿符）必成 */
  Game.prototype.flee = function (guaranteed) {
    var s = this.state;
    if (s.phase !== 'combat') return null;
    var ok;
    if (guaranteed) {
      s.player.items.hideTalisman -= 1;
      ok = true;
      this.tell('你拍出隐匿符，身形化入雾气，安然脱身。', 'good');
    } else {
      var chance = clamp(0.35 + (s.player.spd - s.combat.enemy.spd) * 0.05, 0.1, 0.9);
      ok = this.rng() < chance;
      this.log('遁走判定：成功率' + Math.round(chance * 100) + '%，' + (ok ? '成功' : '失败'));
    }
    if (ok) {
      var wasBounty = s.combat.isBounty;
      s.combat = null;
      s.phase = 'hunt';
      if (!guaranteed) this.tell('你且战且退，总算甩脱了对手。', 'info');
      if (wasBounty) {
        s.hunt.found = false; // 打草惊蛇，需要重新追踪
        this.tell('目标受惊转移了藏身处，你需要重新追踪。', 'bad');
      }
      this.afterCombatAction();
      return true;
    }
    this.tell('遁走失败！对方封住了你的退路。', 'bad');
    this.enemyTurn();
    return false;
  };

  /** 敌方回合 */
  Game.prototype.enemyTurn = function () {
    var s = this.state;
    if (!s.combat) return;
    var e = s.combat.enemy;
    var dmg = Math.round(e.atk * (0.85 + this.rng() * 0.3));
    s.player.hp -= dmg;
    this.log(e.name + '攻击，伤害' + dmg + '，我余' + Math.max(0, s.player.hp));
    this.tell(e.name + '发起攻击，你受到 ' + dmg + ' 点伤害！', 'bad');
    if (s.player.hp <= 0) {
      this.playerDefeated();
      return;
    }
    if (s.player.hp < s.player.maxHp * 0.3) this.tell(DATA.MONOLOGUES.lowHp, 'monologue');
    s.combat.turn = 'player';
    s.combat.round += 1;
  };

  /**
   * 战败不判死（对新手友好）：重伤遁回缉妖堂，损失 15% 灵石，养伤 3 天。
   * 真正的败局只有一个——月末还不上账。
   */
  Game.prototype.playerDefeated = function () {
    var s = this.state;
    var lost = Math.round(s.player.stones * 0.15);
    s.player.stones -= lost;
    s.player.hp = Math.round(s.player.maxHp * 0.3);
    s.player.mp = Math.round(s.player.maxMp * 0.3);
    var wasBounty = s.combat && s.combat.isBounty;
    s.combat = null;
    this.pendingActionAfterCombat = false;
    this.log('战败：损失灵石' + lost + '，养伤3天');
    this.tell('眼前一黑，你拼着最后一口真气遁出战场……醒来时已躺在缉妖堂后屋，' +
      '丢了 ' + lost + ' 块灵石，养伤耗去 3 天。', 'bad');
    if (s.hunt) {
      if (s.failedOnce.indexOf(s.hunt.bountyId) === -1 && wasBounty) s.failedOnce.push(s.hunt.bountyId);
      s.hunt = null;
    }
    s.phase = 'home';
    this.advanceDays(3);
  };

  /** 战胜。captured=true 表示生擒 */
  Game.prototype.winCombat = function (captured) {
    var s = this.state;
    if (s.combat.isBounty) {
      this.finishBounty(captured);
    } else {
      // 遭遇战小怪：小额灵石+修为
      var stones = 15 + Math.floor(this.rng() * 25) + s.combat.enemy.layer * 4;
      var exp = 8 + s.combat.enemy.layer * 3;
      s.player.stones += stones;
      s.combat = null;
      s.phase = 'hunt';
      this.tell('你击退了' + '来犯之敌，缴获 ' + stones + ' 灵石。', 'good');
      this.gainExp(exp);
      this.afterCombatAction();
    }
    return true;
  };

  /** 遭遇战/战斗由探索触发时，战后补扣当次探索的行动点 */
  Game.prototype.afterCombatAction = function () {
    if (this.pendingActionAfterCombat) {
      this.pendingActionAfterCombat = false;
      if (this.state.phase === 'hunt') this.spendAction();
    }
  };

  /**
   * 完成悬赏：发赏金（生擒×1.6）、修为（生擒×1.5）、
   * 记录月度统计、掉落首擒收集卡、返程回家。
   */
  Game.prototype.finishBounty = function (captured) {
    var s = this.state;
    var b = this.bountyOf(s.hunt.bountyId);
    var t = this.territoryOf(s.hunt.terrId);
    var pay = s.hunt.pay;
    var exp = b.exp;
    if (captured) { pay = Math.round(pay * 1.6); exp = Math.round(exp * 1.5); }

    s.player.stones += pay;
    s.bountiesDone.push(b.id);
    s.monthStats.bounties += 1;
    if (captured) { s.capturedIds.push(b.id); s.monthStats.captures += 1; }

    this.log('完成悬赏' + b.id + (captured ? '（生擒）' : '（击杀）') + '，赏金' + pay);
    this.tell('【悬赏完成】' + b.name + ' —— ' + (captured ? '生擒归案' : '当场格杀') +
      '。你押送' + (captured ? '人犯' : '尸身') + '回镇交差，领得赏金 ' + pay + ' 灵石。', 'good');

    if (captured && b.dropCard && !s.cards[b.dropCard]) {
      this.addCard(b.dropCard, '你从' + b.name + '的储物袋中搜出了一件东西——');
    }

    s.combat = null;
    s.hunt = null;
    s.phase = 'home';
    this.pendingActionAfterCombat = false;
    this.gainExp(exp);
    this.advanceDays(t.distance);
  };

  /* ============ 成长线 ============ */

  /** 获得修为（受「黄枫谷的指引」事件加成） */
  Game.prototype.gainExp = function (n) {
    var s = this.state;
    if (s.effects.expBoost) n = Math.round(n * 1.2);
    s.player.exp += n;
    this.tell('修为 +' + n + '。', 'info');
    this.log('获得修为' + n + '，当前' + s.player.exp);
  };

  /** 当前层配置 */
  Game.prototype.levelInfo = function () {
    return DATA.LEVELS[this.state.player.layer - 1];
  };

  /** 是否满足突破条件（修为满 + 本源够 + 未到顶层） */
  Game.prototype.canBreakthrough = function () {
    var p = this.state.player;
    var lv = this.levelInfo();
    return p.layer < 13 && p.exp >= lv.expNeed && p.origin >= lv.originCost;
  };

  /** 突破小境界：消耗修为与本源（核心文档：本源加点成长） */
  Game.prototype.breakthrough = function () {
    var s = this.state, p = s.player;
    if (!this.canBreakthrough()) return false;
    var lv = this.levelInfo();
    p.exp -= lv.expNeed;
    p.origin -= lv.originCost;
    p.layer += 1;
    var g = lv.gain;
    p.maxHp += g.hp; p.hp = p.maxHp;
    p.maxMp += g.mp; p.mp = p.maxMp;
    p.atk += g.atk; p.sense += g.sense; p.spd += g.spd;
    s.spells = this.spellsForLayer(p.layer);

    this.log('突破至练气' + p.layer + '层，消耗本源' + lv.originCost);
    this.tell('【突破】灵力鼓荡，经脉贯通——你成功突破至【练气' + this.layerName(p.layer) +
      '层】！气血+' + g.hp + ' 灵力+' + g.mp + ' 术法+' + g.atk + ' 神识+' + g.sense + ' 遁速+' + g.spd +
      (lv.originCost ? '（消耗本源 ' + lv.originCost + '）' : ''), 'good');
    var mono = DATA.MONOLOGUES.breakthrough[(p.layer) % DATA.MONOLOGUES.breakthrough.length];
    this.tell(mono, 'monologue');
    var newSpell = null;
    DATA.SPELLS.forEach(function (sp) { if (sp.unlockLayer === p.layer) newSpell = sp; });
    if (newSpell) this.tell('你领悟了新法术【' + newSpell.name + '】：' + newSpell.desc, 'good');
    return true;
  };

  Game.prototype.layerName = function (n) {
    var cn = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三'];
    return cn[n - 1];
  };

  /* ============ 收集线与原著事件 ============ */

  /** 开一次盲盒（消耗本源） */
  Game.prototype.drawGacha = function () {
    var s = this.state;
    if (s.phase !== 'home' || s.player.origin < DATA.GACHA.cost) return null;
    s.player.origin -= DATA.GACHA.cost;
    var rarity = parseInt(weightedPick(this.rng, DATA.GACHA.rates), 10);
    var pool = DATA.CARDS.filter(function (c) { return c.rarity === rarity; });
    var card = pool[Math.floor(this.rng() * pool.length)];
    this.log('盲盒：稀有度' + rarity + ' → ' + card.name);

    if (s.cards[card.id]) {
      s.cards[card.id] += 1;
      s.player.origin += DATA.GACHA.dupRefund;
      this.tell('盲盒开出【' + card.name + '】（' + this.rarityName(rarity) + '·' + card.type +
        '）——已有此卡，折算 ' + DATA.GACHA.dupRefund + ' 本源。', 'info');
      return { card: card, dup: true };
    }
    this.addCard(card.id, '盲盒灵光散去——');
    return { card: card, dup: false };
  };

  Game.prototype.rarityName = function (r) {
    return { 1: '凡品', 2: '良品', 3: '珍品' }[r];
  };

  Game.prototype.cardOf = function (id) {
    for (var i = 0; i < DATA.CARDS.length; i++) {
      if (DATA.CARDS[i].id === id) return DATA.CARDS[i];
    }
    return null;
  };

  /** 获得新卡的统一入口（盲盒/商铺/首擒掉落三条路径都走这里） */
  Game.prototype.addCard = function (cardId, prefix) {
    var s = this.state;
    var card = this.cardOf(cardId);
    if (!card) return;
    if (!s.cards[cardId]) {
      s.cards[cardId] = 1;
      s.monthStats.newCards += 1;
      this.tell((prefix || '') + '获得收集卡【' + card.name + '】（' + this.rarityName(card.rarity) +
        '·' + card.type + '类）：' + card.desc, 'good');
      this.checkStoryEvents();
    } else {
      s.cards[cardId] += 1;
    }
  };

  /** 检查是否有原著事件达成触发条件（网状依赖） */
  Game.prototype.checkStoryEvents = function () {
    var s = this.state, self = this;
    DATA.STORY_EVENTS.forEach(function (ev) {
      if (s.eventsTriggered.indexOf(ev.id) !== -1) return;
      var ok = ev.needCards.every(function (cid) { return s.cards[cid] > 0; });
      if (!ok) return;
      s.eventsTriggered.push(ev.id);
      self.applyEventEffect(ev);
      self.log('触发原著事件：' + ev.name);
      self.tell('【原著事件 · ' + ev.name + '】' + ev.story + '（效果：' + ev.effectDesc + '）', 'event');
    });
  };

  Game.prototype.applyEventEffect = function (ev) {
    var s = this.state;
    s.effects[ev.effect] = true;
    if (ev.effect === 'senseUp') s.player.sense += 8;
  };

  /* ============ 经济：商铺与家中休整 ============ */

  /** 商铺实际价格（受「七玄门旧谊」九折） */
  Game.prototype.shopPrice = function (item) {
    var p = item.price;
    if (this.state.effects.shopDiscount) p = Math.round(p * 0.9);
    return p;
  };

  Game.prototype.buyShopItem = function (shopId) {
    var s = this.state;
    if (s.phase !== 'home') return false;
    var item = null;
    DATA.SHOP_ITEMS.forEach(function (it) { if (it.id === shopId) item = it; });
    if (!item) return false;
    if (item.buyCard && s.cards[item.cardId]) return false; // 已有卡不重复卖
    var price = this.shopPrice(item);
    if (s.player.stones < price) return false;
    s.player.stones -= price;
    if (item.buyCard) {
      this.addCard(item.cardId, '你在万宝楼重金购得——');
    } else {
      s.player.items[item.id] += 1;
      this.tell('购入【' + item.name + '】，花费 ' + price + ' 灵石。', 'info');
    }
    this.log('购买' + item.name + '花费' + price);
    return true;
  };

  /** 战斗外吃丹药 */
  Game.prototype.useItemOutOfCombat = function (itemId) {
    var s = this.state, p = s.player;
    if (s.phase === 'combat' || !p.items[itemId] || p.items[itemId] <= 0) return false;
    var boost = s.effects.pillBoost ? 1.5 : 1;
    if (itemId === 'healPill') {
      p.items.healPill -= 1;
      p.hp = clamp(p.hp + Math.round(50 * boost), 0, p.maxHp);
      this.tell('你服下疗伤丹，伤势好转。', 'info');
      return true;
    }
    if (itemId === 'manaPill') {
      p.items.manaPill -= 1;
      p.mp = clamp(p.mp + Math.round(30 * boost), 0, p.maxMp);
      this.tell('你服下聚灵丹，灵力充盈。', 'info');
      return true;
    }
    return false;
  };

  /** 在缉妖堂闭关一天：完全恢复气血灵力 */
  Game.prototype.restAtHome = function () {
    var s = this.state;
    if (s.phase !== 'home') return false;
    s.player.hp = s.player.maxHp;
    s.player.mp = s.player.maxMp;
    this.tell('你在缉妖堂闭门调息一日，气血灵力尽复。', 'info');
    this.log('在家休整1天');
    this.advanceDays(1);
    return true;
  };

  /* ============ 导出 ============ */

  var API = { Game: Game, DATA: DATA };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  } else {
    root.GameCore = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
