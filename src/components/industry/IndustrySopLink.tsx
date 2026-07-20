// ============================================================================
// IndustrySopLink —— 行业侧 SOP 关联（v1.1.0，行业包模块）
// 在自定义行业包编辑中勾选关联 SOP；调用 useSopStore.setIndustrySopLinks，
// 双向同步 IndustryPack.sopIds 与 sopLinks 边表 + SopDoc.industryIds。
// 仅用于自定义行业包（内置 13 包只读）。
// ============================================================================

import React, { useEffect, useState } from 'react';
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
  Typography,
} from '@mui/material';
import { useSopStore } from '../../store/useSopStore';
import { getIndustrySopIds } from '../../data/industryPacks';

/** 行业 ↔ SOP 关联对话框（行业侧，仅自定义包）。 */
export function IndustrySopLink({
  industryId,
  open,
  onClose,
}: {
  industryId: string;
  open: boolean;
  onClose: () => void;
}) {
  const sops = useSopStore((s) => s.sops);
  const setIndustrySopLinks = useSopStore((s) => s.setIndustrySopLinks);
  const [sel, setSel] = useState<string[]>([]);

  useEffect(() => {
    if (open) setSel(getIndustrySopIds(industryId));
  }, [industryId, open]);

  const toggle = (sopId: string) => {
    setSel((prev) => (prev.includes(sopId) ? prev.filter((x) => x !== sopId) : [...prev, sopId]));
  };

  const handleSave = async () => {
    await setIndustrySopLinks(industryId, sel);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>关联 SOP（双向同步）</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 1 }}>
          勾选的 SOP 会同步关联本行业（写入 IndustryPack.sopIds 与 SopDoc.industryIds）。仅自定义行业包可写。
        </Alert>
        {sops.length === 0 ? (
          <Typography variant="body2" color="text.secondary">暂无 SOP，请先在「SOP」页新建。</Typography>
        ) : (
          <List dense>
            {sops.map((s) => (
              <ListItemButton key={s.id} onClick={() => toggle(s.id)}>
                <Checkbox edge="start" checked={sel.includes(s.id)} tabIndex={-1} disableRipple />
                <ListItemText primary={s.title} secondary={s.tags.join('、')} />
              </ListItemButton>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>取消</Button>
        <Button variant="contained" onClick={handleSave} disabled={sops.length === 0}>保存</Button>
      </DialogActions>
    </Dialog>
  );
}
