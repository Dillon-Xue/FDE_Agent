# FDE Agent v1.2.0 系统架构设计 + 任务分解

> 版本：v1.2.0 ｜ 作者：架构师（高见远）｜ 基线：v1.1.0（Vite + React 18 + TS + MUI v5 + Tailwind + zustand + Dexie/IndexedDB）
> 配套输入：`docs/PRD-v1.2.0.md`、现有 `src/` 代码、已确认决策（用户拍板 + 主理人默认）
> 本文件为工程师分批实现的**唯一事实来源**；类图见 `docs/class-diagram.mermaid`，时序图见 `docs/sequence-diagram.mermaid`

---

## 0. 实现方案与框架选型

**结论：沿用现有技术栈，不引入新运行时框架。** 五大模块（A SOP 重构 / B 模板集 / C 归档导出 / D AI 模型 / E 行业关联体系）全部在既有 Vite + React + MUI + zustand + Dexie 体系内增量落地。

| 模块 | 落地方式 | 关键技术点 |
|------|----------|-----------|
| A SOP 重构 | `SopDoc.content` 由「7 阶段碎片」改为「整篇 Markdown」；列表/详情连续渲染（已用 `ReactMarkdown`）；种子重建为完整文档 | 复用 `seedSop.ts` 重写 `buildSeedSops()`；注入 SOP 方法论到计划卡（P1 `extractSopMethodology`） |
| B 模板集 | 新增 `TemplateSet` 实体 + `useTemplateSetStore` + `templateSets` 表；模板管理页改为「左侧集树 + 右侧成员」 | 创建项目按 `industry.templateSetId.templateIds` 生成文档，缺省回退全量 17 |
| C 归档导出 | `RequirementVersion.docsSnapshot` 存真实文档内容；复用 `DocRenderer.renderToDocx` + 既有 `JSZip`/`file-saver` 打包 zip | 归档页展示文档列表 + 「导出全部 zip」「导出单篇」 |
| D AI 模型 | 新增 `AiModel` 实体 + `useAiModelStore` + `aiModels` 表；设置页新增「AI 模型配置」二级导航 | 原型阶段明文存 IndexedDB（`apiKey` 密码框不回显） |
| E 行业关联（核心） | `IndustryPack` 增三个**可空单数**外键 `modelId?/sopId?/templateSetId?`（替换原 `sopIds[]`）；集中到 `industryAssocService` 读写；卡片/详情内联三关联 Chip + 下拉编辑 + 跳转过滤 | 1:1:1 天然由单数外键强制；内置 13 包放开写权限（用 `industry_overrides` 表持久化） |

**依赖确认**：`jszip@^3.10.1`、`file-saver@^2.0.5`、`@types/jszip` 在 `package.json` **已存在**（见下文 §5）。一键导出 zip **无需新增任何依赖**。

**存储版本策略**：现有 Dexie 已 `version(3)`。本期新增 3 张表（`templateSets` / `aiModels` / `industryOverrides`），需 **`db.version(4)` 增量升级**。`docsSnapshot` 与 `bound*` 是现有表（`versions` / `projects`）内的 JSON/对象字段，Dexie 无需改 schema，仅需改 TS 接口；SQLite 侧需补列（见 §8）。

---

## 1. 文件列表及相对路径

> 图例：**【新】** = 新建，**【改】** = 修改现有文件。路径相对 `src/`。

### 1.1 类型层（types/）
| 文件 | 动作 | 说明 |
|------|------|------|
| `types/domain.ts` | 【改】 | `IndustryPack` 增 `modelId?/sopId?/templateSetId?`，**删除** `sopIds?`；`Project` 增 `boundModelId?/boundSopId?/boundTemplateSetId?`；`RequirementVersion` 增 `docsSnapshot?: ArchivedDoc[]`（同文件内新增 `ArchivedDoc` 接口） |
| `types/aiModel.ts` | 【新】 | 新增 `AiModel` 接口 |
| `types/templateSet.ts` | 【新】 | 新增 `TemplateSet` 接口 |
| `types/sop.ts` | 【改】 | 更新 `SopDoc` 注释（整篇文档语义）；可选增 `summary?: string` 供列表卡摘要 |
| `types/index.ts` | 【改】 | 导出 `AiModel` / `TemplateSet` / `ArchivedDoc` |

### 1.2 数据层（data/）
| 文件 | 动作 | 说明 |
|------|------|------|
| `data/industryPacks/index.ts` | 【改】 | 增 `OVERRIDES` 缓存 + `hydrateIndustryCache` 加载 override；`getIndustryPack` 合并 override 三外键；**放开内置包写守卫**（删除 `setIndustrySopIds` 内 `if (builtin) return;`）；新增 `getIndustryAssoc`/`setIndustryAssoc` 经 `industryAssocService` |
| `data/seedSop.ts` | 【改】 | `buildSeedSops()` 重写为**完整文档**：`sop-med`（医疗行业 SOP，整篇 7 阶段方法论）+ `sop-gen`（通用 FDE 工程师工作 SOP） |
| `data/seedTemplateSet.ts` | 【新】 | `buildSeedTemplateSets()` → 1 个 `tplset-med`（医疗行业模板集，含 tpl-01~tpl-17） |
| `data/seedAiModel.ts` | 【新】 | `buildSeedAiModels()` → `aimodel-local-ollama`（local）+ `aimodel-cloud-qwen`（cloud） |
| `data/seedIndustryAssoc.ts` | 【新】 | `ensureSeedIndustryAssoc()` → 写 medical 三关联（modelId/sopId/templateSetId）+ general 关联通用 SOP |
| `data/planGenerator.ts` | 【改】 | `createProjectFromInput` 快照 `bound*` + 注入 SOP 方法论；`generateProjectDocs` 支持 `templateIds?` 参数；新增 `extractSopMethodology` / `regenerateWithConfig` |

### 1.3 存储层（services/storage/）
| 文件 | 动作 | 说明 |
|------|------|------|
| `services/storage/StorageService.ts` | 【改】 | 接口增 `aiModels` / `templateSets` / `industryOverrides` 读写方法（共约 12 个） |
| `services/storage/DexieAdapter.ts` | 【改】 | `version(4)` 声明 3 张新表；实现新表 CRUD；`ensureSeedSop` 调用新 `buildSeedSops` |
| `services/storage/schema.sql` | 【改】 | 新增 `ai_models` / `template_sets` / `industry_overrides` 表；`requirement_versions` 增 `docs_snapshot_json`；`projects` 增 `bound_model_id/bound_sop_id/bound_template_set_id` |
| `services/storage/SqliteAdapter.ts` | 【改】 | 同步实现新表/新列（prod Electron 路径） |

### 1.4 服务层（services/）
| 文件 | 动作 | 说明 |
|------|------|------|
| `services/industryAssocService.ts` | 【新】 | **行业关联唯一读写入口**：`getAssoc/setAssoc`、`getIndustriesBySop/ByTemplateSet/ByModel`、`diffWithBound(project)`；双写维护 `SopDoc.industryIds` / `TemplateSet.industryIds` / `AiModel.industryIds` |
| `services/projectRegenService.ts` | 【新】 | 重新生成：归档当前文档 → 按新配置生成计划/文档 → 合并用户已填字段 → 更新 `bound*` |
| `services/export/Exporter.ts` | 【改】 | 新增 `exportVersionDocs(version, archivedDocs)`（zip）与 `exportSingleArchivedDoc(doc)`（单篇 docx） |

### 1.5 状态层（store/）
| 文件 | 动作 | 说明 |
|------|------|------|
| `store/useSopStore.ts` | 【改】 | `hydrate` 调新版 `ensureSeedSop`；关联接口改单值（保留 `industryIds` 维护，由 `industryAssocService` 调用） |
| `store/useTemplateSetStore.ts` | 【新】 | 模板集状态：`hydrate/refresh/saveTemplateSet/deleteTemplateSet/getTemplateSet/listTemplateSets`；hydrate 调 `ensureSeedTemplateSet` |
| `store/useAiModelStore.ts` | 【新】 | AI 模型状态：`hydrate/refresh/saveAiModel/deleteAiModel/getAiModel/listAiModels`；hydrate 调 `ensureSeedAiModel` |
| `store/useIndustryStore.ts` | 【改】 | `hydrate` 在加载自定义包后调 `ensureSeedIndustryAssoc`；版本 bump |
| `store/useProjectStore.ts` | 【改】 | 新增 `regenerateProject(id, next)` 薄封装（逻辑在 `projectRegenService`） |
| `store/useSettingStore.ts` | 不改 | （D 模块改用新 `AiModel` 实体；`sensitiveMap` 仍可用于 AI 模式默认映射，可选保留） |

### 1.6 UI 组件层（components/）
| 文件 | 动作 | 说明 |
|------|------|------|
| `components/industry/IndustryAssocEditor.tsx` | 【新】 | 通用三关联弹层：3 个下拉（模型/SOP/模板集，含「不关联」），保存调 `industryAssocService.setAssoc` 后刷新相关 store |
| `components/industry/IndustryAssocChips.tsx` | 【新】 | 三关联 Chip 展示（名称 / 未设置）+ 点击跳转（带 `?industry=`） |
| `components/industry/IndustrySopLink.tsx` | 【改】 | 重构为复用 `IndustryAssocEditor`（或直接删除，由详情页改用 `IndustryAssocEditor`） |
| `components/sop/SopListItem.tsx` | 【改】 | 卡片展示：标题 + 摘要（content 前 N 字 / `summary`）+ 行业标签 Chip + 状态 + 收藏 |
| `components/sop/SopIndustryLink.tsx` | 【改】 | 复用 `IndustryAssocEditor` 的 SOP 单项，或简化为跳转 |
| `components/template/TemplateSetTree.tsx` | 【新】 | 模板管理页左侧「模板集」树/标签 |
| `components/common/ChangeBanner.tsx` | 【新】 | 项目详情顶部变更横幅（含「按原配置继续」「按新配置重新生成」） |

### 1.7 页面层（pages/）
| 文件 | 动作 | 说明 |
|------|------|------|
| `pages/IndustryPacksPage.tsx` | 【改】 | 卡片底部加三 Chip + 「管理关联」按钮；详情 Dialog 加「关联配置」小节（Chip + 跳转 + 更换）；接 `IndustryAssocEditor` |
| `pages/Sop/SopListPage.tsx` | 【改】 | 读 `?industry=` 过滤为仅该行业关联的 1 个 SOP；提供「清除过滤」 |
| `pages/Sop/SopDetailPage.tsx` | 【改】 | 读 `?industry=` 高亮来源行业；整篇渲染已支持，无需改渲染 |
| `pages/Settings/SettingsLayout.tsx` | 【改】 | 二级导航新增「AI 模型配置」项 |
| `pages/Settings/TemplateManagerPage.tsx` | 【改】 | 左侧 `TemplateSetTree` + 右侧成员模板；读 `?industry=` 过滤到该行业模板集 |
| `pages/Settings/AiModelManagerPage.tsx` | 【新】 | AI 模型列表 + 新增/编辑/删除（密码框不回显） |
| `pages/RequirementVersionsPage.tsx` | 【改】 | 保存时收集 `docsSnapshot`；版本详情展示文档列表（名称/格式/阶段）；「导出全部 zip」「导出单篇」 |
| `pages/ProjectDetailPage.tsx` | 【改】 | 顶部按 `diffWithBound` 显示 `ChangeBanner`；「按新配置重新生成」调 `projectRegenService` |
| `pages/NewProjectWizard/Wizard.tsx` | 【改】 | 确认步展示所选行业已关联的配置摘要（模型/SOP/模板集）；`createProjectFromInput` 已含 `bound*` |

### 1.8 路由 / 入口
| 文件 | 动作 | 说明 |
|------|------|------|
| `routes.tsx` | 【改】 | 增 `settingsAiModels`；约定 `?industry=` 过滤参数 |
| `App.tsx` | 【改】 | 注册 `/settings/ai-models` 路由；`Layout` 启动对各 store 调 `hydrate`（含新 store + `ensureSeedIndustryAssoc`） |

### 1.9 钩子 / 测试
| 文件 | 动作 | 说明 |
|------|------|------|
| `hooks/useIndustryFilter.ts` | 【新】 | 读取 `useSearchParams()` 的 `industry`，返回 `industryId \| null` |
| `__tests__/templateSet.test.ts` | 【新】 | 模板集增删 + 行业 1:1 绑定 |
| `__tests__/industryAssoc.test.ts` | 【新】 | 1:1:1 替换语义 + 内置包写 + 反向派生 |
| `__tests__/archiveExport.test.ts` | 【新】 | docsSnapshot 归档 + 导出 zip 含全部 doc |
| `__tests__/aiModel.test.tsx` | 【新】 | AI 模型增删改持久化 |
| `__tests__/regression.test.ts` 等 | 不改 | 既有回归测试需全绿 |

---

## 2. 数据结构与接口（类型签名 + 类图）

### 2.1 关键类型签名（TS）

```ts
// ===== types/aiModel.ts（新）=====
/** AI 模型配置（云上 / 本地）。原型阶段 apiKey 明文存 IndexedDB。 */
export interface AiModel {
  id: string;            // 如 aimodel-local-ollama / aimodel-cloud-qwen
  name: string;          // 展示名
  type: 'cloud' | 'local';
  baseUrl: string;       // 本地可为 http://localhost:11434
  modelName: string;     // 如 qwen-max / llama3
  apiKey?: string;       // 云上必填，本地可空；UI 密码框不回显
  note?: string;
}

// ===== types/templateSet.ts（新）=====
/** 模板集：一组模板（tpl-01~tpl-17）的集合。行业 1:1 关联。 */
export interface TemplateSet {
  id: string;            // 如 tplset-med
  name: string;          // 如 医疗行业模板集
  templateIds: string[]; // 成员模板 id 列表
  industryIds: string[]; // 反向：哪些行业关联了本集（由 industryAssocService 维护）
}

// ===== types/domain.ts（改：IndustryPack 三外键）=====
export interface IndustryPack {
  industryId: IndustryId;
  name: string;
  version: string;
  depth: PackDepth;
  knowledge: IndustryKnowledge;
  stageEnrichments: Partial<Record<number, StageEnrichment>>;
  complianceChecks: ComplianceCheck[];
  painPoints: PainPoint[];
  risks: RiskPoint[];
  aiEntryPoints: AIEntry[];
  custom?: boolean;
  status?: PackStatus;
  description?: string;
  materials?: PackMaterial[];
  // —— 1:1:1 行业关联（替换原 sopIds?: string[]）——
  modelId?: string;        // 关联 AiModel.id
  sopId?: string;          // 关联 SopDoc.id
  templateSetId?: string;  // 关联 TemplateSet.id
}

// ===== types/domain.ts（改：Project 快照 bound*）=====
export interface Project {
  // ...既有字段...
  aiMode: AiMode;
  // 创建时快照的行业关联配置（用于与后续行业配置变更比对，驱动重生成横幅）
  boundModelId?: string | null;
  boundSopId?: string | null;
  boundTemplateSetId?: string | null;
  stages: PlanCard[];
  requirementVersion: string;
}

// ===== types/domain.ts（改：RequirementVersion + 新增 ArchivedDoc）=====
/** 归档文档快照（GeneratedDoc 的内容镜像，去 projectId，可独立渲染/导出）。 */
export interface ArchivedDoc {
  docId: string;
  templateId: string;
  templateName: string;
  format: DocFormat;
  stage: number;
  version: string;
  sections: SectionNode[];
  fieldMap: FieldMap;
  completion: number;
  redFieldCount: number;
}

export interface RequirementVersion {
  projectId: string;
  version: string;
  createdAt: string;
  snapshot: { overview: ProjectOverview; common: CommonContent };
  linkedDocs: string[];      // 索引（保留）
  docsSnapshot?: ArchivedDoc[]; // 新增：真实文档内容快照
  changeNote: string;
}

// ===== types/sop.ts（改：注释更新，可选 summary）=====
export interface SopDoc {
  id: string;
  title: string;
  categoryId?: string;
  content: string;        // 整篇 Markdown（不再阶段碎片）
  summary?: string;       // 列表卡摘要（可选，seed 时填）
  tags: string[];
  status: SopStatus;
  favorite: boolean;
  industryIds: string[];  // 反向，由 industryAssocService 维护
  source: 'seed' | 'user' | 'import';
  version: number;
  createdAt: string;
  updatedAt: string;
}
```

### 2.2 类图（见 `docs/class-diagram.mermaid`）

```mermaid
classDiagram
    class IndustryPack {
        +string industryId
        +string name
        +IndustryKnowledge knowledge
        +string modelId$
        +string sopId$
        +string templateSetId$
    }
    class AiModel {
        +string id
        +string name
        +'cloud'|'local' type
        +string baseUrl
        +string modelName
        +string apiKey$
        +string note$
    }
    class SopDoc {
        +string id
        +string title
        +string content
        +string summary$
        +string[] tags
        +SopStatus status
        +boolean favorite
        +string[] industryIds
        +string source
        +number version
    }
    class TemplateSet {
        +string id
        +string name
        +string[] templateIds
        +string[] industryIds
    }
    class Project {
        +string projectId
        +string industryId
        +AiMode aiMode
        +string boundModelId$
        +string boundSopId$
        +string boundTemplateSetId$
        +PlanCard[] stages
    }
    class RequirementVersion {
        +string projectId
        +string version
        +object snapshot
        +string[] linkedDocs
        +ArchivedDoc[] docsSnapshot$
    }
    class ArchivedDoc {
        +string docId
        +string templateId
        +string templateName
        +DocFormat format
        +number stage
        +SectionNode[] sections
        +FieldMap fieldMap
    }
    class GeneratedDoc {
        +string docId
        +string projectId
        +string templateId
        +SectionNode[] sections
    }
    IndustryPack "1" o-- "0..1" AiModel : modelId
    IndustryPack "1" o-- "0..1" SopDoc : sopId
    IndustryPack "1" o-- "0..1" TemplateSet : templateSetId
    SopDoc "1" *-- "0..*" IndustryPack : industryIds(反向)
    TemplateSet "1" *-- "0..*" IndustryPack : industryIds(反向)
    AiModel "1" *-- "0..*" IndustryPack : industryIds(反向)
    TemplateSet "1" o-- "many" SopTemplate : templateIds
    Project "1" o-- "0..1" AiModel : boundModelId
    Project "1" o-- "0..1" SopDoc : boundSopId
    Project "1" o-- "0..1" TemplateSet : boundTemplateSetId
    RequirementVersion "1" *-- "0..*" ArchivedDoc : docsSnapshot
    GeneratedDoc <|-- ArchivedDoc
```

---

## 3. 程序调用流程（时序图）

### 3.1 (a) 创建项目——按行业关联配置生成计划 + 文档

```mermaid
sequenceDiagram
    actor User
    participant Wizard as 新建项目向导
    participant PG as planGenerator
    participant IP as industryPacks
    participant DOC as DocEngine
    participant Store as useProjectStore
    participant DB as StorageService

    User->>Wizard: 选行业 + 填概述 → 生成
    Wizard->>PG: createProjectFromInput(input)
    PG->>IP: getIndustryPack(industryId)
    IP-->>PG: pack(含 modelId/sopId/templateSetId)
    PG->>PG: 快照 boundModelId/boundSopId/boundTemplateSetId
    PG->>PG: extractSopMethodology(pack.sopId) → 注入 7 阶段卡 notes/risks
    PG-->>Wizard: Project(含 stages)
    Wizard->>DOC: generateProjectDocs(project, attachments, templateIds?)
    DOC->>IP: 取 industry.templateSetId.templateIds(缺省全量17)
    loop 每个 templateId
        DOC->>DOC: fillTemplate(IR, ctx)
    end
    DOC-->>Wizard: GeneratedDoc[]
    Wizard->>Store: addProject(project, docs)
    Store->>DB: saveProject / saveDoc
    Wizard->>User: 跳转项目详情
```

### 3.2 (b) 行业关联修改 → 项目变更横幅 → 按新配置重新生成

```mermaid
sequenceDiagram
    actor Admin
    participant Editor as IndustryAssocEditor
    participant Svc as industryAssocService
    participant IP as industryPacks
    participant DB as StorageService
    participant Detail as ProjectDetailPage
    participant Regen as projectRegenService

    Admin->>Editor: 改 medical.sopId / templateSetId
    Editor->>Svc: setAssoc('medical', {sopId, templateSetId})
    Svc->>IP: 写 override/customPack(3 FK)
    Svc->>DB: saveIndustryOverride / saveCustomPack
    Svc->>Svc: 双写 SopDoc.industryIds / TemplateSet.industryIds
    Svc-->>Editor: 成功 → 刷新相关 store

    Note over Detail: 已有 proj-med-001 的 bound* ≠ 当前行业配置
    Detail->>Svc: diffWithBound(project)
    Svc-->>Detail: changed=true, fields=[sop, templateSet]
    Detail-->>Admin: 顶部显示 ChangeBanner(变更横幅)

    Admin->>Detail: 点击「按新配置重新生成」
    Detail->>Regen: regenerateWithConfig(project, newConfig)
    Regen->>DB: saveVersion(归档当前文档 → docsSnapshot)
    Regen->>Svc: 取新 sopId/templateSetId
    Regen->>PG: generatePlan(注入新 SOP 方法论)
    Regen->>DOC: generateProjectDocs(新 templateSet.templateIds)
    Regen->>Regen: 按 docId+sectionId 合并用户已填字段
    Regen->>Store: updateProject(更新 bound* 为新配置)
    Regen-->>Detail: 刷新完成
```

### 3.3 (c) 归档 → 文档快照 → 一键导出 zip

```mermaid
sequenceDiagram
    actor User
    participant Ver as RequirementVersionsPage
    participant Store as useProjectStore
    participant DB as StorageService
    participant Exp as Exporter
    participant DR as DocRenderer
    participant Zip as JSZip

    User->>Ver: 保存当前快照
    Ver->>Store: loadDocs(projectId)
    Store->>DB: listDocs
    DB-->>Ver: GeneratedDoc[]
    Ver->>Ver: 映射为 ArchivedDoc[](docsSnapshot)
    Ver->>DB: saveVersion({docsSnapshot, linkedDocs})
    Ver-->>User: 版本已存

    User->>Ver: 展开版本 → 导出全部(zip)
    Ver->>Exp: exportVersionDocs(version, archivedDocs)
    loop 每个 archivedDoc
        Exp->>DR: renderToDocx(重建 GeneratedDoc)
        DR-->>Exp: Blob(docx)
        Exp->>Zip: zip.file(name, blob)
    end
    Exp->>Zip: generateAsync(blob)
    Exp->>User: saveAs(zip) 浏览器下载
```

---

## 4. 任务列表（有序 + 依赖 + 验收点）

> 依赖关系用前置任务 id 表示；验收点（AC）对应 PRD 条目。建议工程师严格按序实现。

### T1 类型层改造【基础，无依赖】
- **涉及文件**：`types/domain.ts`、`types/aiModel.ts`、`types/templateSet.ts`、`types/sop.ts`、`types/index.ts`
- **依赖**：无
- **验收点**：
  - `IndustryPack` 含 `modelId?/sopId?/templateSetId?`，无 `sopIds`；`Project` 含 `bound*`；`RequirementVersion` 含 `docsSnapshot?`；`AiModel`/`TemplateSet`/`ArchivedDoc` 已定义并导出；`tsc` 通过。

### T2 存储层 + 种子【依赖 T1】
- **涉及文件**：`services/storage/StorageService.ts`、`services/storage/DexieAdapter.ts`、`services/storage/schema.sql`、`services/storage/SqliteAdapter.ts`、`data/seedSop.ts`、`data/seedTemplateSet.ts`、`data/seedAiModel.ts`、`data/seedIndustryAssoc.ts`
- **依赖**：T1
- **验收点**：
  - Dexie `version(4)` 声明 `templateSets/aiModels/industryOverrides` 三表并实现 CRUD；`schema.sql` 同步新增表 + `docs_snapshot_json` + `projects.bound_*` 列。
  - `ensureSeedSop` 产出 `sop-med` + `sop-gen` 两份完整文档（首启写入、不重复）；`ensureSeedTemplateSet` 产出 `tplset-med`（含 17 模板）；`ensureSeedAiModel` 产出 local+cloud 两模型；`ensureSeedIndustryAssoc` 写 medical 三关联（modelId=`aimodel-local-ollama`/sopId=`sop-med`/templateSetId=`tplset-med`）+ general 关联 `sop-gen`。幂等。

### T3 状态层 + 关联服务【依赖 T1、T2】
- **涉及文件**：`services/industryAssocService.ts`、`store/useSopStore.ts`、`store/useTemplateSetStore.ts`、`store/useAiModelStore.ts`、`store/useIndustryStore.ts`、`store/useProjectStore.ts`、`data/industryPacks/index.ts`
- **依赖**：T1、T2
- **验收点**：
  - `industryAssocService.setAssoc(id,{modelId|sopId|templateSetId})` 落地：内置包写 `industryOverrides`、自定义包写 `customPacks`；**双写**维护目标实体 `industryIds`；1:1:1 替换语义（再绑定同类 = 取消旧+关联新）。
  - `getIndustriesBySop/ByTemplateSet/ByModel` 正确反向派生；`diffWithBound(project)` 返回变更字段。
  - `useIndustryStore.hydrate` 调 `ensureSeedIndustryAssoc`；三新 store 的 `hydrate` 调各自 `ensureSeed*`。
  - **放开内置包写守卫**：`industryPacks/index.ts` 删除 `setIndustrySopIds` 内 `if (builtin) return;`，改走 `industryAssocService`。

### T4 SOP 模块（A）【依赖 T2、T3】
- **涉及文件**：`pages/Sop/SopListPage.tsx`、`pages/Sop/SopDetailPage.tsx`、`components/sop/SopListItem.tsx`、`components/sop/SopIndustryLink.tsx`、`data/planGenerator.ts`（注入 `extractSopMethodology`）
- **依赖**：T2、T3
- **验收点**：
  - AC1：列表卡为完整文档（标题+摘要+行业标签），无「阶段 N·xxx」碎片卡。
  - AC2：详情整篇渲染（已有 `ReactMarkdown`，保留）。
  - AC3：种子 ≥2 份 SOP（medical+generic）。
  - AC4：关联行业写 `SopDoc.industryIds`，行业侧可见。
  - A-SOP-2/3：创建项目时 `industry.sopId` 的方法论注入计划卡（P1 基础注入 `notes/risks` + 来源标注「依据 SOP：xxx」）。

### T5 模板集模块（B）【依赖 T2、T3】
- **涉及文件**：`pages/Settings/TemplateManagerPage.tsx`、`components/template/TemplateSetTree.tsx`、`data/planGenerator.ts`（`generateProjectDocs` 支持 `templateIds?`）
- **依赖**：T2、T3
- **验收点**：
  - B-TPL-1：模板管理页左侧集树 + 右侧成员；17 模板全部入集无遗漏。
  - B-TPL-2：行业绑 1 模板集；创建项目用 `industry.templateSetId.templateIds` 生成文档；未绑回退全量并提示。
  - 单模板可视化编辑/docx 替换能力保持不变（沿用 `userTemplates` 机制）。

### T6 行业关联 UI（E，核心交互）【依赖 T3】
- **涉及文件**：`components/industry/IndustryAssocEditor.tsx`、`components/industry/IndustryAssocChips.tsx`、`pages/IndustryPacksPage.tsx`、`components/industry/IndustrySopLink.tsx`、`hooks/useIndustryFilter.ts`
- **依赖**：T3
- **验收点**：
  - E-ASSOC-1/2：行业卡片底部三 Chip（名称/未设置）；卡片「管理关联」+ 详情「关联配置」小节（Chip + 跳转 + 更换）；下拉编辑保存即生效；1:1:1 不被破坏。
  - 跳转带 `?industry=<id>`，目标页仅展示该行业关联的 1 个实体（SOP 详情/模板集/模型）。

### T7 归档导出（C）【依赖 T2、T5】
- **涉及文件**：`pages/RequirementVersionsPage.tsx`、`services/export/Exporter.ts`
- **依赖**：T2、T5
- **验收点**：
  - C-ARC-1：保存版本时 `docsSnapshot` 含真实文档内容；历史版本可回看。
  - C-ARC-2：版本详情列出文档（名称/格式/阶段）；「导出全部 zip」触发浏览器下载且离线可用（复用 `JSZip`+`DocRenderer.renderToDocx`）。
  - C-ARC-3（P1）：支持单篇导出 + 范围选择。

### T8 AI 模型配置（D）【依赖 T2、T3】
- **涉及文件**：`pages/Settings/AiModelManagerPage.tsx`、`pages/Settings/SettingsLayout.tsx`、`routes.tsx`
- **依赖**：T2、T3
- **验收点**：
  - D-AI-1：设置页二级导航「AI 模型配置」；列表 + 增删改 cloud/local；`apiKey` 密码框不回显、明文存 IndexedDB。
  - D-AI-2（P1）：敏感行业关联模型时本地优先；新建项目 `aiMode` 取绑定模型类型。

### T9 项目变更横幅 + 重新生成（E 隐藏需求②）【依赖 T3、T4、T5、T7】
- **涉及文件**：`pages/ProjectDetailPage.tsx`、`components/common/ChangeBanner.tsx`、`services/projectRegenService.ts`、`store/useProjectStore.ts`
- **依赖**：T3、T4、T5、T7
- **验收点**：
  - E-ASSOC-3：修改行业关联后已存在项目不变；详情顶部横幅比对 `bound*` 与当前配置，列出变更项；「按原配置继续」关闭横幅；「按新配置重新生成」先归档当前文档（`docsSnapshot`）再按新配置生成，**不覆盖用户已填字段**，`bound*` 更新。

### T10 路由 / 过滤串联【依赖 T4、T5、T6、T8】
- **涉及文件**：`routes.tsx`、`App.tsx`、`pages/Sop/SopListPage.tsx`、`pages/Settings/TemplateManagerPage.tsx`、`pages/Settings/AiModelManagerPage.tsx`、`pages/NewProjectWizard/Wizard.tsx`
- **依赖**：T4、T5、T6、T8
- **验收点**：
  - 注册 `/settings/ai-models`；`Layout` 启动对全部 store（含新 store + `ensureSeedIndustryAssoc`）调 `hydrate`。
  - `?industry=` 过滤在 SOP 列表 / 模板管理 / AI 模型页一致生效；新建向导确认步显示行业关联配置摘要。

### T11 测试【依赖 T1–T10】
- **涉及文件**：`__tests__/templateSet.test.ts`、`__tests__/industryAssoc.test.ts`、`__tests__/archiveExport.test.ts`、`__tests__/aiModel.test.tsx`、既有回归测试
- **依赖**：T1–T10
- **验收点**：
  - 新测试覆盖模板集 1:1、行业 1:1:1 替换 + 反向派生 + 内置包写、docsSnapshot 归档 + zip 导出、AI 模型持久化。
  - `npm test` 全绿（含既有 `regression.test.ts` 等）。

---

## 5. 依赖包列表

| 包 | 状态 | 用途 | 说明 |
|----|------|------|------|
| `jszip@^3.10.1` | **已装** | 一键导出 zip 打包 | 无需新增 |
| `file-saver@^2.0.5` | **已装** | 浏览器触发下载 | 无需新增 |
| `@types/jszip@^3.4.1` | **已装** | 类型 | 无需新增 |
| `docx@^9.0.3` | **已装** | `DocRenderer.renderToDocx` 渲染单 docx | 复用 |
| `react-markdown@^9.0.1` + `remark-gfm` | **已装** | SOP 整篇 Markdown 渲染 | 复用 |
| `dexie@^4.0.8` | **已装** | IndexedDB 存储 | `version(4)` 升级 |
| `zustand@^4.5.7` | **已装** | 状态管理 | 新 store |
| `mammoth` / `pdfjs-dist` / `fast-xml-parser` | **已装** | docx 解析 / PDF 预览 | 复用 |

**结论：本期无需 `npm install` 任何新依赖。** 一键导出 zip 的 `JSZip` 已就绪。

---

## 6. 共享知识（跨文件约定）

1. **`?industry=` 过滤约定**：从行业卡片/详情跳转 SOP / 模板集 / AI 模型页时携带 `?industry=<industryId>`；目标页通过 `hooks/useIndustryFilter.ts` 读取，仅展示该行业关联的**那一个**实体（1:1 故唯一）。无参数 = 展示全部。提供「清除过滤」入口。

2. **`bound*` 快照约定**：`Project.boundModelId/boundSopId/boundTemplateSetId` 在 `createProjectFromInput` 中由 `getIndustryPack(industryId)` 的三外键**快照**得到；其后行业配置变更不影响它。`ProjectDetailPage` 用 `industryAssocService.diffWithBound(project)` 比对当前行业配置，差异即横幅内容。

3. **`docsSnapshot` 结构约定**：`RequirementVersion.docsSnapshot: ArchivedDoc[]`，每个 `ArchivedDoc` 是 `GeneratedDoc` 的内容镜像（去 `projectId`）。导出时由 `Exporter.exportVersionDocs` 把 `ArchivedDoc` 重建为 `GeneratedDoc`（补 `projectId`）后交给 `DocRenderer.renderToDocx`。

4. **行业关联唯一读写入口**：所有三外键的读（`getAssoc`）与写（`setAssoc`）**只经 `services/industryAssocService.ts`**。UI 不直接改 `IndustryPack` 三外键，也不直接改 `SopDoc.industryIds`/`TemplateSet.industryIds`/`AiModel.industryIds`（由 service 双写维护），避免双写不一致。内置包写经 `industry_overrides` 表，自定义包写经 `customPacks` 表（`schema.sql` 已有 `industry_overrides`）。

5. **1:1:1 与「不关联」**：三外键均为**可空单数**（宽容模式）。「关联」= 设值；「取消关联」= 置 `null`；「二次关联」= 设新值（自动替换旧值）。反向 N:1 经对方 `industryIds` 派生/维护。

6. **种子 id 约定（稳定，供关联引用）**：`sop-med`、`sop-gen`、`tplset-med`、`aimodel-local-ollama`、`aimodel-cloud-qwen`。medical 行业三关联固定指向这组 id，保证 seed 幂等且无需运行时依赖其他 seed 完成。

7. **文档生成模板来源约定**：`generateProjectDocs(project, attachments, templateIds?)`——传 `templateIds` 时只用该子集，否则遍历全部 17（`TEMPLATES`）。行业绑模板集时传 `getIndustryPack(industryId).templateSetId` 解析出的 `templateIds`。

8. **存储版本约定**：Dexie 由 `version(3)` 升 `version(4)`，仅声明**新表**（`templateSets/aiModels/industryOverrides`），不改动既有表索引；`docsSnapshot`/`bound*` 是既有表的对象字段，无需 schema 变更。`schema.sql` 需同步补表与列（见 §8）。

---

## 7. 待明确事项 / 工程师注意事项（坑）

1. **Dexie `version(4)` 升级必须增量**：只在新 `version(4).stores({...})` 内声明 3 张新表；不要重写 v1–v3 的 schema，否则旧库升级失败。新表索引建议：`templateSets:'id'`，`aiModels:'id'`，`industryOverrides:'industryId'`。

2. **`schema.sql` 同步（prod）**：需新增
   - `ai_models(id,name,type,base_url,model_name,api_key,note)`
   - `template_sets(id,name,template_ids_json,industry_ids_json)`
   - `industry_overrides(industry_id PK, override_json)`（已存在，确认 Dexie 也建此表）
   - `requirement_versions` 增 `docs_snapshot_json TEXT`
   - `projects` 增 `bound_model_id/bound_sop_id/bound_template_set_id TEXT`
   `SqliteAdapter.ts` 必须同步实现，否则 Electron 打包后报错。**本期 dev 以 Dexie 为准，但 SqliteAdapter 改动不可遗漏。**

3. **内置包写守卫位置（必改）**：`src/data/industryPacks/index.ts` 的 `setIndustrySopIds` 内有 `if (builtin) return;`，这是 v1.1.0「仅自定义包可写」的只读守卫。本期决策 #7 放开——删除该守卫，改走 `industryAssocService.setAssoc`（内置包写 `industry_overrides`）。相关调用方（`useSopStore.setIndustrySopLinks`/`linkIndustry`/`unlinkIndustry`）统一改为单值语义并委托 service。

4. **`DocEngine` 导出单 doc 的 API 签名**：导出走 `DocRenderer.renderToDocx(doc: GeneratedDoc): Promise<Blob>`（已在 `Exporter` 使用）。`ArchivedDoc` 缺 `projectId`，`Exporter.exportVersionDocs` 内需 `const g: GeneratedDoc = { ...archived, projectId: version.projectId }` 再 `renderToDocx(g)`。不要改 `DocRenderer` 签名。

5. **`SopDoc.industryIds` 维护策略（采用单写者双写）**：决策 #5 说「反向经对方 industryIds 派生」。本期为最小改动采用**单写者双写**——`industryAssocService.setAssoc` 是唯一写方，它在写行业三外键的同时维护目标 `SopDoc.industryIds`/`TemplateSet.industryIds`/`AiModel.industryIds`（与现有 `useSopStore.setIndustrySopLinks` 双写模式一致）。若后续要纯派生，可改为在读取时由 `getIndustriesByX` 计算，但本期不强制。

6. **重新生成不覆盖用户已填字段**：`projectRegenService.regenerateWithConfig` 必须先 `saveVersion`（归档当前文档到 `docsSnapshot`），再 `generatePlan`+`generateProjectDocs`，最后**按 `docId+sectionId` 合并**：新生成文档的某 section 若归档快照同 `docId+sectionId` 已 `filled`，则保留用户值（覆盖 AI 生成值）。否则用户已填数据丢失。

7. **种子 SOP 内容来源**：`sop-med` 内容用结构化章节呈现（依据 `FDE工程师工作SOP.docx` 方法论 + `sopStages.ts` 的 7 阶段骨架整理为整篇 Markdown），**不必二次解析 docx 原文件**。建议正文结构：概述/适用范围 → 阶段一~阶段七（每段含 目标/关键任务/注意事项/风险/AI 切入/产出），结论与知识沉淀。工程师可在 seed 中先放骨架，后续由产品在 SOP 编辑页润色。

8. **`createDemoProject()` 需补 `bound*`**：现有 demo 项目（`proj-med-001`）由 `createDemoProject()` 构造，需补充 `boundModelId='aimodel-local-ollama'/boundSopId='sop-med'/boundTemplateSetId='tplset-med'`，否则 demo 项目横幅逻辑缺基准。

9. **`ArchivedDoc` 与 `GeneratedDoc` 的字段一致**：归档时务必把 `sections/fieldMap/completion/redFieldCount` 一并快照，否则导出 docx 内容缺失或完成度错乱。

10. **`?industry=` 跳转目标页当前仅做「列表过滤到 1 个」**；SOP 详情/模板集详情本身仍按 `:id` 路由打开。行业详情的「SOP 跳转」建议跳 `/sop?industry=medical`（列表过滤），而非直接跳某 SOP 详情，更贴合「自动过滤只展示那一个」的 PRD 描述；若需直达详情，可用 `industryAssocService.getAssoc` 取 `sopId` 后跳 `/sop/<sopId>?industry=medical`。两种均可，统一即可。

---

> 附：本设计严格遵循已确认决策（1 模板集种子=医疗全集 17；2 一键导出=DocEngine 渲染 docx 后 zip；3 SOP 整篇文档+medical 种子；4 三实体 1:1:1 自动关联；5 三外键可空单数+宽容模式；6 重新生成先归档再生成且不覆盖用户字段；7 内置 13 包放开写；8 AiModel 明文存 IndexedDB）。所有新增/修改文件清单见 §1，任务顺序见 §4。
