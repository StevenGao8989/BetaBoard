# BetaBoard 攀岩社区 App 技术架构设计方案

版本：v1.0  
依据：`产品需求文档.md` PRD v1.2  
目标：支撑“找线路 -> 看 Beta -> 去尝试 -> 上传视频 -> AI 复盘 -> 优化动作 -> 再尝试”的产品闭环。

---

## 1. 架构目标

### 1.1 产品目标映射

本产品不是普通视频社区，核心技术目标是把“内容消费”和“训练数据”区分开：

- Beta 视频：面向公开消费，强调可浏览、可收藏、可评论、可推荐。
- 训练复盘视频：面向个人训练，强调隐私、结构化分析、可追踪进步。
- AI 分析结果：必须结构化存储，不能只保存一段自然语言文本。
- 标准 Beta：每条线路至少需要一条高质量 Beta，作为 AI 对比基准。

### 1.2 架构原则

- 移动端优先：核心场景发生在岩馆内，上传、查看、复盘必须适配移动网络和短时使用。
- 视频与业务解耦：视频上传、转码、封面、AI 分析异步处理，避免阻塞主链路。
- AI 结果可解释：输出问题、时间点、关键帧、建议、对比 Beta，支持页面逐项展示。
- 隐私默认安全：训练复盘视频默认私密，仅用户自己可见，用户明确选择后才公开。
- 分阶段建设：P0 先完成岩馆、线路、视频、上传和基础分析任务流；P1 再增强 AI 复盘和成长系统。

---

## 2. 总体技术选型

### 2.1 推荐技术栈

| 层级 | 推荐方案 | 说明 |
| --- | --- | --- |
| 移动端 | React Native + Expo | 适合快速迭代 App，视频上传、相机、通知生态成熟 |
| Web 管理后台 | Next.js | 用于运营配置岩馆、线路、官方 Beta、审核内容 |
| API 服务 | NestJS / Node.js | 结构清晰，适合模块化拆分和异步任务编排 |
| 数据库 | PostgreSQL | 关系数据强，适合线路、视频、分析结果、成长记录 |
| 缓存 | Redis | 用于 Feed、任务状态、限流、热点数据 |
| 对象存储 | S3 兼容存储 / 阿里云 OSS / 腾讯云 COS | 存储原始视频、转码视频、封面、关键帧 |
| 消息队列 | BullMQ + Redis，后续可迁移 Kafka | MVP 简单可靠，支撑视频转码和 AI 分析异步任务 |
| 视频处理 | FFmpeg Worker | 生成封面、压缩、转码、抽帧 |
| AI 姿态识别 | MediaPipe / MoveNet / 自研模型服务 | MVP 先用成熟关键点模型，后续接入自研动作模型 |
| 搜索推荐 | PostgreSQL + Redis 起步，后续 Elasticsearch / 向量库 | MVP 先用规则推荐，P2 再做个性化推荐 |
| 埋点分析 | PostHog / 神策 / 自建事件表 | 追踪上传率、复盘触发率、二次复爬率、Beta 消费率 |

### 2.2 为什么不在 MVP 上微服务化

MVP 阶段建议采用“模块化单体 + 独立 Worker”的架构：

- API 服务保持一个代码仓库，按模块拆分边界。
- 视频处理 Worker 独立进程运行。
- AI 分析 Worker 独立进程运行。
- 数据库先共享 PostgreSQL，关键表按业务边界设计。

这样能降低早期部署、调试、数据一致性和跨服务调用成本。等 AI 任务量、视频量、推荐复杂度上来后，再把视频、AI、推荐拆成独立服务。

---

## 3. 系统总体架构

```text
┌────────────────────┐
│ React Native App    │
│ 用户端              │
└─────────┬──────────┘
          │ HTTPS
┌─────────▼──────────┐
│ API Gateway / BFF   │
│ 鉴权、聚合、限流     │
└─────────┬──────────┘
          │
┌─────────▼────────────────────────────────────┐
│ Backend Modular Monolith                     │
│                                              │
│ Auth Module                                  │
│ Gym & Route Module                           │
│ Video Module                                 │
│ AI Review Module                             │
│ Social Module                                │
│ Growth Module                                │
│ Payment Module                               │
│ Admin Module                                 │
└───────┬───────────────┬───────────────┬──────┘
        │               │               │
┌───────▼──────┐ ┌──────▼──────┐ ┌──────▼──────┐
│ PostgreSQL   │ │ Redis       │ │ Object Store │
│ 业务数据      │ │ 缓存/队列    │ │ 视频/图片     │
└──────────────┘ └──────┬──────┘ └──────┬──────┘
                        │               │
              ┌─────────▼────────┐      │
              │ Worker Cluster    │      │
              │ 转码/抽帧/AI分析   │◄─────┘
              └─────────┬────────┘
                        │
              ┌─────────▼────────┐
              │ AI Model Service  │
              │ 姿态识别/对比/建议 │
              └──────────────────┘
```

---

## 4. 端侧架构

### 4.1 App 模块

```text
App
├── 首页
│   ├── 附近岩馆
│   ├── 热门线路
│   ├── 推荐 Beta
│   └── 推荐复盘
├── 岩馆
│   ├── 岩馆详情
│   └── 线路列表
├── 线路
│   ├── 线路详情
│   ├── Beta 视频流
│   ├── 上传入口
│   └── AI 分析入口
├── 发布
│   ├── 视频选择/拍摄
│   ├── 上传类型选择
│   ├── 线路绑定
│   └── 标签填写
├── AI 分析结果
│   ├── 视频播放器
│   ├── 问题总结
│   ├── 时间轴
│   ├── 改进建议
│   └── 对比 Beta
└── 我的
    ├── 收藏
    ├── 上传记录
    └── 我的复盘
```

### 4.2 端侧关键能力

- 视频播放：支持 HLS/MP4 播放、封面、进度定位、时间轴标记。
- 视频上传：分片上传、断点续传、弱网重试、上传进度展示。
- 本地压缩：上传前可做轻量压缩，降低失败率和存储成本。
- 分析状态轮询：上传后展示 `pending / processing / completed / failed` 状态。
- 隐私控制：训练复盘视频默认 `private`，Beta 分享默认 `public`。
- 离线容错：上传失败时保留本地草稿和重试入口。

### 4.3 页面状态设计

| 页面 | 状态 |
| --- | --- |
| 线路页 | 无 Beta、已有 Beta、无官方 Beta、可上传、可分析 |
| 发布页 | 选择视频、上传中、转码中、可触发 AI、失败可重试 |
| 分析页 | 排队中、分析中、分析完成、分析失败、无对比 Beta |
| 我的复盘 | 无记录、有记录、趋势不足、趋势可展示 |

---

## 5. 后端模块设计

### 5.1 Auth Module

职责：

- 手机号、微信、Apple 登录。
- JWT / Refresh Token 管理。
- 用户基础资料、身高、攀岩水平、常去岩馆。
- 隐私设置。

核心表：

- `users`
- `user_profiles`
- `user_settings`

### 5.2 Gym & Route Module

职责：

- 岩馆信息管理。
- 线路管理。
- 线路难度、颜色、区域、有效期。
- 线路和标准 Beta 的绑定。

核心表：

- `gyms`
- `gym_walls`
- `routes`
- `route_versions`

说明：

- 攀岩线路会频繁更新，建议使用 `route_versions` 保存历史版本。
- 视频必须绑定具体线路版本，避免线路重置后视频语义失效。

### 5.3 Video Module

职责：

- 视频上传凭证生成。
- 视频元数据保存。
- 转码任务创建。
- 视频流、点赞、收藏、评论入口。
- Beta 与 Review 类型区分。

核心表：

- `videos`
- `video_assets`
- `video_tags`
- `video_interactions`

关键枚举：

```text
video_type:
  beta
  review

visibility:
  public
  private
  unlisted

processing_status:
  uploaded
  transcoding
  ready
  failed
```

### 5.4 AI Review Module

职责：

- 创建 AI 分析任务。
- 管理分析状态。
- 保存结构化分析结果。
- 绑定对比 Beta。
- 支撑分析结果页展示。

核心表：

- `ai_review_jobs`
- `ai_review_reports`
- `ai_review_issues`
- `ai_review_suggestions`
- `ai_review_timeline_events`
- `ai_review_keyframes`
- `ai_review_beta_comparisons`

### 5.5 Social Module

职责：

- 点赞。
- 收藏。
- 评论。
- 评论引用 AI 分析问题或建议。

核心表：

- `likes`
- `favorites`
- `comments`
- `comment_references`

### 5.6 Growth Module

职责：

- 我的复盘记录。
- 分析次数统计。
- 完成率变化。
- 动作问题趋势。
- 二次复爬记录。

核心表：

- `user_review_stats`
- `user_route_attempts`
- `user_growth_snapshots`

### 5.7 Payment Module

职责：

- AI 复盘免费/付费权益。
- 深度分析购买。
- 教练转化订单。
- 后续训练计划订阅。

MVP 可以先预留模块和表结构，不必首期接入完整支付。

核心表：

- `entitlements`
- `orders`
- `payment_transactions`

---

## 6. 核心数据模型

### 6.1 视频表

```sql
CREATE TABLE videos (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  gym_id UUID NOT NULL,
  route_id UUID NOT NULL,
  route_version_id UUID NOT NULL,
  type VARCHAR(16) NOT NULL, -- beta / review
  visibility VARCHAR(16) NOT NULL DEFAULT 'private',
  title TEXT,
  description TEXT,
  is_completed BOOLEAN,
  is_official_recommended BOOLEAN NOT NULL DEFAULT false,
  is_ai_comparison_source BOOLEAN NOT NULL DEFAULT false,
  height_tag_cm INT,
  style_tags TEXT[] NOT NULL DEFAULT '{}',
  processing_status VARCHAR(32) NOT NULL DEFAULT 'uploaded',
  duration_ms INT,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  updated_at TIMESTAMP NOT NULL DEFAULT now()
);
```

设计要点：

- `type=beta` 时，`is_completed` 必填。
- `type=review` 时，`is_completed` 可为空。
- `is_ai_comparison_source=true` 的视频必须是高质量 Beta。
- `visibility` 控制内容是否能出现在公共 Feed。

### 6.2 视频资源表

```sql
CREATE TABLE video_assets (
  id UUID PRIMARY KEY,
  video_id UUID NOT NULL,
  asset_type VARCHAR(32) NOT NULL, -- original / mp4_720p / hls / cover / keyframe
  storage_key TEXT NOT NULL,
  mime_type TEXT,
  width INT,
  height INT,
  size_bytes BIGINT,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
```

### 6.3 AI 分析任务表

```sql
CREATE TABLE ai_review_jobs (
  id UUID PRIMARY KEY,
  video_id UUID NOT NULL,
  user_id UUID NOT NULL,
  status VARCHAR(32) NOT NULL, -- queued / processing / completed / failed
  job_type VARCHAR(32) NOT NULL, -- basic / deep / beta_comparison
  error_code TEXT,
  error_message TEXT,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
```

### 6.4 AI 分析报告表

```sql
CREATE TABLE ai_review_reports (
  id UUID PRIMARY KEY,
  job_id UUID NOT NULL,
  video_id UUID NOT NULL,
  user_id UUID NOT NULL,
  comparison_beta_video_id UUID,
  overall_score NUMERIC(5,2),
  summary TEXT,
  model_version TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
```

### 6.5 AI 问题表

```sql
CREATE TABLE ai_review_issues (
  id UUID PRIMARY KEY,
  report_id UUID NOT NULL,
  issue_type VARCHAR(64) NOT NULL,
  severity VARCHAR(16) NOT NULL, -- low / medium / high
  phase VARCHAR(32), -- start / middle / top
  start_ms INT,
  end_ms INT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
```

示例 `issue_type`：

- `unused_foothold`
- `overpulling`
- `excessive_swing`
- `route_deviation`
- `center_of_mass_unstable`

### 6.6 AI 建议表

```sql
CREATE TABLE ai_review_suggestions (
  id UUID PRIMARY KEY,
  report_id UUID NOT NULL,
  issue_id UUID,
  priority INT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  drill_type VARCHAR(64),
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
```

### 6.7 时间轴事件表

```sql
CREATE TABLE ai_review_timeline_events (
  id UUID PRIMARY KEY,
  report_id UUID NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  start_ms INT NOT NULL,
  end_ms INT,
  label TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
```

### 6.8 成长记录表

```sql
CREATE TABLE user_route_attempts (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  route_id UUID NOT NULL,
  route_version_id UUID NOT NULL,
  video_id UUID,
  ai_review_report_id UUID,
  is_completed BOOLEAN,
  attempt_at TIMESTAMP NOT NULL DEFAULT now()
);
```

---

## 7. 核心业务流程

### 7.1 上传 Beta 视频

```text
用户选择上传类型 Beta
  -> 选择岩馆和线路
  -> 填写是否完成、身高/风格标签
  -> App 请求上传凭证
  -> 视频直传对象存储
  -> App 通知 API 创建 video
  -> API 创建转码任务
  -> Worker 转码、生成封面
  -> 视频状态 ready
  -> 进入线路页 Beta 流
```

校验规则：

- Beta 必须绑定线路。
- Beta 必须填写是否完成。
- 官方推荐 Beta 只能由运营或认证用户设置。
- AI 对比源 Beta 需要满足清晰度、完整度、线路匹配等审核条件。

### 7.2 上传训练复盘视频

```text
用户选择上传类型 Review
  -> 选择岩馆和线路
  -> 可选填写是否完成
  -> 默认 private
  -> 上传视频
  -> 创建 video
  -> 创建转码任务
  -> 创建 AI 分析任务
  -> 分析页展示排队/处理中
  -> Worker 生成结构化报告
  -> App 展示分析结果
```

校验规则：

- Review 默认不进入公共 Feed。
- 用户可以手动公开，但公开不等于自动作为 Beta。
- AI 任务失败后保留视频，并允许重新分析。

### 7.3 从视频卡片触发 AI 分析

```text
用户点击 AI 分析
  -> 检查视频权限
  -> 检查权益和次数
  -> 查找线路标准 Beta
  -> 创建 AI job
  -> 返回 job_id
  -> App 进入分析状态页
```

### 7.4 查看分析报告

```text
App 请求 report
  -> API 校验报告归属和可见性
  -> 聚合问题、建议、时间轴、关键帧、对比 Beta
  -> 返回结构化 JSON
  -> App 渲染播放器标注和报告模块
```

---

## 8. AI 分析流水线

### 8.1 任务阶段

```text
1. 视频预处理
   - 获取转码后视频
   - 标准化帧率和分辨率
   - 抽取关键帧

2. 阶段切分
   - 起手
   - 中段
   - 顶部

3. 姿态识别
   - 人体关键点
   - 手脚位置
   - 身体重心轨迹

4. 线路与 Beta 对齐
   - 匹配同一线路的标准 Beta
   - 对齐动作阶段
   - 比较手脚路径和身体轨迹

5. 问题检测
   - 未用脚点
   - 上肢过度发力
   - 身体摆动过大
   - 动作路径偏差

6. 建议生成
   - 生成 3-5 条结构化建议
   - 关联问题和时间点
   - 标记优先级

7. 结果落库
   - report
   - issues
   - suggestions
   - timeline_events
   - keyframes
```

### 8.2 AI 输出结构

```json
{
  "report": {
    "summary": "整体动作中段摆动较明显，右脚使用不足。",
    "comparisonBetaVideoId": "uuid",
    "overallScore": 72.5,
    "modelVersion": "pose-review-v0.1"
  },
  "issues": [
    {
      "type": "unused_foothold",
      "severity": "medium",
      "phase": "middle",
      "startMs": 12400,
      "endMs": 16800,
      "title": "中段右脚点使用不足",
      "description": "右脚未及时踩到辅助脚点，导致身体重心外移。",
      "evidence": {
        "centerOfMassShift": 0.31,
        "footContactConfidence": 0.82
      }
    }
  ],
  "suggestions": [
    {
      "priority": 1,
      "issueType": "unused_foothold",
      "title": "先建立右脚支撑再发力",
      "content": "到达中段大点前，先把右脚踩实，再移动左手，减少身体摆动。",
      "drillType": "footwork"
    }
  ],
  "timelineEvents": [
    {
      "eventType": "issue",
      "startMs": 12400,
      "endMs": 16800,
      "label": "右脚点使用不足"
    }
  ]
}
```

### 8.3 AI 准确性策略

PRD 中最大风险是“AI 不准导致用户流失”，因此产品表达和技术输出都要避免绝对判断：

- 使用“可能”“建议关注”“与标准 Beta 相比”。
- 优先展示对比差异，少给绝对结论。
- 报告保留置信度字段，低置信度问题不展示或弱展示。
- 每条建议都绑定证据，例如时间点、关键帧、轨迹差异。
- 支持用户反馈“有用 / 不准确”，反哺模型评估。

---

## 9. API 设计

### 9.1 岩馆与线路

```text
GET    /gyms/nearby
GET    /gyms/:gymId
GET    /gyms/:gymId/routes
GET    /routes/:routeId
GET    /routes/:routeId/videos
GET    /routes/:routeId/official-beta
```

### 9.2 视频

```text
POST   /videos/upload-token
POST   /videos
GET    /videos/:videoId
PATCH  /videos/:videoId
DELETE /videos/:videoId
POST   /videos/:videoId/like
POST   /videos/:videoId/favorite
GET    /videos/:videoId/comments
POST   /videos/:videoId/comments
```

### 9.3 AI 复盘

```text
POST   /ai-reviews
GET    /ai-reviews/jobs/:jobId
GET    /ai-reviews/videos/:videoId/latest
GET    /ai-reviews/reports/:reportId
POST   /ai-reviews/reports/:reportId/feedback
```

创建 AI 分析请求：

```json
{
  "videoId": "uuid",
  "jobType": "basic",
  "comparisonBetaVideoId": "uuid"
}
```

报告返回结构：

```json
{
  "report": {},
  "issues": [],
  "suggestions": [],
  "timelineEvents": [],
  "keyframes": [],
  "comparisonBeta": {}
}
```

### 9.4 我的成长

```text
GET /me/review-records
GET /me/growth/summary
GET /me/growth/routes/:routeId
```

---

## 10. 权限与隐私

### 10.1 内容可见性

| 内容 | 默认可见性 | 说明 |
| --- | --- | --- |
| Beta 视频 | public | 用户分享成功 Beta，进入线路视频流 |
| Review 视频 | private | 训练复盘默认仅自己可见 |
| AI 报告 | private | 默认仅视频所有者可见 |
| 官方推荐 Beta | public | 由运营或认证教练设置 |

### 10.2 权限规则

- 用户只能查看自己的私密 Review 和 AI 报告。
- 公共 Beta 可被所有用户浏览。
- AI 报告引用到评论时，只展示用户主动引用的片段。
- 删除视频时，AI 报告、关键帧和对象存储资源需要进入软删除和异步清理流程。
- 运营后台可审核公开内容，但不能无理由查看用户私密复盘，需保留审计日志。

---

## 11. 推荐与增长

### 11.1 MVP 推荐策略

MVP 不建议直接做复杂个性化模型，先用规则推荐：

- 同线路官方 Beta 优先。
- 同身高区间 Beta 优先。
- 同风格标签 Beta 优先。
- 用户收藏/观看较多的线路类型优先。
- AI 报告中出现的问题对应训练建议和 Beta。

### 11.2 P2 个性化推荐

后续可以引入推荐特征：

- 用户身高。
- 历史失败线路。
- 常见 AI 问题类型。
- 完成率变化。
- 收藏和完播行为。
- 同线路不同 Beta 的消费和反馈。

推荐目标：

- 最适合当前问题的 Beta。
- 最适合当前水平的线路。
- 最适合改进弱项的训练内容。

---

## 12. 埋点与指标

### 12.1 核心指标

| 指标 | 事件 |
| --- | --- |
| 上传率 | `video_upload_started`, `video_upload_completed` |
| 复盘触发率 | `ai_review_requested` |
| 二次复爬率 | `route_reattempt_logged`, `ai_report_viewed` |
| Beta 消费率 | `beta_video_played`, `beta_video_completed` |

### 12.2 关键事件

```text
route_viewed
beta_video_played
video_upload_started
video_upload_completed
ai_review_requested
ai_review_completed
ai_report_viewed
ai_suggestion_clicked
route_reattempt_logged
video_privacy_changed
```

### 12.3 二次复爬率计算

```text
二次复爬率 =
  看过 AI 报告后 7 天内再次上传同线路视频或记录尝试的用户数
  /
  看过 AI 报告的用户数
```

---

## 13. 管理后台

### 13.1 后台功能

- 岩馆管理。
- 线路管理。
- 线路版本管理。
- 官方推荐 Beta 设置。
- AI 对比源 Beta 设置。
- 视频审核。
- 评论审核。
- AI 分析失败任务查看。
- 用户反馈查看。

### 13.2 运营关键动作

- 每条线路至少配置一条高质量 Beta。
- 对热门线路补充不同身高、不同风格 Beta。
- 标记适合作为 AI 对比源的视频。
- 处理用户反馈的“不准确”AI 报告。

---

## 14. 部署架构

### 14.1 MVP 部署

```text
Cloud
├── API Service
├── Worker Service
│   ├── Transcode Worker
│   └── AI Review Worker
├── PostgreSQL
├── Redis
├── Object Storage
├── CDN
└── Admin Web
```

### 14.2 视频链路

```text
App
  -> 获取上传凭证
  -> 直传对象存储
  -> API 保存元数据
  -> Worker 转码
  -> CDN 分发
  -> App 播放
```

### 14.3 AI 链路

```text
API 创建任务
  -> Redis Queue
  -> AI Worker 拉取任务
  -> 读取对象存储视频
  -> 调用模型服务
  -> 写入结构化结果
  -> 推送状态通知
```

---

## 15. 可观测性与稳定性

### 15.1 日志

- API 请求日志。
- 上传回调日志。
- 转码任务日志。
- AI 任务阶段日志。
- 模型版本和输入输出摘要。

### 15.2 告警

- 视频上传失败率过高。
- 转码队列积压。
- AI 队列积压。
- AI 任务失败率过高。
- 对象存储访问异常。
- 数据库慢查询。

### 15.3 幂等设计

- `POST /videos` 使用上传会话 ID 防止重复创建。
- AI 任务按 `video_id + job_type + model_version` 做幂等控制。
- 转码任务重复执行时覆盖同类型 `video_assets`，不重复生成多份无效资源。

---

## 16. 分阶段落地计划

### 16.1 P0：内容与上传闭环

目标：用户能找线路、看 Beta、上传 Beta 或 Review。

范围：

- 用户登录。
- 岩馆和线路。
- 视频上传、转码、播放。
- Beta / Review 类型区分。
- 线路页 Beta 流。
- 收藏、点赞、评论基础版。
- 后台配置官方 Beta。

不做：

- 复杂个性化推荐。
- 深度 AI 对比。
- 付费系统完整闭环。

### 16.2 P1：AI 复盘闭环

目标：用户上传训练视频后获得结构化 AI 报告。

范围：

- AI 分析任务。
- 基础姿态识别。
- 阶段切分。
- 问题检测。
- 结构化报告。
- 分析结果页。
- 我的复盘记录。
- AI 反馈机制。

### 16.3 P2：增长与商业化

目标：提升留存和付费转化。

范围：

- 深度分析付费。
- Beta 对比付费能力。
- 个性化 Beta 推荐。
- 教练转化。
- 训练计划。
- 拍照识别线路。

---

## 17. 主要技术风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| AI 分析不准 | 用户失去信任 | 用对比表达，保留置信度，支持反馈，不做绝对判断 |
| 用户不愿上传失败视频 | 复盘数据不足 | 默认私密，突出训练模式，弱化社交曝光 |
| 视频成本过高 | 存储和带宽压力 | 上传压缩、分辨率分级、CDN、生命周期清理 |
| 标准 Beta 不足 | AI 对比价值下降 | 后台运营强制每条线路配置高质量 Beta |
| 岩馆线路变化频繁 | 视频和线路错配 | 引入 `route_versions` |
| 异步任务积压 | 分析体验差 | 队列监控、任务优先级、付费任务优先处理 |

---

## 18. MVP 验收标准

### 18.1 用户链路

- 用户可以查看岩馆和线路。
- 用户可以在线路页播放 Beta。
- 用户可以上传 Beta 视频。
- 用户可以上传训练复盘视频。
- Review 视频默认私密。
- 上传后可以看到转码和分析状态。
- 分析完成后可以查看结构化报告。

### 18.2 运营链路

- 运营可以创建岩馆、线路和线路版本。
- 运营可以设置官方推荐 Beta。
- 运营可以设置 AI 对比源 Beta。
- 运营可以查看 AI 失败任务。

### 18.3 数据链路

- 视频类型、线路 ID、用户 ID、完成状态被正确保存。
- AI 问题、建议、时间点、关键帧、对比 Beta ID 被结构化保存。
- 核心埋点能计算上传率、复盘触发率、二次复爬率和 Beta 消费率。

---

## 19. 结论

建议采用“React Native App + NestJS 模块化单体 + PostgreSQL + Redis Queue + 对象存储 + AI Worker”的架构。

首期重点不是追求复杂 AI，而是把视频上传、线路绑定、标准 Beta、结构化 AI 报告这四个基础打稳。只要这四件事成立，产品闭环就能从“看别人怎么爬”升级为“看懂自己哪里爬错”，后续再叠加付费、教练转化和个性化推荐。
