import {
  createContext,
  FormEvent,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  danger?: boolean;
  /** Turns the dialog into a prompt for one line of text. */
  input?: {
    label: string;
    value: string;
    validate?: (value: string) => string | null;
  };
}

/** Resolves to the entered text ("" without an input), or null if cancelled. */
type OpenDialog = (options: DialogOptions) => Promise<string | null>;

const DialogContext = createContext<OpenDialog | undefined>(undefined);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<DialogOptions | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const element = useRef<HTMLDialogElement>(null);
  const resolver = useRef<(value: string | null) => void>();

  const open = useCallback<OpenDialog>((next) => {
    resolver.current?.(null);
    setOptions(next);
    setValue(next.input?.value ?? "");
    setError(null);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (result: string | null) => {
    resolver.current?.(result);
    resolver.current = undefined;
    setOptions(null);
  };

  useEffect(() => {
    if (!options) return;
    const dialog = element.current;
    dialog?.showModal();
    dialog?.querySelector("input")?.select();
  }, [options]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!options) return;
    const result = value.trim();
    if (options.input) {
      const problem = !result
        ? "Enter a name"
        : options.input.validate?.(result) ?? null;
      if (problem) {
        setError(problem);
        return;
      }
    }
    close(options.input ? result : "");
  };

  return (
    <DialogContext.Provider value={open}>
      {children}
      {options && (
        <dialog
          ref={element}
          aria-labelledby="dialog-title"
          onCancel={(event) => {
            event.preventDefault();
            close(null);
          }}
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 text-slate-800 shadow-2xl backdrop:bg-slate-900/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <form onSubmit={submit} noValidate>
            <h2 id="dialog-title" className="text-lg font-semibold">
              {options.title}
            </h2>
            {options.message && (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {options.message}
              </p>
            )}
            {options.input && (
              <label className="mt-4 block text-sm font-medium">
                {options.input.label}
                <input
                  autoFocus
                  value={value}
                  maxLength={80}
                  onChange={(event) => {
                    setValue(event.target.value);
                    setError(null);
                  }}
                  aria-invalid={!!error}
                  aria-describedby={error ? "dialog-error" : undefined}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-normal dark:border-slate-600 dark:bg-slate-800"
                />
              </label>
            )}
            {error && (
              <p
                id="dialog-error"
                role="alert"
                className="mt-1 text-sm text-red-600 dark:text-red-400"
              >
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus={options.danger}
                onClick={() => close(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                  options.danger
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {options.confirmLabel}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const open = useContext(DialogContext);
  if (!open) throw new Error("useDialog must be used within a DialogProvider");
  return open;
}
