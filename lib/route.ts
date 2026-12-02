export type Screen = "home" | "recap" | "health";

/** Which screen we're on, and the wallet address in the URL if any. */
export function parseRoute(pathname: string): { screen: Screen; address?: string } {
  const [, section, address] = pathname.split("/");
  if (section === "recap") return { screen: "recap", address };
  if (section === "health") return { screen: "health", address };
  return { screen: "home" };
}
