/**
 * World Population Insights MCP App using React + Recharts
 * Receives real data from World Bank API via server-side fetch
 * Supports drill-down to state/province level for major countries
 */
import type { App, McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import { useApp, useHostStyles } from "@modelcontextprotocol/ext-apps/react";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import styles from "./mcp-app.module.css";
import { formatPopulation, type PopulationNode } from "./population-data";

const COLORS = [
  "#3b82f6", "#ef4444", "#22c55e", "#f59e0b", "#8b5cf6",
  "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#6366f1",
];

function parseToolResult(result: CallToolResult): { data: PopulationNode; source: string; initialRegion?: string; initialCountry?: string } | null {
  try {
    const textContent = result.content?.find((c) => c.type === "text");
    if (textContent && "text" in textContent) {
      const parsed = JSON.parse(textContent.text);
      if (parsed.populationData && parsed.dataSource) {
        return {
          data: parsed.populationData,
          source: parsed.dataSource,
          initialRegion: parsed.initialRegion,
          initialCountry: parsed.initialCountry,
        };
      }
    }
  } catch (e) {
    console.error("Failed to parse tool result:", e);
  }
  return null;
}

interface SubdivisionResult {
  success: boolean;
  countryName: string;
  countryPopulation?: number;
  subdivisions?: PopulationNode[];
  source?: string;
  message?: string;
}

function parseSubdivisionResult(result: CallToolResult): SubdivisionResult | null {
  try {
    const textContent = result.content?.find((c) => c.type === "text");
    if (textContent && "text" in textContent) {
      return JSON.parse(textContent.text) as SubdivisionResult;
    }
  } catch (e) {
    console.error("Failed to parse subdivision result:", e);
  }
  return null;
}

interface ToolInputArgs {
  region?: string;
  country?: string;
}

function PopulationInsightsApp() {
  const [toolResult, setToolResult] = useState<CallToolResult | null>(null);
  const [toolInputArgs, setToolInputArgs] = useState<ToolInputArgs>({});
  const [hostContext, setHostContext] = useState<McpUiHostContext | undefined>();

  const { app, error } = useApp({
    appInfo: { name: "World Population Insights", version: "1.0.0" },
    capabilities: {},
    onAppCreated: (app) => {
      app.onteardown = async () => {
        console.info("App is being torn down");
        return {};
      };

      app.ontoolinput = async (input) => {
        console.info("Received tool call input:", input);
        const args = input.arguments as ToolInputArgs | undefined;
        if (args) {
          setToolInputArgs(args);
        }
      };

      app.ontoolresult = async (result) => {
        console.info("Received tool call result:", result);
        setToolResult(result);
      };

      app.ontoolcancelled = (params) => {
        console.info("Tool call cancelled:", params.reason);
      };

      app.onerror = console.error;

      app.onhostcontextchanged = (params) => {
        setHostContext((prev) => ({ ...prev, ...params }));
      };
    },
  });

  useHostStyles(app ?? null);

  useEffect(() => {
    if (app) {
      setHostContext(app.getHostContext());
    }
  }, [app]);

  if (error) return <div><strong>ERROR:</strong> {error.message}</div>;
  if (!app) return <div>Connecting...</div>;

  return (
    <PopulationInsightsInner
      app={app}
      toolResult={toolResult}
      toolInputArgs={toolInputArgs}
      hostContext={hostContext}
    />
  );
}

interface PopulationInsightsInnerProps {
  app: App;
  toolResult: CallToolResult | null;
  toolInputArgs: ToolInputArgs;
  hostContext?: McpUiHostContext;
}

function PopulationInsightsInner({ app, toolResult, toolInputArgs, hostContext }: PopulationInsightsInnerProps) {
  const [rootData, setRootData] = useState<PopulationNode | null>(null);
  const [currentNode, setCurrentNode] = useState<PopulationNode | null>(null);
  const [navigationPath, setNavigationPath] = useState<PopulationNode[]>([]);
  const [dataSource, setDataSource] = useState<string>("Loading...");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [loadingSubdivision, setLoadingSubdivision] = useState(false);
  const [subdivisionError, setSubdivisionError] = useState<string | null>(null);

  // Parse data from initial tool result and auto-navigate if region/country specified
  useEffect(() => {
    if (toolResult) {
      const parsed = parseToolResult(toolResult);
      if (parsed) {
        setRootData(parsed.data);
        setDataSource(parsed.source);

        // Use ontoolinput args as primary source, fall back to server-provided values
        const initialRegion = toolInputArgs.region || parsed.initialRegion;
        const initialCountry = toolInputArgs.country || parsed.initialCountry;

        let targetNode = parsed.data;
        const path: PopulationNode[] = [parsed.data];

        // Navigate to initial region if specified
        if (initialRegion && parsed.data.children) {
          const regionNode = parsed.data.children.find(
            (child) => child.name.toLowerCase() === initialRegion.toLowerCase()
          );
          if (regionNode) {
            targetNode = regionNode;
            path.push(regionNode);

            // Navigate to initial country if specified
            if (initialCountry && regionNode.children) {
              const countryNode = regionNode.children.find(
                (child) => child.name.toLowerCase() === initialCountry.toLowerCase()
              );
              if (countryNode) {
                // If country has empty children array (drillable), fetch subdivision data
                if (countryNode.children !== undefined && countryNode.children.length === 0) {
                  path.push(countryNode);
                  setCurrentNode(countryNode);
                  setNavigationPath(path);
                  setLoadingSubdivision(true);

                  app.callServerTool({
                    name: "get-subdivision-data",
                    arguments: {
                      countryName: countryNode.name,
                      countryPopulation: countryNode.population,
                    },
                  }).then((result) => {
                    const subdivisionResult = parseSubdivisionResult(result);
                    if (subdivisionResult?.success && subdivisionResult.subdivisions) {
                      const updatedNode: PopulationNode = {
                        name: countryNode.name,
                        population: countryNode.population,
                        children: subdivisionResult.subdivisions,
                      };
                      setCurrentNode(updatedNode);
                      setNavigationPath((prev) => [...prev.slice(0, -1), updatedNode]);
                      if (subdivisionResult.source) {
                        setDataSource(subdivisionResult.source);
                      }
                    }
                  }).catch((err) => {
                    console.error("Failed to fetch subdivision data for initial country:", err);
                  }).finally(() => {
                    setLoadingSubdivision(false);
                  });
                  return;
                }

                // Country has children already loaded
                if (countryNode.children && countryNode.children.length > 0) {
                  targetNode = countryNode;
                  path.push(countryNode);
                }
              }
            }
          }
        }

        setCurrentNode(targetNode);
        setNavigationPath(path);
      }
    }
  }, [toolResult, toolInputArgs, app]);

  const hasChildren = currentNode?.children && currentNode.children.length > 0;

  // Check if current node is a country that can be drilled down (has empty children array)
  const canDrillDown = (node: PopulationNode) => {
    return node.children !== undefined && node.children.length === 0;
  };

  const handleBarClick = useCallback(async (data: { name: string; population?: number }) => {
    if (!currentNode?.children) return;

    const clickedNode = currentNode.children.find((child) => child.name === data.name);
    if (!clickedNode) return;

    // If the node has children with data, navigate to it
    if (clickedNode.children && clickedNode.children.length > 0) {
      setCurrentNode(clickedNode);
      setNavigationPath((prev) => [...prev, clickedNode]);
      setSubdivisionError(null);
      return;
    }

    // Leaf node (no children property at all) — navigate to its detail view
    if (clickedNode.children === undefined) {
      setCurrentNode(clickedNode);
      setNavigationPath((prev) => [...prev, clickedNode]);
      setSubdivisionError(null);
      return;
    }

    // If the node has empty children array, it means we can fetch subdivision data
    if (canDrillDown(clickedNode)) {
      setLoadingSubdivision(true);
      setSubdivisionError(null);

      try {
        // Call the server tool to get subdivision data
        const result = await app.callServerTool({
          name: "get-subdivision-data",
          arguments: {
            countryName: clickedNode.name,
            countryPopulation: clickedNode.population,
          },
        });

        const subdivisionResult = parseSubdivisionResult(result);

        if (subdivisionResult?.success && subdivisionResult.subdivisions) {
          // Create a new node with the fetched subdivision data
          const updatedNode: PopulationNode = {
            name: clickedNode.name,
            population: clickedNode.population,
            children: subdivisionResult.subdivisions,
          };

          // Update the current node and navigation
          setCurrentNode(updatedNode);
          setNavigationPath((prev) => [...prev, updatedNode]);

          // Update the data source to show subdivision source
          if (subdivisionResult.source) {
            setDataSource(subdivisionResult.source);
          }

          await app.sendLog({
            level: "info",
            data: `Loaded subdivision data for ${clickedNode.name}: ${subdivisionResult.subdivisions.length} regions`,
          });
        } else {
          // Show error message
          setSubdivisionError(subdivisionResult?.message || `No subdivision data available for ${clickedNode.name}`);
        }
      } catch (err) {
        console.error("Failed to fetch subdivision data:", err);
        setSubdivisionError(`Failed to load subdivision data for ${clickedNode.name}`);
      } finally {
        setLoadingSubdivision(false);
      }
    }
  }, [currentNode, app]);

  const handleBreadcrumbClick = useCallback((index: number) => {
    const targetNode = navigationPath[index];
    setCurrentNode(targetNode);
    setNavigationPath((prev) => prev.slice(0, index + 1));
    setSubdivisionError(null);

    // Reset data source if going back to world/region level
    if (index <= 1 && rootData) {
      // Re-parse original data source
      if (toolResult) {
        const parsed = parseToolResult(toolResult);
        if (parsed) {
          setDataSource(parsed.source);
        }
      }
    }
  }, [navigationPath, rootData, toolResult]);

  const handleBack = useCallback(() => {
    if (navigationPath.length > 1) {
      const newPath = navigationPath.slice(0, -1);
      setNavigationPath(newPath);
      setCurrentNode(newPath[newPath.length - 1]);
      setSubdivisionError(null);

      // Reset data source if going back to world/region level
      if (newPath.length <= 2 && toolResult) {
        const parsed = parseToolResult(toolResult);
        if (parsed) {
          setDataSource(parsed.source);
        }
      }
    }
  }, [navigationPath, toolResult]);

  const handleSendToChat = useCallback(async () => {
    if (!currentNode) return;

    setSending(true);
    try {
      let message = `📊 Population Insights\n`;

      // Include full hierarchy context from navigationPath
      // Path structure: [World, Region?, Country?, State?]
      for (let i = 0; i < navigationPath.length; i++) {
        const label = getLevelName(i + 1); // depth is 1-based
        message += `📍 ${label}: ${navigationPath[i].name}\n`;
      }

      message += `👥 Population: ${formatPopulation(currentNode.population)}\n`;
      message += `📅 Data Source: ${dataSource}\n\n`;

      if (currentNode.children && currentNode.children.length > 0) {
        message += `Breakdown:\n`;
        currentNode.children.slice(0, 15).forEach((child, index) => {
          const percentage = ((child.population / currentNode.population) * 100).toFixed(1);
          message += `${index + 1}. ${child.name}: ${formatPopulation(child.population)} (${percentage}%)\n`;
        });
        if (currentNode.children.length > 15) {
          message += `... and ${currentNode.children.length - 15} more\n`;
        }
      }

      const { isError } = await app.sendMessage(
        { role: "user", content: [{ type: "text", text: message }] },
        { signal: AbortSignal.timeout(5000) }
      );
      if (!isError) {
        setSent(true);
        setTimeout(() => setSent(false), 1500);
      }
      await app.sendLog({ level: "info", data: `Sent population data for: ${currentNode.name}` });
    } catch (err) {
      console.error("Failed to send to chat:", err);
    } finally {
      setSending(false);
    }
  }, [app, currentNode, navigationPath, dataSource]);

  const chartData = currentNode?.children?.map((child) => ({
    name: child.name,
    population: child.population,
    hasChildren: (child.children && child.children.length > 0) || canDrillDown(child),
  })) ?? [];

  // Show loading state while waiting for initial tool result
  if (!currentNode) {
    return (
      <main className={styles.main}>
        <div className={styles.container}>
          <div className={styles.header}>
            <h1 className={styles.title}>World Population Insights</h1>
            <p className={styles.subtitle}>Loading population data...</p>
          </div>
          <div className={styles.loadingSpinner}>
            <div className={styles.spinner}></div>
            <p>Fetching data from World Bank API...</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      className={styles.main}
      style={{
        paddingTop: hostContext?.safeAreaInsets?.top,
        paddingRight: hostContext?.safeAreaInsets?.right,
        paddingBottom: hostContext?.safeAreaInsets?.bottom,
        paddingLeft: hostContext?.safeAreaInsets?.left,
      }}
    >
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.title}>World Population Insights</h1>
          <p className={styles.subtitle}>
            Data Source: {dataSource} • Click on chart elements to drill down
          </p>
        </div>

        {/* Breadcrumb Navigation */}
        <div className={styles.breadcrumb}>
          {navigationPath.map((node, index) => (
            <span key={`${node.name}-${index}`}>
              {index > 0 && <span className={styles.breadcrumbSeparator}>→</span>}
              {index === navigationPath.length - 1 ? (
                <span className={styles.breadcrumbCurrent}>{node.name}</span>
              ) : (
                <span
                  className={styles.breadcrumbItem}
                  onClick={() => handleBreadcrumbClick(index)}
                >
                  {node.name}
                </span>
              )}
            </span>
          ))}
        </div>

        {/* Stats */}
        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Current Level</div>
            <div className={styles.statValue}>{getLevelName(navigationPath.length)}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Total Population</div>
            <div className={styles.statValue}>{formatPopulation(currentNode.population)}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Sub-regions</div>
            <div className={styles.statValue}>{currentNode.children?.length ?? 0}</div>
          </div>
        </div>

        {/* Subdivision Error Message */}
        {subdivisionError && (
          <div className={styles.infoBanner}>
            ℹ️ {subdivisionError}
          </div>
        )}

        {/* Loading overlay for subdivision data */}
        {loadingSubdivision && (
          <div className={styles.loadingOverlay}>
            <div className={styles.spinner}></div>
            <p>Loading state/province data...</p>
          </div>
        )}

        {/* Chart */}
        {hasChildren && (
          <div className={styles.chartContainer}>
            <h3 className={styles.chartTitle}>
              Population by {getChildLevelName(navigationPath.length)}
            </h3>
            <div className={styles.chartWrapper}>
              {chartData.length <= 6 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="population"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={140}
                      label={({ name, percent }) => `${name} (${(percent * 100).toFixed(1)}%)`}
                      labelLine={true}
                      onClick={(data) => handleBarClick(data)}
                      style={{ cursor: "pointer" }}
                    >
                      {chartData.map((_, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                          style={{ cursor: "pointer" }}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => [formatPopulation(value), "Population"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: 120, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      tickFormatter={(value) => formatPopulation(value)}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(value: number) => [formatPopulation(value), "Population"]}
                      labelFormatter={(label) => `${label}`}
                    />
                    <Bar
                      dataKey="population"
                      onClick={(data) => handleBarClick(data)}
                      style={{ cursor: "pointer" }}
                    >
                      {chartData.map((_, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                          style={{ cursor: "pointer" }}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            {hasChildren && (
              <p className={styles.hint}>
                {chartData.some(d => d.hasChildren)
                  ? "Click on a region to see more details (countries with ⬇️ have state-level data)"
                  : "This is the most detailed level available"}
              </p>
            )}
          </div>
        )}

        {!hasChildren && (
          <div className={styles.chartContainer}>
            <h3 className={styles.chartTitle}>{currentNode.name}</h3>
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <div className={styles.statLabel}>Population</div>
                <div className={styles.statValue}>{formatPopulation(currentNode.population)}</div>
              </div>
            </div>
            <p className={styles.hint}>
              This is the most detailed level available for this location.
            </p>
          </div>
        )}

        {/* Back Button */}
        {navigationPath.length > 1 && (
          <button className={styles.backButton} onClick={handleBack}>
            ← Back to {navigationPath[navigationPath.length - 2].name}
          </button>
        )}

        {/* Send to Chat */}
        <button
          onClick={handleSendToChat}
          disabled={sending || loadingSubdivision}
          className={`${styles.sendButton} ${sent ? styles.sent : ""}`}
        >
          {sending ? "Sending..." : sent ? "Sent!" : "Send Current View to Chat"}
        </button>
      </div>
    </main>
  );
}

function getLevelName(depth: number): string {
  const levels = ["World", "Region", "Country", "State/Province"];
  return levels[Math.min(depth - 1, levels.length - 1)];
}

function getChildLevelName(depth: number): string {
  const levels = ["Region", "Country", "State/Province", "City"];
  return levels[Math.min(depth - 1, levels.length - 1)];
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PopulationInsightsApp />
  </StrictMode>,
);
