import { useQuery } from "@tanstack/react-query";
import { getBook, getFeed, getReviewQueue } from "../lib/content";

export function useFeed() {
  return useQuery({
    queryKey: ["feed"],
    queryFn: getFeed
  });
}

export function useBook(slug: string | undefined) {
  return useQuery({
    queryKey: ["book", slug],
    queryFn: () => (slug ? getBook(slug) : undefined),
    enabled: Boolean(slug)
  });
}

export function useReviewQueue() {
  return useQuery({
    queryKey: ["review-queue"],
    queryFn: getReviewQueue
  });
}
