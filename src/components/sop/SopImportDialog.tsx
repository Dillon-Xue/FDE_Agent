// ============================================================================
// SopImportDialog —— 导入 SOP（docx / .md，v1.1.0，SOP 模块）
// 复用 Importer.ts 解析范式：docx 用 mammoth 抽取纯文本，.md 直接读取；
// 标题取首个 Markdown 标题或文件名；导入为草稿 SOP（source:'import'）。
// ============================================================================

import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  CircularProgress,
  Alert,
  Paper,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import mammoth from 'mammoth';
import { useSopStore } from '../../store/useSopStore';

/** SOP 导入对话框。 */
export function SopImportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: (createdId?: string) => void;
}) {
  const upsertSop = useSopStore((s) => s.upsertSop);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setFile(null);
    setTitle('');
    setContent('');
    setError('');
    setBusy(false);
  };

  const handleFile = async (f: File) => {
    setFile(f);
    setBusy(true);
    setError('');
    try {
      const lower = f.name.toLowerCase();
      let text = '';
      if (lower.endsWith('.md')) {
        text = await f.text();
      } else if (lower.endsWith('.docx')) {
        const buf = await f.arrayBuffer();
        const res = await mammoth.extractRawText({ arrayBuffer: buf });
        text = res.value;
      } else {
        setError('仅支持 .docx / .md 文件');
        setBusy(false);
        return;
      }
      const firstHeading = text.match(/^\s*#\s+(.+)$/m);
      const base = f.name.replace(/\.[^.]+$/, '');
      setTitle(firstHeading ? firstHeading[1].trim() : base);
      setContent(text.trim());
    } catch (e) {
      setError('解析失败：' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!title.trim()) {
      setError('请填写标题');
      return;
    }
    setBusy(true);
    try {
      const created = await upsertSop({
        title: title.trim(),
        content,
        tags: ['import'],
        status: 'draft',
        source: 'import',
      });
      reset();
      onClose(created.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>导入 SOP（docx / .md）</DialogTitle>
      <DialogContent dividers>
        {!file ? (
          <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}>
            选择文件（.docx / .md）
            <input
              hidden
              type="file"
              accept=".docx,.md"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = '';
              }}
            />
          </Button>
        ) : (
          <Box>
            <TextField fullWidth label="标题" value={title} onChange={(e) => setTitle(e.target.value)} sx={{ mb: 1 }} />
            <Typography variant="caption" color="text.secondary">正文预览（{content.length} 字）</Typography>
            <Paper variant="outlined" sx={{ p: 1, maxHeight: 200, overflowY: 'auto', mt: 0.5 }}>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {content.slice(0, 1200)}
              </Typography>
            </Paper>
            <Button size="small" sx={{ mt: 1 }} onClick={() => { setFile(null); setContent(''); setTitle(''); }}>
              重新选择
            </Button>
          </Box>
        )}
        {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { reset(); onClose(); }}>取消</Button>
        <Button variant="contained" disabled={!file || busy} onClick={handleConfirm}>导入</Button>
      </DialogActions>
    </Dialog>
  );
}
