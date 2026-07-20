import type { RiskItem } from '../types';

/**
 * 7 阶段通用 SOP 内容（PRD §6.2 / §2.4）。
 * 这是计划卡的「骨架」：每个阶段固定包含 goal / 任务 / 注意事项 / AI切入 / AI受限 /
 * 风险 / 架构提示 / 汇报要点 / 输入物 / 输出物。行业包会在生成时叠加增强。
 * 字段含义见 PRD §6.1。
 */
export interface SopStage {
  stage: number;
  name: string;
  /** 周期占比（小数），用于推算时间窗。 */
  ratio: number;
  /** 阶段时间窗权重（小数，7 阶段合计 1），用于按项目起止时间合理分配时间段。 */
  durationWeight: number;
  goal: string;
  tasks: string[];
  notes: string[];
  aiEntryPoints: string[];
  aiLimitations: string[];
  risks: RiskItem[];
  archHints: string[];
  reportPoints: string[];
  inputs: string[];
  outputs: string[];
  /** 阶段关键人物 / 角色（阶段卡头部「关键人物」统计来源）。 */
  keyRoles: string[];
}

export const SOP_STAGES: SopStage[] = [
  {
    stage: 1,
    name: '项目启动与进场准备',
    ratio: 0.05,
    durationWeight: 0.1,
    goal: '明确项目边界，完成进场准备与启动',
    tasks: [
      '确认项目干系人清单（系统自动生成模板表格，用户填写）',
      '确认客户 IT 基础条件',
      '召开双方管理层启动会',
      '明确验收标准与范围',
      '建立项目空间与文档基线',
      '初版风险登记册',
    ],
    notes: [
      '干系人清单在《项目启动计划书》模板表格中填写，系统不再预设决策人/使用者/反对者字段',
      '确认客户 IT 基础条件',
      '启动会需双方管理层参与',
      '明确验收标准',
      '先搭项目空间与文档基线',
      '确定本地 / 云端数据边界',
    ],
    aiEntryPoints: [
      '用 AI 生成「干系人访谈提纲」',
      '用 AI 生成「启动会 PPT 大纲」',
      '用 AI 生成「风险登记册初稿」',
    ],
    aiLimitations: ['客户政治敏感关系 AI 无法判断'],
    risks: [
      { text: 'IT 条件不达标导致卡壳', level: '中' },
    ],
    archHints: ['先搭项目空间与文档基线', '确定本地 / 云端数据边界'],
    reportPoints: ['启动会汇报目标 / 范围 / 里程碑 / 验收标准'],
    inputs: ['合同 / 预算'],
    outputs: ['项目启动计划书', '干系人清单', '进场 Checklist', '风险登记册(初始)'],
    keyRoles: ['项目经理', '业务发起人', '客户管理层'],
  },
  {
    stage: 2,
    name: '业务调研与需求诊断',
    ratio: 0.15,
    durationWeight: 0.2,
    goal: '深入理解业务，识别可落地的 AI 场景',
    tasks: [
      '多角色访谈（管理层 / 一线使用方 / 受影响方）',
      '一线跟岗观察',
      '构建 AI 场景评估矩阵',
      '撰写 PRD 初稿',
      '需求书面签字确认',
      '产出项目范围确认书',
    ],
    notes: [
      '深入一线避免听管理层导致失真',
      '区分「想要的」vs「真正需要的」',
      '不是所有环节都适合 AI（规则引擎 ROI 更高）',
      '需求书面签字防范围蔓延',
    ],
    aiEntryPoints: [
      'AI 生成「多角色访谈问卷」',
      'AI 生成「价值-难度矩阵草稿」',
      'AI 生成「PRD 初稿」',
    ],
    aiLimitations: ['一线真实痛点需人驻场观察', '合规可行性需 Echo 判断'],
    risks: [
      { text: '需求范围蔓延', level: '高' },
      { text: '调研只听管理层失真', level: '高' },
    ],
    archHints: ['建立 AI 场景评估矩阵（数据 / 技术 / 价值 / 合规 四维）'],
    reportPoints: ['调研发现 + AI 场景优先级 + 范围确认书'],
    inputs: ['项目启动计划书', '干系人清单'],
    outputs: ['业务调研报告', 'AI 场景评估矩阵', 'PRD', '项目范围确认书'],
    keyRoles: ['业务分析师', '一线业务方', '受影响方'],
  },
  {
    stage: 3,
    name: '方案设计与技术评审',
    ratio: 0.15,
    durationWeight: 0.15,
    goal: '输出完整方案，完成双重评审',
    tasks: [
      '业务流程设计',
      '系统架构',
      '接口方案',
      '部署方案',
      '安全合规',
      '内部评审',
      '客户确认',
    ],
    notes: [
      '贴合客户现有 IT 架构',
      '优先产品已有能力、定制最小化',
      '预留扩展接口',
      '客户 IT 参与评审',
    ],
    aiEntryPoints: [
      'AI 辅助生成「概要设计模板」',
      'AI 生成「接口契约草稿」',
      'AI 生成「部署方案选项对比」',
    ],
    aiLimitations: ['架构取舍需资深判断', '医疗等保方案需合规背书'],
    risks: [
      { text: '与客户架构不匹配', level: '中' },
      { text: '定制过度难维护', level: '中' },
    ],
    archHints: ['把现场验证能力沉淀为产品通用能力反哺迭代', '预留扩展接口'],
    reportPoints: ['方案评审会：能力映射、投入、里程碑'],
    inputs: ['PRD', '项目范围确认书'],
    outputs: ['概要设计', '接口设计', '部署方案', '技术评审纪要'],
    keyRoles: ['系统架构师', '客户IT', '技术负责人'],
  },
  {
    stage: 4,
    name: '环境搭建与系统部署',
    ratio: 0.2,
    durationWeight: 0.1,
    goal: '完成生产环境部署与冒烟验证',
    tasks: [
      '目标环境准备',
      '部署执行（报备后）',
      '冒烟测试',
      '监控告警配置',
      '回滚演练',
      '部署验收',
    ],
    notes: [
      '严格遵循客户 IT 规范、操作报备',
      '部署前制定回滚方案',
      '低峰期部署',
      '账号密码加密不明文',
      '全程记录',
    ],
    aiEntryPoints: [
      'AI 生成「部署 Checklist」',
      'AI 生成「监控告警规则草稿」',
      'AI 生成「回滚脚本框架」',
    ],
    aiLimitations: ['生产操作须人在场'],
    risks: [
      { text: '部署失败无回滚', level: '高' },
      { text: '密码明文泄露', level: '高' },
    ],
    archHints: ['网络策略、监控告警、安全基线先行'],
    reportPoints: ['部署验收报告 + 监控配置说明'],
    inputs: ['部署方案', '概要设计'],
    outputs: ['部署与运维手册', '环境配置清单', '部署验收报告', '监控配置'],
    keyRoles: ['运维工程师', '客户IT安全', '部署负责人'],
  },
  {
    stage: 5,
    name: '集成开发与联调测试',
    ratio: 0.2,
    durationWeight: 0.2,
    goal: '完成定制开发与全面测试',
    tasks: [
      '定制开发',
      '数据对接与脱敏',
      '接口联调',
      '测试用例执行',
      'BUG 跟踪与回归',
      '现场真实场景验证',
    ],
    notes: [
      '数据对接必须脱敏、严禁原始敏感数据离开安全域',
      '接口幂等 / 重试 / 熔断',
      '测试数据用脱敏真实数据',
      '重大 BUG 必回归',
      '现场验证真实场景',
    ],
    aiEntryPoints: [
      'AI 生成「测试用例集草稿」',
      'AI 生成「数据 ETL 脱敏脚本模板」',
      'AI 生成「BUG 分类」',
    ],
    aiLimitations: ['敏感数据不可出安全域做云端训练'],
    risks: [
      { text: '敏感数据泄露', level: '高' },
      { text: '接口不稳定', level: '中' },
    ],
    archHints: ['数据脱敏网关、接口幂等、测试数据隔离'],
    reportPoints: ['测试报告 + 版本规格'],
    inputs: ['概要设计', '接口设计'],
    outputs: ['版本规格', '测试用例集', 'BUG 跟踪', '测试报告'],
    keyRoles: ['开发工程师', '测试工程师', '数据工程师'],
  },
  {
    stage: 6,
    name: '验收交付与知识转移',
    ratio: 0.15,
    durationWeight: 0.15,
    goal: '完成验收、培训与上线',
    tasks: [
      '验收测试',
      '分角色培训（管理员 / 用户 / IT）',
      '培养内部冠军',
      '上线过渡期现场值守',
      '项目验收签字',
    ],
    notes: [
      '验收标准初期明确',
      '培训分角色各有侧重',
      '培养客户内部冠军',
      '上线过渡期 1-2 周现场值守',
      '争议书面记录',
    ],
    aiEntryPoints: [
      'AI 生成「验收测试用例」',
      'AI 生成「分角色培训材料大纲」',
      'AI 生成「FAQ 知识库」',
    ],
    aiLimitations: ['验收签字须人'],
    risks: [
      { text: '验收标准争议', level: '中' },
      { text: '培训不到位 adoption 低', level: '中' },
    ],
    archHints: ['培训 + 内部冠军机制保障可持续'],
    reportPoints: ['验收测试报告 + 培训完成 + 项目验收报告'],
    inputs: ['测试报告', '培训材料'],
    outputs: ['验收测试用例', '验收测试报告', '培训材料', '项目验收报告'],
    keyRoles: ['培训师', '系统管理员', '内部冠军'],
  },
  {
    stage: 7,
    name: '运维支持与复盘优化',
    ratio: 0.1,
    durationWeight: 0.1,
    goal: '保障运行，复盘并沉淀反哺',
    tasks: [
      '建立 SLA 分级响应',
      '运维值守',
      '定期价值汇报',
      '跨部门复盘',
      '知识沉淀',
      '反哺产品迭代',
    ],
    notes: [
      '清晰 SLA 分级响应',
      '定期汇报运行数据与价值',
      '复盘跨部门',
      '反哺产品避免每项目从零定制',
      '交接有过渡期',
    ],
    aiEntryPoints: [
      'AI 生成「运维周 / 月报」',
      'AI 生成「ROI 评估报告」',
      'AI 生成「复盘报告模板」',
      'AI 生成「产品化建议」',
    ],
    aiLimitations: ['SLA 事故响应须人', '模型漂移判断需人机结合'],
    risks: [
      { text: 'SLA 违约', level: '高' },
      { text: '价值未量化难续约', level: '中' },
    ],
    archHints: ['监控分析 + 反哺产品闭环'],
    reportPoints: ['价值评估报告 + 复盘结论'],
    inputs: ['项目验收报告'],
    outputs: ['运维周 / 月报', '效果评估报告', '复盘报告', '产品化建议'],
    keyRoles: ['运维值守', 'SLA响应', '产品复盘'],
  },
];

/** 按阶段号取阶段名称（用于筛选下拉、项目卡片等用户可见文案）。无匹配返回空串。 */
export function getStageName(stage: number): string {
  return SOP_STAGES.find((s) => s.stage === stage)?.name ?? '';
}

