# BayHaul Junk Removal — 开发 PRD

> 对应 Notion 文档 [AI Junk Removal PRD - Presentation](https://beneficial-grin-600.notion.site/AI-Junk-Removal-PRD-Presentation-3aefec80bad881b5a007fdb6ddc59bbd)（产品口径以 Notion 为准），本文补充落地到 Momen 项目 `6oZnxYOYZjm` 和前端 `frontend-v2/` 的实现细节。所有后端事实均从 Momen 项目 schema 中读出，与运行中的配置一致。
>
> 注意：这是**第二版**。第一版后端（Momen 项目 `k5PBKyGyP5E`，价格区间 + 多图 + GEO_POINT + 7 个 Action Flow）已废弃，对应的 `frontend/` 目录已删除，现在只有 `frontend-v2/`。

## 1. 产品概述

用户在网页上填写垃圾清运需求（文字描述 + **一张**照片），AI 给出**单一预估价格和识别出的物品清单**。用户确认价格后选择上门日期/时间段和地址提交，系统在提交这一步**计算清运公司仓库到用户地址的车程距离/时间**。请求进入公司 Dashboard，员工可查看全部请求详情并接单/拒单（可写备注）。用户端能看到请求状态变化，拒单后可在原请求上改约重提。系统只服务一家清运公司（BayHaul Junk Removal），不做多租户设计，不做在线支付。

**技术架构**：
- 后端：Momen 项目 `6oZnxYOYZjm`。1 张业务表 + 4 个 Action Flow + 1 个 AI Agent + 1 个第三方 API。
- 前端：React 19 + Vite，部署在 Vercel（项目 `bayhaul-junk-removal`）。用户端和公司 Dashboard 是同一个应用里的两套路由，按角色区分访问权限。
- 距离计算：OSRM（开源路线规划，免费无需 Key），**后端**调用；地理编码 Nominatim（OpenStreetMap，免费无需 Key），**前端浏览器**调用。

**公司常量**（不建表，直接硬编码）：
- BayHaul Junk Removal，仓库地址 1400 Fairway Drive, San Leandro, CA 94577
- 仓库坐标 `latitude 37.7057984 / longitude -122.1627950`（OSRM 路线永远从这里出发）
- 营业时间：周一至周五 10:00–19:00 太平洋时间
- 9 个固定 1 小时时段：`10-11` `11-12` `12-1` `1-2` `2-3` `3-4` `4-5` `5-6` `6-7`（写死在前端 `TIME_SLOTS` 常量里，后端不建 slot 表）

## 2. 用户流程

```
【用户端】
1. 用户用用户名/邮箱 + 密码注册或登录
2. 创建请求：填写文字描述 + 上传一张照片 → status = quoted
3. 触发 AI 报价（异步），AI 同时分析文字和照片，写回 price_usd + detected_items，状态仍为 quoted
4. 用户选择上门日期、时间段、地址；前端先用 Nominatim 把地址转成经纬度，
   连同地址一起提交 Book Pickup，后端算出仓库到该地址的车程距离/时间 → status = scheduled
5. 用户端查看请求状态（quoted / scheduled / accepted / declined），页面轮询刷新
6. 若被拒（declined），用户可在同一请求上改日期/时间/地址重新提交，走同一个 Book Pickup → 回到 scheduled

【公司 Dashboard】
1. 员工用固定账号登录
2. 请求列表可按状态筛选，展示客户信息、照片、AI 报价、上门时间段、车程距离/时间
3. 打开详情后接单（accept）或拒单（decline），两者都可选填备注；不重新计算距离
```

### 2.1 角色与权限（RBAC，`account` 表里没有 role 字段）

项目里共 3 个角色，实际授权如下：

| 角色 | 表权限 | 可调用的 Action Flow |
|---|---|---|
| **Anonymous User** | 所有表全部关闭（select/insert/update/delete/count/aggregate 全 false） | 无 |
| **Logged-in User** | `account`：只读/只改自己那一行（带行级条件）；`removal_request`：只 select，带行级条件（只能读 `customer` 是自己的行），**不能直接写** | Create BayHaul Request、Estimate BayHaul Price、Book BayHaul Pickup |
| **BayHaul Staff** | `account`：可读全部账号的 id/username/profile_image/phone_number/email/created_at；`removal_request`：可读**全部行全部列**（无行级条件）+ count/aggregate，**不能直接写** | Decide BayHaul Request |

关键点：
- 两个登录角色对 `removal_request` 都**没有 insert/update/delete 权限**，所有写入只能通过 Action Flow。
- 两个角色的 `zAiPermission` 和 `apiPermission` 都是 `allowAll: false` 且列表为空 —— 前端**无法**直接调 AI Agent 或 OSRM，只能通过 Action Flow 间接触发。
- 员工账号是直接以数据形式建好并授予 `BayHaul Staff` 角色的，**没有**建"授予角色"的 Action Flow（这点和第一版不同）。
- 演示账号的邮箱/密码在 Notion 文档里是占位符 `your_staff_email` / `your_staff_password`，实际值不落在文档里。

## 3. 数据模型（Momen）

只新建了 **1 张业务表**。`conversation` / `message` / `tool_usage_record` / `message_content` 是加 AI Agent 时平台自动建的会话表，不是业务表。

**account**（Momen 内置，10 列）：`username`、`password`、`profile_image`、`oauth2_user_info_map`、`cancelled`，扩展字段 `phone_number`、`email`（运行时字段名 `fz_phone_number` / `fz_email`）。

**removal_request**（17 列，`ONE_TO_MANY` 关联 `account`；关系字段在本表叫 `customer`，列名 `customer_id`）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `description` | TEXT | 用户文字描述 |
| `photo` | IMAGE | **单张**照片（不是子表） |
| `price_usd` | DECIMAL | AI 给的**单一**价格，不是区间 |
| `detected_items` | TEXT | AI 写的可读物品清单（纯文本，不是 JSON） |
| `pickup_address` | TEXT | 上门地址 |
| `pickup_latitude` / `pickup_longitude` | DECIMAL | 上门坐标，**两个数字列，不用 GEO_POINT** |
| `pickup_date` | DATE | 上门日期 |
| `time_slot` | TEXT | 9 个固定时段之一 |
| `status` | TEXT | 默认值 `"quoted"`，只有四个取值 |
| `driving_distance_miles` / `driving_duration_minutes` | DECIMAL | 车程英里 / 分钟 |
| `staff_note` | TEXT | 员工备注 |

状态机（每一步的状态前置条件都写在对应 Action Flow 的 update 过滤条件里）：

```
quoted（创建请求；AI 报价写入后仍是 quoted）
  → scheduled（Book Pickup，前置条件 status IN (quoted, declined)，同时算好车程）
    → accepted（Decide，decision = accept）
    → declined（Decide，decision != accept）
      → scheduled（改约：再次调用同一个 Book Pickup，重新算车程）
```

注意 **没有单独的 Resubmit flow**：改约走的就是 Book Pickup，它的过滤条件是 `id = request_id AND status IN ('quoted','declined')`。

## 4. 业务逻辑（Action Flow，共 4 个）

### 4.1 Create BayHaul Request — `f8bc56a5-80ef-435e-99eb-3bad9586b8c8`（同步）
- 输入：`description` (TEXT)、`photo` (IMAGE)；输出：`request_id`
- 节点：`Get current account id`（Template Code `XmXk1me8OmD`）→ `Insert removal request`
- 插入 `description`、`photo`、`customer_id`，`status` 走列默认值 `quoted`，其余字段留空

### 4.2 Estimate BayHaul Price — `fcb19f7c-a3b2-4943-8d1a-37f7e0f7bc32`（**异步**）
- 输入：`request_id` (BIGINT)
- 节点：`Query the request`（limit 1）→ `Run price estimator`（AI_CREATE_CONVERSATION，agent `d9tmc3p6t`）→ `Save price and detected items`（update）
- 把该请求的 `description` 和 `photo` 一起喂给 Agent，结构化输出写回 `price_usd`、`detected_items`；状态保持 `quoted`
- 因为是异步 flow，前端拿到的是 task id 而不是结果，需要轮询行数据（见 §6）

### 4.3 Book BayHaul Pickup — `2337598b-4c9d-4e16-b095-6b2938a7d4e7`（同步）
- 输入：`request_id` (BIGINT)、`pickup_date` (DATE)、`time_slot` (TEXT)、`pickup_address` (TEXT)、`pickup_latitude` (DECIMAL)、`pickup_longitude` (DECIMAL)
- 节点：`Calculate drive from warehouse`（Run Code）→ `Save booking and drive time`（update）
- update 过滤条件：`id = request_id` **AND** `status IN ('quoted','declined')` —— 用 `split("quoted,declined", ",")` 公式生成数组配 `_in`
- 写入预约四件套 + 坐标 + `driving_distance_miles` / `driving_duration_minutes`，`status` 置为 `scheduled`
- **这是全项目唯一计算车程的地方**，接单/拒单不会重算

### 4.4 Decide BayHaul Request — `51d7a190-3ef2-44b6-874e-9fd175cdc4cf`（同步）
- 输入：`request_id` (BIGINT)、`decision` (TEXT)、`staff_note` (TEXT)
- 单个 update 节点，过滤条件：`id = request_id AND status = 'scheduled'`
- `status` 用条件绑定：`decision == "accept"` → `accepted`，否则（兜底分支）→ `declined`；同时写 `staff_note`
- 只有 `BayHaul Staff` 角色能调用

### 4.5 距离计算为什么用 Run Code 节点

`Calculate drive from warehouse` 是一个 37 行的 Run Code 节点，用 `context.callThirdPartyApi('vmhcoohol', { coordinates })` 直接调 OSRM，而不是用可视化的 Call API 节点。原因是 OSRM 返回 `{routes: [{distance, duration}]}` 这种"数组套对象"结构，把它作为下游节点的输入绑定过去时，运行时收到的是 `[{}]` —— 数组还在，对象是空的，配置好的子字段全部丢失（第一版项目里复现过）。API 本身仍然注册为 Momen 的 Third-Party API（后台可见、可复用配置），只是调用方式换成了 Run Code。

节点逻辑：
1. 硬编码仓库坐标 `WAREHOUSE = '-122.1627950,37.7057984'`
2. 读入参 `pickup_latitude` / `pickup_longitude`（`context.getArg` 失败时回退到 `args[name]`），缺一个就抛 `Missing pickup coordinates`
3. 拼 `coordinates = WAREHOUSE + ';' + lon + ',' + lat`，调 TPA
4. 返回值做防御性解包：字符串就 `JSON.parse`，没有 `routes` 但有 `data` 就下钻一层
5. `routes` 空则抛 `OSRM returned no route`
6. 输出两个命名返回值：`distance_miles = round(meters / 1609.344, 1)`、`duration_minutes = round(seconds / 60)`

## 5. AI Agent 与第三方 API

### 5.1 BayHaul Price Estimator（ZAI `d9tmc3p6t`）

| 项 | 值 |
|---|---|
| 模型 | `gemini-3.6-flash`（namespace `functorz`） |
| temperature | 0 |
| maxRound | 10 |
| imageInputQuality | HIGH |
| 输入参数 | `description` (TEXT)、`photo` (IMAGE，**标量，不是数组**) |
| 输出 | 结构化（custom type `tra51k9p3`），maxTokenSize 10000 |

结构化输出两个字段：
- `price_usd` (DECIMAL, required) —— 单一 all-in 报价，纯数字无货币符号
- `detected_items` (STRING, required) —— 每行一条的纯文本清单：物品类型、大致数量、粗略体积（立方码）

System prompt 要点：把自己定位成 BayHaul 的报价员；**照片是首要证据**，用户描述常常简短含糊，不能只看文字；输出物品清单 + 一个价格。内置湾区价格锚点：起步价约 $95，1/4 车约 $175，半车约 $350，3/4 车约 $500，满车约 $650；床垫/家电/钢琴/按摩浴缸/建筑垃圾加收附加费。明确要求**只返回一个数字，不返回区间**，且**永不拒答、永不反问**，照片不清楚也要给出最佳专业估计。

没有配 dbContexts / tpaContexts / knowledgeBase / tools —— Agent 只看传进去的这两个入参。

### 5.2 OSRM Driving Route（TPA `vmhcoohol`）

```
GET http://router.project-osrm.org/route/v1/driving/{coordinates}
```
- 唯一参数 `coordinates`（TEXT，PATH 位置，required），格式 `lon1,lat1;lon2,lat2`
- 成功响应结构已声明：`code` (TEXT)、`routes` (ARRAY of OBJECT，子字段 `distance` DECIMAL、`duration` DECIMAL)
- 免费公共 demo server，无需 Key

**Nominatim 不是后端的 TPA** —— 项目里只注册了 OSRM 这一个第三方 API。地理编码完全在前端浏览器里做（见 §6）。

## 6. 前端（`frontend-v2/`）

React 19 + Vite 8，`react-router-dom` 7 做路由，`spark-md5` 做图片上传的 MD5 计算，直接调用 Momen 运行时 GraphQL API（`https://villa.momen.app/zero/6oZnxYOYZjm/api/graphql-v2`，不经过 BFF），鉴权用 `authenticateWithUsername` 拿到的 JWT 存 `localStorage`（key `bayhaul.token` / `bayhaul.account`）。

**核心实现点**（都在 `src/lib/api.js`）：

- **Action Flow 调用**：同步 flow 用 `fz_invoke_action_flow(actionFlowId, versionId: 0, args)`；异步的 Estimate 用 `fz_create_action_flow_task(...)`。
- **异步报价靠轮询**：`estimatePrice()` 起 task 后每 2s 拉一次该行，直到 `price_usd` 非空，最多 45 次（90s）；没走运行时 WebSocket 订阅。典型等待 10–20 秒。
- **图片上传**：`imagePresignedUrl(imgMd5Base64, imageSuffix, acl: PRIVATE)` 拿预签名 URL → `PUT` 原文件 → 留下 `imageId`。MD5 要的是 **raw 128-bit digest 再 base64**（`SparkMD5.ArrayBuffer.hash(buffer, true)` + `btoa`），不是 hex。支持 JPEG/PNG/WEBP/GIF。
- **地理编码在浏览器**：`geocodeAddress()` 直接 `fetch` Nominatim。代码里带了描述性 `User-Agent`，但**浏览器会丢掉这个 header**、发自己的 UA —— Nominatim 接受这种情况，header 保留只是为了符合它的使用条款要求。
- **角色判断**：登录返回的 `account.permissionRoles` 里是否包含 `"BayHaul Staff"`。

| 路径 | 页面 | 权限 |
|---|---|---|
| `/` | 营销首页（价值主张 + How it works + CTA） | 公开 |
| `/login` | 用户登录/注册 | 公开 |
| `/requests` | 我的请求列表 | 需登录 |
| `/new` | 新建请求（描述 + 一张照片） | 需登录 |
| `/requests/:id` | 请求详情 / 报价 / 预约 / 改约 | 需登录 |
| `/staff/login` | 员工登录（同 Login 组件的 `staffMode`） | 公开 |
| `/staff` | 全部请求列表，按状态筛选 | 需 BayHaul Staff 角色 |
| `/staff/requests/:id` | 请求详情 + 接单/拒单 | 需 BayHaul Staff 角色 |

前端路由守卫（`RequireAuth` / `RequireStaff`）只是体验层：真正的拦截在后端的行级权限和 Action Flow 白名单上 —— 客户硬闯 `/staff` 只会看到空列表，调 `Decide` 直接 403。

视觉设计：浅绿色 + 柔和粉彩色为主色调，圆角药丸按钮、柔和卡片阴影，全站用垃圾清运相关 emoji 做点缀；首页是带价值主张说明的营销页，不是登录框。

部署：Vercel，项目名 `bayhaul-junk-removal`，生产域名 `https://bayhaul-junk-removal.vercel.app`；`vercel.json` 做 SPA fallback rewrite（所有路径 rewrite 到 `index.html`），否则直接刷新 `/requests/3` 这类子路径会 404。

## 7. 搭建 Prompt

后端和前端的自然语言搭建 Prompt 见 `PRD-presentation.md` §5，以 Notion 文档为准，此处不重复。
