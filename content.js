// ===== IMPORTS & DEPENDENCIES =====
// This is a self-contained content script, no external imports needed.

// ===== CONFIGURATION & CONSTANTS & STATE =====

// Selector for the target container (where the map is located)
const CARD_SELECTOR = 'div.content.style-scope.yta-audience-online-card';
// Selector for the chart container (used for observation and data extraction)
const CHART_CONTAINER_SELECTOR = 'yta-audience-online-chart';
// Selector for the individual heatmap cells
const CHART_CELL_SELECTOR = 'yta-audience-online-chart .cell';
// ID for the container holding the filterable detailed table body
const TABLE_BODY_ID = 'detailed-analysis-table-body';

// Global state to hold the raw extracted data and the main injection container
let rawAnalysisData = [];
let injectionContainer = null;

/**
 * Maps the observed opacity (Alpha channel in RGBA) to an activity level.
 * Keys are opacity values (strings).
 */
const ACTIVITY_MAP = {
    '1': { level: 'Most Viewers', description: 'Most Viewers', color: 'rgba(145, 47, 192, 1)' },
    '0.65': { level: 'Many Viewers', description: 'Many Viewers', color: 'rgba(145, 47, 192, 0.65)' },
    '0.35': { level: 'Some Viewers', description: 'Some Viewers', color: 'rgba(145, 47, 192, 0.35)' },
    '0.15': { level: 'Few Viewers', description: 'Few Viewers', color: 'rgba(145, 47, 192, 0.15)' },
    '0.05': { level: 'Very Few Viewers', description: 'Very Few Viewers', color: 'rgba(145, 47, 192, 0.05)' }
};

// Define the order for activity filter display (Highest activity first)
const ACTIVITY_ORDER = ['1', '0.65', '0.35', '0.15', '0.05'];
const DEFAULT_ACTIVITY_FILTER = '1'; 

// Map of day labels extracted from the chart to English display names
const DAY_MAP = {
    'all': 'All Days',
    'Sun': 'Sunday',
    'Mon': 'Monday',
    'Tue': 'Tuesday',
    'Wed': 'Wednesday',
    'Thu': 'Thursday',
    'Fri': 'Friday',
    'Sat': 'Saturday',
};
const DEFAULT_DAY_FILTER = 'all';

// Define opacities considered for optimal publishing time (Most Viewers and Many Viewers)
const PEAK_OPACITIES = ['1', '0.65'];

// ===== UTILITY FUNCTIONS (Time and Color Helpers) =====

/**
 * Parses the RGBA style string from the cell to extract the opacity (alpha value).
 * @param {string} rgbaString - e.g., "background:rgba(145, 47, 192, 0.65);"
 * @returns {string | null} The alpha value as a string (e.g., "0.65" or "1").
 */
function getOpacityFromRGBA(rgbaString) {
    const match = rgbaString.match(/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*([\d.]+)\s*\)/);
    return match ? match[1] : null;
}

/**
 * Converts an RGB tuple to a standard Hex color string.
 */
function rgbToHex(r, g, b) {
    const toHex = (c) => Math.round(Number(c)).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Converts a string time (e.g., "3:00 PM") to a new time N minutes earlier.
 * This function is used to calculate the recommended publishing time.
 * @param {string} timeStr - The time string (e.g., "1:00 PM").
 * @param {number} minutesToSubtract - Minutes to subtract (e.g., 30 or 180).
 * @returns {string} The recommended publish time.
 */
function calculatePublishTime(timeStr, minutesToSubtract) {
    const [time, period] = timeStr.split(' ');
    let [hour, minute] = time.split(':').map(Number);
    
    // Convert to 24-hour format
    if (period === 'PM' && hour !== 12) {
        hour += 12;
    } else if (period === 'AM' && hour === 12) {
        hour = 0;
    }

    let date = new Date();
    date.setHours(hour, minute, 0, 0);

    // Subtract minutes
    date.setMinutes(date.getMinutes() - minutesToSubtract);

    // Convert back to 12-hour format
    let newHour = date.getHours();
    const newMinute = date.getMinutes();
    
    const newPeriod = newHour >= 12 ? 'PM' : 'AM';
    const displayHour = newHour % 12 === 0 ? 12 : newHour % 12;

    return `${displayHour}:${newMinute.toString().padStart(2, '0')} ${newPeriod}`;
}


// ===== CORE BUSINESS LOGIC (Data Extraction and Analysis) =====

/**
 * Extracts the full dataset from the YouTube chart cells.
 */
function extractData() {
    const chartContainer = document.querySelector(CHART_CONTAINER_SELECTOR);
    if (!chartContainer) return [];
    
    // Extract day labels (Sun, Mon, etc.) which are keys in DAY_MAP
    const dayLabels = Array.from(chartContainer.querySelectorAll('.day-label')).map(el => el.textContent.trim());
    const cells = Array.from(document.querySelectorAll(CHART_CELL_SELECTOR));
    const data = [];

    const activityKeys = Object.keys(ACTIVITY_MAP);

    for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        
        const dayIndex = Math.floor(i / 24) % dayLabels.length;
        const hourIndex = i % 24;
        
        const day = dayLabels[dayIndex] || `Day ${dayIndex + 1}`;
        const hour = `${(hourIndex % 12 === 0 ? 12 : hourIndex % 12)}:00 ${hourIndex < 12 ? 'AM' : 'PM'}`;

        const style = cell.getAttribute('style');
        const opacity = style ? getOpacityFromRGBA(style) : null;
        
        if (opacity && activityKeys.includes(opacity)) {
            const match = ACTIVITY_MAP[opacity];
            const rgbaMatch = match.color.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
            let hexColor = 'N/A';
            if (rgbaMatch) {
                hexColor = rgbToHex(rgbaMatch[1], rgbaMatch[2], rgbaMatch[3]);
            }

            data.push({
                day: day,
                time: hour,
                opacity: opacity,
                color: match.color,
                level: match.description,
                hex: hexColor
            });
        }
    }
    return data;
}

/**
 * Groups data by day and suggests optimal publish times based on peak activity level.
 * - 'Most Viewers' (opacity '1'): 3 hours (180 mins) before the block starts.
 * - 'Many Viewers' (opacity '0.65'): 30 minutes before the block starts.
 * @param {Array<Object>} data - The extracted chart data.
 * @returns {{[day: string]: Array<{time: string, peakType: 'Most' | 'Many'}>}} Suggested publish times per day.
 */
function analyzeAndSuggestTimes(data) {
    const dailyPicks = {};
    const groupedByDay = data.reduce((acc, item) => {
        acc[item.day] = acc[item.day] || [];
        acc[item.day].push(item);
        return acc;
    }, {});

    for (const day in groupedByDay) {
        const dayData = groupedByDay[day];
        const suggestions = [];
        let isInsidePeakBlock = false;

        for (let i = 0; i < dayData.length; i++) {
            const item = dayData[i];
            const isPeak = PEAK_OPACITIES.includes(item.opacity); // '1' or '0.65'

            if (isPeak && !isInsidePeakBlock) {
                let minutesToSubtract = 30; // Default for 'Many Viewers'
                let peakType = 'Many';

                if (item.opacity === '1') {
                    minutesToSubtract = 180; // 3 hours for 'Most Viewers'
                    peakType = 'Most';
                } 

                const recommendedTime = calculatePublishTime(item.time, minutesToSubtract);
                
                // Store recommendation along with the peak type
                suggestions.push({
                    time: recommendedTime,
                    peakType: peakType
                });
                
                isInsidePeakBlock = true;
            } else if (!isPeak && isInsidePeakBlock) {
                isInsidePeakBlock = false;
            }
        }
        dailyPicks[day] = suggestions;
    }
    // Sort keys based on defined Day Map order for consistent UI display
    const sortedDailyPicks = {};
    Object.keys(DAY_MAP).filter(key => key !== 'all').forEach(dayAbbr => {
        if (dailyPicks[dayAbbr]) {
            sortedDailyPicks[dayAbbr] = dailyPicks[dayAbbr];
        }
    });

    return sortedDailyPicks;
}


// ===== DOM MANIPULATION & RENDERING =====

/**
 * Finds and prepares the main injection point.
 */
function getInjectionPoint() {
    const card = document.querySelector(CARD_SELECTOR);
    if (!card) return null;

    let injectionDiv = document.getElementById('youtube-analytics-color-analyzer');
    if (injectionDiv) {
        injectionDiv.remove();
    }

    const hr = card.querySelector('hr.short-divider');
    
    injectionDiv = document.createElement('div');
    injectionDiv.id = 'youtube-analytics-color-analyzer';
    injectionDiv.style.marginTop = '20px';
    injectionDiv.style.marginBottom = '20px';
    
    if (hr) {
        card.insertBefore(injectionDiv, hr);
    } else {
        card.appendChild(injectionDiv);
    }
    
    return injectionDiv;
}

/**
 * Generates the HTML for the detailed data table rows based on the filtered data.
 */
function generateTableRows(filteredData) {
    // Re-check theme inside here as it's a render function
    const isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const rowSeparatorColor = isDarkMode ? '#383838' : '#eee';
    const mainTextColor = isDarkMode ? '#f0f0f0' : '#333';
    const purpleTextColor = isDarkMode ? '#b592f7' : '#912FC0';
    const cellBorderColor = isDarkMode ? '#555' : '#ccc';
    const fadeTextColor = isDarkMode ? '#aaa' : '#999';

    if (filteredData.length === 0) {
        return `
            <tr>
                <td colspan="5" style="padding: 20px; text-align: center; color: ${fadeTextColor}; font-weight: 500; direction: ltr;">
                    No data found with this filter combination.
                </td>
            </tr>
        `;
    }

    return filteredData.map(item => {
        const backgroundStyle = item.color.replace(/, 1\)/, ')');
        
        return `
            <tr style="border-bottom: 1px solid ${rowSeparatorColor};">
                <td style="padding: 10px; text-align: left; color: ${mainTextColor};">${item.day} (${item.time})</td>
                <td style="padding: 10px; font-weight: bold; text-align: center; color: ${purpleTextColor};">${item.level}</td>
                <td style="padding: 10px; text-align: center; font-family: monospace; color: ${mainTextColor};">${item.opacity}</td>
                <td style="padding: 10px; text-align: left; font-family: monospace; direction: ltr; color: ${mainTextColor};">
                    <span style="display: inline-block; width: 10px; height: 10px; background: ${backgroundStyle}; border: 1px solid ${cellBorderColor}; margin-right: 5px;"></span>
                    ${item.color.replace(/ /g, '')}
                </td>
                <td style="padding: 10px; text-align: left; font-family: monospace; color: ${mainTextColor}; direction: ltr;">${item.hex}</td>
            </tr>
        `;
    }).join('');
}

/**
 * Filters the global raw data and re-renders the detailed table body.
 * Reads filter values directly from the DOM.
 */
function filterAndRenderTable() {
    const tableBody = document.getElementById(TABLE_BODY_ID);
    const activityFilter = document.getElementById('activity-filter');
    const dayFilter = document.getElementById('day-filter');
    
    if (!tableBody || !rawAnalysisData.length || !activityFilter || !dayFilter) return;

    const activityValue = activityFilter.value;
    const dayValue = dayFilter.value;

    // 1. Apply Dual Filtering
    const filteredData = rawAnalysisData.filter(item => {
        const activityMatch = (activityValue === 'all' || item.opacity === activityValue);
        const dayMatch = (dayValue === 'all' || item.day === dayValue);
        
        return activityMatch && dayMatch;
    });

    // 2. Render and inject new rows
    tableBody.innerHTML = generateTableRows(filteredData);
}

/**
 * Generates the static structure of the report, including filters and legend.
 */
function generateReportStructure(recommendations) {
    // 1. Theme Detection and Variable Setup
    const isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    const theme = {
        mainBg: isDarkMode ? '#1e1e1e' : '#fff',
        mainText: isDarkMode ? '#f0f0f0' : '#333',
        cardBorder: isDarkMode ? '#5a5a5a' : '#ddd',
        purpleText: isDarkMode ? '#b592f7' : '#912FC0',
        lightBg: isDarkMode ? '#2c2c2c' : '#f7f3ff', // Light background for contrast blocks
        tableHeaderBg: isDarkMode ? '#3a3a3a' : '#e0e0e0',
        tableBorder: isDarkMode ? '#383838' : '#ccc',
        separator: isDarkMode ? '#333' : '#f0f0f0',
        fadeText: isDarkMode ? '#aaa' : '#999',
    };

    // --- RECOMMENDATIONS GENERATION ---
    const recRows = Object.entries(recommendations).map(([day, suggestions]) => {
        
        // Render the suggestion items with specific logic text and color coding
        const timeList = suggestions.length > 0 
            ? suggestions.map(s => {
                const logicText = s.peakType === 'Most' 
                    ? 'Best Time (3 hours before)' 
                    : 'Appropriate Time (30 minutes before)';
                
                // Color codes for suggestions are based on activity type, then adapted for dark mode contrast
                const timeBorder = s.peakType === 'Most' ? '#81c784' : '#60a5fa'; // Same border for both modes
                
                const finalTimeBg = s.peakType === 'Most' 
                    ? (isDarkMode ? '#0a3011' : '#e6ffed') // Dark green or light green
                    : (isDarkMode ? '#0a1d35' : '#e6f7ff'); // Dark blue or light blue

                const finalTimeColor = s.peakType === 'Most' 
                    ? (isDarkMode ? '#81c784' : '#007a33') // Light green or dark green text
                    : (isDarkMode ? '#60a5fa' : '#1e3a8a'); // Light blue or dark blue text
                
                const finalLogicColor = isDarkMode ? '#aaa' : '#555';

                return `
                    <div style="display: flex; flex-direction: column; align-items: flex-start; margin-right: 15px; margin-bottom: 5px; min-width: 120px;">
                        <span style="background-color: ${finalTimeBg}; color: ${finalTimeColor}; padding: 4px 8px; border-radius: 4px; font-weight: bold; font-family: monospace; direction: ltr; border: 1px solid ${timeBorder};">${s.time}</span>
                        <span style="font-size: 0.8rem; color: ${finalLogicColor}; margin-top: 2px;">${logicText}</span>
                    </div>
                `;
            }).join('')
            : `<span style="color: ${theme.fadeText};">No specific hourly recommendation exists (low or scattered activity)</span>`;
        
        return `
            <div style="display: flex; align-items: flex-start; margin-bottom: 12px; border-bottom: 1px solid ${theme.separator}; padding-bottom: 8px;">
                <span style="font-weight: 700; min-width: 60px; color: ${theme.purpleText}; text-align: left;">${DAY_MAP[day] || day}:</span>
                <div style="flex-grow: 1; display: flex; flex-wrap: wrap; text-align: left; margin-left: 15px;">${timeList}</div>
            </div>
        `;
    }).join('');
    
    const recommendationSection = `
        <div style="padding: 15px; border: 3px solid ${theme.purpleText}; background: ${theme.mainBg}; border-radius: 8px; margin-bottom: 25px; direction: ltr; color: ${theme.mainText};">
            <h4 style="margin-top: 0; font-size: 1.2rem; color: ${theme.purpleText}; text-align: left;">🚀 Suggested Best Video Publish Times = Appropriate Time Before Peak Start</h4>
            <p style="font-size: 0.9rem; color: ${theme.mainText}; margin-top: 5px; margin-bottom: 15px;">
                These hours are calculated based on different levels of your viewers' activity. **It is recommended** to publish 3 hours earlier for 'Most Viewers' and 30 minutes earlier for 'Many Viewers'.
            </p>
            <div style="background-color: ${theme.lightBg}; padding: 10px; border-radius: 4px; border: 1px solid ${theme.cardBorder}; color: ${theme.mainText};">
                ${recRows}
            </div>
        </div>
    `;

    // --- LEGEND GENERATION ---
    const sortedLevels = ACTIVITY_ORDER.map(opacity => ACTIVITY_MAP[opacity]).filter(Boolean); // Use the defined order
    
    const activityLegend = sortedLevels.map(item => {
        const rgbaMatch = item.color.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
        let hexColor = 'N/A';
        if (rgbaMatch) {
            hexColor = rgbToHex(rgbaMatch[1], rgbaMatch[2], rgbaMatch[3]);
        }
        const colorWithAlpha = item.color.replace(/, 1\)/, ')');

        return `
            <div style="display: flex; align-items: center; margin-bottom: 5px; direction: ltr; text-align: left;">
                <span style="display: inline-block; width: 15px; height: 15px; background: ${colorWithAlpha}; border: 1px solid ${isDarkMode ? '#555' : '#333'}; margin-right: 10px; border-radius: 2px;"></span>
                <span style="font-weight: 500; min-width: 100px; color: ${theme.mainText};">${item.description}</span>
                <span style="color: ${theme.fadeText}; font-family: monospace; margin-left: auto; direction: ltr;">Opacity: ${getOpacityFromRGBA(item.color)} | HEX: ${hexColor}</span>
            </div>
        `;
    }).join('');

    // --- FILTER OPTIONS GENERATION ---
    
    // 1. Activity Options (Ordered as requested)
    const activityOptions = ACTIVITY_ORDER.map(opacity => {
        const item = ACTIVITY_MAP[opacity];
        const isDefault = opacity === DEFAULT_ACTIVITY_FILTER; 
        return `<option value="${opacity}" ${isDefault ? 'selected' : ''}>${item.description}</option>`;
    }).join('');
    const allActivityOption = `<option value="all">All Times</option>`;
    const finalActivityOptions = allActivityOption + activityOptions;

    // 2. Day Options
    // Extract unique day abbreviations from raw data for display order
    const availableDays = Array.from(new Set(rawAnalysisData.map(d => d.day)));
    const dayOptions = availableDays.map(dayAbbr => {
        const dayName = DAY_MAP[dayAbbr] || dayAbbr;
        return `<option value="${dayAbbr}">${dayName}</option>`;
    }).join('');
    const allDayOption = `<option value="all" selected>${DAY_MAP['all']}</option>`;
    const finalDayOptions = allDayOption + dayOptions;


    // --- DETAILED TABLE STRUCTURE ---
    const detailSection = `
        <div style="font-family: Tahoma, Arial, sans-serif; padding: 20px; border: 1px solid ${theme.cardBorder}; background: ${theme.mainBg}; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.2); direction: ltr; color: ${theme.mainText};">
            <h3 style="margin-top: 0; border-bottom: 3px solid ${theme.purpleText}; padding-bottom: 10px; font-size: 1.5rem; color: ${theme.mainText}; text-align: left;">
                <span style="color: ${theme.purpleText}; margin-right: 10px;">📊</span> Full Color Spectrum Analysis of Viewers' Hours (Viewers Activity Detailed Analysis)
            </h3>

            <div style="margin-bottom: 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 20px;">
                <div style="display: flex; align-items: center;">
                    <label for="day-filter" style="font-weight: 600; color: ${theme.mainText}; margin-right: 10px; font-size: 0.9rem;">Day of the Week:</label>
                    <select id="day-filter" style="padding: 8px 12px; border-radius: 4px; border: 1px solid ${theme.cardBorder}; background-color: ${theme.lightBg}; color: ${theme.mainText}; min-width: 150px; font-family: Tahoma, Arial, sans-serif;">
                        ${finalDayOptions}
                    </select>
                </div>

                <div style="display: flex; align-items: center;">
                    <label for="activity-filter" style="font-weight: 600; color: ${theme.mainText}; margin-right: 10px; font-size: 0.9rem;">Activity Level:</label>
                    <select id="activity-filter" style="padding: 8px 12px; border-radius: 4px; border: 1px solid ${theme.cardBorder}; background-color: ${theme.lightBg}; color: ${theme.mainText}; min-width: 200px; font-family: Tahoma, Arial, sans-serif;">
                        ${finalActivityOptions}
                    </select>
                </div>
            </div>


            <div style="margin-bottom: 20px; padding: 15px; background: ${theme.lightBg}; border-radius: 6px;">
                <h4 style="margin-top: 0; font-size: 1.1rem; color: ${theme.mainText}; text-align: left;">Activity Level Guide Based on Color Opacity</h4>
                ${activityLegend}
            </div>

            <table style="width: 100%; border-collapse: collapse; font-size: 0.9rem; direction: ltr; text-align: left;">
                <thead>
                    <tr style="background-color: ${theme.tableHeaderBg}; color: ${theme.mainText};">
                        <th style="padding: 12px; border: 1px solid ${theme.cardBorder}; text-align: left; width: 25%;">Day & Time (Day & Time)</th>
                        <th style="padding: 12px; border: 1px solid ${theme.cardBorder}; text-align: center; width: 20%;">Activity Level (Activity Level)</th>
                        <th style="padding: 12px; border: 1px solid ${theme.cardBorder}; text-align: center; width: 15%;">Opacity Value (Opacity)</th>
                        <th style="padding: 12px; border: 1px solid ${theme.cardBorder}; text-align: left; direction: ltr; width: 25%;">RGBA Code (Color Code)</th>
                        <th style="padding: 12px; border: 1px solid ${theme.cardBorder}; text-align: left; direction: ltr; width: 15%;">HEX Code (Base Color)</th>
                    </tr>
                </thead>
                <tbody id="${TABLE_BODY_ID}" style="color: ${theme.mainText};">
                    </tbody>
            </table>
            <p style="font-size: 0.8rem; color: ${theme.fadeText}; margin-top: 15px; text-align: left;">*The main color code is constant (145, 47, 192), the activity level is only determined by changing the opacity value.</p>
        </div>
    `;

    return recommendationSection + detailSection;
}

/**
 * Core function to run the analysis, inject the report structure, and attach event listeners.
 */
function injectAnalysis() {
    console.log('YouTube Analytics Color Analyzer: Starting analysis and injection...');
    
    injectionContainer = getInjectionPoint();
    if (!injectionContainer) {
        console.error('Injection point could not be determined. Check DOM structure.');
        return;
    }

    try {
        // 1. Extract and store raw data globally
        rawAnalysisData = extractData();
        if (rawAnalysisData.length === 0) {
             injectionContainer.innerHTML = '<p style="color: red; padding: 20px; text-align: center; direction: ltr;">Error: Viewers chart data was not found. Has the chart loaded completely?</p>';
             return;
        }

        // 2. Analyze and generate recommendations
        // NOTE: The analyzeAndSuggestTimes now returns sorted results by day (Sun-Sat)
        const recommendations = analyzeAndSuggestTimes(rawAnalysisData);
        
        // 3. Inject the static report structure
        injectionContainer.innerHTML = generateReportStructure(recommendations); 
        
        // 4. Attach event listeners and perform initial render
        const activityFilter = document.getElementById('activity-filter');
        const dayFilter = document.getElementById('day-filter');

        const filterListener = () => filterAndRenderTable();
        
        if (activityFilter) {
            activityFilter.addEventListener('change', filterListener);
        }
        if (dayFilter) {
            dayFilter.addEventListener('change', filterListener);
        }
        
        // Initial table render with default filters
        filterAndRenderTable();
        
        console.log('YouTube Analytics Color Analyzer injected successfully. Dual filter listeners attached.');

    } catch (e) {
        console.error('Failed to run analytics extraction:', e);
        injectionContainer.innerHTML = `<p style="color: red; padding: 20px; text-align: center; direction: ltr;">Error in data extraction: ${e.message}. Please check the page and reload.</p>`;
    }
}


// ===== INITIALIZATION & STARTUP (Handling dynamic loading/SPA navigation) =====

/**
 * Uses MutationObserver to wait for the crucial chart element to be ready,
 * as YouTube Studio loads content dynamically.
 */
function waitForChartAndRun() {
    const targetNode = document.body;
    const config = { childList: true, subtree: true };

    let initialRunComplete = false;
    const callback = (mutationsList, observer) => {
        const chart = document.querySelector(CHART_CONTAINER_SELECTOR);
        const injectionTarget = document.querySelector(CARD_SELECTOR);

        if (chart && injectionTarget && !initialRunComplete) {
            console.log('Target elements found. Disconnecting observer and running analysis.');
            observer.disconnect();
            initialRunComplete = true;
            
            setTimeout(() => {
                injectAnalysis();
            }, 750); 
        }
    };

    const observer = new MutationObserver(callback);
    observer.observe(targetNode, config);

    if (document.querySelector(CHART_CONTAINER_SELECTOR) && document.querySelector(CARD_SELECTOR) && !initialRunComplete) {
        injectAnalysis();
    }
}

// 5. EXECUTION & SPA NAVIGATION HANDLING
waitForChartAndRun();

let lastUrl = location.href;
new MutationObserver(() => {
  const url = location.href;
  if (url !== lastUrl && url.includes('/analytics/tab-build_audience/period-default')) {
    lastUrl = url;
    console.log('URL change detected to the target analytics page. Re-running analysis...');
    const oldInjectedElement = document.getElementById('youtube-analytics-color-analyzer');
    if (oldInjectedElement) {
        oldInjectedElement.remove();
    }
    waitForChartAndRun();
  } else if (url !== lastUrl && !url.includes('/analytics/tab-build_audience/period-default')) {
      const injectedElement = document.getElementById('youtube-analytics-color-analyzer');
      if (injectedElement) {
          injectedElement.remove();
          console.log('Injected analysis removed as page changed.');
      }
      lastUrl = url;
  }
}).observe(document.body, { subtree: true, childList: true });