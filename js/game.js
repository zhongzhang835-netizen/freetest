/**
 * game.js —— 主控制器：初始化、主循环、动作分发
 * ------------------------------------------------------------------
 * 这里把所有系统粘合起来：
 *  - 启动时读档 + 离线结算 + 成就校验；
 *  - 主循环（200ms）：积累修为、自动爬塔、自动突破(可选)、渲染、存档；
 *  - 通过事件委托处理界面上所有 [data-action] 操作。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  const G = { state: null, last: 0, acc: { render: 0, save: 0, ach: 0 } };
  ZT.game = G;
  const UI = ZT.UI;

  /* ============================ 初始化 ============================ */
  function init() {
    G.state = ZT.State.load();

    // 离线结算
    const offline = ZT.State.settleOffline(G.state);
    if (offline) showOfflineModal(offline);

    ZT.Achievements.check(G.state);
    UI.updateHUD(G.state);
    UI.setTab('cultivation', G.state);

    bindEvents();
    G.last = performance.now();
    setInterval(tick, 200);

    // 退出/切后台时存档，记录 lastSeen 供离线结算
    window.addEventListener('beforeunload', () => ZT.State.save(G.state));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ZT.State.save(G.state);
    });

    UI.toast('🌄 欢迎来到诸天万界 · 凡人修仙传赛季', 'gold');
  }

  /* ============================ 主循环 ============================ */
  function tick() {
    const s = G.state;
    const now = performance.now();
    let dt = (now - G.last) / 1000;
    G.last = now;
    if (dt > 2) dt = 2; // 后台节流时夹紧，避免一次性暴涨（真正离线已单独结算）

    // 修为积累
    ZT.Cultivation.addExp(s, ZT.Cultivation.expPerSec(s) * dt);

    // 自动突破（可选）
    if (s.settings.autoBreak && ZT.Cultivation.canBreak(s)) {
      doBreak({});
    }

    // 自动爬塔
    const r = ZT.Battle.tick(s, dt);
    if (r) handleBattleResult(r);

    // 渲染节流
    UI.updateHUD(s);
    if (UI.currentTab === 'cultivation') UI.renderTab(s);
    else if (UI.currentTab === 'battle') UI.updateBattleNumbers(s);

    G.acc.render += dt;
    if (G.acc.render >= 1.5) {
      G.acc.render = 0;
      if (UI.currentTab !== 'cultivation' && UI.currentTab !== 'battle') UI.renderTab(s);
    }

    // 成就校验
    G.acc.ach += dt;
    if (G.acc.ach >= 1.0) { G.acc.ach = 0; checkAch(); }

    // 自动存档
    G.acc.save += dt;
    if (G.acc.save >= 5) { G.acc.save = 0; ZT.State.save(s); }
  }

  function checkAch() {
    const newly = ZT.Achievements.check(G.state);
    newly.forEach((a) => {
      UI.toast(`🏆 成就达成【${a.name}】 称号「${a.title}」 ⭐+${a.starchip}`, 'gold');
    });
  }

  /* ============================ 战斗结果处理 ============================ */
  function handleBattleResult(r) {
    if (r.win) {
      UI.pushBattleLog(`⚔️ 第${r.floor}层 · 击败【${r.boss}】 战力 ${UI.fmt(r.power)}≥${UI.fmt(r.req)} ｜ 灵石+${UI.fmt(r.reward)}`, 'win');
      if (r.starchip > 0) UI.pushBattleLog(`⭐ 里程碑达成！星筹 +${r.starchip}`, 'sc');
    } else {
      UI.pushBattleLog(`🛡️ 第${r.floor}层【${r.boss}】 战力 ${UI.fmt(r.power)}＜${UI.fmt(r.req)}，暂未通过。去变强吧！`, 'lose');
    }
  }

  /* ============================ 突破 ============================ */
  function doBreak(opts) {
    const s = G.state;
    const res = ZT.Cultivation.attemptBreak(s, opts);
    if (!res || !res.ok) { UI.toast('修为不足，无法突破', 'lose'); return; }
    if (res.success) {
      let extra = '';
      if (res.usedTalisman) extra = '（护道符必成）';
      else if (res.usedPills) extra = `（突破丹×${res.usedPills}）`;
      let sc = res.starchipGained > 0 ? `<div style="color:var(--jade);margin-top:8px">🎉 进入全新大境界！星筹 +${res.starchipGained}</div>` : '';
      if (!s.settings.autoBreak) {
        UI.modal(`<h2>🌟 突破成功</h2>
          <div class="center" style="padding:10px 0">
            <div style="font-size:18px;color:var(--ink-soft)">${res.from}</div>
            <div style="font-size:30px;margin:8px 0">⬇️</div>
            <div style="font-size:24px;font-weight:800;color:var(--jade)">${res.to}</div>
            <div class="muted" style="margin-top:6px">骰点 ${(res.roll*100).toFixed(1)} ＜ 成功率 ${(res.rate*100).toFixed(1)}% ${extra}</div>
            ${sc}
          </div>
          <div class="center"><button class="btn primary" data-action="closeModal">继续修行</button></div>`);
      } else {
        UI.toast(`🌟 突破成功：${res.to}`, 'win');
      }
    } else {
      UI.toast(`💢 突破失败！保留修为，道韵 +${(ZT.CONFIG.cultivation.daoyunPerFail*100).toFixed(0)}%（现 ${(res.daoyun*100).toFixed(0)}%），灵石 +${UI.fmt(res.stoneBack)}`, 'lose');
    }
    UI.updateHUD(s);
    UI.renderTab(s);
  }

  /* ============================ 抽卡 ============================ */
  function doDraw(poolKey, times) {
    const s = G.state;
    const pool = ZT.CONFIG.gacha[poolKey];
    const need = pool.cost * times;
    const have = pool.currency === 'stone' ? s.stone : s.origin;
    if (have < pool.cost) { UI.toast(`${pool.currencyName}不足`, 'lose'); return; }

    const results = times === 1 ? [ZT.Collection.drawOne(s, poolKey)] : ZT.Collection.drawTen(s, poolKey);
    const valid = results.filter(Boolean);
    if (!valid.length) { UI.toast(`${pool.currencyName}不足`, 'lose'); return; }

    const cells = valid.map((r) => {
      const rar = ZT.RARITY[r.rarity];
      const note = r.isNew ? '<span class="dnew">新获得</span>'
        : (r.dupStone ? '<span class="dnew">满星→石+' + r.dupStone + '</span>' : '<span class="dnew">升★' + r.star + '</span>');
      return `<div class="draw-cell" style="border-color:${rar.color}66">
        <div class="dr" style="color:${rar.color}">${rar.name}</div>
        <div class="dn">${r.name}</div>${note}</div>`;
    }).join('');

    const best = valid.reduce((a, b) => ZT.RARITY[b.rarity].order > ZT.RARITY[a.rarity].order ? b : a);
    UI.modal(`<h2>🎴 ${pool.name} · ${valid.length} 连结果</h2>
      <div class="muted" style="margin-bottom:8px">最佳：<b style="color:${ZT.RARITY[best.rarity].color}">${ZT.RARITY[best.rarity].name} ${best.name}</b>
       ｜ RNG 序号 #${valid[0].drawIndex} 起（可在「星筹」页验证）</div>
      <div class="draw-wall">${cells}</div>
      <div class="center" style="margin-top:12px"><button class="btn primary" data-action="closeModal">收入囊中</button></div>`);
    UI.updateHUD(s);
    UI.renderTab(s);
  }

  /* ============================ 奇遇事件 ============================ */
  function doEvent(eventId) {
    const s = G.state;
    const res = ZT.Narrative.experience(s, eventId);
    if (!res) { UI.toast('该奇遇尚不可经历', 'lose'); return; }
    if (res.needChoice) {
      const ev = res.ev;
      const choices = ev.choices.map((c, i) =>
        `<button class="btn" style="display:block;width:100%;margin-top:8px;text-align:left" data-action="choose" data-k="${ev.id}" data-i="${i}">▸ ${c.text}</button>`
      ).join('');
      UI.modal(`<h2>🗺️ ${ev.name}</h2>
        <div class="estory" style="line-height:1.8">${ev.story}</div>
        ${res.lines.length ? '<div class="muted">基础奖励：' + res.lines.join('，') + '</div>' : ''}
        <div class="divider"></div>
        <div class="muted">此处需要你的抉择：</div>${choices}`);
    } else {
      UI.modal(`<h2>🗺️ ${res.ev.name}</h2>
        <div class="estory" style="line-height:1.8">${res.ev.story}</div>
        <div class="divider"></div>
        <div class="muted">奖励：${res.lines.join('，') || '—'}</div>
        <div class="center" style="margin-top:12px"><button class="btn primary" data-action="closeModal">铭记于心</button></div>`);
    }
    UI.updateHUD(s);
    checkAch();
  }

  function doChoose(eventId, idx) {
    const s = G.state;
    const res = ZT.Narrative.chooseEvent(s, eventId, idx);
    if (!res) return;
    UI.modal(`<h2>🗺️ ${res.ev.name}</h2>
      <div class="estory">${res.choice.log || ''}</div>
      <div class="divider"></div>
      <div class="muted">奖励：${res.lines.join('，') || '—'}</div>
      <div class="center" style="margin-top:12px"><button class="btn primary" data-action="closeModal">铭记于心</button></div>`);
    UI.updateHUD(s);
    UI.renderTab(s);
    checkAch();
  }

  /* ============================ 顿悟（灵石换修为） ============================ */
  function doMeditate() {
    const s = G.state;
    if (s.stageN >= ZT.STAGES.length - 1) { UI.toast('已达巅峰，无需顿悟', 'lose'); return; }
    const req = ZT.STAGES[s.stageN].req;
    const cost = Math.floor(req * 0.4);
    if (!ZT.Economy.spend(s, 'stone', cost)) { UI.toast('灵石不足（需 ' + UI.fmt(cost) + '）', 'lose'); return; }
    ZT.Cultivation.addExp(s, req * 0.3);
    UI.toast(`📿 顿悟！消耗灵石 ${UI.fmt(cost)}，修为 +${UI.fmt(req * 0.3)}`, 'win');
    UI.updateHUD(s); UI.renderTab(s);
  }

  /* ============================ 离线结算弹窗 ============================ */
  function showOfflineModal(o) {
    const h = Math.floor(o.seconds / 3600), m = Math.floor((o.seconds % 3600) / 60);
    UI.modal(`<h2>🌙 闭关归来</h2>
      <div class="muted">你闭关了约 ${h>0?h+' 小时 ':''}${m} 分钟（离线收益按 60% 结算，封顶 ${o.cappedHours} 小时）。</div>
      <div class="stat-grid" style="margin:12px 0">
        <div class="stat"><div class="k">修为</div><div class="v jade">+${UI.fmt(o.gainExp)}</div></div>
        <div class="stat"><div class="k">灵石 ${o.towerStoneNote}</div><div class="v gold">+${UI.fmt(o.gainStone)}</div></div>
        <div class="stat"><div class="k">爬塔推进</div><div class="v">+${o.floorsGained} 层</div></div>
      </div>
      <div class="center"><button class="btn primary" data-action="closeModal">收下，继续修行</button></div>`);
  }

  /* ============================ 事件委托 ============================ */
  function bindEvents() {
    // 顶部 Tab
    document.getElementById('tabs').addEventListener('click', (e) => {
      const t = e.target.closest('.tab');
      if (t) UI.setTab(t.dataset.tab, G.state);
    });

    // 全局 data-action 委托
    document.body.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const a = el.dataset.action, k = el.dataset.k, i = el.dataset.i;
      const s = G.state;
      switch (a) {
        case 'closeModal': UI.closeModal(); break;
        case 'break': doBreak({}); break;
        case 'breakPills': doBreak({ pills: s.pills }); break;
        case 'breakTalisman': doBreak({ talisman: true }); break;
        case 'meditate': doMeditate(); break;
        case 'buyPill':
          if (ZT.Economy.shop.buyPill(s)) { UI.toast('🔥 突破丹 +1', 'win'); UI.updateHUD(s); UI.renderTab(s); }
          else UI.toast('灵石不足', 'lose');
          break;
        case 'buyTalisman':
          if (ZT.Economy.shop.buyTalisman(s)) { UI.toast('🛡️ 护道符 +1', 'win'); UI.updateHUD(s); UI.renderTab(s); }
          else UI.toast('本源不足', 'lose');
          break;
        case 'toggleAuto':
          s.settings.autoBreak = !s.settings.autoBreak;
          UI.toast('自动突破：' + (s.settings.autoBreak ? '开启' : '关闭'), s.settings.autoBreak ? 'win' : '');
          UI.renderTab(s);
          break;
        case 'draw1': doDraw(k, 1); break;
        case 'draw10': doDraw(k, 10); break;
        case 'gachaPool': UI.gachaPool = k; UI.renderTab(s); break;
        case 'cardFilter': UI.cardFilter = k; UI.renderTab(s); break;
        case 'floorDown': ZT.Battle.setFloor(s, s.tower.floor - 1); UI.renderTab(s); break;
        case 'floorTop': ZT.Battle.setFloor(s, s.tower.maxFloor + 1); UI.renderTab(s); break;
        case 'event': doEvent(k); break;
        case 'choose': doChoose(k, parseInt(i, 10)); break;
        case 'verifyRng': doVerify(); break;
        case 'recharge': {
          const amt = ZT.Economy.recharge(s);
          UI.toast(`🔮 悟道打赏：本源 +${amt}（星筹 +0，充值不产生星筹）`, 'gold');
          UI.updateHUD(s); UI.renderTab(s);
          break;
        }
        case 'reset': doReset(); break;
      }
    });
  }

  function doVerify() {
    const k = parseInt(document.getElementById('verify-k').value, 10) || 0;
    const v = ZT.RNG.peek(G.state.rng.seed, k);
    document.getElementById('verify-out').textContent = `序号#${k} → ${v.toFixed(8)}`;
  }

  function doReset() {
    UI.modal(`<h2>♻️ 重开此世</h2>
      <div class="muted">将清空当前存档，从炼气一层重新开始（演示用）。此操作不可撤销。</div>
      <div class="btn-row" style="justify-content:center">
        <button class="btn ghost" data-action="closeModal">再想想</button>
        <button class="btn gold" data-action="confirmReset">确认重开</button>
      </div>`);
  }

  // 单独绑定 confirmReset（在 modal 内）
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-action="confirmReset"]')) {
      ZT.State.reset();
      G.state = ZT.State.create();
      ZT.State.save(G.state);
      UI.closeModal();
      UI.battleLog = [];
      UI.updateHUD(G.state);
      UI.setTab('cultivation', G.state);
      UI.toast('🌱 新的轮回开始了', 'gold');
    }
  });

  /* 启动 */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})(window.ZT);
