import { useState } from "react";
import ProjectAuth from "./pages/ProjectAuth.jsx";
import FeedPage from "./pages/lovebird/FeedPage.jsx";

export function LovebirdGate() {
  const projectSlug = "shizuka-lovebird";
  const [session, setSession] = useState(() => {
    const token = localStorage.getItem(`shizuka_token_${projectSlug}`);
    const userRaw = localStorage.getItem(`shizuka_user_${projectSlug}`);
    return token && userRaw ? { token, user: JSON.parse(userRaw) } : null;
  });

  if (!session) {
    return <ProjectAuth projectSlug={projectSlug} onAuthSuccess={setSession} />;
  }

  return <FeedPage projectSlug={projectSlug} session={session} />;
}


import { useState } from "react";
import ProjectAuth from "./pages/ProjectAuth.jsx";
import LovebirdShell from "./pages/lovebird/LovebirdShell.jsx";

export function LovebirdGate() {
  const projectSlug = "shizuka-lovebird";

  const [session, setSession] = useState(() => {
    const token = localStorage.getItem(`shizuka_token_${projectSlug}`);
    const userRaw = localStorage.getItem(`shizuka_user_${projectSlug}`);
    return token && userRaw ? { token, user: JSON.parse(userRaw) } : null;
  });

  function updateSession(nextSession) {
    setSession(nextSession);
    if (nextSession?.token) {
      localStorage.setItem(`shizuka_token_${projectSlug}`, nextSession.token);
    }
    if (nextSession?.user) {
      localStorage.setItem(
        `shizuka_user_${projectSlug}`,
        JSON.stringify(nextSession.user)
      );
    }
  }

  function handleLogout() {
    localStorage.removeItem(`shizuka_token_${projectSlug}`);
    localStorage.removeItem(`shizuka_user_${projectSlug}`);
    setSession(null);
  }

  if (!session) {
    return (
      <ProjectAuth
        projectSlug={projectSlug}
        onAuthSuccess={(payload) => updateSession(payload)}
      />
    );
  }

  return (
    <LovebirdShell
      projectSlug={projectSlug}
      session={session}
      onSessionChange={updateSession}
      onLogout={handleLogout}
    />
  );
}



import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import HubHome from "./pages/HubHome.jsx";
import ProjectAuth from "./pages/ProjectAuth.jsx";
import LovebirdShell from "./pages/lovebird/LovebirdShell.jsx";
import { fetchProjectMeta } from "./lib/projectsApi.js";

function readSession(slug) {
  const token = localStorage.getItem(`shizuka_token_${slug}`);
  const userRaw = localStorage.getItem(`shizuka_user_${slug}`);
  if (!token || !userRaw) return null;
  try {
    return { token, user: JSON.parse(userRaw) };
  } catch {
    return null;
  }
}

function ProjectEntryGate() {
  const { projectSlug } = useParams();
  const slug = String(projectSlug || "").toLowerCase().trim();

  const [projectMeta, setProjectMeta] = useState(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState("");
  const [session, setSession] = useState(() => readSession(slug));

  useEffect(() => {
    setSession(readSession(slug));
    let cancelled = false;

    async function loadMeta() {
      setLoadingMeta(true);
      setMetaError("");
      try {
        const meta = await fetchProjectMeta(slug);
        if (!cancelled) setProjectMeta(meta);
      } catch (err) {
        if (!cancelled) setMetaError(err.message);
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    }

    loadMeta();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  function updateSession(next) {
    setSession(next);
    if (next?.token) {
      localStorage.setItem(`shizuka_token_${slug}`, next.token);
    }
    if (next?.user) {
      localStorage.setItem(`shizuka_user_${slug}`, JSON.stringify(next.user));
    }
  }

  function handleLogout() {
    localStorage.removeItem(`shizuka_token_${slug}`);
    localStorage.removeItem(`shizuka_user_${slug}`);
    setSession(null);
  }

  if (loadingMeta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading {slug}...
      </div>
    );
  }

  if (metaError || !projectMeta) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-950 px-4 text-center">
        <p className="text-sm text-rose-400">{metaError || "Project not found"}</p>
        <a href="/" className="text-xs text-pink-400 hover:underline">
          Back to shizuka-research.in
        </a>
      </div>
    );
  }

  // Entry auth enforcement (shizuka-lovebird opens directly into Login/Signup)
  if (projectMeta.authRequiredOnEntry && !session) {
    return <ProjectAuth projectSlug={slug} onAuthSuccess={updateSession} />;
  }

  // Route per project slug (add future projects here)
  if (slug === "shizuka-lovebird") {
    return (
      <LovebirdShell
        projectSlug={slug}
        session={session}
        onSessionChange={updateSession}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
      Workspace module for <span className="mx-1 font-mono text-pink-400">{slug}</span> is
      registered and authenticated.
    </div>
  );
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HubHome />} />
        <Route path="/p/:projectSlug/*" element={<ProjectEntryGate />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
