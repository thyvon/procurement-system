"use client";

import * as React from "react";
import { CalendarIcon } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

type DatePickerProps = {
  value?: Date;
  onChange: (date: Date | undefined) => void;
  placeholder: string;
  disabled?: (date: Date) => boolean;
  className?: string;
};

export function DatePicker({
  value,
  onChange,
  placeholder,
  disabled,
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  // Dropdown captions cap navigation at `endMonth`; allow near-future dates
  // (the library default would stop at the current year).
  const now = new Date();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className={cn("justify-start gap-1.5 font-normal", className)}
          />
        }
      >
        <CalendarIcon className="text-muted-foreground" />
        {value ? (
          formatDate(value)
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(date) => {
            onChange(date);
            setOpen(false);
          }}
          disabled={disabled}
          captionLayout="dropdown"
          endMonth={new Date(now.getFullYear() + 5, 11, 31)}
        />
      </PopoverContent>
    </Popover>
  );
}
