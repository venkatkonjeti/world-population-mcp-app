import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult, ReadResourceResult } from "@modelcontextprotocol/sdk/types.js";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const DIST_DIR = import.meta.filename.endsWith(".ts")
  ? path.join(import.meta.dirname, "dist")
  : import.meta.dirname;

// Region groupings for countries (ISO 3166-1 alpha-3 codes)
const REGION_MAPPING: Record<string, string[]> = {
  "Asia": ["CHN", "IND", "IDN", "PAK", "BGD", "JPN", "PHL", "VNM", "TUR", "IRN", "THA", "MMR", "KOR", "IRQ", "AFG", "SAU", "UZB", "MYS", "NPL", "YEM", "PRK", "TWN", "LKA", "KAZ", "SYR"],
  "Europe": ["RUS", "DEU", "GBR", "FRA", "ITA", "ESP", "UKR", "POL", "ROU", "NLD", "BEL", "CZE", "GRC", "PRT", "SWE", "HUN", "AUT", "CHE", "BGR", "SRB", "DNK", "FIN", "NOR", "IRL", "HRV"],
  "North America": ["USA", "MEX", "CAN", "GTM", "CUB", "HTI", "DOM", "HND", "NIC", "SLV", "CRI", "PAN", "JAM", "PRI", "TTO"],
  "South America": ["BRA", "COL", "ARG", "PER", "VEN", "CHL", "ECU", "BOL", "PRY", "URY", "GUY", "SUR"],
  "Africa": ["NGA", "ETH", "EGY", "COD", "TZA", "ZAF", "KEN", "UGA", "DZA", "SDN", "MAR", "AGO", "GHA", "MOZ", "MDG", "CIV", "CMR", "NER", "MLI", "BFA", "MWI", "ZMB", "SEN", "ZWE", "TCD"],
  "Oceania": ["AUS", "PNG", "NZL", "FJI", "SLB", "VUT", "NCL", "PYF", "WSM", "GUM"],
};

interface PopulationNode {
  name: string;
  population: number;
  children?: PopulationNode[];
}

// Subdivision data for major countries (approximate 2023-2024 data)
const SUBDIVISION_DATA: Record<string, PopulationNode[]> = {
  "United States": [
    { name: "California", population: 39538223 },
    { name: "Texas", population: 29145505 },
    { name: "Florida", population: 21538187 },
    { name: "New York", population: 20201249 },
    { name: "Pennsylvania", population: 13002700 },
    { name: "Illinois", population: 12812508 },
    { name: "Ohio", population: 11799448 },
    { name: "Georgia", population: 10711908 },
    { name: "North Carolina", population: 10439388 },
    { name: "Michigan", population: 10077331 },
    { name: "New Jersey", population: 9288994 },
    { name: "Virginia", population: 8631393 },
    { name: "Washington", population: 7614893 },
    { name: "Arizona", population: 7151502 },
    { name: "Massachusetts", population: 7029917 },
  ],
  "India": [
    { name: "Uttar Pradesh", population: 231502578 },
    { name: "Maharashtra", population: 123144223 },
    { name: "Bihar", population: 127620879 },
    { name: "West Bengal", population: 99609303 },
    { name: "Madhya Pradesh", population: 85358965 },
    { name: "Tamil Nadu", population: 77841267 },
    { name: "Rajasthan", population: 79502477 },
    { name: "Karnataka", population: 67562686 },
    { name: "Gujarat", population: 63872399 },
    { name: "Andhra Pradesh", population: 53903393 },
    { name: "Odisha", population: 46356334 },
    { name: "Telangana", population: 39362732 },
    { name: "Kerala", population: 35699443 },
    { name: "Jharkhand", population: 38593948 },
    { name: "Assam", population: 35607039 },
  ],
  "China": [
    { name: "Guangdong", population: 126012510 },
    { name: "Shandong", population: 101527453 },
    { name: "Henan", population: 99365519 },
    { name: "Jiangsu", population: 84748016 },
    { name: "Sichuan", population: 83674866 },
    { name: "Hebei", population: 74610235 },
    { name: "Hunan", population: 66444864 },
    { name: "Zhejiang", population: 64567588 },
    { name: "Anhui", population: 61027171 },
    { name: "Hubei", population: 57752557 },
    { name: "Guangxi", population: 50126804 },
    { name: "Yunnan", population: 47209277 },
    { name: "Jiangxi", population: 45188635 },
    { name: "Liaoning", population: 42591407 },
    { name: "Fujian", population: 41540086 },
  ],
  "Brazil": [
    { name: "São Paulo", population: 46649132 },
    { name: "Minas Gerais", population: 21411923 },
    { name: "Rio de Janeiro", population: 17463349 },
    { name: "Bahia", population: 14985284 },
    { name: "Paraná", population: 11597484 },
    { name: "Rio Grande do Sul", population: 11466630 },
    { name: "Pernambuco", population: 9674793 },
    { name: "Ceará", population: 9240580 },
    { name: "Pará", population: 8777124 },
    { name: "Santa Catarina", population: 7338473 },
    { name: "Maranhão", population: 7153262 },
    { name: "Goiás", population: 7206589 },
    { name: "Amazonas", population: 4269995 },
    { name: "Espírito Santo", population: 4108508 },
    { name: "Paraíba", population: 4059905 },
  ],
  "Indonesia": [
    { name: "West Java", population: 48683861 },
    { name: "East Java", population: 40665696 },
    { name: "Central Java", population: 36516035 },
    { name: "North Sumatra", population: 14799361 },
    { name: "Banten", population: 11904562 },
    { name: "Jakarta", population: 10562088 },
    { name: "South Sulawesi", population: 9073509 },
    { name: "Lampung", population: 9007848 },
    { name: "South Sumatra", population: 8496124 },
    { name: "Riau", population: 6394087 },
    { name: "East Kalimantan", population: 3766039 },
    { name: "West Sumatra", population: 5534472 },
    { name: "Aceh", population: 5371532 },
    { name: "Papua", population: 4303707 },
    { name: "Bali", population: 4317404 },
  ],
  "Japan": [
    { name: "Tokyo", population: 13960000 },
    { name: "Kanagawa", population: 9237337 },
    { name: "Osaka", population: 8837685 },
    { name: "Aichi", population: 7483128 },
    { name: "Saitama", population: 7337330 },
    { name: "Chiba", population: 6259067 },
    { name: "Hyogo", population: 5465002 },
    { name: "Hokkaido", population: 5224614 },
    { name: "Fukuoka", population: 5101556 },
    { name: "Shizuoka", population: 3633202 },
    { name: "Ibaraki", population: 2867009 },
    { name: "Hiroshima", population: 2799702 },
    { name: "Kyoto", population: 2578087 },
    { name: "Miyagi", population: 2301996 },
    { name: "Niigata", population: 2201272 },
  ],
  "Germany": [
    { name: "North Rhine-Westphalia", population: 17925570 },
    { name: "Bavaria", population: 13140183 },
    { name: "Baden-Württemberg", population: 11103043 },
    { name: "Lower Saxony", population: 8003421 },
    { name: "Hesse", population: 6293154 },
    { name: "Saxony", population: 4056941 },
    { name: "Rhineland-Palatinate", population: 4098391 },
    { name: "Berlin", population: 3644826 },
    { name: "Schleswig-Holstein", population: 2910875 },
    { name: "Brandenburg", population: 2531071 },
    { name: "Saxony-Anhalt", population: 2180684 },
    { name: "Thuringia", population: 2120237 },
    { name: "Hamburg", population: 1853935 },
    { name: "Mecklenburg-Vorpommern", population: 1610774 },
    { name: "Saarland", population: 983991 },
  ],
  "United Kingdom": [
    { name: "England", population: 56550138 },
    { name: "Scotland", population: 5454000 },
    { name: "Wales", population: 3107500 },
    { name: "Northern Ireland", population: 1903100 },
  ],
  "France": [
    { name: "Île-de-France", population: 12213447 },
    { name: "Auvergne-Rhône-Alpes", population: 8078652 },
    { name: "Hauts-de-France", population: 5962662 },
    { name: "Nouvelle-Aquitaine", population: 6010289 },
    { name: "Occitanie", population: 5973969 },
    { name: "Grand Est", population: 5556219 },
    { name: "Provence-Alpes-Côte d'Azur", population: 5081101 },
    { name: "Pays de la Loire", population: 3838012 },
    { name: "Normandie", population: 3322757 },
    { name: "Bretagne", population: 3373835 },
    { name: "Bourgogne-Franche-Comté", population: 2795301 },
    { name: "Centre-Val de Loire", population: 2572853 },
    { name: "Corse", population: 344679 },
  ],
  "Mexico": [
    { name: "State of Mexico", population: 16992418 },
    { name: "Mexico City", population: 9209944 },
    { name: "Jalisco", population: 8348151 },
    { name: "Veracruz", population: 8112505 },
    { name: "Puebla", population: 6583278 },
    { name: "Guanajuato", population: 6166934 },
    { name: "Chiapas", population: 5543828 },
    { name: "Nuevo León", population: 5784442 },
    { name: "Michoacán", population: 4748846 },
    { name: "Oaxaca", population: 4132148 },
    { name: "Chihuahua", population: 3741869 },
    { name: "Guerrero", population: 3540685 },
    { name: "Tamaulipas", population: 3527735 },
    { name: "Baja California", population: 3769020 },
    { name: "Sinaloa", population: 3026943 },
  ],
  "Russia": [
    { name: "Moscow", population: 12655050 },
    { name: "Moscow Oblast", population: 7708499 },
    { name: "Krasnodar Krai", population: 5687378 },
    { name: "Saint Petersburg", population: 5384342 },
    { name: "Sverdlovsk Oblast", population: 4290067 },
    { name: "Rostov Oblast", population: 4181486 },
    { name: "Bashkortostan", population: 4013786 },
    { name: "Tatarstan", population: 3894284 },
    { name: "Chelyabinsk Oblast", population: 3442810 },
    { name: "Nizhny Novgorod Oblast", population: 3176552 },
    { name: "Samara Oblast", population: 3154164 },
    { name: "Dagestan", population: 3133303 },
    { name: "Krasnoyarsk Krai", population: 2855899 },
    { name: "Kemerovo Oblast", population: 2604281 },
    { name: "Novosibirsk Oblast", population: 2785836 },
  ],
  "Nigeria": [
    { name: "Lagos", population: 15388000 },
    { name: "Kano", population: 14324000 },
    { name: "Oyo", population: 7840864 },
    { name: "Rivers", population: 7303924 },
    { name: "Kaduna", population: 8252366 },
    { name: "Katsina", population: 7831319 },
    { name: "Ogun", population: 5217716 },
    { name: "Jigawa", population: 5828163 },
    { name: "Borno", population: 5860183 },
    { name: "Benue", population: 5741815 },
    { name: "Delta", population: 5663362 },
    { name: "Niger", population: 5556247 },
    { name: "Imo", population: 5408756 },
    { name: "Akwa Ibom", population: 5482177 },
    { name: "Anambra", population: 5527809 },
  ],
  "Australia": [
    { name: "New South Wales", population: 8166369 },
    { name: "Victoria", population: 6613700 },
    { name: "Queensland", population: 5322100 },
    { name: "Western Australia", population: 2762200 },
    { name: "South Australia", population: 1820500 },
    { name: "Tasmania", population: 571500 },
    { name: "Australian Capital Territory", population: 454500 },
    { name: "Northern Territory", population: 250600 },
  ],
  "Canada": [
    { name: "Ontario", population: 14826276 },
    { name: "Quebec", population: 8604495 },
    { name: "British Columbia", population: 5214805 },
    { name: "Alberta", population: 4442879 },
    { name: "Manitoba", population: 1383765 },
    { name: "Saskatchewan", population: 1179844 },
    { name: "Nova Scotia", population: 1019725 },
    { name: "New Brunswick", population: 789225 },
    { name: "Newfoundland and Labrador", population: 525972 },
    { name: "Prince Edward Island", population: 164318 },
    { name: "Northwest Territories", population: 44895 },
    { name: "Yukon", population: 42986 },
    { name: "Nunavut", population: 39407 },
  ],
  "South Africa": [
    { name: "Gauteng", population: 16098571 },
    { name: "KwaZulu-Natal", population: 11513575 },
    { name: "Western Cape", population: 7113776 },
    { name: "Eastern Cape", population: 6676590 },
    { name: "Limpopo", population: 5926724 },
    { name: "Mpumalanga", population: 4743584 },
    { name: "North West", population: 4108816 },
    { name: "Free State", population: 2928903 },
    { name: "Northern Cape", population: 1303047 },
  ],
};

async function fetchWorldBankData(): Promise<{ data: PopulationNode; source: string }> {
  const year = new Date().getFullYear() - 1;

  try {
    const response = await fetch(
      `https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?date=${year}&format=json&per_page=300`
    );

    if (!response.ok) {
      throw new Error(`World Bank API error: ${response.status}`);
    }

    const data = await response.json() as [unknown, Array<{
      country: { id: string; value: string };
      value: number | null;
    }>];

    if (!data[1]) {
      throw new Error("No data returned from World Bank API");
    }

    const countryPopMap = new Map<string, { name: string; population: number }>();

    for (const entry of data[1]) {
      if (entry.value && entry.country.id.length === 3) {
        countryPopMap.set(entry.country.id, {
          name: entry.country.value,
          population: entry.value,
        });
      }
    }

    // Pre-fetch Wikipedia data so we know which countries have subdivision data
    let wikiCountries = new Set<string>();
    try {
      const wikiData = await fetchWikipediaSubdivisions();
      wikiCountries = new Set(wikiData.keys());
    } catch {
      // Wikipedia unavailable, continue with hardcoded data only
    }

    const regions: PopulationNode[] = [];
    let worldPopulation = 0;

    for (const [regionName, countryCodes] of Object.entries(REGION_MAPPING)) {
      const countries: PopulationNode[] = [];
      let regionPopulation = 0;

      for (const code of countryCodes) {
        const countryData = countryPopMap.get(code);
        if (countryData) {
          // Check if we have subdivision data (hardcoded or from Wikipedia)
          const lookupName = COUNTRY_NAME_ALIASES[countryData.name] || countryData.name;
          const hasSubdivisions =
            SUBDIVISION_DATA[countryData.name] !== undefined ||
            wikiCountries.has(lookupName);
          countries.push({
            name: countryData.name,
            population: countryData.population,
            // Mark that this country has drilldown available
            children: hasSubdivisions ? [] : undefined,
          });
          regionPopulation += countryData.population;
        }
      }

      countries.sort((a, b) => b.population - a.population);

      if (countries.length > 0) {
        regions.push({
          name: regionName,
          population: regionPopulation,
          children: countries,
        });
        worldPopulation += regionPopulation;
      }
    }

    regions.sort((a, b) => b.population - a.population);

    return {
      data: {
        name: "World",
        population: worldPopulation,
        children: regions,
      },
      source: `World Bank API (${year} data)`,
    };
  } catch (error) {
    console.error("Failed to fetch World Bank data:", error);
    return {
      data: getFallbackData(),
      source: "Sample Data (API unavailable)",
    };
  }
}

// Cache for Wikipedia subdivision data (fetched once, reused for all countries)
let wikiSubdivisionCache: Map<string, PopulationNode[]> | null = null;
let wikiCacheTimestamp = 0;
const WIKI_CACHE_TTL = 1000 * 60 * 60; // 1 hour

async function fetchWikipediaSubdivisions(): Promise<Map<string, PopulationNode[]>> {
  if (wikiSubdivisionCache && Date.now() - wikiCacheTimestamp < WIKI_CACHE_TTL) {
    return wikiSubdivisionCache;
  }

  const url =
    "https://en.wikipedia.org/w/api.php?action=parse&page=List_of_first-level_administrative_divisions_by_population&prop=wikitext&format=json&origin=*";

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Wikipedia API error: ${response.status}`);
  }

  const json = await response.json() as {
    parse?: { wikitext?: { "*"?: string } };
  };

  const wikitext = json.parse?.wikitext?.["*"];
  if (!wikitext) {
    throw new Error("No wikitext returned from Wikipedia API");
  }

  const countryMap = new Map<string, PopulationNode[]>();
  const rows = wikitext.split("|-");

  for (const row of rows.slice(1)) {
    // Extract subdivision name: [[Link Target|Display Name]] or [[Name]]
    const nameMatch = row.match(/\[\[([^|\]]+?)(?:\|([^\]]+))?\]\]/);
    // Extract country: {{Flagu|Country}}
    const countryMatch = row.match(/\{\{Flagu\|([^}]+)\}\}/);
    // Extract population: first number with commas after a pipe (in table cell)
    const popMatch = row.match(/\|[\s]*(?:style=[^|]+\|)?[\s]*([\d,]+)\s*\n/);

    if (!nameMatch || !countryMatch || !popMatch) continue;

    const subdivisionName = nameMatch[2] || nameMatch[1];
    const country = countryMatch[1];
    const population = parseInt(popMatch[1].replace(/,/g, ""), 10);

    if (isNaN(population)) continue;

    if (!countryMap.has(country)) {
      countryMap.set(country, []);
    }
    countryMap.get(country)!.push({ name: subdivisionName, population });
  }

  // Sort each country's subdivisions by population descending
  for (const [, subdivisions] of countryMap) {
    subdivisions.sort((a, b) => b.population - a.population);
  }

  wikiSubdivisionCache = countryMap;
  wikiCacheTimestamp = Date.now();
  return countryMap;
}

// Country name aliases to match World Bank names with Wikipedia names
const COUNTRY_NAME_ALIASES: Record<string, string> = {
  "Korea, Rep.": "South Korea",
  "Korea, Dem. People's Rep.": "North Korea",
  "Turkiye": "Turkey",
  "Iran, Islamic Rep.": "Iran",
  "Egypt, Arab Rep.": "Egypt",
  "Viet Nam": "Vietnam",
  "Cote d'Ivoire": "Côte d'Ivoire",
  "Russian Federation": "Russia",
  "Venezuela, RB": "Venezuela",
  "Syrian Arab Republic": "Syria",
  "Yemen, Rep.": "Yemen",
  "Lao PDR": "Laos",
  "Congo, Dem. Rep.": "DR Congo",
  "Congo, Rep.": "Congo",
};

async function fetchSubdivisionData(countryName: string): Promise<{ subdivisions: PopulationNode[]; source: string } | null> {
  // First check if we have hardcoded data (more complete coverage)
  const hardcodedData = SUBDIVISION_DATA[countryName];
  if (hardcodedData) {
    return {
      subdivisions: hardcodedData,
      source: "Wikipedia/Census Data (2023-2024 estimates)",
    };
  }

  // Try fetching from Wikipedia's administrative divisions page
  try {
    const wikiData = await fetchWikipediaSubdivisions();

    // Try direct match first, then aliases
    const lookupName = COUNTRY_NAME_ALIASES[countryName] || countryName;
    const subdivisions = wikiData.get(lookupName);

    if (subdivisions && subdivisions.length > 0) {
      return {
        subdivisions,
        source: "Wikipedia - Administrative Divisions by Population (major subdivisions with >5M population)",
      };
    }

    return null;
  } catch (error) {
    console.error("Failed to fetch Wikipedia subdivision data:", error);
    return null;
  }
}

function getFallbackData(): PopulationNode {
  return {
    name: "World",
    population: 8045311447,
    children: [
      {
        name: "Asia",
        population: 4753079727,
        children: [
          { name: "China", population: 1425178782, children: [] },
          { name: "India", population: 1428627663, children: [] },
          { name: "Indonesia", population: 277534122, children: [] },
          { name: "Pakistan", population: 235824862 },
          { name: "Bangladesh", population: 172954319 },
          { name: "Japan", population: 123294513, children: [] },
        ],
      },
      {
        name: "Africa",
        population: 1460481772,
        children: [
          { name: "Nigeria", population: 223804632, children: [] },
          { name: "Ethiopia", population: 123379924 },
          { name: "Egypt", population: 112716598 },
          { name: "DR Congo", population: 102262808 },
          { name: "South Africa", population: 59308690, children: [] },
        ],
      },
      {
        name: "Europe",
        population: 742648010,
        children: [
          { name: "Russia", population: 144444359, children: [] },
          { name: "Germany", population: 83294633, children: [] },
          { name: "United Kingdom", population: 67886011, children: [] },
          { name: "France", population: 64756584, children: [] },
          { name: "Italy", population: 58940425 },
        ],
      },
      {
        name: "North America",
        population: 579024000,
        children: [
          { name: "United States", population: 339996563, children: [] },
          { name: "Mexico", population: 128900000, children: [] },
          { name: "Canada", population: 38781291, children: [] },
        ],
      },
      {
        name: "South America",
        population: 434260000,
        children: [
          { name: "Brazil", population: 214326223, children: [] },
          { name: "Colombia", population: 51874024 },
          { name: "Argentina", population: 45808747 },
          { name: "Peru", population: 34049588 },
        ],
      },
      {
        name: "Oceania",
        population: 45117938,
        children: [
          { name: "Australia", population: 26439111, children: [] },
          { name: "Papua New Guinea", population: 10142619 },
          { name: "New Zealand", population: 5135300 },
        ],
      },
    ],
  };
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: "World Population Insights MCP App Server",
    version: "1.0.0",
  });

  const resourceUri = "ui://population-insights/mcp-app.html";

  // Main tool to display world population insights
  registerAppTool(
    server,
    "population-insights",
    {
      title: "World Population Insights",
      description: "Displays interactive charts showing world population data by region and country. Users can drill down into specific areas by clicking on chart elements and navigate back to explore different regions. Optionally starts at a specific region or country level.",
      inputSchema: z.object({
        region: z
          .string()
          .optional()
          .describe("Optional: Start with a specific region (e.g., 'Asia', 'Europe', 'North America')"),
        country: z
          .string()
          .optional()
          .describe("Optional: Start with a specific country within a region (e.g., 'Germany', 'India'). Requires region to also be specified."),
      }),
      _meta: { ui: { resourceUri } },
    },
    async (args): Promise<CallToolResult> => {
      const { region, country } = args as { region?: string; country?: string };
      const { data, source } = await fetchWorldBankData();

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              populationData: data,
              dataSource: source,
              ...(region ? { initialRegion: region } : {}),
              ...(country ? { initialCountry: country } : {}),
            }),
          },
        ],
      };
    },
  );

  // Tool to fetch subdivision (state/province) data for a country
  // This tool is hidden from the model but can be called by the app
  registerAppTool(
    server,
    "get-subdivision-data",
    {
      title: "Get Subdivision Data",
      description: "Fetches state/province level population data for a specific country.",
      inputSchema: z.object({
        countryName: z.string().describe("The name of the country to get subdivision data for"),
        countryPopulation: z.number().describe("The total population of the country"),
      }),
      _meta: {
        ui: {
          resourceUri,
          visibility: ["app"], // Only visible to the app, not the model
        }
      },
    },
    async (args): Promise<CallToolResult> => {
      const { countryName, countryPopulation } = args as { countryName: string; countryPopulation: number };

      const result = await fetchSubdivisionData(countryName);

      if (result) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: true,
                countryName,
                countryPopulation,
                subdivisions: result.subdivisions,
                source: result.source,
              }),
            },
          ],
        };
      } else {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                success: false,
                countryName,
                message: `Detailed subdivision data is not available for ${countryName}. This feature covers countries with major administrative divisions (>5M population) via Wikipedia, plus detailed data for USA, India, China, Brazil, Japan, Germany, UK, France, Mexico, Russia, Nigeria, Australia, Canada, and South Africa.`,
              }),
            },
          ],
        };
      }
    },
  );

  registerAppResource(
    server,
    resourceUri,
    resourceUri,
    { mimeType: RESOURCE_MIME_TYPE },
    async (): Promise<ReadResourceResult> => {
      const html = await fs.readFile(path.join(DIST_DIR, "mcp-app.html"), "utf-8");
      return {
        contents: [{ uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }],
      };
    },
  );

  return server;
}
