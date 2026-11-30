/* Default (starter) links shown to anyone who hasn't saved their own yet.
   Edit the JSON below. It is a .js file (not .json) so the app also works when index.html is opened straight from disk.
   Keep the first and last lines as they are. */
window.QLH_DEFAULT_LINKS = {
  "app": "quick-links-hub",
  "version": 1,
  "categories": [
    { "name": "Work", "color": "#3e63dd" },
    { "name": "Dev", "color": "#12a594" },
    { "name": "Reference", "color": "#8e4ec6" },
    { "name": "Media", "color": "#e5484d" },
    { "name": "Personal", "color": "#ffb300" }
  ],
  "links": [
    { "title": "Gmail", "url": "https://mail.google.com", "description": "Email inbox", "category": "Work", "tags": ["email", "google"], "favorite": true },
    { "title": "Google Calendar", "url": "https://calendar.google.com", "description": "Schedule and meetings", "category": "Work", "tags": ["google", "planning"] },
    { "title": "Google Drive", "url": "https://drive.google.com", "description": "Files and shared documents", "category": "Work", "tags": ["google", "files"] },
    { "title": "Slack", "url": "https://slack.com/signin", "description": "Team chat", "category": "Work", "tags": ["chat"] },

    { "title": "GitHub", "url": "https://github.com", "description": "Code repositories", "category": "Dev", "tags": ["code", "git"], "favorite": true },
    { "title": "Claude", "url": "https://claude.ai", "description": "AI assistant", "category": "Dev", "tags": ["ai"], "favorite": true },
    { "title": "Stack Overflow", "url": "https://stackoverflow.com", "description": "Programming Q&A", "category": "Dev", "tags": ["code", "help"] },
    { "title": "R Data Squared", "url": "https://www.rdatasquared.com", "description": "Small apps that run in your browser", "category": "Dev", "tags": ["apps"] },

    { "title": "MDN Web Docs", "url": "https://developer.mozilla.org", "description": "HTML, CSS and JavaScript reference", "category": "Reference", "tags": ["code", "docs"] },
    { "title": "Wikipedia", "url": "https://wikipedia.org", "description": "The free encyclopedia", "category": "Reference", "tags": ["docs"] },
    { "title": "Can I use", "url": "https://caniuse.com", "description": "Browser support tables", "category": "Reference", "tags": ["code", "docs"] },

    { "title": "YouTube", "url": "https://youtube.com", "description": "Video platform", "category": "Media", "tags": ["video"] },
    { "title": "Spotify", "url": "https://open.spotify.com", "description": "Music and podcasts", "category": "Media", "tags": ["music"] },

    { "title": "Google Maps", "url": "https://maps.google.com", "description": "Directions and places", "category": "Personal", "tags": ["google", "travel"] },
    { "title": "Weather", "url": "https://weather.gov", "description": "Forecasts", "category": "Personal", "tags": ["daily"] }
  ]
};
