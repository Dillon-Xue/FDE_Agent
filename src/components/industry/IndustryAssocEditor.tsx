// ============================================================================
// IndustryAssocEditor —— 行业关联编辑（v1.2.0，模块 E）
// 三个下拉：AI 模型 / SOP / 模板集（内置 + 自定义行业包均可写，决策 #7）。
// 每个下拉含「不关联」选项（= null）。保存即调用 setAssoc 写三外键并双写反向
// industryIds，1:1:1 替换语义（重新选择自动覆盖旧值）。保存后刷新相关仓库并重渲染。
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  SelectChangeEvent,
  Stack,
  Alert,
  Typography,
} from '@mui/material';
import type { IndustryId } from '../../types';
import { getAssoc, setAssoc } from '../../services/industryAssocService';
import { useAiModelStore } from '../../store/useAiModelStore';
import { useSopStore } from '../../store/useSopStore';
import { useTemplateSetStore } from '../../store/useTemplateSetStore';
import { useIndustryStore } from '../../store/useIndustryStore';
import { INDUSTRY_LABELS } from '../../data/industryPacks';

const NO_ASSOC = '';

/** 行业关联编辑对话框。 */
export function IndustryAssocEditor({
  industryId,
  open,
  onClose,
}: {
  industryId: IndustryId;
  open: boolean;
  onClose: () => void;
}) {
  const aiModels = useAiModelStore((s) => s.aiModels);
  const sops = useSopStore((s) => s.sops);
  const templateSets = useTemplateSetStore((s) => s.templateSets);

  const refreshAiModels = useAiModelStore((s) => s.refresh);
  const refreshSops = useSopStore((s) => s.refresh);
  const refreshTemplateSets = useTemplateSetStore((s) => s.refresh);
  const bumpIndustry = useIndustryStore((s) => s.bump);

  const [modelId, setModelId] = useState<string>(NO_ASSOC);
  const [sopId, setSopId] = useState<string>(NO_ASSOC);
  const [templateSetId, setTemplateSetId] = useState<string>(NO_ASSOC);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // 打开时：确保各实体已加载，并以当前关联初始化下拉。
  useEffect(() => {
    if (!open) return;
    setError('');
    void refreshAiModels();
    void refreshSops();
    void refreshTemplateSets();
    const a = getAssoc(industryId);
    setModelId(a.modelId ?? NO_ASSOC);
    setSopId(a.sopId ?? NO_ASSOC);
    setTemplateSetId(a.templateSetId ?? NO_ASSOC);
  }, [open, industryId, refreshAiModels, refreshSops, refreshTemplateSets]);

  const handleChange =
    (setter: (v: string) => void) =>
    (e: SelectChangeEvent<string>): void => {
      setter(e.target.value);
    };

  const handleSave = async () => {
    setBusy(true);
    setError('');
    try {
      const before = getAssoc(industryId);
      const nextSopId = sopId || null;
      // UI 层约束：行业已关联 SOP A 时，必须先到「不关联」取消后，再关联 SOP B。
      if (before.sopId && nextSopId && before.sopId !== nextSopId) {
        setError('该行业已关联其他 SOP，请先选择「不关联」取消当前 SOP，再保存新 SOP。');
        setBusy(false);
        return;
      }
      // 全部字段显式给出：有值=关联，空串=取消关联（null）。
      await setAssoc(industryId, {
        modelId: modelId || null,
        sopId: nextSopId,
        templateSetId: templateSetId || null,
      });
      // 刷新受影响的仓库：反向 industryIds 变更需同步到各实体列表。
      await Promise.all([refreshAiModels(), refreshSops(), refreshTemplateSets()]);
      bumpIndustry();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const label = INDUSTRY_LABELS[industryId] ?? industryId;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        管理「{label}」的行业关联
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          行业 → 模型 / SOP / 模板集 均为 1:1；SOP 需先取消关联才能更换。
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ mt: 0.5 }}>
          <Alert severity="info" sx={{ mb: 0.5 }}>
            关联即生效，并双向同步目标实体的「行业标签」。三大关联相互独立，可任意组合。
            注意：行业已关联 SOP 时，需先取消原 SOP 才能关联新 SOP。
          </Alert>

          {error && <Alert severity="error">{error}</Alert>}

          <FormControl fullWidth size="small">
            <InputLabel id="assoc-model-label">AI 模型</InputLabel>
            <Select
              labelId="assoc-model-label"
              label="AI 模型"
              value={modelId}
              onChange={handleChange(setModelId)}
            >
              <MenuItem value={NO_ASSOC}>
                <em>不关联</em>
              </MenuItem>
              {aiModels.map((m) => (
                <MenuItem key={m.id} value={m.id}>
                  {m.name}（{m.type === 'local' ? '本地' : '云端'}）
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl fullWidth size="small">
            <InputLabel id="assoc-sop-label">SOP</InputLabel>
            <Select
              labelId="assoc-sop-label"
              label="SOP"
              value={sopId}
              onChange={handleChange(setSopId)}
            >
              <MenuItem value={NO_ASSOC}>
                <em>不关联</em>
              </MenuItem>
              {sops.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.title}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl fullWidth size="small">
            <InputLabel id="assoc-templateset-label">模板集</InputLabel>
            <Select
              labelId="assoc-templateset-label"
              label="模板集"
              value={templateSetId}
              onChange={handleChange(setTemplateSetId)}
            >
              <MenuItem value={NO_ASSOC}>
                <em>不关联</em>
              </MenuItem>
              {templateSets.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          取消
        </Button>
        <Button onClick={handleSave} variant="contained" disabled={busy}>
          {busy ? '保存中…' : '保存'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
