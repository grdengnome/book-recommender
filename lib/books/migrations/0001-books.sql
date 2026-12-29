-- The books side of the database (docs/engineering/book-index-design.md, Part 5; decision 6.33).
-- Everything lives in its own schema, "catalog". Reader data will get a separate one, so each login
-- can be given exactly the side it needs. An unknown fact is null, never a guess or a placeholder.
create schema catalog;

-- Our own ID for every book there has ever been, kept apart from what we know about it. Readers'
-- history will point here, so a row is never deleted: a book that turned out to be another one points
-- to it. This table, external_ids and hidden_covers hold what no source file could give back, so a
-- rebuild starts by restoring them.
create table catalog.book_ids (
  id uuid primary key,
  merged_into uuid references catalog.book_ids (id),
  check (merged_into <> id)
);
create index book_ids_merged_into on catalog.book_ids (merged_into) where merged_into is not null;

-- Every ID other catalogs use for a book. One outside ID can only ever belong to one of ours. Taking a
-- source out removes its IDs from here, and ours stay.
create table catalog.external_ids (
  source text not null check (source in ('openlibrary', 'hardcover')),
  external_id text not null check (external_id <> ''),
  book_id uuid not null references catalog.book_ids (id),
  primary key (source, external_id)
);
create index external_ids_book on catalog.external_ids (book_id);

-- The kill switch: a cover listed here is never shown, on any book, however often it's saved again.
create table catalog.hidden_covers (
  source text not null check (source in ('openlibrary', 'hardcover')),
  source_ref text not null,
  reason text not null check (reason in ('taken down', 'stand-in')),
  hidden_at timestamptz not null default now(),
  primary key (source, source_ref)
);

-- One row per book as readers think of it. "sources" says where each filled column came from:
-- {"description": {"source": "hardcover"}, "audience": {"source": "ours", "unsure": true}}
create table catalog.works (
  id uuid primary key references catalog.book_ids (id),
  status text not null check (status in ('complete', 'thin', 'needs_review', 'withdrawn')),
  title text not null check (title <> ''),
  -- Normalised title and author surname, to spot two records of one book. Not unique: two different
  -- books can share both, so a match is checked, never merged automatically.
  match_key text not null,
  description text,
  first_published_year int check (first_published_year between -3000 and 2100),
  original_title text,
  other_titles text[],
  -- Three-letter codes, as Open Library uses ("eng", "swe").
  original_language text check (original_language ~ '^[a-z]{3}$'),
  category text check (category in ('fiction', 'nonfiction')),
  form text check (form in ('novel', 'novella', 'stories', 'essays', 'memoir', 'narrative-nonfiction', 'poetry', 'graphic-novel', 'play', 'other')),
  audience text check (audience in ('adult', 'young-adult', 'children')),
  series_name text,
  series_position numeric,
  -- Hidden fame signal (6.25). Never shown to the model or a reader.
  edition_count int check (edition_count >= 0),
  sources jsonb not null default '{}',
  default_edition_id uuid,
  default_cover_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index works_match_key on catalog.works (match_key);

create table catalog.authors (
  id uuid primary key,
  name text not null check (name <> '')
);

create table catalog.work_authors (
  work_id uuid not null references catalog.works (id) on delete cascade,
  author_id uuid not null references catalog.authors (id),
  position int not null check (position >= 0),
  source text not null check (source in ('openlibrary', 'hardcover')),
  primary key (work_id, author_id)
);
create index work_authors_author on catalog.work_authors (author_id);

-- One published version of a book. Pages, ISBN and cover belong here, not to the book. Two books can
-- share an edition (an omnibus), so each has its own row for it.
create table catalog.editions (
  id uuid primary key,
  work_id uuid not null references catalog.works (id) on delete cascade,
  source text not null check (source in ('openlibrary', 'hardcover')),
  format text,
  pages int check (pages between 1 and 10000),
  published_year int check (published_year between 1400 and 2100),
  publisher text,
  language text check (language ~ '^[a-z]{3}$'),
  isbn13 text check (isbn13 ~ '^[0-9]{13}$'),
  translator text
);
create index editions_work on catalog.editions (work_id);
alter table catalog.works add foreign key (default_edition_id) references catalog.editions (id) on delete set null;

-- What each source sent, untouched, so the clean view can be rebuilt without asking again.
create table catalog.source_records (
  source text not null check (source in ('openlibrary', 'hardcover')),
  external_id text not null check (external_id <> ''),
  fetched_at timestamptz not null,
  data jsonb not null,
  primary key (source, external_id)
);

-- Catalog labels as the source words them: subjects, genres and Hardcover's moods. Our own tags
-- are separate, below.
create table catalog.work_labels (
  work_id uuid not null references catalog.works (id) on delete cascade,
  kind text not null check (kind in ('subject', 'genre', 'mood')),
  name text not null check (name <> ''),
  source text not null check (source in ('openlibrary', 'hardcover', 'ours')),
  primary key (work_id, kind, name, source)
);

-- The record of a cover: where it is and what we may do with it. Never the image itself.
create table catalog.covers (
  id bigint generated always as identity primary key,
  work_id uuid not null references catalog.works (id) on delete cascade,
  edition_id uuid references catalog.editions (id) on delete set null,
  -- So one publisher's covers can all be hidden at once (6.23).
  publisher text,
  source text not null check (source in ('openlibrary', 'hardcover')),
  source_ref text not null,
  url text not null check (url like 'https://%'),
  width int check (width > 0),
  height int check (height > 0),
  terms text not null check (terms <> ''),
  -- Set once someone or something has checked it's a real cover. A stand-in goes in hidden_covers.
  checked_real boolean not null default false,
  fetched_at timestamptz not null default now(),
  unique (work_id, source, source_ref)
);
alter table catalog.works add foreign key (default_cover_id) references catalog.covers (id) on delete set null;

-- One AI pass over one book: its tags and summary, and exactly what made them. Retagging adds a
-- set and moves "current"; the old one stays.
create table catalog.tag_sets (
  id bigint generated always as identity primary key,
  work_id uuid not null references catalog.works (id) on delete cascade,
  model text not null,
  tagger text not null,
  vocabulary text not null,
  made_from text[] not null check (cardinality(made_from) > 0 and made_from <@ array['openlibrary', 'hardcover']),
  summary text,
  -- Set when the summary slipped twice (lib/tags/tagBook.ts): the tags are fine, the summary isn't used.
  summary_problem text,
  no_tag_fits text[] not null default '{}',
  thin boolean not null,
  is_current boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index tag_sets_one_current on catalog.tag_sets (work_id) where is_current;
create index tag_sets_work on catalog.tag_sets (work_id);

create table catalog.work_tags (
  set_id bigint not null references catalog.tag_sets (id) on delete cascade,
  trait text not null check (trait in ('mood', 'pace', 'focus', 'style', 'ideas', 'ending')),
  tag text not null check (tag <> ''),
  strength text check (strength in ('strong', 'clear', 'hint')),
  primary key (set_id, trait, tag),
  -- Every mood has a strength, and nothing else does (6.32).
  check ((trait = 'mood') = (strength is not null))
);
