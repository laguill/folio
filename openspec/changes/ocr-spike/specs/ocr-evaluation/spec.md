# Spec Delta

## Purpose

Defines how Folio measures handwriting OCR candidates on real private pages before choosing a local
model, a runtime and a privacy policy for the OCR feature.

## ADDED Requirements

### Requirement: Private corpus of real pages

The evaluation corpus SHALL contain real handwritten pages supplied by the owner, each paired with a
ground-truth transcription, and SHALL live outside the public repository. The corpus metadata MUST
record the source kind (Folio export, scan or photo), page dimensions, language and any layout features
present on the page.

#### Scenario: A page is added to the corpus

- **WHEN** the owner adds a handwritten page to the private corpus directory with its transcription and metadata
- **THEN** the corpus is considered complete and evaluable without copying any page into the public repository

#### Scenario: Corpus files are incomplete

- **WHEN** a page is missing its transcription or required metadata
- **THEN** the harness reports the missing files and refuses to score that page

### Requirement: OCR accuracy metrics

The harness SHALL report character error rate and word error rate per page and aggregated over the
corpus, computed against the ground-truth transcription after Unicode NFC normalization and whitespace
collapsing while preserving accents and case. It MUST also report a case-and-accent-folded view, and
MUST keep the raw output text so every score can be checked.

#### Scenario: A candidate produces text for a page

- **WHEN** a candidate returns a transcription for a corpus page
- **THEN** the harness writes the raw output, the normalized reference, the CER and the WER for that page

#### Scenario: A candidate produces empty output

- **WHEN** a candidate returns no text for a page
- **THEN** the harness records a CER and WER of 100 percent for that page instead of omitting it

### Requirement: Local-first evaluation and explicit remote use

Every candidate run SHALL execute locally on the evaluation machine with its model weights cached
locally. A remote service MUST NOT be called during a default run; a remote reference pass MUST require
an explicit command or flag and MUST NOT upload the private corpus implicitly.

#### Scenario: Default benchmark run

- **WHEN** the harness runs in its default mode
- **THEN** no request leaves the machine to a model provider and the run records the local model identifier and revision

#### Scenario: Owner requests a remote reference pass

- **WHEN** the owner runs the harness with the explicit remote flag
- **THEN** the harness announces which pages will be sent and requires confirmation before uploading them

### Requirement: Performance and footprint reporting

The harness SHALL record per-page wall-clock latency, peak resident memory, model download size and
the evaluation machine's CPU, RAM and OS. These numbers MUST be reported as measured on that machine
and MUST NOT be presented as reference-laptop latency when the hardware differs.

#### Scenario: Local candidate finishes a page

- **WHEN** a candidate completes a page
- **THEN** the result JSON includes the latency in milliseconds, the peak memory, the model size and the recorded hardware description

### Requirement: Model decision evidence

The OCR model decision SHALL be recorded in an ADR that names the chosen model and revision, its
license and the license of its training data where known, the runtime, the offline behavior, the
packaging impact and the fallback when a page cannot be recognized. The ADR MUST be accepted before any
OCR code enters the application.

#### Scenario: Owner reviews the spike outcome

- **WHEN** candidate runs are complete and the results table is filled
- **THEN** ADR 0005 states the selected model or states that no candidate passed, with the measured evidence
