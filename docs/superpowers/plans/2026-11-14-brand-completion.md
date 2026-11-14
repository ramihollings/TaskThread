# Thread brand completion implementation plan

**Goal:** Replace the remaining old-brand visuals/copy and provide a distinctly labeled APK for testing.

**Architecture:** Keep existing React Native/Paper/SVG/theme infrastructure and app flows. Package one versioned icon family; use lightweight theme-aware onboarding illustrations rather than baked text images.

**Spec:** [Brand completion design](../specs/2026-11-14-brand-completion-design.md).

## Global constraints

- Keep all features and existing edition boundaries; no new dependencies.
- Retain genuine external names, copyright and persisted identifiers.
- Use warm readable light-mode colors and existing motion/accessibility behavior.
- Do not present mockups or historical store images as current screenshots.

## Tasks

- [x] Version the refined icon masters, package every native/shared/store size, and inspect transparency and small-size readability.
- [x] Replace the active legacy onboarding art/topic glyphs; keep progression and topic/model selection intact. Check small screens, large text, and scrolling.
- [x] Update onboarding, About, help, video welcome and Siri display copy; validate locale structure and preserve interpolation.
- [x] Polish the first impression in splash/chat/video/About using existing typography, avatar and theme surfaces.
- [x] Run relevant component tests, typecheck, localization, lint/format and icon/package validation. Independently review the diff.
- [x] Build both source editions with test version code 2; inspect fresh APKs, signatures, bundles, ABI/ELF/ZIP payload and packaged art.
- [x] Commit/push source, publish uniquely labeled test APKs via Git LFS, verify downloaded bytes, and update download instructions.

## Review focus

Check narrow/large-text onboarding layout, reduced motion, cloud/privacy copy precision, adaptive/themed icon masks, and edition/version identity. No device execution or production certification may be inferred from static checks.
