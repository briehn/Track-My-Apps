import { PrismaAdapter } from "@auth/prisma-adapter";
import { AuthError, type NextAuthConfig } from "next-auth";
import GoogleProvider from "next-auth/providers/google";

import { prisma } from "@/server/db/prisma";

function requiredEnv(
  name: "NEXTAUTH_SECRET" | "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET",
) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export const authOptions = {
  adapter: PrismaAdapter(prisma),
  secret: requiredEnv("NEXTAUTH_SECRET"),
  providers: [
    GoogleProvider({
      clientId: requiredEnv("GOOGLE_CLIENT_ID"),
      clientSecret: requiredEnv("GOOGLE_CLIENT_SECRET"),
    }),
  ],
  session: {
    strategy: "database",
  },
  pages: {
    signIn: "/sign-in",
    error: "/sign-in",
  },
  logger: {
    error(error) {
      // Provider errors can contain request parameters, adapter inputs or session data.
      console.error("Authentication failed", error instanceof AuthError ? error.type : "Unknown");
    },
  },
  callbacks: {
    session({ session, user }) {
      // The database adapter passes the entire row, including the HttpOnly
      // cookie's value. Only return the fields intended for browser clients.
      const { id, name, email } = user;
      return { user: { id, name, email }, expires: session.expires };
    },
  },
} satisfies NextAuthConfig;
