## ADDED Requirements

### Requirement: Discover plain prose by source position
The experiment SHALL enumerate independent plain top-level paragraphs without
requiring a search string and preserve all bytes outside accepted edits.

#### Scenario: Duplicate prose
- **WHEN** a user edits the second matching paragraph after Unicode text
- **THEN** the first paragraph, line endings and identical text in a cell are unchanged

#### Scenario: Opaque blocks
- **WHEN** YAML, code, wikilinks, formatted prose or fenced divs appear
- **THEN** those ranges remain read-only and opening them runs no code

#### Scenario: Invalid source
- **WHEN** decoding fails or an opaque region remains open
- **THEN** invalid input or the affected region has no editable ranges
