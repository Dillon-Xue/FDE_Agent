// ============================================================================
// TemplateSetTree —— 模板管理页左侧「模板集」树（v1.2.0，模块 B）
// 列出全部模板集（含成员数、关联行业），点击选中；提供新建 / 删除入口。
// ============================================================================

import React from 'react';
import { Box, Typography, List, ListItemButton, ListItemText, Chip, Stack, IconButton, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import FolderIcon from '@mui/icons-material/Folder';
import { useTemplateSetStore } from '../../store/useTemplateSetStore';
import { INDUSTRY_LABELS } from '../../data/industryPacks';

/** 模板集树。 */
export function TemplateSetTree({
  selectedSetId,
  onSelect,
  onNew,
  onDelete,
}: {
  selectedSetId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete?: (id: string) => void;
}) {
  const templateSets = useTemplateSetStore((s) => s.templateSets);

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
        <Typography variant="subtitle2" sx={{ flex: 1 }}>模板集（{templateSets.length}）</Typography>
        <Tooltip title="新建模板集">
          <IconButton size="small" onClick={onNew}><AddIcon fontSize="small" /></IconButton>
        </Tooltip>
      </Box>
      <List dense sx={{ py: 0 }}>
        {templateSets.map((ts) => (
          <ListItemButton key={ts.id} selected={ts.id === selectedSetId} onClick={() => onSelect(ts.id)}>
            <FolderIcon fontSize="small" sx={{ mr: 1, color: ts.id === selectedSetId ? 'primary' : 'action' }} />
            <ListItemText primary={ts.name} secondary={`${ts.templateIds.length} 个模板`} />
            <Stack direction="row" spacing={0.5} sx={{ ml: 1 }}>
              {ts.industryIds.slice(0, 2).map((id) => (
                <Chip key={id} size="small" label={INDUSTRY_LABELS[id] ?? id} variant="outlined" />
              ))}
            </Stack>
            {onDelete && (
              <Tooltip title="删除模板集">
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete!(ts.id);
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </ListItemButton>
        ))}
        {templateSets.length === 0 && (
          <Typography variant="caption" color="text.secondary">暂无模板集</Typography>
        )}
      </List>
    </Box>
  );
}
