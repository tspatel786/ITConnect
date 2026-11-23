-- Migration 004: Storage Buckets and Policies
-- Sets up Supabase Storage buckets for avatars, org-logos, message-attachments, and meeting-recordings.

-- ============================================================================
-- 1. CREATE STORAGE BUCKETS
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp']),
  ('org-logos', 'org-logos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']),
  ('message-attachments', 'message-attachments', false, 52428800, NULL),
  ('meeting-recordings', 'meeting-recordings', false, 524288000, ARRAY['video/mp4', 'video/webm', 'audio/mp3', 'audio/webm'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================================
-- 2. AVATARS STORAGE POLICIES
-- ============================================================================

CREATE POLICY "Avatar images are publicly accessible"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload their own avatar"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can update their own avatar"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'avatars' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can delete their own avatar"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'avatars' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 3. ORG-LOGOS STORAGE POLICIES
-- ============================================================================

CREATE POLICY "Org logos are publicly accessible"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'org-logos');

CREATE POLICY "Org admins can upload org logos"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'org-logos' AND
    auth.role() = 'authenticated'
  );

CREATE POLICY "Org admins can update org logos"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'org-logos' AND
    auth.role() = 'authenticated'
  );

CREATE POLICY "Org admins can delete org logos"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'org-logos' AND
    auth.role() = 'authenticated'
  );

-- ============================================================================
-- 4. MESSAGE-ATTACHMENTS STORAGE POLICIES
-- ============================================================================

CREATE POLICY "Members can read message attachments"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'message-attachments' AND
    auth.role() = 'authenticated'
  );

CREATE POLICY "Workspace members can upload message attachments"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'message-attachments' AND
    auth.role() = 'authenticated'
  );

CREATE POLICY "Users can update their message attachments"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'message-attachments' AND
    (owner = auth.uid() OR auth.role() = 'authenticated')
  );

CREATE POLICY "Users can delete their message attachments"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'message-attachments' AND
    (owner = auth.uid() OR auth.role() = 'authenticated')
  );

-- ============================================================================
-- 5. MEETING-RECORDINGS STORAGE POLICIES
-- ============================================================================

CREATE POLICY "Meeting participants can view recordings"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'meeting-recordings' AND
    auth.role() = 'authenticated'
  );

CREATE POLICY "Meeting hosts can upload recordings"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'meeting-recordings' AND
    auth.role() = 'authenticated'
  );

CREATE POLICY "Meeting hosts can update recordings"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'meeting-recordings' AND
    auth.role() = 'authenticated'
  );

CREATE POLICY "Meeting hosts can delete recordings"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'meeting-recordings' AND
    auth.role() = 'authenticated'
  );
