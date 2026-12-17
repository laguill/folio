# Spec Delta

## Purpose

Lets the page be a real sheet of paper or an endless one.

## ADDED Requirements

### Requirement: Three page formats

The app SHALL offer A4, A5 and infinite. A4 and A5 SHALL be sized in millimetres converted at 96 dpi;
infinite SHALL fill the shell. The choice SHALL survive a restart, and opening a saved page SHALL
adopt the format its dimensions match.

#### Scenario: A4 sheet
- **WHEN** A4 is selected
- **THEN** the canvas is 794 × 1123 CSS pixels, centred with a shadow

#### Scenario: Reopen an old page
- **WHEN** a page saved at 1280 × 772 is opened
- **THEN** the format becomes infinite, because no paper format matches those dimensions
