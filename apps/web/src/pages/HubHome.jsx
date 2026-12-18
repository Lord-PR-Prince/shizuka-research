import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchActiveProjects } from "../lib/projectsApi.js";

function hasProjectSession(slug) {
  return Boolean(
    localStorage.getItem(`shizuka_token_${slug}`) &&
      localStorage.getItem(`shizuka_user_${slug}`)
  );
}

export default function HubHome() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await fetchActiveProjects({ limit: 100 });
        if (!cancelled) {
          setProjects(data.projects || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.slug?.toLowerCase().includes(q) ||
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
    );
  }, [projects, query]);

  function handleOpenProject(project) {
    navigate(`/p/${project.slug}`);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-pink-400">
              shizuka-research.in
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
              Real-Time Research & Project Hub
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {projects.length} / 100 live project slots active
            </p>
          </div>

          <div className="w-full sm:w-72">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter projects (e.g. lovebird)..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white outline-none focus:border-pink-500"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {loading ? (
          <p className="text-sm text-slate-400">Loading active projects...</p>
        ) : error ? (
          <div className="rounded-xl border border-rose-800/60 bg-rose-950/40 p-4 text-sm text-rose-300">
            {error}
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-slate-500">
            No active projects match your search.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project, idx) => {
              const signedIn = hasProjectSession(project.slug);
              return (
                <button
                  key={project._id || project.slug}
                  type="button"
                  onClick={() => handleOpenProject(project)}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5 text-left transition hover:border-pink-500/60 hover:bg-slate-900"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-400">
                        #{String(idx + 1).padStart(3, "0")}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                          signedIn
                            ? "bg-emerald-950/70 text-emerald-300 border border-emerald-700/50"
                            : "bg-pink-950/60 text-pink-300 border border-pink-700/40"
                        }`}
                      >
                        {signedIn
                          ? "Session Active"
                          : project.authRequiredOnEntry
                          ? "Auth on Entry"
                          : "Open Access"}
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-semibold text-white group-hover:text-pink-400">
                      {project.name}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-slate-400">
                      /p/{project.slug}
                    </p>
                    {project.description && (
                      <p className="mt-2.5 line-clamp-2 text-xs text-slate-300">
                        {project.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                    <span>Real-time isolated workspace</span>
                    <span className="font-medium text-pink-400 group-hover:translate-x-0.5 transition-transform">
                      Launch →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
