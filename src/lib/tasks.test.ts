import { describe, expect, it } from 'vitest';
import { effectiveStatus, filterTasks, isOverdue, summarize } from './tasks';
import type { Task } from './types';

const now = new Date(2027, 0, 20, 15, 0); // 20 Jan 2027, 3 PM

const task = (overrides: Partial<Task>): Task => ({
  id: Math.random().toString(36).slice(2),
  weddingId: 'w1',
  title: 'Task',
  description: '',
  assignedTo: ['asha'],
  deadline: now,
  status: 'pending',
  createdBy: 'asha',
  createdAt: now,
  lastUpdatedAt: now,
  ...overrides,
});

const yesterday = task({ title: 'Yesterday', deadline: new Date(2027, 0, 19, 23, 0) });
const thisMorning = task({ title: 'This morning', deadline: new Date(2027, 0, 20, 8, 0), assignedTo: ['ravi'] });
const nextWeek = task({ title: 'Next week', deadline: new Date(2027, 0, 27), assignedTo: ['asha', 'ravi'] });
const doneLate = task({ title: 'Done late', deadline: new Date(2027, 0, 1), status: 'completed' });
const all = [yesterday, thisMorning, nextWeek, doneLate];
const titles = (tasks: Task[]) => tasks.map((t) => t.title);

describe('isOverdue', () => {
  it('counts a past deadline day as overdue, but not today', () => {
    expect(isOverdue(yesterday, now)).toBe(true);
    expect(isOverdue(thisMorning, now)).toBe(false);
    expect(isOverdue(nextWeek, now)).toBe(false);
  });
  it('never counts a completed task', () => {
    expect(isOverdue(doneLate, now)).toBe(false);
    expect(effectiveStatus(doneLate, now)).toBe('completed');
    expect(effectiveStatus(yesterday, now)).toBe('overdue');
    expect(effectiveStatus(nextWeek, now)).toBe('pending');
  });
});

describe('filterTasks', () => {
  it('filters by status, person and day', () => {
    expect(titles(filterTasks(all, 'all', 'asha', now))).toEqual(titles(all));
    expect(titles(filterTasks(all, 'my_tasks', 'ravi', now))).toEqual(['This morning', 'Next week']);
    expect(titles(filterTasks(all, 'my_tasks', undefined, now))).toEqual([]);
    expect(titles(filterTasks(all, 'pending', 'asha', now))).toEqual(['This morning', 'Next week']);
    expect(titles(filterTasks(all, 'overdue', 'asha', now))).toEqual(['Yesterday']);
    expect(titles(filterTasks(all, 'completed', 'asha', now))).toEqual(['Done late']);
    expect(titles(filterTasks(all, 'today', 'asha', now))).toEqual(['This morning']);
  });
});

describe('summarize', () => {
  it('counts totals for the dashboard', () => {
    expect(summarize(all, now)).toEqual({ total: 4, completed: 1, overdue: 1 });
  });
});
