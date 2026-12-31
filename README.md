# 一夜狼人 · One Night Ultimate Werewolf

**简体中文** · [English](./README.en.md)

一个从零开始的 H5 项目：先把规则内核和个人视图做扎实，再接入界面，最后走向多人联机。

> 当前阶段：第二步（1 号玩家前半程界面）已完成：开始 → 查看身份 → 夜晚自动倒计时 → 天亮。投票、结算与再来一局界面尚未接入。

## 当前规则（首版）

- **人数与操控**：固定 3 人局。1 号是真人玩家，2、3 号由电脑控制（随机投票）。
- **角色牌池**：6 张牌 = 2 张狼人 + 4 张村民。洗牌后发给 3 名玩家各 1 张，牌堆 A/B/C 各 1 张。
- **至少一狼在场**：如果两只狼人都落在 A/B/C，则整副重洗。
- **流程**：查看身份 → 夜晚 → 白天 → 投票 → 结算。
- **夜晚**：按角色定义的顺序生成步骤，不按座位顺序。首版只有狼人步骤：所有狼人同时查看其他狼人的座位编号；单狼看到“没有其他狼队友”（暂不能查看牌堆）。村民没有夜间行动。
- **投票**：每人一票，不能投自己、不能弃权、不能改票。电脑玩家只在合法候选人中随机投票，其具体选择只在结算时公开。
- **结算**：最高票是狼人 → 好人胜利；最高票是村民或出现平票 → 狼人胜利。结算时公开全部选票、各人角色与 A/B/C 底牌。

## 技术栈

- [Vite 8](https://vite.dev/)：开发服务器与构建
- [TypeScript 7](https://www.typescriptlang.org/)：带类型的 JavaScript
- 原生 HTML / CSS：移动端优先的游戏界面（HTML 字符串渲染 + CSS）
- Node.js 内置测试运行器：直接运行 `.test.ts` 测试文件

暂时保持轻量，不绑定 UI 框架。

## 快速开始

环境要求：Node.js >= 22.18.0 和 npm（测试直接运行 TypeScript，需要 Node.js 默认支持类型擦除）。

```bash
npm install
npm run dev
```

打开终端提示的地址（默认是 <http://localhost:5173>）。在浏览器里按 `F12`，切换到手机模拟视图，可以查看移动端效果。

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动开发服务器（保存后热更新） |
| `npm run build` | 类型检查并构建到 `dist/` |
| `npm run preview` | 本地预览生产构建 |
| `npm run typecheck` | 只做 TypeScript 类型检查（包含测试文件） |
| `npm test` | 运行规则内核、会话控制器与界面渲染的自动测试 |

## 规则内核

`src/game/` 是纯 TypeScript 的规则层，不依赖页面、DOM 或网络：

```text
src/game/
├─ roles.ts        # 角色定义、阵营、6 张身份牌的角色牌池
├─ random.ts       # 可注入随机源、种子随机数、洗牌
├─ deal.ts         # 发牌给 3 名玩家与 A/B/C 牌堆；0 狼时整副重洗
├─ night.ts        # 按角色定义生成并排序夜间步骤
├─ voting.ts       # 合法候选人、计票与胜负判定
├─ errors.ts       # 带错误码的规则错误
├─ state.ts        # 座位、玩家、阶段、完整牌局状态与查询辅助
├─ engine.ts       # 状态机：开始 → 查看身份 → 夜晚 → 白天 → 投票 → 结算
├─ view.ts         # 从完整牌局中筛出单个玩家有权看到的内容
├─ index.ts        # 对外导出
└─ __tests__/      # Node.js 自动测试（发牌、夜晚、投票、视图、完整流程）
```

关键设计：

- **完整真相与个人视图分离**：`GameState` 保存整副牌、玩家的持牌、A/B/C 牌堆、电脑的票和最终结果；`getPlayerView(state, seat)` 只返回该玩家有权知道的新对象。结算前不包含其他玩家的角色、任何牌 ID、牌堆内容、夜间步骤内部字段或电脑的具体投票。
- **角色属于牌**：牌的身份固定，玩家只是持牌的座位；以后加换牌类角色不需要重写发牌逻辑。
- **可复现**：`createSeededRng(seed)` 可注入洗牌与电脑投票；每次调用 `createGame(rng)` 都会重新洗牌，直接支持“再来一局”。

## 界面层（第二步）

前半程界面已经接入规则内核，入口是 `src/main.ts`，按 `view.phase` 渲染开始页、查看身份、夜晚与天亮四个画面：

```text
src/app/                        # 应用层：持有完整牌局，只向界面暴露个人视图
├─ nightClock.ts                # 夜间步骤时长、截止时刻、按流逝时间补齐（纯逻辑）
├─ session.ts                   # 会话控制器：GameState + Rng + 倒计时调度
├─ index.ts
└─ __tests__/

src/ui/                         # 渲染层：只接收 SessionSnapshot，用 HTML 字符串渲染
├─ rolePresentation.ts          # 角色文案与可替换的 artUrl（当前为 null → 文字占位）
├─ roleCard.ts                  # 角色牌：有 artUrl 显示图片，否则显示“角色名 + 技能描述”
├─ renderApp.ts                 # 开始页、查看身份、夜晚、天亮，以及纯函数倒计时格式化
├─ updateNightTimer.ts          # 每 100ms 只更新倒计时区域，不重绘整页
├─ html.ts
└─ __tests__/
```

关键设计：

- **界面只读个人视图**：`GameSession.getScreen()` 返回 `getPlayerView(state, 1)` 与公开倒计时，不把完整 `GameState`、牌 ID、底牌或他人角色交给渲染层。
- **夜晚倒计时自动推进**：`src/app` 为每个夜间步骤设置截止时刻，到点自动调用 `advanceNight`，不设“继续”按钮，避免玩家用点击动作泄露身份。首版狼人步骤 8 秒（可在创建会话时通过 `nightDurations` 覆盖）。
- **切后台可补齐**：定时器可能被手机后台节流；页面恢复可见时调用 `syncNightClock()`，按已流逝时间直接落到正确步骤或天亮。
- **时间可测试**：时钟与调度器通过 `Clock` 注入，测试用假时钟验证到点推进、多步骤依次倒计时、重开清计时器、后台恢复补齐。
- **美术可替换**：当前角色牌使用“狼人 / 村民”文字占位；美术资源就绪后，把图片放进 `public/` 并在 `rolePresentation.ts` 填 `artUrl` 即可，不改渲染逻辑。
- **天亮页占位**：只公开在场座位，投票按钮暂时禁用，等待第三步接入。

## 目录结构

```text
one-night-ultimate-werewolf/
├─ public/
│  └─ favicon.svg            # 站点图标
├─ src/
│  ├─ game/                  # 规则内核、个人视图与测试
│  ├─ app/                   # 会话控制器与夜晚倒计时
│  ├─ ui/                    # 角色文案、角色牌与页面渲染
│  ├─ main.ts                # H5 脚本入口：挂载会话、渲染界面与事件绑定
│  └─ style.css              # 移动端优先的界面样式
├─ index.html                # 页面外壳与夜空背景
├─ package.json              # 项目信息与脚本
├─ package-lock.json         # 锁定依赖版本（提交到 Git）
├─ README.md                 # 中文说明
├─ README.en.md              # English README
└─ tsconfig.json             # TypeScript 配置
```

## 版本管理

- 主分支为 `main`，通过 PR 合并；`CODEOWNERS` 要求仓库所有者批准。
- `node_modules/`、`dist/` 是本地生成内容，已在 `.gitignore` 中忽略，不提交。
- `package.json` 与 `package-lock.json` 一起提交，保证依赖版本可复现。
- 提交信息尽量简短清楚，例如 `feat: 添加玩家卡片`、`docs: 更新规则说明`、`fix: 修复投票错误`。

## 下一步

- [x] 第一步：牌局内核与 1 号玩家视图
- [x] 第二步：1 号玩家看到的前半程界面（开始 → 查看身份 → 夜晚自动倒计时 → 天亮）
- [ ] 第三步：后半程界面（投票、电脑投票、结算、再来一局）
- [ ] 后续：本地服务、扫码进房、多手机同步、更多角色
