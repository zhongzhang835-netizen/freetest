"""
Web 接口模块（FastAPI）
======================
职责：把 game.py 的规则计算包装成 HTTP 接口，并托管 frontend/ 网页。
所有接口返回 JSON；业务错误统一返回 400 + 中文提示，程序异常返回 500 并记日志。

启动方法：
    python3 run.py
然后浏览器打开 http://localhost:8000
"""

import logging
import threading

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend import config, game, season_data, store

# 日志格式：时间 + 模块 + 级别 + 内容，出错时能看到是哪个模块哪一步
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
)
logger = logging.getLogger("app")

app = FastAPI(title="界域游戏平台", version="1.0")

# 平台状态常驻内存，每次改动后写回磁盘；加锁保证并发请求不打架
STATE = store.load_state()
LOCK = threading.Lock()


def _persist():
    """把当前状态写回存档文件。"""
    store.save_state(STATE)


# ---------- 统一异常处理 ----------

@app.exception_handler(game.GameError)
async def handle_game_error(request: Request, exc: game.GameError):
    """业务规则不满足（本源不够、冷却中等），返回 400 和中文提示。"""
    return JSONResponse(status_code=400, content={"error": str(exc)})


@app.exception_handler(Exception)
async def handle_unknown_error(request: Request, exc: Exception):
    """未预料的程序错误：记完整日志，给前端一句友好提示。"""
    logger.exception("接口 %s 发生未预料错误", request.url.path)
    return JSONResponse(status_code=500, content={"error": "服务器开小差了，请稍后再试"})


# ---------- 请求体定义 ----------

class PlayerReq(BaseModel):
    name: str                    # 玩家名字


class AllocateReq(PlayerReq):
    amount: int                  # 加点消耗的本源数量


class GachaReq(PlayerReq):
    times: int = 1               # 抽取次数：1 或 10


class SettleReq(PlayerReq):
    dungeon_id: str              # 要结算的秘境 id


class EventReq(PlayerReq):
    event_id: str                # 要完成的事件 id


class SubmitReq(PlayerReq):
    amount: int                  # 提交进大池子的星筹数量


# ---------- 只读接口 ----------

@app.get("/api/realm-info")
def api_realm_info():
    """界域（赛季）基本信息 + 秘境列表 + 境界体系 + 角色设定。"""
    return {
        "realm": season_data.REALM_INFO,
        "season": STATE["season"],
        "dungeons": [
            {**d, "bonus": round(game.interaction_bonus(d["demo_interactions"]), 2)}
            for d in season_data.DUNGEONS
        ],
        "major_realms": season_data.MAJOR_REALMS,
        "minor_realms": season_data.MINOR_REALMS,
        "character": {k: season_data.CHARACTER[k] for k in ("name", "goal", "weakness")},
        "settle_cooldown": config.SETTLE_COOLDOWN_SECONDS,
        "gacha_cost": config.GACHA_COST,
        "gacha_cost_ten": config.GACHA_COST_TEN,
        "gacha_rates": config.GACHA_RATES,
    }


@app.get("/api/player/{name}")
def api_player(name: str):
    """玩家完整状态（不存在会自动注册）。"""
    with LOCK:
        view = game.player_view(STATE, name)
        _persist()
    return view


@app.get("/api/collection/{name}")
def api_collection(name: str):
    """收集图鉴：全部收集物 + 玩家拥有数量。"""
    with LOCK:
        player = game.get_player(STATE, name)
        items = [
            {**c, "owned": player["collection"].get(c["id"], 0)}
            for c in season_data.COLLECTIBLES
        ]
        _persist()
    return {"items": items}


@app.get("/api/events/{name}")
def api_events(name: str):
    """事件网：每个事件的状态（done/available/locked）和各条件是否满足。"""
    with LOCK:
        player = game.get_player(STATE, name)
        events = [
            {**e, "requires_realm_name": season_data.MAJOR_REALMS[e["requires_realm"]],
             **game.event_status(player, e)}
            for e in season_data.EVENTS
        ]
        _persist()
    return {"events": events}


@app.get("/api/leaderboard")
def api_leaderboard():
    """全平台赛季积分排行榜。"""
    with LOCK:
        return {"season": STATE["season"], "rows": game.leaderboard(STATE)}


@app.get("/api/pool")
def api_pool():
    """大池子透明报表（分红规则完全公开可验证）。"""
    with LOCK:
        return game.pool_report(STATE)


# ---------- 玩家动作接口 ----------

@app.post("/api/settle")
def api_settle(req: SettleReq):
    """结算秘境，产出本源。"""
    with LOCK:
        result = game.settle_dungeon(STATE, req.name, req.dungeon_id)
        _persist()
    return result


@app.post("/api/allocate")
def api_allocate(req: AllocateReq):
    """本源加点，推动境界成长。"""
    with LOCK:
        result = game.allocate_origin(STATE, req.name, req.amount)
        _persist()
    return result


@app.post("/api/gacha")
def api_gacha(req: GachaReq):
    """开盲盒，获取收集物。"""
    with LOCK:
        result = game.open_gacha(STATE, req.name, req.times)
        _persist()
    return result


@app.post("/api/event/complete")
def api_event_complete(req: EventReq):
    """完成事件（自动校验网状前置条件）。"""
    with LOCK:
        result = game.complete_event(STATE, req.name, req.event_id)
        _persist()
    return result


@app.post("/api/season/finale")
def api_season_finale(req: PlayerReq):
    """赛季终章结算：赛季积分换星筹（带随机幸运倍率的"星筹盲盒"）。"""
    with LOCK:
        result = game.season_finale(STATE, req.name)
        _persist()
    return result


@app.post("/api/pool/submit")
def api_pool_submit(req: SubmitReq):
    """把星筹提交进大池子，锁定分红资格。"""
    with LOCK:
        result = game.submit_stardust(STATE, req.name, req.amount)
        _persist()
    return result


@app.post("/api/season/new")
def api_season_new():
    """开启新赛季（管理操作）：赛季数据重置，本源全额继承。"""
    with LOCK:
        result = game.start_new_season(STATE)
        _persist()
    return result


# ---------- 前端页面托管 ----------

@app.get("/")
def index():
    """打开网站根地址时返回游戏主页面。"""
    return FileResponse("frontend/index.html")


app.mount("/static", StaticFiles(directory="frontend"), name="static")
