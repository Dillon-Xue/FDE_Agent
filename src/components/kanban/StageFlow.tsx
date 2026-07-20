import React from 'react';
import { Box } from '@mui/material';
import { Stepper, Step, StepLabel } from '@mui/material';
import { SOP_STAGES } from '../../data/sopStages';

/** 7 步阶段流（PRD §六 / interaction-spec §6.3）。 */
export function StageFlow({ current }: { current: number }) {
  return (
    <Box sx={{ overflowX: 'auto', py: 1 }}>
      <Stepper activeStep={current - 1} alternativeLabel sx={{ minWidth: 640 }}>
        {SOP_STAGES.map((s) => (
          <Step key={s.stage} completed={s.stage < current}>
            <StepLabel>
              <Box component="span" sx={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                {s.stage}. {s.name}
              </Box>
            </StepLabel>
          </Step>
        ))}
      </Stepper>
    </Box>
  );
}
