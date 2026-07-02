"""
游戏核心逻辑单元测试
====================
直接测试 backend/game.py 里的规则计算，不经过网络。
覆盖：秘境结算、成长加点、盲盒收集、事件网、赛季结算、大池子分红、新赛季继承。
运行方法：python3 -m pytest tests/ -v
"""

import random

import pytest

from backend import config, game, season_data, store


@pytest.fixture
def state():
    """每个测试用一份全新的平台状态，互不干扰。"""
    return store._empty_state()


def give_origin(state, name, amount):
    """测试辅助：直接给玩家发本源（跳过结算，方便构造场景）。"""
    game.get_player(state, name)["origin"] += amount


def give_collectible(state, name, cid):
    """测试辅助：直接给玩家发收集物。"""
    player = game.get_player(state, name)
    player["collection"][cid] = player["collection"].get(cid, 0) + 1


def set_realm(state, name, major):
    """测试辅助：直接把玩家大境界设到指定档位。"""
    game.get_player(state, name)["realm"]["major"] = major


# ============ 玩家 ============

def test_new_player_auto_register(state):
    player = game.get_player(state, "小明")
    assert player["origin"] == 0
    assert player["realm"] == {"major": 0, "minor": 0, "progress": 0}
    # 再取一次是同一个人，不会重复注册
    assert game.get_player(state, "小明") is player


def test_empty_name_rejected(state):
    with pytest.raises(game.GameError):
        game.get_player(state, "   ")


# ============ 界域结算（本源产出唯一渠道） ============

def test_settle_produces_origin(state):
    result = game.settle_dungeon(state, "小明", "huaguoshan", now=1000.0)
    assert result["gained_origin"] > 0
    assert game.get_player(state, "小明")["origin"] == result["gained_origin"]


def test_settle_cooldown_blocks_repeat(state):
    game.settle_dungeon(state, "小明", "huaguoshan", now=1000.0)
    # 冷却期内再刷同一秘境必须报错
    with pytest.raises(game.GameError, match="冷却"):
        game.settle_dungeon(state, "小明", "huaguoshan", now=1000.0 + 1)
    # 冷却结束后可以再刷
    result = game.settle_dungeon(state, "小明", "huaguoshan",
                                 now=1000.0 + config.SETTLE_COOLDOWN_SECONDS + 1)
    assert result["gained_origin"] > 0


def test_settle_unknown_dungeon(state):
    with pytest.raises(game.GameError, match="不存在"):
        game.settle_dungeon(state, "小明", "不存在的秘境")


def test_interaction_bonus_range():
    # 无互动 = 1.0 倍；互动全部拉满 = 2.0 倍
    assert game.interaction_bonus({}) == 1.0
    full = game.interaction_bonus({"likes": 999999, "comments": 999999, "shares": 999999})
    assert full == pytest.approx(2.0)


def test_higher_realm_produces_more(state):
    """境界越高结算产出越多（正反馈循环）。"""
    r1 = game.settle_dungeon(state, "新手", "huaguoshan", now=1000.0)
    set_realm(state, "大佬", 5)
    r2 = game.settle_dungeon(state, "大佬", "huaguoshan", now=1000.0)
    assert r2["gained_origin"] > r1["gained_origin"]


# ============ 成长线（加点） ============

def test_allocate_progress(state):
    give_origin(state, "小明", 50)
    result = game.allocate_origin(state, "小明", 30)
    player = game.get_player(state, "小明")
    assert player["origin"] == 20
    assert player["realm"]["progress"] == 30
    assert result["breakthroughs"] == []


def test_allocate_minor_breakthrough_gives_score(state):
    give_origin(state, "小明", 200)
    result = game.allocate_origin(state, "小明", config.PROGRESS_PER_MINOR)
    player = game.get_player(state, "小明")
    assert player["realm"]["minor"] == 1
    assert player["season_score"] == config.SCORE_PER_MINOR_BREAK
    assert len(result["breakthroughs"]) == 1


def test_allocate_major_breakthrough_triggers_monologue(state):
    """突破大境界时必须触发角色内心独白（目标+弱点的呈现）。"""
    need = config.PROGRESS_PER_MINOR * config.MINORS_PER_MAJOR
    give_origin(state, "小明", need)
    result = game.allocate_origin(state, "小明", need)
    player = game.get_player(state, "小明")
    assert player["realm"]["major"] == 1
    assert result["monologue"] == season_data.CHARACTER["monologues"][1]


def test_allocate_insufficient_origin(state):
    give_origin(state, "小明", 10)
    with pytest.raises(game.GameError, match="本源不足"):
        game.allocate_origin(state, "小明", 999)


def test_allocate_invalid_amount(state):
    give_origin(state, "小明", 100)
    for bad in (0, -5):
        with pytest.raises(game.GameError):
            game.allocate_origin(state, "小明", bad)


def test_allocate_caps_at_max_realm(state):
    """加到顶后进度封顶，不会溢出，也不能继续加点。"""
    total = config.PROGRESS_PER_MINOR * config.MINORS_PER_MAJOR * len(season_data.MAJOR_REALMS) * 2
    give_origin(state, "小明", total)
    game.allocate_origin(state, "小明", total)
    player = game.get_player(state, "小明")
    assert player["realm"]["major"] == len(season_data.MAJOR_REALMS) - 1
    assert player["realm"]["minor"] == len(season_data.MINOR_REALMS) - 1
    assert player["realm"]["progress"] < config.PROGRESS_PER_MINOR
    give_origin(state, "小明", 100)
    with pytest.raises(game.GameError, match="最高境界"):
        game.allocate_origin(state, "小明", 100)


# ============ 收集线（盲盒） ============

def test_gacha_costs_and_gives_item(state):
    give_origin(state, "小明", config.GACHA_COST)
    result = game.open_gacha(state, "小明", 1, rng=random.Random(42))
    player = game.get_player(state, "小明")
    assert len(result["results"]) == 1
    assert sum(player["collection"].values()) == 1
    assert result["results"][0]["is_new"] is True
    assert player["season_score"] > 0  # 新收集物有赛季积分


def test_gacha_ten_pull_discount(state):
    give_origin(state, "小明", config.GACHA_COST_TEN)
    result = game.open_gacha(state, "小明", 10, rng=random.Random(1))
    assert len(result["results"]) == 10
    assert result["cost"] == config.GACHA_COST_TEN
    assert config.GACHA_COST_TEN < config.GACHA_COST * 10  # 十连必须比十次单抽便宜


def test_gacha_duplicate_refunds(state):
    """抽到重复收集物时按稀有度返还本源。"""
    give_origin(state, "小明", 100000)
    rng = random.Random(7)
    # 抽很多次，必然出现重复
    for _ in range(30):
        game.open_gacha(state, "小明", 10, rng=rng)
    player = game.get_player(state, "小明")
    assert any(v > 1 for v in player["collection"].values())


def test_gacha_insufficient_origin(state):
    with pytest.raises(game.GameError, match="本源不足"):
        game.open_gacha(state, "小明", 1)


def test_gacha_invalid_times(state):
    give_origin(state, "小明", 10000)
    with pytest.raises(game.GameError):
        game.open_gacha(state, "小明", 5)


def test_gacha_rates_sum_to_one():
    assert sum(config.GACHA_RATES.values()) == pytest.approx(1.0)


def test_all_rarities_have_collectibles():
    """每个稀有度池子里必须有收集物，否则抽中该稀有度会崩溃。"""
    rarities = {c["rarity"] for c in season_data.COLLECTIBLES}
    assert rarities == set(config.GACHA_RATES.keys())


# ============ 事件系统（网状依赖、忠于原著） ============

def test_first_event_available_immediately(state):
    """第一个事件「石猴出世」无任何前置，开局即可完成。"""
    result = game.complete_event(state, "小明", "ev_chushi")
    assert result["season_score"] == config.SCORE_PER_EVENT


def test_event_blocked_without_prerequisites(state):
    """跳过前置直接做后面的事件必须被拦下，并提示差什么。"""
    with pytest.raises(game.GameError, match="还差"):
        game.complete_event(state, "小明", "ev_baishi")


def test_event_cannot_complete_twice(state):
    game.complete_event(state, "小明", "ev_chushi")
    with pytest.raises(game.GameError, match="已经完成"):
        game.complete_event(state, "小明", "ev_chushi")


def test_event_network_dependency(state):
    """
    「大闹天宫」是网状汇聚点：需要两个前置事件 + 两件收集物 + 化神境界。
    缺任何一项都不能完成。
    """
    name = "小明"
    # 铺路：完成前面整条链
    game.complete_event(state, name, "ev_chushi")
    give_collectible(state, name, "c_puti")
    set_realm(state, name, 1)
    game.complete_event(state, name, "ev_baishi")
    set_realm(state, name, 3)
    game.complete_event(state, name, "ev_xuecheng")
    give_collectible(state, name, "c_longwang")
    set_realm(state, name, 4)
    game.complete_event(state, name, "ev_longgong")
    give_collectible(state, name, "i_xiandao")
    game.complete_event(state, name, "ev_pantao")
    # 前置事件都齐了，但还缺金箍棒和金丹两件收集物 + 境界
    set_realm(state, name, 5)
    with pytest.raises(game.GameError, match="还差"):
        game.complete_event(state, name, "ev_datiangong")
    give_collectible(state, name, "i_jingubang")
    give_collectible(state, name, "i_jindan")
    result = game.complete_event(state, name, "ev_datiangong")
    assert result["event"] == "大闹天宫"


def test_event_ids_all_valid():
    """配置自检：事件引用的前置事件、收集物必须真实存在，防止写错 id。"""
    for ev in season_data.EVENTS:
        for eid in ev["requires_events"]:
            assert eid in game.EVENT_MAP, f"{ev['id']} 引用了不存在的事件 {eid}"
        for cid in ev["requires_collectibles"]:
            assert cid in game.COLLECTIBLE_MAP, f"{ev['id']} 引用了不存在的收集物 {cid}"
        assert 0 <= ev["requires_realm"] < len(season_data.MAJOR_REALMS)


def complete_all_events(state, name):
    """测试辅助：把整个事件网从头做到尾（终章）。"""
    set_realm(state, name, 6)
    for cid in ["c_puti", "c_longwang", "i_xiandao", "i_jingubang", "i_jindan",
                "c_rulai", "e_wuzhi", "e_quijing", "c_tieshan", "i_bajiao", "s_leiyin"]:
        give_collectible(state, name, cid)
    for ev in season_data.EVENTS:
        game.complete_event(state, name, ev["id"])


# ============ 赛季竞争（排行榜 / 终章 / 大池子 / 新赛季） ============

def test_leaderboard_sorted_by_score(state):
    give_origin(state, "阿强", 1000)
    game.allocate_origin(state, "阿强", 300)   # 3 次小突破 = 150 分
    game.get_player(state, "小美")             # 0 分
    rows = game.leaderboard(state)
    assert rows[0]["name"] == "阿强" and rows[0]["rank"] == 1
    assert rows[1]["name"] == "小美" and rows[1]["rank"] == 2


def test_finale_requires_final_event(state):
    game.get_player(state, "小明")["season_score"] = 5000
    with pytest.raises(game.GameError, match="终章事件"):
        game.season_finale(state, "小明")


def test_finale_converts_score_to_stardust(state):
    name = "小明"
    complete_all_events(state, name)
    player = game.get_player(state, name)
    score = player["season_score"]
    result = game.season_finale(state, name, rng=random.Random(3))
    base = score // config.SEASON_SCORE_PER_STARDUST
    # 幸运倍率在 0.8~1.2 之间
    assert int(base * 0.8) <= result["stardust_gained"] <= int(base * 1.2) + 1
    assert player["stardust"] == result["stardust_gained"]


def test_finale_only_once_per_season(state):
    name = "小明"
    complete_all_events(state, name)
    game.season_finale(state, name, rng=random.Random(3))
    with pytest.raises(game.GameError, match="已经结算过"):
        game.season_finale(state, name)


def test_pool_dividend_formula(state):
    """
    验证文档的分红公式：
    用户分红 = 个人提交星筹数 / 全平台提交星筹总数 × 当期平台利润分配比例
    """
    game.get_player(state, "阿强")["stardust"] = 30
    game.get_player(state, "小美")["stardust"] = 10
    game.submit_stardust(state, "阿强", 30)
    game.submit_stardust(state, "小美", 10)
    report = game.pool_report(state)
    share_pool = config.PLATFORM_PROFIT * config.PROFIT_SHARE_RATIO
    strong = next(r for r in report["rows"] if r["name"] == "阿强")
    assert strong["ratio"] == pytest.approx(0.75)
    assert strong["dividend"] == pytest.approx(share_pool * 0.75)
    # 全部分红加起来不超过分红池（规则透明可验证）
    assert sum(r["dividend"] for r in report["rows"]) <= share_pool + 0.01


def test_submit_more_than_owned(state):
    game.get_player(state, "小明")["stardust"] = 5
    with pytest.raises(game.GameError, match="星筹不足"):
        game.submit_stardust(state, "小明", 10)


def test_new_season_resets_but_carries_origin_and_stardust(state):
    """新赛季：赛季数据清零，但本源（跨赛季通用）和星筹保留。"""
    name = "小明"
    complete_all_events(state, name)
    player = game.get_player(state, name)
    player["origin"] = 888
    player["stardust"] = 7
    game.start_new_season(state)
    assert state["season"] == 2
    assert player["origin"] == 888          # 本源全额继承
    assert player["stardust"] == 7          # 星筹保留
    assert player["season_score"] == 0      # 赛季积分清零
    assert player["collection"] == {}       # 收集清零（IP 独立体系）
    assert player["completed_events"] == [] # 事件清零
    assert player["realm"] == {"major": 0, "minor": 0, "progress": 0}
    assert player["finale_done"] is False   # 新赛季可以再次终章结算
    assert len(player["history"]) == 1      # 旧赛季存入历史


# ============ 完整核心循环（端到端规则验证） ============

def test_full_core_loop(state):
    """
    模拟一个玩家跑完文档定义的完整循环：
    界域结算 → 本源双投（加点+盲盒） → 推进事件 → 终章结算 → 提交大池子 → 新赛季继承
    """
    name = "取经人"
    # 1. 界域结算产出本源（错开冷却刷多个秘境）
    t = 1000.0
    for i in range(20):
        for d in season_data.DUNGEONS:
            game.settle_dungeon(state, name, d["id"], now=t)
        t += config.SETTLE_COOLDOWN_SECONDS + 1
    player = game.get_player(state, name)
    assert player["origin"] > 0
    # 2. 本源双投：一半加点，一半开盒
    half = player["origin"] // 2
    game.allocate_origin(state, name, half)
    rng = random.Random(99)
    while player["origin"] >= config.GACHA_COST_TEN:
        game.open_gacha(state, name, 10, rng=rng)
    assert player["realm"]["major"] > 0
    assert len(player["collection"]) > 0
    # 3. 推进事件到终章（测试直接补齐缺的收集物和境界）
    complete_all_events(state, name)
    assert len(player["completed_events"]) == len(season_data.EVENTS)
    # 4. 终章结算 → 提交大池子
    finale = game.season_finale(state, name, rng=rng)
    assert finale["stardust_gained"] >= 1
    game.submit_stardust(state, name, finale["stardust_gained"])
    report = game.pool_report(state)
    assert report["total_stardust"] == finale["stardust_gained"]
    # 5. 新赛季：本源继承
    origin_before = player["origin"]
    game.start_new_season(state)
    assert player["origin"] == origin_before
    assert player["season_score"] == 0


# ============ 存档模块 ============

def test_store_save_and_load(tmp_path, state):
    """存档写盘后再读回，内容必须一致。"""
    path = str(tmp_path / "save.json")
    give_origin(state, "小明", 123)
    store.save_state(state, path)
    loaded = store.load_state(path)
    assert loaded["players"]["小明"]["origin"] == 123


def test_store_corrupted_file_recovers(tmp_path):
    """存档损坏时不崩溃，返回全新状态。"""
    path = str(tmp_path / "save.json")
    with open(path, "w") as f:
        f.write("这不是JSON{{{")
    loaded = store.load_state(path)
    assert loaded["players"] == {}
