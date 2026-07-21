# FDE Agent v1.1.0 系统架构设计 + 任务分解

> 模块：A. 模板管理（设置二级页）｜B. SOP 模块（原"知识库"改名）｜C. 移除"导入"独立模块
> 技术栈：Vite + React 18 + TS5 + MUI 5.16.7 + Tailwind v3(preflight:false) + zustand + Dexie/IndexedDB + react-window + React Router v6
> 版本目标：2.0.0 → 1.1.0（交付后打 git tag v1.1.0）
> 本文档为 v1.1.0 权威设计，取代本目录中任何过往会话的设计稿。

---

## 1. 已确认决策（采用推荐默认，不阻塞实现）

- 占位符语法统一 **【】**：上传 docx 解析时把 `{{...}}` 正则替换成 `【...】`（contractValidator.convertBracesToBrackets）；IR placeholder 字段一律【】。
- 模板替换本期**仅支持 docx**（xlsx/pptx 解析器保持"T04 实现"占位，不改）。
- SOP 正文格式 = **Markdown**（编辑/导入/AI 友好，渲染用 react-markdown + remark-gfm）。
- SOP 导入格式 = **docx + .md**（复用 src/services/import/Importer.ts 范式）。
- 行业关联范围 = 本期仅作用于**自定义行业包**（IndustryPack.sopIds 可写）；内置 13 包数据只读，关联展示留 P2。
- 非破坏硬约束：内置 17 模板（src/data/templates.ts）**永不修改**；自定义模板只写 userTemplates 表；GeneratedDoc 存渲染后内容副本，不引用模板，编辑/替换绝不影响已有文档。
- 版本号：package.json 2.0.0→1.1.0；src/App.tsx 顶栏 v2.0.0→v1.1.0。

## 2. 实现方案与框架选型

- 浏览器内可视化编辑 17 套模板 IR：复用现有 TemplateIR/SectionNode，自研轻量 IRNodeEditor，不引入重型富文本库。
- 上传 docx 解析成 TemplateIR：复用 DocxParser + TemplateParser.parse(docx)，本期仅放开 docx。
- 字体白名单 + 嵌入字体检测：mammoth 不暴露字体 → 用 jszip 解压读 `word/fontTable.xml` + fast-xml-parser 解析 XML，检测 embedRegular/embedSystem 与 w:rFonts 使用字体。
- SOP 正文：Markdown，渲染用 react-markdown + remark-gfm。
- SOP ⇄ 行业包双向关联：IndustryPack.sopIds（自定义包权威）+ sopLinks 反向索引表，任一端编辑同步二者。
- 沿用现有技术栈 100%，无重构。新增依赖：jszip、fast-xml-parser、react-markdown、remark-gfm。

## 3. 文件列表（新增/修改，相对路径）

### 基础设施/版本/文档
- package.json【改】版本 2.0.0→1.1.0，新增依赖声明。
- src/App.tsx【改】顶栏 v2.0.0→v1.1.0。
- README.md【改】移除"导入"、知识库→SOP、补模板管理。
- ARCHITECTURE.md【改】同步上述三处。

### 数据层
- src/types/sop.ts【新】SopDoc / SopCategory / SopIndustryLink / SopStatus / SopFilter / SopVersion。
- src/types/template.ts【改】新增 UserTemplate / ContractIssue / ContractResult。
- src/types/domain.ts【改】IndustryPack 增加 sopIds?: string[]。
- src/data/anchorRequirements.ts【新】导出 REQUIRED_ANCHORS: Record<templateId,string[]>，由 STAGE_OUTPUT_TEMPLATES 的 anchorId 经各模板 fallbackIr 反查 SectionNode.title 生成（模块加载时计算，零手工维护）。
- src/data/seedSop.ts【新】由 sopStages.ts 的 SOP 阶段数组 seed 初始 7 条 SopDoc（source:'seed'）。
- src/services/template/contractValidator.ts【新】模板契约校验（5 条）+ convertBracesToBrackets。
- src/services/template/templateResolver.ts【新】getEffectiveIr(templateId)：先查 userTemplates，命中用用户版，否则回退 tpl.fallbackIr。
- src/store/useSopStore.ts【新】SOP 状态。
- src/store/useTemplateStore.ts【新】userTemplates 状态。
- src/services/storage/StorageService.ts【改】新增 userTemplates 与 SOP 全套方法。
- src/services/storage/DexieAdapter.ts【改】升 version(3)，新增 userTemplates/sopDocs/sopCategories/sopLinks 表；首次打开 SOP 触发 seed。
- src/services/storage/SqliteAdapter.ts【改】桩同步同构方法。

### A. 模板管理（设置二级页）
- src/routes.tsx【改】启用 /settings（enabled:true）。
- src/pages/Settings/SettingsLayout.tsx【新】设置页左侧二级导航。
- src/pages/Settings/TemplateManagerPage.tsx【新】17 模板列表 + 自定义覆盖徽标 + 搜索/筛选 + 一键还原（单/全，二次确认）。
- src/pages/Settings/TemplateEditorPage.tsx【新】IR 可视化/表单编辑，保存写 userTemplates。
- src/pages/Settings/TemplateReplacePage.tsx【新】上传 docx→契约校验→写 userTemplates。
- src/components/template/IRNodeEditor.tsx【新】单节点编辑。
- src/components/template/ContractReport.tsx【新】校验结果展示（全部不满足项+修改建议）。
- src/data/planGenerator.ts【改】buildStageDoc 先查 userTemplates（经 templateResolver.getEffectiveIr），否则回退 tpl.fallbackIr。

### B. SOP 模块（原知识库改名）
- src/routes.tsx【改】/knowledge→/sop，导航标签 知识库→SOP（enabled:true）；删除 /import 注册。
- src/pages/Sop/SopListPage.tsx【新】列表/搜索/分类/标签/收藏置顶 + 新建/导入入口。
- src/pages/Sop/SopDetailPage.tsx【新】详情 + 被哪些行业使用 + 行业关联入口。
- src/pages/Sop/SopEditPage.tsx【新】新建/编辑（标题/分类/正文 Markdown/标签/状态）。
- src/components/sop/SopEditor.tsx【新】Markdown 编辑+预览。
- src/components/sop/SopListItem.tsx【新】列表项卡片。
- src/components/sop/SopImportDialog.tsx【新】复用 Importer.ts 解析范式导入 docx/.md。

### C. 行业关联 + 移除导入 + 收尾
- src/pages/Industry/IndustryEditPage.tsx【改】新增 sopIds 关联 UI。
- src/components/sop/SopIndustryLink.tsx【新】SOP 详情页行业关联组件。
- src/components/industry/IndustrySopLink.tsx【新】行业编辑页 SOP 关联组件。
- src/__tests__/templateManager.test.ts【新】非破坏回归 + 还原（QA 编写）。
- src/__tests__/sop.test.ts【新】SOP CRUD + 行业关联双向一致（QA 编写）。
- src/__tests__/contractValidator.test.ts【新】5 条契约规则单测（QA 编写）。
- 说明：src/services/import/Importer.ts 不删除（标注为 SOP 导入复用工具）；TemplateParser 对 xlsx/pptx 仍保持"T04 实现"占位（本期替换仅 docx）。

## 4. 数据结构与接口（关键类型）

- SopDoc { id, title, categoryId?, content(Markdown), tags[], status:'draft'|'published', version, industryIds[], pinned, favorite, createdAt, updatedAt, source?:'seed'|'user'|'import' }
- SopCategory { id, name, parentId?, order }
- SopIndustryLink { sopId, industryId, note? }
- SopFilter { categoryId?, tag?, status?, search? }
- UserTemplate { templateId, ir:TemplateIR, source:'edited'|'replaced', originFileName?, createdAt, updatedAt }
- ContractIssue { rule:1..5, severity:'reject'|'warn', message, suggestion? }
- ContractResult { ok, issues:ContractIssue[], ir?:TemplateIR }
- IndustryPack 增加 sopIds?: string[]

StorageService 新增方法签名：
- userTemplates: getUserTemplate(id) / saveUserTemplate(t) / deleteUserTemplate(id) / listUserTemplates() / resetAllUserTemplates()
- SOP: saveSop(d) / getSop(id) / listSops(f?) / deleteSop(id) / saveSopCategory(c) / listSopCategories() / deleteSopCategory(id)
- 关联: saveSopLink(l) / removeSopLink(sopId,ind) / listLinksForSop(id) / listLinksForIndustry(ind)

Dexie v3 stores 新增：userTemplates:'templateId'、sopDocs:'id,categoryId,status,updatedAt'、sopCategories:'id,parentId'、sopLinks:'sopId,industryId,[sopId+industryId]'。SqliteAdapter 桩同步同构。

## 5. 程序调用流程（5 条）

① 模板编辑保存：TemplateEditorPage→本地校验→useTemplateStore.saveIr→StorageService.saveUserTemplate→DexieAdapter.put userTemplates（仅写 userTemplates，永不直接改 templates.ts）。
② 模板上传替换+契约校验：上传 docx→ContractValidator.validate（①格式=docx ②size≤10MB ③jszip 读 fontTable.xml 检测嵌入/白名单字体 ④DocxParser+TemplateParser→TemplateIR ⑤convertBracesToBrackets ⑥REQUIRED_ANCHORS[templateId] 须含必需锚点标题）→不通过列出全部不满足项+建议，通过则 saveUserTemplate(source:'replaced')。
③ SOP 新建/编辑：SopListPage→SopEditPage→StorageService.saveSop→DexieAdapter.put sopDocs。
④ SOP⇄行业关联：SopDetailPage→SopIndustryLink 选行业→saveSopLink→DexieAdapter put sopLinks + 同步 IndustryPack.sopIds；详情页"被哪些行业使用"= listLinksForSop 反查行业名；行业编辑页解除调 removeSopLink 同步 sopIds。
⑤ 重新生成跟随新模板（非破坏）：buildStageDoc→TemplateResolver.getEffectiveIr→先查 getUserTemplate，命中用用户版 IR 否则回退 tpl.fallbackIr→DocEngine.fillTemplate；已有 GeneratedDoc 不受影响。

## 6. 任务分解（T01–T05，按实现顺序）

- T01 项目基础设施与版本收尾【P0，无依赖】：package.json、src/App.tsx、README.md、ARCHITECTURE.md、版本号→1.1.0、顶栏→v1.1.0、新增依赖声明、README/ARCHITECTURE 移除导入/知识库→SOP/补模板管理、npm install。
- T02 数据层【P0，依赖 T01】：types/sop.ts、types/template.ts、types/domain.ts、data/anchorRequirements.ts、data/seedSop.ts、store/useSopStore.ts、store/useTemplateStore.ts、StorageService.ts、DexieAdapter.ts(v3)、SqliteAdapter.ts、services/template/contractValidator.ts、services/template/templateResolver.ts。
- T03 模板管理模块【P0，依赖 T01,T02】：routes.tsx(启用/settings)、Settings/SettingsLayout、TemplateManagerPage、TemplateEditorPage、TemplateReplacePage、components/template/IRNodeEditor、ContractReport、planGenerator.ts(buildStageDoc 查 userTemplates)。
- T04 SOP 模块【P0，依赖 T01,T02】：routes.tsx(/knowledge→/sop、删/import)、Sop/SopListPage、SopDetailPage、SopEditPage、components/sop/SopEditor、SopListItem、SopImportDialog。
- T05 行业关联+移除导入+路由导航收尾+集成与回归测试【P0，依赖 T02,T03,T04】：routes.tsx(移除/import、settings/sop 导航 enabled)、Industry/IndustryEditPage、components/sop/SopIndustryLink、components/industry/IndustrySopLink、__tests__/templateManager.test.ts、sop.test.ts、contractValidator.test.ts。

## 7. 依赖包

新增：jszip@^3.10.1、fast-xml-parser@^4.4.1、react-markdown@^9.0.1、remark-gfm@^4.0.0。
沿用：react/react-dom、@mui/material@5.16.7、tailwindcss@3、zustand、dexie、react-window、react-router-dom@6、mammoth、pdfjs-dist、vitest。

## 8. 共享知识（跨文件约定）

- 【】占位符规范：上传时 convertBracesToBrackets 把 {{}}→【】；IR placeholder 一律【】。
- anchor 清单：src/data/anchorRequirements.ts 导出 REQUIRED_ANCHORS，由 STAGE_OUTPUT_TEMPLATES 的 anchorId 经对应模板 fallbackIr 反查 SectionNode.title 生成（加载时计算，零手工维护；当前仅 tpl-01 含锚点 干系人清单/进场 Checklist，机制对未来 anchorId 通用）。
- userTemplates 与内置 fallbackIr 合并规则：buildStageDoc→TemplateResolver.getEffectiveIr 先查 userTemplates，命中用用户版 IR，否则回退 tpl.fallbackIr；仅影响后续生成。
- 非破坏硬约束：GeneratedDoc 存渲染副本不引用模板；编辑/替换只写 userTemplates，绝不回写已有 GeneratedDoc；templateManager.test.ts 固化。
- SOP seed 来源：src/data/sopStages.ts 的 SOP 阶段数组；首次打开 SOP 且 sopDocs 为空时 seedSop.ts seed 7 条 SopDoc(source:'seed')。
- 行业关联单一数据源：IndustryPack.sopIds（自定义包）权威；sopLinks 反向索引；任一端编辑同步二者。
- 版本号：package.json 2.0.0→1.1.0、App.tsx 顶栏 v2.0.0→v1.1.0；交付后 git tag v1.1.0。
- 数据隔离：内置 17 模板永不修改；userTemplates 按 templateId 覆盖；支持单/全还原（二次确认）。

## 9. 任务依赖图

T01 → T02；T01 → T03；T01 → T04；T02 → T03；T02 → T04；T02 → T05；T03 → T05；T04 → T05。

## 附：SOP 二三级功能清单与优先级（架构师建议）

- L1/P0（本期核心）：SOP 列表/详情/编辑/新建/删除 CRUD、分类、标签、行业双向关联、搜索、SOP 导入（复用 Importer.ts）。
- L2/P1：版本历史、从 SOP 一键生成项目计划（关联 buildStageDoc/生成流程）、SOP 片段复用、收藏/置顶、行业适配说明、SOP 导入导出（备份分享）、AI 辅助生成 SOP 片段、PDF/图片导入。
- L3/P2：SOP 对比(diff)、SOP 审批/状态流转 UI（草稿→已发布，模型已含 status）、内置行业包关联展示、富结构化 IR 编辑。
