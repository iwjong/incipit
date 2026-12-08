/** Static types for content, inferred from the Zod schemas. Type-only: Zod stays out of the bundle. */
import type { z } from 'zod';
import type * as S from './schema.ts';

export type CatalogId = z.infer<typeof S.CatalogId>;
export type InstrumentId = z.infer<typeof S.InstrumentId>;
export type FactSource = z.infer<typeof S.FactSource>;
export type Catalog = z.infer<typeof S.Catalog>;
export type Work = z.infer<typeof S.Work>;
export type Source = z.infer<typeof S.Source>;
export type SourcesFile = z.infer<typeof S.SourcesFile>;
export type Note = z.infer<typeof S.Note>;
export type Voice = z.infer<typeof S.Voice>;
export type IngestedMovement = z.infer<typeof S.IngestedMovement>;
export type Excerpt = z.infer<typeof S.Excerpt>;
