import {
  createPrintJob,
  PrintJob,
  PrintJobRequest,
  updatePrintJob,
} from "@/lib/printQueue";
import { PRINT_4R } from "@/lib/print4R";
import { API_URL } from "@/lib/api";
import {
  buildBridgeEndpoint,
  checkDslrBridgeHealth,
  fetchAutoRegisteredBridge,
  getSameHostLocalBridgeUrl,
  resolveEffectiveBridgeUrl,
} from "@/lib/dslrBridge";
import { useAppStore } from "@/store/useAppStore";

export type { PrintJob, PrintJobRequest } from "@/lib/printQueue";

export interface ActivePrintBridge {
  endpointUrl: string;
  printerName: string;
  source: "env" | "unified-bridge";
}

const STATIC_PRINT_BRIDGE_URL =
  process.env.NEXT_PUBLIC_PRINT_BRIDGE_URL?.replace(/\/$/, "") || "";

export function hasPrintBridge(): boolean {
  return Boolean(STATIC_PRINT_BRIDGE_URL);
}

/**
 * Resolves the active print bridge endpoint in priority order:
 * 1. Explicit NEXT_PUBLIC_PRINT_BRIDGE_URL env variable
 * 2. Manual DSLR bridge URL (if operator configured one)
 * 3. Auto-Connect laptop bridge registered at /api/bridge/current
 * Returns null if no laptop print bridge is active (falls back to Browser/AirPrint).
 */
export async function resolveActivePrintBridge(): Promise<ActivePrintBridge | null> {
  if (STATIC_PRINT_BRIDGE_URL) {
    return {
      endpointUrl: STATIC_PRINT_BRIDGE_URL,
      printerName: "Print Bridge Lokal",
      source: "env",
    };
  }

  let baseUrl = resolveEffectiveBridgeUrl(useAppStore.getState().dslrBridgeUrl);
  if (!baseUrl) {
    const sameHostUrl = getSameHostLocalBridgeUrl(4123);
    if (sameHostUrl) {
      const localHealth = await checkDslrBridgeHealth(sameHostUrl, 1200);
      if (localHealth.ok && localHealth.printSupported) {
        baseUrl = sameHostUrl;
      }
    }
  }
  if (!baseUrl) {
    const discovered = await fetchAutoRegisteredBridge(API_URL);
    if (discovered.active && discovered.bridgeUrl) {
      baseUrl = discovered.bridgeUrl;
    }
  }

  if (!baseUrl) return null;

  const health = await checkDslrBridgeHealth(baseUrl, 2500);
  if (!health.ok || !health.printSupported) {
    return null;
  }

  const endpointUrl = buildBridgeEndpoint(baseUrl, health.printPath || "/print");
  if (!endpointUrl) return null;

  return {
    endpointUrl,
    printerName: health.printerName || "Printer Laptop",
    source: "unified-bridge",
  };
}

/**
 * Sends a print job to the optional bridge. Keep its 4R raster in session memory
 * when the queue API returns metadata so retries retain the prepared print image.
 */
export async function sendPrintJob(
  request: PrintJobRequest,
  bridgeEndpointUrl?: string
): Promise<PrintJob> {
  const job = await createPrintJob(request);
  return dispatchPrintJob(job, bridgeEndpointUrl);
}

export async function retryPrintJob(
  job: PrintJob,
  bridgeEndpointUrl?: string
): Promise<PrintJob> {
  const nextJob = await updatePrintJob(job.id, {
    status: "queued",
    errorMessage: undefined,
    attempts: job.attempts,
  });
  return dispatchPrintJob(nextJob || job, bridgeEndpointUrl);
}

async function dispatchPrintJob(
  job: PrintJob,
  bridgeEndpointUrl?: string
): Promise<PrintJob> {
  const targetUrl = bridgeEndpointUrl || STATIC_PRINT_BRIDGE_URL;
  if (!targetUrl) return job;

  const printingJob = await updatePrintJob(job.id, {
    status: "printing",
    attempts: job.attempts + 1,
  });
  const activeJob = printingJob || job;

  try {
    const response = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobId: activeJob.id,
        imageDataUrl: activeJob.imageDataUrl,
        frameName: activeJob.frameName,
        copies: activeJob.copies,
        paperSize: PRINT_4R.paperSize,
        widthMm: PRINT_4R.widthMm,
        heightMm: PRINT_4R.heightMm,
        dpi: PRINT_4R.dpi,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      throw new Error(data.message || "Printer tidak dapat menerima pekerjaan cetak.");
    }

    return (
      (await updatePrintJob(activeJob.id, {
        status: "completed",
        errorMessage: undefined,
      })) || activeJob
    );
  } catch (error) {
    const failedJob = await updatePrintJob(activeJob.id, {
      status: "failed",
      errorMessage:
        error instanceof Error
          ? error.message
          : "Printer tidak dapat menerima pekerjaan cetak.",
    });
    throw Object.assign(
      error instanceof Error ? error : new Error("Gagal mencetak foto."),
      {
        printJob: failedJob || activeJob,
      }
    );
  }
}
