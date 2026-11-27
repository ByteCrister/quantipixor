// Server Component — no "use client" needed.
// This is a pure layout orchestrator; each section manages its own
// client boundary internally, keeping the top-level tree server-rendered.

import React from "react";
import HeroSection from "./HeroSection";
import FeaturesSection from "./FeaturesSection";
import ToolsShowcaseSection from "./ToolsShowcaseSection";
import CtaBannerSection from "./CtaBannerSection";

const Landing: React.FC = () => {
  return (
    <main className="min-h-screen bg-background">
      <HeroSection />
      <FeaturesSection />
      <ToolsShowcaseSection />
      <CtaBannerSection />
    </main>
  );
};

export default Landing;
