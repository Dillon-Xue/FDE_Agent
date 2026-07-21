// ============================================================================
// 项目状态仓库（zustand）—— 内存态 + 持久化到 StorageService(Dexie/IndexedDB)
// 渲染进程只依赖 StorageService 接口，dev 由 Dexie 实现；Electron prod 切换 SQLite 零改动。
// ============================================================================

import { create } from 'zustand';
import type {
  Project,
  GeneratedDoc,
  RequirementVersion,
  Attachment,
  ProjectFilter,
} from '../types';
import { storage } from '../services/storage';
import { regenerateProject } from '../services/projectRegenService';

interface ProjectState {
  projects: Project[];
  loaded: boolean;

  /** 启动时从存储加载全部项目。 */
  hydrate: () => Promise<void>;
  listProjects: (filter?: ProjectFilter) => Promise<Project[]>;

  addProject: (p: Project, docs?: GeneratedDoc[]) => Promise<void>;
  updateProject: (id: string, next: Project) => Promise<void>;
  softDelete: (id: string) => Promise<void>;
  setPaused: (id: string, paused: boolean) => Promise<void>;
  getProject: (id: string) => Project | undefined;

  /** 文档。 */
  loadDocs: (projectId: string) => Promise<GeneratedDoc[]>;
  getDoc: (docId: string) => Promise<GeneratedDoc | undefined>;
  saveDoc: (doc: GeneratedDoc) => Promise<void>;

  /** 版本。 */
  loadVersions: (projectId: string) => Promise<RequirementVersion[]>;
  saveVersion: (v: RequirementVersion) => Promise<void>;

  /** 重新生成项目（归档 → 重生成 → 合并 → 更新 bound*，v1.2.0 模块 E）。 */
  regenerateProject: (id: string) => Promise<void>;

  /** 附件。 */
  loadAttachments: (projectId: string) => Promise<Attachment[]>;
  saveAttachment: (a: Attachment) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  loaded: false,

  hydrate: async () => {
    const projects = await storage.listProjects();
    set({ projects, loaded: true });
  },

  listProjects: async (filter) => {
    const projects = await storage.listProjects(filter);
    set({ projects });
    return projects;
  },

  addProject: async (p, docs) => {
    await storage.saveProject(p);
    if (docs) for (const d of docs) await storage.saveDoc(d);
    set((s) => ({ projects: [p, ...s.projects] }));
  },

  updateProject: async (id, next) => {
    await storage.saveProject(next);
    set((s) => ({ projects: s.projects.map((p) => (p.projectId === id ? next : p)) }));
  },

  softDelete: async (id) => {
    await storage.softDeleteProject(id);
    set((s) => ({ projects: s.projects.filter((p) => p.projectId !== id) }));
  },

  setPaused: async (id, paused) => {
    await storage.setPaused(id, paused);
    set((s) => ({
      projects: s.projects.map((p) =>
        p.projectId === id ? { ...p, paused, status: paused ? 'paused' : 'in-progress' } : p,
      ),
    }));
  },

  getProject: (id) => get().projects.find((p) => p.projectId === id),

  loadDocs: async (projectId) => {
    return storage.listDocs(projectId);
  },

  getDoc: async (docId) => {
    return storage.getDoc(docId);
  },

  saveDoc: async (doc) => {
    await storage.saveDoc(doc);
  },

  loadVersions: async (projectId) => {
    return storage.listVersions(projectId);
  },

  saveVersion: async (v) => {
    await storage.saveVersion(v);
  },

  regenerateProject: async (id) => {
    const project = get().projects.find((p) => p.projectId === id);
    if (!project) return;
    const result = await regenerateProject(project);
    set((s) => ({ projects: s.projects.map((p) => (p.projectId === id ? result.project : p)) }));
  },

  loadAttachments: async (projectId) => {
    return storage.listAttachments(projectId);
  },

  saveAttachment: async (a) => {
    await storage.saveAttachment(a);
  },
}));
