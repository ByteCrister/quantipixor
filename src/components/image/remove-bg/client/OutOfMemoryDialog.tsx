"use client";

import { AlertTriangle, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface OutOfMemoryDialogProps {
  open: boolean;
  message?: string;
  canSwitchToLocal?: boolean;
  onSwitchToLocal?: () => void;
  onClose: () => void;
}

export default function OutOfMemoryDialog({
  open,
  message,
  canSwitchToLocal = false,
  onSwitchToLocal,
  onClose,
}: OutOfMemoryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-[440px] rounded-2xl border-black/10 dark:border-white/15">
        <DialogHeader>
          <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle className="text-base font-bold text-[#141414] dark:text-white">
            Processing capacity limit reached
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-[#141414]/75 dark:text-white/75">
            {message ||
              "The background removal engine ran out of available memory or quota for this image. Try cropping tighter, resizing down, or using Local Browser AI."}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Dismiss
          </Button>
          {canSwitchToLocal && onSwitchToLocal && (
            <Button
              type="button"
              onClick={() => {
                onSwitchToLocal();
                onClose();
              }}
            >
              <Cpu className="size-4" aria-hidden="true" />
              Switch to Local AI
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
