export function SellerContactField({ enabled = false }: { enabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-ctl bg-campus-paper p-4 text-sm">
      <input className="mt-0.5 size-4 shrink-0 accent-campus-brand" defaultChecked={enabled} name="shareEmail" type="checkbox" />
      <span>
        <span className="block font-semibold">Show my email to signed-in users</span>
        <span className="mt-1 block leading-relaxed text-campus-muted">
          Leave this unchecked to use only DormLoot messages. Anyone can see the listing and its photos.
        </span>
      </span>
    </label>
  );
}
