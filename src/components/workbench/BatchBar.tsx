import React from 'react';
import { Box, Button, Typography, Chip } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ClearIcon from '@mui/icons-material/Clear';

/** 批量操作条（删除[二次确认] / 暂停恢复 / 清除）。 */
export function BatchBar({
  count,
  onDelete,
  onPause,
  onResume,
  onClear,
}: {
  count: number;
  onDelete: () => void;
  onPause: () => void;
  onResume: () => void;
  onClear: () => void;
}) {
  if (count === 0) return null;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, p: 1, borderRadius: 2, background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
      <Chip size="small" label={`已选 ${count}`} color="primary" />
      <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={onDelete}>删除</Button>
      <Button size="small" startIcon={<PauseIcon />} onClick={onPause}>暂停</Button>
      <Button size="small" startIcon={<PlayArrowIcon />} onClick={onResume}>恢复</Button>
      <Box sx={{ flex: 1 }} />
      <Button size="small" startIcon={<ClearIcon />} onClick={onClear}>取消选择</Button>
    </Box>
  );
}
