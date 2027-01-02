import type { BusinessVertical, PlanTier } from '../types';

export type LandingEventType =
  | 'page_view'
  | 'mission_open'
  | 'plan_click'
  | 'vertical_click'
  | 'trial_open'
  | 'whatsapp_lead';

interface LandingEventPayload {
  type: LandingEventType;
  device: 'mobile' | 'desktop';
  isNewDaily?: boolean;
  vertical?: BusinessVertical;
  plan?: PlanTier;
  nombre?: string;
  negocio?: string;
  diasPrueba?: number;
}

const SESSION_VIEW_KEY = 'apptiendo_landing_viewed_v1';
const DAILY_UNIQUE_KEY = 'apptiendo_landing_unique_day_v1';

function detectDevice(): 'mobile' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  return window.innerWidth <= 768 ? 'mobile' : 'desktop';
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sendBeaconSafe(payload: LandingEventPayload): void {
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      const queued = navigator.sendBeacon('/api/analytics/event', blob);
      if (queued) return;
    }
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt UX
  }
}

export function trackLandingPageView(): void {
  if (typeof window === 'undefined') return;
  try {
    if (sessionStorage.getItem(SESSION_VIEW_KEY) === '1') return;
    sessionStorage.setItem(SESSION_VIEW_KEY, '1');
  } catch {
    // Proceed if storage is blocked
  }

  let isNewDaily = true;
  try {
    const today = getTodayKey();
    const prev = localStorage.getItem(DAILY_UNIQUE_KEY);
    if (prev === today) {
      isNewDaily = false;
    } else {
      localStorage.setItem(DAILY_UNIQUE_KEY, today);
    }
  } catch {
    isNewDaily = true;
  }

  sendBeaconSafe({
    type: 'page_view',
    device: detectDevice(),
    isNewDaily,
  });
}

export function trackLandingEvent(
  type: Exclude<LandingEventType, 'page_view'>,
  extra?: {
    vertical?: BusinessVertical;
    plan?: PlanTier;
    nombre?: string;
    negocio?: string;
    diasPrueba?: number;
  }
): void {
  sendBeaconSafe({
    type,
    device: detectDevice(),
    ...extra,
  });
}
