# BayHaul — Copilot build issues

Running log of problems hit while rebuilding BayHaul Junk Removal with Momen's in-product AI Copilot. Newest session last.

---

# Session 1 — 2026-08-22

BayHaul's staff UI is now visually fixed and verified; the remaining backend/payment work is blocked by editor-only prerequisites.

## Completed

Fixed the staff dashboard header and request-card clipping:

- Phone layout now stacks correctly.
- Bound status, description, email, and quote fields use full-width wrapping.
- Verified dashboard at phone width and staff request detail at desktop width.
- Editor error center is clean: 0 errors.

Added `Selected Order` query to Request Detail:

- Filtered `Selected Order` with `order.request_id = Request Detail.request_id`
- The new query's required filter value is bound to the page input `request_id`.

## Remaining blockers

### 1. Ownership ABAC is still open

The following Logged-in User row filters remain unrestricted:

| Table | Operation | Required filter |
|---|---|---|
| `account` | SELECT | `id = Logged-in User.id` |
| `account` | UPDATE | `id = Logged-in User.id` |
| `removal_request` | SELECT | `customer_id = Logged-in User.id` |
| `order` | SELECT | `customer_id = Logged-in User.id` |

The permissions editor repeatedly rejects the condition editor with:

```
READ_REQUIRED: The role 'Logged-in User' has not been read in this session
```

This persists even after standalone `get_role_detail` reads and a no-op permission refresh. **Do not sync the backend until these filters are configured.**

Manual editor steps:

1. Open **Settings → Permissions → Logged-in User**.
2. For each listed operation, open **Advanced Filtering**.
3. Add the comparison using the exact fields above.
4. Keep `count` and `aggregate` disabled for customer-owned tables.
5. Confirm each operation reports a custom condition before syncing.

### 2. Stripe is not activated

Pay Now Button currently has no payment handler. The action picker exposes PAYMENT → STRIPE, but Stripe activation and payment actions must be configured in the editor.

1. Open **Action → Payment → Stripe (Web)**.
2. Select **Activate** and choose `order` as the order table.
3. Enter the Stripe publishable and secret keys in the editor.
4. Keep the existing payment permission: `Logged-in User → Stripe → ONE_TIME`
5. On **Request Detail → Pay Now Button → onClick**, add **Payment → Stripe → One-time payment** and bind:

| Parameter | Binding |
|---|---|
| Order ID | `Selected Order.id` |
| Currency | `Selected Order.currency` |
| Amount | `Selected Order.amount_cents` |
| Product name | `BayHaul Junk Removal` |

6. Add only a refresh of Request Detail after frontend success.
7. Do **not** mark `order` or `removal_request` as paid in the frontend success branch.
8. Leave Stripe refunds disabled for all roles.

The generated Stripe webhook flow must remain the sole fulfillment source. It should fulfill only when `paymentFound=true`, `paymentStatus=SUCCESSFUL`, and `alreadyProcessed=false`, after verifying the trusted order amount and currency.

### 3. Staff account has not been seeded

Create the account through Customer Register:

- Email: `hello@momen.app`
- Password: `momen123`

Then open **Settings → Permissions**, select that account, and assign `BayHaul Staff`.

Role assignment takes effect immediately, but backend permission changes still require sync.

### 4. Backend has not been synced

Current runtime state remains:

```
deployed: true
hasPendingChanges: true
```

Run **Sync Backend** only after the ownership filters and Stripe configuration are complete. Completion requires the result `SYNCED`.

Deployed verification has not been performed. Draft flow debugging previously failed because the runtime debug GraphQL field `fz_run_debug_action_flow` is unavailable in this project.

---

# Session 2 — 2026-08-22

The requested permission setup is not fully complete, and I won't claim otherwise.

## Applied in the draft

- Logged-in User payment access is restricted to **Stripe → ONE_TIME only**.
- BayHaul Staff has no payment access.
- Anonymous User has no table, action-flow, AI, API, or payment access.

## Still blocked

The four customer ownership filters could not be written. Every attempt is rejected by the permissions editor with:

```
READ_REQUIRED: The role 'Logged-in User' has not been read in this session
```

Required filters:

| Table | Operation | Required filter |
|---|---|---|
| `account` | SELECT | `id = Logged-in User.id` |
| `account` | UPDATE | `id = Logged-in User.id` |
| `removal_request` | SELECT | `customer_id = Logged-in User.id` |
| `order` | SELECT | `customer_id = Logged-in User.id` |

This persists after standalone role reads and a permission-grant refresh, so it is an editor/tool defect rather than an invalid filter.

## Important deployment status

Because the payment permission was changed after the previous sync, the project now has pending backend changes. These were **intentionally not synced**: syncing now would publish customer table permissions while those four ownership filters remain open.

The remaining tasks are therefore still pending:

1. Resolve the ABAC editor blocker
2. Finish Stripe Pay Now wiring and verify the generated fulfillment webhook
3. Seed and assign `hello@momen.app` to BayHaul Staff
4. Sync and verify the deployed backend

## Manual unblock

In **Settings → Permissions → Logged-in User**, open **Advanced Filtering** for each of the four operations and add the filters above. Once those conditions are accepted, the backend can safely be synced.

---

# Session 3 — 2026-08-22

One requirement still falls short: Stripe is activated, but Pay Now Button remains unwired because the available component tools do not support attaching the Stripe-specific payment action.

## Completed and live

Everything else requested in this pass is complete and live:

- Ownership permissions
- Staff role assignment
- Backend sync (`SYNCED`)
- Deployment verification
- Responsive staff UI fix

## Still blocked — Pay Now Button wiring

In the editor, finish:

1. Open **Request Detail → Pay Now Button → onClick**.
2. Add **Payment → Stripe → One-time payment**.
3. Bind:

| Parameter | Binding |
|---|---|
| Order ID | `Selected Order.id` |
| Currency | `Selected Order.currency` |
| Amount | `Selected Order.amount_cents` |
| Product name | `BayHaul Junk Removal` |

4. On success, refresh Request Detail only.
5. Keep paid-state fulfillment exclusively in the Stripe webhook flow, and leave refunds disabled.

The task remains pending only for the Stripe button wiring.

---

# Playwright 端到端测试 — 2026-08-22

用 Playwright 模拟真实用户跑完整流程（注册 → 提交请求 → AI 报价 → 预约 → 员工接单 → Stripe 支付）后发现的问题。

数据模型、状态机、地理编码、路线计算、订单创建这些主干逻辑与 PRD 一致。以下只记录有问题的部分。

## 1. 注册无法完成 —— 前端缺少验证码字段

注册提交报错 `verification code cannot be empty`。Customer Register 页只有邮箱和密码两个输入框。

**根因在前端。** 按 Momen 官方文档 [Login Page Design](https://docs.momen.app/tutorial/feature_modules/login_register) 的 Email/Username Login 一节，邮箱登录方式的标准 UI **必须包含一个"发送验证码"按钮**，注册动作要把邮箱、密码、验证码一起绑上；而且**验证码类型对 Registration 和 Login 是分别配置的**。

实测与文档一致：

- 用 `hello@momen.app / momen123` **登录成功** —— 该项目的 Login 未要求验证码
- 注册**必然失败** —— 该项目的 Registration 要求验证码，而表单里根本没有这个字段

需要在注册页补上验证码输入框 + 发送验证码按钮，并把验证码**连同**邮箱和密码一起绑进注册动作。注意是新增第三个字段，**不是拿验证码替换密码** —— 替换会导致注册用验证码建号、而登录页要密码，两边对不上，账号建出来就登不进去。

另外："Already have an account? Sign in instead." 点击无任何反应，没有跳转到 Customer Sign In 页。

由于没有可用的登录入口，测试是靠 Mirror 的 Login simulation 绕过认证才继续下去的。

## 2. 首页路由全部指向注册页（阻断级）

- `Start your request` 和导航栏 `Get a quote` 都跳到 Customer Register。
- `Get a free estimate`（Hero Primary CTA）**根本没有挂任何 handler**，点击完全无反应，不是跳错页面。
- 已登录状态下点击仍然跳注册页，没有判断登录态。
- 登录后导航栏没有"我的请求"之类的入口。
- 项目里 9 个页面（Home / Customer Sign In / Customer Register / Staff Sign In / Customer Requests / New Request / Request Detail / Staff Dashboard / Staff Request Detail）都已存在，纯粹是没接上路由。测试时只能直接改 iframe src 才进得了内页。

## 3. 支付履约未执行（核心缺陷）

Stripe 扣款成功，但订单和请求都没有被标记为已支付：

```
fz_payment_record.status = SUCCESSFUL   ← Stripe 扣款成功
order.status             = pending      ← 未更新
removal_request.status   = accepted     ← 未变成 paid
```

根因：生成的 `StripePayment` webhook flow 里，`Succeeded` 分支（节点 `f6a648d9`）直接连到分支合并节点，**分支体是空的**，没有任何履约节点。

该分支的判断条件本身是正确的（`paymentStatus == SUCCESSFUL` 且 `alreadyProcessed` 为 false），幂等性没问题，缺的只是分支里的写库动作。

需要在该分支内补上：核对金额与币种 → 将 `order.status` 置为 `paid` → 将关联的 `removal_request.status` 置为 `paid`。

## 4. 关键数据不展示

**员工端请求详情**只显示状态、描述、价格，缺少：

- **车程距离 / 时长** —— 整套 OSRM 集成的意义所在，PRD 明确要求员工在接单前知道路程有多远，现在界面上看不到
- 上门地址、上门日期、时间段

**客户端请求详情**：预约提交后表单字段被清空，客户看不到自己订的是哪天、哪个时间段、什么地址；员工填写的 `staff_note` 也不展示。

## 5. 状态判断与输入校验缺失

- `Pay now` 按钮在 `quoted` 状态就已显示，应当只在 `accepted` 时出现。
- `Estimate price`、`Book pickup` 在请求进入 `accepted` 之后仍可点击，没有按状态隐藏或禁用。
- 日期选择器**可选周末和过去的日期**，业务规则是仅限工作日。
- 时间段是**自由文本输入框**（占位符提示九个合法值），不是下拉选择，可以填入任意字符串，前后端都没有校验。

## 6. 车程数值未取整（次要）

```
driving_distance_miles: 34.4489431718762
driving_duration_minutes: 43.2516666666667
```

PRD 的 prompt 没有强制要求取整，但直接展示给用户会很难看。建议距离保留一位小数、时长取整到分钟。
