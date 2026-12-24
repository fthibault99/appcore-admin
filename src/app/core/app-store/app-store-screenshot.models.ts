export const APP_STORE_SCREENSHOT_BATCH_PARAM = 'appStoreScreenshotBatch';

export type ScreenshotBatchState =
  'PENDING_APPROVAL' | 'APPROVED' | 'UNCERTAIN' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export type ScreenshotItemState =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'RESERVED'
  | 'UPLOADING'
  | 'UPLOAD_REPORTED'
  | 'PROCESSING'
  | 'READY'
  | 'PLACED'
  | 'FAILED'
  | 'UNCERTAIN'
  | 'CANCELLED';

export interface ScreenshotFile {
  fileName: string;
  fileSize: number;
  mimeType: string;
  width: number;
  height: number;
  sha256: string;
  assetId: string | null;
}

export interface ScreenshotSelection {
  locale: string;
  placementGroup: string;
  files: ScreenshotFile[];
  replacementPositions?: number[];
}

export interface ScreenshotPlacement {
  id: string;
  locale: string;
  group: string;
  type: string;
  assetId: string;
}

export interface ScreenshotSnapshot {
  locales: { id: string; locale: string }[];
  placements: ScreenshotPlacement[];
}

export interface ScreenshotReview {
  locale: string;
  placementGroup: string;
  before: ScreenshotPlacement[];
  desired: ScreenshotFile[];
  removals: ScreenshotPlacement[];
  additionPositions: number[];
  orderChange: boolean;
  replacementPositions?: number[];
}

export interface ScreenshotItem {
  id: string;
  selection: number;
  position: number;
  assetId: string | null;
  placementId: string | null;
  state: ScreenshotItemState;
  error: string | null;
  uploadReportedAt: string | null;
}

export interface ScreenshotMutation {
  operation: 'CREATE' | 'DELETE' | 'ORDER';
  selection: number;
  itemId: string | null;
  target: string | null;
  order: string[];
}

export interface ScreenshotBatch {
  id: string;
  owner: string;
  manifestHash: string;
  planHash: string;
  manifest: {
    appId: string;
    versionId: string;
    customProductPageId?: string;
    customProductPageName?: string;
    selections: ScreenshotSelection[];
  };
  snapshot: ScreenshotSnapshot;
  progress: {
    items: ScreenshotItem[];
    expected: ScreenshotPlacement[];
    pending: ScreenshotMutation | null;
    error: string | null;
  };
  state: ScreenshotBatchState;
  approvedBy: string | null;
  createdAt: string;
  expiresAt: string;
  archived?: boolean;
  review: ScreenshotReview[];
  progression: Partial<Record<ScreenshotItemState, number>>;
}

export interface ScreenshotReconciliationReview {
  observed: ScreenshotSnapshot;
  observedHash: string;
}
