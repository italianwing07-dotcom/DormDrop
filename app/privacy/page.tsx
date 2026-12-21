export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
      <p className="mt-2 text-sm text-campus-muted">Updated December 21, 2026</p>
      <div className="mt-6 space-y-5 text-sm leading-7 text-campus-muted">
        <p>DormLoot collects account information, listing content, messages, saved listings, reports, and basic technical information needed to operate and protect the service.</p>
        <p>Anyone can view published listing details and photos. In-app messaging is available without sharing an email address. If you choose to show your email on a listing, signed-in users can see it. Messages and saved listings are limited to authorized accounts through database access controls. Do not post sensitive personal information.</p>
        <p>Information is used to provide accounts, display listings, enable communication, prevent abuse, investigate reports, and improve reliability. DormLoot does not sell personal information.</p>
        <p>DormLoot uses Supabase for authentication, database, and file storage, and Vercel for hosting. These providers process data to deliver the service.</p>
        <p>Deleting a listing through your profile also deletes its conversations. Mark an item sold to keep those messages. Account deletion and privacy requests should be sent to <a className="font-semibold text-campus-brand underline" href="mailto:dormloot.support@gmail.com">dormloot.support@gmail.com</a>.</p>
      </div>
    </main>
  );
}
