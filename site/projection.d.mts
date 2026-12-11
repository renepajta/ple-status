import type {Book} from "../src/model";

export function parseFeed(feed: unknown): Book;
export function mergeLocal(book: Book, snapshot: unknown): {data: Book; sources: Record<string, string>};
