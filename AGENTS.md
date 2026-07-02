# AGENTS.md

## Cursor Cloud specific instructions

### Project overview
纯前端、零后端、无构建步骤的赛季制放置修仙游戏（vanilla JS，全局命名空间 `window.ZT`，普通 `<script>` 加载）。运行期零依赖、零网络；`jsdom` 仅为开发期 DOM 测试的 devDependency。标准命令见 `package.json` 的 `scripts` 与 `README.md` §1/§6。

> 注意：游戏源码位于分支 `cursor/zhutian-wanjie-game-0823`（`main` 分支基本为空，仅含占位 `README.md`）。在空的 `main` 上没有可运行的东西。

### 运行 / 测试（非显而易见的注意点）
- 启动应用：`npm run serve`（等价于 `python3 -m http.server 8123`），浏览器访问 `http://localhost:8123/`。这是纯静态页面，改动 JS/CSS/HTML 后刷新浏览器即可，无需重启进程或重新构建。
- `npm run test:sim`：纯 Node 逻辑测试，**不需要**服务器。
- `npm run test:dom`：使用 jsdom 加载 `index.html`，其 `resources: 'usable'` 会通过 HTTP **从 `http://localhost:8123/` 拉取 `js/*.js`**，因此运行前必须先 `npm run serve`（或设置 `BASE_URL` 指向一个可访问的静态服务地址）。忘记起服务会导致脚本加载不到、断言失败。
- 无 lint 配置（无 ESLint/Prettier，`package.json` 中也没有 lint 脚本）。
