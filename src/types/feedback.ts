export type FeedbackCategory = "bug" | "suggestion" | "theater_request" | "other";
export type FeedbackStatus = "new" | "reviewed" | "resolved";
export type DeviceType = "mobile" | "tablet" | "desktop";

export interface FeedbackItem {
  id: string;
  category: FeedbackCategory;
  auditoriumCode: string | null;
  seatCode: string | null;
  rating: number | null;
  message: string;
  contact: string | null;
  userAgent: string | null;
  status: FeedbackStatus;
  createdAt: string;
}

export interface VisitRecord {
  id: string;
  path: string;
  auditoriumCode: string | null;
  deviceType: DeviceType;
  referrer: string | null;
  visitorHash: string | null;
  createdAt: string;
}

export interface DailyVisitPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. 12/12
  visits: number;
  uniqueVisitors: number;
}

export interface AdminOverview {
  storageMode: "supabase" | "local";
  missingServiceKey: boolean;
  usingDefaultPassword: boolean;
  stats: {
    totalVisits: number;
    todayVisits: number;
    uniqueToday: number;
    visits7d: number;
    unique7d: number;
    deviceBreakdown: Record<DeviceType, number>;
    topAuditoriums: { code: string; count: number }[];
    theaterClicks: { code: string; count: number }[];
    mobile3dOpens: number;
    shareClicks: number;
    pwaInstalls: number;
    pwaOpens: number;
    dailySeries: DailyVisitPoint[];
    recentVisits: VisitRecord[];
  };
  feedback: {
    items: FeedbackItem[];
    counts: Record<FeedbackStatus | "all", number>;
  };
}
