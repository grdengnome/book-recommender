-- Who may do what. These are roles, not logins: no password is ever in the repo. When the real
-- database is connected, the app's login is given books_reader and the pipeline's books_writer.
-- Two warnings for Neon: a login made in its console can already read and write everything, so the
-- app's login must be made with SQL; and every migration must run as the same owner, over the direct
-- connection, or tables it adds won't get the default rules at the end of this file.
do $$ begin
  if not exists (select from pg_roles where rolname = 'books_reader') then create role books_reader nologin; end if;
  if not exists (select from pg_roles where rolname = 'books_writer') then create role books_writer nologin; end if;
end $$;

-- The app reads books and can change nothing.
grant usage on schema catalog to books_reader, books_writer;
grant select on all tables in schema catalog to books_reader;
-- The pipeline changes rows, never the structure.
grant select, insert, update, delete on all tables in schema catalog to books_writer;
-- Except the list of IDs, which nothing may ever delete from.
revoke delete on catalog.book_ids from books_writer;
grant usage on all sequences in schema catalog to books_writer;

-- Tables added later follow the same rule without anyone having to remember it.
alter default privileges in schema catalog grant select on tables to books_reader;
alter default privileges in schema catalog grant select, insert, update, delete on tables to books_writer;
alter default privileges in schema catalog grant usage on sequences to books_writer;
