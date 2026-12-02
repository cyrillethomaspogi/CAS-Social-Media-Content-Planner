import {
  ActivityLogEntry,
  CalendarActivity,
  CategoryConfig,
  ContentIdea,
  ContentMaterial,
  TaskItem,
  TeamMember,
  WorkspaceSettings,
} from '../types';

export const SEED_TEAM_MEMBERS: TeamMember[] = [];

export const SEED_CATEGORIES: CategoryConfig[] = [
  {
    id: 'cat-academic',
    name: 'Academic Announcements',
    colorHex: '#0F401D',
    description: 'Enrollment advisories, syllabus notices, and dean bulletins',
    active: true,
  },
  {
    id: 'cat-research',
    name: 'Research & Innovation',
    colorHex: '#6B1422',
    description: 'Faculty publications, lab discoveries, and undergraduate theses',
    active: true,
  },
  {
    id: 'cat-events',
    name: 'Campus Events',
    colorHex: '#C48F14',
    description: 'Symposia, colloquia, CAS Week, and student assemblies',
    active: true,
  },
  {
    id: 'cat-spotlights',
    name: 'Student & Faculty Spotlights',
    colorHex: '#1D5E32',
    description: 'Awardees, alumni stories, and faculty editorial profiles',
    active: true,
  },
  {
    id: 'cat-orgs',
    name: 'Student Organizations',
    colorHex: '#4A5D4F',
    description: 'Departmental societies, clubs, and community initiatives',
    active: true,
  },
];

export const SEED_CONTENTS: ContentMaterial[] = [];

export const SEED_ACTIVITIES: CalendarActivity[] = [];

export const SEED_IDEAS: ContentIdea[] = [];

export const SEED_TASKS: TaskItem[] = [];

export const SEED_LOGS: ActivityLogEntry[] = [];

export const SEED_SETTINGS: WorkspaceSettings = {
  academicTerm: 'Current Academic Term',
  pageName: 'College of Arts and Sciences — Official Facebook Page',
  defaultCalendarView: 'month',
  manualPublishReminder: true,
  linkedSpreadsheetId: '',
  linkedSpreadsheetTitle: '',
};
