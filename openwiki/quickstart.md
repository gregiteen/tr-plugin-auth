---
type: Guide
title: Quickstart
description: A comprehensive guide to get started with OpenWiki and navigate its hierarchy
tags: [getting-started, wiki, documentation]
sources:
  - id: openwiki-source-ca9eabc24825e6ff0edc2967
    resource: repo://DESIGN.md
  - id: openwiki-source-4fac6d67bc4ae44403aedb90
    resource: repo://plugin.json
generated: { by: "openwiki/0.7.3", at: "2026-11-05T08:30:17.740Z" }
verified:
  - by: openwiki/0.7.3
    at: 2026-11-12T21:41:09.185Z
---

# OpenWiki Quickstart Guide

## Introduction
OpenWiki is a powerful documentation system that helps you organize and navigate technical knowledge. This guide will walk you through the basics of using OpenWiki and help you understand its structure.

## Getting Started

### Accessing the Wiki
1. Navigate to the OpenWiki directory at `/openwiki/`
2. The main entry point is `index.md` which provides an overview of the wiki structure

### Navigating the Hierarchy
OpenWiki organizes content into several key sections:

- **Architecture**: Contains documentation about system design and components
  - `/openwiki/architecture/`
- **Concepts**: Explains key ideas and terminology
  - `/openwiki/concepts/`

## Key Features

### Content Organization
OpenWiki uses Markdown files organized into logical directories. Each page begins with frontmatter that defines its metadata:

```markdown
---
type: Guide
title: Quickstart
description: Getting started with OpenWiki
tags: [getting-started, wiki, documentation]
---
```

### Linking Between Pages
Use relative paths when linking between wiki pages. For example, from `/openwiki/architecture/agent-runtime.md`, link to `../concepts/model-providers.md`.

## Best Practices

1. Always start new pages with appropriate frontmatter
2. Use clear, descriptive titles and tags
3. Maintain consistent formatting across pages
4. Keep documentation up-to-date with source changes

<!-- openwiki: broken internal link [../architecture/index.md] file "../architecture/index.md" does not exist. Fix the href or restore the target, then delete this comment. -->
For more detailed documentation, see the [Architecture](../architecture/index.md) section.
