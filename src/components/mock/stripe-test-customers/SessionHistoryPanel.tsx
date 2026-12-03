"use client";

import { Copy, CreditCard, Eye, History, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/store/toastStore";
import { copyTextToClipboard } from "../../../data/stripe-test-sample";
import type { StripeOperationResult } from "../../../types/stripe-test-types";

interface SessionHistoryPanelProps {
  records: readonly StripeOperationResult[];
  onInspect: (record: StripeOperationResult) => void;
  onRemove: (recordId: string) => void;
  onClearAll: () => void;
}

export default function SessionHistoryPanel({
  records,
  onInspect,
  onRemove,
  onClearAll,
}: SessionHistoryPanelProps) {
  if (records.length === 0) return null;

  const handleCopyId = async (id: string) => {
    const ok = await copyTextToClipboard(id);
    if (ok) {
      toast({ variant: "success", message: `Copied ${id}` });
    }
  };

  return (
    <Card className="overflow-hidden border-black/8 dark:border-white/10">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1856FF]/10 text-[#1856FF]">
              <History className="size-4" aria-hidden="true" />
            </div>
            <div>
              <CardTitle className="text-base">
                Temporary Session History ({records.length})
              </CardTitle>
              <p className="text-xs text-[#141414]/60 dark:text-white/60">
                Held in browser memory only — cleared automatically on reload, close, or Clear.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearAll}
            className="text-xs text-[#EA2143] hover:bg-[#EA2143]/10 hover:text-[#EA2143]"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Clear History
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <ul className="divide-y divide-black/6 dark:divide-white/8" aria-label="Session test records">
          {records.map((item) => (
            <li
              key={item.recordId}
              className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[#141414] dark:text-white">
                    {item.customerProfile.name}
                  </span>
                  <span className="truncate text-xs text-[#141414]/55 dark:text-white/55">
                    {item.customerProfile.email}
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {item.mode === "payment_method" ? "PaymentMethod" : "SetupIntent"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#141414]/65 dark:text-white/65">
                  <span>{item.primaryId}</span>
                  {item.card && (
                    <span className="inline-flex items-center gap-1">
                      <CreditCard className="size-3" aria-hidden="true" />
                      {item.card.brand.toUpperCase()} ···· {item.card.last4}
                    </span>
                  )}
                  <span className="text-[#141414]/45 dark:text-white/40">
                    {new Date(item.createdAtIso).toLocaleTimeString()}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopyId(item.paymentMethodId ?? item.primaryId)}
                  className="h-8 rounded-lg px-2.5 text-xs"
                >
                  <Copy className="size-3" aria-hidden="true" />
                  Copy ID
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onInspect(item)}
                  className="h-8 rounded-lg px-2.5 text-xs"
                >
                  <Eye className="size-3" aria-hidden="true" />
                  Inspect
                </Button>
                <button
                  type="button"
                  onClick={() => onRemove(item.recordId)}
                  aria-label={`Remove ${item.primaryId} from session history`}
                  className="rounded-lg p-1.5 text-[#141414]/45 transition-colors hover:bg-[#EA2143]/10 hover:text-[#EA2143] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white/45"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
