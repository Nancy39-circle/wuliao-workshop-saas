import { Settings, Sticker } from "lucide-react";
import { routes } from "wasp/client/router";

export const userMenuItems = [
  {
    name: "物料工坊 Studio",
    to: routes.StudioRoute.to,
    icon: Sticker,
    isAdminOnly: false,
    isAuthRequired: true,
  },
  {
    name: "Account Settings",
    to: routes.AccountRoute.to,
    icon: Settings,
    isAuthRequired: false,
    isAdminOnly: false,
  },
] as const;
