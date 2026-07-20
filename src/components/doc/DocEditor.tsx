import React, { useState } from 'react';
import { Box, Typography, TextField, Table, TableHead, TableRow, TableCell, TableBody, Paper, Button, Stack, Chip } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import type { GeneratedDoc, SectionNode } from '../../types';
import { computeCompletion } from '../../types/template';
import { RiskLight } from '../common';
import { TemplateIO } from './TemplateIO';

/** 不可变更新某个节点（按 id）。 */
function updateNode(nodes: SectionNode[], id: string, patch: Partial<SectionNode>): SectionNode[] {
  return nodes.map((n) => {
    if (n.id === id) return { ...n, ...patch };
    if (n.children) return { ...n, children: updateNode(n.children, id, patch) };
    return n;
  });
}

/** 递归更新单元格值。 */
function updateCell(nodes: SectionNode[], id: string, rowIdx: number, colIdx: number, value: string): SectionNode[] {
  return nodes.map((n) => {
    if (n.id === id && n.rows) {
      const rows = n.rows.map((r, ri) =>
        r.map((c, ci) => (ri === rowIdx && ci === colIdx ? { ...c, value, filled: !!value } : c)),
      );
      return { ...n, rows };
    }
    if (n.children) return { ...n, children: updateCell(n.children, id, rowIdx, colIdx, value) };
    return n;
  });
}

/** 截断过长文本（超过 max 个字符时加省略号）。 */
function truncate(text: string, max: number): string {
  if (!text) return text;
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

/** 表头关键词：命中则视为「描述性列」，分配更大列宽。 */
const DESCRIPTIVE_COL_RE = /(应对|措施|备注|说明|描述|内容|分析|方案|结论|结果|风险|建议|要点|关注)/;

/** 列最小宽度策略（px）：编号列窄、描述列宽、其余适中。 */
function columnMinWidth(headerCells: { value: string; placeholder?: string }[], ci: number): number {
  if (ci === 0) return 90; // 第一列（编号类）固定窄宽
  const h = (headerCells[ci]?.value || headerCells[ci]?.placeholder || '').toString();
  if (DESCRIPTIVE_COL_RE.test(h)) return 180; // 描述性列给更大空间
  return 110; // 其余列均分/适中
}

/** 表头单元格样式（加粗 + 淡灰背景 + 稍大字号）。 */
const HEADER_CELL_SX = {
  fontWeight: 700,
  backgroundColor: '#F8FAFC',
  fontSize: '0.8rem',
  color: '#0F172A',
  whiteSpace: 'nowrap',
  borderBottom: '2px solid #E2E8F0',
} as const;

/**
 * 文档编辑器（基于 SOP 模板 + 空白红字 + 内联编辑）。
 * interaction-spec §4.6 / PRD §8.3。
 */
export function DocEditor({
  doc,
  projectName,
  onSave,
  onExportDoc,
  onExportProject,
}: {
  doc: GeneratedDoc;
  projectName: string;
  onSave: (doc: GeneratedDoc) => void;
  onExportDoc: () => void;
  onExportProject: () => void;
}) {
  const [sections, setSections] = useState<SectionNode[]>(doc.sections);
  const [dirty, setDirty] = useState(false);

  const { completion, redFieldCount } = computeCompletion(sections);

  const editValue = (id: string, value: string) => {
    const filled = value.trim().length > 0;
    setSections((s) => updateNode(s, id, { value, filled, redHint: filled ? undefined : '需填写' }));
    setDirty(true);
  };

  const editCell = (id: string, ri: number, ci: number, value: string) => {
    setSections((s) => updateCell(s, id, ri, ci, value));
    setDirty(true);
  };

  const save = () => {
    onSave({ ...doc, sections });
    setDirty(false);
  };

  const renderNode = (node: SectionNode, depth: number): React.ReactNode => {
    if (node.type === 'heading') {
      const level = Math.min(depth + 1, 4);
      const variant = level <= 1 ? 'h6' : level === 2 ? 'subtitle1' : 'subtitle2';
      return (
        <Box key={node.id} sx={{ mt: depth === 0 ? 2 : 1 }}>
          <Typography variant={variant as 'h6'} sx={{ fontWeight: 700, color: '#0F172A' }}>
            {node.title}
          </Typography>
          {node.children?.map((c) => renderNode(c, depth + 1))}
        </Box>
      );
    }

    if (node.type === 'table' && node.rows) {
      const headerCells = node.rows[0] ?? [];
      const colCount = headerCells.length;
      // 表总最小宽度 = 各列最小宽度之和，保证横向可滚动且列不被压成极窄。
      const tableMinWidth = Array.from({ length: colCount }, (_, ci) => columnMinWidth(headerCells, ci)).reduce(
        (a, b) => a + b,
        0,
      );
      return (
        <Paper key={node.id} variant="outlined" sx={{ p: 1, mt: 1, overflowX: 'auto' }}>
          <Typography variant="caption" color="text.secondary">{node.title}</Typography>
          <Table size="small" sx={{ minWidth: tableMinWidth, tableLayout: 'fixed' }}>
            <TableHead>
              <TableRow>
                {headerCells.map((c, ci) => (
                  <TableCell key={ci} sx={{ ...HEADER_CELL_SX, width: columnMinWidth(headerCells, ci) }}>
                    {truncate(c.value || c.placeholder || '', 14)}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {node.rows.slice(1).map((row, ri) => (
                <TableRow key={ri}>
                  {row.map((cell, ci) => (
                    <TableCell
                      key={ci}
                      sx={{ verticalAlign: 'top', width: columnMinWidth(headerCells, ci), p: 0.5 }}
                    >
                      <TextField
                        size="small"
                        fullWidth
                        multiline
                        minRows={cell.value && cell.value.length > 15 ? 2 : 1}
                        value={cell.value}
                        placeholder={truncate(cell.placeholder ?? '', 15)}
                        onChange={(e) => editCell(node.id, ri + 1, ci, e.target.value)}
                        sx={
                          cell.filled
                            ? { '& .MuiInputBase-root': { bgcolor: '#fff' } }
                            : {
                                // 未填：更深红字（#B91C1C）置于白底，提升对比度
                                '& .MuiInputBase-input': { color: '#B91C1C' },
                                '& .MuiInputBase-root': { bgcolor: '#fff' },
                                '& .MuiInputBase-input::placeholder': { color: '#B91C1C', opacity: 0.7 },
                              }
                        }
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      );
    }

    // paragraph / placeholder
    return (
      <Box key={node.id} sx={{ mt: 1 }}>
        <Typography variant="caption" color="text.secondary">{node.title}</Typography>
        <TextField
          fullWidth
          size="small"
          multiline
          minRows={node.value && node.value.length > 60 ? 3 : 1}
          value={node.value}
          placeholder={node.redHint || node.placeholder || '请填写'}
          onChange={(e) => editValue(node.id, e.target.value)}
          sx={{
            '& .MuiInputBase-input': { color: node.filled ? 'inherit' : '#DC2626' },
            '& .MuiOutlinedInput-root': node.filled ? {} : { backgroundColor: '#FEE2E2' },
          }}
          helperText={!node.filled ? node.redHint || '需填写' : undefined}
          FormHelperTextProps={{ sx: { color: '#DC2626' } }}
        />
      </Box>
    );
  };

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1, flexWrap: 'wrap' }}>
        <Typography variant="h6">{doc.templateName}</Typography>
        <Chip size="small" label={`版本 ${doc.version}`} />
        <Chip size="small" label={`完成度 ${Math.round(completion * 100)}%`} color={completion >= 0.6 ? 'success' : 'warning'} variant="outlined" />
        <Chip size="small" label={`红字 ${redFieldCount}`} color="error" variant="outlined" />
        <Box sx={{ flex: 1 }} />
        <TemplateIO doc={doc} projectName={projectName} onExportDoc={onExportDoc} onExportProject={onExportProject} />
        <Button size="small" variant="contained" startIcon={<SaveIcon />} disabled={!dirty} onClick={save}>保存</Button>
      </Stack>
      <Paper variant="outlined" sx={{ p: 2, maxHeight: '70vh', overflowY: 'auto' }}>
        {sections.map((n) => renderNode(n, 0))}
      </Paper>
    </Box>
  );
}
