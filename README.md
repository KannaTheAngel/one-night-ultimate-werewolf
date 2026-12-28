# 一夜狼人 · One Night Ultimate Werewolf

一个从零开始的 H5 项目：先把工程、开发和版本管理的基础打好，再一起讨论并实现玩法。

> 当前阶段：项目骨架已就绪，游戏规则与玩法尚未确定。

## 技术栈

- [Vite 8](https://vite.dev/)：开发服务器与构建
- [TypeScript 7](https://www.typescriptlang.org/)：带类型的 JavaScript
- 原生 HTML / CSS：移动端优先的占位首页

暂时保持轻量，不绑定 UI 框架；等玩法清晰后，再决定是否引入 Vue、React 等。

## 快速开始

环境要求：Node.js >= 22.12.0 和 npm。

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
| `npm run typecheck` | 只做 TypeScript 类型检查 |

## 目录结构

```text
one-night-ultimate-werewolf/
├─ public/
│  └─ favicon.svg          # 站点图标
├─ src/
│  ├─ main.ts              # 脚本入口（目前只加载样式）
│  └─ style.css            # 首页样式
├─ index.html              # 首页
├─ package.json            # 项目信息与脚本
├─ package-lock.json       # 锁定依赖版本（提交到 Git）
└─ tsconfig.json           # TypeScript 配置
```

## 版本管理

- 主分支为 `main`。
- `node_modules/`、`dist/` 是本地生成内容，已在 `.gitignore` 中忽略，不提交。
- `package.json` 与 `package-lock.json` 一起提交，保证依赖版本可复现。
- 提交信息尽量简短清楚，例如 `feat: 添加玩家卡片`、`docs: 更新规则说明`、`fix: 修复投票错误`。

```bash
git status
git add .
git commit -m "..."
git push
```

## 下一步

- [ ] 讨论“一夜狼人”的规则与目标体验
- [ ] 画出第一版页面流程
- [ ] 实现可玩的原型
