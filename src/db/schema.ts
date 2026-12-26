import { sql } from "drizzle-orm";
import {
  bigint, boolean, char, check, date, doublePrecision, foreignKey, index, integer,
  jsonb, numeric, pgEnum, pgTable, primaryKey, text, time, timestamp, unique,
  uniqueIndex, uuid, type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const tripVisibility = pgEnum("trip_visibility", ["private", "invite_only", "public"]);
export const memberRole = pgEnum("member_role", ["editor", "viewer"]);
export const invitationKind = pgEnum("invitation_kind", ["email", "link"]);
export const invitationStatus = pgEnum("invitation_status", ["pending", "accepted", "declined", "revoked"]);
export const itemCategory = pgEnum("item_category", [
  "attraction", "restaurant", "accommodation", "transportation",
  "shopping", "entertainment", "outdoor", "other",
]);
export const mediaKind = pgEnum("media_kind", ["photo", "document"]);
export const splitMethod = pgEnum("split_method", ["none", "equal", "custom"]);
export const syncStatus = pgEnum("sync_status", ["applied", "conflict", "rejected"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
/** IDs may be supplied by the device, so offline records keep the same ID after syncing. */
const id = () => uuid("id").primaryKey().defaultRandom();
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });

/**
 * Columns for records that can be edited offline. A database trigger
 * (migration 0001) increments `version` and sets `updated_at` on each update.
 */
const syncable = () => ({
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

// ── People ──────────────────────────────────────────────────────────────

/** Rows are anonymised, never deleted, so shared expense history stays correct. */
export const users = pgTable("users", {
  id: id(),
  clerkId: text("clerk_id").notNull().unique(),
  email: text("email").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [index("users_email_idx").on(sql`lower(${t.email})`)]);

export const userProfiles = pgTable("user_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  bio: text("bio"),
  avatarUrl: text("avatar_url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  check("user_profiles_name_length", sql`char_length(${t.displayName}) between 1 and 80`),
  check("user_profiles_bio_length", sql`char_length(${t.bio}) <= 500`),
]);

export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  currency: char("currency", { length: 3 }).notNull().default("USD"),
  notifyMessages: boolean("notify_messages").notNull().default(true),
  notifyTripChanges: boolean("notify_trip_changes").notNull().default(true),
  notifyExpenses: boolean("notify_expenses").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ── Trips ───────────────────────────────────────────────────────────────

/** `ownerId` is the only source of ownership. `trip_members` holds everyone else. */
export const trips = pgTable("trips", {
  id: id(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  description: text("description"),
  countryCode: char("country_code", { length: 2 }),
  coverMediaId: uuid("cover_media_id").references((): AnyPgColumn => tripMedia.id, { onDelete: "set null" }),
  startDate: date("start_date"),
  endDate: date("end_date"),
  visibility: tripVisibility("visibility").notNull().default("private"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  currency: char("currency", { length: 3 }).notNull().default("USD"),
  ...syncable(),
}, (t) => [
  index("trips_owner_idx").on(t.ownerId, t.startDate),
  index("trips_public_idx").on(t.publishedAt.desc())
    .where(sql`${t.visibility} = 'public' and ${t.deletedAt} is null`),
  check("trips_title_length", sql`char_length(${t.title}) between 1 and 120`),
  check("trips_dates_ordered", sql`${t.endDate} >= ${t.startDate}`),
]);

export const tripMembers = pgTable("trip_members", {
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  role: memberRole("role").notNull().default("editor"),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: updatedAt(),
}, (t) => [
  primaryKey({ columns: [t.tripId, t.userId] }),
  index("trip_members_user_idx").on(t.userId),
]);

/** Only a hash of each invite token is stored. */
export const tripInvitations = pgTable("trip_invitations", {
  id: id(),
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  invitedBy: uuid("invited_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  kind: invitationKind("kind").notNull(),
  email: text("email"),
  role: memberRole("role").notNull().default("editor"),
  tokenHash: text("token_hash").notNull().unique(),
  status: invitationStatus("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index("trip_invitations_trip_idx").on(t.tripId),
  uniqueIndex("trip_invitations_pending_email_idx").on(t.tripId, sql`lower(${t.email})`)
    .where(sql`${t.status} = 'pending' and ${t.email} is not null`),
  check("trip_invitations_email_required", sql`(${t.kind} = 'email') = (${t.email} is not null)`),
]);

export const destinations = pgTable("destinations", {
  id: id(),
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  countryCode: char("country_code", { length: 2 }),
  address: text("address"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  position: integer("position").notNull().default(0),
  ...syncable(),
}, (t) => [
  index("destinations_trip_idx").on(t.tripId, t.position),
  index("destinations_country_idx").on(t.countryCode),
  check("destinations_name_length", sql`char_length(${t.name}) between 1 and 160`),
  check("destinations_coordinates", sql`
    (${t.latitude} is null) = (${t.longitude} is null)
    and coalesce(${t.latitude} between -90 and 90, true)
    and coalesce(${t.longitude} between -180 and 180, true)`),
]);

// ── Schedule ────────────────────────────────────────────────────────────

/** One row per trip day. */
export const itineraries = pgTable("itineraries", {
  id: id(),
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  day: date("day").notNull(),
  title: text("title"),
  notes: text("notes"),
  ...syncable(),
}, (t) => [
  unique("itineraries_id_trip_key").on(t.id, t.tripId),
  uniqueIndex("itineraries_trip_day_idx").on(t.tripId, t.day).where(sql`${t.deletedAt} is null`),
]);

export const itineraryItems = pgTable("itinerary_items", {
  id: id(),
  tripId: uuid("trip_id").notNull(),
  itineraryId: uuid("itinerary_id").notNull(),
  destinationId: uuid("destination_id").references(() => destinations.id, { onDelete: "set null" }),
  category: itemCategory("category").notNull().default("other"),
  title: text("title").notNull(),
  description: text("description"),
  notes: text("notes"),
  location: text("location"),
  startTime: time("start_time"),
  endTime: time("end_time"),
  position: integer("position").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  ...syncable(),
}, (t) => [
  // Guarantees that an item and its day always belong to the same trip.
  foreignKey({
    name: "itinerary_items_day_fk",
    columns: [t.itineraryId, t.tripId],
    foreignColumns: [itineraries.id, itineraries.tripId],
  }).onDelete("cascade"),
  index("itinerary_items_day_idx").on(t.itineraryId, t.position),
  index("itinerary_items_trip_idx").on(t.tripId, t.updatedAt),
  check("itinerary_items_title_length", sql`char_length(${t.title}) between 1 and 160`),
]);

const itemKey = () =>
  uuid("item_id").primaryKey().references(() => itineraryItems.id, { onDelete: "cascade" });

/** Extra details for attractions, restaurants, shopping and similar items. */
export const activities = pgTable("activities", {
  itemId: itemKey(),
  bookingReference: text("booking_reference"),
  websiteUrl: text("website_url"),
  phone: text("phone"),
  estimatedCost: money("estimated_cost"),
});

export const accommodations = pgTable("accommodations", {
  itemId: itemKey(),
  checkInAt: timestamp("check_in_at", { withTimezone: true }),
  checkOutAt: timestamp("check_out_at", { withTimezone: true }),
  bookingReference: text("booking_reference"),
  websiteUrl: text("website_url"),
  phone: text("phone"),
}, (t) => [check("accommodations_dates_ordered", sql`${t.checkOutAt} >= ${t.checkInAt}`)]);

export const transportation = pgTable("transportation", {
  itemId: itemKey(),
  mode: text("mode").notNull(),
  carrier: text("carrier"),
  serviceNumber: text("service_number"),
  fromPlace: text("from_place"),
  toPlace: text("to_place"),
  departsAt: timestamp("departs_at", { withTimezone: true }),
  arrivesAt: timestamp("arrives_at", { withTimezone: true }),
  bookingReference: text("booking_reference"),
}, (t) => [check("transportation_times_ordered", sql`${t.arrivesAt} >= ${t.departsAt}`)]);

// ── Money ───────────────────────────────────────────────────────────────

/** Built-in categories have no trip; a trip can add its own. */
export const expenseCategories = pgTable("expense_categories", {
  id: id(),
  tripId: uuid("trip_id").references(() => trips.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  createdAt: createdAt(),
}, (t) => [unique("expense_categories_trip_slug_key").on(t.tripId, t.slug).nullsNotDistinct()]);

/** A row without a category is the trip's total budget. */
export const budgets = pgTable("budgets", {
  id: id(),
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").references(() => expenseCategories.id, { onDelete: "cascade" }),
  amount: money("amount").notNull(),
  currency: char("currency", { length: 3 }).notNull().default("USD"),
  ...syncable(),
}, (t) => [
  unique("budgets_trip_category_key").on(t.tripId, t.categoryId).nullsNotDistinct(),
  check("budgets_amount_positive", sql`${t.amount} >= 0`),
]);

export const expenses = pgTable("expenses", {
  id: id(),
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").references(() => expenseCategories.id, { onDelete: "set null" }),
  itemId: uuid("item_id").references(() => itineraryItems.id, { onDelete: "set null" }),
  description: text("description").notNull(),
  amount: money("amount").notNull(),
  currency: char("currency", { length: 3 }).notNull().default("USD"),
  paidOn: date("paid_on").notNull(),
  splitMethod: splitMethod("split_method").notNull().default("none"),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  ...syncable(),
}, (t) => [
  index("expenses_trip_date_idx").on(t.tripId, t.paidOn),
  check("expenses_amount_positive", sql`${t.amount} > 0`),
  check("expenses_description_length", sql`char_length(${t.description}) between 1 and 200`),
]);

/**
 * What each person paid and what they owe. "Who owes whom" comes from
 * paid - owed. A deferred trigger (migration 0001) makes both columns
 * add up to the expense amount when the transaction commits.
 */
export const expenseContributions = pgTable("expense_contributions", {
  expenseId: uuid("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  paidAmount: money("paid_amount").notNull().default("0"),
  owedAmount: money("owed_amount").notNull().default("0"),
}, (t) => [
  primaryKey({ columns: [t.expenseId, t.userId] }),
  index("expense_contributions_user_idx").on(t.userId),
  check("expense_contributions_positive", sql`${t.paidAmount} >= 0 and ${t.owedAmount} >= 0`),
]);

// ── Media ───────────────────────────────────────────────────────────────

export const tripMedia = pgTable("trip_media", {
  id: id(),
  tripId: uuid("trip_id").notNull().references((): AnyPgColumn => trips.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").references(() => itineraryItems.id, { onDelete: "set null" }),
  destinationId: uuid("destination_id").references(() => destinations.id, { onDelete: "set null" }),
  uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
  kind: mediaKind("kind").notNull(),
  cloudinaryId: text("cloudinary_id").notNull().unique(),
  fileName: text("file_name"),
  format: text("format"),
  bytes: bigint("bytes", { mode: "number" }),
  width: integer("width"),
  height: integer("height"),
  caption: text("caption"),
  isPublic: boolean("is_public").notNull().default(false),
  createdAt: createdAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("trip_media_trip_idx").on(t.tripId, t.createdAt),
  check("trip_media_documents_private", sql`not (${t.kind} = 'document' and ${t.isPublic})`),
]);

// ── Communication ───────────────────────────────────────────────────────

export const messages = pgTable("messages", {
  id: id(),
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  body: text("body").notNull(),
  createdAt: createdAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("messages_trip_time_idx").on(t.tripId, t.createdAt.desc()),
  check("messages_body_length", sql`char_length(${t.body}) between 1 and 4000`),
]);

export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tripId: uuid("trip_id").references(() => trips.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  type: text("type").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  index("notifications_user_idx").on(t.userId, t.createdAt.desc()),
  index("notifications_unread_idx").on(t.userId).where(sql`${t.readAt} is null`),
]);

// ── Sync and history ────────────────────────────────────────────────────

/** The device creates the ID, so a retried change is recognised and not applied twice. */
export const syncOperations = pgTable("sync_operations", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tripId: uuid("trip_id").references(() => trips.id, { onDelete: "cascade" }),
  entity: text("entity").notNull(),
  entityId: uuid("entity_id").notNull(),
  status: syncStatus("status").notNull(),
  result: jsonb("result").$type<Record<string, unknown>>(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sync_operations_user_idx").on(t.userId, t.processedAt)]);

export const tripActivityLog = pgTable("trip_activity_log", {
  id: id(),
  tripId: uuid("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: uuid("entity_id"),
  summary: text("summary"),
  createdAt: createdAt(),
}, (t) => [index("trip_activity_log_trip_idx").on(t.tripId, t.createdAt.desc())]);
