import React from 'react';
import { Box, TextField, MenuItem, Button, InputAdornment, Select, FormControl, InputLabel } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import type { IndustryId, ProjectStatus } from '../../types';
import { INDUSTRY_LABELS } from '../../data/industryPacks';
import { getStageName } from '../../data/sopStages';

export interface WorkbenchFilter {
  industry?: IndustryId;
  status?: ProjectStatus;
  stage?: number;
  search?: string;
}

export type SortKey = 'recent' | 'period' | 'status';

/** 筛选栏（行业 / 状态 / 阶段 / 搜索 / 排序 + 新建）。 */
export function FilterBar({
  filter,
  sort,
  onChange,
  onSortChange,
  onNew,
}: {
  filter: WorkbenchFilter;
  sort: SortKey;
  onChange: (f: WorkbenchFilter) => void;
  onSortChange: (s: SortKey) => void;
  onNew: () => void;
}) {
  return (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 2, mt: 0.5 }}>
      <TextField
        size="small"
        placeholder="搜索项目 / 客户"
        value={filter.search ?? ''}
        onChange={(e) => onChange({ ...filter, search: e.target.value })}
        InputProps={{ startAdornment: (<InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>) }}
        sx={{ flex: 1, minWidth: 260 }}
      />
      <FormControl size="small" sx={{ minWidth: 130 }}>
        <InputLabel>行业</InputLabel>
        <Select label="行业" value={filter.industry ?? ''} onChange={(e) => onChange({ ...filter, industry: (e.target.value || undefined) as IndustryId | undefined })}>
          <MenuItem value="">全部</MenuItem>
          {(Object.keys(INDUSTRY_LABELS) as IndustryId[]).map((id) => (
            <MenuItem key={id} value={id}>{INDUSTRY_LABELS[id]}</MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ minWidth: 130 }}>
        <InputLabel>状态</InputLabel>
        <Select label="状态" value={filter.status ?? ''} onChange={(e) => onChange({ ...filter, status: (e.target.value || undefined) as ProjectStatus | undefined })}>
          <MenuItem value="">全部</MenuItem>
          <MenuItem value="in-progress">进行中</MenuItem>
          <MenuItem value="completed">已完成</MenuItem>
          <MenuItem value="paused">已暂停</MenuItem>
          <MenuItem value="delayed">延期</MenuItem>
          <MenuItem value="soon-delayed">即将延期</MenuItem>
          <MenuItem value="deviated">偏离</MenuItem>
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ minWidth: 200 }}>
        <InputLabel>阶段</InputLabel>
        <Select label="阶段" value={filter.stage ?? ''} onChange={(e) => onChange({ ...filter, stage: e.target.value ? Number(e.target.value) : undefined })}>
          <MenuItem value="">全部</MenuItem>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <MenuItem key={n} value={n}>{getStageName(n) || `第 ${n} 阶段`}</MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ minWidth: 140 }}>
        <InputLabel>排序</InputLabel>
        <Select label="排序" value={sort} onChange={(e) => onSortChange(e.target.value as SortKey)}>
          <MenuItem value="recent">最近更新</MenuItem>
          <MenuItem value="period">起止时间</MenuItem>
          <MenuItem value="status">状态</MenuItem>
        </Select>
      </FormControl>
      <Box sx={{ flex: 1 }} />
      <Button variant="contained" startIcon={<AddIcon />} onClick={onNew}>
        新建项目
      </Button>
    </Box>
  );
}
