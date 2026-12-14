import { EventEmitter } from 'node:events';

export interface TaskStreamEvent {
  type:
    | 'task.started'
    | 'planning.done'
    | 'tool.called'
    | 'tool.completed'
    | 'approval.required'
    | 'verifying'
    | 'task.completed'
    | 'task.failed'
    | 'task.cancelled';
  task_id: string;
  timestamp: string;
  data: Record<string, unknown>;
}

const globalForStream = globalThis as unknown as {
  __posTaskStream?: EventEmitter;
  __posTaskHistory?: Map<string, TaskStreamEvent[]>;
};

function getEmitter(): EventEmitter {
  if (!globalForStream.__posTaskStream) {
    globalForStream.__posTaskStream = new EventEmitter();
    globalForStream.__posTaskStream.setMaxListeners(100);
  }
  return globalForStream.__posTaskStream;
}

function getHistoryMap(): Map<string, TaskStreamEvent[]> {
  if (!globalForStream.__posTaskHistory) {
    globalForStream.__posTaskHistory = new Map();
  }
  return globalForStream.__posTaskHistory;
}

export function publishTaskEvent(
  taskId: string,
  type: TaskStreamEvent['type'],
  data: Record<string, unknown> = {}
): void {
  const event: TaskStreamEvent = {
    type,
    task_id: taskId,
    timestamp: new Date().toISOString(),
    data,
  };
  const history = getHistoryMap();
  const arr = history.get(taskId) ?? [];
  arr.push(event);
  if (arr.length > 50) arr.shift();
  history.set(taskId, arr);

  getEmitter().emit(`task:${taskId}`, event);
}

export function getTaskEventHistory(taskId: string): TaskStreamEvent[] {
  return getHistoryMap().get(taskId) ?? [];
}

export function subscribeTaskEvents(
  taskId: string,
  listener: (event: TaskStreamEvent) => void
): () => void {
  const emitter = getEmitter();
  const channel = `task:${taskId}`;
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}
