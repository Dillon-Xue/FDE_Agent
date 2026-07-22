// ============================================================================
// SopEditor —— SOP 正文 Markdown 编辑器（v1.1.0，SOP 模块）
// 左右分栏：左侧 Markdown 源码编辑，右侧实时预览（react-markdown + remark-gfm）。
// ============================================================================

import React from 'react';
import { Box, Paper, TextField } from '@mui/material';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** SOP Markdown 编辑器（受控）。 */
export function SopEditor({
  value,
  onChange,
  height = '60vh',
}: {
  value: string;
  onChange: (v: string) => void;
  height?: string | number;
}) {
  return (
    <Box sx={{ display: 'flex', gap: 2, height, minHeight: 320 }}>
      <TextField
        value={value}
        onChange={(e) => onChange(e.target.value)}
        multiline
        fullWidth
        placeholder="在此用 Markdown 编写 SOP 正文（支持 # 标题、**加粗**、- 列表、表格等）"
        sx={{
          flex: 1,
          overflowY: 'auto',
          '& .MuiInputBase-root': {
            height: '100%',
            alignItems: 'stretch',
            fontFamily: 'monospace',
            fontSize: 13,
          },
          '& .MuiInputBase-input': {
            height: '100% !important',
            overflowY: 'auto !important',
            whiteSpace: 'pre-wrap',
            resize: 'none',
          },
        }}
      />
      <Paper
        variant="outlined"
        sx={{
          flex: 1,
          overflowY: 'auto',
          p: 2,
          background: '#fff',
          '& img': { maxWidth: '100%' },
          '& table': { borderCollapse: 'collapse', width: '100%', fontSize: 13 },
          '& th, & td': { border: '1px solid #E2E8F0', p: '4px 8px', textAlign: 'left' },
          '& th': { background: '#F8FAFC' },
          '& h1, & h2, & h3': { color: '#0F172A' },
          '& code': { background: '#F1F5F9', px: 0.5, borderRadius: 0.5 },
        }}
      >
        {value.trim() ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
        ) : (
          <Box sx={{ color: '#94A3B8', fontSize: 13 }}>预览区（实时渲染）</Box>
        )}
      </Paper>
    </Box>
  );
}
