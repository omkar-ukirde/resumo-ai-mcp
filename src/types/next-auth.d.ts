import type { DefaultSession } from "next-auth";
import type { Role } from "@/generated/prisma/enums";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
    } & DefaultSession["user"];
  }

  interface User {
    role?: Role;
  }
}

// next-auth/jwt re-exports from here, so this is the module that must be augmented.
declare module "@auth/core/jwt" {
  interface JWT {
    role?: Role;
  }
}
