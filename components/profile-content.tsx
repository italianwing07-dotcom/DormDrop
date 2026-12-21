"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Image from "next/image";
import { ListingCard } from "@/components/listing-card";
import { ListingImagePlaceholder, isPlaceholderImageUrl } from "@/components/listing-image-placeholder";
import { Badge, Button, Card, buttonClass } from "@/components/ui";
import { ListingCardSkeleton } from "@/components/listing-card-skeleton";
import { getCampusFilterOptions, getCampusFilterValue } from "@/lib/campuses";
import { removeListingPhotos } from "@/lib/supabase/listing-images";
import { mapListingRow } from "@/lib/supabase/listing-mapper";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser-client";
import type { ListingRow } from "@/lib/supabase/types";
import type { User } from "@supabase/supabase-js";

type ProfileTab = "my" | "saved";
type SavedListingResult = {
  listings: ListingRow | null;
};

export function ProfileContent() {
  const [user, setUser] = useState<User | null>(null);
  const [userListings, setUserListings] = useState<ListingRow[]>([]);
  const [savedListings, setSavedListings] = useState<ListingRow[]>([]);
  const [savedCount, setSavedCount] = useState(0);
  const [activeTab, setActiveTab] = useState<ProfileTab>("my");
  const [activeCampusFilter, setActiveCampusFilter] = useState("All");
  const [deletingListingId, setDeletingListingId] = useState<string | null>(null);
  const [updatingSoldListingId, setUpdatingSoldListingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [moderator, setModerator] = useState(false);
  const [reportCount, setReportCount] = useState(0);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    function handleSavedListingsChanged(event: Event) {
      const { listingId, isSaved } = (event as CustomEvent<{
        listingId?: string;
        isSaved?: boolean;
      }>).detail ?? {};

      if (!listingId) {
        return;
      }

      if (!isSaved) {
        setSavedListings((currentListings) => {
          const nextListings = currentListings.filter(
            (listing) => listing.id !== listingId
          );
          setSavedCount(nextListings.length);
          return nextListings;
        });
        return;
      }

      const savedListing = userListings.find((listing) => listing.id === listingId);

      if (!savedListing) {
        return;
      }

      setSavedListings((currentListings) => {
        if (currentListings.some((listing) => listing.id === listingId)) {
          return currentListings;
        }

        const nextListings = [savedListing, ...currentListings];
        setSavedCount(nextListings.length);
        return nextListings;
      });
    }

    window.addEventListener(
      "dormloot:saved-listings-changed",
      handleSavedListingsChanged
    );

    return () => {
      window.removeEventListener(
        "dormloot:saved-listings-changed",
        handleSavedListingsChanged
      );
    };
  }, [userListings]);

  useEffect(() => {
    async function loadProfile() {
      try {
        const supabase = getBrowserSupabaseClient();
        const {
          data: { session }
        } = await supabase.auth.getSession();
        const currentUser = session?.user ?? null;

        setUser(currentUser);

        if (!currentUser) {
          setUserListings([]);
          setSavedListings([]);
          setSavedCount(0);
          return;
        }

        const { data, error } = await supabase
          .from("listings")
          .select("*")
          .eq("user_id", currentUser.id)
          .order("created_at", { ascending: false });

        if (error) {
          throw error;
        }

        const { data: savedListingsData, error: savedListingsError } = await supabase
          .from("saved_listings")
          .select("listings(*)")
          .eq("user_id", currentUser.id)
          .order("created_at", { ascending: false });

        if (savedListingsError) {
          throw savedListingsError;
        }

        const mappedSavedListings = ((savedListingsData ?? []) as unknown as SavedListingResult[])
          .map((savedListing) => savedListing.listings)
          .filter((listing): listing is ListingRow => Boolean(listing));

        const membership = await supabase.rpc("is_moderator");
        setModerator(!membership.error && Boolean(membership.data));
        if (membership.data) {
          const open = await supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open");
          setReportCount(open.count ?? 0);
        }
        if (data?.length) {
          const hidden = await supabase.from("hidden_listings").select("listing_id").in("listing_id", data.map((row) => row.id));
          setHiddenIds(new Set((hidden.data ?? []).map((row) => row.listing_id)));
        }
        setUserListings(data ?? []);
        setSavedListings(mappedSavedListings);
        setSavedCount(mappedSavedListings.length);
      } catch {
        setError("Could not load your profile. Please try again.");
      } finally {
        setIsLoading(false);
      }
    }

    loadProfile();
  }, []);

  async function handleDeleteListing(listing: ListingRow) {
    const listingId = listing.id;
    if (!user || deletingListingId || !window.confirm(
      `Delete “${listing.title}” and its photos and conversations? This cannot be undone. To keep your messages, mark it sold instead.`
    )) {
      return;
    }

    setDeleteError(null);
    setDeletingListingId(listingId);

    try {
      const supabase = getBrowserSupabaseClient();
      const { data, error } = await supabase
        .from("listings")
        .delete()
        .eq("id", listingId)
        .eq("user_id", user.id)
        .select("id, image_url, image_urls");

      const deleted = data?.[0];
      if (error || !deleted || deleted.id !== listingId) {
        throw new Error("Could not confirm deletion. Refresh your profile and try again.");
      }
      const urls = [deleted.image_url, ...(deleted.image_urls ?? [])];
      if (!await removeListingPhotos(supabase, user.id, urls)) {
        setDeleteError("The listing was deleted, but we could not confirm photo removal. Contact dormloot.support@gmail.com for help.");
      }

      setUserListings((currentListings) =>
        currentListings.filter((listing) => listing.id !== listingId)
      );
      setSavedListings((currentListings) => {
        const nextListings = currentListings.filter(
          (listing) => listing.id !== listingId
        );
        setSavedCount(nextListings.length);
        return nextListings;
      });
    } catch (caughtError) {
      setDeleteError(
        caughtError instanceof Error
          ? caughtError.message
          : "Could not delete this listing."
      );
    } finally {
      setDeletingListingId(null);
    }
  }

  async function handleToggleSoldListing(listing: ListingRow) {
    if (!user) {
      return;
    }

    const nextSoldValue = !listing.sold;

    setDeleteError(null);
    setUpdatingSoldListingId(listing.id);

    try {
      const supabase = getBrowserSupabaseClient();
      const { data, error } = await supabase
        .from("listings")
        .update({ sold: nextSoldValue })
        .eq("id", listing.id)
        .eq("user_id", user.id)
        .select("id");

      if (error || data?.length !== 1) {
        throw new Error("Could not confirm the new status. Refresh your profile and try again.");
      }

      setUserListings((currentListings) =>
        currentListings.map((currentListing) =>
          currentListing.id === listing.id
            ? { ...currentListing, sold: nextSoldValue }
            : currentListing
        )
      );
    } catch (caughtError) {
      setDeleteError(
        caughtError instanceof Error
          ? caughtError.message
          : "Could not update this listing."
      );
    } finally {
      setUpdatingSoldListingId(null);
    }
  }

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <section className="grid items-start gap-6 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="rounded-card border border-campus-border bg-campus-card p-5 shadow-card sm:p-6">
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="size-16 rounded-ctl bg-campus-surface" />
              <div className="flex-1 space-y-3">
                <div className="h-4 w-32 rounded-ctl bg-campus-surface" />
                <div className="h-7 w-48 rounded-ctl bg-campus-surface" />
                <div className="h-4 w-56 rounded-ctl bg-campus-surface" />
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div className="h-20 rounded-ctl bg-campus-paper" key={index} />
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ListingCardSkeleton />
            <ListingCardSkeleton />
          </div>
        </section>
      </main>
    );
  }

  if (error || !user) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <section className="rounded-card border border-campus-border bg-campus-card p-6 shadow-card">
          <p className="text-sm font-semibold text-campus-danger">Not signed in</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Log in to view your profile</h1>
          <p className="mt-3 text-sm leading-6 text-campus-muted">
            {error ?? "Please sign in to view your profile."}
          </p>
          <Link
            className="mt-5 inline-flex min-h-12 items-center rounded-ctl bg-campus-brand px-6 text-sm font-semibold text-white transition hover:bg-campus-brandHover"
            href="/login"
          >
            Go to login
          </Link>
        </section>
      </main>
    );
  }

  const initials = user.email?.slice(0, 2).toUpperCase() ?? "DD";
  const listingCount = userListings.length;
  const campusFilters = getCampusFilterOptions();
  const filteredUserListings =
    activeCampusFilter === "All"
      ? userListings
      : userListings.filter(
          (listing) => getCampusFilterValue(listing.campus) === activeCampusFilter
        );
  const wantedCount = userListings.filter(
    (listing) => listing.category === "Wanted"
  ).length;
  const hasUserListings = filteredUserListings.length > 0;
  const hasSavedListings = savedListings.length > 0;
  const showMyListingsEmptyState = !isLoading && filteredUserListings.length === 0;
  const showSavedListingsEmptyState = !isLoading && savedListings.length === 0;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <section className="grid items-start gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-card border border-campus-border bg-campus-card p-5 shadow-card sm:p-6">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-ctl bg-campus-surface text-xl font-bold text-campus-brand sm:size-16">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-campus-brand">Student profile</p>
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Your account</h1>
              <p className="truncate text-sm text-campus-muted">{user.email}</p>
            </div>
          </div>
          {moderator ? <Link href="/admin/reports" className="mt-5 flex min-h-12 items-center justify-between rounded-ctl bg-campus-brand px-4 font-semibold text-white">Review reported listings <span>{reportCount} open</span></Link> : null}
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            {[
              [String(listingCount), "Posts"],
              [String(savedCount), "Saved"],
              [String(wantedCount), "Wanted"]
            ].map(([count, label]) => (
              <div key={label} className="rounded-ctl bg-campus-paper p-3">
                <p className="text-xl font-bold text-campus-ink">{count}</p>
                <p className="mt-1 text-xs font-medium text-campus-muted">{label}</p>
              </div>
            ))}
          </div>
          {savedCount === 0 || wantedCount === 0 ? (
            <div className="mt-4 space-y-2">
              {savedCount === 0 ? (
                <div className="rounded-ctl bg-campus-paper p-3">
                  <p className="text-sm font-semibold tracking-tight">No saved listings yet</p>
                  <p className="mt-1 text-xs leading-5 text-campus-muted">
                    Save a listing from its details page to track it here.
                  </p>
                </div>
              ) : null}
              {wantedCount === 0 ? (
                <div className="rounded-ctl bg-campus-paper p-3">
                  <p className="text-sm font-semibold tracking-tight">No wanted listings yet</p>
                  <p className="mt-1 text-xs leading-5 text-campus-muted">
                    Create a Wanted post when you are looking for a dorm item.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-campus-brand">Profile listings</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">
                {activeTab === "my" ? "My listings" : "Saved listings"}
              </h2>
            </div>
            <div className="grid w-full grid-cols-2 rounded-ctl bg-campus-paper p-1 sm:w-auto">
              <button
                className={`min-h-11 rounded-ctl px-3 text-sm font-semibold transition sm:px-4 ${
                  activeTab === "my"
                    ? "bg-campus-card text-campus-ink shadow-sm"
                    : "text-campus-muted hover:text-campus-ink"
                }`}
                onClick={() => setActiveTab("my")}
                type="button"
              >
                My Listings
              </button>
              <button
                className={`min-h-11 rounded-ctl px-3 text-sm font-semibold transition sm:px-4 ${
                  activeTab === "saved"
                    ? "bg-campus-card text-campus-ink shadow-sm"
                    : "text-campus-muted hover:text-campus-ink"
                }`}
                onClick={() => setActiveTab("saved")}
                type="button"
              >
                Saved Listings
              </button>
            </div>
          </div>
          {activeTab === "my" ? (
            <label className="block sm:w-56">
              <span className="sr-only">Filter profile listings by campus</span>
              <select
                className="min-h-12 w-full rounded-ctl border border-campus-border bg-campus-card px-5 text-sm font-bold text-campus-ink shadow-sm outline-none transition focus:border-campus-brand focus:shadow-focus sm:min-h-11"
                onChange={(event) => setActiveCampusFilter(event.target.value)}
                value={activeCampusFilter}
              >
                <option value="All">All campuses</option>
                {campusFilters.map((campus) => (
                  <option key={campus} value={campus}>
                    {campus}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {activeTab === "my" && deleteError ? (
            <div role="alert" className="rounded-ctl bg-campus-danger/10 p-4 text-sm font-medium leading-6 text-campus-ink">
              {deleteError}
            </div>
          ) : null}
          {activeTab === "my" && hasUserListings ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredUserListings.map((sourceListing) => {
                const listing = mapListingRow(sourceListing);
                const isDeleting = deletingListingId === listing.id;
                const isUpdatingSold = updatingSoldListingId === listing.id;
                const soldButtonLabel = listing.sold
                  ? "Mark as Available"
                  : "Mark as Sold";

                return (
                  // Owner controls live inside the card so rows stay aligned.
                  <Card className="flex flex-col overflow-hidden" key={listing.id}>
                    <Link className="relative block aspect-[4/3] bg-campus-surface" href={`/listings/${listing.id}`}>
                      {isPlaceholderImageUrl(listing.image) ? (
                        <ListingImagePlaceholder />
                      ) : (
                        <Image
                          alt=""
                          className="h-full w-full object-cover"
                          height={620}
                          src={listing.image}
                          unoptimized={listing.image.startsWith("http")}
                          width={760}
                        />
                      )}
                      <span className="absolute left-3 top-3 flex gap-1.5">
                        {listing.sold ? <Badge tone="solid">Sold</Badge> : null}
                        {hiddenIds.has(listing.id) ? <Badge tone="danger">Removed</Badge> : null}
                      </span>
                    </Link>

                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-campus-ink">
                          <Link href={`/listings/${listing.id}`}>{listing.title}</Link>
                        </h3>
                        {listing.price ? (
                          <p className="tabular shrink-0 text-[15px] font-semibold text-campus-ink">{listing.price}</p>
                        ) : null}
                      </div>
                      <p className="text-xs text-campus-subtle">
                        {listing.campus} · {listing.sold ? "Sold" : "Available"}
                      </p>

                      {hiddenIds.has(listing.id) ? (
                        <p className="rounded-ctl bg-campus-dangerBg px-3 py-2 text-xs leading-relaxed text-campus-ink">
                          Removed after review. Contact{" "}
                          <a className="underline" href="mailto:dormloot.support@gmail.com">
                            support
                          </a>{" "}
                          with any questions.
                        </p>
                      ) : null}

                      <div className="mt-auto flex flex-wrap gap-2 border-t border-campus-border pt-3">
                        <Button
                          disabled={isUpdatingSold || isDeleting}
                          onClick={() => handleToggleSoldListing(sourceListing)}
                          size="sm"
                          type="button"
                        >
                          {isUpdatingSold ? "Updating" : soldButtonLabel}
                        </Button>
                        <Link className={buttonClass("secondary", "sm")} href={`/listings/${listing.id}/edit`}>
                          Edit
                        </Link>
                        <Button
                          className="ml-auto"
                          disabled={Boolean(deletingListingId) || isUpdatingSold}
                          onClick={() => handleDeleteListing(sourceListing)}
                          size="sm"
                          type="button"
                          variant="danger"
                        >
                          {isDeleting ? "Deleting" : "Delete"}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : null}
          {activeTab === "saved" && hasSavedListings ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {savedListings.map((sourceListing) => {
                const listing = mapListingRow(sourceListing);

                return <ListingCard key={listing.id} listing={listing} />;
              })}
            </div>
          ) : null}
          {activeTab === "my" && showMyListingsEmptyState ? (
            <div className="rounded-card border border-campus-border bg-campus-card p-8 text-center shadow-card">
              <p className="text-sm font-semibold text-campus-brand">No listings yet</p>
              <h3 className="mt-2 text-xl font-semibold tracking-tight">{activeCampusFilter === "All"
                ? "Your posts will appear here."
                : `No ${activeCampusFilter} posts yet.`}</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-campus-muted">
                {activeCampusFilter === "All"
                  ? "Create your first listing and it will appear here."
                  : "Switch campuses or create a new listing for this campus."}
              </p>
              <Link
                className="mt-5 inline-flex min-h-12 items-center rounded-ctl bg-campus-brand px-6 text-sm font-semibold text-white transition hover:bg-campus-brandHover"
                href="/create"
              >
                Create listing
              </Link>
            </div>
          ) : null}
          {activeTab === "saved" && showSavedListingsEmptyState ? (
            <div className="rounded-card border border-campus-border bg-campus-card p-8 text-center shadow-card">
              <p className="text-sm font-semibold text-campus-brand">No saved listings yet</p>
              <h3 className="mt-2 text-xl font-semibold tracking-tight">Saved listings will appear here.</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-campus-muted">
                Save a listing from its details page when you want to come back to it later.
              </p>
              <Link
                className="mt-5 inline-flex min-h-12 items-center rounded-ctl bg-campus-brand px-6 text-sm font-semibold text-white transition hover:bg-campus-brandHover"
                href="/browse"
              >
                Browse listings
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
