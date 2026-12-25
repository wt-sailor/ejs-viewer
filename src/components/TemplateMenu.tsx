import { useRef } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { StarterId, starterList } from "../lib/starters";
import type { Template } from "../lib/workspace";
import { MenuHeading, MenuItem, Popover } from "./ui";

interface TemplateMenuProps {
  templates: Template[];
  active: Template;
  onSelect: (id: string) => void;
  onCreate: (starter: StarterId) => void;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onImport: (files: File[]) => void;
  onExport: (all: boolean) => void;
}

export function TemplateMenu({
  templates,
  active,
  onSelect,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
  onImport,
  onExport,
}: TemplateMenuProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        accept=".ejs,.html,.htm,.json"
        onChange={(event) => {
          onImport([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      <Popover
        label={`Templates. Current: ${active.name}`}
        buttonClassName="w-full max-w-[14rem]"
        buttonContent={
          <>
            <FileText className="h-4 w-4 shrink-0 text-blue-500" />
            <span className="truncate">{active.name}</span>
            <ChevronDown className="h-4 w-4 shrink-0" />
          </>
        }
      >
        {(close) => {
          const run = (action: () => void) => () => {
            close();
            action();
          };
          return (
            <div className="space-y-3">
              <div>
                <MenuHeading>Your templates</MenuHeading>
                {templates.map((template) => (
                  <MenuItem
                    key={template.id}
                    onClick={run(() => onSelect(template.id))}
                    aria-current={template.id === active.id}
                  >
                    <Check
                      className={`h-4 w-4 shrink-0 text-blue-500 ${
                        template.id === active.id ? "" : "invisible"
                      }`}
                    />
                    <span className="truncate">{template.name}</span>
                  </MenuItem>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <MenuHeading>New from</MenuHeading>
                {starterList.map(({ id, name }) => (
                  <MenuItem key={id} onClick={run(() => onCreate(id))}>
                    <Plus className="h-4 w-4 text-blue-500" /> {name}
                  </MenuItem>
                ))}
                <MenuItem onClick={run(() => fileInput.current?.click())}>
                  <Upload className="h-4 w-4 text-blue-500" /> File (.ejs, .html, .json)
                </MenuItem>
              </div>
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <MenuHeading>This template</MenuHeading>
                <MenuItem onClick={run(onRename)}>
                  <Pencil className="h-4 w-4" /> Rename
                </MenuItem>
                <MenuItem onClick={run(onDuplicate)}>
                  <Copy className="h-4 w-4" /> Duplicate
                </MenuItem>
                <MenuItem onClick={run(() => onExport(false))}>
                  <Download className="h-4 w-4" /> Export
                </MenuItem>
                <MenuItem onClick={run(() => onExport(true))}>
                  <Download className="h-4 w-4" /> Export all templates
                </MenuItem>
                <MenuItem danger onClick={run(onDelete)}>
                  <Trash2 className="h-4 w-4" /> Delete
                </MenuItem>
              </div>
            </div>
          );
        }}
      </Popover>
    </>
  );
}
