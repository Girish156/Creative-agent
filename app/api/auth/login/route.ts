import { getSupabaseServerClient, hasSupabaseAdminKey } from "@/lib/supabase";
import {
  getUserCreditsBalance,
  setSessionCookieHeader,
  signSessionToken,
} from "@/lib/auth";

export async function POST(req: Request) {
  const body = (await req.json()) as {
    mode?: "signin" | "signup";
    email?: string;
    password?: string;
    name?: string;
  };

  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  const mode = body.mode === "signup" ? "signup" : "signin";
  const name = body.name?.trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Please enter a valid email address." }, { status: 400 });
  }
  if (password.length < 6) {
    return Response.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ error: "Supabase is not configured on the server." }, { status: 503 });
  }

  async function trySignIn(fallbackError: string) {
    const { data: signedIn, error: signErr } = await supabase!.auth.signInWithPassword({
      email,
      password,
    });
    if (signErr || !signedIn.user) {
      return { error: Response.json({ error: fallbackError }, { status: 409 }) };
    }
    return {
      user: {
        id: signedIn.user.id,
        email: signedIn.user.email ?? email,
        name: (signedIn.user.user_metadata?.name as string | undefined) ?? name,
      },
    };
  }

  let userId: string | undefined;
  let userEmail = email;
  let userName = name;

  if (mode === "signup") {
    let usedPublicSignUp = !hasSupabaseAdminKey();

    if (!usedPublicSignUp) {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          ...(name ? { name } : {}),
          credits: 0,
        },
      });

      if (createErr) {
        const msg = createErr.message || "Could not create account.";
        if (/bearer token|unauthorized|service_role|not allowed|invalid jwt/i.test(msg)) {
          usedPublicSignUp = true;
        } else if (/already|registered|exists/i.test(msg)) {
          const existing = await trySignIn(
            "An account with this email already exists. Please sign in instead.",
          );
          if ("error" in existing) return existing.error;
          userId = existing.user.id;
          userEmail = existing.user.email;
          userName = existing.user.name;
        } else {
          return Response.json({ error: msg }, { status: 400 });
        }
      } else if (created.user) {
        userId = created.user.id;
        userEmail = created.user.email ?? email;
      }
    }

    if (usedPublicSignUp) {
      const { data: signedUp, error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            ...(name ? { name } : {}),
            credits: 0,
          },
        },
      });

      if (signUpErr) {
        const msg = signUpErr.message || "Could not create account.";
        if (/already|registered|exists/i.test(msg)) {
          const existing = await trySignIn(
            "An account with this email already exists. Please sign in instead.",
          );
          if ("error" in existing) return existing.error;
          userId = existing.user.id;
          userEmail = existing.user.email;
          userName = existing.user.name;
        } else {
          return Response.json({ error: msg }, { status: 400 });
        }
      } else if (signedUp.user) {
        if (Array.isArray(signedUp.user.identities) && signedUp.user.identities.length === 0) {
          const existing = await trySignIn(
            "An account with this email already exists. Please sign in instead.",
          );
          if ("error" in existing) return existing.error;
          userId = existing.user.id;
          userEmail = existing.user.email;
          userName = existing.user.name;
        } else if (!signedUp.session) {
          return Response.json(
            {
              error:
                "Account created! Please confirm your email address via the link sent to your inbox, then sign in.",
            },
            { status: 403 },
          );
        } else {
          userId = signedUp.user.id;
          userEmail = signedUp.user.email ?? email;
          userName = (signedUp.user.user_metadata?.name as string | undefined) ?? userName;
        }
      }
    }
  } else {
    const { data: signedIn, error: signErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (signErr || !signedIn.user) {
      return Response.json(
        { error: signErr?.message || "Invalid email or password." },
        { status: 401 },
      );
    }
    userId = signedIn.user.id;
    userEmail = signedIn.user.email ?? email;
    userName = (signedIn.user.user_metadata?.name as string | undefined) ?? userName;
  }

  if (!userId) {
    return Response.json({ error: "Authentication failed." }, { status: 500 });
  }

  const credits = await getUserCreditsBalance(userId, userEmail);
  const token = signSessionToken({
    id: userId,
    email: userEmail,
    name: userName,
    provider: "email",
  });

  return Response.json(
    {
      user: {
        id: userId,
        email: userEmail,
        name: userName,
        provider: "email",
        credits,
      },
    },
    {
      headers: {
        "Set-Cookie": setSessionCookieHeader(token),
      },
    },
  );
}
