"use client";

import { useCallback, useState } from "react";
import { ApiError } from "./api";

export const useAction = () => {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const run = useCallback(async (work: () => Promise<void>): Promise<void> => {
    setPending(true);
    setError(null);
    try {
      await work();
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      if (cause.code === "NOT_AUTHENTICATED") window.location.reload();
      setError(cause);
    } finally {
      setPending(false);
    }
  }, []);

  return { pending, error, run, clearError: useCallback(() => setError(null), []) };
};
