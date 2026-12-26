export type TripRole = "owner" | "editor" | "viewer";
export type TripAction = "view" | "chat" | "edit" | "manage";

const allowed: Record<TripRole, readonly TripAction[]> = {
  owner: ["view", "chat", "edit", "manage"],
  editor: ["view", "chat", "edit"],
  viewer: ["view", "chat"],
};

export function can(role: TripRole, action: TripAction) {
  return allowed[role].includes(action);
}
