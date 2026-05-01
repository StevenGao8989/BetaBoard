# BetaBoard App Expo Demo

这是基于 `产品需求文档.md` 制作的 React Native + Expo App 原型。

当前版本已经接入仓库内的本地最小后端 API，不再只使用前端 mock。

## 包含页面

- 首页：附近岩馆、热门线路、推荐 Beta、推荐复盘。
- 线路页：线路信息、Beta 视频流、上传入口、AI 分析入口。
- 发布页：选择 Beta 分享或训练复盘。
- AI 复盘页：问题总结、时间轴、改进建议、对比 Beta。
- 我的页：复盘记录、成长趋势、收藏入口。

## 启动方式

先启动本地后端：

```bash
cd /Users/gaobingsong/Documents/BetaBoard
npm run backend
```

再启动 Expo：

```bash
cd /Users/gaobingsong/Documents/BetaBoard/betaboard-demo
npm install
npm run start
```

如果要在 iOS Simulator 中运行：

```bash
npm run ios
```

如果要在浏览器预览：

```bash
npm run web
```

也可以直接在仓库根目录执行：

```bash
cd /Users/gaobingsong/Documents/BetaBoard
npm run backend
npm run ios
```

## 已接入的本地 API

- `GET /health`
- `GET /api/home`
- `GET /api/routes`
- `GET /api/routes/:id/videos`
- `GET /api/routes/:id/review-report`
- `POST /api/uploads/review`
- `GET /api/review-jobs/:jobId`
- `GET /api/me`

## 最小上传流

训练复盘上传现在会走一条最小真实链路：

1. 在发布页选择“训练复盘”
2. 点击“上传视频并启动 AI 复盘”
3. 后端创建 review job
4. 状态依次推进为 `uploaded -> processing -> completed`
5. 复盘页轮询任务状态并在完成后显示结构化 AI 报告
