# FDE Agent

本地优先的 SOP 交付教练桌面应用（Web 原型）。当前发布版本：v1.0.0。

FDE Agent 把团队沉淀的 SOP 模板与行业经验，结合具体项目资料，生成可执行的阶段计划与各阶段文档，并在阶段推进时做跨阶段联动核对，帮助交付团队少走弯路、对齐标准动作。

## 核心特性

- 7 阶段 SOP 工作流：启动 → 业务调研 → 方案设计 → 环境部署 → 集成测试 → 验收交付 → 运维复盘
- 17 个真实本地 SOP 模板 1:1 还原（Word / Excel / PPT），严格以用户本地模板为准，不允许私自增删改写
- 行业包：内置全局行业，并支持新增自定义行业包、仅编辑资料
- 看板式阶段卡片、文档编辑器（共享模板按锚点裁剪到对应子章节）
- 阶段输出确认后的跨阶段下游文档联动核对
- 本地优先：项目数据存 IndexedDB，离线可用

## 技术栈

Vite + React 18 + TypeScript + MUI v5 + Tailwind CSS v3 + zustand + Dexie / IndexedDB + react-window

## 快速开始

环境要求 Node 22.x。



## 在 WSL（FDE 发行版）中开发

代码权威位置位于 WSL 的 /home/dillon/fde-build/prototype。

WSL 默认 PATH 中不含 Linux 版 node，执行 npm / node 前需先注入：



Git 提交与推送也必须在 WSL 内执行（Windows 侧 git-bash 的 SSH 连 GitHub 会报主机密钥错误）。

## 项目结构

完整架构与目录说明见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 版本说明

- 当前发布 tag：v1.0.0
- 注意：package.json 中的版本号为 2.0.0，与首个发布 tag v1.0.0 不一致，后续对齐时以其中之一为准即可。

## 许可证

内部项目，仅供团队使用。
