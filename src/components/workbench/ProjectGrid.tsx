import React from 'react';
import { Box } from '@mui/material';
import { FixedSizeList as List, type ListChildComponentProps } from 'react-window';
import type { Project } from '../../types';
import { ProjectCard } from './ProjectCard';

/**
 * 百项目虚拟列表（react-window，PRD §十二 / Q-C 采用虚拟列表）。
 * 单列表行渲染项目卡片，保证 100+ 项目流畅滚动。
 */
export function ProjectGrid({
  projects,
  selected,
  onOpen,
  onToggleSelect,
}: {
  projects: Project[];
  selected: Set<string>;
  onOpen: (id: string) => void;
  onToggleSelect: (id: string) => void;
}) {
  if (projects.length === 0) {
    return (
      <Box sx={{ p: 6, textAlign: 'center', color: '#64748B' }}>
        暂无项目，点击右上角「新建项目」开始。
      </Box>
    );
  }

  const Row = ({ index, style }: ListChildComponentProps) => {
    const p = projects[index];
    return (
      <div style={style}>
        <Box sx={{ pb: 2, pr: 1 }}>
          <ProjectCard
            project={p}
            selected={selected.has(p.projectId)}
            onOpen={() => onOpen(p.projectId)}
            onToggleSelect={() => onToggleSelect(p.projectId)}
          />
        </Box>
      </div>
    );
  };

  return (
    <Box sx={{ pb: 4 }}>
      <List
        height={600}
        width="100%"
        itemCount={projects.length}
        itemSize={196}
        overscanCount={4}
      >
        {Row}
      </List>
    </Box>
  );
}
