# Open questions

Facts we could not source yet. A field listed here stays empty in its work file until a named
source states it (brief rule 3). Format for machine-checked entries:
`- \`work-id\` **field**: what is missing and where to look`.

Bach Digital (bach-digital.de), the preferred source, refused connections on 2026-12-08, both
from this machine and from a separate fetch. Every item below should be checked there first.

## Missing required facts (key, scoring, year)

- `bwv-0565` **year**: no date in the Mutopia record; Wikipedia's BWV list gives none.
- `bwv-0772` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0846` **year**: no date in the Mutopia record or the BWV list.
- `bwv-1007` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0582` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0773` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0774` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0775` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0787` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0847` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0848` **year**: no date in the Mutopia record or the BWV list.
- `bwv-1008` **year**: no date in the Mutopia record or the BWV list.
- `bwv-1010` **year**: no date in the Mutopia record or the BWV list.
- `bwv-1011` **year**: no date in the Mutopia record or the BWV list.
- `bwv-1012` **year**: no date in the Mutopia record or the BWV list.
- `bwv-0816` **year**: Mutopia gives 1722, unchecked against a second source.
- `bwv-0825` **year**: Mutopia gives 1731, the year of the print, unchecked against a second source.
- `bwv-0903` **year**: Mutopia gives 1730, unchecked against a second source.
- `bwv-0971` **year**: no date in the Mutopia record or the BWV list.
- `bwv-1009` **year**: the Mutopia date field reads "18th Century", which is not a year.
- `bwv-1013` **year**: Mutopia gives 1722-1723, which is a range, not a year.
- `bwv-1001` and `bwv-1005`: the app has only one movement of each (Presto; Allegro assai).
  BWV 1001 Adagio, Fuga and Siciliano each have one note below the violin range in the Mutopia MIDI
  (D#3, D#3, F3). The BWV 1005 Adagio and Fuga fail the key check when they open the work. Is there
  a better source for these movements?
- `bwv-1079` **scoring**: mixed scoring across the collection; needs a source per movement.
- `bwv-1080` **year**: the Mutopia date field reads "?-1750", which is not a year.
- `bwv-1080` **scoring**: no instrument named in the sources we have.
- `bwv-anh-0114` **year**: Mutopia gives 1725, the year of the Notebook, not a composition date.

## Facts to confirm with Bach Digital

- `bwv-0988` **key**, `bwv-1079` **key**, `bwv-1080` **key**: taken from the key declaration
  in the source file (`\key ...` in the LilyPond file), not from a catalog. The key check passed;
  a catalog should still confirm them.
- `bwv-0988` **year** (1741), `bwv-1006` **year** (1720), `bwv-1079` **year** (1747): from the
  date field of the Mutopia record, which the file's maintainer filled in.
- **period**: not set for any work. A source must place each work in Arnstadt/Mühlhausen,
  Weimar, Köthen or Leipzig.
- **BWV3 numbers**: only BWV 1006 (BWV3 1006.1) is recorded. Check the others.

## Attribution

- `bwv-0565` **attributionNote**: the prototype says Bach's authorship is debated. We have no
  source in hand for that yet, so the field is empty.
- `bwv-anh-0114` **composer**: the prototype names Christian Petzold. Our source (Wikipedia's
  BWV list, citing Dürr and Kobayashi 1998) says only that BWV2a lists the work as spurious.

## Content not written yet (M6)

- `whyItMatters` and `listenFor` are written for all 31 works (2026-12-09), from the Wikipedia
  articles and the note data named in each work's `factSources`. No musician has reviewed them.

## Works without a usable source

- **BWV 147** (Herz und Mund und Tat und Leben): not in the Mutopia Project. ChoralWiki's
  edition of movement 10 is CC BY-NC-ND (not allowed). IMSLP editions need a per-file license
  check. Skipped.
- **BWV 1067** (Orchestral Suite No. 2): not in the Mutopia Project. Skipped. BWV 1068
  (Orchestral Suite No. 3) is on Mutopia and could stand in for the orchestral section.

## Catalog

- The section ranges in `catalogs/bwv.json` are the chapter ranges of the first edition, as
  Wikipedia gives them. BWV2a moved some works between chapters without renumbering (for
  example Anh. 114 sits in Appendix III). The appendix is therefore one section.
