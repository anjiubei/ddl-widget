import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Task } from '../types/task';

interface TaskListProps {
  tasks: Task[];
  children: (task: Task) => ReactNode;
}

// Keep compact, natural-height rows for small lists. Large lists share a
// fixed slot height so a scrollbar jump never needs to measure earlier rows.
export function TaskList({ tasks, children }: TaskListProps) {
  if (tasks.length <= 32) return <div className="space-y-1.5">{tasks.map(children)}</div>;
  return <WindowedList tasks={tasks}>{children}</WindowedList>;
}

const ROW = 60;
const BUFFER = 5;

function WindowedList({ tasks, children }: TaskListProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState({ start: 0, end: 16 });
  useLayoutEffect(() => {
    const viewport = ref.current!.closest<HTMLElement>('.thin-scroll')!;
    const update = () => {
      const start = Math.max(0, Math.floor(viewport.scrollTop / ROW) - BUFFER);
      const end = Math.ceil((viewport.scrollTop + viewport.clientHeight) / ROW) + BUFFER;
      setRange(prev => prev.start === start && prev.end === end ? prev : { start, end });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    viewport.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      viewport.removeEventListener('scroll', update);
    };
  }, [tasks.length]);

  return (
    <div ref={ref} style={{ height: tasks.length * ROW, paddingTop: Math.min(range.start, tasks.length) * ROW, overflowAnchor: 'none' }}>
      {tasks.slice(range.start, range.end).map(task => (
        <div key={task.id} style={{ height: ROW }}>{children(task)}</div>
      ))}
    </div>
  );
}
