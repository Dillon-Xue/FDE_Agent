// ============================================================================
// TemplateDocEditor —— Word 式模板可视化编辑（v1.2.0）
// 将模板 IR 渲染为类 Word 文档页面，支持在线修改：
// - 章节标题按层级渲染为文档标题
// - 段落 / 占位符为可编辑文本块
// - 表格为可编辑表格
// - 填写指引以小字提示形式出现
// 受控组件：nodes + onChange(nodes)。
// ============================================================================

import React from 'react';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import type { SectionNode, Cell } from '../../types/template';

/** 按 id 不可变更新节点字段。 */
export function patchNode(nodes: SectionNode[], id: string, patch: Partial<SectionNode>): SectionNode[] {
  return nodes.map((n) => {
    if (n.id === id) return { ...n, ...patch };
    if (n.children) return { ...n, children: patchNode(n.children, id, patch) };
    return n;
  });
}

/** 按 表格id + 行列 不可变更新单元格。 */
export function patchCell(
  nodes: SectionNode[],
  tableId: string,
  ri: number,
  ci: number,
  patch: Partial<Cell>,
): SectionNode[] {
  return nodes.map((n) => {
    if (n.id === tableId && n.rows) {
      const rows = n.rows.map((row, i) =>
        i === ri ? row.map((c, j) => (j === ci ? { ...c, ...patch } : c)) : row,
      );
      return { ...n, rows };
    }
    if (n.children) return { ...n, children: patchCell(n.children, tableId, ri, ci, patch) };
    return n;
  });
}

/** 标题层级对应字号。 */
function headingVariant(level: number): 'h4' | 'h5' | 'h6' | 'subtitle1' {
  switch (level) {
    case 1:
      return 'h4';
    case 2:
      return 'h5';
    case 3:
      return 'h6';
    default:
      return 'subtitle1';
  }
}

interface TemplateDocEditorProps {
  nodes: SectionNode[];
  onChange: (nodes: SectionNode[]) => void;
  depth?: number;
}

/** Word 式模板文档编辑器。 */
export function TemplateDocEditor({ nodes, onChange, depth = 0 }: TemplateDocEditorProps) {
  return (
    <Box>
      {nodes.map((n) => {
        if (n.type === 'heading') {
          return (
            <Box key={n.id} sx={{ mt: depth === 0 ? 3 : 2, mb: 1.5 }}>
              <Typography variant={headingVariant(n.level)} fontWeight={700} color="#0F172A" gutterBottom>
                {n.title}
              </Typography>
              {n.children && n.children.length > 0 && (
                <Box sx={{ pl: depth === 0 ? 0 : 2 }}>
                  <TemplateDocEditor
                    nodes={n.children}
                    onChange={(c) => onChange(patchNode(nodes, n.id, { children: c }))}
                    depth={depth + 1}
                  />
                </Box>
              )}
            </Box>
          );
        }

        if (n.type === 'table') {
          return (
            <Box key={n.id} sx={{ mt: 2, mb: 2 }}>
              {n.title && (
                <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
                  {n.title}
                </Typography>
              )}
              <Table
                size="small"
                sx={{
                  border: '1px solid #CBD5E1',
                  '& .MuiTableCell-root': { border: '1px solid #CBD5E1', p: 1 },
                }}
              >
                <TableHead>
                  <TableRow sx={{ bgcolor: '#F1F5F9' }}>
                    {(n.rows?.[0] ?? []).map((c, ci) => (
                      <TableCell key={ci} sx={{ fontWeight: 700, width: `${100 / (n.rows?.[0].length ?? 1)}%` }}>
                        <TextField
                          fullWidth
                          variant="standard"
                          placeholder={`表头${ci + 1}`}
                          value={c.placeholder ?? c.value}
                          onChange={(e) =>
                            onChange(patchCell(nodes, n.id, 0, ci, { placeholder: e.target.value, value: e.target.value }))
                          }
                          InputProps={{ disableUnderline: true }}
                          inputProps={{ style: { fontWeight: 700, fontSize: 14 } }}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(n.rows ?? []).slice(1).map((row, ri) => (
                    <TableRow key={ri}>
                      {row.map((cell, ci) => (
                        <TableCell key={ci} sx={{ verticalAlign: 'top', bgcolor: '#FFFFFF' }}>
                          <TextField
                            fullWidth
                            multiline
                            variant="standard"
                            placeholder={cell.placeholder ?? ''}
                            value={cell.value}
                            onChange={(e) => {
                              const v = e.target.value;
                              onChange(patchCell(nodes, n.id, ri + 1, ci, { value: v, filled: !!v.trim() }));
                            }}
                            InputProps={{ disableUnderline: true }}
                            inputProps={{ style: { fontSize: 14, lineHeight: 1.6 } }}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          );
        }

        // paragraph / placeholder
        const isPlaceholder = n.type === 'placeholder';
        return (
          <Box key={n.id} sx={{ mt: 1.5, mb: 1.5 }}>
            {n.title && !isPlaceholder && (
              <Typography variant="body2" fontWeight={600} sx={{ mb: 0.5 }}>
                {n.title}
              </Typography>
            )}
            <Paper
              variant="outlined"
              sx={{
                p: 1.5,
                bgcolor: '#FFFFFF',
                borderColor: isPlaceholder ? '#BFDBFE' : '#E2E8F0',
                borderLeft: isPlaceholder ? '3px solid #3B82F6' : undefined,
                borderRadius: 1,
              }}
            >
              {isPlaceholder && n.placeholder && (
                <Typography variant="caption" color="primary" sx={{ display: 'block', mb: 0.5, fontWeight: 500 }}>
                  【{n.placeholder}】
                </Typography>
              )}
              <TextField
                fullWidth
                multiline
                variant="standard"
                placeholder={n.placeholder ? `在此填写 ${n.placeholder}` : '在此输入内容'}
                value={n.value}
                onChange={(e) =>
                  onChange(patchNode(nodes, n.id, { value: e.target.value, filled: !!e.target.value.trim() }))
                }
                InputProps={{ disableUnderline: true }}
                inputProps={{ style: { fontSize: 14, lineHeight: 1.8 } }}
              />
              {n.guidance && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                  💡 {n.guidance}
                </Typography>
              )}
            </Paper>
          </Box>
        );
      })}
    </Box>
  );
}
