# UI 重做交接笔记 (给下一个会话)

## 背景 / 铁律
- 目标:把真实 Next.js 应用前端从"AI 味重"(翡翠绿玻璃拟态)改成金融蓝、稳重银行风,贴合马来西亚内部财务团队。
- **后端代码和接口固定不变,只改 UI 前端。**
- **一切以 `output/ui-prototype/` 原型为准:全英文;所有技术内幕(原始 JSON、SQL 报文、连接串、密文、内部 ID/cuid、token、env 变量 AUTH_INTERNAL_REVIEW_*/NEXTAUTH_SECRET、model 名)全部隐藏;凭据只显示脱敏 `••••••••3F` + Verified。**
- 方案:用现有技术栈 (Tailwind v4 + shadcn);先打通 1 个样板页验收,再批量;Claude 直接改代码,团队审查。
- 工作分支:`ui-redesign-finance-blue`(从 main 切出)。

## 真实应用规模
- 路由页 44 个,其中 Group A 营销页 16 个(范围外),要改造约 28 个。
- 组件 44 个。样式 = Tailwind v4 + shadcn,变量在 `src/app/globals.css`。

## 已完成 (阶段0 + 阶段1样板页) — 已落盘
阶段0 地基:
1. `src/app/globals.css` — 金融蓝设计系统变量(--primary #1E3A5F、低饱和状态色 ok/warn/danger/info + soft、--radius 0.5rem、去 AI 渐变;并在 @theme inline 暴露 color-ok/warn/danger/info/-soft、accent-soft、line、surface、ink 等供 Tailwind 工具类用)
2. `src/app/app/workspaces/[workspaceSlug]/layout.tsx` — 金融蓝侧栏外壳(品牌块+workspace 信息+切换器+导航+登出),去玻璃拟态/渐变标题
3. `src/app/app/workspaces/[workspaceSlug]/finance/layout.tsx` — 干净页头 + 下划线式 FinanceNav,去渐变大块
4. `src/components/workspace/workspace-nav.tsx` — 分组(Workspace / Directory)侧栏导航,active=accent
5. `src/components/finance/finance-nav.tsx` — 下划线 tab 风(Overview/Master data/Documents/Confirmation queue/Sync jobs/AI workbench)
6. `src/components/ui/button.tsx` — default variant hover 改 primary/90
7. `src/components/workspace/workspace-switcher.tsx` — compact=侧栏紧凑列表;full=表格;全英文金融蓝

阶段1 样板页:
8. `src/components/finance/document-detail-client.tsx` — 全量重写。全英文、5 步进度条、金融蓝、Badge 组件 + 状态枚举→友好标签映射。**删除三处原始 JSON 黑框**(structuredJson / latestSyncResult / syncDecisionPolicySnapshot)和内部 dockey,SQL 结果只留业务字段(SQL 单号/任务状态/起止时间/错误信息)。**所有 fetch 端点、动作函数、props 接口原样保留**;server 端取数页 `.../documents/[documentId]/page.tsx` 未改。

## 验证状态
- 早期干净捕获:`Compiled successfully in 19.5s`(我的代码编译通过)。
- 唯一 build 阻塞:`src/components/marketing/manage-subscription-form.tsx`(Group A 营销页,范围外,**我动手前就是主分支未提交的改动**,与重做无关)。
- 本会话工具回显故障,未能亲眼看到完整 tsc 结果。已人工审查我改的文件并加固一处 confidenceScore 类型收窄。

## 新会话第一步 (TODO)
1. `npm run build` 或 `npx tsc --noEmit` —— 确认上面 7 个 .tsx 文件无类型/lint 错误(忽略 marketing/* 的 pre-existing 报错)。
2. `npm run dev` → 登录 → 打开任意单据详情页,截图给用户验收样板间观感。
3. 验收通过后,规划阶段2:按相同模式批量改造剩余约 27 页(参考 output/ui-prototype/ 各页 + DATA_STRUCTURES_AND_FIELDS.md 真实字段)。
4. 注意:main 上有一批别人未提交的改动(prisma/schema.prisma、scripts/*、marketing/*),提交时只纳入 UI 重做相关文件。

## 提交记录
- 本会话改动已 commit 到 `ui-redesign-finance-blue`(仅上述 8 个文件 + 本笔记)。
