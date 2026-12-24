import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchHolidaysRange } from "@/lib/holidays/fetchHolidays";
import { SIL_ANNUAL_ALLOTMENT } from "@/lib/employee-sil-display";

interface UseEmployeeDataOptions {
  employeeId: string | null;
  enabled?: boolean;
}

/**
 * Shared hook for fetching employee leave credits with caching
 * Prevents duplicate API calls across multiple components
 */
type SilCreditsCacheEntry = {
  silCredits: number;
  silAnnualAllotment: number;
  timestamp: number;
};

export function useEmployeeLeaveCredits({
  employeeId,
  enabled = true,
}: UseEmployeeDataOptions) {
  const [silCredits, setSilCredits] = useState<number | null>(null);
  const [silAnnualAllotment, setSilAnnualAllotment] =
    useState<number>(SIL_ANNUAL_ALLOTMENT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const cacheRef = useRef<Record<string, SilCreditsCacheEntry>>({});
  const CACHE_DURATION = 60000; // 1 minute cache

  const fetchCredits = useCallback(async () => {
    if (!employeeId || !enabled) {
      setLoading(false);
      return;
    }

    // Check cache first
    const cached = cacheRef.current[employeeId];
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      setSilCredits(cached.silCredits);
      setSilAnnualAllotment(cached.silAnnualAllotment);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(
        `/api/employee-portal/sil-credits?employee_id=${encodeURIComponent(employeeId)}`
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || "Failed to load SIL credits");
      }

      const credits = Number(payload.sil_credits ?? 0);
      const allotment = Number(payload.sil_annual_allotment ?? SIL_ANNUAL_ALLOTMENT);

      cacheRef.current[employeeId] = {
        silCredits: Number.isFinite(credits) ? credits : 0,
        silAnnualAllotment: Number.isFinite(allotment)
          ? allotment
          : SIL_ANNUAL_ALLOTMENT,
        timestamp: Date.now(),
      };

      setSilCredits(cacheRef.current[employeeId].silCredits);
      setSilAnnualAllotment(cacheRef.current[employeeId].silAnnualAllotment);
      setError(null);
    } catch (err) {
      console.error("Error fetching SIL credits:", err);
      setError(err as Error);
      setSilCredits(null);
    } finally {
      setLoading(false);
    }
  }, [employeeId, enabled]);

  useEffect(() => {
    fetchCredits();
  }, [fetchCredits]);

  return {
    silCredits,
    silAnnualAllotment,
    loading,
    error,
    // Asked for on purpose (after filing or cancelling), so skip the one-minute cache.
    refetch: () => {
      cacheRef.current = {};
      return fetchCredits();
    },
  };
}

/**
 * Shared hook for fetching holidays with caching
 */
export function useHolidays(startDate: string, endDate: string) {
  const supabase = createClient();
  const [holidays, setHolidays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const cacheRef = useRef<{
    [key: string]: { data: any[]; timestamp: number };
  }>({});
  const CACHE_DURATION = 300000; // 5 minutes cache for holidays

  useEffect(() => {
    const cacheKey = `${startDate}-${endDate}`;
    const cached = cacheRef.current[cacheKey];

    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      setHolidays(cached.data);
      setLoading(false);
      return;
    }

    const fetchHolidays = async () => {
      try {
        setLoading(true);
        const formattedHolidays = await fetchHolidaysRange(supabase as any, {
          start: startDate,
          end: endDate,
          lookbackDays: 0,
        });

        cacheRef.current[cacheKey] = {
          data: formattedHolidays,
          timestamp: Date.now(),
        };

        setHolidays(formattedHolidays);
      } catch (err) {
        console.error("Error fetching holidays:", err);
        setHolidays([]);
      } finally {
        setLoading(false);
      }
    };

    fetchHolidays();
  }, [startDate, endDate, supabase]);

  return { holidays, loading };
}