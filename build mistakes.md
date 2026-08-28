# Momen 平台实际行为 vs 文档描述的差异记录

开发这个项目过程中，Momen nocode 插件自带的技能文档（`momen-nocode` skill 下的 `pre/*.md`）在几处和平台实际运行行为不一致，导致我走了弯路、做了错误判断或者浪费了大量调试时间。记录下来，方便下次遇到同类问题时能更快定位，而不用重新踩一遍。

## 1. AI Agent 节点的输入绑定路径，文档写错了一层

**文档说的**：`actionflow.md` 里写"an AI node's input arg is `.../allNodes/{j}/inputArgs/<argKey>`"。

**实际情况**：真实路径要多一层 `event`，是 `.../allNodes/{j}/event/inputArgs/<argKey>`。按文档给的路径调用 `CREATE_OPTION_BINDING`，会报 `Cannot find type definition under path inputArgs.bddgxcl2l ... known paths: `（空列表），看起来像是这个节点完全没有可绑定的路径，一度让我怀疑是节点本身没建对，排查了很久才发现只是路径少了一层。

## 2. 给已有 Agent 新增输入参数，不会同步到已放置的节点上

**文档没提到这点**。给一个 ZAI Agent 用 `ADD_ZAI_CONFIG_INPUT_ARGS` 新增一个参数（比如给报价 Agent 加一个 `photos` 图片列表参数）之后，Action Flow 里**已经存在**的那个 AI 节点不会自动出现这个新参数的绑定槽位——`GET_ACTION_FLOW_DETAIL` 读出来的 `inputArgs` 里根本没有它。第一次以为是 Agent 没配置好，反复检查 Agent 配置本身都是对的。最后发现唯一的解法是把这个 AI 节点删掉、重新添加一次，新节点才会带上完整的最新参数列表。

## 3. 图片列表输入参数怎么绑定，文档只说了结论没说步骤

**文档说的**（`ai-agent.md`）：「An image input with `arrayLevel: 1` is the only list input... bind the images with an array-mapping formula at the input's schema path.」——只说要用 array-mapping 公式，没说这个公式具体要配置哪些字段。

**实际需要**：`CREATE_FORMULA_BINDING` 选 `arrayMapping` 操作符后，会返回两个操作数 `source`（绑定成要遍历的关系/列表，比如 `removal_photo` 关系）和 `mappedItem`（绑定成每一项要取的具体字段，比如某条 `removal_photo` 记录里的 `photo` 字段）。这两个操作数分别怎么填、`mappedItem` 那边要用 `GET_DATA_BINDING_OPTIONS` 才能看到"Formula data > 当前 formula id > Current item > 字段名"这个专门为 arrayMapping 生成的动态菜单——这些细节文档完全没写，全靠试。

## 4. `get_value_from_geo_point` 公式函数：能配置、能通过校验，一执行就报错

**文档说的**：`GET_FORMULA_OPERATORS` 返回的 GEOGRAPHY 分组里，`get_value_from_geo_point` 标的是 `enabled: true`，和其他能正常用的公式函数放在一起，没有任何"这个函数可能有问题"的提示。

**实际情况**：这个函数在当前项目里配置时完全正常（`schema validate` 不报错，`schema tool-call` 也返回 success），但**运行时**必定抛出 `TypeError: state.engine.systemInterface.getProduct is not a function`，不管是用在 Action Flow 的哪个节点、哪个位置。为了排除"是不是我某处配置错了"这个可能性，专门建了一个全新的、只有"一个 GEO_POINT 输入 + 这一个公式"的最小化测试 flow 单独跑，同样报错，才能确认是这个函数本身在这个项目的运行时环境里坏了，不是我的配置问题。这类"设计时校验通过、运行时必现报错"的情况，光看文档和校验结果是完全发现不了的。

## 5. Third-Party API 返回"数组套对象"时，绑定给下一个节点会在运行时丢数据

**文档没提到这点**（`third-party-api.md` 只说"ALWAYS model the fields your flows/bindings actually consume"，没提过数据可能在传递过程中丢失）。

**实际情况**：给 OSRM 的返回结构 `{routes: [{distance, duration}]}` 配置好 `routes` 数组里每一项的 `distance`/`duration` 子字段后，直接把整个 `routes` 字段绑定成另一个 Run Code 节点的输入参数，Momen 编辑时不报任何错，但**运行时**这个节点实际收到的值是 `[{}]`——数组还在，但里面的对象是空的，配置好的子字段全部丢失。换成节点内部直接调用 `context.callThirdPartyApi()`（不经过"字段绑定成另一个节点输入"这一步）就完全正常，说明问题出在"跨节点传递 ARRAY of OBJECT 类型的 TPA 响应"这个环节。

## 6. 工具返回 "success"，不代表改动真的保存到服务器了

**文档没提到这点**。多次出现这种情况：调用 `DELETE_ACTION_FLOW_NODES` / `ADD_ACTION_FLOW_NODE` 等操作，返回 `"success"`，紧接着 `project sync-backend` 也返回成功、`schemaExId` 也对得上，但之后用 `schema reload` 重新从服务器拉取、再 `GET_ACTION_FLOW_DETAIL` 读回来，看到的还是**改动之前**的旧结构——删除的节点还在，新建的节点没出现。这种情况在短时间内连续做多个"删除+新建"操作时更容易出现。唯一可靠的做法是每做完一步关键结构性改动（尤其是删除节点、新建节点），都要 `schema reload` 之后重新 `GET_ACTION_FLOW_DETAIL` 读一遍确认，不能只看工具调用本身的返回结果。

## 7. `project sync-backend` 成功后，线上生效可能有短暂延迟

**文档没提到这点**。`sync-backend` 返回的结果里有 `schemaExId`（本地最新版本）和 `deployedSchemaExId`（线上实际部署的版本），大多数时候这两个值在返回时就已经一致，但偶尔会出现返回成功了、`deployedSchemaExId` 却还是上一个版本号的情况。如果在这个空档期就去调用运行时 API 测试，跑的其实还是旧逻辑，容易误以为"改动没生效"是代码或配置问题，实际上只是还没部署完。稳妥的做法是 `sync-backend` 之后轮询 `schema reload`，等 `deployedSchemaExId` 和 `schemaExId` 一致了再测试。

## 8. 多段文字用 CONCAT 依次拼接时，偶尔会莫名丢字符

**文档没提到这点**。给一个 TEXT 字段用 `op: concat` 依次 `CREATE_CONST_BINDING`（先 REPLACE 写第一段，再多次 CONCAT 追加后续段）拼接固定字符串时，出现过第一段内容（仓库经度 `-122.1627950`）在最终结果里完全消失、只剩后面几段拼起来的情况，而且工具调用过程中每一步都返回 success、没有任何报错提示。把"固定不变的那几段"合并成一次性写的一整段字面量（而不是分成好几次 CONCAT 调用），可以规避这个问题，但具体是什么触发了这个数据丢失，没有查清楚根本原因。

## 9. CLI 偶发网络失败，容易被误判为逻辑问题

`momen-mcp` 的部分命令（尤其是 `logs search`）会偶尔直接返回 `{"error": "fetch failed"}`，这是网络层面的偶发失败，重试一般就好，但如果不重试直接看这次失败的返回结果去分析，容易把它当成"这个功能真的不支持"或者"配置有问题"来排查，浪费时间。判断一个操作是否真的有问题，最好用一次独立的、干净的重试或验证来确认，不要只信一次调用的结果。
