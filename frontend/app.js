/* ============================================================
   西游界·游戏平台 前端逻辑
   纯原生 JavaScript，不依赖任何框架，保证简单可控。
   结构：
     1. 工具函数（请求封装、消息提示）
     2. 登录 / 换人
     3. 顶栏与各页面的渲染
     4. 玩家动作（结算 / 加点 / 盲盒 / 事件 / 赛季）
   ============================================================ */

// ---------- 全局状态 ----------
let playerName = localStorage.getItem("playerName") || "";  // 记住上次登录的名字
let realmInfo = null;      // 界域静态信息（秘境、境界表、盲盒价格等）
let collectionFilter = "全部";  // 图鉴当前筛选的类别

const $ = (sel) => document.querySelector(sel);

// ---------- 1. 工具函数 ----------

/** 发 GET 请求并解析 JSON；出错时弹提示并抛出异常 */
async function apiGet(path) {
  const res = await fetch(path);
  const data = await res.json();
  if (!res.ok) { toast(data.error || "请求失败", true); throw new Error(data.error); }
  return data;
}

/** 发 POST 请求并解析 JSON；出错时弹提示并抛出异常 */
async function apiPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) { toast(data.error || "请求失败", true); throw new Error(data.error); }
  return data;
}

/** 底部消息提示条，3 秒后自动消失 */
let toastTimer = null;
function toast(msg, isError = false) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
}

// ---------- 2. 登录 / 换人 ----------

async function enterGame(name) {
  playerName = name;
  localStorage.setItem("playerName", name);
  $("#login-layer").classList.add("hidden");
  $("#game-layer").classList.remove("hidden");
  if (!realmInfo) realmInfo = await apiGet("/api/realm-info");
  await refreshAll();
}

$("#login-btn").addEventListener("click", () => {
  const name = $("#login-name").value.trim();
  if (!name) { toast("请先输入名字", true); return; }
  enterGame(name);
});
$("#login-name").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("#login-btn").click();
});

$("#logout-btn").addEventListener("click", () => {
  localStorage.removeItem("playerName");
  location.reload();
});

// ---------- 3. 页面切换 ----------

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
    $("#page-" + btn.dataset.tab).classList.remove("hidden");
    refreshAll();  // 每次切页都刷新，保证数据最新
  });
});

// ---------- 4. 渲染 ----------

/** 刷新顶栏 + 当前可见页面 */
async function refreshAll() {
  const view = await apiGet("/api/player/" + encodeURIComponent(playerName));
  renderTopbar(view);
  if (!$("#page-realm").classList.contains("hidden")) renderRealmPage();
  if (!$("#page-growth").classList.contains("hidden")) renderGrowthPage(view);
  if (!$("#page-collection").classList.contains("hidden")) renderCollectionPage();
  if (!$("#page-events").classList.contains("hidden")) renderEventsPage();
  if (!$("#page-season").classList.contains("hidden")) renderSeasonPage(view);
}

function renderTopbar(view) {
  $("#tb-name").textContent = view.name;
  $("#tb-realm").textContent = view.realm;
  $("#tb-origin").textContent = view.origin;
  $("#tb-stardust").textContent = view.stardust;
  $("#tb-score").textContent = view.season_score;
}

/** 界域页：赛季信息 + 秘境卡片 */
function renderRealmPage() {
  $("#realm-title").textContent = realmInfo.realm.name + "（第 " + realmInfo.season + " 赛季）";
  $("#realm-desc").textContent = realmInfo.realm.desc;
  const list = $("#dungeon-list");
  list.innerHTML = "";
  realmInfo.dungeons.forEach((d) => {
    const card = document.createElement("div");
    card.className = "card dungeon-card";
    card.innerHTML = `
      <h4>${d.name}</h4>
      <p class="desc">${d.desc}</p>
      <div class="stats">
        平台：${d.platform} ｜ <a href="${d.link}" target="_blank">前往秘境链接 ↗</a><br>
        点赞 ${d.demo_interactions.likes} · 评论 ${d.demo_interactions.comments} · 分享 ${d.demo_interactions.shares}<br>
        <span class="bonus">互动加成 ×${d.bonus}</span>
      </div>
      <button class="btn primary settle-btn" data-id="${d.id}">结算秘境</button>
      <div class="cd"></div>`;
    list.appendChild(card);
  });
  list.querySelectorAll(".settle-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const r = await apiPost("/api/settle", { name: playerName, dungeon_id: btn.dataset.id });
        toast(`结算「${r.dungeon}」成功，获得本源 ${r.gained_origin}（互动×${r.interaction_bonus} 境界×${r.realm_bonus}）`);
        refreshAll();
      } catch (e) { /* 错误提示已由 apiPost 弹出 */ }
    });
  });
}

/** 成长页：角色卡 + 加点 + 境界阶梯 */
function renderGrowthPage(view) {
  $("#char-name").textContent = view.character.name;
  $("#char-goal").textContent = view.character.goal;
  $("#char-weak").textContent = view.character.weakness;
  $("#char-monologue").textContent = "「" + view.character.monologue + "」";
  $("#realm-display").textContent = view.realm;
  const pct = Math.min(100, view.realm_raw.progress);
  $("#realm-progress").style.width = pct + "%";

  // 境界阶梯：已过的绿色、当前金色、未到的灰色
  const ladder = $("#realm-ladder");
  ladder.innerHTML = "";
  realmInfo.major_realms.forEach((r, i) => {
    const span = document.createElement("span");
    span.className = "realm-step" +
      (i < view.realm_raw.major ? " passed" : i === view.realm_raw.major ? " current" : "");
    span.textContent = r;
    ladder.appendChild(span);
  });
}

$("#allocate-btn").addEventListener("click", () => doAllocate(parseInt($("#allocate-amount").value, 10)));
$("#allocate-all-btn").addEventListener("click", async () => {
  const view = await apiGet("/api/player/" + encodeURIComponent(playerName));
  if (view.origin <= 0) { toast("当前没有本源可投入", true); return; }
  doAllocate(view.origin);
});

async function doAllocate(amount) {
  if (!amount || amount <= 0) { toast("请输入正确的加点数量", true); return; }
  try {
    const r = await apiPost("/api/allocate", { name: playerName, amount });
    let msg = `加点成功，当前境界：${r.realm}`;
    if (r.breakthroughs.length > 0) msg = `突破！${r.breakthroughs.join(" → ")}`;
    toast(msg);
    if (r.monologue) setTimeout(() => toast("悟空：「" + r.monologue + "」"), 3100);
    refreshAll();
  } catch (e) {}
}

/** 收集页：盲盒按钮 + 概率说明 + 图鉴 */
async function renderCollectionPage() {
  $("#gacha-1").textContent = `单抽（${realmInfo.gacha_cost} 本源）`;
  $("#gacha-10").textContent = `十连（${realmInfo.gacha_cost_ten} 本源）`;
  $("#gacha-rates-text").textContent = "概率公示：" +
    Object.entries(realmInfo.gacha_rates).map(([r, p]) => `${r} ${(p * 100).toFixed(0)}%`).join(" ｜ ") +
    "。重复收集物按稀有度返还本源。";

  const data = await apiGet("/api/collection/" + encodeURIComponent(playerName));
  const owned = data.items.filter((i) => i.owned > 0).length;
  $("#collection-progress").textContent = `已收集 ${owned}/${data.items.length}`;

  // 类别筛选按钮
  const types = ["全部", "角色类", "道具类", "场景类", "事件类"];
  const tabsEl = $("#collection-tabs");
  tabsEl.innerHTML = "";
  types.forEach((t) => {
    const b = document.createElement("button");
    b.className = "sub-tab" + (t === collectionFilter ? " active" : "");
    b.textContent = t;
    b.addEventListener("click", () => { collectionFilter = t; renderCollectionPage(); });
    tabsEl.appendChild(b);
  });

  const grid = $("#collection-grid");
  grid.innerHTML = "";
  data.items
    .filter((i) => collectionFilter === "全部" || i.type === collectionFilter)
    .forEach((i) => {
      const card = document.createElement("div");
      card.className = "card collect-card" + (i.owned > 0 ? "" : " not-owned");
      card.innerHTML = `
        <span class="type-tag">${i.type}</span>
        <h4 class="rarity-${i.rarity}">${i.name} <small>[${i.rarity}]</small></h4>
        <p class="desc">${i.desc}</p>
        <span class="count">${i.owned > 0 ? "拥有 ×" + i.owned : "未收集"}</span>`;
      grid.appendChild(card);
    });
}

async function doGacha(times) {
  try {
    const r = await apiPost("/api/gacha", { name: playerName, times });
    const box = $("#gacha-result");
    box.innerHTML = "";
    r.results.forEach((item, idx) => {
      const el = document.createElement("span");
      el.className = `gacha-item rarity-${item.rarity}`;
      el.style.animationDelay = idx * 0.08 + "s";
      el.innerHTML = `${item.name}` +
        (item.is_new ? `<span class="new-mark">新!</span>` : `<span class="refund-mark">重复 +${item.refund}本源</span>`);
      box.appendChild(el);
    });
    const newCount = r.results.filter((x) => x.is_new).length;
    toast(`开盒完成：${r.results.length} 件，其中 ${newCount} 件新收集物`);
    refreshAll();
  } catch (e) {}
}
$("#gacha-1").addEventListener("click", () => doGacha(1));
$("#gacha-10").addEventListener("click", () => doGacha(10));

/** 事件页：网状事件卡片，逐条显示每个条件是否满足 */
async function renderEventsPage() {
  const data = await apiGet("/api/events/" + encodeURIComponent(playerName));
  const list = $("#event-list");
  list.innerHTML = "";
  data.events.forEach((ev) => {
    const card = document.createElement("div");
    card.className = "event-card " + ev.status;
    const statusText = { done: "已完成", available: "可完成", locked: "未解锁" }[ev.status];
    const reqs = [];
    ev.checks.events.forEach((c) => reqs.push(`<span class="req ${c.ok ? "ok" : "no"}">前置事件·${c.name}</span>`));
    ev.checks.collectibles.forEach((c) => reqs.push(`<span class="req ${c.ok ? "ok" : "no"}">收集物·${c.name}</span>`));
    reqs.push(`<span class="req ${ev.checks.realm.ok ? "ok" : "no"}">境界·${ev.checks.realm.need}</span>`);
    card.innerHTML = `
      <div class="event-head">
        <h4>${ev.name}</h4>
        <span class="status-tag status-${ev.status}">${statusText}</span>
      </div>
      <p class="desc muted">${ev.desc}</p>
      <p class="lore">${ev.lore}</p>
      <div class="req-list">${reqs.join("")}</div>
      ${ev.status === "available" ? `<button class="btn primary complete-btn" data-id="${ev.id}">完成事件（+100 积分）</button>` : ""}`;
    list.appendChild(card);
  });
  list.querySelectorAll(".complete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const r = await apiPost("/api/event/complete", { name: playerName, event_id: btn.dataset.id });
        toast(`事件「${r.event}」完成！赛季积分 +${r.score_gained}`);
        refreshAll();
      } catch (e) {}
    });
  });
}

/** 赛季页：排行榜 + 终章结算 + 大池子 */
async function renderSeasonPage(view) {
  const lb = await apiGet("/api/leaderboard");
  $("#season-num").textContent = lb.season;
  const tbody = $("#leaderboard-table tbody");
  tbody.innerHTML = "";
  lb.rows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${row.rank}</td><td>${row.name}</td><td>${row.season_score}</td>
      <td>${row.realm}</td><td>${row.collectibles}</td><td>${row.events}</td>`;
    tbody.appendChild(tr);
  });

  $("#finale-btn").disabled = view.finale_done;
  $("#finale-btn").textContent = view.finale_done ? "本赛季已结算" : "终章结算";

  const pool = await apiGet("/api/pool");
  $("#pool-formula").textContent = pool.formula +
    `。当期平台利润 ${pool.platform_profit} 元 × 分配比例 ${pool.share_ratio * 100}% = 分红池 ${pool.share_pool} 元。`;
  const ptbody = $("#pool-table tbody");
  ptbody.innerHTML = "";
  if (pool.rows.length === 0) {
    ptbody.innerHTML = `<tr><td colspan="4" class="muted">大池子还没有任何提交记录</td></tr>`;
  } else {
    pool.rows.forEach((row) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${row.name}</td><td>${row.stardust}</td>
        <td>${(row.ratio * 100).toFixed(2)}%</td><td>${row.dividend}</td>`;
      ptbody.appendChild(tr);
    });
  }
}

$("#finale-btn").addEventListener("click", async () => {
  try {
    const r = await apiPost("/api/season/finale", { name: playerName });
    $("#finale-result").innerHTML =
      `星筹盲盒开启！赛季积分 ${r.season_score} → 基数 ${r.base_stardust} × 幸运倍率 ${r.luck} = <b>星筹 +${r.stardust_gained}</b>`;
    toast(`终章结算完成，获得星筹 ${r.stardust_gained}！`);
    refreshAll();
  } catch (e) {}
});

$("#submit-btn").addEventListener("click", async () => {
  const amount = parseInt($("#submit-amount").value, 10);
  if (!amount || amount <= 0) { toast("请输入正确的星筹数量", true); return; }
  try {
    const r = await apiPost("/api/pool/submit", { name: playerName, amount });
    toast(`提交成功！你已累计提交 ${r.submitted} 星筹，大池子总量 ${r.pool_total}`);
    refreshAll();
  } catch (e) {}
});

$("#new-season-btn").addEventListener("click", async () => {
  if (!confirm("确定开启新赛季？所有玩家的境界、收集、事件、积分都会重置（本源全额继承）。")) return;
  try {
    const r = await apiPost("/api/season/new", {});
    toast(`第 ${r.season} 赛季开启！${r.players_reset} 名玩家数据已重置，本源已继承。`);
    realmInfo = await apiGet("/api/realm-info");
    refreshAll();
  } catch (e) {}
});

// ---------- 启动 ----------
// 如果之前登录过，自动进入游戏
if (playerName) {
  $("#login-name").value = playerName;
  enterGame(playerName);
}
