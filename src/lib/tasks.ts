import { isSameDay, startOfDay } from 'date-fns';
import type { Task } from '@/lib/types';

export type TaskFilter = 'all' | 'my_tasks' | 'completed' | 'pending' | 'overdue' | 'today';

/** A task is overdue when it isn't done and its deadline day has passed. Due today isn't overdue. */
export function isOverdue(task: Task, now = new Date()): boolean {
  return task.status !== 'completed' && task.deadline < startOfDay(now);
}

/** "completed", "overdue" or "pending", for badges. */
export function effectiveStatus(task: Task, now = new Date()) {
  if (task.status === 'completed') return 'completed' as const;
  return isOverdue(task, now) ? ('overdue' as const) : ('pending' as const);
}

export function filterTasks(tasks: Task[], filter: TaskFilter, userId: string | undefined, now = new Date()): Task[] {
  return tasks.filter((task) => {
    switch (filter) {
      case 'my_tasks':
        return !!userId && task.assignedTo.includes(userId);
      case 'completed':
        return task.status === 'completed';
      case 'pending':
        return task.status === 'pending' && !isOverdue(task, now);
      case 'overdue':
        return isOverdue(task, now);
      case 'today':
        return task.status !== 'completed' && isSameDay(task.deadline, now);
      default:
        return true;
    }
  });
}

export function summarize(tasks: Task[], now = new Date()) {
  return {
    total: tasks.length,
    completed: tasks.filter((t) => t.status === 'completed').length,
    overdue: tasks.filter((t) => isOverdue(t, now)).length,
  };
}
