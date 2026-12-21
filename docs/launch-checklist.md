# DormLoot launch checks

## Verified automatically

Run all three against the revision being released.

```bash
npm run lint     # 0 warnings
npm run build    # compiles, 18 routes
npm test         # includes signup, listing, messaging, moderation and Storage checks
```

What the tests actually prove:

- **Isolated Postgres, real policies.** `tests/database-launch.test.cjs` and
  `tests/permission-denials.test.cjs` load the real `supabase/schema.sql` plus
  the launch migration into pglite and exercise them. Covered: listing
  create/edit/sold/delete, saved listings, buyer and seller replies, unread
  markers, message timestamps, duplicate message IDs, conversation privacy,
  report privacy, moderator access, removal and restore, and a third unrelated
  account failing to read or modify other students' listings, conversations,
  reports, read state and photo objects.
- **Component behaviour.** Lost send responses, failed replies preserving the
  draft, incoming updates, unread badges, logout clearing private content,
  moderator confirmation, photo validation, HEIC conversion wiring, resizing,
  and the password-recovery form flow.

## Browser check against local fixtures

Follow [the fixture instructions](../tools/preview-fixtures/README.md) to run
the mobile seller and desktop buyer flow. It covers posting from a signed-out
request, preparing a large photo, the five-photo cap, saving an item, messaging,
reporting, restoring a listing, changing email visibility, marking sold, and
deleting a listing and its photos. Use the live checks below for delivery,
Realtime, and actual devices.

## Deployment checks

1. Apply migrations in chronological order for an existing project. The launch
   migration sets up policies, moderation, triggers, Realtime and storage limits.
   Public listing queries must use the explicit public column list before the
   seller email restriction goes live. Reverting to anonymous select-all queries
   will break browsing. Keep contact details out of public results.
2. Apply `20261221213352_allow_own_listing_photo_cleanup.sql` for owner-scoped
   access to photo objects, then `20261221214447_require_edu_for_new_accounts.sql`
   to enforce .edu registration at account creation. The signup rule leaves
   existing accounts untouched. If it ever interferes with registration,
   roll back only the new trigger with
   `drop trigger if exists dormloot_check_signup_email on auth.users;`.
3. Run `supabase/check-launch-readiness.sql`. It creates temporary test data
   inside a transaction and rolls it back without sending email.
4. In Supabase Authentication, use `https://www.dormloot.com` as the Site URL.
   Allow `https://www.dormloot.com/profile` for verification and
   `https://www.dormloot.com/reset-password` for recovery. Keep the confirmation
   link in the email templates. See [Supabase redirects](https://supabase.com/docs/guides/auth/redirect-urls).
5. Check [production email delivery](https://supabase.com/docs/guides/auth/auth-smtp).
   Verify a custom SMTP provider or email hook is active and a real school
   inbox outside the project team receives both emails.
6. Verify a confirmed moderator can access the report queue. Provision a new
   moderator only if needed. Check the listing-images bucket allows JPEG, PNG,
   WEBP and GIF up to 5 MB. Verify the photo disappears from Storage after deletion.
7. Check the Vercel deployment for the release commit. Verify both the home
   page and Browse against the production URL and use mobile navigation.
   Configure the two public Supabase environment variables for each deployment
   environment that needs to reach the backend.

## Live checks after deployment

Use two verified test accounts and a clearly labelled temporary listing. Remove
it afterwards; do not leave test items among real inventory.

1. **Recovery email, end to end.** Request a reset, open the real email, set a
   new password, sign out, sign in with it. Confirm the old password fails.
   Also try an expired link and a reused link.
2. **Phone, as the seller.** Post an item at Rose Hill or Lincoln Center with a
   real HEIC photo and a large JPEG. Check orientation. Confirm five photos are
   accepted, a sixth is refused clearly, and a file over 20 MB is rejected
   before upload. Check photo removal and reordering in Edit.
3. **Phone, as the buyer.** Find the item through Browse and a campus filter,
   save it, and send a message. Keep both inboxes open and confirm replies and
   unread badges update without refreshing. Disconnect and reconnect: the draft
   should survive a failed send, and retrying must not duplicate a delivered
   message.
4. **Ownership.** As the seller, edit the title and price, mark sold, mark
   available. Confirm Browse hides sold items until Include sold is ticked, and
   that the buyer cannot edit or delete the listing.
5. **Moderation.** Report the test listing as the buyer. The moderator account
   should see it under Profile, remove it, confirm it disappears from Browse and
   its public page, then restore it. Confirm an ordinary account sees nothing at
   `/admin/reports`.
6. **Cleanup.** Delete the test listing as its owner and confirm it leaves
   Browse, Profile and Saved listings. Check the old URL shows the unavailable
   state.

## Support inbox

`dormloot.support@gmail.com` is the published contact, shown on the Privacy,
Terms and Safety pages and in the removal notice on a moderated listing. Keep it
monitored once students are invited: account access, missing photos, failed
messages and takedown requests all arrive there. The Safety page states plainly
that reports are read by a student rather than a staffed support desk, so the
promise matches what you can actually provide.

## Real launch inventory

Collect 5 to 10 real available items before inviting the first group. Each owner
posts through their own verified account, with an accurate title, price or Free,
category, campus, condition and 1 to 5 photos. Keep room numbers out of public
descriptions; arrange pickup in messages.

Nothing should be published as inventory without an actual item and a willing
owner. Do not seed the marketplace with invented listings or accounts.

## Registration and contact

New accounts use any .edu address. Email verification confirms access to the
inbox. It does not establish enrollment at Fordham. Listings are for Rose Hill
and Lincoln Center. Sellers can opt in to showing signed-in users their email
on individual listings. The default is in-app messages only.
