export const APP_STORE_APPROVAL_PARAM = 'appStoreApproval';

export function appStoreApprovalId(value: string | null | undefined): string | null {
  return value && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) ? value : null;
}

export interface AppStoreEventApprovalSummary {
  id: string;
  tool:
    | 'create_app_event'
    | 'update_app_event'
    | 'upsert_app_event_localizations'
    | 'update_app_metadata'
    | 'prepare_in_app_product_version'
    | 'upsert_in_app_product_localizations';
  appId: string;
  subject: string;
  clientId: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'STALE' | 'EXPIRED' | 'CONSUMED';
  createdAt: string;
  requestExpiresAt: string;
  approvalExpiresAt: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface AppStoreEventApprovalDetail {
  request: AppStoreEventApprovalSummary;
  arguments: Record<string, unknown>;
  planHash: string;
  previewError: string | null;
  plan: {
    snapshot: Record<string, unknown>;
    commands: { method: string; path: string; body: unknown }[];
  } | null;
}
