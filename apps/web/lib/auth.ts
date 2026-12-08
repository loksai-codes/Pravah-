import NextAuth, { type NextAuthConfig } from 'next-auth';
import GitHub from 'next-auth/providers/github';
import Credentials from 'next-auth/providers/credentials';
import { getDb } from '@pravah/db';
import { githubId, installationRepositories } from '@pravah/api';
import { z } from 'zod';
import { allowedRepo, hostedJobs } from './demo';

export const mockAuth = process.env.NODE_ENV === 'development' &&
  Boolean(process.env.PRAVAH_E2E_PASSWORD);

const github = () => GitHub({
  clientId: process.env.GITHUB_CLIENT_ID,
  clientSecret: process.env.GITHUB_CLIENT_SECRET,
  authorization: { params: { scope: '' } },
  userinfo: {
    url: 'https://api.github.com/user',
    async request({ tokens }: { tokens: { access_token?: unknown } }) {
      const accessToken = z.string().min(1).parse(tokens.access_token);
      const response = await fetch('https://api.github.com/user', {
        headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/vnd.github+json' },
      });
      if (!response.ok) throw new Error('GitHub profile request failed.');
      return z.object({ id: githubId }).parse(await response.json());
    },
  },
  profile: (profile) => ({ id: githubId.parse(profile.id) }),
});
const authConfig = () => ({
  session: { maxAge: 3600 },
  providers: mockAuth ? [
    Credentials({
      credentials: { password: { type: 'password' } },
      authorize(input) {
        const password = z.string().min(24).safeParse(input.password);
        return password.success && password.data === process.env.PRAVAH_E2E_PASSWORD ?
          { id: '1001' } : null;
      },
    }),
  ] : [github()],
  callbacks: {
    async jwt({ token, account, user }) {
      if (!account) return token;
      const db = await getDb();
      const id = githubId.parse(account.provider === 'github' ? account.providerAccountId : user.id);
      const existing = await db.user.upsert({ where: { githubId: id }, update: {}, create: { githubId: id } });
      if (account.provider === 'github' && account.access_token) {
        const repositories = (await installationRepositories(account.access_token))
          .filter((repo) => !hostedJobs || allowedRepo({ fullName: repo.full_name, githubRepoId: repo.id }));
        await db.$transaction(repositories.map((repo) => db.repo.upsert({
          where: { userId_githubRepoId: { userId: existing.id, githubRepoId: repo.id } },
          create: { userId: existing.id, githubRepoId: repo.id, installationId: repo.installationId,
            fullName: repo.full_name, defaultBranch: repo.default_branch, canFix: repo.permissions.push },
          update: { installationId: repo.installationId, fullName: repo.full_name,
            defaultBranch: repo.default_branch, canFix: repo.permissions.push },
        })));
        await db.repo.deleteMany({ where: { userId: existing.id, githubRepoId: { notIn: repositories.map(({ id }) => id) } } });
      }
      return { sub: existing.id };
    },
    session({ session, token }) {
      return { expires: session.expires, user: { id: token.sub ?? '' } };
    },
  },
} satisfies NextAuthConfig);

const httpsOrigin = z.string().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && (value === url.origin || value === url.origin + '/');
});

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  // Auth.js uses AUTH_URL as the canonical origin and trusts it automatically.
  if (process.env.NODE_ENV === 'production' && !httpsOrigin.safeParse(process.env.AUTH_URL).success) {
    throw new Error('Set AUTH_URL to the canonical HTTPS origin in production.');
  }
  return authConfig();
});

export async function currentUser() {
  const id = (await auth())?.user?.id;
  return id ? (await getDb()).user.findUnique({ where: { id } }) : null;
}
