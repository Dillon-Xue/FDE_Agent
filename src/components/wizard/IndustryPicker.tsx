import React, { useState } from 'react';
import { Grid, Card, Box, Typography, Chip, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import InputAdornment from '@mui/material/InputAdornment';
import type { IndustryId } from '../../types';
import { listIndustryPacks } from '../../data/industryPacks';

/** 选行业包（13 深包，可搜索）。interaction-spec §4.2。 */
export function IndustryPicker({
  selected,
  onSelect,
}: {
  selected: IndustryId;
  onSelect: (id: IndustryId) => void;
}) {
  const [q, setQ] = useState('');
  const packs = listIndustryPacks().filter(
    (p) => !q || p.name.includes(q) || p.knowledge.policies.some((x) => x.includes(q)),
  );

  return (
    <Box>
      <TextField
        size="small"
        fullWidth
        placeholder="搜索行业 / 合规 / 痛点…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        InputProps={{ startAdornment: (<InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>) }}
        sx={{ mb: 2 }}
      />
      <Grid container spacing={2}>
        {packs.map((pk) => (
          <Grid item xs={6} md={3} key={pk.industryId}>
            <Card
              onClick={() => onSelect(pk.industryId)}
              sx={{
                p: 2,
                cursor: 'pointer',
                height: '100%',
                border: selected === pk.industryId ? '2px solid #2563EB' : '1px solid #E2E8F0',
                background: selected === pk.industryId ? '#EFF6FF' : '#fff',
              }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography fontWeight={700}>{pk.name}</Typography>
                <Box sx={{ display: 'flex', gap: 0.5 }}>
                  {pk.custom && <Chip size="small" label="自定义" color="secondary" variant="outlined" />}
                  <Chip size="small" label={pk.depth === 'deep' ? '深' : '基础'} color={pk.depth === 'deep' ? 'error' : 'default'} variant="outlined" />
                </Box>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {pk.knowledge.policies.slice(0, 2).join('、') || '通用'}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                痛点 {pk.painPoints.length} · 风险 {pk.risks.length} · AI {pk.aiEntryPoints.length}
              </Typography>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
