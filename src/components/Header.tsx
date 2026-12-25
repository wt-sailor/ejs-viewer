import { ReactNode } from "react";
import { AlertTriangle, Check, Loader2, Settings, Share2, Trash2 } from "lucide-react";
import type { SaveStatus } from "../hooks/useWorkspace";
import { CodeThemeSwitcher } from "./CodeThemeSwitcher";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { HeaderButton, MenuHeading, MenuItem, Popover } from "./ui";

interface HeaderProps {
  templateMenu: ReactNode;
  status: SaveStatus;
  onShare: () => void;
  onReset: () => void;
}

const statusContent = {
  saved: (
    <>
      <Check className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
      <span className="hidden md:inline">Saved in this browser</span>
      <span className="sr-only md:hidden">Saved</span>
    </>
  ),
  saving: (
    <>
      <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
      <span className="hidden md:inline">Saving…</span>
      <span className="sr-only md:hidden">Saving</span>
    </>
  ),
  failed: (
    <span className="flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
      <AlertTriangle className="h-3.5 w-3.5" />
      Not saved
    </span>
  ),
};

export function Header({ templateMenu, status, onShare, onReset }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90">
      <div className="container mx-auto flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <img
            src="/logo.png"
            alt=""
            className="h-10 w-10 shrink-0 rounded-xl border border-slate-200/80 bg-white object-contain shadow-md dark:border-slate-700/80 dark:bg-slate-800"
          />
          <h1 className="hidden whitespace-nowrap bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-xl font-bold text-transparent dark:from-blue-400 dark:to-indigo-400 sm:block">
            EJS Viewer
          </h1>
          {templateMenu}
          <p
            className="flex shrink-0 items-center gap-1 text-xs text-slate-600 dark:text-slate-400"
            title={
              status === "failed"
                ? "This browser's storage is full or blocked. Export your templates to keep them."
                : undefined
            }
          >
            {statusContent[status]}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <HeaderButton onClick={onShare} title="Share this template" aria-label="Share this template">
            <Share2 className="h-4 w-4" />
            <span className="hidden sm:inline">Share</span>
          </HeaderButton>
          <Popover
            label="Settings"
            align="right"
            buttonContent={<Settings className="h-4 w-4" />}
          >
            {(close) => (
              <div className="space-y-3">
                <div>
                  <MenuHeading>Appearance</MenuHeading>
                  <div className="flex items-center justify-between px-2 py-1 text-sm text-slate-700 dark:text-slate-300">
                    Site <ThemeSwitcher />
                  </div>
                  <div className="flex items-center justify-between px-2 py-1 text-sm text-slate-700 dark:text-slate-300">
                    Code <CodeThemeSwitcher />
                  </div>
                </div>
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <MenuItem
                    danger
                    onClick={() => {
                      close();
                      onReset();
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> Reset everything
                  </MenuItem>
                </div>
              </div>
            )}
          </Popover>
        </div>
      </div>
    </header>
  );
}
