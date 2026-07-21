import React from 'react';
import { Button, Box } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import DescriptionIcon from '@mui/icons-material/Description';
import type { GeneratedDoc } from '../../types';

/** 文档操作条：导出模板 JSON / 导出 docx / 按项目导出。 */
export function TemplateIO({
  doc,
  projectName,
  onExportDoc,
  onExportProject,
}: {
  doc: GeneratedDoc;
  projectName: string;
  onExportDoc: () => void;
  onExportProject: () => void;
}) {
  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
      <Button size="small" variant="outlined" startIcon={<DescriptionIcon />} onClick={onExportDoc}>
        导出 docx
      </Button>
      <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => import('../../services/export/Exporter').then((m) => m.exportTemplateJson(doc, projectName))}>
        导出模板JSON
      </Button>
      <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={onExportProject}>
        按项目导出
      </Button>
    </Box>
  );
}
