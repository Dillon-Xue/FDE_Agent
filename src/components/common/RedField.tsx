import React from 'react';
import { Box, Typography } from '@mui/material';

/**
 * 红字占位（文档编辑器未填字段）。
 * 文字 #DC2626 + 浅红底 #FEE2E2（interaction-spec §6.2）。
 */
export function RedField({ text = '需填写' }: { text?: string }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block',
        px: 0.75,
        py: 0.25,
        borderRadius: 1,
        color: '#DC2626',
        backgroundColor: '#FEE2E2',
        fontStyle: 'italic',
        fontSize: 13,
      }}
    >
      {text}
    </Box>
  );
}

/** 文档完成度进度文本。 */
export function CompletionLabel({ completion }: { completion: number }) {
  return (
    <Typography variant="caption" color="text.secondary">
      完成度 {Math.round(completion * 100)}%
    </Typography>
  );
}
