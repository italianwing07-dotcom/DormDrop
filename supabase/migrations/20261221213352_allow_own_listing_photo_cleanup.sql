-- A targeted Storage delete must also be able to select the matching rows.
-- Match the existing upload/delete folder rule, never the whole public bucket.
drop policy if exists "Owners can select their listing images" on storage.objects;
create policy "Owners can select their listing images"
on storage.objects for select to authenticated
using (
  bucket_id = 'listing-images'
  and (select auth.uid())::text = (storage.foldername(name))[1]
);
