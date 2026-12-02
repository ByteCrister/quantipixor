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
import { buttonVariants } from "@/components/ui/button";

export type DocumentConfirmAction = "reset" | "clear";

interface DocumentConfirmDialogProps {
  action: DocumentConfirmAction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentCount: number;
  onConfirm: (action: DocumentConfirmAction) => void;
}

export function DocumentConfirmDialog({
  action,
  open,
  onOpenChange,
  documentCount,
  onConfirm,
}: DocumentConfirmDialogProps) {
  const isReset = action === "reset";
  const title = isReset ? "Reset compression results?" : "Clear document queue?";
  const description = isReset
    ? `All ${documentCount} document(s) will return to pending using your original uploaded files so you can re-compress with updated settings.`
    : `Remove all ${documentCount} document(s) from the queue? Original files on your device remain untouched.`;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
          <AlertDialogAction
            type="button"
            className={buttonVariants({
              variant: isReset ? "outline" : "destructive",
            })}
            onClick={() => {
              if (action) onConfirm(action);
            }}
          >
            {isReset ? "Reset queue" : "Clear all"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
