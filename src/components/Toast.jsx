import { createContext, useCallback, useContext, useRef, useState } from 'react';

const Ctx = createContext(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);
  const dismiss = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const toast = useCallback((message, opts = {}) => {
    const id = ++idRef.current;
    setItems((l) => [...l.slice(-3), { id, message, ...opts }]);
    setTimeout(() => dismiss(id), opts.ms || 6000);
  }, [dismiss]);
  return (
    <Ctx.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone || ''}`}>
            <span>{t.message}</span>
            {t.action ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { t.action(); dismiss(t.id); }}>{t.actionLabel || 'Desfazer'}</button>
            ) : null}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
