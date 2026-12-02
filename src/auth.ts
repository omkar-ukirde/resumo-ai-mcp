import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/db";
import { loginSchema } from "@/lib/validation/auth";

/**
 * Compared against whenever the account is missing or has no password, so a wrong email and a
 * wrong password cost the same time and response timing does not reveal which emails exist.
 */
const DUMMY_HASH = "$2b$10$dDOkMxWTYnG.riv5hLXMrOteOqphLY87TAoKLxOs8WEPufBcJsVoS";

const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
export const isGoogleEnabled = () => googleConfigured;

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [
    ...(googleConfigured ? [Google] : []),
    Credentials({
      id: "credentials",
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      authorize: async (credentials) => {
        // Auth.js adds csrfToken and callbackUrl to this object; only email and password are ours.
        const parsed = loginSchema.safeParse({ email: credentials?.email, password: credentials?.password });
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const user = await prisma.user.findUnique({ where: { email } });
        const hash = user?.passwordHash && !user.deletedAt ? user.passwordHash : DUMMY_HASH;
        const valid = await compare(password, hash);
        if (!valid || !user?.passwordHash || user.deletedAt) return null;

        return { id: user.id, name: user.name, email: user.email, image: user.image, role: user.role };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.role = user.role ?? "USER";
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role ?? "USER";
      }
      return session;
    },
  },
});
