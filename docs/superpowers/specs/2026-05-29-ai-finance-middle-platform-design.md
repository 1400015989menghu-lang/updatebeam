# AI 业财中台设计文档

日期：2026-05-29  
项目：`openclaw-M`  
主题：场景 A / C / E 的 AI 业财中台第一版设计

## 1. 概要

本设计文档定义一个面向内部会计/录单员的 AI 业财中台第一版，用于覆盖以下优先场景：

- 场景 A：AI 识别销售票据并同步到 SQL `salesinvoice`
- 场景 C：AI 识别采购票据并同步到 SQL `purchaseinvoice`
- 场景 E：AI 查询中台与 SQL 相关业务数据

第一版只做最短业务闭环：

1. 维护客户与供应商基础资料，并同步到 SQL
2. 上传销售/采购票据，经 OCR + AI 提取结构化结果
3. 内部会计修改并确认结构化结果
4. 将确认后的结果同步到 SQL
5. 提供带引用来源的 AI 查询助手

本设计基于当前仓库已有的 Next.js + Prisma + Workspace 架构，不另起新工程。

## 2. 默认假设

由于前序需求澄清未得到逐项确认，本设计先固定以下默认假设；如用户后续提出修正，以此文档为基础调整：

- 第一版主用户为内部会计 / 录单员
- 客户不是系统的主要操作者，只在必要时参与“客户确认”流程
- 第一版单据范围只包含：
  - `salesinvoice`
  - `purchaseinvoice`
- AI 识别后，内部会计可以：
  - 直接确认并同步到 SQL
  - 或发给客户确认后再同步
- 客户/供应商基础资料第一版只做核心字段，其他字段进入“更多信息”折叠区
- 第一版 AI 查询仅覆盖：
  - 客商是否建档
  - 某票据是否已同步
  - 某客户/供应商近期单据
  - 与本地中台数据直接相关的引用式查询
- 第一版不做：
  - `cashsales`
  - `customerpayment`
  - 全自动无人工确认入账
  - 复杂多级审批
  - 高级经营分析报表

## 3. 与现有代码的结合方式

当前仓库已经具备以下可复用基础：

- Next.js App Router
- Prisma 数据层
- 基于 `Workspace` 的多租户/多工作区模型
- 已存在的 `/app/workspaces/[workspaceSlug]` 页面结构
- 已存在的认证与成员角色体系

本功能不新增独立站点，而是挂入现有工作区内：

- 页面入口挂在：
  - `/app/workspaces/[workspaceSlug]/finance`
  - 或其子路由
- 数据归属通过 `workspaceId` 绑定到现有 `Workspace`
- 权限沿用已有 `MembershipRole`

推荐新增的工作区内页面结构：

- `/app/workspaces/[workspaceSlug]/finance`
- `/app/workspaces/[workspaceSlug]/finance/contacts`
- `/app/workspaces/[workspaceSlug]/finance/contacts/[contactId]`
- `/app/workspaces/[workspaceSlug]/finance/documents`
- `/app/workspaces/[workspaceSlug]/finance/documents/[documentId]`
- `/app/workspaces/[workspaceSlug]/finance/reviews`
- `/app/workspaces/[workspaceSlug]/finance/sync-jobs`
- `/app/workspaces/[workspaceSlug]/finance/ai`

## 4. 产品范围

### 4.1 In Scope

- 工作区内客户/供应商基础资料管理
- 基础资料同步到 SQL 的 `customer` / `supplier`
- 销售票据上传、OCR、AI 提取、人工确认、同步 SQL `salesinvoice`
- 采购票据上传、OCR、AI 提取、人工确认、同步 SQL `purchaseinvoice`
- 同步日志与失败重试
- 基于中台数据与同步结果的 AI 查询助手

### 4.2 Out of Scope

- `cashsales`
- `customerpayment`
- 自动生成复杂总账分录
- 固定资产、生产、库存调拨等高级 ERP 子模块
- 外部客户自助全功能门户
- 自动化无人审核入账

## 5. 用户角色与权限

第一版仅定义 3 个业务角色，映射到现有 Workspace 成员体系：

### 5.1 Workspace Owner / Admin

权限：

- 管理工作区设置
- 管理所有业财中台模块
- 查看与重试所有同步任务
- 管理客户确认策略

### 5.2 Accountant

权限：

- 新建/编辑客户与供应商
- 上传销售/采购票据
- 修改 AI 提取结果
- 直接同步 SQL
- 发起客户确认
- 查看同步记录
- 使用 AI 查询

### 5.3 Viewer

权限：

- 查看列表和详情
- 使用只读 AI 查询
- 不能修改基础资料
- 不能同步 SQL

## 6. 信息架构与导航

工作区内新增一级导航项：`Finance`

在 `Finance` 下固定 6 个模块：

1. 工作台
2. 基础资料
3. 票据识别
4. 待确认
5. 同步记录
6. AI 查询

二级结构：

- 基础资料
  - 客户
  - 供应商
- 票据识别
  - 销售票据上传
  - 采购票据上传
- 待确认
  - 待内部确认
  - 待客户确认
  - 已确认待同步
  - 已驳回
- 同步记录
  - 成功
  - 失败

## 7. 页面设计

### 7.1 工作台

目标：

- 让内部会计一进入系统就知道当天待处理内容

页面区块：

- 顶部：工作区名、当前用户、全局搜索、通知
- 统计卡片：
  - 今日新上传票据数
  - 待内部确认数
  - 待客户确认数
  - 同步失败数
- 最近上传票据表
- 最近同步 SQL 记录表
- 快捷入口：
  - 新建客户
  - 新建供应商
  - 上传销售票据
  - 上传采购票据
  - 打开 AI 查询

### 7.2 客户/供应商列表页

字段：

- 编码
- 名称
- 联系电话
- 邮箱
- 税号
- 付款条件
- SQL 同步状态
- 最后更新时间

支持：

- 搜索
- 按同步状态筛选
- 新建
- 查看
- 编辑
- 重新同步

### 7.3 客户/供应商编辑页

布局：

- 左侧：表单
- 右侧：同步状态卡片

表单分 2 个区块：

1. 核心信息
   - 编码
   - 名称
   - 联系人
   - 手机
   - 邮箱
   - 地址
   - 国家
   - 州属
   - 城市
   - 邮编
   - 税号
   - 付款条件
2. 更多信息（折叠）
   - 币种
   - 区域
   - 业务员
   - 项目
   - 备注

右侧同步卡片显示：

- 本地保存状态
- SQL 同步状态
- 最近同步时间
- 最近错误信息

按钮：

- 保存
- 保存并同步 SQL
- 重新同步

### 7.4 票据识别页

第一版核心页面，采用三栏布局：

- 左栏：任务列表
- 中栏：原票据预览
- 右栏：AI 结构化结果

左栏展示：

- 文件名
- 单据类型
- 状态
- 上传时间
- 上传人

中栏展示：

- 图片或 PDF 预览
- 翻页
- 放大/缩小

右栏展示：

- 单据头字段
- AI 风险提示
- 可编辑明细行表格

底部动作：

- 保存草稿
- 重新识别
- 发客户确认
- 直接同步 SQL

### 7.5 待确认页

用于会计审核与推进流程，不负责文件上传。

Tab：

- 待内部确认
- 待客户确认
- 已确认待同步
- 已驳回

列表字段：

- 单据类型
- 客户/供应商
- 金额
- 上传人
- 当前状态
- 风险等级
- 更新时间

详情页动作：

- 审核通过并同步
- 发客户确认
- 驳回重填
- 保存修改

### 7.6 客户确认页

仅在触发客户确认时使用。

特点：

- 极简外部页面
- 不暴露后台功能

内容：

- 公司 Logo
- 单据摘要
- 原票据预览
- 结构化结果
- 确认无误
- 退回修改

### 7.7 同步记录页

用于排错和重试。

筛选条件：

- 时间范围
- 单据类型
- 同步状态
- 客户/供应商

列表字段：

- 本地单据编号
- SQL 对象类型
- SQL 返回编号
- 同步状态
- 错误原因
- 最近重试时间

详情抽屉：

- 请求 payload
- SQL response
- 错误分类
- 重试按钮

### 7.8 AI 查询页

定位：

- 业财查询助手，不是通用聊天机器人

布局：

- 左：会话列表
- 中：聊天主窗口
- 右：引用来源面板

回答必须固定包含：

- 结论
- 依据
- 引用记录

## 8. 关键业务流程

### 8.1 基础资料同步流程

1. 用户填写客户/供应商核心字段
2. 中台先写本地数据库
3. 用户主动点击同步或保存并同步
4. 后端调用 SQL 的 `customer` / `supplier`
5. 成功则写入同步结果
6. 失败则记录错误并允许重试

原则：

- 本地保存和 SQL 同步分离
- 同步失败不影响本地资料保留

### 8.2 票据识别入账流程

1. 用户上传票据
2. 创建 `document`
3. OCR 抽文本
4. AI 生成结构化结果
5. 用户修正结果
6. 用户选择：
   - 保存草稿
   - 发客户确认
   - 直接同步
7. 若同步：
   - 校验主数据与必填项
   - 调 SQL `salesinvoice` / `purchaseinvoice`
8. 成功则标记 `synced`
9. 失败则标记 `sync_failed`

### 8.3 客户确认流程

1. 内部会计点击发客户确认
2. 系统生成确认任务与 token 链接
3. 客户查看单据与识别结果
4. 客户确认或退回
5. 确认后由内部会计或系统触发同步

原则：

- 客户确认是增强流程，不是默认主流程

### 8.4 AI 查询流程

1. 用户输入问题
2. 后端识别意图
3. 转成结构化查询任务
4. 查询中台结构化表与同步结果
5. 返回答案与引用

第一版不允许：

- 没有数据来源的自由发挥
- 复杂无依据经营分析

## 9. 状态机

票据状态固定为：

- `uploaded`
- `extracting`
- `draft`
- `pending_internal_review`
- `pending_customer_confirmation`
- `approved`
- `syncing`
- `synced`
- `sync_failed`
- `rejected`

每个状态的含义：

- `uploaded`：文件已上传，尚未识别
- `extracting`：OCR/AI 正在处理
- `draft`：识别已完成，用户尚未提交流程
- `pending_internal_review`：等待内部确认
- `pending_customer_confirmation`：已发客户确认
- `approved`：已通过审核，可同步
- `syncing`：正在调用 SQL API
- `synced`：已成功写入 SQL
- `sync_failed`：SQL 写入失败，待重试
- `rejected`：被退回修改

## 10. 后端模块

### 10.1 master-data-service

职责：

- 客户/供应商 CRUD
- 主数据校验
- SQL 同步适配

### 10.2 document-ingestion-service

职责：

- 文件上传
- 文件存储
- OCR 任务
- 文档状态推进

### 10.3 ai-extraction-service

职责：

- 销售/采购票据结构化提取
- 风险标记
- 缺失字段识别

### 10.4 review-service

职责：

- 内部确认
- 客户确认
- 驳回
- 状态流转

### 10.5 sql-sync-service

职责：

- 写入 SQL `customer`
- 写入 SQL `supplier`
- 写入 SQL `salesinvoice`
- 写入 SQL `purchaseinvoice`
- 记录请求/响应日志
- 重试

### 10.6 ai-query-service

职责：

- 查询意图识别
- 查询执行
- 引用式回答生成

## 11. 数据模型

第一版新增核心表：

- `FinanceContact`
- `FinanceContactSyncLog`
- `FinanceDocument`
- `FinanceDocumentExtraction`
- `FinanceDocumentHeader`
- `FinanceDocumentLineItem`
- `FinanceApprovalTask`
- `FinanceSqlSyncJob`
- `FinanceSqlSyncLog`
- `FinanceAiChatSession`
- `FinanceAiChatMessage`

所有表必须绑定 `workspaceId`。

### 11.1 FinanceContact

用途：

- 统一存客户/供应商

关键字段：

- `workspaceId`
- `contactType`：customer / supplier / both
- `code`
- `name`
- `phone`
- `email`
- `taxNo`
- `paymentTermCode`
- `currencyCode`
- `addressLine1`
- `addressLine2`
- `postcode`
- `city`
- `state`
- `country`
- `remark`
- `syncStatus`
- `sqlObjectType`
- `sqlCode`
- `lastSyncedAt`

### 11.2 FinanceDocument

用途：

- 代表一张上传票据任务

关键字段：

- `workspaceId`
- `documentType`：sales_invoice / purchase_invoice
- `sourceFileName`
- `sourceFileUrl`
- `mimeType`
- `uploadedByUserId`
- `status`
- `reviewMode`
- `createdAt`

### 11.3 FinanceDocumentExtraction

用途：

- 存 OCR 文本与 AI 结果

关键字段：

- `documentId`
- `ocrText`
- `structuredJson`
- `confidenceScore`
- `riskFlagsJson`
- `modelName`
- `extractionVersion`

### 11.4 FinanceDocumentHeader

用途：

- 存确认后的票据头部结构化字段

关键字段：

- `documentId`
- `partyContactId`
- `docNo`
- `docDate`
- `postDate`
- `taxDate`
- `currencyCode`
- `description`
- `paymentTermCode`
- `taxCode`
- `subtotalAmount`
- `taxAmount`
- `totalAmount`
- `confirmedByUserId`
- `confirmedAt`

### 11.5 FinanceDocumentLineItem

用途：

- 对应 SQL 的 `sdsdocdetail`

关键字段：

- `documentId`
- `seq`
- `itemCode`
- `description`
- `qty`
- `uom`
- `unitPrice`
- `discountText`
- `taxCode`
- `taxRateText`
- `taxInclusive`
- `amount`
- `accountCode`
- `rawJson`

### 11.6 FinanceApprovalTask

用途：

- 管内部/客户确认

关键字段：

- `documentId`
- `approvalType`
- `status`
- `assignedToUserId`
- `customerEmail`
- `customerToken`
- `decision`
- `comment`
- `decidedAt`

### 11.7 FinanceSqlSyncJob / FinanceSqlSyncLog

用途：

- 管同步任务与调用日志

关键字段：

- `entityType`
- `entityId`
- `sqlObjectType`
- `status`
- `attemptCount`
- `lastErrorMessage`
- `requestPayload`
- `responsePayload`
- `httpStatus`
- `errorCategory`

### 11.8 FinanceAiChatSession / FinanceAiChatMessage

用途：

- 记录 AI 查询会话

关键字段：

- `workspaceId`
- `userId`
- `role`
- `content`
- `citationsJson`

## 12. API 设计

### 12.1 Contacts

- `GET /api/workspaces/:workspaceSlug/finance/contacts?type=customer|supplier`
- `POST /api/workspaces/:workspaceSlug/finance/contacts`
- `GET /api/workspaces/:workspaceSlug/finance/contacts/:contactId`
- `PATCH /api/workspaces/:workspaceSlug/finance/contacts/:contactId`
- `POST /api/workspaces/:workspaceSlug/finance/contacts/:contactId/sync-sql`

### 12.2 Documents

- `POST /api/workspaces/:workspaceSlug/finance/documents/upload`
- `POST /api/workspaces/:workspaceSlug/finance/documents/:documentId/extract`
- `GET /api/workspaces/:workspaceSlug/finance/documents/:documentId`
- `PATCH /api/workspaces/:workspaceSlug/finance/documents/:documentId`
- `POST /api/workspaces/:workspaceSlug/finance/documents/:documentId/submit-review`
- `POST /api/workspaces/:workspaceSlug/finance/documents/:documentId/send-customer-confirmation`
- `POST /api/workspaces/:workspaceSlug/finance/documents/:documentId/sync-sql`

### 12.3 Approvals

- `POST /api/workspaces/:workspaceSlug/finance/approvals/:approvalTaskId/approve`
- `POST /api/workspaces/:workspaceSlug/finance/approvals/:approvalTaskId/reject`

### 12.4 Sync Jobs

- `GET /api/workspaces/:workspaceSlug/finance/sync-jobs`
- `GET /api/workspaces/:workspaceSlug/finance/sync-jobs/:jobId`
- `POST /api/workspaces/:workspaceSlug/finance/sync-jobs/:jobId/retry`

### 12.5 AI Query

- `POST /api/workspaces/:workspaceSlug/finance/ai/chat`
- `GET /api/workspaces/:workspaceSlug/finance/ai/chat/:sessionId`

## 13. SQL 集成边界

第一版只接以下 SQL 对象：

- `customer`
- `supplier`
- `salesinvoice`
- `purchaseinvoice`

不在第一版范围内的对象不应先行建界面与后端写入逻辑。

SQL 调用必须通过独立适配层封装，不允许前端或页面逻辑直接依赖 SQL 请求字段结构。

## 14. 错误处理

错误分 4 类：

1. AI 识别错误
   - OCR 失败
   - 结构化字段缺失
2. 主数据映射错误
   - 客户不存在
   - 供应商不存在
   - 商品/税码/科目不匹配
3. SQL 调用错误
   - 鉴权失败
   - 参数失败
   - 业务校验失败
4. 流程错误
   - 重复同步
   - 非法状态流转

所有错误必须：

- 在 UI 中可见
- 在日志中可追踪
- 支持二次重试或人工修正

## 15. 验收标准

### 15.1 基础资料

- 能创建客户/供应商
- 能查看和编辑
- 能同步到 SQL
- 同步失败可重试

### 15.2 销售/采购票据

- 能上传图片或 PDF
- 能完成 OCR + AI 提取
- 用户能修改结构化字段
- 能同步到 SQL `salesinvoice` / `purchaseinvoice`
- 同步记录可查看

### 15.3 AI 查询

- 能查询客户是否建档
- 能查询票据同步状态
- 能返回引用来源

## 16. 实施顺序

1. 新增 Finance 路由与导航
2. 新增 Prisma 模型与迁移
3. 实现客户/供应商 CRUD
4. 实现客户/供应商同步 SQL
5. 实现文件上传与文档任务
6. 接入 OCR 与 AI 提取
7. 实现识别确认页
8. 实现 SQL 同步服务
9. 实现同步记录页
10. 实现 AI 查询页

## 17. 风险与缓解

### 17.1 风险：SQL 主数据不完整

缓解：

- 先做中台本地保存
- 明确同步前校验与错误提示

### 17.2 风险：AI 识别不稳定

缓解：

- 强制人工确认
- 明示置信度与风险提示

### 17.3 风险：页面过重

缓解：

- 第一版只做 4 个关键 SQL 对象
- 不做高级报表与复杂审批

### 17.4 风险：后续扩展困难

缓解：

- 中台内部模型与 SQL API 适配层分离
- 所有同步行为都保留日志

## 18. 明确保留的后续扩展点

第二版候选扩展：

- `cashsales`
- `customerpayment`
- 商品主档
- 税码/付款条件映射管理
- 更复杂客户确认策略
- 更强的 AI 查询能力

