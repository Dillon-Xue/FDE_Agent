# FDE Agent

本地优先的 SOP 驱动项目交付工作台（Web 原型）。当前发布 tag：**v1.2.0**（应用内部版本 v1.2.0）。

FDE Agent 面向咨询 / 交付团队，把沉淀的 SOP 模板与行业经验，结合具体项目资料，生成可执行的阶段计划与各阶段文档，并在阶段推进时做跨阶段联动核对，帮助团队少走弯路、对齐标准动作。本地优先存储（IndexedDB），可离线使用，未来通过 Electron 打包为桌面应用。

## 一、核心功能

- **7 阶段 SOP 工作流**：启动 → 业务调研 → 方案设计 → 环境部署 → 集成测试 → 验收交付 → 运维复盘，每阶段有标准输入 / 输出文档与任务。
- **17 个真实本地模板 1:1 还原**：覆盖 docx / xlsx / pptx，严格以用户本地 Obsidian 模板库为准（`D:\obsidian\Dillon\工作流程SOP\`），不允许私自增删改写；缺失内容留空 + 红字提示。
- **行业知识包**：13 个内置行业（医疗 / 金融 / 政务 / 制造 / 能源 / 零售 / 保险 / 航空航天 / 低空经济 / 储能 / 文娱 / 跨境电商 / 通用）+ 自定义行业扩展，提供各行业的 AI 切入点、风险清单、政策合规要求与阶段增强。
- **看板式阶段卡片**：项目详情页以 7 张 PlanCard 呈现各阶段，StageCard 头部四统计（关键任务 / 输入 / 输出 / 状态），支持折叠展开、时间窗（起止日期 + 剩余天数）。
- **文档编辑器**：基于模板 IR 递归渲染标题 / 表格 / 占位符，未填字段红字标记；共享模板按锚点裁剪到对应子章节（anchorId）。
- **跨阶段联动核对**：阶段输出确认后，扫描后续阶段的输入依赖，弹窗列出受影响文档，支持逐条修改 / 跳过。
- **LLM 辅助生成（接口就绪）**：结合项目资料 + 行业包，由 LLM 填充模板内容；已定义 CloudAIProvider 与 LocalOllamaProvider，可切换云端 / 本地模型。
- **模板管理（v1.2.0）**：设置页采用「左侧树 + 右侧详情」布局；支持对内置模板做「可视化编辑」或「docx 替换」；新增多文件批量导入，自动匹配模板并做契约校验。覆盖仅写入 `userTemplates` 表，内置模板永不修改；替换经契约校验（格式 / 体积≤10MB / 嵌入字体 / 结构 / 必需锚点）。支持单模板或一键还原。
- **SOP 模块（v1.2.0）**：独立的「SOP」页以表格列表管理标准作业程序（Markdown），含种子 SOP、导入（docx / .md）、与行业包双向关联；支持删除 SOP，删除前自动检查未结束项目引用。
- **行业管理（v1.2.0）**：13 个内置行业 + 自定义行业扩展，统一表格列表展示关联模型 / SOP / 模板集；支持删除任意行业，自定义行业物理删除，内置行业持久化隐藏，删除前均检查未结束项目引用。
- **导入 / 导出**：支持文档导出 docx / JSON / zip；新建向导内集成资料拖拽上传（独立 `/import` 路由已移除，导入能力保留在向导与 SOP 导入对话框）；模板支持多 docx 批量导入替换。
- **本地优先**：项目 / 文档 / 行业包 / 用户模板 / SOP 持久化于 IndexedDB（Dexie），无需后端。

## 二、技术栈

| 层 | 技术 | 用途 |
|----|------|------|
| 构建 | Vite 5 | 开发服务器 / 生产构建 |
| 框架 | React 18 + TypeScript 5 | 组件化 UI + 类型安全 |
| UI | MUI v5.16.7 | Material Design 组件 |
| 样式 | Tailwind CSS v3（preflight:false） | 原子化样式，与 MUI 共存 |
| 状态 | Zustand | 轻量全局状态 |
| 存储 | Dexie（IndexedDB） | 本地持久化 |
| 虚拟滚动 | react-window | 100+ 项目列表性能 |
| 路由 | React Router v6 | SPA 导航 |
| 文档 | 自研 DocEngine / Exporter | 模板填充、docx 生成与导出 |

## 三、系统架构

```
┌──────────────────────────────────────────────────────────┐
│                      App.tsx（应用壳）                      │
│  Rail（侧边导航）  +  TopBar（版本号 / AI 模式）  +  Outlet │
└───────────────────────────────┬──────────────────────────┘
                                 │
        ┌────────────────────────┼────────────────────────┐
        ▼                        ▼                         ▼
  DashboardPage           ProjectDetailPage         IndustryPacksPage
  （工作台 / 项目列表）     （项目详情 / 7 阶段）         （行业管理）
        │                        │
        ▼                        ▼
  NewProjectWizard         DocEditorPage ──► DocEditor / DocEngine / TemplateLoader
  （新建向导）              （文档编辑器）
                                 │
                    ┌────────────┴─────────────┐
                    ▼                          ▼
              downstreamAnalyzer          planGenerator
              （跨阶段影响分析）          （计划卡 / 文档 ID / 时间窗）
                    │                          │
        ┌───────────┴──────┐      ┌────────────┴────────────┐
        ▼                  ▼      ▼                         ▼
   templates(17)     sopStages(7)   industryPacks(13+)    useProjectStore(Dexie)
```

分层职责：
- **类型层 `types/`**：领域模型（Project / PlanCard / IOItem / IndustryPack / GeneratedDoc 等）与模板 IR（SectionNode / TemplateIR）。
- **数据层 `data/`**：纯函数、无状态的核心逻辑 —— `templates.ts`（17 模板）、`sopStages.ts`（7 阶段）、`planGenerator.ts`（计划与文档生成）、`downstreamAnalyzer.ts`（联动分析）、`industryPacks/`（行业包）。
- **服务层 `services/`**：`doc/`（DocEngine 填充引擎、模板解析 / 渲染 / docx 桥接）、`storage/`（Dexie 主力适配 + SQLite 占位）、`ai/`（云端 / 本地 Provider）、`export|import`（导入导出）。
- **状态层 `store/`**：Zustand 管理项目 / 行业包 / 设置，并由 Dexie 持久化。
- **UI 层 `components/` + `pages/`**：看板、文档编辑、工作台、向导等组件与路由级页面。

## 四、核心流程

### 4.1 创建项目

```
用户填表（OverviewForm）→ createProjectFromInput()
   → generatePlan() × 7 阶段 → generatePlanCard() × 7
   （每阶段生成 inputs / outputs / keyPeople / timeWindow / tasks）
   → Project 写入 Dexie → 工作台列表刷新
```

### 4.2 文档生成 / 编辑

```
点击输出物 → StageIOEditor.onOpenNew(templateId, ioItemId)
   → handleOpenNew() → buildStageDoc(project, templateId, ioName, ioItemId)
   → DocEngine.fillTemplate(fallbackIr, FillContext) → GeneratedDoc
   → saveDoc(Dexie) → 跳转 /projects/:id/doc/:docId
   → DocEditorPage 加载 → DocEditor 渲染（红字可编辑表单）
```

### 4.3 跨阶段联动核对

```
点击「✓ 确认」→ handleConfirmOutput(stageIdx, item)
   → downstreamAnalyzer.analyzeDownstreamImpact()
   → 扫描后续阶段 STAGE_INPUT_TEMPLATES 依赖
   → DownstreamCheckDialog 弹出（影响列表 + 修改 / 跳过）
```

## 五、目录结构

```
prototype/
├── src/
│   ├── App.tsx                  # 应用入口：Layout(Rail+TopBar)+路由表
│   ├── main.tsx                 # React 挂载
│   ├── theme.ts                 # MUI 主题
│   ├── routes.tsx               # 路由构造 + 导航项
│   ├── types/                   # 领域模型与模板 IR
│   │   ├── domain.ts            # Project/PlanCard/IOItem/IndustryPack/GeneratedDoc 等
│   │   ├── template.ts          # SectionNode / TemplateIR / SopTemplate
│   │   ├── ai.ts                # AiMode / AiProviderConfig
│   │   └── index.ts
│   ├── data/                    # 纯函数核心逻辑
│   │   ├── templates.ts         # 17 个 SOP 模板(fallbackIr)+映射常量
│   │   ├── sopStages.ts         # 7 阶段定义(keyRoles/durationWeight)
│   │   ├── planGenerator.ts     # 计划生成/makeDocId/parseDocId/时间窗
│   │   ├── commonContent.ts     # 项目级公共内容
│   │   ├── downstreamAnalyzer.ts# 跨阶段影响分析
│   │   └── industryPacks/       # 13 内置 + 自定义（index 聚合）
│   ├── services/
│   │   ├── doc/                 # DocEngine/TemplateLoader/Parser/Renderer/Docx*
│   │   ├── storage/             # StorageService/DexieAdapter/SqliteAdapter
│   │   ├── ai/                  # AIProvider/Manager/Cloud/LocalOllama/config
│   │   ├── export/Exporter.ts
│   │   └── import/Importer.ts
│   ├── store/                   # Zustand：useProjectStore/useIndustryStore/useSettingStore
│   ├── components/
│   │   ├── common/              # AiModeChip/RedField/RiskLight/StatusBadge
│   │   ├── kanban/              # PlanCard/StageCard/StageFlow/StageIOEditor/DownstreamCheckDialog
│   │   ├── doc/                 # DocEditor/TemplateIO
│   │   ├── workbench/           # StatsCards/FilterBar/ProjectGrid/ProjectCard/BatchBar
│   │   └── wizard/              # OverviewForm/IndustryPicker/ImportDropzone
│   ├── pages/                   # Dashboard/ProjectDetail/DocEditor/IndustryPacks/CommonContent/…
│   └── __tests__/               # 测试（setup/regression/docEngine/commonContent）
├── electron/                    # Electron 桌面壳（待打包）
├── docs/                        # 文档资源
├── index.html / package.json / vite.config.ts / tailwind.config.js / tsconfig*.json / vitest.config.ts
```

> 完整模块职责与数据模型关系，见仓库内 [ARCHITECTURE.md](./ARCHITECTURE.md)。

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

## 七、17 个 SOP 模板总览

| ID | 名称 | 格式 | 适用阶段 |
|----|------|------|---------|
| tpl-01 | 项目启动计划书 | docx | 阶段1 |
| tpl-02 | 业务调研报告 | docx | 阶段2 |
| tpl-03 | 需求规格说明书(PRD) | docx | 阶段2 |
| tpl-04 | 项目范围确认书 | docx | 阶段2 |
| tpl-05 | 概要设计文档 | docx | 阶段3 |
| tpl-06 | 接口文档 | docx | 阶段3 |
| tpl-07 | 部署方案说明书 | docx | 阶段3 |
| tpl-08 | 部署与运维手册 | docx | 阶段4 |
| tpl-09 | 部署验收报告 | docx | 阶段4 |
| tpl-10 | 版本规格说明书 | xlsx(5 sheet) | 阶段5 |
| tpl-11 | 测试报告 | docx | 阶段5 |
| tpl-12 | 交付验收测试用例 | xlsx(3 sheet) | 阶段5/6 |
| tpl-13 | 项目宣讲与培训材料 | pptx(12 页) | 阶段6 |
| tpl-14 | 项目验收报告 | docx | 阶段6 |
| tpl-15 | 系统运行效果评估报告 | docx | 阶段7 |
| tpl-16 | 项目复盘报告 | pptx(12 页) | 阶段7 |
| tpl-17 | 项目风险与问题跟踪表 | xlsx(5 表) | 阶段1/5 |

所有 `fallbackIr` 均 1:1 对应本地真实模板文件（基准校验 `real_template_outlines.txt`）。

## 八、快速开始

环境要求 Node 22.x。

```bash
npm install
npm run dev      # 本地开发预览
npm run build    # 生产构建到 dist/（tsc -b && vite build）
npm run test     # 单元测试（vitest，19 文件 / 100+ 用例基线）
```


| 检查项 | 命令 | 标准 |
|--------|------|------|
| 类型检查 | `npx tsc --noEmit` | 0 errors |
| 生产构建 | `npm run build` | 0 errors |
| 单元测试 | `npx vitest run` | 全绿 |

> 提示：`tsc --noEmit` 比 `tsc -b` 宽松，交付前务必跑 `npm run build`。

## 十、待实现功能

| 功能 | 状态 |
|------|------|
| 知识库 → SOP 模块 | v1.2.0 已实现（Markdown SOP + 双向关联 + 删除检查） |
| 设置 → 模板管理 | v1.2.0 已实现（左侧树 + 右侧详情 / 批量导入 / docx 替换 / 还原） |
| 行业管理删除 | v1.2.0 已实现（内置行业隐藏 + 自定义行业删除 + 未结束项目检查） |
| 独立 `/import` 路由 | v1.1.0 已移除（导入能力保留在向导与 SOP 导入对话框） |
| Electron 桌面打包 | 未开始 |
| LLM 真实接入 | 引擎与接口就绪（Cloud / LocalOllama；医疗 / 金融默认强制本地模型） |
| 跨阶段联动「修改」闭环 | MVP（跳转详情页，待补自动预填） |
| 单元测试覆盖扩充 | v1.2.0 已达 19 文件 / 100+ 用例 |

## 十一、版本与许可证

- 当前发布 tag：**v1.2.0**（应用内部版本号 1.2.0）。
- 许可证：内部项目，仅供团队使用。
