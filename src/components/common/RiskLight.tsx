import React from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import { RISK_COLORS } from '../../theme';
import type { RiskLight as RiskLightLevel } from '../../types';

/** 风险灯（绿/黄/红 圆点 + Tooltip）。 */
export function RiskLight({ level, size = 12 }: { level: RiskLightLevel; size?: number }) {
  const color = RISK_COLORS[level];
  const label = level === 'green' ? '健康' : level === 'yellow' ? '关注' : '高风险';
  return (
    <Tooltip title={`风险灯：${label}`}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <span
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            background: color,
            boxShadow: `0 0 0 3px ${color}22`,
            display: 'inline-block',
          }}
        />
        <span style={{ fontSize: 12, color: '#64748B' }}>{label}</span>
      </span>
    </Tooltip>
  );
}
