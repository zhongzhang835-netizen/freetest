"""
一键启动脚本
============
运行 `python3 run.py` 后，用浏览器打开 http://localhost:8000 即可开始游戏。
"""

import uvicorn

if __name__ == "__main__":
    uvicorn.run("backend.app:app", host="0.0.0.0", port=8000)
