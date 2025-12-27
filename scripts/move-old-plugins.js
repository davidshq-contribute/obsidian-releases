#!/usr/bin/env node

/**
 * Script to categorize plugins by their last update age.
 * 
 * This script:
 * 1. Parses community-plugin-stats.json and categorizes plugins by age:
 *    - 3+ years old -> older-plugins/community-plugin-stats-3-plus-years.json
 *    - 2+ years old (but < 3 years) -> older-plugins/community-plugin-stats-2-years.json
 *    - 1+ years old (but < 2 years) -> older-plugins/community-plugin-stats-1-years.json
 *    - < 1 year old -> kept in community-plugin-stats.json
 * 2. Reads community-plugins.json and moves corresponding plugin entries to 
 *    matching age-categorized files in the older-plugins subfolder
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');
const STATS_FILE = path.join(ROOT_DIR, 'community-plugin-stats.json');
const PLUGINS_FILE = path.join(ROOT_DIR, 'community-plugins.json');
const OLDER_PLUGINS_DIR = path.join(ROOT_DIR, 'older-plugins');
const STATS_3_PLUS_FILE = path.join(OLDER_PLUGINS_DIR, 'community-plugin-stats-3-plus-years.json');
const PLUGINS_3_PLUS_FILE = path.join(OLDER_PLUGINS_DIR, 'community-plugins-3-plus-years.json');
const STATS_2_YEARS_FILE = path.join(OLDER_PLUGINS_DIR, 'community-plugin-stats-2-years.json');
const PLUGINS_2_YEARS_FILE = path.join(OLDER_PLUGINS_DIR, 'community-plugins-2-years.json');
const STATS_1_YEAR_FILE = path.join(OLDER_PLUGINS_DIR, 'community-plugin-stats-1-years.json');
const PLUGINS_1_YEAR_FILE = path.join(OLDER_PLUGINS_DIR, 'community-plugins-1-years.json');

// Time periods in milliseconds
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const TWO_YEARS_MS = 2 * ONE_YEAR_MS;
const THREE_YEARS_MS = 3 * ONE_YEAR_MS;
const CURRENT_TIME = Date.now();
const ONE_YEAR_AGO = CURRENT_TIME - ONE_YEAR_MS;
const TWO_YEARS_AGO = CURRENT_TIME - TWO_YEARS_MS;
const THREE_YEARS_AGO = CURRENT_TIME - THREE_YEARS_MS;

// Minimum reasonable timestamp (Jan 1, 2000)
const MIN_TIMESTAMP = new Date('2000-01-01').getTime();

/**
 * Validates that a timestamp is a valid number and within reasonable bounds
 */
function isValidTimestamp(timestamp) {
  return typeof timestamp === 'number' && 
         !isNaN(timestamp) && 
         timestamp > MIN_TIMESTAMP && 
         timestamp <= CURRENT_TIME;
}

/**
 * Safely writes JSON to a file with error handling
 */
function writeJsonFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  } catch (error) {
    console.error(`Error writing ${filePath}:`, error.message);
    throw error;
  }
}

/**
 * Safely reads and parses JSON from a file
 */
function readJsonFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    console.error(`Error reading ${filePath}:`, error.message);
    throw error;
  }
}

try {
  console.log(`Current time: ${new Date(CURRENT_TIME).toISOString()}`);
  console.log(`Cutoff times:`);
  console.log(`  - 1 year ago: ${new Date(ONE_YEAR_AGO).toISOString()}`);
  console.log(`  - 2 years ago: ${new Date(TWO_YEARS_AGO).toISOString()}`);
  console.log(`  - 3 years ago: ${new Date(THREE_YEARS_AGO).toISOString()}`);
  console.log('');

  // Ensure older-plugins directory exists
  if (!fs.existsSync(OLDER_PLUGINS_DIR)) {
    console.log(`Creating directory: ${OLDER_PLUGINS_DIR}...`);
    fs.mkdirSync(OLDER_PLUGINS_DIR, { recursive: true });
    console.log(`✓ Created ${OLDER_PLUGINS_DIR}`);
  }

  // Read and parse stats file
  console.log(`Reading ${STATS_FILE}...`);
  const statsData = readJsonFile(STATS_FILE);
  
  if (typeof statsData !== 'object' || Array.isArray(statsData)) {
    throw new Error('Stats file must be a JSON object');
  }

  // Categorize stats by age
  const stats3Plus = {};
  const stats2Years = {};
  const stats1Year = {};
  const currentStats = {};
  const pluginIds3Plus = new Set();
  const pluginIds2Years = new Set();
  const pluginIds1Year = new Set();
  const statsWarnings = [];

  for (const [pluginId, pluginData] of Object.entries(statsData)) {
    if (!pluginData || typeof pluginData !== 'object') {
      statsWarnings.push(`Plugin "${pluginId}" has invalid data structure`);
      continue;
    }

    const updatedTimestamp = pluginData.updated;
    
    if (updatedTimestamp === undefined || updatedTimestamp === null) {
      // If no updated timestamp, consider it very old (3+ years)
      statsWarnings.push(`Plugin "${pluginId}" has no "updated" timestamp, treating as 3+ years old`);
      stats3Plus[pluginId] = pluginData;
      pluginIds3Plus.add(pluginId);
    } else if (!isValidTimestamp(updatedTimestamp)) {
      statsWarnings.push(`Plugin "${pluginId}" has invalid timestamp (${updatedTimestamp}), treating as 3+ years old`);
      stats3Plus[pluginId] = pluginData;
      pluginIds3Plus.add(pluginId);
    } else if (updatedTimestamp < THREE_YEARS_AGO) {
      stats3Plus[pluginId] = pluginData;
      pluginIds3Plus.add(pluginId);
    } else if (updatedTimestamp < TWO_YEARS_AGO) {
      stats2Years[pluginId] = pluginData;
      pluginIds2Years.add(pluginId);
    } else if (updatedTimestamp < ONE_YEAR_AGO) {
      stats1Year[pluginId] = pluginData;
      pluginIds1Year.add(pluginId);
    } else {
      currentStats[pluginId] = pluginData;
    }
  }

  // Log stats warnings (but limit verbosity)
  if (statsWarnings.length > 0) {
    console.log(`\nStats warnings (${statsWarnings.length} total):`);
    if (statsWarnings.length <= 20) {
      statsWarnings.forEach(w => console.log(`  ${w}`));
    } else {
      statsWarnings.slice(0, 10).forEach(w => console.log(`  ${w}`));
      console.log(`  ... and ${statsWarnings.length - 10} more warnings`);
    }
  }

  console.log('');
  console.log(`Categorized plugins:`);
  console.log(`  - 3+ years old: ${Object.keys(stats3Plus).length}`);
  console.log(`  - 2 years old: ${Object.keys(stats2Years).length}`);
  console.log(`  - 1 year old: ${Object.keys(stats1Year).length}`);
  console.log(`  - < 1 year old (current): ${Object.keys(currentStats).length}`);
  console.log('');

  // Write categorized stats files
  console.log(`Writing ${STATS_3_PLUS_FILE}...`);
  writeJsonFile(STATS_3_PLUS_FILE, stats3Plus);
  console.log(`✓ Written ${Object.keys(stats3Plus).length} entries to ${STATS_3_PLUS_FILE}`);

  console.log(`Writing ${STATS_2_YEARS_FILE}...`);
  writeJsonFile(STATS_2_YEARS_FILE, stats2Years);
  console.log(`✓ Written ${Object.keys(stats2Years).length} entries to ${STATS_2_YEARS_FILE}`);

  console.log(`Writing ${STATS_1_YEAR_FILE}...`);
  writeJsonFile(STATS_1_YEAR_FILE, stats1Year);
  console.log(`✓ Written ${Object.keys(stats1Year).length} entries to ${STATS_1_YEAR_FILE}`);

  // Update original stats file with current plugins only
  console.log(`Updating ${STATS_FILE}...`);
  writeJsonFile(STATS_FILE, currentStats);
  console.log(`✓ Updated ${STATS_FILE} with ${Object.keys(currentStats).length} entries`);

  // Read and parse plugins file
  console.log('');
  console.log(`Reading ${PLUGINS_FILE}...`);
  const pluginsData = readJsonFile(PLUGINS_FILE);
  
  if (!Array.isArray(pluginsData)) {
    throw new Error('Plugins file must be a JSON array');
  }

  // Categorize plugins by age
  const plugins3Plus = [];
  const plugins2Years = [];
  const plugins1Year = [];
  const currentPlugins = [];
  const allStatsPluginIds = new Set([
    ...pluginIds3Plus,
    ...pluginIds2Years,
    ...pluginIds1Year,
    ...Object.keys(currentStats)
  ]);
  const pluginsWarnings = [];
  const seenPluginIds = new Set();

  for (const plugin of pluginsData) {
    if (!plugin || typeof plugin !== 'object' || !plugin.id) {
      pluginsWarnings.push(`Skipping invalid plugin entry: ${JSON.stringify(plugin)}`);
      continue;
    }

    // Check for duplicate plugin IDs
    if (seenPluginIds.has(plugin.id)) {
      pluginsWarnings.push(`Duplicate plugin ID found: "${plugin.id}"`);
      continue;
    }
    seenPluginIds.add(plugin.id);

    if (pluginIds3Plus.has(plugin.id)) {
      plugins3Plus.push(plugin);
    } else if (pluginIds2Years.has(plugin.id)) {
      plugins2Years.push(plugin);
    } else if (pluginIds1Year.has(plugin.id)) {
      plugins1Year.push(plugin);
    } else if (allStatsPluginIds.has(plugin.id)) {
      // Plugin exists in stats (current), keep it
      currentPlugins.push(plugin);
    } else {
      // Plugin exists in plugins.json but not in stats.json
      // This could be a new plugin without stats yet, so keep it in current
      pluginsWarnings.push(`Plugin "${plugin.id}" exists in plugins.json but not in stats.json, keeping in current`);
      currentPlugins.push(plugin);
    }
  }

  // Log plugins warnings
  if (pluginsWarnings.length > 0) {
    console.log(`\nPlugins warnings (${pluginsWarnings.length} total):`);
    if (pluginsWarnings.length <= 20) {
      pluginsWarnings.forEach(w => console.log(`  ${w}`));
    } else {
      pluginsWarnings.slice(0, 10).forEach(w => console.log(`  ${w}`));
      console.log(`  ... and ${pluginsWarnings.length - 10} more warnings`);
    }
  }

  // Check for plugins in stats but not in plugins.json
  const pluginsInPluginsFile = new Set(pluginsData.map(p => p?.id).filter(Boolean));
  const statsOnlyPlugins = Array.from(allStatsPluginIds).filter(id => !pluginsInPluginsFile.has(id));
  if (statsOnlyPlugins.length > 0) {
    console.log(`\nNote: ${statsOnlyPlugins.length} plugins in stats file are not in plugins.json:`);
    if (statsOnlyPlugins.length <= 10) {
      statsOnlyPlugins.forEach(id => console.log(`  - ${id}`));
    } else {
      statsOnlyPlugins.slice(0, 10).forEach(id => console.log(`  - ${id}`));
      console.log(`  ... and ${statsOnlyPlugins.length - 10} more`);
    }
  }

  console.log('');
  console.log(`Categorized plugins:`);
  console.log(`  - 3+ years old: ${plugins3Plus.length}`);
  console.log(`  - 2 years old: ${plugins2Years.length}`);
  console.log(`  - 1 year old: ${plugins1Year.length}`);
  console.log(`  - < 1 year old (current): ${currentPlugins.length}`);
  console.log('');

  // Write categorized plugins files
  console.log(`Writing ${PLUGINS_3_PLUS_FILE}...`);
  writeJsonFile(PLUGINS_3_PLUS_FILE, plugins3Plus);
  console.log(`✓ Written ${plugins3Plus.length} entries to ${PLUGINS_3_PLUS_FILE}`);

  console.log(`Writing ${PLUGINS_2_YEARS_FILE}...`);
  writeJsonFile(PLUGINS_2_YEARS_FILE, plugins2Years);
  console.log(`✓ Written ${plugins2Years.length} entries to ${PLUGINS_2_YEARS_FILE}`);

  console.log(`Writing ${PLUGINS_1_YEAR_FILE}...`);
  writeJsonFile(PLUGINS_1_YEAR_FILE, plugins1Year);
  console.log(`✓ Written ${plugins1Year.length} entries to ${PLUGINS_1_YEAR_FILE}`);

  // Update original plugins file with current plugins only
  console.log(`Updating ${PLUGINS_FILE}...`);
  writeJsonFile(PLUGINS_FILE, currentPlugins);
  console.log(`✓ Updated ${PLUGINS_FILE} with ${currentPlugins.length} entries`);

  console.log('');
  console.log('Done!');

} catch (error) {
  console.error('\nFatal error:', error.message);
  console.error(error.stack);
  process.exit(1);
}

