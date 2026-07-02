"""
Web 接口集成测试
================
用 FastAPI 自带的 TestClient 模拟浏览器请求，验证接口层工作正常：
参数校验、错误提示、存档落盘、完整的接口调用流程。
运行方法：python3 -m pytest tests/ -v
"""

import pytest
from fastapi.testclient import TestClient

from backend import config, game, season_data, store
import backend.app as app_module


@pytest.fixture
def client(tmp_path, monkeypatch):
    """
    每个测试独立环境：
      - 存档指向临时目录（不污染真实存档）；
      - 平台状态重置为空；
      - 秘境冷却设为 0，方便连续结算。
    """
    monkeypatch.setattr(config, "DATA_FILE", str(tmp_path / "save.json"))
    monkeypatch.setattr(config, "SETTLE_COOLDOWN_SECONDS", 0)
    monkeypatch.setattr(app_module, "STATE", store._empty_state())
    return TestClient(app_module.app, raise_server_exceptions=False)


def settle_many(client, name, times=10):
    """测试辅助：连刷秘境攒本源。"""
    for _ in range(times):
        for d in season_data.DUNGEONS:
            r = client.post("/api/settle", json={"name": name, "dungeon_id": d["id"]})
            assert r.status_code == 200


# ============ 只读接口 ============

def test_realm_info(client):
    data = client.get("/api/realm-info").json()
    assert data["realm"]["ip"] == "《西游记》"
    assert len(data["dungeons"]) == len(season_data.DUNGEONS)
    assert all(d["bonus"] >= 1.0 for d in data["dungeons"])


def test_player_auto_register(client):
    data = client.get("/api/player/测试玩家").json()
    assert data["name"] == "测试玩家"
    assert data["origin"] == 0
    assert data["character"]["name"] == "孙悟空"
    assert data["character"]["monologue"]  # 独白必须存在


def test_collection_catalog(client):
    data = client.get("/api/collection/测试玩家").json()
    assert len(data["items"]) == len(season_data.COLLECTIBLES)
    assert all(i["owned"] == 0 for i in data["items"])


def test_events_status(client):
    data = client.get("/api/events/测试玩家").json()
    by_id = {e["id"]: e for e in data["events"]}
    assert by_id["ev_chushi"]["status"] == "available"  # 第一个事件开局可做
    assert by_id["ev_datiangong"]["status"] == "locked"


# ============ 动作接口 ============

def test_settle_endpoint(client):
    r = client.post("/api/settle", json={"name": "测试玩家", "dungeon_id": "huaguoshan"})
    assert r.status_code == 200
    assert r.json()["gained_origin"] > 0


def test_settle_bad_dungeon_returns_400(client):
    r = client.post("/api/settle", json={"name": "测试玩家", "dungeon_id": "假秘境"})
    assert r.status_code == 400
    assert "不存在" in r.json()["error"]


def test_allocate_endpoint(client):
    settle_many(client, "测试玩家", times=2)
    r = client.post("/api/allocate", json={"name": "测试玩家", "amount": 100})
    assert r.status_code == 200
    assert "初期" in r.json()["realm"] or "中期" in r.json()["realm"]


def test_allocate_without_origin_returns_400(client):
    r = client.post("/api/allocate", json={"name": "穷玩家", "amount": 100})
    assert r.status_code == 400
    assert "本源不足" in r.json()["error"]


def test_gacha_endpoint(client):
    settle_many(client, "测试玩家", times=2)
    r = client.post("/api/gacha", json={"name": "测试玩家", "times": 10})
    assert r.status_code == 200
    assert len(r.json()["results"]) == 10


def test_event_complete_endpoint(client):
    r = client.post("/api/event/complete", json={"name": "测试玩家", "event_id": "ev_chushi"})
    assert r.status_code == 200
    assert r.json()["event"] == "石猴出世"
    # 事件页应显示为 done
    events = client.get("/api/events/测试玩家").json()["events"]
    assert next(e for e in events if e["id"] == "ev_chushi")["status"] == "done"


def test_leaderboard_endpoint(client):
    client.post("/api/event/complete", json={"name": "阿强", "event_id": "ev_chushi"})
    client.get("/api/player/小美")
    rows = client.get("/api/leaderboard").json()["rows"]
    assert rows[0]["name"] == "阿强"


def test_pool_endpoints(client):
    # 直接给玩家发星筹（测试后门：改内存状态）
    game.get_player(app_module.STATE, "阿强")["stardust"] = 10
    r = client.post("/api/pool/submit", json={"name": "阿强", "amount": 10})
    assert r.status_code == 200
    pool = client.get("/api/pool").json()
    assert pool["total_stardust"] == 10
    assert pool["rows"][0]["dividend"] == pool["share_pool"]  # 唯一提交者拿全部分红


def test_new_season_endpoint(client):
    settle_many(client, "测试玩家", times=1)
    r = client.post("/api/season/new")
    assert r.status_code == 200
    assert r.json()["season"] == 2
    view = client.get("/api/player/测试玩家").json()
    assert view["origin"] > 0            # 本源继承
    assert view["season_score"] == 0     # 积分清零


def test_state_persists_to_disk(client, tmp_path):
    """每次动作后存档必须落盘，重启不丢数据。"""
    client.post("/api/settle", json={"name": "测试玩家", "dungeon_id": "huaguoshan"})
    loaded = store.load_state(str(tmp_path / "save.json"))
    assert loaded["players"]["测试玩家"]["origin"] > 0


def test_index_page_served(client):
    """根地址必须返回游戏主页面。"""
    r = client.get("/")
    assert r.status_code == 200
    assert "西游界" in r.text
