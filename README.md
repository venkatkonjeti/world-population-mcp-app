# World Population Insights MCP App

An interactive MCP (Model Context Protocol) application that visualizes world population data with hierarchical drill-down charts. Built with React, Recharts, and the MCP Apps SDK, it runs inside Claude Desktop and lets users explore population data from World level down to State/Province level.

## Features

- **Hierarchical drill-down**: World &rarr; Region &rarr; Country &rarr; State/Province
- **Live data**: Fetches current population figures from the World Bank API, with hardcoded fallback data if the API is unavailable
- **State/province detail**: Subdivision data for 15+ major countries via hardcoded census data and Wikipedia API scraping
- **Adaptive charts**: Pie chart for small datasets (&le;6 items), horizontal bar chart for larger ones
- **Breadcrumb navigation**: Click any ancestor in the breadcrumb trail to jump back
- **Send to Chat**: Share the current view (with full hierarchy context) back to the Claude conversation
- **Dark mode**: Respects the host's `prefers-color-scheme` setting

## Project Structure

```
data-insights-mcp-app/
├── src/
│   ├── mcp-app.tsx            # Main React component (interactive UI)
│   ├── mcp-app.module.css     # CSS Modules styles (light/dark themes)
│   ├── population-data.ts     # PopulationNode type & formatPopulation()
│   ├── global.css             # Global CSS reset/base
│   └── vite-env.d.ts          # Vite client type declarations
├── server.ts                  # MCP server: tools, resources, data fetching
├── main.ts                    # Entry point: stdio & HTTP transport setup
├── mcp-app.html               # HTML template for the React app
├── vite.config.ts             # Vite config (singlefile plugin for bundling)
├── tsconfig.json              # TypeScript config (frontend + shared)
├── tsconfig.server.json       # TypeScript config (server declarations)
├── build-server.mjs           # esbuild script for server bundling
├── package.json               # Dependencies and npm scripts
├── run-server.cmd             # Windows convenience script
└── dist/                      # Build output (gitignored)
    ├── index.js               # Executable entry point (shebang)
    ├── server.js              # Bundled MCP server
    ├── server.d.ts            # Server type declarations
    └── mcp-app.html           # Self-contained single-file React app
```

## Prerequisites

- **Node.js** &ge; 18
- **npm** &ge; 9
- **Claude Desktop** (for running the app as an MCP server)

## Setup

```bash
# Clone the repository
git clone <repo-url>
cd data-insights-mcp-app

# Install dependencies
npm install

# Build the project
npm run build
```

The build runs four steps in sequence:
1. `tsc --noEmit` &mdash; type-check all TypeScript
2. `vite build` &mdash; bundle the React frontend into a single HTML file (`dist/mcp-app.html`)
3. `tsc -p tsconfig.server.json` &mdash; emit server type declarations
4. `node build-server.mjs` &mdash; bundle server code with esbuild (`dist/index.js`, `dist/server.js`)

## Configuring in Claude Desktop

Add the following to your Claude Desktop MCP server configuration file:

- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "world-population-insights": {
      "command": "node",
      "args": ["/absolute/path/to/data-insights-mcp-app/dist/index.js", "--stdio"]
    }
  }
}
```

Replace `/absolute/path/to/data-insights-mcp-app` with the actual path on your machine. On Windows use forward slashes or escaped backslashes:

```json
{
  "mcpServers": {
    "world-population-insights": {
      "command": "node",
      "args": ["C:/repos/data-insights-mcp-app/dist/index.js", "--stdio"]
    }
  }
}
```

After saving the config, restart Claude Desktop.

## Running the Server

### Stdio mode (used by Claude Desktop)

```bash
node dist/index.js --stdio
```

### HTTP mode (for development/testing)

```bash
# Production build + serve
npm start

# Or just serve (if already built)
npm run serve

# Development mode with file watching
npm run dev
```

In HTTP mode the server listens on `http://localhost:3002/mcp` by default. Set the `PORT` environment variable to change the port.

## npm Scripts

| Script        | Description                                                |
|---------------|------------------------------------------------------------|
| `npm run build` | Type-check, bundle frontend, emit declarations, bundle server |
| `npm run serve` | Run the server directly with `tsx` (no build needed)       |
| `npm start`     | Build then serve                                           |
| `npm run dev`   | Development mode: Vite watch + server with hot reload      |

## Testing

### Verify the build

```bash
npm run build
```

A successful build produces no errors and generates files in `dist/`.

### Test in Claude Desktop

1. Configure the server in Claude Desktop (see above) and restart.
2. Ask Claude something like:
   - *"Show me world population data"*
   - *"Show me population insights for Asia"*
   - *"Show population data for India"*
3. Claude will call the `population-insights` tool and open the interactive UI.

![World Population Tool](./images/calude-tool.png "Tool Configuration on Claude Desktop")

### Manual walkthrough

1. **World view**: The app starts showing all regions as a pie chart. Click a region (e.g., "Asia") to drill down.
2. **Region view**: Shows countries as a bar chart. Click a country (e.g., "India") to drill down.
3. **Country view**: Fetches state/province data via the `get-subdivision-data` tool and shows a bar chart of states.
4. **State view**: Click any state bar (e.g., "Uttar Pradesh") to navigate to its detail view showing population.
5. **Send to Chat**: Click "Send Current View to Chat" at any level. The message includes full hierarchy context (Region, Country, State) and population breakdown.
6. **Navigation**: Use the breadcrumb trail or "Back" button to navigate up.

![World Population Tool Chat](./images/calude-tool-chat-1.png "Chat Experience on Claude Desktop")

### Test with HTTP transport

```bash
npm run dev
```

Then use an MCP client that supports Streamable HTTP transport, pointing at `http://localhost:3002/mcp`.

## Architecture

### Data Flow

```
Claude Desktop (user prompt)
       │
       ▼
MCP Server (server.ts)
  ├── population-insights tool
  │     └── Fetches World Bank API → builds region/country hierarchy
  │
  └── get-subdivision-data tool (hidden from model, app-only)
        └── Returns state/province data from hardcoded + Wikipedia sources
       │
       ▼
React Frontend (src/mcp-app.tsx)
  ├── Renders interactive charts (Recharts)
  ├── Handles drill-down navigation
  └── "Send to Chat" → sends formatted message back to Claude
```

### MCP Tools

| Tool | Visibility | Description |
|------|-----------|-------------|
| `population-insights` | Model + App | Main tool. Accepts optional `region` and `country` parameters. Returns full population tree. |
| `get-subdivision-data` | App only | Called by the frontend when drilling into a country. Returns state/province breakdown. |

### Data Sources

| Source | Coverage | Notes |
|--------|----------|-------|
| World Bank API | All countries, current year | Primary source; falls back to hardcoded data on failure |
| Hardcoded census data | 15 countries, top 15 states each | USA, India, China, Brazil, Indonesia, Japan, Germany, UK, France, Mexico, Russia, Nigeria, Australia, Canada, South Africa |
| Wikipedia API | Countries with subdivisions >5M population | Scraped from "List of first-level administrative divisions by population" |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Recharts, CSS Modules |
| Server | Node.js, Express 5, MCP SDK |
| Build | Vite 6, esbuild, TypeScript 5.7 |
| MCP | `@modelcontextprotocol/sdk`, `@modelcontextprotocol/ext-apps` |
| Validation | Zod 4 |

## License

ISC
