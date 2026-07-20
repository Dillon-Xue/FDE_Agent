# FDE Agent v1.1.0 — 系统架构与项目目录结构说明

> 版本：v1.1.0 | 更新日期：2026-07-21 | 项目路径：`D:\A_Study\FDE_Agent\prototype\`

---

## 一、系统定位

**FDE Agent（Full-lifecycle Delivery Coach / 交付教练）** 是一个 **本地优先的 SOP 驱动项目交付工作台**，面向咨询/交付团队，核心价值：

1. **SOP 模板驱动**：基于 7 阶段标准交付流程（启动→调研→方案→部署→测试→验收→复盘），每个阶段有对应的输入/输出文档模板
2. **行业知识包**：13 个内置行业 + 自定义行业扩展，提供各行业的 AI 切入点、风险清单、政策合规要求
3. **LLM 辅助生成**：结合项目资料 + 行业包内容，由 LLM 自动填充模板文档内容
4. **本地优先存储**：IndexedDB (Dexie) 持久化，无需后端服务；Electron 打包为桌面应用

---

## 二、技术栈

| 层 | 技术 | 用途 |
|---|------|------|
| 构建工具 | Vite 5 | 开发服务器、生产构建 |
| 前端框架 | React 18 | 组件化 UI |
| 语言 | TypeScript 5.x | 类型安全 |
| UI 组件库 | MUI v5.16.7 | Material Design 组件 |
| CSS 方案 | Tailwind CSS v3 (preflight:false) | 原子化样式（与 MUI 共存） |
| 状态管理 | Zustand | 轻量级全局状态 |
| 本地数据库 | Dexie (IndexedDB) | 项目/文档/行业包持久化 |
| 虚拟滚动 | react-window | 大列表性能（100+ 项目） |
| 路由 | React Router v6 | SPA 页面导航 |
| 文档导出 | 自定义 Exporter | docx / JSON / zip 导出 |

---

## 三、系统架构图

```
┌─────────────────────────────────────────────────────────────┐
│                        App.tsx (壳)                          │
│  ┌──────────┐  ┌─────────────────┐  ┌────────────────────┐  │
│  │  Rail    │  │    TopBar        │  │   <Outlet />       │  │
│  │ (侧边导航)│  │ (版本号/AI模式)  │  │   (路由内容区)     │  │
│  └──────────┘  └─────────────────┘  └────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                     ▼
  ┌─────────────┐    ┌──────────────┐     ┌────────────────┐
  │ DashboardPage│    │ ProjectDetail│     │IndustryPacksPage│
  │ (工作台)     │    │ Page(项目详情)│     │ (行业管理)     │
  └──────┬──────┘    └──────┬───────┘     └────────────────┘
         │                  │
         ▼                  ▼
  ┌─────────────┐  ┌─────────────────┐  ┌──────────────────┐
  │NewProject   │  │ DocEditorPage   │  │DownstreamCheckDialog│
  │ Wizard      │  │ (文档编辑器)    │  │ (跨阶段联动核对)  │
  └─────────────┘  └────────┬────────┘  └──────────────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
       ┌──────────┐  ┌──────────┐  ┌──────────────┐
       │ DocEditor │  │DocEngine │  │TemplateLoader│
       │(UI 渲染)  │  │(填充引擎) │  │(模板加载)    │
       └──────────┘  └──────────┘  └──────────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
       ┌──────────┐  ┌──────────┐  ┌──────────────┐
       │templates │  │sopStages │  │industryPacks  │
       │(17个模板)│  │(7阶段定义)│  │(13+行业包)   │
       └──────────┘  └──────────┘  └──────────────┘
                            │
              ┌─────────────┴─────────────┐
              ▼                           ▼
       ┌──────────────┐          ┌──────────────────┐
       │planGenerator │          │useProjectStore   │
       │(计划卡生成)   │◄────────►│(Zustand/Dexie)   │
       └──────────────┘          └──────────────────┘
```

---

## 四、数据流核心链路

### 4.1 创建项目流

```
用户填写表单 → OverviewForm → createProjectFromInput()
    ↓
generatePlan() × 7 阶段 → generatePlanCard() × 7
    ↓ (每阶段: inputs/outputs/keyPeople/timeWindow/tasks)
Project 对象写入 Dexie → Dashboard 列表刷新
```

### 4.2 文档生成/编辑流

```
用户点击输出物 → StageIOEditor.onOpenNew(templateId, ioItemId)
    ↓
handleOpenNew() → buildStageDoc(project, templateId, ioName, ioItemId)
    ↓
DocEngine.fillTemplate(fallbackIr, FillContext) → GeneratedDoc
    ↓
saveDoc(Dexie) → navigate(/projects/:id/doc/:docId)
    ↓
DocEditorPage 加载 → DocEditor 渲染(可编辑红字表单)
```

### 4.3 跨阶段联动核对流

```
用户点击「✓ 确认」→ handleConfirmOutput(stageIdx, item)
    ↓
downstreamAnalyzer.analyzeDownstreamImpact()
    ↓ 扫描后续阶段的 STAGE_INPUT_TEMPLATES 依赖
DownstreamCheckDialog 弹出(影响列表 + 修改/跳过)
```

---

## 五、目录结构与模块说明

```
prototype/
├── public/                      # 静态资源
├── src/
│   ├── App.tsx                  # ★ 应用入口：Layout(Rail+TopBar)+路由表
│   ├── main.tsx                 # React DOM 挂载点
│   ├── theme.ts                 # MUI 主题定制
│   ├── routes.tsx               # 路由路径构造器 + 导航项定义
│   │
│   ├── types/                   # ★ 类型定义层（领域模型）
│   │   ├── domain.ts           # 核心领域类型：Project/PlanCard/IOItem/IndustryPack/GeneratedDoc/TimeWindow/DownstreamImpact 等（IndustryPack 增 sopIds?）
│   │   ├── template.ts         # 模板 IR 类型：SectionNode(heading/table/placeholder)/TemplateIR/UserTemplate/ContractIssue/ContractResult
│   │   ├── sop.ts              # v1.1.0：SOP 领域模型（SopDoc/SopCategory/SopIndustryLink/SopStatus/SopFilter/SopVersion/SopSource）
│   │   ├── ai.ts               # AI 相关类型：AiMode/AiProviderConfig
│   │   └── index.ts            # 类型统一导出（含 sop）
│   │
│   ├── data/                    # ★ 数据层（纯函数/无状态）
│   │   ├── templates.ts        # ★ 17 个 SOP 模板定义（fallbackIr）+ 映射常量(STAGE_OUTPUT_TEMPLATES/STAGE_INPUT_TEMPLATES) + helper builders
│   │   ├── sopStages.ts        # 7 阶段定义(SopStage)：名称/关键角色(keyRoles)/时间权重(durationWeight)/输入输出/任务
│   │   ├── planGenerator.ts    # ★ 计划生成引擎：generatePlanCard/buildStageDoc/makeDocId/parseDocId/computeDateWindow/formatTimeWindow/createDemoProject
│   │   ├── commonContent.ts    # 项目级公共内容（去重后的共性字段）
│   │   ├── downstreamAnalyzer.ts# 跨阶段影响分析规则引擎
│   │   ├── anchorRequirements.ts# v1.1.0：REQUIRED_ANCHORS（遍历 STAGE_OUTPUT_TEMPLATES 反查必需锚点标题）
│   │   ├── seedSop.ts          # v1.1.0：buildSeedSops() 由 sopStages 7 阶段生成种子 SOP（source:'seed'）
│   │   └── industryPacks/      # 行业知识包（13 内置 + index 聚合，增 getIndustrySopIds/setIndustrySopIds）
│   │       ├── index.ts        # 行业包注册/查找/缓存/自定义包 CRUD
│   │       ├── medical.ts      # 医疗行业（等保三级/NMPA/ICD-10/IRB 等）
│   │       ├── finance.ts      # 金融行业（算法备案/反洗钱/隐私计算等）
│   │       ├── government.ts   # 政务行业（信创/等保三级/商密等）
│   │       ├── manufacturing.ts# 制造业（工业互联网/数字孪生/ITOT融合等）
│   │       ├── energy.ts       # 能源行业（双碳/新型电力系统等）
│   │       ├── retail.ts       # 零售行业
│   │       ├── insurance.ts    # 保险行业
│   │       ├── aerospace.ts    # 航空航天
│   │       ├── lowaltitude.ts  # 低空经济
│   │       ├── energystorage.ts# 储能
│   │       ├── entertainment.ts# 文娱
│   │       ├── crossborder.ts  # 跨境电商
│   │       └── general.ts      # 通用行业
│   │
│   ├── services/                # 服务层
│   │   ├── doc/                 # 文档处理服务
│   │   │   ├── DocEngine.ts    # ★ 模板填充引擎：fillTemplate() 将 fallbackIr + 项目上下文 → 可编辑文档节点树
│   │   │   ├── TemplateLoader.ts# 模板加载器（含真实文件名映射 SOP_REAL_FILE_NAMES）
│   │   │   ├── TemplateParser.ts# 模板解析（IR ↔ 序列化）
│   │   │   ├── FieldMatcher.ts # 字段匹配（模板占位符 ↔ 表单值）
│   │   │   ├── DocRenderer.ts  # 文档渲染（IR → 可视化组件）
│   │   │   ├── DocxParser.ts  # DOCX 文件解析（python-docx 桥接）
│   │   │   └── DocxRenderer.ts # DOCX 文件生成/导出
│   │   ├── template/            # v1.1.0：模板管理契约服务
│   │   │   ├── contractValidator.ts# docx 替换契约校验（格式/体积/字体/结构/必需锚点），导出 convertBracesToBrackets
│   │   │   └── templateResolver.ts  # getEffectiveIr()：用户覆盖优先，否则回退内置 fallbackIr
│   │   ├── storage/             # 存储抽象层
│   │   │   ├── StorageService.ts# 存储接口定义（CRUD: Project/Doc/Setting/CustomPack/Material/UserTemplate/Sop*）
│   │   │   ├── DexieAdapter.ts # ★ IndexedDB 实现（version3，新增 userTemplates/sopDocs/sopCategories/sopLinks/sopVersions + ensureSeedSop）
│   │   │   ├── SqliteAdapter.ts# SQLite 占位桩（Electron 主进程用，v1.1.0 新方法桩）
│   │   │   ├── schema.sql      # SQLite DDL（含 v1.1.0 新表）
│   │   │   └── index.ts        # 适配器工厂
│   │   ├── ai/                  # AI 服务层
│   │   │   ├── AIProvider.ts   # AI 接口定义
│   │   │   ├── AIProviderManager.ts# AI 提供者管理/切换
│   │   │   ├── CloudAIProvider.ts# 云端 AI（API 调用）
│   │   │   ├── LocalOllamaProvider.ts# 本地 Ollama
│   │   │   └── config.ts       # AI 配置
│   │   ├── export/Exporter.ts   # 导出服务（docx/JSON/zip）
│   │   └── import/Importer.ts   # 导入服务
│   │
│   ├── store/                   # Zustand 状态管理
│   │   ├── useProjectStore.ts  # ★ 项目状态（CRUD + hydrate/seed demo）
│   │   ├── useIndustryStore.ts # 行业包状态（自定义包 CRUD + 缓存）
│   │   ├── useSettingStore.ts  # 应用设置状态
│   │   ├── useSopStore.ts      # v1.1.0：SOP 状态（双向关联行业，ensureSeedSop/linkIndustry/setIndustrySopLinks 等）
│   │   └── useTemplateStore.ts # v1.1.0：用户模板覆盖状态（saveUserTemplate/deleteUserTemplate/resetAll）
│   │
│   ├── components/              # UI 组件
│   │   ├── common/              # 通用 UI 组件
│   │   │   ├── AiModeChip.tsx  # AI 模式标签
│   │   │   ├── RedField.tsx     # 红色未填标记
│   │   │   ├── RiskLight.tsx    # 风险灯(绿/黄/红)
│   │   │   ├── StatusBadge.tsx  # 状态徽标
│   │   │   └── index.ts
│   │   ├── kanban/              # 看板/阶段相关组件
│   │   │   ├── PlanCard.tsx     # 阶段卡片容器（折叠/展开切换 + 归档区）
│   │   │   ├── StageCard.tsx    # ★ 阶段摘要卡（关键任务/输入/输出/状态 4 统计 chip）
│   │   │   ├── StageFlow.tsx    # 阶段流程指示器（进度条）
│   │   │   ├── StageIOEditor.tsx# 输入/输出物编辑区（操作按钮/确认/上传）
│   │   │   └── DownstreamCheckDialog.tsx# 跨阶段核对结果弹窗
│   │   ├── doc/                 # 文档编辑组件
│   │   │   ├── DocEditor.tsx    # ★ 文档编辑器主组件（递归渲染 heading/table/leaf + 红字表单）
│   │   │   └── TemplateIO.tsx   # 文档级操作（导出 docx/JSON/zip）
│   │   ├── template/            # v1.1.0：模板管理组件
│   │   │   ├── IRNodeEditor.tsx # 递归编辑 SectionNode 树（标题/占位符/表格单元格）
│   │   │   └── ContractReport.tsx# 展示 ContractIssue 列表（error 红 / warn 黄）
│   │   ├── sop/                 # v1.1.0：SOP 组件
│   │   │   ├── SopEditor.tsx    # 左编辑 / 右 react-markdown+remark-gfm 预览
│   │   │   ├── SopListItem.tsx  # SOP 列表项（标题/状态/标签/收藏/关联行业数）
│   │   │   ├── SopImportDialog.tsx# 导入 docx(.md)：mammoth 抽文本 / .md 直读
│   │   │   └── SopIndustryLink.tsx# SOP 侧行业关联对话框（双向同步）
│   │   ├── industry/            # v1.1.0：行业侧组件
│   │   │   └── IndustrySopLink.tsx# 行业侧 SOP 关联对话框（仅自定义包可写）
│   │   ├── workbench/           # 工作台组件
│   │   │   ├── StatsCards.tsx   # 统计卡片行（总数/进行中/已完成等）
│   │   │   ├── FilterBar.tsx    # 筛选栏（搜索/行业/状态/阶段/排序）
│   │   │   ├── ProjectGrid.tsx  # 项目卡片网格（react-window 虚拟滚动）
│   │   │   ├── ProjectCard.tsx  # 单个项目卡片
│   │   │   └── BatchBar.tsx     # 批量操作栏
│   │   └── wizard/              # 向导组件
│   │       ├── OverviewForm.tsx # 新建项目·项目概述表单
│   │       ├── IndustryPicker.tsx# 行业选择器
│   │       └── ImportDropzone.tsx# 文件拖拽上传区（导入能力保留）
│   │
│   ├── pages/                   # 页面组件（路由级）
│   │   ├── DashboardPage.tsx    # 工作台首页（统计 + 项目列表 + 新建按钮）
│   │   ├── NewProjectWizard/
│   │   │   └── Wizard.tsx       # 新建项目向导（多步骤向导）
│   │   ├── ProjectDetailPage.tsx# ★ 项目详情页（7 阶段 PlanCard 列表 + 文档操作入口）
│   │   ├── StageCardPage.tsx    # 单阶段独立页（备用入口）
│   │   ├── DocEditorPage.tsx    # 文档编辑页（路由 /projects/:id/doc/:docId）
│   │   ├── CommonContentPage.tsx# 公共内容页（项目级共性字段管理）
│   │   ├── RequirementVersionsPage.tsx# 需求版本管理页
│   │   ├── IndustryPacksPage.tsx# 行业管理页（内置浏览/自定义新建/资料编辑 + SOP 关联入口）
│   │   ├── Settings/            # v1.1.0：设置（模板管理）
│   │   │   ├── SettingsLayout.tsx     # 设置壳（二级导航 + Outlet）
│   │   │   ├── TemplateManagerPage.tsx# 模板管理（17 模板列表 + 覆盖徽标 + 还原）
│   │   │   ├── TemplateEditorPage.tsx # 可视化编辑模板 IR（origin:'edit'）
│   │   │   └── TemplateReplacePage.tsx# docx 替换模板（origin:'replace'）
│   │   └── Sop/                 # v1.1.0：SOP 模块
│   │       ├── SopListPage.tsx  # SOP 列表（搜索/分类/收藏置顶/新建/导入）
│   │       ├── SopDetailPage.tsx# SOP 详情（Markdown 渲染 + 被哪些行业使用）
│   │       └── SopEditPage.tsx  # 新建/编辑 SOP（upsertSop）
│   │
│   └── __tests__/               # 测试
│       ├── setup.ts             # 测试环境配置
│       ├── regression.test.ts   # 回归测试
│       ├── commonContent.req3.test.tsx# 公共内容需求3测试
│       └── docEngine.req6.test.ts# 文档引擎需求6集成测试
│
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
├── vitest.config.ts
└── index.html
```

---

## 六、路由表

| 路径 | 页面 | 说明 |
|------|------|------|
| `/dashboard` | DashboardPage | 工作台首页 |
| `/projects/new` | NewProjectWizard | 新建项目向导 |
| `/projects/:id` | ProjectDetailPage | 项目详情（7 阶段） |
| `/projects/:id/stage/:n` | StageCardPage | 单阶段视图 |
| `/projects/:id/doc/:docId` | DocEditorPage | 文档编辑器 |
| `/projects/:id/common` | CommonContentPage | 公共内容管理 |
| `/projects/:id/versions` | RequirementVersionsPage | 需求版本管理 |
| `/industry-packs` | IndustryPacksPage | 行业管理（含 SOP 关联） |
| `/sop` | SopListPage | SOP 列表 |
| `/sop/new` | SopEditPage | 新建 SOP |
| `/sop/:id` | SopDetailPage | SOP 详情（Markdown 渲染） |
| `/sop/:id/edit` | SopEditPage | 编辑 SOP |
| `/settings` | SettingsLayout | 设置（模板管理入口） |
| `/settings/templates` | TemplateManagerPage | 模板管理（17 模板列表） |
| `/settings/templates/:id/edit` | TemplateEditorPage | 可视化编辑模板 IR |
| `/settings/templates/:id/replace` | TemplateReplacePage | docx 替换模板 |

---

## 七、核心数据模型关系

```
Project (1)
├── projectId, name, industryId, status, currentStage
├── period: { start, end }
├── common: CommonContent（项目级公共字段）
├── stages: PlanCard[7]          ← generatePlan() 生成
│   ├── stage (1-7), title
│   ├── timeWindow: { startDate, endDate, remainingDays }
│   ├── keyPeople: string[]      ← sopStages.keyRoles
│   ├── tasks: Task[]
│   ├── inputs: IOItem[]         ← templateIdForInput() 映射
│   │   └── { id, name, filled, templateId, docId? }
│   ├── outputs: IOItem[]        ← templateIdForOutput() 映射
│   └── audit: AuditResult
├── docs: GeneratedDoc[]         ← buildStageDoc() 创建
│   ├── docId, templateId, templateName
│   ├── sections: SectionNode[]  ← DocEngine.fillTemplate() 填充
│   └── version, completion
└── requirementVersion: string

SopTemplate (templates.ts TEMPLATES[])
├── templateId, name, format (docx/xlsx/pptx)
├── stages: number[]              ← 适用阶段
└── fallbackIr: SectionNode[]     ← 真实模板 1:1 还原

IndustryPack (industryPacks/)
├── id, name, description
├── painPoints, risks, aiEntryPoints
├── stageEnrichments[7]           ← 每阶段增强（notes/tasks/risks/archHints）
├── materials: PackMaterial[]    ← 行业参考资料
└── sopIds?: string[]            ← v1.1.0：关联 SOP（仅自定义包可写，内置 13 包只读）

UserTemplate (storage: userTemplates)        ← v1.1.0：用户模板覆盖（绝不动内置 TEMPLATES）
├── templateId, name, format (docx/xlsx/pptx)
├── stages: number[]              ← 适用阶段
├── ir: TemplateIR                ← 用户版 IR（替换内置 fallbackIr）
└── origin: 'replace' | 'edit'   ← 来源；createdAt / updatedAt

SopDoc (storage: sopDocs)                    ← v1.1.0：标准作业程序
├── id, title, content(Markdown), categoryId
├── tags: string[], status: 'draft'|'review'|'published'
├── favorite: boolean
├── industryIds: string[]        ← 双向关联（与 IndustryPack.sopIds / sopLinks 边表同步）
├── source: 'seed'|'import'|'manual'
└── version: number, createdAt / updatedAt
```

---

## 八、17 个 SOP 模板总览

| ID | 名称 | 格式 | 适用阶段 | 顶层节数 |
|-----|------|------|---------|---------|
| tpl-01 | 项目启动计划书 | docx | 阶段1 输出 | 9（含 §5-8 补全） |
| tpl-02 | 业务调研报告 | docx | 阶段2 输出 | 7 |
| tpl-03 | 需求规格说明书(PRD) | docx | 阶段2 输出 | 10 |
| tpl-04 | 项目范围确认书 | docx | 阶段2 输出 | 9 |
| tpl-05 | 概要设计文档 | docx | 阶段3 输出 | 9 |
| tpl-06 | 接口文档 | docx | 阶段3 输出 | 3 |
| tpl-07 | 部署方案说明书 | docx | 阶段3 输出 | 12 |
| tpl-08 | 部署与运维手册 | docx | 阶段4 输出 | 11 |
| tpl-09 | 部署验收报告 | docx | 阶段4 输出 | 9 |
| tpl-10 | 版本规格说明书 | xlsx(5 sheet) | 阶段5 输出 | 5 sheets |
| tpl-11 | 测试报告 | docx | 阶段5 输出 | 10 |
| tpl-12 | 交付验收测试用例 | xlsx(3 sheet) | 阶段5/6 输出 | 3 sheets |
| tpl-13 | 项目宣讲与培训材料 | pptx(12 页) | 阶段6 输出 | 12 slides |
| tpl-14 | 项目验收报告 | docx | 阶段6 输出 | 11 |
| tpl-15 | 系统运行效果评估报告 | docx | 阶段7 输出 | 12 |
| tpl-16 | 项目复盘报告 | pptx(12 页) | 阶段7 输出 | 12 slides |
| tpl-17 | 项目风险与问题跟踪表 | table(5 张) | 阶段1/5 输出 | 5 tables |

**真实性保证**：所有 `fallbackIr` 均 1:1 对应 `D:\obsidian\Dillon\工作流程SOP\` 下的真实文件（命名规则 `模板{序号}-{名字}.{格式}`），由 Python 抽取验证（基准文件 `real_template_outlines.txt`，767 行）。

---

## 九、质量保障

| 检查项 | 命令 | 标准 |
|--------|------|------|
| 类型检查 | `npx tsc --noEmit` | 0 errors |
| 生产构建 | `npm run build` (`tsc -b`) | 0 errors |
| 单元测试 | `npx vitest run` | 17/17 全绿 (3 files) |
| 注意 | `tsc --noEmit` 比 `tsc -b` 宽松，交付前务必跑 `npm run build` | |

---

## 十、待实现/规划中的功能

| 功能 | 优先级 | 当前状态 | 备注 |
|------|--------|---------|------|
| 知识库 → SOP 模块 | P1 | **v1.1.0 已实现** | Markdown SOP + 种子 7 条 + 分类/收藏/导入 + 与行业包双向关联 |
| 导入功能（独立路由） | P1 | **v1.1.0 已移除** | 导入能力保留在新建向导(ImportDropzone) 与 SOP 导入对话框 |
| 设置 → 模板管理 | P2 | **v1.1.0 已实现** | 可视化编辑 / docx 替换（契约校验）/ 单模板与一键还原 |
| Electron 打包 | P1 | 未开始 | 需 electron-builder 配置 |
| LLM 真实接入 | P0 | 引擎已就绪/接口已定义 | CloudAIProvider + LocalOllamaProvider |
| 跨阶段联动"修改"闭环 | P2 | MVP(跳转详情页) | 需补充自动预填建议内容 |
| 单元测试覆盖扩充 | P1 | 17 用例 baseline | v1.1.0 契约校验/解析逻辑待测（由 QA 负责） |
