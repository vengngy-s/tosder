create schema app;
create type trip_visibility as enum ('private','invite_only','public');
create type member_role as enum ('editor','viewer');
create type invitation_kind as enum ('email','link');
create type invitation_status as enum ('pending','accepted','declined','revoked');
create type item_category as enum ('attraction','restaurant','accommodation','transportation','shopping','entertainment','outdoor','other');
create type media_kind as enum ('photo','document');
create type split_method as enum ('none','equal','custom');
create type sync_status as enum ('applied','conflict','rejected');

-- People. users.id is the Neon Auth user id. Rows are kept when someone leaves, so shared expenses stay correct.
create table users (id uuid primary key, created_at timestamptz not null default now(), deleted_at timestamptz);
create table user_profiles (
  user_id uuid primary key references users on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  bio text check (char_length(bio) <= 500), avatar_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table user_preferences (
  user_id uuid primary key references users on delete cascade, currency char(3) not null default 'USD',
  notify_messages boolean not null default true, notify_trip_changes boolean not null default true, notify_expenses boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

-- Trips. owner_id is the only source of ownership; trip_members holds everyone else.
create table trips (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references users on delete restrict,
  title text not null check (char_length(title) between 1 and 120), description text check (char_length(description) <= 4000),
  country_code char(2), cover_media_id uuid, start_date date, end_date date, visibility trip_visibility not null default 'private',
  published_at timestamptz, currency char(3) not null default 'USD', version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  constraint trips_dates_ordered check (end_date >= start_date));
create index on trips (owner_id, start_date);
create index on trips (published_at desc) where visibility = 'public' and deleted_at is null;
create table trip_members (
  trip_id uuid not null references trips on delete cascade, user_id uuid not null references users on delete restrict,
  role member_role not null default 'editor', joined_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (trip_id, user_id));
create index on trip_members (user_id);
create table trip_invitations (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade,
  invited_by uuid not null references users on delete restrict, kind invitation_kind not null, email text, role member_role not null default 'editor',
  token_hash text not null unique, status invitation_status not null default 'pending', expires_at timestamptz not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check ((kind = 'email') = (email is not null)));
create index on trip_invitations (trip_id);
create unique index on trip_invitations (trip_id, lower(email)) where status = 'pending' and email is not null;
create table destinations (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade,
  name text not null check (char_length(name) between 1 and 160), description text, country_code char(2), address text,
  latitude double precision check (latitude between -90 and 90), longitude double precision check (longitude between -180 and 180),
  position int not null default 0, version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  unique (id, trip_id), check ((latitude is null) = (longitude is null)));
create index on destinations (trip_id, position);

-- Schedule: one itinerary per trip day. Composite keys keep an item, its day and its destination in the same trip.
create table itineraries (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade, day date not null, title text, notes text,
  version int not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  unique (id, trip_id));
create unique index on itineraries (trip_id, day) where deleted_at is null;
create table itinerary_items (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null, itinerary_id uuid not null, destination_id uuid,
  category item_category not null default 'other', title text not null check (char_length(title) between 1 and 160),
  description text, notes text, location text, start_time time, end_time time, position int not null default 0,
  created_by uuid references users on delete set null, version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  constraint item_day_same_trip foreign key (itinerary_id, trip_id) references itineraries (id, trip_id) on delete cascade,
  constraint item_destination_same_trip foreign key (destination_id, trip_id) references destinations (id, trip_id) on delete set null (destination_id));
create index on itinerary_items (itinerary_id, position);
create index on itinerary_items (trip_id, updated_at);
create table activities (item_id uuid primary key references itinerary_items on delete cascade, booking_reference text, website_url text, phone text, estimated_cost numeric(14,2));
create table accommodations (item_id uuid primary key references itinerary_items on delete cascade, check_in_at timestamptz, check_out_at timestamptz, booking_reference text, website_url text, phone text, check (check_out_at >= check_in_at));
create table transportation (item_id uuid primary key references itinerary_items on delete cascade, mode text not null, carrier text, service_number text, from_place text, to_place text, departs_at timestamptz, arrives_at timestamptz, booking_reference text, check (arrives_at >= departs_at));

-- Money. A category without a trip is built in; a budget without a category is the trip total.
create table expense_categories (id uuid primary key default gen_random_uuid(), trip_id uuid references trips on delete cascade, slug text not null, name text not null, created_at timestamptz not null default now(), unique nulls not distinct (trip_id, slug));
create table budgets (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade, category_id uuid references expense_categories on delete cascade,
  amount numeric(14,2) not null check (amount >= 0), currency char(3) not null default 'USD', version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz, unique nulls not distinct (trip_id, category_id));
create table expenses (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade,
  category_id uuid references expense_categories on delete set null, item_id uuid references itinerary_items on delete set null,
  description text not null check (char_length(description) between 1 and 200), amount numeric(14,2) not null check (amount > 0), currency char(3) not null default 'USD',
  paid_on date not null, split_method split_method not null default 'none', created_by uuid not null references users on delete restrict, version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);
create index on expenses (trip_id, paid_on);
create table expense_contributions (
  expense_id uuid not null references expenses on delete cascade, user_id uuid not null references users on delete restrict,
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0), owed_amount numeric(14,2) not null default 0 check (owed_amount >= 0), primary key (expense_id, user_id));
create index on expense_contributions (user_id);

-- Media, messages, notifications, sync and history.
create table trip_media (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade, item_id uuid references itinerary_items on delete set null,
  destination_id uuid references destinations on delete set null, uploaded_by uuid references users on delete set null, kind media_kind not null, storage_key text not null unique,
  file_name text, content_type text, bytes bigint, width int, height int, caption text, is_public boolean not null default false,
  created_at timestamptz not null default now(), deleted_at timestamptz, constraint documents_private check (not (kind = 'document' and is_public)));
create index on trip_media (trip_id, created_at);
alter table trips add foreign key (cover_media_id) references trip_media on delete set null;
create table messages (id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade, sender_id uuid not null references users on delete restrict, body text not null check (char_length(body) between 1 and 4000), created_at timestamptz not null default now(), deleted_at timestamptz);
create index on messages (trip_id, created_at desc);
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade, trip_id uuid references trips on delete cascade, actor_id uuid references users on delete set null, type text not null, data jsonb not null default '{}', read_at timestamptz, created_at timestamptz not null default now());
create index on notifications (user_id, created_at desc);
create table sync_operations (id uuid primary key, user_id uuid not null references users on delete cascade, trip_id uuid references trips on delete cascade, entity text not null, entity_id uuid not null, status sync_status not null, result jsonb, processed_at timestamptz not null default now());
create index on sync_operations (user_id, processed_at);
create table trip_activity_log (id uuid primary key default gen_random_uuid(), trip_id uuid not null references trips on delete cascade, actor_id uuid references users on delete set null, action text not null, entity text not null, entity_id uuid, summary text, created_at timestamptz not null default now());
create index on trip_activity_log (trip_id, created_at desc);

insert into expense_categories (slug, name) values ('accommodation','Accommodation'),('transportation','Transportation'),('food','Food & drinks'),('activities','Activities'),('shopping','Shopping'),('entertainment','Entertainment'),('fees','Visas & fees'),('other','Other');
