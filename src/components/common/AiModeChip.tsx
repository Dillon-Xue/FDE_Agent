import React from 'react';
import { Chip } from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import type { AiMode } from '../../types';

/** AI 模式 Chip（●本地绿 / ☁云端蓝 / 🔒强制本地）。 */
export function AiModeChip({ mode }: { mode: AiMode }) {
  if (mode === 'forced-local') {
    return (
      <Chip size="small" icon={<LockIcon fontSize="small" />} label="强制本地" color="error" variant="outlined" />
    );
  }
  if (mode === 'cloud') {
    return (
      <Chip
        size="small"
        icon={<span style={{ fontSize: 12 }}>☁</span>}
        label="云端"
        color="info"
        variant="outlined"
      />
    );
  }
  return (
    <Chip
      size="small"
      icon={<span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16A34A', display: 'inline-block', marginLeft: 2 }} />}
      label="本地"
      color="success"
      variant="outlined"
    />
  );
}
