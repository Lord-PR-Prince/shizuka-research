import { useState } from "react";
import FeedPage from "./FeedPage.jsx";
import ChatPage from "./ChatPage.jsx";
import UserSearchModal from "../../components/UserSearchModal.jsx";
import ConnectionsDrawer from "../../components/ConnectionsDrawer.jsx";
import E2eeKeyBackupModal from "../../components/E2eeKeyBackupModal.jsx";

export default function LovebirdShell({
  projectSlug = "shizuka-lovebird",
  session,
  onSessionChange,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState("feed"); // "feed" | "chat"
  const [searchOpen, setSearchOpen] = useState(false);

  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [connectionsTab, setConnectionsTab] = useState("followers");
  const [connectionsTarget, setConnectionsTarget] = useState({
    id: session.user?.id,
    username: session.user?.username,
  });

  const [keyBackupOpen, setKeyBackupOpen] = useState(false);
  const [dmTargetPeer, setDmTargetPeer] = useState(null);

  function openConnections(tab = "followers", target = null) {
    setConnectionsTarget({
      id: target?.id || session.user?.id,
      username: target?.username || session.user?.username,
    });
    setConnectionsTab(tab);
    setConnectionsOpen(true);
  }

  function handleStartDmFromSearch(peerUser) {
    setDmTargetPeer(peerUser);
    setActiveTab("chat");
  }

  function handleUserUpdated(updatedUser) {
    onSessionChange?.({
      ...session,
      user: updatedUser,
    });
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Shell Navigation */}
      <nav className="sticky top-0 z-40 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-pink-400">
                shizuka-research.in
              </p>
              <span className="text-sm font-bold text-white">{projectSlug}</span>
            </div>

            <div className="ml-2 flex rounded-xl bg-slate-900 p-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab("feed")}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  activeTab === "feed"
                    ? "bg-pink-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Feed
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("chat")}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  activeTab === "chat"
                    ? "bg-pink-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Chat & E2EE DM
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:border-pink-500/60"
            >
              Search Users
            </button>

            <button
              type="button"
              onClick={() => openConnections("followers")}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300 hover:border-slate-500"
            >
              Connections
            </button>

            <button
              type="button"
              onClick={() => setKeyBackupOpen(true)}
              className="rounded-lg border border-emerald-700/60 bg-emerald-950/30 px-3 py-1.5 font-medium text-emerald-300 hover:bg-emerald-900/40"
            >
              Key Backup
            </button>

            <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
              @{session.user?.username}
            </span>

            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-800 px-2.5 py-1.5 text-slate-400 hover:text-white"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      {/* Active Workspace View */}
      <main className="mx-auto max-w-5xl py-4">
        {activeTab === "feed" ? (
          <FeedPage
            projectSlug={projectSlug}
            session={session}
            onLogout={onLogout}
          />
        ) : (
          <ChatPage
            key={dmTargetPeer?._id || "default-chat"}
            projectSlug={projectSlug}
            session={session}
            initialMode={dmTargetPeer ? "dm" : "public"}
            initialPeer={dmTargetPeer}
          />
        )}
      </main>

      {/* Modals & Drawers */}
      <UserSearchModal
        projectSlug={projectSlug}
        token={session.token}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onStartDm={handleStartDmFromSearch}
      />

      <ConnectionsDrawer
        projectSlug={projectSlug}
        token={session.token}
        viewerId={session.user?.id}
        targetUserId={connectionsTarget.id}
        targetUsername={connectionsTarget.username}
        initialTab={connectionsTab}
        open={connectionsOpen}
        onClose={() => setConnectionsOpen(false)}
      />

      <E2eeKeyBackupModal
        projectSlug={projectSlug}
        token={session.token}
        open={keyBackupOpen}
        onClose={() => setKeyBackupOpen(false)}
        onUserUpdated={handleUserUpdated}
      />
    </div>
  );
}
