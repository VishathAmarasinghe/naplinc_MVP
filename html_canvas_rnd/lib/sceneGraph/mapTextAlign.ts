export function mapTextAlign(value: string): string {
  if (value === "start") return "left";
  if (value === "end") return "right";
  return value;
}
