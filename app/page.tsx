import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChatCircle, ShieldCheck, Tag } from "@phosphor-icons/react/dist/ssr";
import { CategoryButtons } from "@/components/category-buttons";
import { ListingCard } from "@/components/listing-card";
import { isPlaceholderImageUrl } from "@/components/listing-image-placeholder";
import { ButtonLink } from "@/components/ui";
import { getListings } from "@/lib/supabase/listings";

export const dynamic = "force-dynamic";

const howItWorks = [
  {
    icon: Tag,
    title: "Post an item or a request",
    body: "Choose a campus and add a few details. You can sell, give things away or post what you need."
  },
  {
    icon: ChatCircle,
    title: "Arrange pickup in messages",
    body: "Agree on a time and place in DormLoot. You can keep your phone number and email private."
  },
  {
    icon: ShieldCheck,
    title: "Meet on campus",
    body: "Pick a busy public spot and check the item before paying. Mark it sold when it changes hands."
  }
];

export default async function HomePage() {
  const listings = await getListings();
  const availableListings = listings.filter((listing) => !listing.sold);
  const newestListings = availableListings.slice(0, 6);
  const heroListing = availableListings.find((listing) => !isPlaceholderImageUrl(listing.image));
  const hasItems = newestListings.length > 0;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-9 px-4 py-6 sm:gap-12 sm:px-6 sm:py-10 lg:px-8">
      <section className="grid items-center gap-7 md:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div className="space-y-5">
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-campus-ink lg:text-5xl">
            Dorm stuff, passed
            <br />
            to the next student.
          </h1>
          <p className="max-w-md text-base leading-relaxed text-campus-muted">
            Buy, sell and give away dorm items at Rose Hill and Lincoln Center. Join with any .edu email.
          </p>
          <div className="flex flex-wrap gap-3">
            {hasItems ? (
              <>
                <ButtonLink href="/browse" size="lg">Browse items</ButtonLink>
                <ButtonLink href="/create" size="lg" variant="secondary">Post an item</ButtonLink>
              </>
            ) : (
              <>
                <ButtonLink href="/create" size="lg">Post an item</ButtonLink>
                <ButtonLink href="/create?category=Wanted" size="lg" variant="secondary">Ask for an item</ButtonLink>
              </>
            )}
          </div>
        </div>

        {heroListing ? (
          <Link
            className="relative block overflow-hidden rounded-card border border-campus-border bg-campus-surface shadow-card transition hover:shadow-pop"
            href={`/listings/${heroListing.id}`}
          >
            <div className="aspect-[3/2]">
              <Image
                alt=""
                className="h-full w-full object-cover"
                height={900}
                src={heroListing.image}
                unoptimized={heroListing.image.startsWith("http")}
                width={1200}
              />
            </div>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-campus-ink/90 to-transparent p-4 pt-14">
              <p className="line-clamp-2 break-words text-sm font-semibold text-white">{heroListing.title}</p>
              <p className="text-xs text-white/90">
                {heroListing.price || heroListing.type} · {heroListing.campus}
              </p>
            </div>
          </Link>
        ) : (
          <Image
            alt=""
            className="w-full rounded-card"
            height={747}
            priority
            sizes="(min-width: 768px) 510px, 100vw"
            src="/campus-exchange.webp"
            width={1120}
          />
        )}
      </section>

      {hasItems ? (
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold tracking-tight text-campus-ink">Recently posted</h2>
            <ButtonLink href="/browse" size="sm" variant="ghost">View all</ButtonLink>
          </div>
          <CategoryButtons />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {newestListings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>
      ) : (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-campus-border bg-campus-card p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">
              {listings.length ? "All caught up" : "Be the first to post on campus"}
            </h2>
            <p className="text-sm leading-relaxed text-campus-muted">
              No items are available yet. Start with a spare lamp, a textbook or something you need for next semester.
            </p>
          </div>
          <ButtonLink href="/browse" variant="ghost">
            Browse <ArrowUpRight aria-hidden size={16} />
          </ButtonLink>
        </section>
      )}

      <section className="border-t border-campus-border pt-7">
        <div className="grid gap-6 sm:grid-cols-3 sm:gap-10">
          {howItWorks.map((step) => {
            const Icon = step.icon;
            return (
              <div className="flex gap-3" key={step.title}>
                <Icon aria-hidden className="mt-0.5 shrink-0 text-campus-brand" size={21} weight="duotone" />
                <div className="space-y-1">
                  <h3 className="text-[15px] font-semibold tracking-tight text-campus-ink">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-campus-muted">{step.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
