// ============================================================================
// TemplateEditorPage —— 模板可视化编辑（v1.1.0，模板管理）
// 基于 IRNodeEditor 编辑模板结构（章节 / 占位符 / 默认值 / 指引 / 表格），
// 保存写入 userTemplates（origin:'edit'），绝不动内置 TEMPLATES。
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Button,
  Stack,
  Chip,
  Divider,
  Snackbar,
  CircularProgress,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SaveIcon from '@mui/icons-material/Save';
import { getTemplate } from '../../data/templates';
import { routes } from '../../routes';
import { useTemplateStore } from '../../store/useTemplateStore';
import { TemplateDocEditor } from '../../components/template/TemplateDocEditor';
import type { TemplateIR, DocFormat } from '../../types/template';

/** 模板可视化编辑页。 */
export function TemplateEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const saveUserTemplate = useTemplateStore((s) => s.saveUserTemplate);
  const getUserTemplate = useTemplateStore((s) => s.getUserTemplate);

  const [ir, setIr] = useState<TemplateIR | null>(null);
  const [templateId, setTemplateId] = useState('');
  const [name, setName] = useState('');
  const [stages, setStages] = useState<number[]>([]);
  const [format, setFormat] = useState<DocFormat>('docx');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const tpl = getTemplate(id ?? '');
    if (!tpl) {
      setNotFound(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const override = await getUserTemplate(tpl.templateId);
      const base = override?.ir ?? tpl.fallbackIr;
      // 深拷贝，避免修改内置 TEMPLATES 常量
      const cloned: TemplateIR = JSON.parse(JSON.stringify(base));
      if (!cancelled) {
        setTemplateId(tpl.templateId);
        setName(tpl.name);
        setStages(tpl.stages);
        setFormat(tpl.format);
        setIr(cloned);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, getUserTemplate]);

  const handleSave = async () => {
    if (!ir) return;
    setBusy(true);
    try {
      await saveUserTemplate({
        templateId,
        name,
        format,
        stages,
        ir: { ...ir, templateId, title: ir.title || name, format },
        origin: 'edit',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setToast('已保存自定义模板覆盖');
      setTimeout(() => navigate(routes.settingsTemplates), 600);
    } finally {
      setBusy(false);
    }
  };

  if (notFound) {
    return (
      <Box>
        <Typography variant="h6">未找到模板：{id}</Typography>
        <Button sx={{ mt: 2 }} startIcon={<ArrowBackIcon />} onClick={() => navigate(routes.settingsTemplates)}>返回</Button>
      </Box>
    );
  }

  if (!ir) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(routes.settingsTemplates)}>返回</Button>
        <Typography variant="h6">可视化编辑 · {name}</Typography>
        <Chip size="small" label={`#${templateId}`} variant="outlined" />
        <Chip size="small" label={format} variant="outlined" />
        {stages.map((s) => (<Chip key={s} size="small" label={`阶段${s}`} variant="outlined" />))}
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<SaveIcon />} disabled={busy} onClick={handleSave}>
          保存覆盖
        </Button>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        编辑将保存在本地覆盖（userTemplates），不影响内置模板；生成文档时优先使用本覆盖。
      </Typography>

      <Divider sx={{ mb: 2 }} />

      <Box sx={{ overflowY: 'auto', maxHeight: 'calc(100vh - 220px)', pb: 2 }}>
        <Paper
          elevation={3}
          sx={{
            maxWidth: 900,
            minHeight: 800,
            mx: 'auto',
            p: { xs: 2, sm: 4, md: 6 },
            bgcolor: '#FFFFFF',
            borderRadius: 1,
          }}
        >
          <Typography variant="h4" fontWeight={700} sx={{ mb: 4, textAlign: 'center' }}>
            {ir.title || name}
          </Typography>
          <TemplateDocEditor nodes={ir.sections} onChange={(sections) => setIr({ ...ir, sections })} />
        </Paper>
      </Box>

      <Snackbar open={!!toast} autoHideDuration={1500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
