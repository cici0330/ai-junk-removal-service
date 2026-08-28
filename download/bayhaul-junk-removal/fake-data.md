# BayHaul Junk Removal — 录屏假数据（待确认）

**URL:** https://bayhaul-junk-removal.vercel.app/

演示的是**客户侧完整链路**：落地页 → 登录 → 传一张照片 → AI 出价 → 选时间地址 → 后端算出真实车程。

## 账号

| 字段 | 值 | 说明 |
|---|---|---|
| 用户名 | `jamie.oakland` | **需要我在录屏前先注册好**，这样画面里是干净的名字，而不是带时间戳的 `demo1786680000` |
| 密码 | `haulitaway` | 仅这个 demo 账号使用 |

录屏演的是**登录**而不是注册。代价是每次重录前我要清掉这个账号的历史请求，好让 "Your pickups" 是空状态。
如果你更想演注册流程，我把用户名换成 `jamie{{timestamp}}`，代价是画面右上角会出现一串数字。

## 上传的照片

`/Users/cici/cici-project/ai-junk-removal-service (livestream)/junk-photo-1.jpeg`（55 KB）

就是 Notion §6 里标注 "used in the live demo recording" 的那张——车道上的垃圾堆：断椅、卷起的地毯、纸箱、垃圾桶。

**没用另外两张的原因**：`junk-photo-2-curbside.jpg` 是 708 KB，今天实测传 S3 超时了 96 秒，录屏里会卡成一段死画面。要用那张得先压到 200 KB 以内。

## 文字描述

> Cleaning out the garage this weekend and it's all sitting in the driveway now.

**这句话故意一个物品都不提。** 这样 AI 列出的「地毯卷 / 木椅 / 纸箱 / 废木料」明显只能来自照片，而不是从文字里抄的——这是整段演示最有说服力的一拍。

## 预约信息

| 字段 | 值 |
|---|---|
| 日期 | 不填，用表单默认的下一个工作日 |
| 时间段 | 11am–12pm |
| 地址 | 525 South Winchester Blvd, San Jose, CA 95128（Winchester Mystery House） |

选 San Jose 是因为算出来是 **34.5 mi / 43 min**，数字够大，比 Oakland 的 10.5 mi 更能体现"真的调了路径规划"。地址在浏览器里经 Nominatim 转坐标，车程由后端调 OSRM 算。

## 流程（6 幕）

1. 落地页停 2.2 秒 —— hero、四步说明、绿色调
2. 点 "Get my price →" → 登录页，填账号密码，登录
3. 落到 "Your pickups" 空状态 → 点 "+ New request"
4. 传照片（预览出图）→ 填描述 → 点 "Get my price →"
5. 等 AI（约 15 秒真实等待）→ 报价页：**价格 + WHAT OUR AI SPOTTED 物品清单**，停 3.2 秒
6. 滚到预约表单 → 选 11am–12pm → 填地址 → Confirm → 等 geocode + OSRM → 滚到 **DRIVE FROM YARD 34.5 mi · 43 min**，停 3.4 秒收尾

编码 **1.6 倍速**，用来压掉 AI 那 15 秒等待，同时让填表看起来利落。

## 封面位置

截 **第 0 步：落地页首屏**，1920×1080。

理由：首屏内容够——hero 标题 + 价值主张 + CTA + 漂浮的家具 emoji，不是空页也不是登录页，符合默认规则。

## 输出

- `download/bayhaul-junk-removal/demo-flow.webp`
- `download/bayhaul-junk-removal/cover.png`

## 需要你拍板

1. **登录 vs 注册**：按上面方案我先建好 `jamie.oakland` 再录（画面干净），还是改成录注册流程（用户名带时间戳）？
2. **要不要接员工侧？** 现在停在 "Waiting on the crew"。要完整闭环可以再加一段：退出 → 用 `hello@momen.app` 登录 dispatch → 看到这单（含车程）→ 接单。多约 8 秒。
3. **照片**确认用 `junk-photo-1.jpeg`？
4. 线上现在有 2 条测试数据和 3 个测试账号，**录屏前要不要清掉**？（清了 dispatch 队列会只剩这次录的这一单）
