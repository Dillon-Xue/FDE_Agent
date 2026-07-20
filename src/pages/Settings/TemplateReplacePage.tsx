// ============================================================================
// TemplateReplacePage —— 用 docx 替换模板（v1.1.0，模板管理）
// 上传 docx → contractValidator 契约校验（格式/体积/字体/结构/必需锚点）→
// 通过则展示 IR 预览，保存写入 userTemplates（origin:'replace'）。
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
  ListItem,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import SaveIcon from '@mui/icons-material/Save';
import { getTemplate } from '../../data/templates';
import type { SopTemplate } from '../../data/templates';
import { routes } from '../../routes';
import { useTemplateStore } from '../../store/useTemplateStore';
import { validateContract } from '../../services/template/contractValidator';
import { ContractReport } from '../../components/template/ContractReport';
import type { TemplateIR, ContractIssue, DocFormat } from '../../types/template';

function nowIso(): string {
  return new Date().toISOString();
}

/** docx 替换模板页。 */
export function TemplateReplacePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const saveUserTemplate = useTemplateStore((s) => s.saveUserTemplate);

  const [tpl, setTpl] = useState<SopTemplate | undefined>();
  const [fileName, setFileName] = useState('');
  const [ir, setIr] = useState<TemplateIR | undefined>();
  const [issues, setIssues] = useState<ContractIssue[]>([]);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    setTpl(getTemplate(id ?? ''));
  }, [id]);

  const handleFile = async (f: File) => {
    setFileName(f.name);
    setBusy(true);
    setIssues([]);
    setIr(undefined);
    setOk(false);
    try {
      const buf = await f.arrayBuffer();
      const res = await validateContract(buf, id ?? '');
      setIssues(res.issues);
      setOk(res.ok);
      setIr(res.ir);
    } catch (e) {
      setIssues([{ level: 'error', code: 'CONTRACT_PARSE', message: `校验失败：${(e as Error).message}` }]);
      setOk(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!ir || !tpl) return;
    setBusy(true);
    try {
      await saveUserTemplate({
        templateId: tpl.templateId,
        name: tpl.name,
        format: tpl.format as DocFormat,
        stages: tpl.stages,
        ir: { ...ir, templateId: tpl.templateId, title: tpl.name, format: tpl.format as DocFormat },
        origin: 'replace',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      setToast('已用 docx 替换模板');
      setTimeout(() => navigate(routes.settingsTemplates), 600);
    } finally {
      setBusy(false);
    }
  };

  if (!tpl) {
    return (
      <Box>
        <Typography variant="h6">未找到模板：{id}</Typography>
        <Button sx={{ mt: 2 }} startIcon={<ArrowBackIcon />} onClick={() => navigate(routes.settingsTemplates)}>返回</Button>
      </Box>
    );
  }

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(routes.settingsTemplates)}>返回</Button>
        <Typography variant="h6">docx 替换 · {tpl.name}</Typography>
        <Chip size="small" label={`#${tpl.templateId}`} variant="outlined" />
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<SaveIcon />} disabled={!ok || busy} onClick={handleSave}>
          保存替换
        </Button>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        上传 .docx 将通过契约校验（格式 / 体积 ≤10MB / 字体 / 结构含标题+表格+【】占位符 / 必需锚点章节），通过后写入本地覆盖。
      </Typography>

      <Divider sx={{ mb: 2 }} />

      <Paper
        variant="outlined"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
        sx={{
          p: 3,
          textAlign: 'center',
          borderStyle: 'dashed',
          borderColor: drag ? '#2563EB' : '#CBD5E1',
          background: drag ? '#EFF6FF' : '#F8FAFC',
          cursor: 'pointer',
          mb: 2,
        }}
      >
        <input
          hidden
          type="file"
          accept=".docx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
          id="replace-docx-input"
        />
        <label htmlFor="replace-docx-input" style={{ cursor: 'pointer' }}>
          {busy ? (
            <CircularProgress size={28} />
          ) : (
            <>
              <UploadFileIcon sx={{ color: '#2563EB', fontSize: 32 }} />
              <Typography variant="body2" sx={{ mt: 1 }}>
                拖入或点击上传 .docx 模板
              </Typography>
              {fileName && (
                <Typography variant="caption" color="text.secondary">已选择：{fileName}</Typography>
              )}
            </>
          )}
        </label>
      </Paper>

      {issues.length > 0 && <ContractReport issues={issues} ok={ok} />}

      {ok && ir && (
        <Paper variant="outlined" sx={{ p: 2, mt: 2, maxHeight: '50vh', overflowY: 'auto' }}>
          <Typography variant="subtitle2" gutterBottom>解析预览（标题：{ir.title}）</Typography>
          <Box component="ul" sx={{ m: 0, pl: 3 }}>
            {ir.sections.map((n) => (
              <ListItem key={n.id} disableGutters sx={{ display: 'list-item' }}>
                <Typography variant="body2">
                  {n.type === 'table' ? `📊 表格：${n.title}` : n.title || '（段落）'}
                </Typography>
              </ListItem>
            ))}
          </Box>
        </Paper>
      )}

      <Snackbar open={!!toast} autoHideDuration={1500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
