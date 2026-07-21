-- ============================================================================
-- FDE Agent v2 SQLite 参考 DDL（prod: better-sqlite3, <dataDir>/fde.db）
-- dev 阶段由 DexieAdapter(IndexedDB) 同结构实现，字段保持一致。
-- 见 architecture-v2 §1.2「SQLite 表概览」。
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  industry_id   TEXT NOT NULL,
  overview_json TEXT NOT NULL,          -- ProjectOverview JSON
  common_json   TEXT NOT NULL,          -- CommonContent JSON
  ai_mode       TEXT NOT NULL,
  status        TEXT NOT NULL,
  current_stage INTEGER NOT NULL,
  period_json   TEXT NOT NULL,
  sensitive     INTEGER NOT NULL DEFAULT 0,
  paused        INTEGER NOT NULL DEFAULT 0,
  deleted       INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  client        TEXT NOT NULL DEFAULT '',
  requirement_version TEXT NOT NULL DEFAULT 'V1.0.0',
  bound_model_id     TEXT,          -- v1.2.0 模块 E：创建时快照的关联 AiModel.id
  bound_sop_id       TEXT,          -- v1.2.0 模块 E：创建时快照的关联 SopDoc.id
  bound_template_set_id TEXT        -- v1.2.0 模块 E：创建时快照的关联 TemplateSet.id
);

CREATE TABLE IF NOT EXISTS stages (
  project_id  TEXT NOT NULL,
  stage       INTEGER NOT NULL,
  plancard_json TEXT NOT NULL,
  PRIMARY KEY (project_id, stage)
);

CREATE TABLE IF NOT EXISTS docs (
  doc_id      TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL,
  stage       INTEGER NOT NULL,
  template_id TEXT NOT NULL,
  format      TEXT NOT NULL,
  version     TEXT NOT NULL,
  ir_json     TEXT NOT NULL,           -- SectionNode[] JSON
  field_map_json TEXT NOT NULL,
  completion  REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stage_io (
  project_id  TEXT NOT NULL,
  stage       INTEGER NOT NULL,
  kind        TEXT NOT NULL,           -- 'inputs' | 'outputs'
  items_json  TEXT NOT NULL,
  PRIMARY KEY (project_id, stage, kind)
);

CREATE TABLE IF NOT EXISTS requirement_versions (
  project_id  TEXT NOT NULL,
  version     TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  linked_docs_json TEXT NOT NULL,
  change_note TEXT NOT NULL DEFAULT '',
  docs_snapshot_json TEXT,      -- v1.2.0 模块 C：ArchivedDoc[] JSON（真实文档内容快照）
  PRIMARY KEY (project_id, version)
);

CREATE TABLE IF NOT EXISTS attachments (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime        TEXT NOT NULL,
  kind        TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  embedded    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS knowledge (
  id          TEXT PRIMARY KEY,
  layer       TEXT NOT NULL,
  title       TEXT NOT NULL,
  content     TEXT NOT NULL DEFAULT '',
  source      TEXT NOT NULL DEFAULT '',
  confidence  TEXT NOT NULL DEFAULT '中'
);

CREATE TABLE IF NOT EXISTS industry_overrides (
  industry_id TEXT PRIMARY KEY,
  override_json TEXT NOT NULL        -- v1.2.0 模块 E：{ modelId, sopId, templateSetId } JSON
);

-- v1.2.0：AI 模型配置（模块 D）
CREATE TABLE IF NOT EXISTS ai_models (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,          -- 'cloud' | 'local'
  base_url    TEXT NOT NULL,
  model_name  TEXT NOT NULL,
  api_key     TEXT,                   -- 明文（原型阶段，prod 由主进程保管）
  note        TEXT
);

-- v1.2.0：模板集（模块 B）
CREATE TABLE IF NOT EXISTS template_sets (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  template_ids_json TEXT NOT NULL,    -- string[] JSON（tpl-01 ~ tpl-17 子集）
  industry_ids_json  TEXT NOT NULL    -- string[] JSON（反向：关联本集的行业）
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS embeddings (
  id            TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL,
  attachment_id TEXT NOT NULL,
  chunk_idx     INTEGER NOT NULL,
  text          TEXT NOT NULL,
  vector_json   TEXT NOT NULL
);

-- v1.1.0：用户自定义模板覆盖（绝不动内置 17 模板）
CREATE TABLE IF NOT EXISTS user_templates (
  template_id TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  format      TEXT NOT NULL,
  stages_json TEXT NOT NULL,        -- number[]
  ir_json     TEXT NOT NULL,        -- TemplateIR JSON
  origin      TEXT NOT NULL,        -- 'replace' | 'edit'
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

-- v1.1.0：SOP 模块
CREATE TABLE IF NOT EXISTS sop_docs (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  category_id TEXT,
  content     TEXT NOT NULL,
  tags_json   TEXT NOT NULL,        -- string[]
  status      TEXT NOT NULL,
  favorite    INTEGER NOT NULL DEFAULT 0,
  industry_ids_json TEXT NOT NULL, -- string[]
  source      TEXT NOT NULL,        -- 'seed' | 'user' | 'import'
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sop_categories (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  parent_id TEXT
);

CREATE TABLE IF NOT EXISTS sop_links (
  id          TEXT PRIMARY KEY,
  sop_id      TEXT NOT NULL,
  industry_id TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sop_versions (
  id          TEXT PRIMARY KEY,
  sop_id      TEXT NOT NULL,
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  version     INTEGER NOT NULL,
  updated_at  TEXT NOT NULL
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_projects_industry ON projects(industry_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_docs_project ON docs(project_id);
CREATE INDEX IF NOT EXISTS idx_versions_project ON requirement_versions(project_id);
CREATE INDEX IF NOT EXISTS idx_attachments_project ON attachments(project_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_project ON embeddings(project_id);
CREATE INDEX IF NOT EXISTS idx_user_templates_id ON user_templates(template_id);
CREATE INDEX IF NOT EXISTS idx_sop_docs_status ON sop_docs(status);
CREATE INDEX IF NOT EXISTS idx_sop_docs_favorite ON sop_docs(favorite);
CREATE INDEX IF NOT EXISTS idx_sop_links_sop ON sop_links(sop_id);
CREATE INDEX IF NOT EXISTS idx_sop_links_industry ON sop_links(industry_id);
CREATE INDEX IF NOT EXISTS idx_sop_versions_sop ON sop_versions(sop_id);
