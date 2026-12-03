"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export type ResizerConfirmAction = "reset" | "clear";

interface ResizerConfirmDialogProps {
  action: ResizerConfirmAction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  totalCount: number;
  doneCount: number;
  onConfirm: (action: ResizerConfirmAction) => void;
}

export function ResizerConfirmDialog({
  action,
  open,
  onOpenChange,
  totalCount,
  doneCount,
  onConfirm,
}: ResizerConfirmDialogProps) {
  const isReset = action === "reset";

  const title = isReset ? "Reset resized outputs?" : "Clear entire resize queue?";

  const description = isReset
    ? `Clears ${doneCount} resized output(s) while keeping all ${totalCount} source file(s) in your queue so you can adjust dimensions or codecs.`
    : `Removes all ${totalCount} image(s) and generated results from browser memory. You can drop files again anytime.`;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button
              type="button"
              variant={isReset ? "outline" : "destructive"}
              onClick={() => {
                if (action) onConfirm(action);
              }}
            >
              {isReset ? "Reset results" : "Clear all"}
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
