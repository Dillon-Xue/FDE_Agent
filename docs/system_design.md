# FDE 原型 · 设计文档 + 任务分解（三轮反馈对齐）

> 作者：高见远（架构师）｜范围：REQ1 布局优化 / REQ2 过程文档能力 / REQ3 行业包深度补充 + 向前兼容
> 技术栈（沿用，不新增主体框架）：Vite + React 18 + TypeScript + MUI v5 + Tailwind v3（preflight 已关）+ zustand + Dexie/IndexedDB；本地优先，无后端；Electron 壳。
> 原则：复用现有 `DocEditor` / `TemplateIO` / `getIndustryPack` / `getTemplate` / `aiManager`，不重复造轮子。

---

## 1. 实现方案与框架选型

三条需求全部落在**现有分层**内，无需引入新框架：

| 需求 | 落点层 | 复用/新增 |
|------|--------|-----------|
| REQ1 布局优化 | 表现层（组件 `sx` + 全局样式基线） | 仅调整，无新依赖 |
| REQ2 文档能力 | 表现层（DocEditor/TemplateIO）+ 导出服务（Exporter/DocRenderer） | 复用 `DocRenderer.renderToDocx`；新增「空白模板」导出函数 |
| REQ3 行业包深度 + 向前兼容 | 数据层（industryPacks）+ 存储层（Dexie 加表）+ 精炼服务（规则+AI 降级） | 新增 `packMaterials`/`packLearnings` 表 + `PackRegistry` 运行时合并 + `refineMaterial` |

**关键决策**：
- 行业包「写死的 TS 对象」继续作为 **baseline（不可变源）**；新增素材与精炼结果存 IndexedDB；**运行时合并**为 resolved pack。
- `getIndustryPack(id)` / `listIndustryPacks()` **签名保持不变（同步）**，内部改为返回「baseline ∪ 已接受 learnings」的合并结果，对所有现有调用方（Wizard / ProjectDetailPage / IndustryPacksPage / planGenerator）**零改动、向前兼容**。
- 精炼（refine）默认「在线优先、规则兜底」：敏感行业（医疗/金融）强制 `forced-local`；`aiManager` 抛 `AIUnavailableError` 时自动回退规则抽取。

---

## 2. REQ1 布局重叠：根因分析 + 修复方案

### 2.1 代码核查结论（已实测）

我对全仓做了静态核查，得到两个**排除性结论**，可避免工程师走弯路：

- ❌ **(a) Tailwind preflight 与 MUI 冲突 —— 已排除**。`tailwind.config.js` 已设 `corePlugins: { preflight: false }`，Tailwind 不注入 reset，不会重置 MUI 样式。
- ❌ **(c) 绝对定位 / 负 margin 元素导致压住内容 —— 已排除**。全仓 `grep` `absolute|fixed|position:|zIndex` **零命中**；侧栏 `Rail` 为普通 flex 流，非 `position`，不会压内容。
- ❌ Tailwind utility className 全仓零使用（仅 `sx`），不存在 `absolute/inset/w-*` 等工具类误用。
- ✅ MUI `Grid` 用的是 **v1 API**（`Grid item xs={..} md={..}`），与 `package.json` 的 `@mui/material ^5.16.7` 匹配，语法正确（非 v2 误用）。

### 2.2 已确认的具体根因（P0，代码可证）

**工作台卡片重叠 = `react-window` 行高 `itemSize` 过小。**

`src/components/workbench/ProjectGrid.tsx`：

```tsx
<List height={600} width="100%" itemCount={projects.length} itemSize={156} overscanCount={4}>
```

`react-window` 的 `FixedSizeList` 用 `position:absolute; top:N*156px` 绝对定位每一行。而 `ProjectCard`（`p:2`=上下各 16px）实际高度 ≈ **168px**（4 行内容 ~120px + 内边距 32px），加上 Row 外层 `Box pb:2`（16px），**单卡需要 ~168px > 156px 行高 → 每张卡溢出约 12px，压住下一行的卡顶**。这正是用户看到的「卡片重叠」。

### 2.3 输入框重叠：最可能诱因（按优先级，需体检确认）

| 优先级 | 诱因 | 依据 | 修复 |
|--------|------|------|------|
| P0 | **react-window 行高不足致卡片重叠**（见 2.2） | 代码实测 | 见 2.4 |
| P1 | `Grid container` 负 margin 溢出：MUI Grid v1 在 `spacing={2}` 时容器 `margin:-8px`、行宽 `calc(100%+16px)`；若某 `Grid container` 的父级缺少横向 padding 或 `overflow:hidden`，边缘 item 会溢出并视觉贴住相邻元素 | 表单/看板多处用 `Grid container spacing={2}` | 每个 `Grid container` 必须处于带 `p` 的 `Paper/Box` 内；或统一迁移到 `Box`+CSS Grid（见 2.4 方案 B） |
| P1 | 嵌套 flex 子项缺 `minWidth:0` 导致溢出到兄弟：如 `NewProjectWizard` 底部导航 `Box{display:flex; justifyContent:'space-between'}` 无 `flexWrap`/`minWidth:0`，按钮长文本不收缩会顶出容器 | 壳层 `App.tsx` 有 `minWidth:0`，但嵌套处不一定 | 给含可变文本/按钮的 flex 行加 `minWidth:0` + `flexWrap:'wrap'` |
| P2 | 长串无断词文本（URL/ID/目标描述）在 `Typography`/`Chip`/`TableCell` 溢出并贴住邻居 | `PlanCard` 的 `目标：${stage.goal}` Chip 无 `maxWidth` | 全局 `Typography` 加 `overflowWrap:'break-word'`；Chip 加 `maxWidth` + 省略号 |

### 2.4 工程师体检清单（逐页跑 `npm run dev` 核对）

1. **Dashboard（工作台）**：建 ≥10 个项目 → 观察卡片是否上下重叠/裁切（**必现于当前 `itemSize=156`**）；缩放 1440 / 1280 / 768 / 375。
2. **NewProjectWizard → 第 2 步**：`OverviewForm` 网格在窄屏（768/375）是否错位、日期框与文本框是否挤压。
3. **ProjectDetailPage**：顶部按钮行（需求版本/通用内容/导出/重新生成）窄屏是否换行而非溢出；通用内容三列网格是否重叠。
4. **DocEditorPage**：字段是否逐个竖直堆叠、红字是否正常、不重叠。
5. 通用：开 DevTools → 选中疑似重叠元素 → 看 computed `box` 是否与其他元素矩形相交。

### 2.5 统一修复策略

- **方案 A（最小改动，推荐先做）**：`ProjectGrid` 把 `itemSize` 提到 **184**，并移除 Row 外层 `pb:2` 或改为内部 `Box` 间距（保证 卡高 ≤ itemSize）；同时给 `ProjectCard` 显式 `height` 等于行高。
- **方案 B（更稳健，避免虚拟列表再踩坑）**：≤100 项目场景直接用 **MUI `Grid` / CSS Grid** 渲染卡片网格（自动回流、无绝对定位重叠）；仅当项目量很大再保留 `react-window` 且用 `VariableSizeList` 按内容算高。
- **表单统一收口**：新增 `src/components/common/FormGrid.tsx`（基于 `Box` + `display:grid; gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))'`），逐步替代 `OverviewForm` 等处的 `Grid container`，天然无负 margin、自动换行。
- **全局基线**：`src/theme.ts` 或 `index.css` 给 `MuiTypography` 默认 `overflowWrap:'break-word'`，避免长串溢出。

---

## 3. REQ3 数据模型与存储设计（向前兼容，核心）

### 3.1 核心概念映射（用户原话 → 模型）

> 用户："一个行业包是一个文档，里边我可以不断地放相关的资料，然后结合这些资料来优化成行业包的内容。"

- 「行业包 = 一个可追加素材的知识文档」→ baseline `IndustryPack` + 可无限追加的 `packMaterials` 表。
- 「结合资料优化成行业包内容」→ `refineMaterial` 把素材抽取为候选 `packLearnings`（suggested）→ 用户确认（accepted）→ 合并回 resolved pack 的 `knowledge` / `stageEnrichments` / `complianceChecks` / `painPoints` / `risks` / `aiEntryPoints`。

### 3.2 存储模型（Dexie 新增两表，向上兼容 SQLite）

```
--- 现有表：projects / docs / versions / attachments / knowledge / settings
+++ packMaterials   : 行业包素材（用户/文档/附件持续追加）
+++ packLearnings   : 素材精炼出的候选/已采纳条目
```

`packMaterials`（表，索引 `packId, materialId`）：

| 字段 | 类型 | 说明 |
|------|------|------|
| materialId | string (PK) | 素材唯一 id |
| packId | IndustryId (idx) | 所属行业包 |
| title | string | 素材标题 |
| content | string | 原始文本（docx/PDF 解析后文本或粘贴文本） |
| kind | 'note'\|'doc'\|'case' | 笔记 / 文档 / 案例 |
| source | 'user'\|'doc'\|'attachment' | 来源 |
| addedAt | string (ISO) | 追加时间 |
| summary | string? | 精炼摘要（可选） |
| tags | string[]? | 标签 |

`packLearnings`（表，索引 `packId, learningId, status`）：

| 字段 | 类型 | 说明 |
|------|------|------|
| learningId | string (PK) | 候选条目 id |
| packId | IndustryId (idx) | 所属行业包 |
| category | 'painPoint'\|'risk'\|'aiEntryPoint'\|'compliance'\|'note'\|'difficulty'\|'policy'\|'process' | 映射目标字段 |
| stageHint | number[]? | 关联阶段 1-7 |
| text | string | 条目内容 |
| level | RiskLevel? | 风险等级（category=risk） |
| severity | 'block'\|'warn'? | 合规严重度（category=compliance） |
| sourceMaterialIds | string[] | 来源素材（可追溯） |
| status | 'suggested'\|'accepted'\|'rejected' | 审核状态 |
| addedAt | string (ISO) | 生成时间 |

### 3.3 运行时合并（向前兼容关键）

新增 `src/data/industryPacks/runtime.ts` —— `PackRegistry` 单例：

```ts
// 伪代码
class PackRegistry {
  private cache = new Map<IndustryId, IndustryPack>();
  private hydrated = false;

  async hydratePacks(): Promise<void> {
    // 1) baseline = INDUSTRY_PACKS（写死 TS，不可变源）
    // 2) 从 storage 读全部 accepted packLearnings
    // 3) 合并：accepted learnings 按 category 折叠进 baseline 对应字段
    //    - painPoint/risk/aiEntryPoint → 追加进 painPoints/risks/aiEntryPoints
    //    - note/difficulty/policy/process → 追加进 knowledge.*
    //    - compliance → 追加进 complianceChecks
    //    - category 带 stageHint → 同时并入 stageEnrichments[stage].*
    // 4) 写入 cache（合并后 pack，字段是 baseline 的超集）
    this.hydrated = true;
  }

  getIndustryPack(id: IndustryId): IndustryPack {
    // 同步：hydrated 后返回合并包；未 hydrated 先回退 baseline（下次 hydrate 自动升级）
    return this.cache.get(id) ?? getBaseline(id);
  }
  listIndustryPacks(): IndustryPack[] { return INDUSTRY_IDS.map(id => this.getIndustryPack(id)); }
}
```

- `src/data/industryPacks/index.ts` 中的 `getIndustryPack` / `listIndustryPacks` **改为此 registry 的同步封装**，签名不变 → 现有调用方零改动。
- 在 `App.tsx` 的 `Layout` 启动 `hydrate()` 之后追加 `packRegistry.hydratePacks()`（一次性加载本地 learnings）。
- 在 `acceptLearning` 后调用 `packRegistry.invalidate(id)` 使缓存失效并增量重合并，保证「下次生成计划即包含精炼内容」。

### 3.4 精炼流程（`refineMaterial`）接口与降级

```ts
// src/services/pack/refine.ts
export interface RefineResult { learnings: PackLearning[]; strategy: 'ai' | 'rule'; }

export async function refineMaterial(
  packId: IndustryId,
  materialId: string,
  mode: AiMode,            // 由 resolveAiMode(sensitive) 决定；敏感包 forced-local
): Promise<RefineResult> {
  const material = await storage.getPackMaterial(materialId);
  try {
    const ai = aiManager.getProvider(mode);                 // 在线：cloud / local(Ollama)
    const json = await ai.chat(mode, buildRefinePrompt(material, baselinePack));
    return { learnings: parseCandidates(json, materialId, 'suggested'), strategy: 'ai' };
  } catch (e) {
    if (e instanceof AIUnavailableError) {
      // 降级：规则抽取（中文关键词：风险/痛点/合规/法规/审批/安全/数据/AI/模型…）
      return { learnings: ruleExtract(material, materialId), strategy: 'rule' };
    }
    throw e;
  }
}
// 规则抽取输出同样为 PackLearning[]（status:'suggested'），写入 storage 待用户确认
```

- 用户确认：`acceptLearning(id)` → `status='accepted'` + 更新 registry 缓存。
- 用户拒绝：`rejectLearning(id)` → `status='rejected'`（保留可追溯，不参与合并）。
- 全程本地（IndexedDB），**不破坏 baseline TS 文件** → 向前兼容。

### 3.5 13 个行业包「深度补充」规范（内容任务 T3）

**维度清单（每个包都要达标）**：

| 维度 | 目标下限 | 备注 |
|------|----------|------|
| `stageEnrichments[1..7]` 每阶段 `tasks` | 3–5 条 | 阶段关键任务 |
| `stageEnrichments[stage].risks` | 3–5 条（带 level） | 阶段风险 |
| `stageEnrichments[stage].aiEntryPoints` | 3–5 条 | AI 切入点 |
| `stageEnrichments[stage].notes/aiLimitations/archHints/reportPoints` | 各 ≥2 条 | 阶段备注/受限/架构/汇报 |
| `knowledge.painPoints` | ≥5 条 | 行业痛点 |
| `knowledge.difficulties` | ≥5 条 | 落地难点 |
| `knowledge.policies` | ≥5 条 | 政策/法规 |
| `knowledge.processes` | ≥5 条 | 典型流程 |
| `complianceChecks` | 4–6 条（block/warn + stage） | 强约束校验 |
| `templates`（新增可选字段 `string[]`） | 引用相关 SOP `templateId` | 见 3.6 |

**来源策略（两层）**：
1. **架构/数据初稿**：由我基于行业常识，对 13 个包按上表补齐（标杆包 medical/finance/government 先打样，验证 schema 后铺开其余 10 个）。示例 medical 已在 `medical.ts` 有中等深度，本次补到达标线并补 `templates`。
2. **用户后续素材**：通过 3.4 的 refine 流程，用户追加的资料持续精炼、确认后并入 → 行业包「越用越深」，即用户要的向前兼容闭环。

**`IndustryPack` 类型扩展（向前兼容）**：`domain.ts` 增加可选字段 `templates?: string[]`（baseline 不写则默认 `[]`，消费侧 `?? []`）。

### 3.6 文件清单（REQ3 相关，按模块）

- 存储：`src/services/storage/DexieAdapter.ts`（加 `packMaterials`/`packLearnings` 表 + `version(2)`）、`src/services/storage/StorageService.ts`（加接口方法）、`src/services/storage/SqliteAdapter.ts`（prod 镜像，同步加表）。
- 运行时合并：`src/data/industryPacks/runtime.ts`（新增 `PackRegistry`）、`src/data/industryPacks/index.ts`（改 `getIndustryPack`/`listIndustryPacks` 为合并封装）、`src/data/industryPacks/types.ts`（新增 `PackMaterial`/`PackLearning` 类型）。
- 类型：`src/types/domain.ts`（`IndustryPack` 增加 `templates?: string[]`）。
- 数据：`src/data/industryPacks/*.ts`（13 个文件深度补充，内容任务）。
- 精炼：`src/services/pack/refine.ts`（新增 `refineMaterial` 规则+AI 降级）。
- UI：`src/components/pack/PackMaterialPanel.tsx`（追加素材）、`src/components/pack/LearningReviewList.tsx`（建议条目 accept/reject）、`src/pages/IndustryPacksPage.tsx`（详情弹窗内嵌素材面板 + 审阅列表）、可选 `src/pages/IndustryPackDetailPage.tsx`（专用 `/industry-packs/:id` 页）。

---

## 4. REQ2 过程文档能力设计

### 4.1 现状（已具备）

- 「在线填写」：`ProjectDetailPage` 阶段文档 `Chip` → 路由 `/projects/:id/doc/:docId` → `DocEditorPage` → `DocEditor` 内联编辑（红字未填）+「保存」写 IndexedDB。**已满足，无需新页面**。
- 「本地提交」：= `DocEditor` 的「保存」写 IndexedDB。**已满足**；建议改名为「提交（本地）」并加校验（完成度/必填项）。
- **缺口：「模板下载」（空白模板）**。现有 `TemplateIO` 只有「导出 docx（当前文档）」「导出模板 JSON」「按项目导出」，**没有下载空白模板**。

### 4.2 「模板下载（空白）」—— 新增导出函数

基于 `getTemplate(templateId).fallbackIr` 构造**全空 IR**（`value:''`, `filled:false`, `redHint:'需填写'`），复用 `DocRenderer.renderToDocx` 导出。签名：

```ts
// src/services/export/Exporter.ts
export async function exportBlankTemplate(templateId: string, prefix = '模板'): Promise<void> {
  const tpl = getTemplate(templateId);
  if (!tpl) return;
  const blank: TemplateIR = {
    ...tpl.fallbackIr,
    sections: tpl.fallbackIr.sections.map(clearValues), // 递归置空，保留 guidance/placeholder/title
  };
  const blob = await DocRenderer.renderToDocx({ ...blankDoc(blank, prefix) }); // 转 GeneratedDoc 壳
  saveAs(blob, `${prefix}_${tpl.name}_空白模板_${todayStr()}.docx`);
}
```

- **入口 1（推荐）**：`DocEditorPage` 的 `TemplateIO` 增加「下载模板（空白）」按钮。
- **入口 2**：`ProjectDetailPage` 每个文档 `Chip` 旁加一个下载图标按钮（仅下载该阶段模板空白版，不进编辑页）。

### 4.3 「在线填写」弹窗模式（可选，非必做）

若产品希望「不跳页、原地填写」，新增 `DocEditorModal`：

```tsx
// src/components/doc/DocEditorModal.tsx
<Dialog maxWidth="md" fullWidth>
  <DialogTitle>{tpl.name} · 在线填写</DialogTitle>
  <DialogContent><DocEditor doc={doc} .../></DialogContent>  // 复用现有 DocEditor
</Dialog>
```

默认方案：**复用现有新页面（已满足）**；弹窗作为可选增强（见待明确事项 Q2）。

### 4.4 校验与改名

- `DocEditor` 的「保存」→ 改名为「提交（本地）」；点击前调用 `validateDoc(doc)`：
  ```ts
  // src/services/doc/validateDoc.ts
  export function validateDoc(doc: GeneratedDoc): { ok: boolean; missing: string[] } {
    const { redFieldCount } = computeCompletion(doc.sections);
    return { ok: redFieldCount === 0, missing: collectRedFields(doc.sections) };
  }
  ```
- 未填时「提交」仍可保存（草稿），但弹 `Alert` 提示「仍有 N 个红字未填」。

### 4.5 文件清单（REQ2 相关）

- `src/services/export/Exporter.ts`（加 `exportBlankTemplate`）
- `src/components/doc/TemplateIO.tsx`（加「下载模板（空白）」按钮）
- `src/components/doc/DocEditor.tsx`（改名「提交（本地）」+ 调 `validateDoc`）
- `src/services/doc/validateDoc.ts`（新增校验工具）
- `src/pages/ProjectDetailPage.tsx`（Chip 旁加空白模板下载图标）
- `src/components/doc/DocEditorModal.tsx`（可选，弹窗模式）

---

## 5. 文件列表（按模块汇总）

**布局 / 修复（REQ1）**
- `src/components/workbench/ProjectGrid.tsx`（调 `itemSize` / 或改 CSS Grid）
- `src/components/wizard/OverviewForm.tsx`（Grid → FormGrid 或保留 + 校验）
- `src/components/common/FormGrid.tsx`（新增：Box+CSS Grid 表单栅格）
- `src/pages/NewProjectWizard/Wizard.tsx`（底部导航行 `flexWrap`）
- `src/theme.ts`（全局 `Typography` `overflowWrap` 基线）

**文档能力（REQ2）**
- `src/services/export/Exporter.ts`（加 `exportBlankTemplate`）
- `src/services/doc/validateDoc.ts`（新增）
- `src/components/doc/TemplateIO.tsx`（加空白模板按钮）
- `src/components/doc/DocEditor.tsx`（改名 + 校验）
- `src/components/doc/DocEditorModal.tsx`（可选）
- `src/pages/ProjectDetailPage.tsx`（Chip 下载图标）

**行业包数据与存储 / 精炼（REQ3）**
- `src/services/storage/DexieAdapter.ts`（加两表 + version 升级）
- `src/services/storage/StorageService.ts`（加接口）
- `src/services/storage/SqliteAdapter.ts`（prod 镜像）
- `src/data/industryPacks/runtime.ts`（新增 `PackRegistry`）
- `src/data/industryPacks/index.ts`（合并封装 `getIndustryPack`/`listIndustryPacks`）
- `src/data/industryPacks/types.ts`（新增 `PackMaterial`/`PackLearning`）
- `src/types/domain.ts`（`IndustryPack.templates?`）
- `src/data/industryPacks/*.ts`（13 文件深度补充）
- `src/services/pack/refine.ts`（新增精炼）
- `src/components/pack/PackMaterialPanel.tsx`（新增）
- `src/components/pack/LearningReviewList.tsx`（新增）
- `src/pages/IndustryPacksPage.tsx`（内嵌素材面板 + 审阅）

---

## 6. 任务列表（有序、含依赖、标注 P0/P1）

> 分组原则：每个任务跨 ≥3 个相关文件、按模块聚合；T1 为布局体检+修复（含全局样式基线，项目已脚手架化，无新增配置任务）。所有任务均复用既有组件，不重复造轮子。

**T1 · 布局体检与修复（P0）**
- 源文件：`ProjectGrid.tsx`、`OverviewForm.tsx`、`FormGrid.tsx`(新)、`Wizard.tsx`、`theme.ts`
- 依赖：无
- 内容：①`ProjectGrid` `itemSize` 156→184（或改 CSS Grid）修复卡片重叠【已确认根因】；②新增 `FormGrid`（Box+CSS Grid）替代表单 `Grid`；③`Wizard` 导航行 `flexWrap`+`minWidth:0`；④`theme.ts` 全局 `Typography overflowWrap`；⑤逐页跑 §2.4 体检清单核对。

**T2 · 行业包存储模型 + Dexie 表 + 运行时合并（P0）**
- 源文件：`DexieAdapter.ts`、`StorageService.ts`、`SqliteAdapter.ts`、`runtime.ts`(新)、`index.ts`、`types.ts`(新)、`domain.ts`
- 依赖：无
- 内容：新增 `packMaterials`/`packLearnings` 两表（Dexie `version(2)` + SQLite 镜像）；`StorageService` 加 6 个方法；`PackRegistry` 合并 baseline+accepted learnings；`getIndustryPack`/`listIndustryPacks` 改合并封装（签名不变，调用方零改动）；`App.tsx` 启动 `hydratePacks()`；`IndustryPack.templates?` 扩展。

**T3 · 13 个行业包深度补充（P1）**
- 源文件：`src/data/industryPacks/*.ts`（13 个）
- 依赖：T2（类型/`templates` 字段就绪）
- 内容：按 §3.5 维度清单补齐 13 包；标杆包 medical/finance/government 先打样验证 schema，再铺开其余 10 个；补 `templates` 引用。来源 = 行业常识初稿 + 预留用户素材 refine 入口。

**T4 · 素材追加 UI + 精炼流程（规则+AI 降级）（P0/P1）**
- 源文件：`refine.ts`(新)、`PackMaterialPanel.tsx`(新)、`LearningReviewList.tsx`(新)、`IndustryPacksPage.tsx`、`AIProviderManager.ts`(复用)
- 依赖：T2
- 内容：行业包详情弹窗内嵌素材面板（粘贴/上传）；`refineMaterial` 在线优先 + `AIUnavailableError` 规则降级；建议条目 accept/reject → `acceptLearning` 触发 registry 重合并。

**T5 · 模板下载 + 文档能力串联/校验/弹窗（P1）**
- 源文件：`Exporter.ts`、`validateDoc.ts`(新)、`TemplateIO.tsx`、`DocEditor.tsx`、`ProjectDetailPage.tsx`、`DocEditorModal.tsx`(可选)
- 依赖：无（可与 T1–T4 并行）
- 内容：新增 `exportBlankTemplate`（空白模板下载，入口 1 在 TemplateIO、入口 2 在 ProjectDetailPage Chip）；`DocEditor` 改名「提交（本地）」+ `validateDoc` 校验；可选 `DocEditorModal` 弹窗填写。

**T6 · 回归测试 + 体检清单核对（P1）**
- 源文件：`*.test.ts`（vitest，加于上述各模块）、`docs/qa-checklist.md`(新)
- 依赖：T1–T5
- 内容：①布局体检清单（§2.4）逐页截图核对无重叠；②`getIndustryPack` 合并后字段正确、旧调用方无回归；③`exportBlankTemplate` 产出空白 docx；④refine 离线降级产出 suggested 条目；⑤accept 后下次 `generatePlan` 含精炼内容。

---

## 7. 依赖包列表

- **无新增第三方依赖**。沿用：`react`/`react-dom`/`@mui/material`/`@mui/icons-material`/`zustand`/`dexie`/`docx`/`jszip`/`file-saver`/`mammoth`/`openai`/`react-window`/`react-router-dom`/`tailwindcss`(preflight 已关)。
- `aiManager`（`services/ai`）已内置 `AIUnavailableError` 降级，refine 直接复用，无需新 AI SDK。

---

## 8. 待明确事项（由 lead 决定是否向用户追问）

> 以下为需用户拍板的点，**我不自行停下去问**，列此供 lead 决策：

1. **模板下载语义**：是「空白模板（不带项目数据，基于 `fallbackIr`）」还是「当前文档另存」？本设计默认**空白模板**（更贴「模板下载」字面）。需确认。
2. **在线填写形态**：现有「新页面」是否已满足，还是必须做「弹窗内嵌 DocEditor」？本设计默认新页面满足，`DocEditorModal` 列为可选。需确认是否本期做弹窗。
3. **refine 是否启用云端 AI**：本期是「纯规则抽取（离线零配置）」还是「在线优先+规则兜底（需 openai key/网络）」？本设计默认**在线优先+规则兜底**（已内置降级），但需确认是否本期就接云端。
4. **13 包深度补充来源**：由我基于行业常识出初稿 + 用户素材 refine 持续深化，还是用户会提供原始资料由我结构化？影响 T3 工作量与节奏。
5. **铺开策略**：13 包一次性全做，还是先 2–3 个标杆包（medical/finance/government）验证 schema 后再铺开？建议后者（降风险）。
6. **存储落点**：素材/精炼结果是否仅 IndexedDB（dev）即可，还是也要同步写 SQLite（prod Electron）？本设计默认**两者都加**（DexieAdapter + SqliteAdapter 同步加表）。

---

## 附：类图（见 `docs/class-diagram.mermaid`）

## 附：时序图（见 `docs/sequence-diagram.mermaid`）
- 图 1：素材追加 → refine（在线/降级）→ 用户确认 → 合并进 resolved pack
- 图 2：在线填写（提交本地）+ 空白模板下载
