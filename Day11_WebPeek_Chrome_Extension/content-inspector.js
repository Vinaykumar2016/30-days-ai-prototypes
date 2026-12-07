// WebPeek Full-Page Analyzer (Injected on active tab)

(() => {
  if (window.__webpeekAnalyzerReady) return;
  window.__webpeekAnalyzerReady = true;

  function rgbToHex(rgbStr) {
    if (!rgbStr || rgbStr === "transparent") return null;
    const match = rgbStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!match) return null;
    const alpha = match[4] !== undefined ? parseFloat(match[4]) : 1;
    if (alpha === 0) return null;
    const r = parseInt(match[1], 10);
    const g = parseInt(match[2], 10);
    const b = parseInt(match[3], 10);
    return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  function isVisible(el) {
    if (!el) return false;
    const s = window.getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function cleanFont(familyStr) {
    return (familyStr || "").split(",")[0].replace(/['"]/g, "").trim() || "system-ui";
  }

  function analyzeWholePage() {
    const bodyStyle = window.getComputedStyle(document.body);
    const htmlStyle = window.getComputedStyle(document.documentElement);
    const pageBg = rgbToHex(bodyStyle.backgroundColor) || rgbToHex(htmlStyle.backgroundColor) || "#FFFFFF";
    const baseText = rgbToHex(bodyStyle.color) || "#111111";

    // Determine theme polarity (light vs dark)
    const rgbMatch = pageBg.match(/^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i);
    let isDarkTheme = false;
    if (rgbMatch) {
      const lum = (parseInt(rgbMatch[1], 16) * 0.299 + parseInt(rgbMatch[2], 16) * 0.587 + parseInt(rgbMatch[3], 16) * 0.114);
      isDarkTheme = lum < 128;
    }

    // 1. Collect colors & fonts across visible elements
    const colorCounts = new Map();
    const fontCounts = new Map();
    const borderRadii = new Set();
    let hasBlur = false;
    let hasShadow = false;
    let maxContainerWidth = 0;

    const nodes = Array.from(document.querySelectorAll("body *")).slice(0, 600);
    for (const el of nodes) {
      if (!isVisible(el)) continue;
      const s = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();

      const bg = rgbToHex(s.backgroundColor);
      const fg = rgbToHex(s.color);
      if (bg && bg !== pageBg) colorCounts.set(bg, (colorCounts.get(bg) || 0) + 2);
      if (fg && fg !== baseText) colorCounts.set(fg, (colorCounts.get(fg) || 0) + 1);

      const font = cleanFont(s.fontFamily);
      fontCounts.set(font, (fontCounts.get(font) || 0) + 1);

      if (s.borderRadius && s.borderRadius !== "0px" && rect.width > 40) {
        borderRadii.add(s.borderRadius);
      }
      if (s.backdropFilter && s.backdropFilter !== "none") hasBlur = true;
      if (s.boxShadow && s.boxShadow !== "none") hasShadow = true;
      if (rect.width >= 900 && rect.width <= 1440 && rect.width > maxContainerWidth) {
        maxContainerWidth = Math.round(rect.width);
      }
    }

    const palette = [pageBg, baseText];
    for (const [hex] of Array.from(colorCounts.entries()).sort((a, b) => b[1] - a[1])) {
      if (!palette.includes(hex)) palette.push(hex);
      if (palette.length >= 6) break;
    }

    const topFonts = Array.from(fontCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);

    // 2. Navigation Bar
    const headerEl = document.querySelector("header, nav");
    let navInfo = "Clean top navigation bar";
    if (headerEl && isVisible(headerEl)) {
      const links = Array.from(headerEl.querySelectorAll("a, button"))
        .filter(isVisible)
        .map((a) => a.innerText.trim().replace(/\s+/g, " "))
        .filter((t) => t.length > 0 && t.length < 28)
        .slice(0, 7);
      const hStyle = window.getComputedStyle(headerEl);
      const navPos = hStyle.position === "fixed" || hStyle.position === "sticky" ? "Sticky/Fixed top bar" : "Top bar";
      navInfo = links.length ? `${navPos} with links: ${links.join(", ")}` : `${navPos} (minimal branding)`;
    }

    // 3. Hero Section & Typography
    const h1 = document.querySelector("h1");
    let heroSummary = "Full-width hero section";
    let headingFont = topFonts[0] || "sans-serif";
    let h1Size = "48px";
    if (h1 && isVisible(h1)) {
      const hs = window.getComputedStyle(h1);
      headingFont = cleanFont(hs.fontFamily);
      h1Size = hs.fontSize;
      const h1Text = h1.innerText.trim().replace(/\s+/g, " ").slice(0, 90);
      heroSummary = `Headline ("${h1Text}") in ${headingFont} (${h1Size}, weight ${hs.fontWeight})`;
    }

    // Primary CTA Button Detection
    const buttons = Array.from(document.querySelectorAll("a, button")).filter((el) => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      const s = window.getComputedStyle(el);
      const bg = rgbToHex(s.backgroundColor);
      return r.top < 900 && r.height >= 32 && r.width >= 70 && bg && bg !== pageBg;
    });
    let ctaSummary = "";
    if (buttons.length > 0) {
      const b = buttons[0];
      const bs = window.getComputedStyle(b);
      const bText = b.innerText.trim().replace(/\s+/g, " ").slice(0, 30);
      ctaSummary = `Primary CTA ("${bText || "Action"}") -> bg ${rgbToHex(bs.backgroundColor)}, text ${rgbToHex(bs.color)}, radius ${bs.borderRadius}`;
    }

    // 4. Page Sections & Grids
    const sectionHeadings = [];
    const h2s = Array.from(document.querySelectorAll("h2, h3")).filter(isVisible).slice(0, 12);
    for (const h of h2s) {
      const t = h.innerText.trim().replace(/\s+/g, " ");
      if (t.length > 3 && t.length < 75 && !sectionHeadings.includes(t)) {
        sectionHeadings.push(t);
      }
      if (sectionHeadings.length >= 6) break;
    }

    const gridsCount = Array.from(document.querySelectorAll("section, main > div")).filter((el) => {
      const s = window.getComputedStyle(el);
      return s.display === "grid" || s.display === "flex";
    }).length;

    const footerEl = document.querySelector("footer");
    const hasFooter = Boolean(footerEl && isVisible(footerEl));

    // 5. Media, Animations & Interactive Visuals
    const videoCount = document.querySelectorAll("video").length;
    const canvasCount = document.querySelectorAll("canvas").length;
    const svgCount = document.querySelectorAll("svg").length;
    const animTokens = [];
    if (videoCount > 0) animTokens.push(`${videoCount} embedded/background looping video(s)`);
    if (canvasCount > 0) animTokens.push(`${canvasCount} HTML5/WebGL canvas element(s)`);
    if (hasBlur) animTokens.push("backdrop-filter glassmorphism blur");
    if (hasShadow) animTokens.push("layered depth shadows");
    if (svgCount > 5) animTokens.push(`${svgCount} custom vector/SVG icons`);
    if (animTokens.length === 0) animTokens.push("smooth CSS hover transitions");

    // 6. Build the Single Comprehensive Antigravity Prompt
    const radiiSample = Array.from(borderRadii).slice(0, 4).join(", ") || "8px, 12px";
    const siteTitle = (document.title || window.location.hostname).trim();

    const promptLines = [
      `Build a modern, production-ready website inspired by the design language and structure of "${siteTitle}" (${window.location.hostname}):`,
      ``,
      `1. VISUAL THEME & PALETTE`,
      `- Mode: ${isDarkTheme ? "Dark editorial aesthetic" : "Clean light aesthetic"} (Page bg: ${pageBg}, Base text: ${baseText})`,
      `- Color Palette: ${palette.join("  •  ")}`,
      `- Max content width: ~${maxContainerWidth || 1200}px centered container`,
      ``,
      `2. TYPOGRAPHY`,
      `- Heading font: ${headingFont} (Hero H1 around ${h1Size})`,
      `- Body font: ${cleanFont(bodyStyle.fontFamily)} (${bodyStyle.fontSize})`,
      `- Detected fonts across page: ${topFonts.join(", ")}`,
      ``,
      `3. NAVIGATION & HERO SECTION`,
      `- Navbar: ${navInfo}`,
      `- Hero: ${heroSummary}`,
      ctaSummary ? `- Buttons: ${ctaSummary}` : `- Buttons: High-contrast pill/rounded CTA buttons`,
      ``,
      `4. PAGE STRUCTURE & SECTIONS (${gridsCount} structured layout blocks)`,
      sectionHeadings.length
        ? `- Build clear alternating sections/cards covering flow similar to:\n  • ${sectionHeadings.join("\n  • ")}`
        : `- Structure: Hero -> Feature showcase cards -> Social proof / details -> CTA section`,
      hasFooter ? `- Multi-column clean Footer with links & branding` : `- Minimal bottom footer`,
      ``,
      `5. STYLING, DEPTH & MOTION`,
      `- Corner Radii: ${radiiSample}`,
      `- Visual Effects & Media: ${animTokens.join(", ")}`,
      `- Make it fully responsive across desktop and mobile, with clean hover micro-interactions and zero generic boilerplate look.`
    ];

    return {
      hostname: window.location.hostname,
      palette,
      fonts: topFonts,
      themeMode: isDarkTheme ? "Dark" : "Light",
      sectionsCount: sectionHeadings.length,
      prompt: promptLines.join("\n")
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "ANALYZE_FULL_PAGE") {
      try {
        const result = analyzeWholePage();
        sendResponse({ ok: true, data: result });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
      return false;
    }
    return false;
  });
})();
