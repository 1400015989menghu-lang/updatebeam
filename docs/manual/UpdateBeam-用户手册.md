# UpdateBeam 用户手册 / User Manual

> 中英双语 · 逐页操作说明 — Bilingual · Page-by-page operating guide
> 适用对象 / Audience：熟悉会计与对账业务、初次使用本软件的用户。Users who know accounting & reconciliation and are new to this software.
> 阅读方式 / How to read：建议在电脑上打开本手册，与软件并排对照操作。每一节顶部是真实页面截图，下面用中英对照表逐一说明按钮和字段。Open this guide on your computer beside the app. Each section starts with a real screenshot, followed by bilingual tables for every button and field.

---

## 目录 / Contents

- **第 0 部分 · 开始之前 / Getting Started**
  - 0.1 这套系统是什么 / What this system does
  - 0.2 登录 / Signing in
  - 0.3 界面与导航 / Navigation & layout
  - 0.4 通用元素：分页、状态标识、货币 / Common UI: pagination, status, currency
- **第 1 部分 · 核心业务流程 / Core Workflows**
  - 1.1 销售发票：上传 → 同步 / Sales invoice: upload → sync
  - 1.2 采购发票 / Purchase invoice
  - 1.3 主数据从 SQL 同步 / Master-data sync
  - 1.4 客户确认 / Customer confirmation
  - 1.5 内部复核队列处理一条 / Working a review-queue item
  - 1.6 追踪源生命周期 / Tracked-source lifecycle
- **第 2 部分 · 财务模块逐页详解 / Finance Module**
- **第 3 部分 · 工作区与人员 / Workspace & People**
- **第 4 部分 · 来源追踪模块 / Source Tracking**
- **第 5 部分 · 内部复核 / Internal Review**
- **第 6 部分 · 外部与边缘页 / Edge Pages**
- **附录 A · 状态标识对照表 / Appendix A: Status glossary**

---

# 第 0 部分 · 开始之前 / Getting Started

## 0.1 这套系统是什么 / What this system does

UpdateBeam 是一个**工作区（Workspace）制**的内部运营平台，包含两大块能力：

UpdateBeam is a **workspace-based** internal operations platform with two pillars:

1. **财务中台 / Finance middle-platform** — 上传销售/采购单据（PDF）→ AI 识别字段 → 确认客商与方向 → 会计/客户确认 → 过账同步到你的 SQL 账务系统。
   Upload sales/purchase documents (PDF) → AI extracts the fields → confirm the counterparty & direction → accountant/customer confirmation → post (sync) to your SQL accounting system.
2. **来源追踪 / Source tracking** — 登记并监控外部信息源，自动抓取更新、生成复核任务，由运营人员人工核验后发布内部更新。
   Register and monitor external sources, auto-crawl updates, generate review tasks, and publish internal updates after manual verification.

> 所有数据都归属于某个**工作区**。左上角可切换工作区；你在每个工作区里的**角色（Owner / Admin / Member）**决定了你能做哪些操作。
> All data belongs to a **workspace**. Switch workspaces at the top-left; your **role (Owner / Admin / Member)** in each workspace controls what you can do.

## 0.2 登录 / Signing in

`路径 Path: /login`

![登录页 Login](images/login.png)

**用途 / Purpose**：使用运营人员邮箱和内部密码登录工作区。Sign in to your workspace with your operator email and internal password.

| 字段 Field | 含义 Meaning | 必填 Required |
|---|---|---|
| Email | 你的运营人员邮箱 / Your operator email | 是 Yes |
| Password | 内部密码（输入以圆点遮蔽）/ Internal password (masked) | 是 Yes |

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Sign in | 提交邮箱+密码并登录 / Submits and signs you in | 提交时显示 "Signing in…" 并禁用 / Shows "Signing in…" and disables while submitting |

错误提示 / Error messages：`The email or password was not accepted.`（凭据不符 credentials don't match）、`Sign in failed. Please try again.`（其它登录错误 general error）。

## 0.3 界面与导航 / Navigation & layout

每个工作区页面都套在同一个外壳里：左侧固定侧边栏 + 顶栏。Every workspace page sits in the same shell: a fixed left sidebar + a top bar.

- **品牌区 / Brand** — 侧边栏顶部 "UB · UpdateBeam"。
- **工作区信息块 / Workspace block** — 当前工作区名称、`Role: <你的角色>`、以及 **Switch workspace** 切换列表（当前工作区标 `Current`，默认工作区标 `Default`）。
- **导航分组 / Nav groups** — 见下表两组链接。
- **底部 / Footer** — 你的邮箱 + **Sign out** 退出按钮。
- **顶栏 / Top bar** — 右侧 **All workspaces**（工作区目录）与 **Review queue**（内部复核队列）。

| 分组 Group | 链接 Link | 跳转到 Goes to |
|---|---|---|
| Workspace | Overview | 工作区总览 / Workspace overview |
| Workspace | Finance | 财务工作台 / Finance launchpad |
| Workspace | Tracked sources | 追踪源登记 / Tracked source registry |
| Workspace | Source requests | 来源申请收件箱 / Source request inbox |
| Workspace | Feedback | 反馈收件箱 / Feedback inbox |
| Workspace | Members | 成员管理 / Members |
| Workspace | Settings | 工作区设置 / Settings |
| Directory | All workspaces | 工作区目录 / Workspaces directory |
| Directory | Operators | 操作员目录 / Operator directory |
| Directory | Review queue | 内部复核队列 / Internal review queue |

财务页面内部还有一条**标签栏 / finance tab bar**（出现在所有财务页顶部）：Overview（工作台）· Master data（主数据）· Documents（单据）· Confirmation queue（确认队列）· Sync jobs（同步任务）· AI workbench（AI 工作台）。当前标签带下划线高亮。

## 0.4 通用元素 / Common UI

- **分页 / Pagination**：所有列表底部统一为「左下角 `Rows per page`（每页条数，可选 10 / 20 / 50 / 100）+ 范围提示 `1–20 of N` + 右下角数字翻页 `‹ 1 2 3 … ›`」。默认每页 20 条。
  Every list has a footer: **Rows per page** selector (10/20/50/100) + a `1–20 of N` range on the left, and numbered page buttons on the bottom-right. Default 20 per page.
- **状态标识（药丸）/ Status badges**：彩色小圆点 + 文字，表示一条记录的状态。全部对照见 **附录 A / Appendix A**。
- **货币 / Currency**：金额以 `RM 1,234.56`（马来西亚林吉特，两位小数）显示。Amounts show as `RM 1,234.56` (Malaysian Ringgit, 2 decimals).
- **隐藏的技术细节 / Hidden internals**：原始 JSON、SQL 连接串、密钥、内部 ID 等技术信息在界面上一律不显示；凭据只显示掩码（如 `••••••••3F`）+ `Verified`。Raw JSON, SQL strings, secrets and internal IDs are never shown; credentials appear masked only.

---

# 第 1 部分 · 核心业务流程 / Core Workflows

> 这一部分把"一件事从头走到尾"串起来，帮你快速理解系统怎么转。每一步的详细控件说明见第 2–5 部分。
> This part walks each task end-to-end so you grasp how the system flows. Control-level detail is in Parts 2–5.

## 1.1 销售发票：上传 → 同步 / Sales invoice: upload → sync

1. **上传 / Upload**：在 **Finance workbench** 或 **Documents** 页的 *Upload document* 区，方向选 *Sales (customer invoice)*，选择 PDF，点 **Upload sales document / Upload PDF**。系统自动运行 AI 识别。
2. **识别 / Extract**：上传后进入 **AI workbench** 或单据详情；AI 抽取抬头与行项目（`STEP 02 Extracted`）。
3. **业务指派 / Business assignment**（`STEP 03`）：在单据详情或确认队列里选好 **Customer** 与 **Target SQL object**，点 **Confirm customer + SQL object**。
4. **确认 / Confirmation**（`STEP 04`）：按工作区策略，可能需 **Accountant confirm to sync**（会计确认）或走客户确认（见 1.4）。
5. **同步 / Sync**（`STEP 05`）：满足条件后点 **Sync to SQL**，过账到 SQL 并回读校验。失败可在 **Sync jobs** 重试。

> English: Upload a PDF in the *Upload document* box (Direction = Sales) → AI extraction runs → confirm **Customer + Target SQL object** → **Accountant confirm** (or customer confirmation per policy) → **Sync to SQL**. Retry failures in **Sync jobs**.

## 1.2 采购发票 / Purchase invoice

与销售流程相同，区别仅在：上传时方向选 *Purchase (supplier invoice)*，业务指派时选 **Supplier** 与采购类目标对象（Supplier Invoice / Purchase Invoice）。
Same as sales, but Direction = *Purchase* and you confirm a **Supplier** + a purchase-side target object.

## 1.3 主数据从 SQL 同步 / Master-data sync

主数据（客户、供应商、存货、税码、付款条款）在本系统里**只读**，真值在你的 SQL 账务系统里。
Master data (customers, suppliers, stock items, tax codes, payment terms) is **read-only** here; the source of truth is your SQL system.

1. 进入 **Master data** 页 → 点 **Sync from SQL** 拉取最新主数据。
2. 也可在 **Settings → SQL connection** 开启 *Enable hourly master-data sync* 让系统每小时自动同步。
3. 同步记录可在 **Sync jobs** 右侧 *Master-data sync runs* 查看。

## 1.4 客户确认 / Customer confirmation

当策略允许客户确认时：
1. 在单据详情/确认队列点 **Move to customer confirmation** 生成外部确认链接。
2. 点 **Send confirmation email** 给客户发确认邮件（失败会提示原因与修复建议；可 **Resend**）。
3. 也可 **Copy confirmation link** 手动发给客户，或 **Confirm on behalf of customer** 代客户确认。
4. 客户回复后单据进入 *Approved*，即可同步。

## 1.5 内部复核队列处理一条 / Working a review-queue item

1. 打开 **Review queue**（顶栏或 Directory）。用 *Status / Source / Target date* 筛选，点 **Apply filters**。
2. 在某条卡片点 **Open & review** 展开。左侧"What to do / Capture fields / Source links"是指引；右侧是决策表单。
3. 人工核验来源后，选择：**Start review**（标记复核中）/ **Mark no update**（无更新）/ **Dismiss**（驳回）/ **Approve & publish**（填好 Title、Original link、Published date、Summary 后发布内部更新）。

## 1.6 追踪源生命周期 / Tracked-source lifecycle

1. **登记 / Register**：在 **Tracked sources** 页，用 **Import N missing sources** 从清单导入，或打开某源详情编辑 **Source settings**。
2. **运行 / Run**：在源的 **Activity** 页用 *Run source check now* 卡片，选目标日期，先 **Run dry check**（试运行不写库），确认无误再勾选确认框 **Run and persist**（落库）。
3. **复核 / Review**：运行产生的 *Review items* 在复核项详情或 **Review queue** 中处理。
4. **发布 / Publish**：核验通过后发布为内部 *Update*（见 4.4）。

---

# 第 2 部分 · 财务模块逐页详解 / Finance Module

## 2.1 Finance workbench 财务工作台（首页）
`路径 Path: /app/workspaces/<workspace>/finance`

![财务工作台 Finance workbench](images/finance-launchpad.png)

**用途 / Purpose**：财务首页，展示当天工作量、日常操作队列、单据上传、主数据数量及自动化策略。The finance home: today's workload, daily queues, upload, master-data counts, and your automation policy.

**页面结构 / Layout**：操作行（右上 Open AI workbench）· 5 张 KPI 卡 · 日常操作队列表 · 上传区（销售/采购）· 主数据卡 · 自动化策略卡。

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Open AI workbench | 打开 AI 工作台 / Open the AI workbench | 页面右上角 / Top-right |
| Open confirmation queue | 打开确认队列（待办）/ Open the confirmation queue | 队列表头 / Queues header |
| Enter（每行队列）| 打开对应队列 / Open that queue | 每行跳到自己的标签 / Each row → its tab |
| Upload sales document | 上传销售（客户发票）单据 / Upload a sales document | 选文件前不可点；上传后自动识别并打开 AI 工作台 |
| Upload purchase document | 上传采购（供应商发票）单据 / Upload a purchase document | 同上，方向为采购 |
| Open master data | 打开主数据 / Open contacts/master data | — |
| Adjust policy | 打开设置中的财务策略 / Open finance policy in Settings | — |

**KPI 卡 / KPI cards**：New documents today（今日新建）· Pending business assignment（待业务指派）· Pending accountant confirmation（待会计确认）· Synced（已同步）· Sync failed（同步失败）。

**日常操作队列 / Daily operation queues**

| 队列 Queue | 含义 Meaning | 状态 Badge |
|---|---|---|
| Pending business assignment | 确认客商与销售/采购方向 / Confirm counterparty & direction | Action needed |
| Pending accountant confirmation | 等待内部会计确认 / Awaiting accountant | Action needed |
| Pending customer confirmation | 已发起确认，等待客户回复 / Awaiting customer reply | Awaiting reply |
| Confirmed, ready to sync | 确认完成，待同步到 SQL / Ready to post | Ready |
| Sync failed | SQL 同步失败，去同步任务修复 / Repair in sync jobs | Repair |

**主数据 / Master data**：Contacts（客商）· Stock items（存货）· Tax codes（税码）· Payment terms（付款条款）数量，附同步状态标识（Synced/Syncing/Sync failed/Not run yet/Off）。

**自动化策略 / Automation policy**：Normal documents（普通单据规则）· High-risk documents（高风险规则）· High-amount threshold（大额阈值 RM）· Low-confidence threshold（低置信阈值）。

## 2.2 Documents 单据列表
`路径 Path: /app/workspaces/<workspace>/finance/documents`

![单据列表 Documents](images/finance-documents.png)

**用途 / Purpose**：浏览全部销售/采购单据，按类型与状态筛选，上传新单据并打开任一单据。Browse all documents, filter by type & status, upload, and open any document.

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Upload PDF | 上传所选 PDF / Upload the chosen PDF | 选文件前不可点 / Disabled until a file is chosen |
| All types / Sales / Purchase | 按单据类型筛选 / Filter by type | 选中高亮 / Active chip highlighted |
| All statuses / Pending confirmation·sync / Synced / Sync failed | 按状态筛选 / Filter by status | 选中高亮 |
| Open（每行）| 打开该单据详情 / Open this document's detail | — |
| 翻页控件 Pagination | 翻页 + 改每页条数 / Page + page size | 默认每页 20 / Default 20 |

**KPI 卡**：Total documents · Pending confirmation/sync · Sales documents · Synced · Sync failed。

**表格列 / Table columns**

| 列 Column | 含义 Meaning |
|---|---|
| Doc no | 单据号（来自抬头）/ Document number |
| File name | 上传的原始文件名 / Original file name |
| Type | 单据类型，如 Sales invoice / Purchase invoice |
| Party | 客商，显示为 编码 — 名称 / Counterparty (code — name) |
| SQL object | 目标 SQL 对象，如 Customer Invoice |
| Total | 含币种的总额 / Total with currency |
| Confidence | AI 识别置信度 / Extraction confidence % |
| Status | 单据状态标识（见附录 A）/ Document status badge |
| Updated | 最后更新时间 / Last updated |

## 2.3 Document detail 单据详情
`路径 Path: /app/workspaces/<workspace>/finance/documents/<documentId>`

![单据详情 Document detail](images/finance-document-detail.png)

**用途 / Purpose**：查看并编辑单张单据，确认客商与方向，完成确认并同步到 SQL。View/edit one document, confirm party & direction, run confirmation, and post to SQL.

**五步进度条 / Progress steps**：STEP 01 Uploaded（已接收）· 02 Extracted（已识别）· 03 Business assignment（客商与方向）· 04 Confirmation（会计/客户确认）· 05 Synced（已过账）。某步标红 "Needs repair" 表示该步出错（同步失败或被拒）。

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 启用/结果 Notes |
|---|---|---|
| Run AI extraction | 重新对 PDF 运行 AI 识别 / Re-run extraction | 忙时禁用，显示 "Working…" |
| Save draft | 把抬头+行项目修改存为草稿 / Save edits as draft | 忙时禁用 |
| Confirm customer/supplier + SQL object | 确认客商与目标对象（业务指派）/ Confirm assignment | 须先选客商，否则报错 |
| Accountant confirm to sync | 会计确认并自动同步 / Accountant confirm + auto-sync | 仅策略需会计确认时显示；业务指派未确认前禁用 |
| Move to customer confirmation | 移入客户确认并生成外部链接 / Move to customer flow | 仅策略允许客户确认时显示 |
| Send / Resend confirmation email | 向客户发送（重发）确认邮件 / Email the customer | 首发后变 "Resend"；失败显示原因与修复建议 |
| Confirm on behalf of customer | 代客户确认并自动同步 / Confirm for the customer | 仅客户确认策略时显示 |
| Sync to SQL | 过账到 SQL 并回读校验 / Post to SQL + verify | 须业务指派已确认且确认条件满足 |
| Open sync jobs / Copy SQL document no / Copy confirmation link / Open confirmation page | 打开同步任务 / 复制 SQL 单号 / 复制确认链接 / 打开外部确认页 | 视状态显示 |

**单据抬头字段 / Document header fields**

| 字段 Field | 含义 Meaning | 必填 Required |
|---|---|---|
| Customer / Supplier | 客商（采购显示 Supplier）/ Counterparty | 确认/同步需 Yes |
| Target SQL object | 目标 SQL 对象 / Target object | 确认/同步需 Yes |
| Document no | 单据号 / Document number | 否 No |
| Document date | 单据日期 / Document date | 否 No |
| Currency | 币种 / Currency | 否 No |
| Total amount | 总额 / Total | 否 No |
| Description | 备注说明 / Note | 否 No |

**行项目字段 / Line item fields**：Item code（存货编码）· Account code（科目编码，缺失会阻止同步）· Tax code（税码）· Amount（行金额）· Line description（行说明）。

**确认面板（只读）/ Confirmation panel**：Risk level · Sync decision · Confidence · Accountant confirmed · Customer confirmed · Risk flags。
**客户确认面板（只读，存在任务时）/ Customer confirmation**：Status · Email · Times sent · Last sent · Delivery · Decision。
**SQL 同步结果（只读）/ SQL sync result**：SQL document no · Job status · Started · Finished（失败时红色显示错误）。

## 2.4 Upload document 上传单据表单
`位置：财务工作台 / 单据列表内嵌 — embedded on workbench & documents`

**用途 / Purpose**：上传 PDF 作为销售或采购单据，由系统识别字段并分流。Upload a PDF as a sales/purchase document; the system extracts and routes it.

| 字段 Field | 含义 Meaning | 必填 |
|---|---|---|
| Direction | Sales (customer invoice) 或 Purchase (supplier invoice) | 是 Yes（工作台上锁定不可改 / locked on workbench）|
| File (PDF) | 要上传的 PDF / The PDF to upload | 是 Yes（仅限 PDF）|

| 按钮 Button | 作用 | 说明 |
|---|---|---|
| Upload PDF / Upload sales document / Upload purchase document | 上传并打开单据或 AI 工作台 / Upload then open | 选文件前禁用；进行中显示 "Uploading…" |

错误 / Errors：`Choose a PDF file first.`（未选文件）或服务器返回的失败信息。

## 2.5 Master data 主数据（客商）
`路径 Path: /app/workspaces/<workspace>/finance/contacts`

![主数据 Master data](images/finance-contacts.png)

**用途 / Purpose**：浏览从 SQL 账务系统缓存的客户与供应商档案（只读）。Browse customers & suppliers cached from SQL (read-only).

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Sync from SQL | 从账务系统拉取最新主数据 / Pull latest master data | 运行中显示 "Syncing…"；无连接时禁用并提示先连接 SQL |
| Customers / Suppliers / All counterparties | 切换列表显示的记录类型 / Switch tab | 当前标签高亮 |
| View（每行）| 打开客商详情 / Open contact detail | — |

**汇总卡 / Summary cards**：Customers/Suppliers · Stock items · Tax codes · Payment terms。
**表格列 / Columns**：Code（编号）· Name（名称，同一方兼客户/供应商时提示）· Role（角色）· Email · Tax no（税号）· Currency（币种）· Sync status（同步状态）· Last synced（上次同步）。
**只读提示 / Note**：主数据在此只读，需在 SQL 中维护后再用 *Sync from SQL* 拉取。

### Contact detail 客商详情
`路径 Path: /app/workspaces/<workspace>/finance/contacts/<contactId>`

![客商详情 Contact detail](images/finance-contact-detail.png)

**用途 / Purpose**：查看单个客户/供应商的完整档案（只读）。View one counterparty's full record (read-only).

**字段（只读）/ Fields**：Code · Name · Role · Tax no · Email · Phone · Currency · Payment term · Address（合并地址，无则 "No address on file"）· Remark（有才显示）。侧栏 *Sync*：Sync status · SQL object · Last synced · Source（"SQL accounting system"）· Dual role（是否兼具相反角色）。
**标识 / Badges**：Active/Inactive；同步状态同列表。
**按钮**：Back（仅从其它流程进入时显示，返回来源页）。

## 2.6 Confirmation queue 确认队列
`路径 Path: /app/workspaces/<workspace>/finance/reviews`

![确认队列 Confirmation queue](images/finance-reviews.png)

**用途 / Purpose**：逐一处理过账到 SQL 前仍需确认的单据。Work documents that still need a confirmation before posting to SQL.

**阶段标签（带数量）/ Stage tabs**：All pending（全部待办）· Pending business assignment（待业务指派）· Pending accountant confirmation（待会计确认）· Awaiting customer reply（等待客户回复）· Ready to sync（待同步）· Rejected（已驳回）。
**筛选 / Filters**：All risk / High risk；All amounts / High amount ≥ RM…；All delivery / Email failed / Not sent。

**按钮 / Buttons（按行视状态出现）**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Confirm assignment | 确认客商与方向，单据进入下一阶段或自动过账 / Confirm assignment | 待业务指派行；须先选客商 |
| Accountant confirm | 以会计身份确认，通常触发自动同步 / Accountant confirm | 成功显示过账单号；失败给出失败任务链接 |
| Move to customer | 转入客户确认并生成链接 / Move to customer flow | 仅允许客户确认时 |
| Send / Resend email | 发送（重发）客户确认邮件 / Email customer | 失败给出修复建议 |
| Generate link / Copy link / Open confirmation page | 生成/复制确认链接、打开确认页 / Link actions | 有链接后显示 |
| Sync to SQL | 把已批准单据过账到 SQL / Post approved doc | 待同步行 |
| Review | 打开单据完整审核页 / Open full review | 每行均有 |

**表格列 / Columns**：Document（单据号+类型）· Status · Party（客商）· Target object · Risk · Confidence · Customer email（投递状态/发送次数）· Updated。
**客户邮件投递标识 / Email badges**：Delivered · Sending · Failed · Not sent。

### Document review form 票据审核表单（由 "Review" 进入）
**用途 / Purpose**：审核原始文件与结构化结果，确认其账务流向。Review source file + structured result and confirm its accounting flow.
**字段 / Fields**：Target accounting object（目标账务对象，需手动确认）· Counterparty role（客户/供应商）· Selected customer/supplier record（所选客商记录）· 抬头与行项目可编辑 · Risk flags & confidence。
**左栏任务状态 / Task state**：Uploaded · Extracting · Draft · Pending internal review · Pending customer confirmation · Needs business confirmation · Approved · Syncing to SQL · Synced · Sync failed · Rejected（见附录 A）。

## 2.7 Sync jobs 同步任务
`路径 Path: /app/workspaces/<workspace>/finance/sync-jobs`

![同步任务 Sync jobs](images/finance-sync-jobs.png)

**用途 / Purpose**：跟踪每次写入 SQL 的任务、重试失败项，并查看近期主数据同步记录。Track each SQL write, retry failures, review master-data sync runs.

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Show failed only / Show all jobs | 在"仅失败"与"全部"间切换 / Toggle filter | — |
| Back to launchpad | 返回财务流程总览 / Back to workbench | — |
| Open document | 打开关联单据 / Open the linked document | 仅当有关联时 |
| Retry sync | 重新过账到 SQL / Re-post to SQL | 仅失败任务；运行中显示 "Retrying…"，成功显示过账单号 |
| Suggested fix（链接）| 跳到修复失败的具体位置 / Jump to the fix | 失败原因可识别时 |

**状态 KPI**：Queued · Running · Succeeded · Failed · Canceled。
**SQL 写入任务列 / Job columns**：Document · Target object · Status（出错标 "Needs attention"）· Attempts · Finished · 操作。
**主数据同步记录 / Master-data sync runs（每条）**：Trigger（Manual/Automatic/Scheduled）· Customers · Suppliers · Stock items · Tax codes · Payment terms。

## 2.8 AI workbench AI 工作台
`路径 Path: /app/workspaces/<workspace>/finance/ai`

![AI 工作台 AI workbench](images/finance-ai.png)

**用途 / Purpose**：在一个界面上传、确认并查询财务单据；助手只读，会引用证据，不会修改记录或过账。Upload, confirm, and query documents in one place; the assistant is read-only and cites evidence.

**页面结构 / Layout**：左栏 Sessions（会话，最多 20）+ Recent documents（最近票据，最多 12）；中栏 上传框 + 5 个 KPI + Current policy 摘要 + 示例问题 + 对话区 + 提问框；右栏 Confirmation checkpoint（聚焦单据的确认状态与操作）+ Evidence trail（回答引用的证据卡）。

**按钮 / Buttons（主要）**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| New chat | 新建空白财务对话 / Start a new chat | 会话栏右上 |
| Upload and extract | 上传销售/采购单据并立即识别 / Upload + extract | 上传后带回本工作台 |
| 示例问题 chip | 填入并立即发送该问题 / Send a sample question | 查询中禁用 |
| Send | 发送输入框的问题 / Send your question | 运行时显示 "Working…"；空问题被拒 |
| Open document / Open confirmation queue | 打开聚焦单据 / 打开确认队列 | 确认检查点面板 |
| Confirm business assignment / Send confirmation email / Accountant confirm / Move to customer confirmation / Sync to SQL | 与单据详情同名操作的快捷入口 / Shortcut actions | 按单据当前状态显示 |
| Suggested fix action | 跳到修复所标问题的位置 / Jump to fix | 单据有问题时 |
| 证据卡按钮（Open / Focus / Enter queue / View master data / View policy）| 打开被引用的记录 / Open cited record | 标签随证据类型变化 |

**字段 / Fields**：Question input（提问框，placeholder "Ask about a document, party, balance, or sync status…"，必填）· Select customer/supplier（确认业务指派时选客商）。
**KPI / 状态**：Pending business · Pending accountant · Awaiting customer · Synced · Sync failed；证据卡可能显示 Risk level、Sync decision、AI confidence、Email 状态、SQL no 等（见附录 A）。

## 2.9 Settings 工作区设置
`路径 Path: /app/workspaces/<workspace>/settings`

![设置 Settings](images/settings.png)

**用途 / Purpose**：查看工作区基本信息，管理财务 SQL 连接与自动化策略。View workspace basics; manage the SQL connection and automation policy.

**操作行按钮**：Back to overview · Open members · All workspaces。
**工作区信息卡**：Workspace type（Team/Personal）· Members · Created/Updated · 固定的 Workspace ID（不可改）。**Workspace name** 可由 Owner/Admin 编辑后 **Save settings**。

### SQL connection / SQL 连接

> **凭据安全 / Credentials safety**：界面只显示访问密钥的**掩码预览**（如 `••••••••3F`）+ `Verified` 标识，**永不显示真实密钥或 secret**。Access key / Secret key 字段为只写，**留空即保留现有凭据**。

**字段 / Fields**

| 字段 Field | 含义 Meaning | 必填 Required | 说明 Notes |
|---|---|---|---|
| Connection mode | 使用演示还是真实 SQL 凭据 / Demo vs live | 只读 Read-only | 由开通方式决定 |
| Stored credential | 已存访问密钥的掩码预览 / Masked access key | 只读 | "Access key ••••XX" + Verified，或 "Not connected" |
| Last verified | 上次验证时间 / Last verified | 只读 | 从未验证显示 "Not yet" |
| SQL company | 从 SQL 缓存的公司名/税号 / Cached company | 只读 | 未知显示 "Not available" |
| Enable hourly master-data sync | 开启每小时自动同步 / Enable hourly sync | 否 No | 旁显间隔与上次状态；仅 Owner/Admin |
| Access key | 要保存的新访问密钥 / New access key | 否（留空保留）| 密码框，不回显 |
| Secret key | 要保存的新密钥 / New secret key | 否（留空保留）| 密码框，留空保留现有 |

**按钮**：Verify and save connection（验证并保存，运行显示 "Verifying…"，仅 Owner/Admin）· Run master sync（手动同步主数据，需先有凭据）。
**状态 / Badges**：Verified · Verification failed · Not connected · Pending verification；同步状态 Succeeded/Running/Failed/Queued/Canceled/Not run yet；并有 Demo/Live 凭据提示。

### Automation policy / 自动化策略

**字段 / Fields**

| 字段 Field | 含义 Meaning | 必填 |
|---|---|---|
| High-amount threshold (RM) | 达到/超过该金额即额外检查 / High-amount trigger | 是 Yes（占位 5000）|
| Low-confidence threshold | 低于此置信度转人工复核 / Low-confidence trigger | 是 Yes（0–1，占位 0.75）|
| Normal documents require accountant confirmation | 常规单据也需会计确认 / Normal needs accountant | 否（复选框）|
| High-risk documents require confirmation | 高风险单据须确认后同步 / High-risk needs confirm | 否（复选框）|
| High-risk confirmation mode | 谁可确认高风险：仅会计 / 会计或客户 / Who confirms | 否（下拉，未开高风险确认时禁用）|
| Duplicate-document check | 标记疑似重复单据 / Duplicate check | 否（复选框）|
| Missing mapping blocks auto-sync | 缺主数据映射时阻止自动同步 / Block on missing mapping | 否（复选框）|

**按钮**：Save automation policy（保存，运行显示 "Saving…"，仅 Owner/Admin）。
**参考块**：Current policy（当前规则通俗摘要）· What counts as high risk（高风险触发条件清单）。

---

# 第 3 部分 · 工作区与人员 / Workspace & People

## 3.1 Workspace Overview 工作区总览
`路径 Path: /app/workspaces/<workspace>`

![工作区总览 Overview](images/workspace-overview.png)

**用途 / Purpose**：工作区主页仪表盘——关键指标，加最近复核、源运行、收件与快捷入口。Home dashboard: KPIs + recent review work, source runs, intake, quick links.

**主要按钮/链接**：Members · Open finance（操作行）· Open full queue（复核队列）· Open registry（追踪源）· Open run（某次运行）· Open inbox（来源申请/反馈）· Quick links/Pressure points（跳到对应队列）。
**列表**：Recent review work（Item+优先级 / Source / Status / Target date）· Latest source runs · Flagged runs · Recent source requests / feedback · Review backlog by source · Sources needing attention。
**状态 / Badges**：Open · Reviewing · Resolved · Dismissed；运行 Succeeded · Review required · Failed · Timed out · Running 等（见附录 A）。

## 3.2 Members 成员管理
`路径 Path: /app/workspaces/<workspace>/members`

![成员 Members](images/members.png)

**用途 / Purpose**：邀请运营人员、调整工作区角色、管理邀请、添加现有运营人员、引导新人。Invite, set roles, manage invites, add existing operators, onboard new ones.

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Create invite | 创建带加入链接的邀请 / Create an invite | 仅 Owner；邮箱不足 3 字符禁用 |
| Copy link / Refresh / Revoke | 复制邀请链接 / 重发 / 撤销 / Invite actions | 视邀请状态可用 |
| Save（成员行）| 应用所选角色 / Apply role | 角色未变更禁用 |
| Remove（成员行）| 移除成员（需确认）/ Remove member | 不可移除时禁用 |
| Add operator | 以所选角色添加现有运营人员 / Add existing operator | 仅 Owner；邮箱需 ≥3 字符 |
| Copy instructions | 复制该运营人员的引导步骤 / Copy onboarding steps | 需先填邮箱 |
| Open directory filter / Open detail / Add as member / Add as admin | 打开预筛目录 / 打开详情 / 加入工作区 / Directory actions | 仅 Owner；不符合条件或无邮箱时禁用 |

**字段 / Fields**：Invite email · Workspace role(invite)；Operator email(add) · Workspace role(add)；Operator email(onboard) · Planned role(onboard)；成员行 Role select；Search known operators；Show 筛选（All / Not yet in this workspace / Already in this workspace）。
**标识 / Badges**：Pending · Accepted · Revoked · Expired；Owner/Admin/Member；You；Default；In this workspace。

## 3.3 Operators directory 操作员目录
`路径 Path: /app/operators`（可带 `?workspaceSlug=` 关联工作区）

![操作员目录 Operators](images/operators.png)

**用途 / Purpose**：查看所有有登录权限的人、其涉及工作区数量，并把合适的人加入当前工作区。See everyone with access and attach the right people.

**按钮**：Filter（服务器端搜索）· Clear（清搜索）· Open members · View（打开详情）· Add as member / Add as admin（仅当可管理；不符合条件或无邮箱时禁用）· Back to workspace / All workspaces。
**字段**：Search operators（服务器端按姓名/邮箱）· Refine visible operators（本地筛选）· Workspace relationship（All / Not yet / Already）。
**KPI/标识**：Total operators · Admins · With workspace access；App role Admin/Member；In current workspace；Your role · 角色；Can manage members / View only。

![操作员详情 Operator detail](images/operator-detail.png)

### Operator detail 操作员详情 `/app/operators/<userId>`
查看单个运营人员的账户与工作区访问：Identity（头像/姓名/邮箱/应用角色/Internal review access 标识）· Account（Name/Email/App role/Internal review access/Joined/Default workspace）· Workspace memberships（Workspace/Role/Default，每行 Open）· 侧栏 Summary。"Back to operators" 返回目录。

## 3.4 Workspaces directory 工作区目录
`路径 Path: /app/workspaces`

![工作区目录 Workspaces directory](images/workspaces-dir.png)

**用途 / Purpose**：在工作区间切换、创建新团队工作区、查看仍待处理的邀请。Switch workspaces, create a team workspace, see pending invites.

**按钮**：Operator directory / Open operator directory · Open（打开该工作区）· Make default（设为默认；已是则显示 "Default" 禁用）· Open directory。
**KPI/标识**：Total workspaces · Team workspaces · Personal · Where you are Owner；Current · Default · N pending · Type(Team/Personal) · Role(Owner/Admin/Member)。
**创建工作区 / Create workspace**：填写名称等创建一个新的团队工作区。

---

# 第 4 部分 · 来源追踪模块 / Source Tracking

## 4.1 Tracked sources 追踪源登记
`路径 Path: /app/workspaces/<workspace>/tracked-sources`

![追踪源登记 Tracked sources](images/tracked-sources.png)

**用途 / Purpose**：工作区内所有受监控源的注册表；查看哪些活跃/公开，并导入清单中尚未导入的候选源。Registry of monitored sources; import any not-yet-imported manifest sources.

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Source request inbox | 打开来源申请页 / Open source requests | 右上角 |
| Apply filters / Reset | 应用 / 清除筛选 / Apply / clear filters | — |
| Import N missing sources | 导入缺失的清单源 / Import missing manifest sources | 无缺失时变 "Manifest already synced" 且禁用；运行显示 "Importing…"；只新建不覆盖 |
| Open（每行）| 打开追踪源详情 / Open detail | — |
| Public（每行）| 打开面向公众的源页面 / Open public page | 仅公开源 |

**筛选字段 / Filters**：State（Draft/internal · Active automation · Public catalog）· Slug contains · Acceptance（Stable/Observe/Unstable）· Review mode（Automatic/Hybrid/Review only）· Manifest sync（Manifest-backed / Custom）· Category · Adapter · Sort。
**注册表列 / Columns**：Name(+adapter) · Category · Cadence(automation mode) · Visibility · Acceptance · Updates · Reviews · Last run · 操作。
**可见性标识 / Visibility**：Public live · Internal only · Paused public · Draft；可信度 Stable/Observe/Unstable。

## 4.2 Tracked source detail / activity / run 详情·活动·运行

![追踪源详情 Tracked source detail](images/tracked-source-detail.png)

### Tracked source detail 追踪源详情 `/tracked-sources/<sourceSlug>`
**用途 / Purpose**：单个源的控制中心：状态头部、关键计数、最近运行/更新/复核项、可信度面板、可编辑的 Source settings 表单。
**按钮**：Back to registry · Open full activity · Open public page（仅公开）· View all（跳活动页对应分区）· Open（行）· Pause source（在表单取消"Active in monitoring"，仍需保存）· Save source settings（保存，显示 "Saving…"）。
**Source settings 字段**：Slug（只读不可改）· Name · Organization · Description · Root URL · Category · Adapter · Automation · Source type · Timezone · Cadence · Seed URLs（每行一个，保存去重）· Include keywords（每行一个）· Active in monitoring（复选）· Visible on public catalog（复选）。

![追踪源活动 Activity](images/tracked-source-activity.png)

### Activity 活动页 `/tracked-sources/<sourceSlug>/activity`
**用途 / Purpose**：单个源的运行/更新/复核项完整历史，含"立即运行"卡片与共享筛选。
**按钮**：Back to source · Filtered review queue · Apply filters / Reset · Run dry check / Run and persist（取决于 Dry-run 复选）· Open（行）· Public（公开更新）。
**运行卡字段 / Run card**：Target date（默认昨日，必填）· Dry run only (no data written)（默认开启）· "I understand this run can write…"（落库前必勾）。
**筛选**：Target date · Run status（Succeeded/Review required/Failed/No items/Skipped/Timed out）· Update visibility（Public/Private）· Review status（Open/Reviewing/Resolved/Dismissed）。

![运行详情 Run detail](images/tracked-source-run.png)

### Run detail 运行详情 `/tracked-sources/<sourceSlug>/runs/<runId>`
**用途 / Purpose**：单次抓取运行的事实数据、适配器备注，及与目标日期关联的更新/复核项。
**头部计数**：Normalized · Inserted · Updated · Review items。
**运行事实 / Run facts**：Attempts · Fetched candidates · Duration · Automation level · Started · Finished（出错显示错误条）。
**按钮**：Back to activity；右栏更新/复核项链接。

## 4.3 Review item detail 复核项详情
`路径 Path: /app/workspaces/<workspace>/tracked-sources/<sourceSlug>/review-items/<reviewItemId>`

![复核项详情 Review item detail](images/tracked-source-review-item.png)

**用途 / Purpose**：复核单条队列项所需的全部信息：决策表单、采集指引、决策状态、源上下文/链接、已发布更新、相关条目。
**按钮 / Buttons**：Back to activity · Open review queue · **Start review** · **Mark no update** · **Dismiss** · **Approve and publish**（须 Title、Original link、Published date、Summary 全填才可点）· 各源链接。
**决策表单字段 / Decision form**

| 字段 Field | 含义 Meaning | 必填（发布需）|
|---|---|---|
| Title | 人工更新标题 / Update title | 是 Yes |
| Published date | 更新日期（默认目标日期）/ Date | 是 Yes |
| Original link | 原文链接（由种子/根网址预填）/ Source URL | 是 Yes |
| Label | 显示标签（默认 "Manual Review"）/ Label | 否 No |
| Summary | 1–3 句摘要 / Summary | 是 Yes |
| Body text | 较长备注或采集正文 / Body | 否 No |
| Reviewer notes | 关于决策的备注 / Reviewer notes | 否 No |

**指引面板 / Guidance**：What the reviewer should capture（Summary/Rationale/Recommended actions/Capture fields）· What would remove manual review（Unblock conditions）。
**状态 / Badges**：Open/Reviewing/Resolved/Dismissed；优先级；Required（必采集字段）；Public/Private。

## 4.4 Source update detail 源更新详情
`路径 Path: /app/workspaces/<workspace>/tracked-sources/<sourceSlug>/updates/<updateSlug>`

![源更新详情 Update detail](images/tracked-source-update.png)

**用途 / Purpose**：查看单条已采集/已发布的更新：内容、源上下文、关键词、相关更新。
**按钮**：Back to activity · Open public page（仅公开）· Open official source URL · 相关更新链接。
**结构**：Captured content（正文）· Source context（Tracked source/Category/Timezone + 打开官方源）· Keywords（本次匹配的 + 源上跟踪的）· Other updates。
**标识**：Public/Private；更新标签（如 "Manual Review"）。

## 4.5 Source requests 来源申请收件箱
`路径 Path: /app/workspaces/<workspace>/source-requests`

![来源申请 Source requests](images/source-requests.png)

**用途 / Purpose**：在公开站点收到的源需求转为跟踪/适配器/路线图工作前，统一在内部审阅。Triage incoming source demand internally.
**按钮**：Apply filter / Reset · 站点链接 · Mark reviewing · Mark approved · **Save decision**（保存状态/备注/关联源）· Create tracked source draft（创建隐藏未激活的源草稿并关联；已关联后禁用）· Open linked tracked source。
**字段**：Status(filter：New/Reviewing/Approved/Rejected/Implemented) · Status(card 下拉) · Link tracked source · Internal notes · 创建草稿用 Slug（必填）/ Adapter type（默认 manual）/ Timezone（默认 Asia/Kuala_Lumpur）。
**标识**：Implemented · Approved · Rejected · Reviewing · New。

## 4.6 Feedback 反馈收件箱
`路径 Path: /app/workspaces/<workspace>/feedback`

![反馈 Feedback](images/feedback.png)

**用途 / Purpose**：把功能需求、缺源报告、摘要质量问题集中到一个受保护视图做内部分诊。Triage feature demand, missing-source reports, and digest issues.
**按钮**：Apply filter / Reset · Mark reviewing · Mark resolved · **Save decision**（保存状态+内部备注）。
**字段**：Status(filter：New/Reviewing/Resolved/Dismissed) · Status(card 下拉) · Internal notes。
**标识**：Resolved · Dismissed · Reviewing · New；反馈类型标签。

---

# 第 5 部分 · 内部复核 / Internal Review

## 5.1 Internal review queue 内部复核队列
`路径 Path: /internal/review-queue`

![内部复核队列 Review queue](images/review-queue.png)

**用途 / Purpose**：跨源工作台：打开一项 → 人工核验来源 → 发布非公开内部更新或留决策记录关闭任务。Cross-source workbench: open → verify → publish a non-public update or close with a decision trail.

**头部**：标题、登录运营人员+工作区、Workspace home、Sign out，以及四格统计（Open/Reviewing/Resolved/Dismissed）。
**筛选**：Status · Source · Target date + Apply filters / Reset。

**按钮 / Buttons**

| 按钮 Button | 作用 What it does | 说明 Notes |
|---|---|---|
| Open & review / Close | 展开/收起卡片的指引与决策表单 / Expand-collapse | 默认收起；每张卡片一个 |
| Start review | 标记为复核中 / Mark Reviewing | 展开后始终可用 |
| Mark no update | 记录无实际更新 / No update | 始终可用 |
| Dismiss | 驳回此项 / Dismiss | 始终可用 |
| Approve & publish | 创建/刷新关联内部更新并解决 / Publish & resolve | 须 Title、Original link、Published date、Summary 全填才可点 |
| Source links | 在新标签打开种子链接 / Open seed URLs | 指引面板内 |

**字段 / Fields**：筛选 Status（All/Open/Reviewing/Resolved/Dismissed）· Source · Target date；决策表单 Title · Published date · Original link · Label · Summary · Body text · Reviewer notes（必填项同 4.3）。
**卡片头部**：来源名、状态+优先级、摘要、理由、Target date / Created / Digest（Enabled/Off）。
**指引四块 / Guidance**：What to do（建议动作）· Capture fields（带"(required)"标记与帮助文字）· Source links（种子 URL）· Upgrade path（解除人工复核的条件）。
**标识**：Open · Reviewing · Resolved · Dismissed；优先级 High（红）/ Medium（黄）/ 其它（灰）；Digest Enabled/Off。

---

# 第 6 部分 · 外部与边缘页 / Edge Pages

- **登录页 / Login**（`/login`）— 见 0.2。
- **客户确认页 / Customer confirmation page**（`/finance/customer-confirm?token=…`）— 通过确认邮件里的链接打开的**对外页面**，客户在此查看单据摘要并确认/驳回，无需登录。供客户使用，凭安全令牌访问。
  The external page customers open from the confirmation email to review and confirm/reject a document; token-protected, no login.
- **接受邀请 / Accept invitation**（`/join/<token>`）— 受邀人点击邀请链接后，在此加入工作区。Where an invited person joins a workspace via the invite link.
- **404 页 / Not found** — 访问不存在或已停用的页面时显示 "404 · This page could not be found."。已停用的内部参考页（System Blueprint / Delivery centre / Scenario playbooks）即返回此页。

---

# 附录 A · 状态标识对照表 / Appendix A: Status glossary

## 单据状态 / Document status
| 标识 Badge | 含义 Meaning |
|---|---|
| Uploaded | 已上传，未处理 / Uploaded, not processed |
| Extracting | AI 识别中 / AI extracting |
| Draft | 草稿 / Draft |
| Pending business assignment | 待确认客商与方向 / Needs party + direction |
| Pending accountant confirmation | 待会计确认 / Awaiting accountant |
| Awaiting customer reply | 等待客户回复 / Awaiting customer |
| Approved | 已确认，待同步 / Confirmed, ready to sync |
| Syncing | 正在同步 / Posting to SQL |
| Synced | 已同步 / Posted to SQL |
| Sync failed | 同步失败 / SQL posting failed |
| Rejected | 已驳回 / Rejected |

## 业务指派 / Business assignment
Confirmed（已确认）· Pending（待确认）· Rejected（被拒）。

## 风险等级 / Risk level
Normal（普通）· High risk（高风险）。

## 同步任务 / Sync job
Queued（排队）· Running（运行中）· Succeeded（成功）· Failed（失败，可重试）· Canceled（已取消）· Needs attention（记录了错误）。

## 客户邮件投递 / Customer email delivery
Delivered（已送达）· Sending（发送中）· Failed（失败）· Not sent（未发送）。

## 主数据同步 / Master data sync
Sync off · Not synced · Draft · Pending · Synced · Failed；首页主数据卡：Synced / Syncing / Sync failed / Not run yet / Off。

## 复核项 / 复核队列 / Review item & queue
Open（待处理）· Reviewing（复核中）· Resolved（已解决）· Dismissed（已驳回）；优先级 High / Medium / 其它。

## 追踪源运行 / Source run
Succeeded · Review required · Failed · Timed out · No items · Skipped · Running。

## 追踪源可见性与可信度 / Source visibility & acceptance
可见性 Visibility：Public live · Internal only · Paused public · Draft。
可信度 Acceptance：Stable（稳定）· Observe（观察）· Unstable（不稳定）。

## 更新可见性 / Update visibility
Public（公开）· Private（私有）。

## 邀请 / 角色 / Invite & role
邀请 Invite：Pending · Accepted · Revoked · Expired。
角色 Role：Owner · Admin · Member。

---

*UpdateBeam 用户手册 · 全文以软件真实界面为准。如界面更新，请同步更新本手册及截图。*
*UpdateBeam User Manual · Based on the live app UI. Update this manual and its screenshots whenever the UI changes.*
