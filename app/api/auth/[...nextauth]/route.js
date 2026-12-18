import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

// Helper to decode JWT (to extract role from token)
function parseJwt(token) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (err) {
    return null;
  }
}

const handler = NextAuth({
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        phone: { label: "Phone", type: "text", required: false },
        otp: { label: "OTP", type: "text", required: false },
        auth: { label: "Auth Type", type: "text", required: false }, // Just for internal check
        google: { label: "Google link", type: "text", required: false }, // a first Google sign-in, linked by this code
        token: { label: "Seller token", type: "text", required: false }, // "Continue with Google" for a linked account
      },
      async authorize(credentials) {
        try {
          // Sellers only (phone + OTP). Staff sign in on the admin panel's own domain.
          // "Continue with Google" for an account already linked: the seller service gave a token;
          // it becomes a session only if the seller service accepts it.
          if (credentials.auth === 'seller-token') {
            const check = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/seller/accounts/review`, { headers: { Authorization: `Bearer ${credentials.token}` } });
            if (!check.ok) return null;
            const decoded = parseJwt(credentials.token);
            if (!decoded?.id) return null;
            // The number, for pages that show it (Oyklane's connect page); the sign-in works without it.
            const profile = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/seller/accounts/profile`, { headers: { Authorization: `Bearer ${credentials.token}` } })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);
            const phone = profile?.data?.personal?.phone || null;
            return { id: decoded.id, email: null, phone, role: decoded.role || "user", token: credentials.token, isNewUser: false };
          }
          if (credentials.auth !== 'seller') return null;
          const payload = { phone: credentials.phone, otp: credentials.otp, ...(credentials.google ? { google: credentials.google } : {}) };
          const apiURL = `${process.env.NEXT_PUBLIC_API_URL}/v1/seller/user/verify-otp`;

          const res = await fetch(apiURL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });


          const result = await res.json();
          // Never log `result`: it holds the seller's login token.
          if (res.ok && result.success && result.data?.token) {
            const decoded = parseJwt(result.data.token);
            return {
              id: decoded?.id || credentials.email || credentials.phone,
              email: credentials.email || null,
              phone: credentials.phone || null,
              role: decoded?.role || "user",
              token: result.data.token,
              isNewUser: result.data.isNewUser ?? false
            };            
          }

          return null;
        } catch (error) {
          console.error("Login error:", error);
          return null;
        }
      },
    }),
  ],
  pages: {
    signIn: "/seller/login",
    error: "/unauthorized",
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  callbacks: {
    async jwt({ token, user, account }) {
      if (user) {
        token.accessToken = user.token;
        token.user = {
          id: user.id,
          email: user.email,
          role: user.role,
          phone: user.phone ?? null,
          role: user.role,
          isNewUser: user.isNewUser ?? false,
        };
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user = token.user;
        session.accessToken = token.accessToken;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
  debug: process.env.NODE_ENV === 'development',
});

// ✅ ONLY export GET and POST — NOT authOptions
export const GET = handler;
export const POST = handler;
