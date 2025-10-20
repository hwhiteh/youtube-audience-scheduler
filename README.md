# YouTube Analytics Color Analyzer (Color Spectrum Analysis)

This project is a browser extension designed for YouTube Studio that enhances the default Audience chart (When your viewers are on YouTube) by providing a detailed breakdown of the color spectrum and offering optimized publishing time recommendations.

The official YouTube chart only uses different opacities of purple to indicate viewer activity, making it hard to interpret the exact level and timing. This extension extracts the raw opacity data, translates it into clear activity levels (e.g., "Most Viewers"), and generates a filterable, detailed analysis table, along with suggested upload times.

## 🚀 Features

* **Optimal Time Recommendations:** Provides suggested video publishing times based on peak activity blocks, calculating a 3-hour buffer for 'Most Viewers' and a 30-minute buffer for 'Many Viewers' blocks.
* **Detailed Data Table:** Presents all 168 hourly data points (7 days x 24 hours) in a structured table format.
* **Filtering and Sorting:** Allows filtering the data table by Day of the Week and Activity Level (Opacity) for focused analysis.
* **Color Legend:** Clearly maps each color opacity value to its corresponding Activity Level (e.g., `Opacity: 1` = Most Viewers).
* **Theming:** Supports both Light and Dark modes based on the user's YouTube Studio theme settings.

## ⚙️ Installation

This is a Chrome/Chromium-based browser extension.

1.  **Download Files:** Clone or download this repository.
2.  **Open Chrome Extensions:** Navigate to `chrome://extensions` in your browser.
3.  **Enable Developer Mode:** Toggle the "Developer mode" switch in the top right corner.
4.  **Load Unpacked:** Click the "Load unpacked" button.
5.  **Select Folder:** Select the folder containing the downloaded project files (`manifest.json`, `content.js`, etc.).

The extension is now installed and active.

## 💻 Usage

1.  Open **YouTube Studio**.
2.  Navigate to **Analytics** -> **Audience** (or the corresponding tab that contains the "When your viewers are on YouTube" chart).
3.  The extension will automatically inject the "Color Spectrum Analysis" section with recommendations and the detailed table **above** the short divider line.
4.  Use the **filters** (Day of the Week and Activity Level) to narrow down the hourly data in the table.

## 🎨 Color Mapping / Legend

The chart's base color is constant (`#912FC0` or `RGB: 145, 47, 192`). The activity level is determined **only** by the RGBA Alpha channel (Opacity):

| Opacity | Activity Level | Description | Recommended Action |
| :---: | :--- | :--- | :--- |
| **1** | Most Viewers | Highest viewer activity. | Publish **3 hours** before the start of this block. |
| **0.65** | Many Viewers | High viewer activity. | Publish **30 minutes** before the start of this block. |
| **0.35** | Some Viewers | Moderate viewer activity. | |
| **0.15** | Few Viewers | Low viewer activity. | |
| **0.05** | Very Few Viewers | Very low viewer activity. | |

***

### 2. `manifest.json`

(Same as provided in the previous response, with English translations.)

```json
{

  "manifest_version": 3,
  "name": "YouTube Analytics Color Analyzer (Color Spectrum Analysis)",
  "version": "1.0",
  "description": "Analyzes the YouTube Studio Audience chart colors and times, displaying the breakdown on the page for better scheduling decisions.",
  

  "icons": {
    "16": "icon16.png",
    "48": "icon48.png",
    "128": "icon128.png"
  },
  

  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icon16.png",
      "48": "icon48.png"
    },
    "default_title": "Color Analysis Guide"
  },
  

  "content_scripts": [
    {
      "matches": [
        "[https://studio.youtube.com/channel/*/analytics/tab-build_audience/period-default](https://studio.youtube.com/channel/*/analytics/tab-build_audience/period-default)"
      ],
      "js": ["content.js"]
    }
  ]
}