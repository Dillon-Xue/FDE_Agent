// ============================================================================
// SopImportDialog —— 导入 SOP（docx / .md，v1.1.0，SOP 模块）
// 复用 mammoth 解析范式：docx 用 mammoth.convertToHtml 抽取 HTML，
// 再经轻量转换得到 Markdown（保留表格、列表、标题等结构）；
// .md 直接读取；标题取首个 Markdown 标题或文件名。
// 导入为草稿 SOP（source:'import'）。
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
  Alert,
  Paper,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import mammoth from 'mammoth';
import { useSopStore } from '../../store/useSopStore';

/** 将 mammoth 输出的 HTML 转为 Markdown（保留表格、标题、列表、粗体、斜体）。 */
function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;

  const escapeCell = (text: string) => text.replace(/\|/g, '\\|').trim();

  const walk = (el: Element): string => {
    const tag = el.tagName.toLowerCase();

    if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      if (rows.length === 0) return '';
      const lines = rows.map((tr) =>
        Array.from(tr.querySelectorAll('td, th'))
          .map((cell) => ` ${escapeCell(cell.textContent ?? '')} `)
          .join('|'),
      );
      const colCount = rows[0]?.querySelectorAll('td, th').length ?? 0;
      const separator = Array.from({ length: colCount }, () => ' --- ').join('|');
      lines.splice(1, 0, separator);
      return `\n${lines.map((l) => `|${l}|`).join('\n')}\n\n`;
    }

    if (tag === 'p') return `\n${inline(el)}\n\n`;

    if (tag === 'br') return '\n';

    if (tag === 'h1') return `\n# ${el.textContent?.trim() ?? ''}\n\n`;
    if (tag === 'h2') return `\n## ${el.textContent?.trim() ?? ''}\n\n`;
    if (tag === 'h3') return `\n### ${el.textContent?.trim() ?? ''}\n\n`;
    if (tag === 'h4') return `\n#### ${el.textContent?.trim() ?? ''}\n\n`;
    if (tag === 'h5') return `\n##### ${el.textContent?.trim() ?? ''}\n\n`;
    if (tag === 'h6') return `\n###### ${el.textContent?.trim() ?? ''}\n\n`;

    if (tag === 'ul') {
      return `\n${Array.from(el.children).map((li) => `- ${inline(li)}`).join('\n')}\n\n`;
    }
    if (tag === 'ol') {
      return `\n${Array.from(el.children).map((li, i) => `${i + 1}. ${inline(li)}`).join('\n')}\n\n`;
    }

    // 递归其它容器
    return Array.from(el.childNodes)
      .map((child) => {
        if (child.nodeType === Node.TEXT_NODE) return child.textContent ?? '';
        if (child.nodeType === Node.ELEMENT_NODE) return walk(child as Element);
        return '';
      })
      .join('');
  };

  const inline = (el: Element): string =>
    Array.from(el.childNodes)
      .map((child) => {
        if (child.nodeType === Node.TEXT_NODE) return child.textContent ?? '';
        if (child.nodeType === Node.ELEMENT_NODE) {
          const c = child as Element;
          const t = c.tagName.toLowerCase();
          const inner = inline(c);
          if (t === 'strong' || t === 'b') return `**${inner}**`;
          if (t === 'em' || t === 'i') return `*${inner}*`;
          if (t === 'br') return '\n';
          return inner;
        }
        return '';
      })
      .join('')
      .trim();

  return walk(body).replace(/\n{3,}/g, '\n\n').trim();
}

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
        const res = await mammoth.convertToHtml({ arrayBuffer: buf });
        text = htmlToMarkdown(res.value);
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
