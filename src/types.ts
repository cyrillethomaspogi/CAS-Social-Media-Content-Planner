export type UserRole = 'Team Head' | 'Team Member';

export type ModuleId =
  | 'dashboard'
  | 'calendar'
  | 'ideas'
  | 'tasks'
  | 'content'
  | 'reviews'
  | 'archive'
  | 'analytics'
  | 'team'
  | 'settings';

export type CalendarActivityType =
  | 'Brainstorming'
  | 'Content Planning'
  | 'Caption Writing'
  | 'Graphic Design'
  | 'Video Editing'
  | 'Content Submission'
  | 'Review & Approval'
  | 'Facebook Publication'
  | 'Team Meeting'
  | 'Event Coverage'
  | 'Internal Activity';

export type ContentFormat =
  | 'Photo Carousel'
  | 'Single Graphic'
  | 'Short-Form Video'
  | 'Event Reel'
  | 'Announcement Card'
  | 'Editorial Spotlight';

export type ContentStage =
  | 'Drafting'
  | 'In Production'
  | 'Submitted for Review'
  | 'Revision Requested'
  | 'Approved'
  | 'Published (Manual)';

export type TaskStatus = 'To Do' | 'In Progress' | 'In Review' | 'Done';

export type Priority = 'Standard' | 'High' | 'Urgent';

export interface TeamMember {
  id: string;
  name: string;
  role: UserRole;
  specialization: string;
  department: string;
  email: string;
  avatarUrl?: string;
  active: boolean;
  joinedDate: string;
}

export interface CalendarActivity {
  id: string;
  title: string;
  type: CalendarActivityType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  category: string;
  assigneeIds: string[];
  locationOrLink: string;
  notes: string;
  linkedContentId?: string;
  completed: boolean;
}

export interface IdeaComment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface ContentIdea {
  id: string;
  title: string;
  category: string;
  proposedFormat: ContentFormat;
  angle: string;
  targetAudience: string;
  authorId: string;
  createdAt: string;
  votes: string[];
  status: 'Open' | 'Shortlisted' | 'Scheduled';
  comments: IdeaComment[];
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  assigneeId: string;
  dueDate: string; // YYYY-MM-DD
  status: TaskStatus;
  priority: Priority;
  category: string;
  linkedContentId?: string;
  linkedActivityId?: string;
}

export interface ReviewComment {
  id: string;
  authorId: string;
  role: UserRole;
  decision: 'Submitted' | 'Revision Requested' | 'Approved' | 'Note';
  text: string;
  createdAt: string;
}

export interface PostMetrics {
  reach: number;
  reactions: number;
  comments: number;
  shares: number;
  clicks: number;
}

export interface ContentMaterial {
  id: string;
  title: string;
  category: string;
  format: ContentFormat;
  stage: ContentStage;
  ownerId: string;
  targetPublishDate: string;
  targetPublishTime: string;
  caption: string;
  hashtags: string;
  visualAssetUrl?: string;
  referenceLinks: string[];
  deliverableNotes: string;
  reviewHistory: ReviewComment[];
  manualPostUrl?: string;
  publishedAt?: string;
  metrics?: PostMetrics;
}

export interface ActivityLogEntry {
  id: string;
  actorId: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface CategoryConfig {
  id: string;
  name: string;
  colorHex: string;
  description: string;
  active: boolean;
}

export interface WorkspaceSettings {
  academicTerm: string;
  pageName: string;
  defaultCalendarView: 'month' | 'week' | 'day';
  manualPublishReminder: boolean;
  linkedSpreadsheetId: string;
  linkedSpreadsheetTitle: string;
  lastSheetSyncAt?: string;
}
