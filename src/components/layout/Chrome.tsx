import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Brand() {
  return <div className="brand"><img src="/clipforge.svg" alt="" width="34" height="34" />ClipForge</div>;
}

export function Dialog({ title, children, dismiss, busy = false }: {
  title: string; children: ReactNode; dismiss: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-label={title}
      onCancel={event => { event.preventDefault(); if (!busy) dismiss(); }}
      onClick={event => { if (!busy && event.target === event.currentTarget) dismiss(); }}>
      <div className="modal-inner">
        <header><h2>{title}</h2>
          {!busy && <button className="icon" aria-label="Close" onClick={dismiss}><X /></button>}
        </header>
        {children}
      </div>
    </dialog>
  );
}
