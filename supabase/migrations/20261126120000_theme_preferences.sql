-- Theme and accent choices for signed-in cross-device sync.
-- Apply before enabling the Appearance sync in a deployment that uses Supabase.

alter table public.user_preferences
  add column if not exists theme text,
  add column if not exists accent text;

alter table public.user_preferences
  drop constraint if exists user_preferences_theme_check,
  add constraint user_preferences_theme_check
    check (
      theme is null
      or theme in ('system', 'light', 'dark', 'amoled', 'midnight', 'nord', 'forest', 'mocha', 'paper')
    );

alter table public.user_preferences
  drop constraint if exists user_preferences_accent_check,
  add constraint user_preferences_accent_check
    check (
      accent is null
      or accent in ('neutral', 'blue', 'purple', 'green', 'cyan', 'amber', 'rose')
    );
