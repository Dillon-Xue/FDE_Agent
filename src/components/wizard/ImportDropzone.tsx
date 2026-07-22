import React, { useRef, useState } from 'react';
import { Box, Typography, Paper, Button, CircularProgress, List, ListItem, ListItemText } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import type { IndustryId } from '../../types';
import { importFile, type ImportResult } from '../../services/import/Importer';

/** 拖入文件识别导入（docx/PDF/jpg/PNG → 解析回填 + 附件）。interaction-spec §4.10。 */
export function ImportDropzone({
  industryId,
  sensitive,
  onImported,
}: {
  industryId: IndustryId;
  sensitive: boolean;
  onImported: (result: ImportResult) => void;
}) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<ImportResult | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const handle = async (file: File) => {
    setBusy(true);
    try {
      const res = await importFile(file, 'draft', industryId, sensitive);
      setLast(res);
      onImported(res);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <Paper
        variant="outlined"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handle(f);
        }}
        sx={{
          p: 3,
          textAlign: 'center',
          borderStyle: 'dashed',
          borderColor: drag ? '#2563EB' : '#CBD5E1',
          background: drag ? '#EFF6FF' : '#F8FAFC',
          cursor: 'pointer',
        }}
        onClick={() => ref.current?.click()}
      >
        {busy ? (
          <CircularProgress size={28} />
        ) : (
          <>
            <UploadFileIcon sx={{ color: '#2563EB', fontSize: 32 }} />
            <Typography variant="body2" sx={{ mt: 1 }}>
              拖入 Word / PDF / jpg / PNG，自动识别填入
            </Typography>
            <Typography variant="caption" color="text.secondary">
              解析后回填上方输入框，原文件作为附件参考生成其他过程资料
            </Typography>
          </>
        )}
        <input
          ref={ref}
          type="file"
          accept=".docx,.pdf,.png,.jpg,.jpeg"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handle(f);
            e.target.value = '';
          }}
        />
      </Paper>

      {last && (
        <Paper variant="outlined" sx={{ p: 2, mt: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>解析预览（请确认回填）</Typography>
          <List dense>
            {Object.entries(last.fields).map(([k, v]) => (
              <ListItem key={k} disableGutters>
                <ListItemText primary={k} secondary={typeof v === 'object' ? JSON.stringify(v) : String(v || '—')} />
              </ListItem>
            ))}
            <ListItem disableGutters>
              <ListItemText primary="附件" secondary={`${last.attachment.originalName}（${last.attachment.kind}）`} />
            </ListItem>
          </List>
          <Button size="small" variant="outlined" onClick={() => ref.current?.click()}>重新选择</Button>
        </Paper>
      )}
    </Box>
  );
}
