const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const pattern = new RegExp(`^private-(user|trip)-(${uuid})$`);

export const userChannel = (userId: string) => `private-user-${userId}`;
export const tripChannel = (tripId: string) => `private-trip-${tripId}`;

export function parseChannel(name: string): { type: "user" | "trip"; id: string } | null {
  const match = pattern.exec(name);
  return match ? { type: match[1] as "user" | "trip", id: match[2] } : null;
}
