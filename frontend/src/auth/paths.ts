import type { Role } from "../api/types";

export function homePathFor(role: Role): string {
  switch (role) {
    case "organizer":
      return "/admin";
    case "staff":
      return "/scan";
    default:
      return "/events";
  }
}
