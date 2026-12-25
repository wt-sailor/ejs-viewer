import { FormEvent, useState } from "react";
import { Send } from "lucide-react";
import toast from "react-hot-toast";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { RECIPIENT_KEY } from "../lib/workspace";

interface EmailSenderProps {
  html: string;
  subject: string;
  /** The output isn't the current version of the template. */
  blocked: boolean;
  hasError: boolean;
}

export function EmailSender({ html, subject, blocked, hasError }: EmailSenderProps) {
  const isOnline = useOnlineStatus();
  const [recipientEmail, setRecipientEmail] = useState(
    () => localStorage.getItem(RECIPIENT_KEY) ?? ""
  );
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSending(true);
    try {
      const baseUrl = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
      const response = await fetch(`${baseUrl}/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html, subject, recipientEmail }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok) {
        toast.success(`Test email sent to ${recipientEmail}`);
      } else {
        toast.error(result?.error ?? "The email could not be sent");
      }
    } catch {
      toast.error("The email server can't be reached");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg bg-white p-4 shadow-md dark:bg-slate-800"
    >
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-slate-200">
        Send test email
      </h2>
      <label
        htmlFor="recipient-email"
        className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
      >
        Recipient
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="recipient-email"
          type="email"
          required
          autoComplete="email"
          value={recipientEmail}
          onChange={(event) => {
            setRecipientEmail(event.target.value);
            localStorage.setItem(RECIPIENT_KEY, event.target.value);
          }}
          className="min-w-0 flex-1 basis-56 rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
          placeholder="recipient@example.com"
        />
        <button
          type="submit"
          disabled={isSending || !isOnline || blocked || !html}
          className="flex items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:bg-slate-500"
        >
          <Send className="h-4 w-4" />
          {isSending ? "Sending…" : isOnline ? "Send" : "Offline"}
        </button>
      </div>
      {hasError && (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Fix the template error to send.
        </p>
      )}
    </form>
  );
}
