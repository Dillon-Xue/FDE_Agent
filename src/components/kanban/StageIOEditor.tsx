import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  IconButton,
  Button,
  TextField,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import DownloadIcon from '@mui/icons-material/Download';
import { saveAs } from 'file-saver';
import { Link } from 'react-router-dom';
import type { IOItem } from '../../types';
import { routes } from '../../routes';
import { downloadTemplate } from '../../services/doc/TemplateLoader';

/**
 * 阶段产入/产出可编辑列表（P0-4 增强）。
 * - 名称可点击：已编辑过(docId)→跳转到 DocEditorPage；仅关联模板(templateId)→触发 onOpenNew 创建并打开。
 * - 每个条目（有 templateId 时）secondaryAction 含「下载模板」「上传回传」图标。
 * - 保留原有：增删、勾选已填、导出/导入模板 JSON。
 * 旧项目 IOItem（无 templateId/docId）保持纯文本，不崩溃。
 */
export function StageIOEditor({
  title,
  items,
  onChange,
  projectId,
  onOpenNew,
  onUploadFile,
  onConfirm,
}: {
  title: string;
  items: IOItem[];
  onChange: (items: IOItem[]) => void;
  projectId: string;
  onOpenNew?: (templateId: string, ioItemId: string) => void;
  onUploadFile?: (ioItemId: string, file: File) => void;
  /** 仅输出物提供：确认输出并触发下游文档核对。 */
  onConfirm?: (item: IOItem) => void;
}) {
  const [draft, setDraft] = useState<IOItem[]>(items);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const jsonRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<string | null>(null);

  // 父级（如 onOpenNew / onUploadFile 回写 docId）更新 items 时同步本地草稿，
  // 使「已编辑」的输出物名称立即变为可跳转链接；其余编辑均经 commit 回流，幂等无副作用。
  useEffect(() => {
    setDraft(items);
  }, [items]);

  const commit = (next: IOItem[]) => {
    setDraft(next);
    onChange(next);
  };

  const toggle = (id: string) =>
    commit(draft.map((o) => (o.id === id ? { ...o, filled: !o.filled } : o)));

  const remove = (id: string) => commit(draft.filter((o) => o.id !== id));

  const add = () => {
    if (!newName.trim()) return;
    const item: IOItem = { id: `io-${Date.now().toString(36)}`, name: newName.trim(), filled: false };
    commit([...draft, item]);
    setNewName('');
    setAdding(false);
  };

  const exportTemplate = () => {
    const payload = { title, items: draft };
    saveAs(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${title}.json`);
  };

  const importTemplate = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { items?: IOItem[] };
        if (Array.isArray(parsed.items)) {
          commit(parsed.items.map((o) => ({ ...o, id: o.id || `io-${Date.now().toString(36)}` })));
        }
      } catch {
        /* 忽略损坏文件 */
      }
    };
    reader.readAsText(file);
  };

  const onUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f && uploadTarget && onUploadFile) onUploadFile(uploadTarget, f);
    setUploadTarget(null);
    e.target.value = '';
  };

  const renderName = (o: IOItem) => {
    const textProps = {
      variant: 'body2' as const,
      style: { textDecoration: o.filled ? 'line-through' : 'none' },
    };
    if (o.docId) {
      return (
        <Link to={routes.doc(projectId, o.docId)} style={{ textDecoration: 'none', color: '#2563EB' }}>
          <ListItemText primary={o.name} primaryTypographyProps={textProps} />
        </Link>
      );
    }
    if (o.templateId && onOpenNew) {
      return (
        <Button
          size="small"
          onClick={(e) => { e.stopPropagation(); if (o.templateId) onOpenNew(o.templateId, o.id); }}
          sx={{ textTransform: 'none', justifyContent: 'flex-start', minWidth: 0, p: 0, color: '#2563EB' }}
        >
          <ListItemText primary={o.name} primaryTypographyProps={textProps} />
        </Button>
      );
    }
    return <ListItemText primary={o.name} primaryTypographyProps={textProps} />;
  };

  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{title}</Typography>
        <Box>
          <IconButton size="small" onClick={exportTemplate} title="导出模板 JSON">
            <DownloadIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" onClick={() => jsonRef.current?.click()} title="导入模板回填">
            <UploadFileIcon fontSize="small" />
          </IconButton>
          <input
            ref={jsonRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importTemplate(f);
              e.target.value = '';
            }}
          />
        </Box>
      </Box>
      {draft.length === 0 && !adding && (
        <Typography variant="caption" color="text.secondary">无</Typography>
      )}
      <List dense disablePadding>
        {draft.map((o) => (
          <ListItem
            key={o.id}
            disableGutters
            secondaryAction={
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                {onConfirm && (
                  <IconButton
                    size="small"
                    onClick={(e) => { e.stopPropagation(); onConfirm(o); }}
                    title="确认输出并核对下游文档"
                  >
                    <TaskAltIcon fontSize="small" sx={{ color: '#2563EB' }} />
                  </IconButton>
                )}
                {o.templateId && (
                  <IconButton
                    size="small"
                    onClick={(e) => { e.stopPropagation(); if (o.templateId) downloadTemplate(o.templateId); }}
                    title="下载模板"
                  >
                    <DownloadIcon fontSize="small" sx={{ color: '#0EA5E9' }} />
                  </IconButton>
                )}
                {o.templateId && (
                  <IconButton
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation();
                      setUploadTarget(o.id);
                      uploadRef.current?.click();
                    }}
                    title="上传文件回传"
                  >
                    <UploadFileIcon fontSize="small" sx={{ color: '#8B5CF6' }} />
                  </IconButton>
                )}
                <IconButton size="small" onClick={(e) => { e.stopPropagation(); toggle(o.id); }} title="切换已填">
                  {o.filled ? <CheckCircleIcon fontSize="small" sx={{ color: '#16A34A' }} /> : <UploadFileIcon fontSize="small" sx={{ color: '#94A3B8' }} />}
                </IconButton>
                <IconButton size="small" onClick={(e) => { e.stopPropagation(); remove(o.id); }} title="删除">
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            }
          >
            <ListItemIcon sx={{ minWidth: 28 }}>
              {o.filled ? (
                <CheckCircleIcon fontSize="small" sx={{ color: '#16A34A' }} />
              ) : (
                <UploadFileIcon fontSize="small" sx={{ color: '#94A3B8' }} />
              )}
            </ListItemIcon>
            {renderName(o)}
          </ListItem>
        ))}
      </List>
      <input
        ref={uploadRef}
        type="file"
        accept=".docx,.xlsx,.pdf"
        style={{ display: 'none' }}
        onChange={onUploadChange}
      />
      {adding ? (
        <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
          <TextField size="small" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="名称" />
          <Button size="small" variant="contained" onClick={add}>添加</Button>
          <Button size="small" onClick={() => setAdding(false)}>取消</Button>
        </Box>
      ) : (
        <Button size="small" startIcon={<AddIcon />} onClick={() => setAdding(true)} sx={{ mt: 0.5 }}>
          新增
        </Button>
      )}
    </Box>
  );
}
