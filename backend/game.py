"""
游戏核心逻辑模块
================
实现文档定义的两层核心循环：

  表层循环（养成驱动）：
    界域结算 → 产出本源 → 本源双投（加点成长 / 开盲盒收集）
      → 推进事件 → 解锁新玩法 → 更强 → 更多本源产出

  深层循环（赛季竞争）：
    赛季内累积 → 事件推进 → 排行榜竞争
      → 赛季终章结算（星筹盲盒） → 星筹提交大池子 → 新赛季（本源继承）

设计说明（SOLID）：
  - 本模块只做"规则计算"，不碰磁盘（存档由 store.py 负责）、不碰网络（接口由 app.py 负责）。
  - 每个函数对应一个玩家动作，输入是状态字典，输出是结果字典，方便单元测试。
所有会改变玩家状态的函数都会写日志，方便追踪问题发生在哪一步。
"""

import logging
import random
import time

from backend import config
from backend import season_data

logger = logging.getLogger("game")

# 把收集物列表转成 {id: 收集物} 的字典，加快查找
COLLECTIBLE_MAP = {c["id"]: c for c in season_data.COLLECTIBLES}
EVENT_MAP = {e["id"]: e for e in season_data.EVENTS}
DUNGEON_MAP = {d["id"]: d for d in season_data.DUNGEONS}


class GameError(Exception):
    """玩家操作不合法时抛出的业务异常（如本源不够、冷却中），带给玩家看的中文提示。"""


# ============================================================
# 玩家
# ============================================================

def new_player(name: str) -> dict:
    """创建一个全新的玩家存档。"""
    return {
        "name": name,
        "origin": 0,                # 本源（通用货币，跨赛季继承）
        "stardust": 0,              # 星筹（最高级货币，只能靠游戏表现获取）
        "realm": {"major": 0, "minor": 0, "progress": 0},  # 境界：大境界/小境界/进度
        "collection": {},           # 收集物 {收集物id: 拥有数量}
        "completed_events": [],     # 已完成事件 id 列表
        "season_score": 0,          # 本赛季积分（决定排行榜名次和终章星筹）
        "last_settle": {},          # 每个秘境上次结算时间 {秘境id: 时间戳}
        "finale_done": False,       # 本赛季是否已做过终章结算
        "history": [],              # 往期赛季小结列表
    }


def get_player(state: dict, name: str) -> dict:
    """按名字取玩家，不存在就自动注册（对初次使用的玩家最友好）。"""
    if not name or not name.strip():
        raise GameError("玩家名字不能为空")
    name = name.strip()
    if name not in state["players"]:
        state["players"][name] = new_player(name)
        logger.info("新玩家注册：%s", name)
    return state["players"][name]


# ============================================================
# 界域结算（本源产出唯一核心渠道）
# ============================================================

def interaction_bonus(interactions: dict) -> float:
    """
    把秘境链接的互动数据换算成产出加成倍率（1.0 ~ 2.0）。
    点赞、评论、分享分别按 0.5 / 0.3 / 0.2 的权重封顶累加——
    这就是文档要求的"链接互动数据与秘境游戏属性的相关关系"。
    """
    likes = min(interactions.get("likes", 0) / 10000, 1.0) * 0.5
    comments = min(interactions.get("comments", 0) / 1000, 1.0) * 0.3
    shares = min(interactions.get("shares", 0) / 500, 1.0) * 0.2
    return 1.0 + likes + comments + shares


def settle_dungeon(state: dict, name: str, dungeon_id: str, now: float = None) -> dict:
    """
    结算一个秘境：产出本源（表层循环的起点）。
    产出 = 基础产出 × 互动加成 × (1 + 大境界×0.2)  —— 越强产出越多，形成正反馈。
    有冷却时间，防止无限刷。
    """
    now = now if now is not None else time.time()
    player = get_player(state, name)
    dungeon = DUNGEON_MAP.get(dungeon_id)
    if dungeon is None:
        raise GameError(f"秘境不存在：{dungeon_id}")

    # 冷却检查
    last = player["last_settle"].get(dungeon_id, 0)
    remain = config.SETTLE_COOLDOWN_SECONDS - (now - last)
    if remain > 0:
        raise GameError(f"秘境「{dungeon['name']}」冷却中，还需等待 {int(remain) + 1} 秒")

    bonus = interaction_bonus(dungeon["demo_interactions"])
    realm_bonus = 1 + player["realm"]["major"] * 0.2
    gained = int(config.SETTLE_BASE_ORIGIN * bonus * realm_bonus)

    player["origin"] += gained
    player["last_settle"][dungeon_id] = now
    logger.info("玩家 %s 结算秘境 %s，获得本源 %d（互动加成 %.2f，境界加成 %.2f）",
                name, dungeon["name"], gained, bonus, realm_bonus)
    return {
        "dungeon": dungeon["name"],
        "gained_origin": gained,
        "interaction_bonus": round(bonus, 2),
        "realm_bonus": round(realm_bonus, 2),
        "origin": player["origin"],
    }


# ============================================================
# 成长线（本源加点 → 境界提升）
# ============================================================

def realm_text(realm: dict) -> str:
    """把境界数据变成人话，例如「金丹·中期（进度 45/100）」。"""
    major = season_data.MAJOR_REALMS[realm["major"]]
    minor = season_data.MINOR_REALMS[realm["minor"]]
    return f"{major}·{minor}（进度 {realm['progress']}/{config.PROGRESS_PER_MINOR}）"


def allocate_origin(state: dict, name: str, amount: int) -> dict:
    """
    本源加点：消耗本源增加小境界进度，进度满了自动突破小境界，
    小境界圆满后突破大境界，并触发角色内心独白（目标+弱点的呈现方式）。
    每突破一个小境界奖励赛季积分。
    """
    player = get_player(state, name)
    if not isinstance(amount, int) or amount <= 0:
        raise GameError("加点数量必须是正整数")
    if player["origin"] < amount:
        raise GameError(f"本源不足：需要 {amount}，当前只有 {player['origin']}")

    realm = player["realm"]
    max_major = len(season_data.MAJOR_REALMS) - 1
    if realm["major"] >= max_major and realm["minor"] >= len(season_data.MINOR_REALMS) - 1 \
            and realm["progress"] >= config.PROGRESS_PER_MINOR - 1:
        raise GameError("已达最高境界「大罗金仙·圆满」，无需再加点")

    player["origin"] -= amount
    realm["progress"] += amount * config.ORIGIN_PER_PROGRESS

    breakthroughs = []   # 记录这次加点触发的所有突破
    monologue = None     # 突破大境界时触发的角色独白
    # 循环处理连续突破（一次加很多点可能连跳几个小境界）
    while realm["progress"] >= config.PROGRESS_PER_MINOR:
        # 已在最高境界圆满时，进度封顶不再溢出
        if realm["major"] >= max_major and realm["minor"] >= len(season_data.MINOR_REALMS) - 1:
            realm["progress"] = config.PROGRESS_PER_MINOR - 1
            break
        realm["progress"] -= config.PROGRESS_PER_MINOR
        realm["minor"] += 1
        player["season_score"] += config.SCORE_PER_MINOR_BREAK
        if realm["minor"] >= len(season_data.MINOR_REALMS):
            realm["minor"] = 0
            realm["major"] += 1
            monologue = season_data.CHARACTER["monologues"][realm["major"]]
        breakthroughs.append(realm_text(realm))

    logger.info("玩家 %s 加点 %d 本源，当前境界 %s，突破 %d 次",
                name, amount, realm_text(realm), len(breakthroughs))
    return {
        "spent": amount,
        "realm": realm_text(realm),
        "breakthroughs": breakthroughs,
        "monologue": monologue,
        "origin": player["origin"],
        "season_score": player["season_score"],
    }


# ============================================================
# 收集线（开盲盒）
# ============================================================

def _roll_rarity(rng: random.Random) -> str:
    """按配置概率随机一个稀有度。"""
    r = rng.random()
    cumulative = 0.0
    for rarity, rate in config.GACHA_RATES.items():
        cumulative += rate
        if r < cumulative:
            return rarity
    return "普通"  # 浮点误差兜底


def open_gacha(state: dict, name: str, times: int = 1, rng: random.Random = None) -> dict:
    """
    开盲盒（收集物唯一产出渠道）：
      - 单抽消耗 GACHA_COST，十连有优惠；
      - 先随机稀有度，再从该稀有度池子里随机一个收集物；
      - 抽到重复的按稀有度返还本源（保底机制，重复不白抽）；
      - 新收集物奖励赛季积分。
    rng 参数用于测试时固定随机数。
    """
    player = get_player(state, name)
    rng = rng or random.Random()
    if times not in (1, 10):
        raise GameError("一次只能单抽或十连")
    cost = config.GACHA_COST if times == 1 else config.GACHA_COST_TEN
    if player["origin"] < cost:
        raise GameError(f"本源不足：开{times}次盲盒需要 {cost}，当前只有 {player['origin']}")

    player["origin"] -= cost
    # 按稀有度给收集物分组
    by_rarity = {}
    for c in season_data.COLLECTIBLES:
        by_rarity.setdefault(c["rarity"], []).append(c)

    results = []
    for _ in range(times):
        rarity = _roll_rarity(rng)
        item = rng.choice(by_rarity[rarity])
        owned = player["collection"].get(item["id"], 0)
        is_new = owned == 0
        player["collection"][item["id"]] = owned + 1
        refund = 0
        if is_new:
            player["season_score"] += config.SCORE_PER_COLLECTIBLE[rarity]
        else:
            refund = config.DUPLICATE_REFUND[rarity]
            player["origin"] += refund
        results.append({
            "id": item["id"],
            "name": item["name"],
            "type": item["type"],
            "rarity": rarity,
            "is_new": is_new,
            "refund": refund,
        })

    logger.info("玩家 %s 开盲盒 %d 次，获得：%s", name, times,
                "、".join(r["name"] + ("(新)" if r["is_new"] else "") for r in results))
    return {
        "cost": cost,
        "results": results,
        "origin": player["origin"],
        "season_score": player["season_score"],
    }


# ============================================================
# 事件系统（网状依赖、忠于原著）
# ============================================================

def event_status(player: dict, event: dict) -> dict:
    """
    检查一个事件对该玩家的状态：
      done（已完成）/ available（条件全满足可完成）/ locked（有条件未满足）。
    同时返回每个条件是否满足，前端可以显示"还差什么"。
    """
    done = event["id"] in player["completed_events"]
    checks = {
        "events": [
            {"id": eid, "name": EVENT_MAP[eid]["name"],
             "ok": eid in player["completed_events"]}
            for eid in event["requires_events"]
        ],
        "collectibles": [
            {"id": cid, "name": COLLECTIBLE_MAP[cid]["name"],
             "ok": player["collection"].get(cid, 0) > 0}
            for cid in event["requires_collectibles"]
        ],
        "realm": {
            "need": season_data.MAJOR_REALMS[event["requires_realm"]],
            "ok": player["realm"]["major"] >= event["requires_realm"],
        },
    }
    all_ok = (all(c["ok"] for c in checks["events"])
              and all(c["ok"] for c in checks["collectibles"])
              and checks["realm"]["ok"])
    status = "done" if done else ("available" if all_ok else "locked")
    return {"status": status, "checks": checks}


def complete_event(state: dict, name: str, event_id: str) -> dict:
    """完成一个事件：校验网状前置条件，通过后记录并奖励赛季积分。"""
    player = get_player(state, name)
    event = EVENT_MAP.get(event_id)
    if event is None:
        raise GameError(f"事件不存在：{event_id}")
    st = event_status(player, event)
    if st["status"] == "done":
        raise GameError(f"事件「{event['name']}」已经完成过了")
    if st["status"] == "locked":
        # 把没满足的条件拼成一句人话
        missing = [c["name"] for c in st["checks"]["events"] if not c["ok"]]
        missing += [c["name"] for c in st["checks"]["collectibles"] if not c["ok"]]
        if not st["checks"]["realm"]["ok"]:
            missing.append("境界达到" + st["checks"]["realm"]["need"])
        raise GameError(f"事件「{event['name']}」条件未满足，还差：" + "、".join(missing))

    player["completed_events"].append(event_id)
    player["season_score"] += config.SCORE_PER_EVENT
    logger.info("玩家 %s 完成事件「%s」，赛季积分 %d", name, event["name"], player["season_score"])
    return {
        "event": event["name"],
        "desc": event["desc"],
        "score_gained": config.SCORE_PER_EVENT,
        "season_score": player["season_score"],
    }


# ============================================================
# 赛季竞争（排行榜 / 终章结算 / 大池子 / 新赛季）
# ============================================================

def leaderboard(state: dict) -> list:
    """按赛季积分排出全平台排行榜。"""
    rows = [
        {
            "name": p["name"],
            "season_score": p["season_score"],
            "realm": realm_text(p["realm"]),
            "collectibles": len(p["collection"]),
            "events": len(p["completed_events"]),
        }
        for p in state["players"].values()
    ]
    rows.sort(key=lambda r: r["season_score"], reverse=True)
    for i, row in enumerate(rows):
        row["rank"] = i + 1
    return rows


def season_finale(state: dict, name: str, rng: random.Random = None) -> dict:
    """
    赛季终章结算（星筹盲盒）：
      - 必须先完成终章事件「终章·斗战胜佛」；
      - 星筹基数 = 赛季积分 ÷ SEASON_SCORE_PER_STARDUST；
      - "盲盒"体现在最终星筹 = 基数 ×（80%~120% 随机幸运倍率），有惊喜感；
      - 每个赛季每人只能结算一次。
    """
    player = get_player(state, name)
    rng = rng or random.Random()
    if player["finale_done"]:
        raise GameError("本赛季终章已经结算过了，等下个赛季吧")
    finale_event = season_data.EVENTS[-1]
    if finale_event["id"] not in player["completed_events"]:
        raise GameError(f"必须先完成终章事件「{finale_event['name']}」才能进行终章结算")

    base = player["season_score"] // config.SEASON_SCORE_PER_STARDUST
    luck = rng.uniform(0.8, 1.2)
    stardust = max(1, int(base * luck))
    player["stardust"] += stardust
    player["finale_done"] = True
    logger.info("玩家 %s 终章结算：积分 %d → 星筹 %d（幸运倍率 %.2f）",
                name, player["season_score"], stardust, luck)
    return {
        "season_score": player["season_score"],
        "base_stardust": base,
        "luck": round(luck, 2),
        "stardust_gained": stardust,
        "stardust": player["stardust"],
    }


def submit_stardust(state: dict, name: str, amount: int) -> dict:
    """把星筹提交进大池子，锁定分红资格。提交后不可撤回（通向现实收益的门票）。"""
    player = get_player(state, name)
    if not isinstance(amount, int) or amount <= 0:
        raise GameError("提交数量必须是正整数")
    if player["stardust"] < amount:
        raise GameError(f"星筹不足：想提交 {amount}，当前只有 {player['stardust']}")
    player["stardust"] -= amount
    pool = state["pool"]
    pool["total_stardust"] += amount
    pool["submissions"][name] = pool["submissions"].get(name, 0) + amount
    logger.info("玩家 %s 提交星筹 %d，大池子总量 %d", name, amount, pool["total_stardust"])
    return {
        "submitted": pool["submissions"][name],
        "pool_total": pool["total_stardust"],
        "stardust_left": player["stardust"],
    }


def pool_report(state: dict) -> dict:
    """
    大池子透明报表：任何人都能看到全部提交记录和分红计算过程——
    「用户分红 = 个人提交星筹数 / 全平台提交星筹总数 × 当期平台利润分配比例」。
    """
    pool = state["pool"]
    total = pool["total_stardust"]
    share_pool = config.PLATFORM_PROFIT * config.PROFIT_SHARE_RATIO
    rows = []
    for pname, count in sorted(pool["submissions"].items(), key=lambda kv: -kv[1]):
        ratio = count / total if total > 0 else 0
        rows.append({
            "name": pname,
            "stardust": count,
            "ratio": round(ratio, 6),
            "dividend": round(share_pool * ratio, 2),
        })
    return {
        "platform_profit": config.PLATFORM_PROFIT,
        "share_ratio": config.PROFIT_SHARE_RATIO,
        "share_pool": share_pool,
        "total_stardust": total,
        "rows": rows,
        "formula": "用户分红 = 个人提交星筹数 ÷ 全平台提交星筹总数 × (平台利润 × 分配比例)",
    }


def start_new_season(state: dict) -> dict:
    """
    开启新赛季（管理操作）：
      - 所有玩家的境界、收集、事件、赛季积分清零（IP 独立体系随赛季重置）；
      - 本源按继承比例带入新赛季（本源跨赛季跨IP通用）；
      - 未提交的星筹保留（星筹是跨赛季的最高级货币）；
      - 每个玩家的旧赛季数据存入 history 备查。
    """
    state["season"] += 1
    for player in state["players"].values():
        player["history"].append({
            "season": state["season"] - 1,
            "season_score": player["season_score"],
            "realm": realm_text(player["realm"]),
            "collectibles": len(player["collection"]),
            "events": len(player["completed_events"]),
        })
        player["origin"] = int(player["origin"] * config.ORIGIN_CARRY_RATIO)
        player["realm"] = {"major": 0, "minor": 0, "progress": 0}
        player["collection"] = {}
        player["completed_events"] = []
        player["season_score"] = 0
        player["last_settle"] = {}
        player["finale_done"] = False
    logger.info("新赛季开启：第 %d 赛季，%d 名玩家数据已重置（本源继承）",
                state["season"], len(state["players"]))
    return {"season": state["season"], "players_reset": len(state["players"])}


# ============================================================
# 汇总视图（给前端一次性拿到玩家全貌）
# ============================================================

def player_view(state: dict, name: str) -> dict:
    """玩家完整状态视图：货币、境界、独白、收集进度、事件进度。"""
    player = get_player(state, name)
    realm = player["realm"]
    return {
        "name": player["name"],
        "season": state["season"],
        "origin": player["origin"],
        "stardust": player["stardust"],
        "realm": realm_text(realm),
        "realm_raw": realm,
        "season_score": player["season_score"],
        "finale_done": player["finale_done"],
        "character": {
            "name": season_data.CHARACTER["name"],
            "goal": season_data.CHARACTER["goal"],
            "weakness": season_data.CHARACTER["weakness"],
            "monologue": season_data.CHARACTER["monologues"][realm["major"]],
        },
        "collection_count": len(player["collection"]),
        "collection_total": len(season_data.COLLECTIBLES),
        "events_done": len(player["completed_events"]),
        "events_total": len(season_data.EVENTS),
        "history": player["history"],
    }
