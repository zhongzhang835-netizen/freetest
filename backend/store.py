"""
存档模块
========
职责单一（SOLID 的 S 原则）：只负责把游戏状态读出 / 写回 JSON 文件。
用 JSON 文件而不用数据库，是因为第一版追求"最简单可控"：
  - 不需要安装任何数据库软件；
  - 存档文件可以直接用记事本打开检查；
  - 出问题时删掉 data/save.json 就能重置整个平台。
"""

import json
import os
import logging

from backend import config

# 日志：所有存档读写都会留下记录，出错时能快速定位
logger = logging.getLogger("store")


def _empty_state() -> dict:
    """返回一个全新的平台初始状态。"""
    return {
        "season": 1,             # 当前赛季编号
        "pool": {                # 大池子：全平台星筹提交记录
            "total_stardust": 0,         # 全平台提交的星筹总数
            "submissions": {},           # 每个玩家提交的星筹数 {玩家名: 数量}
        },
        "players": {},           # 所有玩家的存档 {玩家名: 玩家数据}
    }


def load_state(path: str = None) -> dict:
    """从磁盘读取平台状态；文件不存在时返回初始状态。"""
    path = path or config.DATA_FILE
    if not os.path.exists(path):
        logger.info("存档文件 %s 不存在，使用全新状态", path)
        return _empty_state()
    try:
        with open(path, "r", encoding="utf-8") as f:
            state = json.load(f)
        logger.info("已加载存档 %s（%d 名玩家）", path, len(state.get("players", {})))
        return state
    except (json.JSONDecodeError, OSError) as e:
        # 存档损坏时不让整个平台崩溃，而是记录错误并从头开始
        logger.error("读取存档 %s 失败：%s，使用全新状态", path, e)
        return _empty_state()


def save_state(state: dict, path: str = None) -> None:
    """把平台状态写回磁盘（先写临时文件再改名，避免写一半断电导致存档损坏）。"""
    path = path or config.DATA_FILE
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    tmp_path = path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, path)
    logger.debug("已保存存档到 %s", path)
