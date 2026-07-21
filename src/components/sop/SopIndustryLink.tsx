// ============================================================================
// SopIndustryLink —— SOP 侧行业关联（v1.1.0，SOP 模块）
// 在 SOP 详情页勾选关联行业；调用 useSopStore.linkIndustry/unlinkIndustry，
// 双向同步 IndustryPack.sopIds（自定义包）与 sopLinks 边表 + SopDoc.industryIds。
// ============================================================================

import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItemButton,
  ListItemText,
  Checkbox,
  Alert,
} from '@mui/material';
import { listIndustryPacks } from '../../data/industryPacks';
import { useSopStore } from '../../store/useSopStore';

/** SOP ↔ 行业 关联对话框（SOP 侧）。 */
export function SopIndustryLink({
  sopId,
  open,
  onClose,
}: {
  sopId: string;
  open: boolean;
  onClose: () => void;
}) {
  const sop = useSopStore((s) => s.sops.find((x) => x.id === sopId));
  const linkIndustry = useSopStore((s) => s.linkIndustry);
  const unlinkIndustry = useSopStore((s) => s.unlinkIndustry);

  const industries = listIndustryPacks();
  const linked = new Set(sop?.industryIds ?? []);

  const toggle = (industryId: string, checked: boolean) => {
    if (checked) linkIndustry(sopId, industryId);
    else unlinkIndustry(sopId, industryId);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>关联行业（双向同步）</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 1 }}>
          勾选即建立 SOP ↔ 行业 双向关联（1:N：一份 SOP 可被多个行业共用）。行业侧 sopId 为 1:1，勾选将把该行业的 SOP 关联指向本文档（替换原关联）；内置 13 包与自定义包均可写。
        </Alert>
        <List dense>
          {industries.map((p) => (
            <ListItemButton key={p.industryId} onClick={() => toggle(p.industryId, !linked.has(p.industryId))}>
              <Checkbox edge="start" checked={linked.has(p.industryId)} tabIndex={-1} disableRipple />
              <ListItemText primary={p.name} secondary={p.custom ? '自定义行业包' : '内置行业包'} />
            </ListItemButton>
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={onClose}>完成</Button>
      </DialogActions>
    </Dialog>
  );
}
