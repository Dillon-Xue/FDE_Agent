// ============================================================================
// 下游文档核对结果弹窗（需求 3）
// 展示 analyzeDownstreamImpact 的分析结果，逐条提供「修改 / 跳过」，
// 并在底部提供「全部修改 / 关闭」。MVP 中「修改」跳转到对应阶段详情页
// （用户可在该页打开文档进一步编辑），「全部修改」批量跳转并提示。
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  List,
  ListItem,
  ListItemText,
  Divider,
  Snackbar,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import { useNavigate } from 'react-router-dom';
import type { DownstreamImpact } from '../../types';
import { routes } from '../../routes';

/** 影响项唯一键（阶段号 + 文档名，避免同名文档跨阶段冲突）。 */
function impactKey(im: DownstreamImpact): string {
  return `${im.targetStageIdx}::${im.affectedDoc}`;
}

/**
 * 下游文档核对结果 Dialog。
 * @param open 是否打开
 * @param projectId 项目 id（用于跳转）
 * @param confirmedOutputName 被确认的输出物名称（展示用）
 * @param impacts 影响项列表
 * @param onClose 关闭回调
 */
export function DownstreamCheckDialog({
  open,
  projectId,
  confirmedOutputName,
  impacts,
  onClose,
}: {
  open: boolean;
  projectId: string;
  confirmedOutputName: string;
  impacts: DownstreamImpact[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState('');

  // 每次重新打开时清空「已跳过」状态
  useEffect(() => {
    if (open) setSkipped(new Set());
  }, [open]);

  const visible = impacts.filter((im) => !skipped.has(impactKey(im)));

  const handleEdit = (targetStageIdx: number): void => {
    // MVP：跳转到对应阶段详情页，用户可在此打开文档进一步编辑
    navigate(routes.stage(projectId, targetStageIdx));
  };

  const handleSkip = (im: DownstreamImpact): void => {
    setSkipped((prev) => new Set(prev).add(impactKey(im)));
  };

  const handleEditAll = (): void => {
    setToast(`已请求更新全部 ${visible.length} 份受影响下游文档`);
    if (visible.length > 0) {
      const first = visible[0];
      navigate(routes.stage(projectId, first.targetStageIdx));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>📋 下游文档核对结果</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          基于「{confirmedOutputName}」的确认，发现以下后续阶段文档可能需要更新：
        </Typography>
        {visible.length === 0 ? (
          <Typography variant="body2">✅ 未发现需要更新的下游文档。</Typography>
        ) : (
          <List disablePadding>
            {visible.map((im, idx) => (
              <React.Fragment key={impactKey(im)}>
                {idx > 0 && <Divider component="li" />}
                <ListItem
                  alignItems="flex-start"
                  secondaryAction={
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<CheckCircleIcon />}
                        onClick={() => handleEdit(im.targetStageIdx)}
                      >
                        修改
                      </Button>
                      <Button size="small" startIcon={<SkipNextIcon />} onClick={() => handleSkip(im)}>
                        跳过
                      </Button>
                    </Box>
                  }
                >
                  <ListItemText
                    primary={
                      <Box sx={{ pr: 12 }}>
                        阶段 {im.targetStageIdx} · {im.targetStageName}　📄 {im.affectedDoc}
                      </Box>
                    }
                    secondary={
                      <Box component="span" sx={{ display: 'block', mt: 0.5 }}>
                        <Typography variant="caption" color="text.secondary">
                          原因：{im.reason}
                        </Typography>
                        <Box component="span" sx={{ display: 'block', mt: 0.5 }}>
                          <Typography variant="caption" color="text.secondary">
                            建议：{im.suggestedChanges.join('、')}
                          </Typography>
                        </Box>
                      </Box>
                    }
                  />
                </ListItem>
              </React.Fragment>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleEditAll} variant="outlined" disabled={visible.length === 0}>
          全部修改
        </Button>
        <Button onClick={onClose}>关闭</Button>
      </DialogActions>
      <Snackbar
        open={toast !== ''}
        autoHideDuration={2500}
        onClose={() => setToast('')}
        message={toast}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Dialog>
  );
}
