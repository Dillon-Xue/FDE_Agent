import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Typography, Alert, Snackbar } from '@mui/material';
import { useProjectStore } from '../store/useProjectStore';
import { StatsCards, computeStats, type DashboardStats } from '../components/workbench/StatsCards';
import { FilterBar, type WorkbenchFilter, type SortKey } from '../components/workbench/FilterBar';
import { BatchBar } from '../components/workbench/BatchBar';
import { ProjectGrid } from '../components/workbench/ProjectGrid';
import type { Project } from '../types';

/** 工作台（百项目虚拟列表 + 统计卡 + 筛选 + 批量操作）。PRD §十二。 */
export function DashboardPage() {
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const softDelete = useProjectStore((s) => s.softDelete);
  const setPaused = useProjectStore((s) => s.setPaused);

  const [filter, setFilter] = useState<WorkbenchFilter>({});
  const [sort, setSort] = useState<SortKey>('recent');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!useProjectStore.getState().loaded) {
      useProjectStore.getState().hydrate();
    }
  }, []);

  const filtered = useMemo(() => {
    let list = [...projects];
    if (filter.industry) list = list.filter((p) => p.industryId === filter.industry);
    if (filter.status) list = list.filter((p) => p.status === filter.status);
    if (filter.stage) list = list.filter((p) => p.currentStage === filter.stage);
    if (filter.search) {
      const q = filter.search.trim().toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || p.client.toLowerCase().includes(q));
    }
    if (sort === 'recent') list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    else if (sort === 'period') list.sort((a, b) => (a.period.end < b.period.end ? 1 : -1));
    else if (sort === 'status') list.sort((a, b) => a.status.localeCompare(b.status));
    return list;
  }, [projects, filter, sort]);

  const stats: DashboardStats = useMemo(() => computeStats(filtered), [filtered]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const batchDelete = () => {
    if (window.confirm(`确认软删除选中的 ${selected.size} 个项目？关联文档/附件将一并处理。`)) {
      selected.forEach((id) => softDelete(id));
      setToast(`已删除 ${selected.size} 个项目`);
      setSelected(new Set());
    }
  };

  const batchPause = () => {
    selected.forEach((id) => setPaused(id, true));
    setToast(`已暂停 ${selected.size} 个项目`);
    setSelected(new Set());
  };

  const batchResume = () => {
    selected.forEach((id) => setPaused(id, false));
    setToast(`已恢复 ${selected.size} 个项目`);
    setSelected(new Set());
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">项目工作台</Typography>
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
          v2.0.0
        </Typography>
      </Box>

      <StatsCards stats={stats} />
      <FilterBar filter={filter} sort={sort} onChange={setFilter} onSortChange={setSort} onNew={() => navigate('/projects/new')} />
      <BatchBar count={selected.size} onDelete={batchDelete} onPause={batchPause} onResume={batchResume} onClear={() => setSelected(new Set())} />

      {projects.length === 0 ? (
        <Alert severity="info">尚无项目。点击右上角「新建项目」开始（建议先体验医疗行业示例）。</Alert>
      ) : (
        <ProjectGrid projects={filtered} selected={selected} onOpen={(id) => navigate(`/projects/${id}`)} onToggleSelect={toggleSelect} />
      )}

      <Snackbar open={!!toast} autoHideDuration={1500} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
