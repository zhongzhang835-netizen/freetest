/**
 * ui.js —— 《凡人缉凶录》界面层
 * --------------------------------------------------
 * 职责：把 game.js 的状态渲染成页面，并把按钮点击转成
 * 对逻辑层方法的调用。每次操作后统一 refresh() + 自动存档。
 *
 * 模块索引：
 *   入口与刷新   ：init / refresh / bindTabs
 *   顶栏与角色   ：renderTopbar / renderPlayer
 *   主区域       ：renderHome（悬赏板/商铺/盲盒/图鉴）
 *                  renderHunt（秘境探索）
 *                  renderCombat（斗法）
 *                  renderEnded（结局）
 *   叙事消息流   ：renderFeed / pushFeed
 */

(function () {
  'use strict';

  var Game = window.GameCore.Game;
  var DATA = window.GameCore.DATA;
  var game = new Game();
  window.game = game;         // 暴露到控制台，方便查看 game.state.log 监控日志
  window.uiRefresh = refresh; // 暴露刷新入口，方便控制台调试与自动化测试

  var feedItems = [];   // 叙事消息流（累积显示）
  var homeTab = 'board';// 缉妖堂当前页签

  /* ---------- 小工具 ---------- */

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function btn(label, cls, onClick, disabled) {
    var b = el('button', 'btn ' + (cls || ''), label);
    if (disabled) b.disabled = true;
    else b.onclick = function () { onClick(); refresh(); };
    return b;
  }

  function bar(cur, max, cls) {
    var pct = max > 0 ? Math.max(0, Math.min(100, cur / max * 100)) : 0;
    return '<div class="bar ' + cls + '"><i style="width:' + pct + '%"></i>' +
      '<span>' + Math.max(0, cur) + ' / ' + max + '</span></div>';
  }

  /* ---------- 入口 ---------- */

  function init() {
    if (!game.load()) game.newGame();
    // 老存档处于战斗/结局中也能正常续玩
    pushFeed(game.drainMsg());
    refresh();
  }

  function restart() {
    game.clearSave();
    feedItems = [];
    homeTab = 'board';
    game.newGame();
    pushFeed(game.drainMsg());
    refresh();
  }

  /** 全量刷新：顶栏 + 角色栏 + 主区域 + 消息流，并自动存档 */
  function refresh() {
    pushFeed(game.drainMsg());
    game.save();
    renderTopbar();
    renderPlayer();
    var main = $('main-area');
    main.innerHTML = '';
    var phase = game.state.phase;
    if (phase === 'home') renderHome(main);
    else if (phase === 'hunt') renderHunt(main);
    else if (phase === 'combat') renderCombat(main);
    else renderEnded(main);
    renderFeed();
  }

  /* ---------- 顶栏 ---------- */

  function renderTopbar() {
    var s = game.state;
    var due = game.nextDue();
    var month = Math.min(4, Math.floor((s.day - 1) / 30) + 1);
    $('top-day').innerHTML = '第 <b>' + s.day + '</b> / ' + DATA.TOTAL_DAYS + ' 天（第' + month + '月）';
    $('top-debt').innerHTML = due
      ? '下期还款：<b>' + due.amount + '</b> 灵石（' + (due.daysLeft <= 0 ? '今日' : due.daysLeft + ' 天后') + '）'
      : '欠款已全部还清';
    $('top-stones').innerHTML = '灵石 <b>' + s.player.stones + '</b>';
    $('top-origin').innerHTML = '本源 <b>' + s.player.origin + '</b>';
  }

  /* ---------- 角色栏 ---------- */

  function renderPlayer() {
    var p = game.state.player;
    var lv = game.levelInfo();
    var box = $('player-panel');
    var itemNames = { healPill: '疗伤丹', manaPill: '聚灵丹', holdTalisman: '定身符', fireTalisman: '火蟒符', hideTalisman: '隐匿符' };
    var items = Object.keys(p.items).map(function (k) {
      return '<span class="chip">' + itemNames[k] + ' ×' + p.items[k] + '</span>';
    }).join('');
    var spells = game.spellsForLayer(p.layer).map(function (sp) {
      return '<span class="chip spell" title="' + sp.desc + '">' + sp.name + '</span>';
    }).join('');
    var effects = game.state.eventsTriggered.map(function (id) {
      var ev = null;
      DATA.STORY_EVENTS.forEach(function (e) { if (e.id === id) ev = e; });
      return '<span class="chip effect" title="' + ev.story + '">' + ev.effectDesc + '</span>';
    }).join('');

    box.innerHTML =
      '<div class="p-name">无名散修 · <b>练气' + game.layerName(p.layer) + '层</b>' +
      '<span class="weak" title="弱点：四灵根伪灵根，修炼缓慢。目标：攒够身家换一颗筑基丹。">伪灵根</span></div>' +
      '<div class="p-row">气血 ' + bar(p.hp, p.maxHp, 'hp') + '</div>' +
      '<div class="p-row">灵力 ' + bar(p.mp, p.maxMp, 'mp') + '</div>' +
      '<div class="p-row">修为 ' + bar(p.exp, lv.expNeed, 'exp') + '</div>' +
      '<div class="p-stats">术法 <b>' + p.atk + '</b>　神识 <b>' + p.sense + '</b>　遁速 <b>' + p.spd + '</b></div>' +
      '<div class="p-chips">' + spells + '</div>' +
      '<div class="p-chips">' + items + '</div>' +
      (effects ? '<div class="p-chips">' + effects + '</div>' : '');

    var breakBox = $('break-box');
    breakBox.innerHTML = '';
    if (p.layer < 13) {
      var canB = game.canBreakthrough();
      var tip = '突破需修为 ' + lv.expNeed + ' + 本源 ' + lv.originCost;
      var b = btn('突破 · 练气' + game.layerName(p.layer + 1) + '层<small>' + tip + '</small>',
        'gold block', function () { game.breakthrough(); }, !canB);
      breakBox.appendChild(b);
    }
  }

  /* ---------- 缉妖堂（home） ---------- */

  function renderHome(main) {
    var s = game.state;
    var tabs = el('div', 'tabs');
    [['board', '悬赏板'], ['shop', '万宝楼'], ['gacha', '本源盲盒'], ['cards', '收集图鉴'], ['events', '原著事件']].forEach(function (t) {
      var b = el('button', 'tab' + (homeTab === t[0] ? ' on' : ''), t[1]);
      b.onclick = function () { homeTab = t[0]; refresh(); };
      tabs.appendChild(b);
    });
    main.appendChild(tabs);

    var body = el('div', 'tab-body');
    main.appendChild(body);

    if (homeTab === 'board') renderBoard(body);
    else if (homeTab === 'shop') renderShop(body);
    else if (homeTab === 'gacha') renderGacha(body);
    else if (homeTab === 'cards') renderCards(body);
    else renderEvents(body);

    var foot = el('div', 'home-foot');
    foot.appendChild(btn('闭关休整一日（气血灵力全满，耗 1 天）', '', function () { game.restAtHome(); }));
    if (s.player.items.healPill > 0) foot.appendChild(btn('服疗伤丹', '', function () { game.useItemOutOfCombat('healPill'); }));
    if (s.player.items.manaPill > 0) foot.appendChild(btn('服聚灵丹', '', function () { game.useItemOutOfCombat('manaPill'); }));
    foot.appendChild(btn('重新开始', 'danger', function () {
      if (confirm('确定要删档重开吗？')) restart();
    }));
    main.appendChild(foot);
  }

  function renderBoard(body) {
    var s = game.state;
    body.appendChild(el('div', 'hint',
      '挑一张悬赏令出发吧。生擒赏金 ×1.6、修为 ×1.5，但需要先打探足够的情报。' +
      '完成 ' + s.bountiesDone.length + ' / ' + DATA.BOUNTIES.length + ' 张。'));
    var list = el('div', 'bounty-list');
    game.availableBounties().forEach(function (e) {
      var b = e.data, t = e.territory;
      var card = el('div', 'bounty' + (b.final ? ' final' : ''));
      card.innerHTML =
        '<div class="b-head"><b>' + b.name + '</b><span class="b-pay">' + e.pay + ' 灵石</span></div>' +
        '<div class="b-meta">练气' + game.layerName(b.layer) + '层 · ' + t.name +
        '（' + t.distance + ' 天路程 · 追踪期 ' + t.trackDays + ' 天）· 情报需求 ' + b.infoNeed + ' 条</div>' +
        '<div class="b-meta dim">' + b.desc + '</div>' +
        '<div class="b-meta dim">秘境链接 ' + t.douyinTag + ' · 人气 ' + t.popularity +
        '（赏金已含 +' + Math.round(t.popularity / DATA.POP_DIVISOR * 100) + '% 人气加成）</div>';
      card.appendChild(btn('接下悬赏，出发', 'gold', function () { game.acceptBounty(b.id); }));
      list.appendChild(card);
    });
    body.appendChild(list);
  }

  function renderShop(body) {
    var s = game.state;
    body.appendChild(el('div', 'hint', '万宝楼童叟无欺' +
      (s.effects.shopDiscount ? '（七玄门旧谊：全场九折）' : '') + '。'));
    DATA.SHOP_ITEMS.forEach(function (it) {
      if (it.buyCard && s.cards[it.cardId]) return;
      var price = game.shopPrice(it);
      var row = el('div', 'shop-row');
      row.innerHTML = '<div><b>' + it.name + '</b><span class="dim"> —— ' + it.desc + '</span></div>';
      row.appendChild(btn(price + ' 灵石', 'gold', function () { game.buyShopItem(it.id); },
        s.player.stones < price));
      body.appendChild(row);
    });
  }

  function renderGacha(body) {
    var s = game.state;
    body.appendChild(el('div', 'hint',
      '消耗 ' + DATA.GACHA.cost + ' 本源开一次盲盒，可获角色/道具/场景/事件四类收集卡。' +
      '概率：凡品 60%、良品 30%、珍品 10%。重复卡折算 ' + DATA.GACHA.dupRefund + ' 本源。' +
      '本源来自每月月末的界域结算——多完成悬赏、多生擒、多集卡，产出就多。'));
    body.appendChild(btn('开启盲盒（本源 ' + DATA.GACHA.cost + '）', 'gold big',
      function () { game.drawGacha(); }, s.player.origin < DATA.GACHA.cost));
  }

  function renderCards(body) {
    var s = game.state;
    var owned = Object.keys(s.cards).length;
    body.appendChild(el('div', 'hint', '收集进度 ' + owned + ' / ' + DATA.CARDS.length +
      '。集齐特定组合可触发原著事件，获得永久增益。'));
    ['角色', '道具', '场景', '事件'].forEach(function (type) {
      var sec = el('div', 'card-sec');
      sec.appendChild(el('div', 'sec-title', type + '类'));
      var grid = el('div', 'card-grid');
      DATA.CARDS.filter(function (c) { return c.type === type; }).forEach(function (c) {
        var have = s.cards[c.id] > 0;
        var d = el('div', 'ccard r' + c.rarity + (have ? '' : ' locked'));
        d.innerHTML = have
          ? '<b>' + c.name + '</b><i>' + game.rarityName(c.rarity) + (s.cards[c.id] > 1 ? ' ×' + s.cards[c.id] : '') + '</i><p>' + c.desc + '</p>'
          : '<b>？？？</b><i>' + game.rarityName(c.rarity) + '</i><p>尚未获得</p>';
        grid.appendChild(d);
      });
      sec.appendChild(grid);
      body.appendChild(sec);
    });
  }

  function renderEvents(body) {
    var s = game.state;
    body.appendChild(el('div', 'hint',
      '原著事件严格忠于《凡人修仙传》剧情。一张收集卡可能是多个事件的钥匙（网状依赖）；' +
      '关键卡有盲盒、商铺、首次生擒掉落等多条获取路径。'));
    DATA.STORY_EVENTS.forEach(function (ev) {
      var done = s.eventsTriggered.indexOf(ev.id) !== -1;
      var need = ev.needCards.map(function (cid) {
        var c = game.cardOf(cid);
        var have = s.cards[cid] > 0;
        return '<span class="chip ' + (have ? 'have' : 'miss') + '">' + (have ? c.name : c.type + '·？？？') + '</span>';
      }).join(' + ');
      var d = el('div', 'ev-row' + (done ? ' done' : ''));
      d.innerHTML = '<b>' + (done ? '✦ ' : '') + ev.name + '</b><div class="dim">' +
        (done ? ev.story : '触发条件：' + need) + '</div><div class="ev-fx">' + ev.effectDesc + '</div>';
      body.appendChild(d);
    });
  }

  /* ---------- 秘境探索（hunt） ---------- */

  function renderHunt(main) {
    var s = game.state;
    var h = s.hunt;
    var t = game.territoryOf(h.terrId);
    var b = game.bountyOf(h.bountyId);

    var head = el('div', 'hunt-head');
    head.innerHTML = '<b>' + t.name + '</b> · 追缉【' + b.name + '】' +
      '<div class="dim">线索 ' + h.clues + ' / ' + b.infoNeed + '（满情报生擒成功率约 ' +
      Math.round(game.captureChance(false) * 100) + '%' + '，用定身符 +30%）　剩余追踪期 <b>' +
      h.daysLeft + '</b> 天　今日行动 <b>' + h.actions + '</b> / 2</div>';
    main.appendChild(head);

    if (h.found) {
      var found = el('div', 'found-box');
      found.appendChild(el('div', '', '你已锁定目标的藏身之处。如何动手？'));
      var c = Math.round(game.captureChance(s.player.items.holdTalisman > 0) * 100);
      found.appendChild(btn('设伏生擒（成功率约 ' + c + '%' +
        (s.player.items.holdTalisman > 0 ? '，自动使用定身符' : '') + '；失败将被反扑）', 'gold',
        function () { game.ambushCapture(); }));
      found.appendChild(btn('正面斗法（战斗中也可尝试生擒）', 'danger', function () { game.duelTarget(); }));
      main.appendChild(found);
    } else {
      var acts = el('div', 'hunt-actions');
      acts.appendChild(btn('追踪目标（成功率约 ' +
        Math.round(Math.min(95, 20 + h.clues * 15 + s.player.sense * 2)) + '%，耗 1 行动）', 'gold',
        function () { game.trackTarget(); }));
      acts.appendChild(btn('打坐调息（回复气血灵力，耗 1 行动）', '', function () { game.restInWild(); }));
      main.appendChild(acts);
    }

    var grid = el('div', 'loc-grid');
    t.locations.forEach(function (loc, i) {
      var d = el('button', 'loc');
      d.innerHTML = '<b>' + loc.name + '</b><i>探索（耗 1 行动）</i>';
      d.onclick = function () { game.explore(i); refresh(); };
      grid.appendChild(d);
    });
    main.appendChild(grid);

    main.appendChild(btn('放弃追踪，返回缉妖堂（赏金降为九折）', 'danger', function () {
      if (confirm('确定放弃本次追踪吗？')) game.abandonHunt();
    }));
  }

  /* ---------- 斗法（combat） ---------- */

  function renderCombat(main) {
    var s = game.state;
    var c = s.combat;
    var box = el('div', 'combat-box');
    box.innerHTML =
      '<div class="enemy"><b>' + c.enemy.name + '</b><span class="dim"> 练气' +
      game.layerName(Math.max(1, Math.min(13, c.enemy.layer))) + '层</span>' +
      bar(c.enemy.hp, c.enemy.maxHp, 'ehp') + '</div>' +
      '<div class="vs">✕ 第 ' + c.round + ' 回合 ✕</div>';
    main.appendChild(box);

    var acts = el('div', 'combat-actions');
    game.spellsForLayer(s.player.layer).forEach(function (sp) {
      acts.appendChild(btn(sp.name + (sp.mpCost ? '<small>灵力 ' + sp.mpCost + '</small>' : '<small>普攻</small>'),
        'spell-btn', function () { game.castSpell(sp.id); }, s.player.mp < sp.mpCost));
    });
    main.appendChild(acts);

    var sub = el('div', 'combat-actions');
    if (c.isBounty) {
      var ratio = c.enemy.hp / c.enemy.maxHp;
      var cc = Math.round(game.captureChance(s.player.items.holdTalisman > 0, ratio) * 100);
      sub.appendChild(btn('尝试生擒（约 ' + cc + '%' +
        (s.player.items.holdTalisman > 0 ? '，自动用定身符' : '') + '；失败挨两刀）', 'gold',
        function () { game.attemptCapture(); }));
    }
    if (s.player.items.healPill > 0) sub.appendChild(btn('疗伤丹 ×' + s.player.items.healPill, '', function () { game.useItemInCombat('healPill'); }));
    if (s.player.items.manaPill > 0) sub.appendChild(btn('聚灵丹 ×' + s.player.items.manaPill, '', function () { game.useItemInCombat('manaPill'); }));
    if (s.player.items.fireTalisman > 0) sub.appendChild(btn('火蟒符 ×' + s.player.items.fireTalisman, '', function () { game.useItemInCombat('fireTalisman'); }));
    if (s.player.items.hideTalisman > 0) sub.appendChild(btn('隐匿符遁走（必成）', '', function () { game.useItemInCombat('hideTalisman'); }));
    sub.appendChild(btn('遁走', 'danger', function () { game.flee(false); }));
    main.appendChild(sub);
  }

  /* ---------- 结局（ended） ---------- */

  function renderEnded(main) {
    var s = game.state;
    var titles = {
      trueEnding: '真结局 · 问鼎筑基',
      revenge: '结局 · 快意恩仇',
      debtFree: '结局 · 债清身安',
      bankrupt: '败局 · 缉妖堂易主'
    };
    var box = el('div', 'end-box' + (s.ending === 'bankrupt' ? ' bad' : ''));
    box.appendChild(el('h2', '', titles[s.ending] || '游戏结束'));
    box.appendChild(el('div', 'end-stats',
      '存活 ' + Math.min(s.day, DATA.TOTAL_DAYS) + ' 天 · 完成悬赏 ' + s.bountiesDone.length +
      ' 张（生擒 ' + s.capturedIds.length + '）· 境界 练气' + game.layerName(s.player.layer) +
      '层 · 收集 ' + Object.keys(s.cards).length + ' / ' + DATA.CARDS.length +
      ' · 触发原著事件 ' + s.eventsTriggered.length + ' / ' + DATA.STORY_EVENTS.length));
    box.appendChild(btn('再开一局', 'gold big', restart));
    main.appendChild(box);
  }

  /* ---------- 叙事消息流 ---------- */

  function pushFeed(msgs) {
    msgs.forEach(function (m) { feedItems.push(m); });
    if (feedItems.length > 120) feedItems = feedItems.slice(-120);
  }

  function renderFeed() {
    var box = $('feed');
    box.innerHTML = feedItems.map(function (m) {
      return '<div class="msg ' + m.kind + '"><span class="d">第' + m.day + '天</span>' + m.text + '</div>';
    }).join('');
    box.scrollTop = box.scrollHeight;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
