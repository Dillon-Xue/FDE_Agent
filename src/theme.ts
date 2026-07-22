import { createTheme } from '@mui/material/styles';

/**
 * MUI 主题 —— 严格采用 interaction-spec §6.2 设计令牌。
 */
export const theme = createTheme({
  palette: {
    primary: { main: '#2563EB' },
    success: { main: '#16A34A' },
    warning: { main: '#F59E0B' },
    error: { main: '#DC2626' },
    info: { main: '#0EA5E9' },
    background: {
      default: '#F8FAFC',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#0F172A',
      secondary: '#64748B',
    },
  },
  typography: {
    fontFamily: [
      'Inter',
      'system-ui',
      '-apple-system',
      '"Segoe UI"',
      'Roboto',
      '"PingFang SC"',
      '"Microsoft YaHei"',
      '"Helvetica Neue"',
      'Arial',
      'sans-serif',
    ].join(','),
    h6: { fontWeight: 700 },
    subtitle1: { fontWeight: 600 },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiCard: {
      styleOverrides: {
        root: { borderRadius: 12 },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } },
    },
  },
});

/** 风险灯颜色映射（绿/黄/红）。 */
export const RISK_COLORS: Record<'green' | 'yellow' | 'red', string> = {
  green: '#16A34A',
  yellow: '#F59E0B',
  red: '#DC2626',
};

/** 风险等级配色。 */
export const RISK_LEVEL_COLOR: Record<'高' | '中' | '低', string> = {
  高: '#DC2626',
  中: '#F59E0B',
  低: '#16A34A',
};

/**
 * 文档红字颜色（未填字段，interaction-spec §6.2）。
 * 与 DocEditor / DocxRenderer 内联值保持一致，统一在此导出便于复用。
 */
export const DOC_RED = '#DC2626';
/** 文档红字底色。 */
export const DOC_RED_BG = '#FEE2E2';
