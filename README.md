# FDE Agent

> 面向交付团队的本地优先项目工作台：把散落的行业知识、流程规范与文档模板，收口到「行业」这一核心维度，让不同专班的人员都能基于企业沉淀快速生成计划、撰写过程文档、跟踪需求变更。

当前发布 tag：**v1.2.0**

---

## 一、产品定位

FDE Agent 定位于「行业化项目交付助手」。

在企业内部，市场、售前、交付往往按行业划分专班，医疗、金融、制造等团队各自沉淀了一套行业知识库、项目流程和文档模板。这些资产分散在个人电脑、共享盘或聊天记录里，导致：

- 跨行业支持时复用困难，新人上手慢；
- 过程文档撰写占用大量交付人力；
- 需求反复变更后，历史版本散失，难以追溯「为什么回到第一版」。

FDE Agent 尝试把上述资产数字化，并以「行业」为主线组织起来：每个行业绑定一套知识库、流程 SOP 和文档模板。当具体商机进入系统后，系统结合该行业的沉淀与商机资料，辅助生成项目计划、里程碑和输出物，让员工能够跨行业、标准化地管理交付过程。

---

## 二、我们试图解决的三个问题

### 1. 行业知识壁垒，难以快速复用

企业内部按行业划分团队后，经验往往沉淀在少数骨干脑中。当需要临时支援另一个行业时，找不到可用的行业术语、合规要求、风险清单和参考文档，导致项目启动缓慢。

### 2. 文档撰写与管理消耗大量人力

项目启动后，计划书、调研报告、PRD、验收材料等过程文档需要反复编写、排版、对齐。大量时间花在格式和搬运上，而不是业务判断上。

### 3. 需求变更后，历史文档难以追溯

B 端项目的需求经常变来变去，有时甚至回到最初方案。传统方式下，文档版本靠人工命名或邮件留存，变更前后的完整快照难以快速比对和下载。

---

## 三、设计思路：以行业为收口，四份输入材料生成一整套交付物

系统的核心组织单元是「行业」。每个行业可以关联三类企业资产：

- **A. 行业知识包**：政策合规、业务痛点、AI 切入点、风险清单、常见干系人等；
- **B. 项目流程（SOP）**：该行业推荐的项目阶段、准入准出条件、关键任务与产出物；
- **C. 过程文档模板**：与 SOP 阶段一一对应的 docx / xlsx / pptx 模板，含标准章节与占位符。

当一线人员拿到一个具体商机时，只需补充：

- **D. 项目商机资料**：客户背景、范围、预算、周期、关键需求等。

系统以「行业」为桥梁，把 A + B + C 与 D 拼接成完整上下文，通过大模型生成：

1. 项目总体计划与 7 阶段里程碑；
2. 每个阶段需要产出的文档清单；
3. 按模板结构自动填充的初版文档内容。

生成结果本地存储，员工可在此基础上查看、编辑、导出，并在需求变更时自动快照历史版本。

---

## 四、核心功能

### 1. 跨行业项目创建与文档自动生成

选择行业后新建项目，填写商机资料，系统自动拉取该行业关联的知识包、SOP 和模板集，生成项目计划与阶段输出物。支持一键导出全部文档为 docx / zip，方便外部交付。

### 2. 在线文档查看与阶段联动更新

所有生成文档支持在线查看与编辑。当某一阶段的输出物被确认或修改后，系统会扫描后续阶段的输入依赖，提示受影响文档并支持联动更新，减少人工逐份检查的成本。

### 3. 需求变更自动快照与版本追溯

提交需求变更后，系统自动为当前项目所有文档生成快照。历史版本可在线查看、对比和下载，帮助团队快速回答「变更前是什么样」「为什么回到这版」。

### 4. 本地优先与模型安全策略

项目数据、行业资料、生成的文档均保存在本地 IndexedDB，无需后端即可离线使用。模型调用支持云端与本地 Ollama 两种模式，并可按行业配置：医疗、金融等敏感行业默认强制走本地模型，未配置本地模型时禁用云端入口。

---

## 五、典型业务流程

```
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│  选择行业     │ ──▶ │  新建项目     │ ──▶ │  填写商机资料     │
└──────────────┘     └──────────────┘     └──────────────────┘
         │                                              │
         │          系统自动拉取该行业的                 │
         │          A 知识包 / B SOP / C 模板集          │
         │◀─────────────────────────────────────────────┘
         ▼
┌────────────────────────────────────────────────────────────┐
│  大模型结合 A+B+C+D 生成：                                    │
│  · 项目计划与 7 阶段里程碑                                    │
│  · 各阶段输出物清单                                          │
│  · 按模板填充的初版文档                                       │
└────────────────────────────────────────────────────────────┘
         │
         ▼
┌────────────────────────────────────────────────────────────┐
│  项目执行与文档管理：                                         │
│  · 在线查看 / 编辑文档                                        │
│  · 阶段输出确认后联动更新后续文档                              │
│  · 需求变更时自动快照历史版本                                  │
│  · 一键导出全部交付物                                         │
└────────────────────────────────────────────────────────────┘
```

---

## 六、系统架构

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
- **状态层 `store/`**：Zustand 管理项目 / 行业包 / SOP / 模板 / 设置，并由 Dexie 持久化。
- **UI 层 `components/` + `pages/`**：看板、文档编辑、工作台、向导等组件与路由级页面。

完整模块职责与数据模型关系，见仓库内 [ARCHITECTURE.md](./ARCHITECTURE.md)。

---

## 七、目录结构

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
│   ├── store/                   # Zustand：useProjectStore/useIndustryStore/useSopStore/useTemplateStore/...
│   ├── components/
│   │   ├── common/              # AiModeChip/RedField/RiskLight/StatusBadge
│   │   ├── kanban/              # PlanCard/StageCard/StageFlow/StageIOEditor/DownstreamCheckDialog
│   │   ├── doc/                 # DocEditor/TemplateIO
│   │   ├── workbench/           # StatsCards/FilterBar/ProjectGrid/ProjectCard/BatchBar
│   │   └── wizard/              # OverviewForm/IndustryPicker/ImportDropzone
│   ├── pages/                   # Dashboard/ProjectDetail/DocEditor/IndustryPacks/CommonContent/…
│   └── __tests__/               # 测试（setup/regression/docEngine/commonContent/…）
├── electron/                    # Electron 桌面壳（待打包）
├── docs/                        # 文档资源
├── index.html / package.json / vite.config.ts / tailwind.config.js / tsconfig*.json / vitest.config.ts
```

---

## 八、路由表

| 路径 | 页面 | 说明 |
|------|------|------|
| `/dashboard` | DashboardPage | 工作台首页 / 项目列表 |
| `/projects/new` | NewProjectWizard | 新建项目向导 |
| `/projects/:id` | ProjectDetailPage | 项目详情（7 阶段看板） |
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
| `/settings/templates` | TemplateManagerPage | 模板管理（左侧树 + 右侧详情） |
| `/settings/templates/:id/edit` | TemplateEditorPage | 可视化编辑模板 IR |
| `/settings/templates/:id/replace` | TemplateReplacePage | docx 替换模板 |

---

## 九、17 个 SOP 过程文档模板总览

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

---

## 十、如何使用

环境要求 Node 22.x。

```bash
npm install
npm run dev      # 本地开发预览
npm run build    # 生产构建到 dist/（tsc -b && vite build）
npm run test     # 单元测试（vitest，19 文件 / 100+ 用例）
```

| 检查项 | 命令 | 标准 |
|--------|------|------|
| 类型检查 | `npx tsc --noEmit` | 0 errors |
| 生产构建 | `npm run build` | 0 errors |
| 单元测试 | `npx vitest run` | 全绿 |

> 提示：`tsc --noEmit` 比 `tsc -b` 宽松，交付前务必跑 `npm run build`。

### 首次使用建议

1. 进入「行业」页，查看内置行业或新建自定义行业；
2. 为行业关联 AI 模型、SOP 和模板集；
3. 进入「新建项目」，选择行业并填写商机资料；
4. 系统自动生成 7 阶段计划与各阶段输出物；
5. 在项目详情页查看、编辑、导出文档；
6. 需求变更时，在版本管理页提交变更，系统自动快照历史文档。

---

## 十一、待实现功能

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

---

## 十二、版本与许可证

- 当前发布 tag：**v1.2.0**（应用内部版本号 1.2.0）。
- 许可证：内部项目，仅供团队使用。
