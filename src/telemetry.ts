import {useEffect, useRef, useState} from "react";
import {mergeLiveTelemetrySnapshot} from "../site/projection.mjs";
import {validateLiveTelemetryPayload} from "../site/benchmarks.mjs";
import type {LiveTelemetryState} from "./model";

export const LIVE_TELEMETRY_POLL_MS = 5000;

export function isHttpDocumentProtocol(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.location.protocol === "http:" || window.location.protocol === "https:")
  );
}

export function readTelemetryEndpoint(): string | null {
  if (!isHttpDocumentProtocol() || typeof document === "undefined") {
    return null;
  }
  const content = document
    .querySelector<HTMLMetaElement>('meta[name="ple-telemetry-url"]')
    ?.content?.trim();
  if (!content || !/^https?:\/\//i.test(content)) {
    return null;
  }
  return content;
}

export type LiveTelemetryFeed = {
  telemetry: LiveTelemetryState | null;
  endpointConfigured: boolean;
  connected: boolean;
};

/**
 * Polls the public-safe /v1/telemetry endpoint every 5000ms strictly over http:/https:.
 * Never issues network requests on file: offline builds, pauses while the document is
 * hidden, refreshes immediately on visibility restoration, aborts cleanly on unmount,
 * and swallows all network/CORS/JSON errors without unhandled rejections.
 */
export function useLiveTelemetry(sealedIds: string[] = []): LiveTelemetryFeed {
  const endpoint = readTelemetryEndpoint();
  const [telemetry, setTelemetry] = useState<LiveTelemetryState | null>(null);
  const [connected, setConnected] = useState(false);
  const sealedRef = useRef<string[]>(sealedIds);
  sealedRef.current = sealedIds;

  useEffect(() => {
    if (!endpoint || !isHttpDocumentProtocol()) {
      return;
    }

    let mounted = true;
    let inFlight: AbortController | null = null;

    const pollOnce = async () => {
      if (!mounted || !isHttpDocumentProtocol()) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      if (inFlight) return;

      const controller = new AbortController();
      inFlight = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 4500);

      try {
        const response = await fetch(endpoint, {
          method: "GET",
          cache: "no-store",
          mode: "cors",
          credentials: "omit",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (mounted) setConnected(false);
          return;
        }
        const payload: unknown = await response.json();
        if (!mounted) return;
        if (!validateLiveTelemetryPayload(payload, sealedRef.current)) {
          console.warn("Telemetry rejected by public-safety validation");
          setConnected(false);
          return;
        }
        setTelemetry(prev =>
          mergeLiveTelemetrySnapshot(prev, payload, Date.now(), {
            sealedIds: sealedRef.current,
          }),
        );
        setConnected(true);
      } catch {
        if (mounted) {
          setConnected(false);
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (inFlight === controller) {
          inFlight = null;
        }
      }
    };

    const handleVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void pollOnce();
      }
    };

    void pollOnce();
    const intervalId = window.setInterval(() => {
      void pollOnce();
    }, LIVE_TELEMETRY_POLL_MS);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      mounted = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (inFlight) {
        inFlight.abort();
        inFlight = null;
      }
    };
  }, [endpoint]);

  return {
    telemetry,
    endpointConfigured: Boolean(endpoint),
    connected,
  };
}
