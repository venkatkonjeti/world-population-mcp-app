export interface PopulationNode {
  name: string;
  population: number;
  children?: PopulationNode[];
}

export function formatPopulation(population: number): string {
  if (population >= 1_000_000_000) {
    return (population / 1_000_000_000).toFixed(2) + "B";
  } else if (population >= 1_000_000) {
    return (population / 1_000_000).toFixed(2) + "M";
  } else if (population >= 1_000) {
    return (population / 1_000).toFixed(2) + "K";
  }
  return population.toLocaleString();
}
