// ============================================================================
// 需求版本管理页（REQ5，PRD §十）—— 路由 /projects/:id/versions
// 功能：
//  ① loadVersions(projectId) 列出该项目全部版本，按 createdAt 倒序；
//  ② 「保存当前快照」：取 project.overview + project.common 序列化为 snapshot，
//     version 自动递增（V1.0.0 → V1.0.1），可调 changeNote，调 saveVersion 入库；
//  ③ 点击某版本展开查看 overview/common 摘要，并与上一版本做字段级 diff 概览；
//  ④ 项目页「需求版本」入口已在 ProjectDetailPage 提供（Link 跳转到本路由）。
// 仅依赖 React + 本地存储，遵循最小变更原则，不改动其它已实现模块。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Chip,
  Paper,
  Grid,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  TextField,
  Divider,
  List,
  ListItem,
  ListItemText,
  Tooltip,
  Stack,
  Alert,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SaveIcon from '@mui/icons-material/Save';
import HistoryIcon from '@mui/icons-material/History';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CompareIcon from '@mui/icons-material/Compare';
import DescriptionIcon from '@mui/icons-material/Description';
import DownloadIcon from '@mui/icons-material/Download';
import ArchiveIcon from '@mui/icons-material/Archive';
import { useProjectStore } from '../store/useProjectStore';
import { templatesForStage } from '../data/templates';
import type { ArchivedDoc, CommonContent, ProjectOverview, RequirementVersion } from '../types';
import { toArchivedDoc, exportSingleArchivedDoc, exportVersionDocs } from '../services/export/Exporter';

/** 阶段号 → 中文名（用于文档列表展示）。 */
const STAGE_NAMES: Record<number, string> = {
  1: '阶段一',
  2: '阶段二',
  3: '阶段三',
  4: '阶段四',
  5: '阶段五',
  6: '阶段六',
  7: '阶段七',
};

/** 解析版本号 'V1.0.0' → [1, 0, 0]；格式不符回退 [1,0,0]。 */
function parseVersion(v: string): [number, number, number] {
  const m = /^V?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  if (!m) return [1, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** 递增补丁号：'V1.0.0' → 'V1.0.1'。 */
function bumpVersion(v: string): string {
  const [maj, min, pat] = parseVersion(v);
  return `V${maj}.${min}.${pat + 1}`;
}

/** 由项目阶段模板推导其全部交付物文档 id（与 ProjectDetailPage 文档命名一致）。 */
function allStageDocIds(projectId: string): string[] {
  const ids = new Set<string>();
  for (let stage = 1; stage <= 7; stage++) {
    for (const t of templatesForStage(stage)) ids.add(`doc-${projectId}-${t.templateId}`);
  }
  return [...ids];
}

/** overview 参与对比的字段（含中文标签）。 */
const OVERVIEW_FIELDS: ReadonlyArray<readonly [keyof ProjectOverview, string]> = [
  ['client', '客户'],
  ['industryName', '行业'],
  ['overview', '项目概述'],
  ['customerNeeds', '客户需求'],
  ['customerPainPoints', '客户痛点'],
  ['transformGoals', '转型目标'],
  ['integrationSystems', '集成系统'],
  ['customerTools', '客户工具'],
  ['budget', '预算'],
  ['cost', '成本'],
];

/** 版本间单字段差异。 */
interface FieldDiff {
  label: string;
  from: string;
  to: string;
}

/** 版本间通用内容（项目级）增删差异。 */
interface CommonDiff {
  added: string[];
  removed: string[];
}

/** 两个快照的完整差异（prev = 较早版本，curr = 较晚版本）。 */
interface VersionDiff {
  fields: FieldDiff[];
  common: CommonDiff;
}

/** 仅参与版本对比的 3 个 CommonItem[] 类目（与 CommonContent 新增的 string[] 字段区分）。 */
type CommonItemCat = 'aiEntryPoints' | 'riskPoints' | 'industryPainPoints';

const COMMON_CATS: ReadonlyArray<readonly [CommonItemCat, string]> = [
  ['aiEntryPoints', 'AI 切入点'],
  ['riskPoints', '风险点'],
  ['industryPainPoints', '行业痛点'],
];

function catLabel(cat: CommonItemCat): string {
  const found = COMMON_CATS.find(([k]) => k === cat);
  return found ? found[1] : cat;
}

/** 对比两个快照，返回字段级与通用内容级 diff 概览。 */
function diffSnapshots(prev: RequirementVersion['snapshot'], curr: RequirementVersion['snapshot']): VersionDiff {
  const fields: FieldDiff[] = [];
  for (const [key, label] of OVERVIEW_FIELDS) {
    const from = String(prev.overview[key] ?? '');
    const to = String(curr.overview[key] ?? '');
    if (from !== to) fields.push({ label, from, to });
  }
  const fromPeriod = `${prev.overview.period.start} ~ ${prev.overview.period.end}`;
  const toPeriod = `${curr.overview.period.start} ~ ${curr.overview.period.end}`;
  if (fromPeriod !== toPeriod) fields.push({ label: '周期', from: fromPeriod, to: toPeriod });

  const added: string[] = [];
  const removed: string[] = [];
  for (const [cat] of COMMON_CATS) {
    const prevTitles = new Set(prev.common[cat].map((i) => i.title));
    const currTitles = new Set(curr.common[cat].map((i) => i.title));
    for (const it of curr.common[cat]) if (!prevTitles.has(it.title)) added.push(`[${catLabel(cat)}] ${it.title}`);
    for (const it of prev.common[cat]) if (!currTitles.has(it.title)) removed.push(`[${catLabel(cat)}] ${it.title}`);
  }
  return { fields, common: { added, removed } };
}

/** 取快照概述关键字段用于列表摘要展示。 */
function overviewSummaryLines(snapshot: RequirementVersion['snapshot']): Array<{ label: string; value: string }> {
  const o = snapshot.overview;
  return [
    { label: '客户', value: o.client },
    { label: '行业', value: o.industryName },
    { label: '周期', value: `${o.period.start} ~ ${o.period.end}` },
    { label: '预算 / 成本', value: `${o.budget} / ${o.cost}` },
    { label: '项目概述', value: o.overview },
    { label: '客户需求', value: o.customerNeeds },
  ];
}

/** 需求版本管理页。 */
export function RequirementVersionsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const loadVersions = useProjectStore((s) => s.loadVersions);
  const saveVersion = useProjectStore((s) => s.saveVersion);
  const updateProject = useProjectStore((s) => s.updateProject);
  const loadDocs = useProjectStore((s) => s.loadDocs);

  const project = id ? projects.find((p) => p.projectId === id) : undefined;
  const [versions, setVersions] = useState<RequirementVersion[]>([]);
  const [changeNote, setChangeNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState<string | false>(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingVersion, setExportingVersion] = useState<string | null>(null);
  const [exportingDoc, setExportingDoc] = useState<string | null>(null);

  // 加载该项目的全部版本（项目 requirementVersion 变化后也重新拉取）。
  useEffect(() => {
    if (!id) return;
    let alive = true;
    loadVersions(id)
      .then((vs) => {
        if (alive) setVersions(vs);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : '加载版本失败');
      });
    return () => {
      alive = false;
    };
  }, [id, loadVersions, project?.requirementVersion]);

  // 按 createdAt 倒序（最新在前）。
  const sorted = useMemo(
    () => [...versions].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)),
    [versions],
  );

  // 下一个版本号：以最新已存版本为基准递增。
  const nextVersion = useMemo(() => {
    const base = sorted.length > 0 ? (sorted[0]?.version ?? project?.requirementVersion) : project?.requirementVersion;
    return bumpVersion(base ?? 'V1.0.0');
  }, [sorted, project?.requirementVersion]);

  /** 保存当前项目快照为新版本。 */
  const handleSave = async () => {
    if (!project) return;
    setSaving(true);
    setError(null);
    try {
      const snapshot: RequirementVersion['snapshot'] = {
        overview: JSON.parse(JSON.stringify(project.overview)) as ProjectOverview,
        common: JSON.parse(JSON.stringify(project.common)) as CommonContent,
      };
      // 归档真实文档内容快照（v1.2.0，模块 C）：取当前项目全部已生成文档，镜像为 ArchivedDoc。
      const liveDocs = await loadDocs(project.projectId);
      const docsSnapshot: ArchivedDoc[] = liveDocs.map(toArchivedDoc);

      const v: RequirementVersion = {
        projectId: project.projectId,
        version: nextVersion,
        createdAt: new Date().toISOString(),
        snapshot,
        linkedDocs: allStageDocIds(project.projectId),
        docsSnapshot,
        changeNote: changeNote.trim(),
      };
      await saveVersion(v);
      // 同步项目当前版本号，保证下次保存基于最新版本递增。
      await updateProject(project.projectId, { ...project, requirementVersion: nextVersion });
      setChangeNote('');
      const loaded = await loadVersions(project.projectId);
      setVersions(loaded);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存版本失败');
    } finally {
      setSaving(false);
    }
  };

  if (!project) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <Typography sx={{ mb: 2 }}>未找到该项目</Typography>
        <Button variant="contained" onClick={() => navigate('/dashboard')}>返回工作台</Button>
      </Paper>
    );
  }

  /** 导出某版本的全部归档文档为 zip 过程文档包。 */
  const handleExportVersion = async (v: RequirementVersion): Promise<void> => {
    if (!v.docsSnapshot || v.docsSnapshot.length === 0) return;
    setExportingVersion(v.version);
    try {
      await exportVersionDocs(project.name, v.version, project.projectId, v.docsSnapshot);
    } catch (e) {
      setError(e instanceof Error ? e.message : '导出版本文档失败');
    } finally {
      setExportingVersion(null);
    }
  };

  /** 导出单个归档文档为 docx。 */
  const handleExportDoc = async (ad: ArchivedDoc): Promise<void> => {
    setExportingDoc(ad.docId);
    try {
      await exportSingleArchivedDoc(ad, project.projectId, project.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : '导出文档失败');
    } finally {
      setExportingDoc(null);
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <IconBack projectId={project.projectId} />
        <Typography variant="h6">需求版本管理</Typography>
        <Chip size="small" label={project.name} />
        <Chip size="small" icon={<HistoryIcon />} label={`当前 ${project.requirementVersion}`} variant="outlined" />
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" startIcon={<SaveIcon />} onClick={handleSave} disabled={saving}>
          {saving ? '保存中…' : '保存当前快照'}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* 保存面板：下一版本号 + 变更说明 */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
          <Box>
            <Typography variant="caption" color="text.secondary">下一版本号（自动递增）</Typography>
            <Box>
              <Chip color="primary" label={nextVersion} />
            </Box>
          </Box>
          <TextField
            fullWidth
            size="small"
            label="变更说明（changeNote）"
            placeholder="简述本次快照相较上一版的变化…"
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            multiline
            minRows={1}
            maxRows={3}
          />
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          将把当前项目的「项目概述（overview）」与「项目级通用内容（common）」固化为快照存入本地库。
        </Typography>
      </Paper>

      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        历史版本（共 {sorted.length} 个，最新在前）
      </Typography>

      {sorted.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            尚无版本快照。点击右上角「保存当前快照」生成第一个版本（{nextVersion}）。
          </Typography>
        </Paper>
      ) : (
        <Stack spacing={1}>
          {sorted.map((v, idx) => {
            const prev = sorted[idx + 1];
            const diff = prev ? diffSnapshots(prev.snapshot, v.snapshot) : null;
            return (
              <Accordion
                key={v.version}
                expanded={expanded === v.version}
                onChange={(_, isExp) => setExpanded(isExp ? v.version : false)}
              >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%', flexWrap: 'wrap' }}>
                    <Chip size="small" color="primary" label={v.version} />
                    <Typography variant="body2" color="text.secondary">
                      {new Date(v.createdAt).toLocaleString('zh-CN')}
                    </Typography>
                    {v.changeNote && (
                      <Typography variant="body2" sx={{ flex: 1, minWidth: 160 }}>
                        {v.changeNote}
                      </Typography>
                    )}
                    {diff && (diff.fields.length > 0 || diff.common.added.length > 0 || diff.common.removed.length > 0) && (
                      <Tooltip title="与上一版本存在差异">
                        <Chip size="small" icon={<CompareIcon />} color="warning" variant="outlined" label="有变更" />
                      </Tooltip>
                    )}
                  </Box>
                </AccordionSummary>
                <AccordionDetails>
                  <Grid container spacing={2}>
                    {/* 快照摘要 */}
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" gutterBottom>快照摘要（overview / common）</Typography>
                      <List dense disablePadding>
                        {overviewSummaryLines(v.snapshot).map((line) => (
                          <ListItem key={line.label} disableGutters>
                            <ListItemText
                              primary={line.value || '—'}
                              primaryTypographyProps={{ variant: 'body2' }}
                              secondary={line.label}
                              secondaryTypographyProps={{ variant: 'caption', color: 'text.secondary' }}
                            />
                          </ListItem>
                        ))}
                        <ListItem disableGutters>
                          <ListItemText
                            primary={
                              <span>
                                AI 切入点 {v.snapshot.common.aiEntryPoints.length} · 风险点 {v.snapshot.common.riskPoints.length} · 行业痛点 {v.snapshot.common.industryPainPoints.length}
                              </span>
                            }
                            primaryTypographyProps={{ variant: 'body2' }}
                            secondary="项目级通用内容"
                            secondaryTypographyProps={{ variant: 'caption', color: 'text.secondary' }}
                          />
                        </ListItem>
                        <ListItem disableGutters>
                          <ListItemText
                            primary={`关联文档 ${v.linkedDocs.length} 个`}
                            primaryTypographyProps={{ variant: 'body2' }}
                            secondary="本版本覆盖的交付物文档"
                            secondaryTypographyProps={{ variant: 'caption', color: 'text.secondary' }}
                          />
                        </ListItem>
                      </List>
                    </Grid>

                    {/* 与上一版本对比 */}
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" gutterBottom>
                        {prev ? `与 ${prev.version} 对比` : '与上一版本对比'}
                      </Typography>
                      {!diff ? (
                        <Typography variant="body2" color="text.secondary">
                          首个版本，无对比基准。
                        </Typography>
                      ) : diff.fields.length === 0 && diff.common.added.length === 0 && diff.common.removed.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">
                          与上一版本内容一致，无字段变化。
                        </Typography>
                      ) : (
                        <Box>
                          {diff.fields.length > 0 && (
                            <Box sx={{ mb: 1 }}>
                              <Typography variant="caption" color="text.secondary">概述字段变化</Typography>
                              <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                                {diff.fields.map((f) => (
                                  <Box key={f.label} sx={{ fontSize: 13 }}>
                                    <b>{f.label}</b>：
                                    <span style={{ color: '#DC2626', textDecoration: 'line-through', margin: '0 4px' }}>{f.from}</span>
                                    →
                                    <span style={{ color: '#16A34A', marginLeft: 4 }}>{f.to}</span>
                                  </Box>
                                ))}
                              </Stack>
                            </Box>
                          )}
                          {diff.common.added.length > 0 && (
                            <Box sx={{ mb: 1 }}>
                              <Typography variant="caption" color="text.secondary">通用内容新增</Typography>
                              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                                {diff.common.added.map((t, i) => (
                                  <Chip key={i} size="small" color="success" variant="outlined" label={t} />
                                ))}
                              </Box>
                            </Box>
                          )}
                          {diff.common.removed.length > 0 && (
                            <Box>
                              <Typography variant="caption" color="text.secondary">通用内容移除</Typography>
                              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                                {diff.common.removed.map((t, i) => (
                                  <Chip key={i} size="small" color="default" variant="outlined" label={t} />
                                ))}
                              </Box>
                            </Box>
                          )}
                        </Box>
                      )}
                    </Grid>
                  </Grid>

                  {/* v1.2.0，模块 C：归档文档快照列表 + 导出 */}
                  <Divider sx={{ my: 1.5 }} />
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                    <Typography variant="subtitle2">归档文档快照（{v.docsSnapshot?.length ?? 0} 个）</Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<ArchiveIcon />}
                      disabled={!v.docsSnapshot || v.docsSnapshot.length === 0 || exportingVersion === v.version}
                      onClick={() => handleExportVersion(v)}
                    >
                      {exportingVersion === v.version ? '导出中…' : '导出全部（zip）'}
                    </Button>
                  </Box>
                  {v.docsSnapshot && v.docsSnapshot.length > 0 ? (
                    <List dense disablePadding sx={{ mt: 1 }}>
                      {v.docsSnapshot.map((ad) => (
                        <ListItem
                          key={ad.docId}
                          disableGutters
                          secondaryAction={
                            <Button
                              size="small"
                              startIcon={<DownloadIcon />}
                              disabled={exportingDoc === ad.docId}
                              onClick={() => handleExportDoc(ad)}
                            >
                              {exportingDoc === ad.docId ? '导出中…' : '导出'}
                            </Button>
                          }
                        >
                          <ListItemText
                            primary={
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <DescriptionIcon fontSize="small" color="action" />
                                <span>{ad.templateName}</span>
                                <Chip size="small" label={STAGE_NAMES[ad.stage] ?? `阶段${ad.stage}`} variant="outlined" />
                              </Box>
                            }
                            secondaryTypographyProps={{ component: 'div' }}
                            secondary={
                              <Box sx={{ mt: 0.5, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                                <Chip
                                  size="small"
                                  color={ad.completion >= 1 ? 'success' : 'warning'}
                                  label={`完成度 ${Math.round(ad.completion * 100)}%`}
                                />
                                <Chip
                                  size="small"
                                  color={ad.redFieldCount > 0 ? 'error' : 'default'}
                                  variant="outlined"
                                  label={`红字 ${ad.redFieldCount}`}
                                />
                                <Typography variant="caption" color="text.secondary">版本 {ad.version}</Typography>
                              </Box>
                            }
                          />
                        </ListItem>
                      ))}
                    </List>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      该版本无文档内容快照（早期版本或文档尚未生成）。
                    </Typography>
                  )}

                  {v.changeNote && (
                    <>
                      <Divider sx={{ my: 1.5 }} />
                      <Typography variant="caption" color="text.secondary">变更说明</Typography>
                      <Typography variant="body2">{v.changeNote}</Typography>
                    </>
                  )}
                </AccordionDetails>
              </Accordion>
            );
          })}
        </Stack>
      )}
    </Box>
  );
}

/** 返回项目页的图标按钮（复用 react-router Link）。 */
function IconBack({ projectId }: { projectId: string }) {
  return (
    <Tooltip title="返回项目">
      <Button
        component={Link}
        to={`/projects/${projectId}`}
        size="small"
        startIcon={<ArrowBackIcon />}
      >
        返回项目
      </Button>
    </Tooltip>
  );
}
