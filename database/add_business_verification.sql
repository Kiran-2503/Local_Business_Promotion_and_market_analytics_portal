-- Add business verification columns (geotag photo & shop license)
-- Run this in Supabase SQL Editor.

alter table public.businesses
  add column if not exists geotag_photo_url text,
  add column if not exists license_number text,
  add column if not exists license_doc_url text;
