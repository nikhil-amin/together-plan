export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  activeWeddingId: string | null;
}

export interface WeddingSession {
  id: string;
  weddingDate: Date;
  ownerId: string;
  partnerIds: string[];
  shareCode: string;
  createdAt: Date;
}

/** What the API stores. "Overdue" is worked out from the deadline, see lib/tasks.ts. */
export type TaskStatus = 'pending' | 'completed';

export interface Task {
  id: string;
  weddingId: string;
  title: string;
  description: string;
  assignedTo: string[]; // user ids
  deadline: Date;
  status: TaskStatus;
  createdBy: string;
  createdAt: Date;
  lastUpdatedAt: Date;
}

/** The task fields the app can set. */
export interface TaskInput {
  title: string;
  description?: string;
  deadline: Date;
  assignedTo: string[];
  status?: TaskStatus;
}
