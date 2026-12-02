"use client";

import type React from "react";
import { useState } from "react";
import { Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { inputClass } from "@/components/image/batch-compressor/Field";

interface PdfPasswordDialogProps {
  open: boolean;
  fileName: string;
  errorMessage?: string;
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (password: string) => void;
}

export function PdfPasswordDialog({
  open,
  fileName,
  errorMessage,
  isSubmitting,
  onOpenChange,
  onSubmit,
}: PdfPasswordDialogProps) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || isSubmitting) return;
    onSubmit(password);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) return;
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        onEscapeKeyDown={(e) => {
          if (isSubmitting) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (isSubmitting) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (isSubmitting) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-5 text-[#1856FF]" aria-hidden="true" />
            Unlock password-protected PDF
          </DialogTitle>
          <DialogDescription>
            Enter the document password for{" "}
            <span className="font-mono font-medium text-[#141414] dark:text-white">
              {fileName}
            </span>
            . Decryption happens strictly in your browser memory; the unlocked
            compressed output is saved without encryption.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="pdf-unlock-password"
              className="mb-1.5 block text-sm font-semibold text-[#141414] dark:text-white"
            >
              Document password
            </label>
            <div className="relative flex items-center">
              <input
                id="pdf-unlock-password"
                type={showPassword ? "text" : "password"}
                value={password}
                disabled={isSubmitting}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="off"
                autoFocus
                required
                aria-invalid={Boolean(errorMessage)}
                aria-describedby={
                  errorMessage ? "pdf-unlock-error" : "pdf-unlock-hint"
                }
                className={`${inputClass} pr-11`}
                placeholder="Enter PDF password"
              />
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 flex size-8 items-center justify-center rounded-lg text-[#141414]/65 transition hover:bg-black/5 hover:text-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] disabled:opacity-40 dark:text-white/65 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <p
              id="pdf-unlock-hint"
              className="mt-1.5 flex items-center gap-1.5 text-xs text-[#141414]/65 dark:text-white/60"
            >
              <Lock className="size-3.5 shrink-0 text-[#046c39] dark:text-[#8ef0c0]" aria-hidden="true" />
              Never stored or transmitted to any server.
            </p>
            {errorMessage && (
              <p
                id="pdf-unlock-error"
                role="alert"
                className="mt-2 rounded-lg border border-[#EA2143]/30 bg-[#EA2143]/8 px-3 py-2 text-xs font-medium text-[#c81635] dark:text-[#fda4af]"
              >
                {errorMessage}
              </p>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!password || isSubmitting}>
              {isSubmitting ? "Unlocking…" : "Unlock & Compress"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
