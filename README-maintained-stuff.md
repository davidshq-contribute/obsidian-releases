# Give Me The Maintained Stuff

## Introduction

This repo includes scripts to categorize plugins by maintenance status and verify plugin integrity.

## Scripts

### `move-old-plugins`
Categorizes plugins by their last update age:
- **3+ years old** → `older-plugins/community-plugins-3-plus-years.json`
- **2 years old** → `older-plugins/community-plugins-2-years.json`
- **1 year old** → `older-plugins/community-plugins-1-years.json`
- **< 1 year old** → stays in `community-plugins.json`

Also categorizes corresponding entries in `community-plugin-stats.json`.

**Usage:** `npm run move-old-plugins`

### `verify-plugins`
Verifies that all plugins from the previous git commit are accounted for across all files (current + older-plugins). Generates a verification report and exits with an error code if plugins are missing.

**Usage:** `npm run verify-plugins`