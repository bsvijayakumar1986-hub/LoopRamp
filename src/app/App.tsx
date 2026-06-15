import { useState, useEffect } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Home } from "@/pages/Home";
import { TestBuilder } from "@/pages/TestBuilder";
import { LiveRun } from "@/pages/LiveRun";
import { Results } from "@/pages/Results";
import { Settings } from "@/pages/Settings";
import { useTestStore } from "@/stores/testStore";

export type PageId = "home" | "test-builder" | "live-run" | "results" | "settings";

export function App() {
  const [activePage, setActivePage] = useState<PageId>("home");
  const { loadPlans } = useTestStore();

  // Load persisted plans on startup
  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const renderPage = () => {
    switch (activePage) {
      case "home":
        return <Home onNavigate={setActivePage} />;
      case "test-builder":
        return <TestBuilder onNavigate={setActivePage} />;
      case "live-run":
        return <LiveRun />;
      case "results":
        return <Results />;
      case "settings":
        return <Settings />;
      default:
        return <Home onNavigate={setActivePage} />;
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <main className="flex-1 overflow-y-auto px-8 py-4">{renderPage()}</main>
    </div>
  );
}
