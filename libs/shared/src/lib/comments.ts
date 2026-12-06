import type { SharingPersonDto } from './sharing';

/**
 * Comments on a diagram: threads, each about one part of the drawing (a box,
 * an arrow, a participant…) or about the whole diagram.
 *
 * Anyone who can open the diagram reads them; commenters, editors and the
 * owner write them.
 */

/** The parts of a drawing a comment can be about. */
export const COMMENT_ANCHOR_TYPES = [
  'node',
  'edge',
  'group',
  'participant',
  'message',
  'note',
  'attribute',
] as const;
export type CommentAnchorType = (typeof COMMENT_ANCHOR_TYPES)[number];

/** Longest comment, in characters. */
export const MAX_COMMENT_LENGTH = 4000;
/** Longest id or text an anchor keeps. */
export const MAX_ANCHOR_LENGTH = 200;
/** Anti-abuse bounds: threads on one diagram, comments in one thread. */
export const MAX_COMMENT_THREADS = 500;
export const MAX_COMMENT_REPLIES = 200;
/** Most people one comment can mention (and so email). */
export const MAX_COMMENT_MENTIONS = 10;

/**
 * Where a thread is: a part of the drawing, by the id Mermaid gives it, and
 * the text it showed when the thread was started. The text finds the part
 * again if its id changes; if neither is there any more, the thread is
 * "orphaned" and says so.
 */
export interface CommentAnchorDto {
  type: CommentAnchorType;
  id: string;
  label: string;
}

export interface CommentDto {
  id: string;
  /** Null once the author's account is gone. */
  author: SharingPersonDto | null;
  body: string;
  createdAt: string;
  /** Set when the text was changed after it was posted. */
  editedAt: string | null;
}

export interface CommentThreadDto {
  /** The same as the id of its first comment. */
  id: string;
  /** Null: about the whole diagram. */
  anchor: CommentAnchorDto | null;
  /** Set while the thread is resolved. */
  resolvedAt: string | null;
  resolvedBy: SharingPersonDto | null;
  /** Oldest first; the first one starts the thread. */
  comments: CommentDto[];
}

export interface CreateCommentThreadDto {
  body: string;
  anchor?: CommentAnchorDto | null;
  /** People named with @ in the body, who get an email about it. */
  mentions?: string[];
}

export interface ReplyToCommentDto {
  body: string;
  mentions?: string[];
}

export interface EditCommentDto {
  body: string;
}

export interface ResolveCommentThreadDto {
  resolved: boolean;
}

/** Whom a comment can mention: the people who can open the diagram. */
export type CommentPersonDto = SharingPersonDto;
