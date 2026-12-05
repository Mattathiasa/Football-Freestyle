import React, { useState } from 'react';
import Navigation from './components/Navigation';
import Hero from './components/Hero';
import FootballScrollSequence from './components/FootballScrollSequence';
import VideoShowcase from './components/showcase/VideoShowcase';
import Footer from './components/Footer';
import LoadingScreen from './components/LoadingScreen';

const App: React.FC = () => {
  const [isLoading, setIsLoading] = useState(true);

  return (
    <div className="min-h-svh bg-obsidian selection:bg-[#CCFF00] selection:text-black">
      <Navigation />

      <main className="relative z-10">
        {/* 1 ─ Hero: full-screen video intro */}
        <Hero />

        {/* 2 ─ Scroll journey: intro / about / counts / breakdown / CTA */}
        <FootballScrollSequence />

        {/* 3 ─ Highlights: featured reel + video archive. The footer is the
            contact surface; there is no separate CTA section. */}
        <VideoShowcase />
      </main>

      <Footer />
      <LoadingScreen visible={isLoading} onLoadingComplete={() => setIsLoading(false)} />
    </div>
  );
};

export default App;
