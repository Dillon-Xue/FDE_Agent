// ============================================================================
// 文档编辑器页（路由 /projects/:id/doc/:docId）
// 展示 DocEditor：内联编辑 + 红字提示 + 保存（IndexedDB）+ 导出 docx / 按项目 zip。
// PRD §8.3 / interaction-spec §4.6。
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Box, Typography, Button, Paper, CircularProgress, Alert } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import type { GeneratedDoc } from '../types';
import { useProjectStore } from '../store/useProjectStore';
import { DocEditor } from '../components/doc/DocEditor';
import { exportDoc, exportProjectDocs } from '../services/export/Exporter';
import { routes } from '../routes';
import { buildStageDoc, parseDocId } from '../data/planGenerator';
import { getTemplate } from '../data/templates';

/** 文档编辑器页。 */
export function DocEditorPage() {
  const { id = '', docId = '' } = useParams();
  const navigate = useNavigate();

  const projects = useProjectStore((s) => s.projects);
  const saveDoc = useProjectStore((s) => s.saveDoc);

  const [doc, setDoc] = useState<GeneratedDoc | null>(null);
  const [allDocs, setAllDocs] = useState<GeneratedDoc[]>([]);
  const [loading, setLoading] = useState(true);

  const project = projects.find((p) => p.projectId === id);
  const projectName = project?.name ?? '项目';

  useEffect(() => {
    let active = true;
    (async () => {
      let d = await useProjectStore.getState().getDoc(docId);
      let docs = await useProjectStore.getState().loadDocs(id);
      if (!active) return;

      // 层 A 修复：旧持久化脏数据可能以错误的 templateId 命中（旧 makeDocId 不带 ioItemId，
      // 多个 IO 项共用同一 docId 互相覆盖）。若命中文档的 templateId 与当前路由不一致，
      // 丢弃并走下方 fallback 重建，避免「点开干系人清单却看到项目启动计划书」。
      const parsed = parseDocId(docId, id);
      if (d && parsed.templateId && d.templateId !== parsed.templateId) {
        d = undefined;
      }

      // 降级：文档不存在时，基于 templateId 的 fallbackIr 自动初始化一个空白文档，
      // 避免「未找到该文档」死胡同（需求 2）。
      if (!d) {
        const project = useProjectStore.getState().projects.find((p) => p.projectId === id);
        const parsedTplId = parsed.templateId ?? '';
        const tpl = parsedTplId ? getTemplate(parsedTplId) : undefined;
        if (project && tpl) {
          d = await buildStageDoc(project, parsedTplId, undefined, parsed.ioItemId);
          await useProjectStore.getState().saveDoc(d);
          docs = await useProjectStore.getState().loadDocs(id);
          if (!active) return;
        }
      }

      setDoc(d ?? null);
      setAllDocs(docs);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [id, docId]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!doc) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <Typography sx={{ mb: 2 }}>未找到该文档</Typography>
        <Button variant="contained" onClick={() => navigate(routes.project(id))}>
          返回项目
        </Button>
      </Paper>
    );
  }

  const handleSave = (next: GeneratedDoc): void => {
    void saveDoc(next);
  };

  const handleExportDoc = (): void => {
    void exportDoc(doc, projectName);
  };

  const handleExportProject = (): void => {
    void exportProjectDocs(projectName, allDocs.length ? allDocs : [doc]);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <Link to={routes.project(id)} style={{ textDecoration: 'none' }}>
          <Button startIcon={<ArrowBackIcon />} sx={{ color: '#64748B', textTransform: 'none' }}>
            返回项目
          </Button>
        </Link>
        {project && (
          <Typography variant="caption" color="text.secondary">
            {project.name} · 阶段 {doc.stage} · {doc.templateName}
          </Typography>
        )}
      </Box>

      <DocEditor
        doc={doc}
        projectName={projectName}
        onSave={handleSave}
        onExportDoc={handleExportDoc}
        onExportProject={handleExportProject}
      />

      <Alert severity="info" sx={{ mt: 2 }}>
        编辑后点击「保存」写入本地库（IndexedDB）；可导出为 docx 或按项目打包 zip。未填字段以红字标记，
        可对接模板 AI 生成（离线时保留红字，保证可演示）。
      </Alert>
    </Box>
  );
}
