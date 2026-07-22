// ============================================================================
// BatchTemplateImportDialog —— 批量导入 docx 模板覆盖（v1.2.0）
// 用户一次选择多个 .docx，系统按文件名自动匹配内置模板；
// 每文件经契约校验后写入 userTemplates。未匹配文件可手动选择目标模板。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Stack,
  TextField,
  MenuItem,
  Chip,
  Alert,
  LinearProgress,
  List,
  ListItem,
  IconButton,
  Tooltip,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import DeleteIcon from '@mui/icons-material/Delete';
import { TEMPLATES } from '../../data/templates';
import type { SopTemplate } from '../../data/templates';
import { validateContract } from '../../services/template/contractValidator';
import { useTemplateStore } from '../../store/useTemplateStore';
import type { TemplateIR, ContractIssue, DocFormat } from '../../types/template';

interface ImportItem {
  id: string;
  file: File;
  templateId: string | null;
  validating: boolean;
  ok: boolean;
  issues: ContractIssue[];
  ir?: TemplateIR;
}

function nowIso(): string {
  return new Date().toISOString();
}

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.docx$/i, '')
    .replace(/[\s_\-（）()\[\]]/g, '');
}

/** 按文件名自动匹配模板（取最高包含度）。 */
function guessTemplate(fileName: string): SopTemplate | undefined {
  const key = normalize(fileName);
  const matches = TEMPLATES.filter((t) => {
    const tName = normalize(t.name);
    return key.includes(tName) || tName.includes(key);
  });
  if (matches.length === 0) return undefined;
  // 优先最长匹配名（更准确）
  return matches.sort((a, b) => normalize(b.name).length - normalize(a.name).length)[0];
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export function BatchTemplateImportDialog({ open, onClose }: Props) {
  const saveUserTemplate = useTemplateStore((s) => s.saveUserTemplate);

  const [items, setItems] = useState<ImportItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) {
      setItems([]);
      setDone(false);
      setBusy(false);
    }
  }, [open]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newItems: ImportItem[] = Array.from(files)
      .filter((f) => f.name.toLowerCase().endsWith('.docx'))
      .map((f) => {
        const matched = guessTemplate(f.name);
        return {
          id: `${f.name}-${f.size}-${Date.now()}`,
          file: f,
          templateId: matched?.templateId ?? null,
          validating: true,
          ok: false,
          issues: [],
        };
      });

    if (newItems.length === 0) return;

    setItems((prev) => [...prev, ...newItems]);

    // 并发校验
    await Promise.all(
      newItems.map(async (it) => {
        if (!it.templateId) {
          setItems((prev) =>
            prev.map((x) => (x.id === it.id ? { ...x, validating: false, issues: [{ level: 'warn', code: 'NO_MATCH', message: '未自动匹配到模板，请手动选择' }] } : x)),
          );
          return;
        }
        try {
          const buf = await it.file.arrayBuffer();
          const res = await validateContract(buf, it.templateId);
          setItems((prev) =>
            prev.map((x) =>
              x.id === it.id
                ? { ...x, validating: false, ok: res.ok, issues: res.issues, ir: res.ir }
                : x,
            ),
          );
        } catch (e) {
          setItems((prev) =>
            prev.map((x) =>
              x.id === it.id
                ? {
                    ...x,
                    validating: false,
                    ok: false,
                    issues: [{ level: 'error', code: 'PARSE', message: `校验失败：${(e as Error).message}` }],
                  }
                : x,
            ),
          );
        }
      }),
    );
  };

  const updateTemplate = (itemId: string, templateId: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? { ...it, templateId, validating: true, ok: false, issues: [], ir: undefined }
          : it,
      ),
    );
    const it = items.find((x) => x.id === itemId);
    if (!it) return;
    void (async () => {
      try {
        const buf = await it.file.arrayBuffer();
        const res = await validateContract(buf, templateId);
        setItems((prev) =>
          prev.map((x) =>
            x.id === itemId
              ? { ...x, templateId, validating: false, ok: res.ok, issues: res.issues, ir: res.ir }
              : x,
          ),
        );
      } catch (e) {
        setItems((prev) =>
          prev.map((x) =>
            x.id === itemId
              ? {
                  ...x,
                  templateId,
                  validating: false,
                  ok: false,
                  issues: [{ level: 'error', code: 'PARSE', message: `校验失败：${(e as Error).message}` }],
                }
              : x,
          ),
        );
      }
    })();
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
  };

  const readyCount = useMemo(() => items.filter((it) => it.ok).length, [items]);

  const handleImport = async () => {
    const toImport = items.filter((it) => it.ok && it.ir && it.templateId);
    if (toImport.length === 0) return;
    setBusy(true);
    try {
      await Promise.all(
        toImport.map(async (it) => {
          const tpl = TEMPLATES.find((t) => t.templateId === it.templateId)!;
          await saveUserTemplate({
            templateId: tpl.templateId,
            name: tpl.name,
            format: tpl.format as DocFormat,
            stages: tpl.stages,
            ir: { ...it.ir!, templateId: tpl.templateId, title: tpl.name, format: tpl.format as DocFormat },
            origin: 'replace',
            createdAt: nowIso(),
            updatedAt: nowIso(),
          });
        }),
      );
      setDone(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>批量导入模板（docx 替换）</DialogTitle>
      <DialogContent dividers>
        {!done ? (
          <Stack spacing={2}>
            <Box>
              <Button component="label" variant="outlined" startIcon={<UploadFileIcon />} disabled={busy}>
                选择多个 .docx 文件
                <input
                  hidden
                  type="file"
                  multiple
                  accept=".docx"
                  onChange={(e) => handleFiles(e.target.files)}
                />
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                文件名会与内置模板名自动匹配
              </Typography>
            </Box>

            {items.length === 0 ? (
              <Alert severity="info">请选择文件开始批量导入。</Alert>
            ) : (
              <List dense disablePadding>
                {items.map((it) => (
                  <ListItem
                    key={it.id}
                    divider
                    sx={{ alignItems: 'flex-start', flexDirection: 'column', gap: 1, py: 1 }}
                    secondaryAction={
                      <IconButton size="small" onClick={() => removeItem(it.id)} disabled={busy}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    }
                  >
                    <Box sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                      <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }}>
                        {it.file.name}
                      </Typography>
                      {it.validating ? (
                        <Chip size="small" label="校验中" />
                      ) : it.ok ? (
                        <Chip size="small" label="通过" color="success" />
                      ) : (
                        <Chip size="small" label="未通过" color="error" />
                      )}
                    </Box>
                    <TextField
                      select
                      size="small"
                      fullWidth
                      label="目标模板"
                      value={it.templateId ?? ''}
                      onChange={(e) => updateTemplate(it.id, e.target.value)}
                      disabled={busy}
                    >
                      <MenuItem value=""><em>请选择模板</em></MenuItem>
                      {TEMPLATES.map((t) => (
                        <MenuItem key={t.templateId} value={t.templateId}>
                          {t.name}（{t.templateId}）
                        </MenuItem>
                      ))}
                    </TextField>
                    {it.validating && <LinearProgress sx={{ width: '100%', mt: 0.5 }} />}
                    {it.issues.length > 0 && (
                      <Box sx={{ width: '100%' }}>
                        {it.issues.map((issue, idx) => (
                          <Alert key={idx} severity={issue.level === 'error' ? 'error' : issue.level === 'warn' ? 'warning' : 'info'} sx={{ mt: 0.5, py: 0 }}>
                            {issue.message}
                          </Alert>
                        ))}
                      </Box>
                    )}
                  </ListItem>
                ))}
              </List>
            )}
          </Stack>
        ) : (
          <Alert severity="success">
            已成功导入 {readyCount} 个模板覆盖。关闭后可在模板列表中看到「已覆盖」标识。
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{done ? '关闭' : '取消'}</Button>
        {!done && (
          <Button
            variant="contained"
            disabled={readyCount === 0 || busy}
            onClick={handleImport}
          >
            {busy ? '导入中…' : `导入 ${readyCount} 个`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
