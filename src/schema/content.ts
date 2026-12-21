/**
 * Educational content schema — the single contract between the content
 * pipeline (pipeline/) and the app (src/).
 *
 * The app imports only *types* from this file (`import type`), so zod is not
 * shipped to the browser. The pipeline uses the zod schemas to validate.
 *
 * Bump CONTENT_SCHEMA_VERSION when the exported shape changes incompatibly.
 */
import { z } from 'zod';

export const CONTENT_SCHEMA_VERSION = 1;

export const LANGS = ['ko', 'en'] as const;
export const Lang = z.enum(LANGS);
export type Lang = z.infer<typeof Lang>;

/** Canonical book id (USFM style: GEN, EXO, … REV). */
export const BookId = z.string().regex(/^[1-3]?[A-Z]{2,3}$/);
export type BookId = z.infer<typeof BookId>;

/**
 * Scripture reference string.
 *   GEN.1            whole chapter
 *   GEN.1-3          chapter range
 *   GEN.1.26         single verse
 *   GEN.1.26-28      verse range
 *   GEN.1.1-2.3      cross-chapter range
 */
export const RefString = z
  .string()
  .regex(/^[1-3]?[A-Z]{2,3}\.\d+(\.\d+)?(-\d+(\.\d+)?)?$/, 'invalid scripture ref');

export const CONTENT_TYPES = [
  'book_overview',
  'chapter_overview',
  'historical_context',
  'character',
  'location',
  'concept',
] as const;
export const ContentType = z.enum(CONTENT_TYPES);
export type ContentType = z.infer<typeof ContentType>;

/** Entity id prefixes. Relations may also point at non-content entities (period, person…). */
export const ENTITY_PREFIXES = [
  'book',
  'chapter',
  'history',
  'person',
  'place',
  'concept',
  'period',
] as const;
export const EntityId = z
  .string()
  .regex(/^(book|chapter|history|person|place|concept|period):[A-Za-z0-9._-]+$/, 'invalid entity id');
export type EntityId = z.infer<typeof EntityId>;

export const REVIEW_STATUSES = ['draft', 'needs_review', 'verified', 'published'] as const;
export const ReviewStatus = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof ReviewStatus>;

/**
 * How a localized text came to exist.
 *  - source_extract: copied verbatim (light cleanup only) from a cited source
 *  - source_translation: a translation of a source_extract (not by the source's publisher)
 *  - authored: written for this project (by a person or an AI-assisted workflow)
 *  - translated: translation of this project's authored text
 */
export const Origin = z.enum(['source_extract', 'source_translation', 'authored', 'translated']);
export type Origin = z.infer<typeof Origin>;

/**
 * What kind of claim a section makes — shown in the UI so readers can tell
 * what Scripture says from historical inference, tradition and interpretation.
 */
export const Basis = z.enum([
  'scripture', // restates what the text explicitly says
  'historical', // historical/cultural information from sources
  'tradition', // traditional (Jewish/Christian) attribution or reading
  'scholarly', // broader scholarly views, incl. disputed ones
  'interpretation', // theological interpretation
]);
export type Basis = z.infer<typeof Basis>;

export const SECTION_KINDS = [
  'overview',
  'context', // context from preceding chapters
  'summary', // main events / teachings
  'background', // historical background
  'culture', // customs and practices
  'people_places',
  'message', // main message / themes
  'significance', // significance within the book / Bible
  'connections',
  'setting', // historical setting of the events
  'authorship',
  'date', // composition date
  'audience',
  'purpose',
  'themes',
  'structure',
  'narrative',
  'importance',
  'role',
  'events',
  'relationships',
  'identification',
  'notes', // free-form
] as const;
export const SectionKind = z.enum(SECTION_KINDS);
export type SectionKind = z.infer<typeof SectionKind>;

export const Section = z.object({
  kind: SectionKind,
  heading: z.string().min(1).optional(),
  body: z.string().min(1),
  basis: Basis.optional(),
  /** Refs that support this section. */
  refs: z.array(RefString).optional(),
});
export type Section = z.infer<typeof Section>;

export const KeyVerse = z.object({
  ref: RefString,
  /** Why the verse matters. Commentary, never a quotation of Scripture. */
  note: z.string().min(1).optional(),
});
export type KeyVerse = z.infer<typeof KeyVerse>;

export const Fact = z.object({
  /** e.g. genre, period, author, date, audience */
  key: z.enum(['testament', 'genre', 'period', 'setting', 'author', 'date', 'audience', 'purpose', 'modern_site', 'coordinates', 'alt_names']),
  label: z.string().min(1).optional(),
  value: z.string().min(1),
  basis: Basis.optional(),
  /** Set when the value is disputed or uncertain. */
  disputed: z.boolean().optional(),
});
export type Fact = z.infer<typeof Fact>;

export const LocalizedText = z.object({
  origin: Origin,
  title: z.string().min(1),
  /** Card text — aim for 15–45 seconds of reading. */
  summary: z.string().min(1),
  facts: z.array(Fact).optional(),
  sections: z.array(Section).default([]),
  keyVerses: z.array(KeyVerse).optional(),
  /** For translations: what this text was translated from. */
  translatedFrom: Lang.optional(),
});
export type LocalizedText = z.infer<typeof LocalizedText>;

export const RELATION_TYPES = [
  'part_of', // chapter → book
  'background', // historical context for
  'precedes',
  'follows',
  'parallel', // parallel account
  'quotes', // NT quotes / alludes to OT
  'fulfills',
  'mentions', // mentions a person / place / concept
  'related',
] as const;
export const RelationType = z.enum(RELATION_TYPES);
export type RelationType = z.infer<typeof RelationType>;

export const Relation = z.object({
  type: RelationType,
  target: EntityId,
  note: z.partialRecord(Lang, z.string()).optional(),
});
export type Relation = z.infer<typeof Relation>;

export const SourceCitation = z.object({
  /** id from content/sources.json */
  source: z.string().min(1),
  /** where in the source (section, note ref, page…) */
  locator: z.string().optional(),
  /** what the source supports */
  supports: z.string().optional(),
});
export type SourceCitation = z.infer<typeof SourceCitation>;

export const ReviewFlag = z.enum([
  'ai_generated',
  'needs_fact_check',
  'needs_translation_review',
  'disputed_topic',
  'source_extract_unreviewed',
  'missing_sources',
]);
export type ReviewFlag = z.infer<typeof ReviewFlag>;

export const Review = z
  .object({
    status: ReviewStatus,
    flags: z.array(ReviewFlag).default([]),
    reviewedBy: z.string().optional(),
    reviewedAt: z.string().optional(),
    notes: z.string().optional(),
  })
  .refine((r) => !(r.status === 'verified' || r.status === 'published') || (r.reviewedBy && r.reviewedAt), {
    message: 'verified/published content must record reviewedBy and reviewedAt',
  });
export type Review = z.infer<typeof Review>;

export const ContentEntry = z.object({
  schema: z.literal(CONTENT_SCHEMA_VERSION),
  id: EntityId,
  type: ContentType,
  /** Increment whenever the text materially changes. */
  version: z.number().int().positive(),
  updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  book: BookId.optional(),
  chapter: z.number().int().positive().optional(),
  refs: z.array(RefString).default([]),
  tags: z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
  /** For character/location/history/concept entries: canonical sort position. */
  order: z.number().optional(),
  relations: z.array(Relation).default([]),
  sources: z.array(SourceCitation).default([]),
  review: Review,
  text: z.partialRecord(Lang, LocalizedText),
});
export type ContentEntry = z.infer<typeof ContentEntry>;

export const SourceDef = z.object({
  id: z.string(),
  title: z.string(),
  publisher: z.string().optional(),
  year: z.string().optional(),
  url: z.string().optional(),
  license: z.string(),
  attribution: z.string().optional(),
  perspective: z.string().optional(),
  note: z.string().optional(),
});
export type SourceDef = z.infer<typeof SourceDef>;

/* ------------------------------------------------------------------ */
/* Exported (static) data shapes consumed by the app                  */
/* ------------------------------------------------------------------ */

export interface BookMeta {
  id: BookId;
  num: number;
  testament: 'OT' | 'NT';
  chapters: number;
  name: Record<Lang, string>;
  abbr: Record<Lang, string>;
  /** Category used for browsing (Law, History, …). */
  division: string;
}

/** One row in the slim index: enough to rank the feed without card text. */
export interface IndexItem {
  id: EntityId;
  type: ContentType;
  book?: BookId;
  chapter?: number;
  tags: string[];
  langs: Lang[];
  status: ReviewStatus;
  /** Origin per language (authored vs extract) for filtering/badges. */
  origins: Partial<Record<Lang, Origin>>;
  related: EntityId[];
  order?: number;
  /** Card shard file name (cards/<shard>.json). */
  shard: string;
}

/** Card-level text, sharded per book (or per type for non-book content). */
export interface CardText {
  title: string;
  summary: string;
  origin: Origin;
  /** First key verse (rendered from the Bible text, never from content). */
  verse?: string;
}
export interface CardShardItem {
  id: EntityId;
  text: Partial<Record<Lang, CardText>>;
  refs: string[];
}

export interface Manifest {
  app: string;
  schema: number;
  contentVersion: string;
  generatedAt: string;
  langs: Lang[];
  translations: { id: string; lang: Lang; name: string; license: string; path: string }[];
  counts: Record<string, number>;
  shards: string[];
  statuses: ReviewStatus[];
}

/** Bible text per book: chapters[chapterIndex] = verses */
export interface BibleBookText {
  book: BookId;
  translation: string;
  chapters: { c: number; verses: { n: number; label: string; t: string }[] }[];
}
