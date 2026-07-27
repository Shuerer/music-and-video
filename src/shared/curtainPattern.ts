export const GRID_STRIPE_ALPHA = 0.18;

export function gridPatternMetricsFromWidth(width: number, minimumCellSize = 8): {
  cell: number;
  stripe: number;
} {
  const cell = Math.max(minimumCellSize, Math.round(width / 12));
  return {
    cell,
    stripe: Math.round(cell / 2)
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16)
  ];
}

export function gridCanvasBackground(color: string, cellSize: number): Record<string, string> {
  const size = Math.max(8, Math.round(cellSize));
  const { stripe } = gridPatternMetricsFromWidth(size * 12, size);
  const [r, g, b] = hexToRgb(color);
  const tint = `rgba(${r}, ${g}, ${b}, ${GRID_STRIPE_ALPHA})`;

  return {
    backgroundColor: "#fff",
    backgroundImage: [
      `linear-gradient(90deg, ${tint} 0 ${stripe}px, transparent ${stripe}px ${size}px)`,
      `linear-gradient(0deg, ${tint} 0 ${stripe}px, transparent ${stripe}px ${size}px)`
    ].join(", "),
    backgroundSize: `${size}px ${size}px`
  };
}
