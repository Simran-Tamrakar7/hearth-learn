import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import {
  ADMIN_PERMISSIONS,
  ADMIN_ROLE,
  SEED_ADMIN_EMAIL,
  STATUS_ACTIVE,
  STATUS_PENDING,
  STATUS_MISSING,
  STATUS_REJECTED,
  VIEWER_PERMISSIONS,
  effectivePermissions,
  emailIsAdmin,
  stringifyPermissions,
} from "@/lib/permissions";
import { authSecret, seedAdminPassword } from "@/lib/authSecret";
import { findUserByIdentifier } from "@/lib/identityDb";
import { notifyAdminNewSignup, sendQuietly, sendSignupReceived } from "@/lib/mail";

export async function ensureSeedAdmin() {
  // Drop any leftover first-login password gates (change password from Profile instead).
  await prisma.user.updateMany({
    where: { mustChangePassword: true },
    data: { mustChangePassword: false },
  });
  // Only one admin exists: demote any other ADMIN-role row (e.g. old ADMIN_EMAIL promotions) to MANAGER.
  await prisma.user.updateMany({
    where: { role: ADMIN_ROLE, NOT: { email: SEED_ADMIN_EMAIL } },
    data: { role: "MANAGER" },
  });
  const existing = await prisma.user.findUnique({ where: { email: SEED_ADMIN_EMAIL } });
  if (existing) {
    if (existing.role !== ADMIN_ROLE || existing.status !== STATUS_ACTIVE) {
      return prisma.user.update({
        where: { id: existing.id },
        data: { role: ADMIN_ROLE, status: STATUS_ACTIVE, permissions: stringifyPermissions(ADMIN_PERMISSIONS) },
      });
    }
    return existing;
  }
  const seedPassword = seedAdminPassword();
  return prisma.user.create({
    data: {
      email: SEED_ADMIN_EMAIL,
      name: "Admin",
      role: ADMIN_ROLE,
      status: STATUS_ACTIVE,
      mustChangePassword: false,
      permissions: stringifyPermissions(ADMIN_PERMISSIONS),
      passwordHash: await bcrypt.hash(seedPassword, 10),
    },
  });
}

function sessionFields(user: {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
  role?: string | null;
  status?: string | null;
  permissions?: string | null;
}) {
  const role = emailIsAdmin(user.email) ? ADMIN_ROLE : user.role || "USER";
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    role,
    status: user.status || STATUS_ACTIVE,
    permissions: effectivePermissions({ role, permissions: user.permissions }),
  };
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_CLIENT_ID !== "demo-google-client-id"
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        try {
          if (!credentials?.email || !credentials?.password) {
            throw new Error("Enter your email or phone number and your password");
          }

          await ensureSeedAdmin();

          // `email` field carries whatever was typed: email, phone number or the `admin` username.
          const user = await findUserByIdentifier(credentials.email);

          if (!user || !user.passwordHash) {
            throw new Error("No account found with that email or phone number");
          }

          const isValid = await bcrypt.compare(credentials.password, user.passwordHash);
          if (!isValid) {
            throw new Error("Incorrect password");
          }

          if (user.status === STATUS_PENDING) {
            throw new Error("Your account is waiting for admin approval");
          }
          if (user.status === STATUS_REJECTED) {
            throw new Error("Your signup was not approved");
          }
          if (user.status !== STATUS_ACTIVE) {
            throw new Error("This account cannot sign in");
          }

          if (emailIsAdmin(user.email) && user.role !== ADMIN_ROLE) {
            await prisma.user.update({
              where: { id: user.id },
              data: { role: ADMIN_ROLE, permissions: stringifyPermissions(ADMIN_PERMISSIONS) },
            });
          }

          return sessionFields(user);
        } catch (e) {
          const msg = e instanceof Error ? e.message : "";
          if (msg && !/prisma|DATABASE_URL|invocation|Environment variable/i.test(msg) && msg.length < 140) {
            throw e;
          }
          console.error("credentials authorize", e);
          throw new Error("Could not sign in. Please try again.");
        }
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      await ensureSeedAdmin();
      if (account?.provider !== "google") return true;
      const email = user.email?.trim().toLowerCase();
      if (!email) return "/login?error=NoEmail";

      let dbUser =
        (await prisma.user.findUnique({ where: { email: user.email!.trim() } })) ??
        (await prisma.user.findUnique({ where: { email } }));
      if (!dbUser) {
        const admin = emailIsAdmin(email);
        dbUser = await prisma.user.create({
          data: {
            email,
            name: user.name || email.split("@")[0],
            image: user.image,
            role: admin ? ADMIN_ROLE : "USER",
            status: admin ? STATUS_ACTIVE : STATUS_PENDING,
            mustChangePassword: false,
            permissions: stringifyPermissions(admin ? ADMIN_PERMISSIONS : VIEWER_PERMISSIONS),
          },
        });
        if (!admin) {
          sendQuietly(sendSignupReceived(dbUser.email, dbUser.name));
          sendQuietly(notifyAdminNewSignup(dbUser));
        }
      }
      if (dbUser.status === STATUS_PENDING) return "/login?pending=1";
      if (dbUser.status === STATUS_REJECTED) return "/login?rejected=1";
      if (dbUser.status !== STATUS_ACTIVE) return "/login?error=Inactive";
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email) {
        const byEmail = await prisma.user.findUnique({ where: { email: user.email } });
        if (byEmail) token.id = byEmail.id;
        else if (user.id) token.id = user.id;
      } else if (user?.id) {
        token.id = user.id;
      }
      if (token.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: String(token.id) },
          select: {
            id: true,
            email: true,
            role: true,
            status: true,
            permissions: true,
          },
        });
        if (dbUser) {
          const fields = sessionFields(dbUser);
          token.role = fields.role;
          token.status = fields.status;
          token.permissions = fields.permissions;
          if (dbUser.status !== STATUS_ACTIVE) {
            token.status = dbUser.status;
          }
        } else {
          // The user row is gone (database reset or switched). Never trust the role and
          // permissions stored in the cookie: treat this session as signed out.
          token.role = "USER";
          token.status = STATUS_MISSING;
          token.permissions = VIEWER_PERMISSIONS;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        // No id for a missing user, so nothing is read or written on its behalf.
        session.user.id = token.status === STATUS_MISSING ? "" : String(token.id || "");
        session.user.role = String(token.role || "USER");
        session.user.status = String(token.status || STATUS_ACTIVE);
        session.user.permissions = token.permissions || VIEWER_PERMISSIONS;
      }
      return session;
    },
  },
  secret: authSecret(),
};
