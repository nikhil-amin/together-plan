import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase/config', () => ({ auth: null }));

const { toTask, toWedding, listTasks, ApiError } = await import('./api');

describe('API answers', () => {
  it('turns dates in JSON back into Date objects', () => {
    const task = toTask({
      id: 't1', weddingId: 'w1', title: 'Rings', description: '', assignedTo: [], status: 'pending', createdBy: 'a',
      deadline: '2027-01-25T00:00:00.000Z', createdAt: '2026-12-20T10:00:00.000Z', lastUpdatedAt: '2026-12-20T10:00:00.000Z',
    });
    expect(task.deadline).toBeInstanceOf(Date);
    expect(task.deadline.toISOString()).toBe('2027-01-25T00:00:00.000Z');
    const wedding = toWedding({
      id: 'w1', ownerId: 'a', partnerIds: ['a'], shareCode: 'ABC234',
      weddingDate: '2027-01-25T00:00:00.000Z', createdAt: '2026-12-20T10:00:00.000Z',
    });
    expect(wedding.weddingDate.getTime()).toBe(Date.parse('2027-01-25T00:00:00.000Z'));
  });

  it('asks for a sign-in before calling the API when nobody is signed in', async () => {
    await expect(listTasks('w1')).rejects.toBeInstanceOf(ApiError);
    await expect(listTasks('w1')).rejects.toMatchObject({ status: 401 });
  });
});
