-- Quizom Phase 1 - Migration 000006: Storage buckets & policies (private buckets with size/MIME constraints)
-- Rollback note: Remove storage policies and delete buckets 'avatars' and 'question_images'.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', false, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp']),
  ('question_images', 'question_images', false, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY quizom_storage_select ON storage.objects FOR SELECT TO authenticated
  USING (
    (bucket_id = 'avatars' AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR public.is_super_admin()))
    OR
    (bucket_id = 'question_images' AND public.is_active_user())
  );

CREATE POLICY quizom_storage_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text AND public.is_active_user())
    OR
    (bucket_id = 'question_images' AND public.has_admin_scope('content'))
  );

CREATE POLICY quizom_storage_delete ON storage.objects FOR DELETE TO authenticated
  USING (
    (bucket_id = 'avatars' AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR public.is_super_admin()))
    OR
    (bucket_id = 'question_images' AND public.has_admin_scope('content'))
  );
