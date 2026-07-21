// ============================================================================
// IRNodeEditor —— 模板 IR 可视化 / 表单编辑器（v1.1.0，模板管理）
// 递归渲染 SectionNode 树，支持编辑：章节标题 / 占位符 / 默认值 / 填写指引 / 表格单元格。
// 受控组件：nodes + onChange(nodes)。编辑通过不可变更新回传整棵树。
// ============================================================================

import React from 'react';
import { Box, Typography, TextField, Paper, Table, TableHead, TableRow, TableCell, TableBody, Chip } from '@mui/material';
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

/** 节点类型中文标签。 */
function typeLabel(n: SectionNode): string {
  switch (n.type) {
    case 'heading':
      return '章节';
    case 'table':
      return '表格';
    case 'placeholder':
      return '占位符';
    default:
      return '段落';
  }
}

/** IR 节点编辑器（递归）。 */
export function IRNodeEditor({
  nodes,
  onChange,
  depth = 0,
}: {
  nodes: SectionNode[];
  onChange: (nodes: SectionNode[]) => void;
  depth?: number;
}) {
  return (
    <Box>
      {nodes.map((n) => (
        <Box key={n.id} sx={{ ml: depth * 1.5, mt: depth === 0 ? 0 : 1 }}>
          {n.type === 'heading' ? (
            <Box sx={{ mt: 1.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F172A' }}>
                {n.title}
              </Typography>
              {n.children && n.children.length > 0 && (
                <IRNodeEditor nodes={n.children} onChange={(c) => onChange(patchNode(nodes, n.id, { children: c }))} depth={depth + 1} />
              )}
            </Box>
          ) : n.type === 'table' ? (
            <Paper variant="outlined" sx={{ p: 1.5, mt: 1 }}>
              <Typography variant="caption" color="text.secondary">{n.title}</Typography>
              <Table size="small" sx={{ mt: 1, tableLayout: 'fixed' }}>
                <TableHead>
                  <TableRow>
                    {(n.rows?.[0] ?? []).map((c, ci) => (
                      <TableCell key={ci} sx={{ fontWeight: 700, bgcolor: '#F8FAFC', fontSize: 12 }}>
                        <TextField
                          size="small"
                          fullWidth
                          label={`表头${ci + 1}`}
                          value={c.placeholder ?? c.value}
                          onChange={(e) => onChange(patchCell(nodes, n.id, 0, ci, { placeholder: e.target.value, value: e.target.value }))}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(n.rows ?? []).slice(1).map((row, ri) => (
                    <TableRow key={ri}>
                      {row.map((cell, ci) => (
                        <TableCell key={ci} sx={{ verticalAlign: 'top', p: 0.5 }}>
                          <TextField
                            size="small"
                            fullWidth
                            multiline
                            minRows={1}
                            placeholder={cell.placeholder ?? ''}
                            value={cell.value}
                            onChange={(e) => {
                              const v = e.target.value;
                              onChange(patchCell(nodes, n.id, ri + 1, ci, { value: v, filled: !!v.trim() }));
                            }}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          ) : (
            <Paper variant="outlined" sx={{ p: 1.5, mt: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <Chip size="small" label={typeLabel(n)} variant="outlined" />
                <TextField
                  size="small"
                  label="标题"
                  value={n.title}
                  onChange={(e) => onChange(patchNode(nodes, n.id, { title: e.target.value }))}
                  sx={{ flex: 1 }}
                />
              </Box>
              <TextField
                size="small"
                fullWidth
                label="占位符（【】）"
                value={n.placeholder ?? ''}
                onChange={(e) => onChange(patchNode(nodes, n.id, { placeholder: e.target.value }))}
                sx={{ mb: 1 }}
              />
              <TextField
                size="small"
                fullWidth
                multiline
                minRows={2}
                label="默认值"
                value={n.value}
                onChange={(e) => onChange(patchNode(nodes, n.id, { value: e.target.value, filled: !!e.target.value.trim() }))}
                sx={{ mb: 1 }}
              />
              <TextField
                size="small"
                fullWidth
                label="填写指引（💡）"
                value={n.guidance ?? ''}
                onChange={(e) => onChange(patchNode(nodes, n.id, { guidance: e.target.value }))}
              />
            </Paper>
          )}
        </Box>
      ))}
    </Box>
  );
}
