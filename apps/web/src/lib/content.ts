import type { FeedBook, FeedPayload, ReviewPayload } from "@feedbook/shared-types";

const emptyFeed: FeedPayload = {
  generatedAt: new Date(0).toISOString(),
  books: []
};

const emptyReview: ReviewPayload = {
  generatedAt: new Date(0).toISOString(),
  books: []
};

export async function getFeed(): Promise<FeedPayload> {
  return getJson("/content/feed.json", emptyFeed);
}

export async function getReviewQueue(): Promise<ReviewPayload> {
  try {
    const response = await fetch(`${pipelineApiUrl()}/api/review`);
    if (response.ok) return (await response.json()) as ReviewPayload;
  } catch {
    // Fall back to static review index when the local dev API is offline.
  }

  return getJson("/content-dev/review.json", emptyReview);
}

export async function getBook(slug: string): Promise<FeedBook | undefined> {
  const feed = await getFeed();
  return feed.books.find((book) => book.slug === slug);
}

async function getJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const response = await fetch(`${url}?t=${Date.now()}`, {
      headers: {
        Accept: "application/json"
      }
    });

    if (!response.ok) return fallback;
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

export function pipelineApiUrl() {
  return import.meta.env.VITE_CONTENT_PIPELINE_API_URL || "http://localhost:8787";
}
