import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import HubHome from "./pages/HubHome.jsx";
import ProjectAuth from "./pages/ProjectAuth.jsx";
import LovebirdShell from "./pages/lovebird/LovebirdShell.jsx";
import { fetchProjectMeta } from "./lib/projectsApi.js";

function getProjectToken(projectSlug) {
  return localStorage.getItem(`sr_token_${projectSlug}`);
}

export function LovebirdGate() {
  const projectSlug = "shizuka-lovebird";
  const [token, setToken] = useState(() => getProjectToken(projectSlug));

  useEffect(() => {
    const sync = () => setToken(getProjectToken(projectSlug));
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  if (!token) {
    return (
      <ProjectAuth
        projectSlug={projectSlug}
        projectTitle="Shizuka Lovebird"
        onAuthSuccess={(newToken) => {
          localStorage.setItem(`sr_token_${projectSlug}`, newToken);
          setToken(newToken);
        }}
      />
    );
  }

  return (
    <LovebirdShell
      projectSlug={projectSlug}
      onLogout={() => {
        localStorage.removeItem(`sr_token_${projectSlug}`);
        setToken(null);
      }}
    />
  );
}

function ProjectEntry() {
  const { slug } = useParams();
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetchProjectMeta(slug)
      .then((data) => {
        if (!active) return;
        setMeta(data.project);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Project not found");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (slug === "shizuka-lovebird") {
    return <LovebirdGate />;
  }

  if (loading) {
    return <div style={{ padding: 24 }}>Loading project...</div>;
  }

  if (error || !meta) {
    return <div style={{ padding: 24 }}>{error || "Project not found"}</div>;
  }

  return (
    <div style={{ padding: 24, maxWidth: 720, margin: "0 auto" }}>
      <h1>{meta.name}</h1>
      <p>{meta.description}</p>
      <p>
        Status: <strong>{meta.status}</strong>
      </p>
    </div>
  );
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HubHome />} />
        <Route path="/p/:slug/*" element={<ProjectEntry />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}


