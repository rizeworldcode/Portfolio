import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PORTFOLIO_CATEGORIES } from "../../data/portfolioData";
import CategoryDetail from "../Categories/CategoryDetail";
import "./PinterestGallery.css";

// Dynamic responsive masonry column hook
function useColumnCount() {
  const [cols, setCols] = useState(4);

  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      if (w < 640) setCols(2);
      else if (w < 1024) setCols(3);
      else if (w < 1500) setCols(4);
      else setCols(5);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return cols;
}

const isPageReload = () => {
  if (typeof window === "undefined" || typeof performance === "undefined") return false;
  const navEntry = performance.getEntriesByType?.("navigation")?.[0];
  return navEntry?.type === "reload";
};

const getInitialViewMode = () => {
  if (typeof window === "undefined") return "categories";
  const params = new URLSearchParams(window.location.search);
  const urlView = params.get("view");
  if (urlView === "masonry" || urlView === "categories") return urlView;
  if (isPageReload()) {
    const saved = sessionStorage.getItem("rw_graphic_view_mode");
    if (saved === "masonry" || saved === "categories") return saved;
  }
  return "categories";
};

const getInitialCategory = () => {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const catId = params.get("category");
  if (catId) {
    return PORTFOLIO_CATEGORIES.find((c) => c.id === catId) || null;
  }
  if (isPageReload()) {
    const savedCatId = sessionStorage.getItem("rw_graphic_active_category");
    if (savedCatId) {
      return PORTFOLIO_CATEGORIES.find((c) => c.id === savedCatId) || null;
    }
  }
  return null;
};

export default function PinterestGallery() {
  const columnCount = useColumnCount();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeLightboxIndex, setActiveLightboxIndex] = useState(null);
  const [viewMode, setViewMode] = useState(getInitialViewMode); // "categories" (default) or "masonry"
  const [selectedCategoryForModal, setSelectedCategoryForModal] = useState(getInitialCategory);
  const [visibleCount, setVisibleCount] = useState(24);
  const [categoriesData, setCategoriesData] = useState(PORTFOLIO_CATEGORIES);
  const searchInputRef = useRef(null);
  const hasRestoredScrollRef = useRef(false);

  // Sync URL query params and sessionStorage so browser reload keeps the exact page
  const openCategory = useCallback((cat) => {
    if (!cat) return;
    sessionStorage.setItem("rw_graphic_scroll_y", String(window.scrollY));
    sessionStorage.removeItem(`rw_graphic_detail_scroll_${cat.id}`);
    sessionStorage.removeItem(`rw_graphic_detail_lightbox_${cat.id}`);
    sessionStorage.setItem("rw_graphic_active_category", cat.id);
    setSelectedCategoryForModal(cat);

    const url = new URL(window.location.href);
    url.searchParams.set("category", cat.id);
    window.history.pushState({ category: cat.id }, "", url.pathname + url.search);
  }, []);

  const closeCategory = useCallback(() => {
    if (selectedCategoryForModal?.id) {
      sessionStorage.removeItem(`rw_graphic_detail_scroll_${selectedCategoryForModal.id}`);
      sessionStorage.removeItem(`rw_graphic_detail_lightbox_${selectedCategoryForModal.id}`);
    }
    sessionStorage.removeItem("rw_graphic_active_category");
    setSelectedCategoryForModal(null);

    const url = new URL(window.location.href);
    url.searchParams.delete("category");
    window.history.pushState({}, "", url.pathname + url.search);
  }, [selectedCategoryForModal?.id]);

  // Sync browser Back/Forward navigation with modal & view mode
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const catId = params.get("category");
      const urlView = params.get("view");

      if (catId) {
        const matched = categoriesData.find((c) => c.id === catId) || null;
        setSelectedCategoryForModal(matched);
        if (matched) sessionStorage.setItem("rw_graphic_active_category", matched.id);
      } else {
        setSelectedCategoryForModal(null);
        sessionStorage.removeItem("rw_graphic_active_category");
      }

      if (urlView === "masonry" || urlView === "categories") {
        setViewMode(urlView);
      } else {
        setViewMode("categories");
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [categoriesData]);

  // Persist viewMode in URL & sessionStorage
  useEffect(() => {
    sessionStorage.setItem("rw_graphic_view_mode", viewMode);
    const url = new URL(window.location.href);
    if (viewMode === "masonry") {
      url.searchParams.set("view", "masonry");
    } else {
      url.searchParams.delete("view");
    }
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, [viewMode]);

  // Save and restore window scroll position across browser reload
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    if (!hasRestoredScrollRef.current) {
      hasRestoredScrollRef.current = true;
      if (isPageReload() && !selectedCategoryForModal) {
        const savedY = Number(sessionStorage.getItem("rw_graphic_scroll_y") || 0);
        if (savedY > 0) {
          requestAnimationFrame(() => {
            window.scrollTo({ top: savedY, behavior: "instant" });
          });
          // Second pass after layout settles (e.g. dynamic data / lazy grid)
          setTimeout(() => {
            window.scrollTo({ top: savedY, behavior: "instant" });
          }, 120);
        }
      }
    }

    let scrollTimer = null;
    const saveScroll = () => {
      if (selectedCategoryForModal) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        sessionStorage.setItem("rw_graphic_scroll_y", String(window.scrollY));
      }, 60);
    };

    const handleBeforeUnload = () => {
      if (!selectedCategoryForModal) {
        sessionStorage.setItem("rw_graphic_scroll_y", String(window.scrollY));
      }
    };

    window.addEventListener("scroll", saveScroll, { passive: true });
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      clearTimeout(scrollTimer);
      window.removeEventListener("scroll", saveScroll);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [selectedCategoryForModal]);

  // Load live graphic designs directly from backend API
  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL || "https://portfolio-v4ud.onrender.com/api";
    fetch(`${apiBase}/graphics`)
      .then((res) => (res.ok ? res.json() : null))
      .then((liveGraphics) => {
        if (Array.isArray(liveGraphics) && liveGraphics.length > 0) {
          const liveByCategory = {};
          liveGraphics.forEach((g) => {
            const rawCat = (g.category || "").trim();
            if (!rawCat) return;
            const normCat = rawCat.toLowerCase();
            if (!liveByCategory[normCat]) liveByCategory[normCat] = [];

            const rawSrc = g.image || "";
            const isPortfolioPath =
              rawSrc.includes("/Graphic portfolio/") &&
              !rawSrc.includes("/thumbs/") &&
              !rawSrc.includes("/optimized/");
            const backendOrigin = apiBase.replace(/\/api\/?$/, "");
            const normalizedRaw = rawSrc.startsWith("/uploads/") ? `${backendOrigin}${rawSrc}` : rawSrc;

            let thumbPath = normalizedRaw;
            let fullPath = normalizedRaw;
            if (isPortfolioPath) {
              const fileName = rawSrc.split("/").pop();
              const webpName = fileName.replace(/\.(jpg|jpeg|png)$/i, ".webp");
              thumbPath = `/Graphic portfolio/thumbs/${webpName}`;
              fullPath = `/Graphic portfolio/optimized/${webpName}`;
            }

            liveByCategory[normCat].push({
              name: g.title || "Creative Artwork",
              src: normalizedRaw,
              aspectRatio: g.format?.includes("16:9") ? 1.77 : g.format?.includes("1:1") ? 1 : 1.33,
              thumb: thumbPath,
              full: fullPath,
              id: g.id || g._id,
            });
          });

          // Match live backend graphics with categories
          setCategoriesData((prevCats) => {
            return prevCats.map((cat) => {
              const tagKey = (cat.tag || "").toLowerCase();
              const titleKey = (cat.title || "").toLowerCase();
              const idKey = (cat.id || "").toLowerCase();

              const matching = liveByCategory[tagKey] || liveByCategory[titleKey] || liveByCategory[idKey];
              if (matching && matching.length > 0) {
                return {
                  ...cat,
                  itemCount: matching.length,
                  coverImage: cat.coverImage || matching[0]?.src,
                  images: matching,
                };
              }
              return cat;
            });
          });
        }
      })
      .catch(() => {});
  }, []);

  // Smartly interleaved & mixed feed across all categories (Pinterest Style)
  const allItems = useMemo(() => {
    // Group images by category
    const categoryGroups = categoriesData.map((cat) =>
      (cat.images || []).map((img, idx) => ({
        ...img,
        uniqueId: `${cat.id}-${idx}-${img.name}`,
        categoryId: cat.id,
        categoryTitle: cat.title,
        categoryTag: cat.tag,
      }))
    );

    // High-impact priority order so diverse visual styles mix right from the top
    const priorityOrder = [
      "food",
      "gemstone",
      "branding",
      "fashion_clothing",
      "beauty_wellness",
      "products",
      "healthcare",
      "gym_fitness",
      "automotive_retail",
      "institute",
      "education",
      "realestate",
      "election",
    ];

    const sortedGroups = [...categoryGroups].sort((a, b) => {
      const aId = a[0]?.categoryId || "";
      const bId = b[0]?.categoryId || "";
      const aIdx = priorityOrder.indexOf(aId);
      const bIdx = priorityOrder.indexOf(bId);
      return (aIdx === -1 ? 99 : aIdx) - (bIdx === -1 ? 99 : bIdx);
    });

    // Interleave items round-robin so adjacent cards are always from different industries
    const mixed = [];
    const maxLen = Math.max(...sortedGroups.map((g) => g.length), 0);

    for (let i = 0; i < maxLen; i++) {
      for (let g = 0; g < sortedGroups.length; g++) {
        if (i < sortedGroups[g].length) {
          mixed.push(sortedGroups[g][i]);
        }
      }
    }

    return mixed;
  }, [categoriesData]);

  // Filter items based on search query (matches name, category title, tag, or id)
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return allItems.filter((item) => {
      if (q) {
        const matchName = item.name.toLowerCase().includes(q);
        const matchCat = item.categoryTitle.toLowerCase().includes(q);
        const matchTag = item.categoryTag.toLowerCase().includes(q);
        const matchId = item.categoryId.toLowerCase().includes(q);
        return matchName || matchCat || matchTag || matchId;
      }
      return true;
    });
  }, [allItems, searchQuery]);

  // Reset visible count when search query changes
  useEffect(() => {
    setVisibleCount(24);
  }, [searchQuery]);

  // Progressive batch of items to render in Masonry Feed
  const visibleItems = useMemo(() => {
    return filteredItems.slice(0, visibleCount);
  }, [filteredItems, visibleCount]);

  // Distribute items into balanced masonry columns
  const masonryColumns = useMemo(() => {
    const effectiveCols = Math.min(columnCount, Math.max(1, visibleItems.length));
    const cols = Array.from({ length: effectiveCols }, () => []);
    const colHeights = Array(effectiveCols).fill(0);

    visibleItems.forEach((item, localIdx) => {
      let shortest = 0;
      for (let c = 1; c < effectiveCols; c++) {
        if (colHeights[c] < colHeights[shortest] - 0.28) shortest = c;
      }
      cols[shortest].push({ item, globalIdx: localIdx });
      colHeights[shortest] += item.aspectRatio || 1.33;
    });

    return cols;
  }, [visibleItems, columnCount]);

  // Lightbox keyboard navigation
  const handleKeyDown = useCallback(
    (e) => {
      if (activeLightboxIndex === null) return;
      if (e.key === "Escape") {
        setActiveLightboxIndex(null);
      } else if (e.key === "ArrowRight") {
        setActiveLightboxIndex((prev) => (prev + 1) % filteredItems.length);
      } else if (e.key === "ArrowLeft") {
        setActiveLightboxIndex((prev) =>
          prev === 0 ? filteredItems.length - 1 : prev - 1
        );
      }
    },
    [activeLightboxIndex, filteredItems.length]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Lock body scroll when lightbox is open
  useEffect(() => {
    if (activeLightboxIndex !== null) {
      const original = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = original;
      };
    }
  }, [activeLightboxIndex]);

  const activeLightboxItem =
    activeLightboxIndex !== null ? filteredItems[activeLightboxIndex] : null;

  return (
    <section className="pinterest-gallery" id="portfolio-gallery" aria-label="Visual Portfolio Showcase">
      <div className="pinterest-gallery__container">

        {/* ========================================================
            PERMANENT STICKY SEARCH & CATEGORY CONTROLS
            ======================================================== */}
        <div className="pinterest-controls">
          <div className="pinterest-controls__glass">

            {/* Top Row: Search Input + View Switcher + Count */}
            <div className="pinterest-search-row">
              <div className="pinterest-search-input-wrap">
                <svg className="pinterest-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M21 21L16.65 16.65M19 11C19 15.4183 15.4183 19 11 19C6.58172 19 3 15.4183 3 11C3 6.58172 6.58172 3 11 3C15.4183 3 19 6.58172 19 11Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 230+ creatives (e.g. food, gym, jewellery, fashion, yoga, packaging)..."
                  className="pinterest-search-input"
                  aria-label="Search graphic designs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="pinterest-search-clear"
                    onClick={() => {
                      setSearchQuery("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* View Switcher Pill */}
              <div className="pinterest-actions-wrap">
                <div className="pinterest-view-switcher" role="tablist" aria-label="Layout view switcher">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "categories"}
                    className={`pinterest-view-btn ${viewMode === "categories" ? "is-active" : ""}`}
                    onClick={() => setViewMode("categories")}
                    title="Industry Cards (3D View)"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                      <rect x="3" y="3" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
                      <rect x="13" y="3" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
                      <rect x="3" y="13" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
                      <rect x="13" y="13" width="8" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
                    </svg>
                    <span>Categories</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "masonry"}
                    className={`pinterest-view-btn ${viewMode === "masonry" ? "is-active" : ""}`}
                    onClick={() => setViewMode("masonry")}
                    title="Masonry Feed (Pinterest View)"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                      <rect x="3" y="3" width="7" height="11" rx="2" stroke="currentColor" strokeWidth="2" />
                      <rect x="14" y="3" width="7" height="6" rx="2" stroke="currentColor" strokeWidth="2" />
                      <rect x="14" y="12" width="7" height="9" rx="2" stroke="currentColor" strokeWidth="2" />
                      <rect x="3" y="17" width="7" height="4" rx="2" stroke="currentColor" strokeWidth="2" />
                    </svg>
                    <span>Feed View</span>
                  </button>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* ========================================================
            VIEW MODE 1: PINTEREST MASONRY FEED (DEFAULT)
            ======================================================== */}
        {viewMode === "masonry" && (
          <div className="pinterest-masonry-wrapper">
            {filteredItems.length === 0 ? (
              <div className="pinterest-empty-state">
                <div className="pinterest-empty-icon">🔍</div>
                <h3>No creatives found for "{searchQuery}"</h3>
                <p>Try searching with another keyword (e.g. food, gym, jewellery, fashion, yoga, packaging).</p>
                <button
                  type="button"
                  className="pinterest-empty-reset-btn"
                  onClick={() => setSearchQuery("")}
                >
                  Clear Search & Show All
                </button>
              </div>
            ) : (
              <div className="pinterest-masonry-grid">
                {masonryColumns.map((col, colIdx) => (
                  <div key={`col-${colIdx}`} className="pinterest-masonry-column">
                    {col.map(({ item, globalIdx }) => (
                      <motion.div
                        key={item.uniqueId}
                        className="pinterest-card"
                        initial={{ opacity: 0, y: 24 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: "100px" }}
                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        onClick={() => setActiveLightboxIndex(globalIdx)}
                        role="button"
                        tabIndex={0}
                        aria-label={`View ${item.name} from ${item.categoryTitle}`}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setActiveLightboxIndex(globalIdx);
                          }
                        }}
                      >
                        <div className="pinterest-card__img-container">
                          <img
                            src={encodeURI(item.thumb || item.src)}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="pinterest-card__img"
                            onError={(e) => {
                              if (!e.currentTarget.dataset.fallback && item.src) {
                                e.currentTarget.dataset.fallback = "1";
                                e.currentTarget.src = encodeURI(item.src);
                              }
                            }}
                          />
                        </div>

                        {/* Hover Overlay */}
                        <div className="pinterest-card__overlay">
                          <div className="pinterest-card__top">
                            <span className="pinterest-card__tag">
                              {item.categoryTag || item.categoryTitle}
                            </span>
                            <div className="pinterest-card__zoom-btn" title="Expand creative">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                                <path
                                  d="M15 3H21V9M9 21H3V15M21 3L14 10M3 21L10 14"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </div>
                          </div>

                          <div className="pinterest-card__bottom">
                            <h4 className="pinterest-card__title">{item.name}</h4>
                            <span className="pinterest-card__category">{item.categoryTitle}</span>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Progressive Load More Button for Feed View */}
            {filteredItems.length > visibleCount && (
              <div className="pinterest-load-more-wrap">
                <button
                  type="button"
                  className="pinterest-load-more-btn"
                  onClick={() => setVisibleCount((prev) => Math.min(prev + 24, filteredItems.length))}
                >
                  <span>Load More Designs ({filteredItems.length - visibleCount} remaining)</span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M19 9L12 16L5 9"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            VIEW MODE 2: INDUSTRY 3D CARDS VIEW
            ======================================================== */}
        {viewMode === "categories" && (
          <div className="pinterest-categories-wrapper">
            <div className="pinterest-categories-grid">
              {categoriesData.map((cat) => (
                <div
                  key={cat.id}
                  className="pinterest-category-card"
                  onClick={() => openCategory(cat)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openCategory(cat);
                    }
                  }}
                >
                  <div className="pinterest-category-card__img-wrap">
                    <img
                      src={encodeURI(cat.coverImageThumb || cat.coverImage)}
                      alt={cat.title}
                      loading="lazy"
                      className="pinterest-category-card__img"
                    />
                  </div>
                  <div className="pinterest-category-card__overlay" />
                  <div className="pinterest-category-card__content">
                    <span className="pinterest-category-card__tag">{cat.tag}</span>
                    <h3 className="pinterest-category-card__title">{cat.title}</h3>
                    <p className="pinterest-category-card__meta">
                      {cat.itemCount > 0 ? `${cat.itemCount} Designs` : "Showcase"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* ========================================================
          FULLSCREEN PINTEREST LIGHTBOX MODAL
          ======================================================== */}
      <AnimatePresence>
        {activeLightboxItem && (
          <motion.div
            className="pinterest-lightbox"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setActiveLightboxIndex(null)}
          >
            <div className="pinterest-lightbox__backdrop" />

            <div
              className="pinterest-lightbox__content"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button */}
              <button
                type="button"
                className="pinterest-lightbox__close"
                onClick={() => setActiveLightboxIndex(null)}
                aria-label="Close preview"
              >
                ✕
              </button>

              {/* Prev Arrow */}
              {filteredItems.length > 1 && (
                <button
                  type="button"
                  className="pinterest-lightbox__nav pinterest-lightbox__nav--prev"
                  onClick={() =>
                    setActiveLightboxIndex((prev) =>
                      prev === 0 ? filteredItems.length - 1 : prev - 1
                    )
                  }
                  aria-label="Previous creative"
                >
                  ‹
                </button>
              )}

              {/* Next Arrow */}
              {filteredItems.length > 1 && (
                <button
                  type="button"
                  className="pinterest-lightbox__nav pinterest-lightbox__nav--next"
                  onClick={() =>
                    setActiveLightboxIndex(
                      (prev) => (prev + 1) % filteredItems.length
                    )
                  }
                  aria-label="Next creative"
                >
                  ›
                </button>
              )}

              {/* Main Image Frame */}
              <div className="pinterest-lightbox__image-frame">
                <img
                  src={encodeURI(activeLightboxItem.full || activeLightboxItem.src)}
                  alt={activeLightboxItem.name}
                  className="pinterest-lightbox__img"
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fallback && activeLightboxItem.src) {
                      e.currentTarget.dataset.fallback = "1";
                      e.currentTarget.src = encodeURI(activeLightboxItem.src);
                    }
                  }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Category Modal if clicked from Category View */}
      <AnimatePresence>
        {selectedCategoryForModal && (
          <CategoryDetail
            category={categoriesData.find((c) => c.id === selectedCategoryForModal.id) || selectedCategoryForModal}
            onClose={closeCategory}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

