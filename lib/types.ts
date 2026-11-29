export type StoryItem = {
  year: string;
  title: string;
  text: string;
};

export type GiftAccount = {
  bank?: string;
  account_number?: string;
  account_name?: string;
};

export type GiftInfo = GiftAccount & {
  accounts?: GiftAccount[];
  recipient_name?: string;
  shipping_address?: string;
};

export type InvitationTemplate = {
  id: string;
  slug: string;
  name: string;
  theme: Record<string, string>;
};

export type AdminRole = "sales" | "owner";

export type PlanTier = "3_months" | "6_months" | "12_months" | "lifetime" | "custom";

export type MediaVisibility = "private" | "public";

export type MediaAssetStatus = "draft" | "published" | "orphaned" | "deleted";

export type CustomerWorkStatus =
  | "new"
  | "in_progress"
  | "review"
  | "published"
  | "completed"
  | "cancelled";

export type CustomerPaymentStatus = "unpaid" | "dp" | "paid" | "refunded";

export type InvitationLifecycleStage = "draft" | "published" | "unpublished" | "archived";

export type Customer = {
  id: string;
  full_name: string;
  whatsapp_phone: string;
  email: string | null;
  notes: string;
  order_date?: string;
  work_status?: CustomerWorkStatus;
  ordered_template_slug?: string | null;
  package_tier?: PlanTier;
  payment_status?: CustomerPaymentStatus;
  created_at: string;
  updated_at: string;
};

export type InvitationMediaAsset = {
  id: string;
  invitation_id: string;
  slot:
    | "cover"
    | "profile"
    | "bride_photo"
    | "groom_photo"
    | "story_image"
    | "gallery"
    | "music"
    | "opening_video";
  kind: "photos" | "audio" | "video";
  visibility: MediaVisibility;
  r2_bucket: string;
  r2_key: string;
  content_type: string;
  size_bytes: number;
  sha256: string | null;
  status: MediaAssetStatus;
  created_at: string;
  updated_at: string;
};

export type InvitationRevision = {
  id: string;
  invitation_id: string;
  revision_number: number;
  snapshot: Record<string, unknown>;
  change_note: string;
  actor_id: string | null;
  created_at: string;
};

export type AdminAuditLog = {
  id: number;
  actor_id: string | null;
  actor_role: AdminRole | "system";
  action: string;
  entity_type: "auth" | "template" | "customer" | "invitation" | "media" | "dashboard_key" | "rsvp";
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type Invitation = {
  id: string;
  slug: string;
  status: "draft" | "published" | "archived";
  lifecycle_stage?: InvitationLifecycleStage;
  slug_locked?: boolean;
  customer_id?: string | null;
  is_legacy_protected?: boolean;
  migrated_from_legacy_at?: string | null;
  plan_tier?: PlanTier;
  published_at?: string | null;
  expires_at?: string | null;
  current_revision?: number;
  working_draft?: Record<string, any> | null;
  working_draft_updated_at?: string | null;
  archived_at?: string | null;
  bride_name: string;
  bride_short_name: string;
  bride_parents: string;
  bride_photo_path: string | null;
  groom_name: string;
  groom_short_name: string;
  groom_parents: string;
  groom_photo_path: string | null;
  event_date: string;
  ceremony_time: string;
  reception_time: string;
  venue_name: string;
  venue_address: string;
  maps_url: string | null;
  opening_text: string;
  quote_text: string;
  quote_source: string;
  story: StoryItem[];
  story_image_path: string | null;
  cover_path: string;
  profile_path: string | null;
  gallery_paths: string[];
  music_path: string | null;
  gift_info: GiftInfo;
  theme_overrides: Record<string, any>;
  closing_text: string;
  closing_greeting: string;
  template: InvitationTemplate;
};

export type Greeting = {
  id: string;
  guest_name: string;
  message: string;
  attendance: "attending" | "not_attending" | "unsure" | null;
  created_at: string;
};

export type GuestRSVP = {
  id: string;
  invitation_id?: string;
  guest_name: string;
  attendance: "attending" | "not_attending" | "unsure";
  guest_count: number;
  message?: string;
  created_at: string;
};

