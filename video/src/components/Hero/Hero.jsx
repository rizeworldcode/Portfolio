import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import "./Hero.css";

export default function Hero() {
  const videoRef = useRef(null);
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.defaultMuted = true;
      videoRef.current.muted = true;
      const playPromise = videoRef.current.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Handled silently if browser autoplay restrictions apply
        });
      }
    }
  }, []);

  // Motion variants
  const fadeUp = {
    hidden: { opacity: 0, y: 24 },
    visible: (custom = 0) => ({
      opacity: 1,
      y: 0,
      transition: {
        type: "spring",
        damping: 24,
        stiffness: 180,
        delay: custom * 0.1,
      },
    }),
  };

  return (
    <header className="ignitex-hero" id="home">
      {/* Background Video (Dedicated Faststart Hero Reel) */}
      <div className="ignitex-hero__bg-wrap" aria-hidden="true">
        <video
          ref={videoRef}
          className="ignitex-hero__bg-video"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          poster="/hero-poster.webp"
          onLoadedData={() => setIsVideoLoaded(true)}
          style={{
            opacity: isVideoLoaded ? 1 : 0.8,
            transition: "opacity 0.4s ease-in-out",
          }}
        >
          <source src="/hero-stream.mp4" type="video/mp4" />
        </video>
      </div>

      {/* ========================================================
          1. TOP NAVIGATION BAR (Brand Logo Only - Buttons moved to Section 2)
          ======================================================== */}
      <motion.nav
        className="ignitex-nav"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        aria-label="Main Navigation"
      >
        {/* Brand Logo */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="ignitex-nav__logo"
          aria-label="Rizeworld Homepage"
        >
          <img src="/RW.png" alt="Rizeworld" className="ignitex-nav__logo-img" />
        </a>
      </motion.nav>

      {/* ========================================================
          3. BOTTOM AREA (Description on Left)
          ======================================================== */}
      <div className="ignitex-hero__bottom">
        <motion.div
          className="ignitex-hero__bottom-left"
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          custom={3}
        >
          <div className="ignitex-hero__desc-box">
            <p className="ignitex-hero__desc" style={{ color: "#ffffff" }}>
              Rizeworld video graphic design portfolio
            </p>
          </div>
          <p className="ignitex-hero__copyright" style={{ color: "#ffffff" }}>© 2026 Rizeworld </p>
        </motion.div>
      </div>
    </header>
  );
}
