// ===== CONFIGURATION & CONSTANTS =====
// Mapping opacity (Alpha channel in RGBA) to Activity Level (observed from YouTube's tooltips)
const ACTIVITY_MAP = {
    '1': { level: 'Most Viewers', english: 'Most Viewers', color: 'rgba(145, 47, 192, 1)' },
    '0.65': { level: 'Many Viewers', english: 'Many Viewers', color: 'rgba(145, 47, 192, 0.65)' },
    '0.35': { level: 'Some Viewers', english: 'Some Viewers', color: 'rgba(145, 47, 192, 0.35)' },
    '0.15': { level: 'Few Viewers', english: 'Few Viewers', color: 'rgba(145, 47, 192, 0.15)' },
    '0.05': { level: 'Very Few Viewers', english: 'Very Few Viewers', color: 'rgba(145, 47, 192, 0.05)' }
};

// ===== UTILITY FUNCTIONS =====

/**
 * Extracts RGBA components and converts the base color (RGB) to HEX.
 * @param {string} rgbaString - e.g., "rgba(145, 47, 192, 0.65)"
 * @returns {{opacity: string, hex: string, rgb: string}}
 */
function parseColorDetails(rgbaString) {
    const match = rgbaString.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
    if (!match) return { opacity: 'N/A', hex: 'N/A', rgb: 'N/A' };
    
    const [_, r, g, b, a] = match.map(c => c.trim());
    
    // Function to convert RGB component to two-digit hex string
    const toHex = (c) => parseInt(c).toString(16).padStart(2, '0');
    const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    
    return {
        opacity: a,
        hex: hex,
        rgb: `${r}, ${g}, ${b}`
    };
}


/**
 * Generates and injects the color legend into the popup window.
 */
function renderLegend() {
    const container = document.getElementById('legend-container');
    if (!container) return;

    // Convert map to array, and sort by opacity descending (highest activity first)
    const sortedLevels = Object.values(ACTIVITY_MAP).sort((a, b) => 
        parseFloat(parseColorDetails(b.color).opacity) - parseFloat(parseColorDetails(a.color).opacity)
    );
    
    const legendHtml = sortedLevels.map(item => {
        const details = parseColorDetails(item.color);
        // Use the RGBA string with the alpha for the color box background
        const colorWithAlpha = item.color.replace(/, 1\)/, ')');

        return `
            <div class="legend-item">
                <div class="color-box" style="background: ${colorWithAlpha};"></div>
                <div class="details">
                    <span class="level"><span style="color: #912FC0;">${item.level}</span></span>
                    <span class="code">Opacity: ${details.opacity} | RGB: ${details.rgb}</span>
                    <span class="code">Base HEX: ${details.hex}</span>
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = legendHtml;
}

// 2. EXECUTION
// Wait for the HTML content to be loaded before manipulating the DOM
document.addEventListener('DOMContentLoaded', renderLegend);