"use client";

import { Loader2, Search } from "lucide-react";

import { Input } from "@/frontend/shared/ui";
import { cn } from "@/frontend/shared/lib";

import { useTitlePicker } from "../hooks/use-title-picker";

/** One job title from the catalogue, picked by searching it: an ARIA combobox. */
export function TitlePicker({
    id,
    value,
    onChange,
    disabled,
}: {
    id: string;
    value: string;
    onChange: (title: string) => void;
    disabled: boolean;
}) {
    const picker = useTitlePicker({ value, onChange });
    const listId = `${id}-results`;
    const activeId = picker.open && picker.results[picker.activeIndex] ? `${id}-option-${picker.activeIndex}` : undefined;

    return (
        <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-quaternary" />
            <Input
                id={id}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={picker.open}
                aria-controls={listId}
                aria-activedescendant={activeId}
                autoComplete="off"
                value={picker.text}
                onChange={(event) => picker.type(event.target.value)}
                onKeyDown={picker.onKeyDown}
                onFocus={() => picker.setOpen(true)}
                onBlur={() => picker.setOpen(false)}
                placeholder="Search titles, e.g. backend"
                maxLength={120}
                disabled={disabled}
                className="pl-9 pr-9"
            />
            {picker.loading && (
                <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-fg-quaternary" />
            )}
            {picker.open && (
                <ul
                    id={listId}
                    role="listbox"
                    aria-label="Job titles"
                    className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-card border border-border-standard bg-bg-panel p-1 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.7)]"
                >
                    {picker.results.map((match, i) => (
                        <li
                            key={match.title}
                            id={`${id}-option-${i}`}
                            role="option"
                            aria-selected={i === picker.activeIndex}
                            // mousedown, not click: keeps focus in the input so blur doesn't close the list first.
                            onMouseDown={(event) => {
                                event.preventDefault();
                                picker.pick(match.title);
                            }}
                            onMouseEnter={() => picker.setActive(i)}
                            className={cn(
                                "cursor-pointer truncate rounded-control px-3 py-2 text-sm",
                                i === picker.activeIndex ? "bg-white/6 text-fg-primary" : "text-fg-secondary",
                            )}
                        >
                            {match.title}
                        </li>
                    ))}
                    {picker.results.length === 0 && (
                        <li className="px-3 py-2.5 text-[13px] text-fg-tertiary" role="presentation">
                            {picker.emptyMessage}
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
