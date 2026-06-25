/**
 * ui.js —— 视图渲染层（DOM）
 * ------------------------------------------------------------------
 * 职责：只负责把 ZT.state 渲染成界面，并通过 [data-action] 把用户操作
 * 委托给 game.js 的动作处理器。UI 不直接修改游戏数值（单向数据流）。
 *
 * 渲染策略：
 *  - 顶栏每帧轻量更新；修炼页每帧整渲（无滚动/输入，开销极小）；
 *  - 战斗页结构只在切入时构建，数值与战斗日志增量更新（避免滚动跳动）；
 *  - 其余页面在切入、操作后、以及每 ~1.5s 整渲一次（反映解锁变化）。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  const UI = {
    currentTab: 'cultivation',
    battleLog: [],     // 战斗日志环形缓存
    gachaPool: 'lingji',
    cardFilter: 'all',
  };
  ZT.UI = UI;

  /* ----------------------------- 工具函数 ----------------------------- */

  /** 大数格式化：万/亿/兆 */
  function fmt(n) {
    n = Math.floor(n);
    if (n < 10000) return '' + n;
    if (n < 1e8) return (n / 1e4).toFixed(2).replace(/\.?0+$/, '') + '万';
    if (n < 1e12) return (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + '亿';
    return (n / 1e12).toFixed(2).replace(/\.?0+$/, '') + '兆';
  }
  function pct(x) { return (x * 100).toFixed(1) + '%'; }
  function stars(n) { return '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n)); }
  function esc(s) { return ('' + s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  UI.fmt = fmt;

  /* ----------------------------- Toast ----------------------------- */
  UI.toast = function (msg, type) {
    const root = document.getElementById('toasts');
    const div = document.createElement('div');
    div.className = 'toast ' + (type || '');
    div.innerHTML = msg;
    root.appendChild(div);
    setTimeout(() => div.remove(), 3000);
  };

  /* ----------------------------- Modal ----------------------------- */
  UI.modal = function (html) {
    const host = document.getElementById('modal-host');
    host.innerHTML = '<div class="modal"><span class="close" data-action="closeModal">×</span>' + html + '</div>';
    document.getElementById('modal-root').classList.add('show');
  };
  UI.closeModal = function () {
    document.getElementById('modal-root').classList.remove('show');
    document.getElementById('modal-host').innerHTML = '';
  };

  /* ----------------------------- 顶栏 ----------------------------- */
  UI.updateHUD = function (s) {
    const stage = ZT.STAGES[s.stageN];
    document.getElementById('hud-realm').textContent = stage.fullName;
    document.getElementById('hud-stone').textContent = fmt(s.stone);
    document.getElementById('hud-origin').textContent = fmt(s.origin);
    document.getElementById('hud-chip').textContent = fmt(s.starchip);

    // 奇遇红点：可经历的事件数
    let avail = 0;
    ZT.EVENTS.forEach((e) => { if (ZT.Narrative.statusOf(s, e) === 'available') avail++; });
    const badge = document.getElementById('badge-events');
    if (avail > 0) { badge.style.display = ''; badge.textContent = avail; }
    else badge.style.display = 'none';
  };

  /* ----------------------------- 标签切换 ----------------------------- */
  UI.setTab = function (tab, s) {
    UI.currentTab = tab;
    document.querySelectorAll('.tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tab === tab);
    });
    UI.renderTab(s);
  };

  UI.renderTab = function (s) {
    const view = document.getElementById('view');
    const map = {
      cultivation: renderCultivation,
      collection: renderCollection,
      gacha: renderGacha,
      battle: renderBattle,
      events: renderEvents,
      starchip: renderStarchip,
      season: renderSeason,
    };
    view.innerHTML = (map[UI.currentTab] || renderCultivation)(s);
    if (UI.currentTab === 'battle') renderBattleLogInto(); // 切入时铺上历史日志
  };

  /* ============================ 修炼页 ============================ */
  function renderCultivation(s) {
    const stage = ZT.STAGES[s.stageN];
    const buffs = ZT.Collection.totalBuffs(s);
    const isMax = s.stageN >= ZT.STAGES.length - 1;
    const prog = ZT.Cultivation.progressPct(s);
    const ready = ZT.Cultivation.canBreak(s);
    const rate = ZT.Cultivation.successRate(s);
    const cardBreak = buffs.break;
    const power = ZT.Battle.combatPower(s);
    const next = isMax ? null : ZT.STAGES[s.stageN]; // current stage breakthrough target name
    const nextName = isMax ? '已达巅峰' : (ZT.STAGES[s.stageN + 1] ? ZT.STAGES[s.stageN + 1].fullName : '飞升');

    const pillPrice = ZT.Economy.shop.pillPrice(s);

    return `
    <div class="grid cols-2">
      <div class="card">
        <h2>⚡ 修为进境 <span class="sub">放置自动积累</span></h2>
        <div class="row" style="justify-content:space-between;align-items:flex-end">
          <div>
            <div style="font-size:24px;font-weight:800;color:var(--jade)">${stage.fullName}</div>
            <div class="muted">第 ${s.stageN + 1} / ${ZT.STAGES.length} 重小境界</div>
          </div>
          <div class="center">
            <div class="muted">战力</div>
            <div style="font-size:22px;font-weight:800;color:var(--gold)">${fmt(power)}</div>
          </div>
        </div>
        <div class="divider"></div>
        <div class="bar" style="margin-bottom:6px"><i style="width:${prog}%"></i>
          <span class="bar-txt">${isMax ? 'MAX' : fmt(s.exp) + ' / ' + fmt(stage.req) + ' 修为'}</span>
        </div>
        <div class="row muted" style="justify-content:space-between">
          <span>修为速度：<b style="color:var(--jade)">${fmt(ZT.Cultivation.expPerSec(s))}/s</b>（含+${buffs.exp.toFixed(0)}%效率）</span>
          <span>下一境：${nextName}</span>
        </div>
        <div class="btn-row">
          <button class="btn sm ghost" data-action="meditate">📿 顿悟（灵石换修为）</button>
        </div>
      </div>

      <div class="card">
        <h2>🌩️ 境界突破 <span class="sub">失败必给道韵保底</span></h2>
        ${isMax ? `<div class="center" style="padding:30px 0">
            <div style="font-size:40px">🕊️</div>
            <div style="font-size:18px;color:var(--gold);font-weight:800;margin-top:8px">白日飞升 · 诸天散仙</div>
            <div class="muted" style="margin-top:6px">你已走完凡人修仙之路，静待下一赛季的新世界。</div>
          </div>` : `
        <div class="center">
          <div class="rate-big" style="color:${rate >= 0.8 ? 'var(--jade)' : rate >= 0.5 ? 'var(--gold)' : 'var(--red)'}">
            ${pct(rate)}<small> 成功率</small>
          </div>
        </div>
        <div class="stat-grid" style="margin:10px 0">
          <div class="stat"><div class="k">境界基础</div><div class="v">${pct(stage.baseSuccess)}</div></div>
          <div class="stat"><div class="k">道韵保底</div><div class="v jade">+${pct(s.daoyun)}</div></div>
          <div class="stat"><div class="k">机缘加成</div><div class="v jade">+${pct(cardBreak)}</div></div>
          <div class="stat"><div class="k">持有 突破丹 / 护道符</div><div class="v gold">${s.pills} / ${s.talisman}</div></div>
        </div>
        <div class="btn-row">
          <button class="btn primary" data-action="break" ${ready ? '' : 'disabled'}>${ready ? '⚡ 全力突破' : '修为不足'}</button>
          <button class="btn gold" data-action="breakPills" ${ready && s.pills > 0 ? '' : 'disabled'}>🔥 用 ${s.pills} 突破丹冲击</button>
          <button class="btn" data-action="breakTalisman" ${ready && s.talisman > 0 ? '' : 'disabled'}>🛡️ 护道符必成</button>
          <button class="btn ${s.settings.autoBreak ? 'primary' : 'ghost'}" data-action="toggleAuto">🤖 自动突破：${s.settings.autoBreak ? '开' : '关'}</button>
        </div>
        <div class="muted" style="margin-top:8px">道韵：每次失败 +${pct(ZT.CONFIG.cultivation.daoyunPerFail)} 永久成功率（成功后清零），失败越多越接近必成；失败仍返还修为与灵石，绝不空耗。</div>
        `}
      </div>
    </div>

    <div class="card" style="margin-top:14px">
      <h2>🛒 道具坊 <span class="sub">灵石 / 本源 兑换突破助力</span></h2>
      <div class="grid cols-2">
        <div class="row" style="justify-content:space-between">
          <div><b>突破丹</b><div class="muted">每颗使下次突破成功率 +10%（可叠加）</div></div>
          <button class="btn sm" data-action="buyPill">💎 ${fmt(pillPrice)} 购买</button>
        </div>
        <div class="row" style="justify-content:space-between">
          <div><b>护道符</b><div class="muted">本次突破 100% 必成，无视概率</div></div>
          <button class="btn sm gold" data-action="buyTalisman">🔮 ${ZT.Economy.shop.talismanPrice()} 购买</button>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:14px">
      <h2>📈 收集增益总览 <span class="sub">底线 2.4：收集必须可感知</span></h2>
      ${renderBuffList(buffs)}
    </div>`;
  }

  function renderBuffList(buffs) {
    const rows = [
      ['战力加成', buffs.power, '%', 60],
      ['突破概率', buffs.break * 100, '%', 40],
      ['修为效率', buffs.exp, '%', 80],
      ['灵石产出', buffs.stone, '%', 80],
      ['机缘点数', buffs.fortune, '', 20],
    ];
    return '<div class="buff-list">' + rows.map(([n, v, suffix, max]) => {
      const w = Math.min(100, (v / max) * 100);
      const val = suffix === '%' ? '+' + v.toFixed(1) + '%' : v.toFixed(0);
      return `<div class="buff-row"><span class="bn">${n}</span>
        <span class="bbar"><i style="width:${w}%"></i></span>
        <span class="bv">${val}</span></div>`;
    }).join('') + '</div>';
  }

  /* ============================ 机缘（图鉴）页 ============================ */
  function renderCollection(s) {
    const owned = Object.keys(s.cards).length;
    const total = ZT.CARDS.length;
    const buffs = ZT.Collection.totalBuffs(s);
    const cats = { all: '全部', character: '人物', treasure: '法宝', scene: '场景', beast: '妖兽' };

    const filterBtns = Object.keys(cats).map((k) =>
      `<button class="btn sm ${UI.cardFilter === k ? 'primary' : 'ghost'}" data-action="cardFilter" data-k="${k}">${cats[k]}</button>`
    ).join('');

    const list = ZT.CARDS
      .filter((c) => UI.cardFilter === 'all' || c.cat === UI.cardFilter)
      .sort((a, b) => ZT.RARITY[b.rarity].order - ZT.RARITY[a.rarity].order)
      .map((c) => renderGCard(s, c)).join('');

    return `
    <div class="card">
      <h2>📜 机缘图鉴 <span class="sub">收集进度 ${owned}/${total}（${pct(owned / total)}）</span></h2>
      ${renderBuffList(buffs)}
      <div class="bar gold" style="margin-top:12px"><i style="width:${(owned / total) * 100}%"></i>
        <span class="bar-txt">图鉴完成度 ${owned}/${total}</span></div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="row" style="margin-bottom:12px">${filterBtns}</div>
      <div class="card-grid">${list}</div>
    </div>`;
  }

  function renderGCard(s, c) {
    const copies = s.cards[c.id] || 0;
    const owned = copies > 0;
    const star = ZT.Collection.starOf(copies);
    const rar = ZT.RARITY[c.rarity];
    const buffParts = [];
    if (c.buffs.power) buffParts.push('战力+' + ZT.Collection.scaledBuff(c, copies || 1, 'power').toFixed(0) + '%');
    if (c.buffs.break) buffParts.push('突破+' + (ZT.Collection.scaledBuff(c, copies || 1, 'break') * 100).toFixed(0) + '%');
    if (c.buffs.exp) buffParts.push('修为+' + ZT.Collection.scaledBuff(c, copies || 1, 'exp').toFixed(0) + '%');
    if (c.buffs.stone) buffParts.push('灵石+' + ZT.Collection.scaledBuff(c, copies || 1, 'stone').toFixed(0) + '%');
    if (c.buffs.fortune) buffParts.push('机缘+' + ZT.Collection.scaledBuff(c, copies || 1, 'fortune').toFixed(0));

    return `<div class="gcard ${owned ? '' : 'locked'}">
      <div class="rar-bar" style="background:${rar.color}"></div>
      ${owned ? `<span class="copies">×${copies}</span>` : ''}
      <div class="gname">${owned ? esc(c.name) : '？？？'}</div>
      <div class="gcat">${({ character: '人物', treasure: '法宝', scene: '场景', beast: '妖兽' })[c.cat]}</div>
      <div class="stars">${owned ? stars(star) : ''}</div>
      <span class="rar-tag" style="background:${rar.color}22;color:${rar.color}">${rar.name}</span>
      ${owned ? `<div class="gbuff">${buffParts.join(' · ')}</div>
        <div class="gpassive">${esc(c.passive || '')}</div>` :
        `<div class="gpassive">尚未收集 · 通过盲盒或奇遇获得</div>`}
    </div>`;
  }

  /* ============================ 盲盒页 ============================ */
  function renderGacha(s) {
    const poolKey = UI.gachaPool;
    const pool = ZT.CONFIG.gacha[poolKey];
    const pity = s.gachaPity[poolKey];
    const curName = pool.currencyName;
    const curVal = pool.currency === 'stone' ? s.stone : s.origin;

    const rateRows = Object.keys(pool.rates).filter((r) => pool.rates[r] > 0).map((r) =>
      `<span class="pill" style="color:${ZT.RARITY[r].color}">${ZT.RARITY[r].name} ${pct(pool.rates[r])}</span>`
    ).join(' ');

    const poolTabs = Object.keys(ZT.CONFIG.gacha).map((k) =>
      `<button class="btn sm ${UI.gachaPool === k ? 'primary' : 'ghost'}" data-action="gachaPool" data-k="${k}">${ZT.CONFIG.gacha[k].name}</button>`
    ).join('');

    const history = s.gachaHistory.slice(0, 12).map((h) =>
      `<tr><td>#${h.drawIndex}</td><td style="color:${ZT.RARITY[h.rarity].color}">${ZT.RARITY[h.rarity].name}</td>
       <td>${esc(h.name)}</td><td>${h.isNew ? '<span style="color:var(--gold)">新</span>' : (h.dupStone ? '重复+' + h.dupStone + '石' : '★' + h.star)}</td></tr>`
    ).join('');

    return `
    <div class="card">
      <div class="row" style="margin-bottom:12px">${poolTabs}</div>
      <h2>🎴 ${pool.name} <span class="sub">${esc(pool.desc)}</span></h2>
      <div class="muted">单抽消耗：<b style="color:var(--gold)">${pool.cost} ${curName}</b>（你有 ${fmt(curVal)}）</div>
      <div style="margin:10px 0">${rateRows}</div>
      <div class="stat-grid">
        <div class="stat"><div class="k">软保底（${pool.pity.soft} 抽内必出${ZT.RARITY[pool.pity.softRarity].name}）</div>
          <div class="v jade">${pity.sinceSoft} / ${pool.pity.soft}</div></div>
        <div class="stat"><div class="k">硬保底（${pool.pity.hard} 抽必出${ZT.RARITY[pool.pity.hardRarity].name}）</div>
          <div class="v gold">${pity.sinceHard} / ${pool.pity.hard}</div></div>
      </div>
      <div class="btn-row">
        <button class="btn primary" data-action="draw1" data-k="${poolKey}">抽 1 次（${pool.cost} ${curName}）</button>
        <button class="btn gold" data-action="draw10" data-k="${poolKey}">抽 10 次（${pool.cost * 10} ${curName}）</button>
      </div>
      <div class="muted" style="margin-top:10px">重复机缘自动升星，满星后转化为灵石——任何一抽都不空回报（底线 2.3）。</div>
    </div>

    <div class="card" style="margin-top:14px">
      <h2>🔍 抽卡记录 <span class="sub">含 RNG 序号，可在「星筹」页验证</span></h2>
      <div class="muted" style="margin-bottom:8px">当前随机种子：<code class="k">${s.rng.seed}</code> ｜ 已抽取序列：${s.rng.draws}</div>
      <table class="ledger"><thead><tr><th>序号</th><th>稀有度</th><th>机缘</th><th>结果</th></tr></thead>
      <tbody>${history || '<tr><td colspan="4" class="muted">暂无记录</td></tr>'}</tbody></table>
    </div>`;
  }

  /* ============================ 试炼（爬塔）页 ============================ */
  function renderBattle(s) {
    const power = ZT.Battle.combatPower(s);
    const f = s.tower.floor;
    const req = ZT.Battle.floorReq(f);
    const boss = ZT.TOWER_BOSSES[(f - 1) % ZT.TOWER_BOSSES.length];
    const canWin = power >= req;
    const nextMile = (Math.floor(s.tower.maxFloor / 10) + 1) * 10;

    return `
    <div class="grid cols-2">
      <div class="card">
        <h2>⚔️ 血色禁地试炼 <span class="sub">放置自动爬塔</span></h2>
        <div class="stat-grid">
          <div class="stat"><div class="k">我的战力</div><div class="v gold" id="bt-power">${fmt(power)}</div></div>
          <div class="stat"><div class="k">当前层 · BOSS</div><div class="v" id="bt-floor">第${f}层 · ${boss}</div></div>
          <div class="stat"><div class="k">本层战力需求</div><div class="v ${canWin ? 'jade' : ''}" id="bt-req" style="${canWin ? '' : 'color:var(--red)'}">${fmt(req)}</div></div>
          <div class="stat"><div class="k">历史最高层</div><div class="v jade" id="bt-max">${s.tower.maxFloor}</div></div>
        </div>
        <div class="muted" id="bt-status" style="margin-top:10px">
          ${canWin ? '战力充足，正在自动挑战……' : '⚠️ 战力不足，去突破或抽卡变强后再来。挑战会卡在本层，不会损失。'}
        </div>
        <div class="muted" style="margin-top:6px">下一星筹里程碑：第 <b style="color:var(--jade)">${nextMile}</b> 层</div>
        <div class="btn-row">
          <button class="btn sm" data-action="floorDown">⬇️ 退一层刷石</button>
          <button class="btn sm" data-action="floorTop">⬆️ 冲击最高层</button>
        </div>
      </div>
      <div class="card">
        <h2>📜 战斗回放 <span class="sub">实时结算</span></h2>
        <div class="battle-log" id="battle-log"></div>
      </div>
    </div>`;
  }

  // 战斗日志：增量 push
  UI.pushBattleLog = function (html, cls) {
    UI.battleLog.push({ html, cls });
    if (UI.battleLog.length > 60) UI.battleLog.shift();
    if (UI.currentTab !== 'battle') return;
    const box = document.getElementById('battle-log');
    if (!box) return;
    const div = document.createElement('div');
    div.className = 'l ' + (cls || '');
    div.innerHTML = html;
    box.appendChild(div);
    while (box.children.length > 60) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  };
  function renderBattleLogInto() {
    const box = document.getElementById('battle-log');
    if (!box) return;
    box.innerHTML = UI.battleLog.map((x) => `<div class="l ${x.cls || ''}">${x.html}</div>`).join('');
    box.scrollTop = box.scrollHeight;
  }
  // 战斗页数值增量更新（每帧），不重建结构以保留日志滚动
  UI.updateBattleNumbers = function (s) {
    const power = ZT.Battle.combatPower(s);
    const f = s.tower.floor;
    const req = ZT.Battle.floorReq(f);
    const boss = ZT.TOWER_BOSSES[(f - 1) % ZT.TOWER_BOSSES.length];
    const canWin = power >= req;
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('bt-power', fmt(power));
    set('bt-floor', '第' + f + '层 · ' + boss);
    const reqEl = document.getElementById('bt-req');
    if (reqEl) { reqEl.textContent = fmt(req); reqEl.style.color = canWin ? '' : 'var(--red)'; reqEl.className = 'v ' + (canWin ? 'jade' : ''); }
    set('bt-max', s.tower.maxFloor);
    const st = document.getElementById('bt-status');
    if (st) st.innerHTML = canWin ? '战力充足，正在自动挑战……' : '⚠️ 战力不足，去突破或抽卡变强后再来。挑战会卡在本层，不会损失。';
  };

  /* ============================ 奇遇（事件）页 ============================ */
  function renderEvents(s) {
    const fortune = ZT.Collection.fortunePoints(s);
    let lastChapter = '';
    const items = ZT.EVENTS.map((ev) => {
      const st = ZT.Narrative.statusOf(s, ev);
      const tag = st === 'available' ? '<span class="tag av">可经历</span>'
        : st === 'done' ? '<span class="tag dn">已完成</span>'
          : '<span class="tag lk">未解锁</span>';
      const chapterHdr = ev.chapter !== lastChapter
        ? `<div class="echap" style="margin:14px 0 4px;font-size:13px;color:var(--gold)">${esc(ev.chapter)}</div>` : '';
      lastChapter = ev.chapter;
      const showStory = st !== 'locked';
      return chapterHdr + `<div class="event-item ${st}">
        <div class="etitle">${esc(ev.name)} ${tag}</div>
        ${showStory ? `<div class="estory">${esc(ev.story)}</div>` : '<div class="estory muted">「机缘未至，故事尚未展开……」</div>'}
        <div class="econd">${st === 'locked' ? '解锁条件：' + esc(ev.condText || describeUnlock(ev)) : (ev.choices && st === 'available' ? '含抉择' : '')}</div>
        ${st === 'available' ? `<div class="btn-row"><button class="btn sm primary" data-action="event" data-k="${ev.id}">经历这段奇遇</button></div>` : ''}
      </div>`;
    }).join('');

    return `
    <div class="card">
      <h2>🗺️ 凡人修仙路 · 奇遇 <span class="sub">网状解锁 · 境界/机缘/试炼共同推进</span></h2>
      <div class="muted">机缘点：<b style="color:var(--jade)">${fortune}</b>（来自收集，可解锁特定奇遇）。奇遇只给故事与奖励，绝不阻断你的突破。</div>
    </div>
    <div style="margin-top:14px">${items}</div>`;
  }
  function describeUnlock(ev) {
    const u = ev.unlock || {}; const parts = [];
    if (u.tier != null) parts.push(ZT.REALMS[u.tier].name + '+');
    if (u.condCheck && u.condCheck.stageN != null) parts.push(ZT.STAGES[u.condCheck.stageN].fullName + '+');
    if (u.floor != null) parts.push('爬塔' + u.floor + '层');
    if (u.fortune != null) parts.push('机缘点' + u.fortune);
    if (u.cards) parts.push('持有：' + u.cards.map((c) => ZT.CARD_INDEX[c].name).join('、'));
    if (u.events) parts.push('需先完成前置奇遇');
    return parts.join(' ｜ ') || '随时可经历';
  }

  /* ============================ 星筹（透明）页 ============================ */
  function renderStarchip(s) {
    const rules = ZT.STARCHIP_RULES.map((r) =>
      `<tr><td>${esc(r.src)}</td><td><code class="k">${esc(r.formula)}</code></td><td class="muted">${esc(r.note)}</td></tr>`
    ).join('');
    const ledger = s.starchipLedger.slice(0, 30).map((l) =>
      `<tr><td>${new Date(l.t).toLocaleTimeString('zh-CN')}</td><td>${esc(l.source)}</td>
       <td class="muted">${esc(l.formula)}</td><td class="amt">+${l.amount}</td></tr>`
    ).join('');

    const gachaTables = Object.keys(ZT.CONFIG.gacha).map((k) => {
      const p = ZT.CONFIG.gacha[k];
      const rows = Object.keys(p.rates).map((r) =>
        `<tr><td style="color:${ZT.RARITY[r].color}">${ZT.RARITY[r].name}</td><td>${pct(p.rates[r])}</td></tr>`).join('');
      return `<div class="card" style="margin-top:12px"><h2 style="font-size:13px">${p.name} · 公开掉率</h2>
        <table class="ledger">${rows}</table>
        <div class="muted" style="margin-top:6px">软保底 ${p.pity.soft} 抽 / 硬保底 ${p.pity.hard} 抽</div></div>`;
    }).join('');

    return `
    <div class="card">
      <h2>⭐ 星筹 · 表现的勋章 <span class="sub">底线 2.5：无法充值，全程透明</span></h2>
      <div class="center" style="padding:8px 0">
        <div style="font-size:40px;font-weight:800;color:var(--jade)">${fmt(s.starchip)}</div>
        <div class="muted">星筹只能通过游戏内表现获取。已累计充值本源 ${fmt(s.stats.recharge)}，由此获得星筹：<b style="color:var(--red)">0</b>。</div>
      </div>
    </div>

    <div class="card" style="margin-top:14px">
      <h2>📐 星筹获取规则（公式公开）</h2>
      <table class="ledger"><thead><tr><th>来源</th><th>公式</th><th>说明</th></tr></thead><tbody>${rules}</tbody></table>
    </div>

    <div class="card" style="margin-top:14px">
      <h2>🧾 我的星筹账本 <span class="sub">每一颗星筹都有来路</span></h2>
      <table class="ledger"><thead><tr><th>时间</th><th>来源</th><th>公式</th><th>数量</th></tr></thead>
      <tbody>${ledger || '<tr><td colspan="4" class="muted">暂无记录，去突破/爬塔/完成奇遇赚取吧</td></tr>'}</tbody></table>
    </div>

    <div class="card" style="margin-top:14px">
      <h2>🔬 抽卡可验证性 <span class="sub">用种子复现任意一抽</span></h2>
      <div class="muted">随机种子：<code class="k">${s.rng.seed}</code>。输入抽取序号，复现该次 RNG 浮点值（与抽卡记录一致即证明无暗箱）。</div>
      <div class="row" style="margin-top:10px">
        <input id="verify-k" type="number" min="0" value="0" style="width:120px;padding:8px;border-radius:8px;border:1px solid var(--border);background:var(--panel-2);color:var(--ink)" />
        <button class="btn sm" data-action="verifyRng">复现该序号</button>
        <span id="verify-out" class="pill"></span>
      </div>
    </div>

    <h2 style="color:var(--gold);margin:18px 0 0;font-size:15px">💠 经济数据公开</h2>
    ${gachaTables}`;
  }

  /* ============================ 赛季页 ============================ */
  function renderSeason(s) {
    const owned = Object.keys(s.cards).length, total = ZT.CARDS.length;
    const stageP = ((s.stageN) / (ZT.STAGES.length - 1)) * 100;
    const achDone = Object.keys(s.achievements).length, achTotal = ZT.ACHIEVEMENTS.length;

    const achList = ZT.ACHIEVEMENTS.map((a) => {
      const done = !!s.achievements[a.id];
      return `<div class="event-item ${done ? 'done' : ''}" style="margin-bottom:8px">
        <div class="row" style="justify-content:space-between">
          <div><b>${done ? '✅ ' : '🔒 '}${esc(a.name)}</b> <span class="pill">称号：${esc(a.title)}</span>
            <div class="muted">${esc(a.desc)}</div></div>
          <div class="center"><div class="muted">奖励</div><div style="color:var(--jade);font-weight:700">⭐${a.starchip}</div></div>
        </div></div>`;
    }).join('');

    const titles = s.titles.length ? s.titles.map((t) => `<span class="pill" style="color:var(--gold)">${esc(t)}</span>`).join(' ') : '<span class="muted">尚无称号</span>';

    return `
    <div class="card">
      <h2>🌌 首赛季 · 凡人修仙传 <span class="sub">境界 / 收集 / 试炼 / 成就 四维进度</span></h2>
      <div class="stat-grid" style="margin-bottom:12px">
        <div class="stat"><div class="k">修炼进度</div><div class="v jade">${stageP.toFixed(0)}%</div></div>
        <div class="stat"><div class="k">图鉴收集</div><div class="v gold">${owned}/${total}</div></div>
        <div class="stat"><div class="k">爬塔最高</div><div class="v">第 ${s.tower.maxFloor} 层</div></div>
        <div class="stat"><div class="k">成就达成</div><div class="v jade">${achDone}/${achTotal}</div></div>
      </div>
      <div class="muted">我的称号：${titles}</div>
      <div class="divider"></div>
      <div class="muted" style="line-height:1.8">
        <b style="color:var(--gold)">赛季机制说明</b><br/>
        · 每赛季围绕一个 IP 展开，本赛季为《凡人修仙传》。<br/>
        · <b>本源</b> 与 <b>星筹</b> 为跨赛季通用资产，赛季结束后保留。<br/>
        · 本赛季收集的机缘卡，在赛季结算后会沉淀为「传承印记」（演示版以图鉴形式永久保留）。<br/>
        · 修炼境界为赛季内进度，新赛季于新 IP 世界从头开启，但起步将获得本源/星筹加成。
      </div>
    </div>

    <div class="card" style="margin-top:14px">
      <h2>🏆 成就与称号</h2>
      ${achList}
    </div>

    <div class="card" style="margin-top:14px">
      <h2>⚙️ 道途杂务</h2>
      <div class="muted" style="margin-bottom:10px">本源用于仙缘盲盒与护道符。演示版以「悟道打赏」模拟充值——<b style="color:var(--red)">注意：充值只给本源，绝不产生星筹</b>。</div>
      <div class="btn-row">
        <button class="btn gold" data-action="recharge">🔮 悟道打赏（+${ZT.CONFIG.economy.rechargePack} 本源）</button>
        <button class="btn ghost" data-action="reset">♻️ 重开此世（清档）</button>
      </div>
    </div>`;
  }

})(window.ZT);
