#!/usr/bin/env node

/**
 * Script to verify that all plugins from the original community-plugins.json
 * and community-plugin-stats.json are still present after categorization.
 * 
 * This script:
 * 1. Reads the original plugin lists from git HEAD
 * 2. Collects all current plugin IDs from:
 *    - community-plugins.json
 *    - community-plugin-stats.json
 *    - older-plugins/community-plugins-*.json
 *    - older-plugins/community-plugin-stats-*.json
 * 3. Compares to find any missing plugins
 * 4. Generates a detailed verification report
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT_DIR = path.join(__dirname, '..');
const PLUGINS_FILE = path.join(ROOT_DIR, 'community-plugins.json');
const STATS_FILE = path.join(ROOT_DIR, 'community-plugin-stats.json');
const OLDER_PLUGINS_DIR = path.join(ROOT_DIR, 'older-plugins');

/**
 * Safely reads and parses JSON from a file
 */
function readJsonFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    console.error(`Error reading ${filePath}:`, error.message);
    return null;
  }
}

/**
 * Gets plugin IDs from a plugins array
 */
function getPluginIdsFromArray(pluginsArray) {
  if (!Array.isArray(pluginsArray)) {
    return new Set();
  }
  return new Set(pluginsArray.map(p => p?.id).filter(Boolean));
}

/**
 * Gets plugin IDs from a stats object
 */
function getPluginIdsFromStats(statsObj) {
  if (!statsObj || typeof statsObj !== 'object' || Array.isArray(statsObj)) {
    return new Set();
  }
  return new Set(Object.keys(statsObj));
}

/**
 * Gets original plugin IDs from git HEAD
 */
function getOriginalPluginIds() {
  try {
    // Check if git is available and we're in a git repo
    try {
      execSync('git rev-parse --git-dir', { encoding: 'utf8', stdio: 'pipe' });
    } catch (error) {
      throw new Error('Not in a git repository or git is not available');
    }
    
    const pluginsContent = execSync('git show HEAD:community-plugins.json', { encoding: 'utf8', stdio: 'pipe' });
    const statsContent = execSync('git show HEAD:community-plugin-stats.json', { encoding: 'utf8', stdio: 'pipe' });
    
    const originalPlugins = JSON.parse(pluginsContent);
    const originalStats = JSON.parse(statsContent);
    
    const pluginIds = getPluginIdsFromArray(originalPlugins);
    const statsIds = getPluginIdsFromStats(originalStats);
    
    return {
      plugins: pluginIds,
      stats: statsIds,
      pluginsCount: pluginIds.size,
      statsCount: statsIds.size,
      originalPluginsData: originalPlugins,
      originalStatsData: originalStats
    };
  } catch (error) {
    console.error('Error reading original files from git:', error.message);
    throw error;
  }
}

/**
 * Collects all current plugin IDs from all files
 */
function getCurrentPluginIds() {
  const currentPlugins = readJsonFile(PLUGINS_FILE);
  const currentStats = readJsonFile(STATS_FILE);
  
  const allPluginIds = new Set();
  const allStatsIds = new Set();
  const fileBreakdown = {
    current: { plugins: 0, stats: 0 },
    '1-years': { plugins: 0, stats: 0 },
    '2-years': { plugins: 0, stats: 0 },
    '3-plus-years': { plugins: 0, stats: 0 }
  };
  
  // Current files
  if (currentPlugins) {
    const ids = getPluginIdsFromArray(currentPlugins);
    ids.forEach(id => allPluginIds.add(id));
    fileBreakdown.current.plugins = ids.size;
  }
  
  if (currentStats) {
    const ids = getPluginIdsFromStats(currentStats);
    ids.forEach(id => allStatsIds.add(id));
    fileBreakdown.current.stats = ids.size;
  }
  
  // Older plugins files
  const olderFiles = [
    { name: '1-years', plugins: 'community-plugins-1-years.json', stats: 'community-plugin-stats-1-years.json' },
    { name: '2-years', plugins: 'community-plugins-2-years.json', stats: 'community-plugin-stats-2-years.json' },
    { name: '3-plus-years', plugins: 'community-plugins-3-plus-years.json', stats: 'community-plugin-stats-3-plus-years.json' }
  ];
  
  for (const { name, plugins: pluginsFile, stats: statsFile } of olderFiles) {
    const pluginsPath = path.join(OLDER_PLUGINS_DIR, pluginsFile);
    const statsPath = path.join(OLDER_PLUGINS_DIR, statsFile);
    
    const plugins = readJsonFile(pluginsPath);
    const stats = readJsonFile(statsPath);
    
    if (plugins) {
      const ids = getPluginIdsFromArray(plugins);
      ids.forEach(id => allPluginIds.add(id));
      fileBreakdown[name].plugins = ids.size;
    }
    
    if (stats) {
      const ids = getPluginIdsFromStats(stats);
      ids.forEach(id => allStatsIds.add(id));
      fileBreakdown[name].stats = ids.size;
    }
  }
  
  return {
    plugins: allPluginIds,
    stats: allStatsIds,
    pluginsCount: allPluginIds.size,
    statsCount: allStatsIds.size,
    fileBreakdown
  };
}

/**
 * Finds plugins that are in one set but not the other
 */
function findMissing(originalSet, currentSet) {
  const missing = [];
  for (const id of originalSet) {
    if (!currentSet.has(id)) {
      missing.push(id);
    }
  }
  return missing.sort();
}


/**
 * Checks for duplicates between different files
 */
function checkForDuplicates(current) {
  const duplicates = {
    plugins: [],
    stats: [],
    betweenOlderFiles: { plugins: [], stats: [] }
  };
  
  // Use the already-read current data if available
  const currentPlugins = readJsonFile(PLUGINS_FILE);
  const currentStats = readJsonFile(STATS_FILE);
  
  // Check for duplicates between current and older files
  if (currentPlugins) {
    const currentIds = getPluginIdsFromArray(currentPlugins);
    for (const id of currentIds) {
      // Check if this ID exists in any older file
      const olderFiles = [
        'community-plugins-1-years.json',
        'community-plugins-2-years.json',
        'community-plugins-3-plus-years.json'
      ];
      
      for (const file of olderFiles) {
        const olderPlugins = readJsonFile(path.join(OLDER_PLUGINS_DIR, file));
        if (olderPlugins) {
          const olderIds = getPluginIdsFromArray(olderPlugins);
          if (olderIds.has(id)) {
            duplicates.plugins.push({ id, file });
          }
        }
      }
    }
  }
  
  if (currentStats) {
    const currentIds = getPluginIdsFromStats(currentStats);
    for (const id of currentIds) {
      const olderFiles = [
        'community-plugin-stats-1-years.json',
        'community-plugin-stats-2-years.json',
        'community-plugin-stats-3-plus-years.json'
      ];
      
      for (const file of olderFiles) {
        const olderStats = readJsonFile(path.join(OLDER_PLUGINS_DIR, file));
        if (olderStats) {
          const olderIds = getPluginIdsFromStats(olderStats);
          if (olderIds.has(id)) {
            duplicates.stats.push({ id, file });
          }
        }
      }
    }
  }
  
  // Check for duplicates BETWEEN older files
  const olderPluginsFiles = [
    { name: '1-years', file: 'community-plugins-1-years.json' },
    { name: '2-years', file: 'community-plugins-2-years.json' },
    { name: '3-plus-years', file: 'community-plugins-3-plus-years.json' }
  ];
  
  for (let i = 0; i < olderPluginsFiles.length; i++) {
    const file1 = olderPluginsFiles[i];
    const plugins1 = readJsonFile(path.join(OLDER_PLUGINS_DIR, file1.file));
    if (!plugins1) continue;
    
    const ids1 = getPluginIdsFromArray(plugins1);
    for (let j = i + 1; j < olderPluginsFiles.length; j++) {
      const file2 = olderPluginsFiles[j];
      const plugins2 = readJsonFile(path.join(OLDER_PLUGINS_DIR, file2.file));
      if (!plugins2) continue;
      
      const ids2 = getPluginIdsFromArray(plugins2);
      for (const id of ids1) {
        if (ids2.has(id)) {
          duplicates.betweenOlderFiles.plugins.push({ id, file1: file1.name, file2: file2.name });
        }
      }
    }
  }
  
  // Same for stats files
  const olderStatsFiles = [
    { name: '1-years', file: 'community-plugin-stats-1-years.json' },
    { name: '2-years', file: 'community-plugin-stats-2-years.json' },
    { name: '3-plus-years', file: 'community-plugin-stats-3-plus-years.json' }
  ];
  
  for (let i = 0; i < olderStatsFiles.length; i++) {
    const file1 = olderStatsFiles[i];
    const stats1 = readJsonFile(path.join(OLDER_PLUGINS_DIR, file1.file));
    if (!stats1) continue;
    
    const ids1 = getPluginIdsFromStats(stats1);
    for (let j = i + 1; j < olderStatsFiles.length; j++) {
      const file2 = olderStatsFiles[j];
      const stats2 = readJsonFile(path.join(OLDER_PLUGINS_DIR, file2.file));
      if (!stats2) continue;
      
      const ids2 = getPluginIdsFromStats(stats2);
      for (const id of ids1) {
        if (ids2.has(id)) {
          duplicates.betweenOlderFiles.stats.push({ id, file1: file1.name, file2: file2.name });
        }
      }
    }
  }
  
  return duplicates;
}

/**
 * Analyzes missing plugins to determine which category they should be in
 */
function analyzeMissingPlugins(missingPlugins, originalStatsData) {
  if (!originalStatsData) {
    return null;
  }
  
  try {
    const now = Date.now();
    const oneYear = 365 * 24 * 60 * 60 * 1000;
    const twoYears = 2 * oneYear;
    const threeYears = 3 * oneYear;
    
    const oneYearAgo = now - oneYear;
    const twoYearsAgo = now - twoYears;
    const threeYearsAgo = now - threeYears;
    
    const analysis = {
      '3-plus-years': [],
      '2-years': [],
      '1-year': [],
      'current': [],
      'no-stats': []
    };
    
    for (const id of missingPlugins) {
      const pluginStats = originalStatsData[id];
      if (!pluginStats) {
        analysis['no-stats'].push(id);
        continue;
      }
      
      const updated = pluginStats.updated;
      if (!updated || typeof updated !== 'number') {
        analysis['3-plus-years'].push(id);
        continue;
      }
      
      if (updated < threeYearsAgo) {
        analysis['3-plus-years'].push(id);
      } else if (updated < twoYearsAgo) {
        analysis['2-years'].push(id);
      } else if (updated < oneYearAgo) {
        analysis['1-year'].push(id);
      } else {
        analysis['current'].push(id);
      }
    }
    
    return analysis;
  } catch (error) {
    console.error('Error analyzing missing plugins:', error.message);
    return null;
  }
}

/**
 * Generates a detailed report
 */
function generateReport(original, current, missingPlugins, missingStats, duplicates, analysis) {
  const report = [];
  
  report.push('PLUGIN VERIFICATION REPORT');
  report.push('='.repeat(50));
  report.push('');
  
  report.push('ORIGINAL STATE (from git HEAD):');
  report.push(`- community-plugins.json: ${original.pluginsCount} plugins`);
  report.push(`- community-plugin-stats.json: ${original.statsCount} plugins`);
  report.push('');
  
  report.push('CURRENT STATE:');
  report.push(`- community-plugins.json: ${current.fileBreakdown.current.plugins} plugins (current)`);
  report.push(`- community-plugin-stats.json: ${current.fileBreakdown.current.stats} plugins (current)`);
  report.push(`- older-plugins/community-plugins-1-years.json: ${current.fileBreakdown['1-years'].plugins} plugins`);
  report.push(`- older-plugins/community-plugin-stats-1-years.json: ${current.fileBreakdown['1-years'].stats} plugins`);
  report.push(`- older-plugins/community-plugins-2-years.json: ${current.fileBreakdown['2-years'].plugins} plugins`);
  report.push(`- older-plugins/community-plugin-stats-2-years.json: ${current.fileBreakdown['2-years'].stats} plugins`);
  report.push(`- older-plugins/community-plugins-3-plus-years.json: ${current.fileBreakdown['3-plus-years'].plugins} plugins`);
  report.push(`- older-plugins/community-plugin-stats-3-plus-years.json: ${current.fileBreakdown['3-plus-years'].stats} plugins`);
  report.push('');
  
  const totalAccounted = current.fileBreakdown.current.plugins + 
                         current.fileBreakdown['1-years'].plugins + 
                         current.fileBreakdown['2-years'].plugins + 
                         current.fileBreakdown['3-plus-years'].plugins;
  
  report.push(`TOTAL ACCOUNTED FOR: ${totalAccounted} plugins`);
  report.push(`MISSING FROM PLUGINS: ${missingPlugins.length} plugins`);
  report.push(`MISSING FROM STATS: ${missingStats.length} plugins`);
  report.push('');
  
  if (missingPlugins.length > 0 || missingStats.length > 0) {
    report.push('ISSUE IDENTIFIED:');
    
    if (missingPlugins.length > 0) {
      report.push(`- ${missingPlugins.length} plugins are missing from plugins files`);
    }
    if (missingStats.length > 0) {
      report.push(`- ${missingStats.length} plugins are missing from stats files`);
    }
    
    if (analysis) {
      report.push('');
      report.push('MISSING PLUGINS BREAKDOWN BY EXPECTED CATEGORY:');
      report.push(`- Should be in 3-plus-years: ${analysis['3-plus-years'].length}`);
      report.push(`- Should be in 2-years: ${analysis['2-years'].length}`);
      report.push(`- Should be in 1-year: ${analysis['1-year'].length}`);
      report.push(`- Should be in current: ${analysis['current'].length}`);
      report.push(`- No stats available: ${analysis['no-stats'].length}`);
    }
    
    report.push('');
    report.push('VERIFICATION:');
    
    if (duplicates.plugins.length > 0) {
      report.push(`- WARNING: Found ${duplicates.plugins.length} duplicate plugins between current and older files`);
    } else {
      report.push('- ✓ No duplicates found between current and older files');
    }
    
    if (duplicates.stats.length > 0) {
      report.push(`- WARNING: Found ${duplicates.stats.length} duplicate stats between current and older files`);
    } else {
      report.push('- ✓ No duplicate stats found between current and older files');
    }
    
    // More efficient comparison using Sets
    const missingPluginsSet = new Set(missingPlugins);
    const missingStatsSet = new Set(missingStats);
    const pluginsOnlyInStats = missingPlugins.filter(id => !missingStatsSet.has(id));
    const statsOnlyInPlugins = missingStats.filter(id => !missingPluginsSet.has(id));
    
    if (pluginsOnlyInStats.length > 0) {
      report.push(`- WARNING: ${pluginsOnlyInStats.length} plugins missing from plugins.json but present in stats`);
    }
    if (statsOnlyInPlugins.length > 0) {
      report.push(`- WARNING: ${statsOnlyInPlugins.length} plugins missing from stats.json but present in plugins`);
    }
    if (missingPlugins.length === missingStats.length && 
        missingPlugins.length > 0 &&
        missingPlugins.every((id, i) => id === missingStats[i])) {
      report.push('- ✓ Missing plugins match exactly between plugins.json and stats.json');
    }
    
    // Check for duplicates between older files
    if (duplicates.betweenOlderFiles.plugins.length > 0) {
      report.push(`- WARNING: Found ${duplicates.betweenOlderFiles.plugins.length} plugins duplicated between older files`);
    }
    if (duplicates.betweenOlderFiles.stats.length > 0) {
      report.push(`- WARNING: Found ${duplicates.betweenOlderFiles.stats.length} stats duplicated between older files`);
    }
  } else {
    report.push('✓ VERIFICATION PASSED:');
    report.push('- All plugins are accounted for');
    report.push('- No missing plugins detected');
  }
  
  if (missingPlugins.length > 0) {
    report.push('');
    report.push('RECOMMENDATION:');
    if (analysis && analysis['3-plus-years'].length === missingPlugins.length) {
      report.push('All missing plugins should be in the 3-plus-years files.');
      report.push('The move-old-plugins.js script may need to be run again, or there');
      report.push('was a bug when writing the 3-plus-years files.');
    } else {
      report.push('Review the missing plugins list and ensure they are properly');
      report.push('categorized in the appropriate older-plugins files.');
    }
  }
  
  return report.join('\n');
}

/**
 * Main execution
 */
function main() {
  try {
    console.log('Reading original plugin lists from git HEAD...');
    const original = getOriginalPluginIds();
    console.log(`✓ Found ${original.pluginsCount} original plugins`);
    
    // Validate that plugins and stats counts match
    if (original.pluginsCount !== original.statsCount) {
      console.warn(`⚠ WARNING: Original plugins count (${original.pluginsCount}) doesn't match stats count (${original.statsCount})`);
    }
    
    console.log('\nCollecting current plugin IDs from all files...');
    const current = getCurrentPluginIds();
    console.log(`✓ Found ${current.pluginsCount} current plugins`);
    
    // Validate that current plugins and stats counts match
    if (current.pluginsCount !== current.statsCount) {
      console.warn(`⚠ WARNING: Current plugins count (${current.pluginsCount}) doesn't match stats count (${current.statsCount})`);
    }
    
    console.log('\nComparing plugin lists...');
    const missingPlugins = findMissing(original.plugins, current.plugins);
    const missingStats = findMissing(original.stats, current.stats);
    
    console.log('\nChecking for duplicates...');
    const duplicates = checkForDuplicates(current);
    
    console.log('\nAnalyzing missing plugins...');
    const analysis = missingPlugins.length > 0 ? analyzeMissingPlugins(missingPlugins, original.originalStatsData) : null;
    
    console.log('\nGenerating report...');
    const report = generateReport(original, current, missingPlugins, missingStats, duplicates, analysis);
    
    // Write report to file
    const reportPath = path.join(ROOT_DIR, 'plugin-verification-report.txt');
    fs.writeFileSync(reportPath, report + '\n', 'utf8');
    console.log(`✓ Report written to ${reportPath}`);
    
    // Write missing plugins list to file
    if (missingPlugins.length > 0) {
      const missingListPath = path.join(ROOT_DIR, 'missing-plugins-list.txt');
      fs.writeFileSync(missingListPath, missingPlugins.join('\n') + '\n', 'utf8');
      console.log(`✓ Missing plugins list written to ${missingListPath}`);
    }
    
    // Print report to console
    console.log('\n' + report);
    
    // Exit with error code if plugins are missing
    if (missingPlugins.length > 0 || missingStats.length > 0) {
      process.exit(1);
    }
    
  } catch (error) {
    console.error('\nFatal error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };

